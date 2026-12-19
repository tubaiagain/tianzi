import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { OverlayStore } from "./overlay-store.js?v=drawer-redesign-1";
import {
  setKnowledgeContext,
  renderKnowledgeWorkspace,
  bindKnowledgeWorkspace,
  createKnowledgePage,
  openKnowledgePage,
  openKnowledgeTrash,
  openCommandPalette,
  blocksToPlainText,
  htmlToKnowledgeBlocks,
  getActiveKbId,
  setActiveKbId,
  handleKnowledgeBack,
  migrateKnowledgeEntries,
  openCreateKnowledgeBaseModal
} from "./knowledge.js?v=confirm-motion-1";
import {
  extractPastedLinkData,
  needsLinkTitleHydration,
  normalizeDisplayMode,
  createWebLinkData,
  readLinkDataFromElement,
  applyLinkDataToElement,
  renderWebLinkHtml,
  sanitizeAnchorElement,
  fetchLinkMetadata,
  showLinkQuickBar,
  refreshLinkFloatingUi,
  closeLinkFloatingUi,
  bindLinkHoverScope,
  bindGlobalBrokenImageGuard
} from "./link-rich.js?v=confirm-motion-1";

const APP_WEB_VERSION = "2026.11.30.2";
const APP_WEB_UPDATED_AT = "2026-11-30 21:28";
const DEFAULT_VIEW_KEY = "tianzi.default-view.v1";
const NAV_ORDER_KEY = "tianzi.nav-order.v1";
const MOBILE_BOTTOM_NAV_KEY = "tianzi.mobile-bottom-nav.v1";
const MOBILE_BOTTOM_NAV_DEFAULT_ORDER = ["daily", "todos", "notes", "knowledge", "custom"];
const WORKSPACE_BINDABLE_VIEWS = ["home", "knowledge", "notes", "skills", "assets", "novels", "todos"];
const NOTE_DELETE_AFTER_CONVERT_KEY = "tianzi.note-delete-after-convert.v1";
const TODO_LIST_SCOPE_KEY = "tianzi.todo-list-scope.v1";
const TODO_VIEW_KEY = "tianzi.todo-view.v1";
const TODO_TAG_FILTER_KEY = "tianzi.todo-tag-filter.v1";
const STORAGE_KEY = "shipage.entries.v1";
const PRE_CLOUD_KEY = `${STORAGE_KEY}.pre-cloud`;
const MODE_KEY = "shipage.mode.v1";
const NOTE_TAGS_KEY = "tianzi.note-tags.v1";
const NOTE_PINNED_TAGS_KEY = "tianzi.note-pinned-tags.v1";
const NOTE_DRAFT_KEY = "tianzi.note-draft.v1";
const NOTE_PENDING_SYNC_KEY = "tianzi.note-pending-sync.v1";
const PENDING_DELETE_KEY = "tianzi.pending-delete.v1";
const DEFAULT_NOTE_TAG = "随笔";
const DRAFT_NOTE_TAG = "草稿";
const DEFAULT_NOTE_TAGS = [DEFAULT_NOTE_TAG, DRAFT_NOTE_TAG];
const names = { home: "总览", knowledge: "知识库", notes: "小记", skills: "技能点", assets: "财产管理", novels: "小说创作", todos: "待办", daily: "日常" };
const symbols = { home: "⌂", knowledge: "▤", notes: "✎", skills: "◈", assets: "◉", novels: "▧", todos: "☑", daily: "☀" };
const descriptions = { knowledge: "收藏知识，让思考彼此连接。", notes: "随手记下正在发生的想法。", skills: "记录正在练习与掌握的能力。", assets: "轻量整理个人资产概览。", novels: "收纳故事、章节与灵感。" };
const form = document.querySelector("#entry-form");
const content = document.querySelector("#content");
const toastElement = document.querySelector("#toast");
let cloud = null;
let session = null;
let entries = readLocal();
if (migrateKnowledgeEntries(entries)) persistLocal();
let noteTags = readNoteTags();
let pinnedNoteTags = readPinnedNoteTags();
function getDefaultInitialView() {
  const stored = localStorage.getItem(DEFAULT_VIEW_KEY);
  if (stored && names[stored]) return stored;
  return window.matchMedia?.("(max-width: 700px)").matches ? "notes" : "home";
}
let currentView = getDefaultInitialView();
let searchQuery = "";
let realtimeChannel = null;
let lastCloudSyncAt = 0;
let cloudSyncPromise = null;
let toastTimer;
let supabaseModule;
let passwordSetupPending = ["invite", "recovery"].includes(new URLSearchParams(window.location.hash.slice(1)).get("type"));
let inlineNoteDraft = "";
let inlineNoteTags = [];
let activeNoteTagFilter = "";
let activeModalNoteState = null;
let noteModalSubmitting = false;
let inlineNoteSubmitting = false;
let interruptedDraftsRecovered = false;
let modalNoteBound = false;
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
const TODO_INBOX_ID = "inbox";
const TODO_VALID_VIEWS = new Set(["all", "active", "completed", "today", "tomorrow", "next7", "overdue", "trash"]);
let todoView = readStoredTodoView();
let pendingStoredTodoListScope = readStoredTodoListScope();
let todoListScope = resolveTodoListScope(pendingStoredTodoListScope);
if (todoListScope === pendingStoredTodoListScope) pendingStoredTodoListScope = "";
let pendingStoredTodoTagFilterId = readStoredTodoTagFilter();
let todoTagFilterId = resolveTodoTagFilter(pendingStoredTodoTagFilterId, todoListScope);
if (todoTagFilterId === pendingStoredTodoTagFilterId) pendingStoredTodoTagFilterId = "";
let todoMode = "list";
let todoSort = "created";
let todoWeekOffset = 0;
let todoDialogAction = "";
let todoDialogId = "";
let todoDialogSubmitted = false;
let todoQuickSubmitting = false;
let todoListNameCache = new Map();
let todoLabelNameCache = new Map();
const TODO_REMINDER_KEY = "tianzi.todo-reminded.v1";
let localPersistFrame = 0;
let localPersistTimer = 0;
let spaceOverlayOpenTimer = 0;
let spaceOverlayCloseTimer = 0;
let spaceOverlayHovering = false;
let spaceOverlayController = null;

