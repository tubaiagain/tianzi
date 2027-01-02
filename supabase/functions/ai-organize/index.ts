// Supabase Edge Function: authenticated multi-provider AI text & time organizer for Tianzi.
// Supports Aliyun DashScope (Qwen-Flash / Qwen-Plus), Volcengine Ark (Doubao),
// DeepSeek, Zhipu GLM-Flash (free), and SiliconFlow free models.
//
// Automatically reuses existing ALIYUN_ASR_API_KEY and ASR_API_KEY secrets when dedicated
// ALIYUN_AI_API_KEY / SILICONFLOW_AI_API_KEY secrets are not explicitly overridden.
//
// Deploy:
//   npx supabase functions deploy ai-organize --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://2633310.xyz",
  "https://www.2633310.xyz",
  "http://127.0.0.1:8000",
  "http://localhost:8000"
]);

type AiProviderName =
  | "aliyun_flash"
  | "aliyun_plus"
  | "doubao"
  | "deepseek"
  | "zhipu_free"
  | "siliconflow_free";

const FREE_PROVIDERS = new Set<AiProviderName>(["zhipu_free", "siliconflow_free"]);
const PAID_PROVIDERS = new Set<AiProviderName>(["aliyun_flash", "aliyun_plus", "doubao", "deepseek"]);

const PROVIDER_DEFAULTS: Record<AiProviderName, { url: string; model: string; label: string }> = {
  aliyun_flash: {
    url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    model: "qwen-flash",
    label: "阿里云百炼 · 通义千问极速版"
  },
  aliyun_plus: {
    url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    model: "qwen-plus",
    label: "阿里云百炼 · 通义千问 Plus"
  },
  doubao: {
    url: "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    model: "doubao-1-5-lite-32k-250115",
    label: "火山方舟 · 豆包轻量版"
  },
  deepseek: {
    url: "https://api.deepseek.com/chat/completions",
    model: "deepseek-chat",
    label: "DeepSeek"
  },
  zhipu_free: {
    url: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    model: "glm-4-flash",
    label: "智谱 · GLM-4-Flash（免费）"
  },
  siliconflow_free: {
    url: "https://api.siliconflow.cn/v1/chat/completions",
    model: "Qwen/Qwen2.5-7B-Instruct",
    label: "硅基流动 · 免费模型"
  }
};

function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const isLocalDev = /^http:\/\/(127\.0\.0\.1|localhost):80\d\d$/.test(origin);
  const allowOrigin = (ALLOWED_ORIGINS.has(origin) || isLocalDev) ? origin : "https://2633310.xyz";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin"
  };
}

