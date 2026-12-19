-- ============================================================================
-- REKA ÇEVRİM İÇİ TAVLA (1v1 CANLI + AÇIK EŞLEŞME + SUNUCU KURAL DOĞRULAMA)
-- MIGRATION 066
-- ============================================================================
-- Mevcut Reka tablolarına, gönderilere, hikâyelere, mesajlara, bilardoya,
-- satranca veya mevcut RLS politikalarına HİÇBİR değişiklik yapmaz.
-- Tamamen eklemeli ve tekrarlanabilir (idempotent) olarak tasarlanmıştır.
--
-- GÜVENLİK & OTORİTER SUNUCU MİMARİSİ:
--   * Oyun durumunun tek doğruluk kaynağı sunucudur (public.backgammon_matches).
--   * Zarlar sunucu tarafında CSPRNG tabanlı (gen_random_uuid) yansız algoritma
--     ile üretilir; atılmış zarlar değiştirilemez.
--   * Her hamle PostgreSQL içinde standart tavla kurallarından geçirilir:
--     - Oda üyeliği, sıra ve faz ('rolling' / 'moving') kontrolü
--     - Sürüm numarası (version) ile eş zamanlı çakışma koruması
--     - client_action_id ile çift zar/hamle koruması
--     - Bar girişi önceliği, 2+ rakip taşı bloğu, kırma (hit)
--     - Tüm mümkün zarları kullanma & tek zar oynanabiliyorsa büyük zar kuralı
--     - İç saha toplama & taşma (overshoot) yüksek hane kontrolü
--     - Normal (1 puan), Mars (2 puan) ve Katmerli Mars (3 puan) puanlaması
--   * Tüm doğrudan istemci yazma işlemleri kapalıdır; yalnız SECURITY DEFINER
--     RPC fonksiyonları durum geçişi yapar.
--   * RLS erişimi kesinlikle oda üyeliğine (player1_id / player2_id) sınırlıdır.
-- ============================================================================

-- 1) CANLI TAVLA MAÇ ODALARI
create table if not exists public.backgammon_matches (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  mode text not null default 'friend' check (mode in ('friend', 'open')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  -- player1 = Açık (İnci) taşlar (24 -> 1 yönünde ilerler, iç saha 1..6)
  -- player2 = Koyu (Arduvaz) taşlar (1 -> 24 yönünde ilerler, iç saha 19..24)
  player1_id uuid not null references public.profiles(id) on delete cascade,
  player2_id uuid references public.profiles(id) on delete cascade,
  player1_ready boolean not null default false,
  player2_ready boolean not null default false,
  status text not null default 'waiting'
    check (status in ('waiting', 'active', 'finished', 'declined', 'cancelled', 'abandoned')),
  version integer not null default 1 check (version >= 1),
  -- 24 haneli standart başlangıç dizilimi (index 1..24):
  -- p1 (+): 6->5, 8->3, 13->5, 24->2
  -- p2 (-): 1->-2, 12->-5, 17->-3, 19->-5
  points integer[] not null default array[
    -2, 0, 0, 0, 0, 5,
     0, 3, 0, 0, 0, -5,
     5, 0, 0, 0, -3, 0,
    -5, 0, 0, 0, 0, 2
  ],
  bar_p1 smallint not null default 0 check (bar_p1 between 0 and 15),
  bar_p2 smallint not null default 0 check (bar_p2 between 0 and 15),
  borne_off_p1 smallint not null default 0 check (borne_off_p1 between 0 and 15),
  borne_off_p2 smallint not null default 0 check (borne_off_p2 between 0 and 15),
  current_turn_player text not null default 'p1' check (current_turn_player in ('p1', 'p2')),
  current_turn_user_id uuid references public.profiles(id) on delete set null,
  turn_phase text not null default 'rolling' check (turn_phase in ('rolling', 'moving')),
  turn_number integer not null default 1 check (turn_number >= 1),
  dice smallint[] not null default '{}'::smallint[],
  remaining_dice smallint[] not null default '{}'::smallint[],
  opening_p1_die smallint check (opening_p1_die is null or (opening_p1_die between 1 and 6)),
  opening_p2_die smallint check (opening_p2_die is null or (opening_p2_die between 1 and 6)),
  move_count integer not null default 0 check (move_count >= 0),
  last_move_json jsonb,
  last_action_summary text,
  player1_score integer not null default 0 check (player1_score >= 0),
  player2_score integer not null default 0 check (player2_score >= 0),
  winner_id uuid references public.profiles(id) on delete set null,
  win_type text check (win_type is null or win_type in ('normal', 'gammon', 'backgammon')),
  points_awarded smallint not null default 0 check (points_awarded between 0 and 3),
  end_reason text check (
    end_reason is null or end_reason in (
      'borne_off',
      'gammon',
      'backgammon',
      'resignation',
      'timeout',
      'opponent_disconnected'
    )
  ),
  turn_deadline_at timestamptz,
  player1_last_seen_at timestamptz not null default clock_timestamp(),
  player2_last_seen_at timestamptz,
  rematch_requested_by uuid references public.profiles(id) on delete set null,
  rematch_match_id uuid references public.backgammon_matches(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint backgammon_distinct_players check (player2_id is null or player1_id <> player2_id),
  constraint backgammon_points_len_24 check (array_length(points, 1) = 24),
  constraint backgammon_winner_member check (
    winner_id is null or winner_id = player1_id or winner_id = player2_id
  )
);

create index if not exists backgammon_matches_p1_status_idx
  on public.backgammon_matches (player1_id, status, updated_at desc);

create index if not exists backgammon_matches_p2_status_idx
  on public.backgammon_matches (player2_id, status, updated_at desc);

create index if not exists backgammon_matches_open_waiting_idx
  on public.backgammon_matches (mode, status, updated_at desc)
  where mode = 'open' and status = 'waiting' and player2_id is null;

-- 2) SUNUCU DOĞRULAMALI OLAY & HAMLE KAYDI (Yeniden Bağlanma & Çift İstek Koruması)
create table if not exists public.backgammon_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.backgammon_matches(id) on delete cascade,
  seq integer not null check (seq >= 1),
  actor_id uuid references public.profiles(id) on delete set null,
  client_action_id text,
  event_type text not null check (
    event_type in (
      'room_created',
      'player_joined',
      'player_ready',
      'match_started',
      'dice_rolled',
      'move',
      'no_moves',
      'turn_passed',
      'match_finished'
    )
  ),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  constraint backgammon_events_unique_seq unique (match_id, seq)
);

create unique index if not exists backgammon_events_unique_client_action_idx
  on public.backgammon_events (match_id, client_action_id)
  where client_action_id is not null;

create index if not exists backgammon_events_match_seq_idx
  on public.backgammon_events (match_id, seq desc);

