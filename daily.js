// 日常模块（Daily）：小记标签自动汇总 + 周焦点色块视图 + 单行破界四联卡 + 统一点击看关联小记 + 安卓按需应用时长桥接

const DAILY_PREFS_KEY = "tianzi.daily-prefs.v1";
const DAILY_MODULES_KEY = "tianzi.daily-modules.v1";
const DAILY_ANDROID_PKGS_KEY = "tianzi.daily-android-ent-pkgs.v1";
const DAILY_ANDROID_CACHE_KEY = "tianzi.daily-android-usage-cache.v1";

const DAILY_CORE_TAGS = ["体重", "睡眠", "步数", "喝水", "专注", "咖啡", "奶茶", "娱乐"];

const DAILY_METRIC_TAGS = {
  weight: ["体重"],
  sleep: ["睡眠"],
  steps: ["步数", "走路", "运动"],
  screen: ["娱乐", "手机娱乐", "屏幕时间"],
  water: ["喝水", "饮水"],
  study: ["专注", "学习"],
  coffee: ["咖啡", "奶茶", "饮品"]
};

const DEFAULT_MODULES = [
  { id: "kpi", name: "顶部四联概览", desc: "体重 · 睡眠 · 步数 · 专注", visible: true },
  { id: "body", name: "身体与作息", desc: "体重上下限区间图 · 睡眠作息条", visible: true },
  { id: "activity", name: "活动与专注娱乐", desc: "走路步数 · 手机娱乐 · 专注 · 喝水", visible: true },
  { id: "coffee", name: "咖啡与奶茶时刻", desc: "饮用时间标尺与杯数", visible: true },
  { id: "timeline", name: "今日节律时间轴", desc: "按时刻串联全天节奏（默认靠后）", visible: true },
  { id: "notes", name: "今日日常小记", desc: "自动同步到日常的原小记与快捷入口", visible: true }
];

const DEFAULT_ANDROID_ENT_PKGS = [
  "com.ss.android.ugc.aweme",
  "com.ss.android.ugc.aweme.lite",
  "com.smile.gifmaker",
  "com.kuaishou.nebula",
  "tv.danmaku.bili",
  "com.xingin.xhs",
  "com.tencent.tmgp.sgame",
  "com.tencent.tmgp.pubgmhd",
  "com.miHoYo.Yuanshen",
  "com.miHoYo.hkrpg",
  "com.tencent.jkchess"
];

const FALLBACK_ANDROID_CATALOG = [
  { packageName: "com.ss.android.ugc.aweme", name: "抖音", category: "短视频", categoryKey: "video", minutes: 0 },
  { packageName: "com.smile.gifmaker", name: "快手", category: "短视频", categoryKey: "video", minutes: 0 },
  { packageName: "tv.danmaku.bili", name: "哔哩哔哩", category: "短视频", categoryKey: "video", minutes: 0 },
  { packageName: "com.xingin.xhs", name: "小红书", category: "社交影音", categoryKey: "social", minutes: 0 },
  { packageName: "com.tencent.tmgp.sgame", name: "王者荣耀", category: "游戏", categoryKey: "game", minutes: 0 },
  { packageName: "com.tencent.tmgp.pubgmhd", name: "和平精英", category: "游戏", categoryKey: "game", minutes: 0 },
  { packageName: "com.miHoYo.Yuanshen", name: "原神", category: "游戏", categoryKey: "game", minutes: 0 },
  { packageName: "com.tencent.jkchess", name: "金铲铲之战", category: "游戏", categoryKey: "game", minutes: 0 },
  { packageName: "com.sina.weibo", name: "微博", category: "社交影音", categoryKey: "social", minutes: 0 },
  { packageName: "com.zhihu.android", name: "知乎", category: "社交影音", categoryKey: "social", minutes: 0 }
];

const ICONS = {
  weight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M8.2 12a4.3 4.3 0 0 1 7.6 0"/><path d="m12 12 1.8-2.4"/></svg>`,
  sleep: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z"/></svg>`,
  steps: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 14.5c-1.8 0-3-1.4-2.7-3.4.3-2 1.6-4.6 3.2-4.6s2.5 2.4 2.3 4.7c-.2 2.1-1.3 3.3-2.8 3.3Z"/><path d="M16.5 18.5c-1.8 0-3-1.4-2.7-3.4.3-2 1.6-4.6 3.2-4.6s2.5 2.4 2.3 4.7c-.2 2.1-1.3 3.3-2.8 3.3Z"/></svg>`,
  screen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.6"/><path d="M10.5 17.5h3"/></svg>`,
  water: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.4C9 7.8 6.3 10.9 6.3 14.3a5.7 5.7 0 0 0 11.4 0c0-3.4-2.7-6.5-5.7-10.9Z"/></svg>`,
  study: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18.5V6.2A2.2 2.2 0 0 1 6.2 4h11.6A2.2 2.2 0 0 1 20 6.2v12.3"/><path d="M4 18.5a2 2 0 0 1 2-2h14"/><path d="M8.5 8.5h7M8.5 12h4.5"/></svg>`,
  coffee: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h10.5v5.8a4.2 4.2 0 0 1-4.2 4.2H9.2A4.2 4.2 0 0 1 5 14.8V9Z"/><path d="M15.5 10.5h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 5.2c0 1 .8 1.2.8 2.2M12 4.8c0 1 .8 1.2.8 2.2"/></svg>`
};

let ctx = null;

function readJsonLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function loadPrefs() {
  const saved = readJsonLocal(DAILY_PREFS_KEY, {});
  return {
    weightUnit: saved?.weightUnit === "jin" ? "jin" : "kg",
    weightMode: ["range", "morning", "avg", "morningOnly"].includes(saved?.weightMode) ? saved.weightMode : "range",
    kpiDiff: saved?.kpiDiff === false ? false : true,
    caffeineLink: Boolean(saved?.caffeineLink),
    stepsGoal: Number(saved?.stepsGoal) > 0 ? Number(saved.stepsGoal) : 8000,
    waterGoalMl: Number(saved?.waterGoalMl) > 0 ? Number(saved.waterGoalMl) : 2000,
    studyGoalMin: Number(saved?.studyGoalMin) > 0 ? Number(saved.studyGoalMin) : 180,
    screenBudgetMin: Number(saved?.screenBudgetMin) > 0 ? Number(saved.screenBudgetMin) : 150
  };
}

