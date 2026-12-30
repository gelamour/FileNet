import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const DEFAULT_PORT = 3890;
export const DEFAULT_BIND_MODE = 'tailscale-local';
export const DEFAULT_CLIPBOARD_TTL_HOURS = 24;
export const DEFAULT_CLIPBOARD_MAX_ITEMS = 50;
export const DEFAULT_OCR_URL = 'http://127.0.0.1:1224/api/ocr';
export const SESSION_COOKIE_NAME = 'filenet_session';
export const REMEMBER_MAX_AGE_SEC = 30 * 24 * 3600; // 30 days
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

/**
 * Atomically writes JSON to disk via temp file + rename.
 */
export function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`
  );
  const content = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    // Windows fallback if destination is transiently locked
    try {
      fs.copyFileSync(tmpPath, filePath);
      fs.unlinkSync(tmpPath);
    } catch (err2) {
      try { fs.unlinkSync(tmpPath); } catch {}
      throw err2;
    }
  }
}

/**
 * Returns default config structure.
 */
export function createDefaultConfig(appDir) {
  return {
    storageRoot: path.join(appDir, 'data'),
    passwordHash: '',
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    port: DEFAULT_PORT,
    bindMode: DEFAULT_BIND_MODE,
    clipboardTtlHours: DEFAULT_CLIPBOARD_TTL_HOURS,
    clipboardMaxItems: DEFAULT_CLIPBOARD_MAX_ITEMS,
    autoReadClipboard: true,
    thumbnailsEnabled: true,
    ocrApiUrl: DEFAULT_OCR_URL,
    ocrExePath: '',
  };
}

/**
 * Loads config.json if present, normalizing fields with defaults.
 */
export function loadConfig(configPath, appDir) {
  const defaults = createDefaultConfig(appDir);
  if (!fs.existsSync(configPath)) {
    return { ...defaults, _exists: false };
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw);
  const port = Number(parsed.port);
  const ttl = Number(parsed.clipboardTtlHours);
  const maxItems = Number(parsed.clipboardMaxItems);
  return {
    storageRoot: typeof parsed.storageRoot === 'string' && parsed.storageRoot.trim()
      ? path.resolve(parsed.storageRoot.trim())
      : defaults.storageRoot,
    passwordHash: typeof parsed.passwordHash === 'string' ? parsed.passwordHash : '',
    sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
      ? parsed.sessionSecret
      : defaults.sessionSecret,
    port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : defaults.port,
    bindMode: parsed.bindMode === 'all' ? 'all' : 'tailscale-local',
    clipboardTtlHours: Number.isFinite(ttl) && ttl >= 1 && ttl <= 720 ? Math.round(ttl) : defaults.clipboardTtlHours,
    clipboardMaxItems: Number.isFinite(maxItems) && maxItems >= 1 && maxItems <= 500 ? Math.round(maxItems) : defaults.clipboardMaxItems,
    autoReadClipboard: parsed.autoReadClipboard !== false,
    thumbnailsEnabled: parsed.thumbnailsEnabled !== false,
    ocrApiUrl: typeof parsed.ocrApiUrl === 'string' && parsed.ocrApiUrl.trim()
      ? parsed.ocrApiUrl.trim()
      : DEFAULT_OCR_URL,
    ocrExePath: typeof parsed.ocrExePath === 'string' ? parsed.ocrExePath.trim() : '',
    _exists: true,
  };
}

/**
 * Saves config.json atomically (strips internal flags).
 */
export function saveConfig(configPath, cfg) {
  const clean = {
    storageRoot: path.resolve(cfg.storageRoot),
    passwordHash: cfg.passwordHash || '',
    sessionSecret: cfg.sessionSecret || crypto.randomBytes(32).toString('hex'),
    port: cfg.port,
    bindMode: cfg.bindMode === 'all' ? 'all' : 'tailscale-local',
    clipboardTtlHours: cfg.clipboardTtlHours,
    clipboardMaxItems: cfg.clipboardMaxItems,
    autoReadClipboard: cfg.autoReadClipboard !== false,
    thumbnailsEnabled: cfg.thumbnailsEnabled !== false,
    ocrApiUrl: typeof cfg.ocrApiUrl === 'string' && cfg.ocrApiUrl.trim()
      ? cfg.ocrApiUrl.trim()
      : DEFAULT_OCR_URL,
    ocrExePath: typeof cfg.ocrExePath === 'string' ? cfg.ocrExePath.trim() : '',
  };
  writeJsonAtomic(configPath, clean);
  return { ...clean, _exists: true };
}

/**
 * Hashes password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('口令不能为空');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Constant-time verification of scrypt password hash.
 */
export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  if (!salt || !hex || hex.length % 2 !== 0) return false;
  try {
    const expected = Buffer.from(hex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Creates an HMAC-SHA256 signed session token.
 */
export function createSessionToken(secret, ttlMs = SESSION_TTL_MS) {
  const exp = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token using timingSafeEqual.
 */
export function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || typeof secret !== 'string' || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  if (!/^[a-f0-9]{16,64}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(sigHex)) return false;
  const payload = `${expStr}.${nonce}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest();
  const actual = Buffer.from(sigHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Parses HTTP Cookie header into key-value map.
 */
export function parseCookies(cookieHeader) {
  const out = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

/**
 * Strict socket-level loopback check (never trusts HTTP headers).
 */
export function isLoopbackAddress(remoteAddress) {
  if (!remoteAddress || typeof remoteAddress !== 'string') return false;
  return (
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1'
  );
}

/**
 * Checks whether an IPv4 address belongs to Tailscale CGNAT range 100.64.0.0/10.
 */
export function isTailscaleIPv4(ip) {
  if (typeof ip !== 'string') return false;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  const d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  return a === 100 && b >= 64 && b <= 127;
}

/**
 * Enumerates active Tailscale IPv4 and LAN IPv4 addresses on this machine.
 */
export function detectNetworkAddresses() {
  const tailscaleIps = [];
  const lanIps = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!Array.isArray(list)) continue;
    for (const info of list) {
      if (!info || info.internal) continue;
      if (info.family === 'IPv4' || info.family === 4) {
        if (isTailscaleIPv4(info.address)) {
          if (!tailscaleIps.includes(info.address)) tailscaleIps.push(info.address);
        } else {
          if (!lanIps.includes(info.address)) lanIps.push(info.address);
        }
      }
    }
  }
  return { tailscaleIps, lanIps };
}

