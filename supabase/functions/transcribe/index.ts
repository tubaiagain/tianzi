// Supabase Edge Function: authenticated multi-provider ASR proxy for Tianzi.
// Supports switching freely between Aliyun DashScope (Qwen3-ASR-Flash),
// Volcengine Doubao Flash ASR, and SiliconFlow / OpenAI-compatible endpoints.
//
// Deploy & configure any subset (or all) of providers:
//   # 1) Aliyun DashScope Qwen3-ASR-Flash (recommended, ~0.79 RMB/hr)
//   supabase secrets set ALIYUN_ASR_API_KEY="sk-..."
//   # Optional overrides: ALIYUN_ASR_API_URL, ALIYUN_ASR_MODEL="qwen3-asr-flash", ALIYUN_ASR_LANGUAGE="zh"
//
//   # 2) Volcengine Doubao Flash ASR (modern X-Api-Key OR legacy AppID + AccessToken)
//   supabase secrets set DOUBAO_ASR_API_KEY="your-doubao-api-key"
//   # Or legacy pair:
//   # supabase secrets set DOUBAO_ASR_APP_ID="your-app-id" DOUBAO_ASR_ACCESS_TOKEN="your-access-token"
//   # Optional overrides: DOUBAO_ASR_RESOURCE_ID="volc.bigasr.auc_turbo", DOUBAO_ASR_API_URL
//
//   # 3) SiliconFlow / OpenAI-compatible (existing default)
//   supabase secrets set ASR_API_KEY="your-key" ASR_API_URL="https://api.siliconflow.cn/v1/audio/transcriptions" ASR_MODEL="FunAudioLLM/SenseVoiceSmall"
//
//   # Optional default when client selects "auto": aliyun | doubao | siliconflow | siliconflow_tele
//   # supabase secrets set ASR_DEFAULT_PROVIDER="aliyun"
//
//   supabase functions deploy transcribe

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://2633310.xyz",
  "https://www.2633310.xyz",
  "http://127.0.0.1:8000",
  "http://localhost:8000"
]);

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_ALIYUN_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const DEFAULT_ALIYUN_MODEL = "qwen3-asr-flash";
const DEFAULT_DOUBAO_URL = "https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash";
const DEFAULT_DOUBAO_RESOURCE_ID = "volc.bigasr.auc_turbo";
const DEFAULT_OPENAI_URL = "https://api.siliconflow.cn/v1/audio/transcriptions";
const DEFAULT_OPENAI_MODEL = "FunAudioLLM/SenseVoiceSmall";
const SILICONFLOW_TELE_MODEL = "TeleAI/TeleSpeechASR";

type ProviderName = "aliyun" | "doubao" | "siliconflow" | "siliconflow_tele";

function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://2633310.xyz";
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

function cleanTranscript(raw: string): string {
  return String(raw || "")
    .replace(/<\|[^|>]+\|>/g, "")
    .replace(/\r/g, "")
    .trim();
}

