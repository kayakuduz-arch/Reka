-- ============================================================================
-- REKA 3D MULTIPLAYER MINI GOLF — AUTHORITATIVE MULTIPLAYER & COSMETICS SQL
-- 1–6 real players, unique room codes (GOLF482), 9/18 holes + tiebreaker playoff,
-- idempotent shot_seq guard, host kick, reconnect support, stats & cosmetics.
-- ============================================================================

create table if not exists public.minigolf_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid null,
  host_id uuid not null references auth.users(id) on delete cascade,
  course text not null default 'grand_tour',
  hole_count integer not null default 9 check (hole_count in (9, 18)),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  max_players integer not null default 4 check (max_players between 1 and 6),
  phase text not null default 'lobby' check (phase in ('lobby', 'playing', 'tiebreaker', 'finished', 'cancelled')),
  current_hole_index integer not null default 0,
  hole_ids integer[] not null default '{1,2,4,6,7,8,10,14,18}',
  current_turn_user_id uuid null references auth.users(id) on delete set null,
  winner_user_id uuid null references auth.users(id) on delete set null,
  shot_seq integer not null default 0,
  last_shot_json jsonb null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.minigolf_room_players (
  room_id uuid not null references public.minigolf_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index integer not null check (seat_index between 0 and 5),
  is_ready boolean not null default false,
  cosmetics_json jsonb not null default '{}'::jsonb,
  total_strokes integer not null default 0,
  hole_scores integer[] not null default '{}',
  holes_in_one integer not null default 0,
  ball_x double precision not null default 0,
  ball_y double precision not null default 0.115,
  ball_z double precision not null default 5.2,
  ball_sunk boolean not null default false,
  strokes_this_hole integer not null default 0,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create table if not exists public.minigolf_shots (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.minigolf_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  hole_index integer not null,
  shot_seq integer not null,
  angle double precision not null,
  power double precision not null,
  clock_sec double precision not null default 0,
  end_x double precision not null,
  end_y double precision not null,
  end_z double precision not null,
  sunk boolean not null default false,
  penalized boolean not null default false,
  created_at timestamptz not null default now(),
  unique (room_id, shot_seq)
);

create table if not exists public.minigolf_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  matches_played integer not null default 0,
  wins integer not null default 0,
  holes_played integer not null default 0,
  holes_in_one integer not null default 0,
  eagles integer not null default 0,
  birdies integer not null default 0,
  best_9_score integer null,
  best_18_score integer null,
  coins integer not null default 150,
  unlocked_cosmetics text[] not null default '{classic_white,crimson_tour,cobalt_metal,air,puff,chrome}',
  selected_cosmetics jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.minigolf_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.minigolf_rooms(id) on delete cascade,
  course text not null default 'grand_tour',
  hole_count integer not null default 9,
  winner_user_id uuid null references auth.users(id) on delete set null,
  participant_ids uuid[] not null default '{}',
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create index if not exists idx_mg_rooms_phase_vis on public.minigolf_rooms (phase, visibility, created_at desc);
create index if not exists idx_mg_players_user on public.minigolf_room_players (user_id);
create index if not exists idx_mg_shots_room on public.minigolf_shots (room_id, shot_seq desc);
create index if not exists idx_mg_history_part on public.minigolf_match_history using gin (participant_ids);

alter table public.minigolf_rooms enable row level security;
alter table public.minigolf_room_players enable row level security;
alter table public.minigolf_shots enable row level security;
alter table public.minigolf_player_stats enable row level security;
alter table public.minigolf_match_history enable row level security;

create or replace function public.minigolf_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.minigolf_room_players
    where room_id = p_room_id and user_id = p_user_id
  );
$$;

drop policy if exists "mg_rooms_select" on public.minigolf_rooms;
create policy "mg_rooms_select"
  on public.minigolf_rooms for select to authenticated
  using (
    visibility = 'public'
    or host_id = (select auth.uid())
    or public.minigolf_is_member(id, (select auth.uid()))
  );

drop policy if exists "mg_players_select" on public.minigolf_room_players;
create policy "mg_players_select"
  on public.minigolf_room_players for select to authenticated
  using (
    public.minigolf_is_member(room_id, (select auth.uid()))
    or exists (
      select 1 from public.minigolf_rooms r
      where r.id = room_id and r.visibility = 'public' and r.phase = 'lobby'
    )
  );

