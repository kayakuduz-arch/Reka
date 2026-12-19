import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

export type LiveVisibility = 'public' | 'followers' | 'close_friends';
export type LiveQuality = '1080p60' | '720p60' | '720p30';
export type LiveLayoutMode = 'full' | 'focus' | 'split';
export type LiveEffectId = 'none' | 'sparkle' | 'neon' | 'cinema' | 'hearts' | 'bokeh';

export interface LivePinnedComment {
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  text: string;
}

export interface LiveGoal {
  title: string;
  target: number;
  current: number;
  kind: 'likes' | 'gifts';
}

export interface LivePoll {
  id: string;
  question: string;
  options: Array<{ id: string; label: string; votes: number }>;
  active: boolean;
}

export interface LiveGuestSlot {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  joinedAt: string;
  muted?: boolean;
}

export interface LiveGuestRequest {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  requestedAt: string;
}

export interface LiveMusicState {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  previewUrl: string;
  isPlaying: boolean;
  startedAtMs: number;
  pausedAtSec: number;
  volume: number;
}

export const MAX_LIVE_GUESTS = 4;

export interface LiveStreamMeta {
  id: string;
  hostId: string;
  hostUsername: string;
  hostDisplayName: string;
  hostAvatarUrl: string | null;
  title: string;
  category: string;
  visibility: LiveVisibility;
  quality: LiveQuality;
  startedAt: string;
  viewerCount: number;
  likeCount: number;
  giftCount: number;
  filterName: string;
  effectId: LiveEffectId;
  layoutMode: LiveLayoutMode;
  chatEnabled: boolean;
  slowModeSec: number;
  giftsEnabled: boolean;
  pinnedComment: LivePinnedComment | null;
  moderators: string[];
  mutedUserIds: string[];
  kickedUserIds: string[];
  goal: LiveGoal | null;
  poll: LivePoll | null;
  guests?: LiveGuestSlot[];
  liveMusic?: LiveMusicState | null;
  screenSharing?: boolean;
  screenTrackId?: string | null;
}

export interface LiveCommentItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  text: string;
  createdAt: string;
  isHost?: boolean;
  isMod?: boolean;
  giftEmoji?: string;
  giftName?: string;
}

export interface LiveViewerPresence {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: 'host' | 'viewer';
  joinedAt: string;
}

export interface LiveGiftDef {
  id: string;
  name: string;
  emoji: string;
  points: number;
  accent: string;
}

export const LIVE_CATEGORIES = [
  'Sohbet',
  'Soru - Cevap & Sohbet',
  'Müzik',
  'Oyun',
  'Sanat & Tasarım',
  'Günlük',
] as const;

export const LIVE_VISIBILITY_OPTIONS: Array<{ id: LiveVisibility; label: string }> = [
  { id: 'public', label: 'Herkese Açık' },
  { id: 'followers', label: 'Takipçiler' },
  { id: 'close_friends', label: 'Yakın Arkadaşlar' },
];

export const LIVE_QUALITY_OPTIONS: Array<{
  id: LiveQuality;
  label: string;
  width: number;
  height: number;
  fps: number;
}> = [
  { id: '1080p60', label: '1080p (60fps)', width: 1280, height: 720, fps: 60 },
  { id: '720p60', label: '720p (60fps)', width: 960, height: 540, fps: 60 },
  { id: '720p30', label: '720p (30fps)', width: 720, height: 480, fps: 30 },
];

export const LIVE_EFFECTS: Array<{ id: LiveEffectId; label: string; emoji: string }> = [
  { id: 'none', label: 'Normal', emoji: '✨' },
  { id: 'sparkle', label: 'Işıltı', emoji: '🌟' },
  { id: 'neon', label: 'Neon Çerçeve', emoji: '🩵' },
  { id: 'cinema', label: 'Sinema', emoji: '🎬' },
  { id: 'hearts', label: 'Kalp Yağmuru', emoji: '🩵' },
  { id: 'bokeh', label: 'Yumuşak Işık', emoji: '🫧' },
];

