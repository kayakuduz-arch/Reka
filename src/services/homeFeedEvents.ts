/**
 * Ana sayfa ve Reks akışının takip, engelleme, sessize alma, şikâyet ve yeni gönderi
 * değişikliklerine anında tepki vermesini sağlayan hafif olay veri yolu.
 */

export type HomeFeedEvent =
  | {
      type: 'follow';
      viewerId: string;
      targetUserId: string;
      at: number;
    }
  | {
      type: 'unfollow';
      viewerId: string;
      targetUserId: string;
      at: number;
    }
  | {
      type: 'block';
      viewerId: string;
      targetUserId: string;
      at: number;
    }
  | {
      type: 'mute';
      viewerId: string;
      targetUserId: string;
      at: number;
    }
  | {
      type: 'unmute';
      viewerId: string;
      targetUserId: string;
      at: number;
    }
  | {
      type: 'report_post';
      viewerId: string;
      targetPostId: string;
      at: number;
    }
  | {
      type: 'post_created';
      viewerId: string;
      postId: string;
      isReks: boolean;
      at: number;
    };

type Listener = (event: HomeFeedEvent) => void;

const listeners = new Set<Listener>();
const pendingEvents: HomeFeedEvent[] = [];
const MAX_PENDING = 40;

export function emitHomeFeedEvent(event: HomeFeedEvent): void {
  pendingEvents.push(event);
  if (pendingEvents.length > MAX_PENDING) {
    pendingEvents.splice(0, pendingEvents.length - MAX_PENDING);
  }
  for (const listener of Array.from(listeners)) {
    try {
      listener(event);
    } catch {
      // dinleyici hatası diğerlerini etkilemesin
    }
  }
}

export function subscribeHomeFeedEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Ana sayfa kapalıyken (ör. Profil veya Keşfet ekranında) gerçekleşen takip/engel/sessize alma
 * değişikliklerini ana sayfa tekrar açıldığında tek seferde tüketmek için alır.
 */
export function drainPendingHomeFeedEvents(viewerId: string): HomeFeedEvent[] {
  const matched: HomeFeedEvent[] = [];
  for (let i = pendingEvents.length - 1; i >= 0; i -= 1) {
    if (pendingEvents[i].viewerId === viewerId) {
      matched.unshift(pendingEvents[i]);
      pendingEvents.splice(i, 1);
    }
  }
  return matched;
}
