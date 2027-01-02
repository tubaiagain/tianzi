// Global OverlayStore: unified single-instance activePopover + modalStack,
// top-level Portal mounting, strict z-index tier locking, and automatic dismissal
// on scroll, outside pointerdown, Escape, and popstate.

export const OVERLAY_Z = Object.freeze({
  POPOVER: 200,        // L2 Popover
  MODAL_BACKDROP: 290, // L3 遮罩
  MODAL: 300,          // L3 弹窗 / 抽屉 / Bottom Sheet
  CONFIRM: 400,        // L4 确认框
  TOAST: 500           // L5 Toast
});

const L4_CONFIRM_IDS = new Set([
  "app-confirm-modal",
  "note-action-modal",
  "kb-trash-action-modal",
  "device-rename-modal"
]);

const PORTAL_MODAL_IDS = [
  "entry-modal",
  "novel-dialog",
  "todo-modal",
  "todo-tag-manager-modal",
  "todo-trash-modal",
  "tag-manager-modal",
  "note-date-sheet-modal",
  "custom-slot-sheet-modal",
  "auth-modal",
  "password-modal",
  "note-history-modal",
  "note-action-modal",
  "note-trash-modal",
  "note-trash-preview-modal",
  "note-source-preview-modal",
  "note-kb-link-modal",
  "daily-sheet-modal",
  "voice-capture-modal",
  "settings-modal",
  "kb-create-modal",
  "kb-group-modal",
  "kb-trash-modal",
  "kb-trash-action-modal",
  "kb-cmd-modal",
  "device-rename-modal",
  "app-confirm-modal"
];

let portalNodes = null;
let activePopover = null;
const modalStack = [];
const passiveTooltips = new Set();
const listeners = new Set();
let globalListenersBound = false;
let backdropPointerDownTarget = null;
let onHistorySyncHook = null;
const closingTimers = new WeakMap();
const closingCleanups = new WeakMap();

function clearClosingState(el) {
  if (!el) return;
  const timer = closingTimers.get(el);
  if (timer) {
    clearTimeout(timer);
    closingTimers.delete(el);
  }
  const cleanup = closingCleanups.get(el);
  if (cleanup) {
    closingCleanups.delete(el);
    try { cleanup(); } catch { /* ignore */ }
  }
  el.classList.remove("is-closing");
}

function scheduleHideWithExit(el, durationMs, onDone = null) {
  if (!el) return;
  clearClosingState(el);
  if (!durationMs || durationMs <= 0) {
    el.classList.remove("is-open");
    el.hidden = true;
    onDone?.();
    return;
  }
  el.classList.remove("is-open");
  el.classList.add("is-closing");
  const timer = setTimeout(() => {
    closingTimers.delete(el);
    el.classList.remove("is-closing");
    el.hidden = true;
    onDone?.();
  }, durationMs);
  closingTimers.set(el, timer);
}

function notify() {
  const snapshot = getOverlayState();
  listeners.forEach((fn) => {
    try { fn(snapshot); } catch { /* ignore subscriber error */ }
  });
  try { onHistorySyncHook?.(snapshot); } catch { /* ignore */ }
}

export function ensureOverlayPortal() {
  if (portalNodes && portalNodes.root.isConnected) return portalNodes;
  let root = document.getElementById("overlay-portal");
  if (!root) {
    root = document.createElement("div");
    root.id = "overlay-portal";
    root.className = "overlay-portal";
    document.body.appendChild(root);
  }
  const getOrCreate = (id, className, hidden = false) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      el.className = className;
      if (hidden) el.hidden = true;
      root.appendChild(el);
    } else if (el.parentElement !== root) {
      root.appendChild(el);
    }
    return el;
  };

  // DOM order strictly mirrors visual stacking:
  // L2 popover (200) -> L3 backdrop (290) -> L3 modal (300) -> L3 in-modal popover (300) -> L4 confirm (400) -> L5 toast (500)
  const popoverRoot = getOrCreate("overlay-popover-root", "overlay-layer overlay-layer-popover");
  const backdrop = getOrCreate("overlay-backdrop", "overlay-backdrop", true);
  const modalRoot = getOrCreate("overlay-modal-root", "overlay-layer overlay-layer-modal");
  const modalPopoverRoot = getOrCreate("overlay-modal-popover-root", "overlay-layer overlay-layer-modal-popover");
  const confirmRoot = getOrCreate("overlay-confirm-root", "overlay-layer overlay-layer-confirm");
  const toastRoot = getOrCreate("overlay-toast-root", "overlay-layer overlay-layer-toast");

  portalNodes = { root, popoverRoot, backdrop, modalRoot, modalPopoverRoot, confirmRoot, toastRoot };
  return portalNodes;
}

