-- ============================================================================
-- REKA "ÇİZ VE TAHMİN" — 2–10 OYUNCULU GERÇEK ZAMANLI ÇİZİM & TAHMİN OYUNU
-- MIGRATION 073
-- ============================================================================
-- Mevcut Reka tablolarına, mesajlara, gönderilere veya diğer oyunlara DOKUNMAZ.
-- Tamamen eklemelidir.
--
-- GÜVENLİK & SUNUCU OTORİTESİ:
--   1) `public.drawguess_drawer_secrets`: Aktif gizli kelimeyi tutar.
--      RLS: Yalnızca `drawer_id = auth.uid()` okuyabilir — diğer oyuncular ASLA
--      aktif kelimeyi sorgulayamaz!
--   2) Tüm tahmin doğrulamaları (Türkçe karakter normalizasyonu + kontrollü
--      Levenshtein yazım toleransı), hız ve sıraya bağlı puanlama (100/90/80...),
--      çizen bonusu, tur sırası ve oyun bitişi `SECURITY DEFINER` RPC'lerle
--      sunucu tarafında hesaplanır.
-- ============================================================================

create table if not exists public.drawguess_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  is_public boolean not null default true,
  max_players smallint not null default 8 check (max_players between 2 and 10),
  target_score integer not null default 120 check (target_score in (60, 90, 120, 180, 240)),
  draw_seconds smallint not null default 80 check (draw_seconds in (60, 80, 100, 120)),
  total_rounds smallint not null default 3 check (total_rounds in (2, 3, 5, 7, 10)),
  language text not null default 'tr',
  category_ids text[] not null default array['genel','hayvanlar','yemekler','meslekler','sporlar']::text[],
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'finished', 'cancelled')),
  phase text not null default 'lobby'
    check (phase in ('lobby', 'choosing_word', 'drawing', 'turn_result', 'finished')),
  version integer not null default 1 check (version >= 1),
  current_round smallint not null default 0 check (current_round >= 0),
  turn_index integer not null default 0 check (turn_index >= 0),
  current_drawer_id uuid references public.profiles(id) on delete set null,
  current_category_id text,
  word_mask text,
  hint_count smallint not null default 0 check (hint_count >= 0),
  revealed_word text,
  turn_summary_json jsonb,
  used_words text[] not null default '{}'::text[],
  winner_id uuid references public.profiles(id) on delete set null,
  turn_started_at timestamptz,
  phase_deadline_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists drawguess_rooms_public_idx
  on public.drawguess_rooms (is_public, status, updated_at desc)
  where is_public = true and status in ('waiting', 'playing');

create table if not exists public.drawguess_room_players (
  room_id uuid not null references public.drawguess_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 9),
  status text not null default 'joined'
    check (status in ('invited', 'joined', 'left', 'declined')),
  is_ready boolean not null default false,
  score integer not null default 0 check (score >= 0),
  has_guessed_current boolean not null default false,
  current_turn_points integer not null default 0 check (current_turn_points >= 0),
  correct_guesses_total integer not null default 0 check (correct_guesses_total >= 0),
  draw_turns_completed integer not null default 0 check (draw_turns_completed >= 0),
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create index if not exists drawguess_players_user_idx
  on public.drawguess_room_players (user_id, status, joined_at desc);

-- SADECE AKTİF ÇİZEN OYUNCUNUN OKUYABİLDİĞİ GİZLİ KELİME TABLOSU!
create table if not exists public.drawguess_drawer_secrets (
  room_id uuid primary key references public.drawguess_rooms(id) on delete cascade,
  drawer_id uuid not null references public.profiles(id) on delete cascade,
  word_options jsonb not null default '[]'::jsonb,
  chosen_word text,
  chosen_category_id text,
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.drawguess_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.drawguess_rooms(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  sender_name text not null,
  body text not null,
  kind text not null default 'guess'
    check (kind in ('guess', 'correct', 'close', 'system', 'emoji')),
  points_awarded integer not null default 0,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists drawguess_messages_room_idx
  on public.drawguess_messages (room_id, created_at desc);

create table if not exists public.drawguess_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  matches_played integer not null default 0 check (matches_played >= 0),
  words_guessed integer not null default 0 check (words_guessed >= 0),
  words_drawn integer not null default 0 check (words_drawn >= 0),
  total_points integer not null default 0 check (total_points >= 0),
  best_score integer not null default 0 check (best_score >= 0),
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.drawguess_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.drawguess_rooms(id) on delete cascade,
  player_ids uuid[] not null,
  winner_id uuid references public.profiles(id) on delete set null,
  rounds_played integer not null default 1,
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default clock_timestamp()
);

-- ============================================================================
-- RLS POLİTİKALARI
-- ============================================================================
create or replace function public._dg_is_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.drawguess_room_players
    where room_id = p_room_id and user_id = p_user_id
  );
$$;

alter table public.drawguess_rooms enable row level security;
alter table public.drawguess_room_players enable row level security;
alter table public.drawguess_drawer_secrets enable row level security;
alter table public.drawguess_messages enable row level security;
alter table public.drawguess_player_stats enable row level security;
alter table public.drawguess_match_history enable row level security;