function loadModules() {
  const saved = readJsonLocal(DAILY_MODULES_KEY, null);
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_MODULES.map((m) => ({ ...m }));
  const map = new Map(DEFAULT_MODULES.map((m) => [m.id, m]));
  const result = [];
  const seen = new Set();
  for (const item of saved) {
    if (!item?.id || !map.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push({ ...map.get(item.id), visible: item.visible !== false });
  }
  for (const def of DEFAULT_MODULES) {
    if (!seen.has(def.id)) result.push({ ...def });
  }
  return result;
}

function loadAndroidSelectedPkgs() {
  const saved = readJsonLocal(DAILY_ANDROID_PKGS_KEY, null);
  if (Array.isArray(saved)) return new Set(saved.filter((s) => typeof s === "string" && s));
  return new Set(DEFAULT_ANDROID_ENT_PKGS);
}

function toLocalYmd(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return toLocalYmd(new Date());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseYmd(ymd) {
  const parts = String(ymd || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}

function addDaysYmd(ymd, deltaDays) {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + deltaDays);
  return toLocalYmd(d);
}

function diffDaysYmd(fromYmd, toYmd) {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function formatYmdShort(ymd) {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatYmdFull(ymd) {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function weekdayChar(ymd) {
  return ["日", "一", "二", "三", "四", "五", "六"][parseYmd(ymd).getDay()];
}

function weekdayLabel(ymd) {
  return `周${weekdayChar(ymd)}`;
}

function getRelativeDayLabel(ymd, todayYmd) {
  const diff = diffDaysYmd(ymd, todayYmd);
  if (diff === 0) return "今天";
  if (diff === 1) return "昨天";
  if (diff === 2) return "前天";
  if (diff < 0) return `${Math.abs(diff)}天后`;
  // Compare Mon-Sun week start
  const tDate = parseYmd(todayYmd);
  const tDowMon = (tDate.getDay() + 6) % 7; // Mon=0 .. Sun=6
  if (diff <= tDowMon) return "本周";
  if (diff <= tDowMon + 7) return "上周";
  return `${diff}天前`;
}

const dailyState = {
  selectedDate: toLocalYmd(new Date()),
  prefs: loadPrefs(),
  modules: loadModules(),
  androidSelectedPkgs: loadAndroidSelectedPkgs(),
  androidUsageByDate: readJsonLocal(DAILY_ANDROID_CACHE_KEY, {}),
  androidSearchQuery: "",
  androidCatFilter: "all",
  pulsingCard: "",
  popFeedback: null,
  highlightNoteId: "",
  swipeCleanup: null
};

function savePrefs() {
  writeJsonLocal(DAILY_PREFS_KEY, dailyState.prefs);
}

function saveModules() {
  writeJsonLocal(DAILY_MODULES_KEY, dailyState.modules.map((m) => ({ id: m.id, visible: m.visible })));
}

function saveAndroidSelectedPkgs() {
  writeJsonLocal(DAILY_ANDROID_PKGS_KEY, [...dailyState.androidSelectedPkgs]);
}

function saveAndroidUsageCache() {
  // Keep latest 30 days in local cache
  const keys = Object.keys(dailyState.androidUsageByDate).sort().slice(-30);
  const trimmed = {};
  keys.forEach((k) => { trimmed[k] = dailyState.androidUsageByDate[k]; });
  dailyState.androidUsageByDate = trimmed;
  writeJsonLocal(DAILY_ANDROID_CACHE_KEY, trimmed);
}

function escHtml(str) {
  if (ctx?.esc) return ctx.esc(str);
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toDisplayWeight(kg) {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return null;
  return dailyState.prefs.weightUnit === "jin" ? +(kg * 2).toFixed(1) : +kg.toFixed(1);
}

function weightUnitStr() {
  return dailyState.prefs.weightUnit === "jin" ? "斤" : "kg";
}

function fromInputWeight(raw) {
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return null;
  return dailyState.prefs.weightUnit === "jin" ? +(n / 2).toFixed(2) : +n.toFixed(2);
}

function fmtDur(min) {
  const mTotal = Math.max(0, Math.round(Number(min) || 0));
  if (!mTotal) return "0m";
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function fmtClock(hFloat) {
  if (!Number.isFinite(hFloat)) return "--:--";
  let h = Math.floor(hFloat) % 24;
  if (h < 0) h += 24;
  let m = Math.round((hFloat - Math.floor(hFloat)) * 60);
  if (m === 60) { m = 0; h = (h + 1) % 24; }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getWeightModeLabel(mode) {
  return {
    range: "上下限区间条",
    morning: "优先晨重",
    avg: "每日均值",
    morningOnly: "仅晨重"
  }[mode] || "上下限区间条";
}

/* ============================================================
   ANDROID NATIVE USAGE STATS BRIDGE (On-Demand, Zero Background!)
   ============================================================ */
function getNativeBridge() {
  if (typeof window === "undefined") return null;
  return window.TianziAndroid || null;
}

function hasNativeUsageBridge() {
  const b = getNativeBridge();
  return Boolean(b && typeof b.hasUsageStatsPermission === "function" && typeof b.getAppUsageForDate === "function");
}

function hasNativeUsagePermission() {
  const b = getNativeBridge();
  if (!b || typeof b.hasUsageStatsPermission !== "function") return false;
  try { return Boolean(b.hasUsageStatsPermission()); } catch { return false; }
}

function queryNativeUsageForDate(ymd) {
  if (!hasNativeUsageBridge() || !hasNativeUsagePermission()) return null;
  try {
    const raw = getNativeBridge().getAppUsageForDate(ymd);
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list)) return null;
    const normalized = list
      .filter((item) => item && typeof item.packageName === "string")
      .map((item) => ({
        packageName: item.packageName,
        name: String(item.name || item.packageName),
        category: String(item.category || "应用"),
        categoryKey: ["video", "game", "social"].includes(item.categoryKey) ? item.categoryKey : "social",
        minutes: Math.max(0, Math.round(Number(item.minutes) || 0))
      }));
    dailyState.androidUsageByDate[ymd] = {
      fetchedAt: Date.now(),
      apps: normalized
    };
    saveAndroidUsageCache();
    return normalized;
  } catch {
    return null;
  }
}

function getAppsListForDate(ymd) {
  const cached = dailyState.androidUsageByDate[ymd];
  if (cached && Array.isArray(cached.apps) && cached.apps.length) return cached.apps;
  if (hasNativeUsageBridge() && hasNativeUsagePermission()) {
    const fresh = queryNativeUsageForDate(ymd);
    if (fresh && fresh.length) return fresh;
  }
  return FALLBACK_ANDROID_CATALOG;
}

function getAndroidSelectedScreenMinutes(ymd) {
  const cached = dailyState.androidUsageByDate[ymd];
  if (!cached || !Array.isArray(cached.apps)) return 0;
  return cached.apps
    .filter((app) => dailyState.androidSelectedPkgs.has(app.packageName))
    .reduce((sum, app) => sum + (Number(app.minutes) || 0), 0);
}

/* ============================================================
   CHINESE NATURAL-LANGUAGE NOTE PARSER (Note -> Daily Auto-Sync)
   ============================================================ */
export function parseNoteTextToDailySignals(rawText, tags = [], fallbackTimeIso = "") {
  const text = String(rawText || "").trim();
  const tagList = Array.isArray(tags) ? tags.map((t) => String(t || "").trim()) : [];
  const hasAnyTag = (arr) => arr.some((t) => tagList.includes(t));
  const results = [];

  const dt = fallbackTimeIso ? new Date(fallbackTimeIso) : new Date();
  const noteHh = Number.isNaN(dt.getTime()) ? 12 : dt.getHours();
  const noteMm = Number.isNaN(dt.getTime()) ? 0 : dt.getMinutes();
  const noteClock = `${String(noteHh).padStart(2, "0")}:${String(noteMm).padStart(2, "0")}`;

  // 1. Weight (#体重)
  if (hasAnyTag(DAILY_METRIC_TAGS.weight) || /(?:体重|晨重|晚重|空腹重)/.test(text)) {
    // Support multiple weights in one note (e.g. "晨重 65.4kg，晚重 66.1kg")
    const matches = [...text.matchAll(/(晨重|空腹|早重|晚重|晚饭后|睡前)?[^\d\n]{0,6}(\d{2,3}(?:\.\d{1,2})?)\s*(kg|公斤|千克|斤)/gi)];
    if (matches.length) {
      matches.forEach((m) => {
        const prefix = m[1] || "";
        const val = parseFloat(m[2]);
        const unit = (m[3] || "").toLowerCase();
        const kg = unit === "斤" ? +(val / 2).toFixed(2) : +val.toFixed(2);
        if (kg >= 25 && kg <= 250) {
          let kind = "other";
          if (/晨|空腹|早/.test(prefix)) kind = "morning";
          else if (/晚|睡前/.test(prefix)) kind = "evening";
          else if (/(?:晨重|空腹|今早|早上|起床)/.test(text) && !/(?:晚重|晚上|睡前)/.test(text)) kind = "morning";
          else if (/(?:晚重|晚上|睡前|晚饭)/.test(text) && !/(?:晨重|空腹|今早|早上)/.test(text)) kind = "evening";
          else kind = noteHh < 12 ? "morning" : (noteHh >= 17 ? "evening" : "morning");
          results.push({
            type: "weight",
            kg,
            kind,
            time: noteClock,
            label: `${kind === "evening" ? "晚重" : "晨重"} ${toDisplayWeight(kg).toFixed(1)}${weightUnitStr()}`
          });
        }
      });
    } else if (hasAnyTag(DAILY_METRIC_TAGS.weight)) {
      // Bare number in a #体重 tagged note (e.g. "65.4" or "130.8")
      const bare = text.match(/\b(\d{2,3}(?:\.\d{1,2})?)\b/);
      if (bare) {
        const num = parseFloat(bare[1]);
        const kg = num > 95 && num <= 260 ? +(num / 2).toFixed(2) : (num >= 30 && num <= 95 ? +num.toFixed(2) : null);
        if (kg) {
          const isEvening = /(?:晚|睡前|饭后)/.test(text) && !/(?:晨|早|空腹)/.test(text);
          const kind = isEvening ? "evening" : (noteHh >= 17 && !/(?:晨|早|空腹)/.test(text) ? "evening" : "morning");
          results.push({
            type: "weight",
            kg,
            kind,
            time: noteClock,
            label: `${kind === "evening" ? "晚重" : "晨重"} ${toDisplayWeight(kg).toFixed(1)}${weightUnitStr()}`
          });
        }
      }
    }
  }

  // 2. Sleep (#睡眠)
  if (hasAnyTag(DAILY_METRIC_TAGS.sleep) || /(?:入睡|睡了|睡眠|熬夜|午睡)/.test(text)) {
    const napMatch = text.match(/午睡[^\d]{0,3}(\d{1,3})\s*(?:分钟|分|min|m)/i);
    const napMin = napMatch ? parseInt(napMatch[1], 10) : 0;
    const clockMatch = text.match(/(\d{1,2})[:：点](\d{2})?[^\n]{0,6}(?:睡|入睡)[^\n]{0,14}?(\d{1,2})[:：点](\d{2})?[^\n]{0,6}(?:起|醒)/);
    const hourMinMatch = text.match(/(?:睡了?|睡眠)[^\d]{0,4}(\d{1,2})\s*(?:小时|h)\s*(\d{1,2})?\s*(?:分钟|分|m)?/i);
    const hourDecMatch = text.match(/(?:睡了?|睡眠)[^\d]{0,4}(\d(?:\.\d)?)\s*(?:小时|h)/i);

    let sleepObj = null;
    if (clockMatch) {
      let bh = parseInt(clockMatch[1], 10) + (parseInt(clockMatch[2] || "0", 10) / 60);
      if (bh < 12) bh += 24;
      const wh = parseInt(clockMatch[3], 10) + (parseInt(clockMatch[4] || "0", 10) / 60);
      const hrs = +((wh + 24) - bh).toFixed(2);
      if (hrs >= 1 && hrs <= 16) sleepObj = { bed: bh, wake: wh, hours: hrs, napMin };
    } else if (hourDecMatch && hourDecMatch[1].includes(".")) {
      const hrs = parseFloat(hourDecMatch[1]);
      if (hrs >= 1 && hrs <= 16) sleepObj = { bed: 23.5, wake: +(23.5 + hrs - 24), hours: hrs, napMin };
    } else if (hourMinMatch) {
      const hrs = +(parseInt(hourMinMatch[1], 10) + (parseInt(hourMinMatch[2] || "0", 10) / 60)).toFixed(2);
      if (hrs >= 1 && hrs <= 16) sleepObj = { bed: 23.5, wake: +(23.5 + hrs - 24), hours: hrs, napMin };
    }
    if (sleepObj) {
      let quality = sleepObj.hours >= 7.5 ? "沉稳" : (sleepObj.hours >= 7 ? "良好" : "偏短");
      if (/失眠|没睡好|很困|疲惫|熬夜/.test(text)) quality = "疲惫";
      else if (/浅眠|多梦|醒了好几次/.test(text)) quality = "浅眠";
      else if (/自然醒|睡得沉|睡得很香|舒服/.test(text)) quality = "沉稳";
      sleepObj.quality = quality;
      results.push({
        type: "sleep",
        ...sleepObj,
        label: `睡眠 ${Math.floor(sleepObj.hours)}h ${Math.round((sleepObj.hours % 1) * 60)}m`
      });
    }
  }

  // 3. Steps (#步数)
  if (hasAnyTag(DAILY_METRIC_TAGS.steps) || /步数|\d+\s*步/.test(text)) {
    const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万步/);
    const kMatch = text.match(/(\d+(?:\.\d+)?)\s*k\s*步/i);
    const numMatch = text.match(/(\d{3,6})\s*步/);
    let steps = null;
    if (wanMatch) steps = Math.round(parseFloat(wanMatch[1]) * 10000);
    else if (kMatch) steps = Math.round(parseFloat(kMatch[1]) * 1000);
    else if (numMatch) steps = parseInt(numMatch[1], 10);
    if (steps && steps > 0 && steps < 200000) {
      results.push({ type: "steps", steps, label: `步数 ${steps.toLocaleString()} 步` });
    }
  }

  // 4. Water (#喝水)
  if (hasAnyTag(DAILY_METRIC_TAGS.water) || /喝水|饮水|\d+\s*ml|\d+\s*杯水/i.test(text)) {
    let ml = 0;
    const mlMatches = [...text.matchAll(/(\d{2,4})\s*(?:ml|毫升)/gi)];
    const lMatches = [...text.matchAll(/(?:喝水|饮水|水)[^\d]{0,4}(\d(?:\.\d+)?)\s*(?:L|升)/gi)];
    const cupMatches = [...text.matchAll(/(\d{1,2})\s*杯(?:水|温水|白开水)?/g)];
    mlMatches.forEach((m) => { ml += parseInt(m[1], 10); });
    lMatches.forEach((m) => { ml += Math.round(parseFloat(m[1]) * 1000); });
    if (!ml && cupMatches.length && (hasAnyTag(DAILY_METRIC_TAGS.water) || /水/.test(text))) {
      cupMatches.forEach((m) => { ml += parseInt(m[1], 10) * 250; });
    }
    if (ml > 0 && ml <= 10000) {
      results.push({ type: "water", ml, label: `喝水 +${ml}ml` });
    }
  }

  // 5. Study / Focus (#专注 / #学习)
  if (hasAnyTag(DAILY_METRIC_TAGS.study) || /(?:专注|学习|看书|复习|刷题|自习)/.test(text)) {
    let mins = 0;
    const hDec = text.match(/(?:专注|学习|看书|复习|刷题|自习)[^\d\n]{0,6}(\d+(?:\.\d+)?)\s*(?:个小时|小时|h)/i);
    const mOnly = text.match(/(?:专注|学习|看书|复习|刷题|自习)[^\d\n]{0,12}?(?:小时|h)?[^\d\n]{0,4}(\d{1,3})\s*(?:分钟|分|min|m)(?!l)/i);
    if (hDec) mins += Math.round(parseFloat(hDec[1]) * 60);
    if (mOnly && !(hDec && hDec[1].includes("."))) {
      const mVal = parseInt(mOnly[1], 10);
      if (mVal > 0 && mVal < 600) mins += mVal;
    }
    if (!mins && hasAnyTag(DAILY_METRIC_TAGS.study)) {
      const fallbackH = text.match(/(\d+(?:\.\d+)?)\s*(?:个小时|小时|h)/i);
      const fallbackM = text.match(/(\d{1,3})\s*(?:分钟|min)/i);
      if (fallbackH) mins += Math.round(parseFloat(fallbackH[1]) * 60);
      if (fallbackM && !(fallbackH && fallbackH[1].includes("."))) mins += parseInt(fallbackM[1], 10);
    }
    if (mins > 0 && mins <= 1440) {
      results.push({ type: "study", min: mins, label: `专注 +${fmtDur(mins)}` });
    }
  }

  // 6. Screen Entertainment (#娱乐)
  if (hasAnyTag(DAILY_METRIC_TAGS.screen) || /(?:刷手机|玩手机|刷视频|刷抖音|打游戏|娱乐)/.test(text)) {
    let mins = 0;
    const hm = text.match(/(?:刷手机|玩手机|刷视频|刷抖音|打游戏|娱乐)[^\d\n]{0,6}(\d+(?:\.\d+)?)\s*(?:个小时|小时|h)/i);
    const mm = text.match(/(?:刷手机|玩手机|刷视频|刷抖音|打游戏|娱乐)[^\d\n]{0,10}(\d{1,3})\s*(?:分钟|分|min)/i);
    if (hm) mins += Math.round(parseFloat(hm[1]) * 60);
    if (mm && !(hm && hm[1].includes("."))) mins += parseInt(mm[1], 10);
    if (!mins && hasAnyTag(DAILY_METRIC_TAGS.screen)) {
      const fh = text.match(/(\d+(?:\.\d+)?)\s*(?:个小时|小时|h)/i);
      const fm = text.match(/(\d{1,3})\s*(?:分钟|min)/i);
      if (fh) mins += Math.round(parseFloat(fh[1]) * 60);
      if (fm && !(fh && fh[1].includes("."))) mins += parseInt(fm[1], 10);
    }
    if (mins > 0 && mins <= 1440) {
      results.push({ type: "screen", min: mins, label: `娱乐 +${fmtDur(mins)}` });
    }
  }

  // 7. Coffee / Milk Tea (#咖啡 / #奶茶)
  if (hasAnyTag(DAILY_METRIC_TAGS.coffee) || /(?:美式|拿铁|澳白|冷萃|手冲|卡布|咖啡|奶茶|轻乳茶|果茶|生椰)/.test(text)) {
    const isTea = tagList.includes("奶茶") || /(?:奶茶|轻乳茶|果茶|芝士茶)/.test(text);
    const nameM = text.match(/(冰美式|热美式|生椰拿铁|冰拿铁|热拿铁|拿铁|澳白|冷萃咖啡|冷萃|手冲咖啡|手冲|美式|栀子轻乳茶|轻乳茶|珍珠奶茶|芝士奶茶|焦糖奶茶|奶茶|果茶|咖啡)/);
    const timeM = text.match(/(\d{1,2})[:：](\d{2})/);
    const hh = timeM ? Math.min(23, parseInt(timeM[1], 10)) : noteHh;
    const mm = timeM ? Math.min(59, parseInt(timeM[2], 10)) : noteMm;
    const drinkTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    const drinkName = nameM ? nameM[1] : (isTea ? "奶茶" : "咖啡");
    results.push({
      type: "coffee",
      name: drinkName,
      drinkType: isTea ? "milktea" : "espresso",
      time: drinkTime,
      hour: hh + mm / 60,
      label: `${drinkName} · ${drinkTime}`
    });
  }

  return results;
}

/* ============================================================
   DAILY RECORD STORAGE & AGGREGATION (Notes + Daily Logs + Android)
   ============================================================ */
function getDailyLogEntry(ymd) {
  const entries = ctx?.getEntries?.() || [];
  return entries.find((e) => e.kind === "daily" && !e.data?.trashedAt && e.data?.dateKey === ymd) || null;
}

function upsertDailyLog(ymd, mutator) {
  const entries = ctx?.getEntries?.() || [];
  const now = new Date().toISOString();
  let entry = getDailyLogEntry(ymd);
  const nextData = JSON.parse(JSON.stringify(entry?.data || {
    entityType: "daily_log",
    dateKey: ymd,
    weights: [],
    sleep: null,
    stepsDelta: 0,
    waterDeltaMl: 0,
    waterOverrideMl: null,
    studyDeltaMin: 0,
    screenDeltaMin: 0,
    drinks: []
  }));
  mutator(nextData);
  if (entry) {
    entry.data = nextData;
    entry.title = `日常 · ${ymd}`;
    entry.updatedAt = now;
  } else {
    entry = {
      id: crypto.randomUUID(),
      kind: "daily",
      title: `日常 · ${ymd}`,
      content: "",
      tags: [],
      data: nextData,
      createdAt: `${ymd}T12:00:00.000Z`,
      updatedAt: now
    };
    entries.unshift(entry);
  }
  ctx?.persistLocal?.();
  if (ctx?.saveRemote) {
    void ctx.saveRemote(entry, { silentConstraintError: true });
  }
  return entry;
}

function getNotesForDate(ymd) {
  const entries = ctx?.getEntries?.() || [];
  return entries
    .filter((e) => e.kind === "notes" && !e.data?.trashedAt && toLocalYmd(e.createdAt || e.updatedAt) === ymd)
    .sort((a, b) => new Date(a.createdAt || a.updatedAt) - new Date(b.createdAt || b.updatedAt));
}

function computeDayModel(ymd) {
  const notes = getNotesForDate(ymd);
  const log = getDailyLogEntry(ymd)?.data || null;

  const weights = [];
  let sleep = null;
  let noteSteps = 0;
  let noteWaterMl = 0;
  let noteStudyMin = 0;
  let noteScreenMin = 0;
  const drinks = [];
  const dailyNotes = [];
  const notesByMetric = {
    weight: [],
    sleep: [],
    steps: [],
    screen: [],
    water: [],
    study: [],
    coffee: []
  };

  for (const note of notes) {
    const plain = ctx?.notePlainText ? ctx.notePlainText(note.content, note.data?.richText) : String(note.content || "");
    const tags = Array.isArray(note.tags) ? note.tags : [];
    const signals = parseNoteTextToDailySignals(plain, tags, note.createdAt || note.updatedAt);

    const matchedMetrics = new Set();
    for (const [mKey, mTags] of Object.entries(DAILY_METRIC_TAGS)) {
      if (tags.some((t) => mTags.includes(t))) matchedMetrics.add(mKey);
    }

    for (const sig of signals) {
      matchedMetrics.add(sig.type);
      if (sig.type === "weight") {
        weights.push({ time: sig.time, kg: sig.kg, kind: sig.kind, noteId: note.id });
      } else if (sig.type === "sleep") {
        sleep = { bed: sig.bed, wake: sig.wake, hours: sig.hours, quality: sig.quality, napMin: sig.napMin || 0, noteId: note.id };
      } else if (sig.type === "steps") {
        noteSteps = Math.max(noteSteps, sig.steps);
      } else if (sig.type === "water") {
        noteWaterMl += sig.ml;
      } else if (sig.type === "study") {
        noteStudyMin += sig.min;
      } else if (sig.type === "screen") {
        noteScreenMin += sig.min;
      } else if (sig.type === "coffee") {
        drinks.push({ time: sig.time, hour: sig.hour, name: sig.name, type: sig.drinkType, noteId: note.id });
      }
    }

    if (matchedMetrics.size > 0) {
      const dt = new Date(note.createdAt || note.updatedAt);
      const timeStr = Number.isNaN(dt.getTime())
        ? ""
        : `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
      const record = {
        id: note.id,
        time: timeStr,
        tags,
        text: plain.trim() || note.title || "",
        parsed: signals.length ? signals.map((s) => s.label).join(" · ") : "日常关联小记"
      };
      dailyNotes.push(record);
      matchedMetrics.forEach((mKey) => {
        if (notesByMetric[mKey]) notesByMetric[mKey].push(record);
      });
    }
  }

  // Merge manual backfill / adjustments from kind="daily"
  if (log) {
    if (Array.isArray(log.weights)) {
      log.weights.forEach((w) => {
        if (w && Number.isFinite(Number(w.kg))) {
          weights.push({ time: w.time || "12:00", kg: Number(w.kg), kind: w.kind || "other", manual: true });
        }
      });
    }
    if (log.sleep && Number.isFinite(Number(log.sleep.hours))) {
      sleep = { ...log.sleep, manual: true };
    }
    if (Array.isArray(log.drinks)) {
      log.drinks.forEach((d) => {
        if (d && d.name) drinks.push({ ...d, manual: true });
      });
    }
  }

  const stepsTotal = Math.max(0, noteSteps + Number(log?.stepsDelta || 0));
  const waterMl = log?.waterOverrideMl != null
    ? Math.max(0, Number(log.waterOverrideMl) + noteWaterMl)
    : Math.max(0, noteWaterMl + Number(log?.waterDeltaMl || 0));
  const studyMin = Math.max(0, noteStudyMin + Number(log?.studyDeltaMin || 0));
  const androidScreenMin = getAndroidSelectedScreenMinutes(ymd);
  const screenMin = Math.max(0, androidScreenMin + noteScreenMin + Number(log?.screenDeltaMin || 0));

  drinks.sort((a, b) => (a.hour || 0) - (b.hour || 0));

  return {
    ymd,
    label: formatYmdShort(ymd),
    dayNum: String(parseYmd(ymd).getDate()),
    dow: weekdayChar(ymd),
    fullDate: formatYmdFull(ymd),
    weekday: weekdayLabel(ymd),
    weights,
    sleep,
    steps: stepsTotal,
    waterMl,
    studyMin,
    screenMin,
    androidScreenMin,
    drinks,
    notes: dailyNotes,
    notesByMetric
  };
}

function computeWeightSummary(weights, mode) {
  if (!weights || !weights.length) {
    return { main: null, morning: null, evening: null, min: null, max: null, avg: null, fallback: false };
  }
  const mornings = weights.filter((w) => w.kind === "morning");
  const evenings = weights.filter((w) => w.kind === "evening");
  const vals = weights.map((w) => w.kg);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2);
  const morning = mornings.length ? mornings[mornings.length - 1].kg : null;
  const evening = evenings.length ? evenings[evenings.length - 1].kg : null;
  let main = null;
  let fallback = false;
  if (mode === "avg") main = avg;
  else if (mode === "morningOnly") main = morning;
  else if (morning !== null) main = morning;
  else { main = vals[0]; fallback = true; }
  return { main, morning, evening, min, max, avg, fallback };
}

function computeDayFocus(day) {
  const p = dailyState.prefs;
  let score = 0;
  let hasAny = false;
  if (day.weights.length) { score += 1; hasAny = true; }
  if (day.sleep && day.sleep.hours >= 7) { score += 1; hasAny = true; }
  else if (day.sleep) { hasAny = true; }
  if (day.steps >= p.stepsGoal) { score += 1; hasAny = true; }
  else if (day.steps > 0) { hasAny = true; }
  if (day.studyMin >= p.studyGoalMin) { score += 1; hasAny = true; }
  else if (day.studyMin > 0) { hasAny = true; }
  if (day.waterMl >= p.waterGoalMl * 0.85) { score += 1; hasAny = true; }
  else if (day.waterMl > 0) { hasAny = true; }
  if (day.drinks.length || day.notes.length) hasAny = true;

  if (day.screenMin > p.screenBudgetMin * 1.45) return { level: "warn" };
  if (!hasAny) return { level: "0" };
  if (score >= 4) return { level: "4" };
  if (score >= 3) return { level: "3" };
  if (score >= 2) return { level: "2" };
  return { level: "1" };
}

function getWindowDates(selectedYmd) {
  const todayYmd = toLocalYmd(new Date());
  const diffFromToday = diffDaysYmd(selectedYmd, todayYmd);
  // Keep 7-day strip anchored on today when within last 7 days; otherwise center/end gracefully
  const endYmd = diffFromToday >= 0 && diffFromToday <= 6 ? todayYmd : selectedYmd;
  const list = [];
  for (let i = -6; i <= 0; i += 1) {
    list.push(addDaysYmd(endYmd, i));
  }
  return list;
}

/* ============================================================
   SVG VISUALIZATIONS (Weight Range Bar + Sleep Floating Bars)
   ============================================================ */
function renderWeightChartSVG(days, mode, selectedYmd, height = 98) {
  const W = 320;
  const H = height;
  const padL = dailyState.prefs.weightUnit === "jin" ? 31 : 26;
  const padR = 12;
  const padT = 13;
  const padB = 19;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const summaries = days.map((d) => computeWeightSummary(d.weights, mode));
  const allVals = [];
  summaries.forEach((s) => {
    if (mode === "range") {
      if (s.min !== null) allVals.push(toDisplayWeight(s.min), toDisplayWeight(s.max));
    } else if (s.main !== null) {
      allVals.push(toDisplayWeight(s.main));
    }
  });

  if (!allVals.length) {
    return `<div class="daily-chart-empty">发一条带 #体重 的小记或点右上「补记」，7 日上下限曲线会自动呈现</div>`;
  }

  const padUnit = dailyState.prefs.weightUnit === "jin" ? 0.8 : 0.4;
  const minV = Math.floor((Math.min(...allVals) - padUnit) * 2) / 2;
  const maxV = Math.ceil((Math.max(...allVals) + padUnit) * 2) / 2;
  const span = Math.max(0.8, maxV - minV);
  const xAt = (i) => padL + (i / Math.max(1, days.length - 1)) * plotW;
  const yAt = (v) => padT + ((maxV - v) / span) * plotH;

  const midV = +((minV + maxV) / 2).toFixed(1);
  const gridSvg = [maxV, midV, minV].map((v) => {
    const y = yAt(v).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#ecebe3" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="${padL - 5}" y="${Number(y) + 3}" text-anchor="end" font-size="9" fill="#9aa099">${v.toFixed(1)}</text>`;
  }).join("");

  const pts = [];
  summaries.forEach((s, i) => {
    if (s.main !== null) pts.push({ x: xAt(i), y: yAt(toDisplayWeight(s.main)) });
  });
  const lineSvg = pts.length > 1
    ? `<path d="${pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#3d5a4b" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${mode === "morningOnly" ? 'stroke-dasharray="4 3"' : ""}/>`
    : "";

  const barsSvg = summaries.map((s, i) => {
    const x = xAt(i).toFixed(1);
    const isSel = days[i].ymd === selectedYmd;
    let part = "";
    if (isSel) {
      part += `<rect x="${(Number(x) - 12).toFixed(1)}" y="${padT - 4}" width="24" height="${plotH + 8}" rx="8" fill="rgba(61,90,75,0.06)"/>`;
    }
    if (mode === "range" && s.min !== null && s.max !== null && s.max - s.min > 0.05) {
      const yTop = yAt(toDisplayWeight(s.max)).toFixed(1);
      const yBot = yAt(toDisplayWeight(s.min)).toFixed(1);
      part += `<rect x="${(Number(x) - 4).toFixed(1)}" y="${yTop}" width="8" height="${Math.max(4, Number(yBot) - Number(yTop)).toFixed(1)}" rx="4" fill="${isSel ? "rgba(61,90,75,0.32)" : "rgba(61,90,75,0.16)"}"/>`;
      if (s.evening !== null) {
        part += `<circle cx="${x}" cy="${yAt(toDisplayWeight(s.evening)).toFixed(1)}" r="${isSel ? 3.5 : 2.7}" fill="#fff" stroke="#c88757" stroke-width="1.7"/>`;
      }
    }
    if (s.main !== null) {
      const ym = yAt(toDisplayWeight(s.main)).toFixed(1);
      if (isSel) part += `<circle cx="${x}" cy="${ym}" r="6.5" fill="rgba(40,70,56,0.15)"/>`;
      part += `<circle cx="${x}" cy="${ym}" r="${isSel ? 3.8 : 2.9}" fill="${s.fallback ? "#fff" : "#284638"}" stroke="#284638" stroke-width="1.6"/>`;
    } else {
      part += `<circle cx="${x}" cy="${(padT + plotH / 2).toFixed(1)}" r="2" fill="none" stroke="#c9cdc5" stroke-dasharray="1.5 1.5"/>`;
    }
    part += `<text x="${x}" y="${H - 3}" text-anchor="middle" font-size="9" font-weight="${isSel ? "700" : "400"}" fill="${isSel ? "#284638" : "#9aa099"}">${days[i].label}</text>`;
    return part;
  }).join("");

  return `<svg viewBox="0 0 ${W} ${H}" aria-label="体重7日趋势图">${gridSvg}${lineSvg}${barsSvg}</svg>`;
}

function renderSleepChartSVG(days, selectedYmd, height = 82) {
  const hasAny = days.some((d) => d.sleep);
  if (!hasAny) {
    return `<div class="daily-chart-empty">发一条带 #睡眠 的小记或点右上「补记」，7 日入睡/起床时段条将自动呈现</div>`;
  }
  const W = 320;
  const H = height;
  const padL = 30;
  const padR = 10;
  const padT = 9;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minH = 22.5;
  const maxH = 33.5;
  const yAt = (h) => padT + ((h - minH) / (maxH - minH)) * plotH;
  const colW = plotW / days.length;

  const grid = [{ h: 23, lbl: "23:00" }, { h: 27, lbl: "03:00" }, { h: 31, lbl: "07:00" }].map((r) => {
    const y = yAt(r.h).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#ecebe3" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="${padL - 4}" y="${Number(y) + 3}" text-anchor="end" font-size="8.5" fill="#9aa099">${r.lbl}</text>`;
  }).join("");

  const bars = days.map((d, i) => {
    const cx = padL + colW * i + colW / 2;
    const isSel = d.ymd === selectedYmd;
    let barPart = "";
    if (d.sleep) {
      const bed = Number(d.sleep.bed);
      const wake = Number(d.sleep.wake) + 24;
      const y1 = Math.max(padT, Math.min(padT + plotH - 6, yAt(bed)));
      const y2 = Math.min(padT + plotH, Math.max(y1 + 6, yAt(wake)));
      const late = bed >= 24.5;
      const fill = late ? (isSel ? "#c88757" : "rgba(200,135,87,0.52)") : (isSel ? "#284638" : "#96afa0");
      barPart = `<rect x="${(cx - 7).toFixed(1)}" y="${y1.toFixed(1)}" width="14" height="${Math.max(6, y2 - y1).toFixed(1)}" rx="5" fill="${fill}"/>`;
    } else {
      barPart = `<rect x="${(cx - 5).toFixed(1)}" y="${(padT + plotH / 2 - 2).toFixed(1)}" width="10" height="4" rx="2" fill="#e8e8df"/>`;
    }
    return `
      ${isSel ? `<rect x="${(cx - 12).toFixed(1)}" y="${padT - 3}" width="24" height="${plotH + 6}" rx="7" fill="rgba(61,90,75,0.06)"/>` : ""}
      ${barPart}
      <text x="${cx.toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9" font-weight="${isSel ? "700" : "400"}" fill="${isSel ? "#284638" : "#9aa099"}">${d.label}</text>
    `;
  }).join("");

  return `<svg viewBox="0 0 ${W} ${H}" aria-label="睡眠作息时段图">${grid}${bars}</svg>`;
}

/* ============================================================
   WORKSPACE RENDERERS (Confirmed v5 Spec: 上界 B 破界叠压栏!)
   ============================================================ */
function renderFloatPop(cardId) {
  if (!dailyState.popFeedback || dailyState.popFeedback.cardId !== cardId) return "";
  return `<span class="daily-float-pop">${escHtml(dailyState.popFeedback.text)}</span>`;
}

function buildKpiModule(day, prevDay) {
  const wNow = computeWeightSummary(day.weights, dailyState.prefs.weightMode);
  const wPrev = prevDay ? computeWeightSummary(prevDay.weights, dailyState.prefs.weightMode) : null;
  const u = weightUnitStr();

  let wDiff = null;
  let sDiff = null;
  let stDiff = null;
  let fDiff = null;

  if (dailyState.prefs.kpiDiff) {
    if (wNow.main !== null && wPrev && wPrev.main !== null) {
      const d = +(toDisplayWeight(wNow.main) - toDisplayWeight(wPrev.main)).toFixed(1);
      wDiff = { txt: d === 0 ? "持平" : `${d > 0 ? "+" : ""}${d}`, cls: d <= 0 ? "good" : "warn" };
    }
    if (day.sleep && prevDay?.sleep) {
      const sd = +(day.sleep.hours - prevDay.sleep.hours).toFixed(1);
      sDiff = { txt: sd === 0 ? "持平" : `${sd > 0 ? "+" : ""}${sd}h`, cls: sd >= 0 ? "good" : (sd <= -0.5 ? "bad" : "warn") };
    }
    if (day.steps > 0 && prevDay && prevDay.steps > 0) {
      const std = day.steps - prevDay.steps;
      const stTxt = Math.abs(std) >= 1000 ? `${std > 0 ? "+" : ""}${(std / 1000).toFixed(1)}k` : `${std > 0 ? "+" : ""}${std}`;
      stDiff = { txt: std === 0 ? "持平" : stTxt, cls: std >= 0 ? "good" : "neutral" };
    }
    if (day.studyMin > 0 && prevDay && prevDay.studyMin > 0) {
      const fd = day.studyMin - prevDay.studyMin;
      fDiff = { txt: fd === 0 ? "持平" : `${fd > 0 ? "+" : "-"}${fmtDur(Math.abs(fd))}`, cls: fd >= 0 ? "good" : "warn" };
    }
  }

  const stepsShort = day.steps > 0 ? (day.steps >= 1000 ? (day.steps / 1000).toFixed(1) : String(day.steps)) : "—";
  const stepsUnit = day.steps > 0 ? (day.steps >= 1000 ? "k" : "步") : "";
  const studyH = day.studyMin > 0 ? +(day.studyMin / 60).toFixed(1) : null;

  const items = [
    {
      id: "weight",
      label: "体重",
      valHtml: wNow.main !== null
        ? `<span class="daily-kpi-val tabular">${toDisplayWeight(wNow.main).toFixed(1)}</span><span class="daily-kpi-unit">${u}</span>`
        : `<span class="daily-kpi-val is-empty">—</span>`,
      diff: wDiff
    },
    {
      id: "sleep",
      label: "睡眠",
      valHtml: day.sleep
        ? `<span class="daily-kpi-val tabular">${day.sleep.hours.toFixed(1)}</span><span class="daily-kpi-unit">h</span>`
        : `<span class="daily-kpi-val is-empty">—</span>`,
      diff: sDiff
    },
    {
      id: "steps",
      label: "步数",
      valHtml: day.steps > 0
        ? `<span class="daily-kpi-val tabular">${stepsShort}</span><span class="daily-kpi-unit">${stepsUnit}</span>`
        : `<span class="daily-kpi-val is-empty">—</span>`,
      diff: stDiff
    },
    {
      id: "study",
      label: "专注",
      valHtml: studyH !== null
        ? `<span class="daily-kpi-val tabular">${studyH}</span><span class="daily-kpi-unit">h</span>`
        : `<span class="daily-kpi-val is-empty">—</span>`,
      diff: fDiff
    }
  ];

  // Confirmed v5: 上界 B · 破界叠压周焦点栏 + 4 cards in 1 row + bottom-right small label + optional bottom-left diff
  return `
    <div class="daily-kpi-ribbon is-overlap">
      ${items.map((it) => `
        <button type="button" class="daily-kpi-card" data-daily-jump="${it.id}">
          <div class="daily-kpi-val-wrap">${it.valHtml}</div>
          <div class="daily-kpi-bottom ${!it.diff ? "is-right-only" : ""}">
            ${it.diff ? `<span class="daily-kpi-diff ${it.diff.cls} tabular">${it.diff.txt}</span>` : ""}
            <span class="daily-kpi-lbl">${it.label}</span>
          </div>
        </button>
      `).join("")}
    </div>
  `;
}

function buildBodyModule(day, prevDay, windowModels) {
  const wNow = computeWeightSummary(day.weights, dailyState.prefs.weightMode);
  const wPrev = prevDay ? computeWeightSummary(prevDay.weights, dailyState.prefs.weightMode) : null;
  const u = weightUnitStr();
  const diff = (wNow.main !== null && wPrev && wPrev.main !== null)
    ? +(toDisplayWeight(wNow.main) - toDisplayWeight(wPrev.main)).toFixed(1)
    : null;
  const diffText = diff === null ? "" : `${diff > 0 ? "+" : ""}${diff.toFixed(1)}${u} vs 昨日`;
  const diffCls = diff === null ? "neutral" : (diff <= 0 ? "good" : "warn");
  const rangeMeta = (wNow.morning !== null && wNow.evening !== null)
    ? `晨 ${toDisplayWeight(wNow.morning).toFixed(1)} · 晚 ${toDisplayWeight(wNow.evening).toFixed(1)} · 差 +${(toDisplayWeight(wNow.evening) - toDisplayWeight(wNow.morning)).toFixed(1)}`
    : (wNow.morning !== null ? "已测晨重（空腹）" : (wNow.evening !== null ? "仅晚重" : "发 #体重 小记自动更新"));

  const s = day.sleep;
  const isShort = Boolean(s && s.hours < 7);

  return `
    <div class="daily-group-head"><span>身体与作息</span></div>
    <div class="daily-hero-grid">
      <article class="daily-card ${dailyState.pulsingCard === "weight" ? "is-pulsing" : ""}" data-daily-card="weight" id="daily-card-weight">
        ${renderFloatPop("weight")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon c-green">${ICONS.weight}</div>
            <span class="daily-m-title">体重</span>
          </div>
          <div class="daily-m-head-right">
            <button type="button" class="daily-buji-btn" data-daily-buji="weight">补记</button>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            ${wNow.main !== null
              ? `<span class="daily-m-big tabular">${toDisplayWeight(wNow.main).toFixed(1)}</span><span class="daily-m-unit">${u}</span>`
              : `<span class="daily-m-big is-empty">当日待测</span>`}
          </div>
          ${diffText ? `<span class="daily-m-delta ${diffCls} tabular">${diffText}</span>` : ""}
        </div>
        <div class="daily-weight-meta">
          <span class="daily-m-sub tabular">${rangeMeta}</span>
          ${dailyState.prefs.weightMode === "range"
            ? `<span class="daily-w-tag"><i class="daily-w-dot morning"></i>晨</span><span class="daily-w-tag"><i class="daily-w-dot evening"></i>晚</span><span class="daily-w-tag"><i class="daily-w-dot band"></i>区间</span>`
            : `<span class="daily-w-tag">${getWeightModeLabel(dailyState.prefs.weightMode)}</span>`}
        </div>
        <div class="daily-chart-wrap">${renderWeightChartSVG(windowModels, dailyState.prefs.weightMode, day.ymd, 98)}</div>
      </article>

      <article class="daily-card ${dailyState.pulsingCard === "sleep" ? "is-pulsing" : ""}" data-daily-card="sleep" id="daily-card-sleep">
        ${renderFloatPop("sleep")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon c-sleep">${ICONS.sleep}</div>
            <span class="daily-m-title">睡眠</span>
          </div>
          <div class="daily-m-head-right">
            <button type="button" class="daily-buji-btn" data-daily-buji="sleep">补记</button>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            ${s
              ? `<span class="daily-m-big tabular">${Math.floor(s.hours)}</span><span class="daily-m-unit">h</span><span class="daily-m-big tabular" style="margin-left:3px;">${Math.round((s.hours % 1) * 60)}</span><span class="daily-m-unit">m</span>`
              : `<span class="daily-m-big is-empty">当日待记</span>`}
          </div>
          ${s ? `<span class="daily-m-delta ${isShort ? "warn" : "good"}">${escHtml(s.quality || "良好")}</span>` : ""}
        </div>
        <div class="daily-m-sub tabular" style="margin-top:3px;">
          ${s ? `${fmtClock(s.bed)} 入睡 → ${fmtClock(s.wake)} 起床${s.napMin ? ` · 午睡 ${s.napMin}m` : ""}` : "发 #睡眠 小记（如 23:30睡 07:15起）自动更新"}
        </div>
        <div class="daily-chart-wrap">${renderSleepChartSVG(windowModels, day.ymd, 82)}</div>
      </article>
    </div>
  `;
}

function buildActivityModule(day) {
  const p = dailyState.prefs;
  const stepsPct = Math.min(100, Math.round((day.steps / p.stepsGoal) * 100));
  const screenOver = day.screenMin > p.screenBudgetMin;
  const screenPct = Math.min(100, Math.round((day.screenMin / p.screenBudgetMin) * 100));
  const studyPct = Math.min(100, Math.round((day.studyMin / p.studyGoalMin) * 100));
  const cups = Math.min(8, Math.round(day.waterMl / 250));

  return `
    <div class="daily-group-head"><span>活动、屏幕与专注</span></div>
    <div class="daily-2col">
      <article class="daily-card ${dailyState.pulsingCard === "steps" ? "is-pulsing" : ""}" data-daily-card="steps" id="daily-card-steps">
        ${renderFloatPop("steps")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon c-green">${ICONS.steps}</div>
            <span class="daily-m-title">走路步数</span>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            <span class="daily-m-big tabular">${day.steps.toLocaleString()}</span><span class="daily-m-unit">步</span>
          </div>
          <button type="button" class="daily-q-pill" data-daily-quick="steps">+1k</button>
        </div>
        <div class="daily-m-sub tabular" style="margin-top:2px;">目标 ${p.stepsGoal.toLocaleString()} · ${stepsPct}%</div>
        <div class="daily-bar-track"><div class="daily-bar-fill" style="width:${stepsPct}%;background:#3d5a4b;"></div></div>
      </article>

      <article class="daily-card ${dailyState.pulsingCard === "screen" ? "is-pulsing" : ""}" data-daily-card="screen" id="daily-card-screen">
        ${renderFloatPop("screen")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon ${screenOver ? "c-danger" : "c-amber"}">${ICONS.screen}</div>
            <span class="daily-m-title">手机娱乐</span>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            <span class="daily-m-big tabular ${screenOver ? "is-danger" : ""}">${fmtDur(day.screenMin)}</span>
          </div>
          <button type="button" class="daily-q-pill tone-amber" data-daily-quick="screen">+30m</button>
        </div>
        <div class="daily-m-sub tabular" style="margin-top:2px;">限额 ${fmtDur(p.screenBudgetMin)}${screenOver ? ` · 超 ${fmtDur(day.screenMin - p.screenBudgetMin)}` : ""}</div>
        <div class="daily-bar-track"><div class="daily-bar-fill" style="width:${screenPct}%;background:${screenOver ? "#b84a39" : "#c88757"};"></div></div>
      </article>

      <article class="daily-card ${dailyState.pulsingCard === "study" ? "is-pulsing" : ""}" data-daily-card="study" id="daily-card-study">
        ${renderFloatPop("study")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon c-green">${ICONS.study}</div>
            <span class="daily-m-title">专注学习</span>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            <span class="daily-m-big tabular">${fmtDur(day.studyMin)}</span>
          </div>
          <button type="button" class="daily-q-pill" data-daily-quick="study">+30m</button>
        </div>
        <div class="daily-m-sub tabular" style="margin-top:2px;">目标 ${fmtDur(p.studyGoalMin)} · ${studyPct >= 100 ? "已达标" : `${studyPct}%`}</div>
        <div class="daily-bar-track"><div class="daily-bar-fill" style="width:${studyPct}%;background:#284638;"></div></div>
      </article>

      <article class="daily-card ${dailyState.pulsingCard === "water" ? "is-pulsing" : ""}" data-daily-card="water" id="daily-card-water">
        ${renderFloatPop("water")}
        <div class="daily-m-head">
          <div class="daily-m-title-wrap">
            <div class="daily-m-icon c-water">${ICONS.water}</div>
            <span class="daily-m-title">喝水</span>
          </div>
        </div>
        <div class="daily-m-val-row">
          <div class="daily-m-val-left">
            <span class="daily-m-big tabular">${day.waterMl}</span><span class="daily-m-unit">ml</span>
          </div>
          <button type="button" class="daily-q-pill tone-water" data-daily-quick="water">+250</button>
        </div>
        <div class="daily-m-sub tabular" style="margin-top:2px;">${cups}/8 杯 · 点格子直调</div>
        <div class="daily-water-cups">
          ${Array.from({ length: 8 }, (_, idx) => `<button type="button" class="daily-water-cup ${idx < cups ? "filled" : ""}" data-daily-cup="${idx + 1}" aria-label="喝水 ${idx + 1} 杯"></button>`).join("")}
        </div>
      </article>
    </div>
  `;
}

function buildCoffeeModule(day) {
  const drinks = day.drinks || [];
  const pinsHtml = drinks.map((d) => {
    const pos = Math.max(2, Math.min(98, (((Number(d.hour) || 12) - 8) / 14) * 100));
    return `<span class="daily-coffee-pin ${d.type === "milktea" ? "milktea" : "espresso"}" style="left:${pos.toFixed(1)}%" title="${escHtml(d.time)} ${escHtml(d.name)}"></span>`;
  }).join("");
  const chipsHtml = drinks.length
    ? drinks.map((d) => `<span class="daily-drink-chip ${d.type === "milktea" ? "is-tea" : ""}"><span>${d.type === "milktea" ? "🧋" : "☕"}</span><b class="tabular">${escHtml(d.time)}</b> ${escHtml(d.name)}</span>`).join("")
    : `<span class="daily-m-sub">当日暂无咖啡或奶茶记录（小记打 #咖啡 / #奶茶 自动记下饮用时刻）</span>`;

  return `
    <div class="daily-group-head"><span>咖啡与奶茶时刻</span></div>
    <article class="daily-card ${dailyState.pulsingCard === "coffee" ? "is-pulsing" : ""}" data-daily-card="coffee" id="daily-card-coffee">
      ${renderFloatPop("coffee")}
      <div class="daily-m-head">
        <div class="daily-m-title-wrap">
          <div class="daily-m-icon c-coffee">${ICONS.coffee}</div>
          <span class="daily-m-title">咖啡 / 奶茶</span>
        </div>
        <div class="daily-m-head-right">
          <button type="button" class="daily-buji-btn" data-daily-buji="coffee">补记</button>
        </div>
      </div>
      <div class="daily-coffee-chips">${chipsHtml}</div>
      <div class="daily-coffee-ruler">
        <div class="daily-coffee-track">
          <span class="daily-coffee-cutoff-lbl">15:00</span>
          <span class="daily-coffee-cutoff"></span>
          ${pinsHtml}
        </div>
        <div class="daily-coffee-ticks tabular"><span>08:00</span><span>12:00</span><span>15:00</span><span>18:00</span><span>22:00</span></div>
      </div>
    </article>
  `;
}

function buildTimelineModule(day) {
  const u = weightUnitStr();
  const events = [];
  if (day.sleep) {
    events.push({
      hour: Number(day.sleep.wake) || 7.5,
      time: fmtClock(day.sleep.wake),
      title: "起床 · 睡眠",
      sub: `${fmtClock(day.sleep.bed)} 入睡`,
      val: `${Math.floor(day.sleep.hours)}h ${Math.round((day.sleep.hours % 1) * 60)}m`,
      card: "sleep",
      cls: ""
    });
  }
  day.weights.forEach((w) => {
    const parts = String(w.time || "08:00").split(":").map(Number);
    const hh = (parts[0] || 8) + (parts[1] || 0) / 60;
    events.push({
      hour: hh,
      time: w.time || "08:00",
      title: w.kind === "morning" ? "晨重（基准）" : "晚重测量",
      sub: "#体重",
      val: `${toDisplayWeight(w.kg).toFixed(1)} ${u}`,
      card: "weight",
      cls: w.kind === "evening" ? "is-amber" : ""
    });
  });
  day.drinks.forEach((dr) => {
    events.push({
      hour: Number(dr.hour) || 12,
      time: dr.time,
      title: dr.name,
      sub: "饮品时刻",
      val: dr.type === "milktea" ? "奶茶" : "咖啡",
      card: "coffee",
      cls: "is-amber"
    });
  });
  if (day.studyMin > 0) events.push({ hour: 15, time: "全天", title: "专注学习累计", sub: "#专注", val: fmtDur(day.studyMin), card: "study", cls: "" });
  if (day.waterMl > 0) events.push({ hour: 16.5, time: "全天", title: "饮水进度", sub: `${Math.round(day.waterMl / 250)}/8 杯`, val: `${day.waterMl} ml`, card: "water", cls: "is-water" });
  if (day.screenMin > 0) {
    events.push({
      hour: 21,
      time: "全天",
      title: "手机娱乐时长",
      sub: day.androidScreenMin > 0 ? "安卓系统读取" : "累计记录",
      val: fmtDur(day.screenMin),
      card: "screen",
      cls: day.screenMin > dailyState.prefs.screenBudgetMin ? "is-danger" : "is-amber"
    });
  }
  events.sort((a, b) => a.hour - b.hour);

  return `
    <div class="daily-group-head"><span>今日节律时间轴</span><small>可在 ··· 调整顺序</small></div>
    <section class="daily-timeline-card">
      ${events.length ? `
        <div class="daily-tl-list">
          ${events.map((e) => `
            <div class="daily-tl-item ${e.cls}" data-daily-card="${e.card}">
              <span class="daily-tl-time tabular">${escHtml(e.time)}</span>
              <span class="daily-tl-body">${escHtml(e.title)}<em>${escHtml(e.sub)}</em></span>
              <span class="daily-tl-val tabular">${escHtml(e.val)}</span>
            </div>
          `).join("")}
        </div>
      ` : `<div class="daily-m-sub">写下几条日常小记或使用上方快捷微调后，全天节律会自动按时间轴串联呈现。</div>`}
    </section>
  `;
}

function buildNotesModule(day, isToday) {
  const notes = day.notes || [];
  return `
    <section class="daily-notes-box" id="daily-notes-section">
      <div class="daily-notes-head">
        <strong>${isToday ? "今日" : day.fullDate}日常小记（${notes.length}）</strong>
        <button type="button" class="daily-write-btn" id="daily-inline-write-btn">＋ 再写一条小记</button>
      </div>
      ${notes.length ? notes.slice().reverse().map((n) => `
        <div class="daily-note-item ${dailyState.highlightNoteId === n.id ? "is-highlight" : ""}" id="daily-note-${escHtml(n.id)}" data-daily-goto-note="${escHtml(n.id)}">
          <div class="daily-ln-meta">
            <span class="tabular">${escHtml(n.time)} · ${n.tags.map((t) => `#${escHtml(t)}`).join(" ")}</span>
            <span class="daily-ln-parsed">→ ${escHtml(n.parsed)}</span>
          </div>
          <div class="daily-ln-text">${escHtml(n.text)}</div>
        </div>
      `).join("") : `<div class="daily-m-sub">当日暂无关联的日常小记，点击右上角「再写一条小记」即可自动同步到此页。</div>`}
    </section>
  `;
}

export function renderDailyWorkspace() {
  const todayYmd = toLocalYmd(new Date());
  if (!dailyState.selectedDate) dailyState.selectedDate = todayYmd;

  // On-demand native Android query if granted & stale (>60s)
  if (hasNativeUsageBridge() && hasNativeUsagePermission()) {
    const cached = dailyState.androidUsageByDate[dailyState.selectedDate];
    if (!cached || Date.now() - (cached.fetchedAt || 0) > 60000) {
      queryNativeUsageForDate(dailyState.selectedDate);
    }
  }

  const windowYmds = getWindowDates(dailyState.selectedDate);
  const windowModels = windowYmds.map((ymd) => computeDayModel(ymd));
  const activeDay = windowModels.find((d) => d.ymd === dailyState.selectedDate) || computeDayModel(dailyState.selectedDate);
  const prevYmd = addDaysYmd(dailyState.selectedDate, -1);
  const prevDay = windowModels.find((d) => d.ymd === prevYmd) || computeDayModel(prevYmd);

  const isOnToday = dailyState.selectedDate === todayYmd;
  const relLabel = getRelativeDayLabel(dailyState.selectedDate, todayYmd);

  const moduleHtmlMap = {
    kpi: () => buildKpiModule(activeDay, prevDay),
    body: () => buildBodyModule(activeDay, prevDay, windowModels),
    activity: () => buildActivityModule(activeDay),
    coffee: () => buildCoffeeModule(activeDay),
    timeline: () => buildTimelineModule(activeDay),
    notes: () => buildNotesModule(activeDay, isOnToday)
  };

  const kpiIsFirst = dailyState.modules.filter((m) => m.visible)[0]?.id === "kpi";

  return `
    <div class="daily-workspace" id="daily-workspace">
      <div class="daily-desktop-head">
        <div>
          <span class="eyebrow">DAILY RHYTHM</span>
          <h1>日常</h1>
        </div>
        <div class="daily-desktop-actions">
          <button type="button" class="button quiet" id="daily-desk-order">模块顺序</button>
          <button type="button" class="button quiet" id="daily-desk-android">娱乐应用</button>
          <button type="button" class="button primary" id="daily-desk-write">＋ 再写一条小记</button>
        </div>
      </div>

      <section class="daily-week-bar ${kpiIsFirst ? "is-overlap-stage" : ""}" id="daily-week-bar" aria-label="一周焦点视图">
        <div class="daily-wf-header">
          <button type="button" class="daily-wf-left tabular" id="daily-wf-date-btn" title="选择查看日期">
            <span>${activeDay.fullDate}</span>
            <small>${activeDay.weekday}</small>
          </button>
          <button type="button" class="daily-wf-right ${isOnToday ? "is-on-today" : ""}" id="daily-wf-today-btn">
            ${isOnToday ? relLabel : `${relLabel} · 回今天`}
          </button>
        </div>
        <div class="daily-wf-grid">
          ${windowModels.map((d) => {
            const f = computeDayFocus(d);
            const sel = d.ymd === dailyState.selectedDate;
            const isT = d.ymd === todayYmd;
            return `
              <button type="button" class="daily-wf-day ${sel ? "is-selected" : ""} ${isT ? "is-today" : ""}" data-daily-date="${d.ymd}" title="${d.fullDate} ${d.weekday}">
                <span class="daily-wf-dow">${d.dow}</span>
                <span class="daily-wf-sq lv-${f.level} tabular">${d.dayNum}</span>
              </button>
            `;
          }).join("")}
        </div>
      </section>

      <div class="daily-swipe-body" id="daily-swipe-body">
        ${dailyState.modules
          .filter((m) => m.visible && moduleHtmlMap[m.id])
          .map((m) => `<div class="daily-module-block" data-daily-mod="${m.id}">${moduleHtmlMap[m.id]()}</div>`)
          .join("")}
      </div>
    </div>
  `;
}

/* ============================================================
   INTERACTION BINDING & SILENT HORIZONTAL SWIPE
   ============================================================ */
function triggerPulse(cardId, label) {
  dailyState.pulsingCard = cardId;
  dailyState.popFeedback = { cardId, text: label };
  setTimeout(() => {
    if (dailyState.pulsingCard === cardId) dailyState.pulsingCard = "";
    if (dailyState.popFeedback?.cardId === cardId) dailyState.popFeedback = null;
  }, 950);
}

function selectDailyDate(nextYmd, dir = "none") {
  const todayYmd = toLocalYmd(new Date());
  if (diffDaysYmd(nextYmd, todayYmd) < 0) return; // Don't swipe into the future
  const bodyEl = document.getElementById("daily-swipe-body");
  const outX = dir === "right" ? 30 : (dir === "left" ? -30 : 0);
  if (bodyEl && outX !== 0) {
    bodyEl.style.opacity = "0.32";
    bodyEl.style.transform = `translateX(${outX}px)`;
    setTimeout(() => {
      dailyState.selectedDate = nextYmd;
      ctx?.render?.();
    }, 110);
  } else {
    dailyState.selectedDate = nextYmd;
    ctx?.render?.();
  }
}

function handleQuickAction(action) {
  const ymd = dailyState.selectedDate;
  if (action === "steps") {
    upsertDailyLog(ymd, (d) => { d.stepsDelta = Number(d.stepsDelta || 0) + 1000; });
    triggerPulse("steps", "+1,000 步");
    ctx?.render?.();
  } else if (action === "study") {
    upsertDailyLog(ymd, (d) => { d.studyDeltaMin = Number(d.studyDeltaMin || 0) + 30; });
    triggerPulse("study", "+30m");
    ctx?.render?.();
  } else if (action === "water") {
    upsertDailyLog(ymd, (d) => {
      if (d.waterOverrideMl != null) d.waterOverrideMl = Number(d.waterOverrideMl) + 250;
      else d.waterDeltaMl = Number(d.waterDeltaMl || 0) + 250;
    });
    triggerPulse("water", "+250ml");
    ctx?.render?.();
  } else if (action === "screen") {
    upsertDailyLog(ymd, (d) => { d.screenDeltaMin = Number(d.screenDeltaMin || 0) + 30; });
    triggerPulse("screen", "+30m");
    ctx?.render?.();
  }
}

function attachSilentSwipe(bodyEl) {
  if (dailyState.swipeCleanup) {
    dailyState.swipeCleanup();
    dailyState.swipeCleanup = null;
  }
  if (!bodyEl) return;

  let startX = 0;
  let startY = 0;
  let dx = 0;
  let tracking = false;
  let lockedH = false;

  const onStart = (x, y, target) => {
    if (target?.closest?.("button, input, textarea, a")) return;
    startX = x;
    startY = y;
    dx = 0;
    tracking = true;
    lockedH = false;
  };

  const onMove = (x, y, ev) => {
    if (!tracking) return;
    const curDx = x - startX;
    const curDy = y - startY;
    if (!lockedH) {
      if (Math.abs(curDy) > 14 && Math.abs(curDy) > Math.abs(curDx)) {
        tracking = false;
        return;
      }
      if (Math.abs(curDx) > 16 && Math.abs(curDx) > Math.abs(curDy) * 1.25) {
        lockedH = true;
        bodyEl.classList.add("is-dragging");
      } else {
        return;
      }
    }
    if (ev && ev.cancelable) ev.preventDefault();
    const todayYmd = toLocalYmd(new Date());
    const atToday = dailyState.selectedDate === todayYmd && curDx < 0;
    dx = atToday ? curDx * 0.2 : Math.max(-96, Math.min(96, curDx * 0.68));
    bodyEl.style.transform = `translateX(${dx.toFixed(1)}px)`;
  };

  const onEnd = () => {
    if (!tracking) return;
    tracking = false;
    bodyEl.classList.remove("is-dragging");
    if (!lockedH) return;
    const todayYmd = toLocalYmd(new Date());
    if (dx > 46) {
      selectDailyDate(addDaysYmd(dailyState.selectedDate, -1), "right");
    } else if (dx < -46 && dailyState.selectedDate < todayYmd) {
      selectDailyDate(addDaysYmd(dailyState.selectedDate, 1), "left");
    } else {
      bodyEl.style.transform = "translateX(0)";
    }
  };

  const ts = (e) => e.touches?.[0] && onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  const tm = (e) => e.touches?.[0] && onMove(e.touches[0].clientX, e.touches[0].clientY, e);
  const te = () => onEnd();
  const md = (e) => { if (e.button === 0) onStart(e.clientX, e.clientY, e.target); };
  const mm = (e) => { if (tracking) onMove(e.clientX, e.clientY, e); };
  const mu = () => onEnd();

  bodyEl.addEventListener("touchstart", ts, { passive: true });
  bodyEl.addEventListener("touchmove", tm, { passive: false });
  bodyEl.addEventListener("touchend", te);
  bodyEl.addEventListener("mousedown", md);
  window.addEventListener("mousemove", mm);
  window.addEventListener("mouseup", mu);

  dailyState.swipeCleanup = () => {
    bodyEl.removeEventListener("touchstart", ts);
    bodyEl.removeEventListener("touchmove", tm);
    bodyEl.removeEventListener("touchend", te);
    bodyEl.removeEventListener("mousedown", md);
    window.removeEventListener("mousemove", mm);
    window.removeEventListener("mouseup", mu);
  };
}

export function bindDailyWorkspace() {
  const root = document.getElementById("daily-workspace");
  if (!root) {
    if (dailyState.swipeCleanup) {
      dailyState.swipeCleanup();
      dailyState.swipeCleanup = null;
    }
    return;
  }

  const todayYmd = toLocalYmd(new Date());

  root.querySelector("#daily-desk-order")?.addEventListener("click", () => openDailyOrderSheet());
  root.querySelector("#daily-desk-android")?.addEventListener("click", () => openDailyAndroidUsageSheet());
  root.querySelector("#daily-desk-write")?.addEventListener("click", () => openDailyQuickNoteSheet());

  root.querySelector("#daily-wf-date-btn")?.addEventListener("click", () => openDailyDatePickerSheet());
  root.querySelector("#daily-wf-today-btn")?.addEventListener("click", () => {
    if (dailyState.selectedDate !== todayYmd) selectDailyDate(todayYmd, "left");
  });

  root.querySelectorAll("[data-daily-date]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.dailyDate;
      if (target && target !== dailyState.selectedDate) {
        selectDailyDate(target, target < dailyState.selectedDate ? "right" : "left");
      }
    });
  });

  root.querySelectorAll("[data-daily-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.dailyJump;
      const target = document.getElementById(`daily-card-${id}`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      else openDailyDetailSheet(id);
    });
  });

  root.querySelectorAll("[data-daily-card]").forEach((cardEl) => {
    cardEl.addEventListener("click", (e) => {
      if (e.target.closest("[data-daily-quick], [data-daily-buji], [data-daily-cup]")) return;
      openDailyDetailSheet(cardEl.dataset.dailyCard);
    });
  });

  root.querySelectorAll("[data-daily-buji]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openDailyBujiSheet(btn.dataset.dailyBuji);
    });
  });

  root.querySelectorAll("[data-daily-quick]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleQuickAction(btn.dataset.dailyQuick);
    });
  });

  root.querySelectorAll("[data-daily-cup]").forEach((cupBtn) => {
    cupBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = parseInt(cupBtn.dataset.dailyCup, 10);
      const day = computeDayModel(dailyState.selectedDate);
      const curCups = Math.round(day.waterMl / 250);
      const nextCups = idx === curCups ? Math.max(0, idx - 1) : idx;
      const noteWater = day.waterMl - (getDailyLogEntry(dailyState.selectedDate)?.data?.waterOverrideMl ?? (getDailyLogEntry(dailyState.selectedDate)?.data?.waterDeltaMl || 0));
      const desiredTotal = nextCups * 250;
      upsertDailyLog(dailyState.selectedDate, (d) => {
        d.waterOverrideMl = Math.max(0, desiredTotal - Math.max(0, noteWater));
        d.waterDeltaMl = 0;
      });
      triggerPulse("water", `${desiredTotal}ml`);
      ctx?.render?.();
    });
  });

  root.querySelector("#daily-inline-write-btn")?.addEventListener("click", () => openDailyQuickNoteSheet());

  root.querySelectorAll("[data-daily-goto-note]").forEach((item) => {
    item.addEventListener("click", () => {
      const nid = item.dataset.dailyGotoNote;
      if (nid) ctx?.jumpToNoteById?.(nid);
    });
  });

  attachSilentSwipe(root.querySelector("#daily-swipe-body"));
}

