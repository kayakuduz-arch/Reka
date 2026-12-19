-- ============================================================================
-- Reka — İçerik Üreticisi Başvuru Sistemi & 3 Hesap Türü (user | creator | admin)
-- Yönetici hesapları: miko, ferviussu
-- Mevcut hesap, takipçiler, mesajlar ve içerikler korunarak yalnızca account_type değişir.
-- ============================================================================

-- 1. profiles tablosuna account_type alanı (yalnızca 3 hesap türü)
alter table public.profiles
  add column if not exists account_type text not null default 'user';

alter table public.profiles
  drop constraint if exists profiles_account_type_chk;

alter table public.profiles
  add constraint profiles_account_type_chk
  check (account_type in ('user', 'creator', 'admin'));

-- miko ve ferviussu hesaplarını otomatik Yönetici yap
update public.profiles
set account_type = 'admin'
where lower(username) in ('miko', 'ferviussu')
  and account_type is distinct from 'admin';

create index if not exists profiles_account_type_idx
  on public.profiles (account_type);

-- 2. Yönetici yetki kontrolü fonksiyonu
create or replace function public.is_reka_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = coalesce(p_uid, auth.uid())
      and (
        p.account_type = 'admin'
        or lower(p.username) in ('miko', 'ferviussu')
      )
  );
$$;

grant execute on function public.is_reka_admin(uuid) to authenticated;

-- 3. account_type güvenlik tetikleyicisi
--    - miko / ferviussu her zaman 'admin' kalır
--    - Normal kullanıcı kendi account_type alanını doğrudan değiştiremez
create or replace function public.enforce_profile_account_type()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(new.username, '')) in ('miko', 'ferviussu') then
    new.account_type := 'admin';
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.account_type is null or new.account_type not in ('user', 'creator', 'admin') then
      new.account_type := 'user';
    elsif new.account_type <> 'user'
      and auth.uid() is not null
      and coalesce(current_setting('app.bypass_account_type_guard', true), '') <> '1'
      and not public.is_reka_admin(auth.uid())
    then
      new.account_type := 'user';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.account_type is distinct from old.account_type then
    if auth.uid() is not null
      and coalesce(current_setting('app.bypass_account_type_guard', true), '') <> '1'
      and not public.is_reka_admin(auth.uid())
    then
      raise exception 'account_type yalnızca yönetici onayı ile değiştirilebilir' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_account_type on public.profiles;
create trigger trg_enforce_profile_account_type
  before insert or update on public.profiles
  for each row
  execute function public.enforce_profile_account_type();

-- 4. İçerik Üreticisi Başvuruları Tablosu
create table if not exists public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  category text not null default '',
  pitch text not null default '' check (char_length(pitch) <= 1000),
  portfolio_links text not null default '' check (char_length(portfolio_links) <= 500),
  registration_snapshot jsonb not null default '{}'::jsonb,
  profile_snapshot jsonb not null default '{}'::jsonb,
  content_snapshot jsonb not null default '{}'::jsonb,
  reviewer_id uuid references public.profiles(id) on delete set null,
  review_note text not null default '' check (char_length(review_note) <= 500),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Aynı kullanıcının aynı anda yalnızca 1 adet 'pending' (İnceleniyor) başvurusu olabilir
create unique index if not exists creator_applications_one_pending_uidx
  on public.creator_applications (user_id)
  where status = 'pending';

create index if not exists creator_applications_status_created_idx
  on public.creator_applications (status, created_at desc);

create index if not exists creator_applications_user_created_idx
  on public.creator_applications (user_id, created_at desc);

alter table public.creator_applications enable row level security;

drop policy if exists "creator_apps_select_own_or_admin" on public.creator_applications;
create policy "creator_apps_select_own_or_admin"
  on public.creator_applications for select to authenticated
  using (user_id = auth.uid() or public.is_reka_admin(auth.uid()));

drop policy if exists "creator_apps_insert_own" on public.creator_applications;
create policy "creator_apps_insert_own"
  on public.creator_applications for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "creator_apps_update_admin" on public.creator_applications;
create policy "creator_apps_update_admin"
  on public.creator_applications for update to authenticated
  using (public.is_reka_admin(auth.uid()))
  with check (public.is_reka_admin(auth.uid()));

