/* ==========================================================================
   FileNet UI 原型 · 共用交互脚本（纯原生 JS，无依赖）
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var ic = window.icon;
  var art = function (kind) { return window.FileNetArt.render(kind); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------------------------------------------------------- 示例数据 */
  var DATA = {
    folders: [
      { id: 'f1', name: '视频原片', count: 24, modified: '2026-02-21 10:24', ts: 1771640640000, tone: '' },
      { id: 'f2', name: '除夕夜', count: 18, modified: '2026-02-20 23:18', ts: 1771594680000, tone: 'blue' },
      { id: 'f3', name: '返程与账单', count: 5, modified: '2026-02-19 09:40', ts: 1771465200000, tone: 'teal' }
    ],
    files: [
      { id: 'i1', name: 'IMG_2043.HEIC', kind: 'image', art: 'dusk', meta: 'HEIC 图片 · 4032 × 3024', size: '4.8 MB', bytes: 4800000, modified: '2026-02-21 09:42', ts: 1771638120000 },
      { id: 'i2', name: 'IMG_2044.HEIC', kind: 'image', art: 'lake', meta: 'HEIC 图片 · 4032 × 3024', size: '5.1 MB', bytes: 5100000, modified: '2026-02-21 09:40', ts: 1771638000000 },
      { id: 'v1', name: 'VID_20260115.mp4', kind: 'video', art: 'fireworks', meta: 'MP4 视频 · 02:14', size: '1.24 GB', bytes: 1240000000, modified: '2026-02-20 22:05', ts: 1771596300000, duration: '02:14' },
      { id: 'i3', name: '客厅效果图.jpg', kind: 'image', art: 'living', meta: 'JPG 图片 · 2560 × 1440', size: '2.6 MB', bytes: 2600000, modified: '2026-02-19 15:28', ts: 1771486080000 },
      { id: 'd1', name: '装修图纸.pdf', kind: 'pdf', meta: 'PDF 文档 · 8 页', size: '6.4 MB', bytes: 6400000, modified: '2026-02-18 16:20', ts: 1771402800000 },
      { id: 'd2', name: '会议纪要.txt', kind: 'txt', meta: '文本文档', size: '12 KB', bytes: 12000, modified: '2026-02-17 10:30', ts: 1771295400000 },
      { id: 'd3', name: '春节预算表.xlsx', kind: 'xlsx', meta: 'Excel 表格', size: '86 KB', bytes: 86000, modified: '2026-02-16 21:14', ts: 1771247640000 }
    ]
  };

  var CLIP_SEED = [
    { id: 'c1', text: '明天下午三点老地方见', time: '2 分钟前', source: 'iPhone', icon: 'smartphone', fresh: true },
    { id: 'c2', text: 'https://example.com/2026-spring-photos', time: '18 分钟前', source: '公司电脑', icon: 'laptop', url: true },
    { id: 'c3', text: '装修师傅电话：138 0000 1234，周六上午十点上门量尺寸。', time: '1 小时前', source: 'iPad', icon: 'tablet' },
    { id: 'c4', text: '取件码 3-2-1408，驿站晚上九点关门', time: '3 小时前', source: 'iPhone', icon: 'smartphone' },
    { id: 'c5', text: '春节返程车次 G1028，1 月 31 日 14:05 发车', time: '昨天 21:40', source: '书房主机', icon: 'monitor' },
    { id: 'c6', text: 'Wi-Fi 密码：Home_5G_2026', time: '昨天 18:12', source: '公司电脑', icon: 'laptop' }
  ];

  function cloneClip() { return CLIP_SEED.map(function (c) { return Object.assign({}, c); }); }

  /* ---------------------------------------------------------------- 通用工具 */
  function toast(msg, opts) {
    opts = opts || {};
    var stack = $('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (opts.warn ? ' warn' : '');
    el.innerHTML = ic(opts.warn ? 'alert-triangle' : 'check-circle', '', 18) + '<span>' + esc(msg) + '</span>';
    stack.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 240);
    }, opts.duration || 2300);
  }

  function copyText(text) {
    return new Promise(function (resolve) {
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          var ok = document.execCommand('copy');
          ta.remove();
          resolve(ok);
        } catch (e) { resolve(false); }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
      } else { fallback(); }
    });
  }

  function emptyFolderArt() {
    return '<svg viewBox="0 0 200 152" width="188" height="146" aria-hidden="true">' +
      '<defs><linearGradient id="ef-a" x1="30" y1="40" x2="170" y2="136" gradientUnits="userSpaceOnUse"><stop stop-color="#FFD98A"/><stop offset="1" stop-color="#F4A93A"/></linearGradient><linearGradient id="ef-b" x1="40" y1="54" x2="160" y2="136" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE9BD"/><stop offset="1" stop-color="#FFD078"/></linearGradient></defs>' +
      '<ellipse cx="100" cy="132" rx="74" ry="11" fill="#DDE5F0" opacity="0.7"/>' +
      '<circle cx="100" cy="80" r="62" fill="#EEF4FF"/>' +
      '<path d="M42 58a10 10 0 0 1 10-10h24a8 8 0 0 1 6.4 3.2l5 6.6a4 4 0 0 0 3.2 1.6h43.4a10 10 0 0 1 10 10v43a10 10 0 0 1-10 10H52a10 10 0 0 1-10-10z" fill="url(#ef-a)"/>' +
      '<path d="M42 78h116v34a10 10 0 0 1-10 10H52a10 10 0 0 1-10-10z" fill="url(#ef-b)"/>' +
      '<rect x="84" y="88" width="32" height="6" rx="3" fill="#fff" opacity="0.75"/>' +
      '<g fill="#2E7EF7"><circle cx="154" cy="40" r="15"/><path d="M154 33v14M147 40h14" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g>' +
      '<path d="M34 44l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#7DB0FF" opacity="0.85"/>' +
      '<circle cx="164" cy="106" r="4" fill="#8FD9D3"/><circle cx="30" cy="92" r="3" fill="#FFC46B"/>' +
      '</svg>';
  }

  function emptyClipArt() {
    return '<svg viewBox="0 0 160 124" width="150" height="116" aria-hidden="true">' +
      '<defs><linearGradient id="ec-a" x1="30" y1="16" x2="130" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#3B8CFF"/><stop offset="1" stop-color="#2CC0C6"/></linearGradient></defs>' +
      '<ellipse cx="80" cy="110" rx="56" ry="9" fill="#DDE5F0" opacity="0.7"/>' +
      '<circle cx="80" cy="62" r="48" fill="#EEF4FF"/>' +
      '<rect x="44" y="26" width="72" height="78" rx="13" fill="#fff" stroke="#D6E2F5" stroke-width="2"/>' +
      '<rect x="64" y="16" width="32" height="18" rx="8" fill="url(#ec-a)"/>' +
      '<rect x="58" y="52" width="44" height="6" rx="3" fill="#DCE6F4"/><rect x="58" y="66" width="32" height="6" rx="3" fill="#E8EEF7"/><rect x="58" y="80" width="24" height="6" rx="3" fill="#E8EEF7"/>' +
      '<g fill="#2E7EF7"><circle cx="128" cy="38" r="13"/><path d="M128 32v12M122 38h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>' +
      '<path d="M30 54l2.6 5.4 5.4 2.6-5.4 2.6-2.6 5.4-2.6-5.4-5.4-2.6 5.4-2.6z" fill="#7DB0FF" opacity="0.85"/>' +
      '</svg>';
  }

  /* ---------------------------------------------------------------- 弹窗系统 */
  var dialogState = null;
  function closeDialog() {
    if (!dialogState) return;
    if (dialogState.onClose) dialogState.onClose();
    dialogState.el.remove();
    dialogState = null;
  }
  function mountDialog(html, onReady, opts) {
    opts = opts || {};
    closeDialog();
    closeCtx();
    var wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = html;
    document.body.appendChild(wrap);
    var input = wrap.querySelector('input[type="text"], input:not([type])');
    if (input) setTimeout(function () { input.focus(); input.select && input.select(); }, 40);
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) closeDialog(); });
    $$('[data-close]', wrap).forEach(function (b) { b.addEventListener('click', closeDialog); });
    dialogState = { el: wrap, onClose: opts.onClose || null };
    onReady(wrap);
    return wrap;
  }

  function openNewFolder(onSubmit) {
    var html = '<form class="modal" novalidate>' +
      '<button type="button" class="icon-btn sm modal-close" data-close aria-label="关闭">' + ic('x', 18) + '</button>' +
      '<div class="modal-head"><div class="modal-icon">' + ic('folder-plus', 22) + '</div>' +
      '<h2 class="modal-title">新建文件夹</h2><p class="modal-desc">位置：全部文件 / 照片 / 2026 春节</p></div>' +
      '<div class="modal-body"><label class="field-label" for="dlgFolderName">文件夹名称</label>' +
      '<input class="input" id="dlgFolderName" type="text" maxlength="60" placeholder="例如：年夜饭照片" autocomplete="off">' +
      '<div class="input-hint" id="dlgFolderHint">' + ic('info', 14, 14) + '<span>名称不能包含 \\ / : * ? &quot; &lt; &gt; |</span></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-close>取消</button><button type="submit" class="btn btn-primary">创建</button></div></form>';
    mountDialog(html, function (wrap) {
      var form = $('form', wrap), input = $('#dlgFolderName', wrap), hint = $('#dlgFolderHint', wrap);
      function showErr(msg) {
        hint.classList.add('warn');
        hint.innerHTML = ic('alert-triangle', 14, 14) + '<span>' + esc(msg) + '</span>';
        input.style.borderColor = '#D92D20';
        input.focus();
      }
      input.addEventListener('input', function () {
        input.style.borderColor = '';
        hint.classList.remove('warn');
        hint.innerHTML = ic('info', 14, 14) + '<span>名称不能包含 \\ / : * ? &quot; &lt; &gt; |</span>';
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = input.value.trim();
        if (!v) return showErr('请输入文件夹名称');
        if (/[\\/:*?"<>|]/.test(v)) return showErr('名称不能包含 \\ / : * ? " < > | 等字符');
        closeDialog();
        if (onSubmit) onSubmit(v);
      });
    });
  }

  function splitExt(name) {
    var i = name.lastIndexOf('.');
    if (i <= 0) return { base: name, ext: '' };
    return { base: name.slice(0, i), ext: name.slice(i) };
  }

  function openRename(item, onSubmit) {
    var isFolder = item.kind === 'folder';
    var parts = isFolder ? { base: item.name, ext: '' } : splitExt(item.name);
    var html = '<form class="modal" novalidate>' +
      '<button type="button" class="icon-btn sm modal-close" data-close aria-label="关闭">' + ic('x', 18) + '</button>' +
      '<div class="modal-head"><div class="modal-icon teal">' + ic('edit', 22) + '</div>' +
      '<h2 class="modal-title">重命名</h2><p class="modal-desc">' + (isFolder ? '为文件夹设置一个新名称。' : '修改文件名称，扩展名保持不变。') + '</p></div>' +
      '<div class="modal-body"><label class="field-label" for="dlgRename">' + (isFolder ? '文件夹名称' : '新名称') + '</label>' +
      '<input class="input" id="dlgRename" type="text" maxlength="80" value="' + esc(parts.base) + '" autocomplete="off">' +
      (parts.ext ? '<div class="input-hint">' + ic('info', 14, 14) + '<span>扩展名 ' + esc(parts.ext) + ' 将自动保留</span></div>' : '<div class="input-hint">' + ic('info', 14, 14) + '<span>名称不能包含 \\ / : * ? &quot; &lt; &gt; |</span></div>') +
      '</div><div class="modal-foot"><button type="button" class="btn btn-secondary" data-close>取消</button><button type="submit" class="btn btn-primary">保存</button></div></form>';
    mountDialog(html, function (wrap) {
      var form = $('form', wrap), input = $('#dlgRename', wrap);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = input.value.trim();
        if (!v) { input.style.borderColor = '#D92D20'; input.focus(); return; }
        closeDialog();
        if (onSubmit) onSubmit(v + parts.ext);
      });
    });
  }

  function openDelete(item, onSubmit) {
    var isFolder = item.kind === 'folder';
    var label = isFolder ? '删除文件夹' : '删除文件';
    var extra = isFolder ? '文件夹内的 ' + item.count + ' 个项目也会一并删除，且' : '删除后，';
    var html = '<div class="modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="icon-btn sm modal-close" data-close aria-label="关闭">' + ic('x', 18) + '</button>' +
      '<div class="modal-head"><div class="modal-icon danger">' + ic('trash', 22) + '</div>' +
      '<h2 class="modal-title">删除“' + esc(item.name) + '”？</h2>' +
      '<p class="modal-desc">' + extra + '无法恢复。请确认是否继续。</p></div>' +
      '<div class="modal-body"><div class="modal-note">' + ic('alert-triangle', 17) +
      '<span>' + (isFolder ? '文件夹及其中的所有文件将从存储电脑上彻底删除，其他设备也会同步移除。' : '文件将从存储电脑上彻底删除，其他设备也会同步移除，此操作不可撤销。') + '</span></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-close>取消</button><button type="button" class="btn btn-danger" id="dlgDeleteBtn">' + label + '</button></div></div>';
    mountDialog(html, function (wrap) {
      $('#dlgDeleteBtn', wrap).addEventListener('click', function () {
        closeDialog();
        if (onSubmit) onSubmit();
      });
    }, { danger: true });
  }

  function openMove(item, onSubmit) {
    var options = [
      { name: '全部文件', depth: 0 },
      { name: '照片', depth: 1 },
      { name: '2026 春节', depth: 2, current: true },
      { name: '视频原片', depth: 2 },
      { name: '装修图纸', depth: 0 },
      { name: '工作资料', depth: 0 },
      { name: '待整理', depth: 0 }
    ];
    var list = options.map(function (o, i) {
      var cls = 'move-opt' + (o.depth === 1 ? ' move-indent' : o.depth === 2 ? ' move-indent-2' : '') + (o.current ? ' disabled' : '') + (i === 4 ? ' sel' : '');
      return '<button type="button" class="' + cls + '" data-move="' + esc(o.name) + '"' + (o.current ? ' disabled' : '') + '>' +
        ic(o.depth === 0 ? 'folder' : 'folder-open', 18, 18) + '<span>' + esc(o.name) + '</span>' +
        (o.current ? '<span class="mo-tag">当前位置</span>' : '') + '<span class="mo-check">' + ic('check', 17, 17) + '</span></button>';
    }).join('');
    var html = '<form class="modal" novalidate>' +
      '<button type="button" class="icon-btn sm modal-close" data-close aria-label="关闭">' + ic('x', 18) + '</button>' +
      '<div class="modal-head"><div class="modal-icon">' + ic('move', 22) + '</div>' +
      '<h2 class="modal-title">移动到…</h2><p class="modal-desc">选择“' + esc(item.name) + '”要移动到的文件夹。</p></div>' +
      '<div class="modal-body"><div class="move-list">' + list + '</div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-close>取消</button><button type="submit" class="btn btn-primary">移动到此处</button></div></form>';
    mountDialog(html, function (wrap) {
      var selected = '装修图纸';
      $$('.move-opt', wrap).forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.disabled) return;
          $$('.move-opt', wrap).forEach(function (x) { x.classList.remove('sel'); });
          b.classList.add('sel');
          selected = b.getAttribute('data-move');
        });
      });
      $('form', wrap).addEventListener('submit', function (e) {
        e.preventDefault();
        closeDialog();
        if (onSubmit) onSubmit(selected);
      });
    });
  }

  function openClearClipboard(onConfirm) {
    var html = '<div class="modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="icon-btn sm modal-close" data-close aria-label="关闭">' + ic('x', 18) + '</button>' +
      '<div class="modal-head"><div class="modal-icon danger">' + ic('trash', 22) + '</div>' +
      '<h2 class="modal-title">清空全部内容？</h2><p class="modal-desc">所有设备都会立刻看不到这些文字，清空后无法恢复。</p></div>' +
      '<div class="modal-body"><div class="modal-note">' + ic('alert-triangle', 17) + '<span>剪贴板仅作临时中转，如果还有需要保留的文字，请先复制到别处。</span></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-close>取消</button><button type="button" class="btn btn-danger" id="dlgClearBtn">清空全部</button></div></div>';
    mountDialog(html, function (wrap) {
      $('#dlgClearBtn', wrap).addEventListener('click', function () {
        closeDialog();
        if (onConfirm) onConfirm();
      });
    }, { danger: true });
  }

  /* ---------------------------------------------------------------- 菜单 */
  var ctxEl = null;
  function closeCtx() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
  function openCtxMenu(anchor, items) {
    closeCtx();
    var menu = document.createElement('div');
    menu.className = 'ctx-menu';
    menu.setAttribute('role', 'menu');
    items.forEach(function (it) {
      if (it.sep) { var s = document.createElement('div'); s.className = 'ctx-sep'; menu.appendChild(s); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-item' + (it.danger ? ' danger' : '');
      b.innerHTML = ic(it.icon, 17, 17) + '<span>' + esc(it.label) + '</span>' + (it.hint ? '<span class="ctx-hint">' + esc(it.hint) + '</span>' : '');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        closeCtx();
        if (it.fn) it.fn();
      });
      menu.appendChild(b);
    });
    document.body.appendChild(menu);
    ctxEl = menu;
    var r = anchor.getBoundingClientRect();
    var w = menu.offsetWidth, h = menu.offsetHeight;
    var left = Math.min(window.innerWidth - w - 10, Math.max(10, r.right - w));
    var top = r.bottom + 6;
    if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 6);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    setTimeout(function () {
      document.addEventListener('mousedown', onDocDown);
    }, 0);
  }
  function onDocDown(e) { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (dialogState) closeDialog();
      else if (ctxEl) closeCtx();
    }
  });
  window.addEventListener('resize', closeCtx);
  window.addEventListener('scroll', closeCtx, true);

  /* ==========================================================================
     桌面端 · 文件管理
     ========================================================================== */
  function fileThumbHTML(f, extraClass) {
    if (f.kind === 'image' || f.kind === 'video') {
      var play = f.kind === 'video' ? '<span class="thumb-play"><span class="tp-circle">' + ic('play', 11, 11) + '</span></span>' : '';
      return '<div class="f-thumb ' + (extraClass || '') + '">' + art(f.art) + play + '</div>';
    }
    var map = { pdf: ['PDF', 'file-text'], txt: ['TXT', 'file-text'], xlsx: ['XLS', 'file-text'] };
    var m = map[f.kind] || ['FILE', 'file'];
    return '<div class="type-ico ' + f.kind + ' ' + (extraClass || '') + '">' + ic(m[1], 22, 22) + '<span class="t-ext">' + m[0] + '</span></div>';
  }

  function initFilesDesktop() {
    var params = new URLSearchParams(location.search);
    var state = {
      view: params.get('view') === 'grid' ? 'grid' : 'list',
      empty: params.get('state') === 'empty',
      persistDrag: params.get('state') === 'drag',
      query: '',
      sort: 'modified-desc'
    };
    var folders = DATA.folders.map(function (f) { return Object.assign({ kind: 'folder' }, f); });
    var files = DATA.files.map(function (f) { return Object.assign({}, f); });

    var area = $('#filesArea');
    var searchInput = $('#globalSearch');
    var searchBox = $('#searchBox');
    var sortBtn = $('#sortBtn');
    var sortPop = $('#sortPop');
    var sortLabel = $('#sortLabel');
    var dropOverlay = $('#dropOverlay');
    var uploadPanel = $('#uploadPanel');
    var filePicker = $('#filePicker');

    function sortList(list, dirKey) {
      var arr = list.slice();
      if (state.sort === 'modified-desc') arr.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      else if (state.sort === 'modified-asc') arr.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      else if (state.sort === 'name-asc') arr.sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hans-CN'); });
      else if (state.sort === 'size-desc') arr.sort(function (a, b) { return (b.bytes || b.count * 1000000 || 0) - (a.bytes || a.count * 1000000 || 0); });
      return arr;
    }

    function rowHTML(item, isFolder) {
      if (isFolder) {
        return '<div class="file-row" data-id="' + item.id + '">' +
          '<div class="f-name clickable" data-folder="1"><div class="folder-ico ' + (item.tone || '') + '">' + ic('folder', 24, 24) + '</div>' +
          '<div class="f-title-wrap"><div class="f-title">' + esc(item.name) + '</div><div class="f-meta">文件夹</div></div></div>' +
          '<div class="f-size">' + item.count + ' 项</div><div class="f-time tnum">' + item.modified + '</div>' +
          '<div class="f-actions"><button class="row-btn" data-act="download" title="下载" aria-label="下载">' + ic('download', 18, 18) + '</button>' +
          '<button class="row-btn more" data-act="more" title="更多操作" aria-label="更多操作">' + ic('more-horizontal', 18, 18) + '</button></div></div>';
      }
      var clickable = item.kind === 'image' || item.kind === 'video';
      return '<div class="file-row" data-id="' + item.id + '">' +
        '<div class="f-name' + (clickable ? ' clickable' : '') + '"' + (clickable ? ' data-preview="' + (item.kind === 'video' ? 'video' : 'image') + '"' : '') + '>' +
        fileThumbHTML(item) + '<div class="f-title-wrap"><div class="f-title">' + esc(item.name) + '</div><div class="f-meta">' + esc(item.meta) + '</div></div></div>' +
        '<div class="f-size tnum">' + esc(item.size) + '</div><div class="f-time tnum">' + item.modified + '</div>' +
        '<div class="f-actions"><button class="row-btn" data-act="download" title="下载" aria-label="下载">' + ic('download', 18, 18) + '</button>' +
        '<button class="row-btn more" data-act="more" title="更多操作" aria-label="更多操作">' + ic('more-horizontal', 18, 18) + '</button></div></div>';
    }

    function gridHTML(item, isFolder) {
      if (isFolder) {
        return '<div class="file-card" data-id="' + item.id + '">' +
          '<div class="card-thumb folder-thumb ' + (item.tone || '') + '" data-folder="1"><span class="card-folder-count">' + item.count + ' 项</span><div class="card-folder-big">' + ic('folder', 34, 34) + '</div></div>' +
          '<div class="card-body"><div class="card-name">' + esc(item.name) + '</div><div class="card-meta">' + item.modified + '</div></div>' +
          '<button class="card-more" data-act="more" aria-label="更多操作">' + ic('more-horizontal', 17, 17) + '</button></div>';
      }
      var preview = item.kind === 'image' || item.kind === 'video';
      var inner = preview ? art(item.art) : '<div class="m-doc-thumb ' + item.kind + '" style="height:100%"><div class="m-doc-ic" style="width:52px;height:52px;border-radius:14px;background:#fff;box-shadow:0 4px 10px -4px rgba(16,24,40,.16);color:' + (item.kind === 'pdf' ? '#D9483D' : item.kind === 'xlsx' ? '#17975B' : '#5E6C82') + '">' + ic('file-text', 26, 26) + '</div></div>';
      return '<div class="file-card" data-id="' + item.id + '">' +
        '<div class="card-thumb" data-preview="' + (preview ? (item.kind === 'video' ? 'video' : 'image') : 'none') + '">' + inner +
        (item.kind === 'video' ? '<span class="card-play"><span>' + ic('play', 16, 16) + '</span></span><span class="card-dur">' + item.duration + '</span>' : '') + '</div>' +
        '<div class="card-body"><div class="card-name">' + esc(item.name) + '</div><div class="card-meta">' + esc(item.size) + ' · ' + item.modified.slice(5, 16) + '</div></div>' +
        '<button class="card-more" data-act="more" aria-label="更多操作">' + ic('more-horizontal', 17, 17) + '</button></div>';
    }

    function render() {
      if (!folders.length && !files.length && !state.query.trim()) state.empty = true;
      $('#titleCount').textContent = (state.empty ? 0 : folders.length + files.length) + ' 项';
      if (state.empty) {
        area.className = 'list-card';
        area.innerHTML = '<div class="empty-state"><div class="empty-art">' + emptyFolderArt() + '</div>' +
          '<h3>这个文件夹还是空的</h3><p>把照片、视频或文档拖到这里，或者点击下方按钮上传。也可以先新建一个文件夹来整理内容。</p>' +
          '<div class="empty-actions"><button class="btn btn-primary" data-empty-upload>' + ic('upload', 18, 18) + '上传文件</button>' +
          '<button class="btn btn-secondary" data-empty-new>' + ic('folder-plus', 18, 18) + '新建文件夹</button></div></div>';
        uploadPanel.hidden = true;
        bindArea();
        return;
      }
      var q = state.query.trim().toLowerCase();
      var sf = sortList(folders, 'f').filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) !== -1; });
      var sd = sortList(files, 'd').filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) !== -1; });

      if (!sf.length && !sd.length) {
        area.className = 'list-card';
        area.innerHTML = '<div class="list-empty"><div class="empty-ic">' + ic('search', 22, 22) + '</div>' +
          '<div class="empty-title">没有找到“' + esc(state.query) + '”</div><div class="empty-sub">试试其他关键词，或者清空搜索查看全部文件。</div></div>';
        bindArea();
        return;
      }
      if (state.view === 'grid') {
        area.className = 'files-grid';
        area.innerHTML = sf.map(function (f) { return gridHTML(f, true); }).join('') + sd.map(function (f) { return gridHTML(f, false); }).join('');
      } else {
        area.className = 'list-card';
        area.innerHTML = '<div class="list-head"><div>名称</div><div>大小</div><div>修改时间</div><div class="lh-actions">操作</div></div>' +
          sf.map(function (f) { return rowHTML(f, true); }).join('') + sd.map(function (f) { return rowHTML(f, false); }).join('');
      }
      bindArea();
    }

    function findItem(id) {
      return folders.filter(function (f) { return f.id === id; })[0] || files.filter(function (f) { return f.id === id; })[0];
    }

    function doRename(item) {
      openRename(item, function (newName) {
        item.name = newName;
        render();
        toast('已重命名为「' + newName + '」');
      });
    }
    function doDelete(item) {
      openDelete(item, function () {
        if (item.kind === 'folder') folders = folders.filter(function (f) { return f.id !== item.id; });
        else files = files.filter(function (f) { return f.id !== item.id; });
        render();
        toast('已删除「' + item.name + '」');
      });
    }
    function doMove(item) {
      openMove(item, function (dest) {
        toast('已将「' + item.name + '」移动到「' + dest + '」');
      });
    }
    function doDownload(item) {
      toast('已开始下载「' + item.name + '」（原型演示）');
    }
    function openPreview(kind) {
      window.location.href = kind === 'video' ? 'preview.html?type=video' : 'preview.html';
    }

    function bindArea() {
      $$('[data-empty-upload]', area).forEach(function (b) { b.addEventListener('click', function () { filePicker.click(); }); });
      $$('[data-empty-new]', area).forEach(function (b) { b.addEventListener('click', function () { newFolder(); }); });
      $$('[data-act]', area).forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var holder = btn.closest('[data-id]');
          var item = findItem(holder.getAttribute('data-id'));
          if (!item) return;
          var act = btn.getAttribute('data-act');
          if (act === 'download') return doDownload(item);
          if (act === 'more') {
            openCtxMenu(btn, [
              { icon: 'download', label: '下载', fn: function () { doDownload(item); } },
              { icon: 'edit', label: '重命名', fn: function () { doRename(item); } },
              { icon: 'move', label: '移动到…', fn: function () { doMove(item); } },
              { sep: true },
              { icon: 'trash', label: '删除', danger: true, fn: function () { doDelete(item); } }
            ]);
          }
        });
      });
      $$('[data-preview]', area).forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          var kind = el.getAttribute('data-preview');
          if (kind === 'image' || kind === 'video') openPreview(kind);
        });
      });
      $$('[data-folder]', area).forEach(function (el) {
        el.addEventListener('click', function () {
          var holder = el.closest('[data-id]');
          var item = findItem(holder.getAttribute('data-id'));
          if (item) toast('原型演示：打开文件夹「' + item.name + '」');
        });
      });
    }

    function newFolder() {
      openNewFolder(function (name) {
        folders.unshift({ id: 'f' + Date.now(), name: name, count: 0, modified: '刚刚', ts: Date.now(), tone: '', kind: 'folder' });
        state.empty = false;
        state.query = '';
        searchInput.value = '';
        searchBox.classList.remove('has-value');
        render();
        toast('已创建文件夹「' + name + '」');
      });
    }

    function showUploadPanel() {
      uploadPanel.hidden = false;
    }
    function showDrop() { dropOverlay.hidden = false; }
    function hideDrop() { if (!state.persistDrag) dropOverlay.hidden = true; }

    // 工具栏
    $('#newFolderBtn').addEventListener('click', newFolder);
    $$('[data-upload-trigger]').forEach(function (b) { b.addEventListener('click', function () { filePicker.click(); }); });
    filePicker.addEventListener('change', function () {
      var fs = filePicker.files;
      if (!fs || !fs.length) return;
      state.empty = false;
      state.persistDrag = false;
      dropOverlay.hidden = true;
      var first = $('#upItem1');
      if (first) {
        $('.up-name', first).textContent = fs[0].name;
        var pct = 24;
        $('.up-fill', first).style.width = pct + '%';
        $('.up-status b', first).textContent = pct + '% · 4.6 MB/s';
      }
      showUploadPanel();
      render();
      toast('已添加 ' + fs.length + ' 个文件到上传队列（原型演示）');
      filePicker.value = '';
    });

    // 视图切换
    $$('#viewSeg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.view = b.getAttribute('data-view');
        $$('#viewSeg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        render();
      });
    });
    $$('#viewSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === state.view); });

    // 排序
    sortBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      sortPop.hidden = !sortPop.hidden;
    });
    document.addEventListener('mousedown', function (e) {
      if (!sortPop.hidden && !sortPop.contains(e.target) && !sortBtn.contains(e.target)) sortPop.hidden = true;
    });
    $$('.sort-opt', sortPop).forEach(function (b) {
      b.addEventListener('click', function () {
        state.sort = b.getAttribute('data-sort');
        sortLabel.textContent = b.getAttribute('data-label');
        $$('.sort-opt', sortPop).forEach(function (x) { x.classList.toggle('active', x === b); });
        sortPop.hidden = true;
        render();
      });
    });

    // 搜索
    searchInput.addEventListener('input', function () {
      state.query = searchInput.value;
      searchBox.classList.toggle('has-value', !!state.query);
      if (state.empty && state.query) state.empty = false;
      render();
    });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        searchInput.value = ''; state.query = ''; searchBox.classList.remove('has-value'); render();
      }
    });
    $('#searchClear').addEventListener('click', function () {
      searchInput.value = ''; state.query = ''; searchBox.classList.remove('has-value'); searchInput.focus(); render();
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); searchInput.focus();
      }
    });

    // 上传进度浮层
    $('#upClose').addEventListener('click', function () { uploadPanel.hidden = true; });
    function refreshUpHeader() {
      var n = $$('.up-item', uploadPanel).length;
      $('#upTitle').textContent = '正在上传 ' + n + ' 个文件';
      var foot = $('#upFootCount');
      if (foot) foot.textContent = n + ' 个任务';
      if (n === 0) uploadPanel.hidden = true;
    }
    $$('.up-pause', uploadPanel).forEach(function (b) {
      b.addEventListener('click', function () {
        var paused = b.getAttribute('data-paused') === '1';
        b.setAttribute('data-paused', paused ? '0' : '1');
        b.innerHTML = paused ? ic('pause', 15, 15) : ic('play', 15, 15);
        b.title = paused ? '暂停' : '继续';
      });
    });
    $$('[data-up-cancel]', uploadPanel).forEach(function (b) {
      b.addEventListener('click', function () {
        var item = b.closest('.up-item');
        if (item) item.remove();
        refreshUpHeader();
        toast('已取消上传');
      });
    });
    $('#upPauseAll').addEventListener('click', function () {
      var anyRunning = $$('.up-pause', uploadPanel).some(function (b) { return b.getAttribute('data-paused') !== '1'; });
      $$('.up-pause', uploadPanel).forEach(function (b) {
        b.setAttribute('data-paused', anyRunning ? '1' : '0');
        b.innerHTML = anyRunning ? ic('play', 15, 15) : ic('pause', 15, 15);
      });
      $('#upPauseAll').textContent = anyRunning ? '全部继续' : '全部暂停';
    });

    // 拖拽上传
    var dragDepth = 0;
    function hasFiles(e) {
      return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;
    }
    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth += 1; showDrop();
    });
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    window.addEventListener('dragleave', function (e) {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0 && !state.persistDrag) dropOverlay.hidden = true;
    });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth = 0;
      if (!state.persistDrag) dropOverlay.hidden = true;
      var n = (e.dataTransfer.files || []).length || 1;
      state.empty = false;
      render();
      showUploadPanel();
      toast('已添加 ' + n + ' 个文件到上传队列（原型演示）');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !dropOverlay.hidden) {
        state.persistDrag = false;
        dropOverlay.hidden = true;
      }
    });

    // 初始状态
    if (params.get('state') === 'drag') dropOverlay.hidden = false; else dropOverlay.hidden = true;
    if (state.empty) uploadPanel.hidden = true;
    if (state.view === 'grid') { $('#viewSeg .seg-btn[data-view="grid"]').classList.add('active'); $('#viewSeg .seg-btn[data-view="list"]').classList.remove('active'); }
    render();
  }

  /* ==========================================================================
     桌面端 · 共享剪贴板
     ========================================================================== */
  function clipCardHTML(c, compact) {
    var text = c.url
      ? '<a href="#" onclick="return false">' + esc(c.text) + '</a>'
      : esc(c.text);
    return '<article class="clip-card' + (c.fresh ? ' fresh' : '') + '" data-id="' + c.id + '">' +
      '<div class="clip-text">' + text + '</div>' +
      '<div class="clip-foot"><div class="clip-source">' + ic(c.icon, 16, 16) + '<b>' + esc(c.source) + '</b><span class="sep">·</span><span>' + esc(c.time) + '</span></div>' +
      '<div class="clip-actions"><button class="copy-btn" data-act="copy">' + ic('copy', 14, 14) + '<span>复制</span></button>' +
      '<button class="icon-btn danger" data-act="delete" title="删除" aria-label="删除">' + ic('trash', 16, 16) + '</button></div></div></article>';
  }

  function initClipboardDesktop() {
    var params = new URLSearchParams(location.search);
    var items = params.get('state') === 'empty' ? [] : cloneClip();
    var listEl = $('#clipList');
    var emptyEl = $('#clipEmpty');
    var textarea = $('#clipInput');
    var sendBtn = $('#clipSend');
    var charCount = $('#charCount');

    function render() {
      emptyEl.hidden = items.length !== 0;
      listEl.hidden = items.length === 0;
      $('#clipClearBtn').hidden = items.length === 0;
      $('#clipListCount').textContent = items.length + ' 条';
      $('#tipCount').textContent = items.length + ' / 50 条';
      $$('[data-clip-badge]').forEach(function (el) { el.textContent = items.length; });
      listEl.innerHTML = items.map(function (c) { return clipCardHTML(c); }).join('');
    }

    function updateCount() {
      var n = textarea.value.length;
      charCount.textContent = n + ' / 5000';
      charCount.classList.toggle('over', n > 5000);
    }

    function send() {
      var v = textarea.value.trim();
      if (!v) { toast('先输入或粘贴一段文字', { warn: true }); textarea.focus(); return; }
      if (v.length > 5000) { toast('内容过长，最多 5000 字', { warn: true }); return; }
      items.forEach(function (c) { c.fresh = false; });
      items.unshift({ id: 'c' + Date.now(), text: v, url: /^https?:\/\//i.test(v), time: '刚刚', source: '书房主机', icon: 'monitor', fresh: true });
      if (items.length > 50) items = items.slice(0, 50);
      textarea.value = '';
      updateCount();
      render();
      toast('已发送，其他设备打开剪贴板即可看到');
    }

    sendBtn.addEventListener('click', send);
    textarea.addEventListener('input', updateCount);
    textarea.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); }
    });
    $('#pasteBtn').addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          if (!t) { toast('系统剪贴板里没有文字', { warn: true }); return; }
          textarea.value = t; updateCount(); textarea.focus(); toast('已粘贴系统剪贴板内容');
        }, function () { textarea.focus(); toast('请按 Ctrl + V 粘贴', { warn: true }); });
      } else { textarea.focus(); toast('请按 Ctrl + V 粘贴', { warn: true }); }
    });

    listEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var card = btn.closest('.clip-card');
      var id = card.getAttribute('data-id');
      var item = items.filter(function (c) { return c.id === id; })[0];
      if (!item) return;
      if (btn.getAttribute('data-act') === 'copy') {
        copyText(item.text).then(function () {
          btn.classList.add('copied');
          btn.innerHTML = ic('check', 14, 14) + '<span>已复制</span>';
          toast('已复制到剪贴板');
          setTimeout(function () {
            btn.classList.remove('copied');
            btn.innerHTML = ic('copy', 14, 14) + '<span>复制</span>';
          }, 1700);
        });
      } else if (btn.getAttribute('data-act') === 'delete') {
        items = items.filter(function (c) { return c.id !== id; });
        render();
        toast('已删除这条内容');
      }
    });

    $('#clipClearBtn').addEventListener('click', function () {
      openClearClipboard(function () {
        items = [];
        render();
        toast('剪贴板已清空');
      });
    });

    render();
    updateCount();
  }

  /* ==========================================================================
     登录页（桌面 + 手机）
     ========================================================================== */
  function initLogin(isMobile) {
    var form = $('#loginForm');
    var input = $('#password');
    var field = $('#pwField');
    var toggle = $('#pwToggle');
    var err = $('#pwError');
    var submit = $('#loginSubmit');
    var submitLabel = $('#loginSubmitLabel');
    if (!form) return;
    toggle.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.innerHTML = ic(show ? 'eye-off' : 'eye', 20, 20);
      toggle.setAttribute('aria-label', show ? '隐藏口令' : '显示口令');
      input.focus();
    });
    input.addEventListener('input', function () {
      field.classList.remove('error');
      if (err) err.hidden = true;
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!input.value.trim()) {
        field.classList.add('error');
        if (err) err.hidden = false;
        input.focus();
        return;
      }
      submit.disabled = true;
      submitLabel.textContent = '正在验证口令…';
      setTimeout(function () {
        window.location.href = isMobile ? 'files-mobile.html' : 'files-desktop.html';
      }, 560);
    });
  }

  /* ==========================================================================
     手机端 · 文件管理
     ========================================================================== */
  function initFilesMobile() {
    var params = new URLSearchParams(location.search);
    var folders = [
      { id: 'f1', name: '视频原片', count: 24, tone: '' },
      { id: 'f2', name: '除夕夜', count: 18, tone: 'blue' }
    ];
    var files = DATA.files.slice(0, 6).map(function (f) { return Object.assign({}, f); });
    var folderWrap = $('#mFolders');
    var fileWrap = $('#mFiles');
    var emptyWrap = $('#mFilesEmpty');
    var fab = $('#mFab');
    var sheetHost = $('#mSheetHost');
    var albumInput = $('#albumInput');
    var fileInput = $('#fileInput');
    var uploadBar = $('#mUploadBar');
    var uploadTimer = null;

    function mobileThumb(f) {
      if (f.kind === 'image' || f.kind === 'video') {
        var inner = art(f.art);
        if (f.kind === 'video') {
          return '<a class="m-card-thumb" href="preview-mobile.html?type=video" aria-label="预览 ' + esc(f.name) + '">' + inner +
            '<span class="m-card-play"><span>' + ic('play', 20, 20) + '</span></span><span class="m-card-dur">' + ic('video', 15, 15) + f.duration + '</span></a>';
        }
        return '<a class="m-card-thumb" href="preview-mobile.html" aria-label="预览 ' + esc(f.name) + '">' + inner + '</a>';
      }
      var map = { pdf: ['PDF', 'file-text'], txt: ['TXT', 'file-text'], xlsx: ['XLS', 'file-text'] };
      var m = map[f.kind] || ['FILE', 'file'];
      return '<button class="m-card-thumb m-doc-thumb ' + f.kind + '" data-doc="' + esc(f.name) + '" aria-label="' + esc(f.name) + '"><div class="m-doc-ic">' + ic(m[1], 26, 26) + '</div><span>' + m[0] + ' 文档</span></button>';
    }

    function render(query) {
      var q = (query || '').trim().toLowerCase();
      var fs = folders.filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) !== -1; });
      var ds = files.filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) !== -1; });
      $('#mFolderSection').hidden = fs.length === 0;
      $('#mFileSection').hidden = ds.length === 0;
      folderWrap.innerHTML = fs.map(function (f) {
        return '<button class="m-folder-card ' + f.tone + '" data-folder="' + esc(f.name) + '"><span class="m-folder-ic">' + ic('folder', 24, 24) + '</span>' +
          '<span class="m-folder-info"><span class="m-folder-name">' + esc(f.name) + '</span><span class="m-folder-meta" style="display:block">' + f.count + ' 项</span></span></button>';
      }).join('');
      fileWrap.innerHTML = ds.map(function (f) {
        return '<article class="m-file-card" data-id="' + f.id + '">' + mobileThumb(f) +
          '<button class="m-card-more" data-act="more" aria-label="更多操作">' + ic('more-horizontal', 20, 20) + '</button>' +
          '<div class="m-card-body"><div class="m-card-name">' + esc(f.name) + '</div><div class="m-card-meta">' + esc(f.size) + (f.kind === 'video' ? ' · 02:14' : '') + '</div></div></article>';
      }).join('');
      emptyWrap.hidden = !(q && fs.length === 0 && ds.length === 0);
      if (q && fs.length === 0 && ds.length === 0) {
        emptyWrap.innerHTML = '<div class="m-empty-art">' + emptyFolderArt() + '</div><h3>没有找到“' + esc(query.trim()) + '”</h3><p>换个关键词试试，或者清空搜索查看全部文件。</p>';
      }
    }

    function closeSheet() {
      $$('.m-sheet-backdrop', sheetHost).forEach(function (b) { b.remove(); });
    }

    function openUploadSheet() {
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="上传文件">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">上传到「2026 春节」</div>' +
        '<button class="m-sheet-opt" data-pick="album"><span class="m-opt-ic">' + ic('image', 23, 23) + '</span><span class="m-opt-text"><span class="m-opt-title">从相册选择</span><span class="m-opt-desc">选择手机里的照片或视频，支持多选</span></span>' + ic('chevron-right', 'm-opt-chev', 20) + '</button>' +
        '<button class="m-sheet-opt" data-pick="file"><span class="m-opt-ic teal">' + ic('folder-open', 23, 23) + '</span><span class="m-opt-text"><span class="m-opt-title">选择文件</span><span class="m-opt-desc">浏览手机中的文档、压缩包等其他文件</span></span>' + ic('chevron-right', 'm-opt-chev', 20) + '</button>' +
        '<button class="m-sheet-cancel" data-sheet-close>取消</button></div></div>';
    }

    function showUploadBar(name, pct, speed) {
      pct = pct == null ? 12 : pct;
      $('#mUploadName').textContent = name;
      $('#mUploadStatus').innerHTML = '<b>' + pct + '% · ' + esc(speed || '4.6 MB/s') + '</b>';
      $('#mUploadFill').style.width = pct + '%';
      uploadBar.hidden = false;
      clearInterval(uploadTimer);
      var cur = pct;
      uploadTimer = setInterval(function () {
        cur = Math.min(96, cur + 3);
        $('#mUploadFill').style.width = cur + '%';
        $('#mUploadStatus').innerHTML = '<b>' + cur + '% · ' + esc(speed || '4.6 MB/s') + '</b>';
        if (cur >= 96) clearInterval(uploadTimer);
      }, 900);
    }

    function openMoreSheet(f) {
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="文件操作">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">' + esc(f.name) + '</div>' +
        '<button class="m-sheet-opt" data-mact="download"><span class="m-opt-ic">' + ic('download', 22, 22) + '</span><span class="m-opt-text"><span class="m-opt-title">下载到本机</span><span class="m-opt-desc">保存原始文件到当前设备</span></span></button>' +
        '<button class="m-sheet-opt" data-mact="rename"><span class="m-opt-ic teal">' + ic('edit', 22, 22) + '</span><span class="m-opt-text"><span class="m-opt-title">重命名</span><span class="m-opt-desc">修改文件名称，扩展名保持不变</span></span></button>' +
        '<button class="m-sheet-opt" data-mact="move"><span class="m-opt-ic amber">' + ic('move', 22, 22) + '</span><span class="m-opt-text"><span class="m-opt-title">移动到…</span><span class="m-opt-desc">选择另一个文件夹存放</span></span></button>' +
        '<button class="m-sheet-opt danger" data-mact="delete"><span class="m-opt-ic danger">' + ic('trash', 22, 22) + '</span><span class="m-opt-text"><span class="m-opt-title">删除</span><span class="m-opt-desc">从存储电脑上彻底删除</span></span></button>' +
        '<button class="m-sheet-cancel" data-sheet-close>取消</button></div></div>';
      sheetHost._ctx = { type: 'more', file: f };
    }

    function openRenameSheet(f) {
      var parts = splitExt(f.name);
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="重命名">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">重命名</div><div class="mm-sheet-body">' +
        '<label class="m-field-label" for="mRenameInput">新名称</label><input class="m-input" id="mRenameInput" type="text" value="' + esc(parts.base) + '" autocomplete="off">' +
        (parts.ext ? '<div class="mm-hint">' + ic('info', 15, 15) + '<span>扩展名 ' + esc(parts.ext) + ' 将自动保留</span></div>' : '') +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-sheet-close>取消</button><button class="m-btn m-btn-primary" id="mRenameSave">保存</button></div>' +
        '</div></div></div>';
      sheetHost._ctx = { type: 'rename', file: f, ext: parts.ext };
      setTimeout(function () { var inp = $('#mRenameInput'); if (inp) { inp.focus(); inp.select(); } }, 60);
    }

    function openDeleteSheet(f) {
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="删除确认">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">删除“' + esc(f.name) + '”？</div><div class="mm-sheet-body">' +
        '<div class="mm-note">' + ic('alert-triangle', 18, 18) + '<span>文件将从存储电脑上彻底删除，其他设备也会同步移除，此操作不可撤销。</span></div>' +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-sheet-close>取消</button><button class="m-btn m-btn-danger" id="mDeleteConfirm">删除文件</button></div>' +
        '</div></div></div>';
      sheetHost._ctx = { type: 'delete', file: f };
    }

    function openMoveSheet(f) {
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="移动到">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">移动到…</div>' +
        ['装修图纸', '工作资料', '待整理', '全部文件'].map(function (n) {
          return '<button class="m-sheet-opt" data-mdest="' + esc(n) + '"><span class="m-opt-ic amber">' + ic('folder', 22, 22) + '</span><span class="m-opt-text"><span class="m-opt-title">' + esc(n) + '</span></span>' + ic('chevron-right', 'm-opt-chev', 20) + '</button>';
        }).join('') +
        '<button class="m-sheet-cancel" data-sheet-close>取消</button></div></div>';
      sheetHost._ctx = { type: 'move', file: f };
    }

    // 事件
    fab.addEventListener('click', openUploadSheet);
    albumInput.addEventListener('change', function () {
      if (!albumInput.files || !albumInput.files.length) return;
      closeSheet();
      showUploadBar(albumInput.files[0].name, 8, '3.2 MB/s');
      toast('已从相册选择 ' + albumInput.files.length + ' 项（原型演示）');
      albumInput.value = '';
    });
    fileInput.addEventListener('change', function () {
      if (!fileInput.files || !fileInput.files.length) return;
      closeSheet();
      showUploadBar(fileInput.files[0].name, 8, '4.1 MB/s');
      toast('已选择 ' + fileInput.files.length + ' 个文件（原型演示）');
      fileInput.value = '';
    });
    $('#mUploadClose').addEventListener('click', function () { uploadBar.hidden = true; clearInterval(uploadTimer); });

    sheetHost.addEventListener('click', function (e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-sheet-backdrop')) { closeSheet(); return; }
      var close = t.closest && t.closest('[data-sheet-close]');
      if (close) { closeSheet(); return; }
      var pick = t.closest && t.closest('[data-pick]');
      if (pick) {
        if (pick.getAttribute('data-pick') === 'album') albumInput.click(); else fileInput.click();
        return;
      }
      var mact = t.closest && t.closest('[data-mact]');
      if (mact) {
        var f = sheetHost._ctx && sheetHost._ctx.file;
        var act = mact.getAttribute('data-mact');
        if (act === 'download') { closeSheet(); toast('已开始下载「' + f.name + '」（原型演示）'); }
        else if (act === 'rename') openRenameSheet(f);
        else if (act === 'move') openMoveSheet(f);
        else if (act === 'delete') openDeleteSheet(f);
        return;
      }
      var dest = t.closest && t.closest('[data-mdest]');
      if (dest) {
        var file = sheetHost._ctx.file;
        var d = dest.getAttribute('data-mdest');
        closeSheet();
        toast('已将「' + file.name + '」移动到「' + d + '」');
        return;
      }
      if (t.id === 'mRenameSave') {
        var ctx = sheetHost._ctx;
        var val = $('#mRenameInput').value.trim();
        if (!val) { $('#mRenameInput').style.borderColor = '#D92D20'; return; }
        ctx.file.name = val + ctx.ext;
        closeSheet();
        render($('#mSearchInput').value);
        toast('已重命名为「' + ctx.file.name + '」');
        return;
      }
      if (t.id === 'mDeleteConfirm') {
        var df = sheetHost._ctx.file;
        closeSheet();
        files = files.filter(function (x) { return x.id !== df.id; });
        render($('#mSearchInput').value);
        toast('已删除「' + df.name + '」');
      }
    });

    folderWrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-folder]');
      if (b) toast('原型演示：打开文件夹「' + b.getAttribute('data-folder') + '」');
    });
    fileWrap.addEventListener('click', function (e) {
      var doc = e.target.closest('[data-doc]');
      if (doc) { toast('原型演示：文档预览为下一轮功能'); return; }
      var more = e.target.closest('[data-act="more"]');
      if (more) {
        e.preventDefault();
        var card = more.closest('.m-file-card');
        var f = files.filter(function (x) { return x.id === card.getAttribute('data-id'); })[0];
        if (f) openMoreSheet(f);
      }
    });

    var mSearch = $('#mSearchInput');
    var mSearchBox = $('#mSearchBox');
    mSearch.addEventListener('input', function () {
      mSearchBox.classList.toggle('has-value', !!mSearch.value);
      render(mSearch.value);
    });
    $('#mSearchClear').addEventListener('click', function () {
      mSearch.value = ''; mSearchBox.classList.remove('has-value'); render(''); mSearch.focus();
    });

    render('');
    if (params.get('sheet') === '1') openUploadSheet();
    if (params.get('upload') === '1') {
      uploadBar.hidden = false;
      $('#mUploadName').textContent = 'VID_20260115.mp4';
      $('#mUploadStatus').innerHTML = '<b>42% · 3.2 MB/s</b>';
      $('#mUploadFill').style.width = '42%';
    }
  }

  /* ==========================================================================
     手机端 · 共享剪贴板
     ========================================================================== */
  function initClipboardMobile() {
    var params = new URLSearchParams(location.search);
    var items = params.get('state') === 'empty' ? [] : cloneClip();
    var listEl = $('#mClipList');
    var emptyEl = $('#mClipEmpty');
    var textarea = $('#mClipInput');
    var sheetHost = $('#mSheetHost');

    function closeSheet() { $$('.m-sheet-backdrop', sheetHost).forEach(function (b) { b.remove(); }); }

    function render() {
      emptyEl.hidden = items.length !== 0;
      listEl.hidden = items.length === 0;
      $('#mClipClear').hidden = items.length === 0;
      $('#mClipCount').textContent = items.length + ' 条';
      var navBadge = $('#mNavBadge');
      if (navBadge) { navBadge.textContent = items.length; navBadge.hidden = items.length === 0; }
      listEl.innerHTML = items.map(function (c) {
        var text = c.url ? '<a href="#" onclick="return false">' + esc(c.text) + '</a>' : esc(c.text);
        return '<article class="m-clip-card' + (c.fresh ? ' fresh' : '') + '" data-id="' + c.id + '">' +
          '<div class="m-clip-text">' + text + '</div>' +
          '<div class="m-clip-foot"><div class="m-clip-source">' + ic(c.icon, 16, 16) + '<b>' + esc(c.source) + '</b><span class="sep">·</span><span>' + esc(c.time) + '</span></div>' +
          '<div class="m-clip-actions"><button class="m-copy-btn" data-act="copy">' + ic('copy', 17, 17) + '<span>复制</span></button>' +
          '<button class="m-del-btn" data-act="delete" aria-label="删除">' + ic('trash', 19, 19) + '</button></div></div></article>';
      }).join('');
    }

    function send() {
      var v = textarea.value.trim();
      if (!v) { toast('先输入或粘贴一段文字', { warn: true }); textarea.focus(); return; }
      if (v.length > 5000) { toast('内容过长，最多 5000 字', { warn: true }); return; }
      items.forEach(function (c) { c.fresh = false; });
      items.unshift({ id: 'c' + Date.now(), text: v, url: /^https?:\/\//i.test(v), time: '刚刚', source: '书房主机', icon: 'monitor', fresh: true });
      if (items.length > 50) items = items.slice(0, 50);
      textarea.value = '';
      render();
      toast('已发送，其他设备打开剪贴板即可看到');
    }

    $('#mSend').addEventListener('click', send);
    $('#mPaste').addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          if (!t) { toast('系统剪贴板里没有文字', { warn: true }); return; }
          textarea.value = t; textarea.focus(); toast('已粘贴系统剪贴板内容');
        }, function () { textarea.focus(); toast('请长按输入框粘贴', { warn: true }); });
      } else { textarea.focus(); toast('请长按输入框粘贴', { warn: true }); }
    });

    listEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var id = btn.closest('.m-clip-card').getAttribute('data-id');
      var item = items.filter(function (c) { return c.id === id; })[0];
      if (!item) return;
      if (btn.getAttribute('data-act') === 'copy') {
        copyText(item.text).then(function () {
          btn.classList.add('copied');
          btn.innerHTML = ic('check', 17, 17) + '<span>已复制</span>';
          toast('已复制到剪贴板');
          setTimeout(function () {
            btn.classList.remove('copied');
            btn.innerHTML = ic('copy', 17, 17) + '<span>复制</span>';
          }, 1700);
        });
      } else {
        items = items.filter(function (c) { return c.id !== id; });
        render();
        toast('已删除这条内容');
      }
    });

    $('#mClipClear').addEventListener('click', function () {
      sheetHost.innerHTML = '<div class="m-sheet-backdrop" data-sheet-backdrop><div class="m-sheet" role="dialog" aria-modal="true" aria-label="清空全部">' +
        '<div class="m-sheet-grip"></div><div class="m-sheet-title">清空全部内容？</div><div class="mm-sheet-body">' +
        '<div class="mm-note">' + ic('alert-triangle', 18, 18) + '<span>所有设备都会立刻看不到这些文字，清空后无法恢复。如果还有需要保留的文字，请先复制到别处。</span></div>' +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-sheet-close>取消</button><button class="m-btn m-btn-danger" id="mClearConfirm">清空全部</button></div>' +
        '</div></div></div>';
    });
    sheetHost.addEventListener('click', function (e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-sheet-backdrop')) { closeSheet(); return; }
      if (t.closest && t.closest('[data-sheet-close]')) { closeSheet(); return; }
      if (t.id === 'mClearConfirm') {
        closeSheet(); items = []; render(); toast('剪贴板已清空');
      }
    });

    render();
  }

  /* ==========================================================================
     预览灯箱（桌面端）
     ========================================================================== */
  var PREVIEW_ITEMS = [
    { art: 'dusk', name: 'IMG_2043.HEIC', kind: 'image' },
    { art: 'lake', name: 'IMG_2044.HEIC', kind: 'image' },
    { art: 'fireworks', name: 'VID_20260115.mp4', kind: 'video' },
    { art: 'living', name: '客厅效果图.jpg', kind: 'image' },
    { art: 'blossom', name: 'IMG_2046.HEIC', kind: 'image' },
    { art: 'dusk', name: 'IMG_2047.HEIC', kind: 'image' },
    { art: 'lake', name: 'IMG_2048.HEIC', kind: 'image' },
    { art: 'living', name: 'IMG_2049.HEIC', kind: 'image' }
  ];

  function initPreviewDesktop() {
    var params = new URLSearchParams(location.search);
    var isVideo = params.get('type') === 'video';
    var idx = isVideo ? 2 : 0;
    var heroArt = $('#pvHeroArt');
    var hero = $('#pvHero');
    var counter = $('#pvCounter');
    var playBtn = $('#pvPlay');
    var strip = $('#pvStrip');
    var nameEl = $('#pvName');
    var metaEl = $('#pvMeta');
    var fileIc = $('#pvFileIc');
    var videoUI = $('#pvVideoUI');
    var shade = $('#pvVideoShade');

    function renderStrip() {
      strip.innerHTML = PREVIEW_ITEMS.map(function (it, i) {
        return '<button class="pv-thumb' + (i === idx ? ' active' : '') + '" data-i="' + i + '" aria-label="' + esc(it.name) + '">' + art(it.art) +
          (it.kind === 'video' ? '<span class="pt-play"><span>' + ic('play', 11, 11) + '</span></span>' : '') + '</button>';
      }).join('');
    }
    function render() {
      var it = PREVIEW_ITEMS[idx];
      heroArt.innerHTML = art(it.art);
      var video = it.kind === 'video';
      playBtn.hidden = !video;
      videoUI.hidden = !video;
      shade.hidden = !video;
      counter.hidden = video;
      counter.innerHTML = (idx + 1) + '<span>/ 12</span>';
      nameEl.textContent = it.name;
      if (video) {
        metaEl.textContent = 'MP4 视频 · 1.24 GB · 02:14 · 2026年2月20日 22:05';
        fileIc.innerHTML = ic('video', 20, 20);
      } else if (it.name === '客厅效果图.jpg') {
        metaEl.textContent = 'JPG 图片 · 2.6 MB · 2560 × 1440 · 2026年2月19日 15:28';
        fileIc.innerHTML = ic('image', 20, 20);
      } else {
        metaEl.textContent = 'HEIC 图片 · ' + (idx === 1 ? '5.1 MB' : '4.8 MB') + ' · 4032 × 3024 · 2026年2月21日 09:42';
        fileIc.innerHTML = ic('image', 20, 20);
      }
      renderStrip();
    }
    strip.addEventListener('click', function (e) {
      var b = e.target.closest('.pv-thumb');
      if (!b) return;
      idx = parseInt(b.getAttribute('data-i'), 10);
      render();
    });
    $('#pvPrev').addEventListener('click', function () { idx = (idx + PREVIEW_ITEMS.length - 1) % PREVIEW_ITEMS.length; render(); });
    $('#pvNext').addEventListener('click', function () { idx = (idx + 1) % PREVIEW_ITEMS.length; render(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') $('#pvPrev').click();
      else if (e.key === 'ArrowRight') $('#pvNext').click();
      else if (e.key === 'Escape') window.location.href = 'files-desktop.html';
    });
    playBtn.addEventListener('click', function () {
      var playing = playBtn.getAttribute('data-playing') === '1';
      playBtn.setAttribute('data-playing', playing ? '0' : '1');
      playBtn.innerHTML = ic(playing ? 'play' : 'pause', 36, 36);
      playBtn.style.opacity = playing ? '1' : '0';
      if (playing) playBtn.style.pointerEvents = 'auto';
      else {
        playBtn.style.pointerEvents = 'none';
        setTimeout(function () {
          if (playBtn.getAttribute('data-playing') === '1') { playBtn.style.opacity = '0.92'; playBtn.style.pointerEvents = 'auto'; }
        }, 1600);
      }
    });
    $$('[data-pv-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-pv-act');
        var it = PREVIEW_ITEMS[idx];
        if (act === 'download') toast('已开始下载「' + it.name + '」（原型演示）');
        else if (act === 'delete') toast('原型演示：删除「' + it.name + '」需确认');
        else if (act === 'zoom') toast('原型演示：点击图片可放大查看');
        else if (act === 'rotate') toast('原型演示：已顺时针旋转 90°');
      });
    });
    var heroClick = function () { if (PREVIEW_ITEMS[idx].kind !== 'video') toast('原型演示：双击可 1:1 查看原图'); };
    hero.addEventListener('dblclick', heroClick);
    render();
  }

  /* ==========================================================================
     预览灯箱（手机端）
     ========================================================================== */
  function initPreviewMobile() {
    var params = new URLSearchParams(location.search);
    var items = PREVIEW_ITEMS.slice(0, 6);
    var idx = params.get('type') === 'video' ? 2 : 0;
    var heroWrap = $('#mpvHero');
    var strip = $('#mpvStrip');
    var nameEl = $('#mpvName');
    var idxEl = $('#mpvIndex');
    var metaEl = $('#mpvMeta');
    function render() {
      var it = items[idx];
      heroWrap.innerHTML = art(it.art) +
        (it.kind === 'video' ? '<button class="m-pv-play" aria-label="播放">' + ic('play', 28, 28) + '</button>' : '');
      nameEl.textContent = it.name;
      idxEl.textContent = (idx + 1) + ' / 12';
      metaEl.textContent = it.kind === 'video' ? 'MP4 视频 · 1.24 GB · 02:14' : 'HEIC 图片 · 4.8 MB · 4032 × 3024';
      strip.innerHTML = items.map(function (x, i) {
        return '<button class="m-pv-thumb' + (i === idx ? ' active' : '') + '" data-i="' + i + '" aria-label="' + esc(x.name) + '">' + art(x.art) + '</button>';
      }).join('');
      var active = $('.m-pv-thumb.active', strip);
      if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    strip.addEventListener('click', function (e) {
      var b = e.target.closest('.m-pv-thumb');
      if (!b) return;
      idx = parseInt(b.getAttribute('data-i'), 10);
      render();
    });
    $('#mpvPrev').addEventListener('click', function () { idx = (idx + items.length - 1) % items.length; render(); });
    $('#mpvNext').addEventListener('click', function () { idx = (idx + 1) % items.length; render(); });
    heroWrap.addEventListener('click', function (e) {
      var p = e.target.closest('.m-pv-play');
      if (p) toast('原型演示：开始播放视频');
    });
    $$('[data-mpv-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-mpv-act');
        if (act === 'download') toast('已开始下载「' + items[idx].name + '」（原型演示）');
        else if (act === 'delete') toast('原型演示：删除需二次确认');
        else if (act === 'share') toast('原型演示：系统分享面板');
      });
    });
    render();
  }

  /* ==========================================================================
     手机端弹窗示例页（iframe 背景 + 底部弹层）
     ========================================================================== */
  function initMobileModals() {
    var params = new URLSearchParams(location.search);
    var type = params.get('type') || 'new-folder';
    var host = $('#mmHost');
    var html = '';
    if (type === 'delete') {
      html = '<div class="m-sheet" role="dialog" aria-modal="true" aria-label="删除确认"><div class="m-sheet-grip"></div><div class="m-sheet-title">删除“IMG_2043.HEIC”？</div><div class="mm-sheet-body">' +
        '<div class="mm-note">' + ic('alert-triangle', 18, 18) + '<span>文件将从存储电脑上彻底删除，其他设备也会同步移除，此操作不可撤销。</span></div>' +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-mm-close>取消</button><button class="m-btn m-btn-danger" id="mmConfirm">删除文件</button></div></div></div>';
    } else if (type === 'rename') {
      html = '<div class="m-sheet" role="dialog" aria-modal="true" aria-label="重命名"><div class="m-sheet-grip"></div><div class="m-sheet-title">重命名</div><div class="mm-sheet-body">' +
        '<label class="m-field-label" for="mmInput">新名称</label><input class="m-input" id="mmInput" type="text" value="IMG_2043" autocomplete="off">' +
        '<div class="mm-hint">' + ic('info', 15, 15) + '<span>扩展名 .HEIC 将自动保留</span></div>' +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-mm-close>取消</button><button class="m-btn m-btn-primary" id="mmConfirm">保存</button></div></div></div>';
    } else {
      html = '<div class="m-sheet" role="dialog" aria-modal="true" aria-label="新建文件夹"><div class="m-sheet-grip"></div><div class="m-sheet-title">新建文件夹</div><div class="mm-sheet-body">' +
        '<div class="mm-quote"><span class="m-opt-ic">' + ic('folder', 22, 22) + '</span><div><b>位置</b><small>全部文件 / 照片 / 2026 春节</small></div></div>' +
        '<label class="m-field-label" for="mmInput">文件夹名称</label><input class="m-input" id="mmInput" type="text" value="年夜饭照片" placeholder="例如：年夜饭照片" autocomplete="off">' +
        '<div class="mm-hint">' + ic('info', 15, 15) + '<span>名称不能包含 \\ / : * ? &quot; &lt; &gt; |</span></div>' +
        '<div class="m-sheet-btns"><button class="m-btn m-btn-secondary" data-mm-close>取消</button><button class="m-btn m-btn-primary" id="mmConfirm">创建</button></div></div></div>';
    }
    host.innerHTML = '<div class="mm-overlay" data-mm-backdrop>' + html + '</div>';
    host.addEventListener('click', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-mm-backdrop') || (e.target.closest && e.target.closest('[data-mm-close]'))) {
        window.location.href = 'files-mobile.html';
      }
      if (e.target.id === 'mmConfirm') {
        toast(type === 'delete' ? '已删除「IMG_2043.HEIC」' : type === 'rename' ? '已重命名为「IMG_2043」' : '已创建文件夹「年夜饭照片」');
        setTimeout(function () { window.location.href = 'files-mobile.html'; }, 650);
      }
    });
    var inp = $('#mmInput');
    if (inp) setTimeout(function () { inp.focus(); inp.select(); }, 80);
  }

  /* ==========================================================================
     启动
     ========================================================================== */
  function boot() {
    // 演示占位入口（顶栏设备、侧栏快捷文件夹、设置等）
    document.addEventListener('click', function (e) {
      var d = e.target.closest && e.target.closest('[data-demo]');
      if (!d) return;
      e.preventDefault();
      toast(d.getAttribute('data-demo'));
    });
    var page = document.body.getAttribute('data-page');
    if (page === 'files-desktop') initFilesDesktop();
    else if (page === 'clipboard-desktop') initClipboardDesktop();
    else if (page === 'login') initLogin(false);
    else if (page === 'login-mobile') initLogin(true);
    else if (page === 'files-mobile') initFilesMobile();
    else if (page === 'clipboard-mobile') initClipboardMobile();
    else if (page === 'preview') initPreviewDesktop();
    else if (page === 'preview-mobile') initPreviewMobile();
    else if (page === 'modals-mobile') initMobileModals();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.FN = { toast: toast, copyText: copyText, art: art, icon: ic, DATA: DATA, CLIP_SEED: CLIP_SEED, emptyFolderArt: emptyFolderArt, emptyClipArt: emptyClipArt };
})();