/* ============================================================
   UNIFIED OVERLAY SHEETS (Hosted via #daily-sheet-modal in OverlayStore!)
   ============================================================ */
function openDailySheet(titleHtml, bodyHtml) {
  const titleEl = document.getElementById("daily-sheet-title");
  const bodyEl = document.getElementById("daily-sheet-body");
  if (!titleEl || !bodyEl) return;
  titleEl.innerHTML = titleHtml;
  bodyEl.innerHTML = bodyHtml;
  ctx?.showModal?.("daily-sheet-modal", { expectKeyboard: false });
}

function closeDailySheet() {
  ctx?.closeModal?.("daily-sheet-modal");
}

function renderSheetLinkedNotesBlock(day, metricKey) {
  const notes = day.notesByMetric?.[metricKey] || [];
  const labelMap = { weight: "体重", sleep: "睡眠", steps: "步数", screen: "娱乐", water: "喝水", study: "专注", coffee: "饮品" };
  const tagTitle = labelMap[metricKey] || "日常";
  return `
    <div class="daily-sheet-card daily-linked-card">
      <div class="daily-sheet-row-head">
        <span class="daily-m-title" style="display:inline-flex;align-items:center;gap:6px;">
          <span>关联小记</span>
          <span class="daily-count-pill">${notes.length}</span>
        </span>
        <button type="button" class="daily-buji-btn is-sage" data-ds-write="${metricKey}">＋ 记一条 #${tagTitle}</button>
      </div>
      ${notes.length ? notes.map((n) => `
        <div class="daily-note-item" data-ds-loc-note="${escHtml(n.id)}">
          <div class="daily-ln-meta">
            <span class="tabular">${day.fullDate} ${escHtml(n.time)} · ${n.tags.map((t) => `#${escHtml(t)}`).join(" ")}</span>
            <span class="daily-ln-parsed">${escHtml(n.parsed)}</span>
          </div>
          <div class="daily-ln-text">${escHtml(n.text)}</div>
          <div class="daily-ln-actions">
            <span class="daily-ln-link" data-ds-loc-note="${escHtml(n.id)}">定位本页 ↘</span>
            <span class="daily-ln-link is-muted" data-ds-goto-note="${escHtml(n.id)}">前往「小记」 ↗</span>
          </div>
        </div>
      `).join("") : `<div class="daily-m-sub" style="margin-top:6px;">当日暂无 #${tagTitle} 关联小记</div>`}
    </div>
  `;
}

function bindSheetLinkedNotes() {
  const bodyEl = document.getElementById("daily-sheet-body");
  if (!bodyEl) return;
  bodyEl.querySelectorAll("[data-ds-loc-note]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-ds-goto-note]")) return;
      const nid = el.dataset.dsLocNote;
      closeDailySheet();
      dailyState.highlightNoteId = nid;
      ctx?.render?.();
      requestAnimationFrame(() => {
        const target = document.getElementById(`daily-note-${nid}`);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      setTimeout(() => {
        if (dailyState.highlightNoteId === nid) {
          dailyState.highlightNoteId = "";
          ctx?.render?.();
        }
      }, 2400);
    });
  });
  bodyEl.querySelectorAll("[data-ds-goto-note]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const nid = el.dataset.dsGotoNote;
      closeDailySheet();
      if (nid) ctx?.jumpToNoteById?.(nid);
    });
  });
  bodyEl.querySelectorAll("[data-ds-write]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mKey = btn.dataset.dsWrite;
      const defTag = (DAILY_METRIC_TAGS[mKey] || ["体重"])[0];
      openDailyQuickNoteSheet([defTag]);
    });
  });
}

/* Metric Detail Sheet (Weight: 关联小记 at BOTTOM; All Others: 关联小记 at TOP!) */
function openDailyDetailSheet(cardId) {
  if (cardId === "screen") {
    openDailyAndroidUsageSheet();
    return;
  }
  const ymd = dailyState.selectedDate;
  const windowYmds = getWindowDates(ymd);
  const windowModels = windowYmds.map((d) => computeDayModel(d));
  const day = windowModels.find((d) => d.ymd === ymd) || computeDayModel(ymd);

  if (cardId === "weight") {
    const wNow = computeWeightSummary(day.weights, dailyState.prefs.weightMode);
    const u = weightUnitStr();
    openDailySheet(`${ICONS.weight} 体重汇总（${day.fullDate}）`, `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:8px;">
          <span class="daily-m-title">统计口径</span>
          <div class="daily-pill-row">
            <button type="button" class="daily-cat-pill ${dailyState.prefs.weightUnit === "kg" ? "active" : ""}" data-dw-unit="kg">按千克 (kg)</button>
            <button type="button" class="daily-cat-pill ${dailyState.prefs.weightUnit === "jin" ? "active" : ""}" data-dw-unit="jin">按斤</button>
          </div>
        </div>
        <div class="daily-seg-2x2">
          <button type="button" class="daily-seg-btn ${dailyState.prefs.weightMode === "range" ? "active" : ""}" data-dw-mode="range">上下限区间条</button>
          <button type="button" class="daily-seg-btn ${dailyState.prefs.weightMode === "morning" ? "active" : ""}" data-dw-mode="morning">优先晨重</button>
          <button type="button" class="daily-seg-btn ${dailyState.prefs.weightMode === "avg" ? "active" : ""}" data-dw-mode="avg">每日均值</button>
          <button type="button" class="daily-seg-btn ${dailyState.prefs.weightMode === "morningOnly" ? "active" : ""}" data-dw-mode="morningOnly">仅晨重</button>
        </div>
        <div class="daily-chart-wrap" style="margin-top:11px;">${renderWeightChartSVG(windowModels, dailyState.prefs.weightMode, ymd, 120)}</div>
      </div>

      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:6px;">
          <span class="daily-m-title">当日称重记录</span>
          <button type="button" class="daily-buji-btn" id="daily-detail-w-buji">＋ 补记一笔</button>
        </div>
        ${day.weights.length ? day.weights.map((w) => `
          <div class="daily-kv-row">
            <span>${escHtml(w.time)} · ${w.kind === "morning" ? "晨重（优先基准）" : (w.kind === "evening" ? "晚重" : "称重")}</span>
            <b class="tabular">${toDisplayWeight(w.kg).toFixed(1)} ${u} <small>(${dailyState.prefs.weightUnit === "jin" ? `${w.kg.toFixed(1)}kg` : `${(w.kg * 2).toFixed(1)}斤`})</small></b>
          </div>
        `).join("") : `<div class="daily-m-sub">当日暂无称重记录</div>`}
        ${wNow.morning !== null && wNow.evening !== null ? `<div class="daily-m-sub tabular" style="margin-top:8px;">日均值 <b>${toDisplayWeight(wNow.avg).toFixed(1)} ${u}</b> · 日内差 <b>+${(toDisplayWeight(wNow.evening) - toDisplayWeight(wNow.morning)).toFixed(1)} ${u}</b></div>` : ""}
      </div>

      ${renderSheetLinkedNotesBlock(day, "weight")}
    `);

    const bodyEl = document.getElementById("daily-sheet-body");
    bodyEl?.querySelectorAll("[data-dw-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dailyState.prefs.weightUnit = btn.dataset.dwUnit;
        savePrefs();
        ctx?.render?.();
        openDailyDetailSheet("weight");
      });
    });
    bodyEl?.querySelectorAll("[data-dw-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dailyState.prefs.weightMode = btn.dataset.dwMode;
        savePrefs();
        ctx?.render?.();
        openDailyDetailSheet("weight");
      });
    });
    bodyEl?.querySelector("#daily-detail-w-buji")?.addEventListener("click", () => openDailyBujiSheet("weight"));
    bindSheetLinkedNotes();
    return;
  }

  const titleMap = { sleep: "睡眠详情", steps: "走路步数详情", water: "喝水详情", study: "专注学习详情", coffee: "咖啡 / 奶茶时刻" };
  let summaryBlock = "";
  if (cardId === "sleep") {
    summaryBlock = `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:6px;">
          <span class="daily-m-title">当日作息汇总</span>
          <button type="button" class="daily-buji-btn" id="daily-detail-open-buji">补记睡眠</button>
        </div>
        <div class="daily-m-big tabular" style="font-size:23px;">${day.sleep ? `${Math.floor(day.sleep.hours)}h ${Math.round((day.sleep.hours % 1) * 60)}m` : "当日待记"}</div>
        <div class="daily-m-sub tabular" style="margin-top:4px;">${day.sleep ? `${fmtClock(day.sleep.bed)} 入睡 → ${fmtClock(day.sleep.wake)} 起床 · ${escHtml(day.sleep.quality || "良好")}` : "发 #睡眠 小记或点击上方补记"}</div>
        <div class="daily-chart-wrap">${renderSleepChartSVG(windowModels, ymd, 92)}</div>
      </div>`;
  } else if (cardId === "steps") {
    summaryBlock = `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:4px;">
          <span class="daily-m-title">当日步数统计</span>
          <button type="button" class="daily-q-pill" id="daily-detail-add-steps">+1,000 步</button>
        </div>
        <div class="daily-m-big tabular" style="font-size:23px;">${day.steps.toLocaleString()} <span class="daily-m-unit">步</span></div>
        <div class="daily-m-sub tabular" style="margin-top:4px;">目标 ${dailyState.prefs.stepsGoal.toLocaleString()} 步 · 达成 ${Math.round((day.steps / dailyState.prefs.stepsGoal) * 100)}%</div>
      </div>`;
  } else if (cardId === "study") {
    summaryBlock = `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:4px;">
          <span class="daily-m-title">当日专注学习</span>
          <button type="button" class="daily-q-pill" id="daily-detail-add-study">+30m 专注</button>
        </div>
        <div class="daily-m-big tabular" style="font-size:23px;">${fmtDur(day.studyMin)}</div>
        <div class="daily-m-sub tabular" style="margin-top:4px;">目标 ${fmtDur(dailyState.prefs.studyGoalMin)} · 达成 ${Math.round((day.studyMin / dailyState.prefs.studyGoalMin) * 100)}%</div>
      </div>`;
  } else if (cardId === "water") {
    summaryBlock = `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:4px;">
          <span class="daily-m-title">当日饮水进度</span>
          <button type="button" class="daily-q-pill tone-water" id="daily-detail-add-water">+250ml</button>
        </div>
        <div class="daily-m-big tabular" style="font-size:23px;">${day.waterMl} <span class="daily-m-unit">ml</span></div>
        <div class="daily-m-sub tabular" style="margin-top:4px;">${Math.round(day.waterMl / 250)} / 8 杯 · 目标 ${dailyState.prefs.waterGoalMl} ml</div>
      </div>`;
  } else if (cardId === "coffee") {
    summaryBlock = `
      <div class="daily-sheet-card">
        <div class="daily-sheet-row-head" style="margin-bottom:6px;">
          <span class="daily-m-title">当日饮用记录</span>
          <button type="button" class="daily-buji-btn" id="daily-detail-open-buji">补记一杯</button>
        </div>
        ${day.drinks.length ? day.drinks.map((d) => `
          <div class="daily-kv-row">
            <span>${d.type === "milktea" ? "🧋" : "☕"} ${escHtml(d.name)}</span>
            <b class="tabular">${escHtml(d.time)}</b>
          </div>
        `).join("") : `<div class="daily-m-sub">当日暂无咖啡或奶茶记录</div>`}
      </div>`;
  }

  openDailySheet(`${titleMap[cardId] || "数据详情"} · ${day.fullDate}`, `
    ${renderSheetLinkedNotesBlock(day, cardId)}
    ${summaryBlock}
  `);

  const bodyEl = document.getElementById("daily-sheet-body");
  bodyEl?.querySelector("#daily-detail-open-buji")?.addEventListener("click", () => openDailyBujiSheet(cardId));
  bodyEl?.querySelector("#daily-detail-add-steps")?.addEventListener("click", () => { handleQuickAction("steps"); openDailyDetailSheet("steps"); });
  bodyEl?.querySelector("#daily-detail-add-study")?.addEventListener("click", () => { handleQuickAction("study"); openDailyDetailSheet("study"); });
  bodyEl?.querySelector("#daily-detail-add-water")?.addEventListener("click", () => { handleQuickAction("water"); openDailyDetailSheet("water"); });
  bindSheetLinkedNotes();
}

/* Android Entertainment App Usage Sheet (关联小记 at TOP + Concise 1-Line Banner + Search!) */
export function openDailyAndroidUsageSheet() {
  const ymd = dailyState.selectedDate;
  const nativeAvailable = hasNativeUsageBridge();
  const nativeGranted = hasNativeUsagePermission();
  if (nativeAvailable && nativeGranted) {
    queryNativeUsageForDate(ymd);
  }
  const day = computeDayModel(ymd);
  const allApps = getAppsListForDate(ymd);
  const q = dailyState.androidSearchQuery.trim().toLowerCase();
  const cat = dailyState.androidCatFilter;
  const filtered = allApps.filter((a) => {
    const matchCat = cat === "all" || a.categoryKey === cat;
    const matchQ = !q || a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  const checkedMins = allApps
    .filter((a) => dailyState.androidSelectedPkgs.has(a.packageName))
    .reduce((sum, a) => sum + (Number(a.minutes) || 0), 0);

  openDailySheet("手机娱乐 · 安卓应用使用时间", `
    ${renderSheetLinkedNotesBlock(day, "screen")}

    <div class="daily-perf-banner">
      <span>⚡ 零后台耗电 · 零运行拖慢</span>
      <span class="tabular" style="font-size:11.5px;">${nativeGranted ? `已选合计 ${fmtDur(checkedMins)}` : (nativeAvailable ? "未开启授权" : "安卓外壳可用")}</span>
    </div>

    ${nativeAvailable && !nativeGranted ? `
      <div class="daily-sheet-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <span class="daily-m-sub" style="color:#2b322d;">首次使用需在系统开启「使用情况访问权限」</span>
        <button type="button" class="daily-buji-btn is-sage" id="daily-open-android-perm">去开启</button>
      </div>
    ` : ""}

    <div class="daily-app-search">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8b918b" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="daily-android-search-input" type="search" value="${escHtml(dailyState.androidSearchQuery)}" placeholder="检索本机应用：抖音、快手、游戏…" autocomplete="off" />
      ${dailyState.androidSearchQuery ? `<button type="button" id="daily-android-search-clear" class="daily-clear-btn" aria-label="清空">✕</button>` : ""}
    </div>

    <div class="daily-pill-row">
      <button type="button" class="daily-cat-pill ${cat === "all" ? "active" : ""}" data-da-cat="all">全部 (${allApps.length})</button>
      <button type="button" class="daily-cat-pill ${cat === "video" ? "active" : ""}" data-da-cat="video">短视频</button>
      <button type="button" class="daily-cat-pill ${cat === "game" ? "active" : ""}" data-da-cat="game">手机游戏</button>
      <button type="button" class="daily-cat-pill ${cat === "social" ? "active" : ""}" data-da-cat="social">社交影音</button>
    </div>

    <div class="daily-order-card">
      ${filtered.length ? filtered.map((app) => {
        const checked = dailyState.androidSelectedPkgs.has(app.packageName);
        return `
          <div class="daily-app-row">
            <div class="daily-app-info">
              <div class="daily-app-name">
                <span>${escHtml(app.name)}</span>
                <span class="daily-app-cat ${app.categoryKey === "video" ? "is-video" : (app.categoryKey === "game" ? "is-game" : "")}">${escHtml(app.category)}</span>
              </div>
              <div class="daily-m-sub tabular">${nativeGranted ? `当日使用 ${fmtDur(app.minutes)}` : "在安卓外壳授权后自动读取时长"}</div>
            </div>
            <button type="button" class="daily-switch ${checked ? "on" : ""}" data-da-pkg="${escHtml(app.packageName)}" aria-pressed="${checked}"></button>
          </div>
        `;
      }).join("") : `<div class="daily-m-sub" style="padding:16px;text-align:center;">未检索到匹配应用，可尝试输入「抖音」「快手」「游戏」</div>`}
    </div>
  `);

  bindSheetLinkedNotes();
  const bodyEl = document.getElementById("daily-sheet-body");
  bodyEl?.querySelector("#daily-open-android-perm")?.addEventListener("click", () => {
    try { getNativeBridge()?.openUsageStatsSettings?.(); } catch { /* ignore */ }
  });
  const inp = bodyEl?.querySelector("#daily-android-search-input");
  inp?.addEventListener("input", () => {
    dailyState.androidSearchQuery = inp.value;
    const pos = inp.selectionStart;
    openDailyAndroidUsageSheet();
    const nextInp = document.getElementById("daily-android-search-input");
    if (nextInp) { nextInp.focus(); try { nextInp.setSelectionRange(pos, pos); } catch { /* ignore */ } }
  });
  bodyEl?.querySelector("#daily-android-search-clear")?.addEventListener("click", () => {
    dailyState.androidSearchQuery = "";
    openDailyAndroidUsageSheet();
  });
  bodyEl?.querySelectorAll("[data-da-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      dailyState.androidCatFilter = btn.dataset.daCat;
      openDailyAndroidUsageSheet();
    });
  });
  bodyEl?.querySelectorAll("[data-da-pkg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pkg = btn.dataset.daPkg;
      if (dailyState.androidSelectedPkgs.has(pkg)) dailyState.androidSelectedPkgs.delete(pkg);
      else dailyState.androidSelectedPkgs.add(pkg);
      saveAndroidSelectedPkgs();
      ctx?.render?.();
      openDailyAndroidUsageSheet();
    });
  });
}

/* Dedicated Backfill (补记) Sheet for Weight / Sleep / Coffee */
function openDailyBujiSheet(metricKey) {
  const ymd = dailyState.selectedDate;
  const day = computeDayModel(ymd);

  if (metricKey === "weight") {
    let kind = day.weights.some((w) => w.kind === "morning") ? "evening" : "morning";
    let syncNote = true;
    const u = weightUnitStr();
    const latestKg = day.weights.length ? day.weights[day.weights.length - 1].kg : 65.0;
    const defVal = toDisplayWeight(latestKg).toFixed(1);

    openDailySheet(`${ICONS.weight} 补记体重 · ${day.fullDate}`, `
      <div class="daily-sheet-card daily-form-stack">
        <div class="daily-field">
          <label>称重时段</label>
          <div class="daily-seg-row">
            <button type="button" class="daily-seg-btn ${kind === "morning" ? "active" : ""}" data-db-wkind="morning">晨重（空腹优先）</button>
            <button type="button" class="daily-seg-btn ${kind === "evening" ? "active" : ""}" data-db-wkind="evening">晚重</button>
          </div>
        </div>
        <div class="daily-field">
          <label class="daily-field-head">
            <span>体重数值</span>
            <span class="daily-pill-row">
              <button type="button" class="daily-cat-pill ${dailyState.prefs.weightUnit === "kg" ? "active" : ""}" data-db-unit="kg">kg</button>
              <button type="button" class="daily-cat-pill ${dailyState.prefs.weightUnit === "jin" ? "active" : ""}" data-db-unit="jin">斤</button>
            </span>
          </label>
          <input class="daily-input tabular" id="daily-buji-wval" type="number" step="0.1" inputmode="decimal" value="${defVal}" placeholder="输入体重（${u}）" />
        </div>
        <div class="daily-switch-row">
          <span>同时生成一条 #体重 日常小记</span>
          <button type="button" class="daily-switch on" id="daily-buji-wsync"></button>
        </div>
        <button type="button" class="button primary daily-full-btn" id="daily-buji-wsave">保存补记</button>
      </div>
    `);

    const bodyEl = document.getElementById("daily-sheet-body");
    bodyEl?.querySelectorAll("[data-db-wkind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        kind = btn.dataset.dbWkind;
        bodyEl.querySelectorAll("[data-db-wkind]").forEach((x) => x.classList.toggle("active", x.dataset.dbWkind === kind));
      });
    });
    bodyEl?.querySelectorAll("[data-db-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextU = btn.dataset.dbUnit;
        if (nextU === dailyState.prefs.weightUnit) return;
        const inp = bodyEl.querySelector("#daily-buji-wval");
        const cur = parseFloat(inp?.value || "");
        dailyState.prefs.weightUnit = nextU;
        savePrefs();
        if (inp && Number.isFinite(cur)) inp.value = nextU === "jin" ? (cur * 2).toFixed(1) : (cur / 2).toFixed(1);
        bodyEl.querySelectorAll("[data-db-unit]").forEach((x) => x.classList.toggle("active", x.dataset.dbUnit === nextU));
        ctx?.render?.();
      });
    });
    bodyEl?.querySelector("#daily-buji-wsync")?.addEventListener("click", (e) => {
      syncNote = !syncNote;
      e.currentTarget.classList.toggle("on", syncNote);
    });
    bodyEl?.querySelector("#daily-buji-wsave")?.addEventListener("click", async () => {
      const rawVal = parseFloat(bodyEl.querySelector("#daily-buji-wval")?.value || "");
      const kg = fromInputWeight(rawVal);
      if (!kg || kg < 25 || kg > 250) {
        ctx?.showToast?.("请输入有效体重数值");
        return;
      }
      const now = new Date();
      const timeStr = kind === "morning" ? "07:30" : `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const disp = `${kind === "morning" ? "晨重" : "晚重"} ${rawVal.toFixed(1)}${weightUnitStr()}`;
      if (syncNote && ctx?.saveDailyNote) {
        await ctx.saveDailyNote(`补记${disp}`, ["体重"], ymd, timeStr);
      } else {
        upsertDailyLog(ymd, (d) => {
          if (!Array.isArray(d.weights)) d.weights = [];
          const idx = d.weights.findIndex((w) => w.kind === kind);
          const rec = { time: timeStr, kg, kind };
          if (idx >= 0) d.weights[idx] = rec; else d.weights.push(rec);
        });
      }
      triggerPulse("weight", disp);
      closeDailySheet();
      ctx?.render?.();
      ctx?.showToast?.(`已补记 ${disp}`);
    });
    return;
  }

  if (metricKey === "sleep") {
    let qual = day.sleep?.quality || "沉稳";
    let syncNote = true;
    const defBed = day.sleep ? fmtClock(day.sleep.bed) : "23:30";
    const defWake = day.sleep ? fmtClock(day.sleep.wake) : "07:15";

    openDailySheet(`${ICONS.sleep} 补记睡眠 · ${day.fullDate}`, `
      <div class="daily-sheet-card daily-form-stack">
        <div class="daily-2col-form">
          <div class="daily-field">
            <label>入睡时刻</label>
            <input class="daily-input tabular" id="daily-buji-sbed" type="time" value="${defBed}" />
          </div>
          <div class="daily-field">
            <label>起床时刻</label>
            <input class="daily-input tabular" id="daily-buji-swake" type="time" value="${defWake}" />
          </div>
        </div>
        <div class="daily-field">
          <label>睡眠体感</label>
          <div class="daily-seg-row">
            ${["沉稳", "良好", "浅眠", "疲惫"].map((q) => `<button type="button" class="daily-seg-btn ${qual === q ? "active" : ""}" data-db-squal="${q}">${q}</button>`).join("")}
          </div>
        </div>
        <div class="daily-switch-row">
          <span>同时生成一条 #睡眠 日常小记</span>
          <button type="button" class="daily-switch on" id="daily-buji-ssync"></button>
        </div>
        <button type="button" class="button primary daily-full-btn" id="daily-buji-ssave">保存补记</button>
      </div>
    `);

    const bodyEl = document.getElementById("daily-sheet-body");
    bodyEl?.querySelectorAll("[data-db-squal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        qual = btn.dataset.dbSqual;
        bodyEl.querySelectorAll("[data-db-squal]").forEach((x) => x.classList.toggle("active", x.dataset.dbSqual === qual));
      });
    });
    bodyEl?.querySelector("#daily-buji-ssync")?.addEventListener("click", (e) => {
      syncNote = !syncNote;
      e.currentTarget.classList.toggle("on", syncNote);
    });
    bodyEl?.querySelector("#daily-buji-ssave")?.addEventListener("click", async () => {
      const bedVal = bodyEl.querySelector("#daily-buji-sbed")?.value || "23:30";
      const wakeVal = bodyEl.querySelector("#daily-buji-swake")?.value || "07:15";
      const [bh, bm] = bedVal.split(":").map(Number);
      const [wh, wm] = wakeVal.split(":").map(Number);
      let bedF = (bh || 0) + (bm || 0) / 60;
      if (bedF < 12) bedF += 24;
      const wakeF = (wh || 0) + (wm || 0) / 60;
      const hrs = Math.max(0.5, +((wakeF + 24) - bedF).toFixed(2));
      const durStr = `${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m`;
      if (syncNote && ctx?.saveDailyNote) {
        await ctx.saveDailyNote(`昨晚 ${bedVal} 睡，今早 ${wakeVal} 起（${qual}）`, ["睡眠"], ymd, wakeVal);
      } else {
        upsertDailyLog(ymd, (d) => {
          d.sleep = { bed: bedF, wake: wakeF, hours: hrs, quality: qual, napMin: 0 };
        });
      }
      triggerPulse("sleep", durStr);
      closeDailySheet();
      ctx?.render?.();
      ctx?.showToast?.(`已补记睡眠 ${durStr}`);
    });
    return;
  }

  if (metricKey === "coffee") {
    let dname = "冰美式";
    let dtype = "espresso";
    let syncNote = true;
    const now = new Date();
    const defT = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    openDailySheet(`${ICONS.coffee} 补记咖啡 / 奶茶 · ${day.fullDate}`, `
      <div class="daily-sheet-card daily-form-stack">
        <div class="daily-field">
          <label>选择饮品</label>
          <div class="daily-seg-2x2">
            <button type="button" class="daily-seg-btn active" data-db-drink="冰美式|espresso">☕ 冰美式</button>
            <button type="button" class="daily-seg-btn" data-db-drink="拿铁|espresso">☕ 拿铁</button>
            <button type="button" class="daily-seg-btn" data-db-drink="轻乳茶|milktea">🧋 轻乳茶</button>
            <button type="button" class="daily-seg-btn" data-db-drink="珍珠奶茶|milktea">🧋 珍珠奶茶</button>
          </div>
        </div>
        <div class="daily-field">
          <label>饮用时间</label>
          <input class="daily-input tabular" id="daily-buji-ctime" type="time" value="${defT}" />
        </div>
        <div class="daily-switch-row">
          <span>同时生成一条日常小记</span>
          <button type="button" class="daily-switch on" id="daily-buji-csync"></button>
        </div>
        <button type="button" class="button primary daily-full-btn" id="daily-buji-csave">保存补记</button>
      </div>
    `);

    const bodyEl = document.getElementById("daily-sheet-body");
    bodyEl?.querySelectorAll("[data-db-drink]").forEach((btn) => {
      btn.addEventListener("click", () => {
        [dname, dtype] = btn.dataset.dbDrink.split("|");
        bodyEl.querySelectorAll("[data-db-drink]").forEach((x) => x.classList.toggle("active", x === btn));
      });
    });
    bodyEl?.querySelector("#daily-buji-csync")?.addEventListener("click", (e) => {
      syncNote = !syncNote;
      e.currentTarget.classList.toggle("on", syncNote);
    });
    bodyEl?.querySelector("#daily-buji-csave")?.addEventListener("click", async () => {
      const tVal = bodyEl.querySelector("#daily-buji-ctime")?.value || defT;
      const [hh, mm] = tVal.split(":").map(Number);
      if (syncNote && ctx?.saveDailyNote) {
        const tag = dtype === "milktea" ? "奶茶" : "咖啡";
        await ctx.saveDailyNote(`${tVal} 喝了杯${dname}`, [tag], ymd, tVal);
      } else {
        upsertDailyLog(ymd, (d) => {
          if (!Array.isArray(d.drinks)) d.drinks = [];
          d.drinks.push({ time: tVal, hour: (hh || 0) + (mm || 0) / 60, name: dname, type: dtype });
        });
      }
      triggerPulse("coffee", `${dname} ${tVal}`);
      closeDailySheet();
      ctx?.render?.();
      ctx?.showToast?.(`已补记 ${tVal} ${dname}`);
    });
  }
}