export const LIVE_GIFTS: LiveGiftDef[] = [
  { id: 'cherry_blossom', name: 'Kiraz Çiçeği', emoji: '🌸', points: 1, accent: '#06b6d4' },
  { id: 'turquoise_heart', name: 'Turkuaz Kalp', emoji: '🩵', points: 5, accent: '#0891b2' },
  { id: 'star', name: 'Yıldız', emoji: '✨', points: 10, accent: '#f59e0b' },
  { id: 'crown', name: 'Taç', emoji: '👑', points: 25, accent: '#eab308' },
  { id: 'diamond', name: 'Elmas', emoji: '💎', points: 50, accent: '#06b6d4' },
  { id: 'rocket', name: 'Roket', emoji: '🚀', points: 100, accent: '#0d9488' },
];

const DIRECTORY_CHANNEL_NAME = 'reka:live-directory:v1';

export function formatLiveCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function formatLiveDuration(startedAtIso: string, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startedAtIso).getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createLiveRoomId(hostId: string): string {
  const shortHost = hostId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'host';
  const rand = Math.random().toString(36).slice(2, 8);
  return `live-${shortHost}-${Date.now().toString(36)}-${rand}`;
}

function extractStreamsFromPresence(
  state: Record<string, Array<Record<string, unknown>>>
): LiveStreamMeta[] {
  const byId = new Map<string, LiveStreamMeta>();
  for (const entries of Object.values(state)) {
    for (const item of entries) {
      if (item && typeof item.id === 'string' && typeof item.hostId === 'string') {
        byId.set(item.id, item as unknown as LiveStreamMeta);
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );
}

/**
 * `reka:live-directory:v1` için tekil (singleton) Realtime Presence yöneticisi.
 * Kurallar:
 * 1. Aynı kanal adına asla ikinci kanal açılmaz ve `.subscribe()` sonrasında `.on('presence', ...)` eklenmez.
 * 2. Tüm `presence` dinleyicileri (sync / join / leave) `.subscribe()` çağrısından ÖNCE eklenir.
 * 3. Yalnızca `SUBSCRIBED` durumunda `channel.track(...)` çağrılır.
 * 4. Tüm dinleyiciler ve yayıncı kapandığında `untrack()` + `supabase.removeChannel(channel)` ile temizlenir.
 * 5. `CLOSED` / `CHANNEL_ERROR` / `TIMED_OUT` durumunda eski kanal kaldırılıp tüm dinleyicilerle yeni kanal
 *    kurularak otomatik yeniden bağlanılır (hata ekranına düşmez).
 */
type DirectoryListener = (streams: LiveStreamMeta[]) => void;

class LiveDirectoryManager {
  private channel: RealtimeChannel | null = null;
  private isSubscribed = false;
  private isSubscribing = false;
  private generation = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private listeners = new Set<DirectoryListener>();
  private hostedMeta: LiveStreamMeta | null = null;
  private activeHostRoomId: string | null = null;
  private latestStreams: LiveStreamMeta[] = [];
  private presenceKey = `reka-dir-${Math.random().toString(36).slice(2, 10)}`;

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private hasActiveConsumers(): boolean {
    return this.listeners.size > 0 || this.activeHostRoomId !== null;
  }

  private emitFromChannel(ch: RealtimeChannel) {
    try {
      const state = ch.presenceState() as Record<string, Array<Record<string, unknown>>>;
      const list = extractStreamsFromPresence(state);
      this.latestStreams = list;
      for (const listener of this.listeners) {
        try {
          listener(list);
        } catch {
          // ignore listener errors
        }
      }
    } catch {
      // ignore transient presence state errors
    }
  }

  private async removeStaleDirectoryChannels(except?: RealtimeChannel | null) {
    const existing = supabase
      .getChannels()
      .filter(
        (ch) =>
          ch !== except &&
          (ch.topic === DIRECTORY_CHANNEL_NAME ||
            ch.topic === `realtime:${DIRECTORY_CHANNEL_NAME}`)
      );
    for (const ch of existing) {
      try {
        await ch.untrack();
      } catch {
        // ignore
      }
      try {
        await supabase.removeChannel(ch);
      } catch {
        // ignore
      }
    }
  }

  private async teardownChannel() {
    this.clearReconnectTimer();
    this.generation += 1;
    const old = this.channel;
    this.channel = null;
    this.isSubscribed = false;
    this.isSubscribing = false;
    if (old) {
      try {
        await old.untrack();
      } catch {
        // ignore
      }
      try {
        await supabase.removeChannel(old);
      } catch {
        // ignore
      }
    }
    await this.removeStaleDirectoryChannels(null);
  }

  private scheduleReconnect(expectedGen: number) {
    if (expectedGen !== this.generation || !this.hasActiveConsumers()) return;
    if (this.reconnectTimer !== null) return;
    const delayMs = Math.min(8000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.hasActiveConsumers()) return;
      void this.rebuildChannel();
    }, delayMs);
  }

  private async rebuildChannel() {
    await this.teardownChannel();
    if (!this.hasActiveConsumers()) return;
    this.ensureConnected();
  }

  private ensureConnected(preferredKey?: string) {
    if (preferredKey && !this.channel) {
      this.presenceKey = preferredKey;
    }
    // Zaten aktif veya bağlanmakta olan bir kanal varsa asla ikinci kez oluşturma / `.on()` ekleme
    if (this.isSubscribed || this.isSubscribing) {
      if (this.channel && this.isSubscribed && this.hostedMeta) {
        void this.channel
          .track(this.hostedMeta as unknown as Record<string, unknown>)
          .catch(() => {});
      }
      return;
    }

    this.clearReconnectTimer();
    const gen = ++this.generation;
    this.isSubscribed = false;
    this.isSubscribing = true;

    void (async () => {
      // Önceden kalmış aynı isimli kanal varsa temizle ki `.channel()` eski subscribed kanalı döndürmesin
      await this.removeStaleDirectoryChannels(null);
      if (gen !== this.generation || !this.hasActiveConsumers()) {
        this.isSubscribing = false;
        return;
      }

      const handlePresenceSync = () => {
        if (gen !== this.generation || this.channel !== ch) return;
        this.emitFromChannel(ch);
      };
      const handlePresenceJoin = () => {
        if (gen !== this.generation || this.channel !== ch) return;
        this.emitFromChannel(ch);
      };
      const handlePresenceLeave = () => {
        if (gen !== this.generation || this.channel !== ch) return;
        this.emitFromChannel(ch);
      };

      // 1. Yeni kanalı oluştur
      // 2. Tüm presence dinleyicilerini `.subscribe()` çağrısından ÖNCE ekle
      const ch: RealtimeChannel = supabase
        .channel(DIRECTORY_CHANNEL_NAME, {
          config: { presence: { key: this.presenceKey } },
        })
        .on('presence', { event: 'sync' }, handlePresenceSync)
        .on('presence', { event: 'join' }, handlePresenceJoin)
        .on('presence', { event: 'leave' }, handlePresenceLeave);

      this.channel = ch;

      // 3. Subscribe ol; yalnızca SUBSCRIBED olunca track() çağır
      ch.subscribe(async (status) => {
        if (gen !== this.generation || this.channel !== ch) return;

        if (status === 'SUBSCRIBED') {
          this.isSubscribed = true;
          this.isSubscribing = false;
          this.reconnectAttempt = 0;
          this.emitFromChannel(ch);
          if (this.hostedMeta) {
            try {
              await ch.track(this.hostedMeta as unknown as Record<string, unknown>);
            } catch {
              // ignore transient track error; sonraki güncelleme veya reconnect toparlar
            }
          }
          return;
        }

        if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.isSubscribed = false;
          this.isSubscribing = false;
          this.scheduleReconnect(gen);
        }
      });
    })();
  }

  subscribe(onUpdate: DirectoryListener, userId?: string | null): () => void {
    this.listeners.add(onUpdate);
    if (this.latestStreams.length > 0) {
      try {
        onUpdate(this.latestStreams);
      } catch {
        // ignore
      }
    }
    this.ensureConnected(userId ? `user-${userId}` : undefined);

    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      this.listeners.delete(onUpdate);
      if (!this.hasActiveConsumers()) {
        void this.teardownChannel();
      }
    };
  }

  createBroadcaster(roomId: string) {
    this.activeHostRoomId = roomId;
    this.ensureConnected(`host-${roomId}`);

    let closed = false;
    return {
      publish: (meta: LiveStreamMeta) => {
        if (closed) return;
        this.activeHostRoomId = roomId;
        this.hostedMeta = meta;
        if (this.channel && this.isSubscribed) {
          void this.channel
            .track(meta as unknown as Record<string, unknown>)
            .catch(() => {});
        } else {
          this.ensureConnected(`host-${roomId}`);
        }
      },
      close: async () => {
        if (closed) return;
        closed = true;
        if (this.activeHostRoomId === roomId) {
          this.activeHostRoomId = null;
          this.hostedMeta = null;
        }
        if (this.channel && this.isSubscribed) {
          try {
            await this.channel.untrack();
          } catch {
            // ignore
          }
        }
        if (!this.hasActiveConsumers()) {
          await this.teardownChannel();
        }
      },
    };
  }
}

