import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Clock,
  Copy,
  Dices,
  Flag,
  Hash,
  History,
  Home,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Trophy,
  Undo2,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  BackgammonBoard,
  type BackgammonMoveAnimation,
} from '../games/backgammon/BackgammonBoard';
import {
  applySingleStep,
  BAR_POINT,
  canBearOff,
  chooseBestBotTurn,
  createInitialBackgammonBoard,
  evaluateWinType,
  explainIllegalMove,
  formatBackgammonWinExplanation,
  formatBackgammonWinLabel,
  formatPointLabel,
  getLegalMoves,
  getPlayerBar,
  getPreferredSingleMove,
  removeOneDie,
  type BackgammonMoveChain,
} from '../games/backgammon/backgammonEngine';
import { BackgammonRulesModal } from '../games/backgammon/BackgammonRulesModal';
import {
  backgammonSound,
  loadBackgammonSettings,
  saveBackgammonSettings,
} from '../games/backgammon/backgammonSoundEngine';
import type {
  BackgammonBoardState,
  BackgammonEndReason,
  BackgammonEventRecord,
  BackgammonLastMove,
  BackgammonMatchRecord,
  BackgammonPlayerKey,
  BackgammonPlayerStats,
  BackgammonSettings,
  BackgammonWinType,
} from '../games/backgammon/types';
import {
  claimBackgammonTimeoutServer,
  createBackgammonActionId,
  fetchBackgammonEvents,
  fetchBackgammonMatch,
  fetchBackgammonPlayerStats,
  formatBackgammonErrorMessage,
  joinBackgammonRoom,
  makeBackgammonMoveServer,
  requestBackgammonRematch,
  resignOrClaimBackgammonDisconnect,
  rollBackgammonDice,
  sendBackgammonHeartbeat,
  setBackgammonReady,
  subscribeToBackgammonMatch,
  type BackgammonMatchSubscription,
} from '../services/backgammonService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { followOrRequestUser, searchProfiles } from '../services/socialService';
import { supabase } from '../services/supabaseClient';
import type { ProfileSummary } from '../types/social';
import {
  lockLandscapeOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

const RECONNECT_GRACE_SEC = 45;
const ONLINE_THRESHOLD_MS = 32_000;
const TURN_TOTAL_SEC = 60;

const QUICK_REACTIONS: Array<{ emoji: string; label?: string }> = [
  { emoji: '😂' },
  { emoji: '👏' },
  { emoji: '🔥' },
  { emoji: '😅' },
  { emoji: '😱' },
  { emoji: '🎲' },
  { emoji: '👍' },
  { emoji: '😎' },
  { emoji: '🎯', label: 'İyi zar!' },
  { emoji: '😬', label: 'Eyvah!' },
  { emoji: '🏆', label: 'Tebrikler!' },
  { emoji: '🍀', label: 'Şanslısın!' },
];

interface PracticeUndoSnapshot {
  board: BackgammonBoardState;
  remDice: number[];
  lastMove: BackgammonLastMove | null;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  label?: string;
}

function randomPracticeDie(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / 6) * 6;
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) return (buf[0] % 6) + 1;
    }
  }
  return Math.floor(Math.random() * 6) + 1;
}

function computeLevelFromStats(stats: BackgammonPlayerStats | null | undefined, fallback = 1): number {
  if (!stats) return fallback;
  return Math.max(1, 1 + Math.floor((stats.total_points + stats.wins * 2) / 3));
}

function formatEventLine(ev: BackgammonEventRecord): string {
  const p = ev.payload || {};
  switch (ev.event_type) {
    case 'room_created':
      return `Oda oluşturuldu (${String(p.room_code || '')})`;
    case 'player_joined':
      return 'Rakip odaya katıldı.';
    case 'player_ready':
      return p.ready ? 'Oyuncu hazır olduğunu onayladı.' : 'Oyuncu hazır onayını geri çekti.';
    case 'match_started':
      return `Oyun başladı · Açılış zarı: Beyaz ${String(p.opening_p1_die ?? '?')} - Siyah ${String(p.opening_p2_die ?? '?')}`;
    case 'dice_rolled': {
      const d = Array.isArray(p.dice) ? p.dice.join('-') : '';
      return `Zar atıldı: ${d}${p.is_double ? ' (Çift!)' : ''}`;
    }
    case 'move': {
      const who = p.player === 'p1' ? 'Beyaz' : 'Siyah';
      const from = formatPointLabel(Number(p.from ?? 0));
      const to = formatPointLabel(Number(p.to ?? 0));
      const die = String(p.die ?? '');
      const extra = p.hit ? ' · Kırıldı!' : p.borneOff ? ' · Toplandı' : '';
      return `${who}: ${from} → ${to} (Zar ${die})${extra}`;
    }
    case 'no_moves': {
      const d = Array.isArray(p.dice) ? p.dice.join('-') : '';
      return `Zar ${d}: geçerli hamle yok, sıra geçti.`;
    }
    case 'turn_passed':
      return 'Kalan zar için geçerli hamle kalmadı, sıra geçti.';
    case 'match_finished':
      return `Oyun bitti (+${String(p.points_awarded ?? 1)} puan).`;
    default:
      return 'Oyun durumu güncellendi.';
  }
}

/**
 * Sağ paneldeki koyu kutu içinde görünen net 2D zar yüzü (çiftlerde 2x2 dörtlü ızgara)
 */
function TrayDieFace({ value, used, dimmed }: { value: number; used: boolean; dimmed?: boolean }) {
  const pipPositions: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const activeCells = new Set(pipPositions[value] || []);
  return (
    <span
      className={`reka-tavla-tray-die ${used ? 'is-used' : ''} ${dimmed ? 'is-idle' : ''}`}
      aria-label={`Zar ${value}${used ? ' (kullanıldı)' : ''}`}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`reka-tavla-tray-pip ${activeCells.has(idx) ? 'is-on' : ''}`}
        />
      ))}
    </span>
  );
}

/**
 * Mini Türk Bayrağı Rozeti (Avatar alt köşesi — görseldeki rozet)
 */
function TrFlagBadge({ side }: { side: 'left' | 'right' }) {
  return (
    <span className={`reka-tavla-flag-badge is-${side}`} aria-hidden="true">
      <svg viewBox="0 0 28 19" width="22" height="15">
        <rect width="28" height="19" rx="2.5" fill="#d91724" />
        <circle cx="11.5" cy="9.5" r="4.6" fill="#ffffff" />
        <circle cx="12.9" cy="9.5" r="3.7" fill="#d91724" />
        <polygon
          points="17.2,7.1 17.9,8.9 19.8,8.9 18.3,10.0 18.8,11.8 17.2,10.7 15.6,11.8 16.1,10.0 14.6,8.9 16.5,8.9"
          fill="#ffffff"
        />
      </svg>
    </span>
  );
}

/**
 * Oyuncu Avatarı + Canlı Yeşil Süre Halkası + Sıra Ok Göstergesi
 */
function TavlaAvatarFrame({
  src,
  displayName,
  username,
  isActiveTurn,
  timerRatio,
  isLowTime,
  flagSide,
  isBot,
}: {
  src?: string | null;
  displayName: string;
  username: string;
  isActiveTurn: boolean;
  timerRatio: number; // 0..1
  isLowTime: boolean;
  flagSide: 'left' | 'right';
  isBot?: boolean;
}) {
  const r = 45;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, timerRatio));
  const dashOffset = circ * (1 - clamped);

  return (
    <div className={`reka-tavla-avatar-wrap ${isActiveTurn ? 'is-turn' : ''}`}>
      {isActiveTurn && (
        <span
          className={`reka-tavla-turn-arrow is-${flagSide === 'left' ? 'left' : 'right'}`}
          aria-hidden="true"
        />
      )}
      <svg className="reka-tavla-avatar-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="tvMetalRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9ec2e6" />
            <stop offset="50%" stopColor="#35557a" />
            <stop offset="100%" stopColor="#1b304d" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#tvMetalRing)" strokeWidth="6" />
        {isActiveTurn && (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={isLowTime ? '#ff4d4f' : '#4df567'}
            strokeWidth="6.2"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 50 50)"
            className="reka-tavla-timer-arc"
          />
        )}
      </svg>
      <div className="reka-tavla-avatar-inner">
        {isBot ? (
          <div className="reka-tavla-bot-avatar">
            <Bot size={34} />
          </div>
        ) : (
          <RekaAvatar
            src={src}
            displayName={displayName}
            username={username}
            size={68}
          />
        )}
      </div>
      <TrFlagBadge side={flagSide} />
    </div>
  );
}

/**
 * Üst Orta Kemerli "ÇEVRİMİÇİ TAVLA" Ahşap/Altın Başlık Plakası
 */
function TavlaTopBanner({ subtitle }: { subtitle?: string | null }) {
  return (
    <div className="reka-tavla-banner" aria-label="Çevrimiçi Tavla">
      <svg className="reka-tavla-banner-bg" viewBox="0 0 640 84" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="tvBannerFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4c2330" />
            <stop offset="55%" stopColor="#2e131d" />
            <stop offset="100%" stopColor="#1d0b11" />
          </linearGradient>
          <linearGradient id="tvBannerGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff7d6" />
            <stop offset="45%" stopColor="#dfbc74" />
            <stop offset="100%" stopColor="#8a5a1c" />
          </linearGradient>
        </defs>
        <path
          d="M 10 0 L 630 0 C 594 24 584 56 566 76 L 74 76 C 56 56 46 24 10 0 Z"
          fill="url(#tvBannerFill)"
          stroke="url(#tvBannerGold)"
          strokeWidth="5"
        />
        <path
          d="M 24 2 L 616 2 C 584 25 574 52 559 69 L 81 69 C 66 52 56 25 24 2 Z"
          fill="none"
          stroke="rgba(255, 232, 178, 0.38)"
          strokeWidth="1.5"
        />
        {/* Altın kenar ışıltıları */}
        <path
          d="M 520 62 Q 522 73 534 75 Q 522 77 520 84 Q 518 77 506 75 Q 518 73 520 62 Z"
          fill="#fffef5"
          opacity="0.92"
        />
      </svg>
      <div className="reka-tavla-banner-content">
        <span className="reka-tavla-banner-title">ÇEVRİMİÇİ TAVLA</span>
        {subtitle && <span className="reka-tavla-banner-sub">{subtitle}</span>}
      </div>
    </div>
  );
}

/**
 * Altın Zar Butonundaki özel çift koyu zar + parlayan 3D cam zar SVG ikonu
 */
