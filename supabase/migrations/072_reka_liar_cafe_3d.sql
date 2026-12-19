-- ============================================================================
-- REKA "YALANCI KAHVEHANE" 3D — 2–4 OYUNCULU SUNUCU OTORİTELİ BLÖF & BOMBA OYUNU
-- MIGRATION 072
-- ============================================================================
-- Mevcut Reka tablolarına, mesajlara, gönderilere veya diğer oyunlara DOKUNMAZ.
-- Tamamen eklemelidir.
--
-- GÜVENLİK & GİZLİLİK MİMARİSİ:
--   1) `public.liarcafe_room_secrets`: Son oynanan kartların gerçek kimliklerini
--      ve turun gizli destesini saklar. RLS etkin, anon/authenticated tüm
--      yetkileri REVOKE edilmiştir — istemci ASLA okuyamaz!
--   2) `public.liarcafe_player_hands`: Her oyuncunun elindeki 5 kartı ayrı
--      satırda tutar. RLS politikası `user_id = auth.uid()` olduğu için hiçbir
--      oyuncu rakibin kartlarını okuyamaz veya Realtime üzerinden göremez!
--   3) `public.liarcafe_rooms` & `public.liarcafe_room_players`: Kamusal oda
--      durumu (ana kart, sıra, kart adetleri, bomba kablo sayıları, kesilen
--      kablolar ve yalnızca SORGULA sonrasında açılan kartlar).
--   4) Kart dağıtımı, kart oynama (1–3 kart), sorgulama, otomatik sorgulama
--      (elde kartı kalan <=1 oyuncu kaldığında), bomba olasılığı (1/3 -> 1/2 -> 1/1),
--      elenme ve sıra zaman aşımı (yalnızca otomatik kart oynama, asla otomatik
--      sorgulama değil) `SECURITY DEFINER` RPC fonksiyonlarıyla atomik ve güvenli
--      biçimde yönetilir.
-- ============================================================================

-- 1) OYUN ODALARI (Kamusal durum — gizli el veya oynanan kart kimliği içermez)
create table if not exists public.liarcafe_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'private' check (mode in ('private', 'open')),
  max_players smallint not null default 3 check (max_players between 2 and 4),
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'finished', 'cancelled')),
  phase text not null default 'lobby'
    check (phase in ('lobby', 'playing', 'reveal', 'bomb_cut', 'bomb_result', 'finished')),
  version integer not null default 1 check (version >= 1),
  round_number integer not null default 0 check (round_number >= 0),
  main_card text check (main_card is null or main_card in ('sun', 'moon', 'star')),
  current_turn_user_id uuid references public.profiles(id) on delete set null,
  last_play_user_id uuid references public.profiles(id) on delete set null,
  last_play_count smallint not null default 0 check (last_play_count between 0 and 3),
  table_pile_count smallint not null default 0 check (table_pile_count >= 0),
  challenger_user_id uuid references public.profiles(id) on delete set null,
  challenge_is_auto boolean not null default false,
  -- Yalnızca phase in ('reveal', 'bomb_cut', 'bomb_result') iken açılan kartlar
  revealed_cards_json jsonb,
  challenge_outcome text check (challenge_outcome is null or challenge_outcome in ('bluff_caught', 'truth_verified')),
  punished_user_id uuid references public.profiles(id) on delete set null,
  last_bomb_result_json jsonb,
  winner_id uuid references public.profiles(id) on delete set null,
  last_action_summary text,
  last_action_json jsonb,
  turn_deadline_at timestamptz,
  phase_deadline_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists liarcafe_rooms_open_waiting_idx
  on public.liarcafe_rooms (mode, status, updated_at desc)
  where mode = 'open' and status = 'waiting';

-- 2) ODA OYUNCULARI (Koltuk, kart sayısı, bomba risk seviyesi, hayatta kalma durumu)
create table if not exists public.liarcafe_room_players (
  room_id uuid not null references public.liarcafe_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 3),
  status text not null default 'joined'
    check (status in ('invited', 'joined', 'left', 'declined')),
  is_ready boolean not null default false,
  is_alive boolean not null default true,
  card_count smallint not null default 0 check (card_count >= 0),
  -- Bomba durumu: 3 -> 2 -> 1 (elenene kadar korunur!)
  bomb_wires_left smallint not null default 3 check (bomb_wires_left between 0 and 3),
  cut_wires smallint[] not null default '{}'::smallint[],
  bluffs_succeeded integer not null default 0 check (bluffs_succeeded >= 0),
  bluffs_caught integer not null default 0 check (bluffs_caught >= 0),
  challenges_won integer not null default 0 check (challenges_won >= 0),
  eliminated_order smallint,
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create index if not exists liarcafe_room_players_user_idx
  on public.liarcafe_room_players (user_id, status, joined_at desc);

-- 3) OYUNCU ELLERİ (RLS: Yalnızca auth.uid() kendi elini okuyabilir!)
create table if not exists public.liarcafe_player_hands (
  room_id uuid not null references public.liarcafe_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  cards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);

-- 4) SUNUCU-ÖZEL GİZLİ TABLO (İstemci erişimi tamamen kapalı!)
create table if not exists public.liarcafe_room_secrets (
  room_id uuid primary key references public.liarcafe_rooms(id) on delete cascade,
  last_play_cards jsonb not null default '[]'::jsonb,
  table_pile_cards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default clock_timestamp()
);

-- 5) OLAY & HAMLE KAYDI (Animasyon senkronizasyonu & yeniden bağlanma)
create table if not exists public.liarcafe_events (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.liarcafe_rooms(id) on delete cascade,
  seq integer not null check (seq >= 1),
  actor_id uuid references public.profiles(id) on delete set null,
  client_action_id text,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  constraint liarcafe_events_unique_seq unique (room_id, seq)
);

create unique index if not exists liarcafe_events_unique_action_idx
  on public.liarcafe_events (room_id, client_action_id)
  where client_action_id is not null;

create index if not exists liarcafe_events_room_seq_idx
  on public.liarcafe_events (room_id, seq desc);

-- 6) MAÇ GEÇMİŞİ VE İSTATİSTİKLER
create table if not exists public.liarcafe_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.liarcafe_rooms(id) on delete cascade,
  player_ids uuid[] not null,
  winner_id uuid references public.profiles(id) on delete set null,
  rounds_played integer not null default 1,
  results_json jsonb not null default '[]'::jsonb,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists liarcafe_match_history_players_idx
  on public.liarcafe_match_history using gin (player_ids);

create table if not exists public.liarcafe_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  total_matches integer not null default 0 check (total_matches >= 0),
  bluffs_caught integer not null default 0 check (bluffs_caught >= 0),
  wires_survived integer not null default 0 check (wires_survived >= 0),
  bombs_exploded integer not null default 0 check (bombs_exploded >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default clock_timestamp()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
create or replace function public._lc_is_room_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.liarcafe_room_players
    where room_id = p_room_id
      and user_id = p_user_id
  );
$$;

alter table public.liarcafe_rooms enable row level security;
alter table public.liarcafe_room_players enable row level security;
alter table public.liarcafe_player_hands enable row level security;
alter table public.liarcafe_room_secrets enable row level security;
alter table public.liarcafe_events enable row level security;
alter table public.liarcafe_match_history enable row level security;
alter table public.liarcafe_player_stats enable row level security;

