-- ============================================================================
-- REKA 3D SATRANÇ (1v1 CANLI + HIZLI MAÇ + İZLEYİCİ + SUNUCU HAMLE DOĞRULAMA)
-- MIGRATION 065
-- ============================================================================
-- Mevcut Reka tablolarına, gönderilere, hikâyelere, mesajlara, bilardoya veya
-- mevcut RLS politikalarına HİÇBİR değişiklik yapmaz. Tamamen eklemelidir.
--
-- GÜVENLİK & HİLE ÖNLEME:
--   * Her hamle doğrudan PostgreSQL içinde tam satranç kural doğrulayıcısından
--     geçer (taş kuralları, şah engeli, rok, en passant, piyon terfisi,
--     şah mat, pat, 50 hamle, üç konum tekrarı, yetersiz materyal).
--   * İstemci kendi başına FEN, hamle sonucu veya süre belirleyemez.
--   * Zaman kontrolü tamamen sunucudaki clock_timestamp() üzerinden düşülür;
--     cihaz saatine güvenilmez, uygulama arka planda kalsa bile süre kesin işler.
--   * UNIQUE (match_id, client_move_id) ve UNIQUE (match_id, ply) ile çift
--     hamle kaydı engellenir.
-- ============================================================================

-- 1) CANLI SATRANÇ MAÇ ODALARI
create table if not exists public.chess_matches (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete set null,
  white_player_id uuid not null references public.profiles(id) on delete cascade,
  black_player_id uuid not null references public.profiles(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'finished', 'declined', 'cancelled', 'abandoned')),
  mode text not null default 'friend' check (mode in ('friend', 'quick')),
  is_public boolean not null default true,
  time_control_seconds integer not null default 300
    check (time_control_seconds in (0, 60, 180, 300, 600, 900)),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  turn_color text not null default 'w' check (turn_color in ('w', 'b')),
  current_turn_user_id uuid not null references public.profiles(id) on delete cascade,
  move_count integer not null default 0 check (move_count >= 0),
  halfmove_clock integer not null default 0 check (halfmove_clock >= 0),
  white_time_ms integer not null default 300000 check (white_time_ms >= 0),
  black_time_ms integer not null default 300000 check (black_time_ms >= 0),
  turn_started_at timestamptz,
  last_move_from text,
  last_move_to text,
  last_move_san text,
  is_check boolean not null default false,
  draw_offered_by uuid references public.profiles(id) on delete set null,
  winner_id uuid references public.profiles(id) on delete set null,
  end_reason text check (
    end_reason is null or end_reason in (
      'checkmate',
      'timeout',
      'draw_agreement',
      'stalemate',
      'threefold_repetition',
      'fifty_move_rule',
      'insufficient_material',
      'resignation',
      'opponent_disconnected'
    )
  ),
  position_counts jsonb not null default '{"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": 1}'::jsonb,
  white_last_seen_at timestamptz not null default now(),
  black_last_seen_at timestamptz,
  rematch_requested_by uuid references public.profiles(id) on delete set null,
  rematch_match_id uuid references public.chess_matches(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chess_two_distinct_players check (white_player_id <> black_player_id),
  constraint chess_turn_belongs_to_player check (
    current_turn_user_id = white_player_id or current_turn_user_id = black_player_id
  ),
  constraint chess_winner_belongs_to_player check (
    winner_id is null or winner_id = white_player_id or winner_id = black_player_id
  )
);

create index if not exists chess_matches_white_status_idx
  on public.chess_matches (white_player_id, status, updated_at desc);

create index if not exists chess_matches_black_status_idx
  on public.chess_matches (black_player_id, status, updated_at desc);

create index if not exists chess_matches_public_active_idx
  on public.chess_matches (status, is_public, updated_at desc)
  where status = 'active' and is_public = true;

-- 2) SUNUCU DOĞRULAMALI HAMLE GEÇMİŞİ (Tekrar izleme & çift hamle koruması)
create table if not exists public.chess_moves (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.chess_matches(id) on delete cascade,
  ply integer not null check (ply >= 1),
  player_id uuid not null references public.profiles(id) on delete cascade,
  client_move_id text not null check (char_length(btrim(client_move_id)) between 4 and 96),
  from_square text not null check (from_square ~ '^[a-h][1-8]$'),
  to_square text not null check (to_square ~ '^[a-h][1-8]$'),
  piece text not null check (piece in ('p', 'n', 'b', 'r', 'q', 'k')),
  captured_piece text check (captured_piece is null or captured_piece in ('p', 'n', 'b', 'r', 'q', 'k')),
  promotion text check (promotion is null or promotion in ('q', 'r', 'b', 'n')),
  san text not null,
  fen_after text not null,
  is_check boolean not null default false,
  is_checkmate boolean not null default false,
  white_time_ms integer not null default 0,
  black_time_ms integer not null default 0,
  created_at timestamptz not null default now(),
  constraint chess_moves_unique_client_move unique (match_id, client_move_id),
  constraint chess_moves_unique_ply unique (match_id, ply)
);

create index if not exists chess_moves_match_ply_idx
  on public.chess_moves (match_id, ply asc);

-- 3) MAÇ GEÇMİŞİ
create table if not exists public.chess_match_history (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.chess_matches(id) on delete cascade,
  white_player_id uuid not null references public.profiles(id) on delete cascade,
  black_player_id uuid not null references public.profiles(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete set null,
  end_reason text not null,
  move_count integer not null default 0,
  time_control_seconds integer not null default 300,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  final_fen text not null,
  white_elo_delta integer not null default 0,
  black_elo_delta integer not null default 0,
  played_at timestamptz not null default now()
);

create index if not exists chess_history_white_idx
  on public.chess_match_history (white_player_id, played_at desc);

create index if not exists chess_history_black_idx
  on public.chess_match_history (black_player_id, played_at desc);

-- 4) PROFİL SATRANÇ İSTATİSTİKLERİ & ELO PUANI
create table if not exists public.chess_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  total_matches integer not null default 0 check (total_matches >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  elo_rating integer not null default 1200 check (elo_rating between 100 and 3500),
  updated_at timestamptz not null default now()
);

-- 5) HIZLI MAÇ EŞLEŞTİRME KUYRUĞU
create table if not exists public.chess_matchmaking_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  time_control_seconds integer not null check (time_control_seconds in (60, 180, 300, 600, 900)),
  elo_rating integer not null default 1200,
  queued_at timestamptz not null default now()
);

