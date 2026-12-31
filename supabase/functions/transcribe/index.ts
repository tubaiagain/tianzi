// Supabase Edge Function: authenticated OpenAI-compatible ASR proxy for Tianzi.
// Deploy:
//   supabase secrets set ASR_API_KEY="your-key" ASR_API_URL="https://api.siliconflow.cn/v1/audio/transcriptions" ASR_MODEL="FunAudioLLM/SenseVoiceSmall"
//   supabase functions deploy transcribe

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://2633310.xyz",
  "https://www.2633310.xyz",
  "http://127.0.0.1:8000",
  "http://localhost:8000"
]);

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://2633310.xyz";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeadersFor(req) });
  }
  if (req.method !== "POST") {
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

  const apiKey = Deno.env.get("ASR_API_KEY") || "";
  const apiUrl = Deno.env.get("ASR_API_URL") || "https://api.siliconflow.cn/v1/audio/transcriptions";
  const model = Deno.env.get("ASR_MODEL") || "FunAudioLLM/SenseVoiceSmall";
  const language = Deno.env.get("ASR_LANGUAGE") || "";

  if (!apiKey) {
    return jsonResponse(req, 503, { error: "云端语音识别尚未配置 ASR_API_KEY，请在 Supabase Secrets 中设置" });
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

  const upstreamForm = new FormData();
  const safeName = file.name && /\.[a-z0-9]{2,5}$/i.test(file.name) ? file.name : "voice.webm";
  upstreamForm.append("file", file, safeName);
  upstreamForm.append("model", model);
  if (language) upstreamForm.append("language", language);

  try {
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
      return jsonResponse(req, 502, {
        error: `语音识别服务返回异常 (${upstreamRes.status})`,
        detail: rawBody.slice(0, 240)
      });
    }
    let parsed: { text?: string } = {};
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = { text: rawBody };
    }
    return jsonResponse(req, 200, { text: cleanTranscript(parsed.text || "") });
  } catch (err) {
    return jsonResponse(req, 502, {
      error: `无法连接语音识别服务：${err instanceof Error ? err.message : "网络错误"}`
    });
  }
});
