-- ============================================================================
-- REKA "DOĞRULUK MU CESARET Mİ?" 3D — Çok Oyunculu (3–12) Sosyal Parti Oyunu
-- Migration 071: Sunucu otoriteli şişe sonucu, özel görevler, ikili onay,
--                ayrı moderasyon inceleme kuyruğu ve asılsız rapor koruması
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.truthdare_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  conversation_id UUID NULL,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  max_players INTEGER NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 3 AND 12),
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  phase TEXT NOT NULL DEFAULT 'lobby'
    CHECK (phase IN ('lobby', 'spin', 'choose_mode', 'write_prompt', 'perform', 'review', 'round_result', 'finished', 'cancelled')),
  round_number INTEGER NOT NULL DEFAULT 0,
  last_spinner_index INTEGER NOT NULL DEFAULT 0,
  phase_deadline_at TIMESTAMPTZ NULL,
  current_round_json JSONB NULL,
  version INTEGER NOT NULL DEFAULT 1,
  started_at TIMESTAMPTZ NULL,
  finished_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.truthdare_room_players (
  room_id UUID NOT NULL REFERENCES public.truthdare_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seat_index INTEGER NOT NULL CHECK (seat_index BETWEEN 0 AND 11),
  status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('invited', 'joined', 'left', 'declined')),
  is_spectator BOOLEAN NOT NULL DEFAULT FALSE,
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  is_afk BOOLEAN NOT NULL DEFAULT FALSE,
  missed_turns INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  passes_left INTEGER NOT NULL DEFAULT 2,
  streak INTEGER NOT NULL DEFAULT 0,
  max_streak INTEGER NOT NULL DEFAULT 0,
  truth_completed INTEGER NOT NULL DEFAULT 0,
  dare_completed INTEGER NOT NULL DEFAULT 0,
  passes_used INTEGER NOT NULL DEFAULT 0,
  declined_count INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_truthdare_players_user ON public.truthdare_room_players(user_id, status);