function GoldButtonTwinDiceSvg() {
  return (
    <svg viewBox="0 0 86 42" className="reka-tavla-twin-dice-svg" aria-hidden="true">
      {/* Sol eğik koyu zar */}
      <g transform="translate(26 22) rotate(-18)">
        <rect x="-13" y="-13" width="26" height="26" rx="5" fill="#2e1304" stroke="#ffe7a6" strokeWidth="1.4" />
        <circle cx="-6" cy="-6" r="2.2" fill="#fff3cf" />
        <circle cx="6" cy="-6" r="2.2" fill="#fff3cf" />
        <circle cx="0" cy="0" r="2.2" fill="#fff3cf" />
        <circle cx="-6" cy="6" r="2.2" fill="#fff3cf" />
        <circle cx="6" cy="6" r="2.2" fill="#fff3cf" />
      </g>
      {/* Sağ eğik koyu zar */}
      <g transform="translate(56 24) rotate(14)">
        <rect x="-13" y="-13" width="26" height="26" rx="5" fill="#2e1304" stroke="#ffe7a6" strokeWidth="1.4" />
        <circle cx="-6" cy="-6" r="2.2" fill="#fff3cf" />
        <circle cx="6" cy="-6" r="2.2" fill="#fff3cf" />
        <circle cx="-6" cy="6" r="2.2" fill="#fff3cf" />
        <circle cx="6" cy="6" r="2.2" fill="#fff3cf" />
      </g>
    </svg>
  );
}

/**
 * Altın Zar Butonu sağ üst köşesindeki parlayan 3D mavi-beyaz zar ikonu
 */
function SparkleCornerDieSvg() {
  return (
    <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
      <defs>
        <linearGradient id="tvSparkDie" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#b8f7ff" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <g transform="translate(18 18) rotate(-16)">
        <rect x="-12" y="-10" width="24" height="24" rx="5" fill="#0e5b88" />
        <rect x="-12" y="-13" width="24" height="24" rx="5" fill="url(#tvSparkDie)" stroke="#ffffff" strokeWidth="1.4" />
        <circle cx="-5.5" cy="-6.5" r="2" fill="#0f3454" />
        <circle cx="5.5" cy="-6.5" r="2" fill="#0f3454" />
        <circle cx="0" cy="-1" r="2" fill="#0f3454" />
        <circle cx="-5.5" cy="4.5" r="2" fill="#0f3454" />
        <circle cx="5.5" cy="4.5" r="2" fill="#0f3454" />
      </g>
    </svg>
  );
}

