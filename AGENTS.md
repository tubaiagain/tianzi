# Agent maintenance instructions

## User communication rule (mandatory — plain Chinese, no code jargon)

- The user is non-technical and does NOT read code. In ALL replies, summaries, worktree introductions, and sync/release reports:
  - Use **short, plain everyday Chinese** focused on **user-visible features and outcomes**.
  - **Avoid dumping English code jargon** (no branch slugs, filenames, function/variable names, CSS selectors, SQL table/function names, or commit hashes) unless the user explicitly asks for them.
  - Only include exact copy-pasteable SQL/commands inside a clearly labeled manual action block when the user truly has to run them, with plain-Chinese step-by-step instructions.

## Multi-AI & multi-branch parallel collaboration (mandatory, Scheme C)

Multiple AI tools or parallel conversations may edit this repo concurrently. Follow automatically without extra user prompts:

### 1. Startup check (BEFORE any edit)

Check `git branch --show-current`, `git status --short`, and active worktrees (`.\scripts\wt.ps1 list`):
- **Mode A (`branch != main` or detached HEAD, incl. IDE/Antigravity Worktree)**: Enter **Isolation Mode** here. If detached HEAD, first create a named `--no-track` branch (`feat/<slug>` or `fix/<slug>`).
- **Mode B (`branch == main` + parallel trigger, unless user says `直接改主干` / `不用隔离`)**:
  - Triggers: (1) user mentions `并行`/`隔离`/`开并行分支`/`多对话`/`不要影响主干`; (2) active `.worktrees/` exists on a new task; (3) unexpected uncommitted edits on `main` (never touch them; alert & auto-isolate).
  - Run `.\scripts\wt.ps1 new <slug>` (`-Prefix fix` for bugs) → `<WT_DIR>` (`.worktrees\<slug>`), `--no-track` `<BRANCH>`, `.wt-port` (`8001–8099`). **Strict Path Fence**: all reads/edits/writes target `<WT_DIR>\...` only; Git uses `git -C "<WT_DIR>"`; preview on `<PORT>`; verify zero edits leaked to `<MainRoot>` before commit.
- **Mode C (`branch == main`, clean, no `.worktrees/`, no trigger)**: Work directly on `main`.

### 2. Isolation Mode rules (Mode A & Mode B)

1. **Never touch `main`**: Operate only on `<BRANCH>`.
2. **Scope lock**: Edit only task files. Note shared-infra touches (`overlay-store.js`, `record-integrity.js`, `supabase/schema.sql`, `index.html` shell, core sync in `app.js`) so they merge first.
3. **Avoid merge hotspots**: Do **NOT** edit `README.md`, `开发者须知/*`, `?v=`, `APP_WEB_VERSION`, or `version.json`. Worktrees default to `快速模式` (deferring handoff/commit/push until `同步` or `批量合并`). Only when user explicitly opts out of `快速模式`, write `<WT_DIR>/docs/pending/<branch-slug>.md` (replace `/` with `-`: `所属模块`、`改动摘要`、`Bug 复盘草稿`【Bug 必填现象/根因/防错】、`合并与发布注意事项`), explicitly stage & push `-u origin <BRANCH>`.
4. **Preview & closing**: Serve `<WT_DIR>` on `.wt-port` (`8001–8099`, never `8000`). Report `<WT_DIR>`, `<BRANCH>`, preview URL, and remind user to run `合并上线` / `合并 <BRANCH>` or `批量合并` in `main`.

### 3. Serial & Batch Merge SOP (`合并上线` / `合并 <branch>` / `批量合并` / `同步当前所有 worktree` / `全部同步`)

Triggered in a main-repo `main` conversation (in Mode A separate windows, instruct user to run merge in `main`; Mode B also accepts `合并上线` for its own `<BRANCH>`). Note: `全部同步` defaults to **merging completed worktrees into live `main`** (if ambiguous with pulling rules down into worktrees, clarify first—never silently skip merging). Run strictly in order against `<MainRoot>` on `main`:

