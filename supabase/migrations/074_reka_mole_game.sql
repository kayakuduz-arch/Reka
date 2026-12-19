-- ============================================================================
-- REKA "KÖSTEBEK KİM?" — GERÇEK ZAMANLI MULTIPLAYER SOSYAL ÇIKARIM OYUNU
-- MIGRATION 074
-- 10.000+ Kelimelik Veritabanı + Gizli Rol/Oy RLS + Sunucu Otoriteli RPC'ler
-- ============================================================================

-- 1. KELİME VERİTABANI TABLOSU
create table if not exists public.mole_words (
  id text primary key,
  word text not null,
  category_id text not null,
  difficulty text not null check (difficulty in ('easy', 'medium')),
  word_group text not null,
  close_word text not null
);

create index if not exists idx_mole_words_category on public.mole_words (category_id);
create index if not exists idx_mole_words_cat_diff on public.mole_words (category_id, difficulty);

-- 2. ODALAR
create table if not exists public.mole_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text unique not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished', 'cancelled')),
  phase text not null default 'lobby' check (phase in (
    'lobby',
    'role_reveal',
    'clue',
    'discussion',
    'voting',
    'runoff_voting',
    'mole_final_guess',
    'finished'
  )),
  game_mode text not null default 'classic' check (game_mode in ('classic', 'close_word')),
  max_players int not null default 6 check (max_players between 3 and 10),
  mole_count int not null default 1 check (mole_count in (1, 2)),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  category_ids text[] not null default array['genel', 'hayvanlar', 'yemekler']::text[],
  clue_seconds int not null default 35 check (clue_seconds between 15 and 120),
  discussion_seconds int not null default 90 check (discussion_seconds between 30 and 300),
  voting_seconds int not null default 45 check (voting_seconds between 15 and 120),
  max_rounds int not null default 3 check (max_rounds between 1 and 10),
  current_round int not null default 0,
  active_category_id text,
  speaker_order uuid[] not null default '{}',
  speaker_index int not null default 0,
  current_speaker_id uuid references auth.users(id) on delete set null,
  clues_json jsonb not null default '[]'::jsonb,
  runoff_candidate_ids uuid[] not null default '{}',
  vote_history_json jsonb not null default '[]'::jsonb,
  caught_mole_id uuid references auth.users(id) on delete set null,
  caught_mole_guess text,
  caught_mole_guess_correct boolean,
  last_eliminated_id uuid references auth.users(id) on delete set null,
  last_eliminated_was_mole boolean,
  phase_started_at timestamptz,
  phase_ends_at timestamptz,
  winner_team text check (winner_team in ('civilians', 'mole')),
  win_reason text,
  revealed_secret_word text,
  revealed_close_word text,
  revealed_mole_ids uuid[] not null default '{}',
  used_word_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_mole_rooms_open
  on public.mole_rooms (visibility, status, created_at desc);

create index if not exists idx_mole_rooms_code
  on public.mole_rooms (room_code);