create index if not exists chess_queue_tc_idx
  on public.chess_matchmaking_queue (time_control_seconds, queued_at asc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.chess_matches enable row level security;
alter table public.chess_moves enable row level security;
alter table public.chess_match_history enable row level security;
alter table public.chess_player_stats enable row level security;
alter table public.chess_matchmaking_queue enable row level security;

-- Katılımcılar kendi maçlarını; izleyiciler herkese açık aktif/bitmiş maçları okuyabilir
drop policy if exists "chess_matches_select" on public.chess_matches;
create policy "chess_matches_select"
  on public.chess_matches for select to authenticated
  using (
    white_player_id = auth.uid()
    or black_player_id = auth.uid()
    or (is_public = true and status in ('active', 'finished'))
  );

drop policy if exists "chess_moves_select" on public.chess_moves;
create policy "chess_moves_select"
  on public.chess_moves for select to authenticated
  using (
    exists (
      select 1 from public.chess_matches m
      where m.id = match_id
        and (
          m.white_player_id = auth.uid()
          or m.black_player_id = auth.uid()
          or (m.is_public = true and m.status in ('active', 'finished'))
        )
    )
  );

drop policy if exists "chess_history_select" on public.chess_match_history;
create policy "chess_history_select"
  on public.chess_match_history for select to authenticated
  using (white_player_id = auth.uid() or black_player_id = auth.uid());

drop policy if exists "chess_stats_public_select" on public.chess_player_stats;
create policy "chess_stats_public_select"
  on public.chess_player_stats for select to authenticated
  using (true);

drop policy if exists "chess_queue_own_select" on public.chess_matchmaking_queue;
create policy "chess_queue_own_select"
  on public.chess_matchmaking_queue for select to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- SUNUCU TARAFI SATRANÇ KURAL MOTORU (PL/pgSQL)
-- ============================================================================
create or replace function public._chess_sq_to_idx(p_sq text)
returns integer
language plpgsql
immutable
as $$
declare
  v_col integer;
  v_rank integer;
begin
  if p_sq is null or length(p_sq) <> 2 then return -1; end if;
  v_col := ascii(substr(p_sq, 1, 1)) - 97;
  if v_col < 0 or v_col > 7 then return -1; end if;
  if substr(p_sq, 2, 1) !~ '^[1-8]$' then return -1; end if;
  v_rank := substr(p_sq, 2, 1)::integer;
  return (8 - v_rank) * 8 + v_col + 1;
end;
$$;

create or replace function public._chess_idx_to_sq(p_idx integer)
returns text
language plpgsql
immutable
as $$
declare
  v_z integer := p_idx - 1;
begin
  if p_idx < 1 or p_idx > 64 then return ''; end if;
  return chr(97 + (v_z % 8)) || (8 - (v_z / 8))::text;
end;
$$;

create or replace function public._chess_parse_fen_board(p_fen text)
returns text[]
language plpgsql
immutable
as $$
declare
  v_board text[] := array_fill(''::text, array[64]);
  v_placement text := split_part(btrim(p_fen), ' ', 1);
  v_ranks text[] := string_to_array(v_placement, '/');
  v_r integer;
  v_c integer;
  v_i integer;
  v_ch text;
begin
  for v_r in 0..7 loop
    v_c := 0;
    for v_i in 1..length(v_ranks[v_r + 1]) loop
      v_ch := substr(v_ranks[v_r + 1], v_i, 1);
      if v_ch ~ '^[1-8]$' then
        v_c := v_c + v_ch::integer;
      else
        if v_c < 8 then
          v_board[v_r * 8 + v_c + 1] := v_ch;
          v_c := v_c + 1;
        end if;
      end if;
    end loop;
  end loop;
  return v_board;
end;
$$;

create or replace function public._chess_serialize_board(p_board text[])
returns text
language plpgsql
immutable
as $$
declare
  v_out text := '';
  v_row_str text;
  v_empty integer;
  v_r integer;
  v_c integer;
  v_p text;
begin
  for v_r in 0..7 loop
    v_row_str := '';
    v_empty := 0;
    for v_c in 0..7 loop
      v_p := p_board[v_r * 8 + v_c + 1];
      if v_p is null or v_p = '' then
        v_empty := v_empty + 1;
      else
        if v_empty > 0 then
          v_row_str := v_row_str || v_empty::text;
          v_empty := 0;
        end if;
        v_row_str := v_row_str || v_p;
      end if;
    end loop;
    if v_empty > 0 then
      v_row_str := v_row_str || v_empty::text;
    end if;
    if v_r > 0 then v_out := v_out || '/'; end if;
    v_out := v_out || v_row_str;
  end loop;
  return v_out;
end;
$$;

create or replace function public._chess_piece_color(p_piece text)
returns text
language sql
immutable
as $$
  select case
    when p_piece is null or p_piece = '' then null
    when ascii(p_piece) between 65 and 90 then 'w'
    else 'b'
  end;
$$;

create or replace function public._chess_is_attacked(
  p_board text[],
  p_target_idx integer,
  p_by_color text
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_row integer := (p_target_idx - 1) / 8;
  v_col integer := (p_target_idx - 1) % 8;
  v_pr integer;
  v_r integer;
  v_c integer;
  v_p text;
  v_pawn text := case when p_by_color = 'w' then 'P' else 'p' end;
  v_knight text := case when p_by_color = 'w' then 'N' else 'n' end;
  v_bishop text := case when p_by_color = 'w' then 'B' else 'b' end;
  v_rook text := case when p_by_color = 'w' then 'R' else 'r' end;
  v_queen text := case when p_by_color = 'w' then 'Q' else 'q' end;
  v_king text := case when p_by_color = 'w' then 'K' else 'k' end;
  v_kdr integer[] := array[-2,-2,-1,-1,1,1,2,2];
  v_kdc integer[] := array[-1,1,-2,2,-2,2,-1,1];
  v_odr integer[] := array[-1,1,0,0];
  v_odc integer[] := array[0,0,-1,1];
  v_ddr integer[] := array[-1,-1,1,1];
  v_ddc integer[] := array[-1,1,-1,1];
  v_i integer;
begin
  -- Piyon saldırısı
  v_pr := case when p_by_color = 'w' then v_row + 1 else v_row - 1 end;
  if v_pr between 0 and 7 then
    if v_col - 1 >= 0 and p_board[v_pr * 8 + (v_col - 1) + 1] = v_pawn then return true; end if;
    if v_col + 1 <= 7 and p_board[v_pr * 8 + (v_col + 1) + 1] = v_pawn then return true; end if;
  end if;

  -- At saldırısı
  for v_i in 1..8 loop
    v_r := v_row + v_kdr[v_i];
    v_c := v_col + v_kdc[v_i];
    if v_r between 0 and 7 and v_c between 0 and 7 then
      if p_board[v_r * 8 + v_c + 1] = v_knight then return true; end if;
    end if;
  end loop;

  -- Şah saldırısı
  for v_r in greatest(0, v_row - 1)..least(7, v_row + 1) loop
    for v_c in greatest(0, v_col - 1)..least(7, v_col + 1) loop
      if not (v_r = v_row and v_c = v_col) then
        if p_board[v_r * 8 + v_c + 1] = v_king then return true; end if;
      end if;
    end loop;
  end loop;

  -- Kale / Vezir düz hatları
  for v_i in 1..4 loop
    v_r := v_row + v_odr[v_i];
    v_c := v_col + v_odc[v_i];
    while v_r between 0 and 7 and v_c between 0 and 7 loop
      v_p := p_board[v_r * 8 + v_c + 1];
      if v_p <> '' then
        if v_p = v_rook or v_p = v_queen then return true; end if;
        exit;
      end if;
      v_r := v_r + v_odr[v_i];
      v_c := v_c + v_odc[v_i];
    end loop;
  end loop;

  -- Fil / Vezir çapraz hatları
  for v_i in 1..4 loop
    v_r := v_row + v_ddr[v_i];
    v_c := v_col + v_ddc[v_i];
    while v_r between 0 and 7 and v_c between 0 and 7 loop
      v_p := p_board[v_r * 8 + v_c + 1];
      if v_p <> '' then
        if v_p = v_bishop or v_p = v_queen then return true; end if;
        exit;
      end if;
      v_r := v_r + v_ddr[v_i];
      v_c := v_c + v_ddc[v_i];
    end loop;
  end loop;

  return false;
end;
$$;

create or replace function public._chess_king_in_check(p_board text[], p_color text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_king text := case when p_color = 'w' then 'K' else 'k' end;
  v_enemy text := case when p_color = 'w' then 'b' else 'w' end;
  v_i integer;
begin
  for v_i in 1..64 loop
    if p_board[v_i] = v_king then
      return public._chess_is_attacked(p_board, v_i, v_enemy);
    end if;
  end loop;
  return false;
end;
$$;

create or replace function public._chess_is_insufficient_material(p_board text[])
returns boolean
language plpgsql
immutable
as $$
declare
  v_i integer;
  v_p text;
  v_lower text;
  v_minor_count integer := 0;
  v_b_count integer := 0;
  v_b1_color text;
  v_b1_sq integer;
  v_b2_color text;
  v_b2_sq integer;
begin
  for v_i in 1..64 loop
    v_p := p_board[v_i];
    if v_p = '' then continue; end if;
    v_lower := lower(v_p);
    if v_lower = 'k' then continue; end if;
    if v_lower in ('p', 'r', 'q') then return false; end if;
    v_minor_count := v_minor_count + 1;
    if v_lower = 'b' then
      v_b_count := v_b_count + 1;
      if v_b_count = 1 then
        v_b1_color := public._chess_piece_color(v_p);
        v_b1_sq := (((v_i - 1) / 8) + ((v_i - 1) % 8)) % 2;
      elsif v_b_count = 2 then
        v_b2_color := public._chess_piece_color(v_p);
        v_b2_sq := (((v_i - 1) / 8) + ((v_i - 1) % 8)) % 2;
      end if;
    end if;
  end loop;
  if v_minor_count <= 1 then return true; end if;
  if v_minor_count = 2 and v_b_count = 2 and v_b1_color <> v_b2_color and v_b1_sq = v_b2_sq then
    return true;
  end if;
  return false;
end;
$$;

-- Tek hamleyi tam satranç kurallarıyla doğrular ve uygular (validasyon çekirdeği)
create or replace function public._chess_try_apply_move(
  p_fen text,
  p_from_sq text,
  p_to_sq text,
  p_promo text default null
)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_parts text[] := string_to_array(btrim(p_fen), ' ');
  v_board text[] := public._chess_parse_fen_board(p_fen);
  v_turn text := v_parts[2];
  v_enemy text := case when v_parts[2] = 'w' then 'b' else 'w' end;
  v_castling text := coalesce(v_parts[3], '-');
  v_ep_sq text := case when coalesce(v_parts[4], '-') = '-' then null else v_parts[4] end;
  v_halfmove integer := coalesce(nullif(v_parts[5], '')::integer, 0);
  v_fullmove integer := coalesce(nullif(v_parts[6], '')::integer, 1);

  v_from_idx integer := public._chess_sq_to_idx(p_from_sq);
  v_to_idx integer := public._chess_sq_to_idx(p_to_sq);
  v_fr integer;
  v_fc integer;
  v_tr integer;
  v_tc integer;
  v_dr integer;
  v_dc integer;
  v_piece text;
  v_type text;
  v_target text;
  v_captured text := null;
  v_is_ep boolean := false;
  v_is_castle_k boolean := false;
  v_is_castle_q boolean := false;
  v_dir integer;
  v_step_r integer;
  v_step_c integer;
  v_r integer;
  v_c integer;
  v_home_row integer;
  v_chosen_promo text := null;
  v_final_piece text;
  v_new_castling text;
  v_new_ep text := '-';
  v_new_half integer;
  v_new_full integer;
  v_new_fen text;
  v_san text;
begin
  if v_from_idx < 1 or v_to_idx < 1 or v_from_idx = v_to_idx then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SQUARE');
  end if;

  v_piece := v_board[v_from_idx];
  if v_piece = '' or public._chess_piece_color(v_piece) <> v_turn then
    return jsonb_build_object('ok', false, 'error', 'NOT_YOUR_PIECE');
  end if;

  v_target := v_board[v_to_idx];
  if v_target <> '' and public._chess_piece_color(v_target) = v_turn then
    return jsonb_build_object('ok', false, 'error', 'OWN_PIECE_OCCUPIED');
  end if;

  v_type := lower(v_piece);
  v_fr := (v_from_idx - 1) / 8;
  v_fc := (v_from_idx - 1) % 8;
  v_tr := (v_to_idx - 1) / 8;
  v_tc := (v_to_idx - 1) % 8;
  v_dr := v_tr - v_fr;
  v_dc := v_tc - v_fc;

  if v_target <> '' then
    v_captured := lower(v_target);
  end if;

  -- Taş türüne göre geometri ve yol kontrolü
  if v_type = 'p' then
    v_dir := case when v_turn = 'w' then -1 else 1 end;
    if v_dc = 0 and v_dr = v_dir and v_target = '' then
      null; -- 1 kare ileri
    elsif v_dc = 0 and v_dr = v_dir * 2 and v_target = ''
      and ((v_turn = 'w' and v_fr = 6) or (v_turn = 'b' and v_fr = 1))
      and v_board[(v_fr + v_dir) * 8 + v_fc + 1] = '' then
      v_new_ep := public._chess_idx_to_sq((v_fr + v_dir) * 8 + v_fc + 1);
    elsif abs(v_dc) = 1 and v_dr = v_dir then
      if v_target <> '' then
        null; -- normal çapraz yeme
      elsif v_ep_sq is not null and p_to_sq = v_ep_sq then
        -- En passant
        if v_board[v_fr * 8 + v_tc + 1] <> (case when v_enemy = 'w' then 'P' else 'p' end) then
          return jsonb_build_object('ok', false, 'error', 'ILLEGAL_EP');
        end if;
        v_is_ep := true;
        v_captured := 'p';
      else
        return jsonb_build_object('ok', false, 'error', 'ILLEGAL_PAWN_MOVE');
      end if;
    else
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_PAWN_MOVE');
    end if;

    -- Piyon terfisi
    if (v_turn = 'w' and v_tr = 0) or (v_turn = 'b' and v_tr = 7) then
      v_chosen_promo := lower(coalesce(nullif(p_promo, ''), 'q'));
      if v_chosen_promo not in ('q', 'r', 'b', 'n') then
        return jsonb_build_object('ok', false, 'error', 'INVALID_PROMOTION');
      end if;
    end if;

  elsif v_type = 'n' then
    if not ((abs(v_dr) = 2 and abs(v_dc) = 1) or (abs(v_dr) = 1 and abs(v_dc) = 2)) then
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_KNIGHT_MOVE');
    end if;

  elsif v_type in ('b', 'r', 'q') then
    if v_type = 'b' and abs(v_dr) <> abs(v_dc) then
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_BISHOP_MOVE');
    end if;
    if v_type = 'r' and v_dr <> 0 and v_dc <> 0 then
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_ROOK_MOVE');
    end if;
    if v_type = 'q' and v_dr <> 0 and v_dc <> 0 and abs(v_dr) <> abs(v_dc) then
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_QUEEN_MOVE');
    end if;

    v_step_r := case when v_dr > 0 then 1 when v_dr < 0 then -1 else 0 end;
    v_step_c := case when v_dc > 0 then 1 when v_dc < 0 then -1 else 0 end;
    v_r := v_fr + v_step_r;
    v_c := v_fc + v_step_c;
    while not (v_r = v_tr and v_c = v_tc) loop
      if v_board[v_r * 8 + v_c + 1] <> '' then
        return jsonb_build_object('ok', false, 'error', 'PATH_BLOCKED');
      end if;
      v_r := v_r + v_step_r;
      v_c := v_c + v_step_c;
    end loop;

  elsif v_type = 'k' then
    if abs(v_dr) <= 1 and abs(v_dc) <= 1 then
      null; -- normal 1 kare şah
    elsif v_dr = 0 and abs(v_dc) = 2 then
      v_home_row := case when v_turn = 'w' then 7 else 0 end;
      if v_fr <> v_home_row or v_fc <> 4 then
        return jsonb_build_object('ok', false, 'error', 'ILLEGAL_CASTLE');
      end if;
      if public._chess_is_attacked(v_board, v_home_row * 8 + 5, v_enemy) then
        return jsonb_build_object('ok', false, 'error', 'CASTLE_IN_CHECK');
      end if;
      if v_dc = 2 then
        -- Kısa rok (O-O)
        if strpos(v_castling, case when v_turn = 'w' then 'K' else 'k' end) = 0 then
          return jsonb_build_object('ok', false, 'error', 'NO_CASTLE_RIGHT');
        end if;
        if v_board[v_home_row * 8 + 6] <> '' or v_board[v_home_row * 8 + 7] <> '' then
          return jsonb_build_object('ok', false, 'error', 'CASTLE_BLOCKED');
        end if;
        if v_board[v_home_row * 8 + 8] <> (case when v_turn = 'w' then 'R' else 'r' end) then
          return jsonb_build_object('ok', false, 'error', 'NO_ROOK');
        end if;
        if public._chess_is_attacked(v_board, v_home_row * 8 + 6, v_enemy)
          or public._chess_is_attacked(v_board, v_home_row * 8 + 7, v_enemy) then
          return jsonb_build_object('ok', false, 'error', 'CASTLE_THROUGH_CHECK');
        end if;
        v_is_castle_k := true;
      else
        -- Uzun rok (O-O-O)
        if strpos(v_castling, case when v_turn = 'w' then 'Q' else 'q' end) = 0 then
          return jsonb_build_object('ok', false, 'error', 'NO_CASTLE_RIGHT');
        end if;
        if v_board[v_home_row * 8 + 2] <> '' or v_board[v_home_row * 8 + 3] <> '' or v_board[v_home_row * 8 + 4] <> '' then
          return jsonb_build_object('ok', false, 'error', 'CASTLE_BLOCKED');
        end if;
        if v_board[v_home_row * 8 + 1] <> (case when v_turn = 'w' then 'R' else 'r' end) then
          return jsonb_build_object('ok', false, 'error', 'NO_ROOK');
        end if;
        if public._chess_is_attacked(v_board, v_home_row * 8 + 4, v_enemy)
          or public._chess_is_attacked(v_board, v_home_row * 8 + 3, v_enemy) then
          return jsonb_build_object('ok', false, 'error', 'CASTLE_THROUGH_CHECK');
        end if;
        v_is_castle_q := true;
      end if;
    else
      return jsonb_build_object('ok', false, 'error', 'ILLEGAL_KING_MOVE');
    end if;
  end if;

  -- Tahtayı güncelle
  v_board[v_from_idx] := '';
  if v_is_ep then
    v_board[v_fr * 8 + v_tc + 1] := '';
  end if;
  if v_is_castle_k then
    v_home_row := case when v_turn = 'w' then 7 else 0 end;
    v_board[v_home_row * 8 + 8] := '';
    v_board[v_home_row * 8 + 6] := case when v_turn = 'w' then 'R' else 'r' end;
  elsif v_is_castle_q then
    v_home_row := case when v_turn = 'w' then 7 else 0 end;
    v_board[v_home_row * 8 + 1] := '';
    v_board[v_home_row * 8 + 4] := case when v_turn = 'w' then 'R' else 'r' end;
  end if;

  if v_chosen_promo is not null then
    v_final_piece := case when v_turn = 'w' then upper(v_chosen_promo) else v_chosen_promo end;
  else
    v_final_piece := v_piece;
  end if;
  v_board[v_to_idx] := v_final_piece;

  -- Kendi şahı tehdit altında kalıyorsa hamle YASAK!
  if public._chess_king_in_check(v_board, v_turn) then
    return jsonb_build_object('ok', false, 'error', 'LEAVES_KING_IN_CHECK');
  end if;

  -- Rok haklarını güncelle
  v_new_castling := v_castling;
  if v_type = 'k' then
    if v_turn = 'w' then
      v_new_castling := replace(replace(v_new_castling, 'K', ''), 'Q', '');
    else
      v_new_castling := replace(replace(v_new_castling, 'k', ''), 'q', '');
    end if;
  end if;
  if p_from_sq = 'a1' or p_to_sq = 'a1' then v_new_castling := replace(v_new_castling, 'Q', ''); end if;
  if p_from_sq = 'h1' or p_to_sq = 'h1' then v_new_castling := replace(v_new_castling, 'K', ''); end if;
  if p_from_sq = 'a8' or p_to_sq = 'a8' then v_new_castling := replace(v_new_castling, 'q', ''); end if;
  if p_from_sq = 'h8' or p_to_sq = 'h8' then v_new_castling := replace(v_new_castling, 'k', ''); end if;
  v_new_castling := replace(v_new_castling, '-', '');
  if v_new_castling = '' then v_new_castling := '-'; end if;

  v_new_half := case when v_type = 'p' or v_captured is not null then 0 else v_halfmove + 1 end;
  v_new_full := case when v_turn = 'b' then v_fullmove + 1 else v_fullmove end;
  v_new_fen := public._chess_serialize_board(v_board) || ' ' || v_enemy || ' ' || v_new_castling || ' ' || v_new_ep || ' ' || v_new_half::text || ' ' || v_new_full::text;

  -- Temel SAN notasyonu
  if v_is_castle_k then
    v_san := 'O-O';
  elsif v_is_castle_q then
    v_san := 'O-O-O';
  else
    v_san := (case when v_type = 'p' then (case when v_captured is not null then substr(p_from_sq, 1, 1) else '' end) else upper(v_type) end)
      || (case when v_captured is not null then 'x' else '' end)
      || p_to_sq
      || (case when v_chosen_promo is not null then '=' || upper(v_chosen_promo) else '' end);
  end if;

  return jsonb_build_object(
    'ok', true,
    'fen', v_new_fen,
    'position_key', public._chess_serialize_board(v_board) || ' ' || v_enemy || ' ' || v_new_castling || ' ' || v_new_ep,
    'piece', v_type,
    'captured', v_captured,
    'promotion', v_chosen_promo,
    'san', v_san,
    'halfmove', v_new_half,
    'opp_in_check', public._chess_king_in_check(v_board, v_enemy),
    'insufficient', public._chess_is_insufficient_material(v_board)
  );
end;
$$;

-- Sıradaki oyuncunun herhangi bir yasal hamlesi kalıp kalmadığını kontrol eder (Şah Mat / Pat tespiti)
create or replace function public._chess_has_any_legal_move(p_fen text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_parts text[] := string_to_array(btrim(p_fen), ' ');
  v_turn text := v_parts[2];
  v_board text[] := public._chess_parse_fen_board(p_fen);
  v_i integer;
  v_p text;
  v_t text;
  v_fr integer;
  v_fc integer;
  v_from_sq text;
  v_to_sq text;
  v_dir integer;
  v_r integer;
  v_c integer;
  v_k integer;
  v_res jsonb;
  v_kdr integer[] := array[-2,-2,-1,-1,1,1,2,2];
  v_kdc integer[] := array[-1,1,-2,2,-2,2,-1,1];
  v_dirs_r integer[] := array[-1,1,0,0,-1,-1,1,1];
  v_dirs_c integer[] := array[0,0,-1,1,-1,1,-1,1];
  v_d_start integer;
  v_d_end integer;
begin
  for v_i in 1..64 loop
    v_p := v_board[v_i];
    if v_p = '' or public._chess_piece_color(v_p) <> v_turn then continue; end if;
    v_t := lower(v_p);
    v_fr := (v_i - 1) / 8;
    v_fc := (v_i - 1) % 8;
    v_from_sq := public._chess_idx_to_sq(v_i);

    if v_t = 'p' then
      v_dir := case when v_turn = 'w' then -1 else 1 end;
      -- 1 ileri, 2 ileri, sol/sağ çapraz
      for v_k in -1..1 loop
        v_r := v_fr + v_dir;
        v_c := v_fc + v_k;
        if v_r between 0 and 7 and v_c between 0 and 7 then
          v_to_sq := public._chess_idx_to_sq(v_r * 8 + v_c + 1);
          v_res := public._chess_try_apply_move(p_fen, v_from_sq, v_to_sq, 'q');
          if (v_res->>'ok')::boolean then return true; end if;
        end if;
      end loop;
      v_r := v_fr + v_dir * 2;
      if v_r between 0 and 7 then
        v_to_sq := public._chess_idx_to_sq(v_r * 8 + v_fc + 1);
        v_res := public._chess_try_apply_move(p_fen, v_from_sq, v_to_sq, null);
        if (v_res->>'ok')::boolean then return true; end if;
      end if;

    elsif v_t = 'n' then
      for v_k in 1..8 loop
        v_r := v_fr + v_kdr[v_k];
        v_c := v_fc + v_kdc[v_k];
        if v_r between 0 and 7 and v_c between 0 and 7 then
          v_to_sq := public._chess_idx_to_sq(v_r * 8 + v_c + 1);
          v_res := public._chess_try_apply_move(p_fen, v_from_sq, v_to_sq, null);
          if (v_res->>'ok')::boolean then return true; end if;
        end if;
      end loop;

    elsif v_t = 'k' then
      for v_r in greatest(0, v_fr - 1)..least(7, v_fr + 1) loop
        for v_c in greatest(0, v_fc - 1)..least(7, v_fc + 1) loop
          if not (v_r = v_fr and v_c = v_fc) then
            v_to_sq := public._chess_idx_to_sq(v_r * 8 + v_c + 1);
            v_res := public._chess_try_apply_move(p_fen, v_from_sq, v_to_sq, null);
            if (v_res->>'ok')::boolean then return true; end if;
          end if;
        end loop;
      end loop;

    elsif v_t in ('r', 'b', 'q') then
      v_d_start := case when v_t = 'b' then 5 else 1 end;
      v_d_end := case when v_t = 'r' then 4 else 8 end;
      for v_k in v_d_start..v_d_end loop
        v_r := v_fr + v_dirs_r[v_k];
        v_c := v_fc + v_dirs_c[v_k];
        while v_r between 0 and 7 and v_c between 0 and 7 loop
          v_to_sq := public._chess_idx_to_sq(v_r * 8 + v_c + 1);
          v_res := public._chess_try_apply_move(p_fen, v_from_sq, v_to_sq, null);
          if (v_res->>'ok')::boolean then return true; end if;
          if v_board[v_r * 8 + v_c + 1] <> '' then exit; end if;
          v_r := v_r + v_dirs_r[v_k];
          v_c := v_c + v_dirs_c[v_k];
        end loop;
      end loop;
    end if;
  end loop;
  return false;
end;
$$;

-- ============================================================================
-- YARDIMCI: MAÇ BİTİŞİ + GEÇMİŞ + İSTATİSTİK + ELO (K=32) GÜNCELLEMESİ
-- ============================================================================
create or replace function public._chess_finalize_match_internal(
  p_match_id uuid,
  p_winner_id uuid,
  p_end_reason text
)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.chess_matches;
  v_w_elo integer;
  v_b_elo integer;
  v_exp_w double precision;
  v_score_w double precision;
  v_delta_w integer;
  v_delta_b integer;
  v_dur integer;
begin
  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found or v_m.status = 'finished' then
    return v_m;
  end if;

  -- İstatistik satırlarını hazırla
  insert into public.chess_player_stats (user_id) values (v_m.white_player_id) on conflict do nothing;
  insert into public.chess_player_stats (user_id) values (v_m.black_player_id) on conflict do nothing;

  select elo_rating into v_w_elo from public.chess_player_stats where user_id = v_m.white_player_id;
  select elo_rating into v_b_elo from public.chess_player_stats where user_id = v_m.black_player_id;

  v_exp_w := 1.0 / (1.0 + power(10.0, (v_b_elo - v_w_elo)::double precision / 400.0));
  if p_winner_id is null then
    v_score_w := 0.5;
  elsif p_winner_id = v_m.white_player_id then
    v_score_w := 1.0;
  else
    v_score_w := 0.0;
  end if;

  v_delta_w := round(32.0 * (v_score_w - v_exp_w))::integer;
  v_delta_b := -v_delta_w;
  v_dur := greatest(0, extract(epoch from (clock_timestamp() - coalesce(v_m.started_at, v_m.created_at)))::integer);

  update public.chess_matches
  set
    status = 'finished',
    winner_id = p_winner_id,
    end_reason = p_end_reason,
    draw_offered_by = null,
    finished_at = clock_timestamp(),
    updated_at = clock_timestamp()
  where id = p_match_id
  returning * into v_m;

  insert into public.chess_match_history (
    match_id, white_player_id, black_player_id, winner_id,
    end_reason, move_count, time_control_seconds, duration_seconds,
    final_fen, white_elo_delta, black_elo_delta, played_at
  )
  values (
    v_m.id, v_m.white_player_id, v_m.black_player_id, p_winner_id,
    p_end_reason, v_m.move_count, v_m.time_control_seconds, v_dur,
    v_m.fen, v_delta_w, v_delta_b, clock_timestamp()
  )
  on conflict (match_id) do nothing;

  -- Beyaz istatistik güncelle
  update public.chess_player_stats
  set
    wins = wins + case when p_winner_id = v_m.white_player_id then 1 else 0 end,
    losses = losses + case when p_winner_id = v_m.black_player_id then 1 else 0 end,
    draws = draws + case when p_winner_id is null then 1 else 0 end,
    total_matches = total_matches + 1,
    current_streak = case when p_winner_id = v_m.white_player_id then current_streak + 1 else 0 end,
    best_streak = case
      when p_winner_id = v_m.white_player_id then greatest(best_streak, current_streak + 1)
      else best_streak
    end,
    elo_rating = greatest(100, least(3500, elo_rating + v_delta_w)),
    updated_at = clock_timestamp()
  where user_id = v_m.white_player_id;

  -- Siyah istatistik güncelle
  update public.chess_player_stats
  set
    wins = wins + case when p_winner_id = v_m.black_player_id then 1 else 0 end,
    losses = losses + case when p_winner_id = v_m.white_player_id then 1 else 0 end,
    draws = draws + case when p_winner_id is null then 1 else 0 end,
    total_matches = total_matches + 1,
    current_streak = case when p_winner_id = v_m.black_player_id then current_streak + 1 else 0 end,
    best_streak = case
      when p_winner_id = v_m.black_player_id then greatest(best_streak, current_streak + 1)
      else best_streak
    end,
    elo_rating = greatest(100, least(3500, elo_rating + v_delta_b)),
    updated_at = clock_timestamp()
  where user_id = v_m.black_player_id;

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 1: ARKADAŞA 1v1 SATRANÇ DAVETİ GÖNDER
-- ============================================================================
create or replace function public.chess_create_invite(
  p_opponent_id uuid,
  p_time_control_seconds integer default 300,
  p_conversation_id uuid default null,
  p_is_public boolean default true
)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tc integer := coalesce(p_time_control_seconds, 300);
  v_init_ms integer;
  v_match public.chess_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_opponent_id is null or p_opponent_id = v_me then
    raise exception 'INVALID_OPPONENT';
  end if;
  if v_tc not in (0, 60, 180, 300, 600, 900) then
    raise exception 'INVALID_TIME_CONTROL';
  end if;

  v_init_ms := case when v_tc = 0 then 0 else v_tc * 1000 end;

  update public.chess_matches
  set status = 'cancelled', updated_at = clock_timestamp()
  where status = 'pending'
    and (
      (white_player_id = v_me and black_player_id = p_opponent_id)
      or (white_player_id = p_opponent_id and black_player_id = v_me)
    );

  insert into public.chess_matches (
    conversation_id, white_player_id, black_player_id, created_by,
    status, mode, is_public, time_control_seconds,
    current_turn_user_id, white_time_ms, black_time_ms,
    white_last_seen_at
  )
  values (
    p_conversation_id, v_me, p_opponent_id, v_me,
    'pending', 'friend', coalesce(p_is_public, true), v_tc,
    v_me, v_init_ms, v_init_ms,
    clock_timestamp()
  )
  returning * into v_match;

  return v_match;
end;
$$;

-- ============================================================================
-- RPC 2: DAVETİ KABUL / REDDET / İPTAL
-- ============================================================================
create or replace function public.chess_respond_invite(
  p_match_id uuid,
  p_action text
)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_m public.chess_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'decline', 'cancel') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;

  if p_action = 'cancel' then
    if v_m.created_by <> v_me then raise exception 'FORBIDDEN'; end if;
    update public.chess_matches
    set status = 'cancelled', updated_at = clock_timestamp()
    where id = p_match_id and status = 'pending'
    returning * into v_m;
    return v_m;
  end if;

  if v_m.black_player_id <> v_me then
    raise exception 'FORBIDDEN: Bu davete yalnızca davet edilen oyuncu yanıt verebilir.';
  end if;

  if v_m.status <> 'pending' then
    if p_action = 'accept' and v_m.status = 'active' then return v_m; end if;
    raise exception 'INVITE_NOT_PENDING';
  end if;

  if p_action = 'decline' then
    update public.chess_matches
    set status = 'declined', updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_m;
    return v_m;
  end if;

  update public.chess_matches
  set
    status = 'active',
    started_at = clock_timestamp(),
    turn_started_at = clock_timestamp(),
    black_last_seen_at = clock_timestamp(),
    updated_at = clock_timestamp()
  where id = p_match_id
  returning * into v_m;

  return v_m;
end;
$$;

-- ============================================================================
-- RPC 3: HIZLI MAÇ EŞLEŞTİRME (Matchmaking)
-- ============================================================================
create or replace function public.chess_find_or_create_quick_match(
  p_time_control_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_tc integer := case when p_time_control_seconds in (60, 180, 300, 600, 900) then p_time_control_seconds else 300 end;
  v_my_elo integer;
  v_opp record;
  v_match public.chess_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  -- Eski (3 dakikadan eski) kuyruk kayıtlarını temizle
  delete from public.chess_matchmaking_queue
  where queued_at < clock_timestamp() - interval '3 minutes';

  insert into public.chess_player_stats (user_id) values (v_me) on conflict do nothing;
  select elo_rating into v_my_elo from public.chess_player_stats where user_id = v_me;

  -- Aynı süre kontrolünde en yakın Elo'lu bekleyen rakibi bul ve kilitle
  select * into v_opp
  from public.chess_matchmaking_queue
  where time_control_seconds = v_tc
    and user_id <> v_me
  order by abs(elo_rating - v_my_elo) asc, queued_at asc
  limit 1
  for update skip locked;

  if found then
    delete from public.chess_matchmaking_queue where user_id in (v_me, v_opp.user_id);

    insert into public.chess_matches (
      white_player_id, black_player_id, created_by,
      status, mode, is_public, time_control_seconds,
      current_turn_user_id, white_time_ms, black_time_ms,
      started_at, turn_started_at, white_last_seen_at, black_last_seen_at
    )
    values (
      v_opp.user_id, v_me, v_opp.user_id,
      'active', 'quick', true, v_tc,
      v_opp.user_id, v_tc * 1000, v_tc * 1000,
      clock_timestamp(), clock_timestamp(), clock_timestamp(), clock_timestamp()
    )
    returning * into v_match;

    return jsonb_build_object('matched', true, 'match', to_jsonb(v_match));
  end if;

  insert into public.chess_matchmaking_queue (user_id, time_control_seconds, elo_rating, queued_at)
  values (v_me, v_tc, v_my_elo, clock_timestamp())
  on conflict (user_id) do update set
    time_control_seconds = excluded.time_control_seconds,
    elo_rating = excluded.elo_rating,
    queued_at = clock_timestamp();

  return jsonb_build_object('matched', false, 'queued', true, 'time_control_seconds', v_tc);
end;
$$;

create or replace function public.chess_cancel_quick_match()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.chess_matchmaking_queue where user_id = auth.uid();
end;
$$;

-- ============================================================================
-- RPC 4: SUNUCU DOĞRULAMALI HAMLE YAPMA (Sıra + Kural + Sunucu Saati + Mat/Pat)
-- ============================================================================
create or replace function public.chess_make_move(
  p_match_id uuid,
  p_from_square text,
  p_to_square text,
  p_promotion text default null,
  p_client_move_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_m public.chess_matches;
  v_elapsed_ms integer := 0;
  v_w_ms integer;
  v_b_ms integer;
  v_eval jsonb;
  v_new_fen text;
  v_pos_key text;
  v_pos_counts jsonb;
  v_pos_seen integer;
  v_opp_in_check boolean;
  v_opp_has_moves boolean;
  v_is_mate boolean := false;
  v_is_stale boolean := false;
  v_is_insuff boolean := false;
  v_is_50 boolean := false;
  v_is_3fold boolean := false;
  v_next_color text;
  v_next_user uuid;
  v_san text;
  v_ply integer;
  v_move_id text := coalesce(nullif(btrim(p_client_move_id), ''), gen_random_uuid()::text);
  v_move_row public.chess_moves;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.status <> 'active' then raise exception 'MATCH_NOT_ACTIVE'; end if;
  if v_m.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;

  -- Çift hamle kaydı koruması
  if exists (
    select 1 from public.chess_moves
    where match_id = p_match_id and client_move_id = v_move_id
  ) then
    raise exception 'DUPLICATE_MOVE';
  end if;

  -- Sunucu saati ile süre düşümü (cihaz saatine kesinlikle güvenilmez!)
  v_w_ms := v_m.white_time_ms;
  v_b_ms := v_m.black_time_ms;
  if v_m.time_control_seconds > 0 and v_m.turn_started_at is not null then
    v_elapsed_ms := greatest(0, floor(extract(epoch from (v_now - v_m.turn_started_at)) * 1000)::integer);
    if v_m.turn_color = 'w' then
      v_w_ms := greatest(0, v_w_ms - v_elapsed_ms);
      if v_w_ms <= 0 then
        update public.chess_matches set white_time_ms = 0 where id = p_match_id;
        v_m := public._chess_finalize_match_internal(p_match_id, v_m.black_player_id, 'timeout');
        return jsonb_build_object(
          'match', to_jsonb(v_m),
          'timeout', true,
          'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
        );
      end if;
    else
      v_b_ms := greatest(0, v_b_ms - v_elapsed_ms);
      if v_b_ms <= 0 then
        update public.chess_matches set black_time_ms = 0 where id = p_match_id;
        v_m := public._chess_finalize_match_internal(p_match_id, v_m.white_player_id, 'timeout');
        return jsonb_build_object(
          'match', to_jsonb(v_m),
          'timeout', true,
          'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
        );
      end if;
    end if;
  end if;

  -- Sunucu tarafı tam satranç hamle doğrulaması
  v_eval := public._chess_try_apply_move(v_m.fen, lower(p_from_square), lower(p_to_square), p_promotion);
  if not coalesce((v_eval->>'ok')::boolean, false) then
    raise exception 'ILLEGAL_MOVE:%', coalesce(v_eval->>'error', 'INVALID');
  end if;

  v_new_fen := v_eval->>'fen';
  v_pos_key := v_eval->>'position_key';
  v_opp_in_check := coalesce((v_eval->>'opp_in_check')::boolean, false);
  v_is_insuff := coalesce((v_eval->>'insufficient')::boolean, false);
  v_is_50 := coalesce((v_eval->>'halfmove')::integer, 0) >= 100;

  v_pos_counts := coalesce(v_m.position_counts, '{}'::jsonb);
  v_pos_seen := coalesce((v_pos_counts->>v_pos_key)::integer, 0) + 1;
  v_pos_counts := jsonb_set(v_pos_counts, array[v_pos_key], to_jsonb(v_pos_seen), true);
  v_is_3fold := v_pos_seen >= 3;

  v_opp_has_moves := public._chess_has_any_legal_move(v_new_fen);
  v_is_mate := v_opp_in_check and not v_opp_has_moves;
  v_is_stale := (not v_opp_in_check) and (not v_opp_has_moves);

  v_san := (v_eval->>'san') || case when v_is_mate then '#' when v_opp_in_check then '+' else '' end;
  v_ply := v_m.move_count + 1;
  v_next_color := case when v_m.turn_color = 'w' then 'b' else 'w' end;
  v_next_user := case when v_next_color = 'w' then v_m.white_player_id else v_m.black_player_id end;

  insert into public.chess_moves (
    match_id, ply, player_id, client_move_id,
    from_square, to_square, piece, captured_piece, promotion,
    san, fen_after, is_check, is_checkmate,
    white_time_ms, black_time_ms, created_at
  )
  values (
    p_match_id, v_ply, v_me, v_move_id,
    lower(p_from_square), lower(p_to_square),
    v_eval->>'piece', nullif(v_eval->>'captured', ''), nullif(v_eval->>'promotion', ''),
    v_san, v_new_fen, v_opp_in_check, v_is_mate,
    v_w_ms, v_b_ms, v_now
  )
  returning * into v_move_row;

  update public.chess_matches
  set
    fen = v_new_fen,
    turn_color = v_next_color,
    current_turn_user_id = v_next_user,
    move_count = v_ply,
    halfmove_clock = coalesce((v_eval->>'halfmove')::integer, 0),
    white_time_ms = v_w_ms,
    black_time_ms = v_b_ms,
    turn_started_at = v_now,
    last_move_from = lower(p_from_square),
    last_move_to = lower(p_to_square),
    last_move_san = v_san,
    is_check = v_opp_in_check,
    draw_offered_by = null,
    position_counts = v_pos_counts,
    white_last_seen_at = case when v_me = white_player_id then v_now else white_last_seen_at end,
    black_last_seen_at = case when v_me = black_player_id then v_now else black_last_seen_at end,
    updated_at = v_now
  where id = p_match_id
  returning * into v_m;

  -- Otomatik oyun sonu kontrolleri
  if v_is_mate then
    v_m := public._chess_finalize_match_internal(p_match_id, v_me, 'checkmate');
  elsif v_is_stale then
    v_m := public._chess_finalize_match_internal(p_match_id, null, 'stalemate');
  elsif v_is_insuff then
    v_m := public._chess_finalize_match_internal(p_match_id, null, 'insufficient_material');
  elsif v_is_50 then
    v_m := public._chess_finalize_match_internal(p_match_id, null, 'fifty_move_rule');
  elsif v_is_3fold then
    v_m := public._chess_finalize_match_internal(p_match_id, null, 'threefold_repetition');
  end if;

  return jsonb_build_object(
    'match', to_jsonb(v_m),
    'move', to_jsonb(v_move_row),
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 5: SUNUCU SAATİYLE SÜRE DOLUMU KONTROLÜ
-- ============================================================================
create or replace function public.chess_check_timeout(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_m public.chess_matches;
  v_elapsed_ms integer;
  v_rem integer;
begin
  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.status <> 'active' or v_m.time_control_seconds = 0 or v_m.turn_started_at is null then
    return jsonb_build_object(
      'match', to_jsonb(v_m),
      'timed_out', false,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  v_elapsed_ms := greatest(0, floor(extract(epoch from (v_now - v_m.turn_started_at)) * 1000)::integer);
  if v_m.turn_color = 'w' then
    v_rem := v_m.white_time_ms - v_elapsed_ms;
    if v_rem <= 0 then
      update public.chess_matches set white_time_ms = 0 where id = p_match_id;
      v_m := public._chess_finalize_match_internal(p_match_id, v_m.black_player_id, 'timeout');
      return jsonb_build_object('match', to_jsonb(v_m), 'timed_out', true, 'server_time_ms', (extract(epoch from v_now) * 1000)::bigint);
    end if;
  else
    v_rem := v_m.black_time_ms - v_elapsed_ms;
    if v_rem <= 0 then
      update public.chess_matches set black_time_ms = 0 where id = p_match_id;
      v_m := public._chess_finalize_match_internal(p_match_id, v_m.white_player_id, 'timeout');
      return jsonb_build_object('match', to_jsonb(v_m), 'timed_out', true, 'server_time_ms', (extract(epoch from v_now) * 1000)::bigint);
    end if;
  end if;

  return jsonb_build_object('match', to_jsonb(v_m), 'timed_out', false, 'server_time_ms', (extract(epoch from v_now) * 1000)::bigint);
end;
$$;

-- ============================================================================
-- RPC 6: BERABERLİK TEKLİFİ GÖNDER / KABUL ET / REDDET
-- ============================================================================
create or replace function public.chess_offer_or_respond_draw(
  p_match_id uuid,
  p_action text
)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_m public.chess_matches;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('offer', 'accept', 'decline') then raise exception 'INVALID_ACTION'; end if;

  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.status <> 'active' then return v_m; end if;
  if v_m.white_player_id <> v_me and v_m.black_player_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if p_action = 'offer' then
    update public.chess_matches
    set draw_offered_by = v_me, updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_m;
    return v_m;
  elsif p_action = 'decline' then
    update public.chess_matches
    set draw_offered_by = null, updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_m;
    return v_m;
  else
    if v_m.draw_offered_by is null or v_m.draw_offered_by = v_me then
      raise exception 'NO_DRAW_OFFER_FROM_OPPONENT';
    end if;
    return public._chess_finalize_match_internal(p_match_id, null, 'draw_agreement');
  end if;
end;
$$;

-- ============================================================================
-- RPC 7: TESLİM OL / BAĞLANTI SÜRESİ AŞIMI (45 SN BEKLEME)
-- ============================================================================
create or replace function public.chess_resign_or_claim_disconnect(
  p_match_id uuid,
  p_claim_disconnect boolean default false
)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_m public.chess_matches;
  v_opp_seen timestamptz;
  v_winner uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_m from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_m.white_player_id <> v_me and v_m.black_player_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;
  if v_m.status = 'pending' then
    update public.chess_matches set status = 'cancelled', updated_at = clock_timestamp()
    where id = p_match_id returning * into v_m;
    return v_m;
  end if;
  if v_m.status <> 'active' then return v_m; end if;

  if p_claim_disconnect then
    v_opp_seen := case when v_me = v_m.white_player_id then v_m.black_last_seen_at else v_m.white_last_seen_at end;
    if v_opp_seen is not null and clock_timestamp() - v_opp_seen < interval '45 seconds' then
      raise exception 'RECONNECT_WINDOW_ACTIVE';
    end if;
    return public._chess_finalize_match_internal(p_match_id, v_me, 'opponent_disconnected');
  else
    v_winner := case when v_me = v_m.white_player_id then v_m.black_player_id else v_m.white_player_id end;
    return public._chess_finalize_match_internal(p_match_id, v_winner, 'resignation');
  end if;
end;
$$;

-- ============================================================================
-- RPC 8: RÖVANŞ İSTE / KABUL ET (Renkler yer değiştirir!)
-- ============================================================================
create or replace function public.chess_request_rematch(p_match_id uuid)
returns public.chess_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_old public.chess_matches;
  v_new public.chess_matches;
  v_init_ms integer;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_old from public.chess_matches where id = p_match_id for update;
  if not found then raise exception 'MATCH_NOT_FOUND'; end if;
  if v_old.white_player_id <> v_me and v_old.black_player_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_old.rematch_match_id is not null then
    select * into v_new from public.chess_matches where id = v_old.rematch_match_id;
    return v_new;
  end if;

  if v_old.rematch_requested_by is null or v_old.rematch_requested_by = v_me then
    update public.chess_matches
    set rematch_requested_by = v_me, updated_at = clock_timestamp()
    where id = p_match_id
    returning * into v_old;
    return v_old;
  end if;

  v_init_ms := case when v_old.time_control_seconds = 0 then 0 else v_old.time_control_seconds * 1000 end;

  insert into public.chess_matches (
    conversation_id, white_player_id, black_player_id, created_by,
    status, mode, is_public, time_control_seconds,
    current_turn_user_id, white_time_ms, black_time_ms,
    started_at, turn_started_at, white_last_seen_at, black_last_seen_at
  )
  values (
    v_old.conversation_id, v_old.black_player_id, v_old.white_player_id, v_me,
    'active', v_old.mode, v_old.is_public, v_old.time_control_seconds,
    v_old.black_player_id, v_init_ms, v_init_ms,
    clock_timestamp(), clock_timestamp(), clock_timestamp(), clock_timestamp()
  )
  returning * into v_new;

  update public.chess_matches
  set rematch_match_id = v_new.id, updated_at = clock_timestamp()
  where id = p_match_id;

  return v_new;
end;
$$;

-- ============================================================================
-- RPC 9: BAĞLANTI NABZI & SUNUCU SAATİ SENKRONU
-- ============================================================================
create or replace function public.chess_heartbeat(p_match_id uuid)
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
  update public.chess_matches
  set
    white_last_seen_at = case when white_player_id = v_me then v_now else white_last_seen_at end,
    black_last_seen_at = case when black_player_id = v_me then v_now else black_last_seen_at end
  where id = p_match_id
    and (white_player_id = v_me or black_player_id = v_me)
    and status in ('pending', 'active');

  return (extract(epoch from v_now) * 1000)::bigint;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI
-- ============================================================================
alter table public.chess_matches replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.chess_matches;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.chess_moves;
exception when duplicate_object then null;
end $$;

grant select on public.chess_matches to authenticated;
grant select on public.chess_moves to authenticated;
grant select on public.chess_match_history to authenticated;
grant select on public.chess_player_stats to authenticated;
grant select on public.chess_matchmaking_queue to authenticated;

grant execute on function public.chess_create_invite(uuid, integer, uuid, boolean) to authenticated;
grant execute on function public.chess_respond_invite(uuid, text) to authenticated;
grant execute on function public.chess_find_or_create_quick_match(integer) to authenticated;
grant execute on function public.chess_cancel_quick_match() to authenticated;
grant execute on function public.chess_make_move(uuid, text, text, text, text) to authenticated;
grant execute on function public.chess_check_timeout(uuid) to authenticated;
grant execute on function public.chess_offer_or_respond_draw(uuid, text) to authenticated;
grant execute on function public.chess_resign_or_claim_disconnect(uuid, boolean) to authenticated;
grant execute on function public.chess_request_rematch(uuid) to authenticated;
grant execute on function public.chess_heartbeat(uuid) to authenticated;

notify pgrst, 'reload schema';
