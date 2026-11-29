import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const STORAGE_KEY = "shipage.entries.v1";
const PRE_CLOUD_KEY = `${STORAGE_KEY}.pre-cloud`;
const MODE_KEY = "shipage.mode.v1";
const NOTE_TAGS_KEY = "tianzi.note-tags.v1";
const DEFAULT_NOTE_TAG = "随笔";
const names = { home: "总览", knowledge: "知识库", notes: "小记", skills: "技能点", assets: "财产管理", novels: "小说创作" };
const symbols = { knowledge: "▤", notes: "✎", skills: "◈", assets: "◉", novels: "▧" };
const descriptions = { knowledge: "收藏知识，让思考彼此连接。", notes: "随手记下正在发生的想法。", skills: "记录正在练习与掌握的能力。", assets: "轻量整理个人资产概览。", novels: "收纳故事、章节与灵感。" };
const form = document.querySelector("#entry-form");
const content = document.querySelector("#content");
const toastElement = document.querySelector("#toast");
let entries = localStorage.getItem(MODE_KEY) === "cloud" ? [] : readLocal();
let noteTags = readNoteTags();
let currentView = "home";
let searchQuery = "";
let cloud = null;
let session = null;
let realtimeChannel = null;
let toastTimer;
let supabaseModule;
let passwordSetupPending = ["invite", "recovery"].includes(new URLSearchParams(window.location.hash.slice(1)).get("type"));
let inlineNoteDraft = "";
let inlineNoteTags = [];
let activeNovelBookId = "";
let activeNovelChapterId = "";
let activeNovelReferenceId = "";
let novelSaveTimer = 0;
let novelProjectSaveTimer = 0;
let novelSaveState = "已保存";
let novelWriterBound = false;
let novelSaveQueue = Promise.resolve();
let novelMaterialsCollapsed = false;
let novelMobilePanel = "editor";
let novelProjectCategory = "ideas";
let novelDialogAction = "";
let novelDialogId = "";
let novelFullscreen = false;

function readLocal() {
  try { const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}
function normalizeNoteTags(tags = []) {
  const cleaned = (Array.isArray(tags) ? tags : []).map((tag) => String(tag).trim().slice(0, 24)).filter(Boolean);
  return [DEFAULT_NOTE_TAG, ...new Set(cleaned.filter((tag) => tag !== DEFAULT_NOTE_TAG))];
}
function readNoteTags() {
  try {
    const stored = JSON.parse(localStorage.getItem(NOTE_TAGS_KEY) || "[]");
    const used = entries.filter((entry) => entry.kind === "notes").flatMap((entry) => entry.tags || []);
    return normalizeNoteTags([...stored, ...used]);
  } catch { return [DEFAULT_NOTE_TAG]; }
}
function persistNoteTagsLocal() { localStorage.setItem(NOTE_TAGS_KEY, JSON.stringify(noteTags)); }
function persistLocal() { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); localStorage.setItem(MODE_KEY, cloud && session ? "cloud" : "local"); }
function configured() { return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY); }
function esc(value = "") { return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function safeReferenceUrl(value) { try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; } catch { return ""; } }
function sanitizeNovelHtml(html) {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild; const allowed = new Set(["B","STRONG","I","EM","BR","P","DIV"]);
  const clean = (node) => { [...node.childNodes].forEach((child) => { if (child.nodeType === Node.ELEMENT_NODE) { if (!allowed.has(child.tagName)) { child.replaceWith(parsed.createTextNode(child.textContent || "")); return; } [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name)); clean(child); } }); };
  clean(root); return root.innerHTML;
}
function shortDate(value) { return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(new Date(value)); }
function showToast(message) { toastElement.textContent = message; toastElement.classList.add("visible"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastElement.classList.remove("visible"), 2400); }
function setSyncLabel(text, state = "ok") { document.querySelector("#sync-label").textContent = text; document.querySelector(".sync-state i").style.background = state === "busy" ? "#d39b56" : state === "error" ? "#c56f62" : "#7a9a79"; }
function countForKind(kind) { return kind === "novels" ? novelBooks().length : entries.filter((entry) => entry.kind === kind).length; }
function updateCounts() { for (const [kind] of Object.entries(names)) { if (kind === "home") continue; const el = document.querySelector(`[data-count="${kind}"]`); if (el) el.textContent = countForKind(kind); } }
function setView(view) {
  currentView = names[view] ? view : "home";
  document.body.classList.toggle("notes-view", currentView === "notes");
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === currentView));
  document.querySelector("#crumb-current").textContent = names[currentView];
  document.querySelector("#sidebar").classList.remove("open");
  render();
}
function searchable(entry) { return `${entry.title} ${entry.content} ${(entry.tags || []).join(" ")} ${entry.data?.project || ""} ${entry.data?.category || ""}`.toLowerCase().includes(searchQuery.toLowerCase()); }
function novelType(entry) {
  const type = entry.data?.entityType;
  if (["book", "volume", "chapter", "reference"].includes(type)) return type;
  return "chapter";
}
function novelBookName(entry) { return entry.data?.project || "未命名作品"; }
function chapterName(entry) { return entry.data?.chapterName ?? entry.title ?? ""; }
function novelBooks() {
  const novels = entries.filter((entry) => entry.kind === "novels");
  const books = novels.filter((entry) => novelType(entry) === "book");
  const groups = new Map(books.map((book) => [book.id, { ...book, volumes: [], chapters: [], references: [] }]));
  const legacy = new Map();
  novels.filter((entry) => novelType(entry) === "chapter" && !entry.data?.bookId).forEach((entry) => {
    const name = novelBookName(entry);
    if (!legacy.has(name)) legacy.set(name, { id: `legacy:${name}`, title: name, data: { entityType: "book", legacy: true }, volumes: [], chapters: [], references: [], updatedAt: entry.updatedAt });
    legacy.get(name).chapters.push(entry);
  });
  for (const entry of novels) {
    const bookId = entry.data?.bookId;
    if (!bookId || !groups.has(bookId)) continue;
    const book = groups.get(bookId);
    if (novelType(entry) === "volume") book.volumes.push(entry);
    if (novelType(entry) === "chapter") book.chapters.push(entry);
    if (novelType(entry) === "reference") book.references.push(entry);
  }
  return [...groups.values(), ...legacy.values()].map((book) => {
    book.chapters.sort((a, b) => Number(a.data?.sortOrder ?? Number.MAX_SAFE_INTEGER) - Number(b.data?.sortOrder ?? Number.MAX_SAFE_INTEGER) || new Date(a.createdAt) - new Date(b.createdAt));
    book.volumes.sort((a, b) => Number(a.data?.sortOrder ?? Number.MAX_SAFE_INTEGER) - Number(b.data?.sortOrder ?? Number.MAX_SAFE_INTEGER) || new Date(a.createdAt) - new Date(b.createdAt));
    book.references.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    book.updatedAt = [...book.chapters, ...book.volumes, ...book.references, book].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]?.updatedAt || book.updatedAt;
    return book;
  }).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}
