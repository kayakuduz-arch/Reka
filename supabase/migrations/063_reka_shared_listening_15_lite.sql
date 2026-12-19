-- ============================================================================
-- REKA 1.5 LITE — BERABER DİNLE (SHARED LISTENING), ÇALMA LİSTELERİ & SENKRON
-- ============================================================================
-- Yalnızca 1-1 özel sohbetler (conversations.kind = 'direct') ve 1-1 sesli /
-- görüntülü aramalar için ortak, iki taraflı eşit yetkili gerçek zamanlı
-- müzik oturumu, ortak sıra (queue), çalma listesi (maks 50 şarkı sunucu
-- doğrulamalı), kütüphane ve davet altyapısı.
-- ============================================================================

-- 1) KULLANICI MÜZİK KÜTÜPHANESİ (Beğenilen & Son Dinlenen Şarkılar)
create table if not exists public.user_music_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('liked', 'recent')),
  track_id text not null,
  provider text not null default 'audius',
  track_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, track_id)
);

create index if not exists user_music_library_user_kind_idx
  on public.user_music_library (user_id, kind, updated_at desc);

alter table public.user_music_library enable row level security;

drop policy if exists "user_music_library_own" on public.user_music_library;
create policy "user_music_library_own"
  on public.user_music_library
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 2) ÇALMA LİSTELERİ (Maks 50 Şarkı — Sunucu Doğrulamalı)
create table if not exists public.music_playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  cover_url text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists music_playlists_owner_idx
  on public.music_playlists (owner_id, updated_at desc);

create table if not exists public.music_playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.music_playlists(id) on delete cascade,
  position integer not null default 0,
  track_id text not null,
  provider text not null default 'audius',
  track_json jsonb not null,
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists music_playlist_items_pl_pos_idx
  on public.music_playlist_items (playlist_id, position asc, created_at asc);

-- Sunucu tarafı 50 şarkı sınırı tetikleyicisi
create or replace function public.enforce_music_playlist_max_50()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.music_playlist_items
  where playlist_id = new.playlist_id;

  if v_count >= 50 then
    raise exception 'MAX_PLAYLIST_TRACKS_50: Bir çalma listesinde en fazla 50 şarkı bulunabilir.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_music_playlist_max_50 on public.music_playlist_items;
create trigger trg_enforce_music_playlist_max_50
  before insert on public.music_playlist_items
  for each row
  execute function public.enforce_music_playlist_max_50();

alter table public.music_playlists enable row level security;
alter table public.music_playlist_items enable row level security;

