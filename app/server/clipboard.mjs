import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from './config.mjs';

export const MAX_CLIP_CHARS = 5000;

export class ClipboardStore {
  constructor(stateDir, getLimits) {
    this.filePath = path.join(stateDir, 'clipboard.json');
    this.getLimits = getLimits; // () => ({ ttlHours, maxItems })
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

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.items = parsed.filter(
            (x) => x && typeof x.id === 'string' && typeof x.text === 'string' && Number.isFinite(x.createdAt)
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
   * Prunes expired entries and enforces maxItems limit. Returns true if modified.
   */
  prune(now = Date.now()) {
    const { ttlHours, maxItems } = this.getLimits();
    const cutoff = now - ttlHours * 3600 * 1000;
    const before = this.items.length;
    let filtered = this.items.filter((item) => item.createdAt >= cutoff);
    if (filtered.length > maxItems) {
      filtered = filtered.slice(0, maxItems);
    }
    const changed = filtered.length !== before;
    this.items = filtered;
    return changed;
  }

  list(now = Date.now()) {
    if (this.prune(now)) {
      this._save();
    }
    const limits = this.getLimits();
    return {
      items: this.items,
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
      text,
      device: cleanDevice,
      createdAt: now,
      isUrl: /^https?:\/\/\S+$/i.test(trimmedCheck),
    };

    this.items.unshift(item);
    this.prune(now);
    this._save();
    this.broadcast('update');
    return item;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.id !== id);
    if (this.items.length === before) return false;
    this._save();
    this.broadcast('update');
    return true;
  }

  clear() {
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
