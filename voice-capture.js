// Minimal elevated live-streaming voice card with same-position pill morph (Scheme A1-a).
// - Holding `+`: opens elevated L3 `#voice-capture-modal` displaying borderless warm-paper live transcript
//   (auto-expanding, hidden scrollbar, auto-following latest text), sleek single-row waveform/timer, and
//   compact floating `左滑取消` / `上滑锁定` pills seated directly beneath the card.
// - Release directly: finishes trailing phrase and sends straight to Notes / Todos (Toast offers 3.6s `编辑`).
// - Slide UP (`上滑锁定`): keeps exact same card height & position while morphing the lower pills in place
//   into compact `再编辑` and `一键发小记` / `一键建待办` pills + inline `×` cancel & `⏸/▶` pause controls.
// - Slide LEFT (`左滑取消`) or tap `×`: cancels cleanly without creating any draft.
// - Parallelizes WebSocket stream pre-connect with microphone acquisition to reduce cold-start latency.

import { OverlayStore } from "./overlay-store.js?v=sync-20270102-2";

export const VOICE_ASR_SETTINGS_KEY = "tianzi.voice-asr.v1";
export const VOICE_HINT_SEEN_KEY = "tianzi.voice-hint-seen.v1";

export const VOICE_CLOUD_PROVIDERS = Object.freeze({
  auto: { label: "自动选择（按云端已配置优先）" },
  doubao_stream: { label: "火山引擎 · 豆包流式 2.0（逐字实时）" },
  doubao: { label: "火山引擎 · 豆包录音文件 2.0（极速版）" },
  aliyun: { label: "阿里云百炼 · Qwen3-ASR-Flash（推荐）" },
  siliconflow: { label: "硅基流动 · SenseVoiceSmall（免费）" },
  siliconflow_tele: { label: "硅基流动 · TeleSpeechASR（免费中文）" }
});

export const PAID_VOICE_CLOUD_PROVIDERS = Object.freeze(["doubao_stream", "doubao", "aliyun"]);

export function isPaidVoiceCloudProvider(provider = "") {
  return PAID_VOICE_CLOUD_PROVIDERS.includes(String(provider || "").trim().toLowerCase());
}

export const VOICE_ASR_PRESETS = Object.freeze({
  aliyun: {
    label: "阿里云百炼 Qwen3-ASR-Flash（推荐）",
    protocol: "aliyun_qwen_asr",
    apiUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    model: "qwen3-asr-flash",
    language: "zh",
    modelLabel: "模型名称",
    modelPlaceholder: "qwen3-asr-flash",
    keyLabel: "API Key（百炼 DASHSCOPE_API_KEY）",
    keyPlaceholder: "粘贴百炼 sk-... API Key",
    needsAppId: false,
    corsNote: "若浏览器直连遇跨域拦截，请切回「云端服务」经 Supabase 中转使用。"
  },
  doubao: {
    label: "火山引擎 · 豆包录音文件识别极速版",
    protocol: "doubao_flash",
    apiUrl: "https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash",
    model: "volc.bigasr.auc_turbo",
    language: "zh",
    modelLabel: "Resource ID",
    modelPlaceholder: "volc.bigasr.auc_turbo",
    keyLabel: "API Key / Access Token",
    keyPlaceholder: "新版填 X-Api-Key；旧版填 Access Token",
    needsAppId: true,
    corsNote: "豆包官方接口一般不允许浏览器直接跨域，推荐在「云端服务」中配置 Supabase Secrets 使用；直连仅适用于支持跨域的代理地址。"
  },
  siliconflow: {
    label: "硅基流动 SenseVoiceSmall（免费）",
    protocol: "openai_audio",
    apiUrl: "https://api.siliconflow.cn/v1/audio/transcriptions",
    model: "FunAudioLLM/SenseVoiceSmall",
    language: "",
    modelLabel: "模型名称",
    modelPlaceholder: "FunAudioLLM/SenseVoiceSmall",
    keyLabel: "API Key",
    keyPlaceholder: "粘贴你的硅基流动 API Key",
    needsAppId: false,
    corsNote: ""
  },
  siliconflow_tele: {
    label: "硅基流动 TeleSpeechASR（免费中文）",
    protocol: "openai_audio",
    apiUrl: "https://api.siliconflow.cn/v1/audio/transcriptions",
    model: "TeleAI/TeleSpeechASR",
    language: "",
    modelLabel: "模型名称",
    modelPlaceholder: "TeleAI/TeleSpeechASR",
    keyLabel: "API Key",
    keyPlaceholder: "粘贴你的硅基流动 API Key",
    needsAppId: false,
    corsNote: ""
  },
  groq: {
    label: "Groq Whisper Large V3 Turbo",
    protocol: "openai_audio",
    apiUrl: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3-turbo",
    language: "zh",
    modelLabel: "模型名称",
    modelPlaceholder: "whisper-large-v3-turbo",
    keyLabel: "API Key",
    keyPlaceholder: "粘贴你的 Groq API Key",
    needsAppId: false,
    corsNote: ""
  },
  custom: {
    label: "自定义 OpenAI 兼容接口",
    protocol: "openai_audio",
    apiUrl: "",
    model: "",
    language: "",
    modelLabel: "模型名称",
    modelPlaceholder: "填写模型名称（选填）",
    keyLabel: "API Key",
    keyPlaceholder: "粘贴你的 API Key",
    needsAppId: false,
    corsNote: ""
  }
});

const LONG_PRESS_MS = 340;
const SHORT_TAP_SLOP_PX = 18;
const PRE_MOVE_CANCEL_PX = 28;
const SLIDE_UP_LOCK_PX = 58;
const SLIDE_LEFT_CANCEL_PX = 64;
const SLIDE_RIGHT_RESUME_PX = 40;
const MIN_HOLD_DURATION_MS = 320;
const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_MS = 450;
const OVERLAP_TAIL_MS = 320;
const HOLD_PAUSE_FLUSH_MS = 1200;
const HOLD_SOFT_MAX_SEGMENT_MS = 14000;
const HOLD_HARD_MAX_SEGMENT_MS = 22000;
const LOCKED_PAUSE_FLUSH_MS = 1200;
const MIN_SPEECH_ACTIVE_MS = 260;
const LOCKED_SOFT_MAX_SEGMENT_MS = 14000;
const LOCKED_SOFT_DIP_MS = 220;
const LOCKED_HARD_MAX_SEGMENT_MS = 22000;
const UNTRIGGERED_BUFFER_MAX_MS = 25000;
const UNTRIGGERED_SAFETY_FLUSH_MS = 10000;
const UNTRIGGERED_SAFETY_PEAK_AMP = 0.0025;
const STREAM_CHUNK_SEND_MS = 160;
const STREAM_FALLBACK_MAX_MS = 60000;
const STREAM_REPLAY_MAX_MS = 15000;
const STREAM_ROTATE_MS = 125000;
const STREAM_FINISH_WAIT_MS = 5000;
const STREAM_MAX_RECONNECTS = 3;
const STREAM_MAX_SILENCE_RESTARTS = 6;
const STREAM_RECONNECT_DELAYS_MS = [320, 750, 1400];
const TRANSCRIBE_TIMEOUT_MS = 25000;
const FINISH_FLUSH_WAIT_MS = 15000;
const MIN_AUDIO_BYTES = 500;
const MIN_PCM_DURATION_SEC = 0.2;
const MIN_VALID_PEAK_AMP = 0.00025;
const AUDIO_CTX_RESUME_TIMEOUT_MS = 420;
const PCM_RETRY_MS = 1000;
const PCM_WATCHDOG_MS = 2800;
const NOISE_FLOOR_INIT = 0.002;
const NOISE_FLOOR_MIN = 0.0006;
const NOISE_FLOOR_MAX = 0.0055;
const NORM_TARGET_RMS = 0.1;
const NORM_TARGET_PEAK = 0.78;
const NORM_MAX_GAIN = 16.0;
const STREAM_AGC_TARGET_RMS = 0.09;
const STREAM_AGC_TARGET_PEAK = 0.78;
const STREAM_AGC_MAX_GAIN = 10.0;

async function requestMicrophoneStream() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true
      }
    });
  } catch (err) {
    if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError" || err?.name === "NotFoundError") {
      throw err;
    }
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  }
}

function normalizePresetProfile(presetKey, rawProfile = {}) {
  const presetObj = VOICE_ASR_PRESETS[presetKey] || VOICE_ASR_PRESETS.aliyun;
  return {
    apiUrl: String(rawProfile?.apiUrl ?? presetObj.apiUrl ?? "").trim() || presetObj.apiUrl || "",
    model: String(rawProfile?.model ?? presetObj.model ?? "").trim() || presetObj.model || "",
    apiKey: String(rawProfile?.apiKey || "").trim(),
    appId: String(rawProfile?.appId || "").trim()
  };
}