drop policy if exists "dg_rooms_select" on public.drawguess_rooms;
create policy "dg_rooms_select"
  on public.drawguess_rooms for select to authenticated
  using (
    (is_public = true and status in ('waiting', 'playing'))
    or public._dg_is_member(id, auth.uid())
  );

drop policy if exists "dg_players_select" on public.drawguess_room_players;
create policy "dg_players_select"
  on public.drawguess_room_players for select to authenticated
  using (
    user_id = auth.uid()
    or public._dg_is_member(room_id, auth.uid())
  );

-- KRİTİK GİZLİLİK: Gizli kelimeyi SADECE aktif çizen oyuncu okuyabilir!
drop policy if exists "dg_secrets_drawer_only" on public.drawguess_drawer_secrets;
create policy "dg_secrets_drawer_only"
  on public.drawguess_drawer_secrets for select to authenticated
  using (drawer_id = auth.uid());

drop policy if exists "dg_messages_member_select" on public.drawguess_messages;
create policy "dg_messages_member_select"
  on public.drawguess_messages for select to authenticated
  using (public._dg_is_member(room_id, auth.uid()));

drop policy if exists "dg_stats_public_select" on public.drawguess_player_stats;
create policy "dg_stats_public_select"
  on public.drawguess_player_stats for select to authenticated
  using (true);

drop policy if exists "dg_history_member_select" on public.drawguess_match_history;
create policy "dg_history_member_select"
  on public.drawguess_match_history for select to authenticated
  using (auth.uid() = any(player_ids));

-- ============================================================================
-- TÜRKÇE NORMALİZASYON, LEVENSHTEIN TOLERANSI VE MASKELEME FONKSİYONLARI
-- ============================================================================

create or replace function public._dg_gen_room_code()
returns text
language plpgsql
volatile
as $$
declare
  v_code text;
  v_num integer;