-- 3. ODA OYUNCULARI (Gizli rol bilgisi burada ASLA tutulmaz!)
create table if not exists public.mole_room_players (
  room_id uuid not null references public.mole_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index int not null default 0,
  status text not null default 'joined' check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  is_alive boolean not null default true,
  has_voted boolean not null default false,
  score int not null default 0,
  last_delta int not null default 0,
  eliminated_round int,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists idx_mole_players_user
  on public.mole_room_players (user_id, status);

-- 4. GİZLİ ROL VE KELİME TABLOSU (Yalnızca kendi user_id'si görebilir!)
create table if not exists public.mole_player_roles (
  room_id uuid not null references public.mole_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_mole boolean not null default false,
  shown_word text,
  category_id text,
  word_id text,
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- 5. SUNUCUYA ÖZEL GİZLİ ODA BİLGİSİ (İstemcilerden tamamen kapalı!)
create table if not exists public.mole_room_secrets (
  room_id uuid primary key references public.mole_rooms(id) on delete cascade,
  word_id text not null,
  category_id text not null,
  secret_word text not null,
  close_word text not null,
  mole_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- 6. GİZLİ OYLAR (Oylama bitene kadar sadece oy veren kendi oyunu görür; değiştiremez!)
create table if not exists public.mole_votes (
  room_id uuid not null references public.mole_rooms(id) on delete cascade,
  round_number int not null,
  vote_stage int not null default 1 check (vote_stage in (1, 2)),
  voter_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, round_number, vote_stage, voter_id)
);

-- 7. TARTIŞMA SOHBETİ & SİSTEM MESAJLARI
create table if not exists public.mole_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.mole_rooms(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text not null default '',
  body text not null,
  kind text not null default 'chat' check (kind in ('chat', 'emote', 'system', 'clue')),
  created_at timestamptz not null default now()
);

create index if not exists idx_mole_messages_room
  on public.mole_messages (room_id, created_at asc);

-- 8. OYUNCU İSTATİSTİKLERİ (Reka Profil Entegrasyonu)
create table if not exists public.mole_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  matches_played int not null default 0,
  wins int not null default 0,
  civilian_wins int not null default 0,
  mole_wins int not null default 0,
  moles_caught int not null default 0,
  final_guess_wins int not null default 0,
  current_streak int not null default 0,
  best_streak int not null default 0,
  total_score int not null default 0,
  updated_at timestamptz not null default now()
);

-- 9. OYUN GEÇMİŞİ
create table if not exists public.mole_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.mole_rooms(id) on delete cascade,
  room_code text not null,
  game_mode text not null,
  category_id text,
  secret_word text not null,
  close_word text,
  winner_team text not null,
  win_reason text not null,
  player_ids uuid[] not null default '{}',
  mole_ids uuid[] not null default '{}',
  scores_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mole_history_players
  on public.mole_match_history using gin (player_ids);

-- ============================================================================
-- RLS POLİTİKALARI (GİZLİLİK GÜVENCESİ)
-- ============================================================================

alter table public.mole_words enable row level security;
alter table public.mole_rooms enable row level security;
alter table public.mole_room_players enable row level security;
alter table public.mole_player_roles enable row level security;
alter table public.mole_room_secrets enable row level security;
alter table public.mole_votes enable row level security;
alter table public.mole_messages enable row level security;
alter table public.mole_player_stats enable row level security;
alter table public.mole_match_history enable row level security;

-- mole_words: kimliği doğrulanmış herkes okuyabilir (aktif oda sırrı ayrı tabloda!)
drop policy if exists mole_words_select on public.mole_words;
create policy mole_words_select on public.mole_words
  for select to authenticated using (true);

-- Üyelik yardımcı fonksiyonu
create or replace function public._mole_is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.mole_room_players
    where room_id = p_room_id and user_id = auth.uid() and status in ('invited', 'joined')
  ) or exists (
    select 1 from public.mole_rooms
    where id = p_room_id and host_id = auth.uid()
  );
$$;

-- mole_rooms: açık odalar veya üye olunan odalar
drop policy if exists mole_rooms_select on public.mole_rooms;
create policy mole_rooms_select on public.mole_rooms
  for select to authenticated
  using (
    visibility = 'public'
    or host_id = auth.uid()
    or public._mole_is_room_member(id)
  );

-- mole_room_players: açık odadaki veya üye olunan odadaki oyuncular
drop policy if exists mole_players_select on public.mole_room_players;
create policy mole_players_select on public.mole_room_players
  for select to authenticated
  using (
    user_id = auth.uid()
    or public._mole_is_room_member(room_id)
    or exists (
      select 1 from public.mole_rooms r
      where r.id = room_id and r.visibility = 'public'
    )
  );

-- mole_player_roles: SADECE KENDİ ROLÜNÜ GÖREBİLİR!
drop policy if exists mole_roles_select_own on public.mole_player_roles;
create policy mole_roles_select_own on public.mole_player_roles
  for select to authenticated
  using (user_id = auth.uid());

-- mole_room_secrets: İSTEMCİLERE TAMAMEN KAPALI!
revoke all on public.mole_room_secrets from anon, authenticated;

-- mole_votes: SADECE KENDİ OYUNU GÖREBİLİR!
drop policy if exists mole_votes_select_own on public.mole_votes;
create policy mole_votes_select_own on public.mole_votes
  for select to authenticated
  using (voter_id = auth.uid());

-- mole_messages: oda üyeleri okuyabilir
drop policy if exists mole_messages_select on public.mole_messages;
create policy mole_messages_select on public.mole_messages
  for select to authenticated
  using (public._mole_is_room_member(room_id));

-- mole_player_stats: profillerde gösterim için herkes okuyabilir
drop policy if exists mole_stats_select on public.mole_player_stats;
create policy mole_stats_select on public.mole_player_stats
  for select to authenticated using (true);

-- mole_match_history: maçta yer alan oyuncular okuyabilir
drop policy if exists mole_history_select on public.mole_match_history;
create policy mole_history_select on public.mole_match_history
  for select to authenticated
  using (auth.uid() = any(player_ids));

-- ============================================================================
-- YARDIMCI FONKSİYONLAR
-- ============================================================================

create or replace function public._mole_gen_room_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_attempt int := 0;
begin
  loop
    v_attempt := v_attempt + 1;
    v_code := 'REKA' || lpad(((floor(random() * 9000) + 1000)::int)::text, 4, '0');
    exit when not exists (select 1 from public.mole_rooms where room_code = v_code) or v_attempt > 50;
  end loop;
  return v_code;
end;
$$;

create or replace function public._mole_normalize_tr(p_input text)
returns text
language plpgsql
immutable
as $$
declare
  v text := coalesce(p_input, '');
begin
  v := replace(v, 'İ', 'i');
  v := replace(v, 'I', 'i');
  v := replace(v, 'ı', 'i');
  v := lower(v);
  v := translate(v, 'çğıöşüâîû', 'cgiosuaiu');
  v := regexp_replace(v, '[^a-z0-9]+', ' ', 'g');
  v := trim(regexp_replace(v, '\s+', ' ', 'g'));
  return v;
end;
$$;

create or replace function public._mole_levenshtein(s1 text, s2 text)
returns int
language plpgsql
immutable
as $$
declare
  n int := length(s1);
  m int := length(s2);
  prev_row int[];
  curr_row int[];
  i int;
  j int;
  cost int;
begin
  if n = 0 then return m; end if;
  if m = 0 then return n; end if;
  if abs(n - m) > 3 then return abs(n - m); end if;

  for j in 0..m loop
    prev_row[j + 1] := j;
  end loop;

  for i in 1..n loop
    curr_row[1] := i;
    for j in 1..m loop
      cost := case when substr(s1, i, 1) = substr(s2, j, 1) then 0 else 1 end;
      curr_row[j + 1] := least(
        prev_row[j + 1] + 1,
        curr_row[j] + 1,
        prev_row[j] + cost
      );
    end loop;
    prev_row := curr_row;
  end loop;

  return prev_row[m + 1];
end;
$$;

-- Maç bitirme & puanlama + profil istatistiği güncelleme
create or replace function public._mole_finish_match_internal(
  p_room_id uuid,
  p_winner_team text,
  p_win_reason text,
  p_final_guess_winner uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_player record;
  v_is_mole boolean;
  v_won boolean;
  v_delta int;
  v_player_ids uuid[] := '{}';
  v_scores jsonb := '[]'::jsonb;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found or v_room.phase = 'finished' then
    return;
  end if;

  select * into v_secret from public.mole_room_secrets where room_id = p_room_id;

  -- Her oyuncu için puanları ve istatistikleri hesapla
  for v_player in
    select p.user_id, p.is_alive, p.score
    from public.mole_room_players p
    where p.room_id = p_room_id and p.status = 'joined'
    order by p.seat_index asc
  loop
    v_player_ids := array_append(v_player_ids, v_player.user_id);
    v_is_mole := v_player.user_id = any(coalesce(v_secret.mole_ids, '{}'));
    v_won := (p_winner_team = 'mole' and v_is_mole)
             or (p_winner_team = 'civilians' and not v_is_mole);

    v_delta := 0;
    if p_winner_team = 'civilians' then
      if not v_is_mole then
        v_delta := case when v_player.is_alive then 100 else 65 end;
      else
        v_delta := 0;
      end if;
    else
      if v_is_mole then
        v_delta := case when p_final_guess_winner = v_player.user_id then 150 else 120 end;
      else
        v_delta := 0;
      end if;
    end if;

    update public.mole_room_players
    set score = score + v_delta,
        last_delta = v_delta
    where room_id = p_room_id and user_id = v_player.user_id;

    v_scores := v_scores || jsonb_build_object(
      'userId', v_player.user_id,
      'isMole', v_is_mole,
      'score', v_player.score + v_delta,
      'delta', v_delta,
      'won', v_won
    );

    -- Profil istatistiklerini güncelle
    insert into public.mole_player_stats (
      user_id, matches_played, wins, civilian_wins, mole_wins,
      moles_caught, final_guess_wins, current_streak, best_streak, total_score, updated_at
    )
    values (
      v_player.user_id,
      1,
      case when v_won then 1 else 0 end,
      case when v_won and not v_is_mole then 1 else 0 end,
      case when v_won and v_is_mole then 1 else 0 end,
      case when p_winner_team = 'civilians' and not v_is_mole then 1 else 0 end,
      case when p_final_guess_winner = v_player.user_id then 1 else 0 end,
      case when v_won then 1 else 0 end,
      case when v_won then 1 else 0 end,
      v_delta,
      now()
    )
    on conflict (user_id) do update set
      matches_played = public.mole_player_stats.matches_played + 1,
      wins = public.mole_player_stats.wins + (case when v_won then 1 else 0 end),
      civilian_wins = public.mole_player_stats.civilian_wins + (case when v_won and not v_is_mole then 1 else 0 end),
      mole_wins = public.mole_player_stats.mole_wins + (case when v_won and v_is_mole then 1 else 0 end),
      moles_caught = public.mole_player_stats.moles_caught + (case when p_winner_team = 'civilians' and not v_is_mole then 1 else 0 end),
      final_guess_wins = public.mole_player_stats.final_guess_wins + (case when p_final_guess_winner = v_player.user_id then 1 else 0 end),
      current_streak = case when v_won then public.mole_player_stats.current_streak + 1 else 0 end,
      best_streak = greatest(
        public.mole_player_stats.best_streak,
        case when v_won then public.mole_player_stats.current_streak + 1 else 0 end
      ),
      total_score = public.mole_player_stats.total_score + v_delta,
      updated_at = now();
  end loop;

  -- Oda durumunu tamamla ve gizli kelime + köstebekleri ARTIK açıkla
  update public.mole_rooms
  set status = 'finished',
      phase = 'finished',
      winner_team = p_winner_team,
      win_reason = p_win_reason,
      revealed_secret_word = coalesce(v_secret.secret_word, ''),
      revealed_close_word = coalesce(v_secret.close_word, ''),
      revealed_mole_ids = coalesce(v_secret.mole_ids, '{}'),
      current_speaker_id = null,
      phase_started_at = now(),
      phase_ends_at = null,
      finished_at = now(),
      updated_at = now()
  where id = p_room_id;

  -- Maç geçmişine kaydet
  insert into public.mole_match_history (
    room_id, room_code, game_mode, category_id, secret_word, close_word,
    winner_team, win_reason, player_ids, mole_ids, scores_json
  )
  values (
    p_room_id,
    v_room.room_code,
    v_room.game_mode,
    coalesce(v_secret.category_id, v_room.active_category_id),
    coalesce(v_secret.secret_word, ''),
    case when v_room.game_mode = 'close_word' then v_secret.close_word else null end,
    p_winner_team,
    p_win_reason,
    v_player_ids,
    coalesce(v_secret.mole_ids, '{}'),
    v_scores
  );

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    null,
    'Sistem',
    case
      when p_winner_team = 'civilians' then '🎉 Normal oyuncular kazandı! Gizli kelime: ' || coalesce(v_secret.secret_word, '')
      else '🕵️ Köstebek kazandı! Gizli kelime: ' || coalesce(v_secret.secret_word, '')
    end,
    'system'
  );
end;
$$;

-- Yeni ipucu turu başlatma yardımcı fonksiyonu
create or replace function public._mole_begin_clue_round(p_room_id uuid, p_next_round int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.mole_rooms%rowtype;
  v_order uuid[];
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then return; end if;

  select array_agg(user_id order by random())
  into v_order
  from public.mole_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true;

  if coalesce(array_length(v_order, 1), 0) = 0 then
    return;
  end if;

  update public.mole_room_players
  set has_voted = false
  where room_id = p_room_id and status = 'joined';

  update public.mole_rooms
  set current_round = p_next_round,
      phase = 'clue',
      speaker_order = v_order,
      speaker_index = 0,
      current_speaker_id = v_order[1],
      runoff_candidate_ids = '{}',
      caught_mole_id = null,
      phase_started_at = now(),
      phase_ends_at = now() + make_interval(secs => v_room.clue_seconds),
      updated_at = now()
  where id = p_room_id;

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    null,
    'Sistem',
    '🗣️ ' || p_next_round || '. Tur başladı! Oyuncular sırayla ipucu verecek.',
    'system'
  );
end;
$$;

-- ============================================================================
-- SUNUCU OTORİTELİ RPC FONKSİYONLARI
-- ============================================================================

-- 1. ODA OLUŞTURMA
create or replace function public.mole_create_room(
  p_game_mode text default 'classic',
  p_max_players int default 6,
  p_mole_count int default 1,
  p_visibility text default 'public',
  p_category_ids text[] default array['genel', 'hayvanlar', 'yemekler']::text[],
  p_clue_seconds int default 35,
  p_discussion_seconds int default 90,
  p_voting_seconds int default 45,
  p_max_rounds int default 3
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_cats text[];
begin
  if v_uid is null then
    raise exception 'Oturum açmanız gerekiyor.';
  end if;

  v_cats := case
    when p_category_ids is null or array_length(p_category_ids, 1) is null
      then array['genel', 'hayvanlar', 'yemekler']::text[]
    else p_category_ids
  end;

  insert into public.mole_rooms (
    room_code, host_id, status, phase, game_mode, max_players, mole_count,
    visibility, category_ids, clue_seconds, discussion_seconds, voting_seconds, max_rounds
  )
  values (
    public._mole_gen_room_code(),
    v_uid,
    'lobby',
    'lobby',
    case when p_game_mode in ('classic', 'close_word') then p_game_mode else 'classic' end,
    greatest(3, least(10, coalesce(p_max_players, 6))),
    case when p_mole_count = 2 then 2 else 1 end,
    case when p_visibility = 'private' then 'private' else 'public' end,
    v_cats,
    greatest(15, least(120, coalesce(p_clue_seconds, 35))),
    greatest(30, least(300, coalesce(p_discussion_seconds, 90))),
    greatest(15, least(120, coalesce(p_voting_seconds, 45))),
    greatest(1, least(10, coalesce(p_max_rounds, 3)))
  )
  returning * into v_room;

  insert into public.mole_room_players (room_id, user_id, seat_index, status, is_ready, is_alive)
  values (v_room.id, v_uid, 0, 'joined', true, true);

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (v_room.id, null, 'Sistem', '🕵️ Oda oluşturuldu! Oda kodu: ' || v_room.room_code, 'system');

  return v_room;
end;
$$;

-- 2. ODA SAHİBİ LOBİDE AYARLARI GÜNCELLEYEBİLİR
create or replace function public.mole_update_settings(
  p_room_id uuid,
  p_game_mode text default null,
  p_max_players int default null,
  p_mole_count int default null,
  p_visibility text default null,
  p_category_ids text[] default null,
  p_clue_seconds int default null,
  p_discussion_seconds int default null,
  p_voting_seconds int default null,
  p_max_rounds int default null
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Yalnızca oda sahibi ayarları değiştirebilir.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Oyun başladıktan sonra ayarlar değiştirilemez.'; end if;

  update public.mole_rooms
  set game_mode = case when p_game_mode in ('classic', 'close_word') then p_game_mode else game_mode end,
      max_players = case when p_max_players is not null then greatest(3, least(10, p_max_players)) else max_players end,
      mole_count = case when p_mole_count in (1, 2) then p_mole_count else mole_count end,
      visibility = case when p_visibility in ('public', 'private') then p_visibility else visibility end,
      category_ids = case when p_category_ids is not null and array_length(p_category_ids, 1) > 0 then p_category_ids else category_ids end,
      clue_seconds = case when p_clue_seconds is not null then greatest(15, least(120, p_clue_seconds)) else clue_seconds end,
      discussion_seconds = case when p_discussion_seconds is not null then greatest(30, least(300, p_discussion_seconds)) else discussion_seconds end,
      voting_seconds = case when p_voting_seconds is not null then greatest(15, least(120, p_voting_seconds)) else voting_seconds end,
      max_rounds = case when p_max_rounds is not null then greatest(1, least(10, p_max_rounds)) else max_rounds end,
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- 3. AÇIK ODALARI LİSTELE
create or replace function public.mole_list_open_rooms()
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  status text,
  game_mode text,
  max_players int,
  mole_count int,
  category_ids text[],
  max_rounds int,
  player_count bigint,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    r.id,
    r.room_code,
    r.host_id,
    r.status,
    r.game_mode,
    r.max_players,
    r.mole_count,
    r.category_ids,
    r.max_rounds,
    (select count(*) from public.mole_room_players p where p.room_id = r.id and p.status = 'joined') as player_count,
    r.created_at
  from public.mole_rooms r
  where r.visibility = 'public'
    and r.status = 'lobby'
    and r.created_at > now() - interval '6 hours'
    and (select count(*) from public.mole_room_players p where p.room_id = r.id and p.status = 'joined') > 0
  order by r.created_at desc
  limit 40;
$$;

-- 4. ODAYA KATIL (Oda ID veya REKA8241 kodu ile, yeniden bağlanma destekli!)
create or replace function public.mole_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_existing public.mole_room_players%rowtype;
  v_joined_count int;
  v_next_seat int;
begin
  if v_uid is null then raise exception 'Oturum açmanız gerekiyor.'; end if;

  if p_room_id is not null then
    select * into v_room from public.mole_rooms where id = p_room_id for update;
  elsif p_room_code is not null then
    select * into v_room
    from public.mole_rooms
    where upper(room_code) = upper(trim(p_room_code))
    for update;
  end if;

  if not found then
    raise exception 'Oda bulunamadı. Oda kodunu kontrol edin.';
  end if;

  if v_room.status = 'cancelled' then
    raise exception 'Bu oda kapatılmış.';
  end if;

  select * into v_existing
  from public.mole_room_players
  where room_id = v_room.id and user_id = v_uid;

  -- Yeniden bağlanma / davet kabulü
  if found then
    if v_existing.status = 'joined' then
      update public.mole_room_players
      set last_seen_at = now()
      where room_id = v_room.id and user_id = v_uid;
      return v_room;
    end if;

    if v_room.status = 'playing' and v_existing.status = 'left' then
      -- Maç ortasında düşen oyuncu geri dönebilir (hayatta/elenmiş durumu korunur)
      update public.mole_room_players
      set status = 'joined', last_seen_at = now()
      where room_id = v_room.id and user_id = v_uid;
      return v_room;
    end if;

    if v_room.status <> 'lobby' then
      raise exception 'Oyun zaten başlamış.';
    end if;

    select count(*) into v_joined_count
    from public.mole_room_players
    where room_id = v_room.id and status = 'joined';

    if v_joined_count >= v_room.max_players then
      raise exception 'Oda dolu.';
    end if;

    update public.mole_room_players
    set status = 'joined', is_ready = false, is_alive = true, last_seen_at = now()
    where room_id = v_room.id and user_id = v_uid;

    return v_room;
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'Bu oda şu anda oyunda.';
  end if;

  select count(*) into v_joined_count
  from public.mole_room_players
  where room_id = v_room.id and status = 'joined';

  if v_joined_count >= v_room.max_players then
    raise exception 'Oda dolu (% / % oyuncu).', v_joined_count, v_room.max_players;
  end if;

  select coalesce(max(seat_index), -1) + 1 into v_next_seat
  from public.mole_room_players
  where room_id = v_room.id;

  insert into public.mole_room_players (room_id, user_id, seat_index, status, is_ready, is_alive)
  values (v_room.id, v_uid, v_next_seat, 'joined', false, true);

  update public.mole_rooms set updated_at = now() where id = v_room.id;
  return v_room;
end;
$$;

-- 5. RASTGELE AÇIK ODAYA KATIL
create or replace function public.mole_join_random_room()
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_id uuid;
begin
  select r.id into v_room_id
  from public.mole_rooms r
  where r.visibility = 'public'
    and r.status = 'lobby'
    and r.created_at > now() - interval '6 hours'
    and (select count(*) from public.mole_room_players p where p.room_id = r.id and p.status = 'joined') > 0
    and (select count(*) from public.mole_room_players p where p.room_id = r.id and p.status = 'joined') < r.max_players
  order by (select count(*) from public.mole_room_players p where p.room_id = r.id and p.status = 'joined') desc, r.created_at desc
  limit 1;

  if v_room_id is null then
    raise exception 'Şu anda katılınabilir açık oda yok. Yeni bir oda oluşturabilirsiniz!';
  end if;

  return public.mole_join_room(v_room_id, null);
end;
$$;

-- 6. ARKADAŞ DAVET ET & DAVETİ REDDET
create or replace function public.mole_invite_player(
  p_room_id uuid,
  p_target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_next_seat int;
begin
  select * into v_room from public.mole_rooms where id = p_room_id;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not public._mole_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Sadece bekleme salonunda davet gönderilebilir.'; end if;
  if p_target_user_id = v_uid then return; end if;

  select coalesce(max(seat_index), -1) + 1 into v_next_seat
  from public.mole_room_players where room_id = p_room_id;

  insert into public.mole_room_players (room_id, user_id, seat_index, status, is_ready, is_alive)
  values (p_room_id, p_target_user_id, v_next_seat, 'invited', false, true)
  on conflict (room_id, user_id) do update
  set status = case when public.mole_room_players.status = 'joined' then 'joined' else 'invited' end,
      last_seen_at = now();
end;
$$;

create or replace function public.mole_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.mole_room_players
  where room_id = p_room_id and user_id = auth.uid() and status = 'invited';
end;
$$;

-- 7. HAZIR DURUMU
create or replace function public.mole_set_ready(
  p_room_id uuid,
  p_ready boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mole_room_players
  set is_ready = coalesce(p_ready, false), last_seen_at = now()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
end;
$$;

-- 8. OYUNU BAŞLAT (Sunucuda güvenli kelime seçimi + gizli rol dağıtımı)
create or replace function public.mole_start_game(
  p_room_id uuid,
  p_fallback_word text default null,
  p_fallback_close_word text default null,
  p_fallback_category_id text default null,
  p_fallback_word_id text default null
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_players uuid[];
  v_player_count int;
  v_actual_moles int;
  v_mole_ids uuid[];
  v_word_row public.mole_words%rowtype;
  v_secret_word text;
  v_close_word text;
  v_cat_id text;
  v_word_id text;
  v_pid uuid;
  v_is_mole boolean;
  v_shown text;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Oyunu yalnızca oda sahibi başlatabilir.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Oyun zaten başlamış.'; end if;

  select array_agg(user_id order by random())
  into v_players
  from public.mole_room_players
  where room_id = p_room_id and status = 'joined';

  v_player_count := coalesce(array_length(v_players, 1), 0);
  if v_player_count < 3 then
    raise exception 'Köstebek Kim? en az 3 oyuncu ile oynanır (Şu an: %).', v_player_count;
  end if;

  -- 2 köstebek yalnızca 5+ oyuncuda adil çalışır; 3-4 oyuncuda otomatik 1 köstebek
  v_actual_moles := case
    when v_room.mole_count = 2 and v_player_count >= 5 then 2
    else 1
  end;

  v_mole_ids := v_players[1:v_actual_moles];

  -- 10.000+ kelimelik sunucu veritabanından daha önce kullanılmamış kelime seç
  select * into v_word_row
  from public.mole_words
  where category_id = any(v_room.category_ids)
    and not (id = any(v_room.used_word_ids))
  order by random()
  limit 1;

  -- Seçili kategoride tüm kelimeler bittiyse havuzu tekrar aç
  if not found then
    select * into v_word_row
    from public.mole_words
    where category_id = any(v_room.category_ids)
    order by random()
    limit 1;
  end if;

  if found then
    v_word_id := v_word_row.id;
    v_cat_id := v_word_row.category_id;
    v_secret_word := v_word_row.word;
    v_close_word := v_word_row.close_word;
  elsif p_fallback_word is not null and length(trim(p_fallback_word)) > 0 then
    v_word_id := coalesce(p_fallback_word_id, 'fallback_' || gen_random_uuid()::text);
    v_cat_id := coalesce(p_fallback_category_id, v_room.category_ids[1], 'genel');
    v_secret_word := trim(p_fallback_word);
    v_close_word := coalesce(nullif(trim(p_fallback_close_word), ''), 'Sürpriz');
  else
    raise exception 'Kelime veritabanı yüklenemedi. Lütfen 075_reka_mole_words_seed.sql dosyasını çalıştırın.';
  end if;

  -- Sunucu sırrını kaydet (istemcilerden gizli)
  insert into public.mole_room_secrets (room_id, word_id, category_id, secret_word, close_word, mole_ids, updated_at)
  values (p_room_id, v_word_id, v_cat_id, v_secret_word, v_close_word, v_mole_ids, now())
  on conflict (room_id) do update
  set word_id = excluded.word_id,
      category_id = excluded.category_id,
      secret_word = excluded.secret_word,
      close_word = excluded.close_word,
      mole_ids = excluded.mole_ids,
      updated_at = now();

  -- Önceki oyları ve rolleri temizle
  delete from public.mole_votes where room_id = p_room_id;
  delete from public.mole_player_roles where room_id = p_room_id;

  -- Oyuncuları sıfırla & her oyuncuya SADECE kendi gizli rolünü yaz
  update public.mole_room_players
  set is_alive = true,
      has_voted = false,
      last_delta = 0,
      eliminated_round = null
  where room_id = p_room_id and status = 'joined';

  foreach v_pid in array v_players loop
    v_is_mole := v_pid = any(v_mole_ids);
    if v_is_mole then
      v_shown := case when v_room.game_mode = 'close_word' then v_close_word else null end;
    else
      v_shown := v_secret_word;
    end if;

    insert into public.mole_player_roles (room_id, user_id, is_mole, shown_word, category_id, word_id, updated_at)
    values (p_room_id, v_pid, v_is_mole, v_shown, v_cat_id, v_word_id, now());
  end loop;

  -- Rol dağıtım aşamasına geç (8 saniye gizli kart inceleme)
  update public.mole_rooms
  set status = 'playing',
      phase = 'role_reveal',
      current_round = 1,
      active_category_id = v_cat_id,
      speaker_order = '{}',
      speaker_index = 0,
      current_speaker_id = null,
      clues_json = '[]'::jsonb,
      runoff_candidate_ids = '{}',
      vote_history_json = '[]'::jsonb,
      caught_mole_id = null,
      caught_mole_guess = null,
      caught_mole_guess_correct = null,
      last_eliminated_id = null,
      last_eliminated_was_mole = null,
      winner_team = null,
      win_reason = null,
      revealed_secret_word = null,
      revealed_close_word = null,
      revealed_mole_ids = '{}',
      used_word_ids = array_append(v_room.used_word_ids, v_word_id),
      phase_started_at = now(),
      phase_ends_at = now() + interval '8 seconds',
      finished_at = null,
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    null,
    'Sistem',
    '🎭 Gizli roller dağıtıldı! Kartını sadece sen görebilirsin (' || v_actual_moles || ' Köstebek oyunda).',
    'system'
  );

  return v_room;
end;
$$;

-- 9. İPUCU GÖNDERME (Sırayla konuşma + gizli kelimeyi söyleme yasağı)
create or replace function public.mole_submit_clue(
  p_room_id uuid,
  p_clue text,
  p_sender_name text default '',
  p_avatar_url text default null
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_clean text := trim(coalesce(p_clue, ''));
  v_norm_clue text;
  v_norm_secret text;
  v_clues jsonb;
  v_next_index int;
  v_order_len int;
  v_next_speaker uuid;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'clue' then raise exception 'Şu anda ipucu aşamasında değiliz.'; end if;
  if v_room.current_speaker_id <> v_uid then raise exception 'İpucu sırası sizde değil.'; end if;
  if length(v_clean) < 2 then raise exception 'Lütfen anlamlı bir ipucu yazın.'; end if;
  if length(v_clean) > 120 then v_clean := left(v_clean, 120); end if;

  select * into v_secret from public.mole_room_secrets where room_id = p_room_id;
  v_norm_clue := public._mole_normalize_tr(v_clean);
  v_norm_secret := public._mole_normalize_tr(v_secret.secret_word);

  if length(v_norm_secret) >= 2 and position(v_norm_secret in v_norm_clue) > 0 then
    raise exception 'Gizli kelimeyi doğrudan yazmak yasaktır! Farklı bir ipucu verin.';
  end if;

  v_clues := coalesce(v_room.clues_json, '[]'::jsonb) || jsonb_build_object(
    'round', v_room.current_round,
    'userId', v_uid,
    'name', coalesce(nullif(trim(p_sender_name), ''), 'Oyuncu'),
    'avatarUrl', p_avatar_url,
    'text', v_clean,
    'createdAt', now()
  );

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, v_uid, coalesce(nullif(trim(p_sender_name), ''), 'Oyuncu'), v_clean, 'clue');

  v_order_len := coalesce(array_length(v_room.speaker_order, 1), 0);
  v_next_index := v_room.speaker_index + 1;

  -- Hayatta olan sonraki konuşmacıyı bul
  while v_next_index < v_order_len loop
    v_next_speaker := v_room.speaker_order[v_next_index + 1];
    if exists (
      select 1 from public.mole_room_players
      where room_id = p_room_id and user_id = v_next_speaker and status = 'joined' and is_alive = true
    ) then
      exit;
    end if;
    v_next_index := v_next_index + 1;
    v_next_speaker := null;
  end loop;

  if v_next_index < v_order_len and v_next_speaker is not null then
    update public.mole_rooms
    set clues_json = v_clues,
        speaker_index = v_next_index,
        current_speaker_id = v_next_speaker,
        phase_started_at = now(),
        phase_ends_at = now() + make_interval(secs => v_room.clue_seconds),
        updated_at = now()
    where id = p_room_id
    returning * into v_room;
  else
    -- Herkes ipucu verdi -> Tartışma aşamasına geç!
    update public.mole_rooms
    set clues_json = v_clues,
        phase = 'discussion',
        current_speaker_id = null,
        phase_started_at = now(),
        phase_ends_at = now() + make_interval(secs => v_room.discussion_seconds),
        updated_at = now()
    where id = p_room_id
    returning * into v_room;

    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, null, 'Sistem', '💬 Tüm ipuçları verildi! Tartışma aşaması başladı — köstebeği bulun!', 'system');
  end if;

  return v_room;
end;
$$;

-- 10. TARTIŞMA SOHBETİ & EMOJİ GÖNDERME
create or replace function public.mole_send_chat(
  p_room_id uuid,
  p_body text,
  p_sender_name text default '',
  p_kind text default 'chat'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_clean text := trim(coalesce(p_body, ''));
  v_norm_body text;
  v_norm_secret text;
begin
  if not public._mole_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;
  if length(v_clean) = 0 then return; end if;
  if length(v_clean) > 220 then v_clean := left(v_clean, 220); end if;

  select * into v_room from public.mole_rooms where id = p_room_id;

  -- Oyun devam ederken gizli kelimenin sohbete yazılmasını engelle
  if v_room.status = 'playing' and p_kind = 'chat' then
    select * into v_secret from public.mole_room_secrets where room_id = p_room_id;
    v_norm_body := public._mole_normalize_tr(v_clean);
    v_norm_secret := public._mole_normalize_tr(v_secret.secret_word);
    if length(v_norm_secret) >= 2 and position(v_norm_secret in v_norm_body) > 0 then
      raise exception 'Oyun devam ederken gizli kelimeyi sohbete yazamazsınız!';
    end if;
  end if;

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    v_uid,
    coalesce(nullif(trim(p_sender_name), ''), 'Oyuncu'),
    v_clean,
    case when p_kind in ('chat', 'emote') then p_kind else 'chat' end
  );
end;
$$;

-- 11. OYLAMA SONUÇLANDIRMA İÇ FONKSİYONU (Eşitlikte 2. Tur Runoff + Köstebek Son Tahmin Hakkı!)
create or replace function public._mole_finalize_votes_internal(p_room_id uuid)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_stage int;
  v_max_votes int := 0;
  v_top_targets uuid[] := '{}';
  v_tally jsonb := '[]'::jsonb;
  v_eliminated uuid;
  v_is_mole boolean;
  v_alive_moles int;
  v_alive_civilians int;
  v_history_entry jsonb;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase not in ('voting', 'runoff_voting') then
    return v_room;
  end if;

  v_stage := case when v_room.phase = 'runoff_voting' then 2 else 1 end;
  select * into v_secret from public.mole_room_secrets where room_id = p_room_id;

  -- Oy dökümünü hazırla
  with counts as (
    select target_id, count(*)::int as cnt, array_agg(voter_id) as voters
    from public.mole_votes
    where room_id = p_room_id
      and round_number = v_room.current_round
      and vote_stage = v_stage
    group by target_id
    order by cnt desc
  )
  select
    coalesce(max(cnt), 0),
    coalesce(jsonb_agg(jsonb_build_object('targetId', target_id, 'count', cnt, 'voters', voters)), '[]'::jsonb)
  into v_max_votes, v_tally
  from counts;

  if v_max_votes > 0 then
    select array_agg(target_id)
    into v_top_targets
    from (
      select target_id, count(*)::int as cnt
      from public.mole_votes
      where room_id = p_room_id
        and round_number = v_room.current_round
        and vote_stage = v_stage
      group by target_id
      having count(*)::int = v_max_votes
    ) t;
  end if;

  -- Durum A: Hiç oy kullanılmadıysa veya 2. tur (runoff) yine eşitse -> Kimse elenmez!
  if v_max_votes = 0 or (array_length(v_top_targets, 1) > 1 and v_stage = 2) then
    v_history_entry := jsonb_build_object(
      'round', v_room.current_round,
      'stage', v_stage,
      'outcome', 'tie_no_elimination',
      'tally', v_tally
    );

    update public.mole_rooms
    set vote_history_json = coalesce(vote_history_json, '[]'::jsonb) || v_history_entry,
        runoff_candidate_ids = '{}',
        last_eliminated_id = null,
        last_eliminated_was_mole = null
    where id = p_room_id;

    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, null, 'Sistem', '⚖️ Oylar yine eşit çıktı! Kimse elenmedi, yeni ipucu turu başlıyor.', 'system');

    if v_room.current_round >= v_room.max_rounds then
      perform public._mole_finish_match_internal(p_room_id, 'mole', 'Tüm turlar tamamlandı ve köstebek yakalanamadı!');
    else
      perform public._mole_begin_clue_round(p_room_id, v_room.current_round + 1);
    end if;

    select * into v_room from public.mole_rooms where id = p_room_id;
    return v_room;
  end if;

  -- Durum B: İlk oylamada eşitlik -> Sadece eşit oy alanlar arasında 2. oylama!
  if array_length(v_top_targets, 1) > 1 and v_stage = 1 then
    v_history_entry := jsonb_build_object(
      'round', v_room.current_round,
      'stage', 1,
      'outcome', 'runoff_triggered',
      'tiedIds', v_top_targets,
      'tally', v_tally
    );

    update public.mole_room_players
    set has_voted = false
    where room_id = p_room_id and status = 'joined';

    update public.mole_rooms
    set phase = 'runoff_voting',
        runoff_candidate_ids = v_top_targets,
        vote_history_json = coalesce(vote_history_json, '[]'::jsonb) || v_history_entry,
        phase_started_at = now(),
        phase_ends_at = now() + make_interval(secs => greatest(20, v_room.voting_seconds - 10)),
        updated_at = now()
    where id = p_room_id
    returning * into v_room;

    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, null, 'Sistem', '⚖️ Oylamada eşitlik çıktı! Sadece eşit oy alan oyuncular arasında ikinci oylama başlıyor.', 'system');

    return v_room;
  end if;

  -- Durum C: Tek bir oyuncu en fazla oyu aldı -> ELENİR!
  v_eliminated := v_top_targets[1];
  v_is_mole := v_eliminated = any(coalesce(v_secret.mole_ids, '{}'));

  update public.mole_room_players
  set is_alive = false,
      eliminated_round = v_room.current_round
  where room_id = p_room_id and user_id = v_eliminated;

  v_history_entry := jsonb_build_object(
    'round', v_room.current_round,
    'stage', v_stage,
    'outcome', case when v_is_mole then 'mole_caught' else 'civilian_eliminated' end,
    'eliminatedId', v_eliminated,
    'wasMole', v_is_mole,
    'tally', v_tally
  );

  update public.mole_rooms
  set vote_history_json = coalesce(vote_history_json, '[]'::jsonb) || v_history_entry,
      last_eliminated_id = v_eliminated,
      last_eliminated_was_mole = v_is_mole,
      runoff_candidate_ids = '{}'
  where id = p_room_id;

  -- Elenen oyuncu KÖSTEBEK ise -> SON BİR TAHMİN HAKKI!
  if v_is_mole then
    update public.mole_rooms
    set phase = 'mole_final_guess',
        caught_mole_id = v_eliminated,
        caught_mole_guess = null,
        caught_mole_guess_correct = null,
        phase_started_at = now(),
        phase_ends_at = now() + interval '25 seconds',
        updated_at = now()
    where id = p_room_id
    returning * into v_room;

    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (
      p_room_id,
      null,
      'Sistem',
      '🚨 KÖSTEBEK YAKALANDI! Ancak köstebeğin gizli kelimeyi tahmin etmek için SON BİR HAKKI var!',
      'system'
    );

    return v_room;
  end if;

  -- Elenen oyuncu NORMAL OYUNCU ise: köstebek sayısı >= normal oyuncu sayısı kontrolü
  select
    count(*) filter (where user_id = any(coalesce(v_secret.mole_ids, '{}'))),
    count(*) filter (where not (user_id = any(coalesce(v_secret.mole_ids, '{}'))))
  into v_alive_moles, v_alive_civilians
  from public.mole_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true;

  if v_alive_moles >= v_alive_civilians then
    perform public._mole_finish_match_internal(
      p_room_id,
      'mole',
      'Normal oyuncu elendi ve köstebekler sayıca eşitliğe ulaştı!'
    );
  elsif v_room.current_round >= v_room.max_rounds then
    perform public._mole_finish_match_internal(
      p_room_id,
      'mole',
      'Tüm turlar sona erdi ve köstebek hayatta kalmayı başardı!'
    );
  else
    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, null, 'Sistem', '😬 Yanlış tahmin! Elenen kişi köstebek değildi. Yeni ipucu turu başlıyor...', 'system');
    perform public._mole_begin_clue_round(p_room_id, v_room.current_round + 1);
  end if;

  select * into v_room from public.mole_rooms where id = p_room_id;
  return v_room;
end;
$$;

-- 12. GİZLİ OY KULLANMA (Değiştirilemez!)
create or replace function public.mole_cast_vote(
  p_room_id uuid,
  p_target_id uuid
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_stage int;
  v_alive_count int;
  v_vote_count int;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase not in ('voting', 'runoff_voting') then
    raise exception 'Şu anda oylama aşamasında değiliz.';
  end if;

  if not exists (
    select 1 from public.mole_room_players
    where room_id = p_room_id and user_id = v_uid and status = 'joined' and is_alive = true
  ) then
    raise exception 'Yalnızca oyunda kalan oyuncular oy kullanabilir.';
  end if;

  if p_target_id = v_uid then
    raise exception 'Kendinize oy veremezsiniz.';
  end if;

  if not exists (
    select 1 from public.mole_room_players
    where room_id = p_room_id and user_id = p_target_id and status = 'joined' and is_alive = true
  ) then
    raise exception 'Geçersiz oy hedefi.';
  end if;

  if v_room.phase = 'runoff_voting' and not (p_target_id = any(v_room.runoff_candidate_ids)) then
    raise exception 'İkinci oylamada yalnızca eşit oy alan adaylara oy verilebilir.';
  end if;

  v_stage := case when v_room.phase = 'runoff_voting' then 2 else 1 end;

  if exists (
    select 1 from public.mole_votes
    where room_id = p_room_id
      and round_number = v_room.current_round
      and vote_stage = v_stage
      and voter_id = v_uid
  ) then
    raise exception 'Oyunuzu zaten kullandınız, değiştiremezsiniz.';
  end if;

  insert into public.mole_votes (room_id, round_number, vote_stage, voter_id, target_id)
  values (p_room_id, v_room.current_round, v_stage, v_uid, p_target_id);

  update public.mole_room_players
  set has_voted = true, last_seen_at = now()
  where room_id = p_room_id and user_id = v_uid;

  select count(*) into v_alive_count
  from public.mole_room_players
  where room_id = p_room_id and status = 'joined' and is_alive = true;

  select count(*) into v_vote_count
  from public.mole_votes
  where room_id = p_room_id
    and round_number = v_room.current_round
    and vote_stage = v_stage;

  if v_vote_count >= v_alive_count then
    return public._mole_finalize_votes_internal(p_room_id);
  end if;

  return v_room;
end;
$$;

-- 13. YAKALANAN KÖSTEBELİĞİN SON TAHMİN HAKKI
create or replace function public.mole_submit_final_guess(
  p_room_id uuid,
  p_guess text
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_norm_guess text;
  v_norm_secret text;
  v_dist int;
  v_correct boolean := false;
  v_alive_moles int;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'mole_final_guess' then raise exception 'Son tahmin aşamasında değiliz.'; end if;
  if v_room.caught_mole_id <> v_uid then raise exception 'Son tahmin hakkı yakalanan köstebeğe aittir.'; end if;

  select * into v_secret from public.mole_room_secrets where room_id = p_room_id;
  v_norm_guess := public._mole_normalize_tr(p_guess);
  v_norm_secret := public._mole_normalize_tr(v_secret.secret_word);

  if v_norm_guess = v_norm_secret then
    v_correct := true;
  elsif length(v_norm_secret) >= 5 then
    v_dist := public._mole_levenshtein(v_norm_guess, v_norm_secret);
    v_correct := (v_dist <= 1);
  end if;

  update public.mole_rooms
  set caught_mole_guess = trim(coalesce(p_guess, '')),
      caught_mole_guess_correct = v_correct,
      updated_at = now()
  where id = p_room_id;

  if v_correct then
    perform public._mole_finish_match_internal(
      p_room_id,
      'mole',
      'Köstebek son tahmin hakkıyla gizli kelimeyi doğru bildi!',
      v_uid
    );
  else
    -- Başka hayatta köstebek var mı kontrol et (2 köstebekli oyunlarda)
    select count(*) into v_alive_moles
    from public.mole_room_players
    where room_id = p_room_id
      and status = 'joined'
      and is_alive = true
      and user_id = any(coalesce(v_secret.mole_ids, '{}'));

    if v_alive_moles = 0 then
      perform public._mole_finish_match_internal(
        p_room_id,
        'civilians',
        'Köstebek yakalandı ve son tahminini yanlış yaptı!'
      );
    else
      insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
      values (
        p_room_id,
        null,
        'Sistem',
        '❌ Yakalanan köstebek son tahminini bilemedi! Ancak oyunda 1 köstebek daha var — yeni tur başlıyor!',
        'system'
      );
      perform public._mole_begin_clue_round(p_room_id, v_room.current_round + 1);
    end if;
  end if;

  select * into v_room from public.mole_rooms where id = p_room_id;
  return v_room;
end;
$$;

-- 14. AŞAMA İLERLETME / SÜRE DOLUMU YÖNETİMİ
create or replace function public.mole_advance_phase(
  p_room_id uuid,
  p_force boolean default false
)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_is_host boolean;
  v_expired boolean;
  v_next_index int;
  v_order_len int;
  v_next_speaker uuid;
  v_alive_moles int;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not public._mole_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;

  v_is_host := (v_room.host_id = v_uid);
  v_expired := (v_room.phase_ends_at is not null and now() >= v_room.phase_ends_at - interval '1 second');

  if not v_expired and not (p_force and v_is_host) then
    return v_room;
  end if;

  if v_room.phase = 'role_reveal' then
    perform public._mole_begin_clue_round(p_room_id, 1);
    select * into v_room from public.mole_rooms where id = p_room_id;
    return v_room;
  end if;

  if v_room.phase = 'clue' then
    -- Süresi dolan konuşmacıyı atla ve sırayı ilerlet
    v_order_len := coalesce(array_length(v_room.speaker_order, 1), 0);
    v_next_index := v_room.speaker_index + 1;

    while v_next_index < v_order_len loop
      v_next_speaker := v_room.speaker_order[v_next_index + 1];
      if exists (
        select 1 from public.mole_room_players
        where room_id = p_room_id and user_id = v_next_speaker and status = 'joined' and is_alive = true
      ) then
        exit;
      end if;
      v_next_index := v_next_index + 1;
      v_next_speaker := null;
    end loop;

    if v_next_index < v_order_len and v_next_speaker is not null then
      update public.mole_rooms
      set speaker_index = v_next_index,
          current_speaker_id = v_next_speaker,
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_room.clue_seconds),
          updated_at = now()
      where id = p_room_id
      returning * into v_room;
    else
      update public.mole_rooms
      set phase = 'discussion',
          current_speaker_id = null,
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_room.discussion_seconds),
          updated_at = now()
      where id = p_room_id
      returning * into v_room;
    end if;
    return v_room;
  end if;

  if v_room.phase = 'discussion' then
    update public.mole_room_players
    set has_voted = false
    where room_id = p_room_id and status = 'joined';

    update public.mole_rooms
    set phase = 'voting',
        runoff_candidate_ids = '{}',
        phase_started_at = now(),
        phase_ends_at = now() + make_interval(secs => v_room.voting_seconds),
        updated_at = now()
    where id = p_room_id
    returning * into v_room;

    insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, null, 'Sistem', '🗳️ Oylama başladı! Şüphelendiğiniz kişiye gizli oy verin.', 'system');
    return v_room;
  end if;

  if v_room.phase in ('voting', 'runoff_voting') then
    return public._mole_finalize_votes_internal(p_room_id);
  end if;

  if v_room.phase = 'mole_final_guess' then
    -- Süre doldu -> Köstebek tahmin edemedi
    select * into v_secret from public.mole_room_secrets where room_id = p_room_id;
    select count(*) into v_alive_moles
    from public.mole_room_players
    where room_id = p_room_id
      and status = 'joined'
      and is_alive = true
      and user_id = any(coalesce(v_secret.mole_ids, '{}'));

    if v_alive_moles = 0 then
      perform public._mole_finish_match_internal(
        p_room_id,
        'civilians',
        'Köstebek süre içinde gizli kelimeyi tahmin edemedi!'
      );
    else
      perform public._mole_begin_clue_round(p_room_id, v_room.current_round + 1);
    end if;

    select * into v_room from public.mole_rooms where id = p_room_id;
    return v_room;
  end if;

  return v_room;