export function parseVoiceHotwords(raw = "") {
  return String(raw || "")
    .slice(0, 800)
    .split(/[,，、;\n\r；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 120);
}

export function getVoicePresetProfile(cfg, presetKey) {
  const key = Object.prototype.hasOwnProperty.call(VOICE_ASR_PRESETS, presetKey) ? presetKey : "aliyun";
  const fromMap = cfg?.profiles && typeof cfg.profiles === "object" ? cfg.profiles[key] : null;
  if (fromMap && typeof fromMap === "object") {
    return normalizePresetProfile(key, fromMap);
  }
  if (cfg?.preset === key) {
    return normalizePresetProfile(key, {
      apiUrl: cfg.apiUrl,
      model: cfg.model,
      apiKey: cfg.apiKey,
      appId: cfg.appId
    });
  }
  return normalizePresetProfile(key, {});
}

export function readVoiceAsrConfig() {
  const defaultPreset = "aliyun";
  const defaultProfile = normalizePresetProfile(defaultPreset, {});
  const fallback = {
    mode: "cloud",
    cloudProvider: "auto",
    hotwords: "",
    preset: defaultPreset,
    apiUrl: defaultProfile.apiUrl,
    model: defaultProfile.model,
    apiKey: "",
    appId: "",
    profiles: {}
  };
  try {
    const raw = JSON.parse(localStorage.getItem(VOICE_ASR_SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const mode = raw.mode === "direct" ? "direct" : "cloud";
    const cloudProvider = Object.prototype.hasOwnProperty.call(VOICE_CLOUD_PROVIDERS, raw.cloudProvider)
      ? raw.cloudProvider
      : "auto";
    const preset = Object.prototype.hasOwnProperty.call(VOICE_ASR_PRESETS, raw.preset) ? raw.preset : "siliconflow";
    const profiles = {};
    if (raw.profiles && typeof raw.profiles === "object") {
      Object.keys(VOICE_ASR_PRESETS).forEach((k) => {
        if (raw.profiles[k] && typeof raw.profiles[k] === "object") {
          profiles[k] = normalizePresetProfile(k, raw.profiles[k]);
        }
      });
    }
    const activeProfile = normalizePresetProfile(preset, {
      apiUrl: raw.apiUrl || profiles[preset]?.apiUrl,
      model: raw.model || profiles[preset]?.model,
      apiKey: raw.apiKey !== undefined ? raw.apiKey : profiles[preset]?.apiKey,
      appId: raw.appId !== undefined ? raw.appId : profiles[preset]?.appId
    });
    profiles[preset] = activeProfile;
    return {
      mode,
      cloudProvider,
      hotwords: String(raw.hotwords || "").trim().slice(0, 800),
      preset,
      apiUrl: activeProfile.apiUrl,
      model: activeProfile.model,
      apiKey: activeProfile.apiKey,
      appId: activeProfile.appId,
      profiles
    };
  } catch {
    return fallback;
  }
}

export function saveVoiceAsrConfig(next) {
  const prev = readVoiceAsrConfig();
  const mode = next?.mode !== undefined
    ? (next.mode === "direct" ? "direct" : "cloud")
    : prev.mode;
  const cloudProvider = next?.cloudProvider !== undefined
    ? (Object.prototype.hasOwnProperty.call(VOICE_CLOUD_PROVIDERS, next.cloudProvider) ? next.cloudProvider : "auto")
    : prev.cloudProvider;
  const hotwords = next?.hotwords !== undefined
    ? String(next.hotwords || "").trim().slice(0, 800)
    : prev.hotwords;
  const preset = next?.preset !== undefined
    ? (Object.prototype.hasOwnProperty.call(VOICE_ASR_PRESETS, next.preset) ? next.preset : prev.preset)
    : prev.preset;

  const profiles = { ...(prev.profiles || {}) };
  if (next?.profiles && typeof next.profiles === "object") {
    Object.keys(VOICE_ASR_PRESETS).forEach((k) => {
      if (next.profiles[k] && typeof next.profiles[k] === "object") {
        profiles[k] = normalizePresetProfile(k, next.profiles[k]);
      }
    });
  }
  const existingForPreset = profiles[preset] || getVoicePresetProfile(prev, preset);
  const activeProfile = normalizePresetProfile(preset, {
    apiUrl: next?.apiUrl !== undefined ? next.apiUrl : existingForPreset.apiUrl,
    model: next?.model !== undefined ? next.model : existingForPreset.model,
    apiKey: next?.apiKey !== undefined ? next.apiKey : existingForPreset.apiKey,
    appId: next?.appId !== undefined ? next.appId : existingForPreset.appId
  });
  profiles[preset] = activeProfile;

  const clean = {
    mode,
    cloudProvider,
    hotwords,
    preset,
    apiUrl: activeProfile.apiUrl,
    model: activeProfile.model,
    apiKey: activeProfile.apiKey,
    appId: activeProfile.appId,
    profiles
  };
  try {
    localStorage.setItem(VOICE_ASR_SETTINGS_KEY, JSON.stringify(clean));
  } catch { /* ignore */ }
  return clean;
}

async function blobToBase64(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function inferMimeForExt(ext = "wav", blobType = "") {
  const lower = String(ext || "").toLowerCase();
  if (lower === "wav") return "audio/wav";
  if (lower === "mp3") return "audio/mpeg";
  if (lower === "ogg") return "audio/ogg";
  if (lower === "m4a" || lower === "mp4") return "audio/mp4";
  if (lower === "webm") return "audio/webm";
  return blobType || "audio/wav";
}

export function buildAliyunAsrPayload({ base64, mime = "audio/wav", model = "qwen3-asr-flash", language = "zh", hotwords = [] }) {
  const messages = [];
  if (Array.isArray(hotwords) && hotwords.length) {
    messages.push({
      role: "system",
      content: [{ type: "text", text: `Vocabulary: ${hotwords.join(", ")}` }]
    });
  }
  messages.push({
    role: "user",
    content: [{
      type: "input_audio",
      input_audio: { data: `data:${mime};base64,${base64}` }
    }]
  });
  return {
    model: model || "qwen3-asr-flash",
    messages,
    stream: false,
    asr_options: {
      ...(language ? { language } : {}),
      enable_itn: true
    }
  };
}

export function parseAliyunAsrText(parsed) {
  const content = parsed?.choices?.[0]?.message?.content;
  if (typeof content === "string") return cleanAsrTranscript(content);
  if (Array.isArray(content)) {
    return cleanAsrTranscript(content.map((p) => (typeof p === "string" ? p : String(p?.text || ""))).join(""));
  }
  return cleanAsrTranscript(parsed?.text || "");
}

export function buildDoubaoAsrPayload({ base64, ext = "wav", hotwords = [], uid = "tianzi-user" }) {
  const fmt = ext === "m4a" ? "mp4" : (ext || "wav");
  const audio = { format: fmt, data: base64 };
  if (fmt === "wav") {
    audio.rate = TARGET_SAMPLE_RATE;
    audio.bits = 16;
    audio.channel = 1;
  }
  const request = {
    model_name: "bigmodel",
    enable_itn: true,
    enable_punc: true
  };
  if (Array.isArray(hotwords) && hotwords.length) {
    request.corpus = {
      context: JSON.stringify({
        hotwords: hotwords.map((word) => ({ word }))
      })
    };
  }
  return {
    user: { uid },
    audio,
    request
  };
}

export function buildDoubaoAsrHeaders({ apiKey = "", appId = "", resourceId = "volc.bigasr.auc_turbo", requestId = "" }) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Api-Resource-Id": resourceId || "volc.bigasr.auc_turbo",
    "X-Api-Request-Id": requestId || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `tz-${Date.now()}-${Math.random().toString(16).slice(2)}`),
    "X-Api-Sequence": "-1"
  };
  if (appId) {
    headers["X-Api-App-Key"] = appId;
    headers["X-Api-Access-Key"] = apiKey;
  } else {
    headers["X-Api-Key"] = apiKey;
  }
  return headers;
}

export function parseDoubaoAsrResult(parsed, headerStatusCode = "", headerMessage = "") {
  const bodyCode = parsed?.code != null
    ? String(parsed.code)
    : (parsed?.header?.code != null ? String(parsed.header.code) : "");
  const statusCode = String(headerStatusCode || bodyCode || "").trim();
  if (statusCode === "20000003") {
    return { ok: true, text: "" };
  }
  if (statusCode && statusCode !== "20000000") {
    const msg = String(headerMessage || parsed?.message || parsed?.header?.message || "").trim();
    return {
      ok: false,
      error: msg ? `豆包语音识别失败：${msg} (${statusCode})` : `豆包语音返回异常 (${statusCode})`
    };
  }
  let text = "";
  if (typeof parsed?.result?.text === "string" && parsed.result.text.trim()) {
    text = parsed.result.text;
  } else if (typeof parsed?.text === "string" && parsed.text.trim()) {
    text = parsed.text;
  } else if (Array.isArray(parsed?.result?.utterances)) {
    text = parsed.result.utterances.map((u) => String(u?.text || "")).join("");
  }
  return { ok: true, text: cleanAsrTranscript(text) };
}

export function cleanAsrTranscript(raw = "") {
  const cleaned = String(raw || "")
    .replace(/<\|[^|>]+\|>/g, "")
    .replace(/\r/g, "")
    .trim();
  if (!cleaned || /^[\s，。！？、,.!?;:·…~—\-]+$/.test(cleaned)) return "";
  return cleaned;
}

export function joinVoiceTranscriptText(existing = "", addition = "") {
  const prev = String(existing || "");
  const next = String(addition || "").trim();
  if (!next) return prev;
  if (!prev.trim()) return next;
  const trimmedPrev = prev.replace(/[ \t]+$/, "");
  const lastChar = trimmedPrev.slice(-1);
  const firstChar = next[0];
  const needSpace = /[A-Za-z0-9]$/.test(lastChar) && /^[A-Za-z0-9]/.test(firstChar);
  return needSpace ? `${trimmedPrev} ${next}` : `${trimmedPrev}${next}`;
}

export function downsampleToFloat32(chunks, inputSampleRate, targetRate = TARGET_SAMPLE_RATE) {
  let totalLen = 0;
  for (let i = 0; i < chunks.length; i += 1) totalLen += chunks[i].length;
  if (!totalLen) return new Float32Array(0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    merged.set(chunks[i], offset);
    offset += chunks[i].length;
  }
  if (!inputSampleRate || inputSampleRate <= targetRate) {
    return merged;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.floor(merged.length / ratio));
  const result = new Float32Array(newLength);
  let outIdx = 0;
  let inOffset = 0;
  while (outIdx < newLength) {
    const nextInOffset = Math.min(merged.length, Math.round((outIdx + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = inOffset; i < nextInOffset; i += 1) {
      accum += merged[i];
      count += 1;
    }
    result[outIdx] = count > 0 ? accum / count : merged[Math.min(inOffset, merged.length - 1)];
    outIdx += 1;
    inOffset = nextInOffset;
  }
  return result;
}

export function trimDeadSilenceFloat32(samples, sampleRate = TARGET_SAMPLE_RATE) {
  if (!samples || samples.length <= sampleRate * 0.9) return samples;
  let maxPeak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i] < 0 ? -samples[i] : samples[i];
    if (a > maxPeak) maxPeak = a;
  }
  if (maxPeak < 0.003) return samples;
  const win = Math.max(160, Math.round(sampleRate * 0.02));
  const threshold = Math.max(0.0012, maxPeak * 0.04);
  let firstActive = -1;
  let lastActive = -1;
  for (let start = 0; start < samples.length; start += win) {
    const end = Math.min(samples.length, start + win);
    let winPeak = 0;
    for (let i = start; i < end; i += 1) {
      const a = samples[i] < 0 ? -samples[i] : samples[i];
      if (a > winPeak) winPeak = a;
    }
    if (winPeak >= threshold) {
      if (firstActive === -1) firstActive = start;
      lastActive = end;
    }
  }
  if (firstActive === -1 || lastActive <= firstActive) return samples;
  const headPad = Math.round(sampleRate * 0.3);
  const tailPad = Math.round(sampleRate * 0.35);
  const startIdx = Math.max(0, firstActive - headPad);
  const endIdx = Math.min(samples.length, lastActive + tailPad);
  if (endIdx - startIdx < Math.round(sampleRate * 0.25)) return samples;
  return samples.subarray(startIdx, endIdx);
}

export function normalizeAndEncodePcm16(samples) {
  if (!samples || !samples.length) return null;
  let peak = 0;
  let fullSumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const a = s < 0 ? -s : s;
    if (a > peak) peak = a;
    fullSumSq += s * s;
  }
  if (peak < MIN_VALID_PEAK_AMP) return null;
  const activeFloor = peak * 0.12;
  let activeSumSq = 0;
  let activeCount = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const a = s < 0 ? -s : s;
    if (a >= activeFloor) {
      activeSumSq += s * s;
      activeCount += 1;
    }
  }
  const activeRms = activeCount >= 160
    ? Math.sqrt(activeSumSq / activeCount)
    : Math.sqrt(fullSumSq / samples.length);
  const rmsGain = activeRms > 1e-5 ? (NORM_TARGET_RMS / activeRms) : 1;
  const peakGain = peak > 1e-5 ? (NORM_TARGET_PEAK / peak) : 1;
  const gain = Math.max(1.0, Math.min(rmsGain, peakGain, NORM_MAX_GAIN));

  const int16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    let v = samples[i] * gain;
    if (v > 0.95) {
      v = 0.95 + 0.05 * Math.tanh((v - 0.95) / 0.05);
    } else if (v < -0.95) {
      v = -0.95 - 0.05 * Math.tanh((-v - 0.95) / 0.05);
    }
    const clamped = Math.max(-1, Math.min(1, v));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return { int16, peak, rms: activeRms, gain };
}

export function prepareWavBlobFromPcmChunks(chunks, inputSampleRate, { trimSilence = true } = {}) {
  const downsampled = downsampleToFloat32(chunks, inputSampleRate, TARGET_SAMPLE_RATE);
  if (downsampled.length < Math.round(TARGET_SAMPLE_RATE * MIN_PCM_DURATION_SEC)) return null;
  const prepared = trimSilence ? trimDeadSilenceFloat32(downsampled, TARGET_SAMPLE_RATE) : downsampled;
  const encoded = normalizeAndEncodePcm16(prepared);
  if (!encoded) return null;
  return encodePcm16ToWavBlob(encoded.int16, TARGET_SAMPLE_RATE);
}

export function createStreamGainState() {
  return { gain: 1.5 };
}

export function updateAdaptiveNoiseFloor(currentFloor, rms) {
  const safeFloor = Number.isFinite(currentFloor) ? currentFloor : NOISE_FLOOR_INIT;
  if (rms < safeFloor) {
    return Math.min(NOISE_FLOOR_MAX, Math.max(NOISE_FLOOR_MIN, safeFloor * 0.88 + rms * 0.12));
  }
  const sample = Math.min(rms, NOISE_FLOOR_MAX);
  return Math.min(NOISE_FLOOR_MAX, Math.max(NOISE_FLOOR_MIN, safeFloor * 0.992 + sample * 0.008));
}

export function encodePcmChunksToStreamBytes(chunks, inputSampleRate, gainState = null) {
  const downsampled = downsampleToFloat32(chunks, inputSampleRate, TARGET_SAMPLE_RATE);
  if (!downsampled.length) return null;

  let sum = 0;
  for (let i = 0; i < downsampled.length; i += 1) sum += downsampled[i];
  const mean = sum / downsampled.length;
  const removeDc = Math.abs(mean) > 0.0005;

  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < downsampled.length; i += 1) {
    const s = removeDc ? (downsampled[i] - mean) : downsampled[i];
    const a = s < 0 ? -s : s;
    if (a > peak) peak = a;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / downsampled.length);

  let startGain = 1.0;
  let endGain = 1.0;
  if (gainState && typeof gainState === "object") {
    const prevGain = Number.isFinite(gainState.gain) && gainState.gain >= 1.0 ? gainState.gain : 1.5;
    startGain = prevGain;
    if (peak < 0.0015) {
      const targetFloorGain = Math.min(prevGain, 2.0);
      endGain = Math.max(1.0, prevGain * 0.85 + targetFloorGain * 0.15);
    } else {
      const rmsGain = rms > 1e-4 ? (STREAM_AGC_TARGET_RMS / rms) : 1.0;
      const peakGain = peak > 1e-4 ? (STREAM_AGC_TARGET_PEAK / peak) : 1.0;
      const desiredGain = Math.max(1.0, Math.min(rmsGain, peakGain, STREAM_AGC_MAX_GAIN));
      if (desiredGain < prevGain) {
        const safeCap = peak > 1e-4 ? (0.95 / peak) : desiredGain;
        startGain = Math.max(1.0, Math.min(prevGain, peak > 1e-4 ? (1.2 / peak) : prevGain));
        endGain = Math.max(1.0, Math.min(prevGain * 0.35 + desiredGain * 0.65, safeCap));
      } else {
        endGain = Math.max(1.0, prevGain * 0.4 + desiredGain * 0.6);
      }
    }
    gainState.gain = endGain;
  }

  const int16 = new Int16Array(downsampled.length);
  const denom = downsampled.length > 1 ? (downsampled.length - 1) : 1;
  for (let i = 0; i < downsampled.length; i += 1) {
    const raw = removeDc ? (downsampled[i] - mean) : downsampled[i];
    const g = startGain === endGain ? endGain : (startGain + ((endGain - startGain) * i) / denom);
    let v = raw * g;
    if (v > 0.95) {
      v = 0.95 + 0.05 * Math.tanh((v - 0.95) / 0.05);
    } else if (v < -0.95) {
      v = -0.95 - 0.05 * Math.tanh((-v - 0.95) / 0.05);
    }
    const clamped = Math.max(-1, Math.min(1, v));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return new Uint8Array(int16.buffer);
}

function collectTailFrames(frames, sampleRate, tailMs = OVERLAP_TAIL_MS) {
  if (!frames.length || tailMs <= 0) return { frames: [], samples: 0 };
  const targetSamples = Math.round(((sampleRate || 48000) * tailMs) / 1000);
  const picked = [];
  let total = 0;
  for (let i = frames.length - 1; i >= 0; i -= 1) {
    picked.unshift(frames[i]);
    total += frames[i].length;
    if (total >= targetSamples) break;
  }
  return { frames: picked, samples: total };
}

function encodePcm16ToWavBlob(int16Samples, sampleRate = TARGET_SAMPLE_RATE) {
  const dataBytes = int16Samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeStr = (pos, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(pos + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);
  const dst = new Int16Array(buffer, 44);
  dst.set(int16Samples);
  return new Blob([buffer], { type: "audio/wav" });
}

function pickRecorderFormat() {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" }
  ];
  for (const item of candidates) {
    try {
      if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(item.mimeType)) {
        return item;
      }
    } catch { /* ignore */ }
  }
  return { mimeType: "", ext: "webm" };
}

