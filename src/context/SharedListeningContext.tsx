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
import { useMessaging } from './MessagingContext';
import {
  resolveTrackStream,
  upgradeTrackToFullLengthIfAvailable,
} from '../services/musicProvider';
import {
  applySharedListeningCommand,
  createOrInviteSharedListening,
  fetchActiveSessionForConversation,
  fetchMyMusicPlaylists,
  fetchPeerMiniProfile,
  fetchPendingMusicInvites,
  fetchSessionParticipants,
  fetchSessionQueue,
  fetchSharedSessionById,
  fetchUserMusicLibrary,
  recordRecentTrack,
  respondSharedListeningInvite,
  sampleServerClockOffsetMs,
  subscribeToIncomingMusicInvites,
  subscribeToSharedSessionRealtime,
  toggleLikedTrack,
  updateParticipantConnectionState,
} from '../services/sharedListeningService';
import type { ChatThemeId } from '../types/messaging';
import type {
  MusicInvite,
  MusicPlaylist,
  MusicTrack,
  SharedListeningParticipant,
  SharedListeningQueueItem,
  SharedListeningSession,
  SharedSourceMode,
  SharedSyncUiStatus,
} from '../types/sharedListening';

export interface PeerMiniInfo {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface SharedPanelTarget {
  conversationId: string;
  peer: PeerMiniInfo;
  sourceMode: SharedSourceMode;
  chatThemeId?: ChatThemeId;
  onOpenVoiceEffects?: () => void;
}

interface SharedListeningContextValue {
  // Aktif oturum (beraber dinleme) veya solo dinleme durumu
  session: SharedListeningSession | null;
  isSoloMode: boolean;
  currentTrack: MusicTrack | null;
  queue: SharedListeningQueueItem[];
  participants: SharedListeningParticipant[];
  peerInfo: PeerMiniInfo | null;
  syncStatus: SharedSyncUiStatus;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  getLivePositionMs: () => number;
  streamIsFullLength: boolean;
  streamSourceLabel: string;
  musicVolume: number;
  autoDuckInCall: boolean;
  setMusicVolume: (vol: number) => void;
  setAutoDuckInCall: (duck: boolean) => void;

  // Kütüphane & çalma listeleri
  likedTracks: MusicTrack[];
  recentTracks: MusicTrack[];
  myPlaylists: MusicPlaylist[];
  refreshLibraryAndPlaylists: () => Promise<void>;
  toggleLike: (track: MusicTrack) => Promise<void>;

  // Davetler & bildirimler & aramadan sohbete geçiş
  pendingInvites: MusicInvite[];
  acceptInvite: (invite: MusicInvite) => Promise<void>;
  declineInvite: (inviteId: string) => Promise<void>;
  systemToast: string | null;
  clearSystemToast: () => void;
  continueAfterCallPrompt: boolean;
  confirmContinueAfterCall: () => void;
  endAfterCallPrompt: () => Promise<void>;

  // Panel & Tam ekran oynatıcı kontrolü
  panelTarget: SharedPanelTarget | null;
  openMusicPanel: (target: SharedPanelTarget) => void;
  closeMusicPanel: () => void;
  fullPlayerOpen: boolean;
  setFullPlayerOpen: (open: boolean) => void;

  // Oynatma & ortak oturum komutları (iki kullanıcı eşit yetkili!)
  playSoloTrack: (track: MusicTrack) => Promise<void>;
  changeTrack: (track: MusicTrack) => Promise<void>;
  startSharedTrack: (params: {
    conversationId: string;
    peer: PeerMiniInfo;
    sourceMode: SharedSourceMode;
    track: MusicTrack;
    chatThemeId?: ChatThemeId;
  }) => Promise<void>;
  startSharedPlaylist: (params: {
    conversationId: string;
    peer: PeerMiniInfo;
    sourceMode: SharedSourceMode;
    playlist: MusicPlaylist;
    chatThemeId?: ChatThemeId;
  }) => Promise<void>;
  attachToConversationIfActive: (
    conversationId: string,
    peer: PeerMiniInfo,
    chatThemeId?: ChatThemeId
  ) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekToMs: (ms: number) => Promise<void>;
  skipNext: () => Promise<void>;
  skipPrev: () => Promise<void>;
  jumpToQueueIndex: (idx: number) => Promise<void>;
  addToQueue: (track: MusicTrack) => Promise<void>;
  removeFromQueue: (queueItemId: string) => Promise<void>;
  leaveSharedSession: () => Promise<void>;
  activeChatThemeId?: ChatThemeId;
}

const SharedListeningContext = createContext<SharedListeningContextValue | null>(null);

const VOLUME_STORAGE_KEY = 'reka_sl_music_volume_v1';
const DUCK_STORAGE_KEY = 'reka_sl_auto_duck_v1';

export function SharedListeningProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { activeCall } = useMessaging();

  const [session, setSession] = useState<SharedListeningSession | null>(null);
  const [soloTrack, setSoloTrack] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<SharedListeningQueueItem[]>([]);
  const [participants, setParticipants] = useState<SharedListeningParticipant[]>([]);
  const [peerInfo, setPeerInfo] = useState<PeerMiniInfo | null>(null);
  const [syncStatus, setSyncStatus] = useState<SharedSyncUiStatus>('connecting');
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [streamIsFullLength, setStreamIsFullLength] = useState(true);
  const [streamSourceLabel, setStreamSourceLabel] = useState('Tam Parça');
  const [activeChatThemeId, setActiveChatThemeId] = useState<ChatThemeId | undefined>(undefined);

