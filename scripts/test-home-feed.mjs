/**
 * Reka Ana Akış Sistemi — Otomatik Kabul ve Güvenlik Test Paketi
 * Gerçek TypeScript motorunu (src/utils/homeFeedEngine.ts) ve 018 SQL migration'ını doğrular.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpBundle = path.join(rootDir, '.tmp-home-feed-test.mjs');

async function loadEngine() {
  await build({
    entryPoints: [path.join(rootDir, 'src/utils/homeFeedEngine.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: tmpBundle,
    plugins: [
      {
        name: 'stub-supabase-client',
        setup(b) {
          b.onResolve({ filter: /supabaseClient/ }, () => ({
            path: 'supabaseClient',
            namespace: 'stub',
          }));
          b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: `export const supabase = { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } };`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  return import(pathToFileURL(tmpBundle).href);
}

const NOW = Date.parse('2026-12-06T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function makePost(id, overrides = {}) {
  const authorId = overrides.author_id || `author-${id}`;
  return {
    id,
    author_id: authorId,
    content_type: overrides.content_type ?? 'post',
    deleted_at: overrides.deleted_at ?? null,
    moderation_status: overrides.moderation_status ?? 'active',
    caption: overrides.caption ?? `Post ${id}`,
    location: '',
    comments_disabled: false,
    is_ai_generated: false,
    music_label: '',
    extras: overrides.extras ?? { postType: overrides.content_type ?? 'post' },
    created_at: overrides.created_at ?? new Date(NOW - 2 * HOUR).toISOString(),
    updated_at: overrides.created_at ?? new Date(NOW - 2 * HOUR).toISOString(),
    author: {
      id: authorId,
      username: overrides.username || `user_${authorId}`,
      display_name: overrides.username || `User ${authorId}`,
      avatar_url: null,
      avatar_path: null,
      bio: '',
      website: '',
      is_private: overrides.is_private ?? false,
      resolvedAvatarUrl: null,
    },
    collaborators: overrides.collaborators ?? [],
    taggedUsers: [],
    media: overrides.media ?? [
      {
        id: `m-${id}`,
        post_id: id,
        storage_path: `p/${id}.jpg`,
        media_type: 'image',
        aspect_ratio: '1:1',
        position: 1,
        publicUrl: `https://example.com/${id}.jpg`,
      },
    ],
    likesCount: overrides.likesCount ?? 5,
    commentsCount: overrides.commentsCount ?? 2,
    viewsCount: 0,
    likedByMe: false,
    savedByMe: false,
    followedLiker: null,
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

try {
  const { buildHomeFeedPage } = await loadEngine();

  console.log('\n[1/2] Ana Akış Motoru Kabul Testleri:');

  test('1. İlk olarak takip edilen kişilerin görülmemiş postları gelir; keşfet öne geçmez', () => {
    const candidates = [
      makePost('disc-viral', { author_id: 'stranger-1', likesCount: 50000, commentsCount: 5000, created_at: new Date(NOW - 5 * 60_000).toISOString() }),
      makePost('foll-1', { author_id: 'friend-1', likesCount: 1, created_at: new Date(NOW - 3 * HOUR).toISOString() }),
      makePost('foll-2', { author_id: 'friend-2', likesCount: 0, created_at: new Date(NOW - 1 * HOUR).toISOString() }),
    ];
    const page1 = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['friend-1', 'friend-2']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      pageSize: 2,
      nowMs: NOW,
    });
    assert.deepEqual(
      page1.items.map((x) => x.post.id),
      ['foll-2', 'foll-1']
    );
    assert.ok(page1.items.every((x) => x.stage === 1));
    assert.equal(page1.hasMore, true);

    // 2. sayfada takip edilenler bittiği için Aşama 2 keşfet gelir
    const page2 = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['friend-1', 'friend-2']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      cursor: page1.nextCursor,
      excludePostIds: new Set(page1.items.map((x) => x.post.id)),
      pageSize: 2,
      nowMs: NOW,
    });
    assert.deepEqual(
      page2.items.map((x) => x.post.id),
      ['disc-viral']
    );
    assert.equal(page2.items[0].stage, 2);
    assert.equal(page2.hasMore, false);
  });

  test('2. Reels, Reks, short_video ve shorts kesinlikle filtrelenir; video içeren normal post izinli kalır', () => {
    const videoMedia = [{ id: 'vm', post_id: 'x', storage_path: 'v.mp4', media_type: 'video', aspect_ratio: 'original', position: 1, publicUrl: '' }];
    const candidates = [
      makePost('reel-1', { author_id: 'friend-1', content_type: 'reel', media: videoMedia, extras: { reks: { isReks: true }, postType: 'reel' } }),
      makePost('reks-2', { author_id: 'friend-1', content_type: 'reks', media: videoMedia, extras: { postType: 'reks' } }),
      makePost('short-3', { author_id: 'friend-1', content_type: 'short_video', media: videoMedia, extras: { postType: 'short_video' } }),
      makePost('shorts-4', { author_id: 'friend-1', content_type: 'shorts', media: videoMedia, extras: { postType: 'shorts' } }),
      makePost('legacy-reks', { author_id: 'friend-1', content_type: 'post', media: videoMedia, extras: {} }),
      makePost('normal-video-post', { author_id: 'friend-1', content_type: 'post', media: videoMedia, extras: { postType: 'post' } }),
      makePost('normal-photo-post', { author_id: 'friend-1', content_type: 'post', extras: { postType: 'post' } }),
    ];
    const res = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['friend-1']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      pageSize: 12,
      nowMs: NOW,
    });
    const ids = res.items.map((x) => x.post.id).sort();
    assert.deepEqual(ids, ['normal-photo-post', 'normal-video-post']);
  });

  test('3. Görülen postlar hemen tekrar gelmez; 7 gün sonra Aşama 3\'te en eski görülenden yeniye gelir', () => {
    const candidates = [
      makePost('unseen-disc', { author_id: 'pub-1' }),
      makePost('seen-2d', { author_id: 'friend-1' }),
      makePost('seen-9d', { author_id: 'friend-1' }),
      makePost('seen-14d', { author_id: 'friend-2' }),
    ];
    const views = new Map([
      ['seen-2d', { post_id: 'seen-2d', first_seen_at: new Date(NOW - 2 * DAY).toISOString(), last_seen_at: new Date(NOW - 2 * DAY).toISOString(), seen_count: 1, last_session_id: 'old' }],
      ['seen-9d', { post_id: 'seen-9d', first_seen_at: new Date(NOW - 9 * DAY).toISOString(), last_seen_at: new Date(NOW - 9 * DAY).toISOString(), seen_count: 1, last_session_id: 'old' }],
      ['seen-14d', { post_id: 'seen-14d', first_seen_at: new Date(NOW - 14 * DAY).toISOString(), last_seen_at: new Date(NOW - 14 * DAY).toISOString(), seen_count: 1, last_session_id: 'old' }],
    ]);
    const res = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['friend-1', 'friend-2']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: views,
      sessionId: 'curr-sess',
      cooldownDays: 7,
      pageSize: 10,
      nowMs: NOW,
    });
    assert.deepEqual(
      res.items.map((x) => [x.post.id, x.stage]),
      [
        ['unseen-disc', 2],
        ['seen-14d', 3],
        ['seen-9d', 3],
        ['seen-2d', 4],
      ]
    );
  });

  test('4. Acil son içerik havuzu (Aşama 4): boş kalmaz, önce takip edilenler sonra keşfet, en eski görülen önce', () => {
    const candidates = [
      makePost('pub-old', { author_id: 'pub-1' }),
      makePost('foll-recent', { author_id: 'friend-1' }),
      makePost('foll-older', { author_id: 'friend-2' }),
    ];
    const views = new Map([
      ['pub-old', { post_id: 'pub-old', first_seen_at: new Date(NOW - 5 * DAY).toISOString(), last_seen_at: new Date(NOW - 5 * DAY).toISOString(), seen_count: 1, last_session_id: 'prev' }],
      ['foll-recent', { post_id: 'foll-recent', first_seen_at: new Date(NOW - 1 * DAY).toISOString(), last_seen_at: new Date(NOW - 1 * DAY).toISOString(), seen_count: 1, last_session_id: 'prev' }],
      ['foll-older', { post_id: 'foll-older', first_seen_at: new Date(NOW - 4 * DAY).toISOString(), last_seen_at: new Date(NOW - 4 * DAY).toISOString(), seen_count: 1, last_session_id: 'prev' }],
    ]);
    const res = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['friend-1', 'friend-2']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: views,
      sessionId: 'curr-sess',
      cooldownDays: 7,
      pageSize: 10,
      nowMs: NOW,
    });
    assert.deepEqual(
      res.items.map((x) => [x.post.id, x.stage]),
      [
        ['foll-older', 4],
        ['foll-recent', 4],
        ['pub-old', 4],
      ]
    );
  });

  test('5. Güvenlik filtreleri: engelli, sessize alınan, gizli yetkisiz, şikâyet edilen, silinmiş ve moderasyonca kaldırılmış postlar görünmez', () => {
    const candidates = [
      makePost('ok-followed-private', { author_id: 'priv-friend', is_private: true }),
      makePost('bad-unfollowed-private', { author_id: 'priv-stranger', is_private: true }),
      makePost('bad-blocked', { author_id: 'blocked-user' }),
      makePost('bad-muted', { author_id: 'muted-user' }),
      makePost('bad-reported', { author_id: 'friend-1' }),
      makePost('bad-deleted', { author_id: 'friend-1', deleted_at: new Date(NOW).toISOString() }),
      makePost('bad-hidden', { author_id: 'friend-1', moderation_status: 'hidden' }),
      makePost('bad-removed', { author_id: 'friend-1', moderation_status: 'removed' }),
      makePost('ok-public', { author_id: 'pub-1', is_private: false }),
    ];
    const res = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['priv-friend', 'friend-1', 'blocked-user', 'muted-user']),
      blockedIds: new Set(['blocked-user']),
      mutedIds: new Set(['muted-user']),
      reportedPostIds: new Set(['bad-reported']),
      viewsByPostId: new Map(),
      pageSize: 20,
      nowMs: NOW,
    });
    assert.deepEqual(
      res.items.map((x) => x.post.id),
      ['ok-followed-private', 'ok-public']
    );
  });

  test('6. Cursor tabanlı sayfalama: 25 post boyunca sıfır tekrar ve eksiksiz geçiş', () => {
    const candidates = Array.from({ length: 25 }, (_, i) =>
      makePost(`p-${String(i + 1).padStart(2, '0')}`, {
        author_id: i < 14 ? 'friend-1' : 'pub-1',
        created_at: new Date(NOW - (i + 1) * HOUR).toISOString(),
      })
    );
    let cursor = null;
    const seenIds = [];
    const excludeSet = new Set();
    let safety = 0;
    while (safety < 10) {
      safety += 1;
      const page = buildHomeFeedPage({
        viewerId: 'me',
        candidates,
        followedIds: new Set(['friend-1']),
        blockedIds: new Set(),
        mutedIds: new Set(),
        reportedPostIds: new Set(),
        viewsByPostId: new Map(),
        cursor,
        excludePostIds: excludeSet,
        pageSize: 10,
        nowMs: NOW,
      });
      for (const item of page.items) {
        assert.equal(excludeSet.has(item.post.id), false, `Duplicate found: ${item.post.id}`);
        excludeSet.add(item.post.id);
        seenIds.push(item.post.id);
      }
      if (!page.hasMore) break;
      cursor = page.nextCursor;
    }
    assert.equal(seenIds.length, 25);
  });

  test('7. Takipten çıkma & yeniden takip durumu değişiklikleri akışı doğru günceller', () => {
    const candidates = [
      makePost('a-pub', { author_id: 'alice', is_private: false }),
      makePost('b-priv', { author_id: 'bob', is_private: true }),
    ];
    const followedBefore = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['alice', 'bob']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      nowMs: NOW,
    });
    assert.equal(followedBefore.items.every((x) => x.stage === 1), true);
    assert.equal(followedBefore.items.length, 2);

    // İkisini de takipten çık: gizli bob tamamen gider, herkese açık alice Aşama 2 keşfete düşer
    const afterUnfollow = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      nowMs: NOW,
    });
    assert.deepEqual(
      afterUnfollow.items.map((x) => [x.post.id, x.stage]),
      [['a-pub', 2]]
    );

    // Alice'i tekrar takip edince yeniden Aşama 1 önceliğine çıkar
    const afterRefollow = buildHomeFeedPage({
      viewerId: 'me',
      candidates,
      followedIds: new Set(['alice']),
      blockedIds: new Set(),
      mutedIds: new Set(),
      reportedPostIds: new Set(),
      viewsByPostId: new Map(),
      nowMs: NOW,
    });
    assert.deepEqual(
      afterRefollow.items.map((x) => [x.post.id, x.stage]),
      [['a-pub', 1]]
    );
  });

  console.log('\n[2/2] SQL Migration 018 Güvenlik & Şema Denetimi:');
  const sql = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/018_reka_home_feed_system.sql'),
    'utf8'
  );

  test('8. feed_post_views tablosu, unique (user_id, post_id) ve RLS kuralları mevcut', () => {
    assert.match(sql, /create table if not exists public\.feed_post_views/i);
    assert.match(sql, /unique\s*\(\s*user_id\s*,\s*post_id\s*\)/i);
    assert.match(sql, /alter table public\.feed_post_views enable row level security/i);
    assert.match(sql, /feed_post_views_user_post_last_seen_idx/i);
    assert.match(sql, /using\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i);
  });

  test('9. get_home_feed RPC yetki kontrolü, reels filtresi, blok/mute/gizli hesap koruması ve offset\'siz cursor içeriyor', () => {
    assert.match(sql, /create or replace function public\.get_home_feed/i);
    assert.match(sql, /p_user_id <> v_uid/i);
    assert.match(sql, /p\.content_type = 'post'/i);
    assert.match(sql, /not in \('reel', 'reks', 'short_video', 'shorts'\)/i);
    assert.match(sql, /p\.deleted_at is null/i);
    assert.match(sql, /p\.moderation_status = 'active'/i);
    assert.match(sql, /public\.user_blocks/i);
    assert.match(sql, /public\.user_mutes/i);
    assert.match(sql, /public\.content_reports/i);
    assert.match(sql, /pr\.is_private = false/i);
    const sqlWithoutComments = sql.replace(/--.*$/gm, '');
    assert.equal(/\boffset\b/i.test(sqlWithoutComments), false, 'SQL get_home_feed OFFSET kullanmamalı!');
  });

  console.log(`\nTÜM TESTLER BAŞARILI (${passed}/${passed}) ✅\n`);
} finally {
  if (fs.existsSync(tmpBundle)) {
    fs.unlinkSync(tmpBundle);
  }
}
