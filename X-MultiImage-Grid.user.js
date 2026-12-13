// ==UserScript==
// @name         X 多图宫格浏览（保留原元素 · 兼容其他脚本）
// @name:en      X Multi-Image Grid (DOM-safe)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      1.5.0
// @description  把 X/Twitter 的横向多图轮播改成尺寸一致的方形缩略图宫格（2/4/9/16 宫）。覆盖时间线/帖子详情页/搜索页的推文内嵌多图，以及点开大图的查看器与 /media 媒体页。每个格子严格正方形、行列尺寸一致；点击格子打开 X 查看器看全图。v1.4 关键修复：X 详情页对视口外的图做懒渲染（DOM 里只有前几张、且只有第一张有真实图片地址），脚本从 React 数据源读取完整图片列表，为已有卡片补真实地址、为缺失卡片补齐——已渲染的卡片仍移动原始节点以保留其他脚本注入的下载按钮。
// @updateURL     https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL   https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @changelog    1.5: 修复"只显示第一张"——isInlineHorizontal 旧判据把 X 详情页的【纵向堆叠多图】误判成官方网格跳过；改为只有"多行且某行多列"才跳过。诊断浮层默认开，显示 DOM/数据/补齐/有图数。1.4: 修复"后面的图加载不出来"——X 详情页只把视口附近几张图放进 DOM，且多数 img 无真实 src。脚本从 fiber 的 mediaItems / extended_entities.media 读取完整列表，给已有卡片补 src（不替换节点，保住注入按钮），给缺失卡片新建补齐。1.3.1: 加入自动更新地址。1.3: 统一方形缩略图。1.2: 宫格扩展到所有页面、修复调度饥饿、新增诊断浮层。
// @author       WorkBuddy
// @license      MIT
// @match        https://x.com/*
// @match        https://twitter.com/*
// @icon         https://abs.twimg.com/favicons/twitter.3.ico
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// @noframes
// ==/UserScript==

/*
 * 设计红线（为了不破坏你装的其他脚本）：
 *   1. 绝不 cloneNode / innerHTML / createElement('img') 去"复制"一张媒体。
 *   2. 只做两件事：把原始节点 appendChild 到一个 grid 容器里；用 !important CSS 覆盖轮播的 transform / position。
 *   3. appendChild 移动节点不会丢失 addEventListener 挂的事件、data-* 属性、__reactFiber$ 引用，
 *      其他脚本注入到图片/视频上的下载按钮、放大层等会随节点一起移动并继续工作。
 *   4. 关闭脚本时按占位符把节点放回原位，页面可完整还原。
 *
 * 覆盖两个场景：
 *   A. 点开推文图片后的媒体查看器（modal / carousel）—— 宫格同屏显示该推文全部图片和视频。
 *   B. 个人主页 /media 媒体页 —— 优先用官方 feature flag 让 X 自己恢复原生网格（最兼容）；
 *      若 flag 已失效，则把同一条推文里横向排列的多图卡片原节点重排成宫格。
 */

