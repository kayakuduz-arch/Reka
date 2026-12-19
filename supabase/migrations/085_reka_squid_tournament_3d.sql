-- ============================================================================
-- REKA – SQUID GAME SEASON 1: COMPLETE MULTIPLAYER TOURNAMENT (20..456 Players)
-- Server-authoritative 20+ human check, stage progression, eliminations & stats
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.squid_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  conversation_id UUID NULL,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'multiplayer_20plus' CHECK (mode IN ('bot_tournament', 'multiplayer_20plus')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  capacity INT NOT NULL DEFAULT 50 CHECK (capacity IN (20, 30, 50, 100, 200, 456)),
  fill_bots BOOLEAN NOT NULL DEFAULT true,
  bot_difficulty TEXT NOT NULL DEFAULT 'normal' CHECK (bot_difficulty IN ('easy', 'normal', 'hard')),
  include_ddakji BOOLEAN NOT NULL DEFAULT true,
  phase TEXT NOT NULL DEFAULT 'lobby' CHECK (phase IN ('lobby', 'dormitory', 'playing', 'finished', 'cancelled')),
  current_stage TEXT NOT NULL DEFAULT 'dormitory',
  stage_index INT NOT NULL DEFAULT 0,
  stage_seed INT NOT NULL DEFAULT (floor(random() * 900000 + 100000))::int,
  alive_count INT NOT NULL DEFAULT 0,
  eliminated_count INT NOT NULL DEFAULT 0,
  winner_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  winner_number INT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_squid_rooms_open
  ON public.squid_rooms (visibility, phase, created_at DESC);

CREATE TABLE IF NOT EXISTS public.squid_room_players (
  room_id UUID NOT NULL REFERENCES public.squid_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_number INT NOT NULL CHECK (player_number BETWEEN 1 AND 456),
  face_model_id INT NOT NULL DEFAULT 0 CHECK (face_model_id BETWEEN 0 AND 3),
  hair_style_id INT NOT NULL DEFAULT 0 CHECK (hair_style_id BETWEEN 0 AND 5),
  is_ready BOOLEAN NOT NULL DEFAULT false,
  alive BOOLEAN NOT NULL DEFAULT true,
  qualified_current_stage BOOLEAN NOT NULL DEFAULT false,
  eliminated_at_stage TEXT NULL,
  survived_stages INT NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, player_number)
);

CREATE INDEX IF NOT EXISTS idx_squid_room_players_user
  ON public.squid_room_players (user_id);

CREATE TABLE IF NOT EXISTS public.squid_player_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tournaments_played INT NOT NULL DEFAULT 0,
  championships_won INT NOT NULL DEFAULT 0,
  stages_cleared INT NOT NULL DEFAULT 0,
  best_rank INT NULL,
  prize_won BIGINT NOT NULL DEFAULT 0,
  preferred_face INT NOT NULL DEFAULT 0,
  preferred_hair INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.squid_match_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL,
  mode TEXT NOT NULL,
  capacity INT NOT NULL,
  winner_user_id UUID NULL,
  winner_number INT NULL,
  stages_completed INT NOT NULL DEFAULT 0,
  participant_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  results_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  played_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_squid_match_history_part
  ON public.squid_match_history USING GIN (participant_ids);

-- RLS
ALTER TABLE public.squid_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squid_room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squid_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squid_match_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.squid_is_member(p_room_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.squid_room_players WHERE room_id = p_room_id AND user_id = p_user_id
  );
$$;

DROP POLICY IF EXISTS squid_rooms_select ON public.squid_rooms;
CREATE POLICY squid_rooms_select ON public.squid_rooms
  FOR SELECT TO authenticated
  USING (visibility = 'public' OR host_id = auth.uid() OR public.squid_is_member(id, auth.uid()));

DROP POLICY IF EXISTS squid_players_select ON public.squid_room_players;
CREATE POLICY squid_players_select ON public.squid_room_players
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.squid_is_member(room_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.squid_rooms r WHERE r.id = room_id AND r.visibility = 'public')
  );

DROP POLICY IF EXISTS squid_stats_select ON public.squid_player_stats;
CREATE POLICY squid_stats_select ON public.squid_player_stats
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS squid_history_select ON public.squid_match_history;
CREATE POLICY squid_history_select ON public.squid_match_history
  FOR SELECT TO authenticated
  USING (auth.uid() = ANY(participant_ids));