function formatElapsed(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function triggerHaptic(kind = "longPress") {
  try {
    if (window.TianziAndroid?.hapticTick) {
      window.TianziAndroid.hapticTick(kind);
      return;
    }
  } catch { /* ignore */ }
  try {
    navigator.vibrate?.(kind === "cancel" ? [12, 24, 12] : 18);
  } catch { /* ignore */ }
}

const VOICE_PAUSE_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="4" y="3.2" width="2.8" height="9.6" rx="1"/><rect x="9.2" y="3.2" width="2.8" height="9.6" rx="1"/></svg>`;
const VOICE_PLAY_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M5 3.6 12.6 8 5 12.4V3.6Z"/></svg>`;

export function createVoiceCaptureController({
  getView,
  getSupabaseUrl,
  getSupabaseKey,
  getAccessToken,
  getVoiceEntitlement,
  refreshAccessToken,
  onTranscript,
  onOpenSettings,
  showToast
}) {
  let holdTimer = 0;
  let holdStartX = 0;
  let holdStartY = 0;
  let activeTouchId = null;
  let activePointerId = null;
  let touchMovedTooFarForTap = false;
  let lastTouchEventAt = 0;
  let activeButtonEl = null;
  let activeTargetView = ""; // "notes" | "todos"
  let suppressNextClickUntil = 0;
  // idle | preparing | holding | canceling | locked | finishing
  let phase = "idle";
  let finishingMode = "send"; // "send" | "edit"
  let isPaused = false;
  let lastRenderedTranscriptLen = 0;
  let activeSessionToken = 0;
  let hintTimer = 0;

  // Reusable gesture-unlocked AudioContext + exclusive ScriptProcessor / MediaRecorder fallback
  let sharedAudioCtx = null;
  let audioCtxUnlocked = false;
  let mediaStream = null;
  let keepAliveAudioEl = null;
  let mediaSourceNode = null;
  let analyser = null;
  let pcmProcessor = null;
  let silentGainNode = null;
  let pcmFrameCount = 0;
  let pcmAnySignalFrameCount = 0;
  let pcmRetryTimer = 0;
  let pcmWatchdogTimer = 0;
  let backupRecorder = null;
  let backupChunks = [];
  let backupFormat = null;
  let usingPcmPipeline = false;
  let wakeLockSentinel = null;

  let waveRaf = 0;
  let timerInterval = 0;
  let recordStartedAt = 0;
  let activeSpeakingMsTotal = 0;
  let lastTickAt = 0;

  // VAD chunking & full-audio safety buffers
  let preRollFrames = [];
  let preRollSamples = 0;
  let untriggeredFrames = [];
  let untriggeredSamples = 0;
  let untriggeredPeakAmp = 0;
  let segmentFrames = [];
  let segmentTotalMs = 0;
  let segmentSpeechMs = 0;
  let segmentSilenceMs = 0;
  let segmentDipMs = 0;
  let segmentHasSpeech = false;
  let segmentPeakRms = 0;
  let segmentPeakAmp = 0;
  let sessionPeakRms = 0;
  let sessionPeakAmp = 0;
  let noiseFloor = NOISE_FLOOR_INIT;
  let lastLiveRms = 0;

  // Ordered incremental ASR queue & accumulated text
  let segmentSeq = 0;
  let nextCommitSeq = 1;
  let inFlightCount = 0;
  let totalEnqueuedSegments = 0;
  let sessionTranscript = "";
  let lastAsrError = "";
  let lastSentBytes = 0;
  let lastSentExt = "";
  let lastSentChannel = "";
  let pendingQueue = [];
  let completedMap = new Map();
  let activeControllers = new Set();
  let idleWaiters = [];
  let shownChunkErrorToastAt = 0;

  // True word-by-word WebSocket streaming state (Doubao Streaming 2.0 via Edge Function)
  let liveStreamActive = false;
  let liveStreamWs = null;
  let liveStreamReady = false;
  let liveStreamReceivedText = false;
  let liveStreamEverUsed = false;
  let liveStreamConfirmedText = "";
  let liveStreamCurrentText = "";
  let liveStreamPendingBytes = [];
  let liveStreamSampleBatch = [];
  let liveStreamSampleBatchMs = 0;
  let liveStreamFallbackFrames = [];
  let liveStreamFallbackSamples = 0;
  let liveStreamReconnectFrames = [];
  let liveStreamReconnectSamples = 0;
  let liveStreamStartedAt = 0;
  let liveStreamRotating = false;
  let liveStreamReconnecting = false;
  let liveStreamReconnectTimer = 0;
  let liveStreamReconnectAttempts = 0;
  let liveStreamSilenceRestarts = 0;
  let liveStreamAuthRefreshed = false;
  let liveStreamGainState = createStreamGainState();
  let liveStreamFinishWaiters = [];

  // Elevated minimal voice modal DOM helpers (Scheme A1-a)
  const centerModalEl = () => document.getElementById("voice-capture-modal");
  const centerStageEl = () => document.getElementById("voice-capture-stage");
  const centerTimerEl = () => document.getElementById("voice-capture-timer");
  const centerLockedTimerEl = () => document.getElementById("voice-capture-locked-timer");
  const centerTranscriptBoxEl = () => document.getElementById("voice-capture-transcript");
  const centerTranscriptPlaceholderEl = () => document.getElementById("voice-capture-transcript-placeholder");
  const centerTranscriptTextEl = () => document.getElementById("voice-capture-transcript-text");
  const centerCaretEl = () => document.getElementById("voice-capture-caret");
  const centerHintEl = () => document.getElementById("voice-capture-hint");
  const centerHoldBarEl = () => document.getElementById("voice-capture-hold-bar");
  const centerLockedBarEl = () => document.getElementById("voice-capture-locked-bar");
  const centerGesturesEl = () => document.getElementById("voice-capture-gestures");
  const centerCueCancelTextEl = () => document.getElementById("voice-capture-cue-cancel-text");
  const centerLockedActionsEl = () => document.getElementById("voice-capture-locked-actions");
  const centerLockedPauseBtnEl = () => document.getElementById("voice-capture-locked-pause");
  const centerLockedSendLabelEl = () => document.getElementById("voice-capture-locked-send-label");
  const centerActionsEl = () => document.getElementById("voice-capture-actions");

  function primeAudioContextInGesture({ suspendAfterUnlock = false } = {}) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
        sharedAudioCtx = new Ctx();
      }
      if (sharedAudioCtx.state === "running") {
        audioCtxUnlocked = true;
        if (suspendAfterUnlock && phase === "idle") {
          void sharedAudioCtx.suspend().catch(() => {});
        }
        return;
      }
      if (sharedAudioCtx.state === "suspended") {
        const ctxRef = sharedAudioCtx;
        void ctxRef.resume().then(() => {
          if (ctxRef.state === "running") {
            audioCtxUnlocked = true;
            if (suspendAfterUnlock && phase === "idle" && sharedAudioCtx === ctxRef) {
              void ctxRef.suspend().catch(() => {});
            }
          }
        }).catch(() => {});
      }
    } catch { /* ignore */ }
  }

  function resumeAudioCtxWithTimeout(ctx, timeoutMs = AUDIO_CTX_RESUME_TIMEOUT_MS) {
    if (!ctx) return Promise.resolve(false);
    if (ctx.state === "running") {
      audioCtxUnlocked = true;
      return Promise.resolve(true);
    }
    if (ctx.state === "closed") return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (ok) audioCtxUnlocked = true;
        resolve(ok);
      };
      const t = setTimeout(() => done(ctx.state === "running"), timeoutMs);
      try {
        Promise.resolve(ctx.resume()).then(
          () => done(ctx.state === "running"),
          () => done(ctx.state === "running")
        );
      } catch {
        done(ctx.state === "running");
      }
    });
  }

  async function ensureRunningAudioContext({ forceRecreate = false } = {}) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (forceRecreate && sharedAudioCtx) {
      const oldCtx = sharedAudioCtx;
      sharedAudioCtx = null;
      try { void oldCtx.close?.().catch?.(() => {}); } catch { /* ignore */ }
    }
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new Ctx();
    }
    if (await resumeAudioCtxWithTimeout(sharedAudioCtx)) {
      return sharedAudioCtx;
    }
    // Android WebView can wedge a previously suspended AudioContext across background transitions;
    // recreate once and attempt a fresh resume.
    if (!forceRecreate) {
      const staleCtx = sharedAudioCtx;
      sharedAudioCtx = null;
      try { void staleCtx.close?.().catch?.(() => {}); } catch { /* ignore */ }
      try {
        sharedAudioCtx = new Ctx();
        await resumeAudioCtxWithTimeout(sharedAudioCtx);
      } catch { /* ignore */ }
    }
    return sharedAudioCtx;
  }

  function setButtonTouchDownUi(el, down) {
    document.querySelectorAll("[data-bnav-center-add], #mobile-note-add, #mobile-todo-add").forEach((btn) => {
      btn.classList.toggle("is-voice-touch-down", Boolean(down && btn === el));
    });
  }

  function setButtonPressedUi(pressed) {
    document.querySelectorAll("[data-bnav-center-add], #mobile-note-add, #mobile-todo-add").forEach((el) => {
      el.classList.toggle("is-voice-holding", Boolean(pressed && el === activeButtonEl));
    });
  }

  function releaseActivePointerCapture() {
    try {
      if (activeButtonEl && activePointerId !== null && activeButtonEl.hasPointerCapture?.(activePointerId)) {
        activeButtonEl.releasePointerCapture(activePointerId);
      }
    } catch { /* ignore */ }
  }

  async function acquireWakeLock() {
    try {
      if ("wakeLock" in navigator && navigator.wakeLock?.request && !wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request("screen");
        wakeLockSentinel?.addEventListener?.("release", () => {
          wakeLockSentinel = null;
        });
      }
    } catch { /* optional */ }
  }

  function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    const ref = wakeLockSentinel;
    wakeLockSentinel = null;
    try { void ref.release(); } catch { /* ignore */ }
  }

  function notifyIdleWaitersIfDone() {
    if (inFlightCount === 0 && pendingQueue.length === 0) {
      const list = idleWaiters.splice(0, idleWaiters.length);
      list.forEach((fn) => {
        try { fn(); } catch { /* ignore */ }
      });
    }
  }

  function waitForAsrIdle(timeoutMs = FINISH_FLUSH_WAIT_MS) {
    if (inFlightCount === 0 && pendingQueue.length === 0) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve();
      };
      const t = setTimeout(finish, timeoutMs);
      idleWaiters.push(finish);
    });
  }

  function closeCenterOverlay(reason = "done") {
    const el = centerModalEl();
    if (el && !el.hidden) {
      OverlayStore.popModal("voice-capture-modal", reason, { skipOnClose: true });
    }
  }

  function setCenterGestureProgress(upRatio = 0, leftRatio = 0) {
    const stage = centerStageEl();
    if (!stage) return;
    stage.style.setProperty("--voice-up-progress", String(Math.max(0, Math.min(1, upRatio)).toFixed(3)));
    stage.style.setProperty("--voice-left-progress", String(Math.max(0, Math.min(1, leftRatio)).toFixed(3)));
  }

  function syncTranscriptScrollFade(box) {
    if (!box) return;
    box.classList.toggle("is-scrolled-top", box.scrollTop > 4);
  }

  function updateModalUi() {
    const modal = centerModalEl();
    const stage = centerStageEl();
    if (!stage) return;
    const isTodo = activeTargetView === "todos";
    const isFinishing = phase === "finishing";
    const isCanceling = phase === "canceling";
    const isLocked = phase === "locked";
    const isHoldingState = phase === "preparing" || phase === "holding" || isCanceling;

    modal?.classList.toggle("is-locked-backdrop", isLocked);
    stage.classList.toggle("is-canceling", isCanceling);
    stage.classList.toggle("is-locked", isLocked);
    stage.classList.toggle("is-paused", isLocked && isPaused);
    stage.classList.toggle("is-transcribing", isFinishing);

    const elapsedStr = formatElapsed(activeSpeakingMsTotal);
    const timer = centerTimerEl();
    if (timer) timer.textContent = elapsedStr;
    const lockedTimer = centerLockedTimerEl();
    if (lockedTimer) lockedTimer.textContent = elapsedStr;

    const textEl = centerTranscriptTextEl();
    const phEl = centerTranscriptPlaceholderEl();
    const caretEl = centerCaretEl();
    const box = centerTranscriptBoxEl();
    const hasText = Boolean(sessionTranscript.trim());
    const textChanged = sessionTranscript.length !== lastRenderedTranscriptLen;
    if (textEl) textEl.textContent = sessionTranscript;
    if (phEl) {
      phEl.hidden = hasText;
      if (isCanceling) {
        phEl.textContent = "松开手将取消本次录音";
      } else if (phase === "preparing") {
        phEl.textContent = "准备中…";
      } else if (isLocked && isPaused) {
        phEl.textContent = "已暂停，点右侧继续说话…";
      } else if (!usingPcmPipeline && backupRecorder) {
        phEl.textContent = "录音中，松手或发送后自动转文字…";
      } else {
        phEl.textContent = "请开始说话…";
      }
    }
    if (caretEl) {
      const showCaret = hasText && !isPaused && !isCanceling && !isFinishing && (phase === "holding" || isLocked);
      caretEl.hidden = !showCaret;
    }
    if (box) {
      box.classList.toggle("has-text", hasText);
      if (textChanged || !isLocked) {
        box.scrollTop = box.scrollHeight;
      }
      syncTranscriptScrollFade(box);
    }
    lastRenderedTranscriptLen = sessionTranscript.length;

    const holdBar = centerHoldBarEl();
    const lockedBar = centerLockedBarEl();
    if (holdBar) holdBar.hidden = isLocked;
    if (lockedBar) lockedBar.hidden = !isLocked;

    const hint = centerHintEl();
    if (hint) {
      if (isCanceling) {
        hint.textContent = "松开取消";
      } else if (isFinishing) {
        hint.textContent = finishingMode === "edit" ? "正在打开…" : "正在发送…";
      } else if (phase === "preparing") {
        hint.textContent = "准备中…";
      } else {
        hint.textContent = "松开发送";
      }
    }

    const cancelCueText = centerCueCancelTextEl();
    if (cancelCueText) {
      cancelCueText.textContent = isCanceling ? "松开取消" : "左滑取消";
    }

    const sendLabel = centerLockedSendLabelEl();
    if (sendLabel) {
      sendLabel.textContent = isTodo ? "一键建待办" : "一键发小记";
    }

    const pauseBtn = centerLockedPauseBtnEl();
    if (pauseBtn) {
      pauseBtn.classList.toggle("is-resuming", isLocked && isPaused);
      pauseBtn.innerHTML = isPaused ? VOICE_PLAY_SVG : VOICE_PAUSE_SVG;
      pauseBtn.setAttribute("aria-label", isPaused ? "继续聆听" : "暂停聆听");
    }

    const gestures = centerGesturesEl();
    const lockedActions = centerLockedActionsEl();
    const actions = centerActionsEl();
    if (gestures) gestures.hidden = !isHoldingState;
    if (lockedActions) lockedActions.hidden = !isLocked;
    if (actions) actions.hidden = !isFinishing;
  }

  function resetVadSegmentState() {
    segmentFrames = [];
    segmentTotalMs = 0;
    segmentSpeechMs = 0;
    segmentSilenceMs = 0;
    segmentDipMs = 0;
    segmentHasSpeech = false;
    segmentPeakRms = 0;
    segmentPeakAmp = 0;
  }

  function resetUntriggeredBuffer() {
    untriggeredFrames = [];
    untriggeredSamples = 0;
    untriggeredPeakAmp = 0;
  }

  function discardBackupRecorder() {
    if (!backupRecorder) return;
    const rec = backupRecorder;
    backupRecorder = null;
    backupChunks = [];
    try {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      if (rec.state !== "inactive") rec.stop();
    } catch { /* ignore */ }
  }

  function disconnectWebAudioNodes() {
    if (pcmProcessor) {
      try {
        pcmProcessor.onaudioprocess = null;
        pcmProcessor.disconnect();
      } catch { /* ignore */ }
      pcmProcessor = null;
    }
    if (silentGainNode) {
      try { silentGainNode.disconnect(); } catch { /* ignore */ }
      silentGainNode = null;
    }
    if (mediaSourceNode) {
      try { mediaSourceNode.disconnect(); } catch { /* ignore */ }
      mediaSourceNode = null;
    }
    analyser = null;
  }

  function stopAudioHardware() {
    if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = 0; }
    if (timerInterval) { clearInterval(timerInterval); timerInterval = 0; }
    if (pcmRetryTimer) { clearTimeout(pcmRetryTimer); pcmRetryTimer = 0; }
    if (pcmWatchdogTimer) { clearTimeout(pcmWatchdogTimer); pcmWatchdogTimer = 0; }
    releaseWakeLock();
    disconnectWebAudioNodes();
    if (keepAliveAudioEl) {
      try {
        keepAliveAudioEl.pause();
        keepAliveAudioEl.srcObject = null;
      } catch { /* ignore */ }
      keepAliveAudioEl = null;
    }
    if (sharedAudioCtx && sharedAudioCtx.state === "running") {
      try { void sharedAudioCtx.suspend().catch(() => {}); } catch { /* ignore */ }
    }
    discardBackupRecorder();
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      mediaStream = null;
    }
    usingPcmPipeline = false;
    pcmFrameCount = 0;
    pcmAnySignalFrameCount = 0;
    preRollFrames = [];
    preRollSamples = 0;
    resetUntriggeredBuffer();
    resetVadSegmentState();
    lastLiveRms = 0;
  }

  function resolveLiveStreamWaiters() {
    if (!liveStreamFinishWaiters.length) return;
    const list = liveStreamFinishWaiters.splice(0, liveStreamFinishWaiters.length);
    list.forEach((fn) => {
      try { fn(); } catch { /* ignore */ }
    });
  }

  function clearLiveStreamReconnectTimer() {
    if (liveStreamReconnectTimer) {
      clearTimeout(liveStreamReconnectTimer);
      liveStreamReconnectTimer = 0;
    }
    liveStreamReconnecting = false;
  }

  function resetLiveStreamReconnectFrames() {
    liveStreamReconnectFrames = [];
    liveStreamReconnectSamples = 0;
  }

  function closeLiveStreamSocket({ cancel = false, preservePending = false } = {}) {
    if (!preservePending) {
      clearLiveStreamReconnectTimer();
    }
    const ws = liveStreamWs;
    liveStreamWs = null;
    liveStreamReady = false;
    if (!preservePending) {
      liveStreamPendingBytes = [];
      liveStreamSampleBatch = [];
      liveStreamSampleBatchMs = 0;
      resetLiveStreamReconnectFrames();
    }
    liveStreamStartedAt = 0;
    if (ws) {
      try {
        if (cancel && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "cancel" }));
        }
      } catch { /* ignore */ }
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000, cancel ? "cancel" : "close");
        }
      } catch { /* ignore */ }
    }
    if (!preservePending) {
      resolveLiveStreamWaiters();
    }
  }

  function resetLiveStreamState({ cancel = true } = {}) {
    clearLiveStreamReconnectTimer();
    closeLiveStreamSocket({ cancel, preservePending: false });
    liveStreamActive = false;
    liveStreamReceivedText = false;
    liveStreamEverUsed = false;
    liveStreamConfirmedText = "";
    liveStreamCurrentText = "";
    liveStreamFallbackFrames = [];
    liveStreamFallbackSamples = 0;
    resetLiveStreamReconnectFrames();
    liveStreamRotating = false;
    liveStreamReconnectAttempts = 0;
    liveStreamSilenceRestarts = 0;
    liveStreamAuthRefreshed = false;
    liveStreamGainState = createStreamGainState();
  }

  function shouldUseLiveStream(avail) {
    return Boolean(
      avail?.ok
      && avail.cfg?.mode === "cloud"
      && avail.canUsePaidVoice !== false
      && avail.effectiveProvider === "doubao_stream"
      && typeof WebSocket !== "undefined"
    );
  }

  function buildLiveStreamWsUrl(supaUrl) {
    return `${String(supaUrl || "").replace(/\/+$/, "").replace(/^http/i, "ws")}/functions/v1/transcribe`;
  }

  function syncLiveStreamTranscriptUi() {
    sessionTranscript = joinVoiceTranscriptText(liveStreamConfirmedText, liveStreamCurrentText);
    updateModalUi();
  }

  function isActiveStreamingPhase() {
    return (phase === "holding" || phase === "canceling" || phase === "locked") && !isPaused;
  }

  function isAuthStreamError(code, errText = "") {
    return Number(code) === 401 || /登录会话已失效|请先登录/.test(String(errText || ""));
  }

  function isFatalConfigStreamError(code, errText = "") {
    return Number(code) === 503 || /尚未配置/.test(String(errText || ""));
  }

  function encodeFramesIntoStreamChunks(frames, sampleRate, gainState) {
    if (!frames || !frames.length) return [];
    const sr = sampleRate || 48000;
    const chunkSamples = Math.max(1, Math.round((sr * STREAM_CHUNK_SEND_MS) / 1000));
    const encoded = [];
    let batch = [];
    let batchLen = 0;
    for (let i = 0; i < frames.length; i += 1) {
      batch.push(frames[i]);
      batchLen += frames[i].length;
      if (batchLen >= chunkSamples) {
        const bytes = encodePcmChunksToStreamBytes(batch, sr, gainState);
        if (bytes && bytes.byteLength) encoded.push(bytes);
        batch = [];
        batchLen = 0;
      }
    }
    if (batch.length) {
      const bytes = encodePcmChunksToStreamBytes(batch, sr, gainState);
      if (bytes && bytes.byteLength) encoded.push(bytes);
    }
    return encoded;
  }

  function flushLiveStreamAudioBatch(sampleRate) {
    if (!liveStreamSampleBatch.length) return false;
    const batch = liveStreamSampleBatch;
    liveStreamSampleBatch = [];
    liveStreamSampleBatchMs = 0;
    const pcmBytes = encodePcmChunksToStreamBytes(batch, sampleRate || 48000, liveStreamGainState);
    if (!pcmBytes || !pcmBytes.byteLength) return false;
    lastSentBytes += pcmBytes.byteLength;
    lastSentExt = "pcm";
    lastSentChannel = "云端流式/doubao_stream";
    if (liveStreamWs && liveStreamReady && liveStreamWs.readyState === WebSocket.OPEN) {
      try {
        liveStreamWs.send(pcmBytes);
        return true;
      } catch {
        // Queue for reconnect/fallback if socket just dropped mid-send
      }
    }
    if ((liveStreamWs || liveStreamReconnecting) && liveStreamPendingBytes.length < 180) {
      liveStreamPendingBytes.push(pcmBytes);
      return true;
    }
    return false;
  }

  function fallbackLiveStreamToHttp(reasonError = "", { fatal = false } = {}) {
    if (!liveStreamActive) return;
    const reconnectFrames = liveStreamReconnectFrames.length ? [...liveStreamReconnectFrames] : [];
    const fallbackFrames = !liveStreamReceivedText && liveStreamFallbackFrames.length
      ? [...liveStreamFallbackFrames]
      : [];
    clearLiveStreamReconnectTimer();
    closeLiveStreamSocket({ cancel: true, preservePending: false });
    liveStreamActive = false;
    liveStreamFallbackFrames = [];
    liveStreamFallbackSamples = 0;
    resetLiveStreamReconnectFrames();

    const framesToRecover = fallbackFrames.length ? fallbackFrames : reconnectFrames;
    if (framesToRecover.length > 0 && usingPcmPipeline && sharedAudioCtx) {
      const sr = sharedAudioCtx.sampleRate || 48000;
      segmentFrames = [...framesToRecover, ...segmentFrames];
      segmentTotalMs = (segmentFrames.reduce((n, f) => n + f.length, 0) / sr) * 1000;
      if (sessionPeakAmp >= MIN_VALID_PEAK_AMP) {
        segmentHasSpeech = true;
        segmentSpeechMs = Math.max(segmentSpeechMs, MIN_SPEECH_ACTIVE_MS);
        segmentPeakAmp = Math.max(segmentPeakAmp, sessionPeakAmp);
      }
      if (reasonError && !fatal) lastAsrError = "";
    } else if (phase === "preparing" && !fatal) {
      if (reasonError) lastAsrError = "";
    } else if (reasonError) {
      lastAsrError = reasonError;
    }

    if (fatal && reasonError) {
      lastAsrError = reasonError;
      const now = Date.now();
      if (now - shownChunkErrorToastAt > 4000) {
        shownChunkErrorToastAt = now;
        showToast(reasonError);
      }
    }
    updateModalUi();
  }

  function scheduleLiveStreamReconnect(myToken, {
    reason = "disconnect",
    errorText = "",
    replayMode = "pending" // "pending" | "preroll" | "fallback"
  } = {}) {
    if (myToken !== activeSessionToken || !liveStreamActive || isPaused || liveStreamRotating) return;
    if (phase !== "preparing" && !isActiveStreamingPhase()) return;

    const isSilenceRestart = reason === "silence";
    if (isSilenceRestart) {
      liveStreamSilenceRestarts += 1;
      if (liveStreamSilenceRestarts > STREAM_MAX_SILENCE_RESTARTS) {
        fallbackLiveStreamToHttp(errorText);
        return;
      }
    } else {
      liveStreamReconnectAttempts += 1;
      if (liveStreamReconnectAttempts > STREAM_MAX_RECONNECTS) {
        fallbackLiveStreamToHttp(errorText || "流式连接已断开");
        return;
      }
    }

    const sr = sharedAudioCtx?.sampleRate || 48000;
    let replayFrames = null;
    if (replayMode === "fallback" && !liveStreamReceivedText && liveStreamFallbackFrames.length) {
      replayFrames = collectTailFrames(liveStreamFallbackFrames, sr, STREAM_REPLAY_MAX_MS).frames;
    } else if (replayMode === "preroll" && liveStreamFallbackFrames.length) {
      const tail = collectTailFrames(liveStreamFallbackFrames, sr, PRE_ROLL_MS);
      liveStreamFallbackFrames = [...tail.frames];
      liveStreamFallbackSamples = tail.samples;
      replayFrames = tail.frames;
    }

    const preservePending = replayMode === "pending";
    closeLiveStreamSocket({ cancel: false, preservePending });
    liveStreamReconnecting = true;

    const delayMs = isSilenceRestart
      ? 180
      : STREAM_RECONNECT_DELAYS_MS[Math.min(liveStreamReconnectAttempts - 1, STREAM_RECONNECT_DELAYS_MS.length - 1)];

    if (liveStreamReconnectTimer) clearTimeout(liveStreamReconnectTimer);
    liveStreamReconnectTimer = setTimeout(() => {
      liveStreamReconnectTimer = 0;
      if (myToken !== activeSessionToken || !liveStreamActive || isPaused || liveStreamRotating) {
        liveStreamReconnecting = false;
        return;
      }
      if (phase !== "preparing" && !isActiveStreamingPhase()) {
        liveStreamReconnecting = false;
        return;
      }
      const nextAvail = checkAsrAvailability();
      if (!shouldUseLiveStream(nextAvail)) {
        liveStreamReconnecting = false;
        fallbackLiveStreamToHttp(errorText || nextAvail.reason || "流式连接不可用");
        return;
      }
      openLiveStreamSocket(myToken, nextAvail, {
        preservePending,
        replayFrames,
        sampleRate: sr
      });
    }, delayMs);
  }

  async function tryRecoverAuthAndReconnect(myToken, errText) {
    if (liveStreamAuthRefreshed || typeof refreshAccessToken !== "function") {
      fallbackLiveStreamToHttp(errText, { fatal: true });
      return;
    }
    liveStreamAuthRefreshed = true;
    const sr = sharedAudioCtx?.sampleRate || 48000;
    const replayFrames = !liveStreamReceivedText && liveStreamFallbackFrames.length
      ? collectTailFrames(liveStreamFallbackFrames, sr, STREAM_REPLAY_MAX_MS).frames
      : null;
    closeLiveStreamSocket({ cancel: false, preservePending: Boolean(liveStreamReceivedText) });
    liveStreamReconnecting = true;
    try {
      const freshToken = await refreshAccessToken();
      if (myToken !== activeSessionToken || !liveStreamActive || isPaused) {
        liveStreamReconnecting = false;
        return;
      }
      const nextAvail = checkAsrAvailability();
      if (freshToken && nextAvail.ok && shouldUseLiveStream(nextAvail)) {
        openLiveStreamSocket(myToken, { ...nextAvail, token: freshToken }, {
          preservePending: Boolean(liveStreamReceivedText),
          replayFrames,
          sampleRate: sr
        });
        return;
      }
    } catch { /* ignore */ }
    liveStreamReconnecting = false;
    fallbackLiveStreamToHttp(errText, { fatal: true });
  }

  function openLiveStreamSocket(myToken, avail, {
    preservePending = false,
    replayFrames = null,
    sampleRate = 48000
  } = {}) {
    if (!shouldUseLiveStream(avail)) return false;
    clearLiveStreamReconnectTimer();
    closeLiveStreamSocket({ cancel: false, preservePending });
    if (replayFrames && replayFrames.length) {
      const replayed = encodeFramesIntoStreamChunks(replayFrames, sampleRate, createStreamGainState());
      if (replayed.length) {
        liveStreamPendingBytes = [...replayed, ...liveStreamPendingBytes].slice(-180);
      }
    }
    const wsUrl = buildLiveStreamWsUrl(avail.supaUrl);
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
    } catch (err) {
      fallbackLiveStreamToHttp(err?.message || "无法创建流式连接");
      return false;
    }
    liveStreamWs = ws;
    liveStreamReady = false;
    liveStreamActive = true;
    liveStreamEverUsed = true;
    liveStreamStartedAt = Date.now();
    lastSentExt = "pcm";
    lastSentChannel = "云端流式/doubao_stream";

    ws.onopen = () => {
      if (myToken !== activeSessionToken || ws !== liveStreamWs) {
        try { ws.close(1000, "stale"); } catch { /* ignore */ }
        return;
      }
      try {
        ws.send(JSON.stringify({
          type: "start",
          token: avail.token,
          provider: "doubao_stream",
          hotwords: avail.cfg.hotwords || "",
          sampleRate: TARGET_SAMPLE_RATE
        }));
        liveStreamReady = true;
        while (liveStreamPendingBytes.length > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(liveStreamPendingBytes.shift());
        }
        resetLiveStreamReconnectFrames();
        updateModalUi();
      } catch (err) {
        fallbackLiveStreamToHttp(err?.message || "流式握手失败");
      }
    };

    ws.onmessage = (event) => {
      if (myToken !== activeSessionToken || ws !== liveStreamWs) return;
      if (typeof event.data !== "string") return;
      let msg = {};
      try { msg = JSON.parse(event.data); } catch { return; }
      const type = String(msg.type || "");
      if (type === "ready") {
        updateModalUi();
        return;
      }
      if (type === "transcript") {
        const cleaned = cleanAsrTranscript(msg.text || "");
        if (cleaned) {
          liveStreamReceivedText = true;
          liveStreamReconnectAttempts = 0;
          liveStreamSilenceRestarts = 0;
          liveStreamFallbackFrames = [];
          liveStreamFallbackSamples = 0;
        }
        liveStreamCurrentText = cleaned;
        syncLiveStreamTranscriptUi();
        return;
      }
      if (type === "done") {
        const finalPiece = cleanAsrTranscript(msg.text || liveStreamCurrentText);
        if (finalPiece) {
          liveStreamReceivedText = true;
          liveStreamReconnectAttempts = 0;
          liveStreamSilenceRestarts = 0;
          liveStreamConfirmedText = joinVoiceTranscriptText(liveStreamConfirmedText, finalPiece);
        }
        liveStreamCurrentText = "";
        syncLiveStreamTranscriptUi();
        // If user is STILL preparing or actively recording (e.g. Doubao closed early on initial silence 20000003),
        // seamlessly start a fresh streaming turn instead of leaving liveStreamActive=true with ws=null!
        if (liveStreamActive && !liveStreamRotating && (phase === "preparing" || isActiveStreamingPhase())) {
          const isSilence = msg.reason === "silence" || (!finalPiece && !liveStreamReceivedText);
          scheduleLiveStreamReconnect(myToken, {
            reason: isSilence ? "silence" : "early_done",
            replayMode: isSilence ? "preroll" : "pending"
          });
          return;
        }
        closeLiveStreamSocket({ cancel: false });
        return;
      }
      if (type === "error") {
        const errText = String(msg.error || "豆包流式识别失败");
        const errCode = Number(msg.code || 0);
        const isEntitlementBlocked = errCode === 403 || msg.errorCode === "PAID_VOICE_RESTRICTED";
        if (liveStreamCurrentText) {
          liveStreamConfirmedText = joinVoiceTranscriptText(liveStreamConfirmedText, liveStreamCurrentText);
          liveStreamCurrentText = "";
          syncLiveStreamTranscriptUi();
        }
        if (isEntitlementBlocked) {
          lastAsrError = errText;
          closeLiveStreamSocket({ cancel: false });
          const now = Date.now();
          if (now - shownChunkErrorToastAt > 4000) {
            shownChunkErrorToastAt = now;
            showToast(errText);
          }
          return;
        }
        if (isAuthStreamError(errCode, errText)) {
          void tryRecoverAuthAndReconnect(myToken, errText);
          return;
        }
        if (isFatalConfigStreamError(errCode, errText)) {
          fallbackLiveStreamToHttp(errText, { fatal: true });
          return;
        }
        if (phase === "preparing" || isActiveStreamingPhase()) {
          if (!liveStreamReceivedText) {
            fallbackLiveStreamToHttp(errText);
          } else {
            scheduleLiveStreamReconnect(myToken, {
              reason: "error",
              errorText: errText,
              replayMode: "pending"
            });
          }
          return;
        }
        lastAsrError = errText;
        closeLiveStreamSocket({ cancel: false });
        const now = Date.now();
        if (now - shownChunkErrorToastAt > 4000) {
          shownChunkErrorToastAt = now;
          showToast(errText);
        }
      }
    };

    ws.onerror = () => {
      if (myToken !== activeSessionToken || ws !== liveStreamWs) return;
      if (!liveStreamReceivedText && (phase === "preparing" || isActiveStreamingPhase())) {
        fallbackLiveStreamToHttp("流式连接失败");
      }
    };

    ws.onclose = () => {
      if (ws !== liveStreamWs) return;
      if (liveStreamCurrentText) {
        liveStreamConfirmedText = joinVoiceTranscriptText(liveStreamConfirmedText, liveStreamCurrentText);
        liveStreamCurrentText = "";
        if (myToken === activeSessionToken) syncLiveStreamTranscriptUi();
      }
      liveStreamWs = null;
      liveStreamReady = false;
      resolveLiveStreamWaiters();
      if (myToken === activeSessionToken && liveStreamActive && !isPaused && !liveStreamRotating) {
        if (phase === "preparing") {
          fallbackLiveStreamToHttp("流式连接已断开");
        } else if (isActiveStreamingPhase()) {
          scheduleLiveStreamReconnect(myToken, {
            reason: "close",
            errorText: "流式连接已断开",
            replayMode: liveStreamReceivedText ? "pending" : "fallback"
          });
        }
      }
    };

    return true;
  }

  function finalizeLiveStreamTurn({ waitMs = STREAM_FINISH_WAIT_MS } = {}) {
    clearLiveStreamReconnectTimer();
    if (sharedAudioCtx) {
      flushLiveStreamAudioBatch(sharedAudioCtx.sampleRate || 48000);
    }
    const ws = liveStreamWs;
    if (!ws || (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING)) {
      if (liveStreamCurrentText) {
        liveStreamConfirmedText = joinVoiceTranscriptText(liveStreamConfirmedText, liveStreamCurrentText);
        liveStreamCurrentText = "";
        syncLiveStreamTranscriptUi();
      }
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (liveStreamCurrentText) {
          liveStreamConfirmedText = joinVoiceTranscriptText(liveStreamConfirmedText, liveStreamCurrentText);
          liveStreamCurrentText = "";
          syncLiveStreamTranscriptUi();
        }
        closeLiveStreamSocket({ cancel: false });
        resolve();
      };
      const t = setTimeout(done, waitMs);
      liveStreamFinishWaiters.push(done);
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "finish" }));
        } else {
          // If still connecting, send finish right after open
          const prevOpen = ws.onopen;
          ws.onopen = (ev) => {
            prevOpen?.call(ws, ev);
            try {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "finish" }));
              }
            } catch { /* ignore */ }
          };
        }
      } catch {
        done();
      }
    });
  }

  async function rotateLiveStreamTurn(myToken) {
    if (liveStreamRotating || !liveStreamActive) return;
    liveStreamRotating = true;
    try {
      await finalizeLiveStreamTurn({ waitMs: 3500 });
      if (myToken !== activeSessionToken || !liveStreamActive || isPaused || phase !== "locked") return;
      const nextAvail = checkAsrAvailability();
      if (shouldUseLiveStream(nextAvail)) {
        openLiveStreamSocket(myToken, nextAvail);
      }
    } finally {
      liveStreamRotating = false;
    }
  }

  function abortAllInFlightAsr() {
    resetLiveStreamState({ cancel: true });
    pendingQueue = [];
    completedMap.clear();
    activeControllers.forEach((ctrl) => {
      try { ctrl.abort(); } catch { /* ignore */ }
    });
    activeControllers.clear();
    inFlightCount = 0;
    notifyIdleWaitersIfDone();
  }

  function resetAllState({ abortAsr = true, closeCenter = true } = {}) {
    activeSessionToken += 1;
    clearTimeout(holdTimer);
    holdTimer = 0;
    releaseActivePointerCapture();
    activeTouchId = null;
    activePointerId = null;
    touchMovedTooFarForTap = false;
    setButtonTouchDownUi(null, false);
    setButtonPressedUi(false);
    activeButtonEl = null;
    isPaused = false;
    if (abortAsr) abortAllInFlightAsr();
    else resetLiveStreamState({ cancel: false });
    stopAudioHardware();
    setCenterGestureProgress(0, 0);
    const modal = centerModalEl();
    const stage = centerStageEl();
    modal?.classList.remove("is-locked-backdrop");
    stage?.classList.remove("is-canceling", "is-locked", "is-paused", "is-transcribing");
    if (closeCenter) closeCenterOverlay("reset");
    phase = "idle";
    finishingMode = "send";
    lastRenderedTranscriptLen = 0;
    activeTargetView = "";
    segmentSeq = 0;
    nextCommitSeq = 1;
    totalEnqueuedSegments = 0;
    sessionTranscript = "";
    lastAsrError = "";
    lastSentBytes = 0;
    lastSentExt = "";
    lastSentChannel = "";
    sessionPeakRms = 0;
    sessionPeakAmp = 0;
    activeSpeakingMsTotal = 0;
  }

  function startWaveformLoop() {
    const tick = () => {
      if (phase === "idle" || phase === "finishing") return;
      const bars = [...document.querySelectorAll("#voice-capture-stage .voice-capture-wave span")];
      if (bars.length) {
        let level = 0.08;
        if (!isPaused) {
          let rawRms = lastLiveRms;
          if (analyser) {
            const data = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            if (rms > rawRms) rawRms = rms;
          }
          if (usingPcmPipeline || rawRms > 0.0005) {
            level = Math.min(1, Math.max(0.08, Math.pow(Math.min(1, rawRms * 12), 0.72)));
          } else {
            // Backup MediaRecorder active while WebAudio is muted/unavailable: gentle alive pulse
            level = 0.34;
          }
        }
        const weights = [0.48, 0.76, 0.94, 1.0, 0.92, 0.72, 0.46];
        const nowPhase = performance.now() * 0.0085;
        bars.forEach((bar, idx) => {
          const ripple = isPaused ? 0.1 : (0.76 + 0.24 * Math.sin(nowPhase + (idx % 7) * 0.95));
          const h = Math.round(4 + level * weights[idx % weights.length] * ripple * 14);
          bar.style.height = `${h}px`;
        });
      }
      waveRaf = requestAnimationFrame(tick);
    };
    waveRaf = requestAnimationFrame(tick);
  }

  function checkAsrAvailability() {
    const cfg = readVoiceAsrConfig();
    if (cfg.mode === "direct") {
      if (!cfg.apiUrl || !cfg.apiKey) {
        return { ok: false, reason: "请先在「设置 → 语音识别」填写直连接口与 API Key", openSettings: true };
      }
      return { ok: true, cfg };
    }
    const token = getAccessToken?.() || "";
    const supaUrl = getSupabaseUrl?.() || "";
    if (!supaUrl || !token) {
      return { ok: false, reason: "请先登录云端账号，或在「设置 → 语音识别」切换本机直连", openSettings: true };
    }
    const ent = getVoiceEntitlement?.() || null;
    const canUsePaidVoice = ent ? Boolean(ent.canUsePaidVoice) : true;
    if (ent && !canUsePaidVoice && ent.freeVoiceConfigured === false) {
      return {
        ok: false,
        reason: "云端 AI 语音识别为收费服务，当前账号暂不支持；可在「设置 → 语音识别」切至本机直连填写自己的 API Key",
        openSettings: true
      };
    }
    const rawProvider = cfg.cloudProvider || "auto";
    const effectiveProvider = (!canUsePaidVoice && isPaidVoiceCloudProvider(rawProvider)) ? "auto" : rawProvider;
    return { ok: true, cfg, token, supaUrl, effectiveProvider, canUsePaidVoice };
  }

  async function transcribeAudioBlob(blob, ext, { retriedAuth = false } = {}) {
    const avail = checkAsrAvailability();
    if (!avail.ok) throw new Error(avail.reason);
    const { cfg } = avail;
    const safeExt = ext || "wav";
    const filename = `voice.${safeExt}`;
    const presetInfo = VOICE_ASR_PRESETS[cfg.preset] || VOICE_ASR_PRESETS.custom;
    const protocol = cfg.mode === "direct" ? (presetInfo.protocol || "openai_audio") : "cloud";
    const hotwordsList = parseVoiceHotwords(cfg.hotwords);
    lastSentBytes = blob.size || 0;
    lastSentExt = safeExt;
    const cloudProviderToSend = avail.effectiveProvider || cfg.cloudProvider || "auto";
    lastSentChannel = cfg.mode === "direct"
      ? `直连/${cfg.preset || "custom"}`
      : `云端/${cloudProviderToSend}`;

    let url = "";
    let headers = { Accept: "application/json" };
    let body = null;

    if (cfg.mode === "direct") {
      url = cfg.apiUrl;
      if (protocol === "aliyun_qwen_asr") {
        const base64 = await blobToBase64(blob);
        const mime = inferMimeForExt(safeExt, blob.type);
        headers = {
          Authorization: `Bearer ${cfg.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        };
        body = JSON.stringify(buildAliyunAsrPayload({
          base64,
          mime,
          model: cfg.model || presetInfo.model,
          language: presetInfo.language || "zh",
          hotwords: hotwordsList
        }));
      } else if (protocol === "doubao_flash") {
        const base64 = await blobToBase64(blob);
        headers = buildDoubaoAsrHeaders({
          apiKey: cfg.apiKey,
          appId: cfg.appId,
          resourceId: cfg.model || presetInfo.model
        });
        body = JSON.stringify(buildDoubaoAsrPayload({
          base64,
          ext: safeExt,
          hotwords: hotwordsList
        }));
      } else {
        const formData = new FormData();
        formData.append("file", blob, filename);
        headers.Authorization = `Bearer ${cfg.apiKey}`;
        if (cfg.model) formData.append("model", cfg.model);
        if (presetInfo?.language) formData.append("language", presetInfo.language);
        if (cfg.preset === "groq" && hotwordsList.length) {
          formData.append("prompt", hotwordsList.join("、"));
        }
        body = formData;
      }
    } else {
      const formData = new FormData();
      formData.append("file", blob, filename);
      if (cloudProviderToSend && cloudProviderToSend !== "auto") {
        formData.append("provider", cloudProviderToSend);
      }
      if (hotwordsList.length) {
        formData.append("hotwords", hotwordsList.join(","));
      }
      url = `${avail.supaUrl.replace(/\/+$/, "")}/functions/v1/transcribe`;
      headers.Authorization = `Bearer ${avail.token}`;
      const supaKey = getSupabaseKey?.() || "";
      if (supaKey) headers.apikey = supaKey;
      body = formData;
    }

    const ctrl = new AbortController();
    activeControllers.add(ctrl);
    const timeoutId = setTimeout(() => {
      try { ctrl.abort(); } catch { /* ignore */ }
    }, TRANSCRIBE_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: ctrl.signal
      });
      const rawText = await res.text();
      if (!res.ok) {
        if (res.status === 401 && cfg.mode === "cloud" && !retriedAuth && typeof refreshAccessToken === "function") {
          const freshToken = await refreshAccessToken();
          if (freshToken && freshToken !== avail.token) {
            return await transcribeAudioBlob(blob, ext, { retriedAuth: true });
          }
        }
        let msg = "";
        try {
          const parsed = JSON.parse(rawText);
          msg = parsed.error?.message || parsed.error || parsed.message || "";
        } catch { /* ignore */ }
        if (res.status === 404 && cfg.mode === "cloud") {
          throw new Error("云端尚未部署 transcribe 函数，请按 README 部署或在设置中切换本机直连");
        }
        throw new Error(msg || `语音识别失败 (${res.status})`);
      }
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { text: rawText };
      }
      if (protocol === "aliyun_qwen_asr") {
        return parseAliyunAsrText(data);
      }
      if (protocol === "doubao_flash") {
        const parsedDoubao = parseDoubaoAsrResult(
          data,
          res.headers?.get?.("x-api-status-code") || "",
          res.headers?.get?.("x-api-message") || ""
        );
        if (!parsedDoubao.ok) throw new Error(parsedDoubao.error);
        return parsedDoubao.text;
      }
      return cleanAsrTranscript(data.text || "");
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("ABORTED");
      }
      if (cfg.mode === "direct" && err instanceof TypeError && (protocol === "doubao_flash" || protocol === "aliyun_qwen_asr")) {
        throw new Error("当前浏览器直连被服务商跨域(CORS)拦截，请改用「云端服务」经 Supabase 中转，或配置支持跨域的代理地址");
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      activeControllers.delete(ctrl);
    }
  }

  function drainCompletedSegments(myToken) {
    if (myToken !== activeSessionToken) return;
    let changed = false;
    while (completedMap.has(nextCommitSeq)) {
      const chunkText = completedMap.get(nextCommitSeq) || "";
      completedMap.delete(nextCommitSeq);
      nextCommitSeq += 1;
      if (chunkText) {
        changed = true;
        sessionTranscript = joinVoiceTranscriptText(sessionTranscript, chunkText);
      }
    }
    if (changed) updateModalUi();
  }

  function pumpAsrQueue() {
    while (inFlightCount < 2 && pendingQueue.length > 0) {
      const job = pendingQueue.shift();
      if (!job || job.token !== activeSessionToken) continue;
      inFlightCount += 1;
      updateModalUi();
      void (async () => {
        try {
          const text = await transcribeAudioBlob(job.blob, job.ext);
          if (job.token !== activeSessionToken) return;
          completedMap.set(job.seq, text || "");
          drainCompletedSegments(job.token);
        } catch (err) {
          if (job.token !== activeSessionToken) return;
          completedMap.set(job.seq, "");
          drainCompletedSegments(job.token);
          if (err?.message && err.message !== "ABORTED") {
            lastAsrError = err.message;
            const now = Date.now();
            if (now - shownChunkErrorToastAt > 4000) {
              shownChunkErrorToastAt = now;
              showToast(err.message);
            }
          }
        } finally {
          inFlightCount = Math.max(0, inFlightCount - 1);
          if (job.token === activeSessionToken) {
            updateModalUi();
          }
          pumpAsrQueue();
          notifyIdleWaitersIfDone();
        }
      })();
    }
  }

  function enqueueAudioForAsr(blob, ext = "wav") {
    if (!blob || blob.size < MIN_AUDIO_BYTES) return false;
    const seq = ++segmentSeq;
    totalEnqueuedSegments += 1;
    pendingQueue.push({
      seq,
      token: activeSessionToken,
      blob,
      ext
    });
    pumpAsrQueue();
    return true;
  }

  function flushPcmSegment({ force = false, keepOverlap = false } = {}) {
    if (!usingPcmPipeline || !sharedAudioCtx) return false;
    const sr = sharedAudioCtx.sampleRate || 48000;
    let framesToEncode = null;

    if (segmentFrames.length) {
      const shouldSend = force
        ? (segmentHasSpeech || segmentPeakAmp >= MIN_VALID_PEAK_AMP)
        : (segmentHasSpeech && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS);
      const captured = segmentFrames;
      resetVadSegmentState();
      if (shouldSend) {
        framesToEncode = captured;
      }
    } else if (force && untriggeredFrames.length && untriggeredPeakAmp >= MIN_VALID_PEAK_AMP) {
      framesToEncode = untriggeredFrames;
      resetUntriggeredBuffer();
    }

    if (keepOverlap && framesToEncode && framesToEncode.length) {
      const tail = collectTailFrames(framesToEncode, sr, OVERLAP_TAIL_MS);
      if (phase === "holding" || phase === "canceling") {
        segmentFrames = [...tail.frames];
        segmentTotalMs = (tail.samples / sr) * 1000;
      } else {
        preRollFrames = tail.frames;
        preRollSamples = tail.samples;
        untriggeredFrames = [...tail.frames];
        untriggeredSamples = tail.samples;
      }
    }

    if (!framesToEncode || !framesToEncode.length) return false;
    const wavBlob = prepareWavBlobFromPcmChunks(framesToEncode, sr, { trimSilence: !keepOverlap });
    if (!wavBlob) return false;
    return enqueueAudioForAsr(wavBlob, "wav");
  }

  function updateNoiseFloor(rms) {
    noiseFloor = updateAdaptiveNoiseFloor(noiseFloor, rms);
  }

  function processPcmAudioFrame(inputData, sampleRate, isOwned = false) {
    pcmFrameCount += 1;
    if (phase !== "holding" && phase !== "canceling" && phase !== "locked") return;
    if (isPaused) return;
    const len = inputData.length;
    if (!len) return;

    let sumSq = 0;
    let framePeak = 0;
    for (let i = 0; i < len; i += 1) {
      const s = inputData[i];
      const a = s < 0 ? -s : s;
      if (a > framePeak) framePeak = a;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / len);
    lastLiveRms = rms;
    if (rms > sessionPeakRms) sessionPeakRms = rms;
    if (framePeak > sessionPeakAmp) sessionPeakAmp = framePeak;
    if (framePeak > 1e-6) {
      pcmAnySignalFrameCount += 1;
      if (pcmRetryTimer) { clearTimeout(pcmRetryTimer); pcmRetryTimer = 0; }
      if (pcmWatchdogTimer) { clearTimeout(pcmWatchdogTimer); pcmWatchdogTimer = 0; }
    }

    const frameCopy = isOwned ? inputData : new Float32Array(inputData);
    const sr = sampleRate || 48000;
    const frameMs = (len / sr) * 1000;

    const speechThreshold = Math.max(0.0024, noiseFloor * 1.75);
    const continueThreshold = Math.max(0.0015, noiseFloor * 1.3);
    const isSpeech = segmentHasSpeech ? (rms >= continueThreshold) : (rms >= speechThreshold);

    // True word-by-word WebSocket streaming path (Doubao Streaming 2.0)
    if (liveStreamActive) {
      if (!isSpeech) updateNoiseFloor(rms);
      liveStreamSampleBatch.push(frameCopy);
      liveStreamSampleBatchMs += frameMs;
      if (!liveStreamReceivedText) {
        liveStreamFallbackFrames.push(frameCopy);
        liveStreamFallbackSamples += len;
        const maxFallbackSamples = Math.round((sr * STREAM_FALLBACK_MAX_MS) / 1000);
        while (liveStreamFallbackSamples > maxFallbackSamples && liveStreamFallbackFrames.length > 1) {
          const dropped = liveStreamFallbackFrames.shift();
          liveStreamFallbackSamples -= dropped.length;
        }
      }
      if (liveStreamReconnecting || !liveStreamReady) {
        liveStreamReconnectFrames.push(frameCopy);
        liveStreamReconnectSamples += len;
        const maxReconnectSamples = Math.round((sr * STREAM_REPLAY_MAX_MS) / 1000);
        while (liveStreamReconnectSamples > maxReconnectSamples && liveStreamReconnectFrames.length > 1) {
          const dropped = liveStreamReconnectFrames.shift();
          liveStreamReconnectSamples -= dropped.length;
        }
      }
      if (liveStreamSampleBatchMs >= STREAM_CHUNK_SEND_MS) {
        flushLiveStreamAudioBatch(sr);
      }
      if (!liveStreamWs && !liveStreamReconnecting && !liveStreamRotating && isActiveStreamingPhase()) {
        // Hard invariant guard: never allow liveStreamActive=true with no socket and no pending reconnect.
        scheduleLiveStreamReconnect(activeSessionToken, {
          reason: "invariant",
          replayMode: liveStreamReceivedText ? "pending" : "fallback"
        });
      }
      if (
        phase === "locked"
        && liveStreamStartedAt
        && !liveStreamRotating
        && !liveStreamReconnecting
        && (Date.now() - liveStreamStartedAt >= STREAM_ROTATE_MS)
        && (!isSpeech || Date.now() - liveStreamStartedAt >= STREAM_ROTATE_MS + 10000)
      ) {
        void rotateLiveStreamTurn(activeSessionToken);
      }
      return;
    }

    // Hold mode: buffer every frame (never drop soft speech), flush cleanly on natural 1.2s pause or long ceiling.
    if (phase === "holding" || phase === "canceling") {
      segmentFrames.push(frameCopy);
      segmentTotalMs += frameMs;
      if (rms > segmentPeakRms) segmentPeakRms = rms;
      if (framePeak > segmentPeakAmp) segmentPeakAmp = framePeak;

      if (isSpeech) {
        segmentHasSpeech = true;
        segmentSpeechMs += frameMs;
        segmentSilenceMs = 0;
        segmentDipMs = 0;
      } else {
        segmentSilenceMs += frameMs;
        segmentDipMs += frameMs;
        if (!segmentHasSpeech) updateNoiseFloor(rms);
      }

      if (segmentHasSpeech && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS && segmentSilenceMs >= HOLD_PAUSE_FLUSH_MS) {
        flushPcmSegment({ force: false });
      } else if (segmentTotalMs >= HOLD_SOFT_MAX_SEGMENT_MS && segmentDipMs >= LOCKED_SOFT_DIP_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
        flushPcmSegment({ force: false, keepOverlap: true });
      } else if (segmentTotalMs >= HOLD_HARD_MAX_SEGMENT_MS) {
        flushPcmSegment({ force: true, keepOverlap: true });
      }
      return;
    }

    // Locked continuous dictation mode: generous pauses & long context windows + full fallback buffer
    if (!segmentHasSpeech) {
      preRollFrames.push(frameCopy);
      preRollSamples += len;
      const maxPreRollSamples = Math.round((sr * PRE_ROLL_MS) / 1000);
      while (preRollSamples > maxPreRollSamples && preRollFrames.length > 1) {
        const dropped = preRollFrames.shift();
        preRollSamples -= dropped.length;
      }

      untriggeredFrames.push(frameCopy);
      untriggeredSamples += len;
      if (framePeak > untriggeredPeakAmp) untriggeredPeakAmp = framePeak;
      const maxUntriggeredSamples = Math.round((sr * UNTRIGGERED_BUFFER_MAX_MS) / 1000);
      while (untriggeredSamples > maxUntriggeredSamples && untriggeredFrames.length > 1) {
        const dropped = untriggeredFrames.shift();
        untriggeredSamples -= dropped.length;
      }

      if (isSpeech) {
        segmentHasSpeech = true;
        segmentFrames = [...preRollFrames];
        preRollFrames = [];
        preRollSamples = 0;
        resetUntriggeredBuffer();
        segmentTotalMs = (segmentFrames.reduce((n, f) => n + f.length, 0) / sr) * 1000;
        segmentSpeechMs = frameMs;
        segmentSilenceMs = 0;
        segmentDipMs = 0;
        segmentPeakRms = rms;
        segmentPeakAmp = framePeak;
      } else {
        updateNoiseFloor(rms);
        const untriggeredMs = (untriggeredSamples / sr) * 1000;
        if (untriggeredMs >= UNTRIGGERED_SAFETY_FLUSH_MS && untriggeredPeakAmp >= UNTRIGGERED_SAFETY_PEAK_AMP) {
          flushPcmSegment({ force: true, keepOverlap: true });
        }
      }
      return;
    }

    segmentFrames.push(frameCopy);
    segmentTotalMs += frameMs;
    if (rms > segmentPeakRms) segmentPeakRms = rms;
    if (framePeak > segmentPeakAmp) segmentPeakAmp = framePeak;

    if (isSpeech) {
      segmentSpeechMs += frameMs;
      segmentSilenceMs = 0;
      segmentDipMs = 0;
    } else {
      segmentSilenceMs += frameMs;
      segmentDipMs += frameMs;
    }

    if (segmentSilenceMs >= LOCKED_PAUSE_FLUSH_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false });
      return;
    }
    if (segmentTotalMs >= LOCKED_SOFT_MAX_SEGMENT_MS && segmentDipMs >= LOCKED_SOFT_DIP_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false, keepOverlap: true });
      return;
    }
    if (segmentTotalMs >= LOCKED_HARD_MAX_SEGMENT_MS) {
      flushPcmSegment({ force: true, keepOverlap: true });
    }
  }

  function startBackupMediaRecorder(stream) {
    if (!stream || typeof MediaRecorder === "undefined" || backupRecorder) return;
    backupFormat = pickRecorderFormat();
    backupChunks = [];
    try {
      backupRecorder = backupFormat?.mimeType
        ? new MediaRecorder(stream, { mimeType: backupFormat.mimeType })
        : new MediaRecorder(stream);
    } catch {
      try {
        backupRecorder = new MediaRecorder(stream);
      } catch {
        backupRecorder = null;
        return;
      }
    }
    backupRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) backupChunks.push(ev.data);
    };
    try {
      backupRecorder.start(250);
    } catch {
      backupRecorder = null;
    }
  }

  function attachWebAudioNodes(stream, ctx) {
    disconnectWebAudioNodes();
    if (!ctx || typeof ctx.createScriptProcessor !== "function") return false;
    mediaSourceNode = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    mediaSourceNode.connect(analyser);

    pcmProcessor = ctx.createScriptProcessor(2048, 1, 1);
    silentGainNode = ctx.createGain();
    silentGainNode.gain.value = 0;
    pcmProcessor.onaudioprocess = (ev) => {
      const ch = ev.inputBuffer?.getChannelData?.(0);
      if (ch) processPcmAudioFrame(ch, sharedAudioCtx?.sampleRate || 48000, false);
    };
    mediaSourceNode.connect(pcmProcessor);
    pcmProcessor.connect(silentGainNode);
    silentGainNode.connect(ctx.destination);
    return true;
  }

  async function startAudioPipeline(stream, myToken) {
    mediaStream = stream;
    usingPcmPipeline = false;
    pcmFrameCount = 0;
    pcmAnySignalFrameCount = 0;
    if (pcmRetryTimer) { clearTimeout(pcmRetryTimer); pcmRetryTimer = 0; }
    if (pcmWatchdogTimer) { clearTimeout(pcmWatchdogTimer); pcmWatchdogTimer = 0; }

    // Attach a muted Audio sink to prevent Chromium/Android WebView silent MediaStreamSource bug
    try {
      if (typeof Audio !== "undefined") {
        keepAliveAudioEl = new Audio();
        keepAliveAudioEl.muted = true;
        keepAliveAudioEl.playsInline = true;
        keepAliveAudioEl.srcObject = stream;
        void keepAliveAudioEl.play().catch(() => {});
      }
    } catch { /* ignore */ }

    // IMPORTANT: Never run MediaRecorder and WebAudio concurrently on the same raw MediaStream on Android WebView.
    // Start WebAudio ScriptProcessor exclusively first; attempt gentle in-place AudioContext recovery at 1s,
    // and only switch exclusively to MediaRecorder if still zero non-zero signal after 2.8s.
    try {
      const ctx = await ensureRunningAudioContext();
      if (myToken !== activeSessionToken || !mediaStream) return;
      if (ctx && attachWebAudioNodes(stream, ctx)) {
        usingPcmPipeline = true;

        pcmRetryTimer = setTimeout(() => {
          pcmRetryTimer = 0;
          if (myToken !== activeSessionToken || !mediaStream || isPaused || !usingPcmPipeline) return;
          if (pcmAnySignalFrameCount > 0) return;
          try { void keepAliveAudioEl?.play?.().catch?.(() => {}); } catch { /* ignore */ }
          if (pcmFrameCount === 0 || (sharedAudioCtx && sharedAudioCtx.state !== "running")) {
            void ensureRunningAudioContext({ forceRecreate: pcmFrameCount === 0 }).then((freshCtx) => {
              if (myToken !== activeSessionToken || !mediaStream || isPaused || !usingPcmPipeline) return;
              if (pcmAnySignalFrameCount > 0) return;
              if (freshCtx) {
                try { attachWebAudioNodes(mediaStream, freshCtx); } catch { /* ignore */ }
              }
            }).catch(() => {});
          }
        }, PCM_RETRY_MS);

        pcmWatchdogTimer = setTimeout(() => {
          pcmWatchdogTimer = 0;
          if (myToken !== activeSessionToken || !mediaStream || isPaused || !usingPcmPipeline) return;
          if (pcmAnySignalFrameCount === 0) {
            if (liveStreamActive) {
              resetLiveStreamState({ cancel: true });
            }
            usingPcmPipeline = false;
            disconnectWebAudioNodes();
            startBackupMediaRecorder(mediaStream);
            updateModalUi();
          }
        }, PCM_WATCHDOG_MS);
      }
    } catch {
      usingPcmPipeline = false;
      disconnectWebAudioNodes();
    }

    if (!usingPcmPipeline && myToken === activeSessionToken && mediaStream) {
      startBackupMediaRecorder(stream);
      updateModalUi();
    }
  }

  async function flushBackupRecorder() {
    if (!backupRecorder) return false;
    const rec = backupRecorder;
    backupRecorder = null;
    const ext = backupFormat?.ext || "webm";
    const mime = rec.mimeType || backupFormat?.mimeType || "audio/webm";
    const blob = await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(backupChunks, { type: mime }));
      };
      rec.onstop = done;
      rec.onerror = done;
      try {
        if (rec.state !== "inactive") rec.stop();
        else done();
      } catch {
        done();
      }
      setTimeout(done, 600);
    });
    backupChunks = [];
    if (!blob || blob.size < MIN_AUDIO_BYTES) return false;
    return enqueueAudioForAsr(blob, ext);
  }

  function enterLockedInCenterModal() {
    if (phase === "locked" || phase === "idle" || phase === "finishing") return;
    releaseActivePointerCapture();
    activeTouchId = null;
    activePointerId = null;
    setButtonTouchDownUi(null, false);
    setButtonPressedUi(false);
    activeButtonEl = null;

    // Preserve any audio buffered during hold before speech VAD triggered
    if (segmentFrames.length && !segmentHasSpeech) {
      const sr = sharedAudioCtx?.sampleRate || 48000;
      const tail = collectTailFrames(segmentFrames, sr, PRE_ROLL_MS);
      preRollFrames = tail.frames;
      preRollSamples = tail.samples;
      untriggeredFrames = segmentFrames;
      untriggeredSamples = segmentFrames.reduce((n, f) => n + f.length, 0);
      untriggeredPeakAmp = segmentPeakAmp;
      resetVadSegmentState();
    }

    phase = "locked";
    isPaused = false;
    setCenterGestureProgress(0, 0);
    triggerHaptic("longPress");
    void acquireWakeLock();
    updateModalUi();
  }

  function togglePauseLocked() {
    if (phase !== "locked") return;
    if (!isPaused) {
      if (liveStreamActive) {
        void finalizeLiveStreamTurn({ waitMs: 3500 });
      } else {
        flushPcmSegment({ force: true });
      }
      isPaused = true;
      if (backupRecorder && backupRecorder.state === "recording") {
        try { backupRecorder.pause?.(); } catch { /* ignore */ }
      }
      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((t) => { t.enabled = false; });
      }
      releaseWakeLock();
      updateModalUi();
    } else {
      isPaused = false;
      preRollFrames = [];
      preRollSamples = 0;
      resetUntriggeredBuffer();
      resetVadSegmentState();
      if (backupRecorder && backupRecorder.state === "paused") {
        try { backupRecorder.resume?.(); } catch { /* ignore */ }
      }
      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((t) => { t.enabled = true; });
      }
      if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
        void sharedAudioCtx.resume().catch(() => {});
      }
      if (usingPcmPipeline) {
        const resumeAvail = checkAsrAvailability();
        if (shouldUseLiveStream(resumeAvail)) {
          liveStreamActive = true;
          liveStreamReconnectAttempts = 0;
          liveStreamSilenceRestarts = 0;
          liveStreamGainState = createStreamGainState();
          resetLiveStreamReconnectFrames();
          openLiveStreamSocket(activeSessionToken, resumeAvail);
        }
      }
      void acquireWakeLock();
      updateModalUi();
    }
  }

  async function beginSession(targetView) {
    try {
      if (window.TianziAndroid?.hasMicPermission && !window.TianziAndroid.hasMicPermission()) {
        window.TianziAndroid.requestMicPermission?.();
        setButtonTouchDownUi(null, false);
        setButtonPressedUi(false);
        activeButtonEl = null;
        activeTouchId = null;
        activePointerId = null;
        showToast("请在系统弹窗允许麦克风权限，允许后再次长按即可说话");
        return;
      }
    } catch { /* ignore */ }

    const avail = checkAsrAvailability();
    if (!avail.ok) {
      setButtonTouchDownUi(null, false);
      setButtonPressedUi(false);
      activeButtonEl = null;
      activeTouchId = null;
      activePointerId = null;
      showToast(avail.reason);
      if (avail.openSettings) onOpenSettings?.();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setButtonTouchDownUi(null, false);
      setButtonPressedUi(false);
      activeButtonEl = null;
      activeTouchId = null;
      activePointerId = null;
      showToast("当前环境不支持麦克风录音，请更新安卓安装包或在 HTTPS 环境下使用");
      return;
    }

    const myToken = ++activeSessionToken;
    activeTargetView = targetView;
    phase = "preparing";
    finishingMode = "send";
    isPaused = false;
    lastRenderedTranscriptLen = 0;
    segmentSeq = 0;
    nextCommitSeq = 1;
    inFlightCount = 0;
    totalEnqueuedSegments = 0;
    sessionTranscript = "";
    lastAsrError = "";
    lastSentBytes = 0;
    lastSentExt = "";
    lastSentChannel = "";
    sessionPeakRms = 0;
    sessionPeakAmp = 0;
    activeSpeakingMsTotal = 0;
    noiseFloor = NOISE_FLOOR_INIT;
    liveStreamReconnectAttempts = 0;
    liveStreamSilenceRestarts = 0;
    liveStreamAuthRefreshed = false;
    liveStreamGainState = createStreamGainState();
    resetLiveStreamReconnectFrames();
    pendingQueue = [];
    completedMap.clear();
    triggerHaptic("longPress");
    markVoiceHintSeen();

    try {
      if (activeButtonEl && activePointerId !== null) {
        activeButtonEl.setPointerCapture?.(activePointerId);
      }
    } catch { /* ignore */ }

    const modal = centerModalEl();
    if (modal) {
      setCenterGestureProgress(0, 0);
      updateModalUi();
      OverlayStore.pushModal({
        id: "voice-capture-modal",
        type: "dialog",
        level: "L3",
        el: modal,
        backdrop: true,
        closeOnBackdrop: false,
        backdropClass: "is-sheet-backdrop",
        exitDurationMs: 160,
        backdropExitMs: 150,
        onClose: () => {
          resetAllState({ abortAsr: true, closeCenter: false });
        }
      });
    }

    // Parallelize WebSocket handshake with microphone acquisition to cut cold-start latency
    if (shouldUseLiveStream(avail)) {
      openLiveStreamSocket(myToken, avail);
    }

    let stream;
    try {
      stream = await requestMicrophoneStream();
    } catch (err) {
      if (myToken !== activeSessionToken) return;
      resetAllState({ abortAsr: true, closeCenter: true });
      const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      showToast(denied ? "未获得麦克风权限，请在系统设置中允许录音后重试" : `无法打开麦克风：${err?.message || "请重试"}`);
      return;
    }

    if (myToken !== activeSessionToken) {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      return;
    }

    await startAudioPipeline(stream, myToken);
    if (myToken !== activeSessionToken) return;
    if (!usingPcmPipeline && liveStreamActive) {
      resetLiveStreamState({ cancel: true });
    }

    recordStartedAt = Date.now();
    lastTickAt = recordStartedAt;
    if (phase === "preparing") {
      phase = "holding";
    }
    updateModalUi();
    startWaveformLoop();

    timerInterval = setInterval(() => {
      const now = Date.now();
      if (!isPaused && (phase === "holding" || phase === "canceling" || phase === "locked")) {
        activeSpeakingMsTotal += Math.max(0, now - lastTickAt);
      }
      lastTickAt = now;
      if (phase === "holding" || phase === "canceling" || phase === "locked") {
        updateModalUi();
      }
    }, 250);
  }

  function cancelSession({ silent = false } = {}) {
    const wasActive = phase !== "idle";
    resetAllState({ abortAsr: true, closeCenter: true });
    if (wasActive && !silent) showToast("已取消语音输入");
  }

  async function finishSession({ fromHoldRelease = false, mode = "send" } = {}) {
    if (phase !== "preparing" && phase !== "holding" && phase !== "locked") return;
    const myToken = activeSessionToken;
    const targetView = activeTargetView;
    const finishActionMode = mode === "edit" ? "edit" : "send";
    finishingMode = finishActionMode;
    const elapsedMs = recordStartedAt ? (Date.now() - recordStartedAt) : 0;

    releaseActivePointerCapture();
    activeTouchId = null;
    activePointerId = null;
    setButtonTouchDownUi(null, false);
    setButtonPressedUi(false);
    activeButtonEl = null;

    if (phase === "preparing") {
      resetAllState({ abortAsr: true, closeCenter: true });
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    if (fromHoldRelease && elapsedMs < MIN_HOLD_DURATION_MS && totalEnqueuedSegments === 0 && !segmentHasSpeech && !liveStreamReceivedText) {
      resetAllState({ abortAsr: true, closeCenter: true });
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    const diagFrames = pcmFrameCount;
    const diagPeakPct = Math.round(sessionPeakAmp * 1000) / 10;
    const diagPipe = liveStreamEverUsed ? "stream" : (usingPcmPipeline ? "pcm" : (backupRecorder ? "rec" : "none"));

    let flushedAny = false;
    const wasLiveStreaming = liveStreamActive;
    const hadOpenStreamSocket = Boolean(liveStreamWs && (liveStreamWs.readyState === WebSocket.OPEN || liveStreamWs.readyState === WebSocket.CONNECTING));
    const fallbackFramesSnapshot = liveStreamFallbackFrames.length ? [...liveStreamFallbackFrames] : [];
    const reconnectFramesSnapshot = liveStreamReconnectFrames.length ? [...liveStreamReconnectFrames] : [];
    const fallbackSampleRate = sharedAudioCtx?.sampleRate || 48000;

    if (wasLiveStreaming) {
      if (sharedAudioCtx) {
        flushLiveStreamAudioBatch(fallbackSampleRate);
      }
      stopAudioHardware();
      if (myToken !== activeSessionToken) return;
      phase = "finishing";
      updateModalUi();
      await finalizeLiveStreamTurn({ waitMs: STREAM_FINISH_WAIT_MS });
      if (myToken !== activeSessionToken) return;

      // Zero-loss safety net: if WS produced no text (e.g. fast release before handshake or WS blocked),
      // or user finished during a brief reconnect window, seamlessly fall back to HTTP using captured PCM.
      if (!sessionTranscript.trim() && !liveStreamReceivedText && fallbackFramesSnapshot.length && sessionPeakAmp >= MIN_VALID_PEAK_AMP) {
        const wavBlob = prepareWavBlobFromPcmChunks(fallbackFramesSnapshot, fallbackSampleRate, { trimSilence: true });
        if (wavBlob) {
          lastAsrError = "";
          flushedAny = enqueueAudioForAsr(wavBlob, "wav");
        }
      } else if (!hadOpenStreamSocket && reconnectFramesSnapshot.length && sessionPeakAmp >= MIN_VALID_PEAK_AMP) {
        const wavBlob = prepareWavBlobFromPcmChunks(reconnectFramesSnapshot, fallbackSampleRate, { trimSilence: true });
        if (wavBlob) {
          flushedAny = enqueueAudioForAsr(wavBlob, "wav");
        }
      }
    } else {
      if (usingPcmPipeline) {
        flushedAny = flushPcmSegment({ force: true });
      }
      if (!flushedAny && totalEnqueuedSegments === 0 && backupRecorder) {
        await flushBackupRecorder();
      }
      stopAudioHardware();
      if (myToken !== activeSessionToken) return;
    }

    const hasPendingWork = inFlightCount > 0 || pendingQueue.length > 0;
    if (hasPendingWork) {
      phase = "finishing";
      updateModalUi();
      await waitForAsrIdle(FINISH_FLUSH_WAIT_MS);
      if (myToken !== activeSessionToken) return;
    }

    const finalText = sessionTranscript.trim();
    const hadAnySegments = totalEnqueuedSegments > 0 || (wasLiveStreaming && lastSentBytes > 0);
    const errMsg = lastAsrError;
    const diagSentKb = Math.max(1, Math.round(lastSentBytes / 1024));
    const diagSentExt = lastSentExt || "wav";
    const diagChannel = lastSentChannel || "asr";
    resetAllState({ abortAsr: false, closeCenter: true });

    if (finalText) {
      onTranscript?.(targetView, finalText, { mode: finishActionMode });
    } else if (errMsg) {
      showToast(errMsg);
    } else if (!hadAnySegments) {
      showToast(`未录到声音（帧:${diagFrames} 峰:${diagPeakPct}% ${diagPipe}）`);
    } else {
      showToast(`识别为空（已发${diagSentKb}KB ${diagSentExt} 峰:${diagPeakPct}% ${diagChannel}）`);
    }
  }

  function handleActiveMove(clientX, clientY) {
    const dx = clientX - holdStartX;
    const dy = clientY - holdStartY;
    const dist = Math.hypot(dx, dy);
    if (holdTimer) {
      if (dist > SHORT_TAP_SLOP_PX) {
        touchMovedTooFarForTap = true;
      }
      if (dist > PRE_MOVE_CANCEL_PX) {
        clearTimeout(holdTimer);
        holdTimer = 0;
        activeTouchId = null;
        activePointerId = null;
        setButtonTouchDownUi(null, false);
        activeButtonEl = null;
      }
      return;
    }
    if (phase === "preparing" || phase === "holding" || phase === "canceling") {
      const upDist = holdStartY - clientY;
      const leftDist = holdStartX - clientX;
      const effectiveUpLockPx = Math.min(SLIDE_UP_LOCK_PX, Math.max(24, holdStartY - 12));
      setCenterGestureProgress(
        upDist > 0 ? upDist / effectiveUpLockPx : 0,
        leftDist > 0 ? leftDist / SLIDE_LEFT_CANCEL_PX : 0
      );

      // Slide UP -> Lock in-place right inside the centered voice modal!
      if (phase !== "canceling" && upDist >= effectiveUpLockPx && upDist >= Math.max(0, leftDist) * 1.1) {
        enterLockedInCenterModal();
        return;
      }

      // Slide LEFT -> Cancel preview
      if ((phase === "holding" || phase === "preparing") && leftDist >= SLIDE_LEFT_CANCEL_PX && leftDist > Math.max(0, upDist) * 1.05) {
        phase = "canceling";
        triggerHaptic("cancel");
        updateModalUi();
      } else if (phase === "canceling" && leftDist <= SLIDE_RIGHT_RESUME_PX) {
        phase = recordStartedAt ? "holding" : "preparing";
        updateModalUi();
      }
    }
  }

  function findTouchById(touchList, id) {
    if (!touchList || id === null) return null;
    for (let i = 0; i < touchList.length; i += 1) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  function onGlobalTouchMove(event) {
    if (activeTouchId !== null) {
      const t = findTouchById(event.touches, activeTouchId) || findTouchById(event.changedTouches, activeTouchId);
      if (t) {
        if (event.cancelable) event.preventDefault();
        handleActiveMove(t.clientX, t.clientY);
      }
      return;
    }
    if (activePointerId !== null && (phase === "preparing" || phase === "holding" || phase === "canceling")) {
      if (event.cancelable) event.preventDefault();
    }
  }

  function onGlobalTouchEndOrCancel(event) {
    if (activeTouchId === null) return;
    const t = findTouchById(event.changedTouches, activeTouchId);
    if (!t) return;
    lastTouchEventAt = Date.now();
    const isCancelEvent = event.type === "touchcancel";
    const tappedBtn = activeButtonEl;
    const movedTooFar = touchMovedTooFarForTap;
    activeTouchId = null;
    touchMovedTooFarForTap = false;
    setButtonTouchDownUi(null, false);

    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
      activeButtonEl = null;
      // Use the trusted touchend gesture to finish unlocking AudioContext before suspending it while idle.
      primeAudioContextInGesture({ suspendAfterUnlock: true });
      if (!isCancelEvent && !movedTooFar && tappedBtn) {
        tappedBtn.click();
      }
      return;
    }

    if (phase === "preparing" || phase === "holding" || phase === "canceling") {
      suppressNextClickUntil = Date.now() + 500;
      if (phase === "canceling") {
        cancelSession();
        return;
      }
      if (isCancelEvent) {
        enterLockedInCenterModal();
        return;
      }
      void finishSession({ fromHoldRelease: true, mode: "send" });
    } else {
      activeButtonEl = null;
      setButtonPressedUi(false);
    }
  }

  function onGlobalPointerMove(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    handleActiveMove(event.clientX, event.clientY);
  }

  function onGlobalPointerUpOrCancel(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    const isCancelEvent = event.type === "pointercancel";
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
      activePointerId = null;
      activeButtonEl = null;
      return;
    }
    if (phase === "preparing" || phase === "holding" || phase === "canceling") {
      suppressNextClickUntil = Date.now() + 450;
      if (phase === "canceling") {
        cancelSession();
        return;
      }
      if (isCancelEvent) {
        enterLockedInCenterModal();
        return;
      }
      void finishSession({ fromHoldRelease: true, mode: "send" });
    } else {
      releaseActivePointerCapture();
      activePointerId = null;
      activeButtonEl = null;
      setButtonPressedUi(false);
    }
  }

  function onGlobalContextMenu(event) {
    if (activeTouchId !== null || activePointerId !== null || phase === "preparing" || phase === "holding" || phase === "canceling") {
      event.preventDefault();
    }
  }

  function onGlobalGestureUnlockAudio() {
    if (audioCtxUnlocked && sharedAudioCtx && sharedAudioCtx.state !== "closed") return;
    if (phase !== "idle") {
      primeAudioContextInGesture({ suspendAfterUnlock: false });
      return;
    }
    const view = getView?.();
    const isVoiceMobileContext = window.matchMedia?.("(max-width: 700px)")?.matches && (view === "notes" || view === "todos");
    if (!sharedAudioCtx && !isVoiceMobileContext) return;
    primeAudioContextInGesture({ suspendAfterUnlock: true });
  }

  window.addEventListener("touchend", onGlobalGestureUnlockAudio, { passive: true, capture: true });
  window.addEventListener("pointerup", onGlobalGestureUnlockAudio, { passive: true, capture: true });
  window.addEventListener("click", onGlobalGestureUnlockAudio, { passive: true, capture: true });
  window.addEventListener("keydown", onGlobalGestureUnlockAudio, { passive: true, capture: true });
  window.addEventListener("touchmove", onGlobalTouchMove, { passive: false });
  window.addEventListener("touchend", onGlobalTouchEndOrCancel, { passive: true });
  window.addEventListener("touchcancel", onGlobalTouchEndOrCancel, { passive: true });
  window.addEventListener("pointermove", onGlobalPointerMove, { passive: true });
  window.addEventListener("pointerup", onGlobalPointerUpOrCancel, { passive: true });
  window.addEventListener("pointercancel", onGlobalPointerUpOrCancel, { passive: true });
  window.addEventListener("contextmenu", onGlobalContextMenu);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && phase === "locked" && !isPaused) {
      void acquireWakeLock();
    }
  });

  document.getElementById("voice-capture-transcript")?.addEventListener("scroll", (event) => {
    syncTranscriptScrollFade(event.currentTarget);
  }, { passive: true });
  document.getElementById("voice-capture-cancel-btn")?.addEventListener("click", () => {
    cancelSession();
  });
  document.getElementById("voice-capture-locked-cancel")?.addEventListener("click", () => {
    cancelSession();
  });
  document.getElementById("voice-capture-locked-pause")?.addEventListener("click", () => {
    togglePauseLocked();
  });
  document.getElementById("voice-capture-locked-edit")?.addEventListener("click", () => {
    void finishSession({ fromHoldRelease: false, mode: "edit" });
  });
  document.getElementById("voice-capture-locked-send")?.addEventListener("click", () => {
    void finishSession({ fromHoldRelease: false, mode: "send" });
  });

  window.__tzNativeMicPermission = (granted) => {
    showToast(granted ? "麦克风已授权，长按「+」即可语音输入" : "未获得麦克风权限，可在系统设置中开启");
  };

  function attachLongPress(buttonEl) {
    if (!buttonEl || buttonEl.dataset.voiceLpBound === "1") return;
    buttonEl.dataset.voiceLpBound = "1";
    buttonEl.addEventListener("contextmenu", (event) => {
      const view = getView?.();
      if (view === "notes" || view === "todos") {
        event.preventDefault();
      }
    });

    buttonEl.addEventListener("touchstart", (event) => {
      const view = getView?.();
      if (view !== "notes" && view !== "todos") return;
      if (phase !== "idle") return;
      const touch = event.changedTouches?.[0];
      if (!touch) return;
      lastTouchEventAt = Date.now();
      if (event.cancelable) event.preventDefault();
      primeAudioContextInGesture();
      clearTimeout(holdTimer);
      activeTouchId = touch.identifier;
      activePointerId = null;
      touchMovedTooFarForTap = false;
      activeButtonEl = buttonEl;
      holdStartX = touch.clientX;
      holdStartY = touch.clientY;
      setButtonTouchDownUi(buttonEl, true);
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        suppressNextClickUntil = Date.now() + 800;
        setButtonTouchDownUi(null, false);
        setButtonPressedUi(true);
        void beginSession(view);
      }, LONG_PRESS_MS);
    }, { passive: false });

    buttonEl.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") return;
      if (Date.now() - lastTouchEventAt < 650) return;
      if (event.button && event.button !== 0) return;
      const view = getView?.();
      if (view !== "notes" && view !== "todos") return;
      if (phase !== "idle") return;
      primeAudioContextInGesture();
      clearTimeout(holdTimer);
      activePointerId = event.pointerId;
      activeTouchId = null;
      touchMovedTooFarForTap = false;
      activeButtonEl = buttonEl;
      holdStartX = event.clientX;
      holdStartY = event.clientY;
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        suppressNextClickUntil = Date.now() + 800;
        setButtonPressedUi(true);
        void beginSession(view);
      }, LONG_PRESS_MS);
    });
  }

  function shouldSuppressClick() {
    return Date.now() < suppressNextClickUntil || phase !== "idle";
  }

  function markVoiceHintSeen() {
    try { localStorage.setItem(VOICE_HINT_SEEN_KEY, "1"); } catch { /* ignore */ }
    const tip = document.getElementById("voice-lp-hint-pill");
    if (tip) {
      tip.classList.remove("is-visible");
      setTimeout(() => { tip.hidden = true; }, 220);
    }
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
  }

  function maybeShowFirstTimeHint() {
    const view = getView?.();
    if (view !== "notes" && view !== "todos") return;
    if (!window.matchMedia?.("(max-width: 700px)")?.matches) return;
    try {
      if (localStorage.getItem(VOICE_HINT_SEEN_KEY) === "1") return;
    } catch { return; }
    const anchor = document.querySelector("[data-bnav-center-add]") || document.getElementById("mobile-note-add");
    if (!anchor || anchor.offsetParent === null) return;
    const tip = document.getElementById("voice-lp-hint-pill");
    if (!tip) return;
    tip.textContent = "长按说话松手直发 · 上滑锁定";
    tip.hidden = false;
    requestAnimationFrame(() => tip.classList.add("is-visible"));
    try { localStorage.setItem(VOICE_HINT_SEEN_KEY, "1"); } catch { /* ignore */ }
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      tip.classList.remove("is-visible");
      setTimeout(() => { tip.hidden = true; }, 240);
      hintTimer = 0;
    }, 4200);
  }

  return {
    attachLongPress,
    shouldSuppressClick,
    maybeShowFirstTimeHint,
    cancel: (opts) => cancelSession(opts)
  };
}
