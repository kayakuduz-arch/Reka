-- ============================================================================
-- Reka 0.1.1 — Authentication & Profile Database Schema Migration
-- Target: Supabase PostgreSQL (Auth + RLS + Server-Side Validation)
-- ============================================================================

-- 1. Public social profiles table (safe fields only; NO birth_date or email)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_format_chk check (
    username = lower(username)
    and username ~ '^[a-z0-9._]{3,30}$'
  ),
  constraint profiles_display_name_length_chk check (
    char_length(btrim(display_name)) between 2 and 50
  )
);

-- Unique case-insensitive index on username
create unique index if not exists profiles_username_lower_unique_idx
  on public.profiles (lower(username));

-- Exact unique constraint/index for direct lookups
create unique index if not exists profiles_username_unique_idx
  on public.profiles (username);

-- 2. Private user data table (strictly accessible only to the account owner)
create table if not exists public.user_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  birth_date date not null,
  account_created_at timestamptz not null default now(),
  auth_provider text not null,

  constraint user_private_birth_date_not_future_chk check (
    birth_date <= current_date
  ),
  constraint user_private_min_age_13_chk check (
    birth_date <= (current_date - interval '13 years')::date
  ),
  constraint user_private_auth_provider_chk check (
    auth_provider in ('email', 'google')
  )
);

-- 3. Trigger function: keep profiles.updated_at in sync & protect created_at
create or replace function public.handle_profiles_before_update()
returns trigger
language plpgsql
as $$
begin
  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be modified' using errcode = '42501';
  end if;

  new.username := lower(btrim(new.username));
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_before_update on public.profiles;
create trigger trg_profiles_before_update
  before update on public.profiles
  for each row
  execute function public.handle_profiles_before_update();

-- 4. Trigger function: enforce immutability of account_created_at & auth_provider
create or replace function public.handle_user_private_before_update()
returns trigger
language plpgsql
as $$
begin
  if new.account_created_at is distinct from old.account_created_at then
    raise exception 'account_created_at cannot be modified' using errcode = '42501';
  end if;

  if new.auth_provider is distinct from old.auth_provider then
    raise exception 'auth_provider cannot be modified' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_user_private_before_update on public.user_private;
create trigger trg_user_private_before_update
  before update on public.user_private
  for each row
  execute function public.handle_user_private_before_update();

-- 5. Trigger function: auto-provision profile & private record on auth.users insert
--    Uses server-side auth.users.created_at (never trusts client clock).
--    For Google OAuth users who don't yet have username/birth_date in metadata,
--    rows are created via public.complete_user_profile() during onboarding.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_username text;
  v_display_name text;
  v_birth_date_raw text;
  v_birth_date date;
  v_provider text;
  v_avatar_url text;
  v_server_created_at timestamptz;
begin
  v_server_created_at := coalesce(new.created_at, now());

  v_provider := lower(coalesce(new.raw_app_meta_data ->> 'provider', 'email'));
  if v_provider <> 'google' then
    v_provider := 'email';
  end if;

  v_username := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_display_name := btrim(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  ));
  v_birth_date_raw := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'birth_date', '')), '');
  v_avatar_url := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture',
    ''
  )), '');

  -- Only auto-create when full required signup metadata is provided (email flow)
  if v_username = '' or v_birth_date_raw is null then
    return new;
  end if;

  if v_username !~ '^[a-z0-9._]{3,30}$' then
    raise exception 'INVALID_USERNAME' using errcode = '22023';
  end if;

  if char_length(v_display_name) < 2 or char_length(v_display_name) > 50 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  begin
    v_birth_date := v_birth_date_raw::date;
  exception when others then
    raise exception 'INVALID_BIRTH_DATE' using errcode = '22023';
  end;

  if v_birth_date > current_date then
    raise exception 'BIRTH_DATE_IN_FUTURE' using errcode = '22023';
  end if;

  if v_birth_date > (current_date - interval '13 years')::date then
    raise exception 'UNDERAGE_USER' using errcode = '22023';
  end if;

  insert into public.profiles (id, username, display_name, avatar_url, created_at, updated_at)
  values (new.id, v_username, v_display_name, v_avatar_url, v_server_created_at, v_server_created_at)
  on conflict (id) do nothing;

  insert into public.user_private (user_id, birth_date, account_created_at, auth_provider)
  values (new.id, v_birth_date, v_server_created_at, v_provider)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

-- 6. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.user_private enable row level security;