/* Module Reorder & Visibility Settings Sheet */
export function openDailyOrderSheet() {
  openDailySheet("模块展示顺序设置", `
    <div class="daily-sheet-row-head" style="padding:0 2px;">
      <span class="daily-m-sub">拖拽 ⋮⋮ 或点击 ↑↓ 调整展示顺序</span>
      <button type="button" class="daily-text-btn" id="daily-reset-order-btn">恢复默认</button>
    </div>
    <div class="daily-order-card" id="daily-order-list">
      ${dailyState.modules.map((m, idx) => `
        <div class="daily-order-row" draggable="true" data-do-idx="${idx}">
          <div class="daily-order-left">
            <span class="daily-drag-grip" aria-hidden="true">⋮⋮</span>
            <div>
              <div class="daily-order-name">${escHtml(m.name)}</div>
              <div class="daily-m-sub">${escHtml(m.desc)}</div>
            </div>
          </div>
          <div class="daily-order-actions">
            <button type="button" class="daily-move-btn" data-do-up="${idx}" ${idx === 0 ? "disabled" : ""} aria-label="上移">↑</button>
            <button type="button" class="daily-move-btn" data-do-down="${idx}" ${idx === dailyState.modules.length - 1 ? "disabled" : ""} aria-label="下移">↓</button>
            <button type="button" class="daily-switch ${m.visible ? "on" : ""}" data-do-vis="${idx}" aria-label="显隐开关"></button>
          </div>
        </div>
      `).join("")}
    </div>
  `);

  const bodyEl = document.getElementById("daily-sheet-body");
  bodyEl?.querySelector("#daily-reset-order-btn")?.addEventListener("click", () => {
    dailyState.modules = DEFAULT_MODULES.map((m) => ({ ...m }));
    saveModules();
    ctx?.render?.();
    openDailyOrderSheet();
    ctx?.showToast?.("已恢复默认模块顺序");
  });
  bodyEl?.querySelectorAll("[data-do-up]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = parseInt(btn.dataset.doUp, 10);
      if (i <= 0) return;
      [dailyState.modules[i - 1], dailyState.modules[i]] = [dailyState.modules[i], dailyState.modules[i - 1]];
      saveModules();
      ctx?.render?.();
      openDailyOrderSheet();
    });
  });
  bodyEl?.querySelectorAll("[data-do-down]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = parseInt(btn.dataset.doDown, 10);
      if (i >= dailyState.modules.length - 1) return;
      [dailyState.modules[i + 1], dailyState.modules[i]] = [dailyState.modules[i], dailyState.modules[i + 1]];
      saveModules();
      ctx?.render?.();
      openDailyOrderSheet();
    });
  });
  bodyEl?.querySelectorAll("[data-do-vis]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = parseInt(btn.dataset.doVis, 10);
      dailyState.modules[i].visible = !dailyState.modules[i].visible;
      saveModules();
      ctx?.render?.();
      openDailyOrderSheet();
    });
  });

  let dragSrc = null;
  bodyEl?.querySelectorAll("#daily-order-list .daily-order-row").forEach((row) => {
    row.addEventListener("dragstart", () => { dragSrc = parseInt(row.dataset.doIdx, 10); row.classList.add("is-dragging"); });
    row.addEventListener("dragend", () => { row.classList.remove("is-dragging"); bodyEl.querySelectorAll(".is-drag-over").forEach((r) => r.classList.remove("is-drag-over")); });
    row.addEventListener("dragover", (e) => { e.preventDefault(); row.classList.add("is-drag-over"); });
    row.addEventListener("dragleave", () => row.classList.remove("is-drag-over"));
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      const target = parseInt(row.dataset.doIdx, 10);
      if (dragSrc === null || dragSrc === target) return;
      const [moved] = dailyState.modules.splice(dragSrc, 1);
      dailyState.modules.splice(target, 0, moved);
      saveModules();
      ctx?.render?.();
      openDailyOrderSheet();
    });
  });
}