begin
  loop
    v_num := 100 + floor(random() * 900)::integer;
    v_code := 'REKA' || v_num::text;
    if not exists (select 1 from public.drawguess_rooms where room_code = v_code) then
      return v_code;
    end if;
    -- Çakışma varsa 4 haneli devam et
    v_num := 1000 + floor(random() * 9000)::integer;
    v_code := 'REKA' || v_num::text;
    if not exists (select 1 from public.drawguess_rooms where room_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

-- Türkçe harf duyarlı normalizasyon (Şemsiye == şemsiye == ŞEMSİYE == semsiye)
create or replace function public._dg_normalize_tr(p_text text)
returns text
language plpgsql
immutable
as $$
declare
  v_s text := coalesce(p_text, '');
begin
  -- Türkçe büyük harfleri önce düzgün küçük harfe çevir
  v_s := replace(v_s, 'İ', 'i');
  v_s := replace(v_s, 'I', 'i');
  v_s := replace(v_s, 'ı', 'i');
  v_s := lower(v_s);
  -- Aksanlı / Türkçe harfleri karşılaştırma formuna indirge
  v_s := translate(v_s, 'çğıöşüâîûé’''-', 'cgiosuaiue   ');
  -- Alfasayısal ve boşluk dışındakileri temizle, çoklu boşluğu teke indir
  v_s := regexp_replace(v_s, '[^a-z0-9 ]', '', 'g');
  v_s := btrim(regexp_replace(v_s, '\s+', ' ', 'g'));
  return v_s;
end;
$$;

-- Saf PL/pgSQL Levenshtein mesafesi (ek eklenti gerektirmez!)
create or replace function public._dg_levenshtein(p_a text, p_b text)
returns integer
language plpgsql
immutable
as $$
declare
  v_la integer := length(p_a);
  v_lb integer := length(p_b);
  v_prev integer[];
  v_curr integer[];
  v_i integer;
  v_j integer;
  v_cost integer;
begin
  if p_a = p_b then return 0; end if;
  if v_la = 0 then return v_lb; end if;
  if v_lb = 0 then return v_la; end if;
  if abs(v_la - v_lb) > 3 then return abs(v_la - v_lb); end if;

  for v_j in 0..v_lb loop
    v_prev[v_j + 1] := v_j;
  end loop;

  for v_i in 1..v_la loop
    v_curr[1] := v_i;
    for v_j in 1..v_lb loop
      v_cost := case when substr(p_a, v_i, 1) = substr(p_b, v_j, 1) then 0 else 1 end;
      v_curr[v_j + 1] := least(
        v_prev[v_j + 1] + 1,
        v_curr[v_j] + 1,
        v_prev[v_j] + v_cost
      );
    end loop;
    v_prev := v_curr;
  end loop;

  return v_prev[v_lb + 1];
end;
$$;

-- Kelimeyi diğer oyuncular için maskele (harf -> '_', boşluk/tire korunur)
create or replace function public._dg_make_mask(p_word text)
returns text
language plpgsql
immutable
as $$
declare
  v_res text := '';
  v_ch text;
  v_i integer;
begin
  for v_i in 1..length(coalesce(p_word, '')) loop
    v_ch := substr(p_word, v_i, 1);
    if v_ch in (' ', '-', '’', '''', '.') then
      v_res := v_res || v_ch;
    else
      v_res := v_res || '_';
    end if;
  end loop;
  return v_res;
end;
$$;

-- Maçı bitir, istatistikleri ve geçmişi kaydet
create or replace function public._dg_finish_match_internal(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.drawguess_rooms;
  v_now timestamptz := clock_timestamp();
  v_winner uuid;
  v_player_ids uuid[];
  v_results jsonb;
  v_p record;
begin
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found or v_room.status in ('finished', 'cancelled') then
    return v_room;
  end if;

  select user_id into v_winner
  from public.drawguess_room_players
  where room_id = p_room_id and status in ('joined', 'left')
  order by score desc, correct_guesses_total desc, seat_index asc
  limit 1;

  select array_agg(user_id order by score desc, seat_index asc)
  into v_player_ids
  from public.drawguess_room_players
  where room_id = p_room_id and status in ('joined', 'left');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', user_id,
        'score', score,
        'correct_guesses', correct_guesses_total,
        'draw_turns', draw_turns_completed
      ) order by score desc, seat_index asc
    ),
    '[]'::jsonb
  )
  into v_results
  from public.drawguess_room_players
  where room_id = p_room_id and status in ('joined', 'left');

  update public.drawguess_rooms
  set
    status = 'finished',
    phase = 'finished',
    winner_id = v_winner,
    phase_deadline_at = null,
    finished_at = v_now,
    version = version + 1,
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  insert into public.drawguess_match_history (
    room_id, player_ids, winner_id, rounds_played, results_json, played_at
  )
  values (
    p_room_id, coalesce(v_player_ids, '{}'::uuid[]), v_winner,
    greatest(1, v_room.current_round), v_results, v_now
  )
  on conflict (room_id) do nothing;

  for v_p in
    select user_id, score, correct_guesses_total, draw_turns_completed
    from public.drawguess_room_players
    where room_id = p_room_id and status in ('joined', 'left')
  loop
    insert into public.drawguess_player_stats (
      user_id, wins, matches_played, words_guessed, words_drawn, total_points, best_score, updated_at
    )
    values (
      v_p.user_id,
      case when v_p.user_id = v_winner then 1 else 0 end,
      1,
      v_p.correct_guesses_total,
      v_p.draw_turns_completed,
      v_p.score,
      v_p.score,
      v_now
    )
    on conflict (user_id) do update set
      wins = public.drawguess_player_stats.wins + (case when v_p.user_id = v_winner then 1 else 0 end),
      matches_played = public.drawguess_player_stats.matches_played + 1,
      words_guessed = public.drawguess_player_stats.words_guessed + v_p.correct_guesses_total,
      words_drawn = public.drawguess_player_stats.words_drawn + v_p.draw_turns_completed,
      total_points = public.drawguess_player_stats.total_points + v_p.score,
      best_score = greatest(public.drawguess_player_stats.best_score, v_p.score),
      updated_at = v_now;
  end loop;

  return v_room;
end;
$$;

-- Sıradaki çizim turunu başlat (tüm oyuncular eşit sırayla çizer!)
create or replace function public._dg_start_turn_internal(
  p_room_id uuid,
  p_round integer,
  p_drawer_id uuid
)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.drawguess_rooms;
  v_now timestamptz := clock_timestamp();
begin
  update public.drawguess_room_players
  set has_guessed_current = false, current_turn_points = 0
  where room_id = p_room_id;

  insert into public.drawguess_drawer_secrets (
    room_id, drawer_id, word_options, chosen_word, chosen_category_id, updated_at
  )
  values (p_room_id, p_drawer_id, '[]'::jsonb, null, null, v_now)
  on conflict (room_id) do update set
    drawer_id = excluded.drawer_id,
    word_options = '[]'::jsonb,
    chosen_word = null,
    chosen_category_id = null,
    updated_at = v_now;

  update public.drawguess_rooms
  set
    status = 'playing',
    phase = 'choosing_word',
    current_round = p_round::smallint,
    turn_index = turn_index + 1,
    current_drawer_id = p_drawer_id,
    current_category_id = null,
    word_mask = null,
    hint_count = 0,
    revealed_word = null,
    turn_summary_json = null,
    turn_started_at = null,
    phase_deadline_at = v_now + interval '18 seconds',
    version = version + 1,
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- Aktif çizim turunu sonlandırıp kelimeyi açıkla + özet oluştur
create or replace function public._dg_close_drawing_turn_internal(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.drawguess_rooms;
  v_sec public.drawguess_drawer_secrets;
  v_now timestamptz := clock_timestamp();
  v_guessers jsonb;
  v_correct_cnt integer := 0;
  v_drawer_pts integer := 0;
  v_summary jsonb;
begin
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'drawing' then return v_room; end if;

  select * into v_sec from public.drawguess_drawer_secrets where room_id = p_room_id;

  select count(*) into v_correct_cnt
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined' and has_guessed_current = true;

  select current_turn_points into v_drawer_pts
  from public.drawguess_room_players
  where room_id = p_room_id and user_id = v_room.current_drawer_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', user_id,
        'points', current_turn_points,
        'rank', row_num
      ) order by current_turn_points desc, seat_index asc
    ),
    '[]'::jsonb
  )
  into v_guessers
  from (
    select
      user_id,
      current_turn_points,
      seat_index,
      row_number() over (order by current_turn_points desc, seat_index asc) as row_num
    from public.drawguess_room_players
    where room_id = p_room_id and status = 'joined' and has_guessed_current = true
  ) t;

  update public.drawguess_room_players
  set draw_turns_completed = draw_turns_completed + 1
  where room_id = p_room_id and user_id = v_room.current_drawer_id;

  v_summary := jsonb_build_object(
    'word', coalesce(v_sec.chosen_word, ''),
    'category_id', coalesce(v_room.current_category_id, 'genel'),
    'drawer_id', v_room.current_drawer_id,
    'drawer_points', coalesce(v_drawer_pts, 0),
    'correct_count', v_correct_cnt,
    'guessers', coalesce(v_guessers, '[]'::jsonb)
  );

  update public.drawguess_rooms
  set
    phase = 'turn_result',
    revealed_word = v_sec.chosen_word,
    turn_summary_json = v_summary,
    phase_deadline_at = v_now + interval '5.5 seconds',
    version = version + 1,
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind, points_awarded)
  values (
    p_room_id,
    null,
    'Sistem',
    format('Süre doldu! Kelime: "%s" (%s kişi bildi).', coalesce(v_sec.chosen_word, '?'), v_correct_cnt),
    'system',
    0
  );

  return v_room;
end;
$$;

-- ============================================================================
-- KAMUSAL RPC FONKSİYONLARI
-- ============================================================================

create or replace function public.drawguess_create_room(
  p_max_players smallint default 8,
  p_target_score integer default 120,
  p_is_public boolean default true,
  p_draw_seconds smallint default 80,
  p_total_rounds smallint default 3,
  p_category_ids text[] default null,
  p_invite_user_ids uuid[] default null,
  p_conversation_id uuid default null
)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_code text;
  v_room public.drawguess_rooms;
  v_max smallint := greatest(2, least(10, coalesce(p_max_players, 8)));
  v_target integer := case when p_target_score in (60, 90, 120, 180, 240) then p_target_score else 120 end;
  v_secs smallint := case when p_draw_seconds in (60, 80, 100, 120) then p_draw_seconds else 80 end;
  v_rounds smallint := case when p_total_rounds in (2, 3, 5, 7, 10) then p_total_rounds else 3 end;
  v_cats text[];
  v_inv uuid;
  v_seat smallint := 1;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  v_cats := case
    when p_category_ids is not null and array_length(p_category_ids, 1) > 0 then p_category_ids
    else array['genel','hayvanlar','yemekler','meslekler','sporlar']::text[]
  end;

  v_code := public._dg_gen_room_code();

  insert into public.drawguess_rooms (
    room_code, conversation_id, host_id, is_public, max_players,
    target_score, draw_seconds, total_rounds, language, category_ids,
    status, phase
  )
  values (
    v_code, p_conversation_id, v_me, coalesce(p_is_public, true), v_max,
    v_target, v_secs, v_rounds, 'tr', v_cats,
    'waiting', 'lobby'
  )
  returning * into v_room;

  insert into public.drawguess_room_players (room_id, user_id, seat_index, status, is_ready)
  values (v_room.id, v_me, 0, 'joined', true);

  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat < v_max then
        insert into public.drawguess_room_players (room_id, user_id, seat_index, status, is_ready)
        values (v_room.id, v_inv, v_seat, 'invited', false)
        on conflict do nothing;
        v_seat := v_seat + 1;
      end if;
    end loop;
  end if;

  insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind)
  values (v_room.id, null, 'Sistem', format('Oda #%s oluşturuldu! Arkadaşlarını davet et.', v_code), 'system');

  return v_room;
end;
$$;

create or replace function public.drawguess_list_open_rooms(p_limit integer default 16)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  max_players smallint,
  player_count bigint,
  total_rounds smallint,
  target_score integer,
  draw_seconds smallint,
  category_ids text[],
  status text,
  phase text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id, r.room_code, r.host_id, r.max_players,
    count(p.user_id) filter (where p.status = 'joined') as player_count,
    r.total_rounds, r.target_score, r.draw_seconds, r.category_ids,
    r.status, r.phase, r.created_at
  from public.drawguess_rooms r
  left join public.drawguess_room_players p on p.room_id = r.id
  where r.is_public = true
    and r.status in ('waiting', 'playing')
    and r.created_at > clock_timestamp() - interval '4 hours'
  group by r.id
  having count(p.user_id) filter (where p.status = 'joined') >= 1
     and count(p.user_id) filter (where p.status = 'joined') < r.max_players
  order by (case when r.status = 'waiting' then 0 else 1 end), r.updated_at desc
  limit least(24, greatest(1, coalesce(p_limit, 16)));
$$;

create or replace function public.drawguess_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_existing public.drawguess_room_players;
  v_joined_cnt integer;
  v_seat smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;

  if p_room_id is not null then
    select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  else
    select * into v_room from public.drawguess_rooms
    where upper(room_code) = upper(btrim(coalesce(p_room_code, '')))
    for update;
  end if;

  if not found or v_room.status = 'cancelled' then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  select * into v_existing
  from public.drawguess_room_players
  where room_id = v_room.id and user_id = v_me;

  if found and v_existing.status = 'joined' then
    update public.drawguess_room_players
    set last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
    return v_room;
  end if;

  if v_room.status = 'finished' then
    raise exception 'ROOM_FINISHED';
  end if;

  -- Özel odaya yalnızca kodla veya davetle katılınabilir!
  if not v_room.is_public and p_room_code is null and (not found or v_existing.status <> 'invited') then
    raise exception 'PRIVATE_ROOM_CODE_REQUIRED';
  end if;

  select count(*) into v_joined_cnt
  from public.drawguess_room_players
  where room_id = v_room.id and status = 'joined';

  if v_joined_cnt >= v_room.max_players then
    raise exception 'ROOM_FULL';
  end if;

  if found then
    update public.drawguess_room_players
    set status = 'joined', is_ready = (v_room.status = 'playing'), last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
  else
    delete from public.drawguess_room_players
    where room_id = v_room.id and status in ('left', 'declined');

    select s::smallint into v_seat
    from generate_series(0, v_room.max_players - 1) s
    where not exists (
      select 1 from public.drawguess_room_players
      where room_id = v_room.id and seat_index = s
    )
    limit 1;

    if v_seat is null then raise exception 'ROOM_FULL'; end if;

    insert into public.drawguess_room_players (room_id, user_id, seat_index, status, is_ready)
    values (v_room.id, v_me, v_seat, 'joined', (v_room.status = 'playing'));
  end if;

  update public.drawguess_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = v_room.id
  returning * into v_room;

  return v_room;
end;
$$;

create or replace function public.drawguess_join_random_room()
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_id uuid;
begin
  select r.id into v_target_id
  from public.drawguess_rooms r
  left join public.drawguess_room_players p on p.room_id = r.id and p.status = 'joined'
  where r.is_public = true
    and r.status in ('waiting', 'playing')
    and r.created_at > clock_timestamp() - interval '3 hours'
  group by r.id
  having count(p.user_id) >= 1 and count(p.user_id) < r.max_players
  order by (case when r.status = 'waiting' then 0 else 1 end), random()
  limit 1;

  if v_target_id is null then
    raise exception 'NO_OPEN_ROOMS';
  end if;

  return public.drawguess_join_room(v_target_id, null);
end;
$$;

create or replace function public.drawguess_invite_player(p_room_id uuid, p_opponent_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_seat smallint;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if not public._dg_is_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;
  if p_opponent_id = v_me then return v_room; end if;

  delete from public.drawguess_room_players
  where room_id = p_room_id and status in ('left', 'declined');

  select s::smallint into v_seat
  from generate_series(0, v_room.max_players - 1) s
  where not exists (
    select 1 from public.drawguess_room_players where room_id = p_room_id and seat_index = s
  )
  limit 1;

  if v_seat is null then raise exception 'ROOM_FULL'; end if;

  insert into public.drawguess_room_players (room_id, user_id, seat_index, status, is_ready)
  values (p_room_id, p_opponent_id, v_seat, 'invited', false)
  on conflict (room_id, user_id) do update
    set status = case when public.drawguess_room_players.status = 'joined' then 'joined' else 'invited' end;

  update public.drawguess_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.drawguess_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.drawguess_room_players
  set status = 'declined'
  where room_id = p_room_id and user_id = auth.uid() and status = 'invited';
end;
$$;

create or replace function public.drawguess_set_ready(p_room_id uuid, p_ready boolean)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.drawguess_rooms;
begin
  update public.drawguess_room_players
  set is_ready = coalesce(p_ready, true), last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = auth.uid() and status = 'joined';

  update public.drawguess_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id returning * into v_room;
  return v_room;
end;
$$;

create or replace function public.drawguess_start_game(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_cnt integer;
  v_first_drawer uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;
  if v_room.status <> 'waiting' then return v_room; end if;

  select count(*) into v_cnt
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined';
  if v_cnt < 2 then raise exception 'NEED_AT_LEAST_TWO_PLAYERS'; end if;

  update public.drawguess_room_players
  set score = 0, has_guessed_current = false, current_turn_points = 0,
      correct_guesses_total = 0, draw_turns_completed = 0
  where room_id = p_room_id and status = 'joined';

  select user_id into v_first_drawer
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  update public.drawguess_rooms
  set started_at = clock_timestamp(), finished_at = null, winner_id = null,
      used_words = '{}'::text[], turn_index = 0
  where id = p_room_id;

  return public._dg_start_turn_internal(p_room_id, 1, v_first_drawer);
end;
$$;

-- Aktif çizen oyuncu 2 kelimeden birini seçip çizimi başlatır
create or replace function public.drawguess_choose_word(
  p_room_id uuid,
  p_word text,
  p_category_id text
)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_now timestamptz := clock_timestamp();
  v_clean text := left(btrim(coalesce(p_word, '')), 60);
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if length(v_clean) < 2 then raise exception 'INVALID_WORD'; end if;

  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.phase <> 'choosing_word' or v_room.current_drawer_id <> v_me then
    raise exception 'NOT_CURRENT_DRAWER';
  end if;

  update public.drawguess_drawer_secrets
  set chosen_word = v_clean, chosen_category_id = coalesce(p_category_id, 'genel'), updated_at = v_now
  where room_id = p_room_id;

  update public.drawguess_rooms
  set
    phase = 'drawing',
    current_category_id = coalesce(p_category_id, 'genel'),
    word_mask = public._dg_make_mask(v_clean),
    hint_count = 0,
    revealed_word = null,
    used_words = array_append(used_words, v_clean),
    turn_started_at = v_now,
    phase_deadline_at = v_now + make_interval(secs => draw_seconds),
    version = version + 1,
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- Çizen oyuncu ipucu olarak 1 harf açabilir (en fazla 2 kez)
create or replace function public.drawguess_reveal_hint(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_sec public.drawguess_drawer_secrets;
  v_mask text;
  v_word text;
  v_hidden integer[] := '{}'::integer[];
  v_i integer;
  v_pick integer;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found or v_room.phase <> 'drawing' or v_room.current_drawer_id <> v_me then
    return v_room;
  end if;
  if v_room.hint_count >= 2 then return v_room; end if;

  select * into v_sec from public.drawguess_drawer_secrets where room_id = p_room_id;
  v_word := coalesce(v_sec.chosen_word, '');
  v_mask := coalesce(v_room.word_mask, public._dg_make_mask(v_word));

  for v_i in 1..length(v_word) loop
    if substr(v_mask, v_i, 1) = '_' then
      v_hidden := array_append(v_hidden, v_i);
    end if;
  end loop;

  if coalesce(array_length(v_hidden, 1), 0) <= 2 then
    return v_room;
  end if;

  v_pick := v_hidden[1 + floor(random() * array_length(v_hidden, 1))::integer];
  v_mask := substr(v_mask, 1, v_pick - 1) || substr(v_word, v_pick, 1) || substr(v_mask, v_pick + 1);

  update public.drawguess_rooms
  set word_mask = v_mask, hint_count = hint_count + 1, version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- TAHMİN & SOHBET (Türkçe karakter + kontrollü yazım toleransı + hız puanı!)
create or replace function public.drawguess_submit_guess(
  p_room_id uuid,
  p_text text,
  p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_pl public.drawguess_room_players;
  v_sec public.drawguess_drawer_secrets;
  v_now timestamptz := clock_timestamp();
  v_clean text := left(btrim(coalesce(p_text, '')), 120);
  v_name text := coalesce(nullif(btrim(p_sender_name), ''), 'Oyuncu');
  v_norm_guess text;
  v_norm_target text;
  v_dist integer;
  v_len integer;
  v_is_correct boolean := false;
  v_is_close boolean := false;
  v_already_guessed_cnt integer := 0;
  v_total_guessers integer := 0;
  v_rem_ratio double precision := 0.5;
  v_base_cap integer := 100;
  v_pts integer := 0;
  v_drawer_bonus integer := 20;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if length(v_clean) = 0 then return jsonb_build_object('status', 'empty'); end if;

  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_pl from public.drawguess_room_players
  where room_id = p_room_id and user_id = v_me and status = 'joined' for update;
  if not found then raise exception 'FORBIDDEN'; end if;

  -- Çizim aşaması değilse normal sohbet olarak kaydet
  if v_room.phase <> 'drawing' then
    insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_me, v_name, v_clean, 'guess');
    return jsonb_build_object('status', 'chat');
  end if;

  -- Çizen oyuncu kelimeyi sohbete sızdıramaz
  if v_room.current_drawer_id = v_me then
    select * into v_sec from public.drawguess_drawer_secrets where room_id = p_room_id;
    if public._dg_normalize_tr(v_clean) = public._dg_normalize_tr(v_sec.chosen_word) then
      return jsonb_build_object('status', 'blocked_spoiler');
    end if;
    insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_me, v_name, v_clean, 'guess');
    return jsonb_build_object('status', 'chat');
  end if;

  -- Zaten bilen oyuncu tekrar puan kazanamaz ve kelimeyi sızdıramaz!
  if v_pl.has_guessed_current then
    select * into v_sec from public.drawguess_drawer_secrets where room_id = p_room_id;
    if public._dg_normalize_tr(v_clean) = public._dg_normalize_tr(v_sec.chosen_word) then
      return jsonb_build_object('status', 'already_guessed');
    end if;
    insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind)
    values (p_room_id, v_me, v_name, v_clean, 'guess');
    return jsonb_build_object('status', 'already_guessed');
  end if;

  select * into v_sec from public.drawguess_drawer_secrets where room_id = p_room_id;
  v_norm_guess := public._dg_normalize_tr(v_clean);
  v_norm_target := public._dg_normalize_tr(v_sec.chosen_word);
  v_len := length(v_norm_target);
  v_dist := public._dg_levenshtein(v_norm_guess, v_norm_target);

  -- Kontrollü yazım hatası toleransı (kısa kelimelerde yanlış eşleşmeyi önler!)
  if v_norm_guess = v_norm_target then
    v_is_correct := true;
  elsif v_len >= 5 and v_len <= 8 and v_dist <= 1 then
    v_is_correct := true;
  elsif v_len >= 9 and v_dist <= 2 then
    v_is_correct := true;
  elsif (v_len = 4 and v_dist = 1) or (v_len >= 5 and v_len <= 8 and v_dist = 2) or (v_len >= 9 and v_dist = 3) then
    v_is_close := true;
  end if;

  if v_is_correct then
    select count(*) into v_already_guessed_cnt
    from public.drawguess_room_players
    where room_id = p_room_id and status = 'joined' and has_guessed_current = true;

    v_rem_ratio := greatest(
      0.0,
      least(
        1.0,
        extract(epoch from (coalesce(v_room.phase_deadline_at, v_now) - v_now))
        / greatest(1, v_room.draw_seconds)::double precision
      )
    );

    -- Sıra + Kalan süre puanı (1.: 100'e kadar, 2.: 90'a kadar, 3.: 80'e kadar, azalarak!)
    v_base_cap := greatest(40, 100 - (v_already_guessed_cnt * 10));
    v_pts := greatest(20, round(v_base_cap * (0.62 + 0.38 * v_rem_ratio))::integer);

    update public.drawguess_room_players
    set
      score = score + v_pts,
      has_guessed_current = true,
      current_turn_points = v_pts,
      correct_guesses_total = correct_guesses_total + 1,
      last_seen_at = v_now
    where room_id = p_room_id and user_id = v_me;

    -- Çizen oyuncuya her doğru tahmin için ek puan!
    update public.drawguess_room_players
    set
      score = score + v_drawer_bonus,
      current_turn_points = current_turn_points + v_drawer_bonus
    where room_id = p_room_id and user_id = v_room.current_drawer_id;

    -- Cevabı açıklamadan herkese doğru bildirim gönder!
    insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind, points_awarded)
    values (
      p_room_id, v_me, v_name,
      format('🎉 %s doğru tahmin etti! (+%s puan)', v_name, v_pts),
      'correct', v_pts
    );

    -- Tüm tahminciler bildiyse turu erken sonlandır!
    select count(*) into v_total_guessers
    from public.drawguess_room_players
    where room_id = p_room_id and status = 'joined' and user_id <> v_room.current_drawer_id;

    if (v_already_guessed_cnt + 1) >= greatest(1, v_total_guessers) then
      v_room := public._dg_close_drawing_turn_internal(p_room_id);
    else
      update public.drawguess_rooms
      set version = version + 1, updated_at = v_now
      where id = p_room_id
      returning * into v_room;
    end if;

    return jsonb_build_object('status', 'correct', 'points', v_pts, 'room', to_jsonb(v_room));
  end if;

  if v_is_close then
    -- Yakın tahmini herkese sızdırmadan oyuncuya özel ipucu döndür
    return jsonb_build_object('status', 'close', 'message', 'Çok yaklaştın!');
  end if;

  insert into public.drawguess_messages (room_id, sender_id, sender_name, body, kind)
  values (p_room_id, v_me, v_name, v_clean, 'guess');

  return jsonb_build_object('status', 'wrong');
end;
$$;

-- Süre dolunca veya çizen Bitir deyince çizimi kapatıp sonucu göster
create or replace function public.drawguess_finish_turn(p_room_id uuid, p_force boolean default false)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_now timestamptz := clock_timestamp();
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if not public._dg_is_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  if v_room.phase = 'drawing' then
    if p_force and v_room.current_drawer_id = v_me then
      return public._dg_close_drawing_turn_internal(p_room_id);
    end if;
    if v_room.phase_deadline_at is not null and v_now >= v_room.phase_deadline_at then
      return public._dg_close_drawing_turn_internal(p_room_id);
    end if;
  end if;

  return v_room;
end;
$$;

-- Tur sonucundan bir sonraki çizene, sonraki tura veya oyun sonuna geç
create or replace function public.drawguess_advance_turn(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_top_score integer := 0;
  v_ids uuid[];
  v_n integer;
  v_cur_idx integer := 0;
  v_i integer;
  v_next_drawer uuid;
  v_next_round integer;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  if not public._dg_is_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.phase not in ('turn_result', 'choosing_word') then return v_room; end if;

  -- choosing_word zaman aşımıysa sadece süre dolduysa sıradaki çizene geç
  if v_room.phase = 'choosing_word' and (v_room.phase_deadline_at is null or clock_timestamp() < v_room.phase_deadline_at) then
    return v_room;
  end if;

  select coalesce(max(score), 0) into v_top_score
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined';

  -- Puan hedefine ulaşıldıysa oyunu bitir!
  if v_top_score >= v_room.target_score then
    return public._dg_finish_match_internal(p_room_id);
  end if;

  select array_agg(user_id order by seat_index asc)
  into v_ids
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined';

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 2 then
    return public._dg_finish_match_internal(p_room_id);
  end if;

  for v_i in 1..v_n loop
    if v_ids[v_i] = v_room.current_drawer_id then
      v_cur_idx := v_i;
      exit;
    end if;
  end loop;

  if v_cur_idx = 0 or v_cur_idx >= v_n then
    v_next_round := v_room.current_round + 1;
    if v_next_round > v_room.total_rounds then
      return public._dg_finish_match_internal(p_room_id);
    end if;
    v_next_drawer := v_ids[1];
  else
    v_next_round := v_room.current_round;
    v_next_drawer := v_ids[v_cur_idx + 1];
  end if;

  return public._dg_start_turn_internal(p_room_id, v_next_round, v_next_drawer);
end;
$$;

create or replace function public.drawguess_restart_match(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_first_drawer uuid;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;

  update public.drawguess_room_players
  set score = 0, has_guessed_current = false, current_turn_points = 0,
      correct_guesses_total = 0, draw_turns_completed = 0
  where room_id = p_room_id and status = 'joined';

  select user_id into v_first_drawer
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  update public.drawguess_rooms
  set status = 'playing', started_at = clock_timestamp(), finished_at = null,
      winner_id = null, used_words = '{}'::text[], turn_index = 0
  where id = p_room_id;

  return public._dg_start_turn_internal(p_room_id, 1, v_first_drawer);
end;
$$;

create or replace function public.drawguess_heartbeat(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  update public.drawguess_room_players
  set last_seen_at = v_now
  where room_id = p_room_id and user_id = auth.uid();
  return v_now;
end;
$$;

-- Oyundan ayrılma + oda sahibi devri + aktif çizen ayrıldıysa sıranın bozulmadan ilerlemesi!
create or replace function public.drawguess_leave_room(p_room_id uuid)
returns public.drawguess_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.drawguess_rooms;
  v_new_host uuid;
  v_remaining integer;
begin
  if v_me is null then raise exception 'UNAUTHORIZED'; end if;
  select * into v_room from public.drawguess_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  update public.drawguess_room_players
  set status = 'left'
  where room_id = p_room_id and user_id = v_me;

  select user_id into v_new_host
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  select count(*) into v_remaining
  from public.drawguess_room_players
  where room_id = p_room_id and status = 'joined';

  if v_remaining = 0 or v_new_host is null then
    update public.drawguess_rooms
    set status = 'cancelled', version = version + 1, updated_at = clock_timestamp()
    where id = p_room_id
    returning * into v_room;
    return v_room;
  end if;

  update public.drawguess_rooms
  set
    host_id = case when host_id = v_me then v_new_host else host_id end,
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  if v_room.status = 'playing' then
    if v_remaining < 2 then
      return public._dg_finish_match_internal(p_room_id);
    elsif v_room.current_drawer_id = v_me then
      return public._dg_start_turn_internal(p_room_id, v_room.current_round, v_new_host);
    end if;
  end if;

  return v_room;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI VE YETKİLER
-- ============================================================================
alter table public.drawguess_rooms replica identity full;
alter table public.drawguess_room_players replica identity full;
alter table public.drawguess_drawer_secrets replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.drawguess_rooms; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.drawguess_room_players; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.drawguess_drawer_secrets; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.drawguess_messages; exception when duplicate_object then null; end;
  end if;
end $$;

grant select on public.drawguess_rooms to authenticated;
grant select on public.drawguess_room_players to authenticated;
grant select on public.drawguess_drawer_secrets to authenticated;
grant select on public.drawguess_messages to authenticated;
grant select on public.drawguess_player_stats to authenticated;
grant select on public.drawguess_match_history to authenticated;

grant execute on function public.drawguess_create_room(smallint, integer, boolean, smallint, smallint, text[], uuid[], uuid) to authenticated;
grant execute on function public.drawguess_list_open_rooms(integer) to authenticated;
grant execute on function public.drawguess_join_room(uuid, text) to authenticated;
grant execute on function public.drawguess_join_random_room() to authenticated;
grant execute on function public.drawguess_invite_player(uuid, uuid) to authenticated;
grant execute on function public.drawguess_decline_invite(uuid) to authenticated;
grant execute on function public.drawguess_set_ready(uuid, boolean) to authenticated;
grant execute on function public.drawguess_start_game(uuid) to authenticated;
grant execute on function public.drawguess_choose_word(uuid, text, text) to authenticated;
grant execute on function public.drawguess_reveal_hint(uuid) to authenticated;
grant execute on function public.drawguess_submit_guess(uuid, text, text) to authenticated;
grant execute on function public.drawguess_finish_turn(uuid, boolean) to authenticated;
grant execute on function public.drawguess_advance_turn(uuid) to authenticated;
grant execute on function public.drawguess_restart_match(uuid) to authenticated;
grant execute on function public.drawguess_heartbeat(uuid) to authenticated;
grant execute on function public.drawguess_leave_room(uuid) to authenticated;

notify pgrst, 'reload schema';
