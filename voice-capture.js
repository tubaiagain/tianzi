// Long-press voice capture & cloud ASR transcription module (Scheme C).
// Records audio locally via MediaRecorder and transcribes via either:
// 1) Authenticated Supabase Edge Function (/functions/v1/transcribe), or
// 2) Device-local direct OpenAI-compatible ASR endpoint (API key kept strictly in localStorage, never synced or exported).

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
const PRE_MOVE_CANCEL_PX = 28;
const SLIDE_UP_CANCEL_PX = 68;
const SLIDE_DOWN_RESUME_PX = 50;
const MIN_DURATION_MS = 450;
const MIN_AUDIO_BYTES = 500;
const MAX_DURATION_MS = 60000;
const TRANSCRIBE_TIMEOUT_MS = 22000;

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
  return String(raw || "")
    .replace(/<\|[^|>]+\|>/g, "")
    .replace(/\r/g, "")
    .trim();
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

export function createVoiceCaptureController({
  getView,
  getSupabaseUrl,
  getSupabaseKey,
  getAccessToken,
  onTranscript,
  onOpenSettings,
  showToast
}) {
  let holdTimer = 0;
  let holdStartX = 0;
  let holdStartY = 0;
  let activePointerId = null;
  let activeButtonEl = null;
  let activeTargetView = "";
  let suppressNextClickUntil = 0;
  let phase = "idle"; // idle | preparing | recording | canceling | transcribing
  let recorder = null;
  let mediaStream = null;
  let audioCtx = null;
  let analyser = null;
  let waveRaf = 0;
  let timerInterval = 0;
  let maxDurationTimer = 0;
  let recordStartedAt = 0;
  let chunks = [];
  let chosenFormat = null;
  let abortController = null;
  let activeSessionToken = 0;
  let holdLocked = false;
  let hintTimer = 0;

  const modalEl = () => document.getElementById("voice-capture-modal");
  const cardEl = () => document.getElementById("voice-capture-card");
  const badgeEl = () => document.getElementById("voice-capture-badge");
  const titleEl = () => document.getElementById("voice-capture-title");
  const subEl = () => document.getElementById("voice-capture-sub");
  const timerEl = () => document.getElementById("voice-capture-timer");
  const waveBars = () => [...document.querySelectorAll("#voice-capture-wave span")];
  const actionsEl = () => document.getElementById("voice-capture-actions");
  const cancelBtnEl = () => document.getElementById("voice-capture-cancel-btn");
  const doneBtnEl = () => document.getElementById("voice-capture-done-btn");

  function setButtonPressedUi(pressed) {
    document.querySelectorAll("[data-bnav-center-add], #mobile-note-add, #mobile-todo-add").forEach((el) => {
      el.classList.toggle("is-voice-holding", Boolean(pressed && el === activeButtonEl));
    });
  }

  function updateOverlayUi() {
    const card = cardEl();
    if (!card) return;
    const isTodo = activeTargetView === "todos";
    card.classList.toggle("is-canceling", phase === "canceling");
    card.classList.toggle("is-transcribing", phase === "transcribing");

    const badge = badgeEl();
    if (badge) badge.textContent = isTodo ? "待办 · 语音录入" : "小记 · 语音录入";

    const title = titleEl();
    const sub = subEl();
    if (phase === "canceling") {
      if (title) title.textContent = "松开手指，取消本次录入";
      if (sub) sub.textContent = "向下滑回可继续说话";
    } else if (phase === "transcribing") {
      if (title) title.textContent = "正在识别语音…";
      if (sub) sub.textContent = isTodo ? "完成后将自动填入新建待办与时间" : "完成后将自动填入新建小记";
    } else if (holdLocked) {
      if (title) title.textContent = "正在聆听 · 已锁定免按录音";
      if (sub) sub.textContent = isTodo ? "可顺口说时间，说完点击「说完，转文字」" : "可松手继续说话，说完点击「说完，转文字」";
    } else {
      if (title) title.textContent = isTodo ? "正在聆听 · 说说要做什么" : "正在聆听 · 说说此刻的想法";
      if (sub) sub.textContent = isTodo ? "松手转文字 · 上滑取消（可顺口说时间）" : "松手转文字 · 上滑取消";
    }

    const actions = actionsEl();
    const cancelBtn = cancelBtnEl();
    const doneBtn = doneBtnEl();
    const showLockedControls = holdLocked && (phase === "preparing" || phase === "recording");
    const showTranscribingCancel = phase === "transcribing";
    if (actions) actions.hidden = !(showLockedControls || showTranscribingCancel);
    if (cancelBtn) {
      cancelBtn.hidden = !(showLockedControls || showTranscribingCancel);
      cancelBtn.textContent = showTranscribingCancel ? "取消识别" : "取消";
    }
    if (doneBtn) {
      doneBtn.hidden = !showLockedControls;
    }
  }

  function stopAudioHardware() {
    if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = 0; }
    if (timerInterval) { clearInterval(timerInterval); timerInterval = 0; }
    if (maxDurationTimer) { clearTimeout(maxDurationTimer); maxDurationTimer = 0; }
    if (audioCtx) {
      try { void audioCtx.close(); } catch { /* ignore */ }
      audioCtx = null;
      analyser = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      mediaStream = null;
    }
    recorder = null;
  }

  function closeOverlay(reason = "done") {
    const el = modalEl();
    if (el && !el.hidden) {
      OverlayStore.popModal("voice-capture-modal", reason, { skipOnClose: true });
    }
  }

  function releaseActivePointerCapture() {
    try {
      if (activeButtonEl && activePointerId !== null && activeButtonEl.hasPointerCapture?.(activePointerId)) {
        activeButtonEl.releasePointerCapture(activePointerId);
      }
    } catch { /* ignore */ }
  }

  function resetAll(reason = "reset") {
    activeSessionToken += 1;
    clearTimeout(holdTimer);
    holdTimer = 0;
    holdLocked = false;
    releaseActivePointerCapture();
    activePointerId = null;
    setButtonPressedUi(false);
    activeButtonEl = null;
    if (abortController) {
      try { abortController.abort(); } catch { /* ignore */ }
      abortController = null;
    }
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stop();
      } catch { /* ignore */ }
    }
    stopAudioHardware();
    chunks = [];
    phase = "idle";
    closeOverlay(reason);
  }

  function startWaveformLoop() {
    const bars = waveBars();
    if (!bars.length || !analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const weights = [0.52, 0.78, 0.96, 1.0, 0.92, 0.74, 0.48];
    const tick = () => {
      if (phase !== "recording" && phase !== "canceling") return;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const level = Math.min(1, Math.max(0.08, rms * 4.4));
      const nowPhase = performance.now() * 0.008;
      bars.forEach((bar, idx) => {
        const ripple = 0.78 + 0.22 * Math.sin(nowPhase + idx * 0.9);
        const h = Math.round(7 + level * weights[idx % weights.length] * ripple * 28);
        bar.style.height = `${h}px`;
      });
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
    if (!avail.ok) {
      throw new Error(avail.reason);
    }
    const { cfg } = avail;
    const filename = `voice.${ext || "webm"}`;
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

    abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      try { abortController?.abort(); } catch { /* ignore */ }
    }, TRANSCRIBE_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: formData,
        signal: abortController.signal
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
        throw new Error("语音识别已超时或取消，请重试");
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      abortController = null;
    }
  }

  async function beginRecordingSession(targetView) {
    // 1. Check native Android runtime permission upfront so first-time permission prompt never gets stuck in hold state
    try {
      if (window.TianziAndroid?.hasMicPermission && !window.TianziAndroid.hasMicPermission()) {
        window.TianziAndroid.requestMicPermission?.();
        setButtonPressedUi(false);
        activeButtonEl = null;
        activePointerId = null;
        showToast("请在系统弹窗允许麦克风权限，允许后再次长按即可说话");
        return;
      }
    } catch { /* ignore */ }

    // 2. Verify ASR is configured before asking user to speak
    const avail = checkAsrAvailability();
    if (!avail.ok) {
      setButtonPressedUi(false);
      activeButtonEl = null;
      activePointerId = null;
      showToast(avail.reason);
      if (avail.openSettings) onOpenSettings?.();
      return;
    }

    // 3. Verify browser recording APIs
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setButtonPressedUi(false);
      activeButtonEl = null;
      activePointerId = null;
      showToast("当前环境不支持麦克风录音，请更新安卓安装包或在 HTTPS 环境下使用");
      return;
    }

    const myToken = ++activeSessionToken;
    activeTargetView = targetView;
    holdLocked = false;
    phase = "preparing";
    chosenFormat = pickRecorderFormat();
    chunks = [];
    triggerHaptic("longPress");
    markVoiceHintSeen();
    try {
      if (activeButtonEl && activePointerId !== null) {
        activeButtonEl.setPointerCapture?.(activePointerId);
      }
    } catch { /* ignore */ }

    const modal = modalEl();
    if (modal) {
      const tEl = timerEl();
      if (tEl) tEl.textContent = "00:00";
      updateOverlayUi();
      OverlayStore.pushModal({
        id: "voice-capture-modal",
        type: "dialog",
        level: "L3",
        el: modal,
        backdrop: true,
        closeOnBackdrop: false,
        backdropClass: "is-sheet-backdrop",
        exitDurationMs: 180,
        backdropExitMs: 160,
        onClose: () => {
          resetAll("escape");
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
      resetAll("mic-denied");
      const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      showToast(denied ? "未获得麦克风权限，请在系统设置中允许录音后重试" : `无法打开麦克风：${err?.message || "请重试"}`);
      return;
    }

    if (myToken !== activeSessionToken) {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      return;
    }

    mediaStream = stream;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
      }
    } catch { /* waveform is optional */ }

    try {
      recorder = chosenFormat?.mimeType
        ? new MediaRecorder(stream, { mimeType: chosenFormat.mimeType })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recordStartedAt = Date.now();
    phase = "recording";
    updateOverlayUi();
    startWaveformLoop();

    timerInterval = setInterval(() => {
      const elapsed = Date.now() - recordStartedAt;
      const tEl = timerEl();
      if (tEl) tEl.textContent = formatElapsed(elapsed);
      if (elapsed >= MAX_DURATION_MS - 10000 && phase === "recording") {
        const left = Math.max(1, Math.ceil((MAX_DURATION_MS - elapsed) / 1000));
        const sub = subEl();
        if (sub) {
          sub.textContent = holdLocked
            ? `还可继续说 ${left} 秒 · 点击「说完，转文字」`
            : `还可继续说 ${left} 秒 · 松手转文字`;
        }
      }
    }, 200);

    maxDurationTimer = setTimeout(() => {
      if (myToken === activeSessionToken && (phase === "recording" || phase === "canceling")) {
        void finishRecordingSession(false);
      }
    }, MAX_DURATION_MS);

    try {
      recorder.start(250);
    } catch (err) {
      resetAll("start-failed");
      showToast(`录音启动失败：${err?.message || "请重试"}`);
    }
  }

  async function finishRecordingSession(canceled) {
    const myToken = activeSessionToken;
    releaseActivePointerCapture();
    setButtonPressedUi(false);
    activeButtonEl = null;
    activePointerId = null;

    if (canceled) {
      resetAll("canceled");
      showToast("已取消语音输入");
      return;
    }

    if (phase === "preparing") {
      resetAll("too-short");
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    if (phase !== "recording" && phase !== "canceling") return;
    const elapsedMs = Date.now() - recordStartedAt;
    const activeRec = recorder;
    const formatExt = chosenFormat?.ext || "webm";
    const targetView = activeTargetView;

    if (!activeRec || elapsedMs < MIN_DURATION_MS) {
      resetAll("too-short");
      showToast("说话时间太短，请长按后再开口");
      return;
    }

    const blob = await new Promise((resolve) => {
      let settled = false;
      const finalize = () => {
        if (settled) return;
        settled = true;
        const mime = activeRec.mimeType || chosenFormat?.mimeType || "audio/webm";
        resolve(new Blob(chunks, { type: mime }));
      };
      activeRec.onstop = finalize;
      activeRec.onerror = finalize;
      try {
        if (activeRec.state !== "inactive") activeRec.stop();
        else finalize();
      } catch {
        finalize();
      }
      setTimeout(finalize, 600);
    });

    stopAudioHardware();
    if (myToken !== activeSessionToken) return;

    if (!blob || blob.size < MIN_AUDIO_BYTES) {
      resetAll("empty");
      showToast("未录到有效声音，请重试");
      return;
    }

    phase = "transcribing";
    updateOverlayUi();

    try {
      const text = await transcribeAudioBlob(blob, formatExt);
      if (myToken !== activeSessionToken) return;
      resetAll("success");
      if (!text) {
        showToast("未识别到清晰语音内容，请再试一次");
        return;
      }
      onTranscript?.(targetView, text);
    } catch (err) {
      if (myToken !== activeSessionToken) return;
      resetAll("error");
      showToast(err?.message || "语音识别失败，请重试");
    }
  }

  function onGlobalPointerMove(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    const dx = event.clientX - holdStartX;
    const dy = event.clientY - holdStartY;
    if (holdTimer) {
      if (Math.hypot(dx, dy) > PRE_MOVE_CANCEL_PX) {
        clearTimeout(holdTimer);
        holdTimer = 0;
        activePointerId = null;
        activeButtonEl = null;
      }
      return;
    }
    if (phase === "recording" || phase === "canceling") {
      const upDist = holdStartY - event.clientY;
      if (phase === "recording" && upDist >= SLIDE_UP_CANCEL_PX) {
        phase = "canceling";
        triggerHaptic("cancel");
        updateOverlayUi();
      } else if (phase === "canceling" && upDist <= SLIDE_DOWN_RESUME_PX) {
        phase = "recording";
        updateOverlayUi();
      }
    }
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
    if (phase === "preparing" || phase === "recording" || phase === "canceling") {
      suppressNextClickUntil = Date.now() + 450;
      if (isCancelEvent && phase !== "canceling") {
        // Android WebView / 定制 ROM 长按时可能自动派发 pointercancel：
        // 不丢弃用户录音，自动转为免按锁定态，由用户说完点「说完，转文字」或「取消」。
        releaseActivePointerCapture();
        holdLocked = true;
        activePointerId = null;
        setButtonPressedUi(false);
        activeButtonEl = null;
        updateOverlayUi();
        return;
      }
      void finishRecordingSession(phase === "canceling");
    } else {
      activePointerId = null;
      activeButtonEl = null;
      setButtonPressedUi(false);
    }
  }

  function onGlobalTouchMove(event) {
    if (activePointerId !== null && (phase === "preparing" || phase === "recording" || phase === "canceling")) {
      if (event.cancelable) event.preventDefault();
    }
  }

  function onGlobalContextMenu(event) {
    if (activePointerId !== null || phase === "preparing" || phase === "recording" || phase === "canceling") {
      event.preventDefault();
    }
  }

  window.addEventListener("pointermove", onGlobalPointerMove, { passive: true });
  window.addEventListener("pointerup", onGlobalPointerUpOrCancel, { passive: true });
  window.addEventListener("pointercancel", onGlobalPointerUpOrCancel, { passive: true });
  window.addEventListener("touchmove", onGlobalTouchMove, { passive: false });
  window.addEventListener("contextmenu", onGlobalContextMenu);

  window.__tzNativeMicPermission = (granted) => {
    showToast(granted ? "麦克风已授权，长按「+」即可语音输入" : "未获得麦克风权限，可在系统设置中开启");
  };

  document.getElementById("voice-capture-cancel-btn")?.addEventListener("click", () => {
    const wasTranscribing = phase === "transcribing";
    resetAll("user-cancel");
    showToast(wasTranscribing ? "已取消语音识别" : "已取消语音输入");
  });

  document.getElementById("voice-capture-done-btn")?.addEventListener("click", () => {
    if (phase === "recording") {
      holdLocked = false;
      void finishRecordingSession(false);
    } else if (phase === "preparing") {
      showToast("正在开启麦克风，请稍候…");
    }
  });

  function attachLongPress(buttonEl) {
    if (!buttonEl || buttonEl.dataset.voiceLpBound === "1") return;
    buttonEl.dataset.voiceLpBound = "1";
    buttonEl.addEventListener("contextmenu", (event) => {
      const view = getView?.();
      if (view === "notes" || view === "todos") {
        event.preventDefault();
      }
    });
    buttonEl.addEventListener("pointerdown", (event) => {
      if (event.button && event.button !== 0) return;
      const view = getView?.();
      if (view !== "notes" && view !== "todos") return;
      if (phase !== "idle") return;
      clearTimeout(holdTimer);
      activePointerId = event.pointerId;
      activeButtonEl = buttonEl;
      holdStartX = event.clientX;
      holdStartY = event.clientY;
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        suppressNextClickUntil = Date.now() + 800;
        setButtonPressedUi(true);
        void beginRecordingSession(view);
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
    tip.textContent = "长按可语音输入";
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
    cancel: () => resetAll("manual")
  };
}
