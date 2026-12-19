-- ============================================================================
-- Reka 0.1.4 Lite — Hikâye Arşivi RLS (Sadece sahibi kendi süresi dolmuş hikâyelerini görebilir)
-- ============================================================================

drop policy if exists "stories_select_active" on public.stories;
create policy "stories_select_active"
  on public.stories for select
  to authenticated
  using (expires_at > now() or auth.uid() = author_id);
