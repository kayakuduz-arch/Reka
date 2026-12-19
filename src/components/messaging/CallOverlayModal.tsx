import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Bluetooth,
  Maximize2,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Music2,
  Phone,
  PhoneOff,
  RefreshCw,
  Users,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useMessaging } from '../../context/MessagingContext';
import { useSharedListening } from '../../context/SharedListeningContext';
import { CHAT_THEMES, getWebRtcIceConfig } from '../../services/messagingAdapters';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import { LiveCallVoiceEngine } from '../../services/liveCallVoiceFx';
import { getVoiceEffect, type VoiceEffectDef } from '../../services/voiceEffects';
import { readLocalConversationTheme } from '../../services/messagingService';
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient';
import type { ChatThemeId } from '../../types/messaging';
import { sendCallSignalToUser, type CallSignalPayload } from '../../services/messagingRealtime';
import {
  acquireRobustAvStream,
  applyNativeAudioRoute,
  getMediaDevicePrefs,
  resetNativeAudioRouting,
  startNativeCallForegroundService,
  stopNativeCallForegroundService,
  type AudioRouteOption,
} from '../../utils/mediaDeviceSettings';
import {
  startUnifiedScreenShare,
  type ActiveScreenShareHandle,
} from '../../utils/nativeScreenShare';
import { RekaAvatar } from '../social/RekaAvatar';
import { SharedMiniPlayerBar } from '../music/SharedMiniPlayerBar';
import { VoiceEffectsSheet } from './VoiceEffectsSheet';

const TRANSPARENT_VIDEO_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface RemotePeerMedia {
  userId: string;
  displayName: string;
  stream: MediaStream;
  hasVideo: boolean;
}

function RemotePeerTile({ peer, compact = false }: { peer: RemotePeerMedia; compact?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const syncPlayback = () => {
      if (videoRef.current) {
        if (videoRef.current.srcObject !== peer.stream) {
          videoRef.current.srcObject = peer.stream;
        }
        videoRef.current.muted = true; // Ses yalnızca audioRef üzerinden tek kanaldan çalınır (yankı/çift ses önlenir)
        void videoRef.current.play().catch(() => {});
      }
      if (audioRef.current) {
        if (audioRef.current.srcObject !== peer.stream) {
          audioRef.current.srcObject = peer.stream;
        }
        audioRef.current.muted = false;
        audioRef.current.volume = 1;
        void audioRef.current.play().catch(() => {});
      }
    };

    syncPlayback();
    peer.stream.addEventListener('addtrack', syncPlayback);
    return () => {
      peer.stream.removeEventListener('addtrack', syncPlayback);
    };
  }, [peer.stream, peer.hasVideo]);

  return (
    <div className="reka-call-peer-tile">
      <audio ref={audioRef} autoPlay playsInline />
      {peer.hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          poster={TRANSPARENT_VIDEO_POSTER}
          className="reka-call-peer-video"
        />
      ) : !compact ? (
        <div className="reka-call-peer-audio-card">
          <RekaAvatar
            displayName={peer.displayName}
            username={peer.displayName}
            size={64}
            disablePhotoPreview
          />
          <strong>{peer.displayName}</strong>
        </div>
      ) : null}
      {peer.hasVideo && !compact && (
        <span className="reka-call-peer-label">{peer.displayName}</span>
      )}
    </div>
  );
}

const ROUTE_CYCLE: AudioRouteOption[] = ['speaker', 'earpiece', 'bluetooth'];