function readLocal() {
  try { const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}
function readStoredTodoListScope() {
  try { return String(localStorage.getItem(TODO_LIST_SCOPE_KEY) || "all").trim() || "all"; }
  catch { return "all"; }
}
function isValidTodoListScope(scope) {
  if (scope === "all" || scope === TODO_INBOX_ID) return true;
  return entries.some((entry) => entry.kind === "todos" && entry.data?.entityType === "list" && !entry.data?.trashedAt && entry.id === scope);
}
function resolveTodoListScope(scope) {
  return isValidTodoListScope(scope) ? scope : "all";
}
function persistTodoListScope(scope = todoListScope) {
  const next = String(scope || "all").trim() || "all";
  try { localStorage.setItem(TODO_LIST_SCOPE_KEY, next); } catch {}
}
function readStoredTodoView() {
  try {
    const stored = String(localStorage.getItem(TODO_VIEW_KEY) || "all").trim();
    return TODO_VALID_VIEWS.has(stored) ? stored : "all";
  } catch { return "all"; }
}
function persistTodoView(view = todoView) {
  const next = TODO_VALID_VIEWS.has(view) ? view : "all";
  try { localStorage.setItem(TODO_VIEW_KEY, next); } catch {}
}
function readStoredTodoTagFilter() {
  try { return String(localStorage.getItem(TODO_TAG_FILTER_KEY) || "").trim(); }
  catch { return ""; }
}
function isValidTodoTagFilter(tagId, scope = todoListScope) {
  if (!tagId || tagId === "__untagged__") return true;
  const labelScopeId = scope === "all" ? TODO_INBOX_ID : scope;
  return entries.some((entry) => (
    entry.kind === "todos"
    && entry.data?.entityType === "tag"
    && !entry.data?.trashedAt
    && entry.data?.listId === labelScopeId
    && entry.id === tagId
  ));
}
function resolveTodoTagFilter(tagId, scope = todoListScope) {
  return isValidTodoTagFilter(tagId, scope) ? tagId : "";
}
function persistTodoTagFilter(tagId = todoTagFilterId) {
  const next = String(tagId || "").trim();
  try { localStorage.setItem(TODO_TAG_FILTER_KEY, next); } catch {}
}
function syncStoredTodoListScopeAfterLoad() {
  if (pendingStoredTodoListScope) {
    if (isValidTodoListScope(pendingStoredTodoListScope)) {
      todoListScope = pendingStoredTodoListScope;
      pendingStoredTodoListScope = "";
    } else if (!cloud || !session || lastCloudSyncAt > 0) {
      pendingStoredTodoListScope = "";
      todoListScope = "all";
      persistTodoListScope("all");
    }
  } else if (!isValidTodoListScope(todoListScope)) {
    todoListScope = "all";
    persistTodoListScope("all");
  }
  if (pendingStoredTodoTagFilterId) {
    if (isValidTodoTagFilter(pendingStoredTodoTagFilterId, todoListScope)) {
      todoTagFilterId = pendingStoredTodoTagFilterId;
      pendingStoredTodoTagFilterId = "";
    } else if (!pendingStoredTodoListScope && (!cloud || !session || lastCloudSyncAt > 0)) {
      pendingStoredTodoTagFilterId = "";
      todoTagFilterId = "";
      persistTodoTagFilter("");
    }
  } else if (!isValidTodoTagFilter(todoTagFilterId, todoListScope)) {
    todoTagFilterId = "";
    persistTodoTagFilter("");
  }
}
function normalizeNoteTags(tags = []) {
  const cleaned = (Array.isArray(tags) ? tags : []).map((tag) => String(tag).trim()).filter(Boolean);
  return [...DEFAULT_NOTE_TAGS, ...new Set(cleaned.filter((tag) => !DEFAULT_NOTE_TAGS.includes(tag)))];
}
function readNoteTags() {
  try {
    const stored = JSON.parse(localStorage.getItem(NOTE_TAGS_KEY) || "[]");
    const used = entries.filter((entry) => entry.kind === "notes" && !entry.data?.trashedAt).flatMap((entry) => entry.tags || []);
    return normalizeNoteTags([...stored, ...used]);
  } catch { return [...DEFAULT_NOTE_TAGS]; }
}
function persistNoteTagsLocal() { localStorage.setItem(NOTE_TAGS_KEY, JSON.stringify(noteTags)); }
function readPinnedNoteTags() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTE_PINNED_TAGS_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    return parsed
      .map((tag) => String(tag || "").trim())
      .filter((tag) => tag && !DEFAULT_NOTE_TAGS.includes(tag) && noteTags.includes(tag) && !seen.has(tag) && seen.add(tag));
  } catch { return []; }
}
function persistPinnedNoteTagsLocal() {
  localStorage.setItem(NOTE_PINNED_TAGS_KEY, JSON.stringify(pinnedNoteTags));
}
function prunePinnedNoteTags() {
  const valid = new Set(noteTags.filter((tag) => !DEFAULT_NOTE_TAGS.includes(tag)));
  const seen = new Set();
  pinnedNoteTags = pinnedNoteTags.filter((tag) => valid.has(tag) && !seen.has(tag) && seen.add(tag));
  persistPinnedNoteTagsLocal();
}
function getNoteTagStats() {
  const stats = new Map();
  entries.forEach((entry) => {
    if (entry.kind !== "notes" || entry.data?.trashedAt) return;
    const ts = Date.parse(entry.updatedAt || entry.createdAt || "") || 0;
    const tags = Array.isArray(entry.tags) ? [...new Set(entry.tags)] : [];
    tags.forEach((tag) => {
      const prev = stats.get(tag) || { count: 0, latestAt: 0 };
      prev.count += 1;
      if (ts > prev.latestAt) prev.latestAt = ts;
      stats.set(tag, prev);
    });
  });
  return stats;
}
function getOrderedCustomNoteTags(stats = getNoteTagStats()) {
  const custom = noteTags.filter((tag) => !DEFAULT_NOTE_TAGS.includes(tag));
  const pinnedSet = new Set(pinnedNoteTags);
  const pinned = pinnedNoteTags.filter((tag) => custom.includes(tag));
  const rest = custom
    .filter((tag) => !pinnedSet.has(tag))
    .map((tag, index) => ({ tag, index, count: stats.get(tag)?.count || 0, latestAt: stats.get(tag)?.latestAt || 0 }))
    .sort((a, b) => (b.count - a.count) || (b.latestAt - a.latestAt) || (a.index - b.index))
    .map((item) => item.tag);
  return [...pinned, ...rest];
}
function getOrderedNoteTags(stats = getNoteTagStats()) {
  const custom = getOrderedCustomNoteTags(stats);
  const pinnedSet = new Set(pinnedNoteTags);
  const pinned = custom.filter((tag) => pinnedSet.has(tag));
  const unpinnedCustom = custom.filter((tag) => !pinnedSet.has(tag));
  return [...pinned, ...DEFAULT_NOTE_TAGS, ...unpinnedCustom];
}
function refreshAllNoteTagPickers() {
  const modalAuto = document.getElementById("note-tag-picker")?.dataset.autoDefaultTag === "1";
  const inlineAuto = document.getElementById("note-tag-picker-inline")?.dataset.autoDefaultTag === "1";
  const modalSelected = selectedNoteTags("note-tag-picker");
  const inlineSelected = selectedNoteTags("note-tag-picker-inline");
  renderNoteTagPicker(modalAuto ? [DEFAULT_NOTE_TAG] : modalSelected, "note-tag-picker", { autoDefault: modalAuto });
  renderNoteTagPicker(inlineAuto ? [DEFAULT_NOTE_TAG] : (inlineSelected.length ? inlineSelected : inlineNoteTags), "note-tag-picker-inline", { autoDefault: inlineAuto });
}
function persistLocal() { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); localStorage.setItem(MODE_KEY, cloud && session ? "cloud" : "local"); }
function schedulePersistLocal() {
  if (localPersistFrame || localPersistTimer) return;
  localPersistFrame = requestAnimationFrame(() => {
    localPersistFrame = 0;
    localPersistTimer = window.setTimeout(() => { localPersistTimer = 0; persistLocal(); }, 0);
  });
}
function flushScheduledPersist() {
  if (!localPersistFrame && !localPersistTimer) return;
  cancelAnimationFrame(localPersistFrame); clearTimeout(localPersistTimer);
  localPersistFrame = 0; localPersistTimer = 0; persistLocal();
}
window.addEventListener("pagehide", () => {
  closeMobileSidebar();
  flushNotesOnExit();
  flushScheduledPersist();
});
window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    closeMobileSidebar();
    syncNoteDraftsSnapshot();
  } else if (document.visibilityState === "visible") {
    closeMobileSidebar();
    void handleAppResume();
  }
});
window.addEventListener("blur", () => {
  closeSpaceOverlay();
});
window.addEventListener("focus", () => { void handleAppResume(); });
window.addEventListener("online", () => { void handleAppResume(true); });
window.addEventListener("pageshow", (event) => {
  closeMobileSidebar();
  if (event.persisted) void handleAppResume(true);
});
function configured() { return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY); }
function esc(value = "") { return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function safeReferenceUrl(value) { try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; } catch { return ""; } }
const NOTE_RICH_TAG_PATTERN = /<\/?(?:strong|b|em|i|u|mark|s|strike|del|ul|ol|li|br|p|div|span|a)\b/i;
function createNoteTodoItemElement(doc, text = "", done = false) {
  const item = doc.createElement("div");
  item.className = "note-todo-item";
  item.setAttribute("data-todo", "1");
  item.setAttribute("data-done", done ? "1" : "0");
  const check = doc.createElement("span");
  check.className = "note-todo-check";
  check.setAttribute("data-todo-check", "1");
  check.setAttribute("contenteditable", "false");
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", done ? "true" : "false");
  const label = doc.createElement("span");
  label.className = "note-todo-text";
  label.setAttribute("data-todo-text", "1");
  if (text) label.textContent = text;
  else label.appendChild(doc.createElement("br"));
  item.append(check, label);
  return item;
}
function sanitizeNoteHtml(html = "") {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  const allowed = new Set(["B", "STRONG", "I", "EM", "U", "MARK", "S", "STRIKE", "DEL", "UL", "OL", "LI", "BR", "P", "DIV", "SPAN", "A"]);
  const ignored = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
  const clean = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      if (ignored.has(child.tagName)) { child.remove(); return; }
      if (!allowed.has(child.tagName)) {
        clean(child);
        const frag = parsed.createDocumentFragment();
        while (child.firstChild) frag.appendChild(child.firstChild);
        child.replaceWith(frag);
        return;
      }
      if (child.tagName === "A") {
        if (sanitizeAnchorElement(parsed, child)) return;
        const txt = parsed.createTextNode(child.textContent || "");
        child.replaceWith(txt);
        return;
      }
      if (child.tagName === "DIV" && child.dataset.todo === "1") {
        const isDone = child.dataset.done === "1";
        [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name));
        child.className = "note-todo-item";
        child.setAttribute("data-todo", "1");
        child.setAttribute("data-done", isDone ? "1" : "0");
        clean(child);
        if (!child.querySelector('[data-todo-check="1"]')) {
          const check = parsed.createElement("span");
          check.className = "note-todo-check";
          check.setAttribute("data-todo-check", "1");
          check.setAttribute("contenteditable", "false");
          check.setAttribute("role", "checkbox");
          check.setAttribute("aria-checked", isDone ? "true" : "false");
          child.prepend(check);
        }
        return;
      }
      if (child.tagName === "SPAN" && child.dataset.todoCheck === "1") {
        const parentDone = child.closest('[data-todo="1"]')?.dataset.done === "1";
        [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name));
        child.className = "note-todo-check";
        child.setAttribute("data-todo-check", "1");
        child.setAttribute("contenteditable", "false");
        child.setAttribute("role", "checkbox");
        child.setAttribute("aria-checked", parentDone ? "true" : "false");
        child.textContent = "";
        return;
      }
      if (child.tagName === "SPAN" && child.dataset.todoText === "1") {
        [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name));
        child.className = "note-todo-text";
        child.setAttribute("data-todo-text", "1");
        clean(child);
        return;
      }
      if (child.tagName === "SPAN") {
        clean(child);
        const frag = parsed.createDocumentFragment();
        while (child.firstChild) frag.appendChild(child.firstChild);
        child.replaceWith(frag);
        return;
      }
      if (child.tagName === "MARK") {
        clean(child);
        if (!child.textContent.replace(/\u200B/g, "") && !child.querySelector("a.tz-web-link")) {
          child.remove();
          return;
        }
        [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name));
        return;
      }
      [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name));
      clean(child);
    });
  };
  clean(root);
  if (!root.querySelector("ul, ol, a.tz-web-link, [data-todo='1']") && !root.textContent.replace(/\u200B/g, "").trim()) return "";
  return root.innerHTML;
}
function notePlainText(value = "", richText = false) {
  const raw = String(value || "");
  if (!raw) return "";
  if (!richText && !NOTE_RICH_TAG_PATTERN.test(raw)) return raw;
  const parsed = new DOMParser().parseFromString(`<div>${raw}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  const blocks = new Set(["P", "DIV", "LI", "UL", "OL"]);
  let out = "";
  const walk = (node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) { out += child.textContent.replace(/\u200B/g, ""); return; }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      if (child.dataset?.todoCheck === "1") return;
      if (child.tagName === "BR") { out += "\n"; return; }
      const isTodo = child.tagName === "DIV" && child.dataset?.todo === "1";
      const isBlock = blocks.has(child.tagName);
      if (isBlock && out && !out.endsWith("\n")) out += "\n";
      if (isTodo) out += child.dataset.done === "1" ? "☑ " : "☐ ";
      walk(child);
      if (isBlock && out && !out.endsWith("\n")) out += "\n";
    });
  };
  walk(root);
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
function noteDisplayHtml(entry) {
  const raw = String(entry?.content || "");
  if (!raw) return esc(entry?.title || "");
  if (entry?.data?.richText || NOTE_RICH_TAG_PATTERN.test(raw)) return sanitizeNoteHtml(raw) || esc(notePlainText(raw, true));
  return esc(raw).replace(/\n/g, "<br>");
}
function hasNoteContent(html = "") {
  return Boolean(notePlainText(html, true).trim());
}
function noteToolbarMarkup(id = "") {
  return `<div class="note-rich-toolbar"${id ? ` id="${id}"` : ""} role="toolbar" aria-label="小记格式工具栏">
    <button type="button" data-note-format="bold" title="加粗 (Ctrl/Cmd+B)" aria-label="加粗"><b>B</b></button>
    <button type="button" data-note-format="insertOrderedList" title="序号排列 (Ctrl/Cmd+Shift+7)" aria-label="序号排列"><svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true"><text x="1.5" y="6.2" font-size="5.5" font-weight="700" fill="currentColor">1</text><text x="1.5" y="11" font-size="5.5" font-weight="700" fill="currentColor">2</text><text x="1.5" y="15.8" font-size="5.5" font-weight="700" fill="currentColor">3</text><path d="M7.5 4.5h8M7.5 9.2h8M7.5 14h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
    <button type="button" data-note-format="insertUnorderedList" title="点排列 (Ctrl/Cmd+Shift+8)" aria-label="点排列"><svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true"><circle cx="3.2" cy="4.5" r="1.3" fill="currentColor"/><circle cx="3.2" cy="9.2" r="1.3" fill="currentColor"/><circle cx="3.2" cy="14" r="1.3" fill="currentColor"/><path d="M7.5 4.5h8M7.5 9.2h8M7.5 14h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
    <button type="button" data-note-format="italic" title="斜体 (Ctrl/Cmd+I)" aria-label="斜体"><i>I</i></button>
    <button type="button" data-note-format="todo" title="待办清单 (Ctrl/Cmd+Shift+L)" aria-label="待办"><svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.6" y="2.6" width="12.8" height="12.8" rx="3"/><path d="M5.9 9.2l2.2 2.2 4.1-4.3"/></svg></button>
    <button type="button" data-note-format="strikeThrough" title="中间划线 (Ctrl/Cmd+Shift+X)" aria-label="中间划线"><s>S</s></button>
  </div>`;
}
function normalizeEmptyRichEditor(editor) {
  if (!editor || editor.querySelector("ul, ol")) return;
  if (!editor.textContent.replace(/\u200B/g, "").trim()) editor.innerHTML = "";
}
function isEmptyListItem(li) {
  return Boolean(li && !li.textContent.replace(/\u200B/g, "").trim());
}
function updateSavedNoteWebLink(linkId, updater) {
  let updatedAny = false;
  for (const entry of entries) {
    if (entry.kind !== "notes" || !(entry.content || "").includes(`data-link-id="${linkId}"`)) continue;
    const div = document.createElement("div");
    div.innerHTML = entry.content || "";
    const aEl = div.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
    if (!aEl) continue;
    const cur = readLinkDataFromElement(aEl);
    if (!cur) continue;
    const nextData = updater(cur);
    if (!nextData) continue;
    applyLinkDataToElement(aEl, nextData);
    const cleanHtml = sanitizeNoteHtml(div.innerHTML);
    if (!cleanHtml) continue;
    entry.content = cleanHtml;
    entry.title = makeNoteTitle(cleanHtml, entry.createdAt || entry.updatedAt);
    entry.updatedAt = new Date().toISOString();
    markPendingSync(entry.id);
    const cardEl = document.querySelector(`.note-card[data-note-card="${CSS.escape(entry.id)}"]`);
    if (cardEl) {
      const domA = cardEl.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
      if (domA) {
        applyLinkDataToElement(domA, nextData);
        refreshLinkFloatingUi(linkId, domA);
      }
      updateNoteCardCollapse(cardEl);
    }
    if (cloud && session) void saveRemote(entry).then((ok) => { if (ok) clearPendingSync(entry.id); });
    updatedAny = true;
  }
  if (updatedAny) schedulePersistLocal();
  return updatedAny;
}
function hydrateNoteLinkMetadata(linkId, url, { editor = null, onChange = null } = {}) {
  if (!linkId || !url) return;
  fetchLinkMetadata(url).then((meta) => {
    if (!meta) return;
    const mergeMeta = (cur) => {
      const shouldUpdateTitle = Boolean(
        meta.siteTitle && (!cur.siteTitle || meta.hasPageTitle || needsLinkTitleHydration(cur))
      );
      return createWebLinkData(cur.url, {
        ...cur,
        siteTitle: shouldUpdateTitle ? meta.siteTitle : cur.siteTitle,
        description: meta.description || cur.description,
        favicon: meta.favicon || cur.favicon,
        coverImage: meta.coverImage || cur.coverImage
      });
    };
    const liveEl = editor?.isConnected ? editor.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`) : null;
    if (liveEl) {
      const cur = readLinkDataFromElement(liveEl);
      if (cur) {
        applyLinkDataToElement(liveEl, mergeMeta(cur));
        onChange?.();
        refreshLinkFloatingUi(linkId, liveEl);
      }
    }
    updateSavedNoteWebLink(linkId, mergeMeta);
  });
}
function bindNoteRichEditor(editor, toolbar, { onChange, onSubmitShortcut } = {}) {
  if (!editor || !toolbar) return;
  bindGlobalBrokenImageGuard();
  const applyNoteEditorLinkMode = (linkId, nextMode, { customText } = {}) => {
    const target = editor.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
    if (!target) return;
    const cur = readLinkDataFromElement(target);
    if (!cur) return;
    const mode = normalizeDisplayMode(nextMode, { allowCard: false });
    const nextData = createWebLinkData(cur.url, {
      ...cur,
      displayMode: mode,
      prevInlineMode: mode,
      customText: customText !== undefined ? customText : cur.customText
    });
    applyLinkDataToElement(target, nextData);
    normalizeEmptyRichEditor(editor);
    updateToolbarState();
    onChange?.();
    refreshLinkFloatingUi(linkId, target);
    if (mode === "title" && needsLinkTitleHydration(nextData)) {
      hydrateNoteLinkMetadata(linkId, nextData.url, { editor, onChange });
    }
  };
  const removeNoteEditorLink = (linkId) => {
    const target = editor.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
    if (!target) return;
    target.remove();
    normalizeEmptyRichEditor(editor);
    updateToolbarState();
    onChange?.();
  };
  bindLinkHoverScope(editor, () => ({
    scope: "notes",
    canRemove: true,
    onModeChange: applyNoteEditorLinkMode,
    onRemove: removeNoteEditorLink,
    onNotify: showToast
  }));
  const placeCaretInTodoText = (todoEl, atStart = false) => {
    const label = todoEl?.querySelector('[data-todo-text="1"]') || todoEl;
    if (!label) return;
    const range = document.createRange();
    range.selectNodeContents(label);
    range.collapse(atStart || !label.textContent.replace(/\u200B/g, "").trim());
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };
  const unwrapTodoItem = (todoEl) => {
    const label = todoEl.querySelector('[data-todo-text="1"]');
    const line = document.createElement("div");
    if (label && label.innerHTML && label.textContent.replace(/\u200B/g, "").trim()) {
      line.innerHTML = label.innerHTML;
    } else {
      line.appendChild(document.createElement("br"));
    }
    todoEl.replaceWith(line);
    const range = document.createRange();
    range.selectNodeContents(line);
    range.collapse(!line.textContent.trim());
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };
  const toggleTodoLine = () => {
    editor.focus();
    const sel = window.getSelection();
    const anchor = sel?.rangeCount ? sel.anchorNode : null;
    const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
    const existingTodo = anchorEl?.closest('[data-todo="1"]');
    if (existingTodo && editor.contains(existingTodo)) {
      unwrapTodoItem(existingTodo);
      normalizeEmptyRichEditor(editor);
      updateToolbarState();
      onChange?.();
      return;
    }
    let block = anchorEl && anchorEl !== editor ? anchorEl.closest("div, p, li") : null;
    if (block && block.tagName === "LI") block = null;
    if (block && editor.contains(block) && block.parentElement === editor) {
      const item = createNoteTodoItemElement(document, "", false);
      const label = item.querySelector('[data-todo-text="1"]');
      const hasContent = block.textContent.replace(/\u200B/g, "").trim() || block.querySelector("a.tz-web-link");
      if (hasContent) label.innerHTML = block.innerHTML;
      block.replaceWith(item);
      placeCaretInTodoText(item, false);
    } else if (!editor.textContent.replace(/\u200B/g, "").trim() && !editor.querySelector('[data-todo="1"], ul, ol')) {
      editor.innerHTML = "";
      const item = createNoteTodoItemElement(document, "", false);
      editor.appendChild(item);
      placeCaretInTodoText(item, true);
    } else if (sel?.rangeCount && editor.contains(sel.getRangeAt(0).startContainer)) {
      const range = sel.getRangeAt(0);
      const item = createNoteTodoItemElement(document, "", false);
      const firstChild = editor.firstChild;
      if (firstChild && firstChild.nodeType === Node.TEXT_NODE) {
        const label = item.querySelector('[data-todo-text="1"]');
        label.innerHTML = "";
        label.textContent = firstChild.nodeValue || "";
        firstChild.replaceWith(item);
      } else {
        range.collapse(false);
        range.insertNode(item);
      }
      placeCaretInTodoText(item, false);
    } else {
      const item = createNoteTodoItemElement(document, "", false);
      editor.appendChild(item);
      placeCaretInTodoText(item, true);
    }
    updateToolbarState();
    onChange?.();
  };
  const exitHighlightAtCaret = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
    const existingMark = startEl?.closest("mark");
    if (!existingMark || !editor.contains(existingMark)) return false;
    if (range.collapsed) {
      const hasVisible = Boolean(existingMark.textContent.replace(/\u200B/g, "").trim() || existingMark.querySelector("a.tz-web-link"));
      if (!hasVisible) {
        const parent = existingMark.parentNode;
        const placeholder = document.createTextNode("");
        parent.replaceChild(placeholder, existingMark);
        const r = document.createRange();
        r.setStart(placeholder, 0);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      } else {
        let after = existingMark.nextSibling;
        if (!after || after.nodeType !== Node.TEXT_NODE) {
          after = document.createTextNode("\u200B");
          existingMark.after(after);
        } else if (!after.nodeValue) {
          after.nodeValue = "\u200B";
        }
        const r = document.createRange();
        r.setStart(after, after.nodeValue.startsWith("\u200B") ? 1 : 0);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return true;
    }
    if (existingMark.contains(range.endContainer)) {
      const parent = existingMark.parentNode;
      const frag = document.createDocumentFragment();
      while (existingMark.firstChild) frag.appendChild(existingMark.firstChild);
      const first = frag.firstChild;
      const last = frag.lastChild;
      parent.replaceChild(frag, existingMark);
      if (first && last) {
        const nextRange = document.createRange();
        nextRange.setStartBefore(first);
        nextRange.setEndAfter(last);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
      return true;
    }
    return false;
  };
  const toggleHighlight = () => {
    editor.focus();
    let sel = window.getSelection();
    if (!sel || !sel.rangeCount || !editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const fallbackRange = document.createRange();
      fallbackRange.selectNodeContents(editor);
      fallbackRange.collapse(false);
      sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(fallbackRange);
    }
    const range = sel.getRangeAt(0);
    if (exitHighlightAtCaret()) {
      updateToolbarState();
      onChange?.();
      return;
    }
    const mark = document.createElement("mark");
    if (range.collapsed) {
      const zwsp = document.createTextNode("\u200B");
      mark.appendChild(zwsp);
      range.insertNode(mark);
      const nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      updateToolbarState();
      onChange?.();
      return;
    }
    try {
      range.surroundContents(mark);
    } catch {
      const contents = range.extractContents();
      mark.appendChild(contents);
      range.insertNode(mark);
    }
    const nextRange = document.createRange();
    nextRange.selectNodeContents(mark);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    updateToolbarState();
    onChange?.();
  };
  const isCommandActive = (command) => {
    const sel = window.getSelection();
    const anchor = sel?.rangeCount ? sel.anchorNode : null;
    const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
    if (command === "todo") return Boolean(anchorEl?.closest('[data-todo="1"]') && editor.contains(anchorEl.closest('[data-todo="1"]')));
    if (command === "highlight") return Boolean(anchorEl?.closest("mark") && editor.contains(anchorEl.closest("mark")));
    try { return Boolean(document.queryCommandState(command)); } catch { return false; }
  };
  const clearOtherActiveFormats = (keepCommand) => {
    const inlineCmds = ["bold", "italic", "underline", "strikeThrough"];
    inlineCmds.forEach((cmd) => {
      if (cmd !== keepCommand && isCommandActive(cmd)) {
        try { document.execCommand(cmd, false, null); } catch {}
      }
    });
    if (keepCommand !== "highlight" && isCommandActive("highlight")) {
      exitHighlightAtCaret();
    }
    if (keepCommand !== "todo" && isCommandActive("todo")) {
      const sel = window.getSelection();
      const anchor = sel?.rangeCount ? sel.anchorNode : null;
      const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
      const existingTodo = anchorEl?.closest('[data-todo="1"]');
      if (existingTodo && editor.contains(existingTodo)) unwrapTodoItem(existingTodo);
    }
    ["insertOrderedList", "insertUnorderedList"].forEach((cmd) => {
      if (cmd !== keepCommand && isCommandActive(cmd)) {
        try { document.execCommand(cmd, false, null); } catch {}
      }
    });
  };
  const updateToolbarState = () => {
    if (document.activeElement !== editor && !toolbar.contains(document.activeElement)) return;
    toolbar.querySelectorAll("[data-note-format]").forEach((button) => {
      const active = isCommandActive(button.dataset.noteFormat);
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };
  const runFormat = (command) => {
    editor.focus();
    const wasActive = isCommandActive(command);
    if (!wasActive) {
      clearOtherActiveFormats(command);
    }
    if (command === "todo") { toggleTodoLine(); return; }
    if (command === "highlight") { toggleHighlight(); return; }
    try { document.execCommand("defaultParagraphSeparator", false, "div"); } catch {}
    document.execCommand(command, false, null);
    normalizeEmptyRichEditor(editor);
    updateToolbarState();
    onChange?.();
  };
  editor.addEventListener("click", (event) => {
    const checkEl = event.target.closest('[data-todo-check="1"]');
    if (!checkEl || !editor.contains(checkEl)) return;
    event.preventDefault();
    event.stopPropagation();
    const item = checkEl.closest('[data-todo="1"]');
    if (!item) return;
    const nextDone = item.dataset.done !== "1";
    item.dataset.done = nextDone ? "1" : "0";
    checkEl.setAttribute("aria-checked", String(nextDone));
    onChange?.();
  });
  toolbar.querySelectorAll("[data-note-format]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => runFormat(button.dataset.noteFormat));
  });
  editor.addEventListener("input", () => {
    normalizeEmptyRichEditor(editor);
    updateToolbarState();
    onChange?.();
  });
  editor.addEventListener("keyup", updateToolbarState);
  editor.addEventListener("mouseup", updateToolbarState);
  editor.addEventListener("focus", updateToolbarState);
  editor.addEventListener("paste", (event) => {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    event.preventDefault();
    const html = clipboard.getData("text/html");
    const text = clipboard.getData("text/plain");
    const pastedLink = extractPastedLinkData(text, html);
    if (pastedLink?.url) {
      const linkData = createWebLinkData(pastedLink.url, { displayMode: "url", siteTitle: pastedLink.title || "" });
      const linkHtml = renderWebLinkHtml(linkData);
      const sel = window.getSelection();
      let inserted = null;
      if (sel && sel.rangeCount && editor.contains(sel.getRangeAt(0).startContainer)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const frag = range.createContextualFragment(linkHtml);
        inserted = frag.firstElementChild;
        range.insertNode(frag);
        if (inserted) {
          range.setStartAfter(inserted);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else {
        editor.insertAdjacentHTML("beforeend", linkHtml);
        inserted = editor.querySelector(`[data-link-id="${CSS.escape(linkData.id)}"]`);
      }
      normalizeEmptyRichEditor(editor);
      updateToolbarState();
      onChange?.();
      if (inserted) {
        showLinkQuickBar({
          linkEl: inserted,
          linkId: linkData.id,
          scope: "notes",
          editorEl: editor,
          onModeChange: applyNoteEditorLinkMode
        });
      }
      hydrateNoteLinkMetadata(linkData.id, pastedLink.url, { editor, onChange });
      return;
    }
    const payload = html ? sanitizeNoteHtml(html) : esc(text).replace(/\r\n|\r|\n/g, "<br>");
    if (payload) document.execCommand("insertHTML", false, payload);
    normalizeEmptyRichEditor(editor);
    updateToolbarState();
    onChange?.();
  });
  editor.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && event.key === "Enter" && onSubmitShortcut) {
      event.preventDefault();
      onSubmitShortcut();
      return;
    }
    if (mod && !event.shiftKey && !event.altKey && key === "b") { event.preventDefault(); runFormat("bold"); return; }
    if (mod && !event.shiftKey && !event.altKey && key === "i") { event.preventDefault(); runFormat("italic"); return; }
    if (mod && !event.shiftKey && !event.altKey && key === "u") { event.preventDefault(); runFormat("underline"); return; }
    if (mod && event.shiftKey && key === "h") { event.preventDefault(); runFormat("highlight"); return; }
    if (mod && event.shiftKey && key === "l") { event.preventDefault(); runFormat("todo"); return; }
    if ((mod && event.shiftKey && key === "x") || (event.altKey && event.shiftKey && key === "5")) { event.preventDefault(); runFormat("strikeThrough"); return; }
    if (mod && event.shiftKey && (key === "7" || event.code === "Digit7")) { event.preventDefault(); runFormat("insertOrderedList"); return; }
    if (mod && event.shiftKey && (key === "8" || event.code === "Digit8")) { event.preventDefault(); runFormat("insertUnorderedList"); return; }
    if (event.key === "Backspace" && !mod && !event.altKey) {
      const sel = window.getSelection();
      const anchor = sel?.rangeCount ? sel.anchorNode : null;
      const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
      const todoEl = anchorEl?.closest('[data-todo="1"]');
      if (todoEl && editor.contains(todoEl) && sel.isCollapsed) {
        const label = todoEl.querySelector('[data-todo-text="1"]');
        if (label) {
          const r = sel.getRangeAt(0).cloneRange();
          r.selectNodeContents(label);
          r.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
          if (!r.toString().length) {
            event.preventDefault();
            unwrapTodoItem(todoEl);
            normalizeEmptyRichEditor(editor);
            updateToolbarState();
            onChange?.();
            return;
          }
        }
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !mod && !event.altKey) {
      const sel = window.getSelection();
      const anchor = sel?.rangeCount ? sel.anchorNode : null;
      const anchorEl = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
      const todoEl = anchorEl?.closest('[data-todo="1"]');
      if (todoEl && editor.contains(todoEl)) {
        event.preventDefault();
        const label = todoEl.querySelector('[data-todo-text="1"]');
        if (!label || !label.textContent.replace(/\u200B/g, "").trim()) {
          unwrapTodoItem(todoEl);
        } else {
          const nextItem = createNoteTodoItemElement(document, "", false);
          todoEl.after(nextItem);
          placeCaretInTodoText(nextItem, true);
        }
        updateToolbarState();
        onChange?.();
        return;
      }
      const li = anchorEl?.closest("li");
      if (li && editor.contains(li) && isEmptyListItem(li)) {
        event.preventDefault();
        const list = li.closest("ol, ul");
        const cmd = list?.tagName === "OL" ? "insertOrderedList" : "insertUnorderedList";
        runFormat(cmd);
        const stillInLi = window.getSelection()?.anchorNode?.parentElement?.closest("li");
        if (stillInLi && editor.contains(stillInLi)) {
          const line = document.createElement("div");
          line.appendChild(document.createElement("br"));
          if (list?.parentNode) list.after(line); else editor.appendChild(line);
          stillInLi.remove();
          if (list && !list.querySelector("li")) list.remove();
          const range = document.createRange();
          range.setStart(line, 0);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          updateToolbarState();
          onChange?.();
        }
        return;
      }
      requestAnimationFrame(() => { updateToolbarState(); onChange?.(); });
    }
  });
  if (!editor.dataset.selectionListenerBound) {
    editor.dataset.selectionListenerBound = "true";
    document.addEventListener("selectionchange", () => {
      if (document.activeElement === editor) updateToolbarState();
    });
  }
}
function sanitizeNovelHtml(html) {
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild; const allowed = new Set(["B","STRONG","I","EM","BR","P","DIV"]);
  const clean = (node) => { [...node.childNodes].forEach((child) => { if (child.nodeType === Node.ELEMENT_NODE) { if (!allowed.has(child.tagName)) { child.replaceWith(parsed.createTextNode(child.textContent || "")); return; } [...child.attributes].forEach((attribute) => child.removeAttribute(attribute.name)); clean(child); } }); };
  clean(root); return root.innerHTML;
}
function shortDate(value) { return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(new Date(value)); }
function noteDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "unknown";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function noteTimeOnly(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function noteDateGroupLabel(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "其他日期";
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - dayStart) / 86400000);
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  if (diffDays === 0) return `今天 ${md}`;
  if (diffDays === 1) return `昨天 ${md}`;
  if (d.getFullYear() === now.getFullYear()) return md;
  return `${d.getFullYear()}年${md}`;
}
function renderNotesListMarkup(list) {
  if (list.length) return renderGroupedNoteCards(list);
  activeNoteDateGroups = [];
  currentStickyNoteDateKey = "";
  if (searchQuery) return `<div class="note-empty">没有找到相关小记。</div>`;
  if (activeNoteTagFilter) return `<div class="note-empty">该标签下暂无小记。</div>`;
  return `<div class="note-empty">你的小记会显示在这里。</div>`;
}
const NOTE_MOBILE_MQ = window.matchMedia("(max-width: 700px)");
let activeNoteDateGroups = [];
let currentStickyNoteDateKey = "";
let noteDateSheetTriggerKey = "";
let noteDateStickyResizeObserver = null;
let noteDateIntersectionObserver = null;
let noteDateStickyScrollBound = false;
let noteDateStickyScrollRaf = 0;
let noteDateStickyTopPx = 0;
let noteDateJumpHighlightTimer = null;
let noteDateJumpArrivalTimer = null;
let noteDateSheetEventsBound = false;

function groupNotesByDate(list) {
  const groups = [];
  const groupMap = new Map();
  list.forEach((entry) => {
    const created = entry.createdAt || entry.updatedAt;
    const key = noteDateKey(created);
    let group = groupMap.get(key);
    if (!group) {
      group = { key, label: noteDateGroupLabel(created), items: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    group.items.push(entry);
  });
  return groups;
}

function getNotesScrollContainer() {
  return document.querySelector(".main-area");
}

function syncNoteDateTriggerExpanded(open) {
  content?.querySelectorAll(".notes-date-group-head[data-note-date-open]").forEach((btn) => {
    const isTarget = open && btn.dataset.noteDateOpen === noteDateSheetTriggerKey;
    btn.classList.toggle("is-directory-open", isTarget);
    btn.setAttribute("aria-expanded", String(isTarget));
  });
}

function syncNotesStickyOffsets() {
  if (currentView !== "notes" || !NOTE_MOBILE_MQ.matches) {
    noteDateStickyTopPx = 0;
    return;
  }
  const mainArea = getNotesScrollContainer();
  if (!mainArea) return;
  const topbar = mainArea.querySelector(".topbar");
  const tagBar = content.querySelector(".notes-tag-filter-bar");
  const topbarH = topbar ? Math.floor(topbar.getBoundingClientRect().height) : 54;
  const tagBarH = tagBar ? Math.floor(tagBar.getBoundingClientRect().height) : 0;
  const totalTop = topbarH + tagBarH;
  mainArea.style.setProperty("--notes-topbar-h", `${topbarH}px`);
  mainArea.style.setProperty("--notes-tagbar-h", `${tagBarH}px`);
  mainArea.style.setProperty("--notes-sticky-top", `${totalTop}px`);
  if (Math.abs(totalTop - noteDateStickyTopPx) > 0.5) {
    noteDateStickyTopPx = totalTop;
    rebuildNoteDateIntersectionObserver();
  }
}

function updateNotesStickyState() {
  if (currentView !== "notes" || !NOTE_MOBILE_MQ.matches) return;
  const mainArea = getNotesScrollContainer();
  if (!mainArea) return;
  const groups = [...content.querySelectorAll(".notes-date-group")];
  if (!groups.length) {
    currentStickyNoteDateKey = "";
    return;
  }
  const stickyLine = mainArea.getBoundingClientRect().top + noteDateStickyTopPx;
  let activeKey = groups[0].dataset.noteDateGroup || "";
  groups.forEach((groupEl) => {
    const rect = groupEl.getBoundingClientRect();
    const head = groupEl.querySelector(".notes-date-group-head");
    const isStuck = rect.top <= stickyLine + 0.5 && rect.bottom > stickyLine + 0.5;
    if (head) head.classList.toggle("is-stuck", isStuck);
    if (rect.top <= stickyLine + 4) {
      activeKey = groupEl.dataset.noteDateGroup || activeKey;
    }
  });
  currentStickyNoteDateKey = activeKey;
}

function scheduleNotesStickyUpdate() {
  if (noteDateStickyScrollRaf) return;
  noteDateStickyScrollRaf = requestAnimationFrame(() => {
    noteDateStickyScrollRaf = 0;
    updateNotesStickyState();
  });
}

function rebuildNoteDateIntersectionObserver() {
  if (noteDateIntersectionObserver) {
    noteDateIntersectionObserver.disconnect();
    noteDateIntersectionObserver = null;
  }
  if (currentView !== "notes" || !NOTE_MOBILE_MQ.matches || typeof IntersectionObserver !== "function") return;
  const mainArea = getNotesScrollContainer();
  if (!mainArea) return;
  const sentinels = content.querySelectorAll(".notes-date-sentinel");
  if (!sentinels.length) return;
  const topMargin = Math.ceil(noteDateStickyTopPx);
  noteDateIntersectionObserver = new IntersectionObserver(() => {
    scheduleNotesStickyUpdate();
  }, {
    root: mainArea,
    rootMargin: `-${topMargin}px 0px 0px 0px`,
    threshold: [0, 1]
  });
  sentinels.forEach((el) => noteDateIntersectionObserver.observe(el));
}

function cleanupNotesStickyTracking() {
  if (noteDateStickyScrollRaf) {
    cancelAnimationFrame(noteDateStickyScrollRaf);
    noteDateStickyScrollRaf = 0;
  }
  if (noteDateIntersectionObserver) {
    noteDateIntersectionObserver.disconnect();
    noteDateIntersectionObserver = null;
  }
  if (noteDateStickyResizeObserver) {
    noteDateStickyResizeObserver.disconnect();
    noteDateStickyResizeObserver = null;
  }
  if (noteDateJumpArrivalTimer) {
    clearTimeout(noteDateJumpArrivalTimer);
    noteDateJumpArrivalTimer = null;
  }
  if (noteDateJumpHighlightTimer) {
    clearTimeout(noteDateJumpHighlightTimer);
    noteDateJumpHighlightTimer = null;
  }
  if (OverlayStore.hasModal("note-date-sheet-modal")) {
    OverlayStore.popModal("note-date-sheet-modal", "view-change");
  }
  document.body.classList.remove("note-date-sheet-open");
}

function setupNotesStickyTracking() {
  if (currentView !== "notes" || !NOTE_MOBILE_MQ.matches) {
    cleanupNotesStickyTracking();
    return;
  }
  const mainArea = getNotesScrollContainer();
  if (!mainArea) return;
  if (!noteDateStickyScrollBound) {
    noteDateStickyScrollBound = true;
    mainArea.addEventListener("scroll", scheduleNotesStickyUpdate, { passive: true });
    window.addEventListener("resize", () => {
      if (currentView === "notes") {
        syncNotesStickyOffsets();
        scheduleNotesStickyUpdate();
      }
    }, { passive: true });
  }
  if (noteDateStickyResizeObserver) noteDateStickyResizeObserver.disconnect();
  if (typeof ResizeObserver === "function") {
    noteDateStickyResizeObserver = new ResizeObserver(() => {
      syncNotesStickyOffsets();
      scheduleNotesStickyUpdate();
    });
    const topbar = mainArea.querySelector(".topbar");
    const tagBar = content.querySelector(".notes-tag-filter-bar");
    if (topbar) noteDateStickyResizeObserver.observe(topbar);
    if (tagBar) noteDateStickyResizeObserver.observe(tagBar);
  }
  syncNotesStickyOffsets();
  rebuildNoteDateIntersectionObserver();
  updateNotesStickyState();
}

function bindNoteDateSheetEvents() {
  if (noteDateSheetEventsBound) return;
  noteDateSheetEventsBound = true;
  const modal = document.getElementById("note-date-sheet-modal");
  if (!modal) return;
  const sheet = modal.querySelector(".note-date-sheet");
  const handle = modal.querySelector("#note-date-sheet-handle");
  const head = modal.querySelector(".note-date-sheet-head");
  const dragTargets = [handle, head].filter(Boolean);
  let dragStartY = 0;
  let dragStartTime = 0;
  let dragDeltaY = 0;
  let dragging = false;

  const startDrag = (event) => {
    if (!OverlayStore.hasModal("note-date-sheet-modal")) return;
    if (event.target?.closest?.("button")) return;
    if (event.touches.length !== 1) return;
    dragging = true;
    dragStartY = event.touches[0].clientY;
    dragStartTime = performance.now();
    dragDeltaY = 0;
    if (sheet) sheet.classList.add("is-dragging");
  };
  const moveDrag = (event) => {
    if (!dragging || event.touches.length !== 1) return;
    const rawDy = event.touches[0].clientY - dragStartY;
    dragDeltaY = Math.max(0, rawDy);
    if (dragDeltaY > 0 && event.cancelable) event.preventDefault();
    if (sheet) {
      sheet.style.transform = `translate3d(0, ${dragDeltaY}px, 0)`;
    }
  };
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const elapsed = Math.max(1, performance.now() - dragStartTime);
    const velocity = dragDeltaY / elapsed;
    const shouldClose = dragDeltaY > 72 || (velocity > 0.45 && dragDeltaY > 28);
    if (sheet) {
      sheet.classList.remove("is-dragging");
      sheet.style.transform = "";
    }
    if (shouldClose) {
      OverlayStore.popModal("note-date-sheet-modal", "swipe");
    }
  };

  dragTargets.forEach((target) => {
    target.addEventListener("touchstart", startDrag, { passive: true });
    target.addEventListener("touchmove", moveDrag, { passive: false });
    target.addEventListener("touchend", endDrag, { passive: true });
    target.addEventListener("touchcancel", endDrag, { passive: true });
  });
}

function pulseNoteDateGroupHead(groupEl) {
  if (!groupEl) return;
  const head = groupEl.querySelector(".notes-date-group-head");
  if (!head) return;
  content.querySelectorAll(".notes-date-group-head.is-jump-highlight").forEach((el) => {
    el.classList.remove("is-jump-highlight");
  });
  void head.offsetWidth;
  head.classList.add("is-jump-highlight");
  if (noteDateJumpHighlightTimer) clearTimeout(noteDateJumpHighlightTimer);
  noteDateJumpHighlightTimer = setTimeout(() => {
    head.classList.remove("is-jump-highlight");
    noteDateJumpHighlightTimer = null;
  }, 460);
}

function jumpToNoteDateGroup(targetKey) {
  if (!targetKey) return;
  OverlayStore.popModal("note-date-sheet-modal", "select");
  requestAnimationFrame(() => {
    const mainArea = getNotesScrollContainer();
    const targetEl = content.querySelector(`.notes-date-group[data-note-date-group="${CSS.escape(targetKey)}"]`);
    if (!mainArea || !targetEl) return;
    syncNotesStickyOffsets();
    const mainRect = mainArea.getBoundingClientRect();
    const groupRect = targetEl.getBoundingClientRect();
    const distance = Math.abs(groupRect.top - mainRect.top - noteDateStickyTopPx);
    const desiredTop = Math.max(0, mainArea.scrollTop + (groupRect.top - mainRect.top) - noteDateStickyTopPx + 1);
    mainArea.scrollTo({ top: desiredTop, behavior: "smooth" });
    if (noteDateJumpArrivalTimer) clearTimeout(noteDateJumpArrivalTimer);
    const delay = Math.min(520, Math.max(160, Math.round(distance * 0.35)));
    noteDateJumpArrivalTimer = setTimeout(() => {
      noteDateJumpArrivalTimer = null;
      updateNotesStickyState();
      pulseNoteDateGroupHead(targetEl);
    }, delay);
  });
}

function openNoteDateDirectory(triggerKey = "") {
  if (!NOTE_MOBILE_MQ.matches || !activeNoteDateGroups.length) return;
  bindNoteDateSheetEvents();
  updateNotesStickyState();
  const modal = document.getElementById("note-date-sheet-modal");
  const totalEl = document.getElementById("note-date-sheet-total");
  const listEl = document.getElementById("note-date-sheet-list");
  if (!modal || !listEl) return;
  const activeKey = currentStickyNoteDateKey || activeNoteDateGroups[0].key;
  noteDateSheetTriggerKey = triggerKey || activeKey;
  if (totalEl) totalEl.textContent = `共 ${activeNoteDateGroups.length} 天`;
  listEl.innerHTML = activeNoteDateGroups.map((g) => {
    const isCurrent = g.key === activeKey;
    return `<button type="button" class="note-date-sheet-row${isCurrent ? " is-current" : ""}" data-note-date-pick="${esc(g.key)}" role="option" aria-selected="${isCurrent}"><span class="note-date-sheet-row-label">${esc(g.label)}</span><span class="note-date-sheet-row-right"><span class="note-date-sheet-row-count">${g.count} 条</span>${isCurrent ? `<span class="note-date-sheet-current-badge">当前位置</span>` : ""}</span></button>`;
  }).join("");
  listEl.querySelectorAll("[data-note-date-pick]").forEach((rowBtn) => {
    rowBtn.addEventListener("click", () => {
      jumpToNoteDateGroup(rowBtn.dataset.noteDatePick || "");
    });
  });
  document.body.classList.add("note-date-sheet-open");
  syncNoteDateTriggerExpanded(true);
  OverlayStore.pushModal({
    id: "note-date-sheet-modal",
    type: "sheet",
    level: "L3",
    el: modal,
    backdrop: true,
    closeOnBackdrop: true,
    backdropClass: "is-sheet-backdrop",
    exitDurationMs: 220,
    backdropExitMs: 180,
    onClose: () => {
      document.body.classList.remove("note-date-sheet-open");
      syncNoteDateTriggerExpanded(false);
    }
  });
  requestAnimationFrame(() => {
    const currentRow = listEl.querySelector(".note-date-sheet-row.is-current");
    if (currentRow) {
      const targetScroll = currentRow.offsetTop - Math.max(0, (listEl.clientHeight - currentRow.offsetHeight) / 2);
      listEl.scrollTop = Math.max(0, targetScroll);
    } else {
      listEl.scrollTop = 0;
    }
  });
}

function bindNoteDateGroupHeads(scope = content) {
  scope?.querySelectorAll("[data-note-date-open]").forEach((btn) => {
    if (btn.dataset.noteDateOpenBound) return;
    btn.dataset.noteDateOpenBound = "true";
    btn.addEventListener("click", () => {
      if (!NOTE_MOBILE_MQ.matches) return;
      openNoteDateDirectory(btn.dataset.noteDateOpen || "");
    });
  });
}

function renderGroupedNoteCards(list) {
  const groups = groupNotesByDate(list);
  activeNoteDateGroups = groups.map((g) => ({ key: g.key, label: g.label, count: g.items.length }));
  if (!groups.some((g) => g.key === currentStickyNoteDateKey)) {
    currentStickyNoteDateKey = groups[0]?.key || "";
  }
  return groups.map((group) => (
    `<section class="notes-date-group" data-note-date-group="${esc(group.key)}"><div class="notes-date-sentinel" data-note-date-sentinel="${esc(group.key)}" aria-hidden="true"></div><button type="button" class="notes-date-group-head" data-note-date-open="${esc(group.key)}" aria-haspopup="dialog" aria-expanded="false"><span class="notes-date-group-title"><h3>${esc(group.label)}</h3><span class="notes-date-caret" aria-hidden="true">▾</span></span></button><div class="notes-date-group-items">${group.items.map(noteCard).join("")}</div></section>`
  )).join("");
}
function showToast(message) { toastElement.textContent = message; toastElement.classList.add("visible"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastElement.classList.remove("visible"), 2400); }
function setSyncLabel(text, state = "ok") {
  const color = state === "busy" ? "#d39b56" : state === "error" ? "#c56f62" : "#7a9a79";
  document.querySelector("#sync-label").textContent = text;
  document.querySelector(".sync-state i").style.background = color;
  const mobileLabel = document.querySelector("#mobile-sync-label");
  const mobileDot = document.querySelector("#mobile-sync-pill i");
  if (mobileLabel) mobileLabel.textContent = text;
  if (mobileDot) mobileDot.style.background = color;
}
function countForKind(kind) { return kind === "novels" ? novelBooks().length : kind === "todos" ? todoTasks().filter((task) => !task.data?.trashedAt && task.data?.status !== "completed").length : kind === "notes" ? entries.filter((entry) => entry.kind === "notes" && !entry.data?.trashedAt).length : kind === "knowledge" ? entries.filter((entry) => entry.kind === "knowledge" && !entry.data?.trashedAt && entry.data?.deletedAt == null && entry.data?.entityType !== "kb" && entry.data?.entityType !== "kb_group").length : entries.filter((entry) => entry.kind === kind).length; }
function updateCounts() { for (const [kind] of Object.entries(names)) { if (kind === "home") continue; const el = document.querySelector(`[data-count="${kind}"]`); if (el) el.textContent = countForKind(kind); } }
function setView(view) {
  const nextView = names[view] ? view : "home";
  OverlayStore.closePopover("view-change");
  if (currentView === "notes" && nextView !== "notes") {
    void flushInlineNoteDraftAsDraft();
    cleanupNotesStickyTracking();
  }
  if (nextView !== "knowledge") {
    setActiveKbId(null);
    closeSpaceOverlay();
  }
  currentView = nextView;
  document.body.classList.toggle("notes-view", currentView === "notes");
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === currentView));
  document.querySelector("#crumb-current").textContent = names[currentView];
  closeMobileSidebar();
  render();
  syncBrowserBackGuard();
}
function searchable(entry) {
  const body = entry.kind === "notes" ? notePlainText(entry.content, entry.data?.richText) : entry.content;
  return `${entry.title} ${body} ${(entry.tags || []).join(" ")} ${entry.data?.project || ""} ${entry.data?.category || ""}`.toLowerCase().includes(searchQuery.toLowerCase());
}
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
function trashedNotes() {
  return entries.filter((entry) => entry.kind === "notes" && Boolean(entry.data?.trashedAt)).sort((a, b) => new Date(b.data.trashedAt) - new Date(a.data.trashedAt));
}
function filtered(kind) {
  const dateField = kind === "notes" ? (entry) => entry.createdAt || entry.updatedAt : (entry) => entry.updatedAt;
  return entries.filter((entry) => {
    if (entry.kind !== kind) return false;
    if (kind === "notes") {
      if (entry.data?.trashedAt) return false;
      if (activeNoteTagFilter && !(entry.tags || []).includes(activeNoteTagFilter)) return false;
    }
    return searchable(entry);
  }).sort((a, b) => new Date(dateField(b)) - new Date(dateField(a)));
}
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
function noteHistorySnapshots(entry) {
  if (Array.isArray(entry?.data?.history) && entry.data.history.length) return entry.data.history;
  if (!entry) return [];
  return [{
    savedAt: entry.createdAt || entry.updatedAt || new Date().toISOString(),
    action: "create",
    content: noteDisplayHtml(entry),
    richText: true,
    tags: [...(entry.tags || [])]
  }];
}
function closeAllNoteMenus() {
  OverlayStore.closePopoverIf("note-card-menu");
}
const expandedNoteIds = new Set();
function clearNoteCollapseEllipsis(cardEl) {
  cardEl?.querySelector(".note-collapse-ellipsis")?.remove();
}
function placeNoteCollapseEllipsis(cardEl, bodyEl, toggleBtn) {
  clearNoteCollapseEllipsis(cardEl);
  const topEl = cardEl?.querySelector(".note-card-top");
  if (!topEl || !bodyEl || !toggleBtn) return;
  const topRect = topEl.getBoundingClientRect();
  const bodyRect = bodyEl.getBoundingClientRect();
  if (!bodyRect.width || !bodyRect.height) return;
  const walker = document.createTreeWalker(bodyEl, NodeFilter.SHOW_TEXT);
  let lastRect = null;
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.width > 0 && r.height > 0 && r.top < bodyRect.bottom - 2) {
        lastRect = r;
      }
    }
  }
  if (!lastRect) return;
  const btnRect = toggleBtn.getBoundingClientRect();
  const maxRight = btnRect.width > 0 ? (btnRect.left - topRect.left - 8) : (bodyRect.right - topRect.left - 16);
  const left = Math.max(0, Math.min(lastRect.right - topRect.left + 2, maxRight));
  const ellipsis = document.createElement("span");
  ellipsis.className = "note-collapse-ellipsis";
  ellipsis.setAttribute("aria-hidden", "true");
  ellipsis.textContent = "......";
  ellipsis.style.left = `${Math.round(left)}px`;
  ellipsis.style.top = `${Math.round(lastRect.top - topRect.top)}px`;
  ellipsis.style.height = `${Math.round(lastRect.height)}px`;
  topEl.appendChild(ellipsis);
}
function updateNoteCardCollapse(cardEl) {
  const bodyEl = cardEl?.querySelector(".note-card-body");
  const toggleBtn = cardEl?.querySelector("[data-note-expand]");
  if (!bodyEl || !toggleBtn) return;
  const noteId = cardEl.dataset.noteCard || "";
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const lineHeight = parseFloat(getComputedStyle(bodyEl).lineHeight) || (isMobile ? 21.6 : 23.4);
  const maxLines = 6;
  const maxCollapsedHeight = lineHeight * maxLines;
  const wasCollapsed = bodyEl.classList.contains("is-collapsed");
  clearNoteCollapseEllipsis(cardEl);
  if (wasCollapsed) bodyEl.classList.remove("is-collapsed");
  const fullHeight = bodyEl.scrollHeight;
  const overflows = fullHeight > maxCollapsedHeight + 4;
  if (!overflows) {
    expandedNoteIds.delete(noteId);
    bodyEl.classList.remove("is-collapsed");
    cardEl.classList.remove("has-expand", "is-expanded");
    toggleBtn.hidden = true;
    toggleBtn.setAttribute("aria-expanded", "false");
    return;
  }
  const isExpanded = expandedNoteIds.has(noteId);
  bodyEl.classList.toggle("is-collapsed", !isExpanded);
  cardEl.classList.add("has-expand");
  cardEl.classList.toggle("is-expanded", isExpanded);
  toggleBtn.hidden = false;
  toggleBtn.textContent = isExpanded ? "收起" : "展开";
  toggleBtn.setAttribute("aria-expanded", String(isExpanded));
  if (isMobile && !isExpanded) {
    placeNoteCollapseEllipsis(cardEl, bodyEl, toggleBtn);
  }
}
function noteCard(entry) {
  const bodyHtml = noteDisplayHtml(entry) || esc(entry.title || "");
  const created = entry.createdAt || entry.updatedAt;
  const historyCount = noteHistorySnapshots(entry).length;
  const tagList = entry.tags || [];
  const inlineTags = tagList.length ? `<span class="note-card-tags-inline"> · ${esc(tagList.join(" · "))}</span>` : "";
  return `<article class="note-card" data-note-card="${esc(entry.id)}" tabindex="0"><div class="note-card-head"><span class="note-card-meta-mobile"><time class="note-card-time-mobile" title="${esc(formatFullDate(created))}">${esc(noteTimeOnly(created))}</time>${inlineTags}</span><div class="note-menu-wrap"><button type="button" class="note-menu-trigger" data-note-menu-toggle aria-label="小记操作菜单" aria-expanded="false"><span class="note-menu-dots-h">···</span><svg class="note-menu-dots-v" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="12" cy="18.5" r="1.65"/></svg></button></div></div><div class="note-card-top"><div class="note-card-body">${bodyHtml}</div></div><div class="note-card-footer"><span class="note-card-tags">${tagList.map((tag) => `<i class="tag">${esc(tag)}</i>`).join("")}</span><button type="button" class="note-card-expand-btn" data-note-expand hidden aria-expanded="false">展开</button><time class="note-card-time-desktop" title="${esc(formatFullDate(created))}">${shortDate(created)}</time></div></article>`;
}
function bindNoteCardEdit(cardEl) {
  if (!cardEl || cardEl.dataset.noteEditBound) return;
  cardEl.dataset.noteEditBound = "true";
  bindGlobalBrokenImageGuard();
  updateNoteCardCollapse(cardEl);
  cardEl.addEventListener("contextmenu", (event) => event.preventDefault());
  cardEl.addEventListener("selectstart", (event) => event.preventDefault());
  cardEl.addEventListener("dblclick", (event) => {
    if (event.target.closest(".note-menu-wrap, [data-note-expand], .tz-web-link, [data-todo-check='1']")) return;
    const entry = entries.find((item) => item.id === cardEl.dataset.noteCard);
    if (entry) openEntry(entry);
  });
  cardEl.addEventListener("click", (event) => {
    const checkEl = event.target.closest('[data-todo-check="1"]');
    if (!checkEl || !cardEl.contains(checkEl)) return;
    event.preventDefault();
    event.stopPropagation();
    const item = checkEl.closest('[data-todo="1"]');
    const bodyEl = cardEl.querySelector(".note-card-body");
    const noteId = cardEl.dataset.noteCard || "";
    const entry = entries.find((e) => e.id === noteId);
    if (!item || !bodyEl || !entry) return;
    const nextDone = item.dataset.done !== "1";
    item.dataset.done = nextDone ? "1" : "0";
    checkEl.setAttribute("aria-checked", String(nextDone));
    const clone = bodyEl.cloneNode(true);
    const nextHtml = sanitizeNoteHtml(clone.innerHTML);
    if (nextHtml) {
      void saveNoteRecord(nextHtml, entry.tags || [], entry.id, { silent: true, skipDomUpdate: true });
    }
  });
  bindLinkHoverScope(cardEl, () => ({
    scope: "notes",
    canRemove: false,
    onModeChange: (linkId, nextMode, { customText } = {}) => {
      const mode = normalizeDisplayMode(nextMode, { allowCard: false });
      let pendingHydrateUrl = "";
      updateSavedNoteWebLink(linkId, (cur) => {
        const nextData = createWebLinkData(cur.url, {
          ...cur,
          displayMode: mode,
          prevInlineMode: mode,
          customText: customText !== undefined ? customText : cur.customText
        });
        if (mode === "title" && needsLinkTitleHydration(nextData)) {
          pendingHydrateUrl = nextData.url;
        }
        return nextData;
      });
      if (pendingHydrateUrl) {
        hydrateNoteLinkMetadata(linkId, pendingHydrateUrl);
      }
    },
    onNotify: showToast
  }));
  cardEl.querySelector("[data-note-expand]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    const noteId = cardEl.dataset.noteCard || "";
    if (expandedNoteIds.has(noteId)) expandedNoteIds.delete(noteId);
    else expandedNoteIds.add(noteId);
    updateNoteCardCollapse(cardEl);
  });
  cardEl.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.target !== cardEl) return;
    const entry = entries.find((item) => item.id === cardEl.dataset.noteCard);
    if (entry) openEntry(entry);
  });
  const menuTrigger = cardEl.querySelector("[data-note-menu-toggle]");
  menuTrigger?.addEventListener("click", (event) => {
    event.stopPropagation();
    const noteId = cardEl.dataset.noteCard || "";
    const entry = entries.find((item) => item.id === noteId);
    if (!entry) return;
    OverlayStore.togglePopover(`note-card-menu:${noteId}`, () => {
      const historyCount = noteHistorySnapshots(entry).length;
      const menu = document.createElement("div");
      menu.className = "note-card-menu";
      menu.setAttribute("role", "menu");
      menu.innerHTML = `<button type="button" class="note-card-menu-item" data-note-action="copy" data-note-id="${esc(entry.id)}"><span>复制</span></button><button type="button" class="note-card-menu-item" data-note-action="history" data-note-id="${esc(entry.id)}"><span>查看历史版本</span>${historyCount > 1 ? `<small>${historyCount}</small>` : ""}</button><button type="button" class="note-card-menu-item" data-note-action="to-todo" data-note-id="${esc(entry.id)}"><span>转为待办</span></button><button type="button" class="note-card-menu-item" data-note-action="to-knowledge" data-note-id="${esc(entry.id)}"><span>转为知识库</span></button><button type="button" class="note-card-menu-item danger" data-note-action="delete" data-note-id="${esc(entry.id)}"><span>删除</span></button>`;
      menu.querySelectorAll("[data-note-action]").forEach((button) => {
        button.addEventListener("click", (ev) => {
          ev.stopPropagation();
          OverlayStore.closePopover("action");
          const { noteAction, noteId: targetNoteId } = button.dataset;
          if (noteAction === "copy") void copyNoteFullText(targetNoteId);
          else if (noteAction === "history") openNoteHistory(targetNoteId);
          else if (noteAction === "to-todo" || noteAction === "to-knowledge" || noteAction === "delete") {
            void openNoteActionModal(noteAction, targetNoteId);
          }
        });
      });
      OverlayStore.openPopover({
        id: `note-card-menu:${noteId}`,
        type: "note-card-menu",
        el: menu,
        anchorEl: menuTrigger,
        placement: "bottom-end",
        offset: 4,
        removeOnClose: true
      });
    });
  });
}
async function copyNoteFullText(noteId) {
  const entry = entries.find((item) => item.id === noteId);
  if (!entry) return;
  const text = notePlainText(entry.content || "", Boolean(entry.data?.richText)) || String(entry.title || "");
  if (!text) { showToast("暂无可复制内容"); return; }
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch { /* fallback below */ }
  if (!copied) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand("copy");
      ta.remove();
    } catch { /* ignore */ }
  }
  showToast(copied ? "复制成功" : "复制失败，请手动复制");
}
function bindEntryCardEdit(button) {
  if (!button || button.dataset.editBound) return;
  button.dataset.editBound = "true";
  button.addEventListener("click", () => {
    const entry = entries.find((item) => item.id === button.dataset.edit);
    if (entry?.kind === "novels") { const book = novelBooks().find((item) => item.id === entry.data?.bookId || item.chapters.some((chapter) => chapter.id === entry.id)); if (book) openNovelBook(book.id); return; }
    if (entry?.kind === "knowledge") { setView("knowledge"); openKnowledgePage(entry.id); return; }
    openEntry(entry);
  });
}
function empty(kind) {
  return `<div class="empty-state"><div class="empty-illustration">${symbols[kind]}</div><h3>${searchQuery ? "没有找到相关记录" : `开始你的${names[kind]}`}</h3><p>${searchQuery ? "试试其他关键词，或清空搜索条件。" : descriptions[kind]}</p>${searchQuery ? `<button class="button quiet" data-clear-search>清空搜索</button>` : `<button class="button primary" data-new="${kind}">创建第一条 <span>↗</span></button>`}</div>`;
}
function pageHeading(title, desc, kind = null) {
  const noteTrashCount = kind === "notes" ? trashedNotes().length : 0;
  return `<div class="page-heading"><div><span class="eyebrow">PERSONAL ARCHIVE</span><h1>${title}</h1><p>${desc}</p></div>${kind ? `<div class="heading-actions">${kind === "notes" ? `<button class="button quiet" data-note-trash>回收箱${noteTrashCount ? ` (${noteTrashCount})` : ""}</button><button class="button quiet" data-manage-tags>管理标签</button>` : `<button class="button primary" data-new="${kind}">＋ 新建记录</button>`}</div>` : ""}</div>`;
}
function todoTasks() { return entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "task"); }
function todoLists() { return entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "list" && !entry.data?.trashedAt); }
function todoLabels(listId = todoListScope === "all" ? TODO_INBOX_ID : todoListScope) { return entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "tag" && entry.data?.listId === listId && !entry.data?.trashedAt).sort((a, b) => a.title.localeCompare(b.title, "zh-CN")); }
function todoDate(value) { if (!value) return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function localDateTimeValue(value) { const date = todoDate(value); if (!date) return ""; return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`; }
function todoListName(id) { return id === TODO_INBOX_ID ? "收集箱" : todoListNameCache.get(id) || entries.find((list) => list.id === id && list.data?.entityType === "list")?.title || "收集箱"; }
function todoLabelName(id) { return todoLabelNameCache.get(id) || entries.find((tag) => tag.id === id && tag.data?.entityType === "tag")?.title || ""; }
function todoDateLabel(value) { const date = todoDate(value); if (!date) return "未安排"; return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date); }
function todoDateClass(task) { const due = todoDate(task.data?.dueEnd || task.data?.dueStart); if (!due || task.data?.status === "completed") return ""; return due.getTime() < Date.now() ? " overdue" : ""; }
function todoViewLabel(view) { return ({ all: "全部", active: "未完成", completed: "已完成", today: "今天", tomorrow: "明天", next7: "最近 7 天", overdue: "已过期", trash: "回收站" })[view] || "待办"; }
function todoViewIcon(view) { return ({ all: "☷", active: "○", completed: "✓", today: "◷", tomorrow: "↗", next7: "▦", overdue: "!", trash: "⌫" })[view] || "☷"; }
function todosForView() {
  let tasks = todoTasks();
  if (todoView === "trash") tasks = tasks.filter((task) => task.data?.trashedAt);
  else {
    tasks = tasks.filter((task) => !task.data?.trashedAt);
    const today = new Date(); const todayKey = dateKey(today); const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1); const tomorrowKey = dateKey(tomorrow); const afterWeek = new Date(today); afterWeek.setDate(afterWeek.getDate() + 7); const afterWeekKey = dateKey(afterWeek);
    if (todoView === "active") tasks = tasks.filter((task) => task.data?.status !== "completed");
    else if (todoView === "completed") tasks = tasks.filter((task) => task.data?.status === "completed");
    else if (todoView === "today") tasks = tasks.filter((task) => task.data?.status !== "completed" && dateKey(todoDate(task.data?.dueStart || task.data?.dueEnd) || new Date(0)) === todayKey);
    else if (todoView === "tomorrow") tasks = tasks.filter((task) => task.data?.status !== "completed" && dateKey(todoDate(task.data?.dueStart || task.data?.dueEnd) || new Date(0)) === tomorrowKey);
    else if (todoView === "next7") tasks = tasks.filter((task) => { const due = todoDate(task.data?.dueStart || task.data?.dueEnd); return task.data?.status !== "completed" && due && dateKey(due) >= todayKey && dateKey(due) <= afterWeekKey; });
    else if (todoView === "overdue") tasks = tasks.filter((task) => task.data?.status !== "completed" && todoDate(task.data?.dueEnd || task.data?.dueStart)?.getTime() < Date.now());
  }
  if (todoListScope !== "all") tasks = tasks.filter((task) => (task.data?.listId || TODO_INBOX_ID) === todoListScope);
  if (todoTagFilterId === "__untagged__") tasks = tasks.filter((task) => !task.data?.tagId);
  else if (todoTagFilterId) tasks = tasks.filter((task) => task.data?.tagId === todoTagFilterId);
  if (searchQuery) tasks = tasks.filter((task) => `${task.title} ${task.content} ${todoListName(task.data?.listId || TODO_INBOX_ID)}`.toLowerCase().includes(searchQuery.toLowerCase()));
  return tasks.sort((a, b) => todoSort === "due" ? (todoDate(a.data?.dueStart || a.data?.dueEnd)?.getTime() || Infinity) - (todoDate(b.data?.dueStart || b.data?.dueEnd)?.getTime() || Infinity) : new Date(b.createdAt) - new Date(a.createdAt));
}
function todoTaskCard(task, { draggable = false } = {}) {
  const subtasks = Array.isArray(task.data?.subtasks) ? task.data.subtasks : [];
  const checked = subtasks.filter((item) => item.completed).length;
  const due = task.data?.dueEnd || task.data?.dueStart;
  return `<article class="todo-task${task.data?.status === "completed" ? " is-complete" : ""}${task.data?.trashedAt ? " is-trashed" : ""}" data-todo-task-id="${esc(task.id)}" ${draggable ? `draggable="true" data-todo-drag="${esc(task.id)}"` : ""}>
    ${!task.data?.trashedAt ? `<button class="todo-check" data-todo-complete="${esc(task.id)}" aria-label="${task.data?.status === "completed" ? "标为未完成" : "完成任务"}">${task.data?.status === "completed" ? "✓" : ""}</button>` : ""}
    <div class="todo-task-body"><strong>${esc(task.title)}</strong>${task.content ? `<p>${esc(task.content)}</p>` : ""}<div class="todo-task-meta"><span class="todo-task-list-name">${esc(todoListName(task.data?.listId || TODO_INBOX_ID))}</span>${task.data?.tagId && todoLabelName(task.data.tagId) ? `<span class="todo-task-tag">${esc(todoLabelName(task.data.tagId))}</span>` : ""}${due ? `<time class="${todoDateClass(task)}">◷ ${todoDateLabel(due)}</time>` : ""}</div>${subtasks.length && !task.data?.trashedAt ? `<div class="todo-subtasks">${subtasks.map((item, index) => `<button class="todo-subtask${item.completed ? " is-complete" : ""}" data-todo-subtask="${esc(task.id)}" data-subtask-index="${index}"><i>${item.completed ? "✓" : ""}</i>${esc(item.title)}</button>`).join("")}</div>` : ""}</div>
    <div class="todo-task-actions">${task.data?.trashedAt ? `<button class="todo-icon-button" data-todo-restore="${esc(task.id)}" title="恢复">↶</button><button class="todo-icon-button danger" data-todo-purge="${esc(task.id)}" title="永久删除">×</button>` : `<button class="todo-icon-button" data-todo-edit="${esc(task.id)}" title="编辑">✎</button><button class="todo-icon-button danger" data-todo-trash="${esc(task.id)}" title="快速删除，移入回收站">⌫</button>`}</div>
  </article>`;
}
function todoWeekMarkup(tasks) {
  const base = new Date(); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() - ((base.getDay() + 6) % 7) + todoWeekOffset * 7);
  const days = Array.from({ length: 7 }, (_, index) => { const date = new Date(base); date.setDate(base.getDate() + index); const key = dateKey(date); return `<div class="todo-calendar-day" data-todo-drop-date="${key}"><div class="todo-calendar-date">${["一", "二", "三", "四", "五", "六", "日"][index]}<b>${date.getMonth() + 1}/${date.getDate()}</b></div>${tasks.filter((task) => { const due = todoDate(task.data?.dueStart || task.data?.dueEnd); return due && dateKey(due) === key; }).map((task) => todoTaskCard(task, { draggable: true })).join("")}</div>`; }).join("");
  return `<div class="todo-calendar-toolbar"><button class="button quiet" data-todo-week="-1">← 上周</button><strong>${base.getFullYear()}年 ${base.getMonth() + 1}月</strong><button class="button quiet" data-todo-week="1">下周 →</button></div><div class="todo-calendar">${days}</div><p class="todo-hint">拖动任务到日期上即可调整截止日期。</p>`;
}
function renderTodoBoard() {
  todoListNameCache = new Map(todoLists().map((list) => [list.id, list.title]));
  todoLabelNameCache = new Map(entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "tag").map((tag) => [tag.id, tag.title]));
  const allTasks = todoTasks().filter((task) => !task.data?.trashedAt && (todoListScope === "all" || (task.data?.listId || TODO_INBOX_ID) === todoListScope)); const done = allTasks.filter((task) => task.data?.status === "completed").length;
  const tasks = todosForView();
  const views = ["all", "active", "completed", "today", "tomorrow", "next7", "overdue", "trash"];
  const lists = [{ id: "all", title: "全部清单" }, { id: TODO_INBOX_ID, title: "收集箱" }, ...todoLists()];
  const labelScopeId = todoListScope === "all" ? TODO_INBOX_ID : todoListScope;
  const listOptions = lists.map((list) => `<option value="${esc(list.id)}"${todoListScope === list.id ? " selected" : ""}>${esc(list.title)}</option>`).join("");
  const selectedList = entries.find((entry) => entry.id === todoListScope && entry.data?.entityType === "list");
  const labels = todoLabels();
  const activeCount = allTasks.filter((task) => task.data?.status !== "completed").length;
  const tagNav = labels.map((tag) => `<div class="todo-tag-nav-item"><button class="todo-filter${todoTagFilterId === tag.id ? " active" : ""}" data-todo-tag="${esc(tag.id)}"><span>•</span>${esc(tag.title)}</button><button class="todo-list-edit" data-todo-label-edit="${esc(tag.id)}" title="编辑标签">···</button></div>`).join("");
  const untaggedButton = `<button class="todo-filter${todoTagFilterId === "__untagged__" ? " active" : ""}" data-todo-tag="__untagged__"><span>○</span>未标记</button>`;
  const activeTagLabel = todoTagFilterId === "__untagged__" ? "未标记" : todoTagFilterId ? todoLabelName(todoTagFilterId) : "";
  const viewMenuMarkup = `<div class="todo-view-menu-wrap"><button type="button" class="todo-view-trigger${todoTagFilterId ? " has-tag" : ""}" data-todo-view-menu-toggle aria-expanded="false" aria-haspopup="menu"><span class="todo-view-trigger-icon">${todoViewIcon(todoView)}</span><strong>${esc(todoViewLabel(todoView))}${activeTagLabel ? ` · ${esc(activeTagLabel)}` : ""}</strong><span class="todo-view-trigger-caret">▾</span></button><div class="todo-view-menu" id="todo-view-menu" role="menu" hidden><div class="todo-view-menu-section">${views.map((view) => `<button type="button" class="todo-view-menu-item${todoView === view ? " active" : ""}" data-todo-view="${view}" role="menuitem"><span>${todoViewIcon(view)}</span><b>${todoViewLabel(view)}</b><small>${view === "all" ? activeCount : view === "completed" ? done : ""}</small></button>`).join("")}</div><div class="todo-view-menu-divider"></div><div class="todo-view-menu-section"><button type="button" class="todo-view-menu-item${todoTagFilterId === "__untagged__" ? " active" : ""}" data-todo-tag="__untagged__" role="menuitem"><span>○</span><b>未标记</b></button>${labels.map((tag) => `<div class="todo-view-menu-tag-row"><button type="button" class="todo-view-menu-item${todoTagFilterId === tag.id ? " active" : ""}" data-todo-tag="${esc(tag.id)}" role="menuitem"><span>•</span><b>${esc(tag.title)}</b></button><button type="button" class="todo-list-edit" data-todo-label-edit="${esc(tag.id)}" title="编辑标签">···</button></div>`).join("")}<button type="button" class="todo-view-menu-item todo-view-menu-add-tag" data-todo-label-add role="menuitem"><span>＋</span><b>新建标签</b></button></div></div></div>`;
  const content = todoView === "trash" && !tasks.length ? `<div class="todo-empty">回收站是空的。</div>` : todoMode === "calendar" && todoView !== "trash" ? todoWeekMarkup(tasks) : todoMode === "board" && todoView !== "trash" ? `<div class="todo-kanban">${[["pending", "待处理"], ["in_progress", "进行中"], ["completed", "已完成"]].map(([status, label]) => `<section class="todo-kanban-column" data-todo-drop-status="${status}"><h4>${label}<small>${tasks.filter((task) => (task.data?.status || "pending") === status).length}</small></h4>${tasks.filter((task) => (task.data?.status || "pending") === status).map((task) => todoTaskCard(task, { draggable: true })).join("") || `<div class="todo-drop-empty">拖放任务至此</div>`}</section>`).join("")}</div>` : tasks.length ? `<div class="todo-task-list">${tasks.map((task) => todoTaskCard(task, { draggable: todoMode !== "list" && todoView !== "trash" })).join("")}</div>` : `<div class="todo-empty">${todoView === "all" ? "还没有任务，先记下要做的事吧。" : `“${esc(todoViewLabel(todoView))}”里暂时没有任务。`}</div>`;
  return `<section class="todo-section todo-page-section" id="todo"><div class="section-line todo-section-heading"><div class="todo-list-title"><select aria-label="切换清单" data-todo-list-scope>${listOptions}</select><small>${allTasks.length} 个任务 · ${done} 个已完成</small></div><div class="todo-heading-actions"><button class="button quiet" data-todo-list-add>＋ 新建清单</button>${selectedList ? `<button class="todo-icon-button" data-todo-list-edit="${esc(selectedList.id)}" title="修改清单">···</button>` : ""}<button class="button primary" data-todo-add>＋ 新建任务</button></div></div>
    <form class="todo-quick-form" id="todo-quick-form"><input name="quick" autocomplete="off" placeholder="快速记录，例如：明天下午3点开会" aria-label="快速创建任务"><button class="button primary" type="submit">添加</button></form>
    <div class="todo-workspace"><aside class="todo-sidebar"><div class="todo-nav-group">${views.map((view) => `<button class="todo-filter${todoView === view ? " active" : ""}" data-todo-view="${view}"><span>${todoViewIcon(view)}</span>${todoViewLabel(view)}<small>${view === "all" ? activeCount : view === "completed" ? done : ""}</small></button>`).join("")}${untaggedButton}</div>${tagNav ? `<div class="todo-tag-nav">${tagNav}</div>` : ""}</aside>
      <div class="todo-main"><div class="todo-toolbar">${viewMenuMarkup}<div><label class="todo-sort">排序 <select data-todo-sort><option value="created"${todoSort === "created" ? " selected" : ""}>创建时间</option><option value="due"${todoSort === "due" ? " selected" : ""}>截止时间</option></select></label><div class="todo-mode-switch"><button data-todo-mode="list" class="${todoMode === "list" ? "active" : ""}" title="列表">☷</button><button data-todo-mode="calendar" class="${todoMode === "calendar" ? "active" : ""}" title="日历">▦</button><button data-todo-mode="board" class="${todoMode === "board" ? "active" : ""}" title="看板">▤</button></div></div></div>${content}</div></div></section>`;
}
function parseTodoQuickText(raw) {
  let title = String(raw || "").trim(); if (!title) return { title: "", dueStart: "" };
  const day = title.match(/(今天|明天|后天)/); const offset = day ? ({ 今天: 0, 明天: 1, 后天: 2 })[day[0]] : null; if (day) title = title.replace(day[0], " ");
  const time = title.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2})(?::(\d{2}))?\s*(点|时)(?:\s*(\d{1,2})分?)?/); let hour = null; let minute = 0;
  if (time) { hour = Number(time[2]); minute = Number(time[3] || time[5] || 0); if (["下午", "晚上"].includes(time[1]) && hour < 12) hour += 12; if (["凌晨", "早上", "上午"].includes(time[1]) && hour === 12) hour = 0; title = title.replace(time[0], " "); }
  let dueStart = ""; if (offset !== null || hour !== null) { const date = new Date(); date.setSeconds(0, 0); date.setDate(date.getDate() + (offset ?? 0)); date.setHours(hour ?? 9, minute, 0, 0); dueStart = date.toISOString(); }
  return { title: title.replace(/[，,。\s]+$/g, "").replace(/^[，,。\s]+/g, "").trim() || String(raw).trim(), dueStart };
}
function renderTodoMobileTagOptions(listId, selectedTagId) {
  const tagChoices = todoLabels(listId);
  return `<button type="button" class="tag-choice${!selectedTagId ? " selected" : ""}" data-todo-pick-tag="">无标签</button>${tagChoices.map((tag) => `<button type="button" class="tag-choice${selectedTagId === tag.id ? " selected" : ""}" data-todo-pick-tag="${esc(tag.id)}">${esc(tag.title)}</button>`).join("")}<span class="todo-mobile-tag-add"><input type="text" maxlength="40" placeholder="＋ 新建标签" data-todo-quick-tag-input aria-label="新建标签" /><button type="button" class="button quiet" data-todo-quick-tag-add>添加</button></span>`;
}
function openTodoDialog(action = "task", id = "") {
  todoDialogAction = action; todoDialogId = id; todoDialogSubmitted = false; const record = entries.find((entry) => entry.id === id && entry.kind === "todos"); const fields = document.querySelector("#todo-form-fields");
  const modalBackdrop = document.querySelector("#todo-modal");
  const isMobileTodo = window.matchMedia("(max-width: 760px)").matches;
  modalBackdrop?.classList.toggle("todo-mobile-sheet", isMobileTodo && action === "task");
  if (action === "list") {
    document.querySelector("#todo-modal-title").textContent = record ? "编辑清单" : "新建清单";
    fields.innerHTML = `<label class="field"><span>清单名称</span><input name="title" required maxlength="60" placeholder="例如：工作、生活、购物" value="${esc(record?.title || "")}" /></label><div class="todo-form-inline"><label class="field"><span>图标</span><input name="icon" maxlength="2" value="${esc(record?.data?.icon || "•")}" /></label><label class="field"><span>颜色</span><input name="color" type="color" value="${/^#[0-9a-f]{6}$/i.test(record?.data?.color || "") ? record.data.color : "#6f8b72"}" /></label></div>${record ? `<button type="button" class="button quiet todo-delete-list" data-todo-list-delete="${esc(id)}">删除清单并将任务移入收集箱</button>` : ""}`;
  } else if (action === "tag") {
    document.querySelector("#todo-modal-title").textContent = record ? "编辑标签" : "新建标签";
    fields.innerHTML = `<label class="field"><span>标签名称</span><input name="title" required maxlength="40" value="${esc(record?.title || "")}" placeholder="例如：重要、等待中" /></label>${record ? `<button type="button" class="button quiet todo-delete-list" data-todo-label-delete="${esc(id)}">删除标签并取消任务标签</button>` : `<small class="todo-hint">标签仅用于“${esc(todoListName(todoListScope === "all" ? TODO_INBOX_ID : todoListScope))}”。</small>`}`;
  } else if (isMobileTodo) {
    document.querySelector("#todo-modal-title").textContent = record ? "编辑任务" : "新建任务";
    const listId = record?.data?.listId || (todoListScope === "all" ? TODO_INBOX_ID : todoListScope);
    const selectedTagId = record?.data?.tagId || "";
    const selectedTagTitle = selectedTagId ? todoLabelName(selectedTagId) : "";
    const dueStartLocal = localDateTimeValue(record?.data?.dueStart);
    const dueText = dueStartLocal ? todoDateLabel(dueStartLocal) : "";
    const subtasks = Array.isArray(record?.data?.subtasks) ? record.data.subtasks : [];
    fields.innerHTML = `<input type="hidden" name="listId" value="${esc(listId)}" /><input type="hidden" name="tagId" value="${esc(selectedTagId)}" />
      <label class="field"><span>任务</span><input name="title" required maxlength="120" value="${esc(record?.title || "")}" placeholder="要完成什么？" autocomplete="off" enterkeyhint="done" /></label>
      <label class="field"><span>子任务（每行一项）</span><textarea name="subtasks" rows="2" placeholder="例如：准备材料">${esc(subtasks.map((item) => item.title).join("\n"))}</textarea></label>
      <label class="field"><span>备注</span><textarea name="content" rows="2" maxlength="4000" placeholder="补充说明（可选）">${esc(record?.content || "")}</textarea></label>
      <div class="todo-mobile-meta-bar">
        <button type="button" class="todo-meta-icon-btn${selectedTagTitle ? " is-active" : ""}" data-todo-tag-toggle aria-expanded="false" aria-label="标签" title="标签">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>
          <span class="todo-meta-icon-value" data-todo-tag-chip${selectedTagTitle ? "" : " hidden"}>${esc(selectedTagTitle)}</span>
        </button>
        <div class="todo-mobile-due-wrap">
          <label class="todo-meta-icon-btn todo-meta-due-btn${dueText ? " is-active" : ""}" aria-label="截止日期时间" title="截止日期时间">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M12 14v3l2 1"/></svg>
            <span class="todo-meta-icon-value" data-todo-due-label${dueText ? "" : " hidden"}>${esc(dueText)}</span>
            <input name="dueStart" type="datetime-local" class="todo-meta-due-input" value="${esc(dueStartLocal)}" aria-label="截止日期时间" />
          </label>
          <button type="button" class="todo-meta-due-clear" data-todo-due-clear aria-label="清除截止日期时间"${dueText ? "" : " hidden"}>×</button>
        </div>
      </div>
      <div class="todo-mobile-tag-panel" id="todo-mobile-tag-panel" hidden>${renderTodoMobileTagOptions(listId, selectedTagId)}</div>`;
  } else {
    document.querySelector("#todo-modal-title").textContent = record ? "编辑任务" : "新建任务";
    const listId = record?.data?.listId || (todoListScope === "all" ? TODO_INBOX_ID : todoListScope);
    const tagChoices = todoLabels(listId);
    const subtasks = Array.isArray(record?.data?.subtasks) ? record.data.subtasks : [];
    fields.innerHTML = `<input type="hidden" name="listId" value="${esc(listId)}" /><label class="field"><span>任务名称</span><input name="title" required maxlength="120" value="${esc(record?.title || "")}" placeholder="要完成什么？" /></label><label class="field"><span>备注 / 描述</span><textarea name="content" rows="3" maxlength="4000" placeholder="补充说明（可选）">${esc(record?.content || "")}</textarea></label><div class="todo-form-inline"><label class="field"><span>所属标签</span><select name="tagId"><option value="">不添加标签</option>${tagChoices.map((tag) => `<option value="${esc(tag.id)}"${record?.data?.tagId === tag.id ? " selected" : ""}>${esc(tag.title)}</option>`).join("")}</select></label><label class="field"><span>状态</span><select name="status"><option value="pending"${(record?.data?.status || "pending") === "pending" ? " selected" : ""}>待处理</option><option value="in_progress"${record?.data?.status === "in_progress" ? " selected" : ""}>进行中</option><option value="completed"${record?.data?.status === "completed" ? " selected" : ""}>已完成</option></select></label></div><div class="todo-form-inline"><label class="field"><span>截止日期 / 时间</span><input name="dueStart" type="datetime-local" value="${esc(localDateTimeValue(record?.data?.dueStart))}" /></label><label class="field"><span>结束时间（可选）</span><input name="dueEnd" type="datetime-local" value="${esc(localDateTimeValue(record?.data?.dueEnd))}" /></label></div><label class="field"><span>提醒时间</span><input name="remindAt" type="datetime-local" value="${esc(localDateTimeValue(record?.data?.remindAt))}" /><small>网站或安卓应用打开时会检查并提示。</small></label><label class="field"><span>子任务（每行一项）</span><textarea name="subtasks" rows="3" placeholder="例如：准备材料">${esc(subtasks.map((item) => item.title).join("\n"))}</textarea></label>`;
  }
  showModal("todo-modal");
  const focusInput = fields.querySelector('input[name="title"]') || fields.querySelector('input:not([type="hidden"])');
  if (focusInput) {
    focusInput.focus({ preventScroll: true });
    if (typeof focusInput.setSelectionRange === "function" && focusInput.value) {
      const len = focusInput.value.length;
      focusInput.setSelectionRange(len, len);
    }
    setTimeout(() => { if (document.activeElement !== focusInput && !modalBackdrop?.hidden) focusInput.focus({ preventScroll: true }); }, 40);
  }
}
function todoIso(value) { if (!value) return ""; const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : date.toISOString(); }
function saveTodoEntry(entry, { renderBoard = true } = {}) {
  recordEntryMutation(entry.id);
  if (cloud && session) markPendingSync(entry.id);
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) entries[index] = entry; else entries.unshift(entry);
  schedulePersistLocal();
  if (renderBoard) render();
  void saveRemote(entry);
  return Promise.resolve(true);
}
function closeTodoViewMenu() {
  OverlayStore.closePopoverIf("todo-view-menu");
}
function updateTodoSummary() {
  const visible = todoTasks().filter((task) => !task.data?.trashedAt && (todoListScope === "all" || (task.data?.listId || TODO_INBOX_ID) === todoListScope));
  const done = visible.filter((task) => task.data?.status === "completed").length;
  const small = document.querySelector(".todo-section-heading .todo-list-title small");
  if (small) small.textContent = `${visible.length} 个任务 · ${done} 个已完成`;
  const activeCount = visible.filter((task) => task.data?.status !== "completed").length;
  document.querySelectorAll('[data-todo-view="all"] small').forEach((el) => { el.textContent = activeCount; });
  document.querySelectorAll('[data-todo-view="completed"] small').forEach((el) => { el.textContent = done; });
  updateCounts();
}
function patchTodoCompletionCard(task) {
  const card = document.querySelector(`.todo-task [data-todo-complete="${CSS.escape(task.id)}"]`)?.closest(".todo-task");
  if (!card || todoMode === "board") { render(); return; }
  const complete = task.data?.status === "completed";
  card.classList.toggle("is-complete", complete);
  const button = card.querySelector("[data-todo-complete]");
  if (button) { button.textContent = complete ? "✓" : ""; button.setAttribute("aria-label", complete ? "标为未完成" : "完成任务"); }
  const listMatches = todoListScope === "all" || (task.data?.listId || TODO_INBOX_ID) === todoListScope;
  const tagMatches = !todoTagFilterId || (todoTagFilterId === "__untagged__" ? !task.data?.tagId : task.data?.tagId === todoTagFilterId);
  const searchMatches = !searchQuery || `${task.title} ${task.content} ${todoListName(task.data?.listId || TODO_INBOX_ID)}`.toLowerCase().includes(searchQuery.toLowerCase());
  const completed = task.data?.status === "completed";
  const statusMatches = todoView === "all" || todoView === "trash" || (todoView === "active" ? !completed : todoView === "completed" ? completed : !completed);
  const stillMatches = listMatches && tagMatches && searchMatches && statusMatches;
  if (!stillMatches) {
    card.remove();
    const list = document.querySelector(".todo-task-list");
    if (list && !list.children.length) list.innerHTML = `<div class="todo-empty">“${esc(todoViewLabel(todoView))}”里暂时没有任务。</div>`;
  }
  updateTodoSummary();
}
async function removeTodoList(id) {
  const list = entries.find((item) => item.id === id && item.data?.entityType === "list");
  if (!list || !window.confirm(`删除“${list.title}”？其中任务会移入收集箱。`)) return;
  const tags = todoLabels(id); const tagIds = new Set(tags.map((tag) => tag.id));
  entries = entries.filter((item) => item.id !== id && !tagIds.has(item.id));
  const changed = [];
  for (const task of todoTasks()) if (task.data?.listId === id) { task.data = { ...task.data, listId: TODO_INBOX_ID, tagId: "" }; task.updatedAt = new Date().toISOString(); changed.push(task); }
  todoListScope = "all"; todoTagFilterId = ""; todoView = "all";
  pendingStoredTodoListScope = ""; pendingStoredTodoTagFilterId = "";
  persistTodoListScope("all"); persistTodoTagFilter(""); persistTodoView("all");
  persistLocal(); closeModal("todo-modal"); render();
  for (const task of changed) void saveRemote(task);
  if (cloud && session) { await deleteRemote(id); for (const tag of tags) await deleteRemote(tag.id); }
  showToast("清单已删除，任务已移入收集箱");
}
async function removeTodoLabel(id) {
  const tag = entries.find((item) => item.id === id && item.data?.entityType === "tag");
  if (!tag) return;
  const changed = []; entries = entries.filter((item) => item.id !== id);
  for (const task of todoTasks()) if (task.data?.tagId === id) { task.data = { ...task.data, tagId: "" }; task.updatedAt = new Date().toISOString(); changed.push(task); }
  todoTagFilterId = ""; pendingStoredTodoTagFilterId = ""; persistTodoTagFilter(""); persistLocal(); closeModal("todo-modal"); render();
  for (const task of changed) void saveRemote(task);
  if (cloud && session) await deleteRemote(id);
  showToast("标签已删除，相关任务已取消标签");
}
function bindTodo() {
  if (!window.__tianziTodoDeleteActionsBound) {
    window.__tianziTodoDeleteActionsBound = true;
    let noteCollapseResizeRaf = 0;
window.addEventListener("resize", () => {
  if (currentView !== "notes" || noteCollapseResizeRaf) return;
  noteCollapseResizeRaf = requestAnimationFrame(() => {
    noteCollapseResizeRaf = 0;
    document.querySelectorAll("[data-note-card]").forEach(updateNoteCardCollapse);
  });
});
document.addEventListener("click", (event) => {
      const listDelete = event.target.closest("[data-todo-list-delete]");
      const tagDelete = event.target.closest("[data-todo-label-delete]");
      if (listDelete) void removeTodoList(listDelete.dataset.todoListDelete);
      if (tagDelete) void removeTodoLabel(tagDelete.dataset.todoLabelDelete);
    });
  }
  if (!window.__tianziTodoQuickSubmitBound) {
    window.__tianziTodoQuickSubmitBound = true;
    document.addEventListener("submit", async (event) => {
      const quick = event.target;
      if (!(quick instanceof HTMLFormElement) || quick.id !== "todo-quick-form") return;
      event.preventDefault();
      if (todoQuickSubmitting || quick.dataset.submitting === "true") return;
      const parsed = parseTodoQuickText(quick.elements.quick.value);
      if (!parsed.title) return;
      quick.dataset.submitting = "true";
      todoQuickSubmitting = true;
      const submitButton = quick.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      const now = new Date().toISOString();
      const taskId = crypto.randomUUID();
      const listId = todoListScope === "all" ? TODO_INBOX_ID : todoListScope;
      const selectedTag = todoLabels(listId).some((tag) => tag.id === todoTagFilterId) ? todoTagFilterId : "";
      const entry = { id: taskId, kind: "todos", title: parsed.title.slice(0, 120), content: "", tags: [], data: { entityType: "task", status: "pending", listId, tagId: selectedTag, dueStart: parsed.dueStart, dueEnd: "", remindAt: "", subtasks: [] }, createdAt: now, updatedAt: now };
      try {
        await saveTodoEntry(entry);
        quick.reset();
        showToast("任务已添加");
      } catch (error) {
        showToast(`保存失败：${error.message || "请重试"}`);
      } finally {
        todoQuickSubmitting = false;
        if (quick.isConnected) {
          quick.dataset.submitting = "false";
          if (submitButton) submitButton.disabled = false;
        }
      }
    });
  }
  const fieldsContainer = document.querySelector("#todo-form-fields");
  if (fieldsContainer && !window.__tianziTodoMobileModalBound) {
    window.__tianziTodoMobileModalBound = true;
    const syncTodoDueUi = () => {
      const dueInput = fieldsContainer.querySelector(".todo-meta-due-input");
      const dueBtn = fieldsContainer.querySelector(".todo-meta-due-btn");
      const dueLabel = fieldsContainer.querySelector("[data-todo-due-label]");
      const dueClear = fieldsContainer.querySelector("[data-todo-due-clear]");
      if (!dueInput || !dueBtn || !dueLabel || !dueClear) return;
      const text = dueInput.value ? todoDateLabel(dueInput.value) : "";
      dueLabel.textContent = text;
      dueLabel.hidden = !text;
      dueClear.hidden = !text;
      dueBtn.classList.toggle("is-active", Boolean(text));
    };
    const applyTodoMobileTag = (tagId, tagTitle) => {
      const hiddenInput = fieldsContainer.querySelector('input[name="tagId"]');
      const toggleBtn = fieldsContainer.querySelector("[data-todo-tag-toggle]");
      const chip = fieldsContainer.querySelector("[data-todo-tag-chip]");
      const panel = fieldsContainer.querySelector("#todo-mobile-tag-panel");
      if (hiddenInput) hiddenInput.value = tagId;
      if (chip) {
        chip.textContent = tagTitle;
        chip.hidden = !tagTitle;
      }
      if (toggleBtn) {
        toggleBtn.classList.toggle("is-active", Boolean(tagTitle));
        toggleBtn.setAttribute("aria-expanded", "false");
      }
      panel?.querySelectorAll("[data-todo-pick-tag]").forEach((btn) => {
        btn.classList.toggle("selected", btn.dataset.todoPickTag === tagId);
      });
      if (panel) panel.hidden = true;
    };
    const addTodoMobileQuickTag = async () => {
      const input = fieldsContainer.querySelector("[data-todo-quick-tag-input]");
      const listInput = fieldsContainer.querySelector('input[name="listId"]');
      const panel = fieldsContainer.querySelector("#todo-mobile-tag-panel");
      if (!input || !listInput || !panel) return;
      const title = input.value.trim().slice(0, 40);
      if (!title) return;
      const listId = listInput.value || TODO_INBOX_ID;
      const existing = todoLabels(listId).find((tag) => tag.title.toLocaleLowerCase() === title.toLocaleLowerCase());
      if (existing) {
        panel.innerHTML = renderTodoMobileTagOptions(listId, existing.id);
        applyTodoMobileTag(existing.id, existing.title);
        return;
      }
      const now = new Date().toISOString();
      const entry = { id: crypto.randomUUID(), kind: "todos", title, content: "", tags: [], data: { entityType: "tag", listId }, createdAt: now, updatedAt: now };
      await saveTodoEntry(entry, { renderBoard: false });
      panel.innerHTML = renderTodoMobileTagOptions(listId, entry.id);
      applyTodoMobileTag(entry.id, entry.title);
      showToast("标签已创建");
    };
    fieldsContainer.addEventListener("click", (event) => {
      const tagToggle = event.target.closest("[data-todo-tag-toggle]");
      if (tagToggle) {
        const panel = fieldsContainer.querySelector("#todo-mobile-tag-panel");
        if (panel) {
          panel.hidden = !panel.hidden;
          tagToggle.setAttribute("aria-expanded", String(!panel.hidden));
        }
        return;
      }
      const pickTag = event.target.closest("[data-todo-pick-tag]");
      if (pickTag) {
        const tagId = pickTag.dataset.todoPickTag || "";
        const tagTitle = tagId ? pickTag.textContent.trim() : "";
        applyTodoMobileTag(tagId, tagTitle);
        return;
      }
      if (event.target.closest("[data-todo-quick-tag-add]")) {
        void addTodoMobileQuickTag();
        return;
      }
      if (event.target.closest("[data-todo-due-clear]")) {
        const dueInput = fieldsContainer.querySelector(".todo-meta-due-input");
        if (dueInput) dueInput.value = "";
        syncTodoDueUi();
        return;
      }
      const dueInput = event.target.closest(".todo-meta-due-input");
      if (dueInput) {
        try { dueInput.showPicker?.(); } catch {}
      }
    });
    fieldsContainer.addEventListener("input", (event) => {
      if (event.target.matches(".todo-meta-due-input")) syncTodoDueUi();
    });
    fieldsContainer.addEventListener("change", (event) => {
      if (event.target.matches(".todo-meta-due-input")) syncTodoDueUi();
    });
    fieldsContainer.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing && !event.repeat && event.target.matches('input[name="title"]')) {
        event.preventDefault();
        event.stopPropagation();
        if (!todoDialogSubmitted && document.querySelector("#todo-form")?.dataset.submitting !== "true") {
          document.querySelector("#todo-form")?.requestSubmit();
        }
        return;
      }
      if (event.key === "Enter" && !event.isComposing && event.target.matches("[data-todo-quick-tag-input]")) {
        event.preventDefault();
        void addTodoMobileQuickTag();
      }
    });
  }
  if (!window.__tianziTodoInlineEditBound) {
    window.__tianziTodoInlineEditBound = true;
    const startTodoInlineEdit = (cardEl, field = "title") => {
      if (!cardEl || cardEl.classList.contains("is-trashed") || cardEl.dataset.inlineEditing === "true") return;
      const taskId = cardEl.dataset.todoTaskId;
      const task = entries.find((item) => item.id === taskId && item.kind === "todos" && !item.data?.trashedAt);
      if (!task) return;
      const bodyEl = cardEl.querySelector(".todo-task-body");
      if (!bodyEl) return;
      const isContent = field === "content";
      const targetEl = isContent ? bodyEl.querySelector(":scope > p") : bodyEl.querySelector(":scope > strong");
      if (!targetEl) return;
      cardEl.dataset.inlineEditing = "true";
      const wasDraggable = cardEl.getAttribute("draggable") === "true";
      if (wasDraggable) cardEl.setAttribute("draggable", "false");
      const editor = document.createElement(isContent ? "textarea" : "input");
      editor.className = isContent ? "todo-inline-edit-textarea" : "todo-inline-edit-input";
      if (!isContent) {
        editor.type = "text";
        editor.maxLength = 120;
        editor.value = task.title || "";
        editor.setAttribute("aria-label", "修改待办标题");
      } else {
        editor.maxLength = 4000;
        editor.rows = Math.max(2, Math.min(6, String(task.content || "").split("\n").length));
        editor.value = task.content || "";
        editor.setAttribute("aria-label", "修改待办备注");
      }
      targetEl.replaceWith(editor);
      editor.focus({ preventScroll: true });
      if (typeof editor.setSelectionRange === "function") {
        const len = editor.value.length;
        editor.setSelectionRange(len, len);
      }
      let finished = false;
      const onOutsidePointerDown = (event) => {
        if (event.target === editor || editor.contains(event.target)) return;
        editor.blur();
      };
      document.addEventListener("pointerdown", onOutsidePointerDown, true);
      const finish = (commit) => {
        if (finished) return;
        finished = true;
        document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        delete cardEl.dataset.inlineEditing;
        if (wasDraggable) cardEl.setAttribute("draggable", "true");
        const raw = editor.value.trim();
        const nextVal = isContent ? raw : (raw ? raw.slice(0, 120) : (task.title || ""));
        const prevVal = isContent ? (task.content || "") : (task.title || "");
        const changed = commit && nextVal !== prevVal && (isContent || Boolean(nextVal));
        if (changed) {
          if (isContent) task.content = nextVal;
          else task.title = nextVal;
          task.updatedAt = new Date().toISOString();
          void saveTodoEntry(task, { renderBoard: false });
          if (searchQuery) {
            render();
            return;
          }
          updateCounts();
        }
        const finalVal = changed ? nextVal : prevVal;
        if (isContent && !finalVal) {
          editor.remove();
        } else {
          const restored = document.createElement(isContent ? "p" : "strong");
          restored.textContent = finalVal;
          editor.replaceWith(restored);
        }
        if (window.matchMedia("(max-width: 700px)").matches && (window.scrollX || window.scrollY)) {
          window.scrollTo(0, 0);
          requestAnimationFrame(() => window.scrollTo(0, 0));
        }
      };
      editor.addEventListener("blur", () => finish(true));
      editor.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        } else if (event.key === "Enter" && !event.isComposing && (!isContent || event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        }
      });
      editor.addEventListener("click", (event) => event.stopPropagation());
      editor.addEventListener("dblclick", (event) => event.stopPropagation());
    };
    const isTodoEditIgnoredTarget = (target) => Boolean(
      target?.closest?.("button, a, input, textarea, select, .todo-check, .todo-subtask, .todo-task-actions")
    );
    document.addEventListener("dblclick", (event) => {
      const card = event.target?.closest?.("#todo .todo-task[data-todo-task-id]");
      if (!card || isTodoEditIgnoredTarget(event.target)) return;
      const field = event.target.closest(".todo-task-body > p") ? "content" : "title";
      startTodoInlineEdit(card, field);
    });
    let lastTodoTapAt = 0;
    let lastTodoTapCardId = "";
    let lastTodoTapX = 0;
    let lastTodoTapY = 0;
    let todoTouchStart = null;
    document.addEventListener("touchstart", (event) => {
      const card = event.target?.closest?.("#todo .todo-task[data-todo-task-id]");
      if (!card || event.touches.length !== 1 || isTodoEditIgnoredTarget(event.target)) {
        todoTouchStart = null;
        return;
      }
      todoTouchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY, cardId: card.dataset.todoTaskId };
    }, { passive: true });
    document.addEventListener("touchend", (event) => {
      if (!todoTouchStart || event.changedTouches.length !== 1) {
        todoTouchStart = null;
        return;
      }
      const t = event.changedTouches[0];
      const moved = Math.hypot(t.clientX - todoTouchStart.x, t.clientY - todoTouchStart.y);
      const startCardId = todoTouchStart.cardId;
      todoTouchStart = null;
      const card = event.target?.closest?.("#todo .todo-task[data-todo-task-id]");
      if (moved > 12 || !card || card.dataset.todoTaskId !== startCardId || isTodoEditIgnoredTarget(event.target)) {
        lastTodoTapAt = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTodoTapAt <= 320 && lastTodoTapCardId === startCardId && Math.hypot(t.clientX - lastTodoTapX, t.clientY - lastTodoTapY) <= 28) {
        lastTodoTapAt = 0;
        lastTodoTapCardId = "";
        if (event.cancelable) event.preventDefault();
        const field = event.target.closest(".todo-task-body > p") ? "content" : "title";
        startTodoInlineEdit(card, field);
      } else {
        lastTodoTapAt = now;
        lastTodoTapCardId = startCardId;
        lastTodoTapX = t.clientX;
        lastTodoTapY = t.clientY;
      }
    });
  }
  const quick = document.querySelector("#todo-quick-form"); if (!quick) return;
  document.querySelectorAll("[data-todo-view-menu-toggle]").forEach((el) => el.addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = document.querySelector("#todo-view-menu");
    if (!menu) return;
    OverlayStore.togglePopover("todo-view-menu", () => {
      OverlayStore.openPopover({
        id: "todo-view-menu",
        type: "todo-view-menu",
        el: menu,
        anchorEl: el,
        placement: "bottom-start",
        offset: 6,
        restoreOnClose: true
      });
    });
  }));
  document.querySelectorAll("[data-todo-add]").forEach((el) => el.addEventListener("click", () => openTodoDialog("task")));
  document.querySelectorAll("[data-todo-list-add]").forEach((el) => el.addEventListener("click", () => openTodoDialog("list")));
  document.querySelectorAll("[data-todo-list-edit]").forEach((el) => el.addEventListener("click", (event) => { event.stopPropagation(); openTodoDialog("list", el.dataset.todoListEdit); }));
  document.querySelectorAll("[data-todo-label-add]").forEach((el) => el.addEventListener("click", () => { closeTodoViewMenu(); openTodoDialog("tag"); }));
  document.querySelectorAll("[data-todo-label-edit]").forEach((el) => el.addEventListener("click", (event) => { event.stopPropagation(); closeTodoViewMenu(); openTodoDialog("tag", el.dataset.todoLabelEdit); }));
  document.querySelectorAll("[data-todo-view]").forEach((el) => el.addEventListener("click", () => { todoView = el.dataset.todoView; persistTodoView(todoView); closeTodoViewMenu(); render(); }));
  document.querySelectorAll("[data-todo-tag]").forEach((el) => el.addEventListener("click", () => { const nextTag = el.dataset.todoTag || ""; todoTagFilterId = todoTagFilterId === nextTag ? "" : nextTag; pendingStoredTodoTagFilterId = ""; persistTodoTagFilter(todoTagFilterId); closeTodoViewMenu(); render(); }));
  document.querySelectorAll("[data-todo-list-scope]").forEach((el) => el.addEventListener("change", () => { todoListScope = el.value; pendingStoredTodoListScope = ""; persistTodoListScope(todoListScope); todoTagFilterId = ""; pendingStoredTodoTagFilterId = ""; persistTodoTagFilter(""); render(); }));
  document.querySelectorAll("[data-todo-mode]").forEach((el) => el.addEventListener("click", () => { todoMode = el.dataset.todoMode; render(); }));
  document.querySelectorAll("[data-todo-sort]").forEach((el) => el.addEventListener("change", () => { todoSort = el.value; render(); }));
  document.querySelectorAll("[data-todo-week]").forEach((el) => el.addEventListener("click", () => { todoWeekOffset += Number(el.dataset.todoWeek); render(); }));
  document.querySelectorAll("[data-todo-complete]").forEach((el) => el.addEventListener("click", () => { const task = entries.find((item) => item.id === el.dataset.todoComplete); if (!task) return; task.data = { ...task.data, status: task.data.status === "completed" ? "pending" : "completed" }; task.updatedAt = new Date().toISOString(); saveTodoEntry(task, { renderBoard: false }); patchTodoCompletionCard(task); }));
  document.querySelectorAll("[data-todo-subtask]").forEach((el) => el.addEventListener("click", async () => { const task = entries.find((item) => item.id === el.dataset.todoSubtask); const index = Number(el.dataset.subtaskIndex); if (!task?.data?.subtasks?.[index]) return; const subtasks = [...task.data.subtasks]; subtasks[index] = { ...subtasks[index], completed: !subtasks[index].completed }; task.data = { ...task.data, subtasks }; task.updatedAt = new Date().toISOString(); await saveTodoEntry(task); }));
  document.querySelectorAll("[data-todo-edit]").forEach((el) => el.addEventListener("click", () => openTodoDialog("task", el.dataset.todoEdit)));
  document.querySelectorAll("[data-todo-trash]").forEach((el) => el.addEventListener("click", async () => { const task = entries.find((item) => item.id === el.dataset.todoTrash); if (!task) return; task.data = { ...task.data, trashedAt: new Date().toISOString() }; task.updatedAt = new Date().toISOString(); await saveTodoEntry(task); showToast("已移入回收站"); }));
  document.querySelectorAll("[data-todo-restore]").forEach((el) => el.addEventListener("click", async () => { const task = entries.find((item) => item.id === el.dataset.todoRestore); if (!task) return; const { trashedAt, ...data } = task.data; task.data = data; task.updatedAt = new Date().toISOString(); await saveTodoEntry(task); showToast("任务已恢复"); }));
  document.querySelectorAll("[data-todo-purge]").forEach((el) => el.addEventListener("click", async () => { if (!window.confirm("永久删除后无法恢复，确定继续吗？")) return; const id = el.dataset.todoPurge; entries = entries.filter((item) => item.id !== id); persistLocal(); if (cloud && session) await deleteRemote(id); render(); showToast("任务已永久删除"); }));
  document.querySelectorAll("[data-todo-drag]").forEach((el) => el.addEventListener("dragstart", (event) => { event.dataTransfer.setData("text/plain", el.dataset.todoDrag); event.dataTransfer.effectAllowed = "move"; }));
  document.querySelectorAll("[data-todo-drop-date], [data-todo-drop-status]").forEach((el) => { el.addEventListener("dragover", (event) => { event.preventDefault(); el.classList.add("drag-over"); }); el.addEventListener("dragleave", () => el.classList.remove("drag-over")); el.addEventListener("drop", async (event) => { event.preventDefault(); el.classList.remove("drag-over"); const task = entries.find((item) => item.id === event.dataTransfer.getData("text/plain")); if (!task) return; if (el.dataset.todoDropDate) { const oldStart = todoDate(task.data?.dueStart); const oldEnd = todoDate(task.data?.dueEnd); const source = oldStart || oldEnd; const time = `${String(source ? source.getHours() : 9).padStart(2, "0")}:${String(source ? source.getMinutes() : 0).padStart(2, "0")}:00`; const moved = new Date(`${el.dataset.todoDropDate}T${time}`); if (oldStart) { const duration = oldEnd ? oldEnd.getTime() - oldStart.getTime() : 0; task.data = { ...task.data, dueStart: moved.toISOString(), dueEnd: oldEnd ? new Date(moved.getTime() + duration).toISOString() : "" }; } else if (oldEnd) task.data = { ...task.data, dueEnd: moved.toISOString() }; else task.data = { ...task.data, dueStart: moved.toISOString() }; } else task.data = { ...task.data, status: el.dataset.todoDropStatus }; task.updatedAt = new Date().toISOString(); await saveTodoEntry(task); }); });
  const todoForm = document.querySelector("#todo-form");
  if (todoForm && !window.__tianziTodoDialogSubmitBound) {
    window.__tianziTodoDialogSubmitBound = true;
    todoForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (todoForm.dataset.submitting === "true" || todoDialogSubmitted || document.querySelector("#todo-modal")?.hidden) return;
      const values = new FormData(todoForm); const now = new Date().toISOString(); const old = entries.find((item) => item.id === todoDialogId);
      if (todoDialogAction === "list" && !String(values.get("title") || "").trim()) return;
      if (todoDialogAction !== "list" && !String(values.get("title") || "").trim()) return;
      const dueStartValue = todoDialogAction === "task" ? todoIso(values.get("dueStart")) : "";
      const hasDueEndInput = values.has("dueEnd");
      let dueEndValue = todoDialogAction === "task" ? (hasDueEndInput ? todoIso(values.get("dueEnd")) : (old?.data?.dueEnd || "")) : "";
      if (dueStartValue && dueEndValue && new Date(dueEndValue) < new Date(dueStartValue)) {
        if (hasDueEndInput) { showToast("结束时间不能早于截止时间"); return; }
        dueEndValue = "";
      }
      todoForm.dataset.submitting = "true";
      const submitButtons = [...document.querySelectorAll('#todo-form button[type="submit"], [form="todo-form"][type="submit"]')];
      submitButtons.forEach((btn) => { btn.disabled = true; });
      try {
        if (todoDialogAction === "list") {
          const title = String(values.get("title") || "").trim();
          const entry = { id: old?.id || crypto.randomUUID(), kind: "todos", title: title.slice(0, 120), content: "", tags: [], data: { entityType: "list", icon: String(values.get("icon") || "•").trim().slice(0, 2) || "•", color: /^#[0-9a-f]{6}$/i.test(values.get("color")) ? values.get("color") : "#6f8b72" }, createdAt: old?.createdAt || now, updatedAt: now };
          todoDialogSubmitted = true;
          await saveTodoEntry(entry, { renderBoard: false }); todoListScope = entry.id; pendingStoredTodoListScope = ""; persistTodoListScope(todoListScope); todoTagFilterId = ""; pendingStoredTodoTagFilterId = ""; persistTodoTagFilter(""); todoView = "all"; persistTodoView("all"); showToast(old ? "清单已更新" : "清单已创建");
        } else if (todoDialogAction === "tag") {
          const title = String(values.get("title") || "").trim(); const listId = old?.data?.listId || (todoListScope === "all" ? TODO_INBOX_ID : todoListScope);
          const duplicate = todoLabels(listId).find((tag) => tag.title.toLocaleLowerCase() === title.toLocaleLowerCase() && tag.id !== old?.id);
          if (duplicate) { showToast("这个清单下已有同名标签"); return; }
          const entry = { id: old?.id || crypto.randomUUID(), kind: "todos", title: title.slice(0, 40), content: "", tags: [], data: { entityType: "tag", listId }, createdAt: old?.createdAt || now, updatedAt: now };
          todoDialogSubmitted = true;
          await saveTodoEntry(entry, { renderBoard: false }); todoTagFilterId = entry.id; pendingStoredTodoTagFilterId = ""; persistTodoTagFilter(todoTagFilterId); showToast(old ? "标签已更新" : "标签已创建");
        } else {
          const title = String(values.get("title") || "").trim(); const previous = Array.isArray(old?.data?.subtasks) ? old.data.subtasks : [];
          const subtasks = String(values.get("subtasks") || "").split(/\r?\n/).map((text) => text.trim()).filter(Boolean).map((text) => previous.find((item) => item.title === text) || { id: crypto.randomUUID(), title: text.slice(0, 160), completed: false });
          const status = values.has("status") ? String(values.get("status") || "pending") : (old?.data?.status || "pending");
          const remindAt = values.has("remindAt") ? todoIso(values.get("remindAt")) : (old?.data?.remindAt || "");
          const entry = { id: old?.id || crypto.randomUUID(), kind: "todos", title: title.slice(0, 120), content: String(values.get("content") || "").trim(), tags: [], data: { ...old?.data, entityType: "task", status, listId: String(values.get("listId") || TODO_INBOX_ID), tagId: String(values.get("tagId") || ""), dueStart: dueStartValue, dueEnd: dueEndValue, remindAt, subtasks }, createdAt: old?.createdAt || now, updatedAt: now };
          todoDialogSubmitted = true;
          await saveTodoEntry(entry, { renderBoard: false }); showToast(old ? "任务已更新" : "任务已创建");
        }
        closeModal("todo-modal"); render();
      } catch (error) {
        todoDialogSubmitted = false;
        showToast(`保存失败：${error.message || "请重试"}`);
      } finally {
        todoForm.dataset.submitting = "false";
        submitButtons.forEach((btn) => { btn.disabled = false; });
      }
    });
  }
}
function checkTodoReminders() {
  let reminded = []; try { reminded = JSON.parse(localStorage.getItem(TODO_REMINDER_KEY) || "[]"); if (!Array.isArray(reminded)) reminded = []; } catch { reminded = []; }
  const due = todoTasks().filter((task) => !task.data?.trashedAt && task.data?.status !== "completed" && task.data?.remindAt && new Date(task.data.remindAt).getTime() <= Date.now() && !reminded.includes(task.id));
  if (due.length) { showToast(due.length === 1 ? `待办提醒：${due[0].title}` : `你有 ${due.length} 项待办提醒`); localStorage.setItem(TODO_REMINDER_KEY, JSON.stringify([...reminded, ...due.map((task) => task.id)].slice(-300))); }
}
function renderTodayTodoReminder() {
  const today = dateKey(new Date());
  const tasks = todoTasks().filter((task) => !task.data?.trashedAt && task.data?.status !== "completed" && dateKey(todoDate(task.data?.dueStart || task.data?.dueEnd) || new Date(0)) === today).sort((a, b) => new Date(a.data?.dueStart || a.data?.dueEnd) - new Date(b.data?.dueStart || b.data?.dueEnd));
  const items = tasks.length ? `<ul class="todo-today-list">${tasks.map((task) => `<li><span>${esc(task.title)}</span><time>${todoDateLabel(task.data?.dueStart || task.data?.dueEnd)}</time></li>`).join("")}</ul>` : `<p class="todo-today-empty">今天没有待办事项。</p>`;
  return `<section class="todo-today-card"><div class="todo-today-heading"><div><span class="module-symbol">${symbols.todos}</span><div><h3>今日待办</h3><small>${tasks.length ? `${tasks.length} 项待完成` : "按截止日期汇总"}</small></div></div><a class="text-link" href="#todos" data-view-link="todos">打开待办 →</a></div>${items}</section>`;
}
function renderHome() {
  const recent = entries.filter((entry) => entry.kind !== "todos" && !(entry.kind === "notes" && entry.data?.trashedAt) && !(entry.kind === "knowledge" && (entry.data?.trashedAt || entry.data?.deletedAt != null || entry.data?.entityType === "kb" || entry.data?.entityType === "kb_group")) && searchable(entry)).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 4);
  const assets = entries.filter((e) => e.kind === "assets");
  const note = entries.filter((e) => e.kind === "notes" && !e.data?.trashedAt).sort((a, b) => new Date(b.createdAt || b.updatedAt) - new Date(a.createdAt || a.updatedAt))[0];
  return `${pageHeading("你好，欢迎回来。", "这是你的私人空间，把知识、生活与创作慢慢安放在这里。")}
  <p class="mobile-home-greeting">你好，欢迎回来。</p>
  <div class="overview-top"><section class="welcome-card"><span class="eyebrow">A LITTLE SPACE FOR YOU</span><h2>一切可以记录，<br>记录一切可以</h2><p>收藏值得回看的知识，记下生活的小片刻，也给正在生长的故事留一盏灯。</p><div class="welcome-actions"><button class="button primary" data-new="notes">写一则小记 <span>↗</span></button><a class="text-link" href="#" data-view-link="knowledge">浏览知识库 →</a></div></section><section class="quote-card"><span class="quote-mark">“</span><blockquote>${note ? preview(notePlainText(note.content, note.data?.richText), 125) : "今天的想法，也值得被好好收起来。"}</blockquote><small>${note ? `最近的小记 · ${shortDate(note.createdAt || note.updatedAt)}` : "A NOTE TO SELF"}</small></section></div>
  <div class="section-line"><h3>你的工作空间</h3><span class="eyebrow">FIVE AREAS</span></div><div class="module-grid">${Object.keys(descriptions).map((kind) => `<a class="module-card" href="#${kind}" data-view-link="${kind}"><span class="module-card-top"><i class="module-symbol">${symbols[kind]}</i><span class="arr">↗</span></span><strong>${names[kind]}</strong><small>${countForKind(kind)} 条记录</small></a>`).join("")}</div>
  <div class="section-line"><h3>最近整理</h3><a href="#" data-view-link="knowledge">查看全部 →</a></div>${recent.length ? `<div class="recent-list">${recent.map((entry) => `<button class="recent-card" data-edit="${esc(entry.id)}"><span class="recent-meta"><span>${symbols[entry.kind]} ${names[entry.kind]}</span><span>${shortDate(entry.updatedAt)}</span></span>${entry.kind === "notes" ? `<p>${preview(notePlainText(entry.content, entry.data?.richText) || entry.title, 100)}</p>` : `<strong>${esc(entry.title)}</strong><p>${preview(entry.content, 100)}</p>`}</button>`).join("")}</div>` : `<div class="empty-state"><div class="empty-illustration">✧</div><h3>从一条记录开始</h3><p>你可以先记下一点想法，之后再慢慢整理。</p><button class="button primary" data-new="notes">写一则小记 <span>↗</span></button></div>`}
  <div class="section-line"><h3>轻量财产概览</h3><a href="#assets" data-view-link="assets">打开财产管理 →</a></div><div class="asset-total"><div><span>已记录资产估值（按币种）</span><strong>${currencySummary(assets)}</strong></div><small>${assets.length} 项 · 手动记录</small></div>${renderTodayTodoReminder()}`;
}
function renderDailyPlaceholder() {
  return `<section class="daily-placeholder">
    <div class="daily-placeholder-icon">☀</div>
    <h2>日常</h2>
    <p>该模块暂未启用，后续会在这里补充日常记录与打卡功能。</p>
  </section>`;
}
function renderCollection(kind) {
  if (kind === "daily") return `${pageHeading("日常", "记录每一天的节奏与状态。")}${renderDailyPlaceholder()}`;
  if (kind === "todos") return `${pageHeading("待办", "把计划拆成清晰的一步步，按你的节奏完成。")}${renderTodoBoard()}`;
  if (kind === "knowledge") return renderKnowledgeWorkspace();
  const list = filtered(kind);
  if (kind === "novels") return activeNovelBookId ? renderNovelWriter(activeNovelBookId) : renderNovelShelf();
  if (kind === "notes") {
    if (activeNoteTagFilter && !noteTags.includes(activeNoteTagFilter)) activeNoteTagFilter = "";
    const filterList = filtered("notes");
    const orderedTags = getOrderedNoteTags();
    const filterBar = `<div class="notes-tag-filter-bar" role="tablist" aria-label="按标签筛选小记"><button type="button" class="notes-filter-pill${!activeNoteTagFilter ? " active" : ""}" data-note-filter-tag="" aria-pressed="${!activeNoteTagFilter}">全部</button>${orderedTags.map((tag) => `<button type="button" class="notes-filter-pill${activeNoteTagFilter === tag ? " active" : ""}" data-note-filter-tag="${esc(tag)}" aria-pressed="${activeNoteTagFilter === tag}">${esc(tag)}</button>`).join("")}</div>`;
    const noteList = renderNotesListMarkup(filterList);
    return `${pageHeading(names.notes, descriptions.notes, "notes")}<form id="inline-note-form" class="inline-note-composer">${noteToolbarMarkup("inline-note-toolbar")}<div id="inline-note-content" class="note-rich-editor inline-note-rich-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="小记正文" data-placeholder="此刻想记下什么？"></div><div class="inline-note-footer"><div class="inline-note-tools"><div class="note-tag-picker" id="note-tag-picker-inline"></div></div><button class="button primary" type="submit">保存小记</button></div></form>${filterBar}<div class="notes-list">${noteList}</div>`;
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
  const inKbFocus = currentView === "knowledge" && Boolean(getActiveKbId());
  document.body.classList.toggle("kb-focus-mode", inKbFocus);
  if (!inKbFocus) closeSpaceOverlay();
  document.body.classList.toggle("novel-fullscreen", Boolean(activeNovelBookId && novelFullscreen));
  document.body.classList.toggle("mobile-fab-view", ["notes", "knowledge", "skills", "assets", "todos"].includes(currentView) || (currentView === "novels" && !activeNovelBookId));
  document.body.classList.toggle("mobile-note-plus-on", Boolean(mobileNavConfig?.showNotePlus));
  updateMobileBottomNavActive();
  const globalSearchInput = document.querySelector("#global-search");
  if (globalSearchInput) {
    globalSearchInput.placeholder = currentView === "knowledge" ? "搜索知识库或文档..." : "搜索内容…";
  }
  updateCounts();
  renderMobileTopbarMenu();
  content.innerHTML = currentView === "home" ? renderHome() : renderCollection(currentView);
  OverlayStore.pruneDisconnectedPopover();
  bindTodo();
  bindKnowledgeWorkspace();
  document.querySelectorAll("[data-view-link]").forEach((el) => el.addEventListener("click", (event) => { event.preventDefault(); setView(el.dataset.viewLink); }));
  document.querySelectorAll("[data-new]").forEach((el) => el.addEventListener("click", () => el.dataset.new === "notes" ? startNoteCapture() : openEntry(null, el.dataset.new)));
  document.querySelectorAll("[data-edit]").forEach(bindEntryCardEdit);
  document.querySelectorAll("[data-note-card]").forEach(bindNoteCardEdit);
  bindNoteDateGroupHeads(content);
  setupNotesStickyTracking();
  document.querySelectorAll("[data-note-filter-tag]").forEach((btn) => btn.addEventListener("click", () => {
    activeNoteTagFilter = btn.dataset.noteFilterTag || "";
    document.querySelectorAll("[data-note-filter-tag]").forEach((pill) => {
      const isActive = (pill.dataset.noteFilterTag || "") === activeNoteTagFilter;
      pill.classList.toggle("active", isActive);
      pill.setAttribute("aria-pressed", String(isActive));
    });
    const listEl = content.querySelector(".notes-list");
    if (listEl) {
      listEl.innerHTML = renderNotesListMarkup(filtered("notes"));
      listEl.querySelectorAll("[data-note-card]").forEach(bindNoteCardEdit);
      bindNoteDateGroupHeads(listEl);
      setupNotesStickyTracking();
    }
  }));
  document.querySelectorAll("[data-novel-action]").forEach((el) => el.addEventListener("click", () => handleNovelAction(el.dataset.novelAction, el.dataset.id || "")));
  document.querySelectorAll("[data-novel-volume-menu]").forEach((btn) => btn.addEventListener("click", (event) => {
    event.stopPropagation();
    const volumeId = btn.dataset.novelVolumeMenu || "";
    if (!volumeId) return;
    OverlayStore.togglePopover(`novel-volume-menu:${volumeId}`, () => {
      const menu = document.createElement("div");
      menu.className = "novel-volume-submenu";
      menu.setAttribute("role", "menu");
      menu.innerHTML = `<button type="button" data-novel-action="rename-volume" data-id="${esc(volumeId)}">重命名</button><button type="button" data-novel-action="volume-range" data-id="${esc(volumeId)}">从 XX 章到 XX 章</button><button type="button" data-novel-action="delete-volume" data-id="${esc(volumeId)}">删除</button>`;
      menu.querySelectorAll("[data-novel-action]").forEach((item) => {
        item.addEventListener("click", (ev) => {
          ev.stopPropagation();
          OverlayStore.closePopover("action");
          void handleNovelAction(item.dataset.novelAction, item.dataset.id || "");
        });
      });
      OverlayStore.openPopover({
        id: `novel-volume-menu:${volumeId}`,
        type: "novel-volume-menu",
        el: menu,
        anchorEl: btn,
        placement: "bottom-end",
        offset: 4,
        removeOnClose: true
      });
    });
  }));
  document.querySelectorAll("[data-novel-book]").forEach((el) => el.addEventListener("click", () => openNovelBook(el.dataset.novelBook)));
  document.querySelectorAll("[data-novel-chapter]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); activeNovelChapterId = el.dataset.novelChapter; novelSaveState = "已保存"; render(); }));
  document.querySelectorAll("[data-novel-project]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); activeNovelReferenceId = el.dataset.novelProject; novelMobilePanel = "project-editor"; render(); }));
  document.querySelectorAll("[data-project-category]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); novelProjectCategory = el.dataset.projectCategory; activeNovelReferenceId = novelProjectEntries(findNovelBook(activeNovelBookId), novelProjectCategory)[0]?.id || ""; if (window.matchMedia("(max-width: 700px)").matches) novelMobilePanel = "project-list"; render(); }));
  document.querySelectorAll("[data-mobile-panel]").forEach((el) => el.addEventListener("click", async () => { clearTimeout(novelSaveTimer); clearTimeout(novelProjectSaveTimer); await saveActiveNovelChapter(); await saveActiveNovelProject(); novelMobilePanel = el.dataset.mobilePanel; const workspace = document.querySelector("#novel-workspace"); if (workspace) workspace.dataset.mobileActive = novelMobilePanel; document.querySelectorAll("[data-mobile-panel]").forEach((button) => button.classList.toggle("active", button === el)); }));
  document.querySelectorAll("[data-format]").forEach((el) => el.addEventListener("mousedown", (event) => event.preventDefault()));
  document.querySelectorAll("[data-format]").forEach((el) => el.addEventListener("click", () => { document.querySelector("#novel-chapter-content")?.focus(); document.execCommand(el.dataset.format === "bold" ? "bold" : "italic"); document.querySelector("#novel-chapter-content")?.dispatchEvent(new Event("input", { bubbles: true })); }));
  bindNovelDragAndResize();
  bindNovelWriter();
  document.querySelectorAll("[data-note-trash]").forEach((el) => el.addEventListener("click", openNoteTrashModal));
  document.querySelectorAll("[data-manage-tags]").forEach((el) => el.addEventListener("click", openTagManager));
  document.querySelectorAll("[data-clear-search]").forEach((el) => el.addEventListener("click", () => { searchQuery = ""; document.querySelector("#global-search").value = ""; render(); }));
  const inlineNoteForm = document.querySelector("#inline-note-form");
  if (inlineNoteForm) {
    const inlineEditor = document.querySelector("#inline-note-content");
    const inlineToolbar = document.querySelector("#inline-note-toolbar");
    inlineEditor.innerHTML = inlineNoteDraft ? sanitizeNoteHtml(inlineNoteDraft) : "";
    renderNoteTagPicker(
      inlineNoteTags.length ? inlineNoteTags : [DEFAULT_NOTE_TAG],
      "note-tag-picker-inline",
      { autoDefault: inlineNoteTags.length === 0 }
    );
    const submitInlineNote = async () => {
      if (inlineNoteSubmitting) return;
      inlineNoteSubmitting = true;
      try {
        if (document.activeElement === inlineEditor) {
          inlineEditor.blur();
          await new Promise((r) => setTimeout(r, 30));
        }
        await saveNoteRecord(inlineEditor.innerHTML, selectedNoteTags("note-tag-picker-inline"), "", { immediatePersist: true });
      } finally {
        inlineNoteSubmitting = false;
      }
    };
    bindNoteRichEditor(inlineEditor, inlineToolbar, {
      onChange: () => {
        inlineNoteDraft = sanitizeNoteHtml(inlineEditor.innerHTML);
        syncNoteDraftsSnapshot();
      },
      onSubmitShortcut: submitInlineNote
    });
    inlineNoteForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitInlineNote();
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
  const tree = `${chaptersMarkup("")}${volumes.map((volume) => `<section class="novel-volume" data-drop-volume="${esc(volume.id)}"><div class="novel-volume-heading"><strong>${esc(volume.title || "未命名卷")}</strong><span>${ranges.get(volume.id)}</span><div class="novel-volume-menu"><button type="button" class="novel-volume-more" data-novel-volume-menu="${esc(volume.id)}" aria-label="卷操作" aria-expanded="false">···</button></div><button data-novel-action="new-chapter" data-id="${esc(volume.id)}" title="在此卷中新建章节">＋</button></div>${chaptersMarkup(volume.id) || `<div class="novel-drop-empty">拖入章节，或在此卷新建</div>`}</section>`).join("")}`;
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
  const dialog = document.querySelector("#novel-dialog");
  if (action === "delete-volume") document.querySelector("#novel-dialog-fields").innerHTML = `<p>删除「${esc(volume?.title || "未命名卷")}」后，其中章节将并入${findNovelBook(activeNovelBookId)?.volumes[0]?.id === id ? "下一卷" : "上一卷"}。</p>`;
  showModal("novel-dialog");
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
  toggleField("content-textarea-field", kind !== "notes");
  toggleField("note-rich-field", kind === "notes");
  toggleField("project-field", kind === "novels");
  toggleField("chapter-field", kind === "novels");
  toggleField("category-field", kind === "assets");
  toggleField("value-field", kind === "assets");
  toggleField("currency-field", kind === "assets");
  toggleField("progress-field", kind === "skills");
  document.querySelector("#body-label").hidden = kind === "notes";
  document.querySelector("#body-label").textContent = kind === "novels" ? "章节正文" : "内容";
  document.querySelector("[name=content]").rows = kind === "novels" ? 14 : 9;
  document.querySelector("[name=content]").placeholder = kind === "novels" ? "从这里开始写这一章…" : "从一个念头开始…";
  document.querySelector("[name=content]").setAttribute("aria-label", kind === "novels" ? "小说章节正文" : "内容");
  form.elements.title.required = kind !== "notes";
  form.elements.content.required = false;
  document.querySelector("#note-autosave-hint").hidden = kind !== "notes";
}
function bindNoteEditorScrollThumb(editor) {
  if (!editor || editor.dataset.scrollThumbBound === "1") return;
  editor.dataset.scrollThumbBound = "1";
  const host = editor.closest("#entry-form") || editor.parentElement;
  if (!host) return;
  const thumb = document.createElement("span");
  thumb.className = "note-scroll-thumb";
  thumb.setAttribute("aria-hidden", "true");
  host.appendChild(thumb);
  let hideTimer = 0;
  let rafId = 0;
  const update = (reveal = false) => {
    rafId = 0;
    const modal = document.getElementById("entry-modal");
    if (!modal || modal.hidden || !modal.classList.contains("note-sheet-mode") || !window.matchMedia("(max-width: 700px)").matches) {
      thumb.classList.remove("is-visible");
      return;
    }
    const maxScroll = editor.scrollHeight - editor.clientHeight;
    if (maxScroll <= 2) {
      thumb.classList.remove("is-visible");
      return;
    }
    const editorRect = editor.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const inset = 4;
    const trackTop = editorRect.top - hostRect.top + inset;
    const trackHeight = Math.max(24, editorRect.height - inset * 2);
    const ratio = editor.clientHeight / editor.scrollHeight;
    const thumbHeight = Math.min(trackHeight, Math.max(28, trackHeight * ratio));
    const progress = Math.max(0, Math.min(1, editor.scrollTop / maxScroll));
    const thumbTop = trackTop + (trackHeight - thumbHeight) * progress;
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${thumbTop}px)`;
    if (reveal) {
      thumb.classList.add("is-visible");
      clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => thumb.classList.remove("is-visible"), 650);
    }
  };
  const schedule = (reveal = false) => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => update(reveal));
  };
  editor.addEventListener("scroll", () => schedule(true), { passive: true });
  editor.addEventListener("input", () => schedule(false));
  window.addEventListener("resize", () => schedule(false));
}
function ensureModalNoteEditorBound() {
  if (modalNoteBound) return;
  modalNoteBound = true;
  const modalEditor = document.querySelector("#modal-note-content");
  const modalToolbar = document.querySelector("#modal-note-toolbar");
  bindNoteRichEditor(modalEditor, modalToolbar, {
    onChange: syncNoteDraftsSnapshot,
    onSubmitShortcut: () => form.requestSubmit()
  });
  bindNoteEditorScrollThumb(modalEditor);
}
function placeCaretAtEnd(el) {
  if (!el) return;
  try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  let target = el;
  while (target.lastChild) {
    const last = target.lastChild;
    if (last.nodeType === Node.TEXT_NODE) {
      range.setStart(last, last.textContent.length);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (last.nodeType === Node.ELEMENT_NODE) {
      if (last.tagName === "BR") {
        range.setStartBefore(last);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        el.scrollTop = el.scrollHeight;
        return;
      }
      if (last.matches?.("input, button, [contenteditable='false']")) {
        range.setStartAfter(last);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        el.scrollTop = el.scrollHeight;
        return;
      }
      target = last;
      continue;
    }
    break;
  }
  range.selectNodeContents(target);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
  el.scrollTop = el.scrollHeight;
}
function openEntry(entry = null, kind = "notes") {
  const selectedKind = entry?.kind || kind;
  form.reset(); setKindForm(selectedKind);
  form.dataset.entryKind = selectedKind;
  form.elements.id.value = entry?.id || "";
  form.elements.title.value = entry?.title || "";
  form.elements.content.value = entry?.content || "";
  form.elements.tags.value = (entry?.tags || []).join(", ");
  if (selectedKind !== "notes") renderNoteTagPicker(entry?.tags || []);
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
  const isExistingNote = Boolean(entry && selectedKind === "notes");
  ["#note-history-button", "#note-to-todo-button", "#note-to-knowledge-button"].forEach((selector) => {
    const button = document.querySelector(selector);
    if (!button) return;
    button.hidden = !isExistingNote;
    button.dataset.entryId = entry?.id || "";
  });
  document.querySelector("#entry-modal").classList.toggle("note-sheet-mode", selectedKind === "notes");
  document.querySelector("#entry-modal").classList.toggle("is-new-note", selectedKind === "notes" && !entry);
  const cancelBtn = document.querySelector("#entry-cancel-button");
  const submitBtn = document.querySelector("#entry-submit-button");
  const modalToolbar = document.querySelector("#modal-note-toolbar");
  const modalActions = document.querySelector("#entry-modal .modal-actions");
  const isMobileNewNoteSheet = selectedKind === "notes" && !entry && window.matchMedia("(max-width: 700px)").matches;
  if (submitBtn && modalToolbar && modalActions) {
    if (isMobileNewNoteSheet && submitBtn.parentElement !== modalToolbar) {
      modalToolbar.appendChild(submitBtn);
    } else if (!isMobileNewNoteSheet && submitBtn.parentElement !== modalActions) {
      modalActions.appendChild(submitBtn);
    }
  }
  if (selectedKind === "notes") {
    ensureModalNoteEditorBound();
    const modalEditor = document.querySelector("#modal-note-content");
    modalEditor.innerHTML = entry ? noteDisplayHtml(entry) : "";
    const originalHtml = sanitizeNoteHtml(modalEditor.innerHTML);
    const originalTags = entry?.tags ? [...entry.tags] : [];
    activeModalNoteState = { id: entry?.id || "", isNew: !entry, originalHtml, originalTags };
    renderNoteTagPicker(entry ? (entry.tags || []) : [DEFAULT_NOTE_TAG], "note-tag-picker", { autoDefault: !entry });
    cancelBtn.hidden = Boolean(entry);
    cancelBtn.textContent = "关闭";
    submitBtn.innerHTML = entry ? "完成 <span>✓</span>" : "保存小记 <span>↗</span>";
    submitBtn.setAttribute("aria-label", entry ? "完成" : "保存小记");
    submitBtn.setAttribute("title", entry ? "完成" : "保存小记");
  } else {
    activeModalNoteState = null;
    cancelBtn.hidden = false;
    cancelBtn.textContent = "取消";
    submitBtn.innerHTML = "保存记录 <span>↗</span>";
  }
  showModal("entry-modal");
  if (selectedKind === "notes") {
    requestAnimationFrame(() => layoutNoteTagOverflow("note-tag-picker"));
    placeCaretAtEnd(document.querySelector("#modal-note-content"));
  } else {
    form.elements.title.focus();
  }
}
function startNoteCapture() {
  if (window.matchMedia("(max-width: 700px)").matches) { openEntry(null, "notes"); return; }
  if (currentView !== "notes") setView("notes");
  requestAnimationFrame(() => document.querySelector("#inline-note-content")?.focus());
}
function closeNoteTagOverflowMenu() {
  OverlayStore.closePopoverIf("note-tag-overflow-menu");
}
function updateNoteTagMoreButtonState(picker) {
  const moreBtn = picker?.querySelector("[data-note-tag-more]");
  if (!moreBtn) return;
  const hiddenSelectedCount = [...picker.querySelectorAll("[data-tag][hidden][aria-pressed='true']")].length;
  moreBtn.classList.toggle("has-selected", hiddenSelectedCount > 0);
  moreBtn.textContent = hiddenSelectedCount > 0 ? `⋯ ${hiddenSelectedCount}` : "⋯";
  moreBtn.setAttribute("aria-label", hiddenSelectedCount > 0 ? `更多标签（已选 ${hiddenSelectedCount} 个）` : "更多标签");
}
function applyNoteTagButtonToggle(picker, button, pickerId) {
  const tag = button.dataset.tag;
  const active = button.getAttribute("aria-pressed") === "true";
  const isAutoDefault = picker.dataset.autoDefaultTag === "1";
  if (!active && isAutoDefault && tag !== DEFAULT_NOTE_TAG) {
    picker.querySelectorAll(`[data-tag]`).forEach((btn) => {
      if (btn.dataset.tag === DEFAULT_NOTE_TAG) {
        btn.setAttribute("aria-pressed", "false");
        btn.classList.remove("selected");
      }
    });
    picker.dataset.autoDefaultTag = "0";
  }
  button.setAttribute("aria-pressed", String(!active));
  button.classList.toggle("selected", !active);
  if (isAutoDefault && tag === DEFAULT_NOTE_TAG && active) {
    picker.dataset.autoDefaultTag = "0";
  }
  if (pickerId === "note-tag-picker-inline") {
    inlineNoteTags = picker.dataset.autoDefaultTag === "1" ? [] : selectedNoteTags(pickerId);
  }
  updateNoteTagMoreButtonState(picker);
  syncNoteDraftsSnapshot();
}
function openNoteTagOverflowMenu(picker, moreBtn, pickerId) {
  const hiddenTags = [...picker.querySelectorAll("[data-tag][hidden]")];
  if (!hiddenTags.length) return;
  OverlayStore.togglePopover("note-tag-overflow-menu", () => {
    const menu = document.createElement("div");
    menu.className = "note-tag-overflow-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "更多标签");
    const syncMenuPills = () => {
      menu.querySelectorAll("[data-overflow-tag]").forEach((pill) => {
        const real = [...picker.querySelectorAll("[data-tag]")].find((btn) => btn.dataset.tag === pill.dataset.overflowTag);
        const isSelected = real?.getAttribute("aria-pressed") === "true";
        pill.classList.toggle("selected", Boolean(isSelected));
        pill.setAttribute("aria-pressed", String(Boolean(isSelected)));
      });
    };
    hiddenTags.forEach((realBtn) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `tag-choice${realBtn.getAttribute("aria-pressed") === "true" ? " selected" : ""}`;
      pill.dataset.overflowTag = realBtn.dataset.tag;
      pill.setAttribute("aria-pressed", realBtn.getAttribute("aria-pressed") || "false");
      pill.textContent = realBtn.dataset.tag;
      pill.addEventListener("click", (event) => {
        event.stopPropagation();
        applyNoteTagButtonToggle(picker, realBtn, pickerId);
        syncMenuPills();
      });
      menu.appendChild(pill);
    });
    OverlayStore.openPopover({
      id: "note-tag-overflow-menu",
      type: "note-tag-overflow-menu",
      el: menu,
      anchorEl: moreBtn,
      ownerModalId: "entry-modal",
      placement: "top-end",
      offset: 8,
      removeOnClose: true
    });
  });
}
function layoutNoteTagOverflow(pickerId = "note-tag-picker") {
  if (pickerId !== "note-tag-picker") return;
  const picker = document.getElementById(pickerId);
  const modal = document.getElementById("entry-modal");
  if (!picker || !modal) return;
  closeNoteTagOverflowMenu();
  picker.querySelector("[data-note-tag-more]")?.remove();
  const tagButtons = [...picker.querySelectorAll("[data-tag]")];
  tagButtons.forEach((btn) => { btn.hidden = false; });
  if (modal.hidden || !modal.classList.contains("note-sheet-mode") || !window.matchMedia("(max-width: 700px)").matches) return;
  const addInput = picker.querySelector(".note-tag-add-input");
  const rowWidth = picker.clientWidth;
  if (!rowWidth || !addInput || !tagButtons.length) return;
  const gap = parseFloat(window.getComputedStyle(picker).columnGap || window.getComputedStyle(picker).gap || "8") || 8;
  const addWidth = addInput.getBoundingClientRect().width;
  const totalTagsWidth = tagButtons.reduce((sum, btn) => sum + btn.getBoundingClientRect().width + gap, 0);
  if (totalTagsWidth + addWidth <= rowWidth + 1) return;
  const moreBtn = document.createElement("button");
  moreBtn.type = "button";
  moreBtn.className = "note-tag-more-btn";
  moreBtn.dataset.noteTagMore = "1";
  moreBtn.setAttribute("aria-haspopup", "menu");
  moreBtn.setAttribute("aria-expanded", "false");
  moreBtn.textContent = "⋯";
  picker.insertBefore(moreBtn, addInput);
  const moreReserve = Math.max(moreBtn.getBoundingClientRect().width, 46);
  const budget = Math.max(0, rowWidth - addWidth - moreReserve - gap * 2);
  let used = 0;
  let hiddenCount = 0;
  tagButtons.forEach((btn) => {
    const w = btn.getBoundingClientRect().width;
    const needed = used === 0 ? w : w + gap;
    if (hiddenCount === 0 && used + needed <= budget) {
      used += needed;
    } else {
      btn.hidden = true;
      hiddenCount += 1;
    }
  });
  if (!hiddenCount) {
    moreBtn.remove();
    return;
  }
  updateNoteTagMoreButtonState(picker);
  moreBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    openNoteTagOverflowMenu(picker, moreBtn, pickerId);
  });
}
let noteTagInputSizer = null;
function syncNoteTagInputWidth(input) {
  if (!input) return;
  if (!noteTagInputSizer) {
    noteTagInputSizer = document.createElement("span");
    noteTagInputSizer.setAttribute("aria-hidden", "true");
    noteTagInputSizer.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;white-space:pre;";
    document.body.appendChild(noteTagInputSizer);
  }
  const style = window.getComputedStyle(input);
  noteTagInputSizer.style.fontFamily = style.fontFamily;
  noteTagInputSizer.style.fontSize = style.fontSize;
  noteTagInputSizer.style.fontWeight = style.fontWeight;
  noteTagInputSizer.style.fontStyle = style.fontStyle;
  noteTagInputSizer.style.letterSpacing = style.letterSpacing;
  noteTagInputSizer.textContent = input.value || input.placeholder || "";
  const textWidth = noteTagInputSizer.getBoundingClientRect().width;
  const chrome =
    (parseFloat(style.paddingLeft) || 0) +
    (parseFloat(style.paddingRight) || 0) +
    (parseFloat(style.borderLeftWidth) || 0) +
    (parseFloat(style.borderRightWidth) || 0) +
    2;
  input.style.width = `${Math.ceil(textWidth + chrome)}px`;
}
function selectedNoteTags(pickerId = "note-tag-picker") {
  return [...document.querySelectorAll(`#${pickerId} [aria-pressed=true]`)].map((button) => button.dataset.tag);
}
function renderNoteTagPicker(selected = [], pickerId = "note-tag-picker", { autoDefault = false } = {}) {
  const picker = document.getElementById(pickerId);
  if (!picker) return;
  closeNoteTagOverflowMenu();
  picker.dataset.autoDefaultTag = autoDefault ? "1" : "0";
  const selectedSet = new Set(selected);
  const orderedTags = getOrderedNoteTags();
  picker.innerHTML = `${orderedTags.map((tag) => `<button type="button" class="tag-choice${selectedSet.has(tag) ? " selected" : ""}" data-tag="${esc(tag)}" aria-pressed="${selectedSet.has(tag)}">${esc(tag)}</button>`).join("")}<input type="text" class="note-tag-add-input" placeholder="＋ 添加标签" aria-label="输入并添加标签" />`;
  picker.querySelectorAll("[data-tag]").forEach((button) => button.addEventListener("click", () => {
    applyNoteTagButtonToggle(picker, button, pickerId);
  }));
  const input = picker.querySelector(".note-tag-add-input");
  const refreshInputSize = () => {
    syncNoteTagInputWidth(input);
    if (pickerId === "note-tag-picker") layoutNoteTagOverflow(pickerId);
  };
  input.addEventListener("focus", () => closeNoteTagOverflowMenu());
  input.addEventListener("input", refreshInputSize);
  input.addEventListener("compositionend", refreshInputSize);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); input.dataset.committing = "true"; addAndSelectNoteTag(input.value, pickerId); }
  });
  input.addEventListener("blur", () => { if (input.value.trim() && input.dataset.committing !== "true") addAndSelectNoteTag(input.value, pickerId); });
  syncNoteTagInputWidth(input);
  if (pickerId === "note-tag-picker") requestAnimationFrame(refreshInputSize);
}
async function addAndSelectNoteTag(value, pickerId) {
  const requested = String(value || "").trim();
  if (!requested) return;
  const picker = document.getElementById(pickerId);
  const existing = noteTags.find((tag) => tag.toLocaleLowerCase() === requested.toLocaleLowerCase());
  const tag = existing || requested;
  if (!existing) noteTags = [...noteTags, tag];
  const isAutoDefault = picker?.dataset.autoDefaultTag === "1";
  let currentSelected = selectedNoteTags(pickerId);
  let nextAutoDefault = isAutoDefault;
  if (isAutoDefault && tag !== DEFAULT_NOTE_TAG) {
    currentSelected = currentSelected.filter((item) => item !== DEFAULT_NOTE_TAG);
    nextAutoDefault = false;
  } else if (isAutoDefault && tag === DEFAULT_NOTE_TAG) {
    nextAutoDefault = false;
  }
  const selected = [...new Set([...currentSelected, tag])];
  if (pickerId === "note-tag-picker-inline") inlineNoteTags = nextAutoDefault ? [] : selected;
  persistNoteTagsLocal();
  renderNoteTagPicker(selected, pickerId, { autoDefault: nextAutoDefault });
  syncNoteDraftsSnapshot();
  if (!existing) await saveNoteTagsRemote();
  showToast(existing ? "已选择这个标签" : "标签已添加并选中");
}
let editingTagManagerName = "";
function renderTagManager() {
  const list = document.querySelector("#tag-manager-list");
  if (!list) return;
  prunePinnedNoteTags();
  const countEl = document.querySelector("#tag-manager-count");
  if (countEl) countEl.textContent = `· ${noteTags.length}个`;
  const stats = getNoteTagStats();
  const customTags = getOrderedCustomNoteTags(stats);
  const pinnedSet = new Set(pinnedNoteTags);
  const emptyTags = customTags.filter((tag) => (stats.get(tag)?.count || 0) === 0);
  const pinIcon = (filled) => filled
    ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(42deg)" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`
    : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(42deg)" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
  const editIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.2-10.2a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/></svg>`;
  const trashIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 12.5h9l1-12.5"/><path d="M10 11v5M14 11v5"/></svg>`;
  const lockIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/></svg>`;
  const systemRemarks = {
    [DEFAULT_NOTE_TAG]: "默认选中标签",
    [DRAFT_NOTE_TAG]: "中途退出编辑的小记 / 原有标签被删完"
  };
  const customRowsHtml = customTags.length
    ? customTags.map((tag) => {
        const count = stats.get(tag)?.count || 0;
        const isPinned = pinnedSet.has(tag);
        if (editingTagManagerName === tag) {
          return `<div class="tag-sheet-row is-editing" data-tag-row="${esc(tag)}"><div class="tag-sheet-rename-wrap"><span class="tag-sheet-row-hash">#</span><input type="text" class="tag-sheet-rename-input" value="${esc(tag)}" data-rename-input="${esc(tag)}" aria-label="重命名标签" /></div><div class="tag-sheet-row-actions"><button type="button" class="tag-sheet-text-btn confirm" data-rename-save="${esc(tag)}">保存</button><button type="button" class="tag-sheet-text-btn" data-rename-cancel="1">取消</button></div></div>`;
        }
        return `<div class="tag-sheet-row" data-tag-row="${esc(tag)}"><div class="tag-sheet-row-main"><span class="tag-sheet-row-hash">#</span><span class="tag-sheet-row-name">${esc(tag)}</span><span class="tag-sheet-row-count">${count}条</span></div><div class="tag-sheet-row-actions"><button type="button" class="tag-sheet-icon-btn${isPinned ? " is-pinned" : ""}" data-pin-tag="${esc(tag)}" aria-label="${isPinned ? "取消置顶" : "置顶标签"}" title="${isPinned ? "取消置顶" : "置顶"}">${pinIcon(isPinned)}</button><button type="button" class="tag-sheet-icon-btn" data-rename-tag="${esc(tag)}" aria-label="重命名标签" title="重命名">${editIcon}</button><button type="button" class="tag-sheet-icon-btn danger" data-delete-tag="${esc(tag)}" aria-label="删除标签" title="删除">${trashIcon}</button></div></div>`;
      }).join("")
    : `<div class="tag-sheet-empty">暂无自定义标签，在上方输入添加</div>`;
  const systemRowsHtml = DEFAULT_NOTE_TAGS.map((tag) => {
    const count = stats.get(tag)?.count || 0;
    const remark = systemRemarks[tag] || "";
    return `<div class="tag-sheet-row is-system"><div class="tag-sheet-row-main"><span class="tag-sheet-row-hash">#</span><span class="tag-sheet-row-name">${esc(tag)}</span><span class="tag-sheet-row-count">${count}条</span>${remark ? `<small class="tag-sheet-remark">${esc(remark)}</small>` : ""}</div><span class="tag-sheet-lock" aria-label="系统默认标签">${lockIcon}</span></div>`;
  }).join("");
  const cleanBtnHtml = emptyTags.length
    ? `<button type="button" class="tag-sheet-clean-btn" data-clean-empty-tags="1">清理空标签 (${emptyTags.length})</button>`
    : "";
  list.innerHTML = `<section class="tag-sheet-section"><div class="tag-sheet-section-head"><span>自定义标签</span>${cleanBtnHtml}</div><div class="tag-sheet-group">${customRowsHtml}</div></section><section class="tag-sheet-section"><div class="tag-sheet-section-head"><span>系统默认</span></div><div class="tag-sheet-group">${systemRowsHtml}</div></section>`;
  list.querySelector("[data-clean-empty-tags]")?.addEventListener("click", async () => {
    if (!emptyTags.length) return;
    const confirmed = await showConfirmDialog({
      title: `清理 ${emptyTags.length} 个空标签？`,
      desc: "以下标签当前没有任何小记使用：",
      tags: emptyTags,
      confirmText: "确认清理",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    const removeSet = new Set(emptyTags);
    noteTags = noteTags.filter((item) => !removeSet.has(item));
    pinnedNoteTags = pinnedNoteTags.filter((item) => !removeSet.has(item));
    inlineNoteTags = inlineNoteTags.filter((item) => !removeSet.has(item));
    if (removeSet.has(activeNoteTagFilter)) activeNoteTagFilter = "";
    persistNoteTagsLocal();
    persistPinnedNoteTagsLocal();
    editingTagManagerName = "";
    renderTagManager();
    refreshAllNoteTagPickers();
    render();
    showToast(`已清理 ${emptyTags.length} 个空标签`);
    await saveNoteTagsRemote();
  });
  list.querySelectorAll("[data-pin-tag]").forEach((button) => button.addEventListener("click", () => {
    const tag = button.dataset.pinTag;
    if (!tag || DEFAULT_NOTE_TAGS.includes(tag)) return;
    const exists = pinnedNoteTags.includes(tag);
    pinnedNoteTags = exists
      ? pinnedNoteTags.filter((item) => item !== tag)
      : [tag, ...pinnedNoteTags];
    persistPinnedNoteTagsLocal();
    renderTagManager();
    refreshAllNoteTagPickers();
    render();
    showToast(exists ? `已取消置顶「${tag}」` : `已置顶「${tag}」`);
  }));
  list.querySelectorAll("[data-rename-tag]").forEach((button) => button.addEventListener("click", () => {
    editingTagManagerName = button.dataset.renameTag || "";
    renderTagManager();
    const input = list.querySelector(`[data-rename-input="${CSS.escape(editingTagManagerName)}"]`);
    if (input) { input.focus(); input.select(); }
  }));
  const commitRename = async (oldTag) => {
    const input = list.querySelector(`[data-rename-input="${CSS.escape(oldTag)}"]`);
    const nextTag = (input?.value || "").trim();
    if (!nextTag || nextTag === oldTag) {
      editingTagManagerName = "";
      renderTagManager();
      return;
    }
    if (noteTags.some((item) => item !== oldTag && item.toLocaleLowerCase() === nextTag.toLocaleLowerCase())) {
      showToast("这个标签已经存在");
      input?.focus();
      return;
    }
    noteTags = noteTags.map((item) => item === oldTag ? nextTag : item);
    pinnedNoteTags = pinnedNoteTags.map((item) => item === oldTag ? nextTag : item);
    inlineNoteTags = inlineNoteTags.map((item) => item === oldTag ? nextTag : item);
    if (activeNoteTagFilter === oldTag) activeNoteTagFilter = nextTag;
    const changed = entries.filter((entry) => entry.kind === "notes" && (entry.tags || []).includes(oldTag));
    for (const entry of changed) {
      entry.tags = [...new Set(entry.tags.map((item) => item === oldTag ? nextTag : item))];
      entry.updatedAt = new Date().toISOString();
    }
    editingTagManagerName = "";
    persistNoteTagsLocal();
    persistPinnedNoteTagsLocal();
    persistLocal();
    await saveNoteTagsRemote();
    for (const entry of changed) await saveRemote(entry);
    const modalPicker = document.getElementById("note-tag-picker");
    if (modalPicker) {
      modalPicker.querySelectorAll("[data-tag]").forEach((btn) => { if (btn.dataset.tag === oldTag) btn.dataset.tag = nextTag; });
    }
    renderTagManager();
    refreshAllNoteTagPickers();
    render();
    showToast(`已重命名为「${nextTag}」`);
  };
  list.querySelectorAll("[data-rename-save]").forEach((button) => button.addEventListener("click", () => {
    void commitRename(button.dataset.renameSave || "");
  }));
  list.querySelectorAll("[data-rename-cancel]").forEach((button) => button.addEventListener("click", () => {
    editingTagManagerName = "";
    renderTagManager();
  }));
  list.querySelectorAll("[data-rename-input]").forEach((input) => {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); void commitRename(input.dataset.renameInput || ""); }
      else if (event.key === "Escape") { event.preventDefault(); editingTagManagerName = ""; renderTagManager(); }
    });
  });
  list.querySelectorAll("[data-delete-tag]").forEach((button) => button.addEventListener("click", async () => {
    const tag = button.dataset.deleteTag;
    if (!window.confirm(`删除标签“${tag}”？因此变成无标签的小记会自动转为“${DRAFT_NOTE_TAG}”。`)) return;
    noteTags = noteTags.filter((item) => item !== tag);
    pinnedNoteTags = pinnedNoteTags.filter((item) => item !== tag);
    inlineNoteTags = inlineNoteTags.filter((item) => item !== tag);
    if (activeNoteTagFilter === tag) activeNoteTagFilter = "";
    const changed = entries.filter((entry) => entry.kind === "notes" && (entry.tags || []).includes(tag));
    for (const entry of changed) {
      entry.tags = entry.tags.filter((item) => item !== tag);
      if (!entry.tags.length) entry.tags = [DRAFT_NOTE_TAG];
      entry.updatedAt = new Date().toISOString();
    }
    persistNoteTagsLocal();
    persistPinnedNoteTagsLocal();
    persistLocal();
    await saveNoteTagsRemote();
    for (const entry of changed) await saveRemote(entry);
    editingTagManagerName = "";
    renderTagManager();
    refreshAllNoteTagPickers();
    render();
    showToast(`已删除标签「${tag}」`);
  }));
}
function openTagManager() {
  editingTagManagerName = "";
  document.querySelector("#tag-create-form").reset();
  renderTagManager();
  showModal("tag-manager-modal");
}
function makeNoteTitle(htmlOrText, date) {
  const body = notePlainText(htmlOrText, true).replace(/\s+/g, " ").trim();
  return body ? body.slice(0, 120) : `小记 · ${shortDate(date)}`;
}
function formatFullDate(value) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}
function readNoteDrafts() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTE_DRAFT_KEY) || "null");
    return parsed && typeof parsed === "object" ? parsed : { inline: null, modal: null };
  } catch { return { inline: null, modal: null }; }
}
function writeNoteDrafts(drafts) {
  if (!drafts?.inline && !drafts?.modal) localStorage.removeItem(NOTE_DRAFT_KEY);
  else localStorage.setItem(NOTE_DRAFT_KEY, JSON.stringify(drafts));
}
let entryMutationSeqCounter = 0;
const entryMutationSeq = new Map();
const inFlightSaveRemotes = new Map();
let realtimeEntriesDirty = false;
function recordEntryMutation(id) {
  if (!id) return 0;
  entryMutationSeqCounter += 1;
  entryMutationSeq.set(id, entryMutationSeqCounter);
  return entryMutationSeqCounter;
}
function readPendingSyncIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTE_PENDING_SYNC_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function markPendingSync(id) {
  if (!id) return;
  recordEntryMutation(id);
  const next = [...new Set([...readPendingSyncIds(), id])];
  localStorage.setItem(NOTE_PENDING_SYNC_KEY, JSON.stringify(next));
}
function clearPendingSync(id) {
  const next = readPendingSyncIds().filter((item) => item !== id);
  if (next.length) localStorage.setItem(NOTE_PENDING_SYNC_KEY, JSON.stringify(next));
  else localStorage.removeItem(NOTE_PENDING_SYNC_KEY);
}
function readPendingDeleteIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_DELETE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function markPendingDelete(id) {
  if (!id) return;
  recordEntryMutation(id);
  const next = [...new Set([...readPendingDeleteIds(), id])];
  localStorage.setItem(PENDING_DELETE_KEY, JSON.stringify(next));
}
function clearPendingDelete(id) {
  const next = readPendingDeleteIds().filter((item) => item !== id);
  if (next.length) localStorage.setItem(PENDING_DELETE_KEY, JSON.stringify(next));
  else localStorage.removeItem(PENDING_DELETE_KEY);
}
function syncNoteDraftsSnapshot() {
  const drafts = readNoteDrafts();
  const cleanInline = sanitizeNoteHtml(inlineNoteDraft);
  drafts.inline = hasNoteContent(cleanInline) ? { html: cleanInline, tags: [...inlineNoteTags], updatedAt: new Date().toISOString() } : null;
  const entryModalOpen = !document.getElementById("entry-modal").hidden && activeModalNoteState;
  if (entryModalOpen) {
    const modalEditor = document.querySelector("#modal-note-content");
    const cleanModal = sanitizeNoteHtml(modalEditor?.innerHTML || "");
    const modalTags = selectedNoteTags("note-tag-picker");
    const changed = activeModalNoteState.isNew
      ? hasNoteContent(cleanModal)
      : (cleanModal !== activeModalNoteState.originalHtml || JSON.stringify(modalTags) !== JSON.stringify(activeModalNoteState.originalTags));
    drafts.modal = changed && hasNoteContent(cleanModal)
      ? { id: activeModalNoteState.id, isNew: activeModalNoteState.isNew, html: cleanModal, tags: modalTags, updatedAt: new Date().toISOString() }
      : null;
  } else {
    drafts.modal = null;
  }
  writeNoteDrafts(drafts);
}
function ensureDraftTagAvailable() {
  if (noteTags.includes(DRAFT_NOTE_TAG)) return;
  noteTags = normalizeNoteTags([...noteTags, DRAFT_NOTE_TAG]);
  persistNoteTagsLocal();
  void saveNoteTagsRemote();
}
function isPrimarySidebarOpen() {
  return OverlayStore.hasModal("mobile-sidebar") || OverlayStore.hasModal("kb-space-overlay");
}
function openMobileSidebar() {
  const sidebar = document.querySelector("#sidebar");
  if (!sidebar) return;
  sidebar.classList.add("open");
  document.body.classList.add("sidebar-open");
  OverlayStore.pushModal({
    id: "mobile-sidebar",
    type: "drawer",
    level: "L3",
    el: sidebar,
    backdrop: true,
    closeOnBackdrop: true,
    onClose: () => {
      sidebar.classList.remove("open");
      document.body.classList.remove("sidebar-open");
    }
  });
}
function closeMobileSidebar() {
  closeSpaceOverlay();
  OverlayStore.popModal("mobile-sidebar", "manual", { skipOnClose: true });
  document.querySelector("#sidebar")?.classList.remove("open");
  document.body.classList.remove("sidebar-open");
}
function dismissEntryModal(reason = "exit") {
  const modal = document.getElementById("entry-modal");
  const popped = OverlayStore.popModal("entry-modal", reason, { skipOnClose: true });
  if (!popped && modal && !modal.classList.contains("is-closing")) {
    modal.hidden = true;
  }
}
function showModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const level = OverlayStore.getModalLevel(id);
  const isMobileNoteSheet = id === "entry-modal"
    && el.classList.contains("note-sheet-mode")
    && window.matchMedia("(max-width: 700px)").matches;
  const isSheet = isMobileNoteSheet
    || (id === "todo-modal" && el.classList.contains("todo-mobile-sheet"))
    || (id === "tag-manager-modal" && window.matchMedia("(max-width: 700px)").matches);
  const type = level === "L4" ? "confirm" : (isSheet ? "sheet" : "dialog");
  const isNoteDeleteCard = id === "note-action-modal" && el.classList.contains("is-note-delete-card");
  OverlayStore.pushModal({
    id,
    type,
    level,
    el,
    backdrop: true,
    closeOnBackdrop: true,
    backdropClass: isMobileNoteSheet ? "is-sheet-backdrop" : "",
    exitDurationMs: isNoteDeleteCard ? 150 : (isMobileNoteSheet ? 220 : 0),
    backdropExitMs: isMobileNoteSheet ? 200 : 0,
    onClose: () => {
      if (id === "app-confirm-modal") {
        const resolve = pendingAppConfirmResolve;
        pendingAppConfirmResolve = null;
        if (resolve) resolve(false);
        return;
      }
      if (id === "entry-modal" && activeModalNoteState) {
        void exitEntryModal();
      }
    }
  });
}
let pendingAppConfirmResolve = null;
function settleAppConfirm(result) {
  const resolve = pendingAppConfirmResolve;
  pendingAppConfirmResolve = null;
  OverlayStore.popModal("app-confirm-modal", result ? "confirm" : "cancel", { skipOnClose: true });
  if (resolve) resolve(Boolean(result));
}
function showConfirmDialog({ title = "确认继续吗？", desc = "", tags = [], confirmText = "确定", cancelText = "取消", danger = false } = {}) {
  if (pendingAppConfirmResolve) settleAppConfirm(false);
  const modal = document.getElementById("app-confirm-modal");
  if (!modal) return Promise.resolve(false);
  document.querySelector("#app-confirm-title").textContent = title;
  document.querySelector("#app-confirm-desc").textContent = desc;
  const tagsEl = document.querySelector("#app-confirm-tags");
  if (tagsEl) {
    if (tags.length) {
      tagsEl.innerHTML = tags.map((tag) => `<span class="app-confirm-tag-chip"># ${esc(tag)}</span>`).join("");
      tagsEl.hidden = false;
    } else {
      tagsEl.innerHTML = "";
      tagsEl.hidden = true;
    }
  }
  const okBtn = document.querySelector("#app-confirm-ok");
  const cancelBtn = document.querySelector("#app-confirm-cancel");
  if (okBtn) {
    okBtn.textContent = confirmText;
    okBtn.className = danger ? "button danger" : "button primary";
  }
  if (cancelBtn) cancelBtn.textContent = cancelText;
  showModal("app-confirm-modal");
  return new Promise((resolve) => { pendingAppConfirmResolve = resolve; });
}
document.querySelector("#app-confirm-ok")?.addEventListener("click", () => settleAppConfirm(true));
function closeModal(id) {
  if (id === "app-confirm-modal") {
    settleAppConfirm(false);
    return;
  }
  closeLinkFloatingUi();
  if (!OverlayStore.popModal(id, "manual")) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }
}
function rowToEntry(row) { return { id: row.id, kind: row.kind, title: row.title, content: row.content || "", tags: row.tags || [], data: row.data || {}, createdAt: row.created_at, updatedAt: row.updated_at }; }
function entryToRow(entry) {
  const rawTitle = String(entry.title ?? "");
  const safeTitle = (rawTitle.trim() ? rawTitle : (entry.kind === "knowledge" ? "无标题页面" : "未命名")).slice(0, 120);
  return { id: entry.id, user_id: session.user.id, kind: entry.kind, title: safeTitle, content: entry.content, tags: entry.tags, data: entry.data, created_at: entry.createdAt, updated_at: entry.updatedAt };
}
async function saveRemote(entry) {
  if (!cloud || !session) return true;
  const snapshotUpdatedAt = entry.updatedAt;
  recordEntryMutation(entry.id);
  markPendingSync(entry.id);
  clearPendingDelete(entry.id);
  inFlightSaveRemotes.set(entry.id, snapshotUpdatedAt);
  setSyncLabel("正在同步…", "busy");
  try {
    const { error } = await cloud.from("entries").upsert(entryToRow(entry), { onConflict: "id" });
    if (error) { setSyncLabel("同步失败", "error"); showToast(`已保存在本机，同步失败：${error.message}`); return false; }
    recordEntryMutation(entry.id);
    const current = entries.find((item) => item.id === entry.id);
    if (!current || current.updatedAt === snapshotUpdatedAt) clearPendingSync(entry.id);
    setSyncLabel("已同步"); return true;
  } finally {
    if (inFlightSaveRemotes.get(entry.id) === snapshotUpdatedAt) inFlightSaveRemotes.delete(entry.id);
  }
}
async function deleteRemote(id) {
  clearPendingSync(id);
  if (!cloud || !session) return;
  markPendingDelete(id);
  setSyncLabel("正在同步…", "busy");
  const { error } = await cloud.from("entries").delete().eq("id", id);
  if (error) { setSyncLabel("同步失败", "error"); showToast(`删除云端记录失败：${error.message}`); }
  else { clearPendingDelete(id); setSyncLabel("已同步"); }
}
function buildNoteHistory(old, cleanHtml, finalTags, now, action) {
  const snapshot = { savedAt: now, action, content: cleanHtml, richText: true, tags: [...finalTags] };
  if (!old) return [snapshot];
  const base = noteHistorySnapshots(old).map((item) => ({ ...item }));
  const latest = base[base.length - 1];
  const sameAsLatest = latest && sanitizeNoteHtml(latest.content || "") === cleanHtml && JSON.stringify(latest.tags || []) === JSON.stringify(finalTags);
  if (sameAsLatest) return base;
  const next = [...base, snapshot];
  return next.length > 50 ? [next[0], ...next.slice(-49)] : next;
}
async function saveNoteRecord(htmlOrText, tags = [], id = "", { isDraft = false, silent = false, skipDomUpdate = false, immediatePersist = false, historyAction = "" } = {}) {
  const cleanHtml = sanitizeNoteHtml(htmlOrText);
  if (!hasNoteContent(cleanHtml)) return null;
  if (isDraft) ensureDraftTagAvailable();
  const old = entries.find((entry) => entry.id === id);
  const now = new Date().toISOString();
  const finalTags = isDraft
    ? [...new Set([...(tags || []).filter((tag) => tag !== DEFAULT_NOTE_TAG), DRAFT_NOTE_TAG])]
    : ((tags || []).length ? [...tags] : [DRAFT_NOTE_TAG]);
  const action = historyAction || (old ? "edit" : (isDraft ? "draft" : "create"));
  const history = buildNoteHistory(old, cleanHtml, finalTags, now, action);
  const entry = {
    id: old?.id || crypto.randomUUID(),
    kind: "notes",
    title: makeNoteTitle(cleanHtml, now),
    content: cleanHtml,
    tags: finalTags,
    data: { ...(old?.data || {}), richText: true, history },
    createdAt: old?.createdAt || now,
    updatedAt: now
  };
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) entries[index] = entry; else entries.unshift(entry);
  if (!id) {
    inlineNoteDraft = "";
    inlineNoteTags = [];
  }
  activeModalNoteState = null;
  if (!skipDomUpdate) {
    dismissEntryModal("save");
    if (currentView === "notes") {
      const list = document.querySelector(".notes-list");
      if (list) {
        const oldCard = list.querySelector(`[data-note-card="${CSS.escape(entry.id)}"]`);
        const cardElement = document.createElement("div"); cardElement.innerHTML = noteCard(entry);
        const nextCard = cardElement.firstElementChild;
        if (oldCard) {
          oldCard.replaceWith(nextCard);
          bindNoteCardEdit(nextCard);
        } else {
          list.innerHTML = renderNotesListMarkup(filtered("notes"));
          list.querySelectorAll("[data-note-card]").forEach(bindNoteCardEdit);
          bindNoteDateGroupHeads(list);
          setupNotesStickyTracking();
        }
      }
      if (!id) {
        const inlineEditor = document.querySelector("#inline-note-content");
        if (inlineEditor) { inlineEditor.innerHTML = ""; renderNoteTagPicker([DEFAULT_NOTE_TAG], "note-tag-picker-inline", { autoDefault: true }); }
      }
      updateCounts();
    } else render();
  }
  syncNoteDraftsSnapshot();
  if (immediatePersist) persistLocal(); else schedulePersistLocal();
  if (!silent) showToast(isDraft ? `未保存小记已自动存为「${DRAFT_NOTE_TAG}」` : old ? "小记已保存" : "小记已保存");
  if (cloud && session) {
    markPendingSync(entry.id);
    void saveRemote(entry).then((ok) => { if (ok) clearPendingSync(entry.id); });
  }
  return entry;
}
async function flushInlineNoteDraftAsDraft() {
  const cleanHtml = sanitizeNoteHtml(inlineNoteDraft);
  if (!hasNoteContent(cleanHtml)) return;
  const tags = [...inlineNoteTags];
  inlineNoteDraft = "";
  inlineNoteTags = [];
  await saveNoteRecord(cleanHtml, tags, "", { isDraft: true, skipDomUpdate: true, immediatePersist: true });
}
async function exitEntryModal() {
  if (noteModalSubmitting) return;
  noteModalSubmitting = true;
  try {
    const modal = document.getElementById("entry-modal");
    const state = activeModalNoteState;
    const modalEditor = document.querySelector("#modal-note-content");
    if (state && modalEditor && document.activeElement === modalEditor) {
      modalEditor.blur();
      await new Promise((r) => setTimeout(r, 30));
    }
    activeModalNoteState = null;
    dismissEntryModal("exit");
    if (!state) return;
    const cleanHtml = sanitizeNoteHtml(modalEditor?.innerHTML || "");
    const tags = selectedNoteTags("note-tag-picker");
    if (state.isNew) {
      if (hasNoteContent(cleanHtml)) {
        await saveNoteRecord(cleanHtml, tags, "", { isDraft: true, immediatePersist: true });
      } else {
        syncNoteDraftsSnapshot();
      }
      return;
    }
    const changed = cleanHtml !== state.originalHtml || JSON.stringify(tags) !== JSON.stringify(state.originalTags);
    if (changed) {
      if (hasNoteContent(cleanHtml)) {
        await saveNoteRecord(cleanHtml, tags, state.id, { isDraft: false, silent: true, immediatePersist: true });
        showToast("小记已自动保存");
      } else {
        showToast("内容为空，已保留原小记");
      }
    }
    syncNoteDraftsSnapshot();
  } finally {
    noteModalSubmitting = false;
  }
}
function flushNotesOnExit() {
  const modal = document.getElementById("entry-modal");
  if (activeModalNoteState && modal && !modal.hidden) {
    const modalEditor = document.querySelector("#modal-note-content");
    const cleanHtml = sanitizeNoteHtml(modalEditor?.innerHTML || "");
    const tags = selectedNoteTags("note-tag-picker");
    const state = activeModalNoteState;
    activeModalNoteState = null;
    if (state.isNew && hasNoteContent(cleanHtml)) {
      void saveNoteRecord(cleanHtml, tags, "", { isDraft: true, silent: true, skipDomUpdate: true, immediatePersist: true });
    } else if (!state.isNew && hasNoteContent(cleanHtml)) {
      const changed = cleanHtml !== state.originalHtml || JSON.stringify(tags) !== JSON.stringify(state.originalTags);
      if (changed) void saveNoteRecord(cleanHtml, tags, state.id, { isDraft: false, silent: true, skipDomUpdate: true, immediatePersist: true });
    }
  }
  const cleanInline = sanitizeNoteHtml(inlineNoteDraft);
  if (hasNoteContent(cleanInline)) {
    const tags = [...inlineNoteTags];
    inlineNoteDraft = "";
    inlineNoteTags = [];
    void saveNoteRecord(cleanInline, tags, "", { isDraft: true, silent: true, skipDomUpdate: true, immediatePersist: true });
  }
  writeNoteDrafts({ inline: null, modal: null });
}
async function recoverInterruptedNoteDrafts() {
  if (interruptedDraftsRecovered) return;
  interruptedDraftsRecovered = true;
  const drafts = readNoteDrafts();
  const modalOpen = Boolean(!document.getElementById("entry-modal")?.hidden && activeModalNoteState);
  const inlineEditor = document.querySelector("#inline-note-content");
  const inlineActive = Boolean(
    hasNoteContent(inlineNoteDraft)
    || (inlineEditor && (document.activeElement === inlineEditor || hasNoteContent(inlineEditor.innerHTML)))
  );
  let recovered = 0;
  const nextDrafts = { inline: null, modal: null };
  if (drafts.modal && hasNoteContent(drafts.modal.html)) {
    if (modalOpen) {
      nextDrafts.modal = drafts.modal;
    } else {
      const saved = await saveNoteRecord(drafts.modal.html, drafts.modal.tags || [], drafts.modal.id || "", {
        isDraft: Boolean(drafts.modal.isNew),
        silent: true,
        skipDomUpdate: true,
        immediatePersist: true
      });
      if (saved) recovered += 1;
    }
  }
  if (drafts.inline && hasNoteContent(drafts.inline.html)) {
    if (inlineActive) {
      nextDrafts.inline = drafts.inline;
    } else {
      const saved = await saveNoteRecord(drafts.inline.html, drafts.inline.tags || [], "", {
        isDraft: true,
        silent: true,
        skipDomUpdate: true,
        immediatePersist: true
      });
      if (saved) recovered += 1;
    }
  }
  writeNoteDrafts(nextDrafts);
  if (recovered) {
    if (!modalOpen && !inlineActive) render();
    showToast(`已自动恢复并保存 ${recovered} 条未完成小记`);
  }
}
let noteTagsMutationSeq = 0;
let noteTagsSaveInFlight = 0;
let noteTagsRemoteSaveQueue = Promise.resolve();
let noteTagsPendingRemoteSync = false;
async function saveNoteTagsRemote() {
  noteTagsMutationSeq += 1;
  const taskSeq = noteTagsMutationSeq;
  persistNoteTagsLocal();
  if (!cloud || !session) return;
  const userId = session.user.id;
  const payloadTags = [...noteTags];
  noteTagsPendingRemoteSync = true;
  noteTagsSaveInFlight += 1;
  const task = noteTagsRemoteSaveQueue.then(async () => {
    const { error } = await cloud.from("user_settings").upsert({
      user_id: userId,
      note_tags: payloadTags,
      updated_at: new Date().toISOString()
    });
    if (error) showToast(`标签已保存在本机，云端同步失败：${error.message}`);
    else if (noteTagsMutationSeq === taskSeq) noteTagsPendingRemoteSync = false;
  });
  noteTagsRemoteSaveQueue = task.catch(() => {});
  try {
    await task;
  } finally {
    noteTagsSaveInFlight = Math.max(0, noteTagsSaveInFlight - 1);
  }
}
async function loadNoteTagsRemote() {
  if (!cloud || !session) return false;
  if (noteTagsSaveInFlight > 0) return false;
  if (noteTagsPendingRemoteSync) {
    await saveNoteTagsRemote();
    return false;
  }
  const querySeq = noteTagsMutationSeq;
  const { data, error } = await cloud.from("user_settings").select("note_tags").eq("user_id", session.user.id).maybeSingle();
  if (noteTagsSaveInFlight > 0 || noteTagsMutationSeq !== querySeq) return false;
  const localTags = noteTags;
  // 仅统计未移入回收箱的活跃小记标签，避免回收箱内旧小记把已清理的空标签复活
  const usedTags = entries.filter((entry) => entry.kind === "notes" && !entry.data?.trashedAt).flatMap((entry) => entry.tags || []);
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
  prunePinnedNoteTags();
  return true;
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (noteModalSubmitting) return;
  const old = entries.find((entry) => entry.id === form.elements.id.value);
  const kind = old?.kind || form.dataset.entryKind || (currentView === "home" ? "notes" : currentView);
  if (kind === "notes") {
    noteModalSubmitting = true;
    try {
      const modalEditor = document.querySelector("#modal-note-content");
      if (modalEditor && document.activeElement === modalEditor) {
        modalEditor.blur();
        await new Promise((r) => setTimeout(r, 30));
      }
      const html = modalEditor?.innerHTML || "";
      if (!hasNoteContent(html)) { showToast("请先输入小记内容"); modalEditor?.focus(); return; }
      await saveNoteRecord(html, selectedNoteTags(), old?.id || "", { immediatePersist: true });
    } finally {
      noteModalSubmitting = false;
    }
    return;
  }
  const id = old?.id || crypto.randomUUID();
  const now = new Date().toISOString();
  const data = { ...(old?.data || {}) };
  const body = form.elements.content.value.trim();
  if (kind === "skills") data.progress = Number(form.elements.progress.value || 0);
  if (kind === "assets") { data.category = form.elements.category.value.trim(); data.value = Number(form.elements.value.value || 0); data.currency = form.elements.currency.value; }
  if (kind === "novels") { data.project = form.elements.project.value.trim(); data.chapter = form.elements.chapter.value.trim() || "正文"; }
  const entry = { id, kind, title: form.elements.title.value.trim(), content: body, tags: form.elements.tags.value.split(",").map((tag) => tag.trim()).filter(Boolean), data, createdAt: old?.createdAt || now, updatedAt: now };
  const index = entries.findIndex((item) => item.id === id);
  if (index >= 0) entries[index] = entry; else entries.unshift(entry);
  persistLocal(); render(); closeModal("entry-modal"); showToast("已保存到你的空间");
  if (cloud && session) await saveRemote(entry);
});
async function deleteEntryById(id, { skipConfirm = false, permanent = false } = {}) {
  const entry = entries.find((item) => item.id === id);
  if (!entry) return false;
  if (!skipConfirm && !window.confirm(`删除「${entry.title || "这条小记"}」？此操作无法撤销。`)) return false;
  activeModalNoteState = null;
  if (entry.kind === "notes" && !permanent && !entry.data?.trashedAt) {
    const now = new Date().toISOString();
    entry.data = { ...(entry.data || {}), trashedAt: now };
    entry.updatedAt = now;
    persistLocal();
    syncNoteDraftsSnapshot();
    dismissEntryModal("delete");
    render();
    showToast("已移入小记回收箱");
    if (cloud && session) {
      markPendingSync(entry.id);
      void saveRemote(entry).then((ok) => { if (ok) clearPendingSync(entry.id); });
    }
    return true;
  }
  clearPendingSync(id);
  entries = entries.filter((item) => item.id !== id);
  persistLocal();
  syncNoteDraftsSnapshot();
  dismissEntryModal("delete");
  render();
  showToast("记录已彻底删除");
  await deleteRemote(id);
  return true;
}
let noteTrashMultiSelect = false;
let noteTrashSelectedIds = new Set();
let noteTrashBusyIds = new Set();
let noteTrashPreviewId = "";
let noteTrashEventsBound = false;
let noteTrashSuppressClick = false;
let noteTrashSuppressTimer = null;

