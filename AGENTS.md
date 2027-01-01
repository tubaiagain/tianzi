# Agent maintenance instructions

## Multi-AI & multi-branch parallel collaboration (mandatory, Scheme C)

Multiple AI tools or parallel conversations may edit this repo concurrently. Follow automatically without extra user prompts:

### 1. Startup check (BEFORE any edit)

Check `git branch --show-current`, `git status --short`, and whether active worktrees exist under `.worktrees/` (e.g., `.\scripts\wt.ps1 list`). Choose mode automatically:

- **Mode A (`branch != main` or detached HEAD, including Antigravity's built-in `Worktree` mode)**: Enter **Isolation Mode** in the current directory. If HEAD is detached (`git branch --show-current` is empty), first create a named `--no-track` branch (`git checkout -b feat/<short-slug>`, or `fix/<short-slug>` for bug fixes) before editing/pushing.
- **Mode B (`branch == main` + any parallel trigger, unless user says `直接改主干` / `不用隔离`)**:
  - Triggers: (1) user mentions `并行` / `隔离` / `隔离改` / `开并行分支` / `多对话` / `不要影响主干`; (2) another active worktree exists under `.worktrees/` and this turn starts a new coding/fix task; (3) `git status --short` on `main` shows unexpected uncommitted edits unrelated to this conversation (do NOT touch `main`'s dirty files; alert the user and auto-isolate).
  - Enter **In-Main Auto-Isolation Mode**:
    1. Run `.\scripts\wt.ps1 new <short-slug>` (`-Prefix fix` for bug fixes) to mint a conversation-exclusive `<WT_DIR>` (`.worktrees\<slug>`), `--no-track` `<BRANCH>`, and `.wt-port` (`8001–8099`).
    2. **Strict Path Fence** for the entire conversation: EVERY file read/edit/write MUST target `<WT_DIR>\...` (NEVER `<MainRoot>\` root); EVERY Git command MUST use `git -C "<WT_DIR>" ...`; NEVER touch any other `.worktrees\*`; preview with `python -m http.server <PORT> -d "<WT_DIR>"`; before committing, check `git status --short` in `<MainRoot>` to verify zero edits leaked to root (if leaked, move into `<WT_DIR>` and revert root).
- **Mode C (`branch == main`, clean, no active `.worktrees/`, no parallel trigger)**: Work directly on `main` (normal mode or `快速模式` → `同步`).

### 2. Isolation Mode rules (Mode A & Mode B)

1. **Never touch `main`**: NEVER checkout, merge into, push to, or force-push `main`. Only operate on `<BRANCH>`.
2. **Scope lock**: Edit only files needed for the assigned module/task; no opportunistic refactors. If touching shared infra (`overlay-store.js`, `record-integrity.js`, `supabase/schema.sql`, `index.html` global shell/bottom-nav, or core sync/storage in `app.js`), note it in the handoff file and final reply so it merges first.
3. **Avoid merge hotspots**:
   - Do **NOT** edit `README.md` or `开发者须知/*` directly. Write/update `<WT_DIR>/docs/pending/<branch-slug>.md` (replace `/` with `-`; template in `docs/pending/README.md`) with: `所属模块`、`改动摘要`（用户可见 + 技术要点 + 改动文件）、`Bug 复盘草稿`（凡 Bug/边界/回归修复必填现象/根因/防错；纯新功能写「无」）、`合并与发布注意事项`（需刷新的 `?v=`、SQL/APK/Edge Function、公共文件提示）。
   - Do **NOT** bump `?v=...` (`index.html`/`app.js`/`knowledge.js`) or `APP_WEB_VERSION`/`APP_WEB_UPDATED_AT`/`version.json` (deferred to `main` merge).
4. **Dedicated preview port**: Read `.wt-port` in `<WT_DIR>` (else unused `8001–8099`); never hijack `8000`.
5. **Commit & push only to `<BRANCH>`**: Outside `快速模式`, explicitly stage intended files + `docs/pending/<branch-slug>.md` (via `git -C "<WT_DIR>"` in Mode B), commit, and `push -u origin <BRANCH>`. Inside `快速模式`, defer handoff/commit/push until `同步`, then push only to `<BRANCH>`.
6. **Closing reminder**: State `<WT_DIR>`, `<BRANCH>`（未合入 `main`，`https://2633310.xyz/` 暂不受影响）、预览地址 `http://127.0.0.1:<PORT>/`，并提醒验收满意后可直接回复 **`合并上线`**（Mode B）或在主目录对话说 **`合并 <BRANCH>`** 自动加锁上线并清理临时目录。

### 3. Serial & Batch Merge SOP (`合并上线` / `合并 <branch>` / `批量合并` / `同步当前所有 worktree`)

Triggered in a main-repo `main` conversation (in Mode A separate windows, instruct user to run merge in `main`; Mode B also accepts `合并上线` for its own `<BRANCH>`). Run strictly in order against `<MainRoot>` on `main`:

- **Batch pre-check & selection gate** (for `批量合并` / `同步当前所有 worktree` / `合并所有 worktree`, supporting `快速模式` worktrees that skipped `同步`):
  1. Scan all non-`main` worktrees (`.\scripts\wt.ps1 list`) with uncommitted edits or commits ahead of `main`.
  2. Flag anomalies / half-finished signs (`node --check` syntax errors on modified `.js`, broken JSON, conflict markers, tiny/incomplete edits, or shared-file overlap).
  3. **STOP and ask user to select/confirm** which worktrees to merge (highlighting any flagged anomalies/half-finished candidates) before locking or modifying Git state.
- **Merge & release steps** (single branch or user-selected batch):
  1. **Lock & sync `main`**: Run `.\scripts\wt.ps1 lock -Branch <target-or-batch>` FIRST (if exit code `2`, STOP and report lock holder; ALWAYS `unlock` on exit/abort). Verify clean `main` (never clobber dirty files), then `fetch origin` and `pull --ff-only origin main`.
  2. **Stage & merge**: For each target (shared infra first), if a selected `快速模式` worktree has uncommitted edits, verify no secrets/temp, ensure named branch if detached, explicitly stage intended files, and commit on its branch; then inspect diff + `docs/pending/<branch-slug>.md` (if any) and `git -C "<MainRoot>" merge --no-ff <target>` preserving **both** sides' valid changes.
  3. **Archive docs & Bug Postmortem Gate (once for entire batch)**: Fold all merged changes/pending handoffs into `README.md` and `开发者须知/*` (never skip Bug Postmortem Gate for bug fixes), and `git -C "<MainRoot>" rm` merged pending files.
  4. **Bump `?v=...` & version (once)**: Refresh changed `?v=...` in `index.html`/ES imports, `APP_WEB_VERSION`/`APP_WEB_UPDATED_AT`, and `version.json`.
  5. **Verify (once)**: Run `node --check` on modified `.js`, `version.json` check, `node tests/integrity.mjs` when applicable, and overlay/`z-index` audit if UI/CSS changed.
  6. **Commit, push, clean & unlock**: Explicitly stage intended files (never `git add .`), commit, and `push origin main`. Stop preview servers; run `.\scripts\wt.ps1 clean <slug>` ONLY for `.worktrees/` or `../2026-wt/` worktrees (leave external IDE/Antigravity Worktrees for IDE UI); ALWAYS run `.\scripts\wt.ps1 unlock`. Report summary + `https://2633310.xyz/`.

## Documentation, security & Git rules

- Treat root `README.md` (in Chinese) as source of truth for user features, local setup, publishing, Supabase auth/data, privacy, Android WebView, and APK build/install; update it in the same change. Describe only code/config-verified behavior (mark unverified deployment/account settings as assumptions or ask).
- Schema/RLS/index/Realtime changes: update `supabase/schema.sql` and document required SQL Editor steps, migration, and legacy compatibility in `README.md`. Android wrapper changes: verify start URL, allowed navigation, permissions, storage, app ID, signing, and APK output path before documenting.
- **Secrets ban**: Never put real passwords, Supabase secret/`service_role` keys, access tokens, keystores, or keystore passwords into code, docs, commits, or handoffs (`config.js` publishable key is fine).
- Maintain all four docs in `开发者须知/` (`天资产品功能文档.md`, `天资Bug复盘与防错文档.md`, `天资架构及技术背景简介文档.md`, `天资设计文档.md`) organized by module (`总览`、`知识库`、`小记`、`其他模块`).
- **Mandatory Bug Postmortem Gate**: Every bug fix (including edge-case hardening or regressions) MUST update `开发者须知/天资Bug复盘与防错文档.md` (symptom, root cause, fix/prevention) in the **same change** before commit/final reply (deferred until `同步` in `快速模式`, or drafted in `docs/pending/<branch-slug>.md` in Isolation Mode and folded on `main` merge—never skipped).
- **Commit & push after every change**: Explicitly stage intended files (never blind `git add .`), commit, and push (`origin main` on `main`; `origin <BRANCH>` in Isolation Mode), unless user asks not to or `快速模式` is active.

## Rapid iteration mode (`快速模式` / `快速迭代模式`)

- **Trigger & persistence**: Default is normal mode. Any phrasing like `快速模式` / `打开快速模式` / `进入快速模式` / `快速迭代模式` activates rapid mode and persists across follow-up turns until the user says `同步` (or asks to restore normal mode).
- **On enter**: Determine directory & port (`main` → root on `8000`; isolated worktree → `<WT_DIR>` on `.wt-port` or unused `8001–8099`). If nothing listens on that port, start `python -m http.server <port> -d "<target-dir>"` as a daemon, and delegate opening `http://127.0.0.1:<port>/` to the `browser` subagent.
- **While active**:
  1. Implement fast (bump `?v=` on `main` if needed; never bump `?v=` on isolated branches); keep preview server alive.
  2. Defer `README.md`, `开发者须知/*`, `docs/pending/*`, `git commit`, and `git push`.
  3. Reply concisely with modified files + numbered key changes, and **always remind** the user: **当前仍处于快速模式（改动暂未同步文档、未提交/推送）**，随时说 **`同步`** 即可统一归档提交推送并退出。
- **On `同步`**: Review `git status`/`git diff`; complete deferred docs (`main` → `README.md` + `开发者须知/*` incl. Bug Postmortem Gate; isolated branch → `docs/pending/<branch-slug>.md` without touching shared docs/`?v=`); run checks, explicitly stage, commit, and push (`origin main` or `origin <BRANCH>`); exit rapid mode and confirm preview server status. (Parallel `快速模式` worktrees may also skip per-worktree `同步` and be consolidated in one pass via `批量合并` / `同步当前所有 worktree` in a `main` conversation.)

## Mobile scroll & touch guidelines (soft reference)

- **Scope `overscroll-behavior` to real scrollers only**: Never put `overscroll-behavior: none|contain` on `*` or non-scrollable `overflow: hidden` elements (cards/ellipsis), which swallow touch drags in Blink. Apply only to `html, body` and real scrollers (`.main-area`, `.kb-canvas-scroll`, `.kb-side-scroll`, modal scroll bodies).
- **Preserve Flex height chain**: Keep `flex: 1; min-height: 0; overflow: hidden` on intermediate wrappers (`.content` → `#kb-workspace` → `.kb-main` → `.kb-canvas-scroll`), `overflow-y: auto; -webkit-overflow-scrolling: touch` on inner scrollers, and `flex: none` on fixed headers (`.topbar`).
- **Narrow `touchmove` guards**: In `{ passive: false }` listeners, ignore `±2px` micro-jitter, exempt horizontal scrollers (`overflow-x: auto|scroll`) and `input[type="range"]`, and `preventDefault()` only at real overscroll boundaries. Verify with real touch drags on card surfaces and bump `?v=` on `main`.

## UI & icon style alignment rule (mandatory)

- **No reference image**: Follow `开发者须知/天资设计文档.md` strictly (mobile `小记 / 待办` shared tokens: topbar color/typography, transparent tag pills, floating white cards, `Noto Sans SC 14px` card text, `.is-todo-menu`, `.todo-dropdown-menu`, collapse-to-trash animation, linear SVG icons).
- **Reference image provided**: Follow the reference image style.
- **Style-difference reminder**: Whenever requested/reference style differs from `开发者须知/天资设计文档.md`, explicitly tell the user **这些风格与现有规范不同** and briefly list key differences.

## Overlay, Portal & `z-index` governance (mandatory)

All cross-region overlays (Popovers, menus, Bottom Sheets, Dialogs, Drawers, Confirms, Toasts) MUST obey:

- **Single source of truth (`overlay-store.js`)**: Route every overlay through `OverlayStore` (`activePopover` singleton + `modalStack`). No private open/close state, raw `.modal-backdrop.hidden = false`, or ad-hoc document `click`/`Escape`/`popstate` dismiss listeners.
- **Strict Portal & 5-tier `z-index` lock** inside `body > #overlay-portal`:
  - `--z-l2-popover: 200` (`#overlay-popover-root`)
  - `--z-l3-backdrop: 290` (`#overlay-backdrop`)
  - `--z-l3-modal: 300` (`#overlay-modal-root`; in-modal popovers declare `ownerModalId` into `#overlay-modal-popover-root` at `300`)
  - `--z-l4-confirm: 400` (`#overlay-confirm-root`)
  - `--z-l5-toast: 500` (`#overlay-toast-root`)
  - Never invent ad-hoc overlay `z-index` magic numbers (`40`, `70`, `9999`); keep page content/chrome `< 100` (drag ghosts `< 200`).
- **Hard bans**: NEVER nest a popover in a list card or elevate a card/header with high `z-index` (pierces L3 backdrops). NEVER put global-ID overlay elements (`#kb-node-menu`, `#kb-picker-popover`) inside re-rendered innerHTML templates—create lazily as Portal singletons.
- **Exclusivity, cascade & positioning**: New `activePopover` replaces previous; pushing any modal resets `activePopover = null`; clicking a menu item or toggling UI (e.g. mobile search) closes popover first. Position Portal popovers with `position: fixed` via `getBoundingClientRect()` with viewport clamping & top/bottom flip; do not scope popover CSS to ancestor selectors or ancestor `@container` queries (sync state classes onto popover instead). Keep global auto-dismiss (`scroll`, outside `pointerdown` exempting `el`/`anchorEl`, stack-top-first `Escape`/`popstate`) in `OverlayStore`.
- **Pre-merge overlay checklist**: (1) Audit `styles.css` `z-index` rules (no magic overlay numbers, no list-card elevation); (2) Test cross-menu mutual exclusion and same-trigger toggle close; (3) Open sheet/L3/L4 while card popover is open (resets to `null`, zero bleed-through); (4) Test `390×844` bottom flip, scroll dismiss, outside `pointerdown`, and stack-top-first `Escape`/`popstate`.
