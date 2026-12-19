-- ============================================================================
-- Reka 0.1.3 Lite — Kapsamlı Mesajlaşma Modülü Veritabanı Şeması, RLS, Storage & RPC
-- Mevcut 001..006 migration dosyalarının üzerine yıkıcı olmayan ekleme yapar.
-- ============================================================================

-- 1. Yardımcı engelleme & üyelik doğrulama fonksiyonları (SECURITY DEFINER)
create table if not exists public.restricted_users (
  restricter_id uuid not null references public.profiles(id) on delete cascade,
  restricted_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (restricter_id, restricted_id),
  constraint restricted_users_no_self_chk check (restricter_id <> restricted_id)
);

create or replace function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

-- 2. Kullanıcı Mesaj Gizlilik ve Tercih Ayarları
create table if not exists public.user_message_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  who_can_request text not null default 'everyone'
    check (who_can_request in ('everyone', 'followers', 'nobody')),
  show_activity_status boolean not null default true,
  show_read_receipts boolean not null default true,
  allow_calls text not null default 'mutuals'
    check (allow_calls in ('everyone', 'mutuals', 'nobody')),
  lockscreen_preview boolean not null default true,
  push_enabled boolean not null default true,
  font_scale text not null default 'md' check (font_scale in ('sm', 'md', 'lg')),
  font_family text not null default 'default' check (font_family in ('default', 'rounded', 'serif')),
  default_theme text not null default 'mecnun_buz'
    check (default_theme in ('mecnun_buz', 'sisli_mavi', 'gok_mavisi', 'celik_gece', 'inci_sade')),
  updated_at timestamptz not null default now()
);

-- 3. Kullanıcı Aktiflik & Çoklu Cihaz Presence Kaydı
create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_foreground boolean not null default false,
  last_seen_at timestamptz not null default now(),
  active_devices jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Sohbetler (Birebir & Grup)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'direct' check (kind in ('direct', 'group')),
  direct_pair_key text unique,
  title text not null default '',
  avatar_path text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  theme text not null default 'mecnun_buz'
    check (theme in ('mecnun_buz', 'sisli_mavi', 'gok_mavisi', 'celik_gece', 'inci_sade')),
  disappearing_ttl_seconds integer not null default 0
    check (disappearing_ttl_seconds in (0, 86400, 604800)),
  invite_token text unique,
  invite_enabled boolean not null default false,
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_last_msg_idx
  on public.conversations (last_message_at desc);

-- 5. Sohbet Üyeleri & Kişiye Özel Sohbet Durumları
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  joined_at timestamptz not null default now(),
  visible_from_at timestamptz not null default now(),
  deleted_before_at timestamptz,
  last_read_at timestamptz,
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  marked_unread boolean not null default false,
  muted_messages_until timestamptz,
  muted_calls_until timestamptz,
  nickname text not null default '',
  read_receipts_override boolean,
  theme_override text
    check (theme_override is null or theme_override in ('mecnun_buz', 'sisli_mavi', 'gok_mavisi', 'celik_gece', 'inci_sade')),
  left_at timestamptz,
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id, is_archived, is_pinned);

create or replace function public.is_active_conversation_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = p_user_id
      and cm.left_at is null
  );
$$;

grant execute on function public.is_active_conversation_member(uuid, uuid) to authenticated;

create or replace function public.is_conversation_admin(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = p_user_id
      and cm.role = 'admin'
      and cm.left_at is null
  );
$$;

grant execute on function public.is_conversation_admin(uuid, uuid) to authenticated;

-- 6. Mesaj İstekleri ve Spam
create table if not exists public.message_requests (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'spam')),
  sent_message_count integer not null default 0,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index if not exists message_requests_recipient_idx
  on public.message_requests (recipient_id, status, created_at desc);

-- 7. Mesajlar (idempotent client_id + süreli mesaj expires_at + geri alma unsent_at)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_type text not null default 'text'
    check (message_type in (
      'text', 'image', 'video', 'media_group', 'voice',
      'gif', 'sticker', 'cutout', 'music', 'reka_content',
      'location', 'live_location', 'call', 'system', 'note_reply'
    )),
  body text not null default '',
  reply_to_message_id uuid references public.messages(id) on delete set null,
  forwarded_from_id uuid references public.messages(id) on delete set null,
  is_forwarded boolean not null default false,
  shared_content_type text
    check (shared_content_type is null or shared_content_type in ('post', 'profile', 'story', 'reel', 'hashtag')),
  shared_content_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  unsent_at timestamptz,
  expires_at timestamptz,

  constraint messages_client_id_unique unique (conversation_id, sender_id, client_id)
);

create index if not exists messages_conv_created_idx
  on public.messages (conversation_id, created_at desc);

create index if not exists messages_expires_idx
  on public.messages (expires_at) where expires_at is not null;

-- 8. Mesaj Ekleri (private chat-media bucket yolları)
create table if not exists public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  storage_path text not null,
  thumbnail_path text,
  media_type text not null check (media_type in ('image', 'video', 'voice', 'sticker', 'file')),
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null default 0,
  width integer,
  height integer,
  duration_ms integer,
  waveform jsonb,
  order_index smallint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists message_attachments_msg_idx
  on public.message_attachments (message_id, order_index);

