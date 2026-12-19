-- ============================================================================
-- REKA 3D MULTIPLAYER BOWLING — GERÇEK ZAMANLI ÇOK OYUNCULU ALTYAPI
-- MIGRATION 080
-- ============================================================================

create table if not exists public.bowling_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  game_mode text not null default 'classic'
    check (game_mode in ('classic', 'quick', 'team', 'tournament', 'practice')),
  hall_theme text not null default 'modern'
    check (hall_theme in ('modern', 'neon', 'luxury', 'retro', 'space', 'cyber', 'classic')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  max_players smallint not null default 4 check (max_players between 1 and 6),
  total_frames smallint not null default 10 check (total_frames in (5, 10)),
  team_mode boolean not null default false,
  phase text not null default 'lobby' check (phase in ('lobby', 'playing', 'finished', 'cancelled')),
  current_frame smallint not null default 1 check (current_frame between 1 and 10),
  current_turn_user_id uuid references public.profiles(id) on delete set null,
  current_standing_mask integer not null default 1023,
  last_throw_json jsonb,
  winner_id uuid references public.profiles(id) on delete set null,
  winner_team smallint check (winner_team is null or winner_team in (1, 2)),
  version integer not null default 1,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists bowling_rooms_open_lobby_idx
  on public.bowling_rooms (visibility, phase, updated_at desc)
  where phase = 'lobby';

create table if not exists public.bowling_room_players (
  room_id uuid not null references public.bowling_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 5),
  status text not null default 'joined' check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  team_id smallint check (team_id is null or team_id in (1, 2)),
  cosmetics_json jsonb not null default '{}'::jsonb,
  rolls_json jsonb not null default '[]'::jsonb,
  standing_mask integer not null default 1023,
  total_score integer not null default 0,
  total_strikes smallint not null default 0,
  total_spares smallint not null default 0,
  is_complete boolean not null default false,
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create index if not exists bowling_room_players_user_idx
  on public.bowling_room_players (user_id, status, joined_at desc);

create table if not exists public.bowling_throws (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.bowling_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  frame_number smallint not null,
  roll_index smallint not null,
  params_json jsonb not null default '{}'::jsonb,
  pins_knocked smallint not null check (pins_knocked between 0 and 10),
  standing_mask_after integer not null default 1023,
  was_strike boolean not null default false,
  was_spare boolean not null default false,
  was_gutter boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists bowling_throws_room_idx
  on public.bowling_throws (room_id, created_at asc);

create table if not exists public.bowling_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  matches_played integer not null default 0,
  wins integer not null default 0,
  high_score integer not null default 0,
  total_strikes integer not null default 0,
  total_spares integer not null default 0,
  perfect_games integer not null default 0,
  coins integer not null default 500,
  xp integer not null default 0,
  unlocked_cosmetics jsonb not null default '["classic_black","crimson_red","cobalt_blue","royal_purple","emerald_marble","none","sparkle","confetti","classic","blue_pro","pro_jersey","trophy_lift","fist_pump"]'::jsonb,
  selected_cosmetics jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.bowling_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.bowling_rooms(id) on delete cascade,
  game_mode text not null default 'classic',
  hall_theme text not null default 'modern',
  winner_id uuid references public.profiles(id) on delete set null,
  player_ids uuid[] not null default '{}',
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists bowling_history_players_gin
  on public.bowling_match_history using gin (player_ids);

-- ===================== RLS POLİTİKALARI =====================
alter table public.bowling_rooms enable row level security;
alter table public.bowling_room_players enable row level security;
alter table public.bowling_throws enable row level security;
alter table public.bowling_player_stats enable row level security;
alter table public.bowling_match_history enable row level security;

create or replace function public.bowling_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.bowling_room_players
    where room_id = p_room_id and user_id = p_user_id and status in ('invited', 'joined')
  );
$$;

drop policy if exists bowling_rooms_select on public.bowling_rooms;
create policy bowling_rooms_select on public.bowling_rooms
  for select to authenticated
  using (
    (phase = 'lobby' and visibility = 'public')
    or public.bowling_is_member(id, (select auth.uid()))
  );

drop policy if exists bowling_players_select on public.bowling_room_players;
create policy bowling_players_select on public.bowling_room_players
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.bowling_is_member(room_id, (select auth.uid()))
    or exists (
      select 1 from public.bowling_rooms r
      where r.id = room_id and r.phase = 'lobby' and r.visibility = 'public'
    )
  );

