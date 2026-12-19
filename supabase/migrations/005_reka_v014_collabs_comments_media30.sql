-- ============================================================================
-- Reka 0.1.4 — 30 Medya Desteği, Ortak Paylaşım (Katkıda Bulunanlar),
--              Yorum Beğenme, Yorum Yanıtlama, Kişi Etiketleme & AI Etiketi
-- Non-destructive migration on top of 001..004
-- ============================================================================

-- 1. Increase post_media limit from 10 to 30
alter table public.post_media
  drop constraint if exists post_media_position_check;

alter table public.post_media
  add constraint post_media_position_check check (position between 1 and 30);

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

  if v_count >= 30 then
    raise exception 'MAX_POST_MEDIA_EXCEEDED' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- 2. Extend posts with AI label & optional prompt/poll metadata
alter table public.posts
  add column if not exists is_ai_generated boolean not null default false,
  add column if not exists music_label text not null default '',
  add column if not exists extras jsonb not null default '{}'::jsonb;

-- 3. Nested comment replies (parent_comment_id)
alter table public.comments
  add column if not exists parent_comment_id uuid references public.comments(id) on delete cascade;

create index if not exists comments_parent_id_idx
  on public.comments (parent_comment_id);

-- 4. Comment likes
create table if not exists public.comment_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.comments(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, comment_id)
);

create index if not exists comment_likes_comment_id_idx
  on public.comment_likes (comment_id);

alter table public.comment_likes enable row level security;

drop policy if exists "comment_likes_select_authenticated" on public.comment_likes;
create policy "comment_likes_select_authenticated"
  on public.comment_likes for select
  to authenticated
  using (true);

drop policy if exists "comment_likes_insert_own" on public.comment_likes;
create policy "comment_likes_insert_own"
  on public.comment_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "comment_likes_delete_own" on public.comment_likes;
create policy "comment_likes_delete_own"
  on public.comment_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- 5. Post Collaborators ("Ortak Paylaşım / Katkıda Bulunanlar")
create table if not exists public.post_collaborators (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  collaborator_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,

  constraint post_collaborators_unique unique (post_id, collaborator_id),
  constraint post_collaborators_no_self_chk check (inviter_id <> collaborator_id)
);

create index if not exists post_collaborators_post_idx
  on public.post_collaborators (post_id, status);

create index if not exists post_collaborators_collab_idx
  on public.post_collaborators (collaborator_id, status, created_at desc);

alter table public.post_collaborators enable row level security;

drop policy if exists "post_collaborators_select_visible" on public.post_collaborators;
create policy "post_collaborators_select_visible"
  on public.post_collaborators for select
  to authenticated
  using (
    status = 'accepted'
    or auth.uid() = inviter_id
    or auth.uid() = collaborator_id
  );

drop policy if exists "post_collaborators_insert_post_author" on public.post_collaborators;
create policy "post_collaborators_insert_post_author"
  on public.post_collaborators for insert
  to authenticated
  with check (
    auth.uid() = inviter_id
    and inviter_id <> collaborator_id
    and exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

drop policy if exists "post_collaborators_update_collaborator" on public.post_collaborators;
create policy "post_collaborators_update_collaborator"
  on public.post_collaborators for update
  to authenticated
  using (auth.uid() = collaborator_id)
  with check (auth.uid() = collaborator_id);

drop policy if exists "post_collaborators_delete_involved" on public.post_collaborators;
create policy "post_collaborators_delete_involved"
  on public.post_collaborators for delete
  to authenticated
  using (auth.uid() = inviter_id or auth.uid() = collaborator_id);

create or replace function public.respond_post_collaboration(
  p_post_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_updated integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_accept then
    update public.post_collaborators
    set status = 'accepted',
        responded_at = now()
    where post_id = p_post_id
      and collaborator_id = v_uid
      and status = 'pending';
  else
    delete from public.post_collaborators
    where post_id = p_post_id
      and collaborator_id = v_uid
      and status = 'pending';
  end if;

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'COLLAB_INVITE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

grant execute on function public.respond_post_collaboration(uuid, boolean) to authenticated;

-- 6. Post Tags ("Kişileri etiketle" -> powers Etiketlenenler tab)
create table if not exists public.post_tags (
  post_id uuid not null references public.posts(id) on delete cascade,
  tagged_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (post_id, tagged_user_id)
);

create index if not exists post_tags_user_idx
  on public.post_tags (tagged_user_id, created_at desc);

alter table public.post_tags enable row level security;

drop policy if exists "post_tags_select_authenticated" on public.post_tags;
create policy "post_tags_select_authenticated"
  on public.post_tags for select
  to authenticated
  using (true);

drop policy if exists "post_tags_insert_post_author" on public.post_tags;
create policy "post_tags_insert_post_author"
  on public.post_tags for insert
  to authenticated
  with check (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

drop policy if exists "post_tags_delete_author_or_tagged" on public.post_tags;
create policy "post_tags_delete_author_or_tagged"
  on public.post_tags for delete
  to authenticated
  using (
    auth.uid() = tagged_user_id
    or exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );
