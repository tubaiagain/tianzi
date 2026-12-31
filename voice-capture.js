// Centered live-streaming voice modal + seamless slide-up lock handoff into New Note / New Todo sheets.
// - While holding `+`: opens centered L3 `#voice-capture-modal` displaying live streaming transcript text,
//   real-time waveform, timer, and clear gesture cues (`↑ 上滑锁定，一直输入` / `← 左滑取消`).
// - Slide UP (`上滑`): seamlessly hands off the live audio stream & accumulated transcript straight into
//   `#entry-modal` / `#todo-modal` with embedded locked dictation dock (`持续听写中` + 暂停/继续 + 完成 + ↑ 保存).
// - Release directly: finishes trailing phrase in center modal and opens pre-filled New Note / New Todo sheet.
// - Slide LEFT (`左滑`): cancels cleanly without creating any draft.
// - Uses native `touchstart` preventDefault() ownership + gesture-unlocked AudioContext so Android WebView
//   never hijacks long-press into auto-lock/cancel.

import { OverlayStore } from "./overlay-store.js?v=voice-asr-1";

export const VOICE_ASR_SETTINGS_KEY = "tianzi.voice-asr.v1";
export const VOICE_HINT_SEEN_KEY = "tianzi.voice-hint-seen.v1";

export const VOICE_ASR_PRESETS = Object.freeze({
  siliconflow: {
    label: "硅基流动 SenseVoiceSmall（国内直连推荐）",
    apiUrl: "https://api.siliconflow.cn/v1/audio/transcriptions",
    model: "FunAudioLLM/SenseVoiceSmall",
    language: ""
  },
  groq: {
    label: "Groq Whisper Large V3 Turbo",
    apiUrl: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3-turbo",
    language: "zh"
  },
  custom: {
    label: "自定义 OpenAI 兼容接口",
    apiUrl: "",
    model: "",
    language: ""
  }
});

const LONG_PRESS_MS = 340;
const SHORT_TAP_SLOP_PX = 18;
const PRE_MOVE_CANCEL_PX = 28;
const SLIDE_UP_LOCK_PX = 58;
const SLIDE_LEFT_CANCEL_PX = 64;
const SLIDE_RIGHT_RESUME_PX = 40;
const MIN_HOLD_DURATION_MS = 400;
const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_MS = 320;
const PAUSE_FLUSH_MS = 650;
const MIN_SPEECH_ACTIVE_MS = 240;
const SOFT_MAX_SEGMENT_MS = 4200;
const SOFT_DIP_MS = 140;
const HARD_MAX_SEGMENT_MS = 6500;
const TRANSCRIBE_TIMEOUT_MS = 22000;
const SUBMIT_FLUSH_WAIT_MS = 4500;
const MIN_AUDIO_BYTES = 500;
const PCM_WATCHDOG_MS = 1100;

