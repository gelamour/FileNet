import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { createFileNetApp } from '../server/index.mjs';
import { ClipboardStore } from '../server/clipboard.mjs';
import { findUmiOcrExe } from '../server/start-umi.mjs';

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function reqJson(baseUrl, pathname, { method = 'GET', body, cookie, headers = {} } = {}) {
  const hdrs = { ...headers };
  if (cookie) hdrs.Cookie = cookie;
  let payload;
  if (body !== undefined) {
    hdrs['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const resp = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: hdrs,
    body: payload,
  });
  const text = await resp.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const setCookie = resp.headers.get('set-cookie') || '';
  return { status: resp.status, headers: resp.headers, json, text, setCookie };
}

function extractCookiePair(setCookieHeader) {
  return (setCookieHeader || '').split(';')[0] || '';
}

describe('FileNet End-to-End Smoke Suite', () => {
  let tmpAppDir;
  let tmpStorageRoot;
  let altStorageRoot;
  let app;
  let baseUrl;
  let port;
  let simulateRemote = false;
  let authCookie = '';

  before(async () => {
    tmpAppDir = makeTmpDir('filenet-app-');
    tmpStorageRoot = path.join(tmpAppDir, 'storage-main');
    altStorageRoot = path.join(tmpAppDir, 'storage-alt');
    app = createFileNetApp({
      appDir: tmpAppDir,
      hostOverride: '127.0.0.1',
      portOverride: 0,
      isLoopbackOverride: () => !simulateRemote,
    });
    const started = await app.start();
    port = started.port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (app) await app.close();
    if (tmpAppDir && fs.existsSync(tmpAppDir)) {
      fs.rmSync(tmpAppDir, { recursive: true, force: true });
    }
  });

  it('serves index.html with strict security headers', async () => {
    const resp = await fetch(`${baseUrl}/`);
    assert.equal(resp.status, 200);
    const html = await resp.text();
    assert.match(html, /FileNet/);
    assert.equal(resp.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(resp.headers.get('referrer-policy'), 'no-referrer');
    assert.match(resp.headers.get('content-security-policy') || '', /script-src 'self'/);
  });

  it('blocks non-loopback initial setup with 403 and allows loopback setup', async () => {
    // Non-loopback check
    simulateRemote = true;
    const stRemote = await reqJson(baseUrl, '/api/status');
    assert.equal(stRemote.status, 200);
    assert.equal(stRemote.json.configured, false);
    assert.equal(stRemote.json.isLoopback, false);
    assert.equal(stRemote.json.defaultStorageRoot, undefined);

    const blockedSetup = await reqJson(baseUrl, '/api/setup', {
      method: 'POST',
      body: { storageRoot: tmpStorageRoot, password: 'test-password-123', bindMode: 'tailscale-local' },
    });
    assert.equal(blockedSetup.status, 403);

    // Loopback setup succeeds
    simulateRemote = false;
    const stLocal = await reqJson(baseUrl, '/api/status');
    assert.equal(stLocal.status, 200);
    assert.equal(stLocal.json.configured, false);
    assert.equal(stLocal.json.isLoopback, true);
    assert.ok(stLocal.json.defaultStorageRoot);

    const okSetup = await reqJson(baseUrl, '/api/setup', {
      method: 'POST',
      body: { storageRoot: tmpStorageRoot, password: 'test-password-123', bindMode: 'tailscale-local' },
    });
    assert.equal(okSetup.status, 200);
    assert.equal(okSetup.json.ok, true);
    assert.ok(okSetup.setCookie.includes('HttpOnly'));
    assert.ok(okSetup.setCookie.includes('SameSite=Lax'));
    assert.ok(fs.existsSync(path.join(tmpAppDir, 'config.json')));

    // Repeat setup rejected with 409
    const dupSetup = await reqJson(baseUrl, '/api/setup', {
      method: 'POST',
      body: { storageRoot: tmpStorageRoot, password: 'another-password' },
    });
    assert.equal(dupSetup.status, 409);
  });

  it('enforces 401 on unauthenticated API calls and authenticates via scrypt login', async () => {
    const unauthFiles = await reqJson(baseUrl, '/api/files');
    assert.equal(unauthFiles.status, 401);

    const unauthClip = await reqJson(baseUrl, '/api/clipboard');
    assert.equal(unauthClip.status, 401);

    const unauthAdmin = await reqJson(baseUrl, '/api/admin/config');
    assert.equal(unauthAdmin.status, 401);

    const badLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'test-password-123', remember: true },
    });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.setCookie.includes('Max-Age=2592000'));
    authCookie = extractCookiePair(goodLogin.setCookie);
    assert.ok(authCookie.startsWith('filenet_session='));

    const status = await reqJson(baseUrl, '/api/status', { cookie: authCookie });
    assert.equal(status.status, 200);
    assert.equal(status.json.authenticated, true);
    assert.ok(status.json.disk.totalBytes > 0);
    assert.equal(typeof status.json.disk.label, 'string');
    assert.ok(status.json.disk.label.length > 0);
    assert.ok(status.json.disk.freeBytes >= 0);
    assert.equal(typeof status.json.disk.freePercent, 'number');
    assert.equal(status.json.disk.usedBytes + status.json.disk.freeBytes, status.json.disk.totalBytes);
  });

  it('enforces loopback 403 guard on admin endpoints for remote devices', async () => {
    simulateRemote = true;
    const getCfg = await reqJson(baseUrl, '/api/admin/config', { cookie: authCookie });
    assert.equal(getCfg.status, 403);

    const putCfg = await reqJson(baseUrl, '/api/admin/config', {
      method: 'PUT',
      cookie: authCookie,
      body: { clipboardMaxItems: 30 },
    });
    assert.equal(putCfg.status, 403);

    const openFolder = await reqJson(baseUrl, '/api/admin/open-folder', {
      method: 'POST',
      cookie: authCookie,
    });
    assert.equal(openFolder.status, 403);
    simulateRemote = false;
  });

  it('creates folders, rejects path traversal / ADS / reserved names', async () => {
    const mk = await reqJson(baseUrl, '/api/folders', {
      method: 'POST',
      cookie: authCookie,
      body: { dir: '', name: '工作资料' },
    });
    assert.equal(mk.status, 201);
    assert.equal(mk.json.path, '工作资料');

    // Duplicate folder rejected
    const mkDup = await reqJson(baseUrl, '/api/folders', {
      method: 'POST',
      cookie: authCookie,
      body: { dir: '', name: '工作资料' },
    });
    assert.equal(mkDup.status, 409);

    // Path traversal & dangerous inputs
    const badPaths = [
      '../outside',
      '..\\outside',
      '工作资料/../../secret',
      'evil:ads.txt',
      'CON',
      'nul.txt',
      'bad\0name.txt',
    ];
    for (const bp of badPaths) {
      const r1 = await reqJson(baseUrl, `/api/files?dir=${encodeURIComponent(bp)}`, { cookie: authCookie });
      assert.ok(r1.status === 400 || r1.status === 403, `Expected 400/403 for dir="${bp}", got ${r1.status}`);

      const r2 = await reqJson(baseUrl, `/api/files?path=${encodeURIComponent(bp)}`, {
        method: 'DELETE',
        cookie: authCookie,
      });
      assert.ok(r2.status === 400 || r2.status === 403, `Expected 400/403 for delete="${bp}", got ${r2.status}`);
    }
  });

  it('streams uploads with duplicate auto-rename and serves Range 206 accurately', async () => {
    const content1 = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');
    const up1 = await fetch(`${baseUrl}/api/files/upload?dir=&name=${encodeURIComponent('note.txt')}`, {
      method: 'POST',
      headers: { Cookie: authCookie, 'Content-Type': 'application/octet-stream' },
      body: content1,
    });
    assert.equal(up1.status, 201);
    const j1 = await up1.json();
    assert.equal(j1.file.name, 'note.txt');
    assert.equal(j1.file.size, content1.length);

    // Second upload with same name -> auto-rename note (1).txt
    const up2 = await fetch(`${baseUrl}/api/files/upload?dir=&name=${encodeURIComponent('note.txt')}`, {
      method: 'POST',
      headers: { Cookie: authCookie, 'Content-Type': 'application/octet-stream' },
      body: Buffer.from('second copy'),
    });
    assert.equal(up2.status, 201);
    const j2 = await up2.json();
    assert.equal(j2.file.name, 'note (1).txt');
    assert.equal(j2.file.renamed, true);

    // Multi-MB streaming check (2 MB random payload)
    const bigBuf = crypto.randomBytes(2 * 1024 * 1024);
    const upBig = await fetch(`${baseUrl}/api/files/upload?dir=&name=${encodeURIComponent('video.mp4')}`, {
      method: 'POST',
      headers: { Cookie: authCookie, 'Content-Type': 'application/octet-stream' },
      body: bigBuf,
    });
    assert.equal(upBig.status, 201);
    const jBig = await upBig.json();
    assert.equal(jBig.file.size, bigBuf.length);

    // Verify list ordering: folders first, then files
    const listed = await reqJson(baseUrl, '/api/files?dir=', { cookie: authCookie });
    assert.equal(listed.status, 200);
    assert.equal(listed.json.items[0].kind, 'folder');
    assert.equal(listed.json.items[0].name, '工作资料');
    assert.ok(listed.json.items.some((x) => x.name === 'note.txt'));
    assert.ok(listed.json.items.some((x) => x.name === 'note (1).txt'));

    // HTTP Range 206 partial content
    const rangeResp = await fetch(`${baseUrl}/api/files/raw?path=${encodeURIComponent('note.txt')}`, {
      headers: { Cookie: authCookie, Range: 'bytes=10-19' },
    });
    assert.equal(rangeResp.status, 206);
    assert.equal(rangeResp.headers.get('content-range'), `bytes 10-19/${content1.length}`);
    assert.equal(rangeResp.headers.get('accept-ranges'), 'bytes');
    const sliceText = await rangeResp.text();
    assert.equal(sliceText, 'ABCDEFGHIJ');

    // Suffix range
    const suffixResp = await fetch(`${baseUrl}/api/files/raw?path=${encodeURIComponent('note.txt')}`, {
      headers: { Cookie: authCookie, Range: 'bytes=-5' },
    });
    assert.equal(suffixResp.status, 206);
    assert.equal(await suffixResp.text(), 'vwxyz');

    // Invalid range -> 416
    const badRange = await fetch(`${baseUrl}/api/files/raw?path=${encodeURIComponent('note.txt')}`, {
      headers: { Cookie: authCookie, Range: 'bytes=99999-100000' },
    });
    assert.equal(badRange.status, 416);

    // Force download header
    const dlResp = await fetch(`${baseUrl}/api/files/raw?path=${encodeURIComponent('note.txt')}&download=1`, {
      headers: { Cookie: authCookie },
    });
    assert.equal(dlResp.status, 200);
    assert.match(dlResp.headers.get('content-disposition') || '', /^attachment;/);
  });

  it('supports rename, folder tree, move, and recursive delete', async () => {
    const ren = await reqJson(baseUrl, '/api/files/rename', {
      method: 'POST',
      cookie: authCookie,
      body: { path: 'note.txt', newName: '会议纪要.txt' },
    });
    assert.equal(ren.status, 200);
    assert.equal(ren.json.path, '会议纪要.txt');

    const tree = await reqJson(baseUrl, '/api/folders/tree', { cookie: authCookie });
    assert.equal(tree.status, 200);
    assert.ok(tree.json.folders.some((f) => f.path === '工作资料'));

    const mv = await reqJson(baseUrl, '/api/files/move', {
      method: 'POST',
      cookie: authCookie,
      body: { path: '会议纪要.txt', destDir: '工作资料' },
    });
    assert.equal(mv.status, 200);
    assert.equal(mv.json.path, '工作资料/会议纪要.txt');

    // Prevent moving folder into itself
    const selfMv = await reqJson(baseUrl, '/api/files/move', {
      method: 'POST',
      cookie: authCookie,
      body: { path: '工作资料', destDir: '工作资料' },
    });
    assert.equal(selfMv.status, 400);

    // Verify file exists in destination
    const subList = await reqJson(baseUrl, `/api/files?dir=${encodeURIComponent('工作资料')}`, { cookie: authCookie });
    assert.equal(subList.status, 200);
    assert.equal(subList.json.items.length, 1);
    assert.equal(subList.json.items[0].name, '会议纪要.txt');

    // Delete single file
    const delFile = await reqJson(baseUrl, `/api/files?path=${encodeURIComponent('note (1).txt')}`, {
      method: 'DELETE',
      cookie: authCookie,
    });
    assert.equal(delFile.status, 200);

    // Delete folder recursively
    const delFolder = await reqJson(baseUrl, `/api/files?path=${encodeURIComponent('工作资料')}`, {
      method: 'DELETE',
      cookie: authCookie,
    });
    assert.equal(delFolder.status, 200);
    assert.equal(fs.existsSync(path.join(tmpStorageRoot, '工作资料')), false);
  });

  it('handles clipboard CRUD, validation, TTL/max50 pruning, and SSE live delivery', async () => {
    // Reject empty and >5000 chars
    const emptyRes = await reqJson(baseUrl, '/api/clipboard', {
      method: 'POST',
      cookie: authCookie,
      body: { text: '   ', device: 'iPhone' },
    });
    assert.equal(emptyRes.status, 400);

    const longRes = await reqJson(baseUrl, '/api/clipboard', {
      method: 'POST',
      cookie: authCookie,
      body: { text: 'a'.repeat(5001), device: 'iPhone' },
    });
    assert.equal(longRes.status, 400);

    // Connect SSE listener and verify init + live update event
    const sseReceived = [];
    const ssePromise = new Promise((resolve, reject) => {
      const req = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/clipboard/stream',
          headers: { Cookie: authCookie },
        },
        (res) => {
          assert.equal(res.statusCode, 200);
          let buf = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            buf += chunk;
            const blocks = buf.split('\n\n');
            buf = blocks.pop() || '';
            for (const block of blocks) {
              if (!block.trim() || block.startsWith(':')) continue;
              const eventMatch = /^event:\s*(\S+)/m.exec(block);
              const dataMatch = /^data:\s*(.+)$/m.exec(block);
              if (eventMatch && dataMatch) {
                sseReceived.push({ event: eventMatch[1], data: JSON.parse(dataMatch[1]) });
                if (sseReceived.length >= 2) {
                  req.destroy();
                  resolve();
                }
              }
            }
          });
        }
      );
      req.on('error', (err) => {
        if (sseReceived.length >= 2) resolve();
        else reject(err);
      });
      setTimeout(() => {
        req.destroy();
        reject(new Error('SSE timeout'));
      }, 5000).unref();
    });

    // Wait briefly so SSE subscribes & receives init
    await new Promise((r) => setTimeout(r, 120));

    const addRes = await reqJson(baseUrl, '/api/clipboard', {
      method: 'POST',
      cookie: authCookie,
      body: { text: '取件码 3826', device: 'iPhone' },
    });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.json.item.device, 'iPhone');

    await ssePromise;
    assert.equal(sseReceived[0].event, 'init');
    assert.equal(sseReceived[1].event, 'update');
    assert.equal(sseReceived[1].data.items[0].text, '取件码 3826');

    // Delete individual item
    const delRes = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(addRes.json.item.id)}`, {
      method: 'DELETE',
      cookie: authCookie,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.items.length, 0);

    // Clear endpoint
    await reqJson(baseUrl, '/api/clipboard', {
      method: 'POST',
      cookie: authCookie,
      body: { text: 'https://example.com/test', device: '公司电脑' },
    });
    const clrRes = await reqJson(baseUrl, '/api/clipboard/clear', {
      method: 'POST',
      cookie: authCookie,
    });
    assert.equal(clrRes.status, 200);
    assert.equal(clrRes.json.items.length, 0);

    // Unit-test TTL & maxItems=50 auto-pruning deterministically
    const clipTmpDir = path.join(tmpAppDir, 'clip-prune-test');
    const store = new ClipboardStore(clipTmpDir, () => ({ ttlHours: 24, maxItems: 50 }));
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 60; i++) {
      store.add({ text: `item-${i}`, device: '测试机' }, t0 + i * 1000);
    }
    const afterMax = store.list(t0 + 60_000);
    assert.equal(afterMax.items.length, 50);
    assert.equal(afterMax.items[0].text, 'item-59');

    // Advance past 24h TTL
    const afterTtl = store.list(t0 + 25 * 3600 * 1000);
    assert.equal(afterTtl.items.length, 0);
    store.close();
  });

  it('generates cached ffmpeg thumbnail for media when available', async () => {
    const ffCheck = spawnSync('ffmpeg', ['-version'], { windowsHide: true });
    if (ffCheck.status !== 0) return;

    // Create a tiny real PNG via ffmpeg inside storageRoot
    const samplePng = path.join(tmpStorageRoot, 'sample.png');
    const gen = spawnSync(
      'ffmpeg',
      ['-y', '-f', 'lavfi', '-i', 'color=c=teal:s=320x240', '-frames:v', '1', samplePng],
      { windowsHide: true }
    );
    assert.equal(gen.status, 0);

    const thumbResp = await fetch(`${baseUrl}/api/files/thumb?path=${encodeURIComponent('sample.png')}`, {
      headers: { Cookie: authCookie },
    });
    assert.equal(thumbResp.status, 200);
    assert.equal(thumbResp.headers.get('content-type'), 'image/jpeg');
    const jpgBuf = Buffer.from(await thumbResp.arrayBuffer());
    assert.ok(jpgBuf.length > 200);
    // JPEG magic bytes FF D8
    assert.equal(jpgBuf[0], 0xff);
    assert.equal(jpgBuf[1], 0xd8);
  });

  it('updates host config on loopback (storageRoot, limits, password rotation, restart flag)', async () => {
    const upd = await reqJson(baseUrl, '/api/admin/config', {
      method: 'PUT',
      cookie: authCookie,
      body: {
        storageRoot: altStorageRoot,
        clipboardTtlHours: 48,
        clipboardMaxItems: 30,
        thumbnailsEnabled: false,
        bindMode: 'all',
        port: 4999,
        newPassword: 'new-strong-password',
      },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.ok, true);
    assert.equal(upd.json.restartRequired, true);
    assert.equal(upd.json.config.storageRoot, path.resolve(altStorageRoot));
    assert.equal(upd.json.config.clipboardTtlHours, 48);
    assert.equal(upd.json.config.clipboardMaxItems, 30);
    assert.equal(upd.json.config.thumbnailsEnabled, false);
    assert.ok(fs.existsSync(altStorageRoot));

    // Old cookie invalidated after password rotation
    const oldCookieRes = await reqJson(baseUrl, '/api/files', { cookie: authCookie });
    assert.equal(oldCookieRes.status, 401);

    // Fresh cookie issued in PUT response works immediately
    const freshCookie = extractCookiePair(upd.setCookie);
    assert.ok(freshCookie.startsWith('filenet_session='));
    const newList = await reqJson(baseUrl, '/api/files', { cookie: freshCookie });
    assert.equal(newList.status, 200);
    assert.equal(newList.json.items.length, 0);

    // Login works with new password and fails with old password
    const oldPwLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'test-password-123' },
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'new-strong-password' },
    });
    assert.equal(newPwLogin.status, 200);
  });

  it('handles temporary daily transfer files (upload, hidden dir, Range 206, save, SSE, day-rollover cleanup)', async () => {
    const login = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'new-strong-password' },
    });
    assert.equal(login.status, 200);
    const cookie = extractCookiePair(login.setCookie);

    // Subscribe to temp-files SSE stream
    const sseRes = await fetch(`${baseUrl}/api/temp-files/stream`, {
      headers: { Cookie: cookie },
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    const readUntil = async (needle) => {
      const deadline = Date.now() + 3000;
      while (!sseBuf.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuf += decoder.decode(value, { stream: true });
      }
      return sseBuf;
    };
    await readUntil('event: init');

    // Upload a temp file
    const payload = Buffer.from('TEMP_TRANSFER_PAYLOAD_0123456789');
    const upRes = await fetch(
      `${baseUrl}/api/temp-files/upload?name=${encodeURIComponent('temp-photo.txt')}&device=${encodeURIComponent('iPhone')}`,
      {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' },
        body: payload,
      }
    );
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.equal(upJson.ok, true);
    assert.equal(upJson.file.name, 'temp-photo.txt');
    assert.equal(upJson.file.device, 'iPhone');
    const tfId = upJson.file.id;

    // SSE received live update
    const gotUpdate = await readUntil('temp-photo.txt');
    assert.ok(gotUpdate.includes('event: update'));
    await reader.cancel();

    // .filenet-temp must be hidden from permanent file listing & folder tree
    const permList = await reqJson(baseUrl, '/api/files', { cookie });
    assert.equal(permList.status, 200);
    assert.ok(!permList.json.items.some((x) => x.name === '.filenet-temp'));
    const tree = await reqJson(baseUrl, '/api/folders/tree', { cookie });
    assert.ok(!tree.json.folders.some((x) => x.name === '.filenet-temp'));

    // Range 206 streaming works on temp file
    const rangeRes = await fetch(`${baseUrl}/api/temp-files/${encodeURIComponent(tfId)}/raw`, {
      headers: { Cookie: cookie, Range: 'bytes=5-12' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(await rangeRes.text(), 'TRANSFER');

    // Save to permanent storage (duplicate auto-renames safely)
    const saved1 = await reqJson(baseUrl, `/api/temp-files/${encodeURIComponent(tfId)}/save`, {
      method: 'POST',
      cookie,
      body: { destDir: '' },
    });
    assert.equal(saved1.status, 201);
    assert.equal(saved1.json.name, 'temp-photo.txt');

    const saved2 = await reqJson(baseUrl, `/api/temp-files/${encodeURIComponent(tfId)}/save`, {
      method: 'POST',
      cookie,
      body: { destDir: '' },
    });
    assert.equal(saved2.status, 201);
    assert.equal(saved2.json.name, 'temp-photo (1).txt');

    // Day-rollover auto-cleanup deletes yesterday's entry + blob on disk
    const found = app.tempFiles.getById(tfId);
    assert.ok(found && fs.existsSync(found.absPath));
    found.item.dayKey = '2020-01-01'; // simulate uploaded on an earlier day
    const afterRollover = await reqJson(baseUrl, '/api/temp-files', { cookie });
    assert.equal(afterRollover.status, 200);
    assert.equal(afterRollover.json.items.length, 0);
    assert.ok(!fs.existsSync(found.absPath));

    // Delete & clear endpoints
    const up2 = await fetch(
      `${baseUrl}/api/temp-files/upload?name=${encodeURIComponent('second.txt')}&device=${encodeURIComponent('公司电脑')}`,
      { method: 'POST', headers: { Cookie: cookie }, body: Buffer.from('abc') }
    );
    const id2 = (await up2.json()).file.id;
    const delRes = await reqJson(baseUrl, `/api/temp-files/${encodeURIComponent(id2)}`, {
      method: 'DELETE',
      cookie,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.items.length, 0);

    await fetch(
      `${baseUrl}/api/temp-files/upload?name=${encodeURIComponent('third.txt')}&device=${encodeURIComponent('iPad')}`,
      { method: 'POST', headers: { Cookie: cookie }, body: Buffer.from('xyz') }
    );
    const clearRes = await reqJson(baseUrl, '/api/temp-files/clear', {
      method: 'POST',
      cookie,
    });
    assert.equal(clearRes.status, 200);
    assert.equal(clearRes.json.items.length, 0);
  });

  it('syncs autoReadClipboard preference across devices via /api/preferences and SSE', async () => {
    const login = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'new-strong-password' },
    });
    const cookie = extractCookiePair(login.setCookie);

    // Subscribe to clipboard SSE
    const sseRes = await fetch(`${baseUrl}/api/clipboard/stream`, {
      headers: { Cookie: cookie },
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    const readUntil = async (needle) => {
      const deadline = Date.now() + 3000;
      while (!sseBuf.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuf += decoder.decode(value, { stream: true });
      }
      return sseBuf;
    };
    const initBuf = await readUntil('event: init');
    assert.ok(initBuf.includes('"autoReadClipboard":true'));

    // Toggle off via /api/preferences (allowed from any authenticated device)
    const offRes = await reqJson(baseUrl, '/api/preferences', {
      method: 'PUT',
      cookie,
      body: { autoReadClipboard: false },
    });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.json.autoReadClipboard, false);

    // Verify SSE broadcast & /api/status reflect false
    const updBuf = await readUntil('"autoReadClipboard":false');
    assert.ok(updBuf.includes('"autoReadClipboard":false'));
    await reader.cancel();

    const stRes = await reqJson(baseUrl, '/api/status', { cookie });
    assert.equal(stRes.status, 200);
    assert.equal(stRes.json.autoReadClipboard, false);

    // Invalid payload rejected cleanly
    const badRes = await reqJson(baseUrl, '/api/preferences', {
      method: 'PUT',
      cookie,
      body: { autoReadClipboard: 'yes' },
    });
    assert.equal(badRes.status, 400);
  });

  it('supports shared clipboard images (PNG upload, reject SVG/non-image, download, SSE, delete/clear cleanup)', async () => {
    const login = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { password: 'new-strong-password' },
    });
    const cookie = extractCookiePair(login.setCookie);

    // Reject SVG/HTML masquerading as image
    const badRes = await fetch(
      `${baseUrl}/api/clipboard/image?name=${encodeURIComponent('evil.svg')}&device=${encodeURIComponent('公司电脑')}`,
      {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' },
        body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      }
    );
    assert.equal(badRes.status, 400);

    // Minimal valid 1x1 PNG buffer (68 bytes)
    const pngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );

    // Subscribe to SSE
    const sseRes = await fetch(`${baseUrl}/api/clipboard/stream`, {
      headers: { Cookie: cookie },
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    const readUntil = async (needle) => {
      const deadline = Date.now() + 3000;
      while (!sseBuf.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuf += decoder.decode(value, { stream: true });
      }
      return sseBuf;
    };
    await readUntil('event: init');

    const upRes = await fetch(
      `${baseUrl}/api/clipboard/image?name=${encodeURIComponent('shot.png')}&device=${encodeURIComponent('iPhone')}&caption=${encodeURIComponent('客厅截图')}`,
      {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' },
        body: pngBuf,
      }
    );
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.equal(upJson.item.kind, 'image');
    assert.equal(upJson.item.mime, 'image/png');
    assert.equal(upJson.item.text, '客厅截图');
    const imgId = upJson.item.id;

    // SSE broadcast included the image item
    const gotUpdate = await readUntil(imgId);
    assert.ok(gotUpdate.includes('"kind":"image"'));
    await reader.cancel();

    // Serve image inline & attachment
    const getRes = await fetch(`${baseUrl}/api/clipboard/${encodeURIComponent(imgId)}/image`, {
      headers: { Cookie: cookie },
    });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await getRes.arrayBuffer()), pngBuf);

    const dlRes = await fetch(`${baseUrl}/api/clipboard/${encodeURIComponent(imgId)}/image?download=1`, {
      headers: { Cookie: cookie },
    });
    assert.equal(dlRes.status, 200);
    assert.ok((dlRes.headers.get('content-disposition') || '').includes('attachment'));

    // Verify blob exists on disk, then verify DELETE removes blob
    const found = app.clipboard.getImageById(imgId);
    assert.ok(found && fs.existsSync(found.absPath));
    const delRes = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}`, {
      method: 'DELETE',
      cookie,
    });
    assert.equal(delRes.status, 200);
    assert.ok(!fs.existsSync(found.absPath));

    // Verify clear removes remaining image blob
    const up2 = await fetch(
      `${baseUrl}/api/clipboard/image?name=${encodeURIComponent('shot2.png')}&device=${encodeURIComponent('公司电脑')}`,
      { method: 'POST', headers: { Cookie: cookie }, body: pngBuf }
    );
    const imgId2 = (await up2.json()).item.id;
    const found2 = app.clipboard.getImageById(imgId2);
    assert.ok(found2 && fs.existsSync(found2.absPath));
    await reqJson(baseUrl, '/api/clipboard/clear', { method: 'POST', cookie });
    assert.ok(!fs.existsSync(found2.absPath));
  });

  it('supports Umi-OCR config, test endpoint, recognition, caching, and error handling', async () => {
    simulateRemote = false;
    let ocrHits = 0;
    let mockMode = 'ok';
    const mockOcr = http.createServer((req, res) => {
      if (req.url === '/api/ocr/get_options' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 'ocr.cls': true }));
        return;
      }
      if (req.url === '/api/ocr' && req.method === 'POST') {
        ocrHits += 1;
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          assert.ok(typeof parsed.base64 === 'string' && parsed.base64.length > 0);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          if (mockMode === 'empty') {
            res.end(JSON.stringify({ code: 101, data: 'No text found' }));
          } else {
            res.end(JSON.stringify({
              code: 100,
              data: [
                { text: '第一行文字', box: [[10, 10], [110, 10], [110, 34], [10, 34]], score: 0.99 },
                { text: 'Hello FileNet', box: [[10, 44], [150, 44], [150, 68], [10, 68]], score: 0.97 },
              ],
            }));
          }
        });
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });

    await new Promise((resolve) => mockOcr.listen(0, '127.0.0.1', resolve));
    const mockPort = mockOcr.address().port;
    const mockUrl = `http://127.0.0.1:${mockPort}/api/ocr`;

    try {
      // Login cookie
      const login = await reqJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { password: 'new-strong-password', remember: true },
      });
      assert.equal(login.status, 200);
      const cookie = extractCookiePair(login.setCookie);

      // Invalid OCR URL rejected
      const badCfg = await reqJson(baseUrl, '/api/admin/config', {
        method: 'PUT',
        cookie,
        body: { ocrApiUrl: 'ftp://127.0.0.1:1224/api/ocr' },
      });
      assert.equal(badCfg.status, 400);

      // Save mock Umi-OCR URL & exe path
      const fakeToolsDir = path.join(tmpAppDir, 'tools', 'Umi-OCR');
      fs.mkdirSync(fakeToolsDir, { recursive: true });
      const fakeExe = path.join(fakeToolsDir, 'Umi-OCR.exe');
      fs.writeFileSync(fakeExe, '');
      assert.equal(findUmiOcrExe({ appDir: tmpAppDir, ocrExePath: '' }), fakeExe);

      const saveCfg = await reqJson(baseUrl, '/api/admin/config', {
        method: 'PUT',
        cookie,
        body: { ocrApiUrl: mockUrl, ocrExePath: fakeExe },
      });
      assert.equal(saveCfg.status, 200);
      assert.equal(saveCfg.json.config.ocrApiUrl, mockUrl);
      assert.equal(saveCfg.json.config.ocrExePath, fakeExe);

      // Test OCR connectivity on loopback
      const testOk = await reqJson(baseUrl, '/api/admin/ocr-test', {
        method: 'POST',
        cookie,
        body: { ocrApiUrl: mockUrl },
      });
      assert.equal(testOk.status, 200);
      assert.equal(testOk.json.ok, true);

      // Non-loopback blocked from admin ocr-test
      simulateRemote = true;
      const testRemote = await reqJson(baseUrl, '/api/admin/ocr-test', {
        method: 'POST',
        cookie,
        body: { ocrApiUrl: mockUrl },
      });
      assert.equal(testRemote.status, 403);
      simulateRemote = false;

      // Upload valid PNG to clipboard
      const pngBuf = Buffer.from(
        '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
        'hex'
      );
      const up = await fetch(
        `${baseUrl}/api/clipboard/image?name=${encodeURIComponent('ocr-test.png')}&device=${encodeURIComponent('iPhone')}`,
        { method: 'POST', headers: { Cookie: cookie }, body: pngBuf }
      );
      assert.equal(up.status, 201);
      const imgId = (await up.json()).item.id;

      // Unauthenticated OCR rejected with 401
      const noAuth = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}/ocr`, {
        method: 'POST',
      });
      assert.equal(noAuth.status, 401);

      // First OCR hits mock Umi-OCR
      const ocr1 = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}/ocr`, {
        method: 'POST',
        cookie,
      });
      assert.equal(ocr1.status, 200);
      assert.equal(ocr1.json.cached, false);
      assert.equal(ocr1.json.engine, 'Umi-OCR');
      assert.equal(ocr1.json.text, '第一行文字\nHello FileNet');
      assert.equal(ocr1.json.lines, 2);
      assert.equal(ocr1.json.blocks.length, 2);
      assert.deepEqual(ocr1.json.blocks[0].box, [[10, 10], [110, 10], [110, 34], [10, 34]]);
      assert.equal(ocrHits, 1);

      // Second OCR returns cached result including blocks
      const ocr2 = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}/ocr`, {
        method: 'POST',
        cookie,
      });
      assert.equal(ocr2.status, 200);
      assert.equal(ocr2.json.cached, true);
      assert.equal(ocr2.json.text, '第一行文字\nHello FileNet');
      assert.equal(ocr2.json.blocks.length, 2);
      assert.equal(ocrHits, 1);

      // Force rerun hits mock Umi-OCR again (test empty code 101 handling)
      mockMode = 'empty';
      const ocr3 = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}/ocr`, {
        method: 'POST',
        cookie,
        body: { force: true },
      });
      assert.equal(ocr3.status, 200);
      assert.equal(ocr3.json.cached, false);
      assert.equal(ocr3.json.text, '');
      assert.equal(ocr3.json.lines, 0);
      assert.equal(ocrHits, 2);

      // Deleting image also drops OCR result -> 404
      await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}`, { method: 'DELETE', cookie });
      const gone = await reqJson(baseUrl, `/api/clipboard/${encodeURIComponent(imgId)}/ocr`, {
        method: 'POST',
        cookie,
      });
      assert.equal(gone.status, 404);
    } finally {
      await new Promise((resolve) => mockOcr.close(resolve));
    }
  });
});
