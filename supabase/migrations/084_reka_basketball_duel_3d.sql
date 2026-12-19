-- ============================================================================
-- REKA – BASKETBOL DÜELLOSU 3D (Potaya Atış & 2v2 Multiplayer)
-- Authoritative rooms, team switching, scores, match history & cosmetics
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.basketball_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  conversation_id UUID NULL,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'match_2v2' CHECK (mode IN ('shootout', 'match_2v2')),
  court_id TEXT NOT NULL DEFAULT 'modern_arena',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  max_players INT NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 1 AND 4),
  shot_quota INT NOT NULL DEFAULT 10 CHECK (shot_quota IN (5, 10, 15, 20)),
  win_rule TEXT NOT NULL DEFAULT 'score_15',
  series_length INT NOT NULL DEFAULT 1 CHECK (series_length IN (1, 3, 5)),
  phase TEXT NOT NULL DEFAULT 'lobby' CHECK (phase IN ('lobby', 'playing', 'finished', 'cancelled')),
  blue_score INT NOT NULL DEFAULT 0,
  red_score INT NOT NULL DEFAULT 0,
  blue_series_wins INT NOT NULL DEFAULT 0,
  red_series_wins INT NOT NULL DEFAULT 0,
  current_turn_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  winner_team TEXT NULL CHECK (winner_team IN ('blue', 'red')),
  winner_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_basketball_rooms_open
  ON public.basketball_rooms (visibility, phase, created_at DESC);

CREATE TABLE IF NOT EXISTS public.basketball_room_players (
  room_id UUID NOT NULL REFERENCES public.basketball_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seat_index INT NOT NULL CHECK (seat_index BETWEEN 0 AND 3),
  team TEXT NOT NULL DEFAULT 'blue' CHECK (team IN ('blue', 'red')),
  is_ready BOOLEAN NOT NULL DEFAULT false,
  cosmetics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  points INT NOT NULL DEFAULT 0,
  assists INT NOT NULL DEFAULT 0,
  blocks INT NOT NULL DEFAULT 0,
  steals INT NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, seat_index)
);

CREATE INDEX IF NOT EXISTS idx_basketball_room_players_user
  ON public.basketball_room_players (user_id);

CREATE TABLE IF NOT EXISTS public.basketball_player_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  matches_played INT NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  total_points INT NOT NULL DEFAULT 0,
  threes_made INT NOT NULL DEFAULT 0,
  dunks_made INT NOT NULL DEFAULT 0,
  blocks_made INT NOT NULL DEFAULT 0,
  steals_made INT NOT NULL DEFAULT 0,
  assists_made INT NOT NULL DEFAULT 0,
  best_shootout_score INT NOT NULL DEFAULT 0,
  coins INT NOT NULL DEFAULT 500,
  selected_cosmetics JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.basketball_match_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL,
  mode TEXT NOT NULL,
  court_id TEXT NOT NULL,
  blue_score INT NOT NULL DEFAULT 0,
  red_score INT NOT NULL DEFAULT 0,
  winner_team TEXT NULL,
  winner_user_id UUID NULL,
  mvp_user_id UUID NULL,
  participant_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  results_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  played_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_basketball_match_history_part
  ON public.basketball_match_history USING GIN (participant_ids);

-- RLS
ALTER TABLE public.basketball_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.basketball_room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.basketball_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.basketball_match_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.basketball_is_member(p_room_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.basketball_room_players
    WHERE room_id = p_room_id AND user_id = p_user_id
  );
$$;

DROP POLICY IF EXISTS basketball_rooms_select ON public.basketball_rooms;
CREATE POLICY basketball_rooms_select ON public.basketball_rooms
  FOR SELECT TO authenticated
  USING (visibility = 'public' OR host_id = auth.uid() OR public.basketball_is_member(id, auth.uid()));

DROP POLICY IF EXISTS basketball_players_select ON public.basketball_room_players;
CREATE POLICY basketball_players_select ON public.basketball_room_players
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.basketball_is_member(room_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.basketball_rooms r WHERE r.id = room_id AND r.visibility = 'public')
  );

DROP POLICY IF EXISTS basketball_stats_select ON public.basketball_player_stats;
CREATE POLICY basketball_stats_select ON public.basketball_player_stats
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS basketball_history_select ON public.basketball_match_history;
CREATE POLICY basketball_history_select ON public.basketball_match_history
  FOR SELECT TO authenticated
  USING (auth.uid() = ANY(participant_ids));

