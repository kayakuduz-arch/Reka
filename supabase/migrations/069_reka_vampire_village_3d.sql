-- ============================================================================
-- REKA VAMPİR KÖYLÜ 3D — 7–20 OYUNCULU SUNUCU OTORİTELİ SOSYAL ÇIKARIM OYUNU
-- MIGRATION 069
-- ============================================================================
-- Tamamen eklemelidir; mevcut Reka tablolarını ve politikalarını değiştirmez.
--
-- GİZLİLİK & GÜVENLİK MİMARİSİ:
--   1) `public.vampire_player_secrets`: Her oyuncunun gizli rolü, yalnızca vampirlere
--      özel takım arkadaşı listesi ve yalnızca dedektife özel "Şüpheli/Temiz" raporları.
--      RLS: `user_id = auth.uid()` — başka kimse okuyamaz!
--   2) `public.vampire_night_actions`: Gece eylemleri. RLS ile yalnızca kendi seçimin
--      ve vampirsen diğer vampirlerin saldırı oyları görünür.
--   3) `public.vampire_chat_messages`: `all` / `vampire` / `ghost` kanalları RLS ile
--      ayrılır; yaşayanlar hayalet sohbetini veya vampir sohbetini ASLA okuyamaz.
--   4) Tüm faz geçişleri, vampir oy fazlalığı/ortak karar kontrolü, doktor koruması,
--      dedektif araştırması, oylama, eleme, AFK işaretleme ve kazanan hesabı
--      `SECURITY DEFINER` RPC'lerle satır kilidi (`FOR UPDATE`) altında yürütülür.
-- ============================================================================

create table if not exists public.vampire_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'private' check (mode in ('quick', 'private', 'friends')),
  max_players smallint not null default 12 check (max_players between 7 and 20),
  settings_json jsonb not null default '{}'::jsonb,
  phase text not null default 'lobby'
    check (phase in ('lobby', 'role_reveal', 'night', 'dawn', 'discussion', 'voting', 'elimination', 'finished', 'cancelled')),
  day_number integer not null default 0 check (day_number >= 0),
  version integer not null default 1 check (version >= 1),
  phase_deadline_at timestamptz,
  runoff_candidates jsonb not null default '[]'::jsonb,
  last_dawn_json jsonb,
  last_elimination_json jsonb,
  winner_side text check (winner_side is null or winner_side in ('vampires', 'villagers')),
  win_reason text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists vampire_rooms_open_lobby_idx
  on public.vampire_rooms (mode, phase, updated_at desc)
  where phase = 'lobby';

create table if not exists public.vampire_room_players (
  room_id uuid not null references public.vampire_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_number smallint not null check (seat_number between 1 and 20),
  status text not null default 'joined' check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  alive boolean not null default true,
  is_ghost boolean not null default false,
  is_afk boolean not null default false,
  missed_turns smallint not null default 0,
  revealed_role text check (revealed_role is null or revealed_role in ('vampire', 'doctor', 'detective', 'villager')),
  stats_json jsonb not null default '{"correctVotes":0,"wrongVotes":0,"survivedRounds":0,"survivedSeconds":0,"successfulSaves":0,"successfulInvestigations":0,"vampireEliminations":0}'::jsonb,
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_number)
);

create index if not exists vampire_room_players_user_idx
  on public.vampire_room_players (user_id, status, joined_at desc);

create table if not exists public.vampire_player_secrets (
  room_id uuid not null references public.vampire_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('vampire', 'doctor', 'detective', 'villager')),
  fellow_vampire_ids jsonb not null default '[]'::jsonb,
  detective_reports jsonb not null default '[]'::jsonb,
  last_self_protect_night integer not null default -10,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);

create table if not exists public.vampire_night_actions (
  room_id uuid not null references public.vampire_rooms(id) on delete cascade,
  day_number integer not null,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  action_kind text not null check (action_kind in ('vampire_vote', 'doctor_protect', 'detective_inspect')),
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (room_id, day_number, actor_id)
);

create table if not exists public.vampire_day_votes (
  room_id uuid not null references public.vampire_rooms(id) on delete cascade,
  day_number integer not null,
  runoff_round smallint not null default 0,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  target_key text not null, -- uuid metni veya 'skip'
  created_at timestamptz not null default clock_timestamp(),
  primary key (room_id, day_number, runoff_round, voter_id)
);

create table if not exists public.vampire_chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.vampire_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  sender_seat smallint not null default 0,
  channel text not null default 'all' check (channel in ('all', 'vampire', 'ghost')),
  body text not null,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists vampire_chat_room_idx
  on public.vampire_chat_messages (room_id, created_at asc);

create table if not exists public.vampire_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0,
  losses integer not null default 0,
  vampire_wins integer not null default 0,
  villager_wins integer not null default 0,
  total_matches integer not null default 0,
  correct_votes integer not null default 0,
  successful_saves integer not null default 0,
  successful_investigations integer not null default 0,
  vampire_eliminations integer not null default 0,
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.vampire_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.vampire_rooms(id) on delete cascade,
  winner_side text not null check (winner_side in ('vampires', 'villagers')),
  player_ids uuid[] not null default '{}',
  player_count smallint not null default 7,
  days_played integer not null default 1,
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists vampire_history_players_gin
  on public.vampire_match_history using gin (player_ids);

