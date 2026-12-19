import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthContext';
import type { CallSessionItem, ChatThemeId, UserMessageSettings } from '../types/messaging';
import {
  clearMessagingMemoryCache,
  createCallSession,
  fetchInboxConversations,
  fetchUserMessageSettings,
  flushOfflineChatQueue,
  heartbeatPresence,
  readLocalConversationTheme,
  sendChatMessage,
  updateCallSessionStatus,
} from '../services/messagingService';
import { flushDueScheduledMessages } from '../services/scheduledMessages';
import {
  fetchAllRichNotifications,
  flushOfflineNotificationOps,
  subscribeToNotificationsRealtime,
} from '../services/notificationsService';
import type { ConversationSummary } from '../types/messaging';
import {
  releaseOutboundCallChannel,
  sendCallSignalToUser,
  subscribeToInboxRealtime,
  subscribeToUserCallChannel,
  type CallSignalPayload,
} from '../services/messagingRealtime';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { isSupabaseConfigured } from '../services/supabaseClient';

export interface ActiveCallState {
  callId: string;
  conversationId: string;
  direction: 'outgoing' | 'incoming';
  callType: 'audio' | 'video';
  isGroup?: boolean;
  groupTitle?: string;
  participantIds?: string[];
  status: CallSessionItem['status'];
  peerUserId: string;
  peerDisplayName: string;
  peerUsername: string;
  peerAvatarUrl?: string | null;
  chatThemeId?: ChatThemeId;
  startedAt: number;
  connectedAt?: number;
  pendingOffer?: RTCSessionDescriptionInit;
}

interface MessagingContextValue {
  settings: UserMessageSettings | null;
  unreadTotal: number;
  unreadNotificationCount: number;
  refreshUnread: () => Promise<void>;
  refreshUnreadNotifications: () => Promise<void>;
  setUnreadNotificationCount: (count: number) => void;
  syncUnreadFromList: (list: ConversationSummary[]) => void;
  refreshSettings: () => Promise<void>;
  activeCall: ActiveCallState | null;
  subscribeCallSignals: (listener: (signal: CallSignalPayload) => void) => () => void;
  startCall: (params: {
    conversationId: string;
    peerUserId: string;
    peerDisplayName: string;
    peerUsername: string;
    peerAvatarUrl?: string | null;
    callType: 'audio' | 'video';
    chatThemeId?: ChatThemeId;
  }) => Promise<void>;
  startGroupCall: (params: {
    conversationId: string;
    groupTitle: string;
    memberIds: string[];
    callType: 'audio' | 'video';
    chatThemeId?: ChatThemeId;
  }) => Promise<void>;
  updateActiveCallStatus: (status: CallSessionItem['status'], endReason?: string) => Promise<void>;
  dismissActiveCall: () => void;
  setActiveCallConnected: () => void;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

export function MessagingProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const [settings, setSettings] = useState<UserMessageSettings | null>(null);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const notifBusyRef = useRef(false);