end;
$$;

-- 15. TEKRAR OYNA (Lobiye dön, skorları isteğe bağlı koru)
create or replace function public.mole_restart_match(p_room_id uuid)
returns public.mole_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Yeni oyunu oda sahibi başlatabilir.'; end if;

  delete from public.mole_votes where room_id = p_room_id;
  delete from public.mole_player_roles where room_id = p_room_id;

  update public.mole_room_players
  set is_alive = true,
      has_voted = false,
      is_ready = (user_id = v_room.host_id),
      last_delta = 0,
      eliminated_round = null
  where room_id = p_room_id and status = 'joined';

  update public.mole_rooms
  set status = 'lobby',
      phase = 'lobby',
      current_round = 0,
      active_category_id = null,
      speaker_order = '{}',
      speaker_index = 0,
      current_speaker_id = null,
      clues_json = '[]'::jsonb,
      runoff_candidate_ids = '{}',
      vote_history_json = '[]'::jsonb,
      caught_mole_id = null,
      caught_mole_guess = null,
      caught_mole_guess_correct = null,
      last_eliminated_id = null,
      last_eliminated_was_mole = null,
      winner_team = null,
      win_reason = null,
      revealed_secret_word = null,
      revealed_close_word = null,
      revealed_mole_ids = '{}',
      phase_started_at = null,
      phase_ends_at = null,
      finished_at = null,
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  insert into public.mole_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, null, 'Sistem', '🔄 Yeni oyun için bekleme salonuna dönüldü!', 'system');

  return v_room;