-- 9. Emoji Tepkileri (kullanıcı başına mesajda tek aktif tepki, değiştirilebilir/kaldırılabilir)
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(btrim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_reactions_msg_idx
  on public.message_reactions (message_id);

-- 10. Teslim, Okundu ve Ses Dinlendi Kayıtları (Sunucu Gizlilik Kontrollü)
create table if not exists public.message_receipts (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  played_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_receipts_msg_idx
  on public.message_receipts (message_id);

-- 11. Kendimden Sil Kayıtları
create table if not exists public.message_user_hides (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- 12. Sabitlenen Mesajlar (Varsayılan maks 3)
create table if not exists public.conversation_pins (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);

create or replace function public.enforce_max_conversation_pins()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.conversation_pins
  where conversation_id = new.conversation_id;

  if v_count >= 3 then
    raise exception 'MAX_CONVERSATION_PINS_EXCEEDED' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_max_conversation_pins on public.conversation_pins;
create trigger trg_enforce_max_conversation_pins
  before insert on public.conversation_pins
  for each row
  execute function public.enforce_max_conversation_pins();

-- 13. 24 Saatlik Notlar (60 karakter sınırı + müzikli not)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 60),
  audience text not null default 'mutuals' check (audience in ('mutuals', 'close_friends')),
  music_track jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create unique index if not exists notes_author_unique_idx on public.notes (author_id);

-- 14. Sesli & Görüntülü Aramalar (WebRTC Oturum & Katılımcı Kayıtları)
create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  call_type text not null check (call_type in ('audio', 'video')),
  status text not null default 'ringing'
    check (status in ('ringing', 'connecting', 'active', 'ended', 'declined', 'missed', 'busy', 'cancelled')),
  started_at timestamptz not null default now(),
  connected_at timestamptz,
  ended_at timestamptz,
  end_reason text
);

create index if not exists call_sessions_conv_idx
  on public.call_sessions (conversation_id, started_at desc);

create table if not exists public.call_participants (
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  state text not null default 'invited'
    check (state in ('invited', 'ringing', 'joined', 'declined', 'left', 'missed')),
  joined_at timestamptz,
  left_at timestamptz,
  primary key (call_id, user_id)
);

-- 15. Harita & Süreli Canlı Konum Paylaşımları
create table if not exists public.location_shares (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  label text not null default '',
  is_live boolean not null default false,
  expires_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists location_shares_conv_idx
  on public.location_shares (conversation_id, is_live, expires_at);

-- 16. Kişisel Kesim Çıkartmaları ("Kesimler")
create table if not exists public.user_custom_stickers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  label text not null default 'Kesim',
  created_at timestamptz not null default now()
);

-- 17. Mesaj / Sohbet Şikâyetleri
create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  reason text not null default 'Rahatsız edici içerik',
  details text not null default '',
  status text not null default 'submitted',
  created_at timestamptz not null default now()
);

-- 18. Push Cihaz Tokenları & Hız Sınırı Kaydı
create table if not exists public.push_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('android', 'ios', 'web')),
  token text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, token)
);

create table if not exists public.chat_rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_rate_limits_user_action_idx
  on public.chat_rate_limits (user_id, action, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — TÜM TABLOLARDA SIKI YETKİLENDİRME
-- ============================================================================

alter table public.restricted_users enable row level security;
alter table public.user_message_settings enable row level security;
alter table public.user_presence enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.message_requests enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.message_reactions enable row level security;
alter table public.message_receipts enable row level security;
alter table public.message_user_hides enable row level security;
alter table public.conversation_pins enable row level security;
alter table public.notes enable row level security;
alter table public.call_sessions enable row level security;
alter table public.call_participants enable row level security;
alter table public.location_shares enable row level security;
alter table public.user_custom_stickers enable row level security;
alter table public.chat_reports enable row level security;
alter table public.push_device_tokens enable row level security;
alter table public.chat_rate_limits enable row level security;

-- restricted_users
drop policy if exists "restricted_own" on public.restricted_users;
create policy "restricted_own"
  on public.restricted_users for all to authenticated
  using (auth.uid() = restricter_id)
  with check (auth.uid() = restricter_id);

-- user_message_settings (yalnızca kendi ayarlarını okuyup düzenler)
drop policy if exists "user_msg_settings_own" on public.user_message_settings;
create policy "user_msg_settings_own"
  on public.user_message_settings for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- user_presence (engelli değilse ve gizlilik açıksa görünür; yalnızca kendisi yazar)
drop policy if exists "user_presence_select_permitted" on public.user_presence;
create policy "user_presence_select_permitted"
  on public.user_presence for select to authenticated
  using (
    auth.uid() = user_id
    or (
      not public.is_blocked_between(auth.uid(), user_id)
      and coalesce(
        (select s.show_activity_status from public.user_message_settings s where s.user_id = user_presence.user_id),
        true
      ) = true
      and coalesce(
        (select s2.show_activity_status from public.user_message_settings s2 where s2.user_id = auth.uid()),
        true
      ) = true
      and not exists (
        select 1 from public.message_requests mr
        where mr.status in ('pending', 'spam')
          and ((mr.requester_id = auth.uid() and mr.recipient_id = user_presence.user_id)
            or (mr.recipient_id = auth.uid() and mr.requester_id = user_presence.user_id))
      )
    )
  );

drop policy if exists "user_presence_write_own" on public.user_presence;
create policy "user_presence_write_own"
  on public.user_presence for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- conversations (yalnızca aktif üyeler okuyabilir)
drop policy if exists "conversations_select_member" on public.conversations;
create policy "conversations_select_member"
  on public.conversations for select to authenticated
  using (public.is_active_conversation_member(id, auth.uid()));

drop policy if exists "conversations_update_member" on public.conversations;
create policy "conversations_update_member"
  on public.conversations for update to authenticated
  using (
    public.is_active_conversation_member(id, auth.uid())
    and (kind = 'direct' or public.is_conversation_admin(id, auth.uid()))
  );

-- conversation_members (üyeler kendi sohbetinin üyelerini görür; kendi tercih satırını günceller)
drop policy if exists "conv_members_select_member" on public.conversation_members;
create policy "conv_members_select_member"
  on public.conversation_members for select to authenticated
  using (public.is_active_conversation_member(conversation_id, auth.uid()));

drop policy if exists "conv_members_update_own" on public.conversation_members;
create policy "conv_members_update_own"
  on public.conversation_members for update to authenticated
  using (auth.uid() = user_id and left_at is null)
  with check (auth.uid() = user_id);

-- message_requests
drop policy if exists "msg_requests_select_involved" on public.message_requests;
create policy "msg_requests_select_involved"
  on public.message_requests for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

-- messages (sıkı üyelik + visible_from_at + deleted_before_at + süre dolumu + kendinden silme gizliliği)
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member"
  on public.messages for select to authenticated
  using (
    exists (
      select 1
      from public.conversation_members cm
      where cm.conversation_id = messages.conversation_id
        and cm.user_id = auth.uid()
        and cm.left_at is null
        and messages.created_at >= cm.visible_from_at
        and (cm.deleted_before_at is null or messages.created_at > cm.deleted_before_at)
    )
    and (messages.expires_at is null or messages.expires_at > now())
    and not exists (
      select 1 from public.message_user_hides h
      where h.message_id = messages.id and h.user_id = auth.uid()
    )
  );

-- message_attachments (sadece erişilebilir mesajın ekleri; geri alınan veya süresi dolan kapalı)
drop policy if exists "msg_attachments_select_member" on public.message_attachments;
create policy "msg_attachments_select_member"
  on public.message_attachments for select to authenticated
  using (
    exists (
      select 1
      from public.messages m
      join public.conversation_members cm
        on cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
      where m.id = message_attachments.message_id
        and cm.left_at is null
        and m.unsent_at is null
        and (m.expires_at is null or m.expires_at > now())
        and m.created_at >= cm.visible_from_at
        and (cm.deleted_before_at is null or m.created_at > cm.deleted_before_at)
    )
  );

drop policy if exists "msg_attachments_insert_sender" on public.message_attachments;
create policy "msg_attachments_insert_sender"
  on public.message_attachments for insert to authenticated
  with check (
    exists (
      select 1 from public.messages m
      where m.id = message_attachments.message_id
        and m.sender_id = auth.uid()
        and m.conversation_id = message_attachments.conversation_id
    )
  );

-- message_reactions
drop policy if exists "msg_reactions_select_member" on public.message_reactions;
create policy "msg_reactions_select_member"
  on public.message_reactions for select to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_reactions.message_id
        and public.is_active_conversation_member(m.conversation_id, auth.uid())
        and m.unsent_at is null
        and (m.expires_at is null or m.expires_at > now())
    )
  );

