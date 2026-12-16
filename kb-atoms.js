// 知识库原子组件系统：【容器 · 基础元卡片 · 连接开关 · 数据表格 · 比例分配条】+ 5 种低饱和配色

export const ATOM_THEMES = {
  "theme-green": {
    id: "theme-green",
    label: "主题绿",
    bg: "#F2F8F5",
    border: "#C6E0D3",
    accent: "#2F6F55",
    ramp: ["#2F6F55", "#58967B", "#92C1AC", "#CDE4D9"]
  },
  "neutral-gray": {
    id: "neutral-gray",
    label: "素雅灰",
    bg: "#F7F8F7",
    border: "#E1E6E3",
    accent: "#3F4A45",
    ramp: ["#4B5752", "#78857F", "#A9B3AE", "#D8DDD9"]
  },
  "mist-blue": {
    id: "mist-blue",
    label: "雾霾蓝",
    bg: "#F2F7FB",
    border: "#C8DCEB",
    accent: "#2E5E82",
    ramp: ["#2E5E82", "#5584A8", "#92B5D0", "#CEE0EE"]
  },
  "warm-amber": {
    id: "warm-amber",
    label: "暖杏黄",
    bg: "#FDF8EE",
    border: "#EDD9B4",
    accent: "#966122",
    ramp: ["#966122", "#BE8742", "#D9B47E", "#F1DFC2"]
  },
  "soft-red": {
    id: "soft-red",
    label: "柔陶红",
    bg: "#FCF3F3",
    border: "#EBCACA",
    accent: "#9E4242",
    ramp: ["#9E4242", "#C26B6B", "#DDA1A1", "#F2D4D4"]
  }
};

export const ATOM_THEME_KEYS = Object.keys(ATOM_THEMES);

export const ATOM_COMPONENTS = [
  {
    type: "atomContainer",
    label: "容器",
    shortLabel: "容器",
    keywords: "container rongqi 容器 框架 网格 金字塔",
    desc: "外层布局骨架，支持网格与金字塔堆叠"
  },
  {
    type: "atomCard",
    label: "元卡片",
    shortLabel: "元卡片",
    keywords: "atom card kapian 元卡片 卡片 概念",
    desc: "标题+正文/键值对，空槽自动折叠"
  },
  {
    type: "atomFlow",
    label: "连接开关",
    shortLabel: "连接",
    keywords: "flow connector lianjie 连接开关 箭头 流程 闭环",
    desc: "容器间↓流向或容器内单向流与闭环"
  },
  {
    type: "table",
    label: "数据表格",
    shortLabel: "表格",
    keywords: "table biaoge 数据表格 表格 对照",
    desc: "无竖线极简二维对照表"
  },
  {
    type: "atomBar",
    label: "比例条",
    shortLabel: "比例条",
    keywords: "proportion bar bili 比例条 占比 容量",
    desc: "多段水平占比条与图例"
  }
];

export const ATOM_TOOL_SVGS = {
  atomContainer: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/><line x1="2.5" y1="7.5" x2="17.5" y2="7.5"/><rect x="5" y="10" width="4.2" height="4" rx="1"/><rect x="10.8" y="10" width="4.2" height="4" rx="1"/></svg>`,
  atomCard: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="14" height="11" rx="2.5"/><line x1="6" y1="8.5" x2="11.5" y2="8.5"/><line x1="6" y1="11.8" x2="14" y2="11.8"/></svg>`,
  atomFlow: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><line x1="3.5" y1="10" x2="15.5" y2="10"/><polyline points="12 6.5 15.8 10 12 13.5"/></svg>`,
  table: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2"/><line x1="3" y1="8.5" x2="17" y2="8.5"/><line x1="3" y1="12.5" x2="17" y2="12.5"/></svg>`,
  atomBar: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="15" height="4.5" rx="2"/><line x1="8" y1="6.5" x2="8" y2="11"/><line x1="13" y1="6.5" x2="13" y2="11"/><circle cx="4.5" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14" r="1.1" fill="currentColor" stroke="none"/></svg>`
};

const LOW_SAT_RAMP_PALETTE = new Set(
  Object.values(ATOM_THEMES).flatMap((t) => t.ramp.map((c) => c.toUpperCase()))
);

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function normalizeAtomTheme(theme = "theme-green") {
  return ATOM_THEMES[theme] ? theme : "theme-green";
}

export function getAtomTheme(theme = "theme-green") {
  return ATOM_THEMES[normalizeAtomTheme(theme)];
}

export function isAllowedLowSatColor(color = "") {
  return LOW_SAT_RAMP_PALETTE.has(String(color || "").trim().toUpperCase());
}

