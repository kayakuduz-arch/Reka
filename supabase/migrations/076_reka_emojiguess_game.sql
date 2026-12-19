-- ============================================================================
-- REKA "EMOJİ ANLAT VE TAHMİN ET" — GERÇEK ZAMANLI MULTIPLAYER OYUN ALTYAPISI
-- MIGRATION 076
-- 14.478 Kelimelik Havuz + Gizli Kelime RLS + Sunucu Otoriteli Sıra & Puanlama
-- ============================================================================

-- 1. KELİME HAVUZU TABLOSU
create table if not exists public.emojiguess_words (
  id text primary key,
  word text not null,
  category_id text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard'))
);

create index if not exists idx_eg_words_cat on public.emojiguess_words (category_id);
create index if not exists idx_eg_words_cat_diff on public.emojiguess_words (category_id, difficulty);

-- 2. ODALAR
create table if not exists public.emojiguess_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text unique not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished', 'cancelled')),
  phase text not null default 'lobby' check (phase in ('lobby', 'narrating', 'turn_reveal', 'finished')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  max_players int not null default 8 check (max_players between 2 and 10),
  category_ids text[] not null default array['genel', 'hayvanlar', 'yemekler', 'turk_filmleri', 'yabanci_filmler']::text[],
  turn_seconds int not null default 60 check (turn_seconds in (30, 45, 60, 90)),
  total_rounds int not null default 3 check (total_rounds in (2, 3, 5, 10)),
  difficulty text not null default 'all' check (difficulty in ('all', 'easy', 'medium', 'hard')),
  target_score int not null default 0 check (target_score in (0, 200, 300, 500, 800)),
  current_round int not null default 0,
  turn_order uuid[] not null default '{}',
  turn_index int not null default 0,
  current_narrator_id uuid references auth.users(id) on delete set null,
  active_category_id text,
  current_emojis text[] not null default '{}',
  emojis_sent_at timestamptz,
  correct_guesser_ids uuid[] not null default '{}',
  turn_started_at timestamptz,
  turn_ends_at timestamptz,
  revealed_word text,
  last_turn_summary jsonb,
  turn_history_json jsonb not null default '[]'::jsonb,
  used_word_ids text[] not null default '{}',
  winner_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_eg_rooms_open
  on public.emojiguess_rooms (visibility, status, created_at desc);

create index if not exists idx_eg_rooms_code
  on public.emojiguess_rooms (room_code);

-- 3. ODA OYUNCULARI
create table if not exists public.emojiguess_room_players (
  room_id uuid not null references public.emojiguess_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_index int not null default 0,
  status text not null default 'joined' check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  score int not null default 0,
  correct_guesses int not null default 0,
  narrated_count int not null default 0,
  last_delta int not null default 0,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists idx_eg_players_user
  on public.emojiguess_room_players (user_id, status);

-- 4. ANLATAN OYUNCUYA ÖZEL GİZLİ KELİME (RLS: Sadece narrator_id = auth.uid()!)
create table if not exists public.emojiguess_narrator_secret (
  room_id uuid primary key references public.emojiguess_rooms(id) on delete cascade,
  narrator_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  category_id text not null,
  secret_word text not null,
  difficulty text not null default 'easy',
  updated_at timestamptz not null default now()
);

-- 5. SUNUCUYA ÖZEL GİZLİ KELİME VE TUR PUAN TAKİBİ (İstemcilere tamamen kapalı!)
create table if not exists public.emojiguess_room_secrets (
  room_id uuid primary key references public.emojiguess_rooms(id) on delete cascade,
  word_id text not null,
  category_id text not null,
  secret_word text not null,
  difficulty text not null default 'easy',
  guesser_log jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 6. TAHMİN & SOHBET MESAJLARI
create table if not exists public.emojiguess_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.emojiguess_rooms(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text not null default '',
  body text not null,
  kind text not null default 'guess' check (kind in ('guess', 'correct', 'close', 'system', 'chat')),
  created_at timestamptz not null default now()
);

create index if not exists idx_eg_messages_room
  on public.emojiguess_messages (room_id, created_at asc);

-- 7. OYUNCU İSTATİSTİKLERİ & GEÇMİŞİ
create table if not exists public.emojiguess_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  matches_played int not null default 0,
  wins int not null default 0,
  total_correct_guesses int not null default 0,
  total_narrations int not null default 0,
  total_score int not null default 0,
  best_score int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.emojiguess_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.emojiguess_rooms(id) on delete cascade,
  room_code text not null,
  player_ids uuid[] not null default '{}',
  winner_ids uuid[] not null default '{}',
  total_rounds int not null default 3,
  scores_json jsonb not null default '[]'::jsonb,
  words_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_eg_history_players
  on public.emojiguess_match_history using gin (player_ids);

-- ============================================================================
-- RLS POLİTİKALARI
-- ============================================================================

alter table public.emojiguess_words enable row level security;
alter table public.emojiguess_rooms enable row level security;
alter table public.emojiguess_room_players enable row level security;
alter table public.emojiguess_narrator_secret enable row level security;
alter table public.emojiguess_room_secrets enable row level security;
alter table public.emojiguess_messages enable row level security;
alter table public.emojiguess_player_stats enable row level security;
alter table public.emojiguess_match_history enable row level security;

drop policy if exists eg_words_select on public.emojiguess_words;
create policy eg_words_select on public.emojiguess_words
  for select to authenticated using (true);

create or replace function public._eg_is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.emojiguess_room_players
    where room_id = p_room_id and user_id = auth.uid() and status in ('invited', 'joined')
  ) or exists (
    select 1 from public.emojiguess_rooms
    where id = p_room_id and host_id = auth.uid()
  );
$$;

drop policy if exists eg_rooms_select on public.emojiguess_rooms;
create policy eg_rooms_select on public.emojiguess_rooms
  for select to authenticated
  using (visibility = 'public' or host_id = auth.uid() or public._eg_is_room_member(id));

drop policy if exists eg_players_select on public.emojiguess_room_players;
create policy eg_players_select on public.emojiguess_room_players
  for select to authenticated
  using (
    user_id = auth.uid()
    or public._eg_is_room_member(room_id)
    or exists (select 1 from public.emojiguess_rooms r where r.id = room_id and r.visibility = 'public')
  );

-- GİZLİ KELİME SADECE ANLATAN OYUNCUYA GÖRÜNÜR!
drop policy if exists eg_narrator_secret_own on public.emojiguess_narrator_secret;
create policy eg_narrator_secret_own on public.emojiguess_narrator_secret
  for select to authenticated
  using (narrator_id = auth.uid());

-- SUNUCU SIRRI İSTEMCİLERDEN TAMAMEN KAPALI!
revoke all on public.emojiguess_room_secrets from anon, authenticated;

drop policy if exists eg_messages_select on public.emojiguess_messages;
create policy eg_messages_select on public.emojiguess_messages
  for select to authenticated
  using (public._eg_is_room_member(room_id));

drop policy if exists eg_stats_select on public.emojiguess_player_stats;
create policy eg_stats_select on public.emojiguess_player_stats
  for select to authenticated using (true);

drop policy if exists eg_history_select on public.emojiguess_match_history;
create policy eg_history_select on public.emojiguess_match_history
  for select to authenticated
  using (auth.uid() = any(player_ids));

-- ============================================================================
-- YARDIMCI FONKSİYONLAR
-- ============================================================================

create or replace function public._eg_gen_room_code()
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
    exit when not exists (select 1 from public.emojiguess_rooms where room_code = v_code) or v_attempt > 50;
  end loop;
  return v_code;
end;
$$;

create or replace function public._eg_normalize_tr(p_input text)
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

create or replace function public._eg_levenshtein(s1 text, s2 text)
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
      curr_row[j + 1] := least(prev_row[j + 1] + 1, curr_row[j] + 1, prev_row[j] + cost);
    end loop;
    prev_row := curr_row;
  end loop;

  return prev_row[m + 1];
end;
$$;

-- Yeni anlatıcı turu başlatma (rastgele kullanılmamış kelimeyi SADECE anlatıcıya verir)
create or replace function public._eg_start_narrator_turn(
  p_room_id uuid,
  p_round int,
  p_turn_index int,
  p_narrator_id uuid,
  p_fallback_word text default null,
  p_fallback_cat text default null,
  p_fallback_diff text default null,
  p_fallback_word_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.emojiguess_rooms%rowtype;
  v_word public.emojiguess_words%rowtype;
  v_word_id text;
  v_cat_id text;
  v_secret text;
  v_diff text;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then return; end if;

  -- Seçili kategoriler + zorluk filtresine uygun kullanılmamış kelime seç
  select * into v_word
  from public.emojiguess_words
  where category_id = any(v_room.category_ids)
    and (v_room.difficulty = 'all' or difficulty = v_room.difficulty)
    and not (id = any(v_room.used_word_ids))
  order by random()
  limit 1;

  if not found then
    select * into v_word
    from public.emojiguess_words
    where category_id = any(v_room.category_ids)
      and (v_room.difficulty = 'all' or difficulty = v_room.difficulty)
    order by random()
    limit 1;
  end if;

  if found then
    v_word_id := v_word.id;
    v_cat_id := v_word.category_id;
    v_secret := v_word.word;
    v_diff := v_word.difficulty;
  elsif p_fallback_word is not null and length(trim(p_fallback_word)) > 0 then
    v_word_id := coalesce(p_fallback_word_id, 'eg_fb_' || gen_random_uuid()::text);
    v_cat_id := coalesce(p_fallback_cat, v_room.category_ids[1], 'genel');
    v_secret := trim(p_fallback_word);
    v_diff := coalesce(p_fallback_diff, 'easy');
  else
    raise exception 'Kelime havuzu yüklenemedi. 077_reka_emojiguess_words_seed.sql dosyasını çalıştırın.';
  end if;

  -- Sunucu sırrını ve SADECE anlatıcının görebileceği gizli kelimeyi yaz
  insert into public.emojiguess_room_secrets (room_id, word_id, category_id, secret_word, difficulty, guesser_log, updated_at)
  values (p_room_id, v_word_id, v_cat_id, v_secret, v_diff, '[]'::jsonb, now())
  on conflict (room_id) do update
  set word_id = excluded.word_id,
      category_id = excluded.category_id,
      secret_word = excluded.secret_word,
      difficulty = excluded.difficulty,
      guesser_log = '[]'::jsonb,
      updated_at = now();

  insert into public.emojiguess_narrator_secret (room_id, narrator_id, word_id, category_id, secret_word, difficulty, updated_at)
  values (p_room_id, p_narrator_id, v_word_id, v_cat_id, v_secret, v_diff, now())
  on conflict (room_id) do update
  set narrator_id = excluded.narrator_id,
      word_id = excluded.word_id,
      category_id = excluded.category_id,
      secret_word = excluded.secret_word,
      difficulty = excluded.difficulty,
      updated_at = now();

  update public.emojiguess_room_players
  set narrated_count = narrated_count + 1
  where room_id = p_room_id and user_id = p_narrator_id;

  update public.emojiguess_rooms
  set status = 'playing',
      phase = 'narrating',
      current_round = p_round,
      turn_index = p_turn_index,
      current_narrator_id = p_narrator_id,
      active_category_id = v_cat_id,
      current_emojis = '{}',
      emojis_sent_at = null,
      correct_guesser_ids = '{}',
      revealed_word = null,
      turn_started_at = now(),
      turn_ends_at = now() + make_interval(secs => v_room.turn_seconds),
      used_word_ids = array_append(v_room.used_word_ids, v_word_id),
      updated_at = now()
  where id = p_room_id;

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    null,
    'Sistem',
    '😎 ' || p_round || '. Tur — Yeni anlatıcı emojilerini hazırlıyor! Emojiler gelince tahminlerinizi yazın.',
    'system'
  );
end;
$$;

-- Maç bitirme & istatistik kaydetme
create or replace function public._eg_finish_match_internal(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.emojiguess_rooms%rowtype;
  v_top_score int := 0;
  v_winners uuid[] := '{}';
  v_player_ids uuid[] := '{}';
  v_scores jsonb := '[]'::jsonb;
  v_words jsonb := '[]'::jsonb;
  v_rec record;
  v_rank int := 0;
  v_is_winner boolean;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found or v_room.phase = 'finished' then return; end if;

  select coalesce(max(score), 0) into v_top_score
  from public.emojiguess_room_players
  where room_id = p_room_id and status = 'joined';

  select coalesce(array_agg(user_id), '{}') into v_winners
  from public.emojiguess_room_players
  where room_id = p_room_id and status = 'joined' and score = v_top_score and v_top_score > 0;

  for v_rec in
    select user_id, score, correct_guesses, narrated_count
    from public.emojiguess_room_players
    where room_id = p_room_id and status = 'joined'
    order by score desc, correct_guesses desc, seat_index asc
  loop
    v_rank := v_rank + 1;
    v_player_ids := array_append(v_player_ids, v_rec.user_id);
    v_is_winner := v_rec.user_id = any(v_winners);

    v_scores := v_scores || jsonb_build_object(
      'userId', v_rec.user_id,
      'score', v_rec.score,
      'correctGuesses', v_rec.correct_guesses,
      'narratedCount', v_rec.narrated_count,
      'rank', v_rank
    );

    insert into public.emojiguess_player_stats (
      user_id, matches_played, wins, total_correct_guesses, total_narrations, total_score, best_score, updated_at
    )
    values (
      v_rec.user_id,
      1,
      case when v_is_winner then 1 else 0 end,
      v_rec.correct_guesses,
      v_rec.narrated_count,
      v_rec.score,
      v_rec.score,
      now()
    )
    on conflict (user_id) do update set
      matches_played = public.emojiguess_player_stats.matches_played + 1,
      wins = public.emojiguess_player_stats.wins + (case when v_is_winner then 1 else 0 end),
      total_correct_guesses = public.emojiguess_player_stats.total_correct_guesses + v_rec.correct_guesses,
      total_narrations = public.emojiguess_player_stats.total_narrations + v_rec.narrated_count,
      total_score = public.emojiguess_player_stats.total_score + v_rec.score,
      best_score = greatest(public.emojiguess_player_stats.best_score, v_rec.score),
      updated_at = now();
  end loop;

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'word', item->>'word',
      'categoryId', item->>'categoryId',
      'emojis', coalesce(item->'emojis', '[]'::jsonb)
    )),
    '[]'::jsonb
  )
  into v_words
  from jsonb_array_elements(coalesce(v_room.turn_history_json, '[]'::jsonb)) as item;

  delete from public.emojiguess_narrator_secret where room_id = p_room_id;

  update public.emojiguess_rooms
  set status = 'finished',
      phase = 'finished',
      winner_ids = v_winners,
      turn_ends_at = null,
      finished_at = now(),
      updated_at = now()
  where id = p_room_id;

  insert into public.emojiguess_match_history (
    room_id, room_code, player_ids, winner_ids, total_rounds, scores_json, words_json
  )
  values (
    p_room_id,
    v_room.room_code,
    v_player_ids,
    v_winners,
    v_room.current_round,
    v_scores,
    v_words
  );

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, null, 'Sistem', '🏆 Oyun tamamlandı! Sıralama ve anlatılan tüm kelimeler açıklandı.', 'system');
end;
$$;