function noteTrashPlainSummary(entry) {
  const plain = notePlainText(entry?.content || "", Boolean(entry?.data?.richText));
  const cleaned = plain
    .replace(/^[☐☑]\s*/gm, "")
    .replace(/^\s*(?:\d+[.、)）]|[-•·*])\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || String(entry?.title || "").trim() || "（无内容）";
}

function formatTrashDeletedTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "删除时间未知";
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - dayStart) / 86400000);
  const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (diffDays === 0) return `删除于 ${hhmm}`;
  if (diffDays === 1) return `删除于 昨天 ${hhmm}`;
  if (d.getFullYear() === now.getFullYear()) return `删除于 ${d.getMonth() + 1}月${d.getDate()}日`;
  return `删除于 ${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function noteTrashMetaLine(entry) {
  const tag = (entry?.tags || []).find((t) => String(t || "").trim()) || DEFAULT_NOTE_TAG;
  return `${tag} · ${formatTrashDeletedTime(entry?.data?.trashedAt)}`;
}

function syncNoteTrashChrome() {
  const sheet = document.querySelector("#note-trash-sheet");
  const list = trashedNotes();
  const validIds = new Set(list.map((e) => e.id));
  noteTrashSelectedIds = new Set([...noteTrashSelectedIds].filter((id) => validIds.has(id)));
  if (!list.length && noteTrashMultiSelect) noteTrashMultiSelect = false;

  const selectedCount = noteTrashSelectedIds.size;
  const allSelected = list.length > 0 && selectedCount === list.length;

  const countEl = document.querySelector("#note-trash-count");
  const selectedTitleEl = document.querySelector("#note-trash-selected-title");
  const multiBtn = document.querySelector("#note-trash-multiselect-btn");
  const selectAllBtn = document.querySelector("#note-trash-select-all-btn");
  const emptyBtn = document.querySelector("#note-trash-empty-btn");
  const batchDelBtn = document.querySelector("#note-trash-batch-delete-btn");
  const batchRestoreBtn = document.querySelector("#note-trash-batch-restore-btn");
  const titleNormal = document.querySelector(".note-trash-title-normal");
  const titleSelect = document.querySelector(".note-trash-title-select");
  const headNormal = document.querySelector(".note-trash-actions-normal");
  const headSelect = document.querySelector(".note-trash-actions-select");
  const footerSelect = document.querySelector(".note-trash-footer-select");

  if (countEl) countEl.textContent = String(list.length);
  if (selectedTitleEl) selectedTitleEl.textContent = `已选 ${selectedCount} 项`;
  if (multiBtn) {
    multiBtn.hidden = !list.length;
    multiBtn.disabled = !list.length;
  }
  if (selectAllBtn) selectAllBtn.textContent = allSelected ? "取消全选" : "全选";
  if (emptyBtn) emptyBtn.hidden = !list.length;
  if (batchDelBtn) {
    batchDelBtn.textContent = `彻底删除 (${selectedCount})`;
    batchDelBtn.disabled = selectedCount === 0;
  }
  if (batchRestoreBtn) {
    batchRestoreBtn.textContent = `恢复 (${selectedCount})`;
    batchRestoreBtn.disabled = selectedCount === 0;
  }

  if (sheet) {
    sheet.classList.toggle("is-multiselect", noteTrashMultiSelect);
  }
  if (titleNormal) titleNormal.setAttribute("aria-hidden", String(noteTrashMultiSelect));
  if (titleSelect) titleSelect.setAttribute("aria-hidden", String(!noteTrashMultiSelect));
  if (headNormal) headNormal.setAttribute("aria-hidden", String(noteTrashMultiSelect));
  if (headSelect) headSelect.setAttribute("aria-hidden", String(!noteTrashMultiSelect));
  if (footerSelect) footerSelect.setAttribute("aria-hidden", String(!noteTrashMultiSelect));

  document.querySelectorAll("#note-trash-list .note-trash-card").forEach((card) => {
    const id = card.dataset.trashId || "";
    const isSel = noteTrashMultiSelect && noteTrashSelectedIds.has(id);
    card.classList.toggle("is-selected", isSel);
    card.setAttribute("aria-selected", String(isSel));
  });
}

function setNoteTrashMultiSelect(active) {
  const list = trashedNotes();
  noteTrashMultiSelect = Boolean(active) && list.length > 0;
  if (!noteTrashMultiSelect) noteTrashSelectedIds.clear();
  syncNoteTrashChrome();
}

function toggleNoteTrashSelection(id) {
  if (!id) return;
  if (noteTrashSelectedIds.has(id)) noteTrashSelectedIds.delete(id);
  else noteTrashSelectedIds.add(id);
  syncNoteTrashChrome();
}

function openNoteTrashPreview(id) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes" && item.data?.trashedAt);
  if (!entry) return;
  noteTrashPreviewId = id;
  const metaEl = document.querySelector("#note-trash-preview-meta");
  const bodyEl = document.querySelector("#note-trash-preview-body");
  if (metaEl) metaEl.textContent = noteTrashMetaLine(entry);
  if (bodyEl) bodyEl.innerHTML = noteDisplayHtml(entry) || esc(entry.title || "（无内容）");
  const modal = document.getElementById("note-trash-preview-modal");
  if (!modal) return;
  OverlayStore.pushModal({
    id: "note-trash-preview-modal",
    type: "dialog",
    level: "L3",
    el: modal,
    backdrop: true,
    closeOnBackdrop: true,
    backdropClass: "is-sheet-backdrop",
    exitDurationMs: 200,
    backdropExitMs: 180
  });
}

function animateRemoveTrashCards(ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  if (!uniqueIds.length) return Promise.resolve();
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const wraps = uniqueIds
    .map((id) => document.querySelector(`#note-trash-list .note-trash-card-wrap[data-trash-wrap="${CSS.escape(id)}"]`))
    .filter(Boolean);
  if (!wraps.length || prefersReduced) return Promise.resolve();

  wraps.forEach((wrap) => {
    wrap.style.maxHeight = `${wrap.offsetHeight}px`;
    void wrap.offsetHeight;
    wrap.classList.add("is-removing");
    wrap.style.maxHeight = "0px";
  });
  return new Promise((resolve) => setTimeout(resolve, 250));
}

