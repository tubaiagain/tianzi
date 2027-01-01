# Agent maintenance instructions

## Multi-AI & multi-branch parallel collaboration (mandatory)

This repository may be edited concurrently by **multiple AI tools** (Antigravity, Claude Code, Cursor, Codex, Copilot, Gemini CLI, etc.) or **multiple parallel conversations** via isolated `git worktree` directories and feature branches. Every AI MUST follow this protocol automatically without waiting for extra user prompts:

### 1. Mandatory startup check (run BEFORE any edit)

- Before modifying any file, check the current Git branch and status (`git branch --show-current` and `git status --short`).
- **If the current branch is NOT `main`** (e.g., `feat/*`, `fix/*`, `chore/*`): **automatically enter Feature Branch Mode (`分支隔离模式`)** below.
- **If the current branch IS `main`**:
  - If `git status --short` reveals unexpected uncommitted edits unrelated to the user's current request (and `快速模式` is not active in this conversation), **pause and alert the user** before editing or committing—another AI or session may be actively modifying the main folder. Do NOT overwrite or blindly commit unrelated edits.
  - If the user asks to start a parallel task / open a new branch or worktree (e.g. `开并行分支 <name>` / `新建工作区 <name>`), run `.\scripts\wt.ps1 new <name>` (use `-Prefix fix` for bug fixes) and tell the user the new worktree folder path, branch name, and assigned preview port so they can open it in another AI or conversation.

### 2. Feature Branch Mode (`分支隔离模式`, auto-active whenever `branch != main`)

1. **Hard ban on touching `main`**: NEVER `git checkout main`, NEVER `git merge` into `main`, NEVER `git push origin main`, and NEVER force-push to shared branches. Only operate on your current feature branch.
2. **Strict module Scope Lock**: Only edit files required for the user's assigned module/task. Do NOT opportunistically refactor unrelated modules or global base styles.
3. **Shared-infrastructure heads-up**: If the task requires modifying shared foundational files (`overlay-store.js`, `record-integrity.js`, `supabase/schema.sql`, global `index.html` shell/bottom-nav, or core sync/storage pipelines in `app.js`), explicitly note this in the handoff file and final reply so the user merges this branch serially before other branches.
4. **Avoid hotspot merge conflicts**:
   - **Do NOT edit `README.md` or `开发者须知/*` directly on a feature branch.** Instead, create or update a single branch-local handoff file at `docs/pending/<branch-slug>.md` (replace `/` in branch name with `-`, e.g. `feat/todos-ui` → `docs/pending/feat-todos-ui.md`; template in `docs/pending/README.md`) recording:
     - `所属模块`（`总览` / `知识库` / `小记` / `其他模块`）
     - `改动摘要`（用户可见功能 + 技术实现要点 + 改动文件列表）
     - `Bug 复盘草稿`（凡涉及任何 Bug 修复、边界加固或回归修复，必须写明现象、根因与修复/防错措施，合并入 `main` 时由主干统一归入 `开发者须知/天资Bug复盘与防错文档.md`；纯新功能可写「无」）
     - `合并与发布注意事项`（需刷新的 `?v=` 资源、是否涉及 SQL / APK / Edge Function、或与公共文件的冲突提示）
   - **Do NOT bump `?v=...` query strings** in `index.html` / `app.js` / `knowledge.js` and **do NOT bump `APP_WEB_VERSION` / `APP_WEB_UPDATED_AT` / `version.json`** on a feature branch (deferred to the `main` merge step to avoid guaranteed line conflicts). For local preview, rely on browser hard refresh or DevTools `Disable cache`.
5. **Dedicated local preview port**: When starting a local static server (including in `快速模式`), read `.wt-port` in the worktree root if it exists; otherwise pick an unused port in `8001–8099`. Never hijack port `8000` (reserved for `main`).
6. **Commit & push ONLY to own branch**:
   - Outside `快速模式`: after finishing changes and checks, explicitly `git add` only the intended modified files and `docs/pending/<branch-slug>.md`, `git commit`, and `git push -u origin <current-branch>`.
   - Inside `快速模式` on a feature branch: defer `docs/pending/<branch-slug>.md`, `git commit`, and `git push` until the user says `同步`; on `同步`, write `docs/pending/<branch-slug>.md`, explicitly stage, commit, and push **only to `<current-branch>`** (still never `main`).
