/**
 * İçerik Üreticisi Stüdyosu — 100 Özel Görsel Filtre/Efekt,
 * 104 Ekstra Yazı Stili (toplam 115), 36 Ekstra Renk Paleti ve 8 Ekstra Metin Efekti.
 */

export type CreatorFilterCategory =
  | 'Sinema'
  | 'Neon & Siber'
  | 'Retro & Film'
  | 'Doğa & Işık'
  | 'Pastel & Rüya'
  | 'Karanlık & Gotik'
  | 'Sanat & Duotone';

export type CreatorFontCategory =
  | 'Sinema & Afiş'
  | 'Lüks & Editoryal'
  | 'El Yazısı & İmza'
  | 'Siber & Fütüristik'
  | 'Retro & Piksel'
  | 'Sokak & Çizgi'
  | 'Minimal & Modern'
  | 'Sanat & Gotik';

export interface CreatorExtraFilterDef {
  id: string;
  label: string;
  category: CreatorFilterCategory;
  cssFilter: string;
  overlayTint?: string;
  swatchGradient: string;
  isCreatorOnly: true;
}

export interface CreatorExtraFontDef {
  id: string;
  label: string;
  category?: CreatorFontCategory;
  fontFamily: string;
  fontWeight: number;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: string;
  textTransform?: 'none' | 'uppercase';
  defaultTextShadow?: string;
  defaultTextStroke?: string;
  isCreatorOnly: true;
}

export interface CreatorExtraColorDef {
  label: string;
  value: string;
  isCreatorOnly: true;
}

export interface CreatorExtraTextEffectDef {
  id: string;
  label: string;
  isCreatorOnly: true;
}