function parseHotwords(raw: unknown): string[] {
  return String(raw || "")
    .slice(0, 800)
    .split(/[,，、;\n\r；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 120);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function inferAudioMeta(file: File): { ext: string; mime: string; doubaoFormat: string } {
  const match = (file.name || "").toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = match ? match[1] : "";
  const type = (file.type || "").toLowerCase();
  if (ext === "wav" || type.includes("wav")) {
    return { ext: "wav", mime: "audio/wav", doubaoFormat: "wav" };
  }
  if (ext === "mp3" || type.includes("mpeg") || type.includes("mp3")) {
    return { ext: "mp3", mime: "audio/mpeg", doubaoFormat: "mp3" };
  }
  if (ext === "ogg" || type.includes("ogg")) {
    return { ext: "ogg", mime: "audio/ogg", doubaoFormat: "ogg" };
  }
  if (ext === "m4a" || ext === "mp4" || type.includes("mp4") || type.includes("m4a")) {
    return { ext: "m4a", mime: "audio/mp4", doubaoFormat: "mp4" };
  }
  return { ext: ext || "webm", mime: type || "audio/webm", doubaoFormat: ext || "webm" };
}

function getConfiguredFlags() {
  const aliyun = Boolean((Deno.env.get("ALIYUN_ASR_API_KEY") || "").trim());
  const doubaoKey = (Deno.env.get("DOUBAO_ASR_API_KEY") || "").trim();
  const doubaoAppId = (Deno.env.get("DOUBAO_ASR_APP_ID") || "").trim();
  const doubaoToken = (Deno.env.get("DOUBAO_ASR_ACCESS_TOKEN") || "").trim();
  const doubao = Boolean(doubaoKey || (doubaoAppId && doubaoToken));
  const siliconflow = Boolean((Deno.env.get("ASR_API_KEY") || "").trim());
  return { aliyun, doubao, siliconflow };
}

function resolveProvider(requestedRaw: string): ProviderName | null {
  const requested = requestedRaw.trim().toLowerCase();
  if (
    requested === "aliyun" ||
    requested === "doubao" ||
    requested === "siliconflow" ||
    requested === "siliconflow_tele"
  ) {
    return requested;
  }
  const envDefault = (Deno.env.get("ASR_DEFAULT_PROVIDER") || "").trim().toLowerCase();
  if (
    envDefault === "aliyun" ||
    envDefault === "doubao" ||
    envDefault === "siliconflow" ||
    envDefault === "siliconflow_tele"
  ) {
    return envDefault;
  }
  const flags = getConfiguredFlags();
  if (flags.aliyun) return "aliyun";
  if (flags.doubao) return "doubao";
  if (flags.siliconflow) return "siliconflow";
  return null;
}

async function transcribeWithAliyun(file: File, hotwords: string[]): Promise<{ ok: boolean; status: number; text?: string; error?: string; detail?: string }> {
  const apiKey = (Deno.env.get("ALIYUN_ASR_API_KEY") || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "云端尚未配置阿里云百炼密钥，请在 Supabase Secrets 中设置 ALIYUN_ASR_API_KEY"
    };
  }
  const apiUrl = (Deno.env.get("ALIYUN_ASR_API_URL") || DEFAULT_ALIYUN_URL).trim();
  const model = (Deno.env.get("ALIYUN_ASR_MODEL") || DEFAULT_ALIYUN_MODEL).trim();
  const language = (Deno.env.get("ALIYUN_ASR_LANGUAGE") || "zh").trim();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const base64 = bytesToBase64(bytes);
  const { mime } = inferAudioMeta(file);

  const messages: Array<Record<string, unknown>> = [];
  if (hotwords.length > 0) {
    messages.push({
      role: "system",
      content: [{ type: "text", text: `Vocabulary: ${hotwords.join(", ")}` }]
    });
  }
  messages.push({
    role: "user",
    content: [
      {
        type: "input_audio",
        input_audio: { data: `data:${mime};base64,${base64}` }
      }
    ]
  });

  const payload: Record<string, unknown> = {
    model,
    messages,
    stream: false,
    asr_options: {
      ...(language ? { language } : {}),
      enable_itn: true
    }
  };

  const upstreamRes = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(payload)
  });

  const rawBody = await upstreamRes.text();
  if (!upstreamRes.ok) {
    let detailMsg = "";
    try {
      const parsed = JSON.parse(rawBody);
      detailMsg = parsed?.error?.message || parsed?.message || "";
    } catch { /* ignore */ }
    return {
      ok: false,
      status: 502,
      error: detailMsg ? `阿里云百炼识别失败：${detailMsg}` : `阿里云百炼返回异常 (${upstreamRes.status})`,
      detail: rawBody.slice(0, 240)
    };
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: true, status: 200, text: cleanTranscript(rawBody) };
  }
  const choices = parsed.choices as Array<{ message?: { content?: unknown } }> | undefined;
  const content = choices?.[0]?.message?.content;
  let text = "";
  if (typeof content === "string") {
    text = content;
  } else if (Array.isArray(content)) {
    text = content.map((part) => (typeof part === "string" ? part : String((part as { text?: unknown })?.text || ""))).join("");
  }
  return { ok: true, status: 200, text: cleanTranscript(text) };
}