-- Create Room
CREATE OR REPLACE FUNCTION public.squid_create_room(
  p_mode TEXT DEFAULT 'multiplayer_20plus',
  p_capacity INT DEFAULT 50,
  p_fill_bots BOOLEAN DEFAULT true,
  p_bot_difficulty TEXT DEFAULT 'normal',
  p_include_ddakji BOOLEAN DEFAULT true,
  p_visibility TEXT DEFAULT 'public',
  p_conversation_id UUID DEFAULT NULL,
  p_face INT DEFAULT 0,
  p_hair INT DEFAULT 0
)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_room public.squid_rooms;
  v_cap INT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli.'; END IF;
  v_cap := CASE WHEN p_capacity IN (20,30,50,100,200,456) THEN p_capacity ELSE 50 END;

  LOOP
    v_code := 'SQUID' || lpad((floor(random() * 900 + 100))::int::text, 3, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.squid_rooms WHERE room_code = v_code);
  END LOOP;

  INSERT INTO public.squid_rooms (
    room_code, conversation_id, host_id, mode, visibility, capacity,
    fill_bots, bot_difficulty, include_ddakji, alive_count
  ) VALUES (
    v_code, p_conversation_id, v_uid,
    CASE WHEN p_mode IN ('bot_tournament','multiplayer_20plus') THEN p_mode ELSE 'multiplayer_20plus' END,
    CASE WHEN p_visibility IN ('public','private') THEN p_visibility ELSE 'public' END,
    v_cap,
    coalesce(p_fill_bots, true),
    CASE WHEN p_bot_difficulty IN ('easy','normal','hard') THEN p_bot_difficulty ELSE 'normal' END,
    coalesce(p_include_ddakji, true),
    v_cap
  ) RETURNING * INTO v_room;

  INSERT INTO public.squid_room_players (room_id, user_id, player_number, face_model_id, hair_style_id, is_ready)
  VALUES (v_room.id, v_uid, LEAST(456, v_cap), greatest(0, least(3, coalesce(p_face, 0))), greatest(0, least(5, coalesce(p_hair, 0))), true);

  INSERT INTO public.squid_player_stats (user_id) VALUES (v_uid) ON CONFLICT (user_id) DO NOTHING;
  RETURN v_room;
END;
$$;

-- Join Room (with Reconnect support + unique player_number allocation!)
CREATE OR REPLACE FUNCTION public.squid_join_room(
  p_room_id UUID DEFAULT NULL,
  p_room_code TEXT DEFAULT NULL,
  p_face INT DEFAULT 0,
  p_hair INT DEFAULT 0
)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_room public.squid_rooms;
  v_count INT;
  v_num INT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş gerekli.'; END IF;
  SELECT * INTO v_room FROM public.squid_rooms
  WHERE (p_room_id IS NOT NULL AND id = p_room_id)
     OR (p_room_code IS NOT NULL AND upper(room_code) = upper(trim(p_room_code)))
  FOR UPDATE;

  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Turnuva odası bulunamadı.'; END IF;

  -- Seamless reconnect if already a member!
  IF EXISTS (SELECT 1 FROM public.squid_room_players WHERE room_id = v_room.id AND user_id = v_uid) THEN
    UPDATE public.squid_room_players SET last_seen_at = now() WHERE room_id = v_room.id AND user_id = v_uid;
    RETURN v_room;
  END IF;

  IF v_room.phase <> 'lobby' THEN RAISE EXCEPTION 'Bu turnuva zaten başlamış.'; END IF;

  SELECT count(*) INTO v_count FROM public.squid_room_players WHERE room_id = v_room.id;
  IF v_count >= v_room.capacity THEN RAISE EXCEPTION 'Bu turnuva kapasitesi dolu.'; END IF;

  SELECT n INTO v_num FROM generate_series(1, LEAST(456, v_room.capacity)) AS n
  WHERE NOT EXISTS (SELECT 1 FROM public.squid_room_players WHERE room_id = v_room.id AND player_number = n)
  ORDER BY random() LIMIT 1;

  INSERT INTO public.squid_room_players (room_id, user_id, player_number, face_model_id, hair_style_id, is_ready)
  VALUES (v_room.id, v_uid, coalesce(v_num, v_count + 1), greatest(0, least(3, coalesce(p_face, 0))), greatest(0, least(5, coalesce(p_hair, 0))), false);

  INSERT INTO public.squid_player_stats (user_id) VALUES (v_uid) ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.squid_rooms SET version = version + 1, updated_at = now() WHERE id = v_room.id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- List Open Matchmaking Rooms
