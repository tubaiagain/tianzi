# Agent maintenance instructions

## Keep the handoff documentation current

- Treat the root `README.md` as the source of truth for current user-facing features, local setup, production publishing, Supabase authentication and data behavior, privacy guidance, Android WebView behavior, and APK build/install details.
- When a change affects any of those areas, update `README.md` in the same change. Do not defer documentation updates to a later task.
- Before editing documentation, inspect the current implementation and describe only behavior verified in code or configuration. If a deployment or account setting cannot be verified from the repository, mark it as an assumption or ask the user instead of presenting it as code-enforced fact.
- When changing database schema, RLS, indexes, or Realtime setup, update `supabase/schema.sql` and document any required Supabase SQL Editor action, data migration, and legacy compatibility in `README.md`.
- When changing the Android wrapper, verify its start URL, allowed navigation, permissions, local storage behavior, application ID, signing expectations, and APK output path against the Android project before documenting them.
- Never put real passwords, Supabase secret or `service_role` keys, access tokens, signing keystores, or keystore passwords into source files, documentation, commits, or agent handoff notes. The browser-safe Supabase publishable key may remain in `config.js`.
- Keep `README.md` in Chinese for the project owner. Update links and file paths when the project structure changes.
