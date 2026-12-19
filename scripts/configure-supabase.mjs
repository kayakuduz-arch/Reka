/**
 * Reka 0.1.1 — Supabase Otomatik Kurulum Aracı (Official Management API)
 *
 * Kullanım:
 *   $env:SUPABASE_ACCESS_TOKEN="sbp_..."
 *   node scripts/configure-supabase.mjs
 *
 * İsteğe bağlı Google OAuth değişkenleri:
 *   $env:GOOGLE_CLIENT_ID="..."
 *   $env:GOOGLE_CLIENT_SECRET="..."
 *
 * Bu betik:
 *   1. SQL migration dosyasını (001_reka_auth_schema.sql) projeye uygular.
 *   2. E-posta doğrulama ve şifre sıfırlama için 6 haneli {{ .Token }} şablonlarını ayarlar.
 *   3. Site URL ve OAuth callback adreslerini yapılandırır.
 *   4. Yalnızca istemciye uygun public anon anahtarını okuyup yerel .env dosyasını oluşturur
 *      (service_role anahtarı kesinlikle istemci dosyasına yazılmaz).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'ybetewwsqjvsvrafpnhj';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const SITE_URL = process.env.REKA_SITE_URL || 'reka://auth/callback';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

if (!ACCESS_TOKEN) {
  console.error(
    'Hata: SUPABASE_ACCESS_TOKEN ortam değişkeni tanımlı değil.\n' +
      'https://supabase.com/dashboard/account/tokens adresinden bir Personal Access Token oluşturup tekrar çalıştırın.'
  );
  process.exit(1);
}

const API_BASE = 'https://api.supabase.com/v1';

async function apiRequest(endpoint, { method = 'GET', body } = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase API hatası (${response.status} ${endpoint}): ${text}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  return response.text();
}

async function main() {
  console.log(`Reka 0.1.1 Supabase kurulumu başlıyor (proje: ${PROJECT_REF})...`);

  // 1. Apply all SQL migrations in alphabetical order
  const migrationsDir = path.join(rootDir, 'supabase', 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  console.log('1/3 Veritabanı şeması, trigger, RLS ve Storage politikaları uygulanıyor...');
  for (const fileName of migrationFiles) {
    const sqlPath = path.join(migrationsDir, fileName);
    const migrationSql = fs.readFileSync(sqlPath, 'utf8');
    await apiRequest(`/projects/${PROJECT_REF}/database/query`, {
      method: 'POST',
      body: { query: migrationSql },
    });
    console.log(`    ✓ ${fileName} başarıyla uygulandı.`);
  }

  // 2. Configure Auth (email OTP templates + redirects + optional Google OAuth)
  const confirmHtml = fs.readFileSync(
    path.join(rootDir, 'supabase', 'templates', 'confirm_signup.html'),
    'utf8'
  );
  const recoveryHtml = fs.readFileSync(
    path.join(rootDir, 'supabase', 'templates', 'reset_password.html'),
    'utf8'
  );

  const authPatch = {
    site_url: SITE_URL,
    uri_allow_list: [
      'reka://auth/callback',
      'reka://**',
      'https://localhost',
      'https://localhost/auth/callback',
      'capacitor://localhost',
      'http://localhost:5173/auth/callback',
    ].join(','),
    mailer_autoconfirm: false,
    mailer_otp_length: 6,
    mailer_otp_exp: 3600,
    password_min_length: 8,
    mailer_subjects_confirmation: 'Reka doğrulama kodun: {{ .Token }}',
    mailer_templates_confirmation_content: confirmHtml,
    mailer_subjects_recovery: 'Reka şifre sıfırlama kodun: {{ .Token }}',
    mailer_templates_recovery_content: recoveryHtml,
  };

  if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
    authPatch.external_google_enabled = true;
    authPatch.external_google_client_id = GOOGLE_CLIENT_ID;
    authPatch.external_google_secret = GOOGLE_CLIENT_SECRET;
  }

  console.log('2/3 Supabase Auth e-posta doğrulama ve 6 haneli OTP şablonları ayarlanıyor...');
  await apiRequest(`/projects/${PROJECT_REF}/config/auth`, {
    method: 'PATCH',
    body: authPatch,
  });
  console.log('    ✓ Auth ayarları ve Türkçe 6 haneli {{ .Token }} şablonları güncellendi.');
  if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
    console.log('    ✓ Google OAuth sağlayıcısı etkinleştirildi.');
  } else {
    console.log(
      '    ℹ Google OAuth için GOOGLE_CLIENT_ID ve GOOGLE_CLIENT_SECRET verilmedi; gerekirse Supabase Dashboard > Auth > Providers > Google ekranından etkinleştirin.'
    );
  }

  // 3. Fetch ONLY public anon / publishable key and write .env
  console.log('3/3 İstemci için genel (anon) API anahtarı alınıyor...');
  const keys = await apiRequest(`/projects/${PROJECT_REF}/api-keys`);
  const publicKeyObj =
    keys.find((k) => k.name === 'anon') ||
    keys.find((k) => k.type === 'publishable');

  if (!publicKeyObj?.api_key) {
    throw new Error('Proje için uygun genel (anon/publishable) anahtar bulunamadı.');
  }

  const supabaseUrl = `https://${PROJECT_REF}.supabase.co`;
  const envContent = [
    '# Reka 0.1.1 — Canlı (Public) ortam değişkenleri (bu dosyayı git deposuna eklemeyin)',
    `VITE_SUPABASE_URL=${supabaseUrl}`,
    `VITE_SUPABASE_ANON_KEY=${publicKeyObj.api_key}`,
    'VITE_NATIVE_OAUTH_REDIRECT_URL=reka://auth/callback',
    'VITE_OAUTH_REDIRECT_URL=',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(rootDir, '.env'), envContent, 'utf8');
  console.log('    ✓ Yerel .env dosyası yalnızca genel anon anahtarı ile oluşturuldu.');
  console.log('\nKurulum tamamlandı! Uygulamayı başlatmak için: npm run dev');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
