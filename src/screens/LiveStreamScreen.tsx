import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  BadgeCheck,
  BarChart3,
  ChevronDown,
  Clock,
  Crown,
  Disc3,
  Eye,
  Gamepad2,
  Gift,
  Headphones,
  Heart,
  LayoutGrid,
  ListChecks,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  MoreHorizontal,
  Music2,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Share2,
  Shield,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Star,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ShareToChatSheet } from '../components/messaging/ShareToChatSheet';
import { VoiceEffectsSheet } from '../components/messaging/VoiceEffectsSheet';
import { BottomSheet } from '../components/social/BottomSheet';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { useLiveSession } from '../context/LiveSessionContext';
import { useHorizontalSwipeNav } from '../hooks/useHorizontalSwipeNav';
import {
  startUnifiedScreenShare,
  type ActiveScreenShareHandle,
} from '../utils/nativeScreenShare';
import { LiveCallVoiceEngine } from '../services/liveCallVoiceFx';
import {
  LIVE_CATEGORIES,
  LIVE_EFFECTS,
  LIVE_GIFTS,
  LIVE_VISIBILITY_OPTIONS,
  MAX_LIVE_GUESTS,
  createLiveDirectoryBroadcaster,
  createLiveRoomId,
  formatLiveCount,
  formatLiveDuration,
  joinLiveRoomChannel,
  type LiveCommentItem,
  type LiveEffectId,
  type LiveGiftDef,
  type LiveGuestRequest,
  type LiveGuestSlot,
  type LiveLayoutMode,
  type LiveMusicState,
  type LivePoll,
  type LiveStreamMeta,
  type LiveViewerPresence,
  type LiveVisibility,
} from '../services/liveStreamService';
import { getWebRtcIceConfig } from '../services/messagingAdapters';
import {
  notifyFollowersLiveMissed,
  notifyFollowersLiveStarted,
} from '../services/notificationsService';
import { followUser, unfollowUser } from '../services/socialService';
import { supabase } from '../services/supabaseClient';
import type { VoiceEffectDef } from '../services/voiceEffects';
import '../styles/live-stream.css';
import type { NoteMusicTrack } from '../types/messaging';
import type { MediaFilterName } from '../types/social';
import { MEDIA_FILTER_LIST, getMediaFilter, getMediaFiltersForUser } from '../utils/mediaFilters';
import { hasCreatorFeatures } from '../services/creatorService';
import { CreatorTextStyleTrigger } from '../components/social/CreatorTextStylePicker';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  parseCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../utils/creatorTextStyleCodec';
import { resolveAvatarUrl } from '../utils/socialUtils';

const QUICK_EMOJIS = ['🩵', '🌸', '🔥', '😍', '👏', '😂', '✨', '🎉', '🙌', '👀'];

type ActiveModal =
  | null
  | 'studio'
  | 'guests'
  | 'viewers'
  | 'chat_mgmt'
  | 'moderators'
  | 'analytics'
  | 'goals'
  | 'events'
  | 'settings'
  | 'title'
  | 'category'
  | 'visibility'
  | 'gifts'
  | 'more'
  | 'end_confirm'
  | 'summary'
  | 'viewer_info'
  | 'viewer_supporters';

type StripTool = null | 'filters' | 'effects' | 'layout' | 'emojis';

interface FloatingHeart {
  id: string;
  emoji: string;
  offsetX: number;
}

/**
 * İzole süre sayacı: ana LiveStreamScreen bileşenini her saniye yeniden render etmez -> sıfır kasma!
 */
const LiveDurationClock = memo(function LiveDurationClock({
  startedAt,
  active,
}: {
  startedAt: string;
  active: boolean;
}) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const iv = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [active]);
  return <>{formatLiveDuration(startedAt, tick)}</>;
});

/**
 * Konuk video kutucuğu: stream değişmedikçe srcObject'e dokunmaz -> takılmasız çoklu konuk yayını.
 */
