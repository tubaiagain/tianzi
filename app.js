import { readCompleteEntries, omitPasswords, backupPasswordCards } from "./record-integrity.js?v=account-2fa-1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { OverlayStore } from "./overlay-store.js?v=sync-20270102-2";
import {
  normalizeTagQuery,
  sortNoteTagsAZ,
  searchNoteTags,
  highlightMatchedTagHtml,
  getContentTagRecommendations,
  formatRelativeTagTime
} from "./note-tag-search.js?v=sync-20270101-1";
import {
  flushKnowledgeSaves, cancelKnowledgeSaves, hasScheduledKnowledgeSave,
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
  getKnowledgeHomeMenuState,
  setKnowledgeMobileViewMode,
  setKnowledgeSortMode,
  startCreateKnowledgeGroup,
  handleKnowledgeBack,
  migrateKnowledgeEntries,
  openCreateKnowledgeBaseModal,
  getKnowledgeRootId
} from "./knowledge.js?v=sync-20270102-2";
import {
  previewMode, PREVIEW_MODES, setPreviewMode,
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
} from "./link-rich.js?v=preview-smart-1";
import {
  createVoiceCaptureController,
  readVoiceAsrConfig,
  saveVoiceAsrConfig,
  getVoicePresetProfile,
  isPaidVoiceCloudProvider,
  VOICE_ASR_PRESETS,
  VOICE_CLOUD_PROVIDERS
} from "./voice-capture.js?v=sync-20270102-2";
import {
  setDailyContext,
  renderDailyWorkspace,
  bindDailyWorkspace,
  openDailyQuickNoteSheet,
  openDailyOrderSheet,
  openDailyAndroidUsageSheet,
  toggleDailyWeightUnit,
  toggleDailyKpiDiff,
  getDailyTopbarMenuState,
  parseNoteTextToDailySignals
} from "./daily.js?v=sync-20270102-2";
import {
  AI_CLOUD_PROVIDERS,
  AI_DIRECT_PRESETS,
  isPaidAiCloudProvider,
  readAiOrganizeConfig,
  getAiPresetProfile,
  saveAiOrganizeConfig,
  buildLocalIsoFromYmdHm,
  organizeWithAI
} from "./ai-organize.js?v=sync-20270103-3";

const APP_WEB_VERSION = "2027.01.03.3";
const APP_WEB_UPDATED_AT = "2027-01-03 01:00";
const DEFAULT_VIEW_KEY = "tianzi.default-view.v1";
const NAV_ORDER_KEY = "tianzi.nav-order.v1";
const MOBILE_BOTTOM_NAV_KEY = "tianzi.mobile-bottom-nav.v2";
const MOBILE_BOTTOM_NAV_DEFAULT_SLOTS = ["daily", "todos", "", "notes", "knowledge"];
const MOBILE_BOTTOM_NAV_ALL_VIEWS = ["daily", "todos", "notes", "knowledge", "home", "skills", "assets", "novels"];
const WORKSPACE_BINDABLE_VIEWS = ["home", "knowledge", "notes", "skills", "assets", "novels", "todos"];
const NOTE_DELETE_AFTER_CONVERT_KEY = "tianzi.note-delete-after-convert.v1";
const NOTE_TO_KB_LAST_TARGET_KEY = "tianzi.note-to-kb-target.v1";
const NOTE_HIDE_TAG_BAR_KEY = "tianzi.note-hide-tag-bar.v1";
const NOTE_HIDE_TIME_KEY = "tianzi.note-hide-time.v1";
const TODO_LIST_SCOPE_KEY = "tianzi.todo-list-scope.v1";
const TODO_VIEW_KEY = "tianzi.todo-view.v1";
const TODO_STATUS_FILTER_KEY = "tianzi.todo-status-filter.v1";
const TODO_TAG_FILTER_KEY = "tianzi.todo-tag-filter.v1";
const TODO_SORT_KEY = "tianzi.todo-sort.v1";
const TODO_MODE_KEY = "tianzi.todo-view-mode.v1";
const TODO_HIDE_TAG_BAR_KEY = "tianzi.todo-hide-tag-bar.v1";
const TODO_HIDE_FILTER_BAR_KEY = "tianzi.todo-hide-filter-bar.v1";
const TODO_TAB_KEY = "tianzi.todo-active-tab.v1";
const TODO_SHOW_LIST_DONE_KEY = "tianzi.todo-show-list-done.v1";
const TODO_COLLAPSED_GROUPS_KEY = "tianzi.todo-collapsed-groups.v1";
const TODO_DEFAULT_GROUP = "杂项";
const TODO_PRESET_GROUPS = Object.freeze([
  { key: "工作", rgb: "61, 90, 75" },
  { key: "生活", rgb: "196, 130, 82" },
  { key: "学习", rgb: "77, 110, 133" },
  { key: "健康", rgb: "76, 138, 120" },
  { key: "运动", rgb: "116, 139, 72" },
  { key: "购物", rgb: "181, 137, 69" },
  { key: "账单", rgb: "166, 116, 98" },
  { key: "社交", rgb: "184, 118, 126" },
  { key: "出行", rgb: "82, 130, 148" },
  { key: "娱乐", rgb: "142, 120, 158" },
  { key: "灵感", rgb: "128, 108, 142" },
  { key: "杂项", rgb: "150, 156, 150", isDefault: true }
]);
const TODO_CUSTOM_GROUP_PALETTE = Object.freeze([
  "96, 125, 110",
  "174, 132, 96",
  "104, 122, 144",
  "148, 118, 132",
  "124, 138, 92",
  "156, 128, 104"
]);
const TODO_TRASH_RETENTION_MS = 30 * 86400000;
const TODO_AUTO_COMPLETE_DELAY_MS = 350;
const TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD = 5;
const TODO_INBOX_ID = "inbox";
const TODO_VALID_VIEWS = new Set(["all", "active", "completed", "today", "tomorrow", "next7", "overdue", "trash"]);
const TODO_VALID_STATUS_FILTERS = new Set(["pending", "completed", "all"]);
const TODO_VALID_SORTS = new Set(["time", "created", "priority", "completedAt"]);
const TODO_VALID_MODES = new Set(["list", "board", "calendar"]);
const STORAGE_KEY = "shipage.entries.v1";
const PRE_CLOUD_KEY = `${STORAGE_KEY}.pre-cloud`;
const MODE_KEY = "shipage.mode.v1";
const NOTE_TAGS_KEY = "tianzi.note-tags.v1";
const NOTE_PINNED_TAGS_KEY = "tianzi.note-pinned-tags.v1";
const NOTE_DRAFT_KEY = "tianzi.note-draft.v1";
const NOTE_PENDING_SYNC_KEY = "tianzi.note-pending-sync.v1";
const PENDING_DELETE_KEY = "tianzi.pending-delete.v1";
const DEVICE_ID_KEY = "tianzi.device-id.v1";
const DEVICE_LOCAL_NAME_KEY = "tianzi.device-custom-name.v1";
const DEVICE_STALE_MS = 14 * 86400000;
const DEVICE_HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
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
let voiceCapture = null;
let toastTimer;
let cloudReadIncomplete = false;
const storageFailures = new Set();
const volatilePending = new Map();
const remoteWrites = new Map();
let accountEntitlements = {
  loaded: false,
  isAdmin: false,
  canUploadMedia: false,
  canUsePaidVoice: false,
  freeVoiceConfigured: null,
  maxEntryBytes: 524288
};
let adminStorageUsage = null;
let adminStorageLoading = false;
let adminStorageAlertToastedForUser = "";
let superAdminPaneCloseTimer = 0;

function isCloudSignedIn() {
  return Boolean(cloud && session?.user?.id);
}
function canUploadLocalMedia() {
  if (!isCloudSignedIn()) return true;
  return Boolean(accountEntitlements.canUploadMedia);
}
function canUsePaidCloudVoice() {
  if (!isCloudSignedIn()) return true;
  return Boolean(accountEntitlements.canUsePaidVoice);
}
function getVoiceEntitlementState() {
  if (!isCloudSignedIn()) {
    return { loaded: true, canUsePaidVoice: true, freeVoiceConfigured: null };
  }
  return {
    loaded: Boolean(accountEntitlements.loaded),
    canUsePaidVoice: Boolean(accountEntitlements.canUsePaidVoice),
    freeVoiceConfigured: accountEntitlements.freeVoiceConfigured
  };
}
function resetAccountEntitlements() {
  accountEntitlements = {
    loaded: false,
    isAdmin: false,
    canUploadMedia: false,
    canUsePaidVoice: false,
    freeVoiceConfigured: null,
    maxEntryBytes: 524288
  };
  adminStorageUsage = null;
  adminStorageLoading = false;
  adminStorageAlertToastedForUser = "";
  setSuperAdminSubViewOpen(false, { immediate: true });
  updateSettingsStorageAlertDot();
}

let entries = readLocal();
if (migrateKnowledgeEntries(entries)) persistLocal();
const _initTodoMig = migrateTodoEntries(entries);
if (_initTodoMig.changed) {
  persistLocal();
  if (localStorage.getItem(MODE_KEY) === "cloud") {
    try {
      const prevIds = JSON.parse(localStorage.getItem(NOTE_PENDING_SYNC_KEY) || "[]");
      const nextIds = new Set(Array.isArray(prevIds) ? prevIds : []);
      _initTodoMig.mutated.forEach((item) => { if (item?.id) nextIds.add(item.id); });
      localStorage.setItem(NOTE_PENDING_SYNC_KEY, JSON.stringify([...nextIds]));
    } catch {}
  }
}
let noteTags = readNoteTags();
let pinnedNoteTags = readPinnedNoteTags();
function getDefaultInitialView() {
  const stored = localStorage.getItem(DEFAULT_VIEW_KEY);
  const isMobile = Boolean(window.matchMedia?.("(max-width: 700px)").matches);
  const fallback = isMobile ? "notes" : "home";
  const resolved = stored && names[stored] ? stored : fallback;
  if (isMobile) {
    try {
      const cfg = normalizeMobileNavConfig(JSON.parse(localStorage.getItem(MOBILE_BOTTOM_NAV_KEY) || "{}"));
      const activeViews = cfg.slots.filter((v, i) => !(cfg.showCenterPlus && i === 2) && v && MOBILE_BOTTOM_NAV_ALL_VIEWS.includes(v));
      if (activeViews.length && !activeViews.includes(resolved)) {
        return activeViews.includes("notes") ? "notes" : activeViews[0];
      }
    } catch {}
  }
  return resolved;
}
let currentView = getDefaultInitialView();
let searchQuery = "";
let realtimeChannel = null;
let lastCloudSyncAt = 0;
let cloudSyncPromise = null;
let supabaseModule;
let passwordSetupPending = ["invite", "recovery"].includes(new URLSearchParams(window.location.hash.slice(1)).get("type"));
let userDevices = [];
let userDevicesLoading = false;
let userDevicesLoaded = false;
let userDevicesTableMissing = false;
let expandedAuthDeviceId = "";
let lastDeviceHeartbeatAt = 0;
let deviceSyncPromise = null;
let forcedRemoteSignoutRunning = false;
let voluntarySignoutRunning = false;
let pendingDeviceRenameResolve = null;
let inlineNoteDraft = "";
let inlineNoteTags = [];
let activeNoteTagFilter = "";
let noteHideTagBar = readStoredTodoFlag(NOTE_HIDE_TAG_BAR_KEY);
let noteHideTime = readStoredTodoFlag(NOTE_HIDE_TIME_KEY);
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
let todoView = readStoredTodoView();
let todoStatusFilter = readStoredTodoStatusFilter();
let pendingStoredTodoListScope = readStoredTodoListScope();
let todoListScope = "all";
let pendingStoredTodoTagFilterId = readStoredTodoTagFilter();
let todoTagFilterId = resolveTodoTagFilter(pendingStoredTodoTagFilterId);
if (todoTagFilterId === pendingStoredTodoTagFilterId) pendingStoredTodoTagFilterId = "";
let todoMode = readStoredTodoMode();
let todoSort = readStoredTodoSort();
let todoHideTagBar = readStoredTodoFlag(TODO_HIDE_TAG_BAR_KEY);
let todoHideFilterBar = readStoredTodoFlag(TODO_HIDE_FILTER_BAR_KEY);
if (todoHideFilterBar && todoStatusFilter !== "pending") {
  todoStatusFilter = "pending";
  persistTodoStatusFilter("pending");
}
let todoActiveTab = (() => {
  try { return localStorage.getItem(TODO_TAB_KEY) === "list" ? "list" : "schedule"; }
  catch { return "schedule"; }
})();
let todoSelectedDate = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
})();
let todoCalendarExpanded = false;
let todoCarryOpen = false;
let todoShowListDone = readStoredTodoFlag(TODO_SHOW_LIST_DONE_KEY);
let todoCollapsedGroups = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(TODO_COLLAPSED_GROUPS_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw.map((s) => String(s || "").trim()).filter(Boolean) : []);
  } catch { return new Set(); }
})();
let todoHighlightTaskId = "";
let todoWeekOffset = 0;
let todoDialogAction = "";
let todoDialogId = "";
let todoDialogSubmitted = false;
let todoDialogDraft = null;
let todoQuickSubmitting = false;
let todoMultiSelect = false;
let todoSelectedIds = new Set();
let todoSuppressClick = false;
let todoSuppressTimer = null;
const todoAutoCompleteTimers = new Map();
const todoShowCompletedSubtaskIds = new Set();
let todoTagManagerEditingId = "";
let todoTagManagerEventsBound = false;
let todoTrashMultiSelect = false;
let todoTrashSelectedIds = new Set();
let todoTrashBusyIds = new Set();
let todoTrashEventsBound = false;
let todoTrashSuppressClick = false;
let todoTrashSuppressTimer = null;
let todoHeaderChromeBound = false;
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
function readStoredTodoStatusFilter() {
  try {
    const stored = String(localStorage.getItem(TODO_STATUS_FILTER_KEY) || "pending").trim();
    return TODO_VALID_STATUS_FILTERS.has(stored) ? stored : "pending";
  } catch { return "pending"; }
}
function persistTodoStatusFilter(status = todoStatusFilter) {
  const next = TODO_VALID_STATUS_FILTERS.has(status) ? status : "pending";
  try { localStorage.setItem(TODO_STATUS_FILTER_KEY, next); } catch {}
}
function readStoredTodoSort() {
  try {
    const stored = String(localStorage.getItem(TODO_SORT_KEY) || "time").trim();
    return TODO_VALID_SORTS.has(stored) ? stored : "time";
  } catch { return "time"; }
}
function persistTodoSort(sort = todoSort) {
  const next = TODO_VALID_SORTS.has(sort) ? sort : "time";
  try { localStorage.setItem(TODO_SORT_KEY, next); } catch {}
}
function readStoredTodoMode() {
  try {
    const stored = String(localStorage.getItem(TODO_MODE_KEY) || "list").trim();
    return TODO_VALID_MODES.has(stored) ? stored : "list";
  } catch { return "list"; }
}
function persistTodoMode(mode = todoMode) {
  const next = TODO_VALID_MODES.has(mode) ? mode : "list";
  try { localStorage.setItem(TODO_MODE_KEY, next); } catch {}
}
function readStoredTodoFlag(key) {
  try { return localStorage.getItem(key) === "1"; }
  catch { return false; }
}
function persistTodoFlag(key, value) {
  try { localStorage.setItem(key, value ? "1" : "0"); } catch {}
}
function readStoredTodoTagFilter() {
  try { return String(localStorage.getItem(TODO_TAG_FILTER_KEY) || "").trim(); }
  catch { return ""; }
}
function isValidTodoTagFilter(tagId) {
  if (!tagId) return true;
  if (tagId === "__untagged__") return false;
  return entries.some((entry) => (
    entry.kind === "todos"
    && entry.data?.entityType === "tag"
    && !entry.data?.trashedAt
    && entry.id === tagId
  ));
}
function resolveTodoTagFilter(tagId) {
  return isValidTodoTagFilter(tagId) ? tagId : "";
}
function persistTodoTagFilter(tagId = todoTagFilterId) {
  const next = String(tagId || "").trim();
  try { localStorage.setItem(TODO_TAG_FILTER_KEY, next); } catch {}
}
function syncStoredTodoListScopeAfterLoad() {
  pendingStoredTodoListScope = "";
  todoListScope = "all";
  if (pendingStoredTodoTagFilterId) {
    if (isValidTodoTagFilter(pendingStoredTodoTagFilterId)) {
      todoTagFilterId = pendingStoredTodoTagFilterId;
      pendingStoredTodoTagFilterId = "";
    } else if (!cloud || !session || lastCloudSyncAt > 0) {
      pendingStoredTodoTagFilterId = "";
      todoTagFilterId = "";
      persistTodoTagFilter("");
    }
  } else if (!isValidTodoTagFilter(todoTagFilterId)) {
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
function persistNoteTagsLocal() { writeLocalValue(NOTE_TAGS_KEY, JSON.stringify(noteTags)); }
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
  const validSet = new Set(noteTags);
  ["note-tag-picker", "note-tag-picker-inline"].forEach((pickerId) => {
    const picker = document.getElementById(pickerId);
    if (!picker) return;
    const st = noteTagPickerState.get(pickerId);
    const autoDefault = st ? st.autoDefault : picker.dataset.autoDefaultTag === "1";
    const baseSelected = st
      ? st.selected.filter((tag) => validSet.has(tag))
      : selectedNoteTags(pickerId).filter((tag) => validSet.has(tag));
    const fallback = pickerId === "note-tag-picker-inline" && inlineNoteTags.length
      ? inlineNoteTags.filter((tag) => validSet.has(tag))
      : [DEFAULT_NOTE_TAG];
    const nextSelected = autoDefault
      ? [DEFAULT_NOTE_TAG]
      : (baseSelected.length ? baseSelected : fallback);
    const nextAuto = autoDefault || (!baseSelected.length && nextSelected.length === 1 && nextSelected[0] === DEFAULT_NOTE_TAG && !(pickerId === "note-tag-picker-inline" && inlineNoteTags.length));
    if (st) {
      st.promotedLeft = st.promotedLeft.filter((tag) => validSet.has(tag) && nextSelected.includes(tag));
    }
    renderNoteTagPicker(nextSelected, pickerId, { autoDefault: nextAuto, promoteSelected: false });
  });
}
function writeLocalValue(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    storageFailures.delete(key);
    return true;
  } catch {
    if (!storageFailures.has(key)) showToast("本机存储写入失败，请勿关闭页面，先导出备份");
    storageFailures.add(key);
    setSyncLabel("本机保存失败", "error");
    return false;
  }
}
function persistLocal() {
  if (!writeLocalValue(STORAGE_KEY, JSON.stringify(entries))) return false;
  // 启动时先迁移缓存，不能在 Auth 初始化前把云端缓存改成本机模式。
  if (cloud && session && !storageFailures.has(PRE_CLOUD_KEY)) return writeLocalValue(MODE_KEY, "cloud");
  if (localStorage.getItem(MODE_KEY) !== "cloud") return writeLocalValue(MODE_KEY, "local");
  return true;
}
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
  voiceCapture?.cancel({ silent: true });
  closeMobileSidebar();
  flushNotesOnExit();
  flushScheduledPersist();
  flushKnowledgeSaves();
});
window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    voiceCapture?.cancel({ silent: true });
    closeMobileSidebar();
    syncNoteDraftsSnapshot();
    flushScheduledPersist();
    flushKnowledgeSaves();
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
    ${id === "inline-note-toolbar" ? `<button type="button" class="ai-organize-btn is-inline-desktop" id="inline-note-ai-btn" title="AI 整理正文与标签" aria-label="AI 整理">${AI_SPARK_SVG}<span class="ai-organize-btn-label">AI 整理</span></button>` : ""}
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
    if (cloud && session) void saveRemote(entry);
    updatedAny = true;
  }
  if (updatedAny) schedulePersistLocal();
  return updatedAny;
}
function hydrateNoteLinkMetadata(linkId, url, { editor = null, onChange = null } = {}) {
  if (!linkId || !url) return;
  fetchLinkMetadata(url, showConfirmDialog).then((meta) => {
    if (!meta) return;
    const mergeMeta = (cur) => {
      if (cur.url !== url) return cur;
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
        if (previewMode() === "smart" && needsLinkTitleHydration(linkData)) {
          hydrateNoteLinkMetadata(linkData.id, linkData.url, { editor, onChange });
        }
        showLinkQuickBar({
          linkEl: inserted,
          linkId: linkData.id,
          scope: "notes",
          editorEl: editor,
          onModeChange: applyNoteEditorLinkMode
        });
      }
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
  if (searchQuery) return `<div class="note-empty note-empty-search"><span>没有找到与「${esc(searchQuery)}」相关的小记。</span><button type="button" class="button quiet" data-clear-search>清空搜索</button></div>`;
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
  const tagBar = content.querySelector("#notes-tag-bar-collapse") || content.querySelector(".notes-tag-filter-bar");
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
  checkFocusedNoteCardInViewport(mainArea);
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
    let lastStickyResizeWidth = window.innerWidth;
    mainArea.addEventListener("scroll", scheduleNotesStickyUpdate, { passive: true });
    window.addEventListener("resize", () => {
      const nextWidth = window.innerWidth;
      if (nextWidth === lastStickyResizeWidth) return;
      lastStickyResizeWidth = nextWidth;
      if (currentView === "notes" && !document.body.classList.contains("mobile-sheet-open")) {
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
    const tagBar = content.querySelector("#notes-tag-bar-collapse") || content.querySelector(".notes-tag-filter-bar");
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
function showToast(message, options = null) {
  const actionLabel = options && typeof options === "object" ? String(options.actionLabel || "").trim() : "";
  const onAction = options && typeof options === "object" && typeof options.onAction === "function" ? options.onAction : null;
  const duration = options && typeof options === "object" && Number(options.duration) > 0 ? Number(options.duration) : (actionLabel && onAction ? 3600 : 2400);
  toastElement.replaceChildren();
  toastElement.classList.toggle("has-action", Boolean(actionLabel && onAction));
  const msgSpan = document.createElement("span");
  msgSpan.textContent = String(message ?? "");
  toastElement.appendChild(msgSpan);
  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-action-btn";
    btn.textContent = actionLabel;
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      clearTimeout(toastTimer);
      toastElement.classList.remove("visible", "has-action");
      onAction();
    });
    toastElement.appendChild(btn);
  }
  toastElement.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove("visible", "has-action"), duration);
}
function setSyncLabel(text, state = "ok") {
  if (storageFailures.size) { text = "本机保存失败，请导出"; state = "error"; }
  else if (session && state === "ok" && cloudReadIncomplete) { text = "云端读取不完整"; state = "error"; }
  else if (session && state === "ok") {
    const remaining = pendingRecordCount();
    if (remaining) {
      text = `${remaining} 条待同步`;
      state = "busy";
    }
  }
  const color = state === "busy" ? "#d39b56" : state === "error" ? "#c56f62" : "#7a9a79";
  document.querySelector("#sync-label").textContent = text;
  document.querySelector(".sync-state i").style.background = color;
  const mobileLabel = document.querySelector("#mobile-sync-label");
  const mobileDot = document.querySelector("#mobile-sync-pill i");
  if (mobileLabel) mobileLabel.textContent = text;
  if (mobileDot) mobileDot.style.background = color;
  syncAuthHeadSyncChip();
}
function countForKind(kind) { return kind === "novels" ? novelBooks().length : kind === "todos" ? todoTasks().filter((task) => !task.data?.trashedAt && task.data?.status !== "completed").length : kind === "notes" ? entries.filter((entry) => entry.kind === "notes" && !entry.data?.trashedAt).length : kind === "knowledge" ? entries.filter((entry) => entry.kind === "knowledge" && !entry.data?.trashedAt && entry.data?.deletedAt == null && entry.data?.entityType !== "kb" && entry.data?.entityType !== "kb_group").length : entries.filter((entry) => entry.kind === kind).length; }
function updateCounts() { for (const [kind] of Object.entries(names)) { if (kind === "home") continue; const el = document.querySelector(`[data-count="${kind}"]`); if (el) el.textContent = countForKind(kind); } }
function setView(view) {
  const nextView = names[view] ? view : "home";
  OverlayStore.closePopover("view-change");
  if (currentView === "notes" && nextView !== "notes") {
    clearFocusedNoteCard({ collapseAutoExpanded: true });
    void flushInlineNoteDraftAsDraft();
    cleanupNotesStickyTracking();
  }
  if (nextView !== "knowledge") {
    setActiveKbId(null);
    closeSpaceOverlay();
  }
  if (currentView === "todos" && nextView !== "todos") {
    todoMultiSelect = false;
    todoSelectedIds.clear();
  }
  currentView = nextView;
  document.body.classList.toggle("notes-view", currentView === "notes");
  document.body.classList.toggle("note-hide-tag-bar", currentView === "notes" && noteHideTagBar);
  document.body.classList.toggle("note-hide-time", currentView === "notes" && noteHideTime);
  document.body.classList.toggle("todos-view", currentView === "todos");
  document.body.classList.toggle("daily-view", currentView === "daily");
  updateTodoHeaderChrome();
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
const noteAutoExpandedByFocus = new Set();
let focusedNoteCardId = "";
let noteLastTapState = { id: "", at: 0 };
let noteOutsideFocusListenerBound = false;

const NOTE_C4_EDIT_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;

function syncNoteCardC4KbButton(cardEl, noteId) {
  const btn = cardEl?.querySelector("[data-note-c4='kb-link']");
  if (!btn) return;
  const count = getLinkedKnowledgeDocsForNote(noteId).length;
  btn.textContent = "关联知识库";
  btn.classList.toggle("has-links", count > 0);
}

function syncAllNoteCardC4KbBadges() {
  document.querySelectorAll(".note-card[data-note-card]").forEach((cardEl) => {
    syncNoteCardC4KbButton(cardEl, cardEl.dataset.noteCard || "");
  });
}

function clearFocusedNoteCard({ collapseAutoExpanded = true } = {}) {
  const prevId = focusedNoteCardId;
  if (!prevId) return;
  focusedNoteCardId = "";
  const prevCard = document.querySelector(`.note-card[data-note-card="${CSS.escape(prevId)}"]`);
  if (prevCard) {
    prevCard.classList.remove("is-c4-focused");
    const c4Bar = prevCard.querySelector(".note-c4-bar");
    if (c4Bar) c4Bar.hidden = true;
  }
  if (collapseAutoExpanded && noteAutoExpandedByFocus.has(prevId)) {
    noteAutoExpandedByFocus.delete(prevId);
    expandedNoteIds.delete(prevId);
    if (prevCard) updateNoteCardCollapse(prevCard);
  } else {
    noteAutoExpandedByFocus.delete(prevId);
  }
}

function focusNoteCardC4(cardEl, noteId) {
  if (!cardEl || !noteId || !NOTE_MOBILE_MQ.matches) return;
  if (focusedNoteCardId && focusedNoteCardId !== noteId) {
    clearFocusedNoteCard({ collapseAutoExpanded: true });
  }
  OverlayStore.closePopover("note-c4-focus");
  focusedNoteCardId = noteId;
  cardEl.classList.add("is-c4-focused");
  const c4Bar = cardEl.querySelector(".note-c4-bar");
  if (c4Bar) c4Bar.hidden = false;
  syncNoteCardC4KbButton(cardEl, noteId);
  if (cardEl.classList.contains("has-expand") && !expandedNoteIds.has(noteId)) {
    expandedNoteIds.add(noteId);
    noteAutoExpandedByFocus.add(noteId);
    updateNoteCardCollapse(cardEl);
  }
}

function checkFocusedNoteCardInViewport(mainAreaEl = null) {
  if (!focusedNoteCardId || currentView !== "notes" || !NOTE_MOBILE_MQ.matches) return;
  const mainArea = mainAreaEl || getNotesScrollContainer();
  const cardEl = content.querySelector(`.note-card[data-note-card="${CSS.escape(focusedNoteCardId)}"]`);
  if (!mainArea || !cardEl) {
    clearFocusedNoteCard({ collapseAutoExpanded: false });
    return;
  }
  const mainRect = mainArea.getBoundingClientRect();
  const bottomNav = document.querySelector(".mobile-bottom-nav");
  const bottomNavH = bottomNav && getComputedStyle(bottomNav).display !== "none"
    ? bottomNav.getBoundingClientRect().height
    : 0;
  const visibleTop = mainRect.top + noteDateStickyTopPx;
  const visibleBottom = mainRect.bottom - bottomNavH;
  const cardRect = cardEl.getBoundingClientRect();
  if (cardRect.bottom <= visibleTop || cardRect.top >= visibleBottom) {
    clearFocusedNoteCard({ collapseAutoExpanded: false });
  }
}

function ensureNoteOutsideFocusDismissBound() {
  if (noteOutsideFocusListenerBound) return;
  noteOutsideFocusListenerBound = true;
  document.addEventListener("click", (event) => {
    if (!focusedNoteCardId || currentView !== "notes" || !NOTE_MOBILE_MQ.matches) return;
    if (event.target?.closest?.(".note-card[data-note-card], #overlay-portal")) return;
    clearFocusedNoteCard({ collapseAutoExpanded: true });
  });
}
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
function updateNoteCardsCollapseBatch(cardEls) {
  const cards = [...(cardEls || [])].filter(Boolean);
  if (!cards.length) return;
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const items = [];
  for (const cardEl of cards) {
    const bodyEl = cardEl.querySelector(".note-card-body");
    const toggleBtn = cardEl.querySelector("[data-note-expand]");
    if (!bodyEl || !toggleBtn) continue;
    items.push({ cardEl, bodyEl, toggleBtn, noteId: cardEl.dataset.noteCard || "" });
  }
  if (!items.length) return;
  // Pass 1 (write): strip existing ellipsis & collapse state in one batch
  for (const item of items) {
    clearNoteCollapseEllipsis(item.cardEl);
    if (item.bodyEl.classList.contains("is-collapsed")) {
      item.bodyEl.classList.remove("is-collapsed");
    }
  }
  // Pass 2 (read): measure line-height once & read all scrollHeights in a single layout pass
  const sharedLineHeight = parseFloat(getComputedStyle(items[0].bodyEl).lineHeight) || (isMobile ? 25.2 : 23.4);
  const maxCollapsedHeight = sharedLineHeight * 6;
  for (const item of items) {
    item.overflows = item.bodyEl.scrollHeight > maxCollapsedHeight + 4;
  }
  // Pass 3 (write): apply collapsed/expanded states in one batch
  const needEllipsis = [];
  for (const item of items) {
    if (!item.overflows) {
      expandedNoteIds.delete(item.noteId);
      item.bodyEl.classList.remove("is-collapsed");
      item.cardEl.classList.remove("has-expand", "is-expanded");
      item.toggleBtn.hidden = true;
      item.toggleBtn.setAttribute("aria-expanded", "false");
      continue;
    }
    const isExpanded = expandedNoteIds.has(item.noteId);
    item.bodyEl.classList.toggle("is-collapsed", !isExpanded);
    item.cardEl.classList.add("has-expand");
    item.cardEl.classList.toggle("is-expanded", isExpanded);
    item.toggleBtn.hidden = false;
    item.toggleBtn.textContent = isExpanded ? "收起" : "展开";
    item.toggleBtn.setAttribute("aria-expanded", String(isExpanded));
    if (isMobile && !isExpanded) needEllipsis.push(item);
  }
  // Pass 4: place mobile 6-dot ellipsis only on collapsed cards
  for (const item of needEllipsis) {
    placeNoteCollapseEllipsis(item.cardEl, item.bodyEl, item.toggleBtn);
  }
}
function updateNoteCardCollapse(cardEl) {
  if (!cardEl) return;
  updateNoteCardsCollapseBatch([cardEl]);
}
function bindNoteCardsList(rootEl) {
  if (!rootEl) return;
  const cards = [...rootEl.querySelectorAll("[data-note-card]")];
  cards.forEach((cardEl) => bindNoteCardEdit(cardEl, { skipCollapse: true }));
  updateNoteCardsCollapseBatch(cards);
}
function noteCard(entry) {
  const bodyHtml = noteDisplayHtml(entry) || esc(entry.title || "");
  const created = entry.createdAt || entry.updatedAt;
  const tagList = entry.tags || [];
  const inlineTags = tagList.length ? `<span class="note-card-tags-inline"><span class="note-card-meta-sep" aria-hidden="true"> · </span>${esc(tagList.join(" · "))}</span>` : "";
  const isC4Focused = NOTE_MOBILE_MQ.matches && focusedNoteCardId === entry.id;
  const kbCount = getLinkedKnowledgeDocsForNote(entry.id).length;
  const kbBtnLabel = "关联知识库";
  return `<div class="note-card-wrap" data-note-wrap="${esc(entry.id)}"><article class="note-card${isC4Focused ? " is-c4-focused" : ""}" data-note-card="${esc(entry.id)}" tabindex="0"><div class="note-card-head"><span class="note-card-meta-mobile"><time class="note-card-time-mobile" title="${esc(formatFullDate(created))}">${esc(noteTimeOnly(created))}</time>${inlineTags}</span><div class="note-menu-wrap"><button type="button" class="note-menu-trigger" data-note-menu-toggle aria-label="小记操作菜单" aria-expanded="false"><span class="note-menu-dots-h">···</span><svg class="note-menu-dots-v" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="12" cy="18.5" r="1.65"/></svg></button></div><div class="note-c4-bar"${isC4Focused ? "" : " hidden"}><div class="note-c4-group"><button type="button" class="note-c4-btn is-primary" data-note-c4="edit">${NOTE_C4_EDIT_SVG}<span>编辑</span></button><button type="button" class="note-c4-btn is-soft" data-note-c4="copy">复制</button><button type="button" class="note-c4-btn is-soft" data-note-c4="to-todo">转待办</button><button type="button" class="note-c4-btn is-kb${kbCount > 0 ? " has-links" : ""}" data-note-c4="kb-link">${esc(kbBtnLabel)}</button></div><button type="button" class="note-c4-close" data-note-c4="close" aria-label="收起操作栏">×</button></div></div><div class="note-card-top"><div class="note-card-body">${bodyHtml}</div></div><div class="note-card-footer"><span class="note-card-tags">${tagList.map((tag) => `<i class="tag">${esc(tag)}</i>`).join("")}</span><button type="button" class="note-card-expand-btn" data-note-expand hidden aria-expanded="false">展开</button><time class="note-card-time-desktop" title="${esc(formatFullDate(created))}">${shortDate(created)}</time></div></article></div>`;
}
function bindNoteCardEdit(cardEl, { skipCollapse = false } = {}) {
  if (!cardEl || cardEl.dataset.noteEditBound) return;
  cardEl.dataset.noteEditBound = "true";
  ensureNoteOutsideFocusDismissBound();
  bindGlobalBrokenImageGuard();
  if (!skipCollapse) updateNoteCardCollapse(cardEl);
  cardEl.addEventListener("contextmenu", (event) => event.preventDefault());
  cardEl.addEventListener("selectstart", (event) => event.preventDefault());
  cardEl.addEventListener("dblclick", (event) => {
    if (NOTE_MOBILE_MQ.matches) return;
    if (event.target.closest(".note-menu-wrap, [data-note-expand], .tz-web-link, [data-todo-check='1'], .note-c4-bar")) return;
    const entry = entries.find((item) => item.id === cardEl.dataset.noteCard);
    if (entry) openEntry(entry);
  });
  cardEl.addEventListener("click", (event) => {
    const checkEl = event.target.closest('[data-todo-check="1"]');
    if (checkEl && cardEl.contains(checkEl)) {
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
      return;
    }
    if (!NOTE_MOBILE_MQ.matches) return;
    if (event.target.closest(".note-menu-wrap, [data-note-expand], .tz-web-link, .note-c4-bar")) return;
    const noteId = cardEl.dataset.noteCard || "";
    const entry = entries.find((item) => item.id === noteId);
    if (!entry) return;
    const now = Date.now();
    if (noteLastTapState.id === noteId && now - noteLastTapState.at < 320) {
      noteLastTapState = { id: "", at: 0 };
      clearFocusedNoteCard({ collapseAutoExpanded: true });
      openEntry(entry);
      return;
    }
    noteLastTapState = { id: noteId, at: now };
    if (focusedNoteCardId === noteId) {
      clearFocusedNoteCard({ collapseAutoExpanded: true });
    } else {
      focusNoteCardC4(cardEl, noteId);
    }
  });
  cardEl.querySelectorAll("[data-note-c4]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const act = btn.dataset.noteC4 || "";
      const noteId = cardEl.dataset.noteCard || "";
      const entry = entries.find((item) => item.id === noteId);
      if (act === "close") {
        clearFocusedNoteCard({ collapseAutoExpanded: true });
        return;
      }
      if (!entry) return;
      if (act === "edit") {
        clearFocusedNoteCard({ collapseAutoExpanded: false });
        openEntry(entry);
      } else if (act === "copy") {
        void copyNoteFullText(noteId);
      } else if (act === "to-todo") {
        clearFocusedNoteCard({ collapseAutoExpanded: false });
        void openNoteActionModal("to-todo", noteId);
      } else if (act === "kb-link") {
        void openNoteKbLinkModal(noteId);
      }
    });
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
    noteAutoExpandedByFocus.delete(noteId);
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
    clearFocusedNoteCard({ collapseAutoExpanded: false });
    const noteId = cardEl.dataset.noteCard || "";
    const entry = entries.find((item) => item.id === noteId);
    if (!entry) return;
    OverlayStore.togglePopover(`note-card-menu:${noteId}`, () => {
      const historyCount = noteHistorySnapshots(entry).length;
      const menu = document.createElement("div");
      menu.className = "todo-dropdown-menu todo-card-popover todo-popover-anim";
      menu.setAttribute("role", "menu");
      menu.innerHTML = `<button type="button" class="todo-dropdown-item" data-note-action="edit" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-item-label">编辑</span></button><button type="button" class="todo-dropdown-item" data-note-action="copy" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-item-label">复制文本</span></button><button type="button" class="todo-dropdown-item" data-note-action="history" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-item-label">查看历史版本</span>${historyCount > 1 ? `<span class="todo-dropdown-item-meta">${historyCount}</span>` : ""}</button><button type="button" class="todo-dropdown-item" data-note-action="to-todo" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-icon">${MOBILE_NAV_SVG_ICONS.todos}</span><span class="todo-dropdown-item-label">转为待办</span></button><button type="button" class="todo-dropdown-item" data-note-action="to-knowledge" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-icon">${MOBILE_NAV_SVG_ICONS.knowledge}</span><span class="todo-dropdown-item-label">关联知识库</span></button><button type="button" class="todo-dropdown-item danger" data-note-action="trash" data-note-id="${esc(entry.id)}" role="menuitem"><span class="todo-dropdown-item-label">移入回收箱</span></button>`;
      menu.querySelectorAll("[data-note-action]").forEach((button) => {
        button.addEventListener("click", (ev) => {
          ev.stopPropagation();
          OverlayStore.closePopover("action");
          const { noteAction, noteId: targetNoteId } = button.dataset;
          if (noteAction === "edit") {
            const targetEntry = entries.find((item) => item.id === targetNoteId);
            if (targetEntry) openEntry(targetEntry);
          } else if (noteAction === "copy") void copyNoteFullText(targetNoteId);
          else if (noteAction === "history") openNoteHistory(targetNoteId);
          else if (noteAction === "trash") void trashNoteById(targetNoteId);
          else if (noteAction === "to-todo") {
            void openNoteActionModal(noteAction, targetNoteId);
          } else if (noteAction === "to-knowledge") {
            void openNoteKbLinkModal(targetNoteId);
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
function copyPlainText(text) {
  const value = String(text || "");
  if (!value) return Promise.resolve(false);
  return (async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch { /* fallback below */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  })();
}
async function copyNoteFullText(noteId) {
  const entry = entries.find((item) => item.id === noteId);
  if (!entry) return;
  const text = notePlainText(entry.content || "", Boolean(entry.data?.richText)) || String(entry.title || "");
  if (!text) { showToast("暂无可复制内容"); return; }
  const copied = await copyPlainText(text);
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
const TODO_PRIORITY_META = Object.freeze({
  0: { label: "无优先级", short: "", color: "" },
  1: { label: "低优先级", short: "低", color: "#5e856d" },
  2: { label: "中优先级", short: "中", color: "#c88757" },
  3: { label: "高优先级", short: "高", color: "#b84a39" }
});
const TODO_CHECK_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.1 8.3l3.1 3.1 6.7-6.8"/></svg>`;
const TODO_DOTS_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="18" cy="12" r="1.65"/></svg>`;
const TODO_CALENDAR_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M16 3v4M8 3v4M3.5 10h17"/></svg>`;
const TODO_CALENDAR_MINI_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M16 3v4M8 3v4M3.5 10h17"/></svg>`;
const TODO_SUBTASK_ICON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12 2.4 2.4 4.8-5"/></svg>`;
const TODO_TAG_ICON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2.5 12.5V3h9.5l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>`;
const TODO_GROUP_MINI_SVG = `<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.6l2 2.4H18a2.5 2.5 0 0 1 2.5 2.5v7.1A2.5 2.5 0 0 1 18 19.5H6a2.5 2.5 0 0 1-2.5-2.5v-9.5z"/></svg>`;
const AI_SPARK_SVG = `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>`;
const AI_UNDO_SVG = `<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`;
const TODO_FLAG_ICON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2.2 4.5L16 13H5"/></svg>`;
const TODO_FLAG_MINI_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2.2 4.5L16 13H5"/></svg>`;
const TODO_SUBMIT_UP_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
const TODO_SUBMIT_CHECK_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const TODO_TRASH_ICON_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 12.5h9l1-12.5"/><path d="M10 11v5M14 11v5"/></svg>`;
const TODO_MULTI_ICON_SVG = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.2 12 2.5 2.5 5.1-5.2"/></svg>`;
const TODO_VIEW_LIST_SVG = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><circle cx="4" cy="5.5" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="14.5" r="1" fill="currentColor" stroke="none"/><path d="M7.5 5.5h8.5M7.5 10h8.5M7.5 14.5h8.5"/></svg>`;
const TODO_VIEW_BOARD_SVG = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.8" y="3.5" width="4" height="13" rx="1.2"/><rect x="8" y="3.5" width="4" height="9" rx="1.2"/><rect x="13.2" y="3.5" width="4" height="11" rx="1.2"/></svg>`;
const TODO_VIEW_CAL_SVG = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.8" y="4.2" width="14.4" height="12.6" rx="2.2"/><path d="M6.5 2.6v3M13.5 2.6v3M2.8 8.2h14.4"/></svg>`;

const TODO_FLAG_SOLID_SVG = `<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M4.5 17.5V3.5h10.2l-2.1 4.2 2.1 4.2H6v5.6H4.5Z"/></svg>`;
const TODO_FLAG_OUTLINE_SVG = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17.5V3.8h9.6l-1.9 3.8 1.9 3.8H5"/></svg>`;
const TODO_FLAG_TOOL_SOLID_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2.2 4.5L16 13H5Z" fill="currentColor"/></svg>`;
const TODO_GROUP_ICON_SVG = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5a2.5 2.5 0 0 1 2.5-2.5h4l2 2.2h6a2.5 2.5 0 0 1 2.5 2.5v7.3a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5V7.5Z"/></svg>`;
const TODO_CHEVRON_MINI_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>`;
const TODO_SEG_CAL_SVG = `<svg viewBox="0 0 20 20" width="14.5" height="14.5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="2.5"/><path d="M7 2.5v3M13 2.5v3M3 8.2h14"/></svg>`;
const TODO_SEG_LIST_SVG = `<svg viewBox="0 0 20 20" width="14.5" height="14.5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6a2 2 0 0 1 2-2h3.4l1.6 1.8H15a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/></svg>`;

function persistTodoActiveTab(tab = todoActiveTab) {
  todoActiveTab = tab === "list" ? "list" : "schedule";
  try { localStorage.setItem(TODO_TAB_KEY, todoActiveTab); } catch {}
}
function persistTodoCollapsedGroups() {
  try { localStorage.setItem(TODO_COLLAPSED_GROUPS_KEY, JSON.stringify([...todoCollapsedGroups])); } catch {}
}
function todoPresetGroupByKey(name) {
  return TODO_PRESET_GROUPS.find((g) => g.key === name) || null;
}
function todoGroupRgb(groupName) {
  const clean = String(groupName || "").trim() || TODO_DEFAULT_GROUP;
  const preset = todoPresetGroupByKey(clean);
  if (preset) return preset.rgb;
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) hash = ((hash << 5) - hash + clean.charCodeAt(i)) | 0;
  return TODO_CUSTOM_GROUP_PALETTE[Math.abs(hash) % TODO_CUSTOM_GROUP_PALETTE.length];
}
function todoTaskGroupName(task) {
  const explicit = String(task?.data?.group || "").trim();
  if (explicit) return explicit;
  const tagNames = todoTaskTagNames(task);
  if (tagNames.length) return tagNames[0];
  const rawTags = Array.isArray(task?.tags) ? task.tags.map((s) => String(s || "").trim()).filter(Boolean) : [];
  if (rawTags.length) return rawTags[0];
  return TODO_DEFAULT_GROUP;
}
function todoAllGroupMeta() {
  const presetNonDefault = TODO_PRESET_GROUPS.filter((g) => !g.isDefault);
  const presetDefault = TODO_PRESET_GROUPS.find((g) => g.isDefault) || { key: TODO_DEFAULT_GROUP, rgb: "150, 156, 150", isDefault: true };
  const known = new Set(TODO_PRESET_GROUPS.map((g) => g.key));
  const extras = [];
  const pushExtra = (rawName) => {
    const clean = String(rawName || "").trim();
    if (!clean || known.has(clean)) return;
    known.add(clean);
    extras.push({ key: clean, rgb: todoGroupRgb(clean), isCustom: true });
  };
  todoAllTags().forEach((tag) => pushExtra(tag.title));
  todoTasks().forEach((task) => {
    if (task.data?.trashedAt) return;
    pushExtra(todoTaskGroupName(task));
  });
  return [...presetNonDefault, ...extras, presetDefault];
}
function todoIsImportant(task) {
  return Number(task?.data?.priority || 0) >= 2;
}
function todoParseYmd(ymd) {
  const parts = String(ymd || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}
function todoAddDaysYmd(ymd, delta) {
  const d = todoParseYmd(ymd);
  d.setDate(d.getDate() + delta);
  return dateKey(d);
}
function todoTodayKey() {
  return dateKey(new Date());
}
function todoRelativeDayTitle(ymd) {
  const today = todoTodayKey();
  if (ymd === today) return "今天";
  if (ymd === todoAddDaysYmd(today, -1)) return "昨天";
  if (ymd === todoAddDaysYmd(today, 1)) return "明天";
  const d = todoParseYmd(ymd);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function todoFormatHHMM(date) {
  if (!date) return "09:00";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function todoEffectiveSchedule(task) {
  if (!task || task.data?.trashedAt) return { inSchedule: false, dateKey: "", timeStr: "", sortMs: 0, source: "none" };
  if (task.data?.inList) return { inSchedule: false, dateKey: "", timeStr: "", sortMs: 0, source: "list" };
  const due = todoDate(todoDueValue(task));
  if (due) {
    const isAuto = task.data?.scheduleKind === "auto";
    return {
      inSchedule: true,
      dateKey: dateKey(due),
      timeStr: todoFormatHHMM(due),
      sortMs: due.getTime(),
      source: isAuto ? "created" : "scheduled"
    };
  }
  const created = todoDate(task.createdAt) || todoDate(task.updatedAt) || new Date();
  return {
    inSchedule: true,
    dateKey: dateKey(created),
    timeStr: todoFormatHHMM(created),
    sortMs: created.getTime(),
    source: "created"
  };
}
function todoSearchMatches(task) {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;
  const subText = (Array.isArray(task.data?.subtasks) ? task.data.subtasks : []).map((s) => s.title || "").join(" ");
  const grp = todoTaskGroupName(task);
  const tagText = todoTaskTagNames(task).join(" ");
  const hay = `${task.title || ""} ${task.content || ""} ${grp} ${tagText} ${subText}`.toLowerCase();
  return hay.includes(q);
}
function todoPastUnfinishedTasks() {
  const today = todoTodayKey();
  return todoTasks()
    .filter((task) => {
      if (task.data?.trashedAt || task.data?.status === "completed" || task.data?.inList) return false;
      const eff = todoEffectiveSchedule(task);
      return eff.inSchedule && eff.dateKey < today;
    })
    .sort((a, b) => {
      const impDiff = Number(todoIsImportant(b)) - Number(todoIsImportant(a));
      if (impDiff) return impDiff;
      return todoEffectiveSchedule(a).sortMs - todoEffectiveSchedule(b).sortMs;
    });
}
function todoScheduleTasksForDate(ymd) {
  return todoTasks()
    .filter((task) => {
      if (task.data?.trashedAt || task.data?.inList) return false;
      const eff = todoEffectiveSchedule(task);
      return eff.inSchedule && eff.dateKey === ymd;
    })
    .map((task) => ({ task, eff: todoEffectiveSchedule(task) }))
    .sort((a, b) => {
      const tDiff = a.eff.timeStr.localeCompare(b.eff.timeStr);
      if (tDiff) return tDiff;
      return a.eff.sortMs - b.eff.sortMs;
    });
}
function todoListTasksForGroup(groupKey, { completed = false } = {}) {
  return todoTasks()
    .filter((task) => {
      if (task.data?.trashedAt || !task.data?.inList) return false;
      const isDone = task.data?.status === "completed";
      if (isDone !== completed) return false;
      return todoTaskGroupName(task) === groupKey;
    })
    .sort((a, b) => {
      if (!completed) {
        const impDiff = Number(todoIsImportant(b)) - Number(todoIsImportant(a));
        if (impDiff) return impDiff;
      }
      return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
    });
}
function todoVisibleListGroupKeys() {
  const keys = [];
  todoAllGroupMeta().forEach((g) => {
    const pending = todoListTasksForGroup(g.key, { completed: false });
    const done = todoShowListDone ? todoListTasksForGroup(g.key, { completed: true }) : [];
    if (pending.length || done.length) keys.push(g.key);
  });
  return keys;
}
function todoVisibleTasksForMultiSelect() {
  if (searchQuery.trim()) {
    return todoTasks().filter((task) => !task.data?.trashedAt && todoSearchMatches(task));
  }
  if (todoActiveTab === "list") {
    return todoTasks().filter((task) => !task.data?.trashedAt && Boolean(task.data?.inList) && (todoShowListDone || task.data?.status !== "completed"));
  }
  const day = todoScheduleTasksForDate(todoSelectedDate).map((x) => x.task);
  const carry = todoSelectedDate === todoTodayKey() && todoCarryOpen ? todoPastUnfinishedTasks() : [];
  return [...carry, ...day];
}

function todoTasks() { return entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "task"); }
function todoLists() { return entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "list" && !entry.data?.trashedAt); }
function todoAllTags() {
  return entries
    .filter((entry) => entry.kind === "todos" && entry.data?.entityType === "tag" && !entry.data?.trashedAt && !entry.data?.mergedIntoTagId)
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.data?.pinned)) - Number(Boolean(a.data?.pinned));
      if (pinDiff) return pinDiff;
      return String(a.title || "").localeCompare(String(b.title || ""), "zh-CN");
    });
}
function todoLabels() { return todoAllTags(); }
function todoTagById(id) {
  if (!id) return null;
  return entries.find((entry) => entry.id === id && entry.kind === "todos" && entry.data?.entityType === "tag" && !entry.data?.trashedAt && !entry.data?.mergedIntoTagId) || null;
}
function todoDate(value) { if (!value) return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function localDateTimeValue(value) { const date = todoDate(value); if (!date) return ""; return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`; }
function todoListName(id) { return id === TODO_INBOX_ID ? "收集箱" : todoListNameCache.get(id) || entries.find((list) => list.id === id && list.data?.entityType === "list")?.title || "收集箱"; }
function todoLabelName(id) { return todoLabelNameCache.get(id) || todoTagById(id)?.title || ""; }
function todoTagName(id) { return todoLabelName(id); }
function todoTaskTagIds(task) {
  if (!task?.data) return [];
  const raw = Array.isArray(task.data.tagIds)
    ? task.data.tagIds
    : (task.data.tagId ? [task.data.tagId] : []);
  const seen = new Set();
  const result = [];
  raw.forEach((id) => {
    const clean = String(id || "").trim();
    if (!clean || seen.has(clean) || !todoLabelName(clean)) return;
    seen.add(clean);
    result.push(clean);
  });
  return result;
}
function todoTaskTagNames(task) {
  return todoTaskTagIds(task).map((id) => todoLabelName(id)).filter(Boolean);
}
function todoDueValue(task) { return task?.data?.dueStart || task?.data?.dueEnd || ""; }
function todoCompletedValue(task) { return task?.data?.completedAt || task?.updatedAt || task?.createdAt || ""; }
function todoIsOverdue(task) {
  if (!task || task.data?.status === "completed") return false;
  const due = todoDate(todoDueValue(task));
  if (!due) return false;
  return due.getTime() < Date.now();
}
function todoDateLabel(value) {
  const date = todoDate(value);
  if (!date) return "未安排";
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}
function todoRelativeTimeLabel(value, { completed = false, withTimeIfNonMidnight = false } = {}) {
  const d = todoDate(value);
  if (!d) return "";
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - dayStart) / 86400000);
  const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  if (completed) {
    if (diffDays === 0) return `今天 ${hhmm}`;
    if (diffDays === 1) return `昨天 ${hhmm}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  const timeSuffix = withTimeIfNonMidnight && hasTime ? ` ${hhmm}` : "";
  if (diffDays === 0) return `今天 ${hhmm}`;
  if (diffDays === 1) return `昨天${timeSuffix}`;
  if (diffDays === -1) return `明天${timeSuffix}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日${timeSuffix}`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日${timeSuffix}`;
}
function todoCompletedGroupMeta(value) {
  const d = todoDate(value);
  if (!d) return { key: "done:unknown", label: "较早完成", order: -1 };
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - dayStart) / 86400000);
  const key = `done:${dateKey(d)}`;
  if (diffDays === 0) return { key, label: "今天完成", order: dayStart };
  if (diffDays === 1) return { key, label: "昨天完成", order: dayStart };
  if (d.getFullYear() === now.getFullYear()) return { key, label: `${d.getMonth() + 1}月${d.getDate()}日完成`, order: dayStart };
  return { key, label: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日完成`, order: dayStart };
}
function todoDateClass(task) { return todoIsOverdue(task) ? " overdue" : ""; }
function todoStatusLabel(status) { return ({ pending: "待完成", completed: "已完成", all: "全部" })[status] || "待完成"; }
function todoSortLabel(sort, status = todoStatusFilter) {
  if (status === "completed") return ({ completedAt: "按完成时间", time: "按完成时间", created: "按创建时间", priority: "按优先级" })[sort] || "按完成时间";
  return ({ time: "按时间", created: "按创建时间", priority: "按优先级", completedAt: "按时间" })[sort] || "按时间";
}
function todoModeIconSvg(mode) {
  if (mode === "board") return TODO_VIEW_BOARD_SVG;
  if (mode === "calendar") return TODO_VIEW_CAL_SVG;
  return TODO_VIEW_LIST_SVG;
}
function todoViewLabel(view) { return ({ all: "全部", active: "未完成", completed: "已完成", today: "今天", tomorrow: "明天", next7: "最近 7 天", overdue: "已过期", trash: "回收站" })[view] || "待办"; }
function trashedTodos() {
  return todoTasks()
    .filter((task) => Boolean(task.data?.trashedAt))
    .sort((a, b) => new Date(b.data.trashedAt) - new Date(a.data.trashedAt));
}
function todoTagUsageCount(tagId) {
  if (!tagId) return 0;
  return todoTasks().filter((task) => !task.data?.trashedAt && todoTaskTagIds(task).includes(tagId)).length;
}
function migrateTodoEntries(list = entries) {
  const now = new Date().toISOString();
  const mutated = [];
  const allTagsRaw = list.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "tag" && !entry.data?.trashedAt && !entry.data?.mergedIntoTagId);
  const canonicalByName = new Map();
  const tagIdRemap = new Map();
  const sortedTags = [...allTagsRaw].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  sortedTags.forEach((tag) => {
    const cleanTitle = String(tag.title || "").trim();
    if (!cleanTitle) return;
    const key = cleanTitle.toLocaleLowerCase();
    const existing = canonicalByName.get(key);
    if (!existing) {
      canonicalByName.set(key, tag);
      if (tag.data?.listId) {
        const nextData = { ...tag.data };
        delete nextData.listId;
        tag.data = nextData;
        tag.updatedAt = now;
        mutated.push(tag);
      }
    } else {
      tagIdRemap.set(tag.id, existing.id);
      tag.data = { ...tag.data, mergedIntoTagId: existing.id, trashedAt: now };
      tag.updatedAt = now;
      mutated.push(tag);
    }
  });

  const listIdToTagId = new Map();
  const allListsRaw = list.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "list" && !entry.data?.trashedAt);
  allListsRaw.forEach((listEntry) => {
    if (listEntry.data?.migratedAt) return;
    const cleanTitle = String(listEntry.title || "").trim();
    if (!cleanTitle || listEntry.id === TODO_INBOX_ID || cleanTitle === "收集箱") {
      listEntry.data = { ...listEntry.data, migratedAt: now };
      listEntry.updatedAt = now;
      mutated.push(listEntry);
      return;
    }
    const key = cleanTitle.toLocaleLowerCase();
    let targetTag = canonicalByName.get(key);
    if (!targetTag) {
      targetTag = {
        id: crypto.randomUUID(),
        kind: "todos",
        title: cleanTitle.slice(0, 40),
        content: "",
        tags: [],
        data: { entityType: "tag", pinned: false },
        createdAt: listEntry.createdAt || now,
        updatedAt: now
      };
      list.push(targetTag);
      canonicalByName.set(key, targetTag);
      mutated.push(targetTag);
    }
    listIdToTagId.set(listEntry.id, targetTag.id);
    listEntry.data = { ...listEntry.data, migratedToTagId: targetTag.id, migratedAt: now };
    listEntry.updatedAt = now;
    mutated.push(listEntry);
  });

  const validTagMap = new Map([...canonicalByName.values()].map((tag) => [tag.id, tag]));
  list.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "task").forEach((task) => {
    const prevData = task.data || {};
    const rawTagIds = Array.isArray(prevData.tagIds) ? [...prevData.tagIds] : [];
    if (prevData.tagId) rawTagIds.push(prevData.tagId);
    if (!prevData.listMigratedAt && prevData.listId && listIdToTagId.has(prevData.listId)) {
      rawTagIds.push(listIdToTagId.get(prevData.listId));
    }
    const seen = new Set();
    const nextTagIds = [];
    rawTagIds.forEach((rawId) => {
      const mapped = tagIdRemap.get(rawId) || rawId;
      const clean = String(mapped || "").trim();
      if (!clean || seen.has(clean) || !validTagMap.has(clean)) return;
      seen.add(clean);
      nextTagIds.push(clean);
    });
    const nextTags = [...new Set(nextTagIds.map((id) => validTagMap.get(id)?.title).filter(Boolean))];
    const fallbackRawTag = Array.isArray(task.tags)
      ? task.tags.map((s) => String(s || "").trim()).find(Boolean) || ""
      : "";
    const resolvedGroup = String(prevData.group || "").trim() || nextTags[0] || fallbackRawTag || TODO_DEFAULT_GROUP;
    const isLegacyBeforeScheduleModel = !prevData.scheduleModelMigratedAt && typeof prevData.inList !== "boolean";
    const nextInList = isLegacyBeforeScheduleModel ? true : Boolean(prevData.inList);
    if (resolvedGroup && !todoPresetGroupByKey(resolvedGroup)) {
      const gKey = resolvedGroup.toLocaleLowerCase();
      if (!canonicalByName.has(gKey)) {
        const autoTag = {
          id: crypto.randomUUID(),
          kind: "todos",
          title: resolvedGroup.slice(0, 40),
          content: "",
          tags: [],
          data: { entityType: "tag", pinned: false },
          createdAt: task.createdAt || now,
          updatedAt: now
        };
        list.push(autoTag);
        canonicalByName.set(gKey, autoTag);
        validTagMap.set(autoTag.id, autoTag);
        mutated.push(autoTag);
      }
    }
    const nextPriority = [0, 1, 2, 3].includes(Number(prevData.priority)) ? Number(prevData.priority) : 0;
    const isCompleted = prevData.status === "completed";
    const nextCompletedAt = isCompleted ? (prevData.completedAt || task.updatedAt || task.createdAt || now) : "";
    const prevTagIdsJson = JSON.stringify(Array.isArray(prevData.tagIds) ? prevData.tagIds : null);
    const prevTagsJson = JSON.stringify(Array.isArray(task.tags) ? task.tags : []);
    const needsUpdate = (
      prevTagIdsJson !== JSON.stringify(nextTagIds)
      || prevTagsJson !== JSON.stringify(nextTags)
      || Number(prevData.priority ?? -1) !== nextPriority
      || (isCompleted && !prevData.completedAt)
      || (!prevData.listMigratedAt)
      || (!prevData.scheduleModelMigratedAt)
      || (typeof prevData.inList !== "boolean")
      || (String(prevData.group || "").trim() !== resolvedGroup)
      || (prevData.tagId || "") !== (nextTagIds[0] || "")
    );
    if (needsUpdate) {
      task.tags = nextTags;
      task.data = {
        ...prevData,
        entityType: "task",
        inList: nextInList,
        group: resolvedGroup,
        tagIds: nextTagIds,
        tagId: nextTagIds[0] || "",
        priority: nextPriority,
        completedAt: nextCompletedAt,
        listMigratedAt: prevData.listMigratedAt || now,
        scheduleModelMigratedAt: prevData.scheduleModelMigratedAt || now
      };
      task.updatedAt = now;
      mutated.push(task);
    }
  });
  return { changed: mutated.length > 0, mutated };
}
function purgeExpiredTrashedTodos() {
  const cutoff = Date.now() - TODO_TRASH_RETENTION_MS;
  const expired = todoTasks().filter((task) => {
    if (!task.data?.trashedAt) return false;
    const ts = new Date(task.data.trashedAt).getTime();
    return Number.isFinite(ts) && ts <= cutoff;
  });
  if (!expired.length) return 0;
  const expiredIds = new Set(expired.map((item) => item.id));
  expiredIds.forEach((id) => {
    clearPendingSync(id);
    todoTrashSelectedIds.delete(id);
    todoSelectedIds.delete(id);
  });
  entries = entries.filter((item) => !expiredIds.has(item.id));
  persistLocal();
  if (cloud && session) {
    expiredIds.forEach((id) => { void deleteRemote(id); });
  }
  return expiredIds.size;
}
function todosScopedByTagAndSearch() {
  const q = searchQuery.trim().toLowerCase();
  return todoTasks().filter((task) => {
    if (task.data?.trashedAt) return false;
    if (todoTagFilterId && !todoTaskTagIds(task).includes(todoTagFilterId)) return false;
    if (q) {
      const subText = (Array.isArray(task.data?.subtasks) ? task.data.subtasks : []).map((s) => s.title || "").join(" ");
      const tagText = todoTaskTagNames(task).join(" ");
      const hay = `${task.title || ""} ${task.content || ""} ${tagText} ${subText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
function sortTodoTasks(tasks, { completedMode = false } = {}) {
  const arr = [...tasks];
  if (completedMode) {
    if (todoSort === "created") return arr.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    if (todoSort === "priority") return arr.sort((a, b) => (Number(b.data?.priority || 0) - Number(a.data?.priority || 0)) || (new Date(todoCompletedValue(b)) - new Date(todoCompletedValue(a))));
    return arr.sort((a, b) => new Date(todoCompletedValue(b) || 0) - new Date(todoCompletedValue(a) || 0));
  }
  if (todoSort === "created") return arr.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  if (todoSort === "priority") {
    return arr.sort((a, b) => {
      const pDiff = Number(b.data?.priority || 0) - Number(a.data?.priority || 0);
      if (pDiff) return pDiff;
      const aDue = todoDate(todoDueValue(a))?.getTime() ?? Infinity;
      const bDue = todoDate(todoDueValue(b))?.getTime() ?? Infinity;
      if (aDue !== bDue) return aDue - bDue;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }
  return arr.sort((a, b) => {
    const aDue = todoDate(todoDueValue(a))?.getTime() ?? Infinity;
    const bDue = todoDate(todoDueValue(b))?.getTime() ?? Infinity;
    if (aDue !== bDue) return aDue - bDue;
    const pDiff = Number(b.data?.priority || 0) - Number(a.data?.priority || 0);
    if (pDiff) return pDiff;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });
}
function todoStatusCounts() {
  const scoped = todosScopedByTagAndSearch();
  const pending = scoped.filter((task) => task.data?.status !== "completed").length;
  const completed = scoped.length - pending;
  return { pending, completed, all: scoped.length };
}
function todosForView() {
  const scoped = todosScopedByTagAndSearch();
  if (todoStatusFilter === "pending") return sortTodoTasks(scoped.filter((t) => t.data?.status !== "completed"));
  if (todoStatusFilter === "completed") return sortTodoTasks(scoped.filter((t) => t.data?.status === "completed"), { completedMode: true });
  return [
    ...sortTodoTasks(scoped.filter((t) => t.data?.status !== "completed")),
    ...sortTodoTasks(scoped.filter((t) => t.data?.status === "completed"), { completedMode: true })
  ];
}
function groupPendingTodos(tasks) {
  const now = new Date();
  const todayKeyStr = dateKey(now);
  const buckets = {
    overdue: { key: "overdue", label: "已过期", cls: "is-overdue", items: [] },
    today: { key: "today", label: "今天", cls: "is-today", items: [] },
    upcoming: { key: "upcoming", label: "即将到来", cls: "is-upcoming", items: [] },
    nodate: { key: "nodate", label: "无日期", cls: "is-nodate", items: [] }
  };
  sortTodoTasks(tasks).forEach((task) => {
    const due = todoDate(todoDueValue(task));
    if (!due) buckets.nodate.items.push(task);
    else if (due.getTime() < Date.now()) buckets.overdue.items.push(task);
    else if (dateKey(due) === todayKeyStr) buckets.today.items.push(task);
    else buckets.upcoming.items.push(task);
  });
  return [buckets.overdue, buckets.today, buckets.upcoming, buckets.nodate].filter((g) => g.items.length > 0);
}
function groupCompletedTodos(tasks) {
  const map = new Map();
  sortTodoTasks(tasks, { completedMode: true }).forEach((task) => {
    const meta = todoCompletedGroupMeta(todoCompletedValue(task));
    let bucket = map.get(meta.key);
    if (!bucket) {
      bucket = { key: meta.key, label: meta.label, cls: "is-completed-group", order: meta.order, items: [] };
      map.set(meta.key, bucket);
    }
    bucket.items.push(task);
  });
  return [...map.values()].sort((a, b) => b.order - a.order);
}
function todoTaskCard(task, { context = "schedule", showCarryActions = false } = {}) {
  const subtasks = Array.isArray(task.data?.subtasks) ? task.data.subtasks : [];
  const isComplete = task.data?.status === "completed";
  const isSelected = todoMultiSelect && todoSelectedIds.has(task.id);
  const isImportant = todoIsImportant(task);
  const isHighlight = todoHighlightTaskId === task.id;
  const groupName = todoTaskGroupName(task);
  const groupRgb = todoGroupRgb(groupName);
  const isDefaultGroup = groupName === TODO_DEFAULT_GROUP;
  const isInList = Boolean(task.data?.inList);
  const effectiveCtx = context === "search" ? (isInList ? "list" : "schedule") : context;
  const useScheduleTint = effectiveCtx === "schedule" || effectiveCtx === "carry";

  const noteText = String(task.content || "").replace(/\s+/g, " ").trim();
  const completedSubCount = subtasks.reduce((n, item) => n + (item.completed ? 1 : 0), 0);
  if (completedSubCount < TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD) {
    todoShowCompletedSubtaskIds.delete(task.id);
  }
  const canCollapseCompleted = completedSubCount >= TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD;
  const hideCompletedSubs = canCollapseCompleted && !todoShowCompletedSubtaskIds.has(task.id);
  const subtaskRowsHtml = subtasks.map((item, index) => {
    if (hideCompletedSubs && item.completed) return "";
    return `<button type="button" class="todo-subtask${item.completed ? " is-complete" : ""}" data-todo-subtask="${esc(task.id)}" data-subtask-index="${index}" aria-pressed="${Boolean(item.completed)}"><i class="todo-subtask-check">${TODO_CHECK_SVG}</i><span>${esc(item.title)}</span></button>`;
  }).join("");
  const subtaskToggleHtml = canCollapseCompleted
    ? `<button type="button" class="todo-subtask-completed-toggle" data-todo-subtask-completed-toggle="${esc(task.id)}" aria-expanded="${!hideCompletedSubs}">${hideCompletedSubs ? `已隐藏 ${completedSubCount} 项已完成 · 展开` : `隐藏已完成 (${completedSubCount})`}</button>`
    : "";
  const subtasksHtml = subtasks.length && !task.data?.trashedAt
    ? `<div class="todo-subtasks">${subtaskRowsHtml}${subtaskToggleHtml}</div>`
    : "";

  const flagBtnHtml = !isComplete
    ? `<button type="button" class="todo-flag-btn${isImportant ? " is-on" : ""}" data-todo-toggle-important="${esc(task.id)}" aria-label="${isImportant ? "取消重要" : "标为重要"}" aria-pressed="${isImportant}" title="${isImportant ? "重要（点击取消）" : "标为重要"}">${isImportant ? TODO_FLAG_SOLID_SVG : TODO_FLAG_OUTLINE_SVG}</button>`
    : "";

  let actionsHtml = "";
  if (showCarryActions) {
    actionsHtml = `<div class="todo-card-actions-inline">
      <button type="button" class="todo-card-act is-primary" data-todo-schedule-today="${esc(task.id)}">今天做</button>
      <button type="button" class="todo-card-act" data-todo-move-list="${esc(task.id)}">回清单</button>
    </div>`;
  } else if (!isComplete) {
    const quickBtn = effectiveCtx === "list"
      ? `<button type="button" class="todo-card-act is-primary" data-todo-schedule-today="${esc(task.id)}">今天做</button>`
      : `<button type="button" class="todo-card-act" data-todo-move-list="${esc(task.id)}">回清单</button>`;
    actionsHtml = `<div class="todo-card-actions-inline">${quickBtn}<button type="button" class="todo-card-menu-btn is-subtle-menu" data-todo-card-menu="${esc(task.id)}" aria-label="更多操作" aria-expanded="false" aria-haspopup="menu">${TODO_DOTS_SVG}</button></div>`;
  } else {
    actionsHtml = `<button type="button" class="todo-card-menu-btn is-subtle-menu" data-todo-card-menu="${esc(task.id)}" aria-label="更多操作" aria-expanded="false" aria-haspopup="menu">${TODO_DOTS_SVG}</button>`;
  }

  const cardClasses = [
    "todo-task",
    isComplete ? "is-complete" : "",
    isSelected ? "is-selected" : "",
    isHighlight ? "is-just-moved" : "",
    isImportant ? "is-important" : "",
    useScheduleTint ? "is-schedule-card" : "is-list-card",
    useScheduleTint && isDefaultGroup ? "is-default-grp" : ""
  ].filter(Boolean).join(" ");
  const styleAttr = useScheduleTint ? ` style="--todo-grp-rgb:${groupRgb}"` : "";

  return `<div class="todo-task-wrap" data-todo-wrap="${esc(task.id)}"><article class="${cardClasses}"${styleAttr} data-todo-task-id="${esc(task.id)}">
    <button type="button" class="todo-select-box${isSelected ? " is-checked" : ""}" data-todo-select-toggle="${esc(task.id)}" aria-label="${isSelected ? "取消选中" : "选中任务"}" tabindex="-1">${TODO_CHECK_SVG}</button>
    <button type="button" class="todo-check" data-todo-complete="${esc(task.id)}" aria-label="${isComplete ? "标为待完成" : "完成任务"}" aria-pressed="${isComplete}">${TODO_CHECK_SVG}</button>
    <div class="todo-task-body">
      <div class="todo-task-title-row">
        <strong>${esc(task.title)}</strong>
        ${flagBtnHtml}
      </div>
      ${noteText ? `<p class="todo-task-note">${esc(noteText)}</p>` : ""}
      ${subtasksHtml}
    </div>
    ${actionsHtml}
  </article></div>`;
}
function renderTodoCalendarMarkup() {
  const today = todoTodayKey();
  const selDate = todoParseYmd(todoSelectedDate);
  const isToday = todoSelectedDate === today;
  const weekLabels = ["一", "二", "三", "四", "五", "六", "日"];
  const cells = [];
  if (todoCalendarExpanded) {
    const y = selDate.getFullYear();
    const m = selDate.getMonth();
    const first = new Date(y, m, 1, 12, 0, 0, 0);
    const startOffset = (first.getDay() + 6) % 7;
    const startDate = new Date(y, m, 1 - startOffset, 12, 0, 0, 0);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;
    for (let i = 0; i < totalCells; i += 1) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      cells.push({ ymd: dateKey(d), day: d.getDate(), otherMonth: d.getMonth() !== m });
    }
  } else {
    const dowMon = (selDate.getDay() + 6) % 7;
    const monday = new Date(selDate);
    monday.setDate(selDate.getDate() - dowMon);
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      cells.push({ ymd: dateKey(d), day: d.getDate(), otherMonth: false });
    }
  }
  return `<section class="todo-cal-card" aria-label="日程日历">
    <div class="todo-cal-head">
      <button type="button" class="todo-cal-month-btn" data-todo-cal-expand aria-expanded="${todoCalendarExpanded}">
        <span>${selDate.getFullYear()}年${selDate.getMonth() + 1}月</span>
        <small>${esc(todoRelativeDayTitle(todoSelectedDate))}</small>
        <svg class="todo-cal-caret" viewBox="0 0 12 12" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M2.4 4.2 6 8l3.6-3.8z"/></svg>
      </button>
      <div class="todo-cal-head-right">
        <button type="button" class="todo-cal-nav-btn" data-todo-cal-step="${todoCalendarExpanded ? -30 : -7}" aria-label="${todoCalendarExpanded ? "上个月" : "上一周"}">‹</button>
        <button type="button" class="todo-cal-today-pill${isToday ? " is-today" : ""}" data-todo-cal-today>${isToday ? "今天" : "回今天"}</button>
        <button type="button" class="todo-cal-nav-btn" data-todo-cal-step="${todoCalendarExpanded ? 30 : 7}" aria-label="${todoCalendarExpanded ? "下个月" : "下一周"}">›</button>
      </div>
    </div>
    <div class="todo-cal-dow-row">${weekLabels.map((w) => `<span class="todo-cal-dow">${w}</span>`).join("")}</div>
    <div class="todo-cal-grid">${cells.map((c) => `<button type="button" class="todo-cal-day${c.ymd === todoSelectedDate ? " is-selected" : ""}${c.ymd === today ? " is-today" : ""}${c.otherMonth ? " is-other-month" : ""}" data-todo-pick-date="${esc(c.ymd)}" aria-pressed="${c.ymd === todoSelectedDate}"><span class="todo-cal-day-num">${c.day}</span></button>`).join("")}</div>
  </section>`;
}
function renderTodoScheduleMarkup() {
  const today = todoTodayKey();
  const isToday = todoSelectedDate === today;
  const items = todoScheduleTasksForDate(todoSelectedDate);
  const pastUnfinished = isToday ? todoPastUnfinishedTasks() : [];
  if (!pastUnfinished.length && todoCarryOpen) todoCarryOpen = false;
  const dayTitle = `${todoRelativeDayTitle(todoSelectedDate)}日程`;

  const carryTriggerHtml = isToday && pastUnfinished.length
    ? `<button type="button" class="todo-carry-trigger${todoCarryOpen ? " is-open" : ""}" data-todo-toggle-carry aria-expanded="${todoCarryOpen}"><span>昨日未完</span><svg class="todo-carry-caret" viewBox="0 0 12 12" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M2.4 4.2 6 8l3.6-3.8z"/></svg></button>`
    : "";

  const carryBoxHtml = isToday && pastUnfinished.length && todoCarryOpen
    ? `<section class="todo-carry-box" aria-label="昨日未完待办"><div class="todo-carry-list">${pastUnfinished.map((task) => todoTaskCard(task, { context: "carry", showCarryActions: true })).join("")}</div></section>`
    : "";

  let bodyHtml = "";
  if (!items.length) {
    bodyHtml = `<div class="todo-empty todo-schedule-empty"><strong>${esc(todoRelativeDayTitle(todoSelectedDate))}暂时没有日程</strong><p>新建待办会自动按建立时间排到这里，也可以去清单里挑一件「今天做」。</p></div>`;
  } else {
    const nowStr = todoFormatHHMM(new Date());
    let nowInserted = false;
    const rows = [];
    items.forEach(({ task, eff }) => {
      if (isToday && !nowInserted && eff.timeStr > nowStr) {
        rows.push(`<div class="todo-now-divider" aria-label="当前时间"><span class="todo-now-pill">${esc(nowStr)}</span><div class="todo-now-line"></div></div>`);
        nowInserted = true;
      }
      const isSoft = eff.source === "created";
      const isDone = task.data?.status === "completed";
      rows.push(`<div class="todo-tl-row">
        <div class="todo-tl-rail">
          <span class="todo-tl-time${isSoft ? " is-soft" : ""}">${esc(eff.timeStr)}</span>
          <i class="todo-tl-node${isDone ? " is-done" : (isSoft ? " is-soft" : "")}" aria-hidden="true"></i>
        </div>
        <div class="todo-tl-card-col">${todoTaskCard(task, { context: "schedule" })}</div>
      </div>`);
    });
    if (isToday && !nowInserted) {
      rows.push(`<div class="todo-now-divider" aria-label="当前时间"><span class="todo-now-pill">${esc(nowStr)}</span><div class="todo-now-line"></div></div>`);
    }
    bodyHtml = `<div class="todo-timeline">${rows.join("")}</div>`;
  }

  return `${renderTodoCalendarMarkup()}
    <div class="todo-day-head">
      <h3 class="todo-day-title">${esc(dayTitle)}</h3>
      ${carryTriggerHtml}
    </div>
    ${carryBoxHtml}
    ${bodyHtml}`;
}
function renderTodoListTabMarkup() {
  const allMeta = todoAllGroupMeta();
  const visibleGroups = [];
  allMeta.forEach((g) => {
    const pending = todoListTasksForGroup(g.key, { completed: false });
    const done = todoShowListDone ? todoListTasksForGroup(g.key, { completed: true }) : [];
    if (pending.length || done.length) {
      visibleGroups.push({ meta: g, pending, done });
    }
  });
  const allCollapsed = visibleGroups.length > 0 && visibleGroups.every((g) => todoCollapsedGroups.has(g.meta.key));

  const headHtml = `<div class="todo-list-head">
    <h3 class="todo-day-title">清单</h3>
    <div class="todo-list-head-actions">
      <button type="button" class="todo-list-ctl-btn${todoShowListDone ? " is-active" : ""}" data-todo-toggle-list-done aria-pressed="${todoShowListDone}">${todoShowListDone ? "隐藏已完成" : "显示已完成"}</button>
      ${visibleGroups.length ? `<button type="button" class="todo-list-ctl-btn" data-todo-toggle-all-groups>${allCollapsed ? "全部展开" : "全部收起"}</button>` : ""}
    </div>
  </div>`;

  if (!visibleGroups.length) {
    return `${headHtml}<div class="todo-empty todo-schedule-empty"><strong>清单里还没有待办</strong><p>不急着做的事可以放进清单按分组收纳，有空时点「今天做」排进日程。</p></div>`;
  }

  const boxesHtml = visibleGroups.map(({ meta, pending, done }) => {
    const isOpen = !todoCollapsedGroups.has(meta.key);
    const pendingHtml = pending.map((task) => todoTaskCard(task, { context: "list" })).join("");
    const doneHtml = done.length
      ? `<div class="todo-group-done-list">${done.map((task) => todoTaskCard(task, { context: "list" })).join("")}</div>`
      : "";
    return `<section class="todo-group-box${isOpen ? " is-open" : ""}" data-todo-group-box="${esc(meta.key)}">
      <button type="button" class="todo-group-box-head" data-todo-toggle-group="${esc(meta.key)}" aria-expanded="${isOpen}">
        <span class="todo-group-box-left">
          <span class="todo-group-color-bar" style="background:rgb(${meta.rgb})" aria-hidden="true"></span>
          <span class="todo-group-box-name">${esc(meta.key)}</span>
          ${meta.isDefault ? `<span class="todo-group-default-badge">默认</span>` : ""}
        </span>
        <svg class="todo-group-chevron" viewBox="0 0 12 12" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M2.4 4.2 6 8l3.6-3.8z"/></svg>
      </button>
      <div class="todo-group-box-body"${isOpen ? "" : " hidden"}>
        ${pendingHtml}
        ${doneHtml}
      </div>
    </section>`;
  }).join("");

  return `${headHtml}<div class="todo-group-accordion">${boxesHtml}</div>`;
}
function renderTodoSearchMarkup() {
  const matched = todoTasks()
    .filter((task) => !task.data?.trashedAt && todoSearchMatches(task))
    .sort((a, b) => {
      const doneDiff = Number(a.data?.status === "completed") - Number(b.data?.status === "completed");
      if (doneDiff) return doneDiff;
      return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
    });
  if (!matched.length) {
    return `<div class="todo-empty todo-empty-search"><span>没有找到与「${esc(searchQuery)}」相关的待办。</span><button type="button" class="button quiet" data-clear-search>清空搜索</button></div>`;
  }
  return `<div class="todo-day-head"><h3 class="todo-day-title">搜索「${esc(searchQuery)}」</h3><button type="button" class="todo-list-ctl-btn" data-clear-search>清空搜索</button></div>
    <div class="todo-group-items">${matched.map((task) => todoTaskCard(task, { context: "search" })).join("")}</div>`;
}
function renderTodoMainContentMarkup() {
  if (searchQuery.trim()) return renderTodoSearchMarkup();
  if (todoActiveTab === "list") return renderTodoListTabMarkup();
  return renderTodoScheduleMarkup();
}
function renderTodoSegMarkup() {
  return `<div class="todo-seg" role="tablist" aria-label="待办视图切换">
    <button type="button" role="tab" class="todo-seg-btn${todoActiveTab === "schedule" ? " active" : ""}" data-todo-tab="schedule" aria-selected="${todoActiveTab === "schedule"}">${TODO_SEG_CAL_SVG}<span>日程</span></button>
    <button type="button" role="tab" class="todo-seg-btn${todoActiveTab === "list" ? " active" : ""}" data-todo-tab="list" aria-selected="${todoActiveTab === "list"}">${TODO_SEG_LIST_SVG}<span>清单</span></button>
  </div>`;
}
function renderTodoBoard() {
  todoLabelNameCache = new Map(entries.filter((entry) => entry.kind === "todos" && entry.data?.entityType === "tag").map((tag) => [tag.id, tag.title]));
  const trashCount = trashedTodos().length;
  const isMobileSelect = todoMultiSelect;
  const selectedCount = todoSelectedIds.size;
  const visibleTasks = todoVisibleTasksForMultiSelect();
  const allVisibleSelected = visibleTasks.length > 0 && visibleTasks.every((t) => todoSelectedIds.has(t.id));
  const quickPlaceholder = todoActiveTab === "list"
    ? "快速记入清单，例如：更换净水器滤芯"
    : "快速记入日程，例如：明天下午3点开会（不填时间自动按建立时间）";
  return `<section class="todo-section todo-page-section${isMobileSelect ? " is-multiselect" : ""}" id="todo">
    <div class="todo-desktop-head">
      <div class="todo-desktop-seg" id="todo-desktop-seg">${renderTodoSegMarkup()}</div>
      <div class="todo-desktop-actions">
        <button type="button" class="button quiet" data-todo-trash-open>回收箱${trashCount ? ` (${trashCount})` : ""}</button>
        <button type="button" class="button quiet" data-todo-tag-manage>分组管理</button>
        <button type="button" class="button primary" data-todo-add>＋ 新建待办</button>
      </div>
    </div>
    <div class="todo-mobile-seg-wrap" id="todo-mobile-seg-wrap">${renderTodoSegMarkup()}</div>
    <form class="todo-quick-form" id="todo-quick-form"><input name="quick" autocomplete="off" placeholder="${quickPlaceholder}" aria-label="快速创建待办"><button class="button primary" type="submit">添加</button></form>
    <div class="todo-select-bar" id="todo-select-bar" ${isMobileSelect ? "" : "hidden"}>
      <span class="todo-select-bar-count" id="todo-select-bar-count">已选 ${selectedCount} 项</span>
      <div class="todo-select-bar-actions">
        <button type="button" class="todo-select-link is-green" data-todo-select-all>${allVisibleSelected ? "取消全选" : "全选"}</button>
        <button type="button" class="todo-select-link" data-todo-select-done>完成</button>
      </div>
    </div>
    <div class="todo-main-content" id="todo-main-content">${renderTodoMainContentMarkup()}</div>
    <div class="todo-batch-bar" id="todo-batch-bar" ${isMobileSelect ? "" : "hidden"}>
      <button type="button" class="todo-batch-btn is-complete" data-todo-batch-complete ${selectedCount ? "" : "disabled"}>标记完成 (${selectedCount})</button>
      <button type="button" class="todo-batch-btn is-trash" data-todo-batch-trash ${selectedCount ? "" : "disabled"}>移入回收箱 (${selectedCount})</button>
    </div>
  </section>`;
}
function parseTodoQuickText(raw) {
  let title = String(raw || "").trim(); if (!title) return { title: "", dueStart: "" };
  const day = title.match(/(今天|明天|后天)/); const offset = day ? ({ 今天: 0, 明天: 1, 后天: 2 })[day[0]] : null; if (day) title = title.replace(day[0], " ");
  const time = title.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2})(?::(\d{2}))?\s*(点|时)(?:\s*(\d{1,2})分?)?/); let hour = null; let minute = 0;
  if (time) { hour = Number(time[2]); minute = Number(time[3] || time[5] || 0); if (["下午", "晚上"].includes(time[1]) && hour < 12) hour += 12; if (["凌晨", "早上", "上午"].includes(time[1]) && hour === 12) hour = 0; title = title.replace(time[0], " "); }
  let dueStart = ""; if (offset !== null || hour !== null) { const date = new Date(); date.setSeconds(0, 0); date.setDate(date.getDate() + (offset ?? 0)); date.setHours(hour ?? 9, minute, 0, 0); dueStart = date.toISOString(); }
  return { title: title.replace(/[，,。\s]+$/g, "").replace(/^[，,。\s]+/g, "").trim() || String(raw).trim(), dueStart };
}
function formatTodoSheetDueChip(iso, allDay = false) {
  if (!iso) return "";
  const dt = todoDate(iso);
  if (!dt) return "";
  const isMidnight = dt.getHours() === 0 && dt.getMinutes() === 0;
  const base = todoRelativeTimeLabel(iso, { completed: false, withTimeIfNonMidnight: !allDay }) || todoDateLabel(iso);
  if ((allDay || isMidnight) && base && !base.includes("全天") && !/\d{2}:\d{2}/.test(base)) {
    return `${base} · 全天`;
  }
  return base;
}
function formatTodoDraftScheduleLabel(scheduleDate, scheduleTime = "", { verbose = false } = {}) {
  const ymd = String(scheduleDate || "").trim();
  if (!ymd) return "";
  const today = todoTodayKey();
  let dayLabel = "";
  if (ymd === today) dayLabel = "今天";
  else if (ymd === todoAddDaysYmd(today, 1)) dayLabel = "明天";
  else if (ymd === todoAddDaysYmd(today, 2)) dayLabel = "后天";
  else if (ymd === todoAddDaysYmd(today, -1)) dayLabel = "昨天";
  else {
    const d = todoParseYmd(ymd);
    dayLabel = d.getFullYear() === new Date().getFullYear()
      ? `${d.getMonth() + 1}月${d.getDate()}日`
      : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  const timeStr = String(scheduleTime || "").trim();
  if (timeStr) return `${dayLabel} ${timeStr}`;
  if (verbose && ymd === today) return "今天（按建立时间）";
  return dayLabel;
}
function findOrCreateGlobalTodoTag(rawTitle) {
  const title = String(rawTitle || "").trim().slice(0, 40);
  if (!title) return { entry: null, created: false };
  const existing = todoAllTags().find((tag) => String(tag.title || "").trim().toLocaleLowerCase() === title.toLocaleLowerCase());
  if (existing) return { entry: existing, created: false };
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    kind: "todos",
    title,
    content: "",
    tags: [],
    data: { entityType: "tag", pinned: false },
    createdAt: now,
    updatedAt: now
  };
  void saveTodoEntry(entry, { renderBoard: false });
  return { entry, created: true };
}
function syncTodoTagChipsDom(container) {
  if (!container || !todoDialogDraft) return;
  const hasSchedule = Boolean(todoDialogDraft.scheduleDate);
  const dueLabel = formatTodoDraftScheduleLabel(todoDialogDraft.scheduleDate, todoDialogDraft.scheduleTime);
  const activeGroup = todoDialogDraft.group || TODO_DEFAULT_GROUP;
  const showGroupChip = activeGroup !== TODO_DEFAULT_GROUP;
  const grpRgb = todoGroupRgb(activeGroup);

  const dueChip = container.querySelector("[data-todo-draft-due-chip]");
  const dueText = container.querySelector("[data-todo-draft-due-text]");
  if (dueChip && dueText) {
    dueText.textContent = dueLabel;
    dueChip.hidden = !dueLabel;
  }
  const groupChip = container.querySelector("[data-todo-draft-group-chip]");
  const groupText = container.querySelector("[data-todo-draft-group-text]");
  const groupDot = container.querySelector("[data-todo-draft-group-dot]");
  if (groupChip && groupText) {
    groupText.textContent = activeGroup;
    if (groupDot) groupDot.style.background = `rgb(${grpRgb})`;
    groupChip.hidden = !showGroupChip;
  }
  const chipsWrap = container.querySelector("#todo-sheet-chips");
  if (chipsWrap) {
    chipsWrap.hidden = !dueLabel && !showGroupChip;
  }

  const dateToolBtn = container.querySelector(".todo-sheet-tool-btn[data-todo-tool='date']");
  if (dateToolBtn) dateToolBtn.classList.toggle("is-active", hasSchedule);
  const groupToolBtn = container.querySelector(".todo-sheet-tool-btn[data-todo-tool='group']");
  if (groupToolBtn) groupToolBtn.classList.toggle("is-active", showGroupChip);
  const prioToolBtn = container.querySelector(".todo-sheet-tool-btn[data-todo-tool='priority']");
  const isImp = Number(todoDialogDraft.priority || 0) >= 2;
  if (prioToolBtn) {
    prioToolBtn.classList.toggle("is-active", isImp);
    prioToolBtn.classList.toggle("is-important", isImp);
    prioToolBtn.innerHTML = isImp ? TODO_FLAG_TOOL_SOLID_SVG : TODO_FLAG_ICON_SVG;
    prioToolBtn.setAttribute("aria-pressed", String(isImp));
    prioToolBtn.setAttribute("aria-label", isImp ? "取消重要" : "标为重要");
  }

  // Desktop picker controls
  const deskDateBtn = container.querySelector("[data-todo-desktop-date-btn]");
  const deskDateLabel = container.querySelector("[data-todo-desktop-date-label]");
  const deskDateClear = container.querySelector("[data-todo-desktop-date-clear]");
  if (deskDateBtn && deskDateLabel) {
    const verboseLabel = formatTodoDraftScheduleLabel(todoDialogDraft.scheduleDate, todoDialogDraft.scheduleTime, { verbose: true });
    deskDateLabel.textContent = verboseLabel || "未设时间（默认进清单）";
    deskDateBtn.classList.toggle("is-set", hasSchedule);
    if (deskDateClear) deskDateClear.hidden = !hasSchedule;
  }
  const deskGrpDot = container.querySelector("[data-todo-desktop-group-dot]");
  const deskGrpLabel = container.querySelector("[data-todo-desktop-group-label]");
  const deskGrpDef = container.querySelector("[data-todo-desktop-group-default]");
  if (deskGrpLabel) {
    deskGrpLabel.textContent = activeGroup;
    if (deskGrpDot) deskGrpDot.style.background = `rgb(${grpRgb})`;
    if (deskGrpDef) deskGrpDef.hidden = activeGroup !== TODO_DEFAULT_GROUP;
  }
}
function renderTodoSheetTagChipsHtml() {
  if (!todoDialogDraft) return "";
  const dueLabel = formatTodoDraftScheduleLabel(todoDialogDraft.scheduleDate, todoDialogDraft.scheduleTime);
  const activeGroup = todoDialogDraft.group || TODO_DEFAULT_GROUP;
  const showGroupChip = activeGroup !== TODO_DEFAULT_GROUP;
  const grpRgb = todoGroupRgb(activeGroup);
  const dueChipHtml = `<span class="todo-sheet-meta-chip is-due" data-todo-draft-due-chip${dueLabel ? "" : " hidden"}><button type="button" class="todo-sheet-meta-chip-main" data-todo-tool="date-chip">${TODO_CALENDAR_MINI_SVG}<span data-todo-draft-due-text>${esc(dueLabel)}</span></button><button type="button" class="todo-sheet-meta-chip-clear" data-todo-draft-due-clear aria-label="清除时间">×</button></span>`;
  const groupChipHtml = `<span class="todo-sheet-meta-chip is-group" data-todo-draft-group-chip${showGroupChip ? "" : " hidden"}><button type="button" class="todo-sheet-meta-chip-main" data-todo-tool="group-chip"><i class="todo-sheet-group-dot" data-todo-draft-group-dot style="background:rgb(${grpRgb})" aria-hidden="true"></i><span data-todo-draft-group-text>${esc(activeGroup)}</span></button><button type="button" class="todo-sheet-meta-chip-clear" data-todo-draft-group-clear aria-label="恢复默认分组">×</button></span>`;
  return `${dueChipHtml}${groupChipHtml}`;
}
function renderTodoSheetSubtasksMetaHtml() {
  if (!todoDialogDraft) return "";
  const total = todoDialogDraft.subtasks.length;
  const completedCount = todoDialogDraft.subtasks.reduce((n, item) => n + (item.completed ? 1 : 0), 0);
  if (!completedCount) return "";
  const hidden = Boolean(todoDialogDraft.hideCompletedSubtasks);
  return `<span class="todo-sheet-subtasks-count">已完成 ${completedCount}/${total}</span><button type="button" class="todo-sheet-subtask-toggle-btn" data-todo-draft-toggle-completed aria-pressed="${hidden}">${hidden ? `显示已完成 (${completedCount})` : "隐藏已完成"}</button>`;
}
function renderTodoSheetSubtasksHtml() {
  if (!todoDialogDraft) return "";
  const hideCompleted = Boolean(todoDialogDraft.hideCompletedSubtasks);
  return todoDialogDraft.subtasks.map((item, idx) => {
    if (hideCompleted && item.completed) return "";
    return `<div class="todo-sheet-subtask-row${item.completed ? " is-complete" : ""}" data-subtask-row-id="${esc(item.id)}">
    <button type="button" class="todo-sheet-subtask-check" data-todo-draft-subtask-toggle="${esc(item.id)}" aria-label="${item.completed ? "取消完成子任务" : "标记子任务完成"}" aria-pressed="${Boolean(item.completed)}">${TODO_CHECK_SVG}</button>
    <input type="text" class="todo-sheet-subtask-input" data-todo-draft-subtask-input="${esc(item.id)}" data-subtask-idx="${idx}" maxlength="160" value="${esc(item.title)}" placeholder="输入子任务…" enterkeyhint="next" autocomplete="off" />
    <button type="button" class="todo-sheet-subtask-remove" data-todo-draft-subtask-remove="${esc(item.id)}" aria-label="移除子任务">×</button>
  </div>`;
  }).join("");
}
function syncTodoSheetSubtasksMetaDom(container) {
  const metaEl = container?.querySelector("#todo-sheet-subtasks-meta");
  if (!metaEl) return;
  const html = renderTodoSheetSubtasksMetaHtml();
  metaEl.innerHTML = html;
  metaEl.hidden = !html;
}
function renderTodoSourceBarHtml(fromNoteId) {
  if (!fromNoteId) return "";
  const meta = getNoteSourceMeta(fromNoteId);
  if (meta.state === "deleted") {
    return `<div class="todo-source-bar is-deleted"><span class="todo-source-icon" aria-hidden="true">✎</span><span class="todo-source-text">原小记已删除</span></div>`;
  }
  const timeText = meta.timeLabel ? ` · ${meta.timeLabel}` : "";
  const statusHint = meta.state === "trashed" ? "（在回收箱）" : "";
  return `<div class="todo-source-bar${meta.state === "trashed" ? " is-trashed" : ""}">
    <div class="todo-source-main">
      <div class="todo-source-title"><span class="todo-source-icon" aria-hidden="true">✎</span><span>来自小记${esc(timeText)}${esc(statusHint)}</span></div>
      ${meta.preview ? `<p class="todo-source-preview">${esc(meta.preview)}</p>` : ""}
    </div>
    <button type="button" class="todo-source-open-btn" data-open-source-note="${esc(fromNoteId)}">查看原文 ↗</button>
  </div>`;
}
function renderTodoSheetFields(fields) {
  if (!fields || !todoDialogDraft) return;
  const isNew = todoDialogDraft.isNew;
  const isImp = Number(todoDialogDraft.priority || 0) >= 2;
  const hasSchedule = Boolean(todoDialogDraft.scheduleDate);
  const activeGroup = todoDialogDraft.group || TODO_DEFAULT_GROUP;
  const showGroupChip = activeGroup !== TODO_DEFAULT_GROUP;
  const metaHtml = renderTodoSheetSubtasksMetaHtml();
  const sourceBarHtml = renderTodoSourceBarHtml(todoDialogDraft.fromNoteId);
  const hideChipsRow = !hasSchedule && !showGroupChip;
  const hasUndo = Boolean(todoDialogDraft.aiUndoSnapshot);
  const undoLabel = todoDialogDraft.aiUndoLabel || "✦ AI 已整理";
  fields.innerHTML = `<div class="todo-sheet-body">
    <div class="ai-inline-bar" id="todo-ai-undo-bar"${hasUndo ? "" : " hidden"}>
      <span class="ai-inline-bar-status" id="todo-ai-undo-status">${esc(undoLabel)}</span>
      <div class="ai-inline-bar-actions">
        <button type="button" class="ai-ghost-link" data-todo-tool="ai-undo">${AI_UNDO_SVG}<span>撤销</span></button>
      </div>
    </div>
    ${sourceBarHtml}
    <input type="text" name="title" class="todo-sheet-title-input" maxlength="120" value="${esc(todoDialogDraft.title)}" placeholder="要完成什么？" autocomplete="off" enterkeyhint="done" />
    <textarea name="content" class="todo-sheet-note-input" rows="1" maxlength="4000" placeholder="简介 / 补充说明（可选）">${esc(todoDialogDraft.content)}</textarea>
    <div class="todo-sheet-subtasks" id="todo-sheet-subtasks">
      <div class="todo-sheet-subtasks-meta" id="todo-sheet-subtasks-meta"${metaHtml ? "" : " hidden"}>${metaHtml}</div>
      <div class="todo-sheet-subtasks-list" id="todo-sheet-subtasks-list">${renderTodoSheetSubtasksHtml()}</div>
      <div class="todo-sheet-subtask-add-row">
        <span class="todo-sheet-subtask-check is-ghost" aria-hidden="true"></span>
        <input type="text" class="todo-sheet-subtask-add-input" data-todo-draft-subtask-new maxlength="160" placeholder="＋ 添加子任务" autocomplete="off" enterkeyhint="next" aria-label="添加子任务" />
      </div>
    </div>
    <div class="todo-sheet-chips" id="todo-sheet-chips"${hideChipsRow ? " hidden" : ""}>${renderTodoSheetTagChipsHtml()}</div>
    <div class="todo-sheet-toolbar">
      <div class="todo-sheet-tools">
        <button type="button" class="todo-sheet-tool-btn${hasSchedule ? " is-active" : ""}" data-todo-tool="date" aria-label="选择日期时间" title="日期时间（有时间进日程，无时间进清单）">${TODO_CALENDAR_SVG}</button>
        <button type="button" class="todo-sheet-tool-btn${showGroupChip ? " is-active" : ""}" data-todo-tool="group" aria-label="选择清单分组" title="清单分组">${TODO_GROUP_ICON_SVG}</button>
        <button type="button" class="todo-sheet-tool-btn${isImp ? " is-active is-important" : ""}" data-todo-tool="priority" aria-label="${isImp ? "取消重要" : "标为重要"}" aria-pressed="${isImp}" title="标为重要">${isImp ? TODO_FLAG_TOOL_SOLID_SVG : TODO_FLAG_ICON_SVG}</button>
        ${!isNew ? `<button type="button" class="todo-sheet-tool-btn is-danger" data-todo-tool="trash" aria-label="移入回收箱" title="移入回收箱">${TODO_TRASH_ICON_SVG}</button>` : ""}
      </div>
      <div class="todo-sheet-toolbar-right">
        <button type="button" class="ai-organize-btn${todoDialogDraft.aiBusy ? " is-busy" : ""}" data-todo-tool="ai" aria-label="AI 整理待办" title="AI 自动梳理标题、时间与子任务">${AI_SPARK_SVG}<span class="ai-organize-btn-label">${todoDialogDraft.aiBusy ? "整理中…" : "AI 整理"}</span></button>
        <button type="submit" class="todo-sheet-submit-btn" aria-label="${isNew ? "创建待办" : "保存修改"}" title="${isNew ? "创建待办" : "保存修改"}">${isNew ? TODO_SUBMIT_UP_SVG : TODO_SUBMIT_CHECK_SVG}</button>
      </div>
    </div>
  </div>`;
  const noteArea = fields.querySelector(".todo-sheet-note-input");
  if (noteArea) autoGrowTodoTextarea(noteArea);
  syncTodoTagChipsDom(fields);
}
function autoGrowTodoTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(130, Math.max(24, el.scrollHeight))}px`;
}
function renderTodoDesktopFields(fields) {
  if (!fields || !todoDialogDraft) return;
  const activeGroup = todoDialogDraft.group || TODO_DEFAULT_GROUP;
  const grpRgb = todoGroupRgb(activeGroup);
  const isImp = Number(todoDialogDraft.priority || 0) >= 2;
  const hasSchedule = Boolean(todoDialogDraft.scheduleDate);
  const dateLabel = formatTodoDraftScheduleLabel(todoDialogDraft.scheduleDate, todoDialogDraft.scheduleTime, { verbose: true }) || "未设时间（默认进清单）";
  const sourceBarHtml = renderTodoSourceBarHtml(todoDialogDraft.fromNoteId);
  const hasUndo = Boolean(todoDialogDraft.aiUndoSnapshot);
  const undoLabel = todoDialogDraft.aiUndoLabel || "✦ AI 已整理";
  fields.innerHTML = `<div class="ai-inline-bar" id="todo-ai-undo-bar"${hasUndo ? "" : " hidden"}>
      <span class="ai-inline-bar-status" id="todo-ai-undo-status">${esc(undoLabel)}</span>
      <div class="ai-inline-bar-actions"><button type="button" class="ai-ghost-link" data-todo-tool="ai-undo">${AI_UNDO_SVG}<span>撤销</span></button></div>
    </div>
    ${sourceBarHtml}<div class="todo-desktop-title-row"><label class="field" style="flex:1;min-width:0;"><span>待办内容</span><input name="title" required maxlength="120" value="${esc(todoDialogDraft.title)}" placeholder="要完成什么？" /></label><button type="button" class="ai-organize-btn${todoDialogDraft.aiBusy ? " is-busy" : ""}" data-todo-tool="ai">${AI_SPARK_SVG}<span class="ai-organize-btn-label">${todoDialogDraft.aiBusy ? "整理中…" : "AI 整理"}</span></button></div>
    <label class="field"><span>补充说明</span><textarea name="content" rows="3" maxlength="4000" placeholder="补充说明（可选）">${esc(todoDialogDraft.content)}</textarea></label>
    <div class="todo-form-inline todo-desktop-picker-row">
      <div class="field">
        <span>日期时间 <small>有时间进日程，无时间进清单</small></span>
        <div class="todo-desktop-picker-box">
          <button type="button" class="todo-desktop-picker-btn${hasSchedule ? " is-set" : ""}" data-todo-tool="date" data-todo-desktop-date-btn>
            <span class="todo-desktop-picker-main">${TODO_CALENDAR_MINI_SVG}<span data-todo-desktop-date-label>${esc(dateLabel)}</span></span>
            <span class="todo-desktop-picker-caret">${TODO_CHEVRON_MINI_SVG}</span>
          </button>
          <button type="button" class="todo-desktop-picker-clear" data-todo-draft-due-clear data-todo-desktop-date-clear aria-label="清除时间（放入清单）" title="清除时间（放入清单）"${hasSchedule ? "" : " hidden"}>×</button>
        </div>
      </div>
      <div class="field">
        <span>清单分组</span>
        <div class="todo-desktop-picker-box">
          <button type="button" class="todo-desktop-picker-btn is-set" data-todo-tool="group">
            <span class="todo-desktop-picker-main"><i class="todo-sheet-group-dot" data-todo-desktop-group-dot style="background:rgb(${grpRgb})" aria-hidden="true"></i><span data-todo-desktop-group-label>${esc(activeGroup)}</span><span class="todo-group-default-badge" data-todo-desktop-group-default${activeGroup === TODO_DEFAULT_GROUP ? "" : " hidden"}>默认</span></span>
            <span class="todo-desktop-picker-caret">${TODO_CHEVRON_MINI_SVG}</span>
          </button>
        </div>
      </div>
    </div>
    <div class="todo-form-inline">
      <label class="field"><span>重要程度</span><select name="priority"><option value="0"${!isImp ? " selected" : ""}>普通</option><option value="3"${isImp ? " selected" : ""}>重要（小旗标）</option></select></label>
      <label class="field"><span>提醒时间 <small>可选</small></span><input name="remindAt" type="datetime-local" value="${esc(localDateTimeValue(todoDialogDraft.remindAt))}" /></label>
    </div>
    <div class="field"><span>子任务</span><div class="todo-sheet-subtasks is-desktop" id="todo-sheet-subtasks"><div class="todo-sheet-subtasks-meta" id="todo-sheet-subtasks-meta"${renderTodoSheetSubtasksMetaHtml() ? "" : " hidden"}>${renderTodoSheetSubtasksMetaHtml()}</div><div class="todo-sheet-subtasks-list" id="todo-sheet-subtasks-list">${renderTodoSheetSubtasksHtml()}</div><div class="todo-sheet-subtask-add-row"><span class="todo-sheet-subtask-check is-ghost" aria-hidden="true"></span><input type="text" class="todo-sheet-subtask-add-input" data-todo-draft-subtask-new maxlength="160" placeholder="＋ 添加子任务（回车连续新增）" autocomplete="off" /></div></div></div>`;
  enhanceNativeSelect(fields.querySelector('select[name="priority"]'), { title: "重要程度" });
}
function openTodoDialog(action = "task", id = "", options = {}) {
  todoDialogAction = "task";
  todoDialogId = id;
  todoDialogSubmitted = false;
  const record = id ? entries.find((entry) => entry.id === id && entry.kind === "todos" && entry.data?.entityType === "task") : null;
  const fields = document.querySelector("#todo-form-fields");
  const modalBackdrop = document.querySelector("#todo-modal");
  if (!fields || !modalBackdrop) return;
  const isMobileTodo = window.matchMedia("(max-width: 760px)").matches;
  modalBackdrop.classList.toggle("todo-sheet-mode", isMobileTodo);
  modalBackdrop.classList.toggle("todo-mobile-sheet", isMobileTodo);

  const voiceRaw = !record && options?.initialVoiceText ? String(options.initialVoiceText).trim() : "";
  const voiceLines = voiceRaw ? voiceRaw.split(/\n+/).map((s) => s.trim()).filter(Boolean) : [];
  const voiceTitle = voiceLines.length ? voiceLines[0].slice(0, 120).replace(/[\uD800-\uDBFF]$/, "") : "";
  const voiceNote = voiceRaw && (voiceLines.length > 1 || voiceLines[0].length > 120)
    ? voiceRaw.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, "")
    : "";
  const voiceDate = voiceRaw ? detectNoteDateSuggestion(voiceRaw) : null;

  let initialScheduleDate = "";
  let initialScheduleTime = "";
  const originalWasInList = Boolean(record?.data?.inList);
  const originalDueStart = record?.data?.dueStart || "";
  const originalScheduleKind = record?.data?.scheduleKind || "";

  if (record) {
    if (!record.data?.inList) {
      const eff = todoEffectiveSchedule(record);
      initialScheduleDate = eff.dateKey || todoTodayKey();
      initialScheduleTime = eff.source === "scheduled" ? eff.timeStr : "";
    }
  } else if (voiceDate?.iso) {
    const vd = todoDate(voiceDate.iso);
    if (vd) {
      initialScheduleDate = dateKey(vd);
      initialScheduleTime = todoFormatHHMM(vd);
    }
  } else if (todoActiveTab !== "list") {
    initialScheduleDate = todoSelectedDate || todoTodayKey();
    initialScheduleTime = "";
  }

  const initialGroup = record ? todoTaskGroupName(record) : TODO_DEFAULT_GROUP;
  const initialTagIds = record ? [...todoTaskTagIds(record)] : [];
  const initialSubtasks = record && Array.isArray(record.data?.subtasks)
    ? record.data.subtasks.map((item) => ({
        id: item.id || crypto.randomUUID(),
        title: String(item.title || ""),
        completed: Boolean(item.completed)
      }))
    : [];
  todoDialogDraft = {
    isNew: !record,
    id: record?.id || "",
    title: record?.title || voiceTitle || "",
    content: record?.content || voiceNote || "",
    scheduleDate: initialScheduleDate,
    scheduleTime: initialScheduleTime,
    originalDateKey: initialScheduleDate,
    originalTimeStr: initialScheduleTime,
    originalDueStart,
    originalScheduleKind,
    originalWasInList,
    group: initialGroup,
    allDay: Boolean(record?.data?.allDay),
    dueEnd: record?.data?.dueEnd || "",
    remindAt: record?.data?.remindAt || "",
    priority: todoIsImportant(record) ? 3 : 0,
    tagIds: initialTagIds,
    subtasks: initialSubtasks,
    hideCompletedSubtasks: initialSubtasks.filter((item) => item.completed).length >= TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD,
    forceShowCompletedSubtasks: false,
    status: record?.data?.status || "pending",
    fromNoteId: record?.data?.fromNoteId || "",
    aiBusy: false,
    aiUndoSnapshot: null,
    aiUndoLabel: ""
  };

  const titleEl = document.querySelector("#todo-modal-title");
  if (titleEl) titleEl.textContent = record ? "编辑待办" : "新建待办";
  if (isMobileTodo) renderTodoSheetFields(fields);
  else renderTodoDesktopFields(fields);

  const shouldAutoFocus = !isMobileTodo || !record || Boolean(options?.autoFocus);
  showModal("todo-modal", { expectKeyboard: shouldAutoFocus });
  if (isMobileTodo) {
    refreshMobileSheetImeMetrics("todo-modal");
  }
  if (voiceDate?.label) {
    showToast(`已自动识别时间：${voiceDate.label}`);
  }
  const focusInput = fields.querySelector('input[name="title"]');
  if (focusInput && shouldAutoFocus) {
    focusInput.focus({ preventScroll: true });
    if (typeof focusInput.setSelectionRange === "function" && focusInput.value) {
      const len = focusInput.value.length;
      focusInput.setSelectionRange(len, len);
    }
    setTimeout(() => {
      if (document.activeElement !== focusInput && !modalBackdrop.hidden) {
        focusInput.focus({ preventScroll: true });
      }
    }, 60);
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
  else updateCounts();
  void saveRemote(entry);
  return Promise.resolve(true);
}
function closeTodoViewMenu() {
  OverlayStore.closePopoverIf("todo-view-menu");
}
function syncTodoDesktopSummary() {
  const trashBtn = document.querySelector("[data-todo-trash-open]");
  if (trashBtn) {
    const tc = trashedTodos().length;
    trashBtn.textContent = `回收箱${tc ? ` (${tc})` : ""}`;
  }
  const quickInput = document.querySelector('#todo-quick-form input[name="quick"]');
  if (quickInput) {
    quickInput.placeholder = todoActiveTab === "list"
      ? "快速记入清单，例如：更换净水器滤芯"
      : "快速记入日程，例如：明天下午3点开会（不填时间自动按建立时间）";
  }
  updateCounts();
}
function updateTodoHeaderChrome() {
  const isTodos = currentView === "todos";
  document.body.classList.toggle("todos-view", isTodos);
  document.body.classList.toggle("todo-header-tag-mode", false);
  const titleBtn = document.getElementById("mobile-todo-tag-title-btn");
  if (titleBtn) titleBtn.hidden = true;
}
function bindTodoSegClicks(scope) {
  scope?.querySelectorAll("[data-todo-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.todoTab === "list" ? "list" : "schedule";
      if (next !== todoActiveTab) {
        persistTodoActiveTab(next);
        refreshTodoListRegion();
      }
    });
  });
}
function refreshTodoListRegion() {
  const mainEl = document.getElementById("todo-main-content");
  if (mainEl) {
    mainEl.innerHTML = renderTodoMainContentMarkup();
    bindTodoListInteractions(mainEl);
  }
  const desktopSeg = document.getElementById("todo-desktop-seg");
  if (desktopSeg) {
    desktopSeg.innerHTML = renderTodoSegMarkup();
    bindTodoSegClicks(desktopSeg);
  }
  const mobileSeg = document.getElementById("todo-mobile-seg-wrap");
  if (mobileSeg) {
    mobileSeg.innerHTML = renderTodoSegMarkup();
    bindTodoSegClicks(mobileSeg);
  }
  syncTodoDesktopSummary();
  syncTodoMultiSelectChrome();
  updateTodoHeaderChrome();
}
function setNoteHideTagBar(next) {
  noteHideTagBar = Boolean(next);
  persistTodoFlag(NOTE_HIDE_TAG_BAR_KEY, noteHideTagBar);
  document.body.classList.toggle("note-hide-tag-bar", currentView === "notes" && noteHideTagBar);
  const wrap = document.getElementById("notes-tag-bar-collapse");
  if (wrap) wrap.classList.toggle("is-collapsed", noteHideTagBar);
  syncNotesStickyOffsets();
  scheduleNotesStickyUpdate();
  setTimeout(() => {
    syncNotesStickyOffsets();
    updateNotesStickyState();
  }, 240);
}
function setNoteHideTime(next) {
  noteHideTime = Boolean(next);
  persistTodoFlag(NOTE_HIDE_TIME_KEY, noteHideTime);
  document.body.classList.toggle("note-hide-time", currentView === "notes" && noteHideTime);
}
function animateCollapseNoteCard(noteId) {
  const wrap = content.querySelector(`.note-card-wrap[data-note-wrap="${CSS.escape(noteId)}"]`);
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!wrap || prefersReduced) return Promise.resolve();
  return new Promise((resolve) => {
    wrap.style.maxHeight = `${wrap.offsetHeight}px`;
    void wrap.offsetHeight;
    wrap.classList.add("is-collapsing");
    wrap.style.maxHeight = "0px";
    setTimeout(resolve, 245);
  });
}
function removeEmptyNoteGroupDom(wrapEl) {
  if (!wrapEl) return;
  const group = wrapEl.closest(".notes-date-group");
  const removedKey = group?.dataset.noteDateGroup || "";
  wrapEl.remove();
  if (group && !group.querySelector(".note-card-wrap")) {
    group.remove();
    if (removedKey) {
      activeNoteDateGroups = activeNoteDateGroups.filter((g) => g.key !== removedKey);
    }
  } else if (removedKey) {
    const remainingCount = group.querySelectorAll(".note-card-wrap").length;
    const item = activeNoteDateGroups.find((g) => g.key === removedKey);
    if (item) item.count = remainingCount;
  }
  const listEl = content.querySelector(".notes-list");
  if (listEl && !listEl.querySelector(".note-card-wrap")) {
    listEl.innerHTML = renderNotesListMarkup(filtered("notes"));
  }
}
async function trashNoteById(noteId) {
  const entry = entries.find((item) => item.id === noteId && item.kind === "notes" && !item.data?.trashedAt);
  if (!entry) return false;
  activeModalNoteState = null;
  const now = new Date().toISOString();
  entry.data = { ...(entry.data || {}), trashedAt: now };
  entry.updatedAt = now;
  if (currentView === "notes") {
    await animateCollapseNoteCard(noteId);
  }
  persistLocal();
  syncNoteDraftsSnapshot();
  if (currentView === "notes") {
    const wrap = content.querySelector(`.note-card-wrap[data-note-wrap="${CSS.escape(noteId)}"]`);
    removeEmptyNoteGroupDom(wrap);
    updateCounts();
    renderMobileTopbarMenu();
    setupNotesStickyTracking();
  } else {
    render();
  }
  showToast("已移入回收箱");
  if (cloud && session) {
    markPendingSync(entry.id);
    void saveRemote(entry);
  }
  return true;
}
function setTodoHideTagBar(next) {
  todoHideTagBar = Boolean(next);
  persistTodoFlag(TODO_HIDE_TAG_BAR_KEY, todoHideTagBar);
  const wrap = document.getElementById("todo-tag-bar-collapse");
  if (wrap) wrap.classList.toggle("is-collapsed", todoHideTagBar);
  updateTodoHeaderChrome();
}
function setTodoHideFilterBar(next) {
  todoHideFilterBar = Boolean(next);
  persistTodoFlag(TODO_HIDE_FILTER_BAR_KEY, todoHideFilterBar);
  const wrap = document.getElementById("todo-filter-bar-collapse");
  if (wrap) wrap.classList.toggle("is-collapsed", todoHideFilterBar);
  // 防呆保护：隐藏筛选与排序时，若不在默认「待完成」视图，自动切回待完成
  if (todoHideFilterBar && todoStatusFilter !== "pending") {
    todoStatusFilter = "pending";
    persistTodoStatusFilter("pending");
    refreshTodoListRegion();
    showToast("已切回待完成视图");
  }
}
function cancelTodoAutoComplete(taskId) {
  const timer = todoAutoCompleteTimers.get(taskId);
  if (timer) {
    clearTimeout(timer);
    todoAutoCompleteTimers.delete(taskId);
  }
}
function animateCollapseTodoCard(taskId) {
  const wrap = document.querySelector(`#todo .todo-task-wrap[data-todo-wrap="${CSS.escape(taskId)}"]`);
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!wrap || prefersReduced) return Promise.resolve();
  return new Promise((resolve) => {
    wrap.style.maxHeight = `${wrap.offsetHeight}px`;
    void wrap.offsetHeight;
    wrap.classList.add("is-collapsing");
    wrap.style.maxHeight = "0px";
    setTimeout(resolve, 245);
  });
}
function pulseCheckboxEl(el) {
  if (!el) return;
  el.classList.remove("is-just-checked");
  void el.offsetWidth;
  el.classList.add("is-just-checked");
  setTimeout(() => el.classList.remove("is-just-checked"), 260);
}
function removeEmptyTodoGroupDom(wrapEl) {
  if (!wrapEl) return;
  const group = wrapEl.closest(".todo-group");
  wrapEl.remove();
  if (group && !group.querySelector(".todo-task-wrap")) {
    group.remove();
  }
  const container = document.querySelector("#todo .todo-groups");
  if (container && !container.querySelector(".todo-group")) {
    container.innerHTML = renderTodoMainContentMarkup().replace(/^<div class="todo-groups">|<\/div>$/g, "");
  }
}
async function toggleTodoImportant(taskId) {
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task) return;
  const nextImp = !todoIsImportant(task);
  const now = new Date().toISOString();
  task.data = { ...task.data, priority: nextImp ? 3 : 0 };
  task.updatedAt = now;
  await saveTodoEntry(task, { renderBoard: false });
  refreshTodoListRegion();
  showToast(nextImp ? "已标为重要" : "已取消重要");
}
async function moveTodoToList(taskId) {
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task) return;
  cancelTodoAutoComplete(taskId);
  const groupName = todoTaskGroupName(task);
  const now = new Date().toISOString();
  task.data = {
    ...task.data,
    inList: true,
    group: groupName,
    dueStart: "",
    dueEnd: "",
    scheduleKind: ""
  };
  task.updatedAt = now;
  await animateCollapseTodoCard(taskId);
  await saveTodoEntry(task, { renderBoard: false });
  refreshTodoListRegion();
  showToast(`已回清单「${groupName}」`);
}
async function scheduleTodoForToday(taskId) {
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task) return;
  cancelTodoAutoComplete(taskId);
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const wasInList = Boolean(task.data?.inList);
  task.data = {
    ...task.data,
    inList: false,
    group: todoTaskGroupName(task),
    dueStart: nowIso,
    dueEnd: "",
    scheduleKind: "auto"
  };
  task.updatedAt = nowIso;
  if (wasInList) {
    await animateCollapseTodoCard(taskId);
  }
  todoHighlightTaskId = task.id;
  await saveTodoEntry(task, { renderBoard: false });
  if (!wasInList) {
    todoSelectedDate = todoTodayKey();
  }
  refreshTodoListRegion();
  showToast("已排入今天日程");
  setTimeout(() => {
    if (todoHighlightTaskId === task.id) {
      todoHighlightTaskId = "";
      document.querySelector(`#todo .todo-task[data-todo-task-id="${CSS.escape(task.id)}"]`)?.classList.remove("is-just-moved");
    }
  }, 1600);
}
async function handleTodoParentToggle(taskId) {
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task) return;
  cancelTodoAutoComplete(taskId);
  const nextComplete = task.data?.status !== "completed";
  const now = new Date().toISOString();
  // 规则 3 & 4：仅修改总待办 status 与 completedAt，严禁修改子待办原始 completed 布尔值
  task.data = {
    ...task.data,
    status: nextComplete ? "completed" : "pending",
    completedAt: nextComplete ? now : ""
  };
  task.updatedAt = now;
  await saveTodoEntry(task, { renderBoard: false });

  const card = document.querySelector(`#todo .todo-task[data-todo-task-id="${CSS.escape(taskId)}"]`);
  const wrap = card?.closest(".todo-task-wrap");
  if (card) {
    card.classList.toggle("is-complete", nextComplete);
    const btn = card.querySelector("[data-todo-complete]");
    if (btn) {
      btn.setAttribute("aria-pressed", String(nextComplete));
      btn.setAttribute("aria-label", nextComplete ? "标为待完成" : "完成任务");
      pulseCheckboxEl(btn);
    }
  }
  const inCarryBox = Boolean(card?.closest(".todo-carry-box"));
  const leavesListView = !searchQuery.trim() && (
    (todoActiveTab === "list" && !todoShowListDone && nextComplete)
    || (inCarryBox && nextComplete)
  );
  if (leavesListView && wrap) {
    await new Promise((r) => setTimeout(r, 140));
    await animateCollapseTodoCard(taskId);
    refreshTodoListRegion();
  } else {
    refreshTodoListRegion();
  }
}
async function handleTodoSubtaskToggle(taskId, index, btnEl) {
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task || !Array.isArray(task.data?.subtasks) || !task.data.subtasks[index]) return;
  const now = new Date().toISOString();
  const subtasks = task.data.subtasks.map((item) => ({ ...item }));
  const parentWasCompleted = task.data?.status === "completed";

  if (parentWasCompleted) {
    // 规则 2：撤销任意一条子待办 -> 总待办立即撤销回待完成
    cancelTodoAutoComplete(taskId);
    subtasks[index].completed = false;
    task.data = { ...task.data, status: "pending", completedAt: "", subtasks };
    task.updatedAt = now;
    await saveTodoEntry(task, { renderBoard: false });
    const card = btnEl?.closest(".todo-task") || document.querySelector(`#todo .todo-task[data-todo-task-id="${CSS.escape(taskId)}"]`);
    if (btnEl) {
      btnEl.classList.remove("is-complete");
      btnEl.setAttribute("aria-pressed", "false");
    }
    if (card) card.classList.remove("is-complete");
    refreshTodoListRegion();
    return;
  }

  // 待完成状态下切换子待办
  const nextSubDone = !subtasks[index].completed;
  subtasks[index].completed = nextSubDone;
  task.data = { ...task.data, subtasks };
  task.updatedAt = now;
  await saveTodoEntry(task, { renderBoard: false });

  const nextCompletedCount = subtasks.reduce((n, item) => n + (item.completed ? 1 : 0), 0);
  if (nextCompletedCount < TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD) {
    todoShowCompletedSubtaskIds.delete(taskId);
  }
  refreshTodoListRegion();
  const nextBtn = document.querySelector(`#todo [data-todo-subtask="${CSS.escape(taskId)}"][data-subtask-index="${index}"]`);
  if (nextSubDone && nextBtn) pulseCheckboxEl(nextBtn.querySelector(".todo-subtask-check"));

  // 规则 1：子待办全部勾满 -> 350ms 缓冲后自动完成总待办；缓冲期内取消则中止
  const allDone = subtasks.length > 0 && subtasks.every((item) => Boolean(item.completed));
  if (allDone) {
    cancelTodoAutoComplete(taskId);
    const timer = setTimeout(async () => {
      todoAutoCompleteTimers.delete(taskId);
      const latest = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
      if (!latest || latest.data?.status === "completed") return;
      const latestSubs = Array.isArray(latest.data?.subtasks) ? latest.data.subtasks : [];
      if (!latestSubs.length || !latestSubs.every((item) => Boolean(item.completed))) return;
      const doneAt = new Date().toISOString();
      latest.data = { ...latest.data, status: "completed", completedAt: doneAt };
      latest.updatedAt = doneAt;
      await saveTodoEntry(latest, { renderBoard: false });
      const card = document.querySelector(`#todo .todo-task[data-todo-task-id="${CSS.escape(taskId)}"]`);
      if (card) {
        card.classList.add("is-complete");
        pulseCheckboxEl(card.querySelector("[data-todo-complete]"));
      }
      const inCarryBox = Boolean(card?.closest(".todo-carry-box"));
      if (!searchQuery.trim() && ((todoActiveTab === "list" && !todoShowListDone) || inCarryBox)) {
        await new Promise((r) => setTimeout(r, 120));
        await animateCollapseTodoCard(taskId);
        refreshTodoListRegion();
      } else {
        refreshTodoListRegion();
      }
    }, TODO_AUTO_COMPLETE_DELAY_MS);
    todoAutoCompleteTimers.set(taskId, timer);
  } else {
    cancelTodoAutoComplete(taskId);
  }
}
async function trashTodoTasks(ids, { exitMulti = false } = {}) {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  if (!uniqueIds.length) return;
  const now = new Date().toISOString();
  const changed = [];
  uniqueIds.forEach((id) => {
    cancelTodoAutoComplete(id);
    const task = entries.find((item) => item.id === id && item.kind === "todos" && item.data?.entityType === "task");
    if (!task) return;
    task.data = { ...task.data, trashedAt: now };
    task.updatedAt = now;
    changed.push(task);
  });
  if (!changed.length) return;
  if (exitMulti) {
    todoMultiSelect = false;
    todoSelectedIds.clear();
  } else {
    uniqueIds.forEach((id) => todoSelectedIds.delete(id));
  }
  await Promise.all(changed.map((t) => animateCollapseTodoCard(t.id)));
  persistLocal();
  changed.forEach((t) => {
    recordEntryMutation(t.id);
    if (cloud && session) {
      markPendingSync(t.id);
      void saveRemote(t);
    }
  });
  refreshTodoListRegion();
  showToast(changed.length > 1 ? `已将 ${changed.length} 条移入回收箱` : "已移入回收箱");
}
function formatTodoClipboardText(task) {
  const lines = [String(task.title || "").trim()];
  if (task.content) lines.push(String(task.content).trim());
  const subs = Array.isArray(task.data?.subtasks) ? task.data.subtasks : [];
  subs.forEach((s) => {
    const doneMark = (task.data?.status === "completed" || s.completed) ? "✓" : " ";
    lines.push(`[${doneMark}] ${s.title}`);
  });
  const due = todoDueValue(task);
  if (due) lines.push(`截止：${todoDateLabel(due)}`);
  return lines.filter(Boolean).join("\n");
}
function syncTodoMultiSelectChrome() {
  const section = document.getElementById("todo");
  if (!section) return;
  const visible = todoVisibleTasksForMultiSelect();
  const validIds = new Set(visible.map((t) => t.id));
  todoSelectedIds = new Set([...todoSelectedIds].filter((id) => validIds.has(id)));
  const count = todoSelectedIds.size;
  const allSelected = visible.length > 0 && count === visible.length;
  section.classList.toggle("is-multiselect", todoMultiSelect);
  const bar = document.getElementById("todo-select-bar");
  const batchBar = document.getElementById("todo-batch-bar");
  if (bar) bar.hidden = !todoMultiSelect;
  if (batchBar) batchBar.hidden = !todoMultiSelect;
  const countEl = document.getElementById("todo-select-bar-count");
  if (countEl) countEl.textContent = `已选 ${count} 项`;
  const allBtn = section.querySelector("[data-todo-select-all]");
  if (allBtn) allBtn.textContent = allSelected ? "取消全选" : "全选";
  const completeBtn = section.querySelector("[data-todo-batch-complete]");
  if (completeBtn) {
    completeBtn.textContent = `标记完成 (${count})`;
    completeBtn.disabled = count === 0;
  }
  const trashBtn = section.querySelector("[data-todo-batch-trash]");
  if (trashBtn) {
    trashBtn.textContent = `移入回收箱 (${count})`;
    trashBtn.disabled = count === 0;
  }
  section.querySelectorAll(".todo-task[data-todo-task-id]").forEach((card) => {
    const id = card.dataset.todoTaskId || "";
    const sel = todoMultiSelect && todoSelectedIds.has(id);
    card.classList.toggle("is-selected", sel);
    const box = card.querySelector(".todo-select-box");
    if (box) box.classList.toggle("is-checked", sel);
  });
}
function setTodoMultiSelect(active, initialId = "") {
  OverlayStore.closePopover("multi-select");
  todoMultiSelect = Boolean(active);
  if (todoMultiSelect) {
    todoSelectedIds = new Set(initialId ? [initialId] : []);
  } else {
    todoSelectedIds.clear();
  }
  syncTodoMultiSelectChrome();
}
function toggleTodoSelection(id) {
  if (!id) return;
  if (todoSelectedIds.has(id)) todoSelectedIds.delete(id);
  else todoSelectedIds.add(id);
  syncTodoMultiSelectChrome();
}
function openTodoHeaderTagMenu(anchorEl) {
  if (!anchorEl) return;
  OverlayStore.togglePopover("todo-header-tag-menu", () => {
    const tags = todoAllTags();
    const totalPending = todoTasks().filter((t) => !t.data?.trashedAt && t.data?.status !== "completed").length;
    const menu = document.createElement("div");
    menu.className = "todo-dropdown-menu todo-popover-anim";
    menu.setAttribute("role", "menu");
    const rowHtml = (id, label, count, active) => `<button type="button" class="todo-dropdown-item${active ? " active" : ""}" data-header-tag-pick="${esc(id)}" role="menuitem"><span class="todo-dropdown-item-label">${esc(label)}</span><span class="todo-dropdown-item-meta">${count}</span>${active ? `<span class="todo-dropdown-check">${TODO_CHECK_SVG}</span>` : ""}</button>`;
    menu.innerHTML = [
      rowHtml("", "全部待办", totalPending, !todoTagFilterId),
      ...tags.map((tag) => {
        const cnt = todoTasks().filter((t) => !t.data?.trashedAt && t.data?.status !== "completed" && todoTaskTagIds(t).includes(tag.id)).length;
        return rowHtml(tag.id, `# ${tag.title}`, cnt, todoTagFilterId === tag.id);
      })
    ].join("");
    menu.querySelectorAll("[data-header-tag-pick]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("select");
        todoTagFilterId = btn.dataset.headerTagPick || "";
        pendingStoredTodoTagFilterId = "";
        persistTodoTagFilter(todoTagFilterId);
        refreshTodoListRegion();
      });
    });
    OverlayStore.openPopover({
      id: "todo-header-tag-menu",
      type: "todo-header-tag-menu",
      el: menu,
      anchorEl,
      placement: "bottom-start",
      offset: 8,
      removeOnClose: true
    });
  });
}
function openTodoStatusMenu(anchorEl) {
  if (!anchorEl) return;
  OverlayStore.togglePopover("todo-status-menu", () => {
    const counts = todoStatusCounts();
    const menu = document.createElement("div");
    menu.className = "todo-dropdown-menu todo-status-dropdown todo-popover-anim";
    menu.setAttribute("role", "menu");
    const options = [
      { key: "pending", label: "待完成", count: counts.pending },
      { key: "completed", label: "已完成", count: counts.completed },
      { key: "all", label: "全部", count: counts.all }
    ];
    menu.innerHTML = options.map((opt) => {
      const active = todoStatusFilter === opt.key;
      return `<button type="button" class="todo-dropdown-item${active ? " active" : ""}" data-status-pick="${opt.key}" role="menuitem"><span class="todo-dropdown-item-label">${opt.label}</span><span class="todo-dropdown-item-meta">${opt.count}</span>${active ? `<span class="todo-dropdown-check">${TODO_CHECK_SVG}</span>` : ""}</button>`;
    }).join("");
    menu.querySelectorAll("[data-status-pick]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("select");
        const nextStatus = btn.dataset.statusPick || "pending";
        if (nextStatus !== todoStatusFilter) {
          todoStatusFilter = nextStatus;
          persistTodoStatusFilter(todoStatusFilter);
          if (todoStatusFilter === "completed" && todoSort === "time") {
            todoSort = "completedAt";
            persistTodoSort(todoSort);
          } else if (todoStatusFilter === "pending" && todoSort === "completedAt") {
            todoSort = "time";
            persistTodoSort(todoSort);
          }
          refreshTodoListRegion();
        }
      });
    });
    OverlayStore.openPopover({
      id: "todo-status-menu",
      type: "todo-status-menu",
      el: menu,
      anchorEl,
      placement: "bottom-start",
      offset: 6,
      removeOnClose: true
    });
  });
}
function openTodoSortMenu(anchorEl) {
  if (!anchorEl) return;
  OverlayStore.togglePopover("todo-sort-menu", () => {
    const isCompleted = todoStatusFilter === "completed";
    const options = isCompleted
      ? [
          { key: "completedAt", label: "按完成时间" },
          { key: "created", label: "按创建时间" },
          { key: "priority", label: "按优先级" }
        ]
      : [
          { key: "time", label: "按时间" },
          { key: "created", label: "按创建时间" },
          { key: "priority", label: "按优先级" }
        ];
    const currentKey = isCompleted && todoSort === "time" ? "completedAt" : (!isCompleted && todoSort === "completedAt" ? "time" : todoSort);
    const menu = document.createElement("div");
    menu.className = "todo-dropdown-menu todo-popover-anim";
    menu.setAttribute("role", "menu");
    menu.innerHTML = options.map((opt) => {
      const active = currentKey === opt.key;
      return `<button type="button" class="todo-dropdown-item${active ? " active" : ""}" data-sort-pick="${opt.key}" role="menuitem"><span class="todo-dropdown-item-label">${opt.label}</span>${active ? `<span class="todo-dropdown-check">${TODO_CHECK_SVG}</span>` : ""}</button>`;
    }).join("");
    menu.querySelectorAll("[data-sort-pick]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("select");
        todoSort = btn.dataset.sortPick || "time";
        persistTodoSort(todoSort);
        refreshTodoListRegion();
      });
    });
    OverlayStore.openPopover({
      id: "todo-sort-menu",
      type: "todo-sort-menu",
      el: menu,
      anchorEl,
      placement: "bottom-end",
      offset: 6,
      removeOnClose: true
    });
  });
}
function openTodoModeMenu(anchorEl) {
  if (!anchorEl) return;
  OverlayStore.togglePopover("todo-mode-menu", () => {
    const options = [
      { key: "list", label: "列表", icon: TODO_VIEW_LIST_SVG },
      { key: "board", label: "看板", icon: TODO_VIEW_BOARD_SVG },
      { key: "calendar", label: "日历", icon: TODO_VIEW_CAL_SVG }
    ];
    const menu = document.createElement("div");
    menu.className = "todo-dropdown-menu todo-popover-anim";
    menu.setAttribute("role", "menu");
    menu.innerHTML = options.map((opt) => {
      const active = todoMode === opt.key;
      return `<button type="button" class="todo-dropdown-item${active ? " active" : ""}" data-mode-pick="${opt.key}" role="menuitem"><span class="todo-dropdown-icon">${opt.icon}</span><span class="todo-dropdown-item-label">${opt.label}</span>${active ? `<span class="todo-dropdown-check">${TODO_CHECK_SVG}</span>` : ""}</button>`;
    }).join("");
    menu.querySelectorAll("[data-mode-pick]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("select");
        todoMode = btn.dataset.modePick || "list";
        persistTodoMode(todoMode);
        refreshTodoListRegion();
      });
    });
    OverlayStore.openPopover({
      id: "todo-mode-menu",
      type: "todo-mode-menu",
      el: menu,
      anchorEl,
      placement: "bottom-end",
      offset: 6,
      removeOnClose: true
    });
  });
}
function openTodoCardMenu(taskId, anchorEl) {
  if (!taskId || !anchorEl) return;
  const task = entries.find((item) => item.id === taskId && item.kind === "todos" && item.data?.entityType === "task");
  if (!task) return;
  OverlayStore.togglePopover(`todo-card-menu:${taskId}`, () => {
    const menu = document.createElement("div");
    menu.className = "todo-dropdown-menu todo-card-popover todo-popover-anim";
    menu.setAttribute("role", "menu");
    menu.innerHTML = `<button type="button" class="todo-dropdown-item" data-todo-card-action="edit" role="menuitem"><span class="todo-dropdown-item-label">编辑</span></button>
      <button type="button" class="todo-dropdown-item" data-todo-card-action="copy" role="menuitem"><span class="todo-dropdown-item-label">复制文本</span></button>
      <button type="button" class="todo-dropdown-item danger" data-todo-card-action="trash" role="menuitem"><span class="todo-dropdown-item-label">移入回收箱</span></button>`;
    menu.querySelectorAll("[data-todo-card-action]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        OverlayStore.closePopover("action");
        const act = btn.dataset.todoCardAction;
        if (act === "edit") openTodoDialog("task", taskId, { autoFocus: true });
        else if (act === "copy") {
          void copyPlainText(formatTodoClipboardText(task)).then((ok) => showToast(ok ? "复制成功" : "复制失败，请手动复制"));
        } else if (act === "trash") {
          void trashTodoTasks([taskId]);
        }
      });
    });
    OverlayStore.openPopover({
      id: `todo-card-menu:${taskId}`,
      type: "todo-card-menu",
      el: menu,
      anchorEl,
      placement: "bottom-end",
      offset: 4,
      removeOnClose: true
    });
  });
}
function openTodoSheetDatePopover(anchorEl, fieldsContainer) {
  if (!anchorEl || !todoDialogDraft) return;
  OverlayStore.togglePopover("todo-sheet-date-popover", () => {
    const isMobileSheet = window.matchMedia("(max-width: 760px)").matches;
    const pop = document.createElement("div");
    pop.className = "todo-sheet-popover todo-date-popover todo-popover-anim";
    const initDate = todoDialogDraft.scheduleDate ? todoParseYmd(todoDialogDraft.scheduleDate) : new Date();
    let viewYear = initDate.getFullYear();
    let viewMonth = initDate.getMonth();

    const todayKey = todoTodayKey();
    const quickDays = [
      { label: "今天", ymd: todayKey },
      { label: "明天", ymd: todoAddDaysYmd(todayKey, 1) },
      { label: "后天", ymd: todoAddDaysYmd(todayKey, 2) }
    ];
    const quickTimes = [
      { label: "不指定", value: "" },
      { label: "09:00", value: "09:00" },
      { label: "14:00", value: "14:00" },
      { label: "18:00", value: "18:00" },
      { label: "20:00", value: "20:00" }
    ];

    const renderBody = () => {
      const selDate = String(todoDialogDraft?.scheduleDate || "").trim();
      const selTime = String(todoDialogDraft?.scheduleTime || "").trim();
      const firstOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0, 0);
      const firstDow = (firstOfMonth.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;
      const startDate = new Date(viewYear, viewMonth, 1 - firstDow, 12, 0, 0, 0);
      const cellsHtml = Array.from({ length: totalCells }, (_, i) => {
        const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i, 12, 0, 0, 0);
        const ymd = dateKey(d);
        const outside = d.getMonth() !== viewMonth;
        const isToday = ymd === todayKey;
        const isSel = ymd === selDate;
        return `<button type="button" class="todo-date-pop-day${outside ? " is-outside" : ""}${isToday ? " is-today" : ""}${isSel ? " is-selected" : ""}" data-cal-pick="${ymd}" aria-pressed="${isSel}">${d.getDate()}</button>`;
      }).join("");

      const quickHtml = quickDays.map((item) => {
        const active = selDate === item.ymd;
        return `<button type="button" class="todo-date-pop-qbtn${active ? " active" : ""}" data-cal-quick="${item.ymd}" aria-pressed="${active}">${item.label}</button>`;
      }).join("") + `<button type="button" class="todo-date-pop-qbtn is-clear${!selDate ? " active" : ""}" data-cal-clear aria-pressed="${!selDate}">无时间</button>`;

      const timePillsHtml = quickTimes.map((item) => {
        const active = item.value === "" ? !selTime : selTime === item.value;
        return `<button type="button" class="todo-date-pop-tpill${active ? " active" : ""}" data-time-pick="${item.value}" aria-pressed="${active}">${item.label}</button>`;
      }).join("");

      pop.innerHTML = `
        <div class="todo-date-pop-quick">${quickHtml}</div>
        <div class="todo-date-pop-cal">
          <div class="todo-date-pop-nav">
            <button type="button" class="todo-date-pop-nav-btn" data-cal-nav="-1" aria-label="上个月">‹</button>
            <span class="todo-date-pop-month">${viewYear}年${viewMonth + 1}月</span>
            <button type="button" class="todo-date-pop-nav-btn" data-cal-nav="1" aria-label="下个月">›</button>
          </div>
          <div class="todo-date-pop-wds" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
          <div class="todo-date-pop-grid">${cellsHtml}</div>
        </div>
        <div class="todo-date-pop-time">
          <div class="todo-date-pop-time-head">
            <span>具体时刻</span>
            <small>${selDate ? (selTime ? `排入日程 ${selTime}` : "不选则按建立时间") : "未设时间默认进清单"}</small>
          </div>
          <div class="todo-date-pop-time-pills">${timePillsHtml}</div>
          <div class="todo-date-pop-foot">
            <input type="time" class="todo-date-pop-time-input" data-cal-time-input value="${esc(selTime)}" aria-label="自定义时刻" />
            <button type="button" class="todo-date-pop-done" data-cal-done>确定</button>
          </div>
        </div>`;

      const timeInput = pop.querySelector("[data-cal-time-input]");
      timeInput?.addEventListener("input", () => {
        if (!todoDialogDraft) return;
        const val = String(timeInput.value || "").trim();
        todoDialogDraft.scheduleTime = val;
        if (val && !todoDialogDraft.scheduleDate) {
          todoDialogDraft.scheduleDate = todayKey;
          const td = todoParseYmd(todayKey);
          viewYear = td.getFullYear();
          viewMonth = td.getMonth();
          pop.querySelectorAll("[data-cal-quick]").forEach((btn) => {
            const active = btn.dataset.calQuick === todayKey;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", String(active));
          });
          pop.querySelector("[data-cal-clear]")?.classList.remove("active");
          pop.querySelector("[data-cal-clear]")?.setAttribute("aria-pressed", "false");
          pop.querySelectorAll("[data-cal-pick]").forEach((btn) => {
            const active = btn.dataset.calPick === todayKey;
            btn.classList.toggle("is-selected", active);
            btn.setAttribute("aria-pressed", String(active));
          });
        }
        pop.querySelectorAll("[data-time-pick]").forEach((btn) => {
          const matched = btn.dataset.timePick === "" ? !val : btn.dataset.timePick === val;
          btn.classList.toggle("active", matched);
          btn.setAttribute("aria-pressed", String(matched));
        });
        const hint = pop.querySelector(".todo-date-pop-time-head small");
        if (hint) {
          hint.textContent = todoDialogDraft.scheduleDate
            ? (val ? `排入日程 ${val}` : "不选则按建立时间")
            : "未设时间默认进清单";
        }
        syncTodoTagChipsDom(fieldsContainer);
      });
    };

    pop.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!todoDialogDraft) return;
      const navBtn = ev.target.closest("[data-cal-nav]");
      if (navBtn) {
        const delta = Number(navBtn.dataset.calNav || 0);
        const next = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0, 0);
        viewYear = next.getFullYear();
        viewMonth = next.getMonth();
        renderBody();
        OverlayStore.repositionActivePopover();
        return;
      }
      if (ev.target.closest("[data-cal-clear]")) {
        todoDialogDraft.scheduleDate = "";
        todoDialogDraft.scheduleTime = "";
        syncTodoTagChipsDom(fieldsContainer);
        OverlayStore.closePopover("select");
        return;
      }
      const quickBtn = ev.target.closest("[data-cal-quick]");
      if (quickBtn) {
        const ymd = quickBtn.dataset.calQuick || todayKey;
        todoDialogDraft.scheduleDate = ymd;
        const d = todoParseYmd(ymd);
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
        syncTodoTagChipsDom(fieldsContainer);
        renderBody();
        OverlayStore.repositionActivePopover();
        return;
      }
      const dayBtn = ev.target.closest("[data-cal-pick]");
      if (dayBtn) {
        const ymd = dayBtn.dataset.calPick || "";
        if (ymd) {
          todoDialogDraft.scheduleDate = ymd;
          const d = todoParseYmd(ymd);
          viewYear = d.getFullYear();
          viewMonth = d.getMonth();
          syncTodoTagChipsDom(fieldsContainer);
          renderBody();
          OverlayStore.repositionActivePopover();
        }
        return;
      }
      const timeBtn = ev.target.closest("[data-time-pick]");
      if (timeBtn) {
        const val = timeBtn.dataset.timePick || "";
        todoDialogDraft.scheduleTime = val;
        if (val && !todoDialogDraft.scheduleDate) {
          todoDialogDraft.scheduleDate = todayKey;
          const d = todoParseYmd(todayKey);
          viewYear = d.getFullYear();
          viewMonth = d.getMonth();
        }
        syncTodoTagChipsDom(fieldsContainer);
        renderBody();
        return;
      }
      if (ev.target.closest("[data-cal-done]")) {
        OverlayStore.closePopover("done");
      }
    });

    renderBody();
    const isMobile = window.matchMedia("(max-width: 760px)").matches;
    OverlayStore.openPopover({
      id: "todo-sheet-date-popover",
      type: "todo-sheet-date-popover",
      el: pop,
      anchorEl,
      ownerModalId: "todo-modal",
      placement: isMobile ? "top-start" : "bottom-start",
      offset: 8,
      ignoreSelectors: ['[data-todo-tool="date"]', '[data-todo-tool="date-chip"]'],
      removeOnClose: true
    });
  });
}
function openTodoSheetGroupPopover(anchorEl, fieldsContainer) {
  if (!anchorEl || !todoDialogDraft) return;
  OverlayStore.togglePopover("todo-sheet-group-popover", () => {
    const pop = document.createElement("div");
    pop.className = "todo-sheet-popover todo-group-popover todo-popover-anim";
    const activeGroup = todoDialogDraft.group || TODO_DEFAULT_GROUP;
    const groups = todoAllGroupMeta();
    const itemsHtml = groups.map((g) => {
      const selected = activeGroup === g.key;
      return `<button type="button" class="todo-group-pop-item${selected ? " active" : ""}" data-group-pick="${esc(g.key)}" aria-pressed="${selected}">
        <span class="todo-group-pop-item-left"><i class="todo-sheet-group-dot" style="background:rgb(${g.rgb})" aria-hidden="true"></i><span class="todo-group-pop-name">${esc(g.key)}</span>${g.isDefault ? `<span class="todo-group-default-badge">默认</span>` : ""}</span>
        ${selected ? `<span class="todo-group-pop-check">${TODO_CHECK_SVG}</span>` : ""}
      </button>`;
    }).join("");

    pop.innerHTML = `
      <div class="todo-group-pop-head">
        <span class="todo-group-pop-title">清单分组</span>
        <span class="todo-group-pop-sub">默认「杂项」</span>
      </div>
      <div class="todo-group-pop-grid">${itemsHtml}</div>
      <div class="todo-group-pop-add">
        <input type="text" class="todo-group-pop-input" data-group-new-input maxlength="40" placeholder="＋ 新建分组…" autocomplete="off" aria-label="输入新分组名称" />
        <button type="button" class="todo-group-pop-add-btn" data-group-new-submit>添加</button>
      </div>`;

    const commitNewGroup = () => {
      if (!todoDialogDraft) return;
      const inp = pop.querySelector("[data-group-new-input]");
      const name = String(inp?.value || "").trim().slice(0, 40);
      if (!name) return;
      if (!todoPresetGroupByKey(name)) {
        findOrCreateGlobalTodoTag(name);
      }
      todoDialogDraft.group = name;
      syncTodoTagChipsDom(fieldsContainer);
      OverlayStore.closePopover("select");
      showToast(`已选分组「${name}」`);
    };

    pop.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!todoDialogDraft) return;
      const pickBtn = ev.target.closest("[data-group-pick]");
      if (pickBtn) {
        todoDialogDraft.group = pickBtn.dataset.groupPick || TODO_DEFAULT_GROUP;
        syncTodoTagChipsDom(fieldsContainer);
        OverlayStore.closePopover("select");
        return;
      }
      if (ev.target.closest("[data-group-new-submit]")) {
        commitNewGroup();
      }
    });

    const addInput = pop.querySelector("[data-group-new-input]");
    addInput?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.keyCode === 13) {
        ev.preventDefault();
        ev.stopPropagation();
        if (!ev.isComposing) commitNewGroup();
      }
    });

    const isMobile = window.matchMedia("(max-width: 760px)").matches;
    OverlayStore.openPopover({
      id: "todo-sheet-group-popover",
      type: "todo-sheet-group-popover",
      el: pop,
      anchorEl,
      ownerModalId: "todo-modal",
      placement: isMobile ? "top-start" : "bottom-start",
      offset: 8,
      ignoreSelectors: ['[data-todo-tool="group"]', '[data-todo-tool="group-chip"]'],
      removeOnClose: true
    });
  });
}

async function runTodoDraftAiOrganize(fieldsContainer) {
  if (!todoDialogDraft || todoDialogDraft.aiBusy) return;
  const titleInput = fieldsContainer?.querySelector('input[name="title"]');
  const noteInput = fieldsContainer?.querySelector('textarea[name="content"]');
  const rawTitle = String(titleInput?.value ?? todoDialogDraft.title ?? "").trim();
  const rawNote = String(noteInput?.value ?? todoDialogDraft.content ?? "").trim();
  const combined = rawTitle && rawNote && !rawNote.includes(rawTitle)
    ? `${rawTitle}\n${rawNote}`
    : (rawTitle || rawNote);
  if (!combined) {
    showToast("请先输入待办内容，再点 AI 整理");
    titleInput?.focus({ preventScroll: true });
    return;
  }

  todoDialogDraft.title = rawTitle;
  todoDialogDraft.content = rawNote;
  todoDialogDraft.aiBusy = true;
  const isMobileTodo = Boolean(document.querySelector("#todo-modal")?.classList.contains("todo-sheet-mode"));
  if (isMobileTodo) renderTodoSheetFields(fieldsContainer);
  else renderTodoDesktopFields(fieldsContainer);

  try {
    const res = await organizeWithAI({
      mode: "todo",
      text: combined,
      existingList: todoAllGroupMeta().map((g) => g.key).filter(Boolean),
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_PUBLISHABLE_KEY,
      getAccessToken: () => session?.access_token || "",
      refreshAccessToken: async () => {
        try {
          if (!cloud?.auth) return session?.access_token || "";
          const refreshed = await cloud.auth.refreshSession();
          if (refreshed?.data?.session?.access_token) {
            session = refreshed.data.session;
            return session.access_token;
          }
        } catch {}
        return session?.access_token || "";
      }
    });
    if (!todoDialogDraft) return;
    const snap = {
      title: todoDialogDraft.title,
      content: todoDialogDraft.content,
      scheduleDate: todoDialogDraft.scheduleDate,
      scheduleTime: todoDialogDraft.scheduleTime,
      group: todoDialogDraft.group,
      allDay: todoDialogDraft.allDay,
      priority: todoDialogDraft.priority,
      tagIds: [...todoDialogDraft.tagIds],
      subtasks: todoDialogDraft.subtasks.map((s) => ({ ...s }))
    };
    const r = res.result || {};
    const cfg = readAiOrganizeConfig();
    if (r.title) todoDialogDraft.title = r.title;
    if (cfg.keepRawInTodoNote && combined !== todoDialogDraft.title && !todoDialogDraft.content) {
      todoDialogDraft.content = combined.slice(0, 4000);
    }
    if (r.dueDateYmd) {
      todoDialogDraft.scheduleDate = r.dueDateYmd;
      todoDialogDraft.allDay = Boolean(r.allDay || !r.dueTimeHm);
      todoDialogDraft.scheduleTime = todoDialogDraft.allDay ? "" : String(r.dueTimeHm || "").trim();
    }
    if (Number(r.priority) >= 2) {
      todoDialogDraft.priority = 3;
    }
    if (r.groupName) {
      const gName = String(r.groupName).trim().slice(0, 40);
      if (gName) {
        if (!todoPresetGroupByKey(gName)) {
          const { entry } = findOrCreateGlobalTodoTag(gName);
          if (entry && !todoDialogDraft.tagIds.includes(entry.id)) {
            todoDialogDraft.tagIds = [...todoDialogDraft.tagIds, entry.id];
          }
        }
        todoDialogDraft.group = gName;
      }
    }
    if (Array.isArray(r.subtasks) && r.subtasks.length) {
      const existingLower = new Set(todoDialogDraft.subtasks.map((s) => s.title.trim().toLowerCase()));
      const additions = r.subtasks
        .filter((t) => t && !existingLower.has(t.trim().toLowerCase()))
        .map((t) => ({ id: crypto.randomUUID(), title: t, completed: false }));
      todoDialogDraft.subtasks = [...todoDialogDraft.subtasks, ...additions];
    }
    todoDialogDraft.aiUndoSnapshot = snap;
    todoDialogDraft.aiUndoLabel = res.localFast
      ? "✦ 本机已识别时间（0 费用）"
      : `✦ 已由 ${res.providerLabel || "AI"} 整理`;
  } catch (err) {
    showToast(err?.message || "AI 整理失败，已保留原文");
  } finally {
    if (todoDialogDraft) {
      todoDialogDraft.aiBusy = false;
      if (isMobileTodo) renderTodoSheetFields(fieldsContainer);
      else renderTodoDesktopFields(fieldsContainer);
      if (isMobileTodo) refreshMobileSheetImeMetrics("todo-modal");
    }
  }
}

function undoTodoDraftAiOrganize(fieldsContainer) {
  if (!todoDialogDraft?.aiUndoSnapshot) return;
  const snap = todoDialogDraft.aiUndoSnapshot;
  todoDialogDraft.title = snap.title;
  todoDialogDraft.content = snap.content;
  todoDialogDraft.scheduleDate = snap.scheduleDate;
  todoDialogDraft.scheduleTime = snap.scheduleTime;
  todoDialogDraft.group = snap.group;
  todoDialogDraft.allDay = snap.allDay;
  todoDialogDraft.priority = snap.priority;
  todoDialogDraft.tagIds = [...snap.tagIds];
  todoDialogDraft.subtasks = snap.subtasks.map((s) => ({ ...s }));
  todoDialogDraft.aiUndoSnapshot = null;
  todoDialogDraft.aiUndoLabel = "";
  const isMobileTodo = Boolean(document.querySelector("#todo-modal")?.classList.contains("todo-sheet-mode"));
  if (isMobileTodo) renderTodoSheetFields(fieldsContainer);
  else renderTodoDesktopFields(fieldsContainer);
  showToast("已撤销 AI 整理");
}

/* ---- Todo Tag Manager Bottom Sheet ---- */
function renderTodoTagManager() {
  const listEl = document.getElementById("todo-tag-manager-list");
  if (!listEl) return;
  const titleEl = document.getElementById("todo-tag-manager-title");
  if (titleEl) titleEl.textContent = "待办分组";
  const createInput = document.querySelector('#todo-tag-create-form input[name="tag"]');
  if (createInput) createInput.placeholder = "输入新分组名称，如装修、项目";
  const presetKeys = new Set(TODO_PRESET_GROUPS.map((g) => g.key));
  const tags = todoAllTags().filter((t) => !presetKeys.has(t.title));
  const countEl = document.getElementById("todo-tag-manager-count");
  if (countEl) countEl.textContent = `· ${TODO_PRESET_GROUPS.length + tags.length}个`;
  const groupCount = (name) => todoTasks().filter((t) => !t.data?.trashedAt && todoTaskGroupName(t) === name).length;
  const usageMap = new Map(tags.map((t) => [t.id, groupCount(t.title)]));
  const emptyTags = tags.filter((t) => (usageMap.get(t.id) || 0) === 0);
  const editIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.2-10.2a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/></svg>`;
  const presetRowsHtml = TODO_PRESET_GROUPS.map((g) => {
    const cnt = groupCount(g.key);
    return `<div class="tag-sheet-row"><div class="tag-sheet-row-main"><span class="todo-group-mgr-dot" style="background:rgb(${g.rgb})" aria-hidden="true"></span><span class="tag-sheet-row-name">${esc(g.key)}</span>${g.isDefault ? `<span class="todo-group-default-badge">默认</span>` : ""}<span class="tag-sheet-row-count">${cnt}条</span></div></div>`;
  }).join("");
  const rowsHtml = tags.length
    ? tags.map((tag) => {
        const count = usageMap.get(tag.id) || 0;
        const rgb = todoGroupRgb(tag.title);
        if (todoTagManagerEditingId === tag.id) {
          return `<div class="tag-sheet-row is-editing"><div class="tag-sheet-rename-wrap"><span class="todo-group-mgr-dot" style="background:rgb(${rgb})" aria-hidden="true"></span><input type="text" class="tag-sheet-rename-input" maxlength="40" value="${esc(tag.title)}" data-todo-rename-input="${esc(tag.id)}" aria-label="重命名分组" /></div><div class="tag-sheet-row-actions"><button type="button" class="tag-sheet-text-btn confirm" data-todo-rename-save="${esc(tag.id)}">保存</button><button type="button" class="tag-sheet-text-btn" data-todo-rename-cancel="1">取消</button></div></div>`;
        }
        return `<div class="tag-sheet-row"><div class="tag-sheet-row-main"><span class="todo-group-mgr-dot" style="background:rgb(${rgb})" aria-hidden="true"></span><span class="tag-sheet-row-name">${esc(tag.title)}</span><span class="tag-sheet-row-count">${count}条</span></div><div class="tag-sheet-row-actions"><button type="button" class="tag-sheet-icon-btn" data-todo-rename-tag="${esc(tag.id)}" aria-label="重命名分组" title="重命名">${editIcon}</button><button type="button" class="tag-sheet-icon-btn danger" data-todo-delete-tag="${esc(tag.id)}" aria-label="删除分组" title="删除">${TODO_TRASH_ICON_SVG}</button></div></div>`;
      }).join("")
    : `<div class="tag-sheet-empty">暂无自定义分组，可在上方输入添加</div>`;
  const cleanBtnHtml = emptyTags.length
    ? `<button type="button" class="tag-sheet-clean-btn" data-todo-clean-empty-tags="1">清理空分组 (${emptyTags.length})</button>`
    : "";
  listEl.innerHTML = `<section class="tag-sheet-section"><div class="tag-sheet-section-head"><span>预设分组</span></div><div class="tag-sheet-group">${presetRowsHtml}</div></section>
    <section class="tag-sheet-section"><div class="tag-sheet-section-head"><span>自定义分组</span>${cleanBtnHtml}</div><div class="tag-sheet-group">${rowsHtml}</div></section>`;

  listEl.querySelector("[data-todo-clean-empty-tags]")?.addEventListener("click", async () => {
    if (!emptyTags.length) return;
    const confirmed = await showConfirmDialog({
      title: `清理 ${emptyTags.length} 个空分组？`,
      desc: "以下自定义分组当前没有任何待办使用：",
      tags: emptyTags.map((t) => t.title),
      confirmText: "确认清理",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    const removeIds = new Set(emptyTags.map((t) => t.id));
    entries = entries.filter((item) => !removeIds.has(item.id));
    if (removeIds.has(todoTagFilterId)) {
      todoTagFilterId = "";
      persistTodoTagFilter("");
    }
    persistLocal();
    if (cloud && session) {
      removeIds.forEach((id) => { void deleteRemote(id); });
    }
    todoTagManagerEditingId = "";
    renderTodoTagManager();
    if (currentView === "todos") refreshTodoListRegion();
    showToast(`已清理 ${emptyTags.length} 个空分组`);
  });
  listEl.querySelectorAll("[data-todo-pin-tag]").forEach((btn) => btn.addEventListener("click", () => {
    const tag = todoTagById(btn.dataset.todoPinTag || "");
    if (!tag) return;
    const nextPinned = !tag.data?.pinned;
    tag.data = { ...tag.data, pinned: nextPinned };
    tag.updatedAt = new Date().toISOString();
    void saveTodoEntry(tag, { renderBoard: false });
    renderTodoTagManager();
    if (currentView === "todos") refreshTodoListRegion();
    showToast(nextPinned ? `已置顶「${tag.title}」` : `已取消置顶「${tag.title}」`);
  }));
  listEl.querySelectorAll("[data-todo-rename-tag]").forEach((btn) => btn.addEventListener("click", () => {
    todoTagManagerEditingId = btn.dataset.todoRenameTag || "";
    renderTodoTagManager();
    const input = listEl.querySelector(`[data-todo-rename-input="${CSS.escape(todoTagManagerEditingId)}"]`);
    if (input) { input.focus(); input.select(); }
  }));
  const commitRename = async (tagId) => {
    const tag = todoTagById(tagId);
    const input = listEl.querySelector(`[data-todo-rename-input="${CSS.escape(tagId)}"]`);
    const nextTitle = String(input?.value || "").trim().slice(0, 40);
    if (!tag || !nextTitle || nextTitle === tag.title) {
      todoTagManagerEditingId = "";
      renderTodoTagManager();
      return;
    }
    if (todoAllTags().some((item) => item.id !== tagId && item.title.toLocaleLowerCase() === nextTitle.toLocaleLowerCase()) || todoPresetGroupByKey(nextTitle)) {
      showToast("这个分组已经存在");
      input?.focus();
      return;
    }
    const oldTitle = tag.title;
    const now = new Date().toISOString();
    tag.title = nextTitle;
    tag.updatedAt = now;
    todoLabelNameCache.set(tag.id, nextTitle);
    const changed = [tag];
    todoTasks().forEach((task) => {
      const matchedGroup = todoTaskGroupName(task) === oldTitle;
      if (matchedGroup || todoTaskTagIds(task).includes(tag.id)) {
        const nextData = { ...(task.data || {}) };
        if (matchedGroup || nextData.group === oldTitle) nextData.group = nextTitle;
        task.data = nextData;
        task.tags = [...new Set(todoTaskTagIds(task).map((id) => (id === tag.id ? nextTitle : todoLabelName(id))).filter(Boolean))];
        task.updatedAt = now;
        changed.push(task);
      }
    });
    todoTagManagerEditingId = "";
    persistLocal();
    changed.forEach((item) => {
      recordEntryMutation(item.id);
      if (cloud && session) { markPendingSync(item.id); void saveRemote(item); }
    });
    renderTodoTagManager();
    if (currentView === "todos") refreshTodoListRegion();
    showToast(`「${oldTitle}」已重命名为「${nextTitle}」`);
  };
  listEl.querySelectorAll("[data-todo-rename-save]").forEach((btn) => btn.addEventListener("click", () => {
    void commitRename(btn.dataset.todoRenameSave || "");
  }));
  listEl.querySelectorAll("[data-todo-rename-cancel]").forEach((btn) => btn.addEventListener("click", () => {
    todoTagManagerEditingId = "";
    renderTodoTagManager();
  }));
  listEl.querySelectorAll("[data-todo-rename-input]").forEach((input) => {
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); void commitRename(input.dataset.todoRenameInput || ""); }
      else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); todoTagManagerEditingId = ""; renderTodoTagManager(); }
    });
  });
  listEl.querySelectorAll("[data-todo-delete-tag]").forEach((btn) => btn.addEventListener("click", async () => {
    const tagId = btn.dataset.todoDeleteTag || "";
    const tag = todoTagById(tagId);
    if (!tag) return;
    const confirmed = await showConfirmDialog({
      title: `删除分组「${tag.title}」？`,
      desc: "删除后，该分组下的待办将自动归入默认「杂项」，待办本身不会被删除。",
      confirmText: "删除分组",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    const now = new Date().toISOString();
    const changed = [];
    todoTasks().forEach((task) => {
      const ids = todoTaskTagIds(task);
      const usesGroup = task.data?.group === tag.title || todoTaskGroupName(task) === tag.title;
      if (!ids.includes(tagId) && !usesGroup) return;
      const nextIds = ids.filter((id) => id !== tagId);
      task.data = {
        ...task.data,
        tagIds: nextIds,
        tagId: nextIds[0] || "",
        group: usesGroup ? TODO_DEFAULT_GROUP : task.data?.group
      };
      task.tags = nextIds.map((id) => todoLabelName(id)).filter(Boolean);
      task.updatedAt = now;
      changed.push(task);
    });
    entries = entries.filter((item) => item.id !== tagId);
    todoLabelNameCache.delete(tagId);
    if (todoTagFilterId === tagId) {
      todoTagFilterId = "";
      persistTodoTagFilter("");
    }
    persistLocal();
    if (cloud && session) {
      await deleteRemote(tagId);
      changed.forEach((task) => { markPendingSync(task.id); void saveRemote(task); });
    }
    todoTagManagerEditingId = "";
    renderTodoTagManager();
    if (currentView === "todos") refreshTodoListRegion();
    showToast(`已删除分组「${tag.title}」`);
  }));
}
function bindTodoTagManagerEvents() {
  if (todoTagManagerEventsBound) return;
  todoTagManagerEventsBound = true;
  document.getElementById("todo-tag-create-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.tag;
    const title = String(input?.value || "").trim().slice(0, 40);
    if (!title) return;
    const { created } = findOrCreateGlobalTodoTag(title);
    if (!created) {
      showToast("这个分组已经存在");
      return;
    }
    input.value = "";
    renderTodoTagManager();
    if (currentView === "todos") refreshTodoListRegion();
    showToast("标签已添加");
  });
}
function openTodoTagManager() {
  bindTodoTagManagerEvents();
  todoTagManagerEditingId = "";
  document.getElementById("todo-tag-create-form")?.reset();
  renderTodoTagManager();
  showModal("todo-tag-manager-modal");
}

/* ---- Todo Trash Bottom Sheet (30-day auto purge) ---- */
function todoTrashMetaLine(task) {
  const tagNames = todoTaskTagNames(task);
  const tagPart = tagNames.length ? `# ${tagNames[0]} · ` : "";
  return `${tagPart}${formatTrashDeletedTime(task?.data?.trashedAt)}`;
}
function syncTodoTrashChrome() {
  const sheet = document.getElementById("todo-trash-sheet");
  const list = trashedTodos();
  const validIds = new Set(list.map((t) => t.id));
  todoTrashSelectedIds = new Set([...todoTrashSelectedIds].filter((id) => validIds.has(id)));
  if (!list.length && todoTrashMultiSelect) todoTrashMultiSelect = false;
  const selCount = todoTrashSelectedIds.size;
  const allSelected = list.length > 0 && selCount === list.length;

  const countEl = document.getElementById("todo-trash-count");
  const selectedTitleEl = document.getElementById("todo-trash-selected-title");
  const multiBtn = document.getElementById("todo-trash-multiselect-btn");
  const selectAllBtn = document.getElementById("todo-trash-select-all-btn");
  const emptyBtn = document.getElementById("todo-trash-empty-btn");
  const batchDelBtn = document.getElementById("todo-trash-batch-delete-btn");
  const batchRestoreBtn = document.getElementById("todo-trash-batch-restore-btn");
  if (countEl) countEl.textContent = String(list.length);
  if (selectedTitleEl) selectedTitleEl.textContent = `已选 ${selCount} 项`;
  if (multiBtn) { multiBtn.hidden = !list.length; multiBtn.disabled = !list.length; }
  if (selectAllBtn) selectAllBtn.textContent = allSelected ? "取消全选" : "全选";
  if (emptyBtn) emptyBtn.hidden = !list.length;
  if (batchDelBtn) { batchDelBtn.textContent = `彻底删除 (${selCount})`; batchDelBtn.disabled = selCount === 0; }
  if (batchRestoreBtn) { batchRestoreBtn.textContent = `恢复 (${selCount})`; batchRestoreBtn.disabled = selCount === 0; }
  if (sheet) {
    sheet.classList.toggle("is-multiselect", todoTrashMultiSelect);
    sheet.querySelector(".note-trash-title-normal")?.setAttribute("aria-hidden", String(todoTrashMultiSelect));
    sheet.querySelector(".note-trash-title-select")?.setAttribute("aria-hidden", String(!todoTrashMultiSelect));
    sheet.querySelector(".note-trash-actions-normal")?.setAttribute("aria-hidden", String(todoTrashMultiSelect));
    sheet.querySelector(".note-trash-actions-select")?.setAttribute("aria-hidden", String(!todoTrashMultiSelect));
    sheet.querySelector(".note-trash-footer-select")?.setAttribute("aria-hidden", String(!todoTrashMultiSelect));
  }
  document.querySelectorAll("#todo-trash-list .note-trash-card").forEach((card) => {
    const id = card.dataset.todoTrashId || "";
    const isSel = todoTrashMultiSelect && todoTrashSelectedIds.has(id);
    card.classList.toggle("is-selected", isSel);
    card.setAttribute("aria-selected", String(isSel));
  });
}
function animateRemoveTodoTrashCards(ids) {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  if (!uniqueIds.length) return Promise.resolve();
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const wraps = uniqueIds
    .map((id) => document.querySelector(`#todo-trash-list .note-trash-card-wrap[data-todo-trash-wrap="${CSS.escape(id)}"]`))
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
async function restoreTrashedTodos(ids, { exitMultiSelect = false } = {}) {
  const targets = [...new Set(ids)].filter((id) => id && !todoTrashBusyIds.has(id));
  if (!targets.length) return;
  targets.forEach((id) => todoTrashBusyIds.add(id));
  try {
    await animateRemoveTodoTrashCards(targets);
    const restored = [];
    const now = new Date().toISOString();
    targets.forEach((id) => {
      const task = entries.find((item) => item.id === id && item.kind === "todos" && item.data?.entityType === "task");
      if (!task) return;
      const nextData = { ...(task.data || {}) };
      delete nextData.trashedAt;
      task.data = nextData;
      task.updatedAt = now;
      restored.push(task);
    });
    if (exitMultiSelect) {
      todoTrashMultiSelect = false;
      todoTrashSelectedIds.clear();
    } else {
      targets.forEach((id) => todoTrashSelectedIds.delete(id));
    }
    persistLocal();
    if (currentView === "todos") refreshTodoListRegion();
    else updateCounts();
    renderTodoTrashList();
    showToast(restored.length > 1 ? `已恢复 ${restored.length} 条待办` : "已恢复到待办列表");
    if (cloud && session) {
      restored.forEach((task) => {
        markPendingSync(task.id);
        void saveRemote(task);
      });
    }
  } finally {
    targets.forEach((id) => todoTrashBusyIds.delete(id));
  }
}
async function permanentlyDeleteTrashedTodos(ids, { isEmptyAll = false, exitMultiSelect = false } = {}) {
  const targets = [...new Set(ids)].filter((id) => id && !todoTrashBusyIds.has(id));
  if (!targets.length) return;
  targets.forEach((id) => todoTrashBusyIds.add(id));
  try {
    await animateRemoveTodoTrashCards(targets);
    const delSet = new Set(targets);
    targets.forEach((id) => {
      clearPendingSync(id);
      todoTrashSelectedIds.delete(id);
    });
    entries = entries.filter((item) => !delSet.has(item.id));
    if (exitMultiSelect) {
      todoTrashMultiSelect = false;
      todoTrashSelectedIds.clear();
    }
    persistLocal();
    if (currentView === "todos") refreshTodoListRegion();
    else updateCounts();
    renderTodoTrashList();
    showToast(isEmptyAll ? "待办回收箱已清空" : "已彻底删除");
    for (const id of delSet) {
      await deleteRemote(id);
    }
  } finally {
    targets.forEach((id) => todoTrashBusyIds.delete(id));
  }
}
function renderTodoTrashList() {
  const list = trashedTodos();
  const container = document.getElementById("todo-trash-list");
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<div class="note-trash-empty">回收箱是空的<small>删除的待办会暂时保存在这里，30 天后自动清理</small></div>`;
    syncTodoTrashChrome();
    return;
  }
  container.innerHTML = list.map((task) => {
    const id = esc(task.id);
    const meta = esc(todoTrashMetaLine(task));
    const isSel = todoTrashMultiSelect && todoTrashSelectedIds.has(task.id);
    return `<div class="note-trash-card-wrap" data-todo-trash-wrap="${id}"><article class="note-trash-card${isSel ? " is-selected" : ""}" data-todo-trash-id="${id}" tabindex="0" aria-selected="${isSel}"><span class="note-trash-check-slot" aria-hidden="true"><span class="note-trash-check">${TODO_CHECK_SVG}</span></span><div class="note-trash-card-body"><p class="note-trash-card-text">${esc(task.title || "（无标题）")}</p><p class="note-trash-card-meta">${meta}</p></div><button type="button" class="note-trash-restore-btn" data-todo-trash-restore="${id}">恢复</button></article></div>`;
  }).join("");
  container.querySelectorAll("[data-todo-trash-restore]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (todoTrashMultiSelect) return;
      void restoreTrashedTodos([btn.dataset.todoTrashRestore]);
    });
  });
  container.querySelectorAll(".note-trash-card").forEach((card) => {
    const id = card.dataset.todoTrashId || "";
    let pressTimer = null;
    let startX = 0;
    let startY = 0;
    let moved = false;
    const clearPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    card.addEventListener("pointerdown", (event) => {
      if (todoTrashMultiSelect || event.target?.closest?.("[data-todo-trash-restore]") || (event.button && event.button !== 0)) return;
      startX = event.clientX; startY = event.clientY; moved = false; clearPress();
      pressTimer = setTimeout(() => {
        pressTimer = null;
        if (moved) return;
        todoTrashSuppressClick = true;
        clearTimeout(todoTrashSuppressTimer);
        todoTrashSuppressTimer = setTimeout(() => { todoTrashSuppressClick = false; }, 450);
        todoTrashMultiSelect = true;
        todoTrashSelectedIds.add(id);
        try { navigator.vibrate?.(15); } catch {}
        syncTodoTrashChrome();
      }, 450);
    });
    card.addEventListener("pointermove", (event) => {
      if (!pressTimer) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10) { moved = true; clearPress(); }
    });
    card.addEventListener("pointerup", clearPress);
    card.addEventListener("pointercancel", clearPress);
    card.addEventListener("pointerleave", clearPress);
    card.addEventListener("click", (event) => {
      if (event.target?.closest?.("[data-todo-trash-restore]")) return;
      if (todoTrashSuppressClick) { todoTrashSuppressClick = false; return; }
      if (todoTrashMultiSelect) {
        if (todoTrashSelectedIds.has(id)) todoTrashSelectedIds.delete(id);
        else todoTrashSelectedIds.add(id);
        syncTodoTrashChrome();
      }
    });
  });
  syncTodoTrashChrome();
}
function bindTodoTrashEvents() {
  if (todoTrashEventsBound) return;
  todoTrashEventsBound = true;
  document.getElementById("todo-trash-multiselect-btn")?.addEventListener("click", () => {
    todoTrashMultiSelect = trashedTodos().length > 0;
    syncTodoTrashChrome();
  });
  document.getElementById("todo-trash-done-btn")?.addEventListener("click", () => {
    todoTrashMultiSelect = false;
    todoTrashSelectedIds.clear();
    syncTodoTrashChrome();
  });
  document.getElementById("todo-trash-select-all-btn")?.addEventListener("click", () => {
    const list = trashedTodos();
    const allSel = list.length > 0 && todoTrashSelectedIds.size === list.length;
    todoTrashSelectedIds = allSel ? new Set() : new Set(list.map((t) => t.id));
    syncTodoTrashChrome();
  });
  document.getElementById("todo-trash-batch-restore-btn")?.addEventListener("click", () => {
    const ids = [...todoTrashSelectedIds];
    if (ids.length) void restoreTrashedTodos(ids, { exitMultiSelect: true });
  });
  document.getElementById("todo-trash-batch-delete-btn")?.addEventListener("click", async () => {
    const ids = [...todoTrashSelectedIds];
    if (!ids.length) return;
    const confirmed = await showConfirmDialog({
      title: `彻底删除 ${ids.length} 条待办`,
      desc: "删除后将无法恢复，确认继续吗？",
      confirmText: "彻底删除",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    await permanentlyDeleteTrashedTodos(ids, { exitMultiSelect: true });
  });
  document.getElementById("todo-trash-empty-btn")?.addEventListener("click", async () => {
    const list = trashedTodos();
    if (!list.length) return;
    const confirmed = await showConfirmDialog({
      title: "清空待办回收箱",
      desc: `将彻底删除回收箱中的 ${list.length} 条待办，无法恢复。`,
      confirmText: "清空回收箱",
      cancelText: "取消",
      danger: true
    });
    if (!confirmed) return;
    await permanentlyDeleteTrashedTodos(list.map((t) => t.id), { isEmptyAll: true, exitMultiSelect: true });
  });
  const sheet = document.getElementById("todo-trash-sheet");
  const handle = document.getElementById("todo-trash-handle");
  const header = document.getElementById("todo-trash-header");
  let dragStartY = 0; let dragStartTime = 0; let dragDeltaY = 0; let dragging = false;
  const startDrag = (event) => {
    if (!OverlayStore.hasModal("todo-trash-modal") || event.target?.closest?.("button") || event.touches.length !== 1) return;
    dragging = true; dragStartY = event.touches[0].clientY; dragStartTime = performance.now(); dragDeltaY = 0;
    sheet?.classList.add("is-dragging");
  };
  const moveDrag = (event) => {
    if (!dragging || event.touches.length !== 1) return;
    dragDeltaY = Math.max(0, event.touches[0].clientY - dragStartY);
    if (dragDeltaY > 0 && event.cancelable) event.preventDefault();
    if (sheet) sheet.style.transform = `translate3d(0, ${dragDeltaY}px, 0)`;
  };
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const velocity = dragDeltaY / Math.max(1, performance.now() - dragStartTime);
    const shouldClose = dragDeltaY > 84 || (velocity > 0.45 && dragDeltaY > 32);
    if (sheet) { sheet.classList.remove("is-dragging"); sheet.style.transform = ""; }
    if (shouldClose) OverlayStore.popModal("todo-trash-modal", "swipe");
  };
  [handle, header].filter(Boolean).forEach((target) => {
    target.addEventListener("touchstart", startDrag, { passive: true });
    target.addEventListener("touchmove", moveDrag, { passive: false });
    target.addEventListener("touchend", endDrag, { passive: true });
    target.addEventListener("touchcancel", endDrag, { passive: true });
  });
}
function openTodoTrashModal() {
  bindTodoTrashEvents();
  purgeExpiredTrashedTodos();
  todoTrashMultiSelect = false;
  todoTrashSelectedIds.clear();
  renderTodoTrashList();
  const modal = document.getElementById("todo-trash-modal");
  if (!modal) return;
  document.body.classList.add("note-trash-sheet-open");
  OverlayStore.pushModal({
    id: "todo-trash-modal",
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
      todoTrashMultiSelect = false;
      todoTrashSelectedIds.clear();
    }
  });
}

/* ---- Todo Binding Helpers ---- */
function bindTodoTagBarClicks(tagBar) {
  tagBar?.querySelectorAll("[data-todo-tag-pill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      todoTagFilterId = btn.dataset.todoTagPill || "";
      pendingStoredTodoTagFilterId = "";
      persistTodoTagFilter(todoTagFilterId);
      refreshTodoListRegion();
    });
  });
}
function bindTodoFilterBarClicks(filterBar) {
  filterBar?.querySelector("[data-todo-status-toggle]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    openTodoStatusMenu(event.currentTarget);
  });
  filterBar?.querySelector("[data-todo-sort-toggle]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    openTodoSortMenu(event.currentTarget);
  });
  filterBar?.querySelector("[data-todo-mode-toggle]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    openTodoModeMenu(event.currentTarget);
  });
}
function bindTodoListInteractions(scope) {
  if (!scope) return;
  scope.querySelector("[data-todo-cal-expand]")?.addEventListener("click", () => {
    todoCalendarExpanded = !todoCalendarExpanded;
    refreshTodoListRegion();
  });
  scope.querySelector("[data-todo-cal-today]")?.addEventListener("click", () => {
    const today = todoTodayKey();
    if (todoSelectedDate !== today) {
      todoSelectedDate = today;
      refreshTodoListRegion();
    }
  });
  scope.querySelectorAll("[data-todo-cal-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const step = Number(btn.dataset.todoCalStep || 0);
      if (!step) return;
      if (todoCalendarExpanded && Math.abs(step) >= 28) {
        const d = todoParseYmd(todoSelectedDate);
        d.setMonth(d.getMonth() + (step > 0 ? 1 : -1));
        todoSelectedDate = dateKey(d);
      } else {
        todoSelectedDate = todoAddDaysYmd(todoSelectedDate, step);
      }
      refreshTodoListRegion();
    });
  });
  scope.querySelectorAll("[data-todo-pick-date]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.todoPickDate || "";
      if (next && next !== todoSelectedDate) {
        todoSelectedDate = next;
        refreshTodoListRegion();
      }
    });
  });
  scope.querySelector("[data-todo-toggle-carry]")?.addEventListener("click", () => {
    todoCarryOpen = !todoCarryOpen;
    refreshTodoListRegion();
  });
  scope.querySelector("[data-todo-toggle-list-done]")?.addEventListener("click", () => {
    todoShowListDone = !todoShowListDone;
    persistTodoFlag(TODO_SHOW_LIST_DONE_KEY, todoShowListDone);
    refreshTodoListRegion();
  });
  scope.querySelector("[data-todo-toggle-all-groups]")?.addEventListener("click", () => {
    const keys = todoVisibleListGroupKeys();
    const allCollapsed = keys.length > 0 && keys.every((k) => todoCollapsedGroups.has(k));
    if (allCollapsed) keys.forEach((k) => todoCollapsedGroups.delete(k));
    else keys.forEach((k) => todoCollapsedGroups.add(k));
    persistTodoCollapsedGroups();
    refreshTodoListRegion();
  });
  scope.querySelectorAll("[data-todo-toggle-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.todoToggleGroup || "";
      if (!key) return;
      if (todoCollapsedGroups.has(key)) todoCollapsedGroups.delete(key);
      else todoCollapsedGroups.add(key);
      persistTodoCollapsedGroups();
      refreshTodoListRegion();
    });
  });
  scope.querySelectorAll("[data-todo-toggle-important]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (todoMultiSelect) {
        toggleTodoSelection(btn.dataset.todoToggleImportant || "");
        return;
      }
      void toggleTodoImportant(btn.dataset.todoToggleImportant || "");
    });
  });
  scope.querySelectorAll("[data-todo-schedule-today]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      void scheduleTodoForToday(btn.dataset.todoScheduleToday || "");
    });
  });
  scope.querySelectorAll("[data-todo-move-list]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      void moveTodoToList(btn.dataset.todoMoveList || "");
    });
  });
  scope.querySelectorAll("[data-clear-search]").forEach((btn) => {
    btn.addEventListener("click", () => {
      searchQuery = "";
      const input = document.getElementById("global-search");
      if (input) input.value = "";
      refreshTodoListRegion();
    });
  });
  scope.querySelectorAll("[data-todo-complete]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (todoMultiSelect) {
        toggleTodoSelection(btn.dataset.todoComplete || "");
        return;
      }
      void handleTodoParentToggle(btn.dataset.todoComplete || "");
    });
  });
  scope.querySelectorAll("[data-todo-subtask-completed-toggle]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const id = btn.dataset.todoSubtaskCompletedToggle || "";
      if (!id) return;
      if (todoShowCompletedSubtaskIds.has(id)) todoShowCompletedSubtaskIds.delete(id);
      else todoShowCompletedSubtaskIds.add(id);
      refreshTodoListRegion();
    });
  });
  scope.querySelectorAll("[data-todo-subtask]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (todoMultiSelect) {
        toggleTodoSelection(btn.dataset.todoSubtask || "");
        return;
      }
      void handleTodoSubtaskToggle(btn.dataset.todoSubtask || "", Number(btn.dataset.subtaskIndex), btn);
    });
  });
  scope.querySelectorAll("[data-todo-card-menu]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      openTodoCardMenu(btn.dataset.todoCardMenu || "", btn);
    });
  });
  scope.querySelectorAll("[data-todo-select-toggle]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleTodoSelection(btn.dataset.todoSelectToggle || "");
    });
  });
  scope.querySelectorAll(".todo-task[data-todo-task-id]").forEach((card) => {
    const taskId = card.dataset.todoTaskId || "";
    let pressTimer = null;
    let startX = 0;
    let startY = 0;
    let moved = false;
    const clearPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    card.addEventListener("pointerdown", (event) => {
      if (todoMultiSelect) return;
      if (event.target?.closest?.("button, input, textarea, select")) return;
      if (event.button && event.button !== 0) return;
      startX = event.clientX; startY = event.clientY; moved = false; clearPress();
      pressTimer = setTimeout(() => {
        pressTimer = null;
        if (moved) return;
        todoSuppressClick = true;
        clearTimeout(todoSuppressTimer);
        todoSuppressTimer = setTimeout(() => { todoSuppressClick = false; }, 450);
        try { navigator.vibrate?.(15); } catch {}
        setTodoMultiSelect(true, taskId);
      }, 450);
    });
    card.addEventListener("pointermove", (event) => {
      if (!pressTimer) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10) { moved = true; clearPress(); }
    });
    card.addEventListener("pointerup", clearPress);
    card.addEventListener("pointercancel", clearPress);
    card.addEventListener("pointerleave", clearPress);
    card.addEventListener("contextmenu", (event) => {
      if (!todoMultiSelect && window.matchMedia?.("(pointer: coarse)")?.matches) {
        event.preventDefault();
      }
    });
    card.addEventListener("click", (event) => {
      if (event.target?.closest?.("[data-todo-complete], [data-todo-subtask], [data-todo-subtask-completed-toggle], [data-todo-card-menu], [data-todo-select-toggle], [data-todo-toggle-important], [data-todo-schedule-today], [data-todo-move-list]")) return;
      if (todoSuppressClick) { todoSuppressClick = false; return; }
      if (todoMultiSelect) {
        toggleTodoSelection(taskId);
        return;
      }
      openTodoDialog("task", taskId);
    });
  });
}
function bindTodoHeaderChrome() {
  if (todoHeaderChromeBound) return;
  todoHeaderChromeBound = true;
  const mobileTodoAddBtn = document.getElementById("mobile-todo-add");
  if (mobileTodoAddBtn) {
    voiceCapture?.attachLongPress(mobileTodoAddBtn);
    mobileTodoAddBtn.addEventListener("click", (event) => {
      if (voiceCapture?.shouldSuppressClick()) { event.preventDefault(); event.stopPropagation(); return; }
      event.stopPropagation();
      OverlayStore.closePopover("todo-add");
      openTodoDialog("task");
    });
  }
  document.getElementById("mobile-todo-tag-title-btn")?.addEventListener("click", (event) => {
    event.stopPropagation();
    closeMobileSidebar();
    document.querySelector(".topbar")?.classList.remove("search-open");
    openTodoHeaderTagMenu(event.currentTarget);
  });
}
function bindTodo() {
  bindTodoHeaderChrome();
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
      const inList = todoActiveTab === "list" && !parsed.dueStart;
      let dueStart = parsed.dueStart;
      let scheduleKind = parsed.dueStart ? "manual" : "";
      if (!inList && !dueStart && todoSelectedDate && todoSelectedDate !== todoTodayKey()) {
        const d = todoParseYmd(todoSelectedDate);
        d.setHours(9, 0, 0, 0);
        dueStart = d.toISOString();
        scheduleKind = "auto";
      }
      const entry = {
        id: crypto.randomUUID(),
        kind: "todos",
        title: parsed.title.slice(0, 120),
        content: "",
        tags: [],
        data: {
          entityType: "task",
          status: "pending",
          priority: 0,
          inList,
          group: TODO_DEFAULT_GROUP,
          scheduleKind,
          tagIds: [],
          tagId: "",
          completedAt: "",
          dueStart,
          dueEnd: "",
          remindAt: "",
          subtasks: [],
          listMigratedAt: now,
          scheduleModelMigratedAt: now
        },
        createdAt: now,
        updatedAt: now
      };
      try {
        await saveTodoEntry(entry, { renderBoard: false });
        quick.reset();
        refreshTodoListRegion();
        showToast(inList ? "已放入清单「杂项」" : "已加入日程");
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

  const fieldsContainer = document.getElementById("todo-form-fields");
  if (fieldsContainer && !window.__tianziTodoModalFieldsBound) {
    window.__tianziTodoModalFieldsBound = true;
    const appendInlineSubtask = (rawTitle = "", { focus = true } = {}) => {
      if (!todoDialogDraft) return;
      const clean = String(rawTitle || "").trim().slice(0, 160);
      const newItem = { id: crypto.randomUUID(), title: clean, completed: false };
      todoDialogDraft.subtasks.push(newItem);
      const listEl = fieldsContainer.querySelector("#todo-sheet-subtasks-list");
      if (listEl) {
        listEl.innerHTML = renderTodoSheetSubtasksHtml();
        syncTodoSheetSubtasksMetaDom(fieldsContainer);
        if (focus) {
          const inp = listEl.querySelector(`[data-todo-draft-subtask-input="${CSS.escape(newItem.id)}"]`);
          inp?.focus({ preventScroll: true });
          inp?.scrollIntoView?.({ block: "nearest" });
        }
      }
    };
    fieldsContainer.addEventListener("click", (event) => {
      if (!todoDialogDraft) return;
      if (event.target.closest("[data-todo-draft-due-clear]")) {
        event.stopPropagation();
        todoDialogDraft.scheduleDate = "";
        todoDialogDraft.scheduleTime = "";
        OverlayStore.closePopoverIf("todo-sheet-date-popover");
        syncTodoTagChipsDom(fieldsContainer);
        return;
      }
      if (event.target.closest("[data-todo-draft-group-clear]")) {
        event.stopPropagation();
        todoDialogDraft.group = TODO_DEFAULT_GROUP;
        OverlayStore.closePopoverIf("todo-sheet-group-popover");
        syncTodoTagChipsDom(fieldsContainer);
        return;
      }
      if (event.target.closest("[data-todo-draft-prio-clear]")) {
        todoDialogDraft.priority = 0;
        syncTodoTagChipsDom(fieldsContainer);
        return;
      }
      if (event.target.closest("[data-todo-draft-toggle-completed]")) {
        todoDialogDraft.hideCompletedSubtasks = !todoDialogDraft.hideCompletedSubtasks;
        todoDialogDraft.forceShowCompletedSubtasks = !todoDialogDraft.hideCompletedSubtasks;
        const listEl = fieldsContainer.querySelector("#todo-sheet-subtasks-list");
        if (listEl) listEl.innerHTML = renderTodoSheetSubtasksHtml();
        syncTodoSheetSubtasksMetaDom(fieldsContainer);
        return;
      }
      const subToggle = event.target.closest("[data-todo-draft-subtask-toggle]");
      if (subToggle) {
        const sid = subToggle.dataset.todoDraftSubtaskToggle || "";
        const item = todoDialogDraft.subtasks.find((s) => s.id === sid);
        if (item) {
          item.completed = !item.completed;
          const completedCount = todoDialogDraft.subtasks.reduce((n, s) => n + (s.completed ? 1 : 0), 0);
          if (completedCount === 0) {
            todoDialogDraft.hideCompletedSubtasks = false;
            todoDialogDraft.forceShowCompletedSubtasks = false;
          } else if (completedCount < TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD) {
            todoDialogDraft.forceShowCompletedSubtasks = false;
          } else if (!todoDialogDraft.forceShowCompletedSubtasks) {
            todoDialogDraft.hideCompletedSubtasks = true;
          }
          const listEl = fieldsContainer.querySelector("#todo-sheet-subtasks-list");
          if (listEl) {
            const prevTop = listEl.scrollTop;
            listEl.innerHTML = renderTodoSheetSubtasksHtml();
            listEl.scrollTop = prevTop;
          }
          syncTodoSheetSubtasksMetaDom(fieldsContainer);
          if (item.completed && !todoDialogDraft.hideCompletedSubtasks) {
            const nextBtn = listEl?.querySelector(`[data-todo-draft-subtask-toggle="${CSS.escape(item.id)}"]`);
            if (nextBtn) pulseCheckboxEl(nextBtn);
          }
        }
        return;
      }
      const subRemove = event.target.closest("[data-todo-draft-subtask-remove]");
      if (subRemove) {
        const sid = subRemove.dataset.todoDraftSubtaskRemove || "";
        todoDialogDraft.subtasks = todoDialogDraft.subtasks.filter((s) => s.id !== sid);
        const completedCount = todoDialogDraft.subtasks.reduce((n, s) => n + (s.completed ? 1 : 0), 0);
        if (completedCount === 0) {
          todoDialogDraft.hideCompletedSubtasks = false;
          todoDialogDraft.forceShowCompletedSubtasks = false;
        }
        const listEl = fieldsContainer.querySelector("#todo-sheet-subtasks-list");
        if (listEl) listEl.innerHTML = renderTodoSheetSubtasksHtml();
        syncTodoSheetSubtasksMetaDom(fieldsContainer);
        return;
      }
      const sourceBtn = event.target.closest("[data-open-source-note]");
      if (sourceBtn) {
        event.preventDefault();
        event.stopPropagation();
        openNoteSourcePreview(sourceBtn.dataset.openSourceNote || "");
        return;
      }
      const toolBtn = event.target.closest("[data-todo-tool]");
      if (toolBtn) {
        const tool = toolBtn.dataset.todoTool;
        if (tool === "date" || tool === "date-chip") {
          event.stopPropagation();
          openTodoSheetDatePopover(toolBtn, fieldsContainer);
        } else if (tool === "group" || tool === "group-chip") {
          event.stopPropagation();
          openTodoSheetGroupPopover(toolBtn, fieldsContainer);
        } else if (tool === "priority" || tool === "priority-chip") {
          event.stopPropagation();
          todoDialogDraft.priority = Number(todoDialogDraft.priority || 0) >= 2 ? 0 : 3;
          syncTodoTagChipsDom(fieldsContainer);
        } else if (tool === "ai") {
          event.stopPropagation();
          void runTodoDraftAiOrganize(fieldsContainer);
        } else if (tool === "ai-undo") {
          event.stopPropagation();
          undoTodoDraftAiOrganize(fieldsContainer);
        } else if (tool === "subtask") {
          const addInput = fieldsContainer.querySelector("[data-todo-draft-subtask-new]");
          addInput?.focus({ preventScroll: true });
        } else if (tool === "trash" && todoDialogDraft.id) {
          const targetId = todoDialogDraft.id;
          closeModal("todo-modal");
          void trashTodoTasks([targetId]);
        }
      }
    });

    fieldsContainer.addEventListener("input", (event) => {
      if (!todoDialogDraft) return;
      const t = event.target;
      if (t.matches('input[name="title"]')) todoDialogDraft.title = t.value;
      else if (t.matches('textarea[name="content"]')) {
        todoDialogDraft.content = t.value;
        autoGrowTodoTextarea(t);
      } else if (t.matches("[data-todo-draft-subtask-input]")) {
        const sid = t.dataset.todoDraftSubtaskInput || "";
        const item = todoDialogDraft.subtasks.find((s) => s.id === sid);
        if (item) item.title = t.value;
      } else if (t.matches('input[name="remindAt"]')) {
        todoDialogDraft.remindAt = todoIso(t.value);
      }
    });

    fieldsContainer.addEventListener("change", (event) => {
      if (!todoDialogDraft) return;
      const t = event.target;
      if (t.matches('select[name="priority"]')) todoDialogDraft.priority = Number(t.value || 0) >= 2 ? 3 : 0;
      else if (t.matches('select[name="status"]')) todoDialogDraft.status = t.value || "pending";
      else if (t.matches('input[name="remindAt"]')) todoDialogDraft.remindAt = todoIso(t.value);
    });

    fieldsContainer.addEventListener("keydown", (event) => {
      if (!todoDialogDraft) return;
      const t = event.target;
      const isEnter = event.key === "Enter" || event.keyCode === 13;
      if (!isEnter) return;
      if (t.matches("[data-todo-draft-subtask-new]")) {
        event.preventDefault();
        event.stopPropagation();
        if (event.isComposing || event.repeat) return;
        const val = t.value.trim();
        if (!val) return;
        t.value = "";
        appendInlineSubtask(val, { focus: false });
        t.focus({ preventScroll: true });
        return;
      }
      if (t.matches("[data-todo-draft-subtask-input]")) {
        event.preventDefault();
        event.stopPropagation();
        if (event.isComposing || event.repeat) return;
        const sid = t.dataset.todoDraftSubtaskInput || "";
        const idx = todoDialogDraft.subtasks.findIndex((s) => s.id === sid);
        if (idx >= 0 && idx < todoDialogDraft.subtasks.length - 1) {
          const next = todoDialogDraft.subtasks[idx + 1];
          fieldsContainer.querySelector(`[data-todo-draft-subtask-input="${CSS.escape(next.id)}"]`)?.focus({ preventScroll: true });
        } else {
          const addInput = fieldsContainer.querySelector("[data-todo-draft-subtask-new]");
          addInput?.focus({ preventScroll: true });
        }
        return;
      }
      if (t.matches('input[name="title"]')) {
        if (event.isComposing || event.repeat) return;
        event.preventDefault();
        event.stopPropagation();
        if (!todoDialogSubmitted && document.getElementById("todo-form")?.dataset.submitting !== "true") {
          const submitBtn = document.querySelector('#todo-form button[type="submit"]');
          document.getElementById("todo-form")?.requestSubmit(submitBtn || undefined);
        }
      }
    }, true);
    fieldsContainer.addEventListener("keypress", (event) => {
      const t = event.target;
      if ((event.key === "Enter" || event.keyCode === 13) && t?.matches?.("[data-todo-draft-subtask-new], [data-todo-draft-subtask-input]")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }

  const todoSection = document.getElementById("todo");
  if (!todoSection) return;
  todoSection.querySelectorAll("[data-todo-add]").forEach((el) => el.addEventListener("click", () => openTodoDialog("task")));
  todoSection.querySelectorAll("[data-todo-tag-manage]").forEach((el) => el.addEventListener("click", openTodoTagManager));
  todoSection.querySelectorAll("[data-todo-trash-open]").forEach((el) => el.addEventListener("click", openTodoTrashModal));
  todoSection.querySelector("[data-todo-select-all]")?.addEventListener("click", () => {
    const visible = todoVisibleTasksForMultiSelect();
    const allSel = visible.length > 0 && todoSelectedIds.size === visible.length;
    todoSelectedIds = allSel ? new Set() : new Set(visible.map((t) => t.id));
    syncTodoMultiSelectChrome();
  });
  todoSection.querySelector("[data-todo-select-done]")?.addEventListener("click", () => setTodoMultiSelect(false));
  todoSection.querySelector("[data-todo-batch-complete]")?.addEventListener("click", async () => {
    const ids = [...todoSelectedIds];
    if (!ids.length) return;
    const now = new Date().toISOString();
    ids.forEach((id) => {
      cancelTodoAutoComplete(id);
      const task = entries.find((item) => item.id === id && item.kind === "todos" && item.data?.entityType === "task");
      if (!task) return;
      task.data = { ...task.data, status: "completed", completedAt: now };
      task.updatedAt = now;
      recordEntryMutation(task.id);
      if (cloud && session) { markPendingSync(task.id); void saveRemote(task); }
    });
    persistLocal();
    setTodoMultiSelect(false);
    refreshTodoListRegion();
    showToast(`已完成 ${ids.length} 条待办`);
  });
  todoSection.querySelector("[data-todo-batch-trash]")?.addEventListener("click", () => {
    const ids = [...todoSelectedIds];
    if (ids.length) void trashTodoTasks(ids, { exitMulti: true });
  });

  bindTodoSegClicks(document.getElementById("todo-desktop-seg"));
  bindTodoSegClicks(document.getElementById("todo-mobile-seg-wrap"));
  bindTodoListInteractions(document.getElementById("todo-main-content"));

  const todoForm = document.getElementById("todo-form");
  if (todoForm && !window.__tianziTodoDialogSubmitBound) {
    window.__tianziTodoDialogSubmitBound = true;
    todoForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (todoForm.dataset.submitting === "true" || todoDialogSubmitted || document.getElementById("todo-modal")?.hidden || !todoDialogDraft) return;
      // 阻止在子任务输入框按回车引发的隐式表单提交
      const activeEl = document.activeElement;
      if (!event.submitter && activeEl?.matches?.("[data-todo-draft-subtask-new], [data-todo-draft-subtask-input]")) {
        return;
      }
      // 如果用户在「+ 添加子任务」输入框里写了文字但没按回车，直接一并收进子任务列表
      const pendingSubInput = todoForm.querySelector("[data-todo-draft-subtask-new]");
      const pendingSubTitle = String(pendingSubInput?.value || "").trim().slice(0, 160);
      if (pendingSubTitle) {
        todoDialogDraft.subtasks.push({ id: crypto.randomUUID(), title: pendingSubTitle, completed: false });
        if (pendingSubInput) pendingSubInput.value = "";
      }
      const title = String(todoDialogDraft.title || todoForm.elements.title?.value || "").trim();
      if (!title) {
        showToast("请输入要完成的事项");
        todoForm.querySelector('input[name="title"]')?.focus({ preventScroll: true });
        return;
      }
      todoForm.dataset.submitting = "true";
      const submitBtns = [...todoForm.querySelectorAll('button[type="submit"]')];
      submitBtns.forEach((btn) => { btn.disabled = true; });
      try {
        const now = new Date().toISOString();
        const old = todoDialogDraft.id ? entries.find((item) => item.id === todoDialogDraft.id) : null;
        const cleanSubtasks = todoDialogDraft.subtasks
          .map((s) => ({ id: s.id || crypto.randomUUID(), title: String(s.title || "").trim().slice(0, 160), completed: Boolean(s.completed) }))
          .filter((s) => s.title);
        const tagIds = [...new Set(todoDialogDraft.tagIds.filter((id) => Boolean(todoTagById(id))))];
        const tagNames = [...new Set(tagIds.map((id) => todoLabelName(id)).filter(Boolean))];
        const nextStatus = todoDialogDraft.status || old?.data?.status || "pending";
        const completedAt = nextStatus === "completed" ? (old?.data?.completedAt || now) : "";
        const schedDate = String(todoDialogDraft.scheduleDate || "").trim();
        const schedTime = String(todoDialogDraft.scheduleTime || "").trim();
        const nextInList = !schedDate;
        const nextGroup = String(todoDialogDraft.group || TODO_DEFAULT_GROUP).trim() || TODO_DEFAULT_GROUP;
        let nextDueStart = "";
        let nextScheduleKind = "";
        if (!nextInList) {
          const unchangedExisting = Boolean(
            old
            && !todoDialogDraft.originalWasInList
            && schedDate === todoDialogDraft.originalDateKey
            && schedTime === todoDialogDraft.originalTimeStr
          );
          if (unchangedExisting) {
            nextDueStart = todoDialogDraft.originalDueStart || "";
            nextScheduleKind = todoDialogDraft.originalScheduleKind || "";
          } else if (schedTime) {
            const [hh, mm] = schedTime.split(":").map((n) => Number(n));
            const d = todoParseYmd(schedDate);
            d.setHours(Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0, 0);
            nextDueStart = d.toISOString();
            nextScheduleKind = "manual";
          } else if (!old && schedDate === todoTodayKey()) {
            nextDueStart = "";
            nextScheduleKind = "";
          } else {
            const d = todoParseYmd(schedDate);
            if (schedDate === todoTodayKey()) {
              const cur = new Date();
              d.setHours(cur.getHours(), cur.getMinutes(), 0, 0);
            } else {
              d.setHours(9, 0, 0, 0);
            }
            nextDueStart = d.toISOString();
            nextScheduleKind = "auto";
          }
        }
        const entry = {
          id: old?.id || crypto.randomUUID(),
          kind: "todos",
          title: title.slice(0, 120),
          content: String(todoDialogDraft.content || "").trim().slice(0, 4000),
          tags: tagNames,
          data: {
            ...(old?.data || {}),
            entityType: "task",
            status: nextStatus,
            priority: Number(todoDialogDraft.priority || 0) >= 2 ? 3 : 0,
            inList: nextInList,
            group: nextGroup,
            scheduleKind: nextScheduleKind,
            tagIds,
            tagId: tagIds[0] || "",
            completedAt,
            dueStart: nextDueStart,
            allDay: Boolean(!nextInList && !schedTime),
            dueEnd: nextInList ? "" : (todoDialogDraft.dueEnd || ""),
            remindAt: todoDialogDraft.remindAt || "",
            subtasks: cleanSubtasks,
            listMigratedAt: old?.data?.listMigratedAt || now,
            scheduleModelMigratedAt: old?.data?.scheduleModelMigratedAt || now
          },
          createdAt: old?.createdAt || now,
          updatedAt: now
        };
        todoDialogSubmitted = true;
        await saveTodoEntry(entry, { renderBoard: false });
        if (!nextInList && schedDate && (!old || todoDialogDraft.originalWasInList)) {
          todoSelectedDate = schedDate;
        }
        let toastMsg = "待办已更新";
        if (!old) toastMsg = nextInList ? `已放入清单「${nextGroup}」` : "已加入日程";
        else if (todoDialogDraft.originalWasInList && !nextInList) toastMsg = "已加入日程";
        else if (!todoDialogDraft.originalWasInList && nextInList) toastMsg = `已移至清单「${nextGroup}」`;
        showToast(toastMsg);
        todoDialogDraft = null;
        prepareMobileSheetImeClosing("todo-modal");
        const todoModalEl = document.getElementById("todo-modal");
        if (document.activeElement && todoModalEl?.contains(document.activeElement)) {
          document.activeElement.blur();
        }
        closeModal("todo-modal");
        render();
      } catch (error) {
        todoDialogSubmitted = false;
        showToast(`保存失败：${error.message || "请重试"}`);
      } finally {
        todoForm.dataset.submitting = "false";
        submitBtns.forEach((btn) => { btn.disabled = false; });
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
  const today = todoTodayKey();
  const tasks = todoScheduleTasksForDate(today).filter((x) => x.task.data?.status !== "completed");
  const items = tasks.length
    ? `<ul class="todo-today-list">${tasks.map(({ task, eff }) => `<li><span>${esc(task.title)}</span><time>${esc(eff.timeStr)}</time></li>`).join("")}</ul>`
    : `<p class="todo-today-empty">今天没有待办事项。</p>`;
  return `<section class="todo-today-card"><div class="todo-today-heading"><div><span class="module-symbol">${symbols.todos}</span><div><h3>今日待办</h3><small>${tasks.length ? `${tasks.length} 项待完成` : "按日程时间汇总"}</small></div></div><a class="text-link" href="#todos" data-view-link="todos">打开待办 →</a></div>${items}</section>`;
}
function renderHome() {
  const recent = entries.filter((entry) => entry.kind !== "todos" && entry.kind !== "daily" && !(entry.kind === "notes" && entry.data?.trashedAt) && !(entry.kind === "knowledge" && (entry.data?.trashedAt || entry.data?.deletedAt != null || entry.data?.entityType === "kb" || entry.data?.entityType === "kb_group")) && searchable(entry)).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 4);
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
  if (kind === "daily") return renderDailyWorkspace();
  if (kind === "todos") return `${pageHeading("待办", "把计划拆成清晰的一步步，按你的节奏完成。")}${renderTodoBoard()}`;
  if (kind === "knowledge") return renderKnowledgeWorkspace();
  const list = filtered(kind);
  if (kind === "novels") return activeNovelBookId ? renderNovelWriter(activeNovelBookId) : renderNovelShelf();
  if (kind === "notes") {
    if (activeNoteTagFilter && !noteTags.includes(activeNoteTagFilter)) activeNoteTagFilter = "";
    const filterList = filtered("notes");
    const orderedTags = getOrderedNoteTags();
    const filterBar = `<div class="todo-tag-bar-collapse notes-tag-bar-collapse${noteHideTagBar ? " is-collapsed" : ""}" id="notes-tag-bar-collapse"><div class="todo-tag-bar-collapse-inner"><div class="notes-tag-filter-bar" role="tablist" aria-label="按标签筛选小记"><button type="button" class="notes-filter-pill${!activeNoteTagFilter ? " active" : ""}" data-note-filter-tag="" aria-pressed="${!activeNoteTagFilter}">全部</button>${orderedTags.map((tag) => `<button type="button" class="notes-filter-pill${activeNoteTagFilter === tag ? " active" : ""}" data-note-filter-tag="${esc(tag)}" aria-pressed="${activeNoteTagFilter === tag}">${esc(tag)}</button>`).join("")}</div></div></div>`;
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
  document.body.classList.toggle("mobile-fab-view", ["notes", "knowledge", "skills", "assets"].includes(currentView) || (currentView === "novels" && !activeNovelBookId));
  document.body.classList.toggle("mobile-center-plus-on", Boolean(mobileNavConfig?.showCenterPlus));
  document.body.classList.toggle("note-hide-tag-bar", currentView === "notes" && noteHideTagBar);
  document.body.classList.toggle("note-hide-time", currentView === "notes" && noteHideTime);
  document.body.classList.toggle("daily-view", currentView === "daily");
  updateTodoHeaderChrome();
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
  bindDailyWorkspace();
  if (currentView === "notes" || currentView === "todos") {
    requestAnimationFrame(() => voiceCapture?.maybeShowFirstTimeHint());
  }
  document.querySelectorAll("[data-view-link]").forEach((el) => el.addEventListener("click", (event) => { event.preventDefault(); setView(el.dataset.viewLink); }));
  document.querySelectorAll("[data-new]").forEach((el) => el.addEventListener("click", () => el.dataset.new === "notes" ? startNoteCapture() : openEntry(null, el.dataset.new)));
  document.querySelectorAll("[data-edit]").forEach(bindEntryCardEdit);
  bindNoteCardsList(document);
  bindNoteDateGroupHeads(content);
  setupNotesStickyTracking();
  document.querySelectorAll("[data-note-filter-tag]").forEach((btn) => btn.addEventListener("click", () => {
    clearFocusedNoteCard({ collapseAutoExpanded: true });
    activeNoteTagFilter = btn.dataset.noteFilterTag || "";
    document.querySelectorAll("[data-note-filter-tag]").forEach((pill) => {
      const isActive = (pill.dataset.noteFilterTag || "") === activeNoteTagFilter;
      pill.classList.toggle("active", isActive);
      pill.setAttribute("aria-pressed", String(isActive));
    });
    const listEl = content.querySelector(".notes-list");
    if (listEl) {
      listEl.innerHTML = renderNotesListMarkup(filtered("notes"));
      bindNoteCardsList(listEl);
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
  const inlineNoteForm = document.querySelector("#inline-note-form");
  if (inlineNoteForm) {
    const inlineEditor = document.querySelector("#inline-note-content");
    const inlineToolbar = document.querySelector("#inline-note-toolbar");
    const inlineAiBtn = document.querySelector("#inline-note-ai-btn");
    if (inlineAiBtn && inlineEditor) {
      inlineAiBtn.addEventListener("click", () => { void runInlineNoteAiOrganize(inlineEditor, inlineAiBtn); });
    }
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
    const ref = entries.find((entry) => entry.id === id);
    if (!ref) return;
    const confirmed = await showConfirmDialog({
      title: "删除项目内容",
      desc: `确定删除「${ref.title}」吗？此操作无法撤销。`,
      confirmText: "确认删除",
      danger: true
    });
    if (!confirmed) return;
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
  const matSelect = dialog.querySelector('select[name="materialType"]');
  if (matSelect) enhanceNativeSelect(matSelect, { title: "选择素材类型" });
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
  window.addEventListener("resize", () => {
    if (mobileImeState.animating) return;
    if (editor.scrollHeight <= editor.clientHeight + 2) return;
    schedule(false);
  }, { passive: true });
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
let noteOpenScrollCleanup = null;
function cancelNoteOpenAutoScroll() {
  if (noteOpenScrollCleanup) {
    noteOpenScrollCleanup();
    noteOpenScrollCleanup = null;
  }
}
function keepNoteEditorScrolledToEnd(el, { durationMs = 700 } = {}) {
  cancelNoteOpenAutoScroll();
  if (!el) return;
  const modal = document.getElementById("entry-modal");
  const deadline = Date.now() + durationMs;
  const scrollToEnd = () => {
    if (!modal || modal.hidden || !el.isConnected || Date.now() > deadline) {
      cancelNoteOpenAutoScroll();
      return;
    }
    el.scrollTop = el.scrollHeight;
  };
  const timers = [
    window.setTimeout(scrollToEnd, 80),
    window.setTimeout(scrollToEnd, 220),
    window.setTimeout(scrollToEnd, 360),
    window.setTimeout(scrollToEnd, 560)
  ];
  const raf1 = requestAnimationFrame(() => {
    scrollToEnd();
    raf2 = requestAnimationFrame(scrollToEnd);
  });
  let raf2 = 0;
  const onResize = () => {
    if (mobileImeState.animating) return;
    requestAnimationFrame(scrollToEnd);
  };
  const onUserInteract = () => cancelNoteOpenAutoScroll();
  const vv = window.visualViewport;
  window.addEventListener("resize", onResize, { passive: true });
  vv?.addEventListener("resize", onResize, { passive: true });
  el.addEventListener("touchstart", onUserInteract, { passive: true, once: true });
  el.addEventListener("wheel", onUserInteract, { passive: true, once: true });
  el.addEventListener("pointerdown", onUserInteract, { passive: true, once: true });
  noteOpenScrollCleanup = () => {
    cancelAnimationFrame(raf1);
    if (raf2) cancelAnimationFrame(raf2);
    timers.forEach((t) => clearTimeout(t));
    window.removeEventListener("resize", onResize);
    vv?.removeEventListener("resize", onResize);
    el.removeEventListener("touchstart", onUserInteract);
    el.removeEventListener("wheel", onUserInteract);
    el.removeEventListener("pointerdown", onUserInteract);
  };
  scrollToEnd();
}
function openEntry(entry = null, kind = "notes", options = {}) {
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
  enhanceNativeSelect(form.elements.currency, { title: "选择币种" });
  form.elements.progress.value = entry?.data?.progress || 0;
  document.querySelector("#progress-value").textContent = `${form.elements.progress.value}%`;
  document.querySelector("#modal-eyebrow").textContent = selectedKind === "notes" ? formatFullDate(entry?.createdAt || entry?.updatedAt || new Date()) : entry ? `编辑${names[selectedKind]}` : `新建${names[selectedKind]}`;
  document.querySelector("#modal-title").textContent = selectedKind === "notes" ? (entry ? "编辑小记" : "写一则小记") : entry ? "继续整理这条记录" : "写下一点什么";
  const deleteBtn = document.querySelector("#delete-entry");
  deleteBtn.hidden = !entry;
  deleteBtn.dataset.entryId = entry?.id || "";
  deleteBtn.textContent = selectedKind === "notes" ? "移入回收箱" : "删除";
  const isExistingNote = Boolean(entry && selectedKind === "notes");
  ["#note-history-button", "#note-to-todo-button", "#note-to-knowledge-button"].forEach((selector) => {
    const button = document.querySelector(selector);
    if (!button) return;
    button.hidden = !isExistingNote;
    button.dataset.entryId = entry?.id || "";
  });
  renderNoteModalDerivedLinks(isExistingNote ? entry.id : "");
  document.querySelector("#entry-modal").classList.toggle("note-sheet-mode", selectedKind === "notes");
  document.querySelector("#entry-modal").classList.toggle("is-new-note", selectedKind === "notes" && !entry);
  setNoteSheetFormatExpanded(false);
  resetNoteModalAiState();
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
    closeNoteTagComboboxPopover();
    closeNoteTagAllDrawer({ restoreFocus: false });
    ensureModalNoteEditorBound();
    const modalEditor = document.querySelector("#modal-note-content");
    const voiceInitialHtml = !entry && options?.initialText
      ? esc(String(options.initialText).trim()).replace(/\n/g, "<br>")
      : "";
    modalEditor.innerHTML = entry ? noteDisplayHtml(entry) : voiceInitialHtml;
    const originalHtml = entry ? sanitizeNoteHtml(modalEditor.innerHTML) : "";
    const originalTags = entry?.tags ? [...entry.tags] : [];
    activeModalNoteState = { id: entry?.id || "", isNew: !entry, originalHtml, originalTags };
    renderNoteTagPicker(entry ? (entry.tags || []) : [DEFAULT_NOTE_TAG], "note-tag-picker", { autoDefault: !entry, promoteSelected: Boolean(entry) });
    cancelBtn.hidden = Boolean(entry);
    cancelBtn.textContent = "关闭";
    submitBtn.innerHTML = entry ? "完成 <span>✓</span>" : "保存小记 <span>↗</span>";
    submitBtn.setAttribute("aria-label", entry ? "完成" : "保存小记");
    submitBtn.setAttribute("title", entry ? "完成" : "保存小记");
  } else {
    closeNoteTagComboboxPopover();
    closeNoteTagAllDrawer({ restoreFocus: false });
    activeModalNoteState = null;
    cancelBtn.hidden = false;
    cancelBtn.textContent = "取消";
    submitBtn.innerHTML = "保存记录 <span>↗</span>";
  }
  showModal("entry-modal");
  if (selectedKind === "notes") {
    const modalEditor = document.querySelector("#modal-note-content");
    const modalTagInput = document.querySelector("#note-tag-picker .note-tag-add-input");
    if (modalTagInput) {
      syncNoteTagComboboxWidth(modalTagInput);
      requestAnimationFrame(() => syncNoteTagComboboxWidth(modalTagInput));
    }
    refreshMobileSheetImeMetrics("entry-modal");
    placeCaretAtEnd(modalEditor);
    if (entry) {
      if (modalEditor) modalEditor.scrollTop = modalEditor.scrollHeight;
      keepNoteEditorScrolledToEnd(modalEditor);
    } else {
      cancelNoteOpenAutoScroll();
      if (modalEditor) modalEditor.scrollTop = 0;
    }
  } else {
    cancelNoteOpenAutoScroll();
    form.elements.title.focus();
  }
}
function startNoteCapture() {
  if (window.matchMedia("(max-width: 700px)").matches) { openEntry(null, "notes"); return; }
  if (currentView !== "notes") setView("notes");
  requestAnimationFrame(() => document.querySelector("#inline-note-content")?.focus());
}
const NOTE_TAG_POPOVER_ID = "note-tag-combobox-popover";
const NOTE_TAG_HINT_TEXT = "直接点击单选，点击圆点为多选";
const NOTE_TAG_MATCH_HINT_TEXT = "已有匹配 · 直接点击单选，点击圆点为多选";
const NOTE_TAG_EMPTY_MATCH_HINT_TEXT = "无匹配 · 直接点击单选，点击圆点为多选";
const NOTE_TAG_CHECK_SVG = `<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>`;
const noteTagPickerState = new Map();
let activeNoteTagComboboxPickerId = "";
let noteTagComboboxEl = null;
let noteTagDrawerState = { open: false, multiMode: false, query: "" };

function getNoteTagPickerState(pickerId = "note-tag-picker") {
  let st = noteTagPickerState.get(pickerId);
  if (!st) {
    st = {
      selected: [DEFAULT_NOTE_TAG],
      autoDefault: true,
      promotedLeft: [],
      lastPopTag: "",
      multiMode: false,
      query: ""
    };
    noteTagPickerState.set(pickerId, st);
  }
  return st;
}

function isMobileNoteSheetPicker(pickerId) {
  if (pickerId !== "note-tag-picker") return false;
  const modal = document.getElementById("entry-modal");
  return Boolean(modal && !modal.hidden && modal.classList.contains("note-sheet-mode") && window.matchMedia("(max-width: 700px)").matches);
}

function getNoteEditorPlainTextForPicker(pickerId) {
  const editor = pickerId === "note-tag-picker-inline"
    ? document.getElementById("inline-note-content")
    : document.getElementById("modal-note-content");
  if (!editor) return "";
  return notePlainText(editor.innerHTML, true);
}

function focusNoteEditorForPicker(pickerId) {
  const editor = pickerId === "note-tag-picker-inline"
    ? document.getElementById("inline-note-content")
    : document.getElementById("modal-note-content");
  if (editor) placeCaretAtEnd(editor);
}

function scrollNoteTagBarToStart(pickerId) {
  const picker = document.getElementById(pickerId);
  const scroller = picker?.querySelector(".note-tag-scroll");
  if (scroller && scroller.scrollLeft > 0) {
    try {
      scroller.scrollTo({ left: 0, behavior: "smooth" });
    } catch {
      scroller.scrollLeft = 0;
    }
  }
}

function getOrderedTagsForNotePicker(pickerId) {
  const st = getNoteTagPickerState(pickerId);
  const base = getOrderedNoteTags();
  if (st.autoDefault || !st.promotedLeft.length) return base;
  const selSet = new Set(st.selected);
  const promoted = st.promotedLeft.filter((tag) => selSet.has(tag) && base.includes(tag));
  if (!promoted.length) return base;
  const promotedSet = new Set(promoted);
  return [...promoted, ...base.filter((tag) => !promotedSet.has(tag))];
}

function formatTagStatMeta(stat) {
  const count = stat?.count || 0;
  const rel = formatRelativeTagTime(stat?.latestAt || 0);
  if (count > 0 && rel) return `${count}条 · ${rel}`;
  if (count > 0) return `${count}条`;
  return "未使用";
}

function syncPickerStateSideEffects(pickerId) {
  const picker = document.getElementById(pickerId);
  const st = getNoteTagPickerState(pickerId);
  if (picker) picker.dataset.autoDefaultTag = st.autoDefault ? "1" : "0";
  if (pickerId === "note-tag-picker-inline") {
    inlineNoteTags = st.autoDefault ? [] : [...st.selected];
  }
  syncNoteDraftsSnapshot();
}

function ensureTagExistsAndPersist(rawName) {
  const requested = normalizeTagQuery(rawName);
  if (!requested) return { tag: "", created: false };
  const existing = noteTags.find((item) => item.toLocaleLowerCase() === requested.toLocaleLowerCase());
  if (existing) return { tag: existing, created: false };
  noteTags = [...noteTags, requested];
  persistNoteTagsLocal();
  void saveNoteTagsRemote();
  return { tag: requested, created: true };
}

function selectNoteTagInState(pickerId, rawName, { promoteLeft = false } = {}) {
  const { tag, created } = ensureTagExistsAndPersist(rawName);
  if (!tag) return { tag: "", created: false };
  const st = getNoteTagPickerState(pickerId);
  if (st.autoDefault && tag !== DEFAULT_NOTE_TAG) {
    st.selected = st.selected.filter((item) => item !== DEFAULT_NOTE_TAG);
    st.autoDefault = false;
  } else if (st.autoDefault && tag === DEFAULT_NOTE_TAG) {
    st.autoDefault = false;
  }
  if (!st.selected.includes(tag)) {
    st.selected = [...st.selected, tag];
  }
  if (promoteLeft) {
    st.promotedLeft = [tag, ...st.promotedLeft.filter((item) => item !== tag)];
    st.lastPopTag = tag;
  }
  syncPickerStateSideEffects(pickerId);
  return { tag, created };
}

function toggleNoteTagInState(pickerId, tagName, { promoteLeft = false } = {}) {
  const st = getNoteTagPickerState(pickerId);
  const isActivelySelected = !st.autoDefault && st.selected.includes(tagName);
  const isUntouchedDefault = st.autoDefault && tagName === DEFAULT_NOTE_TAG && st.selected.includes(DEFAULT_NOTE_TAG);
  if (isActivelySelected || isUntouchedDefault) {
    if (isUntouchedDefault) st.autoDefault = false;
    st.selected = st.selected.filter((item) => item !== tagName);
    st.promotedLeft = st.promotedLeft.filter((item) => item !== tagName);
    if (!st.selected.length) {
      st.selected = [DEFAULT_NOTE_TAG];
      st.autoDefault = true;
    }
    syncPickerStateSideEffects(pickerId);
    return { selected: false, created: false, tag: tagName };
  }
  const res = selectNoteTagInState(pickerId, tagName, { promoteLeft });
  return { selected: Boolean(res.tag), created: res.created, tag: res.tag };
}

function closeNoteTagComboboxPopover(reason = "manual") {
  OverlayStore.closePopoverIf(NOTE_TAG_POPOVER_ID, reason);
}

function ensureNoteTagComboboxElement() {
  if (noteTagComboboxEl) return noteTagComboboxEl;
  const el = document.createElement("div");
  el.id = NOTE_TAG_POPOVER_ID;
  el.className = "note-tag-combobox-popover";
  el.setAttribute("role", "listbox");
  el.setAttribute("aria-label", "选择或新建标签");
  el.hidden = true;
  noteTagComboboxEl = el;
  return el;
}

function positionNoteTagComboboxPopover(popEl, anchorEl, pickerId) {
  if (!popEl) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobileSheet = isMobileNoteSheetPicker(pickerId);

  if (isMobileSheet) {
    const modalPanel = document.querySelector("#entry-modal .modal");
    const sheetRect = modalPanel?.getBoundingClientRect();
    const width = sheetRect && sheetRect.width > 0 ? sheetRect.width : vw;
    const left = sheetRect && sheetRect.width > 0 ? sheetRect.left : 0;
    const gap = 10;
    const topSafe = 12;
    const sheetTop = sheetRect ? sheetRect.top : vh * 0.5;
    const availAbove = Math.max(128, sheetTop - topSafe - gap);
    const maxH = Math.min(268, availAbove);

    popEl.classList.add("is-mobile-above-sheet");
    popEl.style.position = "fixed";
    popEl.style.width = `${Math.round(width)}px`;
    popEl.style.maxHeight = `${Math.round(maxH)}px`;
    popEl.style.left = `${Math.round(left)}px`;
    popEl.style.right = "auto";
    const actualH = Math.min(maxH, Math.max(88, popEl.offsetHeight || popEl.scrollHeight || maxH));
    const top = Math.max(topSafe, sheetTop - actualH - gap);
    popEl.style.top = `${Math.round(top)}px`;
    popEl.style.bottom = "auto";
    return;
  }

  popEl.classList.remove("is-mobile-above-sheet");
  const margin = 10;
  const width = Math.min(380, vw - margin * 2);
  popEl.style.position = "fixed";
  popEl.style.width = `${Math.round(width)}px`;

  const rect = anchorEl?.isConnected ? anchorEl.getBoundingClientRect() : null;
  if (!rect) {
    popEl.style.maxHeight = "280px";
    popEl.style.left = `${Math.round((vw - width) / 2)}px`;
    popEl.style.top = `${Math.round(vh * 0.25)}px`;
    popEl.style.right = "auto";
    popEl.style.bottom = "auto";
    return;
  }

  const gap = 6;
  const spaceBelow = vh - rect.bottom - gap - margin;
  const spaceAbove = rect.top - gap - margin;
  const preferAbove = spaceBelow < 210 && spaceAbove > spaceBelow;
  const avail = Math.max(150, preferAbove ? spaceAbove : spaceBelow);
  const maxH = Math.min(300, avail);
  popEl.style.maxHeight = `${Math.round(maxH)}px`;

  const actualH = Math.min(maxH, Math.max(96, popEl.scrollHeight || maxH));
  const left = Math.max(margin, Math.min(vw - width - margin, rect.left));
  const top = preferAbove
    ? Math.max(margin, rect.top - actualH - gap)
    : Math.min(vh - actualH - margin, rect.bottom + gap);

  popEl.style.left = `${Math.round(left)}px`;
  popEl.style.top = `${Math.round(top)}px`;
  popEl.style.right = "auto";
  popEl.style.bottom = "auto";
}

function buildTagOptionRowHtml({ tag, hlIndices = [], metaText = "", isSelected = false, isFocused = false, isExact = false, isDrawer = false }) {
  return `<div class="note-tag-opt-row${isDrawer ? " is-drawer" : ""}">
    <button type="button" class="note-tag-opt-main${isFocused ? " is-focused" : ""}" data-tag-opt-pick="${esc(tag)}">
      <span class="note-tag-opt-label"><span class="note-tag-opt-hash">#</span>${highlightMatchedTagHtml(tag, hlIndices, esc)}${isExact ? `<span class="note-tag-opt-exact">已有</span>` : ""}</span>
      <span class="note-tag-opt-meta">${esc(metaText)}</span>
    </button>
    <button type="button" class="note-tag-opt-check" data-tag-opt-multi="${esc(tag)}" aria-label="多选 ${esc(tag)}" aria-pressed="${isSelected}">
      <span class="note-tag-check-circle${isSelected ? " is-checked" : ""}">${isSelected ? NOTE_TAG_CHECK_SVG : ""}</span>
    </button>
  </div>`;
}

function buildTagCreateRowHtml(query, { isHero = false, isDrawer = false } = {}) {
  const label = isHero ? `＋ 新建并关联「# ${esc(query)}」` : `＋ 新建「# ${esc(query)}」`;
  return `<div class="note-tag-opt-row note-tag-create-row${isHero ? " is-create-hero" : " is-create-weak"}${isDrawer ? " is-drawer" : ""}">
    <button type="button" class="note-tag-opt-main" data-tag-create-pick="${esc(query)}">
      <span class="note-tag-opt-label note-tag-create-label">${label}</span>
      ${isHero ? `<span class="note-tag-opt-meta note-tag-create-enter" aria-hidden="true">↵</span>` : ""}
    </button>
    <button type="button" class="note-tag-opt-check" data-tag-create-multi="${esc(query)}" aria-label="新建 ${esc(query)} 并继续搜索">
      <span class="note-tag-check-circle"></span>
    </button>
  </div>`;
}

function renderNoteTagComboboxContent(pickerId) {
  const popEl = ensureNoteTagComboboxElement();
  const st = getNoteTagPickerState(pickerId);
  const stats = getNoteTagStats();
  const activeSelected = st.autoDefault ? [] : st.selected;
  const selSet = new Set(activeSelected);
  const { query, matches, exactMatch } = searchNoteTags(noteTags, st.query, stats);
  const isMobileSheet = isMobileNoteSheetPicker(pickerId);

  const headerHint = !query
    ? NOTE_TAG_HINT_TEXT
    : (matches.length > 0 ? NOTE_TAG_MATCH_HINT_TEXT : NOTE_TAG_EMPTY_MATCH_HINT_TEXT);

  const headerRightHtml = st.multiMode
    ? `<button type="button" class="note-tag-pop-done" data-pop-done="1">完成${activeSelected.length ? ` (${activeSelected.length})` : ""}</button>`
    : `${isMobileSheet ? `<button type="button" class="note-tag-pop-all" data-pop-open-all="1">全部 (${noteTags.length}) ›</button>` : ""}<button type="button" class="note-tag-pop-close" data-pop-close="1" aria-label="关闭">×</button>`;

  let bodyHtml = "";
  if (!query) {
    const noteText = getNoteEditorPlainTextForPicker(pickerId);
    const recs = getContentTagRecommendations(noteText, noteTags, selSet, DEFAULT_NOTE_TAGS, stats);
    if (recs.length) {
      bodyHtml += `<div class="note-tag-pop-recs"><div class="note-tag-pop-section-label">关联推荐 · 来自正文</div><div class="note-tag-pop-rec-pills">${recs.map((tag) => `<button type="button" class="note-tag-rec-pill" data-tag-rec-pick="${esc(tag)}"># ${esc(tag)}</button>`).join("")}</div></div>`;
    }
    const azTags = sortNoteTagsAZ(noteTags);
    bodyHtml += `<div class="note-tag-pop-list">${azTags.map((tag) => buildTagOptionRowHtml({
      tag,
      metaText: formatTagStatMeta(stats.get(tag)),
      isSelected: selSet.has(tag)
    })).join("")}</div>`;
  } else if (matches.length > 0) {
    bodyHtml += `<div class="note-tag-pop-list">${matches.map((m, idx) => buildTagOptionRowHtml({
      tag: m.tag,
      hlIndices: m.indices,
      metaText: formatTagStatMeta({ count: m.count, latestAt: m.latestAt }),
      isSelected: selSet.has(m.tag),
      isFocused: idx === 0,
      isExact: m.exact
    })).join("")}</div>`;
    if (!exactMatch) {
      bodyHtml += `<div class="note-tag-pop-create-foot">${buildTagCreateRowHtml(query, { isHero: false })}</div>`;
    }
  } else {
    bodyHtml += `<div class="note-tag-pop-empty-create">${buildTagCreateRowHtml(query, { isHero: true })}</div>`;
  }

  // On mobile sheet, keep a persistent search/create input inside the popover so the old tag row is unnecessary
  if (isMobileSheet) {
    let searchWrap = popEl.querySelector(".note-tag-pop-search-wrap");
    let bodyBox = popEl.querySelector(".note-tag-pop-body-box");
    if (!searchWrap || !bodyBox) {
      popEl.innerHTML = `<div class="note-tag-pop-search-wrap"><svg viewBox="0 0 24 24" width="14.5" height="14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="text" id="note-tag-pop-search-input" class="note-tag-pop-search-input" placeholder="搜索或新建标签（支持拼音）" autocomplete="off" enterkeyhint="done" aria-label="搜索或新建标签" /><button type="button" class="note-tag-pop-search-clear" data-pop-search-clear aria-label="清空" hidden>×</button></div><div class="note-tag-pop-body-box"></div>`;
      searchWrap = popEl.querySelector(".note-tag-pop-search-wrap");
      bodyBox = popEl.querySelector(".note-tag-pop-body-box");
      const popInput = searchWrap.querySelector("#note-tag-pop-search-input");
      const popClear = searchWrap.querySelector("[data-pop-search-clear]");
      popInput.addEventListener("input", () => {
        const curSt = getNoteTagPickerState(activeNoteTagComboboxPickerId || pickerId);
        curSt.query = popInput.value;
        if (popClear) popClear.hidden = !popInput.value;
        renderNoteTagComboboxContent(activeNoteTagComboboxPickerId || pickerId);
        OverlayStore.repositionActivePopover();
      });
      popInput.addEventListener("keydown", (event) => {
        if (event.isComposing) return;
        const pid = activeNoteTagComboboxPickerId || pickerId;
        if (event.key === "Enter") {
          event.preventDefault();
          handleNoteTagComboboxEnter(pid);
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeNoteTagComboboxPopover("escape");
        }
      });
      popClear?.addEventListener("click", () => {
        const pid = activeNoteTagComboboxPickerId || pickerId;
        const curSt = getNoteTagPickerState(pid);
        curSt.query = "";
        popInput.value = "";
        popClear.hidden = true;
        renderNoteTagComboboxContent(pid);
        OverlayStore.repositionActivePopover();
        popInput.focus({ preventScroll: true });
      });
    }
    const popInput = searchWrap.querySelector("#note-tag-pop-search-input");
    const popClear = searchWrap.querySelector("[data-pop-search-clear]");
    if (popInput && document.activeElement !== popInput && popInput.value !== st.query) {
      popInput.value = st.query || "";
    }
    if (popClear) popClear.hidden = !st.query;
    bodyBox.innerHTML = `<div class="note-tag-pop-head"><span class="note-tag-pop-hint">${esc(headerHint)}</span><div class="note-tag-pop-head-actions">${headerRightHtml}</div></div>${bodyHtml}`;
  } else {
    popEl.innerHTML = `<div class="note-tag-pop-head"><span class="note-tag-pop-hint">${esc(headerHint)}</span><div class="note-tag-pop-head-actions">${headerRightHtml}</div></div>${bodyHtml}`;
  }

  const actionRoot = isMobileSheet ? (popEl.querySelector(".note-tag-pop-body-box") || popEl) : popEl;

  // Prevent stealing focus from the combobox input when clicking buttons inside the popover
  actionRoot.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("mousedown", (event) => event.preventDefault());
  });

  const clearAndRefocusInput = () => {
    st.query = "";
    const popSearch = popEl.querySelector("#note-tag-pop-search-input");
    if (popSearch) {
      popSearch.value = "";
      const clr = popEl.querySelector("[data-pop-search-clear]");
      if (clr) clr.hidden = true;
      popSearch.focus({ preventScroll: true });
      return;
    }
    const picker = document.getElementById(pickerId);
    const input = picker?.querySelector(".note-tag-add-input");
    if (input) {
      input.value = "";
      syncNoteTagComboboxWidth(input);
      input.focus();
    }
  };

  actionRoot.querySelector("[data-pop-close]")?.addEventListener("click", () => {
    closeNoteTagComboboxPopover("close-btn");
  });
  actionRoot.querySelector("[data-pop-done]")?.addEventListener("click", () => {
    closeNoteTagComboboxPopover("done-btn");
    scrollNoteTagBarToStart(pickerId);
    focusNoteEditorForPicker(pickerId);
  });
  actionRoot.querySelector("[data-pop-open-all]")?.addEventListener("click", () => {
    const initialQuery = st.query;
    closeNoteTagComboboxPopover("open-all-drawer");
    openNoteTagAllDrawer(initialQuery);
  });

  actionRoot.querySelectorAll("[data-tag-rec-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tagRecPick;
      if (!tag) return;
      selectNoteTagInState(pickerId, tag, { promoteLeft: true });
      renderNoteTagPillsOnly(pickerId);
      scrollNoteTagBarToStart(pickerId);
      if (st.multiMode) {
        clearAndRefocusInput();
        renderNoteTagComboboxContent(pickerId);
        OverlayStore.repositionActivePopover();
      } else {
        closeNoteTagComboboxPopover("select-rec");
        focusNoteEditorForPicker(pickerId);
      }
    });
  });

  // Left body click = Single-select & Go (unless already selected -> unselect & stay briefly)
  actionRoot.querySelectorAll("[data-tag-opt-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tagOptPick;
      if (!tag) return;
      const alreadyActive = !st.autoDefault && st.selected.includes(tag);
      if (alreadyActive) {
        toggleNoteTagInState(pickerId, tag, { promoteLeft: true });
        renderNoteTagPillsOnly(pickerId);
        renderNoteTagComboboxContent(pickerId);
        OverlayStore.repositionActivePopover();
        return;
      }
      selectNoteTagInState(pickerId, tag, { promoteLeft: true });
      renderNoteTagPillsOnly(pickerId);
      scrollNoteTagBarToStart(pickerId);
      closeNoteTagComboboxPopover("select-single");
      focusNoteEditorForPicker(pickerId);
    });
  });

  // Right circle click = Multi-select & Stay (clear input so user can immediately search next!)
  actionRoot.querySelectorAll("[data-tag-opt-multi]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const tag = btn.dataset.tagOptMulti;
      if (!tag) return;
      st.multiMode = true;
      toggleNoteTagInState(pickerId, tag, { promoteLeft: true });
      renderNoteTagPillsOnly(pickerId);
      scrollNoteTagBarToStart(pickerId);
      clearAndRefocusInput();
      renderNoteTagComboboxContent(pickerId);
      OverlayStore.repositionActivePopover();
    });
  });

  // Create row left body = Create & Go
  actionRoot.querySelectorAll("[data-tag-create-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.dataset.tagCreatePick;
      const { tag, created } = selectNoteTagInState(pickerId, raw, { promoteLeft: true });
      if (!tag) return;
      renderNoteTagPillsOnly(pickerId);
      scrollNoteTagBarToStart(pickerId);
      closeNoteTagComboboxPopover("create-single");
      focusNoteEditorForPicker(pickerId);
      if (created) showToast(`已新建并选中「# ${tag}」`);
    });
  });

  // Create row right circle = Create & Stay (clear input to continue searching next!)
  actionRoot.querySelectorAll("[data-tag-create-multi]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const raw = btn.dataset.tagCreateMulti;
      st.multiMode = true;
      const { tag, created } = selectNoteTagInState(pickerId, raw, { promoteLeft: true });
      if (!tag) return;
      renderNoteTagPillsOnly(pickerId);
      scrollNoteTagBarToStart(pickerId);
      clearAndRefocusInput();
      renderNoteTagComboboxContent(pickerId);
      OverlayStore.repositionActivePopover();
      if (created) showToast(`已新建「# ${tag}」，可继续搜下一个`);
    });
  });
}

function openNoteTagComboboxPopover(pickerId, { anchorEl: customAnchor = null, focusSearch = false } = {}) {
  const picker = document.getElementById(pickerId);
  const input = picker?.querySelector(".note-tag-add-input");
  const triggerBtn = pickerId === "note-tag-picker" ? document.getElementById("note-tag-trigger-btn") : null;
  const effectiveAnchor = customAnchor || input || triggerBtn;
  if (!picker || !effectiveAnchor) return;
  const popEl = ensureNoteTagComboboxElement();
  activeNoteTagComboboxPickerId = pickerId;
  const isMobileSheet = isMobileNoteSheetPicker(pickerId);
  const entryModal = document.getElementById("entry-modal");
  if (isMobileSheet && entryModal) {
    entryModal.classList.add("is-tag-pop-open");
  }
  renderNoteTagComboboxContent(pickerId);

  OverlayStore.openPopover({
    id: NOTE_TAG_POPOVER_ID,
    type: NOTE_TAG_POPOVER_ID,
    el: popEl,
    anchorEl: effectiveAnchor,
    ownerModalId: pickerId === "note-tag-picker" ? "entry-modal" : null,
    updateIfSame: true,
    closeOnScroll: pickerId === "note-tag-picker-inline",
    containsTarget: (target) => Boolean(picker.contains(target) || (triggerBtn && triggerBtn.contains(target))),
    positionFn: (el, anchor) => positionNoteTagComboboxPopover(el, anchor, pickerId),
    onClose: () => {
      const st = getNoteTagPickerState(pickerId);
      st.multiMode = false;
      st.query = "";
      const curPicker = document.getElementById(pickerId);
      const curInput = curPicker?.querySelector(".note-tag-add-input");
      if (curInput) {
        curInput.value = "";
        curInput.classList.remove("is-pop-open");
        syncNoteTagComboboxWidth(curInput);
      }
      if (triggerBtn) triggerBtn.classList.remove("is-active");
      if (activeNoteTagComboboxPickerId === pickerId) {
        activeNoteTagComboboxPickerId = "";
      }
      if (pickerId === "note-tag-picker") {
        document.getElementById("entry-modal")?.classList.remove("is-tag-pop-open");
        requestAnimationFrame(() => refreshMobileSheetImeMetrics("entry-modal"));
      }
    }
  });

  if (input) input.classList.add("is-pop-open");
  if (triggerBtn) triggerBtn.classList.add("is-active");
  requestAnimationFrame(() => {
    OverlayStore.repositionActivePopover();
    if (isMobileSheet) {
      refreshMobileSheetImeMetrics("entry-modal");
      if (focusSearch) {
        const popInput = popEl.querySelector("#note-tag-pop-search-input");
        popInput?.focus({ preventScroll: true });
      }
    }
  });
}

function handleNoteTagComboboxEnter(pickerId) {
  const st = getNoteTagPickerState(pickerId);
  const stats = getNoteTagStats();
  const { query, matches, exactMatch } = searchNoteTags(noteTags, st.query, stats);
  if (!query) return;
  const target = exactMatch ? exactMatch.tag : (matches.length ? matches[0].tag : query);
  const { tag, created } = selectNoteTagInState(pickerId, target, { promoteLeft: true });
  if (!tag) return;
  renderNoteTagPillsOnly(pickerId);
  scrollNoteTagBarToStart(pickerId);
  if (st.multiMode) {
    const picker = document.getElementById(pickerId);
    const input = picker?.querySelector(".note-tag-add-input");
    st.query = "";
    if (input) {
      input.value = "";
      syncNoteTagComboboxWidth(input);
      input.focus();
    }
    renderNoteTagComboboxContent(pickerId);
    OverlayStore.repositionActivePopover();
  } else {
    closeNoteTagComboboxPopover("enter-commit");
    focusNoteEditorForPicker(pickerId);
  }
  if (created) showToast(`已新建并选中「# ${tag}」`);
}

// ---------- Mobile Single-Backdrop All-Tags Drawer (inside #entry-modal .modal) ----------
function ensureNoteTagAllDrawerElement() {
  const modalPanel = document.querySelector("#entry-modal .modal");
  if (!modalPanel) return null;
  let drawer = modalPanel.querySelector("#note-tag-all-drawer");
  if (drawer) return drawer;
  drawer = document.createElement("div");
  drawer.id = "note-tag-all-drawer";
  drawer.className = "note-tag-all-drawer";
  drawer.hidden = true;
  drawer.innerHTML = `
    <div class="note-tag-drawer-handle" aria-hidden="true"><span></span></div>
    <div class="note-tag-drawer-head">
      <h3 class="note-tag-drawer-title">全部标签</h3>
      <div class="note-tag-drawer-head-right" id="note-tag-drawer-head-right"></div>
    </div>
    <div class="note-tag-drawer-search">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input type="text" id="note-tag-drawer-input" placeholder="搜索标签（支持拼音）或新建..." autocomplete="off" enterkeyhint="search" aria-label="搜索全部标签或新建" />
      <button type="button" id="note-tag-drawer-clear" class="note-tag-drawer-clear" aria-label="清空搜索" hidden>×</button>
    </div>
    <div class="note-tag-drawer-chips" id="note-tag-drawer-chips" hidden></div>
    <div class="note-tag-drawer-hint-bar" id="note-tag-drawer-hint-bar"></div>
    <div class="note-tag-drawer-list" id="note-tag-drawer-list"></div>
  `;
  modalPanel.appendChild(drawer);

  const input = drawer.querySelector("#note-tag-drawer-input");
  const clearBtn = drawer.querySelector("#note-tag-drawer-clear");
  const listEl = drawer.querySelector("#note-tag-drawer-list");

  input.addEventListener("input", () => {
    noteTagDrawerState.query = input.value;
    renderNoteTagAllDrawerBody();
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      handleNoteTagAllDrawerEnter();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeNoteTagAllDrawer();
    }
  });
  clearBtn.addEventListener("click", () => {
    noteTagDrawerState.query = "";
    input.value = "";
    renderNoteTagAllDrawerBody();
    input.focus();
  });

  // Scroll-to-dismiss mobile keyboard so full A-Z list opens up
  let lastBlurAt = 0;
  const blurOnListScroll = () => {
    if (document.activeElement !== input) return;
    const now = Date.now();
    if (now - lastBlurAt < 280) return;
    lastBlurAt = now;
    input.blur();
  };
  listEl.addEventListener("scroll", () => {
    if (listEl.scrollTop > 10) blurOnListScroll();
  }, { passive: true });
  listEl.addEventListener("touchmove", blurOnListScroll, { passive: true });

  return drawer;
}

function renderNoteTagAllDrawerBody() {
  const drawer = document.getElementById("note-tag-all-drawer");
  if (!drawer || drawer.hidden) return;
  const st = getNoteTagPickerState("note-tag-picker");
  const stats = getNoteTagStats();
  const activeSelected = st.autoDefault ? [] : st.selected;
  const selSet = new Set(activeSelected);
  const { query, matches, exactMatch } = searchNoteTags(noteTags, noteTagDrawerState.query, stats);

  const input = drawer.querySelector("#note-tag-drawer-input");
  const clearBtn = drawer.querySelector("#note-tag-drawer-clear");
  if (input) {
    input.placeholder = noteTagDrawerState.multiMode ? "搜索或新建下一个标签..." : "搜索标签（支持拼音）或新建...";
    if (input.value !== noteTagDrawerState.query) input.value = noteTagDrawerState.query;
  }
  if (clearBtn) clearBtn.hidden = !noteTagDrawerState.query;

  const headRight = drawer.querySelector("#note-tag-drawer-head-right");
  headRight.innerHTML = noteTagDrawerState.multiMode
    ? `<button type="button" class="note-tag-drawer-done" data-drawer-done="1">完成${activeSelected.length ? ` (${activeSelected.length})` : ""}</button>`
    : `<button type="button" class="app-sheet-close" data-drawer-close="1" aria-label="返回正文">×</button>`;
  headRight.querySelector("[data-drawer-close]")?.addEventListener("click", () => closeNoteTagAllDrawer());
  headRight.querySelector("[data-drawer-done]")?.addEventListener("click", () => closeNoteTagAllDrawer());

  const chipsEl = drawer.querySelector("#note-tag-drawer-chips");
  if (activeSelected.length > 0) {
    chipsEl.hidden = false;
    chipsEl.innerHTML = activeSelected.map((tag) => `<button type="button" class="note-tag-drawer-chip" data-drawer-remove="${esc(tag)}"><span># ${esc(tag)}</span><span aria-hidden="true">×</span></button>`).join("");
    chipsEl.querySelectorAll("[data-drawer-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toggleNoteTagInState("note-tag-picker", btn.dataset.drawerRemove, { promoteLeft: true });
        renderNoteTagPillsOnly("note-tag-picker");
        renderNoteTagAllDrawerBody();
      });
    });
  } else {
    chipsEl.hidden = true;
    chipsEl.innerHTML = "";
  }

  const hintBar = drawer.querySelector("#note-tag-drawer-hint-bar");
  hintBar.innerHTML = `<span>${esc(!query ? NOTE_TAG_HINT_TEXT : (matches.length > 0 ? NOTE_TAG_MATCH_HINT_TEXT : NOTE_TAG_EMPTY_MATCH_HINT_TEXT))}</span>${!query ? `<span class="note-tag-drawer-az">A–Z</span>` : ""}`;

  const listEl = drawer.querySelector("#note-tag-drawer-list");
  let html = "";
  if (!query) {
    const noteText = getNoteEditorPlainTextForPicker("note-tag-picker");
    const recs = getContentTagRecommendations(noteText, noteTags, selSet, DEFAULT_NOTE_TAGS, stats);
    if (recs.length) {
      html += `<div class="note-tag-drawer-recs"><div class="note-tag-pop-section-label">关联推荐 · 来自正文</div><div class="note-tag-pop-rec-pills">${recs.map((tag) => `<button type="button" class="note-tag-rec-pill" data-drawer-rec="${esc(tag)}"># ${esc(tag)}</button>`).join("")}</div></div>`;
    }
    const azTags = sortNoteTagsAZ(noteTags);
    html += azTags.map((tag) => buildTagOptionRowHtml({
      tag,
      metaText: formatTagStatMeta(stats.get(tag)),
      isSelected: selSet.has(tag),
      isDrawer: true
    })).join("");
  } else if (matches.length > 0) {
    html += matches.map((m, idx) => buildTagOptionRowHtml({
      tag: m.tag,
      hlIndices: m.indices,
      metaText: formatTagStatMeta({ count: m.count, latestAt: m.latestAt }),
      isSelected: selSet.has(m.tag),
      isFocused: idx === 0,
      isExact: m.exact,
      isDrawer: true
    })).join("");
    if (!exactMatch) {
      html += `<div class="note-tag-drawer-create-wrap">${buildTagCreateRowHtml(query, { isHero: false, isDrawer: true })}</div>`;
    }
  } else {
    html += `<div class="note-tag-drawer-create-wrap">${buildTagCreateRowHtml(query, { isHero: true, isDrawer: true })}</div>`;
  }

  listEl.innerHTML = html;

  const clearDrawerInput = () => {
    noteTagDrawerState.query = "";
    if (input) input.value = "";
  };

  listEl.querySelectorAll("[data-drawer-rec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.drawerRec;
      if (!tag) return;
      selectNoteTagInState("note-tag-picker", tag, { promoteLeft: true });
      renderNoteTagPillsOnly("note-tag-picker");
      if (noteTagDrawerState.multiMode) {
        renderNoteTagAllDrawerBody();
      } else {
        closeNoteTagAllDrawer();
      }
    });
  });

  listEl.querySelectorAll("[data-tag-opt-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tagOptPick;
      if (!tag) return;
      const alreadyActive = !st.autoDefault && st.selected.includes(tag);
      if (alreadyActive) {
        toggleNoteTagInState("note-tag-picker", tag, { promoteLeft: true });
        renderNoteTagPillsOnly("note-tag-picker");
        renderNoteTagAllDrawerBody();
        return;
      }
      selectNoteTagInState("note-tag-picker", tag, { promoteLeft: true });
      renderNoteTagPillsOnly("note-tag-picker");
      closeNoteTagAllDrawer();
    });
  });

  listEl.querySelectorAll("[data-tag-opt-multi]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const tag = btn.dataset.tagOptMulti;
      if (!tag) return;
      noteTagDrawerState.multiMode = true;
      toggleNoteTagInState("note-tag-picker", tag, { promoteLeft: true });
      renderNoteTagPillsOnly("note-tag-picker");
      clearDrawerInput();
      renderNoteTagAllDrawerBody();
    });
  });

  listEl.querySelectorAll("[data-tag-create-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const { tag, created } = selectNoteTagInState("note-tag-picker", btn.dataset.tagCreatePick, { promoteLeft: true });
      if (!tag) return;
      renderNoteTagPillsOnly("note-tag-picker");
      closeNoteTagAllDrawer();
      if (created) showToast(`已新建并选中「# ${tag}」`);
    });
  });

  listEl.querySelectorAll("[data-tag-create-multi]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      noteTagDrawerState.multiMode = true;
      const { tag, created } = selectNoteTagInState("note-tag-picker", btn.dataset.tagCreateMulti, { promoteLeft: true });
      if (!tag) return;
      renderNoteTagPillsOnly("note-tag-picker");
      clearDrawerInput();
      renderNoteTagAllDrawerBody();
      if (created) showToast(`已新建「# ${tag}」，可继续搜下一个`);
    });
  });
}

function handleNoteTagAllDrawerEnter() {
  const stats = getNoteTagStats();
  const { query, matches, exactMatch } = searchNoteTags(noteTags, noteTagDrawerState.query, stats);
  if (!query) return;
  const target = exactMatch ? exactMatch.tag : (matches.length ? matches[0].tag : query);
  const { tag, created } = selectNoteTagInState("note-tag-picker", target, { promoteLeft: true });
  if (!tag) return;
  renderNoteTagPillsOnly("note-tag-picker");
  if (noteTagDrawerState.multiMode) {
    noteTagDrawerState.query = "";
    renderNoteTagAllDrawerBody();
  } else {
    closeNoteTagAllDrawer();
  }
  if (created) showToast(`已新建并选中「# ${tag}」`);
}

function openNoteTagAllDrawer(initialQuery = "") {
  const modal = document.getElementById("entry-modal");
  if (!modal || modal.hidden) return;
  const drawer = ensureNoteTagAllDrawerElement();
  if (!drawer) return;
  const st = getNoteTagPickerState("note-tag-picker");
  const activeCount = st.autoDefault ? 0 : st.selected.length;
  noteTagDrawerState = {
    open: true,
    multiMode: activeCount >= 2,
    query: String(initialQuery || "")
  };
  modal.classList.add("is-tag-drawer-open");
  drawer.hidden = false;
  renderNoteTagAllDrawerBody();
  requestAnimationFrame(() => {
    refreshMobileSheetImeMetrics("entry-modal");
    const input = drawer.querySelector("#note-tag-drawer-input");
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
}

function closeNoteTagAllDrawer({ restoreFocus = true } = {}) {
  const modal = document.getElementById("entry-modal");
  const drawer = document.getElementById("note-tag-all-drawer");
  const wasOpen = noteTagDrawerState.open || Boolean(modal?.classList.contains("is-tag-drawer-open"));
  noteTagDrawerState = { open: false, multiMode: false, query: "" };
  if (drawer) drawer.hidden = true;
  if (modal) modal.classList.remove("is-tag-drawer-open");
  if (!wasOpen) return false;
  const st = getNoteTagPickerState("note-tag-picker");
  if (!st.autoDefault && st.selected.length) {
    st.promotedLeft = [...st.selected];
    renderNoteTagPillsOnly("note-tag-picker");
    scrollNoteTagBarToStart("note-tag-picker");
  }
  requestAnimationFrame(() => {
    refreshMobileSheetImeMetrics("entry-modal");
    if (restoreFocus) focusNoteEditorForPicker("note-tag-picker");
  });
  return true;
}

function closeNoteTagAllDrawerIfOpen() {
  if (!noteTagDrawerState.open) return false;
  return closeNoteTagAllDrawer({ restoreFocus: true });
}

let noteTagInputSizer = null;
function measureNoteTagInputTextWidth(input, text) {
  if (!input) return 0;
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
  noteTagInputSizer.textContent = text;
  const textWidth = noteTagInputSizer.getBoundingClientRect().width;
  const chrome =
    (parseFloat(style.paddingLeft) || 0) +
    (parseFloat(style.paddingRight) || 0) +
    (parseFloat(style.borderLeftWidth) || 0) +
    (parseFloat(style.borderRightWidth) || 0) +
    2;
  return Math.ceil(textWidth + chrome);
}
function syncNoteTagInputWidth(input) {
  if (!input) return;
  input.style.width = `${measureNoteTagInputTextWidth(input, input.value || input.placeholder || "")}px`;
}

// Scheme 1 width behavior: tight fit to placeholder on idle/empty focus (zero right dead space), smoothly widens as user types!
function syncNoteTagComboboxWidth(input) {
  if (!input) return;
  const placeholderWidth = measureNoteTagInputTextWidth(input, input.placeholder || "＋ 搜/建");
  const valueWidth = input.value ? measureNoteTagInputTextWidth(input, input.value) : 0;
  input.style.width = `${Math.max(placeholderWidth, valueWidth)}px`;
}

function selectedNoteTags(pickerId = "note-tag-picker") {
  const st = noteTagPickerState.get(pickerId);
  if (st) return [...st.selected];
  return [...document.querySelectorAll(`#${pickerId} [aria-pressed=true]`)].map((button) => button.dataset.tag);
}

function renderNoteTagPillsOnly(pickerId = "note-tag-picker") {
  const picker = document.getElementById(pickerId);
  const scroller = picker?.querySelector(".note-tag-scroll");
  if (!picker || !scroller) return;
  const st = getNoteTagPickerState(pickerId);
  const selectedSet = new Set(st.selected);
  const orderedTags = getOrderedTagsForNotePicker(pickerId);
  const popTag = st.lastPopTag;
  st.lastPopTag = "";

  scroller.innerHTML = orderedTags.map((tag) => {
    const isSel = selectedSet.has(tag);
    const isAuto = isSel && st.autoDefault && tag === DEFAULT_NOTE_TAG;
    const cls = `tag-choice${isSel ? " selected" : ""}${isAuto ? " is-auto-default" : ""}${popTag === tag && isSel && !isAuto ? " is-just-added" : ""}`;
    const suffix = isAuto
      ? `<span class="tag-choice-default">默认</span>`
      : (isSel ? `<span class="tag-choice-x" aria-hidden="true">×</span>` : "");
    return `<button type="button" class="${cls}" data-tag="${esc(tag)}" aria-pressed="${isSel}"><span class="tag-choice-text">${esc(tag)}</span>${suffix}</button>`;
  }).join("");

  scroller.querySelectorAll("[data-tag]").forEach((button) => {
    button.addEventListener("click", () => {
      // Locked preference: inline tap on visible pills toggles in place without jumping left!
      toggleNoteTagInState(pickerId, button.dataset.tag, { promoteLeft: false });
      renderNoteTagPillsOnly(pickerId);
      if (activeNoteTagComboboxPickerId === pickerId && OverlayStore.isPopoverOpen(NOTE_TAG_POPOVER_ID)) {
        renderNoteTagComboboxContent(pickerId);
        OverlayStore.repositionActivePopover();
      }
    });
  });

  const wrap = scroller.closest(".note-tag-scroll-wrap");
  if (wrap) {
    requestAnimationFrame(() => {
      const overflowing = scroller.scrollWidth > scroller.clientWidth + 1;
      wrap.classList.toggle("has-overflow", overflowing);
    });
  }

  if (pickerId === "note-tag-picker") {
    syncNoteMobileSelectedTagsUi();
  }
}

function syncNoteMobileSelectedTagsUi() {
  const st = getNoteTagPickerState("note-tag-picker");
  const activeChosen = st.autoDefault ? [] : st.selected.filter(Boolean);
  const wrap = document.getElementById("note-mobile-selected-tags");
  const countEl = document.getElementById("note-tag-trigger-count");
  if (countEl) {
    countEl.textContent = activeChosen.length ? String(activeChosen.length) : "";
    countEl.hidden = !activeChosen.length;
  }
  if (document.getElementById("entry-modal")?.classList.contains("is-fmt-open")) {
    requestAnimationFrame(() => syncNoteToolbarFmtSpacing());
  }
  if (!wrap) return;
  if (!activeChosen.length) {
    wrap.hidden = true;
    wrap.innerHTML = "";
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = activeChosen.map((tag) =>
    `<button type="button" class="note-mobile-tag-chip" data-rm-mobile-note-tag="${esc(tag)}"><span># ${esc(tag)}</span><span class="note-mobile-tag-chip-x" aria-hidden="true">×</span></button>`
  ).join("");
  wrap.querySelectorAll("[data-rm-mobile-note-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      toggleNoteTagInState("note-tag-picker", btn.dataset.rmMobileNoteTag, { promoteLeft: false });
      renderNoteTagPillsOnly("note-tag-picker");
    });
  });
}

let noteModalAiState = { busy: false, undoSnapshot: null, todoSuggestion: null };

function syncNoteToolbarFmtSpacing() {
  const entryModal = document.getElementById("entry-modal");
  const toolbar = document.getElementById("modal-note-toolbar");
  if (!entryModal || !toolbar) return;
  if (!entryModal.classList.contains("is-fmt-open") || !entryModal.classList.contains("note-sheet-mode")) {
    toolbar.classList.remove("is-tight-fmt", "is-compact-ai");
    toolbar.style.removeProperty("--note-fmt-gap");
    toolbar.style.removeProperty("--note-tag-extra-gap");
    return;
  }

  const measureTier = () => {
    const visibleItems = [...toolbar.children].filter((el) => {
      if (el.hidden) return false;
      return window.getComputedStyle(el).display !== "none";
    });
    const totalItemWidth = visibleItems.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0);
    const leftCount = visibleItems.filter((el) => el.id !== "note-ai-organize-btn" && el.id !== "entry-submit-button").length;
    const rightGapCount = Math.max(0, visibleItems.length - leftCount - 1);
    return { visibleItems, totalItemWidth, leftCount, rightGapCount };
  };

  const availWidth = toolbar.clientWidth;
  const baseGap = 6;
  const extraTagGap = Number((baseGap * 0.8).toFixed(2)); // 1.8x total gap between 123 and #

  // Tier 1: Roomy — keep full "AI 整理" text label + 1.8x gap between 123 and #
  toolbar.classList.remove("is-tight-fmt", "is-compact-ai");
  toolbar.style.setProperty("--note-fmt-gap", `${baseGap}px`);
  toolbar.style.setProperty("--note-tag-extra-gap", `${extraTagGap}px`);
  const t1 = measureTier();
  const tier1Needed = t1.totalItemWidth + Math.max(0, t1.leftCount - 1) * baseGap + extraTagGap + t1.rightGapCount * 6 + 6;
  if (availWidth <= 0 || tier1Needed <= availWidth) {
    return;
  }

  // Tier 2: Medium — shrink AI button to compact icon-only while preserving 1.8x gap
  toolbar.classList.add("is-compact-ai");
  const t2 = measureTier();
  const tier2Needed = t2.totalItemWidth + Math.max(0, t2.leftCount - 1) * baseGap + extraTagGap + t2.rightGapCount * 6 + 14;
  if (tier2Needed <= availWidth) {
    return;
  }

  // Tier 3: Tight — compact AI icon + uniform equal spacing across all items
  toolbar.classList.add("is-tight-fmt");
  const t3 = measureTier();
  const totalGaps = Math.max(1, t3.visibleItems.length - 1);
  const uniformGap = Math.max(2, Math.min(5, Math.floor((availWidth - t3.totalItemWidth) / totalGaps)));
  toolbar.style.setProperty("--note-fmt-gap", `${uniformGap}px`);
  toolbar.style.setProperty("--note-tag-extra-gap", "0px");
}

function setNoteSheetFormatExpanded(expanded) {
  const entryModal = document.getElementById("entry-modal");
  const toggleBtn = document.getElementById("note-fmt-toggle-btn");
  if (entryModal) entryModal.classList.toggle("is-fmt-open", Boolean(expanded));
  if (toggleBtn) {
    toggleBtn.textContent = expanded ? "×" : "Aa";
    toggleBtn.classList.toggle("is-close-fmt", Boolean(expanded));
    toggleBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
    toggleBtn.setAttribute("title", expanded ? "收起格式工具" : "展开格式工具");
  }
  requestAnimationFrame(() => syncNoteToolbarFmtSpacing());
}

window.addEventListener("resize", () => {
  if (document.getElementById("entry-modal")?.classList.contains("is-fmt-open")) {
    syncNoteToolbarFmtSpacing();
  }
});

function resetNoteModalAiState() {
  noteModalAiState = { busy: false, undoSnapshot: null, todoSuggestion: null };
  const bar = document.getElementById("note-ai-undo-bar");
  const toTodoBtn = document.getElementById("note-ai-to-todo-btn");
  const aiBtn = document.getElementById("note-ai-organize-btn");
  if (bar) bar.hidden = true;
  if (toTodoBtn) toTodoBtn.hidden = true;
  if (aiBtn) {
    aiBtn.classList.remove("is-busy");
    const lbl = aiBtn.querySelector(".ai-organize-btn-label");
    if (lbl) lbl.textContent = "AI 整理";
  }
}

function formatAiPolishedNoteHtml(bodyText) {
  return esc(String(bodyText || "").trim()).replace(/\n/g, "<br>");
}

async function runNoteModalAiOrganize() {
  if (noteModalAiState.busy) return;
  const editor = document.getElementById("modal-note-content");
  const aiBtn = document.getElementById("note-ai-organize-btn");
  if (!editor) return;
  const rawPlain = notePlainText(editor.innerHTML, true).trim();
  if (!rawPlain) {
    showToast("请先输入小记内容，再点 AI 整理");
    editor.focus();
    return;
  }
  noteModalAiState.busy = true;
  editor.classList.add("is-ai-shimmer");
  if (aiBtn) {
    aiBtn.classList.add("is-busy");
    const lbl = aiBtn.querySelector(".ai-organize-btn-label");
    if (lbl) lbl.textContent = "整理中…";
  }
  try {
    const st = getNoteTagPickerState("note-tag-picker");
    const snap = {
      html: editor.innerHTML,
      tags: [...st.selected],
      autoDefault: Boolean(st.autoDefault)
    };
    const res = await organizeWithAI({
      mode: "note",
      text: rawPlain,
      existingList: noteTags,
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_PUBLISHABLE_KEY,
      getAccessToken: () => session?.access_token || "",
      refreshAccessToken: async () => {
        try {
          if (!cloud?.auth) return session?.access_token || "";
          const refreshed = await cloud.auth.refreshSession();
          if (refreshed?.data?.session?.access_token) {
            session = refreshed.data.session;
            return session.access_token;
          }
        } catch {}
        return session?.access_token || "";
      }
    });
    const r = res.result || {};
    if (r.body) {
      editor.innerHTML = formatAiPolishedNoteHtml(r.body);
    }
    if (Array.isArray(r.tags) && r.tags.length) {
      ensureNoteTagsRegistered(r.tags);
      renderNoteTagPicker(r.tags, "note-tag-picker", { autoDefault: false, promoteSelected: true });
    }
    noteModalAiState.undoSnapshot = snap;
    noteModalAiState.todoSuggestion = r.todoSuggestion || null;
    const bar = document.getElementById("note-ai-undo-bar");
    const statusEl = document.getElementById("note-ai-undo-status");
    const toTodoBtn = document.getElementById("note-ai-to-todo-btn");
    if (statusEl) statusEl.textContent = `✦ 已由 ${res.providerLabel || "AI"} 整理`;
    if (toTodoBtn) toTodoBtn.hidden = !noteModalAiState.todoSuggestion;
    if (bar) bar.hidden = false;
    refreshMobileSheetImeMetrics("entry-modal");
  } catch (err) {
    showToast(err?.message || "AI 整理失败，已保留原文");
  } finally {
    noteModalAiState.busy = false;
    editor.classList.remove("is-ai-shimmer");
    if (aiBtn) {
      aiBtn.classList.remove("is-busy");
      const lbl = aiBtn.querySelector(".ai-organize-btn-label");
      if (lbl) lbl.textContent = "AI 整理";
    }
  }
}

function undoNoteModalAiOrganize() {
  const snap = noteModalAiState.undoSnapshot;
  const editor = document.getElementById("modal-note-content");
  if (!snap || !editor) return;
  editor.innerHTML = snap.html;
  renderNoteTagPicker(snap.tags, "note-tag-picker", { autoDefault: snap.autoDefault, promoteSelected: false });
  resetNoteModalAiState();
  showToast("已撤销 AI 整理");
}

async function convertNoteAiSuggestionToTodo() {
  const sug = noteModalAiState.todoSuggestion;
  if (!sug || !sug.title) return;
  const now = new Date().toISOString();
  const hasDate = Boolean(sug.dueDateYmd);
  const inList = !hasDate;
  let dueStart = "";
  let scheduleKind = "";
  const allDay = Boolean(hasDate && (sug.allDay || !sug.dueTimeHm));
  if (hasDate) {
    if (!allDay && sug.dueTimeHm) {
      dueStart = buildLocalIsoFromYmdHm(sug.dueDateYmd, sug.dueTimeHm, false);
      scheduleKind = "manual";
    } else {
      const d = todoParseYmd(sug.dueDateYmd);
      if (sug.dueDateYmd === todoTodayKey()) {
        const cur = new Date();
        d.setHours(cur.getHours(), cur.getMinutes(), 0, 0);
      } else {
        d.setHours(9, 0, 0, 0);
      }
      dueStart = d.toISOString();
      scheduleKind = "auto";
    }
  }
  const notePickerTags = getNoteTagPickerState("note-tag-picker")?.selected || [];
  const firstCustomTag = notePickerTags.find((t) => t && !DEFAULT_NOTE_TAGS.includes(t)) || "";
  let groupName = TODO_DEFAULT_GROUP;
  const tagIds = [];
  const tagNames = [];
  if (firstCustomTag) {
    groupName = firstCustomTag.slice(0, 40);
    if (!todoPresetGroupByKey(groupName)) {
      const { entry: gEntry } = findOrCreateGlobalTodoTag(groupName);
      if (gEntry) {
        tagIds.push(gEntry.id);
        tagNames.push(gEntry.title);
      }
    }
  }
  const entry = {
    id: crypto.randomUUID(),
    kind: "todos",
    title: String(sug.title).slice(0, 120),
    content: "来自小记 AI 识别",
    tags: tagNames,
    data: {
      entityType: "task",
      status: "pending",
      priority: Number(sug.priority) >= 2 ? 3 : 0,
      inList,
      group: groupName,
      scheduleKind,
      tagIds,
      tagId: tagIds[0] || "",
      completedAt: "",
      dueStart,
      allDay,
      dueEnd: "",
      remindAt: "",
      subtasks: [],
      fromNoteId: editingId || "",
      listMigratedAt: now,
      scheduleModelMigratedAt: now
    },
    createdAt: now,
    updatedAt: now
  };
  await saveTodoEntry(entry, { renderBoard: currentView === "todos" });
  updateCounts();
  noteModalAiState.todoSuggestion = null;
  const toTodoBtn = document.getElementById("note-ai-to-todo-btn");
  if (toTodoBtn) toTodoBtn.hidden = true;
  showToast(inList ? `已加入待办清单「${groupName}」：${sug.title}` : `已加入待办日程：${sug.title}`);
}

async function runInlineNoteAiOrganize(inlineEditor, btn) {
  if (!inlineEditor || btn?.classList.contains("is-busy")) return;
  const rawPlain = notePlainText(inlineEditor.innerHTML, true).trim();
  if (!rawPlain) {
    showToast("请先输入小记内容，再点 AI 整理");
    inlineEditor.focus();
    return;
  }
  const st = getNoteTagPickerState("note-tag-picker-inline");
  const snap = { html: inlineEditor.innerHTML, tags: [...st.selected], autoDefault: Boolean(st.autoDefault) };
  btn.classList.add("is-busy");
  const lbl = btn.querySelector(".ai-organize-btn-label");
  if (lbl) lbl.textContent = "整理中…";
  try {
    const res = await organizeWithAI({
      mode: "note",
      text: rawPlain,
      existingList: noteTags,
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_PUBLISHABLE_KEY,
      getAccessToken: () => session?.access_token || "",
      refreshAccessToken: async () => {
        try {
          if (!cloud?.auth) return session?.access_token || "";
          const refreshed = await cloud.auth.refreshSession();
          if (refreshed?.data?.session?.access_token) {
            session = refreshed.data.session;
            return session.access_token;
          }
        } catch {}
        return session?.access_token || "";
      }
    });
    const r = res.result || {};
    if (r.body) inlineEditor.innerHTML = formatAiPolishedNoteHtml(r.body);
    if (Array.isArray(r.tags) && r.tags.length) {
      ensureNoteTagsRegistered(r.tags);
      renderNoteTagPicker(r.tags, "note-tag-picker-inline", { autoDefault: false, promoteSelected: true });
    }
    showToast(`✦ 已由 ${res.providerLabel || "AI"} 整理`, {
      actionLabel: "撤销",
      duration: 4200,
      onAction: () => {
        inlineEditor.innerHTML = snap.html;
        renderNoteTagPicker(snap.tags, "note-tag-picker-inline", { autoDefault: snap.autoDefault, promoteSelected: false });
      }
    });
  } catch (err) {
    showToast(err?.message || "AI 整理失败，已保留原文");
  } finally {
    btn.classList.remove("is-busy");
    if (lbl) lbl.textContent = "AI 整理";
  }
}

document.getElementById("note-fmt-toggle-btn")?.addEventListener("click", () => {
  const modal = document.getElementById("entry-modal");
  const next = !modal?.classList.contains("is-fmt-open");
  setNoteSheetFormatExpanded(next);
});
document.getElementById("note-tag-trigger-btn")?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (OverlayStore.isPopoverOpen(NOTE_TAG_POPOVER_ID)) {
    closeNoteTagComboboxPopover("toggle-btn");
    return;
  }
  openNoteTagComboboxPopover("note-tag-picker", {
    anchorEl: event.currentTarget,
    focusSearch: false
  });
});
document.getElementById("note-ai-organize-btn")?.addEventListener("click", () => {
  void runNoteModalAiOrganize();
});
document.getElementById("note-ai-undo-btn")?.addEventListener("click", () => {
  undoNoteModalAiOrganize();
});
document.getElementById("note-ai-to-todo-btn")?.addEventListener("click", () => {
  void convertNoteAiSuggestionToTodo();
});

function ensureNoteTagPickerShell(pickerId) {
  const picker = document.getElementById(pickerId);
  if (!picker) return null;
  let input = picker.querySelector(".note-tag-add-input");
  if (input && picker.querySelector(".note-tag-scroll")) return input;

  picker.innerHTML = `<div class="note-tag-scroll-wrap"><div class="note-tag-scroll" role="group" aria-label="小记标签"></div></div><div class="note-tag-input-slot"><input type="text" class="note-tag-add-input" placeholder="＋ 搜/建" aria-label="搜索或新建标签" autocomplete="off" enterkeyhint="done" /></div>`;
  input = picker.querySelector(".note-tag-add-input");

  input.addEventListener("focus", () => {
    const st = getNoteTagPickerState(pickerId);
    st.query = input.value;
    syncNoteTagComboboxWidth(input);
    openNoteTagComboboxPopover(pickerId);
  });
  input.addEventListener("input", () => {
    const st = getNoteTagPickerState(pickerId);
    st.query = input.value;
    syncNoteTagComboboxWidth(input);
    if (activeNoteTagComboboxPickerId === pickerId && OverlayStore.isPopoverOpen(NOTE_TAG_POPOVER_ID)) {
      renderNoteTagComboboxContent(pickerId);
      OverlayStore.repositionActivePopover();
    } else {
      openNoteTagComboboxPopover(pickerId);
    }
  });
  input.addEventListener("compositionend", () => {
    const st = getNoteTagPickerState(pickerId);
    st.query = input.value;
    syncNoteTagComboboxWidth(input);
    if (activeNoteTagComboboxPickerId === pickerId && OverlayStore.isPopoverOpen(NOTE_TAG_POPOVER_ID)) {
      renderNoteTagComboboxContent(pickerId);
      OverlayStore.repositionActivePopover();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      handleNoteTagComboboxEnter(pickerId);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeNoteTagComboboxPopover("escape");
      input.blur();
    }
  });
  // Intentionally NO blur auto-create: dismissing without explicit select/Enter never creates stray tags!
  return input;
}

function renderNoteTagPicker(selected = [], pickerId = "note-tag-picker", { autoDefault = false, promoteSelected = true } = {}) {
  const picker = document.getElementById(pickerId);
  if (!picker) return;
  if (activeNoteTagComboboxPickerId === pickerId) {
    closeNoteTagComboboxPopover("rerender");
  }
  const st = getNoteTagPickerState(pickerId);
  const cleanSelected = [...new Set((selected || []).filter(Boolean))];
  const nextAuto = Boolean(autoDefault) && (!cleanSelected.length || (cleanSelected.length === 1 && cleanSelected[0] === DEFAULT_NOTE_TAG));
  st.selected = cleanSelected.length ? cleanSelected : [DEFAULT_NOTE_TAG];
  st.autoDefault = nextAuto;
  if (promoteSelected) {
    st.promotedLeft = nextAuto ? [] : [...st.selected];
  } else {
    const selSet = new Set(st.selected);
    st.promotedLeft = st.promotedLeft.filter((tag) => selSet.has(tag));
  }
  st.query = "";
  st.multiMode = false;
  picker.dataset.autoDefaultTag = st.autoDefault ? "1" : "0";

  const input = ensureNoteTagPickerShell(pickerId);
  if (input) {
    input.value = "";
    input.classList.remove("is-pop-open");
    syncNoteTagComboboxWidth(input);
    requestAnimationFrame(() => syncNoteTagComboboxWidth(input));
  }
  renderNoteTagPillsOnly(pickerId);
  if (promoteSelected && !nextAuto) {
    scrollNoteTagBarToStart(pickerId);
  }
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
    noteTagPickerState.forEach((st) => {
      st.selected = [...new Set(st.selected.map((item) => (item === oldTag ? nextTag : item)))];
      st.promotedLeft = [...new Set(st.promotedLeft.map((item) => (item === oldTag ? nextTag : item)))];
    });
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
    const confirmed = await showConfirmDialog({
      title: `删除标签「${tag}」`,
      desc: `删除后，因此变成无标签的小记会自动归入「${DRAFT_NOTE_TAG}」。`,
      confirmText: "确认删除",
      danger: true
    });
    if (!confirmed) return;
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
  writeLocalValue(NOTE_DRAFT_KEY, drafts?.inline || drafts?.modal ? JSON.stringify(drafts) : null);
}
let entryMutationSeqCounter = 0;
const entryMutationSeq = new Map();
let realtimeEntriesDirty = false;
function recordEntryMutation(id) {
  if (!id) return 0;
  entryMutationSeqCounter += 1;
  entryMutationSeq.set(id, entryMutationSeqCounter);
  return entryMutationSeqCounter;
}
function pendingIds(key) {
  if (volatilePending.has(key)) return volatilePending.get(key);
  try {
    const ids = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
}
function updatePending(key, id, add) {
  const ids = new Set(pendingIds(key));
  if (add) ids.add(id); else ids.delete(id);
  if (writeLocalValue(key, ids.size ? JSON.stringify([...ids]) : null)) volatilePending.delete(key);
  else volatilePending.set(key, [...ids]);
}
function readPendingSyncIds() { return pendingIds(NOTE_PENDING_SYNC_KEY); }
function readPendingDeleteIds() { return pendingIds(PENDING_DELETE_KEY); }
function pendingRecordCount() {
  return new Set([...readPendingSyncIds(), ...readPendingDeleteIds()]).size;
}
function markPendingSync(id) {
  if (!id || (!session && localStorage.getItem(MODE_KEY) !== "cloud")) return;
  recordEntryMutation(id);
  updatePending(NOTE_PENDING_SYNC_KEY, id, true);
  if (session) setSyncLabel("等待同步");
}
function clearPendingSync(id) {
  updatePending(NOTE_PENDING_SYNC_KEY, id, false);
}
function markPendingDelete(id) {
  if (!id || (!session && localStorage.getItem(MODE_KEY) !== "cloud")) return;
  recordEntryMutation(id);
  updatePending(PENDING_DELETE_KEY, id, true);
}
function clearPendingDelete(id) { updatePending(PENDING_DELETE_KEY, id, false); }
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
const MOBILE_SHEET_IME_CONFIG = {
  "entry-modal": {
    match: (el) => el.classList.contains("note-sheet-mode") && window.matchMedia("(max-width: 700px)").matches,
    panelSelector: ".modal"
  },
  "todo-modal": {
    match: (el) => el.classList.contains("todo-sheet-mode") && window.matchMedia("(max-width: 760px)").matches,
    panelSelector: ".todo-dialog"
  }
};

const MOBILE_IME_METRICS_KEY = "tianzi.mobile-ime-metrics.v1";

function readStoredMobileImeMetrics() {
  try {
    const raw = localStorage.getItem(MOBILE_IME_METRICS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const vw = Number(data.vw) || 0;
    if (vw > 0 && Math.abs(vw - window.innerWidth) > 28) return null;
    const maxReasonable = Math.max(220, Math.round(window.innerHeight * 0.68));
    const height = Number(data.height);
    const sysBottom = Number(data.sysBottom);
    const wakeDelayMs = Number(data.wakeDelayMs);
    const browserMode = data.browserMode === "visual" || data.browserMode === "layout" ? data.browserMode : "";
    return {
      height: Number.isFinite(height) && height >= 120 && height <= maxReasonable ? height : 0,
      sysBottom: Number.isFinite(sysBottom) && sysBottom >= 0 && sysBottom <= 96 ? sysBottom : 0,
      wakeDelayMs: Number.isFinite(wakeDelayMs) && wakeDelayMs >= 25 && wakeDelayMs <= 180 ? wakeDelayMs : 72,
      browserMode
    };
  } catch {
    return null;
  }
}

function persistStoredMobileImeMetrics(patch = {}) {
  try {
    const prev = readStoredMobileImeMetrics() || {};
    const next = {
      vw: window.innerWidth,
      height: patch.height !== undefined ? Math.round(patch.height) : (prev.height || 0),
      sysBottom: patch.sysBottom !== undefined ? Math.round(patch.sysBottom) : (prev.sysBottom || 0),
      wakeDelayMs: patch.wakeDelayMs !== undefined ? Math.round(patch.wakeDelayMs) : (prev.wakeDelayMs || 72),
      browserMode: patch.browserMode !== undefined ? patch.browserMode : (prev.browserMode || "")
    };
    localStorage.setItem(MOBILE_IME_METRICS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const storedMobileImeMetrics = readStoredMobileImeMetrics();

const mobileImeState = {
  nativeBridge: false,
  legacyAndroidResize: false,
  animating: false,
  opening: false,
  animStartPerfMs: 0,
  animDurationMs: 250,
  currentPx: 0,
  currentImeBottomCss: 0,
  sysBottomCss: storedMobileImeMetrics?.sysBottom || 0,
  targetPx: 0,
  targetImeBottomCss: 0,
  settledPx: 0,
  lastKnownOpenPx: storedMobileImeMetrics?.height || 0,
  lastKnownSysBottomCss: storedMobileImeMetrics?.sysBottom || 0,
  wakeDelayMs: storedMobileImeMetrics?.wakeDelayMs || 72,
  browserImeMode: storedMobileImeMetrics?.browserMode || "",
  baseInnerHeight: window.innerHeight,
  baseInnerWidth: window.innerWidth,
  hasProgressSample: false,
  samplePerfMs: 0,
  latestRawImeCss: 0,
  latestFrac: 0,
  prevSampleImeCss: 0,
  prevSamplePerfMs: 0,
  emaVel: 0,
  rafId: 0,
  activeSheet: null,
  bgUnlockTimer: 0,
  lastCssInset: "",
  lastCssMaxInset: "",
  lastCssSettled: "",
  lastCssAvailH: ""
};

function evalAndroidImeCurve(u) {
  const t = Math.max(0, Math.min(1, u));
  return 1 - Math.pow(1 - t, 3.2);
}

function nativeImePxToCssPx(px, wvHeightPx) {
  const num = Number(px);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const wvH = Number(wvHeightPx);
  if (Number.isFinite(wvH) && wvH > 0 && window.innerHeight > 0) {
    return (num * window.innerHeight) / wvH;
  }
  return num / (window.devicePixelRatio || 1);
}

function setMobileImeCssVars({ inset, maxInset, settled, availHeight } = {}) {
  const rootStyle = document.documentElement.style;
  if (typeof inset === "number") {
    const val = `${Math.max(0, inset).toFixed(2)}px`;
    if (val !== mobileImeState.lastCssInset) {
      mobileImeState.lastCssInset = val;
      rootStyle.setProperty("--tz-ime-inset", val);
    }
  }
  if (typeof maxInset === "number") {
    const val = `${Math.max(0, Math.round(maxInset))}px`;
    if (val !== mobileImeState.lastCssMaxInset) {
      mobileImeState.lastCssMaxInset = val;
      rootStyle.setProperty("--tz-ime-max-inset", val);
    }
  }
  if (typeof settled === "number") {
    const val = `${Math.max(0, Math.round(settled))}px`;
    if (val !== mobileImeState.lastCssSettled) {
      mobileImeState.lastCssSettled = val;
      rootStyle.setProperty("--tz-ime-settled", val);
    }
  }
  if (availHeight !== undefined) {
    const val = availHeight > 0 ? `${Math.round(availHeight)}px` : "";
    if (val !== mobileImeState.lastCssAvailH) {
      mobileImeState.lastCssAvailH = val;
      if (val) rootStyle.setProperty("--tz-ime-avail-h", val);
      else rootStyle.removeProperty("--tz-ime-avail-h");
    }
  }
  const active = mobileImeState.currentPx > 1 || mobileImeState.animating;
  document.documentElement.classList.toggle("tz-ime-active", active);
  document.documentElement.classList.toggle("tz-ime-open", mobileImeState.settledPx > 1);
}

function lockMobileSheetBackground(lock) {
  if (mobileImeState.bgUnlockTimer) {
    clearTimeout(mobileImeState.bgUnlockTimer);
    mobileImeState.bgUnlockTimer = 0;
  }
  if (lock) {
    if (!document.body.classList.contains("mobile-sheet-open")) {
      const lockH = window.innerHeight;
      if (lockH > 0) {
        document.documentElement.style.setProperty("--tz-bg-lock-h", `${lockH}px`);
      }
      document.body.classList.add("mobile-sheet-open");
    }
    return;
  }
  document.body.classList.remove("mobile-sheet-open");
  document.documentElement.style.removeProperty("--tz-bg-lock-h");
}

function scheduleUnlockMobileSheetBackground(delayMs = 230) {
  if (mobileImeState.bgUnlockTimer) clearTimeout(mobileImeState.bgUnlockTimer);
  mobileImeState.bgUnlockTimer = window.setTimeout(() => {
    mobileImeState.bgUnlockTimer = 0;
    const sheet = mobileImeState.activeSheet;
    if (!sheet || sheet.el.hidden) {
      lockMobileSheetBackground(false);
    }
  }, delayMs);
}

function stopMobileImeRaf() {
  if (mobileImeState.rafId) {
    cancelAnimationFrame(mobileImeState.rafId);
    mobileImeState.rafId = 0;
  }
}

function clearMobileSheetTimers(sheet) {
  if (!sheet) return;
  if (sheet.openFallbackTimer) {
    clearTimeout(sheet.openFallbackTimer);
    sheet.openFallbackTimer = 0;
  }
  if (sheet.closeWatchdogTimer) {
    clearTimeout(sheet.closeWatchdogTimer);
    sheet.closeWatchdogTimer = 0;
  }
  if (sheet.releaseDrivenRaf) {
    cancelAnimationFrame(sheet.releaseDrivenRaf);
    sheet.releaseDrivenRaf = 0;
  }
}

function applyMobileSheetTransform(sheet, yPx) {
  if (!sheet?.panel) return;
  sheet.lastY = yPx;
  sheet.panel.style.transform = `translate3d(0, ${yPx.toFixed(2)}px, 0)`;
}

function finishMobileSheetOpenHandoff(sheet, targetInsetPx) {
  if (!sheet) return;
  clearMobileSheetTimers(sheet);
  const inset = Math.max(0, Number(targetInsetPx) || 0);
  sheet.phase = "open";
  sheet.lastY = -inset;
  setMobileImeCssVars({ inset, settled: mobileImeState.settledPx });
  sheet.el.classList.add("is-ime-driven");
  sheet.panel.style.transform = "";
  sheet.panel.style.opacity = "";
  sheet.releaseDrivenRaf = requestAnimationFrame(() => {
    sheet.releaseDrivenRaf = 0;
    if (mobileImeState.activeSheet === sheet && sheet.phase === "open" && !mobileImeState.animating) {
      sheet.el.classList.remove("is-ime-driven");
    }
  });
  if (sheet.id === "entry-modal") scrollOpenExistingNoteEditorToEnd();
  OverlayStore.repositionActivePopover();
}

function estimateNativeImeCssAt(now, opening) {
  const leadBaseMs = opening ? 16 : 14;
  if (mobileImeState.hasProgressSample) {
    const ageMs = Math.max(0, Math.min(45, now - mobileImeState.samplePerfMs));
    const leadDt = ageMs + leadBaseMs;
    const raw = mobileImeState.latestRawImeCss;
    if (opening) {
      const target = Math.max(raw, mobileImeState.targetImeBottomCss);
      const rem = Math.max(0, target - raw);
      const v = Math.max(0, mobileImeState.emaVel);
      const lead = rem > 0.5 && v > 0.01 ? rem * (1 - Math.exp(-(v * leadDt) / rem)) : 0;
      return Math.min(target, raw + lead);
    }
    const rem = Math.max(0, raw);
    const vDown = Math.max(0, -mobileImeState.emaVel);
    const drop = rem > 0.5 && vDown > 0.01 ? rem * (1 - Math.exp(-(vDown * leadDt) / rem)) : 0;
    return Math.max(0, raw - drop);
  }
  const dur = Math.max(120, mobileImeState.animDurationMs || (opening ? 250 : 210));
  const u = Math.max(0, Math.min(0.32, (now - mobileImeState.animStartPerfMs + 12) / dur));
  const curve = evalAndroidImeCurve(u);
  if (opening) {
    return mobileImeState.targetImeBottomCss * curve;
  }
  const startIme = Math.max(mobileImeState.currentImeBottomCss, mobileImeState.targetImeBottomCss, 0);
  return startIme * (1 - curve);
}

function stepMobileImeRaf(now) {
  mobileImeState.rafId = 0;
  const sheet = mobileImeState.activeSheet;

  // Non-sheet views (e.g. Knowledge Base, Settings): coalesce --tz-ime-inset updates to VSYNC
  if (!sheet || sheet.el.hidden) {
    if (mobileImeState.nativeBridge && mobileImeState.animating) {
      const est = estimateNativeImeCssAt(now, mobileImeState.opening);
      const overlap = Math.max(0, est - mobileImeState.sysBottomCss);
      mobileImeState.currentImeBottomCss = est;
      mobileImeState.currentPx = overlap;
      setMobileImeCssVars({ inset: overlap });
      mobileImeState.rafId = requestAnimationFrame(stepMobileImeRaf);
    }
    return;
  }

  const frameDt = Math.max(4, Math.min(34, now - (sheet.lastRafMs || now)));
  sheet.lastRafMs = now;
  let keepRunning = false;

  if (sheet.phase === "pre-open") {
    const elapsed = Math.max(0, now - sheet.openStartMs);
    const sysB = mobileImeState.lastKnownSysBottomCss || mobileImeState.sysBottomCss || 0;
    const wakeEst = Math.max(35, Math.min(140, mobileImeState.wakeDelayMs || 72));
    const emergeDur = Math.max(70, Math.min(130, wakeEst + 18));
    let targetY;
    if (elapsed <= emergeDur) {
      const p = elapsed / emergeDur;
      // Momentum-preserving emergence: arrives at y = sysBottom still moving upward so keyboard takeover has zero pause
      const eased = 0.55 * p + 0.45 * (1 - (1 - p) * (1 - p));
      targetY = sheet.sheetHeight - (sheet.sheetHeight - sysB) * eased;
    } else {
      const extraP = Math.min(1, (elapsed - emergeDur) / 140);
      const easedExtra = 1 - (1 - extraP) * (1 - extraP);
      targetY = sysB * (1 - easedExtra);
    }
    const nextY = Math.min(sheet.lastY, targetY);
    applyMobileSheetTransform(sheet, nextY);
    if (elapsed > 360 && nextY <= 0.6 && !mobileImeState.animating && mobileImeState.currentPx <= 4) {
      finishMobileSheetOpenHandoff(sheet, 0);
      return;
    }
    keepRunning = true;
  } else if (sheet.phase === "opening") {
    const estIme = estimateNativeImeCssAt(now, true);
    const overlap = Math.max(0, estIme - mobileImeState.sysBottomCss);
    mobileImeState.currentImeBottomCss = estIme;
    mobileImeState.currentPx = overlap;

    const kbY = mobileImeState.sysBottomCss - estIme;
    const hp = Math.max(0, Math.min(1, (now - sheet.handOffStartMs) / 110));
    const remOff = sheet.handOffOffset * (1 - hp) * (1 - hp);
    const targetY = kbY + remOff;

    const alpha = 1 - Math.exp(-frameDt / 12);
    let nextY = sheet.lastY + (targetY - sheet.lastY) * alpha;
    // Strictly monotonic upward while opening; never dip or overshoot final keyboard top
    nextY = Math.min(sheet.lastY, nextY);
    const ceilingY = -Math.max(mobileImeState.targetPx, overlap);
    if (nextY < ceilingY) nextY = ceilingY;
    applyMobileSheetTransform(sheet, nextY);
    keepRunning = true;
  } else if (sheet.phase === "settling-open") {
    const targetInset = Math.max(0, mobileImeState.settledPx);
    const targetY = -targetInset;
    const tau = sheet.settleTauMs || 18;
    const alpha = 1 - Math.exp(-frameDt / tau);
    let nextY = sheet.lastY + (targetY - sheet.lastY) * alpha;
    if (sheet.settleMonotonicUp) nextY = Math.min(sheet.lastY, nextY);
    const maxDur = sheet.settleMaxMs || 90;
    if (Math.abs(nextY - targetY) <= 0.6 || now - sheet.settleStartMs >= maxDur) {
      applyMobileSheetTransform(sheet, targetY);
      finishMobileSheetOpenHandoff(sheet, targetInset);
      return;
    }
    applyMobileSheetTransform(sheet, nextY);
    keepRunning = true;
  } else if (sheet.phase === "closing") {
    const estIme = estimateNativeImeCssAt(now, false);
    const overlap = Math.max(0, estIme - mobileImeState.sysBottomCss);
    mobileImeState.currentImeBottomCss = estIme;
    mobileImeState.currentPx = overlap;

    const denom = Math.max(1, sheet.closeStartImeBottomCss || mobileImeState.targetImeBottomCss || 1);
    const closeRatio = Math.max(0, Math.min(1, estIme / denom));
    // Stay docked on keyboard while descending, smoothly tucking behind the descending keyboard into the bottom edge
    const tuck = (1 - closeRatio) * (1 - closeRatio) * sheet.sheetHeight;
    const targetY = (mobileImeState.sysBottomCss - estIme) + tuck;

    const alpha = 1 - Math.exp(-frameDt / 12);
    let nextY = sheet.lastY + (targetY - sheet.lastY) * alpha;
    nextY = Math.max(sheet.lastY, nextY);
    const floorY = sheet.sheetHeight + 16;
    if (nextY > floorY) nextY = floorY;
    applyMobileSheetTransform(sheet, nextY);
    keepRunning = true;
  } else if (sheet.phase === "settling-close") {
    const targetY = sheet.sheetHeight + 12;
    const alpha = 1 - Math.exp(-frameDt / 16);
    const nextY = Math.max(sheet.lastY, sheet.lastY + (targetY - sheet.lastY) * alpha);
    applyMobileSheetTransform(sheet, nextY);
    if (nextY >= sheet.sheetHeight + 2 || now - sheet.settleStartMs >= 80) {
      sheet.closeFinalize?.();
      return;
    }
    keepRunning = true;
  } else if (sheet.phase === "open-ime-track") {
    const estIme = estimateNativeImeCssAt(now, mobileImeState.opening);
    const overlap = Math.max(0, estIme - mobileImeState.sysBottomCss);
    mobileImeState.currentImeBottomCss = estIme;
    mobileImeState.currentPx = overlap;

    const targetY = Math.min(0, mobileImeState.sysBottomCss - estIme);
    const alpha = 1 - Math.exp(-frameDt / 12);
    const nextY = sheet.lastY + (targetY - sheet.lastY) * alpha;
    applyMobileSheetTransform(sheet, Math.min(0, nextY));
    keepRunning = mobileImeState.animating;
  } else if (sheet.phase === "browser-pre-open" || sheet.phase === "browser-open") {
    const targetY = -Math.max(0, sheet.browserTargetInset || 0);
    const dur = Math.max(90, sheet.browserDur || 250);
    const elapsed = Math.max(0, now - (sheet.browserStartMs || sheet.openStartMs));
    const p = Math.min(1, elapsed / dur);
    const nextY = sheet.browserStartY + (targetY - sheet.browserStartY) * evalAndroidImeCurve(p);
    applyMobileSheetTransform(sheet, nextY);
    if (p >= 1 || Math.abs(nextY - targetY) <= 0.5) {
      applyMobileSheetTransform(sheet, targetY);
      if (sheet.phase === "browser-pre-open" && !sheet.browserConfirmed) {
        // Hold smoothly at predicted docked position until visualViewport confirms or watchdog settles back to 0
        return;
      }
      finishMobileSheetOpenHandoff(sheet, sheet.browserTargetInset || 0);
      return;
    }
    keepRunning = true;
  }

  if (keepRunning) {
    mobileImeState.rafId = requestAnimationFrame(stepMobileImeRaf);
  }
}

function ensureMobileImeRaf() {
  if (!mobileImeState.rafId) {
    mobileImeState.rafId = requestAnimationFrame(stepMobileImeRaf);
  }
}

function cleanupMobileSheetImeState(sheet) {
  if (!sheet) return;
  clearMobileSheetTimers(sheet);
  if (mobileImeState.activeSheet === sheet) {
    stopMobileImeRaf();
    mobileImeState.activeSheet = null;
  }
  sheet.el.classList.remove("is-ime-driven");
  sheet.panel.style.transform = "";
  sheet.panel.style.opacity = "";
  sheet.closeFinalize = null;
  lockMobileSheetBackground(false);
}

function refreshMobileSheetImeMetrics(id) {
  const sheet = mobileImeState.activeSheet;
  if (!sheet || sheet.id !== id || !sheet.panel) return;
  const h = sheet.panel.offsetHeight;
  if (h > 40) {
    sheet.sheetHeight = h;
    const isInitialFrame = performance.now() - sheet.openStartMs < 18;
    if (isInitialFrame && (sheet.phase === "pre-open" || sheet.phase === "browser-pre-open" || sheet.phase === "browser-open")) {
      sheet.lastY = h;
      sheet.browserStartY = h;
      applyMobileSheetTransform(sheet, h);
    }
  }
}

function prepareMobileSheetImeOpen(id, { expectKeyboard = true } = {}) {
  const el = document.getElementById(id);
  const cfg = MOBILE_SHEET_IME_CONFIG[id];
  if (!el || !cfg || !cfg.match(el)) return false;
  const panel = el.querySelector(cfg.panelSelector);
  if (!panel) return false;

  if (mobileImeState.activeSheet) {
    const prev = mobileImeState.activeSheet;
    clearMobileSheetTimers(prev);
    prev.el.classList.remove("is-ime-driven");
    prev.panel.style.transform = "";
    prev.panel.style.opacity = "";
    prev.closeFinalize = null;
  }
  stopMobileImeRaf();

  lockMobileSheetBackground(true);
  el.classList.remove("is-ime-driven");
  panel.style.transform = "";
  panel.style.opacity = "";

  // Pre-seed max-height before modal unhides so no layout/max-height reflow occurs when keyboard starts
  if (mobileImeState.lastKnownOpenPx > 40 && (mobileImeState.nativeBridge || mobileImeState.browserImeMode === "visual")) {
    setMobileImeCssVars({ maxInset: mobileImeState.lastKnownOpenPx });
  }

  const now = performance.now();
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sheet = {
    id,
    el,
    panel,
    phase: "open",
    sheetHeight: 220,
    openStartMs: now,
    lastRafMs: now,
    handOffOffset: 0,
    handOffStartMs: 0,
    settleStartMs: 0,
    settleTauMs: 18,
    settleMaxMs: 90,
    settleMonotonicUp: false,
    browserStartY: 220,
    browserStartMs: now,
    browserTargetInset: 0,
    browserDur: 240,
    browserConfirmed: false,
    closeStartPx: 0,
    closeStartImeBottomCss: 0,
    lastY: 0,
    openFallbackTimer: 0,
    closeWatchdogTimer: 0,
    releaseDrivenRaf: 0,
    closeFinalize: null
  };
  mobileImeState.activeSheet = sheet;

  if (prefersReduced) {
    sheet.phase = "open";
    sheet.lastY = -mobileImeState.currentPx;
    return true;
  }

  if (mobileImeState.nativeBridge) {
    if (expectKeyboard && mobileImeState.currentPx <= 4 && !mobileImeState.animating) {
      // Start solid emergence from bottom immediately on tap (zero opacity flash, warm GPU layer before IME starts)
      sheet.phase = "pre-open";
      el.classList.add("is-ime-driven");
      applyMobileSheetTransform(sheet, sheet.sheetHeight);
      ensureMobileImeRaf();
    } else if (expectKeyboard && mobileImeState.animating && mobileImeState.opening) {
      sheet.phase = "opening";
      sheet.handOffOffset = Math.max(0, sheet.sheetHeight - (mobileImeState.sysBottomCss - mobileImeState.currentImeBottomCss));
      sheet.handOffStartMs = now;
      el.classList.add("is-ime-driven");
      applyMobileSheetTransform(sheet, sheet.sheetHeight);
      ensureMobileImeRaf();
    } else {
      sheet.phase = "open";
      sheet.lastY = -mobileImeState.currentPx;
    }
    return true;
  }

  // Mobile Web Browser (!nativeBridge): unified rAF glide with predictive visualViewport lock on touch devices
  if (mobileImeState.currentPx > 4) {
    sheet.phase = "browser-open";
    sheet.browserStartY = sheet.sheetHeight;
    sheet.browserStartMs = now;
    sheet.browserTargetInset = mobileImeState.currentPx;
    sheet.browserDur = 240;
    sheet.browserConfirmed = true;
    el.classList.add("is-ime-driven");
    applyMobileSheetTransform(sheet, sheet.sheetHeight);
    ensureMobileImeRaf();
    return true;
  }

  const isCoarseTouch = window.matchMedia("(pointer: coarse)").matches;
  const canPredictVisualIme = isCoarseTouch
    && mobileImeState.browserImeMode === "visual"
    && mobileImeState.lastKnownOpenPx > 60;

  sheet.el.classList.add("is-ime-driven");
  sheet.browserStartY = sheet.sheetHeight;
  sheet.browserStartMs = now;
  applyMobileSheetTransform(sheet, sheet.sheetHeight);

  if (canPredictVisualIme) {
    sheet.phase = "browser-pre-open";
    sheet.browserTargetInset = mobileImeState.lastKnownOpenPx;
    sheet.browserDur = 270;
    sheet.browserConfirmed = false;
    sheet.openFallbackTimer = window.setTimeout(() => {
      sheet.openFallbackTimer = 0;
      if (mobileImeState.activeSheet !== sheet || sheet.phase !== "browser-pre-open" || sheet.browserConfirmed) return;
      // Keyboard did not open (e.g. hardware keyboard) — glide gently down to bottom edge
      sheet.phase = "browser-open";
      sheet.browserStartY = sheet.lastY;
      sheet.browserStartMs = performance.now();
      sheet.browserTargetInset = 0;
      sheet.browserDur = 190;
      sheet.browserConfirmed = true;
      ensureMobileImeRaf();
    }, 420);
  } else {
    sheet.phase = "browser-open";
    sheet.browserTargetInset = 0;
    sheet.browserDur = 230;
    sheet.browserConfirmed = true;
  }
  ensureMobileImeRaf();
  return true;
}

function prepareMobileSheetImeClosing(id) {
  const sheet = mobileImeState.activeSheet;
  if (!mobileImeState.nativeBridge || !sheet || sheet.id !== id) return;
  if (sheet.phase === "closing" || sheet.phase === "closing-pending" || sheet.phase === "settling-close") return;
  clearMobileSheetTimers(sheet);
  if (mobileImeState.currentPx > 4 || mobileImeState.animating) {
    const wasDriven = sheet.phase === "opening" || sheet.phase === "pre-open" || sheet.phase === "settling-open" || sheet.phase === "open-ime-track";
    sheet.phase = "closing-pending";
    const h = sheet.panel.offsetHeight;
    if (h > 40) sheet.sheetHeight = h;
    sheet.closeStartPx = Math.max(mobileImeState.currentPx, mobileImeState.targetPx, 1);
    sheet.closeStartImeBottomCss = Math.max(mobileImeState.currentImeBottomCss, mobileImeState.targetImeBottomCss, 1);
    sheet.el.classList.add("is-ime-driven");
    applyMobileSheetTransform(sheet, wasDriven ? sheet.lastY : -mobileImeState.currentPx);
  }
}

function cancelMobileSheetImeClosing(id) {
  const sheet = mobileImeState.activeSheet;
  if (!sheet || sheet.id !== id) return;
  if (sheet.phase !== "closing-pending" && sheet.phase !== "closing" && sheet.phase !== "settling-close") return;
  clearMobileSheetTimers(sheet);
  stopMobileImeRaf();
  sheet.phase = "open";
  sheet.closeFinalize = null;
  sheet.el.classList.remove("is-ime-driven");
  sheet.panel.style.transform = "";
  sheet.panel.style.opacity = "";
}

function handleMobileSheetCustomExit(id, el, finalize) {
  const sheet = mobileImeState.activeSheet;
  const isThisSheet = Boolean(sheet && sheet.id === id && sheet.el === el);
  const imeActiveForClose = mobileImeState.nativeBridge && isThisSheet && (
    sheet.phase === "closing"
    || sheet.phase === "closing-pending"
    || sheet.phase === "settling-close"
    || mobileImeState.currentPx > 4
    || mobileImeState.animating
  );

  if (!imeActiveForClose) {
    if (isThisSheet) {
      clearMobileSheetTimers(sheet);
      stopMobileImeRaf();
      sheet.el.classList.remove("is-ime-driven");
      sheet.panel.style.transform = "";
      sheet.panel.style.opacity = "";
      sheet.closeFinalize = null;
      mobileImeState.activeSheet = null;
    }
    scheduleUnlockMobileSheetBackground(230);
    return false;
  }

  clearMobileSheetTimers(sheet);
  if (sheet.phase !== "closing" && sheet.phase !== "settling-close") {
    const wasDriven = sheet.phase === "opening" || sheet.phase === "pre-open" || sheet.phase === "settling-open" || sheet.phase === "open-ime-track";
    sheet.phase = "closing-pending";
    const h = sheet.panel.offsetHeight;
    if (h > 40) sheet.sheetHeight = h;
    sheet.closeStartPx = Math.max(mobileImeState.currentPx, mobileImeState.targetPx, 1);
    sheet.closeStartImeBottomCss = Math.max(mobileImeState.currentImeBottomCss, mobileImeState.targetImeBottomCss, 1);
    sheet.el.classList.add("is-ime-driven");
    applyMobileSheetTransform(sheet, wasDriven ? sheet.lastY : -mobileImeState.currentPx);
  }

  const finishClose = () => {
    cleanupMobileSheetImeState(sheet);
    finalize();
  };
  sheet.closeFinalize = finishClose;

  if (mobileImeState.currentPx <= 4 && !mobileImeState.animating) {
    if (sheet.lastY >= sheet.sheetHeight - 4) {
      finishClose();
    } else {
      sheet.phase = "settling-close";
      sheet.settleStartMs = performance.now();
      ensureMobileImeRaf();
    }
    return () => {};
  }

  if (sheet.phase === "closing" || sheet.phase === "settling-close") {
    sheet.closeWatchdogTimer = window.setTimeout(finishClose, 520);
  } else {
    sheet.closeWatchdogTimer = window.setTimeout(() => {
      sheet.closeWatchdogTimer = 0;
      if (mobileImeState.activeSheet !== sheet || !sheet.closeFinalize) return;
      // IME did not start closing animation — fall back smoothly to CSS slide-down
      stopMobileImeRaf();
      sheet.el.classList.remove("is-ime-driven");
      sheet.panel.style.transform = "";
      sheet.panel.style.opacity = "";
      sheet.closeWatchdogTimer = window.setTimeout(finishClose, 220);
    }, 180);
  }

  return () => {
    clearMobileSheetTimers(sheet);
    stopMobileImeRaf();
    sheet.closeFinalize = null;
  };
}

function scrollOpenExistingNoteEditorToEnd() {
  if (!activeModalNoteState || activeModalNoteState.isNew) return;
  const modal = document.getElementById("entry-modal");
  const editor = document.getElementById("modal-note-content");
  if (modal && !modal.hidden && editor && noteOpenScrollCleanup) {
    editor.scrollTop = editor.scrollHeight;
  }
}

function handleNativeImeStart(openingFlag, arg1, arg2, arg3, arg4) {
  const hasFullArgs = arguments.length >= 4;
  const targetImeBottomPx = arg1;
  const sysBottomPx = hasFullArgs ? arg2 : 0;
  const wvHeightPx = hasFullArgs ? arg3 : arg2;
  const rawDurationMs = arguments.length >= 5 ? Number(arg4) : 0;

  const sysBottomCss = nativeImePxToCssPx(sysBottomPx, wvHeightPx);
  const targetImeBottomCss = nativeImePxToCssPx(targetImeBottomPx, wvHeightPx);
  const targetOverlapCss = Math.max(0, targetImeBottomCss - sysBottomCss);
  const now = performance.now();

  const sheet = mobileImeState.activeSheet;
  let opening = Boolean(openingFlag);
  // Self-heal APK v1.1 direction bug when onStart precedes onApplyWindowInsets on opening
  if (!opening && sheet && sheet.phase === "pre-open" && targetImeBottomCss > 40 && mobileImeState.settledPx <= 4) {
    opening = true;
  }

  mobileImeState.animating = true;
  mobileImeState.opening = opening;
  mobileImeState.animStartPerfMs = now;
  mobileImeState.animDurationMs = Number.isFinite(rawDurationMs) && rawDurationMs >= 80 && rawDurationMs <= 1000
    ? rawDurationMs
    : (opening ? 250 : 210);
  mobileImeState.sysBottomCss = sysBottomCss;
  if (sysBottomCss > 0) mobileImeState.lastKnownSysBottomCss = sysBottomCss;
  mobileImeState.targetImeBottomCss = targetImeBottomCss;
  mobileImeState.targetPx = targetOverlapCss;
  if (targetOverlapCss > 40) mobileImeState.lastKnownOpenPx = targetOverlapCss;

  // Reset per-animation sampling state cleanly
  const initialIme = opening ? 0 : Math.max(mobileImeState.currentImeBottomCss, targetImeBottomCss);
  mobileImeState.hasProgressSample = false;
  mobileImeState.samplePerfMs = now;
  mobileImeState.latestRawImeCss = initialIme;
  mobileImeState.latestFrac = 0;
  mobileImeState.prevSampleImeCss = initialIme;
  mobileImeState.prevSamplePerfMs = now;
  mobileImeState.emaVel = 0;

  // Only update max-height if changed meaningfully (avoids synchronous style/layout invalidation on Frame 0)
  const desiredMaxInset = opening ? targetOverlapCss : mobileImeState.settledPx;
  setMobileImeCssVars({ maxInset: desiredMaxInset });

  if (!sheet || sheet.el.hidden) {
    ensureMobileImeRaf();
    return;
  }

  if (opening && sheet.phase === "pre-open") {
    clearMobileSheetTimers(sheet);
    const wakeMeasured = now - sheet.openStartMs;
    if (wakeMeasured >= 15 && wakeMeasured <= 220) {
      mobileImeState.wakeDelayMs = Math.round(mobileImeState.wakeDelayMs * 0.65 + wakeMeasured * 0.35);
    }
    sheet.handOffOffset = Math.max(0, sheet.lastY - sysBottomCss);
    sheet.handOffStartMs = now;
    sheet.phase = "opening";
    sheet.el.classList.add("is-ime-driven");
    ensureMobileImeRaf();
    return;
  }

  if (!opening && (sheet.phase === "closing-pending" || sheet.phase === "closing")) {
    sheet.phase = "closing";
    sheet.el.classList.add("is-ime-driven");
    sheet.closeStartPx = Math.max(mobileImeState.currentPx, targetOverlapCss, 1);
    sheet.closeStartImeBottomCss = Math.max(mobileImeState.currentImeBottomCss, targetImeBottomCss, 1);
    if (sheet.closeWatchdogTimer) {
      clearTimeout(sheet.closeWatchdogTimer);
      sheet.closeWatchdogTimer = 0;
    }
    if (sheet.closeFinalize) {
      sheet.closeWatchdogTimer = window.setTimeout(() => {
        sheet.closeWatchdogTimer = 0;
        sheet.closeFinalize?.();
      }, 520);
    }
    ensureMobileImeRaf();
    return;
  }

  // Sheet already open and user toggled keyboard manually (collapse/reopen keyboard while keeping sheet open)
  if (sheet.phase === "open" || sheet.phase === "settling-open" || sheet.phase === "open-ime-track") {
    clearMobileSheetTimers(sheet);
    if (sheet.phase === "open") {
      sheet.lastY = -mobileImeState.currentPx;
    }
    sheet.phase = "open-ime-track";
    sheet.el.classList.add("is-ime-driven");
    applyMobileSheetTransform(sheet, sheet.lastY);
    ensureMobileImeRaf();
  }
}

function handleNativeImeProgress(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
  // Pure O(1) state update with ZERO DOM writes — 120Hz rAF loop renders smoothly on VSYNC
  const hasFullArgs = arguments.length >= 5;
  // Prefer raw uncorrupted imeBottom (arg1 on APK v1.1 & v1.2) over spiky predicted (arg0 on APK v1.1)
  const rawImePx = hasFullArgs ? arg1 : arg0;
  const sysBottomPx = hasFullArgs ? arg2 : 0;
  const fraction = hasFullArgs ? arg3 : arg1;
  const wvHeightPx = hasFullArgs ? arg4 : arg2;
  const rawDurationMs = arguments.length >= 7 ? Number(arg6) : 0;

  const sysBottomCss = nativeImePxToCssPx(sysBottomPx, wvHeightPx);
  const rawImeCss = nativeImePxToCssPx(rawImePx, wvHeightPx);
  const overlapCss = Math.max(0, rawImeCss - sysBottomCss);
  const frac = Math.max(0, Math.min(1, Number(fraction) || 0));
  const now = performance.now();

  if (Number.isFinite(rawDurationMs) && rawDurationMs >= 80 && rawDurationMs <= 1000) {
    mobileImeState.animDurationMs = rawDurationMs;
  }
  mobileImeState.sysBottomCss = sysBottomCss;
  if (sysBottomCss > 0) mobileImeState.lastKnownSysBottomCss = sysBottomCss;
  if (rawImeCss > mobileImeState.targetImeBottomCss) {
    mobileImeState.targetImeBottomCss = rawImeCss;
    mobileImeState.targetPx = Math.max(mobileImeState.targetPx, overlapCss);
  }

  const isOpeningNoopFrame0 = mobileImeState.opening
    && !mobileImeState.hasProgressSample
    && rawImeCss <= 0.5
    && frac <= 0.001;
  const isClosingNoopFrame0 = !mobileImeState.opening
    && !mobileImeState.hasProgressSample
    && mobileImeState.targetImeBottomCss > 1
    && rawImeCss >= mobileImeState.targetImeBottomCss - 0.5
    && frac <= 0.001;

  if (!isOpeningNoopFrame0 && !isClosingNoopFrame0) {
    const dt = now - mobileImeState.prevSamplePerfMs;
    if (dt >= 4 && rawImeCss !== mobileImeState.prevSampleImeCss) {
      const instVel = Math.max(-4.5, Math.min(4.5, (rawImeCss - mobileImeState.prevSampleImeCss) / Math.min(dt, 60)));
      if (!mobileImeState.hasProgressSample || mobileImeState.emaVel === 0) {
        mobileImeState.emaVel = instVel;
      } else {
        mobileImeState.emaVel = mobileImeState.emaVel * 0.55 + instVel * 0.45;
      }
      mobileImeState.prevSampleImeCss = rawImeCss;
      mobileImeState.prevSamplePerfMs = now;
    }

    mobileImeState.hasProgressSample = true;
    mobileImeState.samplePerfMs = now;
    mobileImeState.latestRawImeCss = rawImeCss;
    mobileImeState.latestFrac = frac;
    mobileImeState.currentImeBottomCss = rawImeCss;
    mobileImeState.currentPx = overlapCss;
  }

  const sheet = mobileImeState.activeSheet;
  if (sheet && !sheet.el.hidden) {
    if (sheet.phase === "pre-open" && rawImeCss > 2) {
      clearMobileSheetTimers(sheet);
      mobileImeState.animating = true;
      mobileImeState.opening = true;
      sheet.handOffOffset = Math.max(0, sheet.lastY - (sysBottomCss - rawImeCss));
      sheet.handOffStartMs = now;
      sheet.phase = "opening";
      sheet.el.classList.add("is-ime-driven");
    } else if (sheet.phase === "closing-pending") {
      sheet.phase = "closing";
    }
  }
  ensureMobileImeRaf();
}

function handleNativeImeEnd(arg0, arg1, arg2) {
  const hasFullArgs = arguments.length >= 3;
  const finalImeBottomPx = arg0;
  const sysBottomPx = hasFullArgs ? arg1 : 0;
  const wvHeightPx = hasFullArgs ? arg2 : arg1;

  const sysBottomCss = nativeImePxToCssPx(sysBottomPx, wvHeightPx);
  const finalImeCss = nativeImePxToCssPx(finalImeBottomPx, wvHeightPx);
  const overlapCss = Math.max(0, finalImeCss - sysBottomCss);

  mobileImeState.animating = false;
  mobileImeState.sysBottomCss = sysBottomCss;
  if (sysBottomCss > 0) mobileImeState.lastKnownSysBottomCss = sysBottomCss;
  mobileImeState.currentImeBottomCss = finalImeCss;
  mobileImeState.latestRawImeCss = finalImeCss;
  mobileImeState.currentPx = overlapCss;
  mobileImeState.settledPx = overlapCss;
  if (overlapCss > 60) {
    mobileImeState.lastKnownOpenPx = overlapCss;
    persistStoredMobileImeMetrics({
      height: overlapCss,
      sysBottom: sysBottomCss,
      wakeDelayMs: mobileImeState.wakeDelayMs
    });
  }

  setMobileImeCssVars({ maxInset: overlapCss, settled: overlapCss });

  const sheet = mobileImeState.activeSheet;
  if (sheet && !sheet.el.hidden) {
    if (sheet.phase === "closing" || sheet.phase === "closing-pending" || sheet.phase === "settling-close") {
      if (overlapCss <= 4) {
        if (sheet.lastY >= sheet.sheetHeight - 4 || !sheet.closeFinalize) {
          setMobileImeCssVars({ inset: overlapCss });
          if (sheet.closeFinalize) {
            sheet.closeFinalize();
          } else {
            applyMobileSheetTransform(sheet, sheet.sheetHeight + 12);
          }
        } else {
          sheet.phase = "settling-close";
          sheet.settleStartMs = performance.now();
          ensureMobileImeRaf();
        }
      }
      OverlayStore.repositionActivePopover();
      return;
    }

    const targetY = -overlapCss;
    const gap = Math.abs(sheet.lastY - targetY);
    if (gap <= 0.8) {
      stopMobileImeRaf();
      finishMobileSheetOpenHandoff(sheet, overlapCss);
    } else {
      sheet.phase = "settling-open";
      sheet.settleStartMs = performance.now();
      sheet.settleTauMs = gap > 40 ? 28 : 16;
      sheet.settleMaxMs = gap > 40 ? Math.min(200, Math.round(80 + gap * 0.45)) : 80;
      sheet.settleMonotonicUp = false;
      sheet.el.classList.add("is-ime-driven");
      ensureMobileImeRaf();
    }
    return;
  }

  stopMobileImeRaf();
  setMobileImeCssVars({ inset: overlapCss });
  OverlayStore.repositionActivePopover();
}

function handleNativeImeApply(arg0, arg1, arg2) {
  if (mobileImeState.animating) return;
  const hasFullArgs = arguments.length >= 3;
  const settledImeBottomPx = arg0;
  const sysBottomPx = hasFullArgs ? arg1 : 0;
  const wvHeightPx = hasFullArgs ? arg2 : arg1;

  const sysBottomCss = nativeImePxToCssPx(sysBottomPx, wvHeightPx);
  const settledImeCss = nativeImePxToCssPx(settledImeBottomPx, wvHeightPx);
  const overlapCss = Math.max(0, settledImeCss - sysBottomCss);

  mobileImeState.sysBottomCss = sysBottomCss;
  if (sysBottomCss > 0) mobileImeState.lastKnownSysBottomCss = sysBottomCss;
  mobileImeState.currentImeBottomCss = settledImeCss;
  mobileImeState.latestRawImeCss = settledImeCss;
  mobileImeState.currentPx = overlapCss;
  mobileImeState.settledPx = overlapCss;
  if (overlapCss > 60) {
    mobileImeState.lastKnownOpenPx = overlapCss;
    persistStoredMobileImeMetrics({ height: overlapCss, sysBottom: sysBottomCss });
  }

  setMobileImeCssVars({ maxInset: overlapCss, settled: overlapCss });

  const sheet = mobileImeState.activeSheet;
  if (sheet && !sheet.el.hidden) {
    if (sheet.phase === "pre-open" && overlapCss > 4) {
      // OEM / Android <= 10 fallback when onApplyWindowInsets arrived without onStart/onProgress
      clearMobileSheetTimers(sheet);
      sheet.phase = "settling-open";
      sheet.settleStartMs = performance.now();
      sheet.settleTauMs = 26;
      sheet.settleMaxMs = 170;
      sheet.settleMonotonicUp = true;
      sheet.el.classList.add("is-ime-driven");
      ensureMobileImeRaf();
      return;
    }
    if ((sheet.phase === "closing" || sheet.phase === "closing-pending" || sheet.phase === "settling-close") && overlapCss <= 4) {
      setMobileImeCssVars({ inset: overlapCss });
      if (sheet.closeFinalize) sheet.closeFinalize();
      return;
    }
  }
  setMobileImeCssVars({ inset: overlapCss });
  OverlayStore.repositionActivePopover();
}

function initVisualViewportImeSync() {
  const vv = window.visualViewport;
  if (!vv) return;
  let vvRaf = 0;
  const sync = () => {
    vvRaf = 0;
    if (mobileImeState.nativeBridge) return;
    if (vv.scale && vv.scale > 1.02) return;
    if (Math.abs(window.innerWidth - mobileImeState.baseInnerWidth) > 24) {
      mobileImeState.baseInnerWidth = window.innerWidth;
      mobileImeState.baseInnerHeight = window.innerHeight;
    } else if (window.innerHeight > mobileImeState.baseInnerHeight) {
      mobileImeState.baseInnerHeight = window.innerHeight;
    }

    const rawOffset = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
    const layoutShrink = Math.max(0, mobileImeState.baseInnerHeight - window.innerHeight);
    const imeCssPx = rawOffset > 60 ? rawOffset : 0;

    if (imeCssPx > 60) {
      mobileImeState.browserImeMode = "visual";
      mobileImeState.lastKnownOpenPx = imeCssPx;
      persistStoredMobileImeMetrics({ height: imeCssPx, browserMode: "visual" });
    } else if (layoutShrink > 80 && rawOffset <= 20 && mobileImeState.browserImeMode !== "visual") {
      mobileImeState.browserImeMode = "layout";
      persistStoredMobileImeMetrics({ browserMode: "layout" });
    }

    const prevPx = mobileImeState.currentPx;
    mobileImeState.currentPx = imeCssPx;
    mobileImeState.settledPx = imeCssPx;

    const sheet = mobileImeState.activeSheet;
    if (sheet && !sheet.el.hidden) {
      setMobileImeCssVars({
        maxInset: imeCssPx,
        settled: imeCssPx,
        availHeight: imeCssPx > 0 ? Math.max(180, vv.height) : 0
      });
      if (sheet.phase === "browser-pre-open" || sheet.phase === "browser-open") {
        if (imeCssPx > 0 || sheet.phase === "browser-open") {
          sheet.browserConfirmed = true;
          clearMobileSheetTimers(sheet);
          if (Math.abs(sheet.browserTargetInset - imeCssPx) > 1.5) {
            const now = performance.now();
            const delta = Math.abs(-imeCssPx - sheet.lastY);
            sheet.browserStartY = sheet.lastY;
            sheet.browserStartMs = now;
            sheet.browserTargetInset = imeCssPx;
            sheet.browserDur = Math.max(110, Math.min(220, Math.round(delta * 0.72)));
          }
          ensureMobileImeRaf();
        }
      } else if (sheet.phase === "open" && Math.abs(prevPx - imeCssPx) > 1.5) {
        const now = performance.now();
        const delta = Math.abs(-imeCssPx - (-prevPx));
        sheet.phase = "browser-open";
        sheet.browserStartY = -prevPx;
        sheet.lastY = -prevPx;
        sheet.browserStartMs = now;
        sheet.browserTargetInset = imeCssPx;
        sheet.browserDur = Math.max(120, Math.min(220, Math.round(delta * 0.72)));
        sheet.browserConfirmed = true;
        sheet.el.classList.add("is-ime-driven");
        applyMobileSheetTransform(sheet, -prevPx);
        ensureMobileImeRaf();
      }
      OverlayStore.repositionActivePopover();
      return;
    }

    setMobileImeCssVars({
      inset: imeCssPx,
      maxInset: imeCssPx,
      settled: imeCssPx,
      availHeight: imeCssPx > 0 ? Math.max(180, vv.height) : 0
    });
    OverlayStore.repositionActivePopover();
  };
  const schedule = () => {
    if (vvRaf) return;
    vvRaf = requestAnimationFrame(sync);
  };
  vv.addEventListener("resize", schedule, { passive: true });
  vv.addEventListener("scroll", schedule, { passive: true });
}

function initMobileImeBridge() {
  const bridge = window.TianziAndroid;
  if (bridge && typeof bridge.enableNativeImeBridge === "function") {
    mobileImeState.nativeBridge = true;
    document.documentElement.classList.add("tz-ime-native");
    window.__tzNativeIme = {
      start: handleNativeImeStart,
      progress: handleNativeImeProgress,
      end: handleNativeImeEnd,
      apply: handleNativeImeApply
    };
    try {
      bridge.enableNativeImeBridge();
    } catch {
      mobileImeState.nativeBridge = false;
      document.documentElement.classList.remove("tz-ime-native");
    }
  } else if (bridge) {
    mobileImeState.legacyAndroidResize = true;
  }
  initVisualViewportImeSync();
}
initMobileImeBridge();

function dismissEntryModal(reason = "exit") {
  closeNoteTagComboboxPopover("modal-dismiss");
  closeNoteTagAllDrawer({ restoreFocus: false });
  const modal = document.getElementById("entry-modal");
  if (modal && document.activeElement && modal.contains(document.activeElement)) {
    prepareMobileSheetImeClosing("entry-modal");
    document.activeElement.blur();
  }
  const popped = OverlayStore.popModal("entry-modal", reason, { skipOnClose: true });
  if (!popped && modal && !modal.classList.contains("is-closing")) {
    modal.hidden = true;
    if (mobileImeState.activeSheet?.id === "entry-modal") {
      cleanupMobileSheetImeState(mobileImeState.activeSheet);
    }
  }
}
const appSheetDragBound = new WeakSet();
function bindAppSheetDragDismiss(modalEl, modalId) {
  if (!modalEl || appSheetDragBound.has(modalEl)) return;
  const sheet = modalEl.querySelector(".app-sheet, .app-select-sheet");
  const dragTargets = [...modalEl.querySelectorAll(".app-sheet-handle, .app-sheet-head")];
  if (!sheet || !dragTargets.length) return;
  appSheetDragBound.add(modalEl);

  let dragging = false;
  let pointerId = null;
  let startY = 0;
  let startTime = 0;
  let deltaY = 0;

  const canSwipeClose = () => (
    modalEl.classList.contains("app-select-sheet-backdrop")
    || window.matchMedia("(max-width: 700px)").matches
  );

  const startDrag = (clientY, pId = null) => {
    if (!canSwipeClose() || !OverlayStore.hasModal(modalId)) return;
    dragging = true;
    pointerId = pId;
    startY = clientY;
    startTime = performance.now();
    deltaY = 0;
    sheet.classList.add("is-dragging");
  };

  const moveDrag = (clientY, event) => {
    if (!dragging) return;
    const rawDy = clientY - startY;
    deltaY = rawDy < 0 ? -Math.sqrt(Math.abs(rawDy)) * 2.2 : rawDy;
    if (event?.cancelable) event.preventDefault();
    sheet.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    pointerId = null;
    const elapsed = Math.max(1, performance.now() - startTime);
    const velocity = Math.max(0, deltaY) / elapsed;
    const shouldClose = deltaY > 80 || (velocity > 0.45 && deltaY > 28);
    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";
    if (shouldClose) {
      OverlayStore.popModal(modalId, "swipe");
    }
  };

  dragTargets.forEach((target) => {
    target.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target?.closest?.("button, input, a")) return;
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

function showModal(id, options = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  const expectKeyboard = options?.expectKeyboard !== false;
  clearFocusedNoteCard({ collapseAutoExpanded: false });
  const level = OverlayStore.getModalLevel(id);
  const isMobileViewport = window.matchMedia("(max-width: 700px)").matches;
  const isMobileNoteSheet = id === "entry-modal"
    && el.classList.contains("note-sheet-mode")
    && isMobileViewport;
  const isMobileTodoSheet = id === "todo-modal" && el.classList.contains("todo-sheet-mode");
  const isAppSheetBackdrop = el.classList.contains("app-sheet-backdrop");
  const isMobileAppSheet = isAppSheetBackdrop && isMobileViewport;
  const isSheet = isMobileNoteSheet
    || isMobileTodoSheet
    || isMobileAppSheet
    || ((id === "tag-manager-modal" || id === "todo-tag-manager-modal") && isMobileViewport);
  const type = level === "L4" ? "confirm" : (isSheet ? "sheet" : "dialog");
  const isNoteDeleteCard = id === "note-action-modal" && el.classList.contains("is-note-delete-card");
  if (isAppSheetBackdrop) {
    bindAppSheetDragDismiss(el, id);
    const sheetPanel = el.querySelector(".app-sheet");
    if (sheetPanel) {
      sheetPanel.classList.remove("is-dragging");
      sheetPanel.style.transform = "";
    }
  }
  if (isMobileNoteSheet || isMobileTodoSheet) {
    prepareMobileSheetImeOpen(id, { expectKeyboard });
  }
  OverlayStore.pushModal({
    id,
    type,
    level,
    el,
    backdrop: true,
    closeOnBackdrop: true,
    backdropClass: isMobileTodoSheet
      ? "is-sheet-backdrop is-blur-sheet"
      : ((isMobileNoteSheet || isMobileAppSheet) ? "is-sheet-backdrop" : ""),
    exitDurationMs: isNoteDeleteCard ? 150 : ((isMobileNoteSheet || isMobileTodoSheet || isMobileAppSheet) ? 220 : 0),
    backdropExitMs: (isMobileNoteSheet || isMobileTodoSheet) ? 220 : (isMobileAppSheet ? 180 : 0),
    onExit: (isMobileNoteSheet || isMobileTodoSheet)
      ? (modalEl, finalize) => handleMobileSheetCustomExit(id, modalEl, finalize)
      : null,
    onClose: () => {
      if (isAppSheetBackdrop) {
        const sheetPanel = el.querySelector(".app-sheet");
        if (sheetPanel) {
          sheetPanel.classList.remove("is-dragging");
          sheetPanel.style.transform = "";
        }
      }
      if (id === "settings-modal") {
        setSuperAdminSubViewOpen(false, { immediate: true });
      }
      if (id === "app-confirm-modal") {
        const resolve = pendingAppConfirmResolve;
        pendingAppConfirmResolve = null;
        if (resolve) resolve(false);
        return;
      }
      if (id === "device-rename-modal") {
        const resolve = pendingDeviceRenameResolve;
        pendingDeviceRenameResolve = null;
        if (resolve) resolve(null);
        return;
      }
      if (id === "todo-modal") {
        todoDialogDraft = null;
        if (document.activeElement && el.contains(document.activeElement)) {
          document.activeElement.blur();
        }
        return;
      }
      if (id === "note-kb-link-modal") {
        noteKbLinkState = null;
        if (document.activeElement && el.contains(document.activeElement)) {
          document.activeElement.blur();
        }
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
function showConfirmDialog({ title = "确认继续吗？", desc = "", tags = [], confirmText = "确定", cancelText = "取消", danger = false, option = null } = {}) {
  if (pendingAppConfirmResolve) settleAppConfirm(false);
  const modal = document.getElementById("app-confirm-modal");
  if (!modal) return Promise.resolve(false);
  document.querySelector("#app-confirm-title").textContent = title;
  document.querySelector("#app-confirm-desc").textContent = desc;
  const optionRow = modal.querySelector("#app-confirm-option");
  const checkbox = modal.querySelector("#app-confirm-checkbox");
  optionRow.hidden = !option;
  checkbox.disabled = !option;
  checkbox.checked = false;
  modal.querySelector("#app-confirm-option-label").textContent = option?.label || "";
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
  return new Promise((resolve) => {
    pendingAppConfirmResolve = (accepted) => {
      if (option) option.checked = accepted && checkbox.checked;
      checkbox.checked = false;
      checkbox.disabled = true;
      optionRow.hidden = true;
      resolve(accepted);
    };
  });
}
document.querySelector("#app-confirm-ok")?.addEventListener("click", () => settleAppConfirm(true));

const APP_SELECT_CHECK_SVG = `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.8 9.4 7.3 13l6.9-7.5"/></svg>`;
let activeSelectSheetState = null;
let appSelectSheetCloseTimer = 0;
let appSelectSheetBound = false;

function openSelectSheet({ title = "请选择", subtitle = "", value = "", options = [], onSelect = null } = {}) {
  const modal = document.getElementById("app-select-sheet-modal");
  if (!modal) return;
  const sheet = modal.querySelector("#app-select-sheet");
  const titleEl = modal.querySelector("#app-select-sheet-title");
  const subtitleEl = modal.querySelector("#app-select-sheet-subtitle");
  const optionsEl = modal.querySelector("#app-select-sheet-options");
  if (!optionsEl) return;

  window.clearTimeout(appSelectSheetCloseTimer);
  activeSelectSheetState = {
    value: String(value ?? ""),
    options: Array.isArray(options) ? options : [],
    onSelect
  };

  if (titleEl) titleEl.textContent = title || "请选择";
  if (subtitleEl) {
    subtitleEl.textContent = subtitle || "";
    subtitleEl.hidden = !subtitle;
  }

  const renderOptions = (selectedVal) => {
    optionsEl.innerHTML = activeSelectSheetState.options.map((opt, idx) => {
      const val = String(opt.value ?? "");
      const isSelected = val === String(selectedVal ?? "");
      const isDisabled = Boolean(opt.disabled);
      const badgeClass = opt.badgeKind === "rec"
        ? "is-rec"
        : (opt.badgeKind === "paid" ? "is-paid" : "is-free");
      const badgeHtml = opt.badge
        ? `<span class="app-select-opt-badge ${badgeClass}">${esc(opt.badge)}</span>`
        : "";
      const iconHtml = opt.iconSvg
        ? `<span class="app-select-opt-ico" aria-hidden="true">${opt.iconSvg}</span>`
        : "";
      const descHtml = opt.desc
        ? `<div class="app-select-opt-desc">${esc(opt.desc)}</div>`
        : "";
      return `<button type="button" class="app-select-option${isSelected ? " is-selected" : ""}${isDisabled ? " is-disabled" : ""}" role="radio" aria-checked="${isSelected ? "true" : "false"}" data-app-select-idx="${idx}"${isDisabled ? " disabled aria-disabled=\"true\"" : ""}>
        <span class="app-select-opt-left">
          ${iconHtml}
          <span class="app-select-opt-text">
            <span class="app-select-opt-title"><span>${esc(opt.label ?? val)}</span>${badgeHtml}</span>
            ${descHtml}
          </span>
        </span>
        <span class="app-select-opt-check" aria-hidden="true">${isSelected ? APP_SELECT_CHECK_SVG : ""}</span>
      </button>`;
    }).join("");
  };

  renderOptions(activeSelectSheetState.value);

  if (!appSelectSheetBound) {
    appSelectSheetBound = true;
    bindAppSheetDragDismiss(modal, "app-select-sheet-modal");
    modal.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-app-select-idx]");
      if (!btn || btn.disabled || !activeSelectSheetState) return;
      const idx = Number(btn.dataset.appSelectIdx);
      const opt = activeSelectSheetState.options[idx];
      if (!opt || opt.disabled) return;
      const nextVal = String(opt.value ?? "");
      activeSelectSheetState.value = nextVal;
      renderOptions(nextVal);
      const cb = activeSelectSheetState.onSelect;
      window.clearTimeout(appSelectSheetCloseTimer);
      appSelectSheetCloseTimer = window.setTimeout(() => {
        OverlayStore.popModal("app-select-sheet-modal", "select");
        if (typeof cb === "function") cb(nextVal, opt);
      }, 95);
    });
  }

  if (sheet) {
    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";
  }

  const topModal = OverlayStore.getTopModal();
  const stackLevel = topModal && topModal.id !== "app-select-sheet-modal" && topModal.level === "L4" ? "L4" : "L3";
  const inheritedBackdropClass = topModal && topModal.level === "L3" && topModal.id !== "app-select-sheet-modal"
    ? (topModal.backdropClass || "")
    : "";

  OverlayStore.pushModal({
    id: "app-select-sheet-modal",
    type: "sheet",
    level: stackLevel,
    el: modal,
    backdrop: false,
    backdropClass: inheritedBackdropClass,
    closeOnBackdrop: true,
    exitDurationMs: 220,
    onClose: () => {
      window.clearTimeout(appSelectSheetCloseTimer);
      if (sheet) {
        sheet.classList.remove("is-dragging");
        sheet.style.transform = "";
      }
    }
  });
}

function enhanceNativeSelect(selectEl, { title = "", subtitle = "", compact = false, onOpen = null } = {}) {
  if (!selectEl || selectEl.tagName !== "SELECT") return null;
  let trigger = selectEl._tzSelectTrigger;
  const syncTrigger = () => {
    if (!trigger) return;
    const selectedOpt = selectEl.selectedOptions?.[0]
      || [...selectEl.options].find((o) => o.value === selectEl.value)
      || selectEl.options[0];
    const textEl = trigger.querySelector(".tz-select-trigger-text");
    if (textEl) textEl.textContent = selectedOpt ? selectedOpt.textContent.trim() : "请选择";
    trigger.disabled = Boolean(selectEl.disabled);
  };
  if (trigger && trigger.isConnected) {
    syncTrigger();
    return trigger;
  }
  selectEl.hidden = true;
  selectEl.setAttribute("tabindex", "-1");
  trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = compact ? "tz-select-trigger is-compact" : "tz-select-trigger";
  trigger.setAttribute("aria-haspopup", "dialog");
  const resolvedLabel = title
    || selectEl.getAttribute("aria-label")
    || selectEl.closest("label.field")?.querySelector("span")?.firstChild?.textContent?.trim()
    || "请选择";
  trigger.setAttribute("aria-label", resolvedLabel);
  trigger.innerHTML = `<span class="tz-select-trigger-text"></span><span class="tz-select-trigger-caret" aria-hidden="true">▾</span>`;
  selectEl.insertAdjacentElement("afterend", trigger);
  selectEl._tzSelectTrigger = trigger;
  selectEl._tzSyncTrigger = syncTrigger;

  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (selectEl.disabled) return;
    if (typeof onOpen === "function") onOpen(selectEl, trigger);
    const options = [...selectEl.options].map((opt) => ({
      value: opt.value,
      label: opt.textContent.trim(),
      disabled: opt.disabled
    }));
    openSelectSheet({
      title: resolvedLabel,
      subtitle,
      value: selectEl.value,
      options,
      onSelect: (val) => {
        if (selectEl.value !== val) {
          selectEl.value = val;
          syncTrigger();
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          syncTrigger();
        }
      }
    });
  });

  selectEl.addEventListener("change", syncTrigger);
  syncTrigger();
  return trigger;
}

function closeModal(id) {
  if (id === "app-confirm-modal") {
    settleAppConfirm(false);
    return;
  }
  if (id === "device-rename-modal") {
    settleDeviceRename(null);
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
// 同一记录的写入和永久删除串行。只有最新一次操作的成功响应可以清除待同步标记。
function queueRemoteWrite(id, operation, { silentConstraintError = false } = {}) {
  const owner = session.user.id;
  const previous = remoteWrites.get(id);
  const run = (previous || Promise.resolve()).then(async () => {
    if (session?.user.id !== owner || remoteWrites.get(id) !== run) return false;
    try {
      const { error } = await operation();
      if (error) throw error;
      return session?.user.id === owner;
    } catch (err) {
      const rawMsg = String(err?.message || "");
      const isKindConstraint = silentConstraintError && /entries_kind_check|check constraint/i.test(rawMsg);
      if (session?.user.id === owner && !isKindConstraint) {
        const restrictionMatch = rawMsg.match(/TIANZI_(?:MEDIA_UPLOAD_RESTRICTED|ENTRY_TOO_LARGE):\s*(.+)/);
        if (restrictionMatch) {
          setSyncLabel("写入受限", "error");
          showToast(restrictionMatch[1].trim());
        } else {
          setSyncLabel("同步失败，待重试", "error");
          showToast("云端写入失败，请检查网络并重试同步");
        }
      }
      return false;
    }
  }).finally(() => {
    if (remoteWrites.get(id) === run) remoteWrites.delete(id);
  });
  remoteWrites.set(id, run);
  return run;
}
async function saveRemote(entry, options = {}) {
  if (storageFailures.has(PRE_CLOUD_KEY)) return false;
  if (!cloud || !session) {
    if (localStorage.getItem(MODE_KEY) !== "cloud") return true;
    markPendingSync(entry.id);
    return false;
  }
  const { id, updatedAt } = entry;
  const current = entries.find((item) => item.id === id);
  if (!current || current.updatedAt !== updatedAt || readPendingDeleteIds().includes(id)) return false;
  markPendingSync(id);
  const seq = entryMutationSeq.get(id);
  const row = JSON.parse(JSON.stringify(entryToRow(entry)));
  setSyncLabel("正在同步…", "busy");
  const ok = await queueRemoteWrite(id, () => cloud.from("entries").upsert(row, { onConflict: "id" }), options);
  if (!ok) return false;
  if (entryMutationSeq.get(id) === seq && entries.find((item) => item.id === id)?.updatedAt === updatedAt) {
    recordEntryMutation(id);
    clearPendingSync(id);
  }
  setSyncLabel("已同步");
  return true;
}
async function deleteRemote(id) {
  clearPendingSync(id);
  markPendingDelete(id);
  if (!cloud || !session) return false;
  const seq = entryMutationSeq.get(id);
  setSyncLabel("正在同步…", "busy");
  const ok = await queueRemoteWrite(id, () => cloud.from("entries").delete().eq("id", id));
  if (ok && entryMutationSeq.get(id) === seq) {
    recordEntryMutation(id);
    clearPendingDelete(id);
    setSyncLabel("已同步");
  }
  return ok;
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
        const oldWrap = list.querySelector(`[data-note-wrap="${CSS.escape(entry.id)}"]`) || list.querySelector(`[data-note-card="${CSS.escape(entry.id)}"]`);
        const cardElement = document.createElement("div"); cardElement.innerHTML = noteCard(entry);
        const nextWrap = cardElement.firstElementChild;
        if (oldWrap) {
          oldWrap.replaceWith(nextWrap);
          bindNoteCardEdit(nextWrap.querySelector("[data-note-card]") || nextWrap);
        } else {
          list.innerHTML = renderNotesListMarkup(filtered("notes"));
          bindNoteCardsList(list);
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
  const saved = !immediatePersist || persistLocal();
  if (!immediatePersist) schedulePersistLocal();
  if (saved && !silent) showToast(isDraft ? `未保存小记已自动存为「${DRAFT_NOTE_TAG}」` : old ? "小记已保存" : "小记已保存");
  void saveRemote(entry);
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
    prepareMobileSheetImeClosing("entry-modal");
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
      const likelyHasContent = Boolean(
        modalEditor && (modalEditor.textContent.trim() || modalEditor.querySelector("img, [data-todo], a"))
      );
      if (likelyHasContent) prepareMobileSheetImeClosing("entry-modal");
      if (modalEditor && document.activeElement === modalEditor) {
        modalEditor.blur();
        await new Promise((r) => setTimeout(r, 30));
      }
      const html = modalEditor?.innerHTML || "";
      if (!hasNoteContent(html)) {
        cancelMobileSheetImeClosing("entry-modal");
        showToast("请先输入小记内容");
        modalEditor?.focus();
        return;
      }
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
  if (!skipConfirm) {
    const confirmed = await showConfirmDialog({
      title: `删除「${entry.title || "这条记录"}」`,
      desc: "删除后将从本机与云端移除，此操作无法撤销。",
      confirmText: "确认删除",
      danger: true
    });
    if (!confirmed) return false;
  }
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
      void saveRemote(entry);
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
        void saveRemote(entry);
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
 * 解析小记正文用于转为待办：
 * - 包含显式待办清单（[data-todo="1"]）或列表（<ul>/<ol>）→ 自动提取结构化子待办并保留原勾选状态；
 * - 普通多行纯文本 → 默认不强行拆分子待办（首行作标题，完整正文写入备注）；
 *   当用户显式开启 splitPlainLines 时，才将第 2 行起逐行拆分为子待办。
 */
function parseNoteForTodo(entry, { splitPlainLines = false } = {}) {
  const html = noteDisplayHtml(entry);
  if (!html) return null;
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return null;

  const lines = [];
  const cleanLine = (raw) => String(raw || "").replace(/\u200B/g, "").replace(/\r/g, "").trim();
  const pushTextLines = (rawText) => {
    String(rawText || "").split(/\n+/).forEach((part) => {
      const text = cleanLine(part);
      if (text) lines.push({ text, kind: "text", done: false });
    });
  };
  const isBlockTag = (tag) => ["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "UL", "OL"].includes(tag);

  const walk = (node) => {
    let inlineBuf = "";
    const flushInline = () => {
      if (inlineBuf) {
        pushTextLines(inlineBuf);
        inlineBuf = "";
      }
    };
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        inlineBuf += child.nodeValue || "";
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const tag = child.tagName;
      if (tag === "BR") {
        inlineBuf += "\n";
        return;
      }
      if (child.matches('[data-todo="1"]')) {
        flushInline();
        const label = child.querySelector('[data-todo-text="1"]');
        let rawText = "";
        if (label) {
          rawText = label.textContent || "";
        } else {
          const clone = child.cloneNode(true);
          clone.querySelectorAll('[data-todo-check="1"]').forEach((el) => el.remove());
          rawText = clone.textContent || "";
        }
        const text = cleanLine(rawText);
        if (text) lines.push({ text, kind: "todo", done: child.dataset.done === "1" });
        return;
      }
      if (tag === "UL" || tag === "OL") {
        flushInline();
        child.querySelectorAll(":scope > li").forEach((li) => {
          const text = cleanLine(li.textContent || "");
          if (text) lines.push({ text, kind: "list", done: false });
        });
        return;
      }
      if (isBlockTag(tag)) {
        flushInline();
        if (child.querySelector('[data-todo="1"], ul, ol, div, p, blockquote, h1, h2, h3, h4, h5, h6')) {
          walk(child);
        } else {
          const clone = child.cloneNode(true);
          clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
          pushTextLines(clone.textContent || "");
        }
        return;
      }
      const clone = child.cloneNode(true);
      clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
      inlineBuf += clone.textContent || "";
    });
    flushInline();
  };

  walk(root);
  if (!lines.length) return null;

  const first = lines[0];
  const hasExplicitList = lines.some((line) => line.kind === "todo" || line.kind === "list");
  const canSplitLines = !hasExplicitList && lines.length > 1;
  const shouldSplit = hasExplicitList || (canSplitLines && Boolean(splitPlainLines));
  const title = first.text.slice(0, 120).replace(/[\uD800-\uDBFF]$/, "");
  const fullJoined = lines.map((line) => line.text).join("\n");

  if (!shouldSplit) {
    const needBody = lines.length > 1 || first.text.length > 120;
    return {
      title,
      subtasks: [],
      original: needBody ? fullJoined : "",
      hasExplicitList,
      canSplitLines,
      plainLineCount: lines.length,
      splitSubCount: Math.max(0, lines.length - 1)
    };
  }

  let sourceLines = [];
  let extraNoteLines = [];
  if (hasExplicitList) {
    sourceLines = lines.filter((line) => line.kind === "todo" || line.kind === "list");
    extraNoteLines = lines.filter((line, idx) => idx > 0 && line.kind === "text");
  } else {
    sourceLines = lines.slice(1);
  }
  const overflow = first.text.length > 120
    || sourceLines.some((line) => line.text.length > 160)
    || extraNoteLines.length > 0;
  const original = overflow ? fullJoined : "";
  const subtasks = sourceLines.map((item) => ({
    id: crypto.randomUUID(),
    title: item.text.slice(0, 160).replace(/[\uD800-\uDBFF]$/, ""),
    completed: Boolean(item.done)
  }));
  return {
    title,
    subtasks,
    original,
    hasExplicitList,
    canSplitLines,
    plainLineCount: lines.length,
    splitSubCount: Math.max(0, lines.length - 1)
  };
}

function parseCnNumberToken(raw) {
  const s = String(raw || "").trim();
  if (!s) return NaN;
  if (/^\d+$/.test(s)) return Number(s);
  const map = { "零": 0, "〇": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  if (s === "十") return 10;
  if (s.includes("十")) {
    const [left, right] = s.split("十");
    const tens = left ? map[left] : 1;
    const ones = right ? map[right] : 0;
    if (tens === undefined || ones === undefined) return NaN;
    return tens * 10 + ones;
  }
  return map[s] !== undefined ? map[s] : NaN;
}

/**
 * 纯本地正则识别小记正文中的明确日期/时间表达（零外部请求，仅用于转换弹窗建议，可一键取消）。
 */
function detectNoteDateSuggestion(rawText, now = new Date()) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return null;

  const baseNow = new Date(now.getTime());
  const todayStart = new Date(baseNow.getFullYear(), baseNow.getMonth(), baseNow.getDate(), 0, 0, 0, 0);
  let targetDate = null;
  let dateMatchEnd = -1;
  let matchedDateStr = "";

  const setCandidate = (year, month, day, matchStr, endIdx) => {
    const d = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (Number.isNaN(d.getTime()) || d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return false;
    targetDate = d;
    matchedDateStr = matchStr;
    dateMatchEnd = endIdx;
    return true;
  };

  // 1. 完整年月日：2027年1月5日 / 2027-01-05 / 2027/1/5
  let m = text.match(/(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*[日号]?/);
  if (m) {
    setCandidate(Number(m[1]), Number(m[2]), Number(m[3]), m[0], m.index + m[0].length);
  }

  // 2. 月日：12月19日 / 3月5号
  if (!targetDate) {
    m = text.match(/(?<!\d)(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
    if (m) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      let year = baseNow.getFullYear();
      const candidate = new Date(year, month - 1, day, 0, 0, 0, 0);
      if (!Number.isNaN(candidate.getTime()) && candidate < todayStart) {
        year += 1;
      }
      setCandidate(year, month, day, m[0], m.index + m[0].length);
    }
  }

  // 3. 相对天：大后天 / 后天 / 明天 / 明日 / 今天 / 今日
  if (!targetDate) {
    m = text.match(/(大后天|后天|明天|明日|今天|今日)/);
    if (m) {
      const offsetMap = { "今天": 0, "今日": 0, "明天": 1, "明日": 1, "后天": 2, "大后天": 3 };
      const d = new Date(todayStart.getTime());
      d.setDate(d.getDate() + offsetMap[m[1]]);
      targetDate = d;
      matchedDateStr = m[0];
      dateMatchEnd = m.index + m[0].length;
    }
  }

  // 4. 周几：(下|本|这)?(周|星期)[一二三四五六日天]
  if (!targetDate) {
    m = text.match(/(下|本|这)?(?:周|星期)([一二三四五六日天])/);
    if (m) {
      const wdMap = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7 };
      const targetWd = wdMap[m[2]];
      const curWd = baseNow.getDay() === 0 ? 7 : baseNow.getDay();
      let diff = targetWd - curWd;
      if (m[1] === "下") {
        diff += 7;
      } else if (!m[1] && diff < 0) {
        diff += 7;
      }
      const d = new Date(todayStart.getTime());
      d.setDate(d.getDate() + diff);
      targetDate = d;
      matchedDateStr = m[0];
      dateMatchEnd = m.index + m[0].length;
    }
  }

  // 5. 时间解析（优先在日期后 16 字内查找；若无日期则仅当含明确时段词才匹配“今天/明天”）
  let hour = null;
  let minute = 0;
  let matchedTimeStr = "";

  const extractTime = (snippet, requirePeriod) => {
    const cnRe = /(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|明晚)?\s*([0-2]?\d|十二|十一|十|两|[一二三四五六七八九])\s*[点时](?:(半)|([0-5]?\d|五十[一二三四五六七八九]?|四十[一二三四五六七八九]?|三十[一二三四五六七八九]?|二十[一二三四五六七八九]?|十[一二三四五六七八九]?|[零一二三四五六七八九])\s*分?)?/;
    const tm = snippet.match(cnRe);
    if (tm && (!requirePeriod || tm[1])) {
      const period = tm[1] || "";
      let h = parseCnNumberToken(tm[2]);
      let min = 0;
      if (tm[3] === "半") min = 30;
      else if (tm[4]) min = parseCnNumberToken(tm[4]);
      if (Number.isFinite(h) && Number.isFinite(min) && h >= 0 && h <= 23 && min >= 0 && min <= 59) {
        if ((period === "下午" || period === "傍晚" || period === "晚上" || period === "今晚" || period === "明晚") && h >= 1 && h <= 11) h += 12;
        else if (period === "中午" && h >= 1 && h <= 6) h += 12;
        else if (period === "凌晨" && h === 12) h = 0;
        return { hour: h, minute: min, period, raw: tm[0].trim() };
      }
    }
    const colonRe = /(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|明晚)?\s*(\d{1,2})[:：]([0-5]\d)(?!\d)/;
    const cm = snippet.match(colonRe);
    if (cm && (!requirePeriod || cm[1])) {
      const period = cm[1] || "";
      let h = Number(cm[2]);
      const min = Number(cm[3]);
      if (h >= 0 && h <= 23) {
        if ((period === "下午" || period === "傍晚" || period === "晚上" || period === "今晚" || period === "明晚") && h >= 1 && h <= 11) h += 12;
        else if (period === "中午" && h >= 1 && h <= 6) h += 12;
        return { hour: h, minute: min, period, raw: cm[0].trim() };
      }
    }
    return null;
  };

  if (targetDate) {
    const afterSnippet = text.slice(dateMatchEnd, dateMatchEnd + 16);
    const tInfo = extractTime(afterSnippet, false);
    if (tInfo) {
      hour = tInfo.hour;
      minute = tInfo.minute;
      matchedTimeStr = tInfo.raw;
    }
  } else {
    const tInfo = extractTime(text, true);
    if (tInfo) {
      const d = new Date(todayStart.getTime());
      if (tInfo.period === "明晚") d.setDate(d.getDate() + 1);
      targetDate = d;
      hour = tInfo.hour;
      minute = tInfo.minute;
      matchedTimeStr = tInfo.raw;
    }
  }

  if (!targetDate) return null;

  if (hour === null) {
    const isToday = targetDate.getTime() === todayStart.getTime();
    if (isToday) {
      hour = baseNow.getHours() >= 18 ? 23 : 18;
      minute = baseNow.getHours() >= 18 ? 59 : 0;
    } else {
      hour = 9;
      minute = 0;
    }
  }

  const finalDate = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    hour,
    minute,
    0,
    0
  );
  if (Number.isNaN(finalDate.getTime())) return null;
  const iso = finalDate.toISOString();
  const label = formatTodoSheetDueChip(iso) || todoDateLabel(iso);
  return {
    iso,
    label,
    matchedText: [matchedDateStr, matchedTimeStr].filter(Boolean).join(" ").trim()
  };
}

function isActiveKnowledgeDoc(item) {
  return Boolean(
    item
    && item.kind === "knowledge"
    && item.data?.entityType !== "kb_group"
    && item.data?.entityType !== "kb"
    && !item.data?.trashedAt
    && item.data?.deletedAt == null
  );
}

function getLinkedKnowledgeDocsForNote(noteId) {
  if (!noteId) return [];
  const note = entries.find((item) => item.id === noteId && item.kind === "notes");
  const linkedSet = new Set(Array.isArray(note?.data?.linkedDocIds) ? note.data.linkedDocIds.filter(Boolean) : []);
  const seen = new Set();
  const docs = [];
  for (const item of entries) {
    if (!isActiveKnowledgeDoc(item)) continue;
    if (item.data?.fromNoteId === noteId || linkedSet.has(item.id)) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        docs.push(item);
      }
    }
  }
  docs.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
  return docs;
}

function getLinkedNotesForKnowledgeDoc(docId) {
  if (!docId) return [];
  const doc = entries.find((item) => item.id === docId && isActiveKnowledgeDoc(item));
  const fromNoteId = doc?.data?.fromNoteId || "";
  const seen = new Set();
  const result = [];
  for (const item of entries) {
    if (!item || item.kind !== "notes" || item.data?.trashedAt) continue;
    const explicitLinked = Array.isArray(item.data?.linkedDocIds) && item.data.linkedDocIds.includes(docId);
    if (item.id === fromNoteId || explicitLinked) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        const plain = notePlainText(item.content, item.data?.richText).replace(/\s+/g, " ").trim();
        result.push({
          id: item.id,
          preview: plain ? (plain.length > 120 ? `${plain.slice(0, 120)}…` : plain) : (item.title || "（无内容）"),
          tags: Array.isArray(item.tags) ? [...item.tags] : [],
          timeLabel: shortDate(item.createdAt || item.updatedAt),
          createdAt: item.createdAt || item.updatedAt || "",
          isOriginNote: item.id === fromNoteId
        });
      }
    }
  }
  result.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return result;
}

function noteToKnowledgeBlocks(noteId) {
  const entry = entries.find((item) => item.id === noteId && item.kind === "notes");
  if (!entry) return [];
  const plain = notePlainText(entry.content, entry.data?.richText).trim();
  if (!plain) return [];
  const isRich = Boolean(entry.data?.richText || NOTE_RICH_TAG_PATTERN.test(entry.content || ""));
  return isRich
    ? htmlToKnowledgeBlocks(noteDisplayHtml(entry))
    : plain.split(/\n+/).filter(Boolean).map((line) => ({
        id: crypto.randomUUID(),
        type: "paragraph",
        html: esc(line),
        text: line,
        indent: 0
      }));
}

function getDerivedLinksForNote(noteId) {
  if (!noteId) return { todos: [], docs: [] };
  const todos = [];
  for (const item of entries) {
    if (!item || item.data?.fromNoteId !== noteId || item.data?.trashedAt || item.data?.deletedAt != null) continue;
    if (item.kind === "todos" && item.data?.entityType === "task") {
      todos.push(item);
    }
  }
  const byNewest = (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  todos.sort(byNewest);
  const docs = getLinkedKnowledgeDocsForNote(noteId);
  return { todos, docs };
}

function getNoteSourceMeta(noteId) {
  if (!noteId) return { state: "deleted", note: null, preview: "", timeLabel: "" };
  const note = entries.find((item) => item.id === noteId && item.kind === "notes");
  if (!note) return { state: "deleted", note: null, preview: "", timeLabel: "" };
  const plain = notePlainText(note.content, note.data?.richText).replace(/\s+/g, " ").trim();
  const created = note.createdAt || note.updatedAt;
  const d = new Date(created);
  const timeLabel = !Number.isNaN(d.getTime())
    ? `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
    : "";
  return {
    state: note.data?.trashedAt ? "trashed" : "active",
    note,
    preview: plain ? (plain.length > 48 ? `${plain.slice(0, 48)}…` : plain) : (note.title || ""),
    timeLabel
  };
}

function renderNoteModalDerivedLinks(noteId) {
  const field = document.querySelector("#note-derived-links-field");
  const listEl = document.querySelector("#note-derived-links-list");
  const toTodoBtn = document.querySelector("#note-to-todo-button");
  const toKbBtn = document.querySelector("#note-to-knowledge-button");
  if (!noteId) {
    if (field) field.hidden = true;
    if (listEl) listEl.innerHTML = "";
    if (toTodoBtn) toTodoBtn.textContent = "转为待办";
    if (toKbBtn) toKbBtn.textContent = "关联知识库";
    return;
  }
  const { todos, docs } = getDerivedLinksForNote(noteId);
  if (toTodoBtn) toTodoBtn.textContent = todos.length ? `转为待办 · ${todos.length}` : "转为待办";
  if (toKbBtn) toKbBtn.textContent = "关联知识库";
  if (!field || !listEl) return;
  if (!todos.length && !docs.length) {
    field.hidden = true;
    listEl.innerHTML = "";
    return;
  }
  const pills = [
    ...todos.map((task) => {
      const done = task.data?.status === "completed";
      const label = (task.title || "无标题待办").slice(0, 26);
      return `<button type="button" class="note-derived-pill is-todo${done ? " is-done" : ""}" data-jump-derived-todo="${esc(task.id)}" title="${esc(task.title || "")}"><span class="note-derived-pill-ico" aria-hidden="true">${done ? "☑" : "☐"}</span><span class="note-derived-pill-type">待办</span><span class="note-derived-pill-name">${esc(label)}</span></button>`;
    }),
    ...docs.map((doc) => {
      const rootKbId = getKnowledgeRootId(doc.id);
      const rootKb = rootKbId ? entries.find((item) => item.id === rootKbId) : null;
      const scope = rootKb ? (rootKb.title || "知识库") : "待归档";
      const label = (doc.title || "无标题页面").slice(0, 22);
      return `<button type="button" class="note-derived-pill is-kb" data-jump-derived-doc="${esc(doc.id)}" title="${esc(doc.title || "")}（${esc(scope)}）"><span class="note-derived-pill-ico" aria-hidden="true">${esc(doc.data?.emoji || "📄")}</span><span class="note-derived-pill-type">${esc(scope)}</span><span class="note-derived-pill-name">${esc(label)}</span></button>`;
    })
  ];
  listEl.innerHTML = pills.join("");
  field.hidden = false;
}

document.querySelector("#note-derived-links-list")?.addEventListener("click", async (event) => {
  const todoBtn = event.target.closest("[data-jump-derived-todo]");
  if (todoBtn) {
    const todoId = todoBtn.dataset.jumpDerivedTodo;
    const noteId = form.elements.id.value;
    if (noteId) await flushActiveModalNoteEdits(noteId);
    activeModalNoteState = null;
    dismissEntryModal("jump");
    jumpToTodoById(todoId);
    return;
  }
  const docBtn = event.target.closest("[data-jump-derived-doc]");
  if (docBtn) {
    const docId = docBtn.dataset.jumpDerivedDoc;
    const noteId = form.elements.id.value;
    if (noteId) await flushActiveModalNoteEdits(noteId);
    activeModalNoteState = null;
    dismissEntryModal("jump");
    setView("knowledge");
    openKnowledgePage(docId);
  }
});

let noteSourcePreviewId = "";
let jumpCardHighlightTimer = null;

function openNoteSourcePreview(noteId) {
  if (!noteId) return;
  const meta = getNoteSourceMeta(noteId);
  if (meta.state === "deleted" || !meta.note) {
    showToast("原小记已删除");
    return;
  }
  const note = meta.note;
  noteSourcePreviewId = note.id;
  const metaEl = document.querySelector("#note-source-preview-meta");
  const bannerEl = document.querySelector("#note-source-preview-banner");
  const bodyEl = document.querySelector("#note-source-preview-body");
  const relatedEl = document.querySelector("#note-source-preview-related");
  const jumpBtn = document.querySelector("#note-source-preview-jump-btn");
  const tagsPart = (note.tags || []).length ? ` · ${(note.tags || []).map((t) => `#${t}`).join(" ")}` : "";
  if (metaEl) metaEl.textContent = `${formatFullDate(note.createdAt || note.updatedAt)}${tagsPart}`;
  if (bannerEl) {
    if (meta.state === "trashed") {
      bannerEl.textContent = "该小记目前在回收箱中，可点击下方按钮恢复并查看。";
      bannerEl.hidden = false;
    } else {
      bannerEl.textContent = "";
      bannerEl.hidden = true;
    }
  }
  if (bodyEl) bodyEl.innerHTML = noteDisplayHtml(note) || esc(note.title || "（无内容）");
  if (relatedEl) {
    const { todos, docs } = getDerivedLinksForNote(note.id);
    if (todos.length + docs.length > 1) {
      const parts = [];
      if (todos.length) parts.push(`${todos.length} 条待办`);
      if (docs.length) parts.push(`${docs.length} 篇知识文档`);
      relatedEl.textContent = `此小记共关联 ${parts.join(" · ")}`;
      relatedEl.hidden = false;
    } else {
      relatedEl.textContent = "";
      relatedEl.hidden = true;
    }
  }
  if (jumpBtn) {
    jumpBtn.textContent = meta.state === "trashed" ? "恢复并跳转 ↗" : "跳转到小记 ↗";
  }
  const modal = document.getElementById("note-source-preview-modal");
  if (!modal) return;
  OverlayStore.pushModal({
    id: "note-source-preview-modal",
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

function pulseElementHighlight(el) {
  if (!el) return;
  document.querySelectorAll(".is-jump-highlight").forEach((node) => node.classList.remove("is-jump-highlight"));
  void el.offsetWidth;
  el.classList.add("is-jump-highlight");
  if (jumpCardHighlightTimer) clearTimeout(jumpCardHighlightTimer);
  jumpCardHighlightTimer = setTimeout(() => {
    el.classList.remove("is-jump-highlight");
    jumpCardHighlightTimer = null;
  }, 650);
}

function jumpToNoteById(noteId) {
  if (!noteId) return;
  const note = entries.find((item) => item.id === noteId && item.kind === "notes" && !item.data?.trashedAt);
  if (!note) {
    showToast("原小记已不存在");
    return;
  }
  if (searchQuery) {
    searchQuery = "";
    const globalSearchInput = document.querySelector("#global-search");
    if (globalSearchInput) globalSearchInput.value = "";
    rearmGlobalSearchGuard();
  }
  if (activeNoteTagFilter && !(note.tags || []).includes(activeNoteTagFilter)) {
    activeNoteTagFilter = "";
  }
  setView("notes");
  requestAnimationFrame(() => {
    const cardEl = document.querySelector(`.note-card[data-note-card="${CSS.escape(noteId)}"]`);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => pulseElementHighlight(cardEl), 220);
    }
  });
}

function jumpToTodoById(todoId) {
  if (!todoId) return;
  const task = entries.find((item) => item.id === todoId && item.kind === "todos" && item.data?.entityType === "task" && !item.data?.trashedAt);
  if (!task) {
    showToast("该待办已不存在");
    return;
  }
  if (searchQuery) {
    searchQuery = "";
    const globalSearchInput = document.querySelector("#global-search");
    if (globalSearchInput) globalSearchInput.value = "";
    rearmGlobalSearchGuard();
  }
  const isCompleted = task.data?.status === "completed";
  if ((isCompleted && todoStatusFilter === "pending") || (!isCompleted && todoStatusFilter === "completed")) {
    todoStatusFilter = "all";
    persistTodoStatusFilter("all");
  }
  if (todoTagFilterId && !todoTaskTagIds(task).includes(todoTagFilterId)) {
    todoTagFilterId = "";
    pendingStoredTodoTagFilterId = "";
    persistTodoTagFilter("");
  }
  if (todoMode !== "list") {
    todoMode = "list";
    persistTodoMode("list");
  }
  setView("todos");
  requestAnimationFrame(() => {
    const taskEl = document.querySelector(`.todo-task[data-todo-task-id="${CSS.escape(todoId)}"]`);
    if (taskEl) {
      taskEl.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => pulseElementHighlight(taskEl), 220);
    }
  });
}

async function copyNoteSourceById(noteId) {
  const note = entries.find((item) => item.id === noteId && item.kind === "notes");
  if (!note) {
    showToast("原小记已不存在");
    return false;
  }
  const ok = await copyNoteFullText(note);
  showToast(ok ? "原文已复制" : "复制失败，请手动复制");
  return ok;
}

document.querySelector("#note-source-preview-copy-btn")?.addEventListener("click", async () => {
  await copyNoteSourceById(noteSourcePreviewId);
});

document.querySelector("#note-source-preview-jump-btn")?.addEventListener("click", async () => {
  const targetId = noteSourcePreviewId;
  if (!targetId) return;
  const note = entries.find((item) => item.id === targetId && item.kind === "notes");
  if (!note) {
    OverlayStore.popModal("note-source-preview-modal", "jump");
    showToast("原小记已删除");
    return;
  }
  OverlayStore.popModal("note-source-preview-modal", "jump");
  if (!document.getElementById("todo-modal")?.hidden) {
    closeModal("todo-modal");
  }
  if (note.data?.trashedAt) {
    await restoreTrashedNotes([targetId]);
  }
  jumpToNoteById(targetId);
});

function getNoteToKbTargetGroups(entry) {
  const activeBases = entries
    .filter((item) => item.kind === "knowledge" && item.data?.entityType === "kb" && !item.data?.trashedAt && item.data?.deletedAt == null)
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.data?.isPinned ?? b.data?.pinned)) - Number(Boolean(a.data?.isPinned ?? a.data?.pinned));
      if (pinDiff) return pinDiff;
      return new Date(b.data?.updatedAt || b.updatedAt || 0) - new Date(a.data?.updatedAt || a.updatedAt || 0);
    });
  const baseById = new Map(activeBases.map((kb) => [kb.id, kb]));
  const rawLastId = localStorage.getItem(NOTE_TO_KB_LAST_TARGET_KEY) || "";
  const lastTargetKb = rawLastId && baseById.has(rawLastId) ? baseById.get(rawLastId) : null;

  const customTags = (entry?.tags || []).filter((t) => t && !DEFAULT_NOTE_TAGS.includes(t));
  const customTagLowers = customTags.map((t) => t.toLowerCase());
  const plain = notePlainText(entry?.content, entry?.data?.richText).toLowerCase();

  const kbDocCount = new Map();
  const kbDocTagSet = new Map();
  const kbDocTextSample = new Map();
  const kbTagHistoryScore = new Map();

  for (const item of entries) {
    if (item.kind !== "knowledge" || item.data?.entityType === "kb" || item.data?.entityType === "kb_group") continue;
    if (item.data?.trashedAt || item.data?.deletedAt != null) continue;
    const rootId = getKnowledgeRootId(item.id);
    if (!rootId || !baseById.has(rootId)) continue;
    kbDocCount.set(rootId, (kbDocCount.get(rootId) || 0) + 1);
    if (!kbDocTagSet.has(rootId)) kbDocTagSet.set(rootId, new Set());
    const tSet = kbDocTagSet.get(rootId);
    (item.tags || []).forEach((t) => { if (t) tSet.add(String(t).toLowerCase()); });
    const titleLow = String(item.title || "").toLowerCase();
    if (titleLow) kbDocTextSample.set(rootId, `${kbDocTextSample.get(rootId) || ""} ${titleLow}`);
    if (item.data?.fromNoteId && customTagLowers.length) {
      const hasOverlapTag = (item.tags || []).some((t) => customTagLowers.includes(String(t).toLowerCase()));
      if (hasOverlapTag) kbTagHistoryScore.set(rootId, (kbTagHistoryScore.get(rootId) || 0) + 4);
    }
  }

  const latinTokens = [...new Set((plain.match(/[a-z0-9][a-z0-9_-]{1,24}/g) || []))].slice(0, 12);
  const extractCnBigrams = (str) => {
    const out = new Set();
    const stop = new Set(["的是", "一个", "可以", "没有", "这个", "那个", "我们", "你们", "他们", "自己", "因为", "所以", "如果", "但是", "还是", "或者", "已经", "今天", "明天", "昨天", "现在", "时候", "觉得", "希望", "需要", "进行", "相关", "内容", "记录", "知识"]);
    const runs = String(str || "").match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (const run of runs) {
      for (let i = 0; i < run.length - 1; i += 1) {
        const bg = run.slice(i, i + 2);
        if (!stop.has(bg)) out.add(bg);
      }
    }
    return out;
  };
  const noteCnBigrams = extractCnBigrams(plain);

  const scored = activeBases.map((kb) => {
    let score = kbTagHistoryScore.get(kb.id) || 0;
    const kbTitleLow = String(kb.title || "").trim().toLowerCase();
    const kbDescLow = String(kb.data?.description || "").trim().toLowerCase();
    const kbTags = kbDocTagSet.get(kb.id) || new Set();
    const kbTitlesJoined = kbDocTextSample.get(kb.id) || "";

    for (const tagLow of customTagLowers) {
      if (kbTitleLow.includes(tagLow) || tagLow.includes(kbTitleLow)) score += 6;
      if (kbDescLow && kbDescLow.includes(tagLow)) score += 4;
      if (kbTags.has(tagLow)) score += 5;
      if (kbTitlesJoined.includes(tagLow)) score += 2;
    }
    if (kbTitleLow.length >= 2 && plain.includes(kbTitleLow)) score += 5;
    for (const token of latinTokens) {
      if (kbTitleLow.includes(token)) score += 4;
      else if (kbDescLow.includes(token) || kbTags.has(token)) score += 2;
      else if (kbTitlesJoined.includes(token)) score += 1;
    }
    if (noteCnBigrams.size) {
      let titleHits = 0;
      for (const bg of extractCnBigrams(kbTitleLow)) {
        if (noteCnBigrams.has(bg)) titleHits += 1;
      }
      let descHits = 0;
      for (const bg of extractCnBigrams(kbDescLow)) {
        if (noteCnBigrams.has(bg)) descHits += 1;
      }
      score += Math.min(titleHits, 3) * 3 + Math.min(descHits, 3) * 2;
    }
    return { kb, score, docCount: kbDocCount.get(kb.id) || 0 };
  });

  const recommendedIds = new Set(
    scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((item) => item.kb.id)
  );

  const quickItems = [];
  const usedIds = new Set();
  if (lastTargetKb) {
    quickItems.push({
      kb: lastTargetKb,
      badge: recommendedIds.has(lastTargetKb.id) ? "上次 · 相关" : "上次选择",
      docCount: kbDocCount.get(lastTargetKb.id) || 0
    });
    usedIds.add(lastTargetKb.id);
  }
  for (const item of scored) {
    if (recommendedIds.has(item.kb.id) && !usedIds.has(item.kb.id)) {
      quickItems.push({ kb: item.kb, badge: "相关推荐", docCount: item.docCount });
      usedIds.add(item.kb.id);
    }
  }
  const otherItems = scored
    .filter((item) => !usedIds.has(item.kb.id))
    .map((item) => ({ kb: item.kb, badge: "", docCount: item.docCount }));

  return { quickItems, otherItems };
}

let pendingNoteAction = null;

function syncNoteActionDefaultButton() {
  const isDefaultOn = localStorage.getItem(NOTE_DELETE_AFTER_CONVERT_KEY) === "true";
  const btn = document.querySelector("#note-action-default-toggle");
  if (!btn) return;
  btn.textContent = isDefaultOn ? "默认：删除原小记" : "默认：保留原小记";
  btn.classList.toggle("is-on", isDefaultOn);
}

function renderNoteActionConversionUi() {
  const current = pendingNoteAction;
  const dupBanner = document.querySelector("#note-action-dup-banner");
  const optionsEl = document.querySelector("#note-action-options");
  const descEl = document.querySelector("#note-action-desc");
  if (!current || !optionsEl || !dupBanner) return;

  const entry = entries.find((item) => item.id === current.id);
  if (!entry) return;

  if (current.action === "to-todo") {
    const opts = current.options;
    const parsedTodo = parseNoteForTodo(entry, { splitPlainLines: opts.splitPlainLines });
    const subCount = parsedTodo?.subtasks?.length || 0;
    const shortTitle = parsedTodo?.title ? (parsedTodo.title.length > 26 ? `${parsedTodo.title.slice(0, 26)}…` : parsedTodo.title) : "";
    const noteLen = parsedTodo?.original?.length || 0;
    if (descEl) {
      descEl.textContent = subCount
        ? `将生成 1 条总待办及 ${subCount} 条子待办，并自动关联来源小记。`
        : "将生成 1 条待办并自动关联来源小记，原始小记可随时回看。";
    }

    const existingTodos = getDerivedLinksForNote(entry.id).todos;
    if (existingTodos.length) {
      const latest = existingTodos[0];
      const latestName = (latest.title || "待办").slice(0, 18);
      dupBanner.innerHTML = `<span>已关联 ${existingTodos.length} 条待办（最近：「${esc(latestName)}」）</span><button type="button" class="note-action-dup-link" data-na-jump-todo="${esc(latest.id)}">直接查看 ↗</button>`;
      dupBanner.hidden = false;
    } else {
      dupBanner.innerHTML = "";
      dupBanner.hidden = true;
    }

    const tagsHtml = opts.candidateTags.length
      ? `<div class="na-opt-row">
          <span class="na-opt-label">继承标签</span>
          <div class="na-opt-pills">
            ${opts.candidateTags.map((tag) => {
              const active = opts.selectedTags.includes(tag);
              return `<button type="button" class="na-pill${active ? " is-active" : ""}" data-na-toggle-tag="${esc(tag)}" aria-pressed="${active}"># ${esc(tag)}${active ? " ✓" : ""}</button>`;
            }).join("")}
          </div>
        </div>`
      : "";

    const dateHtml = opts.detectedDate
      ? `<div class="na-opt-row">
          <span class="na-opt-label">识别到时间</span>
          <div class="na-opt-pills">
            ${opts.useDetectedDate
              ? `<span class="na-pill is-active is-date"><span>📅 ${esc(opts.detectedDate.label)}</span><button type="button" class="na-pill-clear" data-na-clear-date aria-label="取消识别的时间">×</button></span>`
              : `<button type="button" class="na-pill is-muted" data-na-restore-date>已取消 · 点击恢复（${esc(opts.detectedDate.label)}）</button>`}
          </div>
        </div>`
      : "";

    const splitHtml = parsedTodo?.canSplitLines
      ? `<label class="na-opt-row is-toggle-row">
          <span class="na-opt-label">按行拆分为 ${parsedTodo.splitSubCount} 条子待办</span>
          <input type="checkbox" class="na-switch-input" data-na-split-toggle${opts.splitPlainLines ? " checked" : ""} />
          <span class="na-switch-track" aria-hidden="true"></span>
        </label>`
      : "";

    const previewNoteSummary = subCount
      ? `子待办：${subCount} 条${noteLen ? ` · 备注保留完整原文（${noteLen} 字）` : ""}`
      : (noteLen ? `备注：保留完整原文（${noteLen} 字）` : "备注：无（单行直接作标题）");

    optionsEl.innerHTML = `<div class="na-preview-box">
        <div class="na-preview-line"><strong>标题：</strong><span>${esc(shortTitle || "（空）")}</span></div>
        <div class="na-preview-sub">${esc(previewNoteSummary)}</div>
      </div>
      ${(tagsHtml || dateHtml || splitHtml) ? `<div class="na-opt-card">${tagsHtml}${dateHtml}${splitHtml}</div>` : ""}`;
    optionsEl.hidden = false;
  } else if (current.action === "to-knowledge") {
    const opts = current.options;
    if (descEl) descEl.textContent = "默认先存入知识库大厅「待归档」，也可直接选入已有知识库。";
    const existingDocs = getDerivedLinksForNote(entry.id).docs;
    if (existingDocs.length) {
      const latest = existingDocs[0];
      const latestName = (latest.title || "文档").slice(0, 18);
      dupBanner.innerHTML = `<span>已转为 ${existingDocs.length} 篇知识文档（最近：「${esc(latestName)}」）</span><button type="button" class="note-action-dup-link" data-na-jump-doc="${esc(latest.id)}">直接打开 ↗</button>`;
      dupBanner.hidden = false;
    } else {
      dupBanner.innerHTML = "";
      dupBanner.hidden = true;
    }

    const { quickItems, otherItems } = getNoteToKbTargetGroups(entry);
    const renderKbOption = (kb, badge, docCount) => {
      const selected = opts.targetKbId === kb.id;
      const emoji = kb.data?.emoji || "▤";
      return `<button type="button" class="na-kb-option${selected ? " is-selected" : ""}" data-na-kb-target="${esc(kb.id)}" aria-pressed="${selected}">
        <span class="na-kb-opt-main">
          <span class="na-kb-opt-ico" aria-hidden="true">${esc(emoji)}</span>
          <span class="na-kb-opt-name">${esc(kb.title || "未命名知识库")}</span>
          ${badge ? `<span class="na-kb-opt-badge">${esc(badge)}</span>` : ""}
        </span>
        <span class="na-kb-opt-meta">${docCount} 篇${selected ? " ✓" : ""}</span>
      </button>`;
    };
    const isUnfiledSelected = !opts.targetKbId;
    optionsEl.innerHTML = `<div class="na-kb-picker">
      <div class="na-kb-picker-title">归档位置</div>
      <div class="na-kb-list">
        <button type="button" class="na-kb-option is-unfiled${isUnfiledSelected ? " is-selected" : ""}" data-na-kb-target="" aria-pressed="${isUnfiledSelected}">
          <span class="na-kb-opt-main">
            <span class="na-kb-opt-ico" aria-hidden="true">📥</span>
            <span class="na-kb-opt-texts">
              <span class="na-kb-opt-name">待归档</span>
              <small>暂存到知识库大厅，稍后整理</small>
            </span>
          </span>
          <span class="na-kb-opt-meta">${isUnfiledSelected ? "默认 ✓" : ""}</span>
        </button>
        ${quickItems.length ? `<div class="na-kb-group-label">快捷推荐</div>${quickItems.map((item) => renderKbOption(item.kb, item.badge, item.docCount)).join("")}` : ""}
        ${otherItems.length ? `<div class="na-kb-group-label">${quickItems.length ? "全部知识库" : "已有知识库"}</div>${otherItems.map((item) => renderKbOption(item.kb, "", item.docCount)).join("")}` : ""}
      </div>
    </div>`;
    optionsEl.hidden = false;
  } else {
    dupBanner.innerHTML = "";
    dupBanner.hidden = true;
    optionsEl.innerHTML = "";
    optionsEl.hidden = true;
  }
}

document.querySelector("#note-action-dup-banner")?.addEventListener("click", (event) => {
  const todoBtn = event.target.closest("[data-na-jump-todo]");
  if (todoBtn) {
    pendingNoteAction = null;
    closeModal("note-action-modal");
    jumpToTodoById(todoBtn.dataset.naJumpTodo || "");
    return;
  }
  const docBtn = event.target.closest("[data-na-jump-doc]");
  if (docBtn) {
    pendingNoteAction = null;
    closeModal("note-action-modal");
    setView("knowledge");
    openKnowledgePage(docBtn.dataset.naJumpDoc || "");
  }
});

document.querySelector("#note-action-options")?.addEventListener("click", (event) => {
  if (!pendingNoteAction) return;
  const tagBtn = event.target.closest("[data-na-toggle-tag]");
  if (tagBtn && pendingNoteAction.action === "to-todo") {
    const tag = tagBtn.dataset.naToggleTag;
    const list = pendingNoteAction.options.selectedTags;
    const idx = list.indexOf(tag);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(tag);
    renderNoteActionConversionUi();
    return;
  }
  if (event.target.closest("[data-na-clear-date]") && pendingNoteAction.action === "to-todo") {
    pendingNoteAction.options.useDetectedDate = false;
    renderNoteActionConversionUi();
    return;
  }
  if (event.target.closest("[data-na-restore-date]") && pendingNoteAction.action === "to-todo") {
    pendingNoteAction.options.useDetectedDate = true;
    renderNoteActionConversionUi();
    return;
  }
  const kbBtn = event.target.closest("[data-na-kb-target]");
  if (kbBtn && pendingNoteAction.action === "to-knowledge") {
    pendingNoteAction.options.targetKbId = kbBtn.dataset.naKbTarget || "";
    renderNoteActionConversionUi();
  }
});

document.querySelector("#note-action-options")?.addEventListener("change", (event) => {
  if (!pendingNoteAction || pendingNoteAction.action !== "to-todo") return;
  if (event.target.matches("[data-na-split-toggle]")) {
    pendingNoteAction.options.splitPlainLines = Boolean(event.target.checked);
    renderNoteActionConversionUi();
  }
});

async function openNoteActionModal(action, id) {
  await flushActiveModalNoteEdits(id);
  const entry = entries.find((item) => item.id === id);
  if (!entry) return;
  if (!document.getElementById("entry-modal").hidden) {
    activeModalNoteState = null;
    dismissEntryModal("action");
  }
  const plainText = notePlainText(entry.content, entry.data?.richText);
  const candidateTags = (entry.tags || []).filter((tag) => tag && !DEFAULT_NOTE_TAGS.includes(tag));
  const detectedDate = action === "to-todo" ? detectNoteDateSuggestion(plainText) : null;
  pendingNoteAction = {
    action,
    id,
    options: {
      splitPlainLines: false,
      candidateTags,
      selectedTags: [...candidateTags],
      detectedDate,
      useDetectedDate: Boolean(detectedDate),
      targetKbId: ""
    }
  };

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
  actionModal?.classList.toggle("is-note-convert-modal", action === "to-todo" || action === "to-knowledge");

  if (action === "to-todo") {
    eyebrowEl.textContent = "小记转化";
    titleEl.textContent = "转为待办";
    deleteWrap.hidden = false;
    confirmBtn.textContent = "确认转为待办";
    confirmBtn.className = "button primary";
  } else if (action === "to-knowledge") {
    eyebrowEl.textContent = "小记转化";
    titleEl.textContent = "转为知识库";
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
  renderNoteActionConversionUi();
  showModal("note-action-modal");
}

document.querySelector("#note-action-default-toggle").addEventListener("click", () => {
  const nextDefault = localStorage.getItem(NOTE_DELETE_AFTER_CONVERT_KEY) !== "true";
  localStorage.setItem(NOTE_DELETE_AFTER_CONVERT_KEY, String(nextDefault));
  document.querySelector("#note-action-delete-original").checked = nextDefault;
  syncNoteActionDefaultButton();
  showToast(nextDefault ? "已设为默认删除原小记" : "已设为默认保留原小记");
});

document.querySelector("#note-action-confirm").addEventListener("click", async () => {
  const current = pendingNoteAction;
  if (!current) return;
  const deleteOriginal = Boolean(document.querySelector("#note-action-delete-original").checked);
  const opts = current.options || {};
  pendingNoteAction = null;
  closeModal("note-action-modal");
  if (current.action === "delete") {
    await deleteEntryById(current.id, { skipConfirm: true });
  } else if (current.action === "to-todo") {
    await convertNoteToTodo(current.id, {
      deleteOriginal,
      splitPlainLines: Boolean(opts.splitPlainLines),
      inheritTags: Array.isArray(opts.selectedTags) ? opts.selectedTags : [],
      dueStart: opts.useDetectedDate && opts.detectedDate?.iso ? opts.detectedDate.iso : ""
    });
  } else if (current.action === "to-knowledge") {
    await convertNoteToKnowledge(current.id, {
      deleteOriginal,
      targetKbId: opts.targetKbId || ""
    });
  }
});

/**
 * 将小记转为待办：
 * - 结构化列表 / 待办清单 → 自动拆为子待办并保留原勾选状态；
 * - 普通多行纯文本 → 默认首行作标题、完整原文写入备注（可按需勾选 splitPlainLines）；
 * - 自动继承自定义小记标签（过滤系统默认「随笔」「草稿」）并支持写入本地正则识别的日期时间。
 */
async function convertNoteToTodo(id, { deleteOriginal = false, splitPlainLines = false, inheritTags = null, dueStart = "" } = {}) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return;
  const parsedTodo = parseNoteForTodo(entry, { splitPlainLines });
  if (!parsedTodo) { showToast("小记内容为空，无法转换"); return; }
  const now = new Date().toISOString();
  const title = parsedTodo.title;
  const contentText = parsedTodo.original.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, "");
  const keepOriginal = contentText.length < parsedTodo.original.length;
  const subtasks = parsedTodo.subtasks;

  const rawTagNames = Array.isArray(inheritTags)
    ? inheritTags
    : (entry.tags || []).filter((tag) => tag && !DEFAULT_NOTE_TAGS.includes(tag));
  const resolvedTagIds = [];
  const resolvedTagNames = [];
  for (const rawName of rawTagNames) {
    const clean = String(rawName || "").trim();
    if (!clean || DEFAULT_NOTE_TAGS.includes(clean)) continue;
    const { entry: tagEntry } = findOrCreateGlobalTodoTag(clean);
    if (tagEntry && !resolvedTagIds.includes(tagEntry.id)) {
      resolvedTagIds.push(tagEntry.id);
      resolvedTagNames.push(tagEntry.title);
    }
  }

  const todoEntry = {
    id: crypto.randomUUID(),
    kind: "todos",
    title,
    content: contentText,
    tags: resolvedTagNames,
    data: {
      entityType: "task",
      status: "pending",
      priority: 0,
      inList: false,
      group: resolvedTagNames[0] || TODO_DEFAULT_GROUP,
      scheduleKind: dueStart ? "manual" : "",
      tagIds: resolvedTagIds,
      tagId: resolvedTagIds[0] || "",
      completedAt: "",
      dueStart: dueStart || "",
      dueEnd: "",
      remindAt: "",
      subtasks,
      fromNoteId: entry.id,
      listMigratedAt: now,
      scheduleModelMigratedAt: now
    },
    createdAt: now,
    updatedAt: now
  };
  recordEntryMutation(todoEntry.id);
  if (cloud && session) markPendingSync(todoEntry.id);
  entries.unshift(todoEntry);
  const stored = persistLocal();
  render();
  const uploaded = await saveRemote(todoEntry);
  if (!stored || !uploaded || keepOriginal) {
    showToast(keepOriginal ? "原文超出待办备注上限，已保留原小记" : "待办尚未完整保存，已保留原小记");
    return;
  }
  const convertedLabel = subtasks.length ? `已转为待办（含 ${subtasks.length} 条子待办）` : "已转为待办";
  if (deleteOriginal && entries.find((item) => item.id === id) === entry) {
    await deleteEntryById(entry.id, { skipConfirm: true });
  }
  showToast(convertedLabel);
}

async function convertNoteToKnowledge(id, { deleteOriginal = false, targetKbId = "", title = "", fillBody = true } = {}) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return null;
  const shouldFill = Boolean(fillBody);
  const blocks = shouldFill
    ? noteToKnowledgeBlocks(entry.id)
    : [{
        id: crypto.randomUUID(),
        type: "paragraph",
        html: "",
        text: "",
        checked: false,
        open: true,
        emoji: "💡",
        lang: "text",
        rows: [["维度", "方案 A", "方案 B"], ["要点", "", ""]],
        url: "",
        indent: 0
      }];
  if (shouldFill && !blocks.length) { showToast("小记内容为空，无法新建"); return null; }
  const now = new Date().toISOString();
  const nowMs = Date.parse(now);

  const targetKb = targetKbId
    ? entries.find((item) => item.id === targetKbId && item.kind === "knowledge" && item.data?.entityType === "kb" && !item.data?.trashedAt && item.data?.deletedAt == null)
    : null;
  const effectiveParentId = targetKb ? targetKb.id : "";
  const siblingCount = effectiveParentId
    ? entries.filter((item) => isActiveKnowledgeDoc(item) && item.data?.parentId === effectiveParentId).length
    : 0;
  const customTitle = String(title || "").trim().slice(0, 120);

  const knowledgeEntry = {
    id: crypto.randomUUID(),
    kind: "knowledge",
    title: customTitle || makeNoteTitle(entry.content, entry.createdAt || now),
    content: shouldFill ? blocksToPlainText(blocks) : "",
    tags: shouldFill ? [...(entry.tags || [])] : [],
    data: {
      entityType: "doc",
      fromNoteId: shouldFill ? entry.id : "",
      parentId: effectiveParentId,
      kbId: effectiveParentId,
      sortOrder: siblingCount,
      emoji: shouldFill ? "📝" : "📄",
      font: "sans",
      deletedAt: null,
      deleteType: null,
      blocks
    },
    createdAt: now,
    updatedAt: now
  };
  recordEntryMutation(knowledgeEntry.id);
  if (cloud && session) markPendingSync(knowledgeEntry.id);
  entries.unshift(knowledgeEntry);

  if (!deleteOriginal) {
    const prevIds = Array.isArray(entry.data?.linkedDocIds) ? entry.data.linkedDocIds.filter(Boolean) : [];
    const nextIds = prevIds.includes(knowledgeEntry.id) ? prevIds : [knowledgeEntry.id, ...prevIds];
    entry.data = { ...(entry.data || {}), linkedDocIds: nextIds };
    entry.updatedAt = now;
    recordEntryMutation(entry.id);
    if (cloud && session) markPendingSync(entry.id);
  }

  if (targetKb) {
    targetKb.updatedAt = now;
    targetKb.data = { ...(targetKb.data || {}), updatedAt: nowMs };
    recordEntryMutation(targetKb.id);
    if (cloud && session) markPendingSync(targetKb.id);
    try { localStorage.setItem(NOTE_TO_KB_LAST_TARGET_KEY, targetKb.id); } catch {}
  }

  const stored = persistLocal();
  render();
  const uploaded = await saveRemote(knowledgeEntry);
  if (!deleteOriginal) void saveRemote(entry);
  if (targetKb) void saveRemote(targetKb);
  if (!stored || !uploaded) {
    showToast("文档尚未完整保存，已保留原小记");
    return knowledgeEntry;
  }
  if (deleteOriginal && entries.find((item) => item.id === id) === entry) {
    await deleteEntryById(entry.id, { skipConfirm: true });
  }
  showToast(targetKb ? `已新建并关联至「${targetKb.title || "知识库"}」` : "已新建并关联至「待归档」");
  return knowledgeEntry;
}

async function toggleNoteKnowledgeLink(noteId, docId) {
  const note = entries.find((item) => item.id === noteId && item.kind === "notes");
  const doc = entries.find((item) => item.id === docId && isActiveKnowledgeDoc(item));
  if (!note || !doc) return false;
  const now = new Date().toISOString();
  const prevIds = Array.isArray(note.data?.linkedDocIds) ? note.data.linkedDocIds.filter(Boolean) : [];
  const isAlreadyLinked = prevIds.includes(docId) || doc.data?.fromNoteId === noteId;
  let docChanged = false;
  if (isAlreadyLinked) {
    const nextIds = prevIds.filter((id) => id !== docId);
    note.data = { ...(note.data || {}), linkedDocIds: nextIds };
    if (doc.data?.fromNoteId === noteId) {
      doc.data = { ...(doc.data || {}), fromNoteId: "" };
      doc.updatedAt = now;
      recordEntryMutation(doc.id);
      if (cloud && session) markPendingSync(doc.id);
      docChanged = true;
    }
  } else {
    note.data = { ...(note.data || {}), linkedDocIds: [docId, ...prevIds] };
  }
  note.updatedAt = now;
  recordEntryMutation(note.id);
  if (cloud && session) markPendingSync(note.id);
  persistLocal();
  syncAllNoteCardC4KbBadges();
  if (activeModalNoteState?.id === noteId) renderNoteModalDerivedLinks(noteId);
  void saveRemote(note);
  if (docChanged) void saveRemote(doc);
  showToast(isAlreadyLinked ? "已取消关联" : "已关联知识库");
  return !isAlreadyLinked;
}

const NOTE_KB_LINK_FILL_BODY_KEY = "tianzi.note-kb-link-fill-body.v1";

function readNoteKbLinkFillBodyPref() {
  try {
    return localStorage.getItem(NOTE_KB_LINK_FILL_BODY_KEY) === "1";
  } catch {
    return false;
  }
}

let noteKbLinkState = null;

function getNoteKbLinkDefaultTitle(note) {
  const plain = notePlainText(note?.content, note?.data?.richText).trim();
  const firstLine = plain.split(/\n+/).map((s) => s.trim()).find(Boolean) || "";
  return firstLine.slice(0, 28) || "未命名文档";
}

function getActiveKnowledgeDocsForLink(query = "") {
  const q = String(query || "").trim().toLowerCase();
  const kbNameMap = new Map();
  for (const item of entries) {
    if (item && item.kind === "knowledge" && item.data?.entityType === "kb" && !item.data?.trashedAt && item.data?.deletedAt == null) {
      kbNameMap.set(item.id, item.title || "未命名知识库");
    }
  }
  const docs = [];
  for (const item of entries) {
    if (!isActiveKnowledgeDoc(item)) continue;
    const rootId = getKnowledgeRootId(item.id);
    const scopeName = (rootId && kbNameMap.get(rootId)) || "待归档";
    const title = item.title || "无标题页面";
    if (q && !title.toLowerCase().includes(q) && !scopeName.toLowerCase().includes(q)) continue;
    docs.push({ doc: item, title, scopeName, emoji: item.data?.emoji || "📄" });
  }
  docs.sort((a, b) => new Date(b.doc.updatedAt || b.doc.createdAt || 0) - new Date(a.doc.updatedAt || a.doc.createdAt || 0));
  return docs;
}

function renderNoteKbLinkSheet() {
  const st = noteKbLinkState;
  const attachedEl = document.querySelector("#note-kb-link-attached");
  const createSlotEl = document.querySelector("#note-kb-link-create-slot");
  const contentEl = document.querySelector("#note-kb-link-content");
  const searchEl = document.querySelector("#note-kb-link-search");
  const clearEl = document.querySelector("#note-kb-link-search-clear");
  if (!st || !attachedEl || !contentEl) return;
  const note = entries.find((item) => item.id === st.noteId && item.kind === "notes");
  if (!note) { closeModal("note-kb-link-modal"); return; }

  const q = (st.query || "").trim();
  if (searchEl && searchEl.value !== st.query) searchEl.value = st.query;
  if (clearEl) clearEl.hidden = !q;

  const linkedDocs = getLinkedKnowledgeDocsForNote(note.id);
  const linkedIdSet = new Set(linkedDocs.map((d) => d.id));
  if (linkedDocs.length) {
    attachedEl.innerHTML = linkedDocs.map((doc) => {
      const label = (doc.title || "无标题页面").slice(0, 18);
      return `<span class="note-kb-link-chip"><button type="button" class="note-kb-link-chip-jump" data-nkl-jump="${esc(doc.id)}">${esc(doc.data?.emoji || "📄")} ${esc(label)} ↗</button><button type="button" class="note-kb-link-chip-rm" data-nkl-toggle="${esc(doc.id)}" aria-label="取消关联">×</button></span>`;
    }).join("");
    attachedEl.hidden = false;
  } else {
    attachedEl.innerHTML = "";
    attachedEl.hidden = true;
  }

  const matched = getActiveKnowledgeDocsForLink(q);
  const isMiss = Boolean(q && matched.length === 0);
  const exactExists = Boolean(q && matched.some((item) => item.title.trim().toLowerCase() === q.toLowerCase()));

  if (isMiss || st.manualCreate) {
    if (createSlotEl) {
      createSlotEl.innerHTML = "";
      createSlotEl.hidden = true;
    }
    const suggested = q || getNoteKbLinkDefaultTitle(note);
    const titleValue = st.createTitle !== null ? st.createTitle : suggested;
    const { quickItems, otherItems } = getNoteToKbTargetGroups(note);
    const allBases = [...quickItems, ...otherItems].map((item) => item.kb);
    const isUnfiled = !st.targetKbId;
    contentEl.innerHTML = `<div class="app-sheet-card note-kb-link-create-card">
      <input type="text" class="note-kb-link-create-title" id="note-kb-link-new-title" maxlength="120" value="${esc(titleValue)}" placeholder="文档标题" aria-label="新文档标题" />
      <div class="note-kb-link-kb-pills" role="radiogroup" aria-label="归档位置">
        <button type="button" class="note-kb-link-kb-pill${isUnfiled ? " is-active" : ""}" data-nkl-kb="" aria-pressed="${isUnfiled}">待归档</button>
        ${allBases.map((kb) => {
          const active = st.targetKbId === kb.id;
          return `<button type="button" class="note-kb-link-kb-pill${active ? " is-active" : ""}" data-nkl-kb="${esc(kb.id)}" aria-pressed="${active}">${esc(kb.data?.emoji || "▤")} ${esc(kb.title || "未命名")}</button>`;
        }).join("")}
      </div>
      <label class="note-kb-link-fill-toggle">
        <input type="checkbox" id="note-kb-link-fill-body"${st.fillBody ? " checked" : ""} />
        <span>同时将小记内容填入正文</span>
      </label>
      <div class="note-kb-link-create-actions">
        ${st.manualCreate && !isMiss ? `<button type="button" class="button quiet note-kb-link-back-btn" data-nkl-cancel-create>返回</button>` : ""}
        <button type="button" class="button primary note-kb-link-submit-btn" data-nkl-confirm-create>新建并关联</button>
      </div>
    </div>`;
    return;
  }

  const listHtml = matched.slice(0, 40).map((item) => {
    const linked = linkedIdSet.has(item.doc.id);
    return `<div class="note-kb-link-row${linked ? " is-linked" : ""}">
      <div class="note-kb-link-row-main">
        <span class="note-kb-link-row-ico" aria-hidden="true">${esc(item.emoji)}</span>
        <div class="note-kb-link-row-text">
          <strong class="note-kb-link-row-title">${esc(item.title)}</strong>
          <small class="note-kb-link-row-scope">${esc(item.scopeName)}</small>
        </div>
      </div>
      <button type="button" class="note-kb-link-row-btn${linked ? " is-linked" : ""}" data-nkl-toggle="${esc(item.doc.id)}" aria-pressed="${linked}">${linked ? "已关联" : "关联"}</button>
    </div>`;
  }).join("");

  const createTriggerLabel = q ? `＋ 新建「${q.slice(0, 18)}」并关联` : "＋ 新建文档并关联";
  const createTriggerHtml = !exactExists ? `<button type="button" class="note-kb-link-create-trigger" data-nkl-start-create>${esc(createTriggerLabel)}</button>` : "";
  if (createSlotEl) {
    createSlotEl.innerHTML = createTriggerHtml;
    createSlotEl.hidden = !createTriggerHtml;
  }
  contentEl.innerHTML = listHtml ? `<div class="app-sheet-card note-kb-link-list">${listHtml}</div>` : (!createSlotEl && createTriggerHtml ? createTriggerHtml : "");
}

async function openNoteKbLinkModal(noteId) {
  if (!noteId) return;
  await flushActiveModalNoteEdits(noteId);
  const entry = entries.find((item) => item.id === noteId && item.kind === "notes");
  if (!entry) return;
  if (!document.getElementById("entry-modal")?.hidden) {
    activeModalNoteState = null;
    dismissEntryModal("kb-link");
  }
  noteKbLinkState = {
    noteId: entry.id,
    query: "",
    manualCreate: false,
    createTitle: null,
    targetKbId: "",
    fillBody: readNoteKbLinkFillBodyPref()
  };
  renderNoteKbLinkSheet();
  showModal("note-kb-link-modal", { expectKeyboard: false });
}

document.querySelector("#note-kb-link-search")?.addEventListener("input", (event) => {
  if (!noteKbLinkState) return;
  noteKbLinkState.query = event.currentTarget.value || "";
  noteKbLinkState.manualCreate = false;
  noteKbLinkState.createTitle = null;
  renderNoteKbLinkSheet();
});

document.querySelector("#note-kb-link-search-clear")?.addEventListener("click", () => {
  if (!noteKbLinkState) return;
  noteKbLinkState.query = "";
  noteKbLinkState.manualCreate = false;
  noteKbLinkState.createTitle = null;
  renderNoteKbLinkSheet();
});

document.querySelector("#note-kb-link-modal")?.addEventListener("input", (event) => {
  if (!noteKbLinkState) return;
  if (event.target?.id === "note-kb-link-new-title") {
    noteKbLinkState.createTitle = event.target.value;
  }
});

document.querySelector("#note-kb-link-modal")?.addEventListener("change", (event) => {
  if (!noteKbLinkState) return;
  if (event.target?.id === "note-kb-link-fill-body") {
    const checked = Boolean(event.target.checked);
    noteKbLinkState.fillBody = checked;
    try { localStorage.setItem(NOTE_KB_LINK_FILL_BODY_KEY, checked ? "1" : "0"); } catch {}
  }
});

document.querySelector("#note-kb-link-modal")?.addEventListener("keydown", async (event) => {
  if (event.key !== "Enter" || !noteKbLinkState) return;
  if (event.target?.id === "note-kb-link-new-title") {
    event.preventDefault();
    const chosenTitle = event.target.value || noteKbLinkState.query || "";
    const targetKbId = noteKbLinkState.targetKbId || "";
    const noteId = noteKbLinkState.noteId;
    const fillBody = Boolean(noteKbLinkState.fillBody);
    closeModal("note-kb-link-modal");
    await convertNoteToKnowledge(noteId, { deleteOriginal: false, targetKbId, title: chosenTitle, fillBody });
  }
});

document.querySelector("#note-kb-link-modal")?.addEventListener("click", async (event) => {
  if (!noteKbLinkState) return;
  const toggleBtn = event.target.closest("[data-nkl-toggle]");
  if (toggleBtn) {
    event.stopPropagation();
    await toggleNoteKnowledgeLink(noteKbLinkState.noteId, toggleBtn.dataset.nklToggle || "");
    renderNoteKbLinkSheet();
    return;
  }
  const jumpBtn = event.target.closest("[data-nkl-jump]");
  if (jumpBtn) {
    event.stopPropagation();
    const docId = jumpBtn.dataset.nklJump || "";
    closeModal("note-kb-link-modal");
    setView("knowledge");
    openKnowledgePage(docId);
    return;
  }
  if (event.target.closest("[data-nkl-start-create]")) {
    event.stopPropagation();
    noteKbLinkState.manualCreate = true;
    noteKbLinkState.createTitle = null;
    renderNoteKbLinkSheet();
    return;
  }
  if (event.target.closest("[data-nkl-cancel-create]")) {
    event.stopPropagation();
    noteKbLinkState.manualCreate = false;
    noteKbLinkState.createTitle = null;
    renderNoteKbLinkSheet();
    return;
  }
  const kbPill = event.target.closest("[data-nkl-kb]");
  if (kbPill) {
    event.stopPropagation();
    noteKbLinkState.targetKbId = kbPill.dataset.nklKb || "";
    renderNoteKbLinkSheet();
    return;
  }
  if (event.target.closest("[data-nkl-confirm-create]")) {
    event.stopPropagation();
    const titleInput = document.querySelector("#note-kb-link-new-title");
    const chosenTitle = titleInput ? titleInput.value : (noteKbLinkState.query || "");
    const targetKbId = noteKbLinkState.targetKbId || "";
    const noteId = noteKbLinkState.noteId;
    const fillBody = Boolean(noteKbLinkState.fillBody);
    closeModal("note-kb-link-modal");
    await convertNoteToKnowledge(noteId, { deleteOriginal: false, targetKbId, title: chosenTitle, fillBody });
  }
});
function openNoteHistory(id) {
  const entry = entries.find((item) => item.id === id && item.kind === "notes");
  if (!entry) return;
  const history = noteHistorySnapshots(entry);
  const actionLabels = { create: "首次建立", draft: "首次草稿", edit: "修改保存", restore: "恢复版本" };
  document.querySelector("#note-history-subtitle").textContent = `· 共 ${history.length} 个版本`;
  document.querySelector("#note-history-title").textContent = "历史版本";
  const list = document.querySelector("#note-history-list");
  list.innerHTML = [...history].map((item, idx) => ({ item, idx })).reverse().map(({ item, idx }) => {
    const isLatest = idx === history.length - 1;
    const label = idx === 0 ? "首次建立" : (actionLabels[item.action] || "修改保存");
    const pillText = isLatest ? "当前版本" : `第 ${idx + 1} 版 · ${label}`;
    const bodyHtml = sanitizeNoteHtml(item.content || "") || esc(notePlainText(item.content || "", true));
    const tagsHtml = (item.tags || []).map((tag) => `<i class="tag">${esc(tag)}</i>`).join("");
    return `<article class="note-history-item"><div class="note-history-head"><span class="note-history-badge"><span class="note-history-ver-pill">${esc(pillText)}</span><small>${formatFullDate(item.savedAt)}</small></span>${isLatest ? "" : `<button type="button" class="note-history-restore" data-restore-note="${esc(entry.id)}" data-restore-index="${idx}">恢复</button>`}</div><div class="note-history-body note-card-body">${bodyHtml}</div>${tagsHtml ? `<div class="note-history-tags">${tagsHtml}</div>` : ""}</article>`;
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
document.querySelector("#delete-entry").addEventListener("click", async (event) => {
  const entryId = event.currentTarget.dataset.entryId;
  const target = entries.find((item) => item.id === entryId);
  if (target?.kind === "notes") {
    await flushActiveModalNoteEdits(entryId);
    activeModalNoteState = null;
    dismissEntryModal("delete");
    void trashNoteById(entryId);
    return;
  }
  void openNoteActionModal("delete", entryId);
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
  void openNoteKbLinkModal(event.currentTarget.dataset.entryId);
});
function getMobileQuickAddLabel() {
  if (currentView === "daily") return "再写一条日常小记";
  if (currentView === "todos") return "新建待办";
  if (currentView === "novels") return "新建作品";
  if (currentView === "knowledge") return getActiveKbId() ? "新建文档" : "新建知识库";
  if (currentView === "skills") return "新建技能点";
  if (currentView === "assets") return "新建资产记录";
  return "新建小记";
}
function triggerMobileQuickAdd() {
  if (currentView === "daily") openDailyQuickNoteSheet();
  else if (currentView === "todos") openTodoDialog("task");
  else if (currentView === "novels") void handleNovelAction("new-book");
  else if (currentView === "knowledge") { if (getActiveKbId()) void createKnowledgePage(); else openCreateKnowledgeBaseModal(); }
  else if (["skills", "assets"].includes(currentView)) openEntry(null, currentView);
  else openEntry(null, "notes");
}
function canAutoRunAiInBackground(mode, text) {
  const cfg = readAiOrganizeConfig();
  if (!cfg.voiceAutoOrganize) return false;
  if (cfg.mode === "direct") {
    const profile = getAiPresetProfile(cfg, cfg.preset);
    return Boolean(profile.apiUrl && profile.apiKey && profile.model);
  }
  if (isCloudSignedIn()) return true;
  if (mode === "todo" && cfg.localFastSimpleDate && String(text || "").trim().length <= 22) return true;
  return false;
}

async function createQuickVoiceNote(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return;
  const html = esc(trimmed).replace(/\n/g, "<br>");
  let tags = activeNoteTagFilter && noteTags.includes(activeNoteTagFilter)
    ? [activeNoteTagFilter]
    : [DEFAULT_NOTE_TAG];
  let dailySummary = "";
  if (currentView === "daily") {
    const sigs = parseNoteTextToDailySignals(trimmed, []);
    const tagMap = { weight: "体重", sleep: "睡眠", steps: "步数", water: "喝水", study: "专注", screen: "娱乐", coffee: "咖啡" };
    const inferred = [...new Set(sigs.map((s) => (s.type === "coffee" && s.drinkType === "milktea" ? "奶茶" : tagMap[s.type])).filter(Boolean))];
    if (inferred.length) {
      tags = inferred;
      ensureNoteTagsRegistered(inferred);
      dailySummary = sigs.map((s) => s.label).join(" · ");
    }
  }
  const saved = await saveNoteRecord(html, tags, "", { silent: true, immediatePersist: true });
  if (!saved) {
    openEntry(null, "notes", { initialText: trimmed });
    return;
  }
  if (currentView === "notes") {
    requestAnimationFrame(() => {
      const cardEl = document.querySelector(`.note-card[data-note-card="${CSS.escape(saved.id)}"]`);
      if (cardEl && typeof pulseElementHighlight === "function") {
        pulseElementHighlight(cardEl);
      }
    });
  }
  const willAutoAi = canAutoRunAiInBackground("note", trimmed) && trimmed.length >= 8;
  showToast(
    dailySummary
      ? `已同步至日常 · ${dailySummary}`
      : (willAutoAi ? "已存原文，AI 正在后台整理…" : "已一键发送到小记"),
    {
      actionLabel: "编辑",
      duration: 3600,
      onAction: () => {
        const latest = entries.find((item) => item.id === saved.id);
        if (latest) openEntry(latest, "notes");
      }
    }
  );
  if (willAutoAi) {
    const origHtml = html;
    const origTags = [...tags];
    const dailyProtectedTags = new Set(["体重", "睡眠", "步数", "喝水", "专注", "娱乐", "咖啡", "奶茶"]);
    const preservedDailyTags = origTags.filter((t) => dailyProtectedTags.has(t));
    void (async () => {
      try {
        const res = await organizeWithAI({
          mode: "note",
          text: trimmed,
          existingList: noteTags,
          supabaseUrl: SUPABASE_URL,
          supabaseKey: SUPABASE_PUBLISHABLE_KEY,
          getAccessToken: () => session?.access_token || "",
          refreshAccessToken: async () => {
            try {
              if (!cloud?.auth) return session?.access_token || "";
              const refreshed = await cloud.auth.refreshSession();
              if (refreshed?.data?.session?.access_token) {
                session = refreshed.data.session;
                return session.access_token;
              }
            } catch {}
            return session?.access_token || "";
          }
        });
        const current = entries.find((item) => item.id === saved.id && !item.data?.trashedAt);
        if (!current) return;
        const r = res.result || {};
        const nextHtml = r.body ? formatAiPolishedNoteHtml(r.body) : origHtml;
        let nextTags = Array.isArray(r.tags) && r.tags.length ? r.tags : origTags;
        if (preservedDailyTags.length) {
          nextTags = [...new Set([...preservedDailyTags, ...nextTags.filter((t) => !DEFAULT_NOTE_TAGS.includes(t))])];
        }
        ensureNoteTagsRegistered(nextTags);
        await saveNoteRecord(nextHtml, nextTags, saved.id, { silent: true, immediatePersist: true });
        showToast(`✦ ${res.providerLabel || "AI"} 已自动整理小记`, {
          actionLabel: "撤销",
          duration: 4200,
          onAction: () => {
            void saveNoteRecord(origHtml, origTags, saved.id, { silent: true, immediatePersist: true });
            showToast("已还原为语音原文");
          }
        });
      } catch {
        // Silent fallback: raw voice note is already safely saved
      }
    })();
  }
}
async function createQuickVoiceTodo(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return;
  const lines = trimmed.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const title = lines.length ? lines[0].slice(0, 120).replace(/[\uD800-\uDBFF]$/, "") : trimmed.slice(0, 120);
  const content = (lines.length > 1 || (lines[0] && lines[0].length > 120))
    ? trimmed.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, "")
    : "";
  const voiceDate = detectNoteDateSuggestion(trimmed);
  const inList = todoActiveTab === "list" && !voiceDate?.iso;
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    kind: "todos",
    title,
    content,
    tags: [],
    data: {
      entityType: "task",
      status: "pending",
      priority: 0,
      inList,
      group: TODO_DEFAULT_GROUP,
      scheduleKind: voiceDate?.iso ? "manual" : "",
      tagIds: [],
      tagId: "",
      completedAt: "",
      dueStart: inList ? "" : (voiceDate?.iso || ""),
      allDay: false,
      dueEnd: "",
      remindAt: "",
      subtasks: [],
      listMigratedAt: now,
      scheduleModelMigratedAt: now
    },
    createdAt: now,
    updatedAt: now
  };
  await saveTodoEntry(entry, { renderBoard: true });
  const willAutoAi = canAutoRunAiInBackground("todo", trimmed) && trimmed.length >= 4;
  const msg = willAutoAi
    ? "已存待办，AI 正在后台整理时间与子项…"
    : (voiceDate?.label ? `已加入日程（${voiceDate.label}）` : (inList ? "已一键放入清单" : "已一键加入今日日程"));
  showToast(msg, {
    actionLabel: "编辑",
    duration: 3600,
    onAction: () => openTodoDialog("task", entry.id)
  });
  if (willAutoAi) {
    const origEntry = JSON.parse(JSON.stringify(entry));
    void (async () => {
      try {
        const res = await organizeWithAI({
          mode: "todo",
          text: trimmed,
          existingList: todoAllGroupMeta().map((g) => g.key).filter(Boolean),
          supabaseUrl: SUPABASE_URL,
          supabaseKey: SUPABASE_PUBLISHABLE_KEY,
          getAccessToken: () => session?.access_token || "",
          refreshAccessToken: async () => {
            try {
              if (!cloud?.auth) return session?.access_token || "";
              const refreshed = await cloud.auth.refreshSession();
              if (refreshed?.data?.session?.access_token) {
                session = refreshed.data.session;
                return session.access_token;
              }
            } catch {}
            return session?.access_token || "";
          }
        });
        const current = entries.find((item) => item.id === entry.id && !item.data?.trashedAt);
        if (!current) return;
        const r = res.result || {};
        const cfg = readAiOrganizeConfig();
        const nextTagIds = [...(current.data?.tagIds || [])];
        let nextGroup = current.data?.group || TODO_DEFAULT_GROUP;
        if (r.groupName) {
          const gName = String(r.groupName).trim().slice(0, 40);
          if (gName) {
            nextGroup = gName;
            if (!todoPresetGroupByKey(gName)) {
              const { entry: gEntry } = findOrCreateGlobalTodoTag(gName);
              if (gEntry && !nextTagIds.includes(gEntry.id)) nextTagIds.push(gEntry.id);
            }
          }
        }
        const nextTagNames = [...new Set(nextTagIds.map((id) => todoLabelName(id)).filter(Boolean))];
        let nextInList = Boolean(current.data?.inList);
        let nextScheduleKind = current.data?.scheduleKind || "";
        let nextDueStart = current.data?.dueStart || "";
        let nextAllDay = Boolean(current.data?.allDay);
        if (r.dueDateYmd) {
          nextInList = false;
          nextAllDay = Boolean(r.allDay || !r.dueTimeHm);
          if (!nextAllDay && r.dueTimeHm) {
            nextDueStart = buildLocalIsoFromYmdHm(r.dueDateYmd, r.dueTimeHm, false);
            nextScheduleKind = "manual";
          } else {
            const d = todoParseYmd(r.dueDateYmd);
            if (r.dueDateYmd === todoTodayKey()) {
              const cur = new Date();
              d.setHours(cur.getHours(), cur.getMinutes(), 0, 0);
            } else {
              d.setHours(9, 0, 0, 0);
            }
            nextDueStart = d.toISOString();
            nextScheduleKind = "auto";
          }
        }
        const nextSubtasks = Array.isArray(r.subtasks) && r.subtasks.length
          ? r.subtasks.map((stTitle) => ({ id: crypto.randomUUID(), title: stTitle, completed: false }))
          : (current.data?.subtasks || []);
        const nextTitle = (r.title || current.title).slice(0, 120);
        const nextContent = (cfg.keepRawInTodoNote && trimmed !== nextTitle && !current.content)
          ? trimmed.slice(0, 4000)
          : current.content;
        const updated = {
          ...current,
          title: nextTitle,
          content: nextContent,
          tags: nextTagNames,
          data: {
            ...(current.data || {}),
            priority: Number(r.priority) >= 2 ? 3 : (current.data?.priority || 0),
            inList: nextInList,
            group: nextGroup,
            scheduleKind: nextScheduleKind,
            tagIds: nextTagIds,
            tagId: nextTagIds[0] || "",
            dueStart: nextDueStart,
            allDay: nextAllDay,
            subtasks: nextSubtasks
          },
          updatedAt: new Date().toISOString()
        };
        await saveTodoEntry(updated, { renderBoard: true });
        showToast(res.localFast ? "✦ 本机已识别待办时间（0 费用）" : `✦ ${res.providerLabel || "AI"} 已自动整理待办`, {
          actionLabel: "撤销",
          duration: 4200,
          onAction: () => {
            void saveTodoEntry({ ...origEntry, updatedAt: new Date().toISOString() }, { renderBoard: true });
            showToast("已还原为语音原文");
          }
        });
      } catch {
        // Silent fallback: raw voice todo is already safely saved
      }
    })();
  }
}
function initVoiceCapture() {
  if (voiceCapture) return voiceCapture;
  voiceCapture = createVoiceCaptureController({
    getView: () => currentView,
    getSupabaseUrl: () => SUPABASE_URL,
    getSupabaseKey: () => SUPABASE_PUBLISHABLE_KEY,
    getAccessToken: () => session?.access_token || "",
    getVoiceEntitlement: () => getVoiceEntitlementState(),
    refreshAccessToken: async () => {
      try {
        if (!cloud?.auth) return session?.access_token || "";
        const { data } = await cloud.auth.getSession();
        if (data?.session?.access_token) {
          session = data.session;
          return data.session.access_token;
        }
        const refreshed = await cloud.auth.refreshSession();
        if (refreshed?.data?.session?.access_token) {
          session = refreshed.data.session;
          return refreshed.data.session.access_token;
        }
      } catch { /* ignore */ }
      return session?.access_token || "";
    },
    onTranscript: (targetView, text, { mode = "send" } = {}) => {
      if (mode === "edit") {
        if (targetView === "todos") {
          openTodoDialog("task", "", { initialVoiceText: text });
        } else {
          openEntry(null, "notes", { initialText: text });
        }
        return;
      }
      if (targetView === "todos") {
        void createQuickVoiceTodo(text);
      } else {
        void createQuickVoiceNote(text);
      }
    },
    onOpenSettings: () => openSettingsModal(),
    showToast
  });
  return voiceCapture;
}
initVoiceCapture();

const mobileNoteAddBtn = document.querySelector("#mobile-note-add");
if (mobileNoteAddBtn) {
  voiceCapture.attachLongPress(mobileNoteAddBtn);
  mobileNoteAddBtn.addEventListener("click", (event) => {
    if (voiceCapture.shouldSuppressClick()) { event.preventDefault(); event.stopPropagation(); return; }
    triggerMobileQuickAdd();
  });
}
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
let activeCustomSlotIndex = 2;

function getCustomBindableViews() {
  return [...MOBILE_BOTTOM_NAV_ALL_VIEWS];
}

function normalizeMobileNavConfig(raw) {
  const showCenterPlus = true;
  const hand = raw?.hand === "left" ? "left" : "right";
  const collapsed = Boolean(raw?.collapsed);
  const rawSlots = Array.isArray(raw?.slots) ? raw.slots : null;
  if (!rawSlots) {
    return { slots: [...MOBILE_BOTTOM_NAV_DEFAULT_SLOTS], showCenterPlus, hand, collapsed };
  }
  const slots = [];
  const usedViews = new Set();
  for (let i = 0; i < 5; i++) {
    const candidate = String(rawSlots[i] || "");
    if (showCenterPlus && i === 2) {
      slots.push(MOBILE_BOTTOM_NAV_ALL_VIEWS.includes(candidate) ? candidate : "");
      continue;
    }
    if (MOBILE_BOTTOM_NAV_ALL_VIEWS.includes(candidate) && !usedViews.has(candidate)) {
      usedViews.add(candidate);
      slots.push(candidate);
    } else {
      slots.push("");
    }
  }
  if (showCenterPlus && slots[2] && usedViews.has(slots[2])) {
    slots[2] = "";
  }
  const hasVisibleView = (showCenterPlus ? [0, 1, 3, 4] : [0, 1, 2, 3, 4]).some((i) => Boolean(slots[i]));
  if (!hasVisibleView) {
    return { slots: [...MOBILE_BOTTOM_NAV_DEFAULT_SLOTS], showCenterPlus, hand, collapsed };
  }
  return { slots, showCenterPlus, hand, collapsed };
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
const MOBILE_NAV_PLUS_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M12 5.2v13.6M5.2 12h13.6"/></svg>`;
const MOBILE_NAV_COLLAPSE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
const MOBILE_NAV_ORB_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="1.75" fill="currentColor"/><circle cx="16" cy="8" r="1.75" fill="currentColor"/><circle cx="8" cy="16" r="1.75" fill="currentColor"/><circle cx="16" cy="16" r="1.75" fill="currentColor"/></svg>`;

const MOBILE_NAV_CENTER_ADD_ICONS = {
  notes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7V12"/><path d="M18.4 3.6a1.9 1.9 0 0 1 2.7 2.7l-8.1 8.1-3.4.7.7-3.4Z"/></svg>`,
  todos: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-5"/><path d="m8.6 12.8 2.3 2.3 4.3-4.6"/><path d="M18 3.2v5M15.5 5.7h5"/></svg>`,
  daily: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 19.8 6.2 12.7 9.8 10.9 13.1 14.2 11.3 17.8Z"/><path d="M9.5 10.6 11.3 8.8 15.2 12.7 13.4 14.5Z"/><path d="M4.5 19.5 8.3 15.7"/><circle cx="8.9" cy="15.1" r="1" fill="currentColor" stroke="none"/><path d="M17.6 2.8Q18.1 5.7 21 6.2 18.1 6.7 17.6 9.6 17.1 6.7 14.2 6.2 17.1 5.7 17.6 2.8Z" fill="currentColor" stroke="none"/></svg>`,
  knowledge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-5"/><path d="M8.5 11.4h5.6M8.5 15h3.8"/><path d="M18 3.2v5M15.5 5.7h5"/></svg>`,
  novels: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-5"/><path d="M8.8 9.2v6.6M8.8 12.2l4.5-2.6"/><path d="M18 3.2v5M15.5 5.7h5"/></svg>`,
  skills: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-5"/><path d="M11.6 10 14.3 12.7 11.6 15.4 8.9 12.7Z"/><path d="M18 3.2v5M15.5 5.7h5"/></svg>`,
  assets: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-5"/><circle cx="11.6" cy="12.7" r="2.8"/><path d="M18 3.2v5M15.5 5.7h5"/></svg>`,
  default: MOBILE_NAV_PLUS_SVG
};

function getMobileQuickAddIcon(view = currentView) {
  return MOBILE_NAV_CENTER_ADD_ICONS[view] || MOBILE_NAV_CENTER_ADD_ICONS.default;
}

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

const MOBILE_NAV_ACTIVE_SVG_ICONS = {
  daily: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.9" fill="currentColor" stroke="none"/><path d="M12 2.4v2.3M12 19.3v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.4 12h2.3M19.3 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>`,
  todos: `<svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="3.5" width="17" height="17" rx="4.6" fill="currentColor"/><path d="m8.2 12.2 2.6 2.6 5-5.3" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  notes: `<svg viewBox="0 0 24 24" fill="none"><path d="M11.6 20.1h8.9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7.7 18.3l-4.2 1.2 1.2-4.2Z" fill="currentColor"/><path d="m14.2 5.8 4 4" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  knowledge: `<svg viewBox="0 0 24 24" fill="none"><path d="M2 5.5A2 2 0 0 1 4 3.5h5.2A2.5 2.5 0 0 1 11.4 6v14a2.2 2.2 0 0 0-2.1-1.6H4a2 2 0 0 1-2-2Z" fill="currentColor"/><path d="M22 5.5A2 2 0 0 0 20 3.5h-5.2A2.5 2.5 0 0 0 12.6 6v14a2.2 2.2 0 0 1 2.1-1.6H20a2 2 0 0 0 2-2Z" fill="currentColor"/></svg>`,
  novels: `<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor"/><path d="M4 10 10 4M4 15.5 15.5 4M8.5 20 20 8.5M14 20l6-6" stroke="#fff" stroke-width="1.55" stroke-linecap="round"/></svg>`,
  home: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3.2 3.2 10.4a.8.8 0 0 0 .5 1.4H5v7.4A1.8 1.8 0 0 0 6.8 21h10.4a1.8 1.8 0 0 0 1.8-1.8v-7.4h1.3a.8.8 0 0 0 .5-1.4Z" fill="currentColor"/><rect x="9.6" y="13.8" width="4.8" height="7.2" rx="1" fill="#fff"/></svg>`,
  skills: `<svg viewBox="0 0 24 24" fill="none"><rect x="5" y="5" width="14" height="14" rx="2.1" transform="rotate(45 12 12)" fill="currentColor"/><rect x="9.1" y="9.1" width="5.8" height="5.8" rx="1" transform="rotate(45 12 12)" fill="#fff"/></svg>`,
  assets: `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.6" fill="currentColor"/><circle cx="12" cy="12" r="4.5" stroke="#fff" stroke-width="1.85"/></svg>`,
  custom: `<svg viewBox="0 0 24 24" fill="none"><rect x="3.8" y="3.8" width="6.9" height="6.9" rx="1.6" fill="currentColor"/><rect x="13.3" y="3.8" width="6.9" height="6.9" rx="1.6" fill="currentColor"/><rect x="3.8" y="13.3" width="6.9" height="6.9" rx="1.6" fill="currentColor"/><path d="M16.75 13.75v6M13.75 16.75h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
};

function getMobileNavSlotMeta(viewId, { forSettingsRow = false } = {}) {
  if (viewId && MOBILE_BOTTOM_NAV_ALL_VIEWS.includes(viewId)) {
    const label = names[viewId] || viewId;
    return {
      id: viewId,
      label,
      fullLabel: label,
      icon: MOBILE_NAV_SVG_ICONS[viewId] || MOBILE_NAV_SVG_ICONS.custom,
      activeIcon: MOBILE_NAV_ACTIVE_SVG_ICONS[viewId] || MOBILE_NAV_ACTIVE_SVG_ICONS.custom,
      view: viewId,
      isUnbound: false
    };
  }
  if (forSettingsRow) {
    return {
      id: "",
      label: "自定义",
      fullLabel: "自定义组件（未绑定）",
      icon: MOBILE_NAV_SVG_ICONS.custom,
      activeIcon: MOBILE_NAV_ACTIVE_SVG_ICONS.custom,
      view: "",
      isUnbound: true
    };
  }
  return {
    id: "",
    label: "自定义",
    fullLabel: "自定义组件（未绑定）",
    icon: MOBILE_NAV_SVG_ICONS.custom,
    activeIcon: MOBILE_NAV_ACTIVE_SVG_ICONS.custom,
    view: "",
    isUnbound: true
  };
}

function setMobileCustomTarget(targetView, { silent = false, slotIndex = -1 } = {}) {
  const bindableViews = getCustomBindableViews();
  const next = bindableViews.includes(targetView) ? targetView : "";
  const targetIdx = slotIndex >= 0 && slotIndex < 5
    ? slotIndex
    : (!mobileNavConfig.showCenterPlus && !mobileNavConfig.slots[2]
      ? 2
      : Math.max(0, mobileNavConfig.slots.findIndex((v, idx) => !v && !(mobileNavConfig.showCenterPlus && idx === 2))));
  const resolvedIdx = targetIdx >= 0 ? targetIdx : 4;
  const previous = mobileNavConfig.slots[resolvedIdx] || "";
  if (next) {
    const dupIdx = mobileNavConfig.slots.findIndex((v, idx) => idx !== resolvedIdx && v === next && !(mobileNavConfig.showCenterPlus && idx === 2));
    if (dupIdx >= 0) {
      mobileNavConfig.slots[dupIdx] = previous;
    } else if (mobileNavConfig.showCenterPlus && mobileNavConfig.slots[2] === next) {
      mobileNavConfig.slots[2] = "";
    }
  }
  mobileNavConfig.slots[resolvedIdx] = next;
  persistMobileNavConfig();
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
  if (!silent) {
    showToast(next ? `已绑定「${names[next]}」到底部栏` : "已取消该位置绑定");
  }
}

function openMobileBottomNavSettingsPanel(slotIndex = 2) {
  const sidebar = document.querySelector("#sidebar");
  if (sidebar && !OverlayStore.hasModal("mobile-sidebar")) {
    openMobileSidebar();
  }
  window.setTimeout(() => {
    openCustomSlotSheet(slotIndex);
  }, 160);
}

let mobileNavFanOpen = false;
let mobileNavScrollTucked = false;
let mobileNavScrollIdleTimer = 0;
let mobileNavScrollListenerBound = false;
let mobileNavBarClickGuardUntil = 0;
const mobileNavLastScrollTopMap = new WeakMap();

function armMobileNavClickGuard(ms = 450) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  mobileNavBarClickGuardUntil = Math.max(mobileNavBarClickGuardUntil, now + ms);
}
function isMobileNavClickGuarded() {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return now < mobileNavBarClickGuardUntil;
}

function getMobileBottomNavVisibleSlotEntries() {
  const indices = mobileNavConfig.showCenterPlus ? [0, 1, 3, 4] : [0, 1, 2, 3, 4];
  return indices.map((slotIndex) => {
    const viewId = mobileNavConfig.slots[slotIndex] || "";
    return {
      slotIndex,
      viewId,
      meta: getMobileNavSlotMeta(viewId)
    };
  });
}

function syncMobileBottomNavStateClasses() {
  const nav = document.querySelector("#mobile-bottom-nav");
  const isLeft = mobileNavConfig.hand === "left";
  const isCollapsed = Boolean(mobileNavConfig.collapsed);
  const hasFab = Boolean(mobileNavConfig.showCenterPlus);
  document.body.classList.toggle("mobile-center-plus-on", hasFab);
  document.body.classList.toggle("mobile-bnav-left-hand", isLeft);
  document.body.classList.toggle("mobile-bnav-collapsed", isCollapsed);
  if (!nav) return;
  nav.classList.toggle("has-fab", hasFab);
  nav.classList.toggle("is-left-hand", isLeft);
  nav.classList.toggle("is-collapsed", isCollapsed);
  nav.classList.toggle("is-fan-open", Boolean(mobileNavFanOpen));
  nav.classList.toggle("is-scroll-tucked", Boolean(isCollapsed && mobileNavScrollTucked && !mobileNavFanOpen));
}

function clearMobileBottomNavTether() {
  const svg = document.querySelector("#mobile-bnav-tether-svg");
  if (svg) svg.innerHTML = "";
}

function drawMobileBottomNavTether(fromX, fromY, toX, toY) {
  const svg = document.querySelector("#mobile-bnav-tether-svg");
  if (!svg) return;
  svg.innerHTML = `<line x1="${fromX.toFixed(1)}" y1="${fromY.toFixed(1)}" x2="${toX.toFixed(1)}" y2="${toY.toFixed(1)}" stroke="#3d5a4b" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round" opacity="0.42"/><circle cx="${toX.toFixed(1)}" cy="${toY.toFixed(1)}" r="6.5" fill="#3d5a4b" opacity="0.22"/>`;
}

function setMobileBottomNavScrollTucked(tucked) {
  const next = Boolean(tucked && mobileNavConfig.collapsed && !mobileNavFanOpen);
  if (mobileNavScrollTucked === next) return;
  mobileNavScrollTucked = next;
  syncMobileBottomNavStateClasses();
}

function setMobileBottomNavCollapsed(nextCollapsed, { persist = true } = {}) {
  armMobileNavClickGuard(450);
  mobileNavConfig.collapsed = Boolean(nextCollapsed);
  mobileNavFanOpen = false;
  mobileNavScrollTucked = false;
  window.clearTimeout(mobileNavScrollIdleTimer);
  clearMobileBottomNavTether();
  document.querySelectorAll("#mobile-bottom-nav .mobile-bnav-fan-item.is-hovered").forEach((el) => {
    el.classList.remove("is-hovered");
  });
  if (persist) persistMobileNavConfig();
  syncMobileBottomNavStateClasses();
}

function ensureMobileBottomNavScrollBound() {
  if (mobileNavScrollListenerBound) return;
  mobileNavScrollListenerBound = true;

  const handleScrollEvent = (event) => {
    if (window.innerWidth > 700) return;
    if (!mobileNavConfig.collapsed || mobileNavFanOpen) return;
    if (document.body.classList.contains("mobile-sheet-open")) return;
    if (typeof OverlayStore !== "undefined" && OverlayStore.hasModal?.()) return;

    const target = event.target;
    let scrollTop = 0;
    let keyObj = window;

    if (target === document || target === window || target === document.documentElement || target === document.body) {
      scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      keyObj = window;
    } else if (target instanceof Element) {
      if (target.closest("#overlay-portal, .sidebar, #mobile-bottom-nav")) return;
      if (target.scrollHeight <= target.clientHeight + 10) return;
      scrollTop = target.scrollTop;
      keyObj = target;
    } else {
      return;
    }

    const prevTop = mobileNavLastScrollTopMap.has(keyObj) ? mobileNavLastScrollTopMap.get(keyObj) : scrollTop;
    mobileNavLastScrollTopMap.set(keyObj, scrollTop);
    const deltaY = scrollTop - prevTop;

    if (deltaY > 10 && scrollTop > 24) {
      setMobileBottomNavScrollTucked(true);
    } else if (deltaY < -8 || scrollTop <= 14) {
      setMobileBottomNavScrollTucked(false);
    }

    window.clearTimeout(mobileNavScrollIdleTimer);
    mobileNavScrollIdleTimer = window.setTimeout(() => {
      if (mobileNavScrollTucked && !mobileNavFanOpen) {
        setMobileBottomNavScrollTucked(false);
      }
    }, 1600);
  };

  document.addEventListener("scroll", handleScrollEvent, { capture: true, passive: true });
  window.addEventListener("scroll", handleScrollEvent, { passive: true });
}

function updateMobileBottomNavActive() {
  const nav = document.querySelector("#mobile-bottom-nav");
  if (!nav) return;
  nav.querySelectorAll(".mobile-bottom-nav-item").forEach((btn) => {
    const isMatch = Boolean(btn.dataset.bnavView && btn.dataset.bnavView === currentView);
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-current", isMatch ? "page" : "false");
  });
  nav.querySelectorAll(".mobile-bnav-fan-item").forEach((btn) => {
    const isMatch = Boolean(btn.dataset.bnavView && btn.dataset.bnavView === currentView);
    btn.classList.toggle("is-current", isMatch);
    btn.setAttribute("aria-current", isMatch ? "page" : "false");
  });
  const plusBtn = nav.querySelector("[data-bnav-center-add]");
  if (plusBtn) {
    const label = getMobileQuickAddLabel();
    plusBtn.setAttribute("aria-label", label);
    plusBtn.setAttribute("title", label);
    if (plusBtn.dataset.bnavAddIconView !== currentView) {
      plusBtn.dataset.bnavAddIconView = currentView;
      plusBtn.innerHTML = getMobileQuickAddIcon(currentView);
      plusBtn.classList.remove("is-icon-swap");
      void plusBtn.offsetWidth;
      plusBtn.classList.add("is-icon-swap");
    }
  }
}

function renderMobileBottomNav() {
  const nav = document.querySelector("#mobile-bottom-nav");
  if (!nav) return;
  mobileNavFanOpen = false;
  const entries = getMobileBottomNavVisibleSlotEntries();
  const isLeft = mobileNavConfig.hand === "left";
  const hasFab = Boolean(mobileNavConfig.showCenterPlus);
  const addLabel = getMobileQuickAddLabel();

  const tabsHtml = entries.map(({ slotIndex, meta }) => `
    <div class="mobile-bottom-nav-slot" data-bnav-slot-wrap="${slotIndex}">
      <button type="button" class="mobile-bottom-nav-item${meta.isUnbound ? " is-unbound" : ""}" data-bnav-slot-index="${slotIndex}" data-bnav-slot="${meta.isUnbound ? "custom" : esc(meta.id)}" data-bnav-view="${esc(meta.view)}" aria-label="${esc(meta.fullLabel)}">
        <span class="mobile-bottom-nav-icon" aria-hidden="true"><span class="bnav-ico-outline">${meta.icon}</span><span class="bnav-ico-active">${meta.activeIcon}</span></span>
        <span class="mobile-bottom-nav-label">${esc(meta.label)}</span>
      </button>
    </div>
  `).join("");

  const fanAngles = entries.length === 5
    ? [182, 203.5, 225, 246.5, 268]
    : [186, 212, 238, 264];
  const fanRadius = entries.length === 5 ? 134 : 120;
  const flipX = isLeft ? -1 : 1;

  const fanItemsHtml = entries.map(({ slotIndex, meta }, idx) => {
    const rad = (fanAngles[idx] * Math.PI) / 180;
    const tx = Math.round(Math.cos(rad) * fanRadius) * flipX;
    const ty = Math.round(Math.sin(rad) * fanRadius);
    const delayMs = idx * 22;
    return `<button type="button" class="mobile-bnav-fan-item${meta.isUnbound ? " is-unbound" : ""}" data-bnav-fan-item="1" data-bnav-slot-index="${slotIndex}" data-bnav-view="${esc(meta.view)}" style="--fan-tx:${tx}px;--fan-ty:${ty}px;transition-delay:${delayMs}ms" aria-label="${esc(meta.fullLabel)}" tabindex="-1">
      <span class="bnav-ico-outline" aria-hidden="true">${meta.icon}</span><span class="bnav-ico-active" aria-hidden="true">${meta.activeIcon}</span>
    </button>`;
  }).join("");

  const plusHtml = hasFab
    ? `<button type="button" class="mobile-bottom-nav-plus" data-bnav-center-add="1" data-bnav-add-icon-view="${esc(currentView)}" aria-label="${esc(addLabel)}" title="${esc(addLabel)}">${getMobileQuickAddIcon(currentView)}</button>`
    : "";

  nav.innerHTML = `
    <div class="mobile-bnav-fan-scrim" aria-hidden="true"></div>
    <svg class="mobile-bnav-tether-svg" id="mobile-bnav-tether-svg" aria-hidden="true"></svg>
    <div class="mobile-bnav-bar-shell" id="mobile-bnav-bar-shell">
      <div class="mobile-bnav-row-inner">
        <div class="mobile-bnav-tabs-grid" style="--bnav-cols:${entries.length}">${tabsHtml}</div>
        <span class="mobile-bnav-divider" aria-hidden="true"></span>
        <button type="button" class="mobile-bnav-collapse-btn" id="mobile-bnav-collapse-btn" aria-label="收起底部栏" title="收起底部栏">${MOBILE_NAV_COLLAPSE_SVG}</button>
      </div>
      <button type="button" class="mobile-bnav-orb-face" id="mobile-bnav-orb-face" aria-label="轻点恢复底部栏，按住往外拖动快速切换页面" title="轻点恢复 · 拖动切页">${MOBILE_NAV_ORB_SVG}</button>
    </div>
    <div class="mobile-bnav-fab-wrap">
      ${fanItemsHtml}
      ${plusHtml}
    </div>
  `;

  nav.querySelectorAll("[data-bnav-center-add]").forEach((btn) => {
    voiceCapture?.attachLongPress(btn);
    btn.addEventListener("pointerdown", () => {
      if (mobileNavScrollTucked) setMobileBottomNavScrollTucked(false);
    });
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (voiceCapture?.shouldSuppressClick()) { event.preventDefault(); return; }
      triggerMobileQuickAdd();
    });
  });

  nav.querySelectorAll(".mobile-bottom-nav-item").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      if (isMobileNavClickGuarded() || mobileNavConfig.collapsed) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const slotIndex = Number(btn.dataset.bnavSlotIndex);
      const view = btn.dataset.bnavView;
      if (!view) {
        showToast("请选择要绑定到此位置的组件");
        openMobileBottomNavSettingsPanel(Number.isFinite(slotIndex) ? slotIndex : 4);
        return;
      }
      setView(view);
    });
  });

  const collapseBtn = nav.querySelector("#mobile-bnav-collapse-btn");
  collapseBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (isMobileNavClickGuarded()) {
      event.preventDefault();
      return;
    }
    setMobileBottomNavCollapsed(true);
  });

  // Outward horizontal swipe on expanded capsule collapses smoothly
  const barShell = nav.querySelector("#mobile-bnav-bar-shell");
  if (barShell) {
    // Capture-phase ghost-click guard: prevents synthetic click after orb tap / swipe from hitting newly revealed tabs (e.g. 知识库)
    barShell.addEventListener("click", (event) => {
      if (isMobileNavClickGuarded()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    let swipeStart = null;
    barShell.addEventListener("pointerdown", (event) => {
      if (mobileNavConfig.collapsed || event.target?.closest?.("#mobile-bnav-collapse-btn")) return;
      if (event.button !== undefined && event.button !== 0) return;
      swipeStart = { x: event.clientX, y: event.clientY };
    });
    barShell.addEventListener("pointermove", (event) => {
      if (!swipeStart || mobileNavConfig.collapsed) return;
      const dx = event.clientX - swipeStart.x;
      const dy = Math.abs(event.clientY - swipeStart.y);
      const outward = mobileNavConfig.hand === "left" ? -dx : dx;
      if (outward > 34 && dy < 26) {
        swipeStart = null;
        setMobileBottomNavCollapsed(true);
      }
    });
    const clearSwipe = () => { swipeStart = null; };
    barShell.addEventListener("pointerup", clearSwipe);
    barShell.addEventListener("pointercancel", clearSwipe);
  }

  // Collapsed mini orb: tap to expand horizontal bar; press & drag out to arc-switch (pure icons, no labels)
  const orbBtn = nav.querySelector("#mobile-bnav-orb-face");
  if (orbBtn) {
    let dragState = null;

    const hitTestFan = (clientX, clientY) => {
      const items = [...nav.querySelectorAll(".mobile-bnav-fan-item")];
      let bestEl = null;
      let bestDist = 56;
      items.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const d = Math.hypot(clientX - (rect.left + rect.width / 2), clientY - (rect.top + rect.height / 2));
        if (d < bestDist) {
          bestDist = d;
          bestEl = el;
        }
      });
      items.forEach((el) => el.classList.toggle("is-hovered", el === bestEl));
      return bestEl;
    };

    orbBtn.addEventListener("pointerdown", (event) => {
      if (!mobileNavConfig.collapsed) return;
      if (event.button !== undefined && event.button !== 0) return;
      event.stopPropagation();
      if (mobileNavScrollTucked) setMobileBottomNavScrollTucked(false);
      try { orbBtn.setPointerCapture(event.pointerId); } catch {}
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        dragged: false,
        hoveredEl: null
      };
    });

    orbBtn.addEventListener("pointermove", (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const dist = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
      if (!dragState.dragged && dist >= 13) {
        dragState.dragged = true;
        mobileNavFanOpen = true;
        syncMobileBottomNavStateClasses();
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try { navigator.vibrate(8); } catch {}
        }
      }
      if (dragState.dragged) {
        const orbRect = orbBtn.getBoundingClientRect();
        drawMobileBottomNavTether(
          orbRect.left + orbRect.width / 2,
          orbRect.top + orbRect.height / 2,
          event.clientX,
          event.clientY
        );
        const hitEl = hitTestFan(event.clientX, event.clientY);
        if (hitEl !== dragState.hoveredEl) {
          dragState.hoveredEl = hitEl;
          if (hitEl && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            try { navigator.vibrate(8); } catch {}
          }
        }
      }
    });

    const finishOrbDrag = (committed) => {
      if (!dragState) return;
      const finished = dragState;
      dragState = null;
      clearMobileBottomNavTether();
      nav.querySelectorAll(".mobile-bnav-fan-item.is-hovered").forEach((el) => el.classList.remove("is-hovered"));

      if (finished.dragged) {
        armMobileNavClickGuard(450);
        mobileNavFanOpen = false;
        syncMobileBottomNavStateClasses();
        if (committed && finished.hoveredEl) {
          const targetView = finished.hoveredEl.dataset.bnavView || "";
          const targetSlotIdx = Number(finished.hoveredEl.dataset.bnavSlotIndex);
          if (!targetView) {
            showToast("请选择要绑定到此位置的组件");
            openMobileBottomNavSettingsPanel(Number.isFinite(targetSlotIdx) ? targetSlotIdx : 4);
          } else if (targetView !== currentView) {
            setView(targetView);
          }
        }
      } else if (committed) {
        armMobileNavClickGuard(450);
        setMobileBottomNavCollapsed(false);
      }
    };

    orbBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    orbBtn.addEventListener("pointerup", (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      finishOrbDrag(true);
    });
    orbBtn.addEventListener("pointercancel", (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      finishOrbDrag(false);
    });
  }

  syncMobileBottomNavStateClasses();
  updateMobileBottomNavActive();
  ensureMobileBottomNavScrollBound();
}

let customSlotSheetEventsBound = false;
let customSlotSelectTimer = 0;
let suppressCustomRowClick = false;
let customSlotSheetMode = "slot";

function getActiveBottomNavViews() {
  if (!mobileNavConfig || !Array.isArray(mobileNavConfig.slots)) return [];
  return mobileNavConfig.slots.filter((viewId, idx) => {
    if (mobileNavConfig.showCenterPlus && idx === 2) return false;
    return Boolean(viewId && MOBILE_BOTTOM_NAV_ALL_VIEWS.includes(viewId));
  });
}

function ensureDefaultViewInBottomNav({ notify = false } = {}) {
  const activeViews = getActiveBottomNavViews();
  if (!activeViews.length) return;
  const stored = localStorage.getItem(DEFAULT_VIEW_KEY);
  const effective = stored && names[stored] ? stored : getDefaultInitialView();
  if (!activeViews.includes(effective)) {
    const fallback = activeViews.includes("notes") ? "notes" : activeViews[0];
    localStorage.setItem(DEFAULT_VIEW_KEY, fallback);
    if (notify) {
      showToast(`原默认界面已移出底栏，已切换为「${names[fallback]}」`);
    }
  }
}

function syncDefaultViewUI() {
  const activeViews = getActiveBottomNavViews();
  const rawDefault = getDefaultInitialView();
  const value = activeViews.length && !activeViews.includes(rawDefault)
    ? (activeViews.includes("notes") ? "notes" : activeViews[0])
    : rawDefault;
  const labelEl = document.querySelector("#mobile-bnav-default-view-text");
  if (labelEl) labelEl.textContent = names[value] || value;
  const settingsDefaultLabelEl = document.querySelector("#settings-default-view-label");
  if (settingsDefaultLabelEl) settingsDefaultLabelEl.textContent = names[value] || value;
  const selectEl = document.querySelector("#settings-default-view");
  if (selectEl) {
    [...selectEl.options].forEach((opt) => {
      if (!opt.dataset.baseLabel) opt.dataset.baseLabel = opt.textContent;
      const available = !activeViews.length || activeViews.includes(opt.value);
      opt.disabled = !available;
      opt.textContent = available ? opt.dataset.baseLabel : `${opt.dataset.baseLabel}（未在底栏）`;
    });
    if (selectEl.value !== value) selectEl.value = value;
  }
}

function setDefaultInitialView(view) {
  const activeViews = getActiveBottomNavViews();
  if (activeViews.length && !activeViews.includes(view)) {
    showToast("只能将当前底部栏中的板块设为启动默认界面");
    return false;
  }
  const next = names[view] ? view : (activeViews[0] || "home");
  localStorage.setItem(DEFAULT_VIEW_KEY, next);
  syncDefaultViewUI();
  showToast(`已设「${names[next]}」为默认启动页面`);
  return true;
}

function pulseCustomSlotPill(slotIndex = activeCustomSlotIndex) {
  const pill = document.querySelector(`[data-bnav-slot-pill="${slotIndex}"]`);
  if (!pill) return;
  pill.classList.remove("is-updated");
  void pill.offsetWidth;
  pill.classList.add("is-updated");
  window.setTimeout(() => {
    pill.classList.remove("is-updated");
  }, 650);
}

function pulseDefaultViewValue() {
  const pill = document.querySelector("#mobile-bnav-default-view-value");
  if (!pill) return;
  pill.classList.remove("is-updated");
  void pill.offsetWidth;
  pill.classList.add("is-updated");
  window.setTimeout(() => {
    pill.classList.remove("is-updated");
  }, 650);
}

function renderCustomSlotSheet() {
  const titleEl = document.getElementById("custom-slot-sheet-title");
  const subtitleEl = document.getElementById("custom-slot-sheet-subtitle");
  const optionsEl = document.getElementById("custom-slot-sheet-options");
  const unbindEl = document.getElementById("custom-slot-sheet-unbind");
  const bindableViews = getCustomBindableViews();

  if (customSlotSheetMode === "default-view") {
    const activeViews = getActiveBottomNavViews();
    const inactiveViews = bindableViews.filter((view) => !activeViews.includes(view));
    const currentRaw = getDefaultInitialView();
    const currentDefault = activeViews.includes(currentRaw)
      ? currentRaw
      : (activeViews.includes("notes") ? "notes" : activeViews[0]);
    if (titleEl) titleEl.textContent = "启动默认界面";
    if (subtitleEl) subtitleEl.textContent = "仅可选择当前底部栏中已有的板块";
    if (optionsEl) {
      optionsEl.innerHTML = activeViews.map((view) => {
        const selected = currentDefault === view;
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
      if (inactiveViews.length) {
        unbindEl.hidden = false;
        unbindEl.innerHTML = inactiveViews.map((view) => `<button type="button" class="custom-slot-option is-disabled" disabled aria-disabled="true" tabindex="-1">
          <span class="custom-slot-option-left">
            <span class="custom-slot-option-icon" aria-hidden="true">${MOBILE_NAV_SVG_ICONS[view] || MOBILE_NAV_SVG_ICONS.custom}</span>
            <span class="custom-slot-option-label">${esc(names[view] || view)}</span>
          </span>
          <span class="custom-slot-option-hint" aria-hidden="true"><span>未在底栏</span>${MOBILE_NAV_BAN_SVG}</span>
        </button>`).join("");
      } else {
        unbindEl.hidden = true;
        unbindEl.innerHTML = "";
      }
    }
    return;
  }

  const slotIndex = Math.max(0, Math.min(4, Number(activeCustomSlotIndex) || 0));
  const currentTarget = mobileNavConfig.slots[slotIndex] || "";

  if (titleEl) {
    const visibleSlots = getMobileBottomNavVisibleSlotEntries();
    const visualIndex = visibleSlots.findIndex((item) => item.slotIndex === slotIndex);
    const displayNum = visualIndex >= 0 ? visualIndex + 1 : slotIndex + 1;
    titleEl.textContent = `位置 ${displayNum} · 选择组件`;
  }
  if (subtitleEl) {
    subtitleEl.textContent = currentTarget
      ? `当前显示「${names[currentTarget] || currentTarget}」，选择其他组件可替换或互换位置`
      : "绑定后将显示在底部导航栏该位置";
  }

  if (optionsEl) {
    optionsEl.innerHTML = bindableViews.map((view) => {
      const selected = currentTarget === view;
      const otherIdx = mobileNavConfig.slots.findIndex((v, idx) => idx !== slotIndex && v === view && !(mobileNavConfig.showCenterPlus && idx === 2));
      const isActiveElsewhere = !selected && otherIdx >= 0;
      return `<button type="button" class="custom-slot-option${selected ? " is-selected" : ""}" role="radio" aria-checked="${selected ? "true" : "false"}" data-custom-sheet-value="${esc(view)}">
        <span class="custom-slot-option-left">
          <span class="custom-slot-option-icon" aria-hidden="true">${MOBILE_NAV_SVG_ICONS[view] || MOBILE_NAV_SVG_ICONS.custom}</span>
          <span class="custom-slot-option-label">${esc(names[view] || view)}</span>
        </span>
        ${selected
          ? `<span class="custom-slot-option-check" aria-hidden="true">${MOBILE_NAV_CHECK_SVG}</span>`
          : (isActiveElsewhere ? `<span class="custom-slot-option-hint">互换</span>` : `<span class="custom-slot-option-check" aria-hidden="true"></span>`)}
      </button>`;
    }).join("");
  }

  if (unbindEl) {
    unbindEl.hidden = false;
    const isUnbound = !currentTarget;
    unbindEl.innerHTML = `<button type="button" class="custom-slot-option is-unbind${isUnbound ? " is-selected" : ""}" role="radio" aria-checked="${isUnbound ? "true" : "false"}" data-custom-sheet-value="">
      <span class="custom-slot-option-left">
        <span class="custom-slot-option-icon" aria-hidden="true">${MOBILE_NAV_BAN_SVG}</span>
        <span class="custom-slot-option-label">暂不绑定</span>
      </span>
      <span class="custom-slot-option-hint">${isUnbound ? MOBILE_NAV_CHECK_SVG : "保留为自定义空位"}</span>
    </button>`;
  }
}

function applyCustomSlotSelection(nextValue) {
  window.clearTimeout(customSlotSelectTimer);
  if (customSlotSheetMode === "default-view") {
    const activeViews = getActiveBottomNavViews();
    if (!activeViews.includes(nextValue)) return;
    const previous = getDefaultInitialView();
    setDefaultInitialView(nextValue);
    renderCustomSlotSheet();
    customSlotSelectTimer = window.setTimeout(() => {
      OverlayStore.popModal("custom-slot-sheet-modal", "select");
      if (previous !== nextValue) {
        window.setTimeout(pulseDefaultViewValue, 180);
      }
    }, 120);
    return;
  }
  const slotIndex = Math.max(0, Math.min(4, Number(activeCustomSlotIndex) || 0));
  const previous = mobileNavConfig.slots[slotIndex] || "";
  const bindableViews = getCustomBindableViews();
  const resolved = bindableViews.includes(nextValue) ? nextValue : "";
  if (resolved && resolved !== previous) {
    const otherIdx = mobileNavConfig.slots.findIndex((v, idx) => idx !== slotIndex && v === resolved && !(mobileNavConfig.showCenterPlus && idx === 2));
    if (otherIdx >= 0) {
      mobileNavConfig.slots[otherIdx] = previous;
    } else if (mobileNavConfig.showCenterPlus && mobileNavConfig.slots[2] === resolved) {
      mobileNavConfig.slots[2] = "";
    }
  }
  mobileNavConfig.slots[slotIndex] = resolved;
  persistMobileNavConfig();
  ensureDefaultViewInBottomNav();
  renderMobileBottomNav();
  renderMobileBottomNavSettings();
  renderCustomSlotSheet();

  customSlotSelectTimer = window.setTimeout(() => {
    OverlayStore.popModal("custom-slot-sheet-modal", "select");
    if (previous !== resolved) {
      window.setTimeout(() => pulseCustomSlotPill(slotIndex), 180);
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

function openCustomSlotSheet(slotIndex = 2, mode = "slot") {
  const modal = document.getElementById("custom-slot-sheet-modal");
  if (!modal) return;
  customSlotSheetMode = mode === "default-view" ? "default-view" : "slot";
  activeCustomSlotIndex = Math.max(0, Math.min(4, Number.isFinite(Number(slotIndex)) ? Number(slotIndex) : 2));
  if (customSlotSheetMode === "slot" && mobileNavConfig.showCenterPlus && activeCustomSlotIndex === 2) {
    activeCustomSlotIndex = 4;
  }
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
      customSlotSheetMode = "slot";
      if (sheet) {
        sheet.classList.remove("is-dragging");
        sheet.style.transform = "";
      }
    }
  });
}

function pulseHandModeValue() {
  const pill = document.querySelector("#mobile-bnav-hand-value");
  if (!pill) return;
  pill.classList.remove("is-updated");
  void pill.offsetWidth;
  pill.classList.add("is-updated");
  window.setTimeout(() => {
    pill.classList.remove("is-updated");
  }, 650);
}

function renderMobileBottomNavSettings() {
  const listEl = document.querySelector("#mobile-bnav-order-list");
  const handTextEl = document.querySelector("#mobile-bnav-hand-text");
  if (handTextEl) handTextEl.textContent = mobileNavConfig.hand === "left" ? "左手（左下）" : "右手（右下）";
  syncDefaultViewUI();
  if (listEl) {
    const entries = getMobileBottomNavVisibleSlotEntries();
    listEl.innerHTML = entries.map(({ slotIndex, viewId }) => {
      const meta = getMobileNavSlotMeta(viewId, { forSettingsRow: true });
      const pillText = meta.isUnbound ? "未绑定" : "替换";
      return `<li class="mobile-bnav-order-item is-custom-row" data-bnav-order-index="${slotIndex}" data-bnav-pinned="0">
        <button type="button" class="mobile-bnav-drag-handle" data-bnav-drag-handle="${slotIndex}" aria-label="按住拖拽调整${esc(meta.label)}顺序">${MOBILE_NAV_GRIP_SVG}</button>
        <span class="mobile-bnav-order-icon" aria-hidden="true">${meta.icon}</span>
        <span class="mobile-bnav-order-name">${esc(meta.label)}</span>
        <button type="button" class="mobile-bnav-custom-pill${meta.isUnbound ? "" : " is-bound"}" data-bnav-slot-pill="${slotIndex}" aria-label="选择该位置组件，当前${esc(meta.label)}"><span>${esc(pillText)}</span><svg class="mobile-bnav-pill-caret" viewBox="0 0 12 12" width="9" height="9" fill="currentColor" aria-hidden="true"><path d="M2.6 4.2 6 7.9l3.4-3.7Z"/></svg></button>
      </li>`;
    }).join("");

    listEl.querySelectorAll(".mobile-bnav-order-item.is-custom-row").forEach((row) => {
      row.addEventListener("click", (event) => {
        if (suppressCustomRowClick) return;
        if (event.target?.closest?.("[data-bnav-drag-handle]")) return;
        const slotIndex = Number(row.dataset.bnavOrderIndex);
        openCustomSlotSheet(Number.isFinite(slotIndex) ? slotIndex : 0);
      });
    });
    bindMobileBottomNavOrderDrag(listEl);
  }
}

function bindMobileBottomNavOrderDrag(listEl) {
  const movablePositions = mobileNavConfig.showCenterPlus ? [0, 1, 3, 4] : [0, 1, 2, 3, 4];
  let draggingRow = null;
  let allRows = [];
  let movableRows = [];
  let rowHeight = 0;
  let startVisualIndex = -1;
  let startMovableIndex = -1;
  let currentMovableIndex = -1;
  let startY = 0;

  const updateTransforms = (dragDy) => {
    movableRows.forEach((row, mIdx) => {
      if (mIdx === startMovableIndex) {
        row.style.transform = `translate3d(0, ${dragDy}px, 0) scale(1.02)`;
        return;
      }
      let targetMIdx = mIdx;
      if (startMovableIndex < currentMovableIndex && mIdx > startMovableIndex && mIdx <= currentMovableIndex) {
        targetMIdx = mIdx - 1;
      } else if (startMovableIndex > currentMovableIndex && mIdx >= currentMovableIndex && mIdx < startMovableIndex) {
        targetMIdx = mIdx + 1;
      }
      const shift = (targetMIdx - mIdx) * rowHeight;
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
      const movableValues = movablePositions.map((pos) => mobileNavConfig.slots[pos] || "");
      const [movedVal] = movableValues.splice(initialMIdx, 1);
      movableValues.splice(finalMIdx, 0, movedVal);
      const nextSlots = [...mobileNavConfig.slots];
      movablePositions.forEach((pos, i) => {
        nextSlots[pos] = movableValues[i];
      });
      mobileNavConfig = normalizeMobileNavConfig({ ...mobileNavConfig, slots: nextSlots });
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
      const row = handle.closest("[data-bnav-order-index]");
      if (!row || row.dataset.bnavPinned === "1") return;
      event.preventDefault();
      event.stopPropagation();

      allRows = [...listEl.querySelectorAll("[data-bnav-order-index]")];
      movableRows = allRows.filter((el) => el.dataset.bnavPinned !== "1");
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
        const nearestMIdx = Math.max(0, Math.min(movableRows.length - 1, Math.round(targetCenterY / rowHeight)));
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
  const handBtn = document.querySelector("#mobile-bnav-hand-btn");
  const defaultViewBtn = document.querySelector("#mobile-bnav-default-view-btn");
  const resetBtn = document.querySelector("#mobile-bnav-reset-btn");
  handBtn?.addEventListener("click", () => {
    const nextHand = mobileNavConfig.hand === "left" ? "right" : "left";
    mobileNavConfig = normalizeMobileNavConfig({ ...mobileNavConfig, hand: nextHand });
    persistMobileNavConfig();
    renderMobileBottomNav();
    renderMobileBottomNavSettings();
    pulseHandModeValue();
    showToast(nextHand === "left" ? "已切换为左手模式（左下）" : "已切换为右手模式（右下）");
  });
  defaultViewBtn?.addEventListener("click", () => {
    openCustomSlotSheet(0, "default-view");
  });
  resetBtn?.addEventListener("click", () => {
    mobileNavConfig = normalizeMobileNavConfig({});
    persistMobileNavConfig();
    ensureDefaultViewInBottomNav();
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
const globalSearchForm = document.querySelector("#global-search-form");
const globalSearchEl = document.querySelector("#global-search");
let globalSearchUserInteracted = false;
function unlockGlobalSearch({ focus = false } = {}) {
  if (!globalSearchEl) return;
  globalSearchUserInteracted = true;
  if (globalSearchEl.readOnly) globalSearchEl.readOnly = false;
  if (focus) globalSearchEl.focus();
}
function rearmGlobalSearchGuard() {
  if (!globalSearchEl) return;
  if (document.activeElement === globalSearchEl) return;
  if (globalSearchEl.value || searchQuery) return;
  globalSearchUserInteracted = false;
  globalSearchEl.readOnly = true;
}
if (globalSearchEl) {
  const scrubSilentAutofill = () => {
    if (globalSearchUserInteracted || document.activeElement === globalSearchEl) return;
    if (!globalSearchEl.readOnly) globalSearchEl.readOnly = true;
    if (globalSearchEl.value) {
      globalSearchEl.value = "";
      if (searchQuery) {
        searchQuery = "";
        render();
      }
    }
  };
  globalSearchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
  });
  const handleSearchPress = () => { unlockGlobalSearch(); };
  globalSearchForm?.addEventListener("pointerdown", handleSearchPress);
  globalSearchForm?.addEventListener("mousedown", handleSearchPress);
  globalSearchForm?.addEventListener("touchstart", handleSearchPress, { passive: true });
  globalSearchForm?.addEventListener("click", (event) => {
    if (event.target !== globalSearchEl) unlockGlobalSearch({ focus: true });
  });
  globalSearchEl.addEventListener("pointerdown", handleSearchPress);
  globalSearchEl.addEventListener("mousedown", handleSearchPress);
  globalSearchEl.addEventListener("touchstart", handleSearchPress, { passive: true });
  globalSearchEl.addEventListener("focus", handleSearchPress);
  globalSearchEl.addEventListener("blur", () => {
    if (!globalSearchEl.value) {
      globalSearchUserInteracted = false;
      globalSearchEl.readOnly = true;
    }
  });
  globalSearchEl.addEventListener("keydown", (event) => {
    unlockGlobalSearch();
    if (event.key === "Escape") {
      event.target.value = "";
      searchQuery = "";
      render();
    }
  });
  globalSearchEl.addEventListener("input", (event) => {
    if (!globalSearchUserInteracted && document.activeElement !== globalSearchEl) {
      globalSearchEl.value = "";
      globalSearchEl.readOnly = true;
      if (searchQuery) {
        searchQuery = "";
        render();
      }
      return;
    }
    searchQuery = event.target.value.trim();
    render();
  });
  globalSearchEl.addEventListener("animationstart", (event) => {
    if (event.animationName !== "tz-autofill-detect") return;
    if (!globalSearchUserInteracted && document.activeElement !== globalSearchEl) {
      globalSearchEl.value = "";
      globalSearchEl.readOnly = true;
      if (searchQuery) {
        searchQuery = "";
        render();
      }
    }
  });
  scrubSilentAutofill();
  window.setTimeout(scrubSilentAutofill, 120);
  window.setTimeout(scrubSilentAutofill, 600);
  window.setTimeout(scrubSilentAutofill, 1500);
  window.setTimeout(scrubSilentAutofill, 3500);
  window.addEventListener("pageshow", scrubSilentAutofill);
}
content?.addEventListener("click", (event) => {
  const clearBtn = event.target?.closest?.("[data-clear-search]");
  if (!clearBtn) return;
  event.preventDefault();
  searchQuery = "";
  if (globalSearchEl) globalSearchEl.value = "";
  rearmGlobalSearchGuard();
  render();
});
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
  if (currentView === "daily") {
    const dailyMenu = getDailyTopbarMenuState();
    const orderSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/><path d="m17 15 2 2 2-2"/></svg>`;
    const phoneSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M10.5 17.5h3"/></svg>`;
    const scaleSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M8.5 12h7"/></svg>`;
    const plusSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
    menu.classList.add("is-todo-menu");
    menu.innerHTML = `<button type="button" class="todo-topbar-menu-item" data-daily-top-action="order"><span class="todo-topbar-menu-icon">${orderSvg}</span><span>模块展示顺序</span></button>
      <button type="button" class="todo-topbar-menu-item" data-daily-top-action="android"><span class="todo-topbar-menu-icon">${phoneSvg}</span><span>安卓应用使用时间</span></button>
      <button type="button" class="todo-topbar-menu-item" data-daily-top-action="unit"><span class="todo-topbar-menu-icon">${scaleSvg}</span><span>体重单位：${dailyMenu.weightUnit === "jin" ? "斤" : "千克 (kg)"}</span></button>
      <button type="button" class="todo-topbar-menu-item" data-daily-top-action="write"><span class="todo-topbar-menu-icon">${plusSvg}</span><span>再写一条小记</span></button>
      <div class="todo-topbar-menu-divider" role="separator"></div>
      <div class="todo-topbar-menu-section-label">展示偏好</div>
      <label class="todo-topbar-menu-switch-row" for="daily-kpi-diff-toggle"><span>顶部四格昨日对比</span><input type="checkbox" class="todo-menu-switch-input" id="daily-kpi-diff-toggle"${dailyMenu.kpiDiff ? " checked" : ""} /><span class="todo-menu-switch-track" aria-hidden="true"><span class="todo-menu-switch-thumb"></span></span></label>`;
    menu.querySelectorAll("[data-daily-top-action]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        closeMobileTopbarMenu();
        const act = btn.dataset.dailyTopAction;
        if (act === "order") openDailyOrderSheet();
        else if (act === "android") openDailyAndroidUsageSheet();
        else if (act === "unit") toggleDailyWeightUnit();
        else if (act === "write") openDailyQuickNoteSheet();
      });
    });
    menu.querySelectorAll(".todo-topbar-menu-switch-row").forEach((row) => {
      row.addEventListener("click", (event) => event.stopPropagation());
    });
    menu.querySelector("#daily-kpi-diff-toggle")?.addEventListener("change", (event) => {
      toggleDailyKpiDiff(Boolean(event.currentTarget.checked));
    });
    return;
  }
  if (currentView === "todos") {
    const trashCount = trashedTodos().length;
    menu.classList.add("is-todo-menu");
    menu.innerHTML = `<button type="button" class="todo-topbar-menu-item" data-todo-top-action="tags"><span class="todo-topbar-menu-icon">${TODO_SEG_LIST_SVG}</span><span>分组管理</span></button>
      <button type="button" class="todo-topbar-menu-item" data-todo-top-action="multi"><span class="todo-topbar-menu-icon">${TODO_MULTI_ICON_SVG}</span><span>多选整理</span></button>
      <button type="button" class="todo-topbar-menu-item" data-todo-top-action="trash"><span class="todo-topbar-menu-icon">${TODO_TRASH_ICON_SVG}</span><span>回收箱</span>${trashCount ? `<span class="todo-topbar-menu-badge">${trashCount}</span>` : ""}</button>`;
    menu.querySelectorAll("[data-todo-top-action]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        closeMobileTopbarMenu();
        const act = btn.dataset.todoTopAction;
        if (act === "tags") openTodoTagManager();
        else if (act === "multi") setTodoMultiSelect(!todoMultiSelect);
        else if (act === "trash") openTodoTrashModal();
      });
    });
    return;
  }
  if (currentView === "notes") {
    const tagCount = noteTags.length;
    const trashCount = trashedNotes().length;
    menu.classList.add("is-todo-menu");
    menu.innerHTML = `<button type="button" class="todo-topbar-menu-item" data-note-top-action="tags"><span class="todo-topbar-menu-icon">${TODO_TAG_ICON_SVG}</span><span>标签</span>${tagCount ? `<span class="todo-topbar-menu-badge">${tagCount}</span>` : ""}</button>
      <button type="button" class="todo-topbar-menu-item" data-note-top-action="trash"><span class="todo-topbar-menu-icon">${TODO_TRASH_ICON_SVG}</span><span>回收箱</span>${trashCount ? `<span class="todo-topbar-menu-badge">${trashCount}</span>` : ""}</button>
      <div class="todo-topbar-menu-divider" role="separator"></div>
      <div class="todo-topbar-menu-section-label">视图精简</div>
      <label class="todo-topbar-menu-switch-row" for="note-hide-tagbar-toggle"><span>隐藏标签栏</span><input type="checkbox" class="todo-menu-switch-input" id="note-hide-tagbar-toggle"${noteHideTagBar ? " checked" : ""} /><span class="todo-menu-switch-track" aria-hidden="true"><span class="todo-menu-switch-thumb"></span></span></label>
      <label class="todo-topbar-menu-switch-row" for="note-hide-time-toggle"><span>隐藏时间标记</span><input type="checkbox" class="todo-menu-switch-input" id="note-hide-time-toggle"${noteHideTime ? " checked" : ""} /><span class="todo-menu-switch-track" aria-hidden="true"><span class="todo-menu-switch-thumb"></span></span></label>`;
    menu.querySelectorAll("[data-note-top-action]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        closeMobileTopbarMenu();
        const act = btn.dataset.noteTopAction;
        if (act === "tags") openTagManager();
        else if (act === "trash") openNoteTrashModal();
      });
    });
    menu.querySelectorAll(".todo-topbar-menu-switch-row").forEach((row) => {
      row.addEventListener("click", (event) => event.stopPropagation());
    });
    menu.querySelector("#note-hide-tagbar-toggle")?.addEventListener("change", (event) => {
      setNoteHideTagBar(Boolean(event.currentTarget.checked));
    });
    menu.querySelector("#note-hide-time-toggle")?.addEventListener("change", (event) => {
      setNoteHideTime(Boolean(event.currentTarget.checked));
    });
    return;
  }
  if (currentView === "knowledge" && !getActiveKbId()) {
    const kbMenu = getKnowledgeHomeMenuState();
    const kbPlusSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
    const kbGroupSvg = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M12 11v5M9.5 13.5h5"/></svg>`;
    menu.classList.add("is-todo-menu");
    menu.innerHTML = `<button type="button" class="todo-topbar-menu-item" data-kb-top-action="new-kb"><span class="todo-topbar-menu-icon">${kbPlusSvg}</span><span>新建知识库</span></button>
      <button type="button" class="todo-topbar-menu-item" data-kb-top-action="new-group"><span class="todo-topbar-menu-icon">${kbGroupSvg}</span><span>新建分组</span></button>
      <button type="button" class="todo-topbar-menu-item" data-kb-top-action="trash"><span class="todo-topbar-menu-icon">${TODO_TRASH_ICON_SVG}</span><span>回收箱</span>${kbMenu.trashCount ? `<span class="todo-topbar-menu-badge">${kbMenu.trashCount}</span>` : ""}</button>
      <div class="todo-topbar-menu-divider" role="separator"></div>
      <div class="todo-topbar-menu-section-label">展示方式</div>
      <div class="todo-topbar-menu-seg" role="group" aria-label="知识库展示方式">
        <button type="button" class="${kbMenu.viewMode === "list" ? "active" : ""}" data-kb-top-view="list">列表</button>
        <button type="button" class="${kbMenu.viewMode === "grid" ? "active" : ""}" data-kb-top-view="grid">卡片</button>
      </div>
      <div class="todo-topbar-menu-section-label">排序方式</div>
      <div class="todo-topbar-menu-seg" role="group" aria-label="知识库排序方式">
        <button type="button" class="${kbMenu.sortMode === "updated" ? "active" : ""}" data-kb-top-sort="updated">更新时间</button>
        <button type="button" class="${kbMenu.sortMode === "name" ? "active" : ""}" data-kb-top-sort="name">名称</button>
        <button type="button" class="${kbMenu.sortMode === "custom" ? "active" : ""}" data-kb-top-sort="custom">自定义</button>
      </div>`;
    menu.querySelectorAll("[data-kb-top-action]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        closeMobileTopbarMenu();
        const act = btn.dataset.kbTopAction;
        if (act === "new-kb") openCreateKnowledgeBaseModal();
        else if (act === "new-group") startCreateKnowledgeGroup();
        else if (act === "trash") openKnowledgeTrash();
      });
    });
    menu.querySelectorAll("[data-kb-top-view]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        setKnowledgeMobileViewMode(btn.dataset.kbTopView);
        closeMobileTopbarMenu();
      });
    });
    menu.querySelectorAll("[data-kb-top-sort]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        setKnowledgeSortMode(btn.dataset.kbTopSort);
        closeMobileTopbarMenu();
      });
    });
    return;
  }
  menu.classList.remove("is-todo-menu");
  let items = [];
  if (currentView === "novels") {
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
  if (opening) unlockGlobalSearch({ focus: true });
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
    else unlockGlobalSearch({ focus: true });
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
let lastNoteLayoutResizeWidth = window.innerWidth;
window.addEventListener("resize", () => {
  const nextWidth = window.innerWidth;
  if (nextWidth === lastNoteLayoutResizeWidth) return;
  lastNoteLayoutResizeWidth = nextWidth;
  const entryModal = document.querySelector("#entry-modal");
  document.querySelectorAll(".note-tag-add-input").forEach((inp) => syncNoteTagComboboxWidth(inp));
  if (entryModal && !entryModal.hidden && entryModal.classList.contains("note-sheet-mode")) {
    OverlayStore.repositionActivePopover();
    refreshMobileSheetImeMetrics("entry-modal");
  }
  if (currentView !== "notes" || noteCollapseResizeRaf) return;
  noteCollapseResizeRaf = requestAnimationFrame(() => {
    noteCollapseResizeRaf = 0;
    updateNoteCardsCollapseBatch(document.querySelectorAll("[data-note-card]"));
  });
}, { passive: true });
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
async function prepareExport() {
  flushScheduledPersist();
  flushKnowledgeSaves();
  if (!session && localStorage.getItem(MODE_KEY) !== "cloud") return "local";
  if (session && !storageFailures.size && await syncCloudEntries({ silent: true, includeTags: true })) {
    return "synced-view";
  }
  return "cache";
}

async function exportBackupFile({ kb, getPages } = {}) {
  const owner = session?.user?.id;
  const scope = await prepareExport();
  if (session?.user?.id !== owner) return;
  const exportedAt = new Date().toISOString();
  const records = kb ? getPages() : entries;
  const cards = backupPasswordCards(records);
  const option = cards.size ? { label: `本次包含账号卡密码与 2FA 密钥（${cards.size} 张卡，明文）`, checked: false } : null;
  const cacheOnly = scope === "cache";
  if (cacheOnly || option) {
    const ok = await showConfirmDialog({
      title: cacheOnly ? "无法核实完整备份" : kb ? "导出此知识库" : "导出 JSON 备份",
      desc: [
        cacheOnly && "仅导出本机现有记录，可能缺少其他设备的内容。",
        option && "默认不含密码与 2FA 密钥。勾选后，拿到文件的人可直接读取密码与 2FA 密钥，请妥善保管。",
        option && !kb && "回收站和登录前快照中的账号卡密码与 2FA 密钥仍会排除。"
      ].filter(Boolean).join(""),
      confirmText: cacheOnly ? "仅导出本机缓存" : "导出备份",
      option
    });
    if (!ok || session?.user?.id !== owner) return;
  }
  const includePasswords = option?.checked === true;
  const backup = kb
    ? { exportedAt, kbId: kb.id, title: kb.title, scope, pages: records }
    : { exportedAt, scope, entries: records, noteTags, preCloudEntries: JSON.parse(localStorage.getItem(PRE_CLOUD_KEY) || "[]") };
  // 用实际卡片对象限定范围，回收站与登录前快照中的密码与 2FA 密钥仍会被过滤。
  const json = JSON.stringify(backup, function (key, value) {
    if (key === "passwordBox") return undefined;
    if (includePasswords && (key === "password" || key === "totpSecret") && cards.has(this)) return value;
    return omitPasswords(key, value);
  }, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const name = kb
    ? `${(kb.title || "knowledge-base").replace(/[\\/:*?"<>|]/g, "_")}-backup`
    : `shipage-${cacheOnly ? "cache" : "backup"}-${exportedAt.slice(0, 10)}`;
  link.download = `${name}${includePasswords ? "-含明文密码" : ""}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(`已导出${cacheOnly ? "本机缓存" : kb ? "知识库备份" : "备份"}，${includePasswords ? "含明文密码，请妥善保管" : "不含账号卡密码"}`);
}
document.querySelector("#export-button").addEventListener("click", exportBackupFile);

const AUTH_DEVICE_ICONS = {
  desktop: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20h7M12 16.5V20"/></svg>`,
  android_app: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18h3"/><circle cx="12" cy="8.5" r="1.4" fill="currentColor" stroke="none"/></svg>`,
  mobile_web: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18h3"/></svg>`,
  tablet: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="3" width="15" height="18" rx="2.2"/><path d="M11 18h2"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  power: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>`,
  chevRight: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`,
  shieldCheck: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>`
};

function getCurrentDeviceIdIfAny() {
  try {
    const id = String(localStorage.getItem(DEVICE_ID_KEY) || "").trim();
    return id.length >= 8 && id.length <= 80 ? id : "";
  } catch { return ""; }
}
function getOrCreateCurrentDeviceId() {
  const existing = getCurrentDeviceIdIfAny();
  if (existing) return existing;
  const created = (typeof crypto?.randomUUID === "function")
    ? crypto.randomUUID()
    : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  try { localStorage.setItem(DEVICE_ID_KEY, created); } catch {}
  return created;
}
function readLocalDeviceCustomName() {
  try { return String(localStorage.getItem(DEVICE_LOCAL_NAME_KEY) || "").trim().slice(0, 40); }
  catch { return ""; }
}
function writeLocalDeviceCustomName(name) {
  const clean = String(name || "").trim().slice(0, 40);
  try {
    if (clean) localStorage.setItem(DEVICE_LOCAL_NAME_KEY, clean);
    else localStorage.removeItem(DEVICE_LOCAL_NAME_KEY);
  } catch {}
}
function extractJwtSessionId(activeSession) {
  const token = activeSession?.access_token;
  if (!token || typeof token !== "string") return "";
  try {
    const part = token.split(".")[1];
    if (!part) return "";
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + (4 - normalized.length % 4) % 4, "=");
    const payload = JSON.parse(atob(padded));
    return String(payload?.session_id || "").trim().slice(0, 80);
  } catch {
    return "";
  }
}
function detectCurrentDeviceProfile() {
  const ua = navigator.userAgent || "";
  const androidInfo = getAndroidBridgeInfo();
  if (androidInfo) {
    const verMatch = ua.match(/Android\s+([\d.]+)/i);
    const androidVer = verMatch ? ` · Android ${verMatch[1]}` : "";
    const shellVer = androidInfo.versionName ? ` v${androidInfo.versionName}` : "";
    return {
      deviceType: "android_app",
      deviceName: "安卓客户端",
      clientInfo: `天资安卓外壳${shellVer}${androidVer}`.slice(0, 120)
    };
  }
  const isIpad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isIphone = /iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isAndroidTablet = isAndroid && !/Mobile/i.test(ua);
  const isWindows = /Windows NT/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIpad;
  const isLinux = /Linux/i.test(ua) && !isAndroid;

  let osLabel = "未知系统";
  let osShort = "设备";
  if (isIpad) {
    const m = ua.match(/OS\s+([\d_]+)/i);
    osLabel = m ? `iPadOS ${m[1].split("_")[0]}` : "iPadOS";
    osShort = "iPad";
  } else if (isIphone) {
    const m = ua.match(/OS\s+([\d_]+)/i);
    osLabel = m ? `iOS ${m[1].split("_")[0]}` : "iOS";
    osShort = "iPhone";
  } else if (isAndroid) {
    const m = ua.match(/Android\s+([\d.]+)/i);
    osLabel = m ? `Android ${m[1].split(".")[0]}` : "Android";
    osShort = isAndroidTablet ? "Android 平板" : "Android";
  } else if (isWindows) {
    osLabel = "Windows";
    osShort = "Windows";
  } else if (isMac) {
    osLabel = "macOS";
    osShort = "macOS";
  } else if (isLinux) {
    osLabel = "Linux";
    osShort = "Linux";
  }

  let browserName = "浏览器";
  let browserVer = "";
  if (/MicroMessenger/i.test(ua)) {
    browserName = "微信内置浏览器";
  } else if (/EdgA?\/([\d.]+)/i.test(ua)) {
    browserName = "Edge";
    browserVer = ua.match(/EdgA?\/(\d+)/i)?.[1] || "";
  } else if (/OPR\/([\d.]+)/i.test(ua)) {
    browserName = "Opera";
    browserVer = ua.match(/OPR\/(\d+)/i)?.[1] || "";
  } else if (/Firefox\/([\d.]+)/i.test(ua)) {
    browserName = "Firefox";
    browserVer = ua.match(/Firefox\/(\d+)/i)?.[1] || "";
  } else if (/(?:Chrome|CriOS)\/([\d.]+)/i.test(ua)) {
    browserName = "Chrome";
    browserVer = ua.match(/(?:Chrome|CriOS)\/(\d+)/i)?.[1] || "";
  } else if (/Safari\//i.test(ua)) {
    browserName = "Safari";
    browserVer = ua.match(/Version\/(\d+)/i)?.[1] || "";
  }

  const deviceType = (isIpad || isAndroidTablet)
    ? "tablet"
    : (isIphone || (isAndroid && !isAndroidTablet) || /Mobile/i.test(ua))
      ? "mobile_web"
      : "desktop";
  const browserDisplay = browserVer ? `${browserName} ${browserVer}` : browserName;
  const deviceName = `${osShort} · ${browserName}`.slice(0, 80);
  const clientInfo = `${browserDisplay} · ${osLabel}`.slice(0, 120);
  return { deviceType, deviceName, clientInfo };
}
function buildLocalFallbackCurrentDevice() {
  const profile = detectCurrentDeviceProfile();
  const nowIso = new Date().toISOString();
  return {
    deviceId: getOrCreateCurrentDeviceId(),
    deviceName: profile.deviceName,
    customName: readLocalDeviceCustomName(),
    deviceType: profile.deviceType,
    clientInfo: profile.clientInfo,
    createdAt: nowIso,
    lastActiveAt: nowIso,
    isCurrent: true
  };
}
function normalizeDeviceRow(row, currentId) {
  return {
    deviceId: String(row.device_id || ""),
    deviceName: String(row.device_name || "未知设备"),
    customName: String(row.custom_name || "").trim(),
    deviceType: ["desktop", "android_app", "mobile_web", "tablet"].includes(row.device_type) ? row.device_type : "desktop",
    clientInfo: String(row.client_info || ""),
    createdAt: row.created_at || "",
    lastActiveAt: row.last_active_at || row.created_at || "",
    isCurrent: String(row.device_id || "") === currentId
  };
}
function isMissingDevicesTableError(error) {
  if (!error) return false;
  const code = String(error.code || "").toUpperCase();
  const msg = String(error.message || error.details || "").toLowerCase();
  return code === "42P01" || code === "PGRST205" || code === "42883"
    || (msg.includes("user_devices") && (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("not found")));
}
function isDeviceStale(dev) {
  if (!dev || dev.isCurrent) return false;
  const ts = Date.parse(dev.lastActiveAt || "");
  return Number.isFinite(ts) && (Date.now() - ts >= DEVICE_STALE_MS);
}
function formatDeviceRelativeTime(iso, isCurrent = false) {
  const ts = Date.parse(iso || "");
  if (!Number.isFinite(ts)) return isCurrent ? "刚刚活跃" : "未知时间";
  const diffMs = Math.max(0, Date.now() - ts);
  if (isCurrent && diffMs < 3 * 60000) return "刚刚活跃";
  if (diffMs < 2 * 60000) return "刚刚活跃";
  if (diffMs < 60 * 60000) return `${Math.floor(diffMs / 60000)} 分钟前`;
  const d = new Date(ts);
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return `今天 ${hh}:${mm}`;
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (d.getFullYear() === yest.getFullYear() && d.getMonth() === yest.getMonth() && d.getDate() === yest.getDate()) {
    return `昨天 ${hh}:${mm}`;
  }
  const days = Math.floor(diffMs / 86400000);
  if (days < 365) return `${Math.max(1, days)} 天前`;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatDeviceDateTime(iso) {
  const ts = Date.parse(iso || "");
  if (!Number.isFinite(ts)) return "刚刚";
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function settleDeviceRename(result) {
  const resolve = pendingDeviceRenameResolve;
  pendingDeviceRenameResolve = null;
  OverlayStore.popModal("device-rename-modal", result !== null ? "confirm" : "cancel", { skipOnClose: true });
  if (resolve) resolve(result);
}
function openDeviceRenameDialog(dev) {
  if (pendingDeviceRenameResolve) settleDeviceRename(null);
  const modal = document.getElementById("device-rename-modal");
  const descEl = document.getElementById("device-rename-desc");
  const inputEl = document.getElementById("device-rename-input");
  if (!modal || !inputEl) return Promise.resolve(null);
  if (descEl) {
    descEl.textContent = `为「${dev.clientInfo || dev.deviceName}」设置易辨认的备注名称，留空将恢复默认名称。`;
  }
  inputEl.value = dev.customName || dev.deviceName || "";
  showModal("device-rename-modal");
  setTimeout(() => {
    inputEl.focus();
    inputEl.select();
  }, 40);
  return new Promise((resolve) => {
    pendingDeviceRenameResolve = resolve;
  });
}
document.querySelector("#device-rename-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = document.querySelector("#device-rename-input")?.value ?? "";
  settleDeviceRename(String(raw).trim().slice(0, 40));
});

function syncAuthHeadSyncChip() {
  const chip = document.querySelector("#auth-head-sync-chip");
  const textEl = document.querySelector("#auth-head-sync-text");
  if (!chip || !textEl || !session) return;
  const remaining = pendingRecordCount();
  const hasWarn = Boolean(storageFailures.size || cloudReadIncomplete || remaining > 0);
  chip.classList.toggle("is-warn", hasWarn);
  if (storageFailures.size) textEl.textContent = "本机写入异常";
  else if (cloudReadIncomplete) textEl.textContent = "云端未读全";
  else if (remaining > 0) textEl.textContent = `${remaining} 条待同步`;
  else textEl.textContent = "实时同步中";
}
function renderAuthDeviceItemHtml(dev) {
  const displayName = dev.customName || dev.deviceName || "未知设备";
  const isExpanded = expandedAuthDeviceId === dev.deviceId;
  const stale = isDeviceStale(dev);
  const currentBadge = dev.isCurrent ? `<span class="auth-device-tag">当前设备</span>` : "";
  const androidBadge = dev.deviceType === "android_app" ? `<span class="auth-device-tag is-android">安卓外壳</span>` : "";
  const staleBadge = stale ? `<span class="auth-device-tag is-stale">久未活跃</span>` : "";
  const relTime = formatDeviceRelativeTime(dev.lastActiveAt, dev.isCurrent);
  const relCls = dev.isCurrent ? "is-online" : (stale ? "is-warn" : "");
  const iconSvg = AUTH_DEVICE_ICONS[dev.deviceType] || AUTH_DEVICE_ICONS.desktop;
  const safeId = esc(dev.deviceId);
  return `
    <div class="auth-device-item-wrap" data-auth-device-wrap="${safeId}">
      <div class="auth-device-item ${dev.isCurrent ? "is-current" : ""} ${stale ? "is-stale" : ""} ${isExpanded ? "is-expanded" : ""}">
        <button type="button" class="auth-device-row" data-auth-device-toggle="${safeId}" aria-expanded="${isExpanded ? "true" : "false"}">
          <span class="auth-device-ico">${iconSvg}</span>
          <span class="auth-device-main">
            <span class="auth-device-name-line">
              <span class="auth-device-name" title="${esc(displayName)}">${esc(displayName)}</span>
              ${currentBadge}${androidBadge}${staleBadge}
            </span>
            <span class="auth-device-meta">${esc(dev.clientInfo || dev.deviceName)} · <span class="${relCls}">${esc(relTime)}</span></span>
          </span>
          <span class="auth-device-chev">${AUTH_DEVICE_ICONS.chevRight}</span>
        </button>
        <div class="auth-device-expand-panel">
          <div class="auth-device-expand-inner">
            <div class="auth-device-expand-body">
              <div class="auth-device-kv-list">
                <div class="auth-device-kv-row"><span class="auth-device-kv-key">首次登录</span><span class="auth-device-kv-val">${esc(formatDeviceDateTime(dev.createdAt))}</span></div>
                <div class="auth-device-kv-row"><span class="auth-device-kv-key">上次登录时间</span><span class="auth-device-kv-val">${esc(formatDeviceDateTime(dev.lastActiveAt))}</span></div>
              </div>
              <div class="auth-device-expand-btns ${dev.isCurrent ? "is-single" : ""}">
                <button type="button" class="auth-dev-soft-btn" data-auth-device-rename="${safeId}">${AUTH_DEVICE_ICONS.pencil}<span>修改备注名</span></button>
                ${dev.isCurrent ? "" : `<button type="button" class="auth-dev-soft-btn is-danger" data-auth-device-kick="${safeId}">${AUTH_DEVICE_ICONS.power}<span>远程下线</span></button>`}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
function renderAuthDevicesPanel() {
  const container = document.querySelector("#auth-devices-container");
  const noticeEl = document.querySelector("#auth-devices-notice");
  const countEl = document.querySelector("#auth-device-count");
  if (!container || !session) return;

  const list = userDevices.length ? userDevices : [buildLocalFallbackCurrentDevice()];
  const currentDev = list.find((d) => d.isCurrent) || buildLocalFallbackCurrentDevice();
  const otherDevs = list.filter((d) => !d.isCurrent);
  const totalCount = userDevicesTableMissing ? 1 : (otherDevs.length + 1);

  if (countEl) {
    countEl.textContent = userDevicesTableMissing ? "" : `· ${totalCount} 台`;
    countEl.hidden = userDevicesTableMissing;
  }

  const remaining = pendingRecordCount();
  const staleCount = otherDevs.filter(isDeviceStale).length;
  if (noticeEl) {
    let noticeText = "";
    if (userDevicesTableMissing) {
      noticeText = "云端尚未初始化登录设备表（public.user_devices），请在 Supabase SQL Editor 执行最新 supabase/schema.sql 后点右上角刷新；当前仍可使用「一键下线其他全部设备」。";
    } else if (remaining > 0 && staleCount > 0) {
      noticeText = `本机仍有 ${remaining} 条记录待同步，且有 ${staleCount} 台设备超过 14 天未活跃。`;
    } else if (remaining > 0) {
      noticeText = `本机仍有 ${remaining} 条记录待上传，退出当前设备前建议先等待同步完成。`;
    } else if (staleCount > 0) {
      noticeText = `检测到 ${staleCount} 台设备超过 14 天未活跃，点击该行展开可远程下线。`;
    }
    if (noticeText) {
      noticeEl.innerHTML = `${AUTH_DEVICE_ICONS.warn}<span>${esc(noticeText)}</span>`;
      noticeEl.hidden = false;
    } else {
      noticeEl.innerHTML = "";
      noticeEl.hidden = true;
    }
  }

  let html = `
    <div class="auth-device-section">
      <section class="app-sheet-card auth-device-current-card">
        <div class="auth-device-list">${renderAuthDeviceItemHtml(currentDev)}</div>
      </section>
    </div>
  `;

  if (userDevicesLoading && !userDevicesLoaded) {
    html += `
      <div class="auth-device-section">
        <div class="auth-device-group-head">
          <span class="auth-device-group-label">其他已登录设备</span>
        </div>
        <section class="app-sheet-card">
          <div class="auth-device-loading">正在读取已登录设备列表…</div>
        </section>
      </div>
    `;
  } else if (userDevicesTableMissing) {
    html += `
      <div class="auth-device-section">
        <div class="auth-device-group-head">
          <span class="auth-device-group-label">其他已登录设备</span>
          <button type="button" class="auth-group-danger-btn" id="auth-kick-all-btn">一键下线其他全部</button>
        </div>
        <div class="auth-device-empty">
          <strong>${AUTH_DEVICE_ICONS.shieldCheck} 等待同步云端设备列表</strong>
          执行最新 schema.sql 后可查看各台设备详情与单独下线；你也可以直接点右上角一键下线其他全部设备。
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="auth-device-section">
        <div class="auth-device-group-head">
          <span class="auth-device-group-label">其他已登录设备（${otherDevs.length}）</span>
          ${otherDevs.length ? `<button type="button" class="auth-group-danger-btn" id="auth-kick-all-btn">一键下线全部</button>` : ""}
        </div>
        ${otherDevs.length
          ? `<section class="app-sheet-card"><div class="auth-device-list">${otherDevs.map(renderAuthDeviceItemHtml).join("")}</div></section>`
          : `<div class="auth-device-empty">
               <strong>${AUTH_DEVICE_ICONS.shieldCheck} 暂无其他登录设备</strong>
               当前仅此台设备登录了你的云端空间。
             </div>`
        }
      </div>
    `;
  }

  container.innerHTML = html;
}

function wipeLocalCloudSessionState({ removeDeviceId = true } = {}) {
  cancelKnowledgeSaves();
  if (realtimeChannel && cloud) {
    const ch = realtimeChannel;
    realtimeChannel = null;
    void Promise.resolve().then(() => cloud.removeChannel(ch)).catch(() => {});
  } else {
    realtimeChannel = null;
  }
  lastCloudSyncAt = 0;
  lastDeviceHeartbeatAt = 0;
  cloudReadIncomplete = false;
  volatilePending.clear();
  remoteWrites.clear();
  storageFailures.clear();
  session = null;
  resetAccountEntitlements();
  entries = [];
  userDevices = [];
  userDevicesLoaded = false;
  userDevicesLoading = false;
  userDevicesTableMissing = false;
  expandedAuthDeviceId = "";
  noteTags = [...DEFAULT_NOTE_TAGS];
  pinnedNoteTags = [];
  noteTagsPendingRemoteSync = false;
  noteTagsMutationSeq += 1;
  inlineNoteDraft = "";
  inlineNoteTags = [];
  activeModalNoteState = null;
  todoListScope = "all";
  pendingStoredTodoListScope = "";
  todoView = "all";
  todoTagFilterId = "";
  pendingStoredTodoTagFilterId = "";
  const keysToClear = [
    STORAGE_KEY,
    NOTE_TAGS_KEY,
    NOTE_PINNED_TAGS_KEY,
    NOTE_DRAFT_KEY,
    NOTE_PENDING_SYNC_KEY,
    PENDING_DELETE_KEY,
    NOTE_TO_KB_LAST_TARGET_KEY,
    TODO_LIST_SCOPE_KEY,
    TODO_VIEW_KEY,
    TODO_TAG_FILTER_KEY,
    TODO_REMINDER_KEY,
    "tianzi.kb-recent.v1",
    "tianzi.kb-split-layout.v1",
    "tianzi.kb-group-collapsed.v1"
  ];
  if (removeDeviceId) keysToClear.push(DEVICE_ID_KEY, DEVICE_LOCAL_NAME_KEY);
  keysToClear.forEach((key) => { try { localStorage.removeItem(key); } catch {} });
  try { localStorage.setItem(MODE_KEY, "local"); } catch {}
  syncSettingsVoiceUi();
  syncSettingsAiUi();
  renderAdminStorageCard();
}

async function handleRemotelyRevokedDevice() {
  if (forcedRemoteSignoutRunning || voluntarySignoutRunning) return;
  forcedRemoteSignoutRunning = true;
  try {
    if (cloud) {
      try { await cloud.auth.signOut({ scope: "local" }); } catch {}
    }
    wipeLocalCloudSessionState({ removeDeviceId: true });
    render();
    authUi();
    closeModal("device-rename-modal");
    closeModal("password-modal");
    closeModal("auth-modal");
    showToast("当前设备已被远程下线，本机账号数据已全部移除");
  } finally {
    forcedRemoteSignoutRunning = false;
  }
}

async function registerOrRefreshUserDevices({ touchHeartbeat = false, silent = true, isFreshLogin = false } = {}) {
  if (!cloud || !session) return false;
  if (deviceSyncPromise && !touchHeartbeat && !isFreshLogin) return deviceSyncPromise;
  const owner = session.user.id;
  const refreshBtn = document.querySelector("#auth-devices-refresh-btn");
  if (!silent && refreshBtn) refreshBtn.classList.add("is-spinning");
  userDevicesLoading = true;
  if (!userDevicesLoaded) renderAuthDevicesPanel();

  const run = (async () => {
    try {
      const deviceId = getOrCreateCurrentDeviceId();
      const profile = detectCurrentDeviceProfile();
      const sessionId = extractJwtSessionId(session);
      const nowIso = new Date().toISOString();

      let existing = null;
      if (!isFreshLogin) {
        const { data: selfRow, error: selfErr } = await cloud
          .from("user_devices")
          .select("device_id,custom_name,created_at,last_active_at,revoked_at")
          .eq("user_id", owner)
          .eq("device_id", deviceId)
          .maybeSingle();
        if (selfErr) {
          if (isMissingDevicesTableError(selfErr)) {
            userDevicesTableMissing = true;
            userDevices = [buildLocalFallbackCurrentDevice()];
            userDevicesLoaded = true;
            return false;
          }
          throw selfErr;
        }
        existing = selfRow;
        if (existing?.revoked_at) {
          void handleRemotelyRevokedDevice();
          return false;
        }
      }

      if (session?.user?.id !== owner) return false;
      const shouldUpsert = !existing || isFreshLogin || touchHeartbeat || (Date.now() - lastDeviceHeartbeatAt >= DEVICE_HEARTBEAT_INTERVAL_MS);
      if (shouldUpsert) {
        const customName = existing ? String(existing.custom_name || "") : readLocalDeviceCustomName();
        const payload = {
          user_id: owner,
          device_id: deviceId,
          session_id: sessionId,
          device_name: profile.deviceName,
          custom_name: customName.slice(0, 40),
          device_type: profile.deviceType,
          client_info: profile.clientInfo,
          created_at: isFreshLogin ? nowIso : (existing?.created_at || nowIso),
          last_active_at: nowIso,
          revoked_at: null
        };
        const { error: upsertErr } = await cloud
          .from("user_devices")
          .upsert(payload, { onConflict: "user_id,device_id" });
        if (upsertErr) {
          if (isMissingDevicesTableError(upsertErr)) {
            userDevicesTableMissing = true;
            userDevices = [buildLocalFallbackCurrentDevice()];
            userDevicesLoaded = true;
            return false;
          }
          throw upsertErr;
        }
        lastDeviceHeartbeatAt = Date.now();
        if (customName) writeLocalDeviceCustomName(customName);
      }

      if (session?.user?.id !== owner) return false;
      const { data: rows, error: listErr } = await cloud
        .from("user_devices")
        .select("device_id,device_name,custom_name,device_type,client_info,created_at,last_active_at,revoked_at")
        .eq("user_id", owner)
        .is("revoked_at", null)
        .order("last_active_at", { ascending: false });
      if (listErr) {
        if (isMissingDevicesTableError(listErr)) {
          userDevicesTableMissing = true;
          userDevices = [buildLocalFallbackCurrentDevice()];
          userDevicesLoaded = true;
          return false;
        }
        throw listErr;
      }
      if (session?.user?.id !== owner) return false;

      userDevicesTableMissing = false;
      const normalized = (rows || []).map((row) => normalizeDeviceRow(row, deviceId));
      const selfEntry = normalized.find((d) => d.isCurrent);
      if (selfEntry) {
        writeLocalDeviceCustomName(selfEntry.customName);
      } else {
        normalized.unshift(buildLocalFallbackCurrentDevice());
      }
      userDevices = normalized;
      userDevicesLoaded = true;
      return true;
    } catch (error) {
      if (!userDevices.length) userDevices = [buildLocalFallbackCurrentDevice()];
      userDevicesLoaded = true;
      if (!silent) showToast(`刷新设备状态失败：${error?.message || "请检查网络"}`);
      return false;
    } finally {
      userDevicesLoading = false;
      if (refreshBtn) refreshBtn.classList.remove("is-spinning");
      if (session?.user?.id === owner) {
        authUi();
        renderAuthDevicesPanel();
      }
    }
  })().finally(() => {
    if (deviceSyncPromise === run) deviceSyncPromise = null;
  });

  deviceSyncPromise = run;
  return run;
}

async function renameUserDevice(deviceId) {
  const list = userDevices.length ? userDevices : [buildLocalFallbackCurrentDevice()];
  const dev = list.find((d) => d.deviceId === deviceId);
  if (!dev) return;
  const newName = await openDeviceRenameDialog(dev);
  if (newName === null) return;
  const prevName = dev.customName;
  dev.customName = newName;
  if (dev.isCurrent) writeLocalDeviceCustomName(newName);
  renderAuthDevicesPanel();
  if (!userDevicesTableMissing && cloud && session) {
    const { error } = await cloud
      .from("user_devices")
      .update({ custom_name: newName })
      .eq("user_id", session.user.id)
      .eq("device_id", deviceId);
    if (error) {
      dev.customName = prevName;
      if (dev.isCurrent) writeLocalDeviceCustomName(prevName);
      renderAuthDevicesPanel();
      showToast(`保存设备备注失败：${error.message || "请重试"}`);
      return;
    }
  }
  showToast(newName ? `已将设备备注设为「${newName}」` : "已恢复默认设备名称");
}

async function animateCollapseDeviceRow(deviceId) {
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const wrap = document.querySelector(`[data-auth-device-wrap="${CSS.escape(deviceId)}"]`);
  if (!wrap || prefersReduced) return;
  wrap.style.maxHeight = `${wrap.scrollHeight}px`;
  await new Promise((r) => requestAnimationFrame(() => {
    wrap.classList.add("is-collapsing");
    setTimeout(r, 245);
  }));
}

async function kickSingleUserDevice(deviceId) {
  if (!cloud || !session) return;
  const dev = userDevices.find((d) => d.deviceId === deviceId);
  if (!dev || dev.isCurrent) return;
  const displayName = dev.customName || dev.deviceName;
  const confirmed = await showConfirmDialog({
    title: "远程下线该设备？",
    desc: `下线「${displayName}」后，该设备将退出云端登录并清除本机云端缓存，再次使用需重新输入密码登录。`,
    confirmText: "确认下线",
    danger: true
  });
  if (!confirmed || !session) return;

  const owner = session.user.id;
  let revokedOk = false;
  try {
    const { error: rpcErr } = await cloud.rpc("revoke_user_device_session", { target_device_id: deviceId });
    if (!rpcErr) {
      revokedOk = true;
    } else {
      const { error: updErr } = await cloud
        .from("user_devices")
        .update({ revoked_at: new Date().toISOString() })
        .eq("user_id", owner)
        .eq("device_id", deviceId);
      if (updErr) throw updErr;
      revokedOk = true;
    }
  } catch (error) {
    showToast(`远程下线失败：${error?.message || "请重试"}`);
    return;
  }

  if (revokedOk) {
    await animateCollapseDeviceRow(deviceId);
    userDevices = userDevices.filter((d) => d.deviceId !== deviceId);
    if (expandedAuthDeviceId === deviceId) expandedAuthDeviceId = "";
    authUi();
    renderAuthDevicesPanel();
    showToast(`已远程下线「${displayName}」`);
  }
}

async function kickAllOtherUserDevices() {
  if (!cloud || !session) return;
  const others = userDevices.filter((d) => !d.isCurrent);
  const confirmed = await showConfirmDialog({
    title: others.length ? `下线其他全部 ${others.length} 台设备？` : "下线其他全部设备？",
    desc: "除当前正在使用的这台设备外，其他所有已登录设备都会立即失效退出，并清除其本机云端缓存。",
    confirmText: "一键下线",
    danger: true
  });
  if (!confirmed || !session) return;

  const owner = session.user.id;
  const currentId = getOrCreateCurrentDeviceId();
  const nowIso = new Date().toISOString();
  try {
    if (!userDevicesTableMissing) {
      await cloud
        .from("user_devices")
        .update({ revoked_at: nowIso })
        .eq("user_id", owner)
        .neq("device_id", currentId)
        .is("revoked_at", null);
    }
    const { error } = await cloud.auth.signOut({ scope: "others" });
    if (error) throw error;
  } catch (error) {
    showToast(`一键下线失败：${error?.message || "请检查网络后重试"}`);
    return;
  }

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!prefersReduced && others.length) {
    for (const dev of others) {
      const wrap = document.querySelector(`[data-auth-device-wrap="${CSS.escape(dev.deviceId)}"]`);
      if (wrap) {
        wrap.style.maxHeight = `${wrap.scrollHeight}px`;
        requestAnimationFrame(() => wrap.classList.add("is-collapsing"));
        await new Promise((r) => setTimeout(r, 90));
      }
    }
    await new Promise((r) => setTimeout(r, 175));
  }
  userDevices = userDevices.filter((d) => d.isCurrent);
  if (!userDevices.length) userDevices = [buildLocalFallbackCurrentDevice()];
  if (expandedAuthDeviceId && expandedAuthDeviceId !== currentId) expandedAuthDeviceId = "";
  authUi();
  renderAuthDevicesPanel();
  showToast(others.length ? `已下线其他 ${others.length} 台设备` : "已下线其他全部设备，仅保留当前设备");
}

function authUi() {
  const label = document.querySelector("#account-label");
  const subtitle = document.querySelector("#account-subtitle");
  const warning = document.querySelector("#auth-config-warning");
  const signout = document.querySelector("#signout-button");
  const passwordChange = document.querySelector("#password-change-button");
  const forgotPassword = document.querySelector("#forgot-password");
  const authTitle = document.querySelector("#auth-title");
  const authSubtitle = document.querySelector("#auth-subtitle");
  const authHeadMeta = document.querySelector("#auth-head-meta");
  const authDeviceCount = document.querySelector("#auth-device-count");
  const authRefreshBtn = document.querySelector("#auth-devices-refresh-btn");
  const signedCard = document.querySelector("#auth-signed-card");
  const signedEmail = document.querySelector("#auth-signed-email");
  if (session) {
    const devCount = userDevicesLoaded && !userDevicesTableMissing ? Math.max(1, userDevices.length) : 0;
    label.textContent = session.user.email;
    subtitle.textContent = devCount ? `云端同步 · ${devCount} 台设备` : "云端同步已开启";
    document.querySelector("#privacy-copy").textContent = "你的内容已登录保护";
    setSyncLabel("已连接云端");
    signout.hidden = false;
    if (authTitle) authTitle.textContent = "账号与设备";
    if (authSubtitle) authSubtitle.hidden = true;
    if (authHeadMeta) authHeadMeta.hidden = false;
    if (authRefreshBtn) authRefreshBtn.hidden = false;
    if (signedEmail) {
      signedEmail.textContent = session.user.email || "已登录云端";
      signedEmail.title = session.user.email || "";
    }
    if (authDeviceCount) {
      authDeviceCount.textContent = devCount ? `· ${devCount} 台` : "";
      authDeviceCount.hidden = !devCount;
    }
    syncAuthHeadSyncChip();
  } else {
    const cloudCached = configured() && localStorage.getItem(MODE_KEY) === "cloud";
    label.textContent = "本地空间";
    subtitle.textContent = configured() ? "本机保存 · 云同步" : "本机保存 · 设置";
    document.querySelector("#privacy-copy").textContent = configured() ? "内容保存在当前设备" : "当前为本机保存模式";
    setSyncLabel(cloudCached ? "正在连接云端…" : "本机保存", cloudCached ? "busy" : "ok");
    signout.hidden = true;
    if (authTitle) authTitle.textContent = "连接云端同步";
    if (authSubtitle) {
      authSubtitle.hidden = false;
      authSubtitle.textContent = "使用你在 Supabase 后台创建的邮箱和密码登录";
    }
    if (authHeadMeta) authHeadMeta.hidden = true;
    if (authDeviceCount) authDeviceCount.hidden = true;
    if (authRefreshBtn) authRefreshBtn.hidden = true;
  }
  if (signedCard) signedCard.hidden = !session;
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
    cloud.auth.onAuthStateChange((event, newSession) => {
      if (newSession) {
        void activateSession(newSession);
      } else {
        const hadCloudSession = Boolean(session || localStorage.getItem(MODE_KEY) === "cloud");
        if (event === "SIGNED_OUT" && hadCloudSession && !voluntarySignoutRunning && !forcedRemoteSignoutRunning) {
          wipeLocalCloudSessionState({ removeDeviceId: true });
          render();
          authUi();
          closeModal("auth-modal");
          showToast("登录状态已失效，本机账号缓存已清除");
          return;
        }
        session = null;
        resetAccountEntitlements();
        syncSettingsVoiceUi();
        renderAdminStorageCard();
        authUi();
      }
    });
  } catch (error) {
    showToast(`云端连接初始化失败：${error.message}`);
    await recoverInterruptedNoteDrafts();
  }
}
function mergePendingLocalEntries(localEntries, serverRows, querySeq) {
  const pendingDeletes = new Set(readPendingDeleteIds());
  const pendingIds = new Set(readPendingSyncIds());
  const positions = new Map(entries.map((entry, index) => [entry.id, index]));
  // 比较原始服务端结果。合并后的 entries 可能已经被较新的本机值替换。
  for (const local of localEntries) {
    const id = local.id;
    if (!pendingIds.has(id) || pendingDeletes.has(id)) continue;
    const server = serverRows.get(id);
    if (server && Date.parse(server.updatedAt) > Date.parse(local.updatedAt)
        && !remoteWrites.has(id) && !hasScheduledKnowledgeSave(id)
        && (entryMutationSeq.get(id) || 0) <= querySeq) {
      clearPendingSync(id);
      continue;
    }
    const index = positions.get(id);
    if (index === undefined) entries.push(local);
    else entries[index] = local;
    if (remoteWrites.has(id) || hasScheduledKnowledgeSave(id)) continue;
    if (server && Date.parse(server.updatedAt) === Date.parse(local.updatedAt) && JSON.stringify(server.data) === JSON.stringify(local.data)
        && server.title === local.title && server.content === local.content && JSON.stringify(server.tags) === JSON.stringify(local.tags)) {
      clearPendingSync(id);
    } else {
      void saveRemote(local);
    }
  }
  for (const id of pendingDeletes) {
    if (remoteWrites.has(id)) continue;
    if (!serverRows.has(id)) clearPendingDelete(id);
    else void deleteRemote(id);
  }
}
async function syncCloudEntries({ silent = false, includeTags = false } = {}) {
  if (!cloud || !session) return false;
  const owner = session.user.id;
  if (cloudSyncPromise) return cloudSyncPromise;
  if (storageFailures.has(PRE_CLOUD_KEY)) {
    if (!writeLocalValue(PRE_CLOUD_KEY, JSON.stringify(entries))) return false;
    writeLocalValue(NOTE_PENDING_SYNC_KEY, null);
    writeLocalValue(PENDING_DELETE_KEY, null);
    volatilePending.clear();
  }
  cloudSyncPromise = (async () => {
    if (!silent) setSyncLabel("正在读取云端…", "busy");
    const querySeq = entryMutationSeqCounter;
    let data;
    try {
      data = await readCompleteEntries(cloud, owner);
    } catch {
      if (session?.user.id === owner) {
        cloudReadIncomplete = true;
        setSyncLabel("云端读取不完整", "error");
        if (!silent) showToast("云端记录未读全，已保留本机内容，请重试");
      }
      return false;
    }
    if (session?.user.id !== owner) return false;
    cloudReadIncomplete = false;
    // 必须在网络请求返回后再读取本地 entries 快照，避免请求期间新建/修改/删除的本地数据被旧快照覆盖
    const previousEntries = [...entries];
    const prevSnapshot = JSON.stringify(entries);
    const kbActiveEl = document.activeElement?.closest?.("#kb-workspace [contenteditable], #kb-workspace input, #kb-workspace textarea");
    const kbEditingId = kbActiveEl ? (entries.find((e) => e.kind === "knowledge" && e.id === window.__tianziKbActivePageId)?.id || "") : "";
    const previousById = new Map(previousEntries.map((item) => [item.id, item]));
    const pendingDeletes = new Set(readPendingDeleteIds());
    const serverRows = new Map(data.map(rowToEntry).map((entry) => [entry.id, entry]));
    const remoteEntries = [...serverRows.values()].filter((remote) => !pendingDeletes.has(remote.id));
    entries = remoteEntries.map((remote) => {
      const local = previousById.get(remote.id);
      if (local && (local.id === kbEditingId || new Date(local.updatedAt) >= new Date(remote.updatedAt) || (entryMutationSeq.get(local.id) || 0) > querySeq)) {
        return local;
      }
      return remote;
    });
    for (let i = previousEntries.length - 1; i >= 0; i -= 1) {
      const localEntry = previousEntries[i];
      if (serverRows.has(localEntry.id) || pendingDeletes.has(localEntry.id)) continue;
      if ((entryMutationSeq.get(localEntry.id) || 0) > querySeq) {
        entries.unshift(localEntry);
      }
    }
    mergePendingLocalEntries(previousEntries, serverRows, querySeq);
    migrateKnowledgeEntries(entries);
    const todoMig = migrateTodoEntries(entries);
    lastCloudSyncAt = Date.now();
    purgeExpiredTrashedTodos();
    syncStoredTodoListScopeAfterLoad();
    persistLocal();
    if (todoMig.changed) {
      todoMig.mutated.forEach((item) => {
        markPendingSync(item.id);
        void saveRemote(item);
      });
    }
    if (includeTags) await loadNoteTagsRemote();
    if (session?.user.id !== owner) return false;
    const kbTyping = Boolean(document.activeElement?.closest?.("#kb-workspace [contenteditable], #kb-workspace input, #kb-workspace textarea"));
    const noteModalOpen = Boolean(!document.getElementById("entry-modal")?.hidden && activeModalNoteState);
    const inlineNoteTyping = Boolean(document.activeElement?.closest?.("#inline-note-form"));
    const todoModalOpen = Boolean(!document.getElementById("todo-modal")?.hidden);
    const todoTrashOpen = Boolean(!document.getElementById("todo-trash-modal")?.hidden);
    const todoTagOpen = Boolean(!document.getElementById("todo-tag-manager-modal")?.hidden);
    const todoQuickTyping = Boolean(document.activeElement?.closest?.("#todo-quick-form"));
    const sourcePreviewOpen = Boolean(!document.getElementById("note-source-preview-modal")?.hidden);
    const voiceCaptureOpen = Boolean(!document.getElementById("voice-capture-modal")?.hidden);
    const noteActionOpen = Boolean(!document.getElementById("note-action-modal")?.hidden);
    const todoBusy = todoAutoCompleteTimers.size > 0 || todoMultiSelect;
    if ((JSON.stringify(entries) !== prevSnapshot || !silent) && !(silent && (kbTyping || noteModalOpen || inlineNoteTyping || todoModalOpen || todoTrashOpen || todoTagOpen || todoQuickTyping || sourcePreviewOpen || voiceCaptureOpen || noteActionOpen || todoBusy))) render();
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
  }).on("postgres_changes", { event: "*", schema: "public", table: "user_devices", filter: `user_id=eq.${session.user.id}` }, async (payload) => {
    const selfId = getCurrentDeviceIdIfAny();
    if (selfId && payload?.new?.device_id === selfId && payload?.new?.revoked_at) {
      void handleRemotelyRevokedDevice();
      return;
    }
    await registerOrRefreshUserDevices({ touchHeartbeat: false, silent: true });
  }).subscribe();
}
async function handleAppResume(force = false) {
  if (!cloud || !session || document.visibilityState === "hidden") return;
  const channelDead = !realtimeChannel || !["joined", "joining"].includes(realtimeChannel.state);
  if (channelDead) await subscribeCloudRealtime();
  if (force || channelDead || Date.now() - lastCloudSyncAt > 3000) {
    await syncCloudEntries({ silent: true, includeTags: true });
  }
  if (force || channelDead || Date.now() - lastDeviceHeartbeatAt >= DEVICE_HEARTBEAT_INTERVAL_MS) {
    void registerOrRefreshUserDevices({ touchHeartbeat: true, silent: true });
  }
}
async function activateSession(newSession, { isFreshLogin = false } = {}) {
  const alreadyActive = session?.user?.id === newSession?.user?.id;
  session = newSession;
  authUi();
  if (alreadyActive) {
    void refreshAccountEntitlements();
    await subscribeCloudRealtime();
    if (isFreshLogin) void registerOrRefreshUserDevices({ touchHeartbeat: true, silent: true, isFreshLogin: true });
    return !cloudReadIncomplete && lastCloudSyncAt > 0;
  }
  resetAccountEntitlements();
  void refreshAccountEntitlements();
  if (passwordSetupPending) showModal("password-modal");
  const wasCloud = localStorage.getItem(MODE_KEY) === "cloud";
  if (!wasCloud) {
    cancelKnowledgeSaves();
    if (entries.length && !localStorage.getItem(PRE_CLOUD_KEY)
        && !writeLocalValue(PRE_CLOUD_KEY, JSON.stringify(entries))) {
      cloudReadIncomplete = true;
      showToast("本机快照写入失败，未替换本机记录，请先导出");
      return false;
    }
    // 旧版知识库在纯本机模式也会留下待同步标记，不能将其上传到新登录的账号。
    writeLocalValue(NOTE_PENDING_SYNC_KEY, null);
    writeLocalValue(PENDING_DELETE_KEY, null);
    volatilePending.clear();
  }
  const ok = await syncCloudEntries({ includeTags: true });
  if (!ok) return false;
  await recoverInterruptedNoteDrafts();
  render();
  setSyncLabel("已同步");
  checkTodoReminders();
  await subscribeCloudRealtime();
  void registerOrRefreshUserDevices({ touchHeartbeat: true, silent: true, isFreshLogin });
  return true;
}
document.querySelector("#account-button").addEventListener("click", () => {
  document.querySelector("#auth-error").textContent = "";
  authUi();
  if (session) {
    renderAuthDevicesPanel();
    void registerOrRefreshUserDevices({ touchHeartbeat: true, silent: true });
  }
  showModal("auth-modal");
});
document.querySelector("#auth-devices-refresh-btn")?.addEventListener("click", () => {
  if (!cloud || !session) return;
  void registerOrRefreshUserDevices({ touchHeartbeat: true, silent: false }).then((ok) => {
    if (ok) showToast("已刷新登录设备状态");
  });
});
document.querySelector("#auth-devices-container")?.addEventListener("click", (event) => {
  const renameBtn = event.target.closest("[data-auth-device-rename]");
  if (renameBtn) {
    event.stopPropagation();
    void renameUserDevice(renameBtn.dataset.authDeviceRename);
    return;
  }
  const kickBtn = event.target.closest("[data-auth-device-kick]");
  if (kickBtn) {
    event.stopPropagation();
    void kickSingleUserDevice(kickBtn.dataset.authDeviceKick);
    return;
  }
  if (event.target.closest("#auth-kick-all-btn")) {
    event.stopPropagation();
    void kickAllOtherUserDevices();
    return;
  }
  const toggleBtn = event.target.closest("[data-auth-device-toggle]");
  if (toggleBtn) {
    const id = toggleBtn.dataset.authDeviceToggle;
    expandedAuthDeviceId = expandedAuthDeviceId === id ? "" : id;
    renderAuthDevicesPanel();
  }
});
document.querySelector("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!cloud) return;
  const email = event.currentTarget.elements.email.value.trim(); const password = event.currentTarget.elements.password.value;
  document.querySelector("#auth-error").textContent = ""; document.querySelector("#auth-submit").disabled = true; document.querySelector("#auth-submit").textContent = "正在登录…";
  const { data, error } = await cloud.auth.signInWithPassword({ email, password });
  document.querySelector("#auth-submit").disabled = false; document.querySelector("#auth-submit").textContent = "登录并同步";
  if (error) { document.querySelector("#auth-error").textContent = error.message; return; }
  await activateSession(data.session, { isFreshLogin: true });
  const ok = await (cloudSyncPromise || !cloudReadIncomplete);
  closeModal("auth-modal");
  showToast(ok && !pendingRecordCount() && !storageFailures.size ? "已连接云端，内容同步完成" : "已登录，请检查同步状态");
});
document.querySelector("#signout-button").addEventListener("click", async () => {
  if (!cloud) return;
  flushScheduledPersist();
  flushKnowledgeSaves();
  const hasUnsynced = Boolean(pendingRecordCount() || storageFailures.size);
  const leave = await showConfirmDialog({
    title: hasUnsynced ? "仍有未同步内容，确认退出？" : "退出当前设备账号？",
    desc: hasUnsynced
      ? "退出后将从本设备中全部移除当前账号数据，未上传的修改将丢失。建议先完成同步或导出备份，再退出当前设备。"
      : "退出后，当前账号的本地缓存数据将从本设备中全部移除，不留痕迹（适用于临时设备或公共电脑登录；云端与其他设备上的数据不受影响）。",
    confirmText: hasUnsynced ? "仍然退出并移除" : "退出并移除本机数据",
    danger: true
  });
  if (!leave) return;
  voluntarySignoutRunning = true;
  try {
    const owner = session?.user?.id;
    const currentId = getCurrentDeviceIdIfAny();
    if (owner && currentId && !userDevicesTableMissing) {
      try { await cloud.from("user_devices").delete().eq("user_id", owner).eq("device_id", currentId); } catch {}
    }
    try { await cloud.auth.signOut({ scope: "local" }); } catch {}
    wipeLocalCloudSessionState({ removeDeviceId: true });
    render();
    authUi();
    closeModal("auth-modal");
    showToast("已退出当前设备，本机账号数据已全部移除");
  } finally {
    voluntarySignoutRunning = false;
  }
});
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

function applyVoicePresetFieldMeta(presetKey) {
  const info = VOICE_ASR_PRESETS[presetKey] || VOICE_ASR_PRESETS.custom;
  const urlEl = document.querySelector("#settings-voice-url");
  const modelEl = document.querySelector("#settings-voice-model");
  const modelLabelEl = document.querySelector("#settings-voice-model-label");
  const appIdField = document.querySelector("#settings-voice-appid-field");
  const keyEl = document.querySelector("#settings-voice-key");
  const keyLabelEl = document.querySelector("#settings-voice-key-label");
  const noteEl = document.querySelector("#settings-voice-direct-note");
  if (urlEl && info.apiUrl) urlEl.placeholder = info.apiUrl;
  if (modelLabelEl) modelLabelEl.textContent = info.modelLabel || "模型名称";
  if (modelEl) modelEl.placeholder = info.modelPlaceholder || "填写模型名称";
  if (appIdField) appIdField.hidden = !info.needsAppId;
  if (keyLabelEl) keyLabelEl.textContent = info.keyLabel || "API Key";
  if (keyEl) keyEl.placeholder = info.keyPlaceholder || "粘贴你的 API Key";
  if (noteEl) {
    noteEl.textContent = info.corsNote || "";
    noteEl.hidden = !info.corsNote;
  }
}

const SETTINGS_VOICE_CLOUD_OPTIONS = [
  { value: "auto", label: "自动选择", shortLabel: "自动选择", desc: "按云端已配置引擎优先级自动识别" },
  { value: "doubao_stream", label: "火山引擎 · 豆包流式 2.0", shortLabel: "豆包流式 2.0", badge: "逐字实时", badgeKind: "rec", desc: "边说边逐字上屏，停顿精修标点（异常自动降级极速版）" },
  { value: "doubao", label: "火山引擎 · 豆包录音文件 2.0", shortLabel: "豆包极速版", desc: "极速版按句识别，停顿约 1 秒整句出字、稳定省流" },
  { value: "aliyun", label: "阿里云百炼 · Qwen3-ASR-Flash", shortLabel: "阿里云 Qwen3", badge: "推荐", badgeKind: "rec", desc: "普通话与中英混说最准，支持热词纠偏" },
  { value: "siliconflow_tele", label: "硅基流动 · TeleSpeechASR", shortLabel: "TeleSpeech 免费", badge: "免费", badgeKind: "free", desc: "电信星辰中文语音模型，完全免费" },
  { value: "siliconflow", label: "硅基流动 · SenseVoiceSmall", shortLabel: "SenseVoice 免费", badge: "免费", badgeKind: "free", desc: "轻量通用语音模型，完全免费" }
];

function getSettingsVoiceCloudOptions() {
  if (!isCloudSignedIn() || canUsePaidCloudVoice()) {
    return SETTINGS_VOICE_CLOUD_OPTIONS;
  }
  const freeReady = accountEntitlements.freeVoiceConfigured !== false;
  return [
    {
      value: "auto",
      label: "自动选择（免费模型）",
      shortLabel: "自动选择（免费）",
      badge: "免费",
      badgeKind: "free",
      desc: freeReady
        ? "当前账号自动使用免费的硅基流动语音模型"
        : "云端暂未配置免费模型，可切换「本机直连」填写自己的 API Key"
    },
    {
      value: "siliconflow_tele",
      label: "硅基流动 · TeleSpeechASR",
      shortLabel: "TeleSpeech 免费",
      badge: "免费",
      badgeKind: "free",
      desc: "电信星辰中文语音模型，完全免费"
    },
    {
      value: "siliconflow",
      label: "硅基流动 · SenseVoiceSmall",
      shortLabel: "SenseVoice 免费",
      badge: "免费",
      badgeKind: "free",
      desc: "轻量通用语音模型，完全免费"
    },
    {
      value: "doubao_stream",
      label: "火山引擎 · 豆包流式 2.0",
      shortLabel: "豆包流式 2.0",
      badge: "收费服务",
      badgeKind: "paid",
      disabled: true,
      desc: "此为收费服务，当前账号暂不支持"
    },
    {
      value: "doubao",
      label: "火山引擎 · 豆包录音文件 2.0",
      shortLabel: "豆包极速版",
      badge: "收费服务",
      badgeKind: "paid",
      disabled: true,
      desc: "此为收费服务，当前账号暂不支持"
    },
    {
      value: "aliyun",
      label: "阿里云百炼 · Qwen3-ASR-Flash",
      shortLabel: "阿里云 Qwen3",
      badge: "收费服务",
      badgeKind: "paid",
      disabled: true,
      desc: "此为收费服务，当前账号暂不支持"
    }
  ];
}

function formatStorageMb(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  return `${(n / (1024 * 1024)).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1)} MB`;
}

function formatStorageHuman(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n <= 0) return "0 KB";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRelativeActivity(isoStr = "") {
  if (!isoStr) return "已有云端记录";
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return "已有云端记录";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 90) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return "昨天";
  if (diffDay < 30) return `${diffDay} 天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function setSuperAdminSubViewOpen(open, { immediate = false } = {}) {
  const pane = document.querySelector("#settings-super-admin-pane");
  if (!pane) return;
  window.clearTimeout(superAdminPaneCloseTimer);
  superAdminPaneCloseTimer = 0;

  if (open && isCloudSignedIn() && accountEntitlements.isAdmin) {
    pane.hidden = false;
    pane.setAttribute("aria-hidden", "false");
    const body = pane.querySelector(".settings-sa-pane-body");
    if (body) body.scrollTop = 0;
    if (immediate) {
      pane.classList.add("is-open");
    } else {
      void pane.offsetWidth;
      pane.classList.add("is-open");
    }
    if (!adminStorageUsage && !adminStorageLoading) {
      void refreshAdminStorageUsage({ notifyOnWarn: false, silentError: true });
    }
    return;
  }

  pane.classList.remove("is-open");
  pane.setAttribute("aria-hidden", "true");
  if (immediate || pane.hidden) {
    pane.hidden = true;
    return;
  }
  superAdminPaneCloseTimer = window.setTimeout(() => {
    superAdminPaneCloseTimer = 0;
    if (!pane.classList.contains("is-open")) pane.hidden = true;
  }, 250);
}

function updateSettingsStorageAlertDot() {
  const btn = document.querySelector("#settings-button");
  if (!btn) return;
  const isAdmin = isCloudSignedIn() && Boolean(accountEntitlements.isAdmin);
  const pct = Number(adminStorageUsage?.usage_percent || 0);
  const warnAt = Number(adminStorageUsage?.warn_percent || 75);
  btn.classList.toggle("has-storage-warn", isAdmin && pct >= warnAt);
  btn.classList.toggle("has-storage-danger", isAdmin && pct >= 90);
}

function renderAdminStorageCard() {
  const labelEl = document.querySelector("#settings-admin-storage-label");
  const cardEl = document.querySelector("#settings-admin-storage-card");
  if (!labelEl || !cardEl) return;
  const showCard = isCloudSignedIn() && Boolean(accountEntitlements.isAdmin);
  labelEl.hidden = !showCard;
  cardEl.hidden = !showCard;
  updateSettingsStorageAlertDot();
  if (!showCard) {
    setSuperAdminSubViewOpen(false, { immediate: true });
    return;
  }

  const entryShield = document.querySelector("#settings-sa-entry-shield");
  const entryPill = document.querySelector("#settings-sa-entry-pill");
  const entryPillText = document.querySelector("#settings-sa-entry-pill-text");
  const entrySub = document.querySelector("#settings-sa-entry-sub");
  const entryBar = document.querySelector("#settings-sa-entry-bar");
  const entryBarFill = document.querySelector("#settings-sa-entry-bar-fill");
  const entryPct = document.querySelector("#settings-sa-entry-pct");

  const badgeEl = document.querySelector("#settings-storage-badge");
  const badgeTextEl = document.querySelector("#settings-storage-badge-text");
  const refreshBtn = document.querySelector("#settings-storage-refresh");
  const usedEl = document.querySelector("#settings-storage-used");
  const pctEl = document.querySelector("#settings-storage-pct");
  const barEl = document.querySelector("#settings-storage-bar");
  const fillEl = document.querySelector("#settings-storage-bar-fill");
  const alertEl = document.querySelector("#settings-storage-alert");
  const kpiRegEl = document.querySelector("#settings-sa-kpi-registered");
  const kpiUsedEl = document.querySelector("#settings-sa-kpi-used");
  const usersEl = document.querySelector("#settings-storage-users");

  if (refreshBtn) {
    refreshBtn.disabled = adminStorageLoading;
    refreshBtn.textContent = adminStorageLoading ? "刷新中…" : "刷新";
  }

  const u = adminStorageUsage;
  if (!u) {
    const loadingText = adminStorageLoading ? "检测中" : "待刷新";
    if (entryShield) entryShield.className = "settings-sa-shield";
    if (entryPill) entryPill.className = "settings-sa-pill";
    if (entryPillText) entryPillText.textContent = loadingText;
    if (entrySub) entrySub.textContent = adminStorageLoading ? "数据库额度预警 · 正在读取账号统计" : "数据库额度预警 · 点击进入查看明细";
    if (entryBarFill) { entryBarFill.className = "settings-storage-bar-fill"; entryBarFill.style.width = "0%"; }
    if (entryPct) { entryPct.className = "settings-sa-entry-pct"; entryPct.textContent = "--%"; }

    if (badgeEl) badgeEl.className = "settings-sa-pill";
    if (badgeTextEl) badgeTextEl.textContent = loadingText;
    if (usedEl) usedEl.innerHTML = `-- <small>/ 500 MB</small>`;
    if (pctEl) { pctEl.className = "settings-storage-pct"; pctEl.textContent = "--%"; }
    if (fillEl) { fillEl.className = "settings-storage-bar-fill"; fillEl.style.width = "0%"; }
    if (alertEl) alertEl.hidden = true;
    if (kpiRegEl) kpiRegEl.textContent = "--";
    if (kpiUsedEl) kpiUsedEl.textContent = "--";
    if (usersEl) {
      usersEl.innerHTML = `<div class="settings-sa-empty">${adminStorageLoading ? "正在读取云端账号统计…" : "点击右上角「刷新」加载账号使用明细"}</div>`;
    }
    return;
  }

  const dbBytes = Number(u.db_bytes || 0);
  const limitBytes = Number(u.limit_bytes || 524288000);
  const pct = Math.max(0, Math.min(100, Number(u.usage_percent) || 0));
  const warnAt = Number(u.warn_percent || 75);
  const level = pct >= 90 ? "danger" : (pct >= warnAt ? "warn" : "ok");
  const levelCls = level !== "ok" ? ` is-${level}` : "";
  const registeredCount = Number(u.total_users || 0);
  const activeCount = Number(u.active_users || 0);
  const widthPct = `${Math.max(pct > 0 ? 1.8 : 0, pct)}%`;

  // Outer Settings bottom entry card (clean, zero guardrail pills)
  if (entryShield) entryShield.className = `settings-sa-shield${levelCls}`;
  if (entryPill) entryPill.className = `settings-sa-pill${levelCls}`;
  if (entryPillText) entryPillText.textContent = level !== "ok" ? `预警 ${Math.round(pct)}%` : `正常 · ${formatStorageMb(dbBytes)}`;
  if (entrySub) entrySub.textContent = `数据库额度预警 · 已注册 ${registeredCount} / 已使用 ${activeCount}`;
  if (entryBar) entryBar.setAttribute("aria-valuenow", String(Math.round(pct)));
  if (entryBarFill) {
    entryBarFill.className = `settings-storage-bar-fill${levelCls}`;
    entryBarFill.style.width = widthPct;
  }
  if (entryPct) {
    entryPct.className = `settings-sa-entry-pct${levelCls}`;
    entryPct.textContent = `${pct.toFixed(1)}%`;
  }

  // Level-2 Console: Database Quota Card (clean, zero redundant sub-text)
  if (badgeEl) badgeEl.className = `settings-sa-pill${levelCls}`;
  if (badgeTextEl) badgeTextEl.textContent = level === "ok" ? "容量充裕" : "额度预警";
  if (usedEl) usedEl.innerHTML = `${esc(formatStorageMb(dbBytes))} <small>/ ${esc(formatStorageMb(limitBytes))}</small>`;
  if (pctEl) {
    pctEl.className = `settings-storage-pct${levelCls}`;
    pctEl.textContent = `${pct.toFixed(1)}%`;
  }
  if (barEl) barEl.setAttribute("aria-valuenow", String(Math.round(pct)));
  if (fillEl) {
    fillEl.className = `settings-storage-bar-fill${levelCls}`;
    fillEl.style.width = widthPct;
  }
  if (alertEl) {
    alertEl.hidden = level === "ok";
    alertEl.className = `settings-sa-action-guide${level === "danger" ? " is-danger" : ""}`;
  }

  // Level-2 Console: Account KPIs (已注册 + 已使用 only) & Usage List (Inverted Owner Row)
  if (kpiRegEl) kpiRegEl.textContent = String(registeredCount);
  if (kpiUsedEl) kpiUsedEl.textContent = String(activeCount);
  if (usersEl) {
    const ownerEmail = String(session?.user?.email || "").trim().toLowerCase();
    const list = (Array.isArray(u.top_users) ? u.top_users : [])
      .filter((item) => Number(item?.rows || 0) > 0)
      .sort((a, b) => {
        const aAdmin = Boolean(a?.is_admin) || (ownerEmail && String(a?.email || "").trim().toLowerCase() === ownerEmail);
        const bAdmin = Boolean(b?.is_admin) || (ownerEmail && String(b?.email || "").trim().toLowerCase() === ownerEmail);
        if (aAdmin !== bAdmin) return aAdmin ? -1 : 1;
        return Number(b?.payload_bytes || 0) - Number(a?.payload_bytes || 0);
      });
    if (!list.length) {
      usersEl.innerHTML = `<div class="settings-sa-empty">当前云端暂无已写入记录的账号</div>`;
    } else {
      usersEl.innerHTML = list.map((item) => {
        const email = String(item.email || "未知账号");
        const isRowAdmin = Boolean(item.is_admin) || (ownerEmail && email.trim().toLowerCase() === ownerEmail);
        const rowCls = isRowAdmin ? "settings-sa-acc-row is-admin-inverted" : "settings-sa-acc-row";
        const chipCls = isRowAdmin ? "is-admin" : "is-tester";
        const chipTxt = isRowAdmin ? "超管" : "内测";
        const activeLabel = formatRelativeActivity(item.last_active_at);
        return `
          <div class="${rowCls}">
            <div class="settings-sa-acc-left">
              <div class="settings-sa-acc-email">
                <span title="${esc(email)}">${esc(email)}</span>
                <span class="settings-sa-role-chip ${chipCls}">${chipTxt}</span>
              </div>
              <div class="settings-sa-acc-sub">最近状态：${esc(activeLabel)}</div>
            </div>
            <div class="settings-sa-acc-right">
              <b>${esc(formatStorageHuman(item.payload_bytes || 0))}</b>
              <small>${Number(item.rows || 0)} 条记录</small>
            </div>
          </div>`;
      }).join("");
    }
  }
}

async function refreshAdminStorageUsage({ notifyOnWarn = false, silentError = true } = {}) {
  if (!isCloudSignedIn() || !accountEntitlements.isAdmin || typeof cloud?.rpc !== "function") return null;
  const owner = session.user.id;
  if (adminStorageLoading) return adminStorageUsage;
  adminStorageLoading = true;
  renderAdminStorageCard();
  try {
    const { data, error } = await cloud.rpc("get_db_storage_usage");
    if (error) throw error;
    if (session?.user?.id !== owner) return null;
    adminStorageUsage = data || null;
    const pct = Number(adminStorageUsage?.usage_percent || 0);
    const warnAt = Number(adminStorageUsage?.warn_percent || 75);
    if (notifyOnWarn && pct >= warnAt && adminStorageAlertToastedForUser !== owner) {
      adminStorageAlertToastedForUser = owner;
      showToast(
        `数据库额度预警：已用 ${pct.toFixed(1)}%（${formatStorageMb(adminStorageUsage.db_bytes)} / ${formatStorageMb(adminStorageUsage.limit_bytes)}）`,
        { actionLabel: "查看", duration: 5000, onAction: () => openSettingsModal({ openSuperAdmin: true }) }
      );
    }
    return adminStorageUsage;
  } catch {
    if (!silentError) showToast("无法获取数据库容量，请确认已在 Supabase 执行最新 schema.sql");
    return null;
  } finally {
    adminStorageLoading = false;
    renderAdminStorageCard();
  }
}

async function refreshAccountEntitlements() {
  if (!isCloudSignedIn()) {
    resetAccountEntitlements();
    syncSettingsVoiceUi();
    renderAdminStorageCard();
    return accountEntitlements;
  }
  const owner = session.user.id;
  const accessToken = session.access_token || "";

  const rpcTask = (typeof cloud?.rpc === "function")
    ? Promise.resolve(cloud.rpc("get_account_entitlements")).catch(() => ({ data: null, error: true }))
    : Promise.resolve({ data: null, error: true });

  const voiceProbeTask = (SUPABASE_URL && accessToken)
    ? (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, 5000);
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/json" };
        if (SUPABASE_PUBLISHABLE_KEY) headers.apikey = SUPABASE_PUBLISHABLE_KEY;
        const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/transcribe`, {
          method: "GET",
          headers,
          signal: ctrl.signal
        });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })()
    : Promise.resolve(null);

  const [rpcRes, voiceProbe] = await Promise.all([rpcTask, voiceProbeTask]);
  if (session?.user?.id !== owner) return accountEntitlements;

  const rpcData = (!rpcRes?.error && rpcRes?.data && typeof rpcRes.data === "object") ? rpcRes.data : null;
  const isAdmin = Boolean(rpcData?.is_admin);
  const canUploadMedia = rpcData ? Boolean(rpcData.can_upload_media) : false;
  const canUsePaidVoice = Boolean(rpcData?.can_use_paid_voice) || Boolean(voiceProbe?.canUsePaidVoice);
  const freeVoiceConfigured = voiceProbe && typeof voiceProbe.freeConfigured === "boolean"
    ? voiceProbe.freeConfigured
    : (voiceProbe?.configured && typeof voiceProbe.configured.siliconflow === "boolean" ? voiceProbe.configured.siliconflow : null);

  accountEntitlements = {
    loaded: true,
    isAdmin,
    canUploadMedia,
    canUsePaidVoice,
    freeVoiceConfigured,
    maxEntryBytes: rpcData?.max_entry_bytes ?? (isAdmin ? null : 524288)
  };

  syncSettingsVoiceUi();
  syncSettingsAiUi();
  renderAdminStorageCard();
  if (isAdmin) {
    void refreshAdminStorageUsage({ notifyOnWarn: true, silentError: true });
  }
  return accountEntitlements;
}

const SETTINGS_VOICE_PRESET_OPTIONS = [
  { value: "aliyun", label: "阿里云百炼 Qwen3-ASR-Flash", shortLabel: "阿里云 Qwen3", badge: "推荐", badgeKind: "rec", desc: "DashScope 兼容接口 · 仅需填写 API Key" },
  { value: "doubao", label: "火山引擎 · 豆包录音文件识别极速版", shortLabel: "豆包极速版", desc: "支持新版单 API Key 或旧版 AppID + Token" },
  { value: "siliconflow_tele", label: "硅基流动 TeleSpeechASR", shortLabel: "TeleSpeech 免费", badge: "免费", badgeKind: "free", desc: "中文效果较稳 · 免费额度高" },
  { value: "siliconflow", label: "硅基流动 SenseVoiceSmall", shortLabel: "SenseVoice 免费", badge: "免费", badgeKind: "free", desc: "轻量快速 · 免费额度高" },
  { value: "groq", label: "Groq Whisper Large V3 Turbo", shortLabel: "Groq Whisper", desc: "高速国际节点 · 中英混说流畅" },
  { value: "custom", label: "自定义 OpenAI 兼容接口", shortLabel: "自定义接口", desc: "自填接口地址、模型名称与 API Key" }
];

function syncSettingsVoiceUi() {
  const cfg = readVoiceAsrConfig();
  const modeEl = document.querySelector("#settings-voice-mode");
  const cloudBox = document.querySelector("#settings-voice-cloud-box");
  const cloudProviderEl = document.querySelector("#settings-voice-cloud-provider");
  const cloudProviderLabel = document.querySelector("#settings-voice-cloud-provider-label");
  const cloudProviderDesc = document.querySelector("#settings-voice-cloud-provider-desc");
  const cloudHotwordsHint = document.querySelector("#settings-voice-cloud-hotwords-hint");
  const cloudHotwordsEl = document.querySelector("#settings-voice-cloud-hotwords");
  const directBox = document.querySelector("#settings-voice-direct-box");
  const presetEl = document.querySelector("#settings-voice-preset");
  const presetLabelEl = document.querySelector("#settings-voice-preset-label");
  const urlEl = document.querySelector("#settings-voice-url");
  const modelEl = document.querySelector("#settings-voice-model");
  const appIdEl = document.querySelector("#settings-voice-appid");
  const keyEl = document.querySelector("#settings-voice-key");
  const directHotwordsEl = document.querySelector("#settings-voice-direct-hotwords");
  const statusEl = document.querySelector("#settings-voice-status");
  const signedIn = isCloudSignedIn();
  const paidAllowed = canUsePaidCloudVoice();
  const cloudOptions = getSettingsVoiceCloudOptions();
  const rawProvider = cfg.cloudProvider || "auto";
  const displayProvider = (signedIn && !paidAllowed && isPaidVoiceCloudProvider(rawProvider)) ? "auto" : rawProvider;

  if (modeEl) modeEl.value = cfg.mode;
  document.querySelectorAll("#settings-voice-mode-seg [data-voice-mode-tab]").forEach((btn) => {
    const active = btn.dataset.voiceModeTab === cfg.mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (cloudBox) cloudBox.hidden = cfg.mode !== "cloud";
  if (cloudProviderEl) cloudProviderEl.value = displayProvider;
  if (cloudProviderLabel) {
    const found = cloudOptions.find((item) => item.value === displayProvider);
    cloudProviderLabel.textContent = found?.shortLabel || VOICE_CLOUD_PROVIDERS[displayProvider]?.label || "自动选择";
  }
  if (cloudProviderDesc) {
    cloudProviderDesc.textContent = (signedIn && !paidAllowed)
      ? "当前账号可使用免费语音模型（付费引擎暂不支持）"
      : "可在阿里云与豆包之间随时一键切换";
  }
  if (cloudHotwordsHint) {
    cloudHotwordsHint.textContent = (signedIn && !paidAllowed)
      ? "逗号分隔 · 切换「本机直连」填自有 Key 时亦生效"
      : "逗号分隔 · 阿里云与豆包均支持纠偏";
  }
  if (cloudHotwordsEl) cloudHotwordsEl.value = cfg.hotwords || "";
  if (directBox) directBox.hidden = cfg.mode !== "direct";
  if (presetEl) presetEl.value = cfg.preset;
  if (presetLabelEl) {
    const foundPreset = SETTINGS_VOICE_PRESET_OPTIONS.find((item) => item.value === cfg.preset);
    presetLabelEl.textContent = foundPreset?.shortLabel || VOICE_ASR_PRESETS[cfg.preset]?.label || "自定义接口";
  }
  applyVoicePresetFieldMeta(cfg.preset);
  if (urlEl) urlEl.value = cfg.apiUrl;
  if (modelEl) modelEl.value = cfg.model;
  if (appIdEl) appIdEl.value = cfg.appId || "";
  if (keyEl) keyEl.value = cfg.apiKey;
  if (directHotwordsEl) directHotwordsEl.value = cfg.hotwords || "";
  if (statusEl) {
    if (cfg.mode === "direct") {
      const presetLabel = VOICE_ASR_PRESETS[cfg.preset]?.label || cfg.model || "自定义接口";
      statusEl.textContent = cfg.apiUrl && cfg.apiKey
        ? `已配置本机直连（${presetLabel}），长按小记/待办 ＋ 即可说话`
        : "请选择服务预设并填写本机 API Key（仅存本机，不上传云端）";
    } else if (!signedIn) {
      statusEl.textContent = "云端模式需先登录账号，或切换为「本机直连」填写自己的 API Key";
    } else if (!paidAllowed) {
      if (accountEntitlements.freeVoiceConfigured === false) {
        statusEl.textContent = "付费 AI 语音为收费服务，当前账号暂不支持；可切换「本机直连」填写自己的 API Key";
      } else {
        statusEl.textContent = "当前账号已启用免费云端语音（硅基流动），付费引擎暂不支持；长按小记/待办 ＋ 即可说话";
      }
    } else {
      const providerLabel = VOICE_CLOUD_PROVIDERS[displayProvider]?.label || "自动选择";
      statusEl.textContent = `云端已就绪（${providerLabel}），长按小记/待办 ＋ 即可说话`;
    }
  }
}

function updatePreviewLabel() {
  document.querySelector("#settings-preview-label").textContent = PREVIEW_MODES.find(item => item.value === previewMode()).label;
}
document.querySelector("#settings-preview")?.addEventListener("click", () => {
  openSelectSheet({
    title: "网页预览",
    subtitle: "仅在本机生效。获取预览会把网址发送给 Iframely，图片可能从外站加载。无法识别所有私密链接。",
    value: previewMode(), options: PREVIEW_MODES,
    onSelect(mode) {
      if (!setPreviewMode(mode)) showToast("预览设置保存失败，请检查本机存储");
      updatePreviewLabel();
    }
  });
});
function openSettingsModal({ openSuperAdmin = false } = {}) {
  updatePreviewLabel();
  const androidInfo = getAndroidBridgeInfo();
  const versionInfoEl = document.querySelector("#settings-version-info");
  versionInfoEl.textContent = androidInfo?.versionName
    ? `当前网页版本：${APP_WEB_VERSION} · 更新时间：${APP_WEB_UPDATED_AT} · 安卓外壳 v${androidInfo.versionName}`
    : `当前网页版本：${APP_WEB_VERSION} · 更新时间：${APP_WEB_UPDATED_AT}`;
  syncDefaultViewUI();
  document.querySelector("#settings-sync-now").disabled = !(cloud && session);
  document.querySelector("#settings-update-box").hidden = true;
  syncSettingsVoiceUi();
  syncSettingsAiUi();
  renderAdminStorageCard();
  setSuperAdminSubViewOpen(Boolean(openSuperAdmin), { immediate: true });
  if (isCloudSignedIn()) {
    if (!accountEntitlements.loaded) {
      void refreshAccountEntitlements();
    } else if (accountEntitlements.isAdmin && !adminStorageUsage) {
      void refreshAdminStorageUsage({ notifyOnWarn: false, silentError: true });
    }
  }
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
document.querySelector("#settings-default-view")?.addEventListener("change", (event) => {
  setDefaultInitialView(event.target.value);
});
document.querySelector("#settings-default-view-btn")?.addEventListener("click", () => {
  const activeViews = getActiveBottomNavViews();
  const currentDefault = getDefaultInitialView();
  openSelectSheet({
    title: "启动默认页面",
    subtitle: activeViews.length ? "仅可选择当前底部导航栏中已启用的模块" : "打开天资时优先进入的模块",
    value: currentDefault,
    options: MOBILE_BOTTOM_NAV_ALL_VIEWS.map((view) => {
      const available = !activeViews.length || activeViews.includes(view);
      return {
        value: view,
        label: names[view] || view,
        iconSvg: MOBILE_NAV_SVG_ICONS[view] || "",
        disabled: !available,
        desc: available ? "" : "未在当前底部导航栏中"
      };
    }),
    onSelect: (val) => setDefaultInitialView(val)
  });
});
document.querySelector("#settings-voice-mode-seg")?.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-voice-mode-tab]");
  if (!tab) return;
  const mode = tab.dataset.voiceModeTab === "direct" ? "direct" : "cloud";
  const cfg = readVoiceAsrConfig();
  if (cfg.mode === mode) return;
  saveVoiceAsrConfig({ ...cfg, mode });
  syncSettingsVoiceUi();
  showToast(mode === "cloud" ? "已切换为云端语音服务" : "已切换为本机直连模式");
});
document.querySelector("#settings-voice-mode")?.addEventListener("change", (event) => {
  const mode = event.target.value === "direct" ? "direct" : "cloud";
  const cfg = readVoiceAsrConfig();
  saveVoiceAsrConfig({ ...cfg, mode });
  syncSettingsVoiceUi();
  if (mode === "cloud") showToast("已切换为云端语音服务");
});
document.querySelector("#settings-open-super-admin")?.addEventListener("click", () => {
  setSuperAdminSubViewOpen(true);
});
document.querySelector("#settings-sa-back")?.addEventListener("click", () => {
  setSuperAdminSubViewOpen(false);
});
document.querySelector("#settings-storage-refresh")?.addEventListener("click", () => {
  void refreshAdminStorageUsage({ notifyOnWarn: false, silentError: false });
});
document.querySelector("#settings-voice-cloud-provider-btn")?.addEventListener("click", () => {
  const cfg = readVoiceAsrConfig();
  const paidAllowed = canUsePaidCloudVoice();
  const options = getSettingsVoiceCloudOptions();
  const currentVal = (isCloudSignedIn() && !paidAllowed && isPaidVoiceCloudProvider(cfg.cloudProvider))
    ? "auto"
    : (cfg.cloudProvider || "auto");
  openSelectSheet({
    title: "云端识别引擎",
    subtitle: (isCloudSignedIn() && !paidAllowed)
      ? "免费语音模型已开放；豆包与阿里云为收费服务，当前账号暂不支持"
      : "可在阿里云百炼与火山豆包之间随时一键切换",
    value: currentVal,
    options,
    onSelect: (cloudProvider) => {
      if (isCloudSignedIn() && !paidAllowed && isPaidVoiceCloudProvider(cloudProvider)) {
        showToast("此为收费语音识别服务，当前账号暂不支持");
        return;
      }
      const latest = readVoiceAsrConfig();
      saveVoiceAsrConfig({ ...latest, cloudProvider });
      syncSettingsVoiceUi();
      const found = options.find((item) => item.value === cloudProvider);
      const label = found?.label || VOICE_CLOUD_PROVIDERS[cloudProvider]?.label || cloudProvider;
      showToast(`已切换云端语音引擎：${label}`);
    }
  });
});
document.querySelector("#settings-voice-cloud-provider")?.addEventListener("change", (event) => {
  const cloudProvider = event.target.value;
  if (isCloudSignedIn() && !canUsePaidCloudVoice() && isPaidVoiceCloudProvider(cloudProvider)) {
    syncSettingsVoiceUi();
    showToast("此为收费语音识别服务，当前账号暂不支持");
    return;
  }
  const cfg = readVoiceAsrConfig();
  saveVoiceAsrConfig({ ...cfg, cloudProvider });
  syncSettingsVoiceUi();
  const label = VOICE_CLOUD_PROVIDERS[cloudProvider]?.label || cloudProvider;
  showToast(`已切换云端语音引擎：${label}`);
});
document.querySelector("#settings-voice-cloud-hotwords")?.addEventListener("change", (event) => {
  const hotwords = (event.target.value || "").trim();
  const cfg = readVoiceAsrConfig();
  saveVoiceAsrConfig({ ...cfg, hotwords });
  const directHotwordsEl = document.querySelector("#settings-voice-direct-hotwords");
  if (directHotwordsEl) directHotwordsEl.value = hotwords;
  showToast(hotwords ? "已保存常用语音热词" : "已清空语音热词");
});
function applySelectedVoicePreset(preset) {
  const cfg = readVoiceAsrConfig();
  const profile = getVoicePresetProfile(cfg, preset);
  const presetEl = document.querySelector("#settings-voice-preset");
  const presetLabelEl = document.querySelector("#settings-voice-preset-label");
  const urlEl = document.querySelector("#settings-voice-url");
  const modelEl = document.querySelector("#settings-voice-model");
  const appIdEl = document.querySelector("#settings-voice-appid");
  const keyEl = document.querySelector("#settings-voice-key");
  if (presetEl) presetEl.value = preset;
  if (presetLabelEl) {
    const foundPreset = SETTINGS_VOICE_PRESET_OPTIONS.find((item) => item.value === preset);
    presetLabelEl.textContent = foundPreset?.shortLabel || VOICE_ASR_PRESETS[preset]?.label || "自定义接口";
  }
  applyVoicePresetFieldMeta(preset);
  if (urlEl) urlEl.value = profile.apiUrl;
  if (modelEl) modelEl.value = profile.model;
  if (appIdEl) appIdEl.value = profile.appId;
  if (keyEl) keyEl.value = profile.apiKey;
}
document.querySelector("#settings-voice-preset-btn")?.addEventListener("click", () => {
  const currentPreset = document.querySelector("#settings-voice-preset")?.value || readVoiceAsrConfig().preset || "aliyun";
  openSelectSheet({
    title: "选择服务预设",
    subtitle: "各预设的接口地址与 API Key 独立保存，切换互不覆盖",
    value: currentPreset,
    options: SETTINGS_VOICE_PRESET_OPTIONS,
    onSelect: (preset) => applySelectedVoicePreset(preset)
  });
});
document.querySelector("#settings-voice-preset")?.addEventListener("change", (event) => {
  applySelectedVoicePreset(event.target.value);
});
document.querySelector("#settings-voice-save")?.addEventListener("click", () => {
  const mode = document.querySelector("#settings-voice-mode")?.value === "direct" ? "direct" : "cloud";
  const preset = document.querySelector("#settings-voice-preset")?.value || "aliyun";
  const apiUrl = (document.querySelector("#settings-voice-url")?.value || "").trim();
  const model = (document.querySelector("#settings-voice-model")?.value || "").trim();
  const appId = (document.querySelector("#settings-voice-appid")?.value || "").trim();
  const apiKey = (document.querySelector("#settings-voice-key")?.value || "").trim();
  const hotwords = (document.querySelector("#settings-voice-direct-hotwords")?.value || "").trim();
  if (mode === "direct" && (!apiUrl || !apiKey)) {
    showToast("请填写完整的接口地址和 API Key");
    return;
  }
  saveVoiceAsrConfig({ mode, preset, apiUrl, model, appId, apiKey, hotwords });
  syncSettingsVoiceUi();
  showToast("语音识别设置已保存（仅存本机）");
});

function getSettingsAiCloudOptions() {
  const paidAllowed = !isCloudSignedIn() || canUsePaidCloudVoice();
  return Object.values(AI_CLOUD_PROVIDERS).map((item) => {
    const blocked = !paidAllowed && item.paid;
    return {
      value: item.id,
      label: item.label,
      shortLabel: item.shortLabel,
      badge: blocked ? "收费服务" : (item.badge || ""),
      badgeKind: blocked ? "paid" : (item.badgeKind || ""),
      disabled: blocked,
      desc: blocked ? "当前账号暂不支持付费引擎，可选免费模型或本机直连" : item.desc
    };
  });
}

function syncSettingsAiUi() {
  const cfg = readAiOrganizeConfig();
  const signedIn = isCloudSignedIn();
  const paidAllowed = canUsePaidCloudVoice();
  const cloudBox = document.querySelector("#settings-ai-cloud-box");
  const directBox = document.querySelector("#settings-ai-direct-box");
  const statusEl = document.querySelector("#settings-ai-status");
  const cloudLabelEl = document.querySelector("#settings-ai-cloud-provider-label");
  const presetLabelEl = document.querySelector("#settings-ai-preset-label");
  const urlEl = document.querySelector("#settings-ai-url");
  const modelEl = document.querySelector("#settings-ai-model");
  const keyEl = document.querySelector("#settings-ai-key");

  document.querySelectorAll("#settings-ai-mode-seg [data-ai-mode-tab]").forEach((btn) => {
    const active = btn.dataset.aiModeTab === cfg.mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (cloudBox) cloudBox.hidden = cfg.mode !== "cloud";
  if (directBox) directBox.hidden = cfg.mode !== "direct";

  const displayCloud = (signedIn && !paidAllowed && isPaidAiCloudProvider(cfg.cloudProvider)) ? "auto" : cfg.cloudProvider;
  if (cloudLabelEl) {
    cloudLabelEl.textContent = AI_CLOUD_PROVIDERS[displayCloud]?.shortLabel || "自动选择";
  }
  const presetMeta = AI_DIRECT_PRESETS[cfg.preset] || AI_DIRECT_PRESETS.aliyun_flash;
  if (presetLabelEl) presetLabelEl.textContent = presetMeta.shortLabel || presetMeta.label;
  if (urlEl) {
    urlEl.placeholder = presetMeta.apiUrl || "https://...";
    urlEl.value = cfg.apiUrl || "";
  }
  if (modelEl) {
    modelEl.placeholder = presetMeta.model || "模型名称";
    modelEl.value = cfg.model || "";
  }
  if (keyEl) {
    keyEl.placeholder = presetMeta.keyPlaceholder || "粘贴你的 API Key";
    keyEl.value = cfg.apiKey || "";
  }
  if (statusEl) {
    if (cfg.mode === "direct") {
      statusEl.textContent = cfg.apiUrl && cfg.apiKey
        ? `已配置本机直连（${presetMeta.shortLabel}），点新建页「✦ AI 整理」即可用`
        : "请选择服务预设并填写本机 API Key（仅存本机，不上传云端）";
    } else if (!signedIn) {
      statusEl.textContent = "云端模式需先登录账号，或切换「本机直连」填写自己的密钥";
    } else {
      const pName = AI_CLOUD_PROVIDERS[displayCloud]?.shortLabel || "自动选择";
      statusEl.textContent = `云端已就绪（${pName}），自动复用已配置的阿里云 / 硅基密钥`;
    }
  }

  const syncSwitch = (btnId, swId, on) => {
    const b = document.querySelector(btnId);
    const s = document.querySelector(swId);
    if (b) b.setAttribute("aria-checked", on ? "true" : "false");
    if (s) s.classList.toggle("is-on", Boolean(on));
  };
  syncSwitch("#settings-ai-voice-auto-btn", "#settings-ai-voice-auto-sw", cfg.voiceAutoOrganize);
  syncSwitch("#settings-ai-keep-raw-btn", "#settings-ai-keep-raw-sw", cfg.keepRawInTodoNote);
  syncSwitch("#settings-ai-local-fast-btn", "#settings-ai-local-fast-sw", cfg.localFastSimpleDate);
}

document.querySelector("#settings-ai-mode-seg")?.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-ai-mode-tab]");
  if (!tab) return;
  const mode = tab.dataset.aiModeTab === "direct" ? "direct" : "cloud";
  const cfg = readAiOrganizeConfig();
  if (cfg.mode === mode) return;
  saveAiOrganizeConfig({ ...cfg, mode });
  syncSettingsAiUi();
  showToast(mode === "cloud" ? "AI 整理已切换为云端服务" : "AI 整理已切换为本机直连");
});

document.querySelector("#settings-ai-cloud-provider-btn")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  const options = getSettingsAiCloudOptions();
  openSelectSheet({
    title: "云端 AI 整理引擎",
    subtitle: "推荐阿里云通义极速（可复用现有语音密钥），也支持豆包、DeepSeek 与免费模型",
    value: cfg.cloudProvider || "auto",
    options,
    onSelect: (cloudProvider) => {
      const latest = readAiOrganizeConfig();
      saveAiOrganizeConfig({ ...latest, cloudProvider });
      syncSettingsAiUi();
      showToast(`已切换 AI 引擎：${AI_CLOUD_PROVIDERS[cloudProvider]?.shortLabel || cloudProvider}`);
    }
  });
});

document.querySelector("#settings-ai-preset-btn")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  const options = Object.values(AI_DIRECT_PRESETS).map((p) => ({
    value: p.id,
    label: p.label,
    shortLabel: p.shortLabel,
    badge: p.badge || "",
    badgeKind: p.badgeKind || "",
    desc: p.desc
  }));
  openSelectSheet({
    title: "选择直连 AI 服务预设",
    subtitle: "各家密钥按预设独立保存在当前设备，切换互不覆盖",
    value: cfg.preset || "aliyun_flash",
    options,
    onSelect: (preset) => {
      const latest = readAiOrganizeConfig();
      const profile = getAiPresetProfile(latest, preset);
      saveAiOrganizeConfig({ ...latest, preset, apiUrl: profile.apiUrl, model: profile.model, apiKey: profile.apiKey });
      syncSettingsAiUi();
    }
  });
});

document.querySelector("#settings-ai-save")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  const apiUrl = (document.querySelector("#settings-ai-url")?.value || "").trim();
  const model = (document.querySelector("#settings-ai-model")?.value || "").trim();
  const apiKey = (document.querySelector("#settings-ai-key")?.value || "").trim();
  if (!apiUrl || !model || !apiKey) {
    showToast("请填写完整的接口地址、模型名称和 API Key");
    return;
  }
  saveAiOrganizeConfig({ ...cfg, mode: "direct", apiUrl, model, apiKey });
  syncSettingsAiUi();
  showToast("AI 整理直连设置已保存（仅存本机）");
});

document.querySelector("#settings-ai-voice-auto-btn")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  saveAiOrganizeConfig({ ...cfg, voiceAutoOrganize: !cfg.voiceAutoOrganize });
  syncSettingsAiUi();
});
document.querySelector("#settings-ai-keep-raw-btn")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  saveAiOrganizeConfig({ ...cfg, keepRawInTodoNote: !cfg.keepRawInTodoNote });
  syncSettingsAiUi();
});
document.querySelector("#settings-ai-local-fast-btn")?.addEventListener("click", () => {
  const cfg = readAiOrganizeConfig();
  saveAiOrganizeConfig({ ...cfg, localFastSimpleDate: !cfg.localFastSimpleDate });
  syncSettingsAiUi();
});
document.querySelector("#settings-sync-now").addEventListener("click", async () => {
  if (!cloud || !session) { showToast("请先登录云端账号"); return; }
  flushKnowledgeSaves();
  const ok = await syncCloudEntries({ includeTags: true });
  showToast(!ok ? "云端同步失败，已保留本机内容" : storageFailures.size ? "本机缓存写入失败，请先导出"
    : pendingRecordCount() ? `还有 ${pendingRecordCount()} 条记录待同步` : "云端数据已同步");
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
    const confirmed = await showConfirmDialog({
      title: "刷新本地缓存",
      desc: "清理本地缓存后将立即从云端重新拉取数据，确定继续吗？",
      confirmText: "确认刷新"
    });
    if (!confirmed) return;
    flushKnowledgeSaves();
    if (pendingRecordCount() || storageFailures.size) {
      showToast("本机仍有未保存或未同步内容，请先处理");
      return;
    }
    const ok = await syncCloudEntries({ includeTags: true });
    showToast(ok && !storageFailures.size ? "本地缓存已刷新" : "未能完整刷新，已保留原缓存");
    return;
  }
  const confirmedLocal = await showConfirmDialog({
    title: "清理本地缓存",
    desc: "当前处于本机保存模式，清理缓存将移除本机所有记录。建议先导出 JSON 备份，确定继续吗？",
    confirmText: "确认清理",
    danger: true
  });
  if (!confirmedLocal) return;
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

function ensureNoteTagsRegistered(tags = []) {
  const incoming = (tags || []).map((t) => String(t || "").trim()).filter(Boolean);
  if (!incoming.length) return;
  const missing = incoming.filter((t) => !noteTags.includes(t));
  if (!missing.length) return;
  noteTags = normalizeNoteTags([...noteTags, ...missing]);
  persistNoteTagsLocal();
  void saveNoteTagsRemote();
}

async function saveDailyNote(rawText, tags = [], targetYmd = "", timeStr = "") {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;
  const finalTags = (tags || []).length ? [...new Set(tags.map((t) => String(t || "").trim()).filter(Boolean))] : [DEFAULT_NOTE_TAG];
  ensureNoteTagsRegistered(finalTags);
  const cleanHtml = sanitizeNoteHtml(esc(trimmed).replace(/\n/g, "<br>"));
  const now = new Date();
  let createdIso = now.toISOString();
  if (targetYmd) {
    const todayYmd = dateKey(now);
    if (targetYmd !== todayYmd || timeStr) {
      const [y, m, d] = targetYmd.split("-").map(Number);
      const [hh, mm] = (timeStr || `${now.getHours()}:${now.getMinutes()}`).split(":").map(Number);
      const dt = new Date(y, (m || 1) - 1, d || 1, Number.isFinite(hh) ? hh : 12, Number.isFinite(mm) ? mm : 0, 0, 0);
      if (!Number.isNaN(dt.getTime())) createdIso = dt.toISOString();
    }
  }
  const updatedIso = now.toISOString();
  const entry = {
    id: crypto.randomUUID(),
    kind: "notes",
    title: makeNoteTitle(cleanHtml, createdIso),
    content: cleanHtml,
    tags: finalTags,
    data: { richText: true, history: buildNoteHistory(null, cleanHtml, finalTags, updatedIso, "create") },
    createdAt: createdIso,
    updatedAt: updatedIso
  };
  entries.unshift(entry);
  persistLocal();
  void saveRemote(entry);
  return entry;
}

setDailyContext({
  getEntries: () => entries,
  setEntries: (next) => { entries = next; },
  persistLocal,
  saveRemote,
  render,
  showToast,
  showModal,
  closeModal,
  jumpToNoteById,
  saveDailyNote,
  notePlainText,
  dateKey,
  esc
});

setKnowledgeContext({
  getEntries: () => entries,
  setEntries: (next) => { entries = next; },
  getSearchQuery: () => searchQuery,
  clearSearchQuery: () => {
    searchQuery = "";
    const globalSearchInput = document.querySelector("#global-search");
    if (globalSearchInput) globalSearchInput.value = "";
    rearmGlobalSearchGuard();
  },
  exportBackupFile,
  showConfirmDialog,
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
  setView,
  getNoteSourceMeta,
  openNoteSourcePreview,
  getLinkedNotesForKnowledgeDoc,
  noteToKnowledgeBlocks,
  copyNoteSourceById,
  jumpToNoteById,
  openSelectSheet,
  enhanceNativeSelect,
  canUploadLocalMedia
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

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && closeNoteTagAllDrawerIfOpen()) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

function handleAppBack() {
  if (closeNoteTagAllDrawerIfOpen()) {
    return true;
  }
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
  if (currentView === "todos" && todoMultiSelect) {
    setTodoMultiSelect(false);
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
document.body.classList.toggle("todos-view", currentView === "todos");
updateTodoHeaderChrome();
document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === currentView));
document.querySelector("#crumb-current").textContent = names[currentView];
authUi(); if (localStorage.getItem(MODE_KEY) !== "cloud") { purgeExpiredTrashedTodos(); void recoverInterruptedNoteDrafts(); } render(); syncBrowserBackGuard(); checkTodoReminders(); window.setInterval(checkTodoReminders, 60_000); connectCloud();
