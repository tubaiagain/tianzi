# Agent maintenance instructions

## Keep the handoff documentation current

- Treat the root `README.md` as the source of truth for current user-facing features, local setup, production publishing, Supabase authentication and data behavior, privacy guidance, Android WebView behavior, and APK build/install details.
- When a change affects any of those areas, update `README.md` in the same change. Do not defer documentation updates to a later task.
- Before editing documentation, inspect the current implementation and describe only behavior verified in code or configuration. If a deployment or account setting cannot be verified from the repository, mark it as an assumption or ask the user instead of presenting it as code-enforced fact.
- When changing database schema, RLS, indexes, or Realtime setup, update `supabase/schema.sql` and document any required Supabase SQL Editor action, data migration, and legacy compatibility in `README.md`.
- When changing the Android wrapper, verify its start URL, allowed navigation, permissions, local storage behavior, application ID, signing expectations, and APK output path against the Android project before documenting them.
- Never put real passwords, Supabase secret or `service_role` keys, access tokens, signing keystores, or keystore passwords into source files, documentation, commits, or agent handoff notes. The browser-safe Supabase publishable key may remain in `config.js`.
- Keep `README.md` in Chinese for the project owner. Update links and file paths when the project structure changes.
- Maintain the four developer documents in `开发者须知/` (`开发者须知/天资产品功能文档.md`, `开发者须知/天资Bug复盘与防错文档.md`, `开发者须知/天资架构及技术背景简介文档.md`, `开发者须知/天资设计文档.md`) alongside `README.md` whenever subsequent updates add/change features, fix bugs, adjust architecture/schema/sync, or modify UI sizes, typography, layout, or z-index hierarchy. Keep each document organized by module (`总览`、`知识库`、`小记`、`其他模块`).
- **Mandatory Bug Postmortem Gate**: Every bug fix (regardless of size, including edge-case hardening or regression fixes) MUST update `开发者须知/天资Bug复盘与防错文档.md` (symptom, root cause, and prevention/fix) in the **same change** before `git commit` or giving the final reply to the user. Never ship a bug-fix commit without updating that file. (When **快速模式 / 快速迭代模式** is active, this update is deferred until the user confirms and says `同步`—never skipped for a commit.)
- **Commit and Push After Every Change**: After completing any code or documentation change (and passing the Mandatory Bug Postmortem Gate and relevant checks), always stage the modified files explicitly (never blind `git add .` if untracked/sensitive files exist), `git commit`, and `git push` to the remote repository so `https://2633310.xyz/` stays in sync—unless the user explicitly asks not to commit or push, or **快速模式 / 快速迭代模式** is active (see below).

## Rapid iteration mode (`快速模式` / `快速迭代模式`)

- **Default stays normal**: Unless the user has activated rapid mode (or uncommitted rapid-mode changes are still pending sync), always follow the normal workflow above (sync docs, update bug postmortem when fixing bugs, commit, and push immediately after the change).
- **Flexible trigger & persistent continuation**: Any clear phrasing asking to enter rapid mode — such as `快速模式`, `打开快速模式`, `进入快速模式`, `快速迭代模式`, `【快速迭代模式】`, etc. (anywhere in the message, not strictly at the beginning) — activates rapid mode. Once activated, **all subsequent turns and follow-up requests stay in rapid mode by default** until the user explicitly says `同步` (or asks to sync / restore normal mode).
- **On entering rapid mode (auto-start local server & open preview)**:
  - Check whether the local preview server is already listening on port `8000`. If not, start `python -m http.server 8000` in the repository root as a background daemon so the user can preview immediately at `http://127.0.0.1:8000/`.
  - Immediately delegate opening `http://127.0.0.1:8000/` to the `browser` subagent so the preview interface automatically opens in the right-side browser pane (and stays open for the user).