-- AYRI MODERASYON KUYRUĞU: Normal "Tamamlanmadı" buraya ASLA yazılmaz;
-- Tek raporla otomatik askıya alma/ceza UYGULANMAZ, yalnızca inceleme kuyruğuna düşer.
CREATE TABLE IF NOT EXISTS public.truthdare_moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.truthdare_rooms(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL DEFAULT 0,
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asker_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  target_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  mode TEXT NULL,
  prompt_text TEXT NULL,
  answer_text TEXT NULL,
  reason TEXT NOT NULL CHECK (reason IN (
    'harassment', 'threat', 'insult', 'inappropriate_content',
    'dangerous_dare', 'personal_info_request', 'cheating', 'spam', 'other'
  )),
  note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'queued_for_review'
    CHECK (status IN ('queued_for_review', 'reviewed_no_action', 'reviewed_action_taken', 'dismissed_false_report')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_truthdare_reports_reporter ON public.truthdare_moderation_reports(reporter_id, created_at);

CREATE TABLE IF NOT EXISTS public.truthdare_player_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  matches_played INTEGER NOT NULL DEFAULT 0,
  truths_completed INTEGER NOT NULL DEFAULT 0,
  dares_completed INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE public.truthdare_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.truthdare_room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.truthdare_moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.truthdare_player_stats ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public._td_is_room_member(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.truthdare_room_players
    WHERE room_id = p_room_id AND user_id = auth.uid() AND status IN ('invited', 'joined')
  )
  OR EXISTS (
    SELECT 1 FROM public.truthdare_rooms
    WHERE id = p_room_id AND host_id = auth.uid()
  );
$$;

DROP POLICY IF EXISTS td_rooms_select ON public.truthdare_rooms;
CREATE POLICY td_rooms_select ON public.truthdare_rooms
  FOR SELECT TO authenticated
  USING (
    phase = 'lobby'
    OR host_id = auth.uid()
    OR public._td_is_room_member(id)
  );

DROP POLICY IF EXISTS td_players_select ON public.truthdare_room_players;
CREATE POLICY td_players_select ON public.truthdare_room_players
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public._td_is_room_member(room_id)
    OR EXISTS (
      SELECT 1 FROM public.truthdare_rooms r
      WHERE r.id = truthdare_room_players.room_id AND r.phase = 'lobby'
    )
  );

DROP POLICY IF EXISTS td_reports_select_own ON public.truthdare_moderation_reports;
CREATE POLICY td_reports_select_own ON public.truthdare_moderation_reports
  FOR SELECT TO authenticated
  USING (reporter_id = auth.uid());

DROP POLICY IF EXISTS td_stats_select ON public.truthdare_player_stats;
CREATE POLICY td_stats_select ON public.truthdare_player_stats
  FOR SELECT TO authenticated USING (TRUE);

-- ============================================================================
-- YARDIMCI & RPC'LER
-- ============================================================================

CREATE OR REPLACE FUNCTION public._td_gen_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  digits TEXT := '';
  i INTEGER;
BEGIN
  FOR i IN 1..4 LOOP
    digits := digits || floor(random() * 10)::INT::TEXT;
  END LOOP;
  RETURN 'REKA-' || digits;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_create_room(
  p_max_players INTEGER DEFAULT 8,
  p_settings JSONB DEFAULT '{}'::jsonb,
  p_invite_user_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_conversation_id UUID DEFAULT NULL
)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  code TEXT;
  r public.truthdare_rooms;
  cap INTEGER := LEAST(12, GREATEST(3, COALESCE(p_max_players, 8)));
  inv_id UUID;
  seat INTEGER := 1;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  LOOP
    code := public._td_gen_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.truthdare_rooms WHERE room_code = code);
  END LOOP;

  INSERT INTO public.truthdare_rooms(room_code, conversation_id, host_id, max_players, settings_json)
  VALUES (code, p_conversation_id, uid, cap, COALESCE(p_settings, '{}'::jsonb))
  RETURNING * INTO r;

  INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, is_ready, passes_left)
  VALUES (r.id, uid, 0, 'joined', TRUE, COALESCE((p_settings->>'passesPerPlayer')::INT, 2));

  FOREACH inv_id IN ARRAY COALESCE(p_invite_user_ids, ARRAY[]::UUID[]) LOOP
    IF inv_id <> uid AND seat < cap THEN
      INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, passes_left)
      VALUES (r.id, inv_id, seat, 'invited', COALESCE((p_settings->>'passesPerPlayer')::INT, 2))
      ON CONFLICT DO NOTHING;
      seat := seat + 1;
    END IF;
  END LOOP;

  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_join_room(
  p_room_id UUID DEFAULT NULL,
  p_room_code TEXT DEFAULT NULL,
  p_as_spectator BOOLEAN DEFAULT FALSE
)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  cur_cnt INTEGER;
  next_seat INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_room_id IS NOT NULL THEN
    SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  ELSIF p_room_code IS NOT NULL AND length(trim(p_room_code)) > 0 THEN
    SELECT * INTO r
    FROM public.truthdare_rooms
    WHERE regexp_replace(upper(room_code), '[^A-Z0-9]', '', 'g') =
      CASE
        WHEN regexp_replace(upper(trim(p_room_code)), '[^A-Z0-9]', '', 'g') ~ '^[0-9]{4}$'
          THEN 'REKA' || regexp_replace(upper(trim(p_room_code)), '[^A-Z0-9]', '', 'g')
        ELSE regexp_replace(upper(trim(p_room_code)), '[^A-Z0-9]', '', 'g')
      END
      AND phase <> 'cancelled'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  IF EXISTS (SELECT 1 FROM public.truthdare_room_players WHERE room_id = r.id AND user_id = uid AND status = 'joined') THEN
    RETURN r;
  END IF;

  IF r.phase <> 'lobby' AND NOT p_as_spectator THEN
    RAISE EXCEPTION 'ROOM_ALREADY_STARTED';
  END IF;

  SELECT count(*)::INT INTO cur_cnt FROM public.truthdare_room_players
  WHERE room_id = r.id AND status = 'joined' AND is_spectator = FALSE;
  IF NOT p_as_spectator AND cur_cnt >= r.max_players THEN
    RAISE EXCEPTION 'ROOM_FULL';
  END IF;

  SELECT COALESCE(MAX(seat_index) + 1, 0) INTO next_seat
  FROM public.truthdare_room_players WHERE room_id = r.id;
  next_seat := LEAST(11, next_seat);

  INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, is_spectator, is_ready, passes_left)
  VALUES (
    r.id, uid, next_seat, 'joined', COALESCE(p_as_spectator, FALSE),
    FALSE, COALESCE((r.settings_json->>'passesPerPlayer')::INT, 2)
  )
  ON CONFLICT (room_id, user_id) DO UPDATE SET
    status = 'joined',
    is_spectator = COALESCE(p_as_spectator, FALSE),
    last_seen_at = NOW();

  UPDATE public.truthdare_rooms SET version = version + 1, updated_at = NOW() WHERE id = r.id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_decline_invite(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.truthdare_room_players SET status = 'declined'
  WHERE room_id = p_room_id AND user_id = auth.uid() AND status = 'invited';
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_update_settings(
  p_room_id UUID,
  p_settings JSONB,
  p_max_players INTEGER DEFAULT NULL
)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.host_id <> uid THEN RAISE EXCEPTION 'ONLY_HOST'; END IF;
  IF r.phase <> 'lobby' THEN RAISE EXCEPTION 'ROOM_ALREADY_STARTED'; END IF;

  UPDATE public.truthdare_rooms
  SET settings_json = COALESCE(p_settings, settings_json),
      max_players = LEAST(12, GREATEST(3, COALESCE(p_max_players, max_players))),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_set_ready(p_room_id UUID, p_ready BOOLEAN)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.truthdare_rooms;
BEGIN
  UPDATE public.truthdare_room_players
  SET is_ready = COALESCE(p_ready, TRUE), last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = auth.uid() AND status = 'joined';

  UPDATE public.truthdare_rooms SET version = version + 1, updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_start_game(p_room_id UUID)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  cnt INTEGER;
  passes INTEGER;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.host_id <> uid THEN RAISE EXCEPTION 'ONLY_HOST'; END IF;

  SELECT count(*)::INT INTO cnt FROM public.truthdare_room_players
  WHERE room_id = p_room_id AND status = 'joined' AND is_spectator = FALSE;
  IF cnt < 3 THEN RAISE EXCEPTION 'NEED_3_PLAYERS'; END IF;

  passes := COALESCE((r.settings_json->>'passesPerPlayer')::INT, 2);

  UPDATE public.truthdare_room_players
  SET score = 0, passes_left = passes, streak = 0, max_streak = 0,
      truth_completed = 0, dare_completed = 0, passes_used = 0,
      declined_count = 0, is_afk = FALSE, missed_turns = 0
  WHERE room_id = p_room_id AND status = 'joined';

  UPDATE public.truthdare_rooms
  SET phase = 'spin',
      round_number = 1,
      last_spinner_index = 0,
      current_round_json = NULL,
      started_at = NOW(),
      finished_at = NULL,
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

-- SUNUCU OTORİTELİ ŞİŞE ÇEVİRME (A ve B'yi yalnızca sunucu belirler!)
CREATE OR REPLACE FUNCTION public.truthdare_spin_bottle(p_room_id UUID)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  active_ids UUID[];
  n INTEGER;
  a_idx INTEGER;
  b_idx INTEGER;
  asker UUID;
  target UUID;
  choose_sec INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'spin' THEN RETURN r; END IF;

  SELECT array_agg(user_id ORDER BY seat_index) INTO active_ids
  FROM public.truthdare_room_players
  WHERE room_id = p_room_id AND status = 'joined' AND is_spectator = FALSE AND is_afk = FALSE;

  n := COALESCE(array_length(active_ids, 1), 0);
  IF n < 2 THEN
    SELECT array_agg(user_id ORDER BY seat_index) INTO active_ids
    FROM public.truthdare_room_players
    WHERE room_id = p_room_id AND status = 'joined' AND is_spectator = FALSE;
    n := COALESCE(array_length(active_ids, 1), 0);
  END IF;
  IF n < 2 THEN RAISE EXCEPTION 'NEED_PLAYERS'; END IF;

  a_idx := 1 + floor(random() * n)::INT;
  b_idx := 1 + floor(random() * (n - 1))::INT;
  IF b_idx >= a_idx THEN b_idx := b_idx + 1; END IF;

  asker := active_ids[a_idx];
  target := active_ids[b_idx];
  choose_sec := COALESCE((r.settings_json->>'chooseSeconds')::INT, 15);

  UPDATE public.truthdare_rooms
  SET phase = 'choose_mode',
      phase_deadline_at = NOW() + make_interval(secs => choose_sec + 4),
      current_round_json = jsonb_build_object(
        'roundNumber', r.round_number,
        'spinnerId', uid,
        'askerId', asker,
        'targetId', target,
        'bottleSeed', 4 + floor(random() * 4)::INT,
        'mode', NULL,
        'promptText', NULL,
        'answerText', NULL,
        'answerIsVoice', FALSE,
        'targetMarkedDone', FALSE,
        'outcome', 'pending',
        'outcomeNote', NULL,
        'pointsAwarded', 0,
        'streakAchieved', 0
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_choose_mode(p_room_id UUID, p_mode TEXT)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  write_sec INTEGER;
BEGIN
  IF p_mode NOT IN ('truth', 'dare') THEN RAISE EXCEPTION 'INVALID_MODE'; END IF;
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'choose_mode' OR (r.current_round_json->>'targetId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_TARGET';
  END IF;

  write_sec := COALESCE((r.settings_json->>'writeSeconds')::INT, 45);
  UPDATE public.truthdare_rooms
  SET phase = 'write_prompt',
      phase_deadline_at = NOW() + make_interval(secs => write_sec),
      current_round_json = jsonb_set(r.current_round_json, '{mode}', to_jsonb(p_mode)),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_submit_prompt(p_room_id UUID, p_prompt TEXT)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  clean TEXT := left(trim(COALESCE(p_prompt, '')), 180);
  m TEXT;
  dur INTEGER;
BEGIN
  IF length(clean) < 4 THEN RAISE EXCEPTION 'PROMPT_TOO_SHORT'; END IF;
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'write_prompt' OR (r.current_round_json->>'askerId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_ASKER';
  END IF;

  m := r.current_round_json->>'mode';
  dur := CASE WHEN m = 'truth'
    THEN COALESCE((r.settings_json->>'answerSeconds')::INT, 60)
    ELSE COALESCE((r.settings_json->>'dareSeconds')::INT, 60)
  END;

  UPDATE public.truthdare_rooms
  SET phase = 'perform',
      phase_deadline_at = NOW() + make_interval(secs => dur),
      current_round_json = r.current_round_json || jsonb_build_object(
        'promptText', clean,
        'answerText', NULL,
        'answerIsVoice', FALSE,
        'targetMarkedDone', FALSE
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_mark_done(
  p_room_id UUID,
  p_answer_text TEXT DEFAULT NULL,
  p_is_voice BOOLEAN DEFAULT FALSE
)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'perform' OR (r.current_round_json->>'targetId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_TARGET';
  END IF;

  UPDATE public.truthdare_rooms
  SET phase = 'review',
      phase_deadline_at = NOW() + INTERVAL '30 seconds',
      current_round_json = r.current_round_json || jsonb_build_object(
        'answerText', left(trim(COALESCE(p_answer_text, '')), 260),
        'answerIsVoice', COALESCE(p_is_voice, FALSE),
        'targetMarkedDone', TRUE
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_use_pass(p_room_id UUID, p_action TEXT DEFAULT 'skip')
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  pl public.truthdare_room_players;
  write_sec INTEGER;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'perform' OR (r.current_round_json->>'targetId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_TARGET';
  END IF;

  SELECT * INTO pl FROM public.truthdare_room_players WHERE room_id = p_room_id AND user_id = uid FOR UPDATE;
  IF pl.passes_left <= 0 THEN RAISE EXCEPTION 'NO_PASSES_LEFT'; END IF;

  UPDATE public.truthdare_room_players
  SET passes_left = passes_left - 1, passes_used = passes_used + 1, streak = 0
  WHERE room_id = p_room_id AND user_id = uid;

  IF p_action = 'rewrite' THEN
    write_sec := COALESCE((r.settings_json->>'writeSeconds')::INT, 45);
    UPDATE public.truthdare_rooms
    SET phase = 'write_prompt',
        phase_deadline_at = NOW() + make_interval(secs => write_sec),
        current_round_json = r.current_round_json || jsonb_build_object('promptText', NULL, 'answerText', NULL, 'targetMarkedDone', FALSE),
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id RETURNING * INTO r;
  ELSE
    UPDATE public.truthdare_rooms
    SET phase = 'round_result',
        phase_deadline_at = NOW() + INTERVAL '4 seconds',
        current_round_json = r.current_round_json || jsonb_build_object(
          'outcome', 'passed', 'outcomeNote', 'Oyuncu pas hakkını kullandı.', 'pointsAwarded', 0
        ),
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id RETURNING * INTO r;
  END IF;

  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_decline_task(p_room_id UUID)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'perform' OR (r.current_round_json->>'targetId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_TARGET';
  END IF;

  UPDATE public.truthdare_room_players
  SET declined_count = declined_count + 1, streak = 0
  WHERE room_id = p_room_id AND user_id = uid;

  UPDATE public.truthdare_rooms
  SET phase = 'round_result',
      phase_deadline_at = NOW() + INTERVAL '4 seconds',
      current_round_json = r.current_round_json || jsonb_build_object(
        'outcome', 'declined', 'outcomeNote', 'Oyuncu görevi reddetti.', 'pointsAwarded', 0
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

-- GÖREV ONAYI: Yalnızca görevi veren A onaylar; approved = FALSE moderasyon kaydı OLUŞTURMAZ!
CREATE OR REPLACE FUNCTION public.truthdare_review_task(p_room_id UUID, p_approved BOOLEAN)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  t_uid UUID;
  m TEXT;
  scoring BOOLEAN;
  pts INTEGER := 0;
  new_streak INTEGER := 0;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase <> 'review' OR (r.current_round_json->>'askerId')::UUID <> uid THEN
    RAISE EXCEPTION 'NOT_ASKER';
  END IF;

  t_uid := (r.current_round_json->>'targetId')::UUID;
  m := r.current_round_json->>'mode';
  scoring := COALESCE((r.settings_json->>'scoringEnabled')::BOOLEAN, TRUE);

  IF COALESCE(p_approved, FALSE) THEN
    pts := CASE WHEN NOT scoring THEN 0 WHEN m = 'dare' THEN 2 ELSE 1 END;
    UPDATE public.truthdare_room_players
    SET score = score + pts,
        streak = streak + 1,
        max_streak = GREATEST(max_streak, streak + 1),
        truth_completed = truth_completed + CASE WHEN m = 'truth' THEN 1 ELSE 0 END,
        dare_completed = dare_completed + CASE WHEN m = 'dare' THEN 1 ELSE 0 END,
        missed_turns = 0
    WHERE room_id = p_room_id AND user_id = t_uid
    RETURNING streak INTO new_streak;

    INSERT INTO public.truthdare_player_stats(user_id, truths_completed, dares_completed, best_streak, total_points)
    VALUES (
      t_uid,
      CASE WHEN m = 'truth' THEN 1 ELSE 0 END,
      CASE WHEN m = 'dare' THEN 1 ELSE 0 END,
      new_streak,
      pts
    )
    ON CONFLICT (user_id) DO UPDATE SET
      truths_completed = truthdare_player_stats.truths_completed + CASE WHEN m = 'truth' THEN 1 ELSE 0 END,
      dares_completed = truthdare_player_stats.dares_completed + CASE WHEN m = 'dare' THEN 1 ELSE 0 END,
      best_streak = GREATEST(truthdare_player_stats.best_streak, new_streak),
      total_points = truthdare_player_stats.total_points + pts,
      updated_at = NOW();
  ELSE
    UPDATE public.truthdare_room_players SET streak = 0
    WHERE room_id = p_room_id AND user_id = t_uid;
  END IF;

  UPDATE public.truthdare_rooms
  SET phase = 'round_result',
      phase_deadline_at = NOW() + INTERVAL '4.5 seconds',
      current_round_json = r.current_round_json || jsonb_build_object(
        'outcome', CASE WHEN p_approved THEN 'completed' ELSE 'not_completed' END,
        'outcomeNote', CASE WHEN p_approved THEN 'Görev tamamlandı.' ELSE 'Görev tamamlanmamış olarak işaretlendi.' END,
        'pointsAwarded', pts,
        'streakAchieved', new_streak
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id RETURNING * INTO r;
  RETURN r;
END;
$$;

-- AYRI MODERASYON RAPORU (Asılsız rapor suistimal koruması + otomatik askıya alma YOK!)
CREATE OR REPLACE FUNCTION public.truthdare_submit_report(
  p_room_id UUID,
  p_reported_user_id UUID,
  p_reason TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  recent_cnt INTEGER;
  rep_id UUID;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF uid = p_reported_user_id THEN RAISE EXCEPTION 'CANNOT_REPORT_SELF'; END IF;

  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  -- Aynı oyuncunun tek maçta spam/asılsız rapor yağdırmasını engelle
  SELECT count(*)::INT INTO recent_cnt
  FROM public.truthdare_moderation_reports
  WHERE room_id = p_room_id AND reporter_id = uid;
  IF recent_cnt >= 3 THEN RAISE EXCEPTION 'REPORT_RATE_LIMITED'; END IF;

  INSERT INTO public.truthdare_moderation_reports(
    room_id, round_number, reporter_id, reported_user_id,
    asker_id, target_id, mode, prompt_text, answer_text, reason, note, status
  ) VALUES (
    p_room_id,
    COALESCE(r.round_number, 0),
    uid,
    p_reported_user_id,
    NULLIF(r.current_round_json->>'askerId', '')::UUID,
    NULLIF(r.current_round_json->>'targetId', '')::UUID,
    r.current_round_json->>'mode',
    r.current_round_json->>'promptText',
    r.current_round_json->>'answerText',
    p_reason,
    left(trim(COALESCE(p_note, '')), 200),
    'queued_for_review'
  ) RETURNING id INTO rep_id;

  RETURN rep_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_advance_round(p_room_id UUID, p_force_finish BOOLEAN DEFAULT FALSE)
RETURNS public.truthdare_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  lim INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  IF p_force_finish AND r.host_id = uid THEN
    UPDATE public.truthdare_rooms
    SET phase = 'finished', finished_at = NOW(), version = version + 1, updated_at = NOW()
    WHERE id = p_room_id RETURNING * INTO r;
    RETURN r;
  END IF;

  IF r.phase <> 'round_result' THEN RETURN r; END IF;
  lim := COALESCE((r.settings_json->>'totalRounds')::INT, 10);

  IF lim > 0 AND r.round_number >= lim THEN
    UPDATE public.truthdare_rooms
    SET phase = 'finished', finished_at = NOW(), version = version + 1, updated_at = NOW()
    WHERE id = p_room_id RETURNING * INTO r;
  ELSE
    UPDATE public.truthdare_rooms
    SET phase = 'spin',
        round_number = round_number + 1,
        last_spinner_index = last_spinner_index + 1,
        current_round_json = NULL,
        phase_deadline_at = NULL,
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id RETURNING * INTO r;
  END IF;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_leave_room(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.truthdare_room_players SET status = 'left'
  WHERE room_id = p_room_id AND user_id = auth.uid();
  UPDATE public.truthdare_rooms SET version = version + 1, updated_at = NOW()
  WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_heartbeat(p_room_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.truthdare_room_players SET last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = auth.uid();
  RETURN NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.truthdare_list_open_rooms(p_limit INTEGER DEFAULT 10)
RETURNS TABLE(
  id UUID,
  room_code TEXT,
  host_id UUID,
  max_players INTEGER,
  player_count BIGINT,
  settings_json JSONB,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.room_code, r.host_id, r.max_players,
         count(p.user_id) AS player_count, r.settings_json, r.created_at
  FROM public.truthdare_rooms r
  JOIN public.truthdare_room_players p
    ON p.room_id = r.id AND p.status = 'joined' AND p.is_spectator = FALSE
  WHERE r.phase = 'lobby'
    AND r.created_at > NOW() - INTERVAL '3 hours'
  GROUP BY r.id
  HAVING count(p.user_id) < r.max_players
  ORDER BY r.created_at DESC
  LIMIT LEAST(20, GREATEST(1, COALESCE(p_limit, 10)));
$$;

-- Realtime & İzinler
GRANT EXECUTE ON FUNCTION public._td_is_room_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_create_room(INTEGER, JSONB, UUID[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_join_room(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_decline_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_update_settings(UUID, JSONB, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_set_ready(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_start_game(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_spin_bottle(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_choose_mode(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_submit_prompt(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_mark_done(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_use_pass(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_decline_task(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_review_task(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_submit_report(UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_advance_round(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_leave_room(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_heartbeat(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_list_open_rooms(INTEGER) TO authenticated;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.truthdare_rooms;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.truthdare_room_players;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END;
$$;

NOTIFY pgrst, 'reload schema';