export function readVoiceAsrConfig() {
  const fallback = {
    mode: "cloud",
    preset: "siliconflow",
    apiUrl: VOICE_ASR_PRESETS.siliconflow.apiUrl,
    model: VOICE_ASR_PRESETS.siliconflow.model,
    apiKey: ""
  };
  try {
    const raw = JSON.parse(localStorage.getItem(VOICE_ASR_SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const mode = raw.mode === "direct" ? "direct" : "cloud";
    const preset = Object.prototype.hasOwnProperty.call(VOICE_ASR_PRESETS, raw.preset) ? raw.preset : "siliconflow";
    const presetObj = VOICE_ASR_PRESETS[preset];
    return {
      mode,
      preset,
      apiUrl: String(raw.apiUrl || presetObj.apiUrl || "").trim(),
      model: String(raw.model || presetObj.model || "").trim(),
      apiKey: String(raw.apiKey || "").trim()
    };
  } catch {
    return fallback;
  }
}

export function saveVoiceAsrConfig(next) {
  const preset = Object.prototype.hasOwnProperty.call(VOICE_ASR_PRESETS, next?.preset) ? next.preset : "siliconflow";
  const presetObj = VOICE_ASR_PRESETS[preset];
  const clean = {
    mode: next?.mode === "direct" ? "direct" : "cloud",
    preset,
    apiUrl: String(next?.apiUrl || presetObj.apiUrl || "").trim(),
    model: String(next?.model || presetObj.model || "").trim(),
    apiKey: String(next?.apiKey || "").trim()
  };
  try {
    localStorage.setItem(VOICE_ASR_SETTINGS_KEY, JSON.stringify(clean));
  } catch { /* ignore */ }
  return clean;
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

function downsampleFloat32(chunks, inputSampleRate, targetRate = TARGET_SAMPLE_RATE) {
  let totalLen = 0;
  for (let i = 0; i < chunks.length; i += 1) totalLen += chunks[i].length;
  if (!totalLen) return new Int16Array(0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    merged.set(chunks[i], offset);
    offset += chunks[i].length;
  }
  if (!inputSampleRate || inputSampleRate <= targetRate) {
    const out = new Int16Array(merged.length);
    for (let i = 0; i < merged.length; i += 1) {
      const s = Math.max(-1, Math.min(1, merged[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.floor(merged.length / ratio));
  const result = new Int16Array(newLength);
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
    const sample = count > 0 ? accum / count : merged[Math.min(inOffset, merged.length - 1)];
    const clamped = Math.max(-1, Math.min(1, sample));
    result[outIdx] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    outIdx += 1;
    inOffset = nextInOffset;
  }
  return result;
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

const VOICE_LOCK_SVG = `<svg viewBox="0 0 18 18" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="8" width="11" height="7.5" rx="2"/><path d="M6 8V5.6a3 3 0 0 1 6 0V8"/></svg>`;
const VOICE_PAUSE_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10" rx="1"/><rect x="9.5" y="3" width="3" height="10" rx="1"/></svg>`;
const VOICE_MIC_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="2" width="5" height="8" rx="2.5"/><path d="M3 8a5 5 0 0 0 10 0M8 13v1.8"/></svg>`;
const VOICE_STOP_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="2"/></svg>`;

function renderLockedDockMarkup() {
  return `
    <div class="voice-dock-locked-view" data-voice-locked-view>
      <div class="voice-dock-locked-left">
        <span class="voice-dock-live-dot" data-voice-live-dot aria-hidden="true"></span>
        <div class="voice-dock-wave is-compact" data-voice-wave-compact aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="voice-dock-locked-meta">
          <span class="voice-dock-locked-title" data-voice-locked-title>${VOICE_LOCK_SVG} 持续听写中</span>
          <span class="voice-dock-locked-sub" data-voice-locked-sub>00:00 · 停顿自动上屏，可一直说</span>
        </div>
      </div>
      <div class="voice-dock-locked-actions">
        <button type="button" class="voice-dock-btn is-toggle" data-voice-action="toggle-pause" aria-label="暂停听写">${VOICE_PAUSE_SVG}<span>暂停</span></button>
        <button type="button" class="voice-dock-btn is-stop" data-voice-action="stop" aria-label="完成听写">${VOICE_STOP_SVG}<span>完成</span></button>
      </div>
    </div>
    <div class="voice-dock-finishing-view" data-voice-finishing-view hidden>
      <span class="voice-dock-mini-spinner" aria-hidden="true"></span>
      <span class="voice-dock-finishing-text" data-voice-finishing-text>正在识别最后一句…</span>
      <button type="button" class="voice-dock-btn is-ghost" data-voice-action="cancel-finishing">取消</button>
    </div>
  `;
}

export function createVoiceCaptureController({
  getView,
  getSupabaseUrl,
  getSupabaseKey,
  getAccessToken,
  onOpenLockedSheet,
  onOpenPrefilledSheet,
  onAppendTranscript,
  onFinishLockedSheet,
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
  let activeSheetModalId = ""; // "" while in center modal; "entry-modal" | "todo-modal" once locked
  let activeSheetModalEl = null;
  let activeSheetDockEl = null;
  let suppressNextClickUntil = 0;
  // idle | preparing | holding | canceling | finishing-center | locked | finishing-locked
  let phase = "idle";
  let isPaused = false;
  let activeSessionToken = 0;
  let hintTimer = 0;

  // Reusable gesture-unlocked AudioContext + PCM VAD state
  let sharedAudioCtx = null;
  let mediaStream = null;
  let mediaSourceNode = null;
  let analyser = null;
  let pcmProcessor = null;
  let silentGainNode = null;
  let pcmFrameCount = 0;
  let pcmWatchdogTimer = 0;
  let fallbackRecorder = null;
  let fallbackChunks = [];
  let fallbackFormat = null;
  let usingPcmPipeline = false;
  let wakeLockSentinel = null;

  let waveRaf = 0;
  let timerInterval = 0;
  let recordStartedAt = 0;
  let activeSpeakingMsTotal = 0;
  let lastTickAt = 0;

  // VAD chunking buffers
  let preRollFrames = [];
  let preRollSamples = 0;
  let segmentFrames = [];
  let segmentTotalMs = 0;
  let segmentSpeechMs = 0;
  let segmentSilenceMs = 0;
  let segmentDipMs = 0;
  let segmentHasSpeech = false;
  let segmentPeakRms = 0;
  let sessionPeakRms = 0;
  let noiseFloor = 0.004;
  let lastLiveRms = 0;

  // Ordered incremental ASR queue & accumulated text
  let segmentSeq = 0;
  let nextCommitSeq = 1;
  let inFlightCount = 0;
  let totalEnqueuedSegments = 0;
  let sessionTranscript = "";
  let pendingQueue = [];
  let completedMap = new Map();
  let activeControllers = new Set();
  let idleWaiters = [];
  let shownChunkErrorToastAt = 0;

  // Center modal DOM helpers
  const centerModalEl = () => document.getElementById("voice-capture-modal");
  const centerCardEl = () => document.getElementById("voice-capture-card");
  const centerBadgeEl = () => document.getElementById("voice-capture-badge");
  const centerTimerEl = () => document.getElementById("voice-capture-timer");
  const centerTranscriptBoxEl = () => document.getElementById("voice-capture-transcript");
  const centerTranscriptPlaceholderEl = () => document.getElementById("voice-capture-transcript-placeholder");
  const centerTranscriptTextEl = () => document.getElementById("voice-capture-transcript-text");
  const centerLiveTagEl = () => document.getElementById("voice-capture-live-tag");
  const centerTitleEl = () => document.getElementById("voice-capture-title");
  const centerSubEl = () => document.getElementById("voice-capture-sub");
  const centerGesturesEl = () => document.getElementById("voice-capture-gestures");
  const centerActionsEl = () => document.getElementById("voice-capture-actions");

  function primeAudioContextInGesture() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
        sharedAudioCtx = new Ctx();
      }
      if (sharedAudioCtx.state === "suspended") {
        void sharedAudioCtx.resume().catch(() => {});
      }
    } catch { /* ignore */ }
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

  function waitForAsrIdle(timeoutMs = SUBMIT_FLUSH_WAIT_MS) {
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
    const card = centerCardEl();
    if (!card) return;
    card.style.setProperty("--voice-up-progress", String(Math.max(0, Math.min(1, upRatio)).toFixed(3)));
    card.style.setProperty("--voice-left-progress", String(Math.max(0, Math.min(1, leftRatio)).toFixed(3)));
  }

  function updateCenterModalUi() {
    const card = centerCardEl();
    if (!card) return;
    const isTodo = activeTargetView === "todos";
    const isFinishing = phase === "finishing-center";
    const isCanceling = phase === "canceling";

    card.classList.toggle("is-canceling", isCanceling);
    card.classList.toggle("is-transcribing", isFinishing);

    const badge = centerBadgeEl();
    if (badge) badge.textContent = isTodo ? "待办 · 实时语音" : "小记 · 实时语音";

    const timer = centerTimerEl();
    if (timer) timer.textContent = formatElapsed(activeSpeakingMsTotal);

    const textEl = centerTranscriptTextEl();
    const phEl = centerTranscriptPlaceholderEl();
    const liveTag = centerLiveTagEl();
    const box = centerTranscriptBoxEl();
    const hasText = Boolean(sessionTranscript.trim());
    if (textEl) textEl.textContent = sessionTranscript;
    if (phEl) {
      phEl.hidden = hasText;
      phEl.textContent = phase === "preparing"
        ? "正在开启麦克风，请稍候…"
        : (isTodo ? "正在聆听，说出的待办会实时显示在这里…" : "正在聆听，说出的文字会实时显示在这里…");
    }
    if (liveTag) {
      liveTag.hidden = !(inFlightCount > 0 && !isCanceling);
    }
    if (box) {
      box.classList.toggle("has-text", hasText);
      box.scrollTop = box.scrollHeight;
    }

    const title = centerTitleEl();
    const sub = centerSubEl();
    if (isCanceling) {
      if (title) title.textContent = "松开手指，取消本次录入";
      if (sub) sub.textContent = "向右滑回可继续说话";
    } else if (isFinishing) {
      if (title) title.textContent = "正在识别最后一句…";
      if (sub) sub.textContent = isTodo ? "完成后将自动填入新建待办与时间" : "完成后将自动填入新建小记";
    } else if (phase === "preparing") {
      if (title) title.textContent = "正在开启麦克风…";
      if (sub) sub.textContent = "保持按住即可说话，上滑锁定一直输入";
    } else {
      if (title) title.textContent = isTodo ? "正在聆听 · 说说要做什么" : "正在聆听 · 说话即实时出字";
      if (sub) sub.textContent = isTodo ? "松手填入待办 · 上滑锁定一直输入文字" : "松手填入小记 · 上滑锁定一直输入文字";
    }

    const gestures = centerGesturesEl();
    const actions = centerActionsEl();
    if (gestures) gestures.hidden = isFinishing;
    if (actions) actions.hidden = !isFinishing;
  }

  function ensureLockedDockBound(dockEl) {
    if (!dockEl) return;
    if (!dockEl.dataset.voiceDockInit) {
      dockEl.dataset.voiceDockInit = "1";
      dockEl.innerHTML = renderLockedDockMarkup();
      dockEl.addEventListener("click", (event) => {
        const btn = event.target?.closest?.("[data-voice-action]");
        if (!btn) return;
        event.preventDefault();
        event.stopPropagation();
        const act = btn.dataset.voiceAction;
        if (act === "toggle-pause") {
          togglePauseLocked();
        } else if (act === "stop") {
          void finishLockedSession({ keepSheetOpen: true });
        } else if (act === "cancel-finishing") {
          stopLockedSessionAndKeepSheet();
        }
      });
    }
  }

  function updateLockedDockUi() {
    if (!activeSheetDockEl || !activeSheetModalEl) return;
    const isTodo = activeTargetView === "todos";
    const isLocked = phase === "locked";
    const isFinishing = phase === "finishing-locked";

    activeSheetModalEl.classList.toggle("is-voice-live", isLocked || isFinishing);
    activeSheetModalEl.classList.toggle("is-voice-locked-mode", isLocked);
    activeSheetModalEl.classList.toggle("is-voice-finishing-mode", isFinishing);

    activeSheetDockEl.hidden = !(isLocked || isFinishing);
    activeSheetDockEl.classList.toggle("is-locked", isLocked);
    activeSheetDockEl.classList.toggle("is-paused", isLocked && isPaused);
    activeSheetDockEl.classList.toggle("is-transcribing", inFlightCount > 0 || isFinishing);

    const lockedView = activeSheetDockEl.querySelector("[data-voice-locked-view]");
    const finishView = activeSheetDockEl.querySelector("[data-voice-finishing-view]");
    if (lockedView) lockedView.hidden = !isLocked;
    if (finishView) finishView.hidden = !isFinishing;

    const elapsedStr = formatElapsed(activeSpeakingMsTotal);
    if (isLocked) {
      const lockedTitle = activeSheetDockEl.querySelector("[data-voice-locked-title]");
      const lockedSub = activeSheetDockEl.querySelector("[data-voice-locked-sub]");
      const toggleBtn = activeSheetDockEl.querySelector("[data-voice-action='toggle-pause']");
      if (lockedTitle) {
        lockedTitle.innerHTML = isPaused
          ? `${VOICE_LOCK_SVG} 已暂停听写`
          : (inFlightCount > 0 ? `${VOICE_LOCK_SVG} 持续听写 · 识别中…` : `${VOICE_LOCK_SVG} 持续听写中`);
      }
      if (lockedSub) {
        lockedSub.textContent = isPaused
          ? `${elapsedStr} · 点「继续」恢复说话`
          : `${elapsedStr} · 停顿自动上屏，可一直说`;
      }
      if (toggleBtn) {
        toggleBtn.innerHTML = isPaused ? `${VOICE_MIC_SVG}<span>继续</span>` : `${VOICE_PAUSE_SVG}<span>暂停</span>`;
        toggleBtn.setAttribute("aria-label", isPaused ? "继续听写" : "暂停听写");
      }
    } else if (isFinishing) {
      const finishText = activeSheetDockEl.querySelector("[data-voice-finishing-text]");
      if (finishText) {
        finishText.textContent = isTodo ? "正在整理最后一句与时间…" : "正在识别最后一句…";
      }
    }
  }

  function updateCurrentUi() {
    if (phase === "locked" || phase === "finishing-locked") {
      updateLockedDockUi();
    } else if (phase !== "idle") {
      updateCenterModalUi();
    }
  }

  function clearSheetVoiceClasses() {
    if (activeSheetModalEl) {
      activeSheetModalEl.classList.remove("is-voice-live", "is-voice-locked-mode", "is-voice-finishing-mode");
    }
    if (activeSheetDockEl) {
      activeSheetDockEl.hidden = true;
      activeSheetDockEl.classList.remove("is-locked", "is-paused", "is-transcribing");
    }
  }

  function resetVadSegmentState() {
    segmentFrames = [];
    segmentTotalMs = 0;
    segmentSpeechMs = 0;
    segmentSilenceMs = 0;
    segmentDipMs = 0;
    segmentHasSpeech = false;
    segmentPeakRms = 0;
  }

  function stopAudioHardware() {
    if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = 0; }
    if (timerInterval) { clearInterval(timerInterval); timerInterval = 0; }
    if (pcmWatchdogTimer) { clearTimeout(pcmWatchdogTimer); pcmWatchdogTimer = 0; }
    releaseWakeLock();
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
    if (sharedAudioCtx && sharedAudioCtx.state === "running") {
      try { void sharedAudioCtx.suspend().catch(() => {}); } catch { /* ignore */ }
    }
    if (fallbackRecorder && fallbackRecorder.state !== "inactive") {
      try {
        fallbackRecorder.ondataavailable = null;
        fallbackRecorder.onstop = null;
        fallbackRecorder.onerror = null;
        fallbackRecorder.stop();
      } catch { /* ignore */ }
    }
    fallbackRecorder = null;
    fallbackChunks = [];
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      mediaStream = null;
    }
    usingPcmPipeline = false;
    pcmFrameCount = 0;
    preRollFrames = [];
    preRollSamples = 0;
    resetVadSegmentState();
    lastLiveRms = 0;
  }

  function abortAllInFlightAsr() {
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
    stopAudioHardware();
    setCenterGestureProgress(0, 0);
    if (closeCenter) closeCenterOverlay("reset");
    clearSheetVoiceClasses();
    phase = "idle";
    activeTargetView = "";
    activeSheetModalId = "";
    activeSheetModalEl = null;
    activeSheetDockEl = null;
    segmentSeq = 0;
    nextCommitSeq = 1;
    totalEnqueuedSegments = 0;
    sessionTranscript = "";
    sessionPeakRms = 0;
    activeSpeakingMsTotal = 0;
  }

  function startWaveformLoop() {
    const tick = () => {
      if (phase === "idle" || phase === "finishing-center" || phase === "finishing-locked") return;
      const inLockedSheet = phase === "locked";
      const bars = inLockedSheet
        ? (activeSheetDockEl ? [...activeSheetDockEl.querySelectorAll("[data-voice-wave-compact] span")] : [])
        : [...document.querySelectorAll("#voice-capture-wave span")];
      if (bars.length) {
        let level = 0.08;
        if (!isPaused) {
          if (analyser) {
            const data = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            level = Math.min(1, Math.max(0.08, Math.max(rms, lastLiveRms) * 5.6));
          } else {
            level = Math.min(1, Math.max(0.08, lastLiveRms * 5.6));
          }
        }
        const weights = bars.length === 5
          ? [0.58, 0.9, 1.0, 0.85, 0.54]
          : [0.48, 0.76, 0.94, 1.0, 0.92, 0.72, 0.46];
        const maxExtra = inLockedSheet ? 13 : 24;
        const baseH = inLockedSheet ? 4 : 7;
        const nowPhase = performance.now() * 0.0085;
        bars.forEach((bar, idx) => {
          const ripple = isPaused ? 0.25 : (0.76 + 0.24 * Math.sin(nowPhase + idx * 0.95));
          const h = Math.round(baseH + level * weights[idx % weights.length] * ripple * maxExtra);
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
    return { ok: true, cfg, token, supaUrl };
  }

  async function transcribeAudioBlob(blob, ext) {
    const avail = checkAsrAvailability();
    if (!avail.ok) throw new Error(avail.reason);
    const { cfg } = avail;
    const filename = `voice.${ext || "wav"}`;
    const formData = new FormData();
    formData.append("file", blob, filename);

    let url = "";
    const headers = { Accept: "application/json" };
    if (cfg.mode === "direct") {
      url = cfg.apiUrl;
      headers.Authorization = `Bearer ${cfg.apiKey}`;
      if (cfg.model) formData.append("model", cfg.model);
      const presetInfo = VOICE_ASR_PRESETS[cfg.preset];
      if (presetInfo?.language) formData.append("language", presetInfo.language);
    } else {
      url = `${avail.supaUrl.replace(/\/+$/, "")}/functions/v1/transcribe`;
      headers.Authorization = `Bearer ${avail.token}`;
      const supaKey = getSupabaseKey?.() || "";
      if (supaKey) headers.apikey = supaKey;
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
        body: formData,
        signal: ctrl.signal
      });
      const rawText = await res.text();
      if (!res.ok) {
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
      return cleanAsrTranscript(data.text || "");
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("ABORTED");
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
        if (phase === "locked" || phase === "finishing-locked") {
          onAppendTranscript?.(activeTargetView, chunkText, { seq: nextCommitSeq - 1 });
        }
      }
    }
    if (changed && phase !== "locked" && phase !== "finishing-locked") {
      updateCenterModalUi();
    }
  }

  function pumpAsrQueue() {
    while (inFlightCount < 2 && pendingQueue.length > 0) {
      const job = pendingQueue.shift();
      if (!job || job.token !== activeSessionToken) continue;
      inFlightCount += 1;
      updateCurrentUi();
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
            const now = Date.now();
            if (now - shownChunkErrorToastAt > 4000) {
              shownChunkErrorToastAt = now;
              showToast(err.message);
            }
          }
        } finally {
          inFlightCount = Math.max(0, inFlightCount - 1);
          if (job.token === activeSessionToken) {
            updateCurrentUi();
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

  function flushPcmSegment({ force = false } = {}) {
    if (!usingPcmPipeline || !sharedAudioCtx) return false;
    if (!segmentFrames.length) return false;
    const shouldSend = force
      ? (segmentHasSpeech || (segmentTotalMs >= 280 && segmentPeakRms >= 0.0055))
      : (segmentHasSpeech && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS);
    const framesToEncode = segmentFrames;
    const sr = sharedAudioCtx.sampleRate || 48000;
    resetVadSegmentState();
    if (!shouldSend) return false;
    const pcm16 = downsampleFloat32(framesToEncode, sr, TARGET_SAMPLE_RATE);
    if (pcm16.length < TARGET_SAMPLE_RATE * 0.22) return false;
    const wavBlob = encodePcm16ToWavBlob(pcm16, TARGET_SAMPLE_RATE);
    return enqueueAudioForAsr(wavBlob, "wav");
  }

  function processPcmAudioFrame(inputData, sampleRate) {
    pcmFrameCount += 1;
    if (phase !== "holding" && phase !== "canceling" && phase !== "locked") return;
    if (isPaused) return;
    const len = inputData.length;
    if (!len) return;

    let sumSq = 0;
    for (let i = 0; i < len; i += 1) {
      const s = inputData[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / len);
    lastLiveRms = rms;
    if (rms > sessionPeakRms) sessionPeakRms = rms;

    const frameCopy = new Float32Array(len);
    frameCopy.set(inputData);
    const frameMs = (len / (sampleRate || 48000)) * 1000;

    const speechThreshold = Math.max(0.008, noiseFloor * 2.3);
    const continueThreshold = Math.max(0.0055, noiseFloor * 1.6);
    const isSpeech = segmentHasSpeech ? (rms >= continueThreshold) : (rms >= speechThreshold);

    if (!segmentHasSpeech) {
      preRollFrames.push(frameCopy);
      preRollSamples += len;
      const maxPreRollSamples = Math.round(((sampleRate || 48000) * PRE_ROLL_MS) / 1000);
      while (preRollSamples > maxPreRollSamples && preRollFrames.length > 1) {
        const dropped = preRollFrames.shift();
        preRollSamples -= dropped.length;
      }
      if (isSpeech) {
        segmentHasSpeech = true;
        segmentFrames = [...preRollFrames];
        preRollFrames = [];
        preRollSamples = 0;
        segmentTotalMs = (segmentFrames.reduce((n, f) => n + f.length, 0) / (sampleRate || 48000)) * 1000;
        segmentSpeechMs = frameMs;
        segmentSilenceMs = 0;
        segmentDipMs = 0;
        segmentPeakRms = rms;
      } else {
        noiseFloor = noiseFloor * 0.94 + Math.min(rms, 0.02) * 0.06;
      }
      return;
    }

    segmentFrames.push(frameCopy);
    segmentTotalMs += frameMs;
    if (rms > segmentPeakRms) segmentPeakRms = rms;

    if (isSpeech) {
      segmentSpeechMs += frameMs;
      segmentSilenceMs = 0;
      segmentDipMs = 0;
    } else {
      segmentSilenceMs += frameMs;
      segmentDipMs += frameMs;
    }

    if (segmentSilenceMs >= PAUSE_FLUSH_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false });
      return;
    }
    if (segmentTotalMs >= SOFT_MAX_SEGMENT_MS && segmentDipMs >= SOFT_DIP_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false });
      return;
    }
    if (segmentTotalMs >= HARD_MAX_SEGMENT_MS) {
      flushPcmSegment({ force: true });
    }
  }

  function startFallbackMediaRecorder(stream) {
    if (!stream || typeof MediaRecorder === "undefined" || fallbackRecorder) return;
    fallbackFormat = pickRecorderFormat();
    fallbackChunks = [];
    try {
      fallbackRecorder = fallbackFormat?.mimeType
        ? new MediaRecorder(stream, { mimeType: fallbackFormat.mimeType })
        : new MediaRecorder(stream);
    } catch {
      fallbackRecorder = new MediaRecorder(stream);
    }
    fallbackRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) fallbackChunks.push(ev.data);
    };
    try {
      fallbackRecorder.start(250);
    } catch {
      fallbackRecorder = null;
    }
  }

  function startAudioPipeline(stream, myToken) {
    mediaStream = stream;
    usingPcmPipeline = false;
    pcmFrameCount = 0;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
          sharedAudioCtx = new Ctx();
        }
        if (sharedAudioCtx.state === "suspended") {
          void sharedAudioCtx.resume().catch(() => {});
        }
        mediaSourceNode = sharedAudioCtx.createMediaStreamSource(stream);
        analyser = sharedAudioCtx.createAnalyser();
        analyser.fftSize = 128;
        mediaSourceNode.connect(analyser);

        if (typeof sharedAudioCtx.createScriptProcessor === "function") {
          pcmProcessor = sharedAudioCtx.createScriptProcessor(4096, 1, 1);
          silentGainNode = sharedAudioCtx.createGain();
          silentGainNode.gain.value = 0;
          pcmProcessor.onaudioprocess = (ev) => {
            const ch = ev.inputBuffer?.getChannelData?.(0);
            if (ch) processPcmAudioFrame(ch, sharedAudioCtx?.sampleRate || 48000);
          };
          mediaSourceNode.connect(pcmProcessor);
          pcmProcessor.connect(silentGainNode);
          silentGainNode.connect(sharedAudioCtx.destination);
          usingPcmPipeline = true;

          pcmWatchdogTimer = setTimeout(() => {
            pcmWatchdogTimer = 0;
            if (myToken !== activeSessionToken || !mediaStream) return;
            if (pcmFrameCount === 0) {
              usingPcmPipeline = false;
              startFallbackMediaRecorder(mediaStream);
            }
          }, PCM_WATCHDOG_MS);
        }
      }
    } catch {
      usingPcmPipeline = false;
    }

    if (!usingPcmPipeline) {
      startFallbackMediaRecorder(stream);
    }
  }

  async function flushFallbackRecorder() {
    if (!fallbackRecorder) return false;
    const rec = fallbackRecorder;
    const ext = fallbackFormat?.ext || "webm";
    const mime = rec.mimeType || fallbackFormat?.mimeType || "audio/webm";
    const blob = await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(fallbackChunks, { type: mime }));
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
    fallbackChunks = [];
    if (!blob || blob.size < MIN_AUDIO_BYTES) return false;
    return enqueueAudioForAsr(blob, ext);
  }

  function transitionToLockedSheet({ fromSystemCancel = false } = {}) {
    if (phase === "locked" || phase === "idle" || phase === "finishing-center" || phase === "finishing-locked") return;
    releaseActivePointerCapture();
    activeTouchId = null;
    activePointerId = null;
    setButtonTouchDownUi(null, false);
    setButtonPressedUi(false);
    activeButtonEl = null;

    const targetView = activeTargetView;
    const carriedText = sessionTranscript.trim();
    phase = "locked";
    isPaused = false;
    setCenterGestureProgress(0, 0);
    triggerHaptic("longPress");

    // Seamlessly close the center modal WITHOUT stopping mic or aborting in-flight ASR,
    // and open New Note / New Todo sheet carrying all text already recognized so far!
    closeCenterOverlay("lock-handoff");
    activeSheetModalId = targetView === "todos" ? "todo-modal" : "entry-modal";
    const refs = onOpenLockedSheet?.(targetView, { initialText: carriedText }) || {};
    activeSheetModalEl = refs.modalEl || document.getElementById(activeSheetModalId);
    activeSheetDockEl = refs.dockEl || null;
    ensureLockedDockBound(activeSheetDockEl);
    void acquireWakeLock();
    updateLockedDockUi();
    if (fromSystemCancel) {
      showToast("已锁定持续听写，说完可点「完成」或直接保存");
    }
  }

  function togglePauseLocked() {
    if (phase !== "locked") return;
    if (!isPaused) {
      flushPcmSegment({ force: true });
      isPaused = true;
      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((t) => { t.enabled = false; });
      }
      releaseWakeLock();
      updateLockedDockUi();
    } else {
      isPaused = false;
      preRollFrames = [];
      preRollSamples = 0;
      resetVadSegmentState();
      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((t) => { t.enabled = true; });
      }
      if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
        void sharedAudioCtx.resume().catch(() => {});
      }
      void acquireWakeLock();
      updateLockedDockUi();
    }
  }

  async function beginCenterSession(targetView) {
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
    activeSheetModalId = "";
    activeSheetModalEl = null;
    activeSheetDockEl = null;
    phase = "preparing";
    isPaused = false;
    segmentSeq = 0;
    nextCommitSeq = 1;
    inFlightCount = 0;
    totalEnqueuedSegments = 0;
    sessionTranscript = "";
    sessionPeakRms = 0;
    activeSpeakingMsTotal = 0;
    noiseFloor = 0.004;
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
      updateCenterModalUi();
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

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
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

    startAudioPipeline(stream, myToken);
    recordStartedAt = Date.now();
    lastTickAt = recordStartedAt;
    if (phase === "preparing") {
      phase = "holding";
    }
    updateCurrentUi();
    startWaveformLoop();

    timerInterval = setInterval(() => {
      const now = Date.now();
      if (!isPaused && (phase === "holding" || phase === "canceling" || phase === "locked")) {
        activeSpeakingMsTotal += Math.max(0, now - lastTickAt);
      }
      lastTickAt = now;
      if (phase === "holding" || phase === "canceling" || phase === "locked") {
        updateCurrentUi();
      }
    }, 250);
  }

  function cancelCenterSession() {
    const wasActive = phase !== "idle";
    resetAllState({ abortAsr: true, closeCenter: true });
    if (wasActive) showToast("已取消语音输入");
  }

  async function finishCenterSession() {
    if (phase !== "preparing" && phase !== "holding") return;
    const myToken = activeSessionToken;
    const targetView = activeTargetView;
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

    if (elapsedMs < MIN_HOLD_DURATION_MS && totalEnqueuedSegments === 0 && !segmentHasSpeech) {
      resetAllState({ abortAsr: true, closeCenter: true });
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    if (usingPcmPipeline) {
      flushPcmSegment({ force: true });
    } else if (fallbackRecorder) {
      await flushFallbackRecorder();
    }

    stopAudioHardware();
    if (myToken !== activeSessionToken) return;

    const hasPendingWork = inFlightCount > 0 || pendingQueue.length > 0;
    if (hasPendingWork) {
      phase = "finishing-center";
      updateCenterModalUi();
      await waitForAsrIdle(SUBMIT_FLUSH_WAIT_MS);
      if (myToken !== activeSessionToken) return;
    }

    const finalText = sessionTranscript.trim();
    const hadAnySegments = totalEnqueuedSegments > 0;
    resetAllState({ abortAsr: false, closeCenter: true });

    if (finalText) {
      onOpenPrefilledSheet?.(targetView, finalText);
    } else if (!hadAnySegments) {
      showToast("未录到清晰声音，请靠近麦克风重试");
    } else {
      showToast("未识别到清晰语音内容，请再试一次");
    }
  }

  async function finishLockedSession({ keepSheetOpen = true } = {}) {
    if (phase !== "locked") return;
    const myToken = activeSessionToken;
    const targetView = activeTargetView;

    if (usingPcmPipeline) {
      flushPcmSegment({ force: true });
    } else if (fallbackRecorder) {
      await flushFallbackRecorder();
    }

    stopAudioHardware();
    if (myToken !== activeSessionToken) return;

    const hasPendingWork = inFlightCount > 0 || pendingQueue.length > 0;
    if (hasPendingWork) {
      phase = "finishing-locked";
      updateLockedDockUi();
      await waitForAsrIdle(SUBMIT_FLUSH_WAIT_MS);
      if (myToken !== activeSessionToken) return;
    }

    const hadAnyText = Boolean(sessionTranscript.trim());
    const hadAnySegments = totalEnqueuedSegments > 0;
    resetAllState({ abortAsr: false, closeCenter: false });
    if (keepSheetOpen) {
      onFinishLockedSheet?.(targetView, { hasText: hadAnyText, hadSegments: hadAnySegments });
    }
  }

  function stopLockedSessionAndKeepSheet() {
    const targetView = activeTargetView;
    resetAllState({ abortAsr: true, closeCenter: false });
    onFinishLockedSheet?.(targetView, { hasText: true, hadSegments: true });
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

      // Slide UP -> Lock into continuous dictation inside New Note / New Todo sheet!
      if (phase !== "canceling" && upDist >= effectiveUpLockPx && upDist >= Math.max(0, leftDist) * 1.1) {
        transitionToLockedSheet({ fromSystemCancel: false });
        return;
      }

      // Slide LEFT -> Cancel preview
      if ((phase === "holding" || phase === "preparing") && leftDist >= SLIDE_LEFT_CANCEL_PX && leftDist > Math.max(0, upDist) * 1.05) {
        phase = "canceling";
        triggerHaptic("cancel");
        updateCenterModalUi();
      } else if (phase === "canceling" && leftDist <= SLIDE_RIGHT_RESUME_PX) {
        phase = recordStartedAt ? "holding" : "preparing";
        updateCenterModalUi();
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
      if (sharedAudioCtx && sharedAudioCtx.state === "running") {
        try { void sharedAudioCtx.suspend().catch(() => {}); } catch { /* ignore */ }
      }
      if (!isCancelEvent && !movedTooFar && tappedBtn) {
        tappedBtn.click();
      }
      return;
    }

    if (phase === "preparing" || phase === "holding" || phase === "canceling") {
      suppressNextClickUntil = Date.now() + 500;
      if (phase === "canceling") {
        cancelCenterSession();
        return;
      }
      if (isCancelEvent) {
        transitionToLockedSheet({ fromSystemCancel: true });
        return;
      }
      void finishCenterSession();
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
        cancelCenterSession();
        return;
      }
      if (isCancelEvent) {
        transitionToLockedSheet({ fromSystemCancel: true });
        return;
      }
      void finishCenterSession();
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

  document.getElementById("voice-capture-cancel-btn")?.addEventListener("click", () => {
    cancelCenterSession();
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
        void beginCenterSession(view);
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
        void beginCenterSession(view);
      }, LONG_PRESS_MS);
    });
  }

  function shouldSuppressClick() {
    return Date.now() < suppressNextClickUntil || phase !== "idle";
  }

  function isActiveForModal(modalId) {
    return (phase === "locked" || phase === "finishing-locked") && activeSheetModalId === modalId;
  }

  async function finishBeforeSubmit(modalId) {
    if (phase !== "locked" || (modalId && activeSheetModalId !== modalId)) return;
    await finishLockedSession({ keepSheetOpen: false });
  }

  function stopIfActiveForModal(modalId) {
    if ((phase !== "locked" && phase !== "finishing-locked") || (modalId && activeSheetModalId !== modalId)) return;
    resetAllState({ abortAsr: true, closeCenter: false });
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
    tip.textContent = "长按可实时语音输入 · 上滑锁定";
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
    isActiveForModal,
    finishBeforeSubmit,
    stopIfActiveForModal,
    cancel: () => cancelCenterSession()
  };
}