function findNovelBook(id) { return novelBooks().find((book) => book.id === id); }
const novelProjectCategories = [
  { id: "outline", label: "大纲" },
  { id: "chapterOutline", label: "章纲" },
  { id: "ideas", label: "灵感" }
];
function novelProjectCategoryOf(entry) { return novelProjectCategories.some((category) => category.id === entry.data?.materialCategory) ? entry.data.materialCategory : "ideas"; }
function novelProjectEntries(book, category = novelProjectCategory) { return (book?.references || []).filter((entry) => novelProjectCategoryOf(entry) === category); }
function createNovelRecord({ title, content = "", data }) {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), kind: "novels", title, content, tags: [], data, createdAt: now, updatedAt: now };
}
function insertNovelRecord(entry) { entries.unshift(entry); persistLocal(); if (cloud && session) saveRemote(entry); }
function filtered(kind) { return entries.filter((entry) => entry.kind === kind && searchable(entry)).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)); }
function preview(text, max = 110) { const plain = String(text || "").replace(/\s+/g, " ").trim(); return esc(plain.length > max ? `${plain.slice(0, max)}…` : plain || "还没有写下内容"); }
function currencySummary(list) {
  const totals = new Map();
  list.filter((entry) => entry.kind === "assets").forEach((entry) => { const currency = entry.data?.currency || "CNY"; totals.set(currency, (totals.get(currency) || 0) + Number(entry.data?.value || 0)); });
  if (!totals.size) return "¥0";
  return [...totals].map(([currency, amount]) => {
    try { return new Intl.NumberFormat("zh-CN", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); }
    catch { return `${amount.toLocaleString("zh-CN")} ${currency}`; }
  }).join(" · ");
}
function card(entry) {
  const meta = entry.kind === "assets" ? `${esc(entry.data?.category || "资产")} · ${esc(entry.data?.currency || "CNY")} ${Number(entry.data?.value || 0).toLocaleString("zh-CN")}` : entry.kind === "skills" ? `掌握进度 ${Number(entry.data?.progress || 0)}%` : entry.kind === "novels" ? `${esc(entry.data?.project || "未命名作品")} · ${esc(entry.data?.chapter || "章节")}` : `${esc(names[entry.kind])} · ${shortDate(entry.updatedAt)}`;
  return `<button class="entry-card" data-edit="${esc(entry.id)}"><div class="entry-meta"><span class="entry-kind"><i></i>${meta}</span><span>${shortDate(entry.updatedAt)}</span></div><strong>${esc(entry.title)}</strong><p>${preview(entry.content)}</p><span class="entry-tags">${(entry.tags || []).slice(0, 4).map((tag) => `<i class="tag">${esc(tag)}</i>`).join("")}</span></button>`;
}
function noteCard(entry) {
  const body = String(entry.content || "").trim() || String(entry.title || "").trim();
  return `<button class="note-card" data-edit="${esc(entry.id)}"><p class="note-card-body">${esc(body)}</p><div class="note-card-footer"><span class="note-card-tags">${(entry.tags || []).map((tag) => `<i class="tag">${esc(tag)}</i>`).join("")}</span><time>${shortDate(entry.updatedAt)}</time></div></button>`;
}
function empty(kind) {
  return `<div class="empty-state"><div class="empty-illustration">${symbols[kind]}</div><h3>${searchQuery ? "没有找到相关记录" : `开始你的${names[kind]}`}</h3><p>${searchQuery ? "试试其他关键词，或清空搜索条件。" : descriptions[kind]}</p>${searchQuery ? `<button class="button quiet" data-clear-search>清空搜索</button>` : `<button class="button primary" data-new="${kind}">创建第一条 <span>↗</span></button>`}</div>`;
}
function pageHeading(title, desc, kind = null) {
  return `<div class="page-heading"><div><span class="eyebrow">PERSONAL ARCHIVE</span><h1>${title}</h1><p>${desc}</p></div>${kind ? `<div class="heading-actions">${kind === "notes" ? `<button class="button quiet" data-manage-tags>管理标签</button>` : `<button class="button primary" data-new="${kind}">＋ 新建记录</button>`}</div>` : ""}</div>`;
}
function renderHome() {
  const recent = entries.filter(searchable).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 4);
  const assets = entries.filter((e) => e.kind === "assets");
  const note = entries.find((e) => e.kind === "notes");
  return `${pageHeading("你好，欢迎回来。", "这是你的私人空间，把知识、生活与创作慢慢安放在这里。")}
  <div class="overview-top"><section class="welcome-card"><span class="eyebrow">A LITTLE SPACE FOR YOU</span><h2>让每个念头<br>都有自己的位置。</h2><p>收藏值得回看的知识，记下生活的小片刻，也给正在生长的故事留一盏灯。</p><div class="welcome-actions"><button class="button primary" data-new="notes">写一则小记 <span>↗</span></button><a class="text-link" href="#" data-view-link="knowledge">浏览知识库 →</a></div></section><section class="quote-card"><span class="quote-mark">“</span><blockquote>${note ? preview(note.content, 125) : "今天的想法，也值得被好好收起来。"}</blockquote><small>${note ? `最近的小记 · ${shortDate(note.updatedAt)}` : "A NOTE TO SELF"}</small></section></div>
  <div class="section-line"><h3>你的工作空间</h3><span class="eyebrow">FIVE AREAS</span></div><div class="module-grid">${Object.keys(descriptions).map((kind) => `<a class="module-card" href="#${kind}" data-view-link="${kind}"><span class="module-card-top"><i class="module-symbol">${symbols[kind]}</i><span class="arr">↗</span></span><strong>${names[kind]}</strong><small>${countForKind(kind)} 条记录</small></a>`).join("")}</div>
  <div class="section-line"><h3>最近整理</h3><a href="#" data-view-link="knowledge">查看全部 →</a></div>${recent.length ? `<div class="recent-list">${recent.map((entry) => `<button class="recent-card" data-edit="${esc(entry.id)}"><span class="recent-meta"><span>${symbols[entry.kind]} ${names[entry.kind]}</span><span>${shortDate(entry.updatedAt)}</span></span>${entry.kind === "notes" ? `<p>${preview(entry.content || entry.title, 100)}</p>` : `<strong>${esc(entry.title)}</strong><p>${preview(entry.content, 100)}</p>`}</button>`).join("")}</div>` : `<div class="empty-state"><div class="empty-illustration">✧</div><h3>从一条记录开始</h3><p>你可以先记下一点想法，之后再慢慢整理。</p><button class="button primary" data-new="notes">写一则小记 <span>↗</span></button></div>`}
  <div class="section-line"><h3>轻量财产概览</h3><a href="#assets" data-view-link="assets">打开财产管理 →</a></div><div class="asset-total"><div><span>已记录资产估值（按币种）</span><strong>${currencySummary(assets)}</strong></div><small>${assets.length} 项 · 手动记录</small></div>`;
}
function renderCollection(kind) {
  const list = filtered(kind);
  if (kind === "novels") return activeNovelBookId ? renderNovelWriter(activeNovelBookId) : renderNovelShelf();
  if (kind === "notes") {
    const noteList = list.length ? list.map(noteCard).join("") : `<div class="note-empty">${searchQuery ? "没有找到相关小记。" : "你的小记会显示在这里。"}</div>`;
    return `${pageHeading(names.notes, descriptions.notes, "notes")}<form id="inline-note-form" class="inline-note-composer"><textarea name="content" required rows="4" maxlength="20000" placeholder="此刻想记下什么？"></textarea><div class="inline-note-footer"><div class="inline-note-tools"><div class="note-tag-picker" id="note-tag-picker-inline"></div></div><button class="button primary" type="submit">保存小记</button></div></form><div class="notes-list">${noteList}</div>`;
  }
  let extra = "";
  if (kind === "assets") {
    extra = `<div class="asset-total"><div><span>${searchQuery ? "搜索结果估值（按币种）" : "已记录资产估值（按币种）"}</span><strong>${currencySummary(list)}</strong></div><small>${list.length} 项 · 手动记录</small></div>`;
  } else if (kind === "skills") {
    const avg = list.length ? Math.round(list.reduce((sum, e) => sum + Number(e.data?.progress || 0), 0) / list.length) : 0;
    extra = `<div class="stats-row"><div class="stat-card"><span>技能总数</span><strong>${list.length}</strong><small>持续积累</small></div><div class="stat-card"><span>平均进度</span><strong>${avg}%</strong><small>按当前记录计算</small></div><div class="stat-card"><span>已经掌握</span><strong>${list.filter((e) => Number(e.data?.progress || 0) >= 100).length}</strong><small>进度达到 100%</small></div></div>`;
  }
  const desc = kind === "assets" ? "手动记录资产类别和估值，轻松回看变化。" : kind === "skills" ? "把练习路径拆成小步，记录每一次进展。" : descriptions[kind];
  return `${pageHeading(names[kind], desc, kind)}${extra}${list.length ? `<div class="entry-list">${list.map(card).join("")}</div>` : empty(kind)}`;
}
function render() {
  document.body.classList.toggle("novel-fullscreen", Boolean(activeNovelBookId && novelFullscreen));
  updateCounts();
  content.innerHTML = currentView === "home" ? renderHome() : renderCollection(currentView);
  document.querySelectorAll("[data-view-link]").forEach((el) => el.addEventListener("click", (event) => { event.preventDefault(); setView(el.dataset.viewLink); }));
  document.querySelectorAll("[data-new]").forEach((el) => el.addEventListener("click", () => el.dataset.new === "notes" ? startNoteCapture() : openEntry(null, el.dataset.new)));
  document.querySelectorAll("[data-edit]").forEach((el) => el.addEventListener("click", () => {
    const entry = entries.find((item) => item.id === el.dataset.edit);
    if (entry?.kind === "novels") { const book = novelBooks().find((item) => item.id === entry.data?.bookId || item.chapters.some((chapter) => chapter.id === entry.id)); if (book) openNovelBook(book.id); return; }
    openEntry(entry);
  }));
  document.querySelectorAll("[data-novel-action]").forEach((el) => el.addEventListener("click", () => handleNovelAction(el.dataset.novelAction, el.dataset.id || "")));
  document.querySelectorAll("[data-novel-book]").forEach((el) => el.addEventListener("click", () => openNovelBook(el.dataset.novelBook)));
  document.querySelectorAll("[data-novel-chapter]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); activeNovelChapterId = el.dataset.novelChapter; novelSaveState = "已保存"; render(); }));
  document.querySelectorAll("[data-novel-project]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); activeNovelReferenceId = el.dataset.novelProject; novelMobilePanel = "project-editor"; render(); }));
  document.querySelectorAll("[data-project-category]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); novelProjectCategory = el.dataset.projectCategory; activeNovelReferenceId = novelProjectEntries(findNovelBook(activeNovelBookId), novelProjectCategory)[0]?.id || ""; if (window.matchMedia("(max-width: 700px)").matches) novelMobilePanel = "project-list"; render(); }));
  document.querySelectorAll("[data-mobile-panel]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); novelMobilePanel = el.dataset.mobilePanel; const workspace = document.querySelector("#novel-workspace"); if (workspace) workspace.dataset.mobileActive = novelMobilePanel; document.querySelectorAll("[data-mobile-panel]").forEach((button) => button.classList.toggle("active", button === el)); }));
  document.querySelectorAll("[data-format]").forEach((el) => el.addEventListener("mousedown", (event) => event.preventDefault()));
  document.querySelectorAll("[data-format]").forEach((el) => el.addEventListener("click", () => { document.querySelector("#novel-chapter-content")?.focus(); document.execCommand(el.dataset.format === "bold" ? "bold" : "italic"); document.querySelector("#novel-chapter-content")?.dispatchEvent(new Event("input", { bubbles: true })); }));
  bindNovelDragAndResize();
  bindNovelWriter();
  document.querySelectorAll("[data-manage-tags]").forEach((el) => el.addEventListener("click", openTagManager));
  document.querySelectorAll("[data-clear-search]").forEach((el) => el.addEventListener("click", () => { searchQuery = ""; document.querySelector("#global-search").value = ""; render(); }));
  const inlineNoteForm = document.querySelector("#inline-note-form");
  if (inlineNoteForm) {
    inlineNoteForm.elements.content.value = inlineNoteDraft;
    renderNoteTagPicker(inlineNoteTags, "note-tag-picker-inline");
    inlineNoteForm.elements.content.addEventListener("input", () => { inlineNoteDraft = inlineNoteForm.elements.content.value; });
    inlineNoteForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await saveNoteRecord(inlineNoteForm.elements.content.value, selectedNoteTags("note-tag-picker-inline"));
    });
  }
}
function renderNovelShelf() {
  const books = novelBooks().filter((book) => searchable({ ...book, kind: "novels", content: book.chapters.map((chapter) => chapter.content).join(" ") }));
  const cards = books.map((book, index) => `<button class="novel-book-card" data-novel-book="${esc(book.id)}"><span class="novel-book-cover cover-${index % 5}"><i>天资 · 小说</i><strong>${esc(book.title)}</strong><small>${book.chapters.length} 章</small></span><span class="novel-book-title">${esc(book.title)}</span><small class="novel-book-date">${shortDate(book.updatedAt)}</small></button>`).join("");
  return `<div class="page-heading"><div><button class="button primary novel-create-top" data-novel-action="new-book">＋ 创建新书</button><span class="eyebrow">PERSONAL ARCHIVE</span><h1>小说创作</h1><p>把故事收进书架，再慢慢写下去。</p></div></div><div class="novel-shelf">${cards}<button class="novel-add-book" data-novel-action="new-book"><span>＋</span><strong>创建新书</strong><small>开启一个新的故事</small></button></div>`;
}
function renderNovelWriter(bookId) {
  const book = findNovelBook(bookId);
  if (!book) { activeNovelBookId = ""; return renderNovelShelf(); }
  if (book.data?.legacy && !entries.some((entry) => entry.kind === "novels" && entry.data?.bookId === book.id && novelType(entry) === "chapter")) {
    const virtualChapters = book.chapters;
    const selected = virtualChapters.find((chapter) => chapter.id === activeNovelChapterId) || virtualChapters[0];
    activeNovelChapterId = selected?.id || "";
    return writerMarkup(book, selected);
  }
  const chapters = book.chapters;
  const selected = chapters.find((chapter) => chapter.id === activeNovelChapterId) || chapters[0];
  activeNovelChapterId = selected?.id || "";
  return writerMarkup(book, selected);
}
function writerMarkup(book, chapter) {
  const volumes = book.volumes || [];
  const chapters = book.chapters || [];
  const projectEntries = novelProjectEntries(book, novelProjectCategory);
  let selectedRef = projectEntries.find((ref) => ref.id === activeNovelReferenceId);
  if (!selectedRef) {
    selectedRef = projectEntries[0] || null;
    activeNovelReferenceId = selectedRef?.id || "";
  }
  const chapterIndex = new Map(chapters.map((item, index) => [item.id, index + 1]));
  const chaptersMarkup = (volumeId = "") => chapters
    .filter((item) => (item.data?.volumeId || "") === volumeId)
    .map((item) => `<button draggable="true" class="novel-tree-item${item.id === chapter?.id ? " active" : ""}" data-novel-chapter="${esc(item.id)}" data-drag-chapter="${esc(item.id)}"><span>第${chapterIndex.get(item.id)}章</span>${chapterName(item) ? `<small>${esc(chapterName(item))}</small>` : ""}</button>`).join("");
  const ranges = new Map(); let rangeStart = 1;
  volumes.forEach((volume) => { const count = chapters.filter((item) => item.data?.volumeId === volume.id).length; ranges.set(volume.id, count ? `${rangeStart}–${rangeStart + count - 1}章` : "暂无章节"); rangeStart += count; });
  const tree = `${chaptersMarkup("")}${volumes.map((volume) => `<section class="novel-volume" data-drop-volume="${esc(volume.id)}"><div class="novel-volume-heading"><strong>${esc(volume.title || "未命名卷")}</strong><span>${ranges.get(volume.id)}</span><div class="novel-volume-menu"><button class="novel-volume-more" aria-label="卷操作">···</button><div class="novel-volume-submenu"><button data-novel-action="rename-volume" data-id="${esc(volume.id)}">重命名</button><button data-novel-action="volume-range" data-id="${esc(volume.id)}">从 XX 章到 XX 章</button><button data-novel-action="delete-volume" data-id="${esc(volume.id)}">删除</button></div></div><button data-novel-action="new-chapter" data-id="${esc(volume.id)}" title="在此卷中新建章节">＋</button></div>${chaptersMarkup(volume.id) || `<div class="novel-drop-empty">拖入章节，或在此卷新建</div>`}</section>`).join("")}`;
  const novelContent = chapter?.content ? (chapter.data?.richText || /<\/?(?:strong|b|em|i|br|p|div)\b/i.test(chapter.content) ? sanitizeNovelHtml(chapter.content) : esc(chapter.content).replace(/\n/g, "<br>")) : "";
  const projectCategories = novelProjectCategories.map((category) => `<button type="button" class="novel-project-category${category.id === novelProjectCategory ? " active" : ""}" data-project-category="${category.id}" aria-label="${category.label}" title="${category.label}"><span>${category.label}</span></button>`).join("");
  const projectList = projectEntries.map((ref) => `<button type="button" class="novel-reference-item${ref.id === selectedRef?.id ? " active" : ""}" data-novel-project="${esc(ref.id)}"><strong>${esc(ref.title || "未命名项目")}</strong><small>${ref.data?.materialType === "url" ? "网址" : "文字"}</small></button>`).join("");
  const refUrl = selectedRef?.data?.materialType === "url" ? safeReferenceUrl(selectedRef.content) : "";
  return `<div class="novel-writer-top"><button class="text-link" data-novel-action="back">← 返回书架</button><div class="novel-writer-title"><span class="eyebrow">正在创作</span><h1>${esc(book.title)} <button data-novel-action="rename-book" data-id="${esc(book.id)}">修改书名</button></h1></div><button class="button quiet novel-fullscreen-toggle" data-novel-action="fullscreen">${novelFullscreen ? "退出全屏" : "全屏写作"}</button><nav class="novel-mobile-tabs"><button class="${novelMobilePanel === "outline" ? "active" : ""}" data-mobile-panel="outline">章节目录</button><button class="${novelMobilePanel === "editor" ? "active" : ""}" data-mobile-panel="editor">章节正文</button><button class="${novelMobilePanel === "project-editor" ? "active" : ""}" data-mobile-panel="project-editor">项目正文</button><button class="${novelMobilePanel === "project-list" ? "active" : ""}" data-mobile-panel="project-list">项目目录</button><button class="${novelMobilePanel === "project-categories" ? "active" : ""}" data-mobile-panel="project-categories">项目栏目</button></nav></div><div class="novel-workspace" data-mobile-active="${novelMobilePanel}" id="novel-workspace"><aside class="novel-outline" data-novel-pane="outline"><div class="novel-panel-heading"><strong>章节目录</strong><div><button data-novel-action="new-volume">＋ 新建卷</button><button data-novel-action="new-chapter">＋ 新建章节</button></div></div><nav class="novel-tree">${tree || `<p class="novel-panel-empty">还没有章节，创建第一章开始写作。</p>`}</nav></aside><section class="novel-editor" data-novel-pane="editor"><div class="novel-editor-heading"><input class="novel-chapter-title" id="novel-chapter-title" value="${esc(chapter ? chapterName(chapter) : "")}" placeholder="章节名称（可留空）" ${chapter ? "" : "disabled"} /><span id="novel-save-status" class="novel-save-status">${esc(novelSaveState)}</span></div><div id="novel-format-toolbar" class="novel-format-toolbar"><button type="button" data-format="bold" title="加粗 (Ctrl/Cmd+B)"><b>B</b></button><button type="button" data-format="italic" title="斜体 (Ctrl/Cmd+I)"><i>I</i></button></div><div id="novel-chapter-content" class="novel-writing-area" contenteditable="${chapter ? "true" : "false"}" role="textbox" aria-multiline="true" data-placeholder="从这里开始写下故事…">${novelContent}</div><div class="novel-editor-foot">自动保存到${cloud && session ? "云端" : "本机"}</div></section><div class="novel-editor-resizer" role="separator" aria-orientation="vertical" aria-label="调整章节正文与项目正文宽度" tabindex="0"></div><section class="novel-project-editor" data-novel-pane="project-editor"><div class="novel-project-editor-heading"><input id="novel-project-title" value="${esc(selectedRef?.title || "")}" placeholder="项目名称" ${selectedRef ? "" : "disabled"} /><span id="novel-project-save-status">${selectedRef ? "已保存" : ""}</span><button type="button" data-novel-action="delete-reference" data-id="${esc(selectedRef?.id || "")}" ${selectedRef ? "" : "disabled"}>删除</button></div>${selectedRef?.data?.materialType === "url" ? (refUrl ? `<a class="novel-project-url" href="${esc(refUrl)}" target="_blank" rel="noopener noreferrer">打开此网址 ↗</a>` : `<p class="novel-project-url invalid">此网址暂不可打开，可在下方修正链接</p>`) : ""}<textarea id="novel-project-content" class="novel-project-writing-area" placeholder="${selectedRef ? "在这里记录项目内容…" : "先从右侧项目目录添加一项内容"}" ${selectedRef ? "" : "disabled"}>${esc(selectedRef?.content || "")}</textarea><div class="novel-editor-foot">自动保存到${cloud && session ? "云端" : "本机"}</div></section><aside class="novel-project-list" data-novel-pane="project-list"><div class="novel-panel-heading"><strong>${novelProjectCategories.find((category) => category.id === novelProjectCategory)?.label}目录</strong><button data-novel-action="new-reference">＋ 新建</button></div><nav class="novel-reference-list">${projectList || `<p class="novel-panel-empty">此栏目还没有项目，点击“新建”添加。</p>`}</nav></aside><nav class="novel-project-categories" data-novel-pane="project-categories" aria-label="项目栏目">${projectCategories}</nav></div>`;
}
function bindNovelWriter() {
  const body = document.querySelector("#novel-chapter-content");
  const title = document.querySelector("#novel-chapter-title");
  const projectTitle = document.querySelector("#novel-project-title");
  const projectContent = document.querySelector("#novel-project-content");
  if (!body || !title) return;
  const schedule = () => {
    novelSaveState = "正在保存…";
    const status = document.querySelector("#novel-save-status"); if (status) status.textContent = novelSaveState;
    clearTimeout(novelSaveTimer);
    novelSaveTimer = setTimeout(saveActiveNovelChapter, 700);
  };
  body.addEventListener("input", schedule);
  title.addEventListener("input", schedule);
  body.addEventListener("blur", () => { if (novelSaveState === "正在保存…") { clearTimeout(novelSaveTimer); saveActiveNovelChapter(); } });
  body.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || !["b", "i"].includes(event.key.toLowerCase())) return;
    event.preventDefault(); document.execCommand(event.key.toLowerCase() === "b" ? "bold" : "italic"); schedule();
  });
  if (projectTitle && projectContent) {
    const scheduleProjectSave = () => {
      const status = document.querySelector("#novel-project-save-status"); if (status) status.textContent = "正在保存…";
      clearTimeout(novelProjectSaveTimer); novelProjectSaveTimer = setTimeout(saveActiveNovelProject, 700);
    };
    projectTitle.addEventListener("input", scheduleProjectSave);
    projectContent.addEventListener("input", scheduleProjectSave);
    projectContent.addEventListener("blur", () => { clearTimeout(novelProjectSaveTimer); saveActiveNovelProject(); });
  }
}
function bindNovelDragAndResize() {
  const workspace = document.querySelector("#novel-workspace"); if (!workspace) return;
  workspace.querySelectorAll("[data-drag-chapter]").forEach((item) => {
    item.addEventListener("dragstart", (event) => { event.dataTransfer.setData("text/plain", item.dataset.dragChapter); event.dataTransfer.effectAllowed = "move"; });
    item.addEventListener("dragover", (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; });
    item.addEventListener("drop", async (event) => { event.preventDefault(); await reorderNovelChapter(event.dataTransfer.getData("text/plain"), item.dataset.dragChapter, ""); });
  });
  workspace.querySelectorAll("[data-drop-volume]").forEach((volume) => {
    volume.addEventListener("dragover", (event) => { event.preventDefault(); });
    volume.addEventListener("drop", async (event) => { if (event.target.closest("[data-drag-chapter]")) return; event.preventDefault(); await reorderNovelChapter(event.dataTransfer.getData("text/plain"), "", volume.dataset.dropVolume); });
  });
  const resizer = workspace.querySelector(".novel-editor-resizer");
  const chapterEditor = workspace.querySelector(".novel-editor");
  const projectEditor = workspace.querySelector(".novel-project-editor");
  const storeWidths = (chapterWidth, projectWidth) => {
    const freeWidth = Math.max(1, chapterWidth + projectWidth - 520);
    const chapterWeight = Math.max(0, Math.min(2, ((chapterWidth - 270) / freeWidth) * 2));
    const projectWeight = 2 - chapterWeight;
    workspace.style.setProperty("--novel-chapter-editor-width", `${chapterWeight}fr`);
    workspace.style.setProperty("--novel-project-editor-width", `${projectWeight}fr`);
    localStorage.setItem("tianzi.novel-editor-pair-ratio", String(chapterWeight));
  };
  if (resizer && chapterEditor && projectEditor) {
    resizer.addEventListener("pointerdown", (event) => {
      if (window.matchMedia("(max-width: 700px)").matches) return;
      event.preventDefault(); resizer.setPointerCapture(event.pointerId);
      const startX = event.clientX; const startChapter = chapterEditor.getBoundingClientRect().width; const startProject = projectEditor.getBoundingClientRect().width;
      const move = (moveEvent) => { const pairWidth = startChapter + startProject; const chapterWidth = Math.max(270, Math.min(pairWidth - 250, startChapter + moveEvent.clientX - startX)); storeWidths(chapterWidth, pairWidth - chapterWidth); };
      const up = () => { resizer.removeEventListener("pointermove", move); resizer.removeEventListener("pointerup", up); };
      resizer.addEventListener("pointermove", move); resizer.addEventListener("pointerup", up);
    });
    resizer.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault(); const delta = event.key === "ArrowRight" ? 20 : -20;
      const pairWidth = chapterEditor.getBoundingClientRect().width + projectEditor.getBoundingClientRect().width;
      const chapterWidth = Math.max(270, Math.min(pairWidth - 250, chapterEditor.getBoundingClientRect().width + delta));
      storeWidths(chapterWidth, pairWidth - chapterWidth);
    });
  }
  const chapterWeight = Number(localStorage.getItem("tianzi.novel-editor-pair-ratio"));
  if (Number.isFinite(chapterWeight) && chapterWeight >= 0 && chapterWeight <= 2) {
    workspace.style.setProperty("--novel-chapter-editor-width", `${chapterWeight}fr`);
    workspace.style.setProperty("--novel-project-editor-width", `${2 - chapterWeight}fr`);
  }
}
async function reorderNovelChapter(chapterId, beforeId, targetVolumeId) {
  const book = findNovelBook(activeNovelBookId); if (!book || !chapterId) return;
  await saveActiveNovelChapter(); await saveActiveNovelProject();
  const ordered = [...book.chapters]; const from = ordered.findIndex((chapter) => chapter.id === chapterId); if (from < 0) return;
  const [moving] = ordered.splice(from, 1);
  let to = beforeId ? ordered.findIndex((chapter) => chapter.id === beforeId) : -1;
  if (to < 0 && targetVolumeId) { const last = ordered.reduce((found, chapter, index) => chapter.data?.volumeId === targetVolumeId ? index : found, -1); to = last + 1; }
  if (to < 0) to = ordered.length;
  ordered.splice(to, 0, moving);
  const volumeId = targetVolumeId || (beforeId ? ordered.find((chapter) => chapter.id === beforeId)?.data?.volumeId : moving.data?.volumeId);
  ordered.forEach((chapter, index) => { chapter.data = { ...chapter.data, sortOrder: index, ...(chapter.id === chapterId ? { volumeId } : {}) }; chapter.updatedAt = new Date().toISOString(); });
  syncNovelVolumeLimits(book, ordered); persistLocal(); if (cloud && session) await Promise.all([...book.volumes, ...ordered].map(saveRemote));
  activeNovelChapterId = chapterId; render();
}
function syncNovelVolumeLimits(book, ordered = book.chapters) {
  let cursor=0; book.volumes.forEach((volume,index)=>{const count=ordered.filter(ch=>ch.data?.volumeId===volume.id).length;volume.data={...volume.data,sortOrder:index};if(index<book.volumes.length-1)volume.data.chapterLimit=count;else delete volume.data.chapterLimit;ordered.slice(cursor,cursor+count).forEach(ch=>{ch.data={...ch.data,volumeId:volume.id};});cursor+=count;});
  ordered.forEach((chapter,index)=>{chapter.data={...chapter.data,sortOrder:index};});
}
function applyNovelVolumeRange(book, target, start, end) {
  const ordered = [...book.chapters];
  const targetIndex = book.volumes.findIndex((volume) => volume.id === target.id);
  const oldCounts = book.volumes.map((volume) => ordered.filter((chapter) => chapter.data?.volumeId === volume.id).length);
  const counts = Array(book.volumes.length).fill(0);
  let beforeRemaining = start - 1;
  for (let i = 0; i < targetIndex; i++) {
    const count = i === targetIndex - 1 ? beforeRemaining : Math.min(oldCounts[i], beforeRemaining);
    counts[i] = count;
    beforeRemaining -= count;
  }
  counts[targetIndex] = end - start + 1;
  let cursor = start - 1 + counts[targetIndex];
  for (let i = targetIndex + 1; i < book.volumes.length; i++) {
    counts[i] = Math.min(oldCounts[i], Math.max(0, ordered.length - cursor));
    cursor += counts[i];
  }
  const assigned = Math.min(ordered.length, counts.reduce((sum, count) => sum + count, 0));
  if (assigned < ordered.length && counts.length) counts[counts.length - 1] += ordered.length - assigned;
  let offset = 0;
  book.volumes.forEach((volume, index) => {
    ordered.slice(offset, offset + counts[index]).forEach((chapter) => { chapter.data = { ...chapter.data, volumeId: volume.id }; });
    volume.data = { ...volume.data, sortOrder: index };
    offset += counts[index];
  });
  syncNovelVolumeLimits(book, ordered);
}
async function deleteNovelVolume(id) {
  const book=findNovelBook(activeNovelBookId); if(!book||book.volumes.length<2){showToast("至少保留一卷");return;}
  const index=book.volumes.findIndex(v=>v.id===id);const volume=book.volumes[index];const target=book.volumes[index>0?index-1:1];
  book.chapters.filter(ch=>ch.data?.volumeId===id).forEach(ch=>ch.data={...ch.data,volumeId:target.id});entries=entries.filter(e=>e.id!==id);syncNovelVolumeLimits(book);persistLocal();if(cloud&&session)await Promise.all([deleteRemote(id),...book.chapters.map(saveRemote),...book.volumes.map(saveRemote)]);showToast("卷已删除，章节已并入相邻卷");
}
async function saveActiveNovelChapter() {
  const chapter = entries.find((entry) => entry.id === activeNovelChapterId);
  const body = document.querySelector("#novel-chapter-content"); const title = document.querySelector("#novel-chapter-title");
  if (!chapter || !body || !title) return;
  chapter.data = { ...chapter.data, chapterName: title.value.trim(), richText: true }; chapter.title = title.value.trim() || "章节"; chapter.content = sanitizeNovelHtml(body.innerHTML); chapter.updatedAt = new Date().toISOString();
  persistLocal(); novelSaveState = "已保存";
  const status = document.querySelector("#novel-save-status"); if (status) status.textContent = novelSaveState;
  if (cloud && session) {
    novelSaveState = "正在同步…"; if (status) status.textContent = novelSaveState;
    const snapshot = { ...chapter, data: { ...chapter.data }, tags: [...chapter.tags] };
    novelSaveQueue = novelSaveQueue.then(() => saveRemote(snapshot));
    const saved = await novelSaveQueue;
    if (chapter.updatedAt === snapshot.updatedAt) { novelSaveState = saved ? "已同步" : "本机已保存 · 同步失败"; if (status) status.textContent = novelSaveState; }
  }
}
async function saveActiveNovelProject() {
  const entry = entries.find((item) => item.id === activeNovelReferenceId);
  const title = document.querySelector("#novel-project-title");
  const contentField = document.querySelector("#novel-project-content");
  if (!entry || !title || !contentField) return;
  entry.title = title.value.trim() || "未命名项目";
  entry.content = contentField.value;
  entry.data = { ...entry.data, materialCategory: novelProjectCategoryOf(entry) };
  entry.updatedAt = new Date().toISOString();
  persistLocal();
  const status = document.querySelector("#novel-project-save-status");
  if (status) status.textContent = cloud && session ? "正在同步…" : "已保存";
  if (cloud && session) {
    const snapshot = { ...entry, data: { ...entry.data }, tags: [...(entry.tags || [])] };
    novelSaveQueue = novelSaveQueue.then(() => saveRemote(snapshot));
    const saved = await novelSaveQueue;
    if (entry.updatedAt === snapshot.updatedAt && status) status.textContent = saved ? "已同步" : "本机已保存 · 同步失败";
  }
}
function ensureNovelBook(name) {
  const match = novelBooks().find((book) => book.title.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (match && !match.data?.legacy) return match;
  const book = createNovelRecord({ title: name, data: { entityType: "book" } }); insertNovelRecord(book);
  if (match?.data?.legacy) { match.chapters.forEach((chapter) => { chapter.data = { ...chapter.data, entityType: "chapter", bookId: book.id }; if (cloud && session) saveRemote(chapter); }); persistLocal(); }
  return book;
}
function openNovelBook(bookId) {
  const book = findNovelBook(bookId); if (!book) return;
  if (book.data?.legacy) { const migrated = ensureNovelBook(book.title); activeNovelBookId = migrated.id; }
  else activeNovelBookId = book.id;
  const opened = findNovelBook(activeNovelBookId);
  if (opened && !opened.volumes.length) { const volume = createNovelRecord({ title: "第一卷", data: { entityType: "volume", bookId: opened.id, sortOrder: 0 } }); insertNovelRecord(volume); opened.chapters.forEach((chapter, index) => { chapter.data = { ...chapter.data, volumeId: volume.id, sortOrder: index, chapterName: chapter.data?.chapterName ?? chapter.title }; if (cloud && session) saveRemote(chapter); }); }
  else if (opened) { opened.chapters.forEach((chapter, index) => { chapter.data = { ...chapter.data, sortOrder: Number.isFinite(Number(chapter.data?.sortOrder)) ? Number(chapter.data.sortOrder) : index, volumeId: chapter.data?.volumeId || opened.volumes[0]?.id, chapterName: chapter.data?.chapterName ?? chapter.title }; if (cloud && session) saveRemote(chapter); }); }
  persistLocal(); activeNovelChapterId = opened?.chapters[0]?.id || ""; activeNovelReferenceId = ""; render();
}
async function handleNovelAction(action, id) {
  if (activeNovelBookId) { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); }
  if (action === "back") { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); activeNovelBookId = ""; activeNovelChapterId = ""; render(); return; }
  if (action === "new-book") {
    openNovelDialog(action); return;
  }
  if (action === "rename-book") {
    openNovelDialog(action, id); return;
  }
  if (action === "new-volume") {
    openNovelDialog(action); return;
  }
  if (action === "rename-volume") {
    openNovelDialog(action, id); return;
  }
  if (action === "volume-range" || action === "delete-volume") { openNovelDialog(action, id); return; }
  if (action === "fullscreen") { novelFullscreen = !novelFullscreen; render(); return; }
  if (action === "new-chapter") {
    openNovelDialog(action, id); return;
  }
  if (action === "new-reference" || action === "edit-reference") {
    openNovelDialog(action, id); return;
  }
  if (action === "delete-reference") {
    const ref = entries.find((entry) => entry.id === id); if (!ref || !window.confirm(`删除项目内容「${ref.title}」？`)) return;
    entries = entries.filter((entry) => entry.id !== id); activeNovelReferenceId = ""; persistLocal(); if (cloud && session) await deleteRemote(id); render();
  }
}
function openNovelDialog(action, id = "") {
  novelDialogAction = action; novelDialogId = id;
  const volume = entries.find((entry) => entry.id === id);
  const ref = action === "edit-reference" ? volume : null;
  const book = action === "rename-book" ? entries.find((entry) => entry.id === id) : null;
  const fields = {
    "new-book": `<label class="field">书名（可留空）<input name="name" maxlength="120" placeholder="留空则自动命名”第 ${novelBooks().length + 1} 本书“"></label>`,
    "rename-book": `<label class="field">书名（可留空）<input name="name" maxlength="120" value="${esc(book?.title || "")}" placeholder="留空则自动命名"></label>`,
    "new-volume": `<label class="field">卷名（可留空）<input name="name" maxlength="120" placeholder="例如：第一卷"></label>`,
    "rename-volume": `<label class="field">卷名（可留空）<input name="name" maxlength="120" value="${esc(volume?.title || "")}"></label>`,
    "new-chapter": `<label class="field">章节名称（可留空）<input name="name" maxlength="120" placeholder="第 ${findNovelBook(activeNovelBookId)?.chapters.length + 1 || 1} 章"></label>`,
    "volume-range": `<div class="novel-range-fields"><label class="field">从第<input name="start" type="number" min="1" step="1" required value="${Math.max(1, (findNovelBook(activeNovelBookId)?.chapters.findIndex((chapter) => chapter.data?.volumeId === id) ?? 0) + 1)}">章</label><label class="field">到第<input name="end" type="number" min="1" step="1" required value="${Math.max(1, (findNovelBook(activeNovelBookId)?.chapters.findIndex((chapter) => chapter.data?.volumeId === id) ?? 0) + (findNovelBook(activeNovelBookId)?.chapters.filter((chapter) => chapter.data?.volumeId === id).length || 1))}">章</label></div>`,
    "new-reference": `<label class="field">项目名称<input name="name" maxlength="120" required></label><label class="field">内容类型<select name="materialType"><option value="text">文字</option><option value="url">网址</option></select></label><label class="field">内容<textarea name="value" rows="5"></textarea></label>`,
    "edit-reference": `<label class="field">素材名称<input name="name" maxlength="120" required value="${esc(ref?.title || "")}"></label><label class="field">类型<select name="materialType"><option value="text" ${ref?.data?.materialType !== "url" ? "selected" : ""}>文字素材</option><option value="url" ${ref?.data?.materialType === "url" ? "selected" : ""}>网址</option></select></label><label class="field">内容 / 链接<textarea name="value" rows="5">${esc(ref?.content || "")}</textarea></label>`
  };
  const titles = { "new-book":"创建新书", "rename-book":"修改书名", "new-volume":"创建新卷", "rename-volume":"修改卷名", "new-chapter":"新建章节", "volume-range":"设置本卷章节范围", "delete-volume":"删除卷", "new-reference":"新建项目内容", "edit-reference":"编辑项目内容" };
  document.querySelector("#novel-dialog-title").textContent = titles[action] || "小说创作";
  document.querySelector("#novel-dialog-fields").innerHTML = fields[action] || "";
  const dialog = document.querySelector("#novel-dialog"); dialog.hidden = false;
  if (action === "delete-volume") document.querySelector("#novel-dialog-fields").innerHTML = `<p>删除「${esc(volume?.title || "未命名卷")}」后，其中章节将并入${findNovelBook(activeNovelBookId)?.volumes[0]?.id === id ? "下一卷" : "上一卷"}。</p>`;
  requestAnimationFrame(() => dialog.querySelector("input,textarea")?.focus({ preventScroll: true }));
}
document.querySelector("#novel-dialog-form").addEventListener("submit", async (event) => {
  event.preventDefault(); const form = event.currentTarget; const action = novelDialogAction; const id = novelDialogId; const name = form.elements.name?.value.trim() || "";
  const close = () => closeModal("novel-dialog");
  if (action === "new-book") {
    const bookName = name || `第 ${novelBooks().length + 1} 本书`; const book = ensureNovelBook(bookName.slice(0, 120)); activeNovelBookId = book.id;
    const volume = createNovelRecord({ title: "第一卷", data: { entityType: "volume", bookId: book.id, sortOrder: 0 } }); insertNovelRecord(volume);
    const chapter = createNovelRecord({ title: "章节", data: { entityType: "chapter", bookId: book.id, volumeId: volume.id, sortOrder: 0, chapterName: "" } }); insertNovelRecord(chapter); activeNovelChapterId = chapter.id; close(); render(); return;
  }
  if (action === "rename-book") { const book = entries.find((entry) => entry.id === id); if (book) { book.title = name || `第 ${Math.max(1, novelBooks().findIndex((item) => item.id === id) + 1)} 本书`; book.updatedAt = new Date().toISOString(); persistLocal(); if (cloud && session) await saveRemote(book); } }
  if (action === "new-volume") { const book = findNovelBook(activeNovelBookId); if (book) { const previous = book.volumes.at(-1); if (previous && !Number.isFinite(Number(previous.data?.chapterLimit))) { previous.data = { ...previous.data, chapterLimit: book.chapters.filter((c) => c.data?.volumeId === previous.id).length }; if (cloud && session) saveRemote(previous); } insertNovelRecord(createNovelRecord({ title: name || "未命名卷", data: { entityType: "volume", bookId: book.id, sortOrder: book.volumes.length } })); } }
  if (action === "rename-volume") { const volume = entries.find((entry) => entry.id === id); if (volume) { volume.title = name || "未命名卷"; persistLocal(); if (cloud && session) await saveRemote(volume); } }
  if (action === "new-chapter") { const book = findNovelBook(activeNovelBookId); if (book) { let volumeId = id || book.volumes.at(-1)?.id; if (!volumeId) { const volume = createNovelRecord({ title: "第一卷", data: { entityType: "volume", bookId: book.id, sortOrder: 0 } }); insertNovelRecord(volume); volumeId = volume.id; } const chapter = createNovelRecord({ title: "章节", data: { entityType: "chapter", bookId: book.id, volumeId, sortOrder: book.chapters.length, chapterName: name } }); insertNovelRecord(chapter); activeNovelChapterId = chapter.id; } }
  if (action === "volume-range") { const book = findNovelBook(activeNovelBookId); const volume = entries.find((entry) => entry.id === id); if (book && volume) { const start = Number(form.elements.start.value), end = Number(form.elements.end.value); if (!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>book.chapters.length) { showToast(`请输入 1 到 ${book.chapters.length} 之间的有效章节范围`); return; } applyNovelVolumeRange(book, volume, start, end); persistLocal(); if (cloud && session) await Promise.all([saveRemote(volume), ...book.chapters.map(saveRemote)]); } }
  if (action === "delete-volume") { await deleteNovelVolume(id); }
  if (action === "new-reference" || action === "edit-reference") { const old = action === "edit-reference" ? entries.find((entry) => entry.id === id) : null; const type = form.elements.materialType.value; const value = form.elements.value.value; if (type === "url" && !safeReferenceUrl(value.trim())) { showToast("请填写有效的 http 或 https 链接"); return; } if (old) { old.title = name.slice(0, 120); old.content = value; old.data = { ...old.data, materialType: type }; old.updatedAt = new Date().toISOString(); persistLocal(); if (cloud && session) await saveRemote(old); activeNovelReferenceId = old.id; } else { const book = findNovelBook(activeNovelBookId); const ref = createNovelRecord({ title: name.slice(0, 120), content: value, data: { entityType: "reference", bookId: book.id, materialType: type, materialCategory: novelProjectCategory } }); insertNovelRecord(ref); activeNovelReferenceId = ref.id; novelMobilePanel = "project-editor"; } }
  close(); render();
});
window.addEventListener("online", () => { if (activeNovelBookId && session) saveActiveNovelChapter(); });
function toggleField(id, visible) { document.getElementById(id).hidden = !visible; }
function setKindForm(kind) {
  toggleField("title-field", kind !== "notes");
  toggleField("free-tags-field", kind !== "notes");
  toggleField("note-tags-field", kind === "notes");
  toggleField("project-field", kind === "novels");
  toggleField("chapter-field", kind === "novels");
  toggleField("category-field", kind === "assets");
  toggleField("value-field", kind === "assets");
  toggleField("currency-field", kind === "assets");
  toggleField("progress-field", kind === "skills");
  document.querySelector("#body-label").hidden = kind === "notes";
  document.querySelector("#body-label").textContent = kind === "novels" ? "章节正文" : "内容";
  document.querySelector("[name=content]").rows = kind === "novels" ? 14 : 9;
  document.querySelector("[name=content]").placeholder = kind === "notes" ? "此刻想记下什么？" : kind === "novels" ? "从这里开始写这一章…" : "从一个念头开始…";
  document.querySelector("[name=content]").setAttribute("aria-label", kind === "notes" ? "小记正文" : kind === "novels" ? "小说章节正文" : "内容");
  form.elements.title.required = kind !== "notes";
  form.elements.content.required = kind === "notes";
}
function openEntry(entry = null, kind = "notes") {
  const selectedKind = entry?.kind || kind;
  form.reset(); setKindForm(selectedKind);
  form.elements.id.value = entry?.id || "";
  form.elements.title.value = entry?.title || "";
  form.elements.content.value = entry?.content || (selectedKind === "notes" ? entry?.title || "" : "");
  form.elements.tags.value = (entry?.tags || []).join(", ");
  renderNoteTagPicker(entry?.tags || []);
  form.elements.project.value = entry?.data?.project || "";
  form.elements.chapter.value = entry?.data?.chapter || "";
  form.elements.category.value = entry?.data?.category || "";
  form.elements.value.value = entry?.data?.value || "";
  form.elements.currency.value = entry?.data?.currency || "CNY";
  form.elements.progress.value = entry?.data?.progress || 0;
  document.querySelector("#progress-value").textContent = `${form.elements.progress.value}%`;
  document.querySelector("#modal-eyebrow").textContent = selectedKind === "notes" ? formatFullDate(entry?.createdAt || entry?.updatedAt || new Date()) : entry ? `编辑${names[selectedKind]}` : `新建${names[selectedKind]}`;
  document.querySelector("#modal-title").textContent = selectedKind === "notes" ? (entry ? "编辑小记" : "写一则小记") : entry ? "继续整理这条记录" : "写下一点什么";
  document.querySelector("#delete-entry").hidden = !entry;
  document.querySelector("#delete-entry").dataset.entryId = entry?.id || "";
  document.querySelector("#entry-modal").classList.toggle("note-sheet-mode", selectedKind === "notes");
  showModal("entry-modal");
  (selectedKind === "notes" ? form.elements.content : form.elements.title).focus();
}
function startNoteCapture() {
  if (window.matchMedia("(max-width: 700px)").matches) { openEntry(null, "notes"); return; }
  if (currentView !== "notes") setView("notes");
  requestAnimationFrame(() => document.querySelector("#inline-note-form textarea")?.focus());
}
function selectedNoteTags(pickerId = "note-tag-picker") {
  return [...document.querySelectorAll(`#${pickerId} [aria-pressed=true]`)].map((button) => button.dataset.tag);
}
function renderNoteTagPicker(selected = [], pickerId = "note-tag-picker") {
  const picker = document.getElementById(pickerId);
  if (!picker) return;
  const selectedSet = new Set(selected);
  picker.innerHTML = `${noteTags.map((tag) => `<button type="button" class="tag-choice${selectedSet.has(tag) ? " selected" : ""}" data-tag="${esc(tag)}" aria-pressed="${selectedSet.has(tag)}">${esc(tag)}</button>`).join("")}<input type="text" class="note-tag-add-input" maxlength="24" placeholder="＋ 添加标签" aria-label="输入并添加标签" />`;
  picker.querySelectorAll("[data-tag]").forEach((button) => button.addEventListener("click", () => {
    const active = button.getAttribute("aria-pressed") === "true";
    button.setAttribute("aria-pressed", String(!active)); button.classList.toggle("selected", !active);
    if (pickerId === "note-tag-picker-inline") inlineNoteTags = selectedNoteTags(pickerId);
  }));
  const input = picker.querySelector(".note-tag-add-input");
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); input.dataset.committing = "true"; addAndSelectNoteTag(input.value, pickerId); }
  });
  input.addEventListener("blur", () => { if (input.value.trim() && input.dataset.committing !== "true") addAndSelectNoteTag(input.value, pickerId); });
}
async function addAndSelectNoteTag(value, pickerId) {
  const requested = String(value || "").trim().slice(0, 24);
  if (!requested) return;
  const existing = noteTags.find((tag) => tag.toLocaleLowerCase() === requested.toLocaleLowerCase());
  const tag = existing || requested;
  if (!existing) noteTags = [...noteTags, tag];
  const selected = [...new Set([...selectedNoteTags(pickerId), tag])];
  if (pickerId === "note-tag-picker-inline") inlineNoteTags = selected;
  persistNoteTagsLocal();
  renderNoteTagPicker(selected, pickerId);
  if (!existing) await saveNoteTagsRemote();
  showToast(existing ? "已选择这个标签" : "标签已添加并选中");
}
function renderTagManager() {
  const list = document.querySelector("#tag-manager-list");
  list.innerHTML = noteTags.map((tag) => `<div class="tag-manager-row"><span class="tag">${esc(tag)}</span>${tag === DEFAULT_NOTE_TAG ? `<small>默认</small>` : `<button type="button" class="tag-delete" data-delete-tag="${esc(tag)}">删除</button>`}</div>`).join("");
  list.querySelectorAll("[data-delete-tag]").forEach((button) => button.addEventListener("click", async () => {
    const tag = button.dataset.deleteTag;
    if (!window.confirm(`删除标签“${tag}”？它也会从已有小记中移除。`)) return;
    noteTags = noteTags.filter((item) => item !== tag);
    inlineNoteTags = inlineNoteTags.filter((item) => item !== tag);
    const changed = entries.filter((entry) => entry.kind === "notes" && (entry.tags || []).includes(tag));
    for (const entry of changed) {
      entry.tags = entry.tags.filter((item) => item !== tag);
      if (!entry.tags.length) entry.tags = [DEFAULT_NOTE_TAG];
      entry.updatedAt = new Date().toISOString();
    }
    persistNoteTagsLocal(); persistLocal();
    await saveNoteTagsRemote();
    for (const entry of changed) await saveRemote(entry);
    renderTagManager(); renderNoteTagPicker(selectedNoteTags(), "note-tag-picker"); renderNoteTagPicker(selectedNoteTags("note-tag-picker-inline"), "note-tag-picker-inline"); render();
  }));
}
function openTagManager() { document.querySelector("#tag-create-form").reset(); renderTagManager(); showModal("tag-manager-modal"); }
function makeNoteTitle(text, date) {
  const body = String(text || "").trim();
  return body ? body.slice(0, 120) : `小记 · ${shortDate(date)}`;
}
function formatFullDate(value) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}
function showModal(id) { document.getElementById(id).hidden = false; }
function closeModal(id) { document.getElementById(id).hidden = true; }
function rowToEntry(row) { return { id: row.id, kind: row.kind, title: row.title, content: row.content || "", tags: row.tags || [], data: row.data || {}, createdAt: row.created_at, updatedAt: row.updated_at }; }
function entryToRow(entry) { return { id: entry.id, user_id: session.user.id, kind: entry.kind, title: entry.title, content: entry.content, tags: entry.tags, data: entry.data, created_at: entry.createdAt, updated_at: entry.updatedAt }; }
async function saveRemote(entry) {
  if (!cloud || !session) return true;
  setSyncLabel("正在同步…", "busy");
  const { error } = await cloud.from("entries").upsert(entryToRow(entry), { onConflict: "id" });
  if (error) { setSyncLabel("同步失败", "error"); showToast(`已保存在本机，同步失败：${error.message}`); return false; }
  setSyncLabel("已同步"); return true;
}
async function deleteRemote(id) {
  if (!cloud || !session) return;
  setSyncLabel("正在同步…", "busy");
  const { error } = await cloud.from("entries").delete().eq("id", id);
  if (error) { setSyncLabel("同步失败", "error"); showToast(`删除云端记录失败：${error.message}`); }
  else setSyncLabel("已同步");
}
async function saveNoteRecord(text, tags, id = "") {
  const body = String(text || "").trim();
  if (!body) return;
  const old = entries.find((entry) => entry.id === id);
  const now = new Date().toISOString();
  const entry = { id: old?.id || crypto.randomUUID(), kind: "notes", title: makeNoteTitle(body, now), content: body, tags: tags.length ? tags : [DEFAULT_NOTE_TAG], data: old?.data || {}, createdAt: old?.createdAt || now, updatedAt: now };
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) entries[index] = entry; else entries.unshift(entry);
  inlineNoteDraft = ""; inlineNoteTags = [];
  persistLocal(); render(); closeModal("entry-modal"); showToast("小记已保存");
  if (cloud && session) await saveRemote(entry);
}
async function saveNoteTagsRemote() {
  persistNoteTagsLocal();
  if (!cloud || !session) return;
  const { error } = await cloud.from("user_settings").upsert({ user_id: session.user.id, note_tags: noteTags, updated_at: new Date().toISOString() });
  if (error) showToast(`标签已保存在本机，云端同步失败：${error.message}`);
}
async function loadNoteTagsRemote() {
  if (!cloud || !session) return;
  const localTags = noteTags;
  const usedTags = entries.filter((entry) => entry.kind === "notes").flatMap((entry) => entry.tags || []);
  const { data, error } = await cloud.from("user_settings").select("note_tags").eq("user_id", session.user.id).maybeSingle();
  if (error) {
    noteTags = normalizeNoteTags([...localTags, ...usedTags]);
    showToast("云端标签表尚未配置；请在 Supabase 重新运行更新后的 schema.sql");
  } else if (data) {
    noteTags = normalizeNoteTags([...(data.note_tags || []), ...usedTags]);
  } else {
    noteTags = normalizeNoteTags([...localTags, ...usedTags]);
    if (noteTags.length > 1) await saveNoteTagsRemote();
  }
  persistNoteTagsLocal();
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const old = entries.find((entry) => entry.id === form.elements.id.value);
  const kind = old?.kind || (currentView === "home" ? "notes" : currentView);
  if (kind === "notes") {
    await saveNoteRecord(form.elements.content.value, selectedNoteTags(), old?.id || "");
    return;
  }
  const id = old?.id || crypto.randomUUID();
  const now = new Date().toISOString();
  const data = { ...(old?.data || {}) };
  const body = form.elements.content.value.trim();
  if (kind === "skills") data.progress = Number(form.elements.progress.value || 0);
  if (kind === "assets") { data.category = form.elements.category.value.trim(); data.value = Number(form.elements.value.value || 0); data.currency = form.elements.currency.value; }
  if (kind === "novels") { data.project = form.elements.project.value.trim(); data.chapter = form.elements.chapter.value.trim() || "正文"; }
  const noteSelection = selectedNoteTags();
  const entry = { id, kind, title: kind === "notes" ? makeNoteTitle(body, now) : form.elements.title.value.trim(), content: body, tags: kind === "notes" ? (noteSelection.length ? noteSelection : [DEFAULT_NOTE_TAG]) : form.elements.tags.value.split(",").map((tag) => tag.trim()).filter(Boolean), data, createdAt: old?.createdAt || now, updatedAt: now };
  const index = entries.findIndex((item) => item.id === id);
  if (index >= 0) entries[index] = entry; else entries.unshift(entry);
  persistLocal(); render(); closeModal("entry-modal"); showToast("已保存到你的空间");
  if (cloud && session) await saveRemote(entry);
});
document.querySelector("#delete-entry").addEventListener("click", async (event) => {
  const id = event.currentTarget.dataset.entryId;
  const entry = entries.find((item) => item.id === id);
  if (!entry || !window.confirm(`删除「${entry.title}」？此操作无法撤销。`)) return;
  entries = entries.filter((item) => item.id !== id); persistLocal(); render(); closeModal("entry-modal"); showToast("记录已删除");
  await deleteRemote(id);
});
document.querySelector("#mobile-note-add").addEventListener("click", () => openEntry(null, "notes"));
document.querySelector("#tag-create-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.tag;
  const tag = input.value.trim();
  if (!tag) return;
  if (noteTags.some((item) => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) { showToast("这个标签已经存在"); return; }
  noteTags = [...noteTags, tag];
  await saveNoteTagsRemote();
  input.value = ""; renderTagManager(); renderNoteTagPicker(selectedNoteTags(), "note-tag-picker"); renderNoteTagPicker(inlineNoteTags, "note-tag-picker-inline"); showToast("标签已添加");
});
form.elements.progress.addEventListener("input", () => { document.querySelector("#progress-value").textContent = `${form.elements.progress.value}%`; });