export function getModalLevel(id) {
  return L4_CONFIRM_IDS.has(id) ? "L4" : "L3";
}

export function portalizeStaticOverlays() {
  const portal = ensureOverlayPortal();
  PORTAL_MODAL_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isConfirm = L4_CONFIRM_IDS.has(id);
    el.classList.toggle("is-confirm-layer", isConfirm);
    const targetParent = isConfirm ? portal.confirmRoot : portal.modalRoot;
    if (el.parentElement !== targetParent) {
      targetParent.appendChild(el);
    }
  });
  const toast = document.getElementById("toast");
  if (toast && toast.parentElement !== portal.toastRoot) {
    portal.toastRoot.appendChild(toast);
  }
  const createIconPop = document.getElementById("kb-create-icon-popover");
  if (createIconPop && createIconPop.parentElement !== portal.modalPopoverRoot) {
    portal.modalPopoverRoot.appendChild(createIconPop);
  }
  const topbarMenu = document.getElementById("mobile-topbar-menu");
  if (topbarMenu && topbarMenu.parentElement !== portal.popoverRoot) {
    portal.popoverRoot.appendChild(topbarMenu);
  }
  initGlobalListeners();
}

export function portalizeTooltip(el) {
  if (!el) return null;
  const portal = ensureOverlayPortal();
  if (el.parentElement !== portal.popoverRoot) {
    portal.popoverRoot.appendChild(el);
  }
  el.classList.add("overlay-tooltip-portal");
  passiveTooltips.add(el);
  return el;
}

export function hideAllPassiveTooltips() {
  passiveTooltips.forEach((el) => {
    if (el?.isConnected) {
      el.hidden = true;
    } else {
      passiveTooltips.delete(el);
    }
  });
}

export function positionPopoverElement(el, anchorEl, {
  placement = "bottom-start",
  offset = 6,
  margin = 8,
  point = null
} = {}) {
  if (!el) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = el.getBoundingClientRect();
  const w = rect.width || el.offsetWidth || 180;
  const h = rect.height || el.offsetHeight || 40;

  let left = margin;
  let top = margin;

  if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
    left = point.x;
    top = point.y;
    if (left + w > vw - margin) left = Math.max(margin, vw - w - margin);
    if (top + h > vh - margin) top = Math.max(margin, point.y - h);
  } else if (anchorEl && anchorEl.isConnected) {
    const a = anchorEl.getBoundingClientRect();
    const isEnd = placement.endsWith("-end");
    const isCenter = placement.endsWith("-center");
    const preferTop = placement.startsWith("top");

    if (isEnd) {
      left = a.right - w;
    } else if (isCenter) {
      left = a.left + (a.width - w) / 2;
    } else {
      left = a.left;
    }

    if (preferTop) {
      top = a.top - h - offset;
      if (top < margin && a.bottom + offset + h <= vh - margin) {
        top = a.bottom + offset;
      }
    } else {
      top = a.bottom + offset;
      if (top + h > vh - margin && a.top - offset - h >= margin) {
        top = a.top - h - offset;
      }
    }
  } else {
    left = Math.round((vw - w) / 2);
    top = Math.round((vh - h) / 2);
  }

  left = Math.max(margin, Math.min(vw - w - margin, left));
  top = Math.max(margin, Math.min(vh - h - margin, top));

  el.style.position = "fixed";
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.right = "auto";
  el.style.bottom = "auto";
}

function detectOwnerModalId(anchorEl, explicitOwnerModalId) {
  if (explicitOwnerModalId !== undefined) return explicitOwnerModalId || null;
  const modalEl = anchorEl?.closest?.(".modal-backdrop[id]");
  if (modalEl && modalStack.some((m) => m.id === modalEl.id)) {
    return modalEl.id;
  }
  return null;
}

