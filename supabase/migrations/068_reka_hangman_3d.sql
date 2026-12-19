-- ============================================================================
-- REKA ADAM ASMACA 3D — ÇOK OYUNCULU BAĞIMSIZ YARIŞ (2–6 OYUNCU · 5 KALP HAKKI)
-- MIGRATION 068
-- ============================================================================
-- Mevcut Reka tablolarına, mesajlara, bilardoya, satranca, tavlaya veya UNO'ya
-- HİÇBİR değişiklik yapmaz. Tamamen eklemelidir.
--
-- GÜVENLİK & GİZLİLİK MİMARİSİ:
--   1) `public.hangman_room_secrets`: Gizli kelime yalnızca sunucuda saklanır.
--      RLS etkin, anon/authenticated tüm yetkileri REVOKE edilmiştir.
--   2) `public.hangman_player_boards`: Her oyuncunun kendi açtığı harfler,
--      kendi maskesi, kendi hataları ve kalan 5 kalp hakkı ayrı satırdadır.
--      RLS politikası `user_id = auth.uid()` olduğu için A oyuncusu bir harfi
--      açtığında YALNIZCA A oyuncusunun tahtasında açılır; rakip asla göremez!
--   3) `public.hangman_rooms` & `public.hangman_room_players`: Yalnızca o odanın
--      üyelerinin görebildiği kamusal yarış durumu (kaç harf açıldığı, kalan kalp,
--      skor ve ilk bitiren kazanan).
-- ============================================================================

-- 1) ADAM ASMACA 3D ODALARI (Kamusal durum — gizli kelime içermez)
create table if not exists public.hangman_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'private' check (mode in ('private', 'open')),
  max_players smallint not null default 4 check (max_players between 2 and 6),
  total_rounds smallint not null default 3 check (total_rounds in (1, 3, 5)),
  topic_id text not null default 'random',
  active_topic_id text,
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'round_over', 'finished', 'cancelled')),
  version integer not null default 1 check (version >= 1),
  round_number integer not null default 0 check (round_number >= 0),
  word_length smallint not null default 0 check (word_length >= 0),
  word_letter_count smallint not null default 0 check (word_letter_count >= 0),
  word_space_indices jsonb not null default '[]'::jsonb,
  revealed_word_after_round text,
  round_winner_id uuid references public.profiles(id) on delete set null,
  winner_id uuid references public.profiles(id) on delete set null,
  round_deadline_at timestamptz,
  last_action_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists hangman_rooms_open_waiting_idx
  on public.hangman_rooms (mode, status, updated_at desc)
  where mode = 'open' and status = 'waiting';

-- 2) ODA OYUNCULARI (Kamusal ilerleme: kalan kalp, açılan harf sayısı, skor)
create table if not exists public.hangman_room_players (
  room_id uuid not null references public.hangman_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 5),
  status text not null default 'joined' check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  score integer not null default 0 check (score >= 0),
  rounds_won smallint not null default 0 check (rounds_won >= 0),
  hearts_left smallint not null default 5 check (hearts_left between 0 and 5),
  mistakes smallint not null default 0 check (mistakes between 0 and 5),
  revealed_count smallint not null default 0 check (revealed_count >= 0),
  solved boolean not null default false,
  eliminated boolean not null default false,
  finished_at timestamptz,
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create index if not exists hangman_room_players_user_idx
  on public.hangman_room_players (user_id, status, joined_at desc);

-- 3) KİŞİSEL TAHTA (RLS: SADECE user_id = auth.uid() OKUYABİLİR!)
create table if not exists public.hangman_player_boards (
  room_id uuid not null references public.hangman_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  round_number integer not null default 0,
  masked_chars jsonb not null default '[]'::jsonb,
  guessed_letters jsonb not null default '[]'::jsonb,
  correct_letters jsonb not null default '[]'::jsonb,
  wrong_letters jsonb not null default '[]'::jsonb,
  mistakes smallint not null default 0 check (mistakes between 0 and 5),
  hearts_left smallint not null default 5 check (hearts_left between 0 and 5),
  hints_used smallint not null default 0 check (hints_used between 0 and 5),
  revealed_count smallint not null default 0 check (revealed_count >= 0),
  solved boolean not null default false,
  eliminated boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);

