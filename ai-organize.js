// Tianzi AI Organizer client module:
// Supports cloud Supabase Edge Function proxy AND direct OpenAI-compatible calls
// for Aliyun DashScope (Qwen-Flash / Qwen-Plus), Volcengine Ark (Doubao),
// DeepSeek, Zhipu GLM-Flash (free), SiliconFlow free models, and custom endpoints.
// All direct API keys stay strictly in localStorage and never sync or export.

const AI_CONFIG_STORAGE_KEY = "tianzi.ai-organize.v1";

export const AI_CLOUD_PROVIDERS = Object.freeze({
  auto: {
    id: "auto",
    label: "自动选择",
    shortLabel: "自动选择",
    desc: "按云端已配置引擎自动挑选（优先阿里云通义极速版）",
    paid: false
  },
  aliyun_flash: {
    id: "aliyun_flash",
    label: "阿里云百炼 · 通义千问极速版",
    shortLabel: "通义极速",
    badge: "推荐",
    badgeKind: "rec",
    desc: "可复用阿里云语音密钥 · 约 0.9秒 · 约 0.4元/千条",
    paid: true
  },
  doubao: {
    id: "doubao",
    label: "火山方舟 · 豆包轻量版",
    shortLabel: "豆包轻量",
    desc: "国内首字响应最快 · 约 0.6秒 · 约 0.4元/千条",
    paid: true
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek · 深度求索",
    shortLabel: "DeepSeek",
    desc: "长段复杂口语拆解最准 · 闲时半价 · 约 1.5元/千条",
    paid: true
  },
  aliyun_plus: {
    id: "aliyun_plus",
    label: "阿里云百炼 · 通义千问 Plus",
    shortLabel: "通义 Plus",
    desc: "进阶理解与复杂时间推算 · 可复用阿里云密钥",
    paid: true
  },
  zhipu_free: {
    id: "zhipu_free",
    label: "智谱 · GLM-4-Flash",
    shortLabel: "智谱免费",
    badge: "免费",
    badgeKind: "free",
    desc: "长期 0 元免费调用 · 轻量快捷",
    paid: false
  },
  siliconflow_free: {
    id: "siliconflow_free",
    label: "硅基流动 · 免费开源模型",
    shortLabel: "硅基免费",
    badge: "免费",
    badgeKind: "free",
    desc: "可复用硅基流动语音密钥 · 0 元免费兜底",
    paid: false
  }
});

export const AI_DIRECT_PRESETS = Object.freeze({
  aliyun_flash: {
    id: "aliyun_flash",
    label: "阿里云百炼 · 通义极速版",
    shortLabel: "通义极速",
    badge: "推荐",
    badgeKind: "rec",
    desc: "国内直连快且稳定 · 约 0.4元/千条",
    apiUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    model: "qwen-flash",
    keyPlaceholder: "粘贴阿里云百炼 API Key（sk-...）"
  },
  doubao: {
    id: "doubao",
    label: "火山方舟 · 豆包轻量版",
    shortLabel: "豆包轻量",
    desc: "响应极快 · 模型栏可填方舟推理接入点 ID",
    apiUrl: "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    model: "doubao-1-5-lite-32k-250115",
    keyPlaceholder: "粘贴火山方舟 API Key"
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek 官方接口",
    shortLabel: "DeepSeek",
    desc: "复杂拆解质量高 · 夜间与周末节假日半价",
    apiUrl: "https://api.deepseek.com/chat/completions",
    model: "deepseek-chat",
    keyPlaceholder: "粘贴 DeepSeek API Key（sk-...）"
  },
  aliyun_plus: {
    id: "aliyun_plus",
    label: "阿里云百炼 · 通义千问 Plus",
    shortLabel: "通义 Plus",
    desc: "更强中文理解与长段总结",
    apiUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    model: "qwen-plus",
    keyPlaceholder: "粘贴阿里云百炼 API Key（sk-...）"
  },
  zhipu_free: {
    id: "zhipu_free",
    label: "智谱开放平台 · GLM-4-Flash",
    shortLabel: "智谱免费",
    badge: "免费",
    badgeKind: "free",
    desc: "永久免费调用 · 填智谱 API Key 即可",
    apiUrl: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    model: "glm-4-flash",
    keyPlaceholder: "粘贴智谱开放平台 API Key"
  },
  siliconflow_free: {
    id: "siliconflow_free",
    label: "硅基流动 · 免费对话模型",
    shortLabel: "硅基免费",
    badge: "免费",
    badgeKind: "free",
    desc: "0 元免费 · 可直接填硅基流动 API Key",
    apiUrl: "https://api.siliconflow.cn/v1/chat/completions",
    model: "Qwen/Qwen2.5-7B-Instruct",
    keyPlaceholder: "粘贴硅基流动 API Key（sk-...）"
  },
  custom: {
    id: "custom",
    label: "自定义兼容接口",
    shortLabel: "自定义",
    desc: "支持任意 OpenAI 兼容对话接口",
    apiUrl: "",
    model: "",
    keyPlaceholder: "粘贴你的接口密钥"
  }
});

