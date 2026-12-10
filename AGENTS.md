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
- **Mandatory Bug Postmortem Gate**: Every bug fix (regardless of size, including edge-case hardening or regression fixes) MUST update `开发者须知/天资Bug复盘与防错文档.md` (symptom, root cause, and prevention/fix) in the **same change** before `git commit` or giving the final reply to the user. Never ship a bug-fix commit without updating that file.
- **Commit and Push After Every Change**: After completing any code or documentation change (and passing the Mandatory Bug Postmortem Gate and relevant checks), always stage the modified files explicitly (never blind `git add .` if untracked/sensitive files exist), `git commit`, and `git push` to the remote repository so `https://2633310.xyz/` stays in sync—unless the user explicitly asks not to commit or push.