-- ===================== RLS POLİTİKALARI =====================
alter table public.vampire_rooms enable row level security;
alter table public.vampire_room_players enable row level security;
alter table public.vampire_player_secrets enable row level security;
alter table public.vampire_night_actions enable row level security;
alter table public.vampire_day_votes enable row level security;
alter table public.vampire_chat_messages enable row level security;
alter table public.vampire_player_stats enable row level security;
alter table public.vampire_match_history enable row level security;

create or replace function public.vampire_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.vampire_room_players
    where room_id = p_room_id and user_id = p_user_id and status in ('invited', 'joined')
  );
$$;

drop policy if exists vampire_rooms_select on public.vampire_rooms;
create policy vampire_rooms_select on public.vampire_rooms
  for select to authenticated
  using (
    (phase = 'lobby' and coalesce((settings_json->>'isPrivate')::boolean, false) = false)
    or public.vampire_is_member(id, auth.uid())
  );

drop policy if exists vampire_players_select on public.vampire_room_players;
create policy vampire_players_select on public.vampire_room_players
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.vampire_is_member(room_id, auth.uid())
    or exists (
      select 1 from public.vampire_rooms r
      where r.id = room_id and r.phase = 'lobby'
        and coalesce((r.settings_json->>'isPrivate')::boolean, false) = false
    )
  );

-- SADECE KENDİ GİZLİ ROLÜNÜ VE RAPORLARINI OKUYABİLİRSİN!
drop policy if exists vampire_secrets_self on public.vampire_player_secrets;
create policy vampire_secrets_self on public.vampire_player_secrets
  for select to authenticated
  using (user_id = auth.uid());

-- GECE EYLEMLERİ: Kendi eylemin + vampirsen diğer vampirlerin saldırı oyları
drop policy if exists vampire_night_actions_select on public.vampire_night_actions;
create policy vampire_night_actions_select on public.vampire_night_actions
  for select to authenticated
  using (
    actor_id = auth.uid()
    or (
      action_kind = 'vampire_vote'
      and exists (
        select 1 from public.vampire_player_secrets s
        where s.room_id = vampire_night_actions.room_id
          and s.user_id = auth.uid()
          and s.role = 'vampire'
      )
    )
  );

drop policy if exists vampire_day_votes_select on public.vampire_day_votes;
create policy vampire_day_votes_select on public.vampire_day_votes
  for select to authenticated
  using (public.vampire_is_member(room_id, auth.uid()));

-- SOHBET KANALLARI: Hayaletler yalnızca hayaletleri, vampirler vampir sohbetini görür!
drop policy if exists vampire_chat_select on public.vampire_chat_messages;
create policy vampire_chat_select on public.vampire_chat_messages
  for select to authenticated
  using (
    public.vampire_is_member(room_id, auth.uid())
    and (
      channel = 'all'
      or (
        channel = 'vampire'
        and exists (
          select 1 from public.vampire_player_secrets s
          where s.room_id = vampire_chat_messages.room_id
            and s.user_id = auth.uid()
            and s.role = 'vampire'
        )
      )
      or (
        channel = 'ghost'
        and exists (
          select 1 from public.vampire_room_players rp
          where rp.room_id = vampire_chat_messages.room_id
            and rp.user_id = auth.uid()
            and (rp.is_ghost = true or rp.alive = false)
        )
      )
    )
  );

drop policy if exists vampire_stats_select on public.vampire_player_stats;
create policy vampire_stats_select on public.vampire_player_stats
  for select to authenticated
  using (true);

drop policy if exists vampire_history_select on public.vampire_match_history;
create policy vampire_history_select on public.vampire_match_history
  for select to authenticated
  using (auth.uid() = any(player_ids));

-- ===================== YARDIMCI FONKSİYONLAR =====================
create or replace function public.vampire_gen_code()
returns text
language plpgsql
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_try int := 0;
begin
  loop
    v_try := v_try + 1;
    v_code := 'VK';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.vampire_rooms where room_code = v_code) or v_try > 30;
  end loop;
  return v_code;
end;
$$;

