import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

export interface TypingBroadcastPayload {
  userId: string;
  username: string;
  kind: 'typing' | 'recording';
  active: boolean;
  sentAt: number;
}

export interface CallSignalPayload {
  callId: string;
  conversationId: string;
  fromUserId: string;
  fromDisplayName: string;
  fromUsername: string;
  fromAvatarUrl?: string | null;
  toUserId: string;
  callType: 'audio' | 'video';
  isGroup?: boolean;
  groupTitle?: string;
  participantIds?: string[];
  signalType: 'invite' | 'offer' | 'answer' | 'ice' | 'decline' | 'end' | 'busy' | 'accept';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

let channelInstanceSeq = 0;
function nextChannelUid(prefix: string): string {
  channelInstanceSeq += 1;
  return `${prefix}:${channelInstanceSeq}:${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Tek aktif ses oynatıcı koordinatörü:
 * Bir sesli mesaj veya müzik ön izlemesi başladığında diğerini durdurur.
 */
type StopAudioCb = () => void;
const audioListeners = new Map<string, StopAudioCb>();

export function registerAudioPlayer(id: string, onForceStop: StopAudioCb): () => void {
  audioListeners.set(id, onForceStop);
  return () => {
    audioListeners.delete(id);
    // Bileşen ekrandan ayrılıp unmount olduğunda çalan şarkı/sesi otomatik durdur
    try {
      onForceStop();
    } catch {
      // ignore
    }
  };
}

export function notifyAudioStarted(activeId: string): void {
  for (const [id, stopFn] of audioListeners.entries()) {
    if (id !== activeId) {
      try {
        stopFn();
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Uygulama içindeki tüm kayıtlı şarkı / ses oynatıcılarını anında durdurur
 * (sayfa/sekme değişiminde, profilden veya medyadan çıkıldığında, uygulama arka plana alındığında).
 */
export function stopAllAudioPlayers(): void {
  for (const stopFn of audioListeners.values()) {
    try {
      stopFn();
    } catch {
      // ignore
    }
  }
  if (typeof document !== 'undefined') {
    document.querySelectorAll('audio').forEach((el) => {
      // Beraber Dinle (Shared Listening) oturum sesi sayfa geçişlerinde kesilmez
      if (el.getAttribute('data-reka-shared-audio') === '1') return;
      try {
        el.pause();
      } catch {
        // ignore
      }
    });
  }
}

/**
 * Bir sohbetin canlı veritabanı güncellemelerine ve yazıyor / ses kaydediyor broadcast'lerine abone olur.
 * ÖNEMLİ: postgres_changes kanalı her abonelikte benzersiz topic kullanır; böylece React StrictMode
 * veya hızlı sayfa geçişlerinde Supabase'in "cannot add postgres_changes after subscribe" hatası asla oluşmaz.
 */
export function subscribeToConversationRealtime(params: {
  conversationId: string;
  onMessagesChange: (eventType?: string, newRow?: Record<string, unknown>) => void;
  onReactionsChange: () => void;
  onReceiptsChange: () => void;
  onPinsChange: () => void;
  onLocationsChange: () => void;
  onConversationChange?: () => void;
  onTypingBroadcast: (payload: TypingBroadcastPayload) => void;
  onStatusChange?: (status: string) => void;
}): {
  sendTyping: (payload: TypingBroadcastPayload) => void;
  unsubscribe: () => void;
} {
  // 1) Veritabanı değişiklikleri için benzersiz isimli kanal
  const dbChannel: RealtimeChannel = supabase.channel(
    nextChannelUid(`pg-room:${params.conversationId}`)
  );

  let msgDebounce: ReturnType<typeof setTimeout> | null = null;
  let reactDebounce: ReturnType<typeof setTimeout> | null = null;
  let receiptDebounce: ReturnType<typeof setTimeout> | null = null;

  dbChannel
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${params.conversationId}`,
      },
      (payload) => {
        if (payload.eventType === 'INSERT' && payload.new) {
          // Yeni mesajı anında yansıt (sıfır gecikme)
          params.onMessagesChange('INSERT', payload.new as Record<string, unknown>);
          return;
        }
        if (msgDebounce) clearTimeout(msgDebounce);
        msgDebounce = setTimeout(() => {
          params.onMessagesChange(payload.eventType);
        }, 180);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'message_reactions',
      },
      () => {
        if (reactDebounce) clearTimeout(reactDebounce);
        reactDebounce = setTimeout(() => params.onReactionsChange(), 220);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'message_receipts',
      },
      () => {
        if (receiptDebounce) clearTimeout(receiptDebounce);
        receiptDebounce = setTimeout(() => params.onReceiptsChange(), 450);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversation_pins',
        filter: `conversation_id=eq.${params.conversationId}`,
      },
      () => params.onPinsChange()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'location_shares',
        filter: `conversation_id=eq.${params.conversationId}`,
      },
      () => params.onLocationsChange()
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'conversations',
        filter: `id=eq.${params.conversationId}`,
      },
      () => params.onConversationChange?.()
    )
    .subscribe((status) => {
      params.onStatusChange?.(status);
    });

  // 2) Yazıyor / ses kaydediyor için paylaşılan hafif broadcast kanalı (postgres_changes içermez)
  const typingTopic = `reka-typing:${params.conversationId}`;
  const typingChannel: RealtimeChannel = supabase.channel(typingTopic, {
    config: { broadcast: { self: false } },
  });

  try {
    typingChannel.on('broadcast', { event: 'typing_state' }, ({ payload }) => {
      if (payload) {
        params.onTypingBroadcast(payload as TypingBroadcastPayload);
      }
    });
    if (typingChannel.state !== 'joined' && typingChannel.state !== 'joining') {
      typingChannel.subscribe();
    }
  } catch {
    // Broadcast kanalı ikincil özelliktir, sohbeti asla çökertmez
  }

  return {
    sendTyping: (payload) => {
      try {
        void typingChannel.send({
          type: 'broadcast',
          event: 'typing_state',
          payload,
        });
      } catch {
        // ignore
      }
    },
    unsubscribe: () => {
      if (msgDebounce) clearTimeout(msgDebounce);
      if (reactDebounce) clearTimeout(reactDebounce);
      if (receiptDebounce) clearTimeout(receiptDebounce);
      void supabase.removeChannel(dbChannel);
      void supabase.removeChannel(typingChannel);
    },
  };
}

