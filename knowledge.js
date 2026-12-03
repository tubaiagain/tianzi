/**
 * 知识库 Notion 风格工作区模块（纯静态 ES Module，零构建依赖）。
 * 所有页面均以 kind === "knowledge" 存入 entries，扩展属性存于 entry.data，
 * 并保持 entry.content 同步为纯文本摘要，以兼容全局搜索、总览卡片与旧版记录。
 */

const KB_SIDEBAR_WIDTH_KEY = "tianzi.kb-sidebar-width.v1";
const KB_SIDEBAR_COLLAPSED_KEY = "tianzi.kb-sidebar-collapsed.v1";
const KB_RECENT_KEY = "tianzi.kb-recent.v1";

const KB_COVERS = {
  "": { label: "无封面", css: "" },
  sage: { label: "青苔微光", css: "linear-gradient(120deg, #dce6d8 0%, #eef2ea 55%, #f7f7f2 100%)" },
  sand: { label: "暖沙晨雾", css: "linear-gradient(120deg, #ede4d5 0%, #f5efe6 60%, #faf8f4 100%)" },
  slate: { label: "远山青黛", css: "linear-gradient(120deg, #d7e0e6 0%, #eaeff2 60%, #f6f8f9 100%)" },
  dusk: { label: "暮色浅紫", css: "linear-gradient(120deg, #e5dce6 0%, #f1ecf2 60%, #f9f7fa 100%)" },
  rose: { label: "陶土暖杏", css: "linear-gradient(120deg, #ecdcd6 0%, #f5ece8 60%, #faf6f4 100%)" }
};

const KB_EMOJIS = ["📄", "💡", "📚", "🧠", "✨", "🌿", "🧭", "📌", "🔖", "🗂️", "🛠️", "🎯"];

const KB_SLASH_COMMANDS = [
  { type: "paragraph", icon: "¶", label: "正文段落", keywords: "text paragraph zhengwen wenben p" },
  { type: "h1", icon: "H1", label: "一级标题", keywords: "h1 heading1 biaoti1 一级标题" },
  { type: "h2", icon: "H2", label: "二级标题", keywords: "h2 heading2 biaoti2 二级标题" },
  { type: "h3", icon: "H3", label: "三级标题", keywords: "h3 heading3 biaoti3 三级标题" },
  { type: "ul", icon: "•", label: "无序列表", keywords: "ul bullet list liebiao wuxu" },
  { type: "ol", icon: "1.", label: "有序列表", keywords: "ol number ordered liebiao youxu" },
  { type: "todo", icon: "☑", label: "待办清单", keywords: "todo checkbox task daiban qingdan" },
  { type: "toggle", icon: "▸", label: "折叠列表", keywords: "toggle collapse zhedie shouqi" },
  { type: "callout", icon: "💡", label: "高亮提示块", keywords: "callout highlight tip tishi gaoliang" },
  { type: "quote", icon: "❝", label: "引用块", keywords: "quote yinyong" },
  { type: "code", icon: "</>", label: "代码块", keywords: "code daima snippet" },
  { type: "table", icon: "▦", label: "轻量表格", keywords: "table biaoge" },
  { type: "image", icon: "🖼", label: "图片", keywords: "image img tupian" },
  { type: "divider", icon: "―", label: "分割线", keywords: "divider hr line fengexian" }
];

const kbState = {
  activePageId: "",
  showHome: false,
  selectedTag: "",
  mobileTab: "editor", // "tree" | "editor"
  collapsedNodes: new Set(),
  favoritesOpen: true,
  backlinksOpen: false,
  tagsOpen: false,
  sidebarCollapsed: localStorage.getItem(KB_SIDEBAR_COLLAPSED_KEY) === "true",
  sidebarWidth: Math.min(420, Math.max(200, Number(localStorage.getItem(KB_SIDEBAR_WIDTH_KEY) || 240))),
  saveTimer: 0,
  slash: null, // { blockId, query, activeIndex }
  linkPicker: null, // { blockId, query, activeIndex }
  cmdPaletteOpen: false,
  cmdQuery: "",
  cmdIndex: 0
};

let kbCtx = null;

