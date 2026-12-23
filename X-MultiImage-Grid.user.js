// ==UserScript==
// @name         X 多图宫格浏览（精简重写版）
// @name:en      X Multi-Image Grid (minimal rewrite)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      2.0.0
// @description  把同一条推文的多图改成同屏宫格。只给媒体容器和它的格子写内联样式，不碰 X 三栏布局外壳。
// @updateURL    https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL  https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @changelog    2.0.0: 从 1.7.x 的 2500 行补丁山精简重写。只保留经过真机验证的核心：按 status id 分组 photo 链接、把媒体容器改成 N 列 grid、复位格子的跨列/跨行、必要时守护左栏显示。删除全部外壳几何干预、宽度钳制、高度补偿、诊断桥、标题诊断、查看器宫格与特性开关。作用域严格限定在媒体容器内，左右功能栏/主栏宽度不再受本脚本影响。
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
   * 设计约束（这次重写的核心，别再加回去）：
   * 1. 只允许给「媒体容器」和「它的直接子格子」写内联 !important 样式。
   *    不允许碰 app-frame / grid.grow / col-start-2 / main / aside / 祖先链的宽度、
   *    max-width、margin、min-width —— 那正是历次「左右功能栏消失 / 整页撑宽」的根源。
   * 2. 不移动任何 DOM 节点。X 新版媒体容器本来就是 grid，格子是直接子元素，
   *    复位 grid-template-rows 与格子的 grid placement 就足够形成宫格。
   * 3. 内联 !important 是为了压过 X 运行时后插入的样式表规则；setImp 幂等，
   *    值没变就不写，配合 MutationObserver 不会自激。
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

  /* 唯一允许触碰外壳的一段：X 运行时会把第一列的左栏容器动态隐藏（刷新瞬间可见、
     随后消失），与豆包无关。只写显示相关属性，绝不改宽度/定位/边距。 */
  function guardLeftNav() {
    if (window.innerWidth < 1265) return;
    var grid = document.querySelector('div.grid.grow');
    if (!grid) return;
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
      console.log('[XWG 2.0.0] groups=' + Object.keys(groups).length + ' applied=' + done);
    }
  }

  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      try { guardLeftNav(); scan(); } catch (e) {}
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
