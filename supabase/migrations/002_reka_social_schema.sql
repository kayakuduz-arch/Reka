-- ============================================================================
-- Reka 0.1.2 — Sosyal Akış, Profil, 5'li Fotoğraf Galerisi, Gönderiler & Hikâyeler
-- Non-destructive migration on top of 001_reka_auth_schema.sql
-- ============================================================================

-- 1. Helper function: accurate word counter (spaces, tabs, newlines, multiple spaces)
create or replace function public.count_words(p_text text)
returns integer
language sql
immutable
as $$
  select case
    when p_text is null or btrim(p_text) = '' then 0
    else coalesce(array_length(regexp_split_to_array(btrim(p_text), '\s+'), 1), 0)
  end;
$$;

grant execute on function public.count_words(text) to anon, authenticated;

-- 2. Extend existing public.profiles non-destructively
alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists avatar_path text,
  add column if not exists website text not null default '',
  add column if not exists onboarding_completed boolean not null default true;

-- Enforce 1,000-word biography limit at database level (not just client-side)
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_bio_max_1000_words_chk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_bio_max_1000_words_chk
      check (public.count_words(bio) <= 1000);
  end if;
end $$;

-- 3. Profile Photos (max 5 photos per user, positions 1..5, position 1 = primary avatar)
create table if not exists public.profile_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  position smallint not null check (position between 1 and 5),
  created_at timestamptz not null default now(),

  constraint profile_photos_user_position_unique unique (user_id, position)
    deferrable initially deferred
);

create index if not exists profile_photos_user_id_idx
  on public.profile_photos (user_id, position);

-- Enforce max 5 profile photos per user
create or replace function public.enforce_max_profile_photos()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.profile_photos
  where user_id = new.user_id;

  if v_count >= 5 then
    raise exception 'MAX_PROFILE_PHOTOS_EXCEEDED' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_max_profile_photos on public.profile_photos;
create trigger trg_enforce_max_profile_photos
  before insert on public.profile_photos
  for each row
  execute function public.enforce_max_profile_photos();

-- Keep profiles.avatar_path synced with position 1 photo (or null when none left)
create or replace function public.sync_primary_avatar_path()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_primary_path text;
begin
  v_uid := coalesce(new.user_id, old.user_id);

  select storage_path into v_primary_path
  from public.profile_photos
  where user_id = v_uid
  order by position asc
  limit 1;

  update public.profiles
  set avatar_path = v_primary_path,
      updated_at = now()
  where id = v_uid;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_primary_avatar_path on public.profile_photos;
create trigger trg_sync_primary_avatar_path
  after insert or update or delete on public.profile_photos
  for each row
  execute function public.sync_primary_avatar_path();

-- Safe RPC: Reorder user's profile photos atomically (1..N)
create or replace function public.reorder_profile_photos(p_photo_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owned_count integer;
  v_total_count integer;
  v_idx integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_photo_ids is null or array_length(p_photo_ids, 1) is null then
    return;
  end if;

  if array_length(p_photo_ids, 1) > 5 then
    raise exception 'MAX_PROFILE_PHOTOS_EXCEEDED' using errcode = '23514';
  end if;

  select count(*) into v_total_count
  from public.profile_photos
  where user_id = v_uid;

  select count(*) into v_owned_count
  from public.profile_photos
  where user_id = v_uid
    and id = any(p_photo_ids);

  if v_owned_count <> array_length(p_photo_ids, 1) or v_owned_count <> v_total_count then
    raise exception 'INVALID_PHOTO_ORDER' using errcode = '42501';
  end if;

  set constraints profile_photos_user_position_unique deferred;

  for v_idx in 1..array_length(p_photo_ids, 1) loop
    update public.profile_photos
    set position = v_idx
    where id = p_photo_ids[v_idx]
      and user_id = v_uid;
  end loop;
end;
$$;

grant execute on function public.reorder_profile_photos(uuid[]) to authenticated;

-- Safe RPC: Delete a profile photo and compact remaining positions to 1..N-1
create or replace function public.delete_profile_photo(p_photo_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted_path text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  delete from public.profile_photos
  where id = p_photo_id
    and user_id = v_uid
  returning storage_path into v_deleted_path;

  if v_deleted_path is null then
    raise exception 'PHOTO_NOT_FOUND_OR_FORBIDDEN' using errcode = '42501';
  end if;

  set constraints profile_photos_user_position_unique deferred;

  with ranked as (
    select id, row_number() over (order by position asc, created_at asc) as new_pos
    from public.profile_photos
    where user_id = v_uid
  )
  update public.profile_photos pp
  set position = ranked.new_pos
  from ranked
  where pp.id = ranked.id;

  return v_deleted_path;
end;
$$;

grant execute on function public.delete_profile_photo(uuid) to authenticated;

-- 4. Follows
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (follower_id, following_id),
  constraint follows_no_self_follow_chk check (follower_id <> following_id)
);

create index if not exists follows_following_id_idx on public.follows (following_id);
create index if not exists follows_follower_id_idx on public.follows (follower_id);

-- 5. Posts
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  caption text not null default '',
  location text not null default '',
  comments_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_author_created_idx on public.posts (author_id, created_at desc);
create index if not exists posts_created_at_idx on public.posts (created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_posts_touch_updated_at on public.posts;
create trigger trg_posts_touch_updated_at
  before update on public.posts
  for each row
  execute function public.touch_updated_at();

-- 6. Post Media (max 10 items per post)
create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  storage_path text not null,
  media_type text not null check (media_type in ('image', 'video')),
  aspect_ratio text not null default 'original' check (aspect_ratio in ('1:1', '4:5', 'original')),
  position smallint not null check (position between 1 and 10),

  constraint post_media_post_position_unique unique (post_id, position)
);

create index if not exists post_media_post_id_idx on public.post_media (post_id, position);

create or replace function public.enforce_max_post_media()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.post_media
  where post_id = new.post_id;

  if v_count >= 10 then
    raise exception 'MAX_POST_MEDIA_EXCEEDED' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_max_post_media on public.post_media;
create trigger trg_enforce_max_post_media
  before insert on public.post_media
  for each row
  execute function public.enforce_max_post_media();

-- 7. Likes (unique per user & post)
create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, post_id)
);