-- 4) SUNUCU-ÖZEL GİZLİ KELİME TABLOSU (İSTEMCİ ERİŞİMİ TAMAMEN KAPALI)
create table if not exists public.hangman_room_secrets (
  room_id uuid primary key references public.hangman_rooms(id) on delete cascade,
  secret_word text not null default '',
  used_words jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default clock_timestamp()
);

-- 5) OYUNCU İSTATİSTİKLERİ & MAÇ GEÇMİŞİ
create table if not exists public.hangman_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0,
  losses integer not null default 0,
  rounds_won integer not null default 0,
  words_solved integer not null default 0,
  total_matches integer not null default 0,
  total_points integer not null default 0,
  current_streak integer not null default 0,
  best_streak integer not null default 0,
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.hangman_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.hangman_rooms(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete set null,
  player_ids uuid[] not null default '{}',
  topic_id text not null default 'random',
  rounds_played integer not null default 1,
  results_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists hangman_history_players_gin
  on public.hangman_match_history using gin (player_ids);

-- ===================== RLS POLİTİKALARI =====================
alter table public.hangman_rooms enable row level security;
alter table public.hangman_room_players enable row level security;
alter table public.hangman_player_boards enable row level security;
alter table public.hangman_room_secrets enable row level security;
alter table public.hangman_player_stats enable row level security;
alter table public.hangman_match_history enable row level security;

revoke all on table public.hangman_room_secrets from anon, authenticated;

create or replace function public.hangman_is_room_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.hangman_room_players rp
    where rp.room_id = p_room_id
      and rp.user_id = p_user_id
      and rp.status in ('invited', 'joined')
  );
$$;

drop policy if exists hangman_rooms_select_policy on public.hangman_rooms;
create policy hangman_rooms_select_policy on public.hangman_rooms
  for select to authenticated
  using (
    (mode = 'open' and status = 'waiting')
    or public.hangman_is_room_member(id, auth.uid())
  );

drop policy if exists hangman_players_select_policy on public.hangman_room_players;
create policy hangman_players_select_policy on public.hangman_room_players
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.hangman_is_room_member(room_id, auth.uid())
    or exists (
      select 1 from public.hangman_rooms r
      where r.id = room_id and r.mode = 'open' and r.status = 'waiting'
    )
  );

-- SADECE KENDİ TAHTANI OKUYABİLİRSİN!
drop policy if exists hangman_boards_select_self on public.hangman_player_boards;
create policy hangman_boards_select_self on public.hangman_player_boards
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists hangman_stats_select_all on public.hangman_player_stats;
create policy hangman_stats_select_all on public.hangman_player_stats
  for select to authenticated
  using (true);

drop policy if exists hangman_history_select_member on public.hangman_match_history;
create policy hangman_history_select_member on public.hangman_match_history
  for select to authenticated
  using (auth.uid() = any(player_ids));

-- ===================== YARDIMCI FONKSİYONLAR =====================
create or replace function public.hangman_generate_room_code()
returns text
language plpgsql
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_try int := 0;
begin
  loop
    v_try := v_try + 1;
    v_code := 'ASM';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.hangman_rooms where room_code = v_code) or v_try > 30;
  end loop;
  return v_code;
end;
$$;

-- Maç bitiminde istatistikleri ve geçmişi kaydet
create or replace function public.hangman_finalize_match_internal(p_room_id uuid)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.hangman_rooms;
  v_winner uuid;
  v_results jsonb;
  v_player_ids uuid[];
  v_rec record;