- **During rapid mode (before the user says `同步`)**:
  1. **Implement fast with minimal overhead**: Make only the code/style changes needed for the request (when editing JS/CSS, still bump the corresponding `?v=...` query string in `index.html` if needed so previewing avoids stale cache). Keep the local preview server running at `http://127.0.0.1:8000/` (restart it if it stopped).
  2. **Defer sync & housekeeping**: Do **not** update `README.md`, `开发者须知/*` (including `天资Bug复盘与防错文档.md`), and do **not** run `git commit` or `git push` yet.
  3. **Report concise change points**: Briefly list the modified files and the few key改动点 (numbered bullet points explaining what changed).
  4. **Always remind the user**: In **every** reply while rapid mode is active (when the user has not yet said `同步`), explicitly remind them that **当前仍处于快速模式（改动暂未同步文档、未提交/推送）** and that they can say **`同步`** whenever ready to sync docs, commit/push, and return to normal mode.
- **On user saying `同步` (sync, finalize & return to normal mode)**:
  1. Review all accumulated changes in the working tree (`git status` / `git diff`).
  2. Complete the deferred normal-mode steps in one pass: update `README.md` and affected docs in `开发者须知/`; if any change includes a bug fix (including edge-case or regression fixes), update `开发者须知/天资Bug复盘与防错文档.md` (Mandatory Bug Postmortem Gate).
  3. Run relevant checks, explicitly `git add` only the intended modified files (never blind `git add .`), `git commit`, and `git push` to GitHub so `https://2633310.xyz/` stays in sync.
  4. Exit rapid mode and return to normal mode (confirm this clearly in the reply, and note whether the local preview server is still running).

## Mobile scroll & touch guidelines (soft reference)

When modifying mobile layout, CSS overflow, or touch/scroll behavior, keep the following lessons in mind to avoid breaking vertical touch scrolling (especially in Chromium/Blink and Android WebView):

- **Scope `overscroll-behavior` strictly to real scroll containers**: Never apply `overscroll-behavior: none` or `contain` to `*` or non-scrollable `overflow: hidden` elements (cards, rounded containers, truncated `text-overflow: ellipsis` text). In Blink, `overflow: hidden` + `overscroll-behavior: none` acts as a scroll-chaining boundary that swallows touch drags instead of chaining to ancestor scroll containers. Only set `overscroll-behavior` on `html, body` and actual scrollable containers (e.g., `.main-area`, `.kb-canvas-scroll`, `.kb-side-scroll`, modal scroll bodies).
- **Preserve the Flex height chain for nested scrollers**: For views with an inner scroll container (`.content` → `#kb-workspace` → `.kb-main` → `.kb-canvas-scroll`), keep `flex: 1; min-height: 0; overflow: hidden` on intermediate wrappers, `overflow-y: auto; -webkit-overflow-scrolling: touch` on the inner scroller, and `flex: none` on fixed headers (such as `.topbar`) so they are not compressed by tall content.
- **Keep global `touchmove` guards narrow**: In any `{ passive: false }` `touchmove` listener, ignore initial micro-jitter (e.g., `±2px`) inside scrollable containers, exempt horizontal scroll containers (`overflow-x: auto / scroll`) and `input[type="range"]`, and only call `preventDefault()` when genuinely overscrolling at boundaries.
- **Test with real touch gestures on card surfaces & bump cache versions**: Mouse wheel tests can pass even when touch scrolling is blocked on cards. When verifying mobile scroll changes, test touch drags starting directly on card/text elements, and increment `?v=...` query strings in `index.html` after CSS/JS updates.

## UI & icon style alignment rule (mandatory)

Whenever creating or modifying UI components, icons, menus, cards, typography, or layout:

- **No reference image provided**: Strictly follow the existing unified visual specification recorded in `开发者须知/天资设计文档.md` (especially the mobile `小记 / 待办` shared tokens: topbar color & typography, transparent tag filter pills & spacing, floating white cards, `Noto Sans SC` `14px` card text, compact `.is-todo-menu` topbar popover, `.todo-dropdown-menu` card popover, collapse-to-trash animation, and clean linear SVG icons matching existing stroke/size conventions).
- **Reference image provided**: Follow the visual style of the user's provided image.
- **Explicit style-difference reminder**: Whenever the requested design or reference image differs from the existing design system in `开发者须知/天资设计文档.md`, explicitly remind the user in the reply that **这些风格与现有规范不同** and briefly note the main differences (e.g., colors, borders/radii, font size/weight, icon style/stroke, menu or card layout).

## Overlay, Portal & `z-index` governance (mandatory)