export function isPaidAiCloudProvider(providerId) {
  return Boolean(AI_CLOUD_PROVIDERS[providerId]?.paid);
}

export function readAiOrganizeConfig() {
  const fallback = {
    mode: "cloud",
    cloudProvider: "auto",
    preset: "aliyun_flash",
    apiUrl: AI_DIRECT_PRESETS.aliyun_flash.apiUrl,
    model: AI_DIRECT_PRESETS.aliyun_flash.model,
    apiKey: "",
    presetProfiles: {},
    voiceAutoOrganize: true,
    keepRawInTodoNote: true,
    localFastSimpleDate: true
  };
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CONFIG_STORAGE_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const preset = AI_DIRECT_PRESETS[raw.preset] ? raw.preset : "aliyun_flash";
    const def = AI_DIRECT_PRESETS[preset];
    const presetProfiles = (raw.presetProfiles && typeof raw.presetProfiles === "object")
      ? { ...raw.presetProfiles }
      : {};
    const activeProfile = presetProfiles[preset] || {};
    return {
      mode: raw.mode === "direct" ? "direct" : "cloud",
      cloudProvider: AI_CLOUD_PROVIDERS[raw.cloudProvider] ? raw.cloudProvider : "auto",
      preset,
      apiUrl: String(activeProfile.apiUrl ?? raw.apiUrl ?? def.apiUrl).trim(),
      model: String(activeProfile.model ?? raw.model ?? def.model).trim(),
      apiKey: String(activeProfile.apiKey ?? raw.apiKey ?? "").trim(),
      presetProfiles,
      voiceAutoOrganize: raw.voiceAutoOrganize !== false,
      keepRawInTodoNote: raw.keepRawInTodoNote !== false,
      localFastSimpleDate: raw.localFastSimpleDate !== false
    };
  } catch {
    return fallback;
  }
}

export function getAiPresetProfile(cfg, presetKey) {
  const key = AI_DIRECT_PRESETS[presetKey] ? presetKey : "custom";
  const def = AI_DIRECT_PRESETS[key];
  const saved = cfg?.presetProfiles?.[key];
  return {
    apiUrl: String(saved?.apiUrl ?? (cfg?.preset === key ? cfg?.apiUrl : "") ?? def.apiUrl).trim() || def.apiUrl,
    model: String(saved?.model ?? (cfg?.preset === key ? cfg?.model : "") ?? def.model).trim() || def.model,
    apiKey: String(saved?.apiKey ?? (cfg?.preset === key ? cfg?.apiKey : "") ?? "").trim()
  };
}