export function setKnowledgeContext(ctx) {
  kbCtx = ctx;
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function createBlock(type = "paragraph", extra = {}) {
  return {
    id: crypto.randomUUID(),
    type,
    html: "",
    text: "",
    checked: false,
    open: true,
    emoji: "💡",
    lang: "text",
    rows: [["列 1", "列 2"], ["", ""]],
    url: "",
    indent: 0,
    ...extra
  };
}

/**
 * 将历史纯文本知识库条目无损转换为块数组。
 */
export function ensureKnowledgeBlocks(entry) {
  if (Array.isArray(entry?.data?.blocks) && entry.data.blocks.length) {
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
  return blocks.map((block) => {
    if (block.type === "divider") return "---";
    if (block.type === "code") return block.text || "";
    if (block.type === "table") return (block.rows || []).map((row) => row.join(" | ")).join("\n");
    if (block.type === "image") return block.text || "[图片]";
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

function knowledgePages({ includeTrashed = false } = {}) {
  return kbCtx.getEntries()
    .filter((entry) => entry.kind === "knowledge" && (includeTrashed || !entry.data?.trashedAt));
}

function trashedKnowledgePages() {
  return kbCtx.getEntries()
    .filter((entry) => entry.kind === "knowledge" && Boolean(entry.data?.trashedAt))
    .sort((a, b) => new Date(b.data.trashedAt) - new Date(a.data.trashedAt));
}

function findPage(id) {
  return knowledgePages({ includeTrashed: true }).find((entry) => entry.id === id) || null;
}

function childrenOf(parentId = "") {
  const all = knowledgePages();
  const validIds = new Set(all.map((p) => p.id));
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

function recordRecentPage(id) {
  if (!id) return;
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(KB_RECENT_KEY) || "[]"); } catch { recent = []; }
  recent = [id, ...recent.filter((item) => item !== id)].slice(0, 12);
  localStorage.setItem(KB_RECENT_KEY, JSON.stringify(recent));
}

function getRecentPages(limit = 6) {
  let recentIds = [];
  try { recentIds = JSON.parse(localStorage.getItem(KB_RECENT_KEY) || "[]"); } catch { recentIds = []; }
  const pages = knowledgePages();
  const byId = new Map(pages.map((p) => [p.id, p]));
  const result = recentIds.map((id) => byId.get(id)).filter(Boolean);
  for (const p of [...pages].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))) {
    if (result.length >= limit) break;
    if (!result.some((item) => item.id === p.id)) result.push(p);
  }
  return result.slice(0, limit);
}

function allKnowledgeTags() {
  const counts = new Map();
  for (const page of knowledgePages()) {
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

let kbSaveQueue = Promise.resolve();

function savePage(entry, { immediate = false } = {}) {
  entry.updatedAt = new Date().toISOString();
  entry.content = blocksToPlainText(ensureKnowledgeBlocks(entry));
  const list = kbCtx.getEntries();
  const idx = list.findIndex((item) => item.id === entry.id);
  if (idx >= 0 && list[idx] !== entry) list[idx] = entry;
  kbCtx.markPendingSync?.(entry.id);
  kbCtx.persistLocal();
  const enqueueSave = () => {
    const snapshot = JSON.parse(JSON.stringify(entry));
    kbSaveQueue = kbSaveQueue.then(() => kbCtx.saveRemote(snapshot)).catch(() => false);
  };
  clearTimeout(kbState.saveTimer);
  if (immediate) {
    enqueueSave();
  } else {
    kbState.saveTimer = window.setTimeout(enqueueSave, 550);
  }
}

export async function createKnowledgePage({ parentId = "", title = "无标题页面", emoji = "📄", blocks = null, focusTitle = true } = {}) {
  const now = new Date().toISOString();
  const siblings = childrenOf(parentId);
  const entry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title,
    content: "",
    tags: [],
    data: {
      parentId,
      sortOrder: siblings.length,
      emoji,
      cover: "",
      favorite: false,
      font: "sans",
      fullWidth: false,
      blocks: blocks || [createBlock("paragraph")]
    },
    createdAt: now,
    updatedAt: now
  };
  entry.content = blocksToPlainText(entry.data.blocks);
  kbCtx.getEntries().unshift(entry);
  kbState.activePageId = entry.id;
  kbState.showHome = false;
  kbState.mobileTab = "editor";
  if (parentId) kbState.collapsedNodes.delete(parentId);
  recordRecentPage(entry.id);
  kbCtx.markPendingSync?.(entry.id);
  kbCtx.persistLocal();
  kbCtx.render();
  const snapshot = JSON.parse(JSON.stringify(entry));
  kbSaveQueue = kbSaveQueue.then(() => kbCtx.saveRemote(snapshot)).catch(() => false);
  if (focusTitle) {
    const titleInput = document.querySelector("#kb-page-title");
    titleInput?.focus();
    titleInput?.select?.();
  }
  return entry;
}

export function openKnowledgePage(id) {
  if (!findPage(id)) return;
  kbState.activePageId = id;
  kbState.showHome = false;
  kbState.mobileTab = "editor";
  recordRecentPage(id);
  kbCtx.render();
}

export function openKnowledgeTrash() {
  renderKnowledgeTrashModal();
  kbCtx.showModal("kb-trash-modal");
}

function renderTreeNodes(parentId = "", depth = 0) {
  const nodes = childrenOf(parentId);
  if (!nodes.length) return "";
  return nodes.map((page) => {
    const kids = childrenOf(page.id);
    const hasKids = kids.length > 0;
    const collapsed = kbState.collapsedNodes.has(page.id);
    const active = !kbState.showHome && kbState.activePageId === page.id;
    const emoji = page.data?.emoji || "📄";
    return `<div class="kb-tree-branch" data-kb-branch="${esc(page.id)}">
      <div class="kb-tree-row${active ? " active" : ""}" style="padding-left:${8 + depth * 14}px" draggable="true" data-kb-node="${esc(page.id)}">
        <button type="button" class="kb-tree-toggle${hasKids ? "" : " is-empty"}${collapsed ? " is-collapsed" : ""}" data-kb-toggle="${esc(page.id)}" aria-label="折叠/展开">${hasKids ? "▾" : "·"}</button>
        <button type="button" class="kb-tree-link" data-kb-open="${esc(page.id)}"><span class="kb-tree-emoji">${esc(emoji)}</span><span class="kb-tree-title">${esc(page.title || "无标题页面")}</span></button>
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
  const favs = knowledgePages().filter((p) => p.data?.favorite);
  if (!favs.length) return "";
  return `<div class="kb-side-section">
    <button type="button" class="kb-side-heading" data-kb-toggle-favs><span>${kbState.favoritesOpen ? "▾" : "▸"} 收藏</span><small>${favs.length}</small></button>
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

function renderDashboard() {
  const recent = getRecentPages(6);
  const tagFiltered = kbState.selectedTag
    ? knowledgePages().filter((p) => (p.tags || []).includes(kbState.selectedTag))
    : null;
  const list = tagFiltered || recent;
  const heading = tagFiltered ? `标签：${esc(kbState.selectedTag)}` : "最近访问";
  return `<div class="kb-dashboard">
    <div class="kb-dashboard-head">
      <div><h2>${heading}</h2><p>${tagFiltered ? `共 ${list.length} 篇相关页面` : "最近打开或编辑的知识页面"}</p></div>
      <div class="kb-dashboard-actions">
        ${tagFiltered ? `<button type="button" class="button quiet" data-kb-clear-tag>清除筛选</button>` : ""}
        <button type="button" class="button primary" data-kb-new-root>＋ 快速新建</button>
      </div>
    </div>
    ${list.length ? `<div class="kb-recent-grid">${list.map((page) => `<button type="button" class="kb-recent-card" data-kb-open="${esc(page.id)}">
      <div class="kb-recent-cover" style="${page.data?.cover && KB_COVERS[page.data.cover]?.css ? `background:${KB_COVERS[page.data.cover].css}` : ""}"></div>
      <div class="kb-recent-body">
        <div class="kb-recent-title"><span>${esc(page.data?.emoji || "📄")}</span><strong>${esc(page.title || "无标题页面")}</strong></div>
        <p>${esc(blocksToPlainText(ensureKnowledgeBlocks(page)).slice(0, 90) || "空白页面")}</p>
        <small>${kbCtx.shortDate(page.updatedAt)}</small>
      </div>
    </button>`).join("")}</div>` : `<div class="empty-state"><div class="empty-illustration">▤</div><h3>还没有知识页面</h3><p>像 Notion 一样用块级结构沉淀你的思考，支持无限嵌套与双向链接。</p><button type="button" class="button primary" data-kb-new-root>创建第一篇页面 <span>↗</span></button></div>`}
  </div>`;
}

function renderBlockMarkup(block, index, blocks) {
  const indentStyle = block.indent ? `style="margin-left:${Math.min(4, block.indent) * 24}px"` : "";
  const placeholderMap = {
    h1: "一级标题",
    h2: "二级标题",
    h3: "三级标题",
    quote: "输入引用内容…",
    callout: "输入提示重点…",
    toggle: "折叠标题…",
    paragraph: index === 0 ? "输入正文，输入 / 呼出指令，[[ 关联页面…" : "输入内容，或输入 /"
  };
  let body = "";
  if (block.type === "divider") {
    body = `<div class="kb-divider-line" tabindex="0" data-kb-block-focus="${esc(block.id)}"></div>`;
  } else if (block.type === "code") {
    body = `<div class="kb-code-block">
      <div class="kb-code-head">
        <select class="kb-code-lang" data-kb-code-lang="${esc(block.id)}" aria-label="代码语言">
          ${["text", "javascript", "typescript", "python", "html", "css", "sql", "json", "bash"].map((l) => `<option value="${l}"${block.lang === l ? " selected" : ""}>${l}</option>`).join("")}
        </select>
        <button type="button" class="kb-code-copy" data-kb-code-copy="${esc(block.id)}">复制</button>
      </div>
      <textarea class="kb-code-input" data-kb-code-input="${esc(block.id)}" rows="${Math.max(2, (block.text || "").split("\n").length)}" placeholder="输入代码…">${esc(block.text || "")}</textarea>
    </div>`;
  } else if (block.type === "table") {
    const rows = Array.isArray(block.rows) && block.rows.length ? block.rows : [["列 1", "列 2"], ["", ""]];
    body = `<div class="kb-table-wrap">
      <table class="kb-table">
        <tbody>
          ${rows.map((row, rIdx) => `<tr>${row.map((cell, cIdx) => `<td contenteditable="true" class="${rIdx === 0 ? "is-header" : ""}" data-kb-cell="${esc(block.id)}" data-row="${rIdx}" data-col="${cIdx}">${esc(cell)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
      <div class="kb-table-controls">
        <button type="button" data-kb-table-op="add-row" data-block-id="${esc(block.id)}">＋ 行</button>
        <button type="button" data-kb-table-op="add-col" data-block-id="${esc(block.id)}">＋ 列</button>
        <button type="button" data-kb-table-op="del-row" data-block-id="${esc(block.id)}">－ 行</button>
        <button type="button" data-kb-table-op="del-col" data-block-id="${esc(block.id)}">－ 列</button>
      </div>
    </div>`;
  } else if (block.type === "image") {
    body = `<div class="kb-image-block">
      ${block.url ? `<img src="${esc(block.url)}" alt="${esc(block.text || "图片")}" loading="lazy" />` : `<div class="kb-image-empty"><input type="url" class="kb-image-url-input" data-kb-image-url="${esc(block.id)}" placeholder="粘贴图片链接 (https://...) 或直接在编辑器粘贴截图" /><button type="button" class="button quiet" data-kb-image-apply="${esc(block.id)}">嵌入</button></div>`}
      ${block.url ? `<input type="text" class="kb-image-caption" data-kb-image-caption="${esc(block.id)}" value="${esc(block.text || "")}" placeholder="添加图片说明（可选）" />` : ""}
    </div>`;
  } else if (block.type === "todo") {
    body = `<div class="kb-todo-row${block.checked ? " is-checked" : ""}">
      <button type="button" class="kb-todo-check" data-kb-todo-toggle="${esc(block.id)}" aria-label="完成待办">${block.checked ? "✓" : ""}</button>
      <div class="kb-editable" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.paragraph}">${block.html || ""}</div>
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
      <span class="kb-list-marker">${marker}</span>
      <div class="kb-editable" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.paragraph}">${block.html || ""}</div>
    </div>`;
  } else if (block.type === "toggle") {
    body = `<div class="kb-toggle-block${block.open !== false ? " is-open" : ""}">
      <div class="kb-toggle-head">
        <button type="button" class="kb-toggle-btn" data-kb-toggle-block="${esc(block.id)}">${block.open !== false ? "▾" : "▸"}</button>
        <div class="kb-editable kb-toggle-title" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.toggle}">${block.html || ""}</div>
      </div>
      ${block.open !== false ? `<textarea class="kb-toggle-detail" data-kb-toggle-detail="${esc(block.id)}" rows="2" placeholder="输入折叠内容…">${esc(block.text || "")}</textarea>` : ""}
    </div>`;
  } else if (block.type === "callout") {
    body = `<div class="kb-callout-block">
      <button type="button" class="kb-callout-emoji" data-kb-callout-emoji="${esc(block.id)}" title="切换图标">${esc(block.emoji || "💡")}</button>
      <div class="kb-editable" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.callout}">${block.html || ""}</div>
    </div>`;
  } else if (block.type === "quote") {
    body = `<blockquote class="kb-quote-block"><div class="kb-editable" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap.quote}">${block.html || ""}</div></blockquote>`;
  } else {
    const cls = ["h1", "h2", "h3"].includes(block.type) ? `kb-heading-${block.type}` : "kb-paragraph";
    body = `<div class="kb-editable ${cls}" contenteditable="true" data-kb-editable="${esc(block.id)}" data-placeholder="${placeholderMap[block.type] || placeholderMap.paragraph}">${block.html || ""}</div>`;
  }

  return `<div class="kb-block" data-kb-block="${esc(block.id)}" data-block-type="${esc(block.type)}" ${indentStyle}>
    <div class="kb-block-gutter">
      <button type="button" class="kb-gutter-btn" data-kb-insert-below="${esc(block.id)}" title="在下方插入块">＋</button>
      <button type="button" class="kb-gutter-btn kb-drag-handle" draggable="true" data-kb-block-menu="${esc(block.id)}" title="拖动排序或点击打开块菜单">⋮⋮</button>
    </div>
    <div class="kb-block-content">${body}</div>
  </div>`;
}

function renderMiniToc(blocks) {
  const headings = blocks
    .map((b) => ({ id: b.id, type: b.type, title: stripHtmlText(b.html || b.text || "") }))
    .filter((b) => ["h1", "h2", "h3"].includes(b.type) && b.title);
  if (!headings.length) return "";
  return `<aside class="kb-mini-toc" aria-label="页面大纲">
    <div class="kb-toc-bars">${headings.map((h) => `<span class="kb-toc-bar kb-toc-${h.type}"></span>`).join("")}</div>
    <div class="kb-toc-card">
      <div class="kb-toc-title">目录</div>
      ${headings.map((h) => `<button type="button" class="kb-toc-link kb-toc-${h.type}" data-kb-toc-jump="${esc(h.id)}">${esc(h.title)}</button>`).join("")}
    </div>
  </aside>`;
}

function renderEditor(page) {
  const blocks = ensureKnowledgeBlocks(page);
  const breadcrumbs = getBreadcrumbs(page);
  const fontClass = `kb-font-${page.data?.font || "sans"}`;
  const widthClass = page.data?.fullWidth ? "is-full-width" : "";
  const coverCss = page.data?.cover && KB_COVERS[page.data.cover]?.css ? KB_COVERS[page.data.cover].css : "";
  const backlinks = getBacklinks(page.id);
  const tags = page.tags || [];

  return `<div class="kb-editor-shell ${fontClass} ${widthClass}">
    <div class="kb-topbar">
      <div class="kb-topbar-left">
        ${kbState.sidebarCollapsed ? `<button type="button" class="kb-top-btn" data-kb-expand-sidebar title="展开知识库目录 (Cmd/Ctrl+\\)">☰</button>` : ""}
        <nav class="kb-breadcrumbs" aria-label="页面路径">
          <button type="button" data-kb-go-home>知识库</button>
          ${breadcrumbs.map((item) => `<span>/</span><button type="button" data-kb-open="${esc(item.id)}">${esc(item.data?.emoji || "📄")} ${esc(item.title || "无标题页面")}</button>`).join("")}
        </nav>
      </div>
      <div class="kb-topbar-right">
        <span class="kb-sync-pill" title="已同步到本地与云端">已保存 · ${kbCtx.shortDate(page.updatedAt)}</span>
        <button type="button" class="kb-top-btn${page.data?.favorite ? " is-starred" : ""}" data-kb-toggle-fav="${esc(page.id)}" title="收藏星标">${page.data?.favorite ? "★" : "☆"}</button>
        <div class="kb-page-menu-wrap">
          <button type="button" class="kb-top-btn" data-kb-page-menu-toggle aria-expanded="false" title="页面设置">···</button>
          <div class="kb-popover-menu" id="kb-page-menu" hidden>
            <div class="kb-menu-label">字体风格</div>
            <div class="kb-font-switch">
              ${[["sans", "默认"], ["serif", "衬线"], ["mono", "等宽"]].map(([key, label]) => `<button type="button" class="${(page.data?.font || "sans") === key ? "active" : ""}" data-kb-set-font="${key}">${label}</button>`).join("")}
            </div>
            <button type="button" class="kb-menu-item" data-kb-toggle-width><span>全宽模式</span><small>${page.data?.fullWidth ? "开" : "关"}</small></button>
            <button type="button" class="kb-menu-item" data-kb-add-child="${esc(page.id)}"><span>新建子页面</span></button>
            <button type="button" class="kb-menu-item" data-kb-duplicate-page="${esc(page.id)}"><span>复制页面</span></button>
            <button type="button" class="kb-menu-item danger" data-kb-trash-page="${esc(page.id)}"><span>移入回收站</span></button>
          </div>
        </div>
      </div>
    </div>

    <div class="kb-canvas-scroll" id="kb-canvas-scroll">
      ${coverCss ? `<div class="kb-cover-banner" style="background:${coverCss}"><button type="button" class="kb-cover-change" data-kb-cycle-cover="${esc(page.id)}">更换封面</button></div>` : ""}
      <div class="kb-canvas-inner">
        <div class="kb-page-header">
          <div class="kb-header-hover-tools">
            <button type="button" data-kb-cycle-emoji="${esc(page.id)}">添加/切换图标</button>
            <button type="button" data-kb-cycle-cover="${esc(page.id)}">${coverCss ? "切换封面" : "添加封面"}</button>
            <button type="button" data-kb-focus-tag-input>添加标签</button>
          </div>
          <div class="kb-title-row">
            ${page.data?.emoji ? `<button type="button" class="kb-page-emoji" data-kb-cycle-emoji="${esc(page.id)}" title="点击切换图标">${esc(page.data.emoji)}</button>` : ""}
            <input id="kb-page-title" class="kb-page-title" value="${esc(page.title || "")}" maxlength="120" placeholder="无标题页面" />
          </div>
          <div class="kb-page-meta-row">
            <div class="kb-page-tags">
              ${tags.map((tag) => `<span class="kb-page-tag">${esc(tag)}<button type="button" data-kb-remove-tag="${esc(tag)}" aria-label="移除标签">×</button></span>`).join("")}
              <input type="text" id="kb-tag-add-input" class="kb-tag-add-input" maxlength="24" placeholder="＋ 标签" />
            </div>
            <small class="kb-page-dates">更新于 ${kbCtx.formatFullDate(page.updatedAt)}</small>
          </div>
        </div>

        <div class="kb-blocks" id="kb-blocks">
          ${blocks.map((block, index) => renderBlockMarkup(block, index, blocks)).join("")}
        </div>

        <div class="kb-canvas-tail" data-kb-append-end title="点击在末尾继续书写"></div>

        ${backlinks.length ? `<section class="kb-backlinks">
          <button type="button" class="kb-backlinks-toggle" data-kb-toggle-backlinks>${kbState.backlinksOpen ? "▾" : "▸"} 反向链接（${backlinks.length}）</button>
          ${kbState.backlinksOpen ? `<div class="kb-backlinks-list">${backlinks.map((item) => `<button type="button" data-kb-open="${esc(item.id)}">${esc(item.data?.emoji || "📄")} ${esc(item.title || "无标题页面")}</button>`).join("")}</div>` : ""}
        </section>` : ""}
      </div>
      ${renderMiniToc(blocks)}
      <div class="kb-floating-menu" id="kb-slash-menu" hidden></div>
      <div class="kb-floating-menu" id="kb-link-menu" hidden></div>
      <div class="kb-floating-menu" id="kb-block-menu" hidden></div>
    </div>
  </div>`;
}

export function renderKnowledgeWorkspace() {
  const pages = knowledgePages();
  if (kbState.selectedTag) kbState.showHome = true;
  let activePage = kbState.activePageId ? findPage(kbState.activePageId) : null;
  if (activePage?.data?.trashedAt) activePage = null;
  if (!kbState.showHome && !activePage && pages.length) {
    activePage = getRecentPages(1)[0] || pages[0];
    kbState.activePageId = activePage.id;
  }
  if (!activePage && !kbState.showHome) kbState.showHome = true;
  window.__tianziKbActivePageId = kbState.showHome ? "" : (activePage?.id || "");

  const trashCount = trashedKnowledgePages().length;
  const treeHtml = renderTreeNodes("");

  return `<div class="kb-workspace${kbState.sidebarCollapsed ? " is-collapsed" : ""}" id="kb-workspace" data-kb-mobile-tab="${kbState.mobileTab}" style="--kb-sidebar-width:${kbState.sidebarWidth}px">
    <div class="kb-mobile-tabs">
      <button type="button" class="${kbState.mobileTab === "tree" ? "active" : ""}" data-kb-mobile-switch="tree">目录</button>
      <button type="button" class="${kbState.mobileTab === "editor" ? "active" : ""}" data-kb-mobile-switch="editor">正文</button>
    </div>
    <aside class="kb-sidebar" id="kb-sidebar">
      <div class="kb-side-top">
        <button type="button" class="kb-side-btn" data-kb-open-cmd><span>⌕ 快速搜索</span><kbd>⌘K</kbd></button>
        <button type="button" class="kb-side-btn${kbState.showHome && !kbState.selectedTag ? " active" : ""}" data-kb-go-home><span>⌂ 主页 / 最近访问</span></button>
      </div>
      <div class="kb-side-scroll">
        ${renderFavoritesSection()}
        ${renderTagFilterSection()}
        <div class="kb-side-section">
          <div class="kb-side-heading"><span>页面目录</span><button type="button" class="kb-side-add-inline" data-kb-new-root title="新建根页面">＋</button></div>
          <div class="kb-tree" id="kb-tree">${treeHtml || `<div class="kb-tree-empty">暂无页面</div>`}</div>
        </div>
      </div>
      <div class="kb-side-bottom">
        <button type="button" class="kb-side-new-btn" data-kb-new-root>＋ 新建页面</button>
        <div class="kb-side-foot-row">
          <button type="button" class="kb-side-foot-btn" data-kb-open-trash>⌫ 回收站${trashCount ? ` (${trashCount})` : ""}</button>
          <button type="button" class="kb-side-foot-btn" data-kb-collapse-sidebar title="收起目录 (Cmd/Ctrl+\\)">⇤ 收起</button>
        </div>
      </div>
    </aside>
    <div class="kb-resizer" id="kb-resizer" title="拖拽调整侧栏宽度"></div>
    <main class="kb-main">
      ${kbState.showHome || !activePage ? renderDashboard() : renderEditor(activePage)}
    </main>
    <div class="kb-bubble-bar" id="kb-bubble-bar" hidden>
      <button type="button" data-kb-format="bold" title="加粗"><b>B</b></button>
      <button type="button" data-kb-format="italic" title="斜体"><i>I</i></button>
      <button type="button" data-kb-format="underline" title="下划线"><u>U</u></button>
      <button type="button" data-kb-format="strikeThrough" title="删除线"><s>S</s></button>
      <button type="button" data-kb-format="code" title="行内代码"><code>&lt;/&gt;</code></button>
      <button type="button" data-kb-format="link" title="插入链接">🔗</button>
      <button type="button" data-kb-format="highlight" title="高亮底纹">🖍</button>
    </div>
    <div class="kb-floating-menu" id="kb-node-menu" hidden></div>
  </div>`;
}

function renderKnowledgeTrashModal() {
  const list = trashedKnowledgePages();
  const container = document.querySelector("#kb-trash-list");
  const emptyBtn = document.querySelector("#kb-trash-empty-btn");
  if (!container) return;
  document.querySelector("#kb-trash-subtitle").textContent = list.length ? `共 ${list.length} 篇已删除页面` : "知识库回收站";
  emptyBtn.hidden = !list.length;
  if (!list.length) {
    container.innerHTML = `<div class="note-trash-empty">回收站是空的。</div>`;
    return;
  }
  container.innerHTML = list.map((page) => `<article class="note-history-item">
    <div class="note-history-head">
      <span class="note-history-badge">${esc(page.data?.emoji || "📄")} ${esc(page.title || "无标题页面")}<small>${kbCtx.formatFullDate(page.data.trashedAt)}</small></span>
      <div class="note-trash-actions">
        <button type="button" class="note-history-restore" data-kb-trash-restore="${esc(page.id)}">恢复</button>
        <button type="button" class="note-card-action danger" data-kb-trash-purge="${esc(page.id)}">彻底删除</button>
      </div>
    </div>
  </article>`).join("");
  container.querySelectorAll("[data-kb-trash-restore]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const page = findPage(btn.dataset.kbTrashRestore);
      if (!page) return;
      const nextData = { ...(page.data || {}) };
      delete nextData.trashedAt;
      page.data = nextData;
      savePage(page, { immediate: true });
      renderKnowledgeTrashModal();
      kbCtx.render();
      kbCtx.showToast("页面已恢复");
    });
  });
  container.querySelectorAll("[data-kb-trash-purge]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.kbTrashPurge;
      kbCtx.markPendingDelete?.(id);
      kbCtx.setEntries(kbCtx.getEntries().filter((e) => e.id !== id));
      kbCtx.persistLocal();
      renderKnowledgeTrashModal();
      kbCtx.render();
      await kbCtx.deleteRemote(id);
      kbCtx.showToast("页面已彻底删除");
    });
  });
}

function trashKnowledgePage(id) {
  const page = findPage(id);
  if (!page) return;
  const now = new Date().toISOString();
  page.data = { ...(page.data || {}), trashedAt: now };
  savePage(page, { immediate: true });
  if (kbState.activePageId === id) {
    const next = knowledgePages()[0];
    kbState.activePageId = next?.id || "";
    if (!next) kbState.showHome = true;
  }
  kbCtx.render();
  kbCtx.showToast("已移入知识库回收站");
}

function duplicateKnowledgePage(id) {
  const src = findPage(id);
  if (!src) return;
  const blocks = ensureKnowledgeBlocks(src).map((b) => ({ ...b, id: crypto.randomUUID() }));
  void createKnowledgePage({
    parentId: src.data?.parentId || "",
    title: `${src.title || "无标题页面"} (副本)`,
    emoji: src.data?.emoji || "📄",
    blocks,
    focusTitle: false
  });
  kbCtx.showToast("已复制页面");
}

function focusBlockElement(blockId, toEnd = true) {
  const el = document.querySelector(`[data-kb-editable="${CSS.escape(blockId)}"], [data-kb-code-input="${CSS.escape(blockId)}"]`);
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
  const canvas = document.querySelector("#kb-canvas-scroll");
  if (!canvas || !anchorEl) return;
  const canvasRect = canvas.getBoundingClientRect();
  const rect = anchorEl.getBoundingClientRect();
  const maxLeft = Math.max(12, canvas.clientWidth - 220);
  const left = Math.max(12, Math.min(maxLeft, rect.left - canvasRect.left + offsetX));
  const top = rect.bottom - canvasRect.top + canvas.scrollTop + 4;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

function renderSlashMenu(blockId) {
  const menu = document.querySelector("#kb-slash-menu");
  if (!menu) return;
  if (!kbState.slash) { menu.hidden = true; return; }
  const q = kbState.slash.query.toLowerCase();
  const matches = KB_SLASH_COMMANDS.filter((cmd) => !q || cmd.label.toLowerCase().includes(q) || cmd.keywords.toLowerCase().includes(q));
  if (!matches.length) { menu.hidden = true; return; }
  kbState.slash.matches = matches;
  kbState.slash.activeIndex = Math.min(kbState.slash.activeIndex, matches.length - 1);
  const blockEl = document.querySelector(`[data-kb-block="${CSS.escape(blockId)}"] .kb-block-content`);
  positionAnchoredMenu(menu, blockEl, 0);
  menu.innerHTML = matches.map((cmd, idx) => `<button type="button" class="kb-float-item${idx === kbState.slash.activeIndex ? " active" : ""}" data-kb-slash-pick="${cmd.type}"><span>${esc(cmd.icon)}</span><b>${esc(cmd.label)}</b></button>`).join("");
  menu.hidden = false;
  menu.querySelectorAll("[data-kb-slash-pick]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => { e.preventDefault(); applySlashCommand(btn.dataset.kbSlashPick); });
  });
}

function applySlashCommand(type) {
  const page = findPage(kbState.activePageId);
  if (!page || !kbState.slash) return;
  const blocks = ensureKnowledgeBlocks(page);
  const block = blocks.find((b) => b.id === kbState.slash.blockId);
  if (!block) return;
  block.type = type;
  block.html = "";
  block.text = "";
  kbState.slash = null;
  const menu = document.querySelector("#kb-slash-menu");
  if (menu) menu.hidden = true;
  savePage(page);
  rerenderBlocksOnly(page);
  focusBlockElement(block.id);
}

function renderLinkMenu(blockId) {
  const menu = document.querySelector("#kb-link-menu");
  if (!menu) return;
  if (!kbState.linkPicker) { menu.hidden = true; return; }
  const q = kbState.linkPicker.query.toLowerCase();
  const matches = knowledgePages().filter((p) => (p.title || "无标题页面").toLowerCase().includes(q)).slice(0, 8);
  if (!matches.length) { menu.hidden = true; return; }
  kbState.linkPicker.matches = matches;
  kbState.linkPicker.activeIndex = Math.min(kbState.linkPicker.activeIndex, matches.length - 1);
  const blockEl = document.querySelector(`[data-kb-block="${CSS.escape(blockId)}"] .kb-block-content`);
  positionAnchoredMenu(menu, blockEl, 0);
  menu.innerHTML = matches.map((p, idx) => `<button type="button" class="kb-float-item${idx === kbState.linkPicker.activeIndex ? " active" : ""}" data-kb-link-pick="${esc(p.id)}"><span>${esc(p.data?.emoji || "📄")}</span><b>${esc(p.title || "无标题页面")}</b></button>`).join("");
  menu.hidden = false;
  menu.querySelectorAll("[data-kb-link-pick]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => { e.preventDefault(); insertWikiLink(btn.dataset.kbLinkPick); });
  });
}

function insertWikiLink(targetId) {
  const page = findPage(kbState.activePageId);
  const target = findPage(targetId);
  if (!page || !target || !kbState.linkPicker) return;
  const blocks = ensureKnowledgeBlocks(page);
  const block = blocks.find((b) => b.id === kbState.linkPicker.blockId);
  const editable = document.querySelector(`[data-kb-editable="${CSS.escape(kbState.linkPicker.blockId)}"]`);
  if (!block || !editable) return;
  const rawHtml = editable.innerHTML;
  const cleaned = rawHtml.replace(/(?:\[\[[^\]]*|@[^@\s<]*)$/, "");
  const linkHtml = `<a href="#kb-${esc(target.id)}" class="kb-inline-link" data-kb-link="${esc(target.id)}">${esc(target.data?.emoji || "📄")} ${esc(target.title || "无标题页面")}</a>&nbsp;`;
  block.html = sanitizeInlineHtml(cleaned + linkHtml);
  block.text = stripHtmlText(block.html);
  kbState.linkPicker = null;
  const menu = document.querySelector("#kb-link-menu");
  if (menu) menu.hidden = true;
  editable.innerHTML = block.html;
  savePage(page);
  focusBlockElement(block.id, true);
}

function openBlockActionMenu(blockId, anchorEl) {
  const menu = document.querySelector("#kb-block-menu");
  if (!menu) return;
  positionAnchoredMenu(menu, anchorEl, 0);
  menu.innerHTML = `
    <button type="button" class="kb-menu-item" data-kb-bact="duplicate">复制块 (⌘D)</button>
    <button type="button" class="kb-menu-item" data-kb-bact="up">上移 (Alt+↑)</button>
    <button type="button" class="kb-menu-item" data-kb-bact="down">下移 (Alt+↓)</button>
    <div class="kb-menu-label">转换为</div>
    ${[["paragraph", "正文"], ["h1", "一级标题"], ["h2", "二级标题"], ["todo", "待办清单"], ["callout", "提示块"], ["quote", "引用块"]].map(([t, l]) => `<button type="button" class="kb-menu-item" data-kb-bact="type:${t}">${l}</button>`).join("")}
    <button type="button" class="kb-menu-item danger" data-kb-bact="delete">删除块</button>
  `;
  menu.hidden = false;
  menu.querySelectorAll("[data-kb-bact]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.hidden = true;
      const act = btn.dataset.kbBact;
      const page = findPage(kbState.activePageId);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);
      const idx = blocks.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      if (act === "delete") {
        if (blocks.length === 1) blocks[0] = createBlock("paragraph");
        else blocks.splice(idx, 1);
      } else if (act === "duplicate") {
        const copy = { ...blocks[idx], id: crypto.randomUUID() };
        blocks.splice(idx + 1, 0, copy);
      } else if (act === "up" && idx > 0) {
        [blocks[idx - 1], blocks[idx]] = [blocks[idx], blocks[idx - 1]];
      } else if (act === "down" && idx < blocks.length - 1) {
        [blocks[idx], blocks[idx + 1]] = [blocks[idx + 1], blocks[idx]];
      } else if (act.startsWith("type:")) {
        blocks[idx].type = act.slice(5);
      }
      savePage(page);
      rerenderBlocksOnly(page);
    });
  });
}

