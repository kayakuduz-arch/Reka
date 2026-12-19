-- ============================================================================
-- REKA ÇEVRİM İÇİ KLASİK UNO (2–6 OYUNCU + SUNUCU DOĞRULAMALI 108 KART)
-- MIGRATION 067
-- ============================================================================
-- Mevcut Reka tablolarına, mesajlara, gönderilere, bilardoya, satranca, tavlaya
-- veya mevcut RLS politikalarına HİÇBİR değişiklik yapmaz. Tamamen eklemelidir.
--
-- GÜVENLİK & GİZLİLİK MİMARİSİ (Ek Edge Function gerektirmeden tam gizlilik):
--   1) `public.uno_room_secrets`: Gizli çekme destesi, atılan kart yığını ve
--      Dört Kart Çek yasallık bayrağını (was_illegal) saklar. RLS etkin, tüm
--      anon/authenticated yetkileri REVOKE edilmiştir — istemci ASLA okuyamaz.
--   2) `public.uno_player_hands`: Her oyuncunun elini ayrı satırda tutar.
--      RLS politikası `user_id = auth.uid()` olduğu için hiçbir oyuncu rakibin
--      kartlarını sorgulayamaz veya Realtime üzerinden göremez.
--   3) `public.uno_rooms` & `public.uno_room_players`: Yalnızca o odanın
--      üyelerinin görebildiği kamusal oda durumu (üst kart, deste sayısı,
--      oyuncu kart adetleri, puanlar, sıra ve aktif renk).
--   4) Tüm oyun hamleleri (kart dağıtma, karıştırma, kart oynama, çekme, pas,
--      renk seçimi, +4 itirazı, UNO söyleme/yakalama, puanlama, tur geçişi,
--      zaman aşımı) `SECURITY DEFINER` RPC fonksiyonlarıyla `FOR UPDATE` satır
--      kilidi, `version` çakışma kontrolü ve `client_action_id` tekilliği ile
--      atomik olarak doğrulanır.
-- ============================================================================

-- 1) UNO OYUN ODALARI (Üyelere açık kamusal durum — gizli deste/el içermez)
create table if not exists public.uno_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'private' check (mode in ('private', 'open')),
  max_players smallint not null default 6 check (max_players between 2 and 6),
  -- target_score: 500 = 500 puana ilk ulaşan kazanır, 0 = Tek Tur
  target_score integer not null default 500 check (target_score in (0, 500)),
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'round_over', 'finished', 'cancelled')),
  version integer not null default 1 check (version >= 1),
  round_number integer not null default 1 check (round_number >= 1),
  direction smallint not null default 1 check (direction in (1, -1)),
  current_turn_user_id uuid references public.profiles(id) on delete set null,
  turn_phase text not null default 'play'
    check (turn_phase in ('play', 'drawn_playable', 'wild4_challenge', 'round_over', 'finished')),
  active_color text check (active_color is null or active_color in ('red', 'yellow', 'green', 'blue')),
  top_discard_card jsonb,
  draw_pile_count integer not null default 0 check (draw_pile_count >= 0),
  discard_pile_count integer not null default 0 check (discard_pile_count >= 0),
  -- pending_wild4 yalnızca kamusal bilgi taşır (was_illegal gizli tabloda tutulur!)
  pending_wild4 jsonb,
  uno_vulnerable_user_id uuid references public.profiles(id) on delete set null,
  round_winner_id uuid references public.profiles(id) on delete set null,
  round_points_awarded integer not null default 0 check (round_points_awarded >= 0),
  winner_id uuid references public.profiles(id) on delete set null,
  last_action_summary text,
  last_action_json jsonb,
  turn_deadline_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index if not exists uno_rooms_open_waiting_idx
  on public.uno_rooms (mode, status, updated_at desc)
  where mode = 'open' and status = 'waiting';

-- 2) ODA OYUNCULARI (Koltuk sırası, kart sayısı, puan, hazır & bağlantı durumu)
create table if not exists public.uno_room_players (
  room_id uuid not null references public.uno_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 5),
  status text not null default 'joined'
    check (status in ('invited', 'joined', 'left')),
  is_ready boolean not null default false,
  card_count smallint not null default 0 check (card_count >= 0),
  score integer not null default 0 check (score >= 0),
  called_uno boolean not null default false,
  last_seen_at timestamptz not null default clock_timestamp(),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, seat_index)
);

create index if not exists uno_room_players_user_idx
  on public.uno_room_players (user_id, status, joined_at desc);

-- 3) OYUNCU ELLERİ (KESİNLİKLE YALNIZCA KENDİ ELİNİ OKUYABİLİR!)
create table if not exists public.uno_player_hands (
  room_id uuid not null references public.uno_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  cards jsonb not null default '[]'::jsonb,
  drawn_card_id text,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);

-- 4) SUNUCU-ÖZEL GİZLİ DESTE & İTİRAZ SIRRI (İSTEMCİ ERİŞİMİ TAMAMEN KAPALI)
create table if not exists public.uno_room_secrets (
  room_id uuid primary key references public.uno_rooms(id) on delete cascade,
  draw_pile jsonb not null default '[]'::jsonb,
  discard_pile jsonb not null default '[]'::jsonb,
  pending_wild4_was_illegal boolean,
  updated_at timestamptz not null default clock_timestamp()
);

-- 5) OLAY & HAMLE KAYDI (Çift İstek Koruması + Yeniden Bağlanma Geçmişi)
create table if not exists public.uno_events (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.uno_rooms(id) on delete cascade,
  seq integer not null check (seq >= 1),
  actor_id uuid references public.profiles(id) on delete set null,
  client_action_id text,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  constraint uno_events_unique_seq unique (room_id, seq)
);

create unique index if not exists uno_events_unique_action_idx
  on public.uno_events (room_id, client_action_id)
  where client_action_id is not null;

create index if not exists uno_events_room_seq_idx
  on public.uno_events (room_id, seq desc);

-- 6) MAÇ GEÇMİŞİ VE PROFİL İSTATİSTİKLERİ
create table if not exists public.uno_match_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.uno_rooms(id) on delete cascade,
  player_ids uuid[] not null,
  winner_id uuid references public.profiles(id) on delete set null,
  target_score integer not null default 500,
  rounds_played integer not null default 1,
  results_json jsonb not null default '[]'::jsonb,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  played_at timestamptz not null default clock_timestamp()
);

create index if not exists uno_match_history_players_idx
  on public.uno_match_history using gin (player_ids);