export function createAtomCardData(extra = {}) {
  return {
    id: crypto.randomUUID(),
    type: "atomCard",
    theme: normalizeAtomTheme(extra.theme || "theme-green"),
    title: extra.title ?? "核心概念",
    body: extra.body ?? "补充说明或 键：值",
    align: extra.align === "center" ? "center" : "left",
    semantic: ["regular", "filled", "highlight"].includes(extra.semantic) ? extra.semantic : "regular",
    leftNote: extra.leftNote ?? "",
    rightNote: extra.rightNote ?? "",
    ...extra,
    type: "atomCard",
    theme: normalizeAtomTheme(extra.theme || "theme-green")
  };
}

export function createAtomContainerData(extra = {}) {
  const theme = normalizeAtomTheme(extra.theme || "theme-green");
  const defaultChildren = Array.isArray(extra.children)
    ? extra.children
    : [
        createAtomCardData({ theme, title: "要点一", body: "补充描述或 指标：数值" }),
        createAtomCardData({ theme, title: "要点二", body: "补充描述或 指标：数值" })
      ];
  return {
    id: crypto.randomUUID(),
    type: "atomContainer",
    theme,
    badge: extra.badge ?? "01",
    title: extra.title ?? "结构容器",
    tag: extra.tag ?? "模块",
    footnote: extra.footnote ?? "",
    layoutMode: extra.layoutMode === "pyramid" ? "pyramid" : "grid",
    gridLayout: ["auto", "2x2", "4x1", "1x4"].includes(extra.gridLayout) ? extra.gridLayout : "auto",
    flowEnabled: Boolean(extra.flowEnabled),
    feedbackLoop: Boolean(extra.feedbackLoop),
    feedbackLabel: extra.feedbackLabel ?? "反馈闭环",
    children: defaultChildren,
    ...extra,
    type: "atomContainer",
    theme
  };
}

export function createAtomFlowData(extra = {}) {
  return {
    id: crypto.randomUUID(),
    type: "atomFlow",
    theme: normalizeAtomTheme(extra.theme || "theme-green"),
    direction: extra.direction === "none" ? "none" : "down",
    label: extra.label ?? "",
    ...extra,
    type: "atomFlow",
    theme: normalizeAtomTheme(extra.theme || "theme-green")
  };
}

export function createAtomBarData(extra = {}) {
  const theme = normalizeAtomTheme(extra.theme || "theme-green");
  const defaultSegments = Array.isArray(extra.segments) && extra.segments.length
    ? extra.segments
    : [
        { id: crypto.randomUUID(), label: "核心模块", value: 45, color: "" },
        { id: crypto.randomUUID(), label: "基础支撑", value: 30, color: "" },
        { id: crypto.randomUUID(), label: "弹性预留", value: 25, color: "" }
      ];
  return {
    id: crypto.randomUUID(),
    type: "atomBar",
    theme,
    title: extra.title ?? "比例分配",
    unit: extra.unit ?? "%",
    segments: defaultSegments,
    ...extra,
    type: "atomBar",
    theme
  };
}

export function isAtomBlockType(type = "") {
  return type === "atomContainer" || type === "atomCard" || type === "atomFlow" || type === "atomBar";
}

export function cloneAtomBlockDeep(block) {
  const copy = JSON.parse(JSON.stringify(block || {}));
  const refreshIds = (node) => {
    if (!node || typeof node !== "object") return;
    node.id = crypto.randomUUID();
    if (Array.isArray(node.children)) node.children.forEach(refreshIds);
    if (Array.isArray(node.segments)) {
      node.segments.forEach((seg) => { seg.id = crypto.randomUUID(); });
    }
  };
  refreshIds(copy);
  return copy;
}

export function atomBlockToPlainText(block) {
  if (!block || typeof block !== "object") return "";
  if (block.type === "atomCard") {
    return [block.title, block.body, block.leftNote, block.rightNote].filter(Boolean).join(" ");
  }
  if (block.type === "atomContainer") {
    const head = [block.badge, block.title, block.tag].filter(Boolean).join(" ");
    const kids = (block.children || []).map(atomBlockToPlainText).filter(Boolean).join("\n");
    return [head, kids, block.footnote].filter(Boolean).join("\n");
  }
  if (block.type === "atomFlow") {
    return block.direction === "down" ? (block.label ? `↓ ${block.label}` : "↓") : "";
  }
  if (block.type === "atomBar") {
    const segText = (block.segments || []).map((s) => `${s.label} ${s.value}${block.unit || ""}`).join(" · ");
    return [block.title, segText].filter(Boolean).join(" ");
  }
  return "";
}