  const [musicVolume, setMusicVolumeState] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
      return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.72;
    } catch {
      return 0.72;
    }
  });
  const [autoDuckInCall, setAutoDuckInCallState] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(DUCK_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });

  const [likedTracks, setLikedTracks] = useState<MusicTrack[]>([]);
  const [recentTracks, setRecentTracks] = useState<MusicTrack[]>([]);
  const [myPlaylists, setMyPlaylists] = useState<MusicPlaylist[]>([]);
  const [pendingInvites, setPendingInvites] = useState<MusicInvite[]>([]);
  const [systemToast, setSystemToast] = useState<string | null>(null);
  const [continueAfterCallPrompt, setContinueAfterCallPrompt] = useState(false);

  const [panelTarget, setPanelTarget] = useState<SharedPanelTarget | null>(null);
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const fallbackUrlsRef = useRef<string[]>([]);
  const pendingSeekSecRef = useRef<number | null>(null);
  const shouldPlayWhenReadyRef = useRef<boolean>(false);
  const audioEpochRef = useRef<number>(0);
  const leftSessionIdsRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<SharedListeningQueueItem[]>([]);
  const scheduledPlayTimerRef = useRef<number | null>(null);
  const sessionRef = useRef<SharedListeningSession | null>(null);
  const lastProcessedSeqRef = useRef<number>(-1);
  const prevCallRef = useRef<{ callId: string; conversationId: string; isGroup?: boolean } | null>(
    null
  );
  const peerLeftNotifiedRef = useRef<string | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const showToast = useCallback((msg: string) => {
    setSystemToast(msg);
    window.setTimeout(() => {
      setSystemToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const setMusicVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setMusicVolumeState(clamped);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const setAutoDuckInCall = useCallback((duck: boolean) => {
    setAutoDuckInCallState(duck);
    try {
      localStorage.setItem(DUCK_STORAGE_KEY, duck ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  // Kalıcı ses elementi oluştur (sayfa/arama geçişlerinde asla kesilmez)
  // ÖNEMLİ: crossOrigin='anonymous' KOYMA — Apple iTunes & bazı CDN akışları CORS başlığı olmadan
  // döner ve crossOrigin ayarlıysa Android WebView/Chrome sesi tamamen engeller!
  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current;
    const audio = document.createElement('audio');
    audio.setAttribute('data-reka-shared-audio', '1');
    audio.setAttribute('playsinline', 'true');
    audio.preload = 'auto';
    audio.style.display = 'none';
    document.body.appendChild(audio);
    audioRef.current = audio;
    return audio;
  }, []);

  useEffect(() => {
    return () => {
      if (scheduledPlayTimerRef.current) window.clearTimeout(scheduledPlayTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current.remove();
        audioRef.current = null;
      }
    };
  }, []);

  // Arama sesi ile bağımsız ses düzeyi + isteğe bağlı nazik ducking (görüşme sesini bozmaz!)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const inActiveCall = Boolean(activeCall && !activeCall.isGroup && activeCall.status === 'active');
    const effective = inActiveCall && autoDuckInCall ? musicVolume * 0.65 : musicVolume;
    audio.volume = Math.max(0, Math.min(1, effective));
  }, [musicVolume, autoDuckInCall, activeCall]);

  // Sunucu saat ofseti kalibrasyonu
  const calibrateServerClock = useCallback(async () => {
    if (!user) return;
    const offset = await sampleServerClockOffsetMs();
    serverOffsetMsRef.current = offset;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void calibrateServerClock();
    const id = window.setInterval(() => {
      void calibrateServerClock();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [user, calibrateServerClock]);

  // Kütüphane, çalma listeleri ve gelen davetleri yükle + canlı dinle
  const refreshLibraryAndPlaylists = useCallback(async () => {
    if (!user?.id) return;
    const [lib, pls] = await Promise.all([
      fetchUserMusicLibrary(user.id),
      fetchMyMusicPlaylists(user.id).catch(() => []),
    ]);
    setLikedTracks(lib.liked);
    setRecentTracks(lib.recent);
    setMyPlaylists(pls);
  }, [user?.id]);

  const refreshInvites = useCallback(async () => {
    if (!user?.id) return;
    const invs = await fetchPendingMusicInvites(user.id).catch(() => []);
    setPendingInvites(invs);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setSession(null);
      setSoloTrack(null);
      setPendingInvites([]);
      return;
    }
    void refreshLibraryAndPlaylists();
    void refreshInvites();
    const unsub = subscribeToIncomingMusicInvites(user.id, () => {
      void refreshInvites();
    });
    return unsub;
  }, [user?.id, refreshLibraryAndPlaylists, refreshInvites]);

  // Yetkili ortak konumu sunucu zamanına göre hesapla
  const computeTargetPositionMs = useCallback((s: SharedListeningSession): number => {
    if (s.playback_state !== 'playing') return Math.max(0, s.position_ms);
    const estServerNow = Date.now() + serverOffsetMsRef.current;
    const startedMs = Date.parse(s.playback_started_at);
    if (!Number.isFinite(startedMs)) return Math.max(0, s.position_ms);
    const elapsed = estServerNow - startedMs;
    return Math.max(0, s.position_ms + elapsed);
  }, []);

  // Parça akışını yükle ve ortak oturum durumuna senkronize et
  const syncAudioToSession = useCallback(
    async (nextSession: SharedListeningSession, forceSeek = false) => {
      // Kullanıcı bu oturumdan ayrıldıysa asla ses başlatma veya geri bağlanma!
      if (leftSessionIdsRef.current.has(nextSession.id)) return;

      const track = nextSession.current_track;
      const audio = ensureAudioElement();

      if (scheduledPlayTimerRef.current) {
        window.clearTimeout(scheduledPlayTimerRef.current);
        scheduledPlayTimerRef.current = null;
      }

      if (!track || nextSession.status === 'ended') {
        shouldPlayWhenReadyRef.current = false;
        audio.pause();
        setIsPlaying(false);
        setSyncStatus(nextSession.status === 'ended' ? 'ended' : 'connecting');
        return;
      }

      const trackKey = `${track.provider}:${track.id}:${track.streamUrl || track.previewUrl || ''}`;
      if (loadedTrackKeyRef.current !== trackKey) {
        const loadEpoch = ++audioEpochRef.current;
        setSyncStatus('syncing');
        const resolved = await resolveTrackStream(track);
        // Beklerken kullanıcı oturumdan ayrıldıysa veya başka parça seçildiyse iptal et!
        if (
          audioEpochRef.current !== loadEpoch ||
          leftSessionIdsRef.current.has(nextSession.id)
        ) {
          return;
        }
        setStreamIsFullLength(resolved.isFullLength);
        setStreamSourceLabel(resolved.sourceLabel);
        setDurationMs(resolved.durationMs || track.durationMs);

        if (!resolved.url) {
          shouldPlayWhenReadyRef.current = false;
          audio.pause();
          setIsPlaying(false);
          showToast(resolved.reasonIfUnavailable || 'Bu parça için oynatılabilir akış bulunamadı.');
          return;
        }

        fallbackUrlsRef.current = [...(resolved.fallbackUrls || [])];
        loadedTrackKeyRef.current = trackKey;
        pendingSeekSecRef.current = null;
        audio.src = resolved.url;
        audio.load();
        if (user?.id) {
          void recordRecentTrack(user.id, track).then(setRecentTracks);
        }
      }

      const inActiveCall = Boolean(activeCall && !activeCall.isGroup && activeCall.status === 'active');
      audio.volume = Math.max(
        0,
        Math.min(1, inActiveCall && autoDuckInCall ? musicVolume * 0.65 : musicVolume)
      );

      if (nextSession.status === 'waiting') {
        audio.pause();
        setIsPlaying(false);
        setPositionMs(0);
        setSyncStatus('connecting');
        return;
      }

      const estServerNow = Date.now() + serverOffsetMsRef.current;
      const startedMs = Date.parse(nextSession.playback_started_at);
      const startDelayMs = Number.isFinite(startedMs) ? startedMs - estServerNow : 0;

      if (nextSession.playback_state === 'playing') {
        shouldPlayWhenReadyRef.current = true;
        const executePlay = () => {
          const targetSec = Math.max(0, computeTargetPositionMs(nextSession) / 1000);
          if (audio.readyState < 1) {
            pendingSeekSecRef.current = targetSec;
          } else if (forceSeek || Math.abs(audio.currentTime - targetSec) > 0.35) {
            try {
              const clamped =
                Number.isFinite(audio.duration) && audio.duration > 1
                  ? Math.min(audio.duration - 0.3, targetSec)
                  : targetSec;
              audio.currentTime = Math.max(0, clamped);
            } catch {
              pendingSeekSecRef.current = targetSec;
            }
          }
          audio.playbackRate = 1.0;
          void audio
            .play()
            .then(() => {
              setIsPlaying(true);
              setSyncStatus('listening');
            })
            .catch(() => {
              // Mobil tarayıcı otomatik oynatmayı engellediyse meta yüklenince tekrar dene
              setIsPlaying(false);
            });
        };

        // Planlı eşzamanlı başlangıç (200-450ms ileri damga varsa tam zamanında başlat)
        if (startDelayMs > 40 && startDelayMs < 2000) {
          const initSec = Math.max(0, nextSession.position_ms / 1000);
          if (audio.readyState < 1) {
            pendingSeekSecRef.current = initSec;
          } else {
            try {
              audio.currentTime = initSec;
            } catch {
              pendingSeekSecRef.current = initSec;
            }
          }
          setSyncStatus('syncing');
          scheduledPlayTimerRef.current = window.setTimeout(executePlay, startDelayMs);
        } else {
          executePlay();
        }
      } else {
        shouldPlayWhenReadyRef.current = false;
        audio.pause();
        audio.playbackRate = 1.0;
        const pauseSec = Math.max(0, nextSession.position_ms / 1000);
        if (audio.readyState < 1) {
          pendingSeekSecRef.current = pauseSec;
        } else if (Math.abs(audio.currentTime - pauseSec) > 0.25) {
          try {
            audio.currentTime = pauseSec;
          } catch {
            // ignore
          }
        }
        setIsPlaying(false);
        setPositionMs(nextSession.position_ms);
        setSyncStatus('listening');
      }
    },
    [
      ensureAudioElement,
      user?.id,
      activeCall,
      autoDuckInCall,
      musicVolume,
      computeTargetPositionMs,
      showToast,
    ]
  );

  // Oturum state değiştiğinde son geçerli sunucu komut sırasına göre uygula
  const applyAuthoritativeSession = useCallback(
    (incoming: SharedListeningSession, forceSeek = false) => {
      if (leftSessionIdsRef.current.has(incoming.id)) return;
      const prev = sessionRef.current;
      // Aynı oturumda daha eski veya zaten uygulanmış bir command_seq gelirse yoksay (çift audio.load() yarış koruması)
      if (
        prev &&
        prev.id === incoming.id &&
        incoming.command_seq <= lastProcessedSeqRef.current &&
        !forceSeek
      ) {
        return;
      }
      lastProcessedSeqRef.current = incoming.command_seq;
      setSoloTrack(null);
      setSession(incoming);

      // Karşı taraf oturumdan ayrıldıysa bildirim göster ama bizim müziğimiz devam etsin!
      if (
        incoming.last_command_type === 'leave' &&
        incoming.last_command_by &&
        incoming.last_command_by !== user?.id &&
        peerLeftNotifiedRef.current !== `${incoming.id}:${incoming.command_seq}`
      ) {
        peerLeftNotifiedRef.current = `${incoming.id}:${incoming.command_seq}`;
        const uname = peerInfo?.username || 'Karşı kullanıcı';
        showToast(`@${uname} beraber dinleme oturumundan ayrıldı.`);
      }

      void syncAudioToSession(incoming, forceSeek);
    },
    [user?.id, peerInfo?.username, showToast, syncAudioToSession]
  );

  // Aktif oturum Realtime aboneliği + heartbeat + yeniden bağlanma kurtarması
  useEffect(() => {
    if (!session?.id || !user?.id || session.status === 'ended') return;
    const sessId = session.id;
    const peerId = session.user_a === user.id ? session.user_b : session.user_a;

    if (!peerInfo || peerInfo.id !== peerId) {
      void fetchPeerMiniProfile(peerId).then((p) => {
        if (p) setPeerInfo(p);
      });
    }

    const loadQueueAndParticipants = async () => {
      const [q, parts] = await Promise.all([
        fetchSessionQueue(sessId),
        fetchSessionParticipants(sessId),
      ]);
      setQueue(q);
      setParticipants(parts);

      const peerPart = parts.find((p) => p.user_id === peerId);
      if (peerPart) {
        const hbAge = Date.now() - Date.parse(peerPart.last_heartbeat_at || '');
        if (peerPart.connection_state === 'disconnected' || (peerPart.connection_state !== 'left' && hbAge > 35_000)) {
          setSyncStatus('peer_disconnected');
        } else if (peerPart.connection_state === 'connected' && sessionRef.current?.status === 'active') {
          setSyncStatus('listening');
        }
      }
    };

    void loadQueueAndParticipants();
    void updateParticipantConnectionState(sessId, user.id, 'connected');

    const unsub = subscribeToSharedSessionRealtime({
      sessionId: sessId,
      onSessionUpdate: (updated) => {
        applyAuthoritativeSession(updated, updated.last_command_type === 'seek');
      },
      onQueueChange: () => {
        void fetchSessionQueue(sessId).then(setQueue);
      },
      onParticipantsChange: () => {
        void loadQueueAndParticipants();
      },
      onChannelStatus: (st) => {
        if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
          setSyncStatus('reconnecting');
        } else if (st === 'SUBSCRIBED') {
          // Bağlantı geri geldiğinde şarkıyı baştan başlatma — sunucudaki canlı konuma eşitle!
          void (async () => {
            await calibrateServerClock();
            const fresh = await fetchSharedSessionById(sessId);
            if (fresh) {
              applyAuthoritativeSession(fresh, true);
            }
          })();
        }
      },
    });

    const onOnline = () => {
      setSyncStatus('reconnecting');
      void (async () => {
        await calibrateServerClock();
        await updateParticipantConnectionState(sessId, user.id, 'connected');
        const fresh = await fetchSharedSessionById(sessId);
        if (fresh) applyAuthoritativeSession(fresh, true);
      })();
    };
    window.addEventListener('online', onOnline);

    const hbTimer = window.setInterval(() => {
      void updateParticipantConnectionState(sessId, user.id, 'connected');
    }, 15_000);

    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.clearInterval(hbTimer);
    };
  }, [session?.id, session?.status, session?.user_a, session?.user_b, user?.id, peerInfo, applyAuthoritativeSession, calibrateServerClock]);

  // 3 Kademeli Otomatik Senkron Kayması Düzeltme Motoru (0-300ms / 300-1000ms / >1000ms)
  useEffect(() => {
    const audio = ensureAudioElement();

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const durMs = Math.round(audio.duration * 1000);
        setDurationMs(durMs);
        setStreamIsFullLength(durMs >= 50_000);
      }
      if (pendingSeekSecRef.current !== null) {
        const seekSec = pendingSeekSecRef.current;
        pendingSeekSecRef.current = null;
        try {
          const clamped =
            Number.isFinite(audio.duration) && audio.duration > 1
              ? Math.min(audio.duration - 0.3, seekSec)
              : seekSec;
          audio.currentTime = Math.max(0, clamped);
        } catch {
          // ignore
        }
      }
      if (shouldPlayWhenReadyRef.current && audio.paused) {
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            setSyncStatus('listening');
          })
          .catch(() => {});
      }
    };

    const onAudioError = () => {
      if (!audio.getAttribute('src') || !shouldPlayWhenReadyRef.current) return;
      const nextFallback = fallbackUrlsRef.current.shift();
      if (nextFallback) {
        const curr = sessionRef.current;
        if (curr && curr.status === 'active') {
          pendingSeekSecRef.current = Math.max(0, computeTargetPositionMs(curr) / 1000);
        }
        audio.src = nextFallback;
        audio.load();
        if (shouldPlayWhenReadyRef.current) {
          void audio
            .play()
            .then(() => {
              setIsPlaying(true);
              setSyncStatus('listening');
            })
            .catch(() => {});
        }
        return;
      }
      setIsPlaying(false);
      showToast('Ses akışı yüklenemedi. Başka bir parça veya kaynak deneyebilirsin.');
    };

    const onTimeUpdate = () => {
      setPositionMs(Math.round(audio.currentTime * 1000));
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationMs(Math.round(audio.duration * 1000));
      }
    };

    const onEnded = () => {
      const curr = sessionRef.current;
      const qLen = queueRef.current.length;
      if (curr && curr.status === 'active' && curr.current_track_index + 1 < qLen) {
        // expected_seq ile aynı anda iki cihazda onEnded tetiklense bile yalnızca 1 kez ilerler
        void applySharedListeningCommand(curr.id, 'skip_next', {
          expected_seq: curr.command_seq,
        })
          .then((res) => applyAuthoritativeSession(res.session, true))
          .catch(() => {});
      } else {
        shouldPlayWhenReadyRef.current = false;
        setIsPlaying(false);
      }
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('error', onAudioError);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    const driftTimer = window.setInterval(() => {
      const curr = sessionRef.current;
      if (!curr || curr.status !== 'active' || curr.playback_state !== 'playing') return;
      if (audio.paused || audio.readyState < 2) return;

      const targetMs = computeTargetPositionMs(curr);
      const localMs = audio.currentTime * 1000;
      const driftMs = targetMs - localMs; // + ise gerideyiz, - ise ilerideyiz
      const absDrift = Math.abs(driftMs);

      if (absDrift <= 300) {
        // 0–300 ms: müdahale etme, hızı normale al
        if (audio.playbackRate !== 1.0) audio.playbackRate = 1.0;
        if (syncStatus === 'syncing') setSyncStatus('listening');
      } else if (absDrift <= 1000) {
        // 300–1000 ms: yumuşak hız düzeltmesi yap (atlatma olmadan!)
        audio.playbackRate = driftMs > 0 ? 1.045 : 0.955;
      } else {
        // > 1000 ms: doğru ortak konuma doğrudan eşitle
        setSyncStatus('syncing');
        audio.playbackRate = 1.0;
        try {
          const maxSec = Number.isFinite(audio.duration) && audio.duration > 1 ? audio.duration - 0.5 : targetMs / 1000;
          audio.currentTime = Math.max(0, Math.min(maxSec, targetMs / 1000));
        } catch {
          // ignore
        }
        window.setTimeout(() => setSyncStatus('listening'), 400);
      }
    }, 1200);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('error', onAudioError);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      window.clearInterval(driftTimer);
    };
  }, [ensureAudioElement, computeTargetPositionMs, applyAuthoritativeSession, syncStatus, showToast]);

  // Aramadan Mesajlaşmaya & Mesajlaşmadan Aramaya Kesintisiz Oturum Geçişi (Aynı sessionId!)
  useEffect(() => {
    const prevCall = prevCallRef.current;
    const currSess = sessionRef.current;

    if (activeCall && !activeCall.isGroup) {
      // Mesajlaşmadan aramaya geçildi -> aynı sessionId'yi call moduna taşı (kesme!)
      if (
        currSess &&
        currSess.status !== 'ended' &&
        currSess.conversation_id === activeCall.conversationId &&
        currSess.source_mode !== 'call'
      ) {
        void applySharedListeningCommand(currSess.id, 'switch_mode', { source_mode: 'call' })
          .then((r) => setSession(r.session))
          .catch(() => {});
      }
      setContinueAfterCallPrompt(false);
      prevCallRef.current = {
        callId: activeCall.callId,
        conversationId: activeCall.conversationId,
        isGroup: activeCall.isGroup,
      };
    } else if (prevCall && !prevCall.isGroup && !activeCall) {
      // Arama kapandı -> ortak müzik oturumu hâlâ aktifse KESME, mesajlaşmada devam etmeyi sor!
      if (
        currSess &&
        currSess.status !== 'ended' &&
        currSess.conversation_id === prevCall.conversationId
      ) {
        setContinueAfterCallPrompt(true);
        void applySharedListeningCommand(currSess.id, 'switch_mode', { source_mode: 'chat' })
          .then((r) => setSession(r.session))
          .catch(() => {});
      }
      prevCallRef.current = null;
    }
  }, [activeCall]);

  // ============================================================================
  // KAMUSAL AKSİYONLAR
  // ============================================================================

  const playSoloTrack = useCallback(
    async (track: MusicTrack) => {
      const audio = ensureAudioElement();
      setSession(null);
      const bestTrack = await upgradeTrackToFullLengthIfAvailable(track);
      setSoloTrack(bestTrack);
      const resolved = await resolveTrackStream(bestTrack);
      setStreamIsFullLength(resolved.isFullLength);
      setStreamSourceLabel(resolved.sourceLabel);
      setDurationMs(resolved.durationMs || bestTrack.durationMs);
      if (!resolved.url) {
        showToast(resolved.reasonIfUnavailable || 'Bu parça oynatılamıyor.');
        return;
      }
      fallbackUrlsRef.current = [...(resolved.fallbackUrls || [])];
      loadedTrackKeyRef.current = `${bestTrack.provider}:${bestTrack.id}:${resolved.url}`;
      shouldPlayWhenReadyRef.current = true;
      pendingSeekSecRef.current = 0;
      audio.src = resolved.url;
      audio.load();
      audio.volume = musicVolume;
      await audio.play().catch(() => {});
      setIsPlaying(true);
      if (user?.id) {
        void recordRecentTrack(user.id, bestTrack).then(setRecentTracks);
      }
    },
    [ensureAudioElement, musicVolume, showToast, user?.id]
  );

  const startSharedTrack = useCallback(
    async (params: {
      conversationId: string;
      peer: PeerMiniInfo;
      sourceMode: SharedSourceMode;
      track: MusicTrack;
      chatThemeId?: ChatThemeId;
    }) => {
      setSyncStatus('connecting');
      setPeerInfo(params.peer);
      if (params.chatThemeId) setActiveChatThemeId(params.chatThemeId);

      // Ön izleme parçaysa ortak oturumu başlatmadan önce tam uzunlukta sürümünü otomatik bul & eşleştir!
      const [upgradedTrack] = await Promise.all([
        upgradeTrackToFullLengthIfAvailable(params.track),
        calibrateServerClock(),
      ]);

      const res = await createOrInviteSharedListening({
        conversationId: params.conversationId,
        peerUserId: params.peer.id,
        sourceMode: params.sourceMode,
        track: upgradedTrack,
        queueTracks: [upgradedTrack],
      });
      leftSessionIdsRef.current.delete(res.session.id);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      lastProcessedSeqRef.current = -1;
      applyAuthoritativeSession(res.session, true);
      void fetchSessionQueue(res.session.id).then(setQueue);

      if (res.session.status === 'waiting') {
        showToast(`@${params.peer.username} kullanıcısına Beraber Dinle daveti gönderildi.`);
      } else {
        showToast(
          upgradedTrack.isFullLength && !params.track.isFullLength
            ? `"${upgradedTrack.title}" tam uzunlukta sürümüyle ortak oynatıcıda başlatıldı.`
            : `"${upgradedTrack.title}" ortak oynatıcıda başlatıldı.`
        );
      }
    },
    [calibrateServerClock, applyAuthoritativeSession, showToast]
  );

  const startSharedPlaylist = useCallback(
    async (params: {
      conversationId: string;
      peer: PeerMiniInfo;
      sourceMode: SharedSourceMode;
      playlist: MusicPlaylist;
      chatThemeId?: ChatThemeId;
    }) => {
      const rawTracks = params.playlist.items.map((i) => i.track);
      if (rawTracks.length === 0) {
        showToast('Bu çalma listesinde henüz şarkı yok.');
        return;
      }
      setSyncStatus('connecting');
      setPeerInfo(params.peer);
      if (params.chatThemeId) setActiveChatThemeId(params.chatThemeId);

      // İlk parçayı hemen tam uzunlukta sürümüne yükselt; diğerlerini sıraya aktar (her biri çalarken de otomatik yükseltilir)
      const [firstUpgraded] = await Promise.all([
        upgradeTrackToFullLengthIfAvailable(rawTracks[0]),
        calibrateServerClock(),
      ]);
      const tracks = [firstUpgraded, ...rawTracks.slice(1)];

      const res = await createOrInviteSharedListening({
        conversationId: params.conversationId,
        peerUserId: params.peer.id,
        sourceMode: params.sourceMode,
        track: tracks[0],
        queueTracks: tracks,
        playlistId: params.playlist.id,
        playlistTitle: params.playlist.title,
      });
      leftSessionIdsRef.current.delete(res.session.id);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      lastProcessedSeqRef.current = -1;
      applyAuthoritativeSession(res.session, true);
      void fetchSessionQueue(res.session.id).then(setQueue);

      if (res.session.status === 'waiting') {
        showToast(
          `@${params.peer.username} kullanıcısına "${params.playlist.title}" için Beraber Dinle daveti gönderildi.`
        );
      } else {
        showToast(`"${params.playlist.title}" birlikte çalınıyor.`);
      }
    },
    [calibrateServerClock, applyAuthoritativeSession, showToast]
  );

  const attachToConversationIfActive = useCallback(
    async (conversationId: string, peer: PeerMiniInfo, chatThemeId?: ChatThemeId) => {
      if (chatThemeId) setActiveChatThemeId(chatThemeId);
      if (sessionRef.current?.conversation_id === conversationId && sessionRef.current.status !== 'ended') {
        setPeerInfo(peer);
        return;
      }
      const existing = await fetchActiveSessionForConversation(conversationId, user?.id).catch(() => null);
      if (existing && existing.status === 'active' && !leftSessionIdsRef.current.has(existing.id)) {
        setPeerInfo(peer);
        await calibrateServerClock();
        lastProcessedSeqRef.current = -1;
        applyAuthoritativeSession(existing, true);
        void fetchSessionQueue(existing.id).then(setQueue);
      }
    },
    [calibrateServerClock, applyAuthoritativeSession]
  );

  const acceptInvite = useCallback(
    async (invite: MusicInvite) => {
      await calibrateServerClock();
      const res = await respondSharedListeningInvite(invite.id, true);
      setPendingInvites((prev) => prev.filter((x) => x.id !== invite.id));
      if (res.session) {
        leftSessionIdsRef.current.delete(res.session.id);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
        if (invite.inviter) {
          setPeerInfo({
            id: invite.inviter.id,
            username: invite.inviter.username,
            display_name: invite.inviter.display_name,
            avatar_url: invite.inviter.avatar_url ?? null,
          });
        }
        lastProcessedSeqRef.current = -1;
        applyAuthoritativeSession(res.session, true);
        void fetchSessionQueue(res.session.id).then(setQueue);
        showToast('Beraber Dinle başladı! İki tarafta eşit kontrol aktif.');
      }
    },
    [calibrateServerClock, applyAuthoritativeSession, showToast]
  );

  const declineInvite = useCallback(async (inviteId: string) => {
    await respondSharedListeningInvite(inviteId, false).catch(() => {});
    setPendingInvites((prev) => prev.filter((x) => x.id !== inviteId));
  }, []);

  const togglePlayPause = useCallback(async () => {
    const curr = sessionRef.current;
    const audio = audioRef.current;
    if (!curr) {
      if (!audio || !soloTrack) return;
      if (audio.paused) {
        await audio.play().catch(() => {});
        setIsPlaying(true);
      } else {
        audio.pause();
        setIsPlaying(false);
      }
      return;
    }

    if (curr.playback_state === 'playing' && audio && audio.paused && audio.src) {
      shouldPlayWhenReadyRef.current = true;
      const targetSec = Math.max(0, computeTargetPositionMs(curr) / 1000);
      try {
        if (audio.readyState >= 1) audio.currentTime = targetSec;
        else pendingSeekSecRef.current = targetSec;
      } catch {
        // ignore
      }
      await audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setSyncStatus('listening');
        })
        .catch(() => {});
      return;
    }

    const posMs = audio ? Math.round(audio.currentTime * 1000) : curr.position_ms;
    const cmd = curr.playback_state === 'playing' ? 'pause' : 'play';
    const res = await applySharedListeningCommand(curr.id, cmd, { position_ms: posMs });
    serverOffsetMsRef.current = res.serverTimeMs - Date.now();
    applyAuthoritativeSession(res.session, false);
  }, [soloTrack, applyAuthoritativeSession, computeTargetPositionMs]);

  const seekToMs = useCallback(
    async (ms: number) => {
      const clamped = Math.max(0, Math.round(ms));
      const curr = sessionRef.current;
      const audio = audioRef.current;
      setPositionMs(clamped);
      if (!curr) {
        if (audio) audio.currentTime = clamped / 1000;
        return;
      }
      const res = await applySharedListeningCommand(curr.id, 'seek', { position_ms: clamped });
      leftSessionIdsRef.current.delete(res.session.id);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      applyAuthoritativeSession(res.session, true);
    },
    [applyAuthoritativeSession]
  );

  const skipNext = useCallback(async () => {
    const curr = sessionRef.current;
    if (!curr) return;
    const res = await applySharedListeningCommand(curr.id, 'skip_next');
    serverOffsetMsRef.current = res.serverTimeMs - Date.now();
    applyAuthoritativeSession(res.session, true);
  }, [applyAuthoritativeSession]);

  const skipPrev = useCallback(async () => {
    const curr = sessionRef.current;
    if (!curr) return;
    const res = await applySharedListeningCommand(curr.id, 'skip_prev');
    serverOffsetMsRef.current = res.serverTimeMs - Date.now();
    applyAuthoritativeSession(res.session, true);
  }, [applyAuthoritativeSession]);

  const jumpToQueueIndex = useCallback(
    async (idx: number) => {
      const curr = sessionRef.current;
      if (!curr) return;
      const res = await applySharedListeningCommand(curr.id, 'jump_index', { index: idx });
      leftSessionIdsRef.current.delete(res.session.id);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      applyAuthoritativeSession(res.session, true);
    },
    [applyAuthoritativeSession]
  );

  const addToQueue = useCallback(
    async (track: MusicTrack) => {
      const curr = sessionRef.current;
      if (!curr) {
        showToast('Sıraya eklemek için önce Beraber Dinle başlat.');
        return;
      }
      const upgraded = await upgradeTrackToFullLengthIfAvailable(track);
      const res = await applySharedListeningCommand(curr.id, 'queue_add', { track: upgraded });
      setSession(res.session);
      void fetchSessionQueue(curr.id).then(setQueue);
      showToast(`"${upgraded.title}" ortak sıraya eklendi.`);
    },
    [showToast]
  );

  const removeFromQueue = useCallback(
    async (queueItemId: string) => {
      const curr = sessionRef.current;
      if (!curr) return;
      try {
        const res = await applySharedListeningCommand(curr.id, 'queue_remove', {
          queue_item_id: queueItemId,
        });
        setSession(res.session);
        void fetchSessionQueue(curr.id).then(setQueue);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Sıradan silinemedi.');
      }
    },
    [showToast]
  );

  const getLivePositionMs = useCallback((): number => {
    const audio = audioRef.current;
    if (audio && audio.getAttribute('src') && Number.isFinite(audio.currentTime)) {
      return Math.max(0, Math.round(audio.currentTime * 1000));
    }
    return positionMs;
  }, [positionMs]);

  const changeTrack = useCallback(
    async (track: MusicTrack) => {
      const audio = ensureAudioElement();
      const curr = sessionRef.current;

      // Önceki bekleyen akış/zamanlayıcı yarışlarını hemen temizle
      audioEpochRef.current += 1;
      if (scheduledPlayTimerRef.current) {
        window.clearTimeout(scheduledPlayTimerRef.current);
        scheduledPlayTimerRef.current = null;
      }
      loadedTrackKeyRef.current = null;
      pendingSeekSecRef.current = 0;
      setPositionMs(0);

      try {
        audio.pause();
      } catch {
        // ignore
      }

      const upgraded = await upgradeTrackToFullLengthIfAvailable(track).catch(() => track);

      if (!curr || curr.status === 'ended') {
        await playSoloTrack(upgraded);
        showToast(`"${upgraded.title}" çalınıyor.`);
        return;
      }

      leftSessionIdsRef.current.delete(curr.id);
      try {
        const res = await applySharedListeningCommand(curr.id, 'set_track', {
          track: upgraded,
        });
        serverOffsetMsRef.current = res.serverTimeMs - Date.now();
        lastProcessedSeqRef.current = -1;
        applyAuthoritativeSession(res.session, true);
        void fetchSessionQueue(curr.id).then(setQueue);
        showToast(`Şarkı "${upgraded.title}" olarak değiştirildi.`);
      } catch (err) {
        // Eski oturum kapandıysa ve karşı taraf bilgisi varsa yeni oturumla kesintisiz devam et
        if (peerInfo && curr.conversation_id) {
          await startSharedTrack({
            conversationId: curr.conversation_id,
            peer: peerInfo,
            sourceMode: curr.source_mode,
            track: upgraded,
            chatThemeId: activeChatThemeId,
          });
          return;
        }
        throw err;
      }
    },
    [
      ensureAudioElement,
      playSoloTrack,
      applyAuthoritativeSession,
      showToast,
      peerInfo,
      startSharedTrack,
      activeChatThemeId,
    ]
  );

  const leaveSharedSession = useCallback(async () => {
    const curr = sessionRef.current;
    audioEpochRef.current += 1;
    shouldPlayWhenReadyRef.current = false;
    pendingSeekSecRef.current = null;
    fallbackUrlsRef.current = [];
    if (scheduledPlayTimerRef.current) {
      window.clearTimeout(scheduledPlayTimerRef.current);
      scheduledPlayTimerRef.current = null;
    }
    if (curr) {
      leftSessionIdsRef.current.add(curr.id);
    }
    sessionRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    loadedTrackKeyRef.current = null;
    setIsPlaying(false);
    setPositionMs(0);
    setDurationMs(0);
    setFullPlayerOpen(false);
    setContinueAfterCallPrompt(false);
    setSoloTrack(null);
    setSession(null);
    setQueue([]);
    setParticipants([]);
    setSyncStatus('ended');

    if (curr) {
      await applySharedListeningCommand(curr.id, 'leave').catch(() => {});
    }
  }, []);

  const toggleLike = useCallback(
    async (track: MusicTrack) => {
      if (!user?.id) return;
      const next = await toggleLikedTrack(user.id, track);
      setLikedTracks(next);
    },
    [user?.id]
  );

  const openMusicPanel = useCallback((target: SharedPanelTarget) => {
    setPanelTarget(target);
    if (target.chatThemeId) setActiveChatThemeId(target.chatThemeId);
  }, []);

  const closeMusicPanel = useCallback(() => {
    setPanelTarget(null);
  }, []);

  const confirmContinueAfterCall = useCallback(() => {
    setContinueAfterCallPrompt(false);
    showToast('Ortak müzik oturumu mesajlaşma modunda devam ediyor.');
  }, [showToast]);

  const endAfterCallPrompt = useCallback(async () => {
    setContinueAfterCallPrompt(false);
    await leaveSharedSession();
  }, [leaveSharedSession]);

  const currentTrack = session?.current_track || soloTrack;
  const isSoloMode = !session && Boolean(soloTrack);

  const value = useMemo<SharedListeningContextValue>(
    () => ({
      session,
      isSoloMode,
      currentTrack,
      queue,
      participants,
      peerInfo,
      syncStatus,
      isPlaying,
      positionMs,
      durationMs: durationMs || currentTrack?.durationMs || 0,
      getLivePositionMs,
      streamIsFullLength,
      streamSourceLabel,
      musicVolume,
      autoDuckInCall,
      setMusicVolume,
      setAutoDuckInCall,
      likedTracks,
      recentTracks,
      myPlaylists,
      refreshLibraryAndPlaylists,
      toggleLike,
      pendingInvites,
      acceptInvite,
      declineInvite,
      systemToast,
      clearSystemToast: () => setSystemToast(null),
      continueAfterCallPrompt,
      confirmContinueAfterCall,
      endAfterCallPrompt,
      panelTarget,
      openMusicPanel,
      closeMusicPanel,
      fullPlayerOpen,
      setFullPlayerOpen,
      playSoloTrack,
      changeTrack,
      startSharedTrack,
      startSharedPlaylist,
      attachToConversationIfActive,
      togglePlayPause,
      seekToMs,
      skipNext,
      skipPrev,
      jumpToQueueIndex,
      addToQueue,
      removeFromQueue,
      leaveSharedSession,
      activeChatThemeId,
    }),
    [
      session,
      isSoloMode,
      currentTrack,
      queue,
      participants,
      peerInfo,
      syncStatus,
      isPlaying,
      positionMs,
      durationMs,
      getLivePositionMs,
      streamIsFullLength,
      streamSourceLabel,
      musicVolume,
      autoDuckInCall,
      setMusicVolume,
      setAutoDuckInCall,
      likedTracks,
      recentTracks,
      myPlaylists,
      refreshLibraryAndPlaylists,
      toggleLike,
      pendingInvites,
      acceptInvite,
      declineInvite,
      systemToast,
      continueAfterCallPrompt,
      confirmContinueAfterCall,
      endAfterCallPrompt,
      panelTarget,
      openMusicPanel,
      closeMusicPanel,
      fullPlayerOpen,
      playSoloTrack,
      changeTrack,
      startSharedTrack,
      startSharedPlaylist,
      attachToConversationIfActive,
      togglePlayPause,
      seekToMs,
      skipNext,
      skipPrev,
      jumpToQueueIndex,
      addToQueue,
      removeFromQueue,
      leaveSharedSession,
      activeChatThemeId,
    ]
  );

  return (
    <SharedListeningContext.Provider value={value}>{children}</SharedListeningContext.Provider>
  );
}

export function useSharedListening(): SharedListeningContextValue {
  const ctx = useContext(SharedListeningContext);
  if (!ctx) throw new Error('useSharedListening must be used within SharedListeningProvider');
  return ctx;
}
