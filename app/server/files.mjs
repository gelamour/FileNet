import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const ILLEGAL_SEGMENT_RE = /[<>:"/\\|?*\x00-\x1f]/;

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.zip': 'application/zip',
  '.7z': 'application/x-7z-compressed',
  '.rar': 'application/vnd.rar',
};

const SAFE_INLINE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/avif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/x-msvideo',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'audio/flac',
  'audio/ogg',
  'application/pdf',
  'text/plain; charset=utf-8',
]);

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.heic', '.heif']);
const HEIC_EXTS = new Set(['.heic', '.heif']);
const VIDEO_EXTS = new Set(['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi']);

export class FileOpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Validates a single filename or folder name segment.
 */
export function validateSegment(segment) {
  if (typeof segment !== 'string') {
    throw new FileOpError(400, '名称无效');
  }
  const s = segment.trim();
  if (!s) {
    throw new FileOpError(400, '名称不能为空');
  }
  if (s === '.' || s === '..') {
    throw new FileOpError(400, '非法路径名称');
  }
  if (s.length > 200) {
    throw new FileOpError(400, '名称过长（最多 200 个字符）');
  }
  if (ILLEGAL_SEGMENT_RE.test(s)) {
    throw new FileOpError(400, '名称包含非法字符（不能包含 \\ / : * ? " < > |）');
  }
  if (/[. ]$/.test(s)) {
    throw new FileOpError(400, '名称不能以空格或句点结尾');
  }
  if (WINDOWS_RESERVED_RE.test(s)) {
    throw new FileOpError(400, '不能使用系统保留名称');
  }
  if (s.startsWith('.filenet-tmp-')) {
    throw new FileOpError(400, '不能使用内部临时文件前缀');
  }
  return s;
}

/**
 * Checks whether targetPath is equal to or strictly inside rootPath.
 */
function isPathInside(rootPath, targetPath) {
  const normRoot = process.platform === 'win32' ? rootPath.toLowerCase() : rootPath;
  const normTarget = process.platform === 'win32' ? targetPath.toLowerCase() : targetPath;
  if (normTarget === normRoot) return true;
  const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
  return normTarget.startsWith(prefix);
}

/**
 * Safely resolves a client-supplied relative path within storageRoot.
 * Rejects traversal, null bytes, Windows ADS colons, reserved names, and symlink escapes.
 */
export function resolveSafePath(storageRoot, rawRelPath = '', { allowRoot = true, checkSymlink = true } = {}) {
  if (typeof rawRelPath !== 'string') {
    throw new FileOpError(400, '路径参数无效');
  }
  if (rawRelPath.includes('\0') || /[\x00-\x1f]/.test(rawRelPath)) {
    throw new FileOpError(400, '路径包含非法控制字符');
  }
  if (rawRelPath.includes(':')) {
    throw new FileOpError(400, '路径不允许包含冒号');
  }

  const normalizedSlashes = rawRelPath.replace(/\\/g, '/').trim();
  if (normalizedSlashes.startsWith('/')) {
    // Allow leading '/' only if it represents root '/' itself, otherwise treat leading '/' as invalid traversal attempt if '//'
    if (normalizedSlashes.startsWith('//')) {
      throw new FileOpError(400, '不允许 UNC 或绝对路径');
    }
  }
  const stripped = normalizedSlashes.replace(/^\/+|\/+$/g, '');
  const segments = stripped ? stripped.split('/') : [];

  if (segments.length === 0) {
    if (!allowRoot) {
      throw new FileOpError(400, '不允许对根目录执行此操作');
    }
    const rootResolved = path.resolve(storageRoot);
    return { absPath: rootResolved, relPath: '' };
  }

  const cleanSegments = [];
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new FileOpError(400, '非法路径片段');
    }
    cleanSegments.push(validateSegment(seg));
  }

  const rootResolved = path.resolve(storageRoot);
  const absPath = path.resolve(rootResolved, ...cleanSegments);
  if (!isPathInside(rootResolved, absPath)) {
    throw new FileOpError(403, '路径越界，已拒绝访问');
  }

  if (checkSymlink && fs.existsSync(rootResolved)) {
    const rootReal = fs.realpathSync(rootResolved);
    if (fs.existsSync(absPath)) {
      const targetReal = fs.realpathSync(absPath);
      if (!isPathInside(rootReal, targetReal)) {
        throw new FileOpError(403, '禁止通过符号链接访问存储目录外部');
      }
    } else {
      // Check nearest existing ancestor
      let cur = path.dirname(absPath);
      while (cur && isPathInside(rootResolved, cur)) {
        if (fs.existsSync(cur)) {
          const curReal = fs.realpathSync(cur);
          if (!isPathInside(rootReal, curReal)) {
            throw new FileOpError(403, '禁止通过符号链接写入存储目录外部');
          }
          break;
        }
        const parent = path.dirname(cur);
        if (parent === cur) break;
        cur = parent;
      }
    }
  }

  return { absPath, relPath: cleanSegments.join('/') };
}