function renderNoteTrashList() {
  const list = trashedNotes();
  const container = document.querySelector("#note-trash-list");
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<div class="note-trash-empty">回收箱是空的<small>删除的小记会暂时保存在这里，30 天后自动清理</small></div>`;
    syncNoteTrashChrome();
    return;
  }
  const checkSvg = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>`;
  container.innerHTML = list.map((entry) => {
    const id = esc(entry.id);
    const summary = esc(noteTrashPlainSummary(entry));
    const meta = esc(noteTrashMetaLine(entry));
    const isSel = noteTrashMultiSelect && noteTrashSelectedIds.has(entry.id);
    return `<div class="note-trash-card-wrap" data-trash-wrap="${id}"><article class="note-trash-card${isSel ? " is-selected" : ""}" data-trash-id="${id}" tabindex="0" aria-selected="${isSel}"><span class="note-trash-check-slot" aria-hidden="true"><span class="note-trash-check">${checkSvg}</span></span><div class="note-trash-card-body"><p class="note-trash-card-text">${summary}</p><p class="note-trash-card-meta">${meta}</p></div><button type="button" class="note-trash-restore-btn" data-trash-restore="${id}">恢复</button></article></div>`;
  }).join("");

  container.querySelectorAll("[data-trash-restore]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (noteTrashMultiSelect) return;
      void restoreTrashedNotes([btn.dataset.trashRestore]);
    });
  });

  container.querySelectorAll(".note-trash-card").forEach((card) => {
    const id = card.dataset.trashId || "";
    let pressTimer = null;
    let startX = 0;
    let startY = 0;
    let moved = false;

    const clearPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    card.addEventListener("pointerdown", (event) => {
      if (noteTrashMultiSelect) return;
      if (event.target?.closest?.("[data-trash-restore]")) return;
      if (event.button && event.button !== 0) return;
      startX = event.clientX;
      startY = event.clientY;
      moved = false;
      clearPress();
      pressTimer = setTimeout(() => {
        pressTimer = null;
        if (moved) return;
        noteTrashSuppressClick = true;
        clearTimeout(noteTrashSuppressTimer);
        noteTrashSuppressTimer = setTimeout(() => { noteTrashSuppressClick = false; }, 450);
        noteTrashMultiSelect = true;
        noteTrashSelectedIds.add(id);
        try { navigator.vibrate?.(15); } catch {}
        syncNoteTrashChrome();
      }, 450);
    });
    card.addEventListener("pointermove", (event) => {
      if (!pressTimer) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
        moved = true;
        clearPress();
      }
    });
    card.addEventListener("pointerup", clearPress);
    card.addEventListener("pointercancel", clearPress);
    card.addEventListener("pointerleave", clearPress);
    card.addEventListener("contextmenu", (event) => {
      if (!noteTrashMultiSelect && window.matchMedia?.("(pointer: coarse)")?.matches) {
        event.preventDefault();
      }
    });

    card.addEventListener("click", (event) => {
      if (event.target?.closest?.("[data-trash-restore]")) return;
      if (noteTrashSuppressClick) {
        noteTrashSuppressClick = false;
        return;
      }
      if (noteTrashMultiSelect) {
        toggleNoteTrashSelection(id);
      } else {
        openNoteTrashPreview(id);
      }
    });
  });

  syncNoteTrashChrome();
}