/**
 * Validates an absolute storage root path, creates it if needed, and checks writability.
 */
export function validateAndEnsureStorageRoot(rawPath) {
  if (typeof rawPath !== 'string') {
    throw new Error('存储目录路径无效');
  }
  const trimmed = rawPath.trim();
  if (!trimmed || /[\x00-\x1f]/.test(trimmed)) {
    throw new Error('存储目录路径不能为空或包含非法字符');
  }
  if (!path.isAbsolute(trimmed)) {
    throw new Error('请填写完整的绝对路径（例如 D:\\FileNetData）');
  }
  const resolved = path.resolve(trimmed);
  try {
    fs.mkdirSync(resolved, { recursive: true });
    const st = fs.statSync(resolved);
    if (!st.isDirectory()) {
      throw new Error('指定的路径不是文件夹');
    }
    const probe = path.join(resolved, `.filenet-probe-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
  } catch (err) {
    throw new Error(`存储目录无法访问或不可写入：${err.message}`);
  }
  return resolved;
}

/**
 * Extracts a short, non-sensitive volume/drive label from storageRoot
 * (e.g. "D盘" on Windows, "\\\\server\\share" for UNC, "/" on POSIX).
 */
export function getDiskLabel(storageRoot) {
  try {
    const resolved = path.resolve(storageRoot);
    const root = path.parse(resolved).root;
    const driveMatch = /^([A-Za-z]):[\\/]?$/.exec(root);
    if (driveMatch) return `${driveMatch[1].toUpperCase()}盘`;
    if (root.startsWith('\\\\')) return root.replace(/[\\/]+$/, '');
    return root || '';
  } catch {
    return '';
  }
}

/**
 * Reads disk usage for the volume containing storageRoot using fs.statfsSync.
 * Only reports whole-disk capacity and remaining free space (never walks files).
 */
export function getDiskUsage(storageRoot) {
  const label = getDiskLabel(storageRoot);
  try {
    let target = path.resolve(storageRoot);
    while (!fs.existsSync(target)) {
      const parent = path.dirname(target);
      if (parent === target) break;
      target = parent;
    }
    const stat = fs.statfsSync(target);
    const bsize = Number(stat.bsize || 0);
    const totalBytes = Number(stat.blocks || 0) * bsize;
    const availBytes = Number(stat.bavail ?? stat.bfree ?? 0) * bsize;
    const usedBytes = Math.max(0, totalBytes - availBytes);
    const usedPercent = totalBytes > 0 ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : 0;
    const freePercent = totalBytes > 0 ? Number(((availBytes / totalBytes) * 100).toFixed(1)) : 0;
    return { label, totalBytes, freeBytes: availBytes, usedBytes, usedPercent, freePercent };
  } catch {
    return { label, totalBytes: 0, freeBytes: 0, usedBytes: 0, usedPercent: 0, freePercent: 0 };
  }
}

let cachedFfmpeg = null;

/**
 * Detects whether ffmpeg is available on PATH.
 */
export function detectFfmpeg() {
  if (cachedFfmpeg !== null) return cachedFfmpeg;
  try {
    const res = spawnSync('ffmpeg', ['-version'], {
      encoding: 'utf8',
      timeout: 4000,
      windowsHide: true,
    });
    if (res.status === 0 && res.stdout) {
      const firstLine = res.stdout.split(/\r?\n/)[0] || 'ffmpeg';
      cachedFfmpeg = { available: true, version: firstLine.trim() };
      return cachedFfmpeg;
    }
  } catch {
    // ignore
  }
  cachedFfmpeg = { available: false, version: '' };
  return cachedFfmpeg;
}