async function transcribeWithDoubao(file: File, userId: string, hotwords: string[]): Promise<{ ok: boolean; status: number; text?: string; error?: string; detail?: string }> {
  const apiKey = (Deno.env.get("DOUBAO_ASR_API_KEY") || "").trim();
  const appId = (Deno.env.get("DOUBAO_ASR_APP_ID") || "").trim();
  const accessToken = (Deno.env.get("DOUBAO_ASR_ACCESS_TOKEN") || "").trim();
  if (!apiKey && !(appId && accessToken)) {
    return {
      ok: false,
      status: 503,
      error: "云端尚未配置豆包语音密钥，请在 Supabase Secrets 中设置 DOUBAO_ASR_API_KEY（或 DOUBAO_ASR_APP_ID + DOUBAO_ASR_ACCESS_TOKEN）"
    };
  }

  const apiUrl = (Deno.env.get("DOUBAO_ASR_API_URL") || DEFAULT_DOUBAO_URL).trim();
  const resourceId = (Deno.env.get("DOUBAO_ASR_RESOURCE_ID") || DEFAULT_DOUBAO_RESOURCE_ID).trim();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const base64 = bytesToBase64(bytes);
  const { doubaoFormat } = inferAudioMeta(file);

  const audioObj: Record<string, unknown> = {
    format: doubaoFormat,
    data: base64
  };
  if (doubaoFormat === "wav") {
    audioObj.rate = 16000;
    audioObj.bits = 16;
    audioObj.channel = 1;
  }

  const reqObj: Record<string, unknown> = {
    model_name: "bigmodel",
    enable_itn: true,
    enable_punc: true
  };
  if (hotwords.length > 0) {
    reqObj.corpus = {
      context: JSON.stringify({
        hotwords: hotwords.map((word) => ({ word }))
      })
    };
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Api-Resource-Id": resourceId,
    "X-Api-Request-Id": crypto.randomUUID(),
    "X-Api-Sequence": "-1"
  };
  if (appId && accessToken) {
    headers["X-Api-App-Key"] = appId;
    headers["X-Api-Access-Key"] = accessToken;
  } else {
    headers["X-Api-Key"] = apiKey;
  }

  const upstreamRes = await fetch(apiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      user: { uid: userId || "tianzi-user" },
      audio: audioObj,
      request: reqObj
    })
  });

  const rawBody = await upstreamRes.text();
  const headerCode = (upstreamRes.headers.get("x-api-status-code") || "").trim();
  const headerMsg = (upstreamRes.headers.get("x-api-message") || "").trim();

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawBody);
  } catch { /* ignore */ }

  const bodyCode = parsed.code != null
    ? String(parsed.code)
    : (parsed.header && typeof parsed.header === "object" && (parsed.header as { code?: unknown }).code != null
      ? String((parsed.header as { code?: unknown }).code)
      : "");
  const statusCode = headerCode || bodyCode;

  // 20000003 = official Doubao "Silent audio / No speech detected"
  if (statusCode === "20000003") {
    return { ok: true, status: 200, text: "" };
  }
  if (!upstreamRes.ok || (statusCode && statusCode !== "20000000")) {
    const msg = headerMsg || String(parsed.message || (parsed.header as { message?: unknown })?.message || "");
    return {
      ok: false,
      status: 502,
      error: msg
        ? `豆包语音识别失败：${msg}${statusCode ? ` (${statusCode})` : ""}`
        : `豆包语音返回异常 (${statusCode || upstreamRes.status})`,
      detail: rawBody.slice(0, 240)
    };
  }

  const resultObj = (parsed.result && typeof parsed.result === "object")
    ? parsed.result as { text?: unknown; utterances?: Array<{ text?: unknown }> }
    : null;
  let text = "";
  if (typeof resultObj?.text === "string" && resultObj.text.trim()) {
    text = resultObj.text;
  } else if (typeof parsed.text === "string" && parsed.text.trim()) {
    text = parsed.text;
  } else if (Array.isArray(resultObj?.utterances)) {
    text = resultObj.utterances.map((u) => String(u?.text || "")).join("");
  }
  return { ok: true, status: 200, text: cleanTranscript(text) };
}