function mountPopoverIntoPortal(entry) {
  const portal = ensureOverlayPortal();
  const inModal = Boolean(entry.ownerModalId && modalStack.some((m) => m.id === entry.ownerModalId));
  const targetContainer = inModal ? portal.modalPopoverRoot : portal.popoverRoot;
  if (entry.el.parentElement !== targetContainer) {
    targetContainer.appendChild(entry.el);
  }
  entry.el.classList.add("overlay-popover-portal");
  entry.el.classList.toggle("is-in-modal", inModal);
  entry.el.hidden = false;
}

export function openPopover(options) {
  if (!options || !options.el) return null;
  initGlobalListeners();
  const id = String(options.id || `popover-${Date.now()}`);
  const isUpdatingSame = Boolean(options.updateIfSame && activePopover && activePopover.id === id);

  if (activePopover && !isUpdatingSame) {
    closePopover("replace");
  }
  hideAllPassiveTooltips();

  const el = options.el;
  const anchorEl = options.anchorEl || null;
  const ownerModalId = detectOwnerModalId(anchorEl, options.ownerModalId);
  const restoreParent = isUpdatingSame
    ? activePopover.restoreParent
    : (options.restoreOnClose ? el.parentNode : null);
  const restoreNextSibling = isUpdatingSame
    ? activePopover.restoreNextSibling
    : (options.restoreOnClose ? el.nextSibling : null);

  const entry = {
    id,
    type: options.type || "popover",
    el,
    anchorEl,
    ownerModalId,
    placement: options.placement || null,
    offset: options.offset ?? 6,
    margin: options.margin ?? 8,
    point: options.point || null,
    positionFn: typeof options.positionFn === "function" ? options.positionFn : null,
    ignoreSelectors: Array.isArray(options.ignoreSelectors) ? options.ignoreSelectors : [],
    containsTarget: typeof options.containsTarget === "function" ? options.containsTarget : null,
    closeOnScroll: options.closeOnScroll !== false,
    closeOnPointerDown: options.closeOnPointerDown !== false,
    removeOnClose: Boolean(options.removeOnClose),
    restoreOnClose: Boolean(options.restoreOnClose),
    restoreParent,
    restoreNextSibling,
    onClose: typeof options.onClose === "function" ? options.onClose : null
  };

  activePopover = entry;
  mountPopoverIntoPortal(entry);

  if (entry.positionFn) {
    entry.positionFn(entry.el, entry.anchorEl);
  } else if (entry.placement || entry.point) {
    positionPopoverElement(entry.el, entry.anchorEl, {
      placement: entry.placement || "bottom-start",
      offset: entry.offset,
      margin: entry.margin,
      point: entry.point
    });
  }

  if (anchorEl && anchorEl.hasAttribute?.("aria-expanded")) {
    anchorEl.setAttribute("aria-expanded", "true");
  }

  if (!isUpdatingSame) notify();
  return entry;
}

export function repositionActivePopover() {
  if (!activePopover || !activePopover.el?.isConnected) return;
  if (activePopover.positionFn) {
    activePopover.positionFn(activePopover.el, activePopover.anchorEl);
  } else if (activePopover.placement || activePopover.point) {
    positionPopoverElement(activePopover.el, activePopover.anchorEl, {
      placement: activePopover.placement || "bottom-start",
      offset: activePopover.offset,
      margin: activePopover.margin,
      point: activePopover.point
    });
  }
}

export function closePopover(reason = "manual") {
  if (!activePopover) return false;
  const prev = activePopover;
  activePopover = null;

  if (prev.anchorEl?.isConnected && prev.anchorEl.hasAttribute?.("aria-expanded")) {
    prev.anchorEl.setAttribute("aria-expanded", "false");
  }

  if (prev.el) {
    prev.el.classList.remove("overlay-popover-portal", "is-in-modal");
    if (prev.removeOnClose) {
      prev.el.remove();
    } else {
      prev.el.hidden = true;
      if (prev.restoreOnClose) {
        if (prev.restoreParent && prev.restoreParent.isConnected) {
          if (prev.restoreNextSibling && prev.restoreNextSibling.parentNode === prev.restoreParent) {
            prev.restoreParent.insertBefore(prev.el, prev.restoreNextSibling);
          } else {
            prev.restoreParent.appendChild(prev.el);
          }
        } else {
          // Parent was re-rendered away; discard orphaned node instead of leaking in portal
          prev.el.remove();
        }
      }
    }
  }

  try { prev.onClose?.(reason); } catch { /* ignore */ }
  notify();
  return true;
}

