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
