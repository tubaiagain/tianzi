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

-- ============================================================================
-- Internal beta protection: owner/admin allowlist, storage usage monitor,
-- and hard database guard blocking Base64 media uploads & oversized rows
-- for non-admin accounts.
--
-- After running this script, add your own admin email(s) once in SQL Editor:
--   insert into public.app_admins (email, note)
--   values (lower('your-owner-email@example.com'), 'owner')
--   on conflict (email) do nothing;
-- ============================================================================

create table if not exists public.app_admins (
  email text primary key check (email = lower(trim(email)) and char_length(email) between 3 and 254),
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;
revoke all on table public.app_admins from public, anon, authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from auth.users u
    join public.app_admins a on lower(trim(u.email)) = a.email
    where u.id = auth.uid()
      and u.email is not null
  );
$$;

revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.get_account_entitlements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_is_admin boolean := false;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  v_is_admin := public.is_app_admin();
  return jsonb_build_object(
    'is_admin', v_is_admin,
    'can_upload_media', v_is_admin,
    'can_use_paid_voice', v_is_admin,
    'max_entry_bytes', case when v_is_admin then null else 524288 end
  );
end;
$$;

revoke all on function public.get_account_entitlements() from public, anon;
grant execute on function public.get_account_entitlements() to authenticated;

create or replace function public.get_db_storage_usage()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth
as $$
declare
  v_limit_bytes bigint := 524288000; -- Supabase Free Plan 500 MiB DB quota
  v_warn_percent integer := 75;
  v_db_bytes bigint := 0;
  v_entries_bytes bigint := 0;
  v_entries_rows bigint := 0;
  v_total_users bigint := 0;
  v_active_users bigint := 0;
  v_top_users jsonb := '[]'::jsonb;
begin
  if not public.is_app_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_db_bytes := pg_database_size(current_database());
  v_entries_bytes := pg_total_relation_size('public.entries');
  select count(*) into v_entries_rows from public.entries;
  select count(*) into v_total_users from auth.users;
  select count(distinct user_id) into v_active_users from public.entries;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'email', coalesce(u.email, left(s.user_id::text, 8)),
        'is_admin', (a.email is not null),
        'rows', s.row_count,
        'payload_bytes', s.payload_bytes,
        'last_active_at', s.last_active_at
      )
      order by (a.email is not null) desc, s.payload_bytes desc
    ),
    '[]'::jsonb
  )
  into v_top_users
  from (
    select
      e.user_id,
      count(*) as row_count,
      coalesce(sum(octet_length(coalesce(e.content, '')) + octet_length(coalesce(e.data::text, ''))), 0)::bigint as payload_bytes,
      max(e.updated_at) as last_active_at
    from public.entries e
    group by e.user_id
    order by payload_bytes desc
    limit 50
  ) s
  left join auth.users u on u.id = s.user_id
  left join public.app_admins a on u.email is not null and lower(trim(u.email)) = a.email;

  return jsonb_build_object(
    'db_bytes', v_db_bytes,
    'limit_bytes', v_limit_bytes,
    'usage_percent', round((v_db_bytes::numeric / v_limit_bytes::numeric) * 100.0, 1),
    'warn_percent', v_warn_percent,
    'entries_bytes', v_entries_bytes,
    'entries_rows', v_entries_rows,
    'total_users', v_total_users,
    'active_users', v_active_users,
    'top_users', v_top_users,
    'checked_at', now()
  );
end;
$$;

revoke all on function public.get_db_storage_usage() from public, anon;
grant execute on function public.get_db_storage_usage() to authenticated;

create or replace function public.enforce_entry_storage_guard()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_content text := coalesce(new.content, '');
  v_data_text text := coalesce(new.data::text, '');
  v_payload_bytes integer := 0;
begin
  -- Allow direct SQL Editor / service-role migrations
  if auth.uid() is null then
    return new;
  end if;

  -- Owner / admin accounts remain unrestricted
  if public.is_app_admin() then
    return new;
  end if;

  -- Block local Base64 images, audio, or video from being stored in Postgres JSONB/text
  if v_content ~* 'data:(image|audio|video)/' or v_data_text ~* 'data:(image|audio|video)/' then
    raise exception 'TIANZI_MEDIA_UPLOAD_RESTRICTED: 内测阶段暂不支持上传本地图片或音频，请使用外链图片或纯文字'
      using errcode = 'P0001';
  end if;

  -- Cap single-row payload for non-admin accounts at 512 KB to prevent accidental/malicious bloat
  v_payload_bytes := octet_length(v_content) + octet_length(v_data_text);
  if v_payload_bytes > 524288 then
    raise exception 'TIANZI_ENTRY_TOO_LARGE: 单条记录体积超出内测限制（512KB），请精简内容或拆分文档'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists entries_storage_guard_trg on public.entries;
create trigger entries_storage_guard_trg
  before insert or update on public.entries
  for each row
  execute function public.enforce_entry_storage_guard();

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