end;
$$;

-- 16. HEARTBEAT & ODADAN AYRILMA (Oda sahibi devri + oyun bozulmadan devam!)
create or replace function public.mole_heartbeat(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.mole_room_players
  set last_seen_at = now()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
end;
$$;

create or replace function public.mole_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.mole_rooms%rowtype;
  v_secret public.mole_room_secrets%rowtype;
  v_new_host uuid;
  v_remaining int;
  v_alive_moles int;
  v_alive_civilians int;
begin
  select * into v_room from public.mole_rooms where id = p_room_id for update;
  if not found then return; end if;

  update public.mole_room_players
  set status = 'left', is_alive = false, is_ready = false
  where room_id = p_room_id and user_id = v_uid;

  select count(*) into v_remaining
  from public.mole_room_players
  where room_id = p_room_id and status = 'joined';

  if v_remaining = 0 then
    update public.mole_rooms set status = 'cancelled', updated_at = now() where id = p_room_id;
    return;
  end if;

  -- Oda sahibi ayrıldıysa yönetimi devret
  if v_room.host_id = v_uid then
    select user_id into v_new_host
    from public.mole_room_players
    where room_id = p_room_id and status = 'joined'
    order by seat_index asc
    limit 1;

    if v_new_host is not null then
      update public.mole_rooms set host_id = v_new_host, updated_at = now() where id = p_room_id;
      update public.mole_room_players set is_ready = true where room_id = p_room_id and user_id = v_new_host;
    end if;
  end if;

  -- Oyun devam ediyorsa kalan oyuncu dengesini kontrol et
  if v_room.status = 'playing' then
    select * into v_secret from public.mole_room_secrets where room_id = p_room_id;

    select
      count(*) filter (where user_id = any(coalesce(v_secret.mole_ids, '{}'))),
      count(*) filter (where not (user_id = any(coalesce(v_secret.mole_ids, '{}'))))
    into v_alive_moles, v_alive_civilians
    from public.mole_room_players
    where room_id = p_room_id and status = 'joined' and is_alive = true;

    if v_alive_moles = 0 then
      perform public._mole_finish_match_internal(p_room_id, 'civilians', 'Köstebek oyundan ayrıldı!');
    elsif v_alive_moles >= v_alive_civilians then
      perform public._mole_finish_match_internal(p_room_id, 'mole', 'Yeterli normal oyuncu kalmadığı için köstebek kazandı!');
    elsif v_room.phase = 'clue' and v_room.current_speaker_id = v_uid then
      update public.mole_rooms
      set phase_ends_at = now() - interval '2 seconds'
      where id = p_room_id;
      perform public.mole_advance_phase(p_room_id, false);
    elsif v_room.phase in ('voting', 'runoff_voting') then
      if (
        select count(*) from public.mole_room_players
        where room_id = p_room_id and status = 'joined' and is_alive = true and has_voted = false
      ) = 0 then
        perform public._mole_finalize_votes_internal(p_room_id);
      end if;
    end if;
  end if;
end;
$$;

-- ============================================================================
-- İZİNLER & REALTIME PUBLICATION
-- ============================================================================

grant execute on function public.mole_create_room(text, int, int, text, text[], int, int, int, int) to authenticated;
grant execute on function public.mole_update_settings(uuid, text, int, int, text, text[], int, int, int, int) to authenticated;
grant execute on function public.mole_list_open_rooms() to authenticated;
grant execute on function public.mole_join_room(uuid, text) to authenticated;
grant execute on function public.mole_join_random_room() to authenticated;
grant execute on function public.mole_invite_player(uuid, uuid) to authenticated;
grant execute on function public.mole_decline_invite(uuid) to authenticated;
grant execute on function public.mole_set_ready(uuid, boolean) to authenticated;
grant execute on function public.mole_start_game(uuid, text, text, text, text) to authenticated;
grant execute on function public.mole_submit_clue(uuid, text, text, text) to authenticated;
grant execute on function public.mole_send_chat(uuid, text, text, text) to authenticated;
grant execute on function public.mole_cast_vote(uuid, uuid) to authenticated;
grant execute on function public.mole_submit_final_guess(uuid, text) to authenticated;
grant execute on function public.mole_advance_phase(uuid, boolean) to authenticated;
grant execute on function public.mole_restart_match(uuid) to authenticated;
grant execute on function public.mole_heartbeat(uuid) to authenticated;
grant execute on function public.mole_leave_room(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mole_rooms'
  ) then
    alter publication supabase_realtime add table public.mole_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mole_room_players'
  ) then
    alter publication supabase_realtime add table public.mole_room_players;
  end if;
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mole_player_roles'
  ) then
    alter publication supabase_realtime add table public.mole_player_roles;
  end if;
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mole_messages'
  ) then
    alter publication supabase_realtime add table public.mole_messages;
  end if;
end $$;

notify pgrst, 'reload schema';