/**
 * Gelen kutusu için sohbet ve istek değişikliklerini dinler.
 * Her çağrı benzersiz kanal adı kullanır; böylece MessagingContext ve MessagesInboxScreen
 * aynı anda abone olduğunda Supabase Realtime çakışması ve beyaz ekran hatası oluşmaz.
 */
export function subscribeToInboxRealtime(
  userId: string,
  onChange: () => void
): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerDebounced = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onChange();
    }, 400);
  };

  const channel = supabase
    .channel(nextChannelUid(`pg-inbox:${userId}`))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'conversations' },
      triggerDebounced
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversation_members',
        filter: `user_id=eq.${userId}`,
      },
      triggerDebounced
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'message_requests' },
      triggerDebounced
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      triggerDebounced
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notes' },
      triggerDebounced
    )
    .subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    void supabase.removeChannel(channel);
  };
}

/**
 * Kullanıcıya gelen WebRTC arama sinyallerini (her ekrandan) dinler ve gönderir.
 * Broadcast'e ek olarak public.call_sessions tablosu üzerinden de yedek çağrı bildirimlerini dinler.
 */
export function subscribeToUserCallChannel(
  userId: string,
  onSignal: (signal: CallSignalPayload) => void
): () => void {
  const signalChannel = supabase.channel(`reka-call-signal:${userId}`, {
    config: { broadcast: { self: false } },
  });

  try {
    signalChannel.on('broadcast', { event: 'call_signal' }, ({ payload }) => {
      if (payload) {
        onSignal(payload as CallSignalPayload);
      }
    });
    if (signalChannel.state !== 'joined' && signalChannel.state !== 'joining') {
      signalChannel.subscribe();
    }
  } catch {
    // ignore
  }

  // Yedek veritabanı dinleyicisi: Broadcast kaçırılsa bile gelen arama çalsın / sonlansın
  const dbCallChannel = supabase
    .channel(nextChannelUid(`pg-calls:${userId}`))
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'call_sessions',
        filter: `callee_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (!row || row.status !== 'ringing') return;
        const callId = String(row.id || '');
        const conversationId = String(row.conversation_id || '');
        const callerId = String(row.caller_id || '');
        const callType = row.call_type === 'video' ? 'video' : 'audio';
        if (!callId || !callerId) return;

        void supabase
          .from('profiles')
          .select('display_name, username, avatar_url')
          .eq('id', callerId)
          .maybeSingle()
          .then(({ data: p }) => {
            onSignal({
              callId,
              conversationId,
              fromUserId: callerId,
              fromDisplayName: (p?.display_name as string) || 'Reka Kullanıcısı',
              fromUsername: (p?.username as string) || 'reka',
              fromAvatarUrl: (p?.avatar_url as string | null) ?? null,
              toUserId: userId,
              callType,
              signalType: 'invite',
            });
          });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'call_sessions',
        filter: `callee_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (!row) return;
        const st = String(row.status || '');
        if (['ended', 'declined', 'missed', 'busy', 'cancelled'].includes(st)) {
          onSignal({
            callId: String(row.id || ''),
            conversationId: String(row.conversation_id || ''),
            fromUserId: String(row.caller_id || ''),
            fromDisplayName: '',
            fromUsername: '',
            toUserId: userId,
            callType: row.call_type === 'video' ? 'video' : 'audio',
            signalType: st === 'declined' ? 'decline' : st === 'busy' ? 'busy' : 'end',
          });
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'call_sessions',
        filter: `caller_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (!row) return;
        const st = String(row.status || '');
        if (['ended', 'declined', 'missed', 'busy', 'cancelled'].includes(st)) {
          onSignal({
            callId: String(row.id || ''),
            conversationId: String(row.conversation_id || ''),
            fromUserId: String(row.callee_id || ''),
            fromDisplayName: '',
            fromUsername: '',
            toUserId: userId,
            callType: row.call_type === 'video' ? 'video' : 'audio',
            signalType: st === 'declined' ? 'decline' : st === 'busy' ? 'busy' : 'end',
          });
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(signalChannel);
    void supabase.removeChannel(dbCallChannel);
  };
}

// Karşı kullanıcıya giden sinyaller (offer / answer / 15+ ICE adayı) için kalıcı önbellekli kanal
const outboundCallChannels = new Map<
  string,
  { channel: RealtimeChannel; ready: Promise<void> }
>();

function getOrCreateOutboundCallChannel(targetUserId: string): {
  channel: RealtimeChannel;
  ready: Promise<void>;
} {
  const existing = outboundCallChannels.get(targetUserId);
  if (existing && existing.channel.state !== 'closed' && existing.channel.state !== 'errored') {
    return existing;
  }

  const channel = supabase.channel(`reka-call-signal:${targetUserId}`, {
    config: { broadcast: { self: false } },
  });

  const ready = new Promise<void>((resolve) => {
    if (channel.state === 'joined') {
      resolve();
      return;
    }
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const timer = setTimeout(done, 2500);
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timer);
        done();
      }
    });
  });

  const entry = { channel, ready };
  outboundCallChannels.set(targetUserId, entry);
  return entry;
}

export function releaseOutboundCallChannel(targetUserId: string): void {
  const existing = outboundCallChannels.get(targetUserId);
  if (existing) {
    outboundCallChannels.delete(targetUserId);
    void supabase.removeChannel(existing.channel);
  }
}

export async function sendCallSignalToUser(
  targetUserId: string,
  payload: CallSignalPayload
): Promise<void> {
  const entry = getOrCreateOutboundCallChannel(targetUserId);
  await entry.ready;
  await entry.channel
    .send({
      type: 'broadcast',
      event: 'call_signal',
      payload,
    })
    .catch(() => {});
}
