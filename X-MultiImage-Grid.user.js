// ==UserScript==
// @name         X 多图宫格浏览（保留原元素 · 兼容其他脚本）
// @name:en      X Multi-Image Grid (DOM-safe)
// @namespace    https://greasyfork.org/users/workbuddy
// @version      1.7.42
// @description  把 X/Twitter 的横向多图轮播改成同屏宫格。v1.7.42：左栏导航改为内联 !important 持续守护，修「刷新时出现、随后消失」。
// @updateURL    https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @downloadURL  https://raw.githubusercontent.com/AsheIcey5/x-userscripts/main/X-MultiImage-Grid.user.js
// @changelog    1.7.42: 修左栏导航「刷新瞬间出现、随后消失」。p5 探针（强制 display:flex + 红框）实测左栏 DOM 一直在 div.grid.grow 第一列，主页/探索/通知/…/帖子按钮齐全 —— 推翻此前"DOM 未渲染"的误判；TESTIDS 查不到 AppTabBar_* 只是因为 X 新版左栏不用 data-testid。用户关键线索"刷新时弹出来然后就消失"说明是运行时动态隐藏（React hydration / 后插入的 !important 样式表 / hidden 类），静态样式表规则会被更晚插入的同级规则压过。修复：新增 restoreLeftNav()，在 >=1265px 时对 div.grid.grow 的直接子元素（排除 col-start-2）用 setImp 内联 !important 写回 display:flex / flex-direction:column / transform:none / visibility / opacity，挂到 run()，由既有 MutationObserver(style,class) 持续维持；不写 position/width 以免破坏 sticky 与 grid 列宽。CSS 防线同步去掉粗暴的 position:static / width:256px。1.7.41: 修 1.7.40 自身引入的左侧大片空白/内容区右偏。真机 p1 dump：外壳 1280 居中了，但 div.grid.grow 塌成 256px（margin 0 512px）、cols=256px 0px，div.col-start-2 也 256px 却内部分 600px 424px 硬溢出，main 600 @962、aside 424 @1562，左边空出 962px。根因两处：(1) 给 grid.grow 写 margin-left/right:auto，使它在 column flex 的交叉轴上变成 fit-content，1fr 退化为 0，容器塌成 256px 并被 auto 边距右推 512px；(2) col-start-2 的 grid-column-start:2 被外部样式压掉，落到第一列 256px，占掉左栏位置。修复：grid.grow 改 width:100% + margin:0 + 256px minmax(0,1fr)；col-start-2 钉 grid-column-start:2 + width:100%；全部加 html:root>body 前缀提高特异性（p4 探针实测：grid.grow 1280 @450 cols=256px 1024px、col-start-2 1024 @706、main 600 @706、aside 424 @1306、主图 519 正常）。另：左侧导航 DOM 确实未渲染（TESTIDS 只有 SearchBox_Search_Input，无 AppTabBar_*），唯一 header 在 x=-451 屏外，属其他扩展/脚本所致，CSS 无法凭空生成 DOM。1.7.40: 真正修复主页/资料页整页变宽、左右功能栏消失、滚动大段空白。根因：1.7.39 的兜底 CSS 只命中 .BetterX-layout-shell / .BetterX-layout-sidebar，但真机 dump 显示 html 上只有 BetterX-media-grid-enabled、祖先链根本没有 .BetterX-layout-shell，规则零命中；X 外壳 div[class~="group/app-frame"].mx-auto 的 max-width 被压成 none、div.grid.grow 与 div.col-start-2 都退化成单列 2180px，主栏占满整屏、左右栏被挤出、单图 2099px 纵叠出巨大空白。现改为只认 X 原生类名，在 >=1265px 视口把外壳钉回 1280 居中、grid.grow 两列(256px + 自适应)、col-start-2 两列(600px 主栏 + 424px 右栏)，并恢复被 .hidden 藏掉的右栏；不依赖任何第三方类名，也不改 X 的 display/flex 骨架（沿用 1.7.39 实测成功的 1280/256/600/424/主图 519 几何）。1.7.39: 修资料页整页变宽/左右功能栏消失（真机数据：BetterX 布局增强在 X 新版资料页走旧版回退，给祖先链加 .BetterX-layout-shell 并把 max-width 写成 none、隐藏 .BetterX-layout-sidebar；实测外壳 2180 宽、main 2181、单图 2099）。现用更高优先级 CSS 将外壳压回 X 原生 1280 居中并恢复右栏显示（实测 1280 居中、左栏 256/主栏 600/右栏 424、主图 519 正常）；仅命中 BetterX 类，无该类时零影响。1.7.36: 修资料页（全单图、无宫格）左右功能栏消失。根因：v1.7.34 的防爆兜底只给「媒体→article」补 min-width:0，article 以上的主栏/布局层仍是 min-width:auto，单图固有宽度通过 min-content 把主栏顶到 2180；且对单图组也把媒体容器改成 6 列（可能缩小大图）。现整条链补到 body 的 min-width:0（不再写 max-width:100% 以免覆盖 X 的 max-width:600px）、6 列改写只给多图组、新增 stabilizeColumn 对主栏+main 祖先常驻 min-width:0；新增 PROFILE 复现测试（旧 1/7 → 新 7/7）。1.7.35: 修主页左右功能栏再次消失（真机：视口 2138，3 图宫格 3×698+4=2098px，主栏被撑到 2098，侧栏被挤出）。根因：clampGridWidth 把被撑爆的主栏 2098（< 视口 2134）当合法宽度基准并缓存进 __xwgBaseW；healOverflow 兜底宽度又写成 vw-40=2098，死锁。现基准宽度超过 X 主栏上限 600+8 一律跳过，兜底=min(vw-40,600)，并重新钳制历史缓存。1.7.34: 修"两边功能栏消失"——X 新版详情页原生 6 列媒体网格(1fr=minmax(auto,1fr))被大图固有宽度撑到视口宽，flex 项不收缩把左右侧栏挤出屏幕。分组一开始就给媒体共同父容器到 article 的每一层加 min-width:0/max-width:100%，原生 grid 轨道改 repeat(6,minmax(0,1fr)) 防爆；同时 1.7.33 的现场取证保留（?xwgdiag 标题输出 links/分组/卡片/父容器/宽度/异常）。1.7.33: 现场取证版——当出现整页被撑宽/两边功能栏消失（?xwgdiag 显示 GAP-nogrid）时，在标题输出 links/分组/卡片/父容器/宽度与异常，用于定位新版 X DOM 下未宫格的原因。1.7.32: 格子复位 grid-column/grid-row/grid-area（修 5 图等格子跨列导致每格独占一行、567px 巨型格与空白）。1.7.31: 关键布局属性改内联 !important（真机：已打标 data-xwg-grid=1/cols=3，但计算值仍是 X 原生的 grid-template-rows:518.848px 518.848px 344.902px×3、格子宽 519=整列，5 张图照旧按单列纵叠堆成 2088px，页面出现大段空白/整块巨图）。根因：X 运行时生成的强优先级样式表规则（!important）在级联中压过我们的样式表规则。现改为把关键布局属性（display/grid-template-columns:repeat(N,1fr)/grid-template-rows:none/grid-auto-rows/gap/width/height/overflow/transform 等，以及格子的 position/width/height/margin/padding）同时写**内联 !important**（setProperty 第三参 important），任何样式表都压不过；并处理 React 重写 style 属性后的自动恢复（MutationObserver→run 重新写回）。另新增 X-Override-Test（模拟 X 晚插入的更高优先级 !important 样式 + React 重写 style 属性），旧版 v1.7.30 对照 3/9（rows 仍为 519/519/345/345/345、容器 2081、空白 1370），新版 9/9（3 列、2 行 190×2、容器 383、空白 2）；DUAL 13/13、CONVERGE 9/9 无回归。1.7.30: 修复主页再次空白(占位框识别改内容高=0)。1.7.29: 诊断带版本号。1.7.28: grid-template-rows 复位。1.7.26: need 少算整行。1.7.24: slack 须由 padding-bottom 解释。1.7.21: 修复详情页回归。1.7.18: 修复 min-height 正反馈。
// @author       WorkBuddy
// @license      MIT
// @match        https://x.com/*
// @match        https://twitter.com/*
// @icon         https://abs.twimg.com/favicons/twitter.3.ico
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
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
    columns: 0,         // 0=自适应：每行张数≈图片数（2/3/4 张各占满一行），更多则 4 列换行
    fitScreen: true,    // 等高方格：每格严格正方形、横竖图裁成一样大、行内整齐（v1.6.2 恢复）
    gap: 3,
    debug: false        // 诊断浮层：默认关闭（v1.5/1.6 排查用，正式版关掉）
  };

  var cfg = {};
  Object.keys(DEFAULTS).forEach(function (k) {
    var v;
    try { v = GM_getValue(k, DEFAULTS[k]); } catch (e) { v = DEFAULTS[k]; }
    cfg[k] = (v === undefined || v === null) ? DEFAULTS[k] : v;
  });
  function save(k) { try { GM_setValue(k, cfg[k]); } catch (e) {} }

  // 一次性迁移：v1.5/1.6 诊断浮层默认开，很多用户浏览器里已存下 debug=true。
  // 升级到 1.6.1 时强制关一次；此后完全尊重用户从菜单手动开关的选择。
  try {
    if (!GM_getValue('xwgDebugMigrated161', false)) {
      GM_setValue('debug', false);
      cfg.debug = false;
      GM_setValue('xwgDebugMigrated161', true);
    }
  } catch (e) {}

  // 一次性迁移：v1.6.1 把 fitScreen 默认改成 false 并可能已存进 GM 值，
  // 升级到 1.6.2 时强制恢复等高方格；此后尊重用户从菜单手动切换。
  try {
    if (!GM_getValue('xwgFitMigrated162', false)) {
      GM_setValue('fitScreen', true);
      cfg.fitScreen = true;
      GM_setValue('xwgFitMigrated162', true);
    }
  } catch (e) {}

  // 一次性迁移：v1.7.6 把历史存下的固定列数清回"自适应"。
  // X 改成官方 3 列网格后，若浏览器里存过 columns=3，脚本会一直按 3 列渲染，
  // 与"多图 4 列换行"的预期不一致，也让高度/操作栏计算全部按错的列数走。
  try {
    if (!GM_getValue('xwgColsReset176', false)) {
      GM_setValue('columns', 0);
      cfg.columns = 0;
      GM_setValue('xwgColsReset176', true);
    }
  } catch (e) {}

  var STYLE_ID = 'xwg-style';
  var FLAG_MARK = 'xwgFlagPatched';
  var GRID_MARK = 'xwgGridApplied';
  // ★ v1.7.29：诊断里必须带版本号。这一轮我反复把"真机跑的是旧副本"误判成"修复无效"，
  //   根本原因就是标题里没有版本号 —— 读到旧数据也无法分辨。以后一眼可辨。
  var SCRIPT_VER = '1.7.42';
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

  // 有界递归：在对象树里找"媒体数组"（extended_entities.media / mediaItems / 直接含 media_url_https 的数组）。
  // 跳过 fiber 自引用字段(return/alternate/stateNode)，用 budget 限制遍历量防止卡顿。
  function findMediaArray(obj, depth, budget) {
    if (!obj || typeof obj !== 'object' || depth > 7 || budget.n <= 0) return null;
    budget.n--;
    if (obj.extended_entities && Array.isArray(obj.extended_entities.media) && obj.extended_entities.media.length) return obj.extended_entities.media;
    if (Array.isArray(obj.mediaItems) && obj.mediaItems.length && obj.mediaItems.some(function (m) { return m && (m.media_url_https || m.media_key); })) return obj.mediaItems;
    if (Array.isArray(obj.media) && obj.media.length && obj.media.some(function (m) { return m && (m.media_url_https || m.media_key); })) return obj.media;
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === 'return' || k === 'alternate' || k === 'stateNode' || k === '_owner' || k === 'owner') continue;
      var v = obj[k];
      if (v && typeof v === 'object') {
        var r = findMediaArray(v, depth + 1, budget);
        if (r) return r;
      }
    }
    return null;
  }

  // 从 React fiber 里挖出这条推文的完整媒体列表（无视 DOM 懒渲染/折叠成"+"）。
  // v1.7.0：X 现在 DOM 只渲染前 6 张、第 7+ 折叠进"+"，且数据可能移到 memoizedState(hooks)
  // 或 tweet_results(复数) 等新路径；旧的"只查 memoizedProps 固定字段"挖不到 → 只显示 6 张。
  // 改为：常规字段优先（快），再对每层 props / memoizedState 做有界递归兜底。
  // 每项统一成 { url, type }。url 优先原图，回退到 media_url_https。
  function fullMediaList(node, maxDepth) {
    var f = getReactFiber(node);
    var budget = { n: 30000 };
    var raw = null, from = 'none';
    for (var i = 0; f && i < (maxDepth || 80); i++, f = f.return) {
      var props = f.memoizedProps;
      var cand = null;
      if (props) {
        if (Array.isArray(props.mediaItems) && props.mediaItems.length) { cand = props.mediaItems; from = 'props.mediaItems'; }
        if (!cand) {
          var t = props.tweet || (props.tweet_result && props.tweet_result.result) ||
                  (props.tweet_results && props.tweet_results.result) ||
                  (props.tweetResult && props.tweetResult.result) || props.data;
          if (t) {
            var ee = t.extended_entities || (t.legacy && t.legacy.extended_entities);
            if (ee && Array.isArray(ee.media) && ee.media.length) { cand = ee.media; from = 'tweet.extended_entities'; }
            if (!cand && t.legacy && Array.isArray(t.legacy.media) && t.legacy.media.length) { cand = t.legacy.media; from = 'tweet.legacy.media'; }
          }
        }
      }
      // 兜底：递归挖 props / hooks state
      if (!cand && props) { cand = findMediaArray(props, 0, budget); if (cand) from = 'props.deep'; }
      if (!cand && f.memoizedState) { cand = findMediaArray(f.memoizedState, 0, budget); if (cand) from = 'state.deep'; }
      if (cand && cand.length) { raw = cand; break; }
    }
    window.__xwgDiag = raw ? ('found=' + raw.length + ' via=' + from) : 'found=0';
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
    // 内容相同就不重写，避免 MutationObserver 因脚本自身的 style 变动反复触发
    if (el.textContent !== css) el.textContent = css;
  }

  // v1.7.7 自适应列数：按"每格尽量大"挑列数，列越少格子越大。
  //   旧版 5~8 张一律 4 列 → 6 张排 4+2、7 张排 4+3，每格只有 1/4 栏宽（约 140px），用户反馈"图太小"。
  //   现在按张数选列：
  //     1→1、2→2、3→3   一张占满一行，最自然
  //     4→2            2×2 四宫格，比一排 4 张小图大一倍，也与 X 原生四宫格一致
  //     5~9→3          5=3+2、6=3×2、7=3+3+1、8=3+3+2、9=3×3，每格 1/3 栏宽（比 4 列大 ~35%）
  //     10+→4          再多只 4 列，避免单格窄到看不清
  // 想要固定列数可在油猴菜单里把"宫格列数"切到 2/3/4。
  function colsFor(n) {
    if (cfg.columns && cfg.columns > 0) return cfg.columns;
    if (n <= 1) return 1;
    if (n === 2) return 2;
    if (n === 3) return 3;
    if (n === 4) return 2;
    if (n <= 9) return 3;
    return 4;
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
    // 实时校验：当前 DOM 里真正带 grid 标记的容器和格子数量（React 重渲染后仍能看到真实状态）
    var liveGrids = $$('[data-xwg-grid="1"]').length;
    var liveCells = $$('[data-xwg-grid="1"] > [data-xwg-cell="1"]').length;
    var text = '[XWG 1.6.7 诊断]\n' +
      'path: ' + location.pathname + '\n' +
      '统一缩略图: ' + (cfg.fitScreen ? '开' : '关') + '\n' +
      '多图组: ' + dbgInfo.groups + ' | 已宫格: ' + dbgInfo.applied + '\n' +
      '存活格子: ' + liveCells + '（容器 ' + liveGrids + '）\n' +
      dbgInfo.detail.slice(0, 12).join('\n');
    if (dbgBox.textContent !== text) dbgBox.textContent = text;
  }

  function refreshStyle() {
    addStyle([
      '/* v1.7.40 外壳守卫：只认 X 原生类名，不依赖任何第三方扩展注入的类。',
      '   真机 dump：app-frame 的 max-width 被写成 none，grid.grow 与 col-start-2 都退化成单列 2180px，',
      '   main 2181、单图 2099、aside.outline-focus.hidden 被 display:none —— 左右功能栏全消失。',
      '   1.7.39 只命中 .BetterX-layout-shell，真机上根本没有该类，规则零命中，所以一直没修好。',
      '   仅在 >=1265px 宽屏把三栏几何钉回 X 原生 1280 居中；窄屏完全不介入。 */',
      '@media (min-width:1265px){',
      'html:root>body div[class~="group/app-frame"][class~="mx-auto"]{width:100% !important;max-width:1280px !important;margin-left:auto !important;margin-right:auto !important;}',
      '/* 关键：不能用 margin:auto 让 grid.grow 在 column flex 里变成 fit-content —— 那样 1fr 会退化成 0、',
      '   整个容器塌成 256px 并被 auto 边距推到右侧 512px，视觉上就是左边一大片空白、内容区右偏。',
      '   必须显式 width:100% + margin:0，让第二列真正吃到 1024px。 */',
      'html:root>body div[class~="group/app-frame"][class~="mx-auto"] > div.grid.grow{width:100% !important;max-width:1280px !important;margin-left:0 !important;margin-right:0 !important;grid-template-columns:256px minmax(0,1fr) !important;}',
      '/* col-start-2 的 grid-column-start:2 被外部样式压掉时会落到第一列(256px)，把左栏位置占掉；',
      '   这里用内联级优先级钉回第 2 列并给足 1024px，内部再分 600 主栏 + 424 右栏。 */',
      'html:root>body div[class~="group/app-frame"] div.col-start-2{grid-column-start:2 !important;width:100% !important;min-width:0 !important;grid-template-columns:600px 424px !important;}',
      'html:root>body aside.outline-focus.hidden{display:flex !important;flex-direction:column !important;min-width:0 !important;}',
      '/* 左栏导航：X 新版资料页/主页下，第一列这个容器会被外部高优先级规则设成 display:none',
      '   （TESTIDS 里查不到 AppTabBar_* 是因为新版左栏不用 data-testid，不是 DOM 被删了）。',
      '   p5 探针实测：强制 display 后主页/探索/通知/…/帖子按钮全部回到第一列。',
      '   用 :not([class~="col-start-2"]) 严格排除主栏容器，绝不碰 600/424 两列几何。 */',
      'html:root>body div.grid.grow > *:not([class~="col-start-2"]){display:flex !important;flex-direction:column !important;transform:none !important;visibility:visible !important;opacity:1 !important;}',
      'html:root>body header[role="banner"]{display:flex !important;flex-direction:column !important;}',
      '}',
      '/* 兼容旧版 BetterX 布局回退：若出现这些类，同样压回 1280 并恢复右栏 */',
      'html body .BetterX-layout-shell{width:100% !important;max-width:1280px !important;margin-left:auto !important;margin-right:auto !important;align-items:stretch !important;justify-content:normal !important;}',
      'html body .BetterX-layout-sidebar{display:flex !important;flex-direction:column !important;min-width:0 !important;}',
      '/* X Multi-Image Grid · 只作用于被标记的容器，不碰其他脚本注入的元素 */',
      '/* v1.6.4 安全修复：unclip 只能解除高度限制，绝不能改布局模式。',
      '   v1.6.2 曾在这里写 display:block / width:100% / position:relative / flex，',
      '   一旦标记越界打到 X 的三栏布局容器，就会把左右侧栏挤出视口（主页版面全塌）。',
      '   现在只保留 height/padding/overflow 这类纯高度属性：即便标记再打错，也仅影响高度，',
      '   绝不会改变 display/width/position，页面框架永远安全。 */',
      '[data-xwg-unclip="1"]{',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  min-height:0 !important;',
      '  padding-top:0 !important;',
      '  padding-bottom:0 !important;',
      '  overflow:visible !important;',
      '  contain:none !important;',
      '  aspect-ratio:auto !important;',
      '  /* v1.6.6：加回 relative + inset 复位，让 absolute 媒体框回到文档流撑高。',
      '     不加 display/width/flex——markAncestors 已严格锁在 article 内，绝不越界到三栏容器 */',
      '  position:relative !important;',
      '  top:auto !important; bottom:auto !important; left:auto !important; right:auto !important;',
      '  inset:auto !important;',
      '}',
      '/* 列数由 data-xwg-cols 驱动（data 属性不触发本脚本的 MutationObserver，避免自激循环） */',
      // ★ v1.7.14：媒体框高度锁定 —— 关键是**同时压住 padding-bottom**。
      //   真机实测（?xwgdiag 读到的真实数据）：
      //     walk=153-535[h382 pb=0] > 153-535[h382] > 153-658[h505 pt=0 pb=505.312px]
      //   X 是用「百分比 padding-bottom」撑出媒体框的宽高比（505.312px 正好≈宽度×比例），
      //   不是用 height。所以只在 height/max-height 上做文章根本压不住：框仍是 505 高，
      //   宫格 382 排在顶部，底部多出的 ~123px 就是用户看到的空白。
      //   另外 v1.7.13 用的 var(--xwg-h) 有致命缺陷：变量写在内联 style 上，
      //   React 重渲染清掉内联变量后 var() 解析失败 → 整条声明失效 → height 回退 auto，
      //   于是"闪一下又恢复"。现在改为**纯属性值**（由 JS 写入 px），不依赖任何变量。
      '[data-xwg-frame="1"]{',
      '  min-height:0 !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  padding-top:0 !important;',
      '  padding-bottom:0 !important;',
      '  overflow:hidden !important;',
      '  aspect-ratio:auto !important;',
      '}',
      // 收窄模式：把框的可用高度钉死成宫格高度（--xwg-h 仅作增强，缺失时 min-height 仍由下面兜底）
      '[data-xwg-frame="1"][data-xwg-frame-mode="shrink"]{',
      '  min-height:0 !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  overflow:hidden !important;',
      '}',
      '[data-xwg-frame="1"][data-xwg-frame-mode="grow"]{',
      '  min-height:0 !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  padding-top:0 !important;',
      '  padding-bottom:0 !important;',
      '  overflow:visible !important;',
      '}',
      '[data-xwg-grid="1"][data-xwg-cols="2"]{grid-template-columns:repeat(2,minmax(0,1fr)) !important;}',
      '[data-xwg-grid="1"][data-xwg-cols="3"]{grid-template-columns:repeat(3,minmax(0,1fr)) !important;}',
      '[data-xwg-grid="1"][data-xwg-cols="4"]{grid-template-columns:repeat(4,minmax(0,1fr)) !important;}',
      '[data-xwg-grid="1"][data-xwg-cols="5"]{grid-template-columns:repeat(5,minmax(0,1fr)) !important;}',
      // ★★★ v1.7.28 关键：只覆盖了 columns，**漏掉了 rows**。
      //   X 自己的媒体容器本来就是 grid（它要排自己的轮播），会带预设行数。
      //   真机 BOX 实测：3 格 3 列本应只占 1 行（187px），但容器 ch=381 ≈ 2 行，
      //   innerDead=192 —— 第二行整个空着，就是详情页那条残留空白。
      //   这里把行模板一并复位成"由内容决定"，容器高度就只跟格子数有关。
      '[data-xwg-grid="1"]{',
      '  grid-template-rows:none !important;',
      '  grid-auto-rows:auto !important;',
      '}',
      '[data-xwg-grid="1"]{',
      '  display:grid !important;',
      '  grid-gap:' + cfg.gap + 'px !important;',
      '  gap:' + cfg.gap + 'px !important;',
      '  width:100% !important;',
      '  /* ★ v1.7.10：必须有确定的宽度下限，否则 1fr 在"宽度由内容决定"的父级里',
      '     会退化成图片固有宽度（三列各 860px → 容器 2600px → 撑破主栏、左右侧栏被挤到视口外）。',
      '     min-width:0 断开 min-content 循环；max-width:100% 保证永不超出父级宽度。 */',
      '  min-width:0 !important;',
      '  max-width:100% !important;',
      '  box-sizing:border-box !important;',
      '  /* v1.7.9：X 会在轮播轨道/媒体容器上预留"单张大图"的 min-height（首页 3 图排一行时',
      '     宫格只有 200px、容器却占 660px → 宫格和操作栏之间一大块空白）。容器自身也必须清掉 */',
      '  min-height:0 !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  overflow:visible !important;',
      '  transform:none !important;',
      '  flex-wrap:wrap !important;',
      '  align-content:start !important;',
      '  position:relative !important;',
      '  z-index:1 !important;',
      '}',
      '[data-xwg-grid="1"] > [data-xwg-cell="1"]{',
      '  position:relative !important;',
      '  left:auto !important; top:auto !important; right:auto !important; bottom:auto !important;',
      '  transform:none !important;',
      '  opacity:1 !important;',
      '  visibility:visible !important;',
      '  display:block !important;',
      '  flex:0 0 auto !important;',
      '  width:100% !important;',
      '  /* v1.7.10：格子也要断开 min-content（grid 项默认 min-width:auto），否则大图撑开列宽 */',
      '  min-width:0 !important;',
      '  max-width:100% !important;',
      '  height:auto !important;',
      '  min-height:0 !important;',
      '  margin:0 !important;',
      '  padding:0 !important;',
      '  box-sizing:border-box !important;',
      '  /* ★★★ v1.7.32 真机实测：5 图推文虽然列数已变 3 列（gtc=186.9×3），但格子仍是 567×567（整宽），',
      '     且行高呈 566.8 / 566.8 / 376.9×3 —— 前两格 span 3 列、后三格 span 2 列，每格独占一行。',
      '     这是 X 自己的格子级网格定位（grid-column/grid-row/grid-area 等，来自原子样式）。',
      '     不重置它们，格子就永远跨列铺满整行，3 列轨道形同虚设，5 张图照旧纵叠成 2852px。',
      '     同样用内联 !important 把格子复位成「自动占 1 格」。 */',
      '  grid-column:auto !important;',
      '  grid-row:auto !important;',
      '  grid-area:auto !important;',
      '  align-self:stretch !important;',
      '  justify-self:stretch !important;',
      '}',
      '/* 容器里非卡片的直接子节点（X 的轮播控件/计数器）不占格子；其他脚本注入的按钮都在卡片内部，不受影响 */',
      '[data-xwg-grid="1"] > :not([data-xwg-cell="1"]):not(#xwg-debug-box){',
      '  display:none !important;',
      '}',
      '[data-xwg-grid="1"] img{',
      '  display:block !important;',
      '  width:100% !important;',
      '  max-width:100% !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '  object-fit:contain !important;',
      '  image-rendering:auto !important;',
      '}',
      '[data-xwg-grid="1"] video{',
      '  display:block !important;',
      '  width:100% !important;',
      '  max-width:100% !important;',
      '  height:auto !important;',
      '  max-height:none !important;',
      '}',
      '/* 统一缩略图：每个格子严格正方形、尺寸一致；点击走原有 <a> 打开查看器看全图 */',
      '[data-xwg-grid="1"][data-xwg-fit="1"]{',
      '  align-content:start !important;',
      '}',
      '[data-xwg-grid="1"][data-xwg-fit="1"] > [data-xwg-cell="1"]{',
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
      '/* v1.6.3 修复「点图片误触发其他脚本」：旧版 a > * 把 a 的所有子元素（含其他脚本',
      '   注入在 a 内的下载按钮）都拉伸到 100%×100%，按钮可点击盒子铺满整格，点哪都触发下载。',
      '   现在只让 a 本身填满格子（点图片=打开 X 查看器），不再碰 a 的子元素尺寸。 */',
      '[data-xwg-grid="1"][data-xwg-fit="1"] a{',
      '  display:block !important;',
      '  width:100% !important;',
      '  height:100% !important;',
      '  position:relative !important;',
      '  z-index:2 !important;',
      '}',
      '/* 只有确实包住图片的包装层才填满（:has 仅命中含 img/video 的 div，不误伤注入按钮） */',
      '[data-xwg-grid="1"][data-xwg-fit="1"] a > div:has(img),',
      '[data-xwg-grid="1"][data-xwg-fit="1"] a > div:has(video){',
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
      '/* 其他脚本注入的交互元素（下载/放大按钮）恢复自然尺寸、置于上层，只在自身区域响应点击 */',
      '[data-xwg-grid="1"] button,',
      '[data-xwg-grid="1"] [role="button"],',
      '[data-xwg-grid="1"] a button,',
      '[data-xwg-grid="1"] a [role="button"]{',
      '  width:auto !important;',
      '  height:auto !important;',
      '  max-width:none !important;',
      '  max-height:none !important;',
      '  min-width:0 !important;',
      '  min-height:0 !important;',
      '  flex:0 0 auto !important;',
      '  z-index:10 !important;',
      '}',
      '/* 隐藏 X 自带的左右箭头、页码、缩略图条；其他脚本加的按钮不在此列，不会受影响 */',
      '[data-xwg-grid="1"] ~ [aria-label="Next"],',
      '[data-xwg-grid="1"] ~ [aria-label="Previous"],',
      '[data-xwg-grid="1"] ~ [data-testid="media-viewer-next"],',
      '[data-xwg-grid="1"] ~ [data-testid="media-viewer-prev"]{display:none !important;}',
      '/* v1.6.7 修复详情页「操作栏被挤进宫格空位、看得见但点不了」：',
      '   合集里图片少于整行时，X 会把回复/点赞/分享等操作栏排进媒体区的空网格位，',
      '   且宫格容器 z-index:1 盖住它。命中检测后给操作栏打标，强制占满整行排到图片下方、提层恢复点击。 */',
      '/* 位移(push)由 JS 按实测用 transform 施加，这里只负责提到宫格上层并复位固定定位残留 */',
      '[data-xwg-actionbar="1"]{',
      '  z-index:5 !important;',
      '}'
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

  // ★ v1.7.10：给宫格钉死宽度基准，修复"整页被拉到全屏、左右功能栏消失"。
  //   现象：详情页 3 图，每格被撑到 ~860px、容器宽 ~2600px，主栏被撑破，X 的左右栏被推出视口。
  //   根因：宫格容器的父级是"宽度由内容决定"的容器（absolute 轨道 / shrink-to-fit flex）。
  //         `width:100%` 在这种父级里没有确定基准，`repeat(3,minmax(0,1fr))` 的 1fr 会退回
  //         按 min-content（= 图片固有宽度）分配 → 容器越算越宽 → 页面横向溢出。
  //   修法：从容器往上找第一个"宽度不超过视口"的祖先当作宽度基准，取它的内容宽度（clientWidth 减左右
  //         padding），把容器宽度钉成 px。px 是确定值，1fr 立刻变成 (基准宽 - gap)/列数，循环被断开。
  //         基准宽度变了（窗口缩放 / 侧栏展开）会重算；容器本来不超宽时不动它，避免干扰 X 原生布局。
  // ★ v1.7.35：X 桌面版主栏固定 600px。祖先一旦宽过 600+8 就是被内容撑爆的
  //   （2026-12-23 真机主页：3 图宫格被钉成 3×698+4=2098px，主栏被撑到 2098，视口 2138 → 侧栏全被挤出）。
  //   旧版把它当"合法基准"钉进 __xwgBaseW，刷新后也回不来，还让 healOverflow 每次都"兜底"成 vw-40=2098。
  //   现在任何超过 X 主栏上限的宽度一律不能当基准，兜底宽度也必须钳到 ≤600。
  var XWG_MAX_COL = 600;
  function clampGridWidth(container) {
    if (!container || !container.getBoundingClientRect) return;
    var gr = container.getBoundingClientRect();
    if (!gr.width) return;
    var docW = document.documentElement.clientWidth || window.innerWidth || 0;
    var base = 0, el = container.parentElement;
    for (var i = 0; el && i < 8; i++, el = el.parentElement) {
      if (el === document.body || el === document.documentElement) break;
      var r = el.getBoundingClientRect();
      if (r.width < 120) continue;
      if (docW && r.width > docW - 4) continue; // 已被撑爆的祖先不能当基准，继续往上找
      if (r.width > XWG_MAX_COL + 8) continue;  // v1.7.35：超过 X 主栏宽度 → 也是被撑爆的，不能当基准
      var cs = window.getComputedStyle(el);
      var inner = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      if (inner >= 120) { base = inner; break; }
    }
    // 找不到合适基准（整条链都被撑爆）→ 用视口宽兜底，但绝不大于 X 主栏宽度
    if (!base && docW) base = Math.min(docW - 40, XWG_MAX_COL);
    if (!base) return;
    base = Math.min(Math.floor(base), XWG_MAX_COL);
    var over = gr.width > base + 2;
    var pinned = container.__xwgBaseW || 0;
    if (!over && !pinned) return;        // 从未溢出也没钉过宽 → 不干预 X 原生布局
    if (pinned === base) {
      // 已按这个基准钉过；但 forceGridLayout 每轮会把 width 写回 100%，这里重新用 px 压住
      if (container.style.getPropertyValue('width') !== base + 'px') {
        container.style.setProperty('width', base + 'px', 'important');
        container.style.setProperty('max-width', base + 'px', 'important');
      }
      return;
    }
    container.__xwgBaseW = base;
    container.style.setProperty('width', base + 'px', 'important');
    container.style.setProperty('max-width', base + 'px', 'important');
  }
  function unclampGridWidth(container) {
    if (!container || !container.style) return;
    if (container.__xwgBaseW || container.__xwgForcedW) {
      container.style.removeProperty('width');
      container.style.removeProperty('max-width');
      container.__xwgBaseW = 0;
      container.__xwgForcedW = 0;
    }
  }

  // ★★★ v1.7.31：X 改用「强优先级样式」覆盖宫格轨道，样式表 !important 压不过它
  //   真机实测（资料页/主页的 5 图推文）：宫格已打标 data-xwg-grid=1、data-xwg-cols=3，
  //   但计算值 gtr=518.848px 518.848px 344.902px 344.902px 344.902px、格子宽 519（整列宽），
  //   说明我们的 repeat(3,1fr) / grid-template-rows:none 完全没生效 —— X 自己的规则
  //   （X 用运行时生成的原子样式，常带 !important）在级联里压过了我们的样式表规则。
  //   页面表现：5 张图仍按 X 原生"单列纵叠、每张整列宽"堆成 2088px，还把外层框撑高。
  //   唯一能压过任何样式表的是**内联 !important**，所以关键布局属性同时写内联 important。
  var GRID_INLINE_PROPS = ['display', 'grid-template-columns', 'grid-template-rows', 'grid-template-areas',
    'grid-auto-rows', 'grid-auto-columns', 'grid-auto-flow', 'gap', 'min-width', 'max-width', 'box-sizing',
    'min-height', 'height', 'max-height', 'overflow', 'transform', 'position', 'z-index',
    'align-items', 'justify-items', 'place-items', 'align-content', 'justify-content'];
  var CELL_INLINE_PROPS = ['position', 'left', 'top', 'right', 'bottom', 'transform', 'opacity',
    'visibility', 'display', 'flex', 'width', 'min-width', 'max-width', 'height', 'min-height',
    'margin', 'padding', 'box-sizing',
    'grid-column', 'grid-row', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
    'grid-area', 'align-self', 'justify-self', 'place-self'];
  function setImp(el, prop, val) {
    try {
      if (el.style.getPropertyValue(prop) === val && el.style.getPropertyPriority(prop) === 'important') return;
      el.style.setProperty(prop, val, 'important');
    } catch (e) {}
  }
  function forceGridLayout(container, cards, cols) {
    if (!container || !cols) return;
    setImp(container, 'display', 'grid');
    setImp(container, 'grid-template-columns', 'repeat(' + cols + ',minmax(0,1fr))');
    setImp(container, 'grid-template-rows', 'none');
    setImp(container, 'grid-auto-rows', 'auto');
    setImp(container, 'grid-auto-columns', 'auto');
    setImp(container, 'grid-auto-flow', 'row');
    setImp(container, 'gap', cfg.gap + 'px');
    setImp(container, 'align-items', 'start');
    setImp(container, 'justify-items', 'stretch');
    setImp(container, 'align-content', 'start');
    setImp(container, 'justify-content', 'stretch');
    if (!container.__xwgBaseW) {
      // 宽度：先按 100% 撑满；若父级宽度基准不对，clampGridWidth 会用 px 覆盖（并置 __xwgBaseW）
      setImp(container, 'width', '100%');
      setImp(container, 'max-width', '100%');
      container.__xwgForcedW = 1;
    }
    setImp(container, 'min-width', '0');
    setImp(container, 'box-sizing', 'border-box');
    setImp(container, 'min-height', '0');
    setImp(container, 'height', 'auto');
    setImp(container, 'max-height', 'none');
    setImp(container, 'overflow', 'visible');
    setImp(container, 'transform', 'none');
    setImp(container, 'position', 'relative');
    setImp(container, 'z-index', '1');
    (cards || []).forEach(function (c) {
      if (!c || !c.style) return;
      setImp(c, 'position', 'relative');
      setImp(c, 'left', 'auto'); setImp(c, 'top', 'auto');
      setImp(c, 'right', 'auto'); setImp(c, 'bottom', 'auto');
      setImp(c, 'transform', 'none');
      setImp(c, 'opacity', '1');
      setImp(c, 'visibility', 'visible');
      setImp(c, 'display', 'block');
      setImp(c, 'flex', '0 0 auto');
      setImp(c, 'width', '100%');
      setImp(c, 'min-width', '0');
      setImp(c, 'max-width', '100%');
      setImp(c, 'height', 'auto');
      setImp(c, 'min-height', '0');
      setImp(c, 'margin', '0');
      setImp(c, 'padding', '0');
      setImp(c, 'box-sizing', 'border-box');
      setImp(c, 'grid-column', 'auto');
      setImp(c, 'grid-row', 'auto');
      setImp(c, 'grid-column-start', 'auto');
      setImp(c, 'grid-column-end', 'auto');
      setImp(c, 'grid-row-start', 'auto');
      setImp(c, 'grid-row-end', 'auto');
      setImp(c, 'grid-area', 'auto');
      setImp(c, 'align-self', 'stretch');
      setImp(c, 'justify-self', 'stretch');
      setImp(c, 'place-self', 'stretch');
    });
    // 容器里非格子的直接子节点（X 的轮播控件/计数器等）隐藏，规则同 CSS
    try {
      var kids = container.children;
      var hidden = container.__xwgHiddenKids || (container.__xwgHiddenKids = []);
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.getAttribute('data-xwg-cell') === '1' || (k.id || '') === 'xwg-debug-box') continue;
        if (hidden.indexOf(k) === -1) hidden.push(k);
        setImp(k, 'display', 'none');
      }
    } catch (e2) {}
  }
  function clearForcedLayout(container) {
    if (!container || !container.style) return;
    GRID_INLINE_PROPS.forEach(function (p) { try { container.style.removeProperty(p); } catch (e) {} });
    try {
      $$('[data-xwg-cell="1"]', container).forEach(function (c) {
        if (!c.style) return;
        CELL_INLINE_PROPS.forEach(function (p) { try { c.style.removeProperty(p); } catch (e) {} });
      });
    } catch (e2) {}
    try {
      (container.__xwgHiddenKids || []).forEach(function (k) {
        if (k && k.style) k.style.removeProperty('display');
      });
    } catch (e3) {}
    container.__xwgHiddenKids = null;
    container.__xwgForcedW = 0;
  }

  // 统一缩略图：格子是正方形，高度由列宽决定（aspect-ratio 由 CSS 控制），
  // 不需要按视口算行高。这里只负责加/去 data-xwg-fit 标记。
  function applyFit(grid, cards, cols) {
    if (cfg.fitScreen) {
      grid.setAttribute('data-xwg-fit', '1');
      grid.dataset.xwgRows = String(Math.ceil(cards.length / cols));
    } else {
      grid.removeAttribute('data-xwg-fit');
    }
    forceGridLayout(grid, cards, cols);
    clampGridWidth(grid);
  }

  // 窗口尺寸变化无需重算（正方形比例自适应列宽）；保留入口供菜单/兼容调用
  function refitAll() {
    $$('[data-xwg-grid="1"]').forEach(function (grid) {
      if (cfg.fitScreen) grid.setAttribute('data-xwg-fit', '1');
      else grid.removeAttribute('data-xwg-fit');
      clampGridWidth(grid); // 窗口尺寸变化 → 宽度基准重算
    });
  }

  // v1.6.1：解除 X 媒体外层容器的固定高度/裁切。
  // X 详情页把媒体区包在一个限高的 wrapper 里（overflow:hidden / 固定 height 或 aspect-ratio）。
  // 宫格撑高后若 wrapper 仍限高，内容会被裁切或溢出盖住下一条推文。
  // 从 grid 容器往上走有限层，给"只包住媒体、不含正文和互动栏"的祖先打标记，由 CSS 放开高度。
  function markAncestors(container) {
    var out = [];
    var el = container.parentElement;
    // ★ v1.6.5：媒体限高 wrapper 在 grid 容器 1~2 层父级内，最多 3 层。
    //   v1.6.4 曾"遇到任意 data-testid 就停"——但个人主页的媒体 wrapper 带 testid
    //   （如 tweetPhoto），导致标记在最靠近媒体的那层就停、padding-bottom 未清零 →
    //   宫格撑开但外层仍固定 16:9 → 下一条推文被盖住。首页 wrapper 不带 testid 故正常。
    //   改为只认"布局框架 testid"为硬边界；媒体类 testid 允许打标。
    //   双保险：CSS 已去掉 display/width/position，即使误标也只影响高度，绝不毁布局。
    var FRAME_TID = /^(primaryColumn|sidebarColumn|cellInnerDiv|app-bar|appBar|SideNav|sideNav|DMConversation|searchBar|typeahead|peopleNavigation|notifications|topNav|leftNav|rightNav)/;
    for (var i = 0; el && i < 3; i++, el = el.parentElement) {
      var tag = (el.tagName || '').toLowerCase();
      var role = el.getAttribute && el.getAttribute('role');
      var tid = el.getAttribute && el.getAttribute('data-testid') || '';
      if (el === document.body || el === document.documentElement) break;
      // 推文根 / 语义布局标签 → 已越过媒体区，硬停
      if (tag === 'article' || tag === 'main' || tag === 'header' || tag === 'nav' ||
          tag === 'aside' || tag === 'footer' || tag === 'section' ||
          role === 'article') break;
      // 仅"布局框架 testid"才停；媒体 wrapper 的 testid（tweetPhoto 等）放行
      if (FRAME_TID.test(tid)) break;
      el.setAttribute('data-xwg-unclip', '1');
      out.push(el);
    }
    return out;
  }
  function unmarkAncestors(list) {
    (list || []).forEach(function (el) { if (el && el.removeAttribute) el.removeAttribute('data-xwg-unclip'); });
  }

  // ★ v1.7.8 起：媒体框"双向贴合"宫格实际高度（v1.7.9 补齐收窄）。
  //   背景：X 在媒体区外面套一层"预定高度"的框。首页/时间线按单张大图预留（竖图约 3:4，
  //   3 张图排一行只占 200px，剩下的 400 多 px 就空在宫格和操作栏之间——用户截图里的空白）；
  //   详情页反过来，3 行宫格比预定高度高，多出来的一行画在后面的时间/浏览量、相关、操作栏上。
  //   统一做法：实测宫格视觉底边 gr.bottom，对宫格到推文根之间每个非 absolute/fixed 的祖先：
  //     · need > 当前高度 → 设 min-height（框长高，后续兄弟被文档流推下去，不再重叠）
  //     · need < 当前高度 − 4 → 框太胖，收窄：height + max-height 设为 need。
  //       收窄有风险（框里可能还有别的正文/按钮），所以加"只含媒体"白名单门槛：
  //       框内除宫格以外不能有文字、链接、按钮、role=button；不满足就只长高不收窄。
  //       收窄时同时 overflow:hidden，避免 X 预留高度用的"占位子元素"溢出画到下面的操作栏上。
  //   幂等：need 只由"宫格底 − 祖先顶"决定，与祖先当前高度无关，所以长/缩都能重算，不会累加。
  function frameIsMediaOnly(el, container) {
    if (!el || !container) return false;
    if (el.tagName === 'ARTICLE' || el.getAttribute('role') === 'article') return false;
    var t = (el.textContent || '').replace(/\s+/g, '');
    var ct = (container.textContent || '').replace(/\s+/g, '');
    if (t !== ct) return false;                       // 框里有宫格以外的文字 → 不是纯媒体框
    var extra = $$('a, button, [role="button"]', el).filter(function (n) { return !container.contains(n); });
    return extra.length === 0;                        // 框里有宫格以外的可点元素 → 可能含操作栏，别动
  }
  // ★ v1.7.14：给媒体框按元素写"精确高度"的样式表（React 碰不到）。
  //   为什么必须用样式表 + 属性，而不是 el.style：
  //     ① X 是用「百分比 padding-bottom」撑媒体框宽高比的（真机实测 pb=505.312px），
  //        只改 height/max-height 压不住它，框还是 505 高 → 宫格下方留出 ~124px 空白。
  //        padding-bottom 必须一起清零。
  //     ② 内联 style 会被 React 重渲染覆盖（用户看到"闪一下又恢复"），
  //        而样式表规则带 !important，优先级高于内联，React 改不动。
  //     ③ v1.7.13 把高度放在内联 CSS 变量里 → 变量被清掉后 var() 解析失败、整条声明失效，
  //        这正是"闪一下回来"的直接机制。现在高度直接写死在样式表规则里，无变量依赖。
  var frameSeq = 0;
  var frameCss = {};   // fid -> { h:Number, mode:'shrink'|'grow' }
  function frameStyleEl() {
    var s = document.getElementById('xwg-frame-style');
    if (!s) {
      s = document.createElement('style');
      s.id = 'xwg-frame-style';
      s.setAttribute('data-xwg-frame-style', '1');
      (document.head || document.documentElement).appendChild(s);
    }
    return s;
  }
  function paintFrames() {
    var css = [];
    Object.keys(frameCss).forEach(function (fid) {
      var f = frameCss[fid];
      if (!f || !f.h) return;
      // ★★★ v1.7.15 真根因（从 ?xwgdiag 实测数据反推，不是猜）：
      //   实测被标记那层：h=505.312px、pb=505.312px、mh=382px。
      //   → 它的高度 100% 来自 padding-bottom（X 用 % padding 撑宽高比），我们写的 min-height 生效了。
      //   → 但 height:382 / max-height:382 都无法把它压到 382，原因只有一条：
      //      **在 box-sizing:border-box 下，height 与 max-height 都不能小于 padding 之和**。
      //      padding-bottom 已是 505，所以任何"压缩高度"的手段在物理上都无效。
      //      这才是 v1.7.8~v1.7.14 一路失败的同一个错误：一直在压 height/max-height/padding，
      //      而这三者要么物理无效、要么被 X 的 !important 抢走。
      //   → 结论：**不要试图压缩这个框**。让它在原地保持 505，只把它多占的流空间收回：
      //      用负 margin-bottom 把其后的内容（统计行/操作栏）上提 dead px。
      //      margin 是 X 完全不声明、不与我们争的属性 → 没有层叠之争，稳定可预期。
      //   → 且是闭环：dead = 实测框高 − 需要的行高，每轮重算，长/缩都对齐，不会累加。
      var sel = 'html body [data-xwg-fid="' + fid + '"][data-xwg-fid]';
      var base = 'padding-top:0 !important;padding-bottom:0 !important;' +
                 'aspect-ratio:auto !important;box-sizing:border-box !important;';
      if (f.mode === 'grow') {
        // 框不够高：把最小高度提到宫格底，高度仍由内容决定
        css.push(sel + '{' + base + 'max-height:none !important;margin-bottom:0 !important;' +
                 'min-height:' + f.h + 'px !important;height:auto !important;overflow:visible !important;}');
      } else {
        // 框太胖且压不下去：两件事一起做，缺一不可 ——
        //   ① 负 margin-bottom：收回多占的【布局空间】（否则后续内容被推下去 → 用户说的"大段空白"）
        //   ② clip-path：裁掉多出的【绘制区域】（否则框自己的背景色仍会铺满那块区域，
        //      负 margin 只解决"位置"不解决"底色"，统计行背后会出现一整条灰带）
        //   dead 由 growMediaFrames 实测得出（框高 − 需要的行高），此处只负责渲染。
        var dead = f.dead > 0 ? Math.round(f.dead) : 0;
        var clip = dead > 0 ? 'clip-path:inset(0 0 ' + dead + 'px 0) !important;' : '';
        css.push(sel + '{' + base + 'min-height:0 !important;' +
                 'margin-bottom:-' + dead + 'px !important;' + clip +
                 'overflow:visible !important;}');
      }
    });
    var el = frameStyleEl();
    var txt = css.join('\n');
    if (el.textContent !== txt) el.textContent = txt;
  }
  function dropFrame(el) {
    if (!el) return;
    var fid = el.__xwgFid;
    if (fid) {
      delete frameCss[fid];
      el.removeAttribute('data-xwg-fid');
      el.removeAttribute('data-xwg-frame');
      el.removeAttribute('data-xwg-frame-mode');
      el.__xwgFid = null;
    }
    el.__xwgFrameH = 0;
    el.__xwgFrameShrunk = false;
  }

  function growMediaFrames(container) {
    var root = tweetRootOf(container);
    if (!root) return;
    var gr = container.getBoundingClientRect();
    if (!gr.height) return;
    // ★★★ v1.7.18 关键修正（第二轮，这才是"往下滚动突然一大段空白"的真因）：
    //   v1.7.17 我用"格子的 getBoundingClientRect().bottom"当内容底边，以为它不受影响。
    //   但格子是 position:absolute 定位在一个**自身高度已被 min-height 撑高**的 track 里，
    //   所以格子的坐标同样被拉下去 —— contentBottom 本身就是污染值，正反馈依旧存在。
    //   测试实测（主页 5 条推文、8 轮滚动）：
    //     t0: 1301 → 5745 → 10128 → 14511 → 18895 ...  每轮增量≈上一轮写入的整个值
    //   修法：**完全不读纵向坐标**，改用与容器高度无关的几何量反推内容高度：
    //     内容高 = 行数 × 格子高 + (行数−1) × gap
    //   格子高由 aspect-ratio 决定，来自宽度，不受容器 min-height 影响 → 天然幂等。
    //   这是一条"只用尺寸、不用位置"的公式，从根上断开位置坐标造成的正反馈。
    var cells = container.querySelectorAll('[data-xwg-cell="1"]');
    var contentH = 0;
    if (cells.length) {
      var ccs0 = window.getComputedStyle(container);
      var gapY = parseFloat(ccs0.rowGap) || parseFloat(ccs0.gap) || 0;
      var colsN = parseInt(container.getAttribute('data-xwg-cols') || '0', 10) || 0;
      if (!colsN) {
        var tc = ccs0.gridTemplateColumns || '';
        colsN = tc.split(' ').filter(function (s) { return s && s !== 'none'; }).length || 1;
      }
      // 用"每个格子自身的高度"取最大值即可代表单行高度（同列格子等高）
      var cellH = 0;
      for (var ci1 = 0; ci1 < cells.length; ci1++) {
        var r1 = cells[ci1].getBoundingClientRect();
        if (r1.height > cellH) cellH = r1.height;
      }
      // ★★★ v1.7.26 关键修正（真机详情页 gap=-175 的真正根因）：
      //   旧写法 rowsN = ceil(cells.length / colsN) 依赖 data-xwg-cols。
      //   真机实测：grid 实际 h=381（= 2 行 × 192），但 need 被算成 192（= 1 行），
      //   说明 colsN 被读成了格子总数 → rowsN=1 → contentH 少算一整行 192px
      //   → 三层各自收缩 188px，合计上提 564px → 统计行 359 被提到宫格上方。
      //   修法：行数**直接从格子的真实相对位置数**。格子在 grid 里总是从顶部逐行排列，
      //   同一行的 top 相同 → 「不同 top 值的个数」就是真实行数。
      //   这个量只关心格子彼此的相对关系，与容器高度、cols 属性都无关 → 幂等、不会被撑高污染。
      var rowsN = 1;
      if (cells.length) {
        var topsSeen = [];
        for (var ci2 = 0; ci2 < cells.length; ci2++) {
          var t2 = Math.round(cells[ci2].getBoundingClientRect().top);
          var dup = false;
          for (var ti2 = 0; ti2 < topsSeen.length; ti2++) {
            if (Math.abs(topsSeen[ti2] - t2) <= 2) { dup = true; break; }
          }
          if (!dup) topsSeen.push(t2);
        }
        if (topsSeen.length) rowsN = topsSeen.length;
      }
      // 交叉校验：仅当 colsN 可信（≥2，脚本本来就是多列宫格）时才参考 ceil(n/cols)。
      //   colsN 若被误读成 1，ceil(n/1)=n 会把行数放大到格子个数，反而多算 → 必须排除这种情形。
      //   两边都有值时取较大者（宁高不低：算低了会压塌真实内容，这才是真机上看到的 gap<0）。
      if (cells.length && colsN >= 2) {
        var rowsByCount = Math.ceil(cells.length / colsN);
        if (rowsByCount > rowsN && rowsByCount <= cells.length) rowsN = rowsByCount;
      }
      contentH = rowsN * cellH + Math.max(0, rowsN - 1) * gapY;
      // ★ v1.7.26 兜底：取「几何反推值」与「容器自身可见高度」的较大者。
      //   理由：container 是 grid，它的 clientHeight 完全由格子决定，**不受祖先层 min-height 影响**
      //   （历史所有正反馈都发生在祖先层，不是这里），所以 clientHeight 是可信的内容高度下限。
      //   真机 gap=-175 的 bug 里 grid 实测 381、而反推只有 192 —— 取 max 直接避免少算。
      //   这条兜底对上一种"格子标记不全/cols 读错"的成因同样有效。
      var cBoxH = container.clientHeight || 0;
      if (cBoxH > contentH) contentH = cBoxH;
      // 加上宫格容器自身的上下内边距/边框
      var boxPadTB = (parseFloat(ccs0.paddingTop) || 0) + (parseFloat(ccs0.paddingBottom) || 0);
      var boxBorTB = (parseFloat(ccs0.borderTopWidth) || 0) + (parseFloat(ccs0.borderBottomWidth) || 0);
      contentH += boxPadTB + boxBorTB;
      // ★ v1.7.26 兜底：取「几何反推值」与「容器自身可见高度」的较大者。
      //   理由：container 是 grid，它的 clientHeight 完全由格子决定，**不受祖先层 min-height 影响**
      //   （历史所有正反馈都发生在祖先层，不是这里），所以它可信，可作为内容高度下限。
      //   真机 gap=-175 的 bug 里 grid 实测 381、反推只有 192 —— 取 max 直接避免少算一整行。
      //   对"格子标记不全 / cols 读错"这两种成因同样有效。
      //   注意 clientHeight 含 padding，这里先换算成 border-box 总高再比，避免 padding 被算两遍。
      var cBoxH = (container.clientHeight || 0) + boxBorTB;
      if (cBoxH > contentH) contentH = cBoxH;
    }
    // 兜底：拿不到格子时退回容器高度（首个渲染帧）
    if (!contentH) contentH = gr.height;
    if (!contentH) return;
    var frames = container.__xwgFrames || (container.__xwgFrames = []);
    var el = container.parentElement;
    var changed = false;
    for (var i = 0; el && el !== root && i < 4; i++, el = el.parentElement) {
      // v1.7.22 诊断：记录每一层"为什么没被处理"，直接由探针打印出来。
      //   之前全靠推演（pb/h 比例够不够、宽度差多少），真机上猜错好几次。
      el.__xwgSkip = '';
      var cs = window.getComputedStyle(el);
      if (cs.position === 'absolute' || cs.position === 'fixed') { el.__xwgSkip = 'abs'; continue; } // 绝对定位层不参与文档流
      // 用"容器顶 + 内容高"作为内容底边；容器顶也可能被推下去，但它与自身 min-height 无关
      // （min-height 只影响底，不影响顶），所以这个基准是幂等的。
      var need = Math.ceil(gr.top + contentH - el.getBoundingClientRect().top) + 1;
      if (need <= 0) { el.__xwgSkip = 'need' + need; continue; }
      // 当前真实高度要扣掉 padding（X 用 padding 撑高，height 已含 padding）
      var curH = Math.round(el.getBoundingClientRect().height);
      var shrunk = need < curH - 4;
      // ★★★ v1.7.19 关键：判断"这一层是不是 X 的媒体框"，不能只看 frameIsMediaOnly。
      //   真机主页实测：真正撑着 padding-bottom 的那层是
      //     h=462.464px / pt=0px / pb=462.464px / mh=auto
      //   —— 高度 100% 来自 padding-bottom，这正是 X 用「% padding 撑宽高比」的独有特征。
      //   而这种层里往往还挂着播放器/标注等额外节点，frameIsMediaOnly（要求框内除宫格外无其他
      //   可点元素）会把它判成"不是纯媒体框"而 continue 跳过 → 那层永远清不掉 padding，
      //   主页就残留 118px 空白。
      //   改用结构特征识别：padding-bottom 占自身高度 50% 以上 = 一定是宽高比占位框，
      //   收窄它只会消除空白，不可能压扁真正的布局容器。
      var padBottomPx = parseFloat(cs.paddingBottom) || 0;
      var padTopPx = parseFloat(cs.paddingTop) || 0;
      // ★★★ v1.7.30：宽高比占位框的**确定特征**是「内容区高度恒为 0」。
      //   X 用 % padding-bottom 撑宽高比，框里只有一层 position:absolute 的媒体轨道，
      //   所以 curH − pt − pb ≈ 0。真机主页实测 h=321.17 / pt=0 / pb=321.17 → 内容高 0。
      //   含文字的容器（v1.7.20 回归的来源）内容高必然 > 0，用这条就能干净区分，
      //   不再需要拿"宽度差"这种间接指标去猜。
      var contentBoxH = curH - padTopPx - padBottomPx;
      var isAspectBox = padBottomPx > 20 && curH > 0 && (padBottomPx / curH) > 0.5 &&
                        contentBoxH <= 2;
      // ★ v1.7.20 安全红线：宽高比占位框里**不能有实际内容子节点**，否则收窄它会压塌内容。
      //   真机回归证据：详情页第 4/5 层被压成 h=0px、统计行跑到宫格上方（gap=-367），
      //   就是因为把"含文字的容器"错认成占位框收窄了。
      //   占位框的特征是"自身高度全靠 padding，内部只有一层绝对定位的媒体轨道"，
      //   所以要求：文字内容与宫格文字内容一致（没有额外文案）。
      if (isAspectBox) {
        var ownTxt = (el.textContent || '').replace(/\s+/g, '');
        var gridTxt = (container.textContent || '').replace(/\s+/g, '');
        if (ownTxt !== gridTxt) { isAspectBox = false; el.__xwgSkip = 'aspectTxt'; }
      }
      if (shrunk && !isAspectBox && !frameIsMediaOnly(el, container)) {
        if (!el.__xwgSkip) el.__xwgSkip = 'notMedia';
        continue; // 收窄只对媒体框类层生效
      }
      // ★★★ v1.7.24 核心约束（真机详情页 gap=-175 的根因）：
      //   shrink 的本质是"这层高出来的部分全是 padding 撑的假空间，用负 margin 收掉"。
      //   所以必须要求 **多余空间能由 padding-bottom 解释**。
      //   真机反例：详情页前三层 h=380.911px / pb=0px，宫格内容只有 192px，
      //   多出的 188px 是**真实内容**（不是 padding）。旧逻辑照样 shrink，
      //   三层各 -188px → 合计上提 564px → 统计行跑到宫格上方（gap=-175）。
      //   规则：slack = curH - need；若 padBottomPx 兜不住 slack，说明这层有真内容，绝不压。
      if (shrunk) {
        var slack = curH - need;
        if (slack > 4 && padBottomPx < slack - 4) {
          el.__xwgSkip = 'slack' + Math.round(slack) + '/pb' + Math.round(padBottomPx);
          continue;
        }
      }
      // v1.7.10：收窄只对"宽度和宫格差不多"的框生效，避免压扁横向布局容器、挤掉侧栏
      if (shrunk) {
        var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        // v1.7.20：宽高比占位框用"含 padding 的实际宽度"比对；其余仍用扣掉 padding 的内容宽。
        // ★★★ v1.7.30 撤销 v1.7.21 那刀"isAspectBox 也必须过宽度校验"：
        //   真机主页实测被它误伤 —— 占位框宽 519、宫格宽 599（差 80 > 40 阈值）→ SKIP:w519/599，
        //   于是那层 pb=321.17px 的假空间永远清不掉，主页又冒出空白。
        //   宽度差这么大是**正常的**：X 的占位框带百分比左右 padding，含 padding 的总宽本就不等于宫格宽。
        //   安全的真正保证不是宽度，而是上面那条"内容区高度 ≤2px"的判据 —— 内容为 0 的层，
        //   无论宽度差多少，收窄都不可能压塌任何东西。宽度校验只对"非占位框"层保留。
        if (!isAspectBox) {
          var cmpW = el.clientWidth - padX;
          if (Math.abs(cmpW - gr.width) > 40) {
            el.__xwgSkip = 'w' + Math.round(cmpW) + '/' + Math.round(gr.width);
            continue;
          }
        }
      }
      if (!el.__xwgFid) el.__xwgFid = 'f' + (++frameSeq);
      el.setAttribute('data-xwg-fid', el.__xwgFid);
      el.setAttribute('data-xwg-frame', '1');
      el.setAttribute('data-xwg-frame-mode', shrunk ? 'shrink' : 'grow');
      // v1.7.15：shrink 模式下算 dead = 框实际高度 − 需要的高度。
      //   不压缩框本身（border-box 下 height/max-height 都压不到 padding 之和以下），
      //   改用负 margin-bottom 把多占的【流空间】收回。
      //   注意：负 margin 不改变元素自身高度，所以每轮读数稳定 → dead 天然幂等，不累加。
      var curH2 = Math.round(el.getBoundingClientRect().height);
      // v1.7.20：dead 绝不能超过"这一层自身高度"，否则负 margin 会把后续内容整体提上去，
      //   表现为统计行跑到宫格上方（真机出现过 gap=-367）。同时不超过 need 之上的合理余量。
      var deadRaw = shrunk ? Math.max(0, curH2 - need) : 0;
      var dead = Math.min(deadRaw, Math.max(0, curH2 - 4));
      var prev = frameCss[el.__xwgFid];
      if (!prev || prev.h !== need || prev.mode !== (shrunk ? 'shrink' : 'grow') ||
          Math.abs((prev.dead || 0) - dead) > 2) {
        frameCss[el.__xwgFid] = { h: need, dead: dead, mode: shrunk ? 'shrink' : 'grow' };
        el.__xwgFrameH = need;
        el.__xwgFrameShrunk = shrunk;
        el.__xwgDeadWant = dead;
        changed = true;
      }
      if (frames.indexOf(el) === -1) frames.push(el);
    }
    if (changed) paintFrames();
    // ★ v1.7.15 实测闭环：不看"我写了什么"，而是量"框底相对宫格底还差多少"。
    //   shrink 模式下框本身压不动（border-box 物理限制），所以只能靠负 margin 收。
    //   这里量的是【流空间】是否已对齐：把期望的 dead 与实际负 margin 比对，
    //   差得明显就用内联兜底（X 不声明 margin，一般样式表就够了，兜底只为防样式表被摘掉）。
    frames.forEach(function (f) {
      var cfg2 = frameCss[f.__xwgFid];
      if (!cfg2 || !cfg2.h) return;
      if (cfg2.mode === 'grow') {
        var actual = Math.round(f.getBoundingClientRect().height);
        if (actual < cfg2.h - 6) forceFrameStyle(f, cfg2.h, 'grow');
        else if (f.__xwgForced) clearForcedFrame(f);
        return;
      }
      // shrink：确认负 margin 真的生效了
      var want = Math.round(cfg2.dead || 0);
      var csNow = window.getComputedStyle(f);
      var got = Math.abs(parseFloat(csNow.marginBottom) || 0);
      if (Math.abs(got - want) > 4) {
        f.style.setProperty('margin-bottom', '-' + want + 'px', 'important');
        f.__xwgDeadApplied = want;
        f.__xwgForced = true;
      } else if (f.__xwgForced) {
        // 样式表已生效，撤掉内联避免和 X 抢属性
        f.style.removeProperty('margin-bottom');
        f.__xwgDeadApplied = got;
        f.__xwgForced = false;
      }
    });
  }
  // 内联兜底（仅在 grow 模式下用于"框不够高"的撑高）。
  // v1.7.15：shrink 模式早已不再压缩框本身（border-box 下压不动），改用负 margin，
  //   所以这里 shrink 分支只剩一个安全用途：清掉可能残留的旧压缩样式，防止历史版本遗留。
  function forceFrameStyle(el, h, mode) {
    var st = {
      'padding-top': '0px', 'padding-bottom': '0px',
      'aspect-ratio': 'auto', 'box-sizing': 'border-box'
    };
    if (mode === 'grow') {
      st['max-height'] = 'none';
      st['min-height'] = h + 'px';
      st['height'] = 'auto';
      st['overflow'] = 'visible';
    } else {
      st['min-height'] = '0px';
      st['max-height'] = 'none';
      st['height'] = 'auto';
      st['overflow'] = 'visible';
    }
    Object.keys(st).forEach(function (k) { el.style.setProperty(k, st[k], 'important'); });
    el.__xwgForced = true;
  }
  function clearForcedFrame(el) {
    if (!el || !el.style) return;
    ['min-height', 'height', 'max-height', 'overflow', 'padding-top', 'padding-bottom',
     'aspect-ratio', 'box-sizing', 'margin-bottom']
      .forEach(function (p) { el.style.removeProperty(p); });
    el.__xwgForced = false;
    el.__xwgDeadApplied = 0;
  }
  function releaseFrames(container) {
    var frames = (container && container.__xwgFrames) || [];
    frames.forEach(function (el) {
      dropFrame(el);
      if (el && el.style) {
        ['min-height', 'height', 'max-height', 'overflow', '--xwg-h', 'padding-bottom', 'padding-top']
          .forEach(function (p) { el.style.removeProperty(p); });
      }
    });
    if (container) container.__xwgFrames = [];
    paintFrames();
  }
  // cards 是 DOM 节点数组：已有的原始节点 + 为补齐而新建的节点。
  // ★ v1.6 核心：绝不移动/克隆任何原始节点。只在容器上加 data-xwg-grid，
  //   在每张卡片上加 data-xwg-cell，由 CSS 把它们排成 grid。
  //   React 重渲染时节点始终在原父节点下，虚拟 DOM 不会去"插回"被搬走的节点，
  //   从根本上消除"闪一下只剩第一张"。事件、属性、fiber、其他脚本注入的按钮全部原样保留。
  // ★ v1.6.6 结构无关的高度兜底：不猜 X 用 absolute 还是 relative，
  //   直接实测宫格底部相对"推文根"的溢出量，动态撑高推文根，确保下一条推文被推下去。
  //   这样无论媒体框是哪一层、什么定位、带什么 testid，只要宫格视觉上溢出推文，就补偿。
  var heightRO = null;
  function tweetRootOf(container) {
    var el = container;
    while (el && el !== document.body) {
      if (el.getAttribute && (el.getAttribute('role') === 'article' || el.tagName === 'ARTICLE')) return el;
      if (el.getAttribute && el.getAttribute('data-testid') === 'cellInnerDiv') return el;
      el = el.parentElement;
    }
    return null;
  }
  function compensateHeight(root, container) {
    if (!root || !container) return;
    var cr = container.getBoundingClientRect();
    if (!cr.height) return; // 宫格还没渲染
    // ★ v1.7.18：与 growMediaFrames 同一原则——**只用尺寸、不用位置**。
    //   之前用格子 getBoundingClientRect().bottom 当内容底边是错的：格子是 absolute 定位在
    //   一个自身高度被 min-height 撑高的容器里，坐标同样被拉下去，正反馈依旧。
    //   改用 行数 × 格子高 + gap 反推内容高度，完全不读纵向坐标。
    var contentH2 = 0;
    var compCells = container.querySelectorAll('[data-xwg-cell="1"]');
    if (compCells.length) {
      var ccsC = window.getComputedStyle(container);
      var gapC = parseFloat(ccsC.rowGap) || parseFloat(ccsC.gap) || 0;
      var colsC = parseInt(container.getAttribute('data-xwg-cols') || '0', 10) || 1;
      var cellHC = 0;
      for (var cbi = 0; cbi < compCells.length; cbi++) {
        var ch = compCells[cbi].getBoundingClientRect().height;
        if (ch > cellHC) cellHC = ch;
      }
      var rowsC = Math.ceil(compCells.length / colsC);
      contentH2 = rowsC * cellHC + Math.max(0, rowsC - 1) * gapC +
        (parseFloat(ccsC.paddingTop) || 0) + (parseFloat(ccsC.paddingBottom) || 0) +
        (parseFloat(ccsC.borderTopWidth) || 0) + (parseFloat(ccsC.borderBottomWidth) || 0);
    }
    if (!contentH2) contentH2 = cr.height;
    var compBottom = cr.top + contentH2;   // 内容底边 = 容器顶 + 内容高（容器顶不受自身 min-height 影响）
    // v1.7.12 诊断：记录补偿被调用的次数/参数，排查"闪一下又回到空白"
    try { window.__xwgCompCalls = (window.__xwgCompCalls || 0) + 1; } catch (e) {}
    var rr = root.getBoundingClientRect();
    // v1.6.9：把被下移后的操作栏底部也算进来；详情页有下移操作栏时额外多留底部空白，
    // 让"发布你的回复"输入框不至于紧贴操作栏（用户反馈"太紧"）。主页无下移操作栏，走原 4px。
    var maxBottom = compBottom;
    var hasBar = false;
    $$('[data-xwg-actionbar="1"]', root).forEach(function (bar) {
      hasBar = true;
      var b = bar.getBoundingClientRect();
      if (b.bottom > maxBottom) maxBottom = b.bottom;
    });
    if (hasBar) {
      // v1.6.9 详情页：操作栏用 transform 下移，会把 article 的 getBoundingClientRect().bottom
      // 一起"带"到操作栏底部，导致传统 overflow 判据恒为 0、补偿从不生效（回复框贴太紧的根因）。
      // 改用操作栏的绝对视觉底部作基准：要求 article 视觉底部 = 操作栏底部 + 18px 留白。
      // 按 box-sizing 扣除 content-box 的 padding/border，避免重复计入导致留白过大。
      var cs = window.getComputedStyle(root);
      var extra = 0;
      if (cs.boxSizing === 'content-box') {
        extra = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) +
                (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      }
      var needBar = (maxBottom + 28 - rr.top) - extra; // v1.7.2：18→28px，回复框不再紧贴操作栏
      // v1.7.18：同样加安全钳制。这是相对量（不自我包含），但滚动时坐标异常仍可能算出离谱值，
      //   一旦写进去就会变成几千上万像素的空白，且旧版没有自愈机制会一直残留。
      if (!isFinite(needBar) || needBar !== needBar || needBar < -100 || needBar > 20000) {
        return;
      }
      // v1.7.18 自愈：线上若已被旧版本写成离谱 min-height，强制纠正回来。
      var curBarMH = parseFloat(root.style.minHeight) || 0;
      if (curBarMH > Math.max(0, needBar) * 3 + 500) {
        root.__xwgMinH = 0;
      }
      // v1.7.10：允许缩小。图片未加载时宫格常先按大图算过一次高度，图加载完宫格变矮后，
      //   旧逻辑只加不减，min-height 就一直顶在宫格下面留一大块空白（详情页宫格下方那条）。
      //   6px 死区避免和 ResizeObserver 互相抖动。
      if (Math.abs(needBar - (root.__xwgMinH || 0)) > 6) {
        root.__xwgMinH = needBar;
        if (needBar > 0) root.style.minHeight = needBar + 'px';
        else root.style.removeProperty('min-height');
        try { window.__xwgCompLog = (window.__xwgCompLog || '') + '[' + Math.round(needBar) + '@' + Math.round(cr.bottom) + ']'; } catch (e) {}
      }
    } else {
      // ★★★ v1.7.18 修复主页"往下滚动时突然出现一大段空白"（真机实测 min-height 被喂到 87805px）：
      //   旧公式 `need = rr.height + overflow + 4` 是**自我包含**的 —— rr.height 里已经含了
      //   上一轮写进去的 min-height。每轮都在"自己当前高度"上再加一点 → 正反馈无限增长。
      //   而每次写 min-height 又触发 MutationObserver → 再跑一轮 → 再涨。
      //   往下滚动加载新推文时会密集触发，所以表现为"滚动时突然一下就有很长的空白"。
      //   正确做法：用**纯相对量**——内容底边相对 article 顶的距离 + 底部留白。
      //   它只取决于"格子在 article 内的位置"，与 min-height 当前值无关 → 幂等，跑一万轮也不变。
      var needRel = (maxBottom - rr.top) + 4;
      // 安全钳制：用**内容距离**本身判合理性，绝不能用 rr.height（它可能已被污染）。
      //   正常一条推文内容距离最多几千像素；超出即视为测量异常，放弃本轮而不是写进去。
      if (!isFinite(needRel) || needRel !== needRel || needRel < 0 || needRel > 20000) {
        return;
      }
      // 自愈：如果线上已被旧版本写成离谱的 min-height（例如 87805px），
      //   即使数值"变化不够 6px"也要纠正回来，否则升级脚本后仍会残留那段空白。
      var curMH = parseFloat(root.style.minHeight) || 0;
      if (curMH > needRel * 3 + 500) {
        root.__xwgMinH = 0;
      }
      if (Math.abs(needRel - (root.__xwgMinH || 0)) > 6) {
        root.__xwgMinH = needRel;
        root.style.minHeight = Math.round(needRel) + 'px';
      }
    }
  }
  function watchHeight(container) {
    var root = tweetRootOf(container);
    if (!root) return;
    container.__xwgHeightRoot = root;
    if (typeof ResizeObserver === 'undefined') {
      // 老浏览器兜底：定时补偿几次
      [120, 400, 1000].forEach(function (d) { setTimeout(function () { compensateHeight(root, container); }, d); });
      return;
    }
    if (!heightRO) {
      heightRO = new ResizeObserver(function (entries) {
        entries.forEach(function (e) {
          var c = e.target;
          // v1.6.8：宫格行数变化（懒加载补图）后重测操作栏位置；
          // 先修操作栏再算高度，才能把下移后的操作栏底部计入推文高度。
          fixActionBars(c);
          compensateHeight(c.__xwgHeightRoot, c);
        });
      });
    }
    try { heightRO.observe(container); } catch (e) {}
    // 首次 + 图片加载后再补一次（懒加载会让宫格高度后来才稳定）
    compensateHeight(root, container);
    [150, 500, 1200].forEach(function (d) { setTimeout(function () { compensateHeight(root, container); }, d); });
  }
  function unwatchHeight(container) {
    if (!container) return;
    if (heightRO) { try { heightRO.unobserve(container); } catch (e) {} }
    var root = container.__xwgHeightRoot;
    if (root && root.__xwgMinH) {
      root.style.removeProperty('min-height');
      root.__xwgMinH = 0;
    }
    container.__xwgHeightRoot = null;
    // v1.7.8：撤掉给媒体框加的 min-height，恢复原生高度
    releaseFrames(container);
  }

  // v1.6.7 结构无关修复「操作栏被挤进宫格空位、看得见但点不了」：
  // X 详情页/部分时间线把回复/转帖/点赞/书签/分享等操作栏放在媒体区的兄弟节点，
  // 图片少于整行时（如 7 图 3 列），操作栏会被 flex/grid 排进媒体区右侧空位，
  // 而宫格容器 z-index:1 盖在上面 → 看到按钮但点不到。
  // 做法：从推文根里找「操作栏容器」（含 ≥3 个互动按钮的最内层容器），
  // 几何实测它是否与宫格区域重叠/落入宫格水平范围；命中则打 data-xwg-actionbar=1，
  // CSS 强制它占满整行排到宫格下方并提到上层，恢复点击。完全不改 DOM 结构、不移动节点。
  var ACTION_ARIA = /回复|转帖|点赞|书签|分享|repl|repost|like|bookmark|share/i;
  function findActionBars(root) {
    if (!root) return [];
    // ★ v1.6.8 关键修复：真机 X 把每个互动按钮各自包一层 wrapper（<div><button/></div>），
    //   v1.6.7 按 button.parentElement 聚合 → 每个 parent 只有 1 个按钮 → 永远凑不到 ≥3，
    //   findActionBars 返回空，fixActionBars 完全不生效（测试页按钮直接并列，故假 PASS）。
    //   改为「祖先聚合 LCA」：从内到外找包含 ≥3 个互动按钮、且「不含宫格容器」的最内层祖先。
    //   兼容三种结构：按钮直接并列 / 按钮各自 wrapper / 操作栏内还混着下载按钮。
    //   排除含宫格的容器，避免误把整个 article 当成操作栏下移。
    var allBtns = $$('button, [role="button"]', root).filter(function (b) {
      var al = b.getAttribute && b.getAttribute('aria-label');
      return al && ACTION_ARIA.test(al);
    });
    if (allBtns.length < 3) return [];
    var candidates = [], seen = [];
    allBtns.forEach(function (b) {
      var el = b.parentElement;
      while (el && el !== root && el !== root.parentElement) {
        if (seen.indexOf(el) === -1) {
          seen.push(el);
          var n = 0;
          for (var i = 0; i < allBtns.length; i++) if (el.contains(allBtns[i])) n++;
          // 不含宫格：确保这是操作栏本身，不是包住图片+操作栏的 article
          if (n >= 3 && !(el.querySelector && el.querySelector('[data-xwg-grid="1"]'))) {
            var d = 0, p = el;
            while (p && p !== root) { d++; p = p.parentElement; }
            candidates.push({ el: el, n: n, d: d });
          }
        }
        el = el.parentElement;
      }
    });
    if (!candidates.length) return [];
    // 优先含按钮最多的容器；并列时取最内层（d 最大）
    candidates.sort(function (a, b) { return b.n - a.n || b.d - a.d; });
    return [candidates[0].el];
  }

  // v1.7.2：识别「时间 + 浏览量」这一行（纯链接、无互动按钮，故 findActionBars 找不到）。
  // 详情页 X 把它和操作栏一起排进宫格右侧空位，操作栏下移了、这行没动 → "1.9万浏览"被第7张图盖住。
  // 从 /analytics 链接往上找：最内层、不含宫格、不含互动按钮的容器 = 统计行本身。
  function findStatRows(root) {
    if (!root) return [];
    var out = [];
    $$('a[href*="/analytics"]', root).forEach(function (a) {
      var el = a;
      while (el.parentElement) {
        var p = el.parentElement;
        if (p === root || !p.contains) break;
        if (p.querySelector && p.querySelector('[data-xwg-grid="1"]')) break;
        var nbtn = $$('button, [role="button"]', p).filter(function (b) {
          var al = b.getAttribute && b.getAttribute('aria-label');
          return al && ACTION_ARIA.test(al);
        }).length;
        if (nbtn >= 3) break; // 越过统计行，到了操作栏/更大容器，停
        el = p;
      }
      if (el !== a && out.indexOf(el) === -1) out.push(el);
    });
    return out;
  }

  // v1.7.3：详情页"发布你的回复"输入框与下移后的操作栏重叠修复。
  // 根因：操作栏用 transform 下移到宫格下方（不占文档流），而回复框在文档流里仍紧挨原位置，
  //       于是操作栏视觉上压在输入框那一行。用真实 margin-top 推开整个回复框容器即可。
  // 幂等：__xwgCpPush 记录已施加的 margin；每次先还原到原始 top 再算目标，避免累加。
  function fixReplyComposer(root) {
    if (!root) return;
    // ★ v1.7.5 关键修复：只在帖子详情页处理回复框。
    //   v1.7.3 用 document 级兜底 $('textarea...', document) 抓页面任意 textarea，
    //   主页/个人主页本身没有主帖回复框，却误抓到别的 textarea、给其祖先加了数百 px margin → 大块空白。
    //   现在：①仅 /status/ 详情页运行；②只在 root(本推文)内查找，绝不越界到 document。
    if (!/\/status\/\d+/.test(location.pathname)) return;
    var ta = $('textarea[aria-label*="回复"], textarea[placeholder*="回复"]', root);
    if (!ta) return;
    // 找回复框容器：从 textarea 往上，取包含"添加媒体/表情/回复按钮"等工具栏的最小祖先
    var cp = ta;
    for (var i = 0; i < 5 && cp.parentElement && cp.parentElement !== root; i++) {
      var p = cp.parentElement;
      var nb = $$('button, [role="button"]', p).length;
      if (nb >= 2) { cp = p; break; }
      cp = p;
    }
    if (!cp || cp === root) return;
    // 找主推文里"操作栏"的最低视觉底：优先用被 transform 下移过的（老路径），
    // ★ v1.7.8：媒体框改成真实撑高后，操作栏回到正常文档流、不再有 data-xwg-actionbar，
    //   此时改用 findActionBars 实测它当前的位置，保证回复框与它之间仍有 44px 舒适留白。
    var mb = -Infinity;
    $$('[data-xwg-actionbar="1"]', root).forEach(function (b) {
      var r = b.getBoundingClientRect();
      if (r.bottom > mb) mb = r.bottom;
    });
    if (mb === -Infinity) {
      findActionBars(root).forEach(function (b) {
        if (!b || (b.getBoundingClientRect && b.getBoundingClientRect().height === 0)) return;
        var r = b.getBoundingClientRect();
        if (r.bottom > mb) mb = r.bottom;
      });
    }
    if (mb === -Infinity) {
      // 没有下移的操作栏：清掉之前可能施加的位移，还原
      if (cp.__xwgCpPush) {
        cp.style.removeProperty('margin-top');
        cp.__xwgCpPush = 0;
        cp.removeAttribute('data-xwg-replybox');
      }
      return;
    }
    var cur = cp.__xwgCpPush || 0;
    var origTop = cp.getBoundingClientRect().top - cur; // 还原到未推时的文档位置
    var want = Math.ceil(mb + 44 - origTop); // v1.7.6：34→44px，回复框与操作栏之间再放开一档
    if (want <= 0) {
      if (cur) {
        cp.style.removeProperty('margin-top');
        cp.__xwgCpPush = 0;
        cp.removeAttribute('data-xwg-replybox');
      }
      return;
    }
    if (want !== cur) {
      cp.style.setProperty('margin-top', want + 'px', 'important');
      cp.__xwgCpPush = want;
      cp.setAttribute('data-xwg-replybox', '1');
    }
  }

  function fixActionBars(container) {
    var root = tweetRootOf(container);
    if (!root) return;
    // ★ v1.7.8：先把"媒体框"按宫格实际高度撑起来，后面的兄弟节点（时间/浏览量、相关、操作栏、回复框）
    //   才会被文档流排到宫格下方。必须在测量操作栏之前做，否则测到的是挤进图里的旧位置。
    growMediaFrames(container);
    // v1.7.5：主页(个人主页/时间线)的 7 图宫格同样会把操作栏挤进宫格右侧空位(用户反馈"靠边")，
    //   所以主页和详情页都需要下移。v1.7.4 曾一刀切只对 /status/ 下移，导致主页操作栏回到右侧空位。
    //   v1.7.3 的"主页大空白"元凶不是下移本身，而是 fixReplyComposer 用 document 级兜底
    //   误抓了页面其它 textarea、给大容器加了数百 px margin —— 已在 fixReplyComposer 内修复。
    var cr = container.getBoundingClientRect();
    if (!cr.height) return;
    // v1.7.2：操作栏 + 统计行(时间/浏览量)一起处理。两者在详情页都被 X 排进宫格右侧空位，
    // 旧版只修操作栏，统计行被第7张图盖住。收集后统一按"宫格底部 + 累计高度"依次堆叠，互不重叠。
    // ★ v1.7.6：不再单独下移\"时间+浏览量\"行。
    //   现在 X 把浏览量链接和 回复/转帖/点赞/书签/分享 排在同一行（同一个操作栏容器里），
    //   旧版 findStatRows 会把该链接外面的小 wrapper 当成独立\"统计行\"，
    //   于是它既被父操作栏 transform 一次、又被自己 transform 一次 → 位移翻倍，
    //   表现为\"2.1万浏览\"掉到下一行、操作栏和它之间空出一大块（用户截图里的空白）。
    //   操作栏整体下移时浏览量会跟着走，本就不需要单独处理。
    var bars = findActionBars(root);
    var seen = [];
    bars = bars.filter(function (b) {
      if (!b || b === container || container.contains(b) || seen.indexOf(b) !== -1) return false;
      seen.push(b);
      return true;
    });
    // 绝不对\"已被另一个待位移元素包含的节点\"再施加位移（否则 transform 会叠加两次）
    bars = bars.filter(function (b) {
      return !bars.some(function (o) { return o !== b && o.contains(b); });
    });
    // v1.7.2 稳健算法：统计行与操作栏在同侧垂直排列，应保持【原有相对间距】一起平移到宫格下方。
    //   做法：算每行"基准 top"(当前视觉 top − 已施加 push) → 按基准 top 排序 →
    //         取最靠上的一行的基准 top 作锚点，统一位移 groupShift = (宫格底+8) − 锚点，
    //         每行都施加相同位移 → 相对间距完全保留，绝不会互相重叠。
    //   撤销：若锚点本就在宫格下方(没被挤进来)，清掉所有 push。
    var items = bars.map(function (bar) {
      var br = bar.getBoundingClientRect();
      if (!br.height) return null;
      var curPush = bar.__xwgBarPush || 0;
      return { el: bar, baseTop: br.top - curPush, baseBottom: br.bottom - curPush, curPush: curPush };
    }).filter(Boolean);
    items.sort(function (a, b) { return a.baseTop - b.baseTop; });
    // v1.7.10：items 可能为空（该推文没有可识别的操作栏，如某些转载/纯媒体卡片）。
    //   旧代码直接取 items[0].baseTop → 抛 TypeError → 整个 gridify 循环被打断，
    //   后续推文全部不再宫格化，页面停在半残状态。
    var anchor = items[0];
    if (anchor) {
      var inGrid = anchor.baseTop < cr.bottom - 4 && anchor.baseBottom > cr.top;
      var groupShift = inGrid ? (Math.ceil(cr.bottom + 8 - anchor.baseTop)) : 0;
      var changed = false;
      items.forEach(function (it) {
        var bar = it.el;
        if (groupShift > 0) {
          if (bar.__xwgBarPush !== groupShift) changed = true;
          bar.__xwgBarPush = groupShift;
          bar.style.setProperty('transform', 'translateY(' + groupShift + 'px)', 'important');
          bar.style.setProperty('position', 'relative', 'important');
          bar.style.setProperty('z-index', '5', 'important');
          bar.setAttribute('data-xwg-actionbar', '1');
        } else if (it.curPush) {
          bar.style.removeProperty('transform');
          bar.style.removeProperty('position');
          bar.style.removeProperty('z-index');
          bar.__xwgBarPush = 0;
          bar.removeAttribute('data-xwg-actionbar');
          changed = true;
        }
      });
      // 位移变化后重算推文高度：transform 不动文档流，ResizeObserver 只盯 container、不会因行位移触发。
      // compensateHeight 只改 root 的 minHeight、不改 container 尺寸，故不会自激。
      if (changed) compensateHeight(root, container);
    }

    // v1.7.3 关键修复：详情页"发布你的回复"框若与下移后的操作栏重叠，用真实 margin 把整个
    // 回复框容器推到操作栏下方。用 margin（占文档流）而非 transform：能带着下一条推文一起走，
    // 不会出现"操作栏压在输入框上"。幂等：记录累计 margin，基于还原后的原始 top 计算目标值。
    fixReplyComposer(root);

    // v1.7.3 诊断：把详情页关键元素的坐标/层级写进 window，供 ?xwgdiag 标题输出（不影响功能）。
    try {
      var qb = $('textarea[aria-label*="回复"], textarea[placeholder*="回复"]', root);
      var chain = [];
      if (qb) {
        var e = qb;
        for (var z = 0; z < 6 && e && e !== document.body; z++, e = e.parentElement) {
          var role = (e.getAttribute && e.getAttribute('role')) ? '#' + e.getAttribute('role') : '';
          var tid = (e.getAttribute && e.getAttribute('data-testid')) ? '@' + e.getAttribute('data-testid') : '';
          chain.push((e.tagName || '').toLowerCase() + role + tid);
        }
      }
      function rect2(el) {
        if (!el) return 'na';
        var b = el.getBoundingClientRect();
        return Math.round(b.top) + '-' + Math.round(b.bottom);
      }
      window.__xwgLayoutDiag =
        '|L host=' + rect2(container) +
        ' art=' + rect2(root) + ' minH=' + (root.style.minHeight || '-') +
        ' nItem=' + items.length + ' shift=' + Math.round(groupShift) +
        ' qb=' + rect2(qb) + ' qbInArt=' + (qb && root.contains(qb) ? 1 : 0) +
        ' chain=' + chain.join('>');
      // v1.7.12 诊断：空白在哪里。输出宫格底 → 统计行/操作栏/回复框 的间距，以及容器到推文根之间
      //   每一层的高度与内联样式（看是谁在撑空间：min-height / height / padding）。
      try {
        var gr2 = container.getBoundingClientRect();
        var st = root.querySelector('a[href$="/analytics"]');
        var stTop = st ? Math.round(st.getBoundingClientRect().top) : -1;
        var barTops = items.map(function (it) {
          var r2 = it.el.getBoundingClientRect();
          return Math.round(r2.top) + '-' + Math.round(r2.bottom);
        }).join(',');
        var fr2 = (container.__xwgFrames || []).map(function (f) {
          var r3 = f.getBoundingClientRect();
          return Math.round(r3.top) + '-' + Math.round(r3.bottom) +
            (f.__xwgFrameShrunk ? 'S' : '') + (f.__xwgFrameH || '');
        }).join(',');
        var walk = [], e2 = container.parentElement;
        for (var w = 0; e2 && e2 !== root && w < 6; w++, e2 = e2.parentElement) {
          var c2 = window.getComputedStyle(e2);
          var r4 = e2.getBoundingClientRect();
          walk.push(Math.round(r4.top) + '-' + Math.round(r4.bottom) +
            '[' + c2.position + ',' + (c2.display || '') + ',mh=' + (c2.minHeight || 'auto') +
            ',h=' + (c2.height || 'auto') + ',pt=' + (c2.paddingTop || '0') + ',pb=' + (c2.paddingBottom || '0') + ']' +
            (e2.getAttribute('data-xwg-frame') ? ' FRAME:' + e2.getAttribute('data-xwg-frame-mode') : '') +
            (e2.__xwgSkip ? ' SKIP:' + e2.__xwgSkip : ''));
        }
        window.__xwgLayoutDiag += ' || GAP gridBottom=' + Math.round(gr2.bottom) +
          ' statTop=' + stTop + ' gap=' + Math.round(stTop - gr2.bottom) +
          ' bar=' + barTops + ' frames=' + (fr2 || '-') + ' walk=' + walk.join(' > ') +
          ' minHframes=' + ((container.__xwgFrames || []).length) +
          ' compCalls=' + (window.__xwgCompCalls || 0) + ' compLog=' + (window.__xwgCompLog || '-') +
          ' hostStyle=' + (container.getAttribute('style') || '-').slice(0, 120);
        // ★ v1.7.25 容器内部诊断：真机 gap=-175/-367 时 grid 高 381 而格子只到 192，
        //   空白在**容器内部**。这里直接量容器自身高度、内容高度、格子实测底边，
        //   并列出 article 直接子节点各自的 top/bottom —— 一望即知统计行是不是被裹进了宫格。
        try {
          var csG = window.getComputedStyle(container);
          var cCells = container.querySelectorAll('[data-xwg-cell="1"]');
          var cBot = 0, cTop = 1e9, cN = cCells.length;
          for (var kk = 0; kk < cCells.length; kk++) {
            var rr5 = cCells[kk].getBoundingClientRect();
            if (rr5.bottom > cBot) cBot = rr5.bottom;
            if (rr5.top < cTop) cTop = rr5.top;
          }
          var kids = [], kNode = root.firstElementChild, kGuard = 0;
          while (kNode && kGuard < 8) {
            var kr = kNode.getBoundingClientRect();
            if (kr.height > 1) {
              kids.push(Math.round(kr.top) + '-' + Math.round(kr.bottom) +
                (kNode.contains(container) ? '<G' : '') +
                (kNode.getAttribute('data-testid') ? ':' + kNode.getAttribute('data-testid') : ''));
            }
            kNode = kNode.nextElementSibling; kGuard++;
          }
          window.__xwgLayoutDiag += ' || BOX ver=' + SCRIPT_VER + ' ch=' + container.clientHeight +
            ' sh=' + container.scrollHeight +
            ' cssH=' + csG.height + ' mh=' + csG.minHeight +
            ' gtc=' + (csG.gridTemplateColumns || '-') +
            ' gtr=' + (csG.gridTemplateRows || '-') +
            ' gar=' + (csG.gridAutoRows || '-') +
            ' rows=' + (container.getAttribute('data-xwg-cols') || '?') +
            ' n=' + cN +
            ' cellTop=' + Math.round(cTop) + ' cellBot=' + Math.round(cBot) +
            ' innerDead=' + Math.round(gr2.bottom - cBot) +
            ' artKids=' + (kids.join(',') || '-');
        } catch (e4) { window.__xwgLayoutDiag += '|BOXerr ' + (e4.message || ''); }
      } catch (e3) { window.__xwgLayoutDiag += '|GAPerr ' + (e3.message || ''); }
    } catch (e) { window.__xwgLayoutDiag = '|L ERR ' + (e.message || ''); }
  }
  function unfixActionBars(root) {
    if (!root) return;
    $$('[data-xwg-actionbar="1"]', root).forEach(function (el) {
      el.style.removeProperty('transform');
      el.style.removeProperty('position');
      el.style.removeProperty('z-index');
      el.__xwgBarPush = 0;
      el.removeAttribute('data-xwg-actionbar');
    });
    $$('[data-xwg-replybox="1"]', root).forEach(function (el) {
      el.style.removeProperty('margin-top');
      el.__xwgCpPush = 0;
      el.removeAttribute('data-xwg-replybox');
    });
  }

  function applyGrid(container, cards, cols, created) {
    if (!container || cards.length < 2) return null;
    if (container.dataset[GRID_MARK] === '1') {
      // 已处理过：只做幂等刷新（列数/标记可能因 React 重渲染变化），不重复建层
      container.dataset.xwgCols = String(cols);
      cards.forEach(function (c) { if (c && c.setAttribute) c.setAttribute('data-xwg-cell', '1'); });
      applyFit(container, cards, cols);
      watchHeight(container); // 幂等也确保高度兜底在运行
      fixActionBars(container); // 幂等刷新操作栏修复
      return container;
    }

    // 容器直接变 grid：不新建 div，不 appendChild 移动任何原节点
    container.setAttribute('data-xwg-grid', '1');
    container.dataset.xwgCols = String(cols);
    // 每张原始卡片打 cell 标记（属性改动，节点位置不变，React 无感）
    cards.forEach(function (c) { if (c && c.setAttribute) c.setAttribute('data-xwg-cell', '1'); });
    applyFit(container, cards, cols);
    // 放开媒体外层容器的限高，防止宫格溢出/盖住下一条推文
    container.__xwgAncestors = markAncestors(container);
    // 结构无关兜底：实测宫格溢出量撑高推文根（应对 absolute 媒体框等复杂结构）
    watchHeight(container);
    // 详情页操作栏防挤入宫格（首次 + 图片加载稳定后再测）
    fixActionBars(container);
    [180, 600, 1400].forEach(function (d) {
      setTimeout(function () { clampGridWidth(container); fixActionBars(container); }, d);
    });

    container.dataset[GRID_MARK] = '1';
    container.__xwgCellCount = cards.length;
    return container;
  }

  function restoreGrid(container) {
    if (!container || container.dataset[GRID_MARK] !== '1') return;
    // 先清操作栏修复标记（此时还能定位到推文根）
    unfixActionBars(tweetRootOf(container));
    // 去掉容器标记，CSS 规则即刻失效，布局回到原生
    container.removeAttribute('data-xwg-grid');
    container.removeAttribute('data-xwg-fit');
    container.style.removeProperty('grid-template-columns');
    container.style.removeProperty('grid-template-rows'); // v1.7.28：行模板也复位
    clearForcedLayout(container); // v1.7.31：清掉内联 important 强制样式
    unclampGridWidth(container); // 撤销宽度钳制，把元素完璧归赵给 X
    // 去掉卡片标记；新建的补齐卡片直接移除
    $$(':scope > [data-xwg-cell="1"]', container).forEach(function (c) {
      if (c.__xwgCreated) { if (c.parentNode) c.parentNode.removeChild(c); }
      else c.removeAttribute('data-xwg-cell');
    });
    unmarkAncestors(container.__xwgAncestors);
    container.__xwgAncestors = null;
    unwatchHeight(container);
    delete container.dataset[GRID_MARK];
    container.__xwgCellCount = 0;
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

  // ★★★ v1.7.34 布局防爆兜底（针对"两边功能栏消失"）：
  //   X 新版详情页原生媒体网格是 6 列（上 2 格 span3 + 下 3 格 span2），轨道用 1fr=minmax(auto,1fr)，
  //   格子里是 1200px 固有宽的大图 → 父级 flex 项 min-width:auto 拒绝收缩，整列被撑到视口宽、
  //   左右侧栏被挤出屏幕。只要脚本还没接管（或某一轮取数异常跳过），就会出现这个症状。
  //   这里在分组一开始就先给媒体共同父容器及其到 article 的每一层补 min-width:0/max-width:100%，
  //   若它本身是 grid，再把列轨道最小值改成 0（保留 6 列与 spans，不改变原生 2+3 外观），
  //   保证任何时刻页面框架都不会被撑爆。
  //   ★★★ v1.7.36 真机资料页：根本没有宫格（4 条全是单图推文）页面照样被撑满 2180px。
  //   原因：只给「媒体容器 → article」补了 min-width:0；而真正挡住收缩的是 article 上面的
  //   主栏/布局层（X 用 max-width:600px + min-width:auto 的 flex 项），单图 2000px 固有宽度
  //   通过 min-content 把它顶开 → 整列变宽、侧栏挤出。所以必须一路补到 body。
  //   另外 6 列轨道改写只应给多图组（单图组改了可能把大图缩成 1/6 列）。
  function stabilizeMediaHost(links, multi) {
    if (!links || !links.length) return;
    var host = links[0].parentElement;
    while (host && host !== document.body && !links.every(function (a) { return host.contains(a); })) {
      host = host.parentElement;
    }
    if (!host || host === document.body) return;
    var el = host, aboveArt = false;
    for (var i = 0; el && el !== document.body && el !== document.documentElement && i < 40; i++, el = el.parentElement) {
      try {
        // 整条祖先链只补 min-width:0（断开 min-content 撑宽，让 flex 能收缩回主栏宽度）。
        // max-width:100% 只能写到 article 为止：再往上是主栏，写 100% 会把 X 自己的
        // max-width:600px 覆盖掉，反而让主栏铺满全屏（v1.7.36 初版踩过这个坑）。
        setImp(el, 'min-width', '0');
        if (!aboveArt) {
          setImp(el, 'max-width', '100%');
          if (el.tagName === 'ARTICLE' || el.getAttribute('role') === 'article') aboveArt = true;
        }
      } catch (e1) {}
    }
    if (!multi) return;
    try {
      var hc = window.getComputedStyle(host);
      if (hc && hc.display && hc.display.indexOf('grid') !== -1) {
        host.style.setProperty('grid-template-columns', 'repeat(6,minmax(0,1fr))', 'important');
        host.style.setProperty('grid-template-rows', 'none', 'important');
      }
    } catch (e2) {}
  }
  // v1.7.36：不论页面有没有匹配到 photo 链接，都先给 X 的主栏容器及其祖先断开 min-content 撑宽
  //   只写 min-width:0，保留 X 自己的 max-width（600px）；写 max-width:100% 反而会让主栏铺满全屏。
  function stabilizeColumn() {
    var seeds = $$('[data-testid="primaryColumn"], main, [role="main"], article, [role="article"]');
    seeds.forEach(function (s) {
      var el = s;
      for (var i = 0; el && el !== document.body && el !== document.documentElement && i < 30; i++, el = el.parentElement) {
        try {
          setImp(el, 'min-width', '0');
        } catch (e1) {}
      }
    });
  }

  // v1.7.42：左栏导航"刷新瞬间出现、随后被运行时隐藏"的持续守护。
  //   用户实测：刷新时能看到左栏，几秒后消失 —— 说明不是静态 CSS 隐藏，而是页面加载后
  //   某个运行时逻辑（React hydration / 后插入的 !important 样式表 / hidden 类）把它压掉。
  //   样式表规则会被更晚插入的同级 !important 覆盖，所以这里用内联 !important 写回，
  //   并由既有 MutationObserver(attributes/style,class) → schedule(run) 持续维持。
  //   setImp 幂等，值没变就不写，避免自激；严格排除 col-start-2，绝不碰 600/424 主栏几何。
  function restoreLeftNav() {
    if (window.innerWidth < 1265) return; // 窄屏保持 X 自己的响应式布局
    var grid = document.querySelector('div.grid.grow');
    if (!grid) return;
    var kids = grid.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (!el || !el.style) continue;
      var cls = el.getAttribute('class') || '';
      if (/(^|\s)col-start-2(\s|$)/.test(cls)) continue;
      setImp(el, 'display', 'flex');
      setImp(el, 'flex-direction', 'column');
      setImp(el, 'transform', 'none');
      setImp(el, 'visibility', 'visible');
      setImp(el, 'opacity', '1');
    }
  }

  function gridifyInlineMedia() {
    if (!cfg.mediaGrid) { window.__xwgDbg = 'mediaGrid-flag-OFF'; return; }
    var root = $('[data-testid="primaryColumn"]') || $('main') || document.body;
    var links = $$(PHOTO_LINK_SEL, root);
    window.__xwgDiagLog = [];
    if (links.length < 1) {
      dbgInfo = { groups: 0, applied: 0, detail: ['无 photo 链接'] };
      window.__xwgDbg = 'noLinks root=' + (root.getAttribute && root.getAttribute('data-testid') || root.tagName) +
        ' sw/cw=' + (document.documentElement.scrollWidth || 0) + '/' + (document.documentElement.clientWidth || 0);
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
    var dlog = [];
    function ddesc(el) {
      if (!el) return 'null';
      var c = (el.getAttribute && el.getAttribute('class')) || '';
      return (el.tagName || '?').toLowerCase() + (c ? '.' + c.split(/\s+/)[0].slice(0, 18) : '') +
        (el.getAttribute && el.getAttribute('data-testid') ? '@' + el.getAttribute('data-testid') : '');
    }
    Object.keys(groups).forEach(function (sid) {
      // v1.7.10：单条推文结构异常（缺父节点、fiber 拿不到等）只跳过这一条，
      //   绝不让异常冒到 forEach 外面 —— 旧版一次报错会中断整轮 gridify，
      //   后续推文全部不宫格化，页面留在"图片按原始尺寸铺满、两侧栏被挤出"的半残状态。
      var gtag = 's' + sid.slice(-4);
      try {
      // 先做防爆兜底（在任何取数/异常之前），保证页面框架不被原生网格/大图撑宽
      var preSeen = {}, preUniq = 0;
      groups[sid].forEach(function (a) {
        var h0 = a.getAttribute('href');
        if (!preSeen[h0]) { preSeen[h0] = 1; preUniq++; }
      });
      try { stabilizeMediaHost(groups[sid], preUniq >= 2); } catch (eSt) {}
      var as = groups[sid];
      // 同一个 photo/N 可能同时在时间线卡片和图片预览里出现，按 href 去重
      var hrefSeen = {}, uniqLinks = [];
      as.forEach(function (a) {
        var h = a.getAttribute('href');
        if (hrefSeen[h]) return;
        hrefSeen[h] = 1;
        uniqLinks.push(a);
      });
      if (uniqLinks.length < 2) { dlog.push(gtag + ' uniq' + uniqLinks.length); return; }
      groupCount++;

      var cards = uniqueCards(uniqLinks.map(function (a) { return inlineCardOf(a); }));
      dlog.push(gtag + ' a' + as.length + '->u' + uniqLinks.length + ' cards' + cards.length +
        ' card0=' + ddesc(cards[0]) + ' p=' + ddesc(cards[0] && cards[0].parentElement));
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
      if (!host || host === document.body) { dlog.push(gtag + ' host=' + (host ? 'BODY' : 'null')); return; }
      var allCards = cards.concat(extra);
      if (allCards.length < 2) { dlog.push(gtag + ' all' + allCards.length); return; }
      dlog[dlog.length - 1] += ' host=' + ddesc(host) + ' w' + Math.round(host.getBoundingClientRect().width);

      // v1.7.1 关键修复：不再因"官方已是网格"而跳过。
      // X 新版官方网格会把超出张数(第7+)用 CSS 藏起来、在末图叠 "+" 折叠——DOM 有节点但看不见。
      // 旧逻辑把这种官方网格判为"无需处理"并标记 xwgSkipped=1，React 重渲染后脚本永久放弃接管，
      // 于是永远停在 6 张(诊断: 数据7/有图7 却 [官方网格,跳过])。这正是"只显示6张"的根因。
      // 现在：清除历史跳过标记，统一走 applyGrid（unclip 解除裁剪 + CSS grid 铺开全部图）。
      if (host.dataset.xwgSkipped) { delete host.dataset.xwgSkipped; }
      if (host.dataset[GRID_MARK] === '1') {
        // 已处理：幂等刷新标记。React 重渲染可能替换了卡片节点，重新打标记即可，不再动 DOM 结构
        applied++;
        var cols0 = colsFor(total);
        applyGrid(host, allCards, cols0);
        detail[detail.length - 1] += ' [已宫格·刷新]';
        return;
      }
      var cols = colsFor(total);
      // 补齐卡片是新建节点，需要真正插进 host 才能成为 CSS grid 的子项
      extra.forEach(function (n) { if (!n.parentNode) host.appendChild(n); });
      var g = applyGrid(host, allCards, cols);
      if (g) {
        applied++;
        detail[detail.length - 1] += ' → ' + cols + '列 ✓';
      }
      } catch (e) {
        detail.push('status ' + sid + ': 异常 ' + (e && e.message ? e.message : e));
        dlog.push(gtag + ' ERR:' + (e && e.message ? e.message : e));
      }
    });

    dbgInfo = { groups: groupCount, applied: applied, detail: detail };
    window.__xwgDbg = 'links' + links.length + ' grp' + groupCount + ' app' + applied + ' {' + dlog.slice(0, 6).join(' ; ') + '}';
    debugPanel();
    // v1.7.0 临时诊断：仅当 URL 带 ?xwgdiag 时把每组检测写进标题，便于真机无控制台时读取（DOM N/数据 N/补 N）
    try {
      if (location.search.indexOf('xwgdiag') >= 0) {
        var dtitle = 'XWG-DIAG ' + detail.join(' | ') + (window.__xwgLayoutDiag || '') + ' || fiber=' + (window.__xwgDiag || '');
        document.title = dtitle.slice(0, 300);
      }
    } catch (e) {}
  }

  function restoreAllMediaCells() {
    // v1.6：容器本身就是 grid 标记节点，直接还原它（不再有生成的 grid 子元素）
    $$('[data-xwg-grid="1"]').forEach(function (container) { restoreGrid(container); });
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

  // ★ v1.7.18 全局自愈：清除被旧版本写成离谱值的 min-height（真机实测出现过 87805px，
//   在主页表现为"往下滚动突然一大段空白"）。
//   判据：元素的 min-height 明显大于它自身内容高度时，就是历史污染 → 直接摘掉。
//   用内容高度（子节点实测底边相对顶部的距离）作参照，不依赖被污染的值本身。
function healGiantMinHeight() {
  var cands = $$('[data-xwg-grid="1"]');
  cands.forEach(function (g) {
    var root = tweetRootOf(g);
    if (!root) return;
    var mh = parseFloat(root.style.minHeight) || 0;
    if (mh <= 0) return;
    // 用格子内容量真实高度
    var cb = 0, cells = g.querySelectorAll('[data-xwg-cell="1"]');
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getBoundingClientRect();
      if (r.bottom > cb) cb = r.bottom;
    }
    var rr = root.getBoundingClientRect();
    var contentH = cb ? (cb - rr.top) : root.scrollHeight;
    // 内容高度的 3 倍还多 500px → 一定是污染，摘掉
    if (contentH > 0 && mh > contentH * 3 + 500) {
      root.__xwgMinH = 0;
      root.style.removeProperty('min-height');
      try { window.__xwgHealLog = (window.__xwgHealLog || '') + '[cleared:' + Math.round(mh) + '>content' + Math.round(contentH) + ']'; } catch (e) {}
    }
  });
}

// v1.7.10 全局自愈：只要页面出现横向溢出（这正是"整页被拉到全屏、两侧功能栏消失"的判据），
  //   就把每个已宫格化的容器按实测父宽重新钳一次。即使某次 React 重渲染把宽度基准弄丢，
  //   下一轮 run 也能把页面拉回正常宽度，不用刷新。
  function healOverflow() {
    var de = document.documentElement;
    if (!de) return;
    var vw = de.clientWidth || window.innerWidth || 0;
    if (vw && de.scrollWidth > vw + 8) {
      $$('[data-xwg-grid="1"]').forEach(function (g) {
        g.__xwgBaseW = 0;   // 清掉缓存，强制按当前父宽重算
        clampGridWidth(g);
        if (g.getBoundingClientRect().width > vw - 8) {
          // 连父级都被撑爆、找不到合法基准 → 钳到 X 主栏上限兜底（旧版写 vw-40 会在大屏上钉成 2098px，反而把整页撑死）
          var fb = Math.min(vw - 40, XWG_MAX_COL);
          g.style.setProperty('width', fb + 'px', 'important');
          g.style.setProperty('max-width', fb + 'px', 'important');
          g.__xwgBaseW = fb;
        }
      });
    }
  }

  // v1.7.12 独立探针：不依赖任何分支，直接量"宫格底 → 统计行 / 回复框"之间的空白，
  //   以及容器到推文根之间每一层的高度与内联样式（谁在撑空间）。
  //   结果同时写进标题和一个固定 DOM 节点（标题会被 gridifyInlineMedia 覆盖，DOM 节点更可靠）。
  function gapProbeOut(txt) {
    try {
      var box = document.getElementById('xwg-probe');
      if (!box) {
        box = document.createElement('div');
        box.id = 'xwg-probe';
        box.setAttribute('data-xwg-probe', '1');
        box.style.cssText = 'position:fixed;left:0;bottom:0;z-index:2147483647;background:#fff;color:#000;' +
          'font:11px/1.35 monospace;padding:4px;max-width:96vw;white-space:pre-wrap;border:2px solid #f00';
        (document.body || document.documentElement).appendChild(box);
      }
      if (box.textContent !== txt) box.textContent = txt;
      // v1.7.16：把同样的完整文本挂到 window，供读取（标题会被截断到 900 字符）
      window.__xwgProbeText = txt;
      document.documentElement.setAttribute('data-xwg-probe-text', txt.slice(0, 4000));
    } catch (e) {}
  }
  function gapProbe(container) {
    try {
      var root = tweetRootOf(container);
      if (!root) { gapProbeOut('PROBE no-root'); return ''; }
      var gr = container.getBoundingClientRect();
      var st = root.querySelector('a[href$="/analytics"]');
      var stTop = st ? Math.round(st.getBoundingClientRect().top) : -1;
      var qb = $('textarea[aria-label*="回复"], textarea[placeholder*="回复"]', root);
      var qbTop = qb ? Math.round(qb.getBoundingClientRect().top) : -1;
      var lines = [];
      var e = container.parentElement;
      for (var w = 0; e && e !== root && w < 8; w++, e = e.parentElement) {
        var cs = window.getComputedStyle(e);
        var r = e.getBoundingClientRect();
        lines.push(w + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' h' + Math.round(r.height) +
          ' ' + cs.position + '/' + cs.display +
          ' mh=' + cs.minHeight + ' h=' + cs.height + ' mhx=' + cs.maxHeight +
          ' pt=' + cs.paddingTop + ' pb=' + cs.paddingBottom +
          ' ov=' + cs.overflow + ' flex=' + cs.flexGrow + '/' + cs.flexBasis +
          ' ar=' + (cs.aspectRatio || '-') +
          (e.getAttribute('data-xwg-frame') ? ' FRAME:' + e.getAttribute('data-xwg-frame-mode') : '') +
          (e.__xwgSkip ? ' SKIP:' + e.__xwgSkip : '') +
          (e.getAttribute('data-xwg-unclip') ? ' UNCLIP' : '') +
          (e.getAttribute('data-testid') ? ' @' + e.getAttribute('data-testid') : ''));
      }
      // ★ v1.7.32：格子级网格定位探针（修跨列前的取证）
      var cellGeo = '';
      try {
        var gcels = container.querySelectorAll('[data-xwg-cell="1"]');
        var gp = [];
        for (var gi = 0; gi < gcels.length && gi < 5; gi++) {
          var gcs = window.getComputedStyle(gcels[gi]);
          var gr = gcels[gi].getBoundingClientRect();
          gp.push((gi + 1) + ':' + Math.round(gr.width) + 'x' + Math.round(gr.height) +
            ',gc=' + gcs.gridColumn + ',gr=' + gcs.gridRow +
            ',sty=' + ((gcels[gi].getAttribute('style') || '-').slice(0, 48)));
        }
        cellGeo = ' | cells=' + gp.join(';');
      } catch (eg) {}
      var rr = root.getBoundingClientRect();
      var head = 'PROBE grid=' + Math.round(gr.top) + '-' + Math.round(gr.bottom) +
        ' h' + Math.round(gr.height) + ' | statTop=' + stTop +
        ' gap=' + Math.round(stTop - gr.bottom) + ' | qbTop=' + qbTop +
        ' | art=' + Math.round(rr.top) + '-' + Math.round(rr.bottom) + ' h' + Math.round(rr.height) +
        ' minH=' + (root.style.minHeight || '-') +
        ' | frames=' + ((container.__xwgFrames || []).length) +
        ' | compCalls=' + (window.__xwgCompCalls || 0) + cellGeo;
      // ★ v1.7.17 诊断核心：量"格子真实内容底边 → 统计行顶"= 用户真正看到的空白。
      //   旧探针量的是"容器底 → 统计行顶"，容器底部可能被 min-height 虚高，
      //   导致空白明明在容器内部却报成 0。这是之前一直对不上的原因。
      try {
        var dCells = container.querySelectorAll('[data-xwg-cell="1"]');
        var dCb = 0, dCw = 0, dCh = 0;
        for (var di = 0; di < dCells.length; di++) {
          var dR = dCells[di].getBoundingClientRect();
          if (dR.bottom > dCb) dCb = dR.bottom;
          if (dR.width > dCw) dCw = dR.width;
          if (dR.height > dCh) dCh = dR.height;
        }
        var dCols = container.getAttribute('data-xwg-cols') || '?';
        window.__xwgReal = 'n' + dCells.length + ' cols' + dCols +
          ' cellW' + Math.round(dCw) + ' cellH' + Math.round(dCh) +
          ' cellBottom' + Math.round(dCb) +
          ' containerBottom' + Math.round(gr.bottom) +
          ' innerDead' + Math.round(gr.bottom - dCb) +
          ' REALGAP' + Math.round(stTop - dCb);
        head += ' || ' + window.__xwgReal;
      } catch (eR) { window.__xwgReal = 'err ' + (eR.message || ''); }
      var txt = head + '\n' + lines.join('\n');
      // ★★★ v1.7.16 空白带扫描（这是定位"中间还有空白"最直接的手段）：
      //   做法：在推文章节内，把所有"有实际可见内容"的元素的可视纵向区间收集起来
      //   （注意用 clip-path / overflow 裁剪后的实际可见范围，而不是元素盒子的范围），
      //   然后自上而下找"连续没有任何可见内容"的区间 —— 那就是用户看到的空白。
      //   并报出每个空白带上下边界分别是哪个元素，直接指出是谁造成的。
      try {
        var rr0 = root.getBoundingClientRect();
        var arts = root.matches && root.matches('[role="article"],article') ? root
                 : root.querySelector('[role="article"],article') || root;
        var ar0 = arts.getBoundingClientRect();
        var vis = [];   // {t,b,label}
        var all = arts.querySelectorAll('*');
        for (var vi = 0; vi < all.length; vi++) {
          var vn = all[vi];
          // 元素本身若被 display:none 跳过
          var vcs = window.getComputedStyle(vn);
          if (vcs.display === 'none' || vcs.visibility === 'hidden') continue;
          var vr = vn.getBoundingClientRect();
          if (vr.height < 3 || vr.width < 12) continue;
          // 计算"实际可见"的纵向范围：先按 clip-path inset 裁，再按祖先 overflow:hidden 裁
          var vt = vr.top, vb = vr.bottom;
          var cp = vcs.clipPath || '';
          if (/inset/.test(cp)) {
            var nums = (cp.match(/-?[\d.]+/g) || []).map(parseFloat);
            var topIn = 0, botIn = 0;
            if (nums.length === 1) { topIn = botIn = nums[0]; }
            else if (nums.length === 2) { topIn = botIn = nums[0]; }
            else if (nums.length === 3) { topIn = nums[0]; botIn = nums[2]; }
            else { topIn = nums[0]; botIn = nums[2]; }
            vt += topIn; vb -= botIn;
          }
          // 祖先 overflow 裁剪
          var anc = vn.parentElement, guard = 0;
          while (anc && anc !== arts.parentElement && guard++ < 20) {
            var acs = window.getComputedStyle(anc);
            if (acs.overflow !== 'visible' || acs.overflowY !== 'visible') {
              var aR = anc.getBoundingClientRect();
              if (vt < aR.top) vt = aR.top;
              if (vb > aR.bottom) vb = aR.bottom;
            }
            anc = anc.parentElement;
          }
          if (vb - vt < 3) continue;   // 被裁没了，不算内容
          var lb = vn.tagName.toLowerCase();
          if (vn.getAttribute('data-testid')) lb += '@' + vn.getAttribute('data-testid');
          if (vn.getAttribute('role')) lb += '#' + vn.getAttribute('role');
          var hasImg = vn.tagName === 'IMG' || vn.tagName === 'VIDEO' ||
                       (vn.querySelector && vn.querySelector('img,video'));
          if (hasImg) lb += '[media]';
          vis.push({ t: Math.round(vt), b: Math.round(vb), label: lb });
        }
        // 找出所有的空白带：把可见区间按上边界排序，扫描相邻重叠合并后的缝隙
        vis.sort(function (a, b) { return a.t - b.t; });
        var merged = [];
        vis.forEach(function (v) {
          var last = merged[merged.length - 1];
          if (last && v.t <= last.b) { if (v.b > last.b) last.b = v.b; }
          else merged.push({ t: v.t, b: v.b, from: v.label });
        });
        var blanks = [];
        for (var mi = 1; mi < merged.length; mi++) {
          var gap0 = merged[mi].t - merged[mi - 1].b;
          if (gap0 >= 20) {
            blanks.push('[' + merged[mi - 1].b + '→' + merged[mi].t + ' =' + gap0 + 'px]' +
              ' 上:' + merged[mi - 1].from + ' 下:' + merged[mi].from);
          }
        }
        txt += '\nART ' + Math.round(ar0.top) + '-' + Math.round(ar0.bottom) + ' h' + Math.round(ar0.height) +
               ' 可见块' + vis.length +
               '\nBLANKS(>=20px) ' + (blanks.length ? blanks.join('  ||  ') : '无');
        window.__xwgBlanks = blanks.length ? blanks.join(' || ') : 'NONE';
        window.__xwgBlanksShort = blanks.length
          ? blanks.map(function (s) { return s.split(' 上:')[0]; }).join(',')
          : 'NONE';
      } catch (eB) { txt += '\nBLANKS err ' + (eB.message || ''); }
      gapProbeOut(txt);
      return ' || GAP grid=' + Math.round(gr.top) + '-' + Math.round(gr.bottom) +
        ' statTop=' + stTop + ' gap=' + Math.round(stTop - gr.bottom) +
        ' qbTop=' + qbTop + ' art=' + Math.round(rr.top) + '-' + Math.round(rr.bottom) +
        ' minH=' + (root.style.minHeight || '-') + ' walk=' + lines.join(' > ') +
        ' compCalls=' + (window.__xwgCompCalls || 0) + ' compLog=' + (window.__xwgCompLog || '-') +
        ' || REAL ' + (window.__xwgReal || '-') +
        ' || BLANK ' + (window.__xwgBlanks || '-');
    } catch (e) { gapProbeOut('PROBE err ' + (e.message || e)); return '|GAPerr ' + (e.message || ''); }
  }

  function run() {
    refreshStyle();
    try { stabilizeColumn(); } catch (eSC) {}
    try { restoreLeftNav(); } catch (eLN) {}
    if (cfg.viewerGrid) setupViewer();
    else teardownViewer();
    try { if (cfg.mediaGrid) gridifyInlineMedia(); else restoreAllMediaCells(); }
    catch (eG) { window.__xwgDbg = 'THROW ' + (eG && eG.message); }
    healOverflow();
    healGiantMinHeight();
    // v1.7.12 真机诊断：?xwgdiag 时把最近一次的布局数据写进标题（详情页空白排查用）
    try {
      if (location.search.indexOf('xwgdiag') >= 0) {
        var gs = $$('[data-xwg-grid="1"]');
        var gd = gs.length ? gapProbe(gs[0]) : '|GAP-nogrid n=' + gs.length;
        var de0 = document.documentElement;
        var pc0 = $('[data-testid="primaryColumn"]');
        var pcW = pc0 ? Math.round(pc0.getBoundingClientRect().width) : -1;
        if (!gs.length) {
          var mEl = $('main');
          var art0 = $('article');
          gd += ' sw/cw=' + (de0.scrollWidth || 0) + '/' + (de0.clientWidth || 0) +
            ' pcW=' + pcW +
            ' mainW=' + (mEl ? Math.round(mEl.getBoundingClientRect().width) : -1) +
            ' art0W=' + (art0 ? Math.round(art0.getBoundingClientRect().width) : -1) +
            ' || DBG ' + (window.__xwgDbg || '-');
        }
        document.title = ('XWG v' + SCRIPT_VER + ' DIAG ' + gd + ' ' + (window.__xwgLayoutDiag || '')).slice(0, 1400);
      }
    } catch (e) {}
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

  /* ==== v1.7.38 本地实时调试桥（只有 URL 带 ?xwglive 才启用；只访问 127.0.0.1） ==== */
  try {
    window.__xwgApi = {
      run: run, schedule: schedule, cfg: cfg, stabilizeColumn: stabilizeColumn,
      stabilizeMediaHost: stabilizeMediaHost, gridifyInlineMedia: gridifyInlineMedia,
      healOverflow: healOverflow, gapProbe: gapProbe, forceGridLayout: forceGridLayout,
      clampGridWidth: clampGridWidth
    };
  } catch (e) {}
  function xwgDump() {
    function ds(el) {
      if (!el) return 'null';
      var c = (el.getAttribute && el.getAttribute('class')) || '';
      return (el.tagName || '?').toLowerCase() + (el.id ? '#' + el.id : '') +
        (el.getAttribute && el.getAttribute('data-testid') ? '@' + el.getAttribute('data-testid') : '') +
        (c ? '.' + c.split(/\s+/).slice(0, 2).join('.').slice(0, 44) : '');
    }
    function row(el, i) {
      if (!el) return 'null';
      try {
        var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        return (i !== undefined ? i + ' ' : '') + ds(el) +
          ' w=' + Math.round(r.width) + ' h=' + Math.round(r.height) + ' @' + Math.round(r.left) + ',' + Math.round(r.top) +
          ' | disp=' + cs.display + ' flex=' + cs.flexGrow + '/' + cs.flexShrink + '/' + cs.flexBasis +
          ' dir=' + cs.flexDirection + ' pos=' + cs.position + ' wx=' + cs.width + ' mnw=' + cs.minWidth + ' mxw=' + cs.maxWidth +
          ' ovx=' + cs.overflowX + ' cols=' + cs.gridTemplateColumns + ' as=' + cs.alignSelf +
          ' pad=' + cs.padding + ' mar=' + cs.margin +
          ' | style="' + ((el.getAttribute && el.getAttribute('style')) || '').slice(0, 180) + '"';
      } catch (e) { return ds(el) + ' ERR ' + e; }
    }
    var out = [];
    try {
      var de = document.documentElement;
      out.push('INFO vw=' + window.innerWidth + ' cw=' + de.clientWidth + ' sw=' + de.scrollWidth +
        ' bodyW=' + Math.round(document.body.getBoundingClientRect().width) +
        ' dpr=' + window.devicePixelRatio + ' screenW=' + screen.width +
        ' vv=' + (window.visualViewport ? Math.round(window.visualViewport.width) + '/' + window.visualViewport.scale : '-') +
        ' title=' + JSON.stringify((document.title || '').slice(0, 120)));
      var imgs = Array.prototype.slice.call(document.querySelectorAll('img')).map(function (im) {
        var r = im.getBoundingClientRect(); return { im: im, a: r.width * r.height };
      }).sort(function (a, b) { return b.a - a.a; });
      out.push('IMGS n=' + imgs.length);
      for (var k = 0; k < Math.min(3, imgs.length); k++) {
        var im = imgs[k].im, ir = im.getBoundingClientRect();
        out.push('IMG' + k + ' ' + row(im) + ' | nat=' + im.naturalWidth + 'x' + im.naturalHeight +
          ' src=…' + String(im.currentSrc || im.src || '').slice(-38));
      }
      if (imgs.length) {
        var el = imgs[0].im;
        for (var i = 0; i < 26 && el; i++, el = el.parentElement) {
          out.push('A' + row(el, i));
          if (el === de) break;
        }
      }
      var m = document.querySelector('main, [role="main"]');
      if (m) {
        var mel = m;
        for (var j = 0; j < 8 && mel; j++, mel = mel.parentElement) out.push('M' + row(mel, j));
        out.push('MAIN-KIDS ' + Array.prototype.slice.call(m.children).map(function (c) { return ds(c) + '=' + Math.round(c.getBoundingClientRect().width); }).join(' | '));
        var mp = m.parentElement;
        if (mp) out.push('MAIN-SIBS ' + Array.prototype.slice.call(mp.children).map(function (c) { return ds(c) + '=' + Math.round(c.getBoundingClientRect().width) + 'x' + Math.round(c.getBoundingClientRect().height); }).join(' | '));
      } else out.push('NO-MAIN');
      var hdr = document.querySelector('header[role="banner"], header');
      out.push('HDR ' + row(hdr));
      var side = document.querySelector('[data-testid="sidebarColumn"], aside');
      out.push('SIDE ' + row(side));
      var pc = document.querySelector('[data-testid="primaryColumn"]');
      out.push('PC ' + row(pc));
      var rr = document.getElementById('react-root');
      out.push('ROOT ' + row(rr));
      if (rr) {
        var chain = rr, ci = 0;
        while (chain && chain.children.length === 1 && ci < 8) {
          chain = chain.children[0]; ci++;
          out.push('RCHAIN' + ci + ' ' + row(chain));
          if (chain === m) break;
        }
      }
      out.push('TESTIDS ' + Array.prototype.slice.call(document.querySelectorAll('[data-testid]')).slice(0, 80).map(function (e) {
        var r = e.getBoundingClientRect(); return e.getAttribute('data-testid') + '=' + Math.round(r.width) + 'x' + Math.round(r.height);
      }).join(','));
      out.push('DBG ' + (window.__xwgDbg || '-') + ' || DIAG ' + (window.__xwgLayoutDiag || '-'));
    } catch (e) { out.push('DUMP-ERR ' + (e && e.stack || e)); }
    return out.join('\n');
  }
  function xwgSend(tag, txt) {
    try {
      GM_xmlhttpRequest({
        method: 'POST', url: 'http://127.0.0.1:8899/xwg_result', timeout: 5000,
        data: '=== ' + tag + ' @' + new Date().toISOString() + ' ===\n' + txt,
        headers: { 'Content-Type': 'text/plain' }
      });
    } catch (e) {}
  }
  if (location.search.indexOf('xwglive') >= 0) {
    (function liveBridge() {
      var lastState = null, styleEl = null, inFlight = false;
      function ensureStyle() {
        styleEl = document.getElementById('xwg-live-css');
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = 'xwg-live-css';
          (document.head || document.documentElement).appendChild(styleEl);
        }
      }
      function tick() {
        if (inFlight) return;
        inFlight = true;
        try {
          GM_xmlhttpRequest({
            method: 'GET', url: 'http://127.0.0.1:8899/xwg_state.txt?t=' + Date.now(), timeout: 2000,
            onload: function (r) {
              var st = String(r.responseText || '').trim();
              if (!st || st === lastState) { inFlight = false; return; }
              lastState = st;
              GM_xmlhttpRequest({
                method: 'GET', url: 'http://127.0.0.1:8899/xwg_live.css?t=' + Date.now(), timeout: 2000,
                onload: function (r2) {
                  try {
                    ensureStyle();
                    styleEl.textContent = String(r2.responseText || '');
                  } catch (e) {}
                  inFlight = false;
                  setTimeout(function () { xwgSend('state=' + st, xwgDump()); }, 400);
                },
                onerror: function () { inFlight = false; }
              });
            },
            onerror: function () { inFlight = false; }
          });
        } catch (e) { inFlight = false; }
      }
      setInterval(tick, 800);
      setTimeout(function () { tick(); xwgSend('initial', xwgDump()); }, 1800);
      setTimeout(function () { xwgSend('initial2', xwgDump()); }, 6000);
    })();
  }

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
