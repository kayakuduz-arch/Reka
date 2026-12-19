-- ============================================================================
-- Reka 0.1.4 Alpha — Profil Bannerı (Kapak Arka Planı)
-- Non-destructive migration on top of 001..019
-- ============================================================================

alter table public.profiles
  add column if not exists banner_path text;