export function closePopoverIf(idOrPrefix, reason = "manual") {
  if (!activePopover) return false;
  if (activePopover.id === idOrPrefix || activePopover.type === idOrPrefix) {
    return closePopover(reason);
  }
  return false;
}

export function togglePopover(id, openFactory) {
  if (activePopover && activePopover.id === id) {
    closePopover("toggle");
    return false;
  }
  openFactory?.();
  return Boolean(activePopover && activePopover.id === id);
}

export function isPopoverOpen(id = "") {
  if (!activePopover) return false;
  if (!id) return true;
  return activePopover.id === id || activePopover.type === id;
}

export function pruneDisconnectedPopover() {
  if (!activePopover) return;
  if (activePopover.anchorEl && !activePopover.anchorEl.isConnected) {
    closePopover("anchor-disconnected");
  }
}

function syncModalDomLayers({ backdropExitMs = 0 } = {}) {
  const portal = ensureOverlayPortal();
  const l3Modals = modalStack.filter((m) => m.level === "L3");
  const l4Modals = modalStack.filter((m) => m.level === "L4");

  const needsL3Backdrop = l3Modals.some((m) => m.backdrop !== false);
  const topL3 = l3Modals.length ? l3Modals[l3Modals.length - 1] : null;
  if (needsL3Backdrop) {
    const wasHidden = portal.backdrop.hidden || portal.backdrop.classList.contains("is-closing");
    clearClosingState(portal.backdrop);
    portal.backdrop.classList.toggle("is-sheet-backdrop", Boolean(topL3?.backdropClass && topL3.backdropClass.includes("is-sheet-backdrop")));
    portal.backdrop.classList.toggle("is-blur-sheet", Boolean(topL3?.backdropClass && topL3.backdropClass.includes("is-blur-sheet")));
    portal.backdrop.hidden = false;
    if (topL3?.backdropClass && topL3.backdropClass.includes("is-sheet-backdrop")) {
      if (wasHidden) {
        portal.backdrop.classList.remove("is-open");
        void portal.backdrop.offsetWidth;
      }
      portal.backdrop.classList.add("is-open");
    } else {
      portal.backdrop.classList.remove("is-open");
    }
  } else if (portal.backdrop.classList.contains("is-sheet-backdrop") && backdropExitMs > 0 && !portal.backdrop.hidden) {
    scheduleHideWithExit(portal.backdrop, backdropExitMs, () => {
      if (!modalStack.some((m) => m.level === "L3" && m.backdrop !== false)) {
        portal.backdrop.classList.remove("is-sheet-backdrop", "is-blur-sheet");
      }
    });
  } else {
    clearClosingState(portal.backdrop);
    portal.backdrop.classList.remove("is-open", "is-sheet-backdrop", "is-blur-sheet");
    portal.backdrop.hidden = true;
  }

  l3Modals.forEach((m, index) => {
    if (!m.el) return;
    if (m.el.classList.contains("modal-backdrop")) {
      const wasHidden = m.el.hidden || m.el.classList.contains("is-closing");
      clearClosingState(m.el);
      portal.modalRoot.appendChild(m.el);
      m.el.classList.remove("is-confirm-layer");
      m.el.classList.toggle("is-stacked-backdrop", index > 0);
      m.el.hidden = false;
      if (m.exitDurationMs > 0) {
        if (wasHidden) {
          m.el.classList.remove("is-open");
          void m.el.offsetWidth;
        }
        m.el.classList.add("is-open");
      }
    }
  });

  l4Modals.forEach((m) => {
    if (!m.el) return;
    if (m.el.classList.contains("modal-backdrop")) {
      const wasHidden = m.el.hidden || m.el.classList.contains("is-closing");
      clearClosingState(m.el);
      portal.confirmRoot.appendChild(m.el);
      m.el.classList.add("is-confirm-layer");
      m.el.classList.remove("is-stacked-backdrop");
      m.el.hidden = false;
      if (m.exitDurationMs > 0) {
        if (wasHidden) {
          m.el.classList.remove("is-open");
          void m.el.offsetWidth;
        }
        m.el.classList.add("is-open");
      }
    }
  });
}

