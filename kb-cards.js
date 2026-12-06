// 知识库卡片式布局组件库：【封面卡 · 便签卡 · 图文卡 · 导航卡 · 音频卡】

import { renderPageIconHtml, compressFileTo64Icon, compressFileToCoverImage } from "./kb-pickers.js?v=knowledge-notion-40";

export const CARD_STYLES = [
  { key: "cover", label: "封面卡", icon: "🖼" },
  { key: "note", label: "便签卡", icon: "🗒" },
  { key: "article", label: "图文卡", icon: "📰" },
  { key: "nav", label: "导航卡", icon: "🧭" },
  { key: "audio", label: "音频卡", icon: "🎵" }
];

export const NOTE_CARD_TONES = {
  green: { label: "浅果绿", bg: "#EDF7ED", border: "#d4e8d4", ink: "#24422a" },
  blue: { label: "浅晴蓝", bg: "#EEF5FC", border: "#cfe2f5", ink: "#1d446b" },
  yellow: { label: "浅暖黄", bg: "#FEF9E7", border: "#f5e4b2", ink: "#5e4918" },
  gray: { label: "浅云灰", bg: "#F5F5F5", border: "#e4e4e2", ink: "#37352f" }
};

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function createCardData(style = "cover", extra = {}) {
  return {
    id: crypto.randomUUID(),
    cardStyle: style,
    title: extra.title ?? "新建卡片",
    summary: extra.summary ?? "点击右上角「编辑内容」自定义卡片信息",
    coverUrl: extra.coverUrl ?? "",
    icon: extra.icon ?? "✨",
    noteTone: extra.noteTone ?? "green",
    linkedEntryId: extra.linkedEntryId ?? "",
    metaText: extra.metaText ?? "",
    navCols: extra.navCols ?? 4,
    navItems: Array.isArray(extra.navItems) ? extra.navItems : [
      { id: crypto.randomUUID(), label: "快捷入口 1", icon: "📚", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 2", icon: "💡", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 3", icon: "🎯", url: "", pageId: "" },
      { id: crypto.randomUUID(), label: "快捷入口 4", icon: "🔖", url: "", pageId: "" }
    ],
    audioUrl: extra.audioUrl ?? "",
    ...extra
  };
}

function renderCardToolbar(cardId, styleKey) {
  const styleInfo = CARD_STYLES.find((s) => s.key === styleKey) || CARD_STYLES[0];
  return `<div class="kb-card-toolbar" contenteditable="false">
    <button type="button" class="kb-card-tool-btn" data-kb-card-style-btn="${esc(cardId)}" title="切换卡片样式">${styleInfo.label} ▾</button>
    <button type="button" class="kb-card-tool-btn" data-kb-card-edit-btn="${esc(cardId)}" title="编辑卡片内容">编辑内容</button>
    <button type="button" class="kb-card-tool-btn danger" data-kb-card-del-btn="${esc(cardId)}" title="删除卡片">删除</button>
  </div>`;
}

function renderSingleCardMarkup(card, ctx = {}) {
  const style = card.cardStyle || "cover";
  const linked = card.linkedEntryId ? ctx.resolveLinked?.(card.linkedEntryId) : null;
  const title = linked?.title || card.title || "未命名卡片";
  const summary = linked?.summary ?? card.summary ?? "";
  const coverUrl = linked?.coverUrl || card.coverUrl || "";
  const toolbar = renderCardToolbar(card.id, style);

  if (style === "note") {
    const tone = NOTE_CARD_TONES[card.noteTone] || NOTE_CARD_TONES.green;
    return `<div class="kb-card-unit kb-card-note" data-kb-card-id="${esc(card.id)}" style="background:${tone.bg};border-color:${tone.border};color:${tone.ink}" contenteditable="false">
      ${toolbar}
      <div class="kb-note-card-title">${esc(card.icon || "🗒")} ${esc(title)}</div>
      <div class="kb-note-card-body">${esc(summary)}</div>
    </div>`;
  }

  if (style === "article") {
    const thumb = coverUrl
      ? `<img src="${esc(coverUrl)}" alt="" />`
      : `<span>${esc(card.icon || "📰")}</span>`;
    const crumb = linked?.crumb || card.metaText || "站内图文卡片";
    return `<div class="kb-card-unit kb-card-article${linked ? " is-linked" : ""}" data-kb-card-id="${esc(card.id)}" ${linked ? `data-kb-card-open="${esc(linked.id)}"` : ""} contenteditable="false">
      ${toolbar}
      <div class="kb-article-thumb">${thumb}</div>
      <div class="kb-article-body">
        <div class="kb-article-title">${esc(title)}</div>
        <div class="kb-article-summary">${esc(summary || "暂无摘要")}</div>
        <div class="kb-article-crumb">${esc(crumb)}</div>
      </div>
    </div>`;
  }

  if (style === "nav") {
    const cols = Math.min(6, Math.max(3, Number(card.navCols) || 4));
    const items = Array.isArray(card.navItems) ? card.navItems : [];
    return `<div class="kb-card-unit kb-card-nav" data-kb-card-id="${esc(card.id)}" contenteditable="false">
      ${toolbar}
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
    return `<div class="kb-card-unit kb-card-audio" data-kb-card-id="${esc(card.id)}" contenteditable="false">
      ${toolbar}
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

  // Default: CoverCard (封面卡)
  const meta = linked?.meta || card.metaText || "封面卡片";
  const coverHtml = coverUrl
    ? `<img src="${esc(coverUrl)}" alt="" />`
    : `<div class="kb-cover-card-placeholder"></div>`;
  const iconHtml = linked?.page
    ? renderPageIconHtml(linked.page, { size: 22, className: "kb-cover-card-icon-inner" })
    : `<span>${esc(card.icon || "✨")}</span>`;
  return `<div class="kb-card-unit kb-card-cover${linked ? " is-linked" : ""}" data-kb-card-id="${esc(card.id)}" ${linked ? `data-kb-card-open="${esc(linked.id)}"` : ""} contenteditable="false">
    ${toolbar}
    <div class="kb-cover-card-media">${coverHtml}</div>
    <div class="kb-cover-card-body">
      <div class="kb-cover-card-badge">${iconHtml}</div>
      <div class="kb-cover-card-title">${esc(title)}</div>
      <div class="kb-cover-card-summary">${esc(summary || "暂无简介")}</div>
      <div class="kb-cover-card-meta">${esc(meta)}</div>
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
        ${idx < cols.length - 1 ? `<div class="kb-card-col-resizer" data-kb-card-resizer="${esc(block.id)}" data-col-idx="${idx}" title="拖拽调整列宽比例"></div>` : ""}
      `).join("")}
    </div>`;
  }
  return renderSingleCardMarkup(block, ctx);
}

export function openCardEditorPopover(card, { allEntries = [], onSave }) {
  const pop = document.querySelector("#kb-picker-popover");
  if (!pop || !card) return;
  pop.style.left = `${Math.max(16, Math.round((window.innerWidth - 400) / 2))}px`;
  pop.style.top = `${Math.max(24, Math.round((window.innerHeight - 460) / 2))}px`;

  const draft = JSON.parse(JSON.stringify(card));
  const linkCandidates = allEntries.filter((e) => (e.kind === "knowledge" || e.kind === "notes") && !e.data?.trashedAt).slice(0, 40);

  const renderForm = () => {
    const style = draft.cardStyle || "cover";
    pop.innerHTML = `<form class="kb-card-editor-form" data-kb-ce-form>
      <div class="kb-picker-head">
        <strong>编辑卡片内容</strong>
        <button type="button" class="kb-picker-clear" data-kb-ce-close>关闭</button>
      </div>
      <div class="kb-picker-body">
        <label class="kb-ce-field"><span>标题</span><input type="text" value="${esc(draft.title || "")}" data-kb-ce-title /></label>
        <label class="kb-ce-field"><span>简介 / 摘要</span><textarea rows="2" data-kb-ce-summary>${esc(draft.summary || "")}</textarea></label>
        <div class="kb-ce-row">
          <label class="kb-ce-field"><span>图标 Emoji</span><input type="text" maxlength="4" value="${esc(draft.icon || "✨")}" data-kb-ce-icon /></label>
          <label class="kb-ce-field"><span>底部元信息</span><input type="text" value="${esc(draft.metaText || "")}" data-kb-ce-meta placeholder="如：12 篇文档" /></label>
        </div>
        ${style === "note" ? `<div class="kb-ce-field"><span>便签配色</span><div class="kb-color-swatches">
          ${Object.entries(NOTE_CARD_TONES).map(([k, t]) => `<button type="button" class="kb-color-dot${draft.noteTone === k ? " active" : ""}" style="background:${t.bg};border:1px solid ${t.border}" data-kb-ce-tone="${k}" title="${t.label}"></button>`).join("")}
        </div></div>` : ""}
        ${(style === "cover" || style === "article" || style === "audio") ? `<label class="kb-ce-field"><span>封面图片链接（或上传本地图）</span>
          <div style="display:flex;gap:6px">
            <input type="url" value="${esc(draft.coverUrl || "")}" data-kb-ce-cover placeholder="https://..." />
            <label class="button quiet kb-upload-btn">上传<input type="file" accept="image/*" hidden data-kb-ce-cover-file /></label>
          </div>
        </label>` : ""}
        ${(style === "article" || style === "cover") ? `<label class="kb-ce-field"><span>关联站内文档 / 小记（自动同步）</span>
          <select data-kb-ce-link>
            <option value="">不关联（使用自定义内容）</option>
            ${linkCandidates.map((e) => `<option value="${esc(e.id)}"${draft.linkedEntryId === e.id ? " selected" : ""}>[${e.kind === "knowledge" ? "知识库" : "小记"}] ${esc(e.title || "无标题")}</option>`).join("")}
          </select>
        </label>` : ""}
        ${style === "audio" ? `<label class="kb-ce-field"><span>音频链接（或上传本地音频）</span>
          <div style="display:flex;gap:6px">
            <input type="url" value="${esc(draft.audioUrl || "")}" data-kb-ce-audio placeholder="https://...mp3" />
            <label class="button quiet kb-upload-btn">上传<input type="file" accept="audio/*" hidden data-kb-ce-audio-file /></label>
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
    pop.hidden = false;

    const syncDraftFromInputs = () => {
      draft.title = pop.querySelector("[data-kb-ce-title]")?.value ?? draft.title;
      draft.summary = pop.querySelector("[data-kb-ce-summary]")?.value ?? draft.summary;
      draft.icon = pop.querySelector("[data-kb-ce-icon]")?.value ?? draft.icon;
      draft.metaText = pop.querySelector("[data-kb-ce-meta]")?.value ?? draft.metaText;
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

    pop.querySelector("[data-kb-ce-close]")?.addEventListener("click", () => { pop.hidden = true; });
    pop.querySelectorAll("[data-kb-ce-tone]").forEach((b) => b.addEventListener("click", () => {
      syncDraftFromInputs();
      draft.noteTone = b.dataset.kbCeTone;
      renderForm();
    }));
    pop.querySelector("[data-kb-ce-cover-file]")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      syncDraftFromInputs();
      draft.coverUrl = await compressFileToCoverImage(f);
      renderForm();
    });
    pop.querySelector("[data-kb-ce-audio-file]")?.addEventListener("change", (e) => {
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
      pop.hidden = true;
      onSave(draft);
    });
  };
  renderForm();
}