7. **Mandatory closing reminder**: At the end of every finished turn on a feature branch, clearly tell the user:
   - 当前改动已提交并推送到独立分支 `<current-branch>`（**未合入 `main`**，正式站 `https://2633310.xyz/` 暂不受影响）；
   - 预览验收满意后，只需回到主目录（`main`）的任意对话中说 **`合并 <current-branch>`** 即可自动完成合入、文档归档、版本号刷新与上线。

### 3. Serial Merge & Release SOP on `main` (`合并 <branch>` / `合入 <branch>` / `上线 <branch>`)

When the user asks to merge a feature branch into `main` (e.g. `合并 feat/todos-ui` or `上线 todos-ui`):

- **Must run in the main repo on `main`**: If you are currently on a non-`main` branch, do NOT merge into `main`; politely instruct the user to run `合并 <branch>` in a conversation opened on the main repo (`main`).
- **Execute these steps in order**:
  1. Run `git fetch origin` and ensure `main` is clean and up to date (`git pull --ff-only origin main`).
  2. Resolve the target branch (accept full name like `feat/todos-ui` or shorthand like `todos-ui` by checking `origin/<name>`, `origin/feat/<name>`, `origin/fix/<name>`, and local branches). Inspect `git log main..<target> --oneline`, `git diff main...<target> --stat`, and read `docs/pending/<branch-slug>.md` (if present).
  3. Merge with `git merge --no-ff <target>` (preserving clear branch history). If conflicts appear (especially in `app.js`, `styles.css`, or `index.html`), inspect both sides carefully and preserve **both** branches' valid changes without silently dropping either side.
  4. Consolidate `docs/pending/<branch-slug>.md` into `README.md` and the affected docs in `开发者须知/` (**strictly passing the Mandatory Bug Postmortem Gate** if any bug fix was included), then remove `docs/pending/<branch-slug>.md` via `git rm` so `main` stays clean.
  5. Bump the corresponding `?v=...` cache-busting query strings in `index.html` (and ES module import `?v=...` in `app.js` / `knowledge.js` if imported modules changed) so `https://2633310.xyz/` refreshes cleanly.
  6. Run verification checks (e.g., `node --check` on modified `.js` files, `node tests/integrity.mjs` when applicable, and the overlay/`z-index` audit if UI/CSS changed).
  7. Explicitly stage only the intended files (never blind `git add .`), commit (finishing the merge or creating the release-sync commit), and `git push origin main` so `https://2633310.xyz/` deploys cleanly.
  8. Report the merged summary and remind the user they can remove the finished worktree via `.\scripts\wt.ps1 clean <name>` (or offer to run it for them).

## Keep the handoff documentation current

- Treat the root `README.md` as the source of truth for current user-facing features, local setup, production publishing, Supabase authentication and data behavior, privacy guidance, Android WebView behavior, and APK build/install details.
- When a change affects any of those areas, update `README.md` in the same change. Do not defer documentation updates to a later task.
- Before editing documentation, inspect the current implementation and describe only behavior verified in code or configuration. If a deployment or account setting cannot be verified from the repository, mark it as an assumption or ask the user instead of presenting it as code-enforced fact.
- When changing database schema, RLS, indexes, or Realtime setup, update `supabase/schema.sql` and document any required Supabase SQL Editor action, data migration, and legacy compatibility in `README.md`.
- When changing the Android wrapper, verify its start URL, allowed navigation, permissions, local storage behavior, application ID, signing expectations, and APK output path against the Android project before documenting them.
- Never put real passwords, Supabase secret or `service_role` keys, access tokens, signing keystores, or keystore passwords into source files, documentation, commits, or agent handoff notes. The browser-safe Supabase publishable key may remain in `config.js`.
- Keep `README.md` in Chinese for the project owner. Update links and file paths when the project structure changes.
- Maintain the four developer documents in `开发者须知/` (`开发者须知/天资产品功能文档.md`, `开发者须知/天资Bug复盘与防错文档.md`, `开发者须知/天资架构及技术背景简介文档.md`, `开发者须知/天资设计文档.md`) alongside `README.md` whenever subsequent updates add/change features, fix bugs, adjust architecture/schema/sync, or modify UI sizes, typography, layout, or z-index hierarchy. Keep each document organized by module (`总览`、`知识库`、`小记`、`其他模块`).
- **Mandatory Bug Postmortem Gate**: Every bug fix (regardless of size, including edge-case hardening or regression fixes) MUST update `开发者须知/天资Bug复盘与防错文档.md` (symptom, root cause, and prevention/fix) in the **same change** before `git commit` or giving the final reply to the user. Never ship a bug-fix commit to `main` without updating that file. (When **快速模式 / 快速迭代模式** is active, this update is deferred until the user confirms and says `同步`; when in **Feature Branch Mode (`branch != main`)**, write the full postmortem draft into `docs/pending/<branch-slug>.md` and fold it into `开发者须知/天资Bug复盘与防错文档.md` when merging into `main`—never skipped.)
- **Commit and Push After Every Change**: After completing any code or documentation change (and passing the Mandatory Bug Postmortem Gate and relevant checks), always stage the modified files explicitly (never blind `git add .` if untracked/sensitive files exist), `git commit`, and `git push`:
  - On `main`: push to `origin main` so `https://2633310.xyz/` stays in sync.
  - On a feature branch (`branch != main`): push **only** to `origin <current-branch>` (never `main`), following **Feature Branch Mode** above.
  - Skip commit/push if the user explicitly asks not to commit or push, or while **快速模式 / 快速迭代模式** is active (see below).

