// Supabase Edge Function: authenticated multi-provider ASR proxy for Tianzi.
// Supports switching freely between Aliyun DashScope (Qwen3-ASR-Flash),
// Volcengine Doubao Flash ASR, and SiliconFlow / OpenAI-compatible endpoints.
//
// Deploy & configure any subset (or all) of providers:
//   # 1) Aliyun DashScope Qwen3-ASR-Flash (recommended, ~0.79 RMB/hr)
//   supabase secrets set ALIYUN_ASR_API_KEY="sk-..."
//   # Optional overrides: ALIYUN_ASR_API_URL, ALIYUN_ASR_MODEL="qwen3-asr-flash", ALIYUN_ASR_LANGUAGE="zh"
//
//   # 2) Volcengine Doubao ASR 2.0 (supports BOTH Streaming 2.0 WS & Flash File 2.0 HTTP with the SAME key!)
//   supabase secrets set DOUBAO_ASR_API_KEY="your-doubao-api-key"
//   # Or legacy pair:
//   # supabase secrets set DOUBAO_ASR_APP_ID="your-app-id" DOUBAO_ASR_ACCESS_TOKEN="your-access-token"
//   # Optional overrides:
//   #   DOUBAO_ASR_RESOURCE_ID="volc.bigasr.auc_turbo"
//   #   DOUBAO_STREAM_RESOURCE_ID="volc.seedasr.sauc.duration"
//   #   DOUBAO_ASR_API_URL / DOUBAO_STREAM_URL
//
//   # 3) SiliconFlow / OpenAI-compatible (existing default)
//   supabase secrets set ASR_API_KEY="your-key" ASR_API_URL="https://api.siliconflow.cn/v1/audio/transcriptions" ASR_MODEL="FunAudioLLM/SenseVoiceSmall"
//
//   # Optional default when client selects "auto": aliyun | doubao | siliconflow | siliconflow_tele
//   # supabase secrets set ASR_DEFAULT_PROVIDER="doubao"
//   # Optional free default for non-admin users: siliconflow | siliconflow_tele
//   # supabase secrets set ASR_FREE_DEFAULT_PROVIDER="siliconflow_tele"
//   # Paid-provider allowlist (in addition to public.app_admins via is_app_admin() RPC):
//   # supabase secrets set VOICE_PAID_ALLOWLIST="owner@example.com"
//
//   supabase functions deploy transcribe --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import WsClient from "npm:ws@^8";
import { gunzipSync } from "node:zlib";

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
const DEFAULT_DOUBAO_STREAM_URL = "wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async";
const DEFAULT_DOUBAO_STREAM_RESOURCE_ID = "volc.seedasr.sauc.duration";
const DEFAULT_OPENAI_URL = "https://api.siliconflow.cn/v1/audio/transcriptions";
const DEFAULT_OPENAI_MODEL = "FunAudioLLM/SenseVoiceSmall";
const SILICONFLOW_TELE_MODEL = "TeleAI/TeleSpeechASR";

type ProviderName = "aliyun" | "doubao" | "siliconflow" | "siliconflow_tele";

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
  return { aliyun, doubao, doubao_stream: doubao, siliconflow };
}

const PAID_PROVIDERS = new Set(["aliyun", "doubao", "doubao_stream"]);

