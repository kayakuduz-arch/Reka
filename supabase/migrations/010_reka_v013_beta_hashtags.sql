-- ============================================================================
-- Reka 0.1.3 Beta — Hashtag Sistemi, Sunucu Taraflı Ayrıştırma, Takip & RLS
-- Tablolar: hashtags, post_hashtags, story_hashtags, hashtag_follows, blocked_hashtags
-- ============================================================================

-- 1. Ana Hashtag Tablosu
create table if not exists public.hashtags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text not null unique,
  usage_count integer not null default 0 check (usage_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Gönderi - Hashtag İlişkisi
create table if not exists public.post_hashtags (
  post_id uuid not null references public.posts(id) on delete cascade,
  hashtag_id uuid not null references public.hashtags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, hashtag_id)
);

-- 3. Hikâye - Hashtag İlişkisi
create table if not exists public.story_hashtags (
  story_id uuid not null references public.stories(id) on delete cascade,
  hashtag_id uuid not null references public.hashtags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, hashtag_id)
);

-- 4. Hashtag Takip Tablosu
create table if not exists public.hashtag_follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  hashtag_id uuid not null references public.hashtags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hashtag_id)
);

-- 5. Moderasyon / Yasaklı Hashtag Altyapısı
create table if not exists public.blocked_hashtags (
  normalized_name text primary key,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- 6. Performans İndeksleri
create index if not exists hashtags_normalized_name_idx
  on public.hashtags (normalized_name);

create index if not exists hashtags_usage_count_desc_idx
  on public.hashtags (usage_count desc, updated_at desc);

create index if not exists post_hashtags_hashtag_created_idx
  on public.post_hashtags (hashtag_id, created_at desc);

create index if not exists story_hashtags_hashtag_created_idx
  on public.story_hashtags (hashtag_id, created_at desc);

create index if not exists hashtag_follows_user_hashtag_idx
  on public.hashtag_follows (user_id, hashtag_id);

-- 7. Bildirim Tercihlerine Hashtag Kategorisi Ekle (009 kuruluysa)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'notification_preferences'
  ) then
    alter table public.notification_preferences
      add column if not exists hashtags boolean not null default true;
  end if;
end $$;

-- 8. Türkçe Uyumlu Sunucu Taraflı Hashtag Normalizasyon ve Ayrıştırma Fonksiyonları
create or replace function public.normalize_tr_hashtag(p_raw text)
returns text
language plpgsql
immutable
as $$
declare
  v_clean text;
begin
  v_clean := coalesce(p_raw, '');
  v_clean := regexp_replace(v_clean, '^#+', '');
  -- Türkçe büyük harf dönüşümleri
  v_clean := replace(v_clean, 'İ', 'i');
  v_clean := replace(v_clean, 'I', 'ı');
  v_clean := replace(v_clean, 'Ğ', 'ğ');
  v_clean := replace(v_clean, 'Ü', 'ü');
  v_clean := replace(v_clean, 'Ş', 'ş');
  v_clean := replace(v_clean, 'Ö', 'ö');
  v_clean := replace(v_clean, 'Ç', 'ç');
  v_clean := lower(v_clean);
  -- Yalnızca Türkçe + İngilizce harfler, rakamlar ve alt çizgi; maks 50 karakter
  v_clean := regexp_replace(v_clean, '[^0-9a-z_çğıöşü]', '', 'g');
  return left(v_clean, 50);
end;
$$;

create or replace function public.extract_hashtags_from_text(p_text text)
returns table(display_name text, normalized_name text)
language plpgsql
stable
as $$
declare
  v_match text[];
  v_disp text;
  v_norm text;
  v_seen text[] := array[]::text[];
  v_count integer := 0;
begin
  if p_text is null or length(btrim(p_text)) = 0 then
    return;
  end if;

  for v_match in
    select regexp_matches(
      p_text,
      '(?:^|[^0-9A-Za-z_çğıöşüÇĞİÖŞÜ])#([0-9A-Za-z_çğıöşüÇĞİÖŞÜ]{1,50})',
      'g'
    )
  loop
    exit when v_count >= 30;
    v_disp := left(v_match[1], 50);
    v_norm := public.normalize_tr_hashtag(v_disp);
    if length(v_norm) > 0 and not (v_norm = any(v_seen)) then
      -- Yasaklı/modere edilen kelimeleri ekleme
      if not exists (
        select 1 from public.blocked_hashtags bh where bh.normalized_name = v_norm
      ) then
        v_seen := array_append(v_seen, v_norm);
        v_count := v_count + 1;
        display_name := v_disp;
        normalized_name := v_norm;
        return next;
      end if;
    end if;
  end loop;