-- Create Room
CREATE OR REPLACE FUNCTION public.basketball_create_room(
  p_mode TEXT DEFAULT 'match_2v2',
  p_court_id TEXT DEFAULT 'modern_arena',
  p_max_players INT DEFAULT 4,
  p_shot_quota INT DEFAULT 10,
  p_win_rule TEXT DEFAULT 'score_15',
  p_series_length INT DEFAULT 1,
  p_visibility TEXT DEFAULT 'public',
  p_conversation_id UUID DEFAULT NULL,
  p_cosmetics JSONB DEFAULT '{}'::jsonb
)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_room public.basketball_rooms;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli.'; END IF;
  LOOP
    v_code := 'BASKET' || lpad((floor(random() * 900 + 100))::int::text, 3, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.basketball_rooms WHERE room_code = v_code);
  END LOOP;

  INSERT INTO public.basketball_rooms (
    room_code, conversation_id, host_id, mode, court_id, visibility,
    max_players, shot_quota, win_rule, series_length, current_turn_user_id
  ) VALUES (
    v_code, p_conversation_id, v_uid,
    CASE WHEN p_mode IN ('shootout','match_2v2') THEN p_mode ELSE 'match_2v2' END,
    coalesce(nullif(p_court_id, ''), 'modern_arena'),
    CASE WHEN p_visibility IN ('public','private') THEN p_visibility ELSE 'public' END,
    greatest(1, least(4, coalesce(p_max_players, 4))),
    CASE WHEN p_shot_quota IN (5,10,15,20) THEN p_shot_quota ELSE 10 END,
    coalesce(nullif(p_win_rule, ''), 'score_15'),
    CASE WHEN p_series_length IN (1,3,5) THEN p_series_length ELSE 1 END,
    v_uid
  ) RETURNING * INTO v_room;

  INSERT INTO public.basketball_room_players (room_id, user_id, seat_index, team, is_ready, cosmetics_json)
  VALUES (v_room.id, v_uid, 0, 'blue', true, coalesce(p_cosmetics, '{}'::jsonb));

  INSERT INTO public.basketball_player_stats (user_id) VALUES (v_uid) ON CONFLICT (user_id) DO NOTHING;
  RETURN v_room;
END;
$$;

-- Join Room (Balanced Blue/Red auto-team assignment!)
CREATE OR REPLACE FUNCTION public.basketball_join_room(
  p_room_id UUID DEFAULT NULL,
  p_room_code TEXT DEFAULT NULL,
  p_cosmetics JSONB DEFAULT '{}'::jsonb
)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_room public.basketball_rooms;
  v_count INT;
  v_blue INT;
  v_red INT;
  v_seat INT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli.'; END IF;
  SELECT * INTO v_room FROM public.basketball_rooms
  WHERE (p_room_id IS NOT NULL AND id = p_room_id)
     OR (p_room_code IS NOT NULL AND upper(room_code) = upper(trim(p_room_code)))
  FOR UPDATE;

  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Basketbol odası bulunamadı.'; END IF;

  IF EXISTS (SELECT 1 FROM public.basketball_room_players WHERE room_id = v_room.id AND user_id = v_uid) THEN
    UPDATE public.basketball_room_players SET last_seen_at = now() WHERE room_id = v_room.id AND user_id = v_uid;
    RETURN v_room;
  END IF;

  IF v_room.phase <> 'lobby' THEN RAISE EXCEPTION 'Bu basketbol maçı zaten başlamış.'; END IF;

  SELECT count(*) INTO v_count FROM public.basketball_room_players WHERE room_id = v_room.id;
  IF v_count >= v_room.max_players THEN RAISE EXCEPTION 'Bu oda dolu.'; END IF;

  SELECT count(*) FILTER (WHERE team = 'blue'), count(*) FILTER (WHERE team = 'red')
  INTO v_blue, v_red FROM public.basketball_room_players WHERE room_id = v_room.id;

  SELECT s INTO v_seat FROM generate_series(0, 3) AS s
  WHERE NOT EXISTS (SELECT 1 FROM public.basketball_room_players WHERE room_id = v_room.id AND seat_index = s)
  LIMIT 1;

  INSERT INTO public.basketball_room_players (room_id, user_id, seat_index, team, is_ready, cosmetics_json)
  VALUES (v_room.id, v_uid, v_seat, CASE WHEN v_blue <= v_red THEN 'blue' ELSE 'red' END, false, coalesce(p_cosmetics, '{}'::jsonb));

  INSERT INTO public.basketball_player_stats (user_id) VALUES (v_uid) ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.basketball_rooms SET version = version + 1, updated_at = now() WHERE id = v_room.id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- List Open Rooms