function parseVoicePaidAllowlist(): Set<string> {
  const raw = (Deno.env.get("VOICE_PAID_ALLOWLIST") || "").trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[,;\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

async function checkUserPaidVoiceAccess(
  supabase: ReturnType<typeof createClient>,
  user: { id?: string | null; email?: string | null }
): Promise<boolean> {
  const allowlist = parseVoicePaidAllowlist();
  const email = String(user?.email || "").trim().toLowerCase();
  const uid = String(user?.id || "").trim().toLowerCase();
  if ((email && allowlist.has(email)) || (uid && allowlist.has(uid))) {
    return true;
  }
  try {
    const { data, error } = await supabase.rpc("is_app_admin");
    if (!error && data === true) return true;
  } catch {
    // Fail closed if RPC is unavailable
  }
  return false;
}

function resolveDefaultFreeProvider(): ProviderName {
  const freePref = (Deno.env.get("ASR_FREE_DEFAULT_PROVIDER") || "").trim().toLowerCase();
  if (freePref === "siliconflow_tele") return "siliconflow_tele";
  if (freePref === "siliconflow") return "siliconflow";
  const envDefault = (Deno.env.get("ASR_DEFAULT_PROVIDER") || "").trim().toLowerCase();
  if (envDefault === "siliconflow_tele") return "siliconflow_tele";
  return "siliconflow";
}

function resolveProviderForUser(
  requestedRaw: string,
  canUsePaid: boolean
): { ok: true; provider: ProviderName } | { ok: false; status: number; errorCode: string; error: string } {
  const requested = requestedRaw.trim().toLowerCase();
  const flags = getConfiguredFlags();

  if (canUsePaid) {
    const provider = resolveProvider(requestedRaw);
    if (!provider) {
      return {
        ok: false,
        status: 503,
        errorCode: "VOICE_UNCONFIGURED",
        error: "云端尚未配置任何语音识别密钥，请在 Supabase Secrets 中配置 ALIYUN_ASR_API_KEY、DOUBAO_ASR_API_KEY 或 ASR_API_KEY"
      };
    }
    return { ok: true, provider };
  }

  if (PAID_PROVIDERS.has(requested)) {
    return {
      ok: false,
      status: 403,
      errorCode: "PAID_VOICE_RESTRICTED",
      error: "此为收费语音识别服务，当前账号暂不支持；请使用免费语音引擎或在「设置 → 语音识别」切换本机直连填写自己的 API Key"
    };
  }

  if (!flags.siliconflow) {
    return {
      ok: false,
      status: 403,
      errorCode: "PAID_VOICE_RESTRICTED",
      error: "云端 AI 语音识别为收费服务，当前账号暂不支持（暂未配置免费模型，可前往「设置 → 语音识别」切换本机直连填写自己的 Key）"
    };
  }

  if (requested === "siliconflow" || requested === "siliconflow_tele") {
    return { ok: true, provider: requested };
  }

  return { ok: true, provider: resolveDefaultFreeProvider() };
}

function resolveProvider(requestedRaw: string): ProviderName | null {
  const requested = requestedRaw.trim().toLowerCase();
  if (requested === "doubao_stream") {
    return "doubao";
  }
  if (
    requested === "aliyun" ||
    requested === "doubao" ||
    requested === "siliconflow" ||
    requested === "siliconflow_tele"
  ) {
    return requested;
  }
  const envDefault = (Deno.env.get("ASR_DEFAULT_PROVIDER") || "").trim().toLowerCase();
  if (envDefault === "doubao_stream") return "doubao";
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

// ============================================================================
// Volcengine Doubao Streaming ASR 2.0 (SAUC v3 Binary WebSocket Relay)
// ============================================================================

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

function buildDoubaoStreamFullRequestFrame(seq: number, payloadObj: Record<string, unknown>): Uint8Array {
  const jsonBytes = TEXT_ENCODER.encode(JSON.stringify(payloadObj));
  const frame = new Uint8Array(12 + jsonBytes.length);
  const view = new DataView(frame.buffer);
  // Byte0: v1 (0x1) | headerSize=1*4 (0x1) => 0x11
  // Byte1: CLIENT_FULL_REQUEST (0x1) | POS_SEQUENCE (0x1) => 0x11
  // Byte2: JSON (0x1) | NO_COMPRESSION (0x0) => 0x10
  // Byte3: reserved 0x00
  frame[0] = 0x11;
  frame[1] = 0x11;
  frame[2] = 0x10;
  frame[3] = 0x00;
  view.setInt32(4, seq, false);
  view.setUint32(8, jsonBytes.length, false);
  frame.set(jsonBytes, 12);
  return frame;
}

function buildDoubaoStreamAudioFrame(seq: number, pcmBytes: Uint8Array, isLast = false): Uint8Array {
  const frame = new Uint8Array(12 + pcmBytes.length);
  const view = new DataView(frame.buffer);
  // Byte1: CLIENT_AUDIO_ONLY_REQUEST (0x2) | (NEG_WITH_SEQUENCE 0x3 if last else POS_SEQUENCE 0x1)
  // Byte2: NO_SERIALIZATION (0x0) | NO_COMPRESSION (0x0) => 0x00
  frame[0] = 0x11;
  frame[1] = isLast ? 0x23 : 0x21;
  frame[2] = 0x00;
  frame[3] = 0x00;
  view.setInt32(4, isLast ? -Math.abs(seq) : Math.abs(seq), false);
  view.setUint32(8, pcmBytes.length, false);
  if (pcmBytes.length > 0) frame.set(pcmBytes, 12);
  return frame;
}

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (Array.isArray(raw)) {
    const parts = raw.map((item) => toUint8Array(item));
    const total = parts.reduce((acc, p) => acc + p.length, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      merged.set(p, offset);
      offset += p.length;
    }
    return merged;
  }
  return new Uint8Array(0);
}

function parseDoubaoStreamServerFrame(raw: Uint8Array):
  | { kind: "response"; text: string; isLast: boolean; sequence: number; reason?: string }
  | { kind: "error"; code: number; error: string }
  | { kind: "ignore" } {
  if (raw.length < 4) return { kind: "ignore" };
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const headerSize = (raw[0] & 0x0f) * 4;
  const msgType = (raw[1] >> 4) & 0x0f;
  const flags = raw[1] & 0x0f;
  const serialization = (raw[2] >> 4) & 0x0f;
  const compression = raw[2] & 0x0f;

  let offset = Math.max(4, headerSize);

  if (msgType === 0x09) {
    let sequence = 0;
    if ((flags & 0x01) !== 0 && offset + 4 <= raw.length) {
      sequence = view.getInt32(offset, false);
      offset += 4;
    }
    const isLast = (flags & 0x02) !== 0 || sequence < 0;
    if (offset + 4 > raw.length) return { kind: "response", text: "", isLast, sequence };
    const payloadSize = view.getUint32(offset, false);
    offset += 4;
    let payload = raw.subarray(offset, Math.min(raw.length, offset + payloadSize));
    if (compression === 0x01 && payload.length > 0) {
      try {
        payload = new Uint8Array(gunzipSync(payload));
      } catch {
        return { kind: "error", code: 500, error: "豆包流式响应解压失败" };
      }
    }
    let text = "";
    if (serialization === 0x01 && payload.length > 0) {
      try {
        const parsed = JSON.parse(TEXT_DECODER.decode(payload)) as Record<string, unknown>;
        const resultObj = (parsed.result && typeof parsed.result === "object")
          ? parsed.result as { text?: unknown; utterances?: Array<{ text?: unknown }> }
          : null;
        if (typeof resultObj?.text === "string" && resultObj.text.trim()) {
          text = resultObj.text;
        } else if (typeof parsed.text === "string" && parsed.text.trim()) {
          text = parsed.text;
        } else if (Array.isArray(resultObj?.utterances)) {
          text = resultObj.utterances.map((u) => String(u?.text || "")).join("");
        }
      } catch { /* ignore malformed partial */ }
    }
    return { kind: "response", text: cleanTranscript(text), isLast, sequence };
  }

  if (msgType === 0x0f) {
    const code = offset + 4 <= raw.length ? view.getUint32(offset, false) : 500;
    offset += 4;
    const payloadSize = offset + 4 <= raw.length ? view.getUint32(offset, false) : 0;
    offset += 4;
    let payload = raw.subarray(offset, Math.min(raw.length, offset + payloadSize));
    if (compression === 0x01 && payload.length > 0) {
      try { payload = new Uint8Array(gunzipSync(payload)); } catch { /* ignore */ }
    }
    if (code === 20000003) {
      return { kind: "response", text: "", isLast: true, sequence: -1, reason: "silence" };
    }
    let msg = "";
    if (payload.length > 0) {
      const decoded = TEXT_DECODER.decode(payload).trim();
      try {
        const parsed = JSON.parse(decoded) as { message?: unknown; error?: unknown };
        msg = String(parsed.message || parsed.error || decoded);
      } catch {
        msg = decoded;
      }
    }
    return {
      kind: "error",
      code,
      error: msg ? `豆包流式语音识别失败：${msg} (${code})` : `豆包流式语音返回异常 (${code})`
    };
  }

  return { kind: "ignore" };
}

function handleDoubaoStreamWebSocket(req: Request): Response {
  const { socket: clientWs, response } = Deno.upgradeWebSocket(req);
  try { clientWs.binaryType = "arraybuffer"; } catch { /* ignore */ }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

  let upstreamWs: InstanceType<typeof WsClient> | null = null;
  let upstreamOpen = false;
  let started = false;
  let finishedSent = false;
  let closed = false;
  let seq = 1;
  let lastText = "";
  let finishTimer: number | null = null;
  const pendingAudioChunks: Uint8Array[] = [];
  const MAX_PENDING_CHUNKS = 220;

  const sendClientJson = (payload: Record<string, unknown>) => {
    if (closed || clientWs.readyState !== WebSocket.OPEN) return;
    try {
      clientWs.send(JSON.stringify(payload));
    } catch { /* ignore */ }
  };

  const cleanup = (closeClient = false) => {
    if (finishTimer !== null) {
      clearTimeout(finishTimer);
      finishTimer = null;
    }
    pendingAudioChunks.length = 0;
    if (upstreamWs) {
      const ref = upstreamWs;
      upstreamWs = null;
      upstreamOpen = false;
      try {
        ref.removeAllListeners();
        ref.terminate();
      } catch { /* ignore */ }
    }
    if (closeClient && !closed) {
      closed = true;
      try {
        if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
          clientWs.close(1000, "done");
        }
      } catch { /* ignore */ }
    }
  };

  const sendFinalAudioPacket = () => {
    if (finishedSent || !upstreamWs || !upstreamOpen) return;
    finishedSent = true;
    const finalSeq = ++seq;
    try {
      upstreamWs.send(buildDoubaoStreamAudioFrame(finalSeq, new Uint8Array(0), true));
    } catch { /* ignore */ }
    if (finishTimer !== null) clearTimeout(finishTimer);
    finishTimer = setTimeout(() => {
      sendClientJson({ type: "done", text: lastText });
      cleanup(true);
    }, 4500);
  };

  const startUpstream = async (token: string, hotwordsRaw: unknown) => {
    if (!supabaseUrl || !supabaseAnonKey || !token) {
      sendClientJson({ type: "error", code: 401, error: "请先登录天资云端账号后再使用云端语音识别" });
      cleanup(true);
      return;
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (closed) return;
    if (userErr || !userData?.user) {
      sendClientJson({ type: "error", code: 401, error: "登录会话已失效，请重新登录后再试" });
      cleanup(true);
      return;
    }

    const canUsePaid = await checkUserPaidVoiceAccess(supabase, userData.user);
    if (closed) return;
    if (!canUsePaid) {
      sendClientJson({
        type: "error",
        code: 403,
        errorCode: "PAID_VOICE_RESTRICTED",
        error: "豆包流式 2.0 为收费语音识别服务，当前账号暂不支持；请使用免费语音模型"
      });
      cleanup(true);
      return;
    }

    const apiKey = (Deno.env.get("DOUBAO_ASR_API_KEY") || "").trim();
    const appId = (Deno.env.get("DOUBAO_ASR_APP_ID") || "").trim();
    const accessToken = (Deno.env.get("DOUBAO_ASR_ACCESS_TOKEN") || "").trim();
    if (!apiKey && !(appId && accessToken)) {
      sendClientJson({
        type: "error",
        code: 503,
        error: "云端尚未配置豆包语音密钥，请在 Supabase Secrets 中设置 DOUBAO_ASR_API_KEY"
      });
      cleanup(true);
      return;
    }

    const streamUrl = (Deno.env.get("DOUBAO_STREAM_URL") || DEFAULT_DOUBAO_STREAM_URL).trim();
    const resourceId = (Deno.env.get("DOUBAO_STREAM_RESOURCE_ID") || DEFAULT_DOUBAO_STREAM_RESOURCE_ID).trim();
    const hotwords = parseHotwords(hotwordsRaw);

    const headers: Record<string, string> = {
      "X-Api-Resource-Id": resourceId,
      "X-Api-Connect-Id": crypto.randomUUID()
    };
    if (appId && accessToken) {
      headers["X-Api-App-Key"] = appId;
      headers["X-Api-Access-Key"] = accessToken;
    } else {
      headers["X-Api-Key"] = apiKey;
    }

    const reqObj: Record<string, unknown> = {
      model_name: "bigmodel",
      enable_itn: true,
      enable_punc: true,
      enable_ddc: true,
      show_utterances: true,
      result_type: "full",
      enable_nonstream: true
    };
    if (hotwords.length > 0) {
      reqObj.corpus = {
        context: JSON.stringify({
          hotwords: hotwords.map((word) => ({ word }))
        })
      };
    }

    const fullRequestPayload: Record<string, unknown> = {
      user: { uid: userData.user.id || "tianzi-user" },
      audio: {
        format: "pcm",
        codec: "raw",
        rate: 16000,
        bits: 16,
        channel: 1
      },
      request: reqObj
    };

    try {
      upstreamWs = new WsClient(streamUrl, { headers });
    } catch (err) {
      sendClientJson({
        type: "error",
        error: `无法初始化豆包流式连接：${err instanceof Error ? err.message : "连接错误"}`
      });
      cleanup(true);
      return;
    }

    upstreamWs.on("open", () => {
      if (closed || !upstreamWs) return;
      upstreamOpen = true;
      seq = 1;
      try {
        upstreamWs.send(buildDoubaoStreamFullRequestFrame(seq, fullRequestPayload));
        while (pendingAudioChunks.length > 0) {
          const chunk = pendingAudioChunks.shift()!;
          upstreamWs.send(buildDoubaoStreamAudioFrame(++seq, chunk, false));
        }
        sendClientJson({ type: "ready", provider: "doubao_stream" });
        if (finishedSent) {
          finishedSent = false;
          sendFinalAudioPacket();
        }
      } catch (err) {
        sendClientJson({
          type: "error",
          error: `豆包流式初始化失败：${err instanceof Error ? err.message : "发送错误"}`
        });
        cleanup(true);
      }
    });

    upstreamWs.on("message", (data: unknown) => {
      if (closed) return;
      const parsed = parseDoubaoStreamServerFrame(toUint8Array(data));
      if (parsed.kind === "response") {
        if (parsed.text) lastText = parsed.text;
        sendClientJson({
          type: "transcript",
          text: parsed.text || lastText,
          isFinal: parsed.isLast
        });
        if (parsed.isLast) {
          sendClientJson({
            type: "done",
            text: parsed.text || lastText,
            ...(parsed.reason ? { reason: parsed.reason } : {})
          });
          cleanup(true);
        }
      } else if (parsed.kind === "error") {
        sendClientJson({ type: "error", code: parsed.code, error: parsed.error });
        cleanup(true);
      }
    });

    upstreamWs.on("unexpected-response", (_req: unknown, res: { statusCode?: number; headers?: Record<string, string | string[] | undefined>; on?: (ev: string, cb: (chunk?: unknown) => void) => void }) => {
      if (closed) return;
      const status = res?.statusCode || 502;
      const apiCode = String(res?.headers?.["x-api-status-code"] || "");
      const apiMsg = String(res?.headers?.["x-api-message"] || "");
      let body = "";
      res?.on?.("data", (chunk: unknown) => { body += String(chunk || ""); });
      res?.on?.("end", () => {
        const detail = apiMsg || body.trim().slice(0, 180);
        const hint = status === 403 || apiCode === "45000030"
          ? "（请确认已在豆包语音控制台开通「豆包流式语音识别模型2.0」并关联此 API Key）"
          : "";
        sendClientJson({
          type: "error",
          code: status,
          error: detail
            ? `豆包流式握手失败 (${status}${apiCode ? `/${apiCode}` : ""})：${detail}${hint}`
            : `豆包流式握手失败 (${status})${hint}`
        });
        cleanup(true);
      });
    });

    upstreamWs.on("error", (err: Error) => {
      if (closed) return;
      sendClientJson({
        type: "error",
        error: `豆包流式连接异常：${err?.message || "网络错误"}`
      });
      cleanup(true);
    });

    upstreamWs.on("close", () => {
      if (closed) return;
      if (finishedSent) {
        sendClientJson({ type: "done", text: lastText });
      }
      cleanup(true);
    });
  };

  clientWs.onmessage = (event) => {
    if (closed) return;
    if (typeof event.data === "string") {
      let msg: Record<string, unknown> = {};
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || "");
      if (type === "start" && !started) {
        started = true;
        void startUpstream(String(msg.token || ""), msg.hotwords);
      } else if (type === "finish") {
        if (upstreamOpen) {
          sendFinalAudioPacket();
        } else {
          finishedSent = true;
        }
      } else if (type === "cancel") {
        cleanup(true);
      }
      return;
    }

    if (finishedSent) return;
    const handleBinaryChunk = (pcmBytes: Uint8Array) => {
      if (closed || finishedSent || !pcmBytes.length) return;
      if (upstreamOpen && upstreamWs) {
        try {
          upstreamWs.send(buildDoubaoStreamAudioFrame(++seq, pcmBytes, false));
        } catch { /* ignore */ }
      } else if (pendingAudioChunks.length < MAX_PENDING_CHUNKS) {
        pendingAudioChunks.push(pcmBytes);
      }
    };
    if (event.data instanceof Blob) {
      void event.data.arrayBuffer().then((buf) => handleBinaryChunk(new Uint8Array(buf))).catch(() => {});
      return;
    }
    handleBinaryChunk(toUint8Array(event.data));
  };

  clientWs.onclose = () => {
    closed = true;
    cleanup(false);
  };

  clientWs.onerror = () => {
    closed = true;
    cleanup(false);
  };

  return response;
}

Deno.serve(async (req: Request) => {
  if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
    return handleDoubaoStreamWebSocket(req);
  }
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

  const canUsePaid = await checkUserPaidVoiceAccess(supabase, userData.user);
  const flags = getConfiguredFlags();

  if (req.method === "GET") {
    const resolved = resolveProviderForUser("auto", canUsePaid);
    return jsonResponse(req, 200, {
      configured: canUsePaid
        ? flags
        : { aliyun: false, doubao: false, doubao_stream: false, siliconflow: flags.siliconflow },
      defaultProvider: resolved.ok ? resolved.provider : null,
      canUsePaidVoice: canUsePaid,
      freeConfigured: flags.siliconflow,
      allowedProviders: canUsePaid
        ? ["doubao_stream", "doubao", "aliyun", "siliconflow_tele", "siliconflow"]
        : (flags.siliconflow ? ["siliconflow_tele", "siliconflow"] : [])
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
  const resolved = resolveProviderForUser(requestedProvider, canUsePaid);
  if (!resolved.ok) {
    return jsonResponse(req, resolved.status, {
      error: resolved.error,
      errorCode: resolved.errorCode
    });
  }
  const provider = resolved.provider;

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
