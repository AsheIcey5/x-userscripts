// ==UserScript==
// @name         X 多图宫格浏览（精简重写版）
// @name:en      X Multi-Image Grid (minimal rewrite)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      2.0.1
// @description  把同一条推文的多图改成同屏宫格；并用最小内联守卫压住页面里其他扩展把 X 三栏外壳改成单列全宽的问题。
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

  function applyGrid(host, cards, cols) {
    setImp(host, 'display', 'grid');
    setImp(host, 'grid-template-columns', 'repeat(' + cols + ',minmax(0,1fr))');
    setImp(host, 'gap', GAP + 'px');
    applyProps(host, CONTAINER_PROPS);
    host.setAttribute('data-xwg-grid', '1');
    host.setAttribute('data-xwg-cols', String(cols));
    cards.forEach(function (c) { applyProps(c, CELL_PROPS); });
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
      console.log('[XWG 2.0.1] groups=' + Object.keys(groups).length + ' applied=' + done);
    }
  }

  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      try { guardShell(); scan(); } catch (e) {}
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
