-- ============================================================================
-- Reka 0.1.6 — Hikâye Stüdyosu, 30 Filtre, Hikâye Beğenme & Hikâye Yorumları
-- Non-destructive migration on top of 001..005
-- ============================================================================

-- 1. Remove old 5-filter CHECK constraint on public.stories so all 30+ filters work
do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.stories'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%filter_name%'
  loop
    execute format('alter table public.stories drop constraint if exists %I', v_con.conname);
  end loop;
end $$;

-- 2. Extend public.stories with optional caption, music_label, and audience
alter table public.stories
  add column if not exists caption text not null default '',
  add column if not exists music_label text not null default '',
  add column if not exists audience text not null default 'everyone';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'stories_audience_check'
      and conrelid = 'public.stories'::regclass
  ) then
    alter table public.stories
      add constraint stories_audience_check
      check (audience in ('everyone', 'close_friends'));
  end if;
end $$;

-- 3. Story Likes (one like per user per story)
create table if not exists public.story_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, story_id)
);

create index if not exists story_likes_story_id_idx
  on public.story_likes (story_id, created_at desc);

alter table public.story_likes enable row level security;

drop policy if exists "story_likes_select_authenticated" on public.story_likes;
create policy "story_likes_select_authenticated"
  on public.story_likes for select
  to authenticated
  using (true);

drop policy if exists "story_likes_insert_own" on public.story_likes;
create policy "story_likes_insert_own"
  on public.story_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "story_likes_delete_own" on public.story_likes;
create policy "story_likes_delete_own"
  on public.story_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- 4. Story Comments
create table if not exists public.story_comments (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists story_comments_story_created_idx
  on public.story_comments (story_id, created_at asc);

alter table public.story_comments enable row level security;

drop policy if exists "story_comments_select_authenticated" on public.story_comments;
create policy "story_comments_select_authenticated"
  on public.story_comments for select
  to authenticated
  using (true);

drop policy if exists "story_comments_insert_own" on public.story_comments;
create policy "story_comments_insert_own"
  on public.story_comments for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "story_comments_delete_author_or_story_owner" on public.story_comments;
create policy "story_comments_delete_author_or_story_owner"
  on public.story_comments for delete
  to authenticated
  using (
    auth.uid() = author_id
    or exists (
      select 1 from public.stories s
      where s.id = story_id and s.author_id = auth.uid()
    )
  );

-- 5. Refresh PostgREST schema cache immediately so story_likes & story_comments work right away
notify pgrst, 'reload schema';
