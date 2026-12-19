import { supabase } from './supabaseClient';
import type {
  MediaType,
  StoryElement,
  StoryFilterName,
  StoryHighlight,
  StoryHighlightItem,
  StoryItem,
} from '../types/social';

export const MAX_HIGHLIGHTS_PER_USER = 10;
export const MAX_STORIES_PER_HIGHLIGHT = 70;

const LOCAL_HIGHLIGHTS_KEY = 'reka_story_highlights_v1_';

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

function readLocalHighlights(userId: string): StoryHighlight[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_HIGHLIGHTS_KEY}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoryHighlight[]) : [];
  } catch {
    return [];
  }
}

function writeLocalHighlights(userId: string, list: StoryHighlight[]): void {
  try {
    localStorage.setItem(`${LOCAL_HIGHLIGHTS_KEY}${userId}`, JSON.stringify(list));
  } catch {
    // Depolama kotası aşılırsa yoksay
  }
}

function inferExtFromType(mime: string, mediaType: MediaType): string {
  const lower = (mime || '').toLowerCase();
  if (mediaType === 'video' || lower.startsWith('video/')) return 'mp4';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

function isAlreadyPublicPostMediaUrl(url: string): boolean {
  return Boolean(url) && url.includes('/storage/v1/object/public/post-media/');
}

/**
 * Bir video URL'sinden kapak thumbnail'i (JPEG blob) üretmeyi dener.
 */
async function extractVideoCoverBlob(videoUrl: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';

      let settled = false;
      const done = (blob: Blob | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.pause();
        video.removeAttribute('src');
        video.load();
        resolve(blob);
      };

      const timer = setTimeout(() => done(null), 5000);

      video.onloadeddata = () => {
        try {
          const targetTime =
            Number.isFinite(video.duration) && video.duration > 1.2
              ? Math.min(1.0, video.duration * 0.25)
              : 0.1;
          video.currentTime = targetTime;
        } catch {
          done(null);
        }
      };

      video.onseeked = () => {
        try {
          const vw = video.videoWidth || 320;
          const vh = video.videoHeight || 320;
          const maxDim = 360;
          const scale = Math.min(1, maxDim / Math.max(vw, vh));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(64, Math.round(vw * scale));
          canvas.height = Math.max(64, Math.round(vh * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            done(null);
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((b) => done(b), 'image/jpeg', 0.8);
        } catch {
          done(null);
        }
      };

      video.onerror = () => done(null);
      video.src = videoUrl;
      video.load();
    } catch {
      resolve(null);
    }
  });
}

/**
 * Özel kapak görselini sıkıştırıp 360x360 JPEG Blob olarak hazırlar.
 */
async function compressImageToCoverBlob(fileOrBlob: File | Blob): Promise<Blob> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 360;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(fileOrBlob);
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve(blob || fileOrBlob);
          },
          'image/jpeg',
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(fileOrBlob);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(fileOrBlob);
    };
    img.src = objectUrl;
  });
}

/**
 * Herkese açık post-media bucket'ına bir blob yükler ve kalıcı publicUrl döndürür.
 */