drop policy if exists "mg_shots_select" on public.minigolf_shots;
create policy "mg_shots_select"
  on public.minigolf_shots for select to authenticated
  using (public.minigolf_is_member(room_id, (select auth.uid())));

drop policy if exists "mg_stats_select" on public.minigolf_player_stats;
create policy "mg_stats_select"
  on public.minigolf_player_stats for select to authenticated
  using (true);

drop policy if exists "mg_history_select" on public.minigolf_match_history;
create policy "mg_history_select"
  on public.minigolf_match_history for select to authenticated
  using ((select auth.uid()) = any(participant_ids));

-- ============================================================================
-- RPC 1: Create Room (GOLF482)
-- ============================================================================
create or replace function public.minigolf_create_room(
  p_course text default 'grand_tour',
  p_hole_count integer default 9,
  p_visibility text default 'private',
  p_max_players integer default 4,
  p_hole_ids integer[] default '{1,2,4,6,7,8,10,14,18}',
  p_conversation_id uuid default null,
  p_cosmetics jsonb default '{}'::jsonb
)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room public.minigolf_rooms;
  v_tries integer := 0;
  v_max integer := greatest(1, least(6, coalesce(p_max_players, 4)));
  v_holes integer := case when p_hole_count = 18 then 18 else 9 end;
  v_vis text := case when p_visibility in ('public','private') then p_visibility else 'private' end;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  loop
    v_tries := v_tries + 1;
    v_code := 'GOLF' || lpad((floor(random() * 900 + 100)::integer)::text, 3, '0');
    exit when not exists (select 1 from public.minigolf_rooms where room_code = v_code) or v_tries >= 25;
  end loop;

  insert into public.minigolf_rooms (
    room_code, conversation_id, host_id, course, hole_count, visibility, max_players,
    phase, hole_ids, current_turn_user_id
  )
  values (
    v_code, p_conversation_id, v_uid, coalesce(p_course, 'grand_tour'), v_holes, v_vis, v_max,
    'lobby', coalesce(p_hole_ids, '{1,2,4,6,7,8,10,14,18}'), v_uid
  )
  returning * into v_room;

  insert into public.minigolf_room_players (room_id, user_id, seat_index, is_ready, cosmetics_json)
  values (v_room.id, v_uid, 0, true, coalesce(p_cosmetics, '{}'::jsonb));

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 2: Join Room by ID or Code (supports mid-game reconnect!)
-- ============================================================================
create or replace function public.minigolf_join_room(
  p_room_id uuid default null,
  p_room_code text default null,
  p_cosmetics jsonb default '{}'::jsonb
)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.minigolf_rooms;
  v_clean text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_cnt integer;
  v_seat integer;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  if p_room_id is not null then
    select * into v_room from public.minigolf_rooms where id = p_room_id for update;
  elsif v_clean <> '' then
    select * into v_room from public.minigolf_rooms where room_code = v_clean for update;
  end if;

  if v_room.id is null then raise exception 'Mini Golf odası bulunamadı.'; end if;

  -- Already a member -> reconnect cleanly!
  if exists (select 1 from public.minigolf_room_players where room_id = v_room.id and user_id = v_uid) then
    update public.minigolf_room_players
      set last_seen_at = now()
      where room_id = v_room.id and user_id = v_uid;
    return v_room;
  end if;

  if v_room.phase <> 'lobby' then
    raise exception 'Bu Mini Golf maçı zaten başlamış veya tamamlanmış.';
  end if;

  select count(*) into v_cnt from public.minigolf_room_players where room_id = v_room.id;
  if v_cnt >= v_room.max_players then
    raise exception 'Oda dolu (maksimum % oyuncu).', v_room.max_players;
  end if;

  select s into v_seat
  from generate_series(0, v_room.max_players - 1) as s
  where not exists (
    select 1 from public.minigolf_room_players where room_id = v_room.id and seat_index = s
  )
  order by s asc
  limit 1;

  insert into public.minigolf_room_players (room_id, user_id, seat_index, is_ready, cosmetics_json)
  values (v_room.id, v_uid, coalesce(v_seat, v_cnt), false, coalesce(p_cosmetics, '{}'::jsonb));

  update public.minigolf_rooms
    set updated_at = now(), version = version + 1
    where id = v_room.id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 3: List Open Public Rooms