function updateBubbleMenu() {
  const bar = document.querySelector("#kb-bubble-bar");
  if (!bar) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) { bar.hidden = true; return; }
  const anchorEl = sel.anchorNode?.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode?.parentElement;
  if (!anchorEl?.closest?.("[data-kb-editable]")) { bar.hidden = true; return; }
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  if (!rect || (!rect.width && !rect.height)) { bar.hidden = true; return; }
  bar.style.left = `${Math.max(12, Math.min(window.innerWidth - 260, rect.left + rect.width / 2 - 120))}px`;
  bar.style.top = `${Math.max(12, rect.top - 42)}px`;
  bar.hidden = false;
}

export function openCommandPalette() {
  const modal = document.querySelector("#kb-cmd-modal");
  if (!modal) return;
  kbState.cmdPaletteOpen = true;
  kbState.cmdQuery = "";
  kbState.cmdIndex = 0;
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
  const pages = q
    ? knowledgePages().filter((p) => `${p.title} ${p.content} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q)).slice(0, 12)
    : getRecentPages(8);
  if (!pages.length) {
    container.innerHTML = `<div class="note-trash-empty">没有找到匹配的知识页面。</div>`;
    return;
  }
  kbState.cmdIndex = Math.min(kbState.cmdIndex, pages.length - 1);
  container.innerHTML = pages.map((page, idx) => `<button type="button" class="kb-cmd-item${idx === kbState.cmdIndex ? " active" : ""}" data-kb-cmd-pick="${esc(page.id)}">
    <span>${esc(page.data?.emoji || "📄")}</span>
    <div><strong>${esc(page.title || "无标题页面")}</strong><small>${esc((page.content || "").slice(0, 60) || "空白页面")}</small></div>
  </button>`).join("");
  container.querySelectorAll("[data-kb-cmd-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kbCtx.closeModal("kb-cmd-modal");
      kbCtx.setView("knowledge");
      openKnowledgePage(btn.dataset.kbCmdPick);
    });
  });
}

let globalKbBound = false;

export function bindKnowledgeWorkspace() {
  const workspace = document.querySelector("#kb-workspace");
  if (!workspace) return;

  if (!globalKbBound) {
    globalKbBound = true;
    document.addEventListener("selectionchange", updateBubbleMenu);
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#kb-slash-menu")) { const m = document.querySelector("#kb-slash-menu"); if (m) m.hidden = true; kbState.slash = null; }
      if (!event.target.closest("#kb-link-menu")) { const m = document.querySelector("#kb-link-menu"); if (m) m.hidden = true; kbState.linkPicker = null; }
      if (!event.target.closest("#kb-block-menu") && !event.target.closest("[data-kb-block-menu]")) { const m = document.querySelector("#kb-block-menu"); if (m) m.hidden = true; }
      if (!event.target.closest("#kb-node-menu") && !event.target.closest("[data-kb-node-menu]")) { const m = document.querySelector("#kb-node-menu"); if (m) m.hidden = true; }
      if (!event.target.closest(".kb-page-menu-wrap")) { const m = document.querySelector("#kb-page-menu"); if (m) m.hidden = true; }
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

    const serializeBlockFragment = (block, innerHtmlOverride = null) => {
      const inner = innerHtmlOverride !== null ? sanitizeInlineHtml(innerHtmlOverride) : sanitizeInlineHtml(block.html || "");
      const indentAttr = block.indent ? ` data-indent="${Math.min(4, block.indent)}"` : "";
      if (block.type === "h1" || block.type === "h2" || block.type === "h3") {
        return `<${block.type} data-kb-type="${block.type}"${indentAttr}>${inner}</${block.type}>`;
      }
      if (block.type === "ul") return `<ul data-kb-type="ul"${indentAttr}><li>${inner}</li></ul>`;
      if (block.type === "ol") return `<ol data-kb-type="ol"${indentAttr}><li>${inner}</li></ol>`;
      if (block.type === "todo") return `<ul data-kb-type="todo" data-checked="${block.checked ? "true" : "false"}"${indentAttr}><li>${inner}</li></ul>`;
      if (block.type === "quote") return `<blockquote data-kb-type="quote"${indentAttr}>${inner}</blockquote>`;
      if (block.type === "callout") return `<div data-kb-type="callout" data-emoji="${esc(block.emoji || "💡")}"${indentAttr}>${inner}</div>`;
      if (block.type === "toggle") return `<div data-kb-type="toggle"${indentAttr}>${inner}</div>`;
      if (block.type === "code") return `<pre data-kb-type="code" data-lang="${esc(block.lang || "text")}"><code>${esc(block.text || "")}</code></pre>`;
      if (block.type === "table") {
        const rows = Array.isArray(block.rows) && block.rows.length ? block.rows : [["列 1", "列 2"], ["", ""]];
        return `<table data-kb-type="table"><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      }
      if (block.type === "divider") return `<hr data-kb-type="divider">`;
      if (block.type === "image") return block.url ? `<img data-kb-type="image" src="${esc(block.url)}" alt="${esc(block.text || "")}">` : "";
      return `<p data-kb-type="paragraph"${indentAttr}>${inner}</p>`;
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
      const page = findPage(kbState.activePageId);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);
      blocksRoot._kbRestoreEditable?.();
      blocksRoot.querySelectorAll("[data-kb-editable]").forEach((node) => { node.contentEditable = "true"; });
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
          if (target) focusBlockElement(target.id, false);
        } else {
          blocks[0] = createBlock("paragraph");
          window.getSelection()?.removeAllRanges();
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(blocks[0].id, false);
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
        if (target) focusBlockElement(target.id, false);
        return;
      } else {
        blocks[lo].html = sanitizeInlineHtml(cleanPrefix + cleanSuffix);
        blocks[lo].text = stripHtmlText(blocks[lo].html);
        blocks.splice(lo + 1, hi - lo);
      }
      window.getSelection()?.removeAllRanges();
      savePage(page);
      rerenderBlocksOnly(page);
      const nextLoEl = document.querySelector(`#kb-blocks [data-kb-editable="${CSS.escape(blocks[lo].id)}"]`);
      if (nextLoEl && cleanPrefix && cleanSuffix) {
        nextLoEl.innerHTML = `${cleanPrefix}<span data-kb-caret></span>${cleanSuffix}`;
        nextLoEl.focus();
        placeCaretAtMarker(nextLoEl);
      } else {
        focusBlockElement(blocks[lo].id, Boolean(cleanPrefix && !cleanSuffix));
      }
    };

    const isNativeTextControl = (node) => Boolean(node?.closest?.("input, textarea, select, [data-kb-code-input], [data-kb-table-cell], [data-kb-toggle-detail]"));
    let cutEventHandled = false;

    document.addEventListener("copy", (event) => {
      const blocksRoot = document.querySelector("#kb-blocks");
      if (!blocksRoot) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (!blocksRoot.contains(range.commonAncestorContainer)) return;
      if (isNativeTextControl(document.activeElement) || isNativeTextControl(range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)) return;
      const page = findPage(kbState.activePageId);
      if (!page) return;
      const payload = serializeKbSelection(range, blocksRoot, ensureKnowledgeBlocks(page));
      if (!payload) return;
      event.preventDefault();
      event.clipboardData?.setData("text/html", payload.html);
      event.clipboardData?.setData("text/plain", payload.text);
    });

    document.addEventListener("cut", (event) => {
      const blocksRoot = document.querySelector("#kb-blocks");
      if (!blocksRoot) return;
      const sel = window.getSelection();
      const activeEditable = document.activeElement?.closest?.("#kb-blocks [data-kb-editable]");
      const hasRange = Boolean(sel && sel.rangeCount && blocksRoot.contains(sel.getRangeAt(0).commonAncestorContainer));
      if (!activeEditable && !hasRange) return;
      if (isNativeTextControl(document.activeElement)) return;
      const page = findPage(kbState.activePageId);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);

      if (sel && !sel.isCollapsed && hasRange) {
        const range = sel.getRangeAt(0);
        const payload = serializeKbSelection(range, blocksRoot, blocks);
        if (!payload) return;
        event.preventDefault();
        cutEventHandled = true;
        event.clipboardData?.setData("text/html", payload.html);
        event.clipboardData?.setData("text/plain", payload.text);
        deleteKbSelection(range, blocksRoot);
        return;
      }

      if (activeEditable) {
        const blockId = activeEditable.dataset.kbEditable;
        const idx = blocks.findIndex((b) => b.id === blockId);
        if (idx < 0) return;
        event.preventDefault();
        cutEventHandled = true;
        const block = blocks[idx];
        const html = `<div data-kb-clipboard="1">${serializeBlockFragment(block, activeEditable.innerHTML)}</div>`;
        const text = (activeEditable.textContent || "").replace(/\u200B/g, "");
        event.clipboardData?.setData("text/html", html);
        event.clipboardData?.setData("text/plain", text);
        if (blocks.length > 1) {
          blocks.splice(idx, 1);
          savePage(page);
          rerenderBlocksOnly(page);
          const target = blocks[Math.min(idx, blocks.length - 1)];
          if (target) focusBlockElement(target.id, false);
        } else {
          blocks[0].html = "";
          blocks[0].text = "";
          activeEditable.innerHTML = "";
          savePage(page);
          focusBlockElement(blocks[0].id, false);
        }
        kbCtx.showToast("已剪切当前块");
      }
    });

    document.addEventListener("paste", (event) => {
      const blocksRoot = document.querySelector("#kb-blocks");
      if (!blocksRoot) return;
      const targetNode = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
      if (isNativeTextControl(targetNode) || isNativeTextControl(document.activeElement)) return;
      let el = targetNode?.closest?.("#kb-blocks [data-kb-editable]") || document.activeElement?.closest?.("#kb-blocks [data-kb-editable]");
      const sel0 = window.getSelection();
      const hasCrossSel = Boolean(sel0 && !sel0.isCollapsed && sel0.rangeCount && blocksRoot.contains(sel0.getRangeAt(0).commonAncestorContainer));
      if (!el && hasCrossSel) {
        deleteKbSelection(sel0.getRangeAt(0), blocksRoot);
        el = document.activeElement?.closest?.("#kb-blocks [data-kb-editable]") || blocksRoot.querySelector("[data-kb-editable]");
      }
      if (!el) return;
      const page = findPage(kbState.activePageId);
      if (!page) return;
      const blocks = ensureKnowledgeBlocks(page);
      const blockId = el.dataset.kbEditable;
      const block = blocks.find((b) => b.id === blockId);
      if (!block) return;

      const items = [...(event.clipboardData?.items || [])];
      const htmlData = event.clipboardData?.getData("text/html") || "";
      const plainData = event.clipboardData?.getData("text/plain") || "";
      const imgItem = items.find((item) => item.type.startsWith("image/"));
      const isPureImagePaste = Boolean(imgItem && !plainData.trim() && (!htmlData || /^(\s|<meta[^>]*>|<!--[^>]*-->|<img\b[^>]*>|<\/?(html|body)>)+$/i.test(htmlData)));
      if (isPureImagePaste) {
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

      let parsed = null;
      if (htmlData) {
        parsed = parseClipboardHtmlToBlocks(htmlData);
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
      focusBlockElement(lastInsertedId, true);
    });

    document.addEventListener("keydown", (event) => {
      const blocksRoot = document.querySelector("#kb-blocks");
      if (!blocksRoot) return;
      const sel = window.getSelection();

      // 快捷键 Cmd/Ctrl + A 选中当前知识库页面的全部块文本
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        if (isNativeTextControl(document.activeElement)) return;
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

      // 剪切快捷键 Cmd/Ctrl + X（若原生 cut 事件因跨块 contentEditable=false 未触发，则走兜底富文本剪切）
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "x") {
        const activeEditable = document.activeElement?.closest?.("#kb-blocks [data-kb-editable]");
        const selInBlocks = Boolean(sel && sel.rangeCount && blocksRoot.contains(sel.getRangeAt(0).commonAncestorContainer));
        if (!activeEditable && !selInBlocks) return;
        if (isNativeTextControl(document.activeElement)) return;
        cutEventHandled = false;
        const rangeSnapshot = sel && !sel.isCollapsed && selInBlocks ? sel.getRangeAt(0).cloneRange() : null;
        setTimeout(() => {
          if (cutEventHandled) return;
          const page = findPage(kbState.activePageId);
          if (!page) return;
          const blocks = ensureKnowledgeBlocks(page);
          if (rangeSnapshot) {
            const payload = serializeKbSelection(rangeSnapshot, blocksRoot, blocks);
            if (payload) void writeRichClipboard(payload);
            deleteKbSelection(rangeSnapshot, blocksRoot);
          }
        }, 0);
        return;
      }

      if (event.key !== "Backspace" && event.key !== "Delete") return;
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (!blocksRoot.contains(range.commonAncestorContainer)) return;
      if (isNativeTextControl(document.activeElement)) return;
      event.preventDefault();
      deleteKbSelection(range, blocksRoot);
    });

    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        if (!document.querySelector("#kb-workspace")) return;
        event.preventDefault();
        kbState.sidebarCollapsed = !kbState.sidebarCollapsed;
        localStorage.setItem(KB_SIDEBAR_COLLAPSED_KEY, String(kbState.sidebarCollapsed));
        kbCtx.render();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n" && document.querySelector("#kb-workspace")) {
        event.preventDefault();
        void createKnowledgePage();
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
      else if (event.key === "Enter") { event.preventDefault(); items[kbState.cmdIndex]?.click(); }
    });
    document.querySelector("#kb-trash-empty-btn")?.addEventListener("click", async () => {
      const list = trashedKnowledgePages();
      if (!list.length) return;
      const ids = new Set(list.map((p) => p.id));
      ids.forEach((id) => kbCtx.markPendingDelete?.(id));
      kbCtx.setEntries(kbCtx.getEntries().filter((e) => !ids.has(e.id)));
      kbCtx.persistLocal();
      renderKnowledgeTrashModal();
      kbCtx.render();
      for (const id of ids) await kbCtx.deleteRemote(id);
      kbCtx.showToast("知识库回收站已清空");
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

  // Sidebar actions
  workspace.querySelectorAll("[data-kb-open-cmd]").forEach((btn) => btn.addEventListener("click", openCommandPalette));
  workspace.querySelectorAll("[data-kb-go-home]").forEach((btn) => btn.addEventListener("click", () => { kbState.showHome = true; kbState.selectedTag = ""; kbState.mobileTab = "editor"; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-new-root]").forEach((btn) => btn.addEventListener("click", () => { void createKnowledgePage(); }));
  workspace.querySelectorAll("[data-kb-open-trash]").forEach((btn) => btn.addEventListener("click", openKnowledgeTrash));
  workspace.querySelectorAll("[data-kb-collapse-sidebar]").forEach((btn) => btn.addEventListener("click", () => { kbState.sidebarCollapsed = true; localStorage.setItem(KB_SIDEBAR_COLLAPSED_KEY, "true"); kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-expand-sidebar]").forEach((btn) => btn.addEventListener("click", () => { kbState.sidebarCollapsed = false; localStorage.setItem(KB_SIDEBAR_COLLAPSED_KEY, "false"); kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-toggle-favs]").forEach((btn) => btn.addEventListener("click", () => { kbState.favoritesOpen = !kbState.favoritesOpen; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-toggle-tags]").forEach((btn) => btn.addEventListener("click", () => { kbState.tagsOpen = !kbState.tagsOpen; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-filter-tag]").forEach((btn) => btn.addEventListener("click", () => { kbState.selectedTag = kbState.selectedTag === btn.dataset.kbFilterTag ? "" : btn.dataset.kbFilterTag; kbState.showHome = true; kbState.mobileTab = "editor"; kbCtx.render(); }));
  workspace.querySelectorAll("[data-kb-clear-tag]").forEach((btn) => btn.addEventListener("click", () => { kbState.selectedTag = ""; kbCtx.render(); }));

  // Tree nodes & drag-nest
  workspace.querySelectorAll("[data-kb-open]").forEach((btn) => btn.addEventListener("click", () => openKnowledgePage(btn.dataset.kbOpen)));
  workspace.querySelectorAll("[data-kb-toggle]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = btn.dataset.kbToggle;
    if (kbState.collapsedNodes.has(id)) kbState.collapsedNodes.delete(id);
    else kbState.collapsedNodes.add(id);
    kbCtx.render();
  }));
  workspace.querySelectorAll("[data-kb-add-child]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    void createKnowledgePage({ parentId: btn.dataset.kbAddChild });
  }));
  workspace.querySelectorAll("[data-kb-node-menu]").forEach((btn) => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = btn.dataset.kbNodeMenu;
    const menu = document.querySelector("#kb-node-menu");
    if (!menu) return;
    const rect = btn.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(window.innerWidth - 170, rect.left))}px`;
    menu.style.top = `${Math.min(window.innerHeight - 160, rect.bottom + 4)}px`;
    menu.innerHTML = `
      <button type="button" class="kb-menu-item" data-kb-nm="duplicate">复制页面</button>
      <button type="button" class="kb-menu-item danger" data-kb-nm="trash">移入回收站</button>
    `;
    menu.hidden = false;
    menu.querySelectorAll("[data-kb-nm]").forEach((item) => {
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        menu.hidden = true;
        if (item.dataset.kbNm === "duplicate") duplicateKnowledgePage(id);
        else trashKnowledgePage(id);
      });
    });
  }));

  let draggedPageId = "";
  workspace.querySelectorAll("[data-kb-node]").forEach((row) => {
    row.addEventListener("dragstart", (e) => {
      draggedPageId = row.dataset.kbNode;
      e.dataTransfer.setData("text/plain", draggedPageId);
      row.classList.add("is-dragging");
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("is-dragging");
      workspace.querySelectorAll(".kb-drop-inside, .kb-drop-before").forEach((el) => el.classList.remove("kb-drop-inside", "kb-drop-before"));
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
      const source = findPage(draggedPageId);
      const target = findPage(targetId);
      if (!source || !target || source.id === target.id || isDescendant(target.id, source.id)) return;
      const nestInside = row.classList.contains("kb-drop-inside");
      row.classList.remove("kb-drop-inside", "kb-drop-before");
      if (nestInside) {
        source.data = { ...(source.data || {}), parentId: target.id, sortOrder: childrenOf(target.id).length };
        kbState.collapsedNodes.delete(target.id);
      } else {
        const parentId = target.data?.parentId || "";
        source.data = { ...(source.data || {}), parentId, sortOrder: Number(target.data?.sortOrder ?? 0) - 0.5 };
      }
      savePage(source, { immediate: true });
      kbCtx.render();
    });
  });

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

  // Page editor bindings
  const page = findPage(kbState.activePageId);
  if (!page || kbState.showHome) return;
  const blocks = ensureKnowledgeBlocks(page);
  page.data = { ...(page.data || {}), blocks };

  workspace.querySelector("[data-kb-toggle-fav]")?.addEventListener("click", () => {
    page.data = { ...(page.data || {}), favorite: !page.data?.favorite };
    savePage(page, { immediate: true });
    kbCtx.render();
  });
  workspace.querySelector("[data-kb-page-menu-toggle]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.querySelector("#kb-page-menu");
    if (!menu) return;
    menu.hidden = !menu.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!menu.hidden));
  });
  workspace.querySelectorAll("[data-kb-set-font]").forEach((btn) => btn.addEventListener("click", () => {
    page.data = { ...(page.data || {}), font: btn.dataset.kbSetFont };
    savePage(page, { immediate: true });
    kbCtx.render();
  }));
  workspace.querySelector("[data-kb-toggle-width]")?.addEventListener("click", () => {
    page.data = { ...(page.data || {}), fullWidth: !page.data?.fullWidth };
    savePage(page, { immediate: true });
    kbCtx.render();
  });
  workspace.querySelector("[data-kb-duplicate-page]")?.addEventListener("click", () => duplicateKnowledgePage(page.id));
  workspace.querySelector("[data-kb-trash-page]")?.addEventListener("click", () => trashKnowledgePage(page.id));
  workspace.querySelector("[data-kb-toggle-backlinks]")?.addEventListener("click", () => { kbState.backlinksOpen = !kbState.backlinksOpen; kbCtx.render(); });

  workspace.querySelectorAll("[data-kb-cycle-emoji]").forEach((btn) => btn.addEventListener("click", () => {
    const idx = KB_EMOJIS.indexOf(page.data?.emoji || "");
    page.data = { ...(page.data || {}), emoji: KB_EMOJIS[(idx + 1) % KB_EMOJIS.length] };
    savePage(page, { immediate: true });
    kbCtx.render();
  }));
  workspace.querySelectorAll("[data-kb-cycle-cover]").forEach((btn) => btn.addEventListener("click", () => {
    const keys = Object.keys(KB_COVERS);
    const idx = keys.indexOf(page.data?.cover || "");
    page.data = { ...(page.data || {}), cover: keys[(idx + 1) % keys.length] };
    savePage(page, { immediate: true });
    kbCtx.render();
  }));
  workspace.querySelector("[data-kb-focus-tag-input]")?.addEventListener("click", () => {
    document.querySelector("#kb-tag-add-input")?.focus();
  });

  const titleInput = workspace.querySelector("#kb-page-title");
  titleInput?.addEventListener("input", () => {
    page.title = titleInput.value;
    const nodeTitle = workspace.querySelector(`[data-kb-open="${CSS.escape(page.id)}"] .kb-tree-title`);
    if (nodeTitle) nodeTitle.textContent = page.title || "无标题页面";
    savePage(page);
  });
  titleInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      let firstBlock = blocks[0];
      const canFocusFirst = firstBlock && document.querySelector(`[data-kb-editable="${CSS.escape(firstBlock.id)}"], [data-kb-code-input="${CSS.escape(firstBlock.id)}"]`);
      if (!canFocusFirst) {
        firstBlock = createBlock("paragraph");
        blocks.unshift(firstBlock);
        savePage(page);
        rerenderBlocksOnly(page);
      }
      focusBlockElement(firstBlock.id, false);
    }
  });

  const tagInput = workspace.querySelector("#kb-tag-add-input");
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
  workspace.querySelectorAll("[data-kb-remove-tag]").forEach((btn) => btn.addEventListener("click", () => {
    page.tags = (page.tags || []).filter((t) => t !== btn.dataset.kbRemoveTag);
    savePage(page, { immediate: true });
    kbCtx.render();
  }));

  attachBlocksRuntime(workspace, page, blocks);

  // Bubble formatting bar
  workspace.querySelectorAll("[data-kb-format]").forEach((btn) => {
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
      const activeEditable = document.activeElement?.closest?.("[data-kb-editable]");
      activeEditable?.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });

  // Mini TOC jump
  workspace.querySelectorAll("[data-kb-toc-jump]").forEach((btn) => btn.addEventListener("click", () => {
    const target = workspace.querySelector(`[data-kb-block="${CSS.escape(btn.dataset.kbTocJump)}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
  }));
}

