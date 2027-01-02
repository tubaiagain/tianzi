// 知识库卡片式布局组件库：【信息卡 · 封面卡 · 导航卡 · 音频卡 · 账号卡】

import { renderPageIconHtml, compressFileToCoverImage } from "./kb-pickers.js?v=knowledge-notion-46";
import { extractDomain, deriveSiteNameFromDomain, safeMediaUrl } from "./link-rich.js?v=preview-smart-1";
import { OverlayStore } from "./overlay-store.js?v=sync-20270102-2";
import { generateTotpSync } from "./kb-totp.js?v=account-2fa-1";

export const CARD_STYLES = [
  { key: "info", label: "信息卡", icon: "📋" },
  { key: "cover", label: "封面卡", icon: "🖼" },
  { key: "nav", label: "导航卡", icon: "🧭" },
  { key: "audio", label: "音频卡", icon: "🎵" },
  { key: "account", label: "账号卡", icon: "🔐" }
];

export const NOTE_CARD_TONES = {
  green: { label: "浅果绿", bg: "#EDF7ED", border: "#d4e8d4", ink: "#24422a" },
  blue: { label: "浅晴蓝", bg: "#EEF5FC", border: "#cfe2f5", ink: "#1d446b" },
  yellow: { label: "浅暖黄", bg: "#FEF9E7", border: "#f5e4b2", ink: "#5e4918" },
  gray: { label: "浅云灰", bg: "#F5F5F5", border: "#e4e4e2", ink: "#37352f" },
  rose: { label: "浅樱粉", bg: "#FDF2F4", border: "#f3d5dc", ink: "#612937" },
  white: { label: "纯白", bg: "#FFFFFF", border: "#e5e5e0", ink: "#37352f" }
};