begin
  select * into v_room from public.hangman_rooms where id = p_room_id for update;
  if not found then
    return v_room;
  end if;

  select user_id into v_winner
  from public.hangman_room_players
  where room_id = p_room_id and status = 'joined'
  order by score desc, rounds_won desc, joined_at asc
  limit 1;

  select array_agg(user_id order by score desc, rounds_won desc)
  into v_player_ids
  from public.hangman_room_players
  where room_id = p_room_id and status in ('joined', 'left');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', t.user_id,
        'score', t.score,
        'rounds_won', t.rounds_won,
        'rank', t.rnk
      )
      order by t.rnk asc
    ),
    '[]'::jsonb
  )
  into v_results
  from (
    select
      user_id,
      score,
      rounds_won,
      row_number() over (order by score desc, rounds_won desc, joined_at asc) as rnk
    from public.hangman_room_players
    where room_id = p_room_id and status in ('joined', 'left')
  ) t;

  update public.hangman_rooms
  set
    status = 'finished',
    winner_id = v_winner,
    finished_at = clock_timestamp(),
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  insert into public.hangman_match_history (
    room_id, winner_id, player_ids, topic_id, rounds_played, results_json, played_at
  )
  values (
    p_room_id,
    v_winner,
    coalesce(v_player_ids, '{}'),
    v_room.topic_id,
    greatest(1, v_room.round_number),
    v_results,
    clock_timestamp()
  )
  on conflict (room_id) do nothing;

  for v_rec in
    select user_id, score, rounds_won
    from public.hangman_room_players
    where room_id = p_room_id and status in ('joined', 'left')
  loop
    insert into public.hangman_player_stats (
      user_id, wins, losses, rounds_won, words_solved, total_matches, total_points, current_streak, best_streak, updated_at
    )
    values (
      v_rec.user_id,
      case when v_rec.user_id = v_winner then 1 else 0 end,
      case when v_rec.user_id = v_winner then 0 else 1 end,
      v_rec.rounds_won,
      v_rec.rounds_won,
      1,
      v_rec.score,
      case when v_rec.user_id = v_winner then 1 else 0 end,
      case when v_rec.user_id = v_winner then 1 else 0 end,
      clock_timestamp()
    )
    on conflict (user_id) do update set
      wins = hangman_player_stats.wins + case when excluded.wins > 0 then 1 else 0 end,
      losses = hangman_player_stats.losses + case when excluded.losses > 0 then 1 else 0 end,
      rounds_won = hangman_player_stats.rounds_won + excluded.rounds_won,
      words_solved = hangman_player_stats.words_solved + excluded.words_solved,
      total_matches = hangman_player_stats.total_matches + 1,
      total_points = hangman_player_stats.total_points + excluded.total_points,
      current_streak = case when excluded.wins > 0 then hangman_player_stats.current_streak + 1 else 0 end,
      best_streak = greatest(
        hangman_player_stats.best_streak,
        case when excluded.wins > 0 then hangman_player_stats.current_streak + 1 else 0 end
      ),
      updated_at = clock_timestamp();
  end loop;

  return v_room;
end;
$$;

-- ===================== RPC 1: ODA OLUŞTUR =====================
create or replace function public.hangman_create_room(
  p_mode text default 'private',
  p_max_players smallint default 4,
  p_total_rounds smallint default 3,
  p_topic_id text default 'random',
  p_invite_user_ids uuid[] default '{}',
  p_conversation_id uuid default null
)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
  v_code text;
  v_seat smallint := 1;
  v_inv uuid;
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED: Oturum gerekli.';
  end if;

  if p_mode not in ('private', 'open') then
    raise exception 'INVALID_MODE: Geçersiz oda türü.';
  end if;
  if p_max_players < 2 or p_max_players > 6 then
    raise exception 'INVALID_CAPACITY: Oyuncu sayısı 2 ile 6 arasında olmalı.';
  end if;
  if p_total_rounds not in (1, 3, 5) then
    p_total_rounds := 3;
  end if;

  v_code := public.hangman_generate_room_code();

  insert into public.hangman_rooms (
    room_code, conversation_id, host_id, mode, max_players, total_rounds, topic_id, status
  )
  values (
    v_code, p_conversation_id, v_me, p_mode, p_max_players, p_total_rounds, coalesce(nullif(trim(p_topic_id), ''), 'random'), 'waiting'
  )
  returning * into v_room;

  insert into public.hangman_room_secrets (room_id, secret_word, used_words)
  values (v_room.id, '', '[]'::jsonb);

  insert into public.hangman_room_players (room_id, user_id, seat_index, status, is_ready)
  values (v_room.id, v_me, 0, 'joined', true);

  insert into public.hangman_player_boards (room_id, user_id, round_number)
  values (v_room.id, v_me, 0);

  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat < p_max_players then
        insert into public.hangman_room_players (room_id, user_id, seat_index, status, is_ready)
        values (v_room.id, v_inv, v_seat, 'invited', false)
        on conflict do nothing;
        v_seat := v_seat + 1;
      end if;
    end loop;
  end if;

  return v_room;