export async function uploadHighlightBlobToPublicStorage(
  userId: string,
  blob: Blob,
  mediaType: MediaType,
  prefix: 'hl-item' | 'hl-cover'
): Promise<string> {
  const ext = inferExtFromType(blob.type, mediaType);
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const contentType =
    mediaType === 'video' ? 'video/mp4' : blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';

  const { error } = await supabase.storage.from('post-media').upload(path, blob, {
    contentType,
    upsert: false,
  });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from('post-media').getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Bir hikâye medyasının (özel story-media bucket'ında olsa bile) profil ziyaretçileri
 * tarafından 24 saatten sonra da izlenebilmesi için herkese açık post-media kopyasını hazırlar.
 */
async function ensurePublicHighlightMediaUrl(
  userId: string,
  sourceUrl: string,
  mediaType: MediaType
): Promise<string> {
  if (!sourceUrl) return '';
  if (isAlreadyPublicPostMediaUrl(sourceUrl)) return sourceUrl;

  try {
    const resp = await fetch(sourceUrl);
    if (!resp.ok) return sourceUrl;
    const blob = await resp.blob();
    if (!blob || blob.size === 0) return sourceUrl;
    return await uploadHighlightBlobToPublicStorage(userId, blob, mediaType, 'hl-item');
  } catch {
    return sourceUrl;
  }
}

/**
 * Özel dosya veya bir hikâyeden kapak URL'si üretir.
 */
async function resolveCoverUploadUrl(
  userId: string,
  coverFile?: File | Blob | null,
  explicitCoverUrl?: string,
  fallbackItem?: { media_url: string; media_type: MediaType }
): Promise<string> {
  if (coverFile) {
    const compressed = await compressImageToCoverBlob(coverFile);
    const normalizedBlob =
      compressed.type && compressed.type.startsWith('image/')
        ? compressed
        : new Blob([compressed], { type: 'image/jpeg' });
    try {
      return await uploadHighlightBlobToPublicStorage(userId, normalizedBlob, 'image', 'hl-cover');
    } catch {
      // Yedek: sıkıştırılmış küçük JPEG'i DataURL olarak sakla (hem yerel hem DB'de sorunsuz çalışır)
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === 'string' ? reader.result : explicitCoverUrl || fallbackItem?.media_url || '');
        reader.onerror = () => resolve(explicitCoverUrl || fallbackItem?.media_url || '');
        reader.readAsDataURL(normalizedBlob);
      });
    }
  }

  if (explicitCoverUrl) {
    if (isAlreadyPublicPostMediaUrl(explicitCoverUrl)) return explicitCoverUrl;
    if (fallbackItem && fallbackItem.media_url === explicitCoverUrl && fallbackItem.media_type === 'video') {
      const frameBlob = await extractVideoCoverBlob(explicitCoverUrl);
      if (frameBlob) {
        try {
          return await uploadHighlightBlobToPublicStorage(userId, frameBlob, 'image', 'hl-cover');
        } catch {
          // continue
        }
      }
    }
    return await ensurePublicHighlightMediaUrl(userId, explicitCoverUrl, 'image');
  }

  if (fallbackItem) {
    if (fallbackItem.media_type === 'video') {
      const frameBlob = await extractVideoCoverBlob(fallbackItem.media_url);
      if (frameBlob) {
        try {
          return await uploadHighlightBlobToPublicStorage(userId, frameBlob, 'image', 'hl-cover');
        } catch {
          // continue
        }
      }
    }
    return fallbackItem.media_url;
  }

  return '';
}

