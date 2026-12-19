import type {
  HomeFeedCursor,
  HomeFeedEntry,
  HomeFeedStage,
  PostItem,
} from '../types/social';
import {
  DEFAULT_FEED_COOLDOWN_DAYS,
  DEFAULT_HOME_FEED_PAGE_SIZE,
  buildHomeFeedPage,
  type FeedPostViewRecord,
} from '../utils/homeFeedEngine';
import { isEligibleNormalHomePost } from '../utils/socialUtils';
import { subscribeHomeFeedEvents } from './homeFeedEvents';
import {
  fetchBlockedUserIds,
  fetchMutedUserIds,
  fetchReportedPostIds,
  hydratePostRows,
  hydratePostsByIds,
} from './socialService';
import { supabase } from './supabaseClient';

const VIEWS_STORAGE_PREFIX = 'reka_feed_post_views_v1:';
const COOLDOWN_STORAGE_KEY = 'reka_feed_cooldown_days_v1';
const MAX_LOCAL_VIEW_RECORDS = 1500;
const SHORT_QUERY_CACHE_TTL_MS = 18_000;

export interface FetchHomeFeedPageParams {
  viewerId: string;
  cursor?: HomeFeedCursor | null;
  pageSize?: number;
  sessionId: string;
  excludePostIds?: string[];
  cooldownDays?: number;
  bypassCache?: boolean;
}

export interface FetchHomeFeedPageResult {
  entries: HomeFeedEntry[];
  nextCursor: HomeFeedCursor | null;
  hasMore: boolean;
  /** Sunucu RPC kullanıldıysa 'rpc', migration henüz uygulanmadıysa 'fallback' */
  engineMode: 'rpc' | 'fallback';
  cooldownDays: number;
}

interface RpcHomeFeedRow {
  post_id: string;
  feed_stage: number;
  rank_score: number;
  sort_ts: number;
  created_at: string;
  last_seen_at: string | null;
  is_followed: boolean;
}

let rpcHomeFeedUnavailable = false;
let rpcRecordViewsUnavailable = false;
let cachedServerCooldownDays: number | null = null;
let cachedServerCooldownAt = 0;

interface ShortFeedCacheEntry {
  result: FetchHomeFeedPageResult;
  savedAt: number;
}
const shortFeedCache = new Map<string, ShortFeedCacheEntry>();

export function invalidateHomeFeedQueryCache(viewerId?: string): void {
  if (!viewerId) {
    shortFeedCache.clear();
    return;
  }
  const prefix = `${viewerId}:`;
  for (const key of Array.from(shortFeedCache.keys())) {
    if (key.startsWith(prefix)) shortFeedCache.delete(key);
  }
}

// Takip / takipten çıkma / engelleme / sessize alma / şikâyet / yeni gönderi anında akış önbelleğini temizle
subscribeHomeFeedEvents((evt) => {
  invalidateHomeFeedQueryCache(evt.viewerId);
});