function rerenderBlocksOnly(page) {
  const workspace = document.querySelector("#kb-workspace");
  const blocksRoot = document.querySelector("#kb-blocks");
  if (!workspace || !blocksRoot || !page) { kbCtx.render(); return; }
  const blocks = ensureKnowledgeBlocks(page);
  blocksRoot.innerHTML = blocks.map((block, index) => renderBlockMarkup(block, index, blocks)).join("");
  bindBlocksScope(blocksRoot, page, blocks, workspace);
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

function parseClipboardHtmlToBlocks(html = "") {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.body;
  if (!root) return { isMultiBlock: false, inlineHtml: "" };
  const isKbClipboard = Boolean(root.querySelector("[data-kb-clipboard]"));
  const inlineWrapper = root.children.length === 1 && root.firstElementChild?.hasAttribute("data-kb-inline")
    ? root.firstElementChild
    : null;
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
        parsedBlocks.push(createBlock("toggle", { html: inner, text: stripHtmlText(inner), indent }));
        return;
      }
      if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4" || tag === "H5" || tag === "H6") {
        flushInline();
        const type = tag === "H1" ? "h1" : (tag === "H2" ? "h2" : "h3");
        const inner = sanitizeInlineHtml(node.innerHTML);
        parsedBlocks.push(createBlock(type, { html: inner, text: stripHtmlText(inner), indent }));
        return;
      }
      if (tag === "UL" || tag === "OL") {
        flushInline();
        const listType = kbType === "todo" ? "todo" : (tag === "OL" ? "ol" : "ul");
        const checked = node.getAttribute("data-checked") === "true";
        const items = [...node.children].filter((c) => c.tagName === "LI");
        items.forEach((li) => {
          const inner = sanitizeInlineHtml(li.innerHTML);
          parsedBlocks.push(createBlock(listType, { html: inner, text: stripHtmlText(inner), checked, indent }));
        });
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
        parsedBlocks.push(createBlock("image", { url: node.getAttribute("src"), text: node.getAttribute("alt") || "" }));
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
    return { isMultiBlock: false, inlineHtml: parsedBlocks[0].html || "" };
  }
  if (!parsedBlocks.length) {
    return { isMultiBlock: false, inlineHtml: sanitizeInlineHtml(html) };
  }
  return { isMultiBlock: true, blocks: parsedBlocks };
}

