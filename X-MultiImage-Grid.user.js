// ==UserScript==
// @name         X 多图宫格浏览（精简重写版）
// @name:en      X Multi-Image Grid (minimal rewrite)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      2.0.3
// @description  把同一条推文的多图改成同屏宫格；隐藏 X 剩余的「+N」覆盖层；并用最小内联守卫压住页面里其他扩展把 X 三栏外壳改成单列全宽的问题。
// @updateURL    https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL  https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @changelog    2.0.1: 2.0.0 把「零外壳干预」当成优点，结果删掉了唯一压住外壳塌陷的守卫，两边功能栏立刻又消失。真机确认外壳塌陷不是本脚本造成（html 上另有 x-original-only / BetterX-media-grid-enabled 等），删掉守卫等于放任它。本版把真机实测过的 1280/256/600/424 三栏几何以「内联 !important + MutationObserver 持续守护」加回（约 30 行），仅在 >=1265px 生效；媒体容器核心算法不变，整体仍保持精简。
// @author       WorkBuddy
// @license      MIT
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 设计约束：
   * 1. 宫格算法只作用于「媒体容器」和「它的直接子格子」，不移动任何 DOM 节点。
   * 2. 外壳部分只允许 guardShell() 一处，且只写真机实测过的 X 原生几何值
   *    （1280 / 256 / 600 / 424），不引入任何自适应推算、宽度钳制、高度补偿。
   *    这些值不是「补丁」：页面里其他扩展会持续把 X 的三栏外壳改成单列全宽，
   *    不钉回去就必然出现整页撑宽 + 左右功能栏消失。
   * 3. 全部写入走 setImp（内联 !important，幂等），由 MutationObserver 持续守护，
   *    能压过后插入的样式表规则，也解决「刷新时可见、随后被运行时隐藏」。
   * ------------------------------------------------------------------ */

  var LINK_SEL = 'a[href*="/status/"][href*="/photo/"]';
  var GAP = 4;
  var cfg = {
    enabled: GM_getValue('enabled', true),
    columns: GM_getValue('columns', 0) // 0 = 自动
  };

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  // 唯一的样式写入口：幂等，避免与 MutationObserver 形成无限循环
  function setImp(el, prop, val) {
    if (!el || !el.style) return;
    try {
      if (el.style.getPropertyValue(prop) === val &&
          el.style.getPropertyPriority(prop) === 'important') return;
      el.style.setProperty(prop, val, 'important');
    } catch (e) {}
  }

  function statusIdOf(a) {
    var m = (a.getAttribute('href') || '').match(/\/status\/(\d+)\/photo\//);
    return m ? m[1] : null;
  }

  // 一张图「可整体作为格子」的最外层：向上走到父层开始出现第二张图的前一层
  function cardOf(a) {
    var el = a;
    while (el.parentElement) {
      var p = el.parentElement;
      if (p.getAttribute && p.getAttribute('data-testid') === 'cellInnerDiv') break;
      if ($$(LINK_SEL, p).length > 1) break;
      el = p;
    }
    return el;
  }

  function colsFor(n) {
    if (cfg.columns > 0) return Math.min(cfg.columns, n);
    if (n <= 1) return 1;
    if (n === 2 || n === 4) return 2;
    if (n <= 9) return 3;
    return 4;
  }

  var CONTAINER_PROPS = {
    'grid-template-rows': 'none',
    'grid-auto-rows': 'auto',
    'grid-auto-columns': 'auto',
    'grid-auto-flow': 'row',
    'align-items': 'start',
    'justify-items': 'stretch',
    'align-content': 'start',
    'justify-content': 'stretch',
    'width': '100%',
    'max-width': '100%',
    'min-width': '0',
    'height': 'auto',
    'min-height': '0',
    'max-height': 'none',
    'overflow': 'visible',
    'box-sizing': 'border-box'
  };

  var CELL_PROPS = {
    'position': 'relative',
    'left': 'auto', 'top': 'auto', 'right': 'auto', 'bottom': 'auto',
    'transform': 'none', 'opacity': '1', 'visibility': 'visible',
    'display': 'block', 'flex': '0 0 auto',
    'width': '100%', 'min-width': '0', 'max-width': '100%',
    'height': 'auto', 'min-height': '0',
    'margin': '0', 'padding': '0', 'box-sizing': 'border-box',
    // X 会给格子预设跨列/跨行，不复位就会出现「每格独占一行」的巨型格与空白
    'grid-column': 'auto', 'grid-row': 'auto', 'grid-area': 'auto',
    'align-self': 'stretch', 'justify-self': 'stretch'
  };

  function applyProps(el, props) {
    for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k)) setImp(el, k, props[k]);
  }

  function postDiag(text) {
    try {
      GM_xmlhttpRequest({ method: 'POST', url: 'http://127.0.0.1:8899/xwg_result',
        data: text, timeout: 2000, onload: function () {}, onerror: function () {} });
    } catch (e) {}
  }

  /* X 原生只显示前 5 张并在第 5 张上叠一个「+」覆盖层；宫格展开全部后它仍在。
     只隐藏已接管容器内、绝对定位且确认为「+N / 十字加号」的覆盖层，不动图片和链接。 */
  var reportedPlus = new WeakSet();
  function hidePlusOverlay(host) {
    var hits = [], cands = [];
    var all = $$('[class*="absolute"],[style*="absolute"],[class*="fixed"],[style*="fixed"]', host);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!el.getAttribute) continue;
      if (el.tagName === 'IMG' || (el.matches && el.matches(LINK_SEL))) continue;
      var cs;
      try { cs = getComputedStyle(el); } catch (e) { continue; }
      if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
      var txt = (el.textContent || '').replace(/\s+/g, '');
      var svg = el.querySelector('svg');
      var isPlus = /^\+\d*$/.test(txt);
      if (!isPlus && svg) {
        var paths = svg.querySelectorAll('path');
        for (var p = 0; p < paths.length; p++) {
          var d = paths[p].getAttribute('d') || '';
          if (d.length < 200 && /(M[^M]*[vh][^M]*M[^M]*[vh]|M[^M]*[VH][^M]*M[^M]*[VH])/i.test(d)) {
            isPlus = true;
            break;
          }
        }
      }
      var tag = el.tagName + '.' + (el.getAttribute('class') || '').slice(0, 80);
      if (isPlus) {
        setImp(el, 'display', 'none');
        hits.push(tag + '|' + txt.slice(0, 20));
      } else if (svg || txt) {
        cands.push(tag + '|' + txt.slice(0, 20) + '|svg=' + !!svg);
      }
    }
    if (!reportedPlus.has(host)) {
      reportedPlus.add(host);
      postDiag('v=2.0.3\nplus=' + hits.join('\nplus=') +
               '\ncand=' + cands.slice(0, 10).join('\ncand='));
    }
    return hits.length;
  }

  function applyGrid(host, cards, cols) {
    setImp(host, 'display', 'grid');
    setImp(host, 'grid-template-columns', 'repeat(' + cols + ',minmax(0,1fr))');
    setImp(host, 'gap', GAP + 'px');
    applyProps(host, CONTAINER_PROPS);
    host.setAttribute('data-xwg-grid', '1');
    host.setAttribute('data-xwg-cols', String(cols));
    cards.forEach(function (c) { applyProps(c, CELL_PROPS); });
    hidePlusOverlay(host);
  }

  /* 唯一允许触碰外壳的一段。页面里其他扩展会持续把 X 三栏外壳改成单列全宽
     （app-frame max-width:none、grid.grow 单列、aside 隐藏、左栏容器运行时隐藏），
     表现为整页撑宽 + 左右功能栏消失。下面全部是 X 原生几何的真机实测值，
     不做任何自适应推算，仅在 >=1265px 生效。 */
  function guardShell() {
    if (window.innerWidth < 1265) return;
    var frame = document.querySelector('div[class~="group/app-frame"][class~="mx-auto"]');
    if (frame) {
      setImp(frame, 'width', '100%');
      setImp(frame, 'max-width', '1280px');
      setImp(frame, 'margin-left', 'auto');
      setImp(frame, 'margin-right', 'auto');
    }
    var grid = document.querySelector('div[class~="group/app-frame"] div.grid.grow');
    if (grid) {
      setImp(grid, 'width', '100%');
      setImp(grid, 'max-width', '1280px');
      setImp(grid, 'margin-left', '0');
      setImp(grid, 'margin-right', '0');
      setImp(grid, 'grid-template-columns', '256px minmax(0,1fr)');
    }
    var col2 = document.querySelector('div[class~="group/app-frame"] div[class~="col-start-2"]');
    if (col2) {
      setImp(col2, 'grid-column-start', '2');
      setImp(col2, 'width', '100%');
      setImp(col2, 'min-width', '0');
      setImp(col2, 'grid-template-columns', '600px 424px');
    }
    var hdr = document.querySelector('header[role="banner"]');
    if (hdr) { setImp(hdr, 'display', 'flex'); setImp(hdr, 'flex-direction', 'column'); }
    var aside = document.querySelector('aside.outline-focus.hidden');
    if (aside) {
      setImp(aside, 'display', 'flex');
      setImp(aside, 'flex-direction', 'column');
      setImp(aside, 'min-width', '0');
    }
    // 第一列左栏：刷新瞬间可见、随后被运行时隐藏，需持续写回
    if (grid) {
      for (var i = 0; i < grid.children.length; i++) {
        var el = grid.children[i];
        var cls = el.getAttribute('class') || '';
        if (/(^|\s)col-start-2(\s|$)/.test(cls)) continue;
        setImp(el, 'display', 'flex');
        setImp(el, 'flex-direction', 'column');
        setImp(el, 'transform', 'none');
        setImp(el, 'visibility', 'visible');
        setImp(el, 'opacity', '1');
      }
    }
    // 2.0.2：BetterX 布局增强若走 .BetterX-layout-shell 路径，同样压回 1280 居中
    var shells = document.querySelectorAll('.BetterX-layout-shell');
    for (var s = 0; s < shells.length; s++) {
      setImp(shells[s], 'width', '100%');
      setImp(shells[s], 'max-width', '1280px');
      setImp(shells[s], 'margin-left', 'auto');
      setImp(shells[s], 'margin-right', 'auto');
    }
    var bside = document.querySelectorAll('.BetterX-layout-sidebar');
    for (var b = 0; b < bside.length; b++) {
      setImp(bside[b], 'display', 'flex');
      setImp(bside[b], 'flex-direction', 'column');
      setImp(bside[b], 'min-width', '0');
    }
  }

  /* 仅在守卫压不住、主栏仍异常变宽时，被动上报一次几何（本地回环，不弹页面） */
  var lastDiag = 0;
  function diagIfBroken() {
    if (window.innerWidth < 1265) return;
    var now = Date.now();
    if (now - lastDiag < 8000) return;
    var main = document.querySelector('main[data-testid="primaryColumn"], main');
    if (!main) return;
    var w = Math.round(main.getBoundingClientRect().width);
    if (w <= 800) return;
    lastDiag = now;
    var parts = ['v=2.0.3', 'mainW=' + w, 'vw=' + window.innerWidth,
                 'html=' + (document.documentElement.className || '').slice(0, 140)];
    var sels = ['div[class~="group/app-frame"]', 'div.grid.grow', 'div[class~="col-start-2"]',
                '.BetterX-layout-shell', 'aside.outline-focus.hidden', 'header[role="banner"]'];
    for (var i = 0; i < sels.length; i++) {
      var e = document.querySelector(sels[i]);
      parts.push(sels[i] + (e ? '=' + Math.round(e.getBoundingClientRect().width) +
        '/mtw:' + (e.style.maxWidth || '-') + '/gtc:' + (e.style.gridTemplateColumns || '-') : '=NONE'));
    }
    postDiag(parts.join('\n'));
  }

  function scan() {
    if (!cfg.enabled) return;
    var groups = {};
    $$(LINK_SEL).forEach(function (a) {
      var id = statusIdOf(a);
      if (id) (groups[id] || (groups[id] = [])).push(a);
    });
    var done = 0;
    Object.keys(groups).forEach(function (id) {
      var links = groups[id];
      if (links.length < 2) return;
      var seen = [], cards = [];
      links.forEach(function (a) {
        var c = cardOf(a);
        if (c && seen.indexOf(c) === -1) { seen.push(c); cards.push(c); }
      });
      if (cards.length < 2) return;
      // 只在所有卡片同属一个直接父容器时接管；否则宁可跳过，也不改错容器
      var host = cards[0].parentElement;
      if (!host || host === document.body) return;
      if (!cards.every(function (c) { return c.parentElement === host; })) return;
      applyGrid(host, cards, colsFor(cards.length));
      done++;
    });
    if (location.search.indexOf('xwgdiag') >= 0) {
      console.log('[XWG 2.0.3] groups=' + Object.keys(groups).length + ' applied=' + done);
    }
  }

  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      try { guardShell(); diagIfBroken(); scan(); } catch (e) {}
    }, 150);
  }

  try {
    GM_registerMenuCommand((cfg.enabled ? '关闭' : '开启') + ' · 多图宫格', function () {
      cfg.enabled = !cfg.enabled;
      GM_setValue('enabled', cfg.enabled);
      location.reload();
    });
    GM_registerMenuCommand('宫格列数：' + (cfg.columns || '自动') + '（点击切换）', function () {
      cfg.columns = cfg.columns === 0 ? 2 : cfg.columns === 2 ? 3 : cfg.columns === 3 ? 4 : 0;
      GM_setValue('columns', cfg.columns);
      location.reload();
    });
  } catch (e) {}

  var mo = new MutationObserver(schedule);
  mo.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['style', 'class']
  });
  window.addEventListener('resize', schedule);
  window.addEventListener('popstate', schedule);
  schedule();
})();