create table if not exists public.uno_player_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  rounds_won integer not null default 0 check (rounds_won >= 0),
  total_points integer not null default 0 check (total_points >= 0),
  total_matches integer not null default 0 check (total_matches >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default clock_timestamp()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — TABLO BAZLI ODA ÜYELİĞİ & EL GİZLİLİĞİ
-- ============================================================================
create or replace function public._uno_is_room_member(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.uno_room_players
    where room_id = p_room_id
      and user_id = p_user_id
  );
$$;

alter table public.uno_rooms enable row level security;
alter table public.uno_room_players enable row level security;
alter table public.uno_player_hands enable row level security;
alter table public.uno_room_secrets enable row level security;
alter table public.uno_events enable row level security;
alter table public.uno_match_history enable row level security;
alter table public.uno_player_stats enable row level security;

-- Gizli tablo istemcilere tamamen kapalı
revoke all on public.uno_room_secrets from anon, authenticated;

drop policy if exists "uno_rooms_member_select" on public.uno_rooms;
create policy "uno_rooms_member_select"
  on public.uno_rooms for select to authenticated
  using (public._uno_is_room_member(id, auth.uid()));

drop policy if exists "uno_room_players_member_select" on public.uno_room_players;
create policy "uno_room_players_member_select"
  on public.uno_room_players for select to authenticated
  using (public._uno_is_room_member(room_id, auth.uid()));

drop policy if exists "uno_player_hands_owner_select" on public.uno_player_hands;
create policy "uno_player_hands_owner_select"
  on public.uno_player_hands for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "uno_events_member_select" on public.uno_events;
create policy "uno_events_member_select"
  on public.uno_events for select to authenticated
  using (public._uno_is_room_member(room_id, auth.uid()));

drop policy if exists "uno_history_member_select" on public.uno_match_history;
create policy "uno_history_member_select"
  on public.uno_match_history for select to authenticated
  using (auth.uid() = any(player_ids));

drop policy if exists "uno_stats_public_select" on public.uno_player_stats;
create policy "uno_stats_public_select"
  on public.uno_player_stats for select to authenticated
  using (true);

-- ============================================================================
-- YARDIMCI FONKSİYONLAR: CSPRNG KARIŞTIRMA, 108 KARTLIK DESTE, PUANLAMA, SIRA
-- ============================================================================

-- CSPRNG yansız rastgele tamsayı [0, p_bound - 1]
create or replace function public._uno_rand_int(p_bound integer)
returns integer
language plpgsql
volatile
as $$
declare
  v_hex text;
  v_num bigint;
  v_limit bigint;
begin
  if p_bound <= 1 then return 0; end if;
  v_limit := (2147483647 / p_bound) * p_bound;
  loop
    v_hex := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_num := (('x' || v_hex)::bit(32)::bigint & 2147483647);
    if v_num < v_limit then
      return (v_num % p_bound)::integer;
    end if;
  end loop;
end;
$$;

-- Benzersiz 6 karakterlik UNO oda kodu
create or replace function public._uno_generate_room_code()
returns text
language plpgsql
volatile
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alphabet, public._uno_rand_int(length(v_alphabet)) + 1, 1);
    end loop;
    if not exists (select 1 from public.uno_rooms where room_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

-- Jsonb dizisini Fisher-Yates (CSPRNG) ile karıştır
create or replace function public._uno_shuffle_cards(p_cards jsonb)
returns jsonb
language plpgsql
volatile
as $$
declare
  v_arr jsonb[];
  v_n integer;
  v_i integer;
  v_j integer;
  v_tmp jsonb;
begin
  select coalesce(array_agg(elem), '{}'::jsonb[])
  into v_arr
  from jsonb_array_elements(coalesce(p_cards, '[]'::jsonb)) as elem;

  v_n := coalesce(array_length(v_arr, 1), 0);
  if v_n <= 1 then
    return coalesce(to_jsonb(v_arr), '[]'::jsonb);
  end if;

  for v_i in reverse v_n..2 loop
    v_j := public._uno_rand_int(v_i) + 1;
    v_tmp := v_arr[v_i];
    v_arr[v_i] := v_arr[v_j];
    v_arr[v_j] := v_tmp;
  end loop;

  return to_jsonb(v_arr);
end;
$$;

-- Klasik 108 kartlık UNO destesini oluşturur ve karıştırır
create or replace function public._uno_build_shuffled_deck()
returns jsonb
language plpgsql
volatile
as $$
declare
  v_colors text[] := array['red', 'yellow', 'green', 'blue'];
  v_c text;
  v_n integer;
  v_k integer;
  v_arr jsonb[] := '{}'::jsonb[];
begin
  foreach v_c in array v_colors loop
    -- 1 adet 0 kartı
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-0-a', 'color', v_c, 'kind', 'number', 'value', 0));
    -- 1..9 arası her sayıdan 2 adet
    for v_n in 1..9 loop
      v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-' || v_n || '-a', 'color', v_c, 'kind', 'number', 'value', v_n));
      v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-' || v_n || '-b', 'color', v_c, 'kind', 'number', 'value', v_n));
    end loop;
    -- Pas, Yön Değiştir, 2 Kart Çek (her birinden 2 adet)
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-skip-a', 'color', v_c, 'kind', 'skip', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-skip-b', 'color', v_c, 'kind', 'skip', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-reverse-a', 'color', v_c, 'kind', 'reverse', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-reverse-b', 'color', v_c, 'kind', 'reverse', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-draw2-a', 'color', v_c, 'kind', 'draw2', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', v_c || '-draw2-b', 'color', v_c, 'kind', 'draw2', 'value', null));
  end loop;

  -- 4 Renk Değiştir + 4 Dört Kart Çek jokeri
  for v_k in 1..4 loop
    v_arr := array_append(v_arr, jsonb_build_object('id', 'wild-' || v_k, 'color', 'wild', 'kind', 'wild', 'value', null));
    v_arr := array_append(v_arr, jsonb_build_object('id', 'wild4-' || v_k, 'color', 'wild', 'kind', 'wild4', 'value', null));
  end loop;

  return public._uno_shuffle_cards(to_jsonb(v_arr));
end;
$$;