-- Kazanan kontrolü + maç bitirme iç fonksiyonu
create or replace function public.vampire_check_and_finalize(p_room_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.vampire_rooms;
  v_live_vamp int;
  v_live_other int;
  v_winner text;
  v_reason text;
  v_results jsonb;
  v_pids uuid[];
  v_rec record;
begin
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found then return false; end if;

  select
    count(*) filter (where rp.alive and s.role = 'vampire'),
    count(*) filter (where rp.alive and s.role <> 'vampire')
  into v_live_vamp, v_live_other
  from public.vampire_room_players rp
  join public.vampire_player_secrets s on s.room_id = rp.room_id and s.user_id = rp.user_id
  where rp.room_id = p_room_id and rp.status = 'joined';

  if v_live_vamp = 0 then
    v_winner := 'villagers';
    v_reason := 'Köydeki tüm vampirler bulundu ve sürgün edildi!';
  elsif v_live_vamp >= v_live_other then
    v_winner := 'vampires';
    v_reason := 'Vampirler köyde sayısal üstünlüğü ele geçirdi!';
  else
    return false;
  end if;

  -- Maç bitiminde TÜM oyuncuların gerçek rollerini açıkla
  update public.vampire_room_players rp
  set revealed_role = s.role
  from public.vampire_player_secrets s
  where rp.room_id = p_room_id and s.room_id = p_room_id and s.user_id = rp.user_id;

  select array_agg(rp.user_id),
         coalesce(jsonb_agg(jsonb_build_object(
           'user_id', rp.user_id,
           'role', s.role,
           'won', ((v_winner = 'vampires' and s.role = 'vampire') or (v_winner = 'villagers' and s.role <> 'vampire')),
           'alive', rp.alive
         )), '[]'::jsonb)
  into v_pids, v_results
  from public.vampire_room_players rp
  join public.vampire_player_secrets s on s.room_id = rp.room_id and s.user_id = rp.user_id
  where rp.room_id = p_room_id and rp.status in ('joined', 'left');

  update public.vampire_rooms
  set
    phase = 'finished',
    winner_side = v_winner,
    win_reason = v_reason,
    finished_at = clock_timestamp(),
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id;

  insert into public.vampire_match_history (room_id, winner_side, player_ids, player_count, days_played, results_json)
  values (p_room_id, v_winner, coalesce(v_pids, '{}'), coalesce(array_length(v_pids, 1), 7), greatest(1, v_room.day_number), v_results)
  on conflict (room_id) do nothing;

  for v_rec in
    select rp.user_id, s.role, rp.stats_json
    from public.vampire_room_players rp
    join public.vampire_player_secrets s on s.room_id = rp.room_id and s.user_id = rp.user_id
    where rp.room_id = p_room_id and rp.status in ('joined', 'left')
  loop
    insert into public.vampire_player_stats (
      user_id, wins, losses, vampire_wins, villager_wins, total_matches,
      correct_votes, successful_saves, successful_investigations, vampire_eliminations, updated_at
    )
    values (
      v_rec.user_id,
      case when (v_winner = 'vampires' and v_rec.role = 'vampire') or (v_winner = 'villagers' and v_rec.role <> 'vampire') then 1 else 0 end,
      case when (v_winner = 'vampires' and v_rec.role = 'vampire') or (v_winner = 'villagers' and v_rec.role <> 'vampire') then 0 else 1 end,
      case when v_winner = 'vampires' and v_rec.role = 'vampire' then 1 else 0 end,
      case when v_winner = 'villagers' and v_rec.role <> 'vampire' then 1 else 0 end,
      1,
      coalesce((v_rec.stats_json->>'correctVotes')::int, 0),
      coalesce((v_rec.stats_json->>'successfulSaves')::int, 0),
      coalesce((v_rec.stats_json->>'successfulInvestigations')::int, 0),
      coalesce((v_rec.stats_json->>'vampireEliminations')::int, 0),
      clock_timestamp()
    )
    on conflict (user_id) do update set
      wins = vampire_player_stats.wins + excluded.wins,
      losses = vampire_player_stats.losses + excluded.losses,
      vampire_wins = vampire_player_stats.vampire_wins + excluded.vampire_wins,
      villager_wins = vampire_player_stats.villager_wins + excluded.villager_wins,
      total_matches = vampire_player_stats.total_matches + 1,
      correct_votes = vampire_player_stats.correct_votes + excluded.correct_votes,
      successful_saves = vampire_player_stats.successful_saves + excluded.successful_saves,
      successful_investigations = vampire_player_stats.successful_investigations + excluded.successful_investigations,
      vampire_eliminations = vampire_player_stats.vampire_eliminations + excluded.vampire_eliminations,
      updated_at = clock_timestamp();
  end loop;

  return true;
end;
$$;

-- ===================== RPC 1: ODA OLUŞTUR & HIZLI MAÇ & KATIL =====================
create or replace function public.vampire_create_room(
  p_mode text default 'private',
  p_max_players smallint default 12,
  p_settings jsonb default '{}'::jsonb,
  p_invite_user_ids uuid[] default '{}',
  p_conversation_id uuid default null
)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.vampire_rooms;
  v_seat smallint := 2;
  v_inv uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if p_max_players < 7 or p_max_players > 20 then
    raise exception 'INVALID_CAPACITY: Oyuncu kapasitesi 7 ile 20 arasında olmalıdır.';
  end if;

  insert into public.vampire_rooms (
    room_code, conversation_id, host_id, mode, max_players, settings_json, phase
  )
  values (
    public.vampire_gen_code(),
    p_conversation_id,
    v_me,
    case when p_mode in ('quick', 'private', 'friends') then p_mode else 'private' end,
    p_max_players,
    coalesce(p_settings, '{}'::jsonb),
    'lobby'
  )
  returning * into v_room;

  insert into public.vampire_room_players (room_id, user_id, seat_number, status, is_ready)
  values (v_room.id, v_me, 1, 'joined', true);

  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat <= p_max_players then
        insert into public.vampire_room_players (room_id, user_id, seat_number, status, is_ready)
        values (v_room.id, v_inv, v_seat, 'invited', false)
        on conflict do nothing;
        v_seat := v_seat + 1;
      end if;
    end loop;
  end if;

  return v_room;
end;
$$;

create or replace function public.vampire_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.vampire_rooms;
  v_existing public.vampire_room_players;
  v_cnt int;
  v_next_seat smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if p_room_id is not null then
    select * into v_room from public.vampire_rooms where id = p_room_id for update;
  elsif p_room_code is not null then
    select * into v_room from public.vampire_rooms where upper(room_code) = upper(trim(p_room_code)) for update;
  end if;

  if not found then raise exception 'ROOM_NOT_FOUND: Vampir Köylü odası bulunamadı.'; end if;

  select * into v_existing from public.vampire_room_players where room_id = v_room.id and user_id = v_me;
  if found and v_existing.status = 'joined' then
    update public.vampire_room_players set last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
    return v_room;
  end if;

  if v_room.phase <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED: Bu köyde maç zaten başladı.';
  end if;

  if found and v_existing.status = 'invited' then
    update public.vampire_room_players
    set status = 'joined', is_ready = true, last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
  else
    select count(*) into v_cnt from public.vampire_room_players where room_id = v_room.id and status = 'joined';
    if v_cnt >= v_room.max_players then raise exception 'ROOM_FULL: Oda dolu.'; end if;

    select s into v_next_seat
    from generate_series(1, v_room.max_players) as s
    where not exists (select 1 from public.vampire_room_players where room_id = v_room.id and seat_number = s)
    order by s asc limit 1;

    if v_next_seat is null then raise exception 'ROOM_FULL: Boş koltuk yok.'; end if;

    insert into public.vampire_room_players (room_id, user_id, seat_number, status, is_ready)
    values (v_room.id, v_me, v_next_seat, 'joined', true)
    on conflict (room_id, user_id) do update set status = 'joined', is_ready = true, last_seen_at = clock_timestamp();
  end if;

  update public.vampire_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = v_room.id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.vampire_find_quick_match()
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room_id uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  select r.id into v_room_id
  from public.vampire_rooms r
  left join public.vampire_room_players rp on rp.room_id = r.id and rp.status = 'joined'
  where r.mode = 'quick'
    and r.phase = 'lobby'
    and r.created_at > clock_timestamp() - interval '2 hours'
  group by r.id
  having count(rp.user_id) < r.max_players
  order by count(rp.user_id) desc, r.updated_at desc
  limit 1;

  if v_room_id is not null then
    return public.vampire_join_room(v_room_id, null::text);
  end if;

  return public.vampire_create_room(
    'quick'::text,
    12::smallint,
    '{"isPrivate":false}'::jsonb,
    '{}'::uuid[],
    null::uuid
  );
end;
$$;

create or replace function public.vampire_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.vampire_room_players
  where room_id = p_room_id and user_id = auth.uid() and status = 'invited';
end;
$$;

create or replace function public.vampire_update_settings(p_room_id uuid, p_settings jsonb, p_max_players smallint default null)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.vampire_rooms;
begin
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found or v_room.host_id <> auth.uid() then raise exception 'ONLY_HOST'; end if;
  if v_room.phase <> 'lobby' then raise exception 'ONLY_IN_LOBBY'; end if;

  update public.vampire_rooms
  set
    settings_json = coalesce(p_settings, settings_json),
    max_players = coalesce(greatest(7, least(20, p_max_players)), max_players),
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.vampire_set_ready(p_room_id uuid, p_ready boolean)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.vampire_rooms;
begin
  update public.vampire_room_players
  set is_ready = p_ready, last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';

  update public.vampire_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

-- ===================== RPC 2: OYUNU BAŞLAT & OTOMATİK ROL DAĞITIMI (7–20) =====================
create or replace function public.vampire_start_game(p_room_id uuid)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.vampire_rooms;
  v_players uuid[];
  v_n int;
  v_vamp_cnt int;
  v_doc_cnt int;
  v_det_cnt int;
  v_roles text[] := '{}';
  v_vamp_ids jsonb;
  i int;
begin
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> auth.uid() then raise exception 'ONLY_HOST: Oyunu yalnızca oda sahibi başlatabilir.'; end if;
  if v_room.phase <> 'lobby' then raise exception 'ALREADY_STARTED'; end if;

  select array_agg(user_id order by random()) into v_players
  from public.vampire_room_players
  where room_id = p_room_id and status = 'joined';

  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n < 7 or v_n > 20 then
    raise exception 'NEED_7_PLAYERS: Vampir Köylü en az 7, en fazla 20 oyuncuyla başlar.';
  end if;

  if v_n <= 9 then
    v_vamp_cnt := 2; v_doc_cnt := 1; v_det_cnt := 1;
  elsif v_n <= 14 then
    v_vamp_cnt := 3; v_doc_cnt := 1; v_det_cnt := 1;
  else
    v_vamp_cnt := 4;
    v_doc_cnt := case when v_n >= 17 then 2 else 1 end;
    v_det_cnt := case when v_n >= 16 then 2 else 1 end;
  end if;

  for i in 1..v_vamp_cnt loop v_roles := array_append(v_roles, 'vampire'); end loop;
  for i in 1..v_doc_cnt loop v_roles := array_append(v_roles, 'doctor'); end loop;
  for i in 1..v_det_cnt loop v_roles := array_append(v_roles, 'detective'); end loop;
  while coalesce(array_length(v_roles, 1), 0) < v_n loop
    v_roles := array_append(v_roles, 'villager');
  end loop;

  delete from public.vampire_player_secrets where room_id = p_room_id;
  delete from public.vampire_night_actions where room_id = p_room_id;
  delete from public.vampire_day_votes where room_id = p_room_id;

  for i in 1..v_n loop
    insert into public.vampire_player_secrets (room_id, user_id, role)
    values (p_room_id, v_players[i], v_roles[i]);
  end loop;

  select coalesce(jsonb_agg(user_id), '[]'::jsonb) into v_vamp_ids
  from public.vampire_player_secrets
  where room_id = p_room_id and role = 'vampire';

  -- Yalnızca vampirler birbirlerini görebilir!
  update public.vampire_player_secrets
  set fellow_vampire_ids = v_vamp_ids
  where room_id = p_room_id and role = 'vampire';

  update public.vampire_room_players
  set alive = true, is_ghost = false, is_afk = false, missed_turns = 0, revealed_role = null
  where room_id = p_room_id and status = 'joined';

  update public.vampire_rooms
  set
    phase = 'role_reveal',
    day_number = 1,
    phase_deadline_at = clock_timestamp() + interval '7 seconds',
    started_at = clock_timestamp(),
    last_dawn_json = null,
    last_elimination_json = null,
    winner_side = null,
    win_reason = null,
    runoff_candidates = '[]'::jsonb,
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- ===================== RPC 3: GECE EYLEMİ & GÜNDÜZ OYU & SOHBET =====================
create or replace function public.vampire_submit_night_action(p_room_id uuid, p_target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.vampire_rooms;
  v_secret public.vampire_player_secrets;
  v_actor public.vampire_room_players;
  v_target public.vampire_room_players;
  v_target_role text;
  v_kind text;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'night' then raise exception 'NOT_NIGHT'; end if;

  select * into v_actor from public.vampire_room_players where room_id = p_room_id and user_id = v_me;
  if not found or not v_actor.alive then raise exception 'NOT_ALIVE'; end if;

  select * into v_target from public.vampire_room_players where room_id = p_room_id and user_id = p_target_id;
  if not found or not v_target.alive then raise exception 'TARGET_NOT_ALIVE'; end if;

  select * into v_secret from public.vampire_player_secrets where room_id = p_room_id and user_id = v_me;
  select role into v_target_role from public.vampire_player_secrets where room_id = p_room_id and user_id = p_target_id;

  if v_secret.role = 'vampire' then
    if v_target_role = 'vampire' then raise exception 'CANNOT_TARGET_VAMPIRE'; end if;
    v_kind := 'vampire_vote';
  elsif v_secret.role = 'doctor' then
    if p_target_id = v_me then
      if coalesce((v_room.settings_json->>'allowDoctorSelfProtect')::boolean, true) = false then
        raise exception 'SELF_PROTECT_DISABLED';
      end if;
      if v_room.day_number - v_secret.last_self_protect_night <= 1 then
        raise exception 'CONSECUTIVE_SELF_PROTECT';
      end if;
    end if;
    v_kind := 'doctor_protect';
  elsif v_secret.role = 'detective' then
    if p_target_id = v_me then raise exception 'CANNOT_INSPECT_SELF'; end if;
    v_kind := 'detective_inspect';
  else
    raise exception 'NO_NIGHT_ABILITY';
  end if;

  insert into public.vampire_night_actions (room_id, day_number, actor_id, action_kind, target_id)
  values (p_room_id, v_room.day_number, v_me, v_kind, p_target_id)
  on conflict (room_id, day_number, actor_id) do update
    set target_id = excluded.target_id, created_at = clock_timestamp();

  return jsonb_build_object('ok', true, 'action_kind', v_kind, 'target_id', p_target_id);
end;
$$;

create or replace function public.vampire_submit_day_vote(p_room_id uuid, p_target_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.vampire_rooms;
  v_voter public.vampire_room_players;
  v_runoff smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'voting' then raise exception 'NOT_VOTING'; end if;

  select * into v_voter from public.vampire_room_players where room_id = p_room_id and user_id = v_me;
  if not found or not v_voter.alive then raise exception 'NOT_ALIVE'; end if;

  v_runoff := case when jsonb_array_length(v_room.runoff_candidates) > 0 then 1 else 0 end;

  if p_target_key <> 'skip' then
    if not exists (
      select 1 from public.vampire_room_players
      where room_id = p_room_id and user_id = p_target_key::uuid and alive = true
    ) then
      raise exception 'TARGET_NOT_ALIVE';
    end if;
    if v_runoff = 1 and not (v_room.runoff_candidates ? p_target_key) then
      raise exception 'NOT_IN_RUNOFF';
    end if;
  end if;

  insert into public.vampire_day_votes (room_id, day_number, runoff_round, voter_id, target_key)
  values (p_room_id, v_room.day_number, v_runoff, v_me, p_target_key)
  on conflict (room_id, day_number, runoff_round, voter_id) do update
    set target_key = excluded.target_key, created_at = clock_timestamp();

  return jsonb_build_object('ok', true, 'target_key', p_target_key);
end;
$$;

-- ===================== RPC 4: OTORİTER FAZ GEÇİŞİ (GECE->SABAH->TARTIŞMA->OYLAMA->ELEME) =====================
create or replace function public.vampire_advance_phase(p_room_id uuid, p_force boolean default false)
returns public.vampire_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.vampire_rooms;
  v_night_sec int;
  v_disc_sec int;
  v_vote_sec int;
  v_reveal_role boolean;
  v_kill_rule text;
  v_tie_rule text;
  v_vamp_target uuid;
  v_live_vamps int;
  v_vamp_votes_cnt int;
  v_distinct_targets int;
  v_top_cnt int;
  v_tie_cnt int;
  v_saved boolean := false;
  v_victim uuid := null;
  v_victim_name text;
  v_victim_role text;
  v_det record;
  v_t_role text;
  v_t_name text;
  v_runoff smallint;
  v_elim_target uuid := null;
  v_elim_votes int := 0;
  v_skip_votes int := 0;
  v_top_keys text[];
  v_elim_name text;
  v_elim_role text;
begin
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found or v_room.phase in ('lobby', 'finished', 'cancelled') then
    return v_room;
  end if;

  if not p_force and v_room.phase_deadline_at is not null and clock_timestamp() < v_room.phase_deadline_at then
    return v_room;
  end if;

  v_night_sec := coalesce((v_room.settings_json->>'nightSeconds')::int, 30);
  v_disc_sec := coalesce((v_room.settings_json->>'discussionSeconds')::int, 90);
  v_vote_sec := coalesce((v_room.settings_json->>'votingSeconds')::int, 30);
  v_reveal_role := coalesce((v_room.settings_json->>'revealRoleOnDeath')::boolean, true);
  v_kill_rule := coalesce(v_room.settings_json->>'vampireKillRule', 'majority');
  v_tie_rule := coalesce(v_room.settings_json->>'tieRule', 'no_elimination');

  if v_room.phase = 'role_reveal' then
    update public.vampire_rooms
    set phase = 'night', phase_deadline_at = clock_timestamp() + make_interval(secs => v_night_sec),
        version = version + 1, updated_at = clock_timestamp()
    where id = p_room_id returning * into v_room;
    return v_room;
  end if;

  if v_room.phase = 'night' then
    -- 1) Vampir saldırı oyu çözümü (Ortak karar veya Oy fazlalığı)
    select count(*) into v_live_vamps
    from public.vampire_room_players rp
    join public.vampire_player_secrets s on s.room_id = rp.room_id and s.user_id = rp.user_id
    where rp.room_id = p_room_id and rp.status = 'joined' and rp.alive and s.role = 'vampire';

    select count(*), count(distinct target_id)
    into v_vamp_votes_cnt, v_distinct_targets
    from public.vampire_night_actions
    where room_id = p_room_id and day_number = v_room.day_number and action_kind = 'vampire_vote';

    if v_vamp_votes_cnt > 0 then
      if v_kill_rule = 'consensus' then
        if v_distinct_targets = 1 and v_vamp_votes_cnt = v_live_vamps then
          select target_id into v_vamp_target
          from public.vampire_night_actions
          where room_id = p_room_id and day_number = v_room.day_number and action_kind = 'vampire_vote'
          limit 1;
        end if;
      else
        with tallied as (
          select target_id, count(*) as c
          from public.vampire_night_actions
          where room_id = p_room_id and day_number = v_room.day_number and action_kind = 'vampire_vote'
          group by target_id
        ), mx as (select max(c) as mc from tallied)
        select count(*), max(t.c) into v_tie_cnt, v_top_cnt
        from tallied t, mx where t.c = mx.mc;

        if v_tie_cnt = 1 then
          select target_id into v_vamp_target
          from public.vampire_night_actions
          where room_id = p_room_id and day_number = v_room.day_number and action_kind = 'vampire_vote'
          group by target_id
          order by count(*) desc
          limit 1;
        end if;
      end if;
    end if;

    -- 2) Doktor koruması & ardışık kendi koruma kaydı
    update public.vampire_player_secrets s
    set last_self_protect_night = v_room.day_number
    from public.vampire_night_actions a
    where a.room_id = p_room_id and a.day_number = v_room.day_number
      and a.action_kind = 'doctor_protect' and a.actor_id = a.target_id
      and s.room_id = p_room_id and s.user_id = a.actor_id;

    if v_vamp_target is not null then
      select exists (
        select 1 from public.vampire_night_actions
        where room_id = p_room_id and day_number = v_room.day_number
          and action_kind = 'doctor_protect' and target_id = v_vamp_target
      ) into v_saved;
      if not v_saved then
        v_victim := v_vamp_target;
      end if;
    end if;

    -- 3) Dedektif raporları (yalnızca kendi gizli satırına eklenir!)
    for v_det in
      select actor_id, target_id
      from public.vampire_night_actions
      where room_id = p_room_id and day_number = v_room.day_number and action_kind = 'detective_inspect'
    loop
      select role into v_t_role from public.vampire_player_secrets where room_id = p_room_id and user_id = v_det.target_id;
      select display_name into v_t_name from public.profiles where id = v_det.target_id;
      update public.vampire_player_secrets
      set detective_reports = detective_reports || jsonb_build_object(
        'nightNumber', v_room.day_number,
        'targetId', v_det.target_id,
        'targetName', coalesce(v_t_name, 'Oyuncu'),
        'verdict', case when v_t_role = 'vampire' then 'suspicious' else 'clean' end
      )
      where room_id = p_room_id and user_id = v_det.actor_id;
    end loop;

    if v_victim is not null then
      select display_name into v_victim_name from public.profiles where id = v_victim;
      select role into v_victim_role from public.vampire_player_secrets where room_id = p_room_id and user_id = v_victim;

      update public.vampire_room_players
      set alive = false, is_ghost = true,
          revealed_role = case when v_reveal_role then v_victim_role else null end
      where room_id = p_room_id and user_id = v_victim;
    end if;

    update public.vampire_rooms
    set
      last_dawn_json = jsonb_build_object(
        'nightNumber', v_room.day_number,
        'victimId', v_victim,
        'victimName', v_victim_name,
        'victimRole', case when v_reveal_role then v_victim_role else null end,
        'savedByDoctor', v_saved,
        'vampireNoConsensus', (v_victim is null and not v_saved),
        'headline', case when v_victim is not null then 'Gece bir olay yaşandı...' when v_saved then 'Doktor bir hayat kurtardı!' else 'Gece sakin geçti...' end,
        'subline', case when v_victim is not null then coalesce(v_victim_name, 'Bir köylü') || ' hayalet moduna geçti.' when v_saved then 'Doktor vampirlerin hedefini kurtardı!' else 'Vampirler ortak hedefte anlaşamadı.' end
      ),
      phase = 'dawn',
      phase_deadline_at = clock_timestamp() + interval '6 seconds',
      version = version + 1,
      updated_at = clock_timestamp()
    where id = p_room_id;

    perform public.vampire_check_and_finalize(p_room_id);
    select * into v_room from public.vampire_rooms where id = p_room_id;
    return v_room;
  end if;

  if v_room.phase = 'dawn' then
    update public.vampire_rooms
    set phase = 'discussion', phase_deadline_at = clock_timestamp() + make_interval(secs => v_disc_sec),
        version = version + 1, updated_at = clock_timestamp()
    where id = p_room_id returning * into v_room;
    return v_room;
  end if;

  if v_room.phase = 'discussion' then
    update public.vampire_rooms
    set phase = 'voting', runoff_candidates = '[]'::jsonb,
        phase_deadline_at = clock_timestamp() + make_interval(secs => v_vote_sec),
        version = version + 1, updated_at = clock_timestamp()
    where id = p_room_id returning * into v_room;
    return v_room;
  end if;

  if v_room.phase = 'voting' then
    v_runoff := case when jsonb_array_length(v_room.runoff_candidates) > 0 then 1 else 0 end;

    select count(*) into v_skip_votes
    from public.vampire_day_votes
    where room_id = p_room_id and day_number = v_room.day_number and runoff_round = v_runoff and target_key = 'skip';

    with tallied as (
      select target_key, count(*) as c
      from public.vampire_day_votes
      where room_id = p_room_id and day_number = v_room.day_number and runoff_round = v_runoff and target_key <> 'skip'
      group by target_key
    ), mx as (select coalesce(max(c), 0) as mc from tallied)
    select coalesce(max(mx.mc), 0), coalesce(array_agg(t.target_key) filter (where t.c = mx.mc and mx.mc > 0), '{}')
    into v_elim_votes, v_top_keys
    from mx left join tallied t on t.c = mx.mc;

    -- Eşitlikte 2. tur oylama seçeneği
    if v_elim_votes > v_skip_votes and coalesce(array_length(v_top_keys, 1), 0) > 1 and v_tie_rule = 'runoff' and v_runoff = 0 then
      update public.vampire_rooms
      set
        runoff_candidates = to_jsonb(v_top_keys),
        phase_deadline_at = clock_timestamp() + make_interval(secs => greatest(15, round(v_vote_sec * 0.7)::int)),
        version = version + 1,
        updated_at = clock_timestamp()
      where id = p_room_id returning * into v_room;
      return v_room;
    end if;

    if v_elim_votes > v_skip_votes and coalesce(array_length(v_top_keys, 1), 0) = 1 then
      v_elim_target := v_top_keys[1]::uuid;
      select display_name into v_elim_name from public.profiles where id = v_elim_target;
      select role into v_elim_role from public.vampire_player_secrets where room_id = p_room_id and user_id = v_elim_target;

      update public.vampire_room_players
      set alive = false, is_ghost = true,
          revealed_role = case when v_reveal_role then v_elim_role else null end
      where room_id = p_room_id and user_id = v_elim_target;
    end if;

    -- AFK takibi: oy kullanmayan yaşayan oyuncuların missed_turns değerini artır
    update public.vampire_room_players rp
    set
      missed_turns = case when exists (
        select 1 from public.vampire_day_votes v
        where v.room_id = p_room_id and v.day_number = v_room.day_number and v.runoff_round = v_runoff and v.voter_id = rp.user_id
      ) then 0 else rp.missed_turns + 1 end,
      is_afk = case when not exists (
        select 1 from public.vampire_day_votes v
        where v.room_id = p_room_id and v.day_number = v_room.day_number and v.runoff_round = v_runoff and v.voter_id = rp.user_id
      ) and rp.missed_turns + 1 >= 2 then true else false end
    where rp.room_id = p_room_id and rp.status = 'joined' and rp.alive = true;

    update public.vampire_rooms
    set
      runoff_candidates = '[]'::jsonb,
      last_elimination_json = jsonb_build_object(
        'dayNumber', v_room.day_number,
        'eliminatedId', v_elim_target,
        'eliminatedName', v_elim_name,
        'eliminatedRole', case when v_reveal_role then v_elim_role else null end,
        'voteCount', case when v_elim_target is not null then v_elim_votes else 0 end,
        'wasTie', (v_elim_target is null and coalesce(array_length(v_top_keys, 1), 0) > 1),
        'wasSkipped', (v_elim_target is null and v_skip_votes >= v_elim_votes),
        'enteredRunoff', false,
        'runoffCandidates', '[]'::jsonb,
        'headline', case when v_elim_target is not null then coalesce(v_elim_name, 'Oyuncu') || ' ışık portalıyla köyden uğurlandı!' else 'Bugün kimse elenmedi.' end
      ),
      phase = 'elimination',
      phase_deadline_at = clock_timestamp() + interval '7 seconds',
      version = version + 1,
      updated_at = clock_timestamp()
    where id = p_room_id;

    perform public.vampire_check_and_finalize(p_room_id);
    select * into v_room from public.vampire_rooms where id = p_room_id;
    return v_room;
  end if;

  if v_room.phase = 'elimination' then
    update public.vampire_rooms
    set
      phase = 'night',
      day_number = v_room.day_number + 1,
      phase_deadline_at = clock_timestamp() + make_interval(secs => v_night_sec),
      version = version + 1,
      updated_at = clock_timestamp()
    where id = p_room_id returning * into v_room;
    return v_room;
  end if;

  return v_room;