export function atomBlockToMarkdown(block, pad = "") {
  if (!block || typeof block !== "object") return "";
  if (block.type === "atomCard") {
    const parts = [];
    if (block.title) parts.push(`${pad}**${block.title}**`);
    if (block.body) parts.push(`${pad}${block.body}`);
    return parts.join("\n");
  }
  if (block.type === "atomContainer") {
    const lines = [`${pad}### ${block.badge ? `[${block.badge}] ` : ""}${block.title || ""}${block.tag ? ` (${block.tag})` : ""}`.trim()];
    (block.children || []).forEach((child) => {
      const sub = atomBlockToMarkdown(child, `${pad}  `);
      if (sub) lines.push(sub);
    });
    if (block.footnote) lines.push(`${pad}> ${block.footnote}`);
    return lines.join("\n");
  }
  if (block.type === "atomFlow") {
    return block.direction === "down" ? `${pad}↓${block.label ? ` ${block.label}` : ""}` : "";
  }
  if (block.type === "atomBar") {
    const segs = (block.segments || []).map((s) => `${s.label}: ${s.value}${block.unit || ""}`).join(" | ");
    return `${pad}**${block.title || "比例分配"}**: ${segs}`;
  }
  return "";
}

export function getContainerNestingDepth(container) {
  if (!container || container.type !== "atomContainer") return 0;
  const kids = Array.isArray(container.children) ? container.children : [];
  let maxChildDepth = 0;
  kids.forEach((child) => {
    if (child?.type === "atomContainer") {
      maxChildDepth = Math.max(maxChildDepth, 1 + getContainerNestingDepth(child));
    }
  });
  return maxChildDepth;
}

export function renderThemeDotsHtml(activeTheme, targetId, attr = "data-kb-atom-theme-pick") {
  const norm = normalizeAtomTheme(activeTheme);
  return `<div class="kb-atom-theme-dots" contenteditable="false">${ATOM_THEME_KEYS.map((key) => {
    const t = ATOM_THEMES[key];
    return `<button type="button" class="kb-atom-theme-dot${norm === key ? " is-active" : ""}" ${attr}="${esc(targetId)}" data-theme="${key}" style="--dot-accent:${t.accent};--dot-bg:${t.bg};--dot-border:${t.border}" title="${esc(t.label)}" aria-label="${esc(t.label)}"></button>`;
  }).join("")}</div>`;
}

function renderFlowGapArrowSvg(direction = "right") {
  if (direction === "down") {
    return `<svg class="kb-atom-arrow-svg is-down" width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="1.5" x2="8" y2="15.5"/><polyline points="4.5 11.5 8 15.5 11.5 11.5"/></svg>`;
  }
  return `<svg class="kb-atom-arrow-svg is-right" width="18" height="16" viewBox="0 0 18 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1.5" y1="8" x2="15.5" y2="8"/><polyline points="11.5 4.5 15.5 8 11.5 11.5"/></svg>`;
}

function renderAtomicCardMarkup(card, ctx = {}) {
  const isReadMode = Boolean(ctx.readMode);
  const themeKey = normalizeAtomTheme(card.theme || ctx.parentTheme || "theme-green");
  const isSelected = !isReadMode && ctx.selectedAtomId === card.id;
  const align = card.align === "center" ? "center" : "left";
  const semantic = ["regular", "filled", "highlight"].includes(card.semantic) ? card.semantic : "regular";
  const titleText = String(card.title || "").trim();
  const bodyText = String(card.body || "").trim();
  const titleCollapsed = !titleText;
  const bodyCollapsed = !bodyText;
  const bothEmpty = titleCollapsed && bodyCollapsed;
  const parentAttr = ctx.parentContainerId ? `data-kb-atom-parent="${esc(ctx.parentContainerId)}"` : "";
  const dragAttr = !isReadMode && ctx.parentContainerId ? `draggable="true"` : "";

  const quickbar = isReadMode ? "" : `<div class="kb-atom-quickbar" contenteditable="false">
    ${renderThemeDotsHtml(themeKey, card.id)}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn${align === "left" ? " is-on" : ""}" data-kb-atom-card-align="${esc(card.id)}" data-align="left" title="左对齐">左</button>
    <button type="button" class="kb-atom-qb-btn${align === "center" ? " is-on" : ""}" data-kb-atom-card-align="${esc(card.id)}" data-align="center" title="居中对齐">中</button>
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn${semantic === "regular" ? " is-on" : ""}" data-kb-atom-card-semantic="${esc(card.id)}" data-semantic="regular" title="白底常规">常规</button>
    <button type="button" class="kb-atom-qb-btn${semantic === "filled" ? " is-on" : ""}" data-kb-atom-card-semantic="${esc(card.id)}" data-semantic="filled" title="浅底填充">浅底</button>
    <button type="button" class="kb-atom-qb-btn${semantic === "highlight" ? " is-on" : ""}" data-kb-atom-card-semantic="${esc(card.id)}" data-semantic="highlight" title="主色高亮">高亮</button>
    ${titleCollapsed ? `<button type="button" class="kb-atom-qb-btn" data-kb-atom-card-reveal="${esc(card.id)}" data-slot="title" title="展开标题槽">＋标题</button>` : ""}
    ${bodyCollapsed ? `<button type="button" class="kb-atom-qb-btn" data-kb-atom-card-reveal="${esc(card.id)}" data-slot="body" title="展开正文槽">＋正文</button>` : ""}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-del="${esc(card.id)}" title="删除元卡片">删除</button>
  </div>`;

  return `<div class="kb-atom-card kb-atom-themed is-align-${align} is-semantic-${semantic}${isSelected ? " is-selected" : ""}${bothEmpty ? " is-both-empty" : ""}" data-kb-atom-id="${esc(card.id)}" data-kb-atom-type="atomCard" data-kb-theme="${themeKey}" ${parentAttr} ${dragAttr} contenteditable="false">
    ${quickbar}
    <div class="kb-atom-card-title${titleCollapsed ? " is-collapsed" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="title" data-kb-atom-target="${esc(card.id)}" data-placeholder="输入标题…">${esc(card.title || "")}</div>
    <div class="kb-atom-card-body${bodyCollapsed && !bothEmpty ? " is-collapsed" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="body" data-kb-atom-target="${esc(card.id)}" data-placeholder="${bothEmpty ? "输入标题或正文/键值对…" : "输入正文或 键：值…"}">${esc(card.body || "")}</div>
  </div>`;
}

