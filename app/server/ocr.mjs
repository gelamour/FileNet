import fs from 'node:fs';

export const DEFAULT_OCR_URL = 'http://127.0.0.1:1224/api/ocr';

/**
 * Validates and normalizes a Umi-OCR HTTP API endpoint URL.
 * Accepts http:// or https:// URLs only.
 */
export function normalizeOcrApiUrl(raw, { allowEmptyToDefault = true } = {}) {
  if (raw === undefined || raw === null) {
    if (allowEmptyToDefault) return DEFAULT_OCR_URL;
    throw new Error('请填写 Umi-OCR 接口地址');
  }
  if (typeof raw !== 'string') {
    throw new Error('Umi-OCR 接口地址格式无效');
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    if (allowEmptyToDefault) return DEFAULT_OCR_URL;
    throw new Error('Umi-OCR 接口地址不能为空');
  }
  if (/[\x00-\x1f\s]/.test(trimmed)) {
    throw new Error('Umi-OCR 接口地址不能包含空白或非法字符');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Umi-OCR 接口地址不是有效的 URL（示例：http://127.0.0.1:1224/api/ocr）');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Umi-OCR 接口地址仅支持 http:// 或 https://');
  }
  // Remove trailing slash while keeping path (e.g. /api/ocr)
  const pathname = parsed.pathname === '/' ? '/api/ocr' : parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${pathname}`;
}

function getUmiStatusUrl(ocrApiUrl) {
  const normalized = normalizeOcrApiUrl(ocrApiUrl);
  const parsed = new URL(normalized);
  return `${parsed.origin}/api/ocr/get_options`;
}

function friendlyConnectionError(err, ocrApiUrl) {
  let target = ocrApiUrl;
  try {
    target = new URL(ocrApiUrl).origin;
  } catch {}
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return 'Umi-OCR 请求超时，请检查图片大小或确认 Umi-OCR 服务运行正常。';
  }
  const code = err?.cause?.code || err?.code || '';
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ENOTFOUND' || err?.name === 'TypeError') {
    return `无法连接 Umi-OCR（${target}）。请先启动 Umi-OCR 并在「全局设置 → 服务」中开启 HTTP 服务（默认端口 1224）。`;
  }
  return `调用 Umi-OCR 失败：${err?.message || '未知错误'}`;
}

/**
 * Checks whether a local/configured Umi-OCR HTTP service is reachable.
 */
export async function checkUmiOcrStatus(ocrApiUrl, { timeoutMs = 3000 } = {}) {
  let normalized;
  try {
    normalized = normalizeOcrApiUrl(ocrApiUrl);
  } catch (err) {
    return { ok: false, url: String(ocrApiUrl || ''), error: err.message };
  }
  const statusUrl = getUmiStatusUrl(normalized);
  try {
    const resp = await fetch(statusUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) {
      return {
        ok: false,
        url: normalized,
        error: `Umi-OCR 响应异常（HTTP ${resp.status}），请确认接口地址正确。`,
      };
    }
    return { ok: true, url: normalized, engine: 'Umi-OCR' };
  } catch (err) {
    return {
      ok: false,
      url: normalized,
      error: friendlyConnectionError(err, normalized),
    };
  }
}

function normalizeBox(rawBox) {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) return null;
  const pts = [];
  for (const p of rawBox) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const x = Number(p[0]);
    const y = Number(p[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    pts.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  }
  return pts;
}

/**
 * Parses Umi-OCR /api/ocr JSON output (supports both dict array and text format).
 */
export function parseUmiOcrResponse(json) {
  if (!json || typeof json !== 'object') {
    throw new Error('Umi-OCR 返回了无效的数据格式');
  }
  const code = Number(json.code);
  if (code === 101) {
    return { text: '', lines: 0, blocks: [], engine: 'Umi-OCR' };
  }
  if (code !== 100) {
    const detail = typeof json.data === 'string' && json.data.trim() ? `：${json.data.trim()}` : '';
    throw new Error(`Umi-OCR 识别失败（code=${Number.isFinite(code) ? code : '未知'}）${detail}`);
  }
  if (typeof json.data === 'string') {
    const clean = json.data.trim();
    const lines = clean ? clean.split(/\r?\n/).length : 0;
    return { text: clean, lines, blocks: [], engine: 'Umi-OCR' };
  }
  if (Array.isArray(json.data)) {
    const blocks = [];
    const texts = [];
    for (const block of json.data) {
      if (!block || typeof block.text !== 'string' || block.text.length === 0) continue;
      texts.push(block.text);
      const box = normalizeBox(block.box);
      if (box) {
        blocks.push({
          text: block.text,
          box,
          score: Number.isFinite(block.score) ? Number(block.score.toFixed(4)) : 1,
        });
      }
    }
    return { text: texts.join('\n').trim(), lines: texts.length, blocks, engine: 'Umi-OCR' };
  }
  return { text: '', lines: 0, blocks: [], engine: 'Umi-OCR' };
}

/**
 * Calls the configured Umi-OCR HTTP API with a local image file.
 */
export async function recognizeImageWithUmiOcr(absPath, ocrApiUrl, { timeoutMs = 30000 } = {}) {
  const normalized = normalizeOcrApiUrl(ocrApiUrl);
  let buf;
  try {
    buf = await fs.promises.readFile(absPath);
  } catch {
    const err = new Error('图片文件不存在或无法读取');
    err.status = 404;
    throw err;
  }
  if (!buf || buf.length === 0) {
    const err = new Error('图片文件为空');
    err.status = 400;
    throw err;
  }

  let resp;
  try {
    resp = await fetch(normalized, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64: buf.toString('base64'),
        options: {
          'ocr.cls': true,
          'data.format': 'dict',
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const out = new Error(friendlyConnectionError(err, normalized));
    out.status = err?.name === 'TimeoutError' || err?.name === 'AbortError' ? 504 : 502;
    throw out;
  }

  if (!resp.ok) {
    const out = new Error(`Umi-OCR 接口返回 HTTP ${resp.status}，请确认地址与服务状态。`);
    out.status = 502;
    throw out;
  }

  let json;
  try {
    json = await resp.json();
  } catch {
    const out = new Error('Umi-OCR 返回的不是有效的 JSON 数据，请确认接口地址为 /api/ocr。');
    out.status = 502;
    throw out;
  }

  try {
    return parseUmiOcrResponse(json);
  } catch (err) {
    err.status = 502;
    throw err;
  }
}
