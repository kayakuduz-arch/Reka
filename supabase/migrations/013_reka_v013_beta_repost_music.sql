-- ============================================================================
-- Reka 0.1.3 Beta — Repostlara Şarkı Ekleme Desteği (music_label)
-- ============================================================================

alter table public.post_reposts
  add column if not exists music_label text not null default '';
