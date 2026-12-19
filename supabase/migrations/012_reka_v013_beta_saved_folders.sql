-- ============================================================================
-- Reka 0.1.3 Beta — Kaydetme Klasörleri (Saved Folders)
-- ============================================================================

create table if not exists public.saved_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_saved_folders_user_lower_name
  on public.saved_folders (user_id, lower(trim(name)));

create index if not exists idx_saved_folders_user_created
  on public.saved_folders (user_id, created_at desc);

create table if not exists public.saved_folder_items (
  folder_id uuid not null references public.saved_folders(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (folder_id, post_id)
);

create index if not exists idx_saved_folder_items_user_folder
  on public.saved_folder_items (user_id, folder_id, created_at desc);

-- ============================================================================
-- RLS Politikaları (yalnızca klasör sahibi okuyup düzenleyebilir)
-- ============================================================================
alter table public.saved_folders enable row level security;
alter table public.saved_folder_items enable row level security;

drop policy if exists "saved_folders_own_all" on public.saved_folders;
create policy "saved_folders_own_all"
  on public.saved_folders for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "saved_folder_items_own_all" on public.saved_folder_items;
create policy "saved_folder_items_own_all"
  on public.saved_folder_items for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