function jsonResponse(req: Request, status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeadersFor(req),
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

function getProviderConfig(provider: AiProviderName): { apiKey: string; url: string; model: string } {
  const def = PROVIDER_DEFAULTS[provider];
  if (provider === "aliyun_flash") {
    const apiKey = (Deno.env.get("ALIYUN_AI_API_KEY") || Deno.env.get("ALIYUN_ASR_API_KEY") || "").trim();
    const url = (Deno.env.get("ALIYUN_AI_API_URL") || Deno.env.get("ALIYUN_ASR_API_URL") || def.url).trim();
    const model = (Deno.env.get("ALIYUN_AI_FLASH_MODEL") || def.model).trim();
    return { apiKey, url, model };
  }
  if (provider === "aliyun_plus") {
    const apiKey = (Deno.env.get("ALIYUN_AI_API_KEY") || Deno.env.get("ALIYUN_ASR_API_KEY") || "").trim();
    const url = (Deno.env.get("ALIYUN_AI_API_URL") || Deno.env.get("ALIYUN_ASR_API_URL") || def.url).trim();
    const model = (Deno.env.get("ALIYUN_AI_PLUS_MODEL") || def.model).trim();
    return { apiKey, url, model };
  }
  if (provider === "doubao") {
    const apiKey = (Deno.env.get("DOUBAO_AI_API_KEY") || "").trim();
    const url = (Deno.env.get("DOUBAO_AI_API_URL") || def.url).trim();
    const model = (Deno.env.get("DOUBAO_AI_MODEL") || def.model).trim();
    return { apiKey, url, model };
  }
  if (provider === "deepseek") {
    const apiKey = (Deno.env.get("DEEPSEEK_API_KEY") || "").trim();
    const url = (Deno.env.get("DEEPSEEK_API_URL") || def.url).trim();
    const model = (Deno.env.get("DEEPSEEK_MODEL") || def.model).trim();
    return { apiKey, url, model };
  }
  if (provider === "zhipu_free") {
    const apiKey = (Deno.env.get("ZHIPU_AI_API_KEY") || "").trim();
    const url = (Deno.env.get("ZHIPU_AI_API_URL") || def.url).trim();
    const model = (Deno.env.get("ZHIPU_AI_MODEL") || def.model).trim();
    return { apiKey, url, model };
  }
  const apiKey = (Deno.env.get("SILICONFLOW_AI_API_KEY") || Deno.env.get("ASR_API_KEY") || "").trim();
  const url = (Deno.env.get("SILICONFLOW_AI_API_URL") || def.url).trim();
  const model = (Deno.env.get("SILICONFLOW_AI_MODEL") || def.model).trim();
  return { apiKey, url, model };
}

function getConfiguredFlags(): Record<AiProviderName, boolean> {
  return {
    aliyun_flash: Boolean(getProviderConfig("aliyun_flash").apiKey),
    aliyun_plus: Boolean(getProviderConfig("aliyun_plus").apiKey),
    doubao: Boolean(getProviderConfig("doubao").apiKey),
    deepseek: Boolean(getProviderConfig("deepseek").apiKey),
    zhipu_free: Boolean(getProviderConfig("zhipu_free").apiKey),
    siliconflow_free: Boolean(getProviderConfig("siliconflow_free").apiKey)
  };
}

function parsePaidAllowlist(): Set<string> {
  const raw = `${Deno.env.get("AI_PAID_ALLOWLIST") || ""},${Deno.env.get("VOICE_PAID_ALLOWLIST") || ""}`;
  return new Set(
    raw
      .split(/[,;\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

async function checkPaidAccess(
  supabase: ReturnType<typeof createClient>,
  user: { id?: string | null; email?: string | null }
): Promise<boolean> {
  const allowlist = parsePaidAllowlist();
  const email = String(user?.email || "").trim().toLowerCase();
  const uid = String(user?.id || "").trim().toLowerCase();
  if ((email && allowlist.has(email)) || (uid && allowlist.has(uid))) {
    return true;
  }
  try {
    const { data, error } = await supabase.rpc("is_app_admin");
    if (!error && data === true) return true;
  } catch {
    // Fail closed
  }
  return false;
}

function isValidProvider(val: string): val is AiProviderName {
  return val in PROVIDER_DEFAULTS;
}

function resolveProviderForUser(
  requestedRaw: string,
  canUsePaid: boolean
): { ok: true; provider: AiProviderName } | { ok: false; status: number; errorCode: string; error: string } {
  const requested = String(requestedRaw || "").trim().toLowerCase();
  const flags = getConfiguredFlags();

  if (canUsePaid) {
    if (isValidProvider(requested)) {
      if (!flags[requested]) {
        return {
          ok: false,
          status: 503,
          errorCode: "AI_PROVIDER_UNCONFIGURED",
          error: `云端尚未配置「${PROVIDER_DEFAULTS[requested].label}」的密钥，请先配置或切换其他引擎`
        };
      }
      return { ok: true, provider: requested };
    }
    const envDefault = (Deno.env.get("AI_DEFAULT_PROVIDER") || "").trim().toLowerCase();
    if (isValidProvider(envDefault) && flags[envDefault]) {
      return { ok: true, provider: envDefault };
    }
    const order: AiProviderName[] = [
      "aliyun_flash",
      "doubao",
      "deepseek",
      "aliyun_plus",
      "zhipu_free",
      "siliconflow_free"
    ];
    for (const p of order) {
      if (flags[p]) return { ok: true, provider: p };
    }
    return {
      ok: false,
      status: 503,
      errorCode: "AI_UNCONFIGURED",
      error: "云端尚未配置任何 AI 整理密钥，可在云端配置密钥或在设置中切换「本机直连」"
    };
  }

  if (isValidProvider(requested) && PAID_PROVIDERS.has(requested)) {
    return {
      ok: false,
      status: 403,
      errorCode: "PAID_AI_RESTRICTED",
      error: "此为收费 AI 整理引擎，当前账号暂不支持；请使用免费模型或在「设置 → AI 智能整理」切换本机直连"
    };
  }
  if (isValidProvider(requested) && FREE_PROVIDERS.has(requested) && flags[requested]) {
    return { ok: true, provider: requested };
  }
  if (flags.zhipu_free) return { ok: true, provider: "zhipu_free" };
  if (flags.siliconflow_free) return { ok: true, provider: "siliconflow_free" };
  return {
    ok: false,
    status: 403,
    errorCode: "PAID_AI_RESTRICTED",
    error: "当前账号暂未开放付费 AI 整理，且云端暂未配置免费模型；可在设置中切换「本机直连」填写自己的密钥"
  };
}

function buildSystemPrompt(
  mode: "todo" | "note",
  nowLocalYmd: string,
  nowLocalHm: string,
  weekday: string,
  existingList: string[]
): string {
  const safeList = existingList.slice(0, 40).join("、");
  if (mode === "todo") {
    return `你是中文个人效率助手，负责把用户的口语或杂乱文本整理成一条清晰、准确的待办任务。
当前本地日期时间：${nowLocalYmd} ${nowLocalHm}（${weekday}）。
用户已有的待办分组：${safeList || "无"}。

请严格只输出合法 JSON 对象（不要任何解释或多余文字），字段如下：
{
  "title": "提炼后的简短明确主标题（不含日期时间废话，不超过40字）",
  "dueDateYmd": "换算后的准确公历日期 YYYY-MM-DD，无明确日期则为空字符串",
  "dueTimeHm": "24小时制准确时间 HH:mm；如果只提到日期未提到具体几点（例如明天、下周三、月底前），则留空字符串",
  "allDay": true或false（有日期但无具体几点时为true；无日期或有具体几点时为false）,
  "priority": 0或1或2或3（3=紧急/重要/务必/高，2=较重要/提醒，1=低，0=普通无优先级）,
  "groupName": "优先从用户已有分组中选最贴合的1个名称；实在都不贴合时可给1个简短中文分组名，不确定则为空字符串",
  "subtasks": ["如果原文包含多个并列小事项或步骤，拆成简洁子任务数组；单件事则为空数组"]
}

规则：
1. 相对时间必须以 ${nowLocalYmd}（${weekday}）为基准精确推算，例如“下周三”“明天下午三点”“今晚8点”“大后天”。
2. 保留关键人名、事项和数量，不要杜撰原文没有的内容。`;
  }

  return `你是中文个人记录助手，负责帮用户整理一条随手记（小记）。
当前本地日期时间：${nowLocalYmd} ${nowLocalHm}（${weekday}）。
用户已有的小记标签：${safeList || "随笔、生活、灵感、睡眠、咖啡、体重、步数、喝水、专注"}。

请严格只输出合法 JSON 对象（不要任何解释或多余文字），字段如下：
{
  "body": "去口水词（呃、那个、就是说等）、修正明显语音错别字、适当分段或用 • 列点后的自然中文正文；保留用户的真实语气与全部事实，不要过度扩写",
  "tags": ["优先从用户已有标签中匹配1~3个最贴合的标签；涉及作息/饮食/运动时优先匹配睡眠、咖啡、奶茶、体重、步数、喝水、专注、娱乐；都不匹配时返回['随笔']"],
  "todoSuggestion": null 或 {
    "title": "如果正文里顺带提到了一件未来要办的具体事项，提取成简短待办标题；没有则整个 todoSuggestion 返回 null",
    "dueDateYmd": "YYYY-MM-DD 或空字符串",
    "dueTimeHm": "HH:mm 或空字符串",
    "allDay": true或false,
    "priority": 0或1或2或3
  }
}`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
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

function sanitizeTodoResult(obj: Record<string, unknown>, fallbackText: string) {
  const title = String(obj.title || "").trim().slice(0, 120) || fallbackText.slice(0, 120);
  const dueDateYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(obj.dueDateYmd || "").trim())
    ? String(obj.dueDateYmd).trim()
    : "";
  const dueTimeHm = /^\d{2}:\d{2}$/.test(String(obj.dueTimeHm || "").trim())
    ? String(obj.dueTimeHm).trim()
    : "";
  const allDay = Boolean(dueDateYmd) && (Boolean(obj.allDay) || !dueTimeHm);
  const rawPrio = Number(obj.priority);
  const priority = [0, 1, 2, 3].includes(rawPrio) ? rawPrio : 0;
  const groupName = String(obj.groupName || "").replace(/^[#＃\s]+/, "").trim().slice(0, 40);
  const subtasks = Array.isArray(obj.subtasks)
    ? obj.subtasks
        .map((item) => String(item || "").replace(/^[\s•\-*\d.、]+/, "").trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 12)
    : [];
  return { title, dueDateYmd, dueTimeHm: allDay ? "" : dueTimeHm, allDay, priority, groupName, subtasks };
}

function sanitizeNoteResult(obj: Record<string, unknown>, fallbackText: string) {
  const body = String(obj.body || "").trim().slice(0, 6000) || fallbackText;
  const tags = Array.isArray(obj.tags)
    ? [...new Set(obj.tags.map((t) => String(t || "").replace(/^[#＃\s]+/, "").trim().slice(0, 32)).filter(Boolean))].slice(0, 5)
    : [];
  let todoSuggestion = null;
  if (obj.todoSuggestion && typeof obj.todoSuggestion === "object") {
    const ts = obj.todoSuggestion as Record<string, unknown>;
    const tTitle = String(ts.title || "").trim().slice(0, 120);
    if (tTitle) {
      const dueDateYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(ts.dueDateYmd || "").trim()) ? String(ts.dueDateYmd).trim() : "";
      const dueTimeHm = /^\d{2}:\d{2}$/.test(String(ts.dueTimeHm || "").trim()) ? String(ts.dueTimeHm).trim() : "";
      const allDay = Boolean(dueDateYmd) && (Boolean(ts.allDay) || !dueTimeHm);
      const rawPrio = Number(ts.priority);
      todoSuggestion = {
        title: tTitle,
        dueDateYmd,
        dueTimeHm: allDay ? "" : dueTimeHm,
        allDay,
        priority: [0, 1, 2, 3].includes(rawPrio) ? rawPrio : 0
      };
    }
  }
  return { body, tags, todoSuggestion };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeadersFor(req) });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(req, 500, { error: "服务端 Supabase 环境变量未就绪" });
  }

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return jsonResponse(req, 401, { error: "请先登录天资账号后再使用云端 AI 整理" });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } }
  });
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResponse(req, 401, { error: "登录状态已失效，请重新登录后再试" });
  }

  const canUsePaid = await checkPaidAccess(supabase, userData.user);
  const flags = getConfiguredFlags();

  if (req.method === "GET") {
    return jsonResponse(req, 200, {
      ok: true,
      canUsePaidAi: canUsePaid,
      freeConfigured: Boolean(flags.zhipu_free || flags.siliconflow_free),
      configured: flags
    });
  }

  if (req.method !== "POST") {
    return jsonResponse(req, 405, { error: "仅支持 GET / POST 请求" });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(req, 400, { error: "请求体格式无效" });
  }

  const mode = body.mode === "todo" ? "todo" : "note";
  const text = String(body.text || "").trim().slice(0, 4000);
  if (!text) {
    return jsonResponse(req, 400, { error: "待整理内容不能为空" });
  }

  const resolved = resolveProviderForUser(String(body.provider || "auto"), canUsePaid);
  if (!resolved.ok) {
    return jsonResponse(req, resolved.status, {
      error: resolved.error,
      errorCode: resolved.errorCode
    });
  }

  const provider = resolved.provider;
  const cfg = getProviderConfig(provider);
  const nowLocalYmd = String(body.nowLocalYmd || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const nowLocalHm = String(body.nowLocalHm || "12:00").slice(0, 5);
  const weekday = String(body.weekday || "").slice(0, 12);
  const existingList = Array.isArray(body.existingList)
    ? body.existingList.map((s) => String(s || "").trim()).filter(Boolean)
    : [];

  const systemPrompt = buildSystemPrompt(mode, nowLocalYmd, nowLocalHm, weekday, existingList);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 16000);

  try {
    const payload: Record<string, unknown> = {
      model: cfg.model,
      temperature: 0.2,
      max_tokens: 900,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text }
      ]
    };
    if (provider !== "zhipu_free" && provider !== "siliconflow_free") {
      payload.response_format = { type: "json_object" };
    }

    const upstream = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const rawText = await upstream.text();
    if (!upstream.ok) {
      return jsonResponse(req, 502, {
        error: `AI 服务暂时不可用（${upstream.status}），已保留你的原文`,
        provider,
        detail: rawText.slice(0, 260)
      });
    }

    let content = "";
    try {
      const parsed = JSON.parse(rawText);
      content = String(parsed?.choices?.[0]?.message?.content || "");
    } catch {
      content = rawText;
    }

    const obj = extractJsonObject(content);
    if (!obj) {
      return jsonResponse(req, 502, {
        error: "AI 返回格式异常，已保留你的原文，请重试",
        provider
      });
    }

    const result = mode === "todo"
      ? sanitizeTodoResult(obj, text)
      : sanitizeNoteResult(obj, text);

    return jsonResponse(req, 200, {
      ok: true,
      mode,
      provider,
      providerLabel: PROVIDER_DEFAULTS[provider].label,
      result
    });
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return jsonResponse(req, isAbort ? 504 : 502, {
      error: isAbort ? "AI 整理超时，已完整保留原文，请重试" : "网络连接异常，已完整保留原文",
      provider
    });
  } finally {
    clearTimeout(timeoutId);
  }
});
