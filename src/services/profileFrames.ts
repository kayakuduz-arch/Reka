import { useSyncExternalStore } from 'react';

export type ProfileFrameKind = 'profil' | 'banner';

export interface BannerInnerInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ProfileFrameDef {
  id: string;
  kind: ProfileFrameKind;
  name: string;
  fullName: string;
  url: string;
  width: number;
  height: number;
  innerInset?: BannerInnerInset;
}

export const PROFILE_AVATAR_FRAMES: ProfileFrameDef[] = [
  { id: 'profil_ay_isigi_arpi_cercevesi', kind: 'profil', name: 'Ay Işığı Arpı', fullName: 'Ay Işığı Arpı Çerçevesi', url: '/frames/profil/ay_isigi_arpi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_ayaz_mermer_gotik_cercevesi', kind: 'profil', name: 'Ayaz Mermer Gotik', fullName: 'Ayaz Mermer Gotik Çerçevesi', url: '/frames/profil/ayaz_mermer_gotik_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_bakir_plakci_cercevesi', kind: 'profil', name: 'Bakır Plakçı', fullName: 'Bakır Plakçı Çerçevesi', url: '/frames/profil/bakir_plakci_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_biyoluminesan_mantar_cercevesi', kind: 'profil', name: 'Biyolüminesan Mantar', fullName: 'Biyolüminesan Mantar Çerçevesi', url: '/frames/profil/biyoluminesan_mantar_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_buz_kristali_kosku_cercevesi', kind: 'profil', name: 'Buz Kristali Köşkü', fullName: 'Buz Kristali Köşkü Çerçevesi', url: '/frames/profil/buz_kristali_kosku_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_derinlik_isigi_cercevesi', kind: 'profil', name: 'Derinlik Işığı', fullName: 'Derinlik Işığı Çerçevesi', url: '/frames/profil/derinlik_isigi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_firtina_simsegi_cercevesi', kind: 'profil', name: 'Fırtına Şimşeği', fullName: 'Fırtına Şimşeği Çerçevesi', url: '/frames/profil/firtina_simsegi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_gece_aynasi_cercevesi', kind: 'profil', name: 'Gece Aynası', fullName: 'Gece Aynası Çerçevesi', url: '/frames/profil/gece_aynasi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_golge_ipegi_cercevesi', kind: 'profil', name: 'Gölge İpeği', fullName: 'Gölge İpeği Çerçevesi', url: '/frames/profil/golge_ipegi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_gumus_gotik_cercevesi', kind: 'profil', name: 'Gümüş Gotik', fullName: 'Gümüş Gotik Çerçevesi', url: '/frames/profil/gumus_gotik_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_gumus_kanat_rolikeri_cercevesi', kind: 'profil', name: 'Gümüş Kanat Rölikeri', fullName: 'Gümüş Kanat Rölikeri Çerçevesi', url: '/frames/profil/gumus_kanat_rolikeri_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_gunes_tasi_mabedi_cercevesi', kind: 'profil', name: 'Güneş Taşı Mabedi', fullName: 'Güneş Taşı Mabedi Çerçevesi', url: '/frames/profil/gunes_tasi_mabedi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kara_ates_ejderhasi_cercevesi', kind: 'profil', name: 'Kara Ateş Ejderhası', fullName: 'Kara Ateş Ejderhası Çerçevesi', url: '/frames/profil/kara_ates_ejderhasi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kara_yelken_hazinesi_cercevesi', kind: 'profil', name: 'Kara Yelken Hazinesi', fullName: 'Kara Yelken Hazinesi Çerçevesi', url: '/frames/profil/kara_yelken_hazinesi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kelebek_sarayi_cercevesi', kind: 'profil', name: 'Kelebek Sarayı', fullName: 'Kelebek Sarayı Çerçevesi', url: '/frames/profil/kelebek_sarayi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kis_masali_sahnesi_cercevesi', kind: 'profil', name: 'Kış Masalı Sahnesi', fullName: 'Kış Masalı Sahnesi Çerçevesi', url: '/frames/profil/kis_masali_sahnesi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kizil_fener_alayi_cercevesi', kind: 'profil', name: 'Kızıl Fener Alayı', fullName: 'Kızıl Fener Alayı Çerçevesi', url: '/frames/profil/kizil_fener_alayi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kizil_lamelli_cercevesi', kind: 'profil', name: 'Kızıl Lamelli', fullName: 'Kızıl Lamelli Çerçevesi', url: '/frames/profil/kizil_lamelli_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kizil_obsidyen_cercevesi', kind: 'profil', name: 'Kızıl Obsidyen', fullName: 'Kızıl Obsidyen Çerçevesi', url: '/frames/profil/kizil_obsidyen_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_kristal_buz_cercevesi', kind: 'profil', name: 'Kristal Buz', fullName: 'Kristal Buz Çerçevesi', url: '/frames/profil/kristal_buz_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_lacivert_origami_cercevesi', kind: 'profil', name: 'Lacivert Origami', fullName: 'Lacivert Origami Çerçevesi', url: '/frames/profil/lacivert_origami_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_mavi_porselen_cercevesi', kind: 'profil', name: 'Mavi Porselen', fullName: 'Mavi Porselen Çerçevesi', url: '/frames/profil/mavi_porselen_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_mermer_katedral_cercevesi', kind: 'profil', name: 'Mermer Katedral', fullName: 'Mermer Katedral Çerçevesi', url: '/frames/profil/mermer_katedral_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_mor_maskeli_balo_cercevesi', kind: 'profil', name: 'Mor Maskeli Balo', fullName: 'Mor Maskeli Balo Çerçevesi', url: '/frames/profil/mor_maskeli_balo_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_muhurlu_tomar_cercevesi', kind: 'profil', name: 'Mühürlü Tomar', fullName: 'Mühürlü Tomar Çerçevesi', url: '/frames/profil/muhurlu_tomar_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_neon_oyun_salonu_cercevesi', kind: 'profil', name: 'Neon Oyun Salonu', fullName: 'Neon Oyun Salonu Çerçevesi', url: '/frames/profil/neon_oyun_salonu_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_okult_kutuphane_cercevesi', kind: 'profil', name: 'Okült Kütüphane', fullName: 'Okült Kütüphane Çerçevesi', url: '/frames/profil/okult_kutuphane_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_okyanus_incisi_cercevesi', kind: 'profil', name: 'Okyanus İncisi', fullName: 'Okyanus İncisi Çerçevesi', url: '/frames/profil/okyanus_incisi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_origami_koi_cercevesi', kind: 'profil', name: 'Origami Koi', fullName: 'Origami Koi Çerçevesi', url: '/frames/profil/origami_koi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_pastane_soleni_cercevesi', kind: 'profil', name: 'Pastane Şöleni', fullName: 'Pastane Şöleni Çerçevesi', url: '/frames/profil/pastane_soleni_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_pembe_saz_cercevesi', kind: 'profil', name: 'Pembe Saz', fullName: 'Pembe Saz Çerçevesi', url: '/frames/profil/pembe_saz_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_perili_ayna_cercevesi', kind: 'profil', name: 'Perili Ayna', fullName: 'Perili Ayna Çerçevesi', url: '/frames/profil/perili_ayna_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_porselen_cay_cercevesi', kind: 'profil', name: 'Porselen Çay', fullName: 'Porselen Çay Çerçevesi', url: '/frames/profil/porselen_cay_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_prizma_kanatlar_cercevesi', kind: 'profil', name: 'Prizma Kanatlar', fullName: 'Prizma Kanatlar Çerçevesi', url: '/frames/profil/prizma_kanatlar_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_safir_gul_cercevesi', kind: 'profil', name: 'Safir Gül', fullName: 'Safir Gül Çerçevesi', url: '/frames/profil/safir_gul_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_sekerli_zarafet_cercevesi', kind: 'profil', name: 'Şekerli Zarafet', fullName: 'Şekerli Zarafet Çerçevesi', url: '/frames/profil/sekerli_zarafet_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_simsek_damari_cercevesi', kind: 'profil', name: 'Şimşek Damarı', fullName: 'Şimşek Damarı Çerçevesi', url: '/frames/profil/simsek_damari_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_viking_runik_tasi_cercevesi', kind: 'profil', name: 'Viking Runik Taşı', fullName: 'Viking Runik Taşı Çerçevesi', url: '/frames/profil/viking_runik_tasi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_volkanik_demirhane_cercevesi', kind: 'profil', name: 'Volkanik Demirhane', fullName: 'Volkanik Demirhane Çerçevesi', url: '/frames/profil/volkanik_demirhane_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_yagmur_ormani_cercevesi', kind: 'profil', name: 'Yağmur Ormanı', fullName: 'Yağmur Ormanı Çerçevesi', url: '/frames/profil/yagmur_ormani_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_yesim_yilan_cercevesi', kind: 'profil', name: 'Yeşim Yılan', fullName: 'Yeşim Yılan Çerçevesi', url: '/frames/profil/yesim_yilan_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_yildiz_cicegi_cercevesi', kind: 'profil', name: 'Yıldız Çiçeği', fullName: 'Yıldız Çiçeği Çerçevesi', url: '/frames/profil/yildiz_cicegi_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_yildiz_demiri_cercevesi', kind: 'profil', name: 'Yıldız Demiri', fullName: 'Yıldız Demiri Çerçevesi', url: '/frames/profil/yildiz_demiri_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_yosun_tahti_cercevesi', kind: 'profil', name: 'Yosun Tahtı', fullName: 'Yosun Tahtı Çerçevesi', url: '/frames/profil/yosun_tahti_cercevesi.webp', width: 512, height: 512 },
  { id: 'profil_zumrut_sarmasik_cercevesi', kind: 'profil', name: 'Zümrüt Sarmaşık', fullName: 'Zümrüt Sarmaşık Çerçevesi', url: '/frames/profil/zumrut_sarmasik_cercevesi.webp', width: 512, height: 512 },
];