function bindNoteTrashEvents() {
  if (noteTrashEventsBound) return;
  noteTrashEventsBound = true;

  document.querySelector("#note-trash-multiselect-btn")?.addEventListener("click", () => {
    setNoteTrashMultiSelect(true);
  });
  document.querySelector("#note-trash-done-btn")?.addEventListener("click", () => {
    setNoteTrashMultiSelect(false);
  });
  document.querySelector("#note-trash-select-all-btn")?.addEventListener("click", () => {
    const list = trashedNotes();
    const allSelected = list.length > 0 && noteTrashSelectedIds.size === list.length;
    noteTrashSelectedIds = allSelected ? new Set() : new Set(list.map((item) => item.id));
    syncNoteTrashChrome();
  });
  document.querySelector("#note-trash-batch-restore-btn")?.addEventListener("click", () => {
    const ids = [...noteTrashSelectedIds];
    if (!ids.length) return;
    void restoreTrashedNotes(ids, { exitMultiSelect: true });
  });
  document.querySelector("#note-trash-batch-delete-btn")?.addEventListener("click", async () => {
    const ids = [...noteTrashSelectedIds];
    if (!ids.length) return;
    const confirmed = await showConfirmDialog({
      title: `彻底删除 ${ids.length} 条小记`,
      desc: "删除后将无法恢复，确认继续吗？",
      confirmText: "彻底删除",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    await permanentlyDeleteTrashedNotes(ids, { exitMultiSelect: true });
  });
  document.querySelector("#note-trash-empty-btn")?.addEventListener("click", async () => {
    const list = trashedNotes();
    if (!list.length) return;
    const confirmed = await showConfirmDialog({
      title: "清空小记回收箱",
      desc: `将彻底删除回收箱中的 ${list.length} 条小记，无法恢复。`,
      confirmText: "清空回收箱",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    await permanentlyDeleteTrashedNotes(list.map((item) => item.id), { isEmptyAll: true, exitMultiSelect: true });
  });
  document.querySelector("#note-trash-preview-restore-btn")?.addEventListener("click", () => {
    const id = noteTrashPreviewId;
    if (!id) return;
    OverlayStore.popModal("note-trash-preview-modal", "restore");
    void restoreTrashedNotes([id]);
  });
  document.querySelector("#note-trash-preview-delete-btn")?.addEventListener("click", async () => {
    const id = noteTrashPreviewId;
    if (!id) return;
    const confirmed = await showConfirmDialog({
      title: "彻底删除这条小记",
      desc: "删除后将无法恢复，确认继续吗？",
      confirmText: "彻底删除",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    OverlayStore.popModal("note-trash-preview-modal", "delete");
    await permanentlyDeleteTrashedNotes([id]);
  });

  // Swipe-down-to-close on grab handle & non-button header area
  const sheet = document.querySelector("#note-trash-sheet");
  const handle = document.querySelector("#note-trash-handle");
  const header = document.querySelector("#note-trash-header");
  let dragStartY = 0;
  let dragStartTime = 0;
  let dragDeltaY = 0;
  let dragging = false;

  const startDrag = (event) => {
    if (!OverlayStore.hasModal("note-trash-modal")) return;
    if (event.target?.closest?.("button")) return;
    if (event.touches.length !== 1) return;
    dragging = true;
    dragStartY = event.touches[0].clientY;
    dragStartTime = performance.now();
    dragDeltaY = 0;
    sheet?.classList.add("is-dragging");
  };
  const moveDrag = (event) => {
    if (!dragging || event.touches.length !== 1) return;
    const rawDy = event.touches[0].clientY - dragStartY;
    dragDeltaY = Math.max(0, rawDy);
    if (dragDeltaY > 0 && event.cancelable) event.preventDefault();
    if (sheet) sheet.style.transform = `translate3d(0, ${dragDeltaY}px, 0)`;
  };
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const elapsed = Math.max(1, performance.now() - dragStartTime);
    const velocity = dragDeltaY / elapsed;
    const shouldClose = dragDeltaY > 84 || (velocity > 0.45 && dragDeltaY > 32);
    if (sheet) {
      sheet.classList.remove("is-dragging");
      sheet.style.transform = "";
    }
    if (shouldClose) {
      OverlayStore.popModal("note-trash-modal", "swipe");
    }
  };
  [handle, header].filter(Boolean).forEach((target) => {
    target.addEventListener("touchstart", startDrag, { passive: true });
    target.addEventListener("touchmove", moveDrag, { passive: false });
    target.addEventListener("touchend", endDrag, { passive: true });
    target.addEventListener("touchcancel", endDrag, { passive: true });
  });
}

function openNoteTrashModal() {
  bindNoteTrashEvents();
  noteTrashMultiSelect = false;
  noteTrashSelectedIds.clear();
  renderNoteTrashList();
  const modal = document.getElementById("note-trash-modal");
  if (!modal) return;
  document.body.classList.add("note-trash-sheet-open");
  OverlayStore.pushModal({
    id: "note-trash-modal",
    type: "sheet",
    level: "L3",
    el: modal,
    backdrop: true,
    closeOnBackdrop: true,
    backdropClass: "is-sheet-backdrop",
    exitDurationMs: 240,
    backdropExitMs: 200,
    onClose: () => {
      document.body.classList.remove("note-trash-sheet-open");
      noteTrashMultiSelect = false;
      noteTrashSelectedIds.clear();
    }
  });
}

async function restoreTrashedNotes(ids, { exitMultiSelect = false } = {}) {
  const targets = [...new Set(ids)].filter((id) => id && !noteTrashBusyIds.has(id));
  if (!targets.length) return;
  targets.forEach((id) => noteTrashBusyIds.add(id));
  try {
    await animateRemoveTrashCards(targets);
    const missingTags = new Set();
    const restored = [];
    for (const id of targets) {
      const entry = entries.find((item) => item.id === id && item.kind === "notes");
      if (!entry) continue;
      const nextData = { ...(entry.data || {}) };
      delete nextData.trashedAt;
      entry.data = nextData;
      entry.updatedAt = new Date().toISOString();
      (entry.tags || []).forEach((tag) => {
        if (tag && !noteTags.includes(tag)) missingTags.add(tag);
      });
      restored.push(entry);
    }
    if (missingTags.size) {
      noteTags = normalizeNoteTags([...noteTags, ...missingTags]);
      persistNoteTagsLocal();
      void saveNoteTagsRemote();
    }
    if (exitMultiSelect) {
      noteTrashMultiSelect = false;
      noteTrashSelectedIds.clear();
    } else {
      targets.forEach((id) => noteTrashSelectedIds.delete(id));
    }
    persistLocal();
    render();
    renderNoteTrashList();
    showToast(restored.length > 1 ? `已恢复 ${restored.length} 条到小记列表` : "已恢复到小记列表");
    if (cloud && session) {
      restored.forEach((entry) => {
        markPendingSync(entry.id);
        void saveRemote(entry).then((ok) => { if (ok) clearPendingSync(entry.id); });
      });
    }
  } finally {
    targets.forEach((id) => noteTrashBusyIds.delete(id));
  }
}

async function permanentlyDeleteTrashedNotes(ids, { isEmptyAll = false, exitMultiSelect = false } = {}) {
  const targets = [...new Set(ids)].filter((id) => id && !noteTrashBusyIds.has(id));
  if (!targets.length) return;
  targets.forEach((id) => noteTrashBusyIds.add(id));
  try {
    await animateRemoveTrashCards(targets);
    const deleteSet = new Set(targets);
    targets.forEach((id) => {
      clearPendingSync(id);
      noteTrashSelectedIds.delete(id);
    });
    entries = entries.filter((item) => !deleteSet.has(item.id));
    if (exitMultiSelect) {
      noteTrashMultiSelect = false;
      noteTrashSelectedIds.clear();
    }
    persistLocal();
    render();
    renderNoteTrashList();
    showToast(isEmptyAll ? "小记回收箱已清空" : "已彻底删除");
    for (const id of deleteSet) {
      await deleteRemote(id);
    }
  } finally {
    targets.forEach((id) => noteTrashBusyIds.delete(id));
  }
}
async function flushActiveModalNoteEdits(id) {
  if (document.getElementById("entry-modal").hidden || !activeModalNoteState || activeModalNoteState.id !== id) return;
  const modalEditor = document.querySelector("#modal-note-content");
  const cleanHtml = sanitizeNoteHtml(modalEditor?.innerHTML || "");
  const tags = selectedNoteTags("note-tag-picker");
  const changed = cleanHtml !== activeModalNoteState.originalHtml || JSON.stringify(tags) !== JSON.stringify(activeModalNoteState.originalTags);
  if (changed && hasNoteContent(cleanHtml)) {
    await saveNoteRecord(cleanHtml, tags, id, { isDraft: false, silent: true, skipDomUpdate: true, immediatePersist: true });
  }
}
/**
 * 判断小记是否仅由单一类型的列表（纯有序列表 <ol> 或纯无序列表 <ul>）构成。
 * - 若只存在一种列表且列表外无非空文本，则将每一行 <li> 拆分为一条子任务；
 * - 若为纯文本、文本与列表混排、或序号列表与圆点列表混排，则返回 null，按单条待办处理。
 */
function parseNoteListForTodo(entry) {
  const html = noteDisplayHtml(entry);
  if (!html) return null;
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return null;

  const olCount = root.querySelectorAll("ol").length;
  const ulCount = root.querySelectorAll("ul").length;
  // 必须严格只有一种列表类型（不能同时出现 ol 和 ul，也不能都没有）
  if ((olCount > 0 && ulCount > 0) || (olCount === 0 && ulCount === 0)) return null;

  // 检查列表之外是否存在非空文本（忽略纯空白和换行标签），防止“文本+列表混排”被误拆
  const clone = root.cloneNode(true);
  clone.querySelectorAll("ol, ul").forEach((listEl) => listEl.remove());
  const outsideText = (clone.textContent || "").replace(/\u200B/g, "").trim();
  if (outsideText) return null;

  const items = [...root.querySelectorAll("li")]
    .map((li) => (li.textContent || "").replace(/\u200B/g, "").trim())
    .filter(Boolean);
  return items.length ? items : null;
}

let pendingNoteAction = null;

function syncNoteActionDefaultButton() {
  const isDefaultOn = localStorage.getItem(NOTE_DELETE_AFTER_CONVERT_KEY) === "true";
  const btn = document.querySelector("#note-action-default-toggle");
  if (!btn) return;
  btn.textContent = isDefaultOn ? "默认：删除" : "默认：不删除";
  btn.classList.toggle("is-on", isDefaultOn);
}

async function openNoteActionModal(action, id) {
  await flushActiveModalNoteEdits(id);
  const entry = entries.find((item) => item.id === id);
  if (!entry) return;
  if (!document.getElementById("entry-modal").hidden) {
    activeModalNoteState = null;
    dismissEntryModal("action");
  }
  pendingNoteAction = { action, id };
  const eyebrowEl = document.querySelector("#note-action-eyebrow");
  const titleEl = document.querySelector("#note-action-title");
  const descEl = document.querySelector("#note-action-desc");
  const deleteWrap = document.querySelector("#note-action-delete-wrap");
  const deleteCheckbox = document.querySelector("#note-action-delete-original");
  const confirmBtn = document.querySelector("#note-action-confirm");

  deleteCheckbox.checked = localStorage.getItem(NOTE_DELETE_AFTER_CONVERT_KEY) === "true";
  syncNoteActionDefaultButton();

  const actionModal = document.querySelector("#note-action-modal");
  const isNoteDeleteCard = action !== "to-todo" && action !== "to-knowledge" && entry.kind === "notes";
  actionModal?.classList.toggle("is-note-delete-card", isNoteDeleteCard);

  if (action === "to-todo") {
    const listItems = parseNoteListForTodo(entry);
    eyebrowEl.textContent = "小记转化";
    titleEl.textContent = "转为待办";
    descEl.textContent = listItems
      ? `检测到纯列表格式，将新建总待办「小记转化（${listItems.length}项）」并拆分为 ${listItems.length} 条分待办，放入收集箱。`
      : "将把这条小记转为收集箱中的 1 条待办。";
    deleteWrap.hidden = false;
    confirmBtn.textContent = "确认转为待办";
    confirmBtn.className = "button primary";
  } else if (action === "to-knowledge") {
    eyebrowEl.textContent = "小记转化";
    titleEl.textContent = "转为知识库";
    descEl.textContent = "将把这条小记的正文与标签保存到知识库。";
    deleteWrap.hidden = false;
    confirmBtn.textContent = "确认转为知识库";
    confirmBtn.className = "button primary";
  } else {
    eyebrowEl.textContent = entry.kind === "notes" ? "移入回收箱" : "删除确认";
    titleEl.textContent = entry.kind === "notes" ? "删除这条小记" : `删除「${entry.title || "这条记录"}」`;
    descEl.textContent = entry.kind === "notes"
      ? "删除后将移入回收箱，\n随时可恢复或彻底删除。"
      : "删除后将从本机与云端移除，此操作无法撤销。";
    deleteWrap.hidden = true;
    confirmBtn.textContent = entry.kind === "notes" ? "移入回收箱" : "确认删除";
    confirmBtn.className = "button danger";
  }
  showModal("note-action-modal");
}

document.querySelector("#note-action-default-toggle").addEventListener("click", () => {
  const nextDefault = localStorage.getItem(NOTE_DELETE_AFTER_CONVERT_KEY) !== "true";
  localStorage.setItem(NOTE_DELETE_AFTER_CONVERT_KEY, String(nextDefault));
  document.querySelector("#note-action-delete-original").checked = nextDefault;
  syncNoteActionDefaultButton();
  showToast(nextDefault ? "已设为默认删除原小记" : "已设为默认不删除原小记");
});

document.querySelector("#note-action-confirm").addEventListener("click", async () => {
  const current = pendingNoteAction;
  if (!current) return;
  const deleteOriginal = Boolean(document.querySelector("#note-action-delete-original").checked);
  pendingNoteAction = null;
  closeModal("note-action-modal");
  if (current.action === "delete") {
    await deleteEntryById(current.id, { skipConfirm: true });
  } else if (current.action === "to-todo") {
    await convertNoteToTodo(current.id, { deleteOriginal });
  } else if (current.action === "to-knowledge") {
    await convertNoteToKnowledge(current.id, { deleteOriginal });
  }
});

/**
 * 将小记转为待办（放入收集箱）：
 * - 单一类型列表：生成一个总待办「小记转化（N项）」，每行列表项作为分待办（subtasks）
 * - 纯文本或混合格式：生成一条普通待办（首行为标题，其余为备注）
 */
async function convertNoteToTodo(id, { deleteOriginal = false } = {}) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return;
  const plain = notePlainText(entry.content, entry.data?.richText).trim();
  if (!plain) { showToast("小记内容为空，无法转换"); return; }

  const listItems = parseNoteListForTodo(entry);
  const now = new Date().toISOString();
  let title = "";
  let contentText = "";
  let subtasks = [];

  if (listItems) {
    title = `小记转化（${listItems.length}项）`;
    subtasks = listItems.map((text) => ({ id: crypto.randomUUID(), title: text.slice(0, 160), completed: false }));
  } else {
    const lines = plain.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    title = (lines[0] || plain).slice(0, 120);
    contentText = lines.length > 1 ? lines.slice(1).join("\n") : "";
  }

  const todoEntry = {
    id: crypto.randomUUID(),
    kind: "todos",
    title,
    content: contentText,
    tags: [],
    data: { entityType: "task", status: "pending", listId: TODO_INBOX_ID, tagId: "", dueStart: "", dueEnd: "", remindAt: "", subtasks, fromNoteId: entry.id },
    createdAt: now,
    updatedAt: now
  };
  recordEntryMutation(todoEntry.id);
  if (cloud && session) markPendingSync(todoEntry.id);
  entries.unshift(todoEntry);
  persistLocal();
  render();
  if (cloud && session) await saveRemote(todoEntry);
  const convertedLabel = listItems ? `已转为待办（含 ${listItems.length} 条分待办）` : "已转为待办（收集箱）";
  if (deleteOriginal) {
    await deleteEntryById(entry.id, { skipConfirm: true });
  }
  showToast(convertedLabel);
}
async function convertNoteToKnowledge(id, { deleteOriginal = false } = {}) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return;
  const plain = notePlainText(entry.content, entry.data?.richText).trim();
  if (!plain) { showToast("小记内容为空，无法转换"); return; }
  const now = new Date().toISOString();
  const isRich = Boolean(entry.data?.richText || NOTE_RICH_TAG_PATTERN.test(entry.content || ""));
  const blocks = isRich
    ? htmlToKnowledgeBlocks(noteDisplayHtml(entry))
    : plain.split(/\n+/).filter(Boolean).map((line) => ({
        id: crypto.randomUUID(),
        type: "paragraph",
        html: esc(line),
        text: line,
        indent: 0
      }));
  const knowledgeEntry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title: makeNoteTitle(entry.content, entry.createdAt || now),
    content: blocksToPlainText(blocks),
    tags: [...(entry.tags || [])],
    data: { entityType: "doc", fromNoteId: entry.id, parentId: "", sortOrder: 0, emoji: "📝", font: "sans", deletedAt: null, deleteType: null, blocks },
    createdAt: now,
    updatedAt: now
  };
  entries.unshift(knowledgeEntry);
  persistLocal();
  render();
  if (cloud && session) await saveRemote(knowledgeEntry);
  if (deleteOriginal) {
    await deleteEntryById(entry.id, { skipConfirm: true });
  }
  showToast("已转为知识库条目");
}
function openNoteHistory(id) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return;
  const history = noteHistorySnapshots(entry);
  const actionLabels = { create: "首次建立", draft: "首次草稿", edit: "修改后", restore: "恢复版本" };
  document.querySelector("#note-history-subtitle").textContent = `共 ${history.length} 个版本`;
  document.querySelector("#note-history-title").textContent = "小记历史版本";
  const list = document.querySelector("#note-history-list");
  list.innerHTML = [...history].map((item, idx) => ({ item, idx })).reverse().map(({ item, idx }) => {
    const isLatest = idx === history.length - 1;
    const label = idx === 0 ? "首次建立" : (actionLabels[item.action] || "修改后");
    const bodyHtml = sanitizeNoteHtml(item.content || "") || esc(notePlainText(item.content || "", true));
    const tagsHtml = (item.tags || []).map((tag) => `<i class="tag">${esc(tag)}</i>`).join("");
    return `<article class="note-history-item"><div class="note-history-head"><span class="note-history-badge">第 ${idx + 1} 版 · ${label}${isLatest ? "（当前）" : ""}<small>${formatFullDate(item.savedAt)}</small></span>${isLatest ? "" : `<button type="button" class="note-history-restore" data-restore-note="${esc(entry.id)}" data-restore-index="${idx}">恢复此版本</button>`}</div><div class="note-history-body note-card-body">${bodyHtml}</div>${tagsHtml ? `<div class="note-history-tags">${tagsHtml}</div>` : ""}</article>`;
  }).join("");
  list.querySelectorAll("[data-restore-note]").forEach((button) => {
    button.addEventListener("click", async () => {
      const noteId = button.dataset.restoreNote;
      const versionIndex = Number(button.dataset.restoreIndex);
      await restoreNoteVersion(noteId, versionIndex);
    });
  });
  showModal("note-history-modal");
}
async function restoreNoteVersion(noteId, versionIndex) {
  const entry = entries.find((item) => item.id === noteId && item.kind === "notes");
  if (!entry) return;
  const history = noteHistorySnapshots(entry);
  const target = history[versionIndex];
  if (!target) return;
  await saveNoteRecord(target.content || "", target.tags || [], entry.id, { isDraft: false, silent: true, immediatePersist: true, historyAction: "restore" });
  closeModal("note-history-modal");
  showToast(`已恢复到第 ${versionIndex + 1} 版`);
}
document.querySelector("#delete-entry").addEventListener("click", (event) => {
  void openNoteActionModal("delete", event.currentTarget.dataset.entryId);
});
document.querySelector("#note-history-button").addEventListener("click", async (event) => {
  const id = event.currentTarget.dataset.entryId;
  await flushActiveModalNoteEdits(id);
  activeModalNoteState = null;
  dismissEntryModal("history");
  openNoteHistory(id);
});
document.querySelector("#note-to-todo-button").addEventListener("click", (event) => {
  void openNoteActionModal("to-todo", event.currentTarget.dataset.entryId);
});
document.querySelector("#note-to-knowledge-button").addEventListener("click", (event) => {
  void openNoteActionModal("to-knowledge", event.currentTarget.dataset.entryId);
});
document.querySelector("#mobile-note-add").addEventListener("click", () => {
  if (currentView === "todos") openTodoDialog("task");
  else if (currentView === "novels") void handleNovelAction("new-book");
  else if (currentView === "knowledge") { if (getActiveKbId()) void createKnowledgePage(); else openCreateKnowledgeBaseModal(); }
  else if (["skills", "assets"].includes(currentView)) openEntry(null, currentView);
  else openEntry(null, "notes");
});
document.querySelector("#tag-create-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.tag;
  const tag = input.value.trim();
  if (!tag) return;
  if (noteTags.some((item) => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) { showToast("这个标签已经存在"); return; }
  noteTags = [...noteTags, tag];
  await saveNoteTagsRemote();
  input.value = "";
  renderTagManager();
  refreshAllNoteTagPickers();
  render();
  showToast("标签已添加");
});
form.elements.progress.addEventListener("input", () => { document.querySelector("#progress-value").textContent = `${form.elements.progress.value}%`; });

let suppressNextNavClick = false;
let mobileNavConfig = readMobileNavConfig();

function getCustomBindableViews() {
  const coreSet = new Set(MOBILE_BOTTOM_NAV_DEFAULT_ORDER.filter((id) => id !== "custom"));
  return WORKSPACE_BINDABLE_VIEWS.filter((view) => !coreSet.has(view));
}

function normalizeMobileNavConfig(raw) {
  const validSlots = MOBILE_BOTTOM_NAV_DEFAULT_ORDER;
  const movableSlots = validSlots.filter((id) => id !== "notes");
  const bindableViews = getCustomBindableViews();
  const rawOrder = Array.isArray(raw?.order) ? raw.order : [];
  const seen = new Set();
  const movables = [];
  rawOrder.forEach((id) => {
    if (movableSlots.includes(id) && !seen.has(id)) {
      seen.add(id);
      movables.push(id);
    }
  });
  movableSlots.forEach((id) => {
    if (!seen.has(id)) movables.push(id);
  });
  // Always pin 小记 ("notes") strictly at the middle (index 2, 3rd slot)
  const order = [movables[0], movables[1], "notes", movables[2], movables[3]];
  const customTarget = bindableViews.includes(raw?.customTarget) ? raw.customTarget : "";
  const showNotePlus = raw?.showNotePlus !== false;
  return { order, customTarget, showNotePlus };
}

function readMobileNavConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(MOBILE_BOTTOM_NAV_KEY) || "{}");
    return normalizeMobileNavConfig(parsed);
  } catch {
    return normalizeMobileNavConfig({});
  }
}