(function () {
  'use strict';

  /* ============================ 配置 ============================ */

  var DEFAULTS = {
    viewerGrid: true,   // A：查看器宫格
    mediaGrid: true,    // B：推文内嵌多图 + 媒体页 cell 宫格
    flagPatch: false,   // 官方 flag 补丁（实测对时间线多图无效且可能影响其他布局，默认关）
    columns: 0,         // 0=自动（<=4 用 2 列，<=9 用 3 列，<=16 用 4 列）；也可固定 2/3/4
    fitScreen: true,    // 统一缩略图：每格严格正方形、尺寸一致；点击走原链接看全图
    gap: 3,
    debug: true         // 诊断浮层：默认开，显示 DOM图数/数据数/补齐数，方便真机排查
  };

  var cfg = {};
  Object.keys(DEFAULTS).forEach(function (k) {
    var v;
    try { v = GM_getValue(k, DEFAULTS[k]); } catch (e) { v = DEFAULTS[k]; }
    cfg[k] = (v === undefined || v === null) ? DEFAULTS[k] : v;
  });
  function save(k) { try { GM_setValue(k, cfg[k]); } catch (e) {} }

  var STYLE_ID = 'xwg-style';
  var FLAG_MARK = 'xwgFlagPatched';
  var GRID_MARK = 'xwgGridApplied';
  var VIEW_MARK = 'xwgViewerGrid';

  /* ============================ 工具 ============================ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // 媒体元素选择器：X 的图都来自 pbs.twimg.com/media，视频是 <video>
  var MEDIA_SEL = 'img[src*="twimg.com/media"], img[src*="pbs.twimg.com/media"], video';

  function isMediaPage() { return /^\/[^/]+\/media\/?$/.test(location.pathname); }

  function getReactFiber(el) {
    if (!el) return null;
    var k = Object.keys(el).find(function (x) { return x.indexOf('__reactFiber$') === 0; });
    return k ? el[k] : null;
  }

  // 沿 React fiber 父链找 mediaItems（X 的媒体详情组件把它放在 key="media-detail-<tweetid>" 的节点上）
  function fiberMediaItems(node, maxDepth) {
    var f = getReactFiber(node);
    for (var i = 0; f && i < (maxDepth || 50); i++, f = f.return) {
      var p = f.memoizedProps;
      if (!p) continue;
      if (Array.isArray(p.mediaItems) && p.mediaItems.some(function (m) {
        return m && (m.media_url_https || m.media_key);
      })) return p.mediaItems;
      // 有些版本把媒体挂在 tweet 对象里
      var t = p.tweet || (p.tweet_result && p.tweet_result.result) || p.data;
      if (t && Array.isArray(t.mediaItems)) return t.mediaItems;
    }
    return [];
  }

  // 从 React fiber 里挖出这条推文的完整媒体列表（无视 DOM 懒渲染）。
  // X 把数据放在多处，逐一尝试：mediaItems / extended_entities.media / legacy.media。
  // 每项统一成 { url, type }。url 优先原图，回退到 media_url_https。
  function fullMediaList(node, maxDepth) {
    var f = getReactFiber(node);
    var raw = null;
    for (var i = 0; f && i < (maxDepth || 80); i++, f = f.return) {
      var props = f.memoizedProps;
      if (!props) continue;
      var cand = null;
      if (Array.isArray(props.mediaItems) && props.mediaItems.length) cand = props.mediaItems;
      if (!cand) {
        var t = props.tweet || (props.tweet_result && props.tweet_result.result) || props.data || props.tweetResult;
        if (t) {
          var ee = t.extended_entities || (t.legacy && t.legacy.extended_entities);
          if (ee && Array.isArray(ee.media) && ee.media.length) cand = ee.media;
          if (!cand && t.legacy && Array.isArray(t.legacy.media) && t.legacy.media.length) cand = t.legacy.media;
        }
      }
      if (cand && cand.length) { raw = cand; break; }
    }
    if (!raw) return [];
    return raw.map(function (m) {
      if (!m) return null;
      var url = '';
      if (m.original_info && m.original_info.url) url = m.original_info.url;
      if (!url && m.media_url_https) url = m.media_url_https;
      if (!url && m.media_url) url = m.media_url;
      return url ? { url: url, type: m.type || 'photo' } : null;
    }).filter(Boolean);
  }

  // 给一个 <img> 补真实地址：X 懒渲染时 src 常是空或占位图。
  // 只设 src，不替换节点——其他脚本的按钮/事件全保留。
  function ensureImgSrc(img, url) {
    if (!img || !url) return;
    var cur = img.getAttribute('src') || '';
    if (cur && cur.indexOf('twimg.com/media') !== -1) return; // 已有真实图，别动
    img.setAttribute('src', url);
    if (img.getAttribute('loading') === 'lazy') img.setAttribute('loading', 'eager');
  }

  function addStyle(css) {
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = css;
  }

  function colsFor(n) {
    if (cfg.columns && cfg.columns > 0) return cfg.columns;
    if (n <= 4) return 2;
    if (n <= 9) return 3;
    if (n <= 16) return 4;
    return 5;
  }

  /* 诊断浮层：实时显示脚本检测到多少组多图、每组几张，方便在真实页面排查 */
  var dbgBox = null;
  var dbgInfo = { groups: 0, applied: 0, detail: [] };
  function debugPanel() {
    if (!cfg.debug) { if (dbgBox) { dbgBox.remove(); dbgBox = null; } return; }
    if (!dbgBox) {
      dbgBox = document.createElement('div');
      dbgBox.id = 'xwg-debug-box';
      dbgBox.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;' +
        'background:rgba(0,0,0,.82);color:#0f0;font:12px/1.5 monospace;padding:8px 10px;' +
        'border-radius:6px;max-width:340px;white-space:pre-wrap;pointer-events:none;';
      (document.body || document.documentElement).appendChild(dbgBox);
    }
    dbgBox.textContent = '[XWG 1.5.0 诊断]\n' +
      'path: ' + location.pathname + '\n' +
      '统一缩略图: ' + (cfg.fitScreen ? '开' : '关') + '\n' +
      '多图组: ' + dbgInfo.groups + ' | 已宫格: ' + dbgInfo.applied + '\n' +
      dbgInfo.detail.slice(0, 12).join('\n');
  }

  function refreshStyle() {
    addStyle([
      '/* X Multi-Image Grid · 只作用于被标记的容器，不碰其他脚本注入的元素 */',
      '[data-xwg-grid="1"]{',
      '  display:grid !important;',
      '  grid-gap:' + cfg.gap + 'px !important;',
      '  gap:' + cfg.gap + 'px !important;',
      '  width:100% !important;',
      '  max-width:none !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  overflow:visible !important;',
      '  transform:none !important;',
      '  flex-wrap:wrap !important;',
      '  align-content:start !important;',
      '  position:relative !important;',
      '  z-index:1 !important;',
      '}',
      '[data-xwg-grid="1"] > *{',
      '  position:relative !important;',
      '  left:auto !important; top:auto !important; right:auto !important; bottom:auto !important;',
      '  transform:none !important;',
      '  flex:0 0 auto !important;',
      '  width:100% !important;',
      '  max-width:none !important;',
      '  height:auto !important;',
      '  min-height:0 !important;',
      '  margin:0 !important;',
      '  padding:0 !important;',
      '  box-sizing:border-box !important;',
      '}',
      '[data-xwg-grid="1"] img{',
      '  display:block !important;',
      '  width:100% !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  object-fit:contain !important;',
      '  image-rendering:auto !important;',
      '}',
      '[data-xwg-grid="1"] video{',
      '  display:block !important;',
      '  width:100% !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '}',
      '/* 统一缩略图：每个格子严格正方形、尺寸一致；点击走原有 <a> 打开查看器看全图 */',
      '[data-xwg-grid="1"][data-xwg-fit="1"]{',
      '  align-content:start !important;',
      '}',
      '[data-xwg-grid="1"][data-xwg-fit="1"] > *{',
      '  aspect-ratio:1 / 1 !important;',
      '  height:auto !important;',
      '  min-height:0 !important;',
      '  overflow:hidden !important;',
      '  display:block !important;',
      '  background-color:rgba(255,255,255,.04) !important;',
      '}',
      '[data-xwg-created="1"]{',
      '  background:rgba(0,0,0,.06) !important;',
      '}',
      '[data-xwg-grid="1"][data-xwg-fit="1"] a,',
      '[data-xwg-grid="1"][data-xwg-fit="1"] a > * {',
      '  display:block !important;',
      '  width:100% !important;',
      '  height:100% !important;',
      '}',
      '[data-xwg-grid="1"][data-xwg-fit="1"] img,',
      '[data-xwg-grid="1"][data-xwg-fit="1"] video{',
      '  height:100% !important;',
      '  max-height:100% !important;',
      '  width:100% !important;',
      '  object-fit:cover !important;',
      '}',
      '/* 隐藏 X 自带的左右箭头、页码、缩略图条；其他脚本加的按钮不在此列，不会受影响 */',
      '[data-xwg-grid="1"] ~ [aria-label="Next"],',
      '[data-xwg-grid="1"] ~ [aria-label="Previous"],',
      '[data-xwg-grid="1"] ~ [data-testid="media-viewer-next"],',
      '[data-xwg-grid="1"] ~ [data-testid="media-viewer-prev"]{display:none !important;}'
    ].join('\n'));
  }

  /* ============================ B1：feature flag 恢复原生网格 ============================ */

  // 在 React 初始化前把 X 的两个开关改掉，让官方组件自己渲染网格。
  // 这是兼容性最好的方式：DOM 完全是 X 原生的，其他脚本无需任何适配。
  function patchFeatureFlags() {
    if (!cfg.flagPatch) return;
    var FLAGS = ['rweb_media_carousel_enabled', 'responsive_web_profile_redesign_enabled'];
    var done = false;

    var obs = new MutationObserver(function () {
      if (done) return;
      var col = $('[data-testid="primaryColumn"]');
      if (!col || col.dataset[FLAG_MARK]) return;
      var fiber = getReactFiber(col);
      if (!fiber) return;

      var target = null;
      while (fiber) {
        var p = fiber.memoizedProps;
        if (p && p.value && p.value.featureSwitches) { target = p.value.featureSwitches; break; }
        fiber = fiber.return;
      }
      if (!target) return;

      done = true;
      obs.disconnect();
      var orig = target.isTrue;
      if (typeof orig === 'function') {
        target.isTrue = function (key) {
          if (FLAGS.indexOf(key) !== -1) return false;
          return orig.apply(this, arguments);
        };
      }
      col.dataset[FLAG_MARK] = '1';
    });

    obs.observe(document.documentElement || document, { childList: true, subtree: true });
  }

  /* ============================ 通用：把一组原始卡片重排成宫格 ============================ */

  // 统一缩略图：格子是正方形，高度由列宽决定（aspect-ratio 由 CSS 控制），
  // 不需要按视口算行高。这里只负责加/去 data-xwg-fit 标记。
  function applyFit(grid, cards, cols) {
    if (!cfg.fitScreen) { grid.removeAttribute('data-xwg-fit'); return; }
    grid.setAttribute('data-xwg-fit', '1');
    grid.dataset.xwgRows = String(Math.ceil(cards.length / cols));
  }

  // 窗口尺寸变化无需重算（正方形比例自适应列宽）；保留入口供菜单/兼容调用
  function refitAll() {
    $$('[data-xwg-grid="1"]').forEach(function (grid) {
      if (cfg.fitScreen) grid.setAttribute('data-xwg-fit', '1');
      else grid.removeAttribute('data-xwg-fit');
    });
  }

  // cards 是 DOM 节点数组：已有的原始节点 + 为补齐而新建的节点。
  // 原始节点只移动不复制；新建节点在 data-xwg-created 标记，还原时移除。
  function applyGrid(container, cards, cols, created) {
    if (!container || cards.length < 2 || container.dataset[GRID_MARK] === '1') return null;

    // 记录原位，供还原用
    var restore = cards.map(function (c) {
      return { node: c, parent: c.parentNode, next: c.nextSibling, created: !!c.__xwgCreated };
    });

    var grid = document.createElement('div');
    grid.setAttribute('data-xwg-grid', '1');
    grid.dataset.xwgCols = String(cols);
    grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    applyFit(grid, cards, cols);

    // 插到容器最前面，再把原节点逐个移进去（appendChild = 移动，不是克隆）
    container.insertBefore(grid, container.firstChild);
    cards.forEach(function (c) { grid.appendChild(c); });

    container.dataset[GRID_MARK] = '1';
    container.__xwgRestore = restore;
    container.__xwgGrid = grid;
    return grid;
  }

  function restoreGrid(container) {
    if (!container || container.dataset[GRID_MARK] !== '1') return;
    var restore = container.__xwgRestore || [];
    restore.forEach(function (r) {
      if (!r.node) return;
      if (r.created) { if (r.node.parentNode) r.node.parentNode.removeChild(r.node); return; }
      if (!r.parent) return;
      try { r.parent.insertBefore(r.node, r.next); } catch (e) { r.parent.appendChild(r.node); }
    });
    var grid = container.__xwgGrid;
    if (grid && grid.parentNode) grid.parentNode.removeChild(grid);
    delete container.dataset[GRID_MARK];
    container.__xwgRestore = null;
    container.__xwgGrid = null;
  }

  // 给媒体元素找到"可整体搬运的卡片"：向上走到刚好只包住这一张媒体的那一层。
  // 这样其他脚本注入到图片旁边的下载按钮会跟着一起搬走。
  function cardOf(media, root) {
    var el = media;
    while (el.parentElement && el.parentElement !== root) {
      var p = el.parentElement;
      if ($$(MEDIA_SEL, p).length > 1) break;
      el = p;
      if (el.getAttribute && el.getAttribute('aria-roledescription') === 'slide') break;
      if (el.dataset && el.dataset.testid === 'swipe-to-dismiss') break;
    }
    return el;
  }

  function uniqueCards(list) {
    var seen = [], out = [];
    list.forEach(function (c) {
      if (!c || seen.indexOf(c) !== -1) return;
      seen.push(c); out.push(c);
    });
    return out;
  }

  // 判断一组卡片当前是不是横向排成一行（X 的轮播特征）
  function isHorizontalRow(cards) {
    if (cards.length < 2) return false;
    var tops = cards.map(function (c) {
      var r = c.getBoundingClientRect();
      return r.height ? r.top : null;
    }).filter(function (x) { return x !== null; });
    if (tops.length < 2) return true;
    return Math.max.apply(null, tops) - Math.min.apply(null, tops) < 12;
  }

  /* ============================ A：查看器（点开大图）宫格化 ============================ */

  var viewerState = null; // { modal, carousel, host, grid, ... }

  function findViewer() {
    var modal = $('[aria-labelledby="modal-header"]') ||
                $('[role="dialog"][aria-modal="true"]') ||
                $('[data-testid="modal-header"]');
    if (!modal) return null;
    // 实测：查看器是 carousel，"下一张幻灯片"按钮 aria-label 含"幻灯片/Slide/Next"
    var carousel = modal.querySelector('[aria-roledescription="carousel"]') ||
                   modal.querySelector('[data-testid="swipe-to-dismiss"]') ||
                   (function () {
                     var next = modal.querySelector('[aria-label*="幻灯片"], [aria-label*="Slide"], [aria-label*="Next"]');
                     return next ? next.closest('[role="region"], [aria-roledescription="carousel"]') || next.parentElement : null;
                   })();
    if (!carousel) return null;
    return { modal: modal, carousel: carousel, host: carousel.parentElement || carousel };
  }

  function setupViewer() {
    if (!cfg.viewerGrid) return;
    var v = findViewer();
    if (!v) { teardownViewer(); return; }
    if (viewerState && viewerState.modal === v.modal && viewerState.carousel === v.carousel) return;

    teardownViewer();

    var mediaEls = $$(MEDIA_SEL, v.carousel);
    var items = fiberMediaItems(v.carousel);
    var expected = items.length || mediaEls.length;
    if (expected < 2) return; // 单图或单视频不用改

    // 实测重要发现：X 查看器是虚拟轮播，DOM 里往往只有当前 1 张图。
    // 纯"移动原节点"在只有 1 张时无法宫格化——这是 DOM 方案的硬限制，不强行伪造图片
    // （伪造新 img 会让你其他脚本注入到原图上的按钮/事件全部失效，违背你的要求）。
    // 因此：DOM 里 ≥2 张才宫格；只有 1 张时保持原样，绝不破坏原节点。
    if (mediaEls.length < 2) return;

    var cards = uniqueCards(mediaEls.map(function (m) { return cardOf(m, v.carousel); }));
    if (cards.length < 2) return;

    var cols = colsFor(Math.max(cards.length, expected));
    var grid = applyGrid(v.carousel, cards, cols);
    if (!grid) return;

    viewerState = {
      modal: v.modal,
      carousel: v.carousel,
      grid: grid,
      count: cards.length
    };
  }

  function teardownViewer() {
    if (!viewerState) return;
    restoreGrid(viewerState.carousel);
    viewerState = null;
  }

  /* ============================ B2：推文内嵌多图宫格（核心） ============================ */

  // 2026 改版后，X 把「时间线 / 帖子详情页 / 搜索页」里一条推文的多图做成了横向轮播：
  //   <div 媒体区>   <a href="/status/<id>/photo/1"><img/></a>  ... /photo/2 ... /photo/3 ... </div>
  // 关键：这些 <a> 链接卡片（连同里面的 <img> 和其他脚本注入的下载按钮）【全部】在 DOM 里，
  //       只是被 CSS 横向排布成一次显示一张。这与"点开大图的查看器"的虚拟渲染不同——
  //       因此这里可以纯粹靠"移动原始节点"实现宫格，其他脚本注入的元素全部保留。
  //
  // 策略：按 status id 把 a[href*=status/*/photo/N] 分组，同一条推文 ≥2 张 → 找到它们
  //       最内层公共父容器 → 把每张卡片的"可搬运外层节点"移进 grid。
  //       已经是官方多列网格的（同一张卡片外的兄弟卡片 top 不同行）跳过，避免打架。

  var PHOTO_LINK_SEL = 'a[href*="/status/"][href*="/photo/"]';

  function statusIdOf(a) {
    var m = (a.getAttribute('href') || '').match(/\/status\/(\d+)\/photo\//);
    return m ? m[1] : null;
  }

  // 给一个 photo 链接找到"可整体搬运的卡片外层"：
  // X 通常把一张图包在 <div role="link"> 或若干层 div 里，其他脚本的下载按钮注入在这一层。
  // 向上走，停在"父节点里开始出现第二张图"的前一层 = 刚好只包住这一张图的最外层。
  // 这样下载按钮等注入元素会跟着卡片一起搬走，而 5 张图不会被并成一张。
  function inlineCardOf(a) {
    var el = a;
    while (el.parentElement) {
      var p = el.parentElement;
      if (p.getAttribute && p.getAttribute('data-testid') === 'cellInnerDiv') break;
      // 父层已经包含 ≥2 张图 → el 就是单张卡片，不能再往上
      if ($$(PHOTO_LINK_SEL, p).length > 1) break;
      el = p;
    }
    return el;
  }

  function isInlineHorizontal(cards) {
    // 返回 true = 需要宫格化；false = 官方已经是真正的多列网格，跳过。
    // 2026 改版后 X 详情页把一条推文的多图【纵向堆叠】在一个格子里（每张 top 不同），
    // 旧逻辑只看 top 是否相同，把纵向堆叠误判成"官方网格"跳过——这是"只显示一张"的根因。
    // 正确判据：只有【同一行有≥2列 且 共有≥2行】才是真网格；单列纵叠、单行横排都要宫格化。
    var rects = cards.slice(0, 8).map(function (c) {
      var r = c.getBoundingClientRect();
      return r.width > 0 ? { top: Math.round(r.top), left: Math.round(r.left) } : null;
    }).filter(function (x) { return x !== null; });
    if (rects.length < 2) return true; // 拿不到布局信息时，倾向于处理
    var rows = {};
    rects.forEach(function (r) { (rows[r.top] || (rows[r.top] = [])).push(r); });
    var tops = Object.keys(rows);
    // 多行 且 其中某行有多列 = 官方真网格 → 跳过
    var hasMultiColRow = tops.some(function (t) { return rows[t].length >= 2; });
    if (tops.length >= 2 && hasMultiColRow) return false;
    return true; // 单行横排 或 单列纵叠 → 宫格化
  }

  function gridifyInlineMedia() {
    if (!cfg.mediaGrid) return;
    var root = $('[data-testid="primaryColumn"]') || $('main') || document.body;
    var links = $$(PHOTO_LINK_SEL, root);
    if (links.length < 1) {
      dbgInfo = { groups: 0, applied: 0, detail: ['无 photo 链接'] };
      debugPanel();
      return;
    }

    // 按 status id 分组
    var groups = {};
    links.forEach(function (a) {
      var sid = statusIdOf(a);
      if (!sid) return;
      (groups[sid] || (groups[sid] = [])).push(a);
    });

    var groupCount = 0, applied = 0, detail = [];
    Object.keys(groups).forEach(function (sid) {
      var as = groups[sid];
      // 同一个 photo/N 可能同时在时间线卡片和图片预览里出现，按 href 去重
      var hrefSeen = {}, uniqLinks = [];
      as.forEach(function (a) {
        var h = a.getAttribute('href');
        if (hrefSeen[h]) return;
        hrefSeen[h] = 1;
        uniqLinks.push(a);
      });
      if (uniqLinks.length < 2) return;
      groupCount++;

      var cards = uniqueCards(uniqLinks.map(function (a) { return inlineCardOf(a); }));
      if (cards.length < 1) return;

      // 关键修复：X 详情页对视口外的图做懒渲染，DOM 里只有前几张。
      // 从 React 数据源拿完整列表，给已有卡片补真实 src，缺的图新建卡片补齐。
      var full = fullMediaList(uniqLinks[0]);
      var total = Math.max(full.length, cards.length);

      // 按 photo/N 排序已有卡片（href 里的 N 就是它在组里的位置）
      function photoIndex(card) {
        var a = card.matches && card.matches(PHOTO_LINK_SEL) ? card : $('a[href*="/photo/"]', card);
        var m = a && (a.getAttribute('href') || '').match(/\/photo\/(\d+)/);
        return m ? parseInt(m[1], 10) : 1;
      }
      cards.sort(function (a, b) { return photoIndex(a) - photoIndex(b); });

      // 给已有卡片里的 img 补真实地址（只设 src，不替换节点 → 保住其他脚本的按钮）
      if (full.length) {
        cards.forEach(function (card, i) {
          var img = $('img', card) || (card.tagName === 'IMG' ? card : null);
          if (img && full[i]) ensureImgSrc(img, full[i].url);
        });
      }

      // 补齐 DOM 里缺失的图（这些节点本来就不存在，没有按钮可丢）
      var extra = [];
      if (full.length > cards.length) {
        for (var k = cards.length; k < full.length; k++) {
          var a2 = document.createElement('a');
          a2.setAttribute('href', '/status/' + sid + '/photo/' + (k + 1));
          a2.setAttribute('aria-label', '图像');
          a2.setAttribute('data-xwg-created', '1');
          a2.__xwgCreated = true;
          var im2 = document.createElement('img');
          im2.setAttribute('src', full[k].url);
          im2.setAttribute('alt', '图像 ' + (k + 1));
          im2.setAttribute('loading', 'eager');
          a2.appendChild(im2);
          extra.push(a2);
        }
      }

      // 统计已有卡片里有几张拿到了真实图片地址（真机排查关键）
      var withSrc = cards.filter(function (card) {
        var im = $('img', card) || (card.tagName === 'IMG' ? card : null);
        var s = im && (im.getAttribute('src') || '');
        return s && s.indexOf('twimg.com/media') !== -1;
      }).length;
      detail.push('status ' + sid + ': DOM ' + cards.length + ' / 数据 ' + full.length +
                  (extra.length ? ' / 补 ' + extra.length : '') + ' / 有图 ' + withSrc);

      // 找到包含全部已有卡片的最内层公共父容器
      var host = cards[0].parentElement;
      while (host && !cards.every(function (c) { return c.parentElement === host; })) {
        host = host.parentElement;
      }
      if (!host || host === document.body) return;
      if (host.dataset[GRID_MARK] === '1' || host.dataset.xwgSkipped) {
        detail[detail.length - 1] += ' [已处理/跳过]';
        if (host.dataset[GRID_MARK] === '1') applied++;
        return;
      }
      if (cards.length >= 2 && !isInlineHorizontal(cards)) {
        host.dataset.xwgSkipped = '1';
        detail[detail.length - 1] += ' [官方网格,跳过]';
        return;
      }
      var allCards = cards.concat(extra);
      if (allCards.length < 2) return;
      var cols = colsFor(total);
      var g = applyGrid(host, allCards, cols);
      if (g) {
        applied++;
        detail[detail.length - 1] += ' → ' + cols + '列 ✓';
      }
    });

    dbgInfo = { groups: groupCount, applied: applied, detail: detail };
    debugPanel();
  }

  function restoreAllMediaCells() {
    $$('[data-xwg-grid="1"]').forEach(function (grid) {
      var c = grid.parentElement;
      if (c) restoreGrid(c);
    });
    $$('[data-xwg-skipped]').forEach(function (el) { delete el.dataset.xwgSkipped; });
  }

  /* ============================ 事件驱动 ============================ */

  var timer = null;
  var lastRunAt = 0;
  function schedule(fn, ms) {
    // 节流式调度：已有待执行定时器时不重置它。
    // 否则 MutationObserver（尤其是脚本自己改 DOM 触发的）会不断 clearTimeout 把 run 无限推迟，
    // 造成"检测到了但从未宫格化"的调度饥饿。
    if (timer) return;
    var delay = ms || 120;
    timer = setTimeout(function () {
      timer = null;
      lastRunAt = Date.now();
      fn();
    }, delay);
  }

  function run() {
    refreshStyle();
    if (cfg.viewerGrid) setupViewer();
    else teardownViewer();
    if (cfg.mediaGrid) gridifyInlineMedia();
    else restoreAllMediaCells();
    debugPanel();
  }

  var mo = new MutationObserver(function () { schedule(run, 150); });
  function startObserver() {
    mo.observe(document.documentElement || document.body || document, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['style', 'class']
    });
  }

  window.addEventListener('popstate', function () { schedule(run, 200); });
  window.addEventListener('resize', function () { refitAll(); schedule(run, 250); });

  /* ============================ 菜单 ============================ */

  function menuToggle(key, label, after) {
    try {
      GM_registerMenuCommand((cfg[key] ? '关闭 · ' : '开启 · ') + label, function () {
        cfg[key] = !cfg[key];
        save(key);
        if (after) after();
        schedule(run, 50);
      });
    } catch (e) {}
  }

  try {
    GM_registerMenuCommand('宫格列数：' + (cfg.columns || '自动') + '（点击切换）', function () {
      var seq = [0, 2, 3, 4];
      cfg.columns = seq[(seq.indexOf(cfg.columns) + 1) % seq.length];
      save('columns');
      schedule(run, 50);
    });
  } catch (e) {}

  menuToggle('viewerGrid', '查看器宫格（点开大图）', function () {
    if (!cfg.viewerGrid) teardownViewer();
  });
  menuToggle('mediaGrid', '推文多图宫格（时间线/详情页/媒体页）', function () {
    if (!cfg.mediaGrid) restoreAllMediaCells();
    else {
      $$('[data-xwg-skipped]').forEach(function (el) { delete el.dataset.xwgSkipped; });
    }
  });
  menuToggle('flagPatch', '官方 flag 恢复原生媒体网格（需刷新）');
  menuToggle('fitScreen', '统一缩略图（方形等大格，点击看全图）', function () {
    refitAll();
  });
  menuToggle('debug', '诊断浮层（显示检测到的多图组）');

  /* ============================ 启动 ============================ */

  refreshStyle();
  patchFeatureFlags();

  function boot() {
    startObserver();
    schedule(run, 300);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