/**
 * Classifies a file extension for UI presentation.
 */
export function classifyFile(name) {
  const ext = path.extname(name).toLowerCase();
  if (IMAGE_EXTS.has(ext)) {
    return { extGroup: 'img', typeLabel: '图片', isMedia: true, mediaKind: 'image', isHeic: HEIC_EXTS.has(ext) };
  }
  if (VIDEO_EXTS.has(ext)) {
    return { extGroup: 'vid', typeLabel: '视频', isMedia: true, mediaKind: 'video', isHeic: false };
  }
  if (ext === '.pdf') return { extGroup: 'pdf', typeLabel: 'PDF 文档', isMedia: false };
  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') return { extGroup: 'xls', typeLabel: 'Excel 表格', isMedia: false };
  if (ext === '.docx' || ext === '.doc') return { extGroup: 'doc', typeLabel: 'Word 文档', isMedia: false };
  if (ext === '.pptx' || ext === '.ppt') return { extGroup: 'doc', typeLabel: 'PPT 演示', isMedia: false };
  if (ext === '.txt' || ext === '.md' || ext === '.log' || ext === '.json') return { extGroup: 'txt', typeLabel: '文本文件', isMedia: false };
  if (ext === '.zip' || ext === '.7z' || ext === '.rar' || ext === '.tar' || ext === '.gz') return { extGroup: 'txt', typeLabel: '压缩包', isMedia: false };
  if (ext === '.mp3' || ext === '.wav' || ext === '.m4a' || ext === '.flac' || ext === '.ogg') return { extGroup: 'txt', typeLabel: '音频', isMedia: false };
  return { extGroup: 'txt', typeLabel: ext ? `${ext.slice(1).toUpperCase()} 文件` : '文件', isMedia: false };
}

export function getMimeType(name) {
  const ext = path.extname(name).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

/**
 * Lists directory contents: folders first, then files, both newest-first.
 */
export function listDirectory(storageRoot, dirRel = '') {
  const { absPath, relPath } = resolveSafePath(storageRoot, dirRel, { allowRoot: true });
  if (!fs.existsSync(absPath)) {
    throw new FileOpError(404, '目录不存在');
  }
  const dirStat = fs.statSync(absPath);
  if (!dirStat.isDirectory()) {
    throw new FileOpError(400, '目标不是文件夹');
  }

  const entries = fs.readdirSync(absPath, { withFileTypes: true });
  const folders = [];
  const files = [];

  for (const ent of entries) {
    if (
      ent.name === '.filenet-temp' ||
      ent.name.startsWith('.filenet-tmp-') ||
      ent.name.startsWith('.filenet-probe-')
    ) continue;
    const childAbs = path.join(absPath, ent.name);
    let st;
    try {
      st = fs.lstatSync(childAbs);
      if (st.isSymbolicLink()) {
        // Verify symlink doesn't escape storageRoot before exposing it
        const rootReal = fs.realpathSync(path.resolve(storageRoot));
        const targetReal = fs.realpathSync(childAbs);
        if (!isPathInside(rootReal, targetReal)) continue;
        st = fs.statSync(childAbs);
      }
    } catch {
      continue;
    }

    const childRel = relPath ? `${relPath}/${ent.name}` : ent.name;
    if (st.isDirectory()) {
      let childCount = 0;
      try {
        const sub = fs.readdirSync(childAbs);
        childCount = sub.filter(
          n => n !== '.filenet-temp' && !n.startsWith('.filenet-tmp-') && !n.startsWith('.filenet-probe-')
        ).length;
      } catch {
        childCount = 0;
      }
      folders.push({
        kind: 'folder',
        name: ent.name,
        path: childRel,
        type: '文件夹',
        extGroup: 'folder',
        size: 0,
        childCount,
        mtimeMs: Math.round(st.mtimeMs),
      });
    } else if (st.isFile()) {
      const info = classifyFile(ent.name);
      files.push({
        kind: 'file',
        name: ent.name,
        path: childRel,
        type: info.typeLabel,
        extGroup: info.extGroup,
        isMedia: Boolean(info.isMedia),
        mediaKind: info.mediaKind || null,
        isHeic: Boolean(info.isHeic),
        size: st.size,
        mtimeMs: Math.round(st.mtimeMs),
      });
    }
  }

  folders.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name, 'zh-CN'));

  const breadcrumbs = [{ name: '我的文件', path: '' }];
  if (relPath) {
    const parts = relPath.split('/');
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      breadcrumbs.push({ name: part, path: acc });
    }
  }

  return {
    dir: relPath,
    breadcrumbs,
    items: [...folders, ...files],
  };
}