  const activeCallRef = useRef<ActiveCallState | null>(null);
  const profileRef = useRef(profile);
  const unreadBusyRef = useRef(false);
  const signalListenersRef = useRef<Set<(signal: CallSignalPayload) => void>>(new Set());
  const bufferedSignalsRef = useRef<CallSignalPayload[]>([]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    activeCallRef.current = activeCall;
    if (!activeCall) {
      bufferedSignalsRef.current = [];
    }
  }, [activeCall]);

  const subscribeCallSignals = useCallback(
    (listener: (signal: CallSignalPayload) => void) => {
      signalListenersRef.current.add(listener);
      // Dinleyici bağlanmadan önce gelmiş olan offer/ice sinyallerini sırayla teslim et
      if (bufferedSignalsRef.current.length > 0) {
        const queued = bufferedSignalsRef.current.splice(0, bufferedSignalsRef.current.length);
        for (const sig of queued) {
          listener(sig);
        }
      }
      return () => {
        signalListenersRef.current.delete(listener);
      };
    },
    []
  );

  const refreshSettings = useCallback(async () => {
    if (!user?.id || !isSupabaseConfigured) {
      setSettings(null);
      return;
    }
    const s = await fetchUserMessageSettings(user.id).catch(() => null);
    setSettings(s);
  }, [user?.id]);

  const refreshUnread = useCallback(async () => {
    if (!user?.id || !isSupabaseConfigured) {
      setUnreadTotal(0);
      return;
    }
    if (unreadBusyRef.current) return;
    unreadBusyRef.current = true;
    try {
      const list = await fetchInboxConversations(user.id);
      const count = list
        .filter(
          (c) =>
            !c.myMember.is_archived &&
            (!c.request || c.request.status === 'accepted' || c.request.requester_id === user.id)
        )
        .reduce((acc, c) => acc + (c.unreadCount > 0 ? 1 : 0), 0);
      setUnreadTotal(count);
    } catch {
      // Migration 007 henüz uygulanmadıysa sessizce 0 bırak
      setUnreadTotal(0);
    } finally {
      unreadBusyRef.current = false;
    }
  }, [user?.id]);

  const syncUnreadFromList = useCallback(
    (list: ConversationSummary[]) => {
      if (!user?.id) {
        setUnreadTotal(0);
        return;
      }
      const count = list
        .filter(
          (c) =>
            !c.myMember.is_archived &&
            (!c.request || c.request.status === 'accepted' || c.request.requester_id === user.id)
        )
        .reduce((acc, c) => acc + (c.unreadCount > 0 ? 1 : 0), 0);
      setUnreadTotal(count);
    },
    [user?.id]
  );

  // Hesap değiştiğinde eski duruma ait her şeyi sıfırla
  useEffect(() => {
    clearMessagingMemoryCache();
    setActiveCall(null);
    bufferedSignalsRef.current = [];
    setUnreadTotal(0);
    setSettings(null);
  }, [user?.id]);

  // Planlanmış mesajların zamanı geldiğinde otomatik gönderilmesi
  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured) return;
    const uid = user.id;
    void flushDueScheduledMessages(uid);
    const timer = window.setInterval(() => {
      void flushDueScheduledMessages(uid);
    }, 5000);
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void flushDueScheduledMessages(uid);
      }
    };
    const onNetOnline = () => {
      void flushDueScheduledMessages(uid);
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onNetOnline);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onNetOnline);
    };
  }, [user?.id]);

  const refreshUnreadNotifications = useCallback(async () => {
    if (!user?.id || !isSupabaseConfigured || notifBusyRef.current) return;
    notifBusyRef.current = true;
    try {
      const res = await fetchAllRichNotifications(user.id);
      setUnreadNotificationCount(res.unreadCount);
    } catch {
      // ignore offline
    } finally {
      notifBusyRef.current = false;
    }
  }, [user?.id]);

  // Ön plan aktiflik (presence) sinyali + çevrimdışı kuyruk senkronizasyonu
  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured) return;

    const uid = user.id;

    // Aktif ekranın ilk veri yüklemesine ağ önceliği vermek için ikincil arka plan eşitlemesini 250ms ertele
    const bootTimer = window.setTimeout(() => {
      void refreshSettings();
      void refreshUnread();
      void refreshUnreadNotifications();
      void flushOfflineChatQueue(uid);
      void flushOfflineNotificationOps(uid);
    }, 250);

    const sendHeartbeat = (fg: boolean) => {
      void heartbeatPresence(uid, fg).catch(() => {});
    };

    if (document.visibilityState === 'visible') {
      sendHeartbeat(true);
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        sendHeartbeat(true);
      }
    }, 35_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(true);
        void flushOfflineChatQueue(uid);
        void flushOfflineNotificationOps(uid);
        void refreshUnread();
        void refreshUnreadNotifications();
      } else {
        sendHeartbeat(false);
      }
    };

    const onOnline = () => {
      sendHeartbeat(document.visibilityState === 'visible');
      void flushOfflineChatQueue(uid).then((sent) => {
        if (sent > 0) void refreshUnread();
      });
      void flushOfflineNotificationOps(uid).then(() => {
        void refreshUnreadNotifications();
      });
    };

    const onPageHide = () => {
      sendHeartbeat(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);

    const unsubInbox = subscribeToInboxRealtime(uid, () => {
      void refreshUnread();
    });

    let notifDebounce: number | null = null;
    const unsubNotifs = subscribeToNotificationsRealtime(uid, () => {
      if (notifDebounce) window.clearTimeout(notifDebounce);
      notifDebounce = window.setTimeout(() => {
        void refreshUnreadNotifications();
      }, 450);
    });

    const unsubCalls = subscribeToUserCallChannel(uid, (signal) => {
      if (signal.signalType === 'invite') {
        // Aynı çağrı hem broadcast hem DB'den gelirse çift tetikleme
        if (activeCallRef.current?.callId === signal.callId) {
          return;
        }
        // Zaten başka bir aramadaysak meşgul sinyali gönder
        if (activeCallRef.current && activeCallRef.current.callId !== signal.callId) {
          void sendCallSignalToUser(signal.fromUserId, {
            callId: signal.callId,
            conversationId: signal.conversationId,
            fromUserId: uid,
            fromDisplayName: profileRef.current?.display_name || 'Reka',
            fromUsername: profileRef.current?.username || 'kullanici',
            toUserId: signal.fromUserId,
            callType: signal.callType,
            signalType: 'busy',
          });
          return;
        }
        setActiveCall({
          callId: signal.callId,
          conversationId: signal.conversationId,
          direction: 'incoming',
          callType: signal.callType,
          isGroup: Boolean(signal.isGroup),
          groupTitle: signal.groupTitle,
          participantIds: signal.participantIds,
          status: 'ringing',
          peerUserId: signal.fromUserId,
          peerDisplayName: signal.isGroup
            ? signal.groupTitle || signal.fromDisplayName
            : signal.fromDisplayName,
          peerUsername: signal.fromUsername,
          peerAvatarUrl: signal.fromAvatarUrl,
          chatThemeId: readLocalConversationTheme(signal.conversationId) || undefined,
          startedAt: Date.now(),
        });
        return;
      }

      if (
        signal.signalType === 'decline' ||
        signal.signalType === 'end' ||
        signal.signalType === 'busy'
      ) {
        // Grup aramasında tek bir kişi ayrılırsa tüm aramayı kapatma; CallOverlayModal'a ilet
        if (activeCallRef.current?.isGroup && signal.signalType === 'end') {
          if (signalListenersRef.current.size > 0) {
            for (const listener of signalListenersRef.current) listener(signal);
          }
          return;
        }
        const mappedStatus: CallSessionItem['status'] =
          signal.signalType === 'decline'
            ? 'declined'
            : signal.signalType === 'busy'
              ? 'busy'
              : 'ended';
        setActiveCall((prev) =>
          prev && prev.callId === signal.callId ? { ...prev, status: mappedStatus } : prev
        );
        return;
      }

      if (signal.signalType === 'offer') {
        setActiveCall((prev) =>
          prev && prev.callId === signal.callId
            ? { ...prev, pendingOffer: signal.sdp, status: 'connecting' }
            : prev
        );
      }

      // accept / offer / answer / ice sinyallerinin TEK BİR TANESİNİ BİLE kaybetmeden ilet!
      if (signalListenersRef.current.size > 0) {
        for (const listener of signalListenersRef.current) {
          listener(signal);
        }
      } else {
        bufferedSignalsRef.current.push(signal);
      }
    });

    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      sendHeartbeat(false);
      if (notifDebounce) window.clearTimeout(notifDebounce);
      unsubInbox();
      unsubNotifs();
      unsubCalls();
    };
  }, [
    user?.id,
    refreshSettings,
    refreshUnread,
    refreshUnreadNotifications,
  ]);

  const startCall = useCallback(
    async (params: {
      conversationId: string;
      peerUserId: string;
      peerDisplayName: string;
      peerUsername: string;
      peerAvatarUrl?: string | null;
      callType: 'audio' | 'video';
      chatThemeId?: ChatThemeId;
    }) => {
      if (!user?.id || !profile) return;
      const session = await createCallSession({
        conversationId: params.conversationId,
        callerId: user.id,
        calleeId: params.peerUserId,
        callType: params.callType,
      });

      const nextCall: ActiveCallState = {
        callId: session.id,
        conversationId: params.conversationId,
        direction: 'outgoing',
        callType: params.callType,
        status: 'ringing',
        peerUserId: params.peerUserId,
        peerDisplayName: params.peerDisplayName,
        peerUsername: params.peerUsername,
        peerAvatarUrl: params.peerAvatarUrl,
        chatThemeId: params.chatThemeId || readLocalConversationTheme(params.conversationId) || undefined,
        startedAt: Date.now(),
      };
      setActiveCall(nextCall);

      await sendCallSignalToUser(params.peerUserId, {
        callId: session.id,
        conversationId: params.conversationId,
        fromUserId: user.id,
        fromDisplayName: profile.display_name,
        fromUsername: profile.username,
        fromAvatarUrl: resolveAvatarUrl(profile),
        toUserId: params.peerUserId,
        callType: params.callType,
        signalType: 'invite',
      });
    },
    [user?.id, profile]
  );

  const startGroupCall = useCallback(
    async (params: {
      conversationId: string;
      groupTitle: string;
      memberIds: string[];
      callType: 'audio' | 'video';
      chatThemeId?: ChatThemeId;
    }) => {
      if (!user?.id || !profile) return;
      const targets = Array.from(new Set(params.memberIds.filter((id) => id && id !== user.id)));
      if (targets.length === 0) return;

      const callId = `grp-${params.conversationId.slice(0, 8)}-${Date.now()}`;
      const allParticipants = [user.id, ...targets];

      setActiveCall({
        callId,
        conversationId: params.conversationId,
        direction: 'outgoing',
        callType: params.callType,
        isGroup: true,
        groupTitle: params.groupTitle || 'Grup Sohbeti',
        participantIds: allParticipants,
        status: 'ringing',
        peerUserId: targets[0],
        peerDisplayName: params.groupTitle || 'Grup Sohbeti',
        peerUsername: `${allParticipants.length} üye`,
        chatThemeId: params.chatThemeId || readLocalConversationTheme(params.conversationId) || undefined,
        startedAt: Date.now(),
      });

      await Promise.allSettled(
        targets.map((targetId) =>
          sendCallSignalToUser(targetId, {
            callId,
            conversationId: params.conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            fromAvatarUrl: resolveAvatarUrl(profile),
            toUserId: targetId,
            callType: params.callType,
            isGroup: true,
            groupTitle: params.groupTitle || 'Grup Sohbeti',
            participantIds: allParticipants,
            signalType: 'invite',
          })
        )
      );
    },
    [user?.id, profile]
  );

  const updateActiveCallStatus = useCallback(
    async (status: CallSessionItem['status'], endReason?: string) => {
      const curr = activeCallRef.current;
      if (!curr || !user?.id) return;
      if (!curr.isGroup) {
        await updateCallSessionStatus(curr.callId, status, endReason).catch(() => {});
      }

      if (['ended', 'declined', 'missed', 'busy', 'cancelled'].includes(status)) {
        const durationSec = curr.connectedAt
          ? Math.max(1, Math.round((Date.now() - curr.connectedAt) / 1000))
          : 0;
        const callLabel = curr.callType === 'video' ? 'Görüntülü arama' : 'Sesli arama';
        const summaryBody =
          status === 'declined'
            ? `${callLabel} reddedildi`
            : status === 'missed'
              ? `Cevapsız ${callLabel.toLowerCase()}`
              : status === 'busy'
                ? `${callLabel} (Meşgul)`
                : durationSec > 0
                  ? `${callLabel} · ${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`
                  : `${callLabel} sonlandı`;

        // Arama özeti mesajını yalnızca başlatan (veya reddeden) tek taraflı yazar
        if (curr.direction === 'outgoing' || status === 'declined') {
          await sendChatMessage({
            conversationId: curr.conversationId,
            senderId: user.id,
            messageType: 'call',
            body: summaryBody,
            metadata: {
              call_id: curr.callId,
              call_type: curr.callType,
              status,
              duration_sec: durationSec,
            },
          }).catch(() => {});
        }
      }

      setActiveCall((prev) => (prev && prev.callId === curr.callId ? { ...prev, status } : prev));
    },
    [user?.id]
  );

  const setActiveCallConnected = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, status: 'active', connectedAt: prev.connectedAt || Date.now() } : prev
    );
  }, []);

  const dismissActiveCall = useCallback(() => {
    const curr = activeCallRef.current;
    if (curr?.participantIds && curr.participantIds.length > 0) {
      curr.participantIds.forEach((pid) => releaseOutboundCallChannel(pid));
    } else if (curr?.peerUserId) {
      releaseOutboundCallChannel(curr.peerUserId);
    }
    bufferedSignalsRef.current = [];
    setActiveCall(null);
  }, []);

  const contextValue = useMemo<MessagingContextValue>(
    () => ({
      settings,
      unreadTotal,
      unreadNotificationCount,
      refreshUnread,
      refreshUnreadNotifications,
      setUnreadNotificationCount,
      syncUnreadFromList,
      refreshSettings,
      activeCall,
      subscribeCallSignals,
      startCall,
      startGroupCall,
      updateActiveCallStatus,
      dismissActiveCall,
      setActiveCallConnected,
    }),
    [
      settings,
      unreadTotal,
      unreadNotificationCount,
      refreshUnread,
      refreshUnreadNotifications,
      syncUnreadFromList,
      refreshSettings,
      activeCall,
      subscribeCallSignals,
      startCall,
      startGroupCall,
      updateActiveCallStatus,
      dismissActiveCall,
      setActiveCallConnected,
    ]
  );

  return (
    <MessagingContext.Provider value={contextValue}>
      {children}
    </MessagingContext.Provider>
  );
}

export function useMessaging(): MessagingContextValue {
  const ctx = useContext(MessagingContext);
  if (!ctx) {
    throw new Error('useMessaging must be used inside MessagingProvider');
  }
  return ctx;
}
