-- ============================================================================
-- REKA 3D BİLARDO (8-TOP 1v1 CANLI MAÇ ALTYAPISI) — MIGRATION 064
-- ============================================================================
-- Mevcut Reka tablolarına, mesajlara, gönderilere, hikâyelere veya mevcut RLS
-- politikalarına HİÇBİR değişiklik yapmaz. Tamamen eklemeli ve izoledir.
--
-- MİMARİ VE HİLE ÖNLEME NOTU:
-- Supabase tek başına sürekli (120 Hz) çalışan bir oyun fizik sunucusu değildir.
-- Bu nedenle deterministik sabit-adımlı fizik simülasyonu istemcilerde çalışırken:
--   1) Maç oluşturma, davet kabulü, 2 oyuncu sınırı, sıra kontrolü, atış kabulü,
--      çift atış engeli (client_shot_id UNIQUE), parametre sınırları (power/spin),
--      sonuç top dizilimi bütünlüğü (16 top + masa sınırı), teslim olma, rövanş,
--      maç geçmişi ve istatistik güncellemeleri TAMAMEN sunucu tarafı
--      SECURITY DEFINER RPC fonksiyonlarıyla doğrulanır.
--   2) Tüm istemci doğrudan UPDATE/DELETE yetkileri kapatılarak durum geçişleri
--      yalnızca doğrulanmış RPC'lere bağlanır.
--   3) İleride otoriter bir Node.js / Colyseus / Deno fizik sunucusuna
--      geçildiğinde yalnızca istemcideki BilliardsTransportAdapter değişir;
--      bu tablolar kalıcı maç, geçmiş ve profil istatistik katmanı olarak
--      kullanılmaya devam edebilir.
-- ============================================================================

-- 1) CANLI BİLARDO MAÇ ODALARI (Maksimum 2 Oyuncu: player1_id & player2_id)
create table if not exists public.billiards_matches (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete set null,
  player1_id uuid not null references public.profiles(id) on delete cascade,
  player2_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'finished', 'declined', 'cancelled', 'abandoned')),
  current_turn_user_id uuid not null references public.profiles(id) on delete cascade,
  turn_number integer not null default 1 check (turn_number >= 1),
  turn_phase text not null default 'aiming'
    check (turn_phase in ('aiming', 'shooting', 'ball_in_hand')),
  table_open boolean not null default true,
  player1_group text check (player1_group in ('solids', 'stripes')),
  player2_group text check (player2_group in ('solids', 'stripes')),
  is_break_shot boolean not null default true,
  called_pocket smallint check (called_pocket is null or (called_pocket between 0 and 5)),
  balls_json jsonb not null default '[]'::jsonb,
  player1_score smallint not null default 0 check (player1_score between 0 and 8),
  player2_score smallint not null default 0 check (player2_score between 0 and 8),
  player1_fouls integer not null default 0 check (player1_fouls >= 0),
  player2_fouls integer not null default 0 check (player2_fouls >= 0),
  winner_id uuid references public.profiles(id) on delete set null,
  win_reason text check (
    win_reason is null or win_reason in (
      'eight_ball_pocketed',
      'opponent_early_eight_ball',
      'opponent_eight_ball_foul',
      'opponent_wrong_pocket_eight',
      'opponent_surrendered',
      'opponent_disconnected'
    )
  ),
  shot_deadline_at timestamptz,
  player1_last_seen_at timestamptz not null default now(),
  player2_last_seen_at timestamptz,
  rematch_requested_by uuid references public.profiles(id) on delete set null,
  rematch_match_id uuid references public.billiards_matches(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint billiards_two_distinct_players check (player1_id <> player2_id),
  constraint billiards_turn_belongs_to_player check (
    current_turn_user_id = player1_id or current_turn_user_id = player2_id
  ),
  constraint billiards_winner_belongs_to_player check (
    winner_id is null or winner_id = player1_id or winner_id = player2_id
  )
);

