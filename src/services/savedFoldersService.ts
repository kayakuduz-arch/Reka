import { supabase } from './supabaseClient';
import { fetchPostById } from './socialService';
import type { PostItem, ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';

export interface SavedFolder {
  id: string;
  name: string;
  postIds: string[];
  createdAt: string;
}

const LOCAL_FOLDERS_KEY = 'reka_saved_folders_v1_';

function isMissingTableErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function readLocalFolders(userId: string): SavedFolder[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_FOLDERS_KEY}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedFolder[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFolders(userId: string, folders: SavedFolder[]): void {
  try {
    localStorage.setItem(`${LOCAL_FOLDERS_KEY}${userId}`, JSON.stringify(folders));
  } catch {
    // ignore storage quota
  }
}

/**
 * Kullanıcının özel kaydetme klasörlerini getirir (DB + yerel yedek).
 */
export async function fetchSavedFolders(userId: string): Promise<SavedFolder[]> {
  try {
    const [foldersRes, itemsRes] = await Promise.all([
      supabase
        .from('saved_folders')
        .select('id, name, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('saved_folder_items')
        .select('folder_id, post_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    if (!foldersRes.error && foldersRes.data) {
      const itemsByFolder = new Map<string, string[]>();
      for (const it of itemsRes.data || []) {
        const fid = it.folder_id as string;
        const pid = it.post_id as string;
        const list = itemsByFolder.get(fid) || [];
        if (!list.includes(pid)) list.push(pid);
        itemsByFolder.set(fid, list);
      }
      const synced: SavedFolder[] = foldersRes.data.map((f) => ({
        id: f.id as string,
        name: f.name as string,
        postIds: itemsByFolder.get(f.id as string) || [],
        createdAt: f.created_at as string,
      }));
      writeLocalFolders(userId, synced);
      return synced;
    }
  } catch {
    // fallback below
  }

  return readLocalFolders(userId);
}

/**
 * Yeni bir kaydetme klasörü oluşturur (isteğe bağlı olarak ilk gönderiyi de içine ekler).
 */
export async function createSavedFolder(
  userId: string,
  rawName: string,
  initialPostId?: string
): Promise<SavedFolder> {
  const cleanName = rawName.trim().slice(0, 40);
  if (!cleanName) {
    throw new Error('Klasör adı boş olamaz.');
  }

  const localList = readLocalFolders(userId);
  const dupLocal = localList.find(
    (f) => f.name.toLocaleLowerCase('tr-TR') === cleanName.toLocaleLowerCase('tr-TR')
  );
  if (dupLocal) {
    if (initialPostId && !dupLocal.postIds.includes(initialPostId)) {
      await togglePostInSavedFolder(userId, dupLocal.id, initialPostId, true);
      dupLocal.postIds = [initialPostId, ...dupLocal.postIds];
    }
    return dupLocal;
  }

  try {
    const { data, error } = await supabase
      .from('saved_folders')
      .insert({ user_id: userId, name: cleanName })
      .select('id, name, created_at')
      .single();

    if (!error && data) {
      const folder: SavedFolder = {
        id: data.id as string,
        name: data.name as string,
        postIds: [],
        createdAt: data.created_at as string,
      };
      if (initialPostId) {
        await supabase.from('saved_folder_items').upsert(
          {
            folder_id: folder.id,
            post_id: initialPostId,
            user_id: userId,
          },
          { onConflict: 'folder_id,post_id' }
        );
        folder.postIds = [initialPostId];
      }
      writeLocalFolders(userId, [folder, ...localList]);
      return folder;
    }
    if (error && !isMissingTableErr(error)) {
      throw new Error(error.message || 'Klasör oluşturulamadı.');
    }
  } catch (err) {
    if (err instanceof Error && !isMissingTableErr(err)) {
      // Tablo eksik değilse gerçek hatayı sadece kritikse yükselt, yoksa yerel fallback
    }
  }

  // Migration henüz uygulanmadıysa yerel klasör oluştur
  const localFolder: SavedFolder = {
    id: `local-folder-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    postIds: initialPostId ? [initialPostId] : [],
    createdAt: new Date().toISOString(),
  };
  writeLocalFolders(userId, [localFolder, ...localList]);
  return localFolder;
}

/**
 * Bir kaydetme klasörünü siler (içindeki gönderiler Genel kayıtlarda kalır).
 */
export async function deleteSavedFolder(userId: string, folderId: string): Promise<void> {
  const next = readLocalFolders(userId).filter((f) => f.id !== folderId);
  writeLocalFolders(userId, next);

  if (folderId.startsWith('local-folder-')) return;
  try {
    await supabase
      .from('saved_folders')
      .delete()
      .eq('id', folderId)
      .eq('user_id', userId);
  } catch {
    // ignore
  }
}

/**
 * Bir gönderiyi belirtilen klasöre ekler veya klasörden çıkarır.
 */
export async function togglePostInSavedFolder(
  userId: string,
  folderId: string,
  postId: string,
  forceInclude?: boolean
): Promise<boolean> {
  const folders = readLocalFolders(userId);
  let nextIncluded = true;

  const updated = folders.map((f) => {
    if (f.id !== folderId) return f;
    const has = f.postIds.includes(postId);
    nextIncluded = forceInclude !== undefined ? forceInclude : !has;
    return {
      ...f,
      postIds: nextIncluded
        ? has
          ? f.postIds
          : [postId, ...f.postIds]
        : f.postIds.filter((id) => id !== postId),
    };
  });
  writeLocalFolders(userId, updated);

  if (!folderId.startsWith('local-folder-')) {
    try {
      if (nextIncluded) {
        await supabase.from('saved_folder_items').upsert(
          { folder_id: folderId, post_id: postId, user_id: userId },
          { onConflict: 'folder_id,post_id' }
        );
      } else {
        await supabase
          .from('saved_folder_items')
          .delete()
          .eq('folder_id', folderId)
          .eq('post_id', postId)
          .eq('user_id', userId);
      }
    } catch {
      // ignore if table not created yet
    }
  }

  return nextIncluded;
}

/**
 * Kullanıcının beğendiği tüm gönderileri ve kısa videoları (en yeniden eskiye) getirir.
 */
export async function fetchUserLikedPosts(userId: string): Promise<PostItem[]> {
  try {
    const { data, error } = await supabase
      .from('likes')
      .select('post_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(80);

    if (error || !data || data.length === 0) return [];

    const uniquePostIds: string[] = [];
    for (const row of data) {
      const pid = row.post_id as string;
      if (pid && !uniquePostIds.includes(pid)) uniquePostIds.push(pid);
    }

    const hydrated = await Promise.all(
      uniquePostIds.map((pid) => fetchPostById(pid, userId).catch(() => null))
    );

    return hydrated.filter((p): p is PostItem => p !== null);
  } catch {
    return [];
  }
}

/**
 * Bir kullanıcının profiline girildiğinde ortak takipçileri getirir:
 * Benim takip ettiğim VE hedef kullanıcıyı da takip eden hesaplar.
 */
export async function fetchMutualFollowers(
  viewerId: string,
  targetUserId: string
): Promise<ProfileSummary[]> {
  if (!viewerId || !targetUserId || viewerId === targetUserId) return [];

  try {
    const [myFollowingRes, targetFollowersRes] = await Promise.all([
      supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', viewerId)
        .limit(500),
      supabase
        .from('follows')
        .select('follower_id')
        .eq('following_id', targetUserId)
        .limit(500),
    ]);

    if (myFollowingRes.error || targetFollowersRes.error) return [];

    const myFollowingSet = new Set(
      (myFollowingRes.data || []).map((r) => r.following_id as string)
    );
    const mutualIds: string[] = [];
    for (const r of targetFollowersRes.data || []) {
      const fid = r.follower_id as string;
      if (fid && fid !== viewerId && fid !== targetUserId && myFollowingSet.has(fid)) {
        mutualIds.push(fid);
      }
    }

    if (mutualIds.length === 0) return [];

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_path, avatar_url, bio, website, is_private')
      .in('id', mutualIds.slice(0, 60));

    return (profiles || []).map((p) => {
      const avatarPath = (p.avatar_path as string | null) ?? null;
      const avatarUrl = (p.avatar_url as string | null) ?? null;
      return {
        id: p.id as string,
        username: (p.username as string) || 'kullanici',
        display_name: (p.display_name as string) || (p.username as string) || 'Kullanıcı',
        avatar_path: avatarPath,
        avatar_url: avatarUrl,
        resolvedAvatarUrl: resolveAvatarUrl({
          avatar_path: avatarPath,
          avatar_url: avatarUrl,
        }),
        bio: (p.bio as string) || '',
        website: (p.website as string) || '',
        is_private: Boolean(p.is_private),
      };
    });
  } catch {
    return [];
  }
}
