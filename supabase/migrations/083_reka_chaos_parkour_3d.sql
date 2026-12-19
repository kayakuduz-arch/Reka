-- ============================================================================
-- REKA KAOS PARKURU — 1–30 PLAYER 3D MULTIPLAYER ELIMINATION TOURNAMENT SQL
-- Supports 1 / 2 / 3 rounds, dynamic elimination brackets, 30 maps, room codes
-- (KAOS482), server-validated finishes & crown winners, reconnect & cosmetics.
-- ============================================================================

create table if not exists public.chaos_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid null,
  host_id uuid not null references auth.users(id) on delete cascade,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  max_players integer not null default 16 check (max_players between 1 and 30),
  round_count integer not null default 3 check (round_count in (1, 2, 3)),
  current_round integer not null default 1,
  map_ids integer[] not null default '{1,10,30}',
  phase text not null default 'lobby' check (phase in ('lobby', 'countdown', 'playing', 'elimination', 'finished', 'cancelled')),
  qualify_quota integer not null default 1,
  round_started_at timestamptz null,
  winner_user_id uuid null references auth.users(id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chaos_room_players (
  room_id uuid not null references public.chaos_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index integer not null check (seat_index between 0 and 29),
  is_ready boolean not null default false,
  cosmetics_json jsonb not null default '{}'::jsonb,
  eliminated boolean not null default false,
  qualified_this_round boolean not null default false,
  finish_rank integer null,
  finish_time_ms integer null,
  total_points integer not null default 0,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create table if not exists public.chaos_round_results (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chaos_rooms(id) on delete cascade,
  round_number integer not null,
  map_id integer not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  qualified boolean not null default false,
  finish_rank integer null,
  finish_time_ms integer null,
  created_at timestamptz not null default now()
);

create table if not exists public.chaos_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  matches_played integer not null default 0,
  crowns_won integer not null default 0,
  rounds_qualified integer not null default 0,
  best_race_ms integer null,
  coins integer not null default 200,
  unlocked_cosmetics text[] not null default '{solid,chevron,none,bunny,visor,cape}',
  selected_cosmetics jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.chaos_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chaos_rooms(id) on delete cascade,
  round_count integer not null default 3,
  player_count integer not null default 1,
  winner_user_id uuid null references auth.users(id) on delete set null,
  participant_ids uuid[] not null default '{}',
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create index if not exists idx_chaos_rooms_phase_vis on public.chaos_rooms (phase, visibility, created_at desc);
create index if not exists idx_chaos_players_user on public.chaos_room_players (user_id);
create index if not exists idx_chaos_results_room on public.chaos_round_results (room_id, round_number);
create index if not exists idx_chaos_history_part on public.chaos_match_history using gin (participant_ids);

alter table public.chaos_rooms enable row level security;
alter table public.chaos_room_players enable row level security;
alter table public.chaos_round_results enable row level security;
alter table public.chaos_player_stats enable row level security;
alter table public.chaos_match_history enable row level security;

create or replace function public.chaos_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chaos_room_players
    where room_id = p_room_id and user_id = p_user_id
  );
$$;

drop policy if exists "chaos_rooms_select" on public.chaos_rooms;
create policy "chaos_rooms_select"
  on public.chaos_rooms for select to authenticated
  using (
    visibility = 'public'
    or host_id = (select auth.uid())
    or public.chaos_is_member(id, (select auth.uid()))
  );

drop policy if exists "chaos_players_select" on public.chaos_room_players;
create policy "chaos_players_select"
  on public.chaos_room_players for select to authenticated
  using (
    public.chaos_is_member(room_id, (select auth.uid()))
    or exists (
      select 1 from public.chaos_rooms r
      where r.id = room_id and r.visibility = 'public' and r.phase = 'lobby'
    )
  );

drop policy if exists "chaos_results_select" on public.chaos_round_results;
create policy "chaos_results_select"
  on public.chaos_round_results for select to authenticated
  using (public.chaos_is_member(room_id, (select auth.uid())));

drop policy if exists "chaos_stats_select" on public.chaos_player_stats;
create policy "chaos_stats_select"
  on public.chaos_player_stats for select to authenticated
  using (true);

drop policy if exists "chaos_history_select" on public.chaos_match_history;
create policy "chaos_history_select"
  on public.chaos_match_history for select to authenticated
  using ((select auth.uid()) = any(participant_ids));

-- Helper: dynamic elimination quota
create or replace function public.chaos_compute_quota(
  p_alive integer,
  p_round integer,
  p_total_rounds integer
)
returns integer
language plpgsql
immutable
as $$
begin
  if p_alive <= 1 then return 1; end if;
  if p_round >= p_total_rounds then return 1; end if;
  if p_alive = 2 then return 2; end if;
  if p_alive = 3 then return 2; end if;
  if p_total_rounds = 2 then
    return greatest(2, least(p_alive - 1, round(p_alive * 0.36)::integer));
  end if;
  if p_round = 1 then
    return greatest(3, least(p_alive - 1, round(p_alive * 0.67)::integer));
  end if;
  return greatest(2, least(p_alive - 1, round(p_alive * 0.42)::integer));
end;
$$;

-- RPC 1: Create Room (KAOS482)
create or replace function public.chaos_create_room(
  p_round_count integer default 3,
  p_max_players integer default 16,
  p_map_ids integer[] default '{1,10,30}',
  p_visibility text default 'private',
  p_conversation_id uuid default null,
  p_cosmetics jsonb default '{}'::jsonb
)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room public.chaos_rooms;
  v_tries integer := 0;
  v_max integer := greatest(1, least(30, coalesce(p_max_players, 16)));
  v_rounds integer := case when p_round_count in (1, 2, 3) then p_round_count else 3 end;
  v_vis text := case when p_visibility in ('public','private') then p_visibility else 'private' end;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  loop
    v_tries := v_tries + 1;
    v_code := 'KAOS' || lpad((floor(random() * 900 + 100)::integer)::text, 3, '0');
    exit when not exists (select 1 from public.chaos_rooms where room_code = v_code) or v_tries >= 25;
  end loop;

  insert into public.chaos_rooms (
    room_code, conversation_id, host_id, visibility, max_players, round_count,
    current_round, map_ids, phase
  )
  values (
    v_code, p_conversation_id, v_uid, v_vis, v_max, v_rounds,
    1, coalesce(p_map_ids, '{1,10,30}'), 'lobby'
  )
  returning * into v_room;

  insert into public.chaos_room_players (room_id, user_id, seat_index, is_ready, cosmetics_json)
  values (v_room.id, v_uid, 0, true, coalesce(p_cosmetics, '{}'::jsonb));

  return v_room;
end;
$$;

-- RPC 2: Join Room (supports reconnect!)
create or replace function public.chaos_join_room(
  p_room_id uuid default null,
  p_room_code text default null,
  p_cosmetics jsonb default '{}'::jsonb
)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.chaos_rooms;
  v_clean text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_cnt integer;
  v_seat integer;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;

  if p_room_id is not null then
    select * into v_room from public.chaos_rooms where id = p_room_id for update;
  elsif v_clean <> '' then
    select * into v_room from public.chaos_rooms where room_code = v_clean for update;
  end if;

  if v_room.id is null then raise exception 'Kaos Parkuru odası bulunamadı.'; end if;

  if exists (select 1 from public.chaos_room_players where room_id = v_room.id and user_id = v_uid) then
    update public.chaos_room_players set last_seen_at = now()
      where room_id = v_room.id and user_id = v_uid;
    return v_room;
  end if;

  if v_room.phase <> 'lobby' then
    raise exception 'Bu Kaos Parkuru turnuvası zaten başlamış.';
  end if;

  select count(*) into v_cnt from public.chaos_room_players where room_id = v_room.id;
  if v_cnt >= v_room.max_players then
    raise exception 'Oda dolu (maksimum % oyuncu).', v_room.max_players;
  end if;

  select s into v_seat
  from generate_series(0, v_room.max_players - 1) as s
  where not exists (
    select 1 from public.chaos_room_players where room_id = v_room.id and seat_index = s
  )
  order by s asc
  limit 1;

  insert into public.chaos_room_players (room_id, user_id, seat_index, is_ready, cosmetics_json)
  values (v_room.id, v_uid, coalesce(v_seat, v_cnt), false, coalesce(p_cosmetics, '{}'::jsonb));

  update public.chaos_rooms set updated_at = now(), version = version + 1
    where id = v_room.id returning * into v_room;
  return v_room;
end;
$$;

-- RPC 3: List Open Public Rooms
create or replace function public.chaos_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  round_count integer,
  max_players integer,
  player_count integer,
  map_ids integer[],
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.id, r.room_code, r.host_id, r.round_count, r.max_players,
    (select count(*)::integer from public.chaos_room_players p where p.room_id = r.id) as player_count,
    r.map_ids,
    r.created_at
  from public.chaos_rooms r
  where r.visibility = 'public'
    and r.phase = 'lobby'
    and r.created_at > now() - interval '6 hours'
  order by r.created_at desc
  limit greatest(1, least(30, coalesce(p_limit, 12)));
$$;

-- RPC 4: Ready & Start Tournament
create or replace function public.chaos_set_ready(p_room_id uuid, p_ready boolean)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.chaos_rooms;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  update public.chaos_room_players set is_ready = coalesce(p_ready, true), last_seen_at = now()
    where room_id = p_room_id and user_id = auth.uid();
  update public.chaos_rooms set updated_at = now(), version = version + 1
    where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.chaos_start_game(p_room_id uuid)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.chaos_rooms;
  v_cnt integer;
  v_quota integer;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.chaos_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Turnuvayı yalnızca oda sahibi başlatabilir.'; end if;

  select count(*) into v_cnt from public.chaos_room_players where room_id = p_room_id;
  v_quota := public.chaos_compute_quota(v_cnt, 1, v_room.round_count);

  update public.chaos_room_players
    set eliminated = false,
        qualified_this_round = false,
        finish_rank = null,
        finish_time_ms = null,
        total_points = 0,
        last_seen_at = now()
    where room_id = p_room_id;

  update public.chaos_rooms
    set phase = 'playing',
        current_round = 1,
        qualify_quota = v_quota,
        round_started_at = now(),
        winner_user_id = null,
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;
  return v_room;
end;
$$;

-- RPC 5: Authoritative Report Finish & Automatic Elimination / Crown Adjudication
create or replace function public.chaos_report_finish(
  p_room_id uuid,
  p_time_ms integer
)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.chaos_rooms;
  v_already boolean;
  v_qual_count integer;
  v_rank integer;
  v_map_id integer;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.chaos_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'playing' then return v_room; end if;

  select qualified_this_round or eliminated into v_already
  from public.chaos_room_players where room_id = p_room_id and user_id = v_uid;
  if coalesce(v_already, true) then return v_room; end if;

  select count(*) into v_qual_count
  from public.chaos_room_players where room_id = p_room_id and qualified_this_round = true;

  if v_qual_count >= v_room.qualify_quota then
    return v_room;
  end if;

  v_rank := v_qual_count + 1;
  v_map_id := coalesce(v_room.map_ids[v_room.current_round], 1);

  update public.chaos_room_players
    set qualified_this_round = true,
        finish_rank = v_rank,
        finish_time_ms = greatest(500, coalesce(p_time_ms, 5000)),
        total_points = total_points + greatest(10, 120 - (v_rank - 1) * 15),
        last_seen_at = now()
    where room_id = p_room_id and user_id = v_uid;

  insert into public.chaos_round_results (room_id, round_number, map_id, user_id, qualified, finish_rank, finish_time_ms)
  values (p_room_id, v_room.current_round, v_map_id, v_uid, true, v_rank, greatest(500, coalesce(p_time_ms, 5000)));

  -- If quota is now filled, advance immediately via chaos_advance_round!
  if v_rank >= v_room.qualify_quota then
    return public.chaos_advance_round(p_room_id);
  end if;

  update public.chaos_rooms set updated_at = now(), version = version + 1
    where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

-- RPC 6: Advance Round / Finalize Champion & Stats
create or replace function public.chaos_advance_round(p_room_id uuid)
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.chaos_rooms;
  v_alive_after integer;
  v_next_round integer;
  v_next_quota integer;
  v_winner uuid;
  v_participants uuid[];
  v_results jsonb;
  v_rec record;
begin
  select * into v_room from public.chaos_rooms where id = p_room_id for update;
  if v_room.id is null or v_room.phase not in ('playing', 'elimination') then return v_room; end if;

  -- Mark non-qualified players as eliminated (except in 2-player point duels before final!)
  select count(*) into v_alive_after
  from public.chaos_room_players where room_id = p_room_id and eliminated = false;

  if v_alive_after > 2 or v_room.current_round >= v_room.round_count then
    update public.chaos_room_players
      set eliminated = true
      where room_id = p_room_id and eliminated = false and qualified_this_round = false;
  end if;

  select count(*) into v_alive_after
  from public.chaos_room_players where room_id = p_room_id and eliminated = false;

  -- Finish tournament if final round done OR <= 1 player remains!
  if v_room.current_round >= v_room.round_count or v_alive_after <= 1 then
    select user_id into v_winner
    from public.chaos_room_players
    where room_id = p_room_id
    order by eliminated asc, total_points desc, coalesce(finish_time_ms, 9999999) asc, seat_index asc
    limit 1;

    update public.chaos_rooms
      set phase = 'finished',
          winner_user_id = v_winner,
          updated_at = now(),
          version = version + 1
      where id = p_room_id
      returning * into v_room;

    select array_agg(user_id order by total_points desc) into v_participants
    from public.chaos_room_players where room_id = p_room_id;

    select coalesce(jsonb_agg(
      jsonb_build_object(
        'user_id', sub.user_id,
        'rank', sub.rn,
        'points', sub.total_points,
        'won', (sub.user_id = v_winner)
      )
    ), '[]'::jsonb) into v_results
    from (
      select user_id, total_points,
             row_number() over (order by eliminated asc, total_points desc, seat_index asc) as rn
      from public.chaos_room_players where room_id = p_room_id
    ) sub;

    for v_rec in select * from public.chaos_room_players where room_id = p_room_id loop
      insert into public.chaos_player_stats (user_id, matches_played, crowns_won, rounds_qualified, best_race_ms, coins)
      values (
        v_rec.user_id, 1,
        case when v_rec.user_id = v_winner then 1 else 0 end,
        case when v_rec.qualified_this_round then 1 else 0 end,
        v_rec.finish_time_ms,
        case when v_rec.user_id = v_winner then 120 else 45 end
      )
      on conflict (user_id) do update set
        matches_played = public.chaos_player_stats.matches_played + 1,
        crowns_won = public.chaos_player_stats.crowns_won + (case when v_rec.user_id = v_winner then 1 else 0 end),
        rounds_qualified = public.chaos_player_stats.rounds_qualified + (case when v_rec.qualified_this_round then 1 else 0 end),
        best_race_ms = case
          when v_rec.finish_time_ms is not null then least(coalesce(public.chaos_player_stats.best_race_ms, 9999999), v_rec.finish_time_ms)
          else public.chaos_player_stats.best_race_ms
        end,
        coins = public.chaos_player_stats.coins + (case when v_rec.user_id = v_winner then 120 else 45 end),
        updated_at = now();
    end loop;

    insert into public.chaos_match_history (room_id, round_count, player_count, winner_user_id, participant_ids, results_json)
    values (p_room_id, v_room.round_count, coalesce(array_length(v_participants, 1), 1), v_winner, coalesce(v_participants, '{}'), v_results);

    return v_room;
  end if;

  -- Advance survivors to Next Round!
  v_next_round := v_room.current_round + 1;
  v_next_quota := public.chaos_compute_quota(v_alive_after, v_next_round, v_room.round_count);

  update public.chaos_room_players
    set qualified_this_round = false,
        finish_rank = null,
        finish_time_ms = null
    where room_id = p_room_id and eliminated = false;

  update public.chaos_rooms
    set current_round = v_next_round,
        qualify_quota = v_next_quota,
        phase = 'playing',
        round_started_at = now(),
        updated_at = now(),
        version = version + 1
    where id = p_room_id
    returning * into v_room;

  return v_room;
end;
$$;

-- RPC 7: Cosmetics, Heartbeat, Leave, Restart
create or replace function public.chaos_save_cosmetics(
  p_selected jsonb,
  p_unlock_id text default null,
  p_cost integer default 0
)
returns public.chaos_player_stats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_st public.chaos_player_stats;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  insert into public.chaos_player_stats (user_id) values (v_uid) on conflict do nothing;
  select * into v_st from public.chaos_player_stats where user_id = v_uid for update;

  if p_unlock_id is not null and not (p_unlock_id = any(v_st.unlocked_cosmetics)) then
    if v_st.coins < greatest(0, coalesce(p_cost, 0)) then
      raise exception 'Yetersiz Kaos Parkuru Altını.';
    end if;
    update public.chaos_player_stats
      set coins = coins - greatest(0, coalesce(p_cost, 0)),
          unlocked_cosmetics = array_append(unlocked_cosmetics, p_unlock_id),
          selected_cosmetics = coalesce(p_selected, selected_cosmetics),
          updated_at = now()
      where user_id = v_uid
      returning * into v_st;
  else
    update public.chaos_player_stats
      set selected_cosmetics = coalesce(p_selected, selected_cosmetics),
          updated_at = now()
      where user_id = v_uid
      returning * into v_st;
  end if;
  return v_st;
end;
$$;

create or replace function public.chaos_heartbeat(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  update public.chaos_room_players set last_seen_at = now()
    where room_id = p_room_id and user_id = auth.uid();
end;
$$;

create or replace function public.chaos_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.chaos_rooms;
  v_next_host uuid;
begin
  if v_uid is null then return; end if;
  select * into v_room from public.chaos_rooms where id = p_room_id for update;
  if v_room.id is null then return; end if;

  if v_room.phase = 'lobby' then
    delete from public.chaos_room_players where room_id = p_room_id and user_id = v_uid;
    select user_id into v_next_host from public.chaos_room_players where room_id = p_room_id order by seat_index asc limit 1;
    if v_next_host is null then
      update public.chaos_rooms set phase = 'cancelled', updated_at = now() where id = p_room_id;
    elsif v_room.host_id = v_uid then
      update public.chaos_rooms set host_id = v_next_host, updated_at = now(), version = version + 1 where id = p_room_id;
    else
      update public.chaos_rooms set updated_at = now(), version = version + 1 where id = p_room_id;
    end if;
  else
    update public.chaos_rooms set updated_at = now() where id = p_room_id;
  end if;
end;
$$;

create or replace function public.chaos_restart_match(p_room_id uuid, p_new_map_ids integer[])
returns public.chaos_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.chaos_rooms;
begin
  if v_uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into v_room from public.chaos_rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Rövanşı yalnızca oda sahibi başlatabilir.'; end if;

  update public.chaos_rooms
    set map_ids = coalesce(p_new_map_ids, map_ids)
    where id = p_room_id;

  return public.chaos_start_game(p_room_id);
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chaos_rooms'
  ) then
    alter publication supabase_realtime add table public.chaos_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chaos_room_players'
  ) then
    alter publication supabase_realtime add table public.chaos_room_players;
  end if;
end $$;
