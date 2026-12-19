-- ============================================================================
-- Reka — İçerik Üreticisi Stüdyosu & Topluluklar (200 Kişilik Yayın Kanalları)
-- 1) 100+ üretici filtresi için stories.filter_name kısıtını esnet
-- 2) Reks Oynatma Listeleri / Seriler (creator_playlists & creator_playlist_items)
-- 3) Profilde Sabitlenmiş Dış Bağlantılar (creator_pinned_links)
-- 4) İçerik Zamanlama & Taslaklar (creator_scheduled_content)
-- 5) İçerik Üreticisi Toplulukları (creator_communities & community_invites, maks 200 kişi)
-- ============================================================================

-- 1. stories.filter_name kısıtını 100+ üretici filtresini destekleyecek şekilde esnet
alter table public.stories
  drop constraint if exists stories_filter_name_check;

-- Yardımcı: Kullanıcı İçerik Üreticisi veya Yönetici yetkisine sahip mi?
create or replace function public.has_reka_creator_access(p_uid uuid default auth.uid())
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
        p.account_type in ('creator', 'admin')
        or lower(p.username) in ('miko', 'ferviussu')
      )
  );
$$;

grant execute on function public.has_reka_creator_access(uuid) to authenticated;

-- 2. Reks Serileri / Oynatma Listeleri
create table if not exists public.creator_playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  cover_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creator_playlists_owner_idx
  on public.creator_playlists (owner_id, updated_at desc);

create table if not exists public.creator_playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.creator_playlists(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  episode_number integer not null check (episode_number >= 1),
  episode_title text not null default '' check (char_length(episode_title) <= 100),
  created_at timestamptz not null default now(),
  unique (playlist_id, post_id)
);

create index if not exists creator_playlist_items_order_idx
  on public.creator_playlist_items (playlist_id, episode_number asc);

alter table public.creator_playlists enable row level security;
alter table public.creator_playlist_items enable row level security;

drop policy if exists "playlists_select_all" on public.creator_playlists;
create policy "playlists_select_all"
  on public.creator_playlists for select to authenticated
  using (true);

drop policy if exists "playlists_manage_own_creator" on public.creator_playlists;
create policy "playlists_manage_own_creator"
  on public.creator_playlists for all to authenticated
  using (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()))
  with check (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()));

drop policy if exists "playlist_items_select_all" on public.creator_playlist_items;
create policy "playlist_items_select_all"
  on public.creator_playlist_items for select to authenticated
  using (true);

drop policy if exists "playlist_items_manage_own" on public.creator_playlist_items;
create policy "playlist_items_manage_own"
  on public.creator_playlist_items for all to authenticated
  using (
    exists (
      select 1 from public.creator_playlists pl
      where pl.id = playlist_id
        and pl.owner_id = auth.uid()
        and public.has_reka_creator_access(auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.creator_playlists pl
      where pl.id = playlist_id
        and pl.owner_id = auth.uid()
        and public.has_reka_creator_access(auth.uid())
    )
  );

-- 3. Sabitlenmiş Dış Bağlantılar (YouTube, Twitch, Web sitesi vb.)
create table if not exists public.creator_pinned_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null default 'website' check (
    platform in ('youtube', 'twitch', 'kick', 'instagram', 'tiktok', 'x', 'spotify', 'website', 'custom')
  ),
  label text not null check (char_length(btrim(label)) between 1 and 50),
  url text not null check (char_length(btrim(url)) between 4 and 400),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists creator_pinned_links_owner_idx
  on public.creator_pinned_links (owner_id, position asc, created_at asc);

alter table public.creator_pinned_links enable row level security;

drop policy if exists "pinned_links_select_all" on public.creator_pinned_links;
create policy "pinned_links_select_all"
  on public.creator_pinned_links for select to authenticated
  using (true);

drop policy if exists "pinned_links_manage_own" on public.creator_pinned_links;
create policy "pinned_links_manage_own"
  on public.creator_pinned_links for all to authenticated
  using (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()))
  with check (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()));

-- 4. İçerik Zamanlama & Taslaklar
create table if not exists public.creator_scheduled_content (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  content_kind text not null default 'post' check (content_kind in ('post', 'reks', 'story')),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'cancelled')),
  caption text not null default '' check (char_length(caption) <= 2200),
  location text not null default '' check (char_length(location) <= 120),
  media_storage_path text,
  media_type text check (media_type is null or media_type in ('image', 'video')),
  filter_name text not null default 'none',
  extras jsonb not null default '{}'::jsonb,
  scheduled_for timestamptz,
  published_post_id uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creator_scheduled_owner_idx
  on public.creator_scheduled_content (owner_id, status, scheduled_for asc);

alter table public.creator_scheduled_content enable row level security;