-- 3) SOHBETTE PAYLAŞILAN ÇALMA LİSTELERİ
create table if not exists public.playlist_shares (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.music_playlists(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid,
  shared_by uuid not null references public.profiles(id) on delete cascade,
  shared_with uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists playlist_shares_conv_idx
  on public.playlist_shares (conversation_id, created_at desc);

alter table public.playlist_shares enable row level security;

drop policy if exists "playlist_shares_member_select" on public.playlist_shares;
create policy "playlist_shares_member_select"
  on public.playlist_shares for select to authenticated
  using (shared_by = auth.uid() or shared_with = auth.uid());

drop policy if exists "playlist_shares_sender_insert" on public.playlist_shares;
create policy "playlist_shares_sender_insert"
  on public.playlist_shares for insert to authenticated
  with check (
    shared_by = auth.uid()
    and public.is_active_conversation_member(conversation_id, auth.uid())
  );

drop policy if exists "music_playlists_select" on public.music_playlists;
create policy "music_playlists_select"
  on public.music_playlists for select to authenticated
  using (
    owner_id = auth.uid()
    or is_public = true
    or exists (
      select 1 from public.playlist_shares ps
      where ps.playlist_id = music_playlists.id
        and (ps.shared_with = auth.uid() or ps.shared_by = auth.uid())
    )
  );

drop policy if exists "music_playlists_owner_write" on public.music_playlists;
create policy "music_playlists_owner_write"
  on public.music_playlists for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "music_playlists_owner_update" on public.music_playlists;
create policy "music_playlists_owner_update"
  on public.music_playlists for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "music_playlists_owner_delete" on public.music_playlists;
create policy "music_playlists_owner_delete"
  on public.music_playlists for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "music_playlist_items_select" on public.music_playlist_items;
create policy "music_playlist_items_select"
  on public.music_playlist_items for select to authenticated
  using (
    exists (
      select 1 from public.music_playlists mp
      where mp.id = music_playlist_items.playlist_id
        and (
          mp.owner_id = auth.uid()
          or mp.is_public = true
          or exists (
            select 1 from public.playlist_shares ps
            where ps.playlist_id = mp.id
              and (ps.shared_with = auth.uid() or ps.shared_by = auth.uid())
          )
        )
    )
  );

drop policy if exists "music_playlist_items_owner_write" on public.music_playlist_items;
create policy "music_playlist_items_owner_write"
  on public.music_playlist_items for all to authenticated
  using (
    exists (
      select 1 from public.music_playlists mp
      where mp.id = music_playlist_items.playlist_id and mp.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.music_playlists mp
      where mp.id = music_playlist_items.playlist_id and mp.owner_id = auth.uid()
    )
  );

-- 4) ORTAK DİNLEME OTURUMU (SharedListeningSession — Sadece 1-1 Özel Sohbet/Arama)
create table if not exists public.shared_listening_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'ended')),
  source_mode text not null default 'chat' check (source_mode in ('chat', 'call')),
  current_track jsonb,
  current_track_index integer not null default 0,
  playback_state text not null default 'paused' check (playback_state in ('playing', 'paused', 'buffering')),
  position_ms integer not null default 0,
  playback_started_at timestamptz not null default now(),
  command_seq bigint not null default 0,
  last_command_by uuid references public.profiles(id) on delete set null,
  last_command_type text not null default 'init',
  server_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);

create index if not exists shared_listening_sessions_conv_idx
  on public.shared_listening_sessions (conversation_id, status, server_updated_at desc);

create index if not exists shared_listening_sessions_users_idx
  on public.shared_listening_sessions (user_a, user_b, status);

-- 5) KATILIMCILAR (SharedListeningParticipant)
create table if not exists public.shared_listening_participants (
  session_id uuid not null references public.shared_listening_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  connection_state text not null default 'connecting'
    check (connection_state in ('connecting', 'connected', 'reconnecting', 'disconnected', 'left')),
  joined_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

-- 6) ORTAK DİNLEME SIRASI (SharedListeningQueue)
create table if not exists public.shared_listening_queue (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.shared_listening_sessions(id) on delete cascade,
  position integer not null default 0,
  track_id text not null,
  track_json jsonb not null,
  added_by uuid not null references public.profiles(id) on delete cascade,
  added_by_username text not null default '',
  added_by_avatar text,
  created_at timestamptz not null default now()
);

create index if not exists shared_listening_queue_sess_pos_idx
  on public.shared_listening_queue (session_id, position asc, created_at asc);

-- 7) KOMUT GEÇMİŞİ VE SUNUCU SIRALAMA (PlaybackCommand)
create table if not exists public.shared_listening_commands (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.shared_listening_sessions(id) on delete cascade,
  seq bigint not null,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  command_type text not null,
  payload jsonb not null default '{}'::jsonb,
  server_ts timestamptz not null default now()
);

create index if not exists shared_listening_commands_sess_seq_idx
  on public.shared_listening_commands (session_id, seq desc);

