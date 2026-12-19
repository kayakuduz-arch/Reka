-- ============================================================================
-- Reka 0.1.4 Lite - Gerçek Reks İzlenme / Oynatılma Sayacı
-- ============================================================================
-- Her gerçek video oynatımında atomik olarak posts.views_count alanını artırır.
-- ============================================================================

alter table public.posts
  add column if not exists views_count integer not null default 0;

create or replace function public.increment_post_view(target_post_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_views integer;
begin
  update public.posts
  set views_count = coalesce(views_count, 0) + 1
  where id = target_post_id
  returning views_count into new_views;

  return coalesce(new_views, 0);
end;
$$;

grant execute on function public.increment_post_view(uuid) to authenticated;