-- 5. RPC: Normal Kullanıcı İçerik Üreticisi Başvurusu Gönderir
create or replace function public.submit_creator_application(
  p_category text default '',
  p_pitch text default '',
  p_portfolio_links text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_private record;
  v_auth record;
  v_existing_id uuid;
  v_followers_count integer := 0;
  v_following_count integer := 0;
  v_posts_count integer := 0;
  v_regular_posts_count integer := 0;
  v_short_videos_count integer := 0;
  v_stories_count integer := 0;
  v_video_posts_count integer := 0;
  v_reposts_count integer := 0;
  v_account_created_at timestamptz;
  v_account_age_days integer := 0;
  v_reg_snap jsonb;
  v_prof_snap jsonb;
  v_content_snap jsonb;
  v_app public.creator_applications;
  v_admin record;
begin
  if v_uid is null then
    raise exception 'Oturum bulunamadı' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profil bulunamadı' using errcode = 'P0002';
  end if;

  if v_profile.account_type = 'admin' or lower(v_profile.username) in ('miko', 'ferviussu') then
    raise exception 'Yönetici hesapları içerik üreticisi başvurusu yapamaz' using errcode = 'P0001';
  end if;

  if v_profile.account_type = 'creator' then
    raise exception 'Hesabın zaten İçerik Üreticisi statüsünde' using errcode = 'P0001';
  end if;

  select id into v_existing_id
  from public.creator_applications
  where user_id = v_uid and status = 'pending'
  limit 1;

  if v_existing_id is not null then
    raise exception 'Zaten incelenen bir başvurun bulunuyor' using errcode = '23505';
  end if;

  if char_length(btrim(coalesce(p_pitch, ''))) < 15 then
    raise exception 'Kendini ve içeriklerini en az 15 karakter ile tanıtmalısın' using errcode = '22023';
  end if;

  select * into v_private from public.user_private where user_id = v_uid;
  select id, email, phone, email_confirmed_at, created_at, last_sign_in_at, raw_user_meta_data
    into v_auth
  from auth.users
  where id = v_uid;

  select count(*) into v_followers_count from public.follows where following_id = v_uid;
  select count(*) into v_following_count from public.follows where follower_id = v_uid;
  select count(*) into v_posts_count from public.posts where author_id = v_uid;
  select count(*) into v_stories_count from public.stories where author_id = v_uid;
  select count(distinct pm.post_id) into v_video_posts_count
    from public.post_media pm
    join public.posts p on p.id = pm.post_id
    where p.author_id = v_uid and pm.media_type = 'video';

  -- Kısa video (Reks) ve normal gönderi sayılarını ayır
  select count(*) into v_short_videos_count
  from public.posts p
  where p.author_id = v_uid
    and (
      coalesce(p.caption, '') like '%"isReks":true%'
      or coalesce(p.caption, '') like '%"postType":"reel"%'
      or (
        exists (select 1 from public.post_media pm where pm.post_id = p.id and pm.media_type = 'video')
        and (select count(*) from public.post_media pm where pm.post_id = p.id) = 1
      )
    );
  v_regular_posts_count := greatest(0, v_posts_count - v_short_videos_count);

  v_account_created_at := coalesce(v_private.account_created_at, v_auth.created_at, v_profile.created_at, now());
  v_account_age_days := greatest(0, floor(extract(epoch from (now() - v_account_created_at)) / 86400)::integer);

  -- Zorunlu başvuru şartları: en az 5 kısa video, 3 hikâye, 5 gönderi ve 14 günlük hesap yaşı
  if v_short_videos_count < 5 then
    raise exception 'Başvuru için en az 5 kısa video paylaşmış olmalısın (mevcut: %)', v_short_videos_count using errcode = 'P0001';
  end if;
  if v_stories_count < 3 then
    raise exception 'Başvuru için en az 3 hikâye (story) paylaşmış olmalısın (mevcut: %)', v_stories_count using errcode = 'P0001';
  end if;
  if v_regular_posts_count < 5 then
    raise exception 'Başvuru için en az 5 gönderi paylaşmış olmalısın (mevcut: %)', v_regular_posts_count using errcode = 'P0001';
  end if;
  if v_account_age_days < 14 then
    raise exception 'Başvuru için hesabının açılışından en az 2 hafta (14 gün) geçmiş olmalı (mevcut: % gün)', v_account_age_days using errcode = 'P0001';
  end if;
  begin
    select count(*) into v_reposts_count from public.post_reposts where user_id = v_uid;
  exception when undefined_table then
    v_reposts_count := 0;
  end;

  v_reg_snap := jsonb_build_object(
    'email', coalesce(v_auth.email, ''),
    'phone', coalesce(v_auth.phone, ''),
    'email_confirmed_at', v_auth.email_confirmed_at,
    'auth_created_at', v_auth.created_at,
    'last_sign_in_at', v_auth.last_sign_in_at,
    'birth_date', v_private.birth_date,
    'auth_provider', coalesce(v_private.auth_provider, 'email'),
    'account_created_at', coalesce(v_private.account_created_at, v_profile.created_at),
    'username', v_profile.username,
    'display_name', v_profile.display_name
  );

  v_prof_snap := jsonb_build_object(
    'id', v_profile.id,
    'username', v_profile.username,
    'display_name', v_profile.display_name,
    'bio', coalesce(v_profile.bio, ''),
    'website', coalesce(v_profile.website, ''),
    'avatar_url', v_profile.avatar_url,
    'avatar_path', v_profile.avatar_path,
    'banner_path', v_profile.banner_path,
    'is_private', coalesce(v_profile.is_private, false),
    'followers_count', v_followers_count,
    'following_count', v_following_count,
    'posts_count', v_posts_count,
    'stories_count', v_stories_count
  );

  v_content_snap := jsonb_build_object(
    'posts_count', v_posts_count,
    'stories_count', v_stories_count,
    'video_posts_count', v_video_posts_count,
    'reposts_count', v_reposts_count
  );

  insert into public.creator_applications (
    user_id,
    status,
    category,
    pitch,
    portfolio_links,
    registration_snapshot,
    profile_snapshot,
    content_snapshot
  ) values (
    v_uid,
    'pending',
    btrim(coalesce(p_category, '')),
    btrim(coalesce(p_pitch, '')),
    btrim(coalesce(p_portfolio_links, '')),
    v_reg_snap,
    v_prof_snap,
    v_content_snap
  )
  returning * into v_app;

  -- Yöneticilere yeni başvuru bildirimi gönder
  for v_admin in
    select id from public.profiles
    where (account_type = 'admin' or lower(username) in ('miko', 'ferviussu'))
      and id <> v_uid
  loop
    begin
      insert into public.notifications (
        recipient_id,
        actor_id,
        category,
        notif_type,
        title,
        body,
        dedupe_key,
        metadata
      ) values (
        v_admin.id,
        v_uid,
        'followers',
        'mention',
        'Yeni İçerik Üreticisi Başvurusu',
        'İçerik Üreticisi olmak için başvuru gönderdi.',
        'creator_app_new:' || v_app.id::text,
        jsonb_build_object(
          'creator_kind', 'creator_application_new',
          'application_id', v_app.id,
          'applicant_username', v_profile.username,
          'category', v_app.category
        )
      )
      on conflict (recipient_id, dedupe_key) where dedupe_key is not null do nothing;
    exception when others then
      null;
    end;
  end loop;

  return to_jsonb(v_app);
end;
$$;

grant execute on function public.submit_creator_application(text, text, text) to authenticated;

-- 6. RPC: Yönetici Başvuru Listesini Çeker
create or replace function public.admin_list_creator_applications(
  p_status text default 'all'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_result jsonb;
begin
  if not public.is_reka_admin(auth.uid()) then
    raise exception 'Bu alana yalnızca yöneticiler erişebilir' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_obj order by created_at desc), '[]'::jsonb)
  into v_result
  from (
    select
      a.created_at,
      jsonb_build_object(
        'id', a.id,
        'user_id', a.user_id,
        'status', a.status,
        'category', a.category,
        'pitch', a.pitch,
        'portfolio_links', a.portfolio_links,
        'review_note', a.review_note,
        'reviewer_id', a.reviewer_id,
        'reviewed_at', a.reviewed_at,
        'created_at', a.created_at,
        'updated_at', a.updated_at,
        'registration_snapshot', a.registration_snapshot,
        'profile_snapshot', a.profile_snapshot,
        'content_snapshot', a.content_snapshot,
        'applicant', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'display_name', p.display_name,
          'avatar_url', p.avatar_url,
          'avatar_path', p.avatar_path,
          'banner_path', p.banner_path,
          'bio', coalesce(p.bio, ''),
          'website', coalesce(p.website, ''),
          'is_private', coalesce(p.is_private, false),
          'account_type', p.account_type,
          'created_at', p.created_at
        ),
        'live_counts', jsonb_build_object(
          'followers', (select count(*) from public.follows f where f.following_id = a.user_id),
          'following', (select count(*) from public.follows f where f.follower_id = a.user_id),
          'posts', (select count(*) from public.posts po where po.author_id = a.user_id),
          'stories', (select count(*) from public.stories st where st.author_id = a.user_id)
        )
      ) as row_obj
    from public.creator_applications a
    join public.profiles p on p.id = a.user_id
    where (p_status = 'all' or a.status = p_status)
    order by a.created_at desc
    limit 200
  ) sub;

  return v_result;
