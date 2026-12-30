import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  SESSION_COOKIE_NAME,
  REMEMBER_MAX_AGE_SEC,
  loadConfig,
  saveConfig,
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  parseCookies,
  isLoopbackAddress,
  detectNetworkAddresses,
  validateAndEnsureStorageRoot,
  getDiskUsage,
  detectFfmpeg,
} from './config.mjs';
import {
  FileOpError,
  listDirectory,
  listFolderTree,
  createFolder,
  renameItem,
  moveItem,
  deleteItem,
  handleStreamingUpload,
  streamFileRaw,
  streamAbsoluteFile,
  serveThumbnail,
  serveThumbnailByAbsPath,
} from './files.mjs';
import { ClipboardStore } from './clipboard.mjs';
import { TempFilesStore } from './tempfiles.mjs';
import {
  normalizeOcrApiUrl,
  checkUmiOcrStatus,
  recognizeImageWithUmiOcr,
} from './ocr.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_APP_DIR = path.resolve(__dirname, '..');

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', CSP_HEADER);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(body)),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        const err = new Error('请求体过大');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('请求数据格式无效');
          err.status = 400;
          return reject(err);
        }
        resolve(parsed);
      } catch {
        const err = new Error('JSON 解析失败');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function makeCookieHeader(token, remember) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (remember) {
    parts.push(`Max-Age=${REMEMBER_MAX_AGE_SEC}`);
  }
  return parts.join('; ');
}