create index if not exists billiards_matches_p1_status_idx
  on public.billiards_matches (player1_id, status, updated_at desc);

create index if not exists billiards_matches_p2_status_idx
  on public.billiards_matches (player2_id, status, updated_at desc);

create index if not exists billiards_matches_conv_idx
  on public.billiards_matches (conversation_id, created_at desc)
  where conversation_id is not null;

-- 2) ATIŞ KAYITLARI (Çift Atış Koruması & Hile Denetimi)
create table if not exists public.billiards_shots (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.billiards_matches(id) on delete cascade,
  turn_number integer not null check (turn_number >= 1),
  shooter_id uuid not null references public.profiles(id) on delete cascade,
  client_shot_id text not null check (char_length(btrim(client_shot_id)) between 4 and 96),
  client_id text not null check (char_length(btrim(client_id)) between 2 and 96),
  angle double precision not null,
  power double precision not null check (power >= 0.05 and power <= 1.0),
  spin_x double precision not null default 0 check (spin_x >= -1.0 and spin_x <= 1.0),
  spin_y double precision not null default 0 check (spin_y >= -1.0 and spin_y <= 1.0),
  called_pocket smallint check (called_pocket is null or (called_pocket between 0 and 5)),
  cue_ball_placed_x double precision,
  cue_ball_placed_z double precision,
  client_fired_at timestamptz not null default now(),
  server_received_at timestamptz not null default now(),
  status text not null default 'fired' check (status in ('fired', 'resolved')),
  result_balls_json jsonb,
  pocketed_balls integer[],
  first_contact_ball_id smallint,
  is_foul boolean not null default false,
  foul_reason text,
  next_turn_user_id uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  constraint billiards_shots_unique_client_shot unique (match_id, client_shot_id),
  constraint billiards_shots_unique_turn unique (match_id, turn_number)
);

create index if not exists billiards_shots_match_turn_idx
  on public.billiards_shots (match_id, turn_number desc);

-- 3) MAÇ GEÇMİŞİ (Kazanan, Kaybeden, Süre, Skor, Faul ve Tarih)
create table if not exists public.billiards_match_history (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.billiards_matches(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete set null,
  loser_id uuid references public.profiles(id) on delete set null,
  player1_id uuid not null references public.profiles(id) on delete cascade,
  player2_id uuid not null references public.profiles(id) on delete cascade,
  player1_score smallint not null default 0,
  player2_score smallint not null default 0,
  player1_fouls integer not null default 0,
  player2_fouls integer not null default 0,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  win_reason text,
  played_at timestamptz not null default now()
);

create index if not exists billiards_history_p1_idx
  on public.billiards_match_history (player1_id, played_at desc);

create index if not exists billiards_history_p2_idx
  on public.billiards_match_history (player2_id, played_at desc);

-- 4) PROFİL BİLARDO İSTATİSTİKLERİ (Galibiyet, Mağlubiyet, Seri)
create table if not exists public.billiards_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  total_matches integer not null default 0 check (total_matches >= 0),
  total_fouls integer not null default 0 check (total_fouls >= 0),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.billiards_matches enable row level security;
alter table public.billiards_shots enable row level security;
alter table public.billiards_match_history enable row level security;
alter table public.billiards_player_stats enable row level security;

-- Maç odasını yalnızca 2 oyuncu görebilir; yazma işlemleri yalnız doğrulanmış RPC'lerden yapılır
drop policy if exists "billiards_matches_participants_select" on public.billiards_matches;
create policy "billiards_matches_participants_select"
  on public.billiards_matches for select to authenticated
  using (player1_id = auth.uid() or player2_id = auth.uid());

-- Atış loglarını yalnızca ilgili maçın 2 oyuncusu okuyabilir
drop policy if exists "billiards_shots_participants_select" on public.billiards_shots;
create policy "billiards_shots_participants_select"
  on public.billiards_shots for select to authenticated
  using (
    exists (
      select 1 from public.billiards_matches m
      where m.id = match_id
        and (m.player1_id = auth.uid() or m.player2_id = auth.uid())
    )
  );