drop policy if exists bowling_throws_select on public.bowling_throws;
create policy bowling_throws_select on public.bowling_throws
  for select to authenticated
  using (public.bowling_is_member(room_id, (select auth.uid())));

drop policy if exists bowling_stats_select on public.bowling_player_stats;
create policy bowling_stats_select on public.bowling_player_stats
  for select to authenticated
  using (true);

drop policy if exists bowling_history_select on public.bowling_match_history;
create policy bowling_history_select on public.bowling_match_history
  for select to authenticated
  using ((select auth.uid()) = any(player_ids));

-- ===================== YARDIMCI KOD ÜRETİCİ (REKABOWL82) =====================
create or replace function public.bowling_gen_code()
returns text
language plpgsql
set search_path = public
as $$
declare
  v_code text;
  v_try int := 0;
begin
  loop
    v_try := v_try + 1;
    v_code := 'REKABOWL' || lpad(floor(random() * 100)::int::text, 2, '0');
    if v_try > 15 then
      v_code := 'REKABOWL' || lpad(floor(random() * 1000)::int::text, 3, '0');
    end if;
    exit when not exists (select 1 from public.bowling_rooms where room_code = v_code) or v_try > 40;
  end loop;
  return v_code;
end;
$$;

-- ===================== RPC 1: ODA OLUŞTUR, KATIL, LİSTELE =====================
create or replace function public.bowling_create_room(
  p_game_mode text default 'classic',
  p_hall_theme text default 'modern',
  p_visibility text default 'public',
  p_max_players integer default 4,
  p_total_frames integer default 10,
  p_team_mode boolean default false,
  p_invite_user_ids uuid[] default '{}'::uuid[],
  p_conversation_id uuid default null
)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.bowling_rooms;
  v_max smallint := greatest(1, least(6, coalesce(p_max_players, 4)))::smallint;
  v_frames smallint := case when coalesce(p_total_frames, 10) = 5 then 5::smallint else 10::smallint end;
  v_mode text := case when p_game_mode in ('classic', 'quick', 'team', 'tournament', 'practice') then p_game_mode else 'classic' end;
  v_theme text := case when p_hall_theme in ('modern', 'neon', 'luxury', 'retro', 'space', 'cyber', 'classic') then p_hall_theme else 'modern' end;
  v_vis text := case when p_visibility in ('public', 'private') then p_visibility else 'public' end;
  v_team boolean := coalesce(p_team_mode, false) or v_mode = 'team';
  v_cos jsonb := '{}'::jsonb;
  v_seat smallint := 1;
  v_inv uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  insert into public.bowling_player_stats (user_id) values (v_me) on conflict do nothing;
  select coalesce(selected_cosmetics, '{}'::jsonb) into v_cos from public.bowling_player_stats where user_id = v_me;

  insert into public.bowling_rooms (
    room_code, conversation_id, host_id, game_mode, hall_theme, visibility,
    max_players, total_frames, team_mode, phase
  )
  values (
    public.bowling_gen_code(), p_conversation_id, v_me, v_mode, v_theme, v_vis,
    v_max, v_frames, v_team, 'lobby'
  )
  returning * into v_room;

  insert into public.bowling_room_players (
    room_id, user_id, seat_index, status, is_ready, team_id, cosmetics_json
  )
  values (
    v_room.id, v_me, 0::smallint, 'joined', true,
    case when v_team then 1::smallint else null end, v_cos
  );

  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat < v_max then
        insert into public.bowling_room_players (
          room_id, user_id, seat_index, status, is_ready, team_id
        )
        values (
          v_room.id, v_inv, v_seat, 'invited', false,
          case when v_team then (case when (v_seat % 2) = 0 then 1::smallint else 2::smallint end) else null end
        )
        on conflict do nothing;
        v_seat := (v_seat + 1)::smallint;
      end if;
    end loop;
  end if;

  return v_room;
