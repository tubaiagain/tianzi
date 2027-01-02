/**
 * 知识库 Notion 风格工作区模块（纯静态 ES Module，零构建依赖）。
 * 所有页面均以 kind === "knowledge" 存入 entries，扩展属性存于 entry.data，
 * 并保持 entry.content 同步为纯文本摘要，以兼容全局搜索、总览卡片与旧版记录。
 */

import { createSaveScheduler } from "./record-integrity.js?v=account-2fa-1";
import {
  ICON_THEME_COLORS,
  KB_COVERS,
  CURATED_COVER_PHOTOS,
  EMOJI_CATALOG,
  ensureAllLucideIcons,
  getLucideIconNames,
  renderLucideSvg,
  renderPageIconHtml,
  compressFileTo64Icon,
  compressFileToCoverImage,
  searchOnlineCovers
} from "./kb-pickers.js?v=knowledge-notion-46";
import { OverlayStore } from "./overlay-store.js?v=sync-20270102-2";
import {
  CARD_STYLES,
  NOTE_CARD_TONES,
  normalizeCardStyle,
  createCardData,
  createWebLinkInfoCard,
  renderCardBlockMarkup,
  renderTotpDisplayHtml,
  openCardEditorPopover
} from "./kb-cards.js?v=sync-20270102-2";
import { generateTotpSync, generateTotp } from "./kb-totp.js?v=account-2fa-1";
import {
  ATOM_THEMES,
  ATOM_THEME_KEYS,
  ATOM_COMPONENTS,
  ATOM_TOOL_SVGS,
  normalizeAtomTheme,
  isAllowedLowSatColor,
  createAtomContainerData,
  createAtomCardData,
  createAtomFlowData,
  createAtomBarData,
  isAtomBlockType,
  cloneAtomBlockDeep,
  atomBlockToPlainText,
  atomBlockToMarkdown,
  getContainerNestingDepth,
  renderAtomBlockMarkup
} from "./kb-atoms.js?v=kb-atoms-2";
import {
  previewMode,
  extractPastedLinkData,
  extractDomain,
  deriveSiteNameFromDomain,
  needsLinkTitleHydration,
  normalizeHttpUrl,
  normalizeDisplayMode,
  createWebLinkData,
  readLinkDataFromElement,
  applyLinkDataToElement,
  renderWebLinkHtml,
  sanitizeAnchorElement,
  fetchLinkMetadata,
  showLinkQuickBar,
  refreshLinkFloatingUi,
  bindLinkHoverScope
} from "./link-rich.js?v=preview-smart-1";

const KB_SIDEBAR_WIDTH_KEY = "tianzi.kb-sidebar-width.v1";
const KB_SIDEBAR_COLLAPSED_KEY = "tianzi.kb-sidebar-collapsed.v1";
const KB_RECENT_KEY = "tianzi.kb-recent.v1";
const KB_SPLIT_LAYOUT_KEY = "tianzi.kb-split-layout.v1";
const KB_GROUP_COLLAPSED_KEY = "tianzi.kb-group-collapsed.v1";
const KB_UNFILED_COLLAPSED_KEY = "tianzi.kb-unfiled-collapsed.v1";
const KB_SORT_MODE_KEY = "tianzi.kb-sort-mode.v1";
const KB_VIEW_MODE_KEY = "tianzi.kb-view-mode.v1";
const KB_MOBILE_VIEW_MODE_KEY = "tianzi.kb-mobile-view-mode.v1";
const KB_MOBILE_HOME_TAB_KEY = "tianzi.kb-mobile-home-tab.v1";
const KB_RECENT_MODE_KEY = "tianzi.kb-recent-mode.v1";
const KB_MOBILE_HOME_MQ = window.matchMedia("(max-width: 700px)");
const KB_ATOM_DEFAULT_THEME_KEY = "tianzi.kb-atom-theme.v1";
const KB_UNFILED_ID = "__unfiled__";
const KB_MIN_PANE_WIDTH = 300;
const KB_MIN_PANE_HEIGHT = 180;
const KB_SPLIT_RESIZER_SIZE = 6;

const KB_SLASH_COMMANDS = [
  { type: "atomContainer", icon: "▤", label: "容器 (Container)", keywords: "container rongqi 容器 骨架 网格 金字塔", atom: true },
  { type: "atomCard", icon: "▢", label: "元卡片 (Atomic Card)", keywords: "atom card kapian 元卡片 概念 卡片", atom: true },
  { type: "atomFlow", icon: "↓", label: "连接开关 (Flow Connector)", keywords: "flow connector lianjie 连接开关 箭头 流程 闭环", atom: true },
  { type: "table", icon: "▦", label: "数据表格 (Table Block)", keywords: "table biaoge 数据表格 表格 对照", atom: true },
  { type: "atomBar", icon: "▬", label: "比例条 (Proportion Bar)", keywords: "proportion bar bili 比例条 占比 容量", atom: true },
  { type: "paragraph", icon: "T", label: "正文段落", keywords: "text paragraph zhengwen wenben p", compact: true },
  { type: "h1", icon: "H1", label: "一级标题", keywords: "h1 heading1 biaoti1 一级标题", compact: true },
  { type: "h2", icon: "H2", label: "二级标题", keywords: "h2 heading2 biaoti2 二级标题", compact: true },
  { type: "h3", icon: "H3", label: "三级标题", keywords: "h3 heading3 biaoti3 三级标题", compact: true },
  { type: "h4", icon: "H4", label: "四级标题", keywords: "h4 heading4 biaoti4 四级标题", compact: true },
  { type: "h5", icon: "H5", label: "五级标题", keywords: "h5 heading5 biaoti5 五级标题", compact: true },
  { type: "h6", icon: "H6", label: "六级标题", keywords: "h6 heading6 biaoti6 六级标题", compact: true },
  { type: "ul", icon: "•", label: "无序列表", keywords: "ul bullet list liebiao wuxu", compact: true },
  { type: "ol", icon: "1.", label: "有序列表", keywords: "ol number ordered liebiao youxu", compact: true },
  { type: "todo", icon: "☑", label: "待办清单", keywords: "todo checkbox task daiban qingdan", compact: true },
  { type: "code", icon: "</>", label: "代码块", keywords: "code daima snippet", compact: true },
  { type: "card:info", icon: "📋", label: "信息卡", keywords: "card info callout note article xinxika 信息卡 提示 便签 图文", compact: true },
  { type: "quote", icon: "❝", label: "引用块", keywords: "quote yinyong", compact: true },
  { type: "toggle", icon: "▸", label: "折叠列表", keywords: "toggle collapse zhedie shouqi" },
  { type: "image", icon: "🖼", label: "图片", keywords: "image img tupian" },
  { type: "divider", icon: "―", label: "分割线", keywords: "divider hr line fengexian" },
  { type: "card:cover", icon: "🖼", label: "封面卡 (CoverCard)", keywords: "card cover fengmian kapian" },
  { type: "card:nav", icon: "🧭", label: "导航卡 (NavGrid)", keywords: "card nav grid daohang kapian" },
  { type: "card:audio", icon: "🎵", label: "音频卡 (AudioCard)", keywords: "card audio yinpin kapian" },
  { type: "card:account", icon: "🔐", label: "账号卡 (AccountCard)", keywords: "card account password 2fa totp zhanghao mima jianjie yanzhengma kapian 账号 密码 简介 验证码" }
];

let kbTotpTickerId = 0;
let kbTotpLastSec = -1;

function readCardTotpRawFromDom(displayEl) {
  const cardUnit = displayEl?.closest?.(".kb-card-unit");
  const secretEl = cardUnit?.querySelector?.('[data-kb-card-editable][data-field="totpSecret"]');
  return (secretEl?.textContent || "").replace(/\u200B/g, "").replace(/\r?\n/g, "").trim();
}

function updateTotpDisplayElement(displayEl, rawOverride = null, nowMs = Date.now()) {
  if (!displayEl) return;
  const raw = rawOverride !== null ? String(rawOverride) : readCardTotpRawFromDom(displayEl);
  const syncRes = generateTotpSync(raw, nowMs);
  if (syncRes.status !== "async") {
    const nextHtml = renderTotpDisplayHtml(syncRes);
    if (displayEl.innerHTML !== nextHtml) displayEl.innerHTML = nextHtml;
    return;
  }
  const seq = (Number(displayEl._totpSeq) || 0) + 1;
  displayEl._totpSeq = seq;
  if (!displayEl.querySelector("[data-kb-totp-code]")) {
    displayEl.innerHTML = renderTotpDisplayHtml(syncRes);
  }
  void generateTotp(raw, nowMs).then((asyncRes) => {
    if (!displayEl.isConnected || displayEl._totpSeq !== seq) return;
    const nextHtml = renderTotpDisplayHtml(asyncRes);
    if (displayEl.innerHTML !== nextHtml) displayEl.innerHTML = nextHtml;
  });
}

function refreshAllVisibleTotpDisplays({ force = false } = {}) {
  const displays = document.querySelectorAll("[data-kb-totp-display]");
  if (!displays.length) {
    if (kbTotpTickerId) {
      window.clearInterval(kbTotpTickerId);
      kbTotpTickerId = 0;
    }
    return;
  }
  if (document.hidden && !force) return;
  const nowMs = Date.now();
  const sec = Math.floor(nowMs / 1000);
  if (!force && sec === kbTotpLastSec) return;
  kbTotpLastSec = sec;
  displays.forEach((el) => updateTotpDisplayElement(el, null, nowMs));
}

function ensureTotpTicker() {
  const displays = document.querySelectorAll("[data-kb-totp-display]");
  if (!displays.length) {
    if (kbTotpTickerId) {
      window.clearInterval(kbTotpTickerId);
      kbTotpTickerId = 0;
    }
    return;
  }
  refreshAllVisibleTotpDisplays({ force: true });
  if (!kbTotpTickerId) {
    kbTotpTickerId = window.setInterval(() => refreshAllVisibleTotpDisplays(), 500);
  }
}

const kbState = {
  activeKbId: null,
  activePageId: "",
  showHome: false,
  homeSearchQuery: "",
  selectedTag: "",
  sortMode: ["updated", "name", "custom"].includes(localStorage.getItem(KB_SORT_MODE_KEY)) ? localStorage.getItem(KB_SORT_MODE_KEY) : "updated",
  viewMode: localStorage.getItem(KB_VIEW_MODE_KEY) === "list" ? "list" : "grid",
  mobileViewMode: localStorage.getItem(KB_MOBILE_VIEW_MODE_KEY) === "grid" ? "grid" : "list",
  mobileHomeTab: localStorage.getItem(KB_MOBILE_HOME_TAB_KEY) === "recent" ? "recent" : "kbs",
  recentMode: localStorage.getItem(KB_RECENT_MODE_KEY) === "kb" ? "kb" : "time",
  recentKbCollapsed: new Set(),
  recentKbExpanded: new Set(),
  homeMainScrollTop: 0,
  homeAsideScrollTop: 0,
  creatingGroupInline: false,
  renamingGroupId: "",
  mobileTab: "editor", // "tree" | "editor"
  readMode: false,
  collapsedNodes: new Set(),
  favoritesOpen: true,
  backlinksOpen: false,
  linkedNotesOpen: true,
  tagsOpen: false,
  sidebarCollapsed: localStorage.getItem(KB_SIDEBAR_COLLAPSED_KEY) === "true",
  homeSidebarManualOverride: null, // null | boolean (auto-collapse on KB home without clobbering doc preference)
  kbHomeQuery: "",
  kbHomeTag: "",
  kbHomeInlineAddParentId: null, // null | string
  sidebarWidth: Math.min(420, Math.max(200, Number(localStorage.getItem(KB_SIDEBAR_WIDTH_KEY) || 250))),
  slash: null, // { blockId, paneId, query, activeIndex }
  linkPicker: null, // { blockId, paneId, query, activeIndex }
  cmdGlobalMode: true,
  cmdQuery: "",
  cmdIndex: 0,
  pendingHighlightQuery: "",
  pendingTargetPaneId: "",
  layout: null, // recursive split tree
  activePaneId: "pane-1",
  linkedScrollPanes: new Set(),
  pinnedOutlinePanes: new Set(),
  paneScrollTops: new Map(), // paneId -> { pageId, scrollTop }
  undoStacks: new Map(), // pageId -> { past: [], future: [] }
  selectedPages: new Set(),
  lastSelectedPageId: "",
  selectedCardId: "",
  selectedAtomId: "",
  atomDefaultTheme: normalizeAtomTheme(localStorage.getItem(KB_ATOM_DEFAULT_THEME_KEY) || "theme-green"),
  atomToolbarOpen: false,
  atomToolbarPaneId: "",
  internalClipboard: null, // { html, text, ts } Edge/浏览器剪贴板兜底
  trashTab: "docs", // "docs" | "kbs"
  trashSearch: "",
  trashScopeKbId: "",
  trashExpandedKbs: new Set(),
  trashModalBound: false
};

function isKbMobileViewport() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(max-width: 700px)")?.matches);
}

function makePaneNode(tabs = [], activeTabId = "") {
  const cleanTabs = [...new Set(tabs.filter(Boolean))];
  const active = cleanTabs.includes(activeTabId) ? activeTabId : (cleanTabs[0] || "");
  return { type: "pane", id: `pane-${crypto.randomUUID().slice(0, 8)}`, tabs: cleanTabs, activeTabId: active };
}

function loadSplitLayout() {
  if (kbState.layout) return kbState.layout;
  try {
    const raw = JSON.parse(localStorage.getItem(KB_SPLIT_LAYOUT_KEY) || "null");
    if (raw?.layout && (raw.layout.type === "pane" || raw.layout.type === "split")) {
      kbState.layout = raw.layout;
      kbState.activePaneId = raw.activePaneId || collectPanes(raw.layout)[0]?.id || "pane-1";
      return kbState.layout;
    }
  } catch { /* ignore */ }
  kbState.layout = { type: "pane", id: "pane-1", tabs: [], activeTabId: "" };
  kbState.activePaneId = "pane-1";
  return kbState.layout;
}

function saveSplitLayout() {
  try {
    localStorage.setItem(KB_SPLIT_LAYOUT_KEY, JSON.stringify({ layout: kbState.layout, activePaneId: kbState.activePaneId }));
  } catch { /* ignore */ }
}

function collectPanes(node = kbState.layout) {
  if (!node) return [];
  if (node.type === "pane") return [node];
  return (node.children || []).flatMap((c) => collectPanes(c));
}

function findPane(paneId, node = kbState.layout) {
  if (!node) return null;
  if (node.type === "pane") return node.id === paneId ? node : null;
  for (const child of (node.children || [])) {
    const found = findPane(paneId, child);
    if (found) return found;
  }
  return null;
}

function findSplit(splitId, node = kbState.layout) {
  if (!node || node.type === "pane") return null;
  if (node.id === splitId) return node;
  for (const child of (node.children || [])) {
    const found = findSplit(splitId, child);
    if (found) return found;
  }
  return null;
}

function getSplitSubtreeMinWidth(node) {
  if (!node) return KB_MIN_PANE_WIDTH;
  if (node.type === "pane") return KB_MIN_PANE_WIDTH;
  if (node.type === "split" && Array.isArray(node.children) && node.children.length === 2) {
    const w0 = getSplitSubtreeMinWidth(node.children[0]);
    const w1 = getSplitSubtreeMinWidth(node.children[1]);
    return node.direction === "vertical"
      ? Math.max(w0, w1)
      : w0 + KB_SPLIT_RESIZER_SIZE + w1;
  }
  return KB_MIN_PANE_WIDTH;
}

function getSplitSubtreeMinHeight(node) {
  if (!node) return KB_MIN_PANE_HEIGHT;
  if (node.type === "pane") return KB_MIN_PANE_HEIGHT;
  if (node.type === "split" && Array.isArray(node.children) && node.children.length === 2) {
    const h0 = getSplitSubtreeMinHeight(node.children[0]);
    const h1 = getSplitSubtreeMinHeight(node.children[1]);
    return node.direction === "vertical"
      ? h0 + KB_SPLIT_RESIZER_SIZE + h1
      : Math.max(h0, h1);
  }
  return KB_MIN_PANE_HEIGHT;
}

function clampSplitRatioForNode(splitNode, rawRatio, containerSize) {
  if (!splitNode || splitNode.type !== "split" || !Array.isArray(splitNode.children) || splitNode.children.length !== 2) {
    return Math.min(0.92, Math.max(0.08, Number(rawRatio) || 0.5));
  }
  const dir = splitNode.direction === "vertical" ? "vertical" : "horizontal";
  const availSize = Number(containerSize || 0) - KB_SPLIT_RESIZER_SIZE;
  if (availSize <= 0) {
    return Math.min(0.92, Math.max(0.08, Number(rawRatio) || 0.5));
  }
  const min0 = dir === "vertical"
    ? getSplitSubtreeMinHeight(splitNode.children[0])
    : getSplitSubtreeMinWidth(splitNode.children[0]);
  const min1 = dir === "vertical"
    ? getSplitSubtreeMinHeight(splitNode.children[1])
    : getSplitSubtreeMinWidth(splitNode.children[1]);
  if (min0 + min1 > availSize) {
    return Math.min(0.92, Math.max(0.08, Number(splitNode.ratio) || (min0 / Math.max(1, min0 + min1))));
  }
  const minRatio = min0 / availSize;
  const maxRatio = 1 - min1 / availSize;
  const target = Number.isFinite(rawRatio) ? rawRatio : 0.5;
  return Math.min(maxRatio, Math.max(minRatio, target));
}

function canSplitPaneHorizontally(paneId, { showToast = true } = {}) {
  if (isKbMobileViewport()) return true;
  const paneEl = paneId ? document.querySelector(`[data-kb-pane="${CSS.escape(paneId)}"]`) : getActivePaneEl();
  const availWidth = paneEl
    ? paneEl.getBoundingClientRect().width
    : (document.querySelector("#kb-workspace .kb-main")?.getBoundingClientRect().width || 0);
  if (availWidth > 0 && availWidth < KB_MIN_PANE_WIDTH * 2 + KB_SPLIT_RESIZER_SIZE) {
    if (showToast) kbCtx?.showToast?.("当前分屏宽度不足，无法继续左右拆分（可改用上下分屏）");
    return false;
  }
  return true;
}

function canRootSplitHorizontally(fromPaneId = "", { showToast = true } = {}) {
  if (isKbMobileViewport()) return true;
  const kbMain = document.querySelector("#kb-workspace .kb-main");
  const mainRect = kbMain?.getBoundingClientRect();
  const totalWidth = mainRect?.width || 0;
  if (!totalWidth) return true;
  const fromPane = fromPaneId ? findPane(fromPaneId) : null;
  let remainingTree = kbState.layout;
  if (fromPane && fromPane.tabs.length <= 1 && kbState.layout?.type !== "pane") {
    remainingTree = removePaneFromTree(JSON.parse(JSON.stringify(kbState.layout)), fromPane.id);
  }
  const minRequired = KB_MIN_PANE_WIDTH + KB_SPLIT_RESIZER_SIZE + getSplitSubtreeMinWidth(remainingTree);
  if (totalWidth < minRequired) {
    if (showToast) kbCtx?.showToast?.("当前分屏宽度不足，无法继续左右拆分（可改用上下分屏）");
    return false;
  }
  return true;
}

function sanitizeSplitNode(node, isRoot = true) {
  if (!node) return null;
  if (node.type === "pane") {
    const validTabs = [...new Set((node.tabs || []).filter((id) => {
      const p = findPage(id);
      return p && !p.data?.trashedAt;
    }))];
    node.tabs = validTabs;
    if (!validTabs.includes(node.activeTabId)) node.activeTabId = validTabs[0] || "";
    if (!isRoot && !validTabs.length) return null;
    return node;
  }
  if (node.type === "split" && Array.isArray(node.children) && node.children.length === 2) {
    const left = sanitizeSplitNode(node.children[0], false);
    const right = sanitizeSplitNode(node.children[1], false);
    if (!left && !right) return isRoot ? { type: "pane", id: "pane-1", tabs: [], activeTabId: "" } : null;
    if (!left) return right;
    if (!right) return left;
    node.children = [left, right];
    node.ratio = Math.min(0.92, Math.max(0.08, Number(node.ratio) || 0.5));
    return node;
  }
  return isRoot ? { type: "pane", id: "pane-1", tabs: [], activeTabId: "" } : null;
}

function ensureSplitLayout(fallbackPageId = "") {
  loadSplitLayout();
  kbState.layout = sanitizeSplitNode(kbState.layout, true) || { type: "pane", id: "pane-1", tabs: [], activeTabId: "" };
  const panes = collectPanes(kbState.layout);
  if (!findPane(kbState.activePaneId)) {
    kbState.activePaneId = panes[0]?.id || "pane-1";
  }
  const activePane = findPane(kbState.activePaneId) || panes[0];
  if (panes.length === 1 && activePane && !activePane.tabs.length && fallbackPageId && !kbState.showHome) {
    activePane.tabs = [fallbackPageId];
    activePane.activeTabId = fallbackPageId;
  }
  return kbState.layout;
}

function replaceNodeInTree(root, targetId, replacement) {
  if (!root) return replacement;
  if (root.id === targetId) return replacement;
  if (root.type === "split" && Array.isArray(root.children)) {
    root.children = root.children.map((c) => replaceNodeInTree(c, targetId, replacement));
  }
  return root;
}

function removePaneFromTree(root, paneId) {
  if (!root || root.type === "pane") return root;
  const [c0, c1] = root.children || [];
  if (c0?.type === "pane" && c0.id === paneId) return c1;
  if (c1?.type === "pane" && c1.id === paneId) return c0;
  root.children = [removePaneFromTree(c0, paneId), removePaneFromTree(c1, paneId)];
  return root;
}

function splitPane(paneId, direction = "horizontal", { initialPageId = "", insertBefore = false } = {}) {
  ensureSplitLayout();
  const target = findPane(paneId);
  if (!target) return null;
  if (direction === "horizontal" && !canSplitPaneHorizontally(target.id, { showToast: true })) {
    return null;
  }
  const seedId = initialPageId || target.activeTabId || "";
  const newPane = makePaneNode(seedId ? [seedId] : [], seedId);
  const splitNode = {
    type: "split",
    id: `split-${crypto.randomUUID().slice(0, 8)}`,
    direction,
    ratio: 0.5,
    children: insertBefore ? [newPane, target] : [target, newPane]
  };
  kbState.layout = replaceNodeInTree(kbState.layout, target.id, splitNode);
  kbState.activePaneId = newPane.id;
  if (newPane.activeTabId) {
    kbState.activePageId = newPane.activeTabId;
    kbState.showHome = false;
    recordRecentPage(newPane.activeTabId);
  }
  saveSplitLayout();
  kbCtx.render();
  return newPane;
}

function closeTabInPane(paneId, pageId) {
  ensureSplitLayout();
  const pane = findPane(paneId);
  if (!pane) return;
  const idx = pane.tabs.indexOf(pageId);
  if (idx < 0) return;
  pane.tabs.splice(idx, 1);
  if (pane.tabs.length > 0) {
    if (pane.activeTabId === pageId) {
      pane.activeTabId = pane.tabs[Math.max(0, idx - 1)];
    }
    if (kbState.activePaneId === pane.id) {
      kbState.activePageId = pane.activeTabId;
      kbState.showHome = !pane.activeTabId;
    }
  } else if (kbState.layout.type === "pane") {
    pane.activeTabId = "";
    kbState.activePageId = "";
    kbState.showHome = true;
  } else {
    kbState.linkedScrollPanes.delete(pane.id);
    kbState.pinnedOutlinePanes.delete(pane.id);
    kbState.layout = removePaneFromTree(kbState.layout, pane.id);
    const nextPane = collectPanes(kbState.layout)[0];
    if (nextPane) {
      kbState.activePaneId = nextPane.id;
      kbState.activePageId = nextPane.activeTabId || "";
      kbState.showHome = !kbState.activePageId;
    }
  }
  saveSplitLayout();
  kbCtx.render();
}

function moveTabBetweenPanes(fromPaneId, pageId, toPaneId, { splitDir = "", insertBefore = false } = {}) {
  ensureSplitLayout();
  const fromPane = findPane(fromPaneId);
  const toPane = findPane(toPaneId);
  if (!fromPane || !toPane || !pageId) return;
  if (fromPane.id === toPane.id && !splitDir) return;
  if (fromPane.id === toPane.id && splitDir && fromPane.tabs.length <= 1) return;

  if (splitDir === "horizontal" && !isKbMobileViewport()) {
    const kbMain = document.querySelector("#kb-workspace .kb-main");
    const mainRect = kbMain?.getBoundingClientRect();
    let targetWidth = 0;
    if (mainRect && fromPane.tabs.length <= 1 && fromPane.id !== toPane.id && kbState.layout.type !== "pane") {
      const postTree = removePaneFromTree(JSON.parse(JSON.stringify(kbState.layout)), fromPane.id);
      const postRects = computeLayoutRects(postTree, { left: 0, top: 0, width: mainRect.width, height: mainRect.height });
      targetWidth = postRects.get(toPane.id)?.width || 0;
    } else {
      const toPaneEl = document.querySelector(`[data-kb-pane="${CSS.escape(toPane.id)}"]`);
      targetWidth = toPaneEl?.getBoundingClientRect().width || mainRect?.width || 0;
    }
    if (targetWidth > 0 && targetWidth < KB_MIN_PANE_WIDTH * 2 + KB_SPLIT_RESIZER_SIZE) {
      kbCtx?.showToast?.("当前分屏宽度不足，无法继续左右拆分（可改用上下分屏）");
      return;
    }
  }

  if (splitDir) {
    const newPane = makePaneNode([pageId], pageId);
    const splitNode = {
      type: "split",
      id: `split-${crypto.randomUUID().slice(0, 8)}`,
      direction: splitDir,
      ratio: 0.5,
      children: insertBefore ? [newPane, toPane] : [toPane, newPane]
    };
    kbState.layout = replaceNodeInTree(kbState.layout, toPane.id, splitNode);
    kbState.activePaneId = newPane.id;
  } else {
    if (!toPane.tabs.includes(pageId)) toPane.tabs.push(pageId);
    toPane.activeTabId = pageId;
    kbState.activePaneId = toPane.id;
  }

  const idx = fromPane.tabs.indexOf(pageId);
  if (idx >= 0) {
    fromPane.tabs.splice(idx, 1);
    if (fromPane.tabs.length > 0) {
      if (fromPane.activeTabId === pageId) fromPane.activeTabId = fromPane.tabs[Math.max(0, idx - 1)];
    } else if (kbState.layout.type !== "pane") {
      kbState.linkedScrollPanes.delete(fromPane.id);
      kbState.layout = removePaneFromTree(kbState.layout, fromPane.id);
    }
  }
  kbState.activePageId = pageId;
  kbState.showHome = false;
  saveSplitLayout();
  kbCtx.render();
}

function moveTabToRootSplit(fromPaneId, pageId, splitDir, insertBefore = false) {
  ensureSplitLayout();
  const fromPane = findPane(fromPaneId);
  if (!fromPane || !pageId) return;
  if (kbState.layout.type === "pane" && fromPane.tabs.length <= 1) return;
  if (splitDir === "horizontal" && !canRootSplitHorizontally(fromPaneId, { showToast: true })) return;

  const kbMainWidth = document.querySelector("#kb-workspace .kb-main")?.getBoundingClientRect().width || 0;
  const newPane = makePaneNode([pageId], pageId);
  const idx = fromPane.tabs.indexOf(pageId);
  if (idx >= 0) {
    fromPane.tabs.splice(idx, 1);
    if (fromPane.tabs.length > 0) {
      if (fromPane.activeTabId === pageId) fromPane.activeTabId = fromPane.tabs[Math.max(0, idx - 1)];
    } else if (kbState.layout.type !== "pane") {
      kbState.linkedScrollPanes.delete(fromPane.id);
      kbState.layout = removePaneFromTree(kbState.layout, fromPane.id);
    }
  }
  const splitNode = {
    type: "split",
    id: `split-${crypto.randomUUID().slice(0, 8)}`,
    direction: splitDir,
    ratio: 0.5,
    children: insertBefore ? [newPane, kbState.layout] : [kbState.layout, newPane]
  };
  if (splitDir === "horizontal" && kbMainWidth > 0) {
    splitNode.ratio = clampSplitRatioForNode(splitNode, 0.5, kbMainWidth);
  }
  kbState.layout = splitNode;
  kbState.activePaneId = newPane.id;
  kbState.activePageId = pageId;
  kbState.showHome = false;
  saveSplitLayout();
  kbCtx.render();
}

function computeLayoutRects(node, rect, outMap = new Map()) {
  if (!node) return outMap;
  if (node.type === "pane") {
    outMap.set(node.id, rect);
    return outMap;
  }
  if (node.type === "split" && Array.isArray(node.children) && node.children.length === 2) {
    const ratio = Math.min(0.92, Math.max(0.08, Number(node.ratio) || 0.5));
    const gap = KB_SPLIT_RESIZER_SIZE;
    if (node.direction === "vertical") {
      const h1 = Math.max(0, (rect.height - gap) * ratio);
      const h2 = Math.max(0, rect.height - gap - h1);
      computeLayoutRects(node.children[0], { left: rect.left, top: rect.top, width: rect.width, height: h1 }, outMap);
      computeLayoutRects(node.children[1], { left: rect.left, top: rect.top + h1 + gap, width: rect.width, height: h2 }, outMap);
    } else {
      const w1 = Math.max(0, (rect.width - gap) * ratio);
      const w2 = Math.max(0, rect.width - gap - w1);
      computeLayoutRects(node.children[0], { left: rect.left, top: rect.top, width: w1, height: rect.height }, outMap);
      computeLayoutRects(node.children[1], { left: rect.left + w1 + gap, top: rect.top, width: w2, height: rect.height }, outMap);
    }
  }
  return outMap;
}

function expandAncestorsForPage(pageId) {
  let cur = findPage(pageId);
  const seen = new Set();
  while (cur?.data?.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    kbState.collapsedNodes.delete(cur.data.parentId);
    cur = findPage(cur.data.parentId);
  }
}

function openPageInPane(pageId, { paneId = kbState.activePaneId, newTab = false, splitRight = false, enterEditMode = false } = {}) {
  const targetPageObj = findPage(pageId);
  if (!targetPageObj) return;
  const prevPageObj = kbState.activePageId ? findPage(kbState.activePageId) : null;
  const prevWasHome = Boolean(prevPageObj && isKnowledgeBaseEntry(prevPageObj));
  const nextIsHome = isKnowledgeBaseEntry(targetPageObj);
  if (prevWasHome !== nextIsHome) {
    kbState.homeSidebarManualOverride = null;
  }
  expandAncestorsForPage(pageId);
  ensureSplitLayout();
  if (nextIsHome) kbState.readMode = false;
  else if (enterEditMode) kbState.readMode = false;
  else if (isKbMobileViewport()) kbState.readMode = true;
  if (splitRight) {
    const panes = collectPanes(kbState.layout);
    const current = findPane(paneId) || panes[0];
    const otherPane = panes.find((p) => p.id !== current?.id);
    if (panes.length === 1 && current) {
      splitPane(current.id, "horizontal", { initialPageId: pageId });
      return;
    }
    if (otherPane) {
      if (!otherPane.tabs.includes(pageId)) otherPane.tabs.push(pageId);
      otherPane.activeTabId = pageId;
      kbState.activePaneId = otherPane.id;
      kbState.activePageId = pageId;
      kbState.showHome = false;
      kbState.mobileTab = "editor";
      recordRecentPage(pageId);
      saveSplitLayout();
      kbCtx.render();
      return;
    }
  }
  const pane = findPane(paneId) || collectPanes(kbState.layout)[0];
  if (pane) {
    if (pane.tabs.includes(pageId)) {
      pane.activeTabId = pageId;
    } else if (newTab || !pane.activeTabId) {
      pane.tabs.push(pageId);
      pane.activeTabId = pageId;
    } else {
      const curIdx = pane.tabs.indexOf(pane.activeTabId);
      if (curIdx >= 0) pane.tabs[curIdx] = pageId;
      else pane.tabs.push(pageId);
      pane.activeTabId = pageId;
    }
    kbState.activePaneId = pane.id;
  }
  kbState.activePageId = pageId;
  kbState.showHome = false;
  kbState.mobileTab = "editor";
  recordRecentPage(pageId);
  saveSplitLayout();
  kbCtx.render();
  const flashQuery = kbState.pendingHighlightQuery;
  kbState.pendingHighlightQuery = "";
  requestAnimationFrame(() => {
    document.querySelector(`#kb-tree [data-kb-node="${CSS.escape(pageId)}"]`)?.scrollIntoView({ block: "nearest" });
    if (flashQuery) {
      const targetPane = document.querySelector(`[data-kb-pane="${CSS.escape(pane?.id || kbState.activePaneId)}"]`) || document;
      const needle = flashQuery.toLowerCase();
      const pageObj = findPage(pageId);
      const blocks = pageObj ? ensureKnowledgeBlocks(pageObj) : [];
      const hitBlock = blocks.find((b) => blocksToPlainText([b]).toLowerCase().includes(needle));
      if (hitBlock) {
        let blockEl = targetPane.querySelector(`[data-kb-block="${CSS.escape(hitBlock.id)}"]`);
        const revealDetail = hitBlock.type === "toggle" && hitBlock.open === false
          && String(hitBlock.detail || "").toLowerCase().includes(needle);
        if (!blockEl || revealDetail) {
          if (revealDetail) hitBlock.open = true;
          // 若命中块被折叠标题收起，自动展开其父标题后再定位
          if (!blockEl) blocks.forEach((b) => { if (HEADING_LEVEL[b.type] && b.collapsed) b.collapsed = false; });
          rerenderBlocksOnly(pageObj);
          blockEl = targetPane.querySelector(`[data-kb-block="${CSS.escape(hitBlock.id)}"]`);
        }
        if (blockEl) {
          blockEl.scrollIntoView({ behavior: "smooth", block: "center" });
          blockEl.classList.remove("kb-search-flash");
          void blockEl.offsetWidth;
          blockEl.classList.add("kb-search-flash");
          window.setTimeout(() => blockEl.classList.remove("kb-search-flash"), 1550);
        }
      }
    }
  });
}

function syncAtomToolbarActivePaneUi() {
  document.querySelectorAll("[data-kb-atom-rail]").forEach((rail) => {
    const railPaneId = rail.dataset.kbAtomRail || "";
    const isExpanded = Boolean(kbState.atomToolbarOpen && kbState.atomToolbarPaneId === railPaneId && railPaneId === kbState.activePaneId);
    const trigger = rail.querySelector("[data-kb-atom-rail-expand]");
    const capsule = rail.querySelector("[data-kb-atom-rail-capsule]");
    const narrowMenu = rail.querySelector("[data-kb-atom-narrow-menu]");
    if (trigger) trigger.hidden = isExpanded;
    if (capsule) capsule.hidden = !isExpanded;
    if (narrowMenu && railPaneId !== kbState.activePaneId) {
      OverlayStore.closePopoverIf(`kb-atom-narrow:${railPaneId}`);
    }
  });
}

function setActivePane(paneId) {
  const pane = findPane(paneId);
  if (!pane) return;
  const paneChanged = kbState.activePaneId !== pane.id;
  kbState.activePaneId = pane.id;
  if (paneChanged && kbState.atomToolbarPaneId && kbState.atomToolbarPaneId !== pane.id) {
    kbState.atomToolbarOpen = false;
    kbState.atomToolbarPaneId = "";
  }
  if (pane.activeTabId) {
    kbState.activePageId = pane.activeTabId;
    kbState.showHome = false;
  }
  const nextRootKb = kbState.activePageId ? (getRootKbId(kbState.activePageId) || KB_UNFILED_ID) : null;
  const kbChanged = Boolean(kbState.activeKbId && nextRootKb && nextRootKb !== kbState.activeKbId);
  if (kbChanged) {
    kbState.activeKbId = nextRootKb;
    kbState.selectedPages.clear();
  }
  window.__tianziKbActivePageId = kbState.showHome ? "" : (kbState.activePageId || "");
  document.querySelectorAll(".kb-pane").forEach((el) => {
    el.classList.toggle("is-active-pane", el.dataset.kbPane === pane.id && Boolean(el.dataset.kbPageId));
  });
  syncAtomToolbarActivePaneUi();
  if (kbChanged) {
    // 仅轻量化刷新左侧同级目录栏，绝不销毁/重建右侧分屏及顶栏按钮 DOM
    rerenderKbSidebarOnly();
  } else {
    const sidebar = document.querySelector("#kb-sidebar");
    if (sidebar) {
      sidebar.querySelectorAll("[data-kb-node]").forEach((row) => {
        row.classList.toggle("active", !kbState.showHome && row.dataset.kbNode === kbState.activePageId);
      });
      sidebar.querySelectorAll(".kb-fav-item, .kb-side-btn[data-kb-open]").forEach((btn) => {
        btn.classList.toggle("active", !kbState.showHome && btn.dataset.kbOpen === kbState.activePageId);
      });
    }
  }
  saveSplitLayout();
}

let kbCtx = null;

const KB_MEDIA_UPLOAD_RESTRICTED_MSG = "内测阶段暂不支持上传本地图片或音频，请使用外链图片、渐变封面或矢量图标";

function isLocalMediaUploadAllowed() {
  return kbCtx?.canUploadLocalMedia ? Boolean(kbCtx.canUploadLocalMedia()) : true;
}

export function setKnowledgeContext(ctx) {
  kbCtx = ctx;
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// 旧版 text 存放详情。即使与标题相同也原样保留，避免猜测性删除。
function normalizeToggle(block) {
  if (block?.type !== "toggle" || typeof block.detail === "string") return false;
  block.detail = String(block.text ?? "");
  block.text = stripHtmlText(block.html || "");
  return true;
}

function createBlock(type = "paragraph", extra = {}) {
  const defaultTheme = normalizeAtomTheme(extra.theme || kbState.atomDefaultTheme || "theme-green");
  if (type === "atomContainer") return createAtomContainerData({ ...extra, theme: defaultTheme });
  if (type === "atomCard") return createAtomCardData({ ...extra, theme: defaultTheme });
  if (type === "atomFlow") return createAtomFlowData({ ...extra, theme: defaultTheme });
  if (type === "atomBar") return createAtomBarData({ ...extra, theme: defaultTheme });
  return {
    id: crypto.randomUUID(),
    type,
    html: "",
    text: "",
    ...(type === "toggle" ? { detail: "" } : {}),
    checked: false,
    open: true,
    emoji: "💡",
    lang: "text",
    rows: [["维度", "方案 A", "方案 B"], ["要点", "", ""]],
    url: "",
    indent: 0,
    ...extra
  };
}

function refreshClonedCardIds(card) {
  if (!card || typeof card !== "object") return;
  card.id = crypto.randomUUID();
  if (card.webLink && typeof card.webLink === "object") {
    card.webLink.id = crypto.randomUUID();
  }
  if (Array.isArray(card.navItems)) {
    card.navItems.forEach((item) => {
      if (item && typeof item === "object") item.id = crypto.randomUUID();
    });
  }
}

/**
 * 幂等检测并无损修复块数组中的重复/缺失 ID（含 cardRow.columns、webLink 与 navItems），
 * 仅补新 UUID，绝不改动任何标题、账号、简介或历史字段内容。
 */
function dedupeKnowledgeBlocksIds(blocks) {
  if (!Array.isArray(blocks) || !blocks.length) return false;
  let changed = false;
  const seenBlockIds = new Set();
  const seenCardIds = new Set();
  const seenLinkIds = new Set();
  const seenNavItemIds = new Set();
  const seenCardObjects = new WeakSet();

  const ensureUniqueCard = (card, isTopLevelCard = false) => {
    if (!card || typeof card !== "object") return;
    if (!card.id || seenCardIds.has(card.id) || (!isTopLevelCard && seenBlockIds.has(card.id))) {
      card.id = crypto.randomUUID();
      changed = true;
    }
    seenCardIds.add(card.id);
    if (isTopLevelCard) seenBlockIds.add(card.id);
    seenCardObjects.add(card);
    if (card.webLink && typeof card.webLink === "object") {
      if (!card.webLink.id || seenLinkIds.has(card.webLink.id)) {
        card.webLink.id = crypto.randomUUID();
        changed = true;
      }
      seenLinkIds.add(card.webLink.id);
    }
    if (Array.isArray(card.navItems)) {
      for (const item of card.navItems) {
        if (!item || typeof item !== "object") continue;
        if (!item.id || seenNavItemIds.has(item.id)) {
          item.id = crypto.randomUUID();
          changed = true;
        }
        seenNavItemIds.add(item.id);
      }
    }
  };

  for (let i = 0; i < blocks.length; i += 1) {
    let block = blocks[i];
    if (!block || typeof block !== "object") continue;
    if (block.type === "card") {
      if (seenCardObjects.has(block)) {
        block = JSON.parse(JSON.stringify(block));
        blocks[i] = block;
        changed = true;
      }
      ensureUniqueCard(block, true);
      continue;
    }
    if (!block.id || seenBlockIds.has(block.id) || seenCardIds.has(block.id)) {
      block.id = crypto.randomUUID();
      changed = true;
    }
    seenBlockIds.add(block.id);
    if (block.type === "cardRow" && Array.isArray(block.columns)) {
      for (let c = 0; c < block.columns.length; c += 1) {
        let col = block.columns[c];
        if (!col || typeof col !== "object") continue;
        if (seenCardObjects.has(col)) {
          // 保留全部已有内容（含旧字段），仅断开共享对象引用
          col = JSON.parse(JSON.stringify(col));
          block.columns[c] = col;
          changed = true;
        }
        ensureUniqueCard(col, false);
      }
    }
  }
  return changed;
}

/**
 * 将历史纯文本知识库条目无损转换为块数组。
 */
export function ensureKnowledgeBlocks(entry) {
  if (Array.isArray(entry?.data?.blocks) && entry.data.blocks.length) {
    dedupeKnowledgeBlocksIds(entry.data.blocks);
    return entry.data.blocks;
  }
  const raw = String(entry?.content || "").trim();
  const blocks = !raw
    ? [createBlock("paragraph")]
    : raw.split(/\n+/).map((line) => createBlock("paragraph", { html: esc(line), text: line }));
  if (entry && typeof entry === "object") {
    if (!entry.data || typeof entry.data !== "object") entry.data = {};
    entry.data.blocks = blocks;
  }
  return blocks;
}

function stripHtmlText(html = "") {
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").replace(/\u200B/g, "").trim();
}

export function blocksToPlainText(blocks = []) {
  const cardText = (c) => [c?.title, c?.account, c?.summary, c?.webLink?.url].filter(Boolean).join(" ");
  return blocks.map((block) => {
    if (block.type === "toggle") {
      return [stripHtmlText(block.html || ""), block.detail ?? block.text].filter(Boolean).join("\n");
    }
    if (block.type === "divider") return "---";
    if (block.type === "code") return block.text || "";
    if (block.type === "table") return (block.rows || []).map((row) => row.join(" | ")).join("\n");
    if (block.type === "image") return block.text || "[图片]";
    if (block.type === "card") return cardText(block);
    if (block.type === "cardRow") return (block.columns || []).map(cardText).filter(Boolean).join("\n");
    if (isAtomBlockType(block.type)) return atomBlockToPlainText(block);
    return stripHtmlText(block.html || block.text || "");
  }).filter(Boolean).join("\n");
}

function normalizeInlineStyle(style = "") {
  const parts = [];
  style.split(";").forEach((decl) => {
    const idx = decl.indexOf(":");
    if (idx < 0) return;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if ((prop === "color" || prop === "background-color") && val && !/url\(|expression\(/i.test(val)) {
      parts.push(`${prop}:${val}`);
    }
  });
  return parts.join(";");
}

function sanitizeInlineHtml(html = "") {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  const allowed = new Set(["B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL", "CODE", "A", "SPAN", "MARK", "BR"]);
  const clean = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      if (["SCRIPT", "STYLE", "META", "LINK"].includes(child.tagName)) { child.remove(); return; }
      if (child.tagName === "SPAN" && child.getAttribute("style")) {
        const rawStyle = child.getAttribute("style") || "";
        const wrapWith = [];
        if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(rawStyle)) wrapWith.push("B");
        if (/font-style\s*:\s*italic/i.test(rawStyle)) wrapWith.push("I");
        if (/text-decoration[^;]*underline/i.test(rawStyle)) wrapWith.push("U");
        if (/text-decoration[^;]*line-through/i.test(rawStyle)) wrapWith.push("S");
        const safeStyle = normalizeInlineStyle(rawStyle);
        if (safeStyle) child.setAttribute("style", safeStyle);
        else child.removeAttribute("style");
        if (wrapWith.length && !safeStyle) {
          clean(child);
          let inner = parsed.createDocumentFragment();
          while (child.firstChild) inner.appendChild(child.firstChild);
          wrapWith.forEach((tag) => {
            const w = parsed.createElement(tag);
            w.appendChild(inner);
            inner = w;
          });
          child.replaceWith(inner);
          return;
        }
      }
      if (!allowed.has(child.tagName)) {
        clean(child);
        const frag = parsed.createDocumentFragment();
        while (child.firstChild) frag.appendChild(child.firstChild);
        child.replaceWith(frag);
        return;
      }
      const keepAttrs = new Set();
      if (child.tagName === "A") {
        if (child.classList.contains("tz-web-link") || child.hasAttribute("data-link-id") || child.hasAttribute("data-display-mode")) {
          if (sanitizeAnchorElement(parsed, child)) return;
        }
        const href = child.getAttribute("href") || "";
        if (/^(https?:|mailto:|#)/i.test(href)) keepAttrs.add("href");
        if (child.hasAttribute("data-kb-link")) keepAttrs.add("data-kb-link");
        if (keepAttrs.has("href")) { child.setAttribute("target", "_blank"); child.setAttribute("rel", "noopener noreferrer"); keepAttrs.add("target"); keepAttrs.add("rel"); }
        if (child.hasAttribute("data-kb-link")) { child.className = "kb-inline-link"; keepAttrs.add("class"); }
      }
      if (child.tagName === "SPAN" && child.getAttribute("style")) {
        const safeStyle = normalizeInlineStyle(child.getAttribute("style") || "");
        if (safeStyle) { child.setAttribute("style", safeStyle); keepAttrs.add("style"); }
      }
      [...child.attributes].forEach((attr) => { if (!keepAttrs.has(attr.name)) child.removeAttribute(attr.name); });
      clean(child);
      if (child.tagName !== "BR" && !child.childNodes.length && !(child.textContent || "").length) {
        child.remove();
      }
    });
  };
  clean(root);
  return root.innerHTML;
}

function toTimestampMs(value, fallback = Date.now()) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function readGroupCollapsedMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KB_GROUP_COLLAPSED_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeGroupCollapsedMap(map) {
  try { localStorage.setItem(KB_GROUP_COLLAPSED_KEY, JSON.stringify(map || {})); } catch {}
}

export function isKnowledgeGroupCollapsed(groupId) {
  return Boolean(readGroupCollapsedMap()[groupId]);
}

export function setKnowledgeGroupCollapsed(groupId, collapsed) {
  if (!groupId) return;
  const map = readGroupCollapsedMap();
  map[groupId] = Boolean(collapsed);
  writeGroupCollapsedMap(map);
}

function removeKnowledgeGroupCollapsed(groupId) {
  if (!groupId) return;
  const map = readGroupCollapsedMap();
  if (Object.prototype.hasOwnProperty.call(map, groupId)) {
    delete map[groupId];
    writeGroupCollapsedMap(map);
  }
}

function isKnowledgeGroupEntry(entry) {
  return entry?.kind === "knowledge" && entry?.data?.entityType === "kb_group";
}

function isKnowledgeBaseEntry(entry) {
  return entry?.kind === "knowledge" && entry?.data?.entityType === "kb";
}

function isKnowledgeDocEntry(entry) {
  return entry?.kind === "knowledge" && !isKnowledgeGroupEntry(entry) && !isKnowledgeBaseEntry(entry);
}

function isKnowledgeTrashed(entry) {
  return Boolean(entry?.data?.trashedAt || entry?.data?.deletedAt != null);
}

export function migrateKnowledgeEntries(list = []) {
  if (!Array.isArray(list)) return false;
  let changed = false;
  const parentIdsWithChildren = new Set();
  for (const entry of list) {
    if (entry?.kind === "knowledge" && entry?.data?.parentId) {
      parentIdsWithChildren.add(entry.data.parentId);
    }
  }

  for (const entry of list) {
    if (entry?.kind !== "knowledge") continue;
    if (!entry.data || typeof entry.data !== "object") {
      entry.data = {};
      changed = true;
    }
    const data = entry.data;

    if (Array.isArray(data.blocks)) {
      let upgraded = false;
      for (const block of data.blocks) if (normalizeToggle(block)) upgraded = true;
      const deduped = dedupeKnowledgeBlocksIds(data.blocks);
      if (upgraded) {
        entry.content = blocksToPlainText(data.blocks);
        changed = true;
      } else if (deduped) {
        changed = true;
      }
    }

    if (data.entityType === "kb_group") {
      const name = String(data.name || entry.title || "").trim() || "未命名分组";
      if (entry.title !== name.slice(0, 120)) { entry.title = name.slice(0, 120); changed = true; }
      if (data.name !== name) { data.name = name; changed = true; }
      const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 0;
      if (data.sortOrder !== sortOrder) { data.sortOrder = sortOrder; changed = true; }
      const deletedAt = data.deletedAt != null ? toTimestampMs(data.deletedAt) : null;
      if (data.deletedAt !== deletedAt) { data.deletedAt = deletedAt; changed = true; }
      continue;
    }

    const shouldBeKb = data.entityType === "kb" || (
      !data.entityType
      && !data.parentId
      && !data.fromNoteId
      && (parentIdsWithChildren.has(entry.id) || Boolean((entry.content || "").trim()) || (entry.title || "").trim() !== "无标题页面")
    );

    if (shouldBeKb) {
      const name = String(data.name || entry.title || "").trim() || "未命名知识库";
      const emoji = String(data.emoji || (typeof data.icon === "string" ? data.icon : "") || "▤").trim() || "▤";
      const description = typeof data.description === "string" ? data.description : "";
      const groupId = data.groupId ? String(data.groupId) : null;
      const isPinned = Boolean(data.isPinned ?? data.pinned ?? false);
      const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 0;
      const updatedAtMs = toTimestampMs(data.updatedAt ?? entry.updatedAt);
      const deletedAt = data.deletedAt != null
        ? toTimestampMs(data.deletedAt)
        : (data.trashedAt ? toTimestampMs(data.trashedAt) : null);

      if (data.entityType !== "kb") { data.entityType = "kb"; changed = true; }
      if (entry.title !== name.slice(0, 120)) { entry.title = name.slice(0, 120); changed = true; }
      if (data.name !== name) { data.name = name; changed = true; }
      if (data.emoji !== emoji) { data.emoji = emoji; changed = true; }
      if (data.description !== description) { data.description = description; changed = true; }
      if (data.groupId !== groupId) { data.groupId = groupId; changed = true; }
      if (data.isPinned !== isPinned) { data.isPinned = isPinned; changed = true; }
      if (data.pinned !== isPinned) { data.pinned = isPinned; changed = true; }
      if (data.sortOrder !== sortOrder) { data.sortOrder = sortOrder; changed = true; }
      if (data.updatedAt !== updatedAtMs) { data.updatedAt = updatedAtMs; changed = true; }
      if (data.deletedAt !== deletedAt) { data.deletedAt = deletedAt; changed = true; }
      if (deletedAt != null && !data.trashedAt) {
        data.trashedAt = new Date(deletedAt).toISOString();
        changed = true;
      }
      continue;
    }

    if (data.entityType !== "doc") {
      data.entityType = "doc";
      changed = true;
    }
    const docDeletedAt = data.deletedAt != null
      ? toTimestampMs(data.deletedAt)
      : (data.trashedAt ? toTimestampMs(data.trashedAt) : null);
    if (data.deletedAt !== docDeletedAt) { data.deletedAt = docDeletedAt; changed = true; }
    if (docDeletedAt != null) {
      if (!data.trashedAt) { data.trashedAt = new Date(docDeletedAt).toISOString(); changed = true; }
      if (data.deleteType !== "deleted_alone" && data.deleteType !== "deleted_with_kb") {
        data.deleteType = "deleted_alone";
        changed = true;
      }
    } else if (data.deleteType !== null) {
      data.deleteType = null;
      changed = true;
    }
  }

  return changed;
}

function knowledgePages({ includeTrashed = false, includeBases = true } = {}) {
  return kbCtx.getEntries()
    .filter((entry) => (
      entry.kind === "knowledge"
      && !isKnowledgeGroupEntry(entry)
      && (includeBases || !isKnowledgeBaseEntry(entry))
      && (includeTrashed || !isKnowledgeTrashed(entry))
    ));
}

function knowledgeDocs({ includeTrashed = false } = {}) {
  return knowledgePages({ includeTrashed, includeBases: false });
}

const KB_TRASH_RETENTION_DAYS = 30;
const KB_DAY_MS = 24 * 60 * 60 * 1000;

function getRawRootKb(pageOrId) {
  let cur = typeof pageOrId === "string" ? findPage(pageOrId) : pageOrId;
  if (!cur) return null;
  if (isKnowledgeBaseEntry(cur)) return cur;
  const startDoc = cur;
  const seen = new Set();
  while (cur && cur.data?.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    const parent = findPage(cur.data.parentId);
    if (!parent) break;
    cur = parent;
    if (isKnowledgeBaseEntry(cur)) return cur;
  }
  const fallbackKbId = startDoc?.data?.kbId || "";
  if (fallbackKbId) {
    const fallbackKb = findPage(fallbackKbId);
    if (fallbackKb && isKnowledgeBaseEntry(fallbackKb)) return fallbackKb;
  }
  return null;
}

function getRawRootKbId(pageOrId) {
  return getRawRootKb(pageOrId)?.id || "";
}

function getOriginalKbInfo(doc) {
  const kb = getRawRootKb(doc);
  if (kb) {
    return {
      kb,
      kbId: kb.id,
      kbName: kb.title || kb.data?.name || "未命名知识库",
      isDeleted: isKnowledgeTrashed(kb),
      isPurged: false
    };
  }
  const fallbackId = doc?.data?.kbId || "";
  const fallbackName = doc?.data?.kbTitle || "";
  if (fallbackId || fallbackName) {
    return {
      kb: null,
      kbId: fallbackId,
      kbName: fallbackName || "已删除知识库",
      isDeleted: true,
      isPurged: true
    };
  }
  return {
    kb: null,
    kbId: "",
    kbName: "待归档",
    isDeleted: false,
    isPurged: false
  };
}

function trashedKnowledgePages() {
  return kbCtx.getEntries()
    .filter((entry) => entry.kind === "knowledge" && !isKnowledgeGroupEntry(entry) && isKnowledgeTrashed(entry))
    .sort((a, b) => toTimestampMs(b.data?.deletedAt ?? b.data?.trashedAt, 0) - toTimestampMs(a.data?.deletedAt ?? a.data?.trashedAt, 0));
}

function trashedAloneDocs({ kbId = "" } = {}) {
  return kbCtx.getEntries()
    .filter((entry) => (
      isKnowledgeDocEntry(entry)
      && isKnowledgeTrashed(entry)
      && entry.data?.deleteType !== "deleted_with_kb"
      && (!kbId || getOriginalKbInfo(entry).kbId === kbId)
    ))
    .sort((a, b) => toTimestampMs(b.data?.deletedAt ?? b.data?.trashedAt, 0) - toTimestampMs(a.data?.deletedAt ?? a.data?.trashedAt, 0));
}

function trashedKnowledgeBases() {
  return kbCtx.getEntries()
    .filter((entry) => isKnowledgeBaseEntry(entry) && isKnowledgeTrashed(entry))
    .sort((a, b) => toTimestampMs(b.data?.deletedAt ?? b.data?.trashedAt, 0) - toTimestampMs(a.data?.deletedAt ?? a.data?.trashedAt, 0));
}

function trashedDocsWithKb(kbId) {
  if (!kbId) return [];
  const rawDocs = kbCtx.getEntries()
    .filter((entry) => (
      isKnowledgeDocEntry(entry)
      && isKnowledgeTrashed(entry)
      && entry.data?.deleteType === "deleted_with_kb"
      && getOriginalKbInfo(entry).kbId === kbId
    ));
  const idSet = new Set(rawDocs.map((d) => d.id));
  const byParent = new Map();
  for (const doc of rawDocs) {
    const pid = doc.data?.parentId || kbId;
    const key = pid === kbId || idSet.has(pid) ? pid : kbId;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(doc);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => Number(a.data?.sortOrder ?? 0) - Number(b.data?.sortOrder ?? 0) || new Date(a.createdAt) - new Date(b.createdAt));
  }
  const ordered = [];
  const visited = new Set();
  const walk = (pid) => {
    for (const child of (byParent.get(pid) || [])) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      ordered.push(child);
      walk(child.id);
    }
  };
  walk(kbId);
  for (const doc of rawDocs) {
    if (!visited.has(doc.id)) ordered.push(doc);
  }
  return ordered;
}

function getLobbyTrashCount() {
  return trashedAloneDocs().length + trashedKnowledgeBases().length;
}

function getSidebarTrashCount(kbId) {
  return kbId ? trashedAloneDocs({ kbId }).length : 0;
}

function formatTrashDate(tsMs) {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return "";
  const d = new Date(tsMs);
  const now = new Date();
  const prefix = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}年` : "";
  return `${prefix}${d.getMonth() + 1}月${d.getDate()}日`;
}

function getTrashRemainingDays(tsMs, nowMs = Date.now()) {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return KB_TRASH_RETENTION_DAYS;
  const expireMs = tsMs + KB_TRASH_RETENTION_DAYS * KB_DAY_MS;
  return Math.max(0, Math.min(KB_TRASH_RETENTION_DAYS, Math.ceil((expireMs - nowMs) / KB_DAY_MS)));
}

function findPage(id) {
  return knowledgePages({ includeTrashed: true, includeBases: true }).find((entry) => entry.id === id) || null;
}

function childrenOf(parentId = "") {
  const all = knowledgeDocs();
  const validIds = new Set(knowledgePages().map((p) => p.id));
  return all
    .filter((p) => {
      const pid = p.data?.parentId || "";
      if (!parentId) return !pid || !validIds.has(pid);
      return pid === parentId;
    })
    .sort((a, b) => Number(a.data?.sortOrder ?? 0) - Number(b.data?.sortOrder ?? 0) || new Date(a.createdAt) - new Date(b.createdAt));
}

function isDescendant(candidateParentId, nodeId) {
  let cursor = candidateParentId;
  const visited = new Set();
  while (cursor && !visited.has(cursor)) {
    if (cursor === nodeId) return true;
    visited.add(cursor);
    cursor = findPage(cursor)?.data?.parentId || "";
  }
  return false;
}

function getBreadcrumbs(page) {
  const chain = [];
  let cursor = page;
  const visited = new Set();
  while (cursor && !visited.has(cursor.id)) {
    chain.unshift(cursor);
    visited.add(cursor.id);
    const pid = cursor.data?.parentId || "";
    cursor = pid ? findPage(pid) : null;
  }
  return chain;
}

function getTabTooltipData(page) {
  if (!page) return { ancestors: [], title: "" };
  const chain = getBreadcrumbs(page);
  if (!chain.length) return { ancestors: [], title: page.title || "无标题页面" };
  const ancestors = chain.slice(0, -1).map((item, idx) => item.title || (idx === 0 ? "未命名知识库" : "无标题页面"));
  const title = chain[chain.length - 1]?.title || "无标题页面";
  return { ancestors, title };
}

function getTabTooltipPath(page) {
  const { ancestors, title } = getTabTooltipData(page);
  if (!title && !ancestors.length) return "";
  return [...ancestors, title].filter(Boolean).join(" / ");
}

function readRecentAccessRaw() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KB_RECENT_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const out = [];
    const seen = new Set();
    for (const item of parsed) {
      if (typeof item === "string" && item && !seen.has(item)) {
        seen.add(item);
        out.push({ id: item, accessedAt: 0 });
      } else if (item && typeof item === "object" && typeof item.id === "string" && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        const ts = Number(item.accessedAt);
        out.push({ id: item.id, accessedAt: Number.isFinite(ts) && ts > 0 ? ts : 0 });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function recordRecentPage(id) {
  if (!id) return;
  const page = findPage(id);
  if (!page || isKnowledgeBaseEntry(page) || isKnowledgeGroupEntry(page)) return;
  const prev = readRecentAccessRaw().filter((item) => item.id !== id);
  const next = [{ id, accessedAt: Date.now() }, ...prev].slice(0, 30);
  try {
    localStorage.setItem(KB_RECENT_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

function getRecentAccessEntries(limit = 30) {
  const pages = knowledgeDocs();
  const byId = new Map(pages.map((p) => [p.id, p]));
  const raw = readRecentAccessRaw();
  const result = [];
  const usedIds = new Set();

  for (const item of raw) {
    const page = byId.get(item.id);
    if (!page || usedIds.has(page.id)) continue;
    usedIds.add(page.id);
    const updatedMs = toTimestampMs(page.data?.updatedAt ?? page.updatedAt, 0);
    const timeMs = item.accessedAt > 0 ? Math.max(item.accessedAt, updatedMs) : updatedMs;
    result.push({ page, timeMs });
    if (result.length >= limit) break;
  }

  if (result.length < limit) {
    const fallbackDocs = [...pages].sort(
      (a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0)
    );
    for (const p of fallbackDocs) {
      if (result.length >= limit) break;
      if (usedIds.has(p.id)) continue;
      usedIds.add(p.id);
      result.push({ page: p, timeMs: toTimestampMs(p.data?.updatedAt ?? p.updatedAt, 0) });
    }
  }

  result.sort((a, b) => b.timeMs - a.timeMs);
  return result.slice(0, limit);
}

function getRecentPages(limit = 30) {
  return getRecentAccessEntries(limit).map((item) => item.page);
}

function getDayBucket(tsMs, nowMs = Date.now()) {
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  if (tsMs >= todayStart) return "today";
  if (tsMs >= yesterdayStart) return "yesterday";
  return "earlier";
}

function formatRecentAccessTime(tsMs, nowMs = Date.now()) {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return "";
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (tsMs >= todayStart) {
    const diffMs = Math.max(0, nowMs - tsMs);
    if (diffMs < 60 * 1000) return "刚刚";
    if (diffMs < 60 * 60 * 1000) return `${Math.floor(diffMs / 60000)}分钟前`;
    if (diffMs < 4 * 60 * 60 * 1000) return `${Math.floor(diffMs / 3600000)}小时前`;
    const d = new Date(tsMs);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return kbCtx.shortDate(tsMs);
}

function allKnowledgeTags() {
  const counts = new Map();
  for (const page of knowledgeDocs()) {
    for (const tag of page.tags || []) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function getBacklinks(pageId) {
  return knowledgePages().filter((page) => {
    if (page.id === pageId) return false;
    const blocks = ensureKnowledgeBlocks(page);
    return blocks.some((b) => (b.html || "").includes(`data-kb-link="${pageId}"`));
  });
}

const kbSaves = createSaveScheduler();
export function flushKnowledgeSaves() { kbSaves.flushAll(); }
export function cancelKnowledgeSaves() { kbSaves.cancelAll(); }
export function hasScheduledKnowledgeSave(id) { return kbSaves.has(id); }

function scheduleKnowledgeSave(id, immediate = false) {
  kbSaves.schedule(id, () => {
    // Always resolve the current record. A deleted or replaced snapshot must not be reinserted.
    const current = kbCtx.getEntries().find((entry) => entry.id === id);
    if (current) void kbCtx.saveRemote(current);
  }, immediate);
}

function getUndoStack(pageId) {
  if (!kbState.undoStacks.has(pageId)) {
    kbState.undoStacks.set(pageId, { past: [], future: [] });
  }
  return kbState.undoStacks.get(pageId);
}

function pushUndoSnapshot(page, { mergeTyping = false } = {}) {
  if (!page) return;
  const stack = getUndoStack(page.id);
  const activeEl = document.activeElement?.closest?.("[data-kb-editable], [data-kb-code-input], [data-kb-toggle-detail]");
  const activeBlockId = activeEl?.dataset?.kbEditable || activeEl?.dataset?.kbCodeInput || activeEl?.dataset?.kbToggleDetail || "";
  const snap = {
    title: page.title || "",
    blocks: JSON.parse(JSON.stringify(ensureKnowledgeBlocks(page))),
    activeBlockId,
    ts: Date.now(),
    detailFocus: Boolean(activeEl?.dataset?.kbToggleDetail),
    typing: mergeTyping
  };
  const top = stack.past[stack.past.length - 1];
  if (top && top.title === snap.title && JSON.stringify(top.blocks) === JSON.stringify(snap.blocks)) {
    return;
  }
  if (mergeTyping && top?.typing && top.activeBlockId === activeBlockId && top.detailFocus === snap.detailFocus && snap.ts - top.ts < 850) {
    top.ts = snap.ts;
    return;
  }
  stack.past.push(snap);
  if (stack.past.length > 60) stack.past.shift();
  stack.future.length = 0;
}

function applyUndoRedo(page, direction = "undo", paneEl = null) {
  if (!page) return false;
  const stack = getUndoStack(page.id);
  const scope = paneEl || getActivePaneEl();
  const scroller = scope?.querySelector(".kb-canvas-scroll");
  const savedScrollTop = scroller ? scroller.scrollTop : 0;
  const activeEl = document.activeElement?.closest?.("[data-kb-editable], [data-kb-code-input]");
  const curActiveBlockId = activeEl?.dataset?.kbEditable || activeEl?.dataset?.kbCodeInput || "";
  const current = {
    title: page.title || "",
    blocks: JSON.parse(JSON.stringify(ensureKnowledgeBlocks(page))),
    activeBlockId: curActiveBlockId,
    ts: Date.now(),
    typing: false
  };
  let target = null;
  if (direction === "undo") {
    if (!stack.past.length) return false;
    target = stack.past.pop();
    stack.future.push(current);
  } else {
    if (!stack.future.length) return false;
    target = stack.future.pop();
    stack.past.push(current);
  }
  page.title = target.title;
  page.data = { ...(page.data || {}), blocks: JSON.parse(JSON.stringify(target.blocks)) };
  const titleInput = scope?.querySelector(".kb-page-title");
  if (titleInput && titleInput.value !== page.title) titleInput.value = page.title;
  document.querySelectorAll(`[data-kb-open="${CSS.escape(page.id)}"] .kb-tree-title, [data-kb-tab="${CSS.escape(page.id)}"] .kb-tab-title`).forEach((el) => {
    el.textContent = page.title || "无标题页面";
  });
  savePage(page, { immediate: true });
  rerenderBlocksOnly(page);
  const focusId = (target.activeBlockId && page.data.blocks.some((b) => b.id === target.activeBlockId) && target.activeBlockId)
    || (curActiveBlockId && page.data.blocks.some((b) => b.id === curActiveBlockId) && curActiveBlockId)
    || page.data.blocks[0]?.id;
  if (focusId && scope) {
    const focusEl = (target.detailFocus && scope.querySelector(`[data-kb-toggle-detail="${CSS.escape(focusId)}"]`)) || scope.querySelector(`[data-kb-editable="${CSS.escape(focusId)}"], [data-kb-code-input="${CSS.escape(focusId)}"]`);
    if (focusEl) {
      focusEl.focus({ preventScroll: true });
      if (focusEl.isContentEditable) {
        const range = document.createRange();
        range.selectNodeContents(focusEl);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
  }
  if (scroller) scroller.scrollTop = savedScrollTop;
  return true;
}

function touchParentKnowledgeBase(entry, nowIso = entry?.updatedAt || new Date().toISOString()) {
  if (!entry || isKnowledgeBaseEntry(entry) || isKnowledgeGroupEntry(entry)) return;
  const rootKbId = getRootKbId(entry.id);
  if (!rootKbId || rootKbId === entry.id) return;
  const kb = findPage(rootKbId);
  if (!kb || !isKnowledgeBaseEntry(kb) || isKnowledgeTrashed(kb)) return;
  const nowMs = toTimestampMs(nowIso);
  kb.updatedAt = nowIso;
  kb.data = { ...(kb.data || {}), updatedAt: nowMs };
  kbCtx.markPendingSync?.(kb.id);
  scheduleKnowledgeSave(kb.id);
}

function saveBatchKnowledgeChanges(entriesToSave = []) {
  const list = entriesToSave.filter(Boolean);
  if (!list.length) return;
  const nowIso = new Date().toISOString();
  const allEntries = kbCtx.getEntries();
  const ids = [];
  const seenIds = new Set();
  for (const entry of list) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    entry.updatedAt = nowIso;
    if (isKnowledgeBaseEntry(entry)) {
      const cleanName = String(entry.title || entry.data?.name || "").trim() || "未命名知识库";
      entry.title = cleanName.slice(0, 120);
      const updatedAtMs = toTimestampMs(entry.data?.updatedAt ?? nowIso);
      entry.data = { ...(entry.data || {}), name: cleanName, updatedAt: updatedAtMs };
    }
    const idx = allEntries.findIndex((item) => item.id === entry.id);
    if (idx >= 0 && allEntries[idx] !== entry) allEntries[idx] = entry;
    kbCtx.markPendingSync?.(entry.id);
    ids.push(entry.id);
  }
  kbCtx.persistLocal();
  for (const id of ids) scheduleKnowledgeSave(id, true);
}

function saveKnowledgeMetaChanges(entriesToSave = []) {
  const list = entriesToSave.filter(Boolean);
  if (!list.length) return;
  const nowIso = new Date().toISOString();
  const allEntries = kbCtx.getEntries();
  const ids = [];
  for (const entry of list) {
    entry.updatedAt = nowIso;
    if (isKnowledgeBaseEntry(entry)) {
      const cleanName = String(entry.title || entry.data?.name || "").trim() || "未命名知识库";
      entry.title = cleanName.slice(0, 120);
      const updatedAtMs = Number.isFinite(Number(entry.data?.updatedAt))
        ? Number(entry.data.updatedAt)
        : toTimestampMs(nowIso);
      entry.data = { ...(entry.data || {}), name: cleanName, updatedAt: updatedAtMs };
    } else if (isKnowledgeGroupEntry(entry)) {
      const cleanName = String(entry.data?.name || entry.title || "").trim() || "未命名分组";
      entry.title = cleanName.slice(0, 120);
      entry.data = { ...(entry.data || {}), name: cleanName };
    }
    const idx = allEntries.findIndex((item) => item.id === entry.id);
    if (idx >= 0 && allEntries[idx] !== entry) allEntries[idx] = entry;
    kbCtx.markPendingSync?.(entry.id);
    ids.push(entry.id);
  }
  kbCtx.persistLocal();
  for (const id of ids) scheduleKnowledgeSave(id, true);
}

function savePage(entry, { immediate = false } = {}) {
  const nowIso = new Date().toISOString();
  const nowMs = toTimestampMs(nowIso);
  entry.updatedAt = nowIso;
  if (isKnowledgeBaseEntry(entry)) {
    const cleanName = String(entry.title || entry.data?.name || "").trim() || "未命名知识库";
    entry.title = cleanName.slice(0, 120);
    const prefaceStr = typeof entry.data?.preface === "string" ? entry.data.preface : "";
    const blocksText = blocksToPlainText(ensureKnowledgeBlocks(entry));
    entry.content = [entry.data?.description || "", prefaceStr, blocksText].map((s) => String(s || "").trim()).filter(Boolean).join("\n").trim();
    entry.data = { ...(entry.data || {}), name: cleanName, updatedAt: nowMs };
  } else {
    entry.content = blocksToPlainText(ensureKnowledgeBlocks(entry));
  }
  const list = kbCtx.getEntries();
  const idx = list.findIndex((item) => item.id === entry.id);
  if (idx >= 0 && list[idx] !== entry) list[idx] = entry;
  kbCtx.markPendingSync?.(entry.id);
  touchParentKnowledgeBase(entry, nowIso);
  const stored = kbCtx.persistLocal();
  scheduleKnowledgeSave(entry.id, immediate);
  return stored;
}

export function getActiveKbId() {
  return kbState.activeKbId || null;
}

export function getKnowledgeHomeMenuState() {
  return {
    trashCount: getLobbyTrashCount(),
    viewMode: kbState.mobileViewMode,
    sortMode: kbState.sortMode
  };
}

export function setKnowledgeMobileViewMode(mode) {
  const next = mode === "grid" ? "grid" : "list";
  kbState.mobileViewMode = next;
  kbState.mobileHomeTab = "kbs";
  try { localStorage.setItem(KB_MOBILE_VIEW_MODE_KEY, next); } catch {}
  try { localStorage.setItem(KB_MOBILE_HOME_TAB_KEY, "kbs"); } catch {}
  kbCtx.render();
}

export function setKnowledgeSortMode(mode) {
  const next = ["updated", "name", "custom"].includes(mode) ? mode : "updated";
  kbState.sortMode = next;
  try { localStorage.setItem(KB_SORT_MODE_KEY, next); } catch {}
  kbCtx.render();
}

export function startCreateKnowledgeGroup() {
  kbState.mobileHomeTab = "kbs";
  try { localStorage.setItem(KB_MOBILE_HOME_TAB_KEY, "kbs"); } catch {}
  kbState.creatingGroupInline = true;
  kbState.renamingGroupId = "";
  kbCtx.render();
}

export function setActiveKbId(kbId) {
  kbState.activeKbId = kbId || null;
  kbState.creatingGroupInline = false;
  kbState.renamingGroupId = "";
  if (!kbState.activeKbId) kbState.selectedPages.clear();
}

/**
 * 移动端或返回键触发时，按知识库层级返回上一级：正文 -> 目录 -> 知识库首页。
 * 若已在知识库首页，返回 false 交由主应用处理。
 */
export function handleKnowledgeBack() {
  if (!kbState.activeKbId) return false;
  const isMobile = typeof window !== "undefined" && window.matchMedia?.("(max-width: 700px)")?.matches;
  if (isMobile && kbState.mobileTab === "editor") {
    kbState.mobileTab = "tree";
    const workspace = document.querySelector("#kb-workspace");
    if (workspace) {
      workspace.dataset.kbMobileTab = "tree";
      workspace.querySelectorAll("[data-kb-mobile-switch]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.kbMobileSwitch === "tree");
      });
    }
    return true;
  }
  setActiveKbId(null);
  kbState.selectedTag = "";
  kbState.mobileTab = "editor";
  kbState.readMode = false;
  kbCtx.render();
  return true;
}

export function knowledgeGroups() {
  const collapsedMap = readGroupCollapsedMap();
  return kbCtx.getEntries()
    .filter((entry) => isKnowledgeGroupEntry(entry) && entry.data?.deletedAt == null && !entry.data?.trashedAt)
    .map((entry) => ({
      id: entry.id,
      name: String(entry.data?.name || entry.title || "").trim() || "未命名分组",
      sortOrder: Number.isFinite(Number(entry.data?.sortOrder)) ? Number(entry.data.sortOrder) : 0,
      isCollapsed: Boolean(collapsedMap[entry.id]),
      entry
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || new Date(a.entry.createdAt) - new Date(b.entry.createdAt));
}

export function createKnowledgeGroup(name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return null;
  const existing = knowledgeGroups().find((g) => g.name.toLowerCase() === cleanName.toLowerCase());
  if (existing) return existing;
  const nowIso = new Date().toISOString();
  const groups = knowledgeGroups();
  const sortOrder = groups.length ? Math.max(...groups.map((g) => g.sortOrder)) + 1 : 0;
  const entry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title: cleanName.slice(0, 120),
    content: "",
    tags: [],
    data: {
      entityType: "kb_group",
      name: cleanName,
      sortOrder,
      deletedAt: null
    },
    createdAt: nowIso,
    updatedAt: nowIso
  };
  kbCtx.getEntries().unshift(entry);
  kbCtx.markPendingSync?.(entry.id);
  kbCtx.persistLocal();
  scheduleKnowledgeSave(entry.id, true);
  return {
    id: entry.id,
    name: cleanName,
    sortOrder,
    isCollapsed: isKnowledgeGroupCollapsed(entry.id),
    entry
  };
}

function renameKnowledgeGroup(groupId, nextName) {
  const cleanName = String(nextName || "").trim();
  const group = knowledgeGroups().find((g) => g.id === groupId);
  if (!group) return { ok: false, reason: "missing" };
  if (!cleanName || cleanName === group.name) return { ok: false, reason: "unchanged" };
  if (knowledgeGroups().some((g) => g.id !== groupId && g.name.toLowerCase() === cleanName.toLowerCase())) {
    return { ok: false, reason: "duplicate" };
  }
  group.entry.title = cleanName.slice(0, 120);
  group.entry.data = { ...(group.entry.data || {}), name: cleanName };
  saveKnowledgeMetaChanges([group.entry]);
  return { ok: true, name: cleanName };
}

function dissolveKnowledgeGroup(groupId) {
  const groupEntry = kbCtx.getEntries().find((e) => e.id === groupId && isKnowledgeGroupEntry(e));
  if (!groupEntry) return false;
  const affectedBases = kbCtx.getEntries().filter((e) => isKnowledgeBaseEntry(e) && e.data?.groupId === groupId);
  if (affectedBases.length) {
    for (const kb of affectedBases) {
      kb.data = { ...(kb.data || {}), groupId: null };
    }
    saveKnowledgeMetaChanges(affectedBases);
  }
  removeKnowledgeGroupCollapsed(groupId);
  kbCtx.markPendingDelete?.(groupId);
  kbCtx.setEntries(kbCtx.getEntries().filter((e) => e.id !== groupId));
  kbCtx.persistLocal();
  kbSaves.cancel(groupId);
  void kbCtx.deleteRemote(groupId);
  return true;
}

function reorderKnowledgeGroups(orderedIds = []) {
  const byId = new Map(knowledgeGroups().map((g) => [g.id, g.entry]));
  const changed = [];
  orderedIds.forEach((id, idx) => {
    const entry = byId.get(id);
    if (!entry) return;
    if (Number(entry.data?.sortOrder ?? 0) !== idx) {
      entry.data = { ...(entry.data || {}), sortOrder: idx };
      changed.push(entry);
    }
  });
  if (changed.length) saveKnowledgeMetaChanges(changed);
}

function knowledgeBases(sortMode = kbState.sortMode) {
  return knowledgePages({ includeBases: true })
    .filter((p) => isKnowledgeBaseEntry(p))
    .sort((a, b) => {
      const pa = (a.data?.isPinned ?? a.data?.pinned) ? 1 : 0;
      const pb = (b.data?.isPinned ?? b.data?.pinned) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      if (sortMode === "name") {
        return String(a.title || "").localeCompare(String(b.title || ""), "zh-Hans-CN");
      }
      if (sortMode === "custom") {
        return Number(a.data?.sortOrder ?? 0) - Number(b.data?.sortOrder ?? 0)
          || toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0);
      }
      return toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0);
    });
}

export function createKnowledgeBase({ name, emoji = "📚", icon = null, groupId = null, description = "" } = {}) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return null;
  const nowIso = new Date().toISOString();
  const nowMs = toTimestampMs(nowIso);
  const cleanEmoji = String(emoji || "📚").trim() || "📚";
  const cleanDesc = String(description || "").trim();
  const cleanGroupId = groupId ? String(groupId) : null;
  const unpinnedCount = knowledgeBases().filter((b) => !(b.data?.isPinned ?? b.data?.pinned)).length;
  const blocks = [createBlock("paragraph")];
  const entry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title: cleanName.slice(0, 120),
    content: cleanDesc,
    tags: [],
    data: {
      entityType: "kb",
      name: cleanName,
      parentId: "",
      emoji: cleanEmoji,
      icon: icon || null,
      description: cleanDesc,
      groupId: cleanGroupId,
      isPinned: false,
      pinned: false,
      sortOrder: unpinnedCount,
      updatedAt: nowMs,
      deletedAt: null,
      cover: "sage",
      preface: "",
      homeConfig: {
        prefixMode: "auto",
        landingMode: "home",
        sidebarAutoCollapse: true,
        showPreface: true
      },
      favorite: false,
      font: "sans",
      fullWidth: false,
      blocks
    },
    createdAt: nowIso,
    updatedAt: nowIso
  };
  kbCtx.getEntries().unshift(entry);
  kbCtx.markPendingSync?.(entry.id);
  kbCtx.persistLocal();
  scheduleKnowledgeSave(entry.id, true);
  enterKnowledgeBase(entry.id);
  kbCtx.render();
  return entry;
}

function getRootKbId(pageId) {
  let cur = findPage(pageId);
  if (!cur || cur.data?.trashedAt || cur.data?.deletedAt != null) return null;
  if (isKnowledgeBaseEntry(cur)) return cur.id;
  const seen = new Set();
  while (cur && cur.data?.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    const parent = findPage(cur.data.parentId);
    if (!parent || parent.data?.trashedAt || parent.data?.deletedAt != null) break;
    cur = parent;
    if (isKnowledgeBaseEntry(cur)) return cur.id;
  }
  return null;
}

export function getKnowledgeRootId(pageId) {
  return getRootKbId(pageId);
}

function unfiledRootDocs() {
  return childrenOf("").sort(
    (a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0)
  );
}

function isUnfiledSectionCollapsed() {
  return localStorage.getItem(KB_UNFILED_COLLAPSED_KEY) === "true";
}

function archiveDocToKnowledgeBase(docId, targetKbId) {
  const doc = findPage(docId);
  const targetKb = findPage(targetKbId);
  if (!doc || !targetKb || !isKnowledgeBaseEntry(targetKb) || isKnowledgeTrashed(targetKb)) return false;
  doc.data = {
    ...(doc.data || {}),
    parentId: targetKb.id,
    kbId: targetKb.id,
    sortOrder: childrenOf(targetKb.id).length
  };
  savePage(doc, { immediate: true });
  kbState.collapsedNodes.delete(targetKb.id);
  try { localStorage.setItem("tianzi.note-to-kb-target.v1", targetKb.id); } catch {}
  if (kbState.activeKbId === KB_UNFILED_ID && kbState.activePageId === doc.id) {
    kbState.activeKbId = targetKb.id;
  }
  kbCtx.render();
  kbCtx.showToast(`已归档到「${targetKb.title || "知识库"}」`);
  return true;
}

function openArchiveToKbPopover(docId, anchorEl) {
  if (!docId || !anchorEl) return;
  OverlayStore.togglePopover(`kb-archive-doc:${docId}`, () => {
    const bases = knowledgeBases();
    const menu = document.createElement("div");
    menu.className = "kb-popover-menu kb-archive-popover";
    menu.setAttribute("role", "menu");
    if (bases.length) {
      menu.innerHTML = `<div class="kb-menu-label">移入目标知识库</div>
        <div class="kb-archive-popover-list">
          ${bases.map((kb) => `<button type="button" class="kb-menu-item" data-kb-archive-pick="${esc(kb.id)}" role="menuitem">
            <span class="kb-archive-pick-main">${renderPageIconHtml(kb, { size: 14, fallback: "▤", className: "kb-archive-pick-ico" })}<span>${esc(kb.title || "未命名知识库")}</span></span>
          </button>`).join("")}
        </div>`;
    } else {
      menu.innerHTML = `<div class="kb-menu-label">暂无知识库</div>
        <button type="button" class="kb-menu-item" data-kb-archive-new-kb role="menuitem"><span>＋ 新建知识库</span></button>`;
    }
    menu.querySelectorAll("[data-kb-archive-pick]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("select");
        archiveDocToKnowledgeBase(docId, btn.dataset.kbArchivePick || "");
      });
    });
    menu.querySelector("[data-kb-archive-new-kb]")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      OverlayStore.closePopover("action");
      openCreateKnowledgeBaseModal();
    });
    OverlayStore.openPopover({
      id: `kb-archive-doc:${docId}`,
      type: "kb-archive-doc",
      el: menu,
      anchorEl,
      placement: "bottom-end",
      offset: 6,
      removeOnClose: true
    });
  });
}

function countKbDescendants(kbId) {
  let total = 0;
  const walk = (pid) => {
    for (const child of childrenOf(pid)) {
      total += 1;
      walk(child.id);
    }
  };
  walk(kbId);
  return total;
}

const KB_HOME_ORDERED_TITLE_RE = /^(?:第\s*[零一二三四五六七八九十百千万两0-9]+\s*[卷章节篇部回集季讲课册辑]|(?:part|chapter|vol\.?|volume|section|unit|lesson)\s*[0-9ivxlcdm]+|[0-9]{1,3}\s*[.、:：)\]]\s*\S)/i;

function getKbHomeConfig(kb) {
  const raw = kb?.data?.homeConfig || {};
  const prefixMode = ["auto", "bar", "number"].includes(raw.prefixMode) ? raw.prefixMode : "auto";
  const landingMode = ["home", "last", "first"].includes(raw.landingMode) ? raw.landingMode : "home";
  const sidebarAutoCollapse = raw.sidebarAutoCollapse !== false;
  const showPreface = raw.showPreface !== false;
  return { prefixMode, landingMode, sidebarAutoCollapse, showPreface };
}

function shouldUseKbHomeNumbers(kb, rootDocs = []) {
  const { prefixMode } = getKbHomeConfig(kb);
  if (prefixMode === "number") return true;
  if (prefixMode === "bar") return false;
  const matched = rootDocs.filter((doc) => KB_HOME_ORDERED_TITLE_RE.test(String(doc?.title || "").trim())).length;
  return matched >= 2 || (rootDocs.length === 1 && matched === 1);
}

function getKbHomePrefaceText(kb) {
  if (typeof kb?.data?.preface === "string") return kb.data.preface;
  return blocksToPlainText(kb?.data?.blocks || []);
}

function getKbAllDescendantDocs(kbId) {
  const list = [];
  const walk = (pid) => {
    for (const child of childrenOf(pid)) {
      list.push(child);
      walk(child.id);
    }
  };
  walk(kbId);
  return list;
}

function getKbHomeTags(kbId) {
  const counts = new Map();
  getKbAllDescendantDocs(kbId).forEach((doc) => {
    (doc.tags || []).forEach((tag) => {
      const clean = String(tag || "").trim();
      if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
    });
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN")).map(([t]) => t);
}

function getKbHomePinnedDocs(kbId) {
  return getKbAllDescendantDocs(kbId)
    .filter((doc) => Boolean(doc.data?.favorite || doc.data?.kbPinned))
    .sort((a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0));
}

function getKbHomeRecentDocs(kbId, limit = 6) {
  return getKbAllDescendantDocs(kbId)
    .sort((a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0))
    .slice(0, limit);
}

function isViewingKbHomePage() {
  if (!kbState.activeKbId || kbState.activeKbId === KB_UNFILED_ID) return false;
  const page = kbState.activePageId ? findPage(kbState.activePageId) : null;
  return Boolean(page && isKnowledgeBaseEntry(page));
}

function isKbSidebarEffectivelyCollapsed() {
  if (isKbMobileViewport()) return false;
  if (isViewingKbHomePage()) {
    const kb = findPage(kbState.activeKbId);
    const autoCollapse = getKbHomeConfig(kb).sidebarAutoCollapse;
    return kbState.homeSidebarManualOverride !== null ? kbState.homeSidebarManualOverride : autoCollapse;
  }
  return kbState.sidebarCollapsed;
}

function setKbSidebarCollapsedState(nextCollapsed) {
  if (isViewingKbHomePage()) {
    kbState.homeSidebarManualOverride = Boolean(nextCollapsed);
  } else {
    kbState.sidebarCollapsed = Boolean(nextCollapsed);
    localStorage.setItem(KB_SIDEBAR_COLLAPSED_KEY, String(kbState.sidebarCollapsed));
  }
  kbCtx.render();
}

function enterKnowledgeBase(kbId, targetPageId = "") {
  const kb = findPage(kbId);
  if (!kb || kb.data?.trashedAt) return;
  kbState.activeKbId = kb.id;
  kbState.showHome = false;
  kbState.selectedTag = "";
  kbState.selectedPages.clear();
  kbState.homeSidebarManualOverride = null;
  kbState.kbHomeQuery = "";
  kbState.kbHomeTag = "";
  kbState.kbHomeInlineAddParentId = null;
  let initialPageId = targetPageId;
  if (!initialPageId) {
    const { landingMode } = getKbHomeConfig(kb);
    if (landingMode === "first") {
      initialPageId = childrenOf(kb.id)[0]?.id || kb.id;
    } else if (landingMode === "last") {
      const recentHit = getRecentAccessEntries(30).find((r) => {
        const p = findPage(r.pageId);
        return p && !isKnowledgeTrashed(p) && !isKnowledgeBaseEntry(p) && getRootKbId(p.id) === kb.id;
      });
      initialPageId = recentHit?.pageId || getKbHomeRecentDocs(kb.id, 1)[0]?.id || kb.id;
    } else {
      initialPageId = kb.id;
    }
  }
  openPageInPane(initialPageId);
}

export async function createKnowledgePage({ parentId = "", title = "无标题页面", emoji = "📄", blocks = null, focusTitle = true, newTab = false, enterKb = false, paneId = "" } = {}) {
  if (enterKb) {
    openCreateKnowledgeBaseModal();
    return null;
  }
  const inUnfiledMode = !parentId && kbState.activeKbId === KB_UNFILED_ID;
  const effectiveParentId = parentId || (inUnfiledMode ? "" : (kbState.activeKbId || ""));
  if (!effectiveParentId && !inUnfiledMode) {
    openCreateKnowledgeBaseModal();
    return null;
  }
  const now = new Date().toISOString();
  const siblings = childrenOf(effectiveParentId);
  const entry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title,
    content: "",
    tags: [],
    data: {
      entityType: "doc",
      parentId: effectiveParentId,
      sortOrder: siblings.length,
      emoji,
      cover: "",
      favorite: false,
      font: "sans",
      fullWidth: false,
      deletedAt: null,
      deleteType: null,
      blocks: blocks || [createBlock("paragraph")]
    },
    createdAt: now,
    updatedAt: now
  };
  entry.content = blocksToPlainText(entry.data.blocks);
  kbCtx.getEntries().unshift(entry);
  if (effectiveParentId) kbState.collapsedNodes.delete(effectiveParentId);
  if (!kbState.activeKbId) {
    kbState.activeKbId = getRootKbId(entry.id) || (effectiveParentId || KB_UNFILED_ID);
  }
  kbState.showHome = false;
  kbCtx.markPendingSync?.(entry.id);
  touchParentKnowledgeBase(entry, now);
  kbCtx.persistLocal();
  const keepHomeTab = Boolean(newTab || isViewingKbHomePage());
  openPageInPane(entry.id, { ...(paneId ? { paneId } : {}), newTab: keepHomeTab, enterEditMode: Boolean(focusTitle) });
  scheduleKnowledgeSave(entry.id, true);
  if (focusTitle) {
    const targetPane = paneId ? document.querySelector(`[data-kb-pane="${CSS.escape(paneId)}"]`) : getActivePaneEl();
    const titleInput = targetPane?.querySelector(".kb-page-title");
    titleInput?.focus();
    titleInput?.select?.();
  }
  return entry;
}

export function openKnowledgePage(id, options = {}) {
  const page = findPage(id);
  if (!page || isKnowledgeTrashed(page)) return;
  const rootKb = getRootKbId(id);
  kbState.activeKbId = rootKb || KB_UNFILED_ID;
  kbState.showHome = false;
  openPageInPane(id, options);
}

export function openKnowledgeTrash(options = {}) {
  const defaultScope = kbState.activeKbId === KB_UNFILED_ID ? "" : String(kbState.activeKbId || "");
  const scopedKb = options?.scopeKbId !== undefined ? String(options.scopeKbId || "") : defaultScope;
  kbState.trashScopeKbId = scopedKb;
  kbState.trashSearch = "";
  kbState.trashExpandedKbs.clear();
  if (kbState.trashScopeKbId) {
    kbState.trashTab = "docs";
  } else if (trashedAloneDocs().length === 0 && trashedKnowledgeBases().length > 0) {
    kbState.trashTab = "kbs";
  } else {
    kbState.trashTab = "docs";
  }
  const searchInput = document.querySelector("#kb-trash-search-input");
  if (searchInput) searchInput.value = "";
  bindKnowledgeTrashModalEvents();
  renderKnowledgeTrashModal();
  kbCtx.showModal("kb-trash-modal");
}

function ensureKbPortalEl(id, className, attrs = {}) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement("div");
    el.id = id;
    el.className = className;
    el.hidden = true;
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  }
  return el;
}

function getKbNodeMenuEl() {
  return ensureKbPortalEl("kb-node-menu", "kb-floating-menu");
}

function getKbPickerPopoverEl() {
  return ensureKbPortalEl("kb-picker-popover", "kb-picker-popover");
}

function getKbSlashMenuEl() {
  return ensureKbPortalEl("kb-slash-menu", "kb-floating-menu kb-slash-menu");
}

function getKbLinkMenuEl() {
  return ensureKbPortalEl("kb-link-menu", "kb-floating-menu kb-link-menu");
}

function getKbBlockMenuEl() {
  return ensureKbPortalEl("kb-block-menu", "kb-floating-menu kb-block-menu");
}

function getKbHoverTooltipEl() {
  return OverlayStore.portalizeTooltip(ensureKbPortalEl("kb-hover-tooltip", "kb-hover-tooltip", { role: "tooltip" }));
}

function getKbTabTooltipEl() {
  return OverlayStore.portalizeTooltip(ensureKbPortalEl("kb-tab-tooltip", "kb-tab-tooltip", { role: "tooltip" }));
}

function getKbBubbleBarEl() {
  let bar = document.getElementById("kb-bubble-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "kb-bubble-bar";
    bar.className = "kb-bubble-bar";
    bar.hidden = true;
    bar.innerHTML = `
      <button type="button" data-kb-format="bold" title="加粗"><b>B</b></button>
      <button type="button" data-kb-format="italic" title="斜体"><i>I</i></button>
      <button type="button" data-kb-format="underline" title="下划线"><u>U</u></button>
      <button type="button" data-kb-format="strikeThrough" title="删除线"><s>S</s></button>
      <button type="button" data-kb-format="code" title="行内代码"><code>&lt;/&gt;</code></button>
      <button type="button" data-kb-format="link" title="插入链接">🔗</button>
      <button type="button" data-kb-format="highlight" title="高亮底纹">🖍</button>
    `;
    bar.querySelectorAll("[data-kb-format]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const cmd = btn.dataset.kbFormat;
        if (cmd === "code") {
          const text = window.getSelection()?.toString() || "";
          if (text) document.execCommand("insertHTML", false, `<code>${esc(text)}</code>`);
        } else if (cmd === "link") {
          const url = window.prompt("输入链接地址 (https://...)");
          if (url && /^https?:\/\//i.test(url.trim())) document.execCommand("createLink", false, url.trim());
        } else if (cmd === "highlight") {
          document.execCommand("hiliteColor", false, "#f3ecd0");
        } else {
          document.execCommand(cmd, false);
        }
        const activeEditable = document.activeElement?.closest?.("[data-kb-editable], [data-kb-card-editable]");
        activeEditable?.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
  }
  return bar;
}

function mountIconPickerPopover(pop, anchorEl, initialData, onApply, { allowRemove = true, onColorChange = null, popoverId = "kb-icon-picker", ownerModalId = undefined } = {}) {
  if (!pop || !anchorEl) return;

  let activeTab = initialData?.icon?.type === "lucide" ? "lucide" : (initialData?.icon?.type === "image" ? "upload" : "emoji");
  let query = "";
  let selectedColor = initialData?.icon?.color || ICON_THEME_COLORS[0].hex;

  const renderBody = () => {
    const q = query.trim().toLowerCase();
    let bodyHtml = "";
    if (activeTab === "emoji") {
      const items = q ? EMOJI_CATALOG.filter(([e, kw]) => e.includes(q) || kw.toLowerCase().includes(q)) : EMOJI_CATALOG;
      bodyHtml = `
        <input class="kb-picker-search" type="search" value="${esc(query)}" placeholder="搜索 Emoji（如：书、火箭、book）…" data-kb-ip-search />
        <div class="kb-emoji-grid">
          ${items.map(([e]) => `<button type="button" class="kb-emoji-cell" data-kb-pick-emoji="${esc(e)}">${e}</button>`).join("") || `<div class="kb-tree-empty">未找到匹配 Emoji</div>`}
        </div>`;
    } else if (activeTab === "lucide") {
      const names = getLucideIconNames();
      const filtered = (q ? names.filter((n) => n.includes(q)) : names).slice(0, 120);
      bodyHtml = `
        <input class="kb-picker-search" type="search" value="${esc(query)}" placeholder="搜索 1000+ 矢量图标（英文关键词，如 book, star, code）…" data-kb-ip-search />
        <div class="kb-color-swatches">
          ${ICON_THEME_COLORS.map((c) => `<button type="button" class="kb-color-dot${selectedColor === c.hex ? " active" : ""}" style="background:${c.hex}" data-kb-ip-color="${c.hex}" title="${c.label}"></button>`).join("")}
        </div>
        <div class="kb-lucide-grid">
          ${filtered.map((n) => `<button type="button" class="kb-lucide-cell" data-kb-pick-lucide="${esc(n)}" title="${esc(n)}">${renderLucideSvg(n, selectedColor, 18)}</button>`).join("") || `<div class="kb-tree-empty">未找到匹配图标</div>`}
        </div>`;
    } else {
      const canUpload = isLocalMediaUploadAllowed();
      bodyHtml = canUpload
        ? `
        <div class="kb-upload-pane">
          <p>上传本地图片，自动居中裁剪并压缩为 64×64 图标</p>
          <label class="button primary kb-upload-btn">选择图片文件<input type="file" accept="image/*" hidden data-kb-ip-file /></label>
        </div>`
        : `
        <div class="kb-upload-pane">
          <div class="kb-upload-restricted-box">
            <span class="kb-upload-restricted-badge">内测阶段暂未开放</span>
            <p>为保障免费云端空间稳定，现阶段暂不支持上传本地图片图标，请使用 Emoji 或 1000+ 矢量图标。</p>
            <div class="kb-upload-restricted-actions">
              <button type="button" class="button quiet" data-kb-ip-jump="emoji">选择 Emoji</button>
              <button type="button" class="button primary" data-kb-ip-jump="lucide">选择矢量图标</button>
            </div>
          </div>
        </div>`;
    }

    pop.innerHTML = `
      <div class="kb-picker-head">
        <div class="kb-picker-tabs">
          <button type="button" class="${activeTab === "emoji" ? "active" : ""}" data-kb-ip-tab="emoji">Emoji</button>
          <button type="button" class="${activeTab === "lucide" ? "active" : ""}" data-kb-ip-tab="lucide">矢量图标</button>
          <button type="button" class="${activeTab === "upload" ? "active" : ""}" data-kb-ip-tab="upload">自定义上传</button>
        </div>
        ${allowRemove ? `<button type="button" class="kb-picker-clear" data-kb-ip-remove>移除</button>` : ""}
      </div>
      <div class="kb-picker-body">${bodyHtml}</div>`;
    OverlayStore.openPopover({
      id: popoverId,
      type: "kb-picker-popover",
      el: pop,
      anchorEl,
      ownerModalId,
      updateIfSame: true,
      placement: "bottom-start",
      offset: 6
    });

    pop.querySelectorAll("[data-kb-ip-tab]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      activeTab = b.dataset.kbIpTab;
      query = "";
      renderBody();
      if (activeTab === "lucide") void ensureAllLucideIcons().then(() => { if (OverlayStore.isPopoverOpen(popoverId) && activeTab === "lucide") renderBody(); });
    }));
    pop.querySelector("[data-kb-ip-remove]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      onApply({ emoji: "", icon: null });
      OverlayStore.closePopoverIf(popoverId);
    });
    const searchEl = pop.querySelector("[data-kb-ip-search]");
    searchEl?.addEventListener("input", () => {
      query = searchEl.value;
      const pos = searchEl.selectionStart ?? query.length;
      renderBody();
      const next = pop.querySelector("[data-kb-ip-search]");
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
    pop.querySelectorAll("[data-kb-pick-emoji]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      onApply({ emoji: b.dataset.kbPickEmoji, icon: null });
      OverlayStore.closePopoverIf(popoverId);
    }));
    pop.querySelectorAll("[data-kb-ip-color]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      selectedColor = b.dataset.kbIpColor;
      onColorChange?.(selectedColor);
      renderBody();
    }));
    pop.querySelectorAll("[data-kb-pick-lucide]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      onApply({ icon: { type: "lucide", name: b.dataset.kbPickLucide, color: selectedColor } });
      OverlayStore.closePopoverIf(popoverId);
    }));
    pop.querySelectorAll("[data-kb-ip-jump]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      activeTab = b.dataset.kbIpJump;
      query = "";
      renderBody();
      if (activeTab === "lucide") void ensureAllLucideIcons().then(() => { if (OverlayStore.isPopoverOpen(popoverId) && activeTab === "lucide") renderBody(); });
    }));
    pop.querySelector("[data-kb-ip-file]")?.addEventListener("change", async (e) => {
      if (!isLocalMediaUploadAllowed()) {
        kbCtx.showToast(KB_MEDIA_UPLOAD_RESTRICTED_MSG);
        return;
      }
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const src = await compressFileTo64Icon(file);
        onApply({ icon: { type: "image", src } });
        OverlayStore.closePopoverIf(popoverId);
      } catch {
        kbCtx.showToast("图片处理失败，请更换图片");
      }
    });
  };
  renderBody();
}

const kbCreateDraft = {
  emoji: "📚",
  icon: null,
  bound: false
};

function renderKbCreateGroupOptions(selectedGroupId = "") {
  const select = document.querySelector("#kb-create-group");
  const labelEl = document.querySelector("#kb-create-group-label");
  if (!select) return;
  const groups = knowledgeGroups();
  select.innerHTML = `<option value="">不分组</option>${groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}`;
  const matched = groups.find((g) => g.id === selectedGroupId) || null;
  select.value = matched ? matched.id : "";
  if (labelEl) labelEl.textContent = matched ? matched.name : "不分组";
}

function renderKbCreateIconPreview() {
  const preview = document.querySelector("#kb-create-icon-preview");
  if (!preview) return;
  preview.innerHTML = renderPageIconHtml({ data: { emoji: kbCreateDraft.emoji, icon: kbCreateDraft.icon } }, { size: 22, fallback: "📚" });
}

function bindCreateKnowledgeBaseModal() {
  if (kbCreateDraft.bound) return;
  const modal = document.querySelector("#kb-create-modal");
  const form = document.querySelector("#kb-create-form");
  const nameInput = document.querySelector("#kb-create-name");
  const errorEl = document.querySelector("#kb-create-error");
  const iconBtn = document.querySelector("#kb-create-icon-btn");
  const iconPop = document.querySelector("#kb-create-icon-popover");
  const groupSelect = document.querySelector("#kb-create-group");
  const groupBtn = document.querySelector("#kb-create-group-btn");
  const newGroupInput = document.querySelector("#kb-create-new-group-input");
  const newGroupBtn = document.querySelector("#kb-create-new-group-btn");
  const descInput = document.querySelector("#kb-create-desc");
  if (!modal || !form || !nameInput) return;
  kbCreateDraft.bound = true;

  groupBtn?.addEventListener("click", () => {
    const groups = knowledgeGroups();
    const currentVal = groupSelect?.value || "";
    kbCtx.openSelectSheet?.({
      title: "选择所属分组",
      subtitle: "可在知识库大厅中按分组归类管理",
      value: currentVal,
      options: [
        { value: "", label: "不分组", desc: "直接显示在知识库列表默认区" },
        ...groups.map((g) => ({ value: g.id, label: g.name }))
      ],
      onSelect: (val) => {
        renderKbCreateGroupOptions(val);
      }
    });
  });

  const handleQuickCreateGroup = () => {
    const groupName = (newGroupInput?.value || "").trim();
    if (!groupName) {
      newGroupInput?.focus();
      return;
    }
    const group = createKnowledgeGroup(groupName);
    if (!group) return;
    newGroupInput.value = "";
    renderKbCreateGroupOptions(group.id);
    kbCtx.showToast(`已创建分组「${group.name}」`);
  };

  newGroupBtn?.addEventListener("click", handleQuickCreateGroup);
  newGroupInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      handleQuickCreateGroup();
    }
  });

  iconBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = document.getElementById("kb-create-icon-popover");
    if (!pop) return;
    OverlayStore.togglePopover("kb-create-icon-popover", () => {
      mountIconPickerPopover(
        pop,
        iconBtn,
        { emoji: kbCreateDraft.emoji, icon: kbCreateDraft.icon },
        (nextData) => {
          if ("emoji" in nextData) kbCreateDraft.emoji = nextData.emoji || "📚";
          if ("icon" in nextData) kbCreateDraft.icon = nextData.icon || null;
          renderKbCreateIconPreview();
        },
        { allowRemove: false, popoverId: "kb-create-icon-popover", ownerModalId: "kb-create-modal" }
      );
    });
  });

  nameInput.addEventListener("input", () => {
    if (errorEl) errorEl.textContent = "";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const cleanName = nameInput.value.trim();
    if (!cleanName) {
      if (errorEl) errorEl.textContent = "请输入知识库名称";
      nameInput.focus();
      return;
    }
    OverlayStore.closePopoverIf("kb-create-icon-popover");
    const groupId = groupSelect?.value || null;
    const description = (descInput?.value || "").trim();
    const emoji = kbCreateDraft.emoji || "📚";
    const icon = kbCreateDraft.icon || null;
    kbCtx.closeModal("kb-create-modal");
    createKnowledgeBase({ name: cleanName, emoji, icon, groupId, description });
  });
}

export function openCreateKnowledgeBaseModal(defaultGroupId = "") {
  const modal = document.querySelector("#kb-create-modal");
  if (!modal) return;
  bindCreateKnowledgeBaseModal();
  kbCreateDraft.emoji = "📚";
  kbCreateDraft.icon = null;
  const preselectedGroupId = typeof defaultGroupId === "string" ? defaultGroupId : "";
  const nameInput = document.querySelector("#kb-create-name");
  const errorEl = document.querySelector("#kb-create-error");
  const newGroupInput = document.querySelector("#kb-create-new-group-input");
  const descInput = document.querySelector("#kb-create-desc");
  if (nameInput) nameInput.value = "";
  if (errorEl) errorEl.textContent = "";
  if (newGroupInput) newGroupInput.value = "";
  if (descInput) descInput.value = "";
  renderKbCreateIconPreview();
  renderKbCreateGroupOptions(preselectedGroupId);
  kbCtx.showModal("kb-create-modal");
  requestAnimationFrame(() => {
    nameInput?.focus();
  });
}

function renderTreeNodes(parentId = "", depth = 0) {
  const nodes = childrenOf(parentId);
  if (!nodes.length) return "";
  return nodes.map((page) => {
    const kids = childrenOf(page.id);
    const hasKids = kids.length > 0;
    const collapsed = kbState.collapsedNodes.has(page.id);
    const active = !kbState.showHome && kbState.activePageId === page.id;
    const selected = kbState.selectedPages.has(page.id);
    const emoji = page.data?.emoji || "📄";
    return `<div class="kb-tree-branch" data-kb-branch="${esc(page.id)}">
      <div class="kb-tree-row${active ? " active" : ""}${selected ? " is-selected" : ""}" style="padding-left:${8 + depth * 14}px" draggable="true" data-kb-node="${esc(page.id)}">
        <button type="button" class="kb-tree-toggle${hasKids ? "" : " is-empty"}${collapsed ? " is-collapsed" : ""}" data-kb-toggle="${esc(page.id)}" aria-label="折叠/展开">${hasKids ? "▾" : "·"}</button>
        <button type="button" class="kb-tree-link" data-kb-open="${esc(page.id)}">${renderPageIconHtml(page, { size: 14, className: "kb-tree-emoji" })}<span class="kb-tree-title">${esc(page.title || "无标题页面")}</span></button>
        <span class="kb-tree-actions">
          <button type="button" class="kb-tree-act" data-kb-add-child="${esc(page.id)}" title="新建子页面">＋</button>
          <button type="button" class="kb-tree-act" data-kb-node-menu="${esc(page.id)}" title="更多操作">···</button>
        </span>
      </div>
      ${hasKids && !collapsed ? `<div class="kb-tree-children">${renderTreeNodes(page.id, depth + 1)}</div>` : ""}
    </div>`;
  }).join("");
}

function renderFavoritesSection() {
  const favs = knowledgePages().filter((p) => {
    if (!p.data?.favorite) return false;
    if (!kbState.activeKbId) return true;
    const rootId = getRootKbId(p.id);
    return kbState.activeKbId === KB_UNFILED_ID ? !rootId : rootId === kbState.activeKbId;
  });
  if (!favs.length) return "";
  return `<div class="kb-side-section">
    <button type="button" class="kb-side-heading" data-kb-toggle-favs><span>${kbState.favoritesOpen ? "▾" : "▸"} 库内收藏</span><small>${favs.length}</small></button>
    ${kbState.favoritesOpen ? `<div class="kb-fav-list">${favs.map((page) => `<button type="button" class="kb-tree-link kb-fav-item${!kbState.showHome && kbState.activePageId === page.id ? " active" : ""}" data-kb-open="${esc(page.id)}"><span class="kb-tree-emoji">${esc(page.data?.emoji || "📄")}</span><span class="kb-tree-title">${esc(page.title || "无标题页面")}</span></button>`).join("")}</div>` : ""}
  </div>`;
}

function renderTagFilterSection() {
  const tags = allKnowledgeTags();
  if (!tags.length && !kbState.selectedTag) return "";
  return `<div class="kb-side-section">
    <button type="button" class="kb-side-heading" data-kb-toggle-tags><span>${kbState.tagsOpen || kbState.selectedTag ? "▾" : "▸"} 标签索引</span><small>${tags.length}</small></button>
    ${(kbState.tagsOpen || kbState.selectedTag) ? `<div class="kb-tag-filter-list">${tags.map(([tag, count]) => `<button type="button" class="kb-tag-chip${kbState.selectedTag === tag ? " active" : ""}" data-kb-filter-tag="${esc(tag)}">${esc(tag)} <small>${count}</small></button>`).join("")}</div>` : ""}
  </div>`;
}

const KB_DOC_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`;
const KB_PIN_SVG_FILLED = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
const KB_PIN_SVG_OUTLINE = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
const KB_MORE_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`;
const KB_GRID_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
const KB_LIST_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`;
const KB_TRASH_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
const KB_GRIP_SVG = `<svg width="12" height="14" viewBox="0 0 12 16" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="3" r="1.2"/><circle cx="8.5" cy="3" r="1.2"/><circle cx="3.5" cy="8" r="1.2"/><circle cx="8.5" cy="8" r="1.2"/><circle cx="3.5" cy="13" r="1.2"/><circle cx="8.5" cy="13" r="1.2"/></svg>`;
const KB_PLUS_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
const KB_EDIT_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const KB_INFO_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
const KB_TAB_SEARCH_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
const KB_TAB_READ_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`;
const KB_TAB_STAR_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
const KB_TAB_STAR_FILLED_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
const KB_TAB_SPLIT_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`;
const KB_HOME_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`;
const KB_CLOCK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`;
const KB_BOOK_HERO_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="7" x2="16" y2="7"/><line x1="9" y1="11" x2="14" y2="11"/></svg>`;

function toggleKnowledgeBasePin(kb) {
  if (!kb) return;
  const pinned = Boolean(kb.data?.isPinned ?? kb.data?.pinned);
  const nextPinned = !pinned;
  // 严格解耦：置顶状态与 groupId 互不覆盖，且保留 sortOrder 以便取消置顶后自动归位
  kb.data = { ...(kb.data || {}), isPinned: nextPinned, pinned: nextPinned };
  saveKnowledgeMetaChanges([kb]);
  kbCtx.render();
  kbCtx.showToast(nextPinned ? "已置顶知识库" : "已取消置顶");
}

function renderKbBaseCard(kb, docsByKb, { showPinBadge = false } = {}) {
  const kbDocs = docsByKb.get(kb.id) || [];
  const docCount = kbDocs.length;
  const previewDocs = kbDocs.slice(0, 2);
  const pinned = Boolean(kb.data?.isPinned ?? kb.data?.pinned);
  const desc = (kb.data?.description || "").trim();
  return `<div class="kb-base-card${pinned ? " is-pinned" : ""}" role="button" tabindex="0" data-kb-base-id="${esc(kb.id)}" data-kb-enter-kb="${esc(kb.id)}">
    <div class="kb-base-card-actions">
      <button type="button" class="kb-base-pin-btn${pinned ? " is-pinned" : ""}" data-kb-base-pin="${esc(kb.id)}" title="${pinned ? "取消置顶" : "置顶知识库"}" aria-label="${pinned ? "取消置顶" : "置顶知识库"}">${pinned ? KB_PIN_SVG_FILLED : KB_PIN_SVG_OUTLINE}</button>
      <button type="button" class="kb-base-more-btn" data-kb-base-menu="${esc(kb.id)}" title="知识库操作" aria-label="知识库操作">${KB_MORE_SVG}</button>
    </div>
    <div class="kb-base-card-top">
      ${renderPageIconHtml(kb, { size: 22, fallback: "▤", className: "kb-base-icon" })}
      <span class="kb-base-title">${esc(kb.title || "未命名知识库")}</span>
      ${showPinBadge && pinned ? `<span class="kb-pin-badge">置顶</span>` : ""}
    </div>
    ${desc ? `<p class="kb-base-desc">${esc(desc)}</p>` : ""}
    ${previewDocs.length ? `<div class="kb-base-docs">${previewDocs.map((doc) => `<button type="button" class="kb-base-doc-row" data-kb-open="${esc(doc.id)}">
      <span class="kb-base-doc-left">${KB_DOC_ICON_SVG}<span class="kb-base-doc-title">${esc(doc.title || "无标题页面")}</span></span>
      <span class="kb-base-doc-date">${esc(kbCtx.shortDate(doc.data?.updatedAt ?? doc.updatedAt))}</span>
    </button>`).join("")}</div>` : ""}
    <div class="kb-base-meta"><span>共 ${docCount} 篇文档</span></div>
  </div>`;
}

function renderKbBaseListHeader() {
  return `<div class="kb-base-list-head" role="row">
    <div class="kb-base-list-th kb-col-name">知识库名称</div>
    <div class="kb-base-list-th kb-col-doc">最近更新文档</div>
    <div class="kb-base-list-th kb-col-count">文档数</div>
    <div class="kb-base-list-th kb-col-date">更新时间</div>
    <div class="kb-base-list-th kb-col-actions" aria-hidden="true"></div>
  </div>`;
}

function renderKbBaseListRow(kb, docsByKb, { showPinBadge = false } = {}) {
  const kbDocs = docsByKb.get(kb.id) || [];
  const docCount = kbDocs.length;
  const latestDoc = kbDocs[0] || null;
  const pinned = Boolean(kb.data?.isPinned ?? kb.data?.pinned);
  const desc = (kb.data?.description || "").trim();
  const updatedVal = kb.data?.updatedAt ?? kb.updatedAt;
  const updatedLabel = kbCtx.shortDate(updatedVal);
  return `<div class="kb-base-row${pinned ? " is-pinned" : ""}" role="button" tabindex="0" data-kb-base-id="${esc(kb.id)}" data-kb-enter-kb="${esc(kb.id)}">
    <div class="kb-col-name">
      <span class="kb-base-row-title-wrap"${desc ? ` data-kb-desc="${esc(desc)}"` : ""}>
        ${renderPageIconHtml(kb, { size: 18, fallback: "▤", className: "kb-base-row-icon" })}
        <span class="kb-base-row-text">
          <span class="kb-base-row-title-line">
            <span class="kb-base-row-name">${esc(kb.title || "未命名知识库")}</span>
            ${showPinBadge && pinned ? `<span class="kb-pin-badge">置顶</span>` : ""}
          </span>
          <span class="kb-base-row-sub">更新于 ${esc(updatedLabel)}</span>
        </span>
      </span>
    </div>
    <div class="kb-col-doc">
      ${latestDoc
        ? `<button type="button" class="kb-base-row-doc" data-kb-open="${esc(latestDoc.id)}">${KB_DOC_ICON_SVG}<span class="kb-base-row-doc-title">${esc(latestDoc.title || "无标题页面")}</span></button>`
        : `<span class="kb-base-row-empty">—</span>`}
    </div>
    <div class="kb-col-count">${docCount} 篇</div>
    <div class="kb-col-date">${esc(updatedLabel)}</div>
    <div class="kb-col-actions">
      <button type="button" class="kb-base-pin-btn${pinned ? " is-pinned" : ""}" data-kb-base-pin="${esc(kb.id)}" title="${pinned ? "取消置顶" : "置顶知识库"}" aria-label="${pinned ? "取消置顶" : "置顶知识库"}">${pinned ? KB_PIN_SVG_FILLED : KB_PIN_SVG_OUTLINE}</button>
      <button type="button" class="kb-base-more-btn kb-row-more-btn" data-kb-base-menu="${esc(kb.id)}" title="知识库操作" aria-label="知识库操作">${KB_MORE_SVG}</button>
    </div>
  </div>`;
}

function renderRecentDocIcon(page) {
  const icon = page?.data?.icon;
  const emoji = page?.data?.emoji;
  if ((icon?.type === "lucide" && icon.name) || (icon?.type === "image" && icon.src) || (emoji && emoji !== "📄")) {
    return renderPageIconHtml(page, { size: 13, className: "kb-recent-doc-icon" });
  }
  return `<span class="kb-recent-doc-icon is-svg">${KB_DOC_ICON_SVG}</span>`;
}

function renderRecentByTime(recentEntries, nowMs) {
  const buckets = [
    { key: "today", label: "今天", items: [] },
    { key: "yesterday", label: "昨天", items: [] },
    { key: "earlier", label: "更早", items: [] }
  ];
  for (const entry of recentEntries) {
    const bKey = getDayBucket(entry.timeMs, nowMs);
    const bucket = buckets.find((b) => b.key === bKey) || buckets[2];
    bucket.items.push(entry);
  }
  return `<div class="kb-recent-time-groups">${buckets.filter((b) => b.items.length).map((bucket) => `<section class="kb-recent-time-section">
    <div class="kb-recent-section-title">${bucket.label}</div>
    <div class="kb-recent-list">${bucket.items.map(({ page, timeMs }) => {
      const rootKbId = getRootKbId(page.id);
      const rootKb = rootKbId ? findPage(rootKbId) : null;
      const kbName = rootKb?.title || "待归档";
      return `<button type="button" class="kb-recent-item" data-kb-open="${esc(page.id)}">
        <div class="kb-recent-row-top">
          <span class="kb-recent-title">${renderRecentDocIcon(page)}<strong>${esc(page.title || "无标题页面")}</strong></span>
          <span class="kb-recent-date">${esc(formatRecentAccessTime(timeMs, nowMs))}</span>
        </div>
        <div class="kb-recent-crumb">${esc(kbName)}</div>
      </button>`;
    }).join("")}</div>
  </section>`).join("")}</div>`;
}

function renderRecentByKb(recentEntries, nowMs) {
  const groupMap = new Map();
  for (const { page, timeMs } of recentEntries) {
    const rootKbId = getRootKbId(page.id);
    const rootKb = rootKbId ? findPage(rootKbId) : null;
    const key = rootKb ? rootKb.id : "__orphan__";
    let grp = groupMap.get(key);
    if (!grp) {
      grp = { key, kb: rootKb, latestTimeMs: timeMs, docs: [] };
      groupMap.set(key, grp);
    }
    if (timeMs > grp.latestTimeMs) grp.latestTimeMs = timeMs;
    grp.docs.push({ page, timeMs });
  }
  const groups = [...groupMap.values()].sort((a, b) => b.latestTimeMs - a.latestTimeMs);
  const maxVisible = 4;

  return `<div class="kb-recent-kb-groups">${groups.map((grp) => {
    const isCollapsed = kbState.recentKbCollapsed.has(grp.key);
    const isExpanded = kbState.recentKbExpanded.has(grp.key);
    const hasOverflow = grp.docs.length > maxVisible;
    const visibleDocs = hasOverflow && !isExpanded ? grp.docs.slice(0, maxVisible) : grp.docs;
    const hiddenCount = grp.docs.length - maxVisible;
    return `<section class="kb-recent-kb-group${isCollapsed ? " is-collapsed" : ""}">
      <div class="kb-recent-kb-head">
        <button type="button" class="kb-recent-kb-toggle" data-kb-recent-group-toggle="${esc(grp.key)}" aria-expanded="${isCollapsed ? "false" : "true"}" title="${isCollapsed ? "展开" : "收起"}">${isCollapsed ? "▸" : "▾"}</button>
        ${grp.kb
          ? `<button type="button" class="kb-recent-kb-link" data-kb-enter-kb="${esc(grp.kb.id)}" title="${esc(grp.kb.title || "未命名知识库")}">
              ${renderPageIconHtml(grp.kb, { size: 15, fallback: "▤", className: "kb-recent-kb-icon" })}
              <span class="kb-recent-kb-name">${esc(grp.kb.title || "未命名知识库")}</span>
            </button>`
          : `<button type="button" class="kb-recent-kb-link" data-kb-enter-unfiled title="查看待归档文档"><span class="kb-recent-kb-icon" aria-hidden="true">📥</span><span class="kb-recent-kb-name">待归档</span></button>`}
        <span class="kb-recent-date">${esc(formatRecentAccessTime(grp.latestTimeMs, nowMs))}</span>
      </div>
      ${isCollapsed ? "" : `<div class="kb-recent-kb-body">
        ${visibleDocs.map(({ page, timeMs }) => `<button type="button" class="kb-recent-kb-doc" data-kb-open="${esc(page.id)}">
          <span class="kb-recent-kb-doc-left">${renderRecentDocIcon(page)}<span class="kb-recent-kb-doc-title">${esc(page.title || "无标题页面")}</span></span>
          <span class="kb-recent-date">${esc(formatRecentAccessTime(timeMs, nowMs))}</span>
        </button>`).join("")}
        ${hasOverflow ? `<button type="button" class="kb-recent-kb-more" data-kb-recent-kb-more="${esc(grp.key)}">${isExpanded ? "收起 ▴" : `展开其余 ${hiddenCount} 篇 ▾`}</button>` : ""}
      </div>`}
    </section>`;
  }).join("")}</div>`;
}

function partitionDashboardBases(bases, groups, { mobilePinnedScope = false } = {}) {
  const validGroupIds = new Set(groups.map((g) => g.id));
  const pinned = [];
  const ungrouped = [];
  const byGroup = new Map(groups.map((g) => [g.id, []]));
  for (const kb of bases) {
    const isPinned = Boolean(kb.data?.isPinned ?? kb.data?.pinned);
    const hasGroup = Boolean(kb.data?.groupId && validGroupIds.has(kb.data.groupId));
    if (mobilePinnedScope) {
      // 移动端置顶规则：已分组置顶留在原分组内顶部（带置顶徽章）；未分组置顶独立凌驾于所有分组之上
      if (hasGroup) {
        byGroup.get(kb.data.groupId).push(kb);
      } else if (isPinned) {
        pinned.push(kb);
      } else {
        ungrouped.push(kb);
      }
    } else if (isPinned) {
      pinned.push(kb);
    } else if (hasGroup) {
      byGroup.get(kb.data.groupId).push(kb);
    } else {
      ungrouped.push(kb);
    }
  }
  return { pinned, byGroup, ungrouped };
}

function getDashboardBucketKbs(bucketKey, sortMode = kbState.sortMode) {
  const groups = knowledgeGroups();
  const bases = knowledgeBases(sortMode);
  const { pinned, byGroup, ungrouped } = partitionDashboardBases(bases, groups);
  if (bucketKey === "__pinned__") return pinned;
  if (bucketKey === "__ungrouped__") return ungrouped;
  return byGroup.get(bucketKey) || [];
}

function renderLobbyItemsContainer(items, docsByKb, isListView, emptyText = "", { showPinBadge = false } = {}) {
  if (!items.length) {
    return emptyText ? `<div class="kb-group-empty">${esc(emptyText)}</div>` : "";
  }
  return isListView
    ? `<div class="kb-bases-list">${items.map((kb) => renderKbBaseListRow(kb, docsByKb, { showPinBadge })).join("")}</div>`
    : `<div class="kb-bases-grid">${items.map((kb) => renderKbBaseCard(kb, docsByKb, { showPinBadge })).join("")}</div>`;
}

function renderInlineGroupCreateRow() {
  if (!kbState.creatingGroupInline) return "";
  return `<div class="kb-group-inline-create" id="kb-group-inline-create">
    <span class="kb-group-inline-caret" aria-hidden="true">▾</span>
    <input type="text" id="kb-inline-group-input" class="kb-group-inline-input" maxlength="40" placeholder="输入分组名称…" autocomplete="off" />
    <div class="kb-group-inline-btns">
      <button type="button" class="kb-group-inline-ok" data-kb-inline-group-confirm>创建</button>
      <button type="button" class="kb-group-inline-cancel" data-kb-inline-group-cancel>取消</button>
    </div>
  </div>`;
}

function renderDashboardBody(bases, allGroups, docsByKb, isListView, q, { isMobile = false } = {}) {
  const hasGroups = allGroups.length > 0;
  const isSearching = Boolean(q);
  const { pinned, byGroup, ungrouped } = partitionDashboardBases(bases, allGroups, { mobilePinnedScope: isMobile });
  const itemOpts = { showPinBadge: isMobile };

  if (!hasGroups) {
    const inlineRow = renderInlineGroupCreateRow();
    if (!bases.length) {
      return `${inlineRow}<div class="empty-state"><div class="empty-illustration">▤</div><h3>${isSearching ? "没有找到匹配的知识库" : "还没有知识库"}</h3><p>${isSearching ? "试试更换搜索关键词，或搜索全部文档。" : "点击「＋ 新建知识库」创建你的第一个知识库。"}</p>${isSearching ? `<button type="button" class="button quiet" data-clear-search>清空搜索</button>` : `<button type="button" class="button primary" data-kb-new-base>＋ 新建知识库</button>`}</div>`;
    }
    const listHead = isListView ? renderKbBaseListHeader() : "";
    if (isMobile) {
      const merged = [...pinned, ...ungrouped];
      return `${inlineRow}<div class="kb-lobby-sections${isListView ? " is-list-view" : " is-grid-view"}"><section class="kb-group-section is-flat-ungrouped" data-kb-group-key="__ungrouped__"><div class="kb-group-body">${renderLobbyItemsContainer(merged, docsByKb, isListView, "", itemOpts)}</div></section></div>`;
    }
    const pinnedBlock = pinned.length
      ? `<section class="kb-group-section is-pinned-lite" data-kb-group-key="__pinned__">
          <div class="kb-pinned-lite-head" data-kb-group-header="__pinned__">置顶 <span class="kb-group-count">(${pinned.length})</span></div>
          <div class="kb-group-body">${renderLobbyItemsContainer(pinned, docsByKb, isListView, "", itemOpts)}</div>
        </section>`
      : "";
    const unpinnedBlock = ungrouped.length
      ? `<section class="kb-group-section is-flat-ungrouped" data-kb-group-key="__ungrouped__">
          <div class="kb-group-body">${renderLobbyItemsContainer(ungrouped, docsByKb, isListView, "", itemOpts)}</div>
        </section>`
      : "";
    return `${inlineRow}<div class="kb-lobby-sections${isListView ? " is-list-view" : " is-grid-view"}">${listHead}${pinnedBlock}${unpinnedBlock}</div>`;
  }

  if (isSearching && !bases.length) {
    return `<div class="empty-state"><div class="empty-illustration">▤</div><h3>没有找到匹配的知识库</h3><p>试试更换搜索关键词，或搜索全部文档。</p><button type="button" class="button quiet" data-clear-search>清空搜索</button></div>`;
  }

  const listHead = isListView && (bases.length > 0 || allGroups.length > 0) ? renderKbBaseListHeader() : "";
  const pinnedCollapsed = !isSearching && isKnowledgeGroupCollapsed("__pinned__");
  const pinnedSection = pinned.length
    ? (isMobile
      ? `<section class="kb-group-section is-mobile-top-pinned" data-kb-group-key="__pinned__">
          <div class="kb-group-body">${renderLobbyItemsContainer(pinned, docsByKb, isListView, "", itemOpts)}</div>
        </section>`
      : `<section class="kb-group-section is-pinned-section${pinnedCollapsed ? " is-collapsed" : ""}" data-kb-group-key="__pinned__">
          <div class="kb-group-header" data-kb-group-header="__pinned__">
            <div class="kb-group-header-left">
              <button type="button" class="kb-group-toggle" data-kb-group-toggle="__pinned__" aria-expanded="${pinnedCollapsed ? "false" : "true"}" title="${pinnedCollapsed ? "展开分组" : "折叠分组"}">${pinnedCollapsed ? "▸" : "▾"}</button>
              <button type="button" class="kb-group-title-btn" data-kb-group-toggle="__pinned__"><span class="kb-group-name">置顶与常用</span><span class="kb-group-count">(${pinned.length})</span></button>
            </div>
          </div>
          <div class="kb-group-body">${renderLobbyItemsContainer(pinned, docsByKb, isListView, "", itemOpts)}</div>
        </section>`)
    : "";

  const customGroupSections = allGroups.map((group) => {
    const items = byGroup.get(group.id) || [];
    if (isSearching && !items.length) return "";
    const isCollapsed = !isSearching && group.isCollapsed;
    const isRenaming = kbState.renamingGroupId === group.id;
    return `<section class="kb-group-section is-custom-group${isCollapsed ? " is-collapsed" : ""}${isRenaming ? " is-renaming" : ""}" data-kb-group-key="${esc(group.id)}" data-kb-group-id="${esc(group.id)}">
      <div class="kb-group-header" data-kb-group-header="${esc(group.id)}">
        <div class="kb-group-header-left">
          <button type="button" class="kb-group-drag-handle" data-kb-group-drag="${esc(group.id)}" title="拖拽调整分组顺序" aria-label="拖拽调整分组顺序">${KB_GRIP_SVG}</button>
          <button type="button" class="kb-group-toggle" data-kb-group-toggle="${esc(group.id)}" aria-expanded="${isCollapsed ? "false" : "true"}" title="${isCollapsed ? "展开分组" : "折叠分组"}">${isCollapsed ? "▸" : "▾"}</button>
          ${isRenaming
            ? `<input type="text" id="kb-group-rename-input" class="kb-group-rename-input" maxlength="40" value="${esc(group.name)}" data-kb-group-rename-input="${esc(group.id)}" autocomplete="off" />`
            : `<button type="button" class="kb-group-title-btn" data-kb-group-toggle="${esc(group.id)}"><span class="kb-group-name">${esc(group.name)}</span><span class="kb-group-count">(${items.length})</span></button>`}
        </div>
        <div class="kb-group-actions">
          <button type="button" class="kb-group-act-btn" data-kb-grp-add="${esc(group.id)}" title="在此分组新建知识库" aria-label="在此分组新建知识库">${KB_PLUS_SVG}</button>
          <button type="button" class="kb-group-act-btn" data-kb-grp-rename="${esc(group.id)}" title="重命名分组" aria-label="重命名分组">${KB_EDIT_SVG}</button>
          <button type="button" class="kb-group-act-btn danger" data-kb-grp-delete="${esc(group.id)}" title="解散分组" aria-label="解散分组">${KB_TRASH_SVG}</button>
        </div>
        <button type="button" class="kb-group-mobile-more-btn" data-kb-grp-menu="${esc(group.id)}" title="分组操作" aria-label="分组操作">${KB_MORE_SVG}</button>
      </div>
      <div class="kb-group-body">${renderLobbyItemsContainer(items, docsByKb, isListView, "暂无知识库", itemOpts)}</div>
    </section>`;
  }).join("");

  const ungroupedCollapsed = !isSearching && isKnowledgeGroupCollapsed("__ungrouped__");
  const ungroupedSection = ungrouped.length
    ? `<section class="kb-group-section is-ungrouped-section${ungroupedCollapsed ? " is-collapsed" : ""}" data-kb-group-key="__ungrouped__">
        <div class="kb-group-header" data-kb-group-header="__ungrouped__">
          <div class="kb-group-header-left">
            <button type="button" class="kb-group-toggle" data-kb-group-toggle="__ungrouped__" aria-expanded="${ungroupedCollapsed ? "false" : "true"}" title="${ungroupedCollapsed ? "展开分组" : "折叠分组"}">${ungroupedCollapsed ? "▸" : "▾"}</button>
            <button type="button" class="kb-group-title-btn" data-kb-group-toggle="__ungrouped__"><span class="kb-group-name">未分组</span><span class="kb-group-count">(${ungrouped.length})</span></button>
          </div>
        </div>
        <div class="kb-group-body">${renderLobbyItemsContainer(ungrouped, docsByKb, isListView, "", itemOpts)}</div>
      </section>`
    : "";

  return `<div class="kb-lobby-sections${isListView ? " is-list-view" : " is-grid-view"}">
    ${listHead}
    ${pinnedSection}
    ${renderInlineGroupCreateRow()}
    <div class="kb-groups-list">${customGroupSections}</div>
    ${ungroupedSection}
  </div>`;
}

function renderUnfiledInboxCard(unfiledDocs) {
  if (!unfiledDocs.length) return "";
  const collapsed = isUnfiledSectionCollapsed();
  return `<section class="kb-unfiled-card${collapsed ? " is-collapsed" : ""}" aria-label="待归档文档">
    <div class="kb-unfiled-head">
      <button type="button" class="kb-unfiled-toggle" data-kb-unfiled-toggle aria-expanded="${collapsed ? "false" : "true"}">
        <span class="kb-unfiled-ico" aria-hidden="true">📥</span>
        <span class="kb-unfiled-title">待归档 <span class="kb-unfiled-count">(${unfiledDocs.length})</span></span>
        <span class="kb-unfiled-sub">暂未放入知识库</span>
        <span class="kb-unfiled-caret" aria-hidden="true">${collapsed ? "▸" : "▾"}</span>
      </button>
    </div>
    ${collapsed ? "" : `<div class="kb-unfiled-list">
      ${unfiledDocs.map((doc) => `<div class="kb-unfiled-row" data-kb-unfiled-doc="${esc(doc.id)}">
        <button type="button" class="kb-unfiled-row-open" data-kb-open="${esc(doc.id)}">
          ${renderPageIconHtml(doc, { size: 15, fallback: "📝", className: "kb-unfiled-doc-ico" })}
          <span class="kb-unfiled-doc-title">${esc(doc.title || "无标题页面")}</span>
          <span class="kb-unfiled-doc-date">${esc(kbCtx.shortDate(doc.data?.updatedAt ?? doc.updatedAt))}</span>
        </button>
        <div class="kb-unfiled-row-actions">
          <button type="button" class="kb-unfiled-move-btn" data-kb-archive-doc="${esc(doc.id)}" aria-haspopup="menu">移入知识库 ▾</button>
          <button type="button" class="kb-unfiled-trash-btn" data-kb-unfiled-trash="${esc(doc.id)}" title="移入回收站" aria-label="移入回收站">${KB_TRASH_SVG}</button>
        </div>
      </div>`).join("")}
    </div>`}
  </section>`;
}

function renderDashboard() {
  const q = (kbCtx.getSearchQuery?.() ?? kbState.homeSearchQuery ?? "").trim().toLowerCase();
  const allGroups = knowledgeGroups();
  const allBases = knowledgeBases();
  const allUnfiledDocs = unfiledRootDocs();
  const unfiledDocs = q
    ? allUnfiledDocs.filter((d) => `${d.title} ${d.content} ${(d.tags || []).join(" ")}`.toLowerCase().includes(q))
    : allUnfiledDocs;
  const bases = q
    ? allBases.filter((kb) => `${kb.title} ${kb.data?.description || ""} ${kb.content}`.toLowerCase().includes(q))
    : allBases;

  const docsByKb = new Map();
  for (const doc of knowledgeDocs()) {
    const rootId = getRootKbId(doc.id);
    if (!rootId) continue;
    let list = docsByKb.get(rootId);
    if (!list) {
      list = [];
      docsByKb.set(rootId, list);
    }
    list.push(doc);
  }
  for (const list of docsByKb.values()) {
    list.sort((a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0));
  }

  const recentPool = q
    ? knowledgeDocs()
      .filter((p) => `${p.title} ${p.content} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q))
      .sort((a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0))
      .slice(0, 30)
      .map((page) => ({ page, timeMs: toTimestampMs(page.data?.updatedAt ?? page.updatedAt, 0) }))
    : getRecentAccessEntries(30);
  const tagFiltered = kbState.selectedTag
    ? knowledgeDocs()
      .filter((p) => (p.tags || []).includes(kbState.selectedTag))
      .sort((a, b) => toTimestampMs(b.data?.updatedAt ?? b.updatedAt, 0) - toTimestampMs(a.data?.updatedAt ?? a.updatedAt, 0))
      .slice(0, 30)
      .map((page) => ({ page, timeMs: toTimestampMs(page.data?.updatedAt ?? page.updatedAt, 0) }))
    : null;
  const recentEntries = tagFiltered || recentPool;
  const trashCount = getLobbyTrashCount();
  const isMobile = KB_MOBILE_HOME_MQ.matches;
  const isListView = (isMobile ? kbState.mobileViewMode : kbState.viewMode) === "list";
  const activeMobileTab = kbState.mobileHomeTab === "recent" ? "recent" : "kbs";
  const nowMs = Date.now();

  return `<div class="kb-home-shell is-mobile-tab-${activeMobileTab}">
    <div class="kb-home-mobile-tabs" role="tablist" aria-label="知识库首页视图">
      <div class="kb-home-mobile-tabs-track">
        <button type="button" role="tab" class="kb-home-mobile-tab${activeMobileTab === "kbs" ? " active" : ""}" data-kb-mobile-home-tab="kbs" aria-selected="${activeMobileTab === "kbs" ? "true" : "false"}"><span>全部知识库</span><span class="kb-home-mobile-tab-cnt">${allBases.length}</span></button>
        <button type="button" role="tab" class="kb-home-mobile-tab${activeMobileTab === "recent" ? " active" : ""}" data-kb-mobile-home-tab="recent" aria-selected="${activeMobileTab === "recent" ? "true" : "false"}"><span>最近访问</span><span class="kb-home-mobile-tab-cnt">${recentEntries.length}</span></button>
      </div>
    </div>
    <section class="kb-home-main">
      <div class="kb-home-main-scroll">
        <div class="kb-dashboard-head">
          <div class="kb-dashboard-title-group">
            <h2>全部知识库</h2>
            <p class="kb-dashboard-sub">知识库 ${allBases.length}${allGroups.length ? ` · ${allGroups.length} 个分组` : ""}</p>
          </div>
          <div class="kb-dashboard-actions">
            <select id="kb-sort-select" class="kb-sort-select" aria-label="知识库排序方式">
              <option value="updated"${kbState.sortMode === "updated" ? " selected" : ""}>按更新时间</option>
              <option value="name"${kbState.sortMode === "name" ? " selected" : ""}>按名称</option>
              <option value="custom"${kbState.sortMode === "custom" ? " selected" : ""}>自定义排序</option>
            </select>
            <div class="kb-view-switch" role="group" aria-label="视图切换">
              <button type="button" class="kb-view-btn${!isListView ? " active" : ""}" data-kb-view-mode="grid" aria-pressed="${!isListView ? "true" : "false"}" title="卡片视图">${KB_GRID_SVG}</button>
              <button type="button" class="kb-view-btn${isListView ? " active" : ""}" data-kb-view-mode="list" aria-pressed="${isListView ? "true" : "false"}" title="列表视图">${KB_LIST_SVG}</button>
            </div>
            <button type="button" class="button kb-btn-secondary" data-kb-new-group>＋ 新建分组</button>
            <button type="button" class="button kb-btn-outline" data-kb-open-trash>${KB_TRASH_SVG}<span>回收站 (${trashCount})</span></button>
            <button type="button" class="button primary kb-btn-primary" data-kb-new-base>＋ 新建知识库</button>
          </div>
        </div>

        ${renderUnfiledInboxCard(unfiledDocs)}
        ${renderDashboardBody(bases, allGroups, docsByKb, isListView, q, { isMobile })}
      </div>
    </section>

    <aside class="kb-home-aside">
      <div class="kb-home-aside-scroll">
        <div class="kb-home-aside-top">
          <div class="kb-home-aside-head">
            <h3>${tagFiltered ? `标签：${esc(kbState.selectedTag)}` : (q ? "匹配的文档" : "最近访问")}<span class="kb-home-aside-count">${recentEntries.length}</span></h3>
            <div class="kb-home-aside-meta">
              ${tagFiltered ? `<button type="button" class="kb-aside-clear" data-kb-clear-tag>清除</button>` : ""}
            </div>
          </div>
          <div class="kb-recent-mode-switch" role="tablist" aria-label="最近访问模式">
            <button type="button" role="tab" class="kb-recent-mode-btn${kbState.recentMode !== "kb" ? " active" : ""}" data-kb-recent-mode="time" aria-selected="${kbState.recentMode !== "kb" ? "true" : "false"}">按时间</button>
            <button type="button" role="tab" class="kb-recent-mode-btn${kbState.recentMode === "kb" ? " active" : ""}" data-kb-recent-mode="kb" aria-selected="${kbState.recentMode === "kb" ? "true" : "false"}">按库</button>
          </div>
        </div>
        ${recentEntries.length
          ? (kbState.recentMode === "kb" ? renderRecentByKb(recentEntries, nowMs) : renderRecentByTime(recentEntries, nowMs))
          : `<div class="kb-tree-empty">暂无最近访问记录</div>`}
      </div>
    </aside>
  </div>`;
}

const HEADING_LEVEL = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

function getBlockSubtreeRange(blocks, idx) {
  if (idx < 0 || idx >= blocks.length) return [idx, idx];
  const root = blocks[idx];
  const headingLvl = HEADING_LEVEL[root.type] || 0;
  if (headingLvl > 0) {
    let end = idx;
    for (let j = idx + 1; j < blocks.length; j += 1) {
      const nextLvl = HEADING_LEVEL[blocks[j].type] || 0;
      if (nextLvl > 0 && nextLvl <= headingLvl) break;
      if (nextLvl === 0 && blocks[j].outOfHeading) break;
      end = j;
    }
    return [idx, end];
  }
  if (root.type === "toggle") {
    const baseIndent = root.indent || 0;
    let end = idx;
    for (let j = idx + 1; j < blocks.length; j += 1) {
      if (HEADING_LEVEL[blocks[j].type] || (blocks[j].indent || 0) <= baseIndent) break;
      end = j;
    }
    return [idx, end];
  }
  return [idx, idx];
}

function findEnclosingHeadingIdx(blocks, idx) {
  if (idx <= 0 || idx >= blocks.length) return -1;
  if (HEADING_LEVEL[blocks[idx].type] || blocks[idx].outOfHeading) return -1;
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (HEADING_LEVEL[blocks[i].type]) return i;
    if (blocks[i].outOfHeading) return -1;
  }
  return -1;
}

function cloneBlockDeep(block) {
  if (isAtomBlockType(block?.type)) return cloneAtomBlockDeep(block);
  const copy = JSON.parse(JSON.stringify(block || {}));
  normalizeToggle(copy);
  copy.id = crypto.randomUUID();
  if (copy.type === "cardRow" && Array.isArray(copy.columns)) {
    copy.columns.forEach(refreshClonedCardIds);
  } else if (copy.type === "card") {
    if (copy.webLink && typeof copy.webLink === "object") {
      copy.webLink.id = crypto.randomUUID();
    }
    if (Array.isArray(copy.navItems)) {
      copy.navItems.forEach((item) => {
        if (item && typeof item === "object") item.id = crypto.randomUUID();
      });
    }
  }
  return copy;
}

function cloneBlockSubtree(blocks, idx) {
  const [start, end] = getBlockSubtreeRange(blocks, idx);
  return { start, end, cloned: blocks.slice(start, end + 1).map(cloneBlockDeep) };
}

function blocksToMarkdown(blocksSlice = []) {
  return blocksSlice.map((b) => {
    const pad = "  ".repeat(Math.max(0, b.indent || 0));
    if (isAtomBlockType(b.type)) return atomBlockToMarkdown(b, pad);
    const txt = (b.text || stripHtmlText(b.html || "") || "").trim();
    if (b.type === "h1") return `# ${txt}`;
    if (b.type === "h2") return `## ${txt}`;
    if (b.type === "h3") return `### ${txt}`;
    if (b.type === "h4") return `#### ${txt}`;
    if (b.type === "h5") return `##### ${txt}`;
    if (b.type === "h6") return `###### ${txt}`;
    if (b.type === "ul") return `${pad}- ${txt}`;
    if (b.type === "ol") return `${pad}1. ${txt}`;
    if (b.type === "todo") return `${pad}- [${b.checked ? "x" : " "}] ${txt}`;
    if (b.type === "quote") return `${pad}> ${txt}`;
    if (b.type === "callout") return `${pad}> ${b.emoji || "💡"} ${txt}`;
    if (b.type === "toggle") {
      const title = stripHtmlText(b.html || "");
      const detail = b.detail ?? b.text ?? "";
      return [`${pad}- ${b.open === false ? "▸" : "▾"} ${title}`,
        ...(detail ? detail.split("\n").map((line) => `${pad}  ${line}`) : [])].join("\n");
    }
    if (b.type === "divider") return `${pad}---`;
    if (b.type === "code") return `${pad}\`\`\`${b.lang || ""}\n${b.text || ""}\n${pad}\`\`\``;
    if (b.type === "table") {
      const rows = Array.isArray(b.rows) ? b.rows : [];
      return rows.map((r, i) => `| ${r.join(" | ")} |${i === 0 ? `\n| ${r.map(() => "---").join(" | ")} |` : ""}`).join("\n");
    }
    return `${pad}${txt}`;
  }).join("\n");
}

function serializeBlockFragment(block, innerHtmlOverride = null) {
  const inner = innerHtmlOverride !== null ? sanitizeInlineHtml(innerHtmlOverride) : sanitizeInlineHtml(block.html || "");
  const indentAttr = block.indent ? ` data-indent="${Math.min(4, block.indent)}"` : "";
  if (HEADING_LEVEL[block.type]) {
    return `<${block.type} data-kb-type="${block.type}"${indentAttr}>${inner}</${block.type}>`;
  }
  if (block.type === "ul") return `<ul data-kb-type="ul"${indentAttr}><li>${inner}</li></ul>`;
  if (block.type === "ol") return `<ol data-kb-type="ol"${indentAttr}><li>${inner}</li></ol>`;
  if (block.type === "todo") return `<ul data-kb-type="todo" data-checked="${block.checked ? "true" : "false"}"${indentAttr}><li>${inner}</li></ul>`;
  if (block.type === "quote") return `<blockquote data-kb-type="quote"${indentAttr}>${inner}</blockquote>`;
  if (block.type === "callout") return `<div data-kb-type="callout" data-emoji="${esc(block.emoji || "💡")}"${indentAttr}>${inner}</div>`;
  if (block.type === "toggle") return `<div data-kb-type="toggle" data-kb-detail="${esc(block.detail ?? block.text ?? "")}" data-kb-expanded="${block.open !== false}"${indentAttr}>${inner}</div>`;
  if (block.type === "code") return `<pre data-kb-type="code" data-lang="${esc(block.lang || "text")}"><code>${esc(block.text || "")}</code></pre>`;
  if (block.type === "table") {
    const rows = Array.isArray(block.rows) && block.rows.length ? block.rows : [["列 1", "列 2"], ["", ""]];
    return `<table data-kb-type="table"><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  if (block.type === "divider") return `<hr data-kb-type="divider">`;
  if (block.type === "image") return block.url ? `<img data-kb-type="image" src="${esc(block.url)}" alt="${esc(block.text || "")}">` : "";
  return `<p data-kb-type="paragraph"${indentAttr}>${inner}</p>`;
}

function serializeBlocksClipboardPayload(blocksSlice = []) {
  const json = JSON.stringify(blocksSlice);
  const html = `<div data-kb-clipboard="1" data-kb-blocks="${esc(json)}">${blocksSlice.map((b) => serializeBlockFragment(b, b.type === "toggle" ? b.html || "" : b.html || esc(b.text || ""))).join("")}</div>`;
  const text = blocksToMarkdown(blocksSlice);
  return { html, text, json };
}

async function writeBlocksToClipboard(blocksSlice = []) {
  const payload = serializeBlocksClipboardPayload(blocksSlice);
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([payload.html], { type: "text/html" }),
          "text/plain": new Blob([payload.text], { type: "text/plain" })
        })
      ]);
      return true;
    }
  } catch { /* fallback below */ }
  await navigator.clipboard?.writeText?.(payload.text);
  return true;
}

function renderBlocksListMarkup(blocks, rangeStart = 0, rangeEnd = blocks.length - 1) {
  const out = [];
  for (let i = rangeStart; i <= rangeEnd; i += 1) {
    const block = blocks[i];
    const level = HEADING_LEVEL[block.type] || 0;
    if (level > 0) {
      const [, subEnd] = getBlockSubtreeRange(blocks, i);
      const cappedEnd = Math.min(rangeEnd, subEnd);
      const hiddenCount = Math.max(0, cappedEnd - i);
      out.push(renderBlockMarkup(block, i, blocks, block.collapsed ? hiddenCount : 0));
      if (hiddenCount > 0 && !block.collapsed) {
        out.push(`<div class="kb-heading-children" data-kb-heading-children="${esc(block.id)}">${renderBlocksListMarkup(blocks, i + 1, cappedEnd)}</div>`);
      }
      i = cappedEnd;
    } else {
      out.push(renderBlockMarkup(block, i, blocks, 0));
    }
  }
  return out.join("");
}

function renderBlockMarkup(block, index, blocks, hiddenCount = 0) {
  const indentStyle = block.indent ? `style="margin-left:${Math.min(4, block.indent) * 24}px"` : "";
  const placeholderMap = {
    h1: "一级标题",
    h2: "二级标题",
    h3: "三级标题",
    h4: "四级标题",
    h5: "五级标题",
    h6: "六级标题",
    quote: "输入引用内容…",
    callout: "输入提示重点…",
    toggle: "折叠标题…",
    paragraph: ""
  };
  const isReadMode = Boolean(kbState.readMode);
  const editableAttr = isReadMode ? "false" : "true";
  let body = "";
  if (isAtomBlockType(block.type)) {
    body = renderAtomBlockMarkup(block, {
      readMode: isReadMode,
      selectedAtomId: kbState.selectedAtomId
    });
  } else if (block.type === "card" || block.type === "cardRow" || block.type === "callout") {
    const cardBlock = block.type === "callout"
      ? { ...createCardData("info", { id: block.id, icon: block.emoji || "💡", showIcon: true, showTitle: false, bodyHtml: block.html || "", summary: block.text || "" }), type: "card" }
      : block;
    body = renderCardBlockMarkup(cardBlock, {
      readMode: isReadMode,
      selectedCardId: kbState.selectedCardId,
      resolveLinked: (entryId) => {
        const entry = kbCtx.getEntries().find((e) => e.id === entryId && !e.data?.trashedAt);
        if (!entry) return null;
        if (entry.kind === "knowledge") {
          const descCount = countKbDescendants(entry.id);
          const cover = entry.data?.cover && /^(https?:\/\/|data:image\/)/i.test(entry.data.cover) ? entry.data.cover : "";
          return {
            id: entry.id,
            kind: "knowledge",
            page: entry,
            title: entry.title || "无标题页面",
            summary: blocksToPlainText(ensureKnowledgeBlocks(entry)).slice(0, 120),
            coverUrl: cover,
            crumb: formatCommandBreadcrumb(entry, null),
            meta: `${descCount ? `共 ${descCount + 1} 篇 · ` : ""}${kbCtx.shortDate(entry.updatedAt)}`
          };
        }
        return {
          id: entry.id,
          kind: "notes",
          title: entry.title || "小记",
          summary: (entry.content || "").slice(0, 120),
          coverUrl: "",
          crumb: `小记 · ${kbCtx.shortDate(entry.updatedAt)}`,
          meta: kbCtx.shortDate(entry.updatedAt)
        };
      }
    });
  } else if (block.type === "divider") {
    body = `<div class="kb-divider-line" tabindex="0" data-kb-block-focus="${esc(block.id)}"></div>`;
  } else if (block.type === "code") {
    body = `<div class="kb-code-block">
      <div class="kb-code-head" contenteditable="false">
        <select class="kb-code-lang" data-kb-code-lang="${esc(block.id)}" aria-label="代码语言"${isReadMode ? " disabled" : ""}>
          ${["text", "javascript", "typescript", "python", "html", "css", "sql", "json", "bash"].map((l) => `<option value="${l}"${block.lang === l ? " selected" : ""}>${l}</option>`).join("")}
        </select>
        <button type="button" class="kb-code-copy" data-kb-code-copy="${esc(block.id)}">复制</button>
      </div>
      <textarea class="kb-code-input" data-kb-code-input="${esc(block.id)}" rows="${Math.max(2, (block.text || "").split("\n").length)}" placeholder="输入代码…"${isReadMode ? " readonly" : ""}>${esc(block.text || "")}</textarea>
    </div>`;
  } else if (block.type === "table") {
    const rows = Array.isArray(block.rows) && block.rows.length ? block.rows : [["列 1", "列 2"], ["", ""]];
    body = `<div class="kb-table-wrap">
      <table class="kb-table">
        <tbody>
          ${rows.map((row, rIdx) => `<tr>${row.map((cell, cIdx) => `<td contenteditable="${editableAttr}" class="${rIdx === 0 ? "is-header" : ""}" data-kb-cell="${esc(block.id)}" data-row="${rIdx}" data-col="${cIdx}">${esc(cell)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div class="kb-table-controls" contenteditable="false">
      <button type="button" data-kb-table-op="add-row" data-block-id="${esc(block.id)}">＋ 行</button>
      <button type="button" data-kb-table-op="add-col" data-block-id="${esc(block.id)}">＋ 列</button>
      <button type="button" data-kb-table-op="del-row" data-block-id="${esc(block.id)}">－ 行</button>
      <button type="button" data-kb-table-op="del-col" data-block-id="${esc(block.id)}">－ 列</button>
    </div>`;
  } else if (block.type === "image") {
    const imgPlaceholder = isLocalMediaUploadAllowed()
      ? "粘贴图片链接 (https://...) 或直接在编辑器粘贴截图"
      : "粘贴外链图片链接 (https://...)";
    body = `<div class="kb-image-block">
      ${block.url ? `<img src="${esc(block.url)}" alt="${esc(block.text || "图片")}" loading="lazy" />` : `<div class="kb-image-empty"><input type="url" class="kb-image-url-input" data-kb-image-url="${esc(block.id)}" placeholder="${imgPlaceholder}"${isReadMode ? " readonly" : ""} /><button type="button" class="button quiet" data-kb-image-apply="${esc(block.id)}">嵌入</button></div>`}
      ${block.url ? `<input type="text" class="kb-image-caption" data-kb-image-caption="${esc(block.id)}" value="${esc(block.text || "")}" placeholder="${isReadMode ? "" : "添加图片说明（可选）"}"${isReadMode ? " readonly" : ""} />` : ""}
    </div>`;
  } else if (block.type === "todo") {
    body = `<div class="kb-todo-row${block.checked ? " is-checked" : ""}">
      <button type="button" class="kb-todo-check" contenteditable="false" data-kb-todo-toggle="${esc(block.id)}" aria-label="完成待办">${block.checked ? "✓" : ""}</button>
      <div class="kb-editable" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.paragraph}">${block.html || ""}</div>
    </div>`;
  } else if (block.type === "ul" || block.type === "ol") {
    let orderNum = 1;
    if (block.type === "ol") {
      for (let i = index - 1; i >= 0; i -= 1) {
        if (blocks[i].type === "ol" && (blocks[i].indent || 0) === (block.indent || 0)) orderNum += 1;
        else if ((blocks[i].indent || 0) <= (block.indent || 0)) break;
      }
    }
    const marker = block.type === "ol" ? `${orderNum}.` : "•";
    body = `<div class="kb-list-row">
      <span class="kb-list-marker" contenteditable="false">${marker}</span>
      <div class="kb-editable" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.paragraph}">${block.html || ""}</div>
    </div>`;
  } else if (block.type === "toggle") {
    body = `<div class="kb-toggle-block${block.open !== false ? " is-open" : ""}">
      <div class="kb-toggle-head">
        <button type="button" class="kb-toggle-btn" contenteditable="false" data-kb-toggle-block="${esc(block.id)}">${block.open !== false ? "▾" : "▸"}</button>
        <div class="kb-editable kb-toggle-title" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.toggle}">${block.html || ""}</div>
      </div>
      ${block.open !== false ? `<textarea class="kb-toggle-detail" data-kb-toggle-detail="${esc(block.id)}" rows="2" placeholder="输入折叠内容…"${isReadMode ? " readonly" : ""}>${esc(block.detail ?? block.text ?? "")}</textarea>` : ""}
    </div>`;
  } else if (block.type === "callout") {
    body = `<div class="kb-callout-block">
      <button type="button" class="kb-callout-emoji" contenteditable="false" data-kb-callout-emoji="${esc(block.id)}" title="切换图标">${esc(block.emoji || "💡")}</button>
      <div class="kb-editable" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.callout}">${block.html || ""}</div>
    </div>`;
  } else if (block.type === "quote") {
    body = `<blockquote class="kb-quote-block"><div class="kb-editable" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.quote}">${block.html || ""}</div></blockquote>`;
  } else if (HEADING_LEVEL[block.type]) {
    const cls = `kb-heading-${block.type}`;
    body = `<div class="kb-heading-row${block.collapsed ? " is-collapsed" : ""}">
      <button type="button" class="kb-heading-toggle" contenteditable="false" data-kb-heading-toggle="${esc(block.id)}" aria-label="${block.collapsed ? "展开标题" : "折叠标题"}" title="${block.collapsed ? "展开" : "折叠"}">${block.collapsed ? "▸" : "▾"}</button>
      <div class="kb-editable ${cls}" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap[block.type]}">${block.html || ""}</div>
      ${block.collapsed && hiddenCount > 0 ? `<span class="kb-heading-badge" contenteditable="false">已折叠 ${hiddenCount} 项</span>` : ""}
    </div>`;
  } else {
    body = `<div class="kb-editable kb-paragraph" contenteditable="${editableAttr}" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.paragraph}">${block.html || ""}</div>`;
  }

  return `<div class="kb-block" data-kb-block="${esc(block.id)}" data-block-type="${esc(block.type)}" ${indentStyle}>
    <div class="kb-block-gutter" contenteditable="false">
      <button type="button" class="kb-gutter-btn" data-kb-insert-below="${esc(block.id)}" title="在下方插入块">＋</button>
      <button type="button" class="kb-gutter-btn kb-drag-handle" draggable="true" data-kb-block-menu="${esc(block.id)}" title="拖动排序或点击打开块菜单">⋮⋮</button>
    </div>
    <div class="kb-block-content">${body}</div>
  </div>`;
}

function renderMiniToc(blocks, paneId = "") {
  const headings = blocks
    .map((b) => ({ id: b.id, type: b.type, level: HEADING_LEVEL[b.type] || 0, title: stripHtmlText(b.html || b.text || "") }))
    .filter((b) => b.level >= 1 && b.level <= 6 && b.title);
  if (!headings.length) return "";
  const uniqueLevels = [...new Set(headings.map((h) => h.level))].sort((a, b) => a - b);
  const barWidthForRank = (rank) => (rank === 0 ? 14 : rank === 1 ? 10 : rank === 2 ? 7 : 5);
  const isPinned = Boolean(paneId && kbState.pinnedOutlinePanes.has(paneId));
  return `<aside class="kb-mini-toc pane-outline-slot${isPinned ? " is-open is-pinned" : ""}" data-kb-mini-toc="${esc(paneId)}" aria-label="页面大纲">
    <div class="kb-toc-bars" aria-hidden="true">${headings.map((h, i) => {
      const rank = uniqueLevels.indexOf(h.level);
      const rankClass = `kb-toc-rank-${Math.min(rank, 3)}`;
      const barWidth = barWidthForRank(rank);
      return `<span class="kb-toc-bar kb-toc-${h.type} ${rankClass}${i === 0 ? " is-active" : ""}" data-kb-toc-bar="${esc(h.id)}" style="width:${barWidth}px"></span>`;
    }).join("")}</div>
    <div class="kb-toc-card pane-outline-panel">
      <div class="kb-toc-header">
        <span class="kb-toc-title">大纲</span>
        <button type="button" class="kb-toc-pin-btn${isPinned ? " is-pinned" : ""}" data-kb-toc-pin="${esc(paneId)}" title="${isPinned ? "取消固定大纲" : "固定大纲"}" aria-label="${isPinned ? "取消固定大纲" : "固定大纲"}" aria-pressed="${isPinned ? "true" : "false"}">
          <span class="kb-toc-pin-ico is-outline">${KB_PIN_SVG_OUTLINE}</span>
          <span class="kb-toc-pin-ico is-filled">${KB_PIN_SVG_FILLED}</span>
        </button>
      </div>
      <div class="kb-toc-list">
        ${headings.map((h, i) => {
          const rank = uniqueLevels.indexOf(h.level);
          const rankClass = `kb-toc-rank-${Math.min(rank, 3)}`;
          return `<button type="button" class="kb-toc-link kb-toc-${h.type} ${rankClass}${i === 0 ? " is-active" : ""}" data-kb-toc-jump="${esc(h.id)}" title="${esc(h.title)}"><span class="kb-toc-dot" aria-hidden="true"></span><span class="kb-toc-text">${esc(h.title)}</span></button>`;
        }).join("")}
      </div>
    </div>
  </aside>`;
}

/**
 * Bind hover/pin state machine, narrow-pane guard, jump navigation, and scroll-spy highlighting for a pane's outline.
 */
function attachPaneMiniToc(paneEl) {
  const tocEl = paneEl.querySelector("[data-kb-mini-toc]");
  const scroller = paneEl.querySelector(".kb-canvas-scroll");
  if (!tocEl || !scroller) return;

  const paneId = paneEl.dataset.kbPane || tocEl.dataset.kbMiniToc || "";
  const pinBtn = tocEl.querySelector("[data-kb-toc-pin]");
  const jumpBtns = Array.from(tocEl.querySelectorAll("[data-kb-toc-jump]"));
  const barEls = Array.from(tocEl.querySelectorAll("[data-kb-toc-bar]"));
  const headingIds = jumpBtns.map((btn) => btn.dataset.kbTocJump).filter(Boolean);
  if (!headingIds.length) return;

  let openTimer = 0;
  let closeTimer = 0;
  let unpinCooldownTimer = 0;
  let scrollRaf = 0;
  let suppressHoverUntilLeave = false;
  let suppressUntilTs = 0;
  let activeId = headingIds[0];

  const isPaneNarrow = () => {
    const w = paneEl.clientWidth;
    return w > 0 && w < 560;
  };
  const isPinned = () => Boolean(paneId && kbState.pinnedOutlinePanes.has(paneId)) && !isPaneNarrow();

  const syncPinBtnUi = (pinned) => {
    if (!pinBtn) return;
    pinBtn.classList.toggle("is-pinned", pinned);
    pinBtn.setAttribute("aria-pressed", pinned ? "true" : "false");
    const label = pinned ? "取消固定大纲" : "固定大纲";
    pinBtn.title = label;
    pinBtn.setAttribute("aria-label", label);
  };

  const applyNarrowGuard = () => {
    const narrow = isPaneNarrow();
    tocEl.classList.toggle("is-narrow-pane", narrow);
    const shouldPin = Boolean(paneId && kbState.pinnedOutlinePanes.has(paneId)) && !narrow;
    if (narrow && tocEl.classList.contains("is-pinned")) {
      tocEl.classList.remove("is-pinned", "is-open");
      syncPinBtnUi(false);
    } else if (!narrow && shouldPin && !tocEl.classList.contains("is-pinned")) {
      tocEl.classList.add("is-pinned", "is-open");
      syncPinBtnUi(true);
    }
  };

  applyNarrowGuard();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (!paneEl.isConnected) {
        ro.disconnect();
        return;
      }
      applyNarrowGuard();
    });
    ro.observe(paneEl);
  }

  const setActiveId = (nextId) => {
    if (!nextId) return;
    activeId = nextId;
    barEls.forEach((bar) => bar.classList.toggle("is-active", bar.dataset.kbTocBar === nextId));
    jumpBtns.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.kbTocJump === nextId));
  };

  const updateActiveHeading = () => {
    const scrollerRect = scroller.getBoundingClientRect();
    const threshold = scrollerRect.top + 96;
    let matchedId = "";
    let lastVisibleId = "";

    for (const id of headingIds) {
      const target = paneEl.querySelector(`[data-kb-block="${CSS.escape(id)}"]`);
      if (!target || target.offsetParent === null) continue;
      lastVisibleId = id;
      if (target.getBoundingClientRect().top <= threshold) {
        matchedId = id;
      }
    }

    if (
      scroller.scrollTop > 0 &&
      scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 &&
      lastVisibleId
    ) {
      matchedId = lastVisibleId;
    }

    setActiveId(matchedId || lastVisibleId || headingIds[0]);
  };

  tocEl.addEventListener("mouseenter", () => {
    clearTimeout(closeTimer);
    if (isPinned() || suppressHoverUntilLeave || performance.now() < suppressUntilTs) return;
    if (tocEl.classList.contains("is-open")) return;
    openTimer = window.setTimeout(() => {
      openTimer = 0;
      if (isPinned() || suppressHoverUntilLeave || performance.now() < suppressUntilTs) return;
      tocEl.classList.add("is-open");
    }, 100);
  });

  tocEl.addEventListener("mouseleave", () => {
    clearTimeout(openTimer);
    openTimer = 0;
    suppressHoverUntilLeave = false;
    if (isPinned()) return;
    closeTimer = window.setTimeout(() => {
      closeTimer = 0;
      if (!isPinned()) tocEl.classList.remove("is-open");
    }, 220);
  });

  pinBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!paneId || isPaneNarrow()) return;
    const nextPinned = !kbState.pinnedOutlinePanes.has(paneId);
    if (nextPinned) {
      kbState.pinnedOutlinePanes.add(paneId);
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(unpinCooldownTimer);
      openTimer = 0;
      closeTimer = 0;
      unpinCooldownTimer = 0;
      suppressHoverUntilLeave = false;
      suppressUntilTs = 0;
      tocEl.classList.add("is-open", "is-pinned");
      syncPinBtnUi(true);
    } else {
      kbState.pinnedOutlinePanes.delete(paneId);
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(unpinCooldownTimer);
      openTimer = 0;
      closeTimer = 0;
      suppressHoverUntilLeave = true;
      suppressUntilTs = performance.now() + 450;
      tocEl.classList.remove("is-pinned", "is-open");
      syncPinBtnUi(false);
      unpinCooldownTimer = window.setTimeout(() => {
        unpinCooldownTimer = 0;
        if (!tocEl.isConnected) return;
        if (!tocEl.matches(":hover")) suppressHoverUntilLeave = false;
      }, 450);
    }
  });

  jumpBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.kbTocJump;
      const target = id ? paneEl.querySelector(`[data-kb-block="${CSS.escape(id)}"]`) : null;
      if (!target) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const top = Math.max(0, scroller.scrollTop + (targetRect.top - scrollerRect.top) - 24);
      scroller.scrollTo({ top, behavior: "smooth" });
      setActiveId(id);
    });
  });

  scroller.addEventListener("scroll", () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      updateActiveHeading();
    });
  }, { passive: true });

  requestAnimationFrame(() => updateActiveHeading());
}

function renderCoverBannerMarkup(page) {
  const cover = page?.data?.cover || "";
  if (!cover) return "";
  const preset = KB_COVERS[cover];
  const isImage = !preset && (/^(https?:\/\/|data:image\/)/i.test(cover));
  if (!preset && !isImage) return "";
  const pos = Math.min(100, Math.max(0, Number(page?.data?.coverPosition ?? 50)));
  return `<div class="kb-cover-banner${isImage ? " is-photo" : ""}" data-kb-cover-banner="${esc(page.id)}" ${preset ? `style="background:${preset.css}"` : ""}>
    ${isImage ? `<img class="kb-cover-img" src="${esc(cover)}" alt="" style="object-position:center ${pos}%" draggable="false" />` : ""}
    <div class="kb-cover-actions">
      <button type="button" class="kb-cover-change" data-kb-cycle-cover="${esc(page.id)}">更换封面</button>
      ${isImage ? `<button type="button" class="kb-cover-change" data-kb-reposition-cover="${esc(page.id)}">调整位置</button>` : ""}
      <button type="button" class="kb-cover-change" data-kb-remove-cover="${esc(page.id)}">移除</button>
    </div>
  </div>`;
}

function renderAtomRailMarkup(paneId = "") {
  if (kbState.readMode) return "";
  const isOpen = Boolean(kbState.atomToolbarOpen && kbState.atomToolbarPaneId === paneId && paneId === kbState.activePaneId);
  const activeTheme = normalizeAtomTheme(kbState.atomDefaultTheme || "theme-green");
  const dotsHtml = ATOM_THEME_KEYS.map((key) => {
    const t = ATOM_THEMES[key];
    return `<button type="button" class="kb-atom-theme-dot${activeTheme === key ? " is-active" : ""}" data-kb-atom-default-theme="${key}" style="--dot-accent:${t.accent};--dot-bg:${t.bg};--dot-border:${t.border}" title="默认配色：${esc(t.label)}" aria-label="默认配色：${esc(t.label)}"></button>`;
  }).join("");
  const toolsHtml = ATOM_COMPONENTS.map((comp) => `<button type="button" class="kb-atom-rail-btn" draggable="true" data-kb-atom-tool="${esc(comp.type)}" title="${esc(comp.label)}：${esc(comp.desc)}" aria-label="${esc(comp.label)}">${ATOM_TOOL_SVGS[comp.type] || ""}</button>`).join("");
  const narrowItemsHtml = ATOM_COMPONENTS.map((comp) => `<button type="button" class="kb-atom-narrow-item" data-kb-atom-tool-click="${esc(comp.type)}"><span class="kb-slash-atom-ico">${ATOM_TOOL_SVGS[comp.type] || ""}</span><span>${esc(comp.label)}</span></button>`).join("");

  return `<div class="kb-atom-gutter-track" data-kb-atom-rail="${esc(paneId)}" contenteditable="false">
    <div class="kb-atom-rail-sticky">
      <button type="button" class="kb-atom-rail-trigger" data-kb-atom-rail-expand="${esc(paneId)}" title="展开原子组件工具栏" aria-label="展开原子组件工具栏"${isOpen ? " hidden" : ""}>＋</button>
      <div class="kb-atom-rail-capsule" data-kb-atom-rail-capsule="${esc(paneId)}"${isOpen ? "" : " hidden"}>
        <div class="kb-atom-rail-tools">${toolsHtml}</div>
        <div class="kb-atom-rail-sep"></div>
        <div class="kb-atom-rail-colors" role="group" aria-label="默认配色">${dotsHtml}</div>
        <div class="kb-atom-rail-sep"></div>
        <button type="button" class="kb-atom-rail-collapse" data-kb-atom-rail-collapse="${esc(paneId)}" title="收起工具栏" aria-label="收起工具栏">&laquo;</button>
      </div>
      <div class="kb-atom-narrow-popover" data-kb-atom-narrow-menu="${esc(paneId)}" hidden>
        ${narrowItemsHtml}
        <div class="kb-atom-narrow-colors">${dotsHtml}</div>
      </div>
    </div>
  </div>`;
}

function renderEditor(page, pane, totalPanes = 1) {
  const blocks = ensureKnowledgeBlocks(page);
  const fontClass = `kb-font-${page.data?.font || "sans"}`;
  const widthClass = page.data?.fullWidth ? "is-full-width" : "";
  const hasCover = Boolean(page.data?.cover && (KB_COVERS[page.data.cover] || /^(https?:\/\/|data:image\/)/i.test(page.data.cover)));
  const backlinks = getBacklinks(page.id);
  const linkedNotes = kbCtx.getLinkedNotesForKnowledgeDoc ? kbCtx.getLinkedNotesForKnowledgeDoc(page.id) : [];
  const tags = page.tags || [];
  const isUnfiledDoc = isKnowledgeDocEntry(page) && !getRootKbId(page.id);
  const fromNoteId = page.data?.fromNoteId || "";
  const sourceMeta = fromNoteId && kbCtx.getNoteSourceMeta ? kbCtx.getNoteSourceMeta(fromNoteId) : null;
  let sourcePillHtml = "";
  if (fromNoteId && sourceMeta) {
    if (sourceMeta.state === "deleted") {
      sourcePillHtml = `<span class="kb-source-pill is-deleted" title="原始小记已被彻底删除">✎ 原小记已删除</span>`;
    } else if (sourceMeta.state === "trashed") {
      sourcePillHtml = `<button type="button" class="kb-source-pill is-trashed" data-kb-open-source-note="${esc(fromNoteId)}" title="原小记在回收箱中，点击可预览或恢复">✎ 来自小记（在回收箱）</button>`;
    } else {
      const tPart = sourceMeta.timeLabel ? ` · ${sourceMeta.timeLabel}` : "";
      sourcePillHtml = `<button type="button" class="kb-source-pill" data-kb-open-source-note="${esc(fromNoteId)}" title="点击查看来源小记原文">✎ 来自小记${esc(tPart)}</button>`;
    }
  }
  const archivePillHtml = isUnfiledDoc
    ? `<button type="button" class="kb-archive-btn" data-kb-archive-doc="${esc(page.id)}" aria-haspopup="menu" title="将此待归档文档移入指定知识库">📥 归档到知识库 ▾</button>`
    : "";

  const isReadMode = Boolean(kbState.readMode);
  const readModeClass = isReadMode ? " is-read-mode" : "";

  return `<div class="kb-editor-shell ${fontClass} ${widthClass}${readModeClass}">
    <div class="kb-canvas-scroll">
      ${renderCoverBannerMarkup(page)}
      <div class="kb-canvas-inner">
        ${renderAtomRailMarkup(pane?.id || "")}
        <div class="kb-page-header">
          <div class="kb-header-hover-tools">
            <button type="button" data-kb-cycle-emoji="${esc(page.id)}">添加/切换图标</button>
            <button type="button" data-kb-cycle-cover="${esc(page.id)}">${hasCover ? "切换封面" : "添加封面"}</button>
            <button type="button" data-kb-focus-tag-input>添加标签</button>
          </div>
          <div class="kb-title-row">
            ${(page.data?.icon || page.data?.emoji) ? `<button type="button" class="kb-page-emoji" data-kb-cycle-emoji="${esc(page.id)}" title="点击切换图标">${renderPageIconHtml(page, { size: 32, className: "kb-page-icon-glyph" })}</button>` : ""}
            <input class="kb-page-title" value="${esc(page.title || "")}" maxlength="120" placeholder="无标题页面"${isReadMode ? ' readonly tabindex="-1"' : ""} />
          </div>
          <div class="kb-page-meta-row">
            <div class="kb-page-tags">
              ${tags.map((tag) => `<span class="kb-page-tag">${esc(tag)}<button type="button" data-kb-remove-tag="${esc(tag)}" aria-label="移除标签">×</button></span>`).join("")}
              <input type="text" class="kb-tag-add-input" maxlength="24" placeholder="＋ 标签" />
              ${sourcePillHtml}
              ${archivePillHtml}
            </div>
            <small class="kb-page-dates">更新于 ${kbCtx.formatFullDate(page.updatedAt)}</small>
          </div>
        </div>

        <div class="kb-blocks">
          ${renderBlocksListMarkup(blocks)}
        </div>

        <div class="kb-canvas-tail" data-kb-append-end title="点击在末尾继续书写"></div>

        ${linkedNotes.length ? `<section class="kb-linked-notes">
          <button type="button" class="kb-backlinks-toggle kb-linked-notes-toggle" data-kb-toggle-linked-notes>${kbState.linkedNotesOpen ? "▾" : "▸"} 关联小记（${linkedNotes.length}）</button>
          ${kbState.linkedNotesOpen ? `<div class="kb-linked-notes-list">${linkedNotes.map((item) => `<article class="kb-linked-note-card">
            <div class="kb-linked-note-head">
              <span class="kb-linked-note-meta" title="${esc(item.tags.join(" · "))}">${esc(item.timeLabel)}${item.tags.length ? ` · ${esc(item.tags[0])}` : ""}</span>
              <div class="kb-linked-note-actions">
                <button type="button" class="kb-linked-note-btn" data-kb-copy-linked-note="${esc(item.id)}">复制原文</button>
                <button type="button" class="kb-linked-note-btn" data-kb-jump-linked-note="${esc(item.id)}">跳转到小记</button>
                ${!item.isOriginNote ? `<button type="button" class="kb-linked-note-btn is-insert" data-kb-insert-linked-note="${esc(item.id)}">＋ 插入正文</button>` : ""}
              </div>
            </div>
            <p class="kb-linked-note-preview">${esc(item.preview)}</p>
          </article>`).join("")}</div>` : ""}
        </section>` : ""}

        ${backlinks.length ? `<section class="kb-backlinks">
          <button type="button" class="kb-backlinks-toggle" data-kb-toggle-backlinks>${kbState.backlinksOpen ? "▾" : "▸"} 反向链接（${backlinks.length}）</button>
          ${kbState.backlinksOpen ? `<div class="kb-backlinks-list">${backlinks.map((item) => `<button type="button" data-kb-open="${esc(item.id)}">${esc(item.data?.emoji || "📄")} ${esc(item.title || "无标题页面")}</button>`).join("")}</div>` : ""}
        </section>` : ""}
      </div>
    </div>
    ${renderMiniToc(blocks, pane?.id || "")}
  </div>`;
}

function renderKbHomeCoverMarkup(kb) {
  const cover = kb?.data?.cover || "";
  const preset = cover ? KB_COVERS[cover] : null;
  const isImage = Boolean(cover && !preset && /^(https?:\/\/|data:image\/)/i.test(cover));
  const pos = Math.min(100, Math.max(0, Number(kb?.data?.coverPosition ?? 50)));
  const isDefault = !preset && !isImage;
  return `<div class="kb-cover-banner kb-kh-cover${isImage ? " is-photo" : ""}${isDefault ? " is-default-cover" : ""}" data-kb-cover-banner="${esc(kb.id)}" ${preset ? `style="background:${preset.css}"` : ""}>
    ${isDefault ? `<div class="kb-kh-cover-pattern" aria-hidden="true"></div>` : ""}
    ${isImage ? `<img class="kb-cover-img" src="${esc(cover)}" alt="" style="object-position:center ${pos}%" draggable="false" />` : ""}
    <div class="kb-cover-actions kb-kh-cover-actions">
      <button type="button" class="kb-cover-change" data-kb-cycle-cover="${esc(kb.id)}">更换封面</button>
      ${isImage ? `<button type="button" class="kb-cover-change" data-kb-reposition-cover="${esc(kb.id)}">调整位置</button>` : ""}
    </div>
  </div>`;
}

function docMatchesKbHomeFilter(doc, queryLower, selectedTag) {
  const matchQ = !queryLower
    || String(doc?.title || "").toLowerCase().includes(queryLower)
    || (doc?.tags || []).some((t) => String(t || "").toLowerCase().includes(queryLower));
  const matchT = !selectedTag || (doc?.tags || []).includes(selectedTag);
  return matchQ && matchT;
}

function subtreeMatchesKbHomeFilter(doc, queryLower, selectedTag) {
  if (docMatchesKbHomeFilter(doc, queryLower, selectedTag)) return true;
  return childrenOf(doc.id).some((child) => subtreeMatchesKbHomeFilter(child, queryLower, selectedTag));
}

function renderKbHomeDirectoryMarkup(kb) {
  const allRoots = childrenOf(kb.id);
  const queryLower = String(kbState.kbHomeQuery || "").trim().toLowerCase();
  const selectedTag = String(kbState.kbHomeTag || "");
  const hasFilter = Boolean(queryLower || selectedTag);
  const useNumbers = shouldUseKbHomeNumbers(kb, allRoots);
  const inlineParent = kbState.kbHomeInlineAddParentId;

  const renderInlineAddForm = (parentId) => {
    if (inlineParent !== parentId) return "";
    return `<form class="kb-kh-inline-add" data-kb-home-inline-form="${esc(parentId)}">
      <input type="text" class="kb-kh-inline-input" data-kb-home-inline-input maxlength="120" autocomplete="off" placeholder="${parentId ? "输入子文档标题，回车添加…" : "输入新文档标题，回车添加…"}" />
      <button type="submit" class="kb-kh-inline-ok">添加</button>
      <button type="button" class="kb-kh-inline-cancel" data-kb-home-inline-cancel>取消</button>
    </form>`;
  };

  if (!allRoots.length) {
    return `${renderInlineAddForm("")}<section class="kb-kh-empty">
      <h3>还没有文档</h3>
      <button type="button" class="kb-kh-empty-btn" data-kb-home-new-root>＋ 新建文档</button>
    </section>`;
  }

  const visibleEntries = allRoots
    .map((rootDoc, idx) => ({ rootDoc, idx }))
    .filter(({ rootDoc }) => !hasFilter || subtreeMatchesKbHomeFilter(rootDoc, queryLower, selectedTag));

  if (!visibleEntries.length) {
    return `<section class="kb-kh-empty is-filter-empty">
      <h3>没有找到匹配的文档</h3>
      <button type="button" class="kb-kh-empty-btn is-quiet" data-kb-home-clear-filter>清空筛选</button>
    </section>`;
  }

  const cardsHtml = visibleEntries.map(({ rootDoc, idx }) => {
    const items = [];
    const walk = (pid, depth) => {
      for (const child of childrenOf(pid)) {
        if (!hasFilter || subtreeMatchesKbHomeFilter(child, queryLower, selectedTag)) {
          items.push({ doc: child, depth });
          walk(child.id, depth + 1);
        }
      }
    };
    walk(rootDoc.id, 1);

    const hasAnyChildren = childrenOf(rootDoc.id).length > 0;
    const isStandalone = !hasAnyChildren && inlineParent !== rootDoc.id;
    const prefixHtml = useNumbers
      ? `<span class="kb-kh-prefix-num">${String(idx + 1).padStart(2, "0")}</span>`
      : `<span class="kb-kh-prefix-bar" aria-hidden="true"></span>`;

    return `<article class="kb-kh-card${isStandalone ? " is-standalone" : ""}" data-kb-home-card="${esc(rootDoc.id)}">
      <div class="kb-kh-card-head">
        ${prefixHtml}
        <button type="button" class="kb-kh-card-title" data-kb-home-open="${esc(rootDoc.id)}">${esc(rootDoc.title || "无标题页面")}</button>
        <button type="button" class="kb-kh-card-add" data-kb-home-add-under="${esc(rootDoc.id)}" title="新建子文档" aria-label="新建子文档">${KB_PLUS_SVG}</button>
      </div>
      ${!isStandalone && items.length ? `<div class="kb-kh-ol-list">
        ${items.map(({ doc, depth }) => `<button type="button" class="kb-kh-ol-row depth-${Math.min(3, depth)}" data-kb-home-open="${esc(doc.id)}">
          <span class="kb-kh-ol-dot" aria-hidden="true"></span>
          <span class="kb-kh-ol-title">${esc(doc.title || "无标题页面")}</span>
        </button>`).join("")}
      </div>` : ""}
      ${renderInlineAddForm(rootDoc.id)}
    </article>`;
  }).join("");

  return `${renderInlineAddForm("")}<div class="kb-kh-stack">${cardsHtml}</div>`;
}

function renderKbHomePage(kb) {
  const cfg = getKbHomeConfig(kb);
  const allDocs = getKbAllDescendantDocs(kb.id);
  const tags = getKbHomeTags(kb.id);
  const pinnedDocs = getKbHomePinnedDocs(kb.id);
  const recentDocs = getKbHomeRecentDocs(kb.id, 6);
  const prefaceText = getKbHomePrefaceText(kb);
  const descText = String(kb?.data?.description || "");
  const query = String(kbState.kbHomeQuery || "");
  const selectedTag = String(kbState.kbHomeTag || "");
  const hasFilter = Boolean(query.trim() || selectedTag);
  const hasCustomIcon = Boolean(kb?.data?.icon || (kb?.data?.emoji && kb.data.emoji !== "📚"));
  const heroIconHtml = hasCustomIcon
    ? renderPageIconHtml(kb, { size: 24, fallback: "▤", className: "kb-kh-hero-icon-glyph" })
    : KB_BOOK_HERO_SVG;

  return `<div class="kb-editor-shell kb-kh-shell">
    <div class="kb-canvas-scroll kb-kh-scroll">
      ${renderKbHomeCoverMarkup(kb)}
      <div class="kb-kh-wrap">
        <header class="kb-kh-hero">
          <button type="button" class="kb-kh-hero-icon" data-kb-cycle-emoji="${esc(kb.id)}" title="更换图标" aria-label="更换图标">${heroIconHtml}</button>
          <input type="text" class="kb-kh-title" data-kb-home-title value="${esc(kb.title || "")}" maxlength="120" placeholder="未命名知识库" aria-label="知识库名称" />
          <textarea class="kb-kh-desc" data-kb-home-desc rows="1" maxlength="300" placeholder="添加知识库简介…" aria-label="知识库简介">${esc(descText)}</textarea>
        </header>

        <div class="kb-kh-body">
          <div class="kb-kh-main-col">
            <div class="kb-kh-mobile-filter-bar${hasFilter ? " is-visible" : ""}" data-kb-home-mobile-filter-bar>
              <span class="kb-kh-mobile-filter-text" data-kb-home-mobile-filter-text>${hasFilter ? `已筛选：${query.trim() ? `「${esc(query.trim())}」` : ""}${selectedTag ? ` #${esc(selectedTag)}` : ""}` : ""}</span>
              <button type="button" class="kb-kh-mobile-filter-clear" data-kb-home-clear-filter>清空</button>
            </div>

            ${cfg.showPreface ? `<section class="kb-kh-preface-box">
              <textarea class="kb-kh-preface-input" data-kb-home-preface rows="1" placeholder="写一段前言或说明…" aria-label="知识库前言">${esc(prefaceText)}</textarea>
            </section>` : ""}

            ${allDocs.length ? `<div class="kb-kh-desktop-filters">
              <div class="kb-kh-search-wrap">
                ${KB_TAB_SEARCH_SVG}
                <input type="search" class="kb-kh-search-input" data-kb-home-search value="${esc(query)}" placeholder="搜索文档…" aria-label="搜索知识库文档" autocomplete="off" />
                <button type="button" class="kb-kh-search-clear" data-kb-home-search-clear aria-label="清空搜索"${query ? "" : " hidden"}>×</button>
              </div>
              ${tags.length ? `<div class="kb-kh-tag-row" data-kb-home-tag-row>
                <button type="button" class="kb-kh-tag-pill${!selectedTag ? " active" : ""}" data-kb-home-tag="">全部</button>
                ${tags.map((tag) => `<button type="button" class="kb-kh-tag-pill${selectedTag === tag ? " active" : ""}" data-kb-home-tag="${esc(tag)}"># ${esc(tag)}</button>`).join("")}
              </div>` : ""}
            </div>` : ""}

            <div class="kb-kh-directory-region" data-kb-home-directory>
              ${renderKbHomeDirectoryMarkup(kb)}
            </div>
          </div>

          <aside class="kb-kh-aside" aria-label="置顶与最近更新">
            <section class="kb-kh-aside-card is-pinned">
              <div class="kb-kh-aside-head">
                <span class="kb-kh-aside-ico">${KB_PIN_SVG_FILLED}</span>
                <span>置顶</span>
              </div>
              ${pinnedDocs.length ? `<div class="kb-kh-aside-list">
                ${pinnedDocs.map((doc) => `<button type="button" class="kb-kh-aside-item" data-kb-home-open="${esc(doc.id)}">
                  <span class="kb-kh-aside-title">${esc(doc.title || "无标题页面")}</span>
                </button>`).join("")}
              </div>` : `<div class="kb-kh-aside-empty">暂无置顶</div>`}
            </section>

            <section class="kb-kh-aside-card">
              <div class="kb-kh-aside-head">
                <span class="kb-kh-aside-ico">${KB_CLOCK_SVG}</span>
                <span>最近更新</span>
              </div>
              ${recentDocs.length ? `<div class="kb-kh-aside-list">
                ${recentDocs.map((doc) => `<button type="button" class="kb-kh-aside-item" data-kb-home-open="${esc(doc.id)}">
                  <span class="kb-kh-aside-title">${esc(doc.title || "无标题页面")}</span>
                </button>`).join("")}
              </div>` : `<div class="kb-kh-aside-empty">暂无记录</div>`}
            </section>
          </aside>
        </div>
      </div>
    </div>
  </div>`;
}

function renderSplitNode(node, totalPanes, isBottomRight = true, isFirstPane = true, sidebarCollapsedNow = isKbSidebarEffectivelyCollapsed()) {
  if (!node) return "";
  if (node.type === "split" && Array.isArray(node.children) && node.children.length === 2) {
    const dir = node.direction === "vertical" ? "vertical" : "horizontal";
    const ratio = Math.min(0.92, Math.max(0.08, Number(node.ratio) || 0.5));
    const pct1 = (ratio * 100).toFixed(2);
    const pct2 = ((1 - ratio) * 100).toFixed(2);
    const track = dir === "vertical"
      ? `grid-template-rows:minmax(0,${pct1}fr) 6px minmax(0,${pct2}fr)`
      : `grid-template-columns:minmax(0,${pct1}fr) 6px minmax(0,${pct2}fr)`;
    return `<div class="kb-split-node is-${dir}" data-kb-split="${esc(node.id)}" style="${track}">
      ${renderSplitNode(node.children[0], totalPanes, false, isFirstPane, sidebarCollapsedNow)}
      <div class="kb-split-resizer is-${dir}" data-kb-split-resizer="${esc(node.id)}" data-dir="${dir}" title="拖拽调整分屏比例，双击均分 50%"></div>
      ${renderSplitNode(node.children[1], totalPanes, isBottomRight, false, sidebarCollapsedNow)}
    </div>`;
  }

  const isLinked = kbState.linkedScrollPanes.has(node.id);
  const page = node.activeTabId ? findPage(node.activeTabId) : null;
  const showDashboard = !page || (totalPanes === 1 && kbState.showHome);
  const isKbHomePage = Boolean(!showDashboard && page && isKnowledgeBaseEntry(page));
  const isActive = !showDashboard && node.id === kbState.activePaneId;
  const isReadMode = Boolean(kbState.readMode);
  const isStarred = Boolean(page?.data?.favorite);
  const homeCfg = isKbHomePage ? getKbHomeConfig(page) : null;
  const homeTags = isKbHomePage ? getKbHomeTags(page.id) : [];
  const homeHasFilter = isKbHomePage && Boolean(String(kbState.kbHomeQuery || "").trim() || kbState.kbHomeTag);
  const tabsHtml = (node.tabs || []).map((tabId) => {
    const tabPage = findPage(tabId);
    if (!tabPage) return "";
    const activeTab = !showDashboard && tabId === node.activeTabId;
    const isHomeTab = isKnowledgeBaseEntry(tabPage);
    const tooltipPath = isHomeTab ? `${tabPage.title || "未命名知识库"} · 首页` : getTabTooltipPath(tabPage);
    return `<div class="kb-tab${activeTab ? " active" : ""}${isHomeTab ? " is-home-tab" : ""}" draggable="true" data-kb-tab="${esc(tabId)}" data-kb-pane-id="${esc(node.id)}" data-kb-tab-tooltip="${esc(tooltipPath)}">
      ${isHomeTab ? `<span class="kb-tab-emoji kb-tab-home-ico">${KB_HOME_SVG}</span>` : renderPageIconHtml(tabPage, { size: 13, className: "kb-tab-emoji" })}
      <span class="kb-tab-title">${esc(isHomeTab ? "首页" : (tabPage.title || "无标题页面"))}</span>
      <button type="button" class="kb-tab-close" data-kb-close-tab="${esc(tabId)}" data-kb-pane-id="${esc(node.id)}" aria-label="关闭标签">×</button>
    </div>`;
  }).join("");

  const menuHtml = isKbHomePage ? `<div class="kb-popover-menu kb-page-menu kb-home-menu" hidden>
    <div class="kb-home-menu-mobile-only">
      <div class="kb-menu-label">搜索文档</div>
      <div class="kb-home-menu-search">
        ${KB_TAB_SEARCH_SVG}
        <input type="search" class="kb-home-menu-search-input" data-kb-home-menu-search value="${esc(kbState.kbHomeQuery || "")}" placeholder="搜索文档…" autocomplete="off" />
        <button type="button" class="kb-kh-search-clear" data-kb-home-search-clear aria-label="清空搜索"${kbState.kbHomeQuery ? "" : " hidden"}>×</button>
      </div>
      ${homeTags.length ? `<div class="kb-menu-label" style="margin-top:8px">标签筛选</div>
      <div class="kb-home-menu-tags" data-kb-home-menu-tags>
        <button type="button" class="kb-kh-tag-pill${!kbState.kbHomeTag ? " active" : ""}" data-kb-home-tag="">全部</button>
        ${homeTags.map((tag) => `<button type="button" class="kb-kh-tag-pill${kbState.kbHomeTag === tag ? " active" : ""}" data-kb-home-tag="${esc(tag)}"># ${esc(tag)}</button>`).join("")}
      </div>` : ""}
      <button type="button" class="kb-menu-item kb-home-menu-new-btn" data-kb-home-menu-new><span>＋ 新建文档</span></button>
      <div class="kb-menu-divider"></div>
    </div>
    <div class="kb-menu-label">目录标题前缀</div>
    <div class="kb-font-switch kb-home-prefix-switch">
      ${[["auto", "智能"], ["bar", "细竖标"], ["number", "01 编号"]].map(([key, label]) => `<button type="button" class="${homeCfg.prefixMode === key ? "active" : ""}" data-kb-home-set-prefix="${key}">${label}</button>`).join("")}
    </div>
    <div class="kb-menu-label" style="margin-top:6px">进入知识库默认打开</div>
    <div class="kb-font-switch">
      ${[["home", "首页"], ["last", "上次阅读"], ["first", "第一篇"]].map(([key, label]) => `<button type="button" class="${homeCfg.landingMode === key ? "active" : ""}" data-kb-home-set-landing="${key}">${label}</button>`).join("")}
    </div>
    <div class="kb-menu-divider"></div>
    <button type="button" role="switch" aria-checked="${homeCfg.showPreface ? "true" : "false"}" class="kb-menu-item kb-menu-switch-item${homeCfg.showPreface ? " is-checked" : ""}" data-kb-home-toggle-preface><span class="kb-menu-switch-label">显示自由前言</span><span class="kb-menu-switch-track${homeCfg.showPreface ? " is-on" : ""}" aria-hidden="true"><span class="kb-menu-switch-thumb"></span></span></button>
    <button type="button" role="switch" aria-checked="${homeCfg.sidebarAutoCollapse ? "true" : "false"}" class="kb-menu-item kb-menu-switch-item kb-home-menu-desktop-only${homeCfg.sidebarAutoCollapse ? " is-checked" : ""}" data-kb-home-toggle-auto-collapse><span class="kb-menu-switch-label">进首页自动收起左树</span><span class="kb-menu-switch-track${homeCfg.sidebarAutoCollapse ? " is-on" : ""}" aria-hidden="true"><span class="kb-menu-switch-thumb"></span></span></button>
    <div class="kb-menu-divider"></div>
    <button type="button" class="kb-menu-item" data-kb-home-menu-cover="${esc(page.id)}"><span>更换扉页封面</span></button>
    <button type="button" class="kb-menu-item" data-kb-home-menu-icon="${esc(page.id)}"><span>更换知识库图标</span></button>
  </div>` : `<div class="kb-popover-menu kb-page-menu" hidden>
    <button type="button" role="switch" aria-checked="${isReadMode ? "true" : "false"}" class="kb-menu-item kb-menu-switch-item kb-menu-item-read-mode kb-menu-item-compact-only${isReadMode ? " is-checked" : ""}" data-kb-toggle-read-mode data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}"><span class="kb-menu-switch-label">阅读模式</span><span class="kb-menu-switch-track${isReadMode ? " is-on" : ""}" aria-hidden="true"><span class="kb-menu-switch-thumb"></span></span></button>
    <button type="button" class="kb-menu-item kb-menu-item-compact-only${isStarred ? " active" : ""}" data-kb-toggle-fav="${esc(page.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}"><span>${isStarred ? "取消置顶/收藏" : "置顶到首页 / 收藏"}</span><small>${isStarred ? "已置顶" : "未置顶"}</small></button>
    <div class="kb-menu-divider kb-menu-item-compact-only kb-menu-divider-read-mode"></div>
    <div class="kb-menu-label">字体风格</div>
    <div class="kb-font-switch">
      ${[["sans", "默认"], ["serif", "衬线"], ["mono", "等宽"]].map(([key, label]) => `<button type="button" class="${(page.data?.font || "sans") === key ? "active" : ""}" data-kb-set-font="${key}">${label}</button>`).join("")}
    </div>
    <button type="button" class="kb-menu-item" data-kb-toggle-width><span>全宽模式</span><small>${page.data?.fullWidth ? "开" : "关"}</small></button>
    <button type="button" class="kb-menu-item" data-kb-split-pane="${esc(node.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" data-dir="horizontal"><span>向右拆分 (左右分屏)</span></button>
    <button type="button" class="kb-menu-item" data-kb-split-pane="${esc(node.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" data-dir="vertical"><span>向下拆分 (上下分屏)</span></button>
    ${totalPanes > 1 ? `<button type="button" class="kb-menu-item${isLinked ? " active" : ""}" data-kb-toggle-link-scroll="${esc(node.id)}"><span>联动滚动</span><small>${isLinked ? "开" : "关"}</small></button>` : ""}
    <button type="button" class="kb-menu-item" data-kb-add-child="${esc(page.id)}" data-kb-pane-id="${esc(node.id)}"><span>新建子页面</span></button>
    <button type="button" class="kb-menu-item" data-kb-duplicate-page="${esc(page.id)}" data-kb-pane-id="${esc(node.id)}"><span>复制页面</span></button>
    <button type="button" class="kb-menu-item danger" data-kb-trash-page="${esc(page.id)}"><span>移入回收站</span></button>
  </div>`;

  return `<section class="kb-pane${isActive ? " is-active-pane" : ""}${isBottomRight ? " is-bottom-right-pane" : ""}${isKbHomePage ? " is-kb-home-pane" : ""}" data-kb-pane="${esc(node.id)}" data-kb-page-id="${esc(showDashboard ? "" : (page?.id || ""))}">
    ${!showDashboard ? `<div class="kb-tabbar" data-kb-tabbar="${esc(node.id)}">
      ${isFirstPane && sidebarCollapsedNow ? `<button type="button" class="kb-tab-act kb-expand-sidebar-btn" data-kb-expand-sidebar title="展开知识库目录 (Cmd/Ctrl+\\)" aria-label="展开知识库目录">◧</button>` : ""}
      <div class="kb-tabs-left">
        <div class="kb-tabs-scroll">${tabsHtml}</div>
        ${!isKbHomePage ? `<button type="button" class="kb-tab-act kb-tab-add" data-kb-new-tab="${esc(node.id)}" title="新建标签页" aria-label="新建标签页">${KB_PLUS_SVG}</button>` : ""}
      </div>
      <div class="kb-tabbar-actions">
        <button type="button" class="kb-tab-act${isKbHomePage ? " kb-tab-act-desktop-only" : ""}" data-kb-tabbar-search="${esc(node.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" title="搜文档入本屏" aria-label="搜文档入本屏">${KB_TAB_SEARCH_SVG}</button>
        ${!isKbHomePage ? `<button type="button" class="kb-tab-act kb-tab-act-secondary kb-tab-act-read${isReadMode ? " active" : ""}" data-kb-toggle-read-mode data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" aria-pressed="${isReadMode ? "true" : "false"}" title="${isReadMode ? "退出阅读模式" : "阅读模式"}" aria-label="阅读模式">${KB_TAB_READ_SVG}</button>
        <button type="button" class="kb-tab-act kb-tab-act-secondary${isStarred ? " is-starred" : ""}" data-kb-toggle-fav="${esc(page.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" title="${isStarred ? "取消置顶/收藏" : "置顶到首页 / 收藏"}" aria-label="置顶或收藏">${isStarred ? KB_TAB_STAR_FILLED_SVG : KB_TAB_STAR_SVG}</button>` : ""}
        <button type="button" class="kb-tab-act${isKbHomePage ? " kb-tab-act-desktop-only" : ""}" data-kb-split-pane="${esc(node.id)}" data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" data-dir="horizontal" title="分屏" aria-label="分屏">${KB_TAB_SPLIT_SVG}</button>
        <div class="kb-page-menu-wrap">
          <button type="button" class="kb-tab-act${isKbHomePage ? " kb-home-menu-btn" : ""}${homeHasFilter ? " has-home-filter" : ""}" data-kb-page-menu-toggle data-kb-pane-id="${esc(node.id)}" data-kb-doc-id="${esc(page.id)}" aria-expanded="false" title="${isKbHomePage ? "首页设置与筛选" : "更多"}" aria-label="${isKbHomePage ? "首页设置与筛选" : "更多"}">${KB_MORE_SVG}${isKbHomePage ? `<span class="kb-home-filter-dot" aria-hidden="true"></span>` : ""}</button>
          ${menuHtml}
        </div>
      </div>
    </div>` : ""}
    <div class="kb-pane-body" data-kb-pane-drop="${esc(node.id)}">
      ${showDashboard ? renderDashboard() : (isKbHomePage ? renderKbHomePage(page) : renderEditor(page, node, totalPanes))}
    </div>
  </section>`;
}

function renderKbSidebarInner(activeKbFinal) {
  const isUnfiledMode = kbState.activeKbId === KB_UNFILED_ID;
  const kbId = isUnfiledMode ? "" : (activeKbFinal?.id || kbState.activeKbId || "");
  const treeHtml = renderTreeNodes(kbId, 0);
  const headerName = isUnfiledMode ? "待归档" : (activeKbFinal?.title || "未命名知识库");
  const headerIconHtml = isUnfiledMode
    ? `<span class="kb-header-kb-icon" aria-hidden="true">📥</span>`
    : renderPageIconHtml(activeKbFinal, { size: 14, fallback: "▤", className: "kb-header-kb-icon" });
  return `<div class="kb-focus-header">
      <button type="button" class="kb-back-home-btn" data-kb-back-home title="返回知识库首页">← 知识库</button>
      <span class="kb-focus-sep">/</span>
      <div class="kb-header-kb-link" title="${esc(headerName)}">
        ${headerIconHtml}
        <span class="kb-header-kb-name">${esc(headerName)}</span>
      </div>
      <button type="button" class="kb-focus-collapse-btn" data-kb-collapse-sidebar title="收起目录 (Cmd/Ctrl+\\)" aria-label="收起目录">◧</button>
    </div>
    <div class="kb-side-top">
      <div class="kb-side-top-row">
        <button type="button" class="kb-side-btn" data-kb-open-cmd><span>⌕ 快速搜索</span><kbd>⌘K</kbd></button>
        <button type="button" class="kb-side-icon-btn${kbState.selectedTag ? " active" : ""}" data-kb-tag-filter-btn title="按标签筛选">🏷</button>
      </div>
      ${isUnfiledMode ? "" : `<button type="button" class="kb-side-btn${kbState.activePageId === kbId ? " active" : ""}" data-kb-open="${esc(kbId)}"><span class="kb-side-home-label">${KB_HOME_SVG}<span>知识库首页</span></span></button>`}
    </div>
    <div class="kb-side-scroll">
      ${renderFavoritesSection()}
      <div class="kb-side-section">
        <div class="kb-side-heading"><span>${isUnfiledMode ? "待归档文档" : "文档目录"}</span><button type="button" class="kb-side-add-inline" data-kb-new-root title="新建文档">＋</button></div>
        <div class="kb-tree" id="kb-tree">${treeHtml || `<div class="kb-tree-empty">${isUnfiledMode ? "暂无待归档文档" : "暂无子文档"}</div>`}</div>
      </div>
    </div>
    <div class="kb-multi-bar" id="kb-multi-bar" ${kbState.selectedPages.size >= 2 ? "" : "hidden"}>
      <div class="kb-multi-info"><b data-kb-multi-count>已选 ${kbState.selectedPages.size} 项</b><button type="button" data-kb-multi-clear>取消选择</button></div>
      <div class="kb-multi-actions">
        <button type="button" data-kb-multi-move>批量移动…</button>
        <button type="button" data-kb-multi-tag>批量加标签</button>
        <button type="button" class="danger" data-kb-multi-trash>批量移入回收站</button>
      </div>
    </div>`;
}

export function renderKnowledgeWorkspace() {
  if (kbState.activeKbId) {
    if (kbState.activeKbId === KB_UNFILED_ID) {
      if (!unfiledRootDocs().length) kbState.activeKbId = null;
    } else {
      const kb = findPage(kbState.activeKbId);
      if (!kb || kb.data?.trashedAt) kbState.activeKbId = null;
    }
  }

  // 状态 2：知识库首页 / 全局模式（activeSpaceModule === 'kb' && activeKbId === null）
  if (!kbState.activeKbId) {
    window.__tianziKbActivePageId = "";
    return `<div class="kb-workspace is-kb-home" id="kb-workspace" data-kb-mobile-tab="editor">
      ${renderDashboard()}
    </div>`;
  }

  // 状态 3：单库聚焦模式（含虚拟「待归档」聚焦态）
  const isUnfiledMode = kbState.activeKbId === KB_UNFILED_ID;
  const currentKb = isUnfiledMode ? null : findPage(kbState.activeKbId);
  let activePage = kbState.activePageId ? findPage(kbState.activePageId) : null;
  if (activePage?.data?.trashedAt) activePage = null;
  if (activePage) {
    const pageRoot = getRootKbId(activePage.id) || KB_UNFILED_ID;
    if (pageRoot !== kbState.activeKbId) activePage = null;
  }
  if (!activePage) {
    activePage = isUnfiledMode ? unfiledRootDocs()[0] : (currentKb || childrenOf(kbState.activeKbId)[0]);
    kbState.activePageId = activePage?.id || "";
  }
  kbState.showHome = false;

  const layout = ensureSplitLayout(activePage?.id || "");
  const panes = collectPanes(layout);
  const activePane = findPane(kbState.activePaneId) || panes[0];
  if (activePane?.activeTabId) {
    const panePage = findPage(activePane.activeTabId);
    if (panePage && !panePage.data?.trashedAt) {
      kbState.activePageId = panePage.id;
      const paneRoot = getRootKbId(panePage.id) || KB_UNFILED_ID;
      if (paneRoot && paneRoot !== kbState.activeKbId) kbState.activeKbId = paneRoot;
    }
  }
  const activeKbFinal = kbState.activeKbId === KB_UNFILED_ID ? null : (findPage(kbState.activeKbId) || currentKb);
  window.__tianziKbActivePageId = kbState.activePageId || "";
  const sidebarCollapsedNow = isKbSidebarEffectivelyCollapsed();
  const activeIsKbHome = isViewingKbHomePage();

  return `<div class="kb-workspace${sidebarCollapsedNow ? " is-collapsed" : ""}" id="kb-workspace" data-kb-mobile-tab="${kbState.mobileTab}" style="--kb-sidebar-width:${kbState.sidebarWidth}px">
    <div class="kb-mobile-tabs">
      <button type="button" class="${kbState.mobileTab === "tree" ? "active" : ""}" data-kb-mobile-switch="tree">目录</button>
      <button type="button" class="${kbState.mobileTab === "editor" ? "active" : ""}" data-kb-mobile-switch="editor">${activeIsKbHome ? "首页" : "正文"}</button>
    </div>
    <aside class="kb-sidebar" id="kb-sidebar">
      ${renderKbSidebarInner(activeKbFinal)}
    </aside>
    <div class="kb-resizer" id="kb-resizer" title="拖拽调整侧栏宽度"></div>
    <main class="kb-main">
      ${renderSplitNode(layout, panes.length, true, true, sidebarCollapsedNow)}
      <div class="kb-global-drop-overlay" id="kb-global-drop-overlay" hidden></div>
    </main>
  </div>`;
}

function findNearestAliveAncestorId(doc, fallbackKbId, extraAliveIds = new Set()) {
  let curParentId = doc?.data?.parentId || "";
  const visited = new Set(doc?.id ? [doc.id] : []);
  while (curParentId && !visited.has(curParentId)) {
    visited.add(curParentId);
    const parent = findPage(curParentId);
    if (!parent) break;
    const isAlive = !isKnowledgeTrashed(parent) || extraAliveIds.has(parent.id);
    if (isAlive) {
      if (parent.id === fallbackKbId || extraAliveIds.has(parent.id) || getRawRootKbId(parent) === fallbackKbId) {
        return parent.id;
      }
      break;
    }
    curParentId = parent.data?.parentId || "";
  }
  return fallbackKbId;
}

async function purgeEntriesByIds(idSet) {
  if (!idSet || !idSet.size) return;
  const ids = new Set(idSet);
  ids.forEach((id) => {
    kbSaves.cancel(id);
    kbCtx.markPendingDelete?.(id);
    kbState.trashExpandedKbs.delete(id);
  });
  kbCtx.setEntries(kbCtx.getEntries().filter((e) => !ids.has(e.id)));
  kbCtx.persistLocal();
  renderKnowledgeTrashModal();
  kbCtx.render();
  for (const id of ids) {
    await kbCtx.deleteRemote(id);
  }
}

function openTrashActionModal({ eyebrow = "回收站操作", title = "确认操作", bodyHtml = "", footerHtml = "", onMount = null } = {}) {
  const modal = document.querySelector("#kb-trash-action-modal");
  if (!modal) return;
  const eyebrowEl = document.querySelector("#kb-trash-action-eyebrow");
  const titleEl = document.querySelector("#kb-trash-action-title");
  const bodyEl = document.querySelector("#kb-trash-action-body");
  const footerEl = document.querySelector("#kb-trash-action-footer");
  if (eyebrowEl) eyebrowEl.textContent = eyebrow;
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.innerHTML = bodyHtml;
  if (footerEl) footerEl.innerHTML = footerHtml;
  kbCtx.showModal("kb-trash-action-modal");
  onMount?.(modal, bodyEl, footerEl);
}

function restoreAloneDocToOriginalKb(docId) {
  const doc = findPage(docId);
  if (!doc || !isKnowledgeDocEntry(doc)) return;
  const orig = getOriginalKbInfo(doc);
  if (!orig.kb || orig.isDeleted) {
    openRestoreDeletedKbDocDialog(doc, orig);
    return;
  }
  const targetParentId = findNearestAliveAncestorId(doc, orig.kb.id);
  const nextData = { ...(doc.data || {}), parentId: targetParentId, deletedAt: null, deleteType: null, kbId: orig.kb.id };
  delete nextData.trashedAt;
  delete nextData.kbTitle;
  doc.data = nextData;
  orig.kb.data = { ...(orig.kb.data || {}), updatedAt: Date.now() };
  saveBatchKnowledgeChanges([doc, orig.kb]);
  renderKnowledgeTrashModal();
  kbCtx.render();
  kbCtx.showToast(`已恢复文档「${doc.title || "无标题页面"}」`);
}

function restoreDocToTargetKb(docId, targetKbId) {
  const doc = findPage(docId);
  const targetKb = findPage(targetKbId);
  if (!doc || !targetKb || !isKnowledgeBaseEntry(targetKb) || isKnowledgeTrashed(targetKb)) return false;
  const oldParentId = doc.data?.parentId || "";
  const oldOrig = getOriginalKbInfo(doc);
  const oldKbId = oldOrig.kbId || "";
  const oldKbName = oldOrig.kbName || "";
  const relinkedChildren = [];
  for (const entry of kbCtx.getEntries()) {
    if (isKnowledgeDocEntry(entry) && isKnowledgeTrashed(entry) && entry.data?.parentId === doc.id) {
      entry.data = {
        ...(entry.data || {}),
        parentId: oldParentId || oldKbId,
        ...(oldKbId ? { kbId: oldKbId, kbTitle: oldKbName } : {})
      };
      relinkedChildren.push(entry);
    }
  }
  const nextData = {
    ...(doc.data || {}),
    parentId: targetKb.id,
    sortOrder: childrenOf(targetKb.id).length,
    deletedAt: null,
    deleteType: null,
    kbId: targetKb.id
  };
  delete nextData.trashedAt;
  delete nextData.kbTitle;
  doc.data = nextData;
  targetKb.data = { ...(targetKb.data || {}), updatedAt: Date.now() };
  saveBatchKnowledgeChanges([doc, targetKb, ...relinkedChildren]);
  return true;
}

function restoreKnowledgeBase(kbId, { extraDocId = "" } = {}) {
  const kb = findPage(kbId);
  if (!kb || !isKnowledgeBaseEntry(kb)) return { ok: false, restoredDocCount: 0 };
  const withKbDocs = trashedDocsWithKb(kb.id);
  const extraDoc = extraDocId ? findPage(extraDocId) : null;
  const restoringIds = new Set([kb.id, ...withKbDocs.map((d) => d.id), ...(extraDoc ? [extraDoc.id] : [])]);
  const nextKbData = { ...(kb.data || {}), deletedAt: null, updatedAt: Date.now() };
  delete nextKbData.trashedAt;
  kb.data = nextKbData;
  const toSave = [kb];
  for (const doc of withKbDocs) {
    const parentId = findNearestAliveAncestorId(doc, kb.id, restoringIds);
    const nextData = { ...(doc.data || {}), parentId, deletedAt: null, deleteType: null, kbId: kb.id };
    delete nextData.trashedAt;
    delete nextData.kbTitle;
    doc.data = nextData;
    toSave.push(doc);
  }
  if (extraDoc && isKnowledgeDocEntry(extraDoc)) {
    const parentId = findNearestAliveAncestorId(extraDoc, kb.id, restoringIds);
    const nextData = { ...(extraDoc.data || {}), parentId, deletedAt: null, deleteType: null, kbId: kb.id };
    delete nextData.trashedAt;
    delete nextData.kbTitle;
    extraDoc.data = nextData;
    toSave.push(extraDoc);
  }
  kbState.trashExpandedKbs.delete(kb.id);
  saveBatchKnowledgeChanges(toSave);
  return { ok: true, restoredDocCount: withKbDocs.length + (extraDoc ? 1 : 0) };
}

function restoreShellKbWithDoc(docId, origKbId) {
  const kb = findPage(origKbId);
  const doc = findPage(docId);
  if (!kb || !doc || !isKnowledgeBaseEntry(kb)) return false;
  const remainingWithKb = trashedDocsWithKb(kb.id);
  const nextKbData = { ...(kb.data || {}), deletedAt: null, updatedAt: Date.now() };
  delete nextKbData.trashedAt;
  kb.data = nextKbData;
  const nextDocData = { ...(doc.data || {}), parentId: kb.id, sortOrder: 0, deletedAt: null, deleteType: null, kbId: kb.id };
  delete nextDocData.trashedAt;
  delete nextDocData.kbTitle;
  doc.data = nextDocData;
  const convertedDocs = remainingWithKb.map((item) => {
    item.data = {
      ...(item.data || {}),
      deleteType: "deleted_alone",
      kbId: kb.id,
      kbTitle: kb.title || kb.data?.name || "未命名知识库"
    };
    return item;
  });
  kbState.trashExpandedKbs.delete(kb.id);
  saveBatchKnowledgeChanges([kb, doc, ...convertedDocs]);
  return true;
}

function openRescueDocDialog(docId) {
  const doc = findPage(docId);
  if (!doc) return;
  const activeBases = knowledgeBases();
  const optionsHtml = activeBases.length
    ? activeBases.map((kb) => `<option value="${esc(kb.id)}">${esc(kb.data?.emoji || "▤")} ${esc(kb.title || "未命名知识库")}</option>`).join("")
    : "";
  openTrashActionModal({
    eyebrow: "单篇捞出",
    title: "捞出到其他知识库",
    bodyHtml: `
      <p class="kb-trash-action-desc">将「<strong>${esc(doc.title || "无标题页面")}</strong>」恢复并迁入所选活跃知识库的根目录，原已删除知识库内的其余内容不受影响。</p>
      ${activeBases.length
        ? `<label class="field"><span>目标知识库</span><select id="kb-trash-rescue-select">${optionsHtml}</select></label>`
        : `<div class="kb-trash-action-warn">当前没有可用的活跃知识库，请先恢复一个知识库或新建知识库。</div>`}
    `,
    footerHtml: `
      <button type="button" class="button quiet" data-close="kb-trash-action-modal">取消</button>
      <button type="button" class="button primary" id="kb-trash-rescue-confirm"${activeBases.length ? "" : " disabled"}>确认捞出</button>
    `,
    onMount: (modal) => {
      modal.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => kbCtx.closeModal(btn.dataset.close)));
      kbCtx.enhanceNativeSelect?.(modal.querySelector("#kb-trash-rescue-select"), { title: "选择目标知识库" });
      modal.querySelector("#kb-trash-rescue-confirm")?.addEventListener("click", () => {
        const selectEl = modal.querySelector("#kb-trash-rescue-select");
        const targetKbId = selectEl?.value || "";
        const targetKb = findPage(targetKbId);
        if (!targetKb) return;
        if (restoreDocToTargetKb(doc.id, targetKb.id)) {
          kbCtx.closeModal("kb-trash-action-modal");
          renderKnowledgeTrashModal();
          kbCtx.render();
          kbCtx.showToast(`已将「${doc.title || "无标题页面"}」捞出至「${targetKb.title || "知识库"}」`);
        }
      });
    }
  });
}

function openRestoreDeletedKbDocDialog(doc, orig) {
  const activeBases = knowledgeBases();
  const canRestoreOrigKb = Boolean(orig.kb && !orig.isPurged);
  const withKbCount = canRestoreOrigKb ? trashedDocsWithKb(orig.kb.id).length : 0;
  const defaultMode = activeBases.length ? "other" : (canRestoreOrigKb ? "restore-kb" : "other");
  const optionsHtml = activeBases.map((kb) => `<option value="${esc(kb.id)}">${esc(kb.data?.emoji || "▤")} ${esc(kb.title || "未命名知识库")}</option>`).join("");

  openTrashActionModal({
    eyebrow: "原库已删",
    title: "选择文档恢复方式",
    bodyHtml: `
      <p class="kb-trash-action-desc">文档「<strong>${esc(doc.title || "无标题页面")}</strong>」的原属知识库「${esc(orig.kbName)}」当前在回收站中，请选择恢复方式：</p>
      <div class="kb-trash-choice-list">
        <label class="kb-trash-choice-card${defaultMode === "other" ? " is-selected" : ""}${activeBases.length ? "" : " is-disabled"}">
          <div class="kb-trash-choice-head">
            <input type="radio" name="kb-trash-restore-mode" value="other"${defaultMode === "other" ? " checked" : ""}${activeBases.length ? "" : " disabled"} />
            <strong>恢复到其他活跃知识库</strong>
          </div>
          <div class="kb-trash-choice-sub">
            ${activeBases.length
              ? `<select id="kb-trash-other-kb-select">${optionsHtml}</select>`
              : `<span class="muted-inline">暂无其他活跃知识库，可选择右侧恢复原知识库</span>`}
          </div>
        </label>
        ${canRestoreOrigKb ? `
        <label class="kb-trash-choice-card${defaultMode === "restore-kb" ? " is-selected" : ""}">
          <div class="kb-trash-choice-head">
            <input type="radio" name="kb-trash-restore-mode" value="restore-kb"${defaultMode === "restore-kb" ? " checked" : ""} />
            <strong>先恢复原知识库「${esc(orig.kbName)}」并放回该文档</strong>
          </div>
          <div class="kb-trash-choice-sub">
            <span class="kb-trash-choice-hint">默认仅恢复空壳原库并放入此文档</span>
            ${withKbCount > 0 ? `<label class="note-action-check kb-trash-subcheck">
              <input type="checkbox" id="kb-trash-restore-all-with-kb" />
              <span>一并恢复原库删除时的全部文档（共 ${withKbCount} 篇）</span>
            </label>` : ""}
          </div>
        </label>` : `<div class="kb-trash-action-warn">原知识库已被彻底删除，仅支持恢复到其他活跃知识库。</div>`}
      </div>
    `,
    footerHtml: `
      <button type="button" class="button quiet" data-close="kb-trash-action-modal">取消</button>
      <button type="button" class="button primary" id="kb-trash-restore-choice-confirm"${(!activeBases.length && !canRestoreOrigKb) ? " disabled" : ""}>确认恢复</button>
    `,
    onMount: (modal) => {
      modal.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => kbCtx.closeModal(btn.dataset.close)));
      const syncCards = () => {
        const selected = modal.querySelector('input[name="kb-trash-restore-mode"]:checked')?.value || defaultMode;
        modal.querySelectorAll(".kb-trash-choice-card").forEach((card) => {
          const radio = card.querySelector('input[type="radio"]');
          card.classList.toggle("is-selected", Boolean(radio && radio.value === selected));
        });
      };
      modal.querySelectorAll('input[name="kb-trash-restore-mode"]').forEach((r) => r.addEventListener("change", syncCards));
      const otherKbSel = modal.querySelector("#kb-trash-other-kb-select");
      const activateOtherMode = () => {
        const otherRadio = modal.querySelector('input[name="kb-trash-restore-mode"][value="other"]');
        if (otherRadio && !otherRadio.disabled) {
          otherRadio.checked = true;
          syncCards();
        }
      };
      otherKbSel?.addEventListener("focus", activateOtherMode);
      kbCtx.enhanceNativeSelect?.(otherKbSel, { title: "选择目标知识库", onOpen: activateOtherMode });
      modal.querySelector("#kb-trash-restore-all-with-kb")?.addEventListener("change", () => {
        const kbRadio = modal.querySelector('input[name="kb-trash-restore-mode"][value="restore-kb"]');
        if (kbRadio) {
          kbRadio.checked = true;
          syncCards();
        }
      });
      modal.querySelector("#kb-trash-restore-choice-confirm")?.addEventListener("click", () => {
        const mode = modal.querySelector('input[name="kb-trash-restore-mode"]:checked')?.value || defaultMode;
        if (mode === "other") {
          const targetKbId = modal.querySelector("#kb-trash-other-kb-select")?.value || "";
          const targetKb = findPage(targetKbId);
          if (!targetKb) return;
          if (restoreDocToTargetKb(doc.id, targetKb.id)) {
            kbCtx.closeModal("kb-trash-action-modal");
            renderKnowledgeTrashModal();
            kbCtx.render();
            kbCtx.showToast(`已恢复文档至「${targetKb.title || "知识库"}」`);
          }
          return;
        }
        if (mode === "restore-kb" && canRestoreOrigKb) {
          const restoreAll = Boolean(modal.querySelector("#kb-trash-restore-all-with-kb")?.checked);
          if (restoreAll) {
            const res = restoreKnowledgeBase(orig.kb.id, { extraDocId: doc.id });
            kbCtx.closeModal("kb-trash-action-modal");
            renderKnowledgeTrashModal();
            kbCtx.render();
            kbCtx.showToast(`已恢复知识库「${orig.kbName}」及 ${res.restoredDocCount} 篇文档`);
          } else {
            restoreShellKbWithDoc(doc.id, orig.kb.id);
            kbCtx.closeModal("kb-trash-action-modal");
            renderKnowledgeTrashModal();
            kbCtx.render();
            kbCtx.showToast(`已恢复知识库「${orig.kbName}」并放回「${doc.title || "无标题页面"}」`);
          }
        }
      });
    }
  });
}

function openPurgeKbConfirmDialog(kbId) {
  const kb = findPage(kbId);
  if (!kb || !isKnowledgeBaseEntry(kb)) return;
  const withKbDocs = trashedDocsWithKb(kb.id);
  const aloneDocs = trashedAloneDocs({ kbId: kb.id });
  const kbName = kb.title || kb.data?.name || "未命名知识库";

  openTrashActionModal({
    eyebrow: "彻底删除",
    title: "彻底删除知识库",
    bodyHtml: `
      <p class="kb-trash-action-desc">确定要彻底删除「<strong>${esc(kbName)}</strong>」${withKbDocs.length ? `及其随库打包的 <strong>${withKbDocs.length}</strong> 篇文档` : ""}吗？此操作无法撤销。</p>
      ${aloneDocs.length ? `
      <label class="note-action-check kb-trash-purge-check">
        <input type="checkbox" id="kb-trash-purge-alone-check" checked />
        <span>同时彻底清理此前单独删除的 ${aloneDocs.length} 篇该库文档</span>
      </label>` : ""}
    `,
    footerHtml: `
      <button type="button" class="button quiet" data-close="kb-trash-action-modal">取消</button>
      <button type="button" class="button danger" id="kb-trash-purge-kb-confirm">确认彻底删除</button>
    `,
    onMount: (modal) => {
      modal.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => kbCtx.closeModal(btn.dataset.close)));
      modal.querySelector("#kb-trash-purge-kb-confirm")?.addEventListener("click", async () => {
        const purgeAlone = aloneDocs.length ? Boolean(modal.querySelector("#kb-trash-purge-alone-check")?.checked) : false;
        kbCtx.closeModal("kb-trash-action-modal");
        const idsToPurge = new Set([kb.id, ...withKbDocs.map((d) => d.id)]);
        if (purgeAlone) {
          aloneDocs.forEach((d) => idsToPurge.add(d.id));
        } else if (aloneDocs.length) {
          const updatedAlone = aloneDocs.map((d) => {
            const nextParentId = idsToPurge.has(d.data?.parentId) ? "" : (d.data?.parentId || "");
            d.data = { ...(d.data || {}), parentId: nextParentId, kbId: kb.id, kbTitle: kbName };
            return d;
          });
          saveBatchKnowledgeChanges(updatedAlone);
        }
        await purgeEntriesByIds(idsToPurge);
        kbCtx.showToast(`已彻底删除知识库「${kbName}」`);
      });
    }
  });
}

function openEmptyTrashConfirmDialog() {
  const scopeKbId = kbState.trashScopeKbId || "";
  if (scopeKbId) {
    const scopedDocs = trashedAloneDocs({ kbId: scopeKbId });
    if (!scopedDocs.length) return;
    const kb = findPage(scopeKbId);
    const kbName = kb?.title || kb?.data?.name || "当前知识库";
    openTrashActionModal({
      eyebrow: "清空回收站",
      title: "清理当前库已删除文档",
      bodyHtml: `<p class="kb-trash-action-desc">确定要彻底清理「<strong>${esc(kbName)}</strong>」回收站中的 <strong>${scopedDocs.length}</strong> 篇已删除文档吗？此操作无法撤销。</p>`,
      footerHtml: `
        <button type="button" class="button quiet" data-close="kb-trash-action-modal">取消</button>
        <button type="button" class="button danger" id="kb-trash-empty-confirm">确认清理</button>
      `,
      onMount: (modal) => {
        modal.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => kbCtx.closeModal(btn.dataset.close)));
        modal.querySelector("#kb-trash-empty-confirm")?.addEventListener("click", async () => {
          kbCtx.closeModal("kb-trash-action-modal");
          const idsToPurge = new Set(scopedDocs.map((d) => d.id));
          const updatedChildren = [];
          for (const entry of kbCtx.getEntries()) {
            if (isKnowledgeDocEntry(entry) && isKnowledgeTrashed(entry) && !idsToPurge.has(entry.id) && idsToPurge.has(entry.data?.parentId)) {
              entry.data = { ...(entry.data || {}), parentId: scopeKbId, kbId: scopeKbId, kbTitle: kbName };
              updatedChildren.push(entry);
            }
          }
          if (updatedChildren.length) saveBatchKnowledgeChanges(updatedChildren);
          await purgeEntriesByIds(idsToPurge);
          kbCtx.showToast(`已清理「${kbName}」回收站`);
        });
      }
    });
    return;
  }

  const allTrashed = trashedKnowledgePages();
  if (!allTrashed.length) return;
  const aloneCount = trashedAloneDocs().length;
  const kbCount = trashedKnowledgeBases().length;
  const summaryParts = [];
  if (aloneCount) summaryParts.push(`${aloneCount} 篇已删除文档`);
  if (kbCount) summaryParts.push(`${kbCount} 个已删除知识库`);
  const summaryText = summaryParts.length ? summaryParts.join("和 ") : `${allTrashed.length} 项内容`;

  openTrashActionModal({
    eyebrow: "清空回收站",
    title: "清空全部回收站",
    bodyHtml: `<p class="kb-trash-action-desc">确定要彻底清空回收站中的 <strong>${esc(summaryText)}</strong>（含库内打包文档）吗？此操作无法撤销。</p>`,
    footerHtml: `
      <button type="button" class="button quiet" data-close="kb-trash-action-modal">取消</button>
      <button type="button" class="button danger" id="kb-trash-empty-confirm">确认清空</button>
    `,
    onMount: (modal) => {
      modal.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => kbCtx.closeModal(btn.dataset.close)));
      modal.querySelector("#kb-trash-empty-confirm")?.addEventListener("click", async () => {
        kbCtx.closeModal("kb-trash-action-modal");
        await purgeEntriesByIds(new Set(allTrashed.map((p) => p.id)));
        kbCtx.showToast("知识库回收站已清空");
      });
    }
  });
}

async function purgeSingleDoc(docId) {
  const doc = findPage(docId);
  if (!doc) return;
  const orig = getOriginalKbInfo(doc);
  const relinkedChildren = [];
  for (const entry of kbCtx.getEntries()) {
    if (isKnowledgeDocEntry(entry) && isKnowledgeTrashed(entry) && entry.id !== doc.id && entry.data?.parentId === doc.id) {
      entry.data = {
        ...(entry.data || {}),
        parentId: doc.data?.parentId || orig.kbId || "",
        ...(orig.kbId ? { kbId: orig.kbId, kbTitle: orig.kbName } : {})
      };
      relinkedChildren.push(entry);
    }
  }
  if (relinkedChildren.length) saveBatchKnowledgeChanges(relinkedChildren);
  await purgeEntriesByIds(new Set([doc.id]));
  kbCtx.showToast("文档已彻底删除");
}

function bindKnowledgeTrashModalEvents() {
  if (kbState.trashModalBound) return;
  kbState.trashModalBound = true;
  document.querySelectorAll("[data-kb-trash-tab]").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      const nextTab = tabBtn.dataset.kbTrashTab === "kbs" ? "kbs" : "docs";
      kbState.trashTab = nextTab;
      if (nextTab === "kbs" && kbState.trashScopeKbId) {
        kbState.trashScopeKbId = "";
      }
      renderKnowledgeTrashModal();
    });
  });
  const searchInput = document.querySelector("#kb-trash-search-input");
  searchInput?.addEventListener("input", () => {
    kbState.trashSearch = searchInput.value || "";
    renderKnowledgeTrashModal();
  });
  document.querySelector("#kb-trash-empty-btn")?.addEventListener("click", openEmptyTrashConfirmDialog);
}

function renderKnowledgeTrashModal() {
  bindKnowledgeTrashModalEvents();
  const container = document.querySelector("#kb-trash-list");
  const emptyBtn = document.querySelector("#kb-trash-empty-btn");
  const docsCountEl = document.querySelector("#kb-trash-docs-count");
  const kbsCountEl = document.querySelector("#kb-trash-kbs-count");
  const docsTabBtn = document.querySelector("#kb-trash-tab-docs");
  const kbsTabBtn = document.querySelector("#kb-trash-tab-kbs");
  const scopeBarEl = document.querySelector("#kb-trash-scope-bar");
  const subtitleEl = document.querySelector("#kb-trash-subtitle");
  if (!container) return;

  const scopeKbId = kbState.trashScopeKbId || "";
  const scopedKb = scopeKbId ? findPage(scopeKbId) : null;
  if (scopeKbId && (!scopedKb || isKnowledgeTrashed(scopedKb))) {
    kbState.trashScopeKbId = "";
  }
  const activeScopeKbId = kbState.trashScopeKbId || "";

  const allAloneDocs = trashedAloneDocs({ kbId: activeScopeKbId });
  const allTrashedKbs = trashedKnowledgeBases();
  const nowMs = Date.now();
  const q = kbState.trashSearch.trim().toLowerCase();

  if (subtitleEl) {
    subtitleEl.textContent = `删除的内容将保留 ${KB_TRASH_RETENTION_DAYS} 天，到期后自动彻底清理`;
  }
  if (docsCountEl) docsCountEl.textContent = String(allAloneDocs.length);
  if (kbsCountEl) kbsCountEl.textContent = String(allTrashedKbs.length);
  if (docsTabBtn) {
    const active = kbState.trashTab !== "kbs";
    docsTabBtn.classList.toggle("active", active);
    docsTabBtn.setAttribute("aria-selected", String(active));
  }
  if (kbsTabBtn) {
    const active = kbState.trashTab === "kbs";
    kbsTabBtn.classList.toggle("active", active);
    kbsTabBtn.setAttribute("aria-selected", String(active));
  }
  if (emptyBtn) {
    emptyBtn.innerHTML = `${KB_TRASH_SVG}<span>清空回收站</span>`;
    emptyBtn.hidden = activeScopeKbId ? !allAloneDocs.length : (!allAloneDocs.length && !allTrashedKbs.length);
  }
  if (scopeBarEl) {
    if (activeScopeKbId && scopedKb) {
      scopeBarEl.hidden = false;
      scopeBarEl.innerHTML = `<span>当前仅显示「<strong>${esc(scopedKb.title || scopedKb.data?.name || "当前知识库")}</strong>」的已删除文档</span><button type="button" class="kb-trash-scope-clear" data-kb-trash-clear-scope>查看全部回收站</button>`;
      scopeBarEl.querySelector("[data-kb-trash-clear-scope]")?.addEventListener("click", () => {
        kbState.trashScopeKbId = "";
        renderKnowledgeTrashModal();
      });
    } else {
      scopeBarEl.hidden = true;
      scopeBarEl.innerHTML = "";
    }
  }

  if (kbState.trashTab === "kbs") {
    const filteredKbs = q
      ? allTrashedKbs.filter((kb) => {
        const kbText = `${kb.title || ""} ${kb.data?.name || ""} ${kb.data?.description || ""}`.toLowerCase();
        if (kbText.includes(q)) return true;
        return trashedDocsWithKb(kb.id).some((d) => `${d.title || ""} ${d.content || ""}`.toLowerCase().includes(q));
      })
      : allTrashedKbs;

    if (!filteredKbs.length) {
      container.innerHTML = `<div class="note-trash-empty">${q ? "没有找到匹配的已删除知识库。" : "暂无已删除知识库。"}</div>`;
      return;
    }

    container.innerHTML = filteredKbs.map((kb) => {
      const withKbDocs = trashedDocsWithKb(kb.id);
      const isExpanded = kbState.trashExpandedKbs.has(kb.id);
      const deletedMs = toTimestampMs(kb.data?.deletedAt ?? kb.data?.trashedAt, nowMs);
      const dateStr = formatTrashDate(deletedMs);
      const remainDays = getTrashRemainingDays(deletedMs, nowMs);
      const filteredPreviewDocs = q
        ? withKbDocs.filter((d) => `${d.title || ""} ${d.content || ""}`.toLowerCase().includes(q) || `${kb.title || ""} ${kb.data?.name || ""}`.toLowerCase().includes(q))
        : withKbDocs;

      return `<article class="kb-trash-kb-card${isExpanded ? " is-expanded" : ""}" data-kb-trash-kb="${esc(kb.id)}">
        <div class="kb-trash-kb-head">
          <div class="kb-trash-kb-left">
            <span class="kb-trash-kb-icon-wrap">${renderPageIconHtml(kb, { size: 22, fallback: "▤", className: "kb-trash-kb-icon" })}</span>
            <div class="kb-trash-kb-info">
              <div class="kb-trash-kb-title-row">
                <strong class="kb-trash-kb-name">${esc(kb.title || kb.data?.name || "未命名知识库")}</strong>
                <span class="kb-trash-count-pill">内含 ${withKbDocs.length} 篇文档</span>
              </div>
              <div class="kb-trash-meta">删除于 ${esc(dateStr)} · 剩余 ${remainDays} 天</div>
            </div>
          </div>
          <div class="kb-trash-item-actions">
            <button type="button" class="kb-trash-preview-btn" data-kb-trash-toggle-preview="${esc(kb.id)}" aria-expanded="${isExpanded ? "true" : "false"}">${isExpanded ? "收起预览 ▴" : "预览内容 ▾"}</button>
            <button type="button" class="kb-trash-restore-btn" data-kb-trash-restore-kb="${esc(kb.id)}">恢复整库</button>
            <button type="button" class="kb-trash-purge-btn" data-kb-trash-purge-kb="${esc(kb.id)}">彻底删除</button>
          </div>
        </div>
        ${isExpanded ? `<div class="kb-trash-kb-preview">
          <div class="kb-trash-preview-hint">${KB_INFO_SVG}<span>注：仅包含删除库时仍存活的文档；此前单独删除的文档仍保留在「已删除文档」中</span></div>
          ${filteredPreviewDocs.length
            ? `<div class="kb-trash-preview-list">${filteredPreviewDocs.map((doc) => `<div class="kb-trash-preview-row">
                <span class="kb-trash-preview-doc">${KB_DOC_ICON_SVG}<span class="kb-trash-preview-doc-title">${esc(doc.title || "无标题页面")}</span></span>
                <button type="button" class="kb-trash-rescue-btn" data-kb-trash-rescue="${esc(doc.id)}">捞出到其他库</button>
              </div>`).join("")}</div>`
            : `<div class="kb-trash-preview-empty">${q ? "该知识库内没有匹配的文档。" : "该知识库删除时没有包含存活文档。"}</div>`}
        </div>` : ""}
      </article>`;
    }).join("");

    container.querySelectorAll("[data-kb-trash-toggle-preview]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kbId = btn.dataset.kbTrashTogglePreview;
        if (kbState.trashExpandedKbs.has(kbId)) kbState.trashExpandedKbs.delete(kbId);
        else kbState.trashExpandedKbs.add(kbId);
        renderKnowledgeTrashModal();
      });
    });
    container.querySelectorAll("[data-kb-trash-restore-kb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kbId = btn.dataset.kbTrashRestoreKb;
        const kb = findPage(kbId);
        if (!kb) return;
        const res = restoreKnowledgeBase(kbId);
        if (res.ok) {
          renderKnowledgeTrashModal();
          kbCtx.render();
          kbCtx.showToast(res.restoredDocCount ? `已恢复知识库「${kb.title || "知识库"}」（含 ${res.restoredDocCount} 篇文档）` : `已恢复知识库「${kb.title || "知识库"}」`);
        }
      });
    });
    container.querySelectorAll("[data-kb-trash-purge-kb]").forEach((btn) => {
      btn.addEventListener("click", () => openPurgeKbConfirmDialog(btn.dataset.kbTrashPurgeKb));
    });
    container.querySelectorAll("[data-kb-trash-rescue]").forEach((btn) => {
      btn.addEventListener("click", () => openRescueDocDialog(btn.dataset.kbTrashRescue));
    });
    return;
  }

  const filteredDocs = q
    ? allAloneDocs.filter((page) => {
      const orig = getOriginalKbInfo(page);
      return `${page.title || ""} ${page.content || ""} ${orig.kbName}`.toLowerCase().includes(q);
    })
    : allAloneDocs;

  if (!filteredDocs.length) {
    container.innerHTML = `<div class="note-trash-empty">${q ? "没有找到匹配的已删除文档。" : (activeScopeKbId ? "当前知识库下没有已删除文档。" : "暂无已删除文档。")}</div>`;
    return;
  }

  container.innerHTML = filteredDocs.map((page) => {
    const orig = getOriginalKbInfo(page);
    const deletedMs = toTimestampMs(page.data?.deletedAt ?? page.data?.trashedAt, nowMs);
    const dateStr = formatTrashDate(deletedMs);
    const remainDays = getTrashRemainingDays(deletedMs, nowMs);
    return `<article class="kb-trash-doc-card" data-kb-trash-doc="${esc(page.id)}">
      <div class="kb-trash-doc-left">
        <span class="kb-trash-doc-icon-wrap">${renderPageIconHtml(page, { size: 17, className: "kb-trash-doc-icon" })}</span>
        <div class="kb-trash-doc-info">
          <div class="kb-trash-doc-title-row">
            <strong class="kb-trash-doc-title">${esc(page.title || "无标题页面")}</strong>
          </div>
          <div class="kb-trash-meta">
            <span>来自：${esc(orig.kbName)}</span>${orig.isDeleted ? `<span class="kb-trash-orig-deleted-tag">原库已删</span>` : ""}<span> · 删除于 ${esc(dateStr)} · 剩余 ${remainDays} 天</span>
          </div>
        </div>
      </div>
      <div class="kb-trash-item-actions">
        <button type="button" class="kb-trash-restore-btn" data-kb-trash-restore="${esc(page.id)}">恢复</button>
        <button type="button" class="kb-trash-purge-btn" data-kb-trash-purge="${esc(page.id)}">彻底删除</button>
      </div>
    </article>`;
  }).join("");

  container.querySelectorAll("[data-kb-trash-restore]").forEach((btn) => {
    btn.addEventListener("click", () => restoreAloneDocToOriginalKb(btn.dataset.kbTrashRestore));
  });
  container.querySelectorAll("[data-kb-trash-purge]").forEach((btn) => {
    btn.addEventListener("click", () => { void purgeSingleDoc(btn.dataset.kbTrashPurge); });
  });
}

function trashKnowledgeNodes(ids = []) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const targets = uniqueIds.map(findPage).filter((p) => p && !isKnowledgeTrashed(p));
  if (!targets.length) return;
  const nowIso = new Date().toISOString();
  const nowMs = toTimestampMs(nowIso);
  const trashedSet = new Set();
  const changed = [];
  const activeKbsToTouch = new Set();

  for (const target of targets) {
    if (isKnowledgeBaseEntry(target)) {
      if (!trashedSet.has(target.id)) {
        trashedSet.add(target.id);
        target.data = { ...(target.data || {}), trashedAt: nowIso, deletedAt: nowMs };
        changed.push(target);
      }
      const aliveDocs = knowledgeDocs({ includeTrashed: false });
      for (const doc of aliveDocs) {
        if (trashedSet.has(doc.id)) continue;
        if (getRawRootKbId(doc) !== target.id) continue;
        trashedSet.add(doc.id);
        doc.data = {
          ...(doc.data || {}),
          trashedAt: nowIso,
          deletedAt: nowMs,
          deleteType: "deleted_with_kb",
          kbId: target.id,
          kbTitle: target.title || target.data?.name || "未命名知识库"
        };
        changed.push(doc);
      }
    } else {
      const markAloneSubtree = (pid) => {
        if (trashedSet.has(pid)) return;
        const p = findPage(pid);
        if (!p || isKnowledgeTrashed(p) || isKnowledgeBaseEntry(p)) return;
        const origKb = getRawRootKb(p);
        trashedSet.add(p.id);
        p.data = {
          ...(p.data || {}),
          trashedAt: nowIso,
          deletedAt: nowMs,
          deleteType: "deleted_alone",
          ...(origKb ? { kbId: origKb.id, kbTitle: origKb.title || origKb.data?.name || "未命名知识库" } : {})
        };
        changed.push(p);
        if (origKb && !isKnowledgeTrashed(origKb) && !trashedSet.has(origKb.id)) {
          activeKbsToTouch.add(origKb);
        }
        childrenOf(pid).forEach((child) => markAloneSubtree(child.id));
      };
      markAloneSubtree(target.id);
    }
  }

  for (const kb of activeKbsToTouch) {
    if (!trashedSet.has(kb.id)) {
      kb.data = { ...(kb.data || {}), updatedAt: nowMs };
      changed.push(kb);
    }
  }

  saveBatchKnowledgeChanges(changed);
  trashedSet.forEach((tid) => kbState.selectedPages.delete(tid));

  if (kbState.layout) {
    kbState.layout = sanitizeSplitNode(kbState.layout, true) || { type: "pane", id: "pane-1", tabs: [], activeTabId: "" };
    const panes = collectPanes(kbState.layout);
    if (!findPane(kbState.activePaneId)) kbState.activePaneId = panes[0]?.id || "pane-1";
    saveSplitLayout();
  }
  if (kbState.activeKbId && trashedSet.has(kbState.activeKbId)) {
    setActiveKbId(null);
    kbState.activePageId = "";
  } else if (trashedSet.has(kbState.activePageId) || findPage(kbState.activePageId)?.data?.trashedAt) {
    const activePane = findPane(kbState.activePaneId) || collectPanes(kbState.layout)[0];
    const sameKbNext = kbState.activeKbId ? (childrenOf(kbState.activeKbId)[0] || findPage(kbState.activeKbId)) : knowledgePages()[0];
    kbState.activePageId = activePane?.activeTabId || sameKbNext?.id || "";
  }
  kbCtx.render();
  kbCtx.showToast(targets.length > 1 ? `已将 ${targets.length} 项移入回收站` : "已移入回收站");
}

function trashKnowledgePage(id) {
  trashKnowledgeNodes([id]);
}

function duplicateKnowledgePage(id, paneId = "") {
  const src = findPage(id);
  if (!src) return;
  const blocks = ensureKnowledgeBlocks(src).map(cloneBlockDeep);
  void createKnowledgePage({
    parentId: src.data?.parentId || "",
    title: `${src.title || "无标题页面"} (副本)`,
    emoji: src.data?.emoji || "📄",
    blocks,
    focusTitle: false,
    paneId
  });
  kbCtx.showToast("已复制页面");
}

function getActivePaneEl() {
  return (kbState.activePaneId && document.querySelector(`[data-kb-pane="${CSS.escape(kbState.activePaneId)}"]`))
    || document.querySelector("[data-kb-pane]");
}

function getPanePage(paneEl) {
  const pid = paneEl?.dataset?.kbPageId || kbState.activePageId;
  return pid ? findPage(pid) : null;
}

function focusBlockElement(blockId, toEnd = true, paneEl = null) {
  const scope = paneEl || getActivePaneEl() || document;
  const el = scope.querySelector(`[data-kb-editable="${CSS.escape(blockId)}"], [data-kb-code-input="${CSS.escape(blockId)}"]`);
  if (!el) return;
  el.focus();
  if (el.isContentEditable) {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(!toEnd);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }
}

function positionAnchoredMenu(menu, anchorEl, offsetX = 0) {
  if (!menu || !anchorEl || !anchorEl.isConnected) return;
  OverlayStore.positionPopoverElement(menu, anchorEl, { placement: "bottom-start", offset: 4, margin: 12 });
  if (offsetX) {
    const curLeft = parseFloat(menu.style.left) || 12;
    const w = menu.offsetWidth || 240;
    menu.style.left = `${Math.round(Math.max(12, Math.min(window.innerWidth - w - 12, curLeft + offsetX)))}px`;
  }
}

function renderCompactBlockPalette({ activeType = "", attr = "data-kb-bact", prefix = "type:" } = {}) {
  const mkBtn = (type, html, title) => `<button type="button" class="kb-convert-icon-btn${activeType === type ? " is-current" : ""}" ${attr}="${prefix}${type}" title="${title}" aria-label="${title}">${html}</button>`;
  const olSvg = `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><text x="2.2" y="8" font-size="6.5" font-weight="700" stroke="none" fill="currentColor">1</text><text x="2.2" y="15.5" font-size="6.5" font-weight="700" stroke="none" fill="currentColor">2</text><line x1="8.5" y1="6" x2="17" y2="6"/><line x1="8.5" y1="10" x2="17" y2="10"/><line x1="8.5" y1="14" x2="17" y2="14"/></svg>`;
  const ulSvg = `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="14" r="1.2" fill="currentColor" stroke="none"/><line x1="8.5" y1="6" x2="17" y2="6"/><line x1="8.5" y1="10" x2="17" y2="10"/><line x1="8.5" y1="14" x2="17" y2="14"/></svg>`;
  const todoSvg = `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="14" height="14" rx="3"/><polyline points="6.5 10.2 9 12.6 13.8 7.6"/></svg>`;
  const codeSvg = `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/><polyline points="7.5 8 5.5 10 7.5 12"/><polyline points="12.5 8 14.5 10 12.5 12"/><line x1="10.8" y1="7.5" x2="9.2" y2="12.5"/></svg>`;
  const infoSvg = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><rect x="2" y="4" width="16" height="12" rx="2.5" fill="#dceafd"/><line x1="5.5" y1="8.5" x2="14.5" y2="8.5" stroke="#2b7de9" stroke-width="1.7" stroke-linecap="round"/><line x1="5.5" y1="12" x2="11" y2="12" stroke="#2b7de9" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  const quoteSvg = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke-linecap="round"><line x1="4" y1="4.5" x2="4" y2="15.5" stroke="#8e8d89" stroke-width="2"/><line x1="8" y1="6" x2="16" y2="6" stroke="#c8c7c2" stroke-width="1.5"/><line x1="8" y1="10" x2="16" y2="10" stroke="#c8c7c2" stroke-width="1.5"/><line x1="8" y1="14" x2="13.5" y2="14" stroke="#c8c7c2" stroke-width="1.5"/></svg>`;
  return `<div class="kb-convert-compact">
    <div class="kb-convert-row-icons">
      ${[1, 2, 3, 4, 5, 6].map((n) => mkBtn(`h${n}`, `H<sub>${n}</sub>`, `${n}级标题`)).join("")}
    </div>
    <div class="kb-convert-row-icons5">
      ${mkBtn("paragraph", `<span style="font-family:Georgia,serif;font-size:15px">T</span>`, "正文")}
      ${mkBtn("ol", olSvg, "有序列表")}
      ${mkBtn("ul", ulSvg, "无序列表")}
      ${mkBtn("todo", todoSvg, "待办清单")}
      ${mkBtn("code", codeSvg, "代码块")}
    </div>
    <div class="kb-convert-row-rich">
      <button type="button" class="kb-convert-rich-btn${activeType === "card:info" ? " is-current" : ""}" ${attr}="${prefix}card:info" title="信息卡"><span class="kb-convert-rich-ico">${infoSvg}</span><span>信息卡</span></button>
      <button type="button" class="kb-convert-rich-btn${activeType === "quote" ? " is-current" : ""}" ${attr}="${prefix}quote" title="引用块"><span class="kb-convert-rich-ico">${quoteSvg}</span><span>引用块</span></button>
    </div>
  </div>`;
}

function renderSlashMenu(blockId, paneEl = null) {
  const scope = paneEl || getActivePaneEl();
  const menu = getKbSlashMenuEl();
  if (!menu) return;
  if (!kbState.slash) { OverlayStore.closePopoverIf("kb-slash-menu"); return; }
  const q = kbState.slash.query.toLowerCase();
  const matches = KB_SLASH_COMMANDS.filter((cmd) => !q || cmd.label.toLowerCase().includes(q) || cmd.keywords.toLowerCase().includes(q));
  if (!matches.length) { OverlayStore.closePopoverIf("kb-slash-menu"); return; }
  kbState.slash.matches = matches;
  kbState.slash.activeIndex = Math.min(kbState.slash.activeIndex, matches.length - 1);
  const blockEl = scope?.querySelector(`[data-kb-block="${CSS.escape(blockId)}"] .kb-block-content`) || null;
  const renderSlashItem = (cmd, idx) => {
    const isAtom = Boolean(cmd.atom);
    const atomMeta = isAtom ? ATOM_COMPONENTS.find((a) => a.type === cmd.type) : null;
    const iconHtml = isAtom && ATOM_TOOL_SVGS[cmd.type]
      ? `<span class="kb-slash-atom-ico">${ATOM_TOOL_SVGS[cmd.type]}</span>`
      : `<span>${esc(cmd.icon)}</span>`;
    if (isAtom && atomMeta) {
      return `<button type="button" class="kb-float-item kb-slash-atom-item${idx === kbState.slash.activeIndex ? " active" : ""}" data-kb-slash-pick="${cmd.type}">${iconHtml}<span class="kb-slash-atom-meta"><b>${esc(atomMeta.label)}</b><small>${esc(atomMeta.desc)}</small></span></button>`;
    }
    return `<button type="button" class="kb-float-item${idx === kbState.slash.activeIndex ? " active" : ""}" data-kb-slash-pick="${cmd.type}">${iconHtml}<b>${esc(cmd.label)}</b></button>`;
  };
  if (!q) {
    const atoms = matches.filter((cmd) => cmd.atom);
    const rest = matches.filter((cmd) => !cmd.compact && !cmd.atom);
    menu.innerHTML = `<div class="kb-menu-label">原子组件</div><div class="kb-slash-atom-list">${atoms.map((cmd) => renderSlashItem(cmd, matches.indexOf(cmd))).join("")}</div>`
      + renderCompactBlockPalette({ attr: "data-kb-slash-pick", prefix: "" })
      + (rest.length ? `<div class="kb-menu-label">更多块与卡片</div>` + rest.map((cmd) => renderSlashItem(cmd, matches.indexOf(cmd))).join("") : "");
  } else {
    menu.innerHTML = matches.map((cmd, idx) => renderSlashItem(cmd, idx)).join("");
  }
  OverlayStore.openPopover({
    id: "kb-slash-menu",
    type: "kb-slash-menu",
    el: menu,
    anchorEl: blockEl,
    updateIfSame: true,
    placement: "bottom-start",
    offset: 4,
    onClose: () => { kbState.slash = null; }
  });
  menu.querySelector(".kb-float-item.active")?.scrollIntoView?.({ block: "nearest" });
  menu.querySelectorAll("[data-kb-slash-pick]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => { e.preventDefault(); applySlashCommand(btn.dataset.kbSlashPick, scope); });
  });
}

function applySlashCommand(type, paneEl = null) {
  const scope = paneEl || getActivePaneEl();
  const page = getPanePage(scope);
  if (!page || !kbState.slash) return;
  pushUndoSnapshot(page);
  const blocks = ensureKnowledgeBlocks(page);
  const block = blocks.find((b) => b.id === kbState.slash.blockId);
  if (!block) return;
  if (block.type === "toggle" && block.detail) {
    kbCtx.showToast("请先移出折叠详情，再转换块类型");
    return;
  }
  if (type.startsWith("card:")) {
    const style = type.slice(5) || "cover";
    const cardObj = createCardData(style, { id: block.id });
    Object.assign(block, cardObj, { type: "card" });
    block.html = "";
    block.text = "";
  } else if (isAtomBlockType(type)) {
    const atomObj = createBlock(type, { id: block.id });
    Object.assign(block, atomObj);
    kbState.selectedAtomId = block.id;
  } else {
    block.type = type;
    if (type === "toggle") block.detail = "";
    block.html = "";
    block.text = "";
    if (type === "table") block.rows = [["维度", "方案 A", "方案 B"], ["要点", "", ""]];
  }
  kbState.slash = null;
  OverlayStore.closePopoverIf("kb-slash-menu");
  savePage(page);
  rerenderBlocksOnly(page);
  if (isAtomBlockType(type)) {
    const titleEl = scope?.querySelector(`[data-kb-atom-target="${CSS.escape(block.id)}"][data-kb-atom-field="title"]`);
    titleEl?.focus?.();
  } else if (!type.startsWith("card:")) {
    focusBlockElement(block.id, true, scope);
  }
}

function renderLinkMenu(blockId, paneEl = null) {
  const scope = paneEl || getActivePaneEl();
  const menu = getKbLinkMenuEl();
  if (!menu) return;
  if (!kbState.linkPicker) { OverlayStore.closePopoverIf("kb-link-menu"); return; }
  const q = kbState.linkPicker.query.toLowerCase();
  const matches = knowledgePages().filter((p) => (p.title || "无标题页面").toLowerCase().includes(q)).slice(0, 8);
  if (!matches.length) { OverlayStore.closePopoverIf("kb-link-menu"); return; }
  kbState.linkPicker.matches = matches;
  kbState.linkPicker.activeIndex = Math.min(kbState.linkPicker.activeIndex, matches.length - 1);
  const blockEl = scope?.querySelector(`[data-kb-block="${CSS.escape(blockId)}"] .kb-block-content`) || null;
  menu.innerHTML = matches.map((p, idx) => `<button type="button" class="kb-float-item${idx === kbState.linkPicker.activeIndex ? " active" : ""}" data-kb-link-pick="${esc(p.id)}"><span>${esc(p.data?.emoji || "📄")}</span><b>${esc(p.title || "无标题页面")}</b></button>`).join("");
  OverlayStore.openPopover({
    id: "kb-link-menu",
    type: "kb-link-menu",
    el: menu,
    anchorEl: blockEl,
    updateIfSame: true,
    placement: "bottom-start",
    offset: 4,
    onClose: () => { kbState.linkPicker = null; }
  });
  menu.querySelectorAll("[data-kb-link-pick]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => { e.preventDefault(); insertWikiLink(btn.dataset.kbLinkPick, scope); });
  });
}

function insertWikiLink(targetId, paneEl = null) {
  const scope = paneEl || getActivePaneEl();
  const page = getPanePage(scope);
  const target = findPage(targetId);
  if (!page || !target || !kbState.linkPicker) return;
  const blocks = ensureKnowledgeBlocks(page);
  const block = blocks.find((b) => b.id === kbState.linkPicker.blockId);
  const editable = scope?.querySelector(`[data-kb-editable="${CSS.escape(kbState.linkPicker.blockId)}"]`);
  if (!block || !editable) return;
  const rawHtml = editable.innerHTML;
  const cleaned = rawHtml.replace(/(?:\[\[[^\]]*|@[^@\s<]*)$/, "");
  const linkHtml = `<a href="#kb-${esc(target.id)}" class="kb-inline-link" data-kb-link="${esc(target.id)}">${esc(target.data?.emoji || "📄")} ${esc(target.title || "无标题页面")}</a>&nbsp;`;
  block.html = sanitizeInlineHtml(cleaned + linkHtml);
  block.text = stripHtmlText(block.html);
  kbState.linkPicker = null;
  OverlayStore.closePopoverIf("kb-link-menu");
  editable.innerHTML = block.html;
  savePage(page);
  focusBlockElement(block.id, true, scope);
}

function openBlockActionMenu(blockId, anchorEl) {
  const scope = anchorEl?.closest?.("[data-kb-pane]") || getActivePaneEl();
  const menu = getKbBlockMenuEl();
  if (!menu) return;
  const page = getPanePage(scope);
  const curBlock = page ? ensureKnowledgeBlocks(page).find((b) => b.id === blockId) : null;
  const activeType = curBlock?.type === "card" ? `card:${curBlock.cardStyle || "info"}` : (curBlock?.type || "");
  menu.innerHTML = `
    <button type="button" class="kb-menu-item" data-kb-bact="duplicate">复制块/子树<span class="kb-menu-shortcut"> (⌘D)</span></button>
    <button type="button" class="kb-menu-item" data-kb-bact="copy-subtree">复制到剪贴板</button>
    <button type="button" class="kb-menu-item" data-kb-bact="move-page">移动到其他页面…</button>
    <button type="button" class="kb-menu-item" data-kb-bact="up">上移<span class="kb-menu-shortcut"> (Alt+↑)</span></button>
    <button type="button" class="kb-menu-item" data-kb-bact="down">下移<span class="kb-menu-shortcut"> (Alt+↓)</span></button>
    <div class="kb-menu-label">转换为</div>
    ${renderCompactBlockPalette({ activeType, attr: "data-kb-bact", prefix: "type:" })}
    <button type="button" class="kb-menu-item danger" data-kb-bact="delete">删除块/子树</button>
  `;
  OverlayStore.openPopover({
    id: `kb-block-menu:${blockId}`,
    type: "kb-block-menu",
    el: menu,
    anchorEl,
    placement: "bottom-start",
    offset: 4
  });
  menu.querySelectorAll("[data-kb-bact]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const act = btn.dataset.kbBact;
      const page = getPanePage(scope);
      if (!page) { OverlayStore.closePopover("action"); return; }
      const blocks = ensureKnowledgeBlocks(page);
      const idx = blocks.findIndex((b) => b.id === blockId);
      if (idx < 0) { OverlayStore.closePopover("action"); return; }
      const [start, end] = getBlockSubtreeRange(blocks, idx);
      const count = end - start + 1;

      if (act === "copy-subtree") {
        OverlayStore.closePopover("action");
        void writeBlocksToClipboard(blocks.slice(start, end + 1)).then(() => {
          kbCtx.showToast(count > 1 ? `已复制子树（${count} 块）` : "已复制当前块");
        });
        return;
      }
      if (act === "move-page") {
        const targets = knowledgePages().filter((p) => p.id !== page.id);
        if (!targets.length) {
          OverlayStore.closePopover("action");
          kbCtx.showToast("暂无其他可移入的页面");
          return;
        }
        menu.innerHTML = `<div class="kb-menu-label">移动到页面 (${count} 块)</div>`
          + targets.slice(0, 14).map((p) => `<button type="button" class="kb-menu-item" data-kb-bmove="${esc(p.id)}"><span>${esc(p.data?.emoji || "📄")} ${esc(p.title || "无标题页面")}</span></button>`).join("");
        OverlayStore.repositionActivePopover();
        menu.querySelectorAll("[data-kb-bmove]").forEach((item) => {
          item.addEventListener("click", (ev) => {
            ev.stopPropagation();
            OverlayStore.closePopover("action");
            const targetPage = findPage(item.dataset.kbBmove);
            if (!targetPage) return;
            pushUndoSnapshot(page);
            const targetBlocks = ensureKnowledgeBlocks(targetPage);
            const moved = blocks.splice(start, count);
            if (!blocks.length) blocks.push(createBlock("paragraph"));
            targetBlocks.push(...moved.map(cloneBlockDeep));
            savePage(page, { immediate: true });
            savePage(targetPage, { immediate: true });
            rerenderBlocksOnly(page);
            kbCtx.showToast(`已将 ${count} 块移至「${targetPage.title || "无标题页面"}」`);
          });
        });
        return;
      }

      OverlayStore.closePopover("action");
      pushUndoSnapshot(page);
      if (act === "delete") {
        if (count >= blocks.length) {
          blocks.splice(0, blocks.length, createBlock("paragraph"));
        } else {
          blocks.splice(start, count);
        }
      } else if (act === "duplicate") {
        const { cloned } = cloneBlockSubtree(blocks, idx);
        blocks.splice(end + 1, 0, ...cloned);
      } else if (act === "up" && start > 0) {
        const moved = blocks.splice(start, count);
        let insertAt = start - 1;
        const prevLvl = HEADING_LEVEL[blocks[insertAt]?.type] || 0;
        if (!prevLvl && insertAt > 0) {
          // If previous block is inside a toggle subtree, jump before that toggle root
          for (let k = insertAt; k >= 0; k -= 1) {
            if (blocks[k].type === "toggle") {
              const [, tEnd] = getBlockSubtreeRange(blocks, k);
              if (tEnd >= insertAt) { insertAt = k; break; }
            }
          }
        }
        blocks.splice(insertAt, 0, ...moved);
      } else if (act === "down" && end < blocks.length - 1) {
        const moved = blocks.splice(start, count);
        const [, nextEnd] = getBlockSubtreeRange(blocks, start);
        blocks.splice(nextEnd + 1, 0, ...moved);
      } else if (act.startsWith("type:")) {
        const nextType = act.slice(5);
        if (blocks[idx].type === "toggle" && blocks[idx].detail && nextType !== "toggle") {
          kbCtx.showToast("请先移出折叠详情，再转换块类型");
          return;
        }
        if (nextType === "toggle") blocks[idx].detail ??= "";
        if (nextType === "card:info") {
          const infoCard = createCardData("info", { id: blocks[idx].id, bodyHtml: blocks[idx].html || "", summary: blocks[idx].text || "" });
          Object.assign(blocks[idx], infoCard, { type: "card" });
        } else {
          blocks[idx].type = nextType;
        }
      }
      savePage(page);
      rerenderBlocksOnly(page);
    });
  });
}

function updateBubbleMenu() {
  if (kbState.isDraggingSelection) { OverlayStore.closePopoverIf("kb-bubble-bar"); return; }
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) { OverlayStore.closePopoverIf("kb-bubble-bar"); return; }
  const anchorEl = sel.anchorNode?.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode?.parentElement;
  if (!anchorEl?.closest?.("[data-kb-editable], [data-kb-card-editable]")) { OverlayStore.closePopoverIf("kb-bubble-bar"); return; }
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  if (!rect || (!rect.width && !rect.height)) { OverlayStore.closePopoverIf("kb-bubble-bar"); return; }
  const bar = getKbBubbleBarEl();
  OverlayStore.openPopover({
    id: "kb-bubble-bar",
    type: "kb-bubble-bar",
    el: bar,
    anchorEl,
    updateIfSame: true,
    positionFn: (el) => {
      el.style.position = "fixed";
      el.style.left = `${Math.max(12, Math.min(window.innerWidth - 260, rect.left + rect.width / 2 - 120))}px`;
      el.style.top = `${Math.max(12, rect.top - 42)}px`;
      el.style.right = "auto";
      el.style.bottom = "auto";
    }
  });
}

function highlightSearchMatch(text, query) {
  const safe = esc(text || "");
  const q = (query || "").trim();
  if (!q) return safe;
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(`(${escapedQ})`, "gi"), `<mark class="kb-cmd-hl">$1</mark>`);
}

function formatCommandBreadcrumb(page, scopedKbId = null) {
  const chain = getBreadcrumbs(page);
  let ancestors = chain.slice(0, -1);
  if (scopedKbId) {
    const kbIdx = ancestors.findIndex((a) => a.id === scopedKbId);
    if (kbIdx >= 0) ancestors = ancestors.slice(kbIdx);
  }
  const names = ancestors.map((a) => a.title || "未命名").filter(Boolean);
  if (!names.length) {
    const kb = scopedKbId ? findPage(scopedKbId) : null;
    return kb ? (kb.title || "当前知识库") : "根目录";
  }
  if (names.length > 4) {
    return `${names[0]} / ... / ${names.slice(-2).join(" / ")}`;
  }
  return names.join(" / ");
}

function syncCommandScopeUi() {
  const activeKb = kbState.activeKbId ? findPage(kbState.activeKbId) : null;
  if (!activeKb) kbState.cmdGlobalMode = true;
  document.querySelectorAll("[data-kb-cmd-scope]").forEach((btn) => {
    const isCurrent = btn.dataset.kbCmdScope === "current";
    if (isCurrent) {
      btn.disabled = !activeKb;
      btn.title = activeKb ? `仅搜索「${activeKb.title || "当前知识库"}」` : "请先进入一个知识库";
    }
    const isActive = isCurrent ? (!kbState.cmdGlobalMode && Boolean(activeKb)) : (kbState.cmdGlobalMode || !activeKb);
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
  const input = document.querySelector("#kb-cmd-input");
  if (input) {
    input.placeholder = (!kbState.cmdGlobalMode && activeKb)
      ? `在「${activeKb.title || "当前知识库"}」内搜索文档标题或正文…`
      : "搜索全部知识库文档标题或正文…";
  }
}

function pickCommandResult(btn, { splitRight = false } = {}) {
  if (!btn) return;
  const pageId = btn.dataset.kbCmdPick;
  if (!pageId) return;
  kbState.pendingHighlightQuery = btn.dataset.kbBodyHit === "1" ? kbState.cmdQuery.trim() : "";
  const targetPaneId = kbState.pendingTargetPaneId || kbState.activePaneId;
  kbState.pendingTargetPaneId = "";
  kbCtx.closeModal("kb-cmd-modal");
  kbCtx.setView("knowledge");
  openKnowledgePage(pageId, { paneId: targetPaneId, newTab: !splitRight, splitRight });
}

export function openCommandPalette({ global = true, paneId = "" } = {}) {
  const modal = document.querySelector("#kb-cmd-modal");
  if (!modal) return;
  kbState.cmdGlobalMode = global !== false;
  kbState.pendingTargetPaneId = paneId || "";
  kbState.cmdQuery = "";
  kbState.cmdIndex = 0;
  syncCommandScopeUi();
  const input = document.querySelector("#kb-cmd-input");
  if (input) input.value = "";
  renderCommandPaletteList();
  kbCtx.showModal("kb-cmd-modal");
  requestAnimationFrame(() => input?.focus());
}

function renderCommandPaletteList() {
  const container = document.querySelector("#kb-cmd-list");
  if (!container) return;
  const q = kbState.cmdQuery.trim().toLowerCase();
  const scopedKbId = kbState.cmdGlobalMode ? null : (kbState.activeKbId || null);
  const pool = scopedKbId
    ? knowledgePages().filter((p) => (scopedKbId === KB_UNFILED_ID ? !getRootKbId(p.id) : getRootKbId(p.id) === scopedKbId))
    : knowledgePages();

  let results = [];
  if (!q) {
    results = pool
      .slice()
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 10)
      .map((page) => ({ page, bodyHit: false }));
  } else {
    results = pool
      .map((page) => {
        const title = (page.title || "无标题页面");
        const crumb = formatCommandBreadcrumb(page, scopedKbId);
        const body = page.content || "";
        const titleHit = title.toLowerCase().includes(q);
        const crumbHit = crumb.toLowerCase().includes(q);
        const bodyHit = body.toLowerCase().includes(q);
        const tagHit = (page.tags || []).join(" ").toLowerCase().includes(q);
        if (!titleHit && !crumbHit && !bodyHit && !tagHit) return null;
        const score = titleHit ? 3 : crumbHit ? 2 : 1;
        return { page, bodyHit, score };
      })
      .filter(Boolean)
      .sort((a, b) => (b.score - a.score) || (new Date(b.page.updatedAt) - new Date(a.page.updatedAt)))
      .slice(0, 14);
  }

  if (!results.length) {
    container.innerHTML = `<div class="note-trash-empty">${scopedKbId ? "当前知识库内没有找到匹配的文档。" : "没有找到匹配的知识页面。"}</div>`;
    return;
  }
  kbState.cmdIndex = Math.min(kbState.cmdIndex, results.length - 1);
  container.innerHTML = results.map(({ page, bodyHit }, idx) => {
    const rootKbId = getRootKbId(page.id);
    const kb = rootKbId ? findPage(rootKbId) : null;
    const kbTitle = kb?.title || "未命名知识库";
    const kbColor = kb?.data?.icon?.color || "";
    const isNeutralColor = !kbColor || kbColor.toLowerCase() === "#37352f";
    const kbTagStyle = isNeutralColor ? "" : ` style="--kb-tag-color:${esc(kbColor)}"`;
    const kbTagHtml = kb
      ? `<span class="kb-cmd-kb-tag${isNeutralColor ? " is-neutral" : ""}"${kbTagStyle}>${renderPageIconHtml(kb, { size: 12, fallback: "▤", className: "kb-cmd-kb-icon" })}<span class="kb-cmd-kb-name">${esc(kbTitle)}</span></span>`
      : (isKnowledgeDocEntry(page) ? `<span class="kb-cmd-kb-tag is-neutral"><span class="kb-cmd-kb-name">📥 待归档</span></span>` : "");
    return `<button type="button" class="kb-cmd-item${idx === kbState.cmdIndex ? " active" : ""}" data-kb-cmd-pick="${esc(page.id)}" data-kb-body-hit="${bodyHit ? "1" : "0"}">
      <span class="kb-cmd-main">
        ${renderPageIconHtml(page, { size: 15, fallback: "📄", className: "kb-cmd-icon" })}
        <span class="kb-cmd-title">${highlightSearchMatch(page.title || "无标题页面", q)}</span>
      </span>
      ${kbTagHtml}
    </button>`;
  }).join("");
  container.querySelector(".kb-cmd-item.active")?.scrollIntoView({ block: "nearest" });
  const itemEls = [...container.querySelectorAll("[data-kb-cmd-pick]")];
  itemEls.forEach((btn, idx) => {
    btn.addEventListener("mouseenter", () => {
      kbState.cmdIndex = idx;
      itemEls.forEach((el, i) => el.classList.toggle("active", i === idx));
    });
    btn.addEventListener("click", (e) => {
      pickCommandResult(btn, { splitRight: e.metaKey || e.ctrlKey });
    });
  });
}

let globalKbBound = false;
let suppressNextLobbyClick = false;
const kbLobbyDrag = {
  type: "",
  active: false,
  id: "",
  sourceGroupKey: "",
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  pointerId: null,
  pointerType: "mouse",
  longPressTimer: 0,
  sourceEl: null,
  ghostEl: null,
  hoverCollapsedKey: "",
  hoverExpandTimer: 0,
  targetGroupKey: "",
  targetBaseId: "",
  targetCustomGroupId: "",
  insertPos: "",
  scrollRaf: 0
};

function clearLobbyDragIndicators(workspace = document.querySelector("#kb-workspace")) {
  if (!workspace) return;
  workspace.querySelectorAll(".kb-group-section.is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));
  workspace.querySelectorAll(".kb-base-drop-before, .kb-base-drop-after").forEach((el) => {
    el.classList.remove("kb-base-drop-before", "kb-base-drop-after");
  });
  workspace.querySelectorAll(".kb-group-drop-before, .kb-group-drop-after").forEach((el) => {
    el.classList.remove("kb-group-drop-before", "kb-group-drop-after");
  });
}

function getLobbyDragScroller(workspace) {
  const mainScroll = workspace?.querySelector(".kb-home-main-scroll");
  if (mainScroll && mainScroll.scrollHeight > mainScroll.clientHeight + 2) return mainScroll;
  const shell = workspace?.querySelector(".kb-home-shell");
  if (shell && shell.scrollHeight > shell.clientHeight + 2) return shell;
  return null;
}

function stopLobbyAutoScroll() {
  if (kbLobbyDrag.scrollRaf) {
    cancelAnimationFrame(kbLobbyDrag.scrollRaf);
    kbLobbyDrag.scrollRaf = 0;
  }
}

function updateLobbyAutoScroll() {
  if (!kbLobbyDrag.active) { stopLobbyAutoScroll(); return; }
  const workspace = document.querySelector("#kb-workspace");
  const scroller = getLobbyDragScroller(workspace);
  if (!scroller) { stopLobbyAutoScroll(); return; }
  const rect = scroller.getBoundingClientRect();
  const edge = 46;
  let delta = 0;
  if (kbLobbyDrag.lastY < rect.top + edge) {
    delta = -Math.ceil(((rect.top + edge - kbLobbyDrag.lastY) / edge) * 10);
  } else if (kbLobbyDrag.lastY > rect.bottom - edge) {
    delta = Math.ceil(((kbLobbyDrag.lastY - (rect.bottom - edge)) / edge) * 10);
  }
  if (delta !== 0) {
    scroller.scrollTop += delta;
    updateLobbyDragTarget(kbLobbyDrag.lastX, kbLobbyDrag.lastY);
    kbLobbyDrag.scrollRaf = requestAnimationFrame(updateLobbyAutoScroll);
  } else {
    kbLobbyDrag.scrollRaf = 0;
  }
}

function activateLobbyDrag() {
  if (kbLobbyDrag.active || !kbLobbyDrag.type || !kbLobbyDrag.sourceEl) return;
  const workspace = document.querySelector("#kb-workspace");
  if (!workspace) return;
  kbLobbyDrag.active = true;
  suppressNextLobbyClick = true;
  window.getSelection?.()?.removeAllRanges?.();
  OverlayStore.hideAllPassiveTooltips();
  OverlayStore.closePopover("lobby-drag");
  document.body.classList.add("kb-lobby-dragging");
  kbLobbyDrag.sourceEl.classList.add("is-kb-dragging");

  const ghost = document.createElement("div");
  ghost.className = "kb-drag-ghost kb-lobby-drag-ghost";
  if (kbLobbyDrag.type === "base") {
    const kb = findPage(kbLobbyDrag.id);
    ghost.innerHTML = `${renderPageIconHtml(kb, { size: 16, fallback: "▤" })}<span class="kb-drag-ghost-title">${esc(kb?.title || "未命名知识库")}</span>`;
  } else {
    const grp = knowledgeGroups().find((g) => g.id === kbLobbyDrag.id);
    ghost.innerHTML = `<span class="kb-lobby-ghost-grip">${KB_GRIP_SVG}</span><span class="kb-drag-ghost-title">${esc(grp?.name || "分组")}</span>`;
    workspace.querySelector(".kb-lobby-sections")?.classList.add("is-group-reordering");
  }
  ghost.style.left = `${Math.round(kbLobbyDrag.lastX + 14)}px`;
  ghost.style.top = `${Math.round(kbLobbyDrag.lastY + 14)}px`;
  document.body.appendChild(ghost);
  kbLobbyDrag.ghostEl = ghost;
  updateLobbyDragTarget(kbLobbyDrag.lastX, kbLobbyDrag.lastY);
}

function updateLobbyDragTarget(clientX, clientY) {
  if (!kbLobbyDrag.active) return;
  const workspace = document.querySelector("#kb-workspace");
  if (!workspace) return;
  if (kbLobbyDrag.ghostEl) {
    kbLobbyDrag.ghostEl.style.left = `${Math.round(clientX + 14)}px`;
    kbLobbyDrag.ghostEl.style.top = `${Math.round(clientY + 14)}px`;
  }
  clearLobbyDragIndicators(workspace);
  kbLobbyDrag.targetGroupKey = "";
  kbLobbyDrag.targetBaseId = "";
  kbLobbyDrag.targetCustomGroupId = "";
  kbLobbyDrag.insertPos = "";

  if (kbLobbyDrag.type === "group") {
    const groupEls = [...workspace.querySelectorAll(".kb-groups-list > .kb-group-section[data-kb-group-id]")];
    if (!groupEls.length) return;
    let targetEl = null;
    let pos = "after";
    for (const el of groupEls) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) {
        targetEl = el;
        pos = clientY < r.top + r.height / 2 ? "before" : "after";
        break;
      }
    }
    if (!targetEl) {
      const firstRect = groupEls[0].getBoundingClientRect();
      if (clientY < firstRect.top) {
        targetEl = groupEls[0];
        pos = "before";
      } else {
        targetEl = groupEls[groupEls.length - 1];
        pos = "after";
      }
    }
    if (targetEl && targetEl.dataset.kbGroupId !== kbLobbyDrag.id) {
      targetEl.classList.add(pos === "before" ? "kb-group-drop-before" : "kb-group-drop-after");
      kbLobbyDrag.targetCustomGroupId = targetEl.dataset.kbGroupId;
      kbLobbyDrag.insertPos = pos;
    }
    return;
  }

  const underEl = document.elementFromPoint(clientX, clientY);
  const groupSection = underEl?.closest?.(".kb-group-section[data-kb-group-key]");
  const groupHeader = underEl?.closest?.("[data-kb-group-header]")
    || (groupSection?.classList.contains("is-collapsed") ? groupSection : null);

  const nextCollapsedKey = (groupHeader && groupSection?.classList.contains("is-collapsed"))
    ? (groupSection.dataset.kbGroupKey || "")
    : "";
  if (nextCollapsedKey !== kbLobbyDrag.hoverCollapsedKey) {
    clearTimeout(kbLobbyDrag.hoverExpandTimer);
    kbLobbyDrag.hoverExpandTimer = 0;
    kbLobbyDrag.hoverCollapsedKey = nextCollapsedKey;
    if (nextCollapsedKey) {
      const targetKey = nextCollapsedKey;
      kbLobbyDrag.hoverExpandTimer = window.setTimeout(() => {
        if (!kbLobbyDrag.active || kbLobbyDrag.hoverCollapsedKey !== targetKey) return;
        const ws = document.querySelector("#kb-workspace");
        const sec = ws?.querySelector(`.kb-group-section[data-kb-group-key="${CSS.escape(targetKey)}"]`);
        if (!sec || !sec.classList.contains("is-collapsed")) return;
        setKnowledgeGroupCollapsed(targetKey, false);
        sec.classList.remove("is-collapsed");
        const toggleBtn = sec.querySelector(`.kb-group-toggle[data-kb-group-toggle="${CSS.escape(targetKey)}"]`);
        if (toggleBtn) {
          toggleBtn.textContent = "▾";
          toggleBtn.setAttribute("aria-expanded", "true");
          toggleBtn.title = "折叠分组";
        }
        kbLobbyDrag.hoverCollapsedKey = "";
        kbLobbyDrag.hoverExpandTimer = 0;
        updateLobbyDragTarget(kbLobbyDrag.lastX, kbLobbyDrag.lastY);
      }, 400);
    }
  }

  if (!groupSection) return;
  const targetKey = groupSection.dataset.kbGroupKey || "";
  if (!targetKey) return;
  kbLobbyDrag.targetGroupKey = targetKey;
  const hasGroups = knowledgeGroups().length > 0;
  if (hasGroups || targetKey !== kbLobbyDrag.sourceGroupKey) {
    groupSection.classList.add("is-drop-target");
  }

  const searchActive = Boolean((kbCtx.getSearchQuery?.() ?? kbState.homeSearchQuery ?? "").trim());
  if (searchActive) return;
  const cardEl = underEl?.closest?.(".kb-base-card[data-kb-base-id], .kb-base-row[data-kb-base-id]");
  if (!cardEl || cardEl.dataset.kbBaseId === kbLobbyDrag.id) return;
  const isCrossGroup = targetKey !== kbLobbyDrag.sourceGroupKey;
  if (isCrossGroup && kbState.sortMode !== "custom") return;

  const rect = cardEl.getBoundingClientRect();
  const pos = cardEl.classList.contains("kb-base-row")
    ? (clientY < rect.top + rect.height / 2 ? "before" : "after")
    : (clientX < rect.left + rect.width / 2 ? "before" : "after");
  cardEl.classList.add(pos === "before" ? "kb-base-drop-before" : "kb-base-drop-after");
  kbLobbyDrag.targetBaseId = cardEl.dataset.kbBaseId;
  kbLobbyDrag.insertPos = pos;
}

function finishLobbyDrag(commit = true) {
  clearTimeout(kbLobbyDrag.longPressTimer);
  kbLobbyDrag.longPressTimer = 0;
  clearTimeout(kbLobbyDrag.hoverExpandTimer);
  kbLobbyDrag.hoverExpandTimer = 0;
  kbLobbyDrag.hoverCollapsedKey = "";
  stopLobbyAutoScroll();

  const wasActive = kbLobbyDrag.active;
  const dragType = kbLobbyDrag.type;
  const draggedId = kbLobbyDrag.id;
  const srcKey = kbLobbyDrag.sourceGroupKey;
  const dstKey = kbLobbyDrag.targetGroupKey;
  const targetBaseId = kbLobbyDrag.targetBaseId;
  const targetCustomGroupId = kbLobbyDrag.targetCustomGroupId;
  const insertPos = kbLobbyDrag.insertPos;

  if (kbLobbyDrag.sourceEl) kbLobbyDrag.sourceEl.classList.remove("is-kb-dragging");
  if (kbLobbyDrag.ghostEl) kbLobbyDrag.ghostEl.remove();
  const workspace = document.querySelector("#kb-workspace");
  clearLobbyDragIndicators(workspace);
  workspace?.querySelector(".kb-lobby-sections")?.classList.remove("is-group-reordering");
  document.body.classList.remove("kb-lobby-dragging");

  kbLobbyDrag.type = "";
  kbLobbyDrag.active = false;
  kbLobbyDrag.id = "";
  kbLobbyDrag.sourceGroupKey = "";
  kbLobbyDrag.pointerId = null;
  kbLobbyDrag.sourceEl = null;
  kbLobbyDrag.ghostEl = null;
  kbLobbyDrag.targetGroupKey = "";
  kbLobbyDrag.targetBaseId = "";
  kbLobbyDrag.targetCustomGroupId = "";
  kbLobbyDrag.insertPos = "";

  if (wasActive) {
    suppressNextLobbyClick = true;
    window.setTimeout(() => { suppressNextLobbyClick = false; }, 80);
  }
  if (!wasActive || !commit) return;

  if (dragType === "group") {
    if (targetCustomGroupId && targetCustomGroupId !== draggedId) {
      const groups = knowledgeGroups();
      const fromIdx = groups.findIndex((g) => g.id === draggedId);
      const rawToIdx = groups.findIndex((g) => g.id === targetCustomGroupId);
      if (fromIdx >= 0 && rawToIdx >= 0) {
        const adj = fromIdx < rawToIdx ? rawToIdx - 1 : rawToIdx;
        const insertIdx = insertPos === "after" ? adj + 1 : adj;
        if (insertIdx !== fromIdx) {
          const [moved] = groups.splice(fromIdx, 1);
          groups.splice(insertIdx, 0, moved);
          reorderKnowledgeGroups(groups.map((g) => g.id));
        }
      }
    }
    kbCtx.render();
    return;
  }

  if (dragType === "base") {
    const src = findPage(draggedId);
    if (!src || !dstKey) return;
    const searchActive = Boolean((kbCtx.getSearchQuery?.() ?? kbState.homeSearchQuery ?? "").trim());

    if (dstKey !== srcKey) {
      const groups = knowledgeGroups();
      const nextData = { ...(src.data || {}) };
      if (dstKey === "__pinned__") {
        nextData.isPinned = true;
        nextData.pinned = true;
      } else if (dstKey === "__ungrouped__") {
        nextData.isPinned = false;
        nextData.pinned = false;
        nextData.groupId = null;
      } else {
        nextData.isPinned = false;
        nextData.pinned = false;
        nextData.groupId = dstKey;
      }
      src.data = nextData;

      if (kbState.sortMode === "custom" && !searchActive) {
        const targetItems = getDashboardBucketKbs(dstKey, "custom").filter((b) => b.id !== src.id);
        let insertIdx = targetItems.length;
        if (targetBaseId) {
          const dstIdx = targetItems.findIndex((b) => b.id === targetBaseId);
          if (dstIdx >= 0) insertIdx = insertPos === "after" ? dstIdx + 1 : dstIdx;
        }
        targetItems.splice(insertIdx, 0, src);
        const changed = [src];
        targetItems.forEach((b, idx) => {
          if (Number(b.data?.sortOrder ?? 0) !== idx) {
            b.data = { ...(b.data || {}), sortOrder: idx };
            if (b !== src) changed.push(b);
          }
        });
        saveKnowledgeMetaChanges(changed);
      } else {
        saveKnowledgeMetaChanges([src]);
      }

      if (dstKey === "__pinned__") {
        kbCtx.showToast("已置顶知识库");
      } else if (dstKey === "__ungrouped__") {
        kbCtx.showToast(srcKey === "__pinned__" ? "已取消置顶并移入未分组" : "已移出分组");
      } else {
        const targetGroup = groups.find((g) => g.id === dstKey);
        kbCtx.showToast(targetGroup ? `已移动到分组「${targetGroup.name}」` : "已更新分组");
      }
      kbCtx.render();
      return;
    }

    if (!searchActive && targetBaseId && targetBaseId !== src.id) {
      const bucketItems = getDashboardBucketKbs(dstKey, kbState.sortMode);
      const fromIdx = bucketItems.findIndex((b) => b.id === src.id);
      const rawToIdx = bucketItems.findIndex((b) => b.id === targetBaseId);
      if (fromIdx < 0 || rawToIdx < 0) return;
      const adj = fromIdx < rawToIdx ? rawToIdx - 1 : rawToIdx;
      const insertIdx = insertPos === "after" ? adj + 1 : adj;
      if (insertIdx === fromIdx) return;
      bucketItems.splice(fromIdx, 1);
      bucketItems.splice(insertIdx, 0, src);
      const changed = [];
      bucketItems.forEach((b, idx) => {
        if (Number(b.data?.sortOrder ?? 0) !== idx || b === src) {
          b.data = { ...(b.data || {}), sortOrder: idx };
          changed.push(b);
        }
      });
      saveKnowledgeMetaChanges(changed.length ? changed : [src]);
      if (kbState.sortMode !== "custom") {
        kbState.sortMode = "custom";
        try { localStorage.setItem(KB_SORT_MODE_KEY, "custom"); } catch {}
        kbCtx.showToast("已切换为自定义排序");
      }
      kbCtx.render();
    }
  }
}

function syncTreeMultiSelect(workspace) {
  if (!workspace) return;
  const bar = workspace.querySelector("#kb-multi-bar");
  const countEl = workspace.querySelector("[data-kb-multi-count]");
  if (bar) bar.hidden = kbState.selectedPages.size < 2;
  if (countEl) countEl.textContent = `已选 ${kbState.selectedPages.size} 项`;
  const rows = [...workspace.querySelectorAll("#kb-tree [data-kb-node]")];
  rows.forEach((row, idx) => {
    const sel = kbState.selectedPages.has(row.dataset.kbNode);
    const prevSel = idx > 0 && kbState.selectedPages.has(rows[idx - 1].dataset.kbNode);
    const nextSel = idx < rows.length - 1 && kbState.selectedPages.has(rows[idx + 1].dataset.kbNode);
    row.classList.toggle("is-selected", sel);
    row.classList.toggle("is-sel-start", sel && !prevSel && nextSel);
    row.classList.toggle("is-sel-mid", sel && prevSel && nextSel);
    row.classList.toggle("is-sel-end", sel && prevSel && !nextSel);
  });
}

function rerenderKbSidebarOnly() {
  const workspace = document.querySelector("#kb-workspace");
  const sidebar = workspace?.querySelector("#kb-sidebar");
  const isUnfiledMode = kbState.activeKbId === KB_UNFILED_ID;
  const activeKb = (!isUnfiledMode && kbState.activeKbId) ? findPage(kbState.activeKbId) : null;
  if (!workspace || !sidebar || (!activeKb && !isUnfiledMode)) return;
  sidebar.innerHTML = renderKbSidebarInner(activeKb);
  bindKbSidebarEvents(sidebar, workspace);
}

function bindKbSidebarEvents(sidebar, workspace) {
  if (!sidebar || !workspace) return;
  sidebar.querySelectorAll("[data-kb-back-home]").forEach((btn) => btn.addEventListener("click", () => {
    setActiveKbId(null);
    kbState.selectedTag = "";
    kbState.mobileTab = "editor";
    kbState.readMode = false;
    kbState.homeMainScrollTop = 0;
    kbState.homeAsideScrollTop = 0;
    kbCtx.render();
  }));
  sidebar.querySelectorAll("[data-kb-open-cmd]").forEach((btn) => btn.addEventListener("click", () => openCommandPalette()));
  sidebar.querySelector("[data-kb-tag-filter-btn]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const triggerBtn = e.currentTarget;
    OverlayStore.togglePopover("kb-tag-filter-menu", () => {
      const menu = getKbNodeMenuEl();
      const tags = allKnowledgeTags();
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      menu.innerHTML = `<div class="kb-menu-label">按标签筛选</div>`
        + (kbState.selectedTag ? `<button type="button" class="kb-menu-item" data-kb-clear-tag>清除当前筛选 (#${esc(kbState.selectedTag)})</button>` : "")
        + (tags.length
          ? tags.map(([tag, count]) => `<button type="button" class="kb-menu-item${kbState.selectedTag === tag ? " active" : ""}" data-kb-filter-tag="${esc(tag)}"><span># ${esc(tag)}</span><small>${count}</small></button>`).join("")
          : `<div class="kb-menu-label">暂无标签</div>`);
      OverlayStore.openPopover({
        id: "kb-tag-filter-menu",
        type: "kb-node-menu",
        el: menu,
        anchorEl: triggerBtn,
        placement: "bottom-end",
        offset: 6
      });
      menu.querySelectorAll("[data-kb-filter-tag]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("action");
        kbState.selectedTag = kbState.selectedTag === btn.dataset.kbFilterTag ? "" : btn.dataset.kbFilterTag;
        setActiveKbId(null);
        kbCtx.render();
      }));
      menu.querySelector("[data-kb-clear-tag]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("action");
        kbState.selectedTag = "";
        kbCtx.render();
      });
    });
  });
  sidebar.querySelectorAll("[data-kb-new-root]").forEach((btn) => btn.addEventListener("click", () => { void createKnowledgePage(); }));
  sidebar.querySelectorAll("[data-kb-collapse-sidebar]").forEach((btn) => btn.addEventListener("click", () => {
    setKbSidebarCollapsedState(true);
  }));
  sidebar.querySelectorAll("[data-kb-toggle-favs]").forEach((btn) => btn.addEventListener("click", () => {
    kbState.favoritesOpen = !kbState.favoritesOpen;
    rerenderKbSidebarOnly();
  }));

  syncTreeMultiSelect(workspace);

  sidebar.addEventListener("click", (e) => {
    if (!kbState.selectedPages.size) return;
    if (e.target.closest("[data-kb-node], #kb-multi-bar, button, a, input")) return;
    kbState.selectedPages.clear();
    syncTreeMultiSelect(workspace);
  });

  // Tree nodes & sidebar open links: Cmd/Ctrl+Click toggles selection, Shift+Click selects contiguous range
  sidebar.querySelectorAll("[data-kb-open]").forEach((btn) => btn.addEventListener("click", (e) => {
    const inTree = Boolean(btn.closest("#kb-tree"));
    if (inTree && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      btn.blur();
      const clickedId = btn.dataset.kbOpen;
      if (kbState.selectedPages.size === 0 && kbState.activePageId && kbState.activePageId !== clickedId && sidebar.querySelector(`#kb-tree [data-kb-node="${CSS.escape(kbState.activePageId)}"]`)) {
        kbState.selectedPages.add(kbState.activePageId);
      }
      if (kbState.selectedPages.has(clickedId)) kbState.selectedPages.delete(clickedId);
      else kbState.selectedPages.add(clickedId);
      kbState.lastSelectedPageId = clickedId;
      syncTreeMultiSelect(workspace);
      return;
    }
    if (inTree && e.shiftKey) {
      e.preventDefault();
      btn.blur();
      const orderedIds = [...sidebar.querySelectorAll("#kb-tree [data-kb-node]")].map((n) => n.dataset.kbNode);
      const clickedId = btn.dataset.kbOpen;
      const anchorId = kbState.lastSelectedPageId || kbState.activePageId || orderedIds[0];
      const aIdx = orderedIds.indexOf(anchorId);
      const bIdx = orderedIds.indexOf(clickedId);
      if (aIdx >= 0 && bIdx >= 0) {
        const [lo, hi] = aIdx <= bIdx ? [aIdx, bIdx] : [bIdx, aIdx];
        for (let i = lo; i <= hi; i += 1) kbState.selectedPages.add(orderedIds[i]);
      } else {
        kbState.selectedPages.add(clickedId);
      }
      kbState.lastSelectedPageId = clickedId;
      syncTreeMultiSelect(workspace);
      return;
    }
    if (kbState.selectedPages.size) {
      kbState.selectedPages.clear();
      syncTreeMultiSelect(workspace);
    }
    kbState.lastSelectedPageId = btn.dataset.kbOpen;
    openKnowledgePage(btn.dataset.kbOpen, {
      paneId: kbState.activePaneId,
      splitRight: Boolean(!inTree && (e.metaKey || e.ctrlKey))
    });
  }));

  sidebar.querySelector("[data-kb-multi-clear]")?.addEventListener("click", () => {
    kbState.selectedPages.clear();
    syncTreeMultiSelect(workspace);
  });

  sidebar.querySelector("[data-kb-multi-tag]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const ids = [...kbState.selectedPages].filter((id) => findPage(id));
    if (!ids.length) return;
    const triggerBtn = e.currentTarget;
    OverlayStore.togglePopover("kb-multi-tag-menu", () => {
      const menu = getKbNodeMenuEl();
      const existingTags = allKnowledgeTags().map(([tag]) => tag).slice(0, 10);
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      menu.innerHTML = `<div class="kb-menu-label">批量加标签 (${ids.length} 项)</div>
        <form class="kb-menu-tag-form" data-kb-mtag-form>
          <input type="text" placeholder="新标签名…" data-kb-mtag-input />
          <button type="submit">添加</button>
        </form>
        ${existingTags.map((tag) => `<button type="button" class="kb-menu-item" data-kb-mtag-pick="${esc(tag)}"><span># ${esc(tag)}</span></button>`).join("")}`;
      OverlayStore.openPopover({
        id: "kb-multi-tag-menu",
        type: "kb-node-menu",
        el: menu,
        anchorEl: triggerBtn,
        placement: "top-start",
        offset: 6
      });
      const applyBatchTag = (raw) => {
        const tag = String(raw || "").trim().replace(/^#/, "");
        if (!tag) return;
        ids.forEach((sid) => {
          const p = findPage(sid);
          if (!p) return;
          p.tags = [...new Set([...(p.tags || []), tag])];
          savePage(p, { immediate: true });
        });
        OverlayStore.closePopover("action");
        kbState.selectedPages.clear();
        kbCtx.render();
        kbCtx.showToast(`已为 ${ids.length} 项添加标签 #${tag}`);
      };
      menu.querySelector("[data-kb-mtag-form]")?.addEventListener("submit", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        applyBatchTag(menu.querySelector("[data-kb-mtag-input]")?.value);
      });
      menu.querySelector("[data-kb-mtag-input]")?.focus();
      menu.querySelectorAll("[data-kb-mtag-pick]").forEach((item) => {
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          applyBatchTag(item.dataset.kbMtagPick);
        });
      });
    });
  });

  sidebar.querySelector("[data-kb-multi-trash]")?.addEventListener("click", () => {
    const ids = [...kbState.selectedPages].filter((id) => findPage(id));
    if (!ids.length) return;
    trashKnowledgeNodes(ids);
  });

  sidebar.querySelector("[data-kb-multi-move]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const ids = [...kbState.selectedPages].filter((id) => findPage(id));
    if (!ids.length) return;
    const triggerBtn = e.currentTarget;
    OverlayStore.togglePopover("kb-multi-move-menu", () => {
      const menu = getKbNodeMenuEl();
      const validTargets = knowledgePages().filter((p) => !kbState.selectedPages.has(p.id) && !ids.some((sid) => isDescendant(p.id, sid)));
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      menu.innerHTML = `<div class="kb-menu-label">移入目录 (${ids.length} 项)</div>
        <button type="button" class="kb-menu-item" data-kb-mmove=""><span>⌂ 根目录</span></button>
        ${validTargets.slice(0, 14).map((p) => `<button type="button" class="kb-menu-item" data-kb-mmove="${esc(p.id)}"><span>${esc(p.data?.emoji || "📄")} ${esc(p.title || "无标题页面")}</span></button>`).join("")}`;
      OverlayStore.openPopover({
        id: "kb-multi-move-menu",
        type: "kb-node-menu",
        el: menu,
        anchorEl: triggerBtn,
        placement: "top-start",
        offset: 6
      });
      menu.querySelectorAll("[data-kb-mmove]").forEach((item) => {
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          OverlayStore.closePopover("action");
          const targetParentId = item.dataset.kbMmove;
          const baseOrder = childrenOf(targetParentId).length;
          ids.forEach((sid, idx) => {
            const p = findPage(sid);
            if (!p) return;
            p.data = { ...(p.data || {}), parentId: targetParentId, sortOrder: baseOrder + idx };
            savePage(p, { immediate: true });
          });
          if (targetParentId) kbState.collapsedNodes.delete(targetParentId);
          kbState.selectedPages.clear();
          kbCtx.render();
          kbCtx.showToast(`已移动 ${ids.length} 项`);
        });
      });
    });
  });

  sidebar.querySelectorAll("[data-kb-toggle]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = btn.dataset.kbToggle;
    if (kbState.collapsedNodes.has(id)) kbState.collapsedNodes.delete(id);
    else kbState.collapsedNodes.add(id);
    rerenderKbSidebarOnly();
  }));
  sidebar.querySelectorAll("[data-kb-add-child]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    void createKnowledgePage({ parentId: btn.dataset.kbAddChild });
  }));
  sidebar.querySelectorAll("[data-kb-node-menu]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = btn.dataset.kbNodeMenu;
    OverlayStore.togglePopover(`kb-node-menu:${id}`, () => {
      const menu = getKbNodeMenuEl();
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      const targetNodePage = findPage(id);
      const isNodePinned = Boolean(targetNodePage?.data?.favorite);
      menu.innerHTML = `
        <button type="button" class="kb-menu-item" data-kb-nm="pin">${isNodePinned ? "取消置顶到首页" : "置顶到首页"}</button>
        <button type="button" class="kb-menu-item" data-kb-nm="duplicate">复制页面</button>
        <button type="button" class="kb-menu-item" data-kb-nm="move">移动到…</button>
        <button type="button" class="kb-menu-item danger" data-kb-nm="trash">移入回收站</button>
      `;
      OverlayStore.openPopover({
        id: `kb-node-menu:${id}`,
        type: "kb-node-menu",
        el: menu,
        anchorEl: btn,
        placement: "bottom-start",
        offset: 4
      });
      menu.querySelectorAll("[data-kb-nm]").forEach((item) => {
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (item.dataset.kbNm === "move") {
            const movingPage = findPage(id);
            if (!movingPage) { OverlayStore.closePopover("action"); return; }
            const targets = [];
            const collectTargets = (parentId, depth) => {
              childrenOf(parentId).forEach((node) => {
                if (node.id === id || isDescendant(node.id, id)) return;
                targets.push({ page: node, depth });
                collectTargets(node.id, depth + 1);
              });
            };
            collectTargets("", 0);
            menu.style.maxHeight = "min(320px, 60vh)";
            menu.style.overflowY = "auto";
            menu.innerHTML = `<div class="kb-menu-label">移动到（选择知识库或页面）</div>`
              + (targets.length
                ? targets.map(({ page: target, depth }) => {
                  const isCurrentParent = (movingPage.data?.parentId || "") === target.id;
                  const indent = "&nbsp;&nbsp;".repeat(Math.min(depth, 5));
                  const badge = depth === 0 ? " <span style=\"opacity:0.55;font-size:11px\">知识库</span>" : "";
                  const curTag = isCurrentParent ? " <span style=\"opacity:0.55;font-size:11px\">(当前)</span>" : "";
                  return `<button type="button" class="kb-menu-item" data-kb-nm-target="${esc(target.id)}" title="${esc(target.title || "无标题页面")}">${indent}<span>${esc(target.data?.emoji || (depth === 0 ? "📚" : "📄"))} ${esc(target.title || "无标题页面")}${badge}${curTag}</span></button>`;
                }).join("")
                : `<div class="kb-menu-label">暂无可移动的目标位置</div>`);
            OverlayStore.repositionActivePopover();
            menu.querySelectorAll("[data-kb-nm-target]").forEach((targetBtn) => {
              targetBtn.addEventListener("click", (tev) => {
                tev.stopPropagation();
                OverlayStore.closePopover("action");
                const targetParentId = targetBtn.dataset.kbNmTarget;
                const targetObj = findPage(targetParentId);
                if (!targetObj || targetParentId === id || isDescendant(targetParentId, id)) return;
                movingPage.data = {
                  ...(movingPage.data || {}),
                  parentId: targetParentId,
                  sortOrder: childrenOf(targetParentId).length
                };
                savePage(movingPage, { immediate: true });
                kbState.collapsedNodes.delete(targetParentId);
                kbCtx.render();
                kbCtx.showToast(`已移动到「${targetObj.title || "无标题页面"}」`);
              });
            });
            return;
          }
          OverlayStore.closePopover("action");
          if (item.dataset.kbNm === "pin") {
            const target = findPage(id);
            if (!target) return;
            const nextFav = !target.data?.favorite;
            target.data = { ...(target.data || {}), favorite: nextFav };
            savePage(target, { immediate: true });
            kbCtx.render();
            kbCtx.showToast?.(nextFav ? "已置顶到知识库首页" : "已取消置顶");
          } else if (item.dataset.kbNm === "duplicate") duplicateKnowledgePage(id);
          else trashKnowledgePage(id);
        });
      });
    });
  }));

  let draggedPageId = "";
  sidebar.querySelectorAll("[data-kb-node]").forEach((row) => {
    row.addEventListener("dragstart", (e) => {
      draggedPageId = row.dataset.kbNode;
      workspace.dataset.kbDragSidebarPageId = draggedPageId;
      e.dataTransfer.setData("text/plain", draggedPageId);
      row.classList.add("is-dragging");
      if (kbState.selectedPages.has(draggedPageId) && kbState.selectedPages.size > 1) {
        const page = findPage(draggedPageId);
        const ghost = document.createElement("div");
        ghost.className = "kb-drag-ghost";
        ghost.innerHTML = `<span>${esc(page?.data?.emoji || "📄")}</span><span class="kb-drag-ghost-title">${esc(page?.title || "无标题页面")}</span><span class="kb-drag-badge">${kbState.selectedPages.size}</span>`;
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 20, 16);
        requestAnimationFrame(() => ghost.remove());
      }
    });
    row.addEventListener("dragend", () => {
      workspace.dataset.kbDragSidebarPageId = "";
      const gOv = workspace.querySelector("#kb-global-drop-overlay");
      if (gOv) gOv.hidden = true;
      row.classList.remove("is-dragging");
      sidebar.querySelectorAll(".kb-drop-inside, .kb-drop-before").forEach((el) => el.classList.remove("kb-drop-inside", "kb-drop-before"));
    });
    row.addEventListener("dragover", (e) => {
      if (!draggedPageId || draggedPageId === row.dataset.kbNode) return;
      if (isDescendant(row.dataset.kbNode, draggedPageId)) return;
      e.preventDefault();
      const rect = row.getBoundingClientRect();
      const ratio = (e.clientY - rect.top) / rect.height;
      row.classList.toggle("kb-drop-before", ratio < 0.28);
      row.classList.toggle("kb-drop-inside", ratio >= 0.28);
    });
    row.addEventListener("dragleave", () => {
      row.classList.remove("kb-drop-inside", "kb-drop-before");
    });
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      const targetId = row.dataset.kbNode;
      const target = findPage(targetId);
      const orderedIds = [...sidebar.querySelectorAll("#kb-tree [data-kb-node]")].map((n) => n.dataset.kbNode);
      const dragIds = kbState.selectedPages.has(draggedPageId) && kbState.selectedPages.size > 1
        ? orderedIds.filter((id) => kbState.selectedPages.has(id))
        : [draggedPageId];
      const sources = dragIds.map((id) => findPage(id)).filter((s) => s && target && s.id !== target.id && !isDescendant(target.id, s.id));
      if (!sources.length || !target) return;
      const nestInside = row.classList.contains("kb-drop-inside");
      row.classList.remove("kb-drop-inside", "kb-drop-before");
      if (nestInside) {
        const base = childrenOf(target.id).length;
        sources.forEach((src, i) => {
          src.data = { ...(src.data || {}), parentId: target.id, sortOrder: base + i };
          savePage(src, { immediate: true });
        });
        kbState.collapsedNodes.delete(target.id);
      } else {
        const parentId = target.data?.parentId || "";
        const base = Number(target.data?.sortOrder ?? 0) - sources.length * 0.1;
        sources.forEach((src, i) => {
          src.data = { ...(src.data || {}), parentId, sortOrder: base + i * 0.05 };
          savePage(src, { immediate: true });
        });
      }
      if (sources.length > 1) kbState.selectedPages.clear();
      kbCtx.render();
    });
  });
}

export function bindKnowledgeWorkspace() {
  const workspace = document.querySelector("#kb-workspace");
  if (!workspace) return;

  if (!globalKbBound) {
    globalKbBound = true;
    document.addEventListener("click", (event) => {
      if (suppressNextLobbyClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressNextLobbyClick = false;
      }
    }, true);
    window.addEventListener("pointermove", (event) => {
      if (!kbLobbyDrag.type) return;
      kbLobbyDrag.lastX = event.clientX;
      kbLobbyDrag.lastY = event.clientY;
      if (!kbLobbyDrag.active) {
        const dist = Math.hypot(event.clientX - kbLobbyDrag.startX, event.clientY - kbLobbyDrag.startY);
        if (kbLobbyDrag.pointerType === "touch" && kbLobbyDrag.type === "base") {
          if (dist > 8) finishLobbyDrag(false);
          return;
        }
        if (dist < 5) return;
        activateLobbyDrag();
      }
      event.preventDefault();
      updateLobbyDragTarget(event.clientX, event.clientY);
      if (!kbLobbyDrag.scrollRaf) updateLobbyAutoScroll();
    }, { passive: false });
    window.addEventListener("pointerup", () => {
      if (kbLobbyDrag.type) finishLobbyDrag(true);
    });
    window.addEventListener("pointercancel", () => {
      if (kbLobbyDrag.type) finishLobbyDrag(false);
    });
    window.addEventListener("blur", () => {
      if (kbLobbyDrag.type) finishLobbyDrag(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && kbLobbyDrag.type) {
        event.preventDefault();
        finishLobbyDrag(false);
      }
    });
    document.addEventListener("selectionchange", updateBubbleMenu);
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".kb-card-unit") && !event.target.closest("#kb-picker-popover") && !event.target.closest("#kb-node-menu") && !event.target.closest("#kb-bubble-bar")) {
        if (kbState.selectedCardId) {
          kbState.selectedCardId = "";
          document.querySelectorAll(".kb-card-unit.is-selected").forEach((el) => el.classList.remove("is-selected"));
        }
      }
      if (!event.target.closest("[data-kb-atom-id]") && !event.target.closest("[data-kb-atom-rail]")) {
        if (kbState.selectedAtomId) {
          kbState.selectedAtomId = "";
          document.querySelectorAll("[data-kb-atom-id].is-selected").forEach((el) => el.classList.remove("is-selected"));
        }
      }
    });
    // 解析当前选区跨越的块范围（兼容选区边界落在 #kb-blocks 或非编辑块上的情况）
    const getSelectionBlockSpan = (range, blocksRoot, blocks) => {
      const findBlockEl = (node) => (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest?.("[data-kb-block]") || null;
      let startBlockEl = findBlockEl(range.startContainer);
      let endBlockEl = findBlockEl(range.endContainer);
      if (!startBlockEl || !endBlockEl) {
        const intersecting = [...blocksRoot.querySelectorAll("[data-kb-block]")].filter((el) => {
          try { return range.intersectsNode(el); } catch { return false; }
        });
        if (!startBlockEl) startBlockEl = intersecting[0] || null;
        if (!endBlockEl) endBlockEl = intersecting[intersecting.length - 1] || null;
      }
      if (!startBlockEl || !endBlockEl) return null;
      const startIdx = blocks.findIndex((b) => b.id === startBlockEl.dataset.kbBlock);
      const endIdx = blocks.findIndex((b) => b.id === endBlockEl.dataset.kbBlock);
      if (startIdx < 0 || endIdx < 0) return null;
      const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
      return { lo, hi, startBlockEl, endBlockEl };
    };

    const extractEdgeHtml = (editableEl, boundaryNode, boundaryOffset, side) => {
      if (!editableEl) return "";
      if (editableEl.contains(boundaryNode)) {
        const r = document.createRange();
        if (side === "prefix") {
          r.setStart(editableEl, 0);
          r.setEnd(boundaryNode, boundaryOffset);
        } else if (side === "fromStart") {
          r.setStart(editableEl, 0);
          r.setEnd(boundaryNode, boundaryOffset);
        } else if (side === "toEnd") {
          r.setStart(boundaryNode, boundaryOffset);
          r.setEnd(editableEl, editableEl.childNodes.length);
        } else {
          r.selectNodeContents(editableEl);
          r.setStart(boundaryNode, boundaryOffset);
        }
        const div = document.createElement("div");
        div.appendChild(r.cloneContents());
        return div.innerHTML;
      }
      const pos = editableEl.compareDocumentPosition(boundaryNode);
      let isBefore = Boolean(pos & Node.DOCUMENT_POSITION_PRECEDING);
      let isAfter = Boolean(pos & Node.DOCUMENT_POSITION_FOLLOWING);
      if (pos & Node.DOCUMENT_POSITION_CONTAINS) {
        let child = editableEl;
        while (child && child.parentNode !== boundaryNode) child = child.parentNode;
        const childIdx = child ? [...boundaryNode.childNodes].indexOf(child) : -1;
        if (childIdx >= 0) {
          isBefore = boundaryOffset <= childIdx;
          isAfter = boundaryOffset > childIdx;
        }
      }
      if (side === "prefix") return isBefore ? "" : (isAfter ? editableEl.innerHTML : "");
      if (side === "suffix") return isAfter ? "" : (isBefore ? editableEl.innerHTML : "");
      if (side === "toEnd") return isBefore ? editableEl.innerHTML : "";
      if (side === "fromStart") return isAfter ? editableEl.innerHTML : "";
      return "";
    };

    const serializeKbSelection = (range, blocksRoot, blocks) => {
      const span = getSelectionBlockSpan(range, blocksRoot, blocks);
      if (!span) return null;
      const { lo, hi } = span;
      if (lo === hi) {
        const block = blocks[lo];
        const blockEl = blocksRoot.querySelector(`[data-kb-block="${CSS.escape(block.id)}"]`);
        if (block.type === "table" && blockEl) {
          const startCell = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest?.("[data-kb-cell]");
          const endCell = (range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement)?.closest?.("[data-kb-cell]");
          if (startCell && startCell === endCell) {
            return { html: esc(range.toString()), text: range.toString(), isMultiBlock: false };
          }
          const trEls = [...blockEl.querySelectorAll("tr")];
          const selectedRows = trEls
            .map((tr) => [...tr.querySelectorAll("[data-kb-cell]")].filter((td) => {
              try { return range.intersectsNode(td); } catch { return false; }
            }).map((td) => (td.textContent || "").trim()))
            .filter((r) => r.length > 0);
          if (selectedRows.length) {
            const tableHtml = `<table data-kb-type="table"><tbody>${selectedRows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
            const plain = selectedRows.map((r) => r.join("\t")).join("\n");
            return { html: `<div data-kb-clipboard="1">${tableHtml}</div>`, text: plain, isMultiBlock: true };
          }
        }
        const editable = blockEl?.querySelector("[data-kb-editable]");
        if (editable && editable.contains(range.startContainer) && editable.contains(range.endContainer)) {
          const div = document.createElement("div");
          div.appendChild(range.cloneContents());
          const inlineHtml = sanitizeInlineHtml(div.innerHTML);
          const plain = (div.textContent || "").replace(/\u200B/g, "");
          const beforeHtml = extractEdgeHtml(editable, range.startContainer, range.startOffset, "prefix");
          const afterHtml = extractEdgeHtml(editable, range.endContainer, range.endOffset, "suffix");
          const coversWholeBlock = !stripHtmlText(beforeHtml) && !stripHtmlText(afterHtml);
          if (coversWholeBlock && (block.type !== "paragraph" || (block.indent || 0) > 0)) {
            const fragHtml = serializeBlockFragment(block, inlineHtml);
            return { html: `<div data-kb-clipboard="1">${fragHtml}</div>`, text: plain, isMultiBlock: true };
          }
          return { html: `<span data-kb-inline="1">${inlineHtml}</span>`, text: plain, isMultiBlock: false };
        }
        if (isRangeInsideIsolatedEditable(range)) {
          const selectedText = (range.toString() || "").replace(/\u200B/g, "");
          return { html: esc(selectedText), text: selectedText, isMultiBlock: false };
        }
        const fragHtml = serializeBlockFragment(block);
        const plain = blocksToPlainText([block]);
        return { html: `<div data-kb-clipboard="1">${fragHtml}</div>`, text: plain, isMultiBlock: true };
      }
      const htmlParts = [];
      const textParts = [];
      for (let i = lo; i <= hi; i += 1) {
        const b = blocks[i];
        const ed = blocksRoot.querySelector(`[data-kb-block="${CSS.escape(b.id)}"] [data-kb-editable]`);
        if (i === lo) {
          const partHtml = ed ? extractEdgeHtml(ed, range.startContainer, range.startOffset, "toEnd") : null;
          if (partHtml === null || stripHtmlText(partHtml) || /<(br|img|a)/i.test(partHtml)) {
            htmlParts.push(serializeBlockFragment(b, partHtml));
            textParts.push(partHtml !== null ? stripHtmlText(partHtml) : blocksToPlainText([b]));
          }
        } else if (i === hi) {
          const partHtml = ed ? extractEdgeHtml(ed, range.endContainer, range.endOffset, "fromStart") : null;
          if (partHtml === null || stripHtmlText(partHtml) || /<(br|img|a)/i.test(partHtml)) {
            htmlParts.push(serializeBlockFragment(b, partHtml));
            textParts.push(partHtml !== null ? stripHtmlText(partHtml) : blocksToPlainText([b]));
          }
        } else {
          htmlParts.push(serializeBlockFragment(b));
          textParts.push(blocksToPlainText([b]));
        }
      }
      return {
        html: `<div data-kb-clipboard="1">${htmlParts.filter(Boolean).join("")}</div>`,
        text: textParts.filter((t) => t !== "").join("\n"),
        isMultiBlock: true
      };
    };

    const writeRichClipboard = async ({ html, text }) => {
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([html], { type: "text/html" }),
              "text/plain": new Blob([text], { type: "text/plain" })
            })
          ]);
          return;
        } catch {
          // fallback to writeText below
        }
      }
      await navigator.clipboard?.writeText(text).catch(() => {});
    };

    // 统一处理块内及跨块选区的 Backspace/Delete 删除与 Cmd/Ctrl+X 剪切
    const deleteKbSelection = (range, blocksRoot) => {
      const paneEl = blocksRoot?.closest?.("[data-kb-pane]") || getActivePaneEl();
      const page = getPanePage(paneEl);
      if (!page) return;
      pushUndoSnapshot(page);
      const blocks = ensureKnowledgeBlocks(page);
      blocksRoot._kbRestoreEditable?.();
      blocksRoot.removeAttribute("contenteditable");
      blocksRoot.querySelectorAll("[data-kb-editable], [data-kb-cell]").forEach((node) => { node.contentEditable = "true"; });
      const span = getSelectionBlockSpan(range, blocksRoot, blocks);
      if (!span) return;
      const { lo, hi } = span;

      if (lo === hi) {
        const block = blocks[lo];
        const blockEl = blocksRoot.querySelector(`[data-kb-block="${CSS.escape(block.id)}"]`);
        if (block.type === "table" && blockEl) {
          const cells = [...blockEl.querySelectorAll("[data-kb-cell]")].filter((td) => {
            try { return range.intersectsNode(td); } catch { return false; }
          });
          if (cells.length === 1 && cells[0].contains(range.startContainer) && cells[0].contains(range.endContainer)) {
            range.deleteContents();
            const r = Number(cells[0].dataset.row);
            const c = Number(cells[0].dataset.col);
            if (block.rows?.[r]) block.rows[r][c] = cells[0].textContent || "";
            savePage(page);
            return;
          }
          if (cells.length > 0) {
            cells.forEach((td) => {
              td.textContent = "";
              const r = Number(td.dataset.row);
              const c = Number(td.dataset.col);
              if (block.rows?.[r]) block.rows[r][c] = "";
            });
            window.getSelection()?.removeAllRanges();
            savePage(page);
            return;
          }
        }
        const editable = blockEl?.querySelector("[data-kb-editable]");
        if (editable && editable.contains(range.startContainer) && editable.contains(range.endContainer)) {
          range.deleteContents();
          range.collapse(true);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          block.html = sanitizeInlineHtml(editable.innerHTML);
          block.text = (editable.textContent || "").replace(/\u200B/g, "");
          savePage(page);
          editable.focus();
          return;
        }
        if (blocks.length > 1) {
          blocks.splice(lo, 1);
          const target = blocks[Math.min(lo, blocks.length - 1)];
          window.getSelection()?.removeAllRanges();
          savePage(page);
          rerenderBlocksOnly(page);
          if (target) focusBlockElement(target.id, false, paneEl);
        } else {
          blocks[0] = createBlock("paragraph");
          window.getSelection()?.removeAllRanges();
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(blocks[0].id, false, paneEl);
        }
        return;
      }

      const loEl = blocksRoot.querySelector(`[data-kb-block="${CSS.escape(blocks[lo].id)}"] [data-kb-editable]`);
      const hiEl = blocksRoot.querySelector(`[data-kb-block="${CSS.escape(blocks[hi].id)}"] [data-kb-editable]`);
      const prefixHtml = loEl ? extractEdgeHtml(loEl, range.startContainer, range.startOffset, "prefix") : "";
      const suffixHtml = hiEl ? extractEdgeHtml(hiEl, range.endContainer, range.endOffset, "suffix") : "";
      const cleanPrefix = sanitizeInlineHtml(prefixHtml);
      const cleanSuffix = sanitizeInlineHtml(suffixHtml);
      if (lo === 0 && hi === blocks.length - 1 && !cleanPrefix && !cleanSuffix) {
        blocks.splice(0, blocks.length, createBlock("paragraph"));
      } else if (!loEl && cleanSuffix) {
        blocks[lo] = createBlock("paragraph", { html: cleanSuffix, text: stripHtmlText(cleanSuffix) });
      } else if (!loEl && !cleanSuffix && blocks.length > hi - lo + 1) {
        blocks.splice(lo, hi - lo + 1);
        const target = blocks[Math.min(lo, blocks.length - 1)];
        window.getSelection()?.removeAllRanges();
        savePage(page);
        rerenderBlocksOnly(page);
        if (target) focusBlockElement(target.id, false, paneEl);
        return;
      } else {
        blocks[lo].html = sanitizeInlineHtml(cleanPrefix + cleanSuffix);
        blocks[lo].text = stripHtmlText(blocks[lo].html);
        blocks.splice(lo + 1, hi - lo);
      }
      window.getSelection()?.removeAllRanges();
      savePage(page);
      rerenderBlocksOnly(page);
      const nextLoEl = blocksRoot.querySelector(`[data-kb-editable="${CSS.escape(blocks[lo].id)}"]`);
      if (nextLoEl && cleanPrefix && cleanSuffix) {
        nextLoEl.innerHTML = `${cleanPrefix}<span data-kb-caret></span>${cleanSuffix}`;
        nextLoEl.focus();
        placeCaretAtMarker(nextLoEl);
      } else {
        focusBlockElement(blocks[lo].id, Boolean(cleanPrefix && !cleanSuffix), paneEl);
      }
    };

    const isNativeTextControl = (node) => Boolean(node?.closest?.("input, textarea, select, [data-kb-code-input], [data-kb-table-cell], [data-kb-toggle-detail]"));
    const findIsolatedEditable = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.("[data-kb-card-editable], [data-kb-atom-field], [data-kb-totp-code]") || null;
    const isRangeInsideIsolatedEditable = (range) => {
      if (!range) return false;
      const startEd = findIsolatedEditable(range.startContainer);
      const endEd = findIsolatedEditable(range.endContainer);
      if (startEd && startEd === endEd) return true;
      const startUnit = (range.startContainer?.nodeType === 1 ? range.startContainer : range.startContainer?.parentElement)?.closest?.(".kb-card-unit, [data-kb-atom-id]");
      const endUnit = (range.endContainer?.nodeType === 1 ? range.endContainer : range.endContainer?.parentElement)?.closest?.(".kb-card-unit, [data-kb-atom-id]");
      return Boolean(startUnit && startUnit === endUnit);
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshAllVisibleTotpDisplays({ force: true });
    });
    window.addEventListener("focus", () => {
      refreshAllVisibleTotpDisplays({ force: true });
    });
    const rangeIntersectsBlocks = (range, blocksRoot) => {
      if (!range || !blocksRoot) return false;
      if (blocksRoot.contains(range.commonAncestorContainer)) return true;
      const paneEl = blocksRoot.closest("[data-kb-pane]");
      if (paneEl && paneEl.contains(range.commonAncestorContainer)) {
        try { return range.intersectsNode(blocksRoot); } catch { return false; }
      }
      return false;
    };
    const resolvePaneBlocksRoot = (node = null) => {
      const el = node?.nodeType === 1 ? node : node?.parentElement;
      const fromNode = el?.closest?.(".kb-blocks");
      if (fromNode) return fromNode;
      const fromActive = document.activeElement?.closest?.(".kb-blocks");
      if (fromActive) return fromActive;
      const sel = window.getSelection();
      if (sel?.rangeCount) {
        const anc = sel.getRangeAt(0).commonAncestorContainer;
        const ancEl = anc?.nodeType === 1 ? anc : anc?.parentElement;
        const fromSel = ancEl?.closest?.(".kb-blocks") || ancEl?.closest?.("[data-kb-pane]")?.querySelector?.(".kb-blocks") || ancEl?.querySelector?.(".kb-blocks");
        if (fromSel) return fromSel;
      }
      return getActivePaneEl()?.querySelector(".kb-blocks") || null;
    };
    let cutEventHandled = false;
    let copyEventHandled = false;
    let pasteEventHandled = false;

    const saveInternalClipboard = (payload) => {
      if (!payload) return;
      kbState.internalClipboard = { html: payload.html || "", text: payload.text || "", ts: Date.now() };
    };

    document.addEventListener("copy", (event) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      if (sel.isCollapsed) {
        const activeEditable = document.activeElement?.closest?.(".kb-blocks [data-kb-editable]");
        if (!activeEditable || isNativeTextControl(document.activeElement)) return;
        const page = getPanePage(activeEditable.closest("[data-kb-pane]"));
        if (!page) return;
        const blocks = ensureKnowledgeBlocks(page);
        const idx = blocks.findIndex((b) => b.id === activeEditable.dataset.kbEditable);
        const block = blocks[idx];
        if (!block || (!block.collapsed && !(block.type === "toggle" && block.open === false))) return;
        const [start, end] = getBlockSubtreeRange(blocks, idx);
        const payload = serializeBlocksClipboardPayload(blocks.slice(start, end + 1));
        event.preventDefault();
        copyEventHandled = true;
        saveInternalClipboard(payload);
        event.clipboardData?.setData("text/html", payload.html);
        event.clipboardData?.setData("text/plain", payload.text);
        kbCtx.showToast(`已复制折叠子树（${end - start + 1} 块）`);
        return;
      }
      const range = sel.getRangeAt(0);
      const blocksRoot = resolvePaneBlocksRoot(range.commonAncestorContainer);
      if (!blocksRoot || !rangeIntersectsBlocks(range, blocksRoot)) return;
      if (isNativeTextControl(document.activeElement) || isNativeTextControl(range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)) return;
      if (findIsolatedEditable(document.activeElement) || isRangeInsideIsolatedEditable(range)) {
        copyEventHandled = true;
        kbState.internalClipboard = null;
        return;
      }
      const page = getPanePage(blocksRoot.closest("[data-kb-pane]"));
      if (!page) return;
      const payload = serializeKbSelection(range, blocksRoot, ensureKnowledgeBlocks(page));
      if (!payload) return;
      saveInternalClipboard(payload);
      copyEventHandled = true;
      // 单块行内普通复制：不拦截浏览器原生 copy，也不调用异步 writeRichClipboard 避免覆盖系统剪贴板
      if (!payload.isMultiBlock) return;
      event.preventDefault();
      event.clipboardData?.setData("text/plain", payload.text);
      event.clipboardData?.setData("text/html", payload.html);
    });

    document.addEventListener("cut", (event) => {
      const blocksRoot = resolvePaneBlocksRoot(event.target);
      if (!blocksRoot) return;
      const sel = window.getSelection();
      const activeEditable = document.activeElement?.closest?.(".kb-blocks [data-kb-editable]");
      const hasRange = Boolean(sel && sel.rangeCount && rangeIntersectsBlocks(sel.getRangeAt(0), blocksRoot));
      if (!activeEditable && !hasRange) return;
      if (isNativeTextControl(document.activeElement)) return;
      if (findIsolatedEditable(document.activeElement) || (sel && !sel.isCollapsed && sel.rangeCount && isRangeInsideIsolatedEditable(sel.getRangeAt(0)))) return;
      const paneEl = blocksRoot.closest("[data-kb-pane]");
      const page = getPanePage(paneEl);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);

      if (sel && !sel.isCollapsed && hasRange) {
        const range = sel.getRangeAt(0);
        const payload = serializeKbSelection(range, blocksRoot, blocks);
        if (!payload) return;
        event.preventDefault();
        cutEventHandled = true;
        saveInternalClipboard(payload);
        event.clipboardData?.setData("text/plain", payload.text);
        event.clipboardData?.setData("text/html", payload.html);
        deleteKbSelection(range, blocksRoot);
        return;
      }

      if (activeEditable) {
        const blockId = activeEditable.dataset.kbEditable;
        const idx = blocks.findIndex((b) => b.id === blockId);
        if (idx < 0) return;
        const [start, end] = getBlockSubtreeRange(blocks, idx);
        event.preventDefault();
        cutEventHandled = true;
        pushUndoSnapshot(page);
        const count = end - start + 1;
        const payload = serializeBlocksClipboardPayload(blocks.slice(start, end + 1));
        saveInternalClipboard(payload);
        event.clipboardData?.setData("text/plain", payload.text);
        event.clipboardData?.setData("text/html", payload.html);
        if (blocks.length > count) {
          blocks.splice(start, count);
          savePage(page);
          rerenderBlocksOnly(page);
          const target = blocks[Math.min(start, blocks.length - 1)];
          if (target) focusBlockElement(target.id, false, paneEl);
        } else {
          blocks.splice(0, blocks.length, createBlock("paragraph"));
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(blocks[0].id, false, paneEl);
        }
        kbCtx.showToast(count > 1 ? `已剪切子树（${count} 块）` : "已剪切当前块");
      }
    });

    document.addEventListener("paste", (event) => {
      pasteEventHandled = true;
      const targetNode = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
      const blocksRoot = resolvePaneBlocksRoot(targetNode);
      if (!blocksRoot) return;
      if (isNativeTextControl(targetNode) || isNativeTextControl(document.activeElement)) return;
      if (findIsolatedEditable(targetNode) || findIsolatedEditable(document.activeElement)) return;
      let el = targetNode?.closest?.(".kb-blocks [data-kb-editable]") || document.activeElement?.closest?.(".kb-blocks [data-kb-editable]");
      const sel0 = window.getSelection();
      const hasCrossSel = Boolean(sel0 && !sel0.isCollapsed && sel0.rangeCount && rangeIntersectsBlocks(sel0.getRangeAt(0), blocksRoot));
      if (!el && hasCrossSel) {
        deleteKbSelection(sel0.getRangeAt(0), blocksRoot);
        el = document.activeElement?.closest?.(".kb-blocks [data-kb-editable]") || blocksRoot.querySelector("[data-kb-editable]");
      }
      if (!hasCrossSel) blocksRoot._kbRestoreEditable?.();
      if (!el) el = blocksRoot.querySelector("[data-kb-editable]");
      if (!el) return;
      const paneEl = blocksRoot.closest("[data-kb-pane]");
      const page = getPanePage(paneEl);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);
      const blockId = el.dataset.kbEditable;
      const block = blocks.find((b) => b.id === blockId);
      if (!block) return;

      const items = [...(event.clipboardData?.items || [])];
      let htmlData = event.clipboardData?.getData("text/html") || "";
      let plainData = event.clipboardData?.getData("text/plain") || "";
      const internal = kbState.internalClipboard;
      if (internal && (Date.now() - internal.ts < 300_000)) {
        const plainNorm = plainData.replace(/\r\n/g, "\n").trim();
        const intNorm = (internal.text || "").replace(/\r\n/g, "\n").trim();
        if ((!htmlData && !plainData) || (!htmlData.includes("data-kb-") && plainNorm && plainNorm === intNorm)) {
          htmlData = internal.html || htmlData;
          if (!plainData) plainData = internal.text || "";
        }
      }
      const imgItem = items.find((item) => item.type.startsWith("image/"));
      const isPureImagePaste = Boolean(imgItem && !plainData.trim() && (!htmlData || /^(\s|<meta[^>]*>|<!--[^>]*-->|<img\b[^>]*>|<\/?(html|body)>)+$/i.test(htmlData)));
      if (isPureImagePaste) {
        if (!isLocalMediaUploadAllowed()) {
          event.preventDefault();
          kbCtx.showToast("内测阶段暂不支持粘贴本地截图，请改用外链图片链接");
          return;
        }
        const file = imgItem.getAsFile();
        if (file) {
          if (file.size > 350 * 1024) {
            kbCtx.showToast("图片超过 350KB，建议使用外链图片以保持同步流畅");
            return;
          }
          event.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            const idx = blocks.findIndex((b) => b.id === blockId);
            const imgBlock = createBlock("image", { url: String(reader.result || "") });
            blocks.splice(idx + 1, 0, imgBlock);
            savePage(page, { immediate: true });
            kbCtx.render();
          };
          reader.readAsDataURL(file);
          return;
        }
      }

      const pastedLink = extractPastedLinkData(plainData, htmlData);
      if (pastedLink?.url) {
        event.preventDefault();
        pushUndoSnapshot(page);
        const linkData = createWebLinkData(pastedLink.url, { displayMode: "url", siteTitle: pastedLink.title || "" });
        const linkHtml = renderWebLinkHtml(linkData);
        const sel = window.getSelection();
        if (sel && sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const frag = range.createContextualFragment(`${linkHtml}<span data-kb-caret></span>`);
          range.insertNode(frag);
          placeCaretAtMarker(el);
        } else {
          el.insertAdjacentHTML("beforeend", linkHtml);
        }
        block.html = sanitizeInlineHtml(el.innerHTML);
        block.text = (el.textContent || "").replace(/\u200B/g, "");
        savePage(page, { immediate: true });
        const insertedEl = el.querySelector(`[data-link-id="${CSS.escape(linkData.id)}"]`);
        if (insertedEl) {
          if (previewMode() === "smart" && needsLinkTitleHydration(linkData)) hydrateKbLinkMetadata(page, linkData);
          showLinkQuickBar({
            linkEl: insertedEl,
            linkId: linkData.id,
            scope: "knowledge",
            editorEl: el,
            onModeChange: (id, mode, extra) => applyKbWebLinkMode(page, id, mode, extra)
          });
        }
        return;
      }

      let parsed = null;
      if (htmlData) {
        parsed = parseClipboardHtmlToBlocks(htmlData, { allowDataImages: isLocalMediaUploadAllowed() });
        if (parsed?.strippedDataMedia) {
          kbCtx.showToast("已忽略本地图片/音频（内测阶段仅支持外链图片）");
        }
      } else if (plainData.includes("\n")) {
        const lines = plainData.replace(/\r\n/g, "\n").split("\n");
        while (lines.length > 1 && !lines[lines.length - 1]) lines.pop();
        if (lines.length > 1) {
          parsed = {
            isMultiBlock: true,
            blocks: lines.map((line) => createBlock("paragraph", { html: esc(line), text: line }))
          };
        }
      }
      if (!parsed) return;
      event.preventDefault();
      pushUndoSnapshot(page);
      const sel = window.getSelection();
      if (!parsed.isMultiBlock) {
        const inlineHtml = parsed.inlineHtml || "";
        if (sel && sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const frag = range.createContextualFragment(`${inlineHtml}<span data-kb-caret></span>`);
          range.insertNode(frag);
          placeCaretAtMarker(el);
        } else {
          el.insertAdjacentHTML("beforeend", inlineHtml);
        }
        block.html = sanitizeInlineHtml(el.innerHTML);
        block.text = (el.textContent || "").replace(/\u200B/g, "");
        savePage(page, { immediate: true });
        return;
      }

      const pasted = parsed.blocks || [];
      if (!pasted.length) return;
      const idx = blocks.findIndex((b) => b.id === blockId);
      if (idx < 0) return;

      let prefixHtml = sanitizeInlineHtml(el.innerHTML);
      let suffixHtml = "";
      if (sel && sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) {
        const curRange = sel.getRangeAt(0);
        const pRange = document.createRange();
        pRange.setStart(el, 0);
        pRange.setEnd(curRange.startContainer, curRange.startOffset);
        const pDiv = document.createElement("div");
        pDiv.appendChild(pRange.cloneContents());
        prefixHtml = sanitizeInlineHtml(pDiv.innerHTML);

        const sRange = document.createRange();
        sRange.setStart(curRange.endContainer, curRange.endOffset);
        sRange.setEnd(el, el.childNodes.length);
        const sDiv = document.createElement("div");
        sDiv.appendChild(sRange.cloneContents());
        suffixHtml = sanitizeInlineHtml(sDiv.innerHTML);
      }

      const isCurrentEmpty = !stripHtmlText(prefixHtml) && !stripHtmlText(suffixHtml);
      let lastInsertedId = pasted[pasted.length - 1].id;
      if (isCurrentEmpty) {
        blocks.splice(idx, 1, ...pasted);
      } else {
        block.html = prefixHtml;
        block.text = stripHtmlText(prefixHtml);
        const insertList = [...pasted];
        if (stripHtmlText(suffixHtml)) {
          const tail = createBlock("paragraph", { html: suffixHtml, text: stripHtmlText(suffixHtml) });
          insertList.push(tail);
          lastInsertedId = tail.id;
        }
        blocks.splice(idx + 1, 0, ...insertList);
      }
      savePage(page, { immediate: true });
      rerenderBlocksOnly(page);
      focusBlockElement(lastInsertedId, true, paneEl);
    });

    document.addEventListener("keydown", (event) => {
      const blocksRoot = resolvePaneBlocksRoot(event.target);
      if (!blocksRoot) return;
      const sel = window.getSelection();

      // 撤销 / 重做快捷键 Cmd/Ctrl + Z 与 Cmd/Ctrl + Shift + Z / Ctrl + Y
      if ((event.metaKey || event.ctrlKey) && ["z", "y"].includes(event.key.toLowerCase())) {
        const inModal = Boolean(document.activeElement?.closest?.(".modal-backdrop:not([hidden])"));
        if (inModal || isNativeTextControl(document.activeElement)) return;
        const inWorkspace = Boolean(document.activeElement?.closest?.("#kb-workspace") || document.activeElement === document.body);
        if (!inWorkspace) return;
        const paneEl = blocksRoot.closest("[data-kb-pane]") || getActivePaneEl();
        const page = getPanePage(paneEl);
        if (!page) return;
        const isRedo = event.key.toLowerCase() === "y" || event.shiftKey;
        const handled = applyUndoRedo(page, isRedo ? "redo" : "undo", paneEl);
        if (handled) {
          event.preventDefault();
          return;
        }
      }

      // 快捷键 Cmd/Ctrl + A 选中当前知识库页面的全部块文本
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        if (isNativeTextControl(document.activeElement) || findIsolatedEditable(document.activeElement)) return;
        const inWorkspace = Boolean(document.activeElement?.closest?.("#kb-workspace") || document.activeElement === document.body);
        if (!inWorkspace) return;
        const contents = [...blocksRoot.querySelectorAll(".kb-block-content")];
        if (!contents.length) return;
        event.preventDefault();
        blocksRoot._kbUnlockCrossSelect?.();
        const firstTarget = contents[0].querySelector("[data-kb-editable]") || contents[0];
        const lastBox = contents[contents.length - 1];
        const lastTarget = lastBox.querySelector("[data-kb-editable]") || lastBox;
        const range = document.createRange();
        range.setStart(firstTarget, 0);
        range.setEnd(lastTarget, lastTarget.childNodes.length);
        sel?.removeAllRanges();
        sel?.addRange(range);
        return;
      }

      // 复制/剪切快捷键 Cmd/Ctrl + C / X（若原生事件被 Edge 拦截，则走内存剪贴板 + writeRichClipboard 兜底）
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "c") {
        const selInBlocks = Boolean(sel && !sel.isCollapsed && sel.rangeCount && rangeIntersectsBlocks(sel.getRangeAt(0), blocksRoot));
        if (!selInBlocks || isNativeTextControl(document.activeElement)) return;
        if (findIsolatedEditable(document.activeElement) || isRangeInsideIsolatedEditable(sel.getRangeAt(0))) return;
        copyEventHandled = false;
        const rangeSnapshot = sel.getRangeAt(0).cloneRange();
        setTimeout(() => {
          if (copyEventHandled) return;
          const page = getPanePage(blocksRoot.closest("[data-kb-pane]"));
          if (!page) return;
          const payload = serializeKbSelection(rangeSnapshot, blocksRoot, ensureKnowledgeBlocks(page));
          if (payload) {
            saveInternalClipboard(payload);
            void writeRichClipboard(payload);
          }
        }, 0);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "x") {
        const activeEditable = document.activeElement?.closest?.(".kb-blocks [data-kb-editable]");
        const selInBlocks = Boolean(sel && sel.rangeCount && rangeIntersectsBlocks(sel.getRangeAt(0), blocksRoot));
        if (!activeEditable && !selInBlocks) return;
        if (isNativeTextControl(document.activeElement)) return;
        if (findIsolatedEditable(document.activeElement) || (sel && !sel.isCollapsed && sel.rangeCount && isRangeInsideIsolatedEditable(sel.getRangeAt(0)))) return;
        cutEventHandled = false;
        const rangeSnapshot = sel && !sel.isCollapsed && selInBlocks ? sel.getRangeAt(0).cloneRange() : null;
        setTimeout(() => {
          if (cutEventHandled) return;
          const page = getPanePage(blocksRoot.closest("[data-kb-pane]"));
          if (!page) return;
          const blocks = ensureKnowledgeBlocks(page);
          if (rangeSnapshot) {
            const payload = serializeKbSelection(rangeSnapshot, blocksRoot, blocks);
            if (payload) {
              saveInternalClipboard(payload);
              void writeRichClipboard(payload);
            }
            deleteKbSelection(rangeSnapshot, blocksRoot);
          }
        }, 0);
        return;
      }

      if (event.key !== "Backspace" && event.key !== "Delete") return;
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (!rangeIntersectsBlocks(range, blocksRoot)) return;
      if (isNativeTextControl(document.activeElement)) return;
      if (findIsolatedEditable(document.activeElement) || isRangeInsideIsolatedEditable(range)) return;
      event.preventDefault();
      deleteKbSelection(range, blocksRoot);
    });

    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        if (!document.querySelector("#kb-workspace")) return;
        event.preventDefault();
        setKbSidebarCollapsedState(!isKbSidebarEffectivelyCollapsed());
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n" && document.querySelector("#kb-workspace")) {
        event.preventDefault();
        void createKnowledgePage();
      }
      if (event.key === "Escape" && kbState.selectedPages.size && !kbState.slash && !kbState.linkPicker && !document.querySelector(".modal-backdrop:not([hidden])")) {
        const ws = document.querySelector("#kb-workspace");
        if (!ws) return;
        kbState.selectedPages.clear();
        syncTreeMultiSelect(ws);
      }
    });
    const cmdInput = document.querySelector("#kb-cmd-input");
    cmdInput?.addEventListener("input", () => {
      kbState.cmdQuery = cmdInput.value;
      kbState.cmdIndex = 0;
      renderCommandPaletteList();
    });
    cmdInput?.addEventListener("keydown", (event) => {
      const items = [...document.querySelectorAll("[data-kb-cmd-pick]")];
      if (!items.length) return;
      if (event.key === "ArrowDown") { event.preventDefault(); kbState.cmdIndex = (kbState.cmdIndex + 1) % items.length; renderCommandPaletteList(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); kbState.cmdIndex = (kbState.cmdIndex - 1 + items.length) % items.length; renderCommandPaletteList(); }
      else if (event.key === "Enter") { event.preventDefault(); pickCommandResult(items[kbState.cmdIndex], { splitRight: event.metaKey || event.ctrlKey }); }
    });
    document.querySelectorAll("[data-kb-cmd-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        kbState.cmdGlobalMode = btn.dataset.kbCmdScope !== "current";
        kbState.cmdIndex = 0;
        syncCommandScopeUi();
        renderCommandPaletteList();
        cmdInput?.focus();
      });
    });
  }

  // Mobile tree/editor switch
  workspace.querySelectorAll("[data-kb-mobile-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kbState.mobileTab = btn.dataset.kbMobileSwitch;
      workspace.dataset.kbMobileTab = kbState.mobileTab;
      workspace.querySelectorAll("[data-kb-mobile-switch]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  // Sidebar & Knowledge Base Home actions
  workspace.querySelectorAll("[data-kb-go-home]").forEach((btn) => btn.addEventListener("click", () => {
    setActiveKbId(null);
    kbState.selectedTag = "";
    kbState.mobileTab = "editor";
    kbState.readMode = false;
    kbState.homeMainScrollTop = 0;
    kbState.homeAsideScrollTop = 0;
    kbCtx.render();
  }));
  workspace.querySelectorAll("[data-kb-enter-kb]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (e.target.closest("[data-kb-base-menu], [data-kb-base-pin], [data-kb-open]")) return;
      enterKnowledgeBase(btn.dataset.kbEnterKb);
    });
    btn.addEventListener("keydown", (e) => {
      if (e.target !== btn) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        enterKnowledgeBase(btn.dataset.kbEnterKb);
      }
    });
  });

  const homeMainScroller = workspace.querySelector(".kb-home-main-scroll");
  const homeAsideScroller = workspace.querySelector(".kb-home-aside-scroll");
  if (homeMainScroller) {
    if (kbState.homeMainScrollTop > 0) homeMainScroller.scrollTop = kbState.homeMainScrollTop;
    homeMainScroller.addEventListener("scroll", () => {
      kbState.homeMainScrollTop = homeMainScroller.scrollTop;
    }, { passive: true });
  }
  if (homeAsideScroller) {
    if (kbState.homeAsideScrollTop > 0) homeAsideScroller.scrollTop = kbState.homeAsideScrollTop;
    homeAsideScroller.addEventListener("scroll", () => {
      kbState.homeAsideScrollTop = homeAsideScroller.scrollTop;
    }, { passive: true });
  }

  const hoverTooltip = getKbHoverTooltipEl();
  if (hoverTooltip) {
    const hideHoverTip = () => { hoverTooltip.hidden = true; };
    workspace.querySelectorAll("[data-kb-desc]").forEach((target) => {
      const showHoverTip = () => {
        const desc = target.dataset.kbDesc || "";
        if (!desc) return;
        hoverTooltip.textContent = desc;
        hoverTooltip.hidden = false;
        const rect = target.getBoundingClientRect();
        const tipRect = hoverTooltip.getBoundingClientRect();
        const left = Math.max(12, Math.min(window.innerWidth - tipRect.width - 12, rect.left));
        const top = rect.top - tipRect.height - 8 >= 12 ? rect.top - tipRect.height - 8 : rect.bottom + 8;
        hoverTooltip.style.left = `${Math.round(left)}px`;
        hoverTooltip.style.top = `${Math.round(top)}px`;
      };
      target.addEventListener("mouseenter", showHoverTip);
      target.addEventListener("mouseleave", hideHoverTip);
      target.addEventListener("mousedown", hideHoverTip);
    });
  }

  workspace.querySelectorAll("[data-kb-mobile-home-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.kbMobileHomeTab === "recent" ? "recent" : "kbs";
      if (kbState.mobileHomeTab === nextTab) return;
      kbState.mobileHomeTab = nextTab;
      try { localStorage.setItem(KB_MOBILE_HOME_TAB_KEY, nextTab); } catch {}
      kbCtx.render();
    });
  });

  workspace.querySelectorAll("[data-kb-recent-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.kbRecentMode === "kb" ? "kb" : "time";
      if (kbState.recentMode === mode) return;
      kbState.recentMode = mode;
      kbState.homeAsideScrollTop = 0;
      try { localStorage.setItem(KB_RECENT_MODE_KEY, mode); } catch {}
      kbCtx.render();
    });
  });

  workspace.querySelectorAll("[data-kb-recent-group-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.dataset.kbRecentGroupToggle;
      if (!key) return;
      if (kbState.recentKbCollapsed.has(key)) kbState.recentKbCollapsed.delete(key);
      else kbState.recentKbCollapsed.add(key);
      kbCtx.render();
    });
  });

  workspace.querySelectorAll("[data-kb-recent-kb-more]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.dataset.kbRecentKbMore;
      if (!key) return;
      if (kbState.recentKbExpanded.has(key)) kbState.recentKbExpanded.delete(key);
      else kbState.recentKbExpanded.add(key);
      kbCtx.render();
    });
  });

  workspace.querySelectorAll("[data-kb-base-pin]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const kb = findPage(btn.dataset.kbBasePin);
      toggleKnowledgeBasePin(kb);
    });
  });

  const kbSortSel = workspace.querySelector("#kb-sort-select");
  if (kbSortSel) {
    kbSortSel.addEventListener("change", (e) => {
      const mode = ["updated", "name", "custom"].includes(e.target.value) ? e.target.value : "updated";
      kbState.sortMode = mode;
      try { localStorage.setItem(KB_SORT_MODE_KEY, mode); } catch {}
      kbCtx.render();
    });
    kbCtx.enhanceNativeSelect?.(kbSortSel, { title: "知识库排序方式", compact: true });
  }

  workspace.querySelectorAll("[data-kb-view-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.kbViewMode === "list" ? "list" : "grid";
      if (kbState.viewMode === mode) return;
      kbState.viewMode = mode;
      try { localStorage.setItem(KB_VIEW_MODE_KEY, mode); } catch {}
      kbCtx.render();
    });
  });

  workspace.querySelectorAll("[data-kb-new-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (kbState.creatingGroupInline) {
        workspace.querySelector("#kb-inline-group-input")?.focus();
        return;
      }
      kbState.creatingGroupInline = true;
      kbState.renamingGroupId = "";
      kbCtx.render();
    });
  });

  // 顶部「＋ 新建分组」内联输入
  const inlineGroupInput = workspace.querySelector("#kb-inline-group-input");
  if (inlineGroupInput) {
    inlineGroupInput.focus();
    let inlineCancelled = false;
    let inlineCommitted = false;
    const cancelInlineGroup = () => {
      if (inlineCancelled || inlineCommitted) return;
      inlineCancelled = true;
      kbState.creatingGroupInline = false;
      kbCtx.render();
    };
    const commitInlineGroup = ({ keepFocusOnDup = true } = {}) => {
      if (inlineCancelled || inlineCommitted) return;
      const cleanName = inlineGroupInput.value.trim();
      if (!cleanName) {
        if (keepFocusOnDup) {
          kbCtx.showToast("请输入分组名称");
          inlineGroupInput.focus();
        } else {
          cancelInlineGroup();
        }
        return;
      }
      const dup = knowledgeGroups().find((g) => g.name.toLowerCase() === cleanName.toLowerCase());
      if (dup) {
        kbCtx.showToast(`分组「${dup.name}」已存在`);
        if (keepFocusOnDup) {
          inlineGroupInput.focus();
          inlineGroupInput.select();
        } else {
          cancelInlineGroup();
        }
        return;
      }
      inlineCommitted = true;
      kbState.creatingGroupInline = false;
      const group = createKnowledgeGroup(cleanName);
      kbCtx.render();
      if (group) kbCtx.showToast(`已创建分组「${group.name}」`);
    };
    inlineGroupInput.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        commitInlineGroup({ keepFocusOnDup: true });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelInlineGroup();
      }
    });
    workspace.querySelector("[data-kb-inline-group-confirm]")?.addEventListener("mousedown", (e) => {
      e.preventDefault();
      commitInlineGroup({ keepFocusOnDup: true });
    });
    workspace.querySelector("[data-kb-inline-group-cancel]")?.addEventListener("mousedown", (e) => {
      e.preventDefault();
      cancelInlineGroup();
    });
    inlineGroupInput.addEventListener("blur", () => {
      if (inlineCancelled || inlineCommitted) return;
      if (!inlineGroupInput.value.trim()) {
        cancelInlineGroup();
      } else {
        commitInlineGroup({ keepFocusOnDup: false });
      }
    });
  }

  // 分组折叠/展开（原地局部切换，无闪烁、不丢滚动位置）
  workspace.querySelectorAll("[data-kb-group-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.dataset.kbGroupToggle;
      if (!key || kbState.renamingGroupId === key) return;
      const sec = btn.closest(".kb-group-section");
      if (!sec) return;
      const nextCollapsed = !sec.classList.contains("is-collapsed");
      setKnowledgeGroupCollapsed(key, nextCollapsed);
      sec.classList.toggle("is-collapsed", nextCollapsed);
      const arrowBtn = sec.querySelector(`.kb-group-toggle[data-kb-group-toggle="${CSS.escape(key)}"]`);
      if (arrowBtn) {
        arrowBtn.textContent = nextCollapsed ? "▸" : "▾";
        arrowBtn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
        arrowBtn.title = nextCollapsed ? "展开分组" : "折叠分组";
      }
    });
  });

  // 分组标题行右侧操作：＋ 在此分组新建知识库
  workspace.querySelectorAll("[data-kb-grp-add]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const groupId = btn.dataset.kbGrpAdd || "";
      openCreateKnowledgeBaseModal(groupId);
    });
  });

  // 分组标题行右侧操作：行内重命名
  workspace.querySelectorAll("[data-kb-grp-rename]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const groupId = btn.dataset.kbGrpRename || "";
      if (!groupId) return;
      kbState.renamingGroupId = groupId;
      kbState.creatingGroupInline = false;
      kbCtx.render();
    });
  });

  const renameGroupInput = workspace.querySelector("#kb-group-rename-input");
  if (renameGroupInput) {
    renameGroupInput.focus();
    renameGroupInput.select();
    let renameDone = false;
    const targetGroupId = renameGroupInput.dataset.kbGroupRenameInput || "";
    const cancelRename = () => {
      if (renameDone) return;
      renameDone = true;
      kbState.renamingGroupId = "";
      kbCtx.render();
    };
    const commitRename = ({ keepFocusOnDup = true } = {}) => {
      if (renameDone) return;
      const res = renameKnowledgeGroup(targetGroupId, renameGroupInput.value);
      if (!res.ok) {
        if (res.reason === "duplicate") {
          kbCtx.showToast("已存在同名分组");
          if (keepFocusOnDup) {
            renameGroupInput.focus();
            renameGroupInput.select();
            return;
          }
        }
        cancelRename();
        return;
      }
      renameDone = true;
      kbState.renamingGroupId = "";
      kbCtx.render();
      kbCtx.showToast(`已重命名分组为「${res.name}」`);
    };
    renameGroupInput.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        commitRename({ keepFocusOnDup: true });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelRename();
      }
    });
    renameGroupInput.addEventListener("blur", () => {
      commitRename({ keepFocusOnDup: false });
    });
  }

  // 移动端分组标题行右侧 ⋯ 操作菜单（走 OverlayStore L2 Portal 单例）
  workspace.querySelectorAll("[data-kb-grp-menu]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const groupId = btn.dataset.kbGrpMenu || "";
      const groups = knowledgeGroups();
      const idx = groups.findIndex((g) => g.id === groupId);
      const group = groups[idx];
      const sec = btn.closest(".kb-group-section");
      if (!group) return;

      OverlayStore.togglePopover(`kb-grp-menu:${groupId}`, () => {
        const menu = getKbNodeMenuEl();
        menu.style.maxHeight = "";
        menu.style.overflowY = "";
        sec?.classList.add("is-menu-open");

        const renderMain = () => {
          menu.innerHTML = `
            <div class="kb-menu-label">${esc(group.name)}</div>
            <button type="button" class="kb-menu-item" data-kb-gm="add">＋ 在此分组新建知识库</button>
            <button type="button" class="kb-menu-item" data-kb-gm="rename">✎ 重命名分组</button>
            <button type="button" class="kb-menu-item" data-kb-gm="up"${idx === 0 ? " disabled" : ""}>↑ 上移分组</button>
            <button type="button" class="kb-menu-item" data-kb-gm="down"${idx === groups.length - 1 ? " disabled" : ""}>↓ 下移分组</button>
            <div class="kb-menu-divider"></div>
            <button type="button" class="kb-menu-item danger" data-kb-gm="delete">解散分组</button>
          `;
          OverlayStore.openPopover({
            id: `kb-grp-menu:${groupId}`,
            type: "kb-node-menu",
            el: menu,
            anchorEl: btn,
            updateIfSame: true,
            placement: "bottom-end",
            offset: 6,
            onClose: () => {
              sec?.classList.remove("is-menu-open");
            }
          });
          menu.querySelectorAll("[data-kb-gm]").forEach((item) => {
            item.addEventListener("click", (ev) => {
              ev.stopPropagation();
              const act = item.dataset.kbGm;
              if (act === "add") {
                OverlayStore.closePopover("action");
                openCreateKnowledgeBaseModal(groupId);
              } else if (act === "rename") {
                OverlayStore.closePopover("action");
                kbState.renamingGroupId = groupId;
                kbState.creatingGroupInline = false;
                kbCtx.render();
              } else if (act === "up" && idx > 0) {
                OverlayStore.closePopover("action");
                const ids = groups.map((g) => g.id);
                [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                reorderKnowledgeGroups(ids);
                kbCtx.render();
                kbCtx.showToast("分组已上移");
              } else if (act === "down" && idx < groups.length - 1) {
                OverlayStore.closePopover("action");
                const ids = groups.map((g) => g.id);
                [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
                reorderKnowledgeGroups(ids);
                kbCtx.render();
                kbCtx.showToast("分组已下移");
              } else if (act === "delete") {
                const memberCount = knowledgeBases().filter((b) => b.data?.groupId === groupId).length;
                menu.innerHTML = `<div class="kb-menu-confirm">
                  <p class="kb-menu-confirm-title">解散分组「${esc(group.name)}」？</p>
                  <p class="kb-menu-confirm-desc">${memberCount ? `组内 ${memberCount} 个知识库将安全退回「未分组」，不会删除任何知识库。` : "仅移除该空分组，不会影响任何知识库。"}</p>
                  <div class="kb-menu-confirm-actions">
                    <button type="button" class="kb-menu-confirm-btn is-cancel" data-kb-grp-del-cancel>返回</button>
                    <button type="button" class="kb-menu-confirm-btn is-danger" data-kb-grp-del-confirm="${esc(group.id)}">确认解散</button>
                  </div>
                </div>`;
                OverlayStore.repositionActivePopover();
                menu.querySelector("[data-kb-grp-del-cancel]")?.addEventListener("click", (ce) => {
                  ce.stopPropagation();
                  renderMain();
                });
                menu.querySelector("[data-kb-grp-del-confirm]")?.addEventListener("click", (ce) => {
                  ce.stopPropagation();
                  OverlayStore.closePopover("action");
                  if (dissolveKnowledgeGroup(groupId)) {
                    kbCtx.render();
                    kbCtx.showToast(memberCount ? `已解散分组「${group.name}」，${memberCount} 个知识库已退回未分组` : `已解散分组「${group.name}」`);
                  }
                });
              }
            });
          });
        };
        renderMain();
      });
    });
  });

  // 分组标题行右侧操作：轻量确认解散分组（绝不删除任何知识库）
  workspace.querySelectorAll("[data-kb-grp-delete]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const groupId = btn.dataset.kbGrpDelete || "";
      const group = knowledgeGroups().find((g) => g.id === groupId);
      const sec = btn.closest(".kb-group-section");
      if (!group) return;

      OverlayStore.togglePopover(`kb-grp-delete:${groupId}`, () => {
        const menu = getKbNodeMenuEl();
        menu.style.maxHeight = "";
        menu.style.overflowY = "";
        sec?.classList.add("is-menu-open");
        const memberCount = knowledgeBases().filter((b) => b.data?.groupId === groupId).length;
        menu.innerHTML = `<div class="kb-menu-confirm">
          <p class="kb-menu-confirm-title">解散分组「${esc(group.name)}」？</p>
          <p class="kb-menu-confirm-desc">${memberCount ? `组内 ${memberCount} 个知识库将安全退回「未分组」，不会删除任何知识库。` : "仅移除该空分组，不会影响任何知识库。"}</p>
          <div class="kb-menu-confirm-actions">
            <button type="button" class="kb-menu-confirm-btn is-cancel" data-kb-grp-del-cancel>取消</button>
            <button type="button" class="kb-menu-confirm-btn is-danger" data-kb-grp-del-confirm="${esc(group.id)}">确认解散</button>
          </div>
        </div>`;
        OverlayStore.openPopover({
          id: `kb-grp-delete:${groupId}`,
          type: "kb-node-menu",
          el: menu,
          anchorEl: btn,
          placement: "bottom-end",
          offset: 6,
          onClose: () => {
            sec?.classList.remove("is-menu-open");
          }
        });

        menu.querySelector("[data-kb-grp-del-cancel]")?.addEventListener("click", (ce) => {
          ce.stopPropagation();
          OverlayStore.closePopover("cancel");
        });
        menu.querySelector("[data-kb-grp-del-confirm]")?.addEventListener("click", (ce) => {
          ce.stopPropagation();
          OverlayStore.closePopover("action");
          if (dissolveKnowledgeGroup(groupId)) {
            kbCtx.render();
            kbCtx.showToast(memberCount ? `已解散分组「${group.name}」，${memberCount} 个知识库已退回未分组` : `已解散分组「${group.name}」`);
          }
        });
      });
    });
  });

  // 分组标题最左侧 ⋮⋮ 拖拽排序（≥5px 移动阈值）
  workspace.querySelectorAll("[data-kb-group-drag]").forEach((handle) => {
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const groupId = handle.dataset.kbGroupDrag || "";
      if (!groupId || kbState.renamingGroupId === groupId) return;
      const sec = handle.closest(".kb-group-section[data-kb-group-id]");
      if (!sec) return;
      e.stopPropagation();
      kbLobbyDrag.type = "group";
      kbLobbyDrag.active = false;
      kbLobbyDrag.id = groupId;
      kbLobbyDrag.sourceGroupKey = groupId;
      kbLobbyDrag.startX = e.clientX;
      kbLobbyDrag.startY = e.clientY;
      kbLobbyDrag.lastX = e.clientX;
      kbLobbyDrag.lastY = e.clientY;
      kbLobbyDrag.pointerId = e.pointerId;
      kbLobbyDrag.pointerType = e.pointerType || "mouse";
      kbLobbyDrag.sourceEl = sec;
    });
  });

  // 知识库首页卡片 / 列表行拖拽（≥5px 移动阈值，支持跨分组、置顶解耦、400ms 悬停展开折叠分组）
  workspace.querySelectorAll(".kb-base-card[data-kb-base-id], .kb-base-row[data-kb-base-id]").forEach((card) => {
    card.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest("button, a, input, textarea, select, [data-kb-base-pin], [data-kb-base-menu], [data-kb-open]")) return;
      if (kbState.creatingGroupInline || kbState.renamingGroupId) return;
      const kbId = card.dataset.kbBaseId || "";
      if (!kbId) return;
      const srcKey = card.closest("[data-kb-group-key]")?.dataset?.kbGroupKey || "__ungrouped__";
      clearTimeout(kbLobbyDrag.longPressTimer);
      kbLobbyDrag.type = "base";
      kbLobbyDrag.active = false;
      kbLobbyDrag.id = kbId;
      kbLobbyDrag.sourceGroupKey = srcKey;
      kbLobbyDrag.startX = e.clientX;
      kbLobbyDrag.startY = e.clientY;
      kbLobbyDrag.lastX = e.clientX;
      kbLobbyDrag.lastY = e.clientY;
      kbLobbyDrag.pointerId = e.pointerId;
      kbLobbyDrag.pointerType = e.pointerType || "mouse";
      kbLobbyDrag.sourceEl = card;
      if (kbLobbyDrag.pointerType === "touch") {
        kbLobbyDrag.longPressTimer = window.setTimeout(() => {
          if (kbLobbyDrag.type === "base" && kbLobbyDrag.id === kbId && !kbLobbyDrag.active) {
            activateLobbyDrag();
          }
        }, 320);
      }
    });
  });

  // 知识库卡片/列表右上角菜单（编辑信息、移动到分组、导出备份、置顶、二次确认删除）
  workspace.querySelectorAll("[data-kb-base-menu]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const kb = findPage(btn.dataset.kbBaseMenu);
    const cardEl = btn.closest(".kb-base-card, .kb-base-row");
    if (!kb) return;

    OverlayStore.togglePopover(`kb-base-menu:${kb.id}`, () => {
      const menu = getKbNodeMenuEl();
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      cardEl?.classList.add("is-menu-open");

      const closeBaseMenu = () => {
        OverlayStore.closePopoverIf(`kb-base-menu:${kb.id}`);
      };

      const renderMoveGroupMenu = () => {
        const groups = knowledgeGroups();
        const validIds = new Set(groups.map((g) => g.id));
        const curGroupId = kb.data?.groupId && validIds.has(kb.data.groupId) ? kb.data.groupId : "";
        menu.innerHTML = `
          <button type="button" class="kb-menu-item" data-kb-bm-back>← 返回</button>
          <div class="kb-menu-divider"></div>
          ${groups.length
            ? groups.map((g) => `<button type="button" class="kb-menu-item${curGroupId === g.id ? " active" : ""}" data-kb-bm-group="${esc(g.id)}"><span>${esc(g.name)}</span>${curGroupId === g.id ? "<small>✓</small>" : ""}</button>`).join("")
            : `<div class="kb-menu-label">暂无自定义分组</div>`}
          ${curGroupId ? `<button type="button" class="kb-menu-item" data-kb-bm-group=""><span>移出分组</span></button>` : ""}
          <div class="kb-menu-divider"></div>
          <button type="button" class="kb-menu-item" data-kb-bm-new-group>＋ 新建分组</button>
        `;
        OverlayStore.repositionActivePopover();
        menu.querySelector("[data-kb-bm-back]")?.addEventListener("click", (be) => {
          be.stopPropagation();
          renderMainMenu();
        });
        menu.querySelectorAll("[data-kb-bm-group]").forEach((gBtn) => {
          gBtn.addEventListener("click", (ge) => {
            ge.stopPropagation();
            const nextGroupId = gBtn.dataset.kbBmGroup || null;
            kb.data = { ...(kb.data || {}), groupId: nextGroupId };
            saveKnowledgeMetaChanges([kb]);
            closeBaseMenu();
            kbCtx.render();
            const targetGroup = nextGroupId ? groups.find((g) => g.id === nextGroupId) : null;
            kbCtx.showToast(targetGroup ? `已移动到分组「${targetGroup.name}」` : "已移出分组");
          });
        });
        menu.querySelector("[data-kb-bm-new-group]")?.addEventListener("click", (ne) => {
          ne.stopPropagation();
          menu.innerHTML = `
            <button type="button" class="kb-menu-item" data-kb-bm-sub-back>← 返回分组列表</button>
            <form class="kb-menu-tag-form kb-menu-inline-group-form" style="flex-direction:column;gap:6px;padding:6px" data-kb-bm-ng-form>
              <input type="text" maxlength="40" placeholder="输入新分组名称…" data-kb-bm-ng-input autocomplete="off" />
              <button type="submit">创建并移入</button>
            </form>
          `;
          OverlayStore.repositionActivePopover();
          const ngInput = menu.querySelector("[data-kb-bm-ng-input]");
          ngInput?.focus();
          menu.querySelector("[data-kb-bm-sub-back]")?.addEventListener("click", (be) => {
            be.stopPropagation();
            renderMoveGroupMenu();
          });
          ngInput?.addEventListener("keydown", (ke) => {
            if (ke.isComposing) return;
            if (ke.key === "Enter") {
              ke.preventDefault();
              ke.stopPropagation();
              menu.querySelector("[data-kb-bm-ng-form]")?.requestSubmit?.();
            } else if (ke.key === "Escape") {
              ke.preventDefault();
              ke.stopPropagation();
              renderMoveGroupMenu();
            }
          });
          menu.querySelector("[data-kb-bm-ng-form]")?.addEventListener("submit", (fe) => {
            fe.preventDefault();
            fe.stopPropagation();
            const cleanName = (ngInput?.value || "").trim();
            if (!cleanName) {
              kbCtx.showToast("请输入分组名称");
              ngInput?.focus();
              return;
            }
            const grp = createKnowledgeGroup(cleanName);
            if (!grp) return;
            kb.data = { ...(kb.data || {}), groupId: grp.id };
            saveKnowledgeMetaChanges([kb]);
            closeBaseMenu();
            kbCtx.render();
            kbCtx.showToast(`已创建分组「${grp.name}」并移入`);
          });
        });
      };

      const renderMainMenu = () => {
        const pinned = Boolean(kb.data?.isPinned ?? kb.data?.pinned);
        menu.innerHTML = `
          <button type="button" class="kb-menu-item" data-kb-bm="edit">✎ 编辑信息（名称/图标/简介）</button>
          <button type="button" class="kb-menu-item kb-menu-has-sub" data-kb-bm="move-group"><span>▤ 移动到分组</span><small>▸</small></button>
          <button type="button" class="kb-menu-item" data-kb-bm="export">⇩ 导出全库备份</button>
          <button type="button" class="kb-menu-item" data-kb-bm="pin">${pinned ? "取消置顶" : "📌 置顶知识库"}</button>
          <div class="kb-menu-divider"></div>
          <button type="button" class="kb-menu-item danger" data-kb-bm="delete">⌫ 删除知识库</button>
        `;
        OverlayStore.openPopover({
          id: `kb-base-menu:${kb.id}`,
          type: "kb-node-menu",
          el: menu,
          anchorEl: btn,
          updateIfSame: true,
          placement: "bottom-end",
          offset: 6,
          onClose: () => {
            cardEl?.classList.remove("is-menu-open");
          }
        });
        menu.querySelectorAll("[data-kb-bm]").forEach((item) => {
          item.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const act = item.dataset.kbBm;
            if (act === "pin") {
              closeBaseMenu();
              toggleKnowledgeBasePin(kb);
            } else if (act === "move-group") {
              renderMoveGroupMenu();
            } else if (act === "edit") {
              menu.innerHTML = `
                <button type="button" class="kb-menu-item" data-kb-be-back>← 返回</button>
                <form class="kb-menu-tag-form" style="flex-direction:column;gap:8px;padding:6px" data-kb-bedit-form>
                  <div style="display:flex;gap:6px">
                    <input type="text" class="kb-menu-emoji-input" maxlength="4" value="${esc(kb.data?.emoji || "▤")}" data-kb-be-emoji placeholder="图标" />
                    <input type="text" maxlength="60" value="${esc(kb.title || "")}" data-kb-be-title placeholder="知识库名称" />
                  </div>
                  <input type="text" maxlength="120" value="${esc(kb.data?.description || "")}" data-kb-be-desc placeholder="一句话简介（可选）" />
                  <button type="submit">保存信息</button>
                </form>`;
              OverlayStore.repositionActivePopover();
              menu.querySelector("[data-kb-be-back]")?.addEventListener("click", (be) => {
                be.stopPropagation();
                renderMainMenu();
              });
              menu.querySelector("[data-kb-be-title]")?.focus();
              menu.querySelector("[data-kb-bedit-form]")?.addEventListener("submit", (fe) => {
                fe.preventDefault();
                fe.stopPropagation();
                const nextTitle = (menu.querySelector("[data-kb-be-title]")?.value || "").trim();
                if (!nextTitle) {
                  kbCtx.showToast("知识库名称不能为空");
                  menu.querySelector("[data-kb-be-title]")?.focus();
                  return;
                }
                const nextEmoji = (menu.querySelector("[data-kb-be-emoji]")?.value || "").trim() || "▤";
                const nextDesc = (menu.querySelector("[data-kb-be-desc]")?.value || "").trim();
                kb.title = nextTitle.slice(0, 120);
                kb.data = { ...(kb.data || {}), name: nextTitle, emoji: nextEmoji, description: nextDesc };
                savePage(kb, { immediate: true });
                closeBaseMenu();
                kbCtx.render();
                kbCtx.showToast("已更新知识库信息");
              });
            } else if (act === "export") {
              closeBaseMenu();
              await kbCtx.exportBackupFile({
                kb,
                getPages: () => knowledgePages({ includeBases: true }).filter((p) => p.id === kb.id || getRootKbId(p.id) === kb.id)
              });
            } else if (act === "delete") {
              const docCount = countKbDescendants(kb.id);
              menu.innerHTML = `<div class="kb-menu-confirm">
                <p class="kb-menu-confirm-title">确认删除「${esc(kb.title || "知识库")}」？</p>
                <p class="kb-menu-confirm-desc">${docCount ? `将连同库内 ${docCount} 篇文档一并移入回收箱，可在回收箱恢复。` : "该知识库将移入回收箱，可在回收箱恢复。"}</p>
                <div class="kb-menu-confirm-actions">
                  <button type="button" class="kb-menu-confirm-btn is-cancel" data-kb-bm-cancel>取消</button>
                  <button type="button" class="kb-menu-confirm-btn is-danger" data-kb-bm-confirm>移入回收站</button>
                </div>
              </div>`;
              OverlayStore.repositionActivePopover();
              menu.querySelector("[data-kb-bm-cancel]")?.addEventListener("click", (ce) => { ce.stopPropagation(); closeBaseMenu(); });
              menu.querySelector("[data-kb-bm-confirm]")?.addEventListener("click", (ce) => {
                ce.stopPropagation();
                closeBaseMenu();
                trashKnowledgePage(kb.id);
              });
            }
          });
        });
      };

      renderMainMenu();
    });
  }));

  workspace.querySelectorAll("[data-kb-new-base]").forEach((btn) => btn.addEventListener("click", () => {
    openCreateKnowledgeBaseModal();
  }));
  workspace.querySelectorAll("[data-kb-unfiled-toggle]").forEach((btn) => btn.addEventListener("click", () => {
    const nextCollapsed = !isUnfiledSectionCollapsed();
    try { localStorage.setItem(KB_UNFILED_COLLAPSED_KEY, String(nextCollapsed)); } catch {}
    kbCtx.render();
  }));
  workspace.querySelectorAll("[data-kb-enter-unfiled]").forEach((btn) => btn.addEventListener("click", () => {
    const firstDoc = unfiledRootDocs()[0];
    if (firstDoc) openKnowledgePage(firstDoc.id);
  }));
  workspace.querySelectorAll("[data-kb-unfiled-trash]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    trashKnowledgePage(btn.dataset.kbUnfiledTrash || "");
  }));
  workspace.querySelectorAll("[data-kb-archive-doc]").forEach((btn) => {
    if (btn.closest("[data-kb-pane]")) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openArchiveToKbPopover(btn.dataset.kbArchiveDoc || "", btn);
    });
  });
  workspace.querySelectorAll("[data-kb-open-trash]").forEach((btn) => btn.addEventListener("click", openKnowledgeTrash));
  workspace.querySelectorAll("[data-kb-expand-sidebar]").forEach((btn) => btn.addEventListener("click", () => { setKbSidebarCollapsedState(false); }));
  workspace.querySelectorAll("[data-kb-toggle-tags]").forEach((btn) => btn.addEventListener("click", () => { kbState.tagsOpen = !kbState.tagsOpen; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-filter-tag]").forEach((btn) => btn.addEventListener("click", () => { kbState.selectedTag = kbState.selectedTag === btn.dataset.kbFilterTag ? "" : btn.dataset.kbFilterTag; setActiveKbId(null); kbState.mobileTab = "editor"; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-clear-tag]").forEach((btn) => btn.addEventListener("click", () => { kbState.selectedTag = ""; kbCtx.render(); }));

  // Lobby & non-sidebar open links (card rows, recent items, etc.)
  workspace.querySelectorAll("[data-kb-open]").forEach((btn) => {
    if (btn.closest("#kb-sidebar") || btn.closest("[data-kb-pane]")) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openKnowledgePage(btn.dataset.kbOpen);
    });
  });

  bindKbSidebarEvents(workspace.querySelector("#kb-sidebar"), workspace);

  // Resizer
  const resizer = workspace.querySelector("#kb-resizer");
  resizer?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = kbState.sidebarWidth;
    const onMove = (ev) => {
      kbState.sidebarWidth = Math.min(420, Math.max(200, startWidth + (ev.clientX - startX)));
      workspace.style.setProperty("--kb-sidebar-width", `${kbState.sidebarWidth}px`);
    };
    const onUp = () => {
      localStorage.setItem(KB_SIDEBAR_WIDTH_KEY, String(kbState.sidebarWidth));
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  // Split tree tabs, pane activation, docking, resizers & linked scroll
  workspace.querySelectorAll("[data-kb-pane]").forEach((paneEl) => {
    const paneId = paneEl.dataset.kbPane;
    paneEl.addEventListener("mousedown", () => {
      if (kbState.activePaneId !== paneId) setActivePane(paneId);
    });
    paneEl.addEventListener("focusin", () => {
      if (kbState.activePaneId !== paneId) setActivePane(paneId);
    });
  });

  const tabTooltip = getKbTabTooltipEl();
  let tabTooltipTimer = 0;
  const hideTabTooltip = () => {
    if (tabTooltipTimer) {
      window.clearTimeout(tabTooltipTimer);
      tabTooltipTimer = 0;
    }
    if (tabTooltip) tabTooltip.hidden = true;
  };
  workspace.querySelectorAll(".kb-tabs-scroll").forEach((scroller) => {
    scroller.addEventListener("scroll", hideTabTooltip, { passive: true });
  });

  workspace.querySelectorAll("[data-kb-tab]").forEach((tabEl) => {
    tabEl.addEventListener("mouseenter", () => {
      if (!tabTooltip) return;
      const tabPage = findPage(tabEl.dataset.kbTab);
      const { ancestors, title } = getTabTooltipData(tabPage);
      const fallbackText = tabEl.dataset.kbTabTooltip || "";
      if (!title && !ancestors.length && !fallbackText) return;
      if (tabTooltipTimer) window.clearTimeout(tabTooltipTimer);
      tabTooltipTimer = window.setTimeout(() => {
        tabTooltipTimer = 0;
        if (!tabEl.isConnected) return;
        tabTooltip.classList.remove("is-single-line", "is-two-line", "is-measuring-single");
        tabTooltip.style.visibility = "hidden";
        tabTooltip.style.left = "-9999px";
        tabTooltip.style.top = "-9999px";

        if (tabPage) {
          const inlineAncestorsHtml = ancestors.length
            ? ancestors.map((seg) => `<span class="kb-tab-tooltip-seg">${esc(seg)}</span><span class="kb-tab-tooltip-sep" aria-hidden="true">/</span>`).join("")
            : "";
          tabTooltip.classList.add("is-measuring-single");
          tabTooltip.innerHTML = `<div class="kb-tab-tooltip-inline">${inlineAncestorsHtml}<span class="kb-tab-tooltip-title">${esc(title)}</span></div>`;
          tabTooltip.hidden = false;

          const maxSingleWidth = Math.min(290, window.innerWidth - 24);
          const singleWidth = tabTooltip.getBoundingClientRect().width;
          tabTooltip.classList.remove("is-measuring-single");

          if (singleWidth <= maxSingleWidth) {
            tabTooltip.classList.add("is-single-line");
          } else {
            tabTooltip.classList.add("is-two-line");
            const twoLinePathHtml = ancestors.length
              ? `<div class="kb-tab-tooltip-path">${ancestors.map((seg) => `<span class="kb-tab-tooltip-seg">${esc(seg)}</span>`).join('<span class="kb-tab-tooltip-sep" aria-hidden="true">/</span>')}</div>`
              : "";
            tabTooltip.innerHTML = `${twoLinePathHtml}<div class="kb-tab-tooltip-title">${esc(title)}</div>`;
          }
        } else {
          tabTooltip.classList.add("is-single-line");
          tabTooltip.innerHTML = `<div class="kb-tab-tooltip-inline"><span class="kb-tab-tooltip-title">${esc(fallbackText)}</span></div>`;
          tabTooltip.hidden = false;
        }

        const rect = tabEl.getBoundingClientRect();
        const tipRect = tabTooltip.getBoundingClientRect();
        const left = Math.max(12, Math.min(window.innerWidth - tipRect.width - 12, rect.left));
        const top = Math.min(window.innerHeight - tipRect.height - 8, rect.bottom + 6);
        tabTooltip.style.left = `${Math.round(left)}px`;
        tabTooltip.style.top = `${Math.round(top)}px`;
        tabTooltip.style.visibility = "";
      }, 270);
    });
    tabEl.addEventListener("mouseleave", hideTabTooltip);
    tabEl.addEventListener("mousedown", hideTabTooltip);
    tabEl.addEventListener("click", (e) => {
      if (e.target.closest("[data-kb-close-tab]")) return;
      openPageInPane(tabEl.dataset.kbTab, { paneId: tabEl.dataset.kbPaneId });
    });
    tabEl.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const paneId = tabEl.dataset.kbPaneId;
      const tabId = tabEl.dataset.kbTab;
      const menu = getKbNodeMenuEl();
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      menu.innerHTML = `
        <button type="button" class="kb-menu-item" data-kb-tm="split-h">向右拆分 (左右分屏)</button>
        <button type="button" class="kb-menu-item" data-kb-tm="split-v">向下拆分 (上下分屏)</button>
        <button type="button" class="kb-menu-item danger" data-kb-tm="close">关闭标签页</button>
      `;
      OverlayStore.openPopover({
        id: `kb-tab-menu:${paneId}:${tabId}`,
        type: "kb-node-menu",
        el: menu,
        anchorEl: tabEl,
        point: { x: e.clientX, y: e.clientY }
      });
      menu.querySelectorAll("[data-kb-tm]").forEach((item) => {
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          OverlayStore.closePopover("action");
          if (item.dataset.kbTm === "split-h") splitPane(paneId, "horizontal", { initialPageId: tabId });
          else if (item.dataset.kbTm === "split-v") splitPane(paneId, "vertical", { initialPageId: tabId });
          else closeTabInPane(paneId, tabId);
        });
      });
    });
    tabEl.addEventListener("dragstart", (e) => {
      hideTabTooltip();
      workspace.dataset.kbDragTabId = tabEl.dataset.kbTab;
      workspace.dataset.kbDragFromPane = tabEl.dataset.kbPaneId;
      e.dataTransfer.setData("text/plain", tabEl.dataset.kbTab);
      tabEl.classList.add("is-dragging");
    });
    tabEl.addEventListener("dragend", () => {
      tabEl.classList.remove("is-dragging");
      workspace.dataset.kbDragTabId = "";
      workspace.dataset.kbDragFromPane = "";
      const gOv = workspace.querySelector("#kb-global-drop-overlay");
      if (gOv) gOv.hidden = true;
      workspace.querySelectorAll(".kb-tabbar").forEach((tb) => tb.classList.remove("is-drop-target"));
    });
  });

  workspace.querySelectorAll("[data-kb-close-tab]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeTabInPane(btn.dataset.kbPaneId, btn.dataset.kbCloseTab);
  }));
  workspace.querySelectorAll("[data-kb-new-tab]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const paneId = btn.dataset.kbNewTab;
    if (kbState.activePaneId !== paneId) setActivePane(paneId);
    void createKnowledgePage({ newTab: true, paneId });
  }));

  // Two-tier WYSIWYG Tab Drag & Drop Docking (24px outer root split + 25% diagonal inner pane + single-tab collapse compensation)
  const kbMain = workspace.querySelector(".kb-main");
  const globalOverlay = workspace.querySelector("#kb-global-drop-overlay");
  let currentDockTarget = null;

  const computeDockPreview = (e) => {
    const tabId = workspace.dataset.kbDragTabId;
    const fromPaneId = workspace.dataset.kbDragFromPane;
    const sidebarPageId = workspace.dataset.kbDragSidebarPageId;
    if ((!tabId || !fromPaneId) && !sidebarPageId) return null;
    if (!kbMain) return null;
    const fromPane = fromPaneId ? findPane(fromPaneId) : null;
    if (tabId && !fromPane) return null;
    const mainRect = kbMain.getBoundingClientRect();
    const W = mainRect.width;
    const H = mainRect.height;
    const isSingleTab = fromPane ? fromPane.tabs.length <= 1 : false;

    // Tier 1: Outer 24px global edge ring -> Root Split
    const EDGE = 24;
    const dEdges = [
      { zone: "left", dist: e.clientX - mainRect.left },
      { zone: "right", dist: mainRect.right - e.clientX },
      { zone: "top", dist: e.clientY - mainRect.top },
      { zone: "bottom", dist: mainRect.bottom - e.clientY }
    ].filter((d) => d.dist >= 0 && d.dist <= EDGE).sort((a, b) => a.dist - b.dist);

    if (dEdges.length && !(kbState.layout.type === "pane" && isSingleTab && !sidebarPageId)) {
      const z = dEdges[0].zone;
      if ((z !== "left" && z !== "right") || canRootSplitHorizontally(fromPaneId, { showToast: false })) {
        const rect = z === "left" ? { left: 0, top: 0, width: W * 0.5, height: H }
          : z === "right" ? { left: W * 0.5, top: 0, width: W * 0.5, height: H }
          : z === "top" ? { left: 0, top: 0, width: W, height: H * 0.5 }
          : { left: 0, top: H * 0.5, width: W, height: H * 0.5 };
        return { kind: "root", zone: z, rect };
      }
    }

    // Tier 2: Inner local pane zone (diagonal nearest-edge 25%)
    const paneEl = e.target?.closest?.("[data-kb-pane]")
      || [...kbMain.querySelectorAll("[data-kb-pane]")].find((el) => {
        const r = el.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
    if (!paneEl) return null;
    const toPaneId = paneEl.dataset.kbPane;
    if (!sidebarPageId && toPaneId === fromPaneId && isSingleTab) return null;

    const pRect = paneEl.getBoundingClientRect();
    let baseRect = {
      left: pRect.left - mainRect.left,
      top: pRect.top - mainRect.top,
      width: pRect.width,
      height: pRect.height
    };
    if (!sidebarPageId && isSingleTab && toPaneId !== fromPaneId && kbState.layout.type !== "pane") {
      const postTree = removePaneFromTree(JSON.parse(JSON.stringify(kbState.layout)), fromPaneId);
      const postRects = computeLayoutRects(postTree, { left: 0, top: 0, width: W, height: H });
      const compensated = postRects.get(toPaneId);
      if (compensated) baseRect = compensated;
    }

    const canSplitHorizHere = baseRect.width >= KB_MIN_PANE_WIDTH * 2 + KB_SPLIT_RESIZER_SIZE;
    let zone = sidebarPageId ? (canSplitHorizHere ? "right" : "bottom") : "center";
    if (!e.target?.closest?.("[data-kb-tabbar]")) {
      const rx = (e.clientX - pRect.left) / Math.max(1, pRect.width);
      const ry = (e.clientY - pRect.top) / Math.max(1, pRect.height);
      const nearest = [
        { z: "left", d: rx },
        { z: "right", d: 1 - rx },
        { z: "top", d: ry },
        { z: "bottom", d: 1 - ry }
      ].sort((a, b) => a.d - b.d)[0];
      if (nearest.d < 0.25) {
        if ((nearest.z !== "left" && nearest.z !== "right") || canSplitHorizHere || sidebarPageId) {
          zone = nearest.z;
        }
      }
    }

    const rect = zone === "left" ? { left: baseRect.left, top: baseRect.top, width: baseRect.width * 0.5, height: baseRect.height }
      : zone === "right" ? { left: baseRect.left + baseRect.width * 0.5, top: baseRect.top, width: baseRect.width * 0.5, height: baseRect.height }
      : zone === "top" ? { left: baseRect.left, top: baseRect.top, width: baseRect.width, height: baseRect.height * 0.5 }
      : zone === "bottom" ? { left: baseRect.left, top: baseRect.top + baseRect.height * 0.5, width: baseRect.width, height: baseRect.height * 0.5 }
      : baseRect;

    return { kind: "pane", toPaneId, zone, rect };
  };

  kbMain?.addEventListener("dragover", (e) => {
    if ((!workspace.dataset.kbDragTabId && !workspace.dataset.kbDragSidebarPageId) || !globalOverlay) return;
    const target = computeDockPreview(e);
    if (!target) {
      globalOverlay.hidden = true;
      currentDockTarget = null;
      return;
    }
    e.preventDefault();
    currentDockTarget = target;
    const pad = 4;
    globalOverlay.style.left = `${Math.round(target.rect.left + pad)}px`;
    globalOverlay.style.top = `${Math.round(target.rect.top + pad)}px`;
    globalOverlay.style.width = `${Math.max(12, Math.round(target.rect.width - pad * 2))}px`;
    globalOverlay.style.height = `${Math.max(12, Math.round(target.rect.height - pad * 2))}px`;
    globalOverlay.hidden = false;
  });

  kbMain?.addEventListener("dragleave", (e) => {
    if (!kbMain.contains(e.relatedTarget) && globalOverlay) {
      globalOverlay.hidden = true;
      currentDockTarget = null;
    }
  });

  kbMain?.addEventListener("drop", (e) => {
    const tabId = workspace.dataset.kbDragTabId;
    const fromPane = workspace.dataset.kbDragFromPane;
    const sidebarPageId = workspace.dataset.kbDragSidebarPageId;
    if ((!tabId || !fromPane) && !sidebarPageId) return;
    if (!globalOverlay) return;
    const target = computeDockPreview(e) || currentDockTarget;
    globalOverlay.hidden = true;
    currentDockTarget = null;
    if (!target) return;
    e.preventDefault();
    if (sidebarPageId && !tabId) {
      workspace.dataset.kbDragSidebarPageId = "";
      kbState.showHome = false;
      const toPaneId = target.toPaneId || kbState.activePaneId || collectPanes(kbState.layout)[0]?.id;
      const splitDir = target.zone === "top" || target.zone === "bottom" ? "vertical" : "horizontal";
      const insertBefore = target.zone === "left" || target.zone === "top";
      splitPane(toPaneId, splitDir, { initialPageId: sidebarPageId, insertBefore });
      return;
    }
    if (target.kind === "root") {
      const splitDir = target.zone === "top" || target.zone === "bottom" ? "vertical" : "horizontal";
      const insertBefore = target.zone === "left" || target.zone === "top";
      moveTabToRootSplit(fromPane, tabId, splitDir, insertBefore);
      return;
    }
    const { toPaneId, zone } = target;
    if (zone === "left") moveTabBetweenPanes(fromPane, tabId, toPaneId, { splitDir: "horizontal", insertBefore: true });
    else if (zone === "right") moveTabBetweenPanes(fromPane, tabId, toPaneId, { splitDir: "horizontal", insertBefore: false });
    else if (zone === "top") moveTabBetweenPanes(fromPane, tabId, toPaneId, { splitDir: "vertical", insertBefore: true });
    else if (zone === "bottom") moveTabBetweenPanes(fromPane, tabId, toPaneId, { splitDir: "vertical", insertBefore: false });
    else moveTabBetweenPanes(fromPane, tabId, toPaneId);
  });

  // Split resizers (drag to resize, double-click to reset 50/50)
  workspace.querySelectorAll("[data-kb-split-resizer]").forEach((sRes) => {
    const splitId = sRes.dataset.kbSplitResizer;
    const dir = sRes.dataset.dir;
    sRes.addEventListener("dblclick", () => {
      const splitNode = findSplit(splitId);
      if (!splitNode) return;
      const splitEl = workspace.querySelector(`[data-kb-split="${CSS.escape(splitId)}"]`);
      const containerSize = splitEl ? (dir === "vertical" ? splitEl.getBoundingClientRect().height : splitEl.getBoundingClientRect().width) : 0;
      splitNode.ratio = clampSplitRatioForNode(splitNode, 0.5, containerSize);
      if (splitEl) {
        const p1 = (splitNode.ratio * 100).toFixed(2);
        const p2 = ((1 - splitNode.ratio) * 100).toFixed(2);
        splitEl.style[dir === "vertical" ? "gridTemplateRows" : "gridTemplateColumns"] = `minmax(0,${p1}fr) 6px minmax(0,${p2}fr)`;
      }
      saveSplitLayout();
    });
    sRes.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const splitNode = findSplit(splitId);
      const splitEl = workspace.querySelector(`[data-kb-split="${CSS.escape(splitId)}"]`);
      if (!splitNode || !splitEl) return;
      const rect = splitEl.getBoundingClientRect();
      const containerSize = dir === "vertical" ? rect.height : rect.width;
      const availSize = Math.max(1, containerSize - KB_SPLIT_RESIZER_SIZE);
      const onMove = (ev) => {
        const raw = dir === "vertical"
          ? (ev.clientY - rect.top - KB_SPLIT_RESIZER_SIZE / 2) / availSize
          : (ev.clientX - rect.left - KB_SPLIT_RESIZER_SIZE / 2) / availSize;
        splitNode.ratio = clampSplitRatioForNode(splitNode, raw, containerSize);
        const p1 = (splitNode.ratio * 100).toFixed(2);
        const p2 = ((1 - splitNode.ratio) * 100).toFixed(2);
        splitEl.style[dir === "vertical" ? "gridTemplateRows" : "gridTemplateColumns"] = `minmax(0,${p1}fr) 6px minmax(0,${p2}fr)`;
      };
      const onUp = () => {
        saveSplitLayout();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });

  // Preserve per-pane scroll position across re-renders + linked scroll sync across opted-in panes
  let syncingScroll = false;
  workspace.querySelectorAll("[data-kb-pane]").forEach((paneEl) => {
    const paneId = paneEl.dataset.kbPane;
    const pageId = paneEl.dataset.kbPageId || "";
    const scroller = paneEl.querySelector(".kb-canvas-scroll");
    if (scroller) {
      const saved = kbState.paneScrollTops.get(paneId);
      if (saved && saved.pageId === pageId) {
        if (saved.scrollTop > 0) {
          scroller.scrollTop = saved.scrollTop;
          requestAnimationFrame(() => {
            if (scroller.isConnected && kbState.paneScrollTops.get(paneId)?.pageId === pageId && scroller.scrollTop !== saved.scrollTop) {
              scroller.scrollTop = saved.scrollTop;
            }
          });
        }
      } else {
        kbState.paneScrollTops.set(paneId, { pageId, scrollTop: 0 });
      }
    }
    scroller?.addEventListener("scroll", () => {
      kbState.paneScrollTops.set(paneId, { pageId, scrollTop: scroller.scrollTop });
      if (syncingScroll || !kbState.linkedScrollPanes.has(paneId)) return;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const ratio = max > 0 ? scroller.scrollTop / max : 0;
      syncingScroll = true;
      workspace.querySelectorAll("[data-kb-pane]").forEach((otherEl) => {
        const otherId = otherEl.dataset.kbPane;
        if (otherId === paneId || !kbState.linkedScrollPanes.has(otherId)) return;
        const otherScroller = otherEl.querySelector(".kb-canvas-scroll");
        if (!otherScroller) return;
        const otherMax = otherScroller.scrollHeight - otherScroller.clientHeight;
        const nextTop = otherMax > 0 ? ratio * otherMax : 0;
        otherScroller.scrollTop = nextTop;
        kbState.paneScrollTops.set(otherId, { pageId: otherEl.dataset.kbPageId || "", scrollTop: otherScroller.scrollTop });
      });
      requestAnimationFrame(() => { syncingScroll = false; });
    });
  });

  // Bind each pane's topbar actions and page editor with explicit paneId & docId context
  workspace.querySelectorAll("[data-kb-pane]").forEach((paneEl) => {
    const paneId = paneEl.dataset.kbPane || "";
    const docId = paneEl.dataset.kbPageId || "";
    const page = docId ? findPage(docId) : null;
    if (!page) return;
    const blocks = ensureKnowledgeBlocks(page);
    page.data = { ...(page.data || {}), blocks };

    paneEl.querySelector("[data-kb-tabbar-search]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetPaneId = e.currentTarget.dataset.kbPaneId || e.currentTarget.dataset.kbTabbarSearch || paneId;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      openCommandPalette({ global: true, paneId: targetPaneId });
    });

    paneEl.querySelectorAll("[data-kb-toggle-read-mode]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPaneId = e.currentTarget.dataset.kbPaneId || paneId;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      kbState.readMode = !kbState.readMode;
      kbCtx.render();
      kbCtx.showToast?.(kbState.readMode ? "已开启阅读模式" : "已关闭阅读模式");
    }));
    const scrollerEl = paneEl.querySelector(".kb-canvas-scroll");
    if (kbState.readMode && scrollerEl && !isKnowledgeBaseEntry(page)) {
      const enterEditFromReadMode = (target) => {
        if (!kbState.readMode) return;
        if (target?.closest?.("button, a, select, input[type='range'], .kb-audio-play, .kb-backlinks-toggle, .kb-linked-notes, [data-kb-todo-toggle], [data-kb-toggle-block], [data-kb-heading-toggle], [data-kb-open], [data-kb-card-open], [data-kb-web-url], [data-kb-card-web-link]")) return;
        const paneId = paneEl.dataset.kbPane;
        const hitTitle = Boolean(target?.closest?.(".kb-page-title"));
        const targetBlockId = target?.closest?.("[data-kb-block]")?.dataset?.kbBlock || "";
        kbState.readMode = false;
        kbCtx.render();
        const nextPane = document.querySelector(`[data-kb-pane="${CSS.escape(paneId)}"]`) || getActivePaneEl();
        if (hitTitle) {
          const nextTitle = nextPane?.querySelector(".kb-page-title");
          nextTitle?.focus?.({ preventScroll: true });
        } else if (targetBlockId) {
          focusBlockElement(targetBlockId, true, nextPane);
        }
      };
      scrollerEl.addEventListener("dblclick", (e) => {
        enterEditFromReadMode(e.target);
      });
      let lastTapAt = 0;
      let lastTapX = 0;
      let lastTapY = 0;
      let touchStartPoint = null;
      scrollerEl.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) {
          touchStartPoint = null;
          return;
        }
        touchStartPoint = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });
      scrollerEl.addEventListener("touchend", (e) => {
        if (!kbState.readMode || !touchStartPoint || e.changedTouches.length !== 1) {
          touchStartPoint = null;
          return;
        }
        const t = e.changedTouches[0];
        const moved = Math.hypot(t.clientX - touchStartPoint.x, t.clientY - touchStartPoint.y);
        touchStartPoint = null;
        if (moved > 12) {
          lastTapAt = 0;
          return;
        }
        const now = Date.now();
        if (now - lastTapAt <= 320 && Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY) <= 28) {
          lastTapAt = 0;
          if (e.cancelable) e.preventDefault();
          enterEditFromReadMode(e.target);
        } else {
          lastTapAt = now;
          lastTapX = t.clientX;
          lastTapY = t.clientY;
        }
      });
    }
    paneEl.querySelectorAll("[data-kb-toggle-fav]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPaneId = e.currentTarget.dataset.kbPaneId || paneId;
      const targetDocId = e.currentTarget.dataset.kbDocId || e.currentTarget.dataset.kbToggleFav || docId;
      const targetPage = findPage(targetDocId) || page;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      targetPage.data = { ...(targetPage.data || {}), favorite: !targetPage.data?.favorite };
      savePage(targetPage, { immediate: true });
      kbCtx.render();
    }));
    const pageMenuEl = paneEl.querySelector(".kb-page-menu");
    paneEl.querySelectorAll("[data-kb-split-pane]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetPaneId = btn.dataset.kbPaneId || btn.dataset.kbSplitPane || paneId;
      const targetDocId = btn.dataset.kbDocId || docId;
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      splitPane(targetPaneId, btn.dataset.dir || "horizontal", { initialPageId: targetDocId });
    }));
    paneEl.querySelector("[data-kb-toggle-link-scroll]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const pid = e.currentTarget.dataset.kbToggleLinkScroll || paneId;
      if (kbState.linkedScrollPanes.has(pid)) kbState.linkedScrollPanes.delete(pid);
      else kbState.linkedScrollPanes.add(pid);
      const active = kbState.linkedScrollPanes.has(pid);
      e.currentTarget.classList.toggle("active", active);
      const small = e.currentTarget.querySelector("small");
      if (small) small.textContent = active ? "开" : "关";
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      kbCtx.showToast(active ? "已开启当前面板联动滚动" : "已关闭联动滚动");
    });
    paneEl.querySelector("[data-kb-page-menu-toggle]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const triggerBtn = e.currentTarget;
      const targetPaneId = triggerBtn.dataset.kbPaneId || paneId;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      if (!pageMenuEl) return;
      OverlayStore.togglePopover(`kb-page-menu:${paneId}`, () => {
        pageMenuEl.classList.toggle("is-compact-pane", paneEl.getBoundingClientRect().width < 380);
        pageMenuEl.classList.toggle("is-mobile-pane", isKbMobileViewport());
        OverlayStore.openPopover({
          id: `kb-page-menu:${paneId}`,
          type: "kb-page-menu",
          el: pageMenuEl,
          anchorEl: triggerBtn,
          placement: "bottom-end",
          offset: 6,
          restoreOnClose: true
        });
      });
    });
    paneEl.querySelectorAll("[data-kb-set-font]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPage = findPage(docId) || page;
      targetPage.data = { ...(targetPage.data || {}), font: btn.dataset.kbSetFont };
      savePage(targetPage, { immediate: true });
      kbCtx.render();
    }));
    paneEl.querySelector("[data-kb-toggle-width]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPage = findPage(docId) || page;
      targetPage.data = { ...(targetPage.data || {}), fullWidth: !targetPage.data?.fullWidth };
      savePage(targetPage, { immediate: true });
      kbCtx.render();
    });
    paneEl.querySelector(".kb-page-menu [data-kb-add-child]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPaneId = e.currentTarget.dataset.kbPaneId || paneId;
      const parentDocId = e.currentTarget.dataset.kbAddChild || docId;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      void createKnowledgePage({ parentId: parentDocId, paneId: targetPaneId });
    });
    paneEl.querySelector("[data-kb-duplicate-page]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetPaneId = e.currentTarget.dataset.kbPaneId || paneId;
      const targetDocId = e.currentTarget.dataset.kbDuplicatePage || docId;
      if (targetPaneId && kbState.activePaneId !== targetPaneId) setActivePane(targetPaneId);
      duplicateKnowledgePage(targetDocId, targetPaneId);
    });
    paneEl.querySelector("[data-kb-trash-page]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
      const targetDocId = e.currentTarget.dataset.kbTrashPage || docId;
      trashKnowledgePage(targetDocId);
    });

    if (isKnowledgeBaseEntry(page)) {
      const autoSizeTextarea = (ta) => {
        if (!ta) return;
        ta.style.height = "auto";
        ta.style.height = `${Math.max(24, ta.scrollHeight)}px`;
      };
      const titleInput = paneEl.querySelector("[data-kb-home-title]");
      const descInput = paneEl.querySelector("[data-kb-home-desc]");
      const prefaceInput = paneEl.querySelector("[data-kb-home-preface]");
      autoSizeTextarea(descInput);
      autoSizeTextarea(prefaceInput);

      titleInput?.addEventListener("input", () => {
        const nextTitle = titleInput.value.trim() || "未命名知识库";
        page.title = nextTitle.slice(0, 120);
        page.data = { ...(page.data || {}), name: nextTitle };
        workspace.querySelectorAll(".kb-header-kb-name").forEach((el) => { el.textContent = page.title; });
        savePage(page);
      });
      descInput?.addEventListener("input", () => {
        autoSizeTextarea(descInput);
        page.data = { ...(page.data || {}), description: descInput.value };
        savePage(page);
      });
      prefaceInput?.addEventListener("input", () => {
        autoSizeTextarea(prefaceInput);
        page.data = { ...(page.data || {}), preface: prefaceInput.value };
        savePage(page);
      });

      const createDocUnderOnHome = (parentId, rawTitle) => {
        const cleanTitle = String(rawTitle || "").trim();
        if (!cleanTitle) return;
        const effectiveParentId = parentId || page.id;
        const now = new Date().toISOString();
        const siblings = childrenOf(effectiveParentId);
        const entry = {
          id: crypto.randomUUID(),
          kind: "knowledge",
          title: cleanTitle.slice(0, 120),
          content: "",
          tags: [],
          data: {
            entityType: "doc",
            parentId: effectiveParentId,
            sortOrder: siblings.length,
            emoji: "📄",
            cover: "",
            favorite: false,
            font: "sans",
            fullWidth: false,
            deletedAt: null,
            deleteType: null,
            blocks: [createBlock("paragraph")]
          },
          createdAt: now,
          updatedAt: now
        };
        kbCtx.getEntries().unshift(entry);
        kbState.collapsedNodes.delete(effectiveParentId);
        kbState.kbHomeInlineAddParentId = null;
        kbCtx.markPendingSync?.(entry.id);
        touchParentKnowledgeBase(entry, now);
        kbCtx.persistLocal();
        scheduleKnowledgeSave(entry.id, true);
        rerenderKbSidebarOnly();
        kbCtx.render();
        kbCtx.showToast?.(`已新建「${entry.title}」`);
      };

      const syncHomeFilterUi = () => {
        const dirEl = paneEl.querySelector("[data-kb-home-directory]");
        if (dirEl) {
          dirEl.innerHTML = renderKbHomeDirectoryMarkup(page);
          bindHomeDirectoryEvents();
        }
        const qTrim = String(kbState.kbHomeQuery || "").trim();
        const tag = String(kbState.kbHomeTag || "");
        const hasFilter = Boolean(qTrim || tag);
        const mobileBar = paneEl.querySelector("[data-kb-home-mobile-filter-bar]");
        const mobileText = paneEl.querySelector("[data-kb-home-mobile-filter-text]");
        if (mobileBar) mobileBar.classList.toggle("is-visible", hasFilter);
        if (mobileText) {
          mobileText.textContent = hasFilter ? `已筛选：${qTrim ? `「${qTrim}」` : ""}${tag ? ` #${tag}` : ""}` : "";
        }
        const menuToggleBtn = paneEl.querySelector("[data-kb-page-menu-toggle]");
        menuToggleBtn?.classList.toggle("has-home-filter", hasFilter);

        const desktopSearch = paneEl.querySelector("[data-kb-home-search]");
        if (desktopSearch && desktopSearch !== document.activeElement) desktopSearch.value = kbState.kbHomeQuery || "";
        const menuSearch = pageMenuEl?.querySelector("[data-kb-home-menu-search]");
        if (menuSearch && menuSearch !== document.activeElement) menuSearch.value = kbState.kbHomeQuery || "";

        [paneEl, pageMenuEl].forEach((scope) => {
          if (!scope) return;
          scope.querySelectorAll("[data-kb-home-search-clear]").forEach((btn) => { btn.hidden = !kbState.kbHomeQuery; });
          scope.querySelectorAll("[data-kb-home-tag]").forEach((pill) => {
            pill.classList.toggle("active", (pill.dataset.kbHomeTag || "") === tag);
          });
        });
      };

      const bindHomeDirectoryEvents = () => {
        const dirEl = paneEl.querySelector("[data-kb-home-directory]");
        if (!dirEl) return;
        dirEl.querySelectorAll("[data-kb-home-open]").forEach((btn) => btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openKnowledgePage(btn.dataset.kbHomeOpen, { paneId, newTab: true, splitRight: Boolean(ev.metaKey || ev.ctrlKey) });
        }));
        dirEl.querySelectorAll("[data-kb-home-add-under]").forEach((btn) => btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          kbState.kbHomeInlineAddParentId = btn.dataset.kbHomeAddUnder || "";
          syncHomeFilterUi();
          const inp = dirEl.querySelector("[data-kb-home-inline-input]");
          inp?.focus();
        }));
        dirEl.querySelector("[data-kb-home-new-root]")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          void createKnowledgePage({ parentId: page.id, paneId, newTab: true });
        });
        dirEl.querySelector("[data-kb-home-clear-filter]")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          kbState.kbHomeQuery = "";
          kbState.kbHomeTag = "";
          syncHomeFilterUi();
        });
        const inlineForm = dirEl.querySelector("[data-kb-home-inline-form]");
        if (inlineForm) {
          inlineForm.addEventListener("submit", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const val = inlineForm.querySelector("[data-kb-home-inline-input]")?.value || "";
            if (!val.trim()) return;
            createDocUnderOnHome(inlineForm.dataset.kbHomeInlineForm || "", val);
          });
          inlineForm.querySelector("[data-kb-home-inline-cancel]")?.addEventListener("click", (ev) => {
            ev.stopPropagation();
            kbState.kbHomeInlineAddParentId = null;
            syncHomeFilterUi();
          });
          inlineForm.querySelector("[data-kb-home-inline-input]")?.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape") {
              ev.stopPropagation();
              kbState.kbHomeInlineAddParentId = null;
              syncHomeFilterUi();
            }
          });
        }
      };

      bindHomeDirectoryEvents();

      paneEl.querySelectorAll(".kb-kh-aside [data-kb-home-open]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openKnowledgePage(btn.dataset.kbHomeOpen, { paneId, newTab: true, splitRight: Boolean(ev.metaKey || ev.ctrlKey) });
      }));
      paneEl.querySelector(".kb-kh-mobile-filter-bar [data-kb-home-clear-filter]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        kbState.kbHomeQuery = "";
        kbState.kbHomeTag = "";
        syncHomeFilterUi();
      });

      const wireFilterScope = (scope) => {
        if (!scope) return;
        scope.querySelectorAll("[data-kb-home-search], [data-kb-home-menu-search]").forEach((inp) => {
          inp.addEventListener("input", () => {
            kbState.kbHomeQuery = inp.value;
            syncHomeFilterUi();
          });
          inp.addEventListener("click", (ev) => ev.stopPropagation());
        });
        scope.querySelectorAll("[data-kb-home-search-clear]").forEach((btn) => btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          kbState.kbHomeQuery = "";
          syncHomeFilterUi();
        }));
        scope.querySelectorAll("[data-kb-home-tag]").forEach((btn) => btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          kbState.kbHomeTag = btn.dataset.kbHomeTag || "";
          syncHomeFilterUi();
        }));
      };
      wireFilterScope(paneEl.querySelector(".kb-kh-desktop-filters"));
      wireFilterScope(pageMenuEl);

      const updateHomeConfig = (patch, toastMsg = "") => {
        const cur = getKbHomeConfig(page);
        page.data = { ...(page.data || {}), homeConfig: { ...cur, ...patch } };
        savePage(page, { immediate: true });
        kbCtx.render();
        if (toastMsg) kbCtx.showToast?.(toastMsg);
      };

      pageMenuEl?.querySelector("[data-kb-home-menu-new]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        void createKnowledgePage({ parentId: page.id, paneId, newTab: true });
      });
      pageMenuEl?.querySelectorAll("[data-kb-home-set-prefix]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const mode = btn.dataset.kbHomeSetPrefix || "auto";
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        const labels = { auto: "智能识别前缀（卷/章自动 01 编号）", bar: "森绿细竖标（无序）", number: "01 / 02 / 03 编号（有序）" };
        updateHomeConfig({ prefixMode: mode }, `目录前缀：${labels[mode] || mode}`);
      }));
      pageMenuEl?.querySelectorAll("[data-kb-home-set-landing]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const mode = btn.dataset.kbHomeSetLanding || "home";
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        const labels = { home: "知识库首页", last: "上次阅读", first: "第一篇文档" };
        updateHomeConfig({ landingMode: mode }, `默认进入：${labels[mode] || mode}`);
      }));
      pageMenuEl?.querySelector("[data-kb-home-toggle-preface]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        const next = !getKbHomeConfig(page).showPreface;
        updateHomeConfig({ showPreface: next }, next ? "已显示自由前言" : "已隐藏自由前言");
      });
      pageMenuEl?.querySelector("[data-kb-home-toggle-auto-collapse]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        const next = !getKbHomeConfig(page).sidebarAutoCollapse;
        kbState.homeSidebarManualOverride = null;
        updateHomeConfig({ sidebarAutoCollapse: next }, next ? "进首页自动收起左树已开启" : "进首页自动收起左树已关闭");
      });
      pageMenuEl?.querySelector("[data-kb-home-menu-cover]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const anchor = paneEl.querySelector("[data-kb-cycle-cover]") || paneEl.querySelector("[data-kb-page-menu-toggle]");
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        if (anchor) openCoverPicker(page, anchor);
      });
      pageMenuEl?.querySelector("[data-kb-home-menu-icon]")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const anchor = paneEl.querySelector("[data-kb-cycle-emoji]") || paneEl.querySelector("[data-kb-page-menu-toggle]");
        OverlayStore.closePopoverIf(`kb-page-menu:${paneId}`);
        if (anchor) openIconPicker(page, anchor);
      });
    }
    paneEl.querySelectorAll(".kb-backlinks [data-kb-open]").forEach((btn) => btn.addEventListener("click", (ev) => {
      openKnowledgePage(btn.dataset.kbOpen, { paneId, splitRight: Boolean(ev.metaKey || ev.ctrlKey) });
    }));
    const syncLinkedPageTitle = (targetPage) => {
      const label = `${targetPage.data?.emoji || "📄"} ${targetPage.title || "无标题页面"}`;
      workspace.querySelectorAll(`[data-kb-link="${CSS.escape(targetPage.id)}"]`).forEach((a) => {
        a.textContent = label;
      });
      knowledgePages().forEach((other) => {
        if (other.id === targetPage.id || !Array.isArray(other.data?.blocks)) return;
        let changed = false;
        other.data.blocks.forEach((b) => {
          if (!b.html || !b.html.includes(`data-kb-link="${targetPage.id}"`)) return;
          const doc = new DOMParser().parseFromString(`<div>${b.html}</div>`, "text/html");
          const links = doc.querySelectorAll(`[data-kb-link="${CSS.escape(targetPage.id)}"]`);
          if (!links.length) return;
          links.forEach((a) => { a.textContent = label; });
          b.html = doc.body.firstElementChild.innerHTML;
          b.text = stripHtmlText(b.html);
          changed = true;
        });
        if (changed) savePage(other);
      });
    };

    const renderBacklinksSection = () => {
      const section = paneEl.querySelector(".kb-backlinks");
      if (!section) return;
      const backlinks = getBacklinks(page.id);
      section.innerHTML = `<button type="button" class="kb-backlinks-toggle" data-kb-toggle-backlinks>${kbState.backlinksOpen ? "▾" : "▸"} 反向链接（${backlinks.length}）</button>
        ${kbState.backlinksOpen ? `<div class="kb-backlinks-list">${backlinks.map((item) => `<button type="button" data-kb-open="${esc(item.id)}">${esc(item.data?.emoji || "📄")} ${esc(item.title || "无标题页面")}</button>`).join("")}</div>` : ""}`;
      section.querySelector("[data-kb-toggle-backlinks]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        kbState.backlinksOpen = !kbState.backlinksOpen;
        renderBacklinksSection();
      });
      section.querySelectorAll("[data-kb-open]").forEach((btn) => btn.addEventListener("click", (ev) => {
        openKnowledgePage(btn.dataset.kbOpen, { paneId: paneEl.dataset.kbPane, splitRight: Boolean(ev.metaKey || ev.ctrlKey) });
      }));
    };

    const renderLinkedNotesSection = () => {
      const section = paneEl.querySelector(".kb-linked-notes");
      if (!section) return;
      const linkedNotes = kbCtx.getLinkedNotesForKnowledgeDoc ? kbCtx.getLinkedNotesForKnowledgeDoc(page.id) : [];
      if (!linkedNotes.length) {
        section.remove();
        return;
      }
      section.innerHTML = `<button type="button" class="kb-backlinks-toggle kb-linked-notes-toggle" data-kb-toggle-linked-notes>${kbState.linkedNotesOpen ? "▾" : "▸"} 关联小记（${linkedNotes.length}）</button>
        ${kbState.linkedNotesOpen ? `<div class="kb-linked-notes-list">${linkedNotes.map((item) => `<article class="kb-linked-note-card">
          <div class="kb-linked-note-head">
            <span class="kb-linked-note-meta" title="${esc(item.tags.join(" · "))}">${esc(item.timeLabel)}${item.tags.length ? ` · ${esc(item.tags[0])}` : ""}</span>
            <div class="kb-linked-note-actions">
              <button type="button" class="kb-linked-note-btn" data-kb-copy-linked-note="${esc(item.id)}">复制原文</button>
              <button type="button" class="kb-linked-note-btn" data-kb-jump-linked-note="${esc(item.id)}">跳转到小记</button>
              ${!item.isOriginNote ? `<button type="button" class="kb-linked-note-btn is-insert" data-kb-insert-linked-note="${esc(item.id)}">＋ 插入正文</button>` : ""}
            </div>
          </div>
          <p class="kb-linked-note-preview">${esc(item.preview)}</p>
        </article>`).join("")}</div>` : ""}`;
      bindLinkedNotesEvents(section);
    };

    const bindLinkedNotesEvents = (scopeEl) => {
      scopeEl?.querySelector("[data-kb-toggle-linked-notes]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        kbState.linkedNotesOpen = !kbState.linkedNotesOpen;
        renderLinkedNotesSection();
      });
      scopeEl?.querySelectorAll("[data-kb-copy-linked-note]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void kbCtx.copyNoteSourceById?.(btn.dataset.kbCopyLinkedNote || "");
      }));
      scopeEl?.querySelectorAll("[data-kb-jump-linked-note]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        kbCtx.jumpToNoteById?.(btn.dataset.kbJumpLinkedNote || "");
      }));
      scopeEl?.querySelectorAll("[data-kb-insert-linked-note]").forEach((btn) => btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const noteId = btn.dataset.kbInsertLinkedNote || "";
        const incoming = kbCtx.noteToKnowledgeBlocks ? kbCtx.noteToKnowledgeBlocks(noteId) : [];
        if (!incoming.length) {
          kbCtx.showToast?.("小记内容为空");
          return;
        }
        pushUndoSnapshot(page);
        const curBlocks = ensureKnowledgeBlocks(page);
        const nextBlocks = [...curBlocks, ...incoming.map((b) => ({ ...b, id: crypto.randomUUID() }))];
        page.data = { ...(page.data || {}), blocks: nextBlocks };
        page.content = blocksToPlainText(nextBlocks);
        savePage(page, { immediate: true });
        kbCtx.render();
        kbCtx.showToast?.("已插入到正文末尾");
      }));
    };

    bindLinkedNotesEvents(paneEl.querySelector(".kb-linked-notes"));

    paneEl.querySelector("[data-kb-toggle-backlinks]")?.addEventListener("click", (e) => {
      e.preventDefault();
      kbState.backlinksOpen = !kbState.backlinksOpen;
      renderBacklinksSection();
    });

function openIconPicker(page, anchorEl) {
  if (!page) return;
  const pop = getKbPickerPopoverEl();
  mountIconPickerPopover(
    pop,
    anchorEl,
    page.data,
    (nextData) => {
      page.data = { ...(page.data || {}), ...nextData };
      syncLinkedPageTitle(page);
      savePage(page, { immediate: true });
      kbCtx.render();
    },
    {
      allowRemove: true,
      popoverId: `kb-icon-picker:${page.id}`,
      onColorChange: (selectedColor) => {
        if (page.data?.icon?.type === "lucide") {
          page.data.icon.color = selectedColor;
          savePage(page, { immediate: true });
        }
      }
    }
  );
}

function openCoverPicker(page, anchorEl) {
  if (!page) return;
  const pop = getKbPickerPopoverEl();
  const popoverId = `kb-cover-picker:${page.id}`;

  let activeTab = "presets";
  let photoQuery = "";
  let photos = CURATED_COVER_PHOTOS;
  let loadingPhotos = false;

  const applyCover = (coverVal) => {
    page.data = { ...(page.data || {}), cover: coverVal, coverPosition: 50 };
    savePage(page, { immediate: true });
    OverlayStore.closePopoverIf(popoverId);
    kbCtx.render();
  };

  const renderBody = () => {
    let bodyHtml = "";
    if (activeTab === "presets") {
      bodyHtml = `<div class="kb-cover-preset-grid">
        ${Object.entries(KB_COVERS).map(([key, info]) => `<button type="button" class="kb-cover-swatch${page.data?.cover === key ? " active" : ""}" style="background:${info.css}" data-kb-cp-preset="${esc(key)}" title="${esc(info.label)}"><span>${esc(info.label)}</span></button>`).join("")}
      </div>`;
    } else if (activeTab === "online") {
      const quickTags = ["自然风景", "极简建筑", "桌面办公", "星空宇宙", "海洋", "抽象艺术"];
      bodyHtml = `
        <form class="kb-cover-search-form" data-kb-cp-search-form>
          <input class="kb-picker-search" type="search" value="${esc(photoQuery)}" placeholder="搜索在线高清图库…" data-kb-cp-search />
          <button type="submit" class="button quiet">搜索</button>
        </form>
        <div class="kb-cover-topic-chips">${quickTags.map((t) => `<button type="button" data-kb-cp-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        ${loadingPhotos ? `<div class="kb-tree-empty">正在检索高清图库…</div>` : `<div class="kb-cover-photo-grid">
          ${photos.map((p) => `<button type="button" class="kb-cover-photo-cell" data-kb-cp-url="${esc(p.url)}" title="${esc(p.title || "")}"><img src="${esc(p.thumb || p.url)}" alt="" loading="lazy" /></button>`).join("")}
        </div>`}`;
    } else {
      const canUpload = isLocalMediaUploadAllowed();
      bodyHtml = canUpload
        ? `
        <div class="kb-upload-pane">
          <p>上传本地图片作为页面封面，自动优化体积并支持上下拖拽调整位置</p>
          <label class="button primary kb-upload-btn">选择封面图片<input type="file" accept="image/*" hidden data-kb-cp-file /></label>
        </div>`
        : `
        <div class="kb-upload-pane">
          <div class="kb-upload-restricted-box">
            <span class="kb-upload-restricted-badge">内测阶段暂未开放</span>
            <p>为保障免费云端空间稳定，现阶段暂不支持上传本地封面图片，可使用「渐变与纹理」或「在线图库」外链封面。</p>
            <div class="kb-upload-restricted-actions">
              <button type="button" class="button quiet" data-kb-cp-jump="presets">渐变与纹理</button>
              <button type="button" class="button primary" data-kb-cp-jump="online">在线图库</button>
            </div>
          </div>
        </div>`;
    }

    pop.innerHTML = `
      <div class="kb-picker-head">
        <div class="kb-picker-tabs">
          <button type="button" class="${activeTab === "presets" ? "active" : ""}" data-kb-cp-tab="presets">渐变与纹理</button>
          <button type="button" class="${activeTab === "online" ? "active" : ""}" data-kb-cp-tab="online">在线图库</button>
          <button type="button" class="${activeTab === "upload" ? "active" : ""}" data-kb-cp-tab="upload">本地上传</button>
        </div>
        <button type="button" class="kb-picker-clear" data-kb-cp-remove>移除</button>
      </div>
      <div class="kb-picker-body">${bodyHtml}</div>`;
    OverlayStore.openPopover({
      id: popoverId,
      type: "kb-picker-popover",
      el: pop,
      anchorEl,
      updateIfSame: true,
      placement: "bottom-end",
      offset: 6
    });

    pop.querySelectorAll("[data-kb-cp-tab]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      activeTab = b.dataset.kbCpTab;
      renderBody();
    }));
    pop.querySelector("[data-kb-cp-remove]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      applyCover("");
    });
    pop.querySelectorAll("[data-kb-cp-preset]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      applyCover(b.dataset.kbCpPreset);
    }));
    const runPhotoSearch = async (qStr) => {
      photoQuery = qStr;
      loadingPhotos = true;
      renderBody();
      photos = await searchOnlineCovers(qStr);
      loadingPhotos = false;
      if (OverlayStore.isPopoverOpen(popoverId) && activeTab === "online") renderBody();
    };
    pop.querySelector("[data-kb-cp-search-form]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void runPhotoSearch(pop.querySelector("[data-kb-cp-search]")?.value || "");
    });
    pop.querySelectorAll("[data-kb-cp-topic]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      void runPhotoSearch(b.dataset.kbCpTopic);
    }));
    pop.querySelectorAll("[data-kb-cp-url]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      applyCover(b.dataset.kbCpUrl);
    }));
    pop.querySelectorAll("[data-kb-cp-jump]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      activeTab = b.dataset.kbCpJump;
      renderBody();
    }));
    pop.querySelector("[data-kb-cp-file]")?.addEventListener("change", async (e) => {
      if (!isLocalMediaUploadAllowed()) {
        kbCtx.showToast(KB_MEDIA_UPLOAD_RESTRICTED_MSG);
        return;
      }
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressFileToCoverImage(file);
        applyCover(dataUrl);
      } catch {
        kbCtx.showToast("封面图片处理失败");
      }
    });
  };
  renderBody();
}

    paneEl.querySelectorAll("[data-kb-cycle-emoji]").forEach((btn) => btn.addEventListener("click", (e) => {
      if (kbState.readMode && !isKnowledgeBaseEntry(page)) return;
      e.stopPropagation();
      openIconPicker(page, btn);
    }));
    paneEl.querySelectorAll("[data-kb-cycle-cover]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCoverPicker(page, btn);
    }));
    paneEl.querySelectorAll("[data-kb-remove-cover]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      page.data = { ...(page.data || {}), cover: "" };
      savePage(page, { immediate: true });
      kbCtx.render();
    }));
    paneEl.querySelectorAll("[data-kb-reposition-cover]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const banner = paneEl.querySelector(`[data-kb-cover-banner="${CSS.escape(page.id)}"]`);
      const img = banner?.querySelector(".kb-cover-img");
      if (!banner || !img) return;
      banner.classList.add("is-repositioning");
      const hint = document.createElement("div");
      hint.className = "kb-reposition-hint";
      hint.innerHTML = `<span>上下拖拽调整封面位置</span><button type="button" data-kb-repo-done>完成</button>`;
      banner.appendChild(hint);
      let pos = Math.min(100, Math.max(0, Number(page.data?.coverPosition ?? 50)));
      let dragging = false;
      let startY = 0;
      let startPos = pos;
      const onDown = (pe) => {
        if (pe.target.closest("[data-kb-repo-done]")) return;
        dragging = true;
        startY = pe.clientY;
        startPos = pos;
        banner.setPointerCapture?.(pe.pointerId);
      };
      const onMove = (pe) => {
        if (!dragging) return;
        const delta = ((startY - pe.clientY) / Math.max(80, banner.clientHeight)) * 100;
        pos = Math.round(Math.min(100, Math.max(0, startPos + delta)));
        img.style.objectPosition = `center ${pos}%`;
      };
      const onUp = () => { dragging = false; };
      banner.addEventListener("pointerdown", onDown);
      banner.addEventListener("pointermove", onMove);
      banner.addEventListener("pointerup", onUp);
      hint.querySelector("[data-kb-repo-done]")?.addEventListener("click", () => {
        banner.removeEventListener("pointerdown", onDown);
        banner.removeEventListener("pointermove", onMove);
        banner.removeEventListener("pointerup", onUp);
        banner.classList.remove("is-repositioning");
        hint.remove();
        page.data = { ...(page.data || {}), coverPosition: pos };
        savePage(page, { immediate: true });
        kbCtx.showToast("封面位置已保存");
      });
    }));
    paneEl.querySelector("[data-kb-focus-tag-input]")?.addEventListener("click", () => {
      paneEl.querySelector(".kb-tag-add-input")?.focus();
    });

    const titleInput = paneEl.querySelector(".kb-page-title");
    titleInput?.addEventListener("input", () => {
      page.title = titleInput.value;
      workspace.querySelectorAll(`[data-kb-open="${CSS.escape(page.id)}"] .kb-tree-title, [data-kb-tab="${CSS.escape(page.id)}"] .kb-tab-title`).forEach((el) => {
        el.textContent = page.title || "无标题页面";
      });
      if (page.id === kbState.activeKbId) {
        workspace.querySelectorAll(".kb-header-kb-name").forEach((el) => { el.textContent = page.title || "未命名知识库"; });
      }
      syncLinkedPageTitle(page);
      savePage(page);
    });
    titleInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        let firstBlock = blocks[0];
        const canFocusFirst = firstBlock && paneEl.querySelector(`[data-kb-editable="${CSS.escape(firstBlock.id)}"], [data-kb-code-input="${CSS.escape(firstBlock.id)}"]`);
        if (!canFocusFirst) {
          firstBlock = createBlock("paragraph");
          blocks.unshift(firstBlock);
          savePage(page);
          rerenderBlocksOnly(page);
        }
        focusBlockElement(firstBlock.id, false, paneEl);
      }
    });

    const tagInput = paneEl.querySelector(".kb-tag-add-input");
    tagInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const tag = tagInput.value.trim().slice(0, 24);
        if (!tag) return;
        page.tags = [...new Set([...(page.tags || []), tag])];
        savePage(page, { immediate: true });
        kbCtx.render();
      }
    });
    paneEl.querySelectorAll("[data-kb-remove-tag]").forEach((btn) => btn.addEventListener("click", () => {
      page.tags = (page.tags || []).filter((t) => t !== btn.dataset.kbRemoveTag);
      savePage(page, { immediate: true });
      kbCtx.render();
    }));
    paneEl.querySelectorAll("[data-kb-open-source-note]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      kbCtx.openNoteSourcePreview?.(btn.dataset.kbOpenSourceNote || "");
    }));
    paneEl.querySelectorAll("[data-kb-archive-doc]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openArchiveToKbPopover(btn.dataset.kbArchiveDoc || "", btn);
    }));

    attachBlocksRuntime(paneEl, page, blocks);
    attachAtomToolbarRuntime(paneEl, page, blocks);
    attachPaneMiniToc(paneEl);
  });

  bindLinkHoverScope(workspace, (linkEl) => {
    if (kbState.readMode) return null;
    const editable = linkEl.closest?.("[data-kb-editable]");
    const paneEl = linkEl.closest?.("[data-kb-pane]");
    const page = paneEl ? getPanePage(paneEl) : null;
    if (!editable || !page) return null;
    return {
      scope: "knowledge",
      canRemove: true,
      onModeChange: (id, mode, extra) => applyKbWebLinkMode(page, id, mode, extra),
      onRemove: (id) => removeKbWebLink(page, id),
      onNotify: (msg) => kbCtx.showToast(msg)
    };
  });
}

function rerenderBlocksOnly(page) {
  const workspace = document.querySelector("#kb-workspace");
  if (!workspace || !page) { kbCtx.render(); return; }
  const blocks = ensureKnowledgeBlocks(page);
  const matchingPanes = [...workspace.querySelectorAll(`[data-kb-pane][data-kb-page-id="${CSS.escape(page.id)}"]`)];
  if (!matchingPanes.length) { kbCtx.render(); return; }
  matchingPanes.forEach((paneEl) => {
    const blocksRoot = paneEl.querySelector(".kb-blocks");
    if (!blocksRoot) return;
    blocksRoot.innerHTML = renderBlocksListMarkup(blocks);
    bindBlocksScope(blocksRoot, page, blocks, paneEl);
  });
}

function isCaretAtStart(el) {
  const sel = window.getSelection();
  if (!sel || !sel.isCollapsed || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (!el.contains(range.startContainer)) return false;
  const probe = document.createRange();
  probe.setStart(el, 0);
  probe.setEnd(range.startContainer, range.startOffset);
  if (probe.toString().replace(/\u200B/g, "").length > 0) return false;
  const frag = probe.cloneContents();
  return !frag.querySelector("img, br, a");
}

function placeCaretAtMarker(container, markerSelector = "[data-kb-caret]") {
  const marker = container.querySelector(markerSelector);
  if (!marker) return;
  const range = document.createRange();
  range.setStartBefore(marker);
  range.collapse(true);
  marker.remove();
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

function stripDataMediaFromBlock(block) {
  let stripped = false;
  if (!block || typeof block !== "object") return { block, stripped };
  if (block.type === "image" && /^(data|blob):/i.test(String(block.url || "").trim())) {
    return { block: null, stripped: true };
  }
  if (block.type === "card") {
    if (/^(data|blob):/i.test(String(block.coverUrl || "").trim())) {
      block.coverUrl = "";
      stripped = true;
    }
    if (/^(data|blob):/i.test(String(block.audioUrl || "").trim())) {
      block.audioUrl = "";
      stripped = true;
    }
  } else if (block.type === "cardRow" && Array.isArray(block.columns)) {
    block.columns.forEach((col) => {
      if (/^(data|blob):/i.test(String(col?.coverUrl || "").trim())) {
        col.coverUrl = "";
        stripped = true;
      }
      if (/^(data|blob):/i.test(String(col?.audioUrl || "").trim())) {
        col.audioUrl = "";
        stripped = true;
      }
    });
  }
  return { block, stripped };
}

function parseClipboardHtmlToBlocks(html = "", { allowDataImages = true } = {}) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.body;
  if (!root) return { isMultiBlock: false, inlineHtml: "", strippedDataMedia: false };
  let strippedDataMedia = false;
  const jsonHost = root.querySelector("[data-kb-blocks]");
  if (jsonHost?.dataset?.kbBlocks) {
    try {
      const rawBlocks = JSON.parse(jsonHost.dataset.kbBlocks);
      if (Array.isArray(rawBlocks) && rawBlocks.length) {
        let cloned = rawBlocks.map(cloneBlockDeep);
        if (!allowDataImages) {
          const cleaned = [];
          for (const b of cloned) {
            const res = stripDataMediaFromBlock(b);
            if (res.stripped) strippedDataMedia = true;
            if (res.block) cleaned.push(res.block);
          }
          cloned = cleaned;
        }
        return { isMultiBlock: true, blocks: cloned, strippedDataMedia };
      }
    } catch { /* fallback to HTML parsing */ }
  }
  const isKbClipboard = Boolean(root.querySelector("[data-kb-clipboard]"));
  const hasBlockMarkup = Boolean(root.querySelector("[data-kb-clipboard], [data-kb-blocks], h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,pre,hr,table"));
  const inlineWrapper = !hasBlockMarkup ? root.querySelector("[data-kb-inline]") : null;
  if (inlineWrapper) {
    return { isMultiBlock: false, inlineHtml: sanitizeInlineHtml(inlineWrapper.innerHTML) };
  }

  const parsedBlocks = [];
  let inlineBuf = "";
  const flushInline = () => {
    const clean = sanitizeInlineHtml(inlineBuf);
    if (stripHtmlText(clean) || /<(br|a|code|b|strong|i|em|u|s|span|mark)/i.test(clean)) {
      parsedBlocks.push(createBlock("paragraph", { html: clean, text: stripHtmlText(clean) }));
    }
    inlineBuf = "";
  };

  const blockSelector = "h1,h2,h3,h4,h5,h6,p,div,ul,ol,blockquote,pre,hr,table,section,article,main";
  const containerTags = new Set(["SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV", "FIGURE", "FIGCAPTION", "CENTER", "FORM", "FIELDSET"]);
  const walk = (container) => {
    [...container.childNodes].forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        inlineBuf += esc(node.textContent || "");
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName;
      if (["SCRIPT", "STYLE", "META", "LINK"].includes(tag)) return;
      const kbType = node.getAttribute("data-kb-type");
      const indent = Number(node.getAttribute("data-indent") || 0) || 0;

      if (containerTags.has(tag)
        || (tag === "DIV" && (node.hasAttribute("data-kb-clipboard") || (!kbType && node.querySelector(blockSelector))))
        || (tag === "SPAN" && !kbType && node.querySelector(blockSelector))) {
        flushInline();
        walk(node);
        return;
      }
      if (tag === "TABLE") {
        flushInline();
        const rows = [...node.querySelectorAll("tr")]
          .map((tr) => [...tr.querySelectorAll("th, td")].map((cell) => (cell.textContent || "").trim()))
          .filter((r) => r.length > 0);
        if (rows.length) {
          const maxCols = Math.max(...rows.map((r) => r.length));
          const normRows = rows.map((r) => [...r, ...Array(Math.max(0, maxCols - r.length)).fill("")]);
          parsedBlocks.push(createBlock("table", { rows: normRows }));
        }
        return;
      }
      if (kbType === "callout") {
        flushInline();
        const inner = sanitizeInlineHtml(node.innerHTML);
        parsedBlocks.push(createBlock("callout", { html: inner, text: stripHtmlText(inner), emoji: node.getAttribute("data-emoji") || "💡", indent }));
        return;
      }
      if (kbType === "toggle") {
        flushInline();
        const inner = sanitizeInlineHtml(node.innerHTML);
        parsedBlocks.push(createBlock("toggle", { html: inner, text: stripHtmlText(inner), indent,
          detail: node.getAttribute("data-kb-detail") || "", open: node.getAttribute("data-kb-expanded") !== "false" }));
        return;
      }
      if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4" || tag === "H5" || tag === "H6") {
        flushInline();
        const type = tag.toLowerCase();
        const inner = sanitizeInlineHtml(node.innerHTML);
        parsedBlocks.push(createBlock(type, { html: inner, text: stripHtmlText(inner), indent }));
        return;
      }
      if (tag === "UL" || tag === "OL") {
        flushInline();
        const parseListNode = (listEl, depth = 0) => {
          const listKbType = listEl.getAttribute("data-kb-type");
          const listType = listKbType === "todo" ? "todo" : (listEl.tagName === "OL" ? "ol" : "ul");
          const checked = listEl.getAttribute("data-checked") === "true";
          const explicitIndent = Number(listEl.getAttribute("data-indent") || 0) || 0;
          const itemIndent = Math.min(4, Math.max(depth, explicitIndent));
          [...listEl.children].forEach((child) => {
            if (child.tagName === "UL" || child.tagName === "OL") {
              parseListNode(child, depth + 1);
              return;
            }
            if (child.tagName !== "LI") return;
            const clone = child.cloneNode(true);
            [...clone.querySelectorAll("ul, ol")].forEach((nl) => nl.remove());
            const inner = sanitizeInlineHtml(clone.innerHTML);
            if (stripHtmlText(inner) || /<(br|a|code|b|strong|i|em|u|s|span|mark)/i.test(inner)) {
              parsedBlocks.push(createBlock(listType, { html: inner, text: stripHtmlText(inner), checked, indent: itemIndent }));
            }
            const origNested = [...child.children].flatMap((c) => {
              if (c.tagName === "UL" || c.tagName === "OL") return [c];
              return [...c.querySelectorAll(":scope > ul, :scope > ol")];
            });
            origNested.forEach((nl) => parseListNode(nl, itemIndent + 1));
          });
        };
        parseListNode(node, indent);
        return;
      }
      if (tag === "BLOCKQUOTE") {
        flushInline();
        const inner = sanitizeInlineHtml(node.innerHTML);
        parsedBlocks.push(createBlock("quote", { html: inner, text: stripHtmlText(inner), indent }));
        return;
      }
      if (tag === "PRE") {
        flushInline();
        const codeText = (node.textContent || "").replace(/\r\n/g, "\n");
        parsedBlocks.push(createBlock("code", { text: codeText, lang: node.getAttribute("data-lang") || "text" }));
        return;
      }
      if (tag === "HR") {
        flushInline();
        parsedBlocks.push(createBlock("divider"));
        return;
      }
      if (tag === "IMG" && node.getAttribute("src")) {
        flushInline();
        const src = String(node.getAttribute("src") || "").trim();
        if (!allowDataImages && /^(data|blob):/i.test(src)) {
          strippedDataMedia = true;
          return;
        }
        parsedBlocks.push(createBlock("image", { url: src, text: node.getAttribute("alt") || "" }));
        return;
      }
      if (tag === "P" || tag === "DIV") {
        flushInline();
        const inner = sanitizeInlineHtml(node.innerHTML);
        if (stripHtmlText(inner) || kbType === "paragraph") {
          parsedBlocks.push(createBlock("paragraph", { html: inner, text: stripHtmlText(inner), indent }));
        }
        return;
      }
      inlineBuf += node.outerHTML;
    });
  };
  walk(root);
  flushInline();

  if (!isKbClipboard && parsedBlocks.length === 1 && parsedBlocks[0].type === "paragraph") {
    return { isMultiBlock: false, inlineHtml: parsedBlocks[0].html || "", strippedDataMedia };
  }
  if (!parsedBlocks.length) {
    return { isMultiBlock: false, inlineHtml: sanitizeInlineHtml(html), strippedDataMedia };
  }
  return { isMultiBlock: true, blocks: parsedBlocks, strippedDataMedia };
}

export function htmlToKnowledgeBlocks(html = "") {
  const parsed = parseClipboardHtmlToBlocks(html);
  if (parsed?.isMultiBlock && Array.isArray(parsed.blocks) && parsed.blocks.length) {
    return parsed.blocks.map((b) => ({
      ...b,
      html: b.html ? sanitizeInlineHtml(b.html) : "",
      text: b.text || stripHtmlText(b.html || "")
    }));
  }
  const inline = parsed?.inlineHtml || sanitizeInlineHtml(html);
  const parts = String(inline || "").split(/<br\s*\/?>/i).map((p) => sanitizeInlineHtml(p)).filter((p) => stripHtmlText(p) || /<a\b/i.test(p));
  if (parts.length) {
    return parts.map((part) => createBlock("paragraph", { html: part, text: stripHtmlText(part) }));
  }
  return [createBlock("paragraph")];
}

function findKbBlockWithLink(page, linkId) {
  const blocks = ensureKnowledgeBlocks(page);
  const needle = `data-link-id="${linkId}"`;
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if ((b.html || "").includes(needle)) {
      return { blocks, block: b, idx: i };
    }
  }
  return null;
}

function hydrateKbLinkMetadata(page, seedLink) {
  if (!page || !seedLink?.url) return;
  fetchLinkMetadata(seedLink.url, kbCtx.showConfirmDialog).then((meta) => {
    if (!meta || page !== findPage(page.id) || isKnowledgeTrashed(page)) return;
    const blocks = ensureKnowledgeBlocks(page);
    let updated = false;
    let liveAnchor = null;

    const inlineHit = findKbBlockWithLink(page, seedLink.id);
    if (inlineHit) {
      const div = document.createElement("div");
      div.innerHTML = inlineHit.block.html || "";
      const aEl = div.querySelector(`[data-link-id="${CSS.escape(seedLink.id)}"]`);
      if (aEl) {
        const cur = readLinkDataFromElement(aEl);
        if (cur && cur.url === seedLink.url) {
          const shouldUpdateTitle = Boolean(
            meta.siteTitle && (!cur.siteTitle || meta.hasPageTitle || needsLinkTitleHydration(cur))
          );
          const next = createWebLinkData(cur.url, {
            ...cur,
            siteTitle: shouldUpdateTitle ? meta.siteTitle : cur.siteTitle,
            description: meta.description || cur.description,
            favicon: meta.favicon || cur.favicon,
            coverImage: meta.coverImage || cur.coverImage
          });
          applyLinkDataToElement(aEl, next);
          inlineHit.block.html = sanitizeInlineHtml(div.innerHTML);
          inlineHit.block.text = stripHtmlText(inlineHit.block.html);
          updated = true;

          document.querySelectorAll(`#kb-workspace [data-kb-pane][data-kb-page-id="${CSS.escape(page.id)}"] [data-link-id="${CSS.escape(seedLink.id)}"]`).forEach((domA) => {
            applyLinkDataToElement(domA, next);
            liveAnchor = domA;
          });
        }
      }
    } else {
      let updatedBlock = null;
      let updatedIdx = -1;
      for (let i = 0; i < blocks.length; i += 1) {
        const b = blocks[i];
        const checkCard = (card) => {
          if (card?.webLink?.id !== seedLink.id || card.webLink.url !== seedLink.url) return false;
          // 元数据返回前用户可能已经编辑了卡片，不覆盖手写内容。
          if (card.title !== (card.webLink.siteTitle || deriveSiteNameFromDomain(card.webLink.url))
            || card.summary !== (card.webLink.description || "")
            || card.coverUrl !== (card.webLink.coverImage || "")) return false;
          const shouldUpdateTitle = Boolean(
            meta.siteTitle && (!card.webLink.siteTitle || meta.hasPageTitle || needsLinkTitleHydration(card.webLink))
          );
          card.webLink = {
            ...card.webLink,
            siteTitle: shouldUpdateTitle ? meta.siteTitle : card.webLink.siteTitle,
            description: meta.description || card.webLink.description,
            favicon: meta.favicon || card.webLink.favicon,
            coverImage: meta.coverImage || card.webLink.coverImage
          };
          const nextTitle = card.webLink.siteTitle || deriveSiteNameFromDomain(card.webLink.url);
          const nextSummary = card.webLink.description || "";
          card.title = nextTitle;
          card.titleHtml = esc(nextTitle);
          card.summary = nextSummary;
          card.bodyHtml = esc(nextSummary);
          if (card.webLink.coverImage) card.coverUrl = card.webLink.coverImage;
          return true;
        };
        if (b.type === "card" && checkCard(b)) { updated = true; updatedBlock = b; updatedIdx = i; break; }
        if (b.type === "cardRow" && Array.isArray(b.columns) && b.columns.some(checkCard)) { updated = true; updatedBlock = b; updatedIdx = i; break; }
      }
      if (updated && updatedBlock) {
        document.querySelectorAll(`#kb-workspace [data-kb-pane][data-kb-page-id="${CSS.escape(page.id)}"]`).forEach((paneEl) => {
          const oldRow = paneEl.querySelector(`[data-kb-block="${CSS.escape(updatedBlock.id)}"]`);
          if (!oldRow || !oldRow.parentElement) return;
          const temp = document.createElement("div");
          temp.innerHTML = renderBlockMarkup(updatedBlock, updatedIdx, blocks);
          const nextRow = temp.firstElementChild;
          if (!nextRow) return;
          oldRow.replaceWith(nextRow);
          bindBlocksScope(nextRow.parentElement, page, blocks, paneEl, { singleRow: nextRow });
        });
      }
    }

    if (updated) {
      savePage(page, { immediate: true });
      refreshLinkFloatingUi(seedLink.id, liveAnchor);
    }
  });
}

function applyKbWebLinkMode(page, linkId, nextMode, { customText } = {}) {
  if (!page || !linkId) return;
  const hit = findKbBlockWithLink(page, linkId);
  if (!hit) return;
  const { blocks, block, idx } = hit;
  const div = document.createElement("div");
  div.innerHTML = block.html || "";
  const aEl = div.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
  if (!aEl) return;
  const cur = readLinkDataFromElement(aEl);
  if (!cur) return;

  pushUndoSnapshot(page);
  if (nextMode === "card") {
    const pRange = document.createRange();
    pRange.setStart(div, 0);
    pRange.setEndBefore(aEl);
    const pDiv = document.createElement("div");
    pDiv.appendChild(pRange.cloneContents());
    const prefixHtml = sanitizeInlineHtml(pDiv.innerHTML);

    const sRange = document.createRange();
    sRange.setStartAfter(aEl);
    sRange.setEnd(div, div.childNodes.length);
    const sDiv = document.createElement("div");
    sDiv.appendChild(sRange.cloneContents());
    const suffixHtml = sanitizeInlineHtml(sDiv.innerHTML);

    const cardBlock = createWebLinkInfoCard(cur, { prevInlineMode: cur.displayMode });
    const replacement = [];
    const hasPrefix = Boolean(stripHtmlText(prefixHtml) || /<a\b/i.test(prefixHtml));
    const hasSuffix = Boolean(stripHtmlText(suffixHtml) || /<a\b/i.test(suffixHtml));
    if (hasPrefix) {
      replacement.push({ ...block, html: prefixHtml, text: stripHtmlText(prefixHtml) });
    }
    replacement.push({ ...cardBlock, type: "card", id: hasPrefix ? crypto.randomUUID() : block.id });
    if (hasSuffix) {
      replacement.push(createBlock("paragraph", { html: suffixHtml, text: stripHtmlText(suffixHtml), indent: block.indent || 0 }));
    }
    blocks.splice(idx, 1, ...replacement);
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
    if (needsLinkTitleHydration(cur)) {
      hydrateKbLinkMetadata(page, cur);
    }
    return;
  }

  const mode = normalizeDisplayMode(nextMode, { allowCard: true });
  const nextData = createWebLinkData(cur.url, {
    ...cur,
    displayMode: mode,
    prevInlineMode: mode,
    customText: customText !== undefined ? customText : cur.customText
  });
  applyLinkDataToElement(aEl, nextData);
  block.html = sanitizeInlineHtml(div.innerHTML);
  block.text = stripHtmlText(block.html);
  let liveAnchor = null;
  document.querySelectorAll(`#kb-workspace [data-kb-pane][data-kb-page-id="${CSS.escape(page.id)}"] [data-link-id="${CSS.escape(linkId)}"]`).forEach((domA) => {
    applyLinkDataToElement(domA, nextData);
    liveAnchor = domA;
  });
  savePage(page, { immediate: true });
  refreshLinkFloatingUi(linkId, liveAnchor);
  if (mode === "title" && needsLinkTitleHydration(nextData)) {
    hydrateKbLinkMetadata(page, nextData);
  }
}

function removeKbWebLink(page, linkId) {
  if (!page || !linkId) return;
  const hit = findKbBlockWithLink(page, linkId);
  if (!hit) return;
  const { block } = hit;
  const div = document.createElement("div");
  div.innerHTML = block.html || "";
  const aEl = div.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
  if (!aEl) return;
  pushUndoSnapshot(page);
  aEl.remove();
  block.html = sanitizeInlineHtml(div.innerHTML);
  block.text = stripHtmlText(block.html);
  document.querySelectorAll(`#kb-workspace [data-kb-pane][data-kb-page-id="${CSS.escape(page.id)}"] [data-link-id="${CSS.escape(linkId)}"]`).forEach((domA) => domA.remove());
  savePage(page, { immediate: true });
}

function convertKbCardToInlineLink(page, cardId, findCardLocation) {
  const blocks = ensureKnowledgeBlocks(page);
  const loc = findCardLocation(cardId);
  if (!loc?.card?.webLink?.url) return;
  const wl = loc.card.webLink;
  pushUndoSnapshot(page);
  const targetMode = normalizeDisplayMode(wl.prevInlineMode || (wl.customText ? "custom" : "title"), { allowCard: false });
  const linkData = createWebLinkData(wl.url, {
    ...wl,
    displayMode: targetMode,
    prevInlineMode: targetMode
  });
  const linkHtml = renderWebLinkHtml(linkData);
  const paraBlock = createBlock("paragraph", {
    id: loc.colIdx >= 0 ? crypto.randomUUID() : loc.card.id,
    html: linkHtml,
    text: stripHtmlText(linkHtml)
  });
  if (loc.colIdx >= 0) {
    loc.block.columns.splice(loc.colIdx, 1);
    if (loc.block.columns.length <= 1) {
      const sole = loc.block.columns[0];
      if (sole) blocks.splice(loc.blockIdx, 1, { ...sole, type: "card" }, paraBlock);
      else blocks.splice(loc.blockIdx, 1, paraBlock);
    } else {
      loc.block.ratios = loc.block.columns.map(() => 1 / loc.block.columns.length);
      blocks.splice(loc.blockIdx + 1, 0, paraBlock);
    }
  } else {
    blocks.splice(loc.blockIdx, 1, paraBlock);
  }
  if (kbState.selectedCardId === cardId) kbState.selectedCardId = "";
  savePage(page, { immediate: true });
  rerenderBlocksOnly(page);
}

function bindBlocksScope(scopeRoot, page, blocks, workspace, { singleRow = null } = {}) {
  const root = singleRow || scopeRoot;

  // Editable blocks
  root.querySelectorAll("[data-kb-editable]").forEach((el) => {
    const blockId = el.dataset.kbEditable;
    const block = blocks.find((b) => b.id === blockId);
    if (!block) return;

    el.querySelectorAll("[data-kb-link]").forEach((link) => {
      const target = findPage(link.dataset.kbLink);
      const broken = !target || Boolean(target.data?.trashedAt);
      link.classList.toggle("is-broken", broken);
      link.title = broken ? "该页面已删除或移入回收站（已失效）" : "";
    });

    el.addEventListener("click", (e) => {
      const link = e.target.closest("[data-kb-link]");
      if (link) {
        e.preventDefault();
        const target = findPage(link.dataset.kbLink);
        if (!target || target.data?.trashedAt) {
          kbCtx.showToast("该超链接指向的页面已失效（已删除或在回收站中）");
          return;
        }
        openKnowledgePage(link.dataset.kbLink, {
          paneId: workspace?.dataset?.kbPane || kbState.activePaneId,
          splitRight: Boolean(e.metaKey || e.ctrlKey)
        });
      }
    });

    el.addEventListener("input", () => {
      pushUndoSnapshot(page, { mergeTyping: true });
      const plain = (el.textContent || "").replace(/\u200B/g, "");
      // Markdown shortcuts at start of paragraph (works on empty line or in front of existing text)
      if (block.type === "paragraph") {
        const mdMap = [
          [/^######\s/, "h6"],
          [/^#####\s/, "h5"],
          [/^####\s/, "h4"],
          [/^###\s/, "h3"],
          [/^##\s/, "h2"],
          [/^#\s/, "h1"],
          [/^[-*]\s/, "ul"],
          [/^1\.\s/, "ol"],
          [/^\[\]\s/, "todo"],
          [/^>\s/, "quote"],
          [/^---$/, "divider"],
          [/^```$/, "code"]
        ];
        const matched = mdMap.find(([regex]) => regex.test(plain));
        if (matched) {
          const rest = plain.replace(matched[0], "");
          block.type = matched[1];
          block.html = esc(rest);
          block.text = rest;
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id, true);
          return;
        }
      }

      if (el.querySelector("h1,h2,h3,h4,h5,h6,p,div,ul,ol,blockquote,pre,hr,table")) {
        const parsedInner = parseClipboardHtmlToBlocks(el.innerHTML);
        if (parsedInner.isMultiBlock && parsedInner.blocks?.length) {
          const curIdx = blocks.findIndex((b) => b.id === blockId);
          if (curIdx >= 0) {
            blocks.splice(curIdx, 1, ...parsedInner.blocks);
            savePage(page, { immediate: true });
            rerenderBlocksOnly(page);
            focusBlockElement(parsedInner.blocks[parsedInner.blocks.length - 1].id, true);
            return;
          }
        }
      }

      block.html = sanitizeInlineHtml(el.innerHTML);
      block.text = plain;
      savePage(page);

      // Slash command detection
      if (plain.startsWith("/")) {
        kbState.slash = { blockId, query: plain.slice(1), activeIndex: 0 };
        renderSlashMenu(blockId);
      } else if (kbState.slash?.blockId === blockId) {
        kbState.slash = null;
        renderSlashMenu(blockId);
      }

      // [[ 或 @ 双向链接触发
      const wikiMatch = plain.match(/(?:\[\[|@)([^\[\]@\s]*)$/) || plain.match(/\[\[([^\]]*)$/);
      if (wikiMatch) {
        kbState.linkPicker = { blockId, query: wikiMatch[1], activeIndex: 0 };
        renderLinkMenu(blockId);
      } else if (kbState.linkPicker?.blockId === blockId) {
        kbState.linkPicker = null;
        renderLinkMenu(blockId);
      }
    });

    el.addEventListener("keydown", (e) => {
      // Slash menu navigation
      if (kbState.slash?.blockId === blockId && kbState.slash.matches?.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); kbState.slash.activeIndex = (kbState.slash.activeIndex + 1) % kbState.slash.matches.length; renderSlashMenu(blockId); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); kbState.slash.activeIndex = (kbState.slash.activeIndex - 1 + kbState.slash.matches.length) % kbState.slash.matches.length; renderSlashMenu(blockId); return; }
        if (e.key === "Enter") { e.preventDefault(); applySlashCommand(kbState.slash.matches[kbState.slash.activeIndex].type); return; }
        if (e.key === "Escape") { e.preventDefault(); OverlayStore.closePopoverIf("kb-slash-menu"); kbState.slash = null; return; }
      }
      // Wiki link menu navigation
      if (kbState.linkPicker?.blockId === blockId && kbState.linkPicker.matches?.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); kbState.linkPicker.activeIndex = (kbState.linkPicker.activeIndex + 1) % kbState.linkPicker.matches.length; renderLinkMenu(blockId); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); kbState.linkPicker.activeIndex = (kbState.linkPicker.activeIndex - 1 + kbState.linkPicker.matches.length) % kbState.linkPicker.matches.length; renderLinkMenu(blockId); return; }
        if (e.key === "Enter") { e.preventDefault(); insertWikiLink(kbState.linkPicker.matches[kbState.linkPicker.activeIndex].id); return; }
        if (e.key === "Escape") { e.preventDefault(); OverlayStore.closePopoverIf("kb-link-menu"); kbState.linkPicker = null; return; }
      }

      const sel = window.getSelection();
      const hasRangeSelection = Boolean(sel && !sel.isCollapsed && sel.rangeCount);
      if ((e.key === "Backspace" || e.key === "Delete") && hasRangeSelection) {
        const range = sel.getRangeAt(0);
        if (el.contains(range.startContainer) && el.contains(range.endContainer)) {
          e.preventDefault();
          pushUndoSnapshot(page);
          range.deleteContents();
          sel.removeAllRanges();
          sel.addRange(range);
          range.collapse(true);
          block.html = sanitizeInlineHtml(el.innerHTML);
          block.text = (el.textContent || "").replace(/\u200B/g, "");
          savePage(page);
        }
        return;
      }

      const idx = blocks.findIndex((b) => b.id === blockId);
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        pushUndoSnapshot(page);
        const isHeading = Boolean(HEADING_LEVEL[block.type]);
        // 折叠态标题行按 Enter：直接在折叠容器正下方外层新建普通段落
        if (isHeading && block.collapsed) {
          const [, hEnd] = getBlockSubtreeRange(blocks, idx);
          const nextBlock = createBlock("paragraph", { outOfHeading: true });
          blocks.splice(hEnd + 1, 0, nextBlock);
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(nextBlock.id, false);
          return;
        }
        const isList = ["ul", "ol", "todo"].includes(block.type);
        if (isList && !stripHtmlText(el.innerHTML)) {
          block.type = "paragraph";
          block.indent = 0;
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
          return;
        }
        // 光标位于块中间时，将光标后的内容拆分为下一个块
        let tailHtml = "";
        if (sel && sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) {
          const tailRange = document.createRange();
          const curRange = sel.getRangeAt(0);
          tailRange.setStart(curRange.endContainer, curRange.endOffset);
          tailRange.setEnd(el, el.childNodes.length);
          const frag = tailRange.extractContents();
          const tmp = document.createElement("div");
          tmp.appendChild(frag);
          tailHtml = sanitizeInlineHtml(tmp.innerHTML);
        }
        block.html = sanitizeInlineHtml(el.innerHTML);
        block.text = (el.textContent || "").replace(/\u200B/g, "");
        const nextBlock = createBlock(isList ? block.type : "paragraph", {
          html: tailHtml,
          text: stripHtmlText(tailHtml),
          indent: isList ? (block.indent || 0) : 0,
          ...( !isHeading && block.outOfHeading ? { outOfHeading: true } : {} )
        });
        blocks.splice(idx + 1, 0, nextBlock);
        savePage(page);
        const currentRow = el.closest("[data-kb-block]");
        if (currentRow && nextBlock.type !== "ol" && !isHeading) {
          const temp = document.createElement("div");
          temp.innerHTML = renderBlockMarkup(nextBlock, idx + 1, blocks);
          const nextRow = temp.firstElementChild;
          currentRow.insertAdjacentElement("afterend", nextRow);
          bindBlocksScope(nextRow.parentElement, page, blocks, workspace, { singleRow: nextRow });
          focusBlockElement(nextBlock.id, false);
        } else {
          rerenderBlocksOnly(page);
          focusBlockElement(nextBlock.id, false);
        }
      } else if (e.key === "Backspace" && isCaretAtStart(el)) {
        if (block.type === "toggle" && block.detail) {
          e.preventDefault();
          kbCtx.showToast("折叠块仍有详情，请用块菜单删除整块");
          return;
        }
        if (block.type !== "paragraph" && !stripHtmlText(el.innerHTML)) {
          e.preventDefault();
          pushUndoSnapshot(page);
          block.type = "paragraph";
          block.indent = 0;
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
        } else if (idx === 0 && blocks.length > 1 && !stripHtmlText(el.innerHTML)) {
          e.preventDefault();
          pushUndoSnapshot(page);
          blocks.splice(0, 1);
          savePage(page);
          el.closest("[data-kb-block]")?.remove();
          focusBlockElement(blocks[0].id, false);
        } else if (idx > 0) {
          e.preventDefault();
          pushUndoSnapshot(page);
          const prevBlock = blocks[idx - 1];
          const prevEditable = workspace.querySelector(`[data-kb-editable="${CSS.escape(prevBlock.id)}"]`);
          if (prevEditable) {
            const curHtml = sanitizeInlineHtml(el.innerHTML);
            const prevHtml = sanitizeInlineHtml(prevEditable.innerHTML);
            prevEditable.innerHTML = `${prevHtml}<span data-kb-caret></span>${curHtml}`;
            placeCaretAtMarker(prevEditable);
            prevBlock.html = sanitizeInlineHtml(prevEditable.innerHTML);
            prevBlock.text = (prevEditable.textContent || "").replace(/\u200B/g, "");
            blocks.splice(idx, 1);
            savePage(page);
            el.closest("[data-kb-block]")?.remove();
          } else if (!stripHtmlText(el.innerHTML)) {
            blocks.splice(idx, 1);
            savePage(page);
            el.closest("[data-kb-block]")?.remove();
            focusBlockElement(prevBlock.id, true);
          }
        }
      } else if (e.key === "Tab") {
        e.preventDefault();
        const enclosingIdx = findEnclosingHeadingIdx(blocks, idx);
        if (e.shiftKey && (block.indent || 0) === 0 && enclosingIdx >= 0 && !HEADING_LEVEL[block.type]) {
          pushUndoSnapshot(page);
          const [, hEnd] = getBlockSubtreeRange(blocks, enclosingIdx);
          const [promoted] = blocks.splice(idx, 1);
          promoted.outOfHeading = true;
          blocks.splice(hEnd, 0, promoted);
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(promoted.id, false);
          return;
        }
        pushUndoSnapshot(page);
        block.indent = e.shiftKey ? Math.max(0, (block.indent || 0) - 1) : Math.min(4, (block.indent || 0) + 1);
        savePage(page);
        rerenderBlocksOnly(page);
        focusBlockElement(block.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        pushUndoSnapshot(page);
        const { end, cloned } = cloneBlockSubtree(blocks, idx);
        blocks.splice(end + 1, 0, ...cloned);
        savePage(page);
        rerenderBlocksOnly(page);
        focusBlockElement(cloned[0].id);
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const [start, end] = getBlockSubtreeRange(blocks, idx);
        const count = end - start + 1;
        if (e.key === "ArrowUp" && start > 0) {
          pushUndoSnapshot(page);
          const moved = blocks.splice(start, count);
          blocks.splice(start - 1, 0, ...moved);
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
        } else if (e.key === "ArrowDown" && end < blocks.length - 1) {
          pushUndoSnapshot(page);
          const moved = blocks.splice(start, count);
          const [, nextEnd] = getBlockSubtreeRange(blocks, start);
          blocks.splice(nextEnd + 1, 0, ...moved);
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
        }
      }
    });
  });

  // 卡片式布局组件交互（选中蓝框、8点缩放、信息卡内编辑、切换样式、编辑内容、删除、跳转、音频、列宽拖拽）
  const findCardLocation = (cardId, sourceEl = null) => {
    if (sourceEl && typeof sourceEl.closest === "function") {
      const rowEl = sourceEl.closest("[data-kb-card-row]");
      const colEl = sourceEl.closest("[data-kb-card-col]");
      if (rowEl && colEl) {
        const rowBlockId = rowEl.dataset.kbCardRow;
        const colIdx = Number(colEl.dataset.kbCardCol);
        const bIdx = blocks.findIndex((b) => b.id === rowBlockId && b.type === "cardRow");
        if (bIdx >= 0 && Number.isInteger(colIdx) && blocks[bIdx].columns?.[colIdx]) {
          const card = blocks[bIdx].columns[colIdx];
          if (!cardId || card.id === cardId) {
            return { block: blocks[bIdx], blockIdx: bIdx, colIdx, card };
          }
        }
      } else {
        const blockEl = sourceEl.closest("[data-kb-block]");
        if (blockEl) {
          const bIdx = blocks.findIndex((b) => b.id === blockEl.dataset.kbBlock);
          if (bIdx >= 0) {
            const b = blocks[bIdx];
            if (b.type === "callout" && (!cardId || b.id === cardId)) {
              Object.assign(b, createCardData("info", { id: b.id, icon: b.emoji || "💡", showIcon: true, showTitle: false, bodyHtml: b.html || "", summary: b.text || "" }), { type: "card" });
              return { block: b, blockIdx: bIdx, colIdx: -1, card: b };
            }
            if (b.type === "card" && (!cardId || b.id === cardId)) {
              return { block: b, blockIdx: bIdx, colIdx: -1, card: b };
            }
          }
        }
      }
    }
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];
      if (b.type === "callout" && b.id === cardId) {
        Object.assign(b, createCardData("info", { id: b.id, icon: b.emoji || "💡", showIcon: true, showTitle: false, bodyHtml: b.html || "", summary: b.text || "" }), { type: "card" });
        return { block: b, blockIdx: i, colIdx: -1, card: b };
      }
      if (b.type === "card" && b.id === cardId) return { block: b, blockIdx: i, colIdx: -1, card: b };
      if (b.type === "cardRow" && Array.isArray(b.columns)) {
        const cIdx = b.columns.findIndex((c) => c.id === cardId);
        if (cIdx >= 0) return { block: b, blockIdx: i, colIdx: cIdx, card: b.columns[cIdx] };
      }
    }
    return null;
  };
  const selectCardInDom = (cardId, targetCardEl = null) => {
    kbState.selectedCardId = cardId;
    document.querySelectorAll(".kb-card-unit.is-selected").forEach((el) => {
      if (targetCardEl ? el !== targetCardEl : el.dataset.kbCardId !== cardId) {
        el.classList.remove("is-selected");
      }
    });
    if (targetCardEl) {
      targetCardEl.classList.add("is-selected");
    } else if (cardId) {
      root.querySelectorAll(`.kb-card-unit[data-kb-card-id="${CSS.escape(cardId)}"]`).forEach((el) => el.classList.add("is-selected"));
    }
  };
  root.querySelectorAll(".kb-card-unit").forEach((cardEl) => {
    cardEl.addEventListener("pointerdown", (e) => {
      if (kbState.readMode) return;
      if (e.target.closest("[data-kb-card-resize]")) return;
      selectCardInDom(cardEl.dataset.kbCardId, cardEl);
    });
  });
  root.querySelectorAll("[data-kb-card-resize]").forEach((handle) => {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const cardId = handle.dataset.kbCardResize;
      const cardEl = handle.closest(".kb-card-unit");
      const loc = findCardLocation(cardId, cardEl || handle);
      if (!cardEl || !loc) return;
      selectCardInDom(cardId, cardEl);
      const dir = handle.dataset.dir || "se";
      const rect = cardEl.getBoundingClientRect();
      const parentW = Math.max(220, cardEl.parentElement?.clientWidth || rect.width);
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = rect.width;
      const startH = rect.height;
      const hasH = dir.includes("e") || dir.includes("w");
      const hasV = dir.includes("n") || dir.includes("s");
      let nextW = startW;
      let nextH = startH;
      const onMove = (ev) => {
        if (hasH) {
          const dx = (dir.includes("e") ? 1 : -1) * (ev.clientX - startX);
          nextW = Math.round(Math.min(parentW, Math.max(180, startW + dx)));
          cardEl.style.width = `${nextW}px`;
          cardEl.style.maxWidth = "100%";
        }
        if (hasV) {
          const dy = (dir.includes("s") ? 1 : -1) * (ev.clientY - startY);
          nextH = Math.round(Math.min(960, Math.max(64, startH + dy)));
          cardEl.style.minHeight = `${nextH}px`;
        }
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        pushUndoSnapshot(page);
        if (hasH) loc.card.cardWidth = nextW;
        if (hasV) loc.card.cardHeight = nextH;
        savePage(page, { immediate: true });
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });
  root.querySelectorAll("[data-kb-card-editable]").forEach((ed) => {
    const field = ed.dataset.field || "body";
    ed.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.isComposing) {
        const cardUnit = ed.closest(".kb-card-unit");
        if (field === "title") {
          e.preventDefault();
          const nextEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="account"]')
            || cardUnit?.querySelector('[data-kb-card-editable][data-field="body"]');
          nextEd?.focus();
        } else if (field === "account") {
          e.preventDefault();
          const pwdEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="password"]');
          const sumEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="summary"]');
          const totpEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="totpSecret"]');
          if (pwdEd) pwdEd.focus();
          else if (sumEd) sumEd.focus();
          else if (totpEd) totpEd.focus();
          else ed.blur();
        } else if (field === "password") {
          e.preventDefault();
          const sumEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="summary"]');
          const totpEd = cardUnit?.querySelector('[data-kb-card-editable][data-field="totpSecret"]');
          if (sumEd) sumEd.focus();
          else if (totpEd) totpEd.focus();
          else ed.blur();
        } else if (field === "totpSecret") {
          e.preventDefault();
          ed.blur();
        }
      }
    });
    ed.addEventListener("input", (e) => {
      e.stopPropagation();
      const loc = findCardLocation(ed.dataset.kbCardEditable, ed);
      if (!loc) return;
      const html = ed.innerHTML;
      const plain = stripHtmlText(html);
      if (field === "title") {
        loc.card.titleHtml = html;
        loc.card.title = plain;
      } else if (field === "account") {
        loc.card.account = (ed.textContent || "").replace(/\u200B/g, "").replace(/\r?\n/g, "");
      } else if (field === "password") {
        loc.card.password = (ed.textContent || "").replace(/\u200B/g, "").replace(/\r?\n/g, "");
      } else if (field === "totpSecret") {
        const cleanTotp = (ed.textContent || "").replace(/\u200B/g, "").replace(/\r?\n/g, "");
        loc.card.totpSecret = cleanTotp;
        loc.card.showTotp = true;
        const displayEl = ed.closest(".kb-card-unit")?.querySelector("[data-kb-totp-display]");
        updateTotpDisplayElement(displayEl, cleanTotp);
        ensureTotpTicker();
      } else if (field === "summary") {
        if (normalizeCardStyle(loc.card.cardStyle) === "account") {
          const rawText = (ed.innerText ?? ed.textContent ?? "").replace(/\u200B/g, "").replace(/\r\n?/g, "\n");
          const nextSummary = rawText.trim() ? rawText.replace(/\n$/, "") : "";
          loc.card.summary = nextSummary;
          loc.card.bodyHtml = esc(nextSummary).replace(/\n/g, "<br>");
        } else {
          loc.card.summary = plain;
          loc.card.bodyHtml = html;
        }
      } else {
        loc.card.bodyHtml = html;
        loc.card.summary = plain;
      }
      savePage(page);
    });
    ed.addEventListener("paste", (e) => {
      e.stopPropagation();
      if (field === "account" || field === "password" || field === "totpSecret") {
        e.preventDefault();
        const text = (e.clipboardData?.getData("text/plain") || "").replace(/\r?\n/g, "");
        if (text) document.execCommand("insertText", false, text);
      } else if (field === "summary" && ed.closest(".kb-card-account")) {
        e.preventDefault();
        const text = (e.clipboardData?.getData("text/plain") || "").replace(/\r\n?/g, "\n");
        if (text) document.execCommand("insertText", false, text);
      }
    });
  });
  root.querySelectorAll("[data-kb-info-tone]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbInfoTone, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.noteTone = btn.dataset.tone;
    kbState.selectedCardId = loc.card.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-info-toggle-icon]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbInfoToggleIcon, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.showIcon = loc.card.showIcon === false;
    kbState.selectedCardId = loc.card.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-info-toggle-title]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbInfoToggleTitle, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.showTitle = loc.card.showTitle === false;
    kbState.selectedCardId = loc.card.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-info-icon-pick]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbInfoIconPick, btn);
    if (!loc) return;
    OverlayStore.togglePopover(`kb-info-icon:${loc.card.id}`, () => {
      const pop = getKbPickerPopoverEl();
      const quickEmojis = [...new Set(["💡", "📌", "⚠️", "✅", "🔥", "💬", "📋", "🎯", "✨", "📝", "📚", "🔍", ...EMOJI_CATALOG.slice(0, 36).map((x) => x.e)])];
      pop.innerHTML = `<div class="kb-picker-head"><strong>选择信息卡图标</strong><button type="button" class="kb-picker-clear" data-kb-ie-close>关闭</button></div>
        <div class="kb-picker-body" style="display:grid;grid-template-columns:repeat(8,1fr);gap:4px">
          ${quickEmojis.map((em) => `<button type="button" class="kb-emoji-btn" data-kb-ie-pick="${esc(em)}" style="font-size:18px;padding:6px;border:0;border-radius:6px;background:transparent;cursor:pointer">${esc(em)}</button>`).join("")}
        </div>`;
      OverlayStore.openPopover({
        id: `kb-info-icon:${loc.card.id}`,
        type: "kb-picker-popover",
        el: pop,
        anchorEl: btn,
        placement: "bottom-start",
        offset: 6
      });
      pop.querySelector("[data-kb-ie-close]")?.addEventListener("click", () => { OverlayStore.closePopover("close"); });
      pop.querySelectorAll("[data-kb-ie-pick]").forEach((eb) => eb.addEventListener("click", () => {
        OverlayStore.closePopover("action");
        pushUndoSnapshot(page);
        loc.card.icon = eb.dataset.kbIePick;
        loc.card.showIcon = true;
        kbState.selectedCardId = loc.card.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      }));
    });
  }));
  root.querySelectorAll("[data-kb-info-media]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbInfoMedia, btn);
    if (!loc) return;
    const side = btn.dataset.side;
    if (side === "clear") {
      pushUndoSnapshot(page);
      loc.card.coverUrl = "";
      kbState.selectedCardId = loc.card.id;
      savePage(page, { immediate: true });
      rerenderBlocksOnly(page);
      return;
    }
    if (loc.card.coverUrl) {
      pushUndoSnapshot(page);
      loc.card.mediaSide = side === "left" ? "left" : "right";
      kbState.selectedCardId = loc.card.id;
      savePage(page, { immediate: true });
      rerenderBlocksOnly(page);
      return;
    }
    OverlayStore.togglePopover(`kb-info-media:${loc.card.id}:${side}`, () => {
      const canUpload = isLocalMediaUploadAllowed();
      const pop = getKbPickerPopoverEl();
      pop.innerHTML = `<form class="kb-card-editor-form" data-kb-im-form>
        <div class="kb-picker-head"><strong>添加${side === "left" ? "左侧" : "右侧"}圆角图片</strong><button type="button" class="kb-picker-clear" data-kb-im-close>关闭</button></div>
        <div class="kb-picker-body">
          <label class="kb-ce-field"><span>${canUpload ? "图片链接或本地上传" : "图片外链地址（内测阶段暂不支持本地上传）"}</span>
            <div style="display:flex;gap:6px">
              <input type="url" placeholder="https://..." data-kb-im-url />
              ${canUpload
                ? `<label class="button quiet kb-upload-btn">上传<input type="file" accept="image/*" hidden data-kb-im-file /></label>`
                : `<button type="button" class="button quiet kb-upload-btn is-disabled" data-kb-im-blocked title="${esc(KB_MEDIA_UPLOAD_RESTRICTED_MSG)}">仅外链</button>`}
            </div>
          </label>
          <div style="display:flex;justify-content:flex-end"><button type="submit" class="button primary">确认添加</button></div>
        </div>
      </form>`;
      OverlayStore.openPopover({
        id: `kb-info-media:${loc.card.id}:${side}`,
        type: "kb-picker-popover",
        el: pop,
        anchorEl: btn,
        placement: "bottom-start",
        offset: 6
      });
      pop.querySelector("[data-kb-im-close]")?.addEventListener("click", () => { OverlayStore.closePopover("close"); });
      pop.querySelector("[data-kb-im-blocked]")?.addEventListener("click", (fe) => {
        fe.preventDefault();
        fe.stopPropagation();
        kbCtx.showToast(KB_MEDIA_UPLOAD_RESTRICTED_MSG);
      });
      pop.querySelector("[data-kb-im-file]")?.addEventListener("change", async (fe) => {
        if (!isLocalMediaUploadAllowed()) {
          kbCtx.showToast(KB_MEDIA_UPLOAD_RESTRICTED_MSG);
          return;
        }
        const f = fe.target.files?.[0];
        if (!f) return;
        const dataUrl = await compressFileToCoverImage(f);
        OverlayStore.closePopover("action");
        pushUndoSnapshot(page);
        loc.card.coverUrl = dataUrl;
        loc.card.mediaSide = side === "left" ? "left" : "right";
        kbState.selectedCardId = loc.card.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      });
      pop.querySelector("[data-kb-im-form]")?.addEventListener("submit", (fe) => {
        fe.preventDefault();
        const url = pop.querySelector("[data-kb-im-url]")?.value?.trim() || "";
        if (!url) return;
        if (!canUpload && !/^https?:\/\//i.test(url)) {
          kbCtx.showToast("内测阶段仅支持输入 http/https 外链图片地址");
          return;
        }
        OverlayStore.closePopover("action");
        pushUndoSnapshot(page);
        loc.card.coverUrl = url;
        loc.card.mediaSide = side === "left" ? "left" : "right";
        kbState.selectedCardId = loc.card.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      });
    });
  }));
  root.querySelectorAll("[data-kb-card-style-btn]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbCardStyleBtn, btn);
    if (!loc) return;
    OverlayStore.togglePopover(`kb-card-style:${loc.card.id}`, () => {
      const menu = getKbNodeMenuEl();
      const curStyle = normalizeCardStyle(loc.card.cardStyle);
      menu.style.maxHeight = "";
      menu.style.overflowY = "";
      menu.innerHTML = `<div class="kb-menu-label">无损切换卡片样式</div>`
        + CARD_STYLES.map((s) => `<button type="button" class="kb-menu-item${curStyle === s.key ? " active" : ""}" data-kb-cs-pick="${s.key}"><span>${s.icon} ${s.label}</span>${curStyle === s.key ? "<small>✓</small>" : ""}</button>`).join("");
      OverlayStore.openPopover({
        id: `kb-card-style:${loc.card.id}`,
        type: "kb-node-menu",
        el: menu,
        anchorEl: btn,
        placement: "bottom-start",
        offset: 4
      });
      menu.querySelectorAll("[data-kb-cs-pick]").forEach((item) => item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("action");
        pushUndoSnapshot(page);
        const nextStyle = item.dataset.kbCsPick;
        if (nextStyle === "info") {
          if (!loc.card.titleHtml && loc.card.title) loc.card.titleHtml = esc(loc.card.title);
          if (!loc.card.bodyHtml && loc.card.summary) loc.card.bodyHtml = esc(loc.card.summary);
        } else {
          if (loc.card.titleHtml) loc.card.title = stripHtmlText(loc.card.titleHtml);
          if (loc.card.bodyHtml) loc.card.summary = stripHtmlText(loc.card.bodyHtml);
        }
        loc.card.cardStyle = nextStyle;
        kbState.selectedCardId = loc.card.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      }));
    });
  }));
  root.querySelectorAll("[data-kb-card-edit-btn]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbCardEditBtn, btn);
    if (!loc) return;
    openCardEditorPopover(loc.card, {
      allEntries: kbCtx.getEntries(),
      anchorEl: btn,
      allowMediaUpload: isLocalMediaUploadAllowed(),
      showToast: kbCtx.showToast,
      onSave: (updated) => {
        pushUndoSnapshot(page);
        Object.assign(loc.card, updated);
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      }
    });
  }));
  root.querySelectorAll("[data-kb-card-del-btn]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbCardDelBtn, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    if (loc.colIdx >= 0) {
      loc.block.columns.splice(loc.colIdx, 1);
      if (loc.block.columns.length <= 1) {
        const sole = loc.block.columns[0];
        if (sole) blocks.splice(loc.blockIdx, 1, { ...sole, type: "card" });
        else blocks.splice(loc.blockIdx, 1);
      } else {
        loc.block.ratios = loc.block.columns.map(() => 1 / loc.block.columns.length);
      }
    } else if (blocks.length === 1) {
      blocks[0] = createBlock("paragraph");
    } else {
      blocks.splice(loc.blockIdx, 1);
    }
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-card-to-inline]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    convertKbCardToInlineLink(page, btn.dataset.kbCardToInline, (cid) => findCardLocation(cid, btn));
  }));
  root.querySelectorAll("[data-kb-web-url]").forEach((cardEl) => cardEl.addEventListener("click", (e) => {
    if (e.target.closest(".kb-card-toolbar, .kb-info-quickbar, .kb-card-resize-handles")) return;
    const url = normalizeHttpUrl(cardEl.dataset.kbWebUrl || "");
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }));
  root.querySelectorAll("[data-kb-card-open]").forEach((cardEl) => cardEl.addEventListener("click", (e) => {
    if (e.target.closest(".kb-card-toolbar")) return;
    const id = cardEl.dataset.kbCardOpen;
    const entry = kbCtx.getEntries().find((item) => item.id === id && !item.data?.trashedAt);
    if (!entry) return;
    if (entry.kind === "knowledge") openKnowledgePage(entry.id, { paneId: workspace?.dataset?.kbPane || kbState.activePaneId });
    else kbCtx.setView("notes");
  }));
  root.querySelectorAll("[data-kb-nav-jump]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (btn.dataset.pageId) openKnowledgePage(btn.dataset.pageId, { paneId: workspace?.dataset?.kbPane || kbState.activePaneId });
    else if (btn.dataset.url) {
      const url = /^https?:\/\//i.test(btn.dataset.url) ? btn.dataset.url : `https://${btn.dataset.url}`;
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      kbCtx.showToast("请先点击右上角「编辑内容」设置跳转链接");
    }
  }));
  const copySingleLine = async (value) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  };
  root.querySelectorAll("[data-kb-account-copy]").forEach((btn) => btn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const key = btn.dataset.kbAccountCopy;
    const label = btn.dataset.kbAccountLabel || "内容";
    const loc = findCardLocation(btn.dataset.kbCardId, btn);
    let val = "";
    if (key === "account") {
      val = loc?.card?.account || "";
    } else if (key === "password") {
      val = loc?.card?.password || "";
    } else if (key === "summary") {
      val = loc?.card?.summary || "";
    } else if (key === "totpSecret") {
      val = loc?.card?.totpSecret || "";
    } else if (key === "totpCode") {
      const secret = loc?.card?.totpSecret || "";
      const res = await generateTotp(secret);
      const displayEl = btn.closest(".kb-card-unit")?.querySelector("[data-kb-totp-display]");
      if (displayEl) displayEl.innerHTML = renderTotpDisplayHtml(res);
      if (res.status === "empty") {
        kbCtx.showToast("请先在上方 2FA 行填写密钥");
        return;
      }
      if (res.status !== "ok") {
        kbCtx.showToast("当前 2FA 密钥格式无效，无法生成验证码");
        return;
      }
      val = res.code;
    }
    if (!val) {
      kbCtx.showToast(`该行${label}为空，请先点击左侧填写`);
      return;
    }
    const ok = await copySingleLine(val);
    if (!ok) {
      kbCtx.showToast("复制失败，请检查剪贴板权限");
      return;
    }
    btn.classList.add("is-copied");
    btn.textContent = "✓ 已复制";
    window.clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(() => {
      btn.classList.remove("is-copied");
      btn.textContent = "点击复制";
    }, 1400);
    kbCtx.showToast(/^[A-Za-z0-9]/.test(label) ? `已复制 ${label}` : `已复制${label}`);
  }));
  root.querySelectorAll("[data-kb-account-add-totp]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbAccountAddTotp, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.showTotp = true;
    kbState.selectedCardId = loc.card.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
    const nextRoot = workspace?.querySelector?.(".kb-blocks") || root || document;
    const totpEl = nextRoot.querySelector(`[data-kb-card-id="${CSS.escape(loc.card.id)}"] [data-kb-card-editable][data-field="totpSecret"]`);
    totpEl?.focus();
  }));
  root.querySelectorAll("[data-kb-account-del-totp]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbAccountDelTotp, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.showTotp = false;
    loc.card.totpSecret = "";
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
    kbCtx.showToast("已删除 2FA 行");
  }));
  ensureTotpTicker();
  root.querySelectorAll("[data-kb-account-del-summary]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbAccountDelSummary, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.hideSummary = true;
    loc.card.summary = "";
    loc.card.bodyHtml = "";
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
    kbCtx.showToast("已删除简介行");
  }));
  root.querySelectorAll("[data-kb-account-restore-summary]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findCardLocation(btn.dataset.kbAccountRestoreSummary, btn);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.card.hideSummary = false;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  const fmtTime = (sec) => {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };
  root.querySelectorAll("[data-kb-audio-el]").forEach((audio) => {
    const id = audio.dataset.kbAudioEl;
    const seek = root.querySelector(`[data-kb-audio-seek="${CSS.escape(id)}"]`);
    const timeEl = root.querySelector(`[data-kb-audio-time="${CSS.escape(id)}"]`);
    const toggleBtn = root.querySelector(`[data-kb-audio-toggle="${CSS.escape(id)}"]`);
    const syncTime = () => {
      if (timeEl) timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration || 0)}`;
      if (seek && audio.duration) seek.value = String(Math.round((audio.currentTime / audio.duration) * 100));
    };
    audio.addEventListener("loadedmetadata", syncTime);
    audio.addEventListener("timeupdate", syncTime);
    audio.addEventListener("ended", () => { if (toggleBtn) toggleBtn.textContent = "▶"; });
  });
  root.querySelectorAll("[data-kb-audio-toggle]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const audio = root.querySelector(`[data-kb-audio-el="${CSS.escape(btn.dataset.kbAudioToggle)}"]`);
    if (!audio) { kbCtx.showToast("请先在「编辑内容」中添加音频链接或上传音频"); return; }
    if (audio.paused) { void audio.play(); btn.textContent = "❚❚"; }
    else { audio.pause(); btn.textContent = "▶"; }
  }));
  root.querySelectorAll("[data-kb-audio-seek]").forEach((seek) => seek.addEventListener("input", () => {
    const audio = root.querySelector(`[data-kb-audio-el="${CSS.escape(seek.dataset.kbAudioSeek)}"]`);
    if (audio && audio.duration) audio.currentTime = (Number(seek.value) / 100) * audio.duration;
  }));
  root.querySelectorAll("[data-kb-card-resizer]").forEach((res) => res.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const rowBlock = blocks.find((b) => b.id === res.dataset.kbCardResizer);
    const rowEl = res.closest(".kb-card-row");
    if (!rowBlock || !rowEl || !Array.isArray(rowBlock.columns)) return;
    const colIdx = Number(res.dataset.colIdx);
    const ratios = Array.isArray(rowBlock.ratios) && rowBlock.ratios.length === rowBlock.columns.length
      ? [...rowBlock.ratios]
      : rowBlock.columns.map(() => 1 / rowBlock.columns.length);
    const startX = e.clientX;
    const pairSum = ratios[colIdx] + ratios[colIdx + 1];
    const totalW = Math.max(200, rowEl.clientWidth);
    const startLeft = ratios[colIdx];
    const onMove = (ev) => {
      const delta = (ev.clientX - startX) / totalW;
      const nextLeft = Math.min(pairSum - 0.18, Math.max(0.18, startLeft + delta));
      ratios[colIdx] = nextLeft;
      ratios[colIdx + 1] = pairSum - nextLeft;
      const parts = [];
      ratios.forEach((r, idx) => {
        parts.push(`minmax(0,${(r * 100).toFixed(2)}fr)`);
        if (idx < ratios.length - 1) parts.push("8px");
      });
      rowEl.style.gridTemplateColumns = parts.join(" ");
    };
    const onUp = () => {
      rowBlock.ratios = ratios;
      savePage(page, { immediate: true });
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }));

  // Special block inputs (todo, code, toggle, callout, table, image)
  root.querySelectorAll("[data-kb-todo-toggle]").forEach((btn) => btn.addEventListener("click", () => {
    const block = blocks.find((b) => b.id === btn.dataset.kbTodoToggle);
    if (!block) return;
    block.checked = !block.checked;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-toggle-block]").forEach((btn) => btn.addEventListener("click", () => {
    const block = blocks.find((b) => b.id === btn.dataset.kbToggleBlock);
    if (!block) return;
    block.open = block.open === false;
    savePage(page);
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-heading-toggle]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const block = blocks.find((b) => b.id === btn.dataset.kbHeadingToggle);
    if (!block) return;
    block.collapsed = !block.collapsed;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-toggle-detail]").forEach((ta) => ta.addEventListener("input", () => {
    const block = blocks.find((b) => b.id === ta.dataset.kbToggleDetail);
    if (!block) return;
    pushUndoSnapshot(page, { mergeTyping: true });
    block.detail = ta.value;
    savePage(page);
  }));
  root.querySelectorAll("[data-kb-callout-emoji]").forEach((btn) => btn.addEventListener("click", () => {
    const block = blocks.find((b) => b.id === btn.dataset.kbCalloutEmoji);
    if (!block) return;
    const icons = ["💡", "⚠️", "📌", "✅", "🔥", "💬"];
    block.emoji = icons[(icons.indexOf(block.emoji || "💡") + 1) % icons.length];
    savePage(page);
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-code-lang]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const block = blocks.find((b) => b.id === sel.dataset.kbCodeLang);
      if (!block) return;
      block.lang = sel.value;
      savePage(page);
    });
    kbCtx.enhanceNativeSelect?.(sel, { title: "选择代码语言", compact: true });
  });
  root.querySelectorAll("[data-kb-code-input]").forEach((ta) => ta.addEventListener("input", () => {
    const block = blocks.find((b) => b.id === ta.dataset.kbCodeInput);
    if (!block) return;
    block.text = ta.value;
    ta.rows = Math.max(2, ta.value.split("\n").length);
    savePage(page);
  }));
  root.querySelectorAll("[data-kb-code-copy]").forEach((btn) => btn.addEventListener("click", async () => {
    const block = blocks.find((b) => b.id === btn.dataset.kbCodeCopy);
    if (!block) return;
    await navigator.clipboard?.writeText(block.text || "");
    kbCtx.showToast("代码已复制");
  }));
  root.querySelectorAll("[data-kb-cell]").forEach((cell) => cell.addEventListener("input", () => {
    const block = blocks.find((b) => b.id === cell.dataset.kbCell);
    if (!block) return;
    const r = Number(cell.dataset.row);
    const c = Number(cell.dataset.col);
    if (block.rows?.[r]) block.rows[r][c] = cell.textContent || "";
    savePage(page);
  }));
  root.querySelectorAll("[data-kb-table-op]").forEach((btn) => btn.addEventListener("click", () => {
    const block = blocks.find((b) => b.id === btn.dataset.blockId);
    if (!block) return;
    const rows = block.rows || [["列 1", "列 2"], ["", ""]];
    const op = btn.dataset.kbTableOp;
    if (op === "add-row") rows.push(rows[0].map(() => ""));
    else if (op === "add-col") rows.forEach((r, idx) => r.push(idx === 0 ? `列 ${r.length + 1}` : ""));
    else if (op === "del-row" && rows.length > 1) rows.pop();
    else if (op === "del-col" && rows[0].length > 1) rows.forEach((r) => r.pop());
    block.rows = rows;
    savePage(page);
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-image-apply]").forEach((btn) => btn.addEventListener("click", () => {
    const id = btn.dataset.kbImageApply;
    const block = blocks.find((b) => b.id === id);
    const input = workspace.querySelector(`[data-kb-image-url="${CSS.escape(id)}"]`);
    const url = (input?.value || "").trim();
    if (!block || !/^https?:\/\//i.test(url)) { kbCtx.showToast("请输入有效的 http/https 图片链接"); return; }
    block.url = url;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));
  root.querySelectorAll("[data-kb-image-caption]").forEach((input) => input.addEventListener("input", () => {
    const block = blocks.find((b) => b.id === input.dataset.kbImageCaption);
    if (!block) return;
    block.text = input.value;
    savePage(page);
  }));

  // Block gutter & drag-reorder
  root.querySelectorAll("[data-kb-insert-below]").forEach((btn) => btn.addEventListener("click", () => {
    const idx = blocks.findIndex((b) => b.id === btn.dataset.kbInsertBelow);
    const next = createBlock("paragraph");
    blocks.splice(idx + 1, 0, next);
    savePage(page);
    rerenderBlocksOnly(page);
    focusBlockElement(next.id, false);
  }));
  root.querySelectorAll("[data-kb-block-menu]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    openBlockActionMenu(btn.dataset.kbBlockMenu, btn);
  }));

  const rowsToBind = singleRow ? [singleRow] : [...root.querySelectorAll("[data-kb-block]")];
  rowsToBind.forEach((row) => {
    const handle = row.querySelector(".kb-drag-handle");
    handle?.addEventListener("dragstart", (e) => {
      const draggedId = row.dataset.kbBlock;
      const fromIdx = blocks.findIndex((b) => b.id === draggedId);
      const [fromStart, fromEnd] = getBlockSubtreeRange(blocks, fromIdx);
      workspace.dataset.kbDraggedBlock = draggedId;
      workspace.dataset.kbDraggedStart = String(fromStart);
      workspace.dataset.kbDraggedEnd = String(fromEnd);
      e.dataTransfer.setData("text/plain", draggedId);
      const count = fromEnd - fromStart + 1;
      if (count > 1) {
        const subIds = new Set(blocks.slice(fromStart + 1, fromEnd + 1).map((b) => b.id));
        root.querySelectorAll("[data-kb-block]").forEach((el) => {
          if (subIds.has(el.dataset.kbBlock)) el.classList.add("kb-drag-temp-hidden");
        });
        const label = stripHtmlText(blocks[fromStart]?.html || blocks[fromStart]?.text || "") || "折叠块";
        const ghost = document.createElement("div");
        ghost.className = "kb-drag-ghost";
        ghost.innerHTML = `<span class="kb-drag-ghost-title">${esc(label)}</span><span class="kb-drag-badge">${count}</span>`;
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 20, 16);
        requestAnimationFrame(() => ghost.remove());
      }
    });
    handle?.addEventListener("dragend", () => {
      root.querySelectorAll(".kb-drag-temp-hidden").forEach((el) => el.classList.remove("kb-drag-temp-hidden"));
      root.querySelectorAll(".kb-block-drop-target, .kb-block-drop-inside, .kb-block-drop-col-left, .kb-block-drop-col-right").forEach((el) => el.classList.remove("kb-block-drop-target", "kb-block-drop-inside", "kb-block-drop-col-left", "kb-block-drop-col-right"));
      workspace.dataset.kbDraggedBlock = "";
      workspace.dataset.kbDraggedStart = "";
      workspace.dataset.kbDraggedEnd = "";
    });
    row.addEventListener("dragover", (e) => {
      const draggedTool = workspace.dataset.kbDraggedAtomTool || "";
      const draggedAtomId = workspace.dataset.kbDraggedAtomId || "";
      if (draggedTool || draggedAtomId) {
        e.preventDefault();
        row.classList.add("kb-block-drop-target");
        return;
      }
      const draggedId = workspace.dataset.kbDraggedBlock || "";
      if (!draggedId) return;
      const fromStart = Number(workspace.dataset.kbDraggedStart ?? -1);
      const fromEnd = Number(workspace.dataset.kbDraggedEnd ?? -1);
      const targetIdx = blocks.findIndex((b) => b.id === row.dataset.kbBlock);
      if (targetIdx < 0 || (fromStart >= 0 && targetIdx >= fromStart && targetIdx <= fromEnd)) return;
      e.preventDefault();
      const draggedBlock = blocks[fromStart];
      const targetBlock = blocks[targetIdx];
      const rect = row.getBoundingClientRect();
      const canMergeCard = draggedBlock?.type === "card"
        && (targetBlock.type === "card" || (targetBlock.type === "cardRow" && (targetBlock.columns?.length || 0) < 3));
      const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (canMergeCard && (rx < 0.22 || rx > 0.78)) {
        row.classList.remove("kb-block-drop-target", "kb-block-drop-inside");
        row.classList.toggle("kb-block-drop-col-left", rx < 0.22);
        row.classList.toggle("kb-block-drop-col-right", rx > 0.78);
        return;
      }
      row.classList.remove("kb-block-drop-col-left", "kb-block-drop-col-right");
      const targetInHeading = findEnclosingHeadingIdx(blocks, targetIdx) >= 0;
      const isExpandedParent = (HEADING_LEVEL[targetBlock.type] && !targetBlock.collapsed)
        || (targetBlock.type === "toggle" && targetBlock.open !== false);
      const shiftedRight = (e.clientX - rect.left) > 24;
      const nestInside = Boolean((isExpandedParent && (e.clientY - rect.top > rect.height * 0.45) && shiftedRight) || (targetInHeading && shiftedRight));
      row.classList.toggle("kb-block-drop-inside", nestInside);
      row.classList.toggle("kb-block-drop-target", !nestInside);
    });
    row.addEventListener("dragleave", () => row.classList.remove("kb-block-drop-target", "kb-block-drop-inside", "kb-block-drop-col-left", "kb-block-drop-col-right"));
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      const draggedTool = workspace.dataset.kbDraggedAtomTool || "";
      if (draggedTool) {
        row.classList.remove("kb-block-drop-target", "kb-block-drop-inside", "kb-block-drop-col-left", "kb-block-drop-col-right");
        workspace.dataset.kbDraggedAtomTool = "";
        const targetIdx = blocks.findIndex((b) => b.id === row.dataset.kbBlock);
        const targetBlock = blocks[targetIdx];
        if (targetBlock?.type === "atomContainer" && (draggedTool === "atomCard" || draggedTool === "atomContainer" || draggedTool === "atomFlow")) {
          insertAtomComponent(page, blocks, draggedTool, workspace, { targetContainerId: targetBlock.id });
        } else {
          insertAtomComponent(page, blocks, draggedTool, workspace, { insertIndex: Math.max(0, targetIdx) });
        }
        return;
      }
      const dropLeft = row.classList.contains("kb-block-drop-col-left");
      const dropRight = row.classList.contains("kb-block-drop-col-right");
      const nestInside = row.classList.contains("kb-block-drop-inside");
      row.classList.remove("kb-block-drop-target", "kb-block-drop-inside", "kb-block-drop-col-left", "kb-block-drop-col-right");
      root.querySelectorAll(".kb-drag-temp-hidden").forEach((el) => el.classList.remove("kb-drag-temp-hidden"));
      const draggedId = workspace.dataset.kbDraggedBlock || "";
      const targetId = row.dataset.kbBlock;
      const from = blocks.findIndex((b) => b.id === draggedId);
      const [fromStart, fromEnd] = getBlockSubtreeRange(blocks, from);
      const to = blocks.findIndex((b) => b.id === targetId);
      workspace.dataset.kbDraggedBlock = "";
      workspace.dataset.kbDraggedStart = "";
      workspace.dataset.kbDraggedEnd = "";
      if (from < 0 || to < 0 || (to >= fromStart && to <= fromEnd)) return;
      pushUndoSnapshot(page);
      const count = fromEnd - fromStart + 1;
      const moved = blocks.splice(fromStart, count);
      const adjustedTo = to > fromEnd ? to - count : to;
      const targetBlock = blocks[adjustedTo];
      if ((dropLeft || dropRight) && moved.length === 1 && moved[0].type === "card" && targetBlock && (targetBlock.type === "card" || targetBlock.type === "cardRow")) {
        const cols = targetBlock.type === "cardRow" ? [...(targetBlock.columns || [])] : [targetBlock];
        if (dropLeft) cols.unshift(moved[0]);
        else cols.push(moved[0]);
        const ratios = cols.map(() => 1 / cols.length);
        blocks.splice(adjustedTo, 1, { id: targetBlock.type === "cardRow" ? targetBlock.id : crypto.randomUUID(), type: "cardRow", columns: cols, ratios });
        dedupeKnowledgeBlocksIds(blocks);
        savePage(page);
        rerenderBlocksOnly(page);
        return;
      }
      const targetIsParent = targetBlock && ((HEADING_LEVEL[targetBlock.type] && !targetBlock.collapsed) || (targetBlock.type === "toggle" && targetBlock.open !== false));
      const targetInHeading = adjustedTo >= 0 && findEnclosingHeadingIdx(blocks, adjustedTo) >= 0;
      if (nestInside && targetBlock) {
        delete moved[0].outOfHeading;
        if (targetBlock.type === "toggle") {
          const baseShift = Math.min(4, (targetBlock.indent || 0) + 1) - (moved[0].indent || 0);
          if (baseShift !== 0) moved.forEach((b) => { b.indent = Math.max(0, Math.min(4, (b.indent || 0) + baseShift)); });
        }
        blocks.splice(targetIsParent ? adjustedTo + 1 : adjustedTo, 0, ...moved);
      } else {
        if (!HEADING_LEVEL[moved[0].type]) {
          if (targetInHeading || (targetBlock && HEADING_LEVEL[targetBlock.type])) {
            moved[0].outOfHeading = true;
          } else if (targetBlock?.outOfHeading) {
            moved[0].outOfHeading = true;
          } else {
            delete moved[0].outOfHeading;
          }
        }
        blocks.splice(adjustedTo, 0, ...moved);
      }
      savePage(page);
      rerenderBlocksOnly(page);
    });
  });

  bindAtomBlocksScope(root, page, blocks, workspace);
}

function findAtomNode(blocks, targetId, parentContainer = null, depth = 0) {
  if (!Array.isArray(blocks) || !targetId) return null;
  for (let i = 0; i < blocks.length; i += 1) {
    const node = blocks[i];
    if (!node) continue;
    if (node.id === targetId) {
      return { node, parentContainer, list: blocks, index: i, depth };
    }
    if (node.type === "atomContainer" && Array.isArray(node.children)) {
      const hit = findAtomNode(node.children, targetId, node, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

function insertAtomComponent(page, blocks, type, paneEl = null, { targetContainerId = "", insertIndex = -1 } = {}) {
  if (!page || !Array.isArray(blocks) || !type) return;
  const theme = normalizeAtomTheme(kbState.atomDefaultTheme || "theme-green");

  if (targetContainerId) {
    const loc = findAtomNode(blocks, targetContainerId);
    if (loc?.node?.type === "atomContainer") {
      if (type === "atomFlow") {
        pushUndoSnapshot(page);
        loc.node.flowEnabled = !loc.node.flowEnabled;
        kbState.selectedAtomId = loc.node.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
        return;
      }
      if (type === "atomContainer") {
        if (loc.depth >= 1) {
          kbCtx.showToast("容器最多允许嵌套 2 层");
          return;
        }
        pushUndoSnapshot(page);
        const childContainer = createBlock("atomContainer", { theme, children: [createBlock("atomCard", { theme })] });
        if (!Array.isArray(loc.node.children)) loc.node.children = [];
        loc.node.children.push(childContainer);
        kbState.selectedAtomId = childContainer.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
        return;
      }
      if (type === "atomCard") {
        pushUndoSnapshot(page);
        const childCard = createBlock("atomCard", { theme });
        if (!Array.isArray(loc.node.children)) loc.node.children = [];
        loc.node.children.push(childCard);
        kbState.selectedAtomId = childCard.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
        return;
      }
    }
  }

  // Click-to-insert context awareness when a container is selected
  if (!targetContainerId && insertIndex < 0 && kbState.selectedAtomId) {
    const selLoc = findAtomNode(blocks, kbState.selectedAtomId);
    const activeContainer = selLoc?.node?.type === "atomContainer"
      ? selLoc
      : (selLoc?.parentContainer ? findAtomNode(blocks, selLoc.parentContainer.id) : null);
    if (activeContainer?.node?.type === "atomContainer") {
      if (type === "atomCard") {
        insertAtomComponent(page, blocks, "atomCard", paneEl, { targetContainerId: activeContainer.node.id });
        return;
      }
      if (type === "atomFlow") {
        insertAtomComponent(page, blocks, "atomFlow", paneEl, { targetContainerId: activeContainer.node.id });
        return;
      }
    }
  }

  pushUndoSnapshot(page);
  const newBlock = createBlock(type, { theme });
  if (type === "table") newBlock.rows = [["维度", "方案 A", "方案 B"], ["要点", "", ""]];
  let at = insertIndex;
  if (at < 0) {
    const activeBlockEl = document.activeElement?.closest?.("[data-kb-block]");
    if (activeBlockEl) {
      const idx = blocks.findIndex((b) => b.id === activeBlockEl.dataset.kbBlock);
      if (idx >= 0) at = idx + 1;
    }
  }
  if (at < 0 && kbState.selectedAtomId) {
    const selLoc = findAtomNode(blocks, kbState.selectedAtomId);
    if (selLoc) {
      const rootBlockId = selLoc.parentContainer ? selLoc.parentContainer.id : selLoc.node.id;
      const idx = blocks.findIndex((b) => b.id === rootBlockId);
      if (idx >= 0) at = idx + 1;
    }
  }
  if (at < 0 || at > blocks.length) at = blocks.length;
  blocks.splice(at, 0, newBlock);
  if (isAtomBlockType(type)) kbState.selectedAtomId = newBlock.id;
  savePage(page, { immediate: true });
  rerenderBlocksOnly(page);
  if (isAtomBlockType(type)) {
    const scope = paneEl || getActivePaneEl() || document;
    const titleEl = scope.querySelector(`[data-kb-atom-target="${CSS.escape(newBlock.id)}"][data-kb-atom-field="title"]`);
    titleEl?.focus?.({ preventScroll: true });
  }
}

function bindAtomBlocksScope(root, page, blocks, workspace) {
  const selectAtomInDom = (atomId) => {
    kbState.selectedAtomId = atomId;
    document.querySelectorAll("[data-kb-atom-id].is-selected").forEach((el) => {
      if (el.dataset.kbAtomId !== atomId) el.classList.remove("is-selected");
    });
    root.querySelectorAll(`[data-kb-atom-id="${CSS.escape(atomId)}"]`).forEach((el) => el.classList.add("is-selected"));
  };

  root.querySelectorAll("[data-kb-atom-id]").forEach((el) => {
    el.addEventListener("pointerdown", (e) => {
      if (kbState.readMode) return;
      e.stopPropagation();
      selectAtomInDom(el.dataset.kbAtomId);
    });
  });

  root.querySelectorAll("[data-kb-atom-theme-pick]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const loc = findAtomNode(blocks, btn.dataset.kbAtomThemePick);
      if (!loc) return;
      pushUndoSnapshot(page);
      const oldTheme = normalizeAtomTheme(loc.node.theme || "theme-green");
      const nextTheme = normalizeAtomTheme(btn.dataset.theme);
      loc.node.theme = nextTheme;
      if (loc.node.type === "atomContainer" && Array.isArray(loc.node.children)) {
        loc.node.children.forEach((child) => {
          if (child && (!child.theme || normalizeAtomTheme(child.theme) === oldTheme)) {
            child.theme = nextTheme;
          }
        });
      }
      kbState.selectedAtomId = loc.node.id;
      savePage(page, { immediate: true });
      rerenderBlocksOnly(page);
    });
  });

  root.querySelectorAll("[data-kb-atom-field]").forEach((ed) => {
    const targetId = ed.dataset.kbAtomTarget;
    const field = ed.dataset.kbAtomField;
    const isMultiline = field === "body";
    ed.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !isMultiline && !e.isComposing) {
        e.preventDefault();
        if (field === "title") {
          const cardEl = ed.closest(".kb-atom-card, .kb-pyramid-trap-wrap");
          const bodyEd = cardEl?.querySelector('[data-kb-atom-field="body"]');
          if (bodyEd && !bodyEd.classList.contains("is-collapsed")) {
            bodyEd.focus();
            return;
          }
        }
        ed.blur();
      }
    });
    ed.addEventListener("input", (e) => {
      e.stopPropagation();
      const loc = findAtomNode(blocks, targetId);
      if (!loc) return;
      const val = (ed.textContent || "").replace(/\u200B/g, "");
      loc.node[field] = val;
      if (ed.classList.contains("kb-atom-badge") || ed.classList.contains("kb-atom-container-tag") || ed.classList.contains("kb-atom-container-foot") || ed.classList.contains("kb-atom-flow-label")) {
        ed.classList.toggle("is-empty", !val.trim());
      }
      if (ed.closest(".kb-pyramid-note")) {
        ed.closest(".kb-pyramid-note").classList.toggle("is-empty", !val.trim());
      }
      savePage(page);
    });
    ed.addEventListener("blur", () => {
      const loc = findAtomNode(blocks, targetId);
      if (!loc) return;
      if (loc.node.type === "atomCard" && (field === "title" || field === "body")) {
        const titleTrim = String(loc.node.title || "").trim();
        const bodyTrim = String(loc.node.body || "").trim();
        const cardEl = ed.closest(".kb-atom-card, .kb-pyramid-trap-wrap");
        const titleEl = cardEl?.querySelector('[data-kb-atom-field="title"]');
        const bodyEl = cardEl?.querySelector('[data-kb-atom-field="body"]');
        const bothEmpty = !titleTrim && !bodyTrim;
        if (titleEl) titleEl.classList.toggle("is-collapsed", !titleTrim);
        if (bodyEl) bodyEl.classList.toggle("is-collapsed", !bodyTrim && !bothEmpty);
        if (cardEl?.classList?.contains("kb-atom-card")) {
          cardEl.classList.toggle("is-both-empty", bothEmpty);
        }
      }
    });
  });

  root.querySelectorAll("[data-kb-atom-c-mode]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCMode);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.layoutMode = btn.dataset.mode === "pyramid" ? "pyramid" : "grid";
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-c-grid]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCGrid);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.gridLayout = btn.dataset.grid;
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-c-flow]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCFlow);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.flowEnabled = !loc.node.flowEnabled;
    if (!loc.node.flowEnabled) loc.node.feedbackLoop = false;
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-c-loop]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCLoop);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.feedbackLoop = !loc.node.feedbackLoop;
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-c-add]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    insertAtomComponent(page, blocks, btn.dataset.addType || "atomCard", workspace, { targetContainerId: btn.dataset.kbAtomCAdd });
  }));

  root.querySelectorAll("[data-kb-atom-card-align]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCardAlign);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.align = btn.dataset.align === "center" ? "center" : "left";
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-card-semantic]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomCardSemantic);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.semantic = btn.dataset.semantic;
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-card-reveal]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const cardEl = btn.closest(".kb-atom-card, .kb-pyramid-trap-wrap");
    const slot = btn.dataset.slot === "title" ? "title" : "body";
    const ed = cardEl?.querySelector(`[data-kb-atom-field="${slot}"]`);
    if (ed) {
      ed.classList.remove("is-collapsed");
      ed.focus();
    }
  }));

  root.querySelectorAll("[data-kb-atom-flow-toggle]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (kbState.readMode) return;
    const loc = findAtomNode(blocks, btn.dataset.kbAtomFlowToggle);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.direction = loc.node.direction === "none" ? "down" : "none";
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-flow-dir]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomFlowDir);
    if (!loc) return;
    pushUndoSnapshot(page);
    loc.node.direction = btn.dataset.dir === "none" ? "none" : "down";
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-bar-add]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomBarAdd);
    if (!loc) return;
    pushUndoSnapshot(page);
    if (!Array.isArray(loc.node.segments)) loc.node.segments = [];
    loc.node.segments.push({ id: crypto.randomUUID(), label: `分段 ${loc.node.segments.length + 1}`, value: 20, color: "" });
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-bar-seg-del]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomBarSegDel);
    if (!loc || !Array.isArray(loc.node.segments) || loc.node.segments.length <= 1) return;
    pushUndoSnapshot(page);
    loc.node.segments = loc.node.segments.filter((s) => s.id !== btn.dataset.segId);
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  root.querySelectorAll("[data-kb-atom-bar-seg-color]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomBarSegColor);
    const seg = loc?.node?.segments?.find((s) => s.id === btn.dataset.segId);
    const color = btn.dataset.color || "";
    if (!seg || !isAllowedLowSatColor(color)) return;
    pushUndoSnapshot(page);
    seg.color = color;
    kbState.selectedAtomId = loc.node.id;
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  const refreshBarPreview = (barEl, block) => {
    if (!barEl || !block) return;
    const segs = block.segments || [];
    const total = Math.max(0.0001, segs.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0));
    const unit = String(block.unit ?? "%");
    const totalEl = barEl.querySelector(".kb-atom-bar-total");
    if (totalEl) totalEl.textContent = `${segs.reduce((a, b) => a + Math.max(0, Number(b.value) || 0), 0)}${unit}`;
    const segEls = barEl.querySelectorAll(".kb-atom-bar-seg");
    const legEls = barEl.querySelectorAll(".kb-atom-bar-legend");
    segs.forEach((seg, idx) => {
      const val = Math.max(0, Number(seg.value) || 0);
      const pct = Math.round((val / total) * 1000) / 10;
      if (segEls[idx]) segEls[idx].style.flex = `${Math.max(0.5, val)} 1 0%`;
      if (legEls[idx]) {
        const nameSpan = legEls[idx].querySelector(".kb-atom-bar-leg-name");
        const valSpan = legEls[idx].querySelector(".kb-atom-bar-leg-val");
        if (nameSpan) nameSpan.textContent = seg.label || "未命名";
        if (valSpan) valSpan.textContent = `${val}${unit} (${pct}%)`;
      }
    });
  };

  root.querySelectorAll("[data-kb-atom-bar-seg-name]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      e.stopPropagation();
      const loc = findAtomNode(blocks, inp.dataset.kbAtomBarSegName);
      const seg = loc?.node?.segments?.find((s) => s.id === inp.dataset.segId);
      if (!seg) return;
      seg.label = inp.value;
      refreshBarPreview(inp.closest(".kb-atom-bar-block"), loc.node);
      savePage(page);
    });
  });

  root.querySelectorAll("[data-kb-atom-bar-seg-val]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      e.stopPropagation();
      const loc = findAtomNode(blocks, inp.dataset.kbAtomBarSegVal);
      const seg = loc?.node?.segments?.find((s) => s.id === inp.dataset.segId);
      if (!seg) return;
      seg.value = Math.max(0, Number(inp.value) || 0);
      refreshBarPreview(inp.closest(".kb-atom-bar-block"), loc.node);
      savePage(page);
    });
  });

  root.querySelectorAll("[data-kb-atom-del]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const loc = findAtomNode(blocks, btn.dataset.kbAtomDel);
    if (!loc) return;
    pushUndoSnapshot(page);
    if (loc.parentContainer) {
      loc.list.splice(loc.index, 1);
      kbState.selectedAtomId = loc.parentContainer.id;
    } else if (blocks.length <= 1) {
      blocks[0] = createBlock("paragraph");
      kbState.selectedAtomId = "";
    } else {
      loc.list.splice(loc.index, 1);
      kbState.selectedAtomId = "";
    }
    savePage(page, { immediate: true });
    rerenderBlocksOnly(page);
  }));

  // Dropzone inside atomContainer (for toolbar drag-and-drop & moving cards between containers)
  root.querySelectorAll("[data-kb-atom-dropzone]").forEach((zone) => {
    const containerId = zone.dataset.kbAtomDropzone;
    zone.addEventListener("dragover", (e) => {
      const tool = workspace.dataset.kbDraggedAtomTool || "";
      const draggedAtomId = workspace.dataset.kbDraggedAtomId || "";
      if (!tool && !draggedAtomId) return;
      if (tool && tool !== "atomCard" && tool !== "atomContainer" && tool !== "atomFlow") return;
      e.preventDefault();
      e.stopPropagation();
      zone.closest(".kb-atom-container")?.classList.add("is-drop-target");
    });
    zone.addEventListener("dragleave", (e) => {
      if (!zone.contains(e.relatedTarget)) {
        zone.closest(".kb-atom-container")?.classList.remove("is-drop-target");
      }
    });
    zone.addEventListener("drop", (e) => {
      const tool = workspace.dataset.kbDraggedAtomTool || "";
      const draggedAtomId = workspace.dataset.kbDraggedAtomId || "";
      if (!tool && !draggedAtomId) return;
      e.preventDefault();
      e.stopPropagation();
      zone.closest(".kb-atom-container")?.classList.remove("is-drop-target");
      if (tool) {
        workspace.dataset.kbDraggedAtomTool = "";
        insertAtomComponent(page, blocks, tool, workspace, { targetContainerId: containerId });
        return;
      }
      if (draggedAtomId && draggedAtomId !== containerId) {
        workspace.dataset.kbDraggedAtomId = "";
        const srcLoc = findAtomNode(blocks, draggedAtomId);
        const dstLoc = findAtomNode(blocks, containerId);
        if (!srcLoc || !dstLoc || dstLoc.node.type !== "atomContainer") return;
        if (srcLoc.node.type === "atomContainer") {
          const srcDepth = getContainerNestingDepth(srcLoc.node);
          if (dstLoc.depth + 1 + srcDepth > 1) {
            kbCtx.showToast("容器最多允许嵌套 2 层");
            return;
          }
        }
        pushUndoSnapshot(page);
        if (srcLoc.parentContainer) {
          srcLoc.list.splice(srcLoc.index, 1);
        } else {
          blocks.splice(srcLoc.index, 1);
          if (!blocks.length) blocks.push(createBlock("paragraph"));
        }
        if (!Array.isArray(dstLoc.node.children)) dstLoc.node.children = [];
        dstLoc.node.children.push(srcLoc.node);
        kbState.selectedAtomId = srcLoc.node.id;
        savePage(page, { immediate: true });
        rerenderBlocksOnly(page);
      }
    });
  });

  root.querySelectorAll('.kb-atom-card[draggable="true"]').forEach((cardEl) => {
    cardEl.addEventListener("dragstart", (e) => {
      if (e.target.closest("[contenteditable='true']")) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      workspace.dataset.kbDraggedAtomId = cardEl.dataset.kbAtomId || "";
      e.dataTransfer?.setData("text/plain", cardEl.dataset.kbAtomId || "");
    });
    cardEl.addEventListener("dragend", () => {
      workspace.dataset.kbDraggedAtomId = "";
      root.querySelectorAll(".kb-atom-container.is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));
    });
  });
}

function attachAtomToolbarRuntime(paneEl, page, blocks) {
  const shell = paneEl.querySelector(".kb-editor-shell");
  const scroller = paneEl.querySelector(".kb-canvas-scroll");
  const inner = paneEl.querySelector(".kb-canvas-inner");
  const rail = paneEl.querySelector("[data-kb-atom-rail]");
  if (!shell || !scroller || !inner || !rail) return;

  const paneId = paneEl.dataset.kbPane || rail.dataset.kbAtomRail || "";
  const expandBtn = rail.querySelector("[data-kb-atom-rail-expand]");
  const capsule = rail.querySelector("[data-kb-atom-rail-capsule]");
  const collapseBtn = rail.querySelector("[data-kb-atom-rail-collapse]");
  const narrowMenu = rail.querySelector("[data-kb-atom-narrow-menu]");

  const updateNarrowGutter = () => {
    const blocksEl = inner.querySelector(".kb-blocks");
    const scrollerRect = scroller.getBoundingClientRect();
    const targetRect = (blocksEl || inner).getBoundingClientRect();
    const leftMargin = targetRect.left - scrollerRect.left;
    const isNarrow = leftMargin > 0 && leftMargin < 52;
    shell.classList.toggle("is-narrow-gutter", isNarrow);
    if (isNarrow && capsule && !capsule.hidden) {
      capsule.hidden = true;
      if (expandBtn) expandBtn.hidden = false;
    } else if (!isNarrow && kbState.atomToolbarOpen && kbState.atomToolbarPaneId === paneId && paneId === kbState.activePaneId) {
      if (capsule) capsule.hidden = false;
      if (expandBtn) expandBtn.hidden = true;
      OverlayStore.closePopoverIf(`kb-atom-narrow:${paneId}`);
    }
  };
  updateNarrowGutter();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(updateNarrowGutter);
    ro.observe(scroller);
    ro.observe(inner);
  }

  expandBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (kbState.activePaneId !== paneId) setActivePane(paneId);
    if (shell.classList.contains("is-narrow-gutter")) {
      if (!narrowMenu) return;
      OverlayStore.togglePopover(`kb-atom-narrow:${paneId}`, () => {
        OverlayStore.openPopover({
          id: `kb-atom-narrow:${paneId}`,
          type: "kb-atom-narrow",
          el: narrowMenu,
          anchorEl: expandBtn,
          placement: "bottom-start",
          offset: 6,
          restoreOnClose: true
        });
      });
      return;
    }
    kbState.atomToolbarOpen = true;
    kbState.atomToolbarPaneId = paneId;
    syncAtomToolbarActivePaneUi();
  });

  collapseBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    kbState.atomToolbarOpen = false;
    kbState.atomToolbarPaneId = "";
    syncAtomToolbarActivePaneUi();
  });

  rail.querySelectorAll("[data-kb-atom-default-theme]").forEach((dot) => {
    dot.addEventListener("click", (e) => {
      e.stopPropagation();
      const nextTheme = normalizeAtomTheme(dot.dataset.kbAtomDefaultTheme);
      kbState.atomDefaultTheme = nextTheme;
      try { localStorage.setItem(KB_ATOM_DEFAULT_THEME_KEY, nextTheme); } catch { /* ignore */ }
      document.querySelectorAll("[data-kb-atom-default-theme]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.kbAtomDefaultTheme === nextTheme);
      });
    });
  });

  rail.querySelectorAll("[data-kb-atom-tool]").forEach((btn) => {
    const type = btn.dataset.kbAtomTool;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (kbState.activePaneId !== paneId) setActivePane(paneId);
      insertAtomComponent(page, blocks, type, paneEl);
    });
    btn.addEventListener("dragstart", (e) => {
      e.stopPropagation();
      paneEl.dataset.kbDraggedAtomTool = type;
      e.dataTransfer?.setData("text/plain", `atom:${type}`);
    });
    btn.addEventListener("dragend", () => {
      paneEl.dataset.kbDraggedAtomTool = "";
      paneEl.querySelectorAll(".kb-block-drop-target, .kb-atom-container.is-drop-target").forEach((el) => el.classList.remove("kb-block-drop-target", "is-drop-target"));
    });
  });

  rail.querySelectorAll("[data-kb-atom-tool-click]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      OverlayStore.closePopoverIf(`kb-atom-narrow:${paneId}`);
      insertAtomComponent(page, blocks, btn.dataset.kbAtomToolClick, paneEl);
    });
  });

  const tailEl = paneEl.querySelector("[data-kb-append-end]");
  tailEl?.addEventListener("dragover", (e) => {
    if (paneEl.dataset.kbDraggedAtomTool) e.preventDefault();
  });
  tailEl?.addEventListener("drop", (e) => {
    const tool = paneEl.dataset.kbDraggedAtomTool || "";
    if (!tool) return;
    e.preventDefault();
    paneEl.dataset.kbDraggedAtomTool = "";
    insertAtomComponent(page, blocks, tool, paneEl, { insertIndex: blocks.length });
  });
}

// 在 bindKnowledgeWorkspace 内调用，同时支持跨块文本拖拽选中
function attachBlocksRuntime(paneEl, page, blocks) {
  const blocksRoot = paneEl.querySelector(".kb-blocks");
  if (!blocksRoot) return;
  bindBlocksScope(blocksRoot, page, blocks, paneEl);

  let dragSelectStartBlock = null;
  let dragSelectStartCell = null;
  let dragStartCaret = null;
  let lastCrossRange = null;
  let dragSelectingInBlocks = false;
  let unlockedForCrossSelect = false;
  const restoreEditable = () => {
    if (kbState.readMode || !unlockedForCrossSelect) return;
    unlockedForCrossSelect = false;
    blocksRoot.removeAttribute("contenteditable");
    blocksRoot.querySelectorAll("[data-kb-editable], [data-kb-cell]").forEach((node) => { node.contentEditable = "true"; });
  };
  const unlockCrossSelect = () => {
    if (kbState.readMode || unlockedForCrossSelect) return;
    unlockedForCrossSelect = true;
    const sel = window.getSelection();
    const saved = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    blocksRoot.contentEditable = "true";
    blocksRoot.querySelectorAll("[data-kb-editable], [data-kb-cell]").forEach((node) => { node.removeAttribute("contenteditable"); });
    blocksRoot.focus({ preventScroll: true });
    if (saved && sel) {
      try {
        sel.removeAllRanges();
        sel.addRange(saved);
      } catch { /* ignore */ }
    }
  };
  blocksRoot._kbRestoreEditable = restoreEditable;
  blocksRoot._kbUnlockCrossSelect = unlockCrossSelect;
  const caretAtPoint = (x, y) => {
    if (document.caretRangeFromPoint) {
      return document.caretRangeFromPoint(x, y);
    }
    if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(x, y);
      if (pos) {
        const r = document.createRange();
        r.setStart(pos.offsetNode, pos.offset);
        r.collapse(true);
        return r;
      }
    }
    return null;
  };
  blocksRoot.addEventListener("mousedown", (e) => {
    if (kbState.readMode) return;
    if (e.shiftKey && blocksRoot.contains(document.activeElement)) {
      unlockCrossSelect();
      return;
    }
    restoreEditable();
    if (e.button !== 0 || e.target.closest(".kb-block-gutter, button, input, textarea, select, [data-kb-atom-field], .kb-atom-quickbar, [data-kb-atom-rail], [data-kb-card-editable], [data-kb-totp-code], .kb-card-toolbar, .kb-info-quickbar, .kb-card-resize-handles")) {
      dragSelectStartBlock = null;
      dragSelectStartCell = null;
      dragStartCaret = null;
      dragSelectingInBlocks = false;
      return;
    }
    dragSelectingInBlocks = true;
    kbState.isDraggingSelection = true;
    dragSelectStartBlock = e.target.closest("[data-kb-block]");
    dragSelectStartCell = e.target.closest("[data-kb-cell]");
    const br = blocksRoot.getBoundingClientRect();
    const cx = Math.min(br.right - 2, Math.max(br.left + 2, e.clientX));
    const cy = Math.min(br.bottom - 2, Math.max(br.top + 2, e.clientY));
    let ptRange = caretAtPoint(cx, cy);
    if ((!ptRange || !blocksRoot.contains(ptRange.startContainer)) && dragSelectStartBlock) {
      const ed = dragSelectStartBlock.querySelector("[data-kb-editable]");
      if (ed) {
        ptRange = document.createRange();
        ptRange.selectNodeContents(ed);
        ptRange.collapse(false);
      }
    }
    dragStartCaret = ptRange && blocksRoot.contains(ptRange.startContainer) ? ptRange : null;
    lastCrossRange = null;
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragSelectingInBlocks || e.buttons !== 1 || !document.body.contains(blocksRoot)) return;
    const br = blocksRoot.getBoundingClientRect();
    const cx = Math.min(br.right - 2, Math.max(br.left + 2, e.clientX));
    const cy = Math.min(br.bottom - 2, Math.max(br.top + 2, e.clientY));
    const hitEl = document.elementFromPoint(cx, cy);
    const hoveredBlock = hitEl?.closest?.("[data-kb-block]")
      || [...blocksRoot.querySelectorAll("[data-kb-block]")].find((b) => {
        const r = b.getBoundingClientRect();
        return cy >= r.top && cy <= r.bottom;
      })
      || null;
    const hoveredCell = hitEl?.closest?.("[data-kb-cell]");
    const crossedBlock = (hoveredBlock && (!dragSelectStartBlock || hoveredBlock !== dragSelectStartBlock))
      || e.clientY > br.bottom
      || e.clientY < br.top;
    const crossedCell = hoveredCell && dragSelectStartCell && hoveredCell !== dragSelectStartCell;
    if ((crossedBlock || crossedCell) && !unlockedForCrossSelect) {
      unlockCrossSelect();
    }
    if (unlockedForCrossSelect && dragStartCaret) {
      let endCaret = caretAtPoint(cx, cy);
      if ((!endCaret || !blocksRoot.contains(endCaret.startContainer)) && hoveredBlock) {
        const ed = hoveredBlock.querySelector("[data-kb-editable]");
        if (ed) {
          const er = ed.getBoundingClientRect();
          const ex = Math.min(er.right - 1, Math.max(er.left + 1, cx));
          const ey = Math.min(er.bottom - 1, Math.max(er.top + 1, cy));
          endCaret = caretAtPoint(ex, ey);
        }
      }
      if (endCaret && blocksRoot.contains(endCaret.startContainer)) {
        const crossRange = document.createRange();
        try {
          if (dragStartCaret.compareBoundaryPoints(Range.START_TO_START, endCaret) <= 0) {
            crossRange.setStart(dragStartCaret.startContainer, dragStartCaret.startOffset);
            crossRange.setEnd(endCaret.startContainer, endCaret.startOffset);
          } else {
            crossRange.setStart(endCaret.startContainer, endCaret.startOffset);
            crossRange.setEnd(dragStartCaret.startContainer, dragStartCaret.startOffset);
          }
          lastCrossRange = crossRange.cloneRange();
          const sel = window.getSelection();
          if (sel?.setBaseAndExtent) {
            sel.setBaseAndExtent(dragStartCaret.startContainer, dragStartCaret.startOffset, endCaret.startContainer, endCaret.startOffset);
          } else {
            sel?.removeAllRanges();
            sel?.addRange(crossRange);
          }
        } catch { /* ignore invalid boundary */ }
      }
    }
  });
  window.addEventListener("mouseup", () => {
    const savedCross = unlockedForCrossSelect && lastCrossRange && !lastCrossRange.collapsed ? lastCrossRange.cloneRange() : null;
    dragSelectStartBlock = null;
    dragSelectStartCell = null;
    dragStartCaret = null;
    lastCrossRange = null;
    if (dragSelectingInBlocks) {
      dragSelectingInBlocks = false;
      kbState.isDraggingSelection = false;
      requestAnimationFrame(() => {
        if (savedCross) {
          const sel = window.getSelection();
          if (sel && (sel.isCollapsed || !sel.rangeCount)) {
            try {
              sel.removeAllRanges();
              sel.addRange(savedCross);
            } catch { /* ignore */ }
          }
        }
        updateBubbleMenu();
      });
    }
  });
  blocksRoot.addEventListener("click", (e) => {
    if (kbState.readMode) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      restoreEditable();
      const editable = e.target.closest("[data-kb-editable], [data-kb-cell]");
      if (editable) editable.focus();
    }
  });

  paneEl.querySelector("[data-kb-append-end]")?.addEventListener("click", () => {
    if (kbState.readMode) return;
    restoreEditable();
    const last = blocks[blocks.length - 1];
    if (last && last.type === "paragraph" && !stripHtmlText(last.html || "")) {
      focusBlockElement(last.id, true, paneEl);
      return;
    }
    const next = createBlock("paragraph");
    blocks.push(next);
    savePage(page);
    rerenderBlocksOnly(page);
    focusBlockElement(next.id, false, paneEl);
  });
}