/**
 * Lists all folders recursively for the Move picker.
 */
export function listFolderTree(storageRoot) {
  const rootResolved = path.resolve(storageRoot);
  const rootReal = fs.existsSync(rootResolved) ? fs.realpathSync(rootResolved) : rootResolved;
  const result = [{ name: '我的文件', path: '', depth: 0 }];
  const MAX_FOLDERS = 500;
  const MAX_DEPTH = 10;

  function walk(absDir, relDir, depth) {
    if (depth > MAX_DEPTH || result.length >= MAX_FOLDERS) return;
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    const dirs = [];
    for (const ent of entries) {
      if (
        ent.name === '.filenet-temp' ||
        ent.name.startsWith('.filenet-tmp-') ||
        ent.name.startsWith('.filenet-probe-')
      ) continue;
      const childAbs = path.join(absDir, ent.name);
      try {
        const lst = fs.lstatSync(childAbs);
        let isDir = lst.isDirectory();
        if (lst.isSymbolicLink()) {
          const targetReal = fs.realpathSync(childAbs);
          if (!isPathInside(rootReal, targetReal)) continue;
          isDir = fs.statSync(childAbs).isDirectory();
        }
        if (isDir) dirs.push({ name: ent.name, abs: childAbs });
      } catch {
        continue;
      }
    }
    dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    for (const d of dirs) {
      if (result.length >= MAX_FOLDERS) break;
      const childRel = relDir ? `${relDir}/${d.name}` : d.name;
      result.push({ name: d.name, path: childRel, depth });
      walk(d.abs, childRel, depth + 1);
    }
  }

  if (fs.existsSync(rootResolved)) {
    walk(rootResolved, '', 1);
  }
  return result;
}

/**
 * Creates a new directory inside parentDir.
 */
export function createFolder(storageRoot, parentDirRel, rawName) {
  const name = validateSegment(rawName);
  const parent = resolveSafePath(storageRoot, parentDirRel || '', { allowRoot: true });
  if (!fs.existsSync(parent.absPath) || !fs.statSync(parent.absPath).isDirectory()) {
    throw new FileOpError(404, '上级目录不存在');
  }
  const targetRel = parent.relPath ? `${parent.relPath}/${name}` : name;
  const target = resolveSafePath(storageRoot, targetRel, { allowRoot: false });
  if (fs.existsSync(target.absPath)) {
    throw new FileOpError(409, `已存在同名文件或文件夹「${name}」`);
  }
  fs.mkdirSync(target.absPath);
  return { path: target.relPath, name };
}

/**
 * Renames a file or folder within the same parent directory.
 */
export function renameItem(storageRoot, relPath, rawNewName) {
  const newName = validateSegment(rawNewName);
  const src = resolveSafePath(storageRoot, relPath, { allowRoot: false });
  if (!fs.existsSync(src.absPath)) {
    throw new FileOpError(404, '文件或文件夹不存在');
  }
  const parentRel = src.relPath.includes('/')
    ? src.relPath.slice(0, src.relPath.lastIndexOf('/'))
    : '';
  const destRel = parentRel ? `${parentRel}/${newName}` : newName;
  const dest = resolveSafePath(storageRoot, destRel, { allowRoot: false });

  if (src.relPath === dest.relPath) {
    return { path: dest.relPath, name: newName };
  }

  const sameCaseInsensitive =
    process.platform === 'win32' &&
    src.absPath.toLowerCase() === dest.absPath.toLowerCase();

  if (!sameCaseInsensitive && fs.existsSync(dest.absPath)) {
    throw new FileOpError(409, `已存在同名文件或文件夹「${newName}」`);
  }

  fs.renameSync(src.absPath, dest.absPath);
  return { path: dest.relPath, name: newName };
}