end;
$$;

grant execute on function public.admin_list_creator_applications(text) to authenticated;

-- 7. RPC: Yönetici Tek Bir Başvurunun Tam İnceleme Dosyasını Çeker
--    (Kayıt bilgileri, profil bilgileri, gönderiler, hikâyeler, kısa videolar/reks, videolar, notlar, repostlar)
create or replace function public.admin_get_creator_application_dossier(
  p_application_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_app public.creator_applications;
  v_profile record;
  v_private record;
  v_auth record;
  v_posts jsonb := '[]'::jsonb;
  v_stories jsonb := '[]'::jsonb;
  v_notes jsonb := '[]'::jsonb;
  v_reposts jsonb := '[]'::jsonb;
  v_followers_count integer := 0;
  v_following_count integer := 0;
begin
  if not public.is_reka_admin(auth.uid()) then
    raise exception 'Bu alana yalnızca yöneticiler erişebilir' using errcode = '42501';
  end if;

  select * into v_app from public.creator_applications where id = p_application_id;
  if not found then
    raise exception 'Başvuru bulunamadı' using errcode = 'P0002';
  end if;

  select * into v_profile from public.profiles where id = v_app.user_id;
  select * into v_private from public.user_private where user_id = v_app.user_id;
  select id, email, phone, email_confirmed_at, created_at, last_sign_in_at
    into v_auth
  from auth.users
  where id = v_app.user_id;

  select count(*) into v_followers_count from public.follows where following_id = v_app.user_id;
  select count(*) into v_following_count from public.follows where follower_id = v_app.user_id;

  -- Gönderiler + medyaları + beğeni/yorum sayıları (Reks/kısa videolar & normal videolar dahil)
  select coalesce(jsonb_agg(post_obj order by created_at desc), '[]'::jsonb)
  into v_posts
  from (
    select
      po.created_at,
      jsonb_build_object(
        'id', po.id,
        'caption', po.caption,
        'location', po.location,
        'created_at', po.created_at,
        'likes_count', (select count(*) from public.likes l where l.post_id = po.id),
        'comments_count', (select count(*) from public.comments c where c.post_id = po.id),
        'media', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', pm.id,
              'storage_path', pm.storage_path,
              'media_type', pm.media_type,
              'aspect_ratio', pm.aspect_ratio,
              'position', pm.position
            ) order by pm.position asc
          )
          from public.post_media pm
          where pm.post_id = po.id
        ), '[]'::jsonb)
      ) as post_obj
    from public.posts po
    where po.author_id = v_app.user_id
    order by po.created_at desc
    limit 80
  ) psub;

  -- Hikâyeler (aktif + arşivlenmiş tüm hikâyeler)
  select coalesce(jsonb_agg(story_obj order by created_at desc), '[]'::jsonb)
  into v_stories
  from (
    select
      st.created_at,
      jsonb_build_object(
        'id', st.id,
        'storage_path', st.storage_path,
        'media_type', st.media_type,
        'filter_name', st.filter_name,
        'created_at', st.created_at,
        'expires_at', st.expires_at,
        'is_active', (st.expires_at > now())
      ) as story_obj
    from public.stories st
    where st.author_id = v_app.user_id
    order by st.created_at desc
    limit 60
  ) ssub;

  -- Notlar
  begin
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'body', n.body,
        'audience', n.audience,
        'created_at', n.created_at,
        'expires_at', n.expires_at
      ) order by n.created_at desc
    ), '[]'::jsonb)
    into v_notes
    from public.notes n
    where n.author_id = v_app.user_id;
  exception when undefined_table then
    v_notes := '[]'::jsonb;
  end;

  -- Repostlar
  begin
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'post_id', r.post_id,
        'note', r.note,
        'music_label', r.music_label,
        'created_at', r.created_at
      ) order by r.created_at desc
    ), '[]'::jsonb)
    into v_reposts
    from (
      select id, post_id, note, music_label, created_at
      from public.post_reposts
      where user_id = v_app.user_id
      order by created_at desc
      limit 30
    ) r;
  exception when undefined_table then
    v_reposts := '[]'::jsonb;
  end;

  return jsonb_build_object(
    'application', to_jsonb(v_app),
    'registration', jsonb_build_object(
      'email', coalesce(v_auth.email, v_app.registration_snapshot ->> 'email', ''),
      'phone', coalesce(v_auth.phone, v_app.registration_snapshot ->> 'phone', ''),
      'email_confirmed_at', v_auth.email_confirmed_at,
      'auth_created_at', coalesce(v_auth.created_at, v_profile.created_at),
      'last_sign_in_at', v_auth.last_sign_in_at,
      'birth_date', coalesce(v_private.birth_date::text, v_app.registration_snapshot ->> 'birth_date', ''),
      'auth_provider', coalesce(v_private.auth_provider, v_app.registration_snapshot ->> 'auth_provider', 'email'),
      'account_created_at', coalesce(v_private.account_created_at, v_profile.created_at)
    ),
    'profile', jsonb_build_object(
      'id', v_profile.id,
      'username', v_profile.username,
      'display_name', v_profile.display_name,
      'bio', coalesce(v_profile.bio, ''),
      'website', coalesce(v_profile.website, ''),
      'avatar_url', v_profile.avatar_url,
      'avatar_path', v_profile.avatar_path,
      'banner_path', v_profile.banner_path,
      'is_private', coalesce(v_profile.is_private, false),
      'account_type', v_profile.account_type,
      'created_at', v_profile.created_at,
      'followers_count', v_followers_count,
      'following_count', v_following_count
    ),
    'posts', v_posts,
    'stories', v_stories,
    'notes', v_notes,
    'reposts', v_reposts
  );