const RESIZE_DIRS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function normalizeCardStyle(style = "info") {
  if (style === "note" || style === "article" || style === "info") return "info";
  if (style === "cover" || style === "nav" || style === "audio" || style === "account") return style;
  return "info";
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function createCardData(style = "info", extra = {}) {
  const normalized = normalizeCardStyle(style);
  const defaultIcon = normalized === "info" ? "💡" : (normalized === "account" ? "🔐" : "✨");
  const initialTitle = extra.title ?? (normalized === "info" ? "" : (normalized === "account" ? "账号信息" : "新建卡片"));
  const initialSummary = extra.summary ?? (normalized === "info" || normalized === "account" ? "" : "点击右上角「编辑内容」自定义卡片信息");
  return {
    id: crypto.randomUUID(),
    cardStyle: normalized,
    title: initialTitle,
    summary: initialSummary,
    titleHtml: extra.titleHtml ?? (initialTitle ? esc(initialTitle) : ""),
    bodyHtml: extra.bodyHtml ?? (initialSummary ? esc(initialSummary) : ""),
    account: extra.account ?? "",
    password: extra.password ?? "",
    totpSecret: extra.totpSecret ?? "",
    showTotp: Boolean(extra.showTotp || extra.totpSecret),
    hideSummary: Boolean(extra.hideSummary),
    showIcon: extra.showIcon ?? true,
    showTitle: extra.showTitle ?? true,
    coverUrl: extra.coverUrl ?? "",
    mediaSide: extra.mediaSide === "left" ? "left" : "right",
    icon: extra.icon ?? defaultIcon,
    noteTone: extra.noteTone ?? (normalized === "account" ? "white" : "green"),
    linkedEntryId: extra.linkedEntryId ?? "",
    metaText: extra.metaText ?? "",
    cardWidth: Number(extra.cardWidth) || 0,
    cardHeight: Number(extra.cardHeight) || 0,
    navCols: extra.navCols ?? 4,
    navItems: Array.isArray(extra.navItems) ? extra.navItems : [
      { id: crypto.randomUUID(), label: "快捷入口 1", icon: "📚", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 2", icon: "💡", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 3", icon: "🎯", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 4", icon: "🔖", url: "", pageId: "" }
    ],
    audioUrl: extra.audioUrl ?? "",
    ...extra,
    cardStyle: normalized
  };
}

function renderCardToolbar(cardId, styleKey, card = null) {
  const styleInfo = CARD_STYLES.find((s) => s.key === styleKey) || CARD_STYLES[0];
  const isWebLink = styleKey === "info" && Boolean(card?.webLink?.url);
  const canRestoreSummary = styleKey === "account" && Boolean(card?.hideSummary);
  const canAddTotp = styleKey === "account" && !card?.showTotp && !String(card?.totpSecret || "").trim();
  return `<div class="kb-card-toolbar" contenteditable="false">
    ${isWebLink ? `<button type="button" class="kb-card-tool-btn" data-kb-card-to-inline="${esc(cardId)}" title="转为行内链接">转为行内链接</button>` : ""}
    ${canRestoreSummary ? `<button type="button" class="kb-card-tool-btn" data-kb-account-restore-summary="${esc(cardId)}" title="恢复简介行">＋ 简介</button>` : ""}
    ${canAddTotp ? `<button type="button" class="kb-card-tool-btn" data-kb-account-add-totp="${esc(cardId)}" title="新增 2FA 密钥与自动验证码识别器">＋ 2FA</button>` : ""}
    <button type="button" class="kb-card-tool-btn" data-kb-card-style-btn="${esc(cardId)}" title="切换卡片样式">${styleInfo.label} ▾</button>
    <button type="button" class="kb-card-tool-btn" data-kb-card-edit-btn="${esc(cardId)}" title="编辑卡片内容">编辑内容</button>
    <button type="button" class="kb-card-tool-btn danger" data-kb-card-del-btn="${esc(cardId)}" title="删除卡片">删除</button>
  </div>`;
}

const TOTP_RING_CIRCUMFERENCE = Number((2 * Math.PI * 6).toFixed(2));

export function renderTotpDisplayHtml(totpResult) {
  if (!totpResult || totpResult.status === "empty") {
    return `<span class="kb-account-totp-placeholder">输入 2FA 密钥后自动生成验证码</span>`;
  }
  if (totpResult.status === "async") {
    return `<span class="kb-account-totp-placeholder">正在计算验证码…</span>`;
  }
  if (totpResult.status !== "ok") {
    const msg = totpResult.reason === "no_subtle_crypto"
      ? "当前非安全上下文，仅支持 SHA-1 2FA 密钥"
      : "密钥格式无法识别（支持 Base32 或 otpauth://）";
    return `<span class="kb-account-totp-invalid">${esc(msg)}</span>`;
  }
  const period = Math.max(1, Number(totpResult.period) || 30);
  const remaining = Math.min(period, Math.max(1, Number(totpResult.remaining) || 1));
  const dashOffset = (TOTP_RING_CIRCUMFERENCE * (1 - remaining / period)).toFixed(2);
  const urgentClass = remaining <= 5 ? " is-urgent" : "";
  return `<span class="kb-account-totp-code" data-kb-totp-code="${esc(totpResult.code)}">${esc(totpResult.formatted || totpResult.code)}</span>
    <span class="kb-account-totp-timer${urgentClass}" title="验证码剩余有效时间">
      <svg class="kb-account-totp-ring" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle class="kb-totp-ring-track" cx="8" cy="8" r="6" />
        <circle class="kb-totp-ring-fill" cx="8" cy="8" r="6" style="stroke-dasharray:${TOTP_RING_CIRCUMFERENCE};stroke-dashoffset:${dashOffset}" />
      </svg>
      <span>${remaining}s</span>
    </span>`;
}

export function createWebLinkInfoCard(linkData, { prevInlineMode = "title" } = {}) {
  const domain = extractDomain(linkData.url) || linkData.url;
  const title = linkData.siteTitle || deriveSiteNameFromDomain(linkData.url);
  const summary = linkData.description || "";
  const coverUrl = safeMediaUrl(linkData.coverImage || "");
  return createCardData("info", {
    title,
    summary,
    titleHtml: esc(title),
    bodyHtml: esc(summary),
    coverUrl,
    mediaSide: "right",
    noteTone: "white",
    icon: "🌐",
    showIcon: true,
    showTitle: true,
    metaText: domain,
    webLink: {
      id: linkData.id || crypto.randomUUID(),
      url: linkData.url,
      displayMode: "card",
      prevInlineMode: prevInlineMode && prevInlineMode !== "card" ? prevInlineMode : (linkData.customText ? "custom" : "title"),
      customText: linkData.customText || "",
      siteTitle: linkData.siteTitle || "",
      description: linkData.description || "",
      favicon: safeMediaUrl(linkData.favicon || ""),
      coverImage: coverUrl
    }
  });
}

function renderResizeHandles(cardId) {
  return `<div class="kb-card-resize-handles" contenteditable="false">${RESIZE_DIRS.map((d) =>
    `<span class="kb-card-handle kb-card-handle-${d}" data-kb-card-resize="${esc(cardId)}" data-dir="${d}" title="拖拽缩放"></span>`
  ).join("")}</div>`;
}

function renderToneDots(card, defaultTone = "green") {
  const activeTone = card.noteTone || defaultTone;
  return Object.entries(NOTE_CARD_TONES).map(([k, t]) =>
    `<button type="button" class="kb-info-qb-dot${activeTone === k ? " active" : ""}" style="background:${t.bg};border-color:${t.border}" data-kb-info-tone="${esc(card.id)}" data-tone="${k}" title="底色：${t.label}"></button>`
  ).join("");
}

function renderInfoQuickBar(card) {
  const showIcon = card.showIcon !== false;
  const showTitle = card.showTitle !== false;
  const hasMedia = Boolean(card.coverUrl);
  const toneDots = renderToneDots(card, "green");
  return `<div class="kb-info-quickbar" contenteditable="false">
    <div class="kb-info-qb-tones">${toneDots}</div>
    <span class="kb-info-qb-sep"></span>
    <button type="button" class="kb-card-tool-btn" data-kb-info-icon-pick="${esc(card.id)}" title="切换图标">${esc(card.icon || "💡")} 图标</button>
    <button type="button" class="kb-card-tool-btn${showIcon ? " is-on" : ""}" data-kb-info-toggle-icon="${esc(card.id)}">${showIcon ? "隐藏图标" : "显示图标"}</button>
    <button type="button" class="kb-card-tool-btn${showTitle ? " is-on" : ""}" data-kb-info-toggle-title="${esc(card.id)}">${showTitle ? "隐藏标题" : "显示标题"}</button>
    <span class="kb-info-qb-sep"></span>
    <button type="button" class="kb-card-tool-btn${hasMedia && card.mediaSide === "left" ? " is-on" : ""}" data-kb-info-media="${esc(card.id)}" data-side="left" title="在左侧添加/切换圆角图片">左图</button>
    <button type="button" class="kb-card-tool-btn${hasMedia && card.mediaSide !== "left" ? " is-on" : ""}" data-kb-info-media="${esc(card.id)}" data-side="right" title="在右侧添加/切换圆角图片">右图</button>
    ${hasMedia ? `<button type="button" class="kb-card-tool-btn danger" data-kb-info-media="${esc(card.id)}" data-side="clear" title="移除图片">去图</button>` : ""}
  </div>`;
}

function renderCardTopbars(card, styleKey, isReadMode, quickbarHtml = "") {
  if (isReadMode) return "";
  return `<div class="kb-card-topbars" contenteditable="false">
    ${quickbarHtml}
    ${renderCardToolbar(card.id, styleKey, card)}
  </div>`;
}

function renderSingleCardMarkup(card, ctx = {}) {
  const style = normalizeCardStyle(card.cardStyle || "info");
  const isReadMode = Boolean(ctx.readMode);
  const linked = card.linkedEntryId ? ctx.resolveLinked?.(card.linkedEntryId) : null;
  const webLink = !linked && card.webLink?.url ? card.webLink : null;
  const webDomain = webLink ? (extractDomain(webLink.url) || webLink.url) : "";
  const title = linked?.title || card.title || (webLink ? (webLink.siteTitle || deriveSiteNameFromDomain(webLink.url)) : "未命名卡片");
  const summary = linked?.summary ?? card.summary ?? (webLink ? (webLink.description || "") : "");
  const coverUrl = safeMediaUrl(linked?.coverUrl || card.coverUrl || webLink?.coverImage || "");
  const isSelected = !isReadMode && ctx.selectedCardId === card.id;
  const selClass = isSelected ? " is-selected" : "";
  const sizeStyle = `${card.cardWidth ? `width:${Number(card.cardWidth)}px;max-width:100%;` : ""}${card.cardHeight ? `min-height:${Number(card.cardHeight)}px;` : ""}`;
  const handles = isReadMode ? "" : renderResizeHandles(card.id);

  if (style === "info") {
    const tone = NOTE_CARD_TONES[card.noteTone] || NOTE_CARD_TONES.green;
    const showIcon = card.showIcon !== false;
    const showTitle = card.showTitle !== false;
    const isStatic = Boolean(linked || webLink || isReadMode);
    const titleHtml = isStatic ? esc(title) : (card.titleHtml ?? (card.title ? esc(card.title) : ""));
    const bodyHtml = webLink
      ? esc(summary || webLink.url)
      : (linked ? esc(summary) : (card.bodyHtml ?? (card.summary ? esc(card.summary) : "")));
    const mediaSide = card.mediaSide === "left" ? "left" : "right";
    const mediaHtml = coverUrl
      ? `<div class="kb-info-media" contenteditable="false"><img src="${esc(coverUrl)}" alt="" loading="lazy" /></div>`
      : "";
    const webFavicon = webLink ? safeMediaUrl(webLink.favicon || "") : "";
    const iconBtn = showIcon
      ? (webLink
        ? `<span class="kb-info-icon kb-info-icon-static" contenteditable="false">${webFavicon ? `<img class="kb-info-web-favicon" src="${esc(webFavicon)}" alt="" loading="lazy" />` : esc(card.icon || "🌐")}</span>`
        : `<button type="button" class="kb-info-icon" contenteditable="false" data-kb-info-icon-pick="${esc(card.id)}" title="点击切换图标">${esc(card.icon || "💡")}</button>`)
      : "";
    const bodyEl = `<div class="kb-card-editable kb-info-body${webLink ? " kb-info-web-desc" : ""}" contenteditable="${isStatic ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="body" data-placeholder="输入正文内容（Enter 换行，选中文字可设置格式）…">${bodyHtml}</div>`;
    const mainInner = showTitle
      ? `<div class="kb-info-head">
          ${iconBtn}
          <div class="kb-card-editable kb-info-title" contenteditable="${isStatic ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="title" data-placeholder="输入标题…">${titleHtml}</div>
        </div>
        ${bodyEl}`
      : (showIcon
        ? `<div class="kb-info-inline-row">${iconBtn}${bodyEl}</div>`
        : bodyEl);
    const crumbHtml = linked?.crumb
      ? `<div class="kb-info-crumb" contenteditable="false">${esc(linked.crumb)}</div>`
      : (webLink ? `<div class="kb-info-crumb kb-info-web-domain" contenteditable="false">${esc(webDomain)}</div>` : "");
    return `<div class="kb-card-unit kb-card-info kb-info-side-${mediaSide}${webLink ? " kb-card-web-link" : ""}${selClass}" data-kb-card-id="${esc(card.id)}" ${webLink ? `data-kb-web-url="${esc(webLink.url)}"` : ""} style="${sizeStyle}background:${tone.bg};border-color:${tone.border};color:${tone.ink}" contenteditable="false">
      ${renderCardTopbars(card, style, isReadMode, renderInfoQuickBar(card))}
      ${handles}
      <div class="kb-info-layout">
        ${mediaSide === "left" ? mediaHtml : ""}
        <div class="kb-info-main">${mainInner}${crumbHtml}</div>
        ${mediaSide === "right" ? mediaHtml : ""}
      </div>
    </div>`;
  }

  if (style === "nav") {
    const cols = Math.min(6, Math.max(3, Number(card.navCols) || 4));
    const items = Array.isArray(card.navItems) ? card.navItems : [];
    return `<div class="kb-card-unit kb-card-nav${selClass}" data-kb-card-id="${esc(card.id)}" style="${sizeStyle}" contenteditable="false">
      ${renderCardTopbars(card, style, isReadMode)}
      ${handles}
      ${card.title ? `<div class="kb-nav-card-head">${esc(card.title)}</div>` : ""}
      <div class="kb-nav-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">
        ${items.map((item) => {
          const iconHtml = item.iconSrc
            ? `<img src="${esc(item.iconSrc)}" alt="" />`
            : `<span>${esc(item.icon || "🔗")}</span>`;
          return `<button type="button" class="kb-nav-item" data-kb-nav-jump data-page-id="${esc(item.pageId || "")}" data-url="${esc(item.url || "")}">
            <span class="kb-nav-icon">${iconHtml}</span>
            <span class="kb-nav-label">${esc(item.label || "入口")}</span>
          </button>`;
        }).join("")}
      </div>
    </div>`;
  }

  if (style === "audio") {
    const cover = coverUrl
      ? `<img src="${esc(coverUrl)}" alt="" />`
      : `<div class="kb-audio-cover-fallback">🎵</div>`;
    return `<div class="kb-card-unit kb-card-audio${selClass}" data-kb-card-id="${esc(card.id)}" style="${sizeStyle}" contenteditable="false">
      ${renderCardTopbars(card, style, isReadMode)}
      ${handles}
      <div class="kb-audio-left">
        ${cover}
        <button type="button" class="kb-audio-play" data-kb-audio-toggle="${esc(card.id)}" aria-label="播放/暂停">▶</button>
      </div>
      <div class="kb-audio-right">
        <div class="kb-audio-title">${esc(title)}</div>
        <div class="kb-audio-controls">
          <input type="range" class="kb-audio-seek" min="0" max="100" value="0" data-kb-audio-seek="${esc(card.id)}" ${card.audioUrl ? "" : "disabled"} />
          <span class="kb-audio-time" data-kb-audio-time="${esc(card.id)}">${card.audioUrl ? "00:00 / 00:00" : "未配置音频"}</span>
        </div>
        ${card.audioUrl ? `<audio preload="metadata" src="${esc(card.audioUrl)}" data-kb-audio-el="${esc(card.id)}"></audio>` : ""}
      </div>
    </div>`;
  }

  if (style === "account") {
    const tone = NOTE_CARD_TONES[card.noteTone] || NOTE_CARD_TONES.white;
    const accountVal = String(card.account || "");
    const passwordVal = String(card.password || "");
    const summaryVal = String(card.summary || "");
    const totpVal = String(card.totpSecret || "");
    const hasTotpRow = Boolean(card.showTotp || totpVal.trim());
    const initialTotp = hasTotpRow ? generateTotpSync(totpVal) : null;
    return `<div class="kb-card-unit kb-card-account${selClass}" data-kb-card-id="${esc(card.id)}" style="${sizeStyle}background:${tone.bg};border-color:${tone.border};color:${tone.ink}" contenteditable="false">
      ${renderCardTopbars(card, style, isReadMode, `<div class="kb-info-quickbar" contenteditable="false"><div class="kb-info-qb-tones">${renderToneDots(card, "white")}</div></div>`)}
      ${handles}
      <div class="kb-account-head">
        <span class="kb-account-icon">${esc(card.icon || "🔐")}</span>
        <div class="kb-card-editable kb-account-title" contenteditable="${isReadMode ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="title" data-placeholder="输入账号名称…">${esc(card.title || "")}</div>
        ${!isReadMode && !hasTotpRow ? `<button type="button" class="kb-account-add-2fa-btn" data-kb-account-add-totp="${esc(card.id)}" title="新增 2FA 密钥与自动验证码识别器">＋ 2FA</button>` : ""}
      </div>
      <div class="kb-account-rows">
        <div class="kb-account-row">
          <span class="kb-account-label">账号</span>
          <div class="kb-card-editable kb-account-value" contenteditable="${isReadMode ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="account" data-placeholder="点击输入账号">${esc(accountVal)}</div>
          <div class="kb-account-actions">
            <button type="button" class="kb-account-copy-btn" data-kb-account-copy="account" data-kb-account-label="账号" data-kb-card-id="${esc(card.id)}">点击复制</button>
          </div>
        </div>
        <div class="kb-account-row">
          <span class="kb-account-label">密码</span>
          <div class="kb-card-editable kb-account-value is-secret" contenteditable="${isReadMode ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="password" data-placeholder="点击输入密码">${esc(passwordVal)}</div>
          <div class="kb-account-actions">
            <button type="button" class="kb-account-copy-btn" data-kb-account-copy="password" data-kb-account-label="密码" data-kb-card-id="${esc(card.id)}">点击复制</button>
          </div>
        </div>
        ${card.hideSummary ? "" : `<div class="kb-account-row">
          <span class="kb-account-label">简介</span>
          <div class="kb-card-editable kb-account-value" contenteditable="${isReadMode ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="summary" data-placeholder="点击输入简介">${esc(summaryVal)}</div>
          <div class="kb-account-actions">
            ${isReadMode ? "" : `<button type="button" class="kb-account-del-btn" data-kb-account-del-summary="${esc(card.id)}" title="删除简介行" aria-label="删除简介行">删除</button>`}
            <button type="button" class="kb-account-copy-btn" data-kb-account-copy="summary" data-kb-account-label="简介" data-kb-card-id="${esc(card.id)}">点击复制</button>
          </div>
        </div>`}
        ${hasTotpRow ? `<div class="kb-account-row kb-account-row-totp">
          <span class="kb-account-label">2FA</span>
          <div class="kb-card-editable kb-account-value is-secret" contenteditable="${isReadMode ? "false" : "true"}" data-kb-card-editable="${esc(card.id)}" data-field="totpSecret" data-placeholder="粘贴 Base32 密钥或 otpauth:// 链接">${esc(totpVal)}</div>
          <div class="kb-account-actions">
            ${isReadMode ? "" : `<button type="button" class="kb-account-del-btn" data-kb-account-del-totp="${esc(card.id)}" title="删除 2FA 行" aria-label="删除 2FA 行">删除</button>`}
            <button type="button" class="kb-account-copy-btn" data-kb-account-copy="totpSecret" data-kb-account-label="2FA 密钥" data-kb-card-id="${esc(card.id)}">点击复制</button>
          </div>
        </div>
        <div class="kb-account-row kb-account-row-totp-code" data-kb-totp-row="${esc(card.id)}">
          <span class="kb-account-label">验证码</span>
          <div class="kb-account-totp-display" data-kb-totp-display="${esc(card.id)}">${renderTotpDisplayHtml(initialTotp)}</div>
          <div class="kb-account-actions">
            <button type="button" class="kb-account-copy-btn" data-kb-account-copy="totpCode" data-kb-account-label="2FA 验证码" data-kb-card-id="${esc(card.id)}">点击复制</button>
          </div>
        </div>` : ""}
      </div>
    </div>`;
  }

  // CoverCard (封面卡)
  const meta = linked?.meta || card.metaText || "封面卡片";
  const coverHtml = coverUrl
    ? `<img src="${esc(coverUrl)}" alt="" />`
    : `<div class="kb-cover-card-placeholder"></div>`;
  const iconHtml = linked?.page
    ? renderPageIconHtml(linked.page, { size: 22, className: "kb-cover-card-icon-inner" })
    : `<span>${esc(card.icon || "✨")}</span>`;
  return `<div class="kb-card-unit kb-card-cover${linked ? " is-linked" : ""}${selClass}" data-kb-card-id="${esc(card.id)}" ${linked ? `data-kb-card-open="${esc(linked.id)}"` : ""} style="${sizeStyle}" contenteditable="false">
    ${renderCardTopbars(card, style, isReadMode)}
    ${handles}
    <div class="kb-cover-card-shell">
      <div class="kb-cover-card-media">${coverHtml}</div>
      <div class="kb-cover-card-body">
        <div class="kb-cover-card-badge">${iconHtml}</div>
        <div class="kb-cover-card-title">${esc(title)}</div>
        <div class="kb-cover-card-summary">${esc(summary || "暂无简介")}</div>
        <div class="kb-cover-card-meta">${esc(meta)}</div>
      </div>
    </div>
  </div>`;
}

export function renderCardBlockMarkup(block, ctx = {}) {
  if (block.type === "cardRow") {
    const cols = Array.isArray(block.columns) ? block.columns : [];
    const ratios = Array.isArray(block.ratios) && block.ratios.length === cols.length
      ? block.ratios
      : cols.map(() => 1 / Math.max(1, cols.length));
    const templateParts = [];
    cols.forEach((_, idx) => {
      templateParts.push(`minmax(0,${(ratios[idx] * 100).toFixed(2)}fr)`);
      if (idx < cols.length - 1) templateParts.push("8px");
    });
    return `<div class="kb-card-row" data-kb-card-row="${esc(block.id)}" style="grid-template-columns:${templateParts.join(" ")}" contenteditable="false">
      ${cols.map((col, idx) => `
        <div class="kb-card-col" data-kb-card-col="${idx}">${renderSingleCardMarkup(col, ctx)}</div>
        ${idx < cols.length - 1 && !ctx.readMode ? `<div class="kb-card-col-resizer" data-kb-card-resizer="${esc(block.id)}" data-col-idx="${idx}" title="拖拽调整列宽比例"></div>` : ""}
      `).join("")}
    </div>`;
  }
  return renderSingleCardMarkup(block, ctx);
}

const MEDIA_UPLOAD_BLOCKED_MSG = "内测阶段暂不支持上传本地图片或音频，请改用外链地址";

export function openCardEditorPopover(card, { allEntries = [], onSave, anchorEl = null, allowMediaUpload = true, showToast = null }) {
  let pop = document.getElementById("kb-picker-popover");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "kb-picker-popover";
    pop.className = "kb-picker-popover";
    pop.hidden = true;
  }
  if (!card) return;

  const draft = JSON.parse(JSON.stringify(card));
  draft.cardStyle = normalizeCardStyle(draft.cardStyle);
  const linkCandidates = allEntries.filter((e) => (e.kind === "knowledge" || e.kind === "notes") && !e.data?.trashedAt).slice(0, 40);

  const renderForm = () => {
    const style = normalizeCardStyle(draft.cardStyle || "info");
    pop.innerHTML = `<form class="kb-card-editor-form" data-kb-ce-form>
      <div class="kb-picker-head">
        <strong>编辑卡片内容</strong>
        <button type="button" class="kb-picker-clear" data-kb-ce-close>关闭</button>
      </div>
      <div class="kb-picker-body">
        <label class="kb-ce-field"><span>标题</span><input type="text" value="${esc(draft.title || "")}" data-kb-ce-title /></label>
        ${style === "account" ? `
          <label class="kb-ce-field"><span>账号</span><input type="text" value="${esc(draft.account || "")}" data-kb-ce-account placeholder="输入账号 / 用户名 / 邮箱" autocomplete="off" /></label>
          <label class="kb-ce-field"><span>密码</span><input type="text" value="${esc(draft.password || "")}" data-kb-ce-password placeholder="输入密码（直接明文展示）" autocomplete="off" /></label>
          <label class="kb-ce-field"><span>2FA 密钥（选填）</span><input type="text" value="${esc(draft.totpSecret || "")}" data-kb-ce-totp placeholder="支持 Base32 密钥或 otpauth:// 链接" autocomplete="off" /></label>
        ` : ""}
        <label class="kb-ce-field"><span>${style === "account" ? "简介" : "简介 / 正文"}</span><textarea rows="2" data-kb-ce-summary placeholder="${style === "account" ? "输入账号用途、备注或简介" : ""}">${esc(draft.summary || "")}</textarea></label>
        <div class="kb-ce-row">
          <label class="kb-ce-field"><span>图标 Emoji</span><input type="text" maxlength="4" value="${esc(draft.icon || (style === "account" ? "🔐" : "💡"))}" data-kb-ce-icon /></label>
          ${style === "account" ? "" : `<label class="kb-ce-field"><span>底部元信息</span><input type="text" value="${esc(draft.metaText || "")}" data-kb-ce-meta placeholder="如：12 篇文档" /></label>`}
        </div>
        ${style === "info" ? `<div class="kb-ce-row">
          <label class="kb-ce-field" style="display:flex;align-items:center;gap:6px"><input type="checkbox" style="width:auto" data-kb-ce-show-icon ${draft.showIcon !== false ? "checked" : ""} /><span>显示图标</span></label>
          <label class="kb-ce-field" style="display:flex;align-items:center;gap:6px"><input type="checkbox" style="width:auto" data-kb-ce-show-title ${draft.showTitle !== false ? "checked" : ""} /><span>显示标题</span></label>
        </div>` : ""}
        ${(style === "info" || style === "account") ? `<div class="kb-ce-field"><span>卡片底色</span><div class="kb-color-swatches">
          ${Object.entries(NOTE_CARD_TONES).map(([k, t]) => `<button type="button" class="kb-color-dot${(draft.noteTone || (style === "account" ? "white" : "green")) === k ? " active" : ""}" style="background:${t.bg};border:1px solid ${t.border}" data-kb-ce-tone="${k}" title="${t.label}"></button>`).join("")}
        </div></div>` : ""}
        ${(style === "cover" || style === "info" || style === "audio") ? `<label class="kb-ce-field"><span>${style === "info" ? (allowMediaUpload ? "圆角配图链接（或上传本地图）" : "圆角配图链接（仅支持外链）") : (allowMediaUpload ? "封面图片链接（或上传本地图）" : "封面图片链接（仅支持外链）")}</span>
          <div style="display:flex;gap:6px">
            <input type="url" value="${esc(draft.coverUrl || "")}" data-kb-ce-cover placeholder="https://..." />
            ${allowMediaUpload
              ? `<label class="button quiet kb-upload-btn">上传<input type="file" accept="image/*" hidden data-kb-ce-cover-file /></label>`
              : `<button type="button" class="button quiet kb-upload-btn is-disabled" data-kb-ce-upload-blocked title="${esc(MEDIA_UPLOAD_BLOCKED_MSG)}">仅外链</button>`}
            ${style === "info" ? `<select style="width:76px" data-kb-ce-mediaside><option value="left"${draft.mediaSide === "left" ? " selected" : ""}>左侧</option><option value="right"${draft.mediaSide !== "left" ? " selected" : ""}>右侧</option></select>` : ""}
          </div>
        </label>` : ""}
        ${(style === "info" || style === "cover") ? `<label class="kb-ce-field"><span>关联站内文档 / 小记（自动同步）</span>
          <select data-kb-ce-link>
            <option value="">不关联（使用自定义内容）</option>
            ${linkCandidates.map((e) => `<option value="${esc(e.id)}"${draft.linkedEntryId === e.id ? " selected" : ""}>[${e.kind === "knowledge" ? "知识库" : "小记"}] ${esc(e.title || "无标题")}</option>`).join("")}
          </select>
        </label>` : ""}
        ${style === "audio" ? `<label class="kb-ce-field"><span>${allowMediaUpload ? "音频链接（或上传本地音频）" : "音频链接（仅支持外链）"}</span>
          <div style="display:flex;gap:6px">
            <input type="url" value="${esc(draft.audioUrl || "")}" data-kb-ce-audio placeholder="https://...mp3" />
            ${allowMediaUpload
              ? `<label class="button quiet kb-upload-btn">上传<input type="file" accept="audio/*" hidden data-kb-ce-audio-file /></label>`
              : `<button type="button" class="button quiet kb-upload-btn is-disabled" data-kb-ce-upload-blocked title="${esc(MEDIA_UPLOAD_BLOCKED_MSG)}">仅外链</button>`}
          </div>
        </label>` : ""}
        ${style === "nav" ? `<div class="kb-ce-field">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span>导航列数（3–6）</span>
            <select style="width:72px" data-kb-ce-navcols>${[3, 4, 5, 6].map((n) => `<option value="${n}"${Number(draft.navCols) === n ? " selected" : ""}>${n} 列</option>`).join("")}</select>
          </div>
          <div class="kb-ce-nav-list">
            ${(draft.navItems || []).map((item, i) => `<div class="kb-ce-nav-row" data-nav-idx="${i}">
              <input type="text" style="width:42px;text-align:center" value="${esc(item.icon || "🔗")}" data-nav-icon="${i}" />
              <input type="text" value="${esc(item.label || "")}" placeholder="名称" data-nav-label="${i}" />
              <input type="text" value="${esc(item.url || "")}" placeholder="网址或留空选页面" data-nav-url="${i}" />
              <button type="button" class="kb-picker-clear" data-nav-del="${i}">×</button>
            </div>`).join("")}
          </div>
          <button type="button" class="button quiet" data-kb-ce-nav-add>＋ 添加快捷入口</button>
        </div>` : ""}
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
          <button type="submit" class="button primary">保存卡片</button>
        </div>
      </div>
    </form>`;
    OverlayStore.openPopover({
      id: "kb-card-editor",
      type: "kb-picker-popover",
      el: pop,
      anchorEl,
      updateIfSame: true,
      closeOnScroll: false,
      positionFn: (el) => {
        el.style.position = "fixed";
        el.style.left = `${Math.max(16, Math.round((window.innerWidth - 400) / 2))}px`;
        el.style.top = `${Math.max(24, Math.round((window.innerHeight - 480) / 2))}px`;
        el.style.right = "auto";
        el.style.bottom = "auto";
      }
    });

    const syncDraftFromInputs = () => {
      const nextTitle = pop.querySelector("[data-kb-ce-title]")?.value ?? draft.title;
      const nextSummary = pop.querySelector("[data-kb-ce-summary]")?.value ?? draft.summary;
      if (nextTitle !== draft.title) draft.titleHtml = esc(nextTitle);
      if (nextSummary !== draft.summary) draft.bodyHtml = esc(nextSummary).replace(/\n/g, "<br>");
      draft.title = nextTitle;
      draft.summary = nextSummary;
      if (style === "account" && nextSummary.trim()) draft.hideSummary = false;
      if (pop.querySelector("[data-kb-ce-account]")) draft.account = pop.querySelector("[data-kb-ce-account]").value;
      if (pop.querySelector("[data-kb-ce-password]")) draft.password = pop.querySelector("[data-kb-ce-password]").value;
      if (pop.querySelector("[data-kb-ce-totp]")) {
        const nextTotp = pop.querySelector("[data-kb-ce-totp]").value.replace(/\u200B/g, "").replace(/\r?\n/g, "").trim();
        draft.totpSecret = nextTotp;
        if (nextTotp) draft.showTotp = true;
      }
      draft.icon = pop.querySelector("[data-kb-ce-icon]")?.value ?? draft.icon;
      draft.metaText = pop.querySelector("[data-kb-ce-meta]")?.value ?? draft.metaText;
      if (pop.querySelector("[data-kb-ce-show-icon]")) draft.showIcon = pop.querySelector("[data-kb-ce-show-icon]").checked;
      if (pop.querySelector("[data-kb-ce-show-title]")) draft.showTitle = pop.querySelector("[data-kb-ce-show-title]").checked;
      if (pop.querySelector("[data-kb-ce-mediaside]")) draft.mediaSide = pop.querySelector("[data-kb-ce-mediaside]").value;
      if (pop.querySelector("[data-kb-ce-cover]")) draft.coverUrl = pop.querySelector("[data-kb-ce-cover]").value;
      if (pop.querySelector("[data-kb-ce-link]")) draft.linkedEntryId = pop.querySelector("[data-kb-ce-link]").value;
      if (pop.querySelector("[data-kb-ce-audio]")) draft.audioUrl = pop.querySelector("[data-kb-ce-audio]").value;
      if (pop.querySelector("[data-kb-ce-navcols]")) draft.navCols = Number(pop.querySelector("[data-kb-ce-navcols]").value);
      (draft.navItems || []).forEach((item, i) => {
        const ic = pop.querySelector(`[data-nav-icon="${i}"]`);
        const lb = pop.querySelector(`[data-nav-label="${i}"]`);
        const ur = pop.querySelector(`[data-nav-url="${i}"]`);
        if (ic) item.icon = ic.value;
        if (lb) item.label = lb.value;
        if (ur) item.url = ur.value;
      });
    };

    pop.querySelector("[data-kb-ce-close]")?.addEventListener("click", () => { OverlayStore.closePopoverIf("kb-card-editor"); });
    pop.querySelectorAll("[data-kb-ce-tone]").forEach((b) => b.addEventListener("click", () => {
      syncDraftFromInputs();
      draft.noteTone = b.dataset.kbCeTone;
      renderForm();
    }));
    pop.querySelectorAll("[data-kb-ce-upload-blocked]").forEach((btn) => btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showToast?.(MEDIA_UPLOAD_BLOCKED_MSG);
    }));
    pop.querySelector("[data-kb-ce-cover-file]")?.addEventListener("change", async (e) => {
      if (!allowMediaUpload) { showToast?.(MEDIA_UPLOAD_BLOCKED_MSG); return; }
      const f = e.target.files?.[0];
      if (!f) return;
      syncDraftFromInputs();
      draft.coverUrl = await compressFileToCoverImage(f);
      renderForm();
    });
    pop.querySelector("[data-kb-ce-audio-file]")?.addEventListener("change", (e) => {
      if (!allowMediaUpload) { showToast?.(MEDIA_UPLOAD_BLOCKED_MSG); return; }
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        syncDraftFromInputs();
        draft.audioUrl = String(reader.result || "");
        if (!draft.title || draft.title === "新建卡片") draft.title = f.name.replace(/\.[^.]+$/, "");
        renderForm();
      };
      reader.readAsDataURL(f);
    });
    pop.querySelector("[data-kb-ce-nav-add]")?.addEventListener("click", () => {
      syncDraftFromInputs();
      draft.navItems.push({ id: crypto.randomUUID(), label: "新入口", icon: "🔗", url: "", pageId: "" });
      renderForm();
    });
    pop.querySelectorAll("[data-nav-del]").forEach((b) => b.addEventListener("click", () => {
      syncDraftFromInputs();
      draft.navItems.splice(Number(b.dataset.navDel), 1);
      renderForm();
    }));
    pop.querySelector("[data-kb-ce-form]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      syncDraftFromInputs();
      if (!allowMediaUpload) {
        const nextCover = String(draft.coverUrl || "").trim();
        const nextAudio = String(draft.audioUrl || "").trim();
        const hasNewDataCover = /^data:/i.test(nextCover) && nextCover !== String(card.coverUrl || "").trim();
        const hasNewDataAudio = /^data:/i.test(nextAudio) && nextAudio !== String(card.audioUrl || "").trim();
        if (hasNewDataCover || hasNewDataAudio) {
          showToast?.(MEDIA_UPLOAD_BLOCKED_MSG);
          return;
        }
      }
      OverlayStore.closePopoverIf("kb-card-editor");
      onSave(draft);
    });
  };
  renderForm();
}