export function BackgammonMatchScreen() {
  const { matchId, roomCode } = useParams<{ matchId?: string; roomCode?: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomCode && (!matchId || matchId === 'practice');
  const subRef = useRef<BackgammonMatchSubscription | null>(null);
  const serverOffsetMsRef = useRef(0);
  const actionLockRef = useRef(false);
  const timeoutCheckingRef = useRef(false);
  const lastAnimatedKeyRef = useRef<string | null>(null);
  const prevVersionRef = useRef<number>(0);

  // Yatay (Landscape) ekran kilidi — tıpkı Bilardo gibi telefonda tam ekran yatay oynanış!
  useEffect(() => {
    void lockLandscapeOrientation();
    return () => {
      void restoreDefaultOrientation();
    };
  }, []);

  // Ayarlar & Modallar
  const [settings, setSettings] = useState<BackgammonSettings>(() => loadBackgammonSettings());
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareQuery, setShareQuery] = useState('');
  const [shareResults, setShareResults] = useState<ProfileSummary[]>([]);
  const [shareBusyId, setShareBusyId] = useState<string | null>(null);
  const [showPointNumbers, setShowPointNumbers] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Durumlar
  const [loading, setLoading] = useState(!isPractice);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [rollingAnim, setRollingAnim] = useState(false);
  const [diceSwapAnim, setDiceSwapAnim] = useState(0);
  const [preferredDie, setPreferredDie] = useState<number | null>(null);
  const [animatingMove, setAnimatingMove] = useState<BackgammonMoveAnimation | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  // Canlı Emoji Tepkileri
  const [myReaction, setMyReaction] = useState<FloatingReaction | null>(null);
  const [oppReaction, setOppReaction] = useState<FloatingReaction | null>(null);

  // Oyuncu İstatistikleri (Gerçek Seviye & Puan) & Arkadaş Ekle Durumu
  const [p1Stats, setP1Stats] = useState<BackgammonPlayerStats | null>(null);
  const [p2Stats, setP2Stats] = useState<BackgammonPlayerStats | null>(null);
  const [myOwnStats, setMyOwnStats] = useState<BackgammonPlayerStats | null>(null);
  const [friendState, setFriendState] = useState<'idle' | 'busy' | 'following' | 'requested'>('idle');

  // Online Maç Verisi
  const [match, setMatch] = useState<BackgammonMatchRecord | null>(null);
  const [events, setEvents] = useState<BackgammonEventRecord[]>([]);
  const [selectedFrom, setSelectedFrom] = useState<number | null>(null);
  const [turnSecLeft, setTurnSecLeft] = useState(TURN_TOTAL_SEC);
  const [oppOfflineSec, setOppOfflineSec] = useState(0);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [sharingResult, setSharingResult] = useState(false);

  // Antrenman (Yapay Zeka veya 2 Kişilik) Durumu
  const [practiceMode, setPracticeMode] = useState<'bot' | 'local2p'>('bot');
  const [practiceBoard, setPracticeBoard] = useState<BackgammonBoardState>(() =>
    createInitialBackgammonBoard()
  );
  const [practiceTurn, setPracticeTurn] = useState<BackgammonPlayerKey>('p1');
  const [practicePhase, setPracticePhase] = useState<'rolling' | 'moving'>('rolling');
  const [practiceDice, setPracticeDice] = useState<number[]>([]);
  const [practiceRemDice, setPracticeRemDice] = useState<number[]>([]);
  const [practiceLastMove, setPracticeLastMove] = useState<BackgammonLastMove | null>(null);
  const [practiceUndoStack, setPracticeUndoStack] = useState<PracticeUndoSnapshot[]>([]);
  const [practiceScores, setPracticeScores] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 });
  const [practiceWin, setPracticeWin] = useState<{
    winner: BackgammonPlayerKey;
    winType: BackgammonWinType;
    endReason: BackgammonEndReason;
    points: 1 | 2 | 3;
  } | null>(null);

  useEffect(() => {
    backgammonSound.configure(settings);
    saveBackgammonSettings(settings);
  }, [settings]);

  // Tam ekran dinleyicisi
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const showToast = useCallback((msg: string, ms = 3000) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  const flashReaction = useCallback(
    (side: 'me' | 'opp', emoji: string, label?: string) => {
      const id = `${side}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item: FloatingReaction = { id, emoji, label };
      if (side === 'me') {
        setMyReaction(item);
        window.setTimeout(() => {
          setMyReaction((prev) => (prev?.id === id ? null : prev));
        }, 2800);
      } else {
        setOppReaction(item);
        window.setTimeout(() => {
          setOppReaction((prev) => (prev?.id === id ? null : prev));
        }, 2800);
      }
    },
    []
  );

  const triggerMoveAnimation = useCallback(
    (key: string, player: BackgammonPlayerKey, from: number, to: number, hit: boolean) => {
      if (lastAnimatedKeyRef.current === key) return;
      lastAnimatedKeyRef.current = key;
      setAnimatingMove({ key, player, from, to, hit });
      window.setTimeout(() => {
        setAnimatingMove((prev) => (prev?.key === key ? null : prev));
      }, 310);
    },
    []
  );

  // Kendi istatistiklerimi çek (Antrenman ve online Seviye/Puan gösterimi için)
  useEffect(() => {
    if (!user?.id) return;
    void fetchBackgammonPlayerStats(user.id)
      .then((st) => setMyOwnStats(st))
      .catch(() => {});
  }, [user?.id]);

  // Online maçta her iki oyuncunun seviye istatistikleri ve takip durumu
  useEffect(() => {
    if (isPractice || !match) return;
    if (match.player1_id) {
      void fetchBackgammonPlayerStats(match.player1_id)
        .then((st) => setP1Stats(st))
        .catch(() => {});
    }
    if (match.player2_id) {
      void fetchBackgammonPlayerStats(match.player2_id)
        .then((st) => setP2Stats(st))
        .catch(() => {});
    }
    if (user && match.player2_id) {
      const oppId = match.player1_id === user.id ? match.player2_id : match.player1_id;
      void (async () => {
        try {
          const { data: fol } = await supabase
            .from('follows')
            .select('follower_id')
            .eq('follower_id', user.id)
            .eq('following_id', oppId)
            .maybeSingle();
          if (fol) {
            setFriendState('following');
            return;
          }
          const { data: req } = await supabase
            .from('follow_requests')
            .select('requester_id')
            .eq('requester_id', user.id)
            .eq('target_id', oppId)
            .maybeSingle();
          setFriendState(req ? 'requested' : 'idle');
        } catch {
          setFriendState('idle');
        }
      })();
    }
  }, [isPractice, match?.player1_id, match?.player2_id, user]);

  // Odaya kodla katılım (/games/backgammon/join/:roomCode) veya maçı yükleme
  const loadOnlineMatch = useCallback(async () => {
    if (isPractice) return;
    setLoading(true);
    setFatalError(null);
    try {
      if (roomCode) {
        const joined = await joinBackgammonRoom({ roomCode });
        navigate(`/games/backgammon/${joined.id}`, { replace: true });
        return;
      }
      if (!matchId) {
        setFatalError('Geçersiz tavla oda adresi.');
        return;
      }

      let m = await fetchBackgammonMatch(matchId);
      if (!m) {
        try {
          m = await joinBackgammonRoom({ matchId });
        } catch (joinErr) {
          setFatalError(formatBackgammonErrorMessage(joinErr));
          return;
        }
      }

      prevVersionRef.current = m.version;
      setMatch(m);
      const evList = await fetchBackgammonEvents(m.id, 40);
      setEvents(evList);
    } catch (err) {
      setFatalError(formatBackgammonErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isPractice, matchId, roomCode, navigate]);

  useEffect(() => {
    void loadOnlineMatch();
  }, [loadOnlineMatch]);

  // Realtime abonelik + Heartbeat + Canlı Emoji Yayını
  useEffect(() => {
    if (isPractice || !matchId || !user || roomCode) return;

    const syncFromServer = () => {
      void Promise.all([fetchBackgammonMatch(matchId), fetchBackgammonEvents(matchId, 40)])
        .then(([fresh, evList]) => {
          if (fresh) {
            prevVersionRef.current = fresh.version;
            setMatch(fresh);
          }
          setEvents(evList);
        })
        .catch(() => {});
    };

    const sub = subscribeToBackgammonMatch(matchId, {
      onConnectionStatus: (isConn) => {
        setConnected(isConn);
        if (isConn) {
          syncFromServer();
        }
      },
      onReaction: (rx) => {
        if (rx.senderId !== user.id) {
          backgammonSound.playReaction();
          flashReaction('opp', rx.emoji, rx.label);
        }
      },
      onMatchUpdated: (updated) => {
        setMatch((prev) => {
          if (updated.rematch_match_id && updated.rematch_match_id !== matchId) {
            navigate(`/games/backgammon/${updated.rematch_match_id}`, { replace: true });
          }

          if (
            prev &&
            updated.version !== prev.version &&
            updated.turn_phase === 'moving' &&
            prev.turn_phase === 'rolling'
          ) {
            setRollingAnim(true);
            backgammonSound.playDiceRoll();
            window.setTimeout(() => setRollingAnim(false), 440);
          }

          if (
            updated.last_move_json &&
            prev &&
            updated.move_count > prev.move_count
          ) {
            const lm = updated.last_move_json;
            const animKey = `${updated.id}-mv-${updated.move_count}`;
            triggerMoveAnimation(animKey, lm.player, lm.from, lm.to, lm.hit);
            if (lm.hit) backgammonSound.playHit();
            else if (lm.borneOff) backgammonSound.playBearOff();
            else backgammonSound.playMove();
          }

          if (prev?.status !== 'finished' && updated.status === 'finished') {
            backgammonSound.playGameEnd(updated.winner_id === user.id);
          }

          prevVersionRef.current = updated.version;
          return updated;
        });
        setSelectedFrom(null);
      },
      onEventInserted: (ev) => {
        setEvents((prev) => {
          if (prev.some((x) => x.id === ev.id || x.seq === ev.seq)) return prev;
          return [...prev.slice(-39), ev];
        });
      },
    });

    subRef.current = sub;

    const pulseHeartbeat = () => {
      void sendBackgammonHeartbeat(matchId)
        .then((srvMs) => {
          serverOffsetMsRef.current = srvMs - Date.now();
        })
        .catch(() => {});
    };

    pulseHeartbeat();
    const hbTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pulseHeartbeat();
      }
    }, 10_000);

    const onOnline = () => {
      setConnected(true);
      pulseHeartbeat();
      syncFromServer();
      showToast('Bağlantı yenilendi, güncel tahta yüklendi.', 2200);
    };
    const onOffline = () => setConnected(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        pulseHeartbeat();
        syncFromServer();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(hbTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, matchId, roomCode, user, navigate, triggerMoveAnimation, showToast, flashReaction]);

  // Sunucu saatine bağlı 60 sn sıra geri sayımı & 45 sn kopma takibi
  useEffect(() => {
    if (isPractice || !match) return;

    const tick = () => {
      const estServerNow = Date.now() + serverOffsetMsRef.current;

      if (match.status === 'active' && match.turn_deadline_at) {
        const deadlineMs = Date.parse(match.turn_deadline_at);
        const left = Number.isFinite(deadlineMs)
          ? Math.max(0, Math.ceil((deadlineMs - estServerNow) / 1000))
          : TURN_TOTAL_SEC;
        setTurnSecLeft(left);

        if (left <= 0 && !timeoutCheckingRef.current) {
          timeoutCheckingRef.current = true;
          void claimBackgammonTimeoutServer(match.id)
            .then((res) => {
              serverOffsetMsRef.current = res.serverTimeMs - Date.now();
              setMatch(res.match);
            })
            .catch(() => {})
            .finally(() => {
              window.setTimeout(() => {
                timeoutCheckingRef.current = false;
              }, 2000);
            });
        }
      }

      if (user && match.player2_id) {
        const oppSeenRaw =
          match.player1_id === user.id ? match.player2_last_seen_at : match.player1_last_seen_at;
        if (oppSeenRaw) {
          const diffSec = Math.max(0, Math.floor((estServerNow - Date.parse(oppSeenRaw)) / 1000));
          setOppOfflineSec(diffSec > 20 ? diffSec : 0);
        } else {
          setOppOfflineSec(0);
        }
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isPractice, match, user]);

  // Sohbette Oda Paylaşımı için arkadaş arama
  useEffect(() => {
    if (!shareModalOpen || !user) return;
    const q = shareQuery.trim();
    if (!q) {
      setShareResults([]);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (!cancelled) setShareResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {
          if (!cancelled) setShareResults([]);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [shareModalOpen, shareQuery, user]);

  // Türetilmiş oyun durumu
  // Pratik Bot modunda sen hep p1 (Beyaz - Sağ Alt) kalırsın; tahta hiç ters dönmez!
  const myRole: BackgammonPlayerKey = isPractice
    ? practiceMode === 'bot'
      ? 'p1'
      : practiceTurn
    : match && user && match.player2_id === user.id
      ? 'p2'
      : 'p1';

  const activeBoard: BackgammonBoardState = useMemo(() => {
    if (isPractice) return practiceBoard;
    if (!match) return createInitialBackgammonBoard();
    return {
      points: match.points,
      barP1: match.bar_p1,
      barP2: match.bar_p2,
      borneOffP1: match.borne_off_p1,
      borneOffP2: match.borne_off_p2,
    };
  }, [isPractice, practiceBoard, match]);

  const activeTurnPlayer: BackgammonPlayerKey = isPractice
    ? practiceTurn
    : match?.current_turn_player || 'p1';

  const activeTurnPhase = isPractice ? practicePhase : match?.turn_phase || 'rolling';
  const activeDice = isPractice ? practiceDice : match?.dice || [];
  const activeRemDice = isPractice ? practiceRemDice : match?.remaining_dice || [];
  const activeLastMove = isPractice ? practiceLastMove : match?.last_move_json || null;

  const isBotTurn = isPractice && practiceMode === 'bot' && practiceTurn === 'p2' && !practiceWin;

  const isMyTurn = isPractice
    ? !practiceWin && !isBotTurn
    : Boolean(match && match.status === 'active' && match.current_turn_user_id === user?.id);

  const canRollNow = isMyTurn && activeTurnPhase === 'rolling' && !actionBusy && !rollingAnim;
  const canInteractBoard =
    isMyTurn && activeTurnPhase === 'moving' && !actionBusy && !rollingAnim;

  const legalMoves = useMemo(() => {
    if (!canInteractBoard) return [];
    return getLegalMoves(activeBoard, activeTurnPlayer, activeRemDice);
  }, [canInteractBoard, activeBoard, activeTurnPlayer, activeRemDice]);

  // Zar değiştiğinde tercih edilen zarı büyük zar olarak sıfırla
  useEffect(() => {
    if (activeRemDice.length === 0) {
      setPreferredDie(null);
    } else if (preferredDie === null || !activeRemDice.includes(preferredDie)) {
      setPreferredDie(Math.max(...activeRemDice));
    }
  }, [activeRemDice, preferredDie]);

  // Barda kırık taş varsa Bar'ı otomatik seçili hâle getir
  useEffect(() => {
    if (!canInteractBoard) {
      setSelectedFrom(null);
      return;
    }
    const myBar = getPlayerBar(activeBoard, activeTurnPlayer);
    if (myBar > 0 && legalMoves.some((m) => m.from === BAR_POINT)) {
      setSelectedFrom(BAR_POINT);
    } else if (selectedFrom !== null && !legalMoves.some((m) => m.from === selectedFrom)) {
      setSelectedFrom(null);
    }
  }, [canInteractBoard, activeBoard, activeTurnPlayer, legalMoves, selectedFrom]);

  // ================= YAPAY ZEKA (BOT) OTOMATİK TUR MOTORU =================
  useEffect(() => {
    if (!isBotTurn) return;
    let cancelled = false;

    if (practicePhase === 'rolling') {
      const rollTimer = window.setTimeout(() => {
        if (cancelled) return;
        setRollingAnim(true);
        backgammonSound.playDiceRoll();

        const d1 = randomPracticeDie();
        const d2 = randomPracticeDie();
        const rem = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];

        window.setTimeout(() => {
          if (cancelled) return;
          setRollingAnim(false);
          setPracticeDice([d1, d2]);
          const botMoves = getLegalMoves(practiceBoard, 'p2', rem);
          if (botMoves.length === 0) {
            backgammonSound.playBlocked();
            setPracticeRemDice([]);
            setPracticeTurn('p1');
            setPracticePhase('rolling');
            showToast(`Reka Ustası ${d1}-${d2} attı — oynayacak yer yok, sıra sende!`, 2500);
          } else {
            setPracticeRemDice(rem);
            setPracticePhase('moving');
          }
        }, 420);
      }, 620);

      return () => {
        cancelled = true;
        window.clearTimeout(rollTimer);
      };
    }

    if (practicePhase === 'moving' && practiceRemDice.length > 0) {
      const stepTimer = window.setTimeout(() => {
        if (cancelled) return;
        const plan = chooseBestBotTurn(practiceBoard, 'p2', practiceRemDice);
        if (plan.length === 0) {
          backgammonSound.playBlocked();
          setPracticeRemDice([]);
          setPracticeTurn('p1');
          setPracticePhase('rolling');
          return;
        }
        const mv = plan[0];
        const { nextState, hit, borneOff } = applySingleStep(
          practiceBoard,
          'p2',
          mv.from,
          mv.to
        );
        const rest = removeOneDie(practiceRemDice, mv.die);
        const animKey = `bot-${Date.now()}-${mv.from}-${mv.to}`;
        triggerMoveAnimation(animKey, 'p2', mv.from, mv.to, hit);

        if (hit) backgammonSound.playHit();
        else if (borneOff) backgammonSound.playBearOff();
        else backgammonSound.playMove();

        setPracticeBoard(nextState);
        setPracticeLastMove({
          player: 'p2',
          from: mv.from,
          to: mv.to,
          die: mv.die,
          hit,
          borneOff,
          turnNumber: 1,
          at: new Date().toISOString(),
        });

        if (nextState.borneOffP2 >= 15) {
          const evalRes = evaluateWinType(nextState, 'p2');
          setPracticeWin({ winner: 'p2', ...evalRes });
          setPracticeScores((prev) => ({ ...prev, p2: prev.p2 + evalRes.points }));
          setPracticeRemDice([]);
          setPracticePhase('rolling');
          backgammonSound.playGameEnd(false);
          return;
        }

        const nextLegal = rest.length > 0 ? getLegalMoves(nextState, 'p2', rest) : [];
        if (nextLegal.length === 0) {
          setPracticeRemDice([]);
          setPracticeTurn('p1');
          setPracticePhase('rolling');
          if (rest.length > 0) {
            backgammonSound.playBlocked();
          }
        } else {
          setPracticeRemDice(rest);
        }
      }, 520);

      return () => {
        cancelled = true;
        window.clearTimeout(stepTimer);
      };
    }
  }, [isBotTurn, practicePhase, practiceBoard, practiceRemDice, triggerMoveAnimation, showToast]);

  // ================= ZAR ATMA =================
  const handleRollDice = async () => {
    if (actionLockRef.current || actionBusy || !isMyTurn || activeTurnPhase !== 'rolling') return;

    if (isPractice) {
      actionLockRef.current = true;
      setActionBusy(true);
      setRollingAnim(true);
      setPracticeUndoStack([]);
      backgammonSound.playDiceRoll();

      const d1 = randomPracticeDie();
      const d2 = randomPracticeDie();
      const rem = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      const moves = getLegalMoves(practiceBoard, practiceTurn, rem);

      window.setTimeout(() => {
        setRollingAnim(false);
        setPracticeDice([d1, d2]);
        if (moves.length === 0) {
          backgammonSound.playBlocked();
          const nextP: BackgammonPlayerKey = practiceTurn === 'p1' ? 'p2' : 'p1';
          setPracticeRemDice([]);
          setPracticePhase('rolling');
          setPracticeTurn(nextP);
          showToast(`Zar ${d1}-${d2}: Geçerli hamle yok, sıra geçti!`, 2500);
        } else {
          setPracticeRemDice(rem);
          setPracticePhase('moving');
        }
        setActionBusy(false);
        actionLockRef.current = false;
      }, 380);
      return;
    }

    if (!match) return;
    actionLockRef.current = true;
    setActionBusy(true);
    setRollingAnim(true);
    backgammonSound.playDiceRoll();

    try {
      const res = await rollBackgammonDice({
        matchId: match.id,
        expectedVersion: match.version,
        clientActionId: createBackgammonActionId(),
      });
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      prevVersionRef.current = res.match.version;
      setMatch(res.match);
      if (res.autoPassed) {
        backgammonSound.playBlocked();
        showToast(
          `Zar ${res.match.dice.join('-')}: Oynanabilir hamle yok, sıra rakibe geçti.`,
          2800
        );
      }
    } catch (err) {
      showToast(formatBackgammonErrorMessage(err), 3200);
      if (String(err).includes('VERSION_CONFLICT')) {
        void fetchBackgammonMatch(match.id).then((fresh) => {
          if (fresh) setMatch(fresh);
        });
      }
    } finally {
      window.setTimeout(() => {
        setRollingAnim(false);
        setActionBusy(false);
        actionLockRef.current = false;
      }, 280);
    }
  };

  // ================= ÇOKLU-ZAR ZİNCİRİ / TEK HAMLE UYGULAMA =================
  const handleCommitChain = async (chain: BackgammonMoveChain) => {
    if (actionLockRef.current || actionBusy || !canInteractBoard || chain.steps.length === 0) return;

    if (isPractice) {
      actionLockRef.current = true;
      setActionBusy(true);
      setSelectedFrom(null);

      // Geri alma noktası kaydet
      setPracticeUndoStack((prev) => [
        ...prev,
        {
          board: practiceBoard,
          remDice: [...practiceRemDice],
          lastMove: practiceLastMove,
        },
      ]);

      let curBoard = practiceBoard;
      let curRem = [...practiceRemDice];
      let curLast: BackgammonLastMove | null = practiceLastMove;
      let wonGame = false;

      for (let i = 0; i < chain.steps.length; i += 1) {
        const step = chain.steps[i];
        const { nextState, hit, borneOff } = applySingleStep(
          curBoard,
          practiceTurn,
          step.from,
          step.to
        );
        curBoard = nextState;
        curRem = removeOneDie(curRem, step.die);
        curLast = {
          player: practiceTurn,
          from: step.from,
          to: step.to,
          die: step.die,
          hit,
          borneOff,
          turnNumber: 1,
          at: new Date().toISOString(),
        };

        const animKey = `pr-${Date.now()}-${i}-${step.from}-${step.to}`;
        triggerMoveAnimation(animKey, practiceTurn, step.from, step.to, hit);
        if (hit) backgammonSound.playHit();
        else if (borneOff) backgammonSound.playBearOff();
        else backgammonSound.playMove();

        setPracticeBoard(curBoard);
        setPracticeLastMove(curLast);
        setPracticeRemDice(curRem);

        const won =
          (practiceTurn === 'p1' && curBoard.borneOffP1 >= 15) ||
          (practiceTurn === 'p2' && curBoard.borneOffP2 >= 15);
        if (won) {
          wonGame = true;
          const evalRes = evaluateWinType(curBoard, practiceTurn);
          setPracticeWin({ winner: practiceTurn, ...evalRes });
          setPracticeScores((prev) => ({
            p1: prev.p1 + (practiceTurn === 'p1' ? evalRes.points : 0),
            p2: prev.p2 + (practiceTurn === 'p2' ? evalRes.points : 0),
          }));
          setPracticeRemDice([]);
          setPracticeUndoStack([]);
          setPracticePhase('rolling');
          backgammonSound.playGameEnd(practiceMode === 'local2p' || practiceTurn === 'p1');
          break;
        }

        if (i < chain.steps.length - 1) {
          await new Promise((r) => window.setTimeout(r, 200));
        }
      }

      if (!wonGame) {
        const nextMoves = curRem.length > 0 ? getLegalMoves(curBoard, practiceTurn, curRem) : [];
        if (nextMoves.length === 0) {
          const nextP: BackgammonPlayerKey = practiceTurn === 'p1' ? 'p2' : 'p1';
          setPracticeRemDice([]);
          setPracticeUndoStack([]);
          setPracticeTurn(nextP);
          setPracticePhase('rolling');
          if (curRem.length > 0) {
            backgammonSound.playBlocked();
            showToast('Kalan zar için geçerli hamle yok, sıra geçti.', 2200);
          }
        }
      }

      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 180);
      return;
    }

    if (!match) return;
    actionLockRef.current = true;
    setActionBusy(true);
    setSelectedFrom(null);

    try {
      let workingMatch = match;
      for (let i = 0; i < chain.steps.length; i += 1) {
        const step = chain.steps[i];
        const res = await makeBackgammonMoveServer({
          matchId: workingMatch.id,
          fromPoint: step.from,
          toPoint: step.to,
          dieUsed: step.die,
          expectedVersion: workingMatch.version,
          clientActionId: createBackgammonActionId(),
        });
        serverOffsetMsRef.current = res.serverTimeMs - Date.now();
        prevVersionRef.current = res.match.version;
        workingMatch = res.match;

        const animKey = `${res.match.id}-mv-${res.match.move_count}`;
        triggerMoveAnimation(animKey, activeTurnPlayer, step.from, step.to, res.hit);
        if (res.hit) backgammonSound.playHit();
        else if (res.borneOff) backgammonSound.playBearOff();
        else backgammonSound.playMove();

        setMatch(res.match);

        if (res.finished) {
          backgammonSound.playGameEnd(res.match.winner_id === user?.id);
          break;
        }
        if (res.autoPassed) {
          backgammonSound.playBlocked();
          showToast('Kalan zar için geçerli hamle kalmadı, sıra rakibe geçti.', 2500);
          break;
        }
        if (i < chain.steps.length - 1) {
          await new Promise((r) => window.setTimeout(r, 175));
        }
      }
    } catch (err) {
      setShakeKey((k) => k + 1);
      showToast(formatBackgammonErrorMessage(err), 3200);
      if (String(err).includes('VERSION_CONFLICT')) {
        void fetchBackgammonMatch(match.id).then((fresh) => {
          if (fresh) setMatch(fresh);
        });
      }
    } finally {
      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 190);
    }
  };

  // Seçili taşa tekrar dokunulduğunda hızlı tek-zar hamlesi (Tavla Plus / Çevrimiçi Tavla akışı!)
  const handleQuickMove = (from: number) => {
    const step = getPreferredSingleMove(legalMoves, from, preferredDie);
    if (!step) {
      setSelectedFrom(null);
      return;
    }
    void handleCommitChain({
      from: step.from,
      to: step.to,
      steps: [step],
      totalPips: step.die,
      isHit: step.isHit,
      isBearOff: step.isBearOff,
    });
  };

  const handleSelectSource = (from: number | null) => {
    if (from !== null && from !== selectedFrom) {
      backgammonSound.playSelect();
    }
    setSelectedFrom(from);
  };

  const handleSwapDiceOrder = () => {
    if (!canInteractBoard || activeDice.length < 2 || activeDice[0] === activeDice[1]) return;
    if (activeRemDice.length < 2) return;
    const other = activeDice.find((d) => d !== preferredDie) ?? activeDice[0];
    setPreferredDie(other);
    setDiceSwapAnim((v) => v + 1);
    backgammonSound.playSelect();
  };

  const handlePracticeUndo = () => {
    if (!isPractice || practiceUndoStack.length === 0 || actionBusy || isBotTurn) return;
    const lastSnap = practiceUndoStack[practiceUndoStack.length - 1];
    setPracticeUndoStack((prev) => prev.slice(0, -1));
    setPracticeBoard(lastSnap.board);
    setPracticeRemDice(lastSnap.remDice);
    setPracticeLastMove(lastSnap.lastMove);
    setSelectedFrom(null);
    backgammonSound.playSelect();
    showToast('Son hamle geri alındı.', 1800);
  };

  const handleInvalidAttempt = (from: number, to: number) => {
    setShakeKey((k) => k + 1);
    const reason = explainIllegalMove(activeBoard, activeTurnPlayer, activeRemDice, from, to);
    showToast(reason, 2600);
  };

  const handleAddFriend = async () => {
    if (isPractice) {
      const nextMode = practiceMode === 'bot' ? 'local2p' : 'bot';
      setPracticeMode(nextMode);
      handleResetPractice();
      showToast(
        nextMode === 'bot'
          ? 'Yapay Zeka (Bot) moduna geçildi.'
          : '2 Kişilik (Aynı Cihaz) moduna geçildi.',
        2200
      );
      return;
    }
    if (!match || !user || !match.player2_id || friendState !== 'idle') return;
    const oppId = match.player1_id === user.id ? match.player2_id : match.player1_id;
    setFriendState('busy');
    try {
      const status = await followOrRequestUser(user.id, oppId, false);
      setFriendState(status);
      showToast(
        status === 'following'
          ? 'Rakip arkadaş listene (takip) eklendi!'
          : 'Arkadaşlık (takip) isteği gönderildi!'
      );
    } catch {
      setFriendState('idle');
      showToast('Arkadaş eklenemedi, tekrar dene.');
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else {
        showToast('Tam ekran modu bu tarayıcıda desteklenmiyor.', 2000);
      }
    } catch {
      showToast('Tam ekran modu açılamadı.', 2000);
    }
  };

  const handleSendReaction = (emoji: string, label?: string) => {
    setEmojiPickerOpen(false);
    backgammonSound.playReaction();
    flashReaction('me', emoji, label);
    if (!isPractice && user && subRef.current) {
      subRef.current.sendReaction({ senderId: user.id, emoji, label });
    }
  };

  const handleToggleReady = async () => {
    if (!match || !user || actionBusy) return;
    const myReady = match.player1_id === user.id ? match.player1_ready : match.player2_ready;
    setActionBusy(true);
    try {
      const res = await setBackgammonReady(match.id, !myReady);
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      setMatch(res.match);
      if (res.started) {
        backgammonSound.playDiceRoll();
        showToast(res.match.last_action_summary || 'Oyun başladı!', 3200);
      }
    } catch (err) {
      showToast(formatBackgammonErrorMessage(err), 3200);
    } finally {
      setActionBusy(false);
    }
  };

  const getRoomShareUrl = () => {
    if (!match) return window.location.href;
    return `${window.location.origin}/games/backgammon/join/${match.room_code}`;
  };

  const handleCopyRoomLink = async () => {
    const url = getRoomShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Oda bağlantısı kopyalandı (#${match?.room_code})!`, 2400);
    } catch {
      showToast(`Oda Kodu: ${match?.room_code || ''}`, 3000);
    }
  };

  const handleShareRoomToFriend = async (target: ProfileSummary) => {
    if (!match || !user || shareBusyId) return;
    setShareBusyId(target.id);
    try {
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🎲 @${profile?.username || 'reka'} seni canlı Tavla odasına (#${match.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'backgammon_invite',
            matchId: match.id,
            roomCode: match.room_code,
            inviterId: user.id,
            inviterUsername: profile?.username || 'reka',
          },
        },
      });
      setShareModalOpen(false);
      showToast(`@${target.username} sohbetine oda bağlantısı gönderildi!`);
    } catch {
      showToast('Davet gönderilemedi. Bağlantıyı kopyalayıp paylaşabilirsin.');
    } finally {
      setShareBusyId(null);
    }
  };

  const handleShareResultToDm = async () => {
    if (!match || !user || sharingResult || !match.player2_id) return;
    setSharingResult(true);
    try {
      const oppId = match.player1_id === user.id ? match.player2_id : match.player1_id;
      const convId = match.conversation_id || (await createOrGetDirectConversation(oppId));
      const winnerName =
        match.winner_id === match.player1_id
          ? match.player1?.display_name || 'Beyaz Taşlar'
          : match.player2?.display_name || 'Siyah Taşlar';
      const winLabel = formatBackgammonWinLabel(match.win_type, match.end_reason);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🎲 Tavla Maç Sonucu · ${winnerName} (${winLabel} · +${match.points_awarded} puan · Seri ${match.player1_score}-${match.player2_score})`,
        metadata: {
          reka_game_card: {
            kind: 'backgammon_result',
            matchId: match.id,
            winnerName,
            winLabel,
            pointsAwarded: match.points_awarded,
            player1Score: match.player1_score,
            player2Score: match.player2_score,
          },
        },
      });
      showToast('Maç sonucu sohbete paylaşıldı!');
      navigate(`/messages/${convId}`);
    } catch {
      showToast('Maç sonucu paylaşılamadı.');
    } finally {
      setSharingResult(false);
    }
  };

  const handleRematch = async () => {
    if (!match || rematchBusy) return;
    setRematchBusy(true);
    try {
      const next = await requestBackgammonRematch(match.id);
      if (next.id !== match.id) {
        navigate(`/games/backgammon/${next.id}`, { replace: true });
      } else {
        setMatch(next);
        showToast('Rövanş isteği gönderildi, rakip bekleniyor...');
      }
    } catch (err) {
      showToast(formatBackgammonErrorMessage(err));
    } finally {
      setRematchBusy(false);
    }
  };

  const handleResetPractice = () => {
    setPracticeBoard(createInitialBackgammonBoard());
    setPracticeTurn('p1');
    setPracticePhase('rolling');
    setPracticeDice([]);
    setPracticeRemDice([]);
    setPracticeLastMove(null);
    setPracticeUndoStack([]);
    setPracticeWin(null);
    setSelectedFrom(null);
    setPreferredDie(null);
  };

  // Sağ paneldeki zar kutusu yuvaları (çiftte 4 kutu 2x2, normalde 2 kutu)
  const rightTrayDiceSlots = useMemo(() => {
    if (activeDice.length < 2) return [];
    const isDouble = activeDice[0] === activeDice[1];
    const slots = isDouble
      ? [activeDice[0], activeDice[0], activeDice[0], activeDice[0]]
      : preferredDie && activeDice[1] === preferredDie && activeDice[0] !== preferredDie
        ? [activeDice[1], activeDice[0]]
        : [activeDice[0], activeDice[1]];
    const remPool = [...activeRemDice];
    return slots.map((val, idx) => {
      const remIdx = remPool.indexOf(val);
      if (remIdx >= 0) {
        remPool.splice(remIdx, 1);
        return { key: `slot-${idx}-${val}`, value: val, used: false };
      }
      return { key: `slot-${idx}-${val}`, value: val, used: true };
    });
  }, [activeDice, activeRemDice, preferredDie]);

  // ================= HATA / YÜKLENİYOR / İPTAL EKRANLARI =================
  if (fatalError) {
    return (
      <div className="reka-bg-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>Tavla Odası Açılamadı</h2>
          <p>{fatalError}</p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => void loadOnlineMatch()}
            >
              <RefreshCw size={15} />
              <span>Tekrar Dene</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--secondary"
              onClick={() => navigate('/games/backgammon/practice')}
            >
              <Dices size={15} />
              <span>Antrenman Modu</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => navigate('/games')}
            >
              <Home size={15} />
              <span>Oyun Merkezi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || (!isPractice && !match)) {
    return (
      <div className="reka-bg-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bg-hero-emblem" style={{ margin: '0 auto' }}>
            <Dices size={28} />
          </div>
          <h2>Tavla Odası Hazırlanıyor</h2>
          <p>Sunucu tahtası ve oda bilgileri senkronize ediliyor...</p>
          <Loader2 size={22} className="spin" style={{ margin: '0 auto', color: '#5f6d78' }} />
        </div>
      </div>
    );
  }

  if (
    !isPractice &&
    match &&
    (match.status === 'cancelled' || match.status === 'declined' || match.status === 'abandoned')
  ) {
    return (
      <div className="reka-bg-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>
            {match.status === 'declined' ? 'Tavla Daveti Reddedildi' : 'Tavla Odası Kapatıldı'}
          </h2>
          <p>
            {match.status === 'declined'
              ? 'Davet edilen oyuncu bu maçı kabul etmedi.'
              : 'Bu tavla odası artık aktif değil. Yeni bir oda açabilir veya açık eşleşmeye katılabilirsin.'}
          </p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => navigate('/games')}
            >
              <Home size={15} />
              <span>Oyun Merkezine Dön</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= BEKLEME ODASI / HAZIR EKRANI (status === 'waiting') =================
  if (!isPractice && match && match.status === 'waiting') {
    const nowEst = Date.now() + serverOffsetMsRef.current;
    const p1Online =
      Boolean(match.player1_last_seen_at) &&
      nowEst - Date.parse(match.player1_last_seen_at!) <= ONLINE_THRESHOLD_MS;
    const p2Online =
      Boolean(match.player2_last_seen_at) &&
      nowEst - Date.parse(match.player2_last_seen_at!) <= ONLINE_THRESHOLD_MS;

    const amP1 = match.player1_id === user?.id;
    const myReady = amP1 ? match.player1_ready : match.player2_ready;
    const hasBothPlayers = Boolean(match.player2_id);

    return (
      <div className="reka-bg-screen reka-tavla-lobby-bg">
        <header className="reka-bg-topbar">
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={() => navigate('/games')}
            aria-label="Oyun merkezine dön"
          >
            <ArrowLeft size={18} />
          </button>
          <strong style={{ fontSize: '0.9rem', color: '#26343e' }}>
            {match.mode === 'open' ? 'Açık Tavla Odası' : 'Özel Tavla Odası'}
          </strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={`reka-bg-conn-pill ${connected ? 'is-live' : 'is-reconnecting'}`}>
              {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span>{connected ? 'Canlı' : 'Bağlanıyor'}</span>
            </span>
            <button
              type="button"
              className="reka-bil-icon-btn"
              onClick={() => setRulesOpen(true)}
              aria-label="Tavla kuralları"
            >
              <BookOpen size={17} />
            </button>
          </div>
        </header>

        {toast && (
          <div className="reka-bg-toast" role="status">
            {toast}
          </div>
        )}

        <div className="reka-bg-lobby-wrap">
          <div className="reka-bg-lobby-card">
            <div className="reka-bg-lobby-head">
              <div>
                <h2>{hasBothPlayers ? 'Başlamaya Hazır mısınız?' : 'Rakip Aranıyor...'}</h2>
                <p style={{ margin: '3px 0 0', fontSize: '0.77rem', color: '#5f6d78' }}>
                  {hasBothPlayers
                    ? 'İki oyuncu da Hazırım dediğinde sunucu açılış zarıyla oyunu başlatır.'
                    : 'Açık eşleşme havuzundasın. Dilersen oda bağlantısını arkadaşına gönderebilirsin.'}
                </p>
              </div>
              <span className="reka-bg-room-code-pill" title="Oda Kodu">
                #{match.room_code}
              </span>
            </div>

            <div className="reka-bg-lobby-players">
              <div className={`reka-bg-lobby-slot ${match.player1_ready ? 'is-ready' : ''}`}>
                <RekaAvatar
                  src={match.player1?.avatar_url}
                  displayName={match.player1?.display_name || 'Oyuncu 1'}
                  username={match.player1?.username || 'reka'}
                  size={52}
                />
                <strong>{match.player1?.display_name || 'Oyuncu 1'}</strong>
                <small>@{match.player1?.username || 'oyuncu'}</small>
                <span className="reka-bg-presence-line">
                  <span className="reka-bg-checker-token is-p1" aria-hidden="true" />
                  <span>Beyaz (24→1)</span>
                </span>
                <span className="reka-bg-presence-line">
                  <span
                    className={`reka-bg-presence-dot ${p1Online ? 'is-online' : 'is-offline'}`}
                  />
                  <span>{p1Online ? 'Bağlı' : 'Bağlantı bekleniyor'}</span>
                </span>
                <span className={`reka-bg-ready-tag ${match.player1_ready ? 'is-yes' : 'is-no'}`}>
                  {match.player1_ready ? <Check size={12} /> : <Clock size={12} />}
                  <span>{match.player1_ready ? 'Hazır' : 'Hazır Değil'}</span>
                </span>
              </div>

              {hasBothPlayers ? (
                <div className={`reka-bg-lobby-slot ${match.player2_ready ? 'is-ready' : ''}`}>
                  <RekaAvatar
                    src={match.player2?.avatar_url}
                    displayName={match.player2?.display_name || 'Oyuncu 2'}
                    username={match.player2?.username || 'oyuncu'}
                    size={52}
                  />
                  <strong>{match.player2?.display_name || 'Oyuncu 2'}</strong>
                  <small>@{match.player2?.username || 'oyuncu'}</small>
                  <span className="reka-bg-presence-line">
                    <span className="reka-bg-checker-token is-p2" aria-hidden="true" />
                    <span>Siyah (1→24)</span>
                  </span>
                  <span className="reka-bg-presence-line">
                    <span
                      className={`reka-bg-presence-dot ${p2Online ? 'is-online' : 'is-offline'}`}
                    />
                    <span>{p2Online ? 'Bağlı' : 'Odaya giriş bekleniyor'}</span>
                  </span>
                  <span className={`reka-bg-ready-tag ${match.player2_ready ? 'is-yes' : 'is-no'}`}>
                    {match.player2_ready ? <Check size={12} /> : <Clock size={12} />}
                    <span>{match.player2_ready ? 'Hazır' : 'Hazır Değil'}</span>
                  </span>
                </div>
              ) : (
                <div className="reka-bg-lobby-slot is-empty">
                  <Loader2 size={30} className="spin" style={{ color: '#5f6d78', margin: '10px 0' }} />
                  <strong>Rakip Bekleniyor</strong>
                  <small>Açık eşleşme aktif</small>
                  <span className="reka-bg-presence-line">
                    <span className="reka-bg-checker-token is-p2" aria-hidden="true" />
                    <span>Siyah (1→24)</span>
                  </span>
                </div>
              )}
            </div>

            <div className="reka-bg-lobby-actions">
              <button
                type="button"
                className="reka-bg-primary-cta"
                style={{ width: '100%' }}
                disabled={actionBusy}
                onClick={() => void handleToggleReady()}
              >
                {actionBusy ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                <span>
                  {myReady
                    ? 'Hazır Onayını Geri Al'
                    : hasBothPlayers
                      ? 'Hazırım — Oyunu Başlat'
                      : 'Hazır İşaretle (Rakip Gelince Başlasın)'}
                </span>
              </button>

              <div className="reka-bg-share-row">
                <button
                  type="button"
                  className="reka-bg-secondary-cta"
                  onClick={() => void handleCopyRoomLink()}
                >
                  <Copy size={14} />
                  <span>Bağlantıyı Kopyala</span>
                </button>
                <button
                  type="button"
                  className="reka-bg-secondary-cta"
                  onClick={() => setShareModalOpen(true)}
                >
                  <UserPlus size={14} />
                  <span>Arkadaşa Gönder</span>
                </button>
              </div>

              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => {
                  void resignOrClaimBackgammonDisconnect(match.id, false)
                    .catch(() => {})
                    .finally(() => navigate('/games'));
                }}
              >
                <X size={15} />
                <span>{amP1 ? 'Odayı İptal Et' : 'Odadan Ayrıl'}</span>
              </button>
            </div>
          </div>
        </div>

        {shareModalOpen && (
          <div className="reka-bil-modal-backdrop" onClick={() => setShareModalOpen(false)}>
            <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-bil-modal-head">
                <h3>Tavla Odasını Paylaş (#{match.room_code})</h3>
                <button
                  type="button"
                  className="reka-bil-icon-btn"
                  onClick={() => setShareModalOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>
              <div className="reka-games-search-box">
                <Search size={16} />
                <input
                  type="text"
                  value={shareQuery}
                  onChange={(e) => setShareQuery(e.target.value)}
                  placeholder="Arkadaşının kullanıcı adını yaz..."
                  autoFocus
                />
              </div>
              <div className="reka-games-invite-results">
                {shareResults.length === 0 ? (
                  <div className="reka-games-empty">
                    {shareQuery.trim()
                      ? 'Kullanıcı bulunamadı.'
                      : 'Sohbette oda bağlantısı göndermek istediğin kişiyi ara.'}
                  </div>
                ) : (
                  shareResults.map((p) => (
                    <div key={p.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={resolveAvatarUrl(p)}
                        displayName={p.display_name}
                        username={p.username}
                        size={36}
                      />
                      <div className="reka-games-match-info">
                        <strong>{p.display_name}</strong>
                        <span>@{p.username}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        disabled={shareBusyId === p.id}
                        onClick={() => void handleShareRoomToFriend(p)}
                      >
                        {shareBusyId === p.id ? (
                          <Loader2 size={14} className="spin" />
                        ) : (
                          <Send size={13} />
                        )}
                        <span>Gönder</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <BackgammonRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // ================= AKTİF MAÇ / ANTRENMAN ARENASI (GÖRSELLE BİREBİR 3 SÜTUNLU ARAYÜZ) =================
  const oppRole: BackgammonPlayerKey = myRole === 'p1' ? 'p2' : 'p1';

  const myProfile = isPractice
    ? practiceMode === 'bot'
      ? {
          display_name: profile?.display_name || 'Sen',
          username: profile?.username || 'sen',
          avatar_url: profile ? resolveAvatarUrl(profile) : null,
        }
      : {
          display_name: myRole === 'p1' ? 'Beyaz' : 'Siyah',
          username: myRole === 'p1' ? 'beyaz' : 'siyah',
          avatar_url: myRole === 'p1' && profile ? resolveAvatarUrl(profile) : null,
        }
    : myRole === 'p1'
      ? match?.player1
      : match?.player2;

  const oppProfile = isPractice
    ? practiceMode === 'bot'
      ? {
          display_name: 'Reka Ustası',
          username: 'bot',
          avatar_url: null,
        }
      : {
          display_name: oppRole === 'p1' ? 'Beyaz' : 'Siyah',
          username: oppRole === 'p1' ? 'beyaz' : 'siyah',
          avatar_url: null,
        }
    : oppRole === 'p1'
      ? match?.player1
      : match?.player2;

  const myStatsObj = isPractice ? myOwnStats : myRole === 'p1' ? p1Stats : p2Stats;
  const oppStatsObj = isPractice ? null : oppRole === 'p1' ? p1Stats : p2Stats;

  const myLevel = computeLevelFromStats(myStatsObj, 1);
  const oppLevel = isPractice
    ? practiceMode === 'bot'
      ? 12
      : 1
    : computeLevelFromStats(oppStatsObj, 1);

  const myScore = isPractice
    ? myRole === 'p1'
      ? practiceScores.p1
      : practiceScores.p2
    : myRole === 'p1'
      ? match?.player1_score ?? 0
      : match?.player2_score ?? 0;
  const oppScore = isPractice
    ? oppRole === 'p1'
      ? practiceScores.p1
      : practiceScores.p2
    : oppRole === 'p1'
      ? match?.player1_score ?? 0
      : match?.player2_score ?? 0;

  const totalStakePoints = isPractice
    ? Math.max(100, (practiceScores.p1 + practiceScores.p2) * 100 + 100)
    : Math.max(100, ((match?.player1_score ?? 0) + (match?.player2_score ?? 0)) * 50 + 100);

  const myBar = getPlayerBar(activeBoard, myRole);
  const myCanBearOff = canBearOff(activeBoard, myRole);
  const isFinished = isPractice ? Boolean(practiceWin) : match?.status === 'finished';
  const didIWin = isPractice
    ? practiceMode === 'local2p'
      ? Boolean(practiceWin)
      : practiceWin?.winner === 'p1'
    : Boolean(match && match.winner_id === user?.id);

  const timerRatio = isPractice ? 1 : Math.max(0, Math.min(1, turnSecLeft / TURN_TOTAL_SEC));
  const isLowTime = !isPractice && turnSecLeft <= 12;
  const myTurnActive = !isFinished && activeTurnPlayer === myRole;
  const oppTurnActive = !isFinished && activeTurnPlayer === oppRole;

  const canSwapDice =
    canInteractBoard && activeDice.length >= 2 && activeDice[0] !== activeDice[1] && activeRemDice.length >= 2;

  const handleGoldenButtonClick = () => {
    if (canRollNow) {
      void handleRollDice();
      return;
    }
    if (canSwapDice) {
      handleSwapDiceOrder();
      showToast(`Öncelikli zar değiştirildi: ${preferredDie === activeDice[0] ? activeDice[1] : activeDice[0]}`, 1400);
      return;
    }
    if (isPractice && practiceUndoStack.length > 0 && !isBotTurn) {
      handlePracticeUndo();
      return;
    }
    if (selectedFrom !== null) {
      setSelectedFrom(null);
    }
  };

  const goldenBadgeNumber = isPractice
    ? myOwnStats?.total_points ?? practiceScores.p1 * 50 + 100
    : myStatsObj?.total_points ?? (myScore * 50 + 100);

  const goldenSubLabel = canRollNow
    ? 'ZAR AT'
    : canSwapDice
      ? 'DEĞİŞTİR'
      : isPractice && practiceUndoStack.length > 0 && !isBotTurn
        ? 'GERİ AL'
        : isMyTurn && activeTurnPhase === 'moving'
          ? myBar > 0
            ? 'BAR'
            : myCanBearOff
              ? 'TOPLA'
              : 'HAMLE'
          : 'BEKLE';

  return (
    <div className="reka-tavla-arena">
      {/* Bağlantı / Rakip Çevrimdışı Yüzen Uyarılar */}
      {!isPractice && !connected && (
        <div className="reka-tavla-alert-banner is-warn">
          <WifiOff size={14} />
          <span>Bağlantı koptu · Yeniden bağlanılıyor...</span>
        </div>
      )}

      {!isPractice && match?.status === 'active' && oppOfflineSec >= 20 && (
        <div className="reka-tavla-alert-banner is-danger">
          <span>Rakip {oppOfflineSec}s çevrimdışı.</span>
          {oppOfflineSec >= RECONNECT_GRACE_SEC && (
            <button
              type="button"
              className="reka-tavla-claim-btn"
              onClick={() => {
                void resignOrClaimBackgammonDisconnect(match.id, true)
                  .then((updated) => setMatch(updated))
                  .catch((e) => showToast(formatBackgammonErrorMessage(e)));
              }}
            >
              Hükmen Kazan
            </button>
          )}
        </div>
      )}

      {/* ================= SOL SÜTUN: RAKİP PROFİLİ & KONTROLLER ================= */}
      <aside className="reka-tavla-rail is-left" aria-label="Rakip bilgileri">
        {/* Sol Üst: Altın Sikke + Mavi Puan/Seri Hapı */}
        <div
          className="reka-tavla-stake-pill"
          title={`Seri Skoru: ${oppScore} - ${myScore}`}
          onClick={() => showToast(`Seri Skoru · ${oppProfile?.display_name || 'Rakip'} ${oppScore} - ${myScore} ${myProfile?.display_name || 'Sen'}`, 2400)}
        >
          <span className="reka-tavla-gold-coin" aria-hidden="true">
            ★
          </span>
          <span className="reka-tavla-stake-val">{totalStakePoints}</span>
          <span className="reka-tavla-stake-tag">PUAN</span>
        </div>

        {/* Rakip Oyuncu Bloğu */}
        <div className="reka-tavla-player-block">
          <div className={`reka-tavla-name-pill ${oppTurnActive ? 'is-turn' : ''}`}>
            <span
              className={`reka-tavla-stone-dot ${oppRole === 'p1' ? 'is-white' : 'is-black'}`}
              aria-hidden="true"
            />
            <span className="reka-tavla-name-text">{oppProfile?.display_name || 'Rakip'}</span>
          </div>

          <div className="reka-tavla-avatar-anchor">
            <TavlaAvatarFrame
              src={oppProfile?.avatar_url}
              displayName={oppProfile?.display_name || 'Rakip'}
              username={oppProfile?.username || 'rakip'}
              isActiveTurn={oppTurnActive}
              timerRatio={timerRatio}
              isLowTime={isLowTime}
              flagSide="right"
              isBot={isPractice && practiceMode === 'bot'}
            />
            {oppReaction && (
              <div key={oppReaction.id} className="reka-tavla-reaction-bubble is-left">
                <span className="reka-tavla-rx-emoji">{oppReaction.emoji}</span>
                {oppReaction.label && <span className="reka-tavla-rx-label">{oppReaction.label}</span>}
              </div>
            )}
          </div>

          <div className="reka-tavla-level-pill">
            <span>Seviye {oppLevel}</span>
            {!isPractice && oppTurnActive && (
              <span className={`reka-tavla-mini-sec ${isLowTime ? 'is-low' : ''}`}>
                {turnSecLeft}s
              </span>
            )}
          </div>

          {/* Parlak Mavi 3D "ARKADAŞ EKLE" (Online) / Mod Değiştir (Pratik) Butonu */}
          <button
            type="button"
            className={`reka-tavla-blue-btn ${friendState === 'following' || friendState === 'requested' ? 'is-done' : ''}`}
            disabled={!isPractice && friendState !== 'idle'}
            onClick={() => void handleAddFriend()}
          >
            {isPractice ? (
              practiceMode === 'bot' ? (
                <Users size={18} className="reka-tavla-blue-btn-ic" />
              ) : (
                <Bot size={18} className="reka-tavla-blue-btn-ic" />
              )
            ) : friendState === 'busy' ? (
              <Loader2 size={17} className="spin reka-tavla-blue-btn-ic" />
            ) : friendState === 'following' ? (
              <UserCheck size={18} className="reka-tavla-blue-btn-ic" />
            ) : (
              <UserPlus size={18} className="reka-tavla-blue-btn-ic" />
            )}
            <span className="reka-tavla-blue-btn-lines">
              {isPractice ? (
                practiceMode === 'bot' ? (
                  <>
                    <span>2 KİŞİLİK</span>
                    <span>OYNA</span>
                  </>
                ) : (
                  <>
                    <span>YAPAY ZEKA</span>
                    <span>MODU</span>
                  </>
                )
              ) : friendState === 'following' ? (
                <>
                  <span>TAKİP</span>
                  <span>EDİLDİ</span>
                </>
              ) : friendState === 'requested' ? (
                <>
                  <span>İSTEK</span>
                  <span>GİTTİ</span>
                </>
              ) : (
                <>
                  <span>ARKADAŞ</span>
                  <span>EKLE</span>
                </>
              )}
            </span>
          </button>
        </div>

        {/* Sol Alt: Tam Ekran Butonu (Görseldeki net beyaz köşe ikonu) */}
        <div className="reka-tavla-rail-footer is-left">
          <button
            type="button"
            className="reka-tavla-fs-btn"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran yap'}
            title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
          >
            {isFullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
          </button>
        </div>
      </aside>

      {/* ================= ORTA SAHNE: KEMERLİ BAŞLIK + 3D AHŞAP TAVLA TAHTASI ================= */}
      <main className="reka-tavla-center-stage">
        <TavlaTopBanner
          subtitle={
            isPractice
              ? practiceMode === 'bot'
                ? 'ANTRENMAN · YAPAY ZEKA'
                : 'ANTRENMAN · 2 KİŞİLİK'
              : null
          }
        />

        {toast && (
          <div className="reka-tavla-floating-toast" role="status">
            {toast}
          </div>
        )}

        <div className="reka-tavla-board-frame-wrap">
          <BackgammonBoard
            board={activeBoard}
            perspective={myRole}
            canInteract={canInteractBoard}
            canRoll={canRollNow}
            activePlayer={activeTurnPlayer}
            legalMoves={legalMoves}
            selectedFrom={selectedFrom}
            preferredDie={preferredDie}
            lastMove={activeLastMove}
            dice={activeDice}
            remainingDice={activeRemDice}
            rollingAnim={rollingAnim}
            diceSwapAnim={diceSwapAnim}
            animatingMove={animatingMove}
            shakeKey={shakeKey}
            showPointNumbers={showPointNumbers}
            cubeValue={64}
            onSelectFrom={handleSelectSource}
            onCommitChain={(chain) => void handleCommitChain(chain)}
            onQuickMove={handleQuickMove}
            onInvalidAttempt={handleInvalidAttempt}
            onRollDice={() => void handleRollDice()}
            onSwapDice={handleSwapDiceOrder}
          />
        </div>
      </main>

      {/* ================= SAĞ SÜTUN: MENÜ + PROFİLİN + ZAR KUTUSU + ZAR & EMOJİ BUTONU ================= */}
      <aside className="reka-tavla-rail is-right" aria-label="Oyuncu bilgileri ve kontroller">
        {/* Sağ Üst: Altın 3D Menü Butonu (☰) */}
        <div className="reka-tavla-top-right-slot">
          <button
            type="button"
            className="reka-tavla-gold-menu-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="Oyun menüsü"
            title="Menü"
          >
            <span className="reka-tavla-hamburger-bar" />
            <span className="reka-tavla-hamburger-bar" />
            <span className="reka-tavla-hamburger-bar" />
          </button>
        </div>

        {/* Kendi Oyuncu Bloğun */}
        <div className="reka-tavla-player-block">
          <div className={`reka-tavla-name-pill ${myTurnActive ? 'is-turn' : ''}`}>
            <span
              className={`reka-tavla-stone-dot ${myRole === 'p1' ? 'is-white' : 'is-black'}`}
              aria-hidden="true"
            />
            <span className="reka-tavla-name-text">{myProfile?.display_name || 'Sen'}</span>
          </div>

          <div className="reka-tavla-avatar-anchor">
            <TavlaAvatarFrame
              src={myProfile?.avatar_url}
              displayName={myProfile?.display_name || 'Sen'}
              username={myProfile?.username || 'sen'}
              isActiveTurn={myTurnActive}
              timerRatio={timerRatio}
              isLowTime={isLowTime}
              flagSide="left"
            />
            {myReaction && (
              <div key={myReaction.id} className="reka-tavla-reaction-bubble is-right">
                <span className="reka-tavla-rx-emoji">{myReaction.emoji}</span>
                {myReaction.label && <span className="reka-tavla-rx-label">{myReaction.label}</span>}
              </div>
            )}
          </div>

          <div className="reka-tavla-level-pill">
            <span>Seviye {myLevel}</span>
            {!isPractice && myTurnActive && (
              <span className={`reka-tavla-mini-sec ${isLowTime ? 'is-low' : ''}`}>
                {turnSecLeft}s
              </span>
            )}
          </div>
        </div>

        {/* Sağ Orta: Siyah Çerçeveli Net Zar Takip Kutusu (Görseldeki 4'lü / 2'li zar ızgarası) */}
        <button
          type="button"
          className={`reka-tavla-dice-tray ${rightTrayDiceSlots.length === 4 ? 'is-quad' : 'is-pair'} ${canRollNow ? 'is-ready-roll' : ''}`}
          onClick={() => {
            if (canRollNow) void handleRollDice();
            else if (canSwapDice) handleSwapDiceOrder();
          }}
          aria-label={
            activeDice.length >= 2
              ? `Zarlar: ${activeDice.join(' - ')}, kalan: ${activeRemDice.join(', ') || 'yok'}`
              : 'Zar bekleniyor'
          }
        >
          {rightTrayDiceSlots.length > 0 && !(canRollNow && !rollingAnim) ? (
            rightTrayDiceSlots.map((slot) => (
              <TrayDieFace key={slot.key} value={slot.value} used={slot.used} />
            ))
          ) : (
            <>
              <TrayDieFace value={6} used={false} dimmed />
              <TrayDieFace value={5} used={false} dimmed />
            </>
          )}
        </button>

        {/* Sağ Alt: Altın 3D Zar At / Aksiyon Butonu + Altın Emoji Butonu */}
        <div className="reka-tavla-right-controls">
          <button
            type="button"
            className={`reka-tavla-gold-roll-btn ${canRollNow ? 'is-glow' : ''}`}
            disabled={!canRollNow && !canSwapDice && !(isPractice && practiceUndoStack.length > 0 && !isBotTurn) && selectedFrom === null}
            onClick={handleGoldenButtonClick}
            aria-label={goldenSubLabel}
          >
            <span className="reka-tavla-gem-badge" aria-hidden="true">
              <span className="reka-tavla-gem-icon">⚡</span>
              <span>{goldenBadgeNumber}</span>
            </span>
            <span className="reka-tavla-sparkle-die" aria-hidden="true">
              <SparkleCornerDieSvg />
            </span>
            <span className="reka-tavla-twin-dice" aria-hidden="true">
              <GoldButtonTwinDiceSvg />
            </span>
            <span className="reka-tavla-gold-btn-caption">{goldenSubLabel}</span>
          </button>

          <div className="reka-tavla-emoji-wrap">
            <button
              type="button"
              className="reka-tavla-gold-emoji-btn"
              onClick={() => setEmojiPickerOpen((v) => !v)}
              aria-label="Emoji tepkisi gönder"
              aria-expanded={emojiPickerOpen}
            >
              <span className="reka-tavla-emoji-arc is-left" aria-hidden="true" />
              <span className="reka-tavla-emoji-face" aria-hidden="true">
                😂
              </span>
              <span className="reka-tavla-emoji-arc is-right" aria-hidden="true" />
            </button>

            {emojiPickerOpen && (
              <div className="reka-tavla-emoji-popover" role="menu">
                <div className="reka-tavla-emoji-grid">
                  {QUICK_REACTIONS.filter((r) => !r.label).map((r) => (
                    <button
                      key={r.emoji}
                      type="button"
                      className="reka-tavla-emoji-item"
                      onClick={() => handleSendReaction(r.emoji)}
                    >
                      {r.emoji}
                    </button>
                  ))}
                </div>
                <div className="reka-tavla-phrase-list">
                  {QUICK_REACTIONS.filter((r) => r.label).map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      className="reka-tavla-phrase-btn"
                      onClick={() => handleSendReaction(r.emoji, r.label)}
                    >
                      <span>{r.emoji}</span>
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* ================= ALTIN MENÜ ÇEKMECESİ ================= */}
      {menuOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setMenuOpen(false)}>
          <div
            className="reka-tavla-menu-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Tavla menüsü"
          >
            <div className="reka-tavla-menu-head">
              <div>
                <h3>Çevrimiçi Tavla</h3>
                <small>
                  {isPractice
                    ? practiceMode === 'bot'
                      ? 'Antrenman · Yapay Zeka'
                      : 'Antrenman · 2 Kişilik'
                    : `Oda #${match?.room_code} · ${connected ? 'Canlı Bağlı' : 'Yeniden Bağlanıyor'}`}
                </small>
              </div>
              <button
                type="button"
                className="reka-tavla-menu-close"
                onClick={() => setMenuOpen(false)}
                aria-label="Menüyü kapat"
              >
                <X size={18} />
              </button>
            </div>

            <div className="reka-tavla-menu-scorebar">
              <span>
                {oppProfile?.display_name || 'Rakip'}: <strong>{oppScore}</strong>
              </span>
              <span className="reka-tavla-menu-vs">SERİ</span>
              <span>
                {myProfile?.display_name || 'Sen'}: <strong>{myScore}</strong>
              </span>
            </div>

            <div className="reka-tavla-menu-list">
              <button
                type="button"
                className="reka-tavla-menu-item"
                onClick={() =>
                  setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                }
              >
                {settings.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
                <span>Ses Efektleri: {settings.soundEnabled ? 'Açık' : 'Kapalı'}</span>
              </button>

              <button
                type="button"
                className="reka-tavla-menu-item"
                onClick={() => setShowPointNumbers((v) => !v)}
              >
                <Hash size={17} />
                <span>Hane Numaraları: {showPointNumbers ? 'Görünür' : 'Gizli'}</span>
              </button>

              <button
                type="button"
                className="reka-tavla-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setRulesOpen(true);
                }}
              >
                <BookOpen size={17} />
                <span>Standart Tavla Kuralları</span>
              </button>

              {isPractice ? (
                <>
                  {practiceUndoStack.length > 0 && !isBotTurn && (
                    <button
                      type="button"
                      className="reka-tavla-menu-item"
                      onClick={() => {
                        setMenuOpen(false);
                        handlePracticeUndo();
                      }}
                    >
                      <Undo2 size={17} />
                      <span>Son Hamleyi Geri Al</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="reka-tavla-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      handleResetPractice();
                      showToast('Yeni el başladı!');
                    }}
                  >
                    <RotateCcw size={17} />
                    <span>Yeni El Başlat</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="reka-tavla-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setLogOpen(true);
                    }}
                  >
                    <History size={17} />
                    <span>Hamle &amp; Olay Geçmişi</span>
                  </button>
                  <button
                    type="button"
                    className="reka-tavla-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleCopyRoomLink();
                    }}
                  >
                    <Copy size={17} />
                    <span>Oda Bağlantısını Kopyala (#{match?.room_code})</span>
                  </button>
                  <button
                    type="button"
                    className="reka-tavla-menu-item is-danger"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmExitOpen(true);
                    }}
                  >
                    <Flag size={17} />
                    <span>Teslim Ol / Maçtan Ayrıl</span>
                  </button>
                </>
              )}

              <button
                type="button"
                className="reka-tavla-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  if (!isPractice && match?.status === 'active') setConfirmExitOpen(true);
                  else navigate('/games');
                }}
              >
                <Home size={17} />
                <span>Oyun Merkezine Dön</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= HAMLE GEÇMİŞİ ÇEKMECESİ ================= */}
      {logOpen && !isPractice && (
        <aside className="reka-bg-log-drawer" aria-label="Maç olay ve hamle geçmişi">
          <div className="reka-bg-log-head">
            <span>Hamle &amp; Olay Kaydı</span>
            <button
              type="button"
              className="reka-bil-icon-btn"
              onClick={() => setLogOpen(false)}
              aria-label="Geçmişi kapat"
            >
              <X size={15} />
            </button>
          </div>
          <div className="reka-bg-log-body">
            {events.length === 0 ? (
              <div className="reka-games-empty">Henüz kayıtlı olay yok.</div>
            ) : (
              [...events].reverse().map((ev) => (
                <div key={ev.id} className="reka-bg-log-row">
                  <div>{formatEventLine(ev)}</div>
                  <small>#{ev.seq}</small>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* ================= OYUN BİTTİ SONUÇ MODALI ================= */}
      {isFinished && (
        <div className="reka-bil-modal-backdrop" role="dialog" aria-modal="true">
          <div className="reka-bil-modal-card" style={{ textAlign: 'center' }}>
            <div
              className="reka-bg-hero-emblem"
              style={{
                margin: '0 auto',
                width: 60,
                height: 60,
                background: 'linear-gradient(145deg, #d98d1a 0%, #7d3e07 100%)',
                borderColor: '#ffe79e',
              }}
            >
              <Trophy size={28} />
            </div>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.15rem', color: '#26343e' }}>
              {isPractice
                ? practiceMode === 'bot'
                  ? practiceWin?.winner === 'p1'
                    ? 'Tebrikler, Kazandın!'
                    : 'Reka Ustası Kazandı'
                  : `${practiceWin?.winner === 'p1' ? 'Beyaz Taşlar' : 'Siyah Taşlar'} Kazandı!`
                : didIWin
                  ? 'Tebrikler, Kazandın!'
                  : 'Maçı Rakip Kazandı'}
            </h2>
            <p style={{ margin: '2px 0', fontWeight: 800, color: '#2f6e62', fontSize: '0.92rem' }}>
              {isPractice
                ? `${formatBackgammonWinLabel(practiceWin?.winType, practiceWin?.endReason)} · +${practiceWin?.points ?? 1} Puan`
                : `${formatBackgammonWinLabel(match?.win_type, match?.end_reason)} · +${match?.points_awarded ?? 1} Puan`}
            </p>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#5f6d78', lineHeight: 1.45 }}>
              {isPractice
                ? formatBackgammonWinExplanation(
                    practiceWin?.winType,
                    practiceWin?.endReason,
                    practiceWin?.points ?? 1
                  )
                : formatBackgammonWinExplanation(
                    match?.win_type,
                    match?.end_reason,
                    match?.points_awarded ?? 1
                  )}
            </p>

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 14,
                background: '#ebf5f8',
                border: '1px solid #c7e3ea',
                fontSize: '0.82rem',
                fontWeight: 800,
                color: '#26343e',
              }}
            >
              <span>
                Seri: {isPractice ? practiceScores.p1 : match?.player1_score ?? 0} -{' '}
                {isPractice ? practiceScores.p2 : match?.player2_score ?? 0}
              </span>
              <span>·</span>
              <span>
                Toplanan: {activeBoard.borneOffP1} - {activeBoard.borneOffP2}
              </span>
            </div>

            <div className="reka-bg-lobby-actions">
              {isPractice ? (
                <button
                  type="button"
                  className="reka-bg-primary-cta"
                  style={{ width: '100%' }}
                  onClick={handleResetPractice}
                >
                  <RefreshCw size={15} />
                  <span>Yeni El Başlat</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="reka-bg-primary-cta"
                    style={{ width: '100%' }}
                    disabled={rematchBusy}
                    onClick={() => void handleRematch()}
                  >
                    {rematchBusy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
                    <span>
                      {match?.rematch_requested_by && match.rematch_requested_by !== user?.id
                        ? 'Rövanşı Kabul Et'
                        : match?.rematch_requested_by === user?.id
                          ? 'Rövanş Onayı Bekleniyor...'
                          : 'Rövanş İste'}
                    </span>
                  </button>
                  <div className="reka-bg-share-row">
                    <button
                      type="button"
                      className="reka-bg-secondary-cta"
                      disabled={sharingResult}
                      onClick={() => void handleShareResultToDm()}
                    >
                      <Share2 size={14} />
                      <span>DM’de Paylaş</span>
                    </button>
                    <button
                      type="button"
                      className="reka-bg-secondary-cta"
                      onClick={() => void handleCopyRoomLink()}
                    >
                      <Copy size={14} />
                      <span>Bağlantı Kopyala</span>
                    </button>
                  </div>
                </>
              )}
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => navigate('/games')}
              >
                <Home size={15} />
                <span>Oyun Merkezine Dön</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ÇIKIŞ / TESLİM OL ONAYI ================= */}
      {confirmExitOpen && !isPractice && match && (
        <div className="reka-bil-modal-backdrop" onClick={() => setConfirmExitOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-bil-modal-head">
              <h3>Maçtan Ayrıl</h3>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setConfirmExitOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#5f6d78', lineHeight: 1.45 }}>
              Odadan geçici olarak çıkarsan 45 saniye içinde Oyun Merkezi’nden tekrar aynı tahtaya
              dönebilirsin. Teslim olursan rakip 1 puanla kazanır.
            </p>
            <div className="reka-bg-lobby-actions">
              <button
                type="button"
                className="reka-bg-secondary-cta"
                onClick={() => {
                  setConfirmExitOpen(false);
                  navigate('/games');
                }}
              >
                <Home size={15} />
                <span>Şimdilik Çık (Geri Dönebilirim)</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--danger"
                onClick={() => {
                  setConfirmExitOpen(false);
                  void resignOrClaimBackgammonDisconnect(match.id, false)
                    .then((updated) => setMatch(updated))
                    .catch((e) => showToast(formatBackgammonErrorMessage(e)));
                }}
              >
                <Flag size={15} />
                <span>Teslim Ol ve Bitir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <BackgammonRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
