/* FileNet Frontend Application (Zero dependencies, strict XSS escaping) */
(function () {
  'use strict';

  const I = window.FileNetIcons;
  const MAX_CLIP_CHARS = 5000;

  /* ==========================================================================
     1. Utilities & Safe Escaping
     ========================================================================== */
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));

  function safeGet(key, fallback = '') {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  }
  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
    if (n < 1099511627776) return `${(n / 1073741824).toFixed(1)} GB`;
    return `${(n / 1099511627776).toFixed(2)} TB`;
  }

  function formatTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const p = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function formatShortTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const p = (v) => String(v).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function formatRelativeTime(ms) {
    const diff = Date.now() - ms;
    if (diff < 60_000) return '刚刚';
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
    if (diff < 24 * 3600_000) return `${Math.floor(diff / 3600_000)} 小时前`;
    const d = new Date(ms);
    const now = new Date();
    const p = (v) => String(v).padStart(2, '0');
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.getFullYear() === yest.getFullYear() && d.getMonth() === yest.getMonth() && d.getDate() === yest.getDate()) {
      return `昨天 ${p(d.getHours())}:${p(d.getMinutes())}`;
    }
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function detectDefaultDeviceName(isLoopback) {
    if (isLoopback) return '存储主机';
    const ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/i.test(ua)) return '安卓手机';
    if (/Windows/i.test(ua)) return '公司电脑';
    if (/Macintosh/i.test(ua)) return 'Mac';
    return '我的设备';
  }

  function deviceIcon(name, size = 14) {
    if (/主机|server/i.test(name)) return I.server(size);
    if (/ipad|平板/i.test(name)) return I.tablet(size);
    if (/iphone|手机|android|安卓/i.test(name)) return I.phone(size);
    return I.laptop(size);
  }

  function encodeQuery(params) {
    return Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
  }

  function rawUrl(filePath, download = false) {
    return `/api/files/raw?${encodeQuery({ path: filePath, download: download ? 1 : 0 })}`;
  }

  function thumbUrl(filePath, size = 'thumb') {
    return `/api/files/thumb?${encodeQuery({ path: filePath, size })}`;
  }

  function tempRawUrl(id, download = false) {
    return `/api/temp-files/${encodeURIComponent(id)}/raw?${encodeQuery({ download: download ? 1 : 0 })}`;
  }

  function tempThumbUrl(id, size = 'thumb') {
    return `/api/temp-files/${encodeURIComponent(id)}/thumb?${encodeQuery({ size })}`;
  }

  function clipImageUrl(id, download = false) {
    return `/api/clipboard/${encodeURIComponent(id)}/image?${encodeQuery({ download: download ? 1 : 0 })}`;
  }

  function formatClockTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const p = (v) => String(v).padStart(2, '0');
    return `今天 ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  /* ==========================================================================
     2. Application State
     ========================================================================== */
  const mqlMobile = window.matchMedia('(max-width: 767px)');
  const mqlDark = window.matchMedia('(prefers-color-scheme: dark)');

  const state = {
    booting: true,
    isMobile: mqlMobile.matches,
    themePref: safeGet('filenet-theme', 'system'), // light | dark | system
    status: null, // from GET /api/status
    tab: 'clipboard', // clipboard | temp | files
    currentDir: '',
    breadcrumbs: [{ name: '我的文件', path: '' }],
    items: [],
    loadingFiles: false,
    tempFiles: [],
    tempDayKey: '',
    clips: [],
    clipTtlHours: 24,
    clipMaxItems: 50,
    autoReadClipboard: true,
    clipDraft: '',
    clipPendingImage: null, // { file, name, size, previewUrl }
    deviceName: '',
    editingDevice: false,
    copiedClipId: null,
    // Auth / setup form states
    pwVisible: false,
    loginError: '',
    loginRemember: true,
    pwDraft: '',
    setupError: '',
    setupRoot: '',
    setupBindMode: 'tailscale-local',
    setupPw1: '',
    setupPw2: '',
    submitting: false,
    // Overlays / Modals
    dragging: false,
    dragDepth: 0,
    modal: null, // { type: 'new-folder'|'rename'|'move'|'delete'|'clear-clip'|'host-config'|'ocr', ... }
    clipMenu: null, // { item, x, y }
    mobileSheetItem: null,
    lightbox: null, // { items: [...], index: 0, fallback: false }
    ocrCache: Object.create(null), // { [clipId]: { text, lines, blocks, engine, cached, updatedAt } }
    ocrLoadingIds: Object.create(null),
    lbShowOcrBoxes: false,
    // Uploads
    uploads: [], // { id, file, name, size, extGroup, dir, status, progress, speedText, etaText, error, xhr }
    uploadDrawerOpen: false,
    uploadCollapsed: false,
  };

  /* ==========================================================================
     3. Theme Management
     ========================================================================== */
  function resolveTheme() {
    if (state.themePref === 'system') return mqlDark.matches ? 'dark' : 'light';
    return state.themePref === 'dark' ? 'dark' : 'light';
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', resolveTheme());
  }

  function setThemePref(pref) {
    if (pref !== 'light' && pref !== 'dark' && pref !== 'system') return;
    state.themePref = pref;
    safeSet('filenet-theme', pref);
    applyTheme();
    render();
  }

  function cycleThemePref() {
    const order = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(state.themePref) + 1) % order.length];
    setThemePref(next);
  }

  mqlDark.addEventListener('change', () => {
    if (state.themePref === 'system') applyTheme();
  });

  mqlMobile.addEventListener('change', (e) => {
    state.isMobile = e.matches;
    state.mobileSheetItem = null;
    render();
  });

  window.addEventListener('resize', () => {
    if (state.lightbox) layoutLightboxOcrOverlay();
  });

  /* ==========================================================================
     4. API Client & SSE Live Clipboard Sync
     ========================================================================== */
  let sseSource = null;
  let sseReconnectTimer = null;
  let tempSseSource = null;
  let tempSseReconnectTimer = null;

  async function apiFetch(url, options = {}) {
    const init = {
      credentials: 'same-origin',
      headers: { ...(options.headers || {}) },
      ...options,
    };
    if (options.json !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.json);
      delete init.json;
    }
    const resp = await fetch(url, init);
    const data = await resp.json().catch(() => ({}));
    if (resp.status === 401 && url !== '/api/auth/login') {
      disconnectSSE();
      if (state.status) {
        state.status.authenticated = false;
      }
      render();
      throw new Error(data.error || '登录状态已失效，请重新登录');
    }
    if (!resp.ok) {
      throw new Error(data.error || `请求失败 (${resp.status})`);
    }
    return data;
  }

  function connectSSE() {
    disconnectSSE();
    if (!state.status?.authenticated) return;
    try {
      const es = new EventSource('/api/clipboard/stream');
      sseSource = es;
      const onPayload = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (Array.isArray(data.items)) {
            state.clips = data.items;
            if (data.ttlHours) state.clipTtlHours = data.ttlHours;
            if (data.maxItems) state.clipMaxItems = data.maxItems;
            if (typeof data.autoReadClipboard === 'boolean') state.autoReadClipboard = data.autoReadClipboard;
            render();
          }
        } catch {}
      };
      es.addEventListener('init', onPayload);
      es.addEventListener('update', onPayload);
      es.onerror = () => {
        disconnectSSE();
        if (state.status?.authenticated) {
          sseReconnectTimer = setTimeout(connectSSE, 4000);
        }
      };
    } catch {}
  }

  function disconnectSSE() {
    clearTimeout(sseReconnectTimer);
    sseReconnectTimer = null;
    if (sseSource) {
      try { sseSource.close(); } catch {}
      sseSource = null;
    }
    clearTimeout(tempSseReconnectTimer);
    tempSseReconnectTimer = null;
    if (tempSseSource) {
      try { tempSseSource.close(); } catch {}
      tempSseSource = null;
    }
  }

  function connectTempSSE() {
    clearTimeout(tempSseReconnectTimer);
    tempSseReconnectTimer = null;
    if (tempSseSource) {
      try { tempSseSource.close(); } catch {}
      tempSseSource = null;
    }
    if (!state.status?.authenticated) return;
    try {
      const es = new EventSource('/api/temp-files/stream');
      tempSseSource = es;
      const onPayload = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (Array.isArray(data.items)) {
            state.tempFiles = data.items;
            if (data.dayKey) state.tempDayKey = data.dayKey;
            render();
          }
        } catch {}
      };
      es.addEventListener('init', onPayload);
      es.addEventListener('update', onPayload);
      es.onerror = () => {
        if (tempSseSource) {
          try { tempSseSource.close(); } catch {}
          tempSseSource = null;
        }
        if (state.status?.authenticated) {
          tempSseReconnectTimer = setTimeout(connectTempSSE, 4000);
        }
      };
    } catch {}
  }

  async function loadTempFiles() {
    try {
      const data = await apiFetch('/api/temp-files');
      state.tempFiles = data.items || [];
      if (data.dayKey) state.tempDayKey = data.dayKey;
      render();
    } catch {}
  }

  async function refreshStatus() {
    const data = await apiFetch('/api/status');
    state.status = data;
    if (!state.deviceName) {
      const saved = safeGet('filenet-device-name', '').trim();
      state.deviceName = saved || detectDefaultDeviceName(data.isLoopback);
    }
    if (!data.configured && data.defaultStorageRoot && !state.setupRoot) {
      state.setupRoot = data.defaultStorageRoot;
    }
    if (data.clipboardTtlHours) state.clipTtlHours = data.clipboardTtlHours;
    if (data.clipboardMaxItems) state.clipMaxItems = data.clipboardMaxItems;
    if (typeof data.autoReadClipboard === 'boolean') state.autoReadClipboard = data.autoReadClipboard;
    return data;
  }

  async function loadFiles(dir = state.currentDir) {
    state.loadingFiles = true;
    try {
      const data = await apiFetch(`/api/files?${encodeQuery({ dir })}`);
      state.currentDir = data.dir || '';
      state.breadcrumbs = data.breadcrumbs || [{ name: '我的文件', path: '' }];
      state.items = data.items || [];
      if (data.disk && state.status) {
        state.status.disk = data.disk;
      }
    } catch (err) {
      if (dir !== '') {
        // Directory may have been removed; fall back to root
        state.currentDir = '';
        return loadFiles('');
      }
      showToast(err.message, 'info');
    } finally {
      state.loadingFiles = false;
      render();
    }
  }

  async function loadClipboard() {
    try {
      const data = await apiFetch('/api/clipboard');
      state.clips = data.items || [];
      if (data.ttlHours) state.clipTtlHours = data.ttlHours;
      if (data.maxItems) state.clipMaxItems = data.maxItems;
      if (typeof data.autoReadClipboard === 'boolean') state.autoReadClipboard = data.autoReadClipboard;
      render();
    } catch {}
  }

  async function enterApp() {
    await refreshStatus();
    if (state.status?.authenticated) {
      connectSSE();
      connectTempSSE();
      await Promise.all([loadFiles(''), loadTempFiles(), loadClipboard()]);
    }
    render();
    if (state.status?.authenticated) {
      setTimeout(() => tryAutoReadDeviceClipboard(), 260);
    }
  }

  /* ==========================================================================
     5. Toast & Clipboard Copy
     ========================================================================== */
  let toastTimer = null;
  function showToast(msg, icon = 'check') {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    wrap.innerHTML = `<div class="toast-pill">${icon === 'info' ? I.info(16) : I.check(16)}<span>${esc(msg)}</span></div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (wrap) wrap.innerHTML = '';
    }, 2600);
  }

  function copyClipText(text, clipId) {
    const onDone = () => {
      try { sessionStorage.setItem('filenet-last-clip-prompt', text); } catch {}
      state.copiedClipId = clipId;
      render();
      showToast('已复制到剪贴板');
      setTimeout(() => {
        if (state.copiedClipId === clipId) {
          state.copiedClipId = null;
          render();
        }
      }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone).catch(() => fallbackCopy(text, onDone));
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function blobToPngBlob(blob) {
    if (blob.type === 'image/png') return Promise.resolve(blob);
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((out) => {
            URL.revokeObjectURL(url);
            if (out) resolve(out);
            else reject(new Error('PNG 转换失败'));
          }, 'image/png');
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('图片解码失败'));
      };
      img.src = url;
    });
  }

  async function copyClipImage(clipItem) {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write || !window.isSecureContext) {
      showToast('当前 HTTP 环境不支持直接复制图片，请点「下载」或长按保存', 'info');
      return;
    }
    try {
      const resp = await fetch(clipImageUrl(clipItem.id, false), { credentials: 'same-origin' });
      if (!resp.ok) throw new Error('图片加载失败');
      const rawBlob = await resp.blob();
      const pngBlob = await blobToPngBlob(rawBlob);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      state.copiedClipId = clipItem.id;
      render();
      showToast('已复制图片到剪贴板');
      setTimeout(() => {
        if (state.copiedClipId === clipItem.id) {
          state.copiedClipId = null;
          render();
        }
      }, 1600);
    } catch {
      showToast('当前浏览器拦截了图片复制，请点「下载」或右键/长按复制', 'info');
    }
  }

  function clearPendingClipImage() {
    if (state.clipPendingImage?.previewUrl) {
      try { URL.revokeObjectURL(state.clipPendingImage.previewUrl); } catch {}
    }
    state.clipPendingImage = null;
  }

  function stageClipboardImage(file) {
    if (!file) return;
    const isAllowed = /^image\/(png|jpeg|gif|webp|bmp)$/i.test(file.type) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name || '');
    if (!isAllowed) {
      showToast('仅支持 PNG、JPG、GIF、WebP、BMP 图片', 'info');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('剪贴板图片大小不能超过 15 MB', 'info');
      return;
    }
    clearPendingClipImage();
    const previewUrl = URL.createObjectURL(file);
    state.clipPendingImage = {
      file,
      name: file.name || `截图_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
      size: file.size || 0,
      previewUrl,
    };
    state.tab = 'clipboard';
    render();
  }

  async function uploadClipboardImageDirect(file, caption = '') {
    const qs = encodeQuery({
      name: file.name || '剪贴板图片.png',
      device: state.deviceName,
      caption: caption.trim(),
    });
    const resp = await fetch(`/api/clipboard/image?${qs}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `图片发送失败 (${resp.status})`);
    return data;
  }

  function openClipImageLightbox(clipId) {
    const imgs = state.clips
      .filter((x) => x.kind === 'image')
      .map((x) => ({
        id: x.id,
        isClip: true,
        mediaKind: 'image',
        isHeic: false,
        name: x.name || '剪贴板图片',
        type: '图片',
        size: x.size || 0,
        createdAt: x.createdAt,
      }));
    const idx = imgs.findIndex((x) => x.id === clipId);
    if (idx < 0) return;
    state.lightbox = { items: imgs, index: idx, fallback: false, zoom: 1, panX: 0, panY: 0 };
    render();
    ensureLightboxOcr(clipId);
  }

  function layoutLightboxOcrOverlay() {
    const lb = state.lightbox;
    if (!lb || !lb.items.length) return;
    const media = lb.items[lb.index];
    if (!media || !media.isClip || lb.fallback) return;

    const img = document.querySelector('img[data-lb-img="1"]');
    const layer = document.querySelector('[data-lb-ocr-layer]');
    if (!img || !layer) return;

    const ocr = state.ocrCache[media.id];
    const footEl = document.getElementById('lbFootText');
    const toggleBtn = document.getElementById('lbOcrBoxBtn');
    const loading = Boolean(state.ocrLoadingIds[media.id]);

    if (footEl) {
      if (loading && !ocr) {
        footEl.textContent = '正在提取图片文字，稍后即可直接选中复制…';
      } else if (ocr && Array.isArray(ocr.blocks) && ocr.blocks.length > 0) {
        footEl.textContent = `可直接拖选图片上的文字复制（已识别 ${ocr.blocks.length} 处）${lb.items.length > 1 ? ' · 左右键切换' : ''}`;
      } else {
        footEl.textContent = `按 Esc 关闭${lb.items.length > 1 ? ' · 左右方向键切换上一项 / 下一项' : ''}`;
      }
    }
    if (toggleBtn) {
      const hasBlocks = Boolean(ocr && Array.isArray(ocr.blocks) && ocr.blocks.length > 0);
      toggleBtn.style.display = hasBlocks ? '' : 'none';
      toggleBtn.classList.toggle('active', Boolean(state.lbShowOcrBoxes));
    }

    layer.classList.toggle('show-boxes', Boolean(state.lbShowOcrBoxes));

    if (!img.complete || !img.naturalWidth || !img.naturalHeight) return;
    if (!ocr || !Array.isArray(ocr.blocks) || ocr.blocks.length === 0) {
      layer.innerHTML = '';
      return;
    }

    const renW = img.clientWidth;
    const renH = img.clientHeight;
    if (renW <= 0 || renH <= 0) return;

    layer.style.width = `${renW}px`;
    layer.style.height = `${renH}px`;
    layer.style.left = `${img.offsetLeft}px`;
    layer.style.top = `${img.offsetTop}px`;

    // Skip rebuilding if user currently has text selected inside this layer
    const sel = window.getSelection?.();
    if (sel && !sel.isCollapsed && layer.contains(sel.anchorNode) && layer.dataset.renderedFor === `${media.id}:${renW}x${renH}`) {
      return;
    }

    const sx = renW / img.naturalWidth;
    const sy = renH / img.naturalHeight;
    const frag = document.createDocumentFragment();
    const pendingFits = [];

    for (const block of ocr.blocks) {
      if (!block || typeof block.text !== 'string' || !block.text || !Array.isArray(block.box) || block.box.length !== 4) {
        continue;
      }
      const [p0, p1, , p3] = block.box;
      const x0 = Number(p0[0]) * sx;
      const y0 = Number(p0[1]) * sy;
      const x1 = Number(p1[0]) * sx;
      const y1 = Number(p1[1]) * sy;
      const x3 = Number(p3[0]) * sx;
      const y3 = Number(p3[1]) * sy;

      const wPx = Math.hypot(x1 - x0, y1 - y0);
      const hPx = Math.hypot(x3 - x0, y3 - y0);
      if (wPx < 2 || hPx < 2) continue;

      const angleRad = Math.atan2(y1 - y0, x1 - x0);
      const boxEl = document.createElement('span');
      boxEl.className = 'lb-ocr-block';
      boxEl.style.left = `${x0.toFixed(1)}px`;
      boxEl.style.top = `${y0.toFixed(1)}px`;
      boxEl.style.width = `${wPx.toFixed(1)}px`;
      boxEl.style.height = `${hPx.toFixed(1)}px`;
      if (Math.abs(angleRad) > 0.035) {
        boxEl.style.transform = `rotate(${angleRad.toFixed(4)}rad)`;
      }

      const textEl = document.createElement('span');
      textEl.className = 'lb-ocr-text';
      textEl.style.fontSize = `${Math.max(8, hPx * 0.88).toFixed(2)}px`;
      textEl.textContent = block.text;

      boxEl.appendChild(textEl);
      frag.appendChild(boxEl);
      pendingFits.push({ textEl, wPx });
    }

    layer.innerHTML = '';
    layer.appendChild(frag);
    layer.dataset.renderedFor = `${media.id}:${renW}x${renH}`;

    for (const { textEl, wPx } of pendingFits) {
      const rawW = textEl.offsetWidth;
      if (rawW > 0 && wPx > 0) {
        const ratio = wPx / rawW;
        textEl.style.transform = `scaleX(${Math.max(0.25, Math.min(4, ratio)).toFixed(4)})`;
      }
    }
  }

  async function ensureLightboxOcr(clipId) {
    if (!clipId) return;
    if (state.ocrCache[clipId] && Array.isArray(state.ocrCache[clipId].blocks)) {
      layoutLightboxOcrOverlay();
      return;
    }
    if (state.ocrLoadingIds[clipId]) return;
    state.ocrLoadingIds[clipId] = true;
    layoutLightboxOcrOverlay();
    try {
      const data = await apiFetch(`/api/clipboard/${encodeURIComponent(clipId)}/ocr`, {
        method: 'POST',
        json: {},
      });
      state.ocrCache[clipId] = {
        text: typeof data.text === 'string' ? data.text : '',
        lines: Number(data.lines || 0),
        blocks: Array.isArray(data.blocks) ? data.blocks : [],
        engine: data.engine || 'Umi-OCR',
        cached: Boolean(data.cached),
        updatedAt: data.updatedAt || Date.now(),
      };
    } catch {
      // Silent fallback inside lightbox so viewing photos is never blocked if Umi-OCR is offline
    } finally {
      delete state.ocrLoadingIds[clipId];
      layoutLightboxOcrOverlay();
    }
  }

  function triggerClipImageDownload(item) {
    if (!item) return;
    const a = document.createElement('a');
    a.href = clipImageUrl(item.id, true);
    a.download = item.name || 'image.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function openClipImageMenu(item, x = 0, y = 0) {
    if (!item || item.kind !== 'image') return;
    try { navigator.vibrate?.(15); } catch {}
    state.clipMenu = { item, x, y };
    render();
  }

  async function runClipOcr(item, force = false) {
    if (!item || !item.id) return;
    state.clipMenu = null;
    state.modal = {
      type: 'ocr',
      item,
      loading: true,
      text: '',
      lines: 0,
      cached: false,
      engine: 'Umi-OCR',
      error: '',
    };
    render();

    try {
      const data = await apiFetch(`/api/clipboard/${encodeURIComponent(item.id)}/ocr`, {
        method: 'POST',
        json: force ? { force: true } : {},
      });
      const cachedEntry = {
        text: typeof data.text === 'string' ? data.text : '',
        lines: Number(data.lines || 0),
        blocks: Array.isArray(data.blocks) ? data.blocks : [],
        engine: data.engine || 'Umi-OCR',
        cached: Boolean(data.cached),
        updatedAt: data.updatedAt || Date.now(),
      };
      state.ocrCache[item.id] = cachedEntry;
      layoutLightboxOcrOverlay();

      if (state.modal?.type !== 'ocr' || state.modal.item?.id !== item.id) return;
      state.modal.loading = false;
      state.modal.text = cachedEntry.text;
      state.modal.lines = cachedEntry.lines;
      state.modal.cached = cachedEntry.cached;
      state.modal.engine = cachedEntry.engine;
      state.modal.error = '';
      render();
    } catch (err) {
      if (state.modal?.type !== 'ocr' || state.modal.item?.id !== item.id) return;
      state.modal.loading = false;
      state.modal.error = err.message || '识别失败，请稍后重试';
      render();
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) onDone();
      else showToast('复制失败，请长按或手动选中复制', 'info');
    } catch {
      showToast('当前浏览器禁止自动复制，请手动选择复制', 'info');
    }
  }

  let autoClipCheckedThisLoad = false;

  async function tryAutoReadDeviceClipboard() {
    if (autoClipCheckedThisLoad) return;
    autoClipCheckedThisLoad = true;
    if (!state.status?.authenticated) return;
    if (!state.autoReadClipboard) return;
    if (state.modal || state.lightbox) return;
    if (state.clipDraft.trim()) return;
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function' || !window.isSecureContext) {
      return;
    }
    let raw = '';
    try {
      raw = await navigator.clipboard.readText();
    } catch {
      // Browser denied permission or requires a user gesture (e.g. iOS Safari) — fail silently
      return;
    }
    const text = typeof raw === 'string' ? raw : '';
    const trimmed = text.trim();
    if (!trimmed) return;

    // Skip if already the newest item in shared clipboard
    if (state.clips.length > 0 && state.clips[0].text.trim() === trimmed) {
      return;
    }

    // Skip if already dismissed/copied in this tab session
    try {
      if (sessionStorage.getItem('filenet-last-clip-prompt') === text) return;
    } catch {}

    // Don't interrupt if user opened a modal/lightbox while awaiting permission
    if (state.modal || state.lightbox || !state.status?.authenticated) return;

    const clipped = text.length > MAX_CLIP_CHARS ? text.slice(0, MAX_CLIP_CHARS) : text;
    state.modal = {
      type: 'auto-clip',
      text: clipped,
      truncated: text.length > MAX_CLIP_CHARS,
    };
    render();
  }

  /* ==========================================================================
     6. Real XHR Streaming Upload Queue
     ========================================================================== */
  function extGroupFromName(name) {
    if (/\.(mp4|mov|webm|mkv|m4v|avi)$/i.test(name)) return 'vid';
    if (/\.(jpg|jpeg|png|heic|heif|webp|gif|bmp|avif)$/i.test(name)) return 'img';
    if (/\.pdf$/i.test(name)) return 'pdf';
    if (/\.(xlsx?|csv)$/i.test(name)) return 'xls';
    if (/\.(docx?|pptx?)$/i.test(name)) return 'doc';
    return 'txt';
  }

  function enqueueFiles(fileList, target = state.tab === 'temp' ? 'temp' : 'files') {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const isTemp = target === 'temp';
    const targetDir = isTemp ? '' : state.currentDir;
    const tasks = files.map((file, i) => ({
      id: `up_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      name: file.name || '未命名文件',
      size: file.size || 0,
      extGroup: extGroupFromName(file.name || ''),
      target: isTemp ? 'temp' : 'files',
      dir: targetDir,
      status: 'queued', // queued | uploading | done | error | canceled
      progress: 0,
      speedText: '',
      etaText: '',
      error: '',
      xhr: null,
    }));
    state.uploads = [...tasks, ...state.uploads.slice(0, 20)];
    state.uploadDrawerOpen = true;
    state.uploadCollapsed = false;
    render();
    showToast(isTemp ? `已加入 ${tasks.length} 个临时中转任务` : `已加入 ${tasks.length} 个上传任务`);
    pumpUploadQueue();
  }

  function pumpUploadQueue() {
    const active = state.uploads.some((u) => u.status === 'uploading');
    if (active) return;
    // Pick oldest queued item
    const queued = [...state.uploads].reverse().find((u) => u.status === 'queued');
    if (!queued) return;
    startUploadTask(queued);
  }

  function startUploadTask(task) {
    task.status = 'uploading';
    task.progress = 0;
    task.speedText = '准备中…';
    task.etaText = '';
    renderUploadDrawerOnly();

    const xhr = new XMLHttpRequest();
    task.xhr = xhr;
    const isTemp = task.target === 'temp';
    const url = isTemp
      ? `/api/temp-files/upload?${encodeQuery({ name: task.name, device: state.deviceName })}`
      : `/api/files/upload?${encodeQuery({ dir: task.dir, name: task.name })}`;

    let lastTime = performance.now();
    let lastLoaded = 0;
    let emaSpeed = 0;

    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable || ev.total <= 0) return;
      const now = performance.now();
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.2 || ev.loaded === ev.total) {
        const instSpeed = dt > 0 ? (ev.loaded - lastLoaded) / dt : 0;
        emaSpeed = emaSpeed === 0 ? instSpeed : emaSpeed * 0.65 + instSpeed * 0.35;
        lastTime = now;
        lastLoaded = ev.loaded;
        task.progress = Math.min(99, (ev.loaded / ev.total) * 100);
        task.speedText = emaSpeed > 0 ? `${formatBytes(emaSpeed)}/s` : '';
        if (emaSpeed > 0 && ev.loaded < ev.total) {
          const remSec = Math.max(1, Math.ceil((ev.total - ev.loaded) / emaSpeed));
          task.etaText = remSec >= 60 ? `剩余约 ${Math.ceil(remSec / 60)} 分钟` : `剩余约 ${remSec} 秒`;
        } else {
          task.etaText = '正在保存…';
        }
        renderUploadDrawerOnly();
      }
    };

    xhr.onload = () => {
      task.xhr = null;
      if (xhr.status >= 200 && xhr.status < 300) {
        let resp = {};
        try { resp = JSON.parse(xhr.responseText); } catch {}
        task.status = 'done';
        task.progress = 100;
        if (resp.file?.name && resp.file.name !== task.name) {
          task.name = resp.file.name;
        }
        renderUploadDrawerOnly();
        if (isTemp) {
          loadTempFiles();
        } else if (task.dir === state.currentDir && state.tab === 'files') {
          loadFiles(state.currentDir);
        } else {
          refreshStatus().then(render);
        }
      } else {
        let errMsg = `上传失败 (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed.error) errMsg = parsed.error;
        } catch {}
        task.status = 'error';
        task.error = errMsg;
        renderUploadDrawerOnly();
      }
      pumpUploadQueue();
    };

    xhr.onerror = () => {
      task.xhr = null;
      task.status = 'error';
      task.error = '网络连接中断';
      renderUploadDrawerOnly();
      pumpUploadQueue();
    };

    xhr.onabort = () => {
      task.xhr = null;
      task.status = 'canceled';
      renderUploadDrawerOnly();
      pumpUploadQueue();
    };

    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(task.file);
  }

  function cancelUploadTask(id) {
    const task = state.uploads.find((u) => u.id === id);
    if (!task) return;
    if (task.status === 'uploading' && task.xhr) {
      task.xhr.abort();
    }
    state.uploads = state.uploads.filter((u) => u.id !== id);
    if (state.uploads.length === 0) state.uploadDrawerOpen = false;
    render();
    showToast(`已取消「${task.name}」`, 'info');
    pumpUploadQueue();
  }

  function renderUploadDrawerOnly() {
    const existing = document.getElementById('uploadDrawerHost');
    if (existing) {
      existing.innerHTML = renderUploadDrawerHtml();
    } else {
      render();
    }
  }

  /* ==========================================================================
     7. Shared UI Builders
     ========================================================================== */
  function themeSwitcherHtml(compact = false) {
    if (compact) {
      const icon =
        state.themePref === 'light' ? I.sun(16) : state.themePref === 'dark' ? I.moon(16) : I.auto(16);
      const label =
        state.themePref === 'light' ? '浅色' : state.themePref === 'dark' ? '深色' : '系统';
      return `<button class="mob-icon-btn" data-action="cycle-theme" aria-label="切换外观模式（当前：${label}）" title="外观模式：${label}">${icon}<span>${label}</span></button>`;
    }
    return `<div class="theme-seg" role="group" aria-label="外观模式">
      <button type="button" class="theme-seg-btn ${state.themePref === 'light' ? 'active' : ''}" data-theme-set="light" title="浅色 · 鼠尾草绿">${I.sun(13)}<span>浅色</span></button>
      <button type="button" class="theme-seg-btn ${state.themePref === 'dark' ? 'active' : ''}" data-theme-set="dark" title="深色 · 松墨绿">${I.moon(13)}<span>深色</span></button>
      <button type="button" class="theme-seg-btn ${state.themePref === 'system' ? 'active' : ''}" data-theme-set="system" title="跟随系统">${I.auto(13)}<span>系统</span></button>
    </div>`;
  }

  function fileIconHtml(item, size = 36) {
    if (item.kind === 'folder') {
      return `<div class="f-ico folder" style="width:${size}px;height:${size}px">${I.folderFill(size >= 40 ? 22 : 19)}</div>`;
    }
    const group = item.extGroup || 'txt';
    const map = {
      pdf: ['pdf', I.filePdf(18)],
      xls: ['xls', I.fileGrid(18)],
      doc: ['doc', I.fileText(18)],
      txt: ['txt', I.fileText(18)],
      img: ['img', I.image(18)],
      vid: ['vid', I.video(18)],
    };
    const [cls, svg] = map[group] || map.txt;
    const canThumb =
      (item.path || (item.isTemp && item.id)) &&
      item.isMedia &&
      state.status?.thumbnailsEnabled &&
      state.status?.ffmpegAvailable;

    if (canThumb) {
      const url = item.isTemp ? tempThumbUrl(item.id, 'thumb') : thumbUrl(item.path, 'thumb');
      const vidBadge = group === 'vid' ? `<span class="vid-mini">${I.play(12)}</span>` : '';
      return `<div class="f-ico ${cls}" style="width:${size}px;height:${size}px">${svg}<img class="thumb-img" src="${esc(url)}" alt="" loading="lazy" data-hide-on-error="1" />${vidBadge}</div>`;
    }
    return `<div class="f-ico ${cls}" style="width:${size}px;height:${size}px">${svg}</div>`;
  }

  function diskSummary() {
    const disk = state.status?.disk;
    const label = disk?.label ? String(disk.label) : '';
    const title = label ? `${label} · 磁盘空间` : '所在磁盘空间';
    if (!disk || !disk.totalBytes) {
      return {
        title,
        rightText: '—',
        pct: 0,
        barClass: '',
        freeText: '正在读取磁盘空间…',
        subText: '',
      };
    }
    const usedPct = Math.min(100, Math.max(0, Number(disk.usedPercent || 0)));
    const freeBytes = Number(disk.freeBytes ?? Math.max(0, Number(disk.totalBytes) - Number(disk.usedBytes || 0)));
    const freePct = disk.freePercent !== undefined
      ? Math.min(100, Math.max(0, Number(disk.freePercent)))
      : Number((100 - usedPct).toFixed(1));
    const barClass = usedPct >= 95 ? ' is-danger' : usedPct >= 85 ? ' is-warn' : '';
    return {
      title,
      rightText: `剩 ${freePct}%`,
      pct: usedPct,
      barClass,
      freeText: `剩余 ${formatBytes(freeBytes)}`,
      subText: `共 ${formatBytes(disk.totalBytes)} · 已用 ${formatBytes(disk.usedBytes)}`,
    };
  }

  function renderVisualPanel(subtitleBadge) {
    return `<section class="login-art" aria-hidden="true">
      <div class="login-art-top">
        <div class="login-art-brand">${I.logo(36)}<span>FileNet</span></div>
        <span class="login-art-pill">${I.shield(13)}<span>${esc(subtitleBadge)}</span></span>
      </div>
      <div class="orbit"></div>
      <div class="vault">${I.folder(95)}</div>
      <div class="login-art-caption">
        <h1>属于你的文件。<br/>安放在自己的地方。</h1>
        <p>照片、生活和那些值得留存的片刻，<br/>都在你的私有空间里。</p>
      </div>
    </section>`;
  }

  /* ==========================================================================
     8. Setup & Login Views
     ========================================================================== */
  function renderSetupView() {
    const isLoopback = Boolean(state.status?.isLoopback);
    const port = state.status?.port || 3890;

    const rightContent = !isLoopback
      ? `<div class="login-inner login-inner-wide">
          <h1>请先在存储主机上完成初始化</h1>
          <p class="login-sub">为保障首次配置安全，存储目录与访问口令仅允许在存储主机本机设置。</p>
          <div class="setup-blocked-box">
            <div>请在运行 FileNet 的存储主机上打开浏览器，访问以下地址完成初始化：</div>
            <code>http://127.0.0.1:${esc(port)}</code>
            <div style="margin-top:10px;font-size:13px;color:var(--muted)">完成后，即可回到当前设备刷新页面并输入口令登录。</div>
          </div>
          <div style="margin-top:20px">
            <button class="btn btn-primary btn-lg" style="width:100%" data-action="retry-status">${I.refresh(16)}<span>已完成初始化，刷新检查</span></button>
          </div>
        </div>`
      : `<div class="login-inner login-inner-wide">
          <span class="login-kicker">${I.sliders(13)}<span>首次启动初始化</span></span>
          <h1>配置你的 FileNet 存储主机</h1>
          <p class="login-sub">设置文件保存位置与访问口令，随后所有设备即可通过 Tailscale 访问。</p>

          <form class="login-form" id="setupForm" novalidate>
            <div>
              <label class="field-label" for="setupRootInput">存储根目录</label>
              <input id="setupRootInput" class="field-input mono" type="text" placeholder="例如 D:\\FileNetData" value="${esc(state.setupRoot)}" />
              <div class="field-hint">所有上传的文件与文件夹都将保存在此目录内（若目录不存在将自动创建）。</div>
            </div>

            <div>
              <label class="field-label" for="setupPwInput">访问口令</label>
              <div class="pw-wrap has-lead">
                <span class="pw-lead">${I.lock(17)}</span>
                <input id="setupPwInput" class="field-input" type="${state.pwVisible ? 'text' : 'password'}" placeholder="至少 4 位字符" autocomplete="new-password" value="${esc(state.setupPw1)}" />
                <button type="button" class="pw-eye" data-action="toggle-pw" aria-label="显示或隐藏口令">
                  ${state.pwVisible ? I.eyeOff(17) : I.eye(17)}
                </button>
              </div>
            </div>

            <div>
              <label class="field-label" for="setupPw2Input">确认访问口令</label>
              <div class="pw-wrap has-lead">
                <span class="pw-lead">${I.lock(17)}</span>
                <input id="setupPw2Input" class="field-input" type="${state.pwVisible ? 'text' : 'password'}" placeholder="再次输入访问口令" autocomplete="new-password" value="${esc(state.setupPw2)}" />
              </div>
            </div>

            <div>
              <span class="field-label">网络监听范围</span>
              <div class="radio-group">
                <label class="radio-card ${state.setupBindMode === 'tailscale-local' ? 'selected' : ''}">
                  <input type="radio" name="setupBindMode" value="tailscale-local" ${state.setupBindMode === 'tailscale-local' ? 'checked' : ''} />
                  <div>
                    <div class="radio-card-title">仅本机与 Tailscale（推荐）</div>
                    <div class="radio-card-desc">只监听 127.0.0.1 和 Tailscale 内网地址，避免暴露给陌生局域网</div>
                  </div>
                </label>
                <label class="radio-card ${state.setupBindMode === 'all' ? 'selected' : ''}">
                  <input type="radio" name="setupBindMode" value="all" ${state.setupBindMode === 'all' ? 'checked' : ''} />
                  <div>
                    <div class="radio-card-title">所有网络接口（含局域网）</div>
                    <div class="radio-card-desc">监听 0.0.0.0，允许同一 Wi-Fi 下的设备通过局域网 IP 访问</div>
                  </div>
                </label>
              </div>
            </div>

            ${state.setupError ? `<div class="form-error">${esc(state.setupError)}</div>` : ''}

            <button type="submit" class="btn btn-primary btn-lg" ${state.submitting ? 'disabled' : ''}>
              <span>${state.submitting ? '正在保存配置…' : '完成配置并进入 FileNet'}</span>
              ${I.arrowRight(17)}
            </button>
          </form>
        </div>`;

    return `<div class="login-view">
      ${renderVisualPanel('首次启动 · 主机初始化')}
      <section class="login-form-side">
        <div class="login-mobile-brand">${I.logo(30)}<span>FileNet</span></div>
        <div class="login-corner">${themeSwitcherHtml(false)}</div>
        ${rightContent}
      </section>
    </div>`;
  }

  function renderLoginView() {
    const devLabel = state.deviceName || detectDefaultDeviceName(state.status?.isLoopback);
    return `<div class="login-view">
      ${renderVisualPanel('Tailscale 内网访问')}
      <section class="login-form-side">
        <div class="login-mobile-brand">${I.logo(30)}<span>FileNet</span></div>
        <div class="login-corner">${themeSwitcherHtml(false)}</div>
        <div class="login-inner">
          <h1>欢迎回来</h1>
          <p class="login-sub">我的私有网盘，随手可达。</p>

          <form class="login-form" id="loginForm" novalidate>
            <div>
              <label class="field-label" for="pwInput">访问口令</label>
              <div class="pw-wrap">
                <input
                  id="pwInput"
                  class="field-input"
                  type="${state.pwVisible ? 'text' : 'password'}"
                  placeholder="输入你的访问口令"
                  autocomplete="current-password"
                  value="${esc(state.pwDraft)}"
                />
                <button type="button" class="pw-eye" data-action="toggle-pw" aria-label="${state.pwVisible ? '隐藏口令' : '显示口令'}">
                  ${state.pwVisible ? I.eyeOff(18) : I.eye(18)}
                </button>
              </div>
              <div class="form-error" role="alert">${esc(state.loginError)}</div>
            </div>

            <label class="check-row">
              <input type="checkbox" id="rememberChk" ${state.loginRemember ? 'checked' : ''} />
              <span>记住这台设备（30 天免重复输入口令）</span>
            </label>

            <button type="submit" class="btn btn-primary btn-login" ${state.submitting ? 'disabled' : ''}>
              <span>${state.submitting ? '正在验证…' : '进入'}</span>
              ${I.chevRight(17)}
            </button>

            <div class="login-device-bar">
              <span class="ldb-left">${deviceIcon(devLabel, 15)}<span>当前设备：<strong>${esc(devLabel)}</strong></span></span>
              <span class="ldb-status"><span class="dot-online"></span>${state.status?.isLoopback ? '本机直连' : '私有直连'}</span>
            </div>
          </form>

          <div class="privacy">${I.lock(14)}<span>仅限本人设备使用 · Tailscale 内网访问</span></div>
        </div>
      </section>
    </div>`;
  }

  /* ==========================================================================
     9. Desktop Views (Rail + Files / Clipboard)
     ========================================================================== */
  function renderDesktopRail() {
    const disk = diskSummary();
    const isLoopback = Boolean(state.status?.isLoopback);
    const tsIps = state.status?.tailscaleIps || [];
    const port = state.status?.port || 3890;

    return `<aside class="rail">
      <div class="rail-brand">
        ${I.logo(30)}
        <div class="rail-brand-text">
          <span class="rail-brand-name">FileNet</span>
          <span class="rail-brand-sub">我的私有网盘</span>
        </div>
      </div>

      <nav class="rail-nav">
        <button class="rail-item ${state.tab === 'clipboard' ? 'active' : ''}" data-tab="clipboard">
          ${I.clip(18)}
          <span>共享剪贴板</span>
          <span class="rail-badge">${state.clips.length}</span>
        </button>
        <button class="rail-item ${state.tab === 'temp' ? 'active' : ''}" data-tab="temp">
          ${I.clock(18)}
          <span>临时中转</span>
          <span class="rail-badge">${state.tempFiles.length}</span>
        </button>
        <button class="rail-item ${state.tab === 'files' ? 'active' : ''}" data-tab="files">
          ${I.folder(18)}
          <span>我的文件</span>
          <span class="rail-badge">${state.items.length}</span>
        </button>
      </nav>

      <div class="rail-section-label">连接信息</div>
      <div class="rail-info-list">
        <div class="rail-info-row">
          ${deviceIcon(state.deviceName, 14)}
          <span>当前设备</span>
          <span class="rail-info-val" title="${esc(state.deviceName)}">${esc(state.deviceName)}</span>
        </div>
        ${tsIps.length > 0 ? `
          <div class="rail-info-row">
            ${I.shield(14)}
            <span>Tailscale</span>
            <span class="rail-info-val" title="http://${esc(tsIps[0])}:${esc(port)}">${esc(tsIps[0])}</span>
          </div>
        ` : ''}
      </div>

      <div class="rail-spacer"></div>

      <div class="host-card">
        <div class="host-card-icon">${I.hardDrive(16)}</div>
        <div>
          <div class="host-card-title">已连接 · 存储主机</div>
          <div class="host-card-sub">${isLoopback ? '本机管理模式' : 'Tailscale 私有直连'}</div>
        </div>
      </div>

      <div class="storage-box">
        <div class="storage-top">
          <span>${esc(disk.title)}</span>
          <span class="storage-pct${disk.barClass}">${esc(disk.rightText)}</span>
        </div>
        <div class="storage-track">
          <span class="storage-fill${disk.barClass}" style="width:${disk.pct}%"></span>
        </div>
        <div class="storage-free">${esc(disk.freeText)}</div>
        ${disk.subText ? `<div class="storage-text">${esc(disk.subText)}</div>` : ''}
      </div>

      <div class="rail-foot-acts">
        ${isLoopback ? `
          <button class="rail-sub-btn config-btn" data-action="open-host-config">
            ${I.sliders(15)}
            <span>主机配置</span>
          </button>
        ` : ''}
        <button class="rail-sub-btn" data-action="logout">
          ${I.logOut(15)}
          <span>退出登录</span>
        </button>
      </div>
    </aside>`;
  }

  function renderDesktopFiles() {
    const curTitle = state.breadcrumbs[state.breadcrumbs.length - 1]?.name || '我的文件';
    const crumbHtml = state.breadcrumbs
      .map((b, idx) => {
        const isLast = idx === state.breadcrumbs.length - 1;
        const part = isLast
          ? `<strong>${esc(b.name)}</strong>`
          : `<button data-open-dir="${esc(b.path)}">${esc(b.name)}</button>`;
        return idx === 0 ? part : `${I.chevRight(13)}${part}`;
      })
      .join('');

    const panelBody =
      state.items.length === 0
        ? `<div class="empty-state">
            ${I.emptyFolder()}
            <h3>这个文件夹还是空的</h3>
            <p>把文件拖到这里，或点击上方「上传文件」把照片、视频和文档存入存储主机。</p>
            <div class="empty-actions">
              <button class="btn btn-primary" data-action="pick-files">${I.upload(16)}<span>上传文件</span></button>
              <button class="btn btn-secondary" data-action="open-new-folder">${I.folderPlus(16)}<span>新建文件夹</span></button>
            </div>
          </div>`
        : `<div class="file-thead">
            <div>名称</div>
            <div>类型</div>
            <div class="th-r">大小</div>
            <div class="th-r">修改时间</div>
            <div class="th-act">操作</div>
          </div>
          <div class="file-tbody">
            ${state.items
              .map((item, idx) => {
                const sizeText = item.kind === 'folder' ? `${item.childCount} 项` : formatBytes(item.size);
                return `<div class="file-row" data-row-idx="${idx}">
                  <div class="f-name-cell">
                    ${fileIconHtml(item, 36)}
                    <span class="f-name-text" title="${esc(item.name)}">${esc(item.name)}</span>
                  </div>
                  <div class="f-type">${esc(item.type)}</div>
                  <div class="f-size">${esc(sizeText)}</div>
                  <div class="f-time">${esc(formatTime(item.mtimeMs))}</div>
                  <div class="f-acts">
                    ${
                      item.kind === 'file'
                        ? `<button class="act-chip" data-item-act="download" data-idx="${idx}" title="下载">${I.download(14)}<span>下载</span></button>`
                        : ''
                    }
                    <button class="act-chip" data-item-act="rename" data-idx="${idx}" title="重命名">重命名</button>
                    <button class="act-chip" data-item-act="move" data-idx="${idx}" title="移动">移动</button>
                    <button class="act-chip danger" data-item-act="delete" data-idx="${idx}" title="删除">删除</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`;

    return `<section class="desk-main">
      <div class="desk-header">
        <div>
          <div class="crumb">${crumbHtml}</div>
          <div class="page-title-row">
            <h1 class="page-title" title="${esc(curTitle)}">${esc(curTitle)}</h1>
            <span class="count-chip">${state.items.length} 项</span>
          </div>
        </div>
        <div class="desk-actions">
          <button class="btn btn-primary" data-action="pick-files">${I.upload(16)}<span>上传文件</span></button>
          <button class="btn btn-secondary" data-action="open-new-folder">${I.folderPlus(16)}<span>新建文件夹</span></button>
          ${themeSwitcherHtml(false)}
        </div>
      </div>

      <div class="file-panel">${panelBody}</div>

      <div class="drop-hint">
        ${I.upload(16)}
        <span>也可以把文件直接拖到这里上传 · <strong>支持一次多选与大文件视频</strong></span>
      </div>
    </section>`;
  }

  function renderDesktopTempFiles() {
    const dayLabel = state.tempDayKey ? `（${state.tempDayKey}）` : '';
    const panelBody =
      state.tempFiles.length === 0
        ? `<div class="empty-state">
            ${I.emptyTemp()}
            <h3>今天还没有中转文件</h3>
            <p>临时图片、视频或小文件拖到这里或点击上传，5 台设备实时可见，次日 00:00 自动清理。</p>
            <div class="empty-actions">
              <button class="btn btn-primary" data-action="pick-files">${I.upload(16)}<span>上传临时文件</span></button>
            </div>
          </div>`
        : `<div class="temp-thead">
            <div>文件名称</div>
            <div>来源设备</div>
            <div class="th-r">大小</div>
            <div class="th-r">上传时间</div>
            <div class="th-act">操作</div>
          </div>
          <div class="file-tbody">
            ${state.tempFiles
              .map((tf, idx) => {
                const iconItem = { ...tf, kind: 'file', isTemp: true };
                return `<div class="temp-row" data-temp-idx="${idx}">
                  <div class="f-name-cell">
                    ${fileIconHtml(iconItem, 40)}
                    <span class="f-name-text" title="${esc(tf.name)}">${esc(tf.name)}</span>
                  </div>
                  <div><span class="temp-dev">${deviceIcon(tf.device, 13)}<span>${esc(tf.device)}</span></span></div>
                  <div class="f-size">${esc(formatBytes(tf.size))}</div>
                  <div class="f-time">${esc(formatClockTime(tf.createdAt))}</div>
                  <div class="f-acts">
                    ${tf.isMedia ? `<button class="act-chip" data-temp-act="preview" data-idx="${idx}">预览</button>` : ''}
                    <button class="act-chip" data-temp-act="save" data-idx="${idx}" title="转存到我的文件">${I.bookmarkPlus(14)}<span>转存</span></button>
                    <button class="act-chip" data-temp-act="download" data-idx="${idx}" title="下载">${I.download(14)}<span>下载</span></button>
                    <button class="act-chip danger" data-temp-act="delete" data-idx="${idx}" title="删除">删除</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`;

    return `<section class="desk-main">
      <div class="desk-header">
        <div>
          <div class="crumb"><button data-tab="clipboard">共享剪贴板</button>${I.chevRight(13)}<strong>临时中转</strong></div>
          <div class="page-title-row">
            <h1 class="page-title">临时中转</h1>
            <span class="count-chip">${state.tempFiles.length} 项</span>
          </div>
        </div>
        <div class="desk-actions">
          <button class="btn btn-primary" data-action="pick-files">${I.upload(16)}<span>上传临时文件</span></button>
          <button class="btn btn-secondary" data-tab="files">${I.folder(16)}<span>我的文件</span></button>
          ${themeSwitcherHtml(false)}
        </div>
      </div>

      <div class="temp-rules-bar">
        <div class="temp-rules-left">
          ${I.clock(16)}
          <span>仅保留当天${esc(dayLabel)}的文件，次日 00:00 自动清理；重要文件可点「转存」保存到我的文件。</span>
        </div>
        <div class="temp-rules-right">
          <span class="temp-quota">今天 ${state.tempFiles.length} 项</span>
          <button class="btn btn-danger-outline btn-sm" data-action="open-clear-temp" ${state.tempFiles.length === 0 ? 'disabled' : ''}>${I.trash(14)}<span>清空</span></button>
        </div>
      </div>

      <div class="file-panel">${panelBody}</div>

      <div class="drop-hint">
        ${I.upload(16)}
        <span>直接把临时图片或视频拖到这里即可跨设备中转 · <strong>次日自动释放空间</strong></span>
      </div>
    </section>`;
  }

  function renderDesktopClipboard() {
    const devEditHtml = state.editingDevice
      ? `<input id="deviceNameInput" class="clip-dev-input" type="text" maxlength="40" value="${esc(state.deviceName)}" />
         <button type="button" class="clip-dev-edit-btn" data-action="save-device-name">保存</button>`
      : `<strong>${esc(state.deviceName)}</strong>
         <button type="button" class="clip-dev-edit-btn" data-action="edit-device-name">修改</button>`;

    const metaBase = (c) => `<span class="clip-src">${deviceIcon(c.device, 13)}<span>${esc(c.device)}</span></span>
      <span class="clip-meta-sep">·</span>
      <span class="clip-time">${esc(formatRelativeTime(c.createdAt))}</span>`;

    const listHtml =
      state.clips.length === 0
        ? `<div class="clip-empty-panel">
            <div class="empty-state">
              ${I.emptyClip()}
              <h3>剪贴板是空的</h3>
              <p>在任意设备输入文字、粘贴截图（Ctrl+V）或上传图片并发送，这里就会实时同步显示。</p>
            </div>
          </div>`
        : `<div class="clip-list">
            ${state.clips
              .map((c) => {
                const copied = state.copiedClipId === c.id;
                if (c.kind === 'image') {
                  return `<article class="clip-card">
                    <div class="clip-body">
                      <div class="clip-img-wrap" data-clip-preview="${esc(c.id)}" data-clip-img-lp="${esc(c.id)}" title="点击查看大图 · 长按或右键弹出菜单">
                        <img class="clip-img-thumb" src="${esc(clipImageUrl(c.id, false))}" alt="${esc(c.name || '剪贴板图片')}" draggable="false" />
                      </div>
                      ${c.text ? `<div class="clip-img-caption">${esc(c.text)}</div>` : ''}
                    </div>
                    <div class="clip-meta">
                      ${metaBase(c)}
                      <span class="clip-meta-sep">·</span>
                      <span class="clip-time">${esc(formatBytes(c.size))}</span>
                      <span class="clip-card-acts">
                        <button class="copy-btn ${copied ? 'copied' : ''}" data-copy-clip="${esc(c.id)}">
                          ${copied ? I.check(14) : I.copy(14)}
                          <span>${copied ? '已复制' : '复制'}</span>
                        </button>
                        <button class="icon-btn" data-ocr-clip="${esc(c.id)}" title="识别文字（Umi-OCR）" aria-label="识别文字">${I.scanText(15)}</button>
                        <a class="icon-btn" href="${esc(clipImageUrl(c.id, true))}" download="${esc(c.name || 'image.png')}" title="下载图片" aria-label="下载">${I.download(15)}</a>
                        <button class="icon-btn danger" data-del-clip="${esc(c.id)}" title="删除这条记录" aria-label="删除">${I.x(15)}</button>
                      </span>
                    </div>
                  </article>`;
                }
                return `<article class="clip-card">
                  <div class="clip-body">
                    <div class="clip-text ${c.isUrl ? 'is-url' : ''}">${esc(c.text)}</div>
                  </div>
                  <div class="clip-meta">
                    ${metaBase(c)}
                    <span class="clip-card-acts">
                      <button class="copy-btn ${copied ? 'copied' : ''}" data-copy-clip="${esc(c.id)}">
                        ${copied ? I.check(14) : I.copy(14)}
                        <span>${copied ? '已复制' : '复制'}</span>
                      </button>
                      <button class="icon-btn danger" data-del-clip="${esc(c.id)}" title="删除这条记录" aria-label="删除">${I.x(15)}</button>
                    </span>
                  </div>
                </article>`;
              })
              .join('')}
          </div>`;

    const stagedImgHtml = state.clipPendingImage
      ? `<div class="clip-staged-img">
          <img class="clip-staged-thumb" src="${esc(state.clipPendingImage.previewUrl)}" alt="" />
          <div class="clip-staged-meta">
            <div class="clip-staged-name">${esc(state.clipPendingImage.name)}</div>
            <div class="clip-staged-size">${esc(formatBytes(state.clipPendingImage.size))} · 可选填上方说明文字后发送</div>
          </div>
          <button type="button" class="icon-btn danger" data-action="remove-clip-img" title="移除图片" aria-label="移除图片">${I.x(16)}</button>
        </div>`
      : '';

    return `<section class="desk-main">
      <div class="desk-header">
        <div>
          <div class="eyebrow">设备之间，自在流转</div>
          <div class="page-title-row">
            <h1 class="page-title">共享剪贴板</h1>
          </div>
          <p class="page-sub">复制在这台，接着用在那台。</p>
        </div>
        <div class="desk-actions">
          <button class="btn btn-secondary" data-tab="files">${I.folder(16)}<span>我的文件</span></button>
          ${themeSwitcherHtml(false)}
        </div>
      </div>

      <div class="clip-rule">
        <span class="clip-rule-text">${I.info(15)}<span>内容保留 ${state.clipTtlHours} 小时，最多保留 ${state.clipMaxItems} 条</span></span>
        <span class="clip-rule-actions">
          <span class="clip-quota">${state.clips.length} / ${state.clipMaxItems} 条</span>
          <label class="clip-auto-toggle" title="开启后进入网页自动读取设备剪贴板并弹窗询问（全部设备同步）">
            <input type="checkbox" data-pref-auto-clip="1" ${state.autoReadClipboard ? 'checked' : ''} />
            <span class="toggle-track"></span>
            <span>自动读取</span>
          </label>
          <button class="clip-clear-btn" data-action="open-clear-clip" ${state.clips.length === 0 ? 'disabled' : ''}>清空</button>
        </span>
      </div>

      <div class="clipboard-layout">
        <div class="clip-composer">
          <div class="composer-head">
            <h2>发送一段文字</h2>
            <span class="clip-char ${state.clipDraft.length > MAX_CLIP_CHARS ? 'over' : ''}" id="clipCharCount">${state.clipDraft.length} / ${MAX_CLIP_CHARS} 字</span>
          </div>
          <textarea id="clipTextarea" class="clip-textarea" maxlength="${MAX_CLIP_CHARS}" placeholder="输入或粘贴文字，发送到所有设备">${esc(state.clipDraft)}</textarea>
          ${stagedImgHtml}
          <div class="clip-composer-tools">
            <button type="button" class="clip-img-pick-btn" data-action="pick-clip-img">${I.image(14)}<span>图片</span></button>
            <span class="clip-composer-hint" title="Ctrl + Enter 发送 · 支持 Ctrl+V 粘贴截图">Ctrl+Enter 发送 · Ctrl+V 贴图</span>
          </div>
          <div class="clip-composer-foot">
            <span class="clip-dev-tag${state.editingDevice ? ' is-editing' : ''}">
              ${deviceIcon(state.deviceName, 14)}
              ${devEditHtml}
              ${state.editingDevice ? '' : '<span class="clip-dev-suffix">· 当前设备</span>'}
            </span>
            <button class="btn btn-primary clip-send-btn" data-action="send-clip" ${state.submitting ? 'disabled' : ''}>${I.send(15)}<span>${state.submitting ? '发送中…' : '发送'}</span></button>
          </div>
        </div>

        <div class="clip-list-col">
          ${listHtml}
        </div>
      </div>
    </section>`;
  }

  /* ==========================================================================
     10. Mobile Views (< 768px)
     ========================================================================== */
  function renderMobileView() {
    const isFiles = state.tab === 'files';
    const isTemp = state.tab === 'temp';
    const isClip = state.tab === 'clipboard';
    const isLoopback = Boolean(state.status?.isLoopback);
    const disk = diskSummary();
    const curTitle = state.breadcrumbs[state.breadcrumbs.length - 1]?.name || '我的文件';
    const parentCrumb = state.breadcrumbs.length > 1 ? state.breadcrumbs[state.breadcrumbs.length - 2] : null;
    const headerTitle = isFiles ? curTitle : isTemp ? '临时中转' : '共享剪贴板';
    const headerSub = isFiles || isTemp
      ? '已连接 · 存储主机'
      : `当前设备：${state.deviceName}`;

    let scrollHtml = '';
    if (isFiles) {
      scrollHtml = `
        <div class="mob-storage">
          <div class="mob-storage-top">
            <span>${esc(disk.title)}</span>
            <span class="mob-storage-pct${disk.barClass}">${esc(disk.rightText)}</span>
          </div>
          <div class="storage-track">
            <span class="storage-fill${disk.barClass}" style="width:${disk.pct}%"></span>
          </div>
          <div class="storage-free mob">${esc(disk.freeText)}</div>
          ${disk.subText ? `<div class="storage-text mob">${esc(disk.subText)}</div>` : ''}
        </div>

        <div class="mob-cta-row">
          <button class="btn btn-primary mob-cta" data-action="pick-album">
            ${I.image(18)}<span>从相册选择</span>
          </button>
          <button class="btn btn-secondary mob-cta" data-action="open-new-folder">
            ${I.folderPlus(17)}<span>新建文件夹</span>
          </button>
        </div>

        ${
          parentCrumb
            ? `<div class="mob-crumb-bar">
                <button class="mob-back-btn" data-open-dir="${esc(parentCrumb.path)}">${I.arrowLeft(16)}<span>返回 ${esc(parentCrumb.name)}</span></button>
                <span class="count-chip">${state.items.length} 项</span>
              </div>`
            : `<div class="mob-sec-label">
                <span>当前位置：我的文件</span>
                <span class="tnum">${state.items.length} 项</span>
              </div>`
        }

        ${
          state.items.length === 0
            ? `<div style="text-align:center;padding:34px 12px">
                ${I.emptyFolder()}
                <h3 style="font-size:17px;color:var(--ink);margin-top:10px">这个文件夹还是空的</h3>
                <p style="font-size:14px;color:var(--muted);margin-top:6px">点击上方「从相册选择」即可上传照片与视频。</p>
              </div>`
            : `<div class="mob-list">
                ${state.items
                  .map((item, idx) => {
                    const sizeText = item.kind === 'folder' ? `${item.childCount} 项` : formatBytes(item.size);
                    return `<div class="mob-item" data-row-idx="${idx}">
                      ${fileIconHtml(item, 44)}
                      <div class="mob-item-body">
                        <div class="mob-item-name">${esc(item.name)}</div>
                        <div class="mob-item-meta">${esc(sizeText)} · ${esc(formatShortTime(item.mtimeMs))}</div>
                      </div>
                      <button class="mob-more-btn" data-mob-more="${idx}" aria-label="更多操作">${I.more(20)}</button>
                    </div>`;
                  })
                  .join('')}
              </div>`
        }
      `;
    } else if (isTemp) {
      scrollHtml = `
        <div class="mob-cta-row">
          <button class="btn btn-primary mob-cta" data-action="pick-album">
            ${I.image(18)}<span>从相册中转</span>
          </button>
          <button class="btn btn-secondary mob-cta" data-action="pick-files">
            ${I.upload(17)}<span>选择文件</span>
          </button>
        </div>

        <div class="mob-temp-rules">
          <span>仅保留当天${state.tempDayKey ? `（${esc(state.tempDayKey)}）` : ''}<br/>次日 00:00 自动清理</span>
          <button class="mob-clear-btn" data-action="open-clear-temp" ${state.tempFiles.length === 0 ? 'disabled' : ''}>清空</button>
        </div>

        ${
          state.tempFiles.length === 0
            ? `<div style="text-align:center;padding:34px 12px">
                ${I.emptyTemp()}
                <h3 style="font-size:17px;color:var(--ink);margin-top:10px">今天还没有中转文件</h3>
                <p style="font-size:14px;color:var(--muted);margin-top:6px">点上方「从相册中转」即可快速发给其他设备。</p>
              </div>`
            : `<div class="mob-list">
                ${state.tempFiles
                  .map((tf, idx) => {
                    const iconItem = { ...tf, kind: 'file', isTemp: true };
                    return `<div class="mob-temp-card">
                      <div class="mob-temp-top" data-temp-open="${idx}">
                        ${fileIconHtml(iconItem, 48)}
                        <div class="mob-item-body">
                          <div class="mob-item-name">${esc(tf.name)}</div>
                          <div class="mob-item-meta">${esc(tf.device)} · ${esc(formatBytes(tf.size))} · ${esc(formatClockTime(tf.createdAt))}</div>
                        </div>
                      </div>
                      <div class="mob-temp-acts">
                        <button class="mob-temp-btn primary" data-temp-act="save" data-idx="${idx}">${I.bookmarkPlus(15)}<span>转存</span></button>
                        <button class="mob-temp-btn" data-temp-act="download" data-idx="${idx}">${I.download(15)}<span>下载</span></button>
                        <button class="mob-temp-del" data-temp-act="delete" data-idx="${idx}" aria-label="删除">${I.trash(16)}</button>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>`
        }
      `;
    } else {
      const devHtml = state.editingDevice
        ? `<input id="deviceNameInput" class="clip-dev-input" type="text" maxlength="40" value="${esc(state.deviceName)}" />
           <button type="button" class="clip-dev-edit-btn" data-action="save-device-name">保存</button>`
        : `<button type="button" class="mob-dev-chip" data-action="edit-device-name">${deviceIcon(state.deviceName, 14)}<strong>${esc(state.deviceName)}</strong>${I.edit(13)}</button>`;

      const mobStagedHtml = state.clipPendingImage
        ? `<div class="clip-staged-img">
            <img class="clip-staged-thumb" src="${esc(state.clipPendingImage.previewUrl)}" alt="" />
            <div class="clip-staged-meta">
              <div class="clip-staged-name">${esc(state.clipPendingImage.name)}</div>
              <div class="clip-staged-size">${esc(formatBytes(state.clipPendingImage.size))}</div>
            </div>
            <button type="button" class="mob-del-clip-btn" data-action="remove-clip-img" aria-label="移除图片">${I.x(16)}</button>
          </div>`
        : '';

      const mobMeta = (c) => `<span class="clip-src">${deviceIcon(c.device, 12)}<span>${esc(c.device)}</span></span>
        <span class="clip-meta-sep">·</span>
        <span class="clip-time">${esc(formatRelativeTime(c.createdAt))}</span>`;

      scrollHtml = `
        <div class="mob-clip-box">
          <div class="mob-composer-head">
            <h2>发送一段文字</h2>
            <span class="clip-char ${state.clipDraft.length > MAX_CLIP_CHARS ? 'over' : ''}" id="clipCharCount">${state.clipDraft.length} / ${MAX_CLIP_CHARS} 字</span>
          </div>
          <textarea id="clipTextarea" class="mob-clip-input" maxlength="${MAX_CLIP_CHARS}" placeholder="输入或粘贴文字，发送到所有设备">${esc(state.clipDraft)}</textarea>
          ${mobStagedHtml}
          <div class="mob-clip-foot">
            <div class="mob-clip-dev">${devHtml}</div>
            <div class="mob-clip-btns">
              <button type="button" class="mob-clip-img-btn" data-action="pick-clip-img">${I.image(16)}<span>图片</span></button>
              <button class="btn btn-primary mob-send-btn" data-action="send-clip" ${state.submitting ? 'disabled' : ''}>${I.send(15)}<span>发送</span></button>
            </div>
          </div>
          <div class="mob-composer-hint">Ctrl + Enter 发送 · 支持粘贴截图或图片</div>
        </div>

        <div class="mob-rules">
          <span>保留 ${state.clipTtlHours} 小时 · 最多 ${state.clipMaxItems} 条</span>
          <span class="mob-rules-right">
            <span class="clip-quota">${state.clips.length}/${state.clipMaxItems}</span>
            <button class="mob-clear-btn" data-action="open-clear-clip" ${state.clips.length === 0 ? 'disabled' : ''}>清空</button>
          </span>
        </div>

        <label class="mob-auto-row">
          <div>
            <strong>自动读取剪贴板</strong>
            <small>进入网页自动读取，一端修改全部设备同步</small>
          </div>
          <span class="clip-auto-toggle">
            <input type="checkbox" data-pref-auto-clip="1" ${state.autoReadClipboard ? 'checked' : ''} />
            <span class="toggle-track"></span>
          </span>
        </label>

        ${
          state.clips.length === 0
            ? `<div style="text-align:center;padding:34px 12px">
                ${I.emptyClip()}
                <h3 style="font-size:17px;color:var(--ink);margin-top:10px">剪贴板是空的</h3>
                <p style="font-size:14px;color:var(--muted);margin-top:6px">输入文字或点「图片」发送即可实时同步。</p>
              </div>`
            : `<div class="mob-list">
                ${state.clips
                  .map((c) => {
                    const copied = state.copiedClipId === c.id;
                    if (c.kind === 'image') {
                      return `<div class="mob-clip-card">
                        <div class="mob-clip-img-wrap" data-clip-preview="${esc(c.id)}" data-clip-img-lp="${esc(c.id)}">
                          <img class="mob-clip-img-thumb" src="${esc(clipImageUrl(c.id, false))}" alt="${esc(c.name || '剪贴板图片')}" draggable="false" />
                        </div>
                        ${c.text ? `<div class="clip-img-caption">${esc(c.text)}</div>` : ''}
                        <div class="mob-clip-row">
                          <span class="mob-clip-meta">${mobMeta(c)}<span class="clip-meta-sep">·</span><span class="clip-time">${esc(formatBytes(c.size))}</span></span>
                          <div class="mob-clip-acts">
                            <button class="mob-copy-btn ${copied ? 'copied' : ''}" data-copy-clip="${esc(c.id)}">
                              ${copied ? I.check(15) : I.copy(15)}
                              <span>${copied ? '已复制' : '复制'}</span>
                            </button>
                            <a class="mob-del-clip-btn" href="${esc(clipImageUrl(c.id, true))}" download="${esc(c.name || 'image.png')}" aria-label="下载">${I.download(16)}</a>
                            <button class="mob-del-clip-btn" data-del-clip="${esc(c.id)}" aria-label="删除">${I.x(16)}</button>
                          </div>
                        </div>
                      </div>`;
                    }
                    return `<div class="mob-clip-card">
                      <div class="mob-clip-text ${c.isUrl ? 'is-url' : ''}">${esc(c.text)}</div>
                      <div class="mob-clip-row">
                        <span class="mob-clip-meta">${mobMeta(c)}</span>
                        <div class="mob-clip-acts">
                          <button class="mob-copy-btn ${copied ? 'copied' : ''}" data-copy-clip="${esc(c.id)}">
                            ${copied ? I.check(15) : I.copy(15)}
                            <span>${copied ? '已复制' : '复制'}</span>
                          </button>
                          <button class="mob-del-clip-btn" data-del-clip="${esc(c.id)}" aria-label="删除">${I.x(16)}</button>
                        </div>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>`
        }
      `;
    }

    const sheetItem = state.mobileSheetItem;
    const sheetHtml = sheetItem
      ? `<div class="mob-sheet-backdrop" data-close-sheet="1">
          <div class="mob-sheet">
            <div class="sheet-grab"></div>
            <div class="sheet-head">
              <div class="sheet-head-name">${esc(sheetItem.name)}</div>
              <div class="sheet-head-meta">${esc(sheetItem.type)} · ${sheetItem.kind === 'folder' ? `${sheetItem.childCount} 项` : formatBytes(sheetItem.size)}</div>
            </div>
            ${
              sheetItem.kind === 'file'
                ? `<button class="sheet-action" data-sheet-act="download">${I.download(19)}<span>下载</span></button>`
                : `<button class="sheet-action" data-sheet-act="open">${I.folderOpen(19)}<span>打开文件夹</span></button>`
            }
            <button class="sheet-action" data-sheet-act="rename">${I.edit(19)}<span>重命名</span></button>
            <button class="sheet-action" data-sheet-act="move">${I.move(19)}<span>移动</span></button>
            <button class="sheet-action danger" data-sheet-act="delete">${I.trash(19)}<span>删除</span></button>
            <button class="sheet-cancel" data-close-sheet="1">取消</button>
          </div>
        </div>`
      : '';

    return `<div class="mob-app">
      <div class="mob-header">
        <div class="mob-title-wrap">
          <div class="mob-brand-row">${I.logo(24)}<h1 class="mob-title">${esc(headerTitle)}</h1></div>
          <div class="mob-sub"><span class="dot-online"></span><span>${esc(headerSub)}</span></div>
        </div>
        <div class="mob-header-acts">
          ${isLoopback ? `<button class="mob-icon-btn" data-action="open-host-config" aria-label="主机配置" title="主机配置">${I.sliders(17)}</button>` : ''}
          ${themeSwitcherHtml(true)}
          <button class="mob-icon-btn" data-action="logout" aria-label="退出登录" title="退出登录">${I.logOut(17)}</button>
        </div>
      </div>

      <div class="mob-scroll">${scrollHtml}</div>

      <nav class="mob-tabbar" aria-label="手机导航">
        <button class="mob-tab ${isClip ? 'active' : ''}" data-tab="clipboard">${I.clip(18)}<span>剪贴板</span></button>
        <button class="mob-tab ${isTemp ? 'active' : ''}" data-tab="temp">${I.clock(18)}<span>中转</span></button>
        <button class="mob-tab ${isFiles ? 'active' : ''}" data-tab="files">${I.folder(18)}<span>文件</span></button>
      </nav>
      ${sheetHtml}
    </div>`;
  }

  /* ==========================================================================
     11. Modals, Lightbox & Upload Drawer
     ========================================================================== */
  function renderUploadDrawerHtml() {
    if (!state.uploadDrawerOpen || state.uploads.length === 0) return '';
    const activeCount = state.uploads.filter((u) => u.status === 'uploading' || u.status === 'queued').length;
    return `<div class="upload-drawer" role="region" aria-label="上传队列">
      <div class="ud-head">
        <div class="ud-title-wrap">
          <div class="ud-icon">${I.upload(16)}</div>
          <div>
            <div class="ud-title">${activeCount > 0 ? '正在上传' : '上传已完成'}</div>
            <div class="ud-sub">${activeCount > 0 ? `剩余 ${activeCount} 项 · 共 ${state.uploads.length} 项` : `全部 ${state.uploads.length} 项已完成`}</div>
          </div>
        </div>
        <div class="ud-head-acts">
          <button class="icon-btn" data-action="toggle-upload-collapse" title="${state.uploadCollapsed ? '展开' : '收起'}">
            ${state.uploadCollapsed ? I.chevUp(16) : I.chevDown(16)}
          </button>
          <button class="icon-btn" data-action="close-upload-drawer" title="关闭">${I.x(16)}</button>
        </div>
      </div>
      ${
        state.uploadCollapsed
          ? ''
          : `<div class="ud-list">
              ${state.uploads
                .map((u) => {
                  const iconItem = { kind: 'file', extGroup: u.extGroup, name: u.name };
                  let statusHtml = '';
                  let barHtml = '';
                  let actsHtml = '';
                  if (u.status === 'uploading') {
                    const details = [u.speedText, u.etaText].filter(Boolean).join(' · ');
                    statusHtml = `<div class="ud-status uploading">上传中 ${Math.round(u.progress)}%${details ? ` · ${esc(details)}` : ''}</div>`;
                    barHtml = `<div class="ud-bar"><span style="width:${u.progress}%"></span></div>`;
                    actsHtml = `<button class="icon-btn danger" data-cancel-up="${esc(u.id)}" title="取消上传">${I.x(15)}</button>`;
                  } else if (u.status === 'done') {
                    statusHtml = `<div class="ud-status done">${I.check(13)}<span>已完成</span></div>`;
                    actsHtml = `<div class="ud-done-mark">${I.check(14)}</div>`;
                  } else if (u.status === 'error') {
                    statusHtml = `<div class="ud-status error">${esc(u.error || '上传失败')}</div>`;
                    actsHtml = `<button class="icon-btn danger" data-cancel-up="${esc(u.id)}" title="移除">${I.x(15)}</button>`;
                  } else if (u.status === 'canceled') {
                    statusHtml = `<div class="ud-status">已取消</div>`;
                    actsHtml = `<button class="icon-btn" data-cancel-up="${esc(u.id)}" title="移除">${I.x(15)}</button>`;
                  } else {
                    statusHtml = `<div class="ud-status">等待中</div>`;
                    actsHtml = `<button class="icon-btn danger" data-cancel-up="${esc(u.id)}" title="取消">${I.x(15)}</button>`;
                  }
                  return `<div class="ud-item">
                    ${fileIconHtml(iconItem, 36)}
                    <div class="ud-main">
                      <div class="ud-row-top">
                        <span class="ud-fname" title="${esc(u.name)}">${esc(u.name)}</span>
                        <span class="ud-fsize">${esc(formatBytes(u.size))}</span>
                      </div>
                      ${statusHtml}
                      ${barHtml}
                    </div>
                    <div class="ud-item-acts">${actsHtml}</div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    </div>`;
  }

  function renderLightboxHtml() {
    const lb = state.lightbox;
    if (!lb || !lb.items.length) return '';
    const media = lb.items[lb.index];
    if (!media) return '';

    const mediaRaw = (m) => (m.isClip ? clipImageUrl(m.id, false) : m.isTemp ? tempRawUrl(m.id, false) : rawUrl(m.path, false));
    const mediaDl = (m) => (m.isClip ? clipImageUrl(m.id, true) : m.isTemp ? tempRawUrl(m.id, true) : rawUrl(m.path, true));
    const mediaPreview = (m) => (m.isClip ? clipImageUrl(m.id, false) : m.isTemp ? tempThumbUrl(m.id, 'preview') : thumbUrl(m.path, 'preview'));

    let stageBody = '';
    if (media.mediaKind === 'video') {
      stageBody = `<video class="lb-video" controls playsinline preload="metadata" src="${esc(mediaRaw(media))}"></video>`;
    } else if (lb.fallback) {
      stageBody = `<div class="lb-fallback">
        ${I.image(38)}
        <h4>当前浏览器暂不支持直接预览此格式</h4>
        <p>${media.isHeic ? '该文件为 HEIC 格式，可在主机配置中开启缩略图/预览（需安装 ffmpeg），或直接下载原图查看。' : '你可以直接下载原文件查看。'}</p>
        <a class="btn btn-primary" href="${esc(mediaDl(media))}" download="${esc(media.name)}">${I.download(16)}<span>下载原文件</span></a>
      </div>`;
    } else {
      const imgSrc = media.isHeic ? mediaPreview(media) : mediaRaw(media);
      const lpAttr = media.isClip ? ` data-clip-img-lp="${esc(media.id)}" draggable="false"` : '';
      const zoomVal = Math.max(1, Math.min(5, Number(lb.zoom || 1)));
      const transformStyle = zoomVal > 1.001 || lb.panX || lb.panY
        ? ` style="transform:translate3d(${Number(lb.panX || 0).toFixed(1)}px,${Number(lb.panY || 0).toFixed(1)}px,0) scale(${zoomVal.toFixed(4)})"`
        : '';
      stageBody = `<div class="lb-img-wrap" data-lb-wrap="1"${transformStyle}>
        <img class="lb-img" src="${esc(imgSrc)}" alt="${esc(media.name)}" data-lb-img="1"${lpAttr} />
        ${media.isClip ? `<div class="lb-ocr-layer${state.lbShowOcrBoxes ? ' show-boxes' : ''}" data-lb-ocr-layer="${esc(media.id)}" aria-label="图片可选文字层"></div>` : ''}
      </div>`;
    }

    const isImgStage = media.mediaKind !== 'video' && !lb.fallback;
    const zoomPct = Math.round(Math.max(1, Math.min(5, Number(lb.zoom || 1))) * 100);
    const ocrEntry = media.isClip ? state.ocrCache[media.id] : null;
    const hasOcrBlocks = Boolean(ocrEntry && Array.isArray(ocrEntry.blocks) && ocrEntry.blocks.length > 0);
    const ocrLoading = Boolean(media.isClip && state.ocrLoadingIds[media.id]);
    const showNav = lb.items.length > 1;
    const footText = media.isClip
      ? ocrLoading && !ocrEntry
        ? '正在提取图片文字，稍后即可直接选中复制…'
        : hasOcrBlocks
          ? `可直接拖选文字复制（已识别 ${ocrEntry.blocks.length} 处）${state.isMobile ? ' · 双击放大' : ' · 滚轮缩放'}`
          : `${state.isMobile ? '双击/双指缩放' : '滚轮缩放 · 双击放大'} · 按 Esc 关闭`
      : `${state.isMobile ? '双击/双指缩放' : '滚轮缩放 · 双击放大'} · 按 Esc 关闭${showNav ? ' · 左右键切换' : ''}`;

    const zoomGroupHtml = isImgStage
      ? `<div class="lb-zoom-group" aria-label="图片缩放">
          <button type="button" class="lb-zoom-btn" id="lbZoomOut" data-action="lb-zoom-out" title="缩小 (-)" aria-label="缩小" ${zoomPct <= 100 ? 'disabled' : ''}>−</button>
          <button type="button" class="lb-zoom-btn lb-zoom-val" id="lbZoomVal" data-action="lb-zoom-reset" title="重置为适应屏幕 (0)">${zoomPct}%</button>
          <button type="button" class="lb-zoom-btn" id="lbZoomIn" data-action="lb-zoom-in" title="放大 (+)" aria-label="放大" ${zoomPct >= 500 ? 'disabled' : ''}>+</button>
        </div>`
      : '';

    return `<div class="lightbox" role="dialog" aria-modal="true" data-lb-backdrop="1">
      <div class="lb-top">
        <div class="lb-info">
          <div class="lb-name" title="${esc(media.name)}">${esc(media.name)}</div>
          <div class="lb-meta">${esc(media.type)} · ${esc(formatBytes(media.size))} · ${esc(formatTime(media.mtimeMs || media.createdAt))} (${lb.index + 1}/${lb.items.length})</div>
        </div>
        <div class="lb-actions">
          ${media.isClip ? `<button class="lb-btn${state.lbShowOcrBoxes ? ' active' : ''}" id="lbOcrBoxBtn" data-action="toggle-lb-ocr-boxes" style="${hasOcrBlocks ? '' : 'display:none'}">${I.eye(15)}<span>框选</span></button>` : ''}
          ${media.isClip ? `<button class="lb-btn" data-ocr-clip="${esc(media.id)}">${I.scanText(15)}<span>识别文字</span></button>` : ''}
          <a class="lb-btn" href="${esc(mediaDl(media))}" download="${esc(media.name)}">${I.download(15)}<span>下载</span></a>
          <button class="lb-btn close" data-action="close-lightbox" aria-label="关闭">${I.x(18)}</button>
        </div>
      </div>

      <div class="lb-stage${zoomPct > 100 ? ' is-zoomed' : ''}">
        ${showNav ? `<button class="lb-nav prev" data-action="lb-prev" aria-label="上一项">${I.chevLeft(24)}</button>` : ''}
        ${stageBody}
        ${showNav ? `<button class="lb-nav next" data-action="lb-next" aria-label="下一项">${I.chevRight(24)}</button>` : ''}
      </div>

      <div class="lb-foot">
        ${zoomGroupHtml}
        <span id="lbFootText">${esc(footText)}</span>
      </div>
    </div>`;
  }

  function renderModalHtml() {
    const m = state.modal;
    if (!m) return '';

    if (m.type === 'new-folder') {
      const curName = state.breadcrumbs[state.breadcrumbs.length - 1]?.name || '我的文件';
      return `<div class="overlay-dim" data-close-modal="1">
        <form class="modal" id="newFolderForm" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico folder">${I.folderPlus(22)}</div>
          <h3 class="modal-title">新建文件夹</h3>
          <div class="modal-body">
            <div>
              <label class="field-label" for="newFolderInput">文件夹名称</label>
              <input id="newFolderInput" class="field-input" type="text" value="新建文件夹" maxlength="200" />
            </div>
            <div class="modal-path">${I.folder(14)}<span>位置：<strong>${esc(curName)}</strong></span></div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="submit" class="btn btn-primary" ${state.submitting ? 'disabled' : ''}>创建</button>
          </div>
        </form>
      </div>`;
    }

    if (m.type === 'rename') {
      const item = m.item;
      return `<div class="overlay-dim" data-close-modal="1">
        <form class="modal" id="renameForm" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico">${I.edit(20)}</div>
          <h3 class="modal-title">重命名</h3>
          <div class="modal-body">
            <div class="modal-target">
              ${fileIconHtml(item, 36)}
              <div>
                <div class="modal-target-name">${esc(item.name)}</div>
                <div class="modal-target-meta">${esc(item.type)}</div>
              </div>
            </div>
            <div>
              <label class="field-label" for="renameInput">新名称</label>
              <input id="renameInput" class="field-input" type="text" value="${esc(item.name)}" maxlength="200" />
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="submit" class="btn btn-primary" ${state.submitting ? 'disabled' : ''}>保存</button>
          </div>
        </form>
      </div>`;
    }

    if (m.type === 'move') {
      const item = m.item;
      const folders = m.folders || [];
      return `<div class="overlay-dim" data-close-modal="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico folder">${I.move(20)}</div>
          <h3 class="modal-title">移动到…</h3>
          <p class="modal-desc">为「${esc(item.name)}」选择目标文件夹</p>
          <div class="modal-body">
            <div class="move-opts">
              ${folders
                .map((f) => {
                  const isSelfOrChild =
                    item.kind === 'folder' &&
                    (f.path === item.path || f.path.startsWith(`${item.path}/`));
                  const selected = m.destDir === f.path;
                  const padLeft = 12 + Math.min(f.depth, 6) * 18;
                  return `<button type="button" class="move-opt ${selected ? 'selected' : ''}" style="padding-left:${padLeft}px" data-pick-dest="${esc(f.path)}" ${isSelfOrChild ? 'disabled' : ''}>
                    ${I.folderFill(17)}
                    <span>${esc(f.name)}</span>
                    ${selected ? `<span style="margin-left:auto">${I.check(15)}</span>` : ''}
                  </button>`;
                })
                .join('')}
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="button" class="btn btn-primary" data-action="confirm-move" ${state.submitting ? 'disabled' : ''}>移动</button>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'delete') {
      const item = m.item;
      const isFolder = item.kind === 'folder';
      return `<div class="overlay-dim" data-close-modal="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico danger">${I.trash(20)}</div>
          <h3 class="modal-title">${isFolder ? '删除文件夹？' : '删除文件？'}</h3>
          <div class="modal-body">
            <div class="modal-target">
              ${fileIconHtml(item, 36)}
              <div>
                <div class="modal-target-name">${esc(item.name)}</div>
                <div class="modal-target-meta">${esc(item.type)} · ${isFolder ? `${item.childCount} 项` : formatBytes(item.size)}</div>
              </div>
            </div>
            <div class="modal-warn-box">
              ${I.alert(18)}
              <span>${
                isFolder
                  ? '删除后该文件夹及其内部的全部子文件夹和文件都将从存储主机永久移除，且无法恢复。'
                  : '删除后文件将从存储主机永久移除，且无法恢复。'
              }</span>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="button" class="btn btn-danger" data-action="confirm-delete" ${state.submitting ? 'disabled' : ''}>删除</button>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'save-temp') {
      const item = m.item;
      const folders = m.folders || [];
      return `<div class="overlay-dim" data-close-modal="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico folder">${I.bookmarkPlus(20)}</div>
          <h3 class="modal-title">转存到我的文件</h3>
          <p class="modal-desc">将「${esc(item.name)}」复制保存至永久文件夹（今天的中转副本会继续保留）。</p>
          <div class="modal-body">
            <div class="move-opts">
              ${folders
                .map((f) => {
                  const selected = m.destDir === f.path;
                  const padLeft = 12 + Math.min(f.depth, 6) * 18;
                  return `<button type="button" class="move-opt ${selected ? 'selected' : ''}" style="padding-left:${padLeft}px" data-pick-dest="${esc(f.path)}">
                    ${I.folderFill(17)}
                    <span>${esc(f.name)}</span>
                    ${selected ? `<span style="margin-left:auto">${I.check(15)}</span>` : ''}
                  </button>`;
                })
                .join('')}
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="button" class="btn btn-primary" data-action="confirm-save-temp" ${state.submitting ? 'disabled' : ''}>转存</button>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'clear-temp') {
      return `<div class="overlay-dim" data-close-modal="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico danger">${I.trash(20)}</div>
          <h3 class="modal-title">清空今天的临时中转？</h3>
          <p class="modal-desc">清空后所有设备上的临时中转文件都将立即删除，且无法恢复。需要保留的文件请先点「转存」。</p>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="button" class="btn btn-danger" data-action="confirm-clear-temp" ${state.submitting ? 'disabled' : ''}>清空</button>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'auto-clip') {
      return `<div class="overlay-dim" data-close-auto-clip="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-action="dismiss-auto-clip" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico">${I.clip(20)}</div>
          <h3 class="modal-title">检测到剪贴板内容</h3>
          <p class="modal-desc">是否将当前设备剪贴板中的文字填入共享剪贴板？</p>
          <div class="modal-body">
            <div class="auto-clip-preview">${esc(m.text)}</div>
            ${m.truncated ? `<div class="field-hint">内容超过 ${MAX_CLIP_CHARS} 字，填入时将自动截取前 ${MAX_CLIP_CHARS} 字。</div>` : ''}
          </div>
          <div class="modal-foot-split">
            <button type="button" class="btn btn-secondary" data-action="dismiss-auto-clip">忽略</button>
            <div class="modal-foot-group">
              <button type="button" class="btn btn-soft" data-action="fill-auto-clip">填入输入框</button>
              <button type="button" class="btn btn-primary" data-action="send-auto-clip" ${state.submitting ? 'disabled' : ''}>直接发送</button>
            </div>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'clear-clip') {
      return `<div class="overlay-dim" data-close-modal="1">
        <div class="modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico danger">${I.trash(20)}</div>
          <h3 class="modal-title">清空全部剪贴板内容？</h3>
          <p class="modal-desc">清空后所有设备上的临时中转文字都将一并移除，且无法恢复。</p>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="button" class="btn btn-danger" data-action="confirm-clear-clip" ${state.submitting ? 'disabled' : ''}>清空</button>
          </div>
        </div>
      </div>`;
    }

    if (m.type === 'host-config') {
      const cfg = m.data;
      const tsUrls = (cfg.tailscaleIps || []).map((ip) => `http://${ip}:${cfg.port}`);
      return `<div class="overlay-dim" data-close-modal="1">
        <form class="modal modal-wide" id="hostConfigForm" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico">${I.sliders(20)}</div>
          <h3 class="modal-title">主机配置（仅本机可见）</h3>
          <p class="modal-desc">管理存储目录、访问口令、监听范围与剪贴板保留策略。</p>

          <div class="modal-body">
            <div class="cfg-status-strip">
              <span class="cfg-tag ${cfg.ffmpegAvailable ? 'ok' : ''}">
                ${cfg.ffmpegAvailable ? I.check(13) : I.info(13)}
                <span>${cfg.ffmpegAvailable ? '已检测到 ffmpeg（支持缩略图与 HEIC 预览）' : '未检测到 ffmpeg（缩略图自动回退为图标）'}</span>
              </span>
              ${
                tsUrls.length > 0
                  ? tsUrls.map((u) => `<span class="cfg-tag mono">${esc(u)}</span>`).join('')
                  : `<span class="cfg-tag">未检测到 Tailscale 地址</span>`
              }
            </div>

            <div>
              <label class="field-label" for="cfgStorageRoot">存储根目录</label>
              <div class="cfg-row-inline">
                <input id="cfgStorageRoot" class="field-input mono" type="text" value="${esc(cfg.storageRoot)}" />
                <button type="button" class="btn btn-secondary" data-action="open-storage-folder">${I.folderOpen(16)}<span>打开存储目录</span></button>
              </div>
              <div class="field-hint">切换目录后，界面将立即读取新目录中的文件（不会自动搬运旧目录文件）。</div>
            </div>

            <div class="cfg-divider"></div>

            <div class="cfg-grid-2">
              <div>
                <label class="field-label" for="cfgNewPw">修改访问口令（留空不改）</label>
                <input id="cfgNewPw" class="field-input" type="password" placeholder="新口令（至少 4 位）" autocomplete="new-password" />
              </div>
              <div>
                <label class="field-label" for="cfgNewPw2">确认新口令</label>
                <input id="cfgNewPw2" class="field-input" type="password" placeholder="再次输入新口令" autocomplete="new-password" />
              </div>
            </div>

            <div class="cfg-grid-2">
              <div>
                <label class="field-label" for="cfgBindMode">网络监听模式</label>
                <select id="cfgBindMode" class="field-input">
                  <option value="tailscale-local" ${cfg.bindMode === 'tailscale-local' ? 'selected' : ''}>仅本机与 Tailscale（推荐）</option>
                  <option value="all" ${cfg.bindMode === 'all' ? 'selected' : ''}>所有网络接口（0.0.0.0）</option>
                </select>
              </div>
              <div>
                <label class="field-label" for="cfgPort">监听端口</label>
                <input id="cfgPort" class="field-input tnum" type="number" min="1" max="65535" value="${esc(cfg.port)}" />
              </div>
            </div>
            <div class="modal-info-box">
              ${I.info(16)}
              <span>修改「网络监听模式」或「监听端口」保存后，需重启 FileNet 服务才会生效。</span>
            </div>

            <div class="cfg-grid-2">
              <div>
                <label class="field-label" for="cfgClipTtl">剪贴板保留时长（小时）</label>
                <input id="cfgClipTtl" class="field-input tnum" type="number" min="1" max="720" value="${esc(cfg.clipboardTtlHours)}" />
              </div>
              <div>
                <label class="field-label" for="cfgClipMax">剪贴板最多保留条数</label>
                <input id="cfgClipMax" class="field-input tnum" type="number" min="1" max="500" value="${esc(cfg.clipboardMaxItems)}" />
              </div>
            </div>

            <label class="check-row">
              <input type="checkbox" id="cfgAutoReadClip" ${cfg.autoReadClipboard !== false ? 'checked' : ''} />
              <span>进入网页自动读取设备剪贴板并弹窗询问（全部设备同步生效）</span>
            </label>

            <label class="check-row">
              <input type="checkbox" id="cfgThumbs" ${cfg.thumbnailsEnabled ? 'checked' : ''} />
              <span>启用图片/视频缩略图与 HEIC 预览缓存（需本机安装 ffmpeg）</span>
            </label>

            <div class="cfg-divider"></div>

            <div>
              <label class="field-label" for="cfgOcrUrl">Umi-OCR 接口地址（剪贴板图片文字识别）</label>
              <div class="cfg-row-inline">
                <input id="cfgOcrUrl" class="field-input mono" type="text" value="${esc(cfg.ocrApiUrl || 'http://127.0.0.1:1224/api/ocr')}" placeholder="http://127.0.0.1:1224/api/ocr" />
                <button type="button" id="cfgOcrTestBtn" class="btn btn-secondary" data-action="test-ocr-url" ${m.ocrTesting ? 'disabled' : ''}>${m.ocrTesting ? '检测中…' : '测试连接'}</button>
              </div>
              <div class="field-hint">在存储主机启动 Umi-OCR 后，于「全局设置 → 服务」开启 HTTP 服务（默认端口 1224）。</div>
              <div id="ocrTestMsg" class="ocr-test-msg ${m.ocrTestMsg ? (m.ocrTestOk ? 'ok' : 'err') : ''}" style="${m.ocrTestMsg ? '' : 'display:none'}">${esc(m.ocrTestMsg || '')}</div>
            </div>

            <div>
              <label class="field-label" for="cfgOcrExePath">Umi-OCR 程序路径（留空则自动查找）</label>
              <input id="cfgOcrExePath" class="field-input mono" type="text" value="${esc(cfg.ocrExePath || '')}" placeholder="例如 D:\\Tools\\Umi-OCR\\Umi-OCR.exe" />
              <div class="field-hint">使用 start-filenet.bat / start-filenet.ps1 启动时，若 Umi-OCR 未运行，会自动按「此路径 → tools\\Umi-OCR\\ → PATH」顺序查找并拉起。</div>
            </div>

            ${m.error ? `<div class="form-error">${esc(m.error)}</div>` : ''}
          </div>

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" data-close-modal="1">取消</button>
            <button type="submit" class="btn btn-primary" ${state.submitting ? 'disabled' : ''}>${state.submitting ? '正在保存…' : '保存配置'}</button>
          </div>
        </form>
      </div>`;
    }

    if (m.type === 'ocr') {
      const aboveCls = state.lightbox ? ' is-above-lb' : '';
      let bodyHtml = '';
      if (m.loading) {
        bodyHtml = `<div class="ocr-loading"><div class="boot-spinner" aria-hidden="true"></div><span>正在通过 ${esc(m.engine || 'Umi-OCR')} 识别图片文字…</span></div>`;
      } else if (m.error) {
        bodyHtml = `<div class="ocr-error-box">${esc(m.error)}</div>`;
      } else if (!m.text) {
        bodyHtml = `<div class="ocr-empty">未在图片中识别到文字</div>`;
      } else {
        bodyHtml = `<textarea id="ocrResultText" class="ocr-textarea" aria-label="识别结果">${esc(m.text)}</textarea>`;
      }

      return `<div class="overlay-dim${aboveCls}" data-close-modal="1">
        <div class="modal ocr-modal" role="dialog" aria-modal="true">
          <button type="button" class="icon-btn modal-close" data-close-modal="1" aria-label="关闭">${I.x(17)}</button>
          <div class="modal-ico">${I.scanText(21)}</div>
          <h3 class="modal-title">图片文字识别</h3>
          <div class="modal-body">
            <div class="ocr-meta-bar">
              <span class="ocr-badge">${esc(m.engine || 'Umi-OCR')}</span>
              ${!m.loading && !m.error && m.cached ? `<span class="ocr-badge muted">已缓存</span>` : ''}
              ${!m.loading && !m.error && m.text ? `<span class="ocr-badge muted tnum">${m.lines || m.text.split(/\r?\n/).length} 行 · ${m.text.length} 字</span>` : ''}
            </div>
            ${bodyHtml}
          </div>
          <div class="modal-foot ocr-modal-foot">
            <div class="ocr-foot-left">
              <button type="button" class="btn btn-secondary" data-action="ocr-rerun" ${m.loading ? 'disabled' : ''}>${I.refresh(15)}<span>${m.error ? '重试' : '重新识别'}</span></button>
              ${!m.loading && !m.error && m.text ? `<button type="button" class="btn btn-secondary" data-action="ocr-send-clip">${I.send(15)}<span>发到剪贴板</span></button>` : ''}
            </div>
            <div class="ocr-foot-right">
              ${!m.loading && !m.error && m.text ? `<button type="button" class="btn btn-primary" data-action="ocr-copy">${I.copy(15)}<span>复制文字</span></button>` : ''}
              <button type="button" class="btn ${!m.loading && !m.error && m.text ? 'btn-secondary' : 'btn-primary'}" data-close-modal="1">关闭</button>
            </div>
          </div>
        </div>
      </div>`;
    }

    return '';
  }

  function renderClipImageMenuHtml() {
    const cm = state.clipMenu;
    if (!cm || !cm.item) return '';
    const item = cm.item;
    const aboveCls = state.lightbox ? ' is-above-lb' : '';

    if (state.isMobile) {
      return `<div class="mob-sheet-backdrop${aboveCls}" data-close-clip-menu="1">
        <div class="mob-sheet" role="menu" aria-label="图片操作">
          <div class="sheet-grab"></div>
          <div class="sheet-head">
            <div class="sheet-head-name">${esc(item.name || '剪贴板图片')}</div>
            <div class="sheet-head-meta">${esc(formatBytes(item.size || 0))}${item.device ? ` · ${esc(item.device)}` : ''}</div>
          </div>
          <button type="button" class="sheet-action" data-clip-menu-act="ocr">${I.scanText(19)}<span>识别文字</span></button>
          <button type="button" class="sheet-action" data-clip-menu-act="preview">${I.eye(19)}<span>查看大图</span></button>
          <button type="button" class="sheet-action" data-clip-menu-act="download">${I.download(19)}<span>下载</span></button>
          <button type="button" class="sheet-cancel" data-close-clip-menu="1">取消</button>
        </div>
      </div>`;
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const menuW = 184;
    const menuH = 140;
    const left = Math.max(12, Math.min(vw - menuW - 12, cm.x));
    const top = Math.max(12, Math.min(vh - menuH - 12, cm.y));
    return `<div class="clip-ctx-backdrop" data-close-clip-menu="1">
      <div class="clip-ctx-menu" role="menu" aria-label="图片操作" style="left:${left}px;top:${top}px">
        <button type="button" class="clip-ctx-item" data-clip-menu-act="ocr">${I.scanText(16)}<span>识别文字</span></button>
        <button type="button" class="clip-ctx-item" data-clip-menu-act="preview">${I.eye(16)}<span>查看大图</span></button>
        <button type="button" class="clip-ctx-item" data-clip-menu-act="download">${I.download(16)}<span>下载</span></button>
      </div>
    </div>`;
  }

  /* ==========================================================================
     12. Master Render
     ========================================================================== */
  function render() {
    applyTheme();
    const root = document.getElementById('app');
    if (!root) return;

    if (state.booting || !state.status) {
      root.innerHTML = `<div class="boot-screen"><div class="boot-spinner" aria-hidden="true"></div><span>正在连接 FileNet…</span></div>`;
      return;
    }

    if (!state.status.configured) {
      root.innerHTML = renderSetupView();
      return;
    }

    if (!state.status.authenticated) {
      root.innerHTML = renderLoginView();
      return;
    }

    const curTitle = state.tab === 'clipboard'
      ? '共享剪贴板'
      : state.tab === 'temp'
        ? '临时中转'
        : (state.breadcrumbs[state.breadcrumbs.length - 1]?.name || '我的文件');
    const dragOverlayHtml = state.dragging
      ? `<div class="drag-overlay">
          <div class="drag-card">
            <div class="drag-icon">${I.upload(32)}</div>
            <h3>松开即可上传到「${esc(curTitle)}」</h3>
            <p>${state.tab === 'clipboard' ? '支持拖入 PNG / JPG / GIF / WebP / BMP 图片，发送后全端同步' : state.tab === 'temp' ? '文件仅保留当天，次日 00:00 自动清理' : '文件将通过私有网络直接流式写入你的存储主机'}</p>
          </div>
        </div>`
      : '';

    const mainHtml = state.isMobile
      ? renderMobileView()
      : `<div class="desk-app">
          ${renderDesktopRail()}
          ${state.tab === 'clipboard' ? renderDesktopClipboard() : state.tab === 'temp' ? renderDesktopTempFiles() : renderDesktopFiles()}
        </div>`;

    root.innerHTML = `
      ${mainHtml}
      ${dragOverlayHtml}
      <div id="uploadDrawerHost">${renderUploadDrawerHtml()}</div>
      ${renderLightboxHtml()}
      ${renderClipImageMenuHtml()}
      ${renderModalHtml()}
    `;

    // Bind thumbnail graceful fallback (hide img on 204/error without console errors)
    root.querySelectorAll('img[data-hide-on-error="1"]').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
      });
    });

    // Bind lightbox image error -> graceful fallback card & OCR overlay layout on load
    const lbImg = root.querySelector('img[data-lb-img="1"]');
    if (lbImg) {
      lbImg.addEventListener('error', () => {
        if (state.lightbox && !state.lightbox.fallback) {
          state.lightbox.fallback = true;
          render();
        }
      });
      lbImg.addEventListener('load', () => {
        layoutLightboxOcrOverlay();
      });
      if (lbImg.complete && lbImg.naturalWidth > 0) {
        layoutLightboxOcrOverlay();
      }
    }

    // Focus helpers for modals
    if (state.modal?.type === 'new-folder') {
      const inp = document.getElementById('newFolderInput');
      if (inp) { inp.focus(); inp.select(); }
    } else if (state.modal?.type === 'rename') {
      const inp = document.getElementById('renameInput');
      if (inp) {
        inp.focus();
        const dotIdx = inp.value.lastIndexOf('.');
        if (state.modal.item.kind === 'file' && dotIdx > 0) {
          inp.setSelectionRange(0, dotIdx);
        } else {
          inp.select();
        }
      }
    } else if (state.editingDevice) {
      const inp = document.getElementById('deviceNameInput');
      if (inp) { inp.focus(); inp.select(); }
    }
  }

  /* ==========================================================================
     13. Actions & Event Delegation
     ========================================================================== */
  function openMediaLightbox(clickedItem) {
    const mediaItems = state.items.filter((x) => x.kind === 'file' && x.isMedia);
    const idx = mediaItems.findIndex((x) => x.path === clickedItem.path);
    if (idx < 0) return;
    state.lightbox = { items: mediaItems, index: idx, fallback: false };
    render();
  }

  function stepLightbox(delta) {
    if (!state.lightbox || state.lightbox.items.length <= 1) return;
    const len = state.lightbox.items.length;
    state.lightbox.index = (state.lightbox.index + delta + len) % len;
    state.lightbox.fallback = false;
    state.lightbox.zoom = 1;
    state.lightbox.panX = 0;
    state.lightbox.panY = 0;
    render();
    const cur = state.lightbox.items[state.lightbox.index];
    if (cur?.isClip) ensureLightboxOcr(cur.id);
  }

  async function openMoveModal(item) {
    try {
      const data = await apiFetch('/api/folders/tree');
      state.modal = {
        type: 'move',
        item,
        folders: data.folders || [{ name: '我的文件', path: '', depth: 0 }],
        destDir: state.currentDir,
      };
      render();
    } catch (err) {
      showToast(err.message, 'info');
    }
  }

  async function openHostConfigModal() {
    try {
      const data = await apiFetch('/api/admin/config');
      state.modal = { type: 'host-config', data, error: '' };
      render();
    } catch (err) {
      showToast(err.message, 'info');
    }
  }

  function openTempLightbox(clickedItem) {
    const mediaItems = state.tempFiles
      .filter((x) => x.isMedia)
      .map((x) => ({ ...x, isTemp: true }));
    const idx = mediaItems.findIndex((x) => x.id === clickedItem.id);
    if (idx < 0) return;
    state.lightbox = { items: mediaItems, index: idx, fallback: false };
    render();
  }

  async function openSaveTempModal(item) {
    try {
      const data = await apiFetch('/api/folders/tree');
      state.modal = {
        type: 'save-temp',
        item,
        folders: data.folders || [{ name: '我的文件', path: '', depth: 0 }],
        destDir: '',
      };
      render();
    } catch (err) {
      showToast(err.message, 'info');
    }
  }

  function triggerTempDownload(item) {
    const a = document.createElement('a');
    a.href = tempRawUrl(item.id, true);
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`开始下载「${item.name}」`);
  }

  function triggerDownload(item) {
    const a = document.createElement('a');
    a.href = rawUrl(item.path, true);
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`开始下载「${item.name}」`);
  }

  async function sendClipboard() {
    if (state.clipPendingImage) {
      const { file } = state.clipPendingImage;
      const caption = state.clipDraft;
      state.submitting = true;
      render();
      try {
        const data = await uploadClipboardImageDirect(file, caption);
        clearPendingClipImage();
        state.clipDraft = '';
        if (Array.isArray(data.items)) state.clips = data.items;
        state.submitting = false;
        render();
        showToast('图片已发送到所有设备');
      } catch (err) {
        state.submitting = false;
        render();
        showToast(err.message, 'info');
      }
      return;
    }
    const text = state.clipDraft;
    if (!text.trim()) {
      showToast('请输入文字或粘贴/选择图片', 'info');
      return;
    }
    if (text.length > MAX_CLIP_CHARS) {
      showToast(`单条内容最多 ${MAX_CLIP_CHARS} 个字符`, 'info');
      return;
    }
    try {
      const data = await apiFetch('/api/clipboard', {
        method: 'POST',
        json: { text, device: state.deviceName },
      });
      state.clipDraft = '';
      if (Array.isArray(data.items)) state.clips = data.items;
      render();
      showToast('已发送到所有设备');
    } catch (err) {
      showToast(err.message, 'info');
    }
  }

  function saveDeviceName() {
    const inp = document.getElementById('deviceNameInput');
    const val = (inp?.value || '').trim().slice(0, 40);
    if (val) {
      state.deviceName = val;
      safeSet('filenet-device-name', val);
    }
    state.editingDevice = false;
    render();
  }

  document.addEventListener('click', async (e) => {
    const themeBtn = e.target.closest('[data-theme-set]');
    if (themeBtn) {
      setThemePref(themeBtn.dataset.themeSet);
      return;
    }

    if (e.target.dataset.closeAutoClip === '1') {
      if (state.modal?.type === 'auto-clip') {
        try { sessionStorage.setItem('filenet-last-clip-prompt', state.modal.text); } catch {}
        state.modal = null;
        render();
      }
      return;
    }

    if (e.target.dataset.closeModal === '1' || e.target.closest('[data-close-modal="1"]')) {
      if (e.target.dataset.closeModal === '1' || e.target.closest('button[data-close-modal="1"]')) {
        state.modal = null;
        render();
        return;
      }
    }

    if (e.target.dataset.closeSheet === '1' || e.target.closest('button[data-close-sheet="1"]')) {
      state.mobileSheetItem = null;
      render();
      return;
    }

    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      state.tab = tabBtn.dataset.tab;
      state.mobileSheetItem = null;
      render();
      if (state.tab === 'clipboard') loadClipboard();
      else if (state.tab === 'temp') loadTempFiles();
      else loadFiles(state.currentDir);
      return;
    }

    const tempAct = e.target.closest('[data-temp-act]');
    if (tempAct) {
      e.stopPropagation();
      const tf = state.tempFiles[Number(tempAct.dataset.idx)];
      if (!tf) return;
      const act = tempAct.dataset.tempAct;
      if (act === 'preview') openTempLightbox(tf);
      else if (act === 'download') triggerTempDownload(tf);
      else if (act === 'save') await openSaveTempModal(tf);
      else if (act === 'delete') {
        try {
          const data = await apiFetch(`/api/temp-files/${encodeURIComponent(tf.id)}`, { method: 'DELETE' });
          state.tempFiles = data.items || [];
          render();
          showToast(`已删除「${tf.name}」`);
        } catch (err) {
          showToast(err.message, 'info');
        }
      }
      return;
    }

    const tempRow = e.target.closest('[data-temp-idx], [data-temp-open]');
    if (tempRow && !e.target.closest('button')) {
      const idx = Number(tempRow.dataset.tempIdx ?? tempRow.dataset.tempOpen);
      const tf = state.tempFiles[idx];
      if (!tf) return;
      if (tf.isMedia) openTempLightbox(tf);
      else triggerTempDownload(tf);
      return;
    }

    const dirBtn = e.target.closest('[data-open-dir]');
    if (dirBtn) {
      await loadFiles(dirBtn.dataset.openDir);
      return;
    }

    if (e.target.dataset.closeClipMenu === '1' || e.target.closest('button[data-close-clip-menu="1"]')) {
      state.clipMenu = null;
      render();
      return;
    }

    const clipMenuActBtn = e.target.closest('[data-clip-menu-act]');
    if (clipMenuActBtn && state.clipMenu?.item) {
      const act = clipMenuActBtn.dataset.clipMenuAct;
      const targetItem = state.clipMenu.item;
      state.clipMenu = null;
      if (act === 'ocr') {
        await runClipOcr(targetItem, false);
      } else if (act === 'preview') {
        if (!state.lightbox || state.lightbox.items[state.lightbox.index]?.id !== targetItem.id) {
          openClipImageLightbox(targetItem.id);
        } else {
          render();
        }
      } else if (act === 'download') {
        render();
        triggerClipImageDownload(targetItem);
      }
      return;
    }

    const ocrClipBtn = e.target.closest('[data-ocr-clip]');
    if (ocrClipBtn) {
      const c = state.clips.find((x) => x.id === ocrClipBtn.dataset.ocrClip && x.kind === 'image');
      if (c) await runClipOcr(c, false);
      return;
    }

    const clipPrev = e.target.closest('[data-clip-preview]');
    if (clipPrev) {
      if (Date.now() < suppressClipClickUntil) {
        e.preventDefault();
        return;
      }
      openClipImageLightbox(clipPrev.dataset.clipPreview);
      return;
    }

    const copyBtn = e.target.closest('[data-copy-clip]');
    if (copyBtn) {
      const c = state.clips.find((x) => x.id === copyBtn.dataset.copyClip);
      if (c) {
        if (c.kind === 'image') copyClipImage(c);
        else copyClipText(c.text, c.id);
      }
      return;
    }

    const delClipBtn = e.target.closest('[data-del-clip]');
    if (delClipBtn) {
      const id = delClipBtn.dataset.delClip;
      try {
        const data = await apiFetch(`/api/clipboard/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (Array.isArray(data.items)) state.clips = data.items;
        delete state.ocrCache[id];
        render();
        showToast('已删除该条记录');
      } catch (err) {
        showToast(err.message, 'info');
      }
      return;
    }

    const cancelUpBtn = e.target.closest('[data-cancel-up]');
    if (cancelUpBtn) {
      cancelUploadTask(cancelUpBtn.dataset.cancelUp);
      return;
    }

    const destBtn = e.target.closest('[data-pick-dest]');
    if (destBtn && (state.modal?.type === 'move' || state.modal?.type === 'save-temp')) {
      state.modal.destDir = destBtn.dataset.pickDest;
      render();
      return;
    }

    const mobMore = e.target.closest('[data-mob-more]');
    if (mobMore) {
      e.stopPropagation();
      const idx = Number(mobMore.dataset.mobMore);
      state.mobileSheetItem = state.items[idx] || null;
      render();
      return;
    }

    const sheetAct = e.target.closest('[data-sheet-act]');
    if (sheetAct && state.mobileSheetItem) {
      const item = state.mobileSheetItem;
      state.mobileSheetItem = null;
      const act = sheetAct.dataset.sheetAct;
      if (act === 'open') {
        await loadFiles(item.path);
      } else if (act === 'download') {
        render();
        triggerDownload(item);
      } else if (act === 'rename') {
        state.modal = { type: 'rename', item };
        render();
      } else if (act === 'move') {
        await openMoveModal(item);
      } else if (act === 'delete') {
        state.modal = { type: 'delete', item };
        render();
      }
      return;
    }

    const itemAct = e.target.closest('[data-item-act]');
    if (itemAct) {
      e.stopPropagation();
      const item = state.items[Number(itemAct.dataset.idx)];
      if (!item) return;
      const act = itemAct.dataset.itemAct;
      if (act === 'download') triggerDownload(item);
      else if (act === 'rename') { state.modal = { type: 'rename', item }; render(); }
      else if (act === 'move') await openMoveModal(item);
      else if (act === 'delete') { state.modal = { type: 'delete', item }; render(); }
      return;
    }

    const row = e.target.closest('[data-row-idx]');
    if (row && !e.target.closest('button')) {
      const item = state.items[Number(row.dataset.rowIdx)];
      if (!item) return;
      if (item.kind === 'folder') {
        await loadFiles(item.path);
      } else if (item.isMedia) {
        openMediaLightbox(item);
      } else {
        triggerDownload(item);
      }
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const action = actEl.dataset.action;

    switch (action) {
      case 'cycle-theme':
        cycleThemePref();
        break;
      case 'toggle-pw': {
        const pwEl = document.getElementById('pwInput');
        if (pwEl) state.pwDraft = pwEl.value;
        const sp1 = document.getElementById('setupPwInput');
        if (sp1) state.setupPw1 = sp1.value;
        const sp2 = document.getElementById('setupPw2Input');
        if (sp2) state.setupPw2 = sp2.value;
        state.pwVisible = !state.pwVisible;
        render();
        break;
      }
      case 'retry-status':
        await refreshStatus();
        render();
        break;
      case 'pick-files':
        document.getElementById('desktopFileInput')?.click();
        break;
      case 'pick-clip-img':
        document.getElementById('clipImageInput')?.click();
        break;
      case 'remove-clip-img':
        clearPendingClipImage();
        render();
        break;
      case 'pick-album':
        document.getElementById('mobileAlbumInput')?.click();
        break;
      case 'open-new-folder':
        state.modal = { type: 'new-folder' };
        render();
        break;
      case 'open-clear-clip':
        state.modal = { type: 'clear-clip' };
        render();
        break;
      case 'open-clear-temp':
        state.modal = { type: 'clear-temp' };
        render();
        break;
      case 'confirm-save-temp':
        if (state.modal?.type === 'save-temp') {
          const tf = state.modal.item;
          const destDir = state.modal.destDir || '';
          state.submitting = true;
          render();
          try {
            const res = await apiFetch(`/api/temp-files/${encodeURIComponent(tf.id)}/save`, {
              method: 'POST',
              json: { destDir },
            });
            state.modal = null;
            state.submitting = false;
            showToast(`已转存为「${res.name}」`);
            await loadFiles(state.currentDir);
          } catch (err) {
            state.submitting = false;
            render();
            showToast(err.message, 'info');
          }
        }
        break;
      case 'confirm-clear-temp':
        state.submitting = true;
        render();
        try {
          const data = await apiFetch('/api/temp-files/clear', { method: 'POST' });
          state.tempFiles = data.items || [];
          state.modal = null;
          state.submitting = false;
          render();
          showToast('已清空今天的临时中转文件');
        } catch (err) {
          state.submitting = false;
          render();
          showToast(err.message, 'info');
        }
        break;
      case 'dismiss-auto-clip':
        if (state.modal?.type === 'auto-clip') {
          try { sessionStorage.setItem('filenet-last-clip-prompt', state.modal.text); } catch {}
          state.modal = null;
          render();
        }
        break;
      case 'fill-auto-clip':
        if (state.modal?.type === 'auto-clip') {
          const text = state.modal.text;
          try { sessionStorage.setItem('filenet-last-clip-prompt', text); } catch {}
          state.clipDraft = text;
          state.tab = 'clipboard';
          state.modal = null;
          render();
          const ta = document.getElementById('clipTextarea');
          if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
          showToast('已填入输入框');
        }
        break;
      case 'send-auto-clip':
        if (state.modal?.type === 'auto-clip') {
          const text = state.modal.text;
          try { sessionStorage.setItem('filenet-last-clip-prompt', text); } catch {}
          state.submitting = true;
          render();
          try {
            const data = await apiFetch('/api/clipboard', {
              method: 'POST',
              json: { text, device: state.deviceName },
            });
            if (Array.isArray(data.items)) state.clips = data.items;
            state.modal = null;
            state.submitting = false;
            state.tab = 'clipboard';
            render();
            showToast('已发送到所有设备');
          } catch (err) {
            state.submitting = false;
            render();
            showToast(err.message, 'info');
          }
        }
        break;
      case 'open-host-config':
        await openHostConfigModal();
        break;
      case 'test-ocr-url':
        if (state.modal?.type === 'host-config') {
          const ocrUrlVal = (document.getElementById('cfgOcrUrl')?.value || '').trim();
          const btnEl = document.getElementById('cfgOcrTestBtn');
          const msgEl = document.getElementById('ocrTestMsg');
          state.modal.data.ocrApiUrl = ocrUrlVal;
          state.modal.ocrTesting = true;
          state.modal.ocrTestMsg = '';
          if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = '检测中…';
          }
          if (msgEl) {
            msgEl.textContent = '';
            msgEl.className = 'ocr-test-msg';
            msgEl.style.display = 'none';
          }
          try {
            const res = await apiFetch('/api/admin/ocr-test', {
              method: 'POST',
              json: { ocrApiUrl: ocrUrlVal },
            });
            if (state.modal?.type !== 'host-config') break;
            state.modal.ocrTesting = false;
            state.modal.ocrTestOk = Boolean(res.ok);
            state.modal.ocrTestMsg = res.ok
              ? `连接成功（${res.engine || 'Umi-OCR'} · ${res.url}）`
              : (res.error || '无法连接 Umi-OCR');
          } catch (err) {
            if (state.modal?.type !== 'host-config') break;
            state.modal.ocrTesting = false;
            state.modal.ocrTestOk = false;
            state.modal.ocrTestMsg = err.message || '测试连接失败';
          }
          const curBtn = document.getElementById('cfgOcrTestBtn');
          const curMsg = document.getElementById('ocrTestMsg');
          if (curBtn) {
            curBtn.disabled = false;
            curBtn.textContent = '测试连接';
          }
          if (curMsg) {
            curMsg.textContent = state.modal.ocrTestMsg;
            curMsg.className = `ocr-test-msg ${state.modal.ocrTestOk ? 'ok' : 'err'}`;
            curMsg.style.display = state.modal.ocrTestMsg ? '' : 'none';
          }
        }
        break;
      case 'ocr-rerun':
        if (state.modal?.type === 'ocr' && state.modal.item) {
          await runClipOcr(state.modal.item, true);
        }
        break;
      case 'ocr-copy':
        if (state.modal?.type === 'ocr') {
          const txt = document.getElementById('ocrResultText')?.value ?? state.modal.text ?? '';
          state.modal.text = txt;
          if (txt) await copyClipText(txt, null);
        }
        break;
      case 'ocr-send-clip':
        if (state.modal?.type === 'ocr') {
          const txt = (document.getElementById('ocrResultText')?.value ?? state.modal.text ?? '').trim();
          if (!txt) {
            showToast('没有可发送的文字', 'info');
            break;
          }
          try {
            const data = await apiFetch('/api/clipboard', {
              method: 'POST',
              json: { text: txt, device: state.deviceName },
            });
            if (Array.isArray(data.items)) state.clips = data.items;
            state.modal = null;
            render();
            showToast('识别文字已发送到共享剪贴板');
          } catch (err) {
            showToast(err.message, 'info');
          }
        }
        break;
      case 'open-storage-folder':
        try {
          await apiFetch('/api/admin/open-folder', { method: 'POST' });
          showToast('已在存储主机打开文件夹');
        } catch (err) {
          showToast(err.message, 'info');
        }
        break;
      case 'send-clip':
        await sendClipboard();
        break;
      case 'edit-device-name':
        state.editingDevice = true;
        render();
        break;
      case 'save-device-name':
        saveDeviceName();
        break;
      case 'close-lightbox':
        state.lightbox = null;
        render();
        break;
      case 'toggle-lb-ocr-boxes':
        state.lbShowOcrBoxes = !state.lbShowOcrBoxes;
        layoutLightboxOcrOverlay();
        break;
      case 'lb-zoom-in':
        if (state.lightbox) {
          stepLightboxZoom(1.25);
        }
        break;
      case 'lb-zoom-out':
        if (state.lightbox) {
          stepLightboxZoom(1 / 1.25);
        }
        break;
      case 'lb-zoom-reset':
        if (state.lightbox) {
          state.lightbox.zoom = 1;
          state.lightbox.panX = 0;
          state.lightbox.panY = 0;
          updateLightboxTransformDom(true);
        }
        break;
      case 'lb-prev':
        stepLightbox(-1);
        break;
      case 'lb-next':
        stepLightbox(1);
        break;
      case 'toggle-upload-collapse':
        state.uploadCollapsed = !state.uploadCollapsed;
        renderUploadDrawerOnly();
        break;
      case 'close-upload-drawer':
        state.uploadDrawerOpen = false;
        renderUploadDrawerOnly();
        break;
      case 'confirm-delete':
        if (state.modal?.type === 'delete') {
          const target = state.modal.item;
          state.submitting = true;
          render();
          try {
            await apiFetch(`/api/files?${encodeQuery({ path: target.path })}`, { method: 'DELETE' });
            state.modal = null;
            state.submitting = false;
            showToast(`已删除「${target.name}」`);
            await loadFiles(state.currentDir);
          } catch (err) {
            state.submitting = false;
            render();
            showToast(err.message, 'info');
          }
        }
        break;
      case 'confirm-move':
        if (state.modal?.type === 'move') {
          const target = state.modal.item;
          const destDir = state.modal.destDir;
          state.submitting = true;
          render();
          try {
            await apiFetch('/api/files/move', {
              method: 'POST',
              json: { path: target.path, destDir },
            });
            state.modal = null;
            state.submitting = false;
            showToast(`已移动「${target.name}」`);
            await loadFiles(state.currentDir);
          } catch (err) {
            state.submitting = false;
            render();
            showToast(err.message, 'info');
          }
        }
        break;
      case 'confirm-clear-clip':
        state.submitting = true;
        render();
        try {
          const data = await apiFetch('/api/clipboard/clear', { method: 'POST' });
          state.clips = data.items || [];
          state.modal = null;
          state.submitting = false;
          render();
          showToast('已清空共享剪贴板');
        } catch (err) {
          state.submitting = false;
          render();
          showToast(err.message, 'info');
        }
        break;
      case 'logout':
        try {
          await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch {}
        disconnectSSE();
        state.modal = null;
        state.lightbox = null;
        state.mobileSheetItem = null;
        state.items = [];
        state.tempFiles = [];
        state.clips = [];
        await refreshStatus();
        render();
        showToast('已安全退出登录');
        break;
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target.dataset.prefAutoClip === '1') {
      const nextVal = e.target.checked;
      const prevVal = state.autoReadClipboard;
      state.autoReadClipboard = nextVal;
      render();
      try {
        const res = await apiFetch('/api/preferences', {
          method: 'PUT',
          json: { autoReadClipboard: nextVal },
        });
        state.autoReadClipboard = res.autoReadClipboard !== false;
        render();
        showToast(state.autoReadClipboard ? '已为全部设备开启自动读取剪贴板' : '已为全部设备关闭自动读取剪贴板');
      } catch (err) {
        state.autoReadClipboard = prevVal;
        render();
        showToast(err.message, 'info');
      }
      return;
    }
    if (e.target.id === 'rememberChk') {
      state.loginRemember = e.target.checked;
    } else if (e.target.name === 'setupBindMode') {
      state.setupBindMode = e.target.value;
      const rootInput = document.getElementById('setupRootInput');
      if (rootInput) state.setupRoot = rootInput.value;
      render();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'clipTextarea') {
      state.clipDraft = e.target.value;
      const counter = document.getElementById('clipCharCount');
      if (counter) {
        counter.textContent = `${state.clipDraft.length} / ${MAX_CLIP_CHARS} 字`;
        counter.classList.toggle('over', state.clipDraft.length > MAX_CLIP_CHARS);
      }
    } else if (e.target.id === 'setupRootInput') {
      state.setupRoot = e.target.value;
    } else if (e.target.id === 'setupPwInput') {
      state.setupPw1 = e.target.value;
    } else if (e.target.id === 'setupPw2Input') {
      state.setupPw2 = e.target.value;
    } else if (e.target.id === 'pwInput') {
      state.pwDraft = e.target.value;
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'setupForm') {
      e.preventDefault();
      const storageRoot = (document.getElementById('setupRootInput')?.value || '').trim();
      const pw1 = document.getElementById('setupPwInput')?.value || '';
      const pw2 = document.getElementById('setupPw2Input')?.value || '';
      state.setupRoot = storageRoot;
      state.setupPw1 = pw1;
      state.setupPw2 = pw2;

      if (!storageRoot) {
        state.setupError = '请填写存储根目录路径';
        render();
        return;
      }
      if (pw1.length < 4) {
        state.setupError = '访问口令至少需要 4 位字符';
        render();
        return;
      }
      if (pw1 !== pw2) {
        state.setupError = '两次输入的访问口令不一致';
        render();
        return;
      }

      state.setupError = '';
      state.submitting = true;
      render();
      try {
        await apiFetch('/api/setup', {
          method: 'POST',
          json: { storageRoot, password: pw1, bindMode: state.setupBindMode },
        });
        state.submitting = false;
        state.setupPw1 = '';
        state.setupPw2 = '';
        await enterApp();
        showToast('初始化完成，欢迎使用 FileNet');
      } catch (err) {
        state.submitting = false;
        state.setupError = err.message;
        render();
      }
      return;
    }

    if (e.target.id === 'loginForm') {
      e.preventDefault();
      const password = document.getElementById('pwInput')?.value || '';
      state.pwDraft = password;
      if (!password) {
        state.loginError = '请输入访问口令';
        render();
        return;
      }
      state.loginError = '';
      state.submitting = true;
      render();
      try {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          json: { password, remember: state.loginRemember },
        });
        state.submitting = false;
        state.pwDraft = '';
        await enterApp();
        showToast('已进入 FileNet');
      } catch (err) {
        state.submitting = false;
        state.loginError = err.message;
        render();
      }
      return;
    }

    if (e.target.id === 'newFolderForm') {
      e.preventDefault();
      const name = (document.getElementById('newFolderInput')?.value || '').trim();
      if (!name) {
        showToast('请输入文件夹名称', 'info');
        return;
      }
      state.submitting = true;
      render();
      try {
        await apiFetch('/api/folders', {
          method: 'POST',
          json: { dir: state.currentDir, name },
        });
        state.modal = null;
        state.submitting = false;
        showToast(`已创建文件夹「${name}」`);
        await loadFiles(state.currentDir);
      } catch (err) {
        state.submitting = false;
        render();
        showToast(err.message, 'info');
      }
      return;
    }

    if (e.target.id === 'renameForm' && state.modal?.type === 'rename') {
      e.preventDefault();
      const item = state.modal.item;
      const newName = (document.getElementById('renameInput')?.value || '').trim();
      if (!newName) {
        showToast('请输入新名称', 'info');
        return;
      }
      state.submitting = true;
      render();
      try {
        await apiFetch('/api/files/rename', {
          method: 'POST',
          json: { path: item.path, newName },
        });
        state.modal = null;
        state.submitting = false;
        showToast(`已重命名为「${newName}」`);
        await loadFiles(state.currentDir);
      } catch (err) {
        state.submitting = false;
        render();
        showToast(err.message, 'info');
      }
      return;
    }

    if (e.target.id === 'hostConfigForm' && state.modal?.type === 'host-config') {
      e.preventDefault();
      const storageRoot = (document.getElementById('cfgStorageRoot')?.value || '').trim();
      const newPassword = document.getElementById('cfgNewPw')?.value || '';
      const newPassword2 = document.getElementById('cfgNewPw2')?.value || '';
      const bindMode = document.getElementById('cfgBindMode')?.value || 'tailscale-local';
      const port = Number(document.getElementById('cfgPort')?.value || 3890);
      const clipboardTtlHours = Number(document.getElementById('cfgClipTtl')?.value || 24);
      const clipboardMaxItems = Number(document.getElementById('cfgClipMax')?.value || 50);
      const autoReadClipboard = Boolean(document.getElementById('cfgAutoReadClip')?.checked);
      const thumbnailsEnabled = Boolean(document.getElementById('cfgThumbs')?.checked);
      const ocrApiUrl = (document.getElementById('cfgOcrUrl')?.value || '').trim();
      const ocrExePath = (document.getElementById('cfgOcrExePath')?.value || '').trim();

      if (newPassword && newPassword !== newPassword2) {
        state.modal.error = '两次输入的新口令不一致';
        render();
        return;
      }
      if (newPassword && newPassword.length < 4) {
        state.modal.error = '新口令至少需要 4 位字符';
        render();
        return;
      }

      state.modal.error = '';
      state.submitting = true;
      render();
      try {
        const res = await apiFetch('/api/admin/config', {
          method: 'PUT',
          json: {
            storageRoot,
            newPassword: newPassword || undefined,
            bindMode,
            port,
            clipboardTtlHours,
            clipboardMaxItems,
            autoReadClipboard,
            thumbnailsEnabled,
            ocrApiUrl,
            ocrExePath,
          },
        });
        state.modal = null;
        state.submitting = false;
        await refreshStatus();
        await Promise.all([loadFiles(''), loadClipboard()]);
        if (res.restartRequired) {
          showToast('配置已保存，请重启 FileNet 使端口/监听范围生效', 'info');
        } else {
          showToast('主机配置已保存并立即生效');
        }
      } catch (err) {
        state.submitting = false;
        if (state.modal) state.modal.error = err.message;
        render();
      }
    }
  });

  // Long-press & context-menu handler for shared clipboard images
  let clipLpTimer = null;
  let clipLpTargetEl = null;
  let clipLpStartX = 0;
  let clipLpStartY = 0;
  let suppressClipClickUntil = 0;

  function cancelClipLongPress() {
    if (clipLpTimer) {
      clearTimeout(clipLpTimer);
      clipLpTimer = null;
    }
    if (clipLpTargetEl) {
      clipLpTargetEl.classList.remove('is-pressing');
      clipLpTargetEl = null;
    }
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.lb-ocr-block')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const lpEl = e.target.closest('[data-clip-img-lp]');
    if (!lpEl) return;
    const clipId = lpEl.dataset.clipImgLp;
    const item = state.clips.find((x) => x.id === clipId && x.kind === 'image');
    if (!item) return;

    cancelClipLongPress();
    clipLpTargetEl = lpEl;
    clipLpStartX = e.clientX;
    clipLpStartY = e.clientY;
    lpEl.classList.add('is-pressing');

    clipLpTimer = setTimeout(() => {
      const px = clipLpStartX;
      const py = clipLpStartY;
      cancelClipLongPress();
      suppressClipClickUntil = Date.now() + 700;
      openClipImageMenu(item, px, py);
    }, 500);
  });

  document.addEventListener('pointermove', (e) => {
    if (!clipLpTimer) return;
    const dx = e.clientX - clipLpStartX;
    const dy = e.clientY - clipLpStartY;
    if (Math.hypot(dx, dy) > 10) {
      cancelClipLongPress();
    }
  });

  document.addEventListener('pointerup', cancelClipLongPress);
  document.addEventListener('pointercancel', cancelClipLongPress);
  document.addEventListener('scroll', cancelClipLongPress, true);

  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.lb-ocr-block')) return;
    const lpEl = e.target.closest('[data-clip-img-lp]');
    if (!lpEl) return;
    const clipId = lpEl.dataset.clipImgLp;
    const item = state.clips.find((x) => x.id === clipId && x.kind === 'image');
    if (!item) return;
    e.preventDefault();
    cancelClipLongPress();
    suppressClipClickUntil = Date.now() + 400;
    openClipImageMenu(item, e.clientX, e.clientY);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.clipMenu) {
        state.clipMenu = null;
        render();
        return;
      }
      if (state.modal) {
        state.modal = null;
        render();
        return;
      }
      if (state.lightbox) {
        state.lightbox = null;
        render();
        return;
      }
      if (state.mobileSheetItem) {
        state.mobileSheetItem = null;
        render();
        return;
      }
    } else if (state.lightbox && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      stepLightbox(e.key === 'ArrowRight' ? 1 : -1);
    } else if (state.lightbox && !state.modal && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        stepLightboxZoom(1.25);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        stepLightboxZoom(1 / 1.25);
      } else if (e.key === '0') {
        e.preventDefault();
        state.lightbox.zoom = 1;
        state.lightbox.panX = 0;
        state.lightbox.panY = 0;
        updateLightboxTransformDom(true);
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.id === 'clipTextarea') {
      e.preventDefault();
      sendClipboard();
    } else if (e.key === 'Enter' && e.target.id === 'deviceNameInput') {
      e.preventDefault();
      saveDeviceName();
    }
  });

  // File input listeners
  document.getElementById('desktopFileInput')?.addEventListener('change', (e) => {
    if (e.target.files?.length) enqueueFiles(e.target.files);
    e.target.value = '';
  });
  document.getElementById('mobileAlbumInput')?.addEventListener('change', (e) => {
    if (e.target.files?.length) enqueueFiles(e.target.files);
    e.target.value = '';
  });
  document.getElementById('clipImageInput')?.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 1) {
      stageClipboardImage(files[0]);
    } else if (files.length > 1) {
      state.submitting = true;
      render();
      let okCount = 0;
      for (const f of files) {
        try {
          const data = await uploadClipboardImageDirect(f, '');
          if (Array.isArray(data.items)) state.clips = data.items;
          okCount += 1;
        } catch (err) {
          showToast(err.message, 'info');
        }
      }
      state.submitting = false;
      render();
      if (okCount > 0) showToast(`已发送 ${okCount} 张图片到剪贴板`);
    }
  });

  // Paste image directly on clipboard tab (e.g. Win+Shift+S screenshot -> Ctrl+V)
  window.addEventListener('paste', (e) => {
    if (!state.status?.authenticated || state.tab !== 'clipboard' || state.modal || state.lightbox) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.kind === 'file' && /^image\//i.test(it.type));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    stageClipboardImage(file);
    showToast('已粘贴图片，点击「发送」即可同步');
  });

  // Global drag-and-drop for files, temp, and clipboard tabs
  window.addEventListener('dragenter', (e) => {
    if (!state.status?.authenticated || state.modal || state.lightbox) return;
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    state.dragDepth += 1;
    if (!state.dragging) {
      state.dragging = true;
      render();
    }
  });
  window.addEventListener('dragover', (e) => {
    if (!state.dragging) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    if (!state.dragging) return;
    state.dragDepth = Math.max(0, state.dragDepth - 1);
    if (state.dragDepth === 0) {
      state.dragging = false;
      render();
    }
  });
  window.addEventListener('drop', (e) => {
    if (!state.dragging) return;
    e.preventDefault();
    state.dragDepth = 0;
    state.dragging = false;
    render();
    const files = Array.from(e.dataTransfer?.files || []);
    if (!files.length) return;
    if (state.tab === 'clipboard') {
      const imgs = files.filter((f) => /^image\/(png|jpeg|gif|webp|bmp)$/i.test(f.type) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name || ''));
      if (!imgs.length) {
        showToast('剪贴板仅支持拖入图片，大文件请切换到「临时中转」或「我的文件」', 'info');
        return;
      }
      stageClipboardImage(imgs[0]);
      showToast('已载入图片，点击「发送」即可同步');
      return;
    }
    enqueueFiles(files);
  });

  // Lightbox image zoom & pan helpers (wheel, buttons, double-click, drag, 2-finger pinch)
  const LB_MIN_ZOOM = 1;
  const LB_MAX_ZOOM = 5;

  function isLightboxImageOpen() {
    if (!state.lightbox || state.lightbox.fallback || state.modal || state.clipMenu) return false;
    const media = state.lightbox.items[state.lightbox.index];
    return Boolean(media && media.mediaKind !== 'video');
  }

  function updateLightboxTransformDom(animate = false) {
    const lb = state.lightbox;
    if (!lb) return;
    const zoom = Math.max(LB_MIN_ZOOM, Math.min(LB_MAX_ZOOM, Number(lb.zoom || 1)));
    lb.zoom = zoom;

    const stage = document.querySelector('.lb-stage');
    const img = document.querySelector('img[data-lb-img="1"]');
    const wrap = document.querySelector('[data-lb-wrap="1"]');
    if (zoom <= 1.001) {
      lb.panX = 0;
      lb.panY = 0;
    } else if (stage && img) {
      const maxX = Math.max(0, (img.clientWidth * zoom - stage.clientWidth) / 2) + 80;
      const maxY = Math.max(0, (img.clientHeight * zoom - stage.clientHeight) / 2) + 80;
      lb.panX = Math.max(-maxX, Math.min(maxX, Number(lb.panX || 0)));
      lb.panY = Math.max(-maxY, Math.min(maxY, Number(lb.panY || 0)));
    }

    if (wrap) {
      if (animate) {
        wrap.classList.add('is-animating');
        clearTimeout(wrap._animTimer);
        wrap._animTimer = setTimeout(() => wrap.classList.remove('is-animating'), 180);
      } else {
        wrap.classList.remove('is-animating');
      }
      wrap.style.transform = zoom <= 1.001
        ? ''
        : `translate3d(${Number(lb.panX || 0).toFixed(1)}px, ${Number(lb.panY || 0).toFixed(1)}px, 0) scale(${zoom.toFixed(4)})`;
    }
    if (stage) {
      stage.classList.toggle('is-zoomed', zoom > 1.001);
    }
    const pct = Math.round(zoom * 100);
    const valBtn = document.getElementById('lbZoomVal');
    const outBtn = document.getElementById('lbZoomOut');
    const inBtn = document.getElementById('lbZoomIn');
    if (valBtn) valBtn.textContent = `${pct}%`;
    if (outBtn) outBtn.disabled = zoom <= LB_MIN_ZOOM + 0.001;
    if (inBtn) inBtn.disabled = zoom >= LB_MAX_ZOOM - 0.001;
  }

  function applyLightboxZoomAt(targetZoom, focalClientX, focalClientY, animate = false) {
    const lb = state.lightbox;
    if (!lb) return;
    const oldZoom = Number(lb.zoom || 1);
    const nextZoom = Math.max(LB_MIN_ZOOM, Math.min(LB_MAX_ZOOM, targetZoom));
    if (nextZoom <= 1.001) {
      lb.zoom = 1;
      lb.panX = 0;
      lb.panY = 0;
      updateLightboxTransformDom(animate);
      return;
    }
    const stage = document.querySelector('.lb-stage');
    if (stage && Number.isFinite(focalClientX) && Number.isFinite(focalClientY)) {
      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = focalClientX - cx;
      const dy = focalClientY - cy;
      const ratio = nextZoom / oldZoom;
      lb.panX = dx - (dx - Number(lb.panX || 0)) * ratio;
      lb.panY = dy - (dy - Number(lb.panY || 0)) * ratio;
    } else if (oldZoom > 0) {
      const ratio = nextZoom / oldZoom;
      lb.panX = Number(lb.panX || 0) * ratio;
      lb.panY = Number(lb.panY || 0) * ratio;
    }
    lb.zoom = nextZoom;
    updateLightboxTransformDom(animate);
  }

  function stepLightboxZoom(factor) {
    if (!isLightboxImageOpen()) return;
    applyLightboxZoomAt(Number(state.lightbox.zoom || 1) * factor, NaN, NaN, true);
  }

  let lbPanActive = false;
  let lbPanPointerId = null;
  let lbPanStartX = 0;
  let lbPanStartY = 0;
  let lbPanOriginX = 0;
  let lbPanOriginY = 0;
  let lbPinchStartDist = 0;
  let lbPinchStartZoom = 1;

  document.addEventListener('wheel', (e) => {
    if (!isLightboxImageOpen()) return;
    if (!e.target.closest('.lb-stage')) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
    applyLightboxZoomAt(Number(state.lightbox.zoom || 1) * factor, e.clientX, e.clientY, false);
  }, { passive: false });

  document.addEventListener('dblclick', (e) => {
    if (!isLightboxImageOpen()) return;
    if (e.target.closest('.lb-ocr-block') || e.target.closest('button, a')) return;
    if (!e.target.closest('.lb-stage')) return;
    e.preventDefault();
    const cur = Number(state.lightbox.zoom || 1);
    applyLightboxZoomAt(cur > 1.2 ? 1 : 2, e.clientX, e.clientY, true);
  });

  document.addEventListener('pointerdown', (e) => {
    if (!isLightboxImageOpen()) return;
    if (Number(state.lightbox.zoom || 1) <= 1.001) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.lb-ocr-block') || e.target.closest('button, a')) return;
    if (!e.target.closest('.lb-stage')) return;
    lbPanActive = true;
    lbPanPointerId = e.pointerId;
    lbPanStartX = e.clientX;
    lbPanStartY = e.clientY;
    lbPanOriginX = Number(state.lightbox.panX || 0);
    lbPanOriginY = Number(state.lightbox.panY || 0);
    document.querySelector('.lb-stage')?.classList.add('is-panning');
  });

  document.addEventListener('pointermove', (e) => {
    if (!lbPanActive || e.pointerId !== lbPanPointerId || !state.lightbox) return;
    state.lightbox.panX = lbPanOriginX + (e.clientX - lbPanStartX);
    state.lightbox.panY = lbPanOriginY + (e.clientY - lbPanStartY);
    updateLightboxTransformDom(false);
  });

  function endLbPan() {
    if (!lbPanActive) return;
    lbPanActive = false;
    lbPanPointerId = null;
    document.querySelector('.lb-stage')?.classList.remove('is-panning');
  }
  document.addEventListener('pointerup', endLbPan);
  document.addEventListener('pointercancel', endLbPan);

  document.addEventListener('touchstart', (e) => {
    if (!isLightboxImageOpen() || e.touches.length !== 2) return;
    if (!e.target.closest('.lb-stage')) return;
    endLbPan();
    const t0 = e.touches[0];
    const t1 = e.touches[1];
    lbPinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    lbPinchStartZoom = Number(state.lightbox.zoom || 1);
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!isLightboxImageOpen() || e.touches.length !== 2 || lbPinchStartDist <= 0) return;
    if (!e.target.closest('.lb-stage')) return;
    e.preventDefault();
    const t0 = e.touches[0];
    const t1 = e.touches[1];
    const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    const midX = (t0.clientX + t1.clientX) / 2;
    const midY = (t0.clientY + t1.clientY) / 2;
    applyLightboxZoomAt(lbPinchStartZoom * (dist / lbPinchStartDist), midX, midY, false);
  }, { passive: false });

  document.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) lbPinchStartDist = 0;
  }, { passive: true });

  // Refresh relative timestamps in clipboard every minute
  setInterval(() => {
    if (state.status?.authenticated && state.tab === 'clipboard' && state.clips.length > 0 && !state.editingDevice) {
      const ta = document.getElementById('clipTextarea');
      if (document.activeElement !== ta) {
        render();
      }
    }
  }, 60_000);

  // Boot
  (async function init() {
    applyTheme();
    try {
      await refreshStatus();
      state.booting = false;
      if (state.status?.authenticated) {
        connectSSE();
        connectTempSSE();
        await Promise.all([loadFiles(''), loadTempFiles(), loadClipboard()]);
        setTimeout(() => tryAutoReadDeviceClipboard(), 260);
      } else {
        render();
      }
    } catch (err) {
      state.booting = false;
      render();
      showToast(err.message || '无法连接到 FileNet 服务', 'info');
    }
    requestAnimationFrame(() => document.body.classList.add('theme-ready'));
  })();
})();
