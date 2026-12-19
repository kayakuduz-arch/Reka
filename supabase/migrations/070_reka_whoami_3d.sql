-- ============================================================================
-- REKA "BEN KİMİM?" 3D — 2 Kişilik Sunucu Otoriteli Tahmin Oyunu
-- Migration 070: 30 rastgele kilitli tahta, gizli karakter RLS izolasyonu,
--                Evet/Hayır soru-cevap sırası, 2 tahmin hakkı & yeni tahtalı rövanş
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.whoami_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL DEFAULT 'quick' CHECK (mode IN ('quick', 'private', 'invite')),
  conversation_id UUID NULL,
  board_id INTEGER NOT NULL CHECK (board_id BETWEEN 1 AND 30),
  player1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player2_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phase TEXT NOT NULL DEFAULT 'waiting'
    CHECK (phase IN ('waiting', 'select_character', 'countdown', 'playing', 'finished', 'cancelled')),
  turn_stage TEXT NOT NULL DEFAULT 'ask' CHECK (turn_stage IN ('ask', 'answer')),
  turn_number INTEGER NOT NULL DEFAULT 1,
  current_turn_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  p1_selected BOOLEAN NOT NULL DEFAULT FALSE,
  p2_selected BOOLEAN NOT NULL DEFAULT FALSE,
  p1_guesses_left INTEGER NOT NULL DEFAULT 2 CHECK (p1_guesses_left BETWEEN 0 AND 2),
  p2_guesses_left INTEGER NOT NULL DEFAULT 2 CHECK (p2_guesses_left BETWEEN 0 AND 2),
  pending_question_id TEXT NULL,
  pending_question_text TEXT NULL,
  pending_asker_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  pending_asked_at TIMESTAMPTZ NULL,
  turn_deadline_at TIMESTAMPTZ NULL,
  countdown_ends_at TIMESTAMPTZ NULL,
  winner_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  win_reason TEXT NULL CHECK (win_reason IN ('correct_guess', 'opponent_out_of_guesses', 'forfeit', 'timeout')),
  revealed_p1_character_id INTEGER NULL,
  revealed_p2_character_id INTEGER NULL,
  last_guess_json JSONB NULL,
  rematch_match_id UUID NULL REFERENCES public.whoami_matches(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 1,
  p1_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  p2_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ NULL,
  finished_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whoami_matches_phase ON public.whoami_matches(phase, mode);
CREATE INDEX IF NOT EXISTS idx_whoami_matches_p1 ON public.whoami_matches(player1_id);
CREATE INDEX IF NOT EXISTS idx_whoami_matches_p2 ON public.whoami_matches(player2_id);

-- GİZLİ KARAKTER TABLOSU: Yalnızca kendi satırını okuyabilirsin; rakip ASLA göremez!
CREATE TABLE IF NOT EXISTS public.whoami_player_secrets (
  match_id UUID NOT NULL REFERENCES public.whoami_matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL CHECK (character_id BETWEEN 1 AND 60),
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.whoami_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.whoami_matches(id) ON DELETE CASCADE,
  turn_number INTEGER NOT NULL,
  asker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  question_text TEXT NOT NULL,
  answer TEXT NULL CHECK (answer IN ('yes', 'no')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_whoami_turns_match ON public.whoami_turns(match_id, turn_number);

CREATE TABLE IF NOT EXISTS public.whoami_player_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  total_matches INTEGER NOT NULL DEFAULT 0,
  correct_guesses INTEGER NOT NULL DEFAULT 0,
  questions_asked INTEGER NOT NULL DEFAULT 0,
  win_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whoami_match_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL UNIQUE REFERENCES public.whoami_matches(id) ON DELETE CASCADE,
  board_id INTEGER NOT NULL,
  player1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  winner_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  win_reason TEXT NULL,
  questions_count INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- RLS POLİTİKALARI (Gizli karakterler %100 izole!)
-- ============================================================================

ALTER TABLE public.whoami_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whoami_player_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whoami_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whoami_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whoami_match_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS whoami_matches_select ON public.whoami_matches;
CREATE POLICY whoami_matches_select ON public.whoami_matches
  FOR SELECT TO authenticated
  USING (
    player1_id = auth.uid()
    OR player2_id = auth.uid()
    OR (phase = 'waiting' AND mode = 'quick')
  );

-- KRİTİK: Gizli karakteri yalnızca seçen oyuncu kendi istemcisinde görebilir!
DROP POLICY IF EXISTS whoami_secrets_select_own ON public.whoami_player_secrets;
CREATE POLICY whoami_secrets_select_own ON public.whoami_player_secrets
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS whoami_turns_select ON public.whoami_turns;
CREATE POLICY whoami_turns_select ON public.whoami_turns
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.whoami_matches m
      WHERE m.id = whoami_turns.match_id
        AND (m.player1_id = auth.uid() OR m.player2_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS whoami_stats_select ON public.whoami_player_stats;
CREATE POLICY whoami_stats_select ON public.whoami_player_stats
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS whoami_history_select ON public.whoami_match_history;
CREATE POLICY whoami_history_select ON public.whoami_match_history
  FOR SELECT TO authenticated
  USING (player1_id = auth.uid() OR player2_id = auth.uid());

-- ============================================================================
-- YARDIMCI FONKSİYONLAR
-- ============================================================================

CREATE OR REPLACE FUNCTION public._whoami_gen_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code TEXT := 'BK';
  i INTEGER;
BEGIN
  FOR i IN 1..4 LOOP
    code := code || substr(chars, 1 + floor(random() * length(chars))::INT, 1);
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public._whoami_finalize_match(
  p_match_id UUID,
  p_winner_id UUID,
  p_reason TEXT
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m public.whoami_matches;
  s1 INTEGER;
  s2 INTEGER;
  q_cnt INTEGER;
  dur INTEGER;
  loser_id UUID;
BEGIN
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase = 'finished' THEN RETURN m; END IF;

  SELECT character_id INTO s1 FROM public.whoami_player_secrets WHERE match_id = p_match_id AND user_id = m.player1_id;
  SELECT character_id INTO s2 FROM public.whoami_player_secrets WHERE match_id = p_match_id AND user_id = m.player2_id;
  SELECT count(*)::INT INTO q_cnt FROM public.whoami_turns WHERE match_id = p_match_id;
  dur := GREATEST(1, EXTRACT(EPOCH FROM (NOW() - COALESCE(m.started_at, m.created_at)))::INT);

  UPDATE public.whoami_matches
  SET phase = 'finished',
      winner_id = p_winner_id,
      win_reason = p_reason,
      revealed_p1_character_id = s1,
      revealed_p2_character_id = s2,
      pending_question_id = NULL,
      pending_question_text = NULL,
      pending_asker_id = NULL,
      finished_at = NOW(),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id
  RETURNING * INTO m;

  IF m.player2_id IS NOT NULL THEN
    INSERT INTO public.whoami_match_history(
      match_id, board_id, player1_id, player2_id, winner_id, win_reason, questions_count, duration_seconds
    ) VALUES (
      m.id, m.board_id, m.player1_id, m.player2_id, p_winner_id, p_reason, q_cnt, dur
    ) ON CONFLICT (match_id) DO NOTHING;

    loser_id := CASE WHEN p_winner_id = m.player1_id THEN m.player2_id ELSE m.player1_id END;

    IF p_winner_id IS NOT NULL THEN
      INSERT INTO public.whoami_player_stats(user_id, wins, total_matches, correct_guesses, win_streak, best_streak)
      VALUES (p_winner_id, 1, 1, CASE WHEN p_reason = 'correct_guess' THEN 1 ELSE 0 END, 1, 1)
      ON CONFLICT (user_id) DO UPDATE SET
        wins = whoami_player_stats.wins + 1,
        total_matches = whoami_player_stats.total_matches + 1,
        correct_guesses = whoami_player_stats.correct_guesses + CASE WHEN p_reason = 'correct_guess' THEN 1 ELSE 0 END,
        win_streak = whoami_player_stats.win_streak + 1,
        best_streak = GREATEST(whoami_player_stats.best_streak, whoami_player_stats.win_streak + 1),
        updated_at = NOW();
    END IF;

    IF loser_id IS NOT NULL THEN
      INSERT INTO public.whoami_player_stats(user_id, losses, total_matches, win_streak)
      VALUES (loser_id, 1, 1, 0)
      ON CONFLICT (user_id) DO UPDATE SET
        losses = whoami_player_stats.losses + 1,
        total_matches = whoami_player_stats.total_matches + 1,
        win_streak = 0,
        updated_at = NOW();
    END IF;
  END IF;

  RETURN m;
END;
$$;

-- ============================================================================
-- RPC'LER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.whoami_create_match(
  p_mode TEXT DEFAULT 'private',
  p_opponent_id UUID DEFAULT NULL,
  p_conversation_id UUID DEFAULT NULL
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  rnd_board INTEGER := 1 + floor(random() * 30)::INT;
  code TEXT;
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  LOOP
    code := public._whoami_gen_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.whoami_matches WHERE room_code = code);
  END LOOP;

  INSERT INTO public.whoami_matches(
    room_code, mode, conversation_id, board_id, player1_id, player2_id, phase
  ) VALUES (
    code,
    CASE WHEN p_mode IN ('quick', 'private', 'invite') THEN p_mode ELSE 'private' END,
    p_conversation_id,
    LEAST(30, GREATEST(1, rnd_board)),
    uid,
    p_opponent_id,
    'waiting'
  ) RETURNING * INTO m;

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_find_quick_match()
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT * INTO m
  FROM public.whoami_matches
  WHERE mode = 'quick'
    AND phase = 'waiting'
    AND player2_id IS NULL
    AND player1_id <> uid
    AND created_at > NOW() - INTERVAL '15 minutes'
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    UPDATE public.whoami_matches
    SET player2_id = uid,
        phase = 'select_character',
        started_at = NOW(),
        version = version + 1,
        updated_at = NOW()
    WHERE id = m.id
    RETURNING * INTO m;
    RETURN m;
  END IF;

  RETURN public.whoami_create_match('quick', NULL, NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_respond_invite(
  p_match_id UUID,
  p_decision TEXT
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase <> 'waiting' THEN RETURN m; END IF;
  IF m.player2_id IS NOT NULL AND m.player2_id <> uid THEN
    RAISE EXCEPTION 'NOT_INVITED';
  END IF;

  IF p_decision = 'decline' THEN
    UPDATE public.whoami_matches
    SET phase = 'cancelled', version = version + 1, updated_at = NOW()
    WHERE id = p_match_id RETURNING * INTO m;
    RETURN m;
  END IF;

  UPDATE public.whoami_matches
  SET player2_id = uid,
      phase = 'select_character',
      started_at = NOW(),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;
  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_join_by_code(p_room_code TEXT)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m
  FROM public.whoami_matches
  WHERE upper(room_code) = upper(trim(p_room_code))
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.player1_id = uid OR m.player2_id = uid THEN RETURN m; END IF;
  IF m.phase <> 'waiting' OR m.player2_id IS NOT NULL THEN RAISE EXCEPTION 'ROOM_FULL'; END IF;

  UPDATE public.whoami_matches
  SET player2_id = uid,
      phase = 'select_character',
      started_at = NOW(),
      version = version + 1,
      updated_at = NOW()
  WHERE id = m.id RETURNING * INTO m;
  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_select_character(
  p_match_id UUID,
  p_character_id INTEGER
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
  is_p1 BOOLEAN;
  both_ready BOOLEAN;
  first_uid UUID;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_character_id < 1 OR p_character_id > 60 THEN RAISE EXCEPTION 'INVALID_CHARACTER'; END IF;

  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase <> 'select_character' THEN RAISE EXCEPTION 'NOT_IN_SELECT_PHASE'; END IF;

  is_p1 := (m.player1_id = uid);
  IF NOT is_p1 AND m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;
  IF (is_p1 AND m.p1_selected) OR (NOT is_p1 AND m.p2_selected) THEN
    RAISE EXCEPTION 'CHARACTER_LOCKED';
  END IF;

  INSERT INTO public.whoami_player_secrets(match_id, user_id, character_id)
  VALUES (p_match_id, uid, p_character_id)
  ON CONFLICT (match_id, user_id) DO NOTHING;

  both_ready := (CASE WHEN is_p1 THEN TRUE ELSE m.p1_selected END)
            AND (CASE WHEN is_p1 THEN m.p2_selected ELSE TRUE END);

  IF both_ready THEN
    first_uid := CASE WHEN random() < 0.5 THEN m.player1_id ELSE m.player2_id END;
    UPDATE public.whoami_matches
    SET p1_selected = TRUE,
        p2_selected = TRUE,
        phase = 'countdown',
        current_turn_user_id = first_uid,
        countdown_ends_at = NOW() + INTERVAL '3.6 seconds',
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_match_id RETURNING * INTO m;
  ELSE
    UPDATE public.whoami_matches
    SET p1_selected = CASE WHEN is_p1 THEN TRUE ELSE p1_selected END,
        p2_selected = CASE WHEN NOT is_p1 THEN TRUE ELSE p2_selected END,
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_match_id RETURNING * INTO m;
  END IF;

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_start_playing(p_match_id UUID)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.player1_id <> uid AND m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;
  IF m.phase <> 'countdown' THEN RETURN m; END IF;
  IF m.countdown_ends_at IS NOT NULL AND NOW() < m.countdown_ends_at - INTERVAL '0.3 seconds' THEN
    RETURN m;
  END IF;

  UPDATE public.whoami_matches
  SET phase = 'playing',
      turn_stage = 'ask',
      turn_number = 1,
      turn_deadline_at = NOW() + INTERVAL '30 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;
  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_ask_question(
  p_match_id UUID,
  p_question_id TEXT,
  p_question_text TEXT
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase <> 'playing' OR m.turn_stage <> 'ask' THEN RAISE EXCEPTION 'NOT_ASK_STAGE'; END IF;
  IF m.current_turn_user_id <> uid THEN RAISE EXCEPTION 'NOT_YOUR_TURN'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.whoami_turns
    WHERE match_id = p_match_id AND asker_id = uid AND question_id = p_question_id
  ) THEN
    RAISE EXCEPTION 'ALREADY_ASKED';
  END IF;

  UPDATE public.whoami_matches
  SET turn_stage = 'answer',
      pending_question_id = p_question_id,
      pending_question_text = left(trim(p_question_text), 180),
      pending_asker_id = uid,
      pending_asked_at = NOW(),
      turn_deadline_at = NOW() + INTERVAL '15 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;

  INSERT INTO public.whoami_player_stats(user_id, questions_asked)
  VALUES (uid, 1)
  ON CONFLICT (user_id) DO UPDATE SET
    questions_asked = whoami_player_stats.questions_asked + 1,
    updated_at = NOW();

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_answer_question(
  p_match_id UUID,
  p_answer TEXT
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
  next_turn UUID;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_answer NOT IN ('yes', 'no') THEN RAISE EXCEPTION 'INVALID_ANSWER'; END IF;

  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase <> 'playing' OR m.turn_stage <> 'answer' OR m.pending_question_id IS NULL THEN
    RAISE EXCEPTION 'NOT_ANSWER_STAGE';
  END IF;
  IF m.player1_id <> uid AND m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;
  IF m.pending_asker_id = uid THEN RAISE EXCEPTION 'CANNOT_ANSWER_OWN'; END IF;

  INSERT INTO public.whoami_turns(
    match_id, turn_number, asker_id, question_id, question_text, answer, created_at, answered_at
  ) VALUES (
    p_match_id, m.turn_number, m.pending_asker_id, m.pending_question_id,
    m.pending_question_text, p_answer, COALESCE(m.pending_asked_at, NOW()), NOW()
  );

  next_turn := CASE WHEN m.pending_asker_id = m.player1_id THEN m.player2_id ELSE m.player1_id END;

  UPDATE public.whoami_matches
  SET turn_stage = 'ask',
      turn_number = turn_number + 1,
      current_turn_user_id = next_turn,
      pending_question_id = NULL,
      pending_question_text = NULL,
      pending_asker_id = NULL,
      pending_asked_at = NULL,
      turn_deadline_at = NOW() + INTERVAL '30 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_make_guess(
  p_match_id UUID,
  p_character_id INTEGER
)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
  is_p1 BOOLEAN;
  opp_id UUID;
  opp_secret INTEGER;
  rem INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_character_id < 1 OR p_character_id > 60 THEN RAISE EXCEPTION 'INVALID_CHARACTER'; END IF;

  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.phase <> 'playing' OR m.turn_stage <> 'ask' THEN RAISE EXCEPTION 'NOT_GUESS_STAGE'; END IF;
  IF m.current_turn_user_id <> uid THEN RAISE EXCEPTION 'NOT_YOUR_TURN'; END IF;

  is_p1 := (m.player1_id = uid);
  opp_id := CASE WHEN is_p1 THEN m.player2_id ELSE m.player1_id END;
  rem := CASE WHEN is_p1 THEN m.p1_guesses_left ELSE m.p2_guesses_left END;
  IF rem <= 0 THEN RAISE EXCEPTION 'NO_GUESSES_LEFT'; END IF;

  SELECT character_id INTO opp_secret
  FROM public.whoami_player_secrets
  WHERE match_id = p_match_id AND user_id = opp_id;

  IF opp_secret = p_character_id THEN
    UPDATE public.whoami_matches
    SET last_guess_json = jsonb_build_object(
      'guesserId', uid,
      'characterId', p_character_id,
      'correct', TRUE,
      'remainingGuesses', rem,
      'atMs', (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT
    )
    WHERE id = p_match_id;
    RETURN public._whoami_finalize_match(p_match_id, uid, 'correct_guess');
  END IF;

  rem := GREATEST(0, rem - 1);

  UPDATE public.whoami_matches
  SET p1_guesses_left = CASE WHEN is_p1 THEN rem ELSE p1_guesses_left END,
      p2_guesses_left = CASE WHEN NOT is_p1 THEN rem ELSE p2_guesses_left END,
      last_guess_json = jsonb_build_object(
        'guesserId', uid,
        'characterId', p_character_id,
        'correct', FALSE,
        'remainingGuesses', rem,
        'atMs', (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT
      )
  WHERE id = p_match_id;

  IF rem = 0 THEN
    RETURN public._whoami_finalize_match(p_match_id, opp_id, 'opponent_out_of_guesses');
  END IF;

  UPDATE public.whoami_matches
  SET turn_stage = 'ask',
      turn_number = turn_number + 1,
      current_turn_user_id = opp_id,
      turn_deadline_at = NOW() + INTERVAL '30 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_claim_timeout(p_match_id UUID)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
  next_turn UUID;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.player1_id <> uid AND m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;
  IF m.phase <> 'playing' THEN RETURN m; END IF;
  IF m.turn_deadline_at IS NULL OR NOW() < m.turn_deadline_at THEN RETURN m; END IF;

  IF m.turn_stage = 'answer' AND m.pending_question_id IS NOT NULL THEN
    INSERT INTO public.whoami_turns(
      match_id, turn_number, asker_id, question_id, question_text, answer, created_at, answered_at
    ) VALUES (
      p_match_id, m.turn_number, m.pending_asker_id, m.pending_question_id,
      m.pending_question_text, 'no', COALESCE(m.pending_asked_at, NOW()), NOW()
    );
    next_turn := CASE WHEN m.pending_asker_id = m.player1_id THEN m.player2_id ELSE m.player1_id END;
  ELSE
    next_turn := CASE WHEN m.current_turn_user_id = m.player1_id THEN m.player2_id ELSE m.player1_id END;
  END IF;

  UPDATE public.whoami_matches
  SET turn_stage = 'ask',
      turn_number = turn_number + 1,
      current_turn_user_id = next_turn,
      pending_question_id = NULL,
      pending_question_text = NULL,
      pending_asker_id = NULL,
      pending_asked_at = NULL,
      turn_deadline_at = NOW() + INTERVAL '30 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_match_id RETURNING * INTO m;

  RETURN m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_request_rematch(p_match_id UUID)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  old_m public.whoami_matches;
  new_m public.whoami_matches;
  rnd_board INTEGER;
  code TEXT;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO old_m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF old_m.player1_id <> uid AND old_m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;

  IF old_m.rematch_match_id IS NOT NULL THEN
    SELECT * INTO new_m FROM public.whoami_matches WHERE id = old_m.rematch_match_id;
    IF FOUND THEN RETURN new_m; END IF;
  END IF;

  -- Rövanş için 30 tahtadan tekrar RASTGELE yeni bir tahta seçilir (eski tahta hariç!)
  LOOP
    rnd_board := 1 + floor(random() * 30)::INT;
    EXIT WHEN rnd_board <> old_m.board_id;
  END LOOP;

  LOOP
    code := public._whoami_gen_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.whoami_matches WHERE room_code = code);
  END LOOP;

  INSERT INTO public.whoami_matches(
    room_code, mode, conversation_id, board_id, player1_id, player2_id, phase, started_at
  ) VALUES (
    code, old_m.mode, old_m.conversation_id, rnd_board,
    old_m.player1_id, old_m.player2_id, 'select_character', NOW()
  ) RETURNING * INTO new_m;

  UPDATE public.whoami_matches
  SET rematch_match_id = new_m.id, version = version + 1, updated_at = NOW()
  WHERE id = old_m.id;

  RETURN new_m;
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_forfeit(p_match_id UUID)
RETURNS public.whoami_matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  m public.whoami_matches;
  opp_id UUID;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO m FROM public.whoami_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'MATCH_NOT_FOUND'; END IF;
  IF m.player1_id <> uid AND m.player2_id <> uid THEN RAISE EXCEPTION 'NOT_A_PLAYER'; END IF;

  IF m.phase = 'waiting' OR m.player2_id IS NULL THEN
    UPDATE public.whoami_matches SET phase = 'cancelled', version = version + 1, updated_at = NOW()
    WHERE id = p_match_id RETURNING * INTO m;
    RETURN m;
  END IF;

  opp_id := CASE WHEN m.player1_id = uid THEN m.player2_id ELSE m.player1_id END;
  RETURN public._whoami_finalize_match(p_match_id, opp_id, 'forfeit');
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_heartbeat(p_match_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN NOW(); END IF;
  UPDATE public.whoami_matches
  SET p1_last_seen_at = CASE WHEN player1_id = uid THEN NOW() ELSE p1_last_seen_at END,
      p2_last_seen_at = CASE WHEN player2_id = uid THEN NOW() ELSE p2_last_seen_at END
  WHERE id = p_match_id AND (player1_id = uid OR player2_id = uid);
  RETURN NOW();
END;
$$;

-- Realtime yayınına ekle
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whoami_matches;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whoami_turns;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END;
$$;