function makeClearCookieHeader() {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/**
 * Creates a runnable FileNet application instance.
 * Accepts options for isolated testing (appDir, publicDir, hostOverride, portOverride, forceLoopbackForTest).
 */
export function createFileNetApp(options = {}) {
  const appDir = options.appDir ? path.resolve(options.appDir) : DEFAULT_APP_DIR;
  const publicDir = options.publicDir ? path.resolve(options.publicDir) : path.join(DEFAULT_APP_DIR, 'public');
  const configPath = path.join(appDir, 'config.json');
  const stateDir = path.join(appDir, 'state');
  fs.mkdirSync(stateDir, { recursive: true });

  let config = loadConfig(configPath, appDir);
  if (config.passwordHash && config.storageRoot) {
    try {
      fs.mkdirSync(config.storageRoot, { recursive: true });
    } catch {}
  }

  const ffmpegInfo = detectFfmpeg();
  const clipboard = new ClipboardStore(stateDir, () => ({
    ttlHours: config.clipboardTtlHours,
    maxItems: config.clipboardMaxItems,
    autoReadClipboard: config.autoReadClipboard !== false,
  }));
  const tempFiles = new TempFilesStore(stateDir, () => config.storageRoot);
  const ocrInFlight = new Map();

  // Basic per-IP login rate limiter (8 failures per 5 min)
  const loginAttempts = new Map();
  const RATE_WINDOW_MS = 5 * 60 * 1000;
  const RATE_MAX_FAILS = 8;

  function checkRateLimit(ip) {
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (!rec) return { blocked: false };
    const recent = rec.filter((t) => now - t < RATE_WINDOW_MS);
    if (recent.length === 0) {
      loginAttempts.delete(ip);
      return { blocked: false };
    }
    loginAttempts.set(ip, recent);
    if (recent.length >= RATE_MAX_FAILS) {
      const retrySec = Math.ceil((RATE_WINDOW_MS - (now - recent[0])) / 1000);
      return { blocked: true, retrySec };
    }
    return { blocked: false };
  }

  function recordLoginFailure(ip) {
    const now = Date.now();
    const rec = loginAttempts.get(ip) || [];
    rec.push(now);
    loginAttempts.set(ip, rec.filter((t) => now - t < RATE_WINDOW_MS));
  }

  function clearLoginFailures(ip) {
    loginAttempts.delete(ip);
  }

  function isReqLoopback(req) {
    if (typeof options.isLoopbackOverride === 'function') {
      return Boolean(options.isLoopbackOverride(req));
    }
    return isLoopbackAddress(req.socket?.remoteAddress);
  }

  function isReqAuthenticated(req) {
    if (!config.passwordHash) return false;
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    return verifySessionToken(token, config.sessionSecret);
  }

  const staticFiles = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/styles.css', 'styles.css'],
    ['/icons.js', 'icons.js'],
    ['/app.js', 'app.js'],
  ]);

  function getPublicAssetVersion() {
    let maxMtime = 0;
    for (const relFile of ['index.html', 'styles.css', 'icons.js', 'app.js']) {
      try {
        const st = fs.statSync(path.join(publicDir, relFile));
        if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
      } catch {}
    }
    return Math.round(maxMtime || Date.now()).toString(36);
  }

  function serveStatic(res, pathname, req) {
    if (pathname === '/favicon.svg') {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#0F766E"/><rect x="7" y="8" width="11" height="16" rx="3" fill="#FFFFFF" fill-opacity="0.96"/><rect x="15.5" y="13.5" width="9.5" height="10.5" rx="2.6" fill="#FFFFFF" fill-opacity="0.45"/><circle cx="22.5" cy="10.5" r="2.6" fill="#F5B041"/></svg>`;
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Content-Length': String(Buffer.byteLength(svg)),
        'Cache-Control': 'public, max-age=86400',
      });
      res.end(svg);
      return true;
    }

    const relFile = staticFiles.get(pathname);
    if (!relFile) return false;
    const filePath = path.join(publicDir, relFile);
    if (!fs.existsSync(filePath)) return false;

    const ext = path.extname(filePath);
    const st = fs.statSync(filePath);
    if (ext === '.html') {
      const v = getPublicAssetVersion();
      const html = fs
        .readFileSync(filePath, 'utf8')
        .replace('/styles.css"', `/styles.css?v=${v}"`)
        .replace('/icons.js"', `/icons.js?v=${v}"`)
        .replace('/app.js"', `/app.js?v=${v}"`);
      const body = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': STATIC_MIME[ext],
        'Content-Length': String(body.length),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      res.end(body);
      return true;
    }

    const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;
    if (req?.headers?.['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
      res.end();
      return true;
    }
    const buf = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
      'Content-Length': String(buf.length),
      'ETag': etag,
      'Cache-Control': 'no-cache',
    });
    res.end(buf);
    return true;
  }

  async function handleRequest(req, res) {
    setSecurityHeaders(res);

    let urlObj;
    try {
      urlObj = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      return sendJson(res, 400, { error: '无效的请求地址' });
    }

    const pathname = urlObj.pathname;
    const method = (req.method || 'GET').toUpperCase();

    // Serve static frontend files
    if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/')) {
      if (serveStatic(res, pathname, req)) return;
      return sendJson(res, 404, { error: '页面不存在' });
    }

    const loopback = isReqLoopback(req);
    const configured = Boolean(config.passwordHash);
    const authenticated = isReqAuthenticated(req);

    try {
      /* ---------------- Public Status & Auth ---------------- */
      if (pathname === '/api/status' && method === 'GET') {
        const net = detectNetworkAddresses();
        if (!configured) {
          return sendJson(res, 200, {
            configured: false,
            authenticated: false,
            isLoopback: loopback,
            defaultStorageRoot: loopback ? config.storageRoot : undefined,
            port: config.port,
            bindMode: config.bindMode,
            tailscaleIps: loopback ? net.tailscaleIps : [],
            ffmpegAvailable: ffmpegInfo.available,
          });
        }
        if (!authenticated) {
          return sendJson(res, 200, {
            configured: true,
            authenticated: false,
            isLoopback: loopback,
            hostName: loopback ? os.hostname() : '存储主机',
          });
        }
        return sendJson(res, 200, {
          configured: true,
          authenticated: true,
          isLoopback: loopback,
          hostName: os.hostname(),
          storageRoot: loopback ? config.storageRoot : undefined,
          port: config.port,
          bindMode: config.bindMode,
          tailscaleIps: net.tailscaleIps,
          lanIps: config.bindMode === 'all' ? net.lanIps : [],
          clipboardTtlHours: config.clipboardTtlHours,
          clipboardMaxItems: config.clipboardMaxItems,
          autoReadClipboard: config.autoReadClipboard !== false,
          thumbnailsEnabled: config.thumbnailsEnabled,
          ffmpegAvailable: ffmpegInfo.available,
          disk: getDiskUsage(config.storageRoot),
        });
      }

      if (pathname === '/api/setup' && method === 'POST') {
        if (!loopback) {
          return sendJson(res, 403, { error: '仅允许在存储主机本机（127.0.0.1）上完成初始化配置' });
        }
        if (configured) {
          return sendJson(res, 409, { error: 'FileNet 已完成初始化，请直接登录' });
        }
        const body = await readJsonBody(req);
        const password = typeof body.password === 'string' ? body.password : '';
        if (password.length < 4) {
          return sendJson(res, 400, { error: '访问口令长度至少需要 4 位' });
        }
        const rawRoot = typeof body.storageRoot === 'string' && body.storageRoot.trim()
          ? body.storageRoot.trim()
          : config.storageRoot;
        let validatedRoot;
        try {
          validatedRoot = validateAndEnsureStorageRoot(rawRoot);
        } catch (err) {
          return sendJson(res, 400, { error: err.message });
        }
        const bindMode = body.bindMode === 'all' ? 'all' : 'tailscale-local';

        config = saveConfig(configPath, {
          ...config,
          storageRoot: validatedRoot,
          passwordHash: hashPassword(password),
          sessionSecret: crypto.randomBytes(32).toString('hex'),
          bindMode,
        });

        const token = createSessionToken(config.sessionSecret);
        return sendJson(
          res,
          200,
          {
            ok: true,
            storageRoot: config.storageRoot,
            bindMode: config.bindMode,
            port: config.port,
          },
          { 'Set-Cookie': makeCookieHeader(token, true) }
        );
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        if (!configured) {
          return sendJson(res, 400, { error: '尚未完成初始化，请先在存储主机上设置口令' });
        }
        const ip = req.socket?.remoteAddress || 'unknown';
        const rl = checkRateLimit(ip);
        if (rl.blocked) {
          return sendJson(res, 429, { error: `尝试次数过多，请 ${rl.retrySec} 秒后再试` });
        }
        const body = await readJsonBody(req);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!password) {
          return sendJson(res, 400, { error: '请输入访问口令' });
        }
        if (!verifyPassword(password, config.passwordHash)) {
          recordLoginFailure(ip);
          return sendJson(res, 401, { error: '访问口令不正确，请重新输入' });
        }
        clearLoginFailures(ip);
        const remember = body.remember !== false;
        const token = createSessionToken(config.sessionSecret);
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': makeCookieHeader(token, remember) }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': makeClearCookieHeader() });
      }

      /* ---------------- Auth Guard for all remaining /api/* ---------------- */
      if (!configured || !authenticated) {
        return sendJson(res, 401, { error: '请先登录 FileNet' });
      }

      /* ---------------- Shared Device Preferences (All Authenticated Devices) ---------------- */
      if (pathname === '/api/preferences' && method === 'PUT') {
        const body = await readJsonBody(req);
        if (typeof body.autoReadClipboard !== 'boolean') {
          return sendJson(res, 400, { error: '参数 autoReadClipboard 必须为布尔值' });
        }
        config = saveConfig(configPath, {
          ...config,
          autoReadClipboard: body.autoReadClipboard,
        });
        clipboard.broadcast('update');
        return sendJson(res, 200, {
          ok: true,
          autoReadClipboard: config.autoReadClipboard,
        });
      }

      /* ---------------- Loopback-only Admin Config ---------------- */
      if (pathname === '/api/admin/config' && method === 'GET') {
        if (!loopback) {
          return sendJson(res, 403, { error: '仅允许在存储主机本机查看和修改主机配置' });
        }
        const net = detectNetworkAddresses();
        return sendJson(res, 200, {
          storageRoot: config.storageRoot,
          bindMode: config.bindMode,
          port: config.port,
          clipboardTtlHours: config.clipboardTtlHours,
          clipboardMaxItems: config.clipboardMaxItems,
          autoReadClipboard: config.autoReadClipboard !== false,
          thumbnailsEnabled: config.thumbnailsEnabled,
          ocrApiUrl: config.ocrApiUrl,
          ocrExePath: config.ocrExePath || '',
          ffmpegAvailable: ffmpegInfo.available,
          ffmpegVersion: ffmpegInfo.version,
          tailscaleIps: net.tailscaleIps,
          lanIps: net.lanIps,
        });
      }

      if (pathname === '/api/admin/config' && method === 'PUT') {
        if (!loopback) {
          return sendJson(res, 403, { error: '仅允许在存储主机本机修改主机配置' });
        }
        const body = await readJsonBody(req);
        const next = { ...config };
        let restartRequired = false;
        let rotateSession = false;

        if (typeof body.storageRoot === 'string' && body.storageRoot.trim()) {
          try {
            next.storageRoot = validateAndEnsureStorageRoot(body.storageRoot);
          } catch (err) {
            return sendJson(res, 400, { error: err.message });
          }
        }

        if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
          if (body.newPassword.length < 4) {
            return sendJson(res, 400, { error: '新口令长度至少需要 4 位' });
          }
          next.passwordHash = hashPassword(body.newPassword);
          next.sessionSecret = crypto.randomBytes(32).toString('hex');
          rotateSession = true;
        }

        if (body.bindMode === 'all' || body.bindMode === 'tailscale-local') {
          if (body.bindMode !== config.bindMode) restartRequired = true;
          next.bindMode = body.bindMode;
        }

        if (body.port !== undefined) {
          const p = Number(body.port);
          if (!Number.isInteger(p) || p < 1 || p > 65535) {
            return sendJson(res, 400, { error: '端口号必须在 1 到 65535 之间' });
          }
          if (p !== config.port) restartRequired = true;
          next.port = p;
        }

        if (body.clipboardTtlHours !== undefined) {
          const ttl = Number(body.clipboardTtlHours);
          if (!Number.isFinite(ttl) || ttl < 1 || ttl > 720) {
            return sendJson(res, 400, { error: '剪贴板保留时长需在 1 到 720 小时之间' });
          }
          next.clipboardTtlHours = Math.round(ttl);
        }

        if (body.clipboardMaxItems !== undefined) {
          const maxItems = Number(body.clipboardMaxItems);
          if (!Number.isFinite(maxItems) || maxItems < 1 || maxItems > 500) {
            return sendJson(res, 400, { error: '剪贴板最大条数需在 1 到 500 条之间' });
          }
          next.clipboardMaxItems = Math.round(maxItems);
        }

        if (typeof body.autoReadClipboard === 'boolean') {
          next.autoReadClipboard = body.autoReadClipboard;
        }

        if (typeof body.thumbnailsEnabled === 'boolean') {
          next.thumbnailsEnabled = body.thumbnailsEnabled;
        }

        if (body.ocrApiUrl !== undefined) {
          try {
            next.ocrApiUrl = normalizeOcrApiUrl(body.ocrApiUrl);
          } catch (err) {
            return sendJson(res, 400, { error: err.message });
          }
        }

        if (body.ocrExePath !== undefined) {
          if (typeof body.ocrExePath !== 'string' || /[\x00-\x1f]/.test(body.ocrExePath)) {
            return sendJson(res, 400, { error: 'Umi-OCR 程序路径格式无效' });
          }
          next.ocrExePath = body.ocrExePath.trim();
        }

        config = saveConfig(configPath, next);
        clipboard.prune();
        clipboard.broadcast('update');

        const extraHeaders = {};
        if (rotateSession) {
          const freshToken = createSessionToken(config.sessionSecret);
          extraHeaders['Set-Cookie'] = makeCookieHeader(freshToken, true);
        }

        return sendJson(
          res,
          200,
          {
            ok: true,
            restartRequired,
            config: {
              storageRoot: config.storageRoot,
              bindMode: config.bindMode,
              port: config.port,
              clipboardTtlHours: config.clipboardTtlHours,
              clipboardMaxItems: config.clipboardMaxItems,
              autoReadClipboard: config.autoReadClipboard !== false,
              thumbnailsEnabled: config.thumbnailsEnabled,
              ocrApiUrl: config.ocrApiUrl,
              ocrExePath: config.ocrExePath || '',
            },
          },
          extraHeaders
        );
      }

      if (pathname === '/api/admin/ocr-test' && method === 'POST') {
        if (!loopback) {
          return sendJson(res, 403, { error: '仅允许在存储主机本机测试 OCR 连接' });
        }
        const body = await readJsonBody(req);
        const testUrl = body.ocrApiUrl !== undefined ? body.ocrApiUrl : config.ocrApiUrl;
        const result = await checkUmiOcrStatus(testUrl);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/admin/open-folder' && method === 'POST') {
        if (!loopback) {
          return sendJson(res, 403, { error: '仅允许在存储主机本机打开存储目录' });
        }
        const dirToOpen = path.resolve(config.storageRoot);
        if (!fs.existsSync(dirToOpen)) {
          fs.mkdirSync(dirToOpen, { recursive: true });
        }
        if (process.platform === 'win32') {
          const child = spawn('explorer.exe', [dirToOpen], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false,
          });
          child.unref();
        } else if (process.platform === 'darwin') {
          const child = spawn('open', [dirToOpen], { detached: true, stdio: 'ignore' });
          child.unref();
        } else {
          const child = spawn('xdg-open', [dirToOpen], { detached: true, stdio: 'ignore' });
          child.unref();
        }
        return sendJson(res, 200, { ok: true, opened: dirToOpen });
      }

      /* ---------------- File Management ---------------- */
      if (pathname === '/api/files' && method === 'GET') {
        const dir = urlObj.searchParams.get('dir') || '';
        const listing = listDirectory(config.storageRoot, dir);
        return sendJson(res, 200, {
          ...listing,
          disk: getDiskUsage(config.storageRoot),
        });
      }

      if (pathname === '/api/folders' && method === 'POST') {
        const body = await readJsonBody(req);
        const created = createFolder(config.storageRoot, body.dir || '', body.name || '');
        return sendJson(res, 201, { ok: true, ...created });
      }

      if (pathname === '/api/folders/tree' && method === 'GET') {
        const folders = listFolderTree(config.storageRoot);
        return sendJson(res, 200, { folders });
      }

      if (pathname === '/api/files/rename' && method === 'POST') {
        const body = await readJsonBody(req);
        const updated = renameItem(config.storageRoot, body.path || '', body.newName || '');
        return sendJson(res, 200, { ok: true, ...updated });
      }

      if (pathname === '/api/files/move' && method === 'POST') {
        const body = await readJsonBody(req);
        const moved = moveItem(config.storageRoot, body.path || '', body.destDir || '');
        return sendJson(res, 200, { ok: true, ...moved });
      }

      if (pathname === '/api/files' && method === 'DELETE') {
        const targetPath = urlObj.searchParams.get('path') || '';
        const result = deleteItem(config.storageRoot, targetPath);
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (pathname === '/api/files/upload' && method === 'POST') {
        const dir = urlObj.searchParams.get('dir') || '';
        const name = urlObj.searchParams.get('name') || '';
        const uploaded = await handleStreamingUpload(req, config.storageRoot, dir, name);
        return sendJson(res, 201, { ok: true, file: uploaded });
      }

      if (pathname === '/api/files/raw' && (method === 'GET' || method === 'HEAD')) {
        const targetPath = urlObj.searchParams.get('path') || '';
        const forceDownload = urlObj.searchParams.get('download') === '1';
        streamFileRaw(req, res, config.storageRoot, targetPath, forceDownload);
        return;
      }

      if (pathname === '/api/files/thumb' && method === 'GET') {
        const targetPath = urlObj.searchParams.get('path') || '';
        const sizeMode = urlObj.searchParams.get('size') === 'preview' ? 'preview' : 'thumb';
        await serveThumbnail(
          req,
          res,
          config.storageRoot,
          targetPath,
          stateDir,
          config.thumbnailsEnabled,
          ffmpegInfo,
          sizeMode
        );
        return;
      }

      /* ---------------- Temporary Daily Transfer Files ---------------- */
      if (pathname === '/api/temp-files' && method === 'GET') {
        return sendJson(res, 200, tempFiles.list());
      }

      if (pathname === '/api/temp-files/stream' && method === 'GET') {
        tempFiles.subscribe(req, res);
        return;
      }

      if (pathname === '/api/temp-files/upload' && method === 'POST') {
        const name = urlObj.searchParams.get('name') || '';
        const device = urlObj.searchParams.get('device') || '';
        const uploaded = await tempFiles.handleUpload(req, name, device);
        return sendJson(res, 201, { ok: true, file: uploaded, ...tempFiles.list() });
      }

      if (pathname === '/api/temp-files/clear' && method === 'POST') {
        tempFiles.clear();
        return sendJson(res, 200, { ok: true, ...tempFiles.list() });
      }

      if (pathname.startsWith('/api/temp-files/')) {
        const rest = pathname.slice('/api/temp-files/'.length);
        const parts = rest.split('/').filter(Boolean);
        const id = parts[0] ? decodeURIComponent(parts[0]) : '';
        const sub = parts[1] || '';

        if (!id || id.includes('/') || id.includes('..')) {
          return sendJson(res, 400, { error: '无效的临时文件 ID' });
        }

        if (!sub && method === 'DELETE') {
          const removed = tempFiles.remove(id);
          if (!removed) return sendJson(res, 404, { error: '临时文件不存在或已过期清理' });
          return sendJson(res, 200, { ok: true, ...tempFiles.list() });
        }

        if (sub === 'raw' && (method === 'GET' || method === 'HEAD')) {
          const found = tempFiles.getById(id);
          if (!found) return sendJson(res, 404, { error: '临时文件不存在或已过期清理' });
          const forceDownload = urlObj.searchParams.get('download') === '1';
          streamAbsoluteFile(req, res, found.absPath, found.item.name, forceDownload);
          return;
        }

        if (sub === 'thumb' && method === 'GET') {
          const found = tempFiles.getById(id);
          if (!found) {
            res.writeHead(204, { 'Cache-Control': 'no-store' });
            res.end();
            return;
          }
          const sizeMode = urlObj.searchParams.get('size') === 'preview' ? 'preview' : 'thumb';
          await serveThumbnailByAbsPath(
            req,
            res,
            found.absPath,
            found.item.name,
            stateDir,
            config.thumbnailsEnabled,
            ffmpegInfo,
            sizeMode
          );
          return;
        }

        if (sub === 'save' && method === 'POST') {
          const body = await readJsonBody(req);
          const saved = tempFiles.saveToPermanent(id, body.destDir || '');
          return sendJson(res, 201, { ok: true, ...saved });
        }

        return sendJson(res, 404, { error: '接口不存在' });
      }

      /* ---------------- Shared Clipboard ---------------- */
      if (pathname === '/api/clipboard' && method === 'GET') {
        return sendJson(res, 200, clipboard.list());
      }

      if (pathname === '/api/clipboard' && method === 'POST') {
        const body = await readJsonBody(req);
        const item = clipboard.add({ text: body.text, device: body.device });
        return sendJson(res, 201, { ok: true, item, ...clipboard.list() });
      }

      if (pathname === '/api/clipboard/image' && method === 'POST') {
        const name = urlObj.searchParams.get('name') || '';
        const device = urlObj.searchParams.get('device') || '';
        const caption = urlObj.searchParams.get('caption') || '';
        const item = await clipboard.addImageFromRequest(req, { name, device, caption });
        return sendJson(res, 201, { ok: true, item, ...clipboard.list() });
      }

      if (pathname === '/api/clipboard/clear' && method === 'POST') {
        clipboard.clear();
        return sendJson(res, 200, { ok: true, ...clipboard.list() });
      }

      if (pathname === '/api/clipboard/stream' && method === 'GET') {
        clipboard.subscribe(req, res);
        return;
      }

      if (pathname.startsWith('/api/clipboard/')) {
        const rest = pathname.slice('/api/clipboard/'.length);
        const parts = rest.split('/').filter(Boolean);
        const id = parts[0] ? decodeURIComponent(parts[0]) : '';
        const sub = parts[1] || '';

        if (!id || id.includes('/') || id.includes('..')) {
          return sendJson(res, 400, { error: '无效的记录 ID' });
        }

        if (sub === 'image' && (method === 'GET' || method === 'HEAD')) {
          const found = clipboard.getImageById(id);
          if (!found) return sendJson(res, 404, { error: '图片不存在或已过期' });
          const forceDownload = urlObj.searchParams.get('download') === '1';
          streamAbsoluteFile(req, res, found.absPath, found.item.name, forceDownload);
          return;
        }

        if (sub === 'ocr' && method === 'POST') {
          const body = await readJsonBody(req);
          const force = Boolean(body.force);
          const found = clipboard.getImageById(id);
          if (!found) return sendJson(res, 404, { error: '图片不存在或已过期' });

          if (!force) {
            const cached = clipboard.getOcrResult(id);
            if (cached && Array.isArray(cached.blocks)) {
              return sendJson(res, 200, { ok: true, id, cached: true, ...cached });
            }
          }

          let task = ocrInFlight.get(id);
          if (!task) {
            task = recognizeImageWithUmiOcr(found.absPath, config.ocrApiUrl)
              .then((result) => clipboard.setOcrResult(id, result) || { ...result, updatedAt: Date.now() })
              .finally(() => {
                ocrInFlight.delete(id);
              });
            ocrInFlight.set(id, task);
          }

          const saved = await task;
          return sendJson(res, 200, { ok: true, id, cached: false, ...saved });
        }

        if (!sub && method === 'DELETE') {
          const removed = clipboard.remove(id);
          if (!removed) return sendJson(res, 404, { error: '记录不存在' });
          return sendJson(res, 200, { ok: true, ...clipboard.list() });
        }

        return sendJson(res, 404, { error: '接口不存在' });
      }

      return sendJson(res, 404, { error: '接口不存在' });
    } catch (err) {
      if (err instanceof FileOpError || Number.isInteger(err?.status)) {
        const status = err.status === 499 ? 400 : err.status;
        if (!res.headersSent) {
          return sendJson(res, status, { error: err.message });
        }
        try { res.end(); } catch {}
        return;
      }
      if (!res.headersSent) {
        return sendJson(res, 500, { error: '服务器内部错误' });
      }
      try { res.end(); } catch {}
    }
  }

  const servers = [];

  async function listenOn(host, port) {
    const srv = http.createServer((req, res) => {
      handleRequest(req, res);
    });
    // Allow large file uploads without premature socket timeout
    srv.requestTimeout = 0;
    srv.headersTimeout = 60_000;
    await new Promise((resolve, reject) => {
      srv.once('error', reject);
      srv.listen(port, host, () => {
        srv.removeListener('error', reject);
        resolve();
      });
    });
    servers.push(srv);
    const addr = srv.address();
    return { host, port: typeof addr === 'object' && addr ? addr.port : port, server: srv };
  }

  async function start() {
    const port = options.portOverride !== undefined ? options.portOverride : config.port;
    const bound = [];

    if (options.hostOverride) {
      bound.push(await listenOn(options.hostOverride, port));
      return { bound, port: bound[0].port };
    }

    if (config.bindMode === 'all') {
      bound.push(await listenOn('0.0.0.0', port));
      return { bound, port: bound[0].port };
    }

    // tailscale-local mode: bind 127.0.0.1 + each detected Tailscale IPv4
    const loopbackBound = await listenOn('127.0.0.1', port);
    bound.push(loopbackBound);
    const actualPort = loopbackBound.port;
    const { tailscaleIps } = detectNetworkAddresses();
    for (const tsIp of tailscaleIps) {
      try {
        bound.push(await listenOn(tsIp, actualPort));
      } catch (err) {
        console.warn(`[FileNet] 警告：无法监听 Tailscale 地址 ${tsIp}:${actualPort} (${err.message})`);
      }
    }
    return { bound, port: actualPort };
  }

  async function close() {
    clipboard.close();
    tempFiles.close();
    await Promise.all(
      servers.map(
        (srv) =>
          new Promise((resolve) => {
            try {
              srv.close(() => resolve());
              if (typeof srv.closeAllConnections === 'function') {
                srv.closeAllConnections();
              }
            } catch {
              resolve();
            }
          })
      )
    );
    servers.length = 0;
  }

  return {
    start,
    close,
    getConfig: () => ({ ...config }),
    clipboard,
    tempFiles,
    appDir,
    configPath,
    stateDir,
  };
}

