-- ============================================================================
-- REKA VELOCITY 3D — ONLINE ARCADE ARABA YARIŞI (2–10 OYUNCU GERÇEK ZAMANLI)
-- Migration 079: Garaj, 40 Araç & Özelleştirme, 20 Pist, Eşleştirme (Hızlı /
-- Dereceli / Özel Oda / Turnuva), 8 Yarış Modu, Sunucu Otoriteli Anti-Cheat,
-- 30sn Reconnect Sistemi, Ödül & Rank Motoru ve Reka Sosyal Entegrasyonu
-- ============================================================================

-- 1. OYUNCU YARIŞ PROFİLİ, EKONOMİ, RANK VE CANLI DURUM ("Yarışta")
CREATE TABLE IF NOT EXISTS public.racing_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  xp BIGINT NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  coins BIGINT NOT NULL DEFAULT 25000 CHECK (coins >= 0),
  gems BIGINT NOT NULL DEFAULT 3250 CHECK (gems >= 0),
  mmr INTEGER NOT NULL DEFAULT 1000 CHECK (mmr >= 0),
  rank_tier TEXT NOT NULL DEFAULT 'bronze'
    CHECK (rank_tier IN ('bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'elite')),
  selected_vehicle_id TEXT NOT NULL DEFAULT 'vortex_s1',
  unlocked_vehicles TEXT[] NOT NULL DEFAULT ARRAY[
    'vortex_s1', 'nova_gt', 'striker_r', 'titan_xr',
    'tempest', 'mirage', 'comet', 'reka_one'
  ]::TEXT[],
  recent_tracks TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  races_played INTEGER NOT NULL DEFAULT 0,
  races_won INTEGER NOT NULL DEFAULT 0,
  podiums INTEGER NOT NULL DEFAULT 0,
  clean_races INTEGER NOT NULL DEFAULT 0,
  total_drift_meters DOUBLE PRECISION NOT NULL DEFAULT 0,
  top_speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  near_misses INTEGER NOT NULL DEFAULT 0,
  cosmetic_xp BIGINT NOT NULL DEFAULT 0,
  active_room_id UUID NULL,
  presence_status TEXT NOT NULL DEFAULT 'offline'
    CHECK (presence_status IN ('offline', 'garage', 'in_lobby', 'in_race')),
  presence_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_racing_profiles_mmr ON public.racing_profiles(mmr DESC);
CREATE INDEX IF NOT EXISTS idx_racing_profiles_presence ON public.racing_profiles(presence_status, presence_updated_at DESC);

-- 2. ARAÇ ÖZELLEŞTİRME (18 KOZMETİK SLOT — PERFORMANSI ETKİLEMEZ)
CREATE TABLE IF NOT EXISTS public.racing_vehicle_customizations (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL,
  vehicle_xp BIGINT NOT NULL DEFAULT 0 CHECK (vehicle_xp >= 0),
  customization_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, vehicle_id)
);

-- 3. ÖZEL TURNUVA SİSTEMİ
CREATE TABLE IF NOT EXISTS public.racing_tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_code TEXT NOT NULL UNIQUE,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Reka Grand Prix',
  max_players INTEGER NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 10),
  track_ids TEXT[] NOT NULL DEFAULT ARRAY['neon_metropol', 'tokyo_gecesi', 'volkan']::TEXT[],
  current_stage INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'lobby'
    CHECK (status IN ('lobby', 'active', 'finished', 'cancelled')),
  standings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. YARIŞ ODALARI (2–10 GERÇEK ZAMANLI OYUNCU + BOT + SEYİRCİ)