end;
$$;

-- ===================== RPC 2: ODAYA KATIL =====================
create or replace function public.hangman_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
  v_existing public.hangman_room_players;
  v_joined_count int;
  v_next_seat smallint;
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED: Oturum gerekli.';
  end if;

  if p_room_id is not null then
    select * into v_room from public.hangman_rooms where id = p_room_id for update;
  elsif p_room_code is not null then
    select * into v_room from public.hangman_rooms where upper(room_code) = upper(trim(p_room_code)) for update;
  end if;

  if not found then
    raise exception 'ROOM_NOT_FOUND: Adam Asmaca odası bulunamadı.';
  end if;

  select * into v_existing
  from public.hangman_room_players
  where room_id = v_room.id and user_id = v_me;

  if found and v_existing.status = 'joined' then
    update public.hangman_room_players set last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
    return v_room;
  end if;

  if v_room.status <> 'waiting' then
    raise exception 'ROOM_ALREADY_STARTED: Bu maç zaten başladı veya tamamlandı.';
  end if;

  if found and v_existing.status = 'invited' then
    update public.hangman_room_players
    set status = 'joined', is_ready = true, last_seen_at = clock_timestamp()
    where room_id = v_room.id and user_id = v_me;
  else
    select count(*) into v_joined_count
    from public.hangman_room_players
    where room_id = v_room.id and status = 'joined';

    if v_joined_count >= v_room.max_players then
      raise exception 'ROOM_FULL: Oda kapasitesi dolu.';
    end if;

    select s into v_next_seat
    from generate_series(0, v_room.max_players - 1) as s
    where not exists (
      select 1 from public.hangman_room_players
      where room_id = v_room.id and seat_index = s
    )
    order by s asc
    limit 1;

    if v_next_seat is null then
      -- Süresi geçmiş davet koltuğunu devral
      select seat_index into v_next_seat
      from public.hangman_room_players
      where room_id = v_room.id and status = 'invited'
      limit 1;
      if v_next_seat is not null then
        delete from public.hangman_room_players
        where room_id = v_room.id and seat_index = v_next_seat and status = 'invited';
      end if;
    end if;

    if v_next_seat is null then
      raise exception 'ROOM_FULL: Boş koltuk bulunamadı.';
    end if;

    insert into public.hangman_room_players (room_id, user_id, seat_index, status, is_ready)
    values (v_room.id, v_me, v_next_seat, 'joined', true)
    on conflict (room_id, user_id) do update
      set status = 'joined', is_ready = true, last_seen_at = clock_timestamp();
  end if;

  insert into public.hangman_player_boards (room_id, user_id, round_number)
  values (v_room.id, v_me, v_room.round_number)
  on conflict (room_id, user_id) do nothing;

  update public.hangman_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = v_room.id
  returning * into v_room;

  return v_room;
end;
$$;

-- ===================== RPC 3: DAVETİ REDDET & HAZIR DURUMU =====================
create or replace function public.hangman_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then return; end if;
  delete from public.hangman_room_players
  where room_id = p_room_id and user_id = v_me and status = 'invited';
  update public.hangman_rooms set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id;
end;
$$;

create or replace function public.hangman_set_ready(p_room_id uuid, p_ready boolean)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED: Oturum gerekli.';
  end if;
  update public.hangman_room_players
  set is_ready = p_ready, last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = v_me and status = 'joined';

  update public.hangman_rooms
  set version = version + 1, updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;
  return v_room;
