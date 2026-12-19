-- ============================================================================
-- Reka 0.1.4 Alpha — Profil Tema Şarkısı
-- Non-destructive migration on top of 001..018
-- ============================================================================

alter table public.profiles
  add column if not exists theme_song text not null default '';