/**
 * Moves a file or folder to destDirRel.
 */
export function moveItem(storageRoot, srcRelPath, destDirRel = '') {
  const src = resolveSafePath(storageRoot, srcRelPath, { allowRoot: false });
  if (!fs.existsSync(src.absPath)) {
    throw new FileOpError(404, '源项目不存在');
  }
  const destDir = resolveSafePath(storageRoot, destDirRel, { allowRoot: true });
  if (!fs.existsSync(destDir.absPath) || !fs.statSync(destDir.absPath).isDirectory()) {
    throw new FileOpError(404, '目标文件夹不存在');
  }

  const baseName = path.basename(src.absPath);
  const destRel = destDir.relPath ? `${destDir.relPath}/${baseName}` : baseName;
  const dest = resolveSafePath(storageRoot, destRel, { allowRoot: false });

  if (src.relPath === dest.relPath) {
    return { path: dest.relPath, name: baseName };
  }

  // Prevent moving a folder into itself or its descendant
  if (fs.statSync(src.absPath).isDirectory() && isPathInside(src.absPath, destDir.absPath)) {
    throw new FileOpError(400, '不能把文件夹移动到它自身或子文件夹中');
  }

  if (fs.existsSync(dest.absPath)) {
    throw new FileOpError(409, `目标位置已存在同名项目「${baseName}」`);
  }

  fs.renameSync(src.absPath, dest.absPath);
  return { path: dest.relPath, name: baseName };
}

/**
 * Deletes a file or recursively deletes a folder.
 */
export function deleteItem(storageRoot, relPath) {
  const target = resolveSafePath(storageRoot, relPath, { allowRoot: false });
  if (!fs.existsSync(target.absPath)) {
    throw new FileOpError(404, '文件或文件夹不存在');
  }
  const st = fs.lstatSync(target.absPath);
  if (st.isDirectory()) {
    fs.rmSync(target.absPath, { recursive: true, force: false });
  } else {
    fs.unlinkSync(target.absPath);
  }
  return { deleted: target.relPath };
}

/**
 * Finds a unique filename in dirAbs using "name (1).ext", "name (2).ext", ...
 */
export function pickUniqueFilename(dirAbs, baseName) {
  const ext = path.extname(baseName);
  const stem = ext ? baseName.slice(0, -ext.length) : baseName;
  let candidate = baseName;
  let idx = 1;
  while (fs.existsSync(path.join(dirAbs, candidate))) {
    candidate = `${stem} (${idx})${ext}`;
    idx += 1;
    if (idx > 9999) {
      throw new FileOpError(409, '同名文件过多，请重命名后再上传');
    }
  }
  return candidate;
}

/**
 * Streams raw HTTP request body directly to a temp file on disk, then atomically renames
 * with duplicate auto-renaming. Cleans up temp file on abort or error.
 */