export function CallOverlayModal() {
  const { user, profile } = useAuth();
  const {
    activeCall,
    subscribeCallSignals,
    updateActiveCallStatus,
    dismissActiveCall,
    setActiveCallConnected,
  } = useMessaging();
  const {
    session: sharedMusicSession,
    openMusicPanel,
    attachToConversationIfActive,
  } = useSharedListening();

  const [muted, setMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    () => getMediaDevicePrefs().preferredFacing || 'user'
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioRoute, setAudioRoute] = useState<AudioRouteOption>(
    () => getMediaDevicePrefs().audioRoute || 'auto'
  );
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remotePeers, setRemotePeers] = useState<RemotePeerMedia[]>([]);
  const [resolvedThemeId, setResolvedThemeId] = useState<ChatThemeId>('mecnun_buz');
  const [activeVoiceEffectId, setActiveVoiceEffectId] = useState<string | null>(null);
  const [voiceEffectsOpen, setVoiceEffectsOpen] = useState(false);
  const liveVoiceFxRef = useRef<LiveCallVoiceEngine | null>(null);
  const voiceEffectsOpenRef = useRef(false);
  useEffect(() => {
    voiceEffectsOpenRef.current = voiceEffectsOpen;
  }, [voiceEffectsOpen]);

  useEffect(() => {
    if (!activeCall) {
      setResolvedThemeId('mecnun_buz');
      return;
    }
    const immediate =
      activeCall.chatThemeId ||
      readLocalConversationTheme(activeCall.conversationId) ||
      null;
    if (immediate && CHAT_THEMES[immediate]) {
      setResolvedThemeId(immediate);
      return;
    }
    setResolvedThemeId('mecnun_buz');
    if (!isSupabaseConfigured || !activeCall.conversationId) return;
    let cancelled = false;
    void supabase
      .from('conversations')
      .select('theme')
      .eq('id', activeCall.conversationId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const dbTheme = data?.theme as ChatThemeId | undefined;
        if (dbTheme && CHAT_THEMES[dbTheme]) {
          setResolvedThemeId(dbTheme);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeCall?.callId, activeCall?.conversationId, activeCall?.chatThemeId]);

  // 1-1 aramada hâlihazırda aktif ortak müzik oturumu varsa aynı sessionId ile bağlan
  useEffect(() => {
    if (!activeCall || activeCall.isGroup || !activeCall.conversationId) return;
    void attachToConversationIfActive(
      activeCall.conversationId,
      {
        id: activeCall.peerUserId,
        username: activeCall.peerUsername,
        display_name: activeCall.peerDisplayName,
        avatar_url: activeCall.peerAvatarUrl ?? null,
      },
      resolvedThemeId
    );
  }, [
    activeCall?.callId,
    activeCall?.isGroup,
    activeCall?.conversationId,
    activeCall?.peerUserId,
    activeCall?.peerUsername,
    activeCall?.peerDisplayName,
    activeCall?.peerAvatarUrl,
    resolvedThemeId,
    attachToConversationIfActive,
  ]);

  // Arka planda / PiP küçük pencere durumu ve serbest sürükleme konumu
  const [minimized, setMinimized] = useState(false);
  const [pipMenuOpen, setPipMenuOpen] = useState(false);
  const [pipPos, setPipPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    return { x: Math.max(12, vw - 86), y: 56 };
  });
  const [pipDragging, setPipDragging] = useState(false);
  const pipDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const peerNamesRef = useRef<Map<string, string>>(new Map());
  const pendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenHandleRef = useRef<ActiveScreenShareHandle | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeCallRef = useRef(activeCall);
  const minimizedRef = useRef(minimized);
  const iceConfigRef = useRef(getWebRtcIceConfig());

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    minimizedRef.current = minimized;
  }, [minimized]);

  // Android donanım Geri tuşu: tam ekran aramadayken kapatmak yerine PiP küçült!
  useEffect(() => {
    if (!activeCall || !Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapacitorApp.addListener('backButton', () => {
      if (voiceEffectsOpenRef.current) {
        setVoiceEffectsOpen(false);
        return;
      }
      if (activeCallRef.current && !minimizedRef.current) {
        setMinimized(true);
        setPipMenuOpen(false);
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      void handle?.remove();
    };
  }, [activeCall]);

  const stopScreenShareInternal = useCallback(async () => {
    const handle = screenHandleRef.current;
    screenHandleRef.current = null;
    if (handle) {
      await handle.stop().catch(() => {});
    }
    setScreenSharing(false);
  }, []);

  const cleanupAllPeers = useCallback(() => {
    for (const pc of peersRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    peersRef.current.clear();
    remoteStreamsRef.current.clear();
    peerNamesRef.current.clear();
    pendingIceMapRef.current.clear();
    void stopScreenShareInternal();
    if (liveVoiceFxRef.current) {
      liveVoiceFxRef.current.destroy();
      liveVoiceFxRef.current = null;
    }
    setActiveVoiceEffectId(null);
    setVoiceEffectsOpen(false);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (pipVideoRef.current) pipVideoRef.current.srcObject = null;
    void stopNativeCallForegroundService();
    void resetNativeAudioRouting();
    setHasLocalVideo(false);
    setRemotePeers([]);
    setMinimized(false);
    setPipMenuOpen(false);
    setPipDragging(false);
  }, [stopScreenShareInternal]);

  const ensureLocalMedia = useCallback(
    async (callType: 'audio' | 'video', facing: 'user' | 'environment'): Promise<MediaStream> => {
      if (localStreamRef.current) {
        const hasAudio = localStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live');
        const hasVideo =
          callType !== 'video' ||
          localStreamRef.current.getVideoTracks().some((t) => t.readyState === 'live');
        if (hasAudio && hasVideo) {
          return localStreamRef.current;
        }
      }

      const stream = await acquireRobustAvStream({
        audio: true,
        video: callType === 'video',
        facingMode: facing,
        inCall: true,
      });

      localStreamRef.current = stream;
      const peerTitle = activeCallRef.current?.isGroup
        ? activeCallRef.current.groupTitle || 'Grup Araması'
        : activeCallRef.current?.peerDisplayName || 'Reka Araması';
      void startNativeCallForegroundService(peerTitle, callType);
      if (callType === 'video' && stream.getVideoTracks().length > 0) {
        setHasLocalVideo(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          void localVideoRef.current.play().catch(() => {});
        }
      }
      return stream;
    },
    []
  );

  const ensurePeerForUser = useCallback(
    async (
      callId: string,
      conversationId: string,
      peerUserId: string,
      peerDisplayName: string,
      callType: 'audio' | 'video'
    ): Promise<RTCPeerConnection> => {
      const existing = peersRef.current.get(peerUserId);
      if (existing && existing.signalingState !== 'closed') {
        return existing;
      }
      if (!user?.id || !profile) throw new Error('Oturum bulunamadı.');

      peerNamesRef.current.set(peerUserId, peerDisplayName || 'Katılımcı');
      const stream = await ensureLocalMedia(callType, facingMode);

      const pc = new RTCPeerConnection({ iceServers: iceConfigRef.current.iceServers });
      peersRef.current.set(peerUserId, pc);

      const activeFxAudioTrack = liveVoiceFxRef.current?.getProcessedTrack() || null;
      stream.getTracks().forEach((track) => {
        if (track.kind === 'audio' && activeFxAudioTrack) {
          pc.addTrack(activeFxAudioTrack, stream);
        } else {
          pc.addTrack(track, stream);
        }
      });

      const activeScreenTrack = screenHandleRef.current?.stream.getVideoTracks()[0];
      if (activeScreenTrack) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          void videoSender.replaceTrack(activeScreenTrack);
        } else {
          pc.addTrack(activeScreenTrack, screenHandleRef.current!.stream);
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendCallSignalToUser(peerUserId, {
            callId,
            conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            toUserId: peerUserId,
            callType,
            isGroup: activeCallRef.current?.isGroup,
            groupTitle: activeCallRef.current?.groupTitle,
            signalType: 'ice',
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        let peerStream = remoteStreamsRef.current.get(peerUserId);
        if (!peerStream) {
          peerStream = new MediaStream();
          remoteStreamsRef.current.set(peerUserId, peerStream);
        }
        const sourceTracks =
          ev.streams && ev.streams[0] && ev.streams[0].getTracks().length > 0
            ? ev.streams[0].getTracks()
            : [ev.track];
        for (const tr of sourceTracks) {
          const already = peerStream.getTracks().some((t) => t.id === tr.id);
          if (!already) {
            peerStream.addTrack(tr);
          }
        }
        const activeStream = peerStream;
        const updateRemote = () => {
          const hasVid = activeStream
            .getVideoTracks()
            .some((t) => t.readyState === 'live' && t.enabled);
          setRemotePeers((prev) => {
            const name = peerNamesRef.current.get(peerUserId) || peerDisplayName || 'Katılımcı';
            const exists = prev.some((p) => p.userId === peerUserId);
            if (exists) {
              return prev.map((p) =>
                p.userId === peerUserId
                  ? { ...p, stream: activeStream, hasVideo: hasVid, displayName: name }
                  : p
              );
            }
            return [
              ...prev,
              { userId: peerUserId, displayName: name, stream: activeStream, hasVideo: hasVid },
            ];
          });
        };
        updateRemote();
        ev.track.onended = updateRemote;
        ev.track.onmute = updateRemote;
        ev.track.onunmute = updateRemote;
      };

      const handleConnected = () => {
        setMediaError(null);
        setActiveCallConnected();
        void updateActiveCallStatus('active');
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          handleConnected();
        } else if (pc.iceConnectionState === 'failed' && !activeCallRef.current?.isGroup) {
          setMediaError('Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.');
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          handleConnected();
        } else if (pc.connectionState === 'failed' && !activeCallRef.current?.isGroup) {
          setMediaError('Arama bağlantısı kesildi.');
        }
      };

      return pc;
    },
    [ensureLocalMedia, facingMode, profile, setActiveCallConnected, updateActiveCallStatus, user?.id]
  );

  const activeCallId = activeCall?.callId;
  const activeCallDirection = activeCall?.direction;
  const activeCallType = activeCall?.callType;

  useEffect(() => {
    if (!activeCallId || activeCallDirection !== 'outgoing' || !activeCallType) return;
    let cancelled = false;
    setMediaError(null);
    setMinimized(false);
    setPipMenuOpen(false);
    const defaultFacing = getMediaDevicePrefs().preferredFacing || 'user';
    setFacingMode(defaultFacing);
    void ensureLocalMedia(activeCallType, defaultFacing).catch((err) => {
      if (!cancelled) {
        setMediaError(
          err instanceof Error ? err.message : 'Mikrofon veya kamera başlatılamadı.'
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeCallId, activeCallDirection, activeCallType, ensureLocalMedia]);

  // Video ön izleme akışını (tam ekran + PiP) bağla
  useEffect(() => {
    const targetLocal = screenSharing
      ? screenHandleRef.current?.stream || null
      : localStreamRef.current;

    if (localVideoRef.current && targetLocal && localVideoRef.current.srcObject !== targetLocal) {
      localVideoRef.current.srcObject = targetLocal;
      void localVideoRef.current.play().catch(() => {});
    }

    if (minimized && pipVideoRef.current) {
      const primaryRemoteVid = remotePeers.find((p) => p.hasVideo)?.stream || null;
      const pipStream = primaryRemoteVid || targetLocal;
      if (pipStream && pipVideoRef.current.srcObject !== pipStream) {
        pipVideoRef.current.srcObject = pipStream;
        void pipVideoRef.current.play().catch(() => {});
      }
    }
  }, [hasLocalVideo, screenSharing, activeCallId, remotePeers, minimized]);

  // Giden çalma zaman aşımı (45 sn)
  useEffect(() => {
    if (!activeCall || activeCall.direction !== 'outgoing' || activeCall.status !== 'ringing') {
      return;
    }
    const timer = window.setTimeout(() => {
      if (activeCallRef.current?.status === 'ringing') {
        void updateActiveCallStatus('missed');
      }
    }, 45_000);
    return () => clearTimeout(timer);
  }, [activeCall, updateActiveCallStatus]);

  // Uygulama arka plana alınıp geri dönüldüğünde mikrofon ve ses oynatımını canlı tut
  useEffect(() => {
    if (!activeCall) return;
    const keepAudioAlive = () => {
      const local = localStreamRef.current;
      if (local) {
        local.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
      }
      if (document.visibilityState === 'visible') {
        void applyNativeAudioRoute(audioRoute, true);
      }
    };
    document.addEventListener('visibilitychange', keepAudioAlive);
    return () => document.removeEventListener('visibilitychange', keepAudioAlive);
  }, [activeCall, muted, audioRoute]);

  // Ekran boyutu veya ses/görüntü boyutu değişince sürüklenen PiP konumunu ekran içinde tut
  useEffect(() => {
    if (!minimized) return;
    const clampPos = () => {
      const isVid =
        activeCall?.callType === 'video' ||
        remotePeers.some((p) => p.hasVideo) ||
        screenSharing;
      const bw = isVid ? 104 : 68;
      const bh = isVid ? 142 : 76;
      const maxX = Math.max(8, window.innerWidth - bw - 8);
      const maxY = Math.max(40, window.innerHeight - bh - 18);
      setPipPos((prev) => ({
        x: Math.min(maxX, Math.max(8, prev.x)),
        y: Math.min(maxY, Math.max(40, prev.y)),
      }));
    };
    clampPos();
    window.addEventListener('resize', clampPos);
    return () => window.removeEventListener('resize', clampPos);
  }, [minimized, activeCall?.callType, remotePeers, screenSharing]);

  // Süre sayacı
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setElapsedSec(0);
      return;
    }
    const t = window.setInterval(() => {
      const base = activeCall.connectedAt || Date.now();
      setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [activeCall]);

  // Sonlanan aramayı 2 saniye sonra kapat
  useEffect(() => {
    if (!activeCall) {
      cleanupAllPeers();
      setMediaError(null);
      setMuted(false);
      setCamEnabled(true);
      return;
    }
    if (['ended', 'declined', 'missed', 'busy', 'cancelled'].includes(activeCall.status)) {
      cleanupAllPeers();
      const t = window.setTimeout(() => {
        dismissActiveCall();
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [activeCall, cleanupAllPeers, dismissActiveCall]);

  // Gelen WebRTC sinyalleri
  useEffect(() => {
    if (!user?.id || !profile) return;

    const processSignal = async (sig: CallSignalPayload) => {
      const curr = activeCallRef.current;
      if (!curr || sig.callId !== curr.callId) return;
      const peerId = sig.fromUserId;
      const peerName = sig.fromDisplayName || curr.peerDisplayName;

      try {
        if (sig.signalType === 'end' && curr.isGroup) {
          const pc = peersRef.current.get(peerId);
          if (pc) {
            pc.close();
            peersRef.current.delete(peerId);
          }
          setRemotePeers((prev) => prev.filter((p) => p.userId !== peerId));
          return;
        }

        if (sig.signalType === 'accept') {
          const pc = await ensurePeerForUser(
            curr.callId,
            curr.conversationId,
            peerId,
            peerName,
            curr.callType
          );
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          await sendCallSignalToUser(peerId, {
            callId: curr.callId,
            conversationId: curr.conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            toUserId: peerId,
            callType: curr.callType,
            isGroup: curr.isGroup,
            groupTitle: curr.groupTitle,
            signalType: 'offer',
            sdp: offer,
          });
        } else if (sig.signalType === 'offer' && sig.sdp) {
          const pc = await ensurePeerForUser(
            curr.callId,
            curr.conversationId,
            peerId,
            peerName,
            curr.callType
          );
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
          const queued = pendingIceMapRef.current.get(peerId) || [];
          for (const c of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          pendingIceMapRef.current.delete(peerId);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendCallSignalToUser(peerId, {
            callId: curr.callId,
            conversationId: curr.conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            toUserId: peerId,
            callType: curr.callType,
            isGroup: curr.isGroup,
            groupTitle: curr.groupTitle,
            signalType: 'answer',
            sdp: answer,
          });
        } else if (sig.signalType === 'answer' && sig.sdp) {
          const pc = peersRef.current.get(peerId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            const queued = pendingIceMapRef.current.get(peerId) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            pendingIceMapRef.current.delete(peerId);
          }
        } else if (sig.signalType === 'ice' && sig.candidate) {
          const pc = peersRef.current.get(peerId);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
          } else {
            const list = pendingIceMapRef.current.get(peerId) || [];
            list.push(sig.candidate);
            pendingIceMapRef.current.set(peerId, list);
          }
        }
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'Mikrofon/kamera izni alınamadı veya arama bağlantısı kurulamadı.'
        );
      }
    };

    return subscribeCallSignals((sig) => {
      signalQueueRef.current = signalQueueRef.current.then(() => processSignal(sig));
    });
  }, [ensurePeerForUser, profile, subscribeCallSignals, user?.id]);

  if (!activeCall) return null;

  const renegotiateAllPeers = async () => {
    if (!user?.id || !profile) return;
    const curr = activeCallRef.current;
    if (!curr) return;
    for (const [peerId, pc] of peersRef.current.entries()) {
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        await sendCallSignalToUser(peerId, {
          callId: curr.callId,
          conversationId: curr.conversationId,
          fromUserId: user.id,
          fromDisplayName: profile.display_name,
          fromUsername: profile.username,
          toUserId: peerId,
          callType: curr.callType,
          isGroup: curr.isGroup,
          groupTitle: curr.groupTitle,
          signalType: 'offer',
          sdp: offer,
        });
      } catch {
        // ignore
      }
    }
  };

  const handleCycleAudioRoute = async () => {
    const idx = ROUTE_CYCLE.indexOf(audioRoute);
    const next = ROUTE_CYCLE[(idx + 1) % ROUTE_CYCLE.length];
    const applied = await applyNativeAudioRoute(next, true);
    setAudioRoute((applied as AudioRouteOption) || next);
  };

  const handleToggleScreenShare = async () => {
    setMediaError(null);
    if (screenSharing) {
      await stopScreenShareInternal();
      const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      for (const pc of peersRef.current.values()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(camTrack).catch(() => {});
        }
      }
      await renegotiateAllPeers();
      return;
    }

    try {
      const handle = await startUnifiedScreenShare(() => {
        void stopScreenShareInternal();
      });
      screenHandleRef.current = handle;
      const screenTrack = handle.stream.getVideoTracks()[0];
      if (!screenTrack) {
        await handle.stop();
        setMediaError('Ekran video akışı alınamadı.');
        return;
      }

      setScreenSharing(true);
      let needsRenegotiate = false;
      for (const pc of peersRef.current.values()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, handle.stream);
          needsRenegotiate = true;
        }
      }
      if (needsRenegotiate) {
        await renegotiateAllPeers();
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Ekran paylaşımı başlatılamadı.');
      await stopScreenShareInternal();
    }
  };

  const handleAcceptIncoming = async () => {
    if (!user?.id || !profile) return;
    setMediaError(null);
    try {
      await ensureLocalMedia(activeCall.callType, facingMode);
      await updateActiveCallStatus('connecting');

      const acceptTargets =
        activeCall.isGroup && activeCall.participantIds?.length
          ? activeCall.participantIds.filter((id) => id !== user.id)
          : [activeCall.peerUserId];

      await Promise.allSettled(
        acceptTargets.map((targetId) =>
          sendCallSignalToUser(targetId, {
            callId: activeCall.callId,
            conversationId: activeCall.conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            toUserId: targetId,
            callType: activeCall.callType,
            isGroup: activeCall.isGroup,
            groupTitle: activeCall.groupTitle,
            signalType: 'accept',
          })
        )
      );
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Mikrofon/kamera izni verilmedi.');
    }
  };

  const handleHangupOrDecline = async (isDecline = false) => {
    if (user?.id && profile) {
      const targets =
        activeCall.isGroup && activeCall.participantIds?.length
          ? activeCall.participantIds.filter((id) => id !== user.id)
          : [activeCall.peerUserId];
      await Promise.allSettled(
        targets.map((targetId) =>
          sendCallSignalToUser(targetId, {
            callId: activeCall.callId,
            conversationId: activeCall.conversationId,
            fromUserId: user.id,
            fromDisplayName: profile.display_name,
            fromUsername: profile.username,
            toUserId: targetId,
            callType: activeCall.callType,
            isGroup: activeCall.isGroup,
            groupTitle: activeCall.groupTitle,
            signalType: isDecline ? 'decline' : 'end',
          })
        )
      );
    }
    const nextStatus = isDecline
      ? 'declined'
      : activeCall.status === 'ringing' && activeCall.direction === 'outgoing'
        ? 'missed'
        : 'ended';
    cleanupAllPeers();
    await updateActiveCallStatus(nextStatus);
  };

  const replaceOutgoingAudioTrackOnAllPeers = useCallback(async (nextTrack: MediaStreamTrack | null) => {
    for (const pc of peersRef.current.values()) {
      const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (audioSender) {
        await audioSender.replaceTrack(nextTrack).catch(() => {});
      }
    }
  }, []);

  const handleSelectCallVoiceEffect = async (effect: VoiceEffectDef | null) => {
    setMediaError(null);
    if (!effect) {
      if (liveVoiceFxRef.current) {
        liveVoiceFxRef.current.destroy();
        liveVoiceFxRef.current = null;
      }
      setActiveVoiceEffectId(null);
      const rawMic = localStreamRef.current?.getAudioTracks()[0] || null;
      if (rawMic) {
        rawMic.enabled = !muted;
        await replaceOutgoingAudioTrackOnAllPeers(rawMic);
      }
      return;
    }

    try {
      let stream = localStreamRef.current;
      if (!stream || !stream.getAudioTracks().some((t) => t.readyState === 'live')) {
        if (!activeCall) return;
        stream = await ensureLocalMedia(activeCall.callType, facingMode);
      }
      const rawMic = stream.getAudioTracks()[0];
      if (!rawMic) {
        setMediaError('Mikrofon kanalı bulunamadı.');
        return;
      }

      const wasRunning = Boolean(liveVoiceFxRef.current?.getProcessedTrack());
      if (!liveVoiceFxRef.current) {
        liveVoiceFxRef.current = new LiveCallVoiceEngine();
      }
      const processedTrack = await liveVoiceFxRef.current.ensureInitialized(rawMic);
      liveVoiceFxRef.current.setEffect(effect);
      processedTrack.enabled = !muted;
      setActiveVoiceEffectId(effect.id);

      // Aynı çıkış kanalı kullanıldığı için yalnızca ilk açılışta (veya track değiştiyse) replaceTrack yapılır
      if (!wasRunning) {
        await replaceOutgoingAudioTrackOnAllPeers(processedTrack);
      } else {
        for (const pc of peersRef.current.values()) {
          const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (audioSender && audioSender.track !== processedTrack) {
            await audioSender.replaceTrack(processedTrack).catch(() => {});
          }
        }
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Canlı ses efekti başlatılamadı.');
    }
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    const fxTrack = liveVoiceFxRef.current?.getProcessedTrack();
    if (fxTrack) {
      fxTrack.enabled = !next;
    }
    setMuted(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const switchCamera = async () => {
    if (activeCall.callType !== 'video' || screenSharing) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;
      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newTrack);
      }
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      if (localStreamRef.current) {
        localStreamRef.current.addTrack(newTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          void localVideoRef.current.play().catch(() => {});
        }
      }
      setFacingMode(nextFacing);
    } catch {
      setMediaError('Kamera değiştirilemedi.');
    }
  };

  const timerText = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}`;
  const statusLabel =
    activeCall.status === 'ringing'
      ? activeCall.direction === 'incoming'
        ? activeCall.isGroup
          ? `Gelen grup ${activeCall.callType === 'video' ? 'görüntülü' : 'sesli'} araması...`
          : `Gelen ${activeCall.callType === 'video' ? 'görüntülü' : 'sesli'} arama...`
        : 'Çalıyor...'
      : activeCall.status === 'connecting'
        ? 'Bağlanıyor...'
        : activeCall.status === 'active'
          ? `${timerText}${activeCall.isGroup ? ` · ${remotePeers.length + 1} kişi` : ''}`
          : activeCall.status === 'declined'
            ? 'Arama reddedildi'
            : activeCall.status === 'busy'
              ? 'Kullanıcı meşgul'
              : activeCall.status === 'missed'
                ? 'Cevapsız arama'
                : 'Arama sonlandı';

  const isVideoCall = activeCall.callType === 'video';
  const anyRemoteVideo = remotePeers.some((p) => p.hasVideo);
  const showVideoStage = isVideoCall || anyRemoteVideo || screenSharing;
  const routeTitle =
    audioRoute === 'bluetooth'
      ? 'Bluetooth'
      : audioRoute === 'earpiece'
        ? 'Ahize'
        : 'Hoparlör';

  const pipBubbleW = showVideoStage ? 104 : 68;
  const pipBubbleH = showVideoStage ? 142 : 76;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const pipOnLeftHalf = pipPos.x + pipBubbleW / 2 < vw / 2;
  const pipNearBottom = pipPos.y + pipBubbleH > vh * 0.68;

  const handlePipPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipPos.x,
      origY: pipPos.y,
      moved: false,
    };
  };

  const handlePipPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= 6) {
      drag.moved = true;
      setPipDragging(true);
      setPipMenuOpen(false);
    }
    if (drag.moved) {
      const maxX = Math.max(8, window.innerWidth - pipBubbleW - 8);
      const maxY = Math.max(40, window.innerHeight - pipBubbleH - 18);
      setPipPos({
        x: Math.min(maxX, Math.max(8, Math.round(drag.origX + dx))),
        y: Math.min(maxY, Math.max(40, Math.round(drag.origY + dy))),
      });
    }
  };

  const handlePipPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const wasDrag = drag.moved;
    pipDragRef.current = null;
    setPipDragging(false);
    if (!wasDrag) {
      setPipMenuOpen((v) => !v);
    }
  };

  return (
    <>
      {/* Küçültülmüş (PiP) durumdayken uzak seslerin kesintisiz devam etmesi için görünmez ses oynatıcıları (display:none WebView'da sesi susturabilir) */}
      {minimized &&
        remotePeers.map((peer) => (
          <div
            key={`pip-audio-${peer.userId}`}
            style={{
              position: 'fixed',
              left: -9999,
              top: -9999,
              width: 2,
              height: 2,
              opacity: 0.01,
              pointerEvents: 'none',
              overflow: 'hidden',
            }}
          >
            <RemotePeerTile peer={peer} compact />
          </div>
        ))}

      {/* SERBEST SÜRÜKLENEBİLİR YÜZEN ARAMA PENCERESİ (PiP + Tıklayınca Etrafında Yuvarlak Butonlar) */}
      {minimized && (
        <div
          className={`reka-call-pip-anchor reka-call-pip-anchor--themed ${
            pipOnLeftHalf ? 'reka-call-pip-anchor--left' : ''
          } ${pipNearBottom ? 'reka-call-pip-anchor--above' : ''}`}
          style={{
            ...getChatThemeSurfaceCssVars(resolvedThemeId),
            left: `${pipPos.x}px`,
            top: `${pipPos.y}px`,
          }}
          role="region"
          aria-label="Devam eden arama"
        >
          <button
            type="button"
            className={`reka-call-pip-bubble ${
              showVideoStage ? 'reka-call-pip-bubble--video' : ''
            } ${pipDragging ? 'reka-call-pip-bubble--dragging' : ''}`}
            onPointerDown={handlePipPointerDown}
            onPointerMove={handlePipPointerMove}
            onPointerUp={handlePipPointerUp}
            onPointerCancel={handlePipPointerUp}
            aria-label="Arama balonunu sürükle veya kontrollere dokun"
          >
            {showVideoStage ? (
              <video
                ref={pipVideoRef}
                autoPlay
                playsInline
                muted
                poster={TRANSPARENT_VIDEO_POSTER}
                className="reka-call-pip-video"
              />
            ) : activeCall.isGroup ? (
              <span className="reka-call-pip-group">
                <Users size={26} />
              </span>
            ) : (
              <RekaAvatar
                src={activeCall.peerAvatarUrl}
                displayName={activeCall.peerDisplayName}
                username={activeCall.peerUsername}
                size={62}
                disablePhotoPreview
              />
            )}
            <span className="reka-call-pip-timer">
              {activeCall.status === 'active' ? timerText : 'Arama'}
            </span>
          </button>

          {pipMenuOpen && (
            <div className="reka-call-pip-radial" role="toolbar" aria-label="Hızlı arama kontrolleri">
              <button
                type="button"
                className="reka-call-pip-btn"
                onClick={() => {
                  setPipMenuOpen(false);
                  setMinimized(false);
                }}
                aria-label="Tam ekrana dön"
                title="Tam ekran"
              >
                <Maximize2 size={16} />
              </button>
              <button
                type="button"
                className={`reka-call-pip-btn ${muted ? 'reka-call-pip-btn--active' : ''}`}
                onClick={toggleMute}
                aria-label={muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}
                title={muted ? 'Mikrofonu aç' : 'Sesi kapat'}
              >
                {muted ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <button
                type="button"
                className={`reka-call-pip-btn ${
                  audioRoute === 'bluetooth' || audioRoute === 'speaker'
                    ? 'reka-call-pip-btn--active'
                    : ''
                }`}
                onClick={() => void handleCycleAudioRoute()}
                aria-label={`Ses çıkışı: ${routeTitle}`}
                title={routeTitle}
              >
                {audioRoute === 'bluetooth' ? <Bluetooth size={16} /> : <Volume2 size={16} />}
              </button>
              <button
                type="button"
                className={`reka-call-pip-btn ${screenSharing ? 'reka-call-pip-btn--active' : ''}`}
                onClick={() => void handleToggleScreenShare()}
                aria-label="Ekran paylaş"
                title="Ekran paylaş"
              >
                {screenSharing ? <MonitorOff size={16} /> : <MonitorUp size={16} />}
              </button>
              <button
                type="button"
                className="reka-call-pip-btn reka-call-pip-btn--danger"
                onClick={() => void handleHangupOrDecline(false)}
                aria-label="Aramayı bitir"
                title="Kapat"
              >
                <PhoneOff size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAM EKRAN ARAMA EKRANI */}
      {!minimized && (() => {
        const callThemeDef = CHAT_THEMES[resolvedThemeId] || CHAT_THEMES.mecnun_buz;
        const callThemeSurface = getChatThemeSurface(resolvedThemeId);
        const callThemeVars = getChatThemeSurfaceCssVars(resolvedThemeId);
        return (
        <div
          className={`reka-call-overlay reka-call-overlay--themed ${
            callThemeSurface.isDark ? 'reka-call-overlay--dark' : 'reka-call-overlay--light'
          } ${callThemeDef.artworkUrl ? 'reka-call-overlay--artwork' : ''}`}
          data-chat-theme={resolvedThemeId}
          style={callThemeVars}
          role="dialog"
          aria-modal="true"
          aria-label="Reka arama ekranı"
        >
          {callThemeDef.artworkUrl && !showVideoStage && (
            <>
              <div
                className="reka-call-theme-bg"
                aria-hidden="true"
                style={{ backgroundImage: `url(${callThemeDef.artworkUrl})` }}
              />
              <div className="reka-call-theme-scrim" aria-hidden="true" />
            </>
          )}
          {/* Üst sol Küçült / Geri butonu: arama devam ederken uygulamada gezinmeye geçer */}
          <button
            type="button"
            className="reka-call-minimize-btn"
            onClick={() => {
              setMinimized(true);
              setPipMenuOpen(false);
            }}
            aria-label="Aramayı küçült ve uygulamayı kullan"
            title="Aramayı küçült"
          >
            <ArrowLeft size={21} />
          </button>

          {!showVideoStage &&
            remotePeers.map((peer) => (
              <div
                key={peer.userId}
                style={{
                  position: 'fixed',
                  left: -9999,
                  top: -9999,
                  width: 2,
                  height: 2,
                  opacity: 0.01,
                  pointerEvents: 'none',
                  overflow: 'hidden',
                }}
              >
                <RemotePeerTile peer={peer} />
              </div>
            ))}

          {showVideoStage && (
            <div className="reka-call-video-stage">
              {remotePeers.length > 0 && (
                <div
                  className={`reka-call-peer-grid ${
                    remotePeers.length === 1
                      ? 'reka-call-peer-grid--one'
                      : 'reka-call-peer-grid--multi'
                  }`}
                >
                  {remotePeers.map((peer) => (
                    <RemotePeerTile key={peer.userId} peer={peer} />
                  ))}
                </div>
              )}

              {(hasLocalVideo || screenSharing) && (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  poster={TRANSPARENT_VIDEO_POSTER}
                  className={
                    remotePeers.length > 0 ? 'reka-call-local-video' : 'reka-call-remote-video'
                  }
                  style={{
                    opacity: screenSharing || (hasLocalVideo && camEnabled) ? 1 : 0,
                    transform: !screenSharing && facingMode === 'user' ? 'scaleX(-1)' : undefined,
                  }}
                />
              )}
            </div>
          )}

          <div
            className="reka-call-center"
            style={
              showVideoStage && remotePeers.length > 0
                ? {
                    justifyContent: 'flex-start',
                    paddingTop: 'max(48px, env(safe-area-inset-top))',
                  }
                : undefined
            }
          >
            {(!showVideoStage || remotePeers.length === 0) &&
              (activeCall.isGroup ? (
                <div className="reka-call-group-avatar">
                  <Users size={38} />
                </div>
              ) : (
                <RekaAvatar
                  src={activeCall.peerAvatarUrl}
                  displayName={activeCall.peerDisplayName}
                  username={activeCall.peerUsername}
                  size={88}
                  disablePhotoPreview
                />
              ))}
            <h2>
              {activeCall.isGroup
                ? activeCall.groupTitle || 'Grup Araması'
                : activeCall.peerDisplayName}
            </h2>
            <p className="reka-call-status">{statusLabel}</p>

            {screenSharing && (
              <div className="reka-call-screenshare-pill">
                <MonitorUp size={14} />
                <span>Ekranın paylaşılıyor</span>
              </div>
            )}

            {activeVoiceEffectId && (() => {
              const ef = getVoiceEffect(activeVoiceEffectId);
              if (!ef) return null;
              return (
                <button
                  type="button"
                  className="reka-call-voicefx-pill"
                  onClick={() => setVoiceEffectsOpen(true)}
                >
                  <span>{ef.icon}</span>
                  <span>Ses efekti: {ef.label}</span>
                </button>
              );
            })()}

            {mediaError && (
              <div className="reka-inline-banner reka-inline-banner--error">{mediaError}</div>
            )}
          </div>

          {/* 1-1 Aramada Aktif Beraber Dinle Mini Oynatıcısı (kontrol çubuğunun hemen üstünde) */}
          {!activeCall.isGroup && activeCall.status !== 'ringing' && (
            <div className="reka-call-shared-music-slot">
              <SharedMiniPlayerBar
                conversationId={activeCall.conversationId}
                chatThemeId={resolvedThemeId}
                variant="call"
              />
            </div>
          )}

          <div
            className={`reka-call-controls ${
              isVideoCall ? 'reka-call-controls--dense' : 'reka-call-controls--audio'
            }`}
          >
            {activeCall.direction === 'incoming' && activeCall.status === 'ringing' ? (
              <>
                <button
                  type="button"
                  className="reka-call-action reka-call-action--danger"
                  onClick={() => void handleHangupOrDecline(true)}
                  aria-label="Aramayı reddet"
                >
                  <PhoneOff size={24} />
                </button>
                <button
                  type="button"
                  className="reka-call-action reka-call-action--accept"
                  onClick={() => void handleAcceptIncoming()}
                  aria-label="Aramayı yanıtla"
                >
                  <Phone size={24} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`reka-call-action ${muted ? 'reka-call-action--active' : ''}`}
                  onClick={toggleMute}
                  aria-label={muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}
                >
                  {muted ? <MicOff size={20} /> : <Mic size={20} />}
                </button>

                <button
                  type="button"
                  className={`reka-call-action reka-call-action--voicefx ${
                    (!activeCall.isGroup &&
                      sharedMusicSession?.conversation_id === activeCall.conversationId &&
                      sharedMusicSession.status !== 'ended') ||
                    activeVoiceEffectId
                      ? 'reka-call-action--active'
                      : ''
                  }`}
                  onClick={() => {
                    if (!activeCall.isGroup) {
                      openMusicPanel({
                        conversationId: activeCall.conversationId,
                        peer: {
                          id: activeCall.peerUserId,
                          username: activeCall.peerUsername,
                          display_name: activeCall.peerDisplayName,
                          avatar_url: activeCall.peerAvatarUrl ?? null,
                        },
                        sourceMode: 'call',
                        chatThemeId: resolvedThemeId,
                        onOpenVoiceEffects: () => setVoiceEffectsOpen(true),
                      });
                    } else {
                      setVoiceEffectsOpen(true);
                    }
                  }}
                  aria-label={activeCall.isGroup ? 'Canlı ses efektleri (30 efekt)' : 'Beraber Dinle'}
                  title={activeCall.isGroup ? 'Canlı ses efektleri' : 'Beraber Dinle'}
                >
                  <Music2 size={20} />
                  {activeVoiceEffectId && (
                    <span className="reka-call-voicefx-badge" aria-hidden="true">
                      {getVoiceEffect(activeVoiceEffectId)?.icon}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`reka-call-action ${screenSharing ? 'reka-call-action--active' : ''}`}
                  onClick={() => void handleToggleScreenShare()}
                  aria-label={screenSharing ? 'Ekran paylaşımını durdur' : 'Ekran paylaş'}
                  title={screenSharing ? 'Ekran paylaşımını durdur' : 'Ekran paylaş'}
                >
                  {screenSharing ? <MonitorOff size={21} /> : <MonitorUp size={21} />}
                </button>

                <button
                  type="button"
                  className={`reka-call-action ${
                    audioRoute === 'speaker' || audioRoute === 'bluetooth'
                      ? 'reka-call-action--active'
                      : ''
                  }`}
                  onClick={() => void handleCycleAudioRoute()}
                  aria-label={`Ses çıkışı: ${routeTitle}`}
                  title={`Ses çıkışı: ${routeTitle}`}
                >
                  {audioRoute === 'bluetooth' ? <Bluetooth size={21} /> : <Volume2 size={21} />}
                </button>

                {isVideoCall && (
                  <>
                    <button
                      type="button"
                      className={`reka-call-action ${!camEnabled ? 'reka-call-action--active' : ''}`}
                      onClick={toggleCamera}
                      aria-label={camEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
                    >
                      {camEnabled ? <Video size={21} /> : <VideoOff size={21} />}
                    </button>
                    <button
                      type="button"
                      className="reka-call-action"
                      onClick={() => void switchCamera()}
                      aria-label="Kamerayı çevir"
                    >
                      <RefreshCw size={20} />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="reka-call-action reka-call-action--danger"
                  onClick={() => void handleHangupOrDecline(false)}
                  aria-label="Aramayı sonlandır"
                >
                  <PhoneOff size={24} />
                </button>
              </>
            )}
          </div>
        </div>
        );
      })()}

      {/* Canlı Arama 30 Ses Efekti (Voice Mod) Alt Sayfası */}
      <VoiceEffectsSheet
        open={voiceEffectsOpen}
        mode="live_call"
        chatThemeId={resolvedThemeId}
        activeEffectId={activeVoiceEffectId}
        onClose={() => setVoiceEffectsOpen(false)}
        onSelectEffect={(ef) => void handleSelectCallVoiceEffect(ef)}
      />
    </>
  );
}
