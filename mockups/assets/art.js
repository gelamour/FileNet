/* FileNet UI 原型 · 内联 SVG 场景插画（用于照片 / 视频缩略图占位，不依赖外网图片） */
(function () {
  'use strict';

  var seq = 0;
  function uid() { seq += 1; return 'art' + seq + '-'; }

  function svg(p, inner, label) {
    return '<svg class="art-svg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + (label || '示例图片') + '">' + inner + '</svg>';
  }

  function lantern(x, y, s, p, glow) {
    s = s || 1;
    var g = '';
    if (glow !== false) {
      g = '<circle cx="' + x + '" cy="' + (y + 4 * s) + '" r="' + 46 * s + '" fill="url(#' + p + 'lglow)"/>';
    }
    return g +
      '<line x1="' + x + '" y1="' + (y - 24 * s) + '" x2="' + x + '" y2="' + (y - 15 * s) + '" stroke="#2A2148" stroke-width="' + 2.2 * s + '"/>' +
      '<rect x="' + (x - 9 * s) + '" y="' + (y - 17 * s) + '" width="' + 18 * s + '" height="' + 5 * s + '" rx="' + 2 * s + '" fill="#F4C15D"/>' +
      '<ellipse cx="' + x + '" cy="' + (y + 3 * s) + '" rx="' + 16 * s + '" ry="' + 20 * s + '" fill="#E4474E"/>' +
      '<ellipse cx="' + (x - 5 * s) + '" cy="' + (y - 2 * s) + '" rx="' + 5 * s + '" ry="' + 12 * s + '" fill="#FF7B6B" opacity="0.55"/>' +
      '<rect x="' + (x - 8 * s) + '" y="' + (y + 20 * s) + '" width="' + 16 * s + '" height="' + 4 * s + '" rx="' + 1.5 * s + '" fill="#F4C15D"/>' +
      '<path d="M' + x + ' ' + (y + 24 * s) + ' v' + (12 * s) + '" stroke="#F4C15D" stroke-width="' + 2 * s + '" stroke-linecap="round"/>' +
      '<path d="M' + (x - 2.5 * s) + ' ' + (y + 36 * s) + ' l-2 ' + (9 * s) + ' M' + (x + 2.5 * s) + ' ' + (y + 36 * s) + ' l2 ' + (9 * s) + '" stroke="#E4554E" stroke-width="' + 1.6 * s + '" stroke-linecap="round" opacity="0.85"/>';
  }

  /* 1. 2026 春节 · 古镇暮色与灯笼 */
  function dusk() {
    var p = uid();
    var stars = [[80, 60, 2], [170, 110, 1.5], [260, 42, 2], [340, 96, 1.4], [470, 58, 1.8], [560, 120, 1.4], [660, 46, 2], [900, 70, 1.6], [1010, 46, 2], [1090, 96, 1.5], [1140, 38, 1.4], [720, 96, 1.2], [420, 150, 1.2], [150, 190, 1.2]]
      .map(function (s) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#FFF3DA" opacity="0.75"/>'; }).join('');
    var refl = '';
    for (var i = 0; i < 12; i++) {
      var yy = 600 + i * 16;
      var w = 150 - i * 9 + (i % 3) * 22;
      refl += '<rect x="' + (760 - w / 2 + (i % 2 ? 12 : -8)) + '" y="' + yy + '" width="' + w + '" height="' + (3 + (i % 2) * 1.5) + '" rx="2.5" fill="#FFD28A" opacity="' + (0.46 - i * 0.03) + '"/>';
    }
    var inner =
      '<defs>' +
      '<linearGradient id="' + p + 'sky" x1="0" y1="0" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#101E4C"/><stop offset="0.3" stop-color="#3D3478"/><stop offset="0.56" stop-color="#A8476F"/><stop offset="0.78" stop-color="#EF8261"/><stop offset="1" stop-color="#FFD28D"/></linearGradient>' +
      '<radialGradient id="' + p + 'sun" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(770 440) rotate(90) scale(250 360)"><stop stop-color="#FFF3CB" stop-opacity="0.95"/><stop offset="0.4" stop-color="#FFC36C" stop-opacity="0.55"/><stop offset="1" stop-color="#FF8A5B" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + p + 'river" x1="0" y1="545" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#FFC580"/><stop offset="0.3" stop-color="#D4696F"/><stop offset="0.66" stop-color="#4C3770"/><stop offset="1" stop-color="#161D45"/></linearGradient>' +
      '<radialGradient id="' + p + 'lglow"><stop stop-color="#FF9A62" stop-opacity="0.6"/><stop offset="1" stop-color="#FF7A59" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + p + 'mist" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FFD9B0" stop-opacity="0"/><stop offset="1" stop-color="#FFD9B0" stop-opacity="0.35"/></linearGradient>' +
      '</defs>' +
      '<rect width="1200" height="800" fill="url(#' + p + 'sky)"/>' +
      stars +
      '<circle cx="770" cy="440" r="250" fill="url(#' + p + 'sun)"/>' +
      '<circle cx="770" cy="440" r="74" fill="#FFF0C2"/>' +
      '<ellipse cx="250" cy="300" rx="210" ry="22" fill="#FFB9A0" opacity="0.16"/>' +
      '<ellipse cx="900" cy="250" rx="240" ry="20" fill="#FFC2A6" opacity="0.14"/>' +
      '<path d="M0 486 L130 392 L238 458 L392 350 L540 462 L690 400 L838 474 L984 386 L1102 452 L1200 412 V600 H0Z" fill="#6E457F" opacity="0.7"/>' +
      '<path d="M0 530 C110 492 210 448 330 488 C450 528 520 468 640 492 C760 516 850 476 960 502 C1060 526 1130 500 1200 490 V600 H0Z" fill="#45306E" opacity="0.92"/>' +
      '<rect x="0" y="540" width="1200" height="260" fill="url(#' + p + 'river)"/>' +
      '<ellipse cx="770" cy="556" rx="260" ry="18" fill="#FFE0A8" opacity="0.45"/>' +
      refl +
      '<path d="M0 548 C120 542 240 548 330 560 V660 H0Z" fill="url(#' + p + 'mist)"/>' +
      /* 远处山塔 */
      '<g opacity="0.85"><path d="M258 430 l10 -26 h20 l10 26 z M262 430 h32 v8 h-32 z M266 446 l8 -18 h16 l8 18 z" fill="#33265E"/><rect x="274" y="398" width="8" height="12" rx="2" fill="#33265E"/></g>' +
      /* 左岸房屋 */
      '<g>' +
      '<path d="M0 800 V610 L58 590 L112 612 L168 580 L236 604 L236 800 Z" fill="#1C1C44"/>' +
      '<path d="M24 616 L86 572 L174 586 L214 624 L196 634 L36 640 Z" fill="#2D2858"/>' +
      '<path d="M6 598 C22 584 40 578 58 588 L46 606 L8 612 Z" fill="#3A2E64"/>' +
      '<path d="M150 600 L236 560 L318 584 L356 620 L338 630 L166 634 Z" fill="#272350"/>' +
      '<path d="M98 652 L98 800 L330 800 L330 636 L236 616 L150 636 Z" fill="#191B40"/>' +
      '<rect x="122" y="666" width="40" height="46" rx="4" fill="#FFC468"/><rect x="178" y="666" width="40" height="46" rx="4" fill="#FFB45C" opacity="0.92"/><rect x="234" y="666" width="40" height="46" rx="4" fill="#FFC468"/><rect x="122" y="728" width="40" height="36" rx="4" fill="#FF9B57" opacity="0.55"/>' +
      '<rect x="278" y="656" width="12" height="144" fill="#121531"/><rect x="292" y="656" width="12" height="144" fill="#2A2752"/>' +
      '<path d="M330 628 L392 600 L452 630 L436 640 L346 644 Z" fill="#2B2754"/><rect x="350" y="646" width="84" height="154" fill="#171A3E"/><rect x="366" y="668" width="34" height="42" rx="4" fill="#FFC468"/>' +
      '<line x1="0" y1="648" x2="470" y2="690" stroke="#0F1230" stroke-width="5" opacity="0.55"/>' +
      '</g>' +
      /* 右岸房屋 */
      '<g>' +
      '<path d="M1200 800 V596 L1136 572 L1076 600 L1018 570 L956 602 L956 800 Z" fill="#1B1B43"/>' +
      '<path d="M1106 586 L1180 548 L1200 560 V600 L1122 622 L1094 606 Z" fill="#2E2859"/>' +
      '<path d="M960 606 L1024 566 L1100 590 L1126 624 L1102 636 L976 638 Z" fill="#25224E"/>' +
      '<rect x="976" y="640" width="170" height="160" fill="#17193E"/>' +
      '<rect x="998" y="662" width="38" height="44" rx="4" fill="#FFC468"/><rect x="1052" y="662" width="38" height="44" rx="4" fill="#FFAA5C" opacity="0.9"/><rect x="1104" y="662" width="28" height="44" rx="4" fill="#FFC468" opacity="0.8"/>' +
      '<path d="M828 632 L878 604 L934 632 L922 642 L840 644 Z" fill="#2C2755"/><rect x="838" y="644" width="84" height="156" fill="#15183C"/><rect x="856" y="666" width="34" height="42" rx="4" fill="#FFC468" opacity="0.92"/>' +
      '</g>' +
      /* 石桥 */
      '<g>' +
      '<path d="M300 716 Q600 650 900 716 L900 744 Q600 682 300 744 Z" fill="#141736"/>' +
      '<path d="M300 696 Q600 630 900 696 L900 708 Q600 644 300 708 Z" fill="#22254C"/>' +
      '<g fill="#22254C">' +
      [[360, 684], [420, 672], [480, 663], [540, 657], [600, 654], [660, 657], [720, 663], [780, 672], [840, 684]].map(function (a) { return '<rect x="' + (a[0] - 3) + '" y="' + (a[1] - 22) + '" width="6" height="26" rx="3"/>'; }).join('') +
      '</g>' +
      '<g transform="translate(600 627)">' + lantern(0, 0, 0.62, p, true) + '</g>' +
      '<g transform="translate(480 643)">' + lantern(0, 0, 0.5, p, false) + '</g>' +
      '<g transform="translate(720 643)">' + lantern(0, 0, 0.5, p, false) + '</g>' +
      '</g>' +
      /* 悬挂灯笼串 */
      '<path d="M-20 118 C 180 208 400 196 600 152 C 800 108 1010 156 1220 108" fill="none" stroke="#1D1B45" stroke-width="3.5" opacity="0.85"/>' +
      lantern(118, 170, 1.05, p) + lantern(270, 190, 1.05, p) + lantern(415, 184, 1.05, p) + lantern(552, 163, 1.05, p) + lantern(686, 140, 1.05, p) + lantern(822, 130, 1.05, p) + lantern(956, 138, 1.05, p) + lantern(1086, 124, 1.05, p) +
      /* 前景屋檐大灯笼 */
      lantern(96, 660, 1.45, p, true) + lantern(1094, 652, 1.45, p, true) +
      /* 前景暗角 */
      '<rect x="0" y="690" width="1200" height="110" fill="#0B0F2B" opacity="0.32"/>';
    return svg(p, inner, '2026 春节 · 古镇灯笼');
  }

  /* 2. 山湖晨光 */
  function lake() {
    var p = uid();
    var inner =
      '<defs>' +
      '<linearGradient id="' + p + 'sky" x1="0" y1="0" x2="0" y2="520" gradientUnits="userSpaceOnUse"><stop stop-color="#BFE6EF"/><stop offset="0.55" stop-color="#E8F5F1"/><stop offset="1" stop-color="#FDF2D8"/></linearGradient>' +
      '<linearGradient id="' + p + 'water" x1="0" y1="480" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#8BC8CB"/><stop offset="0.45" stop-color="#4E9CA9"/><stop offset="1" stop-color="#1F5E74"/></linearGradient>' +
      '<linearGradient id="' + p + 'm1" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#A9D6D6"/><stop offset="1" stop-color="#6DAEB6"/></linearGradient>' +
      '<linearGradient id="' + p + 'm2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5CA4AC"/><stop offset="1" stop-color="#2E7887"/></linearGradient>' +
      '<linearGradient id="' + p + 'm3" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2E7885"/><stop offset="1" stop-color="#184F61"/></linearGradient>' +
      '<radialGradient id="' + p + 'sun" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(875 215) rotate(90) scale(190)"><stop stop-color="#FFF9E6" stop-opacity="0.95"/><stop offset="1" stop-color="#FFE9B8" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="1200" height="530" fill="url(#' + p + 'sky)"/>' +
      '<circle cx="875" cy="215" r="190" fill="url(#' + p + 'sun)"/>' +
      '<circle cx="875" cy="215" r="46" fill="#FFF8E4"/>' +
      '<ellipse cx="300" cy="160" rx="200" ry="26" fill="#FFFFFF" opacity="0.55"/>' +
      '<ellipse cx="470" cy="196" rx="150" ry="18" fill="#FFFFFF" opacity="0.4"/>' +
      '<ellipse cx="1010" cy="130" rx="170" ry="20" fill="#FFFFFF" opacity="0.45"/>' +
      '<path d="M0 455 L150 410 L260 440 L390 380 L500 438 L620 398 L760 452 L890 400 L1020 444 L1120 415 L1200 438 V540 H0Z" fill="url(#' + p + 'm1)" opacity="0.8"/>' +
      '<path d="M0 500 L120 396 L225 458 L330 340 L448 462 L560 404 L680 478 L810 360 L918 456 L1040 384 L1130 452 L1200 424 V540 H0Z" fill="url(#' + p + 'm2)"/>' +
      '<path d="M330 340 L360 368 L384 352 L408 396 L448 462 L350 478 L262 458 Z" fill="#EAF7F4" opacity="0.8"/>' +
      '<path d="M810 360 L842 394 L866 376 L892 420 L918 456 L832 474 L744 452 Z" fill="#EAF7F4" opacity="0.72"/>' +
      '<path d="M0 530 C150 492 260 508 380 528 C500 548 600 506 720 516 C850 528 960 500 1080 512 C1140 518 1180 510 1200 506 V540 H0Z" fill="url(#' + p + 'm3)"/>' +
      '<rect x="0" y="512" width="1200" height="300" fill="url(#' + p + 'water)"/>' +
      /* 倒影 */
      '<g opacity="0.3">' +
      '<path d="M0 512 L120 620 L225 552 L330 676 L448 548 L560 606 L680 538 L810 668 L918 552 L1040 626 L1130 556 L1200 586 V520 H0Z" fill="#1D5C70"/>' +
      '</g>' +
      '<ellipse cx="875" cy="560" rx="66" ry="10" fill="#FFF4D4" opacity="0.55"/>' +
      '<g stroke="#EAF9F7" stroke-linecap="round" opacity="0.34">' +
      '<path d="M90 590 h150" stroke-width="3"/><path d="M320 612 h230" stroke-width="3"/><path d="M720 600 h190" stroke-width="3"/><path d="M980 628 h140" stroke-width="3"/><path d="M180 652 h260" stroke-width="4"/><path d="M560 676 h210" stroke-width="3"/><path d="M840 700 h240" stroke-width="4"/><path d="M70 722 h200" stroke-width="4"/>' +
      '</g>' +
      /* 小船 */
      '<g transform="translate(390 636)">' +
      '<ellipse cx="100" cy="58" rx="118" ry="11" fill="#0E3B4E" opacity="0.3"/>' +
      '<path d="M14 34 Q100 58 188 34 L168 54 Q100 68 34 54 Z" fill="#2B3A44"/>' +
      '<path d="M100 32 V-12" stroke="#2B3A44" stroke-width="3"/>' +
      '<path d="M104 -8 Q142 8 144 28 L104 30 Z" fill="#F6E7C9"/>' +
      '<circle cx="66" cy="22" r="9" fill="#2B3A44"/><path d="M56 32 Q66 26 78 32 L82 44 L52 44 Z" fill="#B65C47"/>' +
      '</g>' +
      /* 飞鸟 */
      '<g fill="none" stroke="#2F6C78" stroke-width="3.5" stroke-linecap="round" opacity="0.7">' +
      '<path d="M640 170 q12 -12 24 0 q12 -12 24 0"/><path d="M704 202 q9 -9 18 0 q9 -9 18 0"/><path d="M586 214 q8 -8 16 0 q8 -8 16 0"/>' +
      '</g>' +
      /* 前景松枝 */
      '<g fill="#113F50">' +
      '<path d="M0 470 L66 512 L30 514 L86 560 L38 558 L100 620 L0 600 Z"/>' +
      '<path d="M1200 450 L1132 498 L1168 504 L1108 552 L1158 552 L1092 616 L1200 600 Z"/>' +
      '<path d="M0 800 V700 L60 676 L118 704 L118 800 Z" fill="#0C3142"/>' +
      '<path d="M1200 800 V690 L1140 664 L1080 696 L1080 800 Z" fill="#0C3142"/>' +
      '</g>';
    return svg(p, inner, '山湖晨光');
  }

  /* 3. 客厅效果图（室内插画） */
  function living() {
    var p = uid();
    var inner =
      '<defs>' +
      '<linearGradient id="' + p + 'wall" x1="0" y1="0" x2="0" y2="620" gradientUnits="userSpaceOnUse"><stop stop-color="#F6EEE2"/><stop offset="1" stop-color="#EADFCF"/></linearGradient>' +
      '<linearGradient id="' + p + 'floor" x1="0" y1="600" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#C99C74"/><stop offset="1" stop-color="#AC7D58"/></linearGradient>' +
      '<linearGradient id="' + p + 'win" x1="0" y1="150" x2="0" y2="560" gradientUnits="userSpaceOnUse"><stop stop-color="#B9E1F2"/><stop offset="0.65" stop-color="#E7F2E8"/><stop offset="1" stop-color="#F8E8C8"/></linearGradient>' +
      '<radialGradient id="' + p + 'lamp" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(632 346) rotate(90) scale(166 150)"><stop stop-color="#FFE0A3" stop-opacity="0.75"/><stop offset="1" stop-color="#FFD58C" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + p + 'sofa" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#96B9AD"/><stop offset="1" stop-color="#7BA196"/></linearGradient>' +
      '</defs>' +
      '<rect width="1200" height="620" fill="url(#' + p + 'wall)"/>' +
      '<rect x="0" y="0" width="1200" height="24" fill="#E7DACA" opacity="0.7"/>' +
      /* 护墙板线 */
      '<g stroke="#DECFBB" stroke-width="3" opacity="0.65"><path d="M70 80 V580 M660 80 V580"/><path d="M70 420 H660"/></g>' +
      /* 挂画 */
      '<g>' +
      '<rect x="180" y="120" width="186" height="236" rx="6" fill="#8E6A4E"/>' +
      '<rect x="192" y="132" width="162" height="212" rx="2" fill="#F5ECDD"/>' +
      '<circle cx="250" cy="198" r="38" fill="#E3A36F"/>' +
      '<path d="M192 330 L192 276 Q236 236 270 270 Q306 218 354 260 V344 Z" fill="#7E9F96"/>' +
      '<path d="M226 344 L226 300 Q260 270 300 296 Q326 278 354 300 V344 Z" fill="#3F6A63" opacity="0.85"/>' +
      '<circle cx="318" cy="176" r="15" fill="#E4B75E"/>' +
      '</g>' +
      /* 拱形窗 */
      '<g>' +
      '<path d="M736 580 V300 A178 178 0 0 1 1092 300 V580 Z" fill="#FBF6EE" stroke="#C8B39A" stroke-width="5"/>' +
      '<path d="M760 568 V302 A154 154 0 0 1 1068 302 V568 Z" fill="url(#' + p + 'win)"/>' +
      '<circle cx="986" cy="300" r="34" fill="#FFF4D2" opacity="0.9"/>' +
      '<path d="M760 500 Q840 440 910 486 Q980 442 1068 494 V568 H760 Z" fill="#9AC4AE"/>' +
      '<path d="M760 530 Q870 480 960 516 Q1020 492 1068 528 V568 H760 Z" fill="#6E9F8E"/>' +
      '<path d="M914 190 V568 M760 400 H1068" stroke="#FBF6EE" stroke-width="10"/>' +
      '<rect x="724" y="572" width="380" height="18" rx="6" fill="#F4ECDF" stroke="#C8B39A" stroke-width="3"/>' +
      '</g>' +
      /* 地板 */
      '<rect x="0" y="604" width="1200" height="196" fill="url(#' + p + 'floor)"/>' +
      '<rect x="0" y="588" width="1200" height="20" fill="#EFE3D2"/>' +
      '<g stroke="#9B6F4D" stroke-width="2.5" opacity="0.35"><path d="M0 670 H1200 M0 742 H1200"/><path d="M210 604 L130 800 M520 604 L470 800 M840 604 L900 800 M1080 604 L1170 800"/></g>' +
      /* 窗外光斑 */
      '<path d="M760 606 H1070 L1170 780 H640 Z" fill="#FFF3D4" opacity="0.34"/>' +
      /* 地毯 */
      '<ellipse cx="470" cy="704" rx="360" ry="66" fill="#E8D5C1"/>' +
      '<ellipse cx="470" cy="704" rx="322" ry="52" fill="none" stroke="#D2B79C" stroke-width="5" opacity="0.8"/>' +
      /* 落地灯 */
      '<ellipse cx="640" cy="618" rx="170" ry="150" fill="url(#' + p + 'lamp)"/>' +
      '<g><rect x="628" y="352" width="8" height="252" rx="4" fill="#6E5A48"/><ellipse cx="632" cy="606" rx="44" ry="10" fill="#59483A"/>' +
      '<path d="M588 300 H676 L698 362 H566 Z" fill="#F2B562"/><path d="M588 300 H676 L684 322 H580 Z" fill="#FFD58F"/><rect x="624" y="286" width="16" height="16" rx="6" fill="#6E5A48"/></g>' +
      /* 沙发 */
      '<g>' +
      '<rect x="120" y="356" width="470" height="186" rx="48" fill="url(#' + p + 'sofa)"/>' +
      '<rect x="148" y="386" width="196" height="112" rx="28" fill="#A7C5BA"/>' +
      '<rect x="366" y="386" width="196" height="112" rx="28" fill="#A7C5BA"/>' +
      '<rect x="88" y="462" width="534" height="114" rx="34" fill="#8FB3A7"/>' +
      '<rect x="64" y="402" width="84" height="174" rx="34" fill="#7DA297"/>' +
      '<rect x="562" y="402" width="84" height="174" rx="34" fill="#7DA297"/>' +
      '<rect x="106" y="572" width="34" height="34" rx="8" fill="#5E4A3A"/><rect x="570" y="572" width="34" height="34" rx="8" fill="#5E4A3A"/>' +
      '<rect x="186" y="410" width="86" height="86" rx="22" fill="#E9C07C" transform="rotate(-8 229 453)"/>' +
      '<rect x="432" y="414" width="84" height="82" rx="22" fill="#D9856A" transform="rotate(9 474 455)"/>' +
      '<rect x="296" y="438" width="104" height="78" rx="24" fill="#F4E7D2" transform="rotate(-3 348 477)"/>' +
      '<path d="M312 470 q26 -18 52 0 M328 490 q18 -10 36 0" fill="none" stroke="#D9BFA4" stroke-width="4" stroke-linecap="round"/>' +
      '</g>' +
      /* 茶几 */
      '<g>' +
      '<ellipse cx="452" cy="690" rx="190" ry="22" fill="#8C6244" opacity="0.3"/>' +
      '<rect x="330" y="610" width="240" height="34" rx="16" fill="#B07C56"/>' +
      '<rect x="330" y="610" width="240" height="12" rx="6" fill="#C79268"/>' +
      '<rect x="356" y="644" width="14" height="44" rx="4" fill="#80593F"/><rect x="530" y="644" width="14" height="44" rx="4" fill="#80593F"/>' +
      '<rect x="388" y="590" width="76" height="20" rx="4" fill="#F2E5D3"/>' +
      '<rect x="396" y="580" width="60" height="12" rx="3" fill="#D9856A"/>' +
      '<path d="M496 610 q-16 -34 4 -58 q20 24 6 58 Z" fill="#769C8B"/>' +
      '<path d="M500 610 q-6 -44 22 -64 q6 38 -14 64 Z" fill="#5E8877"/>' +
      '<path d="M492 610 q-26 -20 -20 -46 q22 14 26 46 Z" fill="#8CB3A1"/>' +
      '<path d="M486 610 h28 l-5 30 q-9 8 -18 0 Z" fill="#E6D3BE"/>' +
      '</g>' +
      /* 绿植 */
      '<g>' +
      '<ellipse cx="1092" cy="704" rx="72" ry="14" fill="#7E5B41" opacity="0.3"/>' +
      '<path d="M1056 620 q-58 -60 -36 -132 q44 44 52 124 Z" fill="#3E6B58"/>' +
      '<path d="M1086 620 q-12 -88 42 -142 q20 74 -22 148 Z" fill="#4E806B"/>' +
      '<path d="M1112 624 q34 -74 94 -86 q-18 68 -78 100 Z" fill="#35604F"/>' +
      '<path d="M1068 622 q-44 -14 -62 -64 q44 4 72 54 Z" fill="#5C917B"/>' +
      '<path d="M1044 616 h104 l-14 88 q-38 16 -76 0 Z" fill="#D9B893"/>' +
      '<path d="M1044 616 h104 l-4 22 h-96 Z" fill="#E8CDAE"/>' +
      '</g>';
    return svg(p, inner, '客厅效果图');
  }

  /* 4. 城市烟花（视频封面） */
  function fireworks() {
    var p = uid();
    function burst(cx, cy, r, color, color2, n, seed) {
      var out = '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 1.15) + '" fill="' + color + '" opacity="0.13"/>';
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + seed;
        var r1 = r * 0.28, r2 = r * (0.86 + ((i * 7 + seed * 13) % 5) * 0.035);
        var x1 = cx + Math.cos(a) * r1, y1 = cy + Math.sin(a) * r1;
        var x2 = cx + Math.cos(a) * r2, y2 = cy + Math.sin(a) * r2;
        var mx = cx + Math.cos(a + 0.08) * r * 0.6, my = cy + Math.sin(a + 0.08) * r * 0.6;
        out += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" fill="none" stroke="' + (i % 3 === 0 ? color2 : color) + '" stroke-width="' + (2.4 + (i % 2)) + '" stroke-linecap="round" opacity="0.9"/>';
        out += '<circle cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="' + (3 + (i % 3)) + '" fill="' + (i % 2 ? '#FFF4D0' : color2) + '"/>';
        var ex = cx + Math.cos(a - 0.04) * r * 1.05, ey = cy + Math.sin(a - 0.04) * r * 1.05;
        out += '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="1.8" fill="' + color + '" opacity="0.6"/>';
      }
      out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.12) + '" fill="#FFF7DE" opacity="0.95"/>';
      return out;
    }
    var stars = '';
    for (var i = 0; i < 46; i++) {
      var x = (i * 197 + 43) % 1200, y = (i * 83 + 31) % 430;
      stars += '<circle cx="' + x + '" cy="' + y + '" r="' + (1 + (i % 3) * 0.6) + '" fill="#E8EDFF" opacity="' + (0.35 + (i % 4) * 0.14) + '"/>';
    }
    var win = '';
    var bx = [40, 110, 190, 265, 350, 440, 520, 610, 700, 790, 880, 960, 1040, 1110];
    var bh = [150, 220, 120, 260, 180, 310, 150, 250, 200, 290, 140, 230, 170, 120];
    var wins = '';
    for (var b = 0; b < bx.length; b++) {
      wins += '<rect x="' + bx[b] + '" y="' + (600 - bh[b]) + '" width="' + (54 + (b % 3) * 8) + '" height="' + bh[b] + '" rx="3" fill="' + (b % 2 ? '#0D1438' : '#111A44') + '"/>';
      for (var wy = 0; wy < Math.floor(bh[b] / 34); wy++) {
        for (var wx = 0; wx < 3; wx++) {
          if ((b * 13 + wy * 7 + wx * 5) % 5 < 2) {
            wins += '<rect x="' + (bx[b] + 9 + wx * 16) + '" y="' + (600 - bh[b] + 16 + wy * 30) + '" width="8" height="12" rx="1.5" fill="' + ((b + wy + wx) % 3 === 0 ? '#FFD27A' : '#FFB35C') + '" opacity="' + (0.5 + ((b + wy) % 4) * 0.12) + '"/>';
          }
        }
      }
    }
    var inner =
      '<defs>' +
      '<linearGradient id="' + p + 'sky" x1="0" y1="0" x2="0" y2="640" gradientUnits="userSpaceOnUse"><stop stop-color="#070D2B"/><stop offset="0.45" stop-color="#162052"/><stop offset="0.8" stop-color="#352B66"/><stop offset="1" stop-color="#59377A"/></linearGradient>' +
      '<linearGradient id="' + p + 'water" x1="0" y1="620" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#1A2459"/><stop offset="1" stop-color="#090F2C"/></linearGradient>' +
      '<radialGradient id="' + p + 'cityglow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(600 610) rotate(90) scale(150 520)"><stop stop-color="#FF9B6B" stop-opacity="0.34"/><stop offset="1" stop-color="#FF9B6B" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="1200" height="800" fill="url(#' + p + 'sky)"/>' +
      stars +
      '<ellipse cx="600" cy="610" rx="520" ry="150" fill="url(#' + p + 'cityglow)"/>' +
      burst(300, 210, 165, '#FFD36E', '#FF8F6B', 24, 0.25) +
      burst(800, 170, 188, '#FF8FB8', '#FFE3A6', 26, 0.08) +
      burst(1040, 300, 104, '#6FE3F2', '#B9F6FF', 18, 0.4) +
      burst(140, 370, 82, '#B99CFF', '#F4D6FF', 16, 0.16) +
      burst(590, 360, 72, '#FFB55E', '#FFF0B8', 14, 0.52) +
      /* 城市天际线 */
      '<g>' + wins +
      '<rect x="585" y="330" width="26" height="270" fill="#0C1336"/><path d="M598 330 V286" stroke="#0C1336" stroke-width="6"/><circle cx="598" cy="284" r="6" fill="#FF6B6B"/>' +
      '<rect x="572" y="420" width="52" height="16" rx="5" fill="#1B2554"/><rect x="572" y="480" width="52" height="16" rx="5" fill="#1B2554"/>' +
      '<rect x="830" y="300" width="12" height="18" fill="#0D1438"/><rect x="842" y="326" width="10" height="10" fill="#0D1438"/>' +
      '</g>' +
      /* 河面与倒影 */
      '<rect x="0" y="600" width="1200" height="200" fill="url(#' + p + 'water)"/>' +
      '<g opacity="0.34">' +
      '<rect x="198" y="610" width="40" height="110" fill="#FFC56E" opacity="0.5"/><rect x="310" y="610" width="52" height="90" fill="#FF8F8F" opacity="0.4"/><rect x="470" y="610" width="46" height="120" fill="#FFD36E" opacity="0.35"/><rect x="640" y="610" width="44" height="100" fill="#8FB7FF" opacity="0.4"/><rect x="800" y="610" width="60" height="130" fill="#FF9EC4" opacity="0.4"/><rect x="990" y="610" width="46" height="95" fill="#7FE5F2" opacity="0.4"/>' +
      '</g>' +
      '<g stroke-linecap="round" opacity="0.5">' +
      '<path d="M180 660 h180" stroke="#FFB86B" stroke-width="4"/><path d="M470 690 h220" stroke="#FF9EC4" stroke-width="5"/><path d="M760 660 h260" stroke="#FFD36E" stroke-width="4"/><path d="M320 734 h330" stroke="#8FB7FF" stroke-width="5"/><path d="M760 742 h280" stroke="#FFB86B" stroke-width="4"/>' +
      '</g>' +
      '<rect x="0" y="760" width="1200" height="40" fill="#050A20" opacity="0.55"/>';
    return svg(p, inner, '城市烟花视频封面');
  }

  /* 5. 春日樱花 */
  function blossom() {
    var p = uid();
    function flower(cx, cy, r, c1, c2, rot) {
      var petals = '';
      for (var i = 0; i < 5; i++) {
        var a = (i * 72 + (rot || 0)) * Math.PI / 180;
        var px = cx + Math.cos(a) * r * 0.62, py = cy + Math.sin(a) * r * 0.62;
        petals += '<ellipse cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" rx="' + (r * 0.56).toFixed(1) + '" ry="' + (r * 0.42).toFixed(1) + '" fill="' + (i % 2 ? c1 : c2) + '" transform="rotate(' + (i * 72 + (rot || 0)) + ' ' + px.toFixed(1) + ' ' + py.toFixed(1) + ')"/>';
      }
      return petals + '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.2).toFixed(1) + '" fill="#F7D27C"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.09).toFixed(1) + '" fill="#E58B7C"/>';
    }
    var clusters = [
      [210, 190, 34, 12, '#F8B9CC', '#FBD5E0'], [300, 140, 28, 40, '#F5A6BF', '#FCD7E2'], [130, 270, 30, 24, '#F8B9CC', '#FDE3EA'], [380, 210, 32, 60, '#F5A6BF', '#FBD5E0'],
      [470, 130, 26, 18, '#F8B9CC', '#FDE3EA'], [540, 210, 30, 48, '#F5A6BF', '#FBD5E0'], [640, 150, 24, 8, '#F8B9CC', '#FCD7E2'], [720, 250, 34, 30, '#F5A6BF', '#FDE3EA'],
      [820, 180, 26, 52, '#F8B9CC', '#FBD5E0'], [930, 130, 30, 16, '#F5A6BF', '#FDE3EA'], [1030, 220, 32, 44, '#F8B9CC', '#FBD5E0'], [360, 310, 26, 20, '#F8B9CC', '#FDE3EA'],
      [610, 320, 26, 64, '#F5A6BF', '#FBD5E0'], [850, 330, 28, 34, '#F8B9CC', '#FDE3EA'], [150, 420, 24, 14, '#F5A6BF', '#FDE3EA']
    ];
    var flowers = clusters.map(function (c) { return flower(c[0], c[1], c[2], c[4], c[5], c[3]); }).join('');
    var inner =
      '<defs>' +
      '<linearGradient id="' + p + 'sky" x1="0" y1="0" x2="0" y2="800" gradientUnits="userSpaceOnUse"><stop stop-color="#A9D8FA"/><stop offset="0.55" stop-color="#DDEEFC"/><stop offset="1" stop-color="#FCEFF1"/></linearGradient>' +
      '<radialGradient id="' + p + 'sun" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(940 160) rotate(90) scale(170)"><stop stop-color="#FFFDF2" stop-opacity="0.95"/><stop offset="1" stop-color="#FFF5D8" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="1200" height="800" fill="url(#' + p + 'sky)"/>' +
      '<circle cx="940" cy="160" r="170" fill="url(#' + p + 'sun)"/>' +
      '<ellipse cx="260" cy="520" rx="240" ry="40" fill="#FFFFFF" opacity="0.5"/>' +
      '<ellipse cx="860" cy="580" rx="300" ry="46" fill="#FFFFFF" opacity="0.42"/>' +
      '<path d="M0 690 Q200 620 420 668 Q640 610 860 670 Q1040 630 1200 674 V800 H0Z" fill="#D7E8D8" opacity="0.85"/>' +
      '<path d="M0 740 Q260 690 520 730 Q800 684 1200 730 V800 H0Z" fill="#C3DCCB"/>' +
      /* 树枝 */
      '<g fill="none" stroke="#6A4A4E" stroke-linecap="round">' +
      '<path d="M-30 760 C 120 640 210 540 330 430 C 430 340 520 280 640 220 C 760 160 900 150 1030 110" stroke-width="26"/>' +
      '<path d="M300 458 C 330 370 340 300 310 210 C 300 182 290 160 282 140" stroke-width="14"/>' +
      '<path d="M470 356 C 540 390 600 420 690 430" stroke-width="12"/>' +
      '<path d="M690 194 C 730 140 790 100 860 76" stroke-width="11"/>' +
      '<path d="M840 164 C 900 220 960 250 1040 270" stroke-width="10"/>' +
      '<path d="M110 664 C 170 600 210 580 260 560" stroke-width="12"/>' +
      '<path d="M600 238 C 590 190 600 150 630 112" stroke-width="8"/>' +
      '</g>' +
      flowers +
      /* 飘落花瓣 */
      '<g fill="#F9C5D5" opacity="0.9">' +
      '<ellipse cx="700" cy="460" rx="11" ry="6" transform="rotate(-24 700 460)"/><ellipse cx="840" cy="540" rx="9" ry="5" transform="rotate(32 840 540)"/><ellipse cx="480" cy="600" rx="10" ry="5" transform="rotate(-12 480 600)"/><ellipse cx="1010" cy="430" rx="9" ry="5" transform="rotate(46 1010 430)"/><ellipse cx="220" cy="560" rx="8" ry="4.5" transform="rotate(20 220 560)"/><ellipse cx="760" cy="620" rx="9" ry="5" transform="rotate(-30 760 620)"/>' +
      '</g>';
    return svg(p, inner, '春日樱花');
  }

  var scenes = { dusk: dusk, lake: lake, living: living, fireworks: fireworks, blossom: blossom };

  function art(kind) {
    var fn = scenes[kind] || scenes.dusk;
    return fn();
  }

  window.FileNetArt = { render: art, kinds: Object.keys(scenes) };
})();