export function handleStreamingUpload(req, storageRoot, dirRel, rawName) {
  return new Promise((resolve, reject) => {
    let dirResolved;
    let cleanName;
    try {
      dirResolved = resolveSafePath(storageRoot, dirRel || '', { allowRoot: true });
      if (!fs.existsSync(dirResolved.absPath) || !fs.statSync(dirResolved.absPath).isDirectory()) {
        throw new FileOpError(404, '上传目标目录不存在');
      }
      // Strip any path prefix from browser filename
      const justBase = String(rawName || '').replace(/^.*[\\/]/, '');
      cleanName = validateSegment(justBase);
    } catch (err) {
      req.resume();
      return reject(err);
    }

    const tmpName = `.filenet-tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const tmpAbs = path.join(dirResolved.absPath, tmpName);
    let settled = false;
    let bytesWritten = 0;

    const cleanup = () => {
      try {
        if (fs.existsSync(tmpAbs)) fs.unlinkSync(tmpAbs);
      } catch {}
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { ws.destroy(); } catch {}
      cleanup();
      reject(err);
    };

    const ws = fs.createWriteStream(tmpAbs, { flags: 'wx' });

    ws.on('error', (err) => {
      fail(new FileOpError(500, `写入文件失败：${err.message}`));
    });

    req.on('data', (chunk) => {
      bytesWritten += chunk.length;
    });

    req.on('aborted', () => {
      fail(new FileOpError(499, '上传已取消'));
    });

    req.on('error', (err) => {
      fail(new FileOpError(400, `读取上传流失败：${err.message}`));
    });

    ws.on('finish', () => {
      if (settled) return;
      if (req.aborted || !req.complete) {
        return fail(new FileOpError(499, '上传未完成'));
      }
      try {
        const finalName = pickUniqueFilename(dirResolved.absPath, cleanName);
        const finalAbs = path.join(dirResolved.absPath, finalName);
        fs.renameSync(tmpAbs, finalAbs);
        const st = fs.statSync(finalAbs);
        const finalRel = dirResolved.relPath ? `${dirResolved.relPath}/${finalName}` : finalName;
        settled = true;
        resolve({
          name: finalName,
          path: finalRel,
          size: st.size,
          bytesWritten,
          renamed: finalName !== cleanName,
          mtimeMs: Math.round(st.mtimeMs),
        });
      } catch (err) {
        fail(new FileOpError(500, `保存文件失败：${err.message}`));
      }
    });

    req.pipe(ws);
  });
}

/**
 * Encodes Content-Disposition filename safely for UTF-8 + ASCII fallback.
 */
function buildContentDisposition(dispositionType, filename) {
  const asciiFallback = filename
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * Streams an absolute file path with full HTTP Range (206) support.
 */
export function streamAbsoluteFile(req, res, absPath, displayName, forceDownload = false) {
  if (!fs.existsSync(absPath)) {
    throw new FileOpError(404, '文件不存在');
  }
  const st = fs.statSync(absPath);
  if (!st.isFile()) {
    throw new FileOpError(400, '不能直接下载文件夹');
  }

  const fileName = displayName || path.basename(absPath);
  const mime = getMimeType(fileName);
  const allowInline = !forceDownload && SAFE_INLINE_MIMES.has(mime);
  const disposition = buildContentDisposition(allowInline ? 'inline' : 'attachment', fileName);
  const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;

  const baseHeaders = {
    'Content-Type': allowInline ? mime : 'application/octet-stream',
    'Content-Disposition': disposition,
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Last-Modified': st.mtime.toUTCString(),
    'Cache-Control': 'private, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  };

  if (req.headers['if-none-match'] === etag && !req.headers.range) {
    res.writeHead(304, baseHeaders);
    res.end();
    return;
  }

  const totalSize = st.size;
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${totalSize}` });
      res.end();
      return;
    }

    let start;
    let end;
    if (match[1] === '' && match[2] === '') {
      res.writeHead(416, { 'Content-Range': `bytes */${totalSize}` });
      res.end();
      return;
    } else if (match[1] === '') {
      const suffix = Number(match[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        res.writeHead(416, { 'Content-Range': `bytes */${totalSize}` });
        res.end();
        return;
      }
      start = Math.max(0, totalSize - suffix);
      end = totalSize - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === '' ? totalSize - 1 : Number(match[2]);
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      start >= totalSize ||
      end < start
    ) {
      res.writeHead(416, { 'Content-Range': `bytes */${totalSize}` });
      res.end();
      return;
    }
    if (end >= totalSize) end = totalSize - 1;

    const chunkLen = end - start + 1;
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': String(chunkLen),
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const rs = fs.createReadStream(absPath, { start, end });
    rs.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    res.on('close', () => rs.destroy());
    rs.pipe(res);
    return;
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': String(totalSize),
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const rs = fs.createReadStream(absPath);
  rs.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  res.on('close', () => rs.destroy());
  rs.pipe(res);
}

/**
 * Streams a file with full HTTP Range (206) support.
 */
export function streamFileRaw(req, res, storageRoot, relPath, forceDownload = false) {
  const target = resolveSafePath(storageRoot, relPath, { allowRoot: false });
  streamAbsoluteFile(req, res, target.absPath, path.basename(target.absPath), forceDownload);
}

/* ============================================================================
   Optional ffmpeg thumbnail / HEIC preview cache (bounded concurrency)
   ============================================================================ */
let activeFfmpegJobs = 0;
const MAX_FFMPEG_JOBS = 2;
const pendingJobs = [];
const inflightMap = new Map();

function runQueuedFfmpeg(key, fn) {
  if (inflightMap.has(key)) return inflightMap.get(key);
  const p = new Promise((resolve, reject) => {
    const start = () => {
      activeFfmpegJobs += 1;
      Promise.resolve()
        .then(fn)
        .then(resolve, reject)
        .finally(() => {
          activeFfmpegJobs -= 1;
          inflightMap.delete(key);
          const next = pendingJobs.shift();
          if (next) next();
        });
    };
    if (activeFfmpegJobs < MAX_FFMPEG_JOBS) start();
    else pendingJobs.push(start);
  });
  inflightMap.set(key, p);
  return p;
}