-- ============================================================================
create or replace function public.minigolf_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  course text,
  hole_count integer,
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
    r.id, r.room_code, r.host_id, r.course, r.hole_count, r.max_players,
    (select count(*)::integer from public.minigolf_room_players p where p.room_id = r.id) as player_count,
    r.created_at
  from public.minigolf_rooms r
  where r.visibility = 'public'
    and r.phase = 'lobby'
    and r.created_at > now() - interval '6 hours'
  order by r.created_at desc
  limit greatest(1, least(30, coalesce(p_limit, 12)));
$$;

-- ============================================================================
-- RPC 4: Ready, Host Kick, Start Game
-- ============================================================================
create or replace function public.minigolf_set_ready(p_room_id uuid, p_ready boolean)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.minigolf_rooms;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  update public.minigolf_room_players
    set is_ready = coalesce(p_ready, true), last_seen_at = now()
    where room_id = p_room_id and user_id = auth.uid();

  update public.minigolf_rooms
    set updated_at = now(), version = version + 1
    where id = p_room_id
    returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.minigolf_kick_player(p_room_id uuid, p_target_user_id uuid)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.minigolf_rooms;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.minigolf_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Oyuncu çıkarma yetkisi yalnızca oda sahibindedir.'; end if;
  if v_room.phase <> 'lobby' then raise exception 'Oyun başladıktan sonra oyuncu çıkarılamaz.'; end if;
  if p_target_user_id = v_uid then raise exception 'Kendini çıkaramazsın.'; end if;

  delete from public.minigolf_room_players where room_id = p_room_id and user_id = p_target_user_id;

  update public.minigolf_rooms
    set updated_at = now(), version = version + 1
    where id = p_room_id
    returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.minigolf_start_game(
  p_room_id uuid,
  p_tee_x double precision default 0,
  p_tee_y double precision default 0.115,
  p_tee_z double precision default 5.2
)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.minigolf_rooms;
  v_first uuid;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.minigolf_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Oyunu yalnızca oda sahibi başlatabilir.'; end if;

  select user_id into v_first
  from public.minigolf_room_players
  where room_id = p_room_id
  order by seat_index asc
  limit 1;

  update public.minigolf_room_players
    set total_strokes = 0,
        hole_scores = '{}',
        holes_in_one = 0,
        ball_x = p_tee_x + (((seat_index % 3) - 1) * 0.22),
        ball_y = p_tee_y,
        ball_z = p_tee_z + (floor(seat_index / 3.0) * 0.22),
        ball_sunk = false,
        strokes_this_hole = 0,
        last_seen_at = now()
    where room_id = p_room_id;

  update public.minigolf_rooms
    set phase = 'playing',
        current_hole_index = 0,
        current_turn_user_id = coalesce(v_first, v_uid),
        winner_user_id = null,
        shot_seq = 0,
        last_shot_json = null,
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 5: Authoritative Idempotent Submit Shot + Hole Advance + Tiebreaker
-- ============================================================================
create or replace function public.minigolf_submit_shot(
  p_room_id uuid,
  p_expected_seq integer,
  p_angle double precision,
  p_power double precision,
  p_clock_sec double precision,
  p_end_x double precision,
  p_end_y double precision,
  p_end_z double precision,
  p_sunk boolean,
  p_penalized boolean,
  p_strokes_this_hole integer,
  p_par integer,
  p_next_turn_user_id uuid,
  p_next_tee_x double precision default 0,
  p_next_tee_y double precision default 0.115,
  p_next_tee_z double precision default 5.2
)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.minigolf_rooms;
  v_new_seq integer;
  v_all_sunk boolean;
  v_next_hole integer;
  v_first_uid uuid;
  v_min_strokes integer;
  v_tie_count integer;
  v_winner uuid;
  v_participants uuid[];
  v_results jsonb;
  v_rec record;
  v_hio_add integer := 0;
  v_eagle_add integer := 0;
  v_birdie_add integer := 0;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  select * into v_room from public.minigolf_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase not in ('playing', 'tiebreaker') then return v_room; end if;

  -- Idempotency guard: never double-record the same shot!
  if v_room.shot_seq <> p_expected_seq then
    return v_room;
  end if;
  if v_room.current_turn_user_id <> v_uid then
    raise exception 'Sıra sende değil.';
  end if;

  v_new_seq := v_room.shot_seq + 1;

  insert into public.minigolf_shots (
    room_id, user_id, hole_index, shot_seq, angle, power, clock_sec,
    end_x, end_y, end_z, sunk, penalized
  )
  values (
    p_room_id, v_uid, v_room.current_hole_index, v_new_seq, p_angle, p_power, p_clock_sec,
    p_end_x, p_end_y, p_end_z, p_sunk, p_penalized
  );

  if p_sunk then
    if p_strokes_this_hole = 1 then v_hio_add := 1; end if;
    if p_strokes_this_hole <= p_par - 2 then v_eagle_add := 1; end if;
    if p_strokes_this_hole = p_par - 1 then v_birdie_add := 1; end if;

    update public.minigolf_room_players
      set ball_x = p_end_x,
          ball_y = p_end_y,
          ball_z = p_end_z,
          ball_sunk = true,
          strokes_this_hole = p_strokes_this_hole,
          total_strokes = total_strokes + p_strokes_this_hole,
          hole_scores = array_append(hole_scores, p_strokes_this_hole),
          holes_in_one = holes_in_one + v_hio_add,
          last_seen_at = now()
      where room_id = p_room_id and user_id = v_uid;

    -- Update immediate hole-level stats (HIO/Eagle/Birdie)
    insert into public.minigolf_player_stats (user_id, holes_played, holes_in_one, eagles, birdies, coins)
    values (v_uid, 1, v_hio_add, v_eagle_add, v_birdie_add, 15 + v_hio_add * 60 + v_eagle_add * 25 + v_birdie_add * 10)
    on conflict (user_id) do update set
      holes_played = public.minigolf_player_stats.holes_played + 1,
      holes_in_one = public.minigolf_player_stats.holes_in_one + v_hio_add,
      eagles = public.minigolf_player_stats.eagles + v_eagle_add,
      birdies = public.minigolf_player_stats.birdies + v_birdie_add,
      coins = public.minigolf_player_stats.coins + 15 + v_hio_add * 60 + v_eagle_add * 25 + v_birdie_add * 10,
      updated_at = now();
  else
    update public.minigolf_room_players
      set ball_x = p_end_x,
          ball_y = p_end_y,
          ball_z = p_end_z,
          ball_sunk = false,
          strokes_this_hole = p_strokes_this_hole,
          last_seen_at = now()
      where room_id = p_room_id and user_id = v_uid;
  end if;

  -- Check if ALL players have sunk their balls on the current hole
  select not exists (
    select 1 from public.minigolf_room_players where room_id = p_room_id and ball_sunk = false
  ) into v_all_sunk;

  if not v_all_sunk then
    update public.minigolf_rooms
      set shot_seq = v_new_seq,
          current_turn_user_id = coalesce(p_next_turn_user_id, v_uid),
          last_shot_json = jsonb_build_object(
            'userId', v_uid,
            'holeIndex', v_room.current_hole_index,
            'angle', p_angle,
            'power', p_power,
            'clockSec', p_clock_sec,
            'shotSeq', v_new_seq,
            'endPos', jsonb_build_array(p_end_x, p_end_y, p_end_z),
            'sunk', p_sunk,
            'penalty', p_penalized,
            'strokesThisHole', p_strokes_this_hole
          ),
          updated_at = now(),
          version = version + 1
      where id = p_room_id
      returning * into v_room;
    return v_room;
  end if;

  -- All players finished this hole! Advance to next hole, Tiebreaker, or Finish!
  v_next_hole := v_room.current_hole_index + 1;

  select user_id into v_first_uid
  from public.minigolf_room_players
  where room_id = p_room_id
  order by seat_index asc
  limit 1;

  if v_next_hole < coalesce(array_length(v_room.hole_ids, 1), v_room.hole_count) then
    update public.minigolf_room_players
      set ball_x = p_next_tee_x + (((seat_index % 3) - 1) * 0.22),
          ball_y = p_next_tee_y,
          ball_z = p_next_tee_z + (floor(seat_index / 3.0) * 0.22),
          ball_sunk = false,
          strokes_this_hole = 0
      where room_id = p_room_id;

    update public.minigolf_rooms
      set current_hole_index = v_next_hole,
          current_turn_user_id = coalesce(v_first_uid, v_uid),
          shot_seq = v_new_seq,
          last_shot_json = jsonb_build_object(
            'userId', v_uid, 'holeIndex', v_room.current_hole_index,
            'angle', p_angle, 'power', p_power, 'clockSec', p_clock_sec,
            'shotSeq', v_new_seq, 'endPos', jsonb_build_array(p_end_x, p_end_y, p_end_z),
            'sunk', p_sunk, 'penalty', p_penalized, 'strokesThisHole', p_strokes_this_hole
          ),
          updated_at = now(),
          version = version + 1
      where id = p_room_id
      returning * into v_room;
    return v_room;
  end if;

  -- Final hole completed -> check for Tiebreaker if >= 2 players tied for lowest total_strokes!
  select min(total_strokes) into v_min_strokes from public.minigolf_room_players where room_id = p_room_id;
  select count(*) into v_tie_count from public.minigolf_room_players where room_id = p_room_id and total_strokes = v_min_strokes;

  if v_room.phase = 'playing' and v_tie_count >= 2 then
    -- Trigger Sudden-Death Tiebreaker Playoff Hole (#19)!
    update public.minigolf_room_players
      set ball_x = (((seat_index % 3) - 1) * 0.22),
          ball_y = 0.115,
          ball_z = 5.8 + (floor(seat_index / 3.0) * 0.22),
          ball_sunk = (total_strokes > v_min_strokes), -- only tied leaders play playoff!
          strokes_this_hole = 0
      where room_id = p_room_id;

    select user_id into v_first_uid
    from public.minigolf_room_players
    where room_id = p_room_id and ball_sunk = false
    order by seat_index asc
    limit 1;

    update public.minigolf_rooms
      set phase = 'tiebreaker',
          hole_ids = array_append(hole_ids, 19),
          current_hole_index = v_next_hole,
          current_turn_user_id = coalesce(v_first_uid, v_uid),
          shot_seq = v_new_seq,
          updated_at = now(),
          version = version + 1
      where id = p_room_id
      returning * into v_room;
    return v_room;
  end if;

  -- Match Finished! Determine lowest-stroke winner & record stats/history
  select user_id into v_winner
  from public.minigolf_room_players
  where room_id = p_room_id
  order by total_strokes asc, holes_in_one desc, seat_index asc
  limit 1;

  update public.minigolf_rooms
    set phase = 'finished',
        winner_user_id = v_winner,
        shot_seq = v_new_seq,
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  select array_agg(user_id order by total_strokes asc) into v_participants
  from public.minigolf_room_players where room_id = p_room_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'user_id', sub.user_id,
      'total_strokes', sub.total_strokes,
      'holes_in_one', sub.holes_in_one,
      'rank', sub.rn
    )
  ), '[]'::jsonb) into v_results
  from (
    select user_id, total_strokes, holes_in_one,
           row_number() over (order by total_strokes asc, holes_in_one desc, seat_index asc) as rn
    from public.minigolf_room_players
    where room_id = p_room_id
  ) sub;

  for v_rec in select * from public.minigolf_room_players where room_id = p_room_id loop
    insert into public.minigolf_player_stats (
      user_id, matches_played, wins, best_9_score, best_18_score, coins
    )
    values (
      v_rec.user_id, 1,
      case when v_rec.user_id = v_winner then 1 else 0 end,
      case when v_room.hole_count = 9 then v_rec.total_strokes else null end,
      case when v_room.hole_count = 18 then v_rec.total_strokes else null end,
      case when v_rec.user_id = v_winner then 100 else 45 end
    )
    on conflict (user_id) do update set
      matches_played = public.minigolf_player_stats.matches_played + 1,
      wins = public.minigolf_player_stats.wins + (case when v_rec.user_id = v_winner then 1 else 0 end),
      best_9_score = case
        when v_room.hole_count = 9 then least(coalesce(public.minigolf_player_stats.best_9_score, 999), v_rec.total_strokes)
        else public.minigolf_player_stats.best_9_score
      end,
      best_18_score = case
        when v_room.hole_count = 18 then least(coalesce(public.minigolf_player_stats.best_18_score, 999), v_rec.total_strokes)
        else public.minigolf_player_stats.best_18_score
      end,
      coins = public.minigolf_player_stats.coins + (case when v_rec.user_id = v_winner then 100 else 45 end),
      updated_at = now();
  end loop;

  insert into public.minigolf_match_history (
    room_id, course, hole_count, winner_user_id, participant_ids, results_json
  )
  values (
    p_room_id, v_room.course, v_room.hole_count, v_winner, coalesce(v_participants, '{}'), v_results
  );

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 6: Cosmetics, Heartbeat, Leave & Restart
-- ============================================================================
create or replace function public.minigolf_save_cosmetics(
  p_selected jsonb,
  p_unlock_id text default null,
  p_cost integer default 0
)
returns public.minigolf_player_stats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_st public.minigolf_player_stats;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  insert into public.minigolf_player_stats (user_id) values (v_uid) on conflict do nothing;
  select * into v_st from public.minigolf_player_stats where user_id = v_uid for update;

  if p_unlock_id is not null and not (p_unlock_id = any(v_st.unlocked_cosmetics)) then
    if v_st.coins < greatest(0, coalesce(p_cost, 0)) then
      raise exception 'Yetersiz Reka Golf Altını.';
    end if;
    update public.minigolf_player_stats
      set coins = coins - greatest(0, coalesce(p_cost, 0)),
          unlocked_cosmetics = array_append(unlocked_cosmetics, p_unlock_id),
          selected_cosmetics = coalesce(p_selected, selected_cosmetics),
          updated_at = now()
      where user_id = v_uid
      returning * into v_st;
  else
    update public.minigolf_player_stats
      set selected_cosmetics = coalesce(p_selected, selected_cosmetics),
          updated_at = now()
      where user_id = v_uid
      returning * into v_st;
  end if;

  return v_st;