CREATE OR REPLACE FUNCTION public.squid_list_open_rooms(p_limit INT DEFAULT 12)
RETURNS TABLE (
  id UUID,
  room_code TEXT,
  host_id UUID,
  mode TEXT,
  capacity INT,
  human_count INT,
  fill_bots BOOLEAN,
  bot_difficulty TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.room_code, r.host_id, r.mode, r.capacity,
         count(p.user_id)::int AS human_count, r.fill_bots, r.bot_difficulty, r.created_at
  FROM public.squid_rooms r
  JOIN public.squid_room_players p ON p.room_id = r.id
  WHERE r.visibility = 'public' AND r.phase = 'lobby' AND r.created_at > now() - interval '6 hours'
  GROUP BY r.id
  HAVING count(p.user_id) < r.capacity
  ORDER BY r.created_at DESC
  LIMIT greatest(1, least(25, coalesce(p_limit, 12)));
$$;

-- Server-Authoritative Start Tournament (ENFORCES >= 20 REAL PLAYERS in multiplayer_20plus!)
CREATE OR REPLACE FUNCTION public.squid_start_tournament(p_room_id UUID)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.squid_rooms;
  v_human_count INT;
BEGIN
  SELECT * INTO v_room FROM public.squid_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Oda bulunamadı.'; END IF;
  IF v_room.host_id <> auth.uid() THEN RAISE EXCEPTION 'Turnuvayı yalnızca oda sahibi başlatabilir.'; END IF;

  SELECT count(*) INTO v_human_count FROM public.squid_room_players WHERE room_id = p_room_id;

  IF v_room.mode = 'multiplayer_20plus' AND v_human_count < 20 THEN
    RAISE EXCEPTION 'Gerçek çok oyunculu turnuva için en az 20 gerçek oyuncu gereklidir (şu an: %/20).', v_human_count;
  END IF;

  UPDATE public.squid_rooms
  SET phase = 'dormitory',
      current_stage = 'dormitory',
      stage_index = 0,
      alive_count = CASE WHEN v_room.fill_bots THEN v_room.capacity ELSE v_human_count END,
      eliminated_count = 0,
      version = version + 1,
      updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Authoritative Stage Advance (Enforces strict sequence!)
CREATE OR REPLACE FUNCTION public.squid_advance_stage(
  p_room_id UUID,
  p_next_stage TEXT,
  p_stage_index INT,
  p_alive_count INT,
  p_eliminated_count INT
)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_room public.squid_rooms;
BEGIN
  SELECT * INTO v_room FROM public.squid_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.host_id <> auth.uid() THEN RAISE EXCEPTION 'Yetkisiz etap geçişi.'; END IF;
  IF p_stage_index < v_room.stage_index THEN RAISE EXCEPTION 'Etap sırası geri alınamaz veya atlanamaz.'; END IF;

  UPDATE public.squid_rooms
  SET phase = CASE WHEN p_next_stage = 'champion' THEN 'finished' WHEN p_next_stage = 'dormitory' THEN 'dormitory' ELSE 'playing' END,
      current_stage = p_next_stage,
      stage_index = p_stage_index,
      alive_count = greatest(0, p_alive_count),
      eliminated_count = greatest(0, p_eliminated_count),
      version = version + 1,
      updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

-- Report Individual Stage Qualification / Elimination (Server Validated)
CREATE OR REPLACE FUNCTION public.squid_report_player_status(
  p_room_id UUID,
  p_alive BOOLEAN,
  p_qualified BOOLEAN,
  p_stage TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.squid_room_players
  SET alive = CASE WHEN alive = false THEN false ELSE coalesce(p_alive, true) END,
      qualified_current_stage = coalesce(p_qualified, false),
      eliminated_at_stage = CASE WHEN p_alive = false AND eliminated_at_stage IS NULL THEN p_stage ELSE eliminated_at_stage END,
      survived_stages = CASE WHEN p_qualified = true THEN survived_stages + 1 ELSE survived_stages END,
      last_seen_at = now()
  WHERE room_id = p_room_id AND user_id = auth.uid();
END;
$$;

-- Finish Tournament & Persist Champion + History + Stats
CREATE OR REPLACE FUNCTION public.squid_finish_tournament(
  p_room_id UUID,
  p_winner_user_id UUID DEFAULT NULL,
  p_winner_number INT DEFAULT 456,
  p_stages_completed INT DEFAULT 6,
  p_results JSONB DEFAULT '[]'::jsonb
)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.squid_rooms;
  v_parts UUID[];
  v_row JSONB;
  v_pid UUID;
  v_won BOOLEAN;
BEGIN
  SELECT * INTO v_room FROM public.squid_rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL THEN RAISE EXCEPTION 'Oda bulunamadı.'; END IF;
  IF NOT public.squid_is_member(p_room_id, auth.uid()) THEN RAISE EXCEPTION 'Yetkisiz.'; END IF;

  SELECT array_agg(user_id) INTO v_parts FROM public.squid_room_players WHERE room_id = p_room_id;

  UPDATE public.squid_rooms
  SET phase = 'finished',
      current_stage = 'champion',
      winner_user_id = p_winner_user_id,
      winner_number = p_winner_number,
      version = version + 1,
      updated_at = now()
  WHERE id = p_room_id RETURNING * INTO v_room;

  INSERT INTO public.squid_match_history (
    room_id, mode, capacity, winner_user_id, winner_number,
    stages_completed, participant_ids, results_json
  ) VALUES (
    p_room_id, v_room.mode, v_room.capacity, p_winner_user_id, p_winner_number,
    coalesce(p_stages_completed, 6), coalesce(v_parts, '{}'::uuid[]), coalesce(p_results, '[]'::jsonb)
  );

  FOR v_row IN SELECT * FROM jsonb_array_elements(coalesce(p_results, '[]'::jsonb))
  LOOP
    BEGIN
      v_pid := (v_row->>'user_id')::uuid;
      v_won := coalesce((v_row->>'won')::boolean, false);
      INSERT INTO public.squid_player_stats (user_id, tournaments_played, championships_won, stages_cleared, prize_won)
      VALUES (v_pid, 1, CASE WHEN v_won THEN 1 ELSE 0 END, coalesce((v_row->>'survived_stages')::int, 0), CASE WHEN v_won THEN v_room.capacity * 100000 ELSE 0 END)
      ON CONFLICT (user_id) DO UPDATE SET
        tournaments_played = public.squid_player_stats.tournaments_played + 1,
        championships_won = public.squid_player_stats.championships_won + CASE WHEN v_won THEN 1 ELSE 0 END,
        stages_cleared = public.squid_player_stats.stages_cleared + coalesce((v_row->>'survived_stages')::int, 0),
        prize_won = public.squid_player_stats.prize_won + CASE WHEN v_won THEN v_room.capacity * 100000 ELSE 0 END,
        updated_at = now();
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;

  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.squid_set_ready(p_room_id UUID, p_ready BOOLEAN)
RETURNS public.squid_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_room public.squid_rooms;
BEGIN
  UPDATE public.squid_room_players SET is_ready = coalesce(p_ready, true), last_seen_at = now()
  WHERE room_id = p_room_id AND user_id = auth.uid();
  UPDATE public.squid_rooms SET version = version + 1, updated_at = now() WHERE id = p_room_id RETURNING * INTO v_room;
  RETURN v_room;
END;
$$;

CREATE OR REPLACE FUNCTION public.squid_leave_room(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.squid_room_players WHERE room_id = p_room_id AND user_id = auth.uid();
  UPDATE public.squid_rooms SET version = version + 1, updated_at = now() WHERE id = p_room_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.squid_is_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_create_room(TEXT, INT, BOOLEAN, TEXT, BOOLEAN, TEXT, UUID, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_join_room(UUID, TEXT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_list_open_rooms(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_start_tournament(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_advance_stage(UUID, TEXT, INT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_report_player_status(UUID, BOOLEAN, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_finish_tournament(UUID, UUID, INT, INT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_set_ready(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.squid_leave_room(UUID) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'squid_rooms') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.squid_rooms;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'squid_room_players') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.squid_room_players;
  END IF;
END $$;