export const PROFILE_BANNER_FRAMES: ProfileFrameDef[] = [
  { id: 'banner_ay_isigi_arpi_cercevesi', kind: 'banner', name: 'Ay Işığı Arpı', fullName: 'Ay Işığı Arpı Çerçevesi', url: '/frames/banner/ay_isigi_arpi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 10.82, right: 3.92, bottom: 11.06, left: 3.92 } },
  { id: 'banner_ayaz_mermer_gotik_cercevesi', kind: 'banner', name: 'Ayaz Mermer Gotik', fullName: 'Ayaz Mermer Gotik Çerçevesi', url: '/frames/banner/ayaz_mermer_gotik_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.88, right: 7.17, bottom: 13.88, left: 7.17 } },
  { id: 'banner_bakir_plakci_cercevesi', kind: 'banner', name: 'Bakır Plakçı', fullName: 'Bakır Plakçı Çerçevesi', url: '/frames/banner/bakir_plakci_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 11.76, right: 6.92, bottom: 12.24, left: 6.83 } },
  { id: 'banner_buz_kristali_kosku_cercevesi', kind: 'banner', name: 'Buz Kristali Köşkü', fullName: 'Buz Kristali Köşkü Çerçevesi', url: '/frames/banner/buz_kristali_kosku_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.24, right: 5.75, bottom: 12.47, left: 5.75 } },
  { id: 'banner_derinlik_isigi_cercevesi', kind: 'banner', name: 'Derinlik Işığı', fullName: 'Derinlik Işığı Çerçevesi', url: '/frames/banner/derinlik_isigi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.41, right: 5.17, bottom: 13.41, left: 5.17 } },
  { id: 'banner_ejderha_magarasi_cercevesi', kind: 'banner', name: 'Ejderha Mağarası', fullName: 'Ejderha Mağarası Çerçevesi', url: '/frames/banner/ejderha_magarasi_cercevesi.webp', width: 1200, height: 423, innerInset: { top: 0.95, right: 6.75, bottom: 0.71, left: 7.0 } },
  { id: 'banner_gece_aynasi_cercevesi', kind: 'banner', name: 'Gece Aynası', fullName: 'Gece Aynası Çerçevesi', url: '/frames/banner/gece_aynasi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.0, right: 5.17, bottom: 12.0, left: 5.17 } },
  { id: 'banner_golge_ipegi_cercevesi', kind: 'banner', name: 'Gölge İpeği', fullName: 'Gölge İpeği Çerçevesi', url: '/frames/banner/golge_ipegi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.0, right: 4.83, bottom: 12.94, left: 4.83 } },
  { id: 'banner_gumus_kanat_rolikeri_cercevesi', kind: 'banner', name: 'Gümüş Kanat Rölikeri', fullName: 'Gümüş Kanat Rölikeri Çerçevesi', url: '/frames/banner/gumus_kanat_rolikeri_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.94, right: 5.17, bottom: 13.18, left: 5.17 } },
  { id: 'banner_gunes_tasi_mabedi_cercevesi', kind: 'banner', name: 'Güneş Taşı Mabedi', fullName: 'Güneş Taşı Mabedi Çerçevesi', url: '/frames/banner/gunes_tasi_mabedi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.65, right: 5.5, bottom: 13.41, left: 5.42 } },
  { id: 'banner_kara_ates_ejderhasi_cercevesi', kind: 'banner', name: 'Kara Ateş Ejderhası', fullName: 'Kara Ateş Ejderhası Çerçevesi', url: '/frames/banner/kara_ates_ejderhasi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.94, right: 5.0, bottom: 12.94, left: 5.0 } },
  { id: 'banner_kara_yelken_hazinesi_cercevesi', kind: 'banner', name: 'Kara Yelken Hazinesi', fullName: 'Kara Yelken Hazinesi Çerçevesi', url: '/frames/banner/kara_yelken_hazinesi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.65, right: 5.5, bottom: 13.41, left: 5.42 } },
  { id: 'banner_kis_masali_sahnesi_cercevesi', kind: 'banner', name: 'Kış Masalı Sahnesi', fullName: 'Kış Masalı Sahnesi Çerçevesi', url: '/frames/banner/kis_masali_sahnesi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.41, right: 7.17, bottom: 13.88, left: 7.17 } },
  { id: 'banner_kizil_fener_alayi_cercevesi', kind: 'banner', name: 'Kızıl Fener Alayı', fullName: 'Kızıl Fener Alayı Çerçevesi', url: '/frames/banner/kizil_fener_alayi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.88, right: 6.92, bottom: 13.88, left: 7.0 } },
  { id: 'banner_kizil_lamelli_cercevesi', kind: 'banner', name: 'Kızıl Lamelli', fullName: 'Kızıl Lamelli Çerçevesi', url: '/frames/banner/kizil_lamelli_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.65, right: 5.83, bottom: 13.65, left: 5.83 } },
  { id: 'banner_kizil_pul_zirhi_cercevesi', kind: 'banner', name: 'Kızıl Pul Zırhı', fullName: 'Kızıl Pul Zırhı Çerçevesi', url: '/frames/banner/kizil_pul_zirhi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.41, right: 6.83, bottom: 12.71, left: 6.75 } },
  { id: 'banner_korsan_hazinesi_cercevesi', kind: 'banner', name: 'Korsan Hazinesi', fullName: 'Korsan Hazinesi Çerçevesi', url: '/frames/banner/korsan_hazinesi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 0.0, right: 10.0, bottom: 0.0, left: 2.0 } },
  { id: 'banner_koz_tasi_cercevesi', kind: 'banner', name: 'Köz Taşı', fullName: 'Köz Taşı Çerçevesi', url: '/frames/banner/koz_tasi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.94, right: 5.08, bottom: 13.41, left: 5.08 } },
  { id: 'banner_lacivert_origami_cercevesi', kind: 'banner', name: 'Lacivert Origami', fullName: 'Lacivert Origami Çerçevesi', url: '/frames/banner/lacivert_origami_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.88, right: 6.25, bottom: 13.88, left: 6.25 } },
  { id: 'banner_mavi_porselen_cercevesi', kind: 'banner', name: 'Mavi Porselen', fullName: 'Mavi Porselen Çerçevesi', url: '/frames/banner/mavi_porselen_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.41, right: 5.0, bottom: 13.65, left: 4.92 } },
  { id: 'banner_muhurlu_tomar_cercevesi', kind: 'banner', name: 'Mühürlü Tomar', fullName: 'Mühürlü Tomar Çerçevesi', url: '/frames/banner/muhurlu_tomar_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.47, right: 4.67, bottom: 12.71, left: 4.67 } },
  { id: 'banner_pembe_saz_cercevesi', kind: 'banner', name: 'Pembe Saz', fullName: 'Pembe Saz Çerçevesi', url: '/frames/banner/pembe_saz_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.88, right: 6.0, bottom: 13.88, left: 6.0 } },
  { id: 'banner_prizma_kanatlar_cercevesi', kind: 'banner', name: 'Prizma Kanatlar', fullName: 'Prizma Kanatlar Çerçevesi', url: '/frames/banner/prizma_kanatlar_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.18, right: 5.25, bottom: 13.18, left: 5.25 } },
  { id: 'banner_safir_gul_cercevesi', kind: 'banner', name: 'Safir Gül', fullName: 'Safir Gül Çerçevesi', url: '/frames/banner/safir_gul_cercevesi.webp', width: 1008, height: 351, innerInset: { top: 14.12, right: 6.25, bottom: 16.0, left: 6.33 } },
  { id: 'banner_sekerli_zarafet_cercevesi', kind: 'banner', name: 'Şekerli Zarafet', fullName: 'Şekerli Zarafet Çerçevesi', url: '/frames/banner/sekerli_zarafet_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.65, right: 5.33, bottom: 12.71, left: 5.33 } },
  { id: 'banner_simsek_damari_cercevesi', kind: 'banner', name: 'Şimşek Damarı', fullName: 'Şimşek Damarı Çerçevesi', url: '/frames/banner/simsek_damari_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 11.53, right: 4.42, bottom: 12.0, left: 4.5 } },
  { id: 'banner_synthwave_makinesi_cercevesi', kind: 'banner', name: 'Synthwave Makinesi', fullName: 'Synthwave Makinesi Çerçevesi', url: '/frames/banner/synthwave_makinesi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 10.82, right: 4.58, bottom: 11.06, left: 4.58 } },
  { id: 'banner_viking_runik_tasi_cercevesi', kind: 'banner', name: 'Viking Runik Taşı', fullName: 'Viking Runik Taşı Çerçevesi', url: '/frames/banner/viking_runik_tasi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.41, right: 6.5, bottom: 12.94, left: 6.42 } },
  { id: 'banner_yagmur_ormani_cercevesi', kind: 'banner', name: 'Yağmur Ormanı', fullName: 'Yağmur Ormanı Çerçevesi', url: '/frames/banner/yagmur_ormani_cercevesi.webp', width: 1200, height: 424, innerInset: { top: 0.0, right: 0.0, bottom: 0.0, left: 9.08 } },
  { id: 'banner_yildiz_cicegi_cercevesi', kind: 'banner', name: 'Yıldız Çiçeği', fullName: 'Yıldız Çiçeği Çerçevesi', url: '/frames/banner/yildiz_cicegi_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 13.18, right: 5.25, bottom: 13.65, left: 5.25 } },
  { id: 'banner_yildiz_demiri_cercevesi', kind: 'banner', name: 'Yıldız Demiri', fullName: 'Yıldız Demiri Çerçevesi', url: '/frames/banner/yildiz_demiri_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 10.35, right: 3.58, bottom: 10.35, left: 3.58 } },
  { id: 'banner_yosun_tahti_cercevesi', kind: 'banner', name: 'Yosun Tahtı', fullName: 'Yosun Tahtı Çerçevesi', url: '/frames/banner/yosun_tahti_cercevesi.webp', width: 1200, height: 425, innerInset: { top: 12.94, right: 4.42, bottom: 12.71, left: 4.33 } },
];

const AVATAR_FRAME_MAP = new Map<string, ProfileFrameDef>(
  PROFILE_AVATAR_FRAMES.map((f) => [f.id, f])
);
const BANNER_FRAME_MAP = new Map<string, ProfileFrameDef>(
  PROFILE_BANNER_FRAMES.map((f) => [f.id, f])
);

export function getAvatarFrameById(id?: string | null): ProfileFrameDef | null {
  if (!id) return null;
  return AVATAR_FRAME_MAP.get(id) || null;
}

export function getBannerFrameById(id?: string | null): ProfileFrameDef | null {
  if (!id) return null;
  return BANNER_FRAME_MAP.get(id) || null;
}

// ============================================================================
// GLOBAL REAKTİF ÇERÇEVE ÖNBELLEĞİ (Uygulamadaki TÜM RekaAvatar'lara otomatik yansır!)
// ============================================================================

const FRAME_STORE_KEY = 'reka_user_avatar_frames_v1';
const avatarFrameByUsername = new Map<string, string | null>();
const listeners = new Set<() => void>();
let storeVersion = 0;

// Başlangıçta localStorage'dan yükle (anında görünüm için)
try {
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(FRAME_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string | null>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && AVATAR_FRAME_MAP.has(v)) {
          avatarFrameByUsername.set(k, v);
        }
      }
    }
  }
} catch {
  // ignore
}

function persistFrameStore() {
  try {
    if (typeof localStorage === 'undefined') return;
    const obj: Record<string, string | null> = {};
    let count = 0;
    for (const [k, v] of avatarFrameByUsername.entries()) {
      if (v) {
        obj[k] = v;
        count += 1;
        if (count >= 400) break;
      }
    }
    localStorage.setItem(FRAME_STORE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

export function registerUserAvatarFrame(
  username?: string | null,
  avatarFrameId?: string | null
): void {
  const key = (username || '').trim().toLowerCase();
  if (!key) return;
  const normalized = avatarFrameId && AVATAR_FRAME_MAP.has(avatarFrameId) ? avatarFrameId : null;
  const prev = avatarFrameByUsername.get(key);
  if (prev === normalized) return;
  if (normalized) {
    avatarFrameByUsername.set(key, normalized);
  } else {
    avatarFrameByUsername.delete(key);
  }
  storeVersion += 1;
  persistFrameStore();
  listeners.forEach((fn) => fn());
}

function subscribeFrameStore(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getFrameStoreSnapshot() {
  return storeVersion;
}

export function useResolvedAvatarFrame(
  username?: string | null,
  explicitFrameId?: string | null
): ProfileFrameDef | null {
  useSyncExternalStore(subscribeFrameStore, getFrameStoreSnapshot, getFrameStoreSnapshot);
  if (explicitFrameId !== undefined) {
    return getAvatarFrameById(explicitFrameId);
  }
  const key = (username || '').trim().toLowerCase();
  if (!key) return null;
  return getAvatarFrameById(avatarFrameByUsername.get(key) || null);
}