end;
$$;

-- Kullanım sayacını tek bir hashtag için atomik yeniden hesapla
create or replace function public.refresh_hashtag_usage_count(p_hashtag_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  select
    (select count(*) from public.post_hashtags where hashtag_id = p_hashtag_id) +
    (select count(*) from public.story_hashtags where hashtag_id = p_hashtag_id)
  into v_total;

  update public.hashtags
  set usage_count = coalesce(v_total, 0),
      updated_at = now()
  where id = p_hashtag_id;
end;
$$;

-- 9. Gönderi (posts) Sunucu Taraflı Hashtag Senkronizasyon Tetikleyicisi
create or replace function public.trg_sync_post_hashtags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affected uuid[] := array[]::uuid[];
  v_old_id uuid;
  v_tag record;
  v_hid uuid;
begin
  if tg_op = 'DELETE' then
    for v_old_id in
      select hashtag_id from public.post_hashtags where post_id = old.id
    loop
      v_affected := array_append(v_affected, v_old_id);
    end loop;

    delete from public.post_hashtags where post_id = old.id;

    foreach v_old_id in array v_affected loop
      perform public.refresh_hashtag_usage_count(v_old_id);
    end loop;
    return old;
  end if;

  -- INSERT veya UPDATE: önce mevcut ilişkileri topla ve temizle
  for v_old_id in
    select hashtag_id from public.post_hashtags where post_id = new.id
  loop
    v_affected := array_append(v_affected, v_old_id);
  end loop;

  delete from public.post_hashtags where post_id = new.id;

  -- Açıklamadan yeni hashtag'leri ayrıştır ve bağla
  for v_tag in
    select * from public.extract_hashtags_from_text(new.caption)
  loop
    insert into public.hashtags (name, normalized_name, usage_count, created_at, updated_at)
    values (v_tag.display_name, v_tag.normalized_name, 0, now(), now())
    on conflict (normalized_name) do update
      set updated_at = now()
    returning id into v_hid;

    insert into public.post_hashtags (post_id, hashtag_id, created_at)
    values (new.id, v_hid, now())
    on conflict (post_id, hashtag_id) do nothing;

    if not (v_hid = any(v_affected)) then
      v_affected := array_append(v_affected, v_hid);
    end if;
  end loop;

  foreach v_old_id in array v_affected loop
    perform public.refresh_hashtag_usage_count(v_old_id);
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_posts_sync_hashtags_ins_upd on public.posts;
create trigger trg_posts_sync_hashtags_ins_upd
  after insert or update of caption on public.posts
  for each row execute function public.trg_sync_post_hashtags();

drop trigger if exists trg_posts_sync_hashtags_del on public.posts;
create trigger trg_posts_sync_hashtags_del
  before delete on public.posts
  for each row execute function public.trg_sync_post_hashtags();

-- 10. Hikâye (stories) Sunucu Taraflı Hashtag Senkronizasyon Tetikleyicisi
create or replace function public.trg_sync_story_hashtags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affected uuid[] := array[]::uuid[];
  v_old_id uuid;
  v_tag record;
  v_hid uuid;
  v_combined text;
begin
  if tg_op = 'DELETE' then
    for v_old_id in
      select hashtag_id from public.story_hashtags where story_id = old.id
    loop
      v_affected := array_append(v_affected, v_old_id);
    end loop;

    delete from public.story_hashtags where story_id = old.id;

    foreach v_old_id in array v_affected loop
      perform public.refresh_hashtag_usage_count(v_old_id);
    end loop;
    return old;
  end if;

  for v_old_id in
    select hashtag_id from public.story_hashtags where story_id = new.id
  loop
    v_affected := array_append(v_affected, v_old_id);
  end loop;

  delete from public.story_hashtags where story_id = new.id;

  v_combined := coalesce(new.caption, '') || ' ' || coalesce(new.elements::text, '');

  for v_tag in
    select * from public.extract_hashtags_from_text(v_combined)
  loop
    insert into public.hashtags (name, normalized_name, usage_count, created_at, updated_at)
    values (v_tag.display_name, v_tag.normalized_name, 0, now(), now())
    on conflict (normalized_name) do update
      set updated_at = now()
    returning id into v_hid;

    insert into public.story_hashtags (story_id, hashtag_id, created_at)
    values (new.id, v_hid, now())
    on conflict (story_id, hashtag_id) do nothing;

    if not (v_hid = any(v_affected)) then
      v_affected := array_append(v_affected, v_hid);
    end if;
  end loop;

  foreach v_old_id in array v_affected loop
    perform public.refresh_hashtag_usage_count(v_old_id);
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_stories_sync_hashtags_ins_upd on public.stories;
create trigger trg_stories_sync_hashtags_ins_upd
  after insert or update of caption, elements on public.stories
  for each row execute function public.trg_sync_story_hashtags();

drop trigger if exists trg_stories_sync_hashtags_del on public.stories;
create trigger trg_stories_sync_hashtags_del
  before delete on public.stories
  for each row execute function public.trg_sync_story_hashtags();

-- 11. Güvenli Hashtag Takip / Bırakma RPC (İstemci hashtags tablosunu doğrudan bozamaz)
create or replace function public.toggle_follow_hashtag(
  p_raw_tag text,
  p_follow boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text;
  v_disp text;
  v_hid uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  v_norm := public.normalize_tr_hashtag(p_raw_tag);
  if length(v_norm) = 0 then
    raise exception 'INVALID_HASHTAG' using errcode = '22023';
  end if;

  if exists (select 1 from public.blocked_hashtags where normalized_name = v_norm) then
    raise exception 'BLOCKED_HASHTAG' using errcode = '42501';
  end if;

  v_disp := left(regexp_replace(coalesce(p_raw_tag, v_norm), '^#+', ''), 50);

  if p_follow then
    insert into public.hashtags (name, normalized_name, usage_count, created_at, updated_at)
    values (v_disp, v_norm, 0, now(), now())
    on conflict (normalized_name) do update
      set updated_at = now()
    returning id into v_hid;

    insert into public.hashtag_follows (user_id, hashtag_id, created_at)
    values (v_uid, v_hid, now())
    on conflict (user_id, hashtag_id) do nothing;
    return v_hid;
  else
    select id into v_hid from public.hashtags where normalized_name = v_norm;
    if v_hid is not null then
      delete from public.hashtag_follows
      where user_id = v_uid and hashtag_id = v_hid;
    end if;
    return v_hid;
  end if;
end;
$$;

grant execute on function public.toggle_follow_hashtag(text, boolean) to authenticated;

-- 12. RLS Politikaları (Yetkisiz yazma tamamen kapalı!)
alter table public.hashtags enable row level security;
alter table public.post_hashtags enable row level security;
alter table public.story_hashtags enable row level security;
alter table public.hashtag_follows enable row level security;
alter table public.blocked_hashtags enable row level security;

drop policy if exists "hashtags_read_all" on public.hashtags;
create policy "hashtags_read_all"
  on public.hashtags for select to anon, authenticated
  using (true);

drop policy if exists "post_hashtags_read_all" on public.post_hashtags;
create policy "post_hashtags_read_all"
  on public.post_hashtags for select to authenticated
  using (true);

drop policy if exists "story_hashtags_read_all" on public.story_hashtags;
create policy "story_hashtags_read_all"
  on public.story_hashtags for select to authenticated
  using (true);

drop policy if exists "hashtag_follows_select_own" on public.hashtag_follows;
create policy "hashtag_follows_select_own"
  on public.hashtag_follows for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "hashtag_follows_write_own" on public.hashtag_follows;
create policy "hashtag_follows_write_own"
  on public.hashtag_follows for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "hashtag_follows_delete_own" on public.hashtag_follows;
create policy "hashtag_follows_delete_own"
  on public.hashtag_follows for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "blocked_hashtags_read_auth" on public.blocked_hashtags;
create policy "blocked_hashtags_read_auth"
  on public.blocked_hashtags for select to authenticated
  using (true);

-- 13. Mevcut Gönderiler İçin Tek Seferlik Geriye Dönük Senkronizasyon
do $$
declare
  v_p record;
begin
  for v_p in select id, caption from public.posts where caption like '%#%' loop
    update public.posts set caption = v_p.caption where id = v_p.id;
  end loop;
end $$;

notify pgrst, 'reload schema';