export function pushModal({
  id,
  type = "dialog",
  level = "",
  el = null,
  backdrop = true,
  closeOnBackdrop = true,
  backdropClass = "",
  exitDurationMs = 0,
  backdropExitMs = 0,
  onExit = null,
  onClose = null
} = {}) {
  if (!id) return null;
  initGlobalListeners();

  // Cascade rule: pushing any modal/sheet/drawer MUST reset activePopover to null
  closePopover("modal-push");
  hideAllPassiveTooltips();

  const resolvedLevel = level || getModalLevel(id);
  const resolvedEl = el || document.getElementById(id) || null;
  const existingIdx = modalStack.findIndex((m) => m.id === id);
  const entry = {
    id,
    type,
    level: resolvedLevel,
    el: resolvedEl,
    backdrop,
    closeOnBackdrop,
    backdropClass,
    exitDurationMs,
    backdropExitMs,
    onExit: typeof onExit === "function" ? onExit : null,
    onClose: typeof onClose === "function" ? onClose : null
  };

  if (existingIdx >= 0) {
    modalStack.splice(existingIdx, 1);
  }
  modalStack.push(entry);
  syncModalDomLayers();
  notify();
  return entry;
}

export function popModal(id = "", reason = "manual", { skipOnClose = false } = {}) {
  if (!modalStack.length) {
    // Safety fallback if DOM modal was somehow visible outside stack
    if (id) {
      const fallbackEl = document.getElementById(id);
      if (fallbackEl && fallbackEl.classList.contains("modal-backdrop")) {
        fallbackEl.hidden = true;
      }
    }
    return false;
  }

  const idx = id ? modalStack.findIndex((m) => m.id === id) : modalStack.length - 1;
  if (idx < 0) return false;

  const [entry] = modalStack.splice(idx, 1);

  // If activePopover belongs to the modal being closed, clear it too
  if (activePopover && activePopover.ownerModalId === entry.id) {
    closePopover("owner-modal-close");
  }

  if (entry.el && entry.el.classList.contains("modal-backdrop")) {
    entry.el.classList.remove("is-stacked-backdrop");
    let handledCustomExit = false;
    if (entry.onExit) {
      clearClosingState(entry.el);
      entry.el.classList.remove("is-open");
      entry.el.classList.add("is-closing");
      let finalized = false;
      const finalize = () => {
        if (finalized) return;
        finalized = true;
        closingCleanups.delete(entry.el);
        entry.el.classList.remove("is-closing");
        entry.el.hidden = true;
      };
      const cancel = entry.onExit(entry.el, finalize, reason);
      if (cancel) {
        handledCustomExit = true;
        if (typeof cancel === "function") {
          closingCleanups.set(entry.el, () => {
            finalized = true;
            cancel();
          });
        }
      } else {
        entry.el.classList.remove("is-closing");
      }
    }
    if (!handledCustomExit) {
      if (entry.exitDurationMs > 0) {
        scheduleHideWithExit(entry.el, entry.exitDurationMs);
      } else {
        clearClosingState(entry.el);
        entry.el.classList.remove("is-open");
        entry.el.hidden = true;
      }
    }
  }

  syncModalDomLayers({ backdropExitMs: entry.backdropExitMs || entry.exitDurationMs || 0 });

  if (!skipOnClose && entry.onClose) {
    try { entry.onClose(reason); } catch { /* ignore */ }
  }

  notify();
  return true;
}

export function closeTopModal(reason = "manual") {
  if (!modalStack.length) return false;
  const top = modalStack[modalStack.length - 1];
  return popModal(top.id, reason);
}

export function hasModal(id = "") {
  if (!id) return modalStack.length > 0;
  return modalStack.some((m) => m.id === id);
}

export function getTopModal() {
  return modalStack.length ? modalStack[modalStack.length - 1] : null;
}

export function hasAnyOverlay() {
  return Boolean(activePopover) || modalStack.length > 0;
}

export function getOverlayState() {
  return {
    activePopover,
    modalStack: [...modalStack]
  };
}