end;
$$;

grant execute on function public.admin_get_creator_application_dossier(uuid) to authenticated;

-- 8. RPC: Yönetici Başvuruyu Onayla veya Reddet
create or replace function public.admin_review_creator_application(
  p_application_id uuid,
  p_decision text,
  p_review_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_app public.creator_applications;
  v_clean_note text := btrim(coalesce(p_review_note, ''));
  v_notif_title text;
  v_notif_body text;
  v_creator_kind text;
  v_next_account_type text;
begin
  if not public.is_reka_admin(v_admin_id) then
    raise exception 'Bu işlemi yalnızca yöneticiler yapabilir' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Geçersiz karar: yalnızca approved veya rejected olabilir' using errcode = '22023';
  end if;

  select * into v_app from public.creator_applications where id = p_application_id;
  if not found then
    raise exception 'Başvuru bulunamadı' using errcode = 'P0002';
  end if;

  update public.creator_applications
  set
    status = p_decision,
    reviewer_id = v_admin_id,
    review_note = v_clean_note,
    reviewed_at = now(),
    updated_at = now()
  where id = p_application_id
  returning * into v_app;

  if p_decision = 'approved' then
    -- Mevcut hesap, takipçiler, mesajlar ve içerikler korunarak yalnızca hesap türü değişir
    perform set_config('app.bypass_account_type_guard', '1', true);
    update public.profiles
    set account_type = 'creator'
    where id = v_app.user_id
      and account_type <> 'admin';

    v_creator_kind := 'creator_approved';
    v_notif_title := 'İçerik Üreticisi Başvurun Onaylandı';
    v_notif_body := 'İçerik Üreticisi başvurun onaylandı! Artık hesabın İçerik Üreticisi rozetine sahip.';
  else
    v_creator_kind := 'creator_rejected';
    v_notif_title := 'İçerik Üreticisi Başvurun Reddedildi';
    v_notif_body := case
      when char_length(v_clean_note) > 0
        then 'İçerik Üreticisi başvurun reddedildi: ' || v_clean_note
      else 'İçerik Üreticisi başvurun şu an için onaylanmadı. İçeriklerini geliştirip tekrar başvurabilirsin.'
    end;
  end if;

  select account_type into v_next_account_type
  from public.profiles
  where id = v_app.user_id;

  -- Kullanıcıya bildirim gönder
  begin
    insert into public.notifications (
      recipient_id,
      actor_id,
      category,
      notif_type,
      title,
      body,
      dedupe_key,
      metadata
    ) values (
      v_app.user_id,
      v_admin_id,
      'followers',
      'mention',
      v_notif_title,
      v_notif_body,
      v_creator_kind || ':' || v_app.id::text || ':' || extract(epoch from now())::bigint::text,
      jsonb_build_object(
        'creator_kind', v_creator_kind,
        'application_id', v_app.id,
        'review_note', v_clean_note
      )
    );
  exception when others then
    null;
  end;

  return jsonb_build_object(
    'application', to_jsonb(v_app),
    'account_type', coalesce(v_next_account_type, 'user')
  );
end;
$$;

grant execute on function public.admin_review_creator_application(uuid, text, text) to authenticated;

-- 8b. RPC: Yönetici Aktif İçerik Üreticilerini Listeler
create or replace function public.admin_list_active_creators()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_result jsonb;
begin
  if not public.is_reka_admin(v_admin_id) then
    raise exception 'Bu alana yalnızca yöneticiler erişebilir' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'username', p.username,
        'display_name', p.display_name,
        'avatar_url', p.avatar_url,
        'avatar_path', p.avatar_path,
        'created_at', p.created_at,
        'account_type', p.account_type,
        'followers_count', (select count(*) from public.follows f where f.following_id = p.id),
        'posts_count', (select count(*) from public.posts po where po.author_id = p.id)
      )
      order by p.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.profiles p
  where p.account_type = 'creator';

  return v_result;