const GuestVideoTile = memo(function GuestVideoTile({
  guest,
  stream,
  isSelf,
  isHostControl,
  mutedPlayback,
  onToggleMuteGuest,
  onRemoveGuest,
}: {
  guest: LiveGuestSlot;
  stream?: MediaStream;
  isSelf: boolean;
  isHostControl: boolean;
  mutedPlayback: boolean;
  onToggleMuteGuest?: (userId: string) => void;
  onRemoveGuest?: (userId: string) => void;
}) {
  const vidRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = vidRef.current;
    if (!el) return;
    if (stream && el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else if (!stream) {
      el.srcObject = null;
    }
  }, [stream]);

  return (
    <div className="reka-live-tile">
      {stream ? (
        <video
          ref={vidRef}
          className={`reka-live-video ${isSelf ? 'reka-live-video--mirror' : ''}`}
          autoPlay
          playsInline
          muted={isSelf || mutedPlayback || Boolean(guest.muted)}
        />
      ) : (
        <div className="reka-live-cam-off" style={{ gap: 6 }}>
          <RekaAvatar
            src={guest.avatarUrl}
            displayName={guest.displayName}
            username={guest.username}
            size={48}
          />
          <span style={{ fontSize: '0.72rem' }}>Bağlanıyor...</span>
        </div>
      )}

      <div className="reka-live-tile-label">
        <span className="reka-live-tile-role">{isSelf ? 'Sen' : 'Konuk'}</span>
        <span>@{guest.username}</span>
        {guest.muted && <MicOff size={11} />}
      </div>

      {isHostControl && !isSelf && (
        <div className="reka-live-tile-actions">
          <button
            type="button"
            className="reka-live-tile-mini-btn"
            onClick={() => onToggleMuteGuest?.(guest.userId)}
            aria-label={guest.muted ? 'Konuğun sesini aç' : 'Konuğu sustur'}
          >
            {guest.muted ? <MicOff size={13} /> : <Mic size={13} />}
          </button>
          <button
            type="button"
            className="reka-live-tile-mini-btn"
            onClick={() => onRemoveGuest?.(guest.userId)}
            aria-label="Konuğu çıkar"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
});

export function LiveStreamScreen() {
  const { session, minimizeLive, expandLive, closeLiveSession } = useLiveSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const paramStreamId = session?.mode === 'viewer' ? session.streamId : undefined;
  const initialStreamMeta = session?.initialStreamMeta || null;
  const isMinimized = Boolean(session?.minimized);

  const isViewerRoute = Boolean(paramStreamId);

  const [phase, setPhase] = useState<'setup' | 'countdown' | 'host_live' | 'viewer' | 'ended'>(
    () => (isViewerRoute ? 'viewer' : 'setup')
  );
  const [countdownVal, setCountdownVal] = useState(3);

  // Kurulum & canlı meta durumu
  const [roomId, setRoomId] = useState<string>(() => paramStreamId || '');
  const [title, setTitle] = useState(initialStreamMeta?.title || 'Yeni Proje Üzerine Sohbet 🩵');
  const [category, setCategory] = useState<string>(initialStreamMeta?.category || 'Sohbet');
  const [visibility, setVisibility] = useState<LiveVisibility>(
    initialStreamMeta?.visibility || 'public'
  );
  const [filterName, setFilterName] = useState<MediaFilterName>(
    (initialStreamMeta?.filterName as MediaFilterName) || 'none'
  );
  const [effectId, setEffectId] = useState<LiveEffectId>(initialStreamMeta?.effectId || 'none');
  const [layoutMode, setLayoutMode] = useState<LiveLayoutMode>(
    initialStreamMeta?.layoutMode || 'full'
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrorVideo, setMirrorVideo] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [cleanMode, setCleanMode] = useState(false);

  // Canlı yönetim ayarları
  const [chatEnabled, setChatEnabled] = useState(true);
  const [slowModeSec, setSlowModeSec] = useState(0);
  const [giftsEnabled, setGiftsEnabled] = useState(true);
  const [moderators, setModerators] = useState<string[]>([]);
  const [mutedUserIds, setMutedUserIds] = useState<string[]>([]);
  const [kickedUserIds, setKickedUserIds] = useState<string[]>([]);
  const [pinnedComment, setPinnedComment] = useState<LiveStreamMeta['pinnedComment']>(
    initialStreamMeta?.pinnedComment || null
  );
  const [liveTextStyle, setLiveTextStyle] = useState<CreatorInlineTextStyle>({});
  const [goal, setGoal] = useState<LiveStreamMeta['goal']>(
    initialStreamMeta?.goal || {
      title: '100 Beğeni Hedefi',
      target: 100,
      current: 0,
      kind: 'likes',
    }
  );
  const [poll, setPoll] = useState<LivePoll | null>(initialStreamMeta?.poll || null);
  const [votedPollIds, setVotedPollIds] = useState<Record<string, string>>({});

  // Canlı akış verileri
  const [streamMeta, setStreamMeta] = useState<LiveStreamMeta | null>(initialStreamMeta);
  const [startedAt, setStartedAt] = useState<string>(
    initialStreamMeta?.startedAt || new Date().toISOString()
  );
  const [endedAtMs, setEndedAtMs] = useState<number | null>(null);
  const [viewers, setViewers] = useState<LiveViewerPresence[]>([]);
  const [peakViewers, setPeakViewers] = useState(0);
  const [likeCount, setLikeCount] = useState(initialStreamMeta?.likeCount || 0);
  const [giftCount, setGiftCount] = useState(initialStreamMeta?.giftCount || 0);
  const [supporters, setSupporters] = useState<
    Record<string, { username: string; displayName: string; avatarUrl: string | null; points: number }>
  >({});
  const [comments, setComments] = useState<LiveCommentItem[]>([]);
  const [draftComment, setDraftComment] = useState('');
  const [lastSentAt, setLastSentAt] = useState(0);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const [giftBanner, setGiftBanner] = useState<{
    id: string;
    username: string;
    avatarUrl: string | null;
    gift: LiveGiftDef;
  } | null>(null);

  // Çoklu Konuk (4 kişiye kadar) & Eşzamanlı Şarkı Çal durumları
  const [guests, setGuests] = useState<LiveGuestSlot[]>(initialStreamMeta?.guests || []);
  const [guestRequests, setGuestRequests] = useState<LiveGuestRequest[]>([]);
  const [incomingGuestInvite, setIncomingGuestInvite] = useState<{
    hostId: string;
    hostUsername: string;
  } | null>(null);
  const [guestRequestPending, setGuestRequestPending] = useState(false);
  const [isActiveGuest, setIsActiveGuest] = useState(false);
  const [guestMicEnabled, setGuestMicEnabled] = useState(true);
  const [guestCamEnabled, setGuestCamEnabled] = useState(true);
  const [guestStreams, setGuestStreams] = useState<Record<string, MediaStream>>({});

  const [eventsTab, setEventsTab] = useState<'poll' | 'music'>('poll');
  const [liveMusic, setLiveMusic] = useState<LiveMusicState | null>(
    initialStreamMeta?.liveMusic || null
  );
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [localMusicMuted, setLocalMusicMuted] = useState(false);
  // Hoparlör yankı koruması: yayıncıda yerel sesi çok kısık tutar ve konuşurken otomatik kısar (sıfır yankı!)
  const [speakerEchoGuard, setSpeakerEchoGuard] = useState(true);

  // Canlı ekran paylaşımı (ana ekran paylaşım + sağda minik kamera kutusu)
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [hostScreenSharing, setHostScreenSharing] = useState(
    Boolean(initialStreamMeta?.screenSharing)
  );
  const [hostScreenTrackId, setHostScreenTrackId] = useState<string | null>(
    initialStreamMeta?.screenTrackId || null
  );

  // Sürüklenebilir Mini PiP pencere konumu
  const [pipPos, setPipPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== 'undefined' ? Math.max(12, window.innerWidth - 138) : 220,
    y: 88,
  }));
  const pipDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // İzleyici özel durumları
  const [isFollowingHost, setIsFollowingHost] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [viewerConnected, setViewerConnected] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Canlı ses efektleri ve uygulama içi paylaşım
  const [voiceFxOpen, setVoiceFxOpen] = useState(false);
  const [activeVoiceEffectId, setActiveVoiceEffectId] = useState<string | null>(null);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);

  // Modallar ve geçici formlar
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [stripTool, setStripTool] = useState<StripTool>(null);
  const [selectedComment, setSelectedComment] = useState<LiveCommentItem | null>(null);
  const [titleDraft, setTitleDraft] = useState(title);
  const [pinDraft, setPinDraft] = useState('');
  const [goalTitleDraft, setGoalTitleDraft] = useState('100 Beğeni Hedefi');
  const [goalTargetDraft, setGoalTargetDraft] = useState('100');
  const [goalKindDraft, setGoalKindDraft] = useState<'likes' | 'gifts'>('likes');
  const [pollQuestionDraft, setPollQuestionDraft] = useState('');
  const [pollOpt1Draft, setPollOpt1Draft] = useState('Evet 🩵');
  const [pollOpt2Draft, setPollOpt2Draft] = useState('Hayır');
  const [toast, setToast] = useState<string | null>(null);

  // Medya & WebRTC ref'leri
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteHostStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const remoteScreenStreamRef = useRef<MediaStream | null>(null);
  const screenHandleRef = useRef<ActiveScreenShareHandle | null>(null);
  const hostScreenSharingRef = useRef(hostScreenSharing);
  const hostScreenTrackIdRef = useRef<string | null>(hostScreenTrackId);
  const viewerVideoTracksRef = useRef<MediaStreamTrack[]>([]);
  const viewerAudioTracksRef = useRef<MediaStreamTrack[]>([]);
  const guestLocalStreamRef = useRef<MediaStream | null>(null);
  const liveMusicAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveVoiceFxRef = useRef<LiveCallVoiceEngine | null>(null);
  const activeVoiceEffectRef = useRef<VoiceEffectDef | null>(null);
  const micEnabledRef = useRef(true);
  const camEnabledRef = useRef(true);
  const guestMicEnabledRef = useRef(true);
  const guestCamEnabledRef = useRef(true);
  const isActiveGuestRef = useRef(false);
  const guestsRef = useRef<LiveGuestSlot[]>(guests);
  const likeCountRef = useRef(likeCount);
  const giftCountRef = useRef(giftCount);
  const viewerCountRef = useRef(0);
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const meshSendPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const meshRecvPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const meshPendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const roomRef = useRef<ReturnType<typeof joinLiveRoomChannel> | null>(null);
  const directoryRef = useRef<ReturnType<typeof createLiveDirectoryBroadcaster> | null>(null);
  const joinedViewerIdsRef = useRef<Set<string>>(new Set());
  const liveNotifMetaRef = useRef<{ notified: boolean; followerIds: string[] }>({
    notified: false,
    followerIds: [],
  });
  const commentsEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    likeCountRef.current = likeCount;
  }, [likeCount]);

  useEffect(() => {
    giftCountRef.current = giftCount;
  }, [giftCount]);

  useEffect(() => {
    viewerCountRef.current = viewers.filter((v) => v.role === 'viewer').length;
  }, [viewers]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  useEffect(() => {
    camEnabledRef.current = camEnabled;
  }, [camEnabled]);

  useEffect(() => {
    guestMicEnabledRef.current = guestMicEnabled;
    guestLocalStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = guestMicEnabled;
    });
  }, [guestMicEnabled]);

  useEffect(() => {
    guestCamEnabledRef.current = guestCamEnabled;
    guestLocalStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = guestCamEnabled;
    });
  }, [guestCamEnabled]);

  useEffect(() => {
    isActiveGuestRef.current = isActiveGuest;
  }, [isActiveGuest]);

  useEffect(() => {
    guestsRef.current = guests;
  }, [guests]);

  useEffect(() => {
    hostScreenSharingRef.current = hostScreenSharing;
  }, [hostScreenSharing]);

  useEffect(() => {
    hostScreenTrackIdRef.current = hostScreenTrackId;
  }, [hostScreenTrackId]);

  const rebuildViewerStreams = useCallback(() => {
    const videos = viewerVideoTracksRef.current.filter((t) => t.readyState === 'live');
    const audios = viewerAudioTracksRef.current.filter((t) => t.readyState === 'live');

    let screenTrack: MediaStreamTrack | null = null;
    let camTrack: MediaStreamTrack | null = null;

    if (hostScreenSharingRef.current) {
      if (hostScreenTrackIdRef.current) {
        screenTrack = videos.find((v) => v.id === hostScreenTrackIdRef.current) || null;
      }
      if (!screenTrack && videos.length >= 2) {
        screenTrack = videos[videos.length - 1];
      }
      camTrack = videos.find((v) => v !== screenTrack) || videos[0] || null;
    } else {
      camTrack = videos[0] || null;
    }

    const camStream = new MediaStream();
    if (camTrack) camStream.addTrack(camTrack);
    audios.forEach((a) => camStream.addTrack(a));
    remoteHostStreamRef.current = camStream;
    if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== camStream) {
      remoteVideoRef.current.srcObject = camStream;
      void remoteVideoRef.current.play().catch(() => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.muted = true;
          setViewerMuted(true);
          void remoteVideoRef.current.play().catch(() => {});
        }
      });
    }

    if (screenTrack) {
      const scrStream = new MediaStream([screenTrack]);
      remoteScreenStreamRef.current = scrStream;
      if (screenVideoRef.current && screenVideoRef.current.srcObject !== scrStream) {
        screenVideoRef.current.srcObject = scrStream;
        void screenVideoRef.current.play().catch(() => {});
      }
    } else {
      remoteScreenStreamRef.current = null;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = null;
      }
    }
  }, []);

  useEffect(() => {
    if (isViewerRoute) {
      rebuildViewerStreams();
    }
  }, [isViewerRoute, hostScreenSharing, hostScreenTrackId, isMinimized, rebuildViewerStreams]);

  const myAvatarUrl = resolveAvatarUrl(profile);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Canlı yayın ekranından geri çıkınca (yayını bitirmeden) sürüklenebilir mini pencereye al
  const handleMinimizeToPip = useCallback(() => {
    if (phase === 'host_live' || phase === 'viewer') {
      setActiveModal(null);
      setStripTool(null);
      minimizeLive();
      if (location.pathname === '/create/live' || location.pathname.startsWith('/live/')) {
        navigate('/home', { replace: true });
      }
    } else {
      closeLiveSession();
      if (location.pathname === '/create/live' || location.pathname.startsWith('/live/')) {
        navigate('/home', { replace: true });
      }
    }
  }, [phase, minimizeLive, closeLiveSession, location.pathname, navigate]);

  const handleExpandFromPip = useCallback(() => {
    expandLive();
    if (phase === 'host_live' || !isViewerRoute) {
      if (location.pathname !== '/create/live') {
        navigate('/create/live');
      }
    } else if (roomId) {
      if (location.pathname !== `/live/${roomId}`) {
        navigate(`/live/${roomId}`);
      }
    }
  }, [expandLive, phase, isViewerRoute, roomId, location.pathname, navigate]);

  // Tarayıcı geri tuşuyla /create/live veya /live/:id dışına çıkılırsa yayını kesmeden PiP'e al
  const prevPathRef = useRef(location.pathname);
  useEffect(() => {
    const prevPath = prevPathRef.current;
    prevPathRef.current = location.pathname;
    const wasOnLiveRoute = prevPath === '/create/live' || prevPath.startsWith('/live/');
    const isOnLiveRoute =
      location.pathname === '/create/live' || location.pathname.startsWith('/live/');
    if (wasOnLiveRoute && !isOnLiveRoute && !isMinimized) {
      if (phase === 'host_live' || phase === 'viewer') {
        minimizeLive();
      } else {
        closeLiveSession();
      }
    }
  }, [location.pathname, isMinimized, phase, minimizeLive, closeLiveSession]);

  // Android donanımsal Geri tuşu: tam ekran canlı yayındayken yayını bitirmeden mini pencereye alır
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let removeHandle: (() => void) | null = null;
    void CapApp.addListener('backButton', () => {
      if (isMinimized) return;
      if (musicPickerOpen) {
        setMusicPickerOpen(false);
        return;
      }
      if (voiceFxOpen) {
        setVoiceFxOpen(false);
        return;
      }
      if (shareSheetOpen) {
        setShareSheetOpen(false);
        return;
      }
      if (activeModal) {
        setActiveModal(null);
        return;
      }
      if (stripTool) {
        setStripTool(null);
        return;
      }
      handleMinimizeToPip();
    }).then((h) => {
      removeHandle = () => {
        void h.remove();
      };
    });
    return () => {
      removeHandle?.();
    };
  }, [
    isMinimized,
    musicPickerOpen,
    voiceFxOpen,
    shareSheetOpen,
    activeModal,
    stripTool,
    handleMinimizeToPip,
  ]);

  // Kurulum aşamasında sağa/sola kaydırmayla ana menüye dön
  const setupSwipe = useHorizontalSwipeNav({
    enabled: phase === 'setup' && !isMinimized && !activeModal && !stripTool,
    onSwipeToRightPage: () => {
      closeLiveSession();
      navigate('/home', { state: { swipeEnter: 'from-right' } });
    },
    rightPageLabel: 'Ana menü →',
  });

  // Eşzamanlı canlı yayın şarkısı oynatıcısı (kısık arka plan sesi + yayıncıda hoparlör yankı koruması)
  useEffect(() => {
    if (phase !== 'host_live' && phase !== 'viewer') {
      if (liveMusicAudioRef.current) {
        liveMusicAudioRef.current.pause();
        liveMusicAudioRef.current.src = '';
      }
      return;
    }

    if (!liveMusic || !liveMusic.previewUrl) {
      if (liveMusicAudioRef.current) {
        liveMusicAudioRef.current.pause();
        liveMusicAudioRef.current.src = '';
      }
      return;
    }

    if (!liveMusicAudioRef.current) {
      liveMusicAudioRef.current = new Audio();
      liveMusicAudioRef.current.loop = true;
      liveMusicAudioRef.current.preload = 'auto';
    }
    const audio = liveMusicAudioRef.current;
    const baseVol = Math.max(0.04, Math.min(0.45, liveMusic.volume ?? 0.16));
    // Yayıncı hoparlörden dinliyorsa mikrofonun şarkıyı geri alıp yankı yapmaması için yerel sesi ekstra kısık tut
    const targetHostVol = speakerEchoGuard ? Math.min(0.075, baseVol * 0.45) : baseVol;
    audio.volume = localMusicMuted ? 0 : phase === 'host_live' ? targetHostVol : baseVol;

    const applySyncPosition = () => {
      if (!liveMusic.isPlaying) {
        audio.pause();
        if (Number.isFinite(liveMusic.pausedAtSec)) {
          try {
            audio.currentTime = Math.max(0, liveMusic.pausedAtSec);
          } catch {
            // ignore
          }
        }
        return;
      }

      const elapsedSec = Math.max(0, (Date.now() - liveMusic.startedAtMs) / 1000);
      const targetSec =
        Number.isFinite(audio.duration) && audio.duration > 1
          ? elapsedSec % audio.duration
          : elapsedSec;
      if (Math.abs(audio.currentTime - targetSec) > 1.4) {
        try {
          audio.currentTime = targetSec;
        } catch {
          // ignore
        }
      }
      void audio.play().catch(() => {});
    };

    if (audio.src !== liveMusic.previewUrl) {
      audio.src = liveMusic.previewUrl;
      audio.onloadedmetadata = applySyncPosition;
      applySyncPosition();
    } else {
      applySyncPosition();
    }
  }, [phase, liveMusic, localMusicMuted, speakerEchoGuard]);

  // Yayıncı konuşurken hoparlör müziğini otomatik kısarak (pasif RMS okuma — ses track'ine dokunmaz, sıfır cızırtı!) yankıyı tamamen kes
  useEffect(() => {
    if (
      phase !== 'host_live' ||
      !liveMusic?.isPlaying ||
      !speakerEchoGuard ||
      localMusicMuted
    ) {
      return;
    }
    const rawMic = localStreamRef.current?.getAudioTracks()[0];
    if (!rawMic || rawMic.readyState !== 'live') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let closed = false;
    let ctx: AudioContext | null = null;
    let timer = 0;

    try {
      ctx = new AudioCtx({ latencyHint: 'playback' });
      const src = ctx.createMediaStreamSource(new MediaStream([rawMic]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const baseVol = Math.max(0.04, Math.min(0.45, liveMusic.volume ?? 0.16));
      const idleVol = Math.min(0.075, baseVol * 0.45);
      const duckVol = Math.min(0.015, idleVol * 0.22);

      timer = window.setInterval(() => {
        if (closed || !liveMusicAudioRef.current) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const d = (buf[i] - 128) / 128;
          sum += d * d;
        }
        const rms = Math.sqrt(sum / buf.length);
        const desired = rms > 0.022 ? duckVol : idleVol;
        // Yumuşak geçişle ses seviyesini ayarla
        liveMusicAudioRef.current.volume =
          liveMusicAudioRef.current.volume * 0.65 + desired * 0.35;
      }, 120);
    } catch {
      // ignore analyser error
    }

    return () => {
      closed = true;
      if (timer) window.clearInterval(timer);
      if (ctx) void ctx.close().catch(() => {});
    };
  }, [phase, liveMusic?.isPlaying, liveMusic?.volume, speakerEchoGuard, localMusicMuted]);

  // Yorum listesini alta kaydır
  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [comments.length]);

  const spawnFloatingHeart = useCallback((emoji = '🩵') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 26);
    setFloatingHearts((prev) => [...prev.slice(-14), { id, emoji, offsetX }]);
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 2150);
  }, []);

  // WebRTC göndericilerini düşük gecikmeli & cızırtısız mobil yayın için ayarla
  const tuneLivePeerSenders = useCallback(async (pc: RTCPeerConnection, isGuestStream = false) => {
    const hasGuests = isGuestStream || guestsRef.current.length > 0;
    for (const sender of pc.getSenders()) {
      const kind = sender.track?.kind;
      if (kind !== 'video') continue; // Sesi varsayılan temiz Opus speech yolunda bırak -> cızırtı sıfır!
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        params.encodings[0].maxBitrate = hasGuests ? 420_000 : 650_000;
        params.encodings[0].maxFramerate = hasGuests ? 20 : 24;
        (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
          'maintain-framerate';
        await sender.setParameters(params);
      } catch {
        // Cihaz desteklemiyorsa varsayılan parametrelerle devam et
      }
    }
  }, []);

  const replaceOutgoingAudioOnAllViewers = useCallback(async (nextAudioTrack: MediaStreamTrack | null) => {
    if (!nextAudioTrack) return;
    for (const pc of hostPeersRef.current.values()) {
      const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (audioSender && audioSender.track !== nextAudioTrack) {
        await audioSender.replaceTrack(nextAudioTrack).catch(() => {});
      }
    }
  }, []);

  // Canlı yayında anlık ses efekti seç / kaldır
  const handleSelectLiveVoiceEffect = useCallback(
    async (effect: VoiceEffectDef | null) => {
      if (!effect) {
        activeVoiceEffectRef.current = null;
        if (liveVoiceFxRef.current) {
          liveVoiceFxRef.current.destroy();
          liveVoiceFxRef.current = null;
        }
        setActiveVoiceEffectId(null);
        const rawMic = localStreamRef.current?.getAudioTracks()[0] || null;
        if (rawMic) {
          rawMic.enabled = micEnabledRef.current;
          await replaceOutgoingAudioOnAllViewers(rawMic);
        }
        showToast('Ses efekti kapatıldı');
        return;
      }

      const rawMic = localStreamRef.current?.getAudioTracks()[0];
      if (!rawMic || rawMic.readyState !== 'live') {
        showToast('Mikrofon hazır değil.');
        return;
      }

      try {
        if (!liveVoiceFxRef.current) {
          liveVoiceFxRef.current = new LiveCallVoiceEngine();
        }
        const processedTrack = await liveVoiceFxRef.current.ensureInitialized(rawMic);
        liveVoiceFxRef.current.setEffect(effect);
        processedTrack.enabled = micEnabledRef.current;
        activeVoiceEffectRef.current = effect;
        setActiveVoiceEffectId(effect.id);
        await replaceOutgoingAudioOnAllViewers(processedTrack);
        showToast(`Ses efekti: ${effect.label}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ses efekti uygulanamadı.');
      }
    },
    [replaceOutgoingAudioOnAllViewers, showToast]
  );

  // Kamera + mikrofon başlatma (Host setup & live — Android doğal çözünürlük & cızırtısız ses)
  const startLocalCamera = useCallback(
    async (nextFacing: 'user' | 'environment') => {
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: nextFacing },
            width: { ideal: 480, max: 640 },
            height: { ideal: 640, max: 854 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });

        const prevStream = localStreamRef.current;
        localStreamRef.current = stream;

        stream.getAudioTracks().forEach((tr) => {
          tr.enabled = micEnabledRef.current;
          try {
            (tr as MediaStreamTrack & { contentHint?: string }).contentHint = 'speech';
          } catch {
            // ignore
          }
        });
        stream.getVideoTracks().forEach((tr) => {
          tr.enabled = camEnabledRef.current;
          try {
            (tr as MediaStreamTrack & { contentHint?: string }).contentHint = 'motion';
          } catch {
            // ignore
          }
        });

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          await localVideoRef.current.play().catch(() => {});
        }

        // Eğer canlı ses efekti aktifse yeni mikrofon track'iyle motoru kesintisiz güncelle
        let outgoingAudioTrack: MediaStreamTrack | undefined = stream.getAudioTracks()[0];
        if (activeVoiceEffectRef.current && outgoingAudioTrack) {
          try {
            if (!liveVoiceFxRef.current) {
              liveVoiceFxRef.current = new LiveCallVoiceEngine();
            }
            const processed = await liveVoiceFxRef.current.ensureInitialized(outgoingAudioTrack);
            liveVoiceFxRef.current.setEffect(activeVoiceEffectRef.current);
            processed.enabled = micEnabledRef.current;
            outgoingAudioTrack = processed;
          } catch {
            // Ses efekti yenilenemezse ham mikrofon devam eder
          }
        }

        // Aktif WebRTC izleyicilerine yeni track'leri canlı aktar
        const newVideoTrack = stream.getVideoTracks()[0];
        for (const pc of hostPeersRef.current.values()) {
          for (const sender of pc.getSenders()) {
            if (sender.track?.kind === 'video' && newVideoTrack) {
              await sender.replaceTrack(newVideoTrack).catch(() => {});
            }
            if (sender.track?.kind === 'audio' && outgoingAudioTrack) {
              await sender.replaceTrack(outgoingAudioTrack).catch(() => {});
            }
          }
          void tuneLivePeerSenders(pc);
        }

        prevStream?.getTracks().forEach((tr) => tr.stop());
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? 'Kamera veya mikrofon izni alınamadı. Ayarlardan izin verip tekrar dene.'
            : 'Kamera başlatılamadı.'
        );
      }
    },
    [tuneLivePeerSenders]
  );

  // Host setup açıldığında kamerayı hemen önizle
  useEffect(() => {
    if (isViewerRoute) return;
    void startLocalCamera('user');
    return () => {
      liveVoiceFxRef.current?.destroy();
      liveVoiceFxRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isViewerRoute]);

  // Video element mount/phase, konuk ızgarası, ekran paylaşımı veya mini PiP geçişinde stream'leri kesintisiz bağla
  const hasGuestsGrid = guests.length > 0;
  useEffect(() => {
    if (!isViewerRoute && localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }
    }
    if (!isViewerRoute && screenVideoRef.current && localScreenStreamRef.current) {
      if (screenVideoRef.current.srcObject !== localScreenStreamRef.current) {
        screenVideoRef.current.srcObject = localScreenStreamRef.current;
        void screenVideoRef.current.play().catch(() => {});
      }
    }
    if (isViewerRoute && remoteVideoRef.current && remoteHostStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteHostStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteHostStreamRef.current;
        void remoteVideoRef.current.play().catch(() => {});
      }
    }
    if (isViewerRoute && screenVideoRef.current && remoteScreenStreamRef.current) {
      if (screenVideoRef.current.srcObject !== remoteScreenStreamRef.current) {
        screenVideoRef.current.srcObject = remoteScreenStreamRef.current;
        void screenVideoRef.current.play().catch(() => {});
      }
    }
  }, [phase, isViewerRoute, hasGuestsGrid, isMinimized, isScreenSharing, hostScreenSharing]);

  // Mikrofon ve kamera aç/kapa canlı track kontrolü (ses efekti çıkışı dahil)
  useEffect(() => {
    localStreamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = micEnabled;
    });
    const fxTrack = liveVoiceFxRef.current?.getProcessedTrack();
    if (fxTrack) {
      fxTrack.enabled = micEnabled;
    }
  }, [micEnabled]);

  useEffect(() => {
    localStreamRef.current?.getVideoTracks().forEach((tr) => {
      tr.enabled = camEnabled;
    });
  }, [camEnabled]);

  // Güncel Host Meta objesini oluştur (beğeni/hediye artışlarında Realtime spam yapmamak için ref kullanır)
  const buildCurrentHostMeta = useCallback(
    (overrideViewerCount?: number): LiveStreamMeta | null => {
      if (!user || !profile || !roomId) return null;
      const activeViewers =
        overrideViewerCount !== undefined ? overrideViewerCount : viewerCountRef.current;
      return {
        id: roomId,
        hostId: user.id,
        hostUsername: profile.username,
        hostDisplayName: profile.display_name || profile.username,
        hostAvatarUrl: myAvatarUrl || null,
        title,
        category,
        visibility,
        quality: '720p30',
        startedAt,
        viewerCount: activeViewers,
        likeCount: likeCountRef.current,
        giftCount: giftCountRef.current,
        filterName,
        effectId,
        layoutMode,
        chatEnabled,
        slowModeSec,
        giftsEnabled,
        pinnedComment,
        moderators,
        mutedUserIds,
        kickedUserIds,
        goal,
        poll,
        guests,
        liveMusic,
        screenSharing: isScreenSharing,
        screenTrackId: localScreenStreamRef.current?.getVideoTracks()[0]?.id || null,
      };
    },
    [
      user,
      profile,
      roomId,
      myAvatarUrl,
      title,
      category,
      visibility,
      startedAt,
      filterName,
      effectId,
      layoutMode,
      chatEnabled,
      slowModeSec,
      giftsEnabled,
      pinnedComment,
      moderators,
      mutedUserIds,
      kickedUserIds,
      goal,
      poll,
      guests,
      liveMusic,
      isScreenSharing,
    ]
  );

  const hostMetaRef = useRef<LiveStreamMeta | null>(null);
  useEffect(() => {
    if (phase !== 'host_live') return;
    const meta = buildCurrentHostMeta();
    if (!meta) return;
    hostMetaRef.current = meta;
    setStreamMeta(meta);
    directoryRef.current?.publish(meta);
    void roomRef.current?.send('meta_update', meta as unknown as Record<string, unknown>);
  }, [phase, buildCurrentHostMeta]);

  // İzleyici sayısı değiştiğinde dizin bilgisini hafifçe senkronize et (WebRTC'yi yormadan)
  useEffect(() => {
    if (phase !== 'host_live') return;
    const t = window.setTimeout(() => {
      const meta = buildCurrentHostMeta();
      if (!meta) return;
      hostMetaRef.current = meta;
      directoryRef.current?.publish(meta);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [phase, viewers.length, buildCurrentHostMeta]);

  // ============================================================================
  // ÇOKLU KONUK (4 KİŞİYE KADAR) WEBRTC MESH YARDIMCILARI
  // ============================================================================
  const cleanupAllMeshPeers = useCallback(() => {
    for (const pc of meshSendPeersRef.current.values()) pc.close();
    meshSendPeersRef.current.clear();
    for (const pc of meshRecvPeersRef.current.values()) pc.close();
    meshRecvPeersRef.current.clear();
    meshPendingIceRef.current.clear();
    guestLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
    guestLocalStreamRef.current = null;
    setGuestStreams({});
  }, []);

  const stopGuestSelfMedia = useCallback(() => {
    for (const pc of meshSendPeersRef.current.values()) pc.close();
    meshSendPeersRef.current.clear();
    guestLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
    guestLocalStreamRef.current = null;
    setIsActiveGuest(false);
    isActiveGuestRef.current = false;
    if (user?.id) {
      setGuestStreams((prev) => {
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
    }
  }, [user?.id]);

  const sendMeshOfferToSubscriber = useCallback(
    async (subscriberId: string) => {
      if (!user?.id || !guestLocalStreamRef.current || subscriberId === user.id || !roomRef.current) {
        return;
      }
      try {
        const iceConfig = getWebRtcIceConfig();
        meshSendPeersRef.current.get(subscriberId)?.close();
        const pc = new RTCPeerConnection({ iceServers: iceConfig.iceServers });
        meshSendPeersRef.current.set(subscriberId, pc);

        const stream = guestLocalStreamRef.current;
        stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
            pc.close();
            if (meshSendPeersRef.current.get(subscriberId) === pc) {
              meshSendPeersRef.current.delete(subscriberId);
            }
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void roomRef.current?.send('webrtc_mesh_ice', {
              targetId: subscriberId,
              fromId: user.id,
              guestId: user.id,
              candidate: ev.candidate.toJSON(),
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        void tuneLivePeerSenders(pc, true);
        void roomRef.current.send('webrtc_mesh_offer', {
          targetId: subscriberId,
          guestId: user.id,
          sdp: pc.localDescription?.toJSON(),
        });
      } catch {
        // ignore mesh offer failure
      }
    },
    [tuneLivePeerSenders, user?.id]
  );

  const handleIncomingMeshOffer = useCallback(
    async (payload: { targetId: string; guestId: string; sdp: RTCSessionDescriptionInit }) => {
      if (!user?.id || payload.targetId !== user.id || payload.guestId === user.id || !roomRef.current) {
        return;
      }
      try {
        const iceConfig = getWebRtcIceConfig();
        meshRecvPeersRef.current.get(payload.guestId)?.close();
        const pc = new RTCPeerConnection({ iceServers: iceConfig.iceServers });
        meshRecvPeersRef.current.set(payload.guestId, pc);

        const remoteStream = new MediaStream();
        let publishedStream = false;

        pc.ontrack = (ev) => {
          try {
            const recv = ev.receiver as RTCRtpReceiver & { playoutDelayHint?: number };
            if ('playoutDelayHint' in recv) recv.playoutDelayHint = 0.05;
          } catch {
            // ignore
          }
          const src = ev.streams[0];
          if (src) {
            src.getTracks().forEach((tr) => {
              if (!remoteStream.getTracks().some((x) => x.id === tr.id)) {
                remoteStream.addTrack(tr);
              }
            });
          } else if (ev.track && !remoteStream.getTracks().some((x) => x.id === ev.track.id)) {
            remoteStream.addTrack(ev.track);
          }
          if (!publishedStream) {
            publishedStream = true;
            setGuestStreams((prev) => ({ ...prev, [payload.guestId]: remoteStream }));
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void roomRef.current?.send('webrtc_mesh_ice', {
              targetId: payload.guestId,
              fromId: user.id,
              guestId: payload.guestId,
              candidate: ev.candidate.toJSON(),
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const pending = meshPendingIceRef.current.get(`recv:${payload.guestId}`) || [];
        meshPendingIceRef.current.delete(`recv:${payload.guestId}`);
        for (const c of pending) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        void roomRef.current.send('webrtc_mesh_answer', {
          targetGuestId: payload.guestId,
          fromId: user.id,
          sdp: pc.localDescription?.toJSON(),
        });
      } catch {
        // ignore mesh recv failure
      }
    },
    [user?.id]
  );

  const handleIncomingMeshAnswer = useCallback(
    async (payload: { targetGuestId: string; fromId: string; sdp: RTCSessionDescriptionInit }) => {
      if (!user?.id || payload.targetGuestId !== user.id) return;
      const pc = meshSendPeersRef.current.get(payload.fromId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp)).catch(() => {});
        const pending = meshPendingIceRef.current.get(`send:${payload.fromId}`) || [];
        meshPendingIceRef.current.delete(`send:${payload.fromId}`);
        for (const c of pending) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
      }
    },
    [user?.id]
  );

  const handleIncomingMeshIce = useCallback(
    async (payload: {
      targetId: string;
      fromId: string;
      guestId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (!user?.id || payload.targetId !== user.id) return;
      const isMyGuestSend = payload.guestId === user.id;
      const pc = isMyGuestSend
        ? meshSendPeersRef.current.get(payload.fromId)
        : meshRecvPeersRef.current.get(payload.guestId);
      const pendingKey = isMyGuestSend ? `send:${payload.fromId}` : `recv:${payload.guestId}`;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
      } else {
        const list = meshPendingIceRef.current.get(pendingKey) || [];
        list.push(payload.candidate);
        meshPendingIceRef.current.set(pendingKey, list);
      }
    },
    [user?.id]
  );

  const startGuestLocalMedia = useCallback(async () => {
    if (!user?.id || !roomRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 360, max: 480 },
          height: { ideal: 480, max: 640 },
          frameRate: { ideal: 20, max: 24 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      stream.getAudioTracks().forEach((tr) => {
        tr.enabled = guestMicEnabledRef.current;
        try {
          (tr as MediaStreamTrack & { contentHint?: string }).contentHint = 'speech';
        } catch {
          // ignore
        }
      });
      stream.getVideoTracks().forEach((tr) => {
        tr.enabled = guestCamEnabledRef.current;
        try {
          (tr as MediaStreamTrack & { contentHint?: string }).contentHint = 'motion';
        } catch {
          // ignore
        }
      });

      guestLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
      guestLocalStreamRef.current = stream;
      setIsActiveGuest(true);
      isActiveGuestRef.current = true;
      setGuestRequestPending(false);
      setIncomingGuestInvite(null);
      setGuestStreams((prev) => ({ ...prev, [user.id]: stream }));
      void roomRef.current.send('webrtc_mesh_ready', { guestId: user.id });
      showToast('Konuk olarak canlı yayına katıldın!');
    } catch {
      showToast('Konuk yayını için kamera ve mikrofon izni gerekli.');
      setIsActiveGuest(false);
      isActiveGuestRef.current = false;
      void roomRef.current?.send('guest_leave', { userId: user.id });
    }
  }, [showToast, user?.id]);

  // İzleyici: Konuk olma isteği gönder / daveti kabul et / konukluktan ayrıl
  const handleRequestJoinAsGuest = () => {
    if (!user || !profile || !roomRef.current) return;
    if (isActiveGuest) {
      showToast('Zaten canlı yayında konuksun.');
      return;
    }
    if (guests.length >= MAX_LIVE_GUESTS) {
      showToast(`Konuk kontenjanı dolu (${MAX_LIVE_GUESTS}/${MAX_LIVE_GUESTS}).`);
      return;
    }
    setGuestRequestPending(true);
    void roomRef.current.send('guest_request', {
      userId: user.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      avatarUrl: myAvatarUrl || null,
      requestedAt: new Date().toISOString(),
    });
    showToast('Yayıncıya konuk olma isteği gönderildi!');
  };

  const handleViewerAcceptInvite = () => {
    if (!user || !profile || !roomRef.current) return;
    const slot: LiveGuestSlot = {
      userId: user.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      avatarUrl: myAvatarUrl || null,
      joinedAt: new Date().toISOString(),
      muted: false,
    };
    setIncomingGuestInvite(null);
    void roomRef.current.send('guest_accept', slot as unknown as Record<string, unknown>);
    void startGuestLocalMedia();
  };

  const handleLeaveGuestSeat = () => {
    if (!user?.id) return;
    stopGuestSelfMedia();
    setGuests((prev) => prev.filter((g) => g.userId !== user.id));
    void roomRef.current?.send('guest_leave', { userId: user.id });
    showToast('Konukluktan ayrıldın.');
  };

  // Yayıncı: Konuk isteğini onayla / izleyiciyi davet et / konuğu sustur / çıkar
  const handleHostAcceptGuestRequest = (req: LiveGuestRequest) => {
    if (guests.length >= MAX_LIVE_GUESTS) {
      showToast(`En fazla ${MAX_LIVE_GUESTS} konuk alabilirsin.`);
      return;
    }
    const slot: LiveGuestSlot = {
      userId: req.userId,
      username: req.username,
      displayName: req.displayName,
      avatarUrl: req.avatarUrl,
      joinedAt: new Date().toISOString(),
      muted: false,
    };
    setGuestRequests((prev) => prev.filter((r) => r.userId !== req.userId));
    setGuests((prev) =>
      prev.some((g) => g.userId === slot.userId) ? prev : [...prev.slice(0, MAX_LIVE_GUESTS - 1), slot]
    );
    void roomRef.current?.send('guest_accept', slot as unknown as Record<string, unknown>);
    showToast(`@${req.username} konuk olarak kabul edildi!`);
  };

  const handleHostDeclineGuestRequest = (userId: string) => {
    setGuestRequests((prev) => prev.filter((r) => r.userId !== userId));
    void roomRef.current?.send('guest_decline', { targetId: userId, userId });
  };

  const handleHostInviteViewer = (v: LiveViewerPresence) => {
    if (!user || !profile) return;
    if (guests.length >= MAX_LIVE_GUESTS) {
      showToast(`En fazla ${MAX_LIVE_GUESTS} konuk alabilirsin.`);
      return;
    }
    if (guests.some((g) => g.userId === v.userId)) {
      showToast(`@${v.username} zaten konuk.`);
      return;
    }
    void roomRef.current?.send('guest_invite', {
      targetId: v.userId,
      hostId: user.id,
      hostUsername: profile.username,
    });
    showToast(`@${v.username} konuk olarak davet edildi!`);
  };

  const handleHostRemoveGuest = useCallback(
    (targetId: string) => {
      setGuests((prev) => prev.filter((g) => g.userId !== targetId));
      meshRecvPeersRef.current.get(targetId)?.close();
      meshRecvPeersRef.current.delete(targetId);
      setGuestStreams((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      void roomRef.current?.send('guest_remove', { targetId });
      showToast('Konuk yayından çıkarıldı.');
    },
    [showToast]
  );

  const handleHostToggleMuteGuest = useCallback((targetId: string) => {
    setGuests((prev) =>
      prev.map((g) => {
        if (g.userId !== targetId) return g;
        const nextMuted = !g.muted;
        void roomRef.current?.send('guest_mute', { targetId, muted: nextMuted });
        return { ...g, muted: nextMuted };
      })
    );
  }, []);

  // Yayıncı: Eşzamanlı Canlı Yayın Şarkısı Kontrolleri
  const broadcastMusicState = useCallback((next: LiveMusicState | null) => {
    setLiveMusic(next);
    void roomRef.current?.send('live_music_sync', { music: next });
  }, []);

  const handleHostSelectMusicTrack = (track: NoteMusicTrack) => {
    if (!track.previewUrl) {
      showToast('Bu şarkının önizleme sesi bulunamadı, başka bir şarkı seç.');
      return;
    }
    const nextMusic: LiveMusicState = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      coverUrl: track.coverUrl || null,
      previewUrl: track.previewUrl,
      isPlaying: true,
      startedAtMs: Date.now(),
      pausedAtSec: 0,
      volume: liveMusic?.volume ?? 0.16,
    };
    setMusicPickerOpen(false);
    broadcastMusicState(nextMusic);
    showToast(`🎵 Çalıyor: ${track.title}`);
  };

  const handleHostToggleMusicPlay = () => {
    if (!liveMusic) return;
    const currentPos = liveMusicAudioRef.current?.currentTime || liveMusic.pausedAtSec || 0;
    const next: LiveMusicState = liveMusic.isPlaying
      ? { ...liveMusic, isPlaying: false, pausedAtSec: currentPos }
      : {
          ...liveMusic,
          isPlaying: true,
          startedAtMs: Date.now() - Math.round(currentPos * 1000),
        };
    broadcastMusicState(next);
  };

  const handleHostStopMusic = () => {
    broadcastMusicState(null);
    showToast('Yayın müziği durduruldu.');
  };

  // ============================================================================
  // CANLI EKRAN PAYLAŞIMI (ANA EKRAN PAYLAŞIM + SAĞDA MİNİK KAMERA PiP)
  // ============================================================================
  const renegotiateAllHostViewers = useCallback(async () => {
    if (!user?.id || !roomRef.current) return;
    for (const [viewerId, pc] of hostPeersRef.current.entries()) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        void tuneLivePeerSenders(pc);
        await roomRef.current.send('webrtc_offer', {
          targetId: viewerId,
          hostId: user.id,
          sdp: pc.localDescription?.toJSON(),
        });
      } catch {
        // ignore peer renegotiation failure
      }
    }
  }, [tuneLivePeerSenders, user?.id]);

  const stopLiveScreenShare = useCallback(async () => {
    const prevScreenTrack = localScreenStreamRef.current?.getVideoTracks()[0] || null;
    if (screenHandleRef.current) {
      const h = screenHandleRef.current;
      screenHandleRef.current = null;
      await h.stop().catch(() => {});
    }
    localScreenStreamRef.current = null;
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setIsScreenSharing(false);

    if (prevScreenTrack) {
      for (const pc of hostPeersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.id === prevScreenTrack.id);
        if (sender) {
          try {
            pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
      }
      await renegotiateAllHostViewers();
    }

    void roomRef.current?.send('screen_share_state', {
      active: false,
      screenTrackId: null,
    });
  }, [renegotiateAllHostViewers]);

  const handleToggleLiveScreenShare = async () => {
    if (isScreenSharing) {
      await stopLiveScreenShare();
      showToast('Ekran paylaşımı durduruldu.');
      return;
    }
    try {
      const handle = await startUnifiedScreenShare(() => {
        void stopLiveScreenShare();
      });
      const screenTrack = handle.stream.getVideoTracks()[0];
      if (!screenTrack) {
        await handle.stop();
        showToast('Ekran görüntüsü alınamadı.');
        return;
      }

      screenHandleRef.current = handle;
      localScreenStreamRef.current = handle.stream;
      setIsScreenSharing(true);

      // Mevcut kamerayı KORUYARAK ikinci video track olarak ekran paylaşımını ekle
      for (const pc of hostPeersRef.current.values()) {
        try {
          pc.addTrack(screenTrack, handle.stream);
        } catch {
          // ignore
        }
      }

      void roomRef.current?.send('screen_share_state', {
        active: true,
        screenTrackId: screenTrack.id,
      });
      await renegotiateAllHostViewers();
      showToast('Ekran paylaşımı başladı! Kameran sağ köşede görünür.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ekran paylaşımı başlatılamadı.');
      await stopLiveScreenShare();
    }
  };

  // İzleyici takip durumunu gerçek Supabase tablosundan yükle
  useEffect(() => {
    const hostId = streamMeta?.hostId;
    if (!isViewerRoute || !user?.id || !hostId || hostId === user.id) return;
    let active = true;
    void supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', user.id)
      .eq('following_id', hostId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setIsFollowingHost(Boolean(data));
      });
    return () => {
      active = false;
    };
  }, [isViewerRoute, user?.id, streamMeta?.hostId]);

  // İzleyici WebRTC + Realtime Oda bağlantısı
  useEffect(() => {
    if (!isViewerRoute || !paramStreamId || !user || !profile) return;

    const iceConfig = getWebRtcIceConfig();
    const pendingIce: RTCIceCandidateInit[] = [];

    const room = joinLiveRoomChannel(
      paramStreamId,
      {
        userId: user.id,
        username: profile.username,
        displayName: profile.display_name || profile.username,
        avatarUrl: myAvatarUrl || null,
        role: 'viewer',
        joinedAt: new Date().toISOString(),
      },
      {
        onPresenceChange: (list) => {
          setViewers(list);
          const count = list.filter((v) => v.role === 'viewer').length;
          setPeakViewers((prev) => Math.max(prev, count));
        },
        onMetaUpdate: (incoming) => {
          setStreamMeta(incoming);
          setTitle(incoming.title);
          setCategory(incoming.category);
          setVisibility(incoming.visibility);
          setStartedAt(incoming.startedAt);
          setLikeCount((prev) => Math.max(prev, incoming.likeCount));
          setGiftCount((prev) => Math.max(prev, incoming.giftCount));
          setFilterName((incoming.filterName as MediaFilterName) || 'none');
          setEffectId(incoming.effectId || 'none');
          setLayoutMode(incoming.layoutMode || 'full');
          setChatEnabled(incoming.chatEnabled);
          setSlowModeSec(incoming.slowModeSec);
          setGiftsEnabled(incoming.giftsEnabled);
          setPinnedComment(incoming.pinnedComment);
          setModerators(incoming.moderators || []);
          setMutedUserIds(incoming.mutedUserIds || []);
          setKickedUserIds(incoming.kickedUserIds || []);
          setGoal(incoming.goal);
          setPoll(incoming.poll);
          const incomingGuests = incoming.guests || [];
          setGuests(incomingGuests);
          if (incoming.liveMusic !== undefined) {
            setLiveMusic(incoming.liveMusic || null);
          }
          if (incoming.screenSharing !== undefined) {
            setHostScreenSharing(Boolean(incoming.screenSharing));
            setHostScreenTrackId(incoming.screenTrackId || null);
          }
          // Mevcut aktif konukların WebRTC akışlarına abone ol
          for (const g of incomingGuests) {
            if (g.userId !== user.id && !meshRecvPeersRef.current.has(g.userId)) {
              void room.send('webrtc_mesh_join', {
                targetGuestId: g.userId,
                subscriberId: user.id,
              });
            }
          }
          if (incoming.kickedUserIds?.includes(user.id)) {
            showToast('Yayıncı seni bu yayından çıkardı.');
            navigate('/home', { replace: true });
          }
        },
        onGuestInvite: ({ targetId, hostId, hostUsername }) => {
          if (targetId !== user.id) return;
          setIncomingGuestInvite({ hostId, hostUsername });
          showToast(`@${hostUsername} seni canlı yayına davet etti!`);
        },
        onGuestAccept: (slot) => {
          setGuests((prev) =>
            prev.some((g) => g.userId === slot.userId)
              ? prev
              : [...prev.slice(0, MAX_LIVE_GUESTS - 1), slot]
          );
          if (slot.userId === user.id && !isActiveGuestRef.current) {
            void startGuestLocalMedia();
          }
        },
        onGuestDecline: ({ targetId }) => {
          if (targetId === user.id) {
            setGuestRequestPending(false);
            showToast('Konuk isteğin reddedildi.');
          }
        },
        onGuestRemove: ({ targetId }) => {
          setGuests((prev) => prev.filter((g) => g.userId !== targetId));
          if (targetId === user.id) {
            stopGuestSelfMedia();
            showToast('Yayıncı seni konukluktan çıkardı.');
          } else {
            meshRecvPeersRef.current.get(targetId)?.close();
            meshRecvPeersRef.current.delete(targetId);
            setGuestStreams((prev) => {
              const next = { ...prev };
              delete next[targetId];
              return next;
            });
          }
        },
        onGuestMute: ({ targetId, muted }) => {
          setGuests((prev) =>
            prev.map((g) => (g.userId === targetId ? { ...g, muted } : g))
          );
          if (targetId === user.id) {
            setGuestMicEnabled(!muted);
            showToast(muted ? 'Yayıncı mikrofonunu susturdu.' : 'Mikrofonun tekrar açıldı.');
          }
        },
        onGuestLeave: ({ userId: leftId }) => {
          setGuests((prev) => prev.filter((g) => g.userId !== leftId));
          meshRecvPeersRef.current.get(leftId)?.close();
          meshRecvPeersRef.current.delete(leftId);
          setGuestStreams((prev) => {
            const next = { ...prev };
            delete next[leftId];
            return next;
          });
        },
        onWebRtcJoin: ({ viewerId }) => {
          if (isActiveGuestRef.current && viewerId !== user.id) {
            void sendMeshOfferToSubscriber(viewerId);
          }
        },
        onMeshReady: ({ guestId }) => {
          if (guestId !== user.id) {
            void room.send('webrtc_mesh_join', {
              targetGuestId: guestId,
              subscriberId: user.id,
            });
          }
        },
        onMeshJoin: ({ targetGuestId, subscriberId }) => {
          if (targetGuestId === user.id && isActiveGuestRef.current) {
            void sendMeshOfferToSubscriber(subscriberId);
          }
        },
        onMeshOffer: (payload) => {
          void handleIncomingMeshOffer(payload);
        },
        onMeshAnswer: (payload) => {
          void handleIncomingMeshAnswer(payload);
        },
        onMeshIce: (payload) => {
          void handleIncomingMeshIce(payload);
        },
        onLiveMusicSync: ({ music }) => {
          setLiveMusic(music);
        },
        onScreenShareState: ({ active, screenTrackId }) => {
          setHostScreenSharing(Boolean(active));
          setHostScreenTrackId(screenTrackId || null);
        },
        onComment: (c) => {
          setComments((prev) => [...prev.slice(-80), c]);
        },
        onLike: ({ count }) => {
          setLikeCount((prev) => prev + count);
          spawnFloatingHeart('🩵');
        },
        onGift: ({ username, displayName, avatarUrl, gift, userId }) => {
          setGiftCount((prev) => prev + 1);
          setGiftBanner({ id: `${Date.now()}`, username, avatarUrl, gift });
          window.setTimeout(() => setGiftBanner(null), 3200);
          setSupporters((prev) => ({
            ...prev,
            [userId]: {
              username,
              displayName,
              avatarUrl,
              points: (prev[userId]?.points || 0) + gift.points,
            },
          }));
        },
        onStreamEnded: () => {
          setPhase('ended');
          showToast('Canlı yayın sona erdi.');
        },
        onWebRtcOffer: async ({ targetId, hostId, sdp }) => {
          if (targetId !== user.id) return;
          try {
            let pc = viewerPcRef.current;
            const needsNewPc =
              !pc ||
              pc.connectionState === 'closed' ||
              pc.connectionState === 'failed';

            if (needsNewPc) {
              pc?.close();
              viewerVideoTracksRef.current = [];
              viewerAudioTracksRef.current = [];
              pc = new RTCPeerConnection({ iceServers: iceConfig.iceServers });
              viewerPcRef.current = pc;

              pc.ontrack = (ev) => {
                try {
                  const recv = ev.receiver as RTCRtpReceiver & { playoutDelayHint?: number };
                  if ('playoutDelayHint' in recv) {
                    recv.playoutDelayHint = 0.05;
                  }
                } catch {
                  // ignore
                }

                const tr = ev.track;
                if (tr.kind === 'video') {
                  if (!viewerVideoTracksRef.current.some((x) => x.id === tr.id)) {
                    viewerVideoTracksRef.current = [...viewerVideoTracksRef.current, tr];
                  }
                  tr.onended = () => {
                    viewerVideoTracksRef.current = viewerVideoTracksRef.current.filter(
                      (x) => x.id !== tr.id
                    );
                    rebuildViewerStreams();
                  };
                } else if (tr.kind === 'audio') {
                  if (!viewerAudioTracksRef.current.some((x) => x.id === tr.id)) {
                    viewerAudioTracksRef.current = [...viewerAudioTracksRef.current, tr];
                  }
                }

                setViewerConnected(true);
                rebuildViewerStreams();
              };

              pc.onicecandidate = (ev) => {
                if (ev.candidate) {
                  void room.send('webrtc_ice', {
                    targetId: hostId,
                    fromId: user.id,
                    candidate: ev.candidate.toJSON(),
                  });
                }
              };
            }

            if (!pc) return;
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const c of pendingIce.splice(0)) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            void room.send('webrtc_answer', {
              fromId: user.id,
              sdp: pc.localDescription?.toJSON(),
            });
          } catch {
            // ignore webrtc fallback
          }
        },
        onWebRtcIce: async ({ targetId, candidate }) => {
          if (targetId !== user.id) return;
          const pc = viewerPcRef.current;
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          } else {
            pendingIce.push(candidate);
          }
        },
      }
    );

    roomRef.current = room;

    return () => {
      if (isActiveGuestRef.current) {
        void room.send('guest_leave', { userId: user.id });
      }
      cleanupAllMeshPeers();
      viewerPcRef.current?.close();
      viewerPcRef.current = null;
      void room.leave();
      roomRef.current = null;
    };
  }, [
    isViewerRoute,
    paramStreamId,
    user,
    profile,
    myAvatarUrl,
    navigate,
    showToast,
    spawnFloatingHeart,
    cleanupAllMeshPeers,
    startGuestLocalMedia,
    stopGuestSelfMedia,
    sendMeshOfferToSubscriber,
    handleIncomingMeshOffer,
    handleIncomingMeshAnswer,
    handleIncomingMeshIce,
    rebuildViewerStreams,
  ]);

  // Canlı Yayını Başlat (Host)
  const beginHostLiveBroadcast = useCallback(() => {
    if (!user || !profile) return;
    const newRoomId = createLiveRoomId(user.id);
    const startIso = new Date().toISOString();
    setRoomId(newRoomId);
    setStartedAt(startIso);

    const iceConfig = getWebRtcIceConfig();
    const dir = createLiveDirectoryBroadcaster(newRoomId);
    directoryRef.current = dir;

    const room = joinLiveRoomChannel(
      newRoomId,
      {
        userId: user.id,
        username: profile.username,
        displayName: profile.display_name || profile.username,
        avatarUrl: myAvatarUrl || null,
        role: 'host',
        joinedAt: startIso,
      },
      {
        onPresenceChange: (list) => {
          setViewers(list);
          for (const v of list) {
            if (v.role === 'viewer') {
              joinedViewerIdsRef.current.add(v.userId);
            }
          }
          const count = list.filter((v) => v.role === 'viewer').length;
          setPeakViewers((prev) => Math.max(prev, count));
        },
        onGuestRequest: (req) => {
          setGuestRequests((prev) =>
            prev.some((r) => r.userId === req.userId) ? prev : [...prev, req]
          );
          showToast(`@${req.username} konuk olmak istiyor!`);
        },
        onGuestAccept: (slot) => {
          setGuestRequests((prev) => prev.filter((r) => r.userId !== slot.userId));
          setGuests((prev) =>
            prev.some((g) => g.userId === slot.userId)
              ? prev
              : [...prev.slice(0, MAX_LIVE_GUESTS - 1), slot]
          );
          showToast(`@${slot.username} konuk olarak katıldı!`);
        },
        onGuestLeave: ({ userId: leftId }) => {
          setGuests((prev) => prev.filter((g) => g.userId !== leftId));
          meshRecvPeersRef.current.get(leftId)?.close();
          meshRecvPeersRef.current.delete(leftId);
          setGuestStreams((prev) => {
            const next = { ...prev };
            delete next[leftId];
            return next;
          });
        },
        onMeshReady: ({ guestId }) => {
          if (guestId !== user.id) {
            void room.send('webrtc_mesh_join', {
              targetGuestId: guestId,
              subscriberId: user.id,
            });
          }
        },
        onMeshOffer: (payload) => {
          void handleIncomingMeshOffer(payload);
        },
        onMeshIce: (payload) => {
          void handleIncomingMeshIce(payload);
        },
        onRequestMeta: () => {
          if (hostMetaRef.current) {
            const latest: LiveStreamMeta = {
              ...hostMetaRef.current,
              viewerCount: viewerCountRef.current,
              likeCount: likeCountRef.current,
              giftCount: giftCountRef.current,
            };
            void room.send('meta_update', latest as unknown as Record<string, unknown>);
          }
        },
        onComment: (c) => {
          setComments((prev) => [...prev.slice(-80), c]);
        },
        onLike: ({ count }) => {
          setLikeCount((prev) => prev + count);
          setGoal((prev) =>
            prev && prev.kind === 'likes' ? { ...prev, current: prev.current + count } : prev
          );
          spawnFloatingHeart('🤍');
        },
        onGift: ({ username, displayName, avatarUrl, gift, userId }) => {
          setGiftCount((prev) => prev + 1);
          setGoal((prev) =>
            prev && prev.kind === 'gifts' ? { ...prev, current: prev.current + 1 } : prev
          );
          setGiftBanner({ id: `${Date.now()}`, username, avatarUrl, gift });
          window.setTimeout(() => setGiftBanner(null), 3200);
          setSupporters((prev) => ({
            ...prev,
            [userId]: {
              username,
              displayName,
              avatarUrl,
              points: (prev[userId]?.points || 0) + gift.points,
            },
          }));
        },
        onPollVote: ({ pollId, optionId }) => {
          setPoll((prev) => {
            if (!prev || prev.id !== pollId || !prev.active) return prev;
            return {
              ...prev,
              options: prev.options.map((o) =>
                o.id === optionId ? { ...o, votes: o.votes + 1 } : o
              ),
            };
          });
        },
        onWebRtcJoin: async ({ viewerId }) => {
          if (!localStreamRef.current || viewerId === user.id) return;
          joinedViewerIdsRef.current.add(viewerId);
          try {
            hostPeersRef.current.get(viewerId)?.close();
            const pc = new RTCPeerConnection({ iceServers: iceConfig.iceServers });
            hostPeersRef.current.set(viewerId, pc);

            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            const fxAudioTrack = liveVoiceFxRef.current?.getProcessedTrack();
            const rawAudioTrack = localStreamRef.current.getAudioTracks()[0];
            const audioTrack = fxAudioTrack || rawAudioTrack;

            const outboundStream = new MediaStream();
            if (videoTrack) {
              outboundStream.addTrack(videoTrack);
              pc.addTrack(videoTrack, outboundStream);
            }
            if (audioTrack) {
              outboundStream.addTrack(audioTrack);
              pc.addTrack(audioTrack, outboundStream);
            }
            // Yayıncı şu an ekran paylaşıyorsa yeni katılan izleyiciye ekran akışını da eşzamanlı ekle
            const activeScreenTrack = localScreenStreamRef.current?.getVideoTracks()[0];
            if (activeScreenTrack && localScreenStreamRef.current) {
              pc.addTrack(activeScreenTrack, localScreenStreamRef.current);
            }

            pc.oniceconnectionstatechange = () => {
              if (
                pc.iceConnectionState === 'failed' ||
                pc.iceConnectionState === 'closed'
              ) {
                pc.close();
                if (hostPeersRef.current.get(viewerId) === pc) {
                  hostPeersRef.current.delete(viewerId);
                }
              }
            };

            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                void room.send('webrtc_ice', {
                  targetId: viewerId,
                  fromId: user.id,
                  candidate: ev.candidate.toJSON(),
                });
              }
            };

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            void tuneLivePeerSenders(pc);
            void room.send('webrtc_offer', {
              targetId: viewerId,
              hostId: user.id,
              sdp: pc.localDescription?.toJSON(),
            });
          } catch {
            // ignore peer error
          }
        },
        onWebRtcAnswer: async ({ fromId, sdp }) => {
          const pc = hostPeersRef.current.get(fromId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
          }
        },
        onWebRtcIce: async ({ targetId, fromId, candidate }) => {
          if (targetId !== user.id) return;
          const pc = hostPeersRef.current.get(fromId);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
        },
      }
    );

    roomRef.current = room;
    setPhase('host_live');
    showToast('Canlı yayındasın!');

    // Takipçilere canlı yayın başladı bildirimi gönder (son 12 saatte en fazla 2 canlı yayın kuralı)
    joinedViewerIdsRef.current = new Set();
    liveNotifMetaRef.current = { notified: false, followerIds: [] };
    void notifyFollowersLiveStarted({
      hostId: user.id,
      hostUsername: profile.username,
      roomId: newRoomId,
      title,
    }).then((res) => {
      liveNotifMetaRef.current = res;
    });
  }, [
    user,
    profile,
    myAvatarUrl,
    title,
    showToast,
    spawnFloatingHeart,
    tuneLivePeerSenders,
    handleIncomingMeshOffer,
    handleIncomingMeshIce,
  ]);

  const handleStartCountdown = () => {
    setPhase('countdown');
    setCountdownVal(3);
    let step = 3;
    const iv = window.setInterval(() => {
      step -= 1;
      if (step <= 0) {
        window.clearInterval(iv);
        beginHostLiveBroadcast();
      } else {
        setCountdownVal(step);
      }
    }, 850);
  };

  // Yayını Bitir (Host)
  const handleEndStream = useCallback(async () => {
    setActiveModal(null);
    setEndedAtMs(Date.now());
    try {
      await roomRef.current?.send('end_stream', { endedAt: new Date().toISOString() });
    } catch {
      // ignore
    }

    // Yayına hiç girmeyen takipçilere "canlı yayını kaçırdınız" bildirimi gönder (12 saat / 2 yayın limiti dahilinde)
    if (
      user &&
      profile &&
      roomId &&
      liveNotifMetaRef.current.notified &&
      liveNotifMetaRef.current.followerIds.length > 0
    ) {
      void notifyFollowersLiveMissed({
        hostId: user.id,
        hostUsername: profile.username,
        roomId,
        title,
        followerIds: liveNotifMetaRef.current.followerIds,
        joinedViewerIds: joinedViewerIdsRef.current,
      });
    }

    for (const pc of hostPeersRef.current.values()) {
      pc.close();
    }
    hostPeersRef.current.clear();
    if (screenHandleRef.current) {
      const h = screenHandleRef.current;
      screenHandleRef.current = null;
      await h.stop().catch(() => {});
    }
    localScreenStreamRef.current = null;
    setIsScreenSharing(false);
    cleanupAllMeshPeers();
    if (liveMusicAudioRef.current) {
      liveMusicAudioRef.current.pause();
      liveMusicAudioRef.current.src = '';
    }
    setLiveMusic(null);
    setGuests([]);
    setGuestRequests([]);
    await directoryRef.current?.close();
    directoryRef.current = null;
    await roomRef.current?.leave();
    roomRef.current = null;
    liveVoiceFxRef.current?.destroy();
    liveVoiceFxRef.current = null;
    activeVoiceEffectRef.current = null;
    setActiveVoiceEffectId(null);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setPhase('ended');
    setActiveModal('summary');
  }, [cleanupAllMeshPeers, profile, roomId, title, user]);

  // Sayfadan ayrılınca temizle
  useEffect(() => {
    return () => {
      for (const pc of hostPeersRef.current.values()) pc.close();
      hostPeersRef.current.clear();
      if (screenHandleRef.current) {
        void screenHandleRef.current.stop().catch(() => {});
        screenHandleRef.current = null;
      }
      cleanupAllMeshPeers();
      if (liveMusicAudioRef.current) {
        liveMusicAudioRef.current.pause();
        liveMusicAudioRef.current.src = '';
      }
      void directoryRef.current?.close();
      void roomRef.current?.leave();
    };
  }, [cleanupAllMeshPeers]);

  // Yorum Gönder
  const handleSendComment = () => {
    const clean = draftComment.trim();
    if (!clean || !user || !profile) return;

    const isHostUser = phase === 'host_live';
    if (!isHostUser && !chatEnabled) {
      showToast('Yayıncı yorumları geçici olarak kapattı.');
      return;
    }
    if (!isHostUser && mutedUserIds.includes(user.id)) {
      showToast('Bu yayında sohbetten susturuldun.');
      return;
    }
    if (!isHostUser && slowModeSec > 0 && Date.now() - lastSentAt < slowModeSec * 1000) {
      const rem = Math.ceil((slowModeSec * 1000 - (Date.now() - lastSentAt)) / 1000);
      showToast(`Yavaş mod aktif · ${rem} sn bekle`);
      return;
    }

    const styledText = hasCreatorFeatures(profile)
      ? encodeCreatorTextStyle(clean, liveTextStyle)
      : clean;

    const item: LiveCommentItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      avatarUrl: myAvatarUrl || null,
      text: styledText,
      createdAt: new Date().toISOString(),
      isHost: isHostUser,
      isMod: moderators.includes(user.id),
    };

    setComments((prev) => [...prev.slice(-80), item]);
    setDraftComment('');
    setLastSentAt(Date.now());
    void roomRef.current?.send('chat', item as unknown as Record<string, unknown>);
  };

  // Beğeni Gönder
  const handleSendLike = () => {
    if (!user) return;
    setLikeCount((prev) => prev + 1);
    setGoal((prev) =>
      prev && prev.kind === 'likes' ? { ...prev, current: prev.current + 1 } : prev
    );
    spawnFloatingHeart(phase === 'viewer' ? '🩵' : '🤍');
    void roomRef.current?.send('like', { userId: user.id, count: 1 });
  };

  // Hediye Gönder
  const handleSendGift = (gift: LiveGiftDef) => {
    if (!user || !profile) return;
    if (!giftsEnabled && phase === 'viewer') {
      showToast('Bu yayında hediyeler kapalı.');
      return;
    }
    setGiftCount((prev) => prev + 1);
    setGoal((prev) =>
      prev && prev.kind === 'gifts' ? { ...prev, current: prev.current + 1 } : prev
    );
    const payload = {
      userId: user.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      avatarUrl: myAvatarUrl || null,
      gift,
    };
    setGiftBanner({
      id: `${Date.now()}`,
      username: profile.username,
      avatarUrl: myAvatarUrl || null,
      gift,
    });
    window.setTimeout(() => setGiftBanner(null), 3200);
    setSupporters((prev) => ({
      ...prev,
      [user.id]: {
        username: profile.username,
        displayName: profile.display_name || profile.username,
        avatarUrl: myAvatarUrl || null,
        points: (prev[user.id]?.points || 0) + gift.points,
      },
    }));

    const giftComment: LiveCommentItem = {
      id: `gift-${Date.now()}`,
      userId: user.id,
      username: profile.username,
      displayName: profile.display_name || profile.username,
      avatarUrl: myAvatarUrl || null,
      text: `${gift.name} gönderdi ${gift.emoji}`,
      createdAt: new Date().toISOString(),
      giftEmoji: gift.emoji,
      giftName: gift.name,
    };
    setComments((prev) => [...prev.slice(-80), giftComment]);
    void roomRef.current?.send('gift', payload as unknown as Record<string, unknown>);
    void roomRef.current?.send('chat', giftComment as unknown as Record<string, unknown>);
    setActiveModal(null);
  };

  // Reka Uygulama İçi Gönderi Paylaşım Penceresiyle Paylaş
  const handleShareStream = () => {
    if (!roomId) {
      showToast('Yayını başlattıktan sonra sohbetlerde paylaşabilirsin.');
      return;
    }
    setShareSheetOpen(true);
  };

  // Takip Et / Takipten Çık (İzleyici)
  const handleToggleFollowHost = async () => {
    if (!user?.id || !streamMeta?.hostId || streamMeta.hostId === user.id || followBusy) return;
    setFollowBusy(true);
    try {
      if (isFollowingHost) {
        await unfollowUser(user.id, streamMeta.hostId);
        setIsFollowingHost(false);
        showToast(`@${streamMeta.hostUsername} takipten çıkarıldı.`);
      } else {
        await followUser(user.id, streamMeta.hostId);
        setIsFollowingHost(true);
        showToast(`@${streamMeta.hostUsername} takip edildi!`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Takip işlemi başarısız.');
    } finally {
      setFollowBusy(false);
    }
  };

  // Kamera Çevir
  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    setMirrorVideo(next === 'user');
    void startLocalCamera(next);
  };

  // Anket Oyla
  const handleVotePoll = (optionId: string) => {
    if (!poll || !user || votedPollIds[poll.id]) return;
    setVotedPollIds((prev) => ({ ...prev, [poll.id]: optionId }));
    setPoll((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        options: prev.options.map((o) =>
          o.id === optionId ? { ...o, votes: o.votes + 1 } : o
        ),
      };
    });
    void roomRef.current?.send('poll_vote', {
      pollId: poll.id,
      optionId,
      userId: user.id,
    });
  };

  const activeFilter = getMediaFilter(filterName);
  const viewerOnlyList = useMemo(
    () => viewers.filter((v) => v.role === 'viewer'),
    [viewers]
  );
  const liveViewerCount = viewerOnlyList.length;
  const visibilityLabel =
    LIVE_VISIBILITY_OPTIONS.find((v) => v.id === visibility)?.label || 'Herkese Açık';
  const sortedSupporters = useMemo(
    () => Object.values(supporters).sort((a, b) => b.points - a.points),
    [supporters]
  );

  if (!user || !profile) return null;

  const videoClassName = `reka-live-video ${
    !isViewerRoute && mirrorVideo ? 'reka-live-video--mirror' : ''
  } ${layoutMode === 'focus' ? 'reka-live-video--focus' : ''} ${
    layoutMode === 'split' ? 'reka-live-video--split' : ''
  }`;

  const showingScreenShare =
    (phase === 'host_live' && isScreenSharing) || (phase === 'viewer' && hostScreenSharing);

  // Sürüklenebilir Mini PiP sürükleme işleyicileri
  const handlePipPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipPos.x,
      origY: pipPos.y,
      moved: false,
    };
  };

  const handlePipPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = pipDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      st.moved = true;
    }
    const maxX = Math.max(10, window.innerWidth - 136);
    const maxY = Math.max(10, window.innerHeight - 208);
    setPipPos({
      x: Math.max(10, Math.min(maxX, st.origX + dx)),
      y: Math.max(10, Math.min(maxY, st.origY + dy)),
    });
  };

  const handlePipPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = pipDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const wasMoved = st.moved;
    pipDragRef.current = null;
    if (!wasMoved) {
      handleExpandFromPip();
    }
  };

  // =========================================================================
  // KÜÇÜLTÜLMÜŞ SÜRÜKLENEBİLİR MİNİ CANLI YAYIN PENCERESİ (FLOATING PiP)
  // =========================================================================
  if (isMinimized && (phase === 'host_live' || phase === 'viewer')) {
    return (
      <div
        className="reka-live-pip-shell"
        style={{ left: pipPos.x, top: pipPos.y }}
        onPointerDown={handlePipPointerDown}
        onPointerMove={handlePipPointerMove}
        onPointerUp={handlePipPointerUp}
        onPointerCancel={handlePipPointerUp}
        role="region"
        aria-label="Küçültülmüş canlı yayın penceresi"
      >
        {showingScreenShare ? (
          <video
            ref={screenVideoRef}
            className="reka-live-screen-video"
            autoPlay
            playsInline
            muted
          />
        ) : isViewerRoute ? (
          <video
            ref={remoteVideoRef}
            className="reka-live-video"
            autoPlay
            playsInline
            muted={viewerMuted}
          />
        ) : (
          <video
            ref={localVideoRef}
            className={`reka-live-video ${mirrorVideo ? 'reka-live-video--mirror' : ''}`}
            autoPlay
            playsInline
            muted
          />
        )}

        <div className="reka-live-pip-top">
          <span className="reka-live-pip-badge">
            <span className="reka-live-dot" /> CANLI
          </span>
          <button
            type="button"
            className="reka-live-pip-close"
            onClick={(e) => {
              e.stopPropagation();
              if (phase === 'host_live') {
                handleExpandFromPip();
                setActiveModal('end_confirm');
              } else {
                closeLiveSession();
              }
            }}
            aria-label={phase === 'host_live' ? 'Yayını bitir' : 'Yayından çık'}
          >
            <X size={13} />
          </button>
        </div>

        <div className="reka-live-pip-footer">
          <span>@{isViewerRoute ? streamMeta?.hostUsername || 'canlı' : profile.username}</span>
          <span>{formatLiveCount(Math.max(phase === 'viewer' ? 1 : 0, liveViewerCount))}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`reka-live-root ${setupSwipe.swipeClassName}`}
      style={phase === 'setup' ? setupSwipe.swipeStyle : undefined}
    >
      {/* CANLI VİDEO SAHNESİ (Kurulumda üst yarı, yayında ferah tam ekran, ekran paylaşımı & çoklu konuk ızgarası) */}
      <div
        className={`reka-live-stage ${
          phase === 'setup' || phase === 'countdown'
            ? 'reka-live-stage--host'
            : 'reka-live-stage--full'
        }`}
      >
        {showingScreenShare ? (
          <>
            {/* Ana Ekran: Ekran Paylaşımı */}
            <video
              ref={screenVideoRef}
              className="reka-live-screen-video"
              autoPlay
              playsInline
              muted
            />

            {phase === 'host_live' && (
              <div className="reka-live-screen-banner">
                <MonitorUp size={14} />
                <span>Ekran Paylaşılıyor</span>
                <button
                  type="button"
                  onClick={() => void handleToggleLiveScreenShare()}
                  style={{
                    border: 'none',
                    borderRadius: 999,
                    padding: '2px 8px',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Durdur
                </button>
              </div>
            )}

            {/* Sağ Kısımda Minik Dikdörtgen Kamera Kutusu */}
            <div
              className={`reka-live-cam-pip-corner ${
                phase === 'host_live' ? 'reka-live-cam-pip-corner--host' : ''
              }`}
            >
              {isViewerRoute ? (
                <video
                  ref={remoteVideoRef}
                  className="reka-live-video"
                  style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
                  autoPlay
                  playsInline
                  muted={viewerMuted}
                />
              ) : (
                <video
                  ref={localVideoRef}
                  className={`reka-live-video ${mirrorVideo ? 'reka-live-video--mirror' : ''}`}
                  style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
                  autoPlay
                  playsInline
                  muted
                />
              )}
            </div>
          </>
        ) : guests.length > 0 && (phase === 'host_live' || phase === 'viewer') ? (
          <div className={`reka-live-multi-grid reka-live-multi-grid--${Math.min(4, guests.length)}`}>
            {/* Yayıncı Karesi */}
            <div className="reka-live-tile reka-live-tile--host">
              {isViewerRoute ? (
                <video
                  ref={remoteVideoRef}
                  className={videoClassName}
                  style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
                  autoPlay
                  playsInline
                  muted={viewerMuted}
                />
              ) : (
                <video
                  ref={localVideoRef}
                  className={videoClassName}
                  style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
                  autoPlay
                  playsInline
                  muted
                />
              )}
              <div className="reka-live-tile-label">
                <span className="reka-live-tile-role">Yayıncı</span>
                <span>@{isViewerRoute ? streamMeta?.hostUsername || 'yayıncı' : profile.username}</span>
              </div>
            </div>

            {/* Konuk Kareleri (4 kişiye kadar) */}
            {guests.slice(0, MAX_LIVE_GUESTS).map((g) => (
              <GuestVideoTile
                key={g.userId}
                guest={g}
                stream={guestStreams[g.userId]}
                isSelf={g.userId === user.id}
                isHostControl={phase === 'host_live'}
                mutedPlayback={viewerMuted}
                onToggleMuteGuest={handleHostToggleMuteGuest}
                onRemoveGuest={handleHostRemoveGuest}
              />
            ))}
          </div>
        ) : isViewerRoute ? (
          <video
            ref={remoteVideoRef}
            className={videoClassName}
            style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
            autoPlay
            playsInline
            muted={viewerMuted}
            onClick={() => {
              if (viewerMuted && remoteVideoRef.current) {
                remoteVideoRef.current.muted = false;
                setViewerMuted(false);
                showToast('Yayın sesi açıldı');
              }
            }}
          />
        ) : (
          <video
            ref={localVideoRef}
            className={videoClassName}
            style={filterName !== 'none' ? { filter: activeFilter.cssFilter } : undefined}
            autoPlay
            playsInline
            muted
          />
        )}

        {/* Kamera Kapalı / İzleyici Bağlanıyor Katmanı */}
        {!isViewerRoute && (!camEnabled || cameraError) && (
          <div className="reka-live-cam-off">
            <RekaAvatar
              src={myAvatarUrl}
              displayName={profile.display_name}
              username={profile.username}
              size={84}
            />
            <span>{cameraError || 'Kamera kapalı · Ses yayını devam ediyor'}</span>
            {cameraError && (
              <button
                type="button"
                className="reka-live-follow-btn"
                onClick={() => void startLocalCamera(facingMode)}
              >
                Tekrar Dene
              </button>
            )}
          </div>
        )}

        {isViewerRoute && !viewerConnected && phase === 'viewer' && (
          <div className="reka-live-cam-off">
            <RekaAvatar
              src={streamMeta?.hostAvatarUrl}
              displayName={streamMeta?.hostDisplayName || 'Yayıncı'}
              username={streamMeta?.hostUsername || 'reka'}
              size={88}
            />
            <span>
              {streamMeta
                ? `@${streamMeta.hostUsername} canlı yayınına bağlanılıyor...`
                : 'Canlı yayına bağlanılıyor...'}
            </span>
          </div>
        )}

        {/* Seçili Görsel Efekt Katmanı */}
        {effectId !== 'none' && (
          <div className={`reka-live-effect-overlay reka-live-effect--${effectId}`} />
        )}
        <div className="reka-live-scrim-top" />
        <div className="reka-live-scrim-bottom" />

        {/* =================================================================
            1) YAYIN ÖNCESİ KURULUM ÜST BARI
           ================================================================= */}
        {phase === 'setup' && (
          <header className="reka-live-topbar">
            <div className="reka-live-topbar-row">
              <div className="reka-live-topbar-left">
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={() => {
                    closeLiveSession();
                    navigate('/home', { replace: true });
                  }}
                  aria-label="Kapat"
                >
                  <X size={19} />
                </button>
                <div className="reka-live-host-pill">
                  <RekaAvatar
                    src={myAvatarUrl}
                    displayName={profile.display_name}
                    username={profile.username}
                    size={30}
                  />
                  <div className="reka-live-host-meta">
                    <span className="reka-live-host-name reka-inline-name-with-tick">
                      {profile.username}
                      <CreatorTickBadge
                        username={profile.username}
                        accountType={profile.account_type}
                        size={14}
                      />
                    </span>
                    <span className="reka-live-host-sub">
                      <Radio size={11} /> Canlı Yayın Hazırlığı
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </header>
        )}

        {/* =================================================================
            2) YAYINCI CANLI ÜST BAR (GÖRSEL 3)
           ================================================================= */}
        {phase === 'host_live' && (
          <header className="reka-live-topbar">
            <div className="reka-live-topbar-row">
              <div className="reka-live-topbar-left">
                <div className="reka-live-host-pill">
                  <RekaAvatar
                    src={myAvatarUrl}
                    displayName={profile.display_name}
                    username={profile.username}
                    size={34}
                  />
                  <div className="reka-live-host-meta">
                    <span className="reka-live-host-name reka-inline-name-with-tick">
                      {profile.username}
                      <CreatorTickBadge
                        username={profile.username}
                        accountType={profile.account_type}
                        size={14}
                      />
                    </span>
                    <span className="reka-live-host-sub">
                      <Radio size={11} /> Canlı Yayında
                    </span>
                  </div>
                </div>
              </div>

              <div className="reka-live-topbar-right">
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={handleMinimizeToPip}
                  aria-label="Mini pencereye küçült"
                  title="Mini pencereye küçült"
                >
                  <Minimize2 size={16} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={handleShareStream}
                  aria-label="Yayını paylaş"
                >
                  <Share2 size={16} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={() => setActiveModal('more')}
                  aria-label="Daha fazla seçenek"
                >
                  <MoreHorizontal size={16} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={() => setActiveModal('end_confirm')}
                  aria-label="Yayını kapat"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="reka-live-badges-row">
              <div className="reka-live-badges-group">
                <span className="reka-live-pill reka-live-pill--red">
                  <span className="reka-live-dot" /> CANLI
                </span>
                <button
                  type="button"
                  className="reka-live-pill"
                  onClick={() => setActiveModal('viewers')}
                >
                  <Eye size={13} /> {formatLiveCount(liveViewerCount)}
                  <span style={{ opacity: 0.35 }}>|</span>
                  <Clock size={12} /> <LiveDurationClock startedAt={startedAt} active={phase === 'host_live'} />
                </button>
                <button
                  type="button"
                  className="reka-live-pill"
                  onClick={() => setActiveModal('analytics')}
                >
                  <Heart size={13} /> {formatLiveCount(likeCount)}
                </button>
                {(guests.length > 0 || guestRequests.length > 0) && (
                  <button
                    type="button"
                    className="reka-live-pill reka-live-pill--purple"
                    onClick={() => setActiveModal('guests')}
                  >
                    <UserPlus size={12} /> {guests.length}/{MAX_LIVE_GUESTS}
                  </button>
                )}
              </div>
            </div>
          </header>
        )}

        {/* =================================================================
            3) İZLEYİCİ CANLI ÜST BAR (GÖRSEL 4)
           ================================================================= */}
        {phase === 'viewer' && (
          <header className="reka-live-topbar">
            <div className="reka-live-topbar-row">
              <div className="reka-live-topbar-left">
                <div className="reka-live-host-pill reka-live-host-pill--viewer">
                  <RekaAvatar
                    src={streamMeta?.hostAvatarUrl}
                    displayName={streamMeta?.hostDisplayName || 'Yayıncı'}
                    username={streamMeta?.hostUsername || 'reka'}
                    size={28}
                  />
                  <div className="reka-live-host-meta">
                    <span className="reka-live-host-name reka-inline-name-with-tick">
                      {streamMeta?.hostUsername || 'yayıncı'}
                      <CreatorTickBadge username={streamMeta?.hostUsername} size={14} />
                    </span>
                    <span className="reka-live-host-sub">Canlı Yayında</span>
                  </div>
                </div>
                {streamMeta?.hostId && streamMeta.hostId !== user.id && (
                  <button
                    type="button"
                    className={`reka-live-follow-btn ${
                      isFollowingHost ? 'reka-live-follow-btn--following' : ''
                    }`}
                    disabled={followBusy}
                    onClick={() => void handleToggleFollowHost()}
                  >
                    {isFollowingHost ? 'Takipte' : '+ Takip'}
                  </button>
                )}
              </div>

              <div className="reka-live-topbar-right">
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={handleMinimizeToPip}
                  aria-label="Mini pencereye küçült"
                  title="Mini pencereye küçült"
                >
                  <Minimize2 size={15} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={handleShareStream}
                  aria-label="Yayını paylaş"
                >
                  <Share2 size={15} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={() => setActiveModal('more')}
                  aria-label="Seçenekler"
                >
                  <MoreHorizontal size={15} />
                </button>
                <button
                  type="button"
                  className="reka-live-circle-btn"
                  onClick={() => {
                    closeLiveSession();
                    navigate('/home', { replace: true });
                  }}
                  aria-label="Yayından çık"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {!cleanMode && (
              <div className="reka-live-badges-row">
                <div className="reka-live-badges-group">
                  <span className="reka-live-pill reka-live-pill--purple">
                    <span className="reka-live-dot" /> Canlı
                  </span>
                  <button
                    type="button"
                    className="reka-live-pill"
                    onClick={() => setActiveModal('viewers')}
                  >
                    <Eye size={13} /> {formatLiveCount(Math.max(1, liveViewerCount))}
                  </button>
                </div>
                <div className="reka-live-badges-group">
                  <button
                    type="button"
                    className="reka-live-pill"
                    onClick={() => setActiveModal('viewer_info')}
                  >
                    <Video size={13} /> {category} <ChevronDown size={13} />
                  </button>
                </div>
              </div>
            )}
          </header>
        )}

        {/* SAĞ DİKEY YAYINCI ARAÇ ÇUBUĞU (FERAH & AZ BUTONLU) */}
        {(phase === 'setup' || phase === 'host_live') && (
          <aside
            className={`reka-live-side-rail ${
              phase === 'setup' ? 'reka-live-side-rail--setup' : ''
            }`}
            aria-label="Yayın araçları"
          >
            <button type="button" className="reka-live-rail-btn" onClick={handleFlipCamera}>
              <RefreshCw size={17} />
              <span>Çevir</span>
            </button>
            <button
              type="button"
              className={`reka-live-rail-btn ${
                stripTool === 'filters' || filterName !== 'none' ? 'reka-live-rail-btn--active' : ''
              }`}
              onClick={() => setStripTool((p) => (p === 'filters' ? null : 'filters'))}
            >
              <Wand2 size={17} />
              <span>Filtre</span>
            </button>
            <button
              type="button"
              className={`reka-live-rail-btn ${
                stripTool === 'effects' || effectId !== 'none' ? 'reka-live-rail-btn--active' : ''
              }`}
              onClick={() => setStripTool((p) => (p === 'effects' ? null : 'effects'))}
            >
              <Sparkles size={17} />
              <span>Efekt</span>
            </button>
            {phase === 'host_live' && (
              <>
                <button
                  type="button"
                  className={`reka-live-rail-btn ${
                    guests.length > 0 || guestRequests.length > 0 ? 'reka-live-rail-btn--active' : ''
                  }`}
                  onClick={() => setActiveModal('guests')}
                >
                  <UserPlus size={17} />
                  <span>Konuk</span>
                  {(guests.length > 0 || guestRequests.length > 0) && (
                    <span className="reka-live-rail-badge">
                      {guestRequests.length > 0 ? `+${guestRequests.length}` : guests.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`reka-live-rail-btn ${
                    isScreenSharing ? 'reka-live-rail-btn--active' : ''
                  }`}
                  onClick={() => void handleToggleLiveScreenShare()}
                  aria-label="Ekran paylaş"
                >
                  {isScreenSharing ? <MonitorOff size={17} /> : <MonitorUp size={17} />}
                  <span>Ekran</span>
                </button>
              </>
            )}
            <button
              type="button"
              className={`reka-live-rail-btn ${!micEnabled ? 'reka-live-rail-btn--muted' : ''}`}
              onClick={() => {
                setMicEnabled((p) => !p);
                showToast(micEnabled ? 'Mikrofon kapatıldı' : 'Mikrofon açıldı');
              }}
            >
              {micEnabled ? <Mic size={17} /> : <MicOff size={17} />}
              <span>Ses</span>
            </button>
            <button
              type="button"
              className={`reka-live-rail-btn ${
                activeVoiceEffectId ? 'reka-live-rail-btn--active' : ''
              }`}
              onClick={() => setVoiceFxOpen(true)}
              aria-label="Canlı ses efektleri"
            >
              <Music2 size={17} />
              <span>Ses FX</span>
            </button>
          </aside>
        )}

        {/* İZLEYİCİYE GELEN CANLI KONUK DAVETİ KARTI */}
        {phase === 'viewer' && incomingGuestInvite && (
          <div className="reka-live-guest-invite-banner" role="dialog" aria-label="Konuk daveti">
            <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
              🎙️ @{incomingGuestInvite.hostUsername} seni canlı yayına konuk olarak davet etti!
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="reka-live-start-btn"
                style={{ height: 38, fontSize: '0.82rem' }}
                onClick={handleViewerAcceptInvite}
              >
                Katıl (Kamera & Ses)
              </button>
              <button
                type="button"
                className="reka-live-end-btn"
                style={{ height: 38, flex: '0 0 auto', padding: '0 14px', fontSize: '0.82rem' }}
                onClick={() => setIncomingGuestInvite(null)}
              >
                Reddet
              </button>
            </div>
          </div>
        )}

        {/* CANLI HEDEF, AKTİF ANKET & EŞZAMANLI ŞARKI ÇUBUĞU */}
        {(phase === 'host_live' || phase === 'viewer') &&
          !cleanMode &&
          (goal || poll?.active || liveMusic) && (
            <div className="reka-live-floating-widget">
              {liveMusic && (
                <div className="reka-live-music-pill">
                  {liveMusic.coverUrl ? (
                    <img
                      src={liveMusic.coverUrl}
                      alt=""
                      className={`reka-live-music-disc ${
                        liveMusic.isPlaying ? 'reka-live-music-disc--spin' : ''
                      }`}
                    />
                  ) : (
                    <span
                      className={`reka-live-music-disc ${
                        liveMusic.isPlaying ? 'reka-live-music-disc--spin' : ''
                      }`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#0891b2',
                      }}
                    >
                      <Disc3 size={15} />
                    </span>
                  )}
                  <div className="reka-live-music-info">
                    <strong>{liveMusic.title}</strong>
                    <small>{liveMusic.artist}</small>
                  </div>
                  {phase === 'host_live' ? (
                    <>
                      <button
                        type="button"
                        className="reka-live-music-mini-btn"
                        onClick={handleHostToggleMusicPlay}
                        aria-label={liveMusic.isPlaying ? 'Müziği duraklat' : 'Müziği devam ettir'}
                      >
                        {liveMusic.isPlaying ? <Pause size={13} /> : <Play size={13} />}
                      </button>
                      <button
                        type="button"
                        className="reka-live-music-mini-btn"
                        onClick={handleHostStopMusic}
                        aria-label="Müziği kapat"
                      >
                        <X size={13} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="reka-live-music-mini-btn"
                      onClick={() => setLocalMusicMuted((p) => !p)}
                      aria-label={localMusicMuted ? 'Müzik sesini aç' : 'Müzik sesini kapat'}
                    >
                      {localMusicMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </button>
                  )}
                </div>
              )}
            {goal && (
              <div className="reka-live-goal-pill">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <strong>{goal.title}</strong>
                  <span>
                    {goal.current}/{goal.target}
                  </span>
                </div>
                <div className="reka-live-goal-bar">
                  <div
                    className="reka-live-goal-fill"
                    style={{
                      width: `${Math.min(100, Math.round((goal.current / Math.max(1, goal.target)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {poll?.active && (
              <div className="reka-live-poll-card">
                <div className="reka-live-poll-q">📊 {poll.question}</div>
                {poll.options.map((opt) => {
                  const total = poll.options.reduce((s, o) => s + o.votes, 0);
                  const pct = total > 0 ? Math.round((opt.votes / total) * 100) : 0;
                  const voted = votedPollIds[poll.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className="reka-live-poll-opt"
                      onClick={() => handleVotePoll(opt.id)}
                    >
                      <span className="reka-live-poll-opt-fill" style={{ width: `${pct}%` }} />
                      <span style={{ position: 'relative' }}>
                        {voted ? '✓ ' : ''}
                        {opt.label}
                      </span>
                      <span style={{ position: 'relative' }}>{pct}%</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* HEDİYE BİLDİRİMİ */}
        {giftBanner && (
          <div className="reka-live-gift-toast">
            <RekaAvatar
              src={giftBanner.avatarUrl}
              displayName={giftBanner.username}
              username={giftBanner.username}
              size={28}
            />
            <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              @{giftBanner.username} · {giftBanner.gift.name} {giftBanner.gift.emoji}
            </span>
          </div>
        )}

        {/* YÜKSELEN KALPLER */}
        <div className="reka-live-hearts-layer" aria-hidden="true">
          {floatingHearts.map((h) => (
            <span
              key={h.id}
              className="reka-live-float-heart"
              style={{ right: `${12 + h.offsetX}px` }}
            >
              {h.emoji}
            </span>
          ))}
        </div>

        {/* CANLI YORUM AKIŞI + SABİTLENMİŞ MESAJ */}
        {(phase === 'host_live' || phase === 'viewer') && !cleanMode && (
          <div
            className={`reka-live-chat-overlay ${
              phase === 'viewer' ? 'reka-live-chat-overlay--viewer' : ''
            }`}
          >
            <div className="reka-live-comments-scroll">
              {comments.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`reka-live-comment-row ${
                    c.giftEmoji ? 'reka-live-comment-row--gift' : ''
                  }`}
                  onClick={() => {
                    if (phase === 'host_live' || moderators.includes(user.id)) {
                      setSelectedComment(c);
                    }
                  }}
                >
                  <RekaAvatar
                    src={c.avatarUrl}
                    displayName={c.displayName}
                    username={c.username}
                    size={22}
                  />
                  <span className="reka-live-comment-body">
                    {c.isHost && <span className="reka-live-comment-badge">Yayıncı</span>}
                    {c.isMod && !c.isHost && <span className="reka-live-comment-badge">Mod</span>}
                    <span className="reka-live-comment-user">{c.username}</span>
                    {(() => {
                      const parsed = parseCreatorTextStyle(c.text);
                      return parsed.cssStyle ? (
                        <span style={parsed.cssStyle}>{parsed.text}</span>
                      ) : (
                        parsed.text
                      );
                    })()}
                  </span>
                </button>
              ))}
              <div ref={commentsEndRef} />
            </div>

            {pinnedComment && (
              <div className="reka-live-pinned-card">
                <RekaAvatar
                  src={pinnedComment.authorAvatarUrl}
                  displayName={pinnedComment.authorDisplayName}
                  username={pinnedComment.authorUsername}
                  size={30}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="reka-live-pinned-meta">
                    <span>{pinnedComment.authorUsername}</span>
                    <BadgeCheck size={13} color="#ffffff" fill="#06b6d4" />
                    <span className="reka-live-pinned-tag">
                      <Pin size={11} style={{ verticalAlign: 'middle' }} /> Sabitlendi
                    </span>
                  </div>
                  <div className="reka-live-pinned-text">
                    {(() => {
                      const parsed = parseCreatorTextStyle(pinnedComment.text);
                      return parsed.cssStyle ? (
                        <span style={parsed.cssStyle}>{parsed.text}</span>
                      ) : (
                        parsed.text
                      );
                    })()}
                  </div>
                </div>
                {phase === 'host_live' && (
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#6b7280',
                      cursor: 'pointer',
                    }}
                    onClick={() => setPinnedComment(null)}
                    aria-label="Sabitlemeyi kaldır"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* YAYINCI TAM EKRAN ALT ÇUBUĞU (FERAH & DERLİ TOPLU) */}
        {phase === 'host_live' && (
          <div className="reka-live-host-bottom-wrap">
            <div className="reka-live-host-inline-bar">
              <div className="reka-live-input-pill">
                <input
                  ref={chatInputRef}
                  type="text"
                  value={draftComment}
                  onChange={(e) => setDraftComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendComment();
                  }}
                  style={buildInlineCreatorTextCss(liveTextStyle)}
                  placeholder="Mesaj yaz..."
                />
                <CreatorTextStyleTrigger
                  compact
                  enabled={hasCreatorFeatures(profile)}
                  styleValue={liveTextStyle}
                  onChange={setLiveTextStyle}
                  sampleText={draftComment}
                  title="Canlı Yayın Yazı Stili, Renk & Efekt"
                />
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', color: '#ffffff', cursor: 'pointer' }}
                  onClick={() => setStripTool((p) => (p === 'emojis' ? null : 'emojis'))}
                  aria-label="Emoji"
                >
                  <Smile size={19} />
                </button>
                {draftComment.trim() && (
                  <button
                    type="button"
                    style={{ border: 'none', background: 'transparent', color: '#22d3ee', cursor: 'pointer' }}
                    onClick={handleSendComment}
                    aria-label="Gönder"
                  >
                    <Send size={18} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="reka-live-circle-btn"
                onClick={() => setActiveModal('gifts')}
                aria-label="Hediyeler"
              >
                <Gift size={17} />
              </button>
              <button
                type="button"
                className="reka-live-circle-btn"
                onClick={() => handleSendGift(LIVE_GIFTS[0])}
                aria-label="Kiraz çiçeği gönder"
              >
                🌸
              </button>
            </div>

            <div className="reka-live-host-control-strip">
              <button
                type="button"
                className="reka-live-studio-trigger"
                onClick={() => setActiveModal('studio')}
              >
                <SlidersHorizontal size={16} />
                <span>Yönetim</span>
              </button>

              <button
                type="button"
                className="reka-live-end-btn"
                style={{ height: 42, background: 'rgba(255, 255, 255, 0.92)' }}
                onClick={() => setActiveModal('end_confirm')}
              >
                <Square size={13} fill="currentColor" />
                <span>Yayını Bitir</span>
              </button>

              <button
                type="button"
                className={`reka-live-dock-circle ${!camEnabled ? 'reka-live-dock-circle--off' : ''}`}
                style={{ width: 42, height: 42 }}
                onClick={() => {
                  setCamEnabled((p) => !p);
                  showToast(camEnabled ? 'Kamera kapatıldı' : 'Kamera açıldı');
                }}
                aria-label={camEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
              >
                {camEnabled ? <Video size={18} /> : <VideoOff size={18} />}
              </button>
            </div>
          </div>
        )}

        {/* AKTİF KONUK KENDİ KONTROL BARI (İZLEYİCİ KONUK OLDUĞUNDA) */}
        {phase === 'viewer' && isActiveGuest && (
          <div className="reka-live-guest-self-bar">
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#a5f3fc' }}>
              🎙️ Canlı Konuksun
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="reka-live-tile-mini-btn"
                onClick={() => setGuestMicEnabled((p) => !p)}
                aria-label={guestMicEnabled ? 'Mikrofonu kapat' : 'Mikrofonu aç'}
              >
                {guestMicEnabled ? <Mic size={14} /> : <MicOff size={14} color="#f87171" />}
              </button>
              <button
                type="button"
                className="reka-live-tile-mini-btn"
                onClick={() => setGuestCamEnabled((p) => !p)}
                aria-label={guestCamEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
              >
                {guestCamEnabled ? <Video size={14} /> : <VideoOff size={14} color="#f87171" />}
              </button>
              <button
                type="button"
                className="reka-live-follow-btn"
                style={{
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  padding: '5px 10px',
                }}
                onClick={handleLeaveGuestSeat}
              >
                Ayrıl
              </button>
            </div>
          </div>
        )}

        {/* İZLEYİCİ SAĞ AKSİYON SÜTUNU */}
        {phase === 'viewer' && !cleanMode && (
          <div className="reka-live-viewer-rail">
            <button type="button" className="reka-live-viewer-action" onClick={handleSendLike}>
              <span className="reka-live-viewer-action-circle reka-live-viewer-action-circle--heart">
                <Heart size={20} fill="#06b6d4" color="#06b6d4" />
              </span>
              <span>{formatLiveCount(likeCount)}</span>
            </button>

            <button
              type="button"
              className="reka-live-viewer-action"
              onClick={() => {
                if (isActiveGuest) {
                  handleLeaveGuestSeat();
                } else {
                  handleRequestJoinAsGuest();
                }
              }}
              aria-label="Canlı yayına konuk ol"
            >
              <span
                className="reka-live-viewer-action-circle"
                style={
                  isActiveGuest || guestRequestPending
                    ? { background: '#06b6d4', color: '#ffffff' }
                    : undefined
                }
              >
                <UserPlus size={18} />
              </span>
              <span>{isActiveGuest ? 'Konuk' : guestRequestPending ? 'Bekle' : 'Katıl'}</span>
            </button>

            <button
              type="button"
              className="reka-live-viewer-action"
              onClick={() => setActiveModal('gifts')}
              aria-label="Hediye gönder"
            >
              <span className="reka-live-viewer-action-circle">
                <Gift size={19} />
              </span>
            </button>

            <button
              type="button"
              className="reka-live-viewer-action"
              onClick={() => {
                if (poll?.active || goal) {
                  setActiveModal('viewer_info');
                } else {
                  chatInputRef.current?.focus();
                }
              }}
              aria-label="Soru ve etkileşim"
            >
              <span className="reka-live-viewer-action-circle">
                <MessageCircle size={18} />
              </span>
            </button>
          </div>
        )}

        {/* İZLEYİCİ ALT MESAJ & HEDİYE BARI (GÖRSEL 4) */}
        {phase === 'viewer' && (
          <div className="reka-live-viewer-bottom">
            <div className="reka-live-input-pill reka-live-input-pill--light">
              <input
                ref={chatInputRef}
                type="text"
                value={draftComment}
                onChange={(e) => setDraftComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendComment();
                }}
                style={buildInlineCreatorTextCss(liveTextStyle)}
                placeholder={chatEnabled ? 'Mesaj yaz...' : 'Sohbet kapalı'}
                disabled={!chatEnabled}
              />
              <CreatorTextStyleTrigger
                compact
                enabled={hasCreatorFeatures(profile) && chatEnabled}
                styleValue={liveTextStyle}
                onChange={setLiveTextStyle}
                sampleText={draftComment}
                title="Canlı Sohbet Yazı Stili, Renk & Efekt"
              />
              <button
                type="button"
                style={{ border: 'none', background: 'transparent', color: '#4b5563', cursor: 'pointer' }}
                onClick={() => setStripTool((p) => (p === 'emojis' ? null : 'emojis'))}
                aria-label="Emoji"
              >
                <Smile size={19} />
              </button>
              {draftComment.trim() && (
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', color: '#06b6d4', cursor: 'pointer' }}
                  onClick={handleSendComment}
                  aria-label="Gönder"
                >
                  <Send size={18} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="reka-live-viewer-round-btn"
              onClick={() => setActiveModal('viewer_info')}
              aria-label="Yayın bilgileri ve etkinlikler"
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              className="reka-live-viewer-round-btn"
              onClick={() => handleSendGift(LIVE_GIFTS[0])}
              aria-label="Kiraz çiçeği gönder"
            >
              🌸
            </button>
            <button
              type="button"
              className="reka-live-viewer-round-btn"
              onClick={() => setActiveModal('viewer_supporters')}
              aria-label="Destekçiler"
            >
              <Crown size={17} />
            </button>
            <button
              type="button"
              className="reka-live-viewer-round-btn reka-live-viewer-round-btn--purple"
              onClick={() => setActiveModal('gifts')}
              aria-label="Hediye kutusu"
            >
              <Gift size={17} />
            </button>
          </div>
        )}

        {/* AÇILIR HIZLI ÇUBUKLAR (FİLTRELER / EFEKTLER / YERLEŞİM / EMOJİ) */}
        {stripTool && (
          <div className="reka-live-strip-popup">
            {stripTool === 'filters' &&
              (hasCreatorFeatures(profile)
                ? getMediaFiltersForUser(true)
                : MEDIA_FILTER_LIST.slice(0, 14)
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`reka-live-strip-chip ${
                    filterName === f.id ? 'reka-live-strip-chip--active' : ''
                  }`}
                  onClick={() => setFilterName(f.id)}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: f.swatchGradient,
                    }}
                  />
                  {f.label}
                </button>
              ))}

            {stripTool === 'effects' &&
              LIVE_EFFECTS.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  className={`reka-live-strip-chip ${
                    effectId === ef.id ? 'reka-live-strip-chip--active' : ''
                  }`}
                  onClick={() => setEffectId(ef.id)}
                >
                  <span>{ef.emoji}</span> {ef.label}
                </button>
              ))}

            {stripTool === 'layout' &&
              (
                [
                  { id: 'full', label: 'Tam Ekran' },
                  { id: 'focus', label: 'Yakın Odak' },
                  { id: 'split', label: 'Çerçeveli Sahne' },
                ] as const
              ).map((ly) => (
                <button
                  key={ly.id}
                  type="button"
                  className={`reka-live-strip-chip ${
                    layoutMode === ly.id ? 'reka-live-strip-chip--active' : ''
                  }`}
                  onClick={() => setLayoutMode(ly.id)}
                >
                  {ly.label}
                </button>
              ))}

            {stripTool === 'emojis' &&
              QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="reka-live-strip-chip"
                  style={{ fontSize: '1.15rem', padding: '5px 10px' }}
                  onClick={() => {
                    setDraftComment((prev) => `${prev}${em}`);
                    setStripTool(null);
                  }}
                >
                  {em}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* ===================================================================
          KURULUM ALT PANELİ (YAYIN ÖNCESİ AYARLAR + MOD GEÇİŞ HAPI)
         =================================================================== */}
      {phase === 'setup' && (
        <section className="reka-live-host-dock" aria-label="Canlı yayın kurulum ayarları">
          <div className="reka-live-title-card">
            {myAvatarUrl ? (
              <img src={myAvatarUrl} alt="" className="reka-live-title-thumb" />
            ) : (
              <div className="reka-live-title-thumb" />
            )}
            <div className="reka-live-title-text">
              <small>Yayın Başlığı</small>
              <strong>{title}</strong>
            </div>
            <button
              type="button"
              className="reka-live-dock-circle"
              style={{ width: 34, height: 34 }}
              onClick={() => {
                setTitleDraft(title);
                setActiveModal('title');
              }}
              aria-label="Yayın başlığını düzenle"
            >
              <Pencil size={15} />
            </button>
          </div>

          <div className="reka-live-chips-row">
            <button
              type="button"
              className="reka-live-meta-chip"
              onClick={() => setActiveModal('category')}
            >
              <Gamepad2 size={16} />
              <div className="reka-live-meta-chip-text">
                <small>Kategori</small>
                <strong>{category}</strong>
              </div>
              <ChevronDown size={14} />
            </button>

            <button
              type="button"
              className="reka-live-meta-chip"
              onClick={() => setActiveModal('visibility')}
            >
              <Users size={16} />
              <div className="reka-live-meta-chip-text">
                <small>Görünürlük</small>
                <strong>{visibilityLabel}</strong>
              </div>
              <ChevronDown size={14} />
            </button>
          </div>

          <div className="reka-live-bottom-actions">
            <button
              type="button"
              className={`reka-live-dock-circle ${activeVoiceEffectId ? 'reka-live-dock-circle--active' : ''}`}
              onClick={() => setVoiceFxOpen(true)}
              aria-label="Canlı ses efektleri"
              title="Canlı ses efektleri"
            >
              <Music2 size={19} />
            </button>

            <button
              type="button"
              className="reka-live-start-btn"
              onClick={handleStartCountdown}
            >
              <Radio size={18} />
              <span>Canlı Yayını Başlat</span>
            </button>

            <button
              type="button"
              className={`reka-live-dock-circle ${!camEnabled ? 'reka-live-dock-circle--off' : ''}`}
              onClick={() => setCamEnabled((p) => !p)}
              aria-label={camEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
            >
              {camEnabled ? <Video size={19} /> : <VideoOff size={19} />}
            </button>
          </div>

          {/* Alt Gönderi / Hikâye / Reks / Canlı Geçiş Hapı */}
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 2 }}>
            <div
              className="composer-mode-switcher"
              style={{ position: 'static', transform: 'none' }}
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => {
                  closeLiveSession();
                  navigate('/create');
                }}
              >
                GÖNDERİ
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => {
                  closeLiveSession();
                  navigate('/create/story');
                }}
              >
                HİKÂYE
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => {
                  closeLiveSession();
                  navigate('/create/reks');
                }}
              >
                REKS
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="composer-mode-btn composer-mode-btn--active"
              >
                CANLI
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================
          YAYINCI YÖNETİM PANELİ (FERAH AÇILIR ÇEKMECE — TAM EKRANI DARALTMAZ)
         =================================================================== */}
      <BottomSheet
        open={activeModal === 'studio'}
        onClose={() => setActiveModal(null)}
        title="Yayın Yönetimi"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="reka-live-tools-grid">
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('guests')}
            >
              <UserPlus size={19} color="#0891b2" />
              <span>Konuklar ({guests.length}/{MAX_LIVE_GUESTS})</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('viewers')}
            >
              <Users size={19} />
              <span>İzleyiciler ({formatLiveCount(liveViewerCount)})</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('events')}
            >
              <Star size={19} color="#0891b2" />
              <span>Etkinlikler</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('chat_mgmt')}
            >
              <MessageSquare size={19} />
              <span>Sohbet Yönetimi</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('moderators')}
            >
              <Shield size={19} />
              <span>Moderatörler ({moderators.length})</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('analytics')}
            >
              <BarChart3 size={19} />
              <span>Yayın Analitiği</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => {
                setGoalTitleDraft(goal?.title || '100 Beğeni Hedefi');
                setGoalTargetDraft(String(goal?.target || 100));
                setGoalKindDraft(goal?.kind || 'likes');
                setActiveModal('goals');
              }}
            >
              <ListChecks size={19} />
              <span>Hedefler</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => {
                setActiveModal(null);
                void handleToggleLiveScreenShare();
              }}
            >
              {isScreenSharing ? <MonitorOff size={19} color="#dc2626" /> : <MonitorUp size={19} color="#0891b2" />}
              <span>{isScreenSharing ? 'Paylaşımı Durdur' : 'Ekran Paylaş'}</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => {
                setActiveModal(null);
                setStripTool('layout');
              }}
            >
              <LayoutGrid size={19} />
              <span>Yerleşim</span>
            </button>
            <button
              type="button"
              className="reka-live-tool-tile"
              onClick={() => setActiveModal('settings')}
            >
              <Settings size={19} />
              <span>Ayarlar</span>
            </button>
          </div>

          <div className="reka-live-title-card">
            {myAvatarUrl ? (
              <img src={myAvatarUrl} alt="" className="reka-live-title-thumb" />
            ) : (
              <div className="reka-live-title-thumb" />
            )}
            <div className="reka-live-title-text">
              <small>Yayın Başlığı</small>
              <strong>{title}</strong>
            </div>
            <button
              type="button"
              className="reka-live-dock-circle"
              style={{ width: 34, height: 34 }}
              onClick={() => {
                setTitleDraft(title);
                setActiveModal('title');
              }}
              aria-label="Başlığı düzenle"
            >
              <Pencil size={15} />
            </button>
          </div>

          <div className="reka-live-chips-row">
            <button
              type="button"
              className="reka-live-meta-chip"
              onClick={() => setActiveModal('category')}
            >
              <Gamepad2 size={16} />
              <div className="reka-live-meta-chip-text">
                <small>Kategori</small>
                <strong>{category}</strong>
              </div>
              <ChevronDown size={14} />
            </button>

            <button
              type="button"
              className="reka-live-meta-chip"
              onClick={() => setActiveModal('visibility')}
            >
              <Users size={16} />
              <div className="reka-live-meta-chip-text">
                <small>Görünürlük</small>
                <strong>{visibilityLabel}</strong>
              </div>
              <ChevronDown size={14} />
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* KONUK YÖNETİMİ (4 KİŞİYE KADAR) */}
      <BottomSheet
        open={activeModal === 'guests'}
        onClose={() => setActiveModal(null)}
        title={`Canlı Yayın Konukları (${guests.length}/${MAX_LIVE_GUESTS})`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {guestRequests.length > 0 && (
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0891b2', marginBottom: 6 }}>
                Katılma İstekleri ({guestRequests.length})
              </div>
              <div className="sheet-menu-list">
                {guestRequests.map((req) => (
                  <div
                    key={req.userId}
                    className="sheet-menu-item"
                    style={{ justifyContent: 'space-between', cursor: 'default' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RekaAvatar
                        src={req.avatarUrl}
                        displayName={req.displayName}
                        username={req.username}
                        size={34}
                      />
                      <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>@{req.username}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="reka-live-follow-btn"
                        disabled={guests.length >= MAX_LIVE_GUESTS}
                        onClick={() => handleHostAcceptGuestRequest(req)}
                      >
                        Kabul Et
                      </button>
                      <button
                        type="button"
                        className="reka-live-strip-chip"
                        onClick={() => handleHostDeclineGuestRequest(req.userId)}
                      >
                        Reddet
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4b5563', marginBottom: 6 }}>
              Aktif Konuklar ({guests.length}/{MAX_LIVE_GUESTS})
            </div>
            {guests.length === 0 ? (
              <p style={{ color: '#6b7280', fontSize: '0.84rem', margin: '4px 0' }}>
                Henüz konuk yok. Aşağıdaki izleyicilerden en fazla {MAX_LIVE_GUESTS} kişiyi yayına davet edebilirsin.
              </p>
            ) : (
              <div className="sheet-menu-list">
                {guests.map((g) => (
                  <div
                    key={g.userId}
                    className="sheet-menu-item"
                    style={{ justifyContent: 'space-between', cursor: 'default' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RekaAvatar
                        src={g.avatarUrl}
                        displayName={g.displayName}
                        username={g.username}
                        size={34}
                      />
                      <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>@{g.username}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="reka-live-strip-chip"
                        onClick={() => handleHostToggleMuteGuest(g.userId)}
                      >
                        {g.muted ? 'Sesi Aç' : 'Sustur'}
                      </button>
                      <button
                        type="button"
                        className="reka-live-strip-chip"
                        style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                        onClick={() => handleHostRemoveGuest(g.userId)}
                      >
                        Çıkar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4b5563', marginBottom: 6 }}>
              İzleyicilerden Davet Et
            </div>
            {viewerOnlyList.filter((v) => !guests.some((g) => g.userId === v.userId)).length === 0 ? (
              <p style={{ color: '#6b7280', fontSize: '0.84rem', margin: '4px 0' }}>
                Davet edilebilecek başka aktif izleyici yok.
              </p>
            ) : (
              <div className="sheet-menu-list">
                {viewerOnlyList
                  .filter((v) => !guests.some((g) => g.userId === v.userId))
                  .map((v) => (
                    <div
                      key={v.userId}
                      className="sheet-menu-item"
                      style={{ justifyContent: 'space-between', cursor: 'default' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <RekaAvatar
                          src={v.avatarUrl}
                          displayName={v.displayName}
                          username={v.username}
                          size={34}
                        />
                        <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>@{v.username}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-live-follow-btn"
                        disabled={guests.length >= MAX_LIVE_GUESTS}
                        onClick={() => handleHostInviteViewer(v)}
                      >
                        Davet Et
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* GERİ SAYIM KATMANI */}
      {phase === 'countdown' && (
        <div className="reka-live-countdown">
          <strong>{countdownVal}</strong>
          <span style={{ marginTop: 8, fontWeight: 600 }}>Canlı yayın başlıyor...</span>
        </div>
      )}

      {/* YAYIN BİTTİ EKRANI (İZLEYİCİ) */}
      {phase === 'ended' && isViewerRoute && (
        <div className="reka-live-countdown">
          <RekaAvatar
            src={streamMeta?.hostAvatarUrl}
            displayName={streamMeta?.hostDisplayName || 'Yayıncı'}
            username={streamMeta?.hostUsername || 'reka'}
            size={84}
          />
          <h3 style={{ margin: '14px 0 6px' }}>Canlı yayın sona erdi</h3>
          <p style={{ margin: '0 0 18px', opacity: 0.8, fontSize: '0.88rem' }}>
            Katıldığın için teşekkürler!
          </p>
          <button
            type="button"
            className="reka-live-follow-btn"
            onClick={() => {
              closeLiveSession();
              navigate('/home', { replace: true });
            }}
          >
            Ana Sayfaya Dön
          </button>
        </div>
      )}

      {/* TOAST */}
      {toast && <div className="reka-live-toast">{toast}</div>}

      {/* ===================================================================
          TÜM ÇALIŞAN ALT SAYFALAR / MODALLAR
         =================================================================== */}

      {/* 1) İzleyiciler */}
      <BottomSheet
        open={activeModal === 'viewers'}
        onClose={() => setActiveModal(null)}
        title={`İzleyiciler (${liveViewerCount})`}
      >
        {viewerOnlyList.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '0.88rem', padding: '12px 0' }}>
            Henüz katılan izleyici yok. Yayını paylaşarak arkadaşlarını davet edebilirsin.
          </p>
        ) : (
          <div className="sheet-menu-list">
            {viewerOnlyList.map((v) => {
              const isMod = moderators.includes(v.userId);
              const isMuted = mutedUserIds.includes(v.userId);
              return (
                <div
                  key={v.userId}
                  className="sheet-menu-item"
                  style={{ justifyContent: 'space-between', cursor: 'default' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <RekaAvatar
                      src={v.avatarUrl}
                      displayName={v.displayName}
                      username={v.username}
                      size={36}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        @{v.username} {isMod ? '· Mod' : ''}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#6b7280' }}>{v.displayName}</div>
                    </div>
                  </div>
                  {phase === 'host_live' && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {!guests.some((g) => g.userId === v.userId) && guests.length < MAX_LIVE_GUESTS && (
                        <button
                          type="button"
                          className="reka-live-strip-chip reka-live-strip-chip--active"
                          onClick={() => handleHostInviteViewer(v)}
                        >
                          Konuk Al
                        </button>
                      )}
                      <button
                        type="button"
                        className="reka-live-strip-chip"
                        onClick={() => {
                          setModerators((prev) =>
                            isMod ? prev.filter((id) => id !== v.userId) : [...prev, v.userId]
                          );
                          showToast(isMod ? 'Moderatörlük alındı' : `@${v.username} moderatör oldu`);
                        }}
                      >
                        {isMod ? 'Mod Al' : 'Mod Yap'}
                      </button>
                      <button
                        type="button"
                        className="reka-live-strip-chip"
                        onClick={() => {
                          setMutedUserIds((prev) =>
                            isMuted ? prev.filter((id) => id !== v.userId) : [...prev, v.userId]
                          );
                          showToast(isMuted ? 'Susturma kaldırıldı' : `@${v.username} susturuldu`);
                        }}
                      >
                        {isMuted ? 'Aç' : 'Sustur'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* 2) Sohbet Yönetimi */}
      <BottomSheet
        open={activeModal === 'chat_mgmt'}
        onClose={() => setActiveModal(null)}
        title="Sohbet Yönetimi"
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'space-between' }}
            onClick={() => {
              setChatEnabled((p) => !p);
              showToast(chatEnabled ? 'Sohbet kapatıldı' : 'Sohbet açıldı');
            }}
          >
            <span>İzleyici yorumlarına izin ver</span>
            <strong>{chatEnabled ? 'Açık' : 'Kapalı'}</strong>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'space-between' }}
            onClick={() => {
              const next = slowModeSec === 0 ? 5 : slowModeSec === 5 ? 15 : 0;
              setSlowModeSec(next);
              showToast(next === 0 ? 'Yavaş mod kapatıldı' : `Yavaş mod: ${next} saniye`);
            }}
          >
            <span>Yavaş mod</span>
            <strong>{slowModeSec === 0 ? 'Kapalı' : `${slowModeSec} sn`}</strong>
          </button>

          <div style={{ display: 'flex', gap: 8, padding: '8px 0' }}>
            <input
              type="text"
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value)}
              placeholder="Sabitlenecek duyuru yaz..."
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #d5dbe6',
                fontSize: '0.88rem',
              }}
            />
            <button
              type="button"
              className="reka-live-follow-btn"
              onClick={() => {
                if (!pinDraft.trim()) return;
                setPinnedComment({
                  authorUsername: profile.username,
                  authorDisplayName: profile.display_name || profile.username,
                  authorAvatarUrl: myAvatarUrl || null,
                  text: pinDraft.trim(),
                });
                setPinDraft('');
                showToast('Mesaj sabitlendi');
              }}
            >
              Sabitle
            </button>
          </div>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setComments([]);
              showToast('Sohbet ekranı temizlendi');
              setActiveModal(null);
            }}
          >
            <span>Sohbeti temizle</span>
          </button>
        </div>
      </BottomSheet>

      {/* 3) Moderatörler */}
      <BottomSheet
        open={activeModal === 'moderators'}
        onClose={() => setActiveModal(null)}
        title={`Moderatörler (${moderators.length})`}
      >
        {moderators.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '0.88rem', padding: '10px 0' }}>
            Henüz moderatör eklenmedi. İzleyiciler listesinden veya bir yoruma dokunarak moderatör atayabilirsin.
          </p>
        ) : (
          <div className="sheet-menu-list">
            {moderators.map((modId) => {
              const found = viewers.find((v) => v.userId === modId);
              return (
                <div
                  key={modId}
                  className="sheet-menu-item"
                  style={{ justifyContent: 'space-between' }}
                >
                  <span>@{found?.username || modId.slice(0, 8)}</span>
                  <button
                    type="button"
                    className="reka-live-strip-chip"
                    onClick={() => {
                      setModerators((prev) => prev.filter((x) => x !== modId));
                      showToast('Moderatör kaldırıldı');
                    }}
                  >
                    Kaldır
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* 4) Yayın Analitiği */}
      <BottomSheet
        open={activeModal === 'analytics'}
        onClose={() => setActiveModal(null)}
        title="Yayın Analitiği"
      >
        <div className="reka-live-stats-grid">
          <div className="reka-live-stat-box">
            <small>Anlık İzleyici</small>
            <strong>{formatLiveCount(liveViewerCount)}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Zirve İzleyici</small>
            <strong>{formatLiveCount(peakViewers)}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Toplam Beğeni</small>
            <strong>{formatLiveCount(likeCount)}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Toplam Yorum</small>
            <strong>{comments.length}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Toplam Hediye</small>
            <strong>{giftCount}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Yayın Süresi</small>
            <strong>
              <LiveDurationClock startedAt={startedAt} active={phase === 'host_live'} />
            </strong>
          </div>
        </div>
      </BottomSheet>

      {/* 5) Hedefler */}
      <BottomSheet
        open={activeModal === 'goals'}
        onClose={() => setActiveModal(null)}
        title="Yayın Hedefi"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            type="text"
            value={goalTitleDraft}
            onChange={(e) => setGoalTitleDraft(e.target.value)}
            placeholder="Hedef başlığı (örn: 100 Beğeni)"
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid #d5dbe6',
              fontSize: '0.9rem',
            }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`reka-live-strip-chip ${
                goalKindDraft === 'likes' ? 'reka-live-strip-chip--active' : ''
              }`}
              onClick={() => setGoalKindDraft('likes')}
            >
              🩵 Beğeni Hedefi
            </button>
            <button
              type="button"
              className={`reka-live-strip-chip ${
                goalKindDraft === 'gifts' ? 'reka-live-strip-chip--active' : ''
              }`}
              onClick={() => setGoalKindDraft('gifts')}
            >
              🎁 Hediye Hedefi
            </button>
          </div>
          <input
            type="number"
            min={5}
            max={100000}
            value={goalTargetDraft}
            onChange={(e) => setGoalTargetDraft(e.target.value)}
            placeholder="Hedef sayısı"
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              border: '1px solid #d5dbe6',
              fontSize: '0.9rem',
            }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="reka-live-start-btn"
              onClick={() => {
                const targetNum = Math.max(5, Number(goalTargetDraft) || 50);
                setGoal({
                  title: goalTitleDraft.trim() || 'Canlı Yayın Hedefi',
                  target: targetNum,
                  current: goalKindDraft === 'likes' ? likeCount : giftCount,
                  kind: goalKindDraft,
                });
                setActiveModal(null);
                showToast('Yayın hedefi güncellendi!');
              }}
            >
              Hedefi Kaydet
            </button>
            {goal && (
              <button
                type="button"
                className="reka-live-end-btn"
                style={{ flex: '0 0 auto', padding: '0 16px' }}
                onClick={() => {
                  setGoal(null);
                  setActiveModal(null);
                  showToast('Hedef kaldırıldı');
                }}
              >
                Kaldır
              </button>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* 6) Etkinlikler (Anket & Eşzamanlı Şarkı Çal) */}
      <BottomSheet
        open={activeModal === 'events'}
        onClose={() => setActiveModal(null)}
        title="Canlı Yayın Etkinlikleri"
      >
        <div className="reka-live-segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={eventsTab === 'poll'}
            className={`reka-live-seg-btn ${eventsTab === 'poll' ? 'reka-live-seg-btn--active' : ''}`}
            onClick={() => setEventsTab('poll')}
          >
            <BarChart3 size={15} />
            <span>Anket</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={eventsTab === 'music'}
            className={`reka-live-seg-btn ${eventsTab === 'music' ? 'reka-live-seg-btn--active' : ''}`}
            onClick={() => setEventsTab('music')}
          >
            <Music2 size={15} />
            <span>Şarkı Çal</span>
          </button>
        </div>

        {eventsTab === 'poll' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              type="text"
              value={pollQuestionDraft}
              onChange={(e) => setPollQuestionDraft(e.target.value)}
              placeholder="İzleyicilere bir anket sorusu sor..."
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #d5dbe6',
                fontSize: '0.9rem',
              }}
            />
            <input
              type="text"
              value={pollOpt1Draft}
              onChange={(e) => setPollOpt1Draft(e.target.value)}
              placeholder="1. Seçenek"
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #d5dbe6',
                fontSize: '0.88rem',
              }}
            />
            <input
              type="text"
              value={pollOpt2Draft}
              onChange={(e) => setPollOpt2Draft(e.target.value)}
              placeholder="2. Seçenek"
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #d5dbe6',
                fontSize: '0.88rem',
              }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="reka-live-start-btn"
                onClick={() => {
                  if (!pollQuestionDraft.trim()) {
                    showToast('Lütfen bir soru yaz.');
                    return;
                  }
                  setPoll({
                    id: `poll-${Date.now()}`,
                    question: pollQuestionDraft.trim(),
                    options: [
                      { id: 'a', label: pollOpt1Draft.trim() || 'Evet', votes: 0 },
                      { id: 'b', label: pollOpt2Draft.trim() || 'Hayır', votes: 0 },
                    ],
                    active: true,
                  });
                  setPollQuestionDraft('');
                  setActiveModal(null);
                  showToast('Canlı anket başlatıldı!');
                }}
              >
                Anketi Başlat
              </button>
              {poll?.active && (
                <button
                  type="button"
                  className="reka-live-end-btn"
                  style={{ flex: '0 0 auto', padding: '0 16px' }}
                  onClick={() => {
                    setPoll(null);
                    setActiveModal(null);
                    showToast('Anket kapatıldı');
                  }}
                >
                  Bitir
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#4b5563' }}>
              Bir şarkı seçtiğinde canlı yayındaki tüm izleyiciler seninle aynı anda dinler.
            </p>

            {liveMusic ? (
              <div className="reka-live-title-card" style={{ gap: 10 }}>
                {liveMusic.coverUrl ? (
                  <img
                    src={liveMusic.coverUrl}
                    alt=""
                    style={{ width: 46, height: 46, borderRadius: 12, objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    className="reka-live-title-thumb"
                    style={{ width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}
                  >
                    <Music2 size={20} />
                  </div>
                )}
                <div className="reka-live-title-text">
                  <strong>{liveMusic.title}</strong>
                  <small>{liveMusic.artist} · {liveMusic.isPlaying ? 'Çalıyor' : 'Duraklatıldı'}</small>
                </div>
                <button
                  type="button"
                  className="reka-live-dock-circle"
                  style={{ width: 36, height: 36 }}
                  onClick={handleHostToggleMusicPlay}
                  aria-label={liveMusic.isPlaying ? 'Duraklat' : 'Devam ettir'}
                >
                  {liveMusic.isPlaying ? <Pause size={16} /> : <Play size={16} />}
                </button>
                <button
                  type="button"
                  className="reka-live-dock-circle"
                  style={{ width: 36, height: 36, color: '#dc2626' }}
                  onClick={handleHostStopMusic}
                  aria-label="Şarkıyı kapat"
                >
                  <X size={16} />
                </button>
              </div>
            ) : null}

            {liveMusic && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.8rem', color: '#374151' }}>
                  <Volume2 size={16} />
                  <span>Ses Seviyesi</span>
                  <input
                    type="range"
                    min={5}
                    max={45}
                    value={Math.round((liveMusic.volume ?? 0.16) * 100)}
                    onChange={(e) => {
                      const vol = Number(e.target.value) / 100;
                      broadcastMusicState({ ...liveMusic, volume: vol });
                    }}
                    style={{ flex: 1, accentColor: '#06b6d4' }}
                  />
                  <strong>%{Math.round((liveMusic.volume ?? 0.16) * 100)}</strong>
                </label>

                <button
                  type="button"
                  className="sheet-menu-item"
                  style={{
                    justifyContent: 'space-between',
                    borderRadius: 12,
                    border: '1px solid rgba(6, 182, 212, 0.28)',
                    background: speakerEchoGuard ? 'rgba(6, 182, 212, 0.08)' : '#f8fafc',
                    padding: '10px 12px',
                  }}
                  onClick={() => {
                    setSpeakerEchoGuard((p) => !p);
                    showToast(
                      speakerEchoGuard
                        ? 'Kulaklık modu açıldı (tam kısık ses)'
                        : 'Hoparlör yankı koruması açıldı'
                    );
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                    <Headphones size={16} color="#0891b2" />
                    <span>{speakerEchoGuard ? 'Hoparlör Yankı Koruması' : 'Kulaklık Modu'}</span>
                  </span>
                  <strong style={{ color: '#0891b2', fontSize: '0.78rem' }}>
                    {speakerEchoGuard ? 'Açık' : 'Aktif'}
                  </strong>
                </button>
              </>
            )}

            <button
              type="button"
              className="reka-live-start-btn"
              onClick={() => {
                setActiveModal(null);
                setMusicPickerOpen(true);
              }}
            >
              <Music2 size={17} />
              <span>{liveMusic ? 'Şarkıyı Değiştir' : 'Şarkı Seç ve Birlikte Dinle'}</span>
            </button>
          </div>
        )}
      </BottomSheet>

      {/* 7) Ayarlar */}
      <BottomSheet
        open={activeModal === 'settings'}
        onClose={() => setActiveModal(null)}
        title="Yayın Ayarları"
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'space-between' }}
            onClick={() => setMirrorVideo((p) => !p)}
          >
            <span>Ön kamera ayna modu</span>
            <strong>{mirrorVideo ? 'Açık' : 'Kapalı'}</strong>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'space-between' }}
            onClick={() => setChatEnabled((p) => !p)}
          >
            <span>Canlı yorumlar</span>
            <strong>{chatEnabled ? 'Açık' : 'Kapalı'}</strong>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'space-between' }}
            onClick={() => setGiftsEnabled((p) => !p)}
          >
            <span>Hediye gönderimi</span>
            <strong>{giftsEnabled ? 'Açık' : 'Kapalı'}</strong>
          </button>
        </div>
      </BottomSheet>

      {/* 8) Yayın Başlığı Düzenle */}
      <BottomSheet
        open={activeModal === 'title'}
        onClose={() => setActiveModal(null)}
        title="Yayın Başlığı"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            type="text"
            maxLength={80}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            placeholder="Yayın başlığını yaz..."
            style={{
              padding: '11px 13px',
              borderRadius: 12,
              border: '1px solid #d5dbe6',
              fontSize: '0.94rem',
            }}
          />
          <button
            type="button"
            className="reka-live-start-btn"
            onClick={() => {
              const next = titleDraft.trim() || 'Canlı Yayın';
              setTitle(next);
              setActiveModal(null);
              showToast('Yayın başlığı güncellendi');
            }}
          >
            Kaydet
          </button>
        </div>
      </BottomSheet>

      {/* 9) Kategori / Görünürlük / Kalite Seçiciler */}
      <BottomSheet
        open={activeModal === 'category'}
        onClose={() => setActiveModal(null)}
        title="Yayın Kategorisi"
      >
        <div className="sheet-menu-list">
          {LIVE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className="sheet-menu-item"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                setCategory(cat);
                setActiveModal(null);
              }}
            >
              <span>{cat}</span>
              {category === cat && <strong>✓</strong>}
            </button>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={activeModal === 'visibility'}
        onClose={() => setActiveModal(null)}
        title="Yayın Görünürlüğü"
      >
        <div className="sheet-menu-list">
          {LIVE_VISIBILITY_OPTIONS.map((v) => (
            <button
              key={v.id}
              type="button"
              className="sheet-menu-item"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                setVisibility(v.id);
                setActiveModal(null);
              }}
            >
              <span>{v.label}</span>
              {visibility === v.id && <strong>✓</strong>}
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* 10) Hediye Çekmecesi */}
      <BottomSheet
        open={activeModal === 'gifts'}
        onClose={() => setActiveModal(null)}
        title="Hediye Gönder"
      >
        <div className="reka-live-gift-grid">
          {LIVE_GIFTS.map((g) => (
            <button
              key={g.id}
              type="button"
              className="reka-live-gift-card"
              onClick={() => handleSendGift(g)}
            >
              <span style={{ fontSize: '1.9rem' }}>{g.emoji}</span>
              <strong style={{ fontSize: '0.82rem', color: '#181a24' }}>{g.name}</strong>
              <small style={{ fontSize: '0.7rem', color: g.accent, fontWeight: 700 }}>
                +{g.points} Puan
              </small>
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* 11) Daha Fazla Seçenek */}
      <BottomSheet
        open={activeModal === 'more'}
        onClose={() => setActiveModal(null)}
        title="Seçenekler"
      >
        <div className="sheet-menu-list">
          {phase === 'viewer' ? (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setViewerMuted((p) => !p);
                  setActiveModal(null);
                }}
              >
                {viewerMuted ? <Volume2 size={18} /> : <VolumeX size={18} />}
                <span>{viewerMuted ? 'Yayın sesini aç' : 'Yayın sesini kapat'}</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setCleanMode((p) => !p);
                  setActiveModal(null);
                }}
              >
                <Eye size={18} />
                <span>{cleanMode ? 'Yorumları göster' : 'Temiz ekran (arayüzü gizle)'}</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setActiveModal(null);
                  showToast('Bildirim ekibe iletildi.');
                }}
              >
                <Shield size={18} />
                <span>Yayını bildir</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setActiveModal('chat_mgmt');
                }}
              >
                <MessageSquare size={18} />
                <span>Sohbet yönetimi</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setActiveModal('settings');
                }}
              >
                <Settings size={18} />
                <span>Kamera ve yayın ayarları</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setActiveModal(null);
                  setVoiceFxOpen(true);
                }}
              >
                <Music2 size={18} />
                <span>Canlı ses efektleri</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setActiveModal(null);
                  handleShareStream();
                }}
              >
                <Share2 size={18} />
                <span>Yayını sohbetlerde paylaş</span>
              </button>
            </>
          )}
        </div>
      </BottomSheet>

      {/* 12) İzleyici Bilgi & Destekçiler */}
      <BottomSheet
        open={activeModal === 'viewer_info'}
        onClose={() => setActiveModal(null)}
        title={title}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: '0.84rem', color: '#4b5563' }}>
            Kategori: <strong>{category}</strong>
          </div>
          {goal && (
            <div className="reka-live-stat-box">
              <small>{goal.title}</small>
              <strong>
                {goal.current} / {goal.target}
              </strong>
            </div>
          )}
          <button
            type="button"
            className="reka-live-follow-btn"
            onClick={() => {
              setActiveModal(null);
              handleShareStream();
            }}
          >
            Yayını Arkadaşlarınla Paylaş
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={activeModal === 'viewer_supporters'}
        onClose={() => setActiveModal(null)}
        title="En Çok Destekleyenler"
      >
        {sortedSupporters.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '0.88rem', padding: '10px 0' }}>
            İlk hediyeyi göndererek destekçi listesinin zirvesine çıkabilirsin! 👑
          </p>
        ) : (
          <div className="sheet-menu-list">
            {sortedSupporters.map((s, idx) => (
              <div
                key={s.username}
                className="sheet-menu-item"
                style={{ justifyContent: 'space-between' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>#{idx + 1}</strong>
                  <RekaAvatar
                    src={s.avatarUrl}
                    displayName={s.displayName}
                    username={s.username}
                    size={32}
                  />
                  <span>@{s.username}</span>
                </div>
                <strong>{s.points} puan</strong>
              </div>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* 13) Yorum Moderasyon Menüsü (Yayıncı & Moderatör) */}
      <BottomSheet
        open={Boolean(selectedComment)}
        onClose={() => setSelectedComment(null)}
        title={selectedComment ? `@${selectedComment.username}` : 'Yorum'}
      >
        {selectedComment && (
          <div className="sheet-menu-list">
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                setPinnedComment({
                  authorUsername: selectedComment.username,
                  authorDisplayName: selectedComment.displayName,
                  authorAvatarUrl: selectedComment.avatarUrl,
                  text: selectedComment.text,
                });
                setSelectedComment(null);
                showToast('Yorum sabitlendi');
              }}
            >
              <Pin size={18} />
              <span>Bu yorumu sabitle</span>
            </button>
            {selectedComment.userId !== user.id && (
              <>
                <button
                  type="button"
                  className="sheet-menu-item"
                  onClick={() => {
                    const targetId = selectedComment.userId;
                    setModerators((prev) =>
                      prev.includes(targetId)
                        ? prev.filter((id) => id !== targetId)
                        : [...prev, targetId]
                    );
                    setSelectedComment(null);
                    showToast('Moderatör durumu güncellendi');
                  }}
                >
                  <Shield size={18} />
                  <span>
                    {moderators.includes(selectedComment.userId)
                      ? 'Moderatörlüğü kaldır'
                      : 'Moderatör yap'}
                  </span>
                </button>
                <button
                  type="button"
                  className="sheet-menu-item"
                  onClick={() => {
                    const targetId = selectedComment.userId;
                    setMutedUserIds((prev) =>
                      prev.includes(targetId) ? prev : [...prev, targetId]
                    );
                    setSelectedComment(null);
                    showToast(`@${selectedComment.username} susturuldu`);
                  }}
                >
                  <MicOff size={18} />
                  <span>Sohbetten sustur</span>
                </button>
                <button
                  type="button"
                  className="sheet-menu-item"
                  onClick={() => {
                    const targetId = selectedComment.userId;
                    setKickedUserIds((prev) =>
                      prev.includes(targetId) ? prev : [...prev, targetId]
                    );
                    setSelectedComment(null);
                    showToast(`@${selectedComment.username} yayından çıkarıldı`);
                  }}
                >
                  <X size={18} />
                  <span>Yayından çıkar</span>
                </button>
              </>
            )}
          </div>
        )}
      </BottomSheet>

      {/* 14) Yayını Bitir Onayı */}
      <BottomSheet
        open={activeModal === 'end_confirm'}
        onClose={() => setActiveModal(null)}
        title="Canlı Yayını Bitir?"
      >
        <p style={{ color: '#4b5563', fontSize: '0.9rem', margin: '0 0 14px' }}>
          Canlı yayını sonlandırdığında izleyicilerin bağlantısı kesilecek ve yayın özetini göreceksin.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="reka-live-end-btn"
            onClick={() => setActiveModal(null)}
          >
            Vazgeç
          </button>
          <button
            type="button"
            className="reka-live-start-btn"
            style={{ background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' }}
            onClick={() => void handleEndStream()}
          >
            Yayını Bitir
          </button>
        </div>
      </BottomSheet>

      {/* 15) Yayın Özeti */}
      <BottomSheet
        open={activeModal === 'summary'}
        onClose={() => {
          closeLiveSession();
          navigate('/home', { replace: true });
        }}
        title="Canlı Yayın Özeti"
      >
        <div className="reka-live-stats-grid" style={{ marginBottom: 14 }}>
          <div className="reka-live-stat-box">
            <small>Süre</small>
            <strong>{formatLiveDuration(startedAt, endedAtMs ?? Date.now())}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Zirve İzleyici</small>
            <strong>{formatLiveCount(peakViewers)}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Beğeni</small>
            <strong>{formatLiveCount(likeCount)}</strong>
          </div>
          <div className="reka-live-stat-box">
            <small>Hediye</small>
            <strong>{giftCount}</strong>
          </div>
        </div>
        <button
          type="button"
          className="reka-live-start-btn"
          style={{ width: '100%' }}
          onClick={() => {
            closeLiveSession();
            navigate('/home', { replace: true });
          }}
        >
          Ana Sayfaya Dön
        </button>
      </BottomSheet>

      {/* 16) Canlı Ses Efektleri (30 Gerçek Zamanlı Ses Efekti) */}
      <VoiceEffectsSheet
        open={voiceFxOpen}
        mode="live_call"
        activeEffectId={activeVoiceEffectId}
        onClose={() => setVoiceFxOpen(false)}
        onSelectEffect={(ef) => void handleSelectLiveVoiceEffect(ef)}
      />

      {/* 17) Uygulama İçi Paylaşım Penceresi (Gönderi paylaşım ekranı ile birebir) */}
      <ShareToChatSheet
        open={shareSheetOpen}
        contentType="hashtag"
        contentId={`live:${roomId}`}
        titlePreview={`@${streamMeta?.hostUsername || profile.username} canlı yayında · ${title}`}
        onClose={() => setShareSheetOpen(false)}
        onShared={(count) =>
          showToast(
            count > 1 ? `Canlı yayın ${count} sohbete paylaşıldı!` : 'Canlı yayın sohbete paylaşıldı!'
          )
        }
      />
      {/* 18) Canlı Yayın Şarkı Seçici (Etkinlikler -> Şarkı Çal) */}
      <UniversalMusicPickerSheet
        open={musicPickerOpen}
        onClose={() => setMusicPickerOpen(false)}
        title="Canlı Yayında Birlikte Dinle"
        selectedTrack={
          liveMusic
            ? {
                id: liveMusic.id,
                title: liveMusic.title,
                artist: liveMusic.artist,
                coverUrl: liveMusic.coverUrl || undefined,
                previewUrl: liveMusic.previewUrl,
              }
            : null
        }
        onSelectTrack={handleHostSelectMusicTrack}
        onRemoveTrack={
          liveMusic
            ? () => {
                handleHostStopMusic();
                setMusicPickerOpen(false);
              }
            : undefined
        }
      />
    </div>
  );
}
