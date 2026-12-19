-- ============================================================================
-- REKA "DOĞRULUK MU CESARET Mİ?" 3D — ODA OLUŞTURMA & KATILMA DÜZELTMESİ
-- MIGRATION 078 (İdempotent — mevcut veritabanına doğrudan uygulanabilir!)
--
-- Düzeltilen Sorunlar:
--   1. KRİTİK: truthdare_room_players & truthdare_rooms RLS sonsuz döngüsü (42P17)
--   2. Eksik GRANT EXECUTE izinleri & PostgREST schema cache yenilemesi
--   3. Esnek oda kodu eşleştirme (REKA-4821 / REKA4821 / #REKA-4821 / 4821)
--   4. Boş koltuk (seat_index) tahsisi, ayrılan oda sahibinin devri, davet RPC'si
--   5. Tek sorguda güvenilir oda+oyuncu yükleyici RPC (truthdare_get_room_bundle)
-- ============================================================================

-- 1. RLS SONSUZ DÖNGÜSÜNÜ KIRAN SECURITY DEFINER ÜYELİK KONTROLÜ
CREATE OR REPLACE FUNCTION public._td_is_room_member(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.truthdare_room_players
    WHERE room_id = p_room_id
      AND user_id = auth.uid()
      AND status IN ('invited', 'joined')
  )
  OR EXISTS (
    SELECT 1
    FROM public.truthdare_rooms
    WHERE id = p_room_id
      AND host_id = auth.uid()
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
      SELECT 1
      FROM public.truthdare_rooms r
      WHERE r.id = truthdare_room_players.room_id
        AND r.phase = 'lobby'
    )
  );

-- 2. ODA KODU ÜRETİCİ (SECURITY DEFINER + search_path)
CREATE OR REPLACE FUNCTION public._td_gen_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

-- 3. ODA OLUŞTURMA (Sağlamlaştırılmış)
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
  passes INTEGER := GREATEST(0, LEAST(5, COALESCE((p_settings->>'passesPerPlayer')::INT, 2)));
  attempt INTEGER := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  LOOP
    attempt := attempt + 1;
    code := public._td_gen_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.truthdare_rooms WHERE room_code = code) OR attempt > 40;
  END LOOP;

  INSERT INTO public.truthdare_rooms(room_code, conversation_id, host_id, max_players, settings_json)
  VALUES (
    code,
    p_conversation_id,
    uid,
    cap,
    COALESCE(p_settings, '{}'::jsonb) || jsonb_build_object('maxPlayers', cap)
  )
  RETURNING * INTO r;

  INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, is_ready, passes_left, last_seen_at)
  VALUES (r.id, uid, 0, 'joined', TRUE, passes, NOW());

  FOREACH inv_id IN ARRAY COALESCE(p_invite_user_ids, ARRAY[]::UUID[]) LOOP
    IF inv_id IS NOT NULL AND inv_id <> uid AND seat < cap THEN
      INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, passes_left, last_seen_at)
      VALUES (r.id, inv_id, seat, 'invited', passes, NOW())
      ON CONFLICT (room_id, user_id) DO NOTHING;
      seat := seat + 1;
    END IF;
  END LOOP;

  RETURN r;
END;
$$;

