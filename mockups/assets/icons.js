/* FileNet UI 原型 · 内联 SVG 图标库（无外部依赖） */
(function () {
  'use strict';

  var P = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4-4"/>',
    clipboard: '<rect x="8" y="3.5" width="8" height="4" rx="1.6"/><path d="M16 5.5h1.5A2.5 2.5 0 0 1 20 8v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19V8a2.5 2.5 0 0 1 2.5-2.5H8"/><path d="M8.5 12h7M8.5 16h4.5"/>',
    sliders: '<path d="M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/>',
    settings: '<path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01A1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.95Z"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-up': '<path d="m6 15 6-6 6 6"/>',
    'chevron-right': '<path d="m9 6 6 6-6 6"/>',
    'chevron-left': '<path d="m15 6-6 6 6 6"/>',
    'arrow-left': '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    'arrow-up-right': '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.9a2 2 0 0 1 1.6.8l1.1 1.45a1 1 0 0 0 .8.4h5.6A2.5 2.5 0 0 1 21 10.15V17.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
    'folder-plus': '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.9a2 2 0 0 1 1.6.8l1.1 1.45a1 1 0 0 0 .8.4h5.6A2.5 2.5 0 0 1 21 10.15V17.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 11.5v5M9.5 14h5"/>',
    'folder-open': '<path d="M3 8V6.5A2.5 2.5 0 0 1 5.5 4h3.4a2 2 0 0 1 1.6.8L11.6 6H17a2.5 2.5 0 0 1 2.5 2.5V10"/><path d="M4.2 11.2A1.8 1.8 0 0 1 6 10h14.5a1.5 1.5 0 0 1 1.46 1.86l-1.6 6.6A2.5 2.5 0 0 1 17.93 20H5.5A2.5 2.5 0 0 1 3 17.5v-5.3c0-.4.4-.8.9-1Z"/>',
    move: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.9a2 2 0 0 1 1.6.8l1.1 1.45a1 1 0 0 0 .8.4h5.6A2.5 2.5 0 0 1 21 10.15V17.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M9 14h6M12.8 11.5 15.3 14l-2.5 2.5"/>',
    upload: '<path d="M12 16V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    'cloud-upload': '<path d="M7.2 18.5a4.7 4.7 0 0 1-.7-9.35A6.3 6.3 0 0 1 18.9 9a4.8 4.8 0 0 1-.5 9.5"/><path d="M12 12.5V21"/><path d="m8.8 15.7 3.2-3.2 3.2 3.2"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
    'more-horizontal': '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    'more-vertical': '<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><circle cx="4.2" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="17.5" r="1" fill="currentColor" stroke="none"/>',
    sort: '<path d="M7 4.5v15M7 19.5l-3.2-3.2M7 19.5l3.2-3.2"/><path d="M17 19.5v-15M17 4.5l-3.2 3.2M17 4.5l3.2 3.2"/>',
    edit: '<path d="M4 20h4.2L19 9.2a2.1 2.1 0 0 0-3-3L5.3 16.8 4 20Z"/><path d="m14.5 7.5 3 3"/>',
    trash: '<path d="M4 7h16"/><path d="M9.5 7V5.3A1.3 1.3 0 0 1 10.8 4h2.4a1.3 1.3 0 0 1 1.3 1.3V7"/><path d="m6.3 7 .7 11.2a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L17.7 7"/><path d="M10 11v5.2M14 11v5.2"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6"/><path d="M5.5 15.5h-.7A1.8 1.8 0 0 1 3 13.7V5.8A1.8 1.8 0 0 1 4.8 4h7.9a1.8 1.8 0 0 1 1.8 1.8v.7"/>',
    paste: '<rect x="7.5" y="4" width="9" height="3.5" rx="1.5"/><path d="M16.5 5.7h1A2.5 2.5 0 0 1 20 8.2V19a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19V8.2a2.5 2.5 0 0 1 2.5-2.5h1"/><path d="M9 13h6M9 17h3.5"/>',
    send: '<path d="M20.5 3.5 3.8 10.2a.7.7 0 0 0 .05 1.3l6.7 2.3a.8.8 0 0 1 .5.5l2.3 6.7a.7.7 0 0 0 1.3.05L21.3 4.3a.6.6 0 0 0-.8-.8Z"/><path d="m11 12.8 4.8-4.8"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="m4 17 4.8-4.6a1.5 1.5 0 0 1 2 0l3.2 3 1.8-1.7a1.5 1.5 0 0 1 2 0l3.2 3"/>',
    video: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="m10.2 9.3 4.5 2.7-4.5 2.7z" fill="currentColor" stroke="none"/>',
    'file-text': '<path d="M6.5 3.5h7l4.5 4.5v11A2 2 0 0 1 16 21H6.5a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z"/><path d="M13.5 3.5V8H18"/><path d="M8.5 12.5h6M8.5 16h4"/>',
    file: '<path d="M6.5 3.5h7l4.5 4.5v11A2 2 0 0 1 16 21H6.5a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z"/><path d="M13.5 3.5V8H18"/>',
    play: '<path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="7" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M4 4l16 16"/><path d="M9.9 6A9.8 9.8 0 0 1 12 5.7c6 0 9.5 6.3 9.5 6.3a17.4 17.4 0 0 1-2.7 3.6M14.1 14.2a3 3 0 0 1-4.2-4.2"/><path d="M6.3 7.5A17 17 0 0 0 2.5 12S6 18.3 12 18.3a9.6 9.6 0 0 0 3.6-.7"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.8"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>',
    smartphone: '<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
    tablet: '<rect x="4" y="3" width="16" height="18" rx="2.8"/><path d="M10.5 17.8h3"/>',
    monitor: '<rect x="2.8" y="4" width="18.4" height="12.5" rx="2.5"/><path d="M8.5 20.5h7M12 16.5v4"/>',
    laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="2"/><path d="M2.5 19h19l-1.2-2.2a1 1 0 0 0-.9-.5H4.6a1 1 0 0 0-.9.5z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.8h.01"/>',
    clock: '<circle cx="12" cy="12" r="8.8"/><path d="M12 7.2V12l3.2 2"/>',
    shield: '<path d="M12 3 4.8 5.8v5.5c0 4.4 3 8.1 7.2 9.6 4.2-1.5 7.2-5.2 7.2-9.6V5.8z"/><path d="m9 12 2.1 2.1 4-4.1"/>',
    'alert-triangle': '<path d="M10.3 4.3 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.3a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4M12 16.6h.01"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8.2 12.2 2.6 2.6 5-5.2"/>',
    'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    wifi: '<path d="M3.5 9.5a12.5 12.5 0 0 1 17 0M6.5 13a8 8 0 0 1 11 0M9.6 16.3a3.6 3.6 0 0 1 4.8 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/>',
    link: '<path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4"/>',
    sparkles: '<path d="m12 3 1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7z"/><path d="m18.5 15 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    fullscreen: '<path d="M8.5 4H4v4.5M15.5 4H20v4.5M8.5 20H4v-4.5M15.5 20H20v-4.5"/>',
    volume: '<path d="M4 9.5h3l4.5-3.8v12.6L7 14.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    'zoom-in': '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4-4M11 8.2v5.6M8.2 11h5.6"/>',
    rotate: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4"/>',
    'rotate-ccw': '<path d="M4 11a8 8 0 1 1 2.3 5.7"/><path d="M4 4.5V11h6.5"/>',
    home: '<path d="m3.5 11 8.5-7 8.5 7"/><path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5"/><path d="M9.5 20.5v-5.5h5v5.5"/>',
    inbox: '<path d="M4 13.5 6.2 5.8A2 2 0 0 1 8.1 4.4h7.8a2 2 0 0 1 1.9 1.4L20 13.5v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13.5h4.5l1 2h5l1-2H20"/>',
    'file-type': '<path d="M6.5 3.5h7l4.5 4.5v11A2 2 0 0 1 16 21H6.5a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z"/><path d="M13.5 3.5V8H18"/>',
    keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6 9.5h.01M9.5 9.5h.01M13 9.5h.01M16.5 9.5h.01M7.5 14.5h9"/>',
    'panel-left': '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    'log-out': '<path d="M9.5 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h3"/><path d="M15 8l4 4-4 4M19 12H9"/>',
    bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 6 2.3 6.8 2.3 6.8H3.7S6 15.5 6 9.5Z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>',
    'hard-drive': '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15.5h.01M11 15.5h6"/><path d="M3.5 12h17"/>',
    type: '<path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2-.8 2-1.8 0-.7-.3-1.1-.3-1.7 0-1 .8-1.8 1.8-1.8h1.7a3.3 3.3 0 0 0 3.3-3.3c0-4.6-3.8-8.4-8.5-8.4Z"/><circle cx="7.8" cy="11.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.3" cy="7.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>',
    layers: '<path d="m12 3.5 9 4.7-9 4.7-9-4.7z"/><path d="m3 12.3 9 4.7 9-4.7"/><path d="m3 16.3 9 4.7 9-4.7"/>',
    mouse: '<rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 7v3.5"/>',
    'touch': '<path d="M9 11V6.5a2 2 0 1 1 4 0V11"/><path d="M13 10.5v-1a1.8 1.8 0 1 1 3.6 0V14"/><path d="M16.6 12.5a1.8 1.8 0 1 1 3.6 0v2.8c0 3.4-2.4 5.7-5.8 5.7h-1.6a5 5 0 0 1-4-2l-2.5-3.6a1.8 1.8 0 0 1 2.8-2.2L9 14.5"/>'
  };

  var counter = 0;

  function icon(name, cls, size) {
    if (typeof cls === 'number') { size = cls; cls = ''; }
    var body = P[name] || P.file;
    var s = size || 20;
    return '<svg class="ic ' + (cls || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  function logoMark(size) {
    var s = size || 36;
    var id = 'lg' + (++counter);
    return '<svg class="logo-mark" width="' + s + '" height="' + s + '" viewBox="0 0 40 40" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse"><stop stop-color="#3B8CFF"/><stop offset="0.55" stop-color="#1F70F2"/><stop offset="1" stop-color="#11B5C4"/></linearGradient></defs>' +
      '<rect width="40" height="40" rx="11.5" fill="url(#' + id + ')"/>' +
      '<path d="M12.2 10.6h14.4a2 2 0 0 1 0 4H17.4v3.2h6.4a2 2 0 0 1 0 4h-6.4v5.6a2.2 2.2 0 0 1-4.4 0V12.4a1.8 1.8 0 0 1 1.2-1.8Z" fill="#fff" fill-opacity="0.96"/>' +
      '<circle cx="27.6" cy="27.4" r="3.1" fill="#fff" fill-opacity="0.92"/>' +
      '</svg>';
  }

  window.icon = icon;
  window.logoMark = logoMark;
  window.FileNetIcons = P;

  /* 把 HTML 里的 <i data-ic="search" data-size="18" data-cls="x"></i> 自动替换为内联 SVG */
  document.addEventListener('DOMContentLoaded', function () {
    var slots = document.querySelectorAll('[data-ic]');
    for (var i = 0; i < slots.length; i++) {
      var el = slots[i];
      el.outerHTML = icon(el.getAttribute('data-ic'), el.getAttribute('data-cls') || '', parseInt(el.getAttribute('data-size') || '20', 10));
    }
    var marks = document.querySelectorAll('[data-logo]');
    for (var j = 0; j < marks.length; j++) {
      var m = marks[j];
      m.outerHTML = logoMark(parseInt(m.getAttribute('data-logo') || '36', 10));
    }
  });
})();
