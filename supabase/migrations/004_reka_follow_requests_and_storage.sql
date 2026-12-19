-- ============================================================================
-- Reka 0.1.3 — Takip İstekleri, Takipçi Çıkarma & Genişletilmiş Medya MIME Desteği
-- Non-destructive migration on top of 001..003
-- ============================================================================

-- 1. Optional private-account flag on profiles (enables follow requests flow)
alter table public.profiles
  add column if not exists is_private boolean not null default false;

-- 2. Allow a user to remove someone from their own followers list (× button)
drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own"
  on public.follows for delete
  to authenticated
  using (auth.uid() = follower_id or auth.uid() = following_id);

-- 3. Follow requests table (pending requests -> "İstek Gönderildi")
create table if not exists public.follow_requests (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (requester_id, target_id),
  constraint follow_requests_no_self_chk check (requester_id <> target_id)
);

create index if not exists follow_requests_target_idx
  on public.follow_requests (target_id, created_at desc);

create index if not exists follow_requests_requester_idx
  on public.follow_requests (requester_id, created_at desc);

alter table public.follow_requests enable row level security;

drop policy if exists "follow_requests_select_involved" on public.follow_requests;
create policy "follow_requests_select_involved"
  on public.follow_requests for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = target_id);

drop policy if exists "follow_requests_insert_requester" on public.follow_requests;
create policy "follow_requests_insert_requester"
  on public.follow_requests for insert
  to authenticated
  with check (auth.uid() = requester_id and requester_id <> target_id);

drop policy if exists "follow_requests_delete_involved" on public.follow_requests;
create policy "follow_requests_delete_involved"
  on public.follow_requests for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = target_id);

-- 4. Atomic RPC: accept a pending follow request
create or replace function public.accept_follow_request(p_requester_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  delete from public.follow_requests
  where requester_id = p_requester_id
    and target_id = v_uid;

  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.follows (follower_id, following_id)
  values (p_requester_id, v_uid)
  on conflict do nothing;
end;
$$;

grant execute on function public.accept_follow_request(uuid) to authenticated;

-- 5. Broaden Storage bucket MIME types so Android devices (HEIC/HEIF/JPG/MOV/3GP/octet-stream) never fail upload
update storage.buckets
set allowed_mime_types = null,
    file_size_limit = 52428800
where id in ('avatars', 'post-media', 'story-media');