function persistMobileNavConfig() {
  try { localStorage.setItem(MOBILE_BOTTOM_NAV_KEY, JSON.stringify(mobileNavConfig)); } catch {}
}

const MOBILE_NAV_GRIP_SVG = `<svg viewBox="0 0 12 20" width="12" height="18" fill="currentColor" aria-hidden="true"><circle cx="3.2" cy="4.2" r="1.45"/><circle cx="8.8" cy="4.2" r="1.45"/><circle cx="3.2" cy="10" r="1.45"/><circle cx="8.8" cy="10" r="1.45"/><circle cx="3.2" cy="15.8" r="1.45"/><circle cx="8.8" cy="15.8" r="1.45"/></svg>`;
const MOBILE_NAV_LOCK_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7.2" width="9" height="6.3" rx="1.6"/><path d="M5.5 7.2V5.3a2.5 2.5 0 0 1 5 0v1.9"/></svg>`;
const MOBILE_NAV_CHECK_SVG = `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.6 3.6 7.4-7.8"/></svg>`;
const MOBILE_NAV_BAN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M6.2 6.2 17.8 17.8"/></svg>`;

const MOBILE_NAV_SVG_ICONS = {
  daily: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/></svg>`,
  todos: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4.2"/><path d="m8.5 12.2 2.4 2.4 4.8-5.1"/></svg>`,
  notes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  knowledge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A2 2 0 0 1 4 3.5h5.5A2.5 2.5 0 0 1 12 6v14a2 2 0 0 0-2-2H4a2 2 0 0 1-2-2Z"/><path d="M22 5.5A2 2 0 0 0 20 3.5h-5.5A2.5 2.5 0 0 0 12 6v14a2 2 0 0 1 2-2h6a2 2 0 0 0 2-2Z"/></svg>`,
  novels: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/><path d="M4.5 9.5 9.5 4.5M4.5 15 15 4.5M8.5 19.5l11-11M14 19.5l5.5-5.5"/></svg>`,
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5"/></svg>`,
  skills: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="5.4" y="5.4" width="13.2" height="13.2" rx="1.8" transform="rotate(45 12 12)"/><rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1" transform="rotate(45 12 12)"/></svg>`,
  assets: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="4.2"/></svg>`,
  custom: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="M16.75 13.75v6M13.75 16.75h6"/></svg>`
};