- **Batch pre-check & selection gate** (for `批量合并` / `同步当前所有 worktree` / `合并所有 worktree` / `全部同步`, supporting `快速模式` worktrees that skipped `同步`):
  1. Scan all non-`main` worktrees (`.\scripts\wt.ps1 list`) with uncommitted edits or commits ahead of `main`. **Skip and leave untouched any blank or no-code-change worktrees** (do not modify or sync empty/preview-only worktrees).
  2. Flag anomalies / half-finished signs (`node --check` syntax errors on modified `.js`, broken JSON, conflict markers, tiny/incomplete edits, shared-file overlap) AND explicitly surface any external manual actions required (`supabase/schema.sql` SQL Editor execution/seed SQL, `supabase/functions/*` redeploy/Secrets, `android-app/*` Release APK rebuild & reinstall—warning if multiple branches touch native files).
  3. **STOP and ask user to select/confirm** which worktrees to merge (presenting a **brief, plain-Chinese feature summary** per worktree—no code jargon—plus any flagged issues or manual actions) before locking or modifying Git state.
- **Merge & release steps** (single branch or user-selected batch):
  1. **Lock & sync `main`**: Run `.\scripts\wt.ps1 lock -Branch <target-or-batch>` FIRST (if exit code `2`, STOP and report lock holder; ALWAYS `unlock` on exit/abort). Verify clean `main` (never clobber dirty files), then `fetch origin` and `pull --ff-only origin main`.
  2. **Stage & merge**: For each target (shared infra first), if a selected `快速模式` worktree has uncommitted edits, verify no secrets/temp, ensure named branch if detached, explicitly stage intended files, and commit on its branch; then inspect diff + `docs/pending/<branch-slug>.md` (if any) and `git -C "<MainRoot>" merge --no-ff <target>` preserving **both** sides' valid changes.
  2.5. **Cross-module compatibility & lossless legacy data migration audit (mandatory)**: Before bumping versions or pushing, proactively audit how all merged branches interact with each other and with existing features/data:
     - **Lossless legacy data migration**: Whenever any change alters how existing user records are classified, grouped, or rendered (e.g. splitting views, renaming/re-scoping tags/groups, adding boolean flags), ensure an **idempotent migration** seamlessly preserves and maps all pre-upgrade records (covering both local startup—queueing cloud-mode migrated IDs for remote sync—and cloud pull) so zero old records disappear or misclassify, and stamp migration markers on all new-record creation paths.
     - **Cross-module regression sweep**: Audit every cross-module entry point and interaction (e.g. Note→Todo / AI→Todo / voice capture vs Daily signal tags, session token refresh in background async calls, group/tag rename & delete propagation, duplicate/conflicting CSS rules across appended blocks, obsolete UI switches left behind by redesigns, and mobile `pointerup`/swipe ghost-click guards whenever tapping reveals another button underneath).
  3. **Archive docs & Bug Postmortem Gate (once for entire batch)**: Fold all merged changes/pending handoffs into `README.md` and `开发者须知/*` (never skip Bug Postmortem Gate for bug fixes), and `git -C "<MainRoot>" rm` merged pending files.
  4. **Bump `?v=...` & version (once)**: Refresh changed `?v=...` in `index.html`/ES imports, `APP_WEB_VERSION`/`APP_WEB_UPDATED_AT`, and `version.json`.
  5. **Verify (once — BEFORE push)**: Run `node --check` on modified `.js`, **scan all modified ES module `.js` files for duplicate top-level declarations (`const`/`let`/`function`/`class`)** (silent multi-branch merges can introduce duplicate top-level `const` that `node --check` misses on `.js` without `"type":"module"`), validate `version.json`, run overlay/`z-index` audit if UI/CSS changed, run `node tests/integrity.mjs` when applicable, **and run a local browser smoke check (`http://127.0.0.1:8000/` desktop + mobile `390×844`) confirming 0 console/page errors and main content renders cleanly before pushing `main`**.
  6. **Commit, push, clean, archive & unlock**: Explicitly stage intended files (never `git add .`), commit, and `push origin main`. Stop preview servers; remove merged worktrees & local branches (run `.\scripts\wt.ps1 clean <slug>` for `.worktrees/` or `../2026-wt/` worktrees, and `git worktree remove` + `git branch -d` + `git worktree prune` for clean, fully merged external IDE/Antigravity Worktrees); archive each merged worktree's associated Antigravity conversation via `ConversationService/UpdateConversation` (`{"annotations": {"archived": true}}`, using the `conversations` skill); ALWAYS run `.\scripts\wt.ps1 unlock`. Report a **brief, plain-Chinese summary** (what features were merged + what actions were executed, no code jargon) + `https://2633310.xyz/` + a prominent manual action checklist whenever Supabase SQL / Edge Functions / Android APK steps are required.