function renderPyramidTrapezoidRow(child, index, total, parentTheme, containerId, ctx = {}) {
  const isReadMode = Boolean(ctx.readMode);
  const isSelected = !isReadMode && ctx.selectedAtomId === child.id;
  const themeKey = normalizeAtomTheme(parentTheme || child.theme || "theme-green");
  const themeObj = getAtomTheme(themeKey);
  const shadeIdx = index % 4;
  const fillColor = themeObj.ramp[shadeIdx] || themeObj.ramp[0];
  const isDarkShade = shadeIdx === 0;

  const wTop = 38 + (index / total) * 56;
  const wBot = 38 + ((index + 1) / total) * 56;
  const xTL = (50 - wTop / 2).toFixed(2);
  const xTR = (50 + wTop / 2).toFixed(2);
  const xBR = (50 + wBot / 2).toFixed(2);
  const xBL = (50 - wBot / 2).toFixed(2);

  const isContainerChild = child.type === "atomContainer";
  const titleText = String(child.title || "").trim();
  const bodyText = isContainerChild
    ? (child.children || []).map((c) => c.title || c.body).filter(Boolean).join(" · ")
    : String(child.body || "").trim();
  const leftNote = String(child.leftNote || "").trim();
  const rightNote = String(child.rightNote || "").trim();

  const quickbar = isReadMode ? "" : `<div class="kb-atom-quickbar" contenteditable="false">
    ${renderThemeDotsHtml(themeKey, child.id)}
    <span class="kb-atom-qb-sep"></span>
    ${!titleText ? `<button type="button" class="kb-atom-qb-btn" data-kb-atom-card-reveal="${esc(child.id)}" data-slot="title">＋标题</button>` : ""}
    ${!isContainerChild && !bodyText ? `<button type="button" class="kb-atom-qb-btn" data-kb-atom-card-reveal="${esc(child.id)}" data-slot="body">＋正文</button>` : ""}
    <button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-del="${esc(child.id)}">删除</button>
  </div>`;

  return `<div class="kb-pyramid-row${isSelected ? " is-selected" : ""}" data-kb-atom-id="${esc(child.id)}" data-kb-atom-type="${esc(child.type)}" data-kb-atom-parent="${esc(containerId)}" data-kb-theme="${themeKey}">
    <div class="kb-pyramid-note is-left${!leftNote ? " is-empty" : ""}">
      <div class="kb-pyramid-note-text" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="leftNote" data-kb-atom-target="${esc(child.id)}" data-placeholder="左侧批注…">${esc(child.leftNote || "")}</div>
      <span class="kb-pyramid-leader" aria-hidden="true"></span>
    </div>
    <div class="kb-pyramid-trap-wrap${isDarkShade ? " is-dark-shade" : " is-light-shade"}" style="--trap-fill:${fillColor};--trap-stroke:${themeObj.border}">
      ${quickbar}
      <svg class="kb-pyramid-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="${xTL},1.5 ${xTR},1.5 ${xBR},98.5 ${xBL},98.5" fill="${fillColor}" stroke="${themeObj.border}" stroke-width="1.2" vector-effect="non-scaling-stroke" />
      </svg>
      <div class="kb-pyramid-trap-content" style="max-width:${Math.max(36, Math.round(wTop + 4))}%">
        <div class="kb-atom-card-title${!titleText ? " is-collapsed" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="title" data-kb-atom-target="${esc(child.id)}" data-placeholder="层级标题…">${esc(child.title || "")}</div>
        <div class="kb-atom-card-body${!bodyText && titleText ? " is-collapsed" : ""}" contenteditable="${isReadMode || isContainerChild ? "false" : "true"}" data-kb-atom-field="body" data-kb-atom-target="${esc(child.id)}" data-placeholder="要点说明…">${esc(bodyText)}</div>
      </div>
    </div>
    <div class="kb-pyramid-note is-right${!rightNote ? " is-empty" : ""}">
      <span class="kb-pyramid-leader" aria-hidden="true"></span>
      <div class="kb-pyramid-note-text" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="rightNote" data-kb-atom-target="${esc(child.id)}" data-placeholder="右侧批注…">${esc(child.rightNote || "")}</div>
    </div>
  </div>`;
}