end;
$$;

create or replace function public.vampire_send_chat(p_room_id uuid, p_channel text, p_body text)
returns public.vampire_chat_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_rp public.vampire_room_players;
  v_role text;
  v_name text;
  v_clean text;
  v_msg public.vampire_chat_messages;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  v_clean := left(trim(coalesce(p_body, '')), 260);
  if v_clean = '' then raise exception 'EMPTY_MESSAGE'; end if;

  select * into v_rp from public.vampire_room_players where room_id = p_room_id and user_id = v_me and status = 'joined';
  if not found then raise exception 'NOT_MEMBER'; end if;

  select role into v_role from public.vampire_player_secrets where room_id = p_room_id and user_id = v_me;
  select display_name into v_name from public.profiles where id = v_me;

  if p_channel = 'ghost' and not (v_rp.is_ghost or not v_rp.alive) then
    raise exception 'ONLY_GHOSTS';
  end if;
  if p_channel = 'vampire' and v_role <> 'vampire' then
    raise exception 'ONLY_VAMPIRES';
  end if;
  if p_channel = 'all' and (v_rp.is_ghost or not v_rp.alive) then
    -- Hayaletler yalnızca hayalet sohbetine yazabilir!
    p_channel := 'ghost';
  end if;

  insert into public.vampire_chat_messages (room_id, sender_id, sender_name, sender_seat, channel, body)
  values (p_room_id, v_me, coalesce(v_name, 'Oyuncu'), v_rp.seat_number, p_channel, v_clean)
  returning * into v_msg;
  return v_msg;
