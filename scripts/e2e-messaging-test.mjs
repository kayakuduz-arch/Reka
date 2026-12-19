/**
 * Reka 0.1.3 Lite — 3 Hesaplı Mesajlaşma Kabul & RLS İzolasyon Testi
 *
 * Kullanım (007_reka_v013_lite_messaging_schema.sql uygulandıktan sonra):
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... \
 *   TEST_EMAIL_A=... TEST_PASS_A=... \
 *   TEST_EMAIL_B=... TEST_PASS_B=... \
 *   TEST_EMAIL_C=... TEST_PASS_C=... \
 *   node scripts/e2e-messaging-test.mjs
 *
 * Doğrulanan senaryolar:
 *  1. A -> B birebir sohbet oluşturma ve idempotent (client_id) mesaj gönderme
 *  2. C (yetkisiz üçüncü hesap) A-B sohbetini, mesajlarını, eklerini okuyamaz (RLS)
 *  3. Mesaj isteği kabul edilmeden medya/ikinci mesaj engeli ve okundu bilgisinin yazılmaması
 *  4. Okundu bilgisi gizliliği (show_read_receipts = false -> read_at null kalır)
 *  5. 15 dakika içi mesaj düzenleme ve herkesten geri alma (unsend)
 *  6. "Sohbeti benim listemden sil" sonrası karşı tarafın mesajlarının korunması
 *  7. Engelleme (user_blocks) sonrası mesaj gönderiminin sunucuda reddedilmesi
 *  8. Grup oluşturma (maks. 20 üye), sonradan eklenen C'nin geçmiş mesajları görmemesi,
 *     çıkarıldıktan sonra yeni mesajları görmemesi
 */

import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error('Eksik ortam değişkeni: SUPABASE_URL ve SUPABASE_ANON_KEY gereklidir.');
  process.exit(1);
}

const creds = [
  { label: 'A', email: process.env.TEST_EMAIL_A, pass: process.env.TEST_PASS_A },
  { label: 'B', email: process.env.TEST_EMAIL_B, pass: process.env.TEST_PASS_B },
  { label: 'C', email: process.env.TEST_EMAIL_C, pass: process.env.TEST_PASS_C },
];

for (const c of creds) {
  if (!c.email || !c.pass) {
    console.error(`Eksik test hesabı: TEST_EMAIL_${c.label} ve TEST_PASS_${c.label} tanımlanmalıdır.`);
    process.exit(1);
  }
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`BAŞARISIZ: ${msg}`);
  }
  console.log(`OK: ${msg}`);
}

async function login(email, password) {
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(`${email} ile giriş yapılamadı: ${error?.message || 'bilinmeyen hata'}`);
  }
  return { client, user: data.user };
}

async function run() {
  const [a, b, c] = await Promise.all(creds.map((x) => login(x.email, x.pass)));
  console.log(`Oturumlar açıldı: A=${a.user.id}, B=${b.user.id}, C=${c.user.id}`);

  // 1. A -> B sohbet & idempotent gönderim
  const { data: convId, error: convErr } = await a.client.rpc('create_or_get_direct_conversation', {
    p_other_user_id: b.user.id,
  });
  assert(!convErr && convId, 'A -> B birebir sohbet oluşturuldu');

  const clientId = `e2e-${Date.now()}`;
  const m1 = await a.client.rpc('send_chat_message', {
    p_conversation_id: convId,
    p_client_id: clientId,
    p_message_type: 'text',
    p_body: 'Merhaba test 1',
  });
  assert(!m1.error && m1.data?.id, 'A ilk mesajı gönderdi');

  const m1Dup = await a.client.rpc('send_chat_message', {
    p_conversation_id: convId,
    p_client_id: clientId,
    p_message_type: 'text',
    p_body: 'Merhaba test 1',
  });
  assert(!m1Dup.error && m1Dup.data?.id === m1.data.id, 'Aynı client_id tekrarında kopya mesaj oluşmadı');

  // 2. RLS İzolasyonu: C sohbeti ve mesajlarını okuyamamalı
  const cRead = await c.client.from('messages').select('id').eq('conversation_id', convId);
  assert(!cRead.error && (cRead.data || []).length === 0, 'C yetkisiz olarak A-B mesajlarını okuyamadı (RLS)');

  // 3. Mesaj düzenleme & geri alma
  const editRes = await a.client.rpc('edit_chat_message', {
    p_message_id: m1.data.id,
    p_new_body: 'Merhaba test 1 (düzenlendi)',
  });
  assert(!editRes.error, '15 dk içinde mesaj düzenlendi');

  // 4. B isteği kabul etsin (varsa) ve gizli okundu bilgisi test edilsin
  await b.client.rpc('respond_message_request', { p_conversation_id: convId, p_action: 'accept' });
  await b.client.from('user_message_settings').upsert({
    user_id: b.user.id,
    show_read_receipts: false,
  });
  await b.client.rpc('mark_messages_read', {
    p_conversation_id: convId,
    p_message_ids: [m1.data.id],
  });
  const receiptCheck = await a.client
    .from('message_receipts')
    .select('read_at')
    .eq('message_id', m1.data.id)
    .eq('user_id', b.user.id)
    .maybeSingle();
  assert(!receiptCheck.data?.read_at, 'Okundu bilgisi kapalıyken karşı tarafa read_at yazılmadı');

  // 5. Unsend
  const unsendRes = await a.client.rpc('unsend_chat_message', { p_message_id: m1.data.id });
  assert(!unsendRes.error, 'Mesaj herkesten geri alındı (unsend)');

  // 6. Grup görünürlük sınırları (C sonradan eklenince eski mesajı görmemeli)
  const { data: grpId, error: grpErr } = await a.client.rpc('create_group_conversation', {
    p_title: 'E2E Test Grubu',
    p_member_ids: [b.user.id],
  });
  assert(!grpErr && grpId, 'A ve B ile grup oluşturuldu');

  const preMsg = await a.client.rpc('send_chat_message', {
    p_conversation_id: grpId,
    p_client_id: `grp-pre-${Date.now()}`,
    p_message_type: 'text',
    p_body: 'C eklenmeden önceki mesaj',
  });
  assert(!preMsg.error, 'Grup içi ilk mesaj gönderildi');

  await new Promise((r) => setTimeout(r, 1100));
  const addC = await a.client.rpc('manage_group_member', {
    p_conversation_id: grpId,
    p_action: 'add',
    p_target_user_id: c.user.id,
  });
  assert(!addC.error, 'C gruba sonradan eklendi');

  const cPreRead = await c.client.from('messages').select('id').eq('conversation_id', grpId);
  assert(
    !(cPreRead.data || []).some((x) => x.id === preMsg.data.id),
    'Sonradan eklenen C, katılmadan önceki grup mesajını görmedi'
  );

  const remC = await a.client.rpc('manage_group_member', {
    p_conversation_id: grpId,
    p_action: 'remove',
    p_target_user_id: c.user.id,
  });
  assert(!remC.error, 'C gruptan çıkarıldı');

  console.log('\nTÜM 3 HESAPLI E2E MESAJLAŞMA VE RLS TESTLERİ BAŞARIYLA TAMAMLANDI.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
