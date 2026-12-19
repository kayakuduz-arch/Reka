import { supabase } from './supabaseClient';
import { fetchPostById } from './socialService';
import type { PostItem, ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';

export const REPOST_NOTE_MAX_CHARS = 120;

export interface PostRepostEntry {
  id: string;
  postId: string;
  userId: string;
  note: string;
  musicLabel: string;
  createdAt: string;
  updatedAt: string;
  reposter?: ProfileSummary;
}

export interface PostRepostState {
  repostedByMe: boolean;
  myNote: string;
  myMusicLabel: string;
  repostsCount: number;
  featuredRepost: PostRepostEntry | null;
}

export interface UserRepostFeedItem {
  repostId: string;
  postId: string;
  reposterId: string;
  note: string;
  musicLabel: string;
  repostedAt: string;
  post: PostItem;
}

const LOCAL_REPOSTS_KEY = 'reka_post_reposts_v1_';

interface LocalRepostRecord {
  postId: string;
  note: string;
  musicLabel?: string;
  createdAt: string;
  updatedAt: string;
}

function isMissingTableOrColErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('could not find') ||
    msg.includes('does not exist')
  );
}

function readLocalReposts(userId: string): LocalRepostRecord[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_REPOSTS_KEY}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalRepostRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReposts(userId: string, list: LocalRepostRecord[]): void {
  try {
    localStorage.setItem(`${LOCAL_REPOSTS_KEY}${userId}`, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
}

function upsertLocalRepost(
  userId: string,
  postId: string,
  note: string,
  musicLabel: string
): void {
  const now = new Date().toISOString();
  const list = readLocalReposts(userId);
  const idx = list.findIndex((r) => r.postId === postId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], note, musicLabel, updatedAt: now };
  } else {
    list.unshift({ postId, note, musicLabel, createdAt: now, updatedAt: now });
  }
  writeLocalReposts(userId, list.slice(0, 300));
}

function removeLocalRepost(userId: string, postId: string): void {
  const list = readLocalReposts(userId).filter((r) => r.postId !== postId);
  writeLocalReposts(userId, list);
}

function toProfileSummary(row: Record<string, unknown> | null): ProfileSummary | undefined {
  if (!row || !row.id) return undefined;
  const avatarPath = (row.avatar_path as string | null) ?? null;
  const avatarUrl = (row.avatar_url as string | null) ?? null;
  return {
    id: row.id as string,
    username: (row.username as string) || 'kullanici',
    display_name: (row.display_name as string) || (row.username as string) || 'Kullanıcı',
    avatar_path: avatarPath,
    avatar_url: avatarUrl,
    resolvedAvatarUrl: resolveAvatarUrl({ avatar_path: avatarPath, avatar_url: avatarUrl }),
    bio: (row.bio as string) || '',
    website: (row.website as string) || '',
    is_private: Boolean(row.is_private),
  };
}

const repostStateCache = new Map<string, { state: PostRepostState; savedAt: number }>();
const REPOST_CACHE_TTL_MS = 45_000;

interface PendingBatchBucket {
  timer: ReturnType<typeof setTimeout> | null;
  waiters: Map<string, Array<(state: PostRepostState) => void>>;
}

const pendingBatchByViewer = new Map<string, PendingBatchBucket>();

function buildLocalFallbackRepostState(
  postId: string,
  viewerId: string,
  localMine?: LocalRepostRecord
): PostRepostState {
  return {
    repostedByMe: Boolean(localMine),
    myNote: localMine?.note || '',
    myMusicLabel: localMine?.musicLabel || '',
    repostsCount: localMine ? 1 : 0,
    featuredRepost: localMine
      ? {
          id: `local-${postId}`,
          postId,
          userId: viewerId,
          note: localMine.note,
          musicLabel: localMine.musicLabel || '',
          createdAt: localMine.createdAt,
          updatedAt: localMine.updatedAt,
        }
      : null,
  };
}