function getMobileNavSlotMeta(slotId, { forSettingsRow = false } = {}) {
  if (slotId === "daily") return { id: "daily", label: "日常", fullLabel: "日常", icon: MOBILE_NAV_SVG_ICONS.daily, view: "daily" };
  if (slotId === "todos") return { id: "todos", label: "待办", fullLabel: "待办", icon: MOBILE_NAV_SVG_ICONS.todos, view: "todos" };
  if (slotId === "notes") return { id: "notes", label: "小记", fullLabel: "小记", icon: MOBILE_NAV_SVG_ICONS.notes, view: "notes" };
  if (slotId === "knowledge") return { id: "knowledge", label: "知识库", fullLabel: "知识库", icon: MOBILE_NAV_SVG_ICONS.knowledge, view: "knowledge" };
  if (forSettingsRow) {
    return {
      id: "custom",
      label: "自定义组件",
      fullLabel: "自定义组件",
      icon: MOBILE_NAV_SVG_ICONS.custom,
      view: mobileNavConfig.customTarget || "",
      isCustom: true,
      isUnbound: !mobileNavConfig.customTarget
    };
  }
  if (mobileNavConfig.customTarget) {
    const target = mobileNavConfig.customTarget;
    return {
      id: "custom",
      label: names[target] || "自定义",
      fullLabel: `自定义 · ${names[target] || target}`,
      icon: MOBILE_NAV_SVG_ICONS[target] || MOBILE_NAV_SVG_ICONS.custom,
      view: target,
      isCustom: true
    };
  }
  return { id: "custom", label: "自定义", fullLabel: "自定义组件（未绑定）", icon: MOBILE_NAV_SVG_ICONS.custom, view: "", isCustom: true, isUnbound: true };
}

function setMobileCustomTarget(targetView, { silent = false } = {}) {
  const bindableViews = getCustomBindableViews();
  const next = bindableViews.includes(targetView) ? targetView : "";
  mobileNavConfig.customTarget = next;
  persistMobileNavConfig();
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
  if (!silent) {
    showToast(next ? `已绑定「${names[next]}」到底部栏` : "已取消自定义组件绑定");
  }
}

function openMobileBottomNavSettingsPanel() {
  const sidebar = document.querySelector("#sidebar");
  if (sidebar && !OverlayStore.hasModal("mobile-sidebar")) {
    openMobileSidebar();
  }
  window.setTimeout(() => {
    openCustomSlotSheet();
  }, 160);
}

function updateMobileBottomNavActive() {
  const nav = document.querySelector("#mobile-bottom-nav");
  if (!nav) return;
  const fixedMatch = [...nav.querySelectorAll(".mobile-bottom-nav-item[data-bnav-view]")]
    .find((btn) => btn.dataset.bnavSlot !== "custom" && btn.dataset.bnavView === currentView);
  nav.querySelectorAll(".mobile-bottom-nav-item").forEach((btn) => {
    const isMatch = fixedMatch
      ? btn === fixedMatch
      : Boolean(btn.dataset.bnavView && btn.dataset.bnavView === currentView);
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-current", isMatch ? "page" : "false");
  });
}

function renderMobileBottomNav() {
  const nav = document.querySelector("#mobile-bottom-nav");
  if (!nav) return;
  document.body.classList.toggle("mobile-note-plus-on", Boolean(mobileNavConfig.showNotePlus));
  nav.innerHTML = mobileNavConfig.order.map((slotId) => {
    const meta = getMobileNavSlotMeta(slotId);
    const hasNotePlus = slotId === "notes" && mobileNavConfig.showNotePlus;
    return `<div class="mobile-bottom-nav-slot${hasNotePlus ? " has-note-plus" : ""}" data-bnav-slot-wrap="${slotId}">
      ${hasNotePlus ? `<button type="button" class="mobile-bottom-nav-plus" data-bnav-note-add="1" aria-label="新建小记">＋</button>` : ""}
      <button type="button" class="mobile-bottom-nav-item${meta.isUnbound ? " is-unbound" : ""}" data-bnav-slot="${slotId}" data-bnav-view="${esc(meta.view)}" aria-label="${esc(meta.fullLabel)}">
        <span class="mobile-bottom-nav-icon" aria-hidden="true">${meta.icon}</span>
        <span class="mobile-bottom-nav-label">${esc(meta.label)}</span>
      </button>
    </div>`;
  }).join("");
  nav.querySelectorAll("[data-bnav-note-add]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (currentView !== "notes") setView("notes");
      openEntry(null, "notes");
    });
  });
  nav.querySelectorAll(".mobile-bottom-nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slotId = btn.dataset.bnavSlot;
      const view = btn.dataset.bnavView;
      if (slotId === "custom" && !view) {
        showToast("请在左侧目录设置自定义组件");
        openMobileBottomNavSettingsPanel();
        return;
      }
      if (view) setView(view);
    });
  });
  updateMobileBottomNavActive();
}

function moveMobileNavSlot(slotId, delta) {
  if (slotId === "notes") return;
  const movables = mobileNavConfig.order.filter((id) => id !== "notes");
  const idx = movables.indexOf(slotId);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= movables.length) return;
  const [moved] = movables.splice(idx, 1);
  movables.splice(nextIdx, 0, moved);
  mobileNavConfig = normalizeMobileNavConfig({ ...mobileNavConfig, order: movables });
  persistMobileNavConfig();
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
}

let customSlotSheetEventsBound = false;
let customSlotSelectTimer = 0;
let suppressCustomRowClick = false;

function pulseCustomSlotPill() {
  const pill = document.querySelector("#mobile-bnav-custom-pill");
  if (!pill) return;
  pill.classList.remove("is-updated");
  void pill.offsetWidth;
  pill.classList.add("is-updated");
  window.setTimeout(() => {
    pill.classList.remove("is-updated");
  }, 650);
}

function renderCustomSlotSheet() {
  const optionsEl = document.getElementById("custom-slot-sheet-options");
  const unbindEl = document.getElementById("custom-slot-sheet-unbind");
  const currentTarget = mobileNavConfig.customTarget || "";
  const bindableViews = getCustomBindableViews();

  if (optionsEl) {
    optionsEl.innerHTML = bindableViews.map((view) => {
      const selected = currentTarget === view;
      return `<button type="button" class="custom-slot-option${selected ? " is-selected" : ""}" role="radio" aria-checked="${selected ? "true" : "false"}" data-custom-sheet-value="${esc(view)}">
        <span class="custom-slot-option-left">
          <span class="custom-slot-option-icon" aria-hidden="true">${MOBILE_NAV_SVG_ICONS[view] || MOBILE_NAV_SVG_ICONS.custom}</span>
          <span class="custom-slot-option-label">${esc(names[view] || view)}</span>
        </span>
        <span class="custom-slot-option-check" aria-hidden="true">${selected ? MOBILE_NAV_CHECK_SVG : ""}</span>
      </button>`;
    }).join("");
  }

  if (unbindEl) {
    const isUnbound = !currentTarget;
    unbindEl.innerHTML = `<button type="button" class="custom-slot-option is-unbind${isUnbound ? " is-selected" : ""}" role="radio" aria-checked="${isUnbound ? "true" : "false"}" data-custom-sheet-value="">
      <span class="custom-slot-option-left">
        <span class="custom-slot-option-icon" aria-hidden="true">${MOBILE_NAV_BAN_SVG}</span>
        <span class="custom-slot-option-label">暂不绑定</span>
      </span>
      <span class="custom-slot-option-hint">${isUnbound ? MOBILE_NAV_CHECK_SVG : "不在底部栏显示"}</span>
    </button>`;
  }
}

function applyCustomSlotSelection(nextValue) {
  window.clearTimeout(customSlotSelectTimer);
  const previous = mobileNavConfig.customTarget || "";
  const bindableViews = getCustomBindableViews();
  const resolved = bindableViews.includes(nextValue) ? nextValue : "";
  mobileNavConfig.customTarget = resolved;
  persistMobileNavConfig();
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
  renderCustomSlotSheet();

  customSlotSelectTimer = window.setTimeout(() => {
    OverlayStore.popModal("custom-slot-sheet-modal", "select");
    if (previous !== resolved) {
      window.setTimeout(pulseCustomSlotPill, 180);
    }
  }, 120);
}

function bindCustomSlotSheetEvents() {
  if (customSlotSheetEventsBound) return;
  customSlotSheetEventsBound = true;
  const modal = document.getElementById("custom-slot-sheet-modal");
  if (!modal) return;
  const sheet = modal.querySelector(".custom-slot-sheet");
  const handle = modal.querySelector("#custom-slot-sheet-handle");
  const head = modal.querySelector("#custom-slot-sheet-head");
  const dragTargets = [handle, head].filter(Boolean);

  modal.addEventListener("click", (event) => {
    const option = event.target.closest("[data-custom-sheet-value]");
    if (!option) return;
    applyCustomSlotSelection(option.dataset.customSheetValue || "");
  });

  let dragging = false;
  let pointerId = null;
  let startY = 0;
  let startTime = 0;
  let deltaY = 0;

  const startDrag = (clientY, pId = null) => {
    if (!OverlayStore.hasModal("custom-slot-sheet-modal")) return;
    dragging = true;
    pointerId = pId;
    startY = clientY;
    startTime = performance.now();
    deltaY = 0;
    if (sheet) sheet.classList.add("is-dragging");
  };

  const moveDrag = (clientY, event) => {
    if (!dragging) return;
    const rawDy = clientY - startY;
    if (rawDy < 0) {
      // Rubber-band damping when pulling upward
      deltaY = -Math.sqrt(Math.abs(rawDy)) * 2.2;
    } else {
      deltaY = rawDy;
    }
    if (event?.cancelable) event.preventDefault();
    if (sheet) {
      sheet.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
    }
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    pointerId = null;
    const elapsed = Math.max(1, performance.now() - startTime);
    const velocity = Math.max(0, deltaY) / elapsed;
    const shouldClose = deltaY > 80 || (velocity > 0.45 && deltaY > 28);
    if (sheet) {
      sheet.classList.remove("is-dragging");
      sheet.style.transform = "";
    }
    if (shouldClose) {
      OverlayStore.popModal("custom-slot-sheet-modal", "swipe");
    }
  };

  dragTargets.forEach((target) => {
    target.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target?.closest?.("button")) return;
      startDrag(event.clientY, event.pointerId);
      try { target.setPointerCapture(event.pointerId); } catch {}
    });
    target.addEventListener("pointermove", (event) => {
      if (!dragging || (pointerId !== null && event.pointerId !== pointerId)) return;
      moveDrag(event.clientY, event);
    });
    target.addEventListener("pointerup", () => endDrag());
    target.addEventListener("pointercancel", () => endDrag());
  });
}

function openCustomSlotSheet() {
  const modal = document.getElementById("custom-slot-sheet-modal");
  if (!modal) return;
  bindCustomSlotSheetEvents();
  renderCustomSlotSheet();
  const sheet = modal.querySelector(".custom-slot-sheet");
  if (sheet) {
    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";
  }
  OverlayStore.pushModal({
    id: "custom-slot-sheet-modal",
    type: "sheet",
    level: "L3",
    el: modal,
    backdrop: false,
    closeOnBackdrop: true,
    exitDurationMs: 220,
    onClose: () => {
      window.clearTimeout(customSlotSelectTimer);
      if (sheet) {
        sheet.classList.remove("is-dragging");
        sheet.style.transform = "";
      }
    }
  });
}

function renderMobileBottomNavSettings() {
  const listEl = document.querySelector("#mobile-bnav-order-list");
  const notePlusToggle = document.querySelector("#mobile-bnav-note-plus-toggle");
  if (notePlusToggle) notePlusToggle.checked = Boolean(mobileNavConfig.showNotePlus);
  if (listEl) {
    const customLabel = mobileNavConfig.customTarget ? (names[mobileNavConfig.customTarget] || "已绑定") : "未绑定";
    listEl.innerHTML = mobileNavConfig.order.map((slotId) => {
      const meta = getMobileNavSlotMeta(slotId, { forSettingsRow: true });
      const isCustom = slotId === "custom";
      const isPinned = slotId === "notes";
      const displayLabel = isCustom ? "自定义" : meta.label;
      const handleHtml = isPinned
        ? `<span class="mobile-bnav-pin-badge" title="固定在中间位置" aria-label="固定在中间位置">${MOBILE_NAV_LOCK_SVG}</span>`
        : `<button type="button" class="mobile-bnav-drag-handle" data-bnav-drag-handle="${slotId}" aria-label="按住拖拽调整${esc(meta.label)}顺序">${MOBILE_NAV_GRIP_SVG}</button>`;
      return `<li class="mobile-bnav-order-item${isCustom ? " is-custom-row" : ""}${isPinned ? " is-pinned" : ""}" data-bnav-order-id="${slotId}">
        ${handleHtml}
        <span class="mobile-bnav-order-icon" aria-hidden="true">${meta.icon}</span>
        <span class="mobile-bnav-order-name">${esc(displayLabel)}</span>
        ${isCustom ? `<button type="button" class="mobile-bnav-custom-pill${mobileNavConfig.customTarget ? " is-bound" : ""}" id="mobile-bnav-custom-pill" data-open-custom-sheet="1" aria-label="选择自定义组件，当前${esc(customLabel)}"><span>${esc(customLabel)}</span><svg class="mobile-bnav-pill-caret" viewBox="0 0 12 12" width="9" height="9" fill="currentColor" aria-hidden="true"><path d="M2.6 4.2 6 7.9l3.4-3.7Z"/></svg></button>` : ""}
      </li>`;
    }).join("");

    const customRow = listEl.querySelector(".mobile-bnav-order-item.is-custom-row");
    customRow?.addEventListener("click", (event) => {
      if (suppressCustomRowClick) return;
      if (event.target?.closest?.("[data-bnav-drag-handle]")) return;
      openCustomSlotSheet();
    });
    bindMobileBottomNavOrderDrag(listEl);
  }
}

function bindMobileBottomNavOrderDrag(listEl) {
  const MOVABLE_VISUAL_POSITIONS = [0, 1, 3, 4];
  let draggingRow = null;
  let allRows = [];
  let movableRows = [];
  let rowHeight = 0;
  let startVisualIndex = -1;
  let startMovableIndex = -1;
  let currentMovableIndex = -1;
  let startY = 0;

  const updateTransforms = (dragDy) => {
    // Keep pinned middle row (notes at index 2) anchored at 0px
    allRows.forEach((row) => {
      if (row.dataset.bnavOrderId === "notes") {
        row.style.transform = "";
      }
    });
    movableRows.forEach((row, mIdx) => {
      if (mIdx === startMovableIndex) {
        row.style.transform = `translate3d(0, ${dragDy}px, 0) scale(1.02)`;
        return;
      }
      // Where does mIdx land after removing startMovableIndex and inserting at currentMovableIndex?
      let targetMIdx = mIdx;
      if (startMovableIndex < currentMovableIndex && mIdx > startMovableIndex && mIdx <= currentMovableIndex) {
        targetMIdx = mIdx - 1;
      } else if (startMovableIndex > currentMovableIndex && mIdx >= currentMovableIndex && mIdx < startMovableIndex) {
        targetMIdx = mIdx + 1;
      }
      const shift = (MOVABLE_VISUAL_POSITIONS[targetMIdx] - MOVABLE_VISUAL_POSITIONS[mIdx]) * rowHeight;
      row.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
    });
  };

  const finish = (committed) => {
    if (!draggingRow) return;
    const movedRow = draggingRow;
    const finalMIdx = currentMovableIndex;
    const initialMIdx = startMovableIndex;
    draggingRow = null;

    allRows.forEach((row) => {
      row.style.transform = "";
      row.classList.remove("is-dragging", "is-displaced");
    });
    listEl.classList.remove("is-reordering");

    if (committed && finalMIdx !== initialMIdx && finalMIdx >= 0) {
      const movableIds = movableRows.map((el) => el.dataset.bnavOrderId);
      const [movedId] = movableIds.splice(initialMIdx, 1);
      movableIds.splice(finalMIdx, 0, movedId);
      mobileNavConfig = normalizeMobileNavConfig({ ...mobileNavConfig, order: movableIds });
      persistMobileNavConfig();
      renderMobileBottomNav();
      renderMobileBottomNavSettings();
    }
    movedRow.blur?.();
    allRows = [];
    movableRows = [];
    window.setTimeout(() => { suppressCustomRowClick = false; }, 60);
  };

  listEl.querySelectorAll("[data-bnav-drag-handle]").forEach((handle) => {
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      const row = handle.closest("[data-bnav-order-id]");
      if (!row || row.dataset.bnavOrderId === "notes") return;
      event.preventDefault();
      event.stopPropagation();

      allRows = [...listEl.querySelectorAll("[data-bnav-order-id]")];
      movableRows = allRows.filter((el) => el.dataset.bnavOrderId !== "notes");
      startVisualIndex = allRows.indexOf(row);
      startMovableIndex = movableRows.indexOf(row);
      if (startVisualIndex < 0 || startMovableIndex < 0) return;
      currentMovableIndex = startMovableIndex;
      rowHeight = row.getBoundingClientRect().height || 52;
      startY = event.clientY;
      draggingRow = row;
      suppressCustomRowClick = true;

      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try { navigator.vibrate(10); } catch {}
      }

      row.classList.add("is-dragging");
      listEl.classList.add("is-reordering");
      try { handle.setPointerCapture(event.pointerId); } catch {}

      const onMove = (moveEvent) => {
        if (!draggingRow) return;
        moveEvent.preventDefault();
        const rawDy = moveEvent.clientY - startY;
        const minDy = -startVisualIndex * rowHeight;
        const maxDy = (allRows.length - 1 - startVisualIndex) * rowHeight;
        const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));
        const targetCenterY = startVisualIndex * rowHeight + clampedDy;
        // Snap target to the nearest movable slot [0, 1, 3, 4]
        let nearestMIdx = 0;
        let nearestDist = Infinity;
        MOVABLE_VISUAL_POSITIONS.forEach((vPos, mIdx) => {
          const dist = Math.abs(targetCenterY - vPos * rowHeight);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestMIdx = mIdx;
          }
        });
        currentMovableIndex = nearestMIdx;
        updateTransforms(clampedDy);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        finish(true);
      };
      const onCancel = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        finish(false);
      };

      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    });
  });
}