drop policy if exists "msg_reactions_write_own" on public.message_reactions;
create policy "msg_reactions_write_own"
  on public.message_reactions for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.messages m
      where m.id = message_reactions.message_id
        and public.is_active_conversation_member(m.conversation_id, auth.uid())
        and m.unsent_at is null
        and (m.expires_at is null or m.expires_at > now())
    )
  );

-- message_receipts (SUNUCU TARAFLI GÖRÜLDÜ GİZLİLİĞİ: gizlilik kapalıysa karşı taraf sorgulayamaz!)
drop policy if exists "msg_receipts_select_privacy_enforced" on public.message_receipts;
create policy "msg_receipts_select_privacy_enforced"
  on public.message_receipts for select to authenticated
  using (
    auth.uid() = user_id
    or (
      exists (
        select 1
        from public.messages m
        join public.conversation_members cm_reader
          on cm_reader.conversation_id = m.conversation_id
         and cm_reader.user_id = message_receipts.user_id
        where m.id = message_receipts.message_id
          and public.is_active_conversation_member(m.conversation_id, auth.uid())
          -- Okuyucunun görüldü izni kapalıysa gizle
          and coalesce(
            cm_reader.read_receipts_override,
            (select s.show_read_receipts from public.user_message_settings s where s.user_id = message_receipts.user_id),
            true
          ) = true
          -- Sorgulayan kişinin kendi görüldü paylaşımı kapalıysa karşı tarafınkini de gizle
          and coalesce(
            (select cm_me.read_receipts_override from public.conversation_members cm_me where cm_me.conversation_id = m.conversation_id and cm_me.user_id = auth.uid()),
            (select s2.show_read_receipts from public.user_message_settings s2 where s2.user_id = auth.uid()),
            true
          ) = true
          -- Kabul edilmemiş mesaj isteğinde görüldü paylaşma
          and not exists (
            select 1 from public.message_requests mr
            where mr.conversation_id = m.conversation_id and mr.status in ('pending', 'spam')
          )
      )
    )
  );

-- message_user_hides
drop policy if exists "msg_hides_own" on public.message_user_hides;
create policy "msg_hides_own"
  on public.message_user_hides for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- conversation_pins
drop policy if exists "conv_pins_select_member" on public.conversation_pins;
create policy "conv_pins_select_member"
  on public.conversation_pins for select to authenticated
  using (public.is_active_conversation_member(conversation_id, auth.uid()));

drop policy if exists "conv_pins_write_member" on public.conversation_pins;
create policy "conv_pins_write_member"
  on public.conversation_pins for all to authenticated
  using (public.is_active_conversation_member(conversation_id, auth.uid()))
  with check (
    public.is_active_conversation_member(conversation_id, auth.uid())
    and auth.uid() = pinned_by
  );