end;
$$;

create or replace function public.bowling_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.bowling_rooms;
  v_existing public.bowling_room_players;
  v_cnt int;
  v_next_seat smallint;
  v_cos jsonb := '{}'::jsonb;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  if p_room_id is not null then
    select * into v_room from public.bowling_rooms where id = p_room_id for update;
  elsif p_room_code is not null then
    select * into v_room from public.bowling_rooms where upper(room_code) = upper(trim(p_room_code)) for update;
  end if;

  if not found then raise exception 'ROOM_NOT_FOUND: Bowling odası bulunamadı.'; end if;

  insert into public.bowling_player_stats (user_id) values (v_me) on conflict do nothing;
  select coalesce(selected_cosmetics, '{}'::jsonb) into v_cos from public.bowling_player_stats where user_id = v_me;

  select * into v_existing from public.bowling_room_players where room_id = v_room.id and user_id = v_me;
  if found and v_existing.status = 'joined' then
    update public.bowling_room_players
    set last_seen_at = clock_timestamp(), cosmetics_json = v_cos
    where room_id = v_room.id and user_id = v_me;
    return v_room;
  end if;

  if v_room.phase <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED: Bu bowling salonunda maç zaten başladı.';
  end if;

  if found and v_existing.status = 'invited' then
    update public.bowling_room_players
    set status = 'joined', is_ready = true, cosmetics_json = v_cos, last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
  else
    select count(*) into v_cnt from public.bowling_room_players where room_id = v_room.id and status = 'joined';
    if v_cnt >= v_room.max_players then raise exception 'ROOM_FULL: Salon kapasitesi dolu.'; end if;

    select s::smallint into v_next_seat
    from generate_series(0, v_room.max_players - 1) as s
    where not exists (select 1 from public.bowling_room_players where room_id = v_room.id and seat_index = s)
    order by s asc limit 1;

    if v_next_seat is null then raise exception 'ROOM_FULL: Boş yer yok.'; end if;

    insert into public.bowling_room_players (
      room_id, user_id, seat_index, status, is_ready, team_id, cosmetics_json
    )
    values (
      v_room.id, v_me, v_next_seat, 'joined', true,
      case when v_room.team_mode then (case when (v_next_seat % 2) = 0 then 1::smallint else 2::smallint end) else null end,
      v_cos
    )
    on conflict (room_id, user_id) do update
      set status = 'joined', is_ready = true, cosmetics_json = v_cos, last_seen_at = clock_timestamp();
  end if;

  update public.bowling_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = v_room.id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.bowling_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  game_mode text,
  hall_theme text,
  max_players smallint,
  total_frames smallint,
  player_count bigint,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    r.id, r.room_code, r.host_id, r.game_mode, r.hall_theme,
    r.max_players, r.total_frames,
    count(rp.user_id) filter (where rp.status = 'joined') as player_count,
    r.created_at
  from public.bowling_rooms r
  left join public.bowling_room_players rp on rp.room_id = r.id
  where r.phase = 'lobby'
    and r.visibility = 'public'
    and r.created_at > clock_timestamp() - interval '3 hours'
  group by r.id
  having count(rp.user_id) filter (where rp.status = 'joined') < r.max_players
  order by r.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 25));
$$;

create or replace function public.bowling_set_ready(p_room_id uuid, p_ready boolean)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.bowling_rooms;
begin
  update public.bowling_room_players
  set is_ready = p_ready, last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';

  update public.bowling_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.bowling_start_game(p_room_id uuid)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.bowling_rooms;
  v_first_uid uuid;