-- Gizli tablo istemcilere tamamen kapalı
revoke all on public.liarcafe_room_secrets from anon, authenticated;

drop policy if exists "lc_rooms_member_select" on public.liarcafe_rooms;
create policy "lc_rooms_member_select"
  on public.liarcafe_rooms for select to authenticated
  using (
    (mode = 'open' and status = 'waiting')
    or public._lc_is_room_member(id, auth.uid())
  );

drop policy if exists "lc_players_member_select" on public.liarcafe_room_players;
create policy "lc_players_member_select"
  on public.liarcafe_room_players for select to authenticated
  using (
    user_id = auth.uid()
    or public._lc_is_room_member(room_id, auth.uid())
  );

-- SADECE KENDİ ELİ!
drop policy if exists "lc_hands_owner_select" on public.liarcafe_player_hands;
create policy "lc_hands_owner_select"
  on public.liarcafe_player_hands for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "lc_events_member_select" on public.liarcafe_events;
create policy "lc_events_member_select"
  on public.liarcafe_events for select to authenticated
  using (public._lc_is_room_member(room_id, auth.uid()));

drop policy if exists "lc_history_member_select" on public.liarcafe_match_history;
create policy "lc_history_member_select"
  on public.liarcafe_match_history for select to authenticated
  using (auth.uid() = any(player_ids));

drop policy if exists "lc_stats_public_select" on public.liarcafe_player_stats;
create policy "lc_stats_public_select"
  on public.liarcafe_player_stats for select to authenticated
  using (true);

-- ============================================================================
-- YARDIMCI FONKSİYONLAR (CSPRNG, DESTE, SIRA, OLAY KAYDI)
-- ============================================================================

create or replace function public._lc_rand_int(p_bound integer)
returns integer
language plpgsql
volatile
as $$
declare
  v_hex text;
  v_num bigint;
  v_limit bigint;
begin
  if p_bound <= 1 then return 0; end if;
  v_limit := (2147483647 / p_bound) * p_bound;
  loop
    v_hex := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_num := (('x' || v_hex)::bit(32)::bigint & 2147483647);
    if v_num < v_limit then
      return (v_num % p_bound)::integer;
    end if;
  end loop;
end;
$$;