-- Profiles policies: social read allowed, insert/update restricted to owner
drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- User private policies: strictly owner-only read, insert, and update
drop policy if exists "user_private_select_own" on public.user_private;
create policy "user_private_select_own"
  on public.user_private
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_private_insert_own" on public.user_private;
create policy "user_private_insert_own"
  on public.user_private
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_private_update_own" on public.user_private;
create policy "user_private_update_own"
  on public.user_private
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Safe RPC: Check username availability without exposing user records
create or replace function public.is_username_available(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_clean text;
  v_exists boolean;
begin
  v_clean := lower(btrim(coalesce(p_username, '')));

  if v_clean = '' or char_length(v_clean) < 3 or char_length(v_clean) > 30 then
    return jsonb_build_object(
      'available', false,
      'reason', 'length'
    );
  end if;

  if v_clean !~ '^[a-z0-9._]{3,30}$' then
    return jsonb_build_object(
      'available', false,
      'reason', 'format'
    );
  end if;

  select exists (
    select 1
    from public.profiles p
    where lower(p.username) = v_clean
      and (auth.uid() is null or p.id <> auth.uid())
  )
  into v_exists;

  return jsonb_build_object(
    'available', not v_exists,
    'reason', case when v_exists then 'taken' else 'ok' end
  );
end;
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;

-- 8. Safe RPC: Complete profile after Google OAuth (or finish missing profile)
--    Server determines account_created_at and auth_provider from auth.users.
create or replace function public.complete_user_profile(
  p_username text,
  p_display_name text,
  p_birth_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_username text;
  v_clean_display_name text;
  v_auth_user record;
  v_provider text;
  v_avatar_url text;
  v_server_created_at timestamptz;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  v_clean_username := lower(btrim(coalesce(p_username, '')));
  v_clean_display_name := btrim(coalesce(p_display_name, ''));

  if v_clean_username !~ '^[a-z0-9._]{3,30}$' then
    raise exception 'INVALID_USERNAME' using errcode = '22023';
  end if;

  if char_length(v_clean_display_name) < 2 or char_length(v_clean_display_name) > 50 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  if p_birth_date is null then
    raise exception 'INVALID_BIRTH_DATE' using errcode = '22023';
  end if;

  if p_birth_date > current_date then
    raise exception 'BIRTH_DATE_IN_FUTURE' using errcode = '22023';
  end if;

  if p_birth_date > (current_date - interval '13 years')::date then
    raise exception 'UNDERAGE_USER' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.profiles
    where lower(username) = v_clean_username
      and id <> v_uid
  ) then
    raise exception 'USERNAME_TAKEN' using errcode = '23505';
  end if;

  select id, created_at, raw_app_meta_data, raw_user_meta_data
  into v_auth_user
  from auth.users
  where id = v_uid;

  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_server_created_at := coalesce(v_auth_user.created_at, now());
  v_provider := lower(coalesce(v_auth_user.raw_app_meta_data ->> 'provider', 'email'));
  if v_provider <> 'google' then
    v_provider := 'email';
  end if;

  v_avatar_url := nullif(btrim(coalesce(
    v_auth_user.raw_user_meta_data ->> 'avatar_url',
    v_auth_user.raw_user_meta_data ->> 'picture',
    ''
  )), '');

  insert into public.profiles (id, username, display_name, avatar_url, created_at, updated_at)
  values (v_uid, v_clean_username, v_clean_display_name, v_avatar_url, v_server_created_at, now())
  on conflict (id) do update
  set username = excluded.username,
      display_name = excluded.display_name,
      avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
      updated_at = now();

  insert into public.user_private (user_id, birth_date, account_created_at, auth_provider)
  values (v_uid, p_birth_date, v_server_created_at, v_provider)
  on conflict (user_id) do update
  set birth_date = excluded.birth_date;

  return jsonb_build_object(
    'status', 'ok',
    'user_id', v_uid,
    'username', v_clean_username,
    'display_name', v_clean_display_name,
    'auth_provider', v_provider,
    'account_created_at', v_server_created_at
  );
end;
$$;

grant execute on function public.complete_user_profile(text, text, date) to authenticated;

-- 9. Safe RPC: Fetch authenticated user's linked providers for conflict guidance
create or replace function public.get_my_auth_providers()
returns text[]
language sql
security definer
set search_path = auth
as $$
  select coalesce(array_agg(distinct provider), array[]::text[])
  from auth.identities
  where user_id = auth.uid();
$$;

grant execute on function public.get_my_auth_providers() to authenticated;