create index if not exists likes_post_id_idx on public.likes (post_id);

-- 8. Comments
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comments_post_created_idx on public.comments (post_id, created_at asc);

drop trigger if exists trg_comments_touch_updated_at on public.comments;
create trigger trg_comments_touch_updated_at
  before update on public.comments
  for each row
  execute function public.touch_updated_at();

-- 9. Saved Posts (strictly private to saver)
create table if not exists public.saved_posts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, post_id)
);

create index if not exists saved_posts_user_created_idx on public.saved_posts (user_id, created_at desc);

-- 10. Stories (24-hour auto-expiry)
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  media_type text not null check (media_type in ('image', 'video')),
  filter_name text not null default 'none' check (filter_name in ('none', 'buz', 'sis', 'acik_gokyuzu', 'celik')),
  elements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists stories_author_expires_idx on public.stories (author_id, expires_at desc);
create index if not exists stories_expires_at_idx on public.stories (expires_at desc);

create or replace function public.enforce_story_24h_expiry()
returns trigger
language plpgsql
as $$
begin
  if new.created_at is null then
    new.created_at := now();
  end if;
  new.expires_at := new.created_at + interval '24 hours';
  return new;
end;
$$;

drop trigger if exists trg_enforce_story_24h_expiry on public.stories;
create trigger trg_enforce_story_24h_expiry
  before insert on public.stories
  for each row
  execute function public.enforce_story_24h_expiry();

-- 11. Story Views (unique per viewer & story)
create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),

  primary key (story_id, viewer_id)
);

create index if not exists story_views_story_id_idx on public.story_views (story_id, viewed_at desc);

