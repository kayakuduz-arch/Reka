import { supabase } from './supabaseClient';
import {
  fetchActiveStoryGroups,
  fetchExplorePosts,
  searchProfiles,
} from './socialService';
import type { PostItem, ProfileSummary, StoryGroup } from '../types/social';
import {
  extractHashtags,
  foldTurkishForSearch,
  isHashtagModerated,
  normalizeHashtag,
} from '../utils/hashtagUtils';

export interface HashtagSuggestion {
  name: string;
  normalizedName: string;
  usageCount: number;
}

export interface HashtagSummary {
  id: string;
  name: string;
  normalizedName: string;
  usageCount: number;
  lastUsedAt: string;
  isFollowing: boolean;
  previewThumbs: string[];
}

export interface HashtagDetailPayload {
  hashtag: HashtagSummary;
  postsCount: number;
  storiesCount: number;
  popularPosts: PostItem[];
  recentPosts: PostItem[];
  storyGroups: StoryGroup[];
}

export interface ExploreHashtagSections {
  trending: HashtagSummary[];
  recommended: HashtagSummary[];
  followed: HashtagSummary[];
  recentSearches: string[];
}

const FOLLOWED_TAGS_KEY = 'reka_followed_hashtags_v1_';
const RECENT_TAG_SEARCH_KEY = 'reka_recent_hashtag_searches_v1_';