// Direct CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const app = createFileNetApp();
  const cfg = app.getConfig();
  const { tailscaleIps, lanIps } = detectNetworkAddresses();

  app
    .start()
    .then(({ port }) => {
      console.log('');
      console.log('  =================================================');
      console.log('   FileNet · 我的私有网盘 已启动');
      console.log('  =================================================');
      console.log(`   本机访问：      http://127.0.0.1:${port}`);
      if (tailscaleIps.length > 0) {
        for (const ip of tailscaleIps) {
          console.log(`   Tailscale 访问：http://${ip}:${port}`);
        }
      } else {
        console.log('   Tailscale 状态：未检测到 100.x.x.x 网卡（连接 Tailscale 后重启即可）');
      }
      if (cfg.bindMode === 'all' && lanIps.length > 0) {
        for (const ip of lanIps) {
          console.log(`   局域网访问：    http://${ip}:${port}`);
        }
      }
      console.log(`   监听模式：      ${cfg.bindMode === 'all' ? '所有网络接口 (0.0.0.0)' : '仅本机 + Tailscale（推荐）'}`);
      console.log(`   存储目录：      ${cfg.storageRoot}`);
      if (!cfg.passwordHash) {
        console.log('   提示：首次运行，请在本机浏览器打开 http://127.0.0.1:' + port + ' 完成初始化。');
      }
      console.log('   按 Ctrl + C 停止服务');
      console.log('  =================================================');
      console.log('');
    })
    .catch((err) => {
      console.error(`[FileNet] 启动失败：${err.message}`);
      process.exit(1);
    });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[FileNet] 收到 ${signal}，正在安全关闭...`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
