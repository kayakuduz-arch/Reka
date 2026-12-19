/**
 * Reka 0.1.2 — Gerçek Supabase Uçtan Uca (E2E) Doğrulama Testi
 *
 * Test edilen senaryolar:
 *  1. 1.000 kelimelik biyografi kaydedilir; 1.001. kelimede veritabanı tarafından engellenir.
 *  2. 5 profil fotoğrafı yüklenir, sıralama değiştirilir, ana avatar otomatik değişir, 6. fotoğraf engellenir,
 *     silme sonrası boşluk kalmadan sıradaki ana avatar olur.
 *  3. Takip et / takipten çık, kendi kendini takip engeli ve takipçi sayacı doğrulanır.
 *  4. Fotoğraflı gönderi paylaşılır, akışta/profilde görünür, beğeni/yorum/kaydetme kalıcıdır,
 *     yorum kapatma yeni yorumu engeller, kaydedilenler yalnızca sahibine görünür.
 *  5. 24 saatlik hikâye paylaşılır, başka hesap görüntüler, izleyenler listesinde görünür,
 *     süre dolunca (24 sa sonra) hem stories tablosundan hem story-media erişiminden gizlenir.
 *  6. Yetkisiz kullanıcı (User B), User A'nın profil fotoğrafını, gönderisini, hikâyesini veya Storage dosyasını
 *     düzenleyemez veya silemez.
 *
 * Tüm geçici test kullanıcıları ve dosyaları test sonunda temizlenir.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'ybetewwsqjvsvrafpnhj';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!ACCESS_TOKEN) {
  console.error('Hata: SUPABASE_ACCESS_TOKEN gerekli.');
  process.exit(1);
}

// Read public URL & anon key from .env
const envMap = {};
for (const line of fs.readFileSync(path.join(rootDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) envMap[m[1]] = m[2].trim();
}

const SUPABASE_URL = envMap.VITE_SUPABASE_URL;
const ANON_KEY = envMap.VITE_SUPABASE_ANON_KEY;

async function mgmtSql(query) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    }
  );
  if (!res.ok) {
    throw new Error(`Mgmt SQL failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function makeAnonClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function createAndSignInTestUser(suffix) {
  const email = `reka.e2e.${suffix}@example.com`;
  const password = `RekaTest!${suffix}`;
  const username = `reka_e2e_${suffix}`;

  const client = makeAnonClient();
  const { data: signUpData, error: signUpErr } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
        display_name: `Reka Test ${suffix}`,
        birth_date: '1999-05-15',
        auth_provider: 'email',
      },
    },
  });
  if (signUpErr || !signUpData.user) {
    throw new Error(`SignUp failed for ${username}: ${signUpErr?.message}`);
  }

  const userId = signUpData.user.id;

  // Confirm email server-side ONLY for ephemeral automated E2E user
  await mgmtSql(
    `update auth.users set email_confirmed_at = now() where id = '${userId}';`
  );

  const { data: loginData, error: loginErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (loginErr || !loginData.session) {
    throw new Error(`SignIn failed for ${username}: ${loginErr?.message}`);
  }

  return { client, userId, username, email };
}

async function main() {
  const stamp = Date.now().toString(36);
  const cleanupFiles = { avatars: [], 'post-media': [], 'story-media': [] };
  const cleanupUserIds = [];

  try {
    console.log('0. İki gerçek test hesabı oluşturuluyor...');
    const userA = await createAndSignInTestUser(`a_${stamp}`);
    const userB = await createAndSignInTestUser(`b_${stamp}`);
    cleanupUserIds.push(userA.userId, userB.userId);
    console.log(`   ✓ Hesaplar hazır: @${userA.username} ve @${userB.username}`);

    // =========================================================================
    // TEST 1: Biyografi 1.000 kelime sınırı (1.000 geçer, 1.001 engellenir)
    // =========================================================================
    console.log('1. Biyografi 1.000 kelime testi...');
    const bio1000 = Array.from({ length: 1000 }, (_, i) => `kelime${i + 1}`).join(' ');
    const bio1001 = `${bio1000} fazla`;

    const res1000 = await userA.client
      .from('profiles')
      .update({ bio: bio1000 })
      .eq('id', userA.userId);
    assert.equal(res1000.error, null, `1000 kelime reddedildi: ${res1000.error?.message}`);

    const res1001 = await userA.client
      .from('profiles')
      .update({ bio: bio1001 })
      .eq('id', userA.userId);
    assert.ok(res1001.error, '1001 kelimelik biyografi veritabanında engellenmeliydi!');
    console.log('   ✓ 1.000 kelime kaydedildi, 1.001. kelime veritabanında engellendi.');

    // =========================================================================
    // TEST 2: 5'li profil fotoğrafı galerisi, sıralama, ana avatar ve 6. engel
    // =========================================================================
    console.log('2. 5 profil fotoğrafı, sıralama, silme ve 6. fotoğraf engeli testi...');
    const uploadedPhotos = [];
    for (let pos = 1; pos <= 5; pos += 1) {
      const p = `${userA.userId}/avatar-${pos}-${stamp}.png`;
      const up = await userA.client.storage
        .from('avatars')
        .upload(p, TINY_PNG, { contentType: 'image/png' });
      assert.equal(up.error, null, `Avatar ${pos} yüklenemedi: ${up.error?.message}`);
      cleanupFiles.avatars.push(p);

      const ins = await userA.client
        .from('profile_photos')
        .insert({ user_id: userA.userId, storage_path: p, position: pos })
        .select('*')
        .single();
      assert.equal(ins.error, null, `profile_photos ${pos} eklenemedi: ${ins.error?.message}`);
      uploadedPhotos.push(ins.data);
    }

    // 6. fotoğraf engellenmeli
    const sixth = await userA.client.from('profile_photos').insert({
      user_id: userA.userId,
      storage_path: `${userA.userId}/avatar-6.png`,
      position: 5,
    });
    assert.ok(sixth.error, '6. profil fotoğrafı engellenmeliydi!');

    // Başka kullanıcı (User B), User A'nın klasörüne yükleyememeli ve fotoğrafını silememeli
    const forgedUpload = await userB.client.storage
      .from('avatars')
      .upload(`${userA.userId}/forged.png`, TINY_PNG, { contentType: 'image/png' });
    assert.ok(forgedUpload.error, 'Başka kullanıcı başkasının avatars klasörüne yükleyememeli!');

    const forgedDeleteRpc = await userB.client.rpc('delete_profile_photo', {
      p_photo_id: uploadedPhotos[0].id,
    });
    assert.ok(forgedDeleteRpc.error, 'Başka kullanıcı başkasının profil fotoğrafını silememeli!');

    // Sıralama değiştir: 2. fotoğrafı 1. sıraya al -> ana avatar otomatik güncellenmeli
    const newOrder = [
      uploadedPhotos[1].id,
      uploadedPhotos[0].id,
      uploadedPhotos[2].id,
      uploadedPhotos[3].id,
      uploadedPhotos[4].id,
    ];
    const reorderRes = await userA.client.rpc('reorder_profile_photos', {
      p_photo_ids: newOrder,
    });
    assert.equal(reorderRes.error, null, `Sıralama hatası: ${reorderRes.error?.message}`);

    const afterReorderProfile = await userA.client
      .from('profiles')
      .select('avatar_path')
      .eq('id', userA.userId)
      .single();
    assert.equal(
      afterReorderProfile.data.avatar_path,
      uploadedPhotos[1].storage_path,
      'Ana avatar 1. sıradaki yeni fotoğrafa geçmedi!'
    );

    // Ana fotoğrafı sil -> sıradaki (uploadedPhotos[0]) otomatik ana avatar olmalı
    const delPrimary = await userA.client.rpc('delete_profile_photo', {
      p_photo_id: uploadedPhotos[1].id,
    });
    assert.equal(delPrimary.error, null);
    const afterDelProfile = await userA.client
      .from('profiles')
      .select('avatar_path')
      .eq('id', userA.userId)
      .single();
    assert.equal(
      afterDelProfile.data.avatar_path,
      uploadedPhotos[0].storage_path,
      'Ana fotoğraf silinince sıradaki fotoğraf otomatik ana avatar olmadı!'
    );
    console.log('   ✓ 5 fotoğraf, 6. engel, yeniden sıralama, silme ve yetki koruması doğrulandı.');

    // =========================================================================
    // TEST 3: Takip et / takipten çık / kendi kendini takip engeli
    // =========================================================================
    console.log('3. Takip et / takipten çık testi...');
    const selfFollow = await userA.client
      .from('follows')
      .insert({ follower_id: userA.userId, following_id: userA.userId });
    assert.ok(selfFollow.error, 'Kullanıcı kendini takip edememeli!');

    const f1 = await userA.client
      .from('follows')
      .insert({ follower_id: userA.userId, following_id: userB.userId });
    assert.equal(f1.error, null);

    const dupFollow = await userA.client
      .from('follows')
      .insert({ follower_id: userA.userId, following_id: userB.userId });
    assert.ok(dupFollow.error, 'Tekrarlı takip engellenmeli!');

    const count1 = await userB.client
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', userB.userId);
    assert.equal(count1.count, 1);

    const unf = await userA.client
      .from('follows')
      .delete()
      .eq('follower_id', userA.userId)
      .eq('following_id', userB.userId);
    assert.equal(unf.error, null);

    const count0 = await userB.client
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', userB.userId);
    assert.equal(count0.count, 0);
    console.log('   ✓ Takip et, takipten çık, tekrarlı/kendi takip engeli ve sayaçlar doğrulandı.');

    // =========================================================================
    // TEST 4: Fotoğraflı gönderi, beğeni, yorum, kaydetme ve RLS yetki koruması
    // =========================================================================
    console.log('4. Gönderi, beğeni, yorum, kaydetme ve yetki koruma testi...');
    const postMediaPath = `${userA.userId}/post-1-${stamp}.png`;
    const upPostMedia = await userA.client.storage
      .from('post-media')
      .upload(postMediaPath, TINY_PNG, { contentType: 'image/png' });
    assert.equal(upPostMedia.error, null);
    cleanupFiles['post-media'].push(postMediaPath);

    const postIns = await userA.client
      .from('posts')
      .insert({
        author_id: userA.userId,
        caption: 'Reka 0.1.2 ilk gerçek gönderi',
        location: 'İstanbul',
        comments_disabled: false,
      })
      .select('*')
      .single();
    assert.equal(postIns.error, null);
    const postId = postIns.data.id;

    const pmIns = await userA.client.from('post_media').insert({
      post_id: postId,
      storage_path: postMediaPath,
      media_type: 'image',
      aspect_ratio: '1:1',
      position: 1,
    });
    assert.equal(pmIns.error, null);

    // User B gönderiyi görebilmeli, beğenebilmeli, yorum yapabilmeli ve kaydedebilmeli
    const visibleToB = await userB.client
      .from('posts')
      .select('*')
      .eq('id', postId)
      .single();
    assert.equal(visibleToB.data?.id, postId);

    assert.equal(
      (await userB.client.from('likes').insert({ user_id: userB.userId, post_id: postId })).error,
      null
    );
    assert.ok(
      (await userB.client.from('likes').insert({ user_id: userB.userId, post_id: postId })).error,
      'Aynı gönderi iki kez beğenilememeli!'
    );

    const commentIns = await userB.client
      .from('comments')
      .insert({ post_id: postId, author_id: userB.userId, body: 'Harika görünüyor!' })
      .select('*')
      .single();
    assert.equal(commentIns.error, null);

    assert.equal(
      (await userB.client.from('saved_posts').insert({ user_id: userB.userId, post_id: postId })).error,
      null
    );

    // Kaydedilenler yalnızca kaydedene görünmeli: User A, User B'nin kaydını görememeli!
    const aSeesBSaved = await userA.client
      .from('saved_posts')
      .select('*')
      .eq('user_id', userB.userId);
    assert.equal(aSeesBSaved.data?.length, 0, 'Başka kullanıcı başkasının kaydedilenlerini görememeli!');

    // User B, User A'nın gönderisini düzenleyememeli ve silememeli
    await userB.client.from('posts').update({ caption: 'Hacked' }).eq('id', postId);
    await userB.client.from('posts').delete().eq('id', postId);
    const checkPostIntact = await userA.client
      .from('posts')
      .select('caption')
      .eq('id', postId)
      .single();
    assert.equal(checkPostIntact.data?.caption, 'Reka 0.1.2 ilk gerçek gönderi');

    // User A yorumları kapattığında User B yeni yorum ekleyememeli
    await userA.client.from('posts').update({ comments_disabled: true }).eq('id', postId);
    const blockedComment = await userB.client
      .from('comments')
      .insert({ post_id: postId, author_id: userB.userId, body: 'Kapalı yoruma deneme' });
    assert.ok(blockedComment.error, 'Yorumlar kapalıyken yeni yorum eklenememeli!');
    console.log('   ✓ Gönderi, beğeni, yorum, özel kaydetme ve yetkisiz düzenleme/silme koruması doğrulandı.');

    // =========================================================================
    // TEST 5: 24 saatlik hikâye, izlenme listesi ve süre dolunca gizlenme
    // =========================================================================
    console.log('5. 24 saatlik hikâye, izlenme kaydı ve 24 saat sonu gizlenme testi...');
    const storyPath = `${userA.userId}/story-1-${stamp}.png`;
    const upStory = await userA.client.storage
      .from('story-media')
      .upload(storyPath, TINY_PNG, { contentType: 'image/png' });
    assert.equal(upStory.error, null);
    cleanupFiles['story-media'].push(storyPath);

    const storyIns = await userA.client
      .from('stories')
      .insert({
        author_id: userA.userId,
        storage_path: storyPath,
        media_type: 'image',
        filter_name: 'buz',
        elements: [{ id: 'e1', type: 'text', x: 50, y: 50, text: 'Merhaba Reka' }],
      })
      .select('*')
      .single();
    assert.equal(storyIns.error, null);
    const storyId = storyIns.data.id;

    // expires_at == created_at + 24 saat kontrolü
    const diffHours =
      (new Date(storyIns.data.expires_at).getTime() -
        new Date(storyIns.data.created_at).getTime()) /
      (1000 * 60 * 60);
    assert.ok(Math.abs(diffHours - 24) < 0.01, `expires_at 24 saat değil: ${diffHours}`);

    // User B aktif hikâyeyi görebilmeli, imzalı URL alabilmeli ve izlenme kaydedebilmeli
    const bActiveStory = await userB.client
      .from('stories')
      .select('*')
      .eq('id', storyId)
      .single();
    assert.equal(bActiveStory.data?.id, storyId);

    const bSignedActive = await userB.client.storage
      .from('story-media')
      .createSignedUrl(storyPath, 300);
    assert.equal(bSignedActive.error, null, 'Aktif hikâye medyasına erişilemedi!');

    assert.equal(
      (await userB.client.from('story_views').insert({ story_id: storyId, viewer_id: userB.userId })).error,
      null
    );
    assert.ok(
      (await userB.client.from('story_views').insert({ story_id: storyId, viewer_id: userB.userId })).error,
      'Aynı izleyici için tekrarlı story_views kaydı engellenmeli!'
    );

    // User A izleyenler listesinde User B'yi görmeli
    const viewers = await userA.client
      .from('story_views')
      .select('viewer_id')
      .eq('story_id', storyId);
    assert.equal(viewers.data?.length, 1);
    assert.equal(viewers.data[0].viewer_id, userB.userId);

    // User B, User A'nın hikâyesini silememeli
    await userB.client.from('stories').delete().eq('id', storyId);
    const storyStillThere = await userA.client
      .from('stories')
      .select('id')
      .eq('id', storyId)
      .single();
    assert.equal(storyStillThere.data?.id, storyId);

    // 24 saat dolmuş gibi simüle et -> hikâye ve story-media erişimi User B için gizlenmeli!
    await mgmtSql(
      `update public.stories set expires_at = now() - interval '2 minutes' where id = '${storyId}';`
    );

    const bExpiredStory = await userB.client
      .from('stories')
      .select('*')
      .eq('id', storyId);
    assert.equal(
      bExpiredStory.data?.length,
      0,
      'Süresi geçmiş hikâye sorguda görünmemeli!'
    );

    const bSignedExpired = await userB.client.storage
      .from('story-media')
      .createSignedUrl(storyPath, 300);
    assert.ok(
      bSignedExpired.error,
      'Süresi geçmiş hikâyenin medya dosyası başka kullanıcıya imzalanmamalı!'
    );
    console.log('   ✓ 24 saatlik hikâye, izlenme listesi, yetki koruması ve süre sonu gizlenme doğrulandı.');

    console.log('\nTÜM GERÇEK SUPABASE E2E TESTLERİ BAŞARIYLA GEÇTİ!');
  } finally {
    // Temizlik: Storage dosyalarını ve geçici test kullanıcılarını sil
    for (const [bucket, paths] of Object.entries(cleanupFiles)) {
      if (paths.length > 0) {
        const quoted = paths.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');
        await mgmtSql(
          `delete from storage.objects where bucket_id = '${bucket}' and name in (${quoted});`
        ).catch(() => {});
      }
    }
    if (cleanupUserIds.length > 0) {
      const quotedIds = cleanupUserIds.map((id) => `'${id}'`).join(',');
      await mgmtSql(`delete from auth.users where id in (${quotedIds});`).catch(() => {});
    }
    console.log('Temizlik tamamlandı (geçici test verileri kaldırıldı).');
  }
}

main().catch((err) => {
  console.error('E2E TEST HATASI:', err.message);
  process.exit(1);
});