drop policy if exists "scheduled_content_own" on public.creator_scheduled_content;
create policy "scheduled_content_own"
  on public.creator_scheduled_content for all to authenticated
  using (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()))
  with check (owner_id = auth.uid() and public.has_reka_creator_access(auth.uid()));

-- 5. İçerik Üreticisi Toplulukları (200 Kişi, Sadece Kurucu & Yöneticiler Mesaj Atabilir)
create table if not exists public.creator_communities (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  founder_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 300),
  is_public boolean not null default false,
  max_members integer not null default 200 check (max_members between 2 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creator_communities_founder_idx
  on public.creator_communities (founder_id, created_at desc);

create index if not exists creator_communities_public_idx
  on public.creator_communities (is_public, created_at desc)
  where is_public = true;

create table if not exists public.community_invites (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.creator_communities(conversation_id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists community_invites_pending_uidx
  on public.community_invites (conversation_id, invitee_id)
  where status = 'pending';

create index if not exists community_invites_invitee_idx
  on public.community_invites (invitee_id, status, created_at desc);

alter table public.creator_communities enable row level security;
alter table public.community_invites enable row level security;

drop policy if exists "creator_communities_select" on public.creator_communities;
create policy "creator_communities_select"
  on public.creator_communities for select to authenticated
  using (
    is_public = true
    or founder_id = auth.uid()
    or exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = creator_communities.conversation_id
        and cm.user_id = auth.uid()
        and cm.left_at is null
    )
    or exists (
      select 1 from public.community_invites ci
      where ci.conversation_id = creator_communities.conversation_id
        and ci.invitee_id = auth.uid()
        and ci.status = 'pending'
    )
  );

drop policy if exists "creator_communities_update_founder" on public.creator_communities;
create policy "creator_communities_update_founder"
  on public.creator_communities for update to authenticated
  using (founder_id = auth.uid())
  with check (founder_id = auth.uid());

drop policy if exists "community_invites_select" on public.community_invites;
create policy "community_invites_select"
  on public.community_invites for select to authenticated
  using (invitee_id = auth.uid() or inviter_id = auth.uid());

-- Toplulukta yalnızca kurucu ve admin yetkisi verilen üyeler mesaj gönderebilir!
create or replace function public.enforce_community_broadcast_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_founder uuid;
  v_role text;
begin
  if coalesce(new.message_type, 'text') = 'system' then
    return new;
  end if;

  select founder_id into v_founder
  from public.creator_communities
  where conversation_id = new.conversation_id;

  if v_founder is null then
    return new; -- Normal DM veya standart grup
  end if;

  if new.sender_id = v_founder then
    return new;
  end if;

  select role into v_role
  from public.conversation_members
  where conversation_id = new.conversation_id
    and user_id = new.sender_id
    and left_at is null;

  if v_role in ('owner', 'admin') then
    return new;
  end if;

  raise exception 'COMMUNITY_READ_ONLY: Bu toplulukta yalnızca kurucu ve yöneticiler mesaj gönderebilir.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_enforce_community_broadcast_only on public.messages;
create trigger trg_enforce_community_broadcast_only
  before insert on public.messages
  for each row
  execute function public.enforce_community_broadcast_only();

-- RPC 1: İçerik Üreticisi Topluluk Oluştur (Maks 200 Üye)
create or replace function public.create_creator_community(
  p_title text,
  p_description text default '',
  p_is_public boolean default false,
  p_member_ids uuid[] default array[]::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_title text := btrim(coalesce(p_title, ''));
  v_clean_desc text := btrim(coalesce(p_description, ''));
  v_distinct_ids uuid[];
  v_conv_id uuid;
  v_mid uuid;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  if not public.has_reka_creator_access(v_uid) then
    raise exception 'Topluluk oluşturmak için İçerik Üreticisi hesabına sahip olmalısın' using errcode = '42501';
  end if;

  if char_length(v_clean_title) < 2 then
    raise exception 'Topluluk adı en az 2 karakter olmalıdır' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x), array[]::uuid[])
  into v_distinct_ids
  from unnest(coalesce(p_member_ids, array[]::uuid[])) as x
  where x is not null and x <> v_uid;

  if coalesce(array_length(v_distinct_ids, 1), 0) + 1 > 200 then
    raise exception 'MAX_COMMUNITY_MEMBERS_200' using errcode = '23514';
  end if;

  insert into public.conversations (kind, title, created_by, invite_token, invite_enabled)
  values ('group', v_clean_title, v_uid, encode(gen_random_bytes(12), 'hex'), true)
  returning id into v_conv_id;

  insert into public.creator_communities (conversation_id, founder_id, title, description, is_public, max_members)
  values (v_conv_id, v_uid, v_clean_title, v_clean_desc, coalesce(p_is_public, false), 200);

  insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
  values (v_conv_id, v_uid, 'admin', now(), null)
  on conflict (conversation_id, user_id) do update
  set role = 'admin', left_at = null, visible_from_at = now();

  foreach v_mid in array v_distinct_ids loop
    insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
    values (v_conv_id, v_mid, 'member', now(), null)
    on conflict (conversation_id, user_id) do update
    set left_at = null, visible_from_at = now();
  end loop;

  insert into public.messages (client_id, conversation_id, sender_id, message_type, body)
  values (
    'sys-comm-' || gen_random_uuid()::text,
    v_conv_id,
    v_uid,
    'system',
    '"' || v_clean_title || '" topluluğu oluşturuldu. Yalnızca kurucu ve yöneticiler mesaj gönderebilir.'
  );

  return v_conv_id;
end;
$$;

grant execute on function public.create_creator_community(text, text, boolean, uuid[]) to authenticated;

-- RPC 2: Herkese Açık Topluluğa Linksiz Katıl (Keşfet veya Kurucunun Profilinden)
create or replace function public.join_public_community(p_conversation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_comm public.creator_communities;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  select * into v_comm
  from public.creator_communities
  where conversation_id = p_conversation_id;

  if not found then
    raise exception 'Topluluk bulunamadı' using errcode = 'P0002';
  end if;

  if not v_comm.is_public and v_comm.founder_id <> v_uid then
    -- Bekleyen daveti varsa katılmasına izin ver
    if not exists (
      select 1 from public.community_invites
      where conversation_id = p_conversation_id
        and invitee_id = v_uid
        and status = 'pending'
    ) then
      raise exception 'Bu topluluk herkese açık değil' using errcode = '42501';
    end if;
  end if;

  if exists (
    select 1 from public.conversation_members
    where conversation_id = p_conversation_id and user_id = v_uid and left_at is null
  ) then
    return p_conversation_id;
  end if;

  select count(*) into v_count
  from public.conversation_members
  where conversation_id = p_conversation_id and left_at is null;

  if v_count >= coalesce(v_comm.max_members, 200) then
    raise exception 'MAX_COMMUNITY_MEMBERS_200' using errcode = '23514';
  end if;

  insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
  values (p_conversation_id, v_uid, 'member', now(), null)
  on conflict (conversation_id, user_id) do update
  set left_at = null, visible_from_at = now();

  update public.community_invites
  set status = 'accepted', updated_at = now()
  where conversation_id = p_conversation_id
    and invitee_id = v_uid
    and status = 'pending';

  return p_conversation_id;
end;
$$;

grant execute on function public.join_public_community(uuid) to authenticated;

-- RPC 3: Topluluk Daveti Gönder (Seçilen Kişilere Doğrudan Davet + Bildirim)
create or replace function public.send_community_invites(
  p_conversation_id uuid,
  p_invitee_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_comm public.creator_communities;
  v_role text;
  v_target uuid;
  v_sent integer := 0;
  v_inv_id uuid;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  select * into v_comm
  from public.creator_communities
  where conversation_id = p_conversation_id;

  if not found then
    raise exception 'Topluluk bulunamadı' using errcode = 'P0002';
  end if;

  select role into v_role
  from public.conversation_members
  where conversation_id = p_conversation_id and user_id = v_uid and left_at is null;

  if v_comm.founder_id <> v_uid and coalesce(v_role, '') not in ('owner', 'admin') then
    raise exception 'Davet göndermek için kurucu veya yönetici olmalısın' using errcode = '42501';
  end if;

  foreach v_target in array coalesce(p_invitee_ids, array[]::uuid[]) loop
    if v_target is null or v_target = v_uid then
      continue;
    end if;

    -- Zaten aktif üye ise atla
    if exists (
      select 1 from public.conversation_members
      where conversation_id = p_conversation_id and user_id = v_target and left_at is null
    ) then
      continue;
    end if;

    insert into public.community_invites (conversation_id, inviter_id, invitee_id, status)
    values (p_conversation_id, v_uid, v_target, 'pending')
    on conflict (conversation_id, invitee_id) where status = 'pending' do update
    set updated_at = now()
    returning id into v_inv_id;

    v_sent := v_sent + 1;

    begin
      insert into public.notifications (
        recipient_id,
        actor_id,
        category,
        notif_type,
        title,
        body,
        conversation_id,
        dedupe_key,
        metadata
      ) values (
        v_target,
        v_uid,
        'groups',
        'group_added',
        'Topluluk Daveti',
        '"' || v_comm.title || '" topluluğuna katılman için davet gönderdi.',
        p_conversation_id,
        'community_invite:' || p_conversation_id::text || ':' || v_target::text,
        jsonb_build_object(
          'creator_kind', 'community_invite',
          'invite_id', v_inv_id,
          'conversation_id', p_conversation_id,
          'community_title', v_comm.title
        )
      )
      on conflict (recipient_id, dedupe_key) where dedupe_key is not null do update
      set is_read = false, is_deleted = false, created_at = now();
    exception when others then
      null;
    end;
  end loop;

  return v_sent;
end;
$$;

grant execute on function public.send_community_invites(uuid, uuid[]) to authenticated;

-- RPC 4: Topluluk Davetini Kabul Et / Reddet
create or replace function public.respond_community_invite(
  p_invite_id uuid,
  p_accept boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.community_invites;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  select * into v_inv
  from public.community_invites
  where id = p_invite_id and invitee_id = v_uid;

  if not found then
    raise exception 'Davet bulunamadı' using errcode = 'P0002';
  end if;

  if p_accept then
    select count(*) into v_count
    from public.conversation_members
    where conversation_id = v_inv.conversation_id and left_at is null;

    if v_count >= 200 then
      raise exception 'MAX_COMMUNITY_MEMBERS_200' using errcode = '23514';
    end if;

    insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
    values (v_inv.conversation_id, v_uid, 'member', now(), null)
    on conflict (conversation_id, user_id) do update
    set left_at = null, visible_from_at = now();

    update public.community_invites
    set status = 'accepted', updated_at = now()
    where id = p_invite_id;

    return v_inv.conversation_id;
  else
    update public.community_invites
    set status = 'declined', updated_at = now()
    where id = p_invite_id;
    return null;
  end if;
end;
$$;

grant execute on function public.respond_community_invite(uuid, boolean) to authenticated;

-- RPC 5: Kurucu Üyeye Yönetici Yetkisi Ver / Al (Mesaj Gönderme Yetkisi)
create or replace function public.set_community_member_role(
  p_conversation_id uuid,
  p_target_user_id uuid,
  p_role text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_comm public.creator_communities;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  if p_role not in ('admin', 'member') then
    raise exception 'Geçersiz rol' using errcode = '22023';
  end if;

  select * into v_comm
  from public.creator_communities
  where conversation_id = p_conversation_id;

  if not found or v_comm.founder_id <> v_uid then
    raise exception 'Yalnızca topluluk kurucusu yönetici yetkisi değiştirebilir' using errcode = '42501';
  end if;

  if p_target_user_id = v_uid then
    raise exception 'Kurucu rolü değiştirilemez' using errcode = '22023';
  end if;

  update public.conversation_members
  set role = p_role
  where conversation_id = p_conversation_id
    and user_id = p_target_user_id
    and left_at is null;

  return true;
end;
$$;

grant execute on function public.set_community_member_role(uuid, uuid, text) to authenticated;

-- RPC 6: Keşfet & Profil için Herkese Açık Toplulukları Listele (Üye sayısı + kurucu profiliyle)
create or replace function public.list_public_communities(
  p_founder_id uuid default null,
  p_limit integer default 40
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_res jsonb;
begin
  select coalesce(jsonb_agg(item order by member_count desc, created_at desc), '[]'::jsonb)
  into v_res
  from (
    select
      c.created_at,
      (select count(*) from public.conversation_members cm where cm.conversation_id = c.conversation_id and cm.left_at is null) as member_count,
      jsonb_build_object(
        'conversation_id', c.conversation_id,
        'founder_id', c.founder_id,
        'title', c.title,
        'description', c.description,
        'is_public', c.is_public,
        'max_members', c.max_members,
        'created_at', c.created_at,
        'member_count', (select count(*) from public.conversation_members cm where cm.conversation_id = c.conversation_id and cm.left_at is null),
        'is_member', exists (
          select 1 from public.conversation_members cm2
          where cm2.conversation_id = c.conversation_id and cm2.user_id = v_uid and cm2.left_at is null
        ),
        'founder', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'display_name', p.display_name,
          'avatar_url', p.avatar_url,
          'avatar_path', p.avatar_path,
          'account_type', p.account_type
        )
      ) as item
    from public.creator_communities c
    join public.profiles p on p.id = c.founder_id
    where (p_founder_id is null and c.is_public = true)
       or (p_founder_id is not null and c.founder_id = p_founder_id and (c.is_public = true or c.founder_id = v_uid))
    order by member_count desc, c.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) sub;

  return v_res;
end;
$$;

grant execute on function public.list_public_communities(uuid, integer) to authenticated;

-- Realtime
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'creator_playlists',
    'creator_playlist_items',
    'creator_pinned_links',
    'creator_scheduled_content',
    'creator_communities',
    'community_invites'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', v_tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