export function createHomeFeedSessionId(): string {
  return `hfs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getFeedReappearCooldownDays(): number {
  if (cachedServerCooldownDays && cachedServerCooldownDays >= 1) {
    return cachedServerCooldownDays;
  }
  try {
    const raw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (raw) {
      const parsed = Math.floor(Number(raw));
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
        return parsed;
      }
    }
  } catch {
    // yoksay
  }
  return DEFAULT_FEED_COOLDOWN_DAYS;
}

export function setFeedReappearCooldownDays(days: number): void {
  const clamped = Math.max(1, Math.min(365, Math.floor(days)));
  cachedServerCooldownDays = clamped;
  try {
    localStorage.setItem(COOLDOWN_STORAGE_KEY, String(clamped));
  } catch {
    // yoksay
  }
}

async function resolveEffectiveCooldownDays(explicit?: number): Promise<number> {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 1) {
    return Math.max(1, Math.min(365, Math.floor(explicit)));
  }
  const now = Date.now();
  if (cachedServerCooldownDays && now - cachedServerCooldownAt < 5 * 60_000) {
    return cachedServerCooldownDays;
  }
  try {
    const { data, error } = await supabase
      .from('feed_settings')
      .select('value_int')
      .eq('key', 'reappear_cooldown_days')
      .maybeSingle();
    if (!error && data && typeof data.value_int === 'number' && data.value_int >= 1) {
      cachedServerCooldownDays = Math.max(1, Math.min(365, Math.floor(data.value_int)));
      cachedServerCooldownAt = now;
      return cachedServerCooldownDays;
    }
  } catch {
    // tablo henüz yoksa varsayılanla devam et
  }
  cachedServerCooldownAt = now;
  return getFeedReappearCooldownDays();
}

// ============================================================================
// YEREL + SUNUCU GÖRÜLME TAKİBİ (feed_post_views)
// ============================================================================

export function readLocalPostViewMap(viewerId: string): Map<string, FeedPostViewRecord> {
  const result = new Map<string, FeedPostViewRecord>();
  try {
    const raw = localStorage.getItem(`${VIEWS_STORAGE_PREFIX}${viewerId}`);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return result;
    for (const [postId, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<FeedPostViewRecord>;
      if (typeof rec.last_seen_at === 'string') {
        result.set(postId, {
          post_id: postId,
          first_seen_at:
            typeof rec.first_seen_at === 'string' ? rec.first_seen_at : rec.last_seen_at,
          last_seen_at: rec.last_seen_at,
          seen_count: Math.max(1, Math.floor(Number(rec.seen_count) || 1)),
          last_session_id:
            typeof rec.last_session_id === 'string' ? rec.last_session_id : null,
        });
      }
    }
  } catch {
    // bozuk depolama kaydını yoksay
  }
  return result;
}

function writeLocalPostViewMap(
  viewerId: string,
  map: Map<string, FeedPostViewRecord>
): void {
  try {
    const entries = Array.from(map.entries());
    entries.sort((a, b) => b[1].last_seen_at.localeCompare(a[1].last_seen_at));
    const trimmed = entries.slice(0, MAX_LOCAL_VIEW_RECORDS);
    const obj: Record<string, FeedPostViewRecord> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    localStorage.setItem(`${VIEWS_STORAGE_PREFIX}${viewerId}`, JSON.stringify(obj));
  } catch {
    // depolama kotası aşılırsa yoksay
  }
}

interface PendingViewFlush {
  postIds: Set<string>;
  sessionId: string | null;
  timer: ReturnType<typeof setTimeout> | null;
}

const pendingViewBuffers = new Map<string, PendingViewFlush>();

function isMissingRpcOrTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

/**
 * Bir veya daha fazla gönderiyi gerçekten görüldü olarak kaydeder:
 * - Anında yerel kalıcı depoya (localStorage) yazar (uygulama kapatılıp açılsa da korunur).
 * - Sunucuya toplu (debounced) record_feed_post_views RPC çağrısıyla gönderir (N+1 yok).
 */
export function markHomePostSeen(
  viewerId: string,
  postId: string,
  sessionId: string
): void {
  if (!viewerId || !postId) return;

  const nowIso = new Date().toISOString();
  const map = readLocalPostViewMap(viewerId);
  const existing = map.get(postId);
  map.set(postId, {
    post_id: postId,
    first_seen_at: existing?.first_seen_at || nowIso,
    last_seen_at: nowIso,
    seen_count: (existing?.seen_count || 0) + 1,
    last_session_id: sessionId || existing?.last_session_id || null,
  });
  writeLocalPostViewMap(viewerId, map);

  // Kuyruğa ekle ve toplu olarak sunucuya gönder
  let buf = pendingViewBuffers.get(viewerId);
  if (!buf) {
    buf = { postIds: new Set<string>(), sessionId, timer: null };
    pendingViewBuffers.set(viewerId, buf);
  }
  buf.postIds.add(postId);
  buf.sessionId = sessionId;

  if (!buf.timer) {
    buf.timer = setTimeout(() => {
      void flushPendingHomePostViews(viewerId);
    }, 1800);
  }
}

export async function flushPendingHomePostViews(viewerId: string): Promise<void> {
  const buf = pendingViewBuffers.get(viewerId);
  if (!buf) return;
  if (buf.timer) {
    clearTimeout(buf.timer);
    buf.timer = null;
  }
  const ids = Array.from(buf.postIds);
  const sessionId = buf.sessionId;
  buf.postIds.clear();

  if (ids.length === 0 || rpcRecordViewsUnavailable) return;

  try {
    const { error } = await supabase.rpc('record_feed_post_views', {
      p_post_ids: ids,
      p_session_id: sessionId,
    });
    if (error) {
      if (isMissingRpcOrTableError(error)) {
        rpcRecordViewsUnavailable = true;
      } else {
        // Geçici ağ hatasında tekrar denenmek üzere kuyruğa geri koy
        for (const id of ids) buf.postIds.add(id);
      }
    }
  } catch {
    for (const id of ids) buf.postIds.add(id);
  }
}

// ============================================================================
// ANA AKIŞ SAYFALAMA SORGUSU (RPC ÖNCELİKLİ + TAM UYUMLU FALLBACK)
// ============================================================================

async function fetchFallbackFeedPage(
  params: FetchHomeFeedPageParams,
  cooldownDays: number
): Promise<FetchHomeFeedPageResult> {
  const pageSize = Math.max(1, Math.min(params.pageSize ?? DEFAULT_HOME_FEED_PAGE_SIZE, 25));

  // Tüm ilişkili verileri tek seferde paralel çek (N+1 yok)
  const [
    followsRes,
    blockedIds,
    mutedIds,
    reportedPostIds,
    viewerLikesRes,
    viewerCommentsRes,
    serverViewsRes,
  ] = await Promise.all([
    supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', params.viewerId),
    fetchBlockedUserIds(params.viewerId),
    fetchMutedUserIds(params.viewerId),
    fetchReportedPostIds(params.viewerId),
    supabase
      .from('likes')
      .select('post_id')
      .eq('user_id', params.viewerId)
      .limit(200),
    supabase
      .from('comments')
      .select('post_id')
      .eq('author_id', params.viewerId)
      .limit(200),
    supabase
      .from('feed_post_views')
      .select('post_id, first_seen_at, last_seen_at, seen_count, last_session_id')
      .eq('user_id', params.viewerId)
      .limit(1000)
      .then((res) => res, () => ({ data: null, error: { code: '42P01' } })),
  ]);

  if (followsRes.error) {
    throw new Error('Takip bilgileri alınamadı. İnternet bağlantını kontrol et.');
  }

  const followedIds = new Set(
    (followsRes.data || []).map((f) => f.following_id as string)
  );
  const feedAuthorIds = Array.from(new Set([params.viewerId, ...followedIds]));

  // Takip edilenlerin gönderileri + ortak paylaşımlar + herkese açık keşfet havuzu (paralel)
  const [followingPostsRes, collabIdsRes, recentPublicRes] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .in('author_id', feedAuthorIds)
      .order('created_at', { ascending: false })
      .limit(90),
    supabase
      .from('post_collaborators')
      .select('post_id')
      .in('collaborator_id', feedAuthorIds)
      .eq('status', 'accepted')
      .limit(60),
    supabase
      .from('posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(120),
  ]);

  if (followingPostsRes.error && recentPublicRes.error) {
    throw new Error('Gönderiler yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.');
  }

  const rawById = new Map<string, Record<string, unknown>>();
  for (const row of followingPostsRes.data || []) {
    rawById.set(row.id as string, row as Record<string, unknown>);
  }
  for (const row of recentPublicRes.data || []) {
    const id = row.id as string;
    if (!rawById.has(id)) {
      rawById.set(id, row as Record<string, unknown>);
    }
  }

  const missingCollabIds = (collabIdsRes.data || [])
    .map((r) => r.post_id as string)
    .filter((id) => !rawById.has(id));
  if (missingCollabIds.length > 0) {
    const { data: extraRows } = await supabase
      .from('posts')
      .select('*')
      .in('id', missingCollabIds.slice(0, 40));
    for (const row of extraRows || []) {
      rawById.set(row.id as string, row as Record<string, unknown>);
    }
  }

  const hydratedAll = await hydratePostRows(
    Array.from(rawById.values()),
    params.viewerId,
    followedIds
  );

  // Yazar bazlı etkileşim haritası (beğeni + yorum)
  const postAuthorLookup = new Map(hydratedAll.map((p) => [p.id, p.author_id]));
  const authorInteractions = new Map<string, number>();
  for (const row of viewerLikesRes.data || []) {
    const authorId = postAuthorLookup.get(row.post_id as string);
    if (authorId && authorId !== params.viewerId) {
      authorInteractions.set(authorId, (authorInteractions.get(authorId) || 0) + 1);
    }
  }
  for (const row of viewerCommentsRes.data || []) {
    const authorId = postAuthorLookup.get(row.post_id as string);
    if (authorId && authorId !== params.viewerId) {
      authorInteractions.set(authorId, (authorInteractions.get(authorId) || 0) + 2);
    }
  }

  // Yerel + sunucu görülme kayıtlarını birleştir (en güncel last_seen_at kazanır)
  const viewsMap = readLocalPostViewMap(params.viewerId);
  if (!serverViewsRes.error && Array.isArray(serverViewsRes.data)) {
    for (const row of serverViewsRes.data) {
      const pid = row.post_id as string;
      const prev = viewsMap.get(pid);
      const serverSeen = row.last_seen_at as string;
      if (!prev || serverSeen > prev.last_seen_at) {
        viewsMap.set(pid, {
          post_id: pid,
          first_seen_at: (row.first_seen_at as string) || serverSeen,
          last_seen_at: serverSeen,
          seen_count: Math.max(1, Number(row.seen_count) || 1),
          last_session_id: (row.last_session_id as string | null) ?? null,
        });
      }
    }
    writeLocalPostViewMap(params.viewerId, viewsMap);
  }

  const built = buildHomeFeedPage({
    viewerId: params.viewerId,
    candidates: hydratedAll,
    followedIds,
    blockedIds,
    mutedIds,
    reportedPostIds,
    viewsByPostId: viewsMap,
    authorInteractions,
    cursor: params.cursor ?? null,
    pageSize,
    sessionId: params.sessionId,
    excludePostIds: new Set(params.excludePostIds || []),
    cooldownDays,
  });

  return {
    entries: built.items.map((item) => ({
      post: item.post,
      stage: item.stage,
      isFollowed: item.isFollowed,
      lastSeenAt: item.lastSeenAt,
    })),
    nextCursor: built.nextCursor,
    hasMore: built.hasMore,
    engineMode: 'fallback',
    cooldownDays,
  };
}

export async function fetchHomeFeedPage(
  params: FetchHomeFeedPageParams
): Promise<FetchHomeFeedPageResult> {
  const pageSize = Math.max(1, Math.min(params.pageSize ?? DEFAULT_HOME_FEED_PAGE_SIZE, 25));
  const cooldownDays = await resolveEffectiveCooldownDays(params.cooldownDays);

  // İlk sayfa için kısa süreli sorgu önbelleği
  const isFirstPage = !params.cursor && (!params.excludePostIds || params.excludePostIds.length === 0);
  const cacheKey = `${params.viewerId}:p1:${pageSize}:${cooldownDays}`;
  if (isFirstPage && !params.bypassCache) {
    const cached = shortFeedCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < SHORT_QUERY_CACHE_TTL_MS) {
      return cached.result;
    }
  }

  // 1) Öncelikle tek ve güvenli sunucu RPC'si: public.get_home_feed(...)
  if (!rpcHomeFeedUnavailable) {
    const { data, error } = await supabase.rpc('get_home_feed', {
      p_user_id: params.viewerId,
      p_cursor: params.cursor ?? null,
      p_page_size: pageSize + 1,
      p_session_id: params.sessionId,
      p_exclude_post_ids: params.excludePostIds || [],
      p_cooldown_days: cooldownDays,
    });

    if (!error && Array.isArray(data)) {
      const rows = data as RpcHomeFeedRow[];
      const hasMore = rows.length > pageSize;
      const pageRows = rows.slice(0, pageSize);

      if (pageRows.length === 0) {
        const emptyRes: FetchHomeFeedPageResult = {
          entries: [],
          nextCursor: null,
          hasMore: false,
          engineMode: 'rpc',
          cooldownDays,
        };
        if (isFirstPage) shortFeedCache.set(cacheKey, { result: emptyRes, savedAt: Date.now() });
        return emptyRes;
      }

      const orderedIds = pageRows.map((r) => r.post_id);
      const [hydratedPosts, localMutedIds, localBlockedIds, localReportedIds] =
        await Promise.all([
          hydratePostsByIds(orderedIds, params.viewerId),
          fetchMutedUserIds(params.viewerId),
          fetchBlockedUserIds(params.viewerId),
          fetchReportedPostIds(params.viewerId),
        ]);

      const postMap = new Map(hydratedPosts.map((p) => [p.id, p]));
      const localViewsMap = readLocalPostViewMap(params.viewerId);
      let localViewsDirty = false;

      const entries: HomeFeedEntry[] = [];
      for (const row of pageRows) {
        const post = postMap.get(row.post_id);
        if (!post) continue;
        // İstemci tarafı ek savunma filtresi (sunucuya ek olarak çift doğrulama)
        if (!isEligibleNormalHomePost(post)) continue;
        if (localMutedIds.has(post.author_id) || localBlockedIds.has(post.author_id)) continue;
        if (localReportedIds.has(post.id)) continue;

        if (row.last_seen_at) {
          const prev = localViewsMap.get(post.id);
          if (!prev || row.last_seen_at > prev.last_seen_at) {
            localViewsMap.set(post.id, {
              post_id: post.id,
              first_seen_at: prev?.first_seen_at || row.last_seen_at,
              last_seen_at: row.last_seen_at,
              seen_count: prev?.seen_count || 1,
              last_session_id: prev?.last_session_id || null,
            });
            localViewsDirty = true;
          }
        }

        entries.push({
          post,
          stage: (Math.min(4, Math.max(1, Number(row.feed_stage) || 1)) as HomeFeedStage),
          isFollowed: Boolean(row.is_followed),
          lastSeenAt: row.last_seen_at,
        });
      }

      if (localViewsDirty) {
        writeLocalPostViewMap(params.viewerId, localViewsMap);
      }

      const lastRow = pageRows[pageRows.length - 1];
      const nextCursor: HomeFeedCursor | null = lastRow
        ? {
            stage: Math.min(4, Math.max(1, Number(lastRow.feed_stage) || 1)) as HomeFeedStage,
            score: Number(lastRow.rank_score) || 0,
            sort_ts: Number(lastRow.sort_ts) || 0,
            post_id: lastRow.post_id,
          }
        : null;

      const result: FetchHomeFeedPageResult = {
        entries,
        nextCursor,
        hasMore,
        engineMode: 'rpc',
        cooldownDays,
      };
      if (isFirstPage) shortFeedCache.set(cacheKey, { result, savedAt: Date.now() });
      return result;
    }

    if (error && isMissingRpcOrTableError(error)) {
      rpcHomeFeedUnavailable = true;
    } else if (error) {
      throw new Error(error.message || 'Ana akış yüklenemedi.');
    }
  }

  // 2) Migration 018 henüz uzak veritabanına uygulanmadıysa aynı 4 aşamalı motorla çalış
  const fallbackRes = await fetchFallbackFeedPage(params, cooldownDays);
  if (isFirstPage) {
    shortFeedCache.set(cacheKey, { result: fallbackRes, savedAt: Date.now() });
  }
  return fallbackRes;
}

/**
 * Yeni takip edilen bir kullanıcının görülmemiş normal gönderilerini getirir.
 */
export async function fetchUnseenNormalPostsByAuthor(
  viewerId: string,
  authorId: string,
  existingPostIds: Set<string>,
  limit = 5
): Promise<PostItem[]> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('author_id', authorId)
    .order('created_at', { ascending: false })
    .limit(limit * 2);

  if (error || !data || data.length === 0) return [];

  const hydrated = await hydratePostRows(
    data as Array<Record<string, unknown>>,
    viewerId,
    new Set([authorId])
  );
  const viewsMap = readLocalPostViewMap(viewerId);
  const [blockedIds, mutedIds, reportedIds] = await Promise.all([
    fetchBlockedUserIds(viewerId),
    fetchMutedUserIds(viewerId),
    fetchReportedPostIds(viewerId),
  ]);

  return hydrated
    .filter((p) => {
      if (existingPostIds.has(p.id)) return false;
      if (viewsMap.has(p.id)) return false;
      if (!isEligibleNormalHomePost(p)) return false;
      if (blockedIds.has(p.author_id) || mutedIds.has(p.author_id)) return false;
      if (reportedIds.has(p.id)) return false;
      return true;
    })
    .slice(0, limit);
}

/**
 * Hafif kontrol: takip edilen hesaplarda akışta henüz yer almayan yeni normal gönderi var mı?
 */
export async function checkForNewFollowedHomePosts(
  viewerId: string,
  existingPostIds: Set<string>
): Promise<number> {
  const { data: followsData } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', viewerId);
  const followedIds = (followsData || []).map((f) => f.following_id as string);
  if (followedIds.length === 0) return 0;

  const { data: recentRows } = await supabase
    .from('posts')
    .select('id, author_id, extras, created_at')
    .in('author_id', followedIds)
    .order('created_at', { ascending: false })
    .limit(12);

  if (!recentRows || recentRows.length === 0) return 0;

  const viewsMap = readLocalPostViewMap(viewerId);
  const mutedIds = await fetchMutedUserIds(viewerId);
  let count = 0;

  for (const row of recentRows) {
    const id = row.id as string;
    const authorId = row.author_id as string;
    const extras = (row.extras as { postType?: string; reks?: { isReks?: boolean } } | null) || null;
    if (existingPostIds.has(id) || viewsMap.has(id)) continue;
    if (mutedIds.has(authorId)) continue;
    if (extras?.reks?.isReks) continue;
    if (extras?.postType && extras.postType !== 'post') continue;
    count += 1;
  }
  return count;
}