async function storyToPreparedHighlightItem(
  userId: string,
  highlightId: string,
  story: StoryItem,
  position: number
): Promise<StoryHighlightItem> {
  const publicMediaUrl = await ensurePublicHighlightMediaUrl(
    userId,
    story.mediaUrl,
    story.media_type
  );

  return {
    id: `local-hli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    highlight_id: highlightId,
    story_id: story.id,
    media_url: publicMediaUrl || story.mediaUrl,
    storage_path: story.storage_path || '',
    media_type: story.media_type,
    filter_name: story.filter_name || 'none',
    elements: Array.isArray(story.elements) ? story.elements : [],
    caption: story.caption || '',
    music_label: story.music_label || '',
    story_created_at: story.created_at || new Date().toISOString(),
    position,
    added_at: new Date().toISOString(),
  };
}

/**
 * Bir kullanıcının tüm öne çıkanlarını ve içindeki hikâyeleri getirir.
 */
export async function fetchUserHighlights(targetUserId: string): Promise<StoryHighlight[]> {
  try {
    const { data: hlRows, error: hlErr } = await supabase
      .from('story_highlights')
      .select('*')
      .eq('user_id', targetUserId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: false });

    if (!hlErr && hlRows) {
      if (hlRows.length === 0) {
        writeLocalHighlights(targetUserId, []);
        return [];
      }

      const hlIds = hlRows.map((h) => h.id as string);
      const { data: itemRows } = await supabase
        .from('story_highlight_items')
        .select('*')
        .in('highlight_id', hlIds)
        .order('position', { ascending: true })
        .order('added_at', { ascending: true });

      const itemsByHl = new Map<string, StoryHighlightItem[]>();
      for (const row of itemRows || []) {
        const hid = row.highlight_id as string;
        const list = itemsByHl.get(hid) || [];
        list.push({
          id: row.id as string,
          highlight_id: hid,
          story_id: row.story_id as string,
          media_url: row.media_url as string,
          storage_path: (row.storage_path as string) || '',
          media_type: ((row.media_type as MediaType) || 'image') as MediaType,
          filter_name: ((row.filter_name as StoryFilterName) || 'none') as StoryFilterName,
          elements: Array.isArray(row.elements) ? (row.elements as StoryElement[]) : [],
          caption: (row.caption as string) || '',
          music_label: (row.music_label as string) || '',
          story_created_at: (row.story_created_at as string) || (row.added_at as string),
          position: (row.position as number) ?? 0,
          added_at: (row.added_at as string) || new Date().toISOString(),
        });
        itemsByHl.set(hid, list);
      }

      const hydrated: StoryHighlight[] = hlRows.map((h) => {
        const items = itemsByHl.get(h.id as string) || [];
        return {
          id: h.id as string,
          user_id: h.user_id as string,
          title: ((h.title as string) || 'Öne Çıkanlar').trim(),
          cover_url: (h.cover_url as string) || items[0]?.media_url || '',
          position: (h.position as number) ?? 0,
          created_at: h.created_at as string,
          updated_at: (h.updated_at as string) || (h.created_at as string),
          items,
        };
      });

      writeLocalHighlights(targetUserId, hydrated);
      return hydrated;
    }
  } catch {
    // Tablo henüz yoksa yerel yedekten devam et
  }

  return readLocalHighlights(targetUserId);
}

/**
 * Yeni bir öne çıkan oluşturur (maksimum 10 öne çıkan, her biri maksimum 70 hikâye).
 */
export async function createHighlight(params: {
  userId: string;
  title: string;
  stories: StoryItem[];
  coverUrl?: string;
  coverFile?: File | Blob | null;
}): Promise<StoryHighlight> {
  const existing = await fetchUserHighlights(params.userId);
  if (existing.length >= MAX_HIGHLIGHTS_PER_USER) {
    throw new Error(`En fazla ${MAX_HIGHLIGHTS_PER_USER} öne çıkan oluşturabilirsin.`);
  }

  const dedupedStories: StoryItem[] = [];
  const seen = new Set<string>();
  for (const st of params.stories) {
    if (!seen.has(st.id)) {
      seen.add(st.id);
      dedupedStories.push(st);
    }
  }

  if (dedupedStories.length === 0) {
    throw new Error('Öne çıkan oluşturmak için en az 1 hikâye seçmelisin.');
  }
  if (dedupedStories.length > MAX_STORIES_PER_HIGHLIGHT) {
    throw new Error(`Bir öne çıkana en fazla ${MAX_STORIES_PER_HIGHLIGHT} hikâye ekleyebilirsin.`);
  }

  const cleanTitle = params.title.trim().slice(0, 24) || 'Öne Çıkanlar';
  const tempId = `local-hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const preparedItems: StoryHighlightItem[] = [];
  for (let i = 0; i < dedupedStories.length; i += 1) {
    preparedItems.push(
      await storyToPreparedHighlightItem(params.userId, tempId, dedupedStories[i], i)
    );
  }

  const coverUrl = await resolveCoverUploadUrl(
    params.userId,
    params.coverFile,
    params.coverUrl,
    preparedItems[0]
  );

  const nowIso = new Date().toISOString();

  try {
    const { data: insertedHl, error: hlErr } = await supabase
      .from('story_highlights')
      .insert({
        user_id: params.userId,
        title: cleanTitle,
        cover_url: coverUrl,
        position: existing.length,
        updated_at: nowIso,
      })
      .select('*')
      .single();

    if (!hlErr && insertedHl) {
      const realId = insertedHl.id as string;
      const rowsToInsert = preparedItems.map((it, idx) => ({
        highlight_id: realId,
        story_id: it.story_id,
        media_url: it.media_url,
        storage_path: it.storage_path,
        media_type: it.media_type,
        filter_name: it.filter_name,
        elements: it.elements,
        caption: it.caption,
        music_label: it.music_label,
        story_created_at: it.story_created_at,
        position: idx,
      }));

      const { data: insertedItems, error: itemsErr } = await supabase
        .from('story_highlight_items')
        .insert(rowsToInsert)
        .select('*');

      if (itemsErr && !isMissingTableErr(itemsErr)) {
        throw new Error(itemsErr.message || 'Öne çıkan hikâyeleri kaydedilemedi.');
      }

      const finalItems: StoryHighlightItem[] = (insertedItems || preparedItems).map((r, idx) => ({
        id: (r.id as string) || preparedItems[idx].id,
        highlight_id: realId,
        story_id: (r.story_id as string) || preparedItems[idx].story_id,
        media_url: (r.media_url as string) || preparedItems[idx].media_url,
        storage_path: (r.storage_path as string) || preparedItems[idx].storage_path,
        media_type: ((r.media_type as MediaType) || preparedItems[idx].media_type) as MediaType,
        filter_name: ((r.filter_name as StoryFilterName) || preparedItems[idx].filter_name) as StoryFilterName,
        elements: Array.isArray(r.elements) ? (r.elements as StoryElement[]) : preparedItems[idx].elements,
        caption: (r.caption as string) || preparedItems[idx].caption,
        music_label: (r.music_label as string) || preparedItems[idx].music_label,
        story_created_at: (r.story_created_at as string) || preparedItems[idx].story_created_at,
        position: (r.position as number) ?? idx,
        added_at: (r.added_at as string) || nowIso,
      }));

      const created: StoryHighlight = {
        id: realId,
        user_id: params.userId,
        title: cleanTitle,
        cover_url: coverUrl || finalItems[0]?.media_url || '',
        position: existing.length,
        created_at: insertedHl.created_at as string,
        updated_at: nowIso,
        items: finalItems,
      };

      writeLocalHighlights(params.userId, [...existing, created]);
      return created;
    }

    if (hlErr && !isMissingTableErr(hlErr)) {
      // Veritabanı tablosu / RLS geçici olarak başarısız olursa yerel yedekle devam et
    }
  } catch {
    // Migration 016 henüz uygulanmadıysa veya ağ hatası varsa yerel kayıtla devam et
  }

  // Migration 016 henüz uygulanmadıysa yerel kayıtla devam et
  const localHl: StoryHighlight = {
    id: tempId,
    user_id: params.userId,
    title: cleanTitle,
    cover_url: coverUrl || preparedItems[0]?.media_url || '',
    position: existing.length,
    created_at: nowIso,
    updated_at: nowIso,
    items: preparedItems,
  };
  writeLocalHighlights(params.userId, [...existing, localHl]);
  return localHl;
}

/**
 * Var olan bir öne çıkana yeni bir hikâye ekler (maksimum 70 hikâye).
 */
export async function addStoryToHighlight(
  userId: string,
  highlightId: string,
  story: StoryItem
): Promise<StoryHighlight> {
  const all = await fetchUserHighlights(userId);
  const target = all.find((h) => h.id === highlightId);
  if (!target) {
    throw new Error('Öne çıkan bulunamadı.');
  }

  if (target.items.some((it) => it.story_id === story.id)) {
    return target;
  }

  if (target.items.length >= MAX_STORIES_PER_HIGHLIGHT) {
    throw new Error(`Bu öne çıkan en fazla ${MAX_STORIES_PER_HIGHLIGHT} hikâye alabilir.`);
  }

  const nextPos = target.items.length;
  const prepared = await storyToPreparedHighlightItem(userId, highlightId, story, nextPos);
  const nowIso = new Date().toISOString();

  if (!highlightId.startsWith('local-hl-')) {
    try {
      const { data, error } = await supabase
        .from('story_highlight_items')
        .insert({
          highlight_id: highlightId,
          story_id: prepared.story_id,
          media_url: prepared.media_url,
          storage_path: prepared.storage_path,
          media_type: prepared.media_type,
          filter_name: prepared.filter_name,
          elements: prepared.elements,
          caption: prepared.caption,
          music_label: prepared.music_label,
          story_created_at: prepared.story_created_at,
          position: nextPos,
        })
        .select('*')
        .single();

      if (!error && data) {
        prepared.id = data.id as string;
        prepared.added_at = (data.added_at as string) || nowIso;
        await supabase
          .from('story_highlights')
          .update({ updated_at: nowIso })
          .eq('id', highlightId)
          .eq('user_id', userId);
      } else if (error && !isMissingTableErr(error)) {
        throw new Error(error.message || 'Hikâye öne çıkana eklenemedi.');
      }
    } catch (err) {
      if (err instanceof Error && !isMissingTableErr(err) && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const updated: StoryHighlight = {
    ...target,
    cover_url: target.cover_url || prepared.media_url,
    updated_at: nowIso,
    items: [...target.items, prepared],
  };

  writeLocalHighlights(
    userId,
    all.map((h) => (h.id === highlightId ? updated : h))
  );
  return updated;
}

/**
 * Bir hikâyeyi öne çıkandan çıkarır. Hiç hikâye kalmazsa öne çıkanı siler ve null döndürür.
 */
export async function removeStoryFromHighlight(
  userId: string,
  highlightId: string,
  storyId: string
): Promise<StoryHighlight | null> {
  const all = await fetchUserHighlights(userId);
  const target = all.find((h) => h.id === highlightId);
  if (!target) return null;

  const remaining = target.items.filter((it) => it.story_id !== storyId);
  if (remaining.length === 0) {
    await deleteHighlight(userId, highlightId);
    return null;
  }

  if (!highlightId.startsWith('local-hl-')) {
    try {
      await supabase
        .from('story_highlight_items')
        .delete()
        .eq('highlight_id', highlightId)
        .eq('story_id', storyId);
      await supabase
        .from('story_highlights')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', highlightId)
        .eq('user_id', userId);
    } catch {
      // ignore local fallback
    }
  }

  const updated: StoryHighlight = {
    ...target,
    updated_at: new Date().toISOString(),
    items: remaining,
  };
  writeLocalHighlights(
    userId,
    all.map((h) => (h.id === highlightId ? updated : h))
  );
  return updated;
}

/**
 * Bir öne çıkanın adını, kapak görselini ve/veya seçili hikâye listesini günceller.
 */
export async function updateHighlight(params: {
  userId: string;
  highlightId: string;
  title?: string;
  coverUrl?: string;
  coverFile?: File | Blob | null;
  stories?: StoryItem[];
}): Promise<StoryHighlight> {
  const all = await fetchUserHighlights(params.userId);
  const target = all.find((h) => h.id === params.highlightId);
  if (!target) {
    throw new Error('Öne çıkan bulunamadı.');
  }

  const nextTitle =
    params.title !== undefined
      ? params.title.trim().slice(0, 24) || 'Öne Çıkanlar'
      : target.title;

  let nextItems = target.items;

  if (params.stories) {
    const deduped: StoryItem[] = [];
    const seen = new Set<string>();
    for (const st of params.stories) {
      if (!seen.has(st.id)) {
        seen.add(st.id);
        deduped.push(st);
      }
    }
    if (deduped.length === 0) {
      throw new Error('Öne çıkanda en az 1 hikâye bulunmalıdır.');
    }
    if (deduped.length > MAX_STORIES_PER_HIGHLIGHT) {
      throw new Error(`Bir öne çıkana en fazla ${MAX_STORIES_PER_HIGHLIGHT} hikâye ekleyebilirsin.`);
    }

    const existingMap = new Map(target.items.map((it) => [it.story_id, it]));
    const rebuilt: StoryHighlightItem[] = [];
    for (let i = 0; i < deduped.length; i += 1) {
      const st = deduped[i];
      const existingItem = existingMap.get(st.id);
      if (existingItem) {
        rebuilt.push({ ...existingItem, position: i });
      } else {
        rebuilt.push(await storyToPreparedHighlightItem(params.userId, params.highlightId, st, i));
      }
    }
    nextItems = rebuilt;
  }

  let nextCover = target.cover_url;
  if (params.coverFile || params.coverUrl !== undefined) {
    nextCover = await resolveCoverUploadUrl(
      params.userId,
      params.coverFile,
      params.coverUrl,
      nextItems[0]
    );
  } else if (!nextCover && nextItems[0]) {
    nextCover = await resolveCoverUploadUrl(params.userId, null, undefined, nextItems[0]);
  }

  const nowIso = new Date().toISOString();

  if (!params.highlightId.startsWith('local-hl-')) {
    try {
      const { error: updErr } = await supabase
        .from('story_highlights')
        .update({
          title: nextTitle,
          cover_url: nextCover,
          updated_at: nowIso,
        })
        .eq('id', params.highlightId)
        .eq('user_id', params.userId);

      if (updErr && !isMissingTableErr(updErr)) {
        throw new Error(updErr.message || 'Öne çıkan güncellenemedi.');
      }

      if (params.stories) {
        await supabase
          .from('story_highlight_items')
          .delete()
          .eq('highlight_id', params.highlightId);

        const rowsToInsert = nextItems.map((it, idx) => ({
          highlight_id: params.highlightId,
          story_id: it.story_id,
          media_url: it.media_url,
          storage_path: it.storage_path,
          media_type: it.media_type,
          filter_name: it.filter_name,
          elements: it.elements,
          caption: it.caption,
          music_label: it.music_label,
          story_created_at: it.story_created_at,
          position: idx,
        }));

        const { data: reinserted } = await supabase
          .from('story_highlight_items')
          .insert(rowsToInsert)
          .select('*');

        if (reinserted && reinserted.length > 0) {
          nextItems = reinserted.map((r, idx) => ({
            id: r.id as string,
            highlight_id: params.highlightId,
            story_id: r.story_id as string,
            media_url: r.media_url as string,
            storage_path: (r.storage_path as string) || '',
            media_type: ((r.media_type as MediaType) || 'image') as MediaType,
            filter_name: ((r.filter_name as StoryFilterName) || 'none') as StoryFilterName,
            elements: Array.isArray(r.elements) ? (r.elements as StoryElement[]) : [],
            caption: (r.caption as string) || '',
            music_label: (r.music_label as string) || '',
            story_created_at: (r.story_created_at as string) || nowIso,
            position: (r.position as number) ?? idx,
            added_at: (r.added_at as string) || nowIso,
          }));
        }
      }
    } catch (err) {
      if (err instanceof Error && !isMissingTableErr(err) && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const updated: StoryHighlight = {
    ...target,
    title: nextTitle,
    cover_url: nextCover,
    updated_at: nowIso,
    items: nextItems,
  };

  writeLocalHighlights(
    params.userId,
    all.map((h) => (h.id === params.highlightId ? updated : h))
  );
  return updated;
}

/**
 * Bir öne çıkanı tamamen siler.
 */
export async function deleteHighlight(userId: string, highlightId: string): Promise<void> {
  if (!highlightId.startsWith('local-hl-')) {
    try {
      const { error } = await supabase
        .from('story_highlights')
        .delete()
        .eq('id', highlightId)
        .eq('user_id', userId);
      if (error && !isMissingTableErr(error)) {
        throw new Error(error.message || 'Öne çıkan silinemedi.');
      }
    } catch (err) {
      if (err instanceof Error && !isMissingTableErr(err) && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const remaining = readLocalHighlights(userId).filter((h) => h.id !== highlightId);
  writeLocalHighlights(userId, remaining);
}
