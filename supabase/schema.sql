-- Run in the Supabase SQL Editor. Every row belongs to exactly one authenticated user.
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('knowledge', 'notes', 'skills', 'assets', 'novels', 'todos')),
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
  check (kind in ('knowledge', 'notes', 'skills', 'assets', 'novels', 'todos'));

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

-- Login device management: tracks active devices per user, custom aliases,
-- activity timestamps, and remote single-device revocation.
create table if not exists public.user_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 80),
  session_id text not null default '' check (char_length(session_id) <= 80),
  device_name text not null default '' check (char_length(device_name) <= 80),
  custom_name text not null default '' check (char_length(custom_name) <= 40),
  device_type text not null default 'desktop' check (device_type in ('desktop', 'android_app', 'mobile_web', 'tablet')),
  client_info text not null default '' check (char_length(client_info) <= 120),
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, device_id)
);

alter table public.user_devices enable row level security;
revoke all on table public.user_devices from anon, authenticated;
grant select, insert, update, delete on table public.user_devices to authenticated;

drop policy if exists "Users can read their own devices" on public.user_devices;
create policy "Users can read their own devices"
  on public.user_devices for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can register their own devices" on public.user_devices;
create policy "Users can register their own devices"
  on public.user_devices for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own devices" on public.user_devices;
create policy "Users can update their own devices"
  on public.user_devices for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own devices" on public.user_devices;
create policy "Users can delete their own devices"
  on public.user_devices for delete to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists user_devices_user_active_idx
  on public.user_devices (user_id, last_active_at desc);

-- Marks a specific device as revoked and best-effort deletes its GoTrue session
-- from auth.sessions when a valid session_id UUID was recorded.
create or replace function public.revoke_user_device_session(target_device_id text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_session_id text;
begin
  if v_uid is null or target_device_id is null or char_length(trim(target_device_id)) = 0 then
    return false;
  end if;

  select session_id into v_session_id
  from public.user_devices
  where user_id = v_uid and device_id = target_device_id;

  if not found then
    return false;
  end if;

  update public.user_devices
  set revoked_at = now()
  where user_id = v_uid and device_id = target_device_id;

  if v_session_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    begin
      delete from auth.sessions
      where id = v_session_id::uuid and user_id = v_uid;
    exception when others then
      -- Fall back cleanly to Realtime client-side revocation if auth.sessions is restricted.
      null;
    end;
  end if;

  return true;
end;
$$;

revoke all on function public.revoke_user_device_session(text) from public, anon;
grant execute on function public.revoke_user_device_session(text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_devices'
  ) then
    alter publication supabase_realtime add table public.user_devices;
  end if;
end $$;