document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", () => setView(item.dataset.view)));
document.querySelector("#global-search").addEventListener("input", (event) => { searchQuery = event.target.value.trim(); render(); });
document.querySelector("#global-search").addEventListener("keydown", (event) => { if (event.key === "Escape") { event.target.value = ""; searchQuery = ""; render(); } });
document.addEventListener("keydown", (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); document.querySelector("#global-search").focus(); } if (event.key === "Escape") { const openModal = document.querySelector(".modal-backdrop:not([hidden])"); if (openModal) closeModal(openModal.id); else if (novelFullscreen) { novelFullscreen = false; render(); } } });
document.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", () => closeModal(el.dataset.close)));
document.querySelectorAll(".modal-backdrop").forEach((el) => el.addEventListener("click", (event) => { if (event.target === el) closeModal(el.id); }));
document.querySelector("#mobile-menu").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("open"));
document.querySelector("#export-button").addEventListener("click", () => {
  const preCloudEntries = JSON.parse(localStorage.getItem(PRE_CLOUD_KEY) || "[]");
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), entries, noteTags, preCloudEntries }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `shipage-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(url); showToast("备份文件已导出");
});

function authUi() {
  const label = document.querySelector("#account-label");
  const subtitle = document.querySelector("#account-subtitle");
  const warning = document.querySelector("#auth-config-warning");
  const signout = document.querySelector("#signout-button");
  const passwordChange = document.querySelector("#password-change-button");
  const forgotPassword = document.querySelector("#forgot-password");
  if (session) {
    label.textContent = session.user.email; subtitle.textContent = "云端同步已开启";
    document.querySelector("#privacy-copy").textContent = "你的内容已登录保护";
    setSyncLabel("已连接云端"); signout.hidden = false;
  } else {
    label.textContent = "本地空间"; subtitle.textContent = configured() ? "点击连接云端同步" : "点击查看同步设置";
    document.querySelector("#privacy-copy").textContent = configured() ? "内容保存在当前设备" : "当前为本机保存模式";
    setSyncLabel("本机保存"); signout.hidden = true;
  }
  document.querySelector("#auth-form").hidden = Boolean(session);
  passwordChange.hidden = !session;
  forgotPassword.hidden = Boolean(session);
  warning.hidden = configured();
  document.querySelector("#auth-submit").disabled = !configured();
}
async function connectCloud() {
  if (!configured()) return;
  try {
    supabaseModule ||= await import("https://esm.sh/@supabase/supabase-js@2");
    cloud = supabaseModule.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    const { data } = await cloud.auth.getSession();
    if (data.session) await activateSession(data.session);
    cloud.auth.onAuthStateChange((_event, newSession) => { if (newSession) activateSession(newSession); else { session = null; authUi(); } });
  } catch (error) { showToast(`云端连接初始化失败：${error.message}`); }
}
async function activateSession(newSession) {
  const alreadyActive = session?.user?.id === newSession?.user?.id;
  session = newSession;
  authUi();
  if (alreadyActive) return;
  if (passwordSetupPending) showModal("password-modal");
  const localEntries = readLocal();
  if (localEntries.length && localStorage.getItem(MODE_KEY) !== "cloud" && !localStorage.getItem(PRE_CLOUD_KEY)) localStorage.setItem(PRE_CLOUD_KEY, JSON.stringify(localEntries));
  setSyncLabel("正在读取云端…", "busy");
  const { data, error } = await cloud.from("entries").select("*").order("updated_at", { ascending: false });
  if (error) { setSyncLabel("读取失败", "error"); showToast(`云端读取失败：${error.message}`); return; }
  entries = (data || []).map(rowToEntry); persistLocal(); await loadNoteTagsRemote(); render(); setSyncLabel("已同步");
  if (realtimeChannel) await cloud.removeChannel(realtimeChannel);
  realtimeChannel = cloud.channel(`entries-${session.user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "entries", filter: `user_id=eq.${session.user.id}` }, async () => {
    const { data: fresh, error: reloadError } = await cloud.from("entries").select("*").order("updated_at", { ascending: false });
    if (!reloadError) { entries = (fresh || []).map(rowToEntry); persistLocal(); render(); setSyncLabel("已同步"); }
  }).on("postgres_changes", { event: "*", schema: "public", table: "user_settings", filter: `user_id=eq.${session.user.id}` }, async () => {
    const selected = selectedNoteTags();
    await loadNoteTagsRemote(); renderNoteTagPicker(selected); renderTagManager();
  }).subscribe();
}
document.querySelector("#account-button").addEventListener("click", () => { document.querySelector("#auth-error").textContent = ""; document.querySelector("#auth-title").textContent = session ? "云端账号" : "连接云端同步"; showModal("auth-modal"); });
document.querySelector("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!cloud) return;
  const email = event.currentTarget.elements.email.value.trim(); const password = event.currentTarget.elements.password.value;
  document.querySelector("#auth-error").textContent = ""; document.querySelector("#auth-submit").disabled = true; document.querySelector("#auth-submit").textContent = "正在登录…";
  const { data, error } = await cloud.auth.signInWithPassword({ email, password });
  document.querySelector("#auth-submit").disabled = false; document.querySelector("#auth-submit").textContent = "登录并同步";
  if (error) { document.querySelector("#auth-error").textContent = error.message; return; }
  await activateSession(data.session); closeModal("auth-modal"); showToast("已连接云端，内容同步完成");
});
document.querySelector("#signout-button").addEventListener("click", async () => { if (!cloud) return; await cloud.auth.signOut(); session = null; entries = []; localStorage.removeItem(STORAGE_KEY); localStorage.setItem(MODE_KEY, "local"); render(); authUi(); closeModal("auth-modal"); showToast("已退出云端账号"); });
document.querySelector("#password-change-button").addEventListener("click", () => { document.querySelector("#password-form").reset(); document.querySelector("#password-error").textContent = ""; showModal("password-modal"); });
document.querySelector("#forgot-password").addEventListener("click", async () => {
  const email = document.querySelector("#auth-form").elements.email.value.trim();
  const status = document.querySelector("#reset-status");
  const button = document.querySelector("#forgot-password");
  if (!email) { status.textContent = "请先填写邮箱，再点击此按钮。"; document.querySelector("#auth-form").elements.email.focus(); return; }
  if (!cloud) { status.textContent = "云端连接尚未就绪。请刷新网页；若仍出现此提示，检查网络是否能访问 Supabase。"; return; }
  status.textContent = "正在向 Supabase 请求发送邮件…";
  button.disabled = true; button.textContent = "正在发送…";
  try {
    const { error } = await cloud.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) { status.textContent = `发送失败：${error.message}`; showToast("密码重设邮件未能发送"); }
    else { status.textContent = "Supabase 已接受请求。请检查收件箱和垃圾邮件；若没有邮件，请检查 Supabase Auth 日志及邮件发送限制。"; showToast("重设密码请求已提交"); }
  } catch (error) {
    status.textContent = `连接失败：${error?.message || "请检查网络后重试"}`;
    showToast("无法连接 Supabase");
  } finally {
    button.disabled = false; button.textContent = "忘记密码 / 重新设置密码";
  }
});
document.querySelector("#password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = event.currentTarget.elements.password.value;
  if (password !== event.currentTarget.elements.confirm.value) { document.querySelector("#password-error").textContent = "两次输入的密码不一致。"; return; }
  document.querySelector("#password-error").textContent = "";
  document.querySelector("#password-submit").disabled = true; document.querySelector("#password-submit").textContent = "正在保存…";
  const { error } = await cloud.auth.updateUser({ password });
  document.querySelector("#password-submit").disabled = false; document.querySelector("#password-submit").textContent = "保存密码";
  if (error) { document.querySelector("#password-error").textContent = error.message; return; }
  passwordSetupPending = false;
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  closeModal("password-modal"); closeModal("auth-modal"); showToast("登录密码已设置");
});

authUi(); render(); connectCloud();
