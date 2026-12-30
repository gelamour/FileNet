import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './config.mjs';
import { checkUmiOcrStatus } from './ocr.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_APP_DIR = path.resolve(__dirname, '..');

function findExeInDir(dir, maxDepth = 2) {
  if (!dir || !fs.existsSync(dir)) return '';
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return '';
  }
  // Check files at current level first
  for (const ent of entries) {
    if (ent.isFile() && /^Umi-OCR.*\.exe$/i.test(ent.name)) {
      return path.join(dir, ent.name);
    }
  }
  if (maxDepth <= 0) return '';
  for (const ent of entries) {
    if (ent.isDirectory()) {
      const found = findExeInDir(path.join(dir, ent.name), maxDepth - 1);
      if (found) return found;
    }
  }
  return '';
}

function findExeOnPath() {
  const pathEnv = process.env.PATH || '';
  for (const seg of pathEnv.split(path.delimiter)) {
    const dir = seg.trim().replace(/^"|"$/g, '');
    if (!dir) continue;
    const candidate = path.join(dir, 'Umi-OCR.exe');
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {}
  }
  return '';
}

/**
 * Locates Umi-OCR executable using explicit config path, local tools/ folders, or PATH.
 */
export function findUmiOcrExe({ appDir = DEFAULT_APP_DIR, ocrExePath = '' } = {}) {
  if (typeof ocrExePath === 'string' && ocrExePath.trim()) {
    const explicit = path.resolve(ocrExePath.trim());
    try {
      if (fs.existsSync(explicit) && fs.statSync(explicit).isFile()) {
        return explicit;
      }
    } catch {}
  }

  const repoRoot = path.resolve(appDir, '..');
  const searchDirs = [
    path.join(appDir, 'tools'),
    path.join(repoRoot, 'tools'),
  ];
  for (const dir of searchDirs) {
    const found = findExeInDir(dir, 2);
    if (found) return found;
  }

  return findExeOnPath();
}

/**
 * Checks if Umi-OCR HTTP service is already reachable; if not, attempts to launch Umi-OCR.exe detached.
 * Never throws or blocks FileNet startup.
 */
export async function ensureUmiOcrRunning({ appDir = DEFAULT_APP_DIR, config } = {}) {
  const cfg = config || loadConfig(path.join(appDir, 'config.json'), appDir);
  const status = await checkUmiOcrStatus(cfg.ocrApiUrl, { timeoutMs: 1200 });
  if (status.ok) {
    return { status: 'already-running', url: status.url };
  }

  if (process.platform !== 'win32') {
    return { status: 'unsupported-platform', url: cfg.ocrApiUrl };
  }

  const exePath = findUmiOcrExe({ appDir, ocrExePath: cfg.ocrExePath });
  if (!exePath) {
    return {
      status: 'not-found',
      url: cfg.ocrApiUrl,
      expectedPath: path.join(path.resolve(appDir, '..'), 'tools', 'Umi-OCR', 'Umi-OCR.exe'),
    };
  }

  try {
    const child = spawn(exePath, [], {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return { status: 'started', exePath, url: cfg.ocrApiUrl };
  } catch (err) {
    return { status: 'error', exePath, error: err.message, url: cfg.ocrApiUrl };
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  ensureUmiOcrRunning()
    .then((res) => {
      if (res.status === 'already-running') {
        console.log(`[FileNet] Umi-OCR is already running (${res.url}).`);
      } else if (res.status === 'started') {
        console.log(`[FileNet] Launched Umi-OCR: ${res.exePath}`);
        console.log('[FileNet] Note: make sure HTTP service is enabled in Umi-OCR (Settings -> Service -> port 1224).');
      } else if (res.status === 'not-found') {
        console.log('[FileNet] Umi-OCR executable not found; skipping auto-start.');
        console.log(`[FileNet] To enable auto-start, put portable Umi-OCR at: ${res.expectedPath}`);
        console.log('[FileNet] Or set "Umi-OCR path" in Host Config (http://127.0.0.1:3890).');
      } else if (res.status === 'error') {
        console.log(`[FileNet] Failed to start Umi-OCR (${res.exePath}): ${res.error}`);
      }
    })
    .catch((err) => {
      console.log(`[FileNet] Umi-OCR auto-start check failed: ${err.message}`);
    });
}
