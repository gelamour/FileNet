import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from './config.mjs';

export const MAX_CLIP_CHARS = 5000;
export const MAX_CLIP_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB per clipboard image

/**
 * Detects safe raster image format from magic bytes (rejects SVG / HTML / arbitrary files).
 */
function detectRasterImageType(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 && (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61) {
    return { mime: 'image/gif', ext: '.gif' };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { mime: 'image/bmp', ext: '.bmp' };
  }
  return null;
}

export class ClipboardStore {
  constructor(stateDir, getLimits) {
    this.filePath = path.join(stateDir, 'clipboard.json');
    this.imageDir = path.join(stateDir, 'clipboard-images');
    this.getLimits = getLimits; // () => ({ ttlHours, maxItems, autoReadClipboard })
    this.items = [];
    this.clients = new Set();
    this._load();
    this._pruneTimer = setInterval(() => {
      if (this.prune()) {
        this._save();
        this.broadcast('update');
      }
    }, 60_000);
    this._pruneTimer.unref();
  }

  _safeUnlink(absPath) {
    try {
      if (absPath && fs.existsSync(absPath)) fs.unlinkSync(absPath);
    } catch {}
  }

  _imageBlobPath(storedName) {
    if (!storedName || typeof storedName !== 'string') return '';
    if (storedName.includes('/') || storedName.includes('\\') || storedName.includes('..') || storedName.includes(':')) {
      return '';
    }
    return path.join(this.imageDir, storedName);
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.items = parsed.filter(
            (x) =>
              x &&
              typeof x.id === 'string' &&
              Number.isFinite(x.createdAt) &&
              (x.kind === 'image' ? typeof x.storedName === 'string' : typeof x.text === 'string')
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
    writeJsonAtomic(this.filePath, this.items);
  }

  /**
   * Prunes expired entries, missing image blobs, enforces maxItems, and removes orphaned blobs.
   */
  prune(now = Date.now()) {
    const { ttlHours, maxItems } = this.getLimits();
    const cutoff = now - ttlHours * 3600 * 1000;
    const before = this.items.length;

    let alive = [];
    for (const item of this.items) {
      if (item.createdAt < cutoff) {
        if (item.kind === 'image') this._safeUnlink(this._imageBlobPath(item.storedName));
        continue;
      }
      if (item.kind === 'image') {
        const blob = this._imageBlobPath(item.storedName);
        if (!blob || !fs.existsSync(blob)) continue;
      }
      alive.push(item);
    }

    if (alive.length > maxItems) {
      const dropped = alive.slice(maxItems);
      alive = alive.slice(0, maxItems);
      for (const d of dropped) {
        if (d.kind === 'image') this._safeUnlink(this._imageBlobPath(d.storedName));
      }
    }

    const changed = alive.length !== before;
    this.items = alive;

    // Clean orphaned image blobs
    if (fs.existsSync(this.imageDir)) {
      const liveNames = new Set(
        this.items.filter((x) => x.kind === 'image' && x.storedName).map((x) => x.storedName)
      );
      try {
        for (const ent of fs.readdirSync(this.imageDir, { withFileTypes: true })) {
          if (!ent.isFile()) continue;
          if (ent.name.startsWith('.tmp-')) {
            try {
              const st = fs.statSync(path.join(this.imageDir, ent.name));
              if (now - st.mtimeMs > 3600 * 1000) {
                this._safeUnlink(path.join(this.imageDir, ent.name));
              }
            } catch {}
            continue;
          }
          if (!liveNames.has(ent.name)) {
            this._safeUnlink(path.join(this.imageDir, ent.name));
          }
        }
      } catch {}
    }

    return changed;
  }

  _serialize(item) {
    if (item.kind === 'image') {
      return {
        id: item.id,
        kind: 'image',
        name: item.name,
        mime: item.mime,
        size: item.size,
        text: item.text || '',
        hasOcr: typeof item.ocrText === 'string',
        device: item.device,
        createdAt: item.createdAt,
      };
    }
    return {
      id: item.id,
      kind: 'text',
      text: item.text,
      device: item.device,
      createdAt: item.createdAt,
      isUrl: Boolean(item.isUrl),
    };
  }

  list(now = Date.now()) {
    if (this.prune(now)) {
      this._save();
    }
    const limits = this.getLimits();
    return {
      items: this.items.map((x) => this._serialize(x)),
      ttlHours: limits.ttlHours,
      maxItems: limits.maxItems,
      autoReadClipboard: limits.autoReadClipboard !== false,
    };
  }

  add({ text, device }, now = Date.now()) {
    if (typeof text !== 'string') {
      const err = new Error('请输入有效的文本内容');
      err.status = 400;
      throw err;
    }
    const trimmedCheck = text.trim();
    if (!trimmedCheck) {
      const err = new Error('内容不能为空');
      err.status = 400;
      throw err;
    }
    if (text.length > MAX_CLIP_CHARS) {
      const err = new Error(`单条内容最多 ${MAX_CLIP_CHARS} 个字符`);
      err.status = 400;
      throw err;
    }

    const cleanDevice =
      typeof device === 'string' && device.trim()
        ? device.trim().slice(0, 40)
        : '未知设备';

    const item = {
      id: `c_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      kind: 'text',
      text,
      device: cleanDevice,
      createdAt: now,
      isUrl: /^https?:\/\/\S+$/i.test(trimmedCheck),
    };

    this.items.unshift(item);
    this.prune(now);
    this._save();
    this.broadcast('update');
    return this._serialize(item);
  }

  getImageById(id, now = Date.now()) {
    if (this.prune(now)) {
      this._save();
    }
    const item = this.items.find((x) => x.id === id && x.kind === 'image');
    if (!item) return null;
    const absPath = this._imageBlobPath(item.storedName);
    if (!absPath || !fs.existsSync(absPath)) return null;
    return { item: this._serialize(item), absPath };
  }

  addImageFromRequest(req, { name, device, caption }, now = Date.now()) {
    return new Promise((resolve, reject) => {
      fs.mkdirSync(this.imageDir, { recursive: true });
      const id = `ci_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const tmpAbs = path.join(this.imageDir, `.tmp-${process.pid}-${id}`);
      const headerChunks = [];
      let headerBytes = 0;
      let totalBytes = 0;
      let settled = false;

      const fail = (status, message) => {
        if (settled) return;
        settled = true;
        try { ws.destroy(); } catch {}
        this._safeUnlink(tmpAbs);
        try { req.resume(); } catch {}
        const err = new Error(message);
        err.status = status;
        reject(err);
      };

      const ws = fs.createWriteStream(tmpAbs, { flags: 'wx' });
      ws.on('error', (err) => fail(500, `写入图片失败：${err.message}`));
      req.on('aborted', () => fail(499, '上传已取消'));
      req.on('error', (err) => fail(400, `读取图片流失败：${err.message}`));

      req.on('data', (chunk) => {
        if (settled) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_CLIP_IMAGE_BYTES) {
          return fail(413, `剪贴板图片大小不能超过 ${Math.round(MAX_CLIP_IMAGE_BYTES / 1048576)} MB`);
        }
        if (headerBytes < 16) {
          const need = 16 - headerBytes;
          const slice = chunk.subarray(0, need);
          headerChunks.push(slice);
          headerBytes += slice.length;
        }
      });

      ws.on('finish', () => {
        if (settled) return;
        if (req.aborted || !req.complete) {
          return fail(499, '上传未完成');
        }
        if (totalBytes === 0) {
          return fail(400, '图片内容为空');
        }
        const detected = detectRasterImageType(Buffer.concat(headerChunks));
        if (!detected) {
          return fail(400, '仅支持 PNG、JPG、GIF、WebP、BMP 格式图片');
        }

        const storedName = `${id}${detected.ext}`;
        const finalAbs = path.join(this.imageDir, storedName);
        try {
          fs.renameSync(tmpAbs, finalAbs);
        } catch (err) {
          return fail(500, `保存图片失败：${err.message}`);
        }

        const rawBase = String(name || '').replace(/^.*[\\/]/, '').trim();
        const safeName = rawBase && !/[<>:"/\\|?*\x00-\x1f]/.test(rawBase)
          ? rawBase.slice(0, 120)
          : `剪贴板图片${detected.ext}`;
        const cleanCaption = typeof caption === 'string' ? caption.trim().slice(0, MAX_CLIP_CHARS) : '';
        const cleanDevice = typeof device === 'string' && device.trim()
          ? device.trim().slice(0, 40)
          : '未知设备';

        const entry = {
          id,
          kind: 'image',
          name: safeName,
          mime: detected.mime,
          size: totalBytes,
          storedName,
          text: cleanCaption,
          device: cleanDevice,
          createdAt: now,
        };

        this.items.unshift(entry);
        this.prune(now);
        this._save();
        this.broadcast('update');
        settled = true;
        resolve(this._serialize(entry));
      });

      req.pipe(ws);
    });
  }