function initMobileBottomNavSettings() {
  const notePlusToggle = document.querySelector("#mobile-bnav-note-plus-toggle");
  const resetBtn = document.querySelector("#mobile-bnav-reset-btn");
  notePlusToggle?.addEventListener("change", (event) => {
    mobileNavConfig.showNotePlus = Boolean(event.target.checked);
    persistMobileNavConfig();
    renderMobileBottomNav();
  });
  resetBtn?.addEventListener("click", () => {
    mobileNavConfig = normalizeMobileNavConfig({});
    persistMobileNavConfig();
    renderMobileBottomNav();
    renderMobileBottomNavSettings();
    showToast("已恢复默认底部栏设置");
  });
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
}

function applyNavOrder() {
  const nav = document.querySelector(".primary-nav");
  if (!nav) return;
  let savedOrder = [];
  try { savedOrder = JSON.parse(localStorage.getItem(NAV_ORDER_KEY) || "[]"); } catch { savedOrder = []; }
  if (!Array.isArray(savedOrder) || !savedOrder.length) return;
  const itemsByView = new Map([...nav.querySelectorAll(".nav-item")].map((el) => [el.dataset.view, el]));
  savedOrder.forEach((view) => {
    const el = itemsByView.get(view);
    if (el) nav.appendChild(el);
  });
}

function saveNavOrderFromDom(nav) {
  const order = [...nav.querySelectorAll(".nav-item")].map((el) => el.dataset.view).filter(Boolean);
  localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(order));
}

function bindNavReorder() {
  const nav = document.querySelector(".primary-nav");
  if (!nav) return;
  let longPressTimer = 0;
  let draggingItem = null;
  let orderBeforeDrag = [];
  let activeDropTarget = null;
  let startX = 0;
  let startY = 0;

  const clearDropHighlight = () => {
    document.querySelectorAll(".is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));
    activeDropTarget = null;
  };

  const findCustomDropTarget = (x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    return el.closest("[data-custom-dropzone], .mobile-bottom-nav-item[data-bnav-slot='custom']");
  };

  const restoreNavOrder = () => {
    if (!orderBeforeDrag.length) return;
    const byView = new Map([...nav.querySelectorAll(".nav-item")].map((el) => [el.dataset.view, el]));
    orderBeforeDrag.forEach((view) => {
      const node = byView.get(view);
      if (node) nav.appendChild(node);
    });
    saveNavOrderFromDom(nav);
  };

  const stopDragging = () => {
    clearTimeout(longPressTimer);
    longPressTimer = 0;
    if (!draggingItem) return;
    const droppedView = draggingItem.dataset.view;
    const droppedOnCustom = Boolean(activeDropTarget);
    clearDropHighlight();
    document.body.classList.remove("is-dragging-nav-item");
    draggingItem.classList.remove("is-dragging");
    nav.classList.remove("is-reordering");
    if (droppedOnCustom && WORKSPACE_BINDABLE_VIEWS.includes(droppedView)) {
      restoreNavOrder();
      setMobileCustomTarget(droppedView);
    } else {
      saveNavOrderFromDom(nav);
    }
    orderBeforeDrag = [];
    draggingItem = null;
    window.setTimeout(() => { suppressNextNavClick = false; }, 60);
  };

  nav.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      startX = event.clientX;
      startY = event.clientY;
      clearTimeout(longPressTimer);
      longPressTimer = window.setTimeout(() => {
        draggingItem = item;
        orderBeforeDrag = [...nav.querySelectorAll(".nav-item")].map((el) => el.dataset.view).filter(Boolean);
        suppressNextNavClick = true;
        item.classList.add("is-dragging");
        nav.classList.add("is-reordering");
        document.body.classList.add("is-dragging-nav-item");
      }, 320);
    });
  });

  // 绑定在 window 上，避免 insertBefore 重排 DOM 节点后丢失 pointerup/pointercancel
  window.addEventListener("pointermove", (event) => {
    if (!draggingItem) {
      if (longPressTimer && (Math.abs(event.clientX - startX) > 8 || Math.abs(event.clientY - startY) > 8)) {
        clearTimeout(longPressTimer);
        longPressTimer = 0;
      }
      return;
    }
    event.preventDefault();
    const dropTarget = findCustomDropTarget(event.clientX, event.clientY);
    if (dropTarget) {
      if (activeDropTarget !== dropTarget) {
        clearDropHighlight();
        activeDropTarget = dropTarget;
        dropTarget.classList.add("is-drop-target");
      }
      return;
    }
    if (activeDropTarget) clearDropHighlight();
    const siblings = [...nav.querySelectorAll(".nav-item")].filter((el) => el !== draggingItem);
    for (const sibling of siblings) {
      const rect = sibling.getBoundingClientRect();
      if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
        const insertAfter = event.clientY > rect.top + rect.height / 2;
        const nextSibling = insertAfter ? sibling.nextSibling : sibling;
        if (nextSibling !== draggingItem) {
          nav.insertBefore(draggingItem, nextSibling);
          saveNavOrderFromDom(nav);
        }
        break;
      }
    }
  });
  window.addEventListener("pointerup", stopDragging);
  window.addEventListener("pointercancel", stopDragging);
  document.addEventListener("touchmove", (event) => {
    if (draggingItem) event.preventDefault();
  }, { passive: false });
}

applyNavOrder();
bindNavReorder();
initMobileBottomNavSettings();
document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", (event) => {
  if (suppressNextNavClick) { event.preventDefault(); return; }
  setView(item.dataset.view);
}));
document.querySelector("#global-search").addEventListener("input", (event) => { searchQuery = event.target.value.trim(); render(); });
document.querySelector("#global-search").addEventListener("keydown", (event) => { if (event.key === "Escape") { event.target.value = ""; searchQuery = ""; render(); } });
document.addEventListener("selectionchange", () => {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return;
  const anchorEl = sel.anchorNode?.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode?.parentElement;
  if (anchorEl?.closest?.(".note-card")) sel.removeAllRanges();
});
function closeMobileTopbarMenu() {
  OverlayStore.closePopoverIf("mobile-topbar-menu");
}

function renderMobileTopbarMenu() {
  const menu = document.querySelector("#mobile-topbar-menu");
  if (!menu) return;
  let items = [];
  if (currentView === "notes") {
    const trashCount = trashedNotes().length;
    items = [
      { label: `回收箱${trashCount ? ` (${trashCount})` : ""}`, action: () => openNoteTrashModal() },
      { label: "管理标签", action: () => openTagManager() }
    ];
  } else if (currentView === "todos") {
    items = [
      { label: "＋ 新建任务", action: () => openTodoDialog("task") },
      { label: "＋ 新建清单", action: () => openTodoDialog("list") }
    ];
  } else if (currentView === "novels") {
    items = activeNovelBookId
      ? [{ label: "返回书架", action: () => { void handleNovelAction("back"); } }]
      : [{ label: "＋ 新建作品", action: () => { void handleNovelAction("new-book"); } }];
  } else if (currentView === "knowledge") {
    items = [
      { label: getActiveKbId() ? "＋ 新建页面" : "＋ 新建知识库", action: () => { if (getActiveKbId()) void createKnowledgePage(); else openCreateKnowledgeBaseModal(); } },
      { label: "回收箱", action: () => openKnowledgeTrash() },
      { label: "快速搜索", action: () => openCommandPalette() }
    ];
  } else if (currentView === "home") {
    items = [
      { label: "写一则小记", action: () => startNoteCapture() },
      { label: "导出备份", action: () => exportBackupFile() }
    ];
  } else {
    items = [{ label: "＋ 新建记录", action: () => openEntry(null, currentView) }];
  }
  menu.innerHTML = items.map((item, idx) => `<button type="button" data-mobile-top-item="${idx}">${esc(item.label)}</button>`).join("");
  menu.querySelectorAll("[data-mobile-top-item]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      closeMobileTopbarMenu();
      items[Number(btn.dataset.mobileTopItem)]?.action();
    });
  });
}

document.querySelector("#mobile-search-toggle")?.addEventListener("click", (event) => {
  event.stopPropagation();
  closeMobileSidebar();
  OverlayStore.closePopover("search-open");
  const topbar = document.querySelector(".topbar");
  const opening = !topbar.classList.contains("search-open");
  topbar.classList.toggle("search-open", opening);
  if (opening) document.querySelector("#global-search")?.focus();
});

document.querySelector("#mobile-topbar-menu-btn")?.addEventListener("click", (event) => {
  event.stopPropagation();
  closeMobileSidebar();
  document.querySelector(".topbar")?.classList.remove("search-open");
  const menu = document.querySelector("#mobile-topbar-menu");
  const btn = document.querySelector("#mobile-topbar-menu-btn");
  if (!menu) return;
  OverlayStore.togglePopover("mobile-topbar-menu", () => {
    renderMobileTopbarMenu();
    OverlayStore.openPopover({
      id: "mobile-topbar-menu",
      type: "mobile-topbar-menu",
      el: menu,
      anchorEl: btn,
      placement: "bottom-end",
      offset: 6
    });
  });
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (currentView === "knowledge") openCommandPalette();
    else document.querySelector("#global-search").focus();
    return;
  }
  if (event.key === "Escape" && !event.defaultPrevented && !OverlayStore.hasAnyOverlay()) {
    const topbarEl = document.querySelector(".topbar");
    if (topbarEl?.classList.contains("search-open")) {
      topbarEl.classList.remove("search-open");
      return;
    }
    if (novelFullscreen) {
      novelFullscreen = false;
      render();
    }
  }
});
document.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", () => closeModal(el.dataset.close)));
const sidebarEl = document.querySelector("#sidebar");
const mobileMenuButton = document.querySelector("#mobile-menu");
const edgeHotzoneEl = document.querySelector("#app-edge-hotzone");
mobileMenuButton.addEventListener("click", () => {
  if (isPrimarySidebarOpen()) {
    closeMobileSidebar();
    return;
  }
  openMobileSidebar();
});
document.querySelector(".brand")?.addEventListener("click", (event) => { event.preventDefault(); setView("home"); });
let noteCollapseResizeRaf = 0;
window.addEventListener("resize", () => {
  if (!document.querySelector("#entry-modal")?.hidden && document.querySelector("#entry-modal")?.classList.contains("note-sheet-mode")) {
    layoutNoteTagOverflow("note-tag-picker");
  }
  if (currentView !== "notes" || noteCollapseResizeRaf) return;
  noteCollapseResizeRaf = requestAnimationFrame(() => {
    noteCollapseResizeRaf = 0;
    document.querySelectorAll("[data-note-card]").forEach(updateNoteCardCollapse);
  });
});
document.addEventListener("pointerdown", (event) => {
  const target = event.target;
  if (OverlayStore.hasModal("kb-space-overlay")) {
    if (target && !target.closest?.(".modal-backdrop") && !sidebarEl?.contains(target) && !edgeHotzoneEl?.contains(target)) {
      closeSpaceOverlay();
    }
  }
  if (!target?.closest?.(".topbar")) {
    document.querySelector(".topbar")?.classList.remove("search-open");
  }
}, { capture: true });
function exportBackupFile() {
  const preCloudEntries = JSON.parse(localStorage.getItem(PRE_CLOUD_KEY) || "[]");
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), entries, noteTags, preCloudEntries }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `shipage-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(url); showToast("备份文件已导出");
}
document.querySelector("#export-button").addEventListener("click", exportBackupFile);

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
    const cloudCached = configured() && localStorage.getItem(MODE_KEY) === "cloud";
    label.textContent = "本地空间"; subtitle.textContent = configured() ? "本机保存 · 云同步" : "本机保存 · 设置";
    document.querySelector("#privacy-copy").textContent = configured() ? "内容保存在当前设备" : "当前为本机保存模式";
    setSyncLabel(cloudCached ? "正在连接云端…" : "本机保存", cloudCached ? "busy" : "ok"); signout.hidden = true;
  }
  document.querySelector("#auth-form").hidden = Boolean(session);
  passwordChange.hidden = !session;
  forgotPassword.hidden = Boolean(session);
  warning.hidden = configured();
  document.querySelector("#auth-submit").disabled = !configured();
}
async function connectCloud() {
  if (!configured()) { await recoverInterruptedNoteDrafts(); return; }
  try {
    supabaseModule ||= await import("https://esm.sh/@supabase/supabase-js@2");
    cloud = supabaseModule.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    const { data } = await cloud.auth.getSession();
    if (data.session) await activateSession(data.session);
    else await recoverInterruptedNoteDrafts();
    cloud.auth.onAuthStateChange((_event, newSession) => { if (newSession) activateSession(newSession); else { session = null; authUi(); } });
  } catch (error) {
    showToast(`云端连接初始化失败：${error.message}`);
    await recoverInterruptedNoteDrafts();
  }
}
function mergePendingLocalEntries(localEntries) {
  const pendingDeletes = new Set(readPendingDeleteIds());
  if (pendingDeletes.size) {
    entries = entries.filter((item) => !pendingDeletes.has(item.id));
  }
  const pendingIds = new Set(readPendingSyncIds());
  if (!pendingIds.size) return;
  for (const localEntry of localEntries) {
    if (!pendingIds.has(localEntry.id) || pendingDeletes.has(localEntry.id)) continue;
    const remoteIndex = entries.findIndex((item) => item.id === localEntry.id);
    const remote = remoteIndex >= 0 ? entries[remoteIndex] : null;
    if (!remote || new Date(localEntry.updatedAt) >= new Date(remote.updatedAt)) {
      if (remoteIndex >= 0) entries[remoteIndex] = localEntry; else entries.unshift(localEntry);
      if ((!remote || new Date(localEntry.updatedAt) > new Date(remote.updatedAt)) && inFlightSaveRemotes.get(localEntry.id) !== localEntry.updatedAt) {
        void saveRemote(localEntry);
      }
    } else {
      clearPendingSync(localEntry.id);
    }
  }
}
async function syncCloudEntries({ silent = false, includeTags = false } = {}) {
  if (!cloud || !session) return false;
  if (cloudSyncPromise) return cloudSyncPromise;
  cloudSyncPromise = (async () => {
    if (!silent) setSyncLabel("正在读取云端…", "busy");
    const querySeq = entryMutationSeqCounter;
    const { data, error } = await cloud.from("entries").select("*").order("updated_at", { ascending: false });
    if (error) {
      if (!silent) { setSyncLabel("读取失败", "error"); showToast(`云端读取失败：${error.message}`); }
      return false;
    }
    // 必须在网络请求返回后再读取本地 entries 快照，避免请求期间新建/修改/删除的本地数据被旧快照覆盖
    const previousEntries = [...entries];
    const prevSnapshot = JSON.stringify(entries);
    const kbActiveEl = document.activeElement?.closest?.("#kb-workspace [contenteditable], #kb-workspace input, #kb-workspace textarea");
    const kbEditingId = kbActiveEl ? (entries.find((e) => e.kind === "knowledge" && e.id === window.__tianziKbActivePageId)?.id || "") : "";
    const previousById = new Map(previousEntries.map((item) => [item.id, item]));
    const pendingDeletes = new Set(readPendingDeleteIds());
    const remoteEntries = (data || []).map(rowToEntry).filter((remote) => !pendingDeletes.has(remote.id));
    const remoteIdSet = new Set(remoteEntries.map((remote) => remote.id));
    entries = remoteEntries.map((remote) => {
      const local = previousById.get(remote.id);
      if (local && (local.id === kbEditingId || new Date(local.updatedAt) >= new Date(remote.updatedAt) || (entryMutationSeq.get(local.id) || 0) > querySeq)) {
        return local;
      }
      return remote;
    });
    for (let i = previousEntries.length - 1; i >= 0; i -= 1) {
      const localEntry = previousEntries[i];
      if (remoteIdSet.has(localEntry.id) || pendingDeletes.has(localEntry.id)) continue;
      if ((entryMutationSeq.get(localEntry.id) || 0) > querySeq) {
        entries.unshift(localEntry);
      }
    }
    mergePendingLocalEntries(previousEntries);
    migrateKnowledgeEntries(entries);
    lastCloudSyncAt = Date.now();
    syncStoredTodoListScopeAfterLoad();
    persistLocal();
    if (includeTags) await loadNoteTagsRemote();
    const kbTyping = Boolean(document.activeElement?.closest?.("#kb-workspace [contenteditable], #kb-workspace input, #kb-workspace textarea"));
    const noteModalOpen = Boolean(!document.getElementById("entry-modal")?.hidden && activeModalNoteState);
    const inlineNoteTyping = Boolean(document.activeElement?.closest?.("#inline-note-form"));
    const todoModalOpen = Boolean(!document.getElementById("todo-modal")?.hidden);
    const todoQuickTyping = Boolean(document.activeElement?.closest?.("#todo-quick-form"));
    const todoInlineEditing = Boolean(document.activeElement?.closest?.("#todo .todo-inline-edit-input, #todo .todo-inline-edit-textarea"));
    if ((JSON.stringify(entries) !== prevSnapshot || !silent) && !(silent && (kbTyping || noteModalOpen || inlineNoteTyping || todoModalOpen || todoQuickTyping || todoInlineEditing))) render();
    setSyncLabel("已同步");
    return true;
  })().finally(() => {
    cloudSyncPromise = null;
    if (realtimeEntriesDirty) {
      realtimeEntriesDirty = false;
      void syncCloudEntries({ silent: true });
    }
  });
  return cloudSyncPromise;
}
async function subscribeCloudRealtime() {
  if (!cloud || !session) return;
  if (realtimeChannel && ["joined", "joining"].includes(realtimeChannel.state)) return;
  if (realtimeChannel) { await cloud.removeChannel(realtimeChannel); realtimeChannel = null; }
  realtimeChannel = cloud.channel(`entries-${session.user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "entries", filter: `user_id=eq.${session.user.id}` }, async () => {
    if (cloudSyncPromise) {
      realtimeEntriesDirty = true;
      await cloudSyncPromise;
      return;
    }
    await syncCloudEntries({ silent: true });
  }).on("postgres_changes", { event: "*", schema: "public", table: "user_settings", filter: `user_id=eq.${session.user.id}` }, async () => {
    const updated = await loadNoteTagsRemote();
    if (!updated) return;
    refreshAllNoteTagPickers();
    renderTagManager();
    if (currentView === "notes") render();
  }).subscribe();
}
async function handleAppResume(force = false) {
  if (!cloud || !session || document.visibilityState === "hidden") return;
  const channelDead = !realtimeChannel || !["joined", "joining"].includes(realtimeChannel.state);
  if (channelDead) await subscribeCloudRealtime();
  if (force || channelDead || Date.now() - lastCloudSyncAt > 3000) {
    await syncCloudEntries({ silent: true, includeTags: true });
  }
}
async function activateSession(newSession) {
  const alreadyActive = session?.user?.id === newSession?.user?.id;
  session = newSession;
  authUi();
  if (alreadyActive) {
    await subscribeCloudRealtime();
    return;
  }
  if (passwordSetupPending) showModal("password-modal");
  const wasCloud = localStorage.getItem(MODE_KEY) === "cloud";
  const localEntries = readLocal();
  if (localEntries.length && !wasCloud && !localStorage.getItem(PRE_CLOUD_KEY)) localStorage.setItem(PRE_CLOUD_KEY, JSON.stringify(localEntries));
  const ok = await syncCloudEntries({ includeTags: true });
  if (!ok) return;
  if (wasCloud) mergePendingLocalEntries(localEntries);
  persistLocal(); await recoverInterruptedNoteDrafts(); render(); setSyncLabel("已同步"); checkTodoReminders();
  await subscribeCloudRealtime();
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
document.querySelector("#signout-button").addEventListener("click", async () => { if (!cloud) return; await cloud.auth.signOut(); session = null; entries = []; noteTagsPendingRemoteSync = false; noteTagsMutationSeq += 1; inlineNoteDraft = ""; inlineNoteTags = []; activeModalNoteState = null; todoListScope = "all"; pendingStoredTodoListScope = ""; todoView = "all"; todoTagFilterId = ""; pendingStoredTodoTagFilterId = ""; localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(NOTE_DRAFT_KEY); localStorage.removeItem(NOTE_PENDING_SYNC_KEY); localStorage.removeItem(TODO_LIST_SCOPE_KEY); localStorage.removeItem(TODO_VIEW_KEY); localStorage.removeItem(TODO_TAG_FILTER_KEY); localStorage.setItem(MODE_KEY, "local"); render(); authUi(); closeModal("auth-modal"); showToast("已退出云端账号"); });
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

let latestUpdateManifest = null;

/**
 * 读取原生安卓外壳版本信息（仅在 Android WebView 注入 TianziAndroid 桥接时可用）。
 */
function getAndroidBridgeInfo() {
  const bridge = window.TianziAndroid;
  if (!bridge) return null;
  try {
    return {
      bridge,
      versionCode: Number(bridge.getAppVersionCode?.() || 0),
      versionName: String(bridge.getAppVersionName?.() || "")
    };
  } catch {
    return null;
  }
}

function openSettingsModal() {
  const androidInfo = getAndroidBridgeInfo();
  const versionInfoEl = document.querySelector("#settings-version-info");
  versionInfoEl.textContent = androidInfo?.versionName
    ? `当前网页版本：${APP_WEB_VERSION} · 更新时间：${APP_WEB_UPDATED_AT} · 安卓外壳 v${androidInfo.versionName}`
    : `当前网页版本：${APP_WEB_VERSION} · 更新时间：${APP_WEB_UPDATED_AT}`;
  const defaultViewSelect = document.querySelector("#settings-default-view");
  defaultViewSelect.value = getDefaultInitialView();
  document.querySelector("#settings-sync-now").disabled = !(cloud && session);
  document.querySelector("#settings-update-box").hidden = true;
  showModal("settings-modal");
}

async function checkAppUpdate() {
  const button = document.querySelector("#check-update-button");
  const box = document.querySelector("#settings-update-box");
  const messageEl = document.querySelector("#settings-update-message");
  const applyButton = document.querySelector("#apply-update-button");
  const apkLink = document.querySelector("#download-apk-link");
  button.disabled = true;
  button.textContent = "检查中…";
  applyButton.hidden = true;
  apkLink.hidden = true;
  try {
    const response = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const manifest = await response.json();
    latestUpdateManifest = manifest;
    const androidInfo = getAndroidBridgeInfo();
    const hasWebUpdate = Boolean(manifest.webVersion && manifest.webVersion !== APP_WEB_VERSION);
    const hasApkUpdate = Boolean(
      androidInfo &&
      Number(manifest.androidVersionCode || 0) > androidInfo.versionCode &&
      manifest.androidApkUrl
    );
    box.hidden = false;
    if (hasApkUpdate) {
      messageEl.textContent = `发现新版安卓安装包 v${manifest.androidVersionName || manifest.androidVersionCode}${manifest.androidNotes ? `：${manifest.androidNotes}` : ""}`;
      applyButton.hidden = false;
      applyButton.textContent = "自动下载并更新 APK";
      applyButton.dataset.updateMode = "apk";
      apkLink.href = manifest.androidApkUrl;
      apkLink.hidden = false;
    } else if (hasWebUpdate) {
      messageEl.textContent = `发现新版网页 v${manifest.webVersion}${manifest.webUpdatedAt ? `（更新时间：${manifest.webUpdatedAt}）` : ""}${manifest.webNotes ? `：${manifest.webNotes}` : ""}`;
      applyButton.hidden = false;
      applyButton.textContent = "立即更新网页";
      applyButton.dataset.updateMode = "web";
    } else {
      messageEl.textContent = "当前已是最新版本。";
    }
  } catch (error) {
    box.hidden = false;
    messageEl.textContent = `检查更新失败：${error?.message || "请检查网络连接"}`;
  } finally {
    button.disabled = false;
    button.textContent = "检查更新";
  }
}

async function applyLatestUpdate() {
  const applyButton = document.querySelector("#apply-update-button");
  const mode = applyButton.dataset.updateMode;
  if (mode === "apk" && latestUpdateManifest?.androidApkUrl) {
    const androidInfo = getAndroidBridgeInfo();
    if (androidInfo?.bridge?.downloadAndInstallApk) {
      const started = androidInfo.bridge.downloadAndInstallApk(
        latestUpdateManifest.androidApkUrl,
        `tianzi-${latestUpdateManifest.androidVersionName || latestUpdateManifest.androidVersionCode || "latest"}.apk`
      );
      showToast(started ? "已开始下载最新安装包，完成后将自动调起安装" : "下载未能启动，请点击“下载最新安装包”手动安装");
      return;
    }
    window.open(latestUpdateManifest.androidApkUrl, "_blank", "noopener,noreferrer");
    return;
  }
  applyButton.disabled = true;
  applyButton.textContent = "正在更新…";
  if ("caches" in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {}
  }
  const url = new URL(window.location.href);
  url.searchParams.set("_u", String(Date.now()));
  window.location.replace(url.toString());
}

document.querySelector("#settings-button").addEventListener("click", openSettingsModal);
document.querySelector("#check-update-button").addEventListener("click", () => { void checkAppUpdate(); });
document.querySelector("#apply-update-button").addEventListener("click", () => { void applyLatestUpdate(); });
document.querySelector("#settings-default-view").addEventListener("change", (event) => {
  const value = names[event.target.value] ? event.target.value : "home";
  localStorage.setItem(DEFAULT_VIEW_KEY, value);
  showToast(`已设「${names[value]}」为默认启动页面`);
});
document.querySelector("#settings-sync-now").addEventListener("click", async () => {
  if (!cloud || !session) { showToast("请先登录云端账号"); return; }
  const ok = await syncCloudEntries({ includeTags: true });
  showToast(ok ? "云端数据已同步" : "云端同步失败");
});
document.querySelector("#settings-manage-tags").addEventListener("click", () => {
  closeModal("settings-modal");
  openTagManager();
});
document.querySelector("#settings-note-trash").addEventListener("click", () => {
  closeModal("settings-modal");
  openNoteTrashModal();
});
document.querySelector("#settings-export-backup").addEventListener("click", exportBackupFile);
document.querySelector("#settings-clear-cache").addEventListener("click", async () => {
  if (cloud && session) {
    if (!window.confirm("清理本地缓存后将立即从云端重新拉取数据，确定继续吗？")) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(NOTE_TAGS_KEY);
    noteTagsPendingRemoteSync = false;
    noteTagsMutationSeq += 1;
    entries = [];
    render();
    await syncCloudEntries({ includeTags: true });
    showToast("本地缓存已重建");
    return;
  }
  if (!window.confirm("当前处于本机保存模式，清理缓存将移除本机记录。建议先导出 JSON 备份，确定清理吗？")) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(NOTE_TAGS_KEY);
  localStorage.removeItem(NOTE_DRAFT_KEY);
  localStorage.removeItem(TODO_LIST_SCOPE_KEY);
  localStorage.removeItem(TODO_VIEW_KEY);
  localStorage.removeItem(TODO_TAG_FILTER_KEY);
  entries = [];
  noteTags = [...DEFAULT_NOTE_TAGS];
  pinnedNoteTags = [];
  persistPinnedNoteTagsLocal();
  todoListScope = "all";
  pendingStoredTodoListScope = "";
  todoView = "all";
  todoTagFilterId = "";
  pendingStoredTodoTagFilterId = "";
  render();
  showToast("本地缓存已清理");
});

setKnowledgeContext({
  getEntries: () => entries,
  setEntries: (next) => { entries = next; },
  getSearchQuery: () => searchQuery,
  clearSearchQuery: () => {
    searchQuery = "";
    const globalSearchInput = document.querySelector("#global-search");
    if (globalSearchInput) globalSearchInput.value = "";
  },
  persistLocal,
  saveRemote,
  deleteRemote,
  markPendingSync,
  markPendingDelete,
  render,
  showToast,
  shortDate,
  formatFullDate,
  showModal,
  closeModal,
  setView
});

const edgeHotzone = document.querySelector("#app-edge-hotzone");
const primarySidebar = document.querySelector("#sidebar");
const canUseEdgeHotzone = () => (
  document.body.classList.contains("kb-focus-mode")
  && !window.matchMedia("(max-width: 700px), (hover: none)").matches
);

function onSpaceOverlayMouseMove(event) {
  if (!document.body.classList.contains("kb-space-overlay-open") || !document.body.classList.contains("kb-focus-mode")) {
    closeSpaceOverlay();
    return;
  }
  const drawerWidth = primarySidebar?.getBoundingClientRect?.().width || primarySidebar?.offsetWidth || 200;
  if (event.clientX > drawerWidth + 24) {
    closeSpaceOverlay();
  }
}

function cleanupSpaceOverlayDom() {
  clearTimeout(spaceOverlayOpenTimer);
  clearTimeout(spaceOverlayCloseTimer);
  spaceOverlayOpenTimer = 0;
  spaceOverlayCloseTimer = 0;
  spaceOverlayHovering = false;
  document.body.classList.remove("kb-space-overlay-open");
  window.removeEventListener("mousemove", onSpaceOverlayMouseMove);
}

function openSpaceOverlay() {
  if (!canUseEdgeHotzone()) return;
  clearTimeout(spaceOverlayCloseTimer);
  spaceOverlayCloseTimer = 0;
  document.body.classList.add("kb-space-overlay-open");
  OverlayStore.pushModal({
    id: "kb-space-overlay",
    type: "drawer",
    level: "L3",
    el: primarySidebar,
    backdrop: false,
    closeOnBackdrop: false,
    onClose: cleanupSpaceOverlayDom
  });
  window.removeEventListener("mousemove", onSpaceOverlayMouseMove);
  window.addEventListener("mousemove", onSpaceOverlayMouseMove, { passive: true });
}

function closeSpaceOverlay() {
  cleanupSpaceOverlayDom();
  OverlayStore.popModal("kb-space-overlay", "manual", { skipOnClose: true });
}

function bindSpaceOverlayDrawer() {
  if (spaceOverlayController) spaceOverlayController.abort();
  spaceOverlayController = new AbortController();
  const { signal } = spaceOverlayController;

  edgeHotzone?.addEventListener("mouseenter", (event) => {
    if (!canUseEdgeHotzone() || event.clientY < 38) return;
    clearTimeout(spaceOverlayCloseTimer);
    spaceOverlayCloseTimer = 0;
    if (document.body.classList.contains("kb-space-overlay-open")) return;
    spaceOverlayHovering = true;
    clearTimeout(spaceOverlayOpenTimer);
    spaceOverlayOpenTimer = setTimeout(() => {
      spaceOverlayOpenTimer = 0;
      if (spaceOverlayHovering && canUseEdgeHotzone()) openSpaceOverlay();
    }, 200);
  }, { signal });

  edgeHotzone?.addEventListener("mouseleave", () => {
    spaceOverlayHovering = false;
    clearTimeout(spaceOverlayOpenTimer);
    spaceOverlayOpenTimer = 0;
    if (!document.body.classList.contains("kb-focus-mode")) return;
    if (!document.body.classList.contains("kb-space-overlay-open")) return;
    clearTimeout(spaceOverlayCloseTimer);
    spaceOverlayCloseTimer = setTimeout(() => {
      closeSpaceOverlay();
    }, 160);
  }, { signal });

  primarySidebar?.addEventListener("mouseenter", () => {
    clearTimeout(spaceOverlayCloseTimer);
    spaceOverlayCloseTimer = 0;
  }, { signal });

  primarySidebar?.addEventListener("mouseleave", () => {
    if (!document.body.classList.contains("kb-focus-mode")) return;
    clearTimeout(spaceOverlayCloseTimer);
    spaceOverlayCloseTimer = setTimeout(() => {
      closeSpaceOverlay();
    }, 160);
  }, { signal });

  document.addEventListener("mouseleave", closeSpaceOverlay, { signal });
  document.documentElement.addEventListener("mouseleave", closeSpaceOverlay, { signal });
  window.addEventListener("mouseout", (event) => {
    if (!event.relatedTarget && !event.toElement) closeSpaceOverlay();
  }, { signal });
}

bindSpaceOverlayDrawer();

// 移动端取消触底/触顶橡皮筋回弹动画（兼顾 iOS Safari 与 Android WebView）
let touchStartX = 0;
let touchStartY = 0;
document.addEventListener("touchstart", (e) => {
  if (e.touches.length === 1) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (e.touches.length !== 1) return;
  if (e.target?.closest?.('input[type="range"]')) return;
  const dx = e.touches[0].clientX - touchStartX;
  const dy = e.touches[0].clientY - touchStartY;
  const isHorizontalGesture = Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 3;
  let el = e.target?.nodeType === 1 ? e.target : e.target?.parentElement;
  while (el && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    if (isHorizontalGesture) {
      const overflowX = style.overflowX;
      if ((overflowX === "auto" || overflowX === "scroll") && el.scrollWidth > el.clientWidth + 1) {
        const atLeft = el.scrollLeft <= 0 && dx > 0;
        const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && dx < 0;
        if (!atLeft && !atRight) return;
      }
    }
    const overflowY = style.overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1) {
      if (Math.abs(dy) <= 2) return;
      const atTop = el.scrollTop <= 0 && dy > 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && dy < 0;
      if (!atTop && !atBottom) return;
    }
    el = el.parentElement;
  }
  if (e.cancelable) e.preventDefault();
}, { passive: false });

function handleAppBack() {
  if (OverlayStore.dismissTopOverlay("popstate")) {
    return true;
  }
  const topbarEl = document.querySelector(".topbar");
  if (topbarEl?.classList.contains("search-open")) {
    topbarEl.classList.remove("search-open");
    return true;
  }
  if (currentView === "knowledge") {
    if (handleKnowledgeBack()) return true;
    setView("home");
    return true;
  }
  if (currentView === "novels") {
    if (activeNovelBookId) {
      void handleNovelAction("back");
      return true;
    }
    setView("home");
    return true;
  }
  if (currentView !== "home") {
    setView("home");
    return true;
  }
  return false;
}

window.__tianziHandleBack = handleAppBack;

function syncBrowserBackGuard() {
  if (window.TianziAndroid) return;
  if ((currentView !== "home" || OverlayStore.hasAnyOverlay()) && !history.state?.tianziGuard) {
    history.pushState({ tianziGuard: true }, "");
  }
}

OverlayStore.portalizeStaticOverlays();
OverlayStore.setHistorySyncHook(syncBrowserBackGuard);

window.addEventListener("popstate", () => {
  if (window.TianziAndroid) return;
  const handled = handleAppBack();
  if (handled && (currentView !== "home" || OverlayStore.hasAnyOverlay()) && !history.state?.tianziGuard) {
    history.pushState({ tianziGuard: true }, "");
  }
});

document.body.classList.toggle("notes-view", currentView === "notes");
document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === currentView));
document.querySelector("#crumb-current").textContent = names[currentView];
authUi(); if (localStorage.getItem(MODE_KEY) !== "cloud") void recoverInterruptedNoteDrafts(); render(); syncBrowserBackGuard(); checkTodoReminders(); window.setInterval(checkTodoReminders, 60_000); connectCloud();
