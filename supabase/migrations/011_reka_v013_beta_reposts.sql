-- ============================================================================
-- Reka 0.1.3 Beta — Repost, Repost Notu & Repost Üzerinden Beğeni Bildirimleri
-- ============================================================================

create table if not exists public.post_reposts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 120),
  music_label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create index if not exists idx_post_reposts_user_created
  on public.post_reposts (user_id, created_at desc);

create index if not exists idx_post_reposts_post
  on public.post_reposts (post_id, created_at desc);

create table if not exists public.repost_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  reposter_id uuid not null references public.profiles(id) on delete cascade,
  liker_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, reposter_id, liker_id),
  check (reposter_id <> liker_id)
);

create index if not exists idx_repost_likes_reposter_created
  on public.repost_likes (reposter_id, created_at desc);

-- ============================================================================
-- RLS Politikaları
-- ============================================================================
alter table public.post_reposts enable row level security;
alter table public.repost_likes enable row level security;

drop policy if exists "post_reposts_select_auth" on public.post_reposts;
create policy "post_reposts_select_auth"
  on public.post_reposts for select
  to authenticated
  using (true);

drop policy if exists "post_reposts_insert_own" on public.post_reposts;
create policy "post_reposts_insert_own"
  on public.post_reposts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "post_reposts_update_own" on public.post_reposts;
create policy "post_reposts_update_own"
  on public.post_reposts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "post_reposts_delete_own" on public.post_reposts;
create policy "post_reposts_delete_own"
  on public.post_reposts for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "repost_likes_select_own" on public.repost_likes;
create policy "repost_likes_select_own"
  on public.repost_likes for select
  to authenticated
  using (auth.uid() = reposter_id or auth.uid() = liker_id);

drop policy if exists "repost_likes_insert_liker" on public.repost_likes;
create policy "repost_likes_insert_liker"
  on public.repost_likes for insert
  to authenticated
  with check (auth.uid() = liker_id and liker_id <> reposter_id);

drop policy if exists "repost_likes_delete_liker" on public.repost_likes;
create policy "repost_likes_delete_liker"
  on public.repost_likes for delete
  to authenticated
  using (auth.uid() = liker_id);

-- Realtime yayınına ekle (hata verirse sessizce atla)
do $$
begin
  alter publication supabase_realtime add table public.repost_likes;
exception
  when duplicate_object or undefined_object then null;
end $$;
