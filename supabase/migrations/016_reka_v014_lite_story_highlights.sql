-- ============================================================================
-- Reka 0.1.4 Lite - Hikâye Öne Çıkanlar (Story Highlights)
-- ============================================================================
-- Kurallar:
-- - Her kullanıcı en fazla 10 öne çıkan oluşturabilir.
-- - Her öne çıkan en fazla 70 hikâye tutabilir.
-- - Öne çıkan kapak görseli ve adı düzenlenebilir.
-- - Öne çıkan medyaları herkese açık post-media bucket'ında saklandığı için
--   24 saat geçse bile profil ziyaretçileri tarafından görüntülenebilir.
-- ============================================================================

create table if not exists public.story_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Öne Çıkanlar',
  cover_url text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_story_highlights_user_pos
  on public.story_highlights (user_id, position asc, created_at desc);

create table if not exists public.story_highlight_items (
  id uuid primary key default gen_random_uuid(),
  highlight_id uuid not null references public.story_highlights(id) on delete cascade,
  story_id text not null,
  media_url text not null,
  storage_path text not null default '',
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  filter_name text not null default 'none',
  elements jsonb not null default '[]'::jsonb,
  caption text not null default '',
  music_label text not null default '',
  story_created_at timestamptz not null default now(),
  position integer not null default 0,
  added_at timestamptz not null default now(),
  unique (highlight_id, story_id)
);

create index if not exists idx_story_highlight_items_hl_pos
  on public.story_highlight_items (highlight_id, position asc, added_at asc);

-- Maksimum 10 öne çıkan / kullanıcı sınırı
create or replace function public.enforce_max_story_highlights()
returns trigger
language plpgsql
as $$
declare
  current_count integer;
begin
  select count(*) into current_count
  from public.story_highlights
  where user_id = new.user_id;

  if current_count >= 10 then
    raise exception 'En fazla 10 öne çıkan oluşturabilirsin.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_max_story_highlights on public.story_highlights;
create trigger trg_enforce_max_story_highlights
before insert on public.story_highlights
for each row
execute function public.enforce_max_story_highlights();

-- Maksimum 70 hikâye / öne çıkan sınırı
create or replace function public.enforce_max_story_highlight_items()
returns trigger
language plpgsql
as $$
declare
  current_count integer;
begin
  select count(*) into current_count
  from public.story_highlight_items
  where highlight_id = new.highlight_id;

  if current_count >= 70 then
    raise exception 'Bir öne çıkana en fazla 70 hikâye ekleyebilirsin.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_max_story_highlight_items on public.story_highlight_items;
create trigger trg_enforce_max_story_highlight_items
before insert on public.story_highlight_items
for each row
execute function public.enforce_max_story_highlight_items();

-- RLS Politikaları
alter table public.story_highlights enable row level security;
alter table public.story_highlight_items enable row level security;

drop policy if exists story_highlights_select_all on public.story_highlights;
create policy story_highlights_select_all
on public.story_highlights
for select
to authenticated
using (true);

drop policy if exists story_highlights_insert_own on public.story_highlights;
create policy story_highlights_insert_own
on public.story_highlights
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists story_highlights_update_own on public.story_highlights;
create policy story_highlights_update_own
on public.story_highlights
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists story_highlights_delete_own on public.story_highlights;
create policy story_highlights_delete_own
on public.story_highlights
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists story_highlight_items_select_all on public.story_highlight_items;
create policy story_highlight_items_select_all
on public.story_highlight_items
for select
to authenticated
using (true);

drop policy if exists story_highlight_items_insert_own on public.story_highlight_items;
create policy story_highlight_items_insert_own
on public.story_highlight_items
for insert
to authenticated
with check (
  exists (
    select 1 from public.story_highlights h
    where h.id = highlight_id and h.user_id = auth.uid()
  )
);

drop policy if exists story_highlight_items_update_own on public.story_highlight_items;
create policy story_highlight_items_update_own
on public.story_highlight_items
for update
to authenticated
using (
  exists (
    select 1 from public.story_highlights h
    where h.id = highlight_id and h.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.story_highlights h
    where h.id = highlight_id and h.user_id = auth.uid()
  )
);

drop policy if exists story_highlight_items_delete_own on public.story_highlight_items;
create policy story_highlight_items_delete_own
on public.story_highlight_items
for delete
to authenticated
using (
  exists (
    select 1 from public.story_highlights h
    where h.id = highlight_id and h.user_id = auth.uid()
  )
);