export function saveAiOrganizeConfig(next = {}) {
  const prev = readAiOrganizeConfig();
  const preset = AI_DIRECT_PRESETS[next.preset] ? next.preset : prev.preset;
  const def = AI_DIRECT_PRESETS[preset];
  const presetProfiles = {
    ...(prev.presetProfiles || {}),
    ...(next.presetProfiles && typeof next.presetProfiles === "object" ? next.presetProfiles : {})
  };
  const apiUrl = String(next.apiUrl ?? prev.apiUrl ?? def.apiUrl).trim();
  const model = String(next.model ?? prev.model ?? def.model).trim();
  const apiKey = String(next.apiKey ?? prev.apiKey ?? "").trim();
  presetProfiles[preset] = { apiUrl, model, apiKey };
  const merged = {
    mode: next.mode === "direct" ? "direct" : (next.mode === "cloud" ? "cloud" : prev.mode),
    cloudProvider: AI_CLOUD_PROVIDERS[next.cloudProvider] ? next.cloudProvider : prev.cloudProvider,
    preset,
    apiUrl,
    model,
    apiKey,
    presetProfiles,
    voiceAutoOrganize: typeof next.voiceAutoOrganize === "boolean" ? next.voiceAutoOrganize : prev.voiceAutoOrganize,
    keepRawInTodoNote: typeof next.keepRawInTodoNote === "boolean" ? next.keepRawInTodoNote : prev.keepRawInTodoNote,
    localFastSimpleDate: typeof next.localFastSimpleDate === "boolean" ? next.localFastSimpleDate : prev.localFastSimpleDate
  };
  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return merged;
  }
}

export function buildLocalIsoFromYmdHm(ymd, hm = "", allDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return "";
  let hh = 0;
  let mm = 0;
  if (!allDay && /^\d{2}:\d{2}$/.test(String(hm || ""))) {
    const parts = hm.split(":").map(Number);
    hh = Math.min(23, Math.max(0, parts[0] || 0));
    mm = Math.min(59, Math.max(0, parts[1] || 0));
  }
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString();
}

function getLocalClockContext() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return {
    nowLocalYmd: `${y}-${m}-${d}`,
    nowLocalHm: `${hh}:${mm}`,
    weekday: weekdays[now.getDay()]
  };
}

export function tryLocalFastSimpleTodoParse(rawText) {
  const text = String(rawText || "").trim();
  if (!text || text.length > 22 || /[，,；;\n]|顺便|还有|以及|并且/.test(text)) {
    return null;
  }
  const m = text.match(/^(今天|明天|后天|今晚|明早)\s*(?:(上午|早上|中午|下午|晚上|傍晚))?\s*(\d{1,2})\s*[点时:：](\d{1,2}|半)?分?\s*(.+)$/);
  if (!m) return null;
  const [, dayWord, periodWord, rawHour, rawMin, restTitle] = m;
  const title = String(restTitle || "").replace(/^[去要记得]+/, "").trim();
  if (!title || title.length < 2) return null;

  const offsetMap = { 今天: 0, 今晚: 0, 明天: 1, 明早: 1, 后天: 2 };
  const offset = offsetMap[dayWord] ?? 0;
  let hour = Number(rawHour);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  if ((dayWord === "今晚" || periodWord === "下午" || periodWord === "晚上" || periodWord === "傍晚") && hour >= 1 && hour <= 11) {
    hour += 12;
  } else if (periodWord === "中午" && hour >= 1 && hour <= 5) {
    hour += 12;
  }
  const minute = rawMin === "半" ? 30 : Math.min(59, Math.max(0, Number(rawMin || 0)));
  const dt = new Date();
  dt.setDate(dt.getDate() + offset);
  const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const hm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return {
    localFast: true,
    providerLabel: "本机秒速识别（0 费用）",
    result: {
      title,
      dueDateYmd: ymd,
      dueTimeHm: hm,
      allDay: false,
      priority: 0,
      groupName: "",
      subtasks: []
    }
  };
}

