// ==UserScript==
// @name         X 多图宫格浏览（精简重写版）
// @name:en      X Multi-Image Grid (minimal rewrite)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      2.1.3
// @description  把同一条推文的多图改成同屏宫格；解除 X 按原生 5 图预留高度的媒体占位框（修互动栏/回复压在图片上）；隐藏残留的「+」覆盖层。
// @updateURL    https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL  https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @changelog    2.1.0: 精简重写——只做两件事：① 媒体容器改 N 列宫格并解除「纯媒体祖先」的高度预留（padding-bottom 百分比占位框 / aspect-ratio / 限高），让宫格自然撑高、互动栏与回复不再压在图片上；② 隐藏宫格展开后残留的「+N」覆盖层。外壳守卫改为「仅在 main 异常变宽(>800px)时才介入」，正常情况下对 X 三栏零写入。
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

  var LINK_SEL = 'a[href*="/status/"][href*="/photo/"]';
  var GAP = 4;
  var cfg = {
    enabled: GM_getValue('enabled', true),
    columns: GM_getValue('columns', 0) // 0 = 自动
  };

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  // 唯一样式写入口：内联 !important + 幂等，压过 X 运行时样式表且不 self-loop
  function setImp(el, prop, val) {
    if (!el || !el.style) return;
    try {
      if (el.style.getPropertyValue(prop) === val &&
          el.style.getPropertyPriority(prop) === 'important') return;
      el.style.setProperty(prop, val, 'important');
    } catch (e) {}
  }

  function applyProps(el, props) {
    for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k)) setImp(el, k, props[k]);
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

  // 媒体容器：回到文档流撑高（X 原本可能是 absolute 轨道），复位行轨与跨列
  var CONTAINER_PROPS = {
    'position': 'relative',
    'left': 'auto', 'top': 'auto', 'right': 'auto', 'bottom': 'auto',
    'display': 'grid',
    'grid-template-rows': 'none',
    'grid-auto-rows': 'auto',
    'grid-auto-columns': 'auto',
    'grid-auto-flow': 'row',
    'align-items': 'start',
    'justify-items': 'stretch',
    'align-content': 'start',
    'justify-content': 'stretch',
    'width': '100%', 'max-width': '100%', 'min-width': '0',
    'height': 'auto', 'min-height': '0', 'max-height': 'none',
    'overflow': 'visible', 'box-sizing': 'border-box'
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

  // X 用「百分比 padding-bottom / aspect-ratio」给媒体区预留原生 5 图的高度；
  // 宫格变成 3 行后会超出这个框，互动栏和回复就被压在图片上。
  // 只清「纯媒体框」的预留高度属性，让框由宫格内容自然撑高。
  var UNCLIP_PROPS = {
    'padding-top': '0', 'padding-bottom': '0',
    'aspect-ratio': 'auto',
    'height': 'auto', 'min-height': '0', 'max-height': 'none',
    'overflow': 'visible', 'box-sizing': 'border-box',
    'margin-bottom': '0'
  };
  var FRAME_TID = /^(primaryColumn|sidebarColumn|cellInnerDiv|app-bar|appBar|SideNav|sideNav|DMConversation|searchBar|typeahead|peopleNavigation|notifications|topNav|leftNav|rightNav)/;

  function mediaOnly(el, host) {
    if (!el || el === document.body || el === document.documentElement) return false;
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'article' || tag === 'main' || tag === 'section' ||
        tag === 'header' || tag === 'nav' || tag === 'aside' ||
        el.getAttribute('role') === 'article') return false;
    if (FRAME_TID.test(el.getAttribute('data-testid') || '')) return false;
    var t = (el.textContent || '').replace(/\s+/g, '');
    var ct = (host.textContent || '').replace(/\s+/g, '');
    var extraTxt = t.replace(ct, '');
    // 允许占位框里只有「+N」这类计数覆盖层文字，否则不是纯媒体框
    if (extraTxt && !/^\+?\d*$/.test(extraTxt)) return false;
    var extra = $$('a, button, [role="button"]', el).filter(function (n) { return !host.contains(n); });
    return extra.length === 0;
  }

  function fixMediaFrame(host) {
    var unclipped = [];
    var el = host.parentElement;
    for (var i = 0; el && i < 3; i++, el = el.parentElement) {
      if (!mediaOnly(el, host)) continue;
      applyProps(el, UNCLIP_PROPS);
      unclipped.push(el.tagName + '.' + (el.getAttribute('class') || '').slice(0, 60));
    }
    return unclipped;
  }

  /* X 原生只显示前 5 张并在第 5 张上叠「+」覆盖层；宫格展开全部后它仍在。
     只隐藏已接管容器内、绝对定位且确认为「+N / 十字加号」的覆盖层。 */
  function isPlus(el) {
    var txt = (el.textContent || '').replace(/\s+/g, '');
    if (/^\+\d*$/.test(txt)) return true;
    var svg = el.querySelector('svg');
    if (!svg) return false;
    var paths = svg.querySelectorAll('path');
    for (var p = 0; p < paths.length; p++) {
      var d = paths[p].getAttribute('d') || '';
      if (d.length < 200 && /(M[^M]*[vh][^M]*M[^M]*[vh]|M[^M]*[VH][^M]*M[^M]*[VH])/i.test(d)) return true;
    }
    return svg.querySelectorAll('line').length >= 2;
  }

  function hidePlusOverlay(host) {
    var hits = [], cands = [];
    var all = $$('[class*="absolute"],[style*="absolute"],[class*="fixed"],[style*="fixed"],[class*="inset-0"]', host);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!el.getAttribute) continue;
      if (el.tagName === 'IMG' || (el.matches && el.matches(LINK_SEL))) continue;
      var cs;
      try { cs = getComputedStyle(el); } catch (e) { continue; }
      if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
      var txt = (el.textContent || '').replace(/\s+/g, '');
      var svg = el.querySelector('svg');
      var tag = el.tagName + '.' + (el.getAttribute('class') || '').slice(0, 80);
      if (isPlus(el)) {
        setImp(el, 'display', 'none');
        hits.push(tag + '|' + txt.slice(0, 20));
      } else if (svg || txt) {
        cands.push(tag + '|' + txt.slice(0, 20) + '|svg=' + !!svg);
      }
    }
    return { hits: hits, cands: cands };
  }

  function postDiag(text) {
    // 本地存储通道：即使回环网络被拦，也能从篡改猴存储里读到诊断
    try { GM_setValue('xwg_diag', text); } catch (e) {}
    try {
      GM_xmlhttpRequest({ method: 'POST', url: 'http://127.0.0.1:8899/xwg_result',
        data: text, timeout: 2000, onload: function () {}, onerror: function () {} });
    } catch (e) {}
  }

  /* 几何法解框：从 host 往上走，凡「比宫格还矮」的祖先（含 aspect-ratio / 限高 / 内联定高）
     就是套在媒体区上的占位框，一律清掉预留高度；碰到包含互动栏或文章边界就停。 */
  function unclipGeometry(host) {
    var out = [];
    var hr = host.getBoundingClientRect();
    var root = host.closest('article, [role="article"]');
    var like = root ? $$('button[aria-label*="点赞"], button[aria-label*="Like"]', root)[0] : null;
    var el = host.parentElement;
    for (var i = 0; el && i < 10; i++, el = el.parentElement) {
      if (el === document.body || el === document.documentElement) break;
      var tag = (el.tagName || '').toLowerCase();
      if (tag === 'article' || tag === 'main' || tag === 'section' ||
          tag === 'header' || tag === 'nav' || tag === 'aside') break;
      if (el.getAttribute('role') === 'article') break;
      if (FRAME_TID.test(el.getAttribute('data-testid') || '')) break;
      if (like && el.contains(like)) break;
      var cs;
      try { cs = getComputedStyle(el); } catch (e) { continue; }
      var r = el.getBoundingClientRect();
      var shortBox = hr.height > 40 && r.height < hr.height - 2;
      var ar = cs.aspectRatio && cs.aspectRatio !== 'auto';
      var maxH = cs.maxHeight && cs.maxHeight !== 'none' && cs.maxHeight !== '0px';
      var fixedInline = /(height|max-height|aspect-ratio)\s*:/i.test(el.getAttribute('style') || '');
      if (shortBox || ar || maxH || fixedInline) {
        applyProps(el, UNCLIP_PROPS);
        var r2 = el.getBoundingClientRect();
        out.push(el.tagName + '.' + (el.getAttribute('class') || '').slice(0, 50) +
          '|h=' + Math.round(r.height) + '->' + Math.round(r2.height) +
          '/ar=' + cs.aspectRatio + '/pb=' + cs.paddingBottom +
          '/maxH=' + cs.maxHeight + '/ov=' + cs.overflow);
      }
    }
    return out;
  }

  function sendDiag(host, cols, unclipped, geo, plus) {
    try {
      var hr = host.getBoundingClientRect();
      var root = host.closest('article, [role="article"]');
      var like = root && $$('button[aria-label*="点赞"], button[aria-label*="Like"]', root)[0];
      var gap = like ? Math.round(like.getBoundingClientRect().top - hr.bottom) : null;
      var chain = [];
      var p = host.parentElement;
      for (var ci = 0; p && ci < 8 && p !== document.body; ci++, p = p.parentElement) {
        try {
          var pcs = getComputedStyle(p);
          chain.push(p.tagName + '.' + (p.getAttribute('class') || '').slice(0, 48) +
            '|h=' + Math.round(p.getBoundingClientRect().height) +
            '/pb=' + pcs.paddingBottom + '/ar=' + pcs.aspectRatio +
            '/pos=' + pcs.position + '/ov=' + pcs.overflow +
            '/disp=' + pcs.display + '/txt=' + (p.textContent || '').replace(/\s+/g, '').length);
        } catch (e) {}
      }
      postDiag('v=2.1.3\ncols=' + cols + ' host=' + Math.round(hr.width) + 'x' + Math.round(hr.height) +
               ' likeGap=' + gap + ' vw=' + window.innerWidth +
               '\nunclip=' + unclipped.join('\nunclip=') +
               '\ngeo=' + geo.join('\ngeo=') +
               '\nchain=' + chain.join('\nchain=') +
               '\nplus=' + plus.hits.join('\nplus=') +
               '\ncand=' + plus.cands.slice(0, 8).join('\ncand='));
    } catch (e) {
      postDiag('v=2.1.3\ndiagErr=' + (e && e.message));
    }
  }

  var reportedHosts = new WeakSet();
  function applyGrid(host, cards, cols) {
    applyProps(host, CONTAINER_PROPS);
    setImp(host, 'grid-template-columns', 'repeat(' + cols + ',minmax(0,1fr))');
    setImp(host, 'gap', GAP + 'px');
    host.setAttribute('data-xwg-grid', '1');
    host.setAttribute('data-xwg-cols', String(cols));
    cards.forEach(function (c) { applyProps(c, CELL_PROPS); });
    var unclipped = fixMediaFrame(host);
    var geo = unclipGeometry(host);
    var plus = hidePlusOverlay(host);
    unclipped.forEach(function (u) {
      var p = hidePlusOverlay(u);
      plus.hits = plus.hits.concat(p.hits);
      plus.cands = plus.cands.concat(p.cands);
    });
    if (!reportedHosts.has(host)) {
      reportedHosts.add(host);
      sendDiag(host, cols, unclipped, geo, plus);
      // 图片懒加载会改变宫格高度：3 秒后再测一次，保证存档的是稳定状态
      setTimeout(function () { try { sendDiag(host, cols, unclipped, geo, plus); } catch (e) {} }, 3000);
      setTimeout(function () { try { sendDiag(host, cols, unclipped, geo, plus); } catch (e) {} }, 8000);
    }
  }

  /* 外壳兜底：正常情况下（main <= 800px）完全不碰 X 三栏；
     仅当页面被其他扩展拉宽时才把 X 原生 1280/256/600/424 几何压回去。 */
  function guardShell() {
    if (window.innerWidth < 1265) return;
    var main = document.querySelector('main[data-testid="primaryColumn"], main');
    if (main && Math.round(main.getBoundingClientRect().width) > 800) {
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
        for (var i = 0; i < grid.children.length; i++) {
          var el = grid.children[i];
          if (/(^|\s)col-start-2(\s|$)/.test(el.getAttribute('class') || '')) continue;
          setImp(el, 'display', 'flex');
          setImp(el, 'flex-direction', 'column');
          setImp(el, 'transform', 'none');
          setImp(el, 'visibility', 'visible');
          setImp(el, 'opacity', '1');
        }
      }
      var col2 = document.querySelector('div[class~="group/app-frame"] div[class~="col-start-2"]');
      if (col2) {
        setImp(col2, 'grid-column-start', '2');
        setImp(col2, 'width', '100%');
        setImp(col2, 'min-width', '0');
        setImp(col2, 'grid-template-columns', '600px 424px');
      }
      var aside = document.querySelector('aside.outline-focus.hidden');
      if (aside) {
        setImp(aside, 'display', 'flex');
        setImp(aside, 'flex-direction', 'column');
        setImp(aside, 'min-width', '0');
      }
      var shells = document.querySelectorAll('.BetterX-layout-shell');
      for (var s = 0; s < shells.length; s++) {
        setImp(shells[s], 'width', '100%');
        setImp(shells[s], 'max-width', '1280px');
        setImp(shells[s], 'margin-left', 'auto');
        setImp(shells[s], 'margin-right', 'auto');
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
    Object.keys(groups).forEach(function (id) {
      var links = groups[id];
      if (links.length < 2) return;
      var seen = [], cards = [];
      links.forEach(function (a) {
        var c = cardOf(a);
        if (c && seen.indexOf(c) === -1) { seen.push(c); cards.push(c); }
      });
      if (cards.length < 2) return;
      var host = cards[0].parentElement;
      if (!host || host === document.body) return;
      if (!cards.every(function (c) { return c.parentElement === host; })) return;
      applyGrid(host, cards, colsFor(cards.length));
    });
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
  window.addEventListener('load', schedule);
  window.addEventListener('popstate', schedule);
  schedule();
})();