## Rapid iteration mode (`快速模式` / `快速迭代模式`)

- **Default stays normal**: Unless the user has activated rapid mode (or uncommitted rapid-mode changes are still pending sync), always follow the normal workflow above (sync docs, update bug postmortem when fixing bugs, commit, and push immediately after the change).
- **Flexible trigger & persistent continuation**: Any clear phrasing asking to enter rapid mode — such as `快速模式`, `打开快速模式`, `进入快速模式`, `快速迭代模式`, `【快速迭代模式】`, etc. (anywhere in the message, not strictly at the beginning) — activates rapid mode. Once activated, **all subsequent turns and follow-up requests stay in rapid mode by default** until the user explicitly says `同步` (or asks to sync / restore normal mode).
- **On entering rapid mode (auto-start local server & open preview)**:
  - Determine the preview port: on `main`, use `8000`; on a feature branch (`branch != main`), read `.wt-port` in the worktree root if present, otherwise pick an unused port in `8001–8099`.
  - Check whether a local preview server is already listening on that port. If not, start `python -m http.server <port>` in the current workspace root as a background daemon so the user can preview immediately at `http://127.0.0.1:<port>/`.
  - Immediately delegate opening `http://127.0.0.1:<port>/` to the `browser` subagent so the preview interface automatically opens in the right-side browser pane (and stays open for the user).
- **During rapid mode (before the user says `同步`)**:
  1. **Implement fast with minimal overhead**: Make only the code/style changes needed for the request (on `main`, bump `?v=...` in `index.html` if needed to avoid stale cache; on a feature branch, do NOT bump `?v=...` and rely on browser hard refresh / DevTools Disable Cache). Keep the local preview server running on the workspace's preview port (restart it if it stopped).
  2. **Defer sync & housekeeping**: Do **not** update `README.md`, `开发者须知/*` (including `天资Bug复盘与防错文档.md`), or `docs/pending/*`, and do **not** run `git commit` or `git push` yet.
  3. **Report concise change points**: Briefly list the modified files and the few key改动点 (numbered bullet points explaining what changed).
  4. **Always remind the user**: In **every** reply while rapid mode is active (when the user has not yet said `同步`), explicitly remind them that **当前仍处于快速模式（改动暂未同步文档、未提交/推送）** and that they can say **`同步`** whenever ready to sync docs, commit/push, and return to normal mode.
- **On user saying `同步` (sync, finalize & return to normal mode)**:
  1. Review all accumulated changes in the working tree (`git status` / `git diff`).
  2. Complete the deferred steps in one pass:
     - On `main`: update `README.md` and affected docs in `开发者须知/`; if any change includes a bug fix (including edge-case or regression fixes), update `开发者须知/天资Bug复盘与防错文档.md` (Mandatory Bug Postmortem Gate).
     - On a feature branch (`branch != main`): write/update `docs/pending/<branch-slug>.md` (including the Bug Postmortem draft if any bug was fixed); still do NOT edit `README.md`, `开发者须知/*`, or `?v=...`.
  3. Run relevant checks, explicitly `git add` only the intended modified files (never blind `git add .`), `git commit`, and `git push`:
     - On `main`: push to `origin main` so `https://2633310.xyz/` stays in sync.
     - On a feature branch: push **only** to `origin <current-branch>` (never `main`) and remind the user to say **`合并 <current-branch>`** in the `main` conversation when ready to publish.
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