-- Kart oynanabilirlik kontrolü (Renk, Sayı, Sembol veya Joker)
create or replace function public._uno_is_card_playable(
  p_card jsonb,
  p_top_card jsonb,
  p_active_color text
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_kind text := p_card->>'kind';
  v_color text := p_card->>'color';
  v_top_kind text := p_top_card->>'kind';
begin
  if p_card is null then return false; end if;
  if v_kind in ('wild', 'wild4') then return true; end if;
  if v_color = p_active_color then return true; end if;
  if v_kind = 'number' and v_top_kind = 'number'
    and (p_card->>'value')::integer = (p_top_card->>'value')::integer then
    return true;
  end if;
  if v_kind <> 'number' and v_kind = v_top_kind then
    return true;
  end if;
  return false;
end;
$$;

-- Kart puan değeri: Sayı=yüz değeri, Aksiyon=20, Joker=50
create or replace function public._uno_card_points(p_card jsonb)
returns integer
language sql
immutable
as $$
  select case
    when p_card->>'kind' = 'number' then coalesce((p_card->>'value')::integer, 0)
    when p_card->>'kind' in ('skip', 'reverse', 'draw2') then 20
    when p_card->>'kind' in ('wild', 'wild4') then 50
    else 0
  end;
$$;

create or replace function public._uno_hand_points(p_cards jsonb)
returns integer
language sql
immutable
as $$
  select coalesce(sum(public._uno_card_points(elem)), 0)::integer
  from jsonb_array_elements(coalesce(p_cards, '[]'::jsonb)) as elem;
$$;

create or replace function public._uno_color_tr(p_color text)
returns text
language sql
immutable
as $$
  select case p_color
    when 'red' then 'Kırmızı'
    when 'yellow' then 'Sarı'
    when 'green' then 'Yeşil'
    when 'blue' then 'Mavi'
    else 'Joker'
  end;
$$;

create or replace function public._uno_card_label_tr(p_card jsonb)
returns text
language sql
immutable
as $$
  select case p_card->>'kind'
    when 'number' then public._uno_color_tr(p_card->>'color') || ' ' || coalesce(p_card->>'value', '0')
    when 'skip' then public._uno_color_tr(p_card->>'color') || ' Pas'
    when 'reverse' then public._uno_color_tr(p_card->>'color') || ' Yön Değiştir'
    when 'draw2' then public._uno_color_tr(p_card->>'color') || ' +2 Çek'
    when 'wild' then 'Renk Değiştir'
    when 'wild4' then 'Dört Kart Çek (+4)'
    else 'Kart'
  end;
$$;

-- Olay kaydı ekleyici
create or replace function public._uno_append_event(
  p_room_id uuid,
  p_actor_id uuid,
  p_event_type text,
  p_payload jsonb default '{}'::jsonb,
  p_client_action_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq integer;
begin
  select coalesce(max(seq), 0) + 1 into v_seq
  from public.uno_events
  where room_id = p_room_id;

  insert into public.uno_events (
    room_id, seq, actor_id, client_action_id, event_type, payload, created_at
  )
  values (
    p_room_id, v_seq, p_actor_id, nullif(btrim(coalesce(p_client_action_id, '')), ''),
    p_event_type, coalesce(p_payload, '{}'::jsonb), clock_timestamp()
  );
end;
$$;

-- Aktif (status = 'joined') oyuncular arasında yöne göre N adım sonraki oyuncuyu bulur
create or replace function public._uno_next_player_id(
  p_room_id uuid,
  p_from_user_id uuid,
  p_direction smallint,
  p_steps integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_n integer;
  v_idx integer := 1;
  v_i integer;
  v_target integer;
begin
  select array_agg(user_id order by seat_index asc)
  into v_ids
  from public.uno_room_players
  where room_id = p_room_id
    and status = 'joined';

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then return null; end if;

  for v_i in 1..v_n loop
    if v_ids[v_i] = p_from_user_id then
      v_idx := v_i;
      exit;
    end if;
  end loop;

  -- 1-tabanlı modulo aritmetiği
  v_target := (((v_idx - 1) + (p_direction * p_steps)) % v_n + v_n) % v_n + 1;
  return v_ids[v_target];
end;
$$;

-- Çekme destesinden N kart çeker (deste biterse en üst atılmış kartı koruyup kalanları karıştırır!)
create or replace function public._uno_draw_cards_for_player(
  p_room_id uuid,
  p_user_id uuid,
  p_count integer
)
returns table (
  drawn_cards jsonb,
  new_hand_count integer,
  draw_pile_remaining integer,
  discard_pile_remaining integer,
  did_reshuffle boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sec public.uno_room_secrets;
  v_draw jsonb[];
  v_disc jsonb[];
  v_hand jsonb;
  v_taken jsonb[] := '{}'::jsonb[];
  v_top jsonb;
  v_rest jsonb[];
  v_reshuffled boolean := false;
  v_i integer;
  v_card jsonb;
  v_dlen integer;
  v_disclen integer;
begin
  select * into v_sec from public.uno_room_secrets where room_id = p_room_id for update;
  select cards into v_hand from public.uno_player_hands where room_id = p_room_id and user_id = p_user_id for update;
  if v_hand is null then v_hand := '[]'::jsonb; end if;

  select coalesce(array_agg(e), '{}'::jsonb[]) into v_draw from jsonb_array_elements(v_sec.draw_pile) e;
  select coalesce(array_agg(e), '{}'::jsonb[]) into v_disc from jsonb_array_elements(v_sec.discard_pile) e;

  for v_i in 1..greatest(0, p_count) loop
    v_dlen := coalesce(array_length(v_draw, 1), 0);
    if v_dlen = 0 then
      v_disclen := coalesce(array_length(v_disc, 1), 0);
      if v_disclen > 1 then
        v_top := v_disc[v_disclen];
        v_rest := v_disc[1:(v_disclen - 1)];
        select coalesce(array_agg(e), '{}'::jsonb[])
        into v_draw
        from jsonb_array_elements(public._uno_shuffle_cards(to_jsonb(v_rest))) e;
        v_disc := array[v_top];
        v_reshuffled := true;
        v_dlen := coalesce(array_length(v_draw, 1), 0);
      end if;
    end if;

    if v_dlen = 0 then
      exit; -- Tüm kartlar ellerdeyse güvenli dur
    end if;

    v_card := v_draw[v_dlen];
    if v_dlen = 1 then
      v_draw := '{}'::jsonb[];
    else
      v_draw := v_draw[1:(v_dlen - 1)];
    end if;

    v_taken := array_append(v_taken, v_card);
    v_hand := v_hand || jsonb_build_array(v_card);
  end loop;

  update public.uno_room_secrets
  set
    draw_pile = coalesce(to_jsonb(v_draw), '[]'::jsonb),
    discard_pile = coalesce(to_jsonb(v_disc), '[]'::jsonb),
    updated_at = clock_timestamp()
  where room_id = p_room_id;

  update public.uno_player_hands
  set cards = v_hand, updated_at = clock_timestamp()
  where room_id = p_room_id and user_id = p_user_id;

  update public.uno_room_players
  set
    card_count = jsonb_array_length(v_hand)::smallint,
    called_uno = case when jsonb_array_length(v_hand) > 1 then false else called_uno end
  where room_id = p_room_id and user_id = p_user_id;

  if v_reshuffled then
    perform public._uno_append_event(
      p_room_id, p_user_id, 'deck_reshuffled',
      jsonb_build_object('new_draw_count', coalesce(array_length(v_draw, 1), 0))
    );
  end if;

  return query select
    coalesce(to_jsonb(v_taken), '[]'::jsonb),
    jsonb_array_length(v_hand),
    coalesce(array_length(v_draw, 1), 0),
    coalesce(array_length(v_disc, 1), 0),
    v_reshuffled;
end;
$$;

-- Tur bitişi: Rakiplerin ellerindeki puanları topla, 500 veya Tek Tur kontrolü yap!
create or replace function public._uno_finalize_round_internal(
  p_room_id uuid,
  p_round_winner_id uuid,
  p_reason text default 'empty_hand'
)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.uno_rooms;
  v_now timestamptz := clock_timestamp();
  v_pts integer := 0;
  v_winner_score integer := 0;
  v_is_match_over boolean := false;
  v_player_ids uuid[];
  v_results jsonb;
  v_dur integer;
  v_p record;
begin
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found or v_room.status in ('finished', 'cancelled') then
    return v_room;
  end if;

  -- Diğer tüm oyuncuların ellerindeki kart puanlarını topla (sayı=değer, aksiyon=20, joker=50)
  select coalesce(sum(public._uno_hand_points(h.cards)), 0)::integer
  into v_pts
  from public.uno_player_hands h
  join public.uno_room_players p on p.room_id = h.room_id and p.user_id = h.user_id
  where h.room_id = p_room_id
    and h.user_id <> p_round_winner_id
    and p.status = 'joined';

  update public.uno_room_players
  set score = score + v_pts
  where room_id = p_room_id and user_id = p_round_winner_id
  returning score into v_winner_score;

  -- Tur istatistiği
  insert into public.uno_player_stats (user_id, rounds_won, total_points, updated_at)
  values (p_round_winner_id, 1, v_pts, v_now)
  on conflict (user_id) do update set
    rounds_won = public.uno_player_stats.rounds_won + 1,
    total_points = public.uno_player_stats.total_points + v_pts,
    updated_at = v_now;

  if v_room.target_score = 0 or v_winner_score >= v_room.target_score or p_reason = 'last_standing' then
    v_is_match_over := true;
  end if;

  update public.uno_room_secrets
  set pending_wild4_was_illegal = null, updated_at = v_now
  where room_id = p_room_id;

  update public.uno_player_hands
  set drawn_card_id = null, updated_at = v_now
  where room_id = p_room_id;

  if v_is_match_over then
    select array_agg(user_id order by score desc, seat_index asc)
    into v_player_ids
    from public.uno_room_players
    where room_id = p_room_id and status in ('joined', 'left');

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', user_id,
          'score', score,
          'card_count', card_count,
          'status', status
        ) order by score desc, seat_index asc
      ),
      '[]'::jsonb
    )
    into v_results
    from public.uno_room_players
    where room_id = p_room_id and status in ('joined', 'left');

    v_dur := greatest(0, extract(epoch from (v_now - coalesce(v_room.started_at, v_room.created_at)))::integer);

    update public.uno_rooms
    set
      status = 'finished',
      turn_phase = 'finished',
      pending_wild4 = null,
      uno_vulnerable_user_id = null,
      round_winner_id = p_round_winner_id,
      round_points_awarded = v_pts,
      winner_id = p_round_winner_id,
      version = version + 1,
      last_action_summary = format('Oyun bitti! Tur +%s puan, toplam %s puanla galibiyet!', v_pts, v_winner_score),
      finished_at = v_now,
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    insert into public.uno_match_history (
      room_id, player_ids, winner_id, target_score, rounds_played,
      results_json, duration_seconds, played_at
    )
    values (
      p_room_id, coalesce(v_player_ids, '{}'::uuid[]), p_round_winner_id,
      v_room.target_score, v_room.round_number, v_results, v_dur, v_now
    )
    on conflict (room_id) do nothing;

    -- Tüm katılımcıların maç galibiyet/mağlubiyet istatistiklerini güncelle
    for v_p in
      select user_id from public.uno_room_players
      where room_id = p_room_id and status in ('joined', 'left')
    loop
      if v_p.user_id = p_round_winner_id then
        insert into public.uno_player_stats (
          user_id, wins, losses, total_matches, current_streak, best_streak, updated_at
        )
        values (v_p.user_id, 1, 0, 1, 1, 1, v_now)
        on conflict (user_id) do update set
          wins = public.uno_player_stats.wins + 1,
          total_matches = public.uno_player_stats.total_matches + 1,
          current_streak = public.uno_player_stats.current_streak + 1,
          best_streak = greatest(
            public.uno_player_stats.best_streak,
            public.uno_player_stats.current_streak + 1
          ),
          updated_at = v_now;
      else
        insert into public.uno_player_stats (
          user_id, wins, losses, total_matches, current_streak, best_streak, updated_at
        )
        values (v_p.user_id, 0, 1, 1, 0, 0, v_now)
        on conflict (user_id) do update set
          losses = public.uno_player_stats.losses + 1,
          total_matches = public.uno_player_stats.total_matches + 1,
          current_streak = 0,
          updated_at = v_now;
      end if;
    end loop;

    perform public._uno_append_event(
      p_room_id, p_round_winner_id, 'match_finished',
      jsonb_build_object(
        'winner_id', p_round_winner_id,
        'round_points', v_pts,
        'total_score', v_winner_score,
        'reason', p_reason
      )
    );
  else
    update public.uno_rooms
    set
      status = 'round_over',
      turn_phase = 'round_over',
      pending_wild4 = null,
      uno_vulnerable_user_id = null,
      round_winner_id = p_round_winner_id,
      round_points_awarded = v_pts,
      version = version + 1,
      last_action_summary = format(
        '%s. tur tamamlandı! +%s puan (Toplam: %s / %s). Yeni tur bekleniyor.',
        v_room.round_number, v_pts, v_winner_score, v_room.target_score
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, p_round_winner_id, 'round_finished',
      jsonb_build_object(
        'round_number', v_room.round_number,
        'round_winner_id', p_round_winner_id,
        'round_points', v_pts,
        'total_score', v_winner_score
      )
    );
  end if;

  return v_room;
end;
$$;

-- Yeni tur dağıtımı (108 kartı karıştır, her aktif oyuncuya 7 kart dağıt, başlangıç kartı aç)
create or replace function public._uno_deal_round_internal(
  p_room_id uuid,
  p_next_round_number integer
)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.uno_rooms;
  v_now timestamptz := clock_timestamp();
  v_deck jsonb[];
  v_dlen integer;
  v_p record;
  v_hand jsonb;
  v_i integer;
  v_first_card jsonb;
  v_first_idx integer := 0;
  v_first_player uuid;
  v_active_count integer := 0;
begin
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select count(*) into v_active_count
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined';

  if v_active_count < 2 then
    raise exception 'NEED_AT_LEAST_TWO_PLAYERS';
  end if;

  select coalesce(array_agg(e), '{}'::jsonb[])
  into v_deck
  from jsonb_array_elements(public._uno_build_shuffled_deck()) e;

  -- Her aktif oyuncuya 7 kart dağıt
  for v_p in
    select user_id, seat_index
    from public.uno_room_players
    where room_id = p_room_id and status = 'joined'
    order by seat_index asc
  loop
    if v_first_player is null then
      v_first_player := v_p.user_id;
    end if;

    v_hand := '[]'::jsonb;
    for v_i in 1..7 loop
      v_dlen := array_length(v_deck, 1);
      v_hand := v_hand || jsonb_build_array(v_deck[v_dlen]);
      v_deck := v_deck[1:(v_dlen - 1)];
    end loop;

    insert into public.uno_player_hands (room_id, user_id, cards, drawn_card_id, updated_at)
    values (p_room_id, v_p.user_id, v_hand, null, v_now)
    on conflict (room_id, user_id) do update set
      cards = excluded.cards,
      drawn_card_id = null,
      updated_at = v_now;

    update public.uno_room_players
    set card_count = 7, called_uno = false
    where room_id = p_room_id and user_id = v_p.user_id;
  end loop;

  -- Başlangıç atılan kartı: adil başlangıç için renkli bir sayı kartı seçilir
  v_dlen := array_length(v_deck, 1);
  for v_i in reverse v_dlen..1 loop
    if v_deck[v_i]->>'kind' = 'number' then
      v_first_idx := v_i;
      exit;
    end if;
  end loop;
  if v_first_idx = 0 then v_first_idx := v_dlen; end if;

  v_first_card := v_deck[v_first_idx];
  if v_first_idx = 1 then
    v_deck := v_deck[2:v_dlen];
  elsif v_first_idx = v_dlen then
    v_deck := v_deck[1:(v_dlen - 1)];
  else
    v_deck := v_deck[1:(v_first_idx - 1)] || v_deck[(v_first_idx + 1):v_dlen];
  end if;

  -- Kalan desteyi tekrar karıştırıp gizli tabloya yaz
  insert into public.uno_room_secrets (room_id, draw_pile, discard_pile, pending_wild4_was_illegal, updated_at)
  values (
    p_room_id,
    public._uno_shuffle_cards(to_jsonb(v_deck)),
    jsonb_build_array(v_first_card),
    null,
    v_now
  )
  on conflict (room_id) do update set
    draw_pile = excluded.draw_pile,
    discard_pile = excluded.discard_pile,
    pending_wild4_was_illegal = null,
    updated_at = v_now;

  -- Yeni turda ilk sırayı koltuklara göre döndür
  if p_next_round_number > 1 then
    v_first_player := public._uno_next_player_id(p_room_id, v_first_player, 1::smallint, p_next_round_number - 1);
  end if;

  update public.uno_rooms
  set
    status = 'playing',
    round_number = p_next_round_number,
    direction = 1,
    current_turn_user_id = v_first_player,
    turn_phase = 'play',
    active_color = v_first_card->>'color',
    top_discard_card = v_first_card,
    draw_pile_count = array_length(v_deck, 1),
    discard_pile_count = 1,
    pending_wild4 = null,
    uno_vulnerable_user_id = null,
    round_winner_id = null,
    round_points_awarded = 0,
    turn_deadline_at = v_now + interval '45 seconds',
    started_at = coalesce(started_at, v_now),
    version = version + 1,
    last_action_summary = format(
      '%s. tur başladı! Açılış kartı: %s.',
      p_next_round_number,
      public._uno_card_label_tr(v_first_card)
    ),
    last_action_json = jsonb_build_object(
      'type', 'round_started',
      'roundNumber', p_next_round_number,
      'card', v_first_card,
      'at', v_now
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(
    p_room_id, v_room.host_id, 'round_started',
    jsonb_build_object('round_number', p_next_round_number, 'top_card', v_first_card)
  );

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 1: UNO ODASI OLUŞTUR (Özel / Açık, 2–6 Oyuncu, 500 Puan veya Tek Tur)
-- ============================================================================
create or replace function public.uno_create_room(
  p_mode text default 'private',
  p_max_players smallint default 6,
  p_target_score integer default 500,
  p_invite_user_ids uuid[] default null,
  p_conversation_id uuid default null
)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_mode text := case when p_mode = 'open' then 'open' else 'private' end;
  v_max smallint := greatest(2, least(6, coalesce(p_max_players, 6)))::smallint;
  v_target integer := case when coalesce(p_target_score, 500) = 0 then 0 else 500 end;
  v_code text;
  v_room public.uno_rooms;
  v_inv uuid;
  v_seat smallint := 1;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  v_code := public._uno_generate_room_code();

  insert into public.uno_rooms (
    room_code, conversation_id, host_id, mode, max_players, target_score,
    status, last_action_summary, created_at, updated_at
  )
  values (
    v_code, p_conversation_id, v_me, v_mode, v_max, v_target,
    'waiting',
    format('UNO odası kuruldu (#%s). Oyuncular bekleniyor...', v_code),
    v_now, v_now
  )
  returning * into v_room;

  insert into public.uno_room_players (
    room_id, user_id, seat_index, status, is_ready, last_seen_at, joined_at
  )
  values (v_room.id, v_me, 0, 'joined', true, v_now, v_now);

  -- İsteğe bağlı arkadaş davetlerini 'invited' koltuğu olarak ekle
  if p_invite_user_ids is not null then
    foreach v_inv in array p_invite_user_ids loop
      if v_inv is not null and v_inv <> v_me and v_seat < v_max then
        insert into public.uno_room_players (
          room_id, user_id, seat_index, status, is_ready, last_seen_at, joined_at
        )
        values (v_room.id, v_inv, v_seat, 'invited', false, v_now, v_now)
        on conflict (room_id, user_id) do nothing;
        v_seat := v_seat + 1;
      end if;
    end loop;
  end if;

  perform public._uno_append_event(
    v_room.id, v_me, 'room_created',
    jsonb_build_object('room_code', v_code, 'mode', v_mode, 'max_players', v_max, 'target_score', v_target)
  );

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 2: MEVCUT ODAYA ARKADAŞ DAVET ET (Bekleme Aşamasında)
-- ============================================================================
create or replace function public.uno_invite_player(
  p_room_id uuid,
  p_opponent_id uuid
)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_seat smallint;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_opponent_id is null or p_opponent_id = v_me then raise exception 'INVALID_OPPONENT'; end if;

  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if not public._uno_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;
  if v_room.status <> 'waiting' then raise exception 'GAME_ALREADY_STARTED'; end if;

  if exists (select 1 from public.uno_room_players where room_id = p_room_id and user_id = p_opponent_id) then
    return v_room;
  end if;

  -- Boş koltuk bul (0..max_players-1)
  select s into v_seat
  from generate_series(0, v_room.max_players - 1) as s
  where not exists (
    select 1 from public.uno_room_players p
    where p.room_id = p_room_id and p.seat_index = s and p.status <> 'left'
  )
  order by s asc
  limit 1;

  if v_seat is null then raise exception 'ROOM_FULL'; end if;

  delete from public.uno_room_players
  where room_id = p_room_id and seat_index = v_seat and status = 'left';

  insert into public.uno_room_players (
    room_id, user_id, seat_index, status, is_ready, last_seen_at, joined_at
  )
  values (p_room_id, p_opponent_id, v_seat, 'invited', false, v_now, v_now);

  update public.uno_rooms
  set version = version + 1, updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

-- ============================================================================
-- RPC 3: AÇIK BEKLEYEN UNO ODALARINI LİSTELE (Minimal lobi bilgisi)
-- ============================================================================
create or replace function public.uno_list_open_rooms(p_limit integer default 12)
returns table (
  id uuid,
  room_code text,
  host_id uuid,
  max_players smallint,
  target_score integer,
  player_count integer,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id,
    r.room_code,
    r.host_id,
    r.max_players,
    r.target_score,
    (select count(*)::integer from public.uno_room_players p where p.room_id = r.id and p.status = 'joined') as player_count,
    r.created_at
  from public.uno_rooms r
  where auth.uid() is not null
    and r.mode = 'open'
    and r.status = 'waiting'
    and r.updated_at >= clock_timestamp() - interval '15 minutes'
    and (select count(*) from public.uno_room_players p where p.room_id = r.id and p.status = 'joined') < r.max_players
  order by r.created_at desc
  limit greatest(1, least(25, coalesce(p_limit, 12)));
$$;

-- ============================================================================
-- RPC 4: ODA KODU / BAĞLANTI / DAVET İLE KATIL (VEYA YENİDEN BAĞLAN)
-- ============================================================================
create or replace function public.uno_join_room(
  p_room_id uuid default null,
  p_room_code text default null
)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_existing public.uno_room_players;
  v_clean_code text := upper(btrim(coalesce(p_room_code, '')));
  v_seat smallint;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  if p_room_id is not null then
    select * into v_room from public.uno_rooms where id = p_room_id for update;
  elsif v_clean_code <> '' then
    select * into v_room from public.uno_rooms where room_code = v_clean_code for update;
  else
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_existing
  from public.uno_room_players
  where room_id = v_room.id and user_id = v_me
  for update;

  if found then
    -- Zaten odaya dahil (yeniden bağlanma veya daveti kabul etme)
    if v_existing.status = 'invited' then
      if v_room.status <> 'waiting' then
        raise exception 'GAME_ALREADY_STARTED';
      end if;
      update public.uno_room_players
      set status = 'joined', last_seen_at = v_now
      where room_id = v_room.id and user_id = v_me;

      update public.uno_rooms
      set version = version + 1, last_action_summary = 'Yeni oyuncu odaya katıldı!', updated_at = v_now
      where id = v_room.id
      returning * into v_room;

      perform public._uno_append_event(v_room.id, v_me, 'player_joined', jsonb_build_object('user_id', v_me));
      return v_room;
    elsif v_existing.status = 'left' then
      if v_room.status <> 'waiting' then
        raise exception 'ALREADY_LEFT_GAME';
      end if;
      update public.uno_room_players
      set status = 'joined', is_ready = false, last_seen_at = v_now
      where room_id = v_room.id and user_id = v_me;
      update public.uno_rooms set version = version + 1, updated_at = v_now where id = v_room.id returning * into v_room;
      return v_room;
    else
      -- Aktif/bekleyen oyuncu yeniden bağlandı!
      update public.uno_room_players
      set last_seen_at = v_now
      where room_id = v_room.id and user_id = v_me;
      return v_room;
    end if;
  end if;

  -- Yeni oyuncu katılımı yalnızca bekleme aşamasında
  if v_room.status <> 'waiting' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  select s into v_seat
  from generate_series(0, v_room.max_players - 1) as s
  where not exists (
    select 1 from public.uno_room_players p
    where p.room_id = v_room.id and p.seat_index = s and p.status <> 'left'
  )
  order by s asc
  limit 1;

  if v_seat is null then raise exception 'ROOM_FULL'; end if;

  delete from public.uno_room_players
  where room_id = v_room.id and seat_index = v_seat and status = 'left';

  insert into public.uno_room_players (
    room_id, user_id, seat_index, status, is_ready, last_seen_at, joined_at
  )
  values (v_room.id, v_me, v_seat, 'joined', false, v_now, v_now);

  update public.uno_rooms
  set
    version = version + 1,
    last_action_summary = 'Yeni oyuncu UNO odasına katıldı!',
    updated_at = v_now
  where id = v_room.id
  returning * into v_room;

  perform public._uno_append_event(v_room.id, v_me, 'player_joined', jsonb_build_object('user_id', v_me));
  return v_room;
end;
$$;

-- ============================================================================
-- RPC 5: DAVETİ REDDET / HAZIR DURUMU / OYUNU BAŞLAT / SONRAKİ TUR
-- ============================================================================
create or replace function public.uno_decline_invite(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  delete from public.uno_room_players
  where room_id = p_room_id and user_id = v_me and status = 'invited';
end;
$$;

create or replace function public.uno_set_ready(p_room_id uuid, p_ready boolean)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'waiting' then return v_room; end if;

  update public.uno_room_players
  set is_ready = coalesce(p_ready, true), last_seen_at = v_now
  where room_id = p_room_id and user_id = v_me and status = 'joined';

  if not found then raise exception 'FORBIDDEN'; end if;

  update public.uno_rooms
  set version = version + 1, updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  return v_room;
end;
$$;

create or replace function public.uno_start_game(p_room_id uuid)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.uno_rooms;
  v_joined_count integer;
  v_unready_count integer;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;
  if v_room.status <> 'waiting' then raise exception 'GAME_ALREADY_STARTED'; end if;

  select count(*) into v_joined_count
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined';

  if v_joined_count < 2 then
    raise exception 'NEED_AT_LEAST_TWO_PLAYERS';
  end if;

  select count(*) into v_unready_count
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined' and user_id <> v_me and is_ready = false;

  if v_unready_count > 0 then
    raise exception 'PLAYERS_NOT_READY';
  end if;

  -- Henüz katılmamış 'invited' satırlarını temizle
  delete from public.uno_room_players where room_id = p_room_id and status = 'invited';

  return public._uno_deal_round_internal(p_room_id, 1);
end;
$$;

create or replace function public.uno_start_next_round(p_room_id uuid)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_room public.uno_rooms;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.host_id <> v_me then raise exception 'ONLY_HOST_CAN_START'; end if;
  if v_room.status <> 'round_over' then raise exception 'ROUND_NOT_OVER'; end if;

  return public._uno_deal_round_internal(p_room_id, v_room.round_number + 1);
end;
$$;

-- ============================================================================
-- RPC 6: KART OYNA (Klasik UNO Kuralları + +2 / Pas / Yön Değiştir / Wild / +4)
-- ============================================================================
create or replace function public.uno_play_card(
  p_room_id uuid,
  p_card_id text,
  p_chosen_color text default null,
  p_call_uno boolean default false,
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_sec public.uno_room_secrets;
  v_hand_row public.uno_player_hands;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
  v_card jsonb;
  v_new_hand jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_found_card boolean := false;
  v_has_matching_color boolean := false;
  v_kind text;
  v_next_color text;
  v_next_dir smallint;
  v_active_count integer;
  v_target_user uuid;
  v_next_user uuid;
  v_rem_count integer;
  v_called_uno boolean := false;
  v_vulnerable uuid := null;
  v_draw_res record;
  v_summary text;
  v_disc jsonb;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' then raise exception 'GAME_NOT_ACTIVE'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_room.turn_phase not in ('play', 'drawn_playable') then
    raise exception 'INVALID_PHASE';
  end if;

  if v_action_id is not null and exists (
    select 1 from public.uno_events where room_id = p_room_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;

  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select * into v_hand_row from public.uno_player_hands
  where room_id = p_room_id and user_id = v_me for update;

  if not found then raise exception 'HAND_NOT_FOUND'; end if;

  -- Kart çekildikten sonra yalnızca yeni çekilen kart oynanabilir!
  if v_room.turn_phase = 'drawn_playable' and v_hand_row.drawn_card_id <> p_card_id then
    raise exception 'MUST_PLAY_DRAWN_CARD_OR_PASS';
  end if;

  -- Kartı elde bul, kalan eli oluştur ve elinde aktif renkte başka kart var mı kontrol et (+4 itirazı için)
  for v_elem in select * from jsonb_array_elements(v_hand_row.cards) loop
    if not v_found_card and v_elem->>'id' = p_card_id then
      v_found_card := true;
      v_card := v_elem;
    else
      v_new_hand := v_new_hand || jsonb_build_array(v_elem);
      if v_elem->>'color' = v_room.active_color then
        v_has_matching_color := true;
      end if;
    end if;
  end loop;

  if not v_found_card then
    raise exception 'CARD_NOT_IN_HAND';
  end if;

  if not public._uno_is_card_playable(v_card, v_room.top_discard_card, v_room.active_color) then
    raise exception 'ILLEGAL_CARD';
  end if;

  v_kind := v_card->>'kind';
  if v_kind in ('wild', 'wild4') then
    if p_chosen_color is null or p_chosen_color not in ('red', 'yellow', 'green', 'blue') then
      raise exception 'COLOR_REQUIRED';
    end if;
    v_next_color := p_chosen_color;
  else
    v_next_color := v_card->>'color';
  end if;

  -- Kartı elden çıkar ve atılan kart destesine ekle
  select * into v_sec from public.uno_room_secrets where room_id = p_room_id for update;
  v_disc := coalesce(v_sec.discard_pile, '[]'::jsonb) || jsonb_build_array(v_card);
  v_rem_count := jsonb_array_length(v_new_hand);

  update public.uno_player_hands
  set cards = v_new_hand, drawn_card_id = null, updated_at = v_now
  where room_id = p_room_id and user_id = v_me;

  select called_uno into v_called_uno
  from public.uno_room_players
  where room_id = p_room_id and user_id = v_me;

  if v_rem_count = 1 then
    if coalesce(p_call_uno, false) or v_called_uno then
      v_called_uno := true;
      v_vulnerable := null;
    else
      v_called_uno := false;
      v_vulnerable := v_me;
    end if;
  else
    v_called_uno := false;
    v_vulnerable := null;
  end if;

  update public.uno_room_players
  set
    card_count = v_rem_count::smallint,
    called_uno = v_called_uno,
    last_seen_at = v_now
  where room_id = p_room_id and user_id = v_me;

  update public.uno_room_secrets
  set
    discard_pile = v_disc,
    pending_wild4_was_illegal = case when v_kind = 'wild4' then v_has_matching_color else null end,
    updated_at = v_now
  where room_id = p_room_id;

  select count(*) into v_active_count
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined';

  v_next_dir := v_room.direction;

  -- DÖRT KART ÇEK (+4): İtiraz penceresini aç (son kart olsa bile önce itiraz çözülür!)
  if v_kind = 'wild4' then
    v_target_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
    v_summary := format(
      'Dört Kart Çek (+4) oynandı! Yeni renk: %s. İtiraz veya +4 kabul bekleniyor.',
      public._uno_color_tr(v_next_color)
    );

    update public.uno_rooms
    set
      top_discard_card = v_card,
      discard_pile_count = jsonb_array_length(v_disc),
      active_color = v_next_color,
      current_turn_user_id = v_target_user,
      turn_phase = 'wild4_challenge',
      pending_wild4 = jsonb_build_object(
        'playedBy', v_me,
        'targetUserId', v_target_user,
        'previousColor', v_room.active_color,
        'chosenColor', v_next_color,
        'finishesRound', v_rem_count = 0
      ),
      uno_vulnerable_user_id = v_vulnerable,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = v_summary,
      last_action_json = jsonb_build_object(
        'type', 'play_wild4',
        'actorId', v_me,
        'targetId', v_target_user,
        'card', v_card,
        'chosenColor', v_next_color,
        'at', v_now
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'card_played',
      jsonb_build_object('card', v_card, 'chosen_color', v_next_color, 'called_uno', v_called_uno),
      v_action_id
    );

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  -- 2 KART ÇEK (+2): Sonraki oyuncu 2 kart çeker (son kartsa önce 2 kart çeker, sonra tur biter!)
  if v_kind = 'draw2' then
    v_target_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_target_user, 2);
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 2);
    v_summary := format('%s oynandı! Sonraki oyuncu +2 kart çekti ve sırasını kaybetti.', public._uno_card_label_tr(v_card));

    update public.uno_rooms
    set
      top_discard_card = v_card,
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      active_color = v_next_color,
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      pending_wild4 = null,
      uno_vulnerable_user_id = v_vulnerable,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = v_summary,
      last_action_json = jsonb_build_object(
        'type', 'play_draw2',
        'actorId', v_me,
        'targetId', v_target_user,
        'card', v_card,
        'penaltyCount', 2,
        'at', v_now
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'card_played',
      jsonb_build_object('card', v_card, 'target_id', v_target_user, 'penalty', 2, 'called_uno', v_called_uno),
      v_action_id
    );

    if v_rem_count = 0 then
      v_room := public._uno_finalize_round_internal(p_room_id, v_me, 'empty_hand');
    end if;

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  -- PAS, YÖN DEĞİŞTİR, RENK DEĞİŞTİR veya SAYI KARTI
  if v_kind = 'skip' then
    v_target_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 2);
    v_summary := format('%s oynandı — sıradaki oyuncu atlandı!', public._uno_card_label_tr(v_card));
  elsif v_kind = 'reverse' then
    v_next_dir := (-v_next_dir)::smallint;
    if v_active_count = 2 then
      -- 2 kişilik UNO'da Yön Değiştir, Pas (Skip) gibi işler -> sıra oynayan kişide kalır!
      v_next_user := v_me;
      v_summary := format('%s oynandı — 2 kişilik oyunda sıra yeniden sende!', public._uno_card_label_tr(v_card));
    else
      v_next_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
      v_summary := format('%s oynandı — oyun yönü tersine döndü!', public._uno_card_label_tr(v_card));
    end if;
  elsif v_kind = 'wild' then
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
    v_summary := format('Renk Değiştir oynandı — yeni renk: %s.', public._uno_color_tr(v_next_color));
  else
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_next_dir, 1);
    v_summary := format('%s oynandı.', public._uno_card_label_tr(v_card));
  end if;

  if v_rem_count = 1 and v_called_uno then
    v_summary := v_summary || ' UNO!';
  end if;

  update public.uno_rooms
  set
    top_discard_card = v_card,
    discard_pile_count = jsonb_array_length(v_disc),
    direction = v_next_dir,
    active_color = v_next_color,
    current_turn_user_id = v_next_user,
    turn_phase = 'play',
    pending_wild4 = null,
    uno_vulnerable_user_id = v_vulnerable,
    turn_deadline_at = v_now + interval '45 seconds',
    version = version + 1,
    last_action_summary = v_summary,
    last_action_json = jsonb_build_object(
      'type', 'play_card',
      'actorId', v_me,
      'card', v_card,
      'chosenColor', v_next_color,
      'calledUno', v_called_uno,
      'at', v_now
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(
    p_room_id, v_me, 'card_played',
    jsonb_build_object('card', v_card, 'chosen_color', v_next_color, 'called_uno', v_called_uno),
    v_action_id
  );

  if v_rem_count = 0 then
    v_room := public._uno_finalize_round_internal(p_room_id, v_me, 'empty_hand');
  end if;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 7: TEK KART ÇEK (Klasik UNO: 1 kart çek; oynanabilirse oyna veya pas geç)
-- ============================================================================
create or replace function public.uno_draw_card(
  p_room_id uuid,
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
  v_draw_res record;
  v_drawn_card jsonb;
  v_playable boolean := false;
  v_next_user uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' then raise exception 'GAME_NOT_ACTIVE'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_room.turn_phase <> 'play' then raise exception 'ALREADY_DREW_THIS_TURN'; end if;

  if v_action_id is not null and exists (
    select 1 from public.uno_events where room_id = p_room_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;

  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_me, 1);

  if jsonb_array_length(v_draw_res.drawn_cards) > 0 then
    v_drawn_card := v_draw_res.drawn_cards->0;
    v_playable := public._uno_is_card_playable(v_drawn_card, v_room.top_discard_card, v_room.active_color);
  end if;

  update public.uno_room_players set last_seen_at = v_now where room_id = p_room_id and user_id = v_me;

  if v_playable then
    update public.uno_player_hands
    set drawn_card_id = v_drawn_card->>'id', updated_at = v_now
    where room_id = p_room_id and user_id = v_me;

    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      turn_phase = 'drawn_playable',
      uno_vulnerable_user_id = null,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = '1 kart çekildi. Çekilen kart oynanabilir veya pas geçilebilir.',
      last_action_json = jsonb_build_object('type', 'draw_playable', 'actorId', v_me, 'at', v_now),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'card_drawn',
      jsonb_build_object('playable', true),
      v_action_id
    );

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'playable', true,
      'drawn_card', v_drawn_card,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  v_next_user := public._uno_next_player_id(p_room_id, v_me, v_room.direction, 1);

  update public.uno_rooms
  set
    draw_pile_count = v_draw_res.draw_pile_remaining,
    discard_pile_count = v_draw_res.discard_pile_remaining,
    current_turn_user_id = v_next_user,
    turn_phase = 'play',
    uno_vulnerable_user_id = null,
    turn_deadline_at = v_now + interval '45 seconds',
    version = version + 1,
    last_action_summary = '1 kart çekildi (oynanabilir değil) — sıra sonraki oyuncuya geçti.',
    last_action_json = jsonb_build_object('type', 'draw_pass', 'actorId', v_me, 'at', v_now),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(
    p_room_id, v_me, 'card_drawn',
    jsonb_build_object('playable', false),
    v_action_id
  );

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'playable', false,
    'drawn_card', v_drawn_card,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 8: ÇEKİLEN KARTI OYNAMADAN PAS GEÇ
-- ============================================================================
create or replace function public.uno_pass_after_draw(
  p_room_id uuid,
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
  v_next_user uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' then raise exception 'GAME_NOT_ACTIVE'; end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;
  if v_room.turn_phase <> 'drawn_playable' then raise exception 'INVALID_PHASE'; end if;

  if v_action_id is not null and exists (
    select 1 from public.uno_events where room_id = p_room_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;
  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  update public.uno_player_hands
  set drawn_card_id = null, updated_at = v_now
  where room_id = p_room_id and user_id = v_me;

  v_next_user := public._uno_next_player_id(p_room_id, v_me, v_room.direction, 1);

  update public.uno_rooms
  set
    current_turn_user_id = v_next_user,
    turn_phase = 'play',
    turn_deadline_at = v_now + interval '45 seconds',
    version = version + 1,
    last_action_summary = 'Çekilen kart elde tutuldu — sıra sonraki oyuncuya geçti.',
    last_action_json = jsonb_build_object('type', 'pass', 'actorId', v_me, 'at', v_now),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(p_room_id, v_me, 'turn_passed', '{}'::jsonb, v_action_id);

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 9: DÖRT KART ÇEK (+4) İTİRAZI VEYA KABULÜ (SUNUCU DOĞRULAMALI!)
-- ============================================================================
create or replace function public.uno_resolve_wild4(
  p_room_id uuid,
  p_action text, -- 'accept' | 'challenge'
  p_expected_version integer default null,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_sec public.uno_room_secrets;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
  v_played_by uuid;
  v_finishes boolean;
  v_was_illegal boolean;
  v_draw_res record;
  v_next_user uuid;
  v_summary text;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'challenge') then raise exception 'INVALID_ACTION'; end if;

  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' or v_room.turn_phase <> 'wild4_challenge' then
    raise exception 'NO_PENDING_WILD4';
  end if;
  if v_room.current_turn_user_id <> v_me then raise exception 'NOT_YOUR_TURN'; end if;

  if v_action_id is not null and exists (
    select 1 from public.uno_events where room_id = p_room_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;
  if p_expected_version is not null and v_room.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select * into v_sec from public.uno_room_secrets where room_id = p_room_id for update;
  v_played_by := (v_room.pending_wild4->>'playedBy')::uuid;
  v_finishes := coalesce((v_room.pending_wild4->>'finishesRound')::boolean, false);
  v_was_illegal := coalesce(v_sec.pending_wild4_was_illegal, false);

  update public.uno_room_secrets
  set pending_wild4_was_illegal = null, updated_at = v_now
  where room_id = p_room_id;

  if p_action = 'accept' then
    -- Kabul edildi: hedef oyuncu +4 kart çeker ve turunu kaybeder
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_me, 4);
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_room.direction, 1);
    v_summary := format('+4 kabul edildi — 4 kart çekildi. Aktif renk: %s.', public._uno_color_tr(v_room.active_color));

    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      pending_wild4 = null,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = v_summary,
      last_action_json = jsonb_build_object(
        'type', 'wild4_accepted',
        'actorId', v_me,
        'penaltyCount', 4,
        'at', v_now
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'wild4_resolved',
      jsonb_build_object('action', 'accept', 'penalty_user', v_me, 'penalty', 4),
      v_action_id
    );

    if v_finishes then
      v_room := public._uno_finalize_round_internal(p_room_id, v_played_by, 'empty_hand');
    end if;

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'challenge_success', null,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  -- İTİRAZ EDİLDİ!
  if v_was_illegal then
    -- Hamle YASADIŞIYDI: +4'ü oynayan 4 kart çeker, sıra itiraz eden oyuncuda kalır (tur bitmez!)
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_played_by, 4);
    v_summary := format(
      'İtiraz BAŞARILI! +4 yasadışı oynanmıştı — oynayan oyuncu 4 kart çekti. Sıra itiraz edende (%s).',
      public._uno_color_tr(v_room.active_color)
    );

    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      current_turn_user_id = v_me,
      turn_phase = 'play',
      pending_wild4 = null,
      uno_vulnerable_user_id = case when uno_vulnerable_user_id = v_played_by then null else uno_vulnerable_user_id end,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = v_summary,
      last_action_json = jsonb_build_object(
        'type', 'wild4_challenge_won',
        'actorId', v_me,
        'targetId', v_played_by,
        'penaltyCount', 4,
        'challengeSuccess', true,
        'at', v_now
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'wild4_resolved',
      jsonb_build_object('action', 'challenge', 'success', true, 'penalty_user', v_played_by, 'penalty', 4),
      v_action_id
    );

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'challenge_success', true,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  else
    -- Hamle YASALDI: İtiraz eden 6 kart çeker ve turunu kaybeder!
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_me, 6);
    v_next_user := public._uno_next_player_id(p_room_id, v_me, v_room.direction, 1);
    v_summary := format(
      'İtiraz BAŞARISIZ! +4 yasal oynanmıştı — itiraz eden 6 kart çekti ve sırasını kaybetti (%s).',
      public._uno_color_tr(v_room.active_color)
    );

    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      pending_wild4 = null,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = v_summary,
      last_action_json = jsonb_build_object(
        'type', 'wild4_challenge_lost',
        'actorId', v_me,
        'penaltyCount', 6,
        'challengeSuccess', false,
        'at', v_now
      ),
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    perform public._uno_append_event(
      p_room_id, v_me, 'wild4_resolved',
      jsonb_build_object('action', 'challenge', 'success', false, 'penalty_user', v_me, 'penalty', 6),
      v_action_id
    );

    if v_finishes then
      v_room := public._uno_finalize_round_internal(p_room_id, v_played_by, 'empty_hand');
    end if;

    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'challenge_success', false,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;
end;
$$;

-- ============================================================================
-- RPC 10: UNO! SÖYLE & UNO YAKALA (+2 CEZA)
-- ============================================================================
create or replace function public.uno_call_uno(p_room_id uuid)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_p public.uno_room_players;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status <> 'playing' then raise exception 'GAME_NOT_ACTIVE'; end if;

  select * into v_p from public.uno_room_players
  where room_id = p_room_id and user_id = v_me and status = 'joined' for update;
  if not found then raise exception 'FORBIDDEN'; end if;

  -- Elinde 1 veya 2 kart varken UNO diyebilir
  if v_p.card_count > 2 or v_p.card_count < 1 then
    raise exception 'UNO_NOT_ELIGIBLE';
  end if;

  update public.uno_room_players
  set called_uno = true, last_seen_at = v_now
  where room_id = p_room_id and user_id = v_me;

  update public.uno_rooms
  set
    uno_vulnerable_user_id = case when uno_vulnerable_user_id = v_me then null else uno_vulnerable_user_id end,
    version = version + 1,
    last_action_summary = 'UNO! bildirildi!',
    last_action_json = jsonb_build_object('type', 'uno_called', 'actorId', v_me, 'at', v_now),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(p_room_id, v_me, 'uno_called', '{}'::jsonb);
  return v_room;
end;
$$;

create or replace function public.uno_catch_uno(
  p_room_id uuid,
  p_client_action_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_target uuid;
  v_draw_res record;
  v_action_id text := nullif(btrim(coalesce(p_client_action_id, '')), '');
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if not public._uno_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;
  if v_room.status <> 'playing' then raise exception 'GAME_NOT_ACTIVE'; end if;

  if v_action_id is not null and exists (
    select 1 from public.uno_events where room_id = p_room_id and client_action_id = v_action_id
  ) then
    raise exception 'DUPLICATE_ACTION';
  end if;

  v_target := v_room.uno_vulnerable_user_id;
  if v_target is null or v_target = v_me then
    raise exception 'NO_UNO_TO_CATCH';
  end if;

  select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_target, 2);

  update public.uno_rooms
  set
    draw_pile_count = v_draw_res.draw_pile_remaining,
    discard_pile_count = v_draw_res.discard_pile_remaining,
    uno_vulnerable_user_id = null,
    version = version + 1,
    last_action_summary = 'UNO demeyi unuttu! Yakalandı ve +2 ceza kartı çekti!',
    last_action_json = jsonb_build_object(
      'type', 'uno_caught',
      'actorId', v_me,
      'targetId', v_target,
      'penaltyCount', 2,
      'at', v_now
    ),
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(
    p_room_id, v_me, 'uno_caught',
    jsonb_build_object('caught_user_id', v_target, 'penalty', 2),
    v_action_id
  );

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'caught_user_id', v_target,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

-- ============================================================================
-- RPC 11: HEARTBEAT, SUNUCU SÜRE AŞIMI VE ODADAN AYRILMA
-- ============================================================================
create or replace function public.uno_heartbeat(p_room_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.uno_room_players
  set last_seen_at = v_now
  where room_id = p_room_id and user_id = v_me and status = 'joined';

  return (extract(epoch from v_now) * 1000)::bigint;
end;
$$;

-- Süre dolunca sunucu saatiyle otomatik hamle (ceza +1 kart veya +4 otomatik kabul)
create or replace function public.uno_claim_timeout(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_curr uuid;
  v_played_by uuid;
  v_finishes boolean;
  v_draw_res record;
  v_next_user uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if not public._uno_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  if v_room.status <> 'playing' or v_room.turn_deadline_at is null or v_now < v_room.turn_deadline_at then
    return jsonb_build_object(
      'room', to_jsonb(v_room),
      'timed_out', false,
      'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
    );
  end if;

  v_curr := v_room.current_turn_user_id;

  if v_room.turn_phase = 'wild4_challenge' then
    v_played_by := (v_room.pending_wild4->>'playedBy')::uuid;
    v_finishes := coalesce((v_room.pending_wild4->>'finishesRound')::boolean, false);
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_curr, 4);
    v_next_user := public._uno_next_player_id(p_room_id, v_curr, v_room.direction, 1);

    update public.uno_room_secrets set pending_wild4_was_illegal = null, updated_at = v_now where room_id = p_room_id;

    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      pending_wild4 = null,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = 'Süre doldu: +4 otomatik kabul edildi ve sıra geçti.',
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;

    if v_finishes then
      v_room := public._uno_finalize_round_internal(p_room_id, v_played_by, 'empty_hand');
    end if;
  elsif v_room.turn_phase = 'drawn_playable' then
    update public.uno_player_hands set drawn_card_id = null, updated_at = v_now where room_id = p_room_id and user_id = v_curr;
    v_next_user := public._uno_next_player_id(p_room_id, v_curr, v_room.direction, 1);
    update public.uno_rooms
    set
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = 'Süre doldu — sıra otomatik olarak sonraki oyuncuya geçti.',
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;
  else
    select * into v_draw_res from public._uno_draw_cards_for_player(p_room_id, v_curr, 1);
    v_next_user := public._uno_next_player_id(p_room_id, v_curr, v_room.direction, 1);
    update public.uno_rooms
    set
      draw_pile_count = v_draw_res.draw_pile_remaining,
      discard_pile_count = v_draw_res.discard_pile_remaining,
      current_turn_user_id = v_next_user,
      turn_phase = 'play',
      uno_vulnerable_user_id = null,
      turn_deadline_at = v_now + interval '45 seconds',
      version = version + 1,
      last_action_summary = 'Süre doldu — otomatik 1 kart çekildi ve sıra geçti.',
      updated_at = v_now
    where id = p_room_id
    returning * into v_room;
  end if;

  perform public._uno_append_event(p_room_id, v_curr, 'turn_timeout', '{}'::jsonb);

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'timed_out', true,
    'server_time_ms', (extract(epoch from v_now) * 1000)::bigint
  );
end;
$$;

create or replace function public.uno_leave_room(p_room_id uuid)
returns public.uno_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_room public.uno_rooms;
  v_remaining_count integer;
  v_last_survivor uuid;
  v_new_host uuid;
  v_next_user uuid;
  v_my_cards jsonb;
  v_sec public.uno_room_secrets;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_room from public.uno_rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if not public._uno_is_room_member(p_room_id, v_me) then raise exception 'FORBIDDEN'; end if;

  if v_room.status = 'waiting' then
    delete from public.uno_room_players where room_id = p_room_id and user_id = v_me;

    select user_id into v_new_host
    from public.uno_room_players
    where room_id = p_room_id and status = 'joined'
    order by seat_index asc
    limit 1;

    if v_new_host is null then
      update public.uno_rooms
      set status = 'cancelled', version = version + 1, updated_at = v_now
      where id = p_room_id
      returning * into v_room;
    else
      update public.uno_room_players
      set is_ready = true
      where room_id = p_room_id and user_id = v_new_host and v_room.host_id = v_me;

      update public.uno_rooms
      set
        host_id = case when host_id = v_me then v_new_host else host_id end,
        version = version + 1,
        last_action_summary = 'Bir oyuncu bekleme odasından ayrıldı.',
        updated_at = v_now
      where id = p_room_id
      returning * into v_room;
    end if;
    return v_room;
  end if;

  if v_room.status not in ('playing', 'round_over') then
    return v_room;
  end if;

  -- Aktif oyundan ayrılan oyuncunun kartlarını çekme destesine geri karıştır
  select cards into v_my_cards from public.uno_player_hands where room_id = p_room_id and user_id = v_me for update;
  if v_my_cards is not null and jsonb_array_length(v_my_cards) > 0 then
    select * into v_sec from public.uno_room_secrets where room_id = p_room_id for update;
    if found then
      update public.uno_room_secrets
      set
        draw_pile = public._uno_shuffle_cards(coalesce(v_sec.draw_pile, '[]'::jsonb) || v_my_cards),
        updated_at = v_now
      where room_id = p_room_id
      returning * into v_sec;

      update public.uno_rooms
      set draw_pile_count = jsonb_array_length(v_sec.draw_pile)
      where id = p_room_id;
    end if;
    update public.uno_player_hands set cards = '[]'::jsonb, drawn_card_id = null where room_id = p_room_id and user_id = v_me;
  end if;

  -- Önce sıradaki oyuncuyu ayrılmadan önce hesapla
  v_next_user := public._uno_next_player_id(p_room_id, v_me, v_room.direction, 1);

  update public.uno_room_players
  set status = 'left', card_count = 0, called_uno = false
  where room_id = p_room_id and user_id = v_me;

  select count(*), min(user_id::text)::uuid
  into v_remaining_count, v_last_survivor
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined';

  if v_remaining_count = 0 then
    update public.uno_rooms
    set status = 'cancelled', version = version + 1, updated_at = v_now
    where id = p_room_id
    returning * into v_room;
    return v_room;
  end if;

  if v_remaining_count = 1 then
    return public._uno_finalize_round_internal(p_room_id, v_last_survivor, 'last_standing');
  end if;

  select user_id into v_new_host
  from public.uno_room_players
  where room_id = p_room_id and status = 'joined'
  order by seat_index asc
  limit 1;

  update public.uno_rooms
  set
    host_id = case when host_id = v_me then v_new_host else host_id end,
    current_turn_user_id = case when current_turn_user_id = v_me then v_next_user else current_turn_user_id end,
    turn_phase = case when current_turn_user_id = v_me then 'play' else turn_phase end,
    pending_wild4 = case when current_turn_user_id = v_me then null else pending_wild4 end,
    uno_vulnerable_user_id = case when uno_vulnerable_user_id = v_me then null else uno_vulnerable_user_id end,
    turn_deadline_at = case when current_turn_user_id = v_me then v_now + interval '45 seconds' else turn_deadline_at end,
    version = version + 1,
    last_action_summary = 'Bir oyuncu oyundan ayrıldı; oyun kalan oyuncularla devam ediyor.',
    updated_at = v_now
  where id = p_room_id
  returning * into v_room;

  perform public._uno_append_event(p_room_id, v_me, 'player_left', jsonb_build_object('user_id', v_me));
  return v_room;
end;
$$;

-- ============================================================================
-- REALTIME YAYINLARI, YETKİLER VE ŞEMA ÖNBELLEK YENİLEME
-- ============================================================================
alter table public.uno_rooms replica identity full;
alter table public.uno_room_players replica identity full;
alter table public.uno_player_hands replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.uno_rooms; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.uno_room_players; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.uno_player_hands; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.uno_events; exception when duplicate_object then null; end;
  end if;
end $$;

grant select on public.uno_rooms to authenticated;
grant select on public.uno_room_players to authenticated;
grant select on public.uno_player_hands to authenticated;
grant select on public.uno_events to authenticated;
grant select on public.uno_match_history to authenticated;
grant select on public.uno_player_stats to authenticated;

grant execute on function public.uno_create_room(text, smallint, integer, uuid[], uuid) to authenticated;
grant execute on function public.uno_invite_player(uuid, uuid) to authenticated;
grant execute on function public.uno_list_open_rooms(integer) to authenticated;
grant execute on function public.uno_join_room(uuid, text) to authenticated;
grant execute on function public.uno_decline_invite(uuid) to authenticated;
grant execute on function public.uno_set_ready(uuid, boolean) to authenticated;
grant execute on function public.uno_start_game(uuid) to authenticated;
grant execute on function public.uno_start_next_round(uuid) to authenticated;
grant execute on function public.uno_play_card(uuid, text, text, boolean, integer, text) to authenticated;
grant execute on function public.uno_draw_card(uuid, integer, text) to authenticated;
grant execute on function public.uno_pass_after_draw(uuid, integer, text) to authenticated;
grant execute on function public.uno_resolve_wild4(uuid, text, integer, text) to authenticated;
grant execute on function public.uno_call_uno(uuid) to authenticated;
grant execute on function public.uno_catch_uno(uuid, text) to authenticated;
grant execute on function public.uno_heartbeat(uuid) to authenticated;
grant execute on function public.uno_claim_timeout(uuid) to authenticated;
grant execute on function public.uno_leave_room(uuid) to authenticated;

notify pgrst, 'reload schema';