function buildDirectSystemPrompt(mode, clock, existingList) {
  const safeList = (existingList || []).slice(0, 40).join("、");
  if (mode === "todo") {
    return `你是中文个人效率助手，负责把用户的口语或杂乱文本整理成一条清晰、准确的待办任务。
当前本地日期时间：${clock.nowLocalYmd} ${clock.nowLocalHm}（${clock.weekday}）。
用户已有的待办分组：${safeList || "无"}。

请严格只输出合法 JSON 对象，字段如下：
{
  "title": "提炼后的简短明确主标题（不含日期时间废话，不超过40字）",
  "dueDateYmd": "换算后的准确公历日期 YYYY-MM-DD，无明确日期则为空字符串",
  "dueTimeHm": "24小时制准确时间 HH:mm；如果只提到日期未提到具体几点，则留空字符串",
  "allDay": true或false（有日期但无具体几点时为true；无日期或有具体几点时为false）,
  "priority": 0或1或2或3（3=紧急/重要/务必，2=较重要，1=低，0=无）,
  "groupName": "优先从用户已有分组中选最贴合的1个名称；都不贴合时可给1个简短中文分组名，不确定则留空",
  "subtasks": ["原文含多个并列小事项或步骤时拆成数组；单件事则为空数组"]
}`;
  }
  return `你是中文个人记录助手，负责帮用户整理一条随手记（小记）。
当前本地日期时间：${clock.nowLocalYmd} ${clock.nowLocalHm}（${clock.weekday}）。
用户已有的小记标签：${safeList || "随笔、生活、灵感、睡眠、咖啡、体重、步数、喝水、专注"}。

请严格只输出合法 JSON 对象，字段如下：
{
  "body": "去口水词、修正明显错别字、适当分段或用 • 列点后的自然中文正文；保留全部事实，不要过度扩写",
  "tags": ["优先从用户已有标签中匹配1~3个最贴合标签；都不匹配时返回['随笔']"],
  "todoSuggestion": null 或 {
    "title": "如正文顺带提到一件未来要办的具体事项，提取简短标题；没有则整个 todoSuggestion 返回 null",
    "dueDateYmd": "YYYY-MM-DD 或空字符串",
    "dueTimeHm": "HH:mm 或空字符串",
    "allDay": true或false,
    "priority": 0或1或2或3
  }
}`;
}

