import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from './config.mjs';
import {
  FileOpError,
  classifyFile,
  pickUniqueFilename,
  resolveSafePath,
  validateSegment,
} from './files.mjs';

export const TEMP_DIR_NAME = '.filenet-temp';

/**
 * Returns local calendar day key (YYYY-MM-DD) for the given timestamp.
 */
export function localDayKey(ms = Date.now()) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export class TempFilesStore {
  constructor(stateDir, getStorageRoot) {
    this.metaPath = path.join(stateDir, 'temp-files.json');
    this.getStorageRoot = getStorageRoot; // () => string
    this.items = [];
    this.clients = new Set();
    this._load();
    // Check every 5 minutes (plus on every list/upload/stream) to auto-clean yesterday's files
    this._pruneTimer = setInterval(() => {
      if (this.prune()) {
        this._save();
        this.broadcast('update');
      }
    }, 5 * 60_000);
    this._pruneTimer.unref();
  }

  _tempDir() {
    const root = this.getStorageRoot();
    return path.join(path.resolve(root), TEMP_DIR_NAME);
  }

  _ensureTempDir() {
    const dir = this._tempDir();
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  _safeUnlink(absPath) {
    try {
      if (absPath && fs.existsSync(absPath)) fs.unlinkSync(absPath);
    } catch {}
  }

  _resolveBlobPath(storedName, dirOverride) {
    if (!storedName || typeof storedName !== 'string') return '';
    if (storedName.includes('/') || storedName.includes('\\') || storedName.includes('..') || storedName.includes(':')) {
      return '';
    }
    const dir = dirOverride || this._tempDir();
    return path.join(dir, storedName);
  }

  _load() {
    try {
      if (fs.existsSync(this.metaPath)) {
        const raw = fs.readFileSync(this.metaPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.items = parsed.filter(
            (x) =>
              x &&
              typeof x.id === 'string' &&
              typeof x.name === 'string' &&
              typeof x.storedName === 'string' &&
              typeof x.dayKey === 'string' &&
              Number.isFinite(x.createdAt)
          );
        }
      }
    } catch {
      this.items = [];
    }
    if (this.prune()) {
      this._save();
    }
  }

  _save() {
    writeJsonAtomic(this.metaPath, this.items);
  }

  /**
   * Removes any item not from today's local calendar day, missing blobs,
   * and orphaned files inside .filenet-temp/. Returns true if metadata changed.
   */
  prune(now = Date.now()) {
    const today = localDayKey(now);
    const keep = [];
    const liveStoredNames = new Set();
    let changed = false;

    for (const item of this.items) {
      const blobAbs = item.absPath && fs.existsSync(item.absPath)
        ? item.absPath
        : this._resolveBlobPath(item.storedName);

      if (item.dayKey !== today) {
        this._safeUnlink(blobAbs);
        changed = true;
        continue;
      }

      if (!blobAbs || !fs.existsSync(blobAbs)) {
        changed = true;
        continue;
      }

      keep.push(item);
      liveStoredNames.add(item.storedName);
    }

    this.items = keep;

    // Clean orphaned files older than current temp blobs (skip active .filenet-tmp-* uploads)
    const dir = this._tempDir();
    if (fs.existsSync(dir)) {
      try {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!ent.isFile()) continue;
          if (ent.name.startsWith('.filenet-tmp-')) {
            // Remove stale aborted temp uploads older than 6 hours
            try {
              const st = fs.statSync(path.join(dir, ent.name));
              if (now - st.mtimeMs > 6 * 3600 * 1000) {
                this._safeUnlink(path.join(dir, ent.name));
              }
            } catch {}
            continue;
          }
          if (!liveStoredNames.has(ent.name)) {
            this._safeUnlink(path.join(dir, ent.name));
          }
        }
      } catch {}
    }

    return changed;
  }

  _serialize(item) {
    return {
      id: item.id,
      name: item.name,
      size: item.size,
      type: item.type,
      extGroup: item.extGroup,
      isMedia: Boolean(item.isMedia),
      mediaKind: item.mediaKind || null,
      isHeic: Boolean(item.isHeic),
      device: item.device,
      dayKey: item.dayKey,
      createdAt: item.createdAt,
    };
  }

  list(now = Date.now()) {
    if (this.prune(now)) {
      this._save();
    }
    return {
      dayKey: localDayKey(now),
      items: this.items.map((x) => this._serialize(x)),
    };
  }

  getById(id, now = Date.now()) {
    if (this.prune(now)) {
      this._save();
    }
    const item = this.items.find((x) => x.id === id);
    if (!item) return null;
    const absPath = item.absPath && fs.existsSync(item.absPath)
      ? item.absPath
      : this._resolveBlobPath(item.storedName);
    if (!absPath || !fs.existsSync(absPath)) return null;
    return { item, absPath };
  }

  handleUpload(req, rawName, rawDevice) {
    return new Promise((resolve, reject) => {
      let cleanName;
      let tempDir;
      try {
        const justBase = String(rawName || '').replace(/^.*[\\/]/, '');
        cleanName = validateSegment(justBase);
        tempDir = this._ensureTempDir();
      } catch (err) {
        req.resume();
        return reject(err);
      }

      const cleanDevice =
        typeof rawDevice === 'string' && rawDevice.trim()
          ? rawDevice.trim().slice(0, 40)
          : '未知设备';

      const now = Date.now();
      const id = `tf_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const rawExt = path.extname(cleanName).toLowerCase();
      const safeExt = /^\.[a-z0-9]{1,12}$/.test(rawExt) ? rawExt : '';
      const storedName = `${id}${safeExt}`;
      const tmpAbs = path.join(tempDir, `.filenet-tmp-${process.pid}-${id}`);
      const finalAbs = path.join(tempDir, storedName);

      let settled = false;
      const cleanup = () => this._safeUnlink(tmpAbs);
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { ws.destroy(); } catch {}
        cleanup();
        reject(err);
      };

      const ws = fs.createWriteStream(tmpAbs, { flags: 'wx' });
      ws.on('error', (err) => fail(new FileOpError(500, `写入临时文件失败：${err.message}`)));
      req.on('aborted', () => fail(new FileOpError(499, '上传已取消')));
      req.on('error', (err) => fail(new FileOpError(400, `读取上传流失败：${err.message}`)));

      ws.on('finish', () => {
        if (settled) return;
        if (req.aborted || !req.complete) {
          return fail(new FileOpError(499, '上传未完成'));
        }
        try {
          fs.renameSync(tmpAbs, finalAbs);
          const st = fs.statSync(finalAbs);
          const info = classifyFile(cleanName);
          const entry = {
            id,
            name: cleanName,
            storedName,
            absPath: finalAbs,
            size: st.size,
            type: info.typeLabel,
            extGroup: info.extGroup,
            isMedia: Boolean(info.isMedia),
            mediaKind: info.mediaKind || null,
            isHeic: Boolean(info.isHeic),
            device: cleanDevice,
            dayKey: localDayKey(now),
            createdAt: now,
          };
          this.items.unshift(entry);
          this.prune(now);
          this._save();
          this.broadcast('update');
          settled = true;
          resolve(this._serialize(entry));
        } catch (err) {
          this._safeUnlink(finalAbs);
          fail(new FileOpError(500, `保存临时文件失败：${err.message}`));
        }
      });

      req.pipe(ws);
    });
  }

  /**
   * Copies a temporary transfer file into permanent storageRoot/destDirRel.
   * Keeps the temp copy intact for the rest of today so other devices can still grab it.
   */
  saveToPermanent(id, destDirRel = '') {
    const found = this.getById(id);
    if (!found) {
      throw new FileOpError(404, '临时文件不存在或已过期清理');
    }
    const storageRoot = this.getStorageRoot();
    const destResolved = resolveSafePath(storageRoot, destDirRel || '', { allowRoot: true });
    if (!fs.existsSync(destResolved.absPath) || !fs.statSync(destResolved.absPath).isDirectory()) {
      throw new FileOpError(404, '目标文件夹不存在');
    }
    const finalName = pickUniqueFilename(destResolved.absPath, found.item.name);
    const finalAbs = path.join(destResolved.absPath, finalName);
    fs.copyFileSync(found.absPath, finalAbs);
    const finalRel = destResolved.relPath ? `${destResolved.relPath}/${finalName}` : finalName;
    return {
      name: finalName,
      path: finalRel,
      renamed: finalName !== found.item.name,
    };
  }

  remove(id) {
    const idx = this.items.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    const [removed] = this.items.splice(idx, 1);
    const absPath = removed.absPath && fs.existsSync(removed.absPath)
      ? removed.absPath
      : this._resolveBlobPath(removed.storedName);
    this._safeUnlink(absPath);
    this._save();
    this.broadcast('update');
    return true;
  }

  clear() {
    for (const item of this.items) {
      const absPath = item.absPath && fs.existsSync(item.absPath)
        ? item.absPath
        : this._resolveBlobPath(item.storedName);
      this._safeUnlink(absPath);
    }
    this.items = [];
    this._save();
    this.broadcast('update');
  }

  subscribe(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });

    const payload = JSON.stringify(this.list());
    res.write(`event: init\ndata: ${payload}\n\n`);

    const keepalive = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 25_000);
    keepalive.unref();

    const client = { res, keepalive };
    this.clients.add(client);

    const cleanup = () => {
      clearInterval(keepalive);
      this.clients.delete(client);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  }

  broadcast(eventName = 'update') {
    if (this.clients.size === 0) return;
    const payload = JSON.stringify(this.list());
    const frame = `event: ${eventName}\ndata: ${payload}\n\n`;
    for (const client of this.clients) {
      try {
        client.res.write(frame);
      } catch {
        clearInterval(client.keepalive);
        this.clients.delete(client);
      }
    }
  }

  close() {
    clearInterval(this._pruneTimer);
    for (const client of this.clients) {
      clearInterval(client.keepalive);
      try { client.res.end(); } catch {}
    }
    this.clients.clear();
  }
}