end;
$$;

grant execute on function public.admin_list_active_creators() to authenticated;

-- 8c. RPC: Yönetici Bir Kullanıcının İçerik Üreticiliğini Kaldırır
create or replace function public.admin_revoke_creator_status(
  p_user_id uuid,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_target record;
  v_clean_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_reka_admin(v_admin_id) then
    raise exception 'Bu işlemi yalnızca yöneticiler yapabilir' using errcode = '42501';
  end if;

  select id, username, account_type into v_target
  from public.profiles
  where id = p_user_id;

  if not found then
    raise exception 'Kullanıcı bulunamadı' using errcode = 'P0002';
  end if;

  if v_target.account_type = 'admin' or lower(v_target.username) in ('miko', 'ferviussu') then
    raise exception 'Yönetici hesabının statüsü değiştirilemez' using errcode = 'P0001';
  end if;

  perform set_config('app.bypass_account_type_guard', '1', true);
  update public.profiles
  set account_type = 'user'
  where id = p_user_id
    and account_type = 'creator';

  begin
    insert into public.notifications (
      recipient_id,
      actor_id,
      category,
      notif_type,
      title,
      body,
      dedupe_key,
      metadata
    ) values (
      p_user_id,
      v_admin_id,
      'followers',
      'mention',
      'İçerik Üreticisi Yetkisi Kaldırıldı',
      case
        when char_length(v_clean_reason) > 0
          then 'Hesabının İçerik Üreticisi statüsü kaldırıldı: ' || v_clean_reason
        else 'Hesabının İçerik Üreticisi statüsü yönetici tarafından kaldırıldı. Mevcut verilerin ve içeriklerin korunmuştur.'
      end,
      'creator_revoked:' || p_user_id::text || ':' || extract(epoch from now())::bigint::text,
      jsonb_build_object('creator_kind', 'creator_revoked', 'reason', v_clean_reason)
    );
  exception when others then
    null;
  end;

  return jsonb_build_object('account_type', 'user');
end;
$$;

grant execute on function public.admin_revoke_creator_status(uuid, text) to authenticated;

-- 9. Realtime yayınına ekle
do $$
begin
  begin
    alter publication supabase_realtime add table public.creator_applications;
  exception when duplicate_object then
    null;
  end;
  begin
    alter publication supabase_realtime add table public.profiles;
  exception when duplicate_object then
    null;
  end;
end $$;

notify pgrst, 'reload schema';
