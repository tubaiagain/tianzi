// Live incremental voice dictation & cloud ASR module (Scheme C · Live Streaming + Slide-Up Lock).
// Uses native touchstart/touchmove/touchend ownership on mobile (preventDefault on touchstart so Android WebView
// never hijacks long-press into pointercancel/auto-lock), gesture-unlocked 16kHz mono PCM WAV + adaptive VAD
// continuous chunked streaming (with automatic MediaRecorder fallback), and pointer events for mouse/stylus.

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
const VOICE_UP_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.5V3.5M4.5 7 8 3.5 11.5 7"/></svg>`;
const VOICE_LEFT_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8H3.5M7 4.5 3.5 8 7 11.5"/></svg>`;
const VOICE_PAUSE_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10" rx="1"/><rect x="9.5" y="3" width="3" height="10" rx="1"/></svg>`;
const VOICE_MIC_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="2" width="5" height="8" rx="2.5"/><path d="M3 8a5 5 0 0 0 10 0M8 13v1.8"/></svg>`;
const VOICE_STOP_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="2"/></svg>`;

function renderDockInnerMarkup() {
  return `
    <div class="voice-dock-hold-view" data-voice-hold-view>
      <div class="voice-dock-hold-top">
        <div class="voice-dock-wave" data-voice-wave aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="voice-dock-status-col">
          <div class="voice-dock-title-row">
            <span class="voice-dock-title" data-voice-title>正在聆听 · 说话即实时上屏</span>
            <span class="voice-dock-timer" data-voice-timer>00:00</span>
          </div>
          <span class="voice-dock-sub" data-voice-sub>松手停止录音 · 保留已识别文字</span>
        </div>
      </div>
      <div class="voice-dock-gestures" data-voice-gestures>
        <span class="voice-dock-cue is-cancel" data-voice-cue-cancel>${VOICE_LEFT_SVG}<span>左滑取消</span></span>
        <span class="voice-dock-cue is-lock" data-voice-cue-lock>${VOICE_UP_SVG}<span>上滑锁定持续听写</span></span>
      </div>
    </div>
    <div class="voice-dock-locked-view" data-voice-locked-view hidden>
      <div class="voice-dock-locked-left">
        <span class="voice-dock-live-dot" data-voice-live-dot aria-hidden="true"></span>
        <div class="voice-dock-wave is-compact" data-voice-wave-compact aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="voice-dock-locked-meta">
          <span class="voice-dock-locked-title" data-voice-locked-title>${VOICE_LOCK_SVG} 持续听写中</span>
          <span class="voice-dock-locked-sub" data-voice-locked-sub>00:00 · 随时继续说</span>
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
  onOpenLiveSheet,
  onAppendTranscript,
  onFinishLiveSheet,
  onCancelLiveSheet,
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
  let activeModalId = ""; // "entry-modal" | "todo-modal"
  let activeModalEl = null;
  let activeDockEl = null;
  let suppressNextClickUntil = 0;
  // idle | preparing | holding | canceling | locked | finishing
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

  // Ordered incremental ASR queue
  let segmentSeq = 0;
  let nextCommitSeq = 1;
  let inFlightCount = 0;
  let totalEnqueuedSegments = 0;
  let totalAppendedChars = 0;
  let pendingQueue = [];
  let completedMap = new Map();
  let activeControllers = new Set();
  let idleWaiters = [];
  let shownChunkErrorToastAt = 0;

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
    } catch { /* optional enhancement */ }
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

  function ensureDockBound(dockEl) {
    if (!dockEl) return;
    if (!dockEl.dataset.voiceDockInit) {
      dockEl.dataset.voiceDockInit = "1";
      dockEl.innerHTML = renderDockInnerMarkup();
      dockEl.addEventListener("click", (event) => {
        const btn = event.target?.closest?.("[data-voice-action]");
        if (!btn) return;
        event.preventDefault();
        event.stopPropagation();
        const act = btn.dataset.voiceAction;
        if (act === "toggle-pause") {
          togglePauseLocked();
        } else if (act === "stop") {
          void finishLiveSession({ keepSheetOpen: true });
        } else if (act === "cancel-finishing") {
          cancelLiveSession({ discardSheet: totalAppendedChars === 0 });
        }
      });
    }
  }

  function setGestureProgress(upRatio = 0, leftRatio = 0) {
    if (!activeDockEl) return;
    activeDockEl.style.setProperty("--voice-up-progress", String(Math.max(0, Math.min(1, upRatio)).toFixed(3)));
    activeDockEl.style.setProperty("--voice-left-progress", String(Math.max(0, Math.min(1, leftRatio)).toFixed(3)));
  }

  function updateDockUi() {
    if (!activeDockEl || !activeModalEl) return;
    const isTodo = activeTargetView === "todos";
    const isHoldingState = phase === "preparing" || phase === "holding" || phase === "canceling";
    const isLockedState = phase === "locked";
    const isFinishingState = phase === "finishing";

    activeModalEl.classList.toggle("is-voice-live", phase !== "idle");
    activeModalEl.classList.toggle("is-voice-holding-mode", isHoldingState);
    activeModalEl.classList.toggle("is-voice-locked-mode", isLockedState);
    activeModalEl.classList.toggle("is-voice-canceling-mode", phase === "canceling");
    activeModalEl.classList.toggle("is-voice-finishing-mode", isFinishingState);

    activeDockEl.hidden = phase === "idle";
    activeDockEl.classList.toggle("is-canceling", phase === "canceling");
    activeDockEl.classList.toggle("is-locked", isLockedState);
    activeDockEl.classList.toggle("is-paused", isLockedState && isPaused);
    activeDockEl.classList.toggle("is-transcribing", inFlightCount > 0 || isFinishingState);

    const holdView = activeDockEl.querySelector("[data-voice-hold-view]");
    const lockedView = activeDockEl.querySelector("[data-voice-locked-view]");
    const finishView = activeDockEl.querySelector("[data-voice-finishing-view]");
    if (holdView) holdView.hidden = !isHoldingState;
    if (lockedView) lockedView.hidden = !isLockedState;
    if (finishView) finishView.hidden = !isFinishingState;

    const elapsedStr = formatElapsed(activeSpeakingMsTotal);

    if (isHoldingState) {
      const title = activeDockEl.querySelector("[data-voice-title]");
      const sub = activeDockEl.querySelector("[data-voice-sub]");
      const timer = activeDockEl.querySelector("[data-voice-timer]");
      if (timer) timer.textContent = elapsedStr;
      if (phase === "canceling") {
        if (title) title.textContent = "松开手指，取消本次录入";
        if (sub) sub.textContent = "向右滑回可继续说话";
      } else if (phase === "preparing") {
        if (title) title.textContent = "正在开启麦克风…";
        if (sub) sub.textContent = "请保持按住，准备开始说话";
      } else if (inFlightCount > 0) {
        if (title) title.textContent = "正在聆听 · 实时识别中…";
        if (sub) sub.textContent = isTodo ? "识别结果将实时填入上方待办与时间" : "前面说的文字会实时显示在上方";
      } else {
        if (title) title.textContent = isTodo ? "正在聆听 · 说说要做什么" : "正在聆听 · 说话即实时上屏";
        if (sub) sub.textContent = "松手停止并确认 · 上滑锁定 · 左滑取消";
      }
    } else if (isLockedState) {
      const lockedTitle = activeDockEl.querySelector("[data-voice-locked-title]");
      const lockedSub = activeDockEl.querySelector("[data-voice-locked-sub]");
      const toggleBtn = activeDockEl.querySelector("[data-voice-action='toggle-pause']");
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
    } else if (isFinishingState) {
      const finishText = activeDockEl.querySelector("[data-voice-finishing-text]");
      if (finishText) {
        finishText.textContent = isTodo ? "正在整理最后一句与时间…" : "正在识别最后一句…";
      }
    }
  }

  function clearSheetVoiceClasses() {
    if (activeModalEl) {
      activeModalEl.classList.remove(
        "is-voice-live",
        "is-voice-holding-mode",
        "is-voice-locked-mode",
        "is-voice-canceling-mode",
        "is-voice-finishing-mode"
      );
    }
    if (activeDockEl) {
      activeDockEl.hidden = true;
      activeDockEl.classList.remove("is-canceling", "is-locked", "is-paused", "is-transcribing");
      activeDockEl.style.removeProperty("--voice-up-progress");
      activeDockEl.style.removeProperty("--voice-left-progress");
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

  function resetAllState({ abortAsr = true } = {}) {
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
    clearSheetVoiceClasses();
    phase = "idle";
    activeTargetView = "";
    activeModalId = "";
    activeModalEl = null;
    activeDockEl = null;
    segmentSeq = 0;
    nextCommitSeq = 1;
    totalEnqueuedSegments = 0;
    totalAppendedChars = 0;
    sessionPeakRms = 0;
    activeSpeakingMsTotal = 0;
  }

  function startWaveformLoop() {
    const tick = () => {
      if (phase === "idle" || phase === "finishing") return;
      if (activeDockEl) {
        const selector = phase === "locked" ? "[data-voice-wave-compact] span" : "[data-voice-wave] span";
        const bars = [...activeDockEl.querySelectorAll(selector)];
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
          const maxExtra = phase === "locked" ? 13 : 20;
          const baseH = phase === "locked" ? 4 : 6;
          const nowPhase = performance.now() * 0.0085;
          bars.forEach((bar, idx) => {
            const ripple = isPaused ? 0.25 : (0.76 + 0.24 * Math.sin(nowPhase + idx * 0.95));
            const h = Math.round(baseH + level * weights[idx % weights.length] * ripple * maxExtra);
            bar.style.height = `${h}px`;
          });
        }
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
    while (completedMap.has(nextCommitSeq)) {
      const chunkText = completedMap.get(nextCommitSeq) || "";
      completedMap.delete(nextCommitSeq);
      nextCommitSeq += 1;
      if (chunkText) {
        totalAppendedChars += chunkText.length;
        onAppendTranscript?.(activeTargetView, chunkText, {
          seq: nextCommitSeq - 1,
          locked: phase === "locked"
        });
      }
    }
  }

  function pumpAsrQueue() {
    while (inFlightCount < 2 && pendingQueue.length > 0) {
      const job = pendingQueue.shift();
      if (!job || job.token !== activeSessionToken) continue;
      inFlightCount += 1;
      updateDockUi();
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
            updateDockUi();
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

    // 1. Natural pause after phrase -> flush immediately for live on-screen display
    if (segmentSilenceMs >= PAUSE_FLUSH_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false });
      return;
    }

    // 2. Long continuous monologue: flush at first brief dip after SOFT_MAX_SEGMENT_MS
    if (segmentTotalMs >= SOFT_MAX_SEGMENT_MS && segmentDipMs >= SOFT_DIP_MS && segmentSpeechMs >= MIN_SPEECH_ACTIVE_MS) {
      flushPcmSegment({ force: false });
      return;
    }

    // 3. Hard cap so nonstop speech still streams onto screen every ~6.5s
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

          // Safety watchdog: if Android WebView keeps AudioContext suspended and yields 0 PCM frames,
          // seamlessly attach MediaRecorder fallback so user's speech is never lost.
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

  function enterLockedMode({ fromSystemCancel = false } = {}) {
    if (phase === "locked" || phase === "idle" || phase === "finishing") return;
    releaseActivePointerCapture();
    activeTouchId = null;
    activePointerId = null;
    setButtonTouchDownUi(null, false);
    setButtonPressedUi(false);
    activeButtonEl = null;
    phase = "locked";
    isPaused = false;
    setGestureProgress(0, 0);
    triggerHaptic("longPress");
    void acquireWakeLock();
    updateDockUi();
    if (fromSystemCancel) {
      showToast("已自动锁定持续听写，说完可点「完成」或直接保存");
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
      updateDockUi();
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
      updateDockUi();
    }
  }

  async function beginLiveSession(targetView) {
    // 1. Native Android runtime permission upfront so first-time prompt never gets stuck in hold state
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

    // 2. Verify ASR is configured before opening live sheet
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

    // 3. Verify recording APIs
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
    activeModalId = targetView === "todos" ? "todo-modal" : "entry-modal";
    phase = "preparing";
    isPaused = false;
    segmentSeq = 0;
    nextCommitSeq = 1;
    inFlightCount = 0;
    totalEnqueuedSegments = 0;
    totalAppendedChars = 0;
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

    const sheetRefs = onOpenLiveSheet?.(targetView) || {};
    activeModalEl = sheetRefs.modalEl || document.getElementById(activeModalId);
    activeDockEl = sheetRefs.dockEl || null;
    ensureDockBound(activeDockEl);
    setGestureProgress(0, 0);
    updateDockUi();

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (err) {
      if (myToken !== activeSessionToken) return;
      const targetToClose = activeTargetView;
      resetAllState({ abortAsr: true });
      onCancelLiveSheet?.(targetToClose);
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
    updateDockUi();
    startWaveformLoop();

    timerInterval = setInterval(() => {
      const now = Date.now();
      if (!isPaused && (phase === "holding" || phase === "canceling" || phase === "locked")) {
        activeSpeakingMsTotal += Math.max(0, now - lastTickAt);
      }
      lastTickAt = now;
      if (phase === "holding" || phase === "canceling" || phase === "locked") {
        updateDockUi();
      }
    }, 250);
  }

  function cancelLiveSession({ discardSheet = true } = {}) {
    const targetView = activeTargetView;
    const hadSession = phase !== "idle";
    resetAllState({ abortAsr: true });
    if (hadSession) {
      if (discardSheet) {
        onCancelLiveSheet?.(targetView);
      } else {
        onFinishLiveSheet?.(targetView, { hasText: true, hadSegments: true });
      }
      showToast("已取消语音输入");
    }
  }

  async function finishLiveSession({ keepSheetOpen = true, isShortRelease = false } = {}) {
    if (phase === "idle") return;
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
      resetAllState({ abortAsr: true });
      onCancelLiveSheet?.(targetView);
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    if (isShortRelease && elapsedMs < MIN_HOLD_DURATION_MS && totalEnqueuedSegments === 0 && !segmentHasSpeech) {
      resetAllState({ abortAsr: true });
      onCancelLiveSheet?.(targetView);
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
      phase = "finishing";
      updateDockUi();
      await waitForAsrIdle(SUBMIT_FLUSH_WAIT_MS);
      if (myToken !== activeSessionToken) return;
    }

    const hadAnyText = totalAppendedChars > 0;
    const hadAnySegments = totalEnqueuedSegments > 0;
    resetAllState({ abortAsr: false });

    if (keepSheetOpen) {
      onFinishLiveSheet?.(targetView, { hasText: hadAnyText, hadSegments: hadAnySegments });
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
      setGestureProgress(
        upDist > 0 ? upDist / effectiveUpLockPx : 0,
        leftDist > 0 ? leftDist / SLIDE_LEFT_CANCEL_PX : 0
      );

      // Slide UP -> Lock into continuous dictation inside the New Note / New Todo sheet!
      if (phase !== "canceling" && upDist >= effectiveUpLockPx && upDist >= Math.max(0, leftDist) * 1.1) {
        enterLockedMode({ fromSystemCancel: false });
        return;
      }

      // Slide LEFT -> Cancel preview
      if ((phase === "holding" || phase === "preparing") && leftDist >= SLIDE_LEFT_CANCEL_PX && leftDist > Math.max(0, upDist) * 1.05) {
        phase = "canceling";
        triggerHaptic("cancel");
        updateDockUi();
      } else if (phase === "canceling" && leftDist <= SLIDE_RIGHT_RESUME_PX) {
        phase = recordStartedAt ? "holding" : "preparing";
        updateDockUi();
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

  // ---- Native Touch Listeners (Primary path on Android WebView & Mobile Browsers) ----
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
      // Because touchstart called preventDefault() to stop Android WebView long-press hijacking,
      // replay a clean short tap directly inside this trusted touchend user gesture.
      if (!isCancelEvent && !movedTooFar && tappedBtn) {
        tappedBtn.click();
      }
      return;
    }

    if (phase === "preparing" || phase === "holding" || phase === "canceling") {
      suppressNextClickUntil = Date.now() + 500;
      if (phase === "canceling") {
        cancelLiveSession({ discardSheet: true });
        return;
      }
      if (isCancelEvent) {
        enterLockedMode({ fromSystemCancel: true });
        return;
      }
      void finishLiveSession({ keepSheetOpen: true, isShortRelease: true });
    } else {
      activeButtonEl = null;
      setButtonPressedUi(false);
    }
  }

  // ---- Non-Touch Pointer Listeners (Desktop Mouse / Stylus) ----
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
        cancelLiveSession({ discardSheet: true });
        return;
      }
      if (isCancelEvent) {
        enterLockedMode({ fromSystemCancel: true });
        return;
      }
      void finishLiveSession({ keepSheetOpen: true, isShortRelease: true });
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

    // Primary touch path for Android WebView / mobile touchscreens:
    // preventDefault() on touchstart stops Android GestureProvider from running GestureLongPress / firing pointercancel.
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
        void beginLiveSession(view);
      }, LONG_PRESS_MS);
    }, { passive: false });

    // Mouse / stylus path (skips touch pointers handled above)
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
        void beginLiveSession(view);
      }, LONG_PRESS_MS);
    });
  }

  function shouldSuppressClick() {
    return Date.now() < suppressNextClickUntil || phase !== "idle";
  }

  function isActiveForModal(modalId) {
    return phase !== "idle" && activeModalId === modalId;
  }

  async function finishBeforeSubmit(modalId) {
    if (phase === "idle" || (modalId && activeModalId !== modalId)) return;
    await finishLiveSession({ keepSheetOpen: false, isShortRelease: false });
  }

  function stopIfActiveForModal(modalId) {
    if (phase === "idle" || (modalId && activeModalId !== modalId)) return;
    resetAllState({ abortAsr: true });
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
    cancel: () => cancelLiveSession({ discardSheet: true })
  };
}