/* Date Picker Sheet (Last 14 Days + Native Date Input) */
function openDailyDatePickerSheet() {
  const todayYmd = toLocalYmd(new Date());
  const recentYmds = [];
  for (let i = 0; i < 10; i += 1) recentYmds.push(addDaysYmd(todayYmd, -i));
  const u = weightUnitStr();

  openDailySheet("切换查看日期", `
    <div class="daily-sheet-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span class="daily-m-title">跳转到任意日期</span>
      <input type="date" id="daily-date-jump-input" class="daily-date-input" max="${todayYmd}" value="${dailyState.selectedDate}" />
    </div>
    <div class="daily-order-card">
      ${recentYmds.map((ymd) => {
        const d = computeDayModel(ymd);
        const w = computeWeightSummary(d.weights, dailyState.prefs.weightMode);
        const active = ymd === dailyState.selectedDate;
        const rel = getRelativeDayLabel(ymd, todayYmd);
        return `
          <div class="daily-app-row daily-date-pick-row ${active ? "is-active" : ""}" data-dp-ymd="${ymd}">
            <div>
              <div class="daily-order-name">${d.fullDate} · ${d.weekday}${rel === "今天" || rel === "昨天" ? `（${rel}）` : ""}</div>
              <div class="daily-m-sub tabular">体重 ${w.main !== null ? `${toDisplayWeight(w.main).toFixed(1)}${u}` : "—"} · 睡眠 ${d.sleep ? `${d.sleep.hours.toFixed(1)}h` : "—"} · 专注 ${fmtDur(d.studyMin)}</div>
            </div>
            ${active ? `<span style="color:#284638;font-weight:700;">✓</span>` : `<span class="daily-m-sub">${d.notes.length}条小记</span>`}
          </div>
        `;
      }).join("")}
    </div>
  `);

  const bodyEl = document.getElementById("daily-sheet-body");
  bodyEl?.querySelector("#daily-date-jump-input")?.addEventListener("change", (e) => {
    const val = e.currentTarget.value;
    if (val) {
      closeDailySheet();
      selectDailyDate(val, "none");
    }
  });
  bodyEl?.querySelectorAll("[data-dp-ymd]").forEach((row) => {
    row.addEventListener("click", () => {
      const target = row.dataset.dpYmd;
      closeDailySheet();
      selectDailyDate(target, target < dailyState.selectedDate ? "right" : "left");
    });
  });
}