function renderAtomContainerMarkup(container, ctx = {}, depth = 0) {
  const isReadMode = Boolean(ctx.readMode);
  const themeKey = normalizeAtomTheme(container.theme || "theme-green");
  const isSelected = !isReadMode && ctx.selectedAtomId === container.id;
  const children = Array.isArray(container.children) ? container.children : [];
  const count = children.length;
  const layoutMode = container.layoutMode === "pyramid" ? "pyramid" : "grid";
  const gridLayout = ["auto", "2x2", "4x1", "1x4"].includes(container.gridLayout) ? container.gridLayout : "auto";
  const resolvedGrid = count === 4 ? (gridLayout === "auto" ? "2x2" : gridLayout) : "auto";
  const flowEnabled = Boolean(container.flowEnabled);
  const feedbackLoop = Boolean(container.feedbackLoop) && flowEnabled;
  const tagText = String(container.tag || "").trim();
  const badgeText = String(container.badge || "").trim();
  const footnoteText = String(container.footnote || "").trim();

  const quickbar = isReadMode ? "" : `<div class="kb-atom-quickbar kb-atom-container-quickbar" contenteditable="false">
    ${renderThemeDotsHtml(themeKey, container.id)}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn${layoutMode === "grid" ? " is-on" : ""}" data-kb-atom-c-mode="${esc(container.id)}" data-mode="grid" title="平铺网格">网格</button>
    <button type="button" class="kb-atom-qb-btn${layoutMode === "pyramid" ? " is-on" : ""}" data-kb-atom-c-mode="${esc(container.id)}" data-mode="pyramid" title="堆叠金字塔">金字塔</button>
    ${layoutMode === "grid" && count === 4 ? `
      <span class="kb-atom-qb-sep"></span>
      <button type="button" class="kb-atom-qb-btn${resolvedGrid === "2x2" ? " is-on" : ""}" data-kb-atom-c-grid="${esc(container.id)}" data-grid="2x2" title="2×2 四宫格">2×2</button>
      <button type="button" class="kb-atom-qb-btn${resolvedGrid === "4x1" ? " is-on" : ""}" data-kb-atom-c-grid="${esc(container.id)}" data-grid="4x1" title="4×1 单行四栏">4×1</button>
      <button type="button" class="kb-atom-qb-btn${resolvedGrid === "1x4" ? " is-on" : ""}" data-kb-atom-c-grid="${esc(container.id)}" data-grid="1x4" title="1×4 单列纵向">1×4</button>
    ` : ""}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn${flowEnabled ? " is-on" : ""}" data-kb-atom-c-flow="${esc(container.id)}" title="开启/关闭容器内连接箭头">连线 →</button>
    ${flowEnabled && count >= 2 ? `<button type="button" class="kb-atom-qb-btn${feedbackLoop ? " is-on" : ""}" data-kb-atom-c-loop="${esc(container.id)}" title="反馈闭环 ⟲">闭环 ⟲</button>` : ""}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn" data-kb-atom-c-add="${esc(container.id)}" data-add-type="atomCard" title="向容器添加元卡片">＋元卡片</button>
    ${depth === 0 ? `<button type="button" class="kb-atom-qb-btn" data-kb-atom-c-add="${esc(container.id)}" data-add-type="atomContainer" title="嵌套子容器（最多2层）">＋子容器</button>` : ""}
    <button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-del="${esc(container.id)}" title="删除容器">删除</button>
  </div>`;

  const renderChild = (child) => {
    if (child?.type === "atomContainer" && depth < 1) {
      return renderAtomContainerMarkup(child, { ...ctx, parentTheme: themeKey, parentContainerId: container.id }, depth + 1);
    }
    return renderAtomicCardMarkup(child, { ...ctx, parentTheme: themeKey, parentContainerId: container.id });
  };

  let slotContent = "";
  if (!count) {
    slotContent = `<div class="kb-atom-empty-slot" data-kb-atom-dropzone="${esc(container.id)}">
      <span>${isReadMode ? "（空容器）" : "拖入组件或"}</span>
      ${isReadMode ? "" : `<button type="button" class="kb-atom-inline-add" data-kb-atom-c-add="${esc(container.id)}" data-add-type="atomCard">＋ 添加元卡片</button>`}
    </div>`;
  } else if (layoutMode === "pyramid") {
    slotContent = `<div class="kb-atom-pyramid-stack">
      ${children.map((child, idx) => renderPyramidTrapezoidRow(child, idx, count, themeKey, container.id, ctx)).join("")}
    </div>`;
  } else {
    const isHorizontalFlow = count === 2 || count === 3 || (count === 4 && resolvedGrid === "4x1") || (count > 4 && resolvedGrid === "4x1");
    const isVerticalFlow = count === 4 && resolvedGrid === "1x4";
    const isMatrix2x2 = count === 4 && resolvedGrid === "2x2";

    if (flowEnabled && count >= 2 && isHorizontalFlow) {
      slotContent = `<div class="kb-atom-grid kb-atom-grid-flow-row" style="--kb-atom-cols:${count}">
        ${children.map((child, idx) => `
          <div class="kb-atom-grid-cell">${renderChild(child)}</div>
          ${idx < count - 1 ? `<div class="kb-atom-flow-gap is-row-gap" aria-hidden="true">${renderFlowGapArrowSvg("right")}${renderFlowGapArrowSvg("down")}</div>` : ""}
        `).join("")}
      </div>`;
    } else if (flowEnabled && count >= 2 && isMatrix2x2) {
      slotContent = `<div class="kb-atom-grid kb-atom-grid-flow-2x2">
        <div class="kb-atom-grid-cell">${renderChild(children[0])}</div>
        <div class="kb-atom-flow-gap is-row-gap" aria-hidden="true">${renderFlowGapArrowSvg("right")}${renderFlowGapArrowSvg("down")}</div>
        <div class="kb-atom-grid-cell">${renderChild(children[1])}</div>
        <div class="kb-atom-flow-gap is-matrix-mid-gap" aria-hidden="true">${renderFlowGapArrowSvg("down")}</div>
        <div class="kb-atom-grid-cell">${renderChild(children[2])}</div>
        <div class="kb-atom-flow-gap is-row-gap" aria-hidden="true">${renderFlowGapArrowSvg("right")}${renderFlowGapArrowSvg("down")}</div>
        <div class="kb-atom-grid-cell">${renderChild(children[3])}</div>
      </div>`;
    } else if (flowEnabled && count >= 2 && isVerticalFlow) {
      slotContent = `<div class="kb-atom-grid kb-atom-grid-1x4 is-vertical-flow">
        ${children.map((child, idx) => `
          <div class="kb-atom-grid-cell">${renderChild(child)}</div>
          ${idx < count - 1 ? `<div class="kb-atom-flow-gap is-col-gap" aria-hidden="true">${renderFlowGapArrowSvg("down")}</div>` : ""}
        `).join("")}
      </div>`;
    } else {
      const gridClass = count === 1
        ? "kb-atom-grid-1"
        : (count === 2
          ? "kb-atom-grid-2"
          : (count === 3
            ? "kb-atom-grid-3"
            : (count === 4 ? `kb-atom-grid-${resolvedGrid}` : "kb-atom-grid-auto")));
      slotContent = `<div class="kb-atom-grid ${gridClass}">
        ${children.map((child, idx) => `
          <div class="kb-atom-grid-cell">${renderChild(child)}</div>
          ${flowEnabled && idx < count - 1 ? `<div class="kb-atom-flow-gap is-col-gap" aria-hidden="true">${renderFlowGapArrowSvg("down")}</div>` : ""}
        `).join("")}
      </div>`;
    }
  }

  const feedbackHtml = feedbackLoop && count >= 2 ? `<div class="kb-atom-feedback-loop" contenteditable="false">
    <svg class="kb-atom-feedback-svg" viewBox="0 0 400 32" preserveAspectRatio="none" aria-hidden="true">
      <path d="M 356 2 L 356 18 Q 356 22 352 22 L 48 22 Q 44 22 44 18 L 44 4" fill="none" stroke="currentColor" stroke-width="1.2" />
      <polyline points="40,9 44,3.5 48,9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span class="kb-atom-feedback-label" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="feedbackLabel" data-kb-atom-target="${esc(container.id)}" data-placeholder="闭环说明">${esc(container.feedbackLabel || "反馈闭环")}</span>
  </div>` : "";

  const parentAttr = ctx.parentContainerId ? `data-kb-atom-parent="${esc(ctx.parentContainerId)}"` : "";

  return `<div class="kb-atom-container kb-atom-themed${depth > 0 ? " is-nested-container" : ""}${isSelected ? " is-selected" : ""}${flowEnabled ? " has-flow" : ""}" data-kb-atom-id="${esc(container.id)}" data-kb-atom-type="atomContainer" data-kb-atom-depth="${depth}" data-kb-theme="${themeKey}" ${parentAttr} contenteditable="false">
    ${quickbar}
    <div class="kb-atom-container-head">
      <div class="kb-atom-container-head-left">
        <span class="kb-atom-badge${!badgeText ? " is-empty" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="badge" data-kb-atom-target="${esc(container.id)}" data-placeholder="01">${esc(container.badge || "")}</span>
        <div class="kb-atom-container-title" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="title" data-kb-atom-target="${esc(container.id)}" data-placeholder="容器主标题…">${esc(container.title || "")}</div>
      </div>
      <div class="kb-atom-container-tag${!tagText ? " is-empty" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="tag" data-kb-atom-target="${esc(container.id)}" data-placeholder="标签">${esc(container.tag || "")}</div>
    </div>
    <div class="kb-atom-container-slot" data-kb-atom-dropzone="${esc(container.id)}">
      ${slotContent}
      ${feedbackHtml}
    </div>
    <div class="kb-atom-container-foot${!footnoteText ? " is-empty" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="footnote" data-kb-atom-target="${esc(container.id)}" data-placeholder="单行备注说明（留空自动折叠）">${esc(container.footnote || "")}</div>
  </div>`;
}