async function flushRepostBatch(viewerId: string, waiters: Map<string, Array<(state: PostRepostState) => void>>) {
  const postIds = Array.from(waiters.keys());
  if (postIds.length === 0) return;

  const localList = readLocalReposts(viewerId);
  const localByPost = new Map<string, LocalRepostRecord>();
  for (const r of localList) localByPost.set(r.postId, r);

  const grouped = new Map<string, PostRepostEntry[]>();
  let dbSucceeded = false;

  try {
    const chunks: string[][] = [];
    for (let i = 0; i < postIds.length; i += 50) {
      chunks.push(postIds.slice(i, i + 50));
    }

    const chunkResults = await Promise.all(
      chunks.map(async (chunk) => {
        let { data, error } = await supabase
          .from('post_reposts')
          .select(
            'id, post_id, user_id, note, music_label, created_at, updated_at, reposter:profiles!post_reposts_user_id_fkey(id, username, display_name, avatar_path, avatar_url, bio, website, is_private)'
          )
          .in('post_id', chunk)
          .order('updated_at', { ascending: false })
          .limit(chunk.length * 10);

        if (
          error &&
          isMissingTableOrColErr(error) &&
          (error.message || '').toLowerCase().includes('music_label')
        ) {
          const legacy = await supabase
            .from('post_reposts')
            .select(
              'id, post_id, user_id, note, created_at, updated_at, reposter:profiles!post_reposts_user_id_fkey(id, username, display_name, avatar_path, avatar_url, bio, website, is_private)'
            )
            .in('post_id', chunk)
            .order('updated_at', { ascending: false })
            .limit(chunk.length * 10);
          data = legacy.data as typeof data;
          error = legacy.error;
        }

        if (error || !data) return null;
        return data;
      })
    );

    if (chunkResults.every((r) => r !== null)) {
      dbSucceeded = true;
      for (const rows of chunkResults) {
        if (!rows) continue;
        for (const row of rows) {
          const pid = row.post_id as string;
          const uid = row.user_id as string;
          const dbMusic = ((row as Record<string, unknown>).music_label as string) || '';
          const localMine = localByPost.get(pid);
          const musicLabel =
            dbMusic || (uid === viewerId ? localMine?.musicLabel || '' : '');
          const list = grouped.get(pid) || [];
          list.push({
            id: row.id as string,
            postId: pid,
            userId: uid,
            note: (row.note as string) || '',
            musicLabel,
            createdAt: row.created_at as string,
            updatedAt: (row.updated_at as string) || (row.created_at as string),
            reposter: toProfileSummary(row.reposter as unknown as Record<string, unknown> | null),
          });
          grouped.set(pid, list);
        }
      }
    }
  } catch {
    dbSucceeded = false;
  }

  const now = Date.now();
  for (const [pid, callbacks] of waiters.entries()) {
    let state: PostRepostState;
    if (dbSucceeded) {
      const entries = grouped.get(pid) || [];
      const mine = entries.find((e) => e.userId === viewerId);
      if (mine) {
        upsertLocalRepost(viewerId, pid, mine.note, mine.musicLabel);
      }
      const featured =
        mine ||
        entries.find((e) => e.note.trim().length > 0 || e.musicLabel.trim().length > 0) ||
        entries[0] ||
        null;
      state = {
        repostedByMe: Boolean(mine),
        myNote: mine?.note || '',
        myMusicLabel: mine?.musicLabel || '',
        repostsCount: entries.length,
        featuredRepost: featured,
      };
    } else {
      state = buildLocalFallbackRepostState(pid, viewerId, localByPost.get(pid));
    }

    repostStateCache.set(`${viewerId}:${pid}`, { state, savedAt: now });
    for (const cb of callbacks) cb(state);
  }
}

/**
 * Bir gönderinin repost sayısını, mevcut kullanıcının repost durumunu, notunu ve şarkısını getirir.
 * Aynı anda render edilen PostCard/ReksSlide isteklerini otomatik olarak tek bir toplu sorguda birleştirir.
 */
export async function fetchPostRepostState(
  postId: string,
  viewerId: string
): Promise<PostRepostState> {
  const cacheKey = `${viewerId}:${postId}`;
  const cached = repostStateCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < REPOST_CACHE_TTL_MS) {
    return cached.state;
  }

  return new Promise<PostRepostState>((resolve) => {
    let bucket = pendingBatchByViewer.get(viewerId);
    if (!bucket) {
      bucket = { timer: null, waiters: new Map() };
      pendingBatchByViewer.set(viewerId, bucket);
    }

    const list = bucket.waiters.get(postId) || [];
    list.push(resolve);
    bucket.waiters.set(postId, list);

    if (!bucket.timer) {
      const activeBucket = bucket;
      activeBucket.timer = setTimeout(() => {
        activeBucket.timer = null;
        const snapshot = new Map(activeBucket.waiters);
        activeBucket.waiters.clear();
        pendingBatchByViewer.delete(viewerId);
        void flushRepostBatch(viewerId, snapshot);
      }, 20);
    }
  });
}

/**
 * Gönderi veya kısa videoyu repost eder (isteğe bağlı not ve şarkıyla) ya da repost'u kaldırır.
 */