end;
$$;

create or replace function public.vampire_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.vampire_rooms;
  v_next_host uuid;
begin
  if v_me is null then return; end if;
  select * into v_room from public.vampire_rooms where id = p_room_id for update;
  if not found then return; end if;

  update public.vampire_room_players
  set status = 'left', alive = false, is_ghost = true
  where room_id = p_room_id and user_id = v_me;

  if v_room.host_id = v_me then
    select user_id into v_next_host from public.vampire_room_players
    where room_id = p_room_id and status = 'joined' order by seat_number asc limit 1;
    if v_next_host is null then
      update public.vampire_rooms set phase = 'cancelled', updated_at = clock_timestamp() where id = p_room_id;
    else
      update public.vampire_rooms set host_id = v_next_host, version = version + 1, updated_at = clock_timestamp() where id = p_room_id;
    end if;
  else
    update public.vampire_rooms set version = version + 1, updated_at = clock_timestamp() where id = p_room_id;
  end if;
end;
$$;

create or replace function public.vampire_heartbeat(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    update public.vampire_room_players set last_seen_at = clock_timestamp()
    where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
  end if;
  return clock_timestamp();
end;
$$;

create or replace function public.vampire_list_open_rooms(p_limit int default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  mode text,
  max_players smallint,
  player_count bigint,
  settings_json jsonb,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    r.id, r.room_code, r.host_id, r.mode, r.max_players,
    count(rp.user_id) filter (where rp.status = 'joined') as player_count,
    r.settings_json, r.created_at
  from public.vampire_rooms r
  left join public.vampire_room_players rp on rp.room_id = r.id
  where r.phase = 'lobby'
    and coalesce((r.settings_json->>'isPrivate')::boolean, false) = false
    and r.created_at > clock_timestamp() - interval '3 hours'
  group by r.id
  having count(rp.user_id) filter (where rp.status = 'joined') < r.max_players
  order by r.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 25));
$$;

do $$
begin
  begin alter publication supabase_realtime add table public.vampire_rooms; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vampire_room_players; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vampire_player_secrets; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vampire_night_actions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vampire_day_votes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.vampire_chat_messages; exception when duplicate_object then null; end;
end $$;