-- notes (24 saatlik süre + karşılıklı takip veya kendi notu + engelli değilse)
drop policy if exists "notes_select_visible" on public.notes;
create policy "notes_select_visible"
  on public.notes for select to authenticated
  using (
    expires_at > now()
    and (
      auth.uid() = author_id
      or (
        not public.is_blocked_between(auth.uid(), author_id)
        and exists (
          select 1 from public.follows f1
          where f1.follower_id = auth.uid() and f1.following_id = notes.author_id
        )
        and exists (
          select 1 from public.follows f2
          where f2.follower_id = notes.author_id and f2.following_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "notes_write_own" on public.notes;
create policy "notes_write_own"
  on public.notes for all to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

-- call_sessions & call_participants
drop policy if exists "call_sessions_member" on public.call_sessions;
create policy "call_sessions_member"
  on public.call_sessions for all to authenticated
  using (public.is_active_conversation_member(conversation_id, auth.uid()))
  with check (public.is_active_conversation_member(conversation_id, auth.uid()));

drop policy if exists "call_participants_member" on public.call_participants;
create policy "call_participants_member"
  on public.call_participants for all to authenticated
  using (
    exists (
      select 1 from public.call_sessions cs
      where cs.id = call_participants.call_id
        and public.is_active_conversation_member(cs.conversation_id, auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.call_sessions cs
      where cs.id = call_participants.call_id
        and public.is_active_conversation_member(cs.conversation_id, auth.uid())
    )
  );

-- location_shares
drop policy if exists "location_shares_select_member" on public.location_shares;
create policy "location_shares_select_member"
  on public.location_shares for select to authenticated
  using (public.is_active_conversation_member(conversation_id, auth.uid()));

drop policy if exists "location_shares_write_own" on public.location_shares;
create policy "location_shares_write_own"
  on public.location_shares for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and public.is_active_conversation_member(conversation_id, auth.uid())
  );

-- user_custom_stickers
drop policy if exists "custom_stickers_own" on public.user_custom_stickers;
create policy "custom_stickers_own"
  on public.user_custom_stickers for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- chat_reports
drop policy if exists "chat_reports_own" on public.chat_reports;
create policy "chat_reports_own"
  on public.chat_reports for all to authenticated
  using (auth.uid() = reporter_id)
  with check (auth.uid() = reporter_id);

-- push_device_tokens
drop policy if exists "push_tokens_own" on public.push_device_tokens;
create policy "push_tokens_own"
  on public.push_device_tokens for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- chat_rate_limits (doğrudan istemci erişimi kapalı; yalnızca RPC kullanır)
drop policy if exists "rate_limits_deny_direct" on public.chat_rate_limits;
create policy "rate_limits_deny_direct"
  on public.chat_rate_limits for select to authenticated
  using (false);

-- ============================================================================
-- ÖZEL DEPOLAMA ALANI (PRIVATE BUCKET: chat-media)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 52428800, null)
on conflict (id) do update
set public = false,
    file_size_limit = 52428800;

-- Dosya yolu kuralı: "<conversation_id>/<user_id>/<dosya>" veya "cutouts/<user_id>/<dosya>"
drop policy if exists "chat_media_select_member" on storage.objects;
create policy "chat_media_select_member"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and (
      (
        (storage.foldername(name))[1] = 'cutouts'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or (
        (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        and public.is_active_conversation_member(((storage.foldername(name))[1])::uuid, auth.uid())
      )
    )
  );

drop policy if exists "chat_media_insert_member" on storage.objects;
create policy "chat_media_insert_member"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (
      (
        (storage.foldername(name))[1] = 'cutouts'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or (
        (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        and (storage.foldername(name))[2] = auth.uid()::text
        and public.is_active_conversation_member(((storage.foldername(name))[1])::uuid, auth.uid())
      )
    )
  );

drop policy if exists "chat_media_delete_owner" on storage.objects;
create policy "chat_media_delete_owner"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- ============================================================================
-- ATOMİK SUNUCU FONKSİYONLARI (RPC)
-- ============================================================================

-- A) Birebir Sohbet Oluştur veya Mevcut Olanı Getir (çift sohbet önlenir, engel & istek kuralları uygulanır)
create or replace function public.create_or_get_direct_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pair_key text;
  v_conv_id uuid;
  v_is_mutual boolean;
  v_who_can_req text;
  v_is_follower boolean;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if p_other_user_id is null or p_other_user_id = v_uid then
    raise exception 'INVALID_TARGET' using errcode = '22023';
  end if;
  if public.is_blocked_between(v_uid, p_other_user_id) then
    raise exception 'USER_BLOCKED' using errcode = '42501';
  end if;

  if v_uid::text < p_other_user_id::text then
    v_pair_key := v_uid::text || ':' || p_other_user_id::text;
  else
    v_pair_key := p_other_user_id::text || ':' || v_uid::text;
  end if;

  select id into v_conv_id
  from public.conversations
  where direct_pair_key = v_pair_key;

  if v_conv_id is not null then
    -- Kullanıcı daha önce arşivlediyse veya sildiyse aktif üye olarak kalır
    update public.conversation_members
    set is_archived = false, left_at = null
    where conversation_id = v_conv_id and user_id = v_uid;
    return v_conv_id;
  end if;

  -- Karşılıklı takip kontrolü
  select (
    exists(select 1 from public.follows where follower_id = v_uid and following_id = p_other_user_id)
    and exists(select 1 from public.follows where follower_id = p_other_user_id and following_id = v_uid)
  ) into v_is_mutual;

  if not v_is_mutual then
    select coalesce(who_can_request, 'everyone') into v_who_can_req
    from public.user_message_settings
    where user_id = p_other_user_id;
    v_who_can_req := coalesce(v_who_can_req, 'everyone');

    if v_who_can_req = 'nobody' then
      raise exception 'MESSAGE_REQUESTS_DISABLED' using errcode = '42501';
    end if;
    if v_who_can_req = 'followers' then
      select exists(
        select 1 from public.follows where follower_id = p_other_user_id and following_id = v_uid
      ) into v_is_follower;
      if not v_is_follower then
        raise exception 'MESSAGE_REQUESTS_FOLLOWERS_ONLY' using errcode = '42501';
      end if;
    end if;
  end if;

  insert into public.conversations (kind, direct_pair_key, created_by)
  values ('direct', v_pair_key, v_uid)
  on conflict (direct_pair_key) do update set updated_at = now()
  returning id into v_conv_id;

  insert into public.conversation_members (conversation_id, user_id, role, visible_from_at)
  values
    (v_conv_id, v_uid, 'member', now() - interval '1 second'),
    (v_conv_id, p_other_user_id, 'member', now() - interval '1 second')
  on conflict (conversation_id, user_id) do nothing;

  if not v_is_mutual then
    insert into public.message_requests (conversation_id, requester_id, recipient_id, status)
    values (v_conv_id, v_uid, p_other_user_id, 'pending')
    on conflict (conversation_id) do nothing;
  end if;

  return v_conv_id;
end;
$$;

grant execute on function public.create_or_get_direct_conversation(uuid) to authenticated;

-- B) Grup Sohbeti Oluştur (Maks 20 üye)
create or replace function public.create_group_conversation(
  p_title text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_title text := btrim(coalesce(p_title, ''));
  v_conv_id uuid;
  v_distinct_ids uuid[];
  v_member_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if char_length(v_clean_title) < 1 or char_length(v_clean_title) > 60 then
    raise exception 'INVALID_GROUP_TITLE' using errcode = '22023';
  end if;

  select array_agg(distinct uid) into v_distinct_ids
  from unnest(coalesce(p_member_ids, array[]::uuid[]) || array[v_uid]) as uid
  where uid is not null;

  if array_length(v_distinct_ids, 1) < 2 then
    raise exception 'MIN_GROUP_MEMBERS_2' using errcode = '22023';
  end if;
  if array_length(v_distinct_ids, 1) > 20 then
    raise exception 'MAX_GROUP_MEMBERS_20' using errcode = '23514';
  end if;

  insert into public.conversations (kind, title, created_by, invite_token, invite_enabled)
  values (
    'group',
    v_clean_title,
    v_uid,
    encode(gen_random_bytes(12), 'hex'),
    true
  )
  returning id into v_conv_id;

  foreach v_member_id in array v_distinct_ids loop
    if v_member_id = v_uid or not public.is_blocked_between(v_uid, v_member_id) then
      insert into public.conversation_members (conversation_id, user_id, role, visible_from_at)
      values (
        v_conv_id,
        v_member_id,
        case when v_member_id = v_uid then 'admin' else 'member' end,
        now()
      )
      on conflict (conversation_id, user_id) do nothing;
    end if;
  end loop;

  insert into public.messages (
    client_id, conversation_id, sender_id, message_type, body, metadata
  ) values (
    'sys-group-create-' || v_conv_id::text,
    v_conv_id,
    v_uid,
    'system',
    'Grup sohbeti oluşturuldu: ' || v_clean_title,
    jsonb_build_object('event', 'group_created', 'title', v_clean_title)
  );

  return v_conv_id;
end;
$$;

grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;

-- C) Atomik Mesaj Gönderme (Hız sınırı + Engel + İstek kuralları + Süreli TTL + Idempotent client_id)
create or replace function public.send_chat_message(
  p_conversation_id uuid,
  p_client_id text,
  p_message_type text default 'text',
  p_body text default '',
  p_reply_to_message_id uuid default null,
  p_forwarded_from_id uuid default null,
  p_is_forwarded boolean default false,
  p_shared_content_type text default null,
  p_shared_content_id text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.messages;
  v_inserted public.messages;
  v_conv public.conversations;
  v_req public.message_requests;
  v_other_uid uuid;
  v_recent_count integer;
  v_clean_body text := btrim(coalesce(p_body, ''));
  v_expires timestamptz;
  v_preview text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if not public.is_active_conversation_member(p_conversation_id, v_uid) then
    raise exception 'NOT_CONVERSATION_MEMBER' using errcode = '42501';
  end if;

  -- Idempotency: aynı client_id tekrar denenirse mevcut satırı döndür
  select * into v_existing
  from public.messages
  where conversation_id = p_conversation_id
    and sender_id = v_uid
    and client_id = p_client_id;
  if found then
    return v_existing;
  end if;

  -- Sunucu taraflı hız sınırı (son 10 saniyede maks 20 mesaj)
  select count(*) into v_recent_count
  from public.chat_rate_limits
  where user_id = v_uid
    and action = 'send_message'
    and created_at > now() - interval '10 seconds';
  if v_recent_count >= 20 then
    raise exception 'RATE_LIMIT_EXCEEDED' using errcode = '54000';
  end if;

  if p_message_type = 'text' and char_length(v_clean_body) = 0 then
    raise exception 'EMPTY_MESSAGE' using errcode = '22023';
  end if;

  select * into v_conv from public.conversations where id = p_conversation_id;

  -- Birebir sohbette engel ve mesaj isteği kuralları
  if v_conv.kind = 'direct' then
    select user_id into v_other_uid
    from public.conversation_members
    where conversation_id = p_conversation_id and user_id <> v_uid
    limit 1;

    if v_other_uid is not null and public.is_blocked_between(v_uid, v_other_uid) then
      raise exception 'USER_BLOCKED' using errcode = '42501';
    end if;

    select * into v_req
    from public.message_requests
    where conversation_id = p_conversation_id;

    if found and v_req.status in ('pending', 'spam', 'declined') then
      if v_req.status = 'declined' then
        raise exception 'REQUEST_DECLINED' using errcode = '42501';
      end if;
      if v_req.requester_id = v_uid then
        if p_message_type <> 'text' then
          raise exception 'REQUEST_TEXT_ONLY_BEFORE_ACCEPT' using errcode = '42501';
        end if;
        if v_req.sent_message_count >= 1 then
          raise exception 'REQUEST_SINGLE_MESSAGE_LIMIT' using errcode = '42501';
        end if;
        update public.message_requests
        set sent_message_count = sent_message_count + 1
        where conversation_id = p_conversation_id;
      else
        -- Alıcı yanıt verirse isteği otomatik kabul et
        update public.message_requests
        set status = 'accepted', responded_at = now()
        where conversation_id = p_conversation_id;
      end if;
    end if;
  end if;

  if v_conv.disappearing_ttl_seconds > 0 and p_message_type <> 'system' then
    v_expires := now() + make_interval(secs => v_conv.disappearing_ttl_seconds);
  end if;

  insert into public.messages (
    client_id, conversation_id, sender_id, message_type, body,
    reply_to_message_id, forwarded_from_id, is_forwarded,
    shared_content_type, shared_content_id, metadata, expires_at
  ) values (
    p_client_id, p_conversation_id, v_uid, p_message_type,
    case when p_message_type = 'text' then v_clean_body else coalesce(p_body, '') end,
    p_reply_to_message_id, p_forwarded_from_id, coalesce(p_is_forwarded, false),
    p_shared_content_type, p_shared_content_id, coalesce(p_metadata, '{}'::jsonb), v_expires
  )
  returning * into v_inserted;

  insert into public.chat_rate_limits (user_id, action) values (v_uid, 'send_message');

  v_preview := case p_message_type
    when 'image' then 'Fotoğraf'
    when 'media_group' then 'Fotoğraflar'
    when 'video' then 'Video'
    when 'voice' then 'Sesli mesaj'
    when 'gif' then 'GIF'
    when 'sticker' then 'Çıkartma'
    when 'cutout' then 'Kesim çıkartma'
    when 'music' then 'Müzik paylaştı'
    when 'reka_content' then 'Reka içeriği paylaştı'
    when 'location' then 'Konum paylaştı'
    when 'live_location' then 'Canlı konum paylaşıyor'
    when 'call' then 'Arama'
    else left(v_clean_body, 90)
  end;

  update public.conversations
  set last_message_at = v_inserted.created_at,
      last_message_preview = v_preview,
      updated_at = now()
  where id = p_conversation_id;

  -- Gönderen için okundu işaretini güncelle, alıcılar için arşiv/okunmadı temizle
  update public.conversation_members
  set last_read_at = v_inserted.created_at,
      marked_unread = false
  where conversation_id = p_conversation_id and user_id = v_uid;

  update public.conversation_members
  set marked_unread = false
  where conversation_id = p_conversation_id and user_id <> v_uid;

  return v_inserted;
end;
$$;

grant execute on function public.send_chat_message(
  uuid, text, text, text, uuid, uuid, boolean, text, text, jsonb
) to authenticated;

-- D) 15 Dakika Sunucu Kontrollü Metin Mesajı Düzenleme
create or replace function public.edit_chat_message(p_message_id uuid, p_new_body text)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_clean text := btrim(coalesce(p_new_body, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if char_length(v_clean) = 0 then
    raise exception 'EMPTY_MESSAGE' using errcode = '22023';
  end if;

  select * into v_msg from public.messages where id = p_message_id;
  if not found or v_msg.sender_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_msg.message_type <> 'text' then
    raise exception 'ONLY_TEXT_EDITABLE' using errcode = '22023';
  end if;
  if v_msg.unsent_at is not null then
    raise exception 'ALREADY_UNSENT' using errcode = '22023';
  end if;
  if now() - v_msg.created_at > interval '15 minutes' then
    raise exception 'EDIT_WINDOW_EXPIRED' using errcode = '42501';
  end if;

  update public.messages
  set body = v_clean, edited_at = now()
  where id = p_message_id
  returning * into v_msg;

  return v_msg;
end;
$$;

grant execute on function public.edit_chat_message(uuid, text) to authenticated;

-- E) Tüm Katılımcılardan Göndermeyi Geri Al (Arama, alıntı, medya ve ön izlemeden temizlenir)
create or replace function public.unsend_chat_message(p_message_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_paths text[];
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select * into v_msg from public.messages where id = p_message_id;
  if not found or v_msg.sender_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select coalesce(array_agg(storage_path), array[]::text[]) into v_paths
  from public.message_attachments
  where message_id = p_message_id;

  delete from public.message_attachments where message_id = p_message_id;
  delete from public.message_reactions where message_id = p_message_id;
  delete from public.conversation_pins where message_id = p_message_id;

  update public.messages
  set unsent_at = now(),
      body = '',
      shared_content_type = null,
      shared_content_id = null,
      metadata = '{}'::jsonb
  where id = p_message_id;

  update public.conversations
  set last_message_preview = 'Mesaj geri alındı',
      updated_at = now()
  where id = v_msg.conversation_id;

  return v_paths;
end;
$$;

grant execute on function public.unsend_chat_message(uuid) to authenticated;

-- F) Teslim Edildi & Görüldü Kaydı (Okunmamış sayısı ile karşıya görüldü paylaşımı ayrıdır!)
create or replace function public.mark_conversation_delivered(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_active_conversation_member(p_conversation_id, v_uid) then
    return;
  end if;

  insert into public.message_receipts (message_id, user_id, delivered_at, updated_at)
  select m.id, v_uid, now(), now()
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sender_id <> v_uid
    and m.unsent_at is null
    and (m.expires_at is null or m.expires_at > now())
  on conflict (message_id, user_id) do update
  set delivered_at = coalesce(public.message_receipts.delivered_at, now()),
      updated_at = now();
end;
$$;

grant execute on function public.mark_conversation_delivered(uuid) to authenticated;

create or replace function public.mark_messages_read(
  p_conversation_id uuid,
  p_message_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allow_receipt boolean;
  v_is_pending_req boolean;
begin
  if v_uid is null or not public.is_active_conversation_member(p_conversation_id, v_uid) then
    return;
  end if;

  -- Kişinin kendi okunmamış sayacı her zaman güncellenir
  update public.conversation_members
  set last_read_at = now(),
      marked_unread = false
  where conversation_id = p_conversation_id and user_id = v_uid;

  select exists(
    select 1 from public.message_requests
    where conversation_id = p_conversation_id and status in ('pending', 'spam')
  ) into v_is_pending_req;

  if v_is_pending_req then
    return;
  end if;

  select coalesce(
    cm.read_receipts_override,
    (select s.show_read_receipts from public.user_message_settings s where s.user_id = v_uid),
    true
  ) into v_allow_receipt
  from public.conversation_members cm
  where cm.conversation_id = p_conversation_id and cm.user_id = v_uid;

  if coalesce(v_allow_receipt, true) and p_message_ids is not null and array_length(p_message_ids, 1) > 0 then
    insert into public.message_receipts (message_id, user_id, delivered_at, read_at, updated_at)
    select m.id, v_uid, now(), now(), now()
    from public.messages m
    where m.id = any(p_message_ids)
      and m.conversation_id = p_conversation_id
      and m.sender_id <> v_uid
      and m.unsent_at is null
    on conflict (message_id, user_id) do update
    set delivered_at = coalesce(public.message_receipts.delivered_at, now()),
        read_at = coalesce(public.message_receipts.read_at, now()),
        updated_at = now();
  end if;
end;
$$;

grant execute on function public.mark_messages_read(uuid, uuid[]) to authenticated;

create or replace function public.mark_voice_played(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conv_id uuid;
  v_allow_receipt boolean;
begin
  if v_uid is null then return; end if;
  select conversation_id into v_conv_id from public.messages where id = p_message_id;
  if v_conv_id is null or not public.is_active_conversation_member(v_conv_id, v_uid) then
    return;
  end if;

  select coalesce(
    cm.read_receipts_override,
    (select s.show_read_receipts from public.user_message_settings s where s.user_id = v_uid),
    true
  ) into v_allow_receipt
  from public.conversation_members cm
  where cm.conversation_id = v_conv_id and cm.user_id = v_uid;

  if coalesce(v_allow_receipt, true) then
    insert into public.message_receipts (message_id, user_id, delivered_at, played_at, updated_at)
    values (p_message_id, v_uid, now(), now(), now())
    on conflict (message_id, user_id) do update
    set played_at = coalesce(public.message_receipts.played_at, now()),
        updated_at = now();
  end if;
end;
$$;

grant execute on function public.mark_voice_played(uuid) to authenticated;

-- G) Mesaj İsteği Yanıtlama (accept / decline / spam)
create or replace function public.respond_message_request(
  p_conversation_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  if p_action not in ('accept', 'decline', 'spam') then
    raise exception 'INVALID_ACTION' using errcode = '22023';
  end if;

  update public.message_requests
  set status = case p_action
        when 'accept' then 'accepted'
        when 'decline' then 'declined'
        else 'spam'
      end,
      responded_at = now()
  where conversation_id = p_conversation_id
    and recipient_id = v_uid;

  if p_action = 'decline' then
    update public.conversation_members
    set deleted_before_at = now()
    where conversation_id = p_conversation_id and user_id = v_uid;
  end if;
end;
$$;

grant execute on function public.respond_message_request(uuid, text) to authenticated;

-- H) Takma Ad & Süreli Mesaj Ayarları (Sistem Mesajıyla)
create or replace function public.set_conversation_nickname(
  p_conversation_id uuid,
  p_target_user_id uuid,
  p_nickname text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := btrim(coalesce(p_nickname, ''));
  v_actor_name text;
begin
  if v_uid is null or not public.is_active_conversation_member(p_conversation_id, v_uid) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.conversation_members
  set nickname = left(v_clean, 40)
  where conversation_id = p_conversation_id and user_id = p_target_user_id;

  select username into v_actor_name from public.profiles where id = v_uid;

  insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
  values (
    'sys-nick-' || gen_random_uuid()::text,
    p_conversation_id,
    v_uid,
    'system',
    case when v_clean = '' then '@' || coalesce(v_actor_name, 'kullanici') || ' takma adı kaldırdı.'
         else '@' || coalesce(v_actor_name, 'kullanici') || ' takma adı "' || left(v_clean, 40) || '" olarak değiştirdi.'
    end,
    jsonb_build_object('event', 'nickname_changed', 'target_user_id', p_target_user_id, 'nickname', left(v_clean, 40))
  );
end;
$$;

grant execute on function public.set_conversation_nickname(uuid, uuid, text) to authenticated;

create or replace function public.set_disappearing_messages(
  p_conversation_id uuid,
  p_ttl_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_actor_name text;
  v_label text;
begin
  if v_uid is null or not public.is_active_conversation_member(p_conversation_id, v_uid) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_ttl_seconds not in (0, 86400, 604800) then
    raise exception 'INVALID_TTL' using errcode = '22023';
  end if;

  update public.conversations
  set disappearing_ttl_seconds = p_ttl_seconds, updated_at = now()
  where id = p_conversation_id;

  select username into v_actor_name from public.profiles where id = v_uid;
  v_label := case p_ttl_seconds
    when 86400 then '24 saat'
    when 604800 then '7 gün'
    else 'kapalı'
  end;

  insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
  values (
    'sys-ttl-' || gen_random_uuid()::text,
    p_conversation_id,
    v_uid,
    'system',
    '@' || coalesce(v_actor_name, 'kullanici') || ' süreli mesajları ' || v_label || ' olarak ayarladı (yalnızca yeni mesajlar için geçerlidir).',
    jsonb_build_object('event', 'disappearing_changed', 'ttl_seconds', p_ttl_seconds)
  );
end;
$$;

grant execute on function public.set_disappearing_messages(uuid, integer) to authenticated;

-- I) Grup Üye Yönetimi & Davet Bağlantısı (Sunucu Yönetici Doğrulamalı)
create or replace function public.manage_group_member(
  p_conversation_id uuid,
  p_action text,
  p_target_user_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_member_count integer;
  v_new_token text;
  v_target_username text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_action = 'leave' then
    update public.conversation_members
    set left_at = now()
    where conversation_id = p_conversation_id and user_id = v_uid;

    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-leave-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      'Gruptan ayrıldı.',
      jsonb_build_object('event', 'member_left', 'user_id', v_uid)
    );
    return 'left';
  end if;

  -- Diğer tüm grup yönetim işlemleri yönetici yetkisi gerektirir
  if not public.is_conversation_admin(p_conversation_id, v_uid) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;

  if p_action = 'add' and p_target_user_id is not null then
    select count(*) into v_member_count
    from public.conversation_members
    where conversation_id = p_conversation_id and left_at is null;
    if v_member_count >= 20 then
      raise exception 'MAX_GROUP_MEMBERS_20' using errcode = '23514';
    end if;

    insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
    values (p_conversation_id, p_target_user_id, 'member', now(), null)
    on conflict (conversation_id, user_id) do update
    set left_at = null, visible_from_at = now();

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-add-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' gruba eklendi.',
      jsonb_build_object('event', 'member_added', 'user_id', p_target_user_id)
    );
    return 'added';
  elsif p_action = 'remove' and p_target_user_id is not null then
    update public.conversation_members
    set left_at = now()
    where conversation_id = p_conversation_id and user_id = p_target_user_id;

    select username into v_target_username from public.profiles where id = p_target_user_id;
    insert into public.messages (client_id, conversation_id, sender_id, message_type, body, metadata)
    values (
      'sys-rem-' || gen_random_uuid()::text,
      p_conversation_id,
      v_uid,
      'system',
      '@' || coalesce(v_target_username, 'kullanici') || ' gruptan çıkarıldı.',
      jsonb_build_object('event', 'member_removed', 'user_id', p_target_user_id)
    );
    return 'removed';
  elsif p_action = 'make_admin' and p_target_user_id is not null then
    update public.conversation_members
    set role = 'admin'
    where conversation_id = p_conversation_id and user_id = p_target_user_id and left_at is null;
    return 'promoted';
  elsif p_action = 'rotate_invite' then
    v_new_token := encode(gen_random_bytes(12), 'hex');
    update public.conversations
    set invite_token = v_new_token, invite_enabled = true, updated_at = now()
    where id = p_conversation_id;
    return v_new_token;
  elsif p_action = 'revoke_invite' then
    update public.conversations
    set invite_enabled = false, invite_token = null, updated_at = now()
    where id = p_conversation_id;
    return 'revoked';
  end if;

  return 'noop';
end;
$$;

grant execute on function public.manage_group_member(uuid, text, uuid) to authenticated;

create or replace function public.join_group_by_invite(p_invite_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conv_id uuid;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select id into v_conv_id
  from public.conversations
  where invite_token = p_invite_token and invite_enabled = true and kind = 'group';

  if v_conv_id is null then
    raise exception 'INVALID_OR_REVOKED_INVITE' using errcode = 'P0002';
  end if;

  select count(*) into v_count
  from public.conversation_members
  where conversation_id = v_conv_id and left_at is null;
  if v_count >= 20 then
    raise exception 'MAX_GROUP_MEMBERS_20' using errcode = '23514';
  end if;

  insert into public.conversation_members (conversation_id, user_id, role, visible_from_at, left_at)
  values (v_conv_id, v_uid, 'member', now(), null)
  on conflict (conversation_id, user_id) do update
  set left_at = null, visible_from_at = now();

  return v_conv_id;
end;
$$;

grant execute on function public.join_group_by_invite(text) to authenticated;

-- J) Süresi Dolan Süreli Mesajlar, Notlar & Canlı Konumları Temizleyen Sunucu Görevi
create or replace function public.purge_expired_chat_content()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expired_paths text[];
  v_deleted_msgs integer := 0;
  v_deleted_notes integer := 0;
  v_stopped_locs integer := 0;
begin
  select coalesce(array_agg(ma.storage_path), array[]::text[]) into v_expired_paths
  from public.message_attachments ma
  join public.messages m on m.id = ma.message_id
  where m.expires_at is not null and m.expires_at <= now();

  delete from public.messages where expires_at is not null and expires_at <= now();
  get diagnostics v_deleted_msgs = row_count;

  delete from public.notes where expires_at <= now();
  get diagnostics v_deleted_notes = row_count;

  update public.location_shares
  set stopped_at = now(), is_live = false
  where is_live = true and expires_at is not null and expires_at <= now();
  get diagnostics v_stopped_locs = row_count;

  delete from public.chat_rate_limits where created_at < now() - interval '1 hour';

  return jsonb_build_object(
    'deleted_messages', v_deleted_msgs,
    'deleted_notes', v_deleted_notes,
    'stopped_live_locations', v_stopped_locs,
    'orphan_storage_paths', v_expired_paths
  );
end;
$$;

-- Realtime yayınını mesajlaşma tabloları için etkinleştir (idempotent)
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'messages', 'message_reactions', 'message_receipts',
    'conversations', 'conversation_members', 'message_requests',
    'notes', 'call_sessions', 'location_shares', 'user_presence'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', v_tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