function extractJsonObject(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : s).trim();
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    const first = candidate.indexOf("{");
    const last = candidate.lastIndexOf("}");
    if (first >= 0 && last > first) {
      try {
        const parsed = JSON.parse(candidate.slice(first, last + 1));
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeClientResult(mode, obj, fallbackText) {
  if (mode === "todo") {
    const title = String(obj.title || "").trim().slice(0, 120) || fallbackText.slice(0, 120);
    const dueDateYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(obj.dueDateYmd || "").trim())
      ? String(obj.dueDateYmd).trim()
      : "";
    const dueTimeHm = /^\d{2}:\d{2}$/.test(String(obj.dueTimeHm || "").trim())
      ? String(obj.dueTimeHm).trim()
      : "";
    const allDay = Boolean(dueDateYmd) && (Boolean(obj.allDay) || !dueTimeHm);
    const p = Number(obj.priority);
    const priority = [0, 1, 2, 3].includes(p) ? p : 0;
    const groupName = String(obj.groupName || "").replace(/^[#＃\s]+/, "").trim().slice(0, 40);
    const subtasks = Array.isArray(obj.subtasks)
      ? obj.subtasks.map((s) => String(s || "").replace(/^[\s•\-*\d.、]+/, "").trim().slice(0, 160)).filter(Boolean).slice(0, 12)
      : [];
    return { title, dueDateYmd, dueTimeHm: allDay ? "" : dueTimeHm, allDay, priority, groupName, subtasks };
  }
  const body = String(obj.body || "").trim().slice(0, 6000) || fallbackText;
  const tags = Array.isArray(obj.tags)
    ? [...new Set(obj.tags.map((t) => String(t || "").replace(/^[#＃\s]+/, "").trim().slice(0, 32)).filter(Boolean))].slice(0, 5)
    : [];
  let todoSuggestion = null;
  if (obj.todoSuggestion && typeof obj.todoSuggestion === "object") {
    const ts = obj.todoSuggestion;
    const tTitle = String(ts.title || "").trim().slice(0, 120);
    if (tTitle) {
      const dueDateYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(ts.dueDateYmd || "").trim()) ? String(ts.dueDateYmd).trim() : "";
      const dueTimeHm = /^\d{2}:\d{2}$/.test(String(ts.dueTimeHm || "").trim()) ? String(ts.dueTimeHm).trim() : "";
      const allDay = Boolean(dueDateYmd) && (Boolean(ts.allDay) || !dueTimeHm);
      const p = Number(ts.priority);
      todoSuggestion = {
        title: tTitle,
        dueDateYmd,
        dueTimeHm: allDay ? "" : dueTimeHm,
        allDay,
        priority: [0, 1, 2, 3].includes(p) ? p : 0
      };
    }
  }
  return { body, tags, todoSuggestion };
}

export async function organizeWithAI({
  mode = "note",
  text = "",
  existingList = [],
  supabaseUrl = "",
  supabaseKey = "",
  getAccessToken = null,
  refreshAccessToken = null
} = {}) {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    throw new Error("请先输入一些内容再整理");
  }

  const cfg = readAiOrganizeConfig();

  if (mode === "todo" && cfg.localFastSimpleDate) {
    const fast = tryLocalFastSimpleTodoParse(cleanText);
    if (fast) return fast;
  }

  const clock = getLocalClockContext();

  if (cfg.mode === "direct") {
    const profile = getAiPresetProfile(cfg, cfg.preset);
    if (!profile.apiUrl || !profile.apiKey || !profile.model) {
      throw new Error("请先在「设置 → AI 智能整理」填写接口密钥和模型名称");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const payload = {
        model: profile.model,
        temperature: 0.2,
        max_tokens: 900,
        messages: [
          { role: "system", content: buildDirectSystemPrompt(mode, clock, existingList) },
          { role: "user", content: cleanText }
        ]
      };
      if (cfg.preset !== "zhipu_free" && cfg.preset !== "siliconflow_free" && cfg.preset !== "custom") {
        payload.response_format = { type: "json_object" };
      }
      const res = await fetch(profile.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${profile.apiKey}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const rawText = await res.text();
      if (!res.ok) {
        throw new Error(`接口返回异常（${res.status}），请检查密钥或切换引擎`);
      }
      let content = "";
      try {
        const parsed = JSON.parse(rawText);
        content = String(parsed?.choices?.[0]?.message?.content || "");
      } catch {
        content = rawText;
      }
      const obj = extractJsonObject(content);
      if (!obj) throw new Error("AI 返回格式异常，已保留你的原文，请重试");
      return {
        localFast: false,
        provider: cfg.preset,
        providerLabel: AI_DIRECT_PRESETS[cfg.preset]?.shortLabel || profile.model,
        result: normalizeClientResult(mode, obj, cleanText)
      };
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("AI 整理超时，已完整保留你的原文，请重试");
      }
      if (err instanceof TypeError) {
        throw new Error("浏览器直连被拦截或网络异常，建议切回「云端服务」使用");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // Cloud mode via Supabase Edge Function
  const baseUrl = String(supabaseUrl || "").replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("尚未连接云端服务，请登录账号或在设置中切换「本机直连」");
  }
  let token = typeof getAccessToken === "function" ? await getAccessToken() : "";
  if (!token) {
    throw new Error("请先登录云端账号，或在「设置 → AI 智能整理」切换为本机直连");
  }

  const sendCloudReq = async (bearerToken) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 17000);
    try {
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${bearerToken}`
      };
      if (supabaseKey) headers.apikey = supabaseKey;
      const res = await fetch(`${baseUrl}/functions/v1/ai-organize`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode,
          text: cleanText,
          provider: cfg.cloudProvider || "auto",
          nowLocalYmd: clock.nowLocalYmd,
          nowLocalHm: clock.nowLocalHm,
          weekday: clock.weekday,
          existingList: (existingList || []).slice(0, 40)
        }),
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      return { res, data };
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("AI 整理超时，已完整保留你的原文，请重试");
      }
      throw new Error("云端 AI 服务连接失败，请确认已部署或切换本机直连");
    } finally {
      clearTimeout(timer);
    }
  };

  let { res, data } = await sendCloudReq(token);
  if (res.status === 401 && typeof refreshAccessToken === "function") {
    const refreshed = await refreshAccessToken();
    if (refreshed && refreshed !== token) {
      token = refreshed;
      ({ res, data } = await sendCloudReq(token));
    }
  }
  if (!res.ok || !data?.ok || !data?.result) {
    throw new Error(data?.error || `云端 AI 整理失败（${res.status}）`);
  }
  return {
    localFast: false,
    provider: data.provider || cfg.cloudProvider,
    providerLabel: AI_CLOUD_PROVIDERS[data.provider]?.shortLabel || data.providerLabel || "AI",
    result: normalizeClientResult(mode, data.result, cleanText)
  };
}