end;
$$;

-- ===================== RPC 4: YENİ TUR BAŞLAT (GİZLİ KELİMEYİ MÜHÜRLE) =====================
create or replace function public.hangman_start_round(
  p_room_id uuid,
  p_active_topic_id text,
  p_secret_word text
)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
  v_word text;
  v_len int;
  v_letter_cnt int := 0;
  v_spaces jsonb := '[]'::jsonb;
  v_mask jsonb := '[]'::jsonb;
  v_ch text;
  v_joined_cnt int;
  v_next_round int;
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED: Oturum gerekli.';
  end if;

  select * into v_room from public.hangman_rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND: Oda bulunamadı.';
  end if;

  if v_room.host_id <> v_me then
    raise exception 'ONLY_HOST: Yeni turu yalnızca oda kurucusu başlatabilir.';
  end if;

  if v_room.status not in ('waiting', 'round_over') then
    raise exception 'INVALID_STATE: Şu an yeni tur başlatılamaz.';
  end if;

  select count(*) into v_joined_cnt
  from public.hangman_room_players
  where room_id = p_room_id and status = 'joined';

  if v_joined_cnt < 2 then
    raise exception 'NEED_PLAYERS: Yarışın başlaması için en az 2 oyuncu gerekli.';
  end if;

  v_word := trim(regexp_replace(coalesce(p_secret_word, ''), '\s+', ' ', 'g'));
  v_len := char_length(v_word);
  if v_len < 3 or v_len > 28 then
    raise exception 'INVALID_WORD: Geçersiz kelime uzunluğu.';
  end if;

  for i in 1..v_len loop
    v_ch := substr(v_word, i, 1);
    if v_ch = ' ' then
      v_spaces := v_spaces || to_jsonb(i - 1);
      v_mask := v_mask || to_jsonb(' '::text);
    else
      v_letter_cnt := v_letter_cnt + 1;
      v_mask := v_mask || to_jsonb('_'::text);
    end if;
  end loop;

  v_next_round := v_room.round_number + 1;

  -- Gizli kelimeyi SADECE gizli tabloya yaz
  update public.hangman_room_secrets
  set
    secret_word = v_word,
    used_words = used_words || to_jsonb(v_word),
    updated_at = clock_timestamp()
  where room_id = p_room_id;

  -- Tüm katılımcıların 5 kalp hakkını ve bağımsız tahtasını sıfırla
  update public.hangman_room_players
  set
    hearts_left = 5,
    mistakes = 0,
    revealed_count = 0,
    solved = false,
    eliminated = false,
    finished_at = null
  where room_id = p_room_id and status = 'joined';

  insert into public.hangman_player_boards (
    room_id, user_id, round_number, masked_chars, guessed_letters, correct_letters, wrong_letters,
    mistakes, hearts_left, hints_used, revealed_count, solved, eliminated, updated_at
  )
  select
    p_room_id, rp.user_id, v_next_round, v_mask, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    0, 5, 0, 0, false, false, clock_timestamp()
  from public.hangman_room_players rp
  where rp.room_id = p_room_id and rp.status = 'joined'
  on conflict (room_id, user_id) do update set
    round_number = excluded.round_number,
    masked_chars = excluded.masked_chars,
    guessed_letters = '[]'::jsonb,
    correct_letters = '[]'::jsonb,
    wrong_letters = '[]'::jsonb,
    mistakes = 0,
    hearts_left = 5,
    hints_used = 0,
    revealed_count = 0,
    solved = false,
    eliminated = false,
    updated_at = clock_timestamp();

  update public.hangman_rooms
  set
    status = 'playing',
    active_topic_id = coalesce(nullif(trim(p_active_topic_id), ''), 'hayvanlar'),
    round_number = v_next_round,
    word_length = v_len,
    word_letter_count = v_letter_cnt,
    word_space_indices = v_spaces,
    revealed_word_after_round = null,
    round_winner_id = null,
    round_deadline_at = clock_timestamp() + interval '90 seconds',
    started_at = coalesce(started_at, clock_timestamp()),
    last_action_summary = format('%s. Tur başladı! Herkes kendi tahtasında yarışıyor.', v_next_round),
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- ===================== RPC 5: BAĞIMSIZ HARF TAHMİNİ / İPUCU =====================
create or replace function public.hangman_guess_letter(
  p_room_id uuid,
  p_letter text default null,
  p_use_hint boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
  v_secret text;
  v_board public.hangman_player_boards;
  v_letter text;
  v_word_len int;
  v_ch text;
  v_occ int := 0;
  v_new_mask jsonb := '[]'::jsonb;
  v_guessed jsonb;
  v_correct jsonb;
  v_wrong jsonb;
  v_mistakes smallint;
  v_hearts smallint;
  v_hints smallint;
  v_revealed smallint;
  v_solved boolean;
  v_eliminated boolean;
  v_all_eliminated boolean := false;
  v_elapsed numeric;
  v_pts int;
  v_unrevealed text[] := '{}';
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED: Oturum gerekli.';
  end if;

  select * into v_room from public.hangman_rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND: Oda bulunamadı.';
  end if;
  if v_room.status <> 'playing' then
    raise exception 'ROUND_NOT_ACTIVE: Aktif bir tur yok.';
  end if;

  select secret_word into v_secret from public.hangman_room_secrets where room_id = p_room_id;
  if v_secret is null or char_length(v_secret) = 0 then
    raise exception 'SECRET_MISSING: Tur kelimesi bulunamadı.';
  end if;

  select * into v_board
  from public.hangman_player_boards
  where room_id = p_room_id and user_id = v_me
  for update;

  if not found then
    raise exception 'NOT_IN_ROUND: Bu turda aktif oyuncu değilsin.';
  end if;
  if v_board.eliminated then
    raise exception 'ELIMINATED: 5 kalp hakkın bitti, bu turda elendin.';
  end if;
  if v_board.solved then
    raise exception 'ALREADY_SOLVED: Kelimeyi zaten çözdün.';
  end if;

  v_word_len := char_length(v_secret);
  v_hints := v_board.hints_used;

  if p_use_hint then
    if v_hints >= 2 then
      raise exception 'HINT_LIMIT: Her turda en fazla 2 ipucu kullanabilirsin.';
    end if;
    for i in 1..v_word_len loop
      v_ch := substr(v_secret, i, 1);
      if v_ch <> ' '
         and not (v_board.correct_letters ? v_ch)
         and not (v_ch = any(v_unrevealed)) then
        v_unrevealed := array_append(v_unrevealed, v_ch);
      end if;
    end loop;
    if coalesce(array_length(v_unrevealed, 1), 0) = 0 then
      raise exception 'NO_HINT_LEFT: Açılacak harf kalmadı.';
    end if;
    v_letter := v_unrevealed[1 + floor(random() * array_length(v_unrevealed, 1))::int];
    v_hints := v_hints + 1;
  else
    v_letter := substr(trim(coalesce(p_letter, '')), 1, 1);
    if v_letter = '' then
      raise exception 'INVALID_LETTER: Geçerli bir harf seç.';
    end if;
    if v_board.guessed_letters ? v_letter then
      raise exception 'ALREADY_GUESSED: Bu harfi zaten denedin.';
    end if;
  end if;

  -- Yalnızca v_me oyuncusunun tahtası üzerinde maskeyi güncelle
  v_guessed := v_board.guessed_letters || to_jsonb(v_letter);
  v_correct := v_board.correct_letters;
  v_wrong := v_board.wrong_letters;

  for i in 1..v_word_len loop
    v_ch := substr(v_secret, i, 1);
    if v_ch = v_letter then
      v_occ := v_occ + 1;
    end if;
  end loop;

  if v_occ > 0 then
    if not (v_correct ? v_letter) then
      v_correct := v_correct || to_jsonb(v_letter);
    end if;
    v_mistakes := v_board.mistakes;
    v_hearts := v_board.hearts_left;
  else
    v_wrong := v_wrong || to_jsonb(v_letter);
    v_mistakes := least(5, v_board.mistakes + 1);
    v_hearts := greatest(0, 5 - v_mistakes);
  end if;

  v_revealed := 0;
  for i in 1..v_word_len loop
    v_ch := substr(v_secret, i, 1);
    if v_ch = ' ' then
      v_new_mask := v_new_mask || to_jsonb(' '::text);
    elsif v_correct ? v_ch then
      v_new_mask := v_new_mask || to_jsonb(v_ch);
      v_revealed := v_revealed + 1;
    else
      v_new_mask := v_new_mask || to_jsonb('_'::text);
    end if;
  end loop;

  v_solved := (v_revealed >= v_room.word_letter_count);
  v_eliminated := (not v_solved and v_hearts <= 0);

  update public.hangman_player_boards
  set
    masked_chars = v_new_mask,
    guessed_letters = v_guessed,
    correct_letters = v_correct,
    wrong_letters = v_wrong,
    mistakes = v_mistakes,
    hearts_left = v_hearts,
    hints_used = v_hints,
    revealed_count = v_revealed,
    solved = v_solved,
    eliminated = v_eliminated,
    updated_at = clock_timestamp()
  where room_id = p_room_id and user_id = v_me
  returning * into v_board;

  update public.hangman_room_players
  set
    hearts_left = v_hearts,
    mistakes = v_mistakes,
    revealed_count = v_revealed,
    solved = v_solved,
    eliminated = v_eliminated,
    finished_at = case when v_solved or v_eliminated then clock_timestamp() else finished_at end,
    last_seen_at = clock_timestamp()
  where room_id = p_room_id and user_id = v_me;

  -- İLK BİTİREN KAZANIR!
  if v_solved then
    v_elapsed := greatest(0, extract(epoch from (clock_timestamp() - (v_room.round_deadline_at - interval '90 seconds'))));
    v_pts := greatest(80, 100 + v_hearts * 25 + greatest(0, least(60, round(60 - v_elapsed * 0.75)::int)) - v_hints * 15);

    update public.hangman_room_players
    set score = score + v_pts, rounds_won = rounds_won + 1
    where room_id = p_room_id and user_id = v_me;

    -- Diğer oyunculara açtıkları harf başına +5 teselli/ilerleme puanı
    update public.hangman_room_players
    set score = score + (revealed_count * 5)
    where room_id = p_room_id and status = 'joined' and user_id <> v_me;

    update public.hangman_rooms
    set
      status = case when round_number >= total_rounds then 'finished' else 'round_over' end,
      round_winner_id = v_me,
      revealed_word_after_round = v_secret,
      last_action_summary = format('Kelime ilk çözüldü! +%s puan kazanıldı.', v_pts),
      version = version + 1,
      updated_at = clock_timestamp()
    where id = p_room_id
    returning * into v_room;

    if v_room.status = 'finished' then
      v_room := public.hangman_finalize_match_internal(p_room_id);
    end if;
  else
    select not exists (
      select 1 from public.hangman_room_players
      where room_id = p_room_id and status = 'joined' and eliminated = false
    ) into v_all_eliminated;

    if v_all_eliminated then
      update public.hangman_room_players
      set score = score + (revealed_count * 5)
      where room_id = p_room_id and status = 'joined';

      update public.hangman_rooms
      set
        status = case when round_number >= total_rounds then 'finished' else 'round_over' end,
        round_winner_id = null,
        revealed_word_after_round = v_secret,
        last_action_summary = 'Herkesin 5 kalp hakkı tükendi! Kelime açıldı.',
        version = version + 1,
        updated_at = clock_timestamp()
      where id = p_room_id
      returning * into v_room;

      if v_room.status = 'finished' then
        v_room := public.hangman_finalize_match_internal(p_room_id);
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'letter', v_letter,
    'is_hit', (v_occ > 0),
    'occurrences', v_occ,
    'board', to_jsonb(v_board),
    'room', to_jsonb(v_room)
  );
