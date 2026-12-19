-- ============================================================================
-- Reka 0.1.4 Alpha — Sohbet Temaları Genişletmesi (Uzak Galaksi)
-- Non-destructive migration on top of 001..059
-- ============================================================================

alter table public.conversations
  drop constraint if exists conversations_theme_check;

alter table public.conversations
  add constraint conversations_theme_check
  check (
    theme in (
      'mecnun_buz',
      'antik_harita',
      'kanli_ay_dehseti',
      'kuzey_isiklari',
      'yilan',
      'neon_sehri',
      'oyunbaz',
      'gece_tozu',
      'gece_vakti',
      'sonsuzluk',
      'viking',
      'kontrol',
      'gun_batimi',
      'parca',
      'ozgurluk',
      'direnis',
      'cennet_parlakligi',
      'yanlis_son',
      'sakin_gece',
      'paramparca',
      'yin_yang',
      'kitsune',
      'okyanus',
      'backrooms',
      'hello_kity_aski',
      'buzul_parcaciklar',
      'tutulma',
      'yanan_ferman',
      'mahkumiyet',
      'mezuniyet',
      'sarmasik',
      'petek',
      'korsan',
      'kahve',
      'mercan',
      'misir',
      'kizil_ejder',
      'yeni_yil',
      'hayal',
      'uzak_uzay',
      'uzak_galaksi',
      'sisli_mavi',
      'gok_mavisi',
      'celik_gece',
      'inci_sade'
    )
  );

alter table public.conversation_members
  drop constraint if exists conversation_members_theme_override_check;

alter table public.conversation_members
  add constraint conversation_members_theme_override_check
  check (
    theme_override is null
    or theme_override in (
      'mecnun_buz',
      'antik_harita',
      'kanli_ay_dehseti',
      'kuzey_isiklari',
      'yilan',
      'neon_sehri',
      'oyunbaz',
      'gece_tozu',
      'gece_vakti',
      'sonsuzluk',
      'viking',
      'kontrol',
      'gun_batimi',
      'parca',
      'ozgurluk',
      'direnis',
      'cennet_parlakligi',
      'yanlis_son',
      'sakin_gece',
      'paramparca',
      'yin_yang',
      'kitsune',
      'okyanus',
      'backrooms',
      'hello_kity_aski',
      'buzul_parcaciklar',
      'tutulma',
      'yanan_ferman',
      'mahkumiyet',
      'mezuniyet',
      'sarmasik',
      'petek',
      'korsan',
      'kahve',
      'mercan',
      'misir',
      'kizil_ejder',
      'yeni_yil',
      'hayal',
      'uzak_uzay',
      'uzak_galaksi',
      'sisli_mavi',
      'gok_mavisi',
      'celik_gece',
      'inci_sade'
    )
  );

alter table public.user_message_settings
  drop constraint if exists user_message_settings_default_theme_check;

alter table public.user_message_settings
  add constraint user_message_settings_default_theme_check
  check (
    default_theme in (
      'mecnun_buz',
      'antik_harita',
      'kanli_ay_dehseti',
      'kuzey_isiklari',
      'yilan',
      'neon_sehri',
      'oyunbaz',
      'gece_tozu',
      'gece_vakti',
      'sonsuzluk',
      'viking',
      'kontrol',
      'gun_batimi',
      'parca',
      'ozgurluk',
      'direnis',
      'cennet_parlakligi',
      'yanlis_son',
      'sakin_gece',
      'paramparca',
      'yin_yang',
      'kitsune',
      'okyanus',
      'backrooms',
      'hello_kity_aski',
      'buzul_parcaciklar',
      'tutulma',
      'yanan_ferman',
      'mahkumiyet',
      'mezuniyet',
      'sarmasik',
      'petek',
      'korsan',
      'kahve',
      'mercan',
      'misir',
      'kizil_ejder',
      'yeni_yil',
      'hayal',
      'uzak_uzay',
      'uzak_galaksi',
      'sisli_mavi',
      'gok_mavisi',
      'celik_gece',
      'inci_sade'
    )
  );