create or replace function public._lc_generate_room_code()
returns text
language plpgsql
volatile
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alphabet, public._lc_rand_int(length(v_alphabet)) + 1, 1);
    end loop;
    if not exists (select 1 from public.liarcafe_rooms where room_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

create or replace function public._lc_card_label_tr(p_kind text)
returns text
language sql
immutable
as $$
  select case p_kind
    when 'sun' then 'Güneş'
    when 'moon' then 'Ay'
    when 'star' then 'Yıldız'
    else 'Kart'
  end;
$$;

-- 24 kartlık dengeli deste (8 Güneş, 8 Ay, 8 Yıldız) CSPRNG Fisher-Yates karıştırma
create or replace function public._lc_build_shuffled_deck(p_round integer)
returns jsonb
language plpgsql
volatile
as $$
declare
  v_kinds text[] := array['sun', 'moon', 'star'];
  v_k text;
  v_i integer;
  v_j integer;
  v_arr jsonb[] := '{}'::jsonb[];
  v_n integer;
  v_tmp jsonb;
begin
  foreach v_k in array v_kinds loop
    for v_i in 1..8 loop
      v_arr := array_append(
        v_arr,
        jsonb_build_object(
          'id', format('r%s-%s-%s', p_round, v_k, v_i),
          'type', v_k
        )
      );
    end loop;
  end loop;

  v_n := coalesce(array_length(v_arr, 1), 0);
  for v_i in reverse v_n..2 loop
    v_j := public._lc_rand_int(v_i) + 1;
    v_tmp := v_arr[v_i];
    v_arr[v_i] := v_arr[v_j];
    v_arr[v_j] := v_tmp;
  end loop;

  return to_jsonb(v_arr);
end;
$$;

create or replace function public._lc_append_event(
  p_room_id uuid,
  p_actor_id uuid,
  p_event_type text,
  p_payload jsonb default '{}'::jsonb,
  p_client_action_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq integer;
begin
  select coalesce(max(seq), 0) + 1 into v_seq
  from public.liarcafe_events
  where room_id = p_room_id;

  insert into public.liarcafe_events (
    room_id, seq, actor_id, client_action_id, event_type, payload, created_at
  )
  values (
    p_room_id, v_seq, p_actor_id, nullif(btrim(coalesce(p_client_action_id, '')), ''),
    p_event_type, coalesce(p_payload, '{}'::jsonb), clock_timestamp()
  );
end;
$$;

-- Sıradaki hayatta olan (ve isteğe bağlı elinde kartı olan) oyuncuyu bulur
create or replace function public._lc_next_player_id(
  p_room_id uuid,
  p_from_user_id uuid,
  p_require_cards boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_all_ids uuid[];
  v_n integer;
  v_start_idx integer := 0;
  v_i integer;
  v_step integer;
  v_cand uuid;
  v_ok boolean;
begin
  select array_agg(user_id order by seat_index asc)
  into v_all_ids
  from public.liarcafe_room_players
  where room_id = p_room_id
    and status = 'joined';

  v_n := coalesce(array_length(v_all_ids, 1), 0);
  if v_n = 0 then return null; end if;

  for v_i in 1..v_n loop
    if v_all_ids[v_i] = p_from_user_id then
      v_start_idx := v_i;
      exit;
    end if;
  end loop;

  for v_step in 1..v_n loop
    v_cand := v_all_ids[((v_start_idx - 1 + v_step) % v_n) + 1];
    select (is_alive and (not p_require_cards or card_count > 0))
    into v_ok
    from public.liarcafe_room_players
    where room_id = p_room_id and user_id = v_cand;

    if coalesce(v_ok, false) then
      return v_cand;
    end if;
  end loop;

  return null;
end;
$$;

-- Maç bitişi + istatistik & geçmiş kaydı
create or replace function public._lc_finish_match_internal(
  p_room_id uuid,
  p_winner_id uuid,
  p_summary text default null
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.liarcafe_rooms;
  v_now timestamptz := clock_timestamp();
  v_player_ids uuid[];
  v_results jsonb;
  v_dur integer;
  v_p record;
begin
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found or v_room.status in ('finished', 'cancelled') then
    return v_room;
  end if;

  select array_agg(user_id order by is_alive desc, coalesce(eliminated_order, 99) desc, seat_index asc)
  into v_player_ids
  from public.liarcafe_room_players
  where room_id = p_room_id and status in ('joined', 'left');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', user_id,
        'is_alive', is_alive,
        'bomb_wires_left', bomb_wires_left,
        'bluffs_caught', bluffs_caught,
        'challenges_won', challenges_won,
        'eliminated_order', eliminated_order
      ) order by is_alive desc, coalesce(eliminated_order, 99) desc, seat_index asc
    ),
    '[]'::jsonb
  )
  into v_results
  from public.liarcafe_room_players
  where room_id = p_room_id and status in ('joined', 'left');

  v_dur := greatest(0, extract(epoch from (v_now - coalesce(v_room.started_at, v_room.created_at)))::integer);

  update public.liarcafe_rooms
  set
    status = 'finished',
    phase = 'finished',
    winner_id = p_winner_id,
    current_turn_user_id = null,
    turn_deadline_at = null,
    phase_deadline_at = null,
    version = version + 1,
    last_action_summary = coalesce(p_summary, 'Oyun sona erdi! Masada kalan son oyuncu kazandı!'),
    finished_at = v_now,
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  insert into public.liarcafe_match_history (
    room_id, player_ids, winner_id, rounds_played, results_json, duration_seconds, played_at
  )
  values (
    p_room_id, coalesce(v_player_ids, '{}'::uuid[]), p_winner_id,
    greatest(1, v_room.round_number), v_results, v_dur, v_now
  )
  on conflict (room_id) do nothing;

  for v_p in
    select user_id from public.liarcafe_room_players
    where room_id = p_room_id and status in ('joined', 'left')
  loop
    if v_p.user_id = p_winner_id then
      insert into public.liarcafe_player_stats (
        user_id, wins, losses, total_matches, current_streak, best_streak, updated_at
      )
      values (v_p.user_id, 1, 0, 1, 1, 1, v_now)
      on conflict (user_id) do update set
        wins = public.liarcafe_player_stats.wins + 1,
        total_matches = public.liarcafe_player_stats.total_matches + 1,
        current_streak = public.liarcafe_player_stats.current_streak + 1,
        best_streak = greatest(
          public.liarcafe_player_stats.best_streak,
          public.liarcafe_player_stats.current_streak + 1
        ),
        updated_at = v_now;
    else
      insert into public.liarcafe_player_stats (
        user_id, wins, losses, total_matches, current_streak, best_streak, updated_at
      )
      values (v_p.user_id, 0, 1, 1, 0, 0, v_now)
      on conflict (user_id) do update set
        losses = public.liarcafe_player_stats.losses + 1,
        total_matches = public.liarcafe_player_stats.total_matches + 1,
        current_streak = 0,
        updated_at = v_now;
    end if;
  end loop;

  perform public._lc_append_event(
    p_room_id, p_winner_id, 'match_finished',
    jsonb_build_object('winner_id', p_winner_id, 'rounds_played', v_room.round_number)
  );

  return v_room;
end;
$$;

-- Yeni tur başlatma: rastgele ana kart seç, her hayatta olan oyuncuya 5 kart dağıt
create or replace function public._lc_deal_round_internal(
  p_room_id uuid,
  p_next_round integer,
  p_starter_user_id uuid default null
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.liarcafe_rooms;
  v_now timestamptz := clock_timestamp();
  v_kinds text[] := array['sun', 'moon', 'star'];
  v_main_card text;
  v_deck jsonb[];
  v_cursor integer := 1;
  v_p record;
  v_hand jsonb;
  v_i integer;
  v_starter uuid := p_starter_user_id;
  v_alive_count integer := 0;
  v_last_alive uuid;
begin
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select count(*), min(user_id::text)::uuid
  into v_alive_count, v_last_alive
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true;

  if v_alive_count <= 1 then
    return public._lc_finish_match_internal(p_room_id, v_last_alive);
  end if;

  v_main_card := v_kinds[public._lc_rand_int(3) + 1];

  select coalesce(array_agg(elem), '{}'::jsonb[])
  into v_deck
  from jsonb_array_elements(public._lc_build_shuffled_deck(p_next_round)) elem;

  -- Önce tüm elleri temizle
  update public.liarcafe_player_hands
  set cards = '[]'::jsonb, updated_at = v_now
  where room_id = p_room_id;

  update public.liarcafe_room_players
  set card_count = 0
  where room_id = p_room_id;

  -- Her hayatta olan oyuncuya 5 gizli kart dağıt
  for v_p in
    select user_id from public.liarcafe_room_players
    where room_id = p_room_id and status = 'joined' and is_alive = true
    order by seat_index asc
  loop
    v_hand := '[]'::jsonb;
    for v_i in 1..5 loop
      v_hand := v_hand || jsonb_build_array(v_deck[v_cursor]);
      v_cursor := v_cursor + 1;
    end loop;

    insert into public.liarcafe_player_hands (room_id, user_id, cards, updated_at)
    values (p_room_id, v_p.user_id, v_hand, v_now)
    on conflict (room_id, user_id) do update
      set cards = excluded.cards, updated_at = v_now;

    update public.liarcafe_room_players
    set card_count = 5
    where room_id = p_room_id and user_id = v_p.user_id;
  end loop;

  -- Başlayan oyuncu geçerli değilse ilk hayatta olan koltuğu seç
  if v_starter is null or not exists (
    select 1 from public.liarcafe_room_players
    where room_id = p_room_id and user_id = v_starter and status = 'joined' and is_alive = true
  ) then
    select user_id into v_starter
    from public.liarcafe_room_players
    where room_id = p_room_id and status = 'joined' and is_alive = true
    order by seat_index asc
    limit 1;
  end if;

  insert into public.liarcafe_room_secrets (room_id, last_play_cards, table_pile_cards, updated_at)
  values (p_room_id, '[]'::jsonb, '[]'::jsonb, v_now)
  on conflict (room_id) do update
    set last_play_cards = '[]'::jsonb,
        table_pile_cards = '[]'::jsonb,
        updated_at = v_now;

  update public.liarcafe_rooms
  set
    status = 'playing',
    phase = 'playing',
    round_number = p_next_round,
    main_card = v_main_card,
    current_turn_user_id = v_starter,
    last_play_user_id = null,
    last_play_count = 0,
    table_pile_count = 0,
    challenger_user_id = null,
    challenge_is_auto = false,
    revealed_cards_json = null,
    challenge_outcome = null,
    punished_user_id = null,
    last_bomb_result_json = null,
    turn_deadline_at = v_now + interval '30 seconds',
    phase_deadline_at = null,
    version = version + 1,
    last_action_summary = format('%s. Tur başladı! Bu turun ana kartı: %s.', p_next_round, public._lc_card_label_tr(v_main_card)),
    last_action_json = jsonb_build_object(
      'type', 'round_started',
      'round', p_next_round,
      'main_card', v_main_card,
      'starter_id', v_starter
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._lc_append_event(
    p_room_id, v_starter, 'round_started',
    jsonb_build_object('round', p_next_round, 'main_card', v_main_card, 'starter_id', v_starter)
  );

  return v_room;
end;
$$;

-- Dahili sorgulama değerlendirme (manuel veya otomatik sorgulama!)
create or replace function public._lc_execute_challenge_internal(
  p_room_id uuid,
  p_challenger_id uuid,
  p_is_auto boolean default false,
  p_client_action_id text default null
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.liarcafe_rooms;
  v_sec public.liarcafe_room_secrets;
  v_now timestamptz := clock_timestamp();
  v_has_lie boolean := false;
  v_outcome text;
  v_punished uuid;
  v_card jsonb;
begin
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.last_play_user_id is null or v_room.last_play_count <= 0 then
    raise exception 'NOTHING_TO_CHALLENGE';
  end if;

  select * into v_sec from public.liarcafe_room_secrets where room_id = p_room_id for update;
  if not found or jsonb_array_length(coalesce(v_sec.last_play_cards, '[]'::jsonb)) = 0 then
    raise exception 'NOTHING_TO_CHALLENGE';
  end if;

  -- Açılan kartların herhangi biri ana kart değilse blöf yakalandı!
  for v_card in select * from jsonb_array_elements(v_sec.last_play_cards) loop
    if (v_card->>'type') <> v_room.main_card then
      v_has_lie := true;
      exit;
    end if;
  end loop;

  if v_has_lie then
    v_outcome := 'bluff_caught';
    v_punished := v_room.last_play_user_id;

    update public.liarcafe_room_players
    set challenges_won = challenges_won + 1
    where room_id = p_room_id and user_id = p_challenger_id;

    update public.liarcafe_room_players
    set bluffs_caught = bluffs_caught + 1
    where room_id = p_room_id and user_id = v_room.last_play_user_id;

    insert into public.liarcafe_player_stats (user_id, bluffs_caught, updated_at)
    values (p_challenger_id, 1, v_now)
    on conflict (user_id) do update set
      bluffs_caught = public.liarcafe_player_stats.bluffs_caught + 1,
      updated_at = v_now;
  else
    v_outcome := 'truth_verified';
    v_punished := p_challenger_id;

    update public.liarcafe_room_players
    set bluffs_succeeded = bluffs_succeeded + 1
    where room_id = p_room_id and user_id = v_room.last_play_user_id;
  end if;

  update public.liarcafe_rooms
  set
    phase = 'reveal',
    challenger_user_id = p_challenger_id,
    challenge_is_auto = p_is_auto,
    revealed_cards_json = v_sec.last_play_cards,
    challenge_outcome = v_outcome,
    punished_user_id = v_punished,
    turn_deadline_at = null,
    phase_deadline_at = v_now + interval '3.5 seconds',
    version = version + 1,
    last_action_summary = case
      when v_has_lie and p_is_auto then 'Son kart kaldı! Otomatik sorgulamada blöf ortaya çıktı!'
      when v_has_lie then 'Sorgulama başarılı! Masadaki kartlarda blöf yakalandı!'
      when p_is_auto then 'Son kart kaldı! Otomatik sorgulamada kartlar doğru çıktı!'
      else 'Tüm kartlar doğru çıktı! Sorgulayan oyuncu kablo kesecek!'
    end,
    last_action_json = jsonb_build_object(
      'type', 'challenge_reveal',
      'challenger_id', p_challenger_id,
      'accused_id', v_room.last_play_user_id,
      'is_auto', p_is_auto,
      'outcome', v_outcome,
      'punished_id', v_punished,
      'cards', v_sec.last_play_cards
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._lc_append_event(
    p_room_id, p_challenger_id, 'challenge_reveal',
    v_room.last_action_json,
    p_client_action_id
  );

  return v_room;
end;
$$;

-- ============================================================================
-- KAMUSAL RPC'LER (Oda Yönetimi + Oyun Aksiyonları)
-- ============================================================================

create or replace function public.liarcafe_create_room(
  p_mode text default 'private',
  p_max_players smallint default 3,
  p_invite_user_ids uuid[] default null,
  p_conversation_id uuid default null
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_mode text := case when p_mode = 'open' then 'open' else 'private' end;
  v_max smallint := greatest(2, least(4, coalesce(p_max_players, 3)));
  v_code text;
  v_room public.liarcafe_rooms;
  v_inv uuid;
  v_seat smallint := 1;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  v_code := public._lc_generate_room_code();

  insert into public.liarcafe_rooms (
    room_code, conversation_id, host_id, mode, max_players, status, phase,
    last_action_summary
  )
  values (
    v_code, p_conversation_id, v_me, v_mode, v_max, 'waiting', 'lobby',
    'Yalancı Kahvehane masası kuruldu. Oyuncular bekleniyor.'
  )
  returning * into v_room;

  insert into public.liarcafe_room_players (room_id, user_id, seat_index, status, is_ready)
  values (v_room.id, v_me, 0, 'joined', true);

  insert into public.liarcafe_player_hands (room_id, user_id, cards)
  values (v_room.id, v_me, '[]'::jsonb);

  insert into public.liarcafe_room_secrets (room_id)
  values (v_room.id);

  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat < v_max then
        insert into public.liarcafe_room_players (room_id, user_id, seat_index, status, is_ready)
        values (v_room.id, v_inv, v_seat, 'invited', false)
        on conflict do nothing;
        v_seat := v_seat + 1;
      end if;
    end loop;
  end if;

  perform public._lc_append_event(
    v_room.id, v_me, 'room_created',
    jsonb_build_object('room_code', v_code, 'max_players', v_max, 'mode', v_mode)
  );

  return v_room;
end;
$$;

create or replace function public.liarcafe_invite_player(
  p_room_id uuid,
  p_opponent_id uuid
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_cnt integer;
  v_seat smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'waiting' then raise exception 'GAME_ALREADY_STARTED'; end if;
  if not public._lc_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;
  if p_opponent_id = v_me then return v_room; end if;

  select count(*) into v_cnt
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined';

  if v_cnt >= v_room.max_players then raise exception 'ROOM_FULL'; end if;

  -- Boş koltuk bul (0..max_players-1)
  select s::smallint into v_seat
  from generate_series(0, v_room.max_players - 1) s
  where not exists (
    select 1 from public.liarcafe_room_players
    where room_id = p_room_id and seat_index = s
  )
  limit 1;

  if v_seat is null then
    -- Eski reddedilmiş/ayrılmış koltuğu geri kazan
    delete from public.liarcafe_room_players
    where room_id = p_room_id and status in ('left', 'declined');

    select s::smallint into v_seat
    from generate_series(0, v_room.max_players - 1) s
    where not exists (
      select 1 from public.liarcafe_room_players
      where room_id = p_room_id and seat_index = s
    )
    limit 1;
  end if;

  if v_seat is null then raise exception 'ROOM_FULL'; end if;

  insert into public.liarcafe_room_players (room_id, user_id, seat_index, status, is_ready)
  values (p_room_id, p_opponent_id, v_seat, 'invited', false)
  on conflict (room_id, user_id) do update
    set status = case when public.liarcafe_room_players.status = 'joined' then 'joined' else 'invited' end,
        last_seen_at = clock_timestamp();

  update public.liarcafe_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

create or replace function public.liarcafe_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  max_players smallint,
  player_count bigint,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id,
    r.room_code,
    r.host_id,
    r.max_players,
    count(p.user_id) filter (where p.status = 'joined') as player_count,
    r.created_at
  from public.liarcafe_rooms r
  left join public.liarcafe_room_players p on p.room_id = r.id
  where r.mode = 'open'
    and r.status = 'waiting'
    and r.created_at > clock_timestamp() - interval '3 hours'
  group by r.id
  having count(p.user_id) filter (where p.status = 'joined') < r.max_players
     and count(p.user_id) filter (where p.status = 'joined') >= 1
  order by r.created_at desc
  limit least(20, greatest(1, coalesce(p_limit, 12)));
$$;

create or replace function public.liarcafe_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_existing public.liarcafe_room_players;
  v_joined_cnt integer;
  v_seat smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  if p_room_id is not null then
    select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  else
    select * into v_room from public.liarcafe_rooms
    where upper(room_code) = upper(btrim(coalesce(p_room_code, '')))
    for update;
  end if;

  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_existing
  from public.liarcafe_room_players
  where room_id = v_room.id and user_id = v_me;

  -- Zaten masadaysa yeniden bağlanmayı sorunsuz onayla!
  if found and v_existing.status = 'joined' then
    update public.liarcafe_room_players
    set last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
    return v_room;
  end if;

  if v_room.status <> 'waiting' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  select count(*) into v_joined_cnt
  from public.liarcafe_room_players
  where room_id = v_room.id and status = 'joined';

  if v_joined_cnt >= v_room.max_players then
    raise exception 'ROOM_FULL';
  end if;

  if found then
    update public.liarcafe_room_players
    set status = 'joined', is_ready = false, is_alive = true,
        bomb_wires_left = 3, cut_wires = '{}'::smallint[],
        last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
  else
    delete from public.liarcafe_room_players
    where room_id = v_room.id and status in ('left', 'declined');

    select s::smallint into v_seat
    from generate_series(0, v_room.max_players - 1) s
    where not exists (
      select 1 from public.liarcafe_room_players
      where room_id = v_room.id and seat_index = s
    )
    limit 1;

    if v_seat is null then
      -- Davet bekleyen başka slot varsa onu temizleyip koltuk aç
      select s::smallint into v_seat
      from generate_series(0, v_room.max_players - 1) s
      where not exists (
        select 1 from public.liarcafe_room_players
        where room_id = v_room.id and seat_index = s and status = 'joined'
      )
      limit 1;

      if v_seat is not null then
        delete from public.liarcafe_room_players
        where room_id = v_room.id and seat_index = v_seat and status <> 'joined';
      end if;
    end if;

    if v_seat is null then raise exception 'ROOM_FULL'; end if;

    insert into public.liarcafe_room_players (room_id, user_id, seat_index, status, is_ready)
    values (v_room.id, v_me, v_seat, 'joined', false);
  end if;

  insert into public.liarcafe_player_hands (room_id, user_id, cards)
  values (v_room.id, v_me, '[]'::jsonb)
  on conflict (room_id, user_id) do nothing;

  update public.liarcafe_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = v_room.id
  returning * into v_room;

  perform public._lc_append_event(v_room.id, v_me, 'player_joined', jsonb_build_object('user_id', v_me));
  return v_room;
end;
$$;

create or replace function public.liarcafe_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.liarcafe_room_players
  set status = 'declined'
  where room_id = p_room_id and user_id = auth.uid() and status = 'invited';
end;
$$;

create or replace function public.liarcafe_set_ready(p_room_id uuid, p_ready boolean)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'waiting' then return v_room; end if;

  update public.liarcafe_room_players
  set is_ready = coalesce(p_ready, true), last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = v_me and status = 'joined';

  update public.liarcafe_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

create or replace function public.liarcafe_start_game(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_joined_cnt integer;
  v_unready_cnt integer;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;
  if v_room.status <> 'waiting' then raise exception 'GAME_ALREADY_STARTED'; end if;

  select count(*) into v_joined_cnt
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined';

  if v_joined_cnt < 2 then raise exception 'NEED_AT_LEAST_TWO_PLAYERS'; end if;

  select count(*) into v_unready_cnt
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined' and user_id <> v_room.host_id and is_ready = false;

  if v_unready_cnt > 0 then raise exception 'PLAYERS_NOT_READY'; end if;

  -- Oyuncuların bomba durumlarını sıfırla (her oyuncuda 3 kablo)
  update public.liarcafe_room_players
  set
    is_alive = true,
    bomb_wires_left = 3,
    cut_wires = '{}'::smallint[],
    bluffs_succeeded = 0,
    bluffs_caught = 0,
    challenges_won = 0,
    eliminated_order = null
  where room_id = p_room_id and status = 'joined';

  update public.liarcafe_rooms
  set started_at = clock_timestamp(), finished_at = null, winner_id = null
  where id = p_room_id;

  return public._lc_deal_round_internal(p_room_id, 1, v_room.host_id);
end;
$$;

-- 1, 2 veya 3 kartı kapalı olarak masanın ortasına bırak
create or replace function public.liarcafe_play_cards(
  p_room_id uuid,
  p_card_ids text[],
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_sec public.liarcafe_room_secrets;
  v_now timestamptz := clock_timestamp();
  v_hand jsonb;
  v_new_hand jsonb := '[]'::jsonb;
  v_played jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_req_count integer;
  v_unique_ids text[];
  v_alive_with_cards integer;
  v_next_user uuid;
  v_auto_challenger uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  if p_client_action_id is not null and exists (
    select 1 from public.liarcafe_events
    where room_id = p_room_id and client_action_id = p_client_action_id
  ) then
    select * into v_room from public.liarcafe_rooms where id = p_room_id;
    return jsonb_build_object('room', to_jsonb(v_room), 'server_time_ms', (extract(epoch from v_now) * 1000)::bigint);
  end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' or v_room.phase <> 'playing' then raise exception 'INVALID_PHASE'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select array_agg(distinct x) into v_unique_ids
  from unnest(coalesce(p_card_ids, '{}'::text[])) as x
  where nullif(btrim(x), '') is not null;

  v_req_count := coalesce(array_length(v_unique_ids, 1), 0);
  if v_req_count < 1 or v_req_count > 3 then
    raise exception 'INVALID_CARD_COUNT';
  end if;

  select cards into v_hand
  from public.liarcafe_player_hands
  where room_id = p_room_id and user_id = v_me
  for update;

  for v_elem in select * from jsonb_array_elements(coalesce(v_hand, '[]'::jsonb)) loop
    if (v_elem->>'id') = any(v_unique_ids) then
      v_played := v_played || jsonb_build_array(v_elem);
    else
      v_new_hand := v_new_hand || jsonb_build_array(v_elem);
    end if;
  end loop;

  if jsonb_array_length(v_played) <> v_req_count then
    raise exception 'CARD_NOT_IN_HAND';
  end if;

  update public.liarcafe_player_hands
  set cards = v_new_hand, updated_at = v_now
  where room_id = p_room_id and user_id = v_me;

  update public.liarcafe_room_players
  set card_count = jsonb_array_length(v_new_hand)::smallint, last_seen_at = v_now
  where room_id = p_room_id and user_id = v_me;

  select * into v_sec from public.liarcafe_room_secrets where room_id = p_room_id for update;
  update public.liarcafe_room_secrets
  set
    last_play_cards = v_played,
    table_pile_cards = coalesce(v_sec.table_pile_cards, '[]'::jsonb) || v_played,
    updated_at = v_now
  where room_id = p_room_id;

  -- Elinde kartı kalan hayatta olan oyuncu sayısını kontrol et!
  select count(*) into v_alive_with_cards
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true and card_count > 0;

  v_next_user := public._lc_next_player_id(p_room_id, v_me, true);

  update public.liarcafe_rooms
  set
    last_play_user_id = v_me,
    last_play_count = v_req_count::smallint,
    table_pile_count = table_pile_count + v_req_count::smallint,
    current_turn_user_id = v_next_user,
    turn_deadline_at = v_now + interval '30 seconds',
    version = version + 1,
    last_action_summary = format('%s adet %s kartı iddia edildi.', v_req_count, public._lc_card_label_tr(v_room.main_card)),
    last_action_json = jsonb_build_object(
      'type', 'cards_played',
      'actor_id', v_me,
      'count', v_req_count,
      'claimed_type', v_room.main_card
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._lc_append_event(
    p_room_id, v_me, 'cards_played',
    v_room.last_action_json,
    p_client_action_id
  );

  -- KURAL: Yalnızca 1 (veya 0) oyuncunun elinde kart kaldığında sistem otomatik sorgulama başlatır!
  if v_alive_with_cards <= 1 then
    v_auto_challenger := v_next_user;
    if v_auto_challenger is null or v_auto_challenger = v_me then
      v_auto_challenger := public._lc_next_player_id(p_room_id, v_me, false);
    end if;
    if v_auto_challenger is not null and v_auto_challenger <> v_me then
      v_room := public._lc_execute_challenge_internal(p_room_id, v_auto_challenger, true, null);
    end if;
  end if;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'server_time_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end;
$$;

-- SORGULA aksiyonu (yalnızca sıradaki aktif oyuncu önceki hamleyi sorgulayabilir)
create or replace function public.liarcafe_challenge(
  p_room_id uuid,
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' or v_room.phase <> 'playing' then raise exception 'INVALID_PHASE'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_room.last_play_user_id is null or v_room.last_play_user_id = v_me then
    raise exception 'NOTHING_TO_CHALLENGE';
  end if;
  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  v_room := public._lc_execute_challenge_internal(p_room_id, v_me, false, p_client_action_id);

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'server_time_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end;
$$;

-- Kart açma animasyonu tamamlanınca bomba kablo kesme aşamasına geç
create or replace function public.liarcafe_advance_after_reveal(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_now timestamptz := clock_timestamp();
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if not public._lc_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.phase <> 'reveal' then return v_room; end if;

  update public.liarcafe_rooms
  set
    phase = 'bomb_cut',
    current_turn_user_id = v_room.punished_user_id,
    turn_deadline_at = v_now + interval '22 seconds',
    phase_deadline_at = null,
    version = version + 1,
    last_action_summary = 'Bomba devrede! Cezalı oyuncu bir kablo seçip kesmek zorunda.',
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- BOMBA KABLO KESME: Sunucu tarafında güvenli 1/3 -> 1/2 -> 1/1 olasılık!
create or replace function public.liarcafe_cut_wire(
  p_room_id uuid,
  p_wire_index smallint,
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_pl public.liarcafe_room_players;
  v_now timestamptz := clock_timestamp();
  v_remaining integer;
  v_exploded boolean;
  v_new_wires smallint[];
  v_elim_order smallint;
  v_result_json jsonb;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if p_wire_index < 0 or p_wire_index > 2 then raise exception 'INVALID_WIRE'; end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' or v_room.phase <> 'bomb_cut' then raise exception 'INVALID_PHASE'; end if;
  if v_room.punished_user_id <> v_me then raise exception 'NOT_PUNISHED_PLAYER'; end if;
  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select * into v_pl
  from public.liarcafe_room_players
  where room_id = p_room_id and user_id = v_me
  for update;

  if not v_pl.is_alive or v_pl.bomb_wires_left <= 0 then
    raise exception 'ALREADY_ELIMINATED';
  end if;

  if p_wire_index = any(v_pl.cut_wires) then
    raise exception 'WIRE_ALREADY_CUT';
  end if;

  v_remaining := v_pl.bomb_wires_left;
  -- Kesin olasılık: 3 kablo -> 1/3, 2 kablo -> 1/2, 1 kablo -> 1/1 (kesin patlama!)
  if v_remaining <= 1 then
    v_exploded := true;
  else
    v_exploded := (public._lc_rand_int(v_remaining) = 0);
  end if;

  v_new_wires := array_append(v_pl.cut_wires, p_wire_index);

  if v_exploded then
    select coalesce(max(eliminated_order), 0)::smallint + 1 into v_elim_order
    from public.liarcafe_room_players
    where room_id = p_room_id;

    update public.liarcafe_room_players
    set
      is_alive = false,
      bomb_wires_left = 0,
      cut_wires = v_new_wires,
      card_count = 0,
      eliminated_order = v_elim_order,
      last_seen_at = v_now
    where room_id = p_room_id and user_id = v_me;

    update public.liarcafe_player_hands
    set cards = '[]'::jsonb, updated_at = v_now
    where room_id = p_room_id and user_id = v_me;

    insert into public.liarcafe_player_stats (user_id, bombs_exploded, updated_at)
    values (v_me, 1, v_now)
    on conflict (user_id) do update set
      bombs_exploded = public.liarcafe_player_stats.bombs_exploded + 1,
      updated_at = v_now;
  else
    update public.liarcafe_room_players
    set
      bomb_wires_left = greatest(1, v_remaining - 1)::smallint,
      cut_wires = v_new_wires,
      last_seen_at = v_now
    where room_id = p_room_id and user_id = v_me;

    insert into public.liarcafe_player_stats (user_id, wires_survived, updated_at)
    values (v_me, 1, v_now)
    on conflict (user_id) do update set
      wires_survived = public.liarcafe_player_stats.wires_survived + 1,
      updated_at = v_now;
  end if;

  v_result_json := jsonb_build_object(
    'user_id', v_me,
    'wire_index', p_wire_index,
    'exploded', v_exploded,
    'wires_before', v_remaining,
    'wires_after', case when v_exploded then 0 else greatest(1, v_remaining - 1) end,
    'at', (extract(epoch from v_now) * 1000)::bigint
  );

  update public.liarcafe_rooms
  set
    phase = 'bomb_result',
    last_bomb_result_json = v_result_json,
    turn_deadline_at = null,
    phase_deadline_at = v_now + interval '3.8 seconds',
    version = version + 1,
    last_action_summary = case
      when v_exploded then 'BOOM! Bomba patladı ve oyuncu elendi!'
      else format('Kablo güvenli çıktı! Kalan kablo sayısı: %s.', greatest(1, v_remaining - 1))
    end,
    last_action_json = jsonb_build_object(
      'type', 'bomb_cut',
      'user_id', v_me,
      'wire_index', p_wire_index,
      'exploded', v_exploded,
      'wires_after', case when v_exploded then 0 else greatest(1, v_remaining - 1) end
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._lc_append_event(
    p_room_id, v_me, case when v_exploded then 'bomb_exploded' else 'bomb_survived' end,
    v_result_json,
    p_client_action_id
  );

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'exploded', v_exploded,
    'server_time_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end;
$$;

-- Bomba sonucu animasyonu bitince yeni tura veya galibiyete geç
create or replace function public.liarcafe_advance_after_bomb(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_alive_cnt integer;
  v_last_alive uuid;
  v_next_starter uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if not public._lc_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.phase <> 'bomb_result' then return v_room; end if;

  select count(*), min(user_id::text)::uuid
  into v_alive_cnt, v_last_alive
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true;

  if v_alive_cnt <= 1 then
    return public._lc_finish_match_internal(p_room_id, v_last_alive);
  end if;

  -- Hayatta kaldıysa cezalı oyuncu yeni turu başlatır; elendiyse sıradaki canlı oyuncu başlatır
  if exists (
    select 1 from public.liarcafe_room_players
    where room_id = p_room_id and user_id = v_room.punished_user_id and status = 'joined' and is_alive = true
  ) then
    v_next_starter := v_room.punished_user_id;
  else
    v_next_starter := public._lc_next_player_id(p_room_id, v_room.punished_user_id, false);
  end if;

  return public._lc_deal_round_internal(p_room_id, v_room.round_number + 1, v_next_starter);
end;
$$;

-- Biten oyunu aynı odada yeniden başlat
create or replace function public.liarcafe_restart_match(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_joined_cnt integer;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;
  if v_room.status <> 'finished' then return v_room; end if;

  select count(*) into v_joined_cnt
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined';
  if v_joined_cnt < 2 then raise exception 'NEED_AT_LEAST_TWO_PLAYERS'; end if;

  update public.liarcafe_room_players
  set
    is_alive = true,
    bomb_wires_left = 3,
    cut_wires = '{}'::smallint[],
    bluffs_succeeded = 0,
    bluffs_caught = 0,
    challenges_won = 0,
    eliminated_order = null
  where room_id = p_room_id and status = 'joined';

  update public.liarcafe_rooms
  set started_at = clock_timestamp(), finished_at = null, winner_id = null
  where id = p_room_id;

  return public._lc_deal_round_internal(p_room_id, 1, v_room.host_id);
end;
$$;

-- SIRA ZAMAN AŞIMI: Yalnızca otomatik 1 kart oynar, ASLA otomatik sorgulama yapmaz!
create or replace function public.liarcafe_claim_timeout(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_now timestamptz := clock_timestamp();
  v_target uuid;
  v_hand jsonb;
  v_pick_id text;
  v_elem jsonb;
  v_new_hand jsonb := '[]'::jsonb;
  v_played jsonb := '[]'::jsonb;
  v_sec public.liarcafe_room_secrets;
  v_alive_with_cards integer;
  v_next_user uuid;
  v_auto_challenger uuid;
  v_pl public.liarcafe_room_players;
  v_wire smallint;
  v_remaining integer;
  v_exploded boolean;
  v_elim_order smallint;
  v_result_json jsonb;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if not public._lc_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found or v_room.status <> 'playing' then return v_room; end if;

  if v_room.phase = 'reveal' and v_room.phase_deadline_at is not null and v_now >= v_room.phase_deadline_at then
    return public.liarcafe_advance_after_reveal(p_room_id);
  end if;

  if v_room.phase = 'bomb_result' and v_room.phase_deadline_at is not null and v_now >= v_room.phase_deadline_at then
    return public.liarcafe_advance_after_bomb(p_room_id);
  end if;

  if v_room.turn_deadline_at is null or v_now < v_room.turn_deadline_at then
    return v_room;
  end if;

  -- Playing fazında zaman aşımı -> otomatik 1 kart oyna (ASLA otomatik sorgulama yapma!)
  if v_room.phase = 'playing' then
    v_target := v_room.current_turn_user_id;
    select cards into v_hand from public.liarcafe_player_hands where room_id = p_room_id and user_id = v_target for update;
    if v_hand is null or jsonb_array_length(v_hand) = 0 then
      return v_room;
    end if;

    -- Önce ana kart varsa onu seç, yoksa ilk kartı oyna
    for v_elem in select * from jsonb_array_elements(v_hand) loop
      if (v_elem->>'type') = v_room.main_card then
        v_pick_id := v_elem->>'id';
        exit;
      end if;
    end loop;
    if v_pick_id is null then
      v_pick_id := v_hand->0->>'id';
    end if;

    for v_elem in select * from jsonb_array_elements(v_hand) loop
      if (v_elem->>'id') = v_pick_id and jsonb_array_length(v_played) = 0 then
        v_played := v_played || jsonb_build_array(v_elem);
      else
        v_new_hand := v_new_hand || jsonb_build_array(v_elem);
      end if;
    end loop;

    update public.liarcafe_player_hands set cards = v_new_hand, updated_at = v_now
    where room_id = p_room_id and user_id = v_target;

    update public.liarcafe_room_players set card_count = jsonb_array_length(v_new_hand)::smallint
    where room_id = p_room_id and user_id = v_target;

    select * into v_sec from public.liarcafe_room_secrets where room_id = p_room_id for update;
    update public.liarcafe_room_secrets
    set last_play_cards = v_played,
        table_pile_cards = coalesce(v_sec.table_pile_cards, '[]'::jsonb) || v_played,
        updated_at = v_now
    where room_id = p_room_id;

    select count(*) into v_alive_with_cards
    from public.liarcafe_room_players
    where room_id = p_room_id and status = 'joined' and is_alive = true and card_count > 0;

    v_next_user := public._lc_next_player_id(p_room_id, v_target, true);

    update public.liarcafe_rooms
    set
      last_play_user_id = v_target,
      last_play_count = 1,
      table_pile_count = table_pile_count + 1,
      current_turn_user_id = v_next_user,
      turn_deadline_at = v_now + interval '30 seconds',
      version = version + 1,
      last_action_summary = format('Süre doldu; otomatik 1 %s kartı oynandı.', public._lc_card_label_tr(v_room.main_card)),
      last_action_json = jsonb_build_object(
        'type', 'cards_played',
        'actor_id', v_target,
        'count', 1,
        'claimed_type', v_room.main_card,
        'auto_timeout', true
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._lc_append_event(p_room_id, v_target, 'cards_played', v_room.last_action_json);

    if v_alive_with_cards <= 1 then
      v_auto_challenger := v_next_user;
      if v_auto_challenger is null or v_auto_challenger = v_target then
        v_auto_challenger := public._lc_next_player_id(p_room_id, v_target, false);
      end if;
      if v_auto_challenger is not null and v_auto_challenger <> v_target then
        v_room := public._lc_execute_challenge_internal(p_room_id, v_auto_challenger, true, null);
      end if;
    end if;

    return v_room;
  end if;

  -- Bomb cut fazında süre dolduysa kesilmemiş ilk kabloyu keserek oyunun kilitlenmesini önle
  if v_room.phase = 'bomb_cut' then
    v_target := v_room.punished_user_id;
    select * into v_pl from public.liarcafe_room_players
    where room_id = p_room_id and user_id = v_target for update;

    select w::smallint into v_wire
    from generate_series(0, 2) w
    where not (w::smallint = any(v_pl.cut_wires))
    limit 1;

    if v_wire is null then v_wire := 0; end if;

    v_remaining := v_pl.bomb_wires_left;
    v_exploded := case when v_remaining <= 1 then true else (public._lc_rand_int(v_remaining) = 0) end;

    if v_exploded then
      select coalesce(max(eliminated_order), 0)::smallint + 1 into v_elim_order
      from public.liarcafe_room_players where room_id = p_room_id;

      update public.liarcafe_room_players
      set is_alive = false, bomb_wires_left = 0, cut_wires = array_append(cut_wires, v_wire),
          card_count = 0, eliminated_order = v_elim_order
      where room_id = p_room_id and user_id = v_target;

      update public.liarcafe_player_hands set cards = '[]'::jsonb, updated_at = v_now
      where room_id = p_room_id and user_id = v_target;
    else
      update public.liarcafe_room_players
      set bomb_wires_left = greatest(1, v_remaining - 1)::smallint,
          cut_wires = array_append(cut_wires, v_wire)
      where room_id = p_room_id and user_id = v_target;
    end if;

    v_result_json := jsonb_build_object(
      'user_id', v_target,
      'wire_index', v_wire,
      'exploded', v_exploded,
      'wires_before', v_remaining,
      'wires_after', case when v_exploded then 0 else greatest(1, v_remaining - 1) end,
      'auto_timeout', true,
      'at', (extract(epoch from v_now) * 1000)::bigint
    );

    update public.liarcafe_rooms
    set
      phase = 'bomb_result',
      last_bomb_result_json = v_result_json,
      turn_deadline_at = null,
      phase_deadline_at = v_now + interval '3.8 seconds',
      version = version + 1,
      last_action_summary = case
        when v_exploded then 'Süre doldu! Kesilen kablo bombayı patlattı!'
        else 'Süre doldu! Otomatik kesilen kablo güvenli çıktı.'
      end,
      last_action_json = jsonb_build_object(
        'type', 'bomb_cut',
        'user_id', v_target,
        'wire_index', v_wire,
        'exploded', v_exploded,
        'wires_after', case when v_exploded then 0 else greatest(1, v_remaining - 1) end
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._lc_append_event(
      p_room_id, v_target, case when v_exploded then 'bomb_exploded' else 'bomb_survived' end,
      v_result_json
    );
  end if;

  return v_room;
end;
$$;

create or replace function public.liarcafe_heartbeat(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  update public.liarcafe_room_players
  set last_seen_at = v_now
  where room_id = p_room_id and user_id = auth.uid();
  return v_now;
end;
$$;

-- Oyundan ayrılma (kalan oyuncuların oyunu kesinlikle bozulmaz!)
create or replace function public.liarcafe_leave_room(p_room_id uuid)
returns public.liarcafe_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.liarcafe_rooms;
  v_now timestamptz := clock_timestamp();
  v_alive_cnt integer;
  v_last_alive uuid;
  v_new_host uuid;
  v_next uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.liarcafe_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  v_next := public._lc_next_player_id(p_room_id, v_me, true);

  update public.liarcafe_room_players
  set status = 'left', is_alive = false, card_count = 0
  where room_id = p_room_id and user_id = v_me;

  update public.liarcafe_player_hands
  set cards = '[]'::jsonb, updated_at = v_now
  where room_id = p_room_id and user_id = v_me;

  select user_id into v_new_host
  from public.liarcafe_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  if v_new_host is null then
    update public.liarcafe_rooms
    set status = 'cancelled', version = version + 1, updated_at = v_now
    where id = p_room_id
    returning * into v_room;
    return v_room;
  end if;

  if v_room.status = 'waiting' then
    update public.liarcafe_rooms
    set host_id = case when host_id = v_me then v_new_host else host_id end,
        version = version + 1,
        updated_at = v_now
    where id = p_room_id
    returning * into v_room;
    return v_room;
  end if;

  if v_room.status = 'playing' then
    select count(*), min(user_id::text)::uuid
    into v_alive_cnt, v_last_alive
    from public.liarcafe_room_players
    where room_id = p_room_id and status = 'joined' and is_alive = true;

    if v_alive_cnt <= 1 then
      return public._lc_finish_match_internal(
        p_room_id, v_last_alive, 'Diğer oyuncular ayrıldığı için masada kalan son oyuncu kazandı!'
      );
    end if;

    -- Eğer ayrılan kişi cezalı, son kart oynayan veya elinde kart kalan <=1 kişi kaldıysa yeni tura temiz geç
    if v_room.punished_user_id = v_me
      or v_room.last_play_user_id = v_me
      or (
        select count(*) from public.liarcafe_room_players
        where room_id = p_room_id and status = 'joined' and is_alive = true and card_count > 0
      ) <= 1
    then
      update public.liarcafe_rooms
      set host_id = case when host_id = v_me then v_new_host else host_id end
      where id = p_room_id;
      return public._lc_deal_round_internal(p_room_id, v_room.round_number + 1, v_new_host);
    end if;

    update public.liarcafe_rooms
    set
      host_id = case when host_id = v_me then v_new_host else host_id end,
      current_turn_user_id = case when current_turn_user_id = v_me then v_next else current_turn_user_id end,
      turn_deadline_at = case when current_turn_user_id = v_me then v_now + interval '30 seconds' else turn_deadline_at end,
      version = version + 1,
      last_action_summary = 'Bir oyuncu masadan ayrıldı; oyun kalan oyuncularla devam ediyor.',
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._lc_append_event(p_room_id, v_me, 'player_left', jsonb_build_object('user_id', v_me));
  end if;

  return v_room;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI, YETKİLER VE ŞEMA ÖNBELLEK YENİLEME
-- ============================================================================
alter table public.liarcafe_rooms replica identity full;
alter table public.liarcafe_room_players replica identity full;
alter table public.liarcafe_player_hands replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.liarcafe_rooms; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.liarcafe_room_players; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.liarcafe_player_hands; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.liarcafe_events; exception when duplicate_object then null; end;
  end if;
end $$;

grant select on public.liarcafe_rooms to authenticated;
grant select on public.liarcafe_room_players to authenticated;
grant select on public.liarcafe_player_hands to authenticated;
grant select on public.liarcafe_events to authenticated;
grant select on public.liarcafe_match_history to authenticated;
grant select on public.liarcafe_player_stats to authenticated;

grant execute on function public.liarcafe_create_room(text, smallint, uuid[], uuid) to authenticated;
grant execute on function public.liarcafe_invite_player(uuid, uuid) to authenticated;
grant execute on function public.liarcafe_list_open_rooms(integer) to authenticated;
grant execute on function public.liarcafe_join_room(uuid, text) to authenticated;
grant execute on function public.liarcafe_decline_invite(uuid) to authenticated;
grant execute on function public.liarcafe_set_ready(uuid, boolean) to authenticated;
grant execute on function public.liarcafe_start_game(uuid) to authenticated;
grant execute on function public.liarcafe_play_cards(uuid, text[], integer, text) to authenticated;
grant execute on function public.liarcafe_challenge(uuid, integer, text) to authenticated;
grant execute on function public.liarcafe_advance_after_reveal(uuid) to authenticated;
grant execute on function public.liarcafe_cut_wire(uuid, smallint, integer, text) to authenticated;
grant execute on function public.liarcafe_advance_after_bomb(uuid) to authenticated;
grant execute on function public.liarcafe_restart_match(uuid) to authenticated;
grant execute on function public.liarcafe_claim_timeout(uuid) to authenticated;
grant execute on function public.liarcafe_heartbeat(uuid) to authenticated;
grant execute on function public.liarcafe_leave_room(uuid) to authenticated;

notify pgrst, 'reload schema';