end;
$$;

create or replace function public.minigolf_heartbeat(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  update public.minigolf_room_players set last_seen_at = now()
    where room_id = p_room_id and user_id = auth.uid();
end;
$$;

create or replace function public.minigolf_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.minigolf_rooms;
  v_next_host uuid;
begin
  if v_uid is null then return; end if;
  select * into v_room from public.minigolf_rooms where id = p_room_id for update;
  if v_room.id is null then return; end if;

  if v_room.phase = 'lobby' then
    delete from public.minigolf_room_players where room_id = p_room_id and user_id = v_uid;
    select user_id into v_next_host from public.minigolf_room_players where room_id = p_room_id order by seat_index asc limit 1;
    if v_next_host is null then
      update public.minigolf_rooms set phase = 'cancelled', updated_at = now() where id = p_room_id;
    elsif v_room.host_id = v_uid then
      update public.minigolf_rooms set host_id = v_next_host, updated_at = now(), version = version + 1 where id = p_room_id;
    else
      update public.minigolf_rooms set updated_at = now(), version = version + 1 where id = p_room_id;
    end if;
  else
    update public.minigolf_rooms set updated_at = now() where id = p_room_id;
  end if;
end;
$$;

create or replace function public.minigolf_restart_match(
  p_room_id uuid,
  p_tee_x double precision default 0,
  p_tee_y double precision default 0.115,
  p_tee_z double precision default 5.2
)
returns public.minigolf_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.minigolf_rooms;
begin
  select * into v_room from public.minigolf_rooms where id = p_room_id;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  -- Trim tiebreaker hole #19 if added in previous match
  if array_length(v_room.hole_ids, 1) > v_room.hole_count then
    update public.minigolf_rooms
      set hole_ids = hole_ids[1:v_room.hole_count]
      where id = p_room_id;
  end if;
  return public.minigolf_start_game(p_room_id, p_tee_x, p_tee_y, p_tee_z);
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'minigolf_rooms'
  ) then
    alter publication supabase_realtime add table public.minigolf_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'minigolf_room_players'
  ) then
    alter publication supabase_realtime add table public.minigolf_room_players;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'minigolf_shots'
  ) then
    alter publication supabase_realtime add table public.minigolf_shots;
  end if;
end $$;