// 100 Benzersiz İçerik Üreticisi Filtre & Efekt Koleksiyonu
export const CREATOR_FILTERS_100: CreatorExtraFilterDef[] = [
  // 1. SİNEMA (15)
  { id: 'cr_imax_teal', label: 'IMAX Teal', category: 'Sinema', cssFilter: 'contrast(1.26) saturate(1.12) hue-rotate(-14deg) brightness(0.95)', overlayTint: 'rgba(12, 86, 108, 0.16)', swatchGradient: 'linear-gradient(135deg, #0d4b5e, #e29b54)', isCreatorOnly: true },
  { id: 'cr_anamorfik', label: 'Anamorfik', category: 'Sinema', cssFilter: 'contrast(1.22) saturate(0.92) brightness(0.96) sepia(0.08)', overlayTint: 'rgba(26, 62, 118, 0.14)', swatchGradient: 'linear-gradient(135deg, #1b3664, #d69c6c)', isCreatorOnly: true },
  { id: 'cr_blade_amber', label: 'Amber Distopya', category: 'Sinema', cssFilter: 'contrast(1.3) saturate(1.24) sepia(0.32) hue-rotate(-18deg)', overlayTint: 'rgba(245, 130, 32, 0.16)', swatchGradient: 'linear-gradient(135deg, #5e2709, #f59e0b)', isCreatorOnly: true },
  { id: 'cr_dune_kum', label: 'Çöl Kumu', category: 'Sinema', cssFilter: 'sepia(0.46) contrast(1.18) saturate(1.12) brightness(1.02)', overlayTint: 'rgba(218, 170, 98, 0.16)', swatchGradient: 'linear-gradient(135deg, #7c5228, #e8c382)', isCreatorOnly: true },
  { id: 'cr_matrix_yesil', label: 'Siber Matris', category: 'Sinema', cssFilter: 'contrast(1.28) saturate(1.15) hue-rotate(68deg) brightness(0.9)', overlayTint: 'rgba(16, 185, 129, 0.16)', swatchGradient: 'linear-gradient(135deg, #064e3b, #34d399)', isCreatorOnly: true },
  { id: 'cr_oskar_mono', label: 'Oskar S&B', category: 'Sinema', cssFilter: 'grayscale(1) contrast(1.52) brightness(0.94)', overlayTint: 'rgba(15, 23, 42, 0.08)', swatchGradient: 'linear-gradient(135deg, #09090b, #d4d4d8)', isCreatorOnly: true },
  { id: 'cr_nordik_gerilim', label: 'Nordik Gerilim', category: 'Sinema', cssFilter: 'saturate(0.54) contrast(1.24) brightness(0.94) hue-rotate(16deg)', overlayTint: 'rgba(51, 88, 114, 0.18)', swatchGradient: 'linear-gradient(135deg, #1e3a4c, #9bb9cc)', isCreatorOnly: true },
  { id: 'cr_hollywood_altin', label: 'Altın Galaksi', category: 'Sinema', cssFilter: 'brightness(1.06) contrast(1.16) saturate(1.22) sepia(0.18)', overlayTint: 'rgba(251, 191, 36, 0.12)', swatchGradient: 'linear-gradient(135deg, #78350f, #fde68a)', isCreatorOnly: true },
  { id: 'cr_gece_polisiye', label: 'Gece Polisiye', category: 'Sinema', cssFilter: 'contrast(1.34) brightness(0.84) saturate(0.88) hue-rotate(24deg)', overlayTint: 'rgba(30, 58, 138, 0.22)', swatchGradient: 'linear-gradient(135deg, #0f172a, #3b82f6)', isCreatorOnly: true },
  { id: 'cr_belgesel_dogal', label: 'Belgesel HDR', category: 'Sinema', cssFilter: 'contrast(1.18) saturate(1.18) brightness(1.03)', swatchGradient: 'linear-gradient(135deg, #1e293b, #38bdf8)', isCreatorOnly: true },
  { id: 'cr_kizil_perde', label: 'Kızıl Perde', category: 'Sinema', cssFilter: 'contrast(1.24) saturate(1.28) hue-rotate(-26deg) brightness(0.94)', overlayTint: 'rgba(185, 28, 28, 0.16)', swatchGradient: 'linear-gradient(135deg, #7f1d1d, #f87171)', isCreatorOnly: true },
  { id: 'cr_paris_romantik', label: 'Paris Klasiği', category: 'Sinema', cssFilter: 'contrast(1.05) sepia(0.24) saturate(0.96) brightness(1.05)', overlayTint: 'rgba(244, 180, 195, 0.14)', swatchGradient: 'linear-gradient(135deg, #9d5c63, #f3d5c0)', isCreatorOnly: true },
  { id: 'cr_tokyo_gecesi', label: 'Tokyo Gecesi', category: 'Sinema', cssFilter: 'contrast(1.28) saturate(1.38) hue-rotate(-10deg) brightness(0.92)', overlayTint: 'rgba(99, 102, 241, 0.16)', swatchGradient: 'linear-gradient(135deg, #1e1b4b, #ec4899)', isCreatorOnly: true },
  { id: 'cr_western_toz', label: 'Western Tozu', category: 'Sinema', cssFilter: 'sepia(0.52) contrast(1.22) brightness(0.95) saturate(0.9)', overlayTint: 'rgba(180, 120, 60, 0.16)', swatchGradient: 'linear-gradient(135deg, #5c3a21, #d4a373)', isCreatorOnly: true },
  { id: 'cr_gumus_ekran', label: 'Gümüş Ekran', category: 'Sinema', cssFilter: 'grayscale(0.88) contrast(1.32) brightness(1.02) sepia(0.1)', swatchGradient: 'linear-gradient(135deg, #27272a, #e4e4e7)', isCreatorOnly: true },

  // 2. NEON & SİBER (15)
  { id: 'cr_siber_mor', label: 'Siber Mor', category: 'Neon & Siber', cssFilter: 'contrast(1.28) saturate(1.65) hue-rotate(-32deg)', overlayTint: 'rgba(139, 92, 246, 0.2)', swatchGradient: 'linear-gradient(135deg, #4c1d95, #c084fc)', isCreatorOnly: true },
  { id: 'cr_elektrik_camgobegi', label: 'Elektrik Cyan', category: 'Neon & Siber', cssFilter: 'contrast(1.24) saturate(1.55) hue-rotate(155deg) brightness(1.02)', overlayTint: 'rgba(6, 182, 212, 0.18)', swatchGradient: 'linear-gradient(135deg, #083344, #22d3ee)', isCreatorOnly: true },
  { id: 'cr_synthwave_84', label: 'Synthwave 84', category: 'Neon & Siber', cssFilter: 'contrast(1.32) saturate(1.78) hue-rotate(-44deg) brightness(0.98)', overlayTint: 'rgba(236, 72, 153, 0.2)', swatchGradient: 'linear-gradient(135deg, #312e81, #f43f5e)', isCreatorOnly: true },
  { id: 'cr_plazma_pembe', label: 'Plazma Pembe', category: 'Neon & Siber', cssFilter: 'contrast(1.2) saturate(1.6) hue-rotate(-58deg) brightness(1.04)', overlayTint: 'rgba(244, 114, 182, 0.2)', swatchGradient: 'linear-gradient(135deg, #831843, #f9a8d4)', isCreatorOnly: true },
  { id: 'cr_lazer_limon', label: 'Lazer Limon', category: 'Neon & Siber', cssFilter: 'contrast(1.26) saturate(1.68) hue-rotate(42deg) brightness(1.05)', overlayTint: 'rgba(132, 204, 22, 0.16)', swatchGradient: 'linear-gradient(135deg, #365314, #bef264)', isCreatorOnly: true },
  { id: 'cr_ultraviyole', label: 'Ultraviyole', category: 'Neon & Siber', cssFilter: 'contrast(1.36) saturate(1.8) hue-rotate(245deg) brightness(0.94)', overlayTint: 'rgba(109, 40, 217, 0.22)', swatchGradient: 'linear-gradient(135deg, #2e1065, #a78bfa)', isCreatorOnly: true },
  { id: 'cr_hologram', label: 'Hologram', category: 'Neon & Siber', cssFilter: 'contrast(1.16) saturate(1.5) hue-rotate(190deg) brightness(1.08)', overlayTint: 'rgba(56, 189, 248, 0.18)', swatchGradient: 'linear-gradient(135deg, #06b6d4, #e879f9)', isCreatorOnly: true },
  { id: 'cr_neon_turuncu', label: 'Neon Alev', category: 'Neon & Siber', cssFilter: 'contrast(1.3) saturate(1.7) hue-rotate(-18deg) brightness(1.02)', overlayTint: 'rgba(249, 115, 22, 0.18)', swatchGradient: 'linear-gradient(135deg, #7c2d12, #fb923c)', isCreatorOnly: true },
  { id: 'cr_arkad_mavi', label: 'Arkad Mavi', category: 'Neon & Siber', cssFilter: 'contrast(1.32) saturate(1.58) hue-rotate(205deg) brightness(0.95)', overlayTint: 'rgba(37, 99, 235, 0.2)', swatchGradient: 'linear-gradient(135deg, #172554, #60a5fa)', isCreatorOnly: true },
  { id: 'cr_dijital_glitch', label: 'Dijital Nabız', category: 'Neon & Siber', cssFilter: 'contrast(1.42) saturate(1.75) hue-rotate(115deg) brightness(0.96)', overlayTint: 'rgba(20, 184, 166, 0.16)', swatchGradient: 'linear-gradient(135deg, #0f766e, #f472b6)', isCreatorOnly: true },
  { id: 'cr_kizil_lazer', label: 'Kızıl Lazer', category: 'Neon & Siber', cssFilter: 'contrast(1.38) saturate(1.85) hue-rotate(-36deg) brightness(0.92)', overlayTint: 'rgba(220, 38, 38, 0.2)', swatchGradient: 'linear-gradient(135deg, #450a0a, #ef4444)', isCreatorOnly: true },
  { id: 'cr_hiper_turkuaz', label: 'Hiper Turkuaz', category: 'Neon & Siber', cssFilter: 'contrast(1.22) saturate(1.62) hue-rotate(138deg) brightness(1.04)', overlayTint: 'rgba(45, 212, 191, 0.18)', swatchGradient: 'linear-gradient(135deg, #115e59, #5eead4)', isCreatorOnly: true },
  { id: 'cr_elektron_altin', label: 'Elektron Altın', category: 'Neon & Siber', cssFilter: 'contrast(1.28) saturate(1.64) hue-rotate(12deg) brightness(1.06)', overlayTint: 'rgba(234, 179, 8, 0.16)', swatchGradient: 'linear-gradient(135deg, #713f12, #fde047)', isCreatorOnly: true },
  { id: 'cr_vapor_dalga', label: 'Vapor Dalga', category: 'Neon & Siber', cssFilter: 'contrast(1.12) saturate(1.52) hue-rotate(278deg) brightness(1.05)', overlayTint: 'rgba(192, 132, 252, 0.2)', swatchGradient: 'linear-gradient(135deg, #22d3ee, #c084fc)', isCreatorOnly: true },
  { id: 'cr_gece_disko', label: 'Gece Disko', category: 'Neon & Siber', cssFilter: 'contrast(1.35) saturate(1.9) hue-rotate(-22deg) brightness(0.96)', overlayTint: 'rgba(168, 85, 247, 0.18)', swatchGradient: 'linear-gradient(135deg, #581c87, #fb7185)', isCreatorOnly: true },

  // 3. RETRO & FİLM (15)
  { id: 'cr_kodak_portra', label: 'Portra 400', category: 'Retro & Film', cssFilter: 'contrast(1.06) saturate(1.14) sepia(0.14) brightness(1.04)', overlayTint: 'rgba(255, 224, 182, 0.12)', swatchGradient: 'linear-gradient(135deg, #a67c52, #f5dec0)', isCreatorOnly: true },
  { id: 'cr_fuji_velvia', label: 'Velvia 50', category: 'Retro & Film', cssFilter: 'contrast(1.22) saturate(1.42) brightness(0.99) hue-rotate(4deg)', overlayTint: 'rgba(34, 197, 94, 0.08)', swatchGradient: 'linear-gradient(135deg, #15803d, #f59e0b)', isCreatorOnly: true },
  { id: 'cr_vhs_1992', label: 'VHS 1992', category: 'Retro & Film', cssFilter: 'contrast(0.94) saturate(1.26) sepia(0.24) hue-rotate(-12deg) brightness(1.02)', overlayTint: 'rgba(196, 140, 220, 0.16)', swatchGradient: 'linear-gradient(135deg, #4a3a6a, #e2a4b8)', isCreatorOnly: true },
  { id: 'cr_super8', label: 'Super 8mm', category: 'Retro & Film', cssFilter: 'contrast(1.18) sepia(0.42) saturate(1.15) brightness(0.96)', overlayTint: 'rgba(234, 179, 8, 0.14)', swatchGradient: 'linear-gradient(135deg, #78350f, #fcd34d)', isCreatorOnly: true },
  { id: 'cr_ilford_hp5', label: 'Ilford HP5', category: 'Retro & Film', cssFilter: 'grayscale(1) contrast(1.26) brightness(1.02)', swatchGradient: 'linear-gradient(135deg, #18181b, #a1a1aa)', isCreatorOnly: true },
  { id: 'cr_cinestill_800', label: 'CineStill 800T', category: 'Retro & Film', cssFilter: 'contrast(1.2) saturate(1.18) hue-rotate(12deg) brightness(0.95)', overlayTint: 'rgba(14, 165, 233, 0.14)', swatchGradient: 'linear-gradient(135deg, #0c4a6e, #fb7185)', isCreatorOnly: true },
  { id: 'cr_eski_kartpostal', label: 'Kartpostal 70', category: 'Retro & Film', cssFilter: 'sepia(0.58) contrast(0.96) brightness(1.06) saturate(0.86)', overlayTint: 'rgba(254, 240, 199, 0.18)', swatchGradient: 'linear-gradient(135deg, #926c4c, #fef3c7)', isCreatorOnly: true },
  { id: 'cr_lomo_lc', label: 'Lomo LC-A', category: 'Retro & Film', cssFilter: 'contrast(1.34) saturate(1.48) brightness(0.95) hue-rotate(-6deg)', overlayTint: 'rgba(220, 38, 38, 0.1)', swatchGradient: 'linear-gradient(135deg, #7f1d1d, #fbbf24)', isCreatorOnly: true },
  { id: 'cr_kaset_soluk', label: 'Kaset Soluk', category: 'Retro & Film', cssFilter: 'contrast(0.86) brightness(1.1) saturate(0.76) sepia(0.2)', overlayTint: 'rgba(203, 213, 225, 0.16)', swatchGradient: 'linear-gradient(135deg, #64748b, #e2e8f0)', isCreatorOnly: true },
  { id: 'cr_agfa_vista', label: 'Agfa Vista', category: 'Retro & Film', cssFilter: 'contrast(1.14) saturate(1.28) hue-rotate(-8deg) brightness(1.03)', overlayTint: 'rgba(251, 146, 60, 0.1)', swatchGradient: 'linear-gradient(135deg, #c2410c, #fde047)', isCreatorOnly: true },
  { id: 'cr_instax_sicak', label: 'Instax Sıcak', category: 'Retro & Film', cssFilter: 'contrast(0.96) brightness(1.08) sepia(0.18) saturate(1.06)', overlayTint: 'rgba(255, 237, 213, 0.16)', swatchGradient: 'linear-gradient(135deg, #d97706, #ffedd5)', isCreatorOnly: true },
  { id: 'cr_daguerre', label: 'Antika Plak', category: 'Retro & Film', cssFilter: 'grayscale(0.9) sepia(0.45) contrast(1.28) brightness(0.92)', overlayTint: 'rgba(120, 90, 60, 0.16)', swatchGradient: 'linear-gradient(135deg, #3f2e21, #b69d84)', isCreatorOnly: true },
  { id: 'cr_analog_yesil', label: 'Analog Yeşil', category: 'Retro & Film', cssFilter: 'contrast(1.1) saturate(0.86) hue-rotate(36deg) sepia(0.16)', overlayTint: 'rgba(52, 211, 153, 0.12)', swatchGradient: 'linear-gradient(135deg, #065f46, #a7f3d0)', isCreatorOnly: true },
  { id: 'cr_camcorder_2000', label: 'DV Cam 2000', category: 'Retro & Film', cssFilter: 'contrast(1.12) saturate(1.18) hue-rotate(8deg) brightness(1.04)', overlayTint: 'rgba(96, 165, 250, 0.12)', swatchGradient: 'linear-gradient(135deg, #1d4ed8, #bfdbfe)', isCreatorOnly: true },
  { id: 'cr_sepya_kadife', label: 'Sepya Kadife', category: 'Retro & Film', cssFilter: 'sepia(0.76) contrast(1.14) brightness(0.92) saturate(1.05)', overlayTint: 'rgba(146, 64, 14, 0.14)', swatchGradient: 'linear-gradient(135deg, #451a03, #d97706)', isCreatorOnly: true },

  // 4. DOĞA & IŞIK (15)
  { id: 'cr_yagmur_ormani', label: 'Yağmur Ormanı', category: 'Doğa & Işık', cssFilter: 'contrast(1.16) saturate(1.36) hue-rotate(24deg) brightness(0.96)', overlayTint: 'rgba(16, 185, 129, 0.14)', swatchGradient: 'linear-gradient(135deg, #064e3b, #4ade80)', isCreatorOnly: true },
  { id: 'cr_safak_isigi', label: 'Şafak Işığı', category: 'Doğa & Işık', cssFilter: 'brightness(1.1) contrast(1.04) saturate(1.22) sepia(0.16)', overlayTint: 'rgba(253, 186, 116, 0.16)', swatchGradient: 'linear-gradient(135deg, #ea580c, #fef08a)', isCreatorOnly: true },
  { id: 'cr_akdeniz_mavi', label: 'Akdeniz Mavisi', category: 'Doğa & Işık', cssFilter: 'brightness(1.06) contrast(1.12) saturate(1.34) hue-rotate(6deg)', overlayTint: 'rgba(14, 165, 233, 0.14)', swatchGradient: 'linear-gradient(135deg, #0369a1, #7dd3fc)', isCreatorOnly: true },
  { id: 'cr_sonbahar_bakir', label: 'Sonbahar Bakır', category: 'Doğa & Işık', cssFilter: 'contrast(1.14) saturate(1.38) sepia(0.28) hue-rotate(-14deg)', overlayTint: 'rgba(217, 119, 6, 0.14)', swatchGradient: 'linear-gradient(135deg, #9a3412, #fbbf24)', isCreatorOnly: true },
  { id: 'cr_buzul_berrak', label: 'Buzul Berrak', category: 'Doğa & Işık', cssFilter: 'brightness(1.12) contrast(1.1) saturate(0.84) hue-rotate(18deg)', overlayTint: 'rgba(186, 230, 253, 0.18)', swatchGradient: 'linear-gradient(135deg, #0284c7, #e0f2fe)', isCreatorOnly: true },
  { id: 'cr_kuzey_isigi', label: 'Kuzey Işığı', category: 'Doğa & Işık', cssFilter: 'contrast(1.22) saturate(1.42) hue-rotate(95deg) brightness(0.96)', overlayTint: 'rgba(52, 211, 153, 0.18)', swatchGradient: 'linear-gradient(135deg, #0f766e, #818cf8)', isCreatorOnly: true },
  { id: 'cr_gunes_optu', label: 'Güneş Öpücüğü', category: 'Doğa & Işık', cssFilter: 'brightness(1.12) saturate(1.32) sepia(0.2) contrast(1.06)', overlayTint: 'rgba(250, 204, 21, 0.14)', swatchGradient: 'linear-gradient(135deg, #ca8a04, #fef08a)', isCreatorOnly: true },
  { id: 'cr_tropik_mercan', label: 'Tropik Mercan', category: 'Doğa & Işık', cssFilter: 'contrast(1.12) saturate(1.45) hue-rotate(-10deg) brightness(1.04)', overlayTint: 'rgba(251, 113, 133, 0.14)', swatchGradient: 'linear-gradient(135deg, #e11d48, #38bdf8)', isCreatorOnly: true },
  { id: 'cr_dag_sisi', label: 'Dağ Sisi', category: 'Doğa & Işık', cssFilter: 'brightness(1.08) contrast(0.88) saturate(0.68) hue-rotate(12deg)', overlayTint: 'rgba(203, 213, 225, 0.2)', swatchGradient: 'linear-gradient(135deg, #475569, #e2e8f0)', isCreatorOnly: true },
  { id: 'cr_zeytin_bahcesi', label: 'Zeytin Bahçesi', category: 'Doğa & Işık', cssFilter: 'contrast(1.08) saturate(0.92) sepia(0.22) hue-rotate(28deg)', overlayTint: 'rgba(101, 163, 13, 0.12)', swatchGradient: 'linear-gradient(135deg, #3f6212, #d9f99d)', isCreatorOnly: true },
  { id: 'cr_lavanta_tarlasi', label: 'Lavanta Tarlası', category: 'Doğa & Işık', cssFilter: 'brightness(1.06) contrast(1.04) saturate(1.24) hue-rotate(-24deg)', overlayTint: 'rgba(167, 139, 250, 0.16)', swatchGradient: 'linear-gradient(135deg, #6d28d9, #ddd6fe)', isCreatorOnly: true },
  { id: 'cr_sahil_esintisi', label: 'Sahil Esintisi', category: 'Doğa & Işık', cssFilter: 'brightness(1.1) contrast(1.02) saturate(1.18) hue-rotate(4deg)', overlayTint: 'rgba(125, 211, 252, 0.14)', swatchGradient: 'linear-gradient(135deg, #0ea5e9, #fde68a)', isCreatorOnly: true },
  { id: 'cr_okyanus_derin', label: 'Okyanus Derin', category: 'Doğa & Işık', cssFilter: 'contrast(1.24) saturate(1.2) brightness(0.9) hue-rotate(185deg)', overlayTint: 'rgba(12, 74, 110, 0.22)', swatchGradient: 'linear-gradient(135deg, #082f49, #0ea5e9)', isCreatorOnly: true },
  { id: 'cr_altin_basak', label: 'Altın Başak', category: 'Doğa & Işık', cssFilter: 'brightness(1.08) sepia(0.32) saturate(1.28) contrast(1.08)', overlayTint: 'rgba(245, 158, 11, 0.14)', swatchGradient: 'linear-gradient(135deg, #b45309, #fde68a)', isCreatorOnly: true },
  { id: 'cr_yagmur_sonrasi', label: 'Yağmur Sonrası', category: 'Doğa & Işık', cssFilter: 'contrast(1.18) saturate(1.12) brightness(0.98) hue-rotate(14deg)', overlayTint: 'rgba(56, 189, 248, 0.12)', swatchGradient: 'linear-gradient(135deg, #334155, #38bdf8)', isCreatorOnly: true },

  // 5. PASTEL & RÜYA (14)
  { id: 'cr_pamuk_seker', label: 'Pamuk Şeker', category: 'Pastel & Rüya', cssFilter: 'brightness(1.14) contrast(0.88) saturate(1.12)', overlayTint: 'rgba(249, 168, 212, 0.18)', swatchGradient: 'linear-gradient(135deg, #f472b6, #93c5fd)', isCreatorOnly: true },
  { id: 'cr_seftali_ruya', label: 'Şeftali Rüya', category: 'Pastel & Rüya', cssFilter: 'brightness(1.12) contrast(0.92) saturate(1.16) sepia(0.14)', overlayTint: 'rgba(253, 186, 116, 0.18)', swatchGradient: 'linear-gradient(135deg, #fb923c, #fed7aa)', isCreatorOnly: true },
  { id: 'cr_nane_kremasi', label: 'Nane Kreması', category: 'Pastel & Rüya', cssFilter: 'brightness(1.12) contrast(0.9) saturate(1.02) hue-rotate(18deg)', overlayTint: 'rgba(110, 231, 183, 0.18)', swatchGradient: 'linear-gradient(135deg, #34d399, #d1fae5)', isCreatorOnly: true },
  { id: 'cr_leylak_bulut', label: 'Leylak Bulut', category: 'Pastel & Rüya', cssFilter: 'brightness(1.12) contrast(0.9) saturate(1.1) hue-rotate(-20deg)', overlayTint: 'rgba(196, 181, 253, 0.2)', swatchGradient: 'linear-gradient(135deg, #a78bfa, #ede9fe)', isCreatorOnly: true },
  { id: 'cr_bebek_mavi', label: 'Bebek Mavisi', category: 'Pastel & Rüya', cssFilter: 'brightness(1.14) contrast(0.88) saturate(0.96) hue-rotate(12deg)', overlayTint: 'rgba(147, 197, 253, 0.18)', swatchGradient: 'linear-gradient(135deg, #60a5fa, #dbeafe)', isCreatorOnly: true },
  { id: 'cr_vanilya_latte', label: 'Vanilya Latte', category: 'Pastel & Rüya', cssFilter: 'brightness(1.1) contrast(0.92) sepia(0.24) saturate(0.88)', overlayTint: 'rgba(254, 243, 199, 0.18)', swatchGradient: 'linear-gradient(135deg, #d6b892, #fef9c3)', isCreatorOnly: true },
  { id: 'cr_sakura_esinti', label: 'Sakura Esinti', category: 'Pastel & Rüya', cssFilter: 'brightness(1.14) contrast(0.92) saturate(1.15) hue-rotate(-14deg)', overlayTint: 'rgba(251, 207, 232, 0.22)', swatchGradient: 'linear-gradient(135deg, #f9a8d4, #fce7f3)', isCreatorOnly: true },
  { id: 'cr_inci_parilti', label: 'İnci Parıltı', category: 'Pastel & Rüya', cssFilter: 'brightness(1.16) contrast(0.94) saturate(0.78)', overlayTint: 'rgba(241, 245, 249, 0.22)', swatchGradient: 'linear-gradient(135deg, #cbd5e1, #ffffff)', isCreatorOnly: true },
  { id: 'cr_limon_sorbe', label: 'Limon Sorbe', category: 'Pastel & Rüya', cssFilter: 'brightness(1.14) contrast(0.92) saturate(1.18) hue-rotate(8deg)', overlayTint: 'rgba(254, 240, 138, 0.18)', swatchGradient: 'linear-gradient(135deg, #facc15, #fef9c3)', isCreatorOnly: true },
  { id: 'cr_gul_suyu', label: 'Gül Suyu', category: 'Pastel & Rüya', cssFilter: 'brightness(1.08) contrast(0.94) saturate(1.14) sepia(0.1)', overlayTint: 'rgba(244, 114, 182, 0.16)', swatchGradient: 'linear-gradient(135deg, #e879f9, #fbcfe8)', isCreatorOnly: true },
  { id: 'cr_bulut_ustu', label: 'Bulut Üstü', category: 'Pastel & Rüya', cssFilter: 'brightness(1.18) contrast(0.84) saturate(0.86)', overlayTint: 'rgba(224, 242, 254, 0.22)', swatchGradient: 'linear-gradient(135deg, #93c5fd, #f8fafc)', isCreatorOnly: true },
  { id: 'cr_makaron_karisik', label: 'Makaron', category: 'Pastel & Rüya', cssFilter: 'brightness(1.12) contrast(0.92) saturate(1.24) hue-rotate(-8deg)', overlayTint: 'rgba(232, 121, 249, 0.12)', swatchGradient: 'linear-gradient(135deg, #f472b6, #6ee7b7)', isCreatorOnly: true },
  { id: 'cr_krem_karamel', label: 'Krem Karamel', category: 'Pastel & Rüya', cssFilter: 'brightness(1.08) contrast(0.95) sepia(0.28) saturate(1.04)', overlayTint: 'rgba(251, 191, 36, 0.14)', swatchGradient: 'linear-gradient(135deg, #b45309, #fef3c7)', isCreatorOnly: true },
  { id: 'cr_melek_tozu', label: 'Melek Tozu', category: 'Pastel & Rüya', cssFilter: 'brightness(1.16) contrast(0.9) saturate(0.92) hue-rotate(6deg)', overlayTint: 'rgba(233, 213, 255, 0.2)', swatchGradient: 'linear-gradient(135deg, #c4b5fd, #fdf4ff)', isCreatorOnly: true },

  // 6. KARANLIK & GOTİK (13)
  { id: 'cr_obsidyen_gece', label: 'Obsidyen Gece', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.42) brightness(0.78) saturate(0.72)', overlayTint: 'rgba(15, 23, 42, 0.24)', swatchGradient: 'linear-gradient(135deg, #020617, #334155)', isCreatorOnly: true },
  { id: 'cr_kanli_ay', label: 'Kanlı Ay', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.38) brightness(0.82) saturate(1.42) hue-rotate(-28deg)', overlayTint: 'rgba(153, 27, 27, 0.24)', swatchGradient: 'linear-gradient(135deg, #450a0a, #dc2626)', isCreatorOnly: true },
  { id: 'cr_gotik_katedral', label: 'Gotik Katedral', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.36) brightness(0.84) saturate(0.45) sepia(0.14)', overlayTint: 'rgba(30, 27, 75, 0.22)', swatchGradient: 'linear-gradient(135deg, #1e1b4b, #64748b)', isCreatorOnly: true },
  { id: 'cr_gece_yarisi_mavi', label: 'Gece Yarısı', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.3) brightness(0.8) saturate(0.9) hue-rotate(210deg)', overlayTint: 'rgba(15, 23, 62, 0.26)', swatchGradient: 'linear-gradient(135deg, #020617, #1d4ed8)', isCreatorOnly: true },
  { id: 'cr_kara_kadife', label: 'Kara Kadife', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.46) brightness(0.82) saturate(0.62)', overlayTint: 'rgba(59, 7, 100, 0.2)', swatchGradient: 'linear-gradient(135deg, #18181b, #581c87)', isCreatorOnly: true },
  { id: 'cr_dumanli_kuvars', label: 'Dumanlı Kuvars', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.24) brightness(0.86) saturate(0.42) sepia(0.18)', overlayTint: 'rgba(63, 63, 70, 0.22)', swatchGradient: 'linear-gradient(135deg, #27272a, #71717a)', isCreatorOnly: true },
  { id: 'cr_vampir_yakut', label: 'Vampir Yakut', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.4) brightness(0.8) saturate(1.28) hue-rotate(-38deg)', overlayTint: 'rgba(136, 19, 55, 0.24)', swatchGradient: 'linear-gradient(135deg, #4c0519, #be123c)', isCreatorOnly: true },
  { id: 'cr_zehirli_zumrut', label: 'Zehirli Zümrüt', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.36) brightness(0.82) saturate(1.24) hue-rotate(78deg)', overlayTint: 'rgba(6, 78, 59, 0.26)', swatchGradient: 'linear-gradient(135deg, #022c22, #10b981)', isCreatorOnly: true },
  { id: 'cr_golge_kral', label: 'Gölge Kral', category: 'Karanlık & Gotik', cssFilter: 'grayscale(0.7) contrast(1.5) brightness(0.76)', overlayTint: 'rgba(9, 9, 11, 0.24)', swatchGradient: 'linear-gradient(135deg, #09090b, #52525b)', isCreatorOnly: true },
  { id: 'cr_firtina_bulutu', label: 'Fırtına Bulutu', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.34) brightness(0.84) saturate(0.58) hue-rotate(24deg)', overlayTint: 'rgba(30, 41, 59, 0.24)', swatchGradient: 'linear-gradient(135deg, #0f172a, #475569)', isCreatorOnly: true },
  { id: 'cr_kuzgun_tuyu', label: 'Kuzgun Tüyü', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.44) brightness(0.8) saturate(0.5) hue-rotate(190deg)', overlayTint: 'rgba(17, 24, 39, 0.24)', swatchGradient: 'linear-gradient(135deg, #030712, #374151)', isCreatorOnly: true },
  { id: 'cr_karanlik_bronz', label: 'Karanlık Bronz', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.32) brightness(0.84) sepia(0.38) saturate(0.9)', overlayTint: 'rgba(69, 26, 3, 0.24)', swatchGradient: 'linear-gradient(135deg, #291408, #92400e)', isCreatorOnly: true },
  { id: 'cr_tutulma_halkasi', label: 'Tutulma', category: 'Karanlık & Gotik', cssFilter: 'contrast(1.48) brightness(0.76) saturate(1.1) sepia(0.2)', overlayTint: 'rgba(234, 88, 12, 0.14)', swatchGradient: 'linear-gradient(135deg, #09090b, #ea580c)', isCreatorOnly: true },

  // 7. SANAT & DUOTONE (13) -> Toplam 15+15+15+15+14+13+13 = 100!
  { id: 'cr_kizilotesi', label: 'Kızılötesi', category: 'Sanat & Duotone', cssFilter: 'contrast(1.3) saturate(2.1) hue-rotate(-145deg)', overlayTint: 'rgba(225, 29, 72, 0.18)', swatchGradient: 'linear-gradient(135deg, #be123c, #fda4af)', isCreatorOnly: true },
  { id: 'cr_termal_isi', label: 'Termal Isı', category: 'Sanat & Duotone', cssFilter: 'contrast(1.45) saturate(2.4) hue-rotate(165deg) brightness(1.04)', overlayTint: 'rgba(249, 115, 22, 0.14)', swatchGradient: 'linear-gradient(135deg, #2563eb, #ef4444)', isCreatorOnly: true },
  { id: 'cr_negatif_sanat', label: 'Film Negatif', category: 'Sanat & Duotone', cssFilter: 'invert(0.92) contrast(1.15) saturate(1.2)', swatchGradient: 'linear-gradient(135deg, #f8fafc, #0f172a)', isCreatorOnly: true },
  { id: 'cr_pop_art', label: 'Pop Art', category: 'Sanat & Duotone', cssFilter: 'contrast(1.55) saturate(2.2) brightness(1.06)', overlayTint: 'rgba(250, 204, 21, 0.1)', swatchGradient: 'linear-gradient(135deg, #f43f5e, #facc15)', isCreatorOnly: true },
  { id: 'cr_manga_murekkep', label: 'Manga Mürekkep', category: 'Sanat & Duotone', cssFilter: 'grayscale(1) contrast(2.2) brightness(1.08)', swatchGradient: 'linear-gradient(135deg, #000000, #ffffff)', isCreatorOnly: true },
  { id: 'cr_altin_varak', label: 'Altın Varak', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.65) sepia(0.85) contrast(1.3) saturate(1.8) brightness(1.02)', overlayTint: 'rgba(234, 179, 8, 0.18)', swatchGradient: 'linear-gradient(135deg, #854d0e, #fef08a)', isCreatorOnly: true },
  { id: 'cr_safir_duotone', label: 'Safir Duotone', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.8) sepia(0.5) hue-rotate(188deg) saturate(2.4) contrast(1.24)', overlayTint: 'rgba(37, 99, 235, 0.2)', swatchGradient: 'linear-gradient(135deg, #1e3a8a, #60a5fa)', isCreatorOnly: true },
  { id: 'cr_ametist_duotone', label: 'Ametist Duotone', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.8) sepia(0.5) hue-rotate(242deg) saturate(2.4) contrast(1.22)', overlayTint: 'rgba(124, 58, 237, 0.2)', swatchGradient: 'linear-gradient(135deg, #4c1d95, #c084fc)', isCreatorOnly: true },
  { id: 'cr_yakut_duotone', label: 'Yakut Duotone', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.8) sepia(0.5) hue-rotate(-48deg) saturate(2.5) contrast(1.24)', overlayTint: 'rgba(225, 29, 72, 0.2)', swatchGradient: 'linear-gradient(135deg, #881337, #fb7185)', isCreatorOnly: true },
  { id: 'cr_zumrut_duotone', label: 'Zümrüt Duotone', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.8) sepia(0.5) hue-rotate(96deg) saturate(2.3) contrast(1.22)', overlayTint: 'rgba(5, 150, 105, 0.2)', swatchGradient: 'linear-gradient(135deg, #064e3b, #34d399)', isCreatorOnly: true },
  { id: 'cr_suluboya', label: 'Suluboya', category: 'Sanat & Duotone', cssFilter: 'contrast(0.94) saturate(1.48) brightness(1.1) blur(0.35px)', overlayTint: 'rgba(244, 180, 220, 0.14)', swatchGradient: 'linear-gradient(135deg, #38bdf8, #f472b6)', isCreatorOnly: true },
  { id: 'cr_prizma_isik', label: 'Prizma Işık', category: 'Sanat & Duotone', cssFilter: 'contrast(1.2) saturate(1.72) hue-rotate(55deg) brightness(1.06)', overlayTint: 'rgba(168, 85, 247, 0.14)', swatchGradient: 'linear-gradient(135deg, #22d3ee, #facc15)', isCreatorOnly: true },
  { id: 'cr_krom_metal', label: 'Krom Metal', category: 'Sanat & Duotone', cssFilter: 'grayscale(0.92) contrast(1.68) brightness(1.05)', overlayTint: 'rgba(148, 163, 184, 0.14)', swatchGradient: 'linear-gradient(135deg, #334155, #f1f5f9)', isCreatorOnly: true },
];

export const CREATOR_FILTER_CATEGORIES: CreatorFilterCategory[] = [
  'Sinema',
  'Neon & Siber',
  'Retro & Film',
  'Doğa & Işık',
  'Pastel & Rüya',
  'Karanlık & Gotik',
  'Sanat & Duotone',
];

// 104 Ekstra İçerik Üreticisi Yazı Stili (+11 standart = toplam 115 farklı yazı stili)
export const CREATOR_EXTRA_FONTS: CreatorExtraFontDef[] = [
  // 1. SİNEMA & AFİŞ (15)
  { id: 'cr_cinema_wide', label: 'Sinema Geniş', category: 'Sinema & Afiş', fontFamily: "'Montserrat', sans-serif", fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_magazine_bold', label: 'Dergi Kapağı', category: 'Sinema & Afiş', fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400, letterSpacing: '0.06em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_headline_italic', label: 'Manşet İtalik', category: 'Sinema & Afiş', fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.05em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_bebas_poster', label: 'Bebas Afiş', category: 'Sinema & Afiş', fontFamily: "'Bebas Neue', sans-serif", fontWeight: 400, letterSpacing: '0.1em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_staatliches_block', label: 'Dev Blok', category: 'Sinema & Afiş', fontFamily: "'Staatliches', sans-serif", fontWeight: 400, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_teko_tall', label: 'Uzun Manşet', category: 'Sinema & Afiş', fontFamily: "'Teko', sans-serif", fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_barlow_sprint', label: 'Hızlı Başlık', category: 'Sinema & Afiş', fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontStyle: 'italic', letterSpacing: '0.04em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_archivo_impact', label: 'Ağır Manşet', category: 'Sinema & Afiş', fontFamily: "'Archivo Black', sans-serif", fontWeight: 400, letterSpacing: '-0.02em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_russo_arena', label: 'Arena Güç', category: 'Sinema & Afiş', fontFamily: "'Russo One', sans-serif", fontWeight: 400, letterSpacing: '0.05em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_alfa_slab', label: 'Kalın Slab', category: 'Sinema & Afiş', fontFamily: "'Alfa Slab One', serif", fontWeight: 400, letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_black_ops', label: 'Askeri Şablon', category: 'Sinema & Afiş', fontFamily: "'Black Ops One', sans-serif", fontWeight: 400, letterSpacing: '0.05em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_unbounded_wide', label: 'Geniş Ekran', category: 'Sinema & Afiş', fontFamily: "'Unbounded', sans-serif", fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_syne_avant', label: 'Avangart', category: 'Sinema & Afiş', fontFamily: "'Syne', sans-serif", fontWeight: 800, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_imax_shadow', label: 'IMAX Gölge', category: 'Sinema & Afiş', fontFamily: "'Bebas Neue', sans-serif", fontWeight: 400, letterSpacing: '0.18em', textTransform: 'uppercase', defaultTextShadow: '0 6px 18px rgba(0,0,0,0.92), 0 2px 0 rgba(0,0,0,0.85)', isCreatorOnly: true },
  { id: 'cr_trailer_outline', label: 'Fragman Kontur', category: 'Sinema & Afiş', fontFamily: "'Anton', sans-serif", fontWeight: 400, letterSpacing: '0.12em', textTransform: 'uppercase', defaultTextStroke: '1.2px rgba(0,0,0,0.9)', defaultTextShadow: '0 4px 12px rgba(0,0,0,0.65)', isCreatorOnly: true },

  // 2. LÜKS & EDİTORYAL (15)
  { id: 'cr_royal_serif', label: 'Kraliyet Serif', category: 'Lüks & Editoryal', fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_luxury_gold', label: 'Lüks Altın', category: 'Lüks & Editoryal', fontFamily: "'Playfair Display', serif", fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', defaultTextShadow: '0 0 12px rgba(245,158,11,0.65), 0 2px 6px rgba(0,0,0,0.6)', isCreatorOnly: true },
  { id: 'cr_cinzel_roman', label: 'Roma Anıtı', category: 'Lüks & Editoryal', fontFamily: "'Cinzel', serif", fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_cinzel_crown', label: 'Taç Süsleme', category: 'Lüks & Editoryal', fontFamily: "'Cinzel Decorative', serif", fontWeight: 700, letterSpacing: '0.08em', isCreatorOnly: true },
  { id: 'cr_bodoni_vogue', label: 'Vogue Moda', category: 'Lüks & Editoryal', fontFamily: "'Bodoni Moda', serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_bodoni_caps', label: 'Moda Kapak', category: 'Lüks & Editoryal', fontFamily: "'Bodoni Moda', serif", fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_abril_glam', label: 'Abril Klasik', category: 'Lüks & Editoryal', fontFamily: "'Abril Fatface', serif", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_dm_serif_lux', label: 'Editör İtalik', category: 'Lüks & Editoryal', fontFamily: "'DM Serif Display', serif", fontWeight: 400, fontStyle: 'italic', letterSpacing: '0.01em', isCreatorOnly: true },
  { id: 'cr_fraunces_soft', label: 'Yumuşak Serif', category: 'Lüks & Editoryal', fontFamily: "'Fraunces', serif", fontWeight: 700, letterSpacing: '-0.01em', isCreatorOnly: true },
  { id: 'cr_yeseva_art', label: 'Yeseva Zarif', category: 'Lüks & Editoryal', fontFamily: "'Yeseva One', serif", fontWeight: 400, letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_prata_fine', label: 'İnce Porselen', category: 'Lüks & Editoryal', fontFamily: "'Prata', serif", fontWeight: 400, letterSpacing: '0.06em', isCreatorOnly: true },
  { id: 'cr_baskerville_ed', label: 'Baskerville', category: 'Lüks & Editoryal', fontFamily: "'Libre Baskerville', serif", fontWeight: 700, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_vollkorn_noble', label: 'Asil Roman', category: 'Lüks & Editoryal', fontFamily: "'Vollkorn', serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_spectral_poet', label: 'Şiir Dizesi', category: 'Lüks & Editoryal', fontFamily: "'Spectral', serif", fontWeight: 600, fontStyle: 'italic', letterSpacing: '0.05em', isCreatorOnly: true },
  { id: 'cr_soft_book', label: 'Kitap Zarif', category: 'Lüks & Editoryal', fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontStyle: 'italic', letterSpacing: '0.03em', isCreatorOnly: true },

  // 3. EL YAZISI & İMZA (16)
  { id: 'cr_script_lux', label: 'Lüks İmza', category: 'El Yazısı & İmza', fontFamily: "'Dancing Script', cursive", fontWeight: 700, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_great_vibes', label: 'Altın Kaligrafi', category: 'El Yazısı & İmza', fontFamily: "'Great Vibes', cursive", fontWeight: 400, letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_alex_brush', label: 'Fırça Zarafet', category: 'El Yazısı & İmza', fontFamily: "'Alex Brush', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_sacramento_thin', label: 'İnce İmza', category: 'El Yazısı & İmza', fontFamily: "'Sacramento', cursive", fontWeight: 400, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_pacifico_wave', label: 'Sahil Dalga', category: 'El Yazısı & İmza', fontFamily: "'Pacifico', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_satisfy_pen', label: 'Dolma Kalem', category: 'El Yazısı & İmza', fontFamily: "'Satisfy', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_lobster_retro', label: 'Kafe Tabelası', category: 'El Yazısı & İmza', fontFamily: "'Lobster', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_kaushan_ink', label: 'Hızlı Fırça', category: 'El Yazısı & İmza', fontFamily: "'Kaushan Script', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_yellowtail_neon', label: '80ler İmza', category: 'El Yazısı & İmza', fontFamily: "'Yellowtail', cursive", fontWeight: 400, letterSpacing: '0.03em', defaultTextShadow: '0 0 10px rgba(236,72,153,0.75), 0 0 22px rgba(236,72,153,0.45)', isCreatorOnly: true },
  { id: 'cr_caveat_note', label: 'El Notu', category: 'El Yazısı & İmza', fontFamily: "'Caveat', cursive", fontWeight: 700, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_kalam_diary', label: 'Günlük Defter', category: 'El Yazısı & İmza', fontFamily: "'Kalam', cursive", fontWeight: 700, letterSpacing: '0.01em', isCreatorOnly: true },
  { id: 'cr_marck_script', label: 'Mektup Yazısı', category: 'El Yazısı & İmza', fontFamily: "'Marck Script', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_bad_script', label: 'Samimi Kalem', category: 'El Yazısı & İmza', fontFamily: "'Bad Script', cursive", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_shadows_light', label: 'İnce Not', category: 'El Yazısı & İmza', fontFamily: "'Shadows Into Light', cursive", fontWeight: 400, letterSpacing: '0.06em', isCreatorOnly: true },
  { id: 'cr_indie_flower', label: 'Çiçekli Not', category: 'El Yazısı & İmza', fontFamily: "'Indie Flower', cursive", fontWeight: 400, letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_neucha_sketch', label: 'Tebeşir Not', category: 'El Yazısı & İmza', fontFamily: "'Neucha', cursive", fontWeight: 400, letterSpacing: '0.04em', isCreatorOnly: true },

  // 4. SİBER & FÜTÜRİSTİK (14)
  { id: 'cr_orbitron_sci', label: 'Uzay Üssü', category: 'Siber & Fütüristik', fontFamily: "'Orbitron', sans-serif", fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_orbitron_neon', label: 'Siber Neon', category: 'Siber & Fütüristik', fontFamily: "'Orbitron', sans-serif", fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', defaultTextShadow: '0 0 8px #22d3ee, 0 0 20px #06b6d4', isCreatorOnly: true },
  { id: 'cr_audiowide_dj', label: 'DJ Synth', category: 'Siber & Fütüristik', fontFamily: "'Audiowide', sans-serif", fontWeight: 400, letterSpacing: '0.06em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_chakra_mecha', label: 'Meka Zırh', category: 'Siber & Fütüristik', fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_syncopate_hud', label: 'HUD Geniş', category: 'Siber & Fütüristik', fontFamily: "'Syncopate', sans-serif", fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_major_mono', label: 'Geometrik Kod', category: 'Siber & Fütüristik', fontFamily: "'Major Mono Display', monospace", fontWeight: 400, letterSpacing: '0.06em', isCreatorOnly: true },
  { id: 'cr_share_tech', label: 'Veri Akışı', category: 'Siber & Fütüristik', fontFamily: "'Share Tech Mono', monospace", fontWeight: 400, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_jetbrains_dev', label: 'Geliştirici', category: 'Siber & Fütüristik', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_fira_terminal', label: 'Terminal Yeşil', category: 'Siber & Fütüristik', fontFamily: "'Fira Code', monospace", fontWeight: 700, letterSpacing: '0.04em', defaultTextShadow: '0 0 10px rgba(16,185,129,0.8)', isCreatorOnly: true },
  { id: 'cr_space_mono', label: 'Uzay Daktilo', category: 'Siber & Fütüristik', fontFamily: "'Space Mono', monospace", fontWeight: 700, letterSpacing: '0.06em', isCreatorOnly: true },
  { id: 'cr_cyber_mono', label: 'Siber Kod', category: 'Siber & Fütüristik', fontFamily: "'Courier Prime', monospace", fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_glitch_split', label: 'Glitch Çift', category: 'Siber & Fütüristik', fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', defaultTextShadow: '3px 0 0 #06b6d4, -3px 0 0 #ec4899', isCreatorOnly: true },
  { id: 'cr_holo_prism', label: 'Hologram', category: 'Siber & Fütüristik', fontFamily: "'Audiowide', sans-serif", fontWeight: 400, letterSpacing: '0.09em', textTransform: 'uppercase', defaultTextShadow: '0 0 10px #a855f7, 2px 2px 0 #38bdf8', isCreatorOnly: true },
  { id: 'cr_matrix_pulse', label: 'Matrix Nabız', category: 'Siber & Fütüristik', fontFamily: "'Share Tech Mono', monospace", fontWeight: 400, letterSpacing: '0.16em', textTransform: 'uppercase', defaultTextShadow: '0 0 12px #22c55e, 0 0 24px rgba(34,197,94,0.55)', isCreatorOnly: true },

  // 5. RETRO & PİKSEL (12)
  { id: 'cr_press_start', label: '8-Bit Oyun', category: 'Retro & Piksel', fontFamily: "'Press Start 2P', monospace", fontWeight: 400, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_silkscreen_px', label: 'Piksel Net', category: 'Retro & Piksel', fontFamily: "'Silkscreen', monospace", fontWeight: 700, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_vt323_crt', label: 'CRT Monitör', category: 'Retro & Piksel', fontFamily: "'VT323', monospace", fontWeight: 400, letterSpacing: '0.08em', isCreatorOnly: true },
  { id: 'cr_monoton_disco', label: 'Disko Çizgi', category: 'Retro & Piksel', fontFamily: "'Monoton', cursive", fontWeight: 400, letterSpacing: '0.06em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_bungee_sign', label: 'Retro Tabela', category: 'Retro & Piksel', fontFamily: "'Bungee', sans-serif", fontWeight: 400, letterSpacing: '0.04em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_rubik_mono', label: 'Kübik Blok', category: 'Retro & Piksel', fontFamily: "'Rubik Mono One', sans-serif", fontWeight: 400, letterSpacing: '-0.02em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_righteous_70s', label: '70ler Groove', category: 'Retro & Piksel', fontFamily: "'Righteous', sans-serif", fontWeight: 400, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_special_elite', label: 'Eski Daktilo', category: 'Retro & Piksel', fontFamily: "'Special Elite', monospace", fontWeight: 400, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_retro_caps', label: 'Retro Büyük', category: 'Retro & Piksel', fontFamily: "'Courier New', monospace", fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_arcade_3d', label: 'Arkad 3D', category: 'Retro & Piksel', fontFamily: "'Bungee', sans-serif", fontWeight: 400, letterSpacing: '0.05em', defaultTextShadow: '2px 2px 0 #7c3aed, 4px 4px 0 #ec4899', isCreatorOnly: true },
  { id: 'cr_vhs_sunset', label: 'VHS Gün Batımı', category: 'Retro & Piksel', fontFamily: "'Righteous', sans-serif", fontWeight: 400, letterSpacing: '0.06em', defaultTextShadow: '2px 2px 0 #f97316, -2px -1px 0 #ec4899', isCreatorOnly: true },
  { id: 'cr_cassette_mono', label: 'Kaset Etiket', category: 'Retro & Piksel', fontFamily: "'Space Mono', monospace", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.12em', textTransform: 'uppercase', isCreatorOnly: true },

  // 6. SOKAK & ÇİZGİ (12)
  { id: 'cr_bangers_comic', label: 'Çizgi Roman', category: 'Sokak & Çizgi', fontFamily: "'Bangers', cursive", fontWeight: 400, letterSpacing: '0.09em', defaultTextStroke: '1px #111827', defaultTextShadow: '3px 3px 0 #111827', isCreatorOnly: true },
  { id: 'cr_permanent_marker', label: 'Kalın Keçeli', category: 'Sokak & Çizgi', fontFamily: "'Permanent Marker', cursive", fontWeight: 400, letterSpacing: '0.03em', isCreatorOnly: true },
  { id: 'cr_titan_bubble', label: 'Balon Pop', category: 'Sokak & Çizgi', fontFamily: "'Titan One', sans-serif", fontWeight: 400, letterSpacing: '0.02em', defaultTextShadow: '0 4px 0 rgba(15,23,42,0.75)', isCreatorOnly: true },
  { id: 'cr_lilita_sticker', label: 'Çıkartma Kalın', category: 'Sokak & Çizgi', fontFamily: "'Lilita One', sans-serif", fontWeight: 400, letterSpacing: '0.03em', defaultTextStroke: '1px rgba(15,23,42,0.85)', isCreatorOnly: true },
  { id: 'cr_arcade_pop', label: 'Arkad Pop', category: 'Sokak & Çizgi', fontFamily: "'Fredoka', sans-serif", fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_street_heavy', label: 'Sokak Kalın', category: 'Sokak & Çizgi', fontFamily: "Impact, 'Anton', sans-serif", fontWeight: 800, fontStyle: 'italic', letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_amatic_poster', label: 'El Yapımı Afiş', category: 'Sokak & Çizgi', fontFamily: "'Amatic SC', cursive", fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_graffiti_glow', label: 'Grafiti Parıltı', category: 'Sokak & Çizgi', fontFamily: "'Permanent Marker', cursive", fontWeight: 400, letterSpacing: '0.04em', defaultTextShadow: '0 0 10px #f59e0b, 3px 3px 0 #18181b', isCreatorOnly: true },
  { id: 'cr_skate_italic', label: 'Kaykay Ruhu', category: 'Sokak & Çizgi', fontFamily: "'Rubik', sans-serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.04em', textTransform: 'uppercase', defaultTextShadow: '3px 3px 0 rgba(0,0,0,0.85)', isCreatorOnly: true },
  { id: 'cr_comic_boom', label: 'Süper Efekt', category: 'Sokak & Çizgi', fontFamily: "'Bangers', cursive", fontWeight: 400, letterSpacing: '0.12em', defaultTextShadow: '2px 2px 0 #ef4444, 4px 4px 0 #facc15', isCreatorOnly: true },
  { id: 'cr_candy_round', label: 'Şeker Yuvarlak', category: 'Sokak & Çizgi', fontFamily: "'Fredoka', sans-serif", fontWeight: 700, letterSpacing: '0.03em', defaultTextShadow: '0 3px 0 #ec4899, 0 6px 14px rgba(236,72,153,0.45)', isCreatorOnly: true },
  { id: 'cr_urban_stencil', label: 'Duvar Baskı', category: 'Sokak & Çizgi', fontFamily: "'Black Ops One', sans-serif", fontWeight: 400, letterSpacing: '0.08em', defaultTextShadow: '2px 2px 0 rgba(0,0,0,0.9)', isCreatorOnly: true },

  // 7. MİNİMAL & MODERN (11)
  { id: 'cr_editorial_thin', label: 'Editoryal İnce', category: 'Minimal & Modern', fontFamily: "'Poiret One', sans-serif", fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_minimal_air', label: 'Minimal Hava', category: 'Minimal & Modern', fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_studio_clean', label: 'Stüdyo Net', category: 'Minimal & Modern', fontFamily: "'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.03em', isCreatorOnly: true },
  { id: 'cr_sora_tech', label: 'Sora Modern', category: 'Minimal & Modern', fontFamily: "'Sora', sans-serif", fontWeight: 800, letterSpacing: '-0.02em', isCreatorOnly: true },
  { id: 'cr_urbanist_light', label: 'Urbanist İnce', category: 'Minimal & Modern', fontFamily: "'Urbanist', sans-serif", fontWeight: 300, letterSpacing: '0.24em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_urbanist_bold', label: 'Urbanist Kalın', category: 'Minimal & Modern', fontFamily: "'Urbanist', sans-serif", fontWeight: 800, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_lexend_clear', label: 'Lexend Akıcı', category: 'Minimal & Modern', fontFamily: "'Lexend', sans-serif", fontWeight: 800, letterSpacing: '0.02em', isCreatorOnly: true },
  { id: 'cr_josefin_chic', label: 'Josefin Şık', category: 'Minimal & Modern', fontFamily: "'Josefin Sans', sans-serif", fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_raleway_silk', label: 'Raleway İpek', category: 'Minimal & Modern', fontFamily: "'Raleway', sans-serif", fontWeight: 300, letterSpacing: '0.22em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_comfortaa_soft', label: 'Yumuşak Modern', category: 'Minimal & Modern', fontFamily: "'Comfortaa', sans-serif", fontWeight: 700, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_quicksand_airy', label: 'Kum Tanesi', category: 'Minimal & Modern', fontFamily: "'Quicksand', sans-serif", fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', isCreatorOnly: true },

  // 8. SANAT & GOTİK (9 -> 15+15+16+14+12+12+11+9 = 104!)
  { id: 'cr_gothic_ink', label: 'Gotik Mürekkep', category: 'Sanat & Gotik', fontFamily: "'Cormorant Garamond', 'Times New Roman', serif", fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_noir_title', label: 'Noir Başlık', category: 'Sanat & Gotik', fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', isCreatorOnly: true },
  { id: 'cr_fredericka_chalk', label: 'Kara Tahta', category: 'Sanat & Gotik', fontFamily: "'Fredericka the Great', serif", fontWeight: 400, letterSpacing: '0.04em', isCreatorOnly: true },
  { id: 'cr_creepster_dark', label: 'Korku Afişi', category: 'Sanat & Gotik', fontFamily: "'Creepster', cursive", fontWeight: 400, letterSpacing: '0.08em', defaultTextShadow: '0 0 12px rgba(220,38,38,0.85), 2px 3px 0 #000', isCreatorOnly: true },
  { id: 'cr_obsidian_serif', label: 'Obsidyen Taş', category: 'Sanat & Gotik', fontFamily: "'Cinzel', serif", fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', defaultTextShadow: '0 0 14px rgba(139,92,246,0.85), 0 3px 8px #000', isCreatorOnly: true },
  { id: 'cr_cathedral_gold', label: 'Katedral Varak', category: 'Sanat & Gotik', fontFamily: "'Cinzel Decorative', serif", fontWeight: 700, letterSpacing: '0.1em', defaultTextShadow: '0 0 10px #fbbf24, 0 3px 6px rgba(0,0,0,0.9)', isCreatorOnly: true },
  { id: 'cr_velvet_poetry', label: 'Kadife Gece', category: 'Sanat & Gotik', fontFamily: "'RekaLora', 'Lora', Georgia, serif", fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.04em', defaultTextShadow: '0 4px 14px rgba(0,0,0,0.85)', isCreatorOnly: true },
  { id: 'cr_outfit_glass', label: 'Buzlu Cam', category: 'Sanat & Gotik', fontFamily: "'Outfit', sans-serif", fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', defaultTextShadow: '0 0 12px rgba(186,230,253,0.9), 0 2px 8px rgba(15,23,42,0.55)', isCreatorOnly: true },
  { id: 'cr_space_art', label: 'Galeri Sergi', category: 'Sanat & Gotik', fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', defaultTextStroke: '0.8px rgba(255,255,255,0.65)', isCreatorOnly: true },
];

// 36 Ekstra İçerik Üreticisi Metin Rengi
export const CREATOR_EXTRA_COLORS: CreatorExtraColorDef[] = [
  { label: 'Safir Mor', value: '#8B5CF6', isCreatorOnly: true },
  { label: 'Kraliyet Eflatun', value: '#A855F7', isCreatorOnly: true },
  { label: 'Neon Fuşya', value: '#EC4899', isCreatorOnly: true },
  { label: 'Elektrik Cyan', value: '#06B6D4', isCreatorOnly: true },
  { label: 'Buz Turkuaz', value: '#22D3EE', isCreatorOnly: true },
  { label: 'Zümrüt', value: '#10B981', isCreatorOnly: true },
  { label: 'Neon Limon', value: '#A3E635', isCreatorOnly: true },
  { label: 'Altın Varak', value: '#F59E0B', isCreatorOnly: true },
  { label: 'Güneş Sarısı', value: '#FACC15', isCreatorOnly: true },
  { label: 'Alev Turuncu', value: '#F97316', isCreatorOnly: true },
  { label: 'Yakut Kırmızı', value: '#EF4444', isCreatorOnly: true },
  { label: 'Bordo Kadife', value: '#9F1239', isCreatorOnly: true },
  { label: 'Gül Altın', value: '#FB7185', isCreatorOnly: true },
  { label: 'Sakura', value: '#F9A8D4', isCreatorOnly: true },
  { label: 'Orkide', value: '#E879F9', isCreatorOnly: true },
  { label: 'İndigo', value: '#6366F1', isCreatorOnly: true },
  { label: 'Kobalt Mavi', value: '#3B82F6', isCreatorOnly: true },
  { label: 'Gece Lacivert', value: '#1E3A8A', isCreatorOnly: true },
  { label: 'Okyanus Teal', value: '#0D9488', isCreatorOnly: true },
  { label: 'Orman Yeşili', value: '#15803D', isCreatorOnly: true },
  { label: 'Şampanya', value: '#FDE68A', isCreatorOnly: true },
  { label: 'Şeftali', value: '#FDBA74', isCreatorOnly: true },
  { label: 'Mercan Gül', value: '#FDA4AF', isCreatorOnly: true },
  { label: 'Lavanta Sis', value: '#DDD6FE', isCreatorOnly: true },
  { label: 'Gök Buzul', value: '#BAE6FD', isCreatorOnly: true },
  { label: 'Nane Buz', value: '#A7F3D0', isCreatorOnly: true },
  { label: 'Fildişi', value: '#FEFCE8', isCreatorOnly: true },
  { label: 'Platin Gri', value: '#CBD5E1', isCreatorOnly: true },
  { label: 'Titanyum', value: '#64748B', isCreatorOnly: true },
  { label: 'Obsidyen', value: '#09090B', isCreatorOnly: true },
  { label: 'Bakır', value: '#B45309', isCreatorOnly: true },
  { label: 'Bronz', value: '#92400E', isCreatorOnly: true },
  { label: 'Karanlık Mor', value: '#4C1D95', isCreatorOnly: true },
  { label: 'Koyu Zümrüt', value: '#064E3B', isCreatorOnly: true },
  { label: 'Akik Pembe', value: '#DB2777', isCreatorOnly: true },
  { label: 'Krom Beyaz', value: '#FFFFFF', isCreatorOnly: true },
];

// 8 Ekstra İçerik Üreticisi Metin Efekti
export const CREATOR_EXTRA_TEXT_EFFECTS: CreatorExtraTextEffectDef[] = [
  { id: 'cr_gold_glow', label: 'Altın Işıltı', isCreatorOnly: true },
  { id: 'cr_cyber_split', label: 'Siber Çift', isCreatorOnly: true },
  { id: 'cr_purple_aura', label: 'Mor Aura', isCreatorOnly: true },
  { id: 'cr_ember', label: 'Köz Alev', isCreatorOnly: true },
  { id: 'cr_frost', label: 'Buz Kristal', isCreatorOnly: true },
  { id: 'cr_emerald_glow', label: 'Zümrüt Parıltı', isCreatorOnly: true },
  { id: 'cr_velvet_shadow', label: 'Derin Gölge', isCreatorOnly: true },
  { id: 'cr_chrome', label: 'Krom Kabartma', isCreatorOnly: true },
];
