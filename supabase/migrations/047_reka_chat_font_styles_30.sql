-- ============================================================================
-- Reka 0.1.4 Alpha — 30 Mesaj Yazım Türü (font_family genişletmesi)
-- Non-destructive migration on top of 001..046
-- ============================================================================

alter table public.user_message_settings
  drop constraint if exists user_message_settings_font_family_check;

alter table public.user_message_settings
  add constraint user_message_settings_font_family_check
  check (
    font_family in (
      'default',
      'rounded',
      'serif',
      'modern',
      'signature',
      'editor',
      'editor_italic',
      'poster',
      'bubble',
      'deco',
      'squeeze',
      'typewriter',
      'strong',
      'elegant',
      'handwriting',
      'calligraphy',
      'kalam',
      'cinema',
      'roman',
      'code',
      'space_grotesk',
      'space_mono',
      'soft_pastel',
      'geometric',
      'arcade',
      'book',
      'minimal_wide',
      'avant_garde',
      'soft_bold',
      'poetic'
    )
  );