-- 4. ODAYA KATILMA (Esnek oda kodu, boş koltuk seçimi, yeniden bağlanma destekli!)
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
  existing_row public.truthdare_room_players;
  norm_code TEXT;
  cur_cnt INTEGER;
  next_seat INTEGER;
  passes INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  IF p_room_id IS NOT NULL THEN
    SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  ELSIF p_room_code IS NOT NULL AND length(trim(p_room_code)) > 0 THEN
    -- Tire, # veya boşluk farkını yoksay (REKA-4821, REKA4821, #REKA-4821 veya 4821)
    norm_code := regexp_replace(upper(trim(p_room_code)), '[^A-Z0-9]', '', 'g');
    IF norm_code ~ '^[0-9]{4}$' THEN
      norm_code := 'REKA' || norm_code;
    END IF;

    SELECT * INTO r
    FROM public.truthdare_rooms
    WHERE regexp_replace(upper(room_code), '[^A-Z0-9]', '', 'g') = norm_code
      AND phase <> 'cancelled'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;
  END IF;

  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase = 'cancelled' THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase = 'finished' THEN RAISE EXCEPTION 'ROOM_ALREADY_FINISHED'; END IF;

  SELECT * INTO existing_row
  FROM public.truthdare_room_players
  WHERE room_id = r.id AND user_id = uid;

  -- Zaten odada ise son görülme saatini güncelle ve odayı dön
  IF FOUND AND existing_row.status = 'joined' THEN
    UPDATE public.truthdare_room_players
    SET last_seen_at = NOW(), is_afk = FALSE
    WHERE room_id = r.id AND user_id = uid;
    RETURN r;
  END IF;

  -- Oyun başlamışsa yalnızca önceden katılmış oyuncu geri dönebilir veya izleyici katılabilir
  IF r.phase <> 'lobby' AND NOT COALESCE(p_as_spectator, FALSE) THEN
    IF FOUND AND existing_row.status = 'left' THEN
      UPDATE public.truthdare_room_players
      SET status = 'joined', is_afk = FALSE, last_seen_at = NOW()
      WHERE room_id = r.id AND user_id = uid;
      UPDATE public.truthdare_rooms SET version = version + 1, updated_at = NOW() WHERE id = r.id RETURNING * INTO r;
      RETURN r;
    END IF;
    RAISE EXCEPTION 'ROOM_ALREADY_STARTED';
  END IF;

  SELECT count(*)::INT INTO cur_cnt
  FROM public.truthdare_room_players
  WHERE room_id = r.id AND status = 'joined' AND is_spectator = FALSE;

  IF NOT COALESCE(p_as_spectator, FALSE) AND cur_cnt >= r.max_players THEN
    RAISE EXCEPTION 'ROOM_FULL';
  END IF;

  -- En küçük boş koltuğu bul (0..11)
  SELECT gs INTO next_seat
  FROM generate_series(0, 11) gs
  WHERE NOT EXISTS (
    SELECT 1 FROM public.truthdare_room_players p
    WHERE p.room_id = r.id AND p.status = 'joined' AND p.seat_index = gs
  )
  ORDER BY gs ASC
  LIMIT 1;
  next_seat := COALESCE(next_seat, LEAST(11, cur_cnt));

  passes := GREATEST(0, LEAST(5, COALESCE((r.settings_json->>'passesPerPlayer')::INT, 2)));

  INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, is_spectator, is_ready, passes_left, last_seen_at)
  VALUES (r.id, uid, next_seat, 'joined', COALESCE(p_as_spectator, FALSE), FALSE, passes, NOW())
  ON CONFLICT (room_id, user_id) DO UPDATE SET
    seat_index = CASE
      WHEN public.truthdare_room_players.status = 'joined' THEN public.truthdare_room_players.seat_index
      ELSE next_seat
    END,
    status = 'joined',
    is_spectator = COALESCE(p_as_spectator, FALSE),
    is_afk = FALSE,
    last_seen_at = NOW();

  UPDATE public.truthdare_rooms
  SET version = version + 1, updated_at = NOW()
  WHERE id = r.id
  RETURNING * INTO r;

  RETURN r;
END;
$$;