function generateThumbWithFfmpeg(inputPath, outputPath, isVideo, mode) {
  return new Promise((resolve, reject) => {
    const maxDim = mode === 'preview' ? 1600 : 160;
    const vf = mode === 'preview'
      ? `scale='min(${maxDim},iw)':'min(${maxDim},ih)':force_original_aspect_ratio=decrease`
      : `scale=${maxDim}:${maxDim}:force_original_aspect_ratio=increase,crop=${maxDim}:${maxDim}`;

    const args = isVideo
      ? ['-y', '-ss', '00:00:01', '-i', inputPath, '-frames:v', '1', '-vf', vf, '-q:v', '4', outputPath]
      : ['-y', '-i', inputPath, '-frames:v', '1', '-vf', vf, '-q:v', mode === 'preview' ? '3' : '5', outputPath];

    const proc = spawn('ffmpeg', args, { windowsHide: true, stdio: 'ignore' });
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch {}
      reject(new Error('ffmpeg timeout'));
    }, 15000);
    timer.unref();

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
        resolve(outputPath);
      } else {
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
        reject(new Error(`ffmpeg exited ${code}`));
      }
    });
  });
}

/**
 * Serves cached JPEG thumbnail or HEIC preview for an absolute media file path via ffmpeg.
 */
export async function serveThumbnailByAbsPath(req, res, absPath, displayName, stateDir, thumbnailsEnabled, ffmpegInfo, mode = 'thumb') {
  if (!thumbnailsEnabled || !ffmpegInfo?.available) {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (!absPath || !fs.existsSync(absPath)) {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  const st = fs.statSync(absPath);
  if (!st.isFile()) {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  const info = classifyFile(displayName || absPath);
  if (!info.isMedia) {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  const thumbMode = mode === 'preview' ? 'preview' : 'thumb';
  const cacheKey = crypto
    .createHash('sha256')
    .update(`${absPath}|${st.size}|${Math.round(st.mtimeMs)}|${thumbMode}`)
    .digest('hex');

  const thumbDir = path.join(stateDir, 'thumbnails');
  fs.mkdirSync(thumbDir, { recursive: true });
  const cacheFile = path.join(thumbDir, `${cacheKey}.jpg`);

  try {
    if (!fs.existsSync(cacheFile)) {
      const tmpFile = path.join(thumbDir, `.tmp-${cacheKey}-${process.pid}.jpg`);
      await runQueuedFfmpeg(cacheKey, async () => {
        if (fs.existsSync(cacheFile)) return;
        try {
          await generateThumbWithFfmpeg(absPath, tmpFile, info.mediaKind === 'video', thumbMode);
          fs.renameSync(tmpFile, cacheFile);
        } catch (err) {
          if (info.mediaKind === 'video') {
            await new Promise((resolve, reject) => {
              const vf = `scale=160:160:force_original_aspect_ratio=increase,crop=160:160`;
              const proc = spawn('ffmpeg', ['-y', '-i', absPath, '-frames:v', '1', '-vf', vf, '-q:v', '5', tmpFile], {
                windowsHide: true,
                stdio: 'ignore',
              });
              proc.on('error', reject);
              proc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
            });
            fs.renameSync(tmpFile, cacheFile);
          } else {
            throw err;
          }
        } finally {
          try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch {}
        }
      });
    }

    if (!fs.existsSync(cacheFile)) {
      res.writeHead(204, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    const buf = fs.readFileSync(cacheFile);
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(buf.length),
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(buf);
  } catch {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
  }
}

/**
 * Serves cached JPEG thumbnail or HEIC preview via ffmpeg.
 * Returns 204 No Content cleanly if unavailable so the UI falls back smoothly without 404 console noise.
 */
export async function serveThumbnail(req, res, storageRoot, relPath, stateDir, thumbnailsEnabled, ffmpegInfo, mode = 'thumb') {
  const target = resolveSafePath(storageRoot, relPath, { allowRoot: false });
  return serveThumbnailByAbsPath(req, res, target.absPath, path.basename(target.absPath), stateDir, thumbnailsEnabled, ffmpegInfo, mode);
}