CREATE TABLE IF NOT EXISTS public.racing_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  room_password TEXT NULL,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  queue_type TEXT NOT NULL DEFAULT 'quick'
    CHECK (queue_type IN ('quick', 'ranked', 'friends', 'private', 'tournament')),
  tournament_id UUID NULL REFERENCES public.racing_tournaments(id) ON DELETE SET NULL,
  rematch_of_room_id UUID NULL,
  next_rematch_room_id UUID NULL,
  conversation_id UUID NULL,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL DEFAULT 'neon_metropol',
  race_mode TEXT NOT NULL DEFAULT 'classic'
    CHECK (race_mode IN (
      'classic', 'checkpoint', 'elimination', 'time_attack',
      'team', 'knockout', 'endurance', 'drift_race'
    )),
  lap_count INTEGER NOT NULL DEFAULT 3 CHECK (lap_count BETWEEN 1 AND 15),
  max_players INTEGER NOT NULL DEFAULT 10 CHECK (max_players BETWEEN 2 AND 10),
  vehicle_class_filter TEXT NOT NULL DEFAULT 'ALL',
  weather TEXT NOT NULL DEFAULT 'clear'
    CHECK (weather IN ('clear', 'rain', 'storm', 'fog', 'snow', 'dynamic')),
  time_of_day TEXT NOT NULL DEFAULT 'night'
    CHECK (time_of_day IN ('day', 'sunset', 'night')),
  nitro_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  collisions_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  performance_equalized BOOLEAN NOT NULL DEFAULT FALSE,
  ai_bots_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_difficulty TEXT NOT NULL DEFAULT 'normal'
    CHECK (ai_difficulty IN ('easy', 'normal', 'hard', 'expert')),
  allow_spectators BOOLEAN NOT NULL DEFAULT TRUE,
  mmr_average INTEGER NOT NULL DEFAULT 1000,
  phase TEXT NOT NULL DEFAULT 'lobby'
    CHECK (phase IN ('lobby', 'countdown', 'racing', 'finishing', 'finished', 'cancelled')),
  countdown_started_at TIMESTAMPTZ NULL,
  race_started_at TIMESTAMPTZ NULL,
  first_finished_at TIMESTAMPTZ NULL,
  finish_deadline_at TIMESTAMPTZ NULL,
  finished_at TIMESTAMPTZ NULL,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  results_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_racing_rooms_matchmaking
  ON public.racing_rooms(phase, is_public, queue_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_racing_rooms_host
  ON public.racing_rooms(host_id, created_at DESC);

-- 5. ODADAKİ YARIŞÇILAR, CHECKPOINT DOĞRULAMASI VE 30SN RECONNECT DURUMU
CREATE TABLE IF NOT EXISTS public.racing_room_players (
  room_id UUID NOT NULL REFERENCES public.racing_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  grid_slot INTEGER NOT NULL DEFAULT 0 CHECK (grid_slot BETWEEN 0 AND 15),
  team_id INTEGER NULL CHECK (team_id IN (1, 2)),
  status TEXT NOT NULL DEFAULT 'joined'
    CHECK (status IN ('invited', 'joined', 'disconnected', 'finished', 'eliminated', 'left', 'declined')),
  is_spectator BOOLEAN NOT NULL DEFAULT FALSE,
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_id TEXT NOT NULL DEFAULT 'vortex_s1',
  customization_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  current_lap INTEGER NOT NULL DEFAULT 1,
  current_checkpoint INTEGER NOT NULL DEFAULT 0,
  track_progress DOUBLE PRECISION NOT NULL DEFAULT 0,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  nitro_amount DOUBLE PRECISION NOT NULL DEFAULT 60,
  drift_meters DOUBLE PRECISION NOT NULL DEFAULT 0,
  near_misses INTEGER NOT NULL DEFAULT 0,
  clean_sections INTEGER NOT NULL DEFAULT 0,
  top_speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  finish_position INTEGER NULL,
  finish_time_ms INTEGER NULL,
  best_lap_ms INTEGER NULL,
  reward_coins INTEGER NOT NULL DEFAULT 0,
  reward_xp INTEGER NOT NULL DEFAULT 0,
  mmr_delta INTEGER NOT NULL DEFAULT 0,
  anti_cheat_flags INTEGER NOT NULL DEFAULT 0,
  last_checkpoint_at TIMESTAMPTZ NULL,
  disconnected_at TIMESTAMPTZ NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_racing_room_players_user
  ON public.racing_room_players(user_id, status);

-- 6. YARIŞ GEÇMİŞİ
CREATE TABLE IF NOT EXISTS public.racing_match_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.racing_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL,
  race_mode TEXT NOT NULL,
  queue_type TEXT NOT NULL,
  vehicle_id TEXT NOT NULL,
  finish_position INTEGER NOT NULL,
  total_racers INTEGER NOT NULL DEFAULT 2,
  finish_time_ms INTEGER NULL,
  best_lap_ms INTEGER NULL,
  top_speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  drift_meters DOUBLE PRECISION NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  mmr_delta INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_racing_history_user
  ON public.racing_match_history(user_id, created_at DESC);

-- ============================================================================
-- RLS VE GÜVENLİK POLİTİKALARI (SONSUZ DÖNGÜSÜZ SECURITY DEFINER YARDIMCISI)
-- ============================================================================

ALTER TABLE public.racing_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.racing_vehicle_customizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.racing_tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.racing_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.racing_room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.racing_match_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public._racing_is_room_member(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.racing_room_players
    WHERE room_id = p_room_id
      AND user_id = (SELECT auth.uid())
      AND status IN ('invited', 'joined', 'disconnected', 'finished', 'eliminated')
  )
  OR EXISTS (
    SELECT 1
    FROM public.racing_rooms
    WHERE id = p_room_id
      AND host_id = (SELECT auth.uid())
  );
$$;

DROP POLICY IF EXISTS racing_profiles_select ON public.racing_profiles;
CREATE POLICY racing_profiles_select ON public.racing_profiles
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS racing_profiles_update_own ON public.racing_profiles;
CREATE POLICY racing_profiles_update_own ON public.racing_profiles
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS racing_custom_select ON public.racing_vehicle_customizations;
CREATE POLICY racing_custom_select ON public.racing_vehicle_customizations
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS racing_tournaments_select ON public.racing_tournaments;
CREATE POLICY racing_tournaments_select ON public.racing_tournaments
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS racing_rooms_select ON public.racing_rooms;
CREATE POLICY racing_rooms_select ON public.racing_rooms
  FOR SELECT TO authenticated
  USING (
    is_public = TRUE
    OR phase = 'lobby'
    OR host_id = (SELECT auth.uid())
    OR public._racing_is_room_member(id)
  );

DROP POLICY IF EXISTS racing_room_players_select ON public.racing_room_players;
CREATE POLICY racing_room_players_select ON public.racing_room_players
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public._racing_is_room_member(room_id)
    OR EXISTS (
      SELECT 1 FROM public.racing_rooms r
      WHERE r.id = racing_room_players.room_id
        AND (r.is_public = TRUE OR r.phase = 'lobby')
    )
  );

DROP POLICY IF EXISTS racing_history_select ON public.racing_match_history;
CREATE POLICY racing_history_select ON public.racing_match_history
  FOR SELECT TO authenticated USING (TRUE);

-- ============================================================================
-- YARDIMCI FONKSİYONLAR (ODA KODU VE RANK HESAPLAMA)
-- ============================================================================

CREATE OR REPLACE FUNCTION public._racing_gen_code(p_prefix TEXT DEFAULT 'RACE')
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
  RETURN COALESCE(NULLIF(trim(upper(p_prefix)), ''), 'RACE') || '-' || digits;
END;
$$;

CREATE OR REPLACE FUNCTION public._racing_rank_for_mmr(p_mmr INTEGER)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_mmr >= 2400 THEN 'elite'
    WHEN p_mmr >= 2050 THEN 'master'
    WHEN p_mmr >= 1750 THEN 'diamond'
    WHEN p_mmr >= 1500 THEN 'platinum'
    WHEN p_mmr >= 1250 THEN 'gold'
    WHEN p_mmr >= 1050 THEN 'silver'
    ELSE 'bronze'
  END;
$$;

-- ============================================================================
-- 1. GARAJ, PROFİL & ÖZELLEŞTİRME RPC'LERİ
-- ============================================================================

CREATE OR REPLACE FUNCTION public.racing_get_or_init_profile()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
  custs JSONB;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  INSERT INTO public.racing_profiles(user_id, presence_status, presence_updated_at)
  VALUES (uid, 'garage', NOW())
  ON CONFLICT (user_id) DO UPDATE SET
    presence_status = CASE
      WHEN public.racing_profiles.active_room_id IS NOT NULL THEN public.racing_profiles.presence_status
      ELSE 'garage'
    END,
    presence_updated_at = NOW()
  RETURNING * INTO prof;

  SELECT COALESCE(
    jsonb_object_agg(vehicle_id, jsonb_build_object(
      'vehicleXp', vehicle_xp,
      'customization', customization_json
    )),
    '{}'::jsonb
  )
  INTO custs
  FROM public.racing_vehicle_customizations
  WHERE user_id = uid;

  RETURN jsonb_build_object(
    'profile', to_jsonb(prof),
    'customizations', custs
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_save_customization(
  p_vehicle_id TEXT,
  p_customization JSONB DEFAULT '{}'::jsonb,
  p_select_vehicle BOOLEAN DEFAULT TRUE
)
RETURNS public.racing_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_vehicle_id IS NULL OR length(trim(p_vehicle_id)) = 0 THEN
    RAISE EXCEPTION 'INVALID_VEHICLE';
  END IF;

  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.racing_vehicle_customizations(user_id, vehicle_id, customization_json, updated_at)
  VALUES (uid, trim(p_vehicle_id), COALESCE(p_customization, '{}'::jsonb), NOW())
  ON CONFLICT (user_id, vehicle_id) DO UPDATE SET
    customization_json = COALESCE(p_customization, '{}'::jsonb),
    updated_at = NOW();

  IF COALESCE(p_select_vehicle, TRUE) THEN
    UPDATE public.racing_profiles
    SET selected_vehicle_id = trim(p_vehicle_id),
        updated_at = NOW()
    WHERE user_id = uid
      AND trim(p_vehicle_id) = ANY(unlocked_vehicles)
    RETURNING * INTO prof;
  END IF;

  IF prof.user_id IS NULL THEN
    SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid;
  END IF;

  RETURN prof;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_unlock_vehicle(
  p_vehicle_id TEXT,
  p_coin_cost INTEGER DEFAULT 0
)
RETURNS public.racing_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
  cost BIGINT := GREATEST(0, COALESCE(p_coin_cost, 0));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid FOR UPDATE;

  IF trim(p_vehicle_id) = ANY(prof.unlocked_vehicles) THEN
    UPDATE public.racing_profiles
    SET selected_vehicle_id = trim(p_vehicle_id), updated_at = NOW()
    WHERE user_id = uid
    RETURNING * INTO prof;
    RETURN prof;
  END IF;

  IF prof.coins < cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_COINS';
  END IF;

  UPDATE public.racing_profiles
  SET coins = coins - cost,
      unlocked_vehicles = array_append(unlocked_vehicles, trim(p_vehicle_id)),
      selected_vehicle_id = trim(p_vehicle_id),
      updated_at = NOW()
  WHERE user_id = uid
  RETURNING * INTO prof;

  RETURN prof;
END;
$$;

-- ============================================================================
-- 2. ODA OLUŞTURMA, ÖZEL ODA, EŞLEŞTİRME & RECONNECT RPC'LERİ
-- ============================================================================

CREATE OR REPLACE FUNCTION public.racing_create_room(
  p_track_id TEXT DEFAULT 'neon_metropol',
  p_race_mode TEXT DEFAULT 'classic',
  p_lap_count INTEGER DEFAULT 3,
  p_max_players INTEGER DEFAULT 10,
  p_queue_type TEXT DEFAULT 'private',
  p_is_public BOOLEAN DEFAULT FALSE,
  p_custom_code TEXT DEFAULT NULL,
  p_room_password TEXT DEFAULT NULL,
  p_nitro_enabled BOOLEAN DEFAULT TRUE,
  p_collisions_enabled BOOLEAN DEFAULT TRUE,
  p_vehicle_class_filter TEXT DEFAULT 'ALL',
  p_weather TEXT DEFAULT 'clear',
  p_time_of_day TEXT DEFAULT 'night',
  p_ai_bots_enabled BOOLEAN DEFAULT TRUE,
  p_ai_difficulty TEXT DEFAULT 'normal',
  p_performance_equalized BOOLEAN DEFAULT FALSE,
  p_allow_spectators BOOLEAN DEFAULT TRUE,
  p_vehicle_id TEXT DEFAULT 'vortex_s1',
  p_customization JSONB DEFAULT '{}'::jsonb,
  p_invite_user_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_conversation_id UUID DEFAULT NULL
)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
  code TEXT;
  r public.racing_rooms;
  cap INTEGER := LEAST(10, GREATEST(2, COALESCE(p_max_players, 10)));
  laps INTEGER := LEAST(15, GREATEST(1, COALESCE(p_lap_count, 3)));
  inv_id UUID;
  slot INTEGER := 1;
  attempt INTEGER := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid;

  IF p_custom_code IS NOT NULL AND length(regexp_replace(upper(trim(p_custom_code)), '[^A-Z0-9-]', '', 'g')) >= 4 THEN
    code := regexp_replace(upper(trim(p_custom_code)), '[^A-Z0-9-]', '', 'g');
    IF EXISTS (SELECT 1 FROM public.racing_rooms WHERE room_code = code AND phase NOT IN ('finished', 'cancelled')) THEN
      code := NULL;
    END IF;
  END IF;

  IF code IS NULL THEN
    LOOP
      attempt := attempt + 1;
      code := public._racing_gen_code('RACE');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.racing_rooms WHERE room_code = code) OR attempt > 40;
    END LOOP;
  END IF;

  INSERT INTO public.racing_rooms(
    room_code, room_password, is_public, queue_type, conversation_id, host_id,
    track_id, race_mode, lap_count, max_players, vehicle_class_filter,
    weather, time_of_day, nitro_enabled, collisions_enabled, performance_equalized,
    ai_bots_enabled, ai_difficulty, allow_spectators, mmr_average
  )
  VALUES (
    code,
    NULLIF(trim(COALESCE(p_room_password, '')), ''),
    COALESCE(p_is_public, p_queue_type IN ('quick', 'ranked')),
    COALESCE(p_queue_type, 'private'),
    p_conversation_id,
    uid,
    COALESCE(NULLIF(trim(p_track_id), ''), 'neon_metropol'),
    COALESCE(p_race_mode, 'classic'),
    laps,
    cap,
    COALESCE(p_vehicle_class_filter, 'ALL'),
    COALESCE(p_weather, 'clear'),
    COALESCE(p_time_of_day, 'night'),
    COALESCE(p_nitro_enabled, TRUE),
    COALESCE(p_collisions_enabled, TRUE),
    COALESCE(p_performance_equalized, FALSE),
    COALESCE(p_ai_bots_enabled, TRUE),
    COALESCE(p_ai_difficulty, 'normal'),
    COALESCE(p_allow_spectators, TRUE),
    COALESCE(prof.mmr, 1000)
  )
  RETURNING * INTO r;

  INSERT INTO public.racing_room_players(
    room_id, user_id, grid_slot, team_id, status, is_spectator, is_ready,
    vehicle_id, customization_json, last_seen_at
  )
  VALUES (
    r.id, uid, 0, CASE WHEN r.race_mode = 'team' THEN 1 ELSE NULL END,
    'joined', FALSE, TRUE,
    COALESCE(NULLIF(trim(p_vehicle_id), ''), prof.selected_vehicle_id, 'vortex_s1'),
    COALESCE(p_customization, '{}'::jsonb),
    NOW()
  );

  UPDATE public.racing_profiles
  SET active_room_id = r.id,
      presence_status = 'in_lobby',
      presence_updated_at = NOW()
  WHERE user_id = uid;

  FOREACH inv_id IN ARRAY COALESCE(p_invite_user_ids, ARRAY[]::UUID[]) LOOP
    IF inv_id IS NOT NULL AND inv_id <> uid AND slot < cap THEN
      INSERT INTO public.racing_room_players(
        room_id, user_id, grid_slot, team_id, status, is_spectator, is_ready, last_seen_at
      )
      VALUES (
        r.id, inv_id, slot,
        CASE WHEN r.race_mode = 'team' THEN ((slot % 2) + 1) ELSE NULL END,
        'invited', FALSE, FALSE, NOW()
      )
      ON CONFLICT (room_id, user_id) DO NOTHING;
      slot := slot + 1;
    END IF;
  END LOOP;

  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_join_room(
  p_room_id UUID DEFAULT NULL,
  p_room_code TEXT DEFAULT NULL,
  p_room_password TEXT DEFAULT NULL,
  p_as_spectator BOOLEAN DEFAULT FALSE,
  p_vehicle_id TEXT DEFAULT NULL,
  p_customization JSONB DEFAULT NULL
)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
  r public.racing_rooms;
  existing_p public.racing_room_players;
  norm_code TEXT;
  cur_cnt INTEGER;
  next_slot INTEGER;
  chosen_vehicle TEXT;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid;
  chosen_vehicle := COALESCE(NULLIF(trim(COALESCE(p_vehicle_id, '')), ''), prof.selected_vehicle_id, 'vortex_s1');

  IF p_room_id IS NOT NULL THEN
    SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  ELSIF p_room_code IS NOT NULL AND length(trim(p_room_code)) > 0 THEN
    norm_code := regexp_replace(upper(trim(p_room_code)), '[^A-Z0-9]', '', 'g');
    IF norm_code ~ '^[0-9]{4}$' THEN
      norm_code := 'RACE' || norm_code;
    END IF;
    SELECT * INTO r
    FROM public.racing_rooms
    WHERE (
      regexp_replace(upper(room_code), '[^A-Z0-9]', '', 'g') = norm_code
      OR regexp_replace(upper(room_code), '^REKA', 'RACE') = norm_code
    )
      AND phase <> 'cancelled'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;
  END IF;

  IF NOT FOUND OR r.id IS NULL THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase = 'cancelled' THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.phase = 'finished' THEN RAISE EXCEPTION 'ROOM_ALREADY_FINISHED'; END IF;

  SELECT * INTO existing_p
  FROM public.racing_room_players
  WHERE room_id = r.id AND user_id = uid;

  -- Zaten odada veya 30 saniyelik RECONNECT süresi içinde geri dönen oyuncu
  IF FOUND AND existing_p.status IN ('joined', 'disconnected', 'finished', 'eliminated') THEN
    IF existing_p.status = 'disconnected' THEN
      UPDATE public.racing_room_players
      SET status = 'joined',
          disconnected_at = NULL,
          last_seen_at = NOW()
      WHERE room_id = r.id AND user_id = uid;
    ELSE
      UPDATE public.racing_room_players
      SET last_seen_at = NOW(),
          disconnected_at = NULL,
          vehicle_id = CASE WHEN r.phase = 'lobby' THEN chosen_vehicle ELSE vehicle_id END,
          customization_json = CASE
            WHEN r.phase = 'lobby' AND p_customization IS NOT NULL THEN p_customization
            ELSE customization_json
          END
      WHERE room_id = r.id AND user_id = uid;
    END IF;

    UPDATE public.racing_profiles
    SET active_room_id = r.id,
        presence_status = CASE WHEN r.phase = 'lobby' THEN 'in_lobby' ELSE 'in_race' END,
        presence_updated_at = NOW()
    WHERE user_id = uid;

    RETURN r;
  END IF;

  -- Şifre kontrolü (davetli değilse ve şifre varsa)
  IF r.room_password IS NOT NULL AND length(r.room_password) > 0 THEN
    IF NOT (FOUND AND existing_p.status = 'invited') THEN
      IF COALESCE(trim(p_room_password), '') <> r.room_password THEN
        RAISE EXCEPTION 'WRONG_ROOM_PASSWORD';
      END IF;
    END IF;
  END IF;

  -- Yarış başlamışsa yeni yarışçı giremez; seyirci açıksa seyirci olarak girebilir
  IF r.phase <> 'lobby' THEN
    IF COALESCE(p_as_spectator, FALSE) AND r.allow_spectators THEN
      INSERT INTO public.racing_room_players(
        room_id, user_id, grid_slot, status, is_spectator, is_ready, vehicle_id, last_seen_at
      )
      VALUES (r.id, uid, 15, 'joined', TRUE, FALSE, chosen_vehicle, NOW())
      ON CONFLICT (room_id, user_id) DO UPDATE SET
        status = 'joined', is_spectator = TRUE, disconnected_at = NULL, last_seen_at = NOW();
      RETURN r;
    END IF;
    RAISE EXCEPTION 'RACE_ALREADY_STARTED';
  END IF;

  SELECT count(*)::INT INTO cur_cnt
  FROM public.racing_room_players
  WHERE room_id = r.id AND status IN ('joined', 'disconnected') AND is_spectator = FALSE;

  IF NOT COALESCE(p_as_spectator, FALSE) AND cur_cnt >= r.max_players THEN
    RAISE EXCEPTION 'ROOM_FULL';
  END IF;

  SELECT gs INTO next_slot
  FROM generate_series(0, 9) gs
  WHERE NOT EXISTS (
    SELECT 1 FROM public.racing_room_players p
    WHERE p.room_id = r.id AND p.status IN ('joined', 'disconnected') AND p.is_spectator = FALSE AND p.grid_slot = gs
  )
  ORDER BY gs ASC
  LIMIT 1;
  next_slot := COALESCE(next_slot, LEAST(9, cur_cnt));

  INSERT INTO public.racing_room_players(
    room_id, user_id, grid_slot, team_id, status, is_spectator, is_ready,
    vehicle_id, customization_json, last_seen_at
  )
  VALUES (
    r.id,
    uid,
    CASE WHEN COALESCE(p_as_spectator, FALSE) THEN 15 ELSE next_slot END,
    CASE WHEN r.race_mode = 'team' AND NOT COALESCE(p_as_spectator, FALSE) THEN ((next_slot % 2) + 1) ELSE NULL END,
    'joined',
    COALESCE(p_as_spectator, FALSE),
    FALSE,
    chosen_vehicle,
    COALESCE(p_customization, '{}'::jsonb),
    NOW()
  )
  ON CONFLICT (room_id, user_id) DO UPDATE SET
    grid_slot = CASE WHEN COALESCE(p_as_spectator, FALSE) THEN 15 ELSE next_slot END,
    status = 'joined',
    is_spectator = COALESCE(p_as_spectator, FALSE),
    vehicle_id = chosen_vehicle,
    customization_json = COALESCE(p_customization, public.racing_room_players.customization_json),
    disconnected_at = NULL,
    last_seen_at = NOW();

  UPDATE public.racing_profiles
  SET active_room_id = r.id,
      presence_status = 'in_lobby',
      presence_updated_at = NOW()
  WHERE user_id = uid;

  UPDATE public.racing_rooms
  SET version = version + 1, updated_at = NOW()
  WHERE id = r.id
  RETURNING * INTO r;

  RETURN r;
END;
$$;

-- HIZLI YARIŞ & DERECELİ EŞLEŞTİRME (6–10 OYUNCU HEDEFLİ, SON 3 HARİTAYI HARİÇ TUTAR)
CREATE OR REPLACE FUNCTION public.racing_matchmake(
  p_queue_type TEXT DEFAULT 'quick',
  p_preferred_track TEXT DEFAULT NULL,
  p_race_mode TEXT DEFAULT 'classic',
  p_lap_count INTEGER DEFAULT 3,
  p_vehicle_id TEXT DEFAULT NULL,
  p_customization JSONB DEFAULT '{}'::jsonb
)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  prof public.racing_profiles;
  candidate_id UUID;
  r public.racing_rooms;
  qtype TEXT := CASE WHEN p_queue_type = 'ranked' THEN 'ranked' ELSE 'quick' END;
  all_tracks TEXT[] := ARRAY[
    'neon_metropol', 'col_firtinasi', 'karli_zirve', 'tokyo_gecesi', 'volkan',
    'orman_tapinagi', 'sahil_sehri', 'siber_tunel', 'kanyon', 'yagmurlu_sehir',
    'endustri_bolgesi', 'yuksek_gokyuzu', 'eski_avrupa', 'batik_sehir', 'sonbahar_dagi',
    'cokmus_metropol', 'ay_ussu', 'firtina_adasi', 'mega_otoyol', 'arcade_chaos'
  ];
  eligible_tracks TEXT[];
  picked_track TEXT;
  picked_laps INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid;

  -- Önce uygun açık lobi ara (6–10 oyuncu doldurmayı önceliklendir, son 3 pisti hariç tut)
  SELECT rm.id INTO candidate_id
  FROM public.racing_rooms rm
  WHERE rm.phase = 'lobby'
    AND rm.is_public = TRUE
    AND rm.queue_type = qtype
    AND rm.room_password IS NULL
    AND rm.created_at > NOW() - INTERVAL '25 minutes'
    AND (qtype <> 'ranked' OR abs(rm.mmr_average - prof.mmr) <= 400)
    AND (
      p_preferred_track IS NOT NULL AND rm.track_id = p_preferred_track
      OR (p_preferred_track IS NULL AND NOT (rm.track_id = ANY(COALESCE(prof.recent_tracks, ARRAY[]::TEXT[]))))
    )
    AND (
      SELECT count(*) FROM public.racing_room_players rp
      WHERE rp.room_id = rm.id AND rp.status IN ('joined', 'disconnected') AND rp.is_spectator = FALSE
    ) < rm.max_players
  ORDER BY
    -- 6–10 kişilik yoğun lobileri öne al
    (SELECT count(*) FROM public.racing_room_players rp WHERE rp.room_id = rm.id AND rp.status = 'joined') DESC,
    rm.created_at DESC
  LIMIT 1;

  IF candidate_id IS NOT NULL THEN
    RETURN public.racing_join_room(
      candidate_id, NULL, NULL, FALSE,
      COALESCE(p_vehicle_id, prof.selected_vehicle_id),
      p_customization
    );
  END IF;

  -- Uygun lobi yoksa son 3 oynanan haritayı hariç tutarak yeni pist seç
  IF p_preferred_track IS NOT NULL AND length(trim(p_preferred_track)) > 0 THEN
    picked_track := trim(p_preferred_track);
  ELSE
    SELECT array_agg(t) INTO eligible_tracks
    FROM unnest(all_tracks) AS t
    WHERE NOT (t = ANY(COALESCE(prof.recent_tracks, ARRAY[]::TEXT[])));

    IF eligible_tracks IS NULL OR array_length(eligible_tracks, 1) = 0 THEN
      eligible_tracks := all_tracks;
    END IF;
    picked_track := eligible_tracks[1 + floor(random() * array_length(eligible_tracks, 1))::INT];
  END IF;

  picked_laps := CASE
    WHEN picked_track = 'mega_otoyol' THEN 1
    WHEN picked_track IN ('arcade_chaos', 'ay_ussu', 'yuksek_gokyuzu', 'kanyon') THEN 2
    WHEN picked_track IN ('eski_avrupa', 'siber_tunel', 'endustri_bolgesi') THEN 5
    ELSE COALESCE(NULLIF(p_lap_count, 0), 3)
  END;

  r := public.racing_create_room(
    picked_track,
    COALESCE(p_race_mode, 'classic'),
    picked_laps,
    10,
    qtype,
    TRUE,
    NULL,
    NULL,
    TRUE,
    TRUE,
    'ALL',
    CASE WHEN picked_track IN ('yagmurlu_sehir', 'firtina_adasi') THEN 'rain'
         WHEN picked_track = 'karli_zirve' THEN 'snow'
         WHEN picked_track = 'sonbahar_dagi' THEN 'fog'
         ELSE 'clear' END,
    CASE WHEN picked_track IN ('neon_metropol', 'tokyo_gecesi', 'yagmurlu_sehir', 'siber_tunel') THEN 'night'
         WHEN picked_track IN ('sahil_sehri', 'sonbahar_dagi', 'kanyon') THEN 'sunset'
         ELSE 'day' END,
    (qtype <> 'ranked'),
    CASE WHEN qtype = 'ranked' THEN 'hard' ELSE 'normal' END,
    (qtype = 'ranked'),
    TRUE,
    COALESCE(p_vehicle_id, prof.selected_vehicle_id),
    p_customization,
    ARRAY[]::UUID[],
    NULL
  );

  RETURN r;
END;
$$;

-- ============================================================================
-- 3. ODA AYARLARI, HAZIR DURUMU, DAVET VE YARIŞ BAŞLATMA
-- ============================================================================

CREATE OR REPLACE FUNCTION public.racing_update_room_settings(
  p_room_id UUID,
  p_track_id TEXT DEFAULT NULL,
  p_race_mode TEXT DEFAULT NULL,
  p_lap_count INTEGER DEFAULT NULL,
  p_max_players INTEGER DEFAULT NULL,
  p_nitro_enabled BOOLEAN DEFAULT NULL,
  p_collisions_enabled BOOLEAN DEFAULT NULL,
  p_vehicle_class_filter TEXT DEFAULT NULL,
  p_weather TEXT DEFAULT NULL,
  p_time_of_day TEXT DEFAULT NULL,
  p_ai_bots_enabled BOOLEAN DEFAULT NULL,
  p_ai_difficulty TEXT DEFAULT NULL,
  p_performance_equalized BOOLEAN DEFAULT NULL,
  p_allow_spectators BOOLEAN DEFAULT NULL,
  p_room_password TEXT DEFAULT NULL
)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.racing_rooms;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.host_id <> uid THEN RAISE EXCEPTION 'ONLY_HOST'; END IF;
  IF r.phase <> 'lobby' THEN RAISE EXCEPTION 'RACE_ALREADY_STARTED'; END IF;

  UPDATE public.racing_rooms
  SET track_id = COALESCE(NULLIF(trim(COALESCE(p_track_id, '')), ''), track_id),
      race_mode = COALESCE(p_race_mode, race_mode),
      lap_count = LEAST(15, GREATEST(1, COALESCE(p_lap_count, lap_count))),
      max_players = LEAST(10, GREATEST(2, COALESCE(p_max_players, max_players))),
      nitro_enabled = COALESCE(p_nitro_enabled, nitro_enabled),
      collisions_enabled = COALESCE(p_collisions_enabled, collisions_enabled),
      vehicle_class_filter = COALESCE(p_vehicle_class_filter, vehicle_class_filter),
      weather = COALESCE(p_weather, weather),
      time_of_day = COALESCE(p_time_of_day, time_of_day),
      ai_bots_enabled = COALESCE(p_ai_bots_enabled, ai_bots_enabled),
      ai_difficulty = COALESCE(p_ai_difficulty, ai_difficulty),
      performance_equalized = COALESCE(p_performance_equalized, performance_equalized),
      allow_spectators = COALESCE(p_allow_spectators, allow_spectators),
      room_password = CASE
        WHEN p_room_password IS NULL THEN room_password
        ELSE NULLIF(trim(p_room_password), '')
      END,
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id
  RETURNING * INTO r;

  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_set_ready(
  p_room_id UUID,
  p_is_ready BOOLEAN,
  p_vehicle_id TEXT DEFAULT NULL,
  p_customization JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  UPDATE public.racing_room_players
  SET is_ready = COALESCE(p_is_ready, TRUE),
      vehicle_id = COALESCE(NULLIF(trim(COALESCE(p_vehicle_id, '')), ''), vehicle_id),
      customization_json = COALESCE(p_customization, customization_json),
      last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = uid;

  UPDATE public.racing_rooms
  SET version = version + 1, updated_at = NOW()
  WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_invite_friend(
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
  r public.racing_rooms;
  next_slot INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF NOT public._racing_is_room_member(p_room_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF r.phase <> 'lobby' THEN RAISE EXCEPTION 'RACE_ALREADY_STARTED'; END IF;
  IF p_target_user_id IS NULL OR p_target_user_id = uid THEN RETURN; END IF;

  SELECT gs INTO next_slot
  FROM generate_series(0, 9) gs
  WHERE NOT EXISTS (
    SELECT 1 FROM public.racing_room_players p
    WHERE p.room_id = p_room_id AND p.status IN ('joined', 'invited') AND p.grid_slot = gs
  )
  ORDER BY gs ASC
  LIMIT 1;
  next_slot := COALESCE(next_slot, 9);

  INSERT INTO public.racing_room_players(
    room_id, user_id, grid_slot, status, is_spectator, is_ready, last_seen_at
  )
  VALUES (p_room_id, p_target_user_id, next_slot, 'invited', FALSE, FALSE, NOW())
  ON CONFLICT (room_id, user_id) DO UPDATE SET
    status = CASE
      WHEN public.racing_room_players.status = 'joined' THEN 'joined'
      ELSE 'invited'
    END,
    last_seen_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_decline_invite(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.racing_room_players
  SET status = 'declined', last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = auth.uid() AND status = 'invited';
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_start_race(p_room_id UUID)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.racing_rooms;
  human_cnt INTEGER;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.host_id <> uid THEN RAISE EXCEPTION 'ONLY_HOST'; END IF;
  IF r.phase <> 'lobby' THEN RETURN r; END IF;

  SELECT count(*)::INT INTO human_cnt
  FROM public.racing_room_players
  WHERE room_id = p_room_id AND status = 'joined' AND is_spectator = FALSE;

  IF human_cnt < 2 AND NOT r.ai_bots_enabled THEN
    RAISE EXCEPTION 'NEED_MIN_2_PLAYERS';
  END IF;

  UPDATE public.racing_room_players
  SET current_lap = 1,
      current_checkpoint = 0,
      track_progress = 0,
      finish_position = NULL,
      finish_time_ms = NULL,
      anti_cheat_flags = 0,
      last_checkpoint_at = NOW(),
      last_seen_at = NOW()
  WHERE room_id = p_room_id AND status = 'joined' AND is_spectator = FALSE;

  UPDATE public.racing_rooms
  SET phase = 'racing',
      countdown_started_at = NOW(),
      race_started_at = NOW() + INTERVAL '4 seconds',
      version = version + 1,
      updated_at = NOW()
  WHERE id = p_room_id
  RETURNING * INTO r;

  UPDATE public.racing_profiles
  SET active_room_id = p_room_id,
      presence_status = 'in_race',
      presence_updated_at = NOW()
  WHERE user_id IN (
    SELECT user_id FROM public.racing_room_players
    WHERE room_id = p_room_id AND status = 'joined'
  );

  RETURN r;
END;
$$;

-- ============================================================================
-- 4. SUNUCU DOĞRULAMALI CHECKPOINT, ANTI-CHEAT VE YARIŞ BİTİŞ ÖDÜLLERİ
-- ============================================================================

CREATE OR REPLACE FUNCTION public.racing_sync_checkpoint(
  p_room_id UUID,
  p_lap INTEGER,
  p_checkpoint INTEGER,
  p_track_progress DOUBLE PRECISION,
  p_speed_kmh DOUBLE PRECISION,
  p_nitro_amount DOUBLE PRECISION,
  p_drift_meters DOUBLE PRECISION DEFAULT 0,
  p_near_misses INTEGER DEFAULT 0,
  p_clean_sections INTEGER DEFAULT 0,
  p_max_allowed_kmh DOUBLE PRECISION DEFAULT 470
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  p public.racing_room_players;
  r public.racing_rooms;
  flagged BOOLEAN := FALSE;
  elapsed_s DOUBLE PRECISION;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id;
  IF NOT FOUND OR r.phase NOT IN ('countdown', 'racing', 'finishing') THEN
    RETURN jsonb_build_object('accepted', FALSE, 'reason', 'RACE_NOT_ACTIVE');
  END IF;

  SELECT * INTO p FROM public.racing_room_players WHERE room_id = p_room_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND OR p.is_spectator THEN
    RETURN jsonb_build_object('accepted', FALSE, 'reason', 'NOT_RACER');
  END IF;

  -- Anti-Cheat 1: İmkansız hız kontrolü
  IF p_speed_kmh > GREATEST(480, COALESCE(p_max_allowed_kmh, 470) * 1.28) THEN
    flagged := TRUE;
  END IF;

  -- Anti-Cheat 2: Sonsuz nitro kontrolü
  IF p_nitro_amount > 105 OR (NOT r.nitro_enabled AND p_nitro_amount > 65) THEN
    flagged := TRUE;
  END IF;

  -- Anti-Cheat 3: Teleport / anormal ilerleme sıçraması kontrolü
  elapsed_s := GREATEST(0.05, EXTRACT(EPOCH FROM (NOW() - COALESCE(p.last_checkpoint_at, NOW() - INTERVAL '2 seconds'))));
  IF (p_track_progress - p.track_progress) > GREATEST(0.45, elapsed_s * 0.22) AND p_lap >= p.current_lap THEN
    flagged := TRUE;
  END IF;

  IF flagged THEN
    UPDATE public.racing_room_players
    SET anti_cheat_flags = anti_cheat_flags + 1,
        last_seen_at = NOW()
    WHERE room_id = p_room_id AND user_id = uid;

    RETURN jsonb_build_object(
      'accepted', FALSE,
      'flagged', TRUE,
      'validLap', p.current_lap,
      'validCheckpoint', p.current_checkpoint,
      'validProgress', p.track_progress
    );
  END IF;

  UPDATE public.racing_room_players
  SET status = CASE WHEN status = 'disconnected' THEN 'joined' ELSE status END,
      disconnected_at = NULL,
      current_lap = GREATEST(current_lap, LEAST(r.lap_count + 1, COALESCE(p_lap, current_lap))),
      current_checkpoint = GREATEST(0, COALESCE(p_checkpoint, current_checkpoint)),
      track_progress = GREATEST(track_progress, COALESCE(p_track_progress, track_progress)),
      speed_kmh = GREATEST(0, COALESCE(p_speed_kmh, 0)),
      top_speed_kmh = GREATEST(top_speed_kmh, COALESCE(p_speed_kmh, 0)),
      nitro_amount = LEAST(100, GREATEST(0, COALESCE(p_nitro_amount, nitro_amount))),
      drift_meters = GREATEST(drift_meters, COALESCE(p_drift_meters, drift_meters)),
      near_misses = GREATEST(near_misses, COALESCE(p_near_misses, near_misses)),
      clean_sections = GREATEST(clean_sections, COALESCE(p_clean_sections, clean_sections)),
      last_checkpoint_at = NOW(),
      last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = uid;

  RETURN jsonb_build_object('accepted', TRUE, 'flagged', FALSE);
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_submit_finish(
  p_room_id UUID,
  p_finish_time_ms INTEGER,
  p_best_lap_ms INTEGER DEFAULT NULL,
  p_top_speed_kmh DOUBLE PRECISION DEFAULT 0,
  p_drift_meters DOUBLE PRECISION DEFAULT 0,
  p_near_misses INTEGER DEFAULT 0,
  p_clean_sections INTEGER DEFAULT 0,
  p_min_possible_ms INTEGER DEFAULT 25000,
  p_placement_override INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.racing_rooms;
  p public.racing_room_players;
  prof public.racing_profiles;
  human_finished INTEGER;
  active_humans INTEGER;
  pos INTEGER;
  coins_gain INTEGER;
  xp_gain INTEGER;
  car_xp_gain INTEGER;
  cosmetic_gain INTEGER;
  mmr_change INTEGER := 0;
  new_mmr INTEGER;
  new_tier TEXT;
  updated_recent TEXT[];
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;

  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  SELECT * INTO p FROM public.racing_room_players WHERE room_id = p_room_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND OR p.is_spectator THEN RAISE EXCEPTION 'NOT_RACER'; END IF;

  IF p.status = 'finished' AND p.finish_position IS NOT NULL THEN
    RETURN jsonb_build_object(
      'position', p.finish_position,
      'coinsEarned', p.reward_coins,
      'xpEarned', p.reward_xp,
      'mmrDelta', p.mmr_delta,
      'finishDeadlineAt', r.finish_deadline_at
    );
  END IF;

  -- Sunucu Anti-Cheat: Anormal kısa tur / yarış süresi kontrolü
  IF COALESCE(p_finish_time_ms, 0) < GREATEST(18000, COALESCE(p_min_possible_ms, 25000)) THEN
    UPDATE public.racing_room_players
    SET anti_cheat_flags = anti_cheat_flags + 3
    WHERE room_id = p_room_id AND user_id = uid;
    RAISE EXCEPTION 'INVALID_RACE_TIME';
  END IF;

  SELECT count(*)::INT INTO human_finished
  FROM public.racing_room_players
  WHERE room_id = p_room_id AND status = 'finished';

  pos := GREATEST(human_finished + 1, LEAST(10, COALESCE(p_placement_override, human_finished + 1)));

  -- Ödül Hesaplama (Yalnızca kazanmak değil: tamamlama, temiz sürüş, drift, hız, yakın sollama!)
  coins_gain := (CASE pos
    WHEN 1 THEN 1450
    WHEN 2 THEN 1100
    WHEN 3 THEN 900
    ELSE GREATEST(420, 820 - (pos - 3) * 65)
  END)
  + LEAST(350, floor(GREATEST(0, COALESCE(p_drift_meters, 0)) * 0.18)::INT)
  + LEAST(250, GREATEST(0, COALESCE(p_near_misses, 0)) * 25)
  + LEAST(240, GREATEST(0, COALESCE(p_clean_sections, 0)) * 30)
  + CASE WHEN COALESCE(p_top_speed_kmh, 0) >= 310 THEN 120 ELSE 50 END;

  xp_gain := (CASE pos
    WHEN 1 THEN 780
    WHEN 2 THEN 600
    WHEN 3 THEN 490
    ELSE GREATEST(240, 440 - (pos - 3) * 30)
  END)
  + LEAST(180, floor(GREATEST(0, COALESCE(p_drift_meters, 0)) * 0.08)::INT)
  + LEAST(140, GREATEST(0, COALESCE(p_clean_sections, 0)) * 20);

  car_xp_gain := floor(xp_gain * 0.75)::INT;
  cosmetic_gain := 120 + GREATEST(0, (11 - pos) * 22);

  IF r.queue_type = 'ranked' THEN
    mmr_change := CASE
      WHEN pos = 1 THEN 34
      WHEN pos = 2 THEN 22
      WHEN pos = 3 THEN 14
      WHEN pos <= 5 THEN 4
      WHEN pos <= 7 THEN -8
      ELSE -18
    END;
  END IF;

  UPDATE public.racing_room_players
  SET status = 'finished',
      finish_position = pos,
      finish_time_ms = p_finish_time_ms,
      best_lap_ms = COALESCE(p_best_lap_ms, best_lap_ms),
      top_speed_kmh = GREATEST(top_speed_kmh, COALESCE(p_top_speed_kmh, 0)),
      drift_meters = GREATEST(drift_meters, COALESCE(p_drift_meters, 0)),
      near_misses = GREATEST(near_misses, COALESCE(p_near_misses, 0)),
      clean_sections = GREATEST(clean_sections, COALESCE(p_clean_sections, 0)),
      reward_coins = coins_gain,
      reward_xp = xp_gain,
      mmr_delta = mmr_change,
      last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = uid;

  -- İlk bitiren oyuncu 45 saniyelik tamamlama geri sayımını başlatır
  IF r.first_finished_at IS NULL THEN
    UPDATE public.racing_rooms
    SET phase = 'finishing',
        first_finished_at = NOW(),
        finish_deadline_at = NOW() + INTERVAL '45 seconds',
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id
    RETURNING * INTO r;
  END IF;

  SELECT count(*)::INT INTO active_humans
  FROM public.racing_room_players
  WHERE room_id = p_room_id
    AND is_spectator = FALSE
    AND status IN ('joined', 'disconnected')
    AND last_seen_at > NOW() - INTERVAL '35 seconds';

  IF active_humans = 0 THEN
    UPDATE public.racing_rooms
    SET phase = 'finished',
        finished_at = NOW(),
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id
    RETURNING * INTO r;
  END IF;

  -- Oyuncu profiline ödülleri, son 3 pisti ve yeni rankı işle
  INSERT INTO public.racing_profiles(user_id)
  VALUES (uid)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO prof FROM public.racing_profiles WHERE user_id = uid FOR UPDATE;
  new_mmr := GREATEST(100, prof.mmr + mmr_change);
  new_tier := public._racing_rank_for_mmr(new_mmr);
  updated_recent := (ARRAY[r.track_id] || array_remove(COALESCE(prof.recent_tracks, ARRAY[]::TEXT[]), r.track_id))[1:3];

  UPDATE public.racing_profiles
  SET coins = coins + coins_gain,
      xp = xp + xp_gain,
      level = GREATEST(1, 1 + floor((xp + xp_gain) / 2500.0)::INT),
      mmr = new_mmr,
      rank_tier = new_tier,
      recent_tracks = updated_recent,
      races_played = races_played + 1,
      races_won = races_won + CASE WHEN pos = 1 THEN 1 ELSE 0 END,
      podiums = podiums + CASE WHEN pos <= 3 THEN 1 ELSE 0 END,
      clean_races = clean_races + CASE WHEN COALESCE(p_clean_sections, 0) >= 3 THEN 1 ELSE 0 END,
      total_drift_meters = total_drift_meters + GREATEST(0, COALESCE(p_drift_meters, 0)),
      top_speed_kmh = GREATEST(top_speed_kmh, COALESCE(p_top_speed_kmh, 0)),
      near_misses = near_misses + GREATEST(0, COALESCE(p_near_misses, 0)),
      cosmetic_xp = cosmetic_xp + cosmetic_gain,
      presence_status = 'in_lobby',
      presence_updated_at = NOW(),
      updated_at = NOW()
  WHERE user_id = uid;

  INSERT INTO public.racing_vehicle_customizations(user_id, vehicle_id, vehicle_xp, updated_at)
  VALUES (uid, p.vehicle_id, car_xp_gain, NOW())
  ON CONFLICT (user_id, vehicle_id) DO UPDATE SET
    vehicle_xp = public.racing_vehicle_customizations.vehicle_xp + car_xp_gain,
    updated_at = NOW();

  INSERT INTO public.racing_match_history(
    room_id, user_id, track_id, race_mode, queue_type, vehicle_id,
    finish_position, total_racers, finish_time_ms, best_lap_ms,
    top_speed_kmh, drift_meters, coins_earned, xp_earned, mmr_delta
  )
  VALUES (
    p_room_id, uid, r.track_id, r.race_mode, r.queue_type, p.vehicle_id,
    pos, r.max_players, p_finish_time_ms, p_best_lap_ms,
    COALESCE(p_top_speed_kmh, 0), COALESCE(p_drift_meters, 0),
    coins_gain, xp_gain, mmr_change
  );

  RETURN jsonb_build_object(
    'position', pos,
    'coinsEarned', coins_gain,
    'xpEarned', xp_gain,
    'carXpEarned', car_xp_gain,
    'cosmeticXpEarned', cosmetic_gain,
    'mmrDelta', mmr_change,
    'newMmr', new_mmr,
    'newRankTier', new_tier,
    'finishDeadlineAt', r.finish_deadline_at
  );
END;
$$;

-- ============================================================================
-- 5. 30SN RECONNECT HEARTBEAT, AYRILMA, RÖVANŞ & REKA ARKADAŞ DURUMU
-- ============================================================================

CREATE OR REPLACE FUNCTION public.racing_heartbeat(
  p_room_id UUID,
  p_temporarily_disconnected BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN; END IF;

  IF COALESCE(p_temporarily_disconnected, FALSE) THEN
    -- Oyuncu interneti koptuğunda hemen atılmaz; 30sn reconnect penceresi açılır
    UPDATE public.racing_room_players
    SET status = CASE WHEN status = 'joined' THEN 'disconnected' ELSE status END,
        disconnected_at = COALESCE(disconnected_at, NOW())
    WHERE room_id = p_room_id AND user_id = uid;
  ELSE
    UPDATE public.racing_room_players
    SET status = CASE WHEN status = 'disconnected' THEN 'joined' ELSE status END,
        disconnected_at = NULL,
        last_seen_at = NOW()
    WHERE room_id = p_room_id AND user_id = uid;

    UPDATE public.racing_profiles
    SET presence_updated_at = NOW()
    WHERE user_id = uid;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_leave_room(p_room_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.racing_rooms;
  rem_cnt INTEGER;
  new_host UUID;
BEGIN
  IF uid IS NULL THEN RETURN; END IF;
  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE public.racing_room_players
  SET status = 'left', is_ready = FALSE, last_seen_at = NOW()
  WHERE room_id = p_room_id AND user_id = uid;

  UPDATE public.racing_profiles
  SET active_room_id = CASE WHEN active_room_id = p_room_id THEN NULL ELSE active_room_id END,
      presence_status = 'garage',
      presence_updated_at = NOW()
  WHERE user_id = uid;

  SELECT count(*)::INT INTO rem_cnt
  FROM public.racing_room_players
  WHERE room_id = p_room_id AND status IN ('joined', 'disconnected') AND is_spectator = FALSE;

  IF rem_cnt = 0 THEN
    UPDATE public.racing_rooms
    SET phase = CASE WHEN phase = 'finished' THEN 'finished' ELSE 'cancelled' END,
        version = version + 1,
        updated_at = NOW()
    WHERE id = p_room_id;
    RETURN;
  END IF;

  IF r.host_id = uid THEN
    SELECT user_id INTO new_host
    FROM public.racing_room_players
    WHERE room_id = p_room_id AND status IN ('joined', 'disconnected') AND is_spectator = FALSE
    ORDER BY grid_slot ASC
    LIMIT 1;

    IF new_host IS NOT NULL THEN
      UPDATE public.racing_rooms
      SET host_id = new_host, version = version + 1, updated_at = NOW()
      WHERE id = p_room_id;
      RETURN;
    END IF;
  END IF;

  UPDATE public.racing_rooms
  SET version = version + 1, updated_at = NOW()
  WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_request_rematch(p_room_id UUID)
RETURNS public.racing_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  old_r public.racing_rooms;
  new_r public.racing_rooms;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO old_r FROM public.racing_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  IF old_r.next_rematch_room_id IS NOT NULL THEN
    RETURN public.racing_join_room(old_r.next_rematch_room_id, NULL, old_r.room_password, FALSE, NULL, NULL);
  END IF;

  new_r := public.racing_create_room(
    old_r.track_id, old_r.race_mode, old_r.lap_count, old_r.max_players,
    old_r.queue_type, old_r.is_public, NULL, old_r.room_password,
    old_r.nitro_enabled, old_r.collisions_enabled, old_r.vehicle_class_filter,
    old_r.weather, old_r.time_of_day, old_r.ai_bots_enabled, old_r.ai_difficulty,
    old_r.performance_equalized, old_r.allow_spectators
  );

  UPDATE public.racing_rooms SET rematch_of_room_id = old_r.id WHERE id = new_r.id;
  UPDATE public.racing_rooms
  SET next_rematch_room_id = new_r.id, version = version + 1, updated_at = NOW()
  WHERE id = old_r.id;

  RETURN new_r;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_get_room_bundle(p_room_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.racing_rooms;
  players_arr JSONB;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO r FROM public.racing_rooms WHERE id = p_room_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT COALESCE(
    jsonb_agg(
      to_jsonb(rp) || jsonb_build_object(
        'username', COALESCE(pr.username, 'oyuncu'),
        'display_name', COALESCE(pr.display_name, pr.username, 'Oyuncu'),
        'avatar_url', pr.avatar_url,
        'avatar_path', pr.avatar_path,
        'rank_tier', COALESCE(rcp.rank_tier, 'bronze'),
        'mmr', COALESCE(rcp.mmr, 1000)
      )
      ORDER BY rp.grid_slot ASC
    ),
    '[]'::jsonb
  )
  INTO players_arr
  FROM public.racing_room_players rp
  LEFT JOIN public.profiles pr ON pr.id = rp.user_id
  LEFT JOIN public.racing_profiles rcp ON rcp.user_id = rp.user_id
  WHERE rp.room_id = p_room_id
    AND rp.status IN ('joined', 'disconnected', 'finished', 'eliminated');

  RETURN jsonb_build_object(
    'room', to_jsonb(r),
    'players', players_arr
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_list_open_rooms(p_limit INTEGER DEFAULT 20)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  res JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  INTO res
  FROM (
    SELECT
      r.id,
      r.room_code,
      r.queue_type,
      r.track_id,
      r.race_mode,
      r.lap_count,
      r.max_players,
      r.weather,
      r.time_of_day,
      r.nitro_enabled,
      r.collisions_enabled,
      r.vehicle_class_filter,
      r.phase,
      (r.room_password IS NOT NULL) AS has_password,
      COALESCE(pr.display_name, pr.username, 'Oyuncu') AS host_name,
      pr.avatar_url AS host_avatar_url,
      (
        SELECT count(*)::INT FROM public.racing_room_players rp
        WHERE rp.room_id = r.id AND rp.status IN ('joined', 'disconnected') AND rp.is_spectator = FALSE
      ) AS player_count
    FROM public.racing_rooms r
    LEFT JOIN public.profiles pr ON pr.id = r.host_id
    WHERE r.phase IN ('lobby', 'racing')
      AND r.is_public = TRUE
      AND r.created_at > NOW() - INTERVAL '40 minutes'
    ORDER BY
      (CASE WHEN r.phase = 'lobby' THEN 0 ELSE 1 END),
      r.created_at DESC
    LIMIT LEAST(50, GREATEST(1, COALESCE(p_limit, 20)))
  ) q;

  RETURN res;
END;
$$;

CREATE OR REPLACE FUNCTION public.racing_get_user_live_status(p_target_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  prof public.racing_profiles;
  rm public.racing_rooms;
  p_cnt INTEGER;
BEGIN
  SELECT * INTO prof
  FROM public.racing_profiles
  WHERE user_id = p_target_user_id
    AND presence_status IN ('in_lobby', 'in_race')
    AND presence_updated_at > NOW() - INTERVAL '15 minutes';

  IF NOT FOUND OR prof.active_room_id IS NULL THEN
    RETURN jsonb_build_object('isRacing', FALSE);
  END IF;

  SELECT * INTO rm
  FROM public.racing_rooms
  WHERE id = prof.active_room_id
    AND phase IN ('lobby', 'countdown', 'racing', 'finishing');

  IF NOT FOUND THEN
    RETURN jsonb_build_object('isRacing', FALSE);
  END IF;

  SELECT count(*)::INT INTO p_cnt
  FROM public.racing_room_players
  WHERE room_id = rm.id AND status IN ('joined', 'disconnected') AND is_spectator = FALSE;

  RETURN jsonb_build_object(
    'isRacing', TRUE,
    'presenceStatus', prof.presence_status,
    'roomId', rm.id,
    'roomCode', rm.room_code,
    'trackId', rm.track_id,
    'raceMode', rm.race_mode,
    'phase', rm.phase,
    'playerCount', p_cnt,
    'maxPlayers', rm.max_players,
    'canJoin', (
      (rm.phase = 'lobby' AND p_cnt < rm.max_players AND rm.room_password IS NULL)
      OR (rm.phase IN ('racing', 'finishing') AND rm.allow_spectators AND rm.room_password IS NULL)
    )
  );
END;
$$;

-- ============================================================================
-- EXPLICIT GRANT EXECUTE & REALTIME YAYIN KAYDI
-- ============================================================================

GRANT EXECUTE ON FUNCTION public._racing_is_room_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public._racing_rank_for_mmr(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_get_or_init_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_save_customization(TEXT, JSONB, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_unlock_vehicle(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_create_room(
  TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, TEXT, TEXT,
  BOOLEAN, BOOLEAN, TEXT, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, BOOLEAN,
  TEXT, JSONB, UUID[], UUID
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_join_room(UUID, TEXT, TEXT, BOOLEAN, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_matchmake(TEXT, TEXT, TEXT, INTEGER, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_update_room_settings(
  UUID, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, BOOLEAN, TEXT, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_set_ready(UUID, BOOLEAN, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_invite_friend(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_decline_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_start_race(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_sync_checkpoint(
  UUID, INTEGER, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
  DOUBLE PRECISION, INTEGER, INTEGER, DOUBLE PRECISION
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_submit_finish(
  UUID, INTEGER, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, INTEGER, INTEGER, INTEGER
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_heartbeat(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_leave_room(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_request_rematch(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_get_room_bundle(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_list_open_rooms(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.racing_get_user_live_status(UUID) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'racing_rooms'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.racing_rooms;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'racing_room_players'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.racing_room_players;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'racing_profiles'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.racing_profiles;
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
