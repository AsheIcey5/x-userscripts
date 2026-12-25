// ==UserScript==
// @name         X 多图宫格浏览（精简重写版）
// @name:en      X Multi-Image Grid (clean rewrite)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      3.1.0
// @description  把同一条推文的多图改成同屏宫格，并让媒体区按宫格真实高度撑开，互动栏/回复不再压在图片上
// @updateURL    https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL  https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @author       WorkBuddy
// @license      MIT
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  var PHOTO = 'a[href*="/status/"][href*="/photo/"]';
  var GAP = 4;
  var ATTR = 'data-xwg-grid';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function imp(el, prop, val) {
    if (!el || !el.style) return;
    try {
      if (el.style.getPropertyValue(prop) !== val || el.style.getPropertyPriority(prop) !== 'important') {
        el.style.setProperty(prop, val, 'important');
      }
    } catch (e) {}
  }

  function statusId(a) {
    var m = (a.getAttribute('href') || '').match(/\/status\/(\d+)\/photo\//);
    return m ? m[1] : null;
  }

  // 一张图「可整体当格子」的最外层：从图片链接往上，直到父层出现第二张图
  function cardOf(a) {
    var el = a;
    while (el.parentElement && el.parentElement !== document.body) {
      var p = el.parentElement;
      if (p.getAttribute('data-testid') === 'cellInnerDiv') break;
      if ($$(PHOTO, p).length > 1) break;
      el = p;
    }
    return el;
  }

  function colCount(n) {
    if (n <= 1) return 1;
    if (n === 2 || n === 4) return 2;
    if (n <= 9) return 3;
    return 4;
  }

  // ---------- 1) 宫格本体 ----------
  function layoutGrid(host, cards, cols) {
    imp(host, 'display', 'grid');
    imp(host, 'grid-template-columns', 'repeat(' + cols + ',minmax(0,1fr))');
    imp(host, 'grid-auto-flow', 'row');
    imp(host, 'grid-auto-rows', 'auto');
    imp(host, 'gap', GAP + 'px');
    imp(host, 'position', 'relative');
    imp(host, 'width', '100%');
    imp(host, 'height', 'auto');
    imp(host, 'max-height', 'none');
    imp(host, 'overflow', 'visible');
    cards.forEach(function (c) {
      imp(c, 'display', 'block');
      imp(c, 'position', 'relative');
      imp(c, 'width', '100%');
      imp(c, 'height', 'auto');
      imp(c, 'min-width', '0');
      imp(c, 'margin', '0');
      imp(c, 'grid-column', 'auto');
      imp(c, 'grid-row', 'auto');
    });
    host.setAttribute(ATTR, '1');
  }

  // ---------- 2) 媒体块识别 + 释放占位高度 ----------
  // 媒体块 = host 往上、仍然不含「推文正文 / 时间 / 互动栏」的最高祖先（不含 article 本体）
  function mediaBlockOf(host) {
    var article = host.closest('article, [role="article"]');
    var marks = [];
    if (article) {
      ['[data-testid="tweetText"]', 'time',
       'button[aria-label*="点赞"]', 'button[aria-label*="Like"]',
       'button[aria-label*="回复"]', 'button[aria-label*="Reply"]'
      ].forEach(function (s) { var e = $(s, article); if (e) marks.push(e); });
    }
    var top = host;
    var p = host.parentElement;
    while (p && p !== document.body && p !== document.documentElement && p !== article) {
      var tag = p.tagName.toLowerCase();
      if (tag === 'main' || tag === 'section' || tag === 'article' || tag === 'header' || tag === 'nav' || tag === 'aside') break;
      var blocked = false;
      for (var i = 0; i < marks.length; i++) {
        if (p.contains(marks[i])) { blocked = true; break; }
      }
      if (blocked) break;
      top = p;
      p = p.parentElement;
    }
    return top;
  }

  // 只清理「host → 媒体块顶」这一段的限高/占位属性，绝不越界到正文或互动栏所在的层
  // 关键：X 把真正的图片层放在「绝对定位」轨道里（position:absolute; inset:0），
  // 外层占位框靠百分比 padding-bottom 撑出预留高度。只清 padding 会让外层塌成 0，
  // 后续互动栏/回复全部压上来。所以必须同时把这段里的绝对定位层拉回文档流。
  function releaseHeight(host) {
    var block = mediaBlockOf(host);
    var el = host;
    var guard = 0;
    while (el && guard++ < 16) {
      imp(el, 'position', 'relative');
      imp(el, 'top', 'auto');
      imp(el, 'right', 'auto');
      imp(el, 'bottom', 'auto');
      imp(el, 'left', 'auto');
      imp(el, 'transform', 'none');
      imp(el, 'float', 'none');
      imp(el, 'height', 'auto');
      imp(el, 'min-height', '0');
      imp(el, 'max-height', 'none');
      imp(el, 'aspect-ratio', 'auto');
      imp(el, 'padding-top', '0');
      imp(el, 'padding-bottom', '0');
      imp(el, 'overflow', 'visible');
      if (el === block) break;
      el = el.parentElement;
    }
  }

  // ---------- 3) 隐藏原生「只显示 5 张」留下的 +N / 十字加号覆盖层 ----------
  function hidePlus(host) {
    var all = $$('[class*="absolute"],[style*="absolute"],[class*="fixed"],[style*="fixed"]', host);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.tagName === 'IMG' || (el.matches && el.matches(PHOTO))) continue;
      var cs;
      try { cs = getComputedStyle(el); } catch (e) { continue; }
      if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
      var txt = (el.textContent || '').replace(/\s+/g, '');
      var isPlus = /^\+\d*$/.test(txt);
      if (!isPlus) {
        var svg = el.querySelector('svg');
        if (svg) {
          var paths = svg.querySelectorAll('path');
          for (var p = 0; p < paths.length; p++) {
            var d = paths[p].getAttribute('d') || '';
            if (d.length < 200 && /(M[^M]*[vh][^M]*M[^M]*[vh]|M[^M]*[VH][^M]*M[^M]*[VH])/i.test(d)) { isPlus = true; break; }
          }
          if (!isPlus && svg.querySelectorAll('line').length >= 2) isPlus = true;
        }
      }
      if (isPlus) imp(el, 'display', 'none');
    }
  }

  // ---------- 4) 诊断：写进标签页标题（始终）；带 #xwgdbg 时另在页面左上角显示详细面板 ----------
  function report(host, cols, n) {
    try {
      var hb = host.getBoundingClientRect();
      var article = host.closest('article, [role="article"]');
      var like = article && ($('button[aria-label*="点赞"]', article) || $('button[aria-label*="Like"]', article));
      var gap = like ? Math.round(like.getBoundingClientRect().top - hb.bottom) : 'NA';
      var block = mediaBlockOf(host);
      var parts = ['XWG3', 'v=3.1.0', 'n=' + n, 'cols=' + cols,
                   'host=' + Math.round(hb.width) + 'x' + Math.round(hb.height), 'gap=' + gap];
      var rows = [];
      var el = host, i = 0;
      while (el && el !== document.body && i < 12) {
        var cs = getComputedStyle(el);
        var r = el.getBoundingClientRect();
        var brief = el.tagName +
          (el.getAttribute('data-testid') ? '#' + el.getAttribute('data-testid') : '') +
          ':h' + Math.round(r.height) + ':top' + Math.round(r.top) +
          ':pb' + Math.round(parseFloat(cs.paddingBottom) || 0) +
          ':ar' + (cs.aspectRatio === 'auto' ? 'A' : 'Y') +
          ':' + cs.position.charAt(0) + cs.overflow.charAt(0) + cs.display.charAt(0) +
          (el === block ? ':BLK' : '');
        parts.push('a' + i + ':' + brief);
        rows.push('a' + i + ' ' + brief + ' cls=' + (el.getAttribute('class') || '').slice(0, 120) +
                  ' style=' + (el.getAttribute('style') || '').slice(0, 200));
        if (el === block) break;
        el = el.parentElement;
        i++;
      }
      document.title = parts.join('|');
      if (location.hash && location.hash.indexOf('xwgdbg') >= 0) {
        var d = document.getElementById('xwg-dbg');
        if (!d) {
          d = document.createElement('pre');
          d.id = 'xwg-dbg';
          d.style.cssText = 'position:fixed;left:0;top:0;z-index:999999;margin:0;padding:4px 6px;max-width:100vw;max-height:100vh;overflow:auto;background:#fff;color:#000;font:11px/1.35 monospace;white-space:pre-wrap;opacity:0.97;pointer-events:none';
          (document.body || document.documentElement).appendChild(d);
        }
        d.textContent = 'XWGDBG ' + new Date().toTimeString().slice(0, 8) + '\n' + parts.join(' | ').replace(/\|a/g, '\na') + '\n' + rows.join('\n');
      }
    } catch (e) {
      document.title = 'XWG3|ERR:' + (e && e.message);
    }
  }

  // ---------- 扫描 ----------
  var reported = [];
  function scan() {
    var groups = {};
    $$(PHOTO).forEach(function (a) {
      var id = statusId(a);
      if (id) (groups[id] || (groups[id] = [])).push(a);
    });
    Object.keys(groups).forEach(function (id) {
      var links = groups[id];
      if (links.length < 2) return;
      var cards = [];
      links.forEach(function (a) {
        var c = cardOf(a);
        if (c && cards.indexOf(c) === -1) cards.push(c);
      });
      if (cards.length < 2) return;
      var host = cards[0].parentElement;
      if (!host || host === document.body) return;
      for (var k = 0; k < cards.length; k++) if (cards[k].parentElement !== host) return;
      var already = host.getAttribute(ATTR) === '1' && host.style.display === 'grid';
      if (!already) {
        var cols = colCount(cards.length);
        layoutGrid(host, cards, cols);
        releaseHeight(host);
        hidePlus(host);
        if (reported.indexOf(host) === -1) {
          reported.push(host);
          report(host, cols, cards.length);
          setTimeout(function () { report(host, cols, cards.length); }, 2500);
          setTimeout(function () { report(host, cols, cards.length); }, 6000);
        }
      }
    });
  }

  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      try { scan(); } catch (e) {}
    }, 150);
  }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class']
  });
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  window.addEventListener('popstate', schedule);
  schedule();
})();