begin
  select * into v_room from public.bowling_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> auth.uid() then raise exception 'ONLY_HOST: Maçı yalnızca oda sahibi başlatabilir.'; end if;
  if v_room.phase <> 'lobby' then raise exception 'ALREADY_STARTED'; end if;

  select user_id into v_first_uid
  from public.bowling_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  if v_first_uid is null then raise exception 'NO_PLAYERS'; end if;

  update public.bowling_room_players
  set rolls_json = '[]'::jsonb, standing_mask = 1023, total_score = 0,
      total_strikes = 0, total_spares = 0, is_complete = false
  where room_id = p_room_id and status = 'joined';

  update public.bowling_rooms
  set phase = 'playing',
      current_frame = 1::smallint,
      current_turn_user_id = v_first_uid,
      current_standing_mask = 1023,
      last_throw_json = null,
      winner_id = null,
      winner_team = null,
      started_at = clock_timestamp(),
      finished_at = null,
      version = version + 1,
      updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- ===================== RPC 2: SUNUCU DOĞRULAMALI ATIŞ & SKOR SENKRONU =====================
create or replace function public.bowling_submit_throw(
  p_room_id uuid,
  p_params_json jsonb,
  p_pins_knocked integer,
  p_standing_mask_after integer,
  p_was_strike boolean,
  p_was_spare boolean,
  p_was_gutter boolean,
  p_frame_ended boolean,
  p_next_standing_mask integer,
  p_total_score integer,
  p_total_strikes integer,
  p_total_spares integer,
  p_is_player_complete boolean
)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.bowling_rooms;
  v_player public.bowling_room_players;
  v_clean_pins smallint := greatest(0, least(10, coalesce(p_pins_knocked, 0)))::smallint;
  v_throw_id uuid;
  v_next_uid uuid;
  v_next_mask integer := 1023;
  v_all_done boolean := false;
  v_winner_id uuid;
  v_winner_team smallint := null;
  v_t1_score int := 0;
  v_t2_score int := 0;
  v_pids uuid[];
  v_results jsonb;
  v_rec record;
  v_roll_idx smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.bowling_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'playing' then raise exception 'NOT_PLAYING'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;

  select * into v_player from public.bowling_room_players
  where room_id = p_room_id and user_id = v_me and status = 'joined' for update;
  if not found then raise exception 'NOT_MEMBER'; end if;

  v_roll_idx := coalesce(jsonb_array_length(v_player.rolls_json), 0)::smallint;

  insert into public.bowling_throws (
    room_id, user_id, frame_number, roll_index, params_json,
    pins_knocked, standing_mask_after, was_strike, was_spare, was_gutter
  )
  values (
    p_room_id, v_me, v_room.current_frame, v_roll_idx, coalesce(p_params_json, '{}'::jsonb),
    v_clean_pins, greatest(0, least(1023, coalesce(p_standing_mask_after, 0))),
    coalesce(p_was_strike, false), coalesce(p_was_spare, false), coalesce(p_was_gutter, false)
  )
  returning id into v_throw_id;

  update public.bowling_room_players
  set rolls_json = rolls_json || to_jsonb(v_clean_pins),
      standing_mask = greatest(0, least(1023, coalesce(p_next_standing_mask, 1023))),
      total_score = greatest(0, least(300, coalesce(p_total_score, 0))),
      total_strikes = greatest(0, least(12, coalesce(p_total_strikes, 0)))::smallint,
      total_spares = greatest(0, least(10, coalesce(p_total_spares, 0)))::smallint,
      is_complete = coalesce(p_is_player_complete, false),
      last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = v_me;

  -- Sıradaki oyuncuyu belirle
  if coalesce(p_frame_ended, false) then
    -- Mevcut koltuktan sonraki tamamlanmamış ilk oyuncuyu bul
    select user_id, standing_mask into v_next_uid, v_next_mask
    from public.bowling_room_players
    where room_id = p_room_id and status = 'joined' and is_complete = false
      and seat_index > v_player.seat_index
    order by seat_index asc
    limit 1;

    if v_next_uid is null then
      -- Başa dön: yeni frame'e geç!
      select user_id, standing_mask into v_next_uid, v_next_mask
      from public.bowling_room_players
      where room_id = p_room_id and status = 'joined' and is_complete = false
      order by seat_index asc
      limit 1;

      if v_next_uid is not null then
        v_room.current_frame := least(v_room.total_frames, (v_room.current_frame + 1)::smallint);
      end if;
    end if;

    v_all_done := (v_next_uid is null);
  else
    v_next_uid := v_me;
    v_next_mask := greatest(0, least(1023, coalesce(p_next_standing_mask, 1023)));
  end if;

  if v_all_done then
    select user_id into v_winner_id
    from public.bowling_room_players
    where room_id = p_room_id and status = 'joined'
    order by total_score desc, total_strikes desc, seat_index asc
    limit 1;

    if v_room.team_mode then
      select
        coalesce(sum(total_score) filter (where team_id = 1), 0),
        coalesce(sum(total_score) filter (where team_id = 2), 0)
      into v_t1_score, v_t2_score
      from public.bowling_room_players
      where room_id = p_room_id and status = 'joined';
      v_winner_team := case when v_t1_score >= v_t2_score then 1::smallint else 2::smallint end;
    end if;

    select array_agg(user_id order by total_score desc),
           coalesce(jsonb_agg(jsonb_build_object(
             'user_id', user_id,
             'score', total_score,
             'strikes', total_strikes,
             'spares', total_spares
           ) order by total_score desc), '[]'::jsonb)
    into v_pids, v_results
    from public.bowling_room_players
    where room_id = p_room_id and status = 'joined';

    insert into public.bowling_match_history (room_id, game_mode, hall_theme, winner_id, player_ids, results_json)
    values (p_room_id, v_room.game_mode, v_room.hall_theme, v_winner_id, coalesce(v_pids, '{}'), v_results)
    on conflict (room_id) do nothing;

    for v_rec in
      select user_id, total_score, total_strikes, total_spares, team_id
      from public.bowling_room_players
      where room_id = p_room_id and status = 'joined'
    loop
      insert into public.bowling_player_stats (
        user_id, matches_played, wins, high_score, total_strikes, total_spares, perfect_games, coins, xp, updated_at
      )
      values (
        v_rec.user_id, 1,
        case when (v_room.team_mode and v_rec.team_id = v_winner_team) or (not v_room.team_mode and v_rec.user_id = v_winner_id) then 1 else 0 end,
        v_rec.total_score, v_rec.total_strikes, v_rec.total_spares,
        case when v_rec.total_score >= 300 then 1 else 0 end,
        500 + 60 + v_rec.total_strikes * 15,
        80 + v_rec.total_score,
        clock_timestamp()
      )
      on conflict (user_id) do update set
        matches_played = bowling_player_stats.matches_played + 1,
        wins = bowling_player_stats.wins + excluded.wins,
        high_score = greatest(bowling_player_stats.high_score, excluded.high_score),
        total_strikes = bowling_player_stats.total_strikes + excluded.total_strikes,
        total_spares = bowling_player_stats.total_spares + excluded.total_spares,
        perfect_games = bowling_player_stats.perfect_games + excluded.perfect_games,
        coins = bowling_player_stats.coins + 60 + excluded.total_strikes * 15 + excluded.wins * 75,
        xp = bowling_player_stats.xp + 80 + excluded.high_score,
        updated_at = clock_timestamp();
    end loop;
  end if;

  update public.bowling_rooms
  set phase = case when v_all_done then 'finished' else 'playing' end,
      current_frame = v_room.current_frame,
      current_turn_user_id = case when v_all_done then null else v_next_uid end,
      current_standing_mask = case when v_all_done then 1023 else v_next_mask end,
      last_throw_json = jsonb_build_object(
        'throwId', v_throw_id,
        'userId', v_me,
        'frameNumber', v_room.current_frame,
        'rollIndex', v_roll_idx,
        'params', coalesce(p_params_json, '{}'::jsonb),
        'pinsKnocked', v_clean_pins,
        'standingMaskAfter', greatest(0, least(1023, coalesce(p_standing_mask_after, 0))),
        'wasStrike', coalesce(p_was_strike, false),
        'wasSpare', coalesce(p_was_spare, false),
        'wasGutter', coalesce(p_was_gutter, false),
        'createdAt', extract(epoch from clock_timestamp())::bigint * 1000
      ),
      winner_id = v_winner_id,
      winner_team = v_winner_team,
      finished_at = case when v_all_done then clock_timestamp() else null end,
      version = version + 1,
      updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