async function transcribeWithOpenAiCompat(file: File, forceTeleSpeech: boolean): Promise<{ ok: boolean; status: number; text?: string; error?: string; detail?: string }> {
  const apiKey = (Deno.env.get("ASR_API_KEY") || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "云端尚未配置硅基流动/通用语音密钥，请在 Supabase Secrets 中设置 ASR_API_KEY"
    };
  }
  const apiUrl = (Deno.env.get("ASR_API_URL") || DEFAULT_OPENAI_URL).trim();
  const model = forceTeleSpeech
    ? SILICONFLOW_TELE_MODEL
    : (Deno.env.get("ASR_MODEL") || DEFAULT_OPENAI_MODEL).trim();
  const language = (Deno.env.get("ASR_LANGUAGE") || "").trim();

  const upstreamForm = new FormData();
  const safeName = file.name && /\.[a-z0-9]{2,5}$/i.test(file.name) ? file.name : "voice.wav";
  upstreamForm.append("file", file, safeName);
  upstreamForm.append("model", model);
  if (language) upstreamForm.append("language", language);

  const upstreamRes = await fetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json"
    },
    body: upstreamForm
  });

  const rawBody = await upstreamRes.text();
  if (!upstreamRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `语音识别服务返回异常 (${upstreamRes.status})`,
      detail: rawBody.slice(0, 240)
    };
  }
  let parsed: { text?: string } = {};
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    parsed = { text: rawBody };
  }
  return { ok: true, status: 200, text: cleanTranscript(parsed.text || "") };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeadersFor(req) });
  }
  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse(req, 405, { error: "Method not allowed" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const authHeader = req.headers.get("Authorization") || "";
  if (!supabaseUrl || !supabaseAnonKey || !authHeader.startsWith("Bearer ")) {
    return jsonResponse(req, 401, { error: "请先登录天资云端账号后再使用云端语音识别" });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } }
  });
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResponse(req, 401, { error: "登录会话已失效，请重新登录后再试" });
  }

  if (req.method === "GET") {
    return jsonResponse(req, 200, {
      configured: getConfiguredFlags(),
      defaultProvider: resolveProvider("auto")
    });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonResponse(req, 400, { error: "无法解析上传的语音数据" });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return jsonResponse(req, 400, { error: "缺少语音文件" });
  }
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return jsonResponse(req, 413, { error: "语音文件为空或超过 10MB 限制" });
  }

  const requestedProvider = String(form.get("provider") || "auto");
  const provider = resolveProvider(requestedProvider);
  if (!provider) {
    return jsonResponse(req, 503, {
      error: "云端尚未配置任何语音识别密钥，请在 Supabase Secrets 中配置 ALIYUN_ASR_API_KEY、DOUBAO_ASR_API_KEY 或 ASR_API_KEY"
    });
  }

  const hotwords = parseHotwords(form.get("hotwords"));

  try {
    let outcome: { ok: boolean; status: number; text?: string; error?: string; detail?: string };
    if (provider === "aliyun") {
      outcome = await transcribeWithAliyun(file, hotwords);
    } else if (provider === "doubao") {
      outcome = await transcribeWithDoubao(file, userData.user.id, hotwords);
    } else {
      outcome = await transcribeWithOpenAiCompat(file, provider === "siliconflow_tele");
    }

    if (!outcome.ok) {
      return jsonResponse(req, outcome.status, {
        error: outcome.error || "语音识别失败",
        provider,
        ...(outcome.detail ? { detail: outcome.detail } : {})
      });
    }
    return jsonResponse(req, 200, { text: outcome.text || "", provider });
  } catch (err) {
    return jsonResponse(req, 502, {
      error: `无法连接语音识别服务：${err instanceof Error ? err.message : "网络错误"}`,
      provider
    });
  }
});