-- 3) MAÇ GEÇMİŞİ
create table if not exists public.backgammon_match_history (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.backgammon_matches(id) on delete cascade,
  player1_id uuid not null references public.profiles(id) on delete cascade,
  player2_id uuid not null references public.profiles(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete set null,
  win_type text not null,
  end_reason text not null,
  points_awarded smallint not null default 1 check (points_awarded between 1 and 3),
  player1_borne_off smallint not null default 0,
  player2_borne_off smallint not null default 0,
  move_count integer not null default 0,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists backgammon_history_p1_idx
  on public.backgammon_match_history (player1_id, played_at desc);

create index if not exists backgammon_history_p2_idx
  on public.backgammon_match_history (player2_id, played_at desc);

-- 4) PROFİL TAVLA İSTATİSTİKLERİ
create table if not exists public.backgammon_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  gammons integer not null default 0 check (gammons >= 0),
  backgammons integer not null default 0 check (backgammons >= 0),
  total_points integer not null default 0 check (total_points >= 0),
  total_matches integer not null default 0 check (total_matches >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default clock_timestamp()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Yalnızca Oda Üyeleri Kendi Maçlarını Okuyabilir
-- ============================================================================
alter table public.backgammon_matches enable row level security;
alter table public.backgammon_events enable row level security;
alter table public.backgammon_match_history enable row level security;
alter table public.backgammon_player_stats enable row level security;

drop policy if exists "backgammon_matches_member_select" on public.backgammon_matches;
create policy "backgammon_matches_member_select"
  on public.backgammon_matches for select to authenticated
  using (player1_id = auth.uid() or player2_id = auth.uid());

drop policy if exists "backgammon_events_member_select" on public.backgammon_events;
create policy "backgammon_events_member_select"
  on public.backgammon_events for select to authenticated
  using (
    exists (
      select 1 from public.backgammon_matches m
      where m.id = match_id
        and (m.player1_id = auth.uid() or m.player2_id = auth.uid())
    )
  );

drop policy if exists "backgammon_history_member_select" on public.backgammon_match_history;
create policy "backgammon_history_member_select"
  on public.backgammon_match_history for select to authenticated
  using (player1_id = auth.uid() or player2_id = auth.uid());

drop policy if exists "backgammon_stats_public_select" on public.backgammon_player_stats;
create policy "backgammon_stats_public_select"
  on public.backgammon_player_stats for select to authenticated
  using (true);

-- ============================================================================
-- YARDIMCI FONKSİYONLAR: ADİL ZAR, ODA KODU VE STANDART TAVLA KURAL MOTORU
-- ============================================================================

-- CSPRNG (gen_random_uuid) ile yansız 1..6 zar üretimi (reddetme örneklemesi)
create or replace function public._bg_random_die()
returns smallint
language plpgsql
volatile
as $$
declare
  v_hex text;
  v_num bigint;
begin
  loop
    v_hex := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_num := (('x' || v_hex)::bit(32)::bigint & 2147483647);
    -- 2147483646 = 357913941 * 6 -> 0..2147483645 arası tam 6'nın katı (sıfır sapma)
    if v_num < 2147483646 then
      return ((v_num % 6) + 1)::smallint;
    end if;
  end loop;
end;
$$;

-- Kısa, okunabilir ve benzersiz 6 karakterlik oda kodu
create or replace function public._bg_generate_room_code()
returns text
language plpgsql
volatile
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_hex text;
  v_i integer;
  v_idx integer;
begin
  loop
    v_code := '';
    v_hex := replace(gen_random_uuid()::text, '-', '');
    for v_i in 0..5 loop
      v_idx := (('x' || substr(v_hex, v_i * 2 + 1, 2))::bit(8)::integer % length(v_alphabet)) + 1;
      v_code := v_code || substr(v_alphabet, v_idx, 1);
    end loop;
    if not exists (select 1 from public.backgammon_matches where room_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

-- Olay kaydı ekleme yardımcısı
create or replace function public._bg_append_event(
  p_match_id uuid,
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
  v_next_seq integer;
begin
  select coalesce(max(seq), 0) + 1 into v_next_seq
  from public.backgammon_events
  where match_id = p_match_id;

  insert into public.backgammon_events (
    match_id, seq, actor_id, client_action_id, event_type, payload, created_at
  )
  values (
    p_match_id, v_next_seq, p_actor_id, nullif(btrim(coalesce(p_client_action_id, '')), ''),
    p_event_type, coalesce(p_payload, '{}'::jsonb), clock_timestamp()
  );
end;
$$;

-- Oyuncunun toplama aşamasında (tüm taşları kendi iç sahasında ve bar boş) olup olmadığı
create or replace function public._bg_can_bear_off(
  p_points integer[],
  p_bar smallint,
  p_player text
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_i integer;
begin
  if p_bar > 0 then
    return false;
  end if;
  if p_player = 'p1' then
    for v_i in 7..24 loop
      if p_points[v_i] > 0 then return false; end if;
    end loop;
    return true;
  else
    for v_i in 1..18 loop
      if p_points[v_i] < 0 then return false; end if;
    end loop;
    return true;
  end if;
end;
$$;

-- Tek zar adımı için kural kontrolü (from: 0=Bar, 1..24=Hane; to: 1..24=Hane, 25=Toplama)
create or replace function public._bg_validate_single_step(
  p_points integer[],
  p_bar smallint,
  p_player text,
  p_from integer,
  p_to integer,
  p_die integer
)
returns text -- 'OK' veya hata kodu
language plpgsql
immutable
as $$
declare
  v_dest integer;
  v_i integer;
begin
  if p_die is null or p_die < 1 or p_die > 6 then
    return 'INVALID_DIE';
  end if;

  -- Bar önceliği
  if p_bar > 0 then
    if p_from <> 0 then
      return 'BAR_PRIORITY';
    end if;
    if p_player = 'p1' then
      v_dest := 25 - p_die;
      if p_to <> v_dest then return 'INVALID_BAR_ENTRY'; end if;
      if p_points[v_dest] < -1 then return 'POINT_BLOCKED'; end if;
      return 'OK';
    else
      v_dest := p_die;
      if p_to <> v_dest then return 'INVALID_BAR_ENTRY'; end if;
      if p_points[v_dest] > 1 then return 'POINT_BLOCKED'; end if;
      return 'OK';
    end if;
  end if;

  if p_from < 1 or p_from > 24 then
    return 'INVALID_SOURCE';
  end if;

  if p_player = 'p1' then
    if p_points[p_from] <= 0 then return 'NO_CHECKER_AT_SOURCE'; end if;
    v_dest := p_from - p_die;
    if v_dest >= 1 then
      if p_to <> v_dest then return 'INVALID_TARGET'; end if;
      if p_points[v_dest] < -1 then return 'POINT_BLOCKED'; end if;
      return 'OK';
    else
      if p_to <> 25 then return 'INVALID_TARGET'; end if;
      if not public._bg_can_bear_off(p_points, 0::smallint, 'p1') then
        return 'CANNOT_BEAR_OFF';
      end if;
      if v_dest = 0 then
        return 'OK';
      end if;
      -- Yüksek zarla toplama: daha yüksek hanede taş olmamalı
      for v_i in (p_from + 1)..6 loop
        if p_points[v_i] > 0 then
          return 'MUST_BEAR_OFF_HIGHEST';
        end if;
      end loop;
      return 'OK';
    end if;
  else
    if p_points[p_from] >= 0 then return 'NO_CHECKER_AT_SOURCE'; end if;
    v_dest := p_from + p_die;
    if v_dest <= 24 then
      if p_to <> v_dest then return 'INVALID_TARGET'; end if;
      if p_points[v_dest] > 1 then return 'POINT_BLOCKED'; end if;
      return 'OK';
    else
      if p_to <> 25 then return 'INVALID_TARGET'; end if;
      if not public._bg_can_bear_off(p_points, 0::smallint, 'p2') then
        return 'CANNOT_BEAR_OFF';
      end if;
      if v_dest = 25 then
        return 'OK';
      end if;
      -- p2 için yüksek haneler 19..(p_from - 1) aralığıdır (24'e en uzak haneler)
      for v_i in 19..(p_from - 1) loop
        if p_points[v_i] < 0 then
          return 'MUST_BEAR_OFF_HIGHEST';
        end if;
      end loop;
      return 'OK';
    end if;
  end if;
end;
$$;

-- Hedef hane hesaplayıcısı (1..24 veya 25=Toplama)
create or replace function public._bg_dest_point(p_from integer, p_die integer, p_player text)
returns integer
language sql
immutable
as $$
  select case
    when p_player = 'p1' then
      case when p_from - p_die >= 1 then p_from - p_die else 25 end
    else
      case when p_from + p_die <= 24 then p_from + p_die else 25 end
  end;
$$;

-- Tek bir zar için en az bir yasal adım olup olmadığını hızlıca denetler
create or replace function public._bg_has_any_step_for_die(
  p_points integer[],
  p_bar smallint,
  p_player text,
  p_die integer
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_from integer;
  v_dest integer;
begin
  if p_bar > 0 then
    v_dest := case when p_player = 'p1' then 25 - p_die else p_die end;
    return public._bg_validate_single_step(p_points, p_bar, p_player, 0, v_dest, p_die) = 'OK';
  end if;

  for v_from in 1..24 loop
    if (p_player = 'p1' and p_points[v_from] > 0) or (p_player = 'p2' and p_points[v_from] < 0) then
      v_dest := public._bg_dest_point(v_from, p_die, p_player);
      if public._bg_validate_single_step(p_points, p_bar, p_player, v_from, v_dest, p_die) = 'OK' then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

-- Doğrulanmış tek adımı uygular
create or replace function public._bg_apply_step_state(
  p_points integer[],
  p_bar_p1 smallint,
  p_bar_p2 smallint,
  p_off_p1 smallint,
  p_off_p2 smallint,
  p_player text,
  p_from integer,
  p_to integer
)
returns table (
  next_points integer[],
  next_bar_p1 smallint,
  next_bar_p2 smallint,
  next_off_p1 smallint,
  next_off_p2 smallint,
  did_hit boolean,
  did_bear_off boolean
)
language plpgsql
immutable
as $$
declare
  v_pts integer[] := p_points;
  v_b1 smallint := p_bar_p1;
  v_b2 smallint := p_bar_p2;
  v_o1 smallint := p_off_p1;
  v_o2 smallint := p_off_p2;
  v_hit boolean := false;
  v_bo boolean := false;
begin
  if p_player = 'p1' then
    if p_from = 0 then
      v_b1 := v_b1 - 1;
    else
      v_pts[p_from] := v_pts[p_from] - 1;
    end if;

    if p_to = 25 then
      v_o1 := v_o1 + 1;
      v_bo := true;
    else
      if v_pts[p_to] = -1 then
        v_pts[p_to] := 1;
        v_b2 := v_b2 + 1;
        v_hit := true;
      else
        v_pts[p_to] := v_pts[p_to] + 1;
      end if;
    end if;
  else
    if p_from = 0 then
      v_b2 := v_b2 - 1;
    else
      v_pts[p_from] := v_pts[p_from] + 1;
    end if;

    if p_to = 25 then
      v_o2 := v_o2 + 1;
      v_bo := true;
    else
      if v_pts[p_to] = 1 then
        v_pts[p_to] := -1;
        v_b1 := v_b1 + 1;
        v_hit := true;
      else
        v_pts[p_to] := v_pts[p_to] - 1;
      end if;
    end if;
  end if;

  return query select v_pts, v_b1, v_b2, v_o1, v_o2, v_hit, v_bo;
end;
$$;

-- Bir diziden belirtilen zar değerinin YALNIZCA bir kopyasını çıkarır
create or replace function public._bg_remove_one_die(p_dice smallint[], p_die smallint)
returns smallint[]
language plpgsql
immutable
as $$
declare
  v_out smallint[] := '{}'::smallint[];
  v_removed boolean := false;
  v_i integer;
begin
  if p_dice is null or array_length(p_dice, 1) is null then
    return v_out;
  end if;
  for v_i in 1..array_length(p_dice, 1) loop
    if not v_removed and p_dice[v_i] = p_die then
      v_removed := true;
    else
      v_out := array_append(v_out, p_dice[v_i]);
    end if;
  end loop;
  return v_out;
end;
$$;

-- Kalan zarlarla bu konumdan oynanabilecek MAKSİMUM zar sayısını hesaplar
-- (15 taşın tamamı toplanırsa tüm kalan zarlar tatmin edilmiş sayılır -> erken çıkış)
create or replace function public._bg_max_dice_playable(
  p_points integer[],
  p_bar_p1 smallint,
  p_bar_p2 smallint,
  p_off_p1 smallint,
  p_off_p2 smallint,
  p_player text,
  p_dice smallint[]
)
returns integer
language plpgsql
immutable
as $$
declare
  v_len integer := coalesce(array_length(p_dice, 1), 0);
  v_my_bar smallint := case when p_player = 'p1' then p_bar_p1 else p_bar_p2 end;
  v_my_off smallint := case when p_player = 'p1' then p_off_p1 else p_off_p2 end;
  v_unique_dice smallint[] := '{}'::smallint[];
  v_d smallint;
  v_best integer := 0;
  v_sub integer;
  v_from integer;
  v_dest integer;
  v_rest smallint[];
  v_st record;
begin
  if v_len = 0 or v_my_off >= 15 then
    return 0;
  end if;

  -- Tek zar kaldıysa O(24) hızlı kontrol
  if v_len = 1 then
    if public._bg_has_any_step_for_die(p_points, v_my_bar, p_player, p_dice[1]) then
      return 1;
    end if;
    return 0;
  end if;

  -- Benzersiz zar değerlerini topla (çift zarda tek değer, farklı zarlarda en fazla 2 değer)
  foreach v_d in array p_dice loop
    if not (v_d = any(v_unique_dice)) then
      v_unique_dice := array_append(v_unique_dice, v_d);
    end if;
  end loop;

  foreach v_d in array v_unique_dice loop
    v_rest := public._bg_remove_one_die(p_dice, v_d);

    if v_my_bar > 0 then
      v_dest := case when p_player = 'p1' then 25 - v_d else v_d end;
      if public._bg_validate_single_step(p_points, v_my_bar, p_player, 0, v_dest, v_d) = 'OK' then
        select * into v_st from public._bg_apply_step_state(
          p_points, p_bar_p1, p_bar_p2, p_off_p1, p_off_p2, p_player, 0, v_dest
        );
        v_sub := 1 + public._bg_max_dice_playable(
          v_st.next_points, v_st.next_bar_p1, v_st.next_bar_p2,
          v_st.next_off_p1, v_st.next_off_p2, p_player, v_rest
        );
        if v_sub > v_best then v_best := v_sub; end if;
        if v_best >= v_len then return v_len; end if;
      end if;
    else
      for v_from in 1..24 loop
        if (p_player = 'p1' and p_points[v_from] > 0) or (p_player = 'p2' and p_points[v_from] < 0) then
          v_dest := public._bg_dest_point(v_from, v_d, p_player);
          if public._bg_validate_single_step(p_points, 0::smallint, p_player, v_from, v_dest, v_d) = 'OK' then
            select * into v_st from public._bg_apply_step_state(
              p_points, p_bar_p1, p_bar_p2, p_off_p1, p_off_p2, p_player, v_from, v_dest
            );
            -- 15. taş toplandıysa oyun biter, maksimum hedefe ulaşılır
            if (p_player = 'p1' and v_st.next_off_p1 >= 15)
              or (p_player = 'p2' and v_st.next_off_p2 >= 15) then
              return v_len;
            end if;
            v_sub := 1 + public._bg_max_dice_playable(
              v_st.next_points, v_st.next_bar_p1, v_st.next_bar_p2,
              v_st.next_off_p1, v_st.next_off_p2, p_player, v_rest
            );
            if v_sub > v_best then v_best := v_sub; end if;
            if v_best >= v_len then return v_len; end if;
          end if;
        end if;
      end loop;
    end if;
  end loop;

  return v_best;
end;
$$;

-- Tam tur kuralları doğrulaması (tek adım + tüm zarları kullanma + büyük zar zorunluluğu)
create or replace function public._bg_validate_full_move(
  p_points integer[],
  p_bar_p1 smallint,
  p_bar_p2 smallint,
  p_off_p1 smallint,
  p_off_p2 smallint,
  p_player text,
  p_dice smallint[],
  p_from integer,
  p_to integer,
  p_die smallint
)
returns text
language plpgsql
immutable
as $$
declare
  v_my_bar smallint := case when p_player = 'p1' then p_bar_p1 else p_bar_p2 end;
  v_step_code text;
  v_len integer := coalesce(array_length(p_dice, 1), 0);
  v_max_before integer;
  v_after_total integer;
  v_rest smallint[];
  v_st record;
  v_hi smallint;
begin
  if v_len = 0 or p_die is null or not (p_die = any(p_dice)) then
    return 'DIE_NOT_AVAILABLE';
  end if;

  v_step_code := public._bg_validate_single_step(p_points, v_my_bar, p_player, p_from, p_to, p_die);
  if v_step_code <> 'OK' then
    return v_step_code;
  end if;

  v_max_before := public._bg_max_dice_playable(
    p_points, p_bar_p1, p_bar_p2, p_off_p1, p_off_p2, p_player, p_dice
  );

  select * into v_st from public._bg_apply_step_state(
    p_points, p_bar_p1, p_bar_p2, p_off_p1, p_off_p2, p_player, p_from, p_to
  );

  -- Bu hamleyle 15 taş tamamlanıyorsa doğrudan geçerlidir
  if (p_player = 'p1' and v_st.next_off_p1 >= 15)
    or (p_player = 'p2' and v_st.next_off_p2 >= 15) then
    return 'OK';
  end if;

  v_rest := public._bg_remove_one_die(p_dice, p_die);
  v_after_total := 1 + public._bg_max_dice_playable(
    v_st.next_points, v_st.next_bar_p1, v_st.next_bar_p2,
    v_st.next_off_p1, v_st.next_off_p2, p_player, v_rest
  );

  if v_after_total < v_max_before then
    return 'MUST_USE_ALL_DICE';
  end if;

  -- İki farklı zardan yalnızca biri oynanabiliyorsa büyük zar zorunludur
  if v_len = 2 and p_dice[1] <> p_dice[2] and v_max_before = 1 then
    v_hi := greatest(p_dice[1], p_dice[2]);
    if p_die < v_hi and public._bg_has_any_step_for_die(p_points, v_my_bar, p_player, v_hi) then
      return 'MUST_USE_HIGHER_DIE';
    end if;
  end if;

  return 'OK';
end;
$$;

-- ============================================================================
-- YARDIMCI: MAÇ BİTİŞİ + MARS/KATMERLİ MARS + GEÇMİŞ + İSTATİSTİK (ATOMİK)
-- ============================================================================
create or replace function public._bg_finalize_match_internal(
  p_match_id uuid,
  p_winner_id uuid,
  p_win_type text,
  p_end_reason text,
  p_points_awarded smallint
)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.backgammon_matches;
  v_loser_id uuid;
  v_dur integer;
  v_pts smallint := greatest(1, least(3, coalesce(p_points_awarded, 1)))::smallint;
  v_new_p1_score integer;
  v_new_p2_score integer;
begin
  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found or v_m.status = 'finished' then
    return v_m;
  end if;

  if p_winner_id <> v_m.player1_id and p_winner_id <> v_m.player2_id then
    raise exception 'INVALID_WINNER';
  end if;

  v_loser_id := case when p_winner_id = v_m.player1_id then v_m.player2_id else v_m.player1_id end;
  v_dur := greatest(0, extract(epoch from (clock_timestamp() - coalesce(v_m.started_at, v_m.created_at)))::integer);
  v_new_p1_score := v_m.player1_score + case when p_winner_id = v_m.player1_id then v_pts else 0 end;
  v_new_p2_score := v_m.player2_score + case when p_winner_id = v_m.player2_id then v_pts else 0 end;

  update public.backgammon_matches
  set
    status = 'finished',
    winner_id = p_winner_id,
    win_type = p_win_type,
    end_reason = p_end_reason,
    points_awarded = v_pts,
    player1_score = v_new_p1_score,
    player2_score = v_new_p2_score,
    remaining_dice = '{}'::smallint[],
    turn_phase = 'rolling',
    version = version + 1,
    finished_at = clock_timestamp(),
    updated_at = clock_timestamp()
  where id = p_match_id
  returning * into v_m;

  insert into public.backgammon_match_history (
    match_id, player1_id, player2_id, winner_id,
    win_type, end_reason, points_awarded,
    player1_borne_off, player2_borne_off,
    move_count, duration_seconds, played_at
  )
  values (
    v_m.id, v_m.player1_id, v_m.player2_id, p_winner_id,
    p_win_type, p_end_reason, v_pts,
    v_m.borne_off_p1, v_m.borne_off_p2,
    v_m.move_count, v_dur, clock_timestamp()
  )
  on conflict (match_id) do nothing;

  -- Kazanan istatistikleri
  insert into public.backgammon_player_stats (
    user_id, wins, losses, gammons, backgammons, total_points,
    total_matches, current_streak, best_streak, updated_at
  )
  values (
    p_winner_id, 1, 0,
    case when p_win_type = 'gammon' then 1 else 0 end,
    case when p_win_type = 'backgammon' then 1 else 0 end,
    v_pts, 1, 1, 1, clock_timestamp()
  )
  on conflict (user_id) do update set
    wins = public.backgammon_player_stats.wins + 1,
    gammons = public.backgammon_player_stats.gammons + case when p_win_type = 'gammon' then 1 else 0 end,
    backgammons = public.backgammon_player_stats.backgammons + case when p_win_type = 'backgammon' then 1 else 0 end,
    total_points = public.backgammon_player_stats.total_points + v_pts,
    total_matches = public.backgammon_player_stats.total_matches + 1,
    current_streak = public.backgammon_player_stats.current_streak + 1,
    best_streak = greatest(
      public.backgammon_player_stats.best_streak,
      public.backgammon_player_stats.current_streak + 1
    ),
    updated_at = clock_timestamp();

  -- Kaybeden istatistikleri
  insert into public.backgammon_player_stats (
    user_id, wins, losses, gammons, backgammons, total_points,
    total_matches, current_streak, best_streak, updated_at
  )
  values (v_loser_id, 0, 1, 0, 0, 0, 1, 0, 0, clock_timestamp())
  on conflict (user_id) do update set
    losses = public.backgammon_player_stats.losses + 1,
    total_matches = public.backgammon_player_stats.total_matches + 1,
    current_streak = 0,
    updated_at = clock_timestamp();

  perform public._bg_append_event(
    p_match_id,
    p_winner_id,
    'match_finished',
    jsonb_build_object(
      'winner_id', p_winner_id,
      'win_type', p_win_type,
      'end_reason', p_end_reason,
      'points_awarded', v_pts
    )
  );

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 1: ARKADAŞA ÖZEL TAVLA ODASI / DAVET OLUŞTUR
-- ============================================================================
create or replace function public.backgammon_create_invite(
  p_opponent_id uuid,
  p_conversation_id uuid default null
)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_code text;
  v_m public.backgammon_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_opponent_id is null or p_opponent_id = v_me then
    raise exception 'INVALID_OPPONENT';
  end if;

  -- Aynı iki oyuncu arasındaki eski bekleyen arkadaş davetlerini iptal et
  update public.backgammon_matches
  set status = 'cancelled', version = version + 1, updated_at = clock_timestamp()
  where mode = 'friend'
    and status = 'waiting'
    and (
      (player1_id = v_me and player2_id = p_opponent_id)
      or (player1_id = p_opponent_id and player2_id = v_me)
    );

  v_code := public._bg_generate_room_code();

  insert into public.backgammon_matches (
    room_code, conversation_id, mode, created_by,
    player1_id, player2_id, player1_ready, player2_ready,
    status, current_turn_player, current_turn_user_id,
    last_action_summary, player1_last_seen_at
  )
  values (
    v_code, p_conversation_id, 'friend', v_me,
    v_me, p_opponent_id, false, false,
    'waiting', 'p1', v_me,
    'Özel tavla odası kuruldu. İki oyuncu da hazır olunca oyun başlayacak.',
    clock_timestamp()
  )
  returning * into v_m;

  perform public._bg_append_event(
    v_m.id, v_me, 'room_created',
    jsonb_build_object('mode', 'friend', 'room_code', v_code, 'opponent_id', p_opponent_id)
  );

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 2: AÇIK EŞLEŞMEYE KATIL VEYA YENİ AÇIK ODA KUR
-- ============================================================================
create or replace function public.backgammon_find_or_create_open_match()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_existing public.backgammon_matches;
  v_code text;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  -- 5 dakikadan eski terk edilmiş boş açık odaları kapat
  update public.backgammon_matches
  set status = 'cancelled', version = version + 1, updated_at = v_now
  where mode = 'open'
    and status = 'waiting'
    and player2_id is null
    and player1_last_seen_at < v_now - interval '5 minutes';

  -- Kendi açık bekleyen odan varsa onu döndür
  select * into v_existing
  from public.backgammon_matches
  where mode = 'open'
    and status = 'waiting'
    and player1_id = v_me
    and player2_id is null
  order by created_at desc
  limit 1
  for update;

  if found then
    update public.backgammon_matches
    set player1_last_seen_at = v_now, updated_at = v_now
    where id = v_existing.id
    returning * into v_existing;
    return jsonb_build_object('joined', false, 'match', to_jsonb(v_existing));
  end if;

  -- Başka bir oyuncunun bekleyen açık odasını bul ve kilitle
  select * into v_existing
  from public.backgammon_matches
  where mode = 'open'
    and status = 'waiting'
    and player2_id is null
    and player1_id <> v_me
    and player1_last_seen_at >= v_now - interval '5 minutes'
  order by created_at asc
  limit 1
  for update skip locked;

  if found then
    update public.backgammon_matches
    set
      player2_id = v_me,
      player2_ready = false,
      player2_last_seen_at = v_now,
      version = version + 1,
      last_action_summary = 'Rakip odaya katıldı! Başlamak için iki oyuncu da Hazır demeli.',
      updated_at = v_now
    where id = v_existing.id
    returning * into v_existing;

    perform public._bg_append_event(
      v_existing.id, v_me, 'player_joined',
      jsonb_build_object('player2_id', v_me, 'via', 'open_matchmaking')
    );

    return jsonb_build_object('joined', true, 'match', to_jsonb(v_existing));
  end if;

  -- Uygun açık oda yoksa yeni açık oda kur
  v_code := public._bg_generate_room_code();

  insert into public.backgammon_matches (
    room_code, mode, created_by,
    player1_id, player2_id, player1_ready, player2_ready,
    status, current_turn_player, current_turn_user_id,
    last_action_summary, player1_last_seen_at
  )
  values (
    v_code, 'open', v_me,
    v_me, null, false, false,
    'waiting', 'p1', v_me,
    'Açık tavla odası kuruldu. Rakip aranıyor...',
    v_now
  )
  returning * into v_existing;

  perform public._bg_append_event(
    v_existing.id, v_me, 'room_created',
    jsonb_build_object('mode', 'open', 'room_code', v_code)
  );

  return jsonb_build_object('joined', false, 'match', to_jsonb(v_existing));
end;
$$;

-- ============================================================================
-- RPC 3: AÇIK BEKLEYEN ODALARI LİSTELE (Yalnızca minimal lobi bilgisi)
-- ============================================================================
create or replace function public.backgammon_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  player1_id uuid,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select m.id, m.room_code, m.player1_id, m.created_at
  from public.backgammon_matches m
  where auth.uid() is not null
    and m.mode = 'open'
    and m.status = 'waiting'
    and m.player2_id is null
    and m.player1_id <> auth.uid()
    and m.player1_last_seen_at >= clock_timestamp() - interval '5 minutes'
  order by m.created_at desc
  limit greatest(1, least(25, coalesce(p_limit, 12)));
$$;

-- ============================================================================
-- RPC 4: ODA KODU VEYA PAYLAŞILAN BAĞLANTI İLE ODAYA KATIL
-- ============================================================================
create or replace function public.backgammon_join_room(
  p_match_id uuid default null,
  p_room_code text default null
)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_m public.backgammon_matches;
  v_clean_code text := upper(btrim(coalesce(p_room_code, '')));
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  if p_match_id is not null then
    select * into v_m from public.backgammon_matches where id = p_match_id for update;
  elsif v_clean_code <> '' then
    select * into v_m from public.backgammon_matches where room_code = v_clean_code for update;
  else
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  -- Kullanıcı zaten bu odanın oyuncusuysa doğrudan odayı döndür (yeniden bağlanma!)
  if v_m.player1_id = v_me or v_m.player2_id = v_me then
    update public.backgammon_matches
    set
      player1_last_seen_at = case when player1_id = v_me then clock_timestamp() else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then clock_timestamp() else player2_last_seen_at end
    where id = v_m.id
    returning * into v_m;
    return v_m;
  end if;

  -- Başka birinin dolu veya başlamış odasına izinsiz erişim yasak
  if v_m.status <> 'waiting' or v_m.player2_id is not null then
    raise exception 'ROOM_FULL_OR_CLOSED';
  end if;

  update public.backgammon_matches
  set
    player2_id = v_me,
    player2_ready = false,
    player2_last_seen_at = clock_timestamp(),
    version = version + 1,
    last_action_summary = 'Rakip odaya katıldı! İki oyuncu da Hazır dediğinde oyun başlar.',
    updated_at = clock_timestamp()
  where id = v_m.id
  returning * into v_m;

  perform public._bg_append_event(
    v_m.id, v_me, 'player_joined',
    jsonb_build_object('player2_id', v_me, 'via', 'room_link')
  );

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 5: DAVETİ KABUL / REDDET
-- ============================================================================
create or replace function public.backgammon_respond_invite(
  p_match_id uuid,
  p_action text
)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_m public.backgammon_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'decline', 'cancel') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;

  if p_action = 'cancel' then
    if v_m.created_by <> v_me then raise exception 'FORBIDDEN'; end if;
    if v_m.status <> 'waiting' then return v_m; end if;
    update public.backgammon_matches
    set status = 'cancelled', version = version + 1, updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_m;
    return v_m;
  end if;

  if v_m.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_m.status <> 'waiting' then
    if p_action = 'accept' and v_m.status = 'active' then return v_m; end if;
    raise exception 'INVITE_NOT_PENDING';
  end if;

  if p_action = 'decline' then
    update public.backgammon_matches
    set status = 'declined', version = version + 1, updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_m;
    return v_m;
  end if;

  -- Daveti kabul et: bekleme odasına girer ve çevrimiçi görünür
  update public.backgammon_matches
  set
    player2_last_seen_at = clock_timestamp(),
    version = version + 1,
    last_action_summary = 'Davet kabul edildi! İki oyuncu da Hazır dediğinde oyun başlar.',
    updated_at = clock_timestamp()
  where id = p_match_id
  returning * into v_m;

  perform public._bg_append_event(
    p_match_id, v_me, 'player_joined',
    jsonb_build_object('player2_id', v_me, 'via', 'friend_invite')
  );

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 6: HAZIR DURUMUNU GÜNCELLE (İKİ OYUNCU HAZIR OLUNCA OYUN BAŞLAR!)
-- ============================================================================
create or replace function public.backgammon_set_ready(
  p_match_id uuid,
  p_ready boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.backgammon_matches;
  v_p1_ready boolean;
  v_p2_ready boolean;
  v_d1 smallint;
  v_d2 smallint;
  v_first_player text;
  v_first_user uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.player1_id <> v_me and v_m.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_m.status <> 'waiting' then
    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'started', v_m.status = 'active',
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  v_p1_ready := case when v_me = v_m.player1_id then coalesce(p_ready, true) else v_m.player1_ready end;
  v_p2_ready := case when v_me = v_m.player2_id then coalesce(p_ready, true) else v_m.player2_ready end;

  -- İki oyuncu da odaya katılmış ve hazır ise sunucu açılış zarıyla oyunu başlatır
  if v_m.player2_id is not null and v_p1_ready and v_p2_ready then
    loop
      v_d1 := public._bg_random_die();
      v_d2 := public._bg_random_die();
      exit when v_d1 <> v_d2;
    end loop;

    v_first_player := case when v_d1 > v_d2 then 'p1' else 'p2' end;
    v_first_user := case when v_first_player = 'p1' then v_m.player1_id else v_m.player2_id end;

    update public.backgammon_matches
    set
      player1_ready = true,
      player2_ready = true,
      status = 'active',
      current_turn_player = v_first_player,
      current_turn_user_id = v_first_user,
      turn_phase = 'rolling',
      turn_number = 1,
      opening_p1_die = v_d1,
      opening_p2_die = v_d2,
      dice = '{}'::smallint[],
      remaining_dice = '{}'::smallint[],
      started_at = v_now,
      turn_deadline_at = v_now + interval '60 seconds',
      player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
      version = version + 1,
      last_action_summary = format(
        'Oyun başladı! Açılış zarı: Açık %s - Koyu %s. İlk zar atışı %s tarafında.',
        v_d1, v_d2, case when v_first_player = 'p1' then 'Açık taşlar' else 'Koyu taşlar' end
      ),
      updated_at = v_now
    where id = p_match_id
    returning * into v_m;

    perform public._bg_append_event(
      p_match_id, v_me, 'match_started',
      jsonb_build_object(
        'opening_p1_die', v_d1,
        'opening_p2_die', v_d2,
        'first_player', v_first_player,
        'first_user_id', v_first_user
      )
    );

    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'started', true,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  update public.backgammon_matches
  set
    player1_ready = v_p1_ready,
    player2_ready = v_p2_ready,
    player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
    player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
    version = version + 1,
    updated_at = v_now
  where id = p_match_id
  returning * into v_m;

  perform public._bg_append_event(
    p_match_id, v_me, 'player_ready',
    jsonb_build_object('ready', coalesce(p_ready, true))
  );

  return jsonb_build_object(
    'match', to_jsonb(v_m),
    'started', false,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 7: ADİL SUNUCU ZAR ATIMI (Sürüm + Çift İstek + Otomatik Pas Kontrolü)
-- ============================================================================
create or replace function public.backgammon_roll_dice(
  p_match_id uuid,
  p_expected_version integer,
  p_client_action_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.backgammon_matches;
  v_d1 smallint;
  v_d2 smallint;
  v_rem smallint[];
  v_max_playable integer;
  v_next_player text;
  v_next_user uuid;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.status <> 'active' then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if v_m.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_m.turn_phase <> 'rolling' then raise exception 'ALREADY_ROLLED'; end if;

  if v_action_id is not null and exists (
    select 1 from public.backgammon_events
    where match_id = p_match_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;

  if p_expected_version is not null and v_m.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  v_d1 := public._bg_random_die();
  v_d2 := public._bg_random_die();

  if v_d1 = v_d2 then
    v_rem := array[v_d1, v_d1, v_d1, v_d1];
  else
    v_rem := array[v_d1, v_d2];
  end if;

  v_max_playable := public._bg_max_dice_playable(
    v_m.points, v_m.bar_p1, v_m.bar_p2, v_m.borne_off_p1, v_m.borne_off_p2,
    v_m.current_turn_player, v_rem
  );

  -- Geçerli hamle yoksa zar sonucu gösterilir ve sıra otomatik rakibe geçer
  if v_max_playable = 0 then
    v_next_player := case when v_m.current_turn_player = 'p1' then 'p2' else 'p1' end;
    v_next_user := case when v_next_player = 'p1' then v_m.player1_id else v_m.player2_id end;

    update public.backgammon_matches
    set
      dice = array[v_d1, v_d2],
      remaining_dice = '{}'::smallint[],
      current_turn_player = v_next_player,
      current_turn_user_id = v_next_user,
      turn_phase = 'rolling',
      turn_number = turn_number + 1,
      turn_deadline_at = v_now + interval '60 seconds',
      player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
      version = version + 1,
      last_action_summary = format(
        '%s %s-%s attı ancak geçerli hamle yok — sıra rakibe geçti.',
        case when v_m.current_turn_player = 'p1' then 'Açık taşlar' else 'Koyu taşlar' end,
        v_d1, v_d2
      ),
      updated_at = v_now
    where id = p_match_id
    returning * into v_m;

    perform public._bg_append_event(
      p_match_id, v_me, 'no_moves',
      jsonb_build_object('dice', array[v_d1, v_d2], 'reason', 'blocked'),
      v_action_id
    );

    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'auto_passed', true,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  update public.backgammon_matches
  set
    dice = array[v_d1, v_d2],
    remaining_dice = v_rem,
    turn_phase = 'moving',
    turn_deadline_at = v_now + interval '60 seconds',
    player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
    player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
    version = version + 1,
    last_action_summary = format(
      '%s zar attı: %s-%s%s.',
      case when v_m.current_turn_player = 'p1' then 'Açık taşlar' else 'Koyu taşlar' end,
      v_d1, v_d2,
      case when v_d1 = v_d2 then ' (Çift! 4 hamle)' else '' end
    ),
    updated_at = v_now
  where id = p_match_id
  returning * into v_m;

  perform public._bg_append_event(
    p_match_id, v_me, 'dice_rolled',
    jsonb_build_object('dice', array[v_d1, v_d2], 'is_double', v_d1 = v_d2),
    v_action_id
  );

  return jsonb_build_object(
    'match', to_jsonb(v_m),
    'auto_passed', false,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 8: SUNUCU DOĞRULAMALI HAMLE YAPMA (Tam Kural + Kırma + Toplama + Mars)
-- ============================================================================
create or replace function public.backgammon_make_move(
  p_match_id uuid,
  p_from_point integer,
  p_to_point integer,
  p_die_used smallint,
  p_expected_version integer,
  p_client_action_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.backgammon_matches;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
  v_err text;
  v_st record;
  v_rest smallint[];
  v_rem_max integer := 0;
  v_turn_over boolean := false;
  v_auto_passed boolean := false;
  v_next_player text;
  v_next_user uuid;
  v_move_json jsonb;
  v_summary text;
  v_from_label text;
  v_to_label text;
  v_opp_off smallint;
  v_opp_bar smallint;
  v_opp_in_winner_home boolean := false;
  v_i integer;
  v_win_type text;
  v_end_reason text;
  v_win_pts smallint;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.status <> 'active' then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if v_m.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_m.turn_phase <> 'moving' then raise exception 'MUST_ROLL_FIRST'; end if;

  if v_action_id is not null and exists (
    select 1 from public.backgammon_events
    where match_id = p_match_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;

  if p_expected_version is not null and v_m.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  -- Tam sunucu kural kontrolü
  v_err := public._bg_validate_full_move(
    v_m.points, v_m.bar_p1, v_m.bar_p2, v_m.borne_off_p1, v_m.borne_off_p2,
    v_m.current_turn_player, v_m.remaining_dice, p_from_point, p_to_point, p_die_used
  );

  if v_err <> 'OK' then
    raise exception '%', v_err;
  end if;

  select * into v_st from public._bg_apply_step_state(
    v_m.points, v_m.bar_p1, v_m.bar_p2, v_m.borne_off_p1, v_m.borne_off_p2,
    v_m.current_turn_player, p_from_point, p_to_point
  );

  v_rest := public._bg_remove_one_die(v_m.remaining_dice, p_die_used);

  v_from_label := case when p_from_point = 0 then 'Bar' else p_from_point::text end;
  v_to_label := case when p_to_point = 25 then 'Toplama' else p_to_point::text end;
  v_move_json := jsonb_build_object(
    'player', v_m.current_turn_player,
    'from', p_from_point,
    'to', p_to_point,
    'die', p_die_used,
    'hit', v_st.did_hit,
    'borneOff', v_st.did_bear_off,
    'turnNumber', v_m.turn_number,
    'at', v_now
  );

  v_summary := format(
    '%s: %s → %s (Zar %s)%s',
    case when v_m.current_turn_player = 'p1' then 'Açık' else 'Koyu' end,
    v_from_label, v_to_label, p_die_used,
    case
      when v_st.did_hit then ' · Kırıldı!'
      when v_st.did_bear_off then ' · Toplandı'
      else ''
    end
  );

  -- Önce hamle olayını kaydet (client_action_id tekilliği burada mühürlenir)
  perform public._bg_append_event(
    p_match_id, v_me, 'move', v_move_json, v_action_id
  );

  -- 15 taşın tamamı toplandı mı? -> Galibiyet + Mars / Katmerli Mars değerlendirmesi!
  if (v_m.current_turn_player = 'p1' and v_st.next_off_p1 >= 15)
    or (v_m.current_turn_player = 'p2' and v_st.next_off_p2 >= 15) then

    update public.backgammon_matches
    set
      points = v_st.next_points,
      bar_p1 = v_st.next_bar_p1,
      bar_p2 = v_st.next_bar_p2,
      borne_off_p1 = v_st.next_off_p1,
      borne_off_p2 = v_st.next_off_p2,
      remaining_dice = '{}'::smallint[],
      move_count = move_count + 1,
      last_move_json = v_move_json,
      last_action_summary = v_summary,
      player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
      updated_at = v_now
    where id = p_match_id;

    if v_m.current_turn_player = 'p1' then
      v_opp_off := v_st.next_off_p2;
      v_opp_bar := v_st.next_bar_p2;
      for v_i in 1..6 loop
        if v_st.next_points[v_i] < 0 then v_opp_in_winner_home := true; end if;
      end loop;
    else
      v_opp_off := v_st.next_off_p1;
      v_opp_bar := v_st.next_bar_p1;
      for v_i in 19..24 loop
        if v_st.next_points[v_i] > 0 then v_opp_in_winner_home := true; end if;
      end loop;
    end if;

    if v_opp_off > 0 then
      v_win_type := 'normal';
      v_end_reason := 'borne_off';
      v_win_pts := 1;
    elsif v_opp_bar > 0 or v_opp_in_winner_home then
      v_win_type := 'backgammon';
      v_end_reason := 'backgammon';
      v_win_pts := 3;
    else
      v_win_type := 'gammon';
      v_end_reason := 'gammon';
      v_win_pts := 2;
    end if;

    v_m := public._bg_finalize_match_internal(
      p_match_id, v_me, v_win_type, v_end_reason, v_win_pts
    );

    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'hit', v_st.did_hit,
      'borne_off', v_st.did_bear_off,
      'auto_passed', false,
      'finished', true,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  -- Kalan zarlarla hâlâ oynanabilir hamle var mı kontrol et
  if coalesce(array_length(v_rest, 1), 0) = 0 then
    v_turn_over := true;
  else
    v_rem_max := public._bg_max_dice_playable(
      v_st.next_points, v_st.next_bar_p1, v_st.next_bar_p2,
      v_st.next_off_p1, v_st.next_off_p2, v_m.current_turn_player, v_rest
    );
    if v_rem_max = 0 then
      v_turn_over := true;
      v_auto_passed := true;
      v_summary := v_summary || ' · Kalan zar için hamle kalmadı, sıra geçti.';
    end if;
  end if;

  if v_turn_over then
    v_next_player := case when v_m.current_turn_player = 'p1' then 'p2' else 'p1' end;
    v_next_user := case when v_next_player = 'p1' then v_m.player1_id else v_m.player2_id end;

    update public.backgammon_matches
    set
      points = v_st.next_points,
      bar_p1 = v_st.next_bar_p1,
      bar_p2 = v_st.next_bar_p2,
      borne_off_p1 = v_st.next_off_p1,
      borne_off_p2 = v_st.next_off_p2,
      remaining_dice = '{}'::smallint[],
      current_turn_player = v_next_player,
      current_turn_user_id = v_next_user,
      turn_phase = 'rolling',
      turn_number = turn_number + 1,
      turn_deadline_at = v_now + interval '60 seconds',
      move_count = move_count + 1,
      last_move_json = v_move_json,
      last_action_summary = v_summary,
      player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
      version = version + 1,
      updated_at = v_now
    where id = p_match_id
    returning * into v_m;

    if v_auto_passed then
      perform public._bg_append_event(
        p_match_id, v_me, 'turn_passed',
        jsonb_build_object('unused_dice', v_rest)
      );
    end if;
  else
    update public.backgammon_matches
    set
      points = v_st.next_points,
      bar_p1 = v_st.next_bar_p1,
      bar_p2 = v_st.next_bar_p2,
      borne_off_p1 = v_st.next_off_p1,
      borne_off_p2 = v_st.next_off_p2,
      remaining_dice = v_rest,
      move_count = move_count + 1,
      last_move_json = v_move_json,
      last_action_summary = v_summary,
      player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
      player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end,
      version = version + 1,
      updated_at = v_now
    where id = p_match_id
    returning * into v_m;
  end if;

  return jsonb_build_object(
    'match', to_jsonb(v_m),
    'hit', v_st.did_hit,
    'borne_off', v_st.did_bear_off,
    'auto_passed', v_auto_passed,
    'finished', false,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 9: BAĞLANTI NABZI & SUNUCU SAATİ SENKRONU
-- ============================================================================
create or replace function public.backgammon_heartbeat(p_match_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.backgammon_matches
  set
    player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
    player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end
  where id = p_match_id
    and (player1_id = v_me or player2_id = v_me)
    and status in ('waiting', 'active');

  return (extract(epoch from v_now) * 1000)::bigint;
end;
$$;

-- ============================================================================
-- RPC 10: SUNUCU SAATİYLE SIRA ZAMAN AŞIMI KONTROLÜ
-- ============================================================================
create or replace function public.backgammon_claim_timeout(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.backgammon_matches;
  v_winner uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.player1_id <> v_me and v_m.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_m.status <> 'active' or v_m.turn_deadline_at is null then
    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'timed_out', false,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  if v_now < v_m.turn_deadline_at then
    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'timed_out', false,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  v_winner := case
    when v_m.current_turn_user_id = v_m.player1_id then v_m.player2_id
    else v_m.player1_id
  end;

  v_m := public._bg_finalize_match_internal(p_match_id, v_winner, 'normal', 'timeout', 1::smallint);

  return jsonb_build_object(
    'match', to_jsonb(v_m),
    'timed_out', true,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 11: TESLİM OL / ODADAN AYRIL / 45 SN BAĞLANTI KOPMASI HÜKMEN GALİBİYET
-- ============================================================================
create or replace function public.backgammon_resign_or_claim(
  p_match_id uuid,
  p_claim_disconnect boolean default false
)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.backgammon_matches;
  v_opp_seen timestamptz;
  v_winner uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.player1_id <> v_me and v_m.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_m.status = 'waiting' then
    if v_m.mode = 'open' and v_m.player2_id = v_me then
      -- Misafir açık odadan ayrıldıysa oda tekrar rakip bekler
      update public.backgammon_matches
      set
        player2_id = null,
        player2_ready = false,
        player2_last_seen_at = null,
        version = version + 1,
        last_action_summary = 'Rakip odadan ayrıldı. Yeni rakip aranıyor...',
        updated_at = v_now
      where id = p_match_id
      returning * into v_m;
      return v_m;
    end if;

    update public.backgammon_matches
    set status = 'cancelled', version = version + 1, updated_at = v_now
    where id = p_match_id
    returning * into v_m;
    return v_m;
  end if;

  if v_m.status <> 'active' then
    return v_m;
  end if;

  if p_claim_disconnect then
    v_opp_seen := case when v_me = v_m.player1_id then v_m.player2_last_seen_at else v_m.player1_last_seen_at end;
    if v_opp_seen is not null and v_now - v_opp_seen < interval '45 seconds' then
      raise exception 'RECONNECT_WINDOW_ACTIVE';
    end if;
    return public._bg_finalize_match_internal(p_match_id, v_me, 'normal', 'opponent_disconnected', 1::smallint);
  end if;

  v_winner := case when v_me = v_m.player1_id then v_m.player2_id else v_m.player1_id end;
  return public._bg_finalize_match_internal(p_match_id, v_winner, 'normal', 'resignation', 1::smallint);
end;
$$;

-- ============================================================================
-- RPC 12: RÖVANŞ İSTE / KABUL ET (Seri skoru korunur, taş yönleri değişir!)
-- ============================================================================
create or replace function public.backgammon_request_rematch(p_match_id uuid)
returns public.backgammon_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_old public.backgammon_matches;
  v_new public.backgammon_matches;
  v_code text;
  v_d1 smallint;
  v_d2 smallint;
  v_first_player text;
  v_first_user uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_old from public.backgammon_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_old.player1_id <> v_me and v_old.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_old.rematch_match_id is not null then
    select * into v_new from public.backgammon_matches where id = v_old.rematch_match_id;
    return v_new;
  end if;

  if v_old.rematch_requested_by is null or v_old.rematch_requested_by = v_me then
    update public.backgammon_matches
    set rematch_requested_by = v_me, version = version + 1, updated_at = v_now
    where id = p_match_id
    returning * into v_old;
    return v_old;
  end if;

  -- İki oyuncu da rövanşı onayladı: yeni el oluştur ve açılış zarıyla hemen başlat
  v_code := public._bg_generate_room_code();
  loop
    v_d1 := public._bg_random_die();
    v_d2 := public._bg_random_die();
    exit when v_d1 <> v_d2;
  end loop;
  v_first_player := case when v_d1 > v_d2 then 'p1' else 'p2' end;
  v_first_user := case when v_first_player = 'p1' then v_old.player2_id else v_old.player1_id end;

  insert into public.backgammon_matches (
    room_code, conversation_id, mode, created_by,
    player1_id, player2_id, player1_ready, player2_ready,
    status, current_turn_player, current_turn_user_id,
    turn_phase, turn_number, opening_p1_die, opening_p2_die,
    player1_score, player2_score,
    started_at, turn_deadline_at,
    player1_last_seen_at, player2_last_seen_at,
    last_action_summary
  )
  values (
    v_code, v_old.conversation_id, v_old.mode, v_me,
    v_old.player2_id, v_old.player1_id, true, true,
    'active', v_first_player, v_first_user,
    'rolling', 1, v_d1, v_d2,
    v_old.player2_score, v_old.player1_score,
    v_now, v_now + interval '60 seconds',
    v_now, v_now,
    format('Rövanş başladı! Açılış zarı: Açık %s - Koyu %s.', v_d1, v_d2)
  )
  returning * into v_new;

  update public.backgammon_matches
  set rematch_match_id = v_new.id, version = version + 1, updated_at = v_now
  where id = p_match_id;

  perform public._bg_append_event(
    v_new.id, v_me, 'match_started',
    jsonb_build_object(
      'rematch_of', p_match_id,
      'opening_p1_die', v_d1,
      'opening_p2_die', v_d2,
      'first_player', v_first_player
    )
  );

  return v_new;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI, YETKİLER VE ŞEMA ÖNBELLEK YENİLEME
-- ============================================================================
alter table public.backgammon_matches replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.backgammon_matches; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.backgammon_events; exception when duplicate_object then null; end;
  end if;
end $$;

grant select on public.backgammon_matches to authenticated;
grant select on public.backgammon_events to authenticated;
grant select on public.backgammon_match_history to authenticated;
grant select on public.backgammon_player_stats to authenticated;

grant execute on function public.backgammon_create_invite(uuid, uuid) to authenticated;
grant execute on function public.backgammon_find_or_create_open_match() to authenticated;
grant execute on function public.backgammon_list_open_rooms(integer) to authenticated;
grant execute on function public.backgammon_join_room(uuid, text) to authenticated;
grant execute on function public.backgammon_respond_invite(uuid, text) to authenticated;
grant execute on function public.backgammon_set_ready(uuid, boolean) to authenticated;
grant execute on function public.backgammon_roll_dice(uuid, integer, text) to authenticated;
grant execute on function public.backgammon_make_move(uuid, integer, integer, smallint, integer, text) to authenticated;
grant execute on function public.backgammon_heartbeat(uuid) to authenticated;
grant execute on function public.backgammon_claim_timeout(uuid) to authenticated;
grant execute on function public.backgammon_resign_or_claim(uuid, boolean) to authenticated;
grant execute on function public.backgammon_request_rematch(uuid) to authenticated;

notify pgrst, 'reload schema';