/* Quick Daily Note Sheet ("再写一条小记 · 自动同步到日常") */
export function openDailyQuickNoteSheet(initialTags = ["体重"]) {
  const selectedTags = new Set(Array.isArray(initialTags) && initialTags.length ? initialTags : ["体重"]);
  const ymd = dailyState.selectedDate;
  const isToday = ymd === toLocalYmd(new Date());

  openDailySheet(`再写一条小记 · 同步至${isToday ? "今日" : formatYmdFull(ymd)}日常`, `
    <div class="daily-form-stack">
      <textarea class="daily-composer-textarea" id="daily-composer-input" placeholder="像平时写小记一样记录，发送后自动更新日常汇总（例如：今早空腹体重 65.4kg，或 15:30 喝了杯冰美式）"></textarea>
      <div class="daily-composer-tags">
        ${DAILY_CORE_TAGS.map((t) => `<button type="button" class="daily-ctag ${selectedTags.has(t) ? "active" : ""}" data-dc-tag="${t}"># ${t}</button>`).join("")}
      </div>
      <div class="daily-parse-preview" id="daily-composer-preview">
        <span>✨</span><span id="daily-composer-preview-text">自动识别日常标签中的体重 / 睡眠 / 步数 / 专注 / 饮品时刻</span>
      </div>
      <button type="button" class="button primary daily-full-btn" id="daily-composer-send">发送小记并同步到日常</button>
    </div>
  `);

  const bodyEl = document.getElementById("daily-sheet-body");
  const inp = bodyEl?.querySelector("#daily-composer-input");
  const previewTxt = bodyEl?.querySelector("#daily-composer-preview-text");

  const refreshPreview = () => {
    const res = parseNoteTextToDailySignals(inp?.value || "", [...selectedTags]);
    if (previewTxt) {
      previewTxt.innerHTML = res.length
        ? `将自动同步：<b>${res.map((r) => escHtml(r.label)).join(" · ")}</b>`
        : "自动识别日常标签中的体重 / 睡眠 / 步数 / 专注 / 饮品时刻";
    }
  };

  inp?.addEventListener("input", refreshPreview);
  bodyEl?.querySelectorAll("[data-dc-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = btn.dataset.dcTag;
      if (selectedTags.has(t)) selectedTags.delete(t); else selectedTags.add(t);
      btn.classList.toggle("active", selectedTags.has(t));
      refreshPreview();
    });
  });

  bodyEl?.querySelector("#daily-composer-send")?.addEventListener("click", async () => {
    const text = String(inp?.value || "").trim();
    if (!text) {
      ctx?.showToast?.("先输入小记内容吧");
      return;
    }
    const tags = selectedTags.size ? [...selectedTags] : ["随笔"];
    const signals = parseNoteTextToDailySignals(text, tags);
    if (ctx?.saveDailyNote) {
      await ctx.saveDailyNote(text, tags, ymd);
    }
    if (signals[0]) triggerPulse(signals[0].type, signals[0].label);
    closeDailySheet();
    ctx?.render?.();
    ctx?.showToast?.(signals.length ? `已自动同步到日常 · ${signals.map((s) => s.label).join(" · ")}` : "已保存日常小记");
  });

  refreshPreview();
  setTimeout(() => inp?.focus?.(), 120);
}

/* Topbar Menu State & Helpers */
export function getDailyTopbarMenuState() {
  return {
    weightUnit: dailyState.prefs.weightUnit,
    kpiDiff: dailyState.prefs.kpiDiff
  };
}

export function toggleDailyWeightUnit() {
  dailyState.prefs.weightUnit = dailyState.prefs.weightUnit === "jin" ? "kg" : "jin";
  savePrefs();
  ctx?.render?.();
  ctx?.showToast?.(`体重单位已切换为：${dailyState.prefs.weightUnit === "jin" ? "斤" : "千克 (kg)"}`);
}

export function toggleDailyKpiDiff(enabled) {
  dailyState.prefs.kpiDiff = Boolean(enabled);
  savePrefs();
  ctx?.render?.();
}

export function setDailyContext(context) {
  ctx = context;
  if (typeof window !== "undefined") {
    window.__tzNativeUsageResume = () => {
      if (hasNativeUsagePermission()) {
        queryNativeUsageForDate(dailyState.selectedDate);
        ctx?.render?.();
      }
    };
  }
}
