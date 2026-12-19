-- ============================================================================
-- Reka 0.1.3 Beta — Bildirimler & Kategori Bazlı Bildirim Tercihleri (RLS + Realtime)
-- Çift kayıt engelleme (dedupe_key), kategori tercihleri ve güvenli RLS kuralları.
-- ============================================================================

-- 1. Bildirimler Tablosu
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  category text not null check (
    category in ('likes', 'comments', 'followers', 'stories', 'groups', 'collabs', 'calls')
  ),
  notif_type text not null check (
    notif_type in (
      'follow_request',
      'follow',
      'group_added',
      'collab_invite',
      'collab_accepted',
      'post_like',
      'post_comment',
      'comment_reply',
      'comment_like',
      'story_like',
      'story_comment',
      'mention',
      'missed_call'
    )
  ),
  title text not null default '',
  body text not null default '',
  post_id uuid references public.posts(id) on delete cascade,
  story_id uuid references public.stories(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  comment_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  dedupe_key text,
  is_read boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists notifications_recipient_dedupe_uidx
  on public.notifications (recipient_id, dedupe_key)
  where dedupe_key is not null;

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc)
  where is_deleted = false;

-- 2. Kategori Bazlı Bildirim Tercihleri Tablosu
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  likes boolean not null default true,
  comments boolean not null default true,
  followers boolean not null default true,
  stories boolean not null default true,
  groups boolean not null default true,
  collabs boolean not null default true,
  calls boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 3. RLS Güvenlik Kuralları
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;

-- Kullanıcı yalnızca kendi bildirimlerini görebilir
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select to authenticated
  using (recipient_id = auth.uid());

-- Oturum açmış kullanıcı başkasının adına sahte aktör olmadan bildirim oluşturabilir (kendine değil)
drop policy if exists "notifications_insert_actor" on public.notifications;
create policy "notifications_insert_actor"
  on public.notifications for insert to authenticated
  with check (
    actor_id = auth.uid()
    and recipient_id <> auth.uid()
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = recipient_id and b.blocked_id = auth.uid())
         or (b.blocker_id = auth.uid() and b.blocked_id = recipient_id)
    )
  );

-- Kullanıcı yalnızca kendi bildirimlerini okundu/silindi işaretleyebilir
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- Kullanıcı yalnızca kendi bildirimlerini silebilir
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
  on public.notifications for delete to authenticated
  using (recipient_id = auth.uid());

-- Bildirim tercihleri yalnızca kullanıcının kendisine aittir
drop policy if exists "notif_prefs_own" on public.notification_preferences;
create policy "notif_prefs_own"
  on public.notification_preferences for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 4. Realtime yayınına ekle
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array['notifications', 'notification_preferences'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', v_tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