export async function setPostRepost(
  postId: string,
  userId: string,
  shouldRepost: boolean,
  rawNote = '',
  rawMusicLabel = ''
): Promise<{ reposted: boolean; note: string; musicLabel: string }> {
  repostStateCache.delete(`${userId}:${postId}`);
  const cleanNote = rawNote.trim().slice(0, REPOST_NOTE_MAX_CHARS);
  const cleanMusic = rawMusicLabel.trim();

  if (shouldRepost) {
    upsertLocalRepost(userId, postId, cleanNote, cleanMusic);
    try {
      const { error } = await supabase.from('post_reposts').upsert(
        {
          post_id: postId,
          user_id: userId,
          note: cleanNote,
          music_label: cleanMusic,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'post_id,user_id' }
      );
      if (error && isMissingTableOrColErr(error) && (error.message || '').toLowerCase().includes('music_label')) {
        await supabase.from('post_reposts').upsert(
          {
            post_id: postId,
            user_id: userId,
            note: cleanNote,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'post_id,user_id' }
        );
      } else if (error && !isMissingTableOrColErr(error)) {
        throw error;
      }
    } catch {
      // Migration henüz uygulanmadıysa yerel kayıtla devam
    }
    return { reposted: true, note: cleanNote, musicLabel: cleanMusic };
  }

  removeLocalRepost(userId, postId);
  try {
    const { error } = await supabase
      .from('post_reposts')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error && !isMissingTableOrColErr(error)) {
      throw error;
    }
  } catch {
    // ignore fallback
  }
  return { reposted: false, note: '', musicLabel: '' };
}

/**
 * Mevcut repost üzerindeki not ve şarkıyı günceller (repost edilmemişse oluşturur).
 */
export async function saveRepostNote(
  postId: string,
  userId: string,
  rawNote: string,
  rawMusicLabel = ''
): Promise<{ note: string; musicLabel: string }> {
  const res = await setPostRepost(postId, userId, true, rawNote, rawMusicLabel);
  return { note: res.note, musicLabel: res.musicLabel };
}

/**
 * Bir kullanıcının profilindeki "Repostlar" sekmesi için repostladığı gönderileri getirir.
 */
export async function fetchUserReposts(
  targetUserId: string,
  viewerId: string
): Promise<UserRepostFeedItem[]> {
  const localMap = new Map(
    readLocalReposts(viewerId).map((r) => [r.postId, r])
  );

  let rows: Array<{
    id: string;
    postId: string;
    note: string;
    musicLabel: string;
    createdAt: string;
  }> = [];

  let usedDb = false;
  try {
    let { data, error } = await supabase
      .from('post_reposts')
      .select('id, post_id, note, music_label, created_at')
      .eq('user_id', targetUserId)
      .order('created_at', { ascending: false })
      .limit(60);

    if (error && isMissingTableOrColErr(error) && (error.message || '').toLowerCase().includes('music_label')) {
      const legacy = await supabase
        .from('post_reposts')
        .select('id, post_id, note, created_at')
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false })
        .limit(60);
      data = legacy.data as typeof data;
      error = legacy.error;
    }

    if (!error && data) {
      usedDb = true;
      rows = data.map((r) => {
        const pid = r.post_id as string;
        const dbMusic = ((r as Record<string, unknown>).music_label as string) || '';
        return {
          id: r.id as string,
          postId: pid,
          note: (r.note as string) || '',
          musicLabel:
            dbMusic || (targetUserId === viewerId ? localMap.get(pid)?.musicLabel || '' : ''),
          createdAt: r.created_at as string,
        };
      });
    }
  } catch {
    // fallback below
  }

  if (!usedDb && targetUserId === viewerId) {
    rows = readLocalReposts(viewerId).map((r) => ({
      id: `local-${r.postId}`,
      postId: r.postId,
      note: r.note,
      musicLabel: r.musicLabel || '',
      createdAt: r.createdAt,
    }));
  }

  if (rows.length === 0) return [];

  const hydrated = await Promise.all(
    rows.map(async (r) => {
      try {
        const post = await fetchPostById(r.postId, viewerId);
        if (!post) return null;
        return {
          repostId: r.id,
          postId: r.postId,
          reposterId: targetUserId,
          note: r.note,
          musicLabel: r.musicLabel,
          repostedAt: r.createdAt,
          post,
        } satisfies UserRepostFeedItem;
      } catch {
        return null;
      }
    })
  );

  return hydrated.filter((item): item is UserRepostFeedItem => item !== null);
}

/**
 * Biri başka bir kullanıcının Repostlar sekmesinden bir gönderiye girip beğendiğinde
 * o reposter'a bildirim düşmesi için kayıt oluşturur.
 */
export async function recordRepostAttributedLike(
  postId: string,
  reposterId: string,
  likerId: string
): Promise<void> {
  if (!postId || !reposterId || !likerId || reposterId === likerId) return;

  try {
    await supabase.from('repost_likes').upsert(
      {
        post_id: postId,
        reposter_id: reposterId,
        liker_id: likerId,
      },
      { onConflict: 'post_id,reposter_id,liker_id' }
    );
  } catch {
    // ignore if table not migrated yet
  }
}

export async function removeRepostAttributedLike(
  postId: string,
  reposterId: string,
  likerId: string
): Promise<void> {
  if (!postId || !reposterId || !likerId || reposterId === likerId) return;

  try {
    await supabase
      .from('repost_likes')
      .delete()
      .eq('post_id', postId)
      .eq('reposter_id', reposterId)
      .eq('liker_id', likerId);
  } catch {
    // ignore
  }
}
