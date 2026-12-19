# Reka 0.1.3 Lite — Mesajlaşma, Sosyal Akış, Profil, Hikâyeler & Supabase Auth

Reka için **Mecnun paleti** ile tasarlanmış, gerçek **Supabase Auth + PostgreSQL RLS + Private Storage + Realtime + WebRTC** üzerinde çalışan mobil öncelikli sosyal ağ ve mesajlaşma uygulaması (Web + Android APK).

---

## Sürüm 0.1.3 Lite — Kapsamlı Mesajlaşma Modülü

- **Gelen Kutusu (`/messages`):** `@kullaniciadi ▾` hesap değiştirici, gizlilik ayarları, yeni birebir/grup sohbet oluşturma, kişi ve mesaj araması, üst **Notlar (24 saat, 60 karakter, müzikli not)** ve **Harita** şeridi, sabit/okunmamış/arşiv filtreleri, **Mesaj İstekleri ve Spam** (çoklu seçimli `Düzenle`), uzun basma menüsü (**ücretsiz okundu bilgisi göndermeden ön izleme**, sabitle, okundu/okunmadı, arşivle, benim listemden sil, mesaj/arama sessize al).
- **Sohbet Ekranı (`/messages/:conversationId`):** Mecnun paletli gruplanan sohbet balonları, imleç tabanlı sayfalama, yanıtla / kaydırarak yanıtla, çift dokunma kalp tepkisi, 10 işlemli mesaj menüsü (tepkiler, yanıtla, kopyala, ilet, 15 dk içi düzenle, herkesten geri al, benden sil, en fazla 3 sabitleme, mesaj ayrıntıları, şikâyet), gerçek genlikli sesli mesaj kaydedici ve oynatıcı (`1x`/`1.5x`/`2x`), 3 sütunlu çoklu medya seçici (10 öğe, kırp/döndür, yükleme yüzdesi, tam ekran lightbox), Emoji / Çevrimdışı Reka Çıkartmaları / Kesimler (şeffaf PNG) / GIF / Müzik paneli, tek seferlik ve süreli canlı konum, Reka gönderi/hikâye/profil paylaşımı, canlı yazıyor / ses kaydediyor, hesaba özel taslaklar ve çevrimdışı kuyruk.
- **Sohbet Ayrıntıları, Gruplar & Aramalar:** Sohbet içi arama, 5 Mecnun teması (ortak/kişisel) ve yazı tipi/boyutu, süreli mesajlar (`Kapalı / 24 saat / 7 gün`), takma adlar, en fazla 20 üyeli gruplar (yönetici rolleri, iptal edilebilir davet bağlantısı `/messages/invite/:token` ve QR kod), paylaşılan medya/bağlantı/Reka sekmesi ve WebRTC birebir sesli/görüntülü aramalar.
- **Not:** Uçtan uca şifreleme (E2EE) bu sürümde uygulanmamıştır; arayüzde E2EE iddiası veya kilit rozeti kullanılmaz.

## Sürüm 0.1.1 (Korunan Kimlik Doğrulama Altyapısı)

- 3 adımlı hesap oluşturma (İsim, benzersiz kullanıcı adı, gizli doğum tarihi 13+, e-posta/şifre + güç göstergesi, 6 haneli `{{ .Token }}` OTP doğrulama)
- Giriş ekranı (hesap ifşa etmeyen hata metinleri, doğrulanmamış e-posta yönlendirmesi)
- Google OAuth (Web PKCE + Android Chrome Custom Tabs + `reka://auth/callback` deep-link + yeni Google kullanıcısı profil tamamlama + sağlayıcı çakışması ekranı)
- 3 ekranlı şifre sıfırlama (`resetPasswordForEmail` → `verifyOtp(recovery)` → `updateUser`)
- RLS korumalı `user_private` (doğum tarihi, sunucu zamanlı değiştirilemez `account_created_at`, `auth_provider`)

## Sürüm 0.1.2 — Sosyal Akış, Profil ve Hikâyeler

- **Ana Akış (`/home`):**
  - Üst çubukta `@kullaniciadi ▾` (hesap değiştirme alt sayfası / “Başka hesap ekle”), `+` oluştur, etkinlik kalbi (`/activity`) ve mesaj ikonu (`/messages` — “Direkt mesajlar yakında”).
  - Yatay **Hikâyeler** şeridi (“Hikâyen” + artı rozeti, buz mavisi görülmemiş halka, gümüş görülmüş halka).
  - Tam ekran **Hikâye Görüntüleyici:** üst ilerleme çubukları, sağ/sol dokunma, basılı tutarak duraklatma, aşağı kaydırarak kapatma, otomatik geçiş, 24 saat sonra gizlenme ve hikâye sahibine özel **Görüntüleyenler** listesi.
  - Sürekli kaydırılabilir **Gönderi Akışı:** çoklu medya (en fazla 10), kaydırma noktaları, beğenme, yorumlar alt sayfası, kaydetme, gönderi sahibi için düzenle/sil/yorumları kapat, diğer kullanıcılar için profiline git ve veri kayıpsız güvenli taslak bildir/engelle akışları.
  - 5 sekmeli alt menü: **Ana Sayfa**, **Keşfet**, **Oluştur**, **Kısa Videolar (yakında)**, **Profil**.