end;
$$;

-- ===================== RPC 6: SÜRE DOLDU / AYRIL / HEARTBEAT / AÇIK ODALAR =====================
create or replace function public.hangman_claim_timeout(p_room_id uuid)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.hangman_rooms;
  v_secret text;
begin
  select * into v_room from public.hangman_rooms where id = p_room_id for update;
  if not found or v_room.status <> 'playing' then
    return v_room;
  end if;
  if v_room.round_deadline_at is null or clock_timestamp() < v_room.round_deadline_at then
    return v_room;
  end if;

  select secret_word into v_secret from public.hangman_room_secrets where room_id = p_room_id;

  update public.hangman_room_players
  set score = score + (revealed_count * 5)
  where room_id = p_room_id and status = 'joined';

  update public.hangman_rooms
  set
    status = case when round_number >= total_rounds then 'finished' else 'round_over' end,
    round_winner_id = null,
    revealed_word_after_round = v_secret,
    last_action_summary = 'Tur süresi doldu! Doğru kelime açıldı.',
    version = version + 1,
    updated_at = clock_timestamp()
  where id = p_room_id
  returning * into v_room;

  if v_room.status = 'finished' then
    v_room := public.hangman_finalize_match_internal(p_room_id);
  end if;

  return v_room;
end;
$$;