-- 8) DAVETLER (MusicInvite)
create table if not exists public.music_invites (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.shared_listening_sessions(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  invite_kind text not null default 'track' check (invite_kind in ('track', 'playlist')),
  track_json jsonb,
  playlist_id uuid references public.music_playlists(id) on delete set null,
  playlist_title text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists music_invites_invitee_status_idx
  on public.music_invites (invitee_id, status, created_at desc);

alter table public.shared_listening_sessions enable row level security;
alter table public.shared_listening_participants enable row level security;
alter table public.shared_listening_queue enable row level security;
alter table public.shared_listening_commands enable row level security;
alter table public.music_invites enable row level security;

-- Sıkı RLS: Kullanıcı YALNIZCA dahil olduğu oturumları görebilir
drop policy if exists "sls_participants_select" on public.shared_listening_sessions;
create policy "sls_participants_select"
  on public.shared_listening_sessions for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

drop policy if exists "slp_participants_select" on public.shared_listening_participants;
create policy "slp_participants_select"
  on public.shared_listening_participants for select to authenticated
  using (
    exists (
      select 1 from public.shared_listening_sessions s
      where s.id = shared_listening_participants.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
    )
  );

drop policy if exists "slp_own_update" on public.shared_listening_participants;
create policy "slp_own_update"
  on public.shared_listening_participants for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "slq_participants_select" on public.shared_listening_queue;
create policy "slq_participants_select"
  on public.shared_listening_queue for select to authenticated
  using (
    exists (
      select 1 from public.shared_listening_sessions s
      where s.id = shared_listening_queue.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
    )
  );

drop policy if exists "slc_participants_select" on public.shared_listening_commands;
create policy "slc_participants_select"
  on public.shared_listening_commands for select to authenticated
  using (
    exists (
      select 1 from public.shared_listening_sessions s
      where s.id = shared_listening_commands.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
    )
  );

drop policy if exists "music_invites_select" on public.music_invites;
create policy "music_invites_select"
  on public.music_invites for select to authenticated
  using (inviter_id = auth.uid() or invitee_id = auth.uid());

-- ============================================================================
-- RPC 1: SUNUCU REFERANS SAATİ (Saat kayması hesabı için)
-- ============================================================================
create or replace function public.get_reka_server_time_ms()
returns bigint
language sql
volatile
security definer
set search_path = public
as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

grant execute on function public.get_reka_server_time_ms() to authenticated;

-- ============================================================================
-- RPC 2: BERABER DİNLE OTURUMU BAŞLAT & DAVET GÖNDER (Yalnızca 1-1 Sohbet/Arama)
-- ============================================================================
create or replace function public.create_or_invite_shared_listening(
  p_conversation_id uuid,
  p_peer_user_id uuid,
  p_source_mode text default 'chat',
  p_track_json jsonb default null,
  p_queue_tracks jsonb default '[]'::jsonb,
  p_playlist_id uuid default null,
  p_playlist_title text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conv_kind text;
  v_my_uname text;
  v_my_avatar text;
  v_session public.shared_listening_sessions;
  v_invite_id uuid;
  v_now timestamptz := clock_timestamp();
  v_first_track jsonb;
  v_item jsonb;
  v_pos integer := 0;
  v_mode text := case when p_source_mode = 'call' then 'call' else 'chat' end;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  if p_peer_user_id is null or p_peer_user_id = v_uid then
    raise exception 'Geçersiz hedef kullanıcı' using errcode = '22023';
  end if;

  -- Yalnızca 1-1 özel sohbetlerde (direct) izin ver! Grup / Topluluk / Sunucu YASAK.
  select kind into v_conv_kind
  from public.conversations
  where id = p_conversation_id;

  if v_conv_kind is null or v_conv_kind <> 'direct' then
    raise exception 'Beraber Dinle yalnızca birebir özel sohbet ve birebir aramalarda kullanılabilir.'
      using errcode = '42501';
  end if;

  if not public.is_active_conversation_member(p_conversation_id, v_uid)
     or not public.is_active_conversation_member(p_conversation_id, p_peer_user_id) then
    raise exception 'Bu sohbete erişim yetkin yok.' using errcode = '42501';
  end if;

  select username, coalesce(avatar_url, '') into v_my_uname, v_my_avatar
  from public.profiles where id = v_uid;

  -- İlk parçayı belirle
  v_first_track := p_track_json;
  if v_first_track is null and jsonb_typeof(p_queue_tracks) = 'array' and jsonb_array_length(p_queue_tracks) > 0 then
    v_first_track := p_queue_tracks->0;
  end if;

  if v_first_track is null then
    raise exception 'En az bir şarkı seçilmelidir.' using errcode = '22023';
  end if;

  -- Aynı birebir sohbette hâlihazırda açık oturum varsa onu güncelle, yoksa yeni oluştur
  select * into v_session
  from public.shared_listening_sessions
  where conversation_id = p_conversation_id
    and status in ('waiting', 'active')
    and ((user_a = v_uid and user_b = p_peer_user_id) or (user_a = p_peer_user_id and user_b = v_uid))
  order by server_updated_at desc
  limit 1
  for update;

  if not found then
    insert into public.shared_listening_sessions (
      conversation_id,
      user_a,
      user_b,
      status,
      source_mode,
      current_track,
      current_track_index,
      playback_state,
      position_ms,
      playback_started_at,
      command_seq,
      last_command_by,
      last_command_type,
      server_updated_at
    ) values (
      p_conversation_id,
      v_uid,
      p_peer_user_id,
      'waiting',
      v_mode,
      v_first_track,
      0,
      'paused',
      0,
      v_now,
      1,
      v_uid,
      'invite',
      v_now
    )
    returning * into v_session;
  else
    update public.shared_listening_sessions
    set
      source_mode = v_mode,
      current_track = v_first_track,
      current_track_index = 0,
      playback_state = case when status = 'active' then 'playing' else 'paused' end,
      position_ms = 0,
      playback_started_at = case when status = 'active' then v_now + interval '350 milliseconds' else v_now end,
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = case when p_playlist_id is not null then 'load_playlist' else 'set_track' end,
      server_updated_at = v_now
    where id = v_session.id
    returning * into v_session;
  end if;

  -- Katılımcıları kaydet
  insert into public.shared_listening_participants (session_id, user_id, connection_state, joined_at, last_heartbeat_at)
  values (v_session.id, v_uid, 'connected', v_now, v_now)
  on conflict (session_id, user_id) do update
  set connection_state = 'connected', last_heartbeat_at = v_now;

  insert into public.shared_listening_participants (session_id, user_id, connection_state, joined_at, last_heartbeat_at)
  values (v_session.id, p_peer_user_id, case when v_session.status = 'active' then 'connected' else 'connecting' end, v_now, v_now)
  on conflict (session_id, user_id) do update
  set last_heartbeat_at = v_now;

  -- Sırayı (queue) sıfırla ve doldur
  delete from public.shared_listening_queue where session_id = v_session.id;

  if jsonb_typeof(p_queue_tracks) = 'array' and jsonb_array_length(p_queue_tracks) > 0 then
    v_pos := 0;
    for v_item in select * from jsonb_array_elements(p_queue_tracks) loop
      exit when v_pos >= 50;
      insert into public.shared_listening_queue (
        session_id, position, track_id, track_json, added_by, added_by_username, added_by_avatar
      ) values (
        v_session.id,
        v_pos,
        coalesce(v_item->>'id', gen_random_uuid()::text),
        v_item,
        v_uid,
        coalesce(v_my_uname, ''),
        nullif(v_my_avatar, '')
      );
      v_pos := v_pos + 1;
    end loop;
  else
    insert into public.shared_listening_queue (
      session_id, position, track_id, track_json, added_by, added_by_username, added_by_avatar
    ) values (
      v_session.id,
      0,
      coalesce(v_first_track->>'id', gen_random_uuid()::text),
      v_first_track,
      v_uid,
      coalesce(v_my_uname, ''),
      nullif(v_my_avatar, '')
    );
  end if;

  -- Eski bekleyen davetleri expire et, yeni davet oluştur
  update public.music_invites
  set status = 'expired', updated_at = v_now
  where conversation_id = p_conversation_id
    and invitee_id = p_peer_user_id
    and status = 'pending';

  insert into public.music_invites (
    session_id,
    conversation_id,
    inviter_id,
    invitee_id,
    invite_kind,
    track_json,
    playlist_id,
    playlist_title,
    status
  ) values (
    v_session.id,
    p_conversation_id,
    v_uid,
    p_peer_user_id,
    case when p_playlist_id is not null then 'playlist' else 'track' end,
    v_first_track,
    p_playlist_id,
    p_playlist_title,
    case when v_session.status = 'active' then 'accepted' else 'pending' end
  )
  returning id into v_invite_id;

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'invite_id', v_invite_id,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

grant execute on function public.create_or_invite_shared_listening(uuid, uuid, text, jsonb, jsonb, uuid, text) to authenticated;

-- ============================================================================
-- RPC 3: BERABER DİNLE DAVETİNİ KABUL ET / REDDET
-- ============================================================================
create or replace function public.respond_shared_listening_invite(
  p_invite_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.music_invites;
  v_session public.shared_listening_sessions;
  v_now timestamptz := clock_timestamp();
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  select * into v_inv
  from public.music_invites
  where id = p_invite_id and invitee_id = v_uid
  for update;

  if not found then
    raise exception 'Davet bulunamadı' using errcode = 'P0002';
  end if;

  if not p_accept then
    update public.music_invites
    set status = 'declined', updated_at = v_now
    where id = p_invite_id;

    return jsonb_build_object(
      'accepted', false,
      'session', null,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  update public.music_invites
  set status = 'accepted', updated_at = v_now
  where id = p_invite_id;

  -- İki cihaz aynı anda başlasın diye +400ms ileri başlangıç zamanı verilir
  update public.shared_listening_sessions
  set
    status = 'active',
    playback_state = 'playing',
    position_ms = 0,
    playback_started_at = v_now + interval '400 milliseconds',
    command_seq = command_seq + 1,
    last_command_by = v_uid,
    last_command_type = 'accept_start',
    server_updated_at = v_now
  where id = v_inv.session_id
    and (user_a = v_uid or user_b = v_uid)
  returning * into v_session;

  insert into public.shared_listening_participants (session_id, user_id, connection_state, joined_at, last_heartbeat_at)
  values (v_session.id, v_uid, 'connected', v_now, v_now)
  on conflict (session_id, user_id) do update
  set connection_state = 'connected', last_heartbeat_at = v_now;

  insert into public.shared_listening_commands (session_id, seq, actor_id, command_type, payload, server_ts)
  values (v_session.id, v_session.command_seq, v_uid, 'play', jsonb_build_object('position_ms', 0, 'accepted', true), v_now);

  return jsonb_build_object(
    'accepted', true,
    'session', to_jsonb(v_session),
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

grant execute on function public.respond_shared_listening_invite(uuid, boolean) to authenticated;

-- ============================================================================
-- RPC 4: ATOMİK SUNUCU SIRALI OYNATMA KOMUTU (İKİ TARAF EŞİT YETKİLİ!)
-- ============================================================================
create or replace function public.apply_shared_listening_command(
  p_session_id uuid,
  p_command_type text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.shared_listening_sessions;
  v_now timestamptz := clock_timestamp();
  v_live_pos integer;
  v_target_pos integer;
  v_target_idx integer;
  v_queue_count integer;
  v_next_track jsonb;
  v_expected_seq bigint;
  v_my_uname text;
  v_my_avatar text;
  v_item jsonb;
  v_pos integer;
  v_del_id uuid;
  v_del_owner uuid;
  v_other_active integer;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;

  -- Satır kilidi (FOR UPDATE): aynı saniyede iki komut gelirse kesin sunucu sırası korunur!
  select * into v_session
  from public.shared_listening_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Ortak dinleme oturumu bulunamadı' using errcode = 'P0002';
  end if;

  -- Güvenlik: Yalnızca oturumdaki user_a veya user_b işlem yapabilir!
  if v_session.user_a <> v_uid and v_session.user_b <> v_uid then
    raise exception 'Bu ortak dinleme oturumuna yetkin yok' using errcode = '42501';
  end if;

  if v_session.status = 'ended' and p_command_type <> 'leave' then
    raise exception 'Bu oturum sona ermiş' using errcode = '22023';
  end if;

  -- Şu anki canlı konumu sunucu saatinden hesapla
  if v_session.playback_state = 'playing' then
    v_live_pos := greatest(
      0,
      v_session.position_ms + floor(extract(epoch from (v_now - v_session.playback_started_at)) * 1000)::integer
    );
  else
    v_live_pos := greatest(0, v_session.position_ms);
  end if;

  if p_command_type = 'play' then
    v_target_pos := coalesce((p_payload->>'position_ms')::integer, v_live_pos);
    update public.shared_listening_sessions
    set
      status = 'active',
      playback_state = 'playing',
      position_ms = greatest(0, v_target_pos),
      playback_started_at = v_now + interval '220 milliseconds',
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'play',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'pause' then
    v_target_pos := coalesce((p_payload->>'position_ms')::integer, v_live_pos);
    update public.shared_listening_sessions
    set
      playback_state = 'paused',
      position_ms = greatest(0, v_target_pos),
      playback_started_at = v_now,
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'pause',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'seek' then
    v_target_pos := greatest(0, coalesce((p_payload->>'position_ms')::integer, 0));
    update public.shared_listening_sessions
    set
      position_ms = v_target_pos,
      playback_started_at = case when playback_state = 'playing' then v_now + interval '180 milliseconds' else v_now end,
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'seek',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type in ('skip_next', 'skip_prev', 'jump_index') then
    -- Çift otomatik geçiş koruması (track_ended için expected_seq kontrolü)
    v_expected_seq := nullif(p_payload->>'expected_seq', '')::bigint;
    if v_expected_seq is not null and v_expected_seq <> v_session.command_seq then
      return jsonb_build_object(
        'session', to_jsonb(v_session),
        'server_time_ms', (extract(epoch from v_now) * 1000)::bigint,
        'skipped_stale', true
      );
    end if;

    select count(*) into v_queue_count
    from public.shared_listening_queue
    where session_id = p_session_id;

    if v_queue_count = 0 then
      return jsonb_build_object(
        'session', to_jsonb(v_session),
        'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
      );
    end if;

    if p_command_type = 'skip_next' then
      v_target_idx := (v_session.current_track_index + 1) % v_queue_count;
    elsif p_command_type = 'skip_prev' then
      v_target_idx := (v_session.current_track_index - 1 + v_queue_count) % v_queue_count;
    else
      v_target_idx := greatest(0, least(v_queue_count - 1, coalesce((p_payload->>'index')::integer, 0)));
    end if;

    select track_json into v_next_track
    from public.shared_listening_queue
    where session_id = p_session_id
    order by position asc, created_at asc
    offset v_target_idx
    limit 1;

    if v_next_track is not null then
      update public.shared_listening_sessions
      set
        status = 'active',
        current_track = v_next_track,
        current_track_index = v_target_idx,
        playback_state = 'playing',
        position_ms = 0,
        playback_started_at = v_now + interval '300 milliseconds',
        command_seq = command_seq + 1,
        last_command_by = v_uid,
        last_command_type = p_command_type,
        server_updated_at = v_now
      where id = p_session_id
      returning * into v_session;
    end if;

  elsif p_command_type = 'set_track' then
    v_next_track := p_payload->'track';
    if v_next_track is null then
      raise exception 'Parça verisi eksik' using errcode = '22023';
    end if;

    select username, coalesce(avatar_url, '') into v_my_uname, v_my_avatar
    from public.profiles where id = v_uid;

    select coalesce(max(position), -1) + 1 into v_pos
    from public.shared_listening_queue
    where session_id = p_session_id;

    insert into public.shared_listening_queue (
      session_id, position, track_id, track_json, added_by, added_by_username, added_by_avatar
    ) values (
      p_session_id,
      v_pos,
      coalesce(v_next_track->>'id', gen_random_uuid()::text),
      v_next_track,
      v_uid,
      coalesce(v_my_uname, ''),
      nullif(v_my_avatar, '')
    );

    select count(*) - 1 into v_target_idx
    from public.shared_listening_queue
    where session_id = p_session_id;

    update public.shared_listening_sessions
    set
      status = 'active',
      current_track = v_next_track,
      current_track_index = greatest(0, v_target_idx),
      playback_state = 'playing',
      position_ms = 0,
      playback_started_at = v_now + interval '300 milliseconds',
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'set_track',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'queue_add' then
    v_next_track := p_payload->'track';
    if v_next_track is null then
      raise exception 'Parça verisi eksik' using errcode = '22023';
    end if;

    select username, coalesce(avatar_url, '') into v_my_uname, v_my_avatar
    from public.profiles where id = v_uid;

    select coalesce(max(position), -1) + 1 into v_pos
    from public.shared_listening_queue
    where session_id = p_session_id;

    insert into public.shared_listening_queue (
      session_id, position, track_id, track_json, added_by, added_by_username, added_by_avatar
    ) values (
      p_session_id,
      v_pos,
      coalesce(v_next_track->>'id', gen_random_uuid()::text),
      v_next_track,
      v_uid,
      coalesce(v_my_uname, ''),
      nullif(v_my_avatar, '')
    );

    update public.shared_listening_sessions
    set
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'queue_add',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'queue_remove' then
    v_del_id := nullif(p_payload->>'queue_item_id', '')::uuid;
    select added_by into v_del_owner
    from public.shared_listening_queue
    where id = v_del_id and session_id = p_session_id;

    -- Kullanıcı yalnızca kendi eklediği şarkıyı sıradan silebilir
    if v_del_owner is null or v_del_owner <> v_uid then
      raise exception 'Yalnızca kendi eklediğin şarkıları sıradan silebilirsin.' using errcode = '42501';
    end if;

    delete from public.shared_listening_queue
    where id = v_del_id and session_id = p_session_id;

    update public.shared_listening_sessions
    set
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'queue_remove',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'load_playlist' then
    if jsonb_typeof(p_payload->'tracks') <> 'array' or jsonb_array_length(p_payload->'tracks') = 0 then
      raise exception 'Çalma listesi boş' using errcode = '22023';
    end if;

    select username, coalesce(avatar_url, '') into v_my_uname, v_my_avatar
    from public.profiles where id = v_uid;

    delete from public.shared_listening_queue where session_id = p_session_id;
    v_pos := 0;
    for v_item in select * from jsonb_array_elements(p_payload->'tracks') loop
      exit when v_pos >= 50;
      insert into public.shared_listening_queue (
        session_id, position, track_id, track_json, added_by, added_by_username, added_by_avatar
      ) values (
        p_session_id,
        v_pos,
        coalesce(v_item->>'id', gen_random_uuid()::text),
        v_item,
        v_uid,
        coalesce(v_my_uname, ''),
        nullif(v_my_avatar, '')
      );
      v_pos := v_pos + 1;
    end loop;

    v_next_track := (p_payload->'tracks')->0;
    update public.shared_listening_sessions
    set
      status = 'active',
      current_track = v_next_track,
      current_track_index = 0,
      playback_state = 'playing',
      position_ms = 0,
      playback_started_at = v_now + interval '300 milliseconds',
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'load_playlist',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'switch_mode' then
    update public.shared_listening_sessions
    set
      source_mode = case when p_payload->>'source_mode' = 'call' then 'call' else 'chat' end,
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  elsif p_command_type = 'leave' then
    update public.shared_listening_participants
    set connection_state = 'left', last_heartbeat_at = v_now
    where session_id = p_session_id and user_id = v_uid;

    select count(*) into v_other_active
    from public.shared_listening_participants
    where session_id = p_session_id
      and user_id <> v_uid
      and connection_state <> 'left';

    -- Diğer kullanıcı hâlâ içerideyse onun müziği kesilmez; ikisi de ayrıldıysa oturum biter
    update public.shared_listening_sessions
    set
      status = case when v_other_active = 0 then 'ended' else status end,
      command_seq = command_seq + 1,
      last_command_by = v_uid,
      last_command_type = 'leave',
      server_updated_at = v_now
    where id = p_session_id
    returning * into v_session;

  else
    raise exception 'Desteklenmeyen komut: %', p_command_type using errcode = '22023';
  end if;

  insert into public.shared_listening_commands (session_id, seq, actor_id, command_type, payload, server_ts)
  values (p_session_id, v_session.command_seq, v_uid, p_command_type, coalesce(p_payload, '{}'::jsonb), v_now);

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

grant execute on function public.apply_shared_listening_command(uuid, text, jsonb) to authenticated;

-- Realtime yayınları (sadece küçük kontrol/durum olayları — ses verisi asla taşınmaz)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.shared_listening_sessions; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.shared_listening_participants; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.shared_listening_queue; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.music_invites; exception when duplicate_object then null; end;
  end if;
end $$;

notify pgrst, 'reload schema';