create or replace function public.bowling_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.bowling_rooms;
  v_next_host uuid;
  v_next_turn uuid;
begin
  if v_me is null then return; end if;
  select * into v_room from public.bowling_rooms where id = p_room_id for update;
  if not found then return; end if;

  update public.bowling_room_players
  set status = 'left', is_complete = true
  where room_id = p_room_id and user_id = v_me;

  select user_id into v_next_host from public.bowling_room_players
  where room_id = p_room_id and status = 'joined' order by seat_index asc limit 1;

  if v_next_host is null then
    update public.bowling_rooms set phase = 'cancelled', updated_at = clock_timestamp() where id = p_room_id;
    return;
  end if;

  v_next_turn := v_room.current_turn_user_id;
  if v_room.phase = 'playing' and v_room.current_turn_user_id = v_me then
    select user_id into v_next_turn from public.bowling_room_players
    where room_id = p_room_id and status = 'joined' and is_complete = false
    order by seat_index asc limit 1;
  end if;

  update public.bowling_rooms
  set host_id = case when v_room.host_id = v_me then v_next_host else host_id end,
      current_turn_user_id = v_next_turn,
      phase = case when v_room.phase = 'playing' and v_next_turn is null then 'finished' else phase end,
      version = version + 1,
      updated_at = clock_timestamp()
  where id = p_room_id;