const liveDirectoryManager = new LiveDirectoryManager();

/**
 * Akışta (StoryTray) aktif canlı yayınları gerçek zamanlı listeler.
 */
export function subscribeActiveLiveStreams(
  onUpdate: (streams: LiveStreamMeta[]) => void,
  userId?: string | null
): () => void {
  return liveDirectoryManager.subscribe(onUpdate, userId);
}

/**
 * Yayıncının yayınını global canlı yayın dizininde duyurur ve güncel tutar.
 */
export function createLiveDirectoryBroadcaster(roomId: string) {
  return liveDirectoryManager.createBroadcaster(roomId);
}

export interface LiveRoomHandlers {
  onPresenceChange?: (viewers: LiveViewerPresence[]) => void;
  onMetaUpdate?: (meta: LiveStreamMeta) => void;
  onComment?: (comment: LiveCommentItem) => void;
  onLike?: (payload: { userId: string; count: number }) => void;
  onGift?: (payload: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    gift: LiveGiftDef;
  }) => void;
  onPollVote?: (payload: { pollId: string; optionId: string; userId: string }) => void;
  onStreamEnded?: () => void;
  onWebRtcJoin?: (payload: { viewerId: string }) => void;
  onWebRtcOffer?: (payload: {
    targetId: string;
    hostId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  onWebRtcAnswer?: (payload: {
    fromId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  onWebRtcIce?: (payload: {
    targetId: string;
    fromId: string;
    candidate: RTCIceCandidateInit;
  }) => void;
  onRequestMeta?: (payload: { viewerId: string }) => void;
  // Konuk (4 kişiye kadar) & eşzamanlı müzik sinyalleri
  onGuestRequest?: (payload: LiveGuestRequest) => void;
  onGuestInvite?: (payload: { targetId: string; hostId: string; hostUsername: string }) => void;
  onGuestAccept?: (payload: LiveGuestSlot) => void;
  onGuestDecline?: (payload: { targetId: string; userId: string }) => void;
  onGuestRemove?: (payload: { targetId: string }) => void;
  onGuestMute?: (payload: { targetId: string; muted: boolean }) => void;
  onGuestLeave?: (payload: { userId: string }) => void;
  onMeshReady?: (payload: { guestId: string }) => void;
  onMeshJoin?: (payload: { targetGuestId: string; subscriberId: string }) => void;
  onMeshOffer?: (payload: {
    targetId: string;
    guestId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  onMeshAnswer?: (payload: {
    targetGuestId: string;
    fromId: string;
    sdp: RTCSessionDescriptionInit;
  }) => void;
  onMeshIce?: (payload: {
    targetId: string;
    fromId: string;
    guestId: string;
    candidate: RTCIceCandidateInit;
  }) => void;
  onLiveMusicSync?: (payload: { music: LiveMusicState | null }) => void;
  onScreenShareState?: (payload: { active: boolean; screenTrackId?: string | null }) => void;
}

export function joinLiveRoomChannel(
  roomId: string,
  presencePayload: LiveViewerPresence,
  handlers: LiveRoomHandlers
) {
  const channelName = `reka:live-room:${roomId}`;
  let channel: RealtimeChannel | null = null;
  let closed = false;
  let generation = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;

  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const removeStaleRoomChannels = async () => {
    const stale = supabase
      .getChannels()
      .filter(
        (ch) => ch.topic === channelName || ch.topic === `realtime:${channelName}`
      );
    for (const ch of stale) {
      try {
        await ch.untrack();
      } catch {
        // ignore
      }
      try {
        await supabase.removeChannel(ch);
      } catch {
        // ignore
      }
    }
  };

  const connect = async () => {
    if (closed) return;
    const gen = ++generation;
    clearReconnect();

    if (channel) {
      const old = channel;
      channel = null;
      try {
        await old.untrack();
      } catch {
        // ignore
      }
      try {
        await supabase.removeChannel(old);
      } catch {
        // ignore
      }
    }

    await removeStaleRoomChannels();
    if (closed || gen !== generation) return;

    const emitPresence = () => {
      if (closed || gen !== generation || channel !== ch) return;
      try {
        const raw = ch.presenceState() as Record<string, Array<Record<string, unknown>>>;
        const list: LiveViewerPresence[] = [];
        for (const entries of Object.values(raw)) {
          const first = entries[0];
          if (first && typeof first.userId === 'string') {
            list.push(first as unknown as LiveViewerPresence);
          }
        }
        handlers.onPresenceChange?.(list);
      } catch {
        // ignore
      }
    };

    const ch: RealtimeChannel = supabase
      .channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: presencePayload.userId },
        },
      })
      .on('presence', { event: 'sync' }, emitPresence)
      .on('presence', { event: 'join' }, emitPresence)
      .on('presence', { event: 'leave' }, emitPresence)
      .on('broadcast', { event: 'meta_update' }, ({ payload }) => {
        if (payload) handlers.onMetaUpdate?.(payload as LiveStreamMeta);
      })
      .on('broadcast', { event: 'request_meta' }, ({ payload }) => {
        if (payload) handlers.onRequestMeta?.(payload as { viewerId: string });
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        if (payload) handlers.onComment?.(payload as LiveCommentItem);
      })
      .on('broadcast', { event: 'like' }, ({ payload }) => {
        if (payload) handlers.onLike?.(payload as { userId: string; count: number });
      })
      .on('broadcast', { event: 'gift' }, ({ payload }) => {
        if (payload) {
          handlers.onGift?.(
            payload as {
              userId: string;
              username: string;
              displayName: string;
              avatarUrl: string | null;
              gift: LiveGiftDef;
            }
          );
        }
      })
      .on('broadcast', { event: 'poll_vote' }, ({ payload }) => {
        if (payload) {
          handlers.onPollVote?.(
            payload as { pollId: string; optionId: string; userId: string }
          );
        }
      })
      .on('broadcast', { event: 'end_stream' }, () => {
        handlers.onStreamEnded?.();
      })
      .on('broadcast', { event: 'webrtc_join' }, ({ payload }) => {
        if (payload) handlers.onWebRtcJoin?.(payload as { viewerId: string });
      })
      .on('broadcast', { event: 'webrtc_offer' }, ({ payload }) => {
        if (payload) {
          handlers.onWebRtcOffer?.(
            payload as { targetId: string; hostId: string; sdp: RTCSessionDescriptionInit }
          );
        }
      })
      .on('broadcast', { event: 'webrtc_answer' }, ({ payload }) => {
        if (payload) {
          handlers.onWebRtcAnswer?.(
            payload as { fromId: string; sdp: RTCSessionDescriptionInit }
          );
        }
      })
      .on('broadcast', { event: 'webrtc_ice' }, ({ payload }) => {
        if (payload) {
          handlers.onWebRtcIce?.(
            payload as { targetId: string; fromId: string; candidate: RTCIceCandidateInit }
          );
        }
      })
      .on('broadcast', { event: 'guest_request' }, ({ payload }) => {
        if (payload) handlers.onGuestRequest?.(payload as LiveGuestRequest);
      })
      .on('broadcast', { event: 'guest_invite' }, ({ payload }) => {
        if (payload) {
          handlers.onGuestInvite?.(
            payload as { targetId: string; hostId: string; hostUsername: string }
          );
        }
      })
      .on('broadcast', { event: 'guest_accept' }, ({ payload }) => {
        if (payload) handlers.onGuestAccept?.(payload as LiveGuestSlot);
      })
      .on('broadcast', { event: 'guest_decline' }, ({ payload }) => {
        if (payload) handlers.onGuestDecline?.(payload as { targetId: string; userId: string });
      })
      .on('broadcast', { event: 'guest_remove' }, ({ payload }) => {
        if (payload) handlers.onGuestRemove?.(payload as { targetId: string });
      })
      .on('broadcast', { event: 'guest_mute' }, ({ payload }) => {
        if (payload) handlers.onGuestMute?.(payload as { targetId: string; muted: boolean });
      })
      .on('broadcast', { event: 'guest_leave' }, ({ payload }) => {
        if (payload) handlers.onGuestLeave?.(payload as { userId: string });
      })
      .on('broadcast', { event: 'webrtc_mesh_ready' }, ({ payload }) => {
        if (payload) handlers.onMeshReady?.(payload as { guestId: string });
      })
      .on('broadcast', { event: 'webrtc_mesh_join' }, ({ payload }) => {
        if (payload) {
          handlers.onMeshJoin?.(payload as { targetGuestId: string; subscriberId: string });
        }
      })
      .on('broadcast', { event: 'webrtc_mesh_offer' }, ({ payload }) => {
        if (payload) {
          handlers.onMeshOffer?.(
            payload as { targetId: string; guestId: string; sdp: RTCSessionDescriptionInit }
          );
        }
      })
      .on('broadcast', { event: 'webrtc_mesh_answer' }, ({ payload }) => {
        if (payload) {
          handlers.onMeshAnswer?.(
            payload as { targetGuestId: string; fromId: string; sdp: RTCSessionDescriptionInit }
          );
        }
      })
      .on('broadcast', { event: 'webrtc_mesh_ice' }, ({ payload }) => {
        if (payload) {
          handlers.onMeshIce?.(
            payload as {
              targetId: string;
              fromId: string;
              guestId: string;
              candidate: RTCIceCandidateInit;
            }
          );
        }
      })
      .on('broadcast', { event: 'live_music_sync' }, ({ payload }) => {
        if (payload) handlers.onLiveMusicSync?.(payload as { music: LiveMusicState | null });
      })
      .on('broadcast', { event: 'screen_share_state' }, ({ payload }) => {
        if (payload) {
          handlers.onScreenShareState?.(
            payload as { active: boolean; screenTrackId?: string | null }
          );
        }
      });

    channel = ch;

    ch.subscribe(async (status) => {
      if (closed || gen !== generation || channel !== ch) return;

      if (status === 'SUBSCRIBED') {
        reconnectAttempt = 0;
        try {
          await ch.track(presencePayload as unknown as Record<string, unknown>);
        } catch {
          // ignore
        }
        if (presencePayload.role === 'viewer') {
          void ch.send({
            type: 'broadcast',
            event: 'request_meta',
            payload: { viewerId: presencePayload.userId },
          });
          void ch.send({
            type: 'broadcast',
            event: 'webrtc_join',
            payload: { viewerId: presencePayload.userId },
          });
        }
        return;
      }

      if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (!closed && reconnectTimer === null) {
          const delayMs = Math.min(8000, 1000 * Math.pow(2, reconnectAttempt));
          reconnectAttempt += 1;
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            void connect();
          }, delayMs);
        }
      }
    });
  };

  void connect();

  return {
    send(event: string, payload: Record<string, unknown>) {
      if (!channel || closed) return Promise.resolve('error' as const);
      return channel.send({ type: 'broadcast', event, payload });
    },
    async leave() {
      if (closed) return;
      closed = true;
      generation += 1;
      clearReconnect();
      const active = channel;
      channel = null;
      if (active) {
        try {
          await active.untrack();
        } catch {
          // ignore
        }
        try {
          await supabase.removeChannel(active);
        } catch {
          // ignore
        }
      }
    },
  };
}