export function subscribeOverlayStore(fn) {
  if (typeof fn !== "function") return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setOverlayHistorySyncHook(fn) {
  onHistorySyncHook = typeof fn === "function" ? fn : null;
}

/**
 * Stack-top-first dismissal for Escape and popstate / Android Back:
 * 1. If activePopover is mounted above the current top modal (or modalStack is empty), close activePopover first.
 * 2. Otherwise pop the top-most modal/sheet/drawer/confirm from modalStack.
 * 3. Fallback: if activePopover is still present, close it.
 */
export function dismissTopOverlay(reason = "escape") {
  const topModal = getTopModal();
  if (activePopover) {
    if (!topModal || activePopover.ownerModalId === topModal.id) {
      closePopover(reason);
      return true;
    }
  }
  if (topModal) {
    popModal(topModal.id, reason);
    return true;
  }
  if (activePopover) {
    closePopover(reason);
    return true;
  }
  return false;
}

function targetMatchesPopover(target) {
  if (!activePopover || !target) return false;
  if (activePopover.el && activePopover.el.contains(target)) return true;
  if (activePopover.anchorEl && activePopover.anchorEl.contains(target)) return true;
  if (activePopover.containsTarget && activePopover.containsTarget(target)) return true;
  for (const sel of activePopover.ignoreSelectors) {
    if (sel && target.closest?.(sel)) return true;
  }
  return false;
}

function initGlobalListeners() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  // 1. Auto-dismiss on scroll (any list container or scrollable ancestor outside activePopover)
  const handleScroll = (event) => {
    hideAllPassiveTooltips();
    if (!activePopover || !activePopover.closeOnScroll) return;
    const target = event.target;
    if (target instanceof Node && activePopover.el && activePopover.el.contains(target)) {
      return;
    }
    closePopover("scroll");
  };
  document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
  window.addEventListener("scroll", handleScroll, { passive: true });

  // 2. Auto-dismiss popovers on outside pointerdown
  document.addEventListener("pointerdown", (event) => {
    const target = event.target;
    backdropPointerDownTarget = target;

    if (activePopover && activePopover.closeOnPointerDown) {
      if (!targetMatchesPopover(target)) {
        closePopover("pointerdown");
      }
    }
  }, { capture: true });

  // Backdrop click on shared L3 #overlay-backdrop or .modal-backdrop wrapper (L3 transparent wrapper or L4 confirm backdrop)
  // Guarded by backdropPointerDownTarget === event.target so dragging text out of an input never closes the modal
  // and hiding on click avoids mobile touch click-through onto underlying controls.
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const portal = ensureOverlayPortal();
    if (target === portal.backdrop) {
      if (backdropPointerDownTarget !== target) return;
      const top = getTopModal();
      if (top && top.level === "L3" && top.closeOnBackdrop !== false) {
        popModal(top.id, "backdrop");
      }
      return;
    }
    if (!target.classList.contains("modal-backdrop")) return;
    if (backdropPointerDownTarget !== target) return;
    const top = getTopModal();
    if (top && top.el === target && top.closeOnBackdrop !== false) {
      popModal(top.id, "backdrop");
    }
  });

  // 3. Stack-top-first close on Escape
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (dismissTopOverlay("escape")) {
      event.preventDefault();
    }
  });

  // Reposition active popover on viewport resize
  window.addEventListener("resize", () => {
    repositionActivePopover();
  }, { passive: true });
}

export const OverlayStore = {
  Z: OVERLAY_Z,
  ensurePortal: ensureOverlayPortal,
  portalizeStaticOverlays,
  portalizeTooltip,
  hideAllPassiveTooltips,
  positionPopoverElement,
  openPopover,
  repositionActivePopover,
  closePopover,
  closePopoverIf,
  togglePopover,
  isPopoverOpen,
  pruneDisconnectedPopover,
  pushModal,
  popModal,
  closeTopModal,
  hasModal,
  getTopModal,
  hasAnyOverlay,
  getState: getOverlayState,
  subscribe: subscribeOverlayStore,
  setHistorySyncHook: setOverlayHistorySyncHook,
  dismissTopOverlay,
  getModalLevel
};

if (typeof window !== "undefined") {
  window.__tianziOverlayStore = OverlayStore;
}
