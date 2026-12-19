-- ============================================================================
-- REKA 3D JENGA — REAL-TIME MULTIPLAYER & AUTHORITATIVE TOWER STATE MIGRATION
-- 1–4 players, unique room codes (JENGA482), authoritative post-move snapshots,
-- collapse/loser adjudication, reconnect support, lifetime stats & history.
-- ============================================================================

create table if not exists public.jenga_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid null,
  host_id uuid not null references auth.users(id) on delete cascade,
  game_mode text not null default 'classic' check (game_mode in ('classic', 'free', 'survival', 'target', 'practice')),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  max_players integer not null default 4 check (max_players between 1 and 4),
  phase text not null default 'lobby' check (phase in ('lobby', 'playing', 'finished', 'cancelled')),
  current_turn_user_id uuid null references auth.users(id) on delete set null,
  loser_user_id uuid null references auth.users(id) on delete set null,
  winner_user_id uuid null references auth.users(id) on delete set null,
  total_moves integer not null default 0,
  max_floors integer not null default 18,
  seed integer not null default (floor(random() * 900000 + 100000)::integer),
  state_json jsonb null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.jenga_room_players (
  room_id uuid not null references public.jenga_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index integer not null check (seat_index between 0 and 3),
  is_ready boolean not null default false,
  successful_moves integer not null default 0,
  is_loser boolean not null default false,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create table if not exists public.jenga_moves (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.jenga_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  move_number integer not null,
  max_floors integer not null default 18,
  caused_collapse boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.jenga_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  matches_played integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  best_moves integer not null default 0,
  highest_tower_floors integer not null default 18,
  total_successful_pulls integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.jenga_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.jenga_rooms(id) on delete cascade,
  game_mode text not null default 'classic',
  total_moves integer not null default 0,
  max_floors integer not null default 18,
  loser_user_id uuid null references auth.users(id) on delete set null,
  winner_user_id uuid null references auth.users(id) on delete set null,
  participant_ids uuid[] not null default '{}',
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

-- Indexes for fast hub queries, turn lookups, and history
create index if not exists idx_jenga_rooms_phase_vis on public.jenga_rooms (phase, visibility, created_at desc);
create index if not exists idx_jenga_room_players_user on public.jenga_room_players (user_id);
create index if not exists idx_jenga_moves_room on public.jenga_moves (room_id, move_number desc);
create index if not exists idx_jenga_history_participants on public.jenga_match_history using gin (participant_ids);

-- Enable Row Level Security on all tables
alter table public.jenga_rooms enable row level security;
alter table public.jenga_room_players enable row level security;
alter table public.jenga_moves enable row level security;
alter table public.jenga_player_stats enable row level security;
alter table public.jenga_match_history enable row level security;

-- Helper membership check (SECURITY DEFINER avoids recursive RLS)
create or replace function public.jenga_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jenga_room_players
    where room_id = p_room_id and user_id = p_user_id
  );
$$;

-- RLS Policies
drop policy if exists "jenga_rooms_select" on public.jenga_rooms;
create policy "jenga_rooms_select"
  on public.jenga_rooms for select to authenticated
  using (
    visibility = 'public'
    or host_id = (select auth.uid())
    or public.jenga_is_member(id, (select auth.uid()))
  );

drop policy if exists "jenga_room_players_select" on public.jenga_room_players;
create policy "jenga_room_players_select"
  on public.jenga_room_players for select to authenticated
  using (
    public.jenga_is_member(room_id, (select auth.uid()))
    or exists (
      select 1 from public.jenga_rooms r
      where r.id = room_id and r.visibility = 'public' and r.phase = 'lobby'
    )
  );

drop policy if exists "jenga_moves_select" on public.jenga_moves;
create policy "jenga_moves_select"
  on public.jenga_moves for select to authenticated
  using (public.jenga_is_member(room_id, (select auth.uid())));

drop policy if exists "jenga_stats_select" on public.jenga_player_stats;
create policy "jenga_stats_select"
  on public.jenga_player_stats for select to authenticated
  using (true);

drop policy if exists "jenga_history_select" on public.jenga_match_history;
create policy "jenga_history_select"
  on public.jenga_match_history for select to authenticated
  using ((select auth.uid()) = any(participant_ids));

-- ============================================================================
-- RPC 1: Create Room (generates unique code like JENGA482)
-- ============================================================================
create or replace function public.jenga_create_room(
  p_game_mode text default 'classic',
  p_visibility text default 'private',
  p_max_players integer default 4,
  p_conversation_id uuid default null
)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room public.jenga_rooms;
  v_tries integer := 0;
  v_max integer := greatest(1, least(4, coalesce(p_max_players, 4)));
  v_mode text := case when p_game_mode in ('classic','free','survival','target','practice') then p_game_mode else 'classic' end;
  v_vis text := case when p_visibility in ('public','private') then p_visibility else 'private' end;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli.';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := 'JENGA' || lpad((floor(random() * 900 + 100)::integer)::text, 3, '0');
    exit when not exists (select 1 from public.jenga_rooms where room_code = v_code) or v_tries >= 25;
  end loop;

  insert into public.jenga_rooms (
    room_code, conversation_id, host_id, game_mode, visibility, max_players,
    phase, current_turn_user_id, seed
  )
  values (
    v_code, p_conversation_id, v_uid, v_mode, v_vis, v_max,
    'lobby', v_uid, (floor(random() * 900000 + 100000)::integer)
  )
  returning * into v_room;

  insert into public.jenga_room_players (room_id, user_id, seat_index, is_ready)
  values (v_room.id, v_uid, 0, true);

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 2: Join Room by ID or Code (supports reconnect if already a member!)
-- ============================================================================
create or replace function public.jenga_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_clean_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_count integer;
  v_seat integer;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli.';
  end if;

  if p_room_id is not null then
    select * into v_room from public.jenga_rooms where id = p_room_id for update;
  elsif v_clean_code <> '' then
    select * into v_room from public.jenga_rooms where room_code = v_clean_code for update;
  end if;

  if v_room.id is null then
    raise exception 'Jenga odası bulunamadı.';
  end if;

  -- Already a member -> reconnect seamlessly!
  if exists (select 1 from public.jenga_room_players where room_id = v_room.id and user_id = v_uid) then
    update public.jenga_room_players
      set last_seen_at = now()
      where room_id = v_room.id and user_id = v_uid;
    return v_room;
  end if;

  if v_room.phase <> 'lobby' then
    raise exception 'Bu Jenga maçı zaten başlamış veya tamamlanmış.';
  end if;

  select count(*) into v_count from public.jenga_room_players where room_id = v_room.id;
  if v_count >= v_room.max_players then
    raise exception 'Oda dolu (maksimum % oyuncu).', v_room.max_players;
  end if;

  -- Pick lowest available seat 0..3
  select s into v_seat
  from generate_series(0, v_room.max_players - 1) as s
  where not exists (
    select 1 from public.jenga_room_players where room_id = v_room.id and seat_index = s
  )
  order by s asc
  limit 1;

  insert into public.jenga_room_players (room_id, user_id, seat_index, is_ready)
  values (v_room.id, v_uid, coalesce(v_seat, v_count), false);

  update public.jenga_rooms
    set updated_at = now(), version = version + 1
    where id = v_room.id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 3: List Open Public Lobby Rooms
-- ============================================================================
create or replace function public.jenga_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  game_mode text,
  max_players integer,
  player_count integer,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.id,
    r.room_code,
    r.host_id,
    r.game_mode,
    r.max_players,
    (select count(*)::integer from public.jenga_room_players p where p.room_id = r.id) as player_count,
    r.created_at
  from public.jenga_rooms r
  where r.visibility = 'public'
    and r.phase = 'lobby'
    and r.created_at > now() - interval '6 hours'
  order by r.created_at desc
  limit greatest(1, least(30, coalesce(p_limit, 12)));
$$;

-- ============================================================================
-- RPC 4: Set Ready Status
-- ============================================================================
create or replace function public.jenga_set_ready(p_room_id uuid, p_ready boolean)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  update public.jenga_room_players
    set is_ready = coalesce(p_ready, true), last_seen_at = now()
    where room_id = p_room_id and user_id = v_uid;

  update public.jenga_rooms
    set updated_at = now(), version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 5: Start Match (Host Only)
-- ============================================================================
create or replace function public.jenga_start_game(p_room_id uuid)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_first_uid uuid;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  select * into v_room from public.jenga_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Oyunu yalnızca oda sahibi başlatabilir.'; end if;

  select user_id into v_first_uid
  from public.jenga_room_players
  where room_id = p_room_id
  order by seat_index asc
  limit 1;

  update public.jenga_room_players
    set successful_moves = 0, is_loser = false, last_seen_at = now()
    where room_id = p_room_id;

  update public.jenga_rooms
    set phase = 'playing',
        current_turn_user_id = coalesce(v_first_uid, v_uid),
        loser_user_id = null,
        winner_user_id = null,
        total_moves = 0,
        max_floors = 18,
        state_json = null,
        seed = (floor(random() * 900000 + 100000)::integer),
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 6: Commit Successful Move (Authoritative Turn Advance + Tower Snapshot)
-- ============================================================================
create or replace function public.jenga_commit_move(
  p_room_id uuid,
  p_state_json jsonb,
  p_max_floors integer default 18
)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_cur_seat integer;
  v_next_uid uuid;
  v_new_moves integer;
  v_new_floors integer;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  select * into v_room from public.jenga_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'playing' then raise exception 'Maç şu anda aktif değil.'; end if;
  if v_room.current_turn_user_id <> v_uid then raise exception 'Sıra sende değil.'; end if;

  select seat_index into v_cur_seat
  from public.jenga_room_players
  where room_id = p_room_id and user_id = v_uid;

  -- Advance clockwise to next seated player (wraps around)
  select user_id into v_next_uid
  from public.jenga_room_players
  where room_id = p_room_id and seat_index > coalesce(v_cur_seat, 0)
  order by seat_index asc
  limit 1;

  if v_next_uid is null then
    select user_id into v_next_uid
    from public.jenga_room_players
    where room_id = p_room_id
    order by seat_index asc
    limit 1;
  end if;

  v_new_moves := v_room.total_moves + 1;
  v_new_floors := greatest(v_room.max_floors, coalesce(p_max_floors, 18));

  update public.jenga_room_players
    set successful_moves = successful_moves + 1, last_seen_at = now()
    where room_id = p_room_id and user_id = v_uid;

  insert into public.jenga_moves (room_id, user_id, move_number, max_floors, caused_collapse)
  values (p_room_id, v_uid, v_new_moves, v_new_floors, false);

  update public.jenga_rooms
    set total_moves = v_new_moves,
        max_floors = v_new_floors,
        state_json = p_state_json,
        current_turn_user_id = v_next_uid,
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 7: Report Tower Collapse (Authoritative Loser & Winner + Stats/History)
-- ============================================================================
create or replace function public.jenga_report_collapse(
  p_room_id uuid,
  p_state_json jsonb,
  p_max_floors integer default 18
)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_loser uuid;
  v_winner uuid;
  v_final_floors integer;
  v_participants uuid[];
  v_results jsonb;
  v_rec record;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  select * into v_room from public.jenga_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'playing' then return v_room; end if;

  -- Strictly the player whose turn caused the collapse is the loser!
  v_loser := coalesce(v_room.current_turn_user_id, v_uid);
  v_final_floors := greatest(v_room.max_floors, coalesce(p_max_floors, 18));

  update public.jenga_room_players
    set is_loser = (user_id = v_loser), last_seen_at = now()
    where room_id = p_room_id;

  -- Winner is the surviving player with the highest successful moves (null in 1-player mode)
  select user_id into v_winner
  from public.jenga_room_players
  where room_id = p_room_id and user_id <> v_loser
  order by successful_moves desc, seat_index asc
  limit 1;

  insert into public.jenga_moves (room_id, user_id, move_number, max_floors, caused_collapse)
  values (p_room_id, v_loser, v_room.total_moves + 1, v_final_floors, true);

  update public.jenga_rooms
    set phase = 'finished',
        loser_user_id = v_loser,
        winner_user_id = v_winner,
        max_floors = v_final_floors,
        state_json = p_state_json,
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  -- Update lifetime stats for all participants
  select array_agg(user_id order by seat_index asc) into v_participants
  from public.jenga_room_players where room_id = p_room_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'user_id', p.user_id,
      'moves', p.successful_moves,
      'is_loser', p.is_loser
    ) order by p.is_loser asc, p.successful_moves desc
  ), '[]'::jsonb) into v_results
  from public.jenga_room_players p
  where p.room_id = p_room_id;

  for v_rec in select * from public.jenga_room_players where room_id = p_room_id loop
    insert into public.jenga_player_stats (
      user_id, matches_played, wins, losses, best_moves, highest_tower_floors, total_successful_pulls
    )
    values (
      v_rec.user_id,
      1,
      case when not v_rec.is_loser and v_winner is not null then 1 else 0 end,
      case when v_rec.is_loser then 1 else 0 end,
      v_rec.successful_moves,
      v_final_floors,
      v_rec.successful_moves
    )
    on conflict (user_id) do update set
      matches_played = public.jenga_player_stats.matches_played + 1,
      wins = public.jenga_player_stats.wins + (case when not v_rec.is_loser and v_winner is not null then 1 else 0 end),
      losses = public.jenga_player_stats.losses + (case when v_rec.is_loser then 1 else 0 end),
      best_moves = greatest(public.jenga_player_stats.best_moves, v_rec.successful_moves),
      highest_tower_floors = greatest(public.jenga_player_stats.highest_tower_floors, v_final_floors),
      total_successful_pulls = public.jenga_player_stats.total_successful_pulls + v_rec.successful_moves,
      updated_at = now();
  end loop;

  insert into public.jenga_match_history (
    room_id, game_mode, total_moves, max_floors, loser_user_id, winner_user_id, participant_ids, results_json
  )
  values (
    p_room_id, v_room.game_mode, v_room.total_moves, v_final_floors, v_loser, v_winner,
    coalesce(v_participants, '{}'), v_results
  );

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 8: Heartbeat, Leave Room & Restart Rematch
-- ============================================================================
create or replace function public.jenga_heartbeat(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  update public.jenga_room_players
    set last_seen_at = now()
    where room_id = p_room_id and user_id = auth.uid();
end;
$$;

create or replace function public.jenga_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_next_host uuid;
begin
  if v_uid is null then return; end if;
  select * into v_room from public.jenga_rooms where id = p_room_id for update;
  if v_room.id is null then return; end if;

  if v_room.phase = 'lobby' then
    delete from public.jenga_room_players where room_id = p_room_id and user_id = v_uid;
    select user_id into v_next_host from public.jenga_room_players where room_id = p_room_id order by seat_index asc limit 1;
    if v_next_host is null then
      update public.jenga_rooms set phase = 'cancelled', updated_at = now() where id = p_room_id;
    elsif v_room.host_id = v_uid then
      update public.jenga_rooms set host_id = v_next_host, updated_at = now(), version = version + 1 where id = p_room_id;
    else
      update public.jenga_rooms set updated_at = now(), version = version + 1 where id = p_room_id;
    end if;
  else
    -- During an active game, preserve player row so they can reconnect! Just mark stale if needed.
    update public.jenga_rooms set updated_at = now() where id = p_room_id;
  end if;
end;
$$;

create or replace function public.jenga_restart_match(p_room_id uuid)
returns public.jenga_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.jenga_rooms;
  v_first_uid uuid;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.jenga_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Rövanşı yalnızca oda sahibi başlatabilir.'; end if;

  select user_id into v_first_uid
  from public.jenga_room_players
  where room_id = p_room_id
  order by seat_index asc
  limit 1;

  update public.jenga_room_players
    set successful_moves = 0, is_loser = false, last_seen_at = now()
    where room_id = p_room_id;

  update public.jenga_rooms
    set phase = 'playing',
        current_turn_user_id = coalesce(v_first_uid, v_uid),
        loser_user_id = null,
        winner_user_id = null,
        total_moves = 0,
        max_floors = 18,
        state_json = null,
        seed = (floor(random() * 900000 + 100000)::integer),
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- Enable Supabase Realtime publications for live multiplayer sync
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jenga_rooms'
  ) then
    alter publication supabase_realtime add table public.jenga_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jenga_room_players'
  ) then
    alter publication supabase_realtime add table public.jenga_room_players;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jenga_moves'
  ) then
    alter publication supabase_realtime add table public.jenga_moves;
  end if;
end $$;