- **Profil & Profili Düzenle (`/profile`, `/u/:username`, `/profile/edit`):**
  - **5’li Profil Fotoğrafı Galerisi:** 1. sıra ana avatar olarak tüm uygulamada kullanılır; slot ekleme, kaldırma (otomatik sıralama ve son fotoğrafta varsayılan Reka avatarı), sürükle-bırak / oklarla sıralama, kırpma/yeniden konumlandırma ve tam ekran yatay kaydırmalı galeri.
  - **Kesin 1.000 Kelime Biyografi Kuralı:** Canlı `x / 1000 kelime` sayacı, 1.000 kelime aşımında kaydet engeli + PostgreSQL `public.count_words(bio) <= 1000` kısıtı; uzun biyografilerde profilde “daha fazla” açılır görünüm.
  - Takip Et / Takiptesin (takipten çıkma alt menüsü), takipçi/takip edilen listeleri, 3 sütunlu gönderi ızgarası ve yalnızca hesap sahibine görünür **Kaydedilenler** sekmesi.
- **Gönderi Oluşturma (`/create`):** Galeri/kamera seçimi, en fazla 10 medya, sıralama, kapak seçimi, 1:1 / 4:5 / özgün kırpma, açıklama, konum, yorumları kapatma, yükleme ilerleme çubuğu ve hata durumunda tekrar deneme.
- **Hikâye Oluşturma (`/create/story`):** Galeri/kamera, kırpma/yakınlaştırma, 4 Mecnun filtresi (*Buz*, *Sis*, *Açık Gökyüzü*, *Çelik*), Mecnun renkli metin (boyut + hizalama) ve sürüklenebilir/silinebilir çıkartmalar (*Konum*, *Saat*, *Anket*, *@Bahset*).

---

## Supabase Migration ve Storage Dosyaları

- [001_reka_auth_schema.sql](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/migrations/001_reka_auth_schema.sql) — `profiles`, `user_private`, auth trigger’ları, RLS ve RPC’ler
- [002_reka_social_schema.sql](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/migrations/002_reka_social_schema.sql) — `profiles` genişletmeleri (`bio` 1000 kelime kısıtı, `avatar_path`, `onboarding_completed`), `profile_photos` (en fazla 5 + ana avatar senkronizasyonu), `follows`, `posts`, `post_media` (en fazla 10), `likes`, `comments`, `saved_posts`, `stories` (24 saat kuralı), `story_views`, taslak `content_reports` / `user_blocks` ve tüm RLS politikaları
- [003_reka_storage_policies.sql](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/migrations/003_reka_storage_policies.sql) — `avatars`, `post-media` ve `story-media` bucket tanımları ve kullanıcı klasörü (`auth.uid()`) tabanlı Storage RLS politikaları
- [006_reka_v016_story_studio_likes_comments.sql](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/migrations/006_reka_v016_story_studio_likes_comments.sql) — Hikâye beğenileri, yorumları ve 30 filtre desteği
- [007_reka_v013_lite_messaging_schema.sql](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/migrations/007_reka_v013_lite_messaging_schema.sql) — Mesajlaşma tabloları, private `chat-media` bucket & Storage RLS, Realtime yayını ve atomik RPC’ler
- [cleanup-expired-messages/index.ts](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/functions/cleanup-expired-messages/index.ts) — Süresi dolan mesaj/not/canlı konum ve yetim depolama dosyalarını temizleyen Edge Function (cron ile tetiklenir)
- [send-chat-push/index.ts](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/functions/send-chat-push/index.ts) — Engelleme, sessize alma ve kilit ekranı gizliliğine saygılı FCM push Edge Function
- [confirm_signup.html](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/templates/confirm_signup.html) & [reset_password.html](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/supabase/templates/reset_password.html) — 6 haneli `{{ .Token }}` Türkçe e-posta şablonları

---

## Kurulum ve Test Komutları

Ortam değişkenleri için [.env.example](file:///C:/Users/mmrku/.gemini/antigravity/scratch/reka-0.1.1/.env.example) dosyasını `.env` olarak kopyalayın (`service_role` anahtarını asla istemciye koymayın).

```powershell
# Bağımlılıklar
npm.cmd install

# 1) 007_reka_v013_lite_messaging_schema.sql dosyasını Supabase SQL Editor üzerinden uygulayın
# 2) Tip kontrolü ve üretim derlemesi
npm.cmd run typecheck
npm.cmd run build

# 3) 3 hesaplı E2E mesajlaşma ve RLS izolasyon testi (007 uygulandıktan sonra)
node scripts/e2e-messaging-test.mjs
```