function readStrList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStrList(key: string, items: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function getRecentHashtagSearches(userId: string): string[] {
  return readStrList(`${RECENT_TAG_SEARCH_KEY}${userId}`).slice(0, 12);
}

export function recordRecentHashtagSearch(userId: string, rawTag: string): string[] {
  const norm = normalizeHashtag(rawTag);
  if (!norm) return getRecentHashtagSearches(userId);
  const existing = getRecentHashtagSearches(userId).filter((t) => t !== norm);
  const next = [norm, ...existing].slice(0, 12);
  writeStrList(`${RECENT_TAG_SEARCH_KEY}${userId}`, next);
  return next;
}

export function clearRecentHashtagSearches(userId: string): void {
  writeStrList(`${RECENT_TAG_SEARCH_KEY}${userId}`, []);
}

function getLocalFollowedTags(userId: string): Set<string> {
  return new Set(readStrList(`${FOLLOWED_TAGS_KEY}${userId}`));
}

function saveLocalFollowedTags(userId: string, set: Set<string>): void {
  writeStrList(`${FOLLOWED_TAGS_KEY}${userId}`, Array.from(set));
}

function isMissingTableErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

/**
 * Engellenen kullanıcılar ve gizli hesap erişim kontrolü için yardımcı küme.
 */
async function fetchVisibilityGuardSets(viewerId: string): Promise<{
  blockedIds: Set<string>;
  followingIds: Set<string>;
}> {
  const [bOut, bIn, fol] = await Promise.all([
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', viewerId),
    supabase.from('user_blocks').select('blocker_id').eq('blocked_id', viewerId),
    supabase.from('follows').select('following_id').eq('follower_id', viewerId),
  ]);
  const blockedIds = new Set<string>();
  for (const r of bOut.data || []) blockedIds.add(r.blocked_id as string);
  for (const r of bIn.data || []) blockedIds.add(r.blocker_id as string);
  const followingIds = new Set<string>((fol.data || []).map((r) => r.following_id as string));
  return { blockedIds, followingIds };
}

function isPostVisibleToViewer(
  post: PostItem,
  viewerId: string,
  blockedIds: Set<string>,
  followingIds: Set<string>
): boolean {
  if (blockedIds.has(post.author_id)) return false;
  if (post.author_id === viewerId) return true;
  if (post.author.is_private && !followingIds.has(post.author_id)) return false;
  return true;
}

/**
 * Kullanıcının takip ettiği normalize hashtag adlarını getirir (DB + yerel senkron).
 */
export async function fetchFollowedHashtagNames(userId: string): Promise<string[]> {
  const local = getLocalFollowedTags(userId);
  try {
    const { data, error } = await supabase
      .from('hashtag_follows')
      .select('hashtag_id, hashtags(normalized_name)')
      .eq('user_id', userId);
    if (!error && data) {
      const dbSet = new Set<string>();
      for (const row of data) {
        const joined = row.hashtags as unknown as { normalized_name?: string } | null;
        if (joined?.normalized_name) dbSet.add(joined.normalized_name);
      }
      saveLocalFollowedTags(userId, dbSet);
      return Array.from(dbSet);
    }
  } catch {
    // fallback
  }
  return Array.from(local);
}

/**
 * Bir hashtag'i takip et / takibi bırak (içerikler asla silinmez).
 */
export async function toggleFollowHashtag(
  userId: string,
  rawTag: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  const norm = normalizeHashtag(rawTag);
  if (!norm) return currentlyFollowing;

  const nextFollowing = !currentlyFollowing;
  catalogCache.delete(userId);
  const local = getLocalFollowedTags(userId);
  if (nextFollowing) local.add(norm);
  else local.delete(norm);
  saveLocalFollowedTags(userId, local);

  try {
    const { error } = await supabase.rpc('toggle_follow_hashtag', {
      p_raw_tag: norm,
      p_follow: nextFollowing,
    });
    if (error && !isMissingTableErr(error)) {
      throw error;
    }
  } catch {
    // Migration henüz uygulanmadıysa yerel takip durumu yine çalışır
  }
  return nextFollowing;
}

interface HashtagCatalogPayload {
  tags: HashtagSummary[];
  visiblePosts: PostItem[];
  visibleStories: StoryGroup[];
  followedSet: Set<string>;
  followingIds: Set<string>;
}

const CATALOG_TTL_MS = 45_000;
const catalogCache = new Map<string, { data: HashtagCatalogPayload; savedAt: number }>();
const catalogInFlight = new Map<string, Promise<HashtagCatalogPayload>>();

/**
 * Gönderi ve aktif hikâyelerden erişilebilir hashtag dizinini derler
 * (45sn bellek önbelleği + eşzamanlı istek birleştirme ile arama yazarken sorgu fırtınasını önler).
 */
async function buildAccessibleHashtagCatalog(viewerId: string): Promise<HashtagCatalogPayload> {
  const cached = catalogCache.get(viewerId);
  if (cached && Date.now() - cached.savedAt < CATALOG_TTL_MS) {
    return cached.data;
  }
  const existing = catalogInFlight.get(viewerId);
  if (existing) return existing;

  const task = (async (): Promise<HashtagCatalogPayload> => {
    const [guard, followedNames, explorePosts, activeStories, dbTagsRes] = await Promise.all([
      fetchVisibilityGuardSets(viewerId),
      fetchFollowedHashtagNames(viewerId),
      fetchExplorePosts(viewerId),
      fetchActiveStoryGroups(viewerId).catch(() => [] as StoryGroup[]),
      supabase
        .from('hashtags')
        .select('id, name, normalized_name, usage_count, updated_at')
        .order('usage_count', { ascending: false })
        .limit(120),
    ]);

    const followedSet = new Set(followedNames);

    // Erişilebilir tüm benzersiz gönderileri filtrele (engelli & yetkisiz gizli hesapları eler)
    const postMap = new Map<string, PostItem>();
    for (const p of explorePosts) {
      if (!postMap.has(p.id) && isPostVisibleToViewer(p, viewerId, guard.blockedIds, guard.followingIds)) {
        postMap.set(p.id, p);
      }
    }
    const visiblePosts = Array.from(postMap.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  // Erişilebilir hikâyeler
  const visibleStories = activeStories.filter((g) => !guard.blockedIds.has(g.author.id));

  const tagMap = new Map<string, HashtagSummary>();

  // 1) DB hashtags tablosundan gelenler
  if (!dbTagsRes.error && dbTagsRes.data) {
    for (const row of dbTagsRes.data) {
      const norm = row.normalized_name as string;
      if (!norm || isHashtagModerated(norm)) continue;
      tagMap.set(norm, {
        id: row.id as string,
        name: (row.name as string) || norm,
        normalizedName: norm,
        usageCount: Number(row.usage_count) || 0,
        lastUsedAt: (row.updated_at as string) || new Date().toISOString(),
        isFollowing: followedSet.has(norm),
        previewThumbs: [],
      });
    }
  }

  // 2) Canlı görünür gönderilerden hashtag sayıları & önizleme kapakları
  const liveCountMap = new Map<string, number>();
  for (const post of visiblePosts) {
    const tags = extractHashtags(post.caption);
    const thumb = post.media[0]?.media_type === 'image' ? post.media[0].publicUrl : null;
    for (const t of tags) {
      liveCountMap.set(t.normalized, (liveCountMap.get(t.normalized) || 0) + 1);
      const existing = tagMap.get(t.normalized);
      if (existing) {
        if (thumb && existing.previewThumbs.length < 3 && !existing.previewThumbs.includes(thumb)) {
          existing.previewThumbs.push(thumb);
        }
        if (new Date(post.created_at).getTime() > new Date(existing.lastUsedAt).getTime()) {
          existing.lastUsedAt = post.created_at;
        }
      } else {
        tagMap.set(t.normalized, {
          id: `tag-${t.normalized}`,
          name: t.display,
          normalizedName: t.normalized,
          usageCount: 1,
          lastUsedAt: post.created_at,
          isFollowing: followedSet.has(t.normalized),
          previewThumbs: thumb ? [thumb] : [],
        });
      }
    }
  }

  // 3) Canlı aktif hikâyelerden hashtag'ler
  for (const group of visibleStories) {
    for (const st of group.stories) {
      const combined = [
        st.caption || '',
        ...(st.elements || []).map((e) => e.text || ''),
      ].join(' ');
      for (const t of extractHashtags(combined)) {
        liveCountMap.set(t.normalized, (liveCountMap.get(t.normalized) || 0) + 1);
        const existing = tagMap.get(t.normalized);
        if (!existing) {
          tagMap.set(t.normalized, {
            id: `tag-${t.normalized}`,
            name: t.display,
            normalizedName: t.normalized,
            usageCount: 1,
            lastUsedAt: st.created_at,
            isFollowing: followedSet.has(t.normalized),
            previewThumbs: st.media_type === 'image' && st.mediaUrl ? [st.mediaUrl] : [],
          });
        }
      }
    }
  }

  // 4) Takip edilen ama henüz içerik barındırmayan etiketleri de ekle
  for (const fol of followedSet) {
    if (!tagMap.has(fol)) {
      tagMap.set(fol, {
        id: `tag-${fol}`,
        name: fol,
        normalizedName: fol,
        usageCount: 0,
        lastUsedAt: new Date().toISOString(),
        isFollowing: true,
        previewThumbs: [],
      });
    }
  }

  // Canlı sayım DB'den büyükse güncelle (migration öncesi doğru sayaç)
  for (const [norm, item] of tagMap.entries()) {
    const live = liveCountMap.get(norm) || 0;
    if (live > item.usageCount) {
      item.usageCount = live;
    }
  }

  const tags = Array.from(tagMap.values()).sort(
    (a, b) => b.usageCount - a.usageCount || new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime()
  );

  const payload: HashtagCatalogPayload = {
    tags,
    visiblePosts,
    visibleStories,
    followedSet,
    followingIds: guard.followingIds,
  };
  catalogCache.set(viewerId, { data: payload, savedAt: Date.now() });
  return payload;
  })();

  catalogInFlight.set(viewerId, task);
  try {
    return await task;
  } finally {
    catalogInFlight.delete(viewerId);
  }
}

/**
 * Yazarken canlı hashtag önerileri (maks 8 öneri, Türkçe uyumlu, en çok kullanılanlar üstte).
 */
export async function searchHashtagSuggestions(
  rawQuery: string,
  userId?: string,
  limit = 8
): Promise<HashtagSuggestion[]> {
  const norm = normalizeHashtag(rawQuery);
  const folded = foldTurkishForSearch(norm);

  const merged = new Map<string, HashtagSuggestion>();

  // 1) Hızlı sunucu sorgusu (hashtags tablosu varsa indeksli okuma)
  try {
    let q = supabase
      .from('hashtags')
      .select('name, normalized_name, usage_count')
      .order('usage_count', { ascending: false })
      .limit(40);
    if (norm) {
      q = q.ilike('normalized_name', `${norm}%`);
    }
    const { data, error } = await q;
    if (!error && data) {
      for (const row of data) {
        const rn = row.normalized_name as string;
        if (!rn || isHashtagModerated(rn)) continue;
        merged.set(rn, {
          name: (row.name as string) || rn,
          normalizedName: rn,
          usageCount: Number(row.usage_count) || 0,
        });
      }
    }
  } catch {
    // fallback
  }

  // 2) Türkçe katlama eşleşmesi + migration öncesi fallback (son gönderilerden hızlı tarama)
  if (merged.size < limit) {
    try {
      const { data: recentPosts } = await supabase
        .from('posts')
        .select('caption')
        .ilike('caption', '%#%')
        .order('created_at', { ascending: false })
        .limit(80);
      const liveCounts = new Map<string, number>();
      for (const p of recentPosts || []) {
        for (const t of extractHashtags(p.caption as string)) {
          const nextCount = (liveCounts.get(t.normalized) || 0) + 1;
          liveCounts.set(t.normalized, nextCount);
          const prev = merged.get(t.normalized);
          if (prev) {
            if (nextCount > prev.usageCount) prev.usageCount = nextCount;
          } else {
            merged.set(t.normalized, {
              name: t.display,
              normalizedName: t.normalized,
              usageCount: nextCount,
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // Takip edilenleri de öneri havuzuna dahil et
  if (userId) {
    for (const fol of getLocalFollowedTags(userId)) {
      if (!merged.has(fol)) {
        merged.set(fol, { name: fol, normalizedName: fol, usageCount: 0 });
      }
    }
  }

  const list = Array.from(merged.values()).filter((item) => {
    if (!norm) return true;
    const fItem = foldTurkishForSearch(item.normalizedName);
    return item.normalizedName.startsWith(norm) || fItem.startsWith(folded);
  });

  list.sort((a, b) => {
    // Önce birebir önek eşleşmesi, sonra en çok kullanılan
    if (norm) {
      const aExact = a.normalizedName.startsWith(norm) ? 1 : 0;
      const bExact = b.normalizedName.startsWith(norm) ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
    }
    return b.usageCount - a.usageCount;
  });

  return list.slice(0, limit);
}

/**
 * Hashtag detay sayfası verileri: popüler sıralama + en yeni sıralama + aktif hikâyeler.
 */
export async function fetchHashtagDetail(
  rawTag: string,
  viewerId: string
): Promise<HashtagDetailPayload> {
  const norm = normalizeHashtag(rawTag);
  const catalog = await buildAccessibleHashtagCatalog(viewerId);

  const matchedPosts = catalog.visiblePosts.filter((post) =>
    extractHashtags(post.caption).some((t) => t.normalized === norm)
  );

  const matchedStoryGroups: StoryGroup[] = [];
  let storiesCount = 0;
  for (const group of catalog.visibleStories) {
    const matched = group.stories.filter((st) => {
      const combined = [
        st.caption || '',
        ...(st.elements || []).map((e) => e.text || ''),
      ].join(' ');
      return extractHashtags(combined).some((t) => t.normalized === norm);
    });
    if (matched.length > 0) {
      storiesCount += matched.length;
      matchedStoryGroups.push({
        ...group,
        stories: matched,
      });
    }
  }

  // Popüler gönderi sıralaması:
  // Beğeni sayısı + Yorum sayısı + Kaydetme durumu + Gönderi yeniliği + Takip etkileşimi
  const nowMs = Date.now();
  const scorePost = (p: PostItem): number => {
    const ageHours = Math.max(1, (nowMs - new Date(p.created_at).getTime()) / 3_600_000);
    const recencyBoost = 48 / (ageHours + 6);
    const engagement =
      p.likesCount * 3 +
      p.commentsCount * 4 +
      (p.savedByMe ? 5 : 0) +
      (p.likedByMe ? 2 : 0) +
      (catalog.followingIds.has(p.author_id) ? 3 : 0);
    return engagement + recencyBoost;
  };

  const popularPosts = [...matchedPosts].sort((a, b) => scorePost(b) - scorePost(a));
  const recentPosts = [...matchedPosts].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const existing = catalog.tags.find((t) => t.normalizedName === norm);
  const hashtag: HashtagSummary = existing
    ? {
        ...existing,
        usageCount: Math.max(existing.usageCount, matchedPosts.length + storiesCount),
        isFollowing: catalog.followedSet.has(norm),
      }
    : {
        id: `tag-${norm}`,
        name: rawTag.replace(/^#+/, '') || norm,
        normalizedName: norm,
        usageCount: matchedPosts.length + storiesCount,
        lastUsedAt: recentPosts[0]?.created_at || new Date().toISOString(),
        isFollowing: catalog.followedSet.has(norm),
        previewThumbs: recentPosts
          .map((p) => (p.media[0]?.media_type === 'image' ? p.media[0].publicUrl : null))
          .filter((u): u is string => Boolean(u))
          .slice(0, 3),
      };

  return {
    hashtag,
    postsCount: matchedPosts.length,
    storiesCount,
    popularPosts,
    recentPosts,
    storyGroups: matchedStoryGroups,
  };
}

/**
 * Keşfet ana sayfasındaki 4 hashtag bölümü:
 * Şu anda popüler · Sana önerilen · Takip ettiğin · Son aradığın
 */
export async function fetchExploreHashtagSections(
  viewerId: string
): Promise<{
  sections: ExploreHashtagSections;
  posts: PostItem[];
}> {
  const catalog = await buildAccessibleHashtagCatalog(viewerId);
  const recentSearches = getRecentHashtagSearches(viewerId);

  const trending = catalog.tags.filter((t) => t.usageCount > 0).slice(0, 12);
  const followed = catalog.tags.filter((t) => t.isFollowing);

  // Kişiselleştirilmiş öneri puanı: takip edilen hesaplar, beğenilen gönderiler,
  // kendi kullandığı hashtag'ler ve son aramalar
  const interestScore = new Map<string, number>();
  for (const rs of recentSearches) {
    interestScore.set(rs, (interestScore.get(rs) || 0) + 6);
  }
  for (const post of catalog.visiblePosts) {
    const tags = extractHashtags(post.caption);
    let weight = 0;
    if (post.author_id === viewerId) weight += 5;
    if (post.likedByMe || post.savedByMe) weight += 4;
    if (catalog.followingIds.has(post.author_id)) weight += 3;
    if (weight === 0) continue;
    for (const t of tags) {
      interestScore.set(t.normalized, (interestScore.get(t.normalized) || 0) + weight);
    }
  }

  const recommended = [...catalog.tags]
    .filter((t) => !t.isFollowing && t.usageCount > 0)
    .sort((a, b) => {
      const sa = (interestScore.get(a.normalizedName) || 0) * 10 + a.usageCount;
      const sb = (interestScore.get(b.normalizedName) || 0) * 10 + b.usageCount;
      return sb - sa;
    })
    .slice(0, 10);

  return {
    sections: {
      trending,
      recommended,
      followed,
      recentSearches,
    },
    posts: catalog.visiblePosts,
  };
}

/**
 * Geliştirilmiş Keşfet Araması:
 * Kullanıcılar + Hashtag'ler + Gönderi ve Kısa Videoların açıklama & hashtag eşleşmeleri!
 */
export async function searchExploreEverything(
  rawQuery: string,
  viewerId: string
): Promise<{
  users: Array<ProfileSummary & { isFollowing: boolean; requestPending: boolean }>;
  hashtags: HashtagSummary[];
  posts: PostItem[];
}> {
  const trimmed = rawQuery.trim();
  const cleanTagQuery = normalizeHashtag(trimmed);
  const foldedQuery = foldTurkishForSearch(trimmed.replace(/^#+/, ''));
  const queryWords = foldedQuery.split(/\s+/).filter((w) => w.length >= 2);

  const [foundUsers, catalog] = await Promise.all([
    searchProfiles(trimmed.replace(/^#+/, ''), viewerId),
    buildAccessibleHashtagCatalog(viewerId),
  ]);

  if (!trimmed) {
    return {
      users: foundUsers,
      hashtags: catalog.tags.slice(0, 10),
      posts: catalog.visiblePosts,
    };
  }

  // 1) Eşleşen hashtag'ler (başında # varsa kaldırıp normalize eder)
  const matchedHashtags = catalog.tags.filter((tag) => {
    const fTag = foldTurkishForSearch(tag.normalizedName);
    if (cleanTagQuery && (tag.normalizedName.includes(cleanTagQuery) || fTag.includes(foldedQuery))) {
      return true;
    }
    return queryWords.some((w) => fTag.includes(w));
  });

  // 2) Eşleşen gönderiler & kısa videolar (açıklama metni + hashtag + benzer kelime puanlaması)
  const scoredPosts: Array<{ post: PostItem; score: number }> = [];
  for (const post of catalog.visiblePosts) {
    const fCaption = foldTurkishForSearch(post.caption || '');
    const postTags = extractHashtags(post.caption);
    let score = 0;

    for (const t of postTags) {
      const fTag = foldTurkishForSearch(t.normalized);
      if (cleanTagQuery && t.normalized === cleanTagQuery) score += 20;
      else if (cleanTagQuery && fTag.startsWith(foldedQuery)) score += 12;
      else if (cleanTagQuery && fTag.includes(foldedQuery)) score += 7;
    }

    if (foldedQuery && fCaption.includes(foldedQuery)) {
      score += 10;
    }
    for (const w of queryWords) {
      if (fCaption.includes(w)) score += 4;
    }

    if (score > 0) {
      // Kısa videolar ve popüler etkileşimler için hafif öncelik
      const hasVideo = post.media.some((m) => m.media_type === 'video');
      score += Math.min(5, post.likesCount * 0.2) + (hasVideo ? 1 : 0);
      scoredPosts.push({ post, score });
    }
  }

  scoredPosts.sort(
    (a, b) => b.score - a.score || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime()
  );

  return {
    users: foundUsers,
    hashtags: matchedHashtags.slice(0, 15),
    posts: scoredPosts.map((x) => x.post),
  };
}