## Documentation, security & Git rules

- Treat root `README.md` (in Chinese) as source of truth for user features, local setup, publishing, Supabase auth/data, privacy, Android WebView, and APK build/install; update it in the same change. Describe only code/config-verified behavior (mark unverified deployment/account settings as assumptions or ask).
- Schema/RLS/index/Realtime changes: update `supabase/schema.sql` and document required SQL Editor steps, migration, and legacy compatibility in `README.md`. Android wrapper changes: verify start URL, allowed navigation, permissions, storage, app ID, signing, and APK output path before documenting.
- **Mandatory External Action Reminder Gate (SQL / Edge Function / APK)**: Whenever ANY task, worktree overview/summary, handoff, or merge/release touches non-static-web files, you MUST proactively display a dedicated, prominent **「上线/生效前需手动执行清单」** in your reply (never bury it inside a plain file list):
  1. **`supabase/schema.sql`**: Explicitly remind the user to run the updated SQL in **Supabase SQL Editor** and call out any required one-time seed/init SQL (e.g. `insert into public.app_admins`, constraints, RLS, Realtime).
  2. **`supabase/functions/*`**: Explicitly remind the user to redeploy the Edge Function with the exact command (e.g. `supabase functions deploy transcribe --no-verify-jwt`) and list any new/changed Supabase Secrets.
  3. **`android-app/*` or `downloads/*.apk`**: Explicitly remind the user that pushing web files does NOT update the installed Android shell—must rebuild the signed Release APK **after** all native-touching branches are merged (warn when multiple worktrees touch `android-app/`, as an earlier branch's pre-built APK will be stale), bump `versionCode`/`versionName`, refresh `downloads/tianzi-latest.apk` & `version.json` Android metadata, and reinstall on the phone (calling out any new Android system permissions).
- **Secrets ban**: Never put real passwords, Supabase secret/`service_role` keys, access tokens, keystores, or keystore passwords into code, docs, commits, or handoffs (`config.js` publishable key is fine).
- Maintain all four docs in `开发者须知/` (`天资产品功能文档.md`, `天资Bug复盘与防错文档.md`, `天资架构及技术背景简介文档.md`, `天资设计文档.md`) organized by module (`总览`、`知识库`、`小记`、`其他模块`).
- **Mandatory Bug Postmortem Gate**: Every bug fix (including edge-case hardening or regressions) MUST update `开发者须知/天资Bug复盘与防错文档.md` (symptom, root cause, fix/prevention) in the **same change** before commit/final reply (deferred until `同步` in `快速模式`, or drafted in `docs/pending/<branch-slug>.md` in Isolation Mode and folded on `main` merge—never skipped).
- **Commit & push after every change**: Explicitly stage intended files (never blind `git add .`), commit, and push (`origin main` on `main`; `origin <BRANCH>` in Isolation Mode), unless user asks not to or `快速模式` is active.

## Rapid & interactive preview mode (`快速模式` / `预览模式` / `快速预览模式` / `快速预演模式`)

- **Trigger & persistence**: On `main`, default is normal mode; any phrasing like `快速模式` / `快速迭代模式` / `预览模式` / `快速预览模式` / `快速预演模式` / `预演模式` activates it. In any **Worktree / Isolation Mode (Mode A & Mode B)**, `快速模式` is **ON by default** unless the user explicitly opts out (e.g. `不用快速模式` / `关闭快速模式` / `正常模式`). Once active, it persists until `同步` (or `批量合并` in `main`).
- **On enter**: Determine `<target-dir>` & `<port>` (`main` → root on `8000`; isolated worktree → `<WT_DIR>` on `.wt-port` or unused `8001–8099`). Ensure `python -m http.server <port> -d "<target-dir>"` is running as a daemon.
- **Stage 1 — Interactive Scheme Preview (UI / UX / multi-direction requirements)**:
  - For new UI/interaction needs or open design directions (skip straight to Stage 2 only for clear bug fixes or single-option tweaks): propose 2–4 distinct schemes aligned with user ideas, build a standalone interactive HTML sandbox with an incrementing versioned filename at `<target-dir>/.preview/<slug>-v1.html` (`.preview/` is gitignored—never pollute app files before selection; on each sandbox iteration write a new incremented file `<slug>-v2.html`, `<slug>-v3.html`, ... instead of overwriting earlier versions), and open the latest URL `http://127.0.0.1:<port>/.preview/<slug>-v<N>.html` via the `browser` subagent.
  - Every preview sandbox MUST include 4 built-in parts:
    1. **Scheme switcher**: quick left/right or tab switching across complete preset schemes;
    2. **Mix-and-match toggles (`自由混搭开关`)**: independent switches across 4–5 key elements/dimensions so the user can freely derive 10+ hybrid combinations live;
    3. **One-click test scenarios & auto-demos (`一键直达测试场景与自动演示`)**: preset buttons that either load key/edge states (empty, short, long/overflow, active/locked/error, mobile `390×844`) OR directly auto-play replayable interactive flows & animations (e.g. auto-scrolling up/down, simulated tap to open/close a sheet/popup, swipe/transition/motion demos);
    4. **Unobtrusive corner comparison**: a compact/collapsible comparison card in a non-core corner (e.g. bottom-right) summarizing each scheme's trade-offs without blocking the interactive canvas.
  - Wait for the user to pick a scheme or mix-and-match combo before coding into real app files.
- **Stage 2 — Rapid coding & debugging**:
  1. Implement the confirmed scheme fast in `<target-dir>` (bump `?v=` on `main` if needed; never bump `?v=` on isolated branches) and open/preview `http://127.0.0.1:<port>/` via `browser` subagent.
  2. Defer `README.md`, `开发者须知/*`, `docs/pending/*`, `git commit`, and `git push`.
  3. Reply concisely with modified files + numbered key changes, and **always remind**: **当前仍处于快速模式（改动暂未同步文档、未提交/推送）**，可在主干说 **`同步`**，或在并行 Worktree 全部调满意后直接去新建的 `main` 对话一句 **`批量合并`** / **`同步当前所有 worktree`** 统一收口上线。
- **On `同步`**: Review `git status`/`git diff`; complete deferred docs (`main` → `README.md` + `开发者须知/*` incl. Bug Postmortem Gate; isolated branch → `docs/pending/<branch-slug>.md` without touching shared docs/`?v=`); verify, explicitly stage, commit, and push; exit rapid mode. (Parallel Worktrees may skip per-worktree `同步` and consolidate via `批量合并` in `main`.)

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
- **Single source (`overlay-store.js`)**: Route every overlay through `OverlayStore` (`activePopover` singleton + `modalStack`). No private open/close state, raw `.modal-backdrop.hidden = false`, or ad-hoc `click`/`Escape`/`popstate` listeners.
- **Strict Portal & 5-tier `z-index` lock** inside `body > #overlay-portal`: `--z-l2-popover: 200` (`#overlay-popover-root`), `--z-l3-backdrop: 290` (`#overlay-backdrop`), `--z-l3-modal: 300` (`#overlay-modal-root`; in-modal popovers declare `ownerModalId` into `#overlay-modal-popover-root`), `--z-l4-confirm: 400` (`#overlay-confirm-root`), `--z-l5-toast: 500` (`#overlay-toast-root`). Never invent magic overlay `z-index` (`40`, `70`, `9999`); keep content/chrome `< 100` (drag ghosts `< 200`).
- **Hard bans**: NEVER nest a popover in a list card, elevate a card/header with high `z-index`, or embed global-ID overlays (`#kb-node-menu`, `#kb-picker-popover`) inside re-rendered innerHTML templates (create lazily as Portal singletons).
- **Exclusivity & positioning**: New `activePopover` replaces previous; pushing any modal resets `activePopover = null`; close popover before menu actions or UI toggles. Position Portal popovers via `position: fixed` + `getBoundingClientRect()` (viewport clamp & flip); never scope popover CSS to ancestor selectors/`@container` (sync state classes onto popover). Keep `scroll` / outside `pointerdown` / stack-top `Escape` & `popstate` dismiss in `OverlayStore`.
- **Pre-merge checklist**: Audit `styles.css` `z-index` (no magic numbers/card elevation); verify cross-menu exclusion, L3/L4 cascade reset, `390×844` bottom flip, scroll/outside dismiss & stack-top `Escape`/`popstate`.