end;
$$;

create or replace function public.bowling_heartbeat(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    update public.bowling_room_players set last_seen_at = clock_timestamp()
    where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
  end if;
  return clock_timestamp();
end;
$$;

create or replace function public.bowling_save_cosmetics(
  p_selected jsonb,
  p_unlock_id text default null,
  p_cost integer default 0
)
returns public.bowling_player_stats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_row public.bowling_player_stats;
  v_clean_cost int := greatest(0, coalesce(p_cost, 0));
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  insert into public.bowling_player_stats (user_id) values (v_me) on conflict do nothing;
  select * into v_row from public.bowling_player_stats where user_id = v_me for update;

  if p_unlock_id is not null and not (v_row.unlocked_cosmetics ? p_unlock_id) then
    if v_row.coins < v_clean_cost then
      raise exception 'INSUFFICIENT_COINS: Yeterli Bowling Altını yok.';
    end if;
    update public.bowling_player_stats
    set coins = coins - v_clean_cost,
        unlocked_cosmetics = unlocked_cosmetics || to_jsonb(p_unlock_id),
        selected_cosmetics = coalesce(p_selected, selected_cosmetics),
        updated_at = clock_timestamp()
    where user_id = v_me
    returning * into v_row;
  else
    update public.bowling_player_stats
    set selected_cosmetics = coalesce(p_selected, selected_cosmetics),
        updated_at = clock_timestamp()
    where user_id = v_me
    returning * into v_row;
  end if;

  return v_row;
end;
$$;

create or replace function public.bowling_restart_match(p_room_id uuid)
returns public.bowling_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.bowling_rooms;
  v_first_uid uuid;
begin
  select * into v_room from public.bowling_rooms where id = p_room_id for update;
  if not found or v_room.host_id <> auth.uid() then raise exception 'ONLY_HOST'; end if;

  select user_id into v_first_uid from public.bowling_room_players
  where room_id = p_room_id and status = 'joined' order by seat_index asc limit 1;

  update public.bowling_room_players
  set rolls_json = '[]'::jsonb, standing_mask = 1023, total_score = 0,
      total_strikes = 0, total_spares = 0, is_complete = false
  where room_id = p_room_id and status = 'joined';

  update public.bowling_rooms
  set phase = 'playing',
      current_frame = 1::smallint,
      current_turn_user_id = v_first_uid,
      current_standing_mask = 1023,
      last_throw_json = null,
      winner_id = null,
      winner_team = null,
      started_at = clock_timestamp(),
      finished_at = null,
      version = version + 1,
      updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

do $$
begin
  begin alter publication supabase_realtime add table public.bowling_rooms; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.bowling_room_players; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.bowling_throws; exception when duplicate_object then null; end;
end $$;