function renderAtomFlowMarkup(block, ctx = {}) {
  const isReadMode = Boolean(ctx.readMode);
  const themeKey = normalizeAtomTheme(block.theme || "theme-green");
  const isSelected = !isReadMode && ctx.selectedAtomId === block.id;
  const isDown = block.direction !== "none";
  const labelText = String(block.label || "").trim();

  if (isReadMode && !isDown) return "";

  const quickbar = isReadMode ? "" : `<div class="kb-atom-quickbar" contenteditable="false">
    ${renderThemeDotsHtml(themeKey, block.id)}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn${!isDown ? " is-on" : ""}" data-kb-atom-flow-dir="${esc(block.id)}" data-dir="none">无箭头</button>
    <button type="button" class="kb-atom-qb-btn${isDown ? " is-on" : ""}" data-kb-atom-flow-dir="${esc(block.id)}" data-dir="down">向下 ↓</button>
    <button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-del="${esc(block.id)}">删除</button>
  </div>`;

  return `<div class="kb-atom-flow-block kb-atom-themed${isDown ? " is-down" : " is-none"}${isSelected ? " is-selected" : ""}" data-kb-atom-id="${esc(block.id)}" data-kb-atom-type="atomFlow" data-kb-theme="${themeKey}" contenteditable="false">
    ${quickbar}
    <button type="button" class="kb-atom-flow-toggle" data-kb-atom-flow-toggle="${esc(block.id)}" title="${isReadMode ? "" : "点击切换：无 / 向下单向箭头 ↓"}"${isReadMode ? " disabled" : ""}>
      ${isDown
        ? `<span class="kb-atom-flow-arrow-pill">${renderFlowGapArrowSvg("down")}</span>`
        : `<span class="kb-atom-flow-none-pill">连接开关：无（点击开启 ↓）</span>`}
    </button>
    ${isDown && (labelText || !isReadMode)
      ? `<span class="kb-atom-flow-label${!labelText ? " is-empty" : ""}" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="label" data-kb-atom-target="${esc(block.id)}" data-placeholder="流向说明">${esc(block.label || "")}</span>`
      : ""}
  </div>`;
}