create or replace function public.hangman_leave_room(p_room_id uuid)
returns public.hangman_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.hangman_rooms;
  v_remaining int;
  v_next_host uuid;
begin
  if v_me is null then
    raise exception 'UNAUTHORIZED';
  end if;
  select * into v_room from public.hangman_rooms where id = p_room_id for update;
  if not found then return v_room; end if;

  update public.hangman_room_players
  set status = 'left', eliminated = true
  where room_id = p_room_id and user_id = v_me;

  select count(*) into v_remaining
  from public.hangman_room_players
  where room_id = p_room_id and status = 'joined';

  if v_remaining = 0 then
    update public.hangman_rooms
    set status = case when status = 'waiting' then 'cancelled' else 'finished' end,
        finished_at = clock_timestamp(),
        version = version + 1,
        updated_at = clock_timestamp()
    where id = p_room_id
    returning * into v_room;
  else
    if v_room.host_id = v_me then
      select user_id into v_next_host
      from public.hangman_room_players
      where room_id = p_room_id and status = 'joined'
      order by seat_index asc
      limit 1;
      update public.hangman_rooms set host_id = v_next_host where id = p_room_id;
    end if;

    if v_room.status = 'playing' and v_remaining = 1 then
      v_room := public.hangman_finalize_match_internal(p_room_id);
    else
      update public.hangman_rooms
      set version = version + 1, updated_at = clock_timestamp()
      where id = p_room_id
      returning * into v_room;
    end if;
  end if;

  return v_room;
end;
$$;

create or replace function public.hangman_heartbeat(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is not null then
    update public.hangman_room_players
    set last_seen_at = clock_timestamp()
    where room_id = p_room_id and user_id = v_me and status = 'joined';
  end if;
  return clock_timestamp();
end;
$$;

create or replace function public.hangman_list_open_rooms(p_limit int default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  topic_id text,
  max_players smallint,
  total_rounds smallint,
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
    r.topic_id,
    r.max_players,
    r.total_rounds,
    count(rp.user_id) filter (where rp.status = 'joined') as player_count,
    r.created_at
  from public.hangman_rooms r
  left join public.hangman_room_players rp on rp.room_id = r.id
  where r.mode = 'open'
    and r.status = 'waiting'
    and r.created_at > clock_timestamp() - interval '3 hours'
  group by r.id
  having count(rp.user_id) filter (where rp.status = 'joined') < r.max_players
  order by r.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 30));
$$;

-- Realtime yayınına ekle
do $$
begin
  begin
    alter publication supabase_realtime add table public.hangman_rooms;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.hangman_room_players;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.hangman_player_boards;
  exception when duplicate_object then null;
  end;
end $$;