-- 12. Non-destructive safety draft tables (Reports & Blocks)
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_post_id uuid references public.posts(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  reason text not null default 'Uygunsuz içerik',
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self_chk check (blocker_id <> blocked_id)
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.profile_photos enable row level security;
alter table public.follows enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.saved_posts enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.content_reports enable row level security;
alter table public.user_blocks enable row level security;

-- profile_photos
drop policy if exists "profile_photos_select_all" on public.profile_photos;
create policy "profile_photos_select_all"
  on public.profile_photos for select
  to authenticated, anon
  using (true);

drop policy if exists "profile_photos_insert_own" on public.profile_photos;
create policy "profile_photos_insert_own"
  on public.profile_photos for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "profile_photos_update_own" on public.profile_photos;
create policy "profile_photos_update_own"
  on public.profile_photos for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "profile_photos_delete_own" on public.profile_photos;
create policy "profile_photos_delete_own"
  on public.profile_photos for delete
  to authenticated
  using (auth.uid() = user_id);

-- follows
drop policy if exists "follows_select_authenticated" on public.follows;
create policy "follows_select_authenticated"
  on public.follows for select
  to authenticated
  using (true);

drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own"
  on public.follows for insert
  to authenticated
  with check (auth.uid() = follower_id and follower_id <> following_id);

drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own"
  on public.follows for delete
  to authenticated
  using (auth.uid() = follower_id);

-- posts
drop policy if exists "posts_select_authenticated" on public.posts;
create policy "posts_select_authenticated"
  on public.posts for select
  to authenticated
  using (true);

drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own"
  on public.posts for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own"
  on public.posts for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own"
  on public.posts for delete
  to authenticated
  using (auth.uid() = author_id);

-- post_media
drop policy if exists "post_media_select_authenticated" on public.post_media;
create policy "post_media_select_authenticated"
  on public.post_media for select
  to authenticated
  using (true);

drop policy if exists "post_media_insert_own_post" on public.post_media;
create policy "post_media_insert_own_post"
  on public.post_media for insert
  to authenticated
  with check (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

drop policy if exists "post_media_update_own_post" on public.post_media;
create policy "post_media_update_own_post"
  on public.post_media for update
  to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

drop policy if exists "post_media_delete_own_post" on public.post_media;
create policy "post_media_delete_own_post"
  on public.post_media for delete
  to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

-- likes
drop policy if exists "likes_select_authenticated" on public.likes;
create policy "likes_select_authenticated"
  on public.likes for select
  to authenticated
  using (true);

drop policy if exists "likes_insert_own" on public.likes;
create policy "likes_insert_own"
  on public.likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "likes_delete_own" on public.likes;
create policy "likes_delete_own"
  on public.likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- comments
drop policy if exists "comments_select_authenticated" on public.comments;
create policy "comments_select_authenticated"
  on public.comments for select
  to authenticated
  using (true);

drop policy if exists "comments_insert_own_when_enabled" on public.comments;
create policy "comments_insert_own_when_enabled"
  on public.comments for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.posts p
      where p.id = post_id and p.comments_disabled = false
    )
  );

drop policy if exists "comments_update_own" on public.comments;
create policy "comments_update_own"
  on public.comments for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "comments_delete_own_or_post_author" on public.comments;
create policy "comments_delete_own_or_post_author"
  on public.comments for delete
  to authenticated
  using (
    auth.uid() = author_id
    or exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

-- saved_posts (strictly owner-only)
drop policy if exists "saved_posts_select_own" on public.saved_posts;
create policy "saved_posts_select_own"
  on public.saved_posts for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "saved_posts_insert_own" on public.saved_posts;
create policy "saved_posts_insert_own"
  on public.saved_posts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "saved_posts_delete_own" on public.saved_posts;
create policy "saved_posts_delete_own"
  on public.saved_posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- stories (only active non-expired stories are readable)
drop policy if exists "stories_select_active" on public.stories;
create policy "stories_select_active"
  on public.stories for select
  to authenticated
  using (expires_at > now());

drop policy if exists "stories_insert_own" on public.stories;
create policy "stories_insert_own"
  on public.stories for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "stories_update_own" on public.stories;
create policy "stories_update_own"
  on public.stories for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "stories_delete_own" on public.stories;
create policy "stories_delete_own"
  on public.stories for delete
  to authenticated
  using (auth.uid() = author_id);

-- story_views (viewer can see own view record; story author can see who viewed their story)
drop policy if exists "story_views_select_viewer_or_author" on public.story_views;
create policy "story_views_select_viewer_or_author"
  on public.story_views for select
  to authenticated
  using (
    auth.uid() = viewer_id
    or exists (
      select 1 from public.stories s
      where s.id = story_id and s.author_id = auth.uid()
    )
  );

drop policy if exists "story_views_insert_own_active" on public.story_views;
create policy "story_views_insert_own_active"
  on public.story_views for insert
  to authenticated
  with check (
    auth.uid() = viewer_id
    and exists (
      select 1 from public.stories s
      where s.id = story_id and s.expires_at > now()
    )
  );

-- content_reports & user_blocks (strictly owner-only draft moderation records)
drop policy if exists "content_reports_select_own" on public.content_reports;
create policy "content_reports_select_own"
  on public.content_reports for select
  to authenticated
  using (auth.uid() = reporter_id);

drop policy if exists "content_reports_insert_own" on public.content_reports;
create policy "content_reports_insert_own"
  on public.content_reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "user_blocks_select_own" on public.user_blocks;
create policy "user_blocks_select_own"
  on public.user_blocks for select
  to authenticated
  using (auth.uid() = blocker_id);

drop policy if exists "user_blocks_insert_own" on public.user_blocks;
create policy "user_blocks_insert_own"
  on public.user_blocks for insert
  to authenticated
  with check (auth.uid() = blocker_id and blocker_id <> blocked_id);

drop policy if exists "user_blocks_delete_own" on public.user_blocks;
create policy "user_blocks_delete_own"
  on public.user_blocks for delete
  to authenticated
  using (auth.uid() = blocker_id);