All cross-region overlays (Popovers, dropdown menus, Bottom Sheets, Dialogs, Drawers, Confirm dialogs, and Toasts) MUST obey these architectural invariants to prevent stacking bleed-through, non-exclusive menus, and `z-index` arms races:

- **Single source of truth (`overlay-store.js`)**: Every cross-region overlay MUST go through global `OverlayStore` (`activePopover` single-instance + `modalStack` array stack). Components MUST NOT maintain private open/close state for cross-region overlays, toggle `.modal-backdrop` via raw `.hidden = false`, or register ad-hoc document-level `click` / `Escape` / `popstate` dismiss listeners.
- **Strict Portal & 5-tier `z-index` lock**: Mount all overlays inside top-level `body > #overlay-portal` layer roots and assign `z-index` strictly via the five `:root` tokens:
  - `--z-l2-popover: 200` (L2 Popovers & passive tooltips in `#overlay-popover-root`)
  - `--z-l3-backdrop: 290` (L3 shared backdrop `#overlay-backdrop`)
  - `--z-l3-modal: 300` (L3 Dialogs / Bottom Sheets / Drawers in `#overlay-modal-root`; in-modal popovers declare `ownerModalId` and mount into `#overlay-modal-popover-root` at `300` after modal DOM order so they stay above their parent L3 modal and below L4)
  - `--z-l4-confirm: 400` (L4 Confirm dialogs in `#overlay-confirm-root`)
  - `--z-l5-toast: 500` (L5 Toast in `#overlay-toast-root`)
  - Never invent ad-hoc `z-index` magic numbers (e.g., `40`, `70`, `9999`) for overlays. Keep normal page content, cards, and chrome strictly `< 100` (and transient drag ghosts `< 200`).
- **Hard ban on list-card `z-index` elevation & duplicate template IDs**:
  - **NEVER** nest a dropdown/popover inside a list card and elevate the card or its header wrapper with a high `z-index` (e.g., `.note-card.is-menu-open { z-index: 30 }`). Elevated cards create stacking contexts that pierce through L3 modal backdrops.
  - **NEVER** place global-ID overlay elements (e.g., `#kb-node-menu`, `#kb-picker-popover`) inside re-rendered innerHTML workspace templates; create or fetch them lazily as Portal singletons so re-renders never produce duplicate IDs.
- **Mutual exclusion, cascade & pre-action close**: Opening a new `activePopover` automatically replaces the previous one; pushing any modal/sheet/drawer onto `modalStack` automatically resets `activePopover = null`; clicking any menu item MUST close the popover before executing its action (and toggling UI like mobile search MUST also close any open popover).
- **Portal positioning, style decoupling & toggle-conflict safety**:
  - Position Portal popovers with `position: fixed` via the trigger element's `getBoundingClientRect()`, clamping to viewport edges and flipping above/below automatically when near screen boundaries.
  - Because Portal popovers live outside their trigger's DOM subtree, **do not** scope popover CSS to ancestor selectors (e.g., `#entry-modal .note-tag-overflow-menu`) or ancestor `@container` queries—use standalone classes or sync state classes onto the popover element when opening (e.g., `.is-compact-pane`).
  - Keep global auto-dismiss (`scroll` capture outside `activePopover.el`, outside `pointerdown` exempting `activePopover.el` and `activePopover.anchorEl`, and stack-top-first `Escape` / `popstate`) centralized in `OverlayStore` so clicking the same trigger button cleanly toggles closed without close-then-reopen flicker.
- **Pre-merge verification checklist** (whenever adding or modifying any menu, sheet, modal, or `z-index`):
  1. Audit `styles.css` for all `z-index` rules: zero magic numbers in overlay layers, zero dynamic `z-index` elevation on list cards.
  2. Test cross-menu mutual exclusion (e.g., topbar `···` vs card `···`) and double-clicking the same trigger button (closes cleanly, never reopens).
  3. Open a half-screen sheet / L3 modal / L4 confirm while a card popover is open: verify the popover resets to `null` and no card or menu pierces the blurred backdrop.
  4. Test mobile viewport (`390×844`) bottom-edge flip, list scroll auto-dismiss, outside `pointerdown`, and stack-top-first `Escape` / `popstate`.