-- 5. MEVCUT ODAYA ARKADAŞ DAVET ETME RPC'Sİ (Eksikti!)
CREATE OR REPLACE FUNCTION public.truthdare_invite_player(
  p_room_id UUID,
  p_target_user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  next_seat INTEGER;
  passes INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF NOT public._td_is_room_member(p_room_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF r.phase <> 'lobby' THEN RAISE EXCEPTION 'ROOM_ALREADY_STARTED'; END IF;
  IF p_target_user_id IS NULL OR p_target_user_id = uid THEN RETURN; END IF;

  SELECT gs INTO next_seat
  FROM generate_series(0, 11) gs
  WHERE NOT EXISTS (
    SELECT 1 FROM public.truthdare_room_players p
    WHERE p.room_id = p_room_id AND p.status IN ('joined', 'invited') AND p.seat_index = gs
  )
  ORDER BY gs ASC
  LIMIT 1;
  next_seat := COALESCE(next_seat, 11);
  passes := GREATEST(0, LEAST(5, COALESCE((r.settings_json->>'passesPerPlayer')::INT, 2)));

  INSERT INTO public.truthdare_room_players(room_id, user_id, seat_index, status, is_spectator, is_ready, passes_left, last_seen_at)
  VALUES (p_room_id, p_target_user_id, next_seat, 'invited', FALSE, FALSE, passes, NOW())
  ON CONFLICT (room_id, user_id) DO UPDATE SET
    status = CASE
      WHEN public.truthdare_room_players.status = 'joined' THEN 'joined'
      ELSE 'invited'
    END,
    last_seen_at = NOW();
END;
$$;

-- 6. ODADAN AYRILMA (Oda sahibi devri + boş odayı kapatma)
CREATE OR REPLACE FUNCTION public.truthdare_leave_room(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  remaining_cnt INTEGER;
  new_host UUID;
BEGIN
  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE public.truthdare_room_players
  SET status = 'left', is_ready = FALSE
  WHERE room_id = p_room_id AND user_id = uid;

  SELECT count(*)::INT INTO remaining_cnt
  FROM public.truthdare_room_players
  WHERE room_id = p_room_id AND status = 'joined';

  IF remaining_cnt = 0 THEN
    UPDATE public.truthdare_rooms
    SET phase = 'cancelled', version = version + 1, updated_at = NOW()
    WHERE id = p_room_id;
    RETURN;
  END IF;

  IF r.host_id = uid THEN
    SELECT user_id INTO new_host
    FROM public.truthdare_room_players
    WHERE room_id = p_room_id AND status = 'joined'
    ORDER BY seat_index ASC
    LIMIT 1;

    IF new_host IS NOT NULL THEN
      UPDATE public.truthdare_rooms
      SET host_id = new_host, version = version + 1, updated_at = NOW()
      WHERE id = p_room_id;

      UPDATE public.truthdare_room_players
      SET is_ready = TRUE
      WHERE room_id = p_room_id AND user_id = new_host;
      RETURN;
    END IF;
  END IF;

  UPDATE public.truthdare_rooms
  SET version = version + 1, updated_at = NOW()
  WHERE id = p_room_id;
END;
$$;

-- 7. TEK ÇAĞRIDA GÜVENİLİR ODA + OYUNCULAR YÜKLEYİCİ
CREATE OR REPLACE FUNCTION public.truthdare_get_room_bundle(p_room_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.truthdare_rooms;
  players_arr JSONB;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT * INTO r FROM public.truthdare_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF r.phase <> 'lobby' AND r.host_id <> uid AND NOT public._td_is_room_member(p_room_id) THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.seat_index ASC), '[]'::jsonb)
  INTO players_arr
  FROM public.truthdare_room_players p
  WHERE p.room_id = p_room_id AND p.status = 'joined';

  RETURN jsonb_build_object(
    'room', to_jsonb(r),
    'players', players_arr
  );
END;
$$;

-- 8. TÜM TRUTHDARE RPC FONKSİYONLARINA EXPLICIT GRANT EXECUTE
GRANT EXECUTE ON FUNCTION public._td_is_room_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_create_room(INTEGER, JSONB, UUID[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_join_room(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.truthdare_invite_player(UUID, UUID) TO authenticated;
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
GRANT EXECUTE ON FUNCTION public.truthdare_get_room_bundle(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