function bindBlocksScope(scopeRoot, page, blocks, workspace, { singleRow = null } = {}) {
  const root = singleRow || scopeRoot;

  // Editable blocks
  root.querySelectorAll("[data-kb-editable]").forEach((el) => {
    const blockId = el.dataset.kbEditable;
    const block = blocks.find((b) => b.id === blockId);
    if (!block) return;

    el.addEventListener("click", (e) => {
      const link = e.target.closest("[data-kb-link]");
      if (link) {
        e.preventDefault();
        openKnowledgePage(link.dataset.kbLink);
      }
    });

    el.addEventListener("input", () => {
      const plain = (el.textContent || "").replace(/\u200B/g, "");
      // Markdown shortcuts at start of paragraph (works on empty line or in front of existing text)
      if (block.type === "paragraph") {
        const mdMap = [
          [/^#\s/, "h1"],
          [/^##\s/, "h2"],
          [/^###\s/, "h3"],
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
        if (e.key === "Escape") { kbState.slash = null; renderSlashMenu(blockId); return; }
      }
      // Wiki link menu navigation
      if (kbState.linkPicker?.blockId === blockId && kbState.linkPicker.matches?.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); kbState.linkPicker.activeIndex = (kbState.linkPicker.activeIndex + 1) % kbState.linkPicker.matches.length; renderLinkMenu(blockId); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); kbState.linkPicker.activeIndex = (kbState.linkPicker.activeIndex - 1 + kbState.linkPicker.matches.length) % kbState.linkPicker.matches.length; renderLinkMenu(blockId); return; }
        if (e.key === "Enter") { e.preventDefault(); insertWikiLink(kbState.linkPicker.matches[kbState.linkPicker.activeIndex].id); return; }
        if (e.key === "Escape") { kbState.linkPicker = null; renderLinkMenu(blockId); return; }
      }

      const sel = window.getSelection();
      const hasRangeSelection = Boolean(sel && !sel.isCollapsed && sel.rangeCount);
      if ((e.key === "Backspace" || e.key === "Delete") && hasRangeSelection) {
        const range = sel.getRangeAt(0);
        if (el.contains(range.startContainer) && el.contains(range.endContainer)) {
          e.preventDefault();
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
          indent: isList ? (block.indent || 0) : 0
        });
        blocks.splice(idx + 1, 0, nextBlock);
        savePage(page);
        const currentRow = el.closest("[data-kb-block]");
        if (currentRow && nextBlock.type !== "ol") {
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
        if (block.type !== "paragraph" && !stripHtmlText(el.innerHTML)) {
          e.preventDefault();
          block.type = "paragraph";
          block.indent = 0;
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
        } else if (idx === 0 && blocks.length > 1 && !stripHtmlText(el.innerHTML)) {
          e.preventDefault();
          blocks.splice(0, 1);
          savePage(page);
          el.closest("[data-kb-block]")?.remove();
          focusBlockElement(blocks[0].id, false);
        } else if (idx > 0) {
          e.preventDefault();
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
        block.indent = e.shiftKey ? Math.max(0, (block.indent || 0) - 1) : Math.min(4, (block.indent || 0) + 1);
        savePage(page);
        rerenderBlocksOnly(page);
        focusBlockElement(block.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const copy = { ...block, id: crypto.randomUUID() };
        blocks.splice(idx + 1, 0, copy);
        savePage(page);
        rerenderBlocksOnly(page);
        focusBlockElement(copy.id);
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const targetIdx = e.key === "ArrowUp" ? idx - 1 : idx + 1;
        if (targetIdx >= 0 && targetIdx < blocks.length) {
          [blocks[idx], blocks[targetIdx]] = [blocks[targetIdx], blocks[idx]];
          savePage(page);
          rerenderBlocksOnly(page);
          focusBlockElement(block.id);
        }
      }
    });
  });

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
  root.querySelectorAll("[data-kb-toggle-detail]").forEach((ta) => ta.addEventListener("input", () => {
    const block = blocks.find((b) => b.id === ta.dataset.kbToggleDetail);
    if (!block) return;
    block.text = ta.value;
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
  root.querySelectorAll("[data-kb-code-lang]").forEach((sel) => sel.addEventListener("change", () => {
    const block = blocks.find((b) => b.id === sel.dataset.kbCodeLang);
    if (!block) return;
    block.lang = sel.value;
    savePage(page);
  }));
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
      workspace.dataset.kbDraggedBlock = row.dataset.kbBlock;
      e.dataTransfer.setData("text/plain", row.dataset.kbBlock);
    });
    row.addEventListener("dragover", (e) => {
      const draggedId = workspace.dataset.kbDraggedBlock || "";
      if (!draggedId || draggedId === row.dataset.kbBlock) return;
      e.preventDefault();
      row.classList.add("kb-block-drop-target");
    });
    row.addEventListener("dragleave", () => row.classList.remove("kb-block-drop-target"));
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      row.classList.remove("kb-block-drop-target");
      const draggedId = workspace.dataset.kbDraggedBlock || "";
      const targetId = row.dataset.kbBlock;
      const from = blocks.findIndex((b) => b.id === draggedId);
      const to = blocks.findIndex((b) => b.id === targetId);
      if (from < 0 || to < 0 || from === to) return;
      const [moved] = blocks.splice(from, 1);
      blocks.splice(to, 0, moved);
      workspace.dataset.kbDraggedBlock = "";
      savePage(page);
      rerenderBlocksOnly(page);
    });
  });
}