CREATE OR REPLACE FUNCTION public.basketball_list_open_rooms(p_limit INT DEFAULT 12)
RETURNS TABLE (
  id UUID,
  room_code TEXT,
  host_id UUID,
  mode TEXT,
  court_id TEXT,
  max_players INT,
  player_count INT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.room_code, r.host_id, r.mode, r.court_id, r.max_players,
         count(p.user_id)::int AS player_count, r.created_at
  FROM public.basketball_rooms r
  JOIN public.basketball_room_players p ON p.room_id = r.id
  WHERE r.visibility = 'public' AND r.phase = 'lobby' AND r.created_at > now() - interval '6 hours'
  GROUP BY r.id
  HAVING count(p.user_id) < r.max_players
  ORDER BY r.created_at DESC
  LIMIT greatest(1, least(25, coalesce(p_limit, 12)));
$$;

-- Switch Team in 2v2 Lobby
CREATE OR REPLACE FUNCTION public.basketball_switch_team(p_room_id UUID, p_team TEXT)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_room public.basketball_rooms;
  v_team_cnt INT;
BEGIN
  IF p_team NOT IN ('blue','red') THEN RAISE EXCEPTION 'Geçersiz takım.'; END IF;
  SELECT * INTO v_room FROM public.basketball_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.phase <> 'lobby' THEN RAISE EXCEPTION 'Takım şu an değiştirilemez.'; END IF;
  SELECT count(*) INTO v_team_cnt FROM public.basketball_room_players
  WHERE room_id = p_room_id AND team = p_team AND user_id <> v_uid;
  IF v_team_cnt >= 2 THEN RAISE EXCEPTION 'Bu takımda zaten 2 oyuncu var.'; END IF;

  UPDATE public.basketball_room_players SET team = p_team, last_seen_at = now()
  WHERE room_id = p_room_id AND user_id = v_uid;
  UPDATE public.basketball_rooms SET version = version + 1, updated_at = now() WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Set Ready
CREATE OR REPLACE FUNCTION public.basketball_set_ready(p_room_id UUID, p_ready BOOLEAN)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_room public.basketball_rooms;
BEGIN
  UPDATE public.basketball_room_players SET is_ready = coalesce(p_ready, true), last_seen_at = now()
  WHERE room_id = p_room_id AND user_id = auth.uid();
  UPDATE public.basketball_rooms SET version = version + 1, updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Start Match
CREATE OR REPLACE FUNCTION public.basketball_start_game(p_room_id UUID)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_room public.basketball_rooms;
BEGIN
  SELECT * INTO v_room FROM public.basketball_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Oda bulunamadı.'; END IF;
  IF v_room.host_id <> auth.uid() THEN RAISE EXCEPTION 'Maçı yalnızca oda sahibi başlatabilir.'; END IF;

  UPDATE public.basketball_rooms
  SET phase = 'playing', blue_score = 0, red_score = 0, winner_team = NULL, winner_user_id = NULL,
      version = version + 1, updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Authoritative Score Sync & Match Finish
CREATE OR REPLACE FUNCTION public.basketball_finish_match(
  p_room_id UUID,
  p_blue_score INT,
  p_red_score INT,
  p_winner_team TEXT DEFAULT NULL,
  p_winner_user_id UUID DEFAULT NULL,
  p_mvp_user_id UUID DEFAULT NULL,
  p_results JSONB DEFAULT '[]'::jsonb
)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.basketball_rooms;
  v_parts UUID[];
  v_row JSONB;
  v_pid UUID;
  v_pts INT;
BEGIN
  SELECT * INTO v_room FROM public.basketball_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Oda bulunamadı.'; END IF;
  IF NOT public.basketball_is_member(p_room_id, auth.uid()) THEN RAISE EXCEPTION 'Yetkisiz işlem.'; END IF;

  SELECT array_agg(user_id) INTO v_parts FROM public.basketball_room_players WHERE room_id = p_room_id;

  UPDATE public.basketball_rooms
  SET phase = 'finished',
      blue_score = coalesce(p_blue_score, 0),
      red_score = coalesce(p_red_score, 0),
      winner_team = p_winner_team,
      winner_user_id = p_winner_user_id,
      version = version + 1,
      updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;

  INSERT INTO public.basketball_match_history (
    room_id, mode, court_id, blue_score, red_score,
    winner_team, winner_user_id, mvp_user_id, participant_ids, results_json
  ) VALUES (
    p_room_id, v_room.mode, v_room.court_id, v_room.blue_score, v_room.red_score,
    v_room.winner_team, v_room.winner_user_id, p_mvp_user_id, coalesce(v_parts, '{}'::uuid[]),
    coalesce(p_results, '[]'::jsonb)
  );

  FOR v_row IN SELECT * FROM jsonb_array_elements(coalesce(p_results, '[]'::jsonb))
  LOOP
    BEGIN
      v_pid := (v_row->>'user_id')::uuid;
      v_pts := coalesce((v_row->>'points')::int, 0);
      INSERT INTO public.basketball_player_stats (user_id, matches_played, wins, total_points, best_shootout_score, coins)
      VALUES (
        v_pid, 1,
        CASE WHEN (v_row->>'team') = p_winner_team OR v_pid = p_winner_user_id THEN 1 ELSE 0 END,
        v_pts,
        CASE WHEN v_room.mode = 'shootout' THEN v_pts ELSE 0 END,
        560
      )
      ON CONFLICT (user_id) DO UPDATE SET
        matches_played = public.basketball_player_stats.matches_played + 1,
        wins = public.basketball_player_stats.wins + CASE WHEN (v_row->>'team') = p_winner_team OR v_pid = p_winner_user_id THEN 1 ELSE 0 END,
        total_points = public.basketball_player_stats.total_points + v_pts,
        best_shootout_score = greatest(public.basketball_player_stats.best_shootout_score, CASE WHEN v_room.mode = 'shootout' THEN v_pts ELSE 0 END),
        coins = public.basketball_player_stats.coins + CASE WHEN (v_row->>'team') = p_winner_team OR v_pid = p_winner_user_id THEN 90 ELSE 35 END,
        updated_at = now();
    EXCEPTION WHEN others THEN
      NULL;
    END;
  END LOOP;

  RETURN v_room;
END;
$$;

-- Save Cosmetics
CREATE OR REPLACE FUNCTION public.basketball_save_cosmetics(p_selected JSONB)
RETURNS public.basketball_player_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_st public.basketball_player_stats;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli.'; END IF;
  INSERT INTO public.basketball_player_stats (user_id, selected_cosmetics)
  VALUES (v_uid, coalesce(p_selected, '{}'::jsonb))
  ON CONFLICT (user_id) DO UPDATE SET
    selected_cosmetics = coalesce(p_selected, '{}'::jsonb),
    updated_at = now()
  RETURNING * INTO v_st;
  RETURN v_st;
END;
$$;

-- Leave & Restart
CREATE OR REPLACE FUNCTION public.basketball_leave_room(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.basketball_room_players WHERE room_id = p_room_id AND user_id = auth.uid();
  UPDATE public.basketball_rooms SET version = version + 1, updated_at = now() WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.basketball_restart_match(p_room_id UUID)
RETURNS public.basketball_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_room public.basketball_rooms;
BEGIN
  SELECT * INTO v_room FROM public.basketball_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.host_id <> auth.uid() THEN RAISE EXCEPTION 'Yetkisiz.'; END IF;
  UPDATE public.basketball_rooms
  SET phase = 'playing', blue_score = 0, red_score = 0, winner_team = NULL, winner_user_id = NULL,
      version = version + 1, updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Grants
GRANT EXECUTE ON FUNCTION public.basketball_is_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_create_room(TEXT, TEXT, INT, INT, TEXT, INT, TEXT, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_join_room(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_list_open_rooms(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_switch_team(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_set_ready(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_start_game(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_finish_match(UUID, INT, INT, TEXT, UUID, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_save_cosmetics(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_leave_room(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.basketball_restart_match(UUID) TO authenticated;

-- Realtime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'basketball_rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.basketball_rooms;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'basketball_room_players'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.basketball_room_players;
  END IF;
END $$;
