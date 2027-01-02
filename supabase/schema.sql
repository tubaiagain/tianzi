-- Run in the Supabase SQL Editor. Every row belongs to exactly one authenticated user.
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('knowledge', 'notes', 'skills', 'assets', 'novels', 'todos', 'daily')),
  title text not null check (char_length(title) between 1 and 120),
  content text not null default '',
  tags text[] not null default '{}',
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep this constraint in sync when adding a new entry kind. Safe to rerun on existing projects.
alter table public.entries drop constraint if exists entries_kind_check;
alter table public.entries add constraint entries_kind_check
  check (kind in ('knowledge', 'notes', 'skills', 'assets', 'novels', 'todos', 'daily'));

alter table public.entries enable row level security;
revoke all on table public.entries from anon, authenticated;
grant select, insert, update, delete on table public.entries to authenticated;

drop policy if exists "Users can read their own entries" on public.entries;
create policy "Users can read their own entries"
  on public.entries for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own entries" on public.entries;
create policy "Users can create their own entries"
  on public.entries for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own entries" on public.entries;
create policy "Users can update their own entries"
  on public.entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own entries" on public.entries;
create policy "Users can delete their own entries"
  on public.entries for delete to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists entries_user_kind_updated_idx
  on public.entries (user_id, kind, updated_at desc);

-- Novel books, volumes, chapters, and reference materials are distinguished
-- by fields in entries.data; legacy chapters remain valid with no entityType.
create index if not exists entries_novel_book_entity_idx
  on public.entries (user_id, (data ->> 'bookId'), (data ->> 'entityType'))
  where kind = 'novels';

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note_tags text[] not null default array['随笔']::text[],
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;
revoke all on table public.user_settings from anon, authenticated;
grant select, insert, update on public.user_settings to authenticated;

drop policy if exists "Users can read their own settings" on public.user_settings;
create policy "Users can read their own settings"
  on public.user_settings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own settings" on public.user_settings;
create policy "Users can create their own settings"
  on public.user_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own settings" on public.user_settings;
create policy "Users can update their own settings"
  on public.user_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'entries'
  ) then
    alter publication supabase_realtime add table public.entries;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_settings'
  ) then
    alter publication supabase_realtime add table public.user_settings;
  end if;
end $$;