function renderAtomBarMarkup(block, ctx = {}) {
  const isReadMode = Boolean(ctx.readMode);
  const themeKey = normalizeAtomTheme(block.theme || "theme-green");
  const themeObj = getAtomTheme(themeKey);
  const isSelected = !isReadMode && ctx.selectedAtomId === block.id;
  const segments = Array.isArray(block.segments) && block.segments.length
    ? block.segments
    : [{ id: "seg-1", label: "主项", value: 100, color: "" }];
  const total = Math.max(0.0001, segments.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0));
  const titleText = String(block.title || "").trim();
  const unit = String(block.unit ?? "%");

  const resolvedSegs = segments.map((seg, idx) => {
    const val = Math.max(0, Number(seg.value) || 0);
    const pct = Math.round((val / total) * 1000) / 10;
    const color = isAllowedLowSatColor(seg.color) ? seg.color : themeObj.ramp[idx % 4];
    return { ...seg, val, pct, color };
  });

  const quickbar = isReadMode ? "" : `<div class="kb-atom-quickbar" contenteditable="false">
    ${renderThemeDotsHtml(themeKey, block.id)}
    <span class="kb-atom-qb-sep"></span>
    <button type="button" class="kb-atom-qb-btn" data-kb-atom-bar-add="${esc(block.id)}" title="新增分段">＋分段</button>
    <button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-del="${esc(block.id)}">删除</button>
  </div>`;

  const otherAccents = ATOM_THEME_KEYS.filter((k) => k !== themeKey).map((k) => ATOM_THEMES[k].accent);
  const editorRows = isReadMode || !isSelected ? "" : `<div class="kb-atom-bar-editor" contenteditable="false">
    ${resolvedSegs.map((seg) => `<div class="kb-atom-bar-ed-row" data-bar-seg="${esc(seg.id)}">
      <div class="kb-atom-seg-palette">
        ${themeObj.ramp.map((rc) => `<button type="button" class="kb-atom-seg-swatch${seg.color.toUpperCase() === rc.toUpperCase() ? " is-active" : ""}" style="background:${rc}" data-kb-atom-bar-seg-color="${esc(block.id)}" data-seg-id="${esc(seg.id)}" data-color="${rc}" title="主题色阶"></button>`).join("")}
        <span class="kb-atom-qb-sep"></span>
        ${otherAccents.map((rc) => `<button type="button" class="kb-atom-seg-swatch${seg.color.toUpperCase() === rc.toUpperCase() ? " is-active" : ""}" style="background:${rc}" data-kb-atom-bar-seg-color="${esc(block.id)}" data-seg-id="${esc(seg.id)}" data-color="${rc}" title="配色色阶"></button>`).join("")}
      </div>
      <input type="text" class="kb-atom-bar-ed-name" value="${esc(seg.label || "")}" placeholder="分段名称" data-kb-atom-bar-seg-name="${esc(block.id)}" data-seg-id="${esc(seg.id)}" />
      <input type="number" class="kb-atom-bar-ed-val" min="0" step="any" value="${seg.val}" data-kb-atom-bar-seg-val="${esc(block.id)}" data-seg-id="${esc(seg.id)}" />
      ${resolvedSegs.length > 1 ? `<button type="button" class="kb-atom-qb-btn is-danger" data-kb-atom-bar-seg-del="${esc(block.id)}" data-seg-id="${esc(seg.id)}" title="移除">×</button>` : ""}
    </div>`).join("")}
  </div>`;

  return `<div class="kb-atom-bar-block kb-atom-themed${isSelected ? " is-selected" : ""}" data-kb-atom-id="${esc(block.id)}" data-kb-atom-type="atomBar" data-kb-theme="${themeKey}" contenteditable="false">
    ${quickbar}
    <div class="kb-atom-bar-head${!titleText ? " is-empty" : ""}">
      <div class="kb-atom-bar-title" contenteditable="${isReadMode ? "false" : "true"}" data-kb-atom-field="title" data-kb-atom-target="${esc(block.id)}" data-placeholder="比例条标题…">${esc(block.title || "")}</div>
      <span class="kb-atom-bar-total">${resolvedSegs.reduce((a, b) => a + b.val, 0)}${esc(unit)}</span>
    </div>
    <div class="kb-atom-bar-track" role="img" aria-label="${esc(titleText || "比例分配条")}">
      ${resolvedSegs.map((seg) => `<div class="kb-atom-bar-seg" style="flex:${Math.max(0.5, seg.val)} 1 0%;background:${seg.color}" title="${esc(seg.label)}：${seg.val}${esc(unit)} (${seg.pct}%)"></div>`).join("")}
    </div>
    <div class="kb-atom-bar-legends">
      ${resolvedSegs.map((seg) => `<span class="kb-atom-bar-legend">
        <i class="kb-atom-bar-dot" style="background:${seg.color}"></i>
        <span class="kb-atom-bar-leg-name">${esc(seg.label || "未命名")}</span>
        <span class="kb-atom-bar-leg-val">${seg.val}${esc(unit)} (${seg.pct}%)</span>
      </span>`).join("")}
    </div>
    ${editorRows}
  </div>`;
}

export function renderAtomBlockMarkup(block, ctx = {}) {
  if (!block || typeof block !== "object") return "";
  if (block.type === "atomContainer") return renderAtomContainerMarkup(block, ctx, 0);
  if (block.type === "atomCard") return renderAtomicCardMarkup(block, ctx);
  if (block.type === "atomFlow") return renderAtomFlowMarkup(block, ctx);
  if (block.type === "atomBar") return renderAtomBarMarkup(block, ctx);
  return "";
}
