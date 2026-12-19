import type { QueuedChatMessage } from '../types/messaging';

function draftsKey(userId: string): string {
  return `reka_chat_drafts_${userId}`;
}

function queueKey(userId: string): string {
  return `reka_chat_queue_${userId}`;
}

function recentEmojiKey(userId: string): string {
  return `reka_recent_emojis_${userId}`;
}

function favEmojiKey(userId: string): string {
  return `reka_fav_emojis_${userId}`;
}

function quickReactionKey(userId: string): string {
  return `reka_quick_reactions_${userId}`;
}

function likedNotesKey(userId: string): string {
  return `reka_liked_notes_${userId}`;
}

export const DEFAULT_QUICK_REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '🙏', '🔥'];

// ============================================================================
// HESABA ÖZEL SOHBET TASLAKLARI (Hesap değişiminde asla karışmaz)
// ============================================================================
export function getAllChatDrafts(userId?: string | null): Record<string, string> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(draftsKey(userId));
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function getChatDraft(userId: string | null | undefined, conversationId: string): string {
  if (!userId) return '';
  return getAllChatDrafts(userId)[conversationId] || '';
}

export function saveChatDraft(
  userId: string | null | undefined,
  conversationId: string,
  text: string
): void {
  if (!userId) return;
  try {
    const map = getAllChatDrafts(userId);
    if (text.trim()) {
      map[conversationId] = text;
    } else {
      delete map[conversationId];
    }
    localStorage.setItem(draftsKey(userId), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

// ============================================================================
// HESABA ÖZEL ÇEVRİMDIŞI MESAJ GÖNDERİM KUYRUĞU
// ============================================================================
export function getQueuedMessages(userId?: string | null): QueuedChatMessage[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(queueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((m): m is QueuedChatMessage => m && m.userId === userId)
      : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMessage(msg: QueuedChatMessage): QueuedChatMessage[] {
  const existing = getQueuedMessages(msg.userId);
  const filtered = existing.filter((m) => m.clientId !== msg.clientId);
  const next = [...filtered, msg];
  try {
    localStorage.setItem(queueKey(msg.userId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function removeQueuedMessage(userId: string, clientId: string): QueuedChatMessage[] {
  const next = getQueuedMessages(userId).filter((m) => m.clientId !== clientId);
  try {
    localStorage.setItem(queueKey(userId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getRecentEmojis(userId?: string | null): string[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(recentEmojiKey(userId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function pushRecentEmoji(userId: string | null | undefined, emoji: string): string[] {
  if (!userId) return [];
  const next = [emoji, ...getRecentEmojis(userId).filter((e) => e !== emoji)].slice(0, 24);
  try {
    localStorage.setItem(recentEmojiKey(userId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getFavoriteEmojis(userId?: string | null): string[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(favEmojiKey(userId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteEmoji(userId: string | null | undefined, emoji: string): string[] {
  if (!userId) return [];
  const curr = getFavoriteEmojis(userId);
  const next = curr.includes(emoji) ? curr.filter((e) => e !== emoji) : [emoji, ...curr].slice(0, 24);
  try {
    localStorage.setItem(favEmojiKey(userId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getQuickReactionEmojis(userId?: string | null): string[] {
  if (!userId) return [...DEFAULT_QUICK_REACTION_EMOJIS];
  try {
    const raw = localStorage.getItem(quickReactionKey(userId));
    if (!raw) return [...DEFAULT_QUICK_REACTION_EMOJIS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 6) {
      return parsed.map((x) => String(x));
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_QUICK_REACTION_EMOJIS];
}

export function saveQuickReactionEmojis(
  userId: string | null | undefined,
  emojis: string[]
): string[] {
  const clean = emojis.slice(0, 6);
  while (clean.length < 6) {
    clean.push(DEFAULT_QUICK_REACTION_EMOJIS[clean.length] || '❤️');
  }
  if (userId) {
    try {
      localStorage.setItem(quickReactionKey(userId), JSON.stringify(clean));
    } catch {
      // ignore
    }
  }
  return clean;
}

export function getLikedNoteIds(userId?: string | null): string[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(likedNotesKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleLikedNoteId(
  userId: string | null | undefined,
  noteId: string
): { liked: boolean; ids: string[] } {
  if (!userId) return { liked: false, ids: [] };
  const curr = getLikedNoteIds(userId);
  const exists = curr.includes(noteId);
  const next = exists ? curr.filter((id) => id !== noteId) : [noteId, ...curr].slice(0, 200);
  try {
    localStorage.setItem(likedNotesKey(userId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return { liked: !exists, ids: next };
}

/**
 * Oturum kapandığında o hesaba ait özel yerel taslak ve kuyruk verilerini temizler.
 */
export function clearLocalMessagingDataForUser(userId?: string | null): void {
  if (!userId) return;
  try {
    localStorage.removeItem(draftsKey(userId));
    localStorage.removeItem(queueKey(userId));
    localStorage.removeItem(recentEmojiKey(userId));
    localStorage.removeItem(favEmojiKey(userId));
    localStorage.removeItem(quickReactionKey(userId));
    localStorage.removeItem(likedNotesKey(userId));
  } catch {
    // ignore
  }
}
