-- ============================================================================
-- Reka 0.1.4 Alpha — Takip İlişkisine ve Görülme Durumuna Dayalı Ana Akış Sistemi
-- Non-destructive migration on top of 001..017
-- ============================================================================
-- Kapsam:
--   1. posts tablosuna güvenli content_type / deleted_at / moderation_status alanları
--      ve mevcut Reks kayıtlarının non-destructive backfill'i
--   2. user_mutes (sessize alınan hesaplar) tablosu + RLS + indeksler
--   3. feed_settings (tekrar gösterme süresi vb. sunucu yapılandırması)
--   4. feed_post_views (kullanıcı × gönderi tekil görülme tablosu) + RLS + indeksler
--   5. record_feed_post_views(...) atomik toplu görülme RPC'si
--   6. get_home_feed(p_user_id, p_cursor, p_page_size, ...) 4 aşamalı,
--      cursor tabanlı, reels/short video hariç, güvenli ana akış RPC'si
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. public.posts — içerik türü & silinme/moderasyon sütunları (non-destructive)
-- ----------------------------------------------------------------------------
alter table public.posts
  add column if not exists content_type text not null default 'post',
  add column if not exists deleted_at timestamptz,
  add column if not exists moderation_status text not null default 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'posts_content_type_chk'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_content_type_chk
      check (content_type in ('post', 'reel', 'reks', 'short_video', 'shorts'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'posts_moderation_status_chk'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_moderation_status_chk
      check (moderation_status in ('active', 'hidden', 'removed'));
  end if;
end $$;

-- Mevcut Reks kayıtlarını content_type = 'reel' olarak güvenli biçimde işaretle
-- (Normal çoklu/fotoğraflı gönderilere ve açıkça postType='post' olanlara dokunma)
update public.posts p
set content_type = 'reel'
where p.content_type = 'post'
  and (
    coalesce((p.extras->'reks'->>'isReks')::boolean, false) = true
    or lower(coalesce(p.extras->>'postType', '')) in ('reel', 'reks', 'short_video', 'shorts')
    or (
      lower(coalesce(p.extras->>'postType', '')) <> 'post'
      and (select count(*) from public.post_media pm where pm.post_id = p.id) = 1
      and exists (
        select 1 from public.post_media pm
        where pm.post_id = p.id and pm.media_type = 'video'
      )
    )
  );

-- Performans indeksleri (posts, follows, engelleme, şikâyet)
create index if not exists posts_author_created_idx
  on public.posts (author_id, created_at desc);

create index if not exists posts_home_eligible_created_idx
  on public.posts (content_type, created_at desc, id desc)
  where deleted_at is null and moderation_status = 'active';

create index if not exists follows_follower_following_idx
  on public.follows (follower_id, following_id);

create index if not exists follows_following_follower_idx
  on public.follows (following_id, follower_id);

create index if not exists user_blocks_blocked_blocker_idx
  on public.user_blocks (blocked_id, blocker_id);

create index if not exists content_reports_reporter_post_idx
  on public.content_reports (reporter_id, target_post_id)
  where target_post_id is not null;

create index if not exists likes_user_post_idx
  on public.likes (user_id, post_id);

create index if not exists comments_author_post_idx
  on public.comments (author_id, post_id);

-- ----------------------------------------------------------------------------
-- 2. public.user_mutes — Sessize alınan hesaplar
-- ----------------------------------------------------------------------------
create table if not exists public.user_mutes (
  muter_id uuid not null references public.profiles(id) on delete cascade,
  muted_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (muter_id, muted_id),
  constraint user_mutes_no_self_chk check (muter_id <> muted_id)
);

create index if not exists user_mutes_muter_idx
  on public.user_mutes (muter_id, muted_id);

alter table public.user_mutes enable row level security;

drop policy if exists "user_mutes_select_own" on public.user_mutes;
create policy "user_mutes_select_own"
  on public.user_mutes for select
  to authenticated
  using (auth.uid() = muter_id);

drop policy if exists "user_mutes_insert_own" on public.user_mutes;
create policy "user_mutes_insert_own"
  on public.user_mutes for insert
  to authenticated
  with check (auth.uid() = muter_id and muter_id <> muted_id);

drop policy if exists "user_mutes_delete_own" on public.user_mutes;
create policy "user_mutes_delete_own"
  on public.user_mutes for delete
  to authenticated
  using (auth.uid() = muter_id);

-- ----------------------------------------------------------------------------
-- 3. public.feed_settings — Sunucu tarafından yapılandırılabilir akış ayarları
-- ----------------------------------------------------------------------------
create table if not exists public.feed_settings (
  key text primary key,
  value_int integer,
  value_text text,
  updated_at timestamptz not null default now()
);

insert into public.feed_settings (key, value_int, value_text)
values ('reappear_cooldown_days', 7, 'Görülen gönderilerin tekrar aday olma süresi (gün)')
on conflict (key) do nothing;

alter table public.feed_settings enable row level security;

drop policy if exists "feed_settings_select_authenticated" on public.feed_settings;
create policy "feed_settings_select_authenticated"
  on public.feed_settings for select
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- 4. public.feed_post_views — Gerçek görülme takip tablosu
-- ----------------------------------------------------------------------------
create table if not exists public.feed_post_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  seen_count integer not null default 1 check (seen_count >= 1),
  last_session_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint feed_post_views_user_post_unique unique (user_id, post_id)
);

-- İstenen birleşik indeks + eski görülme sırası indeksi
create index if not exists feed_post_views_user_post_last_seen_idx
  on public.feed_post_views (user_id, post_id, last_seen_at);

create index if not exists feed_post_views_user_last_seen_asc_idx
  on public.feed_post_views (user_id, last_seen_at asc);

drop trigger if exists trg_feed_post_views_touch_updated_at on public.feed_post_views;
create trigger trg_feed_post_views_touch_updated_at
  before update on public.feed_post_views
  for each row
  execute function public.touch_updated_at();

alter table public.feed_post_views enable row level security;

drop policy if exists "feed_post_views_select_own" on public.feed_post_views;
create policy "feed_post_views_select_own"
  on public.feed_post_views for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "feed_post_views_insert_own" on public.feed_post_views;
create policy "feed_post_views_insert_own"
  on public.feed_post_views for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "feed_post_views_update_own" on public.feed_post_views;
create policy "feed_post_views_update_own"
  on public.feed_post_views for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "feed_post_views_delete_own" on public.feed_post_views;
create policy "feed_post_views_delete_own"
  on public.feed_post_views for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. Atomik toplu görülme kaydetme RPC'si (duplicate oluşturmaz, mevcut kaydı günceller)
-- ----------------------------------------------------------------------------
create or replace function public.record_feed_post_views(
  p_post_ids uuid[],
  p_session_id text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_affected integer := 0;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_post_ids is null or array_length(p_post_ids, 1) is null then
    return 0;
  end if;

  insert into public.feed_post_views (
    user_id,
    post_id,
    first_seen_at,
    last_seen_at,
    seen_count,
    last_session_id
  )
  select
    v_uid,
    p.id,
    now(),
    now(),
    1,
    nullif(btrim(coalesce(p_session_id, '')), '')
  from public.posts p
  where p.id = any(p_post_ids)
    and p.deleted_at is null
  on conflict (user_id, post_id) do update
  set
    last_seen_at = now(),
    seen_count = public.feed_post_views.seen_count + 1,
    last_session_id = coalesce(excluded.last_session_id, public.feed_post_views.last_session_id),
    updated_at = now();

  get diagnostics v_affected = row_count;
  return v_affected;
end;
$$;

grant execute on function public.record_feed_post_views(uuid[], text) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Güvenli, 4 Aşamalı, Cursor Tabanlı Ana Akış RPC'si: public.get_home_feed
-- ----------------------------------------------------------------------------
-- Kurallar:
--   * Yalnızca normal postlar (content_type = 'post', reels/reks/short_video/shorts HARİÇ)
--   * Silinmiş, moderasyonca kaldırılmış, engellenmiş (çift yönlü), sessize alınmış,
--     kullanıcıca şikâyet edilmiş ve yetkisiz gizli hesap gönderileri HARİÇ
--   * Aşama 1: Takip edilen kişilerin (ve kendi) görülmemiş postları
--   * Aşama 2: Takip edilmeyen herkese açık hesapların görülmemiş postları
--   * Aşama 3: Cooldown (varsayılan 7 gün) geçmiş görülmüş postlar (en eski görülenden yeniye)
--   * Aşama 4: Acil son havuz (en uzun süredir görülmeyenler, önce takip edilenler sonra keşfet)
--   * Offset yok; birleşik monotonik keyset cursor + p_exclude_post_ids ile tekrarsız sayfalama
-- ----------------------------------------------------------------------------
create or replace function public.get_home_feed(
  p_user_id uuid default null,
  p_cursor jsonb default null,
  p_page_size integer default 12,
  p_session_id text default null,
  p_exclude_post_ids uuid[] default '{}',
  p_cooldown_days integer default null
)
returns table (
  post_id uuid,
  feed_stage smallint,
  rank_score double precision,
  sort_ts double precision,
  created_at timestamptz,
  last_seen_at timestamptz,
  is_followed boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer;
  v_cooldown_days integer;
  v_cooldown_cutoff timestamptz;
  v_cur_stage smallint;
  v_cur_score double precision;
  v_cur_sort_ts double precision;
  v_cur_post_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_user_id is not null and p_user_id <> v_uid then
    raise exception 'FORBIDDEN_FEED_ACCESS' using errcode = '42501';
  end if;

  v_limit := greatest(1, least(coalesce(p_page_size, 12), 25));

  select coalesce(
    p_cooldown_days,
    (select fs.value_int from public.feed_settings fs where fs.key = 'reappear_cooldown_days'),
    7
  )
  into v_cooldown_days;

  v_cooldown_days := greatest(1, least(v_cooldown_days, 365));
  v_cooldown_cutoff := now() - make_interval(days => v_cooldown_days);

  if p_cursor is not null then
    v_cur_stage := nullif(p_cursor->>'stage', '')::smallint;
    v_cur_score := nullif(p_cursor->>'score', '')::double precision;
    v_cur_sort_ts := nullif(p_cursor->>'sort_ts', '')::double precision;
    v_cur_post_id := nullif(p_cursor->>'post_id', '')::uuid;
  end if;

  return query
  with viewer_follows as (
    select f.following_id
    from public.follows f
    where f.follower_id = v_uid
  ),
  blocked_users as (
    select ub.blocked_id as uid from public.user_blocks ub where ub.blocker_id = v_uid
    union
    select ub.blocker_id as uid from public.user_blocks ub where ub.blocked_id = v_uid
  ),
  muted_users as (
    select um.muted_id as uid from public.user_mutes um where um.muter_id = v_uid
  ),
  reported_posts as (
    select cr.target_post_id as pid
    from public.content_reports cr
    where cr.reporter_id = v_uid
      and cr.target_post_id is not null
  ),
  -- Kullanıcının yazarlarla geçmiş etkileşim puanı (beğeni + yorum)
  author_affinity as (
    select
      p_aff.author_id,
      count(*)::double precision as interactions
    from (
      select l.post_id from public.likes l where l.user_id = v_uid
      union all
      select c.post_id from public.comments c where c.author_id = v_uid
    ) acts
    join public.posts p_aff on p_aff.id = acts.post_id
    where p_aff.author_id <> v_uid
    group by p_aff.author_id
  ),
  eligible_posts as (
    select
      p.id as post_id,
      p.author_id,
      p.created_at,
      pr.is_private as author_is_private,
      (
        p.author_id = v_uid
        or exists (select 1 from viewer_follows vf where vf.following_id = p.author_id)
        or (
          (pr.is_private = false or p.author_id = v_uid)
          and exists (
            select 1
            from public.post_collaborators pc
            join viewer_follows vf2 on vf2.following_id = pc.collaborator_id
            where pc.post_id = p.id
              and pc.status = 'accepted'
          )
        )
      ) as is_followed,
      fpv.last_seen_at,
      fpv.last_session_id,
      coalesce(aa.interactions, 0) as author_interactions
    from public.posts p
    join public.profiles pr on pr.id = p.author_id
    left join public.feed_post_views fpv
      on fpv.user_id = v_uid and fpv.post_id = p.id
    left join author_affinity aa
      on aa.author_id = p.author_id
    where
      -- 1) YALNIZCA NORMAL POSTLAR (Reels / Reks / Shorts / Short video KESİNLİKLE HARİÇ)
      p.content_type = 'post'
      and coalesce((p.extras->'reks'->>'isReks')::boolean, false) = false
      and lower(coalesce(p.extras->>'postType', 'post')) not in ('reel', 'reks', 'short_video', 'shorts')
      -- 2) Silinmemiş & moderasyonca aktif
      and p.deleted_at is null
      and p.moderation_status = 'active'
      -- 3) Engelli / sessize alınmış / şikâyet edilmiş içerikler hariç
      and not exists (select 1 from blocked_users bu where bu.uid = p.author_id)
      and not exists (select 1 from muted_users mu where mu.uid = p.author_id)
      and not exists (select 1 from reported_posts rp where rp.pid = p.id)
      -- 4) Gizli hesap erişim kuralı (yetkisiz gizli hesap gönderileri hariç)
      and (
        p.author_id = v_uid
        or pr.is_private = false
        or exists (select 1 from viewer_follows vf where vf.following_id = p.author_id)
      )
      -- 5) Bu oturumda önceki sayfalarda zaten verilmiş gönderiler tekrar gelmesin
      and not (p.id = any(coalesce(p_exclude_post_ids, '{}')))
  ),
  staged as (
    select
      ep.post_id,
      ep.created_at,
      ep.last_seen_at,
      ep.last_session_id,
      ep.is_followed,
      case
        when ep.is_followed and ep.last_seen_at is null then 1::smallint
        when (not ep.is_followed) and ep.author_is_private = false and ep.last_seen_at is null then 2::smallint
        when ep.last_seen_at is not null
          and ep.last_seen_at <= v_cooldown_cutoff
          and (p_session_id is null or coalesce(ep.last_session_id, '') <> p_session_id)
          then 3::smallint
        else 4::smallint
      end as feed_stage,
      ep.author_interactions
    from eligible_posts ep
  ),
  like_counts as (
    select l.post_id, count(*)::double precision as cnt
    from public.likes l
    where l.post_id in (select st.post_id from staged st where st.feed_stage in (1, 2))
    group by l.post_id
  ),
  comment_counts as (
    select c.post_id, count(*)::double precision as cnt
    from public.comments c
    where c.post_id in (select st.post_id from staged st where st.feed_stage in (1, 2))
    group by c.post_id
  ),
  save_counts as (
    select sp.post_id, count(*)::double precision as cnt
    from public.saved_posts sp
    where sp.post_id in (select st.post_id from staged st where st.feed_stage in (1, 2))
    group by sp.post_id
  ),
  repost_counts as (
    select prp.post_id, count(*)::double precision as cnt
    from public.post_reposts prp
    where prp.post_id in (select st.post_id from staged st where st.feed_stage in (1, 2))
    group by prp.post_id
  ),
  scored as (
    select
      s.post_id,
      s.feed_stage,
      s.created_at,
      s.last_seen_at,
      s.is_followed,
      extract(epoch from s.created_at)::double precision as sort_ts,
      case
        when s.feed_stage in (1, 2) then
          (
            -- Güncellik (yeni paylaşılanlar güçlü biçimde öne çıkar; takip edilen gönderiler gizlenmez)
            (100.0 / power(greatest(0.1, extract(epoch from (now() - s.created_at)) / 3600.0) + 1.5, 0.55))
            -- Takip edilen yazarla etkileşim düzeyi (Aşama 1)
            + case when s.feed_stage = 1 then least(22.0, ln(1.0 + s.author_interactions) * 8.0) else 0.0 end
            -- Topluluk etkileşimi (beğeni + yorum + kaydetme + paylaşım/repost)
            + least(
                20.0,
                ln(
                  1.0
                  + coalesce(lc.cnt, 0.0)
                  + coalesce(cc.cnt, 0.0) * 2.0
                  + coalesce(sc_cnt.cnt, 0.0) * 2.0
                  + coalesce(rc.cnt, 0.0) * 2.0
                ) * 4.5
              )
          )::double precision
        else
          -- Aşama 3 & Aşama 4:
          -- Aynı oturumda az önce görülenler en sona; önce takip edilen hesaplar, sonra en eski görülenden yeniye
          (
            (case
              when p_session_id is not null and coalesce(s.last_session_id, '') = p_session_id then 0.0
              else 10000000000000.0
            end)
            + (case when s.is_followed then 1000000000000.0 else 0.0 end)
            - coalesce(extract(epoch from s.last_seen_at), 0.0)
          )::double precision
      end as rank_score
    from staged s
    left join like_counts lc on lc.post_id = s.post_id
    left join comment_counts cc on cc.post_id = s.post_id
    left join save_counts sc_cnt on sc_cnt.post_id = s.post_id
    left join repost_counts rc on rc.post_id = s.post_id
  )
  select
    sc.post_id,
    sc.feed_stage,
    sc.rank_score,
    sc.sort_ts,
    sc.created_at,
    sc.last_seen_at,
    sc.is_followed
  from scored sc
  where
    v_cur_stage is null
    or (
      sc.feed_stage > v_cur_stage
      or (
        sc.feed_stage = v_cur_stage
        and (
          sc.rank_score < v_cur_score
          or (
            sc.rank_score = v_cur_score
            and (
              sc.sort_ts < v_cur_sort_ts
              or (sc.sort_ts = v_cur_sort_ts and sc.post_id < v_cur_post_id)
            )
          )
        )
      )
    )
  order by
    sc.feed_stage asc,
    sc.rank_score desc,
    sc.sort_ts desc,
    sc.post_id desc
  limit v_limit;
end;
$$;

grant execute on function public.get_home_feed(uuid, jsonb, integer, text, uuid[], integer) to authenticated;