// 在 bindKnowledgeWorkspace 内调用，同时支持跨块文本拖拽选中
function attachBlocksRuntime(workspace, page, blocks) {
  const blocksRoot = workspace.querySelector("#kb-blocks");
  if (!blocksRoot) return;
  bindBlocksScope(blocksRoot, page, blocks, workspace);

  let dragSelectStartBlock = null;
  let dragSelectStartCell = null;
  let dragSelectingInBlocks = false;
  let unlockedForCrossSelect = false;
  const restoreEditable = () => {
    if (!unlockedForCrossSelect) return;
    unlockedForCrossSelect = false;
    blocksRoot.querySelectorAll("[data-kb-editable], [data-kb-cell]").forEach((node) => { node.contentEditable = "true"; });
  };
  const unlockCrossSelect = () => {
    if (unlockedForCrossSelect) return;
    unlockedForCrossSelect = true;
    blocksRoot.querySelectorAll("[data-kb-editable], [data-kb-cell]").forEach((node) => { node.contentEditable = "false"; });
  };
  blocksRoot._kbRestoreEditable = restoreEditable;
  blocksRoot._kbUnlockCrossSelect = unlockCrossSelect;
  blocksRoot.addEventListener("mousedown", (e) => {
    restoreEditable();
    if (e.button !== 0 || e.target.closest(".kb-block-gutter, button, input, textarea, select")) {
      dragSelectStartBlock = null;
      dragSelectStartCell = null;
      dragSelectingInBlocks = false;
      return;
    }
    dragSelectingInBlocks = true;
    dragSelectStartBlock = e.target.closest("[data-kb-block]");
    dragSelectStartCell = e.target.closest("[data-kb-cell]");
  });
  blocksRoot.addEventListener("mousemove", (e) => {
    if (!dragSelectingInBlocks || e.buttons !== 1) return;
    const hoveredBlock = e.target.closest("[data-kb-block]");
    const hoveredCell = e.target.closest("[data-kb-cell]");
    const crossedBlock = hoveredBlock && (!dragSelectStartBlock || hoveredBlock !== dragSelectStartBlock);
    const crossedCell = hoveredCell && dragSelectStartCell && hoveredCell !== dragSelectStartCell;
    if ((crossedBlock || crossedCell) && !unlockedForCrossSelect) {
      unlockCrossSelect();
    }
  });
  window.addEventListener("mouseup", () => {
    dragSelectStartBlock = null;
    dragSelectStartCell = null;
    dragSelectingInBlocks = false;
  });
  blocksRoot.addEventListener("click", (e) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      restoreEditable();
      const editable = e.target.closest("[data-kb-editable], [data-kb-cell]");
      if (editable) editable.focus();
    }
  });

  workspace.querySelector("[data-kb-append-end]")?.addEventListener("click", () => {
    restoreEditable();
    const last = blocks[blocks.length - 1];
    if (last && last.type === "paragraph" && !stripHtmlText(last.html || "")) {
      focusBlockElement(last.id, true);
      return;
    }
    const next = createBlock("paragraph");
    blocks.push(next);
    savePage(page);
    rerenderBlocksOnly(page);
    focusBlockElement(next.id, false);
  });
}