-- Aktif turu bitirip cevabı açıklama (6 saniyelik turn_reveal)
create or replace function public._eg_finish_turn_internal(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.emojiguess_rooms%rowtype;
  v_secret public.emojiguess_room_secrets%rowtype;
  v_correct_cnt int;
  v_narrator_pts int := 0;
  v_narrator_name text := 'Anlatıcı';
  v_summary jsonb;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'narrating' then return; end if;

  select * into v_secret from public.emojiguess_room_secrets where room_id = p_room_id;
  v_correct_cnt := coalesce(array_length(v_room.correct_guesser_ids, 1), 0);

  -- Anlatan oyuncu doğru bilen her oyuncu için +35 puan kazanır; kimse bilemezse 0 puan!
  if v_correct_cnt > 0 and v_room.current_narrator_id is not null then
    v_narrator_pts := v_correct_cnt * 35;
    update public.emojiguess_room_players
    set score = score + v_narrator_pts,
        last_delta = v_narrator_pts
    where room_id = p_room_id and user_id = v_room.current_narrator_id;
  elsif v_room.current_narrator_id is not null then
    update public.emojiguess_room_players
    set last_delta = 0
    where room_id = p_room_id and user_id = v_room.current_narrator_id;
  end if;

  select coalesce(display_name, username, 'Oyuncu') into v_narrator_name
  from public.profiles where id = v_room.current_narrator_id;

  v_summary := jsonb_build_object(
    'round', v_room.current_round,
    'turnIndex', v_room.turn_index,
    'narratorId', v_room.current_narrator_id,
    'narratorName', coalesce(v_narrator_name, 'Oyuncu'),
    'categoryId', coalesce(v_secret.category_id, v_room.active_category_id, 'genel'),
    'word', coalesce(v_secret.secret_word, ''),
    'emojis', to_jsonb(coalesce(v_room.current_emojis, '{}'::text[])),
    'correctGuessers', coalesce(v_secret.guesser_log, '[]'::jsonb),
    'narratorPoints', v_narrator_pts
  );

  update public.emojiguess_rooms
  set phase = 'turn_reveal',
      revealed_word = coalesce(v_secret.secret_word, ''),
      last_turn_summary = v_summary,
      turn_history_json = coalesce(turn_history_json, '[]'::jsonb) || v_summary,
      turn_started_at = now(),
      turn_ends_at = now() + interval '6 seconds',
      updated_at = now()
  where id = p_room_id;

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (
    p_room_id,
    null,
    'Sistem',
    '🔔 Tur bitti! Gizli kelime: ' || coalesce(v_secret.secret_word, '') ||
      case when v_narrator_pts > 0 then ' · Anlatıcı +' || v_narrator_pts || ' puan kazandı!' else ' · Kimse bilemedi (0 puan).' end,
    'system'
  );
end;
$$;

-- ============================================================================
-- SUNUCU OTORİTELİ RPC FONKSİYONLARI
-- ============================================================================

-- 1. ODA OLUŞTURMA
create or replace function public.emojiguess_create_room(
  p_max_players int default 8,
  p_visibility text default 'public',
  p_category_ids text[] default array['genel', 'hayvanlar', 'yemekler', 'turk_filmleri', 'yabanci_filmler']::text[],
  p_turn_seconds int default 60,
  p_total_rounds int default 3,
  p_difficulty text default 'all',
  p_target_score int default 0
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_cats text[];
begin
  if v_uid is null then raise exception 'Oturum açmanız gerekiyor.'; end if;

  v_cats := case
    when p_category_ids is null or array_length(p_category_ids, 1) is null
      then array['genel', 'hayvanlar', 'yemekler']::text[]
    else p_category_ids
  end;

  insert into public.emojiguess_rooms (
    room_code, host_id, status, phase, visibility, max_players,
    category_ids, turn_seconds, total_rounds, difficulty, target_score
  )
  values (
    public._eg_gen_room_code(),
    v_uid,
    'lobby',
    'lobby',
    case when p_visibility = 'private' then 'private' else 'public' end,
    greatest(2, least(10, coalesce(p_max_players, 8))),
    v_cats,
    case when p_turn_seconds in (30, 45, 60, 90) then p_turn_seconds else 60 end,
    case when p_total_rounds in (2, 3, 5, 10) then p_total_rounds else 3 end,
    case when p_difficulty in ('all', 'easy', 'medium', 'hard') then p_difficulty else 'all' end,
    case when p_target_score in (0, 200, 300, 500, 800) then p_target_score else 0 end
  )
  returning * into v_room;

  insert into public.emojiguess_room_players (room_id, user_id, seat_index, status, is_ready)
  values (v_room.id, v_uid, 0, 'joined', true);

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (v_room.id, null, 'Sistem', '😎 Emoji Anlat odası açıldı! Oda kodu: ' || v_room.room_code, 'system');

  return v_room;
end;
$$;

-- 2. ODA AYARLARINI LOBİDE GÜNCELLEME
create or replace function public.emojiguess_update_settings(
  p_room_id uuid,
  p_max_players int default null,
  p_visibility text default null,
  p_category_ids text[] default null,
  p_turn_seconds int default null,
  p_total_rounds int default null,
  p_difficulty text default null,
  p_target_score int default null
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Yalnızca oda sahibi ayarları değiştirebilir.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Oyun başladıktan sonra ayarlar değiştirilemez.'; end if;

  update public.emojiguess_rooms
  set max_players = case when p_max_players is not null then greatest(2, least(10, p_max_players)) else max_players end,
      visibility = case when p_visibility in ('public', 'private') then p_visibility else visibility end,
      category_ids = case when p_category_ids is not null and array_length(p_category_ids, 1) > 0 then p_category_ids else category_ids end,
      turn_seconds = case when p_turn_seconds in (30, 45, 60, 90) then p_turn_seconds else turn_seconds end,
      total_rounds = case when p_total_rounds in (2, 3, 5, 10) then p_total_rounds else total_rounds end,
      difficulty = case when p_difficulty in ('all', 'easy', 'medium', 'hard') then p_difficulty else difficulty end,
      target_score = case when p_target_score in (0, 200, 300, 500, 800) then p_target_score else target_score end,
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- 3. AÇIK ODALARI LİSTELE
create or replace function public.emojiguess_list_open_rooms()
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  status text,
  max_players int,
  category_ids text[],
  total_rounds int,
  turn_seconds int,
  difficulty text,
  player_count bigint,
  created_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    r.id, r.room_code, r.host_id, r.status, r.max_players, r.category_ids,
    r.total_rounds, r.turn_seconds, r.difficulty,
    (select count(*) from public.emojiguess_room_players p where p.room_id = r.id and p.status = 'joined') as player_count,
    r.created_at
  from public.emojiguess_rooms r
  where r.visibility = 'public'
    and r.status = 'lobby'
    and r.created_at > now() - interval '6 hours'
    and (select count(*) from public.emojiguess_room_players p where p.room_id = r.id and p.status = 'joined') > 0
  order by r.created_at desc
  limit 40;
$$;

-- 4. ODAYA KATIL (Yeniden bağlanma destekli!)
create or replace function public.emojiguess_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_existing public.emojiguess_room_players%rowtype;
  v_joined_count int;
  v_next_seat int;
begin
  if v_uid is null then raise exception 'Oturum açmanız gerekiyor.'; end if;

  if p_room_id is not null then
    select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  elsif p_room_code is not null then
    select * into v_room from public.emojiguess_rooms where upper(room_code) = upper(trim(p_room_code)) for update;
  end if;

  if not found then raise exception 'Oda bulunamadı. Oda kodunu kontrol edin.'; end if;
  if v_room.status = 'cancelled' then raise exception 'Bu oda kapatılmış.'; end if;

  select * into v_existing
  from public.emojiguess_room_players
  where room_id = v_room.id and user_id = v_uid;

  if found then
    if v_existing.status = 'joined' then
      update public.emojiguess_room_players set last_seen_at = now() where room_id = v_room.id and user_id = v_uid;
      return v_room;
    end if;

    -- Bağlantısı kopan oyuncu maça kaldığı yerden geri dönebilir!
    if v_room.status = 'playing' and v_existing.status = 'left' then
      update public.emojiguess_room_players set status = 'joined', last_seen_at = now() where room_id = v_room.id and user_id = v_uid;
      return v_room;
    end if;

    if v_room.status <> 'lobby' then raise exception 'Bu odada oyun zaten başlamış.'; end if;

    select count(*) into v_joined_count from public.emojiguess_room_players where room_id = v_room.id and status = 'joined';
    if v_joined_count >= v_room.max_players then raise exception 'Oda dolu.'; end if;

    update public.emojiguess_room_players set status = 'joined', is_ready = false, last_seen_at = now() where room_id = v_room.id and user_id = v_uid;
    return v_room;
  end if;

  if v_room.status <> 'lobby' then raise exception 'Bu oda şu anda oyunda.'; end if;

  select count(*) into v_joined_count from public.emojiguess_room_players where room_id = v_room.id and status = 'joined';
  if v_joined_count >= v_room.max_players then raise exception 'Oda dolu.'; end if;

  select coalesce(max(seat_index), -1) + 1 into v_next_seat from public.emojiguess_room_players where room_id = v_room.id;

  insert into public.emojiguess_room_players (room_id, user_id, seat_index, status, is_ready)
  values (v_room.id, v_uid, v_next_seat, 'joined', false);

  update public.emojiguess_rooms set updated_at = now() where id = v_room.id;
  return v_room;
end;
$$;

-- 5. RASTGELE AÇIK ODAYA KATIL
create or replace function public.emojiguess_join_random_room()
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_id uuid;
begin
  select r.id into v_room_id
  from public.emojiguess_rooms r
  where r.visibility = 'public'
    and r.status = 'lobby'
    and r.created_at > now() - interval '6 hours'
    and (select count(*) from public.emojiguess_room_players p where p.room_id = r.id and p.status = 'joined') > 0
    and (select count(*) from public.emojiguess_room_players p where p.room_id = r.id and p.status = 'joined') < r.max_players
  order by (select count(*) from public.emojiguess_room_players p where p.room_id = r.id and p.status = 'joined') desc, r.created_at desc
  limit 1;

  if v_room_id is null then
    raise exception 'Şu anda katılınabilir açık oda yok. Yeni bir oda oluşturabilirsiniz!';
  end if;

  return public.emojiguess_join_room(v_room_id, null);
end;
$$;

-- 6. DAVET ET & REDDET & HAZIR
create or replace function public.emojiguess_invite_player(p_room_id uuid, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_next_seat int;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not public._eg_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Yalnızca bekleme salonunda davet gönderilebilir.'; end if;
  if p_target_user_id = v_uid then return; end if;

  select coalesce(max(seat_index), -1) + 1 into v_next_seat from public.emojiguess_room_players where room_id = p_room_id;

  insert into public.emojiguess_room_players (room_id, user_id, seat_index, status, is_ready)
  values (p_room_id, p_target_user_id, v_next_seat, 'invited', false)
  on conflict (room_id, user_id) do update
  set status = case when public.emojiguess_room_players.status = 'joined' then 'joined' else 'invited' end,
      last_seen_at = now();
end;
$$;

create or replace function public.emojiguess_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.emojiguess_room_players
  where room_id = p_room_id and user_id = auth.uid() and status = 'invited';
end;
$$;

create or replace function public.emojiguess_set_ready(p_room_id uuid, p_ready boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.emojiguess_room_players
  set is_ready = coalesce(p_ready, false), last_seen_at = now()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
end;
$$;

-- 7. OYUNU BAŞLAT (Lobideki sıraya göre tüm gerçek oyuncular sırayla anlatır!)
create or replace function public.emojiguess_start_game(
  p_room_id uuid,
  p_fallback_word text default null,
  p_fallback_cat text default null,
  p_fallback_diff text default null,
  p_fallback_word_id text default null
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_order uuid[];
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Oyunu yalnızca oda sahibi başlatabilir.'; end if;
  if v_room.status <> 'lobby' then raise exception 'Oyun zaten başlamış.'; end if;

  select array_agg(user_id order by seat_index asc)
  into v_order
  from public.emojiguess_room_players
  where room_id = p_room_id and status = 'joined';

  if coalesce(array_length(v_order, 1), 0) < 2 then
    raise exception 'Oyunu başlatmak için odada en az 2 gerçek oyuncu olmalı.';
  end if;

  update public.emojiguess_room_players
  set score = 0, correct_guesses = 0, narrated_count = 0, last_delta = 0
  where room_id = p_room_id and status = 'joined';

  update public.emojiguess_rooms
  set turn_order = v_order,
      turn_history_json = '[]'::jsonb,
      last_turn_summary = null,
      winner_ids = '{}',
      finished_at = null
  where id = p_room_id;

  perform public._eg_start_narrator_turn(
    p_room_id, 1, 0, v_order[1],
    p_fallback_word, p_fallback_cat, p_fallback_diff, p_fallback_word_id
  );

  select * into v_room from public.emojiguess_rooms where id = p_room_id;
  return v_room;
end;
$$;

-- 8. ANLATICI EMOJİ KOMBİNASYONU GÖNDERİR (Yalnızca emoji — yazı/harf KESİNLİKLE yasak!)
create or replace function public.emojiguess_send_emojis(
  p_room_id uuid,
  p_emojis text[]
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_tok text;
  v_clean text[] := '{}';
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.phase <> 'narrating' then raise exception 'Şu anda anlatım aşamasında değiliz.'; end if;
  if v_room.current_narrator_id <> v_uid then raise exception 'Emoji gönderme yetkisi yalnızca sıradaki anlatıcıya aittir.'; end if;

  if p_emojis is null or array_length(p_emojis, 1) is null then
    raise exception 'Lütfen en az 1 emoji seçin.';
  end if;

  if array_length(p_emojis, 1) > 16 then
    raise exception 'Tek seferde en fazla 16 emoji gönderebilirsiniz.';
  end if;

  foreach v_tok in array p_emojis loop
    v_tok := trim(coalesce(v_tok, ''));
    if length(v_tok) = 0 then continue; end if;
    if v_tok ~ '[A-Za-zçğıöşüÇĞİÖŞÜ]' or v_tok ~ '^[0-9]+$' then
      raise exception 'Anlatıcı harf veya yazı gönderemez! Yalnızca emoji kullanabilirsiniz.';
    end if;
    v_clean := array_append(v_clean, v_tok);
  end loop;

  if coalesce(array_length(v_clean, 1), 0) = 0 then
    raise exception 'Lütfen geçerli emojiler seçin.';
  end if;

  update public.emojiguess_rooms
  set current_emojis = v_clean,
      emojis_sent_at = coalesce(emojis_sent_at, now()),
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- 9. TAHMİN GÖNDERME & SUNUCU KONTROLÜ + PUANLAMA (100 / 80 / 60 / 40)
create or replace function public.emojiguess_submit_guess(
  p_room_id uuid,
  p_guess text,
  p_sender_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_secret public.emojiguess_room_secrets%rowtype;
  v_clean text := trim(coalesce(p_guess, ''));
  v_name text := coalesce(nullif(trim(p_sender_name), ''), 'Oyuncu');
  v_norm_guess text;
  v_norm_secret text;
  v_dist int;
  v_is_correct boolean := false;
  v_is_close boolean := false;
  v_rank int;
  v_points int;
  v_guessers_needed int;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not public._eg_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;
  if length(v_clean) = 0 then return jsonb_build_object('status', 'empty'); end if;
  if length(v_clean) > 120 then v_clean := left(v_clean, 120); end if;

  -- Lobide veya oyun bittiğinde normal sohbet
  if v_room.phase <> 'narrating' then
    insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_uid, v_name, v_clean, 'chat');
    return jsonb_build_object('status', 'chat');
  end if;

  -- ANLATICI YAZI YAZAMAZ, KENDİ SORUSUNA CEVAP VEREMEZ!
  if v_uid = v_room.current_narrator_id then
    raise exception 'Anlatıcı yazılı açıklama yapamaz veya tahmin gönderemez! Yalnızca emojileri kullan.';
  end if;

  select * into v_secret from public.emojiguess_room_secrets where room_id = p_room_id;
  v_norm_guess := public._eg_normalize_tr(v_clean);
  v_norm_secret := public._eg_normalize_tr(v_secret.secret_word);

  -- Daha önce doğru bilen oyuncu aynı turda tekrar puan kazanamaz & cevabı sızdıramaz!
  if v_uid = any(v_room.correct_guesser_ids) then
    if length(v_norm_secret) >= 2 and position(v_norm_secret in v_norm_guess) > 0 then
      raise exception 'Doğru bildin! Diğer oyuncular için gizli kelimeyi yazma.';
    end if;
    insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_uid, v_name, v_clean, 'chat');
    return jsonb_build_object('status', 'already_guessed');
  end if;

  -- Doğru cevap & yakın tahmin kontrolü
  if v_norm_guess = v_norm_secret then
    v_is_correct := true;
  elsif length(v_norm_secret) >= 6 then
    v_dist := public._eg_levenshtein(v_norm_guess, v_norm_secret);
    if v_dist <= 1 then
      v_is_correct := true;
    elsif v_dist = 2 then
      v_is_close := true;
    end if;
  elsif length(v_norm_secret) >= 4 then
    v_dist := public._eg_levenshtein(v_norm_guess, v_norm_secret);
    if v_dist = 1 then
      v_is_close := true;
    end if;
  end if;

  if v_is_correct then
    v_rank := coalesce(array_length(v_room.correct_guesser_ids, 1), 0) + 1;
    v_points := case
      when v_rank = 1 then 100
      when v_rank = 2 then 80
      when v_rank = 3 then 60
      else 40
    end;

    update public.emojiguess_room_players
    set score = score + v_points,
        correct_guesses = correct_guesses + 1,
        last_delta = v_points,
        last_seen_at = now()
    where room_id = p_room_id and user_id = v_uid;

    update public.emojiguess_rooms
    set correct_guesser_ids = array_append(correct_guesser_ids, v_uid),
        updated_at = now()
    where id = p_room_id
    returning * into v_room;

    update public.emojiguess_room_secrets
    set guesser_log = coalesce(guesser_log, '[]'::jsonb) || jsonb_build_object(
          'userId', v_uid,
          'name', v_name,
          'points', v_points,
          'rank', v_rank
        ),
        updated_at = now()
    where room_id = p_room_id;

    -- Gizli kelimeyi SIZDIRMADAN doğru bildi bildirimi yayınla!
    insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
    values (
      p_room_id,
      v_uid,
      v_name,
      '✅ ' || v_name || ' doğru bildi! (' || v_rank || '. sıradan +' || v_points || ' puan)',
      'correct'
    );

    -- Odadaki diğer tüm gerçek oyuncular bildiyse turu hemen bitir!
    select count(*) into v_guessers_needed
    from public.emojiguess_room_players
    where room_id = p_room_id and status = 'joined' and user_id <> v_room.current_narrator_id;

    if coalesce(array_length(v_room.correct_guesser_ids, 1), 0) >= greatest(1, v_guessers_needed) then
      perform public._eg_finish_turn_internal(p_room_id);
    end if;

    return jsonb_build_object('status', 'correct', 'points', v_points, 'rank', v_rank);
  end if;

  if v_is_close then
    insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_uid, v_name, v_clean || '  (🔥 Çok yaklaştın!)', 'close');
    return jsonb_build_object('status', 'close');
  end if;

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, v_uid, v_name, v_clean, 'guess');
  return jsonb_build_object('status', 'wrong');
end;
$$;

-- 10. TUR İLERLETME / SÜRE DOLUMU (Sırayla tüm oyuncular -> Yeni Tur -> Oyun Sonu)
create or replace function public.emojiguess_advance_turn(
  p_room_id uuid,
  p_fallback_word text default null,
  p_fallback_cat text default null,
  p_fallback_diff text default null,
  p_fallback_word_id text default null,
  p_force boolean default false
)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_is_host boolean;
  v_expired boolean;
  v_top_score int := 0;
  v_order_len int;
  v_next_idx int;
  v_next_round int;
  v_next_narrator uuid;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if not public._eg_is_room_member(p_room_id) then raise exception 'Bu odada değilsiniz.'; end if;

  v_is_host := (v_room.host_id = v_uid);
  v_expired := (v_room.turn_ends_at is not null and now() >= v_room.turn_ends_at - interval '1 second');

  if not v_expired and not (p_force and v_is_host) then
    return v_room;
  end if;

  if v_room.phase = 'narrating' then
    perform public._eg_finish_turn_internal(p_room_id);
    select * into v_room from public.emojiguess_rooms where id = p_room_id;
    return v_room;
  end if;

  if v_room.phase = 'turn_reveal' then
    -- Puan hedefi kontrolü
    if v_room.target_score > 0 then
      select coalesce(max(score), 0) into v_top_score
      from public.emojiguess_room_players
      where room_id = p_room_id and status = 'joined';

      if v_top_score >= v_room.target_score then
        perform public._eg_finish_match_internal(p_room_id);
        select * into v_room from public.emojiguess_rooms where id = p_room_id;
        return v_room;
      end if;
    end if;

    -- Sonraki aktif anlatıcıyı bul (her oyuncu eşit anlatım hakkına sahip!)
    v_order_len := coalesce(array_length(v_room.turn_order, 1), 0);
    v_next_round := v_room.current_round;
    v_next_idx := v_room.turn_index + 1;
    v_next_narrator := null;

    loop
      if v_next_idx >= v_order_len then
        v_next_round := v_next_round + 1;
        v_next_idx := 0;
      end if;

      if v_next_round > v_room.total_rounds then
        perform public._eg_finish_match_internal(p_room_id);
        select * into v_room from public.emojiguess_rooms where id = p_room_id;
        return v_room;
      end if;

      v_next_narrator := v_room.turn_order[v_next_idx + 1];
      if exists (
        select 1 from public.emojiguess_room_players
        where room_id = p_room_id and user_id = v_next_narrator and status = 'joined'
      ) then
        exit;
      end if;

      v_next_idx := v_next_idx + 1;
    end loop;

    perform public._eg_start_narrator_turn(
      p_room_id, v_next_round, v_next_idx, v_next_narrator,
      p_fallback_word, p_fallback_cat, p_fallback_diff, p_fallback_word_id
    );

    select * into v_room from public.emojiguess_rooms where id = p_room_id;
    return v_room;
  end if;

  return v_room;
end;
$$;

-- 11. TEKRAR OYNA, HEARTBEAT & ODADAN AYRILMA
create or replace function public.emojiguess_restart_match(p_room_id uuid)
returns public.emojiguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then raise exception 'Oda bulunamadı.'; end if;
  if v_room.host_id <> v_uid then raise exception 'Yeni oyunu oda sahibi başlatabilir.'; end if;

  delete from public.emojiguess_narrator_secret where room_id = p_room_id;

  update public.emojiguess_room_players
  set is_ready = (user_id = v_room.host_id),
      score = 0,
      correct_guesses = 0,
      narrated_count = 0,
      last_delta = 0
  where room_id = p_room_id and status = 'joined';

  update public.emojiguess_rooms
  set status = 'lobby',
      phase = 'lobby',
      current_round = 0,
      turn_order = '{}',
      turn_index = 0,
      current_narrator_id = null,
      active_category_id = null,
      current_emojis = '{}',
      emojis_sent_at = null,
      correct_guesser_ids = '{}',
      turn_started_at = null,
      turn_ends_at = null,
      revealed_word = null,
      last_turn_summary = null,
      turn_history_json = '[]'::jsonb,
      winner_ids = '{}',
      finished_at = null,
      updated_at = now()
  where id = p_room_id
  returning * into v_room;

  insert into public.emojiguess_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, null, 'Sistem', '🔄 Tekrar oynamak için bekleme salonuna dönüldü!', 'system');

  return v_room;
end;
$$;

create or replace function public.emojiguess_heartbeat(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.emojiguess_room_players
  set last_seen_at = now()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';
end;
$$;

create or replace function public.emojiguess_leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.emojiguess_rooms%rowtype;
  v_remaining int;
  v_new_host uuid;
begin
  select * into v_room from public.emojiguess_rooms where id = p_room_id for update;
  if not found then return; end if;

  update public.emojiguess_room_players
  set status = 'left', is_ready = false
  where room_id = p_room_id and user_id = v_uid;

  select count(*) into v_remaining
  from public.emojiguess_room_players
  where room_id = p_room_id and status = 'joined';

  if v_remaining = 0 then
    update public.emojiguess_rooms set status = 'cancelled', updated_at = now() where id = p_room_id;
    return;
  end if;

  if v_room.host_id = v_uid then
    select user_id into v_new_host
    from public.emojiguess_room_players
    where room_id = p_room_id and status = 'joined'
    order by seat_index asc
    limit 1;

    if v_new_host is not null then
      update public.emojiguess_rooms set host_id = v_new_host, updated_at = now() where id = p_room_id;
      update public.emojiguess_room_players set is_ready = true where room_id = p_room_id and user_id = v_new_host;
    end if;
  end if;

  if v_room.status = 'playing' then
    if v_remaining < 2 then
      perform public._eg_finish_match_internal(p_room_id);
    elsif v_room.phase = 'narrating' and v_room.current_narrator_id = v_uid then
      perform public._eg_finish_turn_internal(p_room_id);
    end if;
  end if;
end;
$$;

-- ============================================================================
-- İZİNLER & REALTIME PUBLICATION
-- ============================================================================

grant execute on function public.emojiguess_create_room(int, text, text[], int, int, text, int) to authenticated;
grant execute on function public.emojiguess_update_settings(uuid, int, text, text[], int, int, text, int) to authenticated;
grant execute on function public.emojiguess_list_open_rooms() to authenticated;
grant execute on function public.emojiguess_join_room(uuid, text) to authenticated;
grant execute on function public.emojiguess_join_random_room() to authenticated;
grant execute on function public.emojiguess_invite_player(uuid, uuid) to authenticated;
grant execute on function public.emojiguess_decline_invite(uuid) to authenticated;
grant execute on function public.emojiguess_set_ready(uuid, boolean) to authenticated;
grant execute on function public.emojiguess_start_game(uuid, text, text, text, text) to authenticated;
grant execute on function public.emojiguess_send_emojis(uuid, text[]) to authenticated;
grant execute on function public.emojiguess_submit_guess(uuid, text, text) to authenticated;
grant execute on function public.emojiguess_advance_turn(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.emojiguess_restart_match(uuid) to authenticated;
grant execute on function public.emojiguess_heartbeat(uuid) to authenticated;
grant execute on function public.emojiguess_leave_room(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'emojiguess_rooms') then
    alter publication supabase_realtime add table public.emojiguess_rooms;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'emojiguess_room_players') then
    alter publication supabase_realtime add table public.emojiguess_room_players;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'emojiguess_narrator_secret') then
    alter publication supabase_realtime add table public.emojiguess_narrator_secret;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'emojiguess_messages') then
    alter publication supabase_realtime add table public.emojiguess_messages;
  end if;
end $$;

notify pgrst, 'reload schema';