  getOcrResult(id) {
    const item = this.items.find((x) => x.id === id && x.kind === 'image');
    if (!item || typeof item.ocrText !== 'string') return null;
    return {
      text: item.ocrText,
      lines: Number.isFinite(item.ocrLines) ? item.ocrLines : (item.ocrText ? item.ocrText.split(/\r?\n/).length : 0),
      blocks: Array.isArray(item.ocrBlocks) ? item.ocrBlocks : null,
      engine: item.ocrEngine || 'Umi-OCR',
      updatedAt: item.ocrUpdatedAt || item.createdAt,
    };
  }

  setOcrResult(id, { text, lines, blocks, engine = 'Umi-OCR' }, now = Date.now()) {
    const item = this.items.find((x) => x.id === id && x.kind === 'image');
    if (!item) return null;
    item.ocrText = typeof text === 'string' ? text : '';
    item.ocrLines = Number.isFinite(lines) ? lines : (item.ocrText ? item.ocrText.split(/\r?\n/).length : 0);
    item.ocrBlocks = Array.isArray(blocks) ? blocks : [];
    item.ocrEngine = engine;
    item.ocrUpdatedAt = now;
    this._save();
    return {
      text: item.ocrText,
      lines: item.ocrLines,
      blocks: item.ocrBlocks,
      engine: item.ocrEngine,
      updatedAt: item.ocrUpdatedAt,
    };
  }

  remove(id) {
    const idx = this.items.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    const [removed] = this.items.splice(idx, 1);
    if (removed.kind === 'image') {
      this._safeUnlink(this._imageBlobPath(removed.storedName));
    }
    this._save();
    this.broadcast('update');
    return true;
  }

  clear() {
    for (const item of this.items) {
      if (item.kind === 'image') {
        this._safeUnlink(this._imageBlobPath(item.storedName));
      }
    }
    this.items = [];
    this._save();
    this.broadcast('update');
  }

  /**
   * Subscribes an HTTP response to Server-Sent Events for live cross-device clipboard sync.
   */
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
      try {
        res.write(': ping\n\n');
      } catch {
        // closed
      }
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