-- Maç geçmişini oyuncular kendi geçmişlerinde görebilir
drop policy if exists "billiards_history_participants_select" on public.billiards_match_history;
create policy "billiards_history_participants_select"
  on public.billiards_match_history for select to authenticated
  using (player1_id = auth.uid() or player2_id = auth.uid());

-- Profil bilardo istatistikleri giriş yapmış kullanıcılarca profillerde görüntülenebilir
drop policy if exists "billiards_stats_public_select" on public.billiards_player_stats;
create policy "billiards_stats_public_select"
  on public.billiards_player_stats for select to authenticated
  using (true);

-- ============================================================================
-- YARDIMCI: MAÇ BİTİŞİ + GEÇMİŞ + İSTATİSTİK KAYDI (Atomik)
-- ============================================================================
create or replace function public._billiards_finalize_match_internal(
  p_match_id uuid,
  p_winner_id uuid,
  p_win_reason text,
  p_p1_score smallint,
  p_p2_score smallint,
  p_p1_fouls integer,
  p_p2_fouls integer,
  p_final_balls jsonb default null
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.billiards_matches;
  v_loser_id uuid;
  v_duration integer;
  v_win_fouls integer;
  v_lose_fouls integer;
begin
  select * into v_match
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: Maç bulunamadı.';
  end if;

  if v_match.status = 'finished' then
    return v_match;
  end if;

  if p_winner_id <> v_match.player1_id and p_winner_id <> v_match.player2_id then
    raise exception 'INVALID_WINNER: Kazanan bu maçın oyuncusu değil.';
  end if;

  v_loser_id := case when p_winner_id = v_match.player1_id then v_match.player2_id else v_match.player1_id end;
  v_duration := greatest(0, extract(epoch from (now() - coalesce(v_match.started_at, v_match.created_at)))::integer);
  v_win_fouls := case when p_winner_id = v_match.player1_id then p_p1_fouls else p_p2_fouls end;
  v_lose_fouls := case when v_loser_id = v_match.player1_id then p_p1_fouls else p_p2_fouls end;

  update public.billiards_matches
  set
    status = 'finished',
    winner_id = p_winner_id,
    win_reason = p_win_reason,
    player1_score = p_p1_score,
    player2_score = p_p2_score,
    player1_fouls = p_p1_fouls,
    player2_fouls = p_p2_fouls,
    balls_json = coalesce(p_final_balls, balls_json),
    turn_phase = 'aiming',
    finished_at = now(),
    updated_at = now()
  where id = p_match_id
  returning * into v_match;

  insert into public.billiards_match_history (
    match_id, winner_id, loser_id,
    player1_id, player2_id,
    player1_score, player2_score,
    player1_fouls, player2_fouls,
    duration_seconds, win_reason, played_at
  )
  values (
    v_match.id, p_winner_id, v_loser_id,
    v_match.player1_id, v_match.player2_id,
    p_p1_score, p_p2_score,
    p_p1_fouls, p_p2_fouls,
    v_duration, p_win_reason, now()
  )
  on conflict (match_id) do nothing;

  -- Kazanan istatistikleri (seri +1)
  insert into public.billiards_player_stats (
    user_id, wins, losses, current_streak, best_streak, total_matches, total_fouls, updated_at
  )
  values (p_winner_id, 1, 0, 1, 1, 1, greatest(0, v_win_fouls), now())
  on conflict (user_id) do update set
    wins = public.billiards_player_stats.wins + 1,
    current_streak = public.billiards_player_stats.current_streak + 1,
    best_streak = greatest(
      public.billiards_player_stats.best_streak,
      public.billiards_player_stats.current_streak + 1
    ),
    total_matches = public.billiards_player_stats.total_matches + 1,
    total_fouls = public.billiards_player_stats.total_fouls + greatest(0, v_win_fouls),
    updated_at = now();

  -- Kaybeden istatistikleri (seri sıfırlanır)
  insert into public.billiards_player_stats (
    user_id, wins, losses, current_streak, best_streak, total_matches, total_fouls, updated_at
  )
  values (v_loser_id, 0, 1, 0, 0, 1, greatest(0, v_lose_fouls), now())
  on conflict (user_id) do update set
    losses = public.billiards_player_stats.losses + 1,
    current_streak = 0,
    total_matches = public.billiards_player_stats.total_matches + 1,
    total_fouls = public.billiards_player_stats.total_fouls + greatest(0, v_lose_fouls),
    updated_at = now();

  return v_match;
end;
$$;

-- ============================================================================
-- RPC 1: 1v1 BİLARDO DAVETİ OLUŞTURMA
-- ============================================================================
create or replace function public.billiards_create_invite(
  p_opponent_id uuid,
  p_conversation_id uuid default null,
  p_initial_balls jsonb default '[]'::jsonb
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED: Oturum açmanız gerekiyor.';
  end if;
  if p_opponent_id is null or p_opponent_id = v_me then
    raise exception 'INVALID_OPPONENT: Kendine bilardo daveti gönderemezsin.';
  end if;
  if jsonb_typeof(p_initial_balls) <> 'array' or jsonb_array_length(p_initial_balls) <> 16 then
    raise exception 'INVALID_RACK: Başlangıç dizilimi 16 top içermelidir.';
  end if;

  -- Aynı iki oyuncu arasında bekleyen eski davetleri iptal et
  update public.billiards_matches
  set status = 'cancelled', updated_at = now()
  where status = 'pending'
    and (
      (player1_id = v_me and player2_id = p_opponent_id)
      or (player1_id = p_opponent_id and player2_id = v_me)
    );

  insert into public.billiards_matches (
    conversation_id,
    player1_id,
    player2_id,
    status,
    current_turn_user_id,
    turn_number,
    turn_phase,
    table_open,
    is_break_shot,
    balls_json,
    player1_last_seen_at
  )
  values (
    p_conversation_id,
    v_me,
    p_opponent_id,
    'pending',
    v_me,
    1,
    'aiming',
    true,
    true,
    p_initial_balls,
    now()
  )
  returning * into v_match;

  return v_match;
end;
$$;

-- ============================================================================
-- RPC 2: DAVETİ KABUL / REDDET
-- ============================================================================
create or replace function public.billiards_respond_invite(
  p_match_id uuid,
  p_action text
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED: Oturum açmanız gerekiyor.';
  end if;
  if p_action not in ('accept', 'decline') then
    raise exception 'INVALID_ACTION: Geçersiz davet yanıtı.';
  end if;

  select * into v_match
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: Bilardo daveti bulunamadı.';
  end if;

  if v_match.player2_id <> v_me then
    raise exception 'FORBIDDEN: Bu davete yalnızca davet edilen oyuncu yanıt verebilir.';
  end if;

  if v_match.status <> 'pending' then
    if p_action = 'accept' and v_match.status = 'active' then
      return v_match;
    end if;
    raise exception 'INVITE_NOT_PENDING: Bu davet artık geçerli değil.';
  end if;

  if p_action = 'decline' then
    update public.billiards_matches
    set status = 'declined', updated_at = now()
    where id = p_match_id
    returning * into v_match;
    return v_match;
  end if;

  update public.billiards_matches
  set
    status = 'active',
    started_at = now(),
    player2_last_seen_at = now(),
    shot_deadline_at = now() + interval '45 seconds',
    updated_at = now()
  where id = p_match_id
  returning * into v_match;

  return v_match;
end;
$$;

-- ============================================================================
-- RPC 3: ATIŞ GÖNDERME (Sıra Kontrolü + Çift Atış Engeli + Sınır Doğrulaması)
-- ============================================================================
create or replace function public.billiards_submit_shot(
  p_match_id uuid,
  p_client_shot_id text,
  p_client_id text,
  p_angle double precision,
  p_power double precision,
  p_spin_x double precision default 0,
  p_spin_y double precision default 0,
  p_called_pocket smallint default null,
  p_cue_x double precision default null,
  p_cue_z double precision default null,
  p_client_fired_at timestamptz default now()
)
returns public.billiards_shots
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
  v_shot public.billiards_shots;
  v_balls jsonb;
  v_updated_balls jsonb;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED: Oturum açmanız gerekiyor.';
  end if;

  -- Parametre sınır doğrulaması (hile / bozuk istemci koruması)
  if p_power is null or p_power < 0.05 or p_power > 1.0 then
    raise exception 'INVALID_POWER: Vuruş gücü 0.05 ile 1.0 arasında olmalıdır.';
  end if;
  if p_spin_x is null or p_spin_x < -1.0 or p_spin_x > 1.0 or p_spin_y is null or p_spin_y < -1.0 or p_spin_y > 1.0 then
    raise exception 'INVALID_SPIN: Falso değerleri -1 ile 1 arasında olmalıdır.';
  end if;
  if p_called_pocket is not null and (p_called_pocket < 0 or p_called_pocket > 5) then
    raise exception 'INVALID_POCKET: Hedef cep 0 ile 5 arasında olmalıdır.';
  end if;

  select * into v_match
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: Maç bulunamadı.';
  end if;
  if v_match.status <> 'active' then
    raise exception 'MATCH_NOT_ACTIVE: Aktif olmayan maçta atış yapılamaz.';
  end if;
  if v_match.current_turn_user_id <> v_me then
    raise exception 'NOT_YOUR_TURN: Şu an atış sırası sende değil.';
  end if;
  if v_match.turn_phase not in ('aiming', 'ball_in_hand') then
    raise exception 'BALLS_IN_MOTION: Toplar hareket halindeyken yeni atış yapılamaz.';
  end if;

  -- Aynı client_shot_id daha önce kaydedildiyse çift kaydı reddet
  if exists (
    select 1 from public.billiards_shots
    where match_id = p_match_id and client_shot_id = p_client_shot_id
  ) then
    raise exception 'DUPLICATE_SHOT: Bu atış zaten kaydedildi.';
  end if;

  -- Ball-in-hand durumunda beyaz top yerleşim sınır kontrolü
  v_balls := v_match.balls_json;
  if v_match.turn_phase = 'ball_in_hand' and p_cue_x is not null and p_cue_z is not null then
    if p_cue_x < -1.10 or p_cue_x > 1.10 or p_cue_z < -0.54 or p_cue_z > 0.54 then
      raise exception 'INVALID_CUE_PLACEMENT: Beyaz top masa sınırları içinde olmalıdır.';
    end if;
    select jsonb_agg(
      case
        when (elem->>'id')::int = 0 then
          jsonb_set(
            jsonb_set(
              jsonb_set(elem, '{x}', to_jsonb(p_cue_x)),
              '{z}', to_jsonb(p_cue_z)
            ),
            '{pocketed}', 'false'::jsonb
          )
        else elem
      end
    )
    into v_updated_balls
    from jsonb_array_elements(v_balls) as elem;
    v_balls := coalesce(v_updated_balls, v_balls);
  end if;

  insert into public.billiards_shots (
    match_id,
    turn_number,
    shooter_id,
    client_shot_id,
    client_id,
    angle,
    power,
    spin_x,
    spin_y,
    called_pocket,
    cue_ball_placed_x,
    cue_ball_placed_z,
    client_fired_at,
    server_received_at,
    status
  )
  values (
    p_match_id,
    v_match.turn_number,
    v_me,
    p_client_shot_id,
    p_client_id,
    p_angle,
    p_power,
    p_spin_x,
    p_spin_y,
    p_called_pocket,
    p_cue_x,
    p_cue_z,
    coalesce(p_client_fired_at, now()),
    now(),
    'fired'
  )
  returning * into v_shot;

  update public.billiards_matches
  set
    turn_phase = 'shooting',
    called_pocket = p_called_pocket,
    balls_json = v_balls,
    player1_last_seen_at = case when v_me = player1_id then now() else player1_last_seen_at end,
    player2_last_seen_at = case when v_me = player2_id then now() else player2_last_seen_at end,
    updated_at = now()
  where id = p_match_id;

  return v_shot;
end;
$$;

-- ============================================================================
-- RPC 4: ATIŞ SONUCUNU DOĞRULA & SIRAYI GEÇİR (Toplar Durduğunda)
-- ============================================================================
create or replace function public.billiards_resolve_shot(
  p_match_id uuid,
  p_shot_id uuid,
  p_result_balls jsonb,
  p_pocketed_balls integer[],
  p_first_contact_ball_id smallint,
  p_is_foul boolean,
  p_foul_reason text,
  p_next_turn_user_id uuid,
  p_ball_in_hand boolean,
  p_table_open boolean,
  p_player1_group text,
  p_player2_group text,
  p_player1_score smallint,
  p_player2_score smallint,
  p_winner_id uuid default null,
  p_win_reason text default null
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
  v_shot public.billiards_shots;
  v_p1_fouls integer;
  v_p2_fouls integer;
  v_invalid_ball_count integer;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED: Oturum açmanız gerekiyor.';
  end if;

  select * into v_match
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: Maç bulunamadı.';
  end if;
  if v_match.status <> 'active' then
    return v_match;
  end if;

  select * into v_shot
  from public.billiards_shots
  where id = p_shot_id and match_id = p_match_id
  for update;

  if not found then
    raise exception 'SHOT_NOT_FOUND: Atış kaydı bulunamadı.';
  end if;

  -- Zaten çözüldüyse idempotent olarak güncel maçı dön
  if v_shot.status = 'resolved' then
    return v_match;
  end if;

  -- Yalnızca atışı yapan oyuncu (veya 18 sn üstü timeout durumunda rakip) sonucu kilitleyebilir
  if v_shot.shooter_id <> v_me then
    if not ((v_match.player1_id = v_me or v_match.player2_id = v_me) and now() > v_shot.server_received_at + interval '18 seconds') then
      raise exception 'FORBIDDEN_RESOLVE: Atış sonucunu yalnızca vuruşu yapan oyuncu onaylayabilir.';
    end if;
  end if;

  -- Top dizilimi bütünlük kontrolü: tam 16 top ve cebe girmeyenler masa içinde olmalı
  if jsonb_typeof(p_result_balls) <> 'array' or jsonb_array_length(p_result_balls) <> 16 then
    raise exception 'INVALID_BALL_STATE: Sonuç masa durumu 16 top içermelidir.';
  end if;

  select count(*) into v_invalid_ball_count
  from jsonb_array_elements(p_result_balls) as b
  where coalesce((b->>'pocketed')::boolean, false) = false
    and (
      abs(coalesce((b->>'x')::double precision, 99)) > 1.25
      or abs(coalesce((b->>'z')::double precision, 99)) > 0.70
    );

  if v_invalid_ball_count > 0 then
    raise exception 'OUT_OF_BOUNDS_BALL: Masa sınırları dışında geçersiz top konumu tespit edildi.';
  end if;

  if p_next_turn_user_id <> v_match.player1_id and p_next_turn_user_id <> v_match.player2_id then
    raise exception 'INVALID_NEXT_TURN: Sıradaki oyuncu bu maçın katılımcısı değil.';
  end if;

  v_p1_fouls := v_match.player1_fouls + case when p_is_foul and v_shot.shooter_id = v_match.player1_id then 1 else 0 end;
  v_p2_fouls := v_match.player2_fouls + case when p_is_foul and v_shot.shooter_id = v_match.player2_id then 1 else 0 end;

  update public.billiards_shots
  set
    status = 'resolved',
    result_balls_json = p_result_balls,
    pocketed_balls = coalesce(p_pocketed_balls, '{}'::integer[]),
    first_contact_ball_id = p_first_contact_ball_id,
    is_foul = coalesce(p_is_foul, false),
    foul_reason = p_foul_reason,
    next_turn_user_id = p_next_turn_user_id,
    resolved_at = now()
  where id = p_shot_id;

  if p_winner_id is not null then
    return public._billiards_finalize_match_internal(
      p_match_id,
      p_winner_id,
      coalesce(p_win_reason, 'eight_ball_pocketed'),
      greatest(0, least(8, coalesce(p_player1_score, 0)))::smallint,
      greatest(0, least(8, coalesce(p_player2_score, 0)))::smallint,
      v_p1_fouls,
      v_p2_fouls,
      p_result_balls
    );
  end if;

  update public.billiards_matches
  set
    current_turn_user_id = p_next_turn_user_id,
    turn_number = turn_number + 1,
    turn_phase = case when p_ball_in_hand then 'ball_in_hand' else 'aiming' end,
    table_open = coalesce(p_table_open, table_open),
    player1_group = p_player1_group,
    player2_group = p_player2_group,
    is_break_shot = false,
    called_pocket = null,
    balls_json = p_result_balls,
    player1_score = greatest(0, least(8, coalesce(p_player1_score, 0)))::smallint,
    player2_score = greatest(0, least(8, coalesce(p_player2_score, 0)))::smallint,
    player1_fouls = v_p1_fouls,
    player2_fouls = v_p2_fouls,
    shot_deadline_at = now() + interval '45 seconds',
    updated_at = now()
  where id = p_match_id
  returning * into v_match;

  return v_match;
end;
$$;

-- ============================================================================
-- RPC 5: BAĞLANTI NABZI (Reconnect Grace Period)
-- ============================================================================
create or replace function public.billiards_heartbeat(p_match_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := now();
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  update public.billiards_matches
  set
    player1_last_seen_at = case when player1_id = v_me then v_now else player1_last_seen_at end,
    player2_last_seen_at = case when player2_id = v_me then v_now else player2_last_seen_at end
  where id = p_match_id
    and (player1_id = v_me or player2_id = v_me)
    and status in ('pending', 'active');

  return v_now;
end;
$$;

-- ============================================================================
-- RPC 6: TESLİM OL / BAĞLANTI KOPMASI HÜKMEN GALİBİYET
-- ============================================================================
create or replace function public.billiards_surrender(
  p_match_id uuid,
  p_claim_opponent_disconnect boolean default false
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
  v_winner_id uuid;
  v_reason text;
  v_opp_seen timestamptz;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED: Oturum açmanız gerekiyor.';
  end if;

  select * into v_match
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND: Maç bulunamadı.';
  end if;
  if v_match.player1_id <> v_me and v_match.player2_id <> v_me then
    raise exception 'FORBIDDEN: Bu maçın oyuncusu değilsin.';
  end if;
  if v_match.status = 'pending' then
    update public.billiards_matches
    set status = 'cancelled', updated_at = now()
    where id = p_match_id
    returning * into v_match;
    return v_match;
  end if;
  if v_match.status <> 'active' then
    return v_match;
  end if;

  if p_claim_opponent_disconnect then
    v_opp_seen := case when v_me = v_match.player1_id then v_match.player2_last_seen_at else v_match.player1_last_seen_at end;
    if v_opp_seen is not null and now() - v_opp_seen < interval '45 seconds' then
      raise exception 'RECONNECT_WINDOW_ACTIVE: Rakibe yeniden bağlanması için 45 saniye tanınıyor.';
    end if;
    v_winner_id := v_me;
    v_reason := 'opponent_disconnected';
  else
    v_winner_id := case when v_me = v_match.player1_id then v_match.player2_id else v_match.player1_id end;
    v_reason := 'opponent_surrendered';
  end if;

  return public._billiards_finalize_match_internal(
    p_match_id,
    v_winner_id,
    v_reason,
    v_match.player1_score,
    v_match.player2_score,
    v_match.player1_fouls,
    v_match.player2_fouls,
    null
  );
end;
$$;

-- ============================================================================
-- RPC 7: RÖVANŞ İSTE / KABUL ET
-- ============================================================================
create or replace function public.billiards_request_rematch(
  p_match_id uuid,
  p_initial_balls jsonb
)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_old public.billiards_matches;
  v_new public.billiards_matches;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if jsonb_typeof(p_initial_balls) <> 'array' or jsonb_array_length(p_initial_balls) <> 16 then
    raise exception 'INVALID_RACK';
  end if;

  select * into v_old
  from public.billiards_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;
  if v_old.player1_id <> v_me and v_old.player2_id <> v_me then
    raise exception 'FORBIDDEN';
  end if;

  if v_old.rematch_match_id is not null then
    select * into v_new from public.billiards_matches where id = v_old.rematch_match_id;
    return v_new;
  end if;

  -- İlk isteyen rövanş bayrağını koyar; karşı taraf onaylayınca yeni maç hemen 'active' açılır
  if v_old.rematch_requested_by is null or v_old.rematch_requested_by = v_me then
    update public.billiards_matches
    set rematch_requested_by = v_me, updated_at = now()
    where id = p_match_id
    returning * into v_old;
    return v_old;
  end if;

  -- Karşı taraf rövanşı onayladı: break sırasını değiştirerek yeni aktif maç oluştur
  insert into public.billiards_matches (
    conversation_id,
    player1_id,
    player2_id,
    status,
    current_turn_user_id,
    turn_number,
    turn_phase,
    table_open,
    is_break_shot,
    balls_json,
    started_at,
    shot_deadline_at,
    player1_last_seen_at,
    player2_last_seen_at
  )
  values (
    v_old.conversation_id,
    v_old.player2_id,
    v_old.player1_id,
    'active',
    v_old.player2_id,
    1,
    'aiming',
    true,
    true,
    p_initial_balls,
    now(),
    now() + interval '45 seconds',
    now(),
    now()
  )
  returning * into v_new;

  update public.billiards_matches
  set rematch_match_id = v_new.id, updated_at = now()
  where id = p_match_id;

  return v_new;
end;
$$;

-- ============================================================================
-- RPC 8: BEKLEYEN DAVETİ İPTAL ET
-- ============================================================================
create or replace function public.billiards_cancel_invite(p_match_id uuid)
returns public.billiards_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_match public.billiards_matches;
begin
  if v_me is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  update public.billiards_matches
  set status = 'cancelled', updated_at = now()
  where id = p_match_id
    and status = 'pending'
    and (player1_id = v_me or player2_id = v_me)
  returning * into v_match;
  return v_match;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI (Canlı Maç ve Atış Akışı)
-- ============================================================================
alter table public.billiards_matches replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.billiards_matches;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.billiards_shots;
exception when duplicate_object then null;
end $$;

grant select on public.billiards_matches to authenticated;
grant select on public.billiards_shots to authenticated;
grant select on public.billiards_match_history to authenticated;
grant select on public.billiards_player_stats to authenticated;

grant execute on function public.billiards_create_invite(uuid, uuid, jsonb) to authenticated;
grant execute on function public.billiards_respond_invite(uuid, text) to authenticated;
grant execute on function public.billiards_submit_shot(uuid, text, text, double precision, double precision, double precision, double precision, smallint, double precision, double precision, timestamptz) to authenticated;
grant execute on function public.billiards_resolve_shot(uuid, uuid, jsonb, integer[], smallint, boolean, text, uuid, boolean, boolean, text, text, smallint, smallint, uuid, text) to authenticated;
grant execute on function public.billiards_heartbeat(uuid) to authenticated;
grant execute on function public.billiards_surrender(uuid, boolean) to authenticated;
grant execute on function public.billiards_request_rematch(uuid, jsonb) to authenticated;
grant execute on function public.billiards_cancel_invite(uuid) to authenticated;

notify pgrst, 'reload schema';
