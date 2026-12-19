import {
  AlertCircle,
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  Copy,
  Crown,
  Hand,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { UnoCardView } from '../games/uno/UnoCardView';
import { UnoRulesModal } from '../games/uno/UnoRulesModal';
import {
  computeUnoHandPoints,
  createClassicUnoDeck,
  explainUnplayableCard,
  formatUnoCardName,
  formatUnoColorName,
  getNextTurnIndex,
  getUnoColorIndicator,
  isUnoCardPlayable,
  isWild4PlayIllegal,
  replenishDrawPile,
  shuffleUnoCards,
  sortUnoHand,
  sortUnoHandByValue,
  UNO_COLOR_META,
  UNO_COLORS_ORDER,
} from '../games/uno/unoEngine';
import {
  loadUnoSettings,
  saveUnoSettings,
  unoSound,
} from '../games/uno/unoSoundEngine';
import type {
  UnoCard,
  UnoColor,
  UnoMyHandRecord,
  UnoRoomPlayerRecord,
  UnoRoomRecord,
  UnoSettings,
} from '../games/uno/types';
import {
  callUnoServer,
  catchUnoServer,
  claimUnoTimeoutServer,
  createUnoActionId,
  drawUnoCardServer,
  fetchMyUnoHand,
  fetchUnoRoom,
  fetchUnoRoomPlayers,
  formatUnoErrorMessage,
  inviteUnoPlayer,
  joinUnoRoom,
  leaveUnoRoomServer,
  passUnoAfterDrawServer,
  playUnoCardServer,
  resolveUnoWild4Server,
  sendUnoHeartbeat,
  setUnoReady,
  startNextUnoRound,
  startUnoGame,
  subscribeToUnoRoom,
  type UnoRoomSubscription,
} from '../services/unoService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';

const ONLINE_WINDOW_MS = 30_000;
const TURN_TOTAL_SEC = 45;

const UNO_QUICK_REACTIONS: Array<{ emoji: string; label?: string }> = [
  { emoji: '😂' },
  { emoji: '😱' },
  { emoji: '🔥' },
  { emoji: '👏' },
  { emoji: '😈' },
  { emoji: '😅' },
  { emoji: '💥', label: 'UNO!' },
  { emoji: '😬', label: 'Eyvah!' },
  { emoji: '🎯', label: 'Harika!' },
  { emoji: '🍀', label: 'Şanslı!' },
];

type PracticeSeatId = 'me' | 'bot_left' | 'bot_top' | 'bot_right';
type SeatSlotName = 'top' | 'left' | 'right' | 'top-left' | 'top-right';

interface PracticeBotProfile {
  id: Exclude<PracticeSeatId, 'me'>;
  name: string;
  username: string;
  accent: string;
  emoji: string;
}

const PRACTICE_BOTS: readonly PracticeBotProfile[] = [
  { id: 'bot_left', name: 'Mert', username: 'mertbot', accent: '#e05353', emoji: '🕶️' },
  { id: 'bot_top', name: 'Deniz', username: 'denizbot', accent: '#2fa0f5', emoji: '🎧' },
  { id: 'bot_right', name: 'Selin', username: 'selinbot', accent: '#e05353', emoji: '✨' },
] as const;

const PRACTICE_ORDER: readonly PracticeSeatId[] = ['me', 'bot_left', 'bot_top', 'bot_right'];

interface PracticeState {
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  hands: Record<PracticeSeatId, UnoCard[]>;
  scores: Record<PracticeSeatId, number>;
  calledUno: Record<PracticeSeatId, boolean>;
  turnIndex: number; // 0..3 -> PRACTICE_ORDER
  phase: 'play' | 'drawn_playable' | 'wild4_challenge' | 'finished';
  activeColor: UnoColor;
  direction: 1 | -1;
  drawnCardId: string | null;
  pendingWild4: {
    playedByIndex: number;
    targetIndex: number;
    previousColor: UnoColor;
    chosenColor: UnoColor;
    wasIllegal: boolean;
    finishesRound: boolean;
  } | null;
  unoVulnerableIndex: number | null;
  lastActorSlot: 'bottom' | 'left' | 'top' | 'right';
  roundNumber: number;
  winnerIndex: number | null;
  roundPoints: number;
  summary: string;
}

interface FloatingUnoReaction {
  id: string;
  emoji: string;
  label?: string;
}

function createInitialPracticeState(
  prevScores?: Record<PracticeSeatId, number>,
  roundNumber = 1
): PracticeState {
  const deck = shuffleUnoCards(createClassicUnoDeck());
  const hands: Record<PracticeSeatId, UnoCard[]> = {
    me: deck.splice(-7),
    bot_left: deck.splice(-7),
    bot_top: deck.splice(-7),
    bot_right: deck.splice(-7),
  };
  const firstIdx = deck.findIndex((c) => c.kind === 'number');
  const firstCard = firstIdx >= 0 ? deck.splice(firstIdx, 1)[0] : deck.pop()!;

  return {
    drawPile: shuffleUnoCards(deck),
    discardPile: [firstCard],
    hands,
    scores: prevScores
      ? { ...prevScores }
      : { me: 0, bot_left: 0, bot_top: 0, bot_right: 0 },
    calledUno: { me: false, bot_left: false, bot_top: false, bot_right: false },
    turnIndex: 0,
    phase: 'play',
    activeColor: (firstCard.color === 'wild' ? 'green' : firstCard.color) as UnoColor,
    direction: 1,
    drawnCardId: null,
    pendingWild4: null,
    unoVulnerableIndex: null,
    lastActorSlot: 'bottom',
    roundNumber,
    winnerIndex: null,
    roundPoints: 0,
    summary: `Tur ${roundNumber} başladı · Açılış: ${formatUnoCardName(firstCard)}`,
  };
}

function practiceSeatName(idx: number, myName: string): string {
  const id = PRACTICE_ORDER[idx];
  if (id === 'me') return myName;
  return PRACTICE_BOTS.find((b) => b.id === id)?.name || 'Bot';
}

function practiceIdxToSlot(idx: number): 'bottom' | 'left' | 'top' | 'right' {
  if (idx === 1) return 'left';
  if (idx === 2) return 'top';
  if (idx === 3) return 'right';
  return 'bottom';
}

function chooseBotCard(
  hand: readonly UnoCard[],
  top: UnoCard,
  activeColor: UnoColor
): { index: number; chosenColor: UnoColor } | null {
  const playableIndices: number[] = [];
  hand.forEach((c, idx) => {
    if (isUnoCardPlayable(c, top, activeColor)) playableIndices.push(idx);
  });
  if (playableIndices.length === 0) return null;

  // Normal & aksiyon kartlarını jokerlerden önce oyna (elinde renk varken +4 blöfü nadir)
  const nonWild = playableIndices.filter((i) => hand[i].color !== 'wild');
  const chosenIdx =
    nonWild.length > 0
      ? nonWild.sort((a, b) => {
          const ka = hand[a].kind === 'draw2' ? 3 : hand[a].kind !== 'number' ? 2 : 1;
          const kb = hand[b].kind === 'draw2' ? 3 : hand[b].kind !== 'number' ? 2 : 1;
          return kb - ka || (hand[b].value ?? 0) - (hand[a].value ?? 0);
        })[0]
      : playableIndices[0];

  const card = hand[chosenIdx];
  const colorCounts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  hand.forEach((c, i) => {
    if (i !== chosenIdx && c.color !== 'wild') colorCounts[c.color] += 1;
  });
  const bestColor = (['green', 'red', 'blue', 'yellow'] as UnoColor[]).sort(
    (a, b) => colorCounts[b] - colorCounts[a]
  )[0];

  return {
    index: chosenIdx,
    chosenColor: card.color === 'wild' ? bestColor : card.color,
  };
}

/**
 * Klasik antik taş sütunlar ve güneş ışıklı avlu arka plan SVG'si (görseldeki tapınak sahnesi)
 */
function UnoTempleBackdropSvg() {
  return (
    <svg
      className="reka-unow-backdrop-svg"
      viewBox="0 0 420 760"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        {/* Sıcak güneşli kumtaşı duvar */}
        <linearGradient id="uwStoneWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#efd8b1" />
          <stop offset="45%" stopColor="#dfc194" />
          <stop offset="76%" stopColor="#cfa875" />
          <stop offset="100%" stopColor="#b8905c" />
        </linearGradient>
        {/* Üstten yumuşak güneş hüzmesi */}
        <radialGradient id="uwSunGlow" cx="50%" cy="18%" r="60%">
          <stop offset="0%" stopColor="rgba(255, 249, 224, 0.55)" />
          <stop offset="55%" stopColor="rgba(255, 232, 182, 0.14)" />
          <stop offset="100%" stopColor="rgba(255, 232, 182, 0)" />
        </radialGradient>
        {/* Klasik taş sütun gradyanı */}
        <linearGradient id="uwColumnBody" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8d6b4d" />
          <stop offset="22%" stopColor="#caa984" />
          <stop offset="45%" stopColor="#e8cea9" />
          <stop offset="72%" stopColor="#b9946e" />
          <stop offset="100%" stopColor="#77583e" />
        </linearGradient>
        <linearGradient id="uwColumnCap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3dec0" />
          <stop offset="55%" stopColor="#c9a57c" />
          <stop offset="100%" stopColor="#8e6b4a" />
        </linearGradient>
        {/* Alt yemyeşil yosunlu çimen avlusu */}
        <linearGradient id="uwMossGrass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#84bd22" />
          <stop offset="35%" stopColor="#6ea417" />
          <stop offset="100%" stopColor="#46700a" />
        </linearGradient>
      </defs>

      {/* Taş Duvar & Blok Çizgileri */}
      <rect width="420" height="760" fill="url(#uwStoneWall)" />
      <g stroke="rgba(130, 92, 54, 0.2)" strokeWidth="1.6" fill="none">
        <line x1="0" y1="92" x2="420" y2="92" />
        <line x1="0" y1="184" x2="420" y2="184" />
        <line x1="0" y1="276" x2="420" y2="276" />
        <line x1="0" y1="368" x2="420" y2="368" />
        <line x1="0" y1="460" x2="420" y2="460" />
        <line x1="140" y1="0" x2="140" y2="92" />
        <line x1="286" y1="0" x2="286" y2="92" />
        <line x1="210" y1="92" x2="210" y2="184" />
        <line x1="128" y1="184" x2="128" y2="276" />
        <line x1="294" y1="184" x2="294" y2="276" />
        <line x1="212" y1="276" x2="212" y2="368" />
        <line x1="145" y1="368" x2="145" y2="460" />
        <line x1="278" y1="368" x2="278" y2="460" />
      </g>
      {/* Hafif taş ton farklılıkları */}
      <rect x="141" y="93" width="68" height="90" fill="rgba(255,244,218,0.18)" />
      <rect x="295" y="185" width="76" height="90" fill="rgba(138,98,58,0.08)" />
      <rect x="70" y="277" width="141" height="90" fill="rgba(255,244,218,0.12)" />

      {/* Güneş Parıltısı */}
      <rect width="420" height="560" fill="url(#uwSunGlow)" />

      {/* Alt Yeşil Çimen & Taş Patika */}
      <path
        d="M 0 546 Q 110 534 210 544 Q 315 554 420 538 L 420 760 L 0 760 Z"
        fill="url(#uwMossGrass)"
      />
      <ellipse cx="145" cy="596" rx="46" ry="13" fill="rgba(182, 234, 62, 0.25)" />
      <ellipse cx="290" cy="604" rx="54" ry="15" fill="rgba(182, 234, 62, 0.22)" />
      {/* Yer taşları */}
      <rect x="172" y="592" width="44" height="22" rx="6" fill="#d9c39e" stroke="#a68a62" strokeWidth="1.4" />
      <rect x="224" y="602" width="52" height="24" rx="6" fill="#ceb48b" stroke="#9b7e56" strokeWidth="1.4" />
      <rect x="130" y="612" width="36" height="18" rx="5" fill="#c9ae85" stroke="#967a54" strokeWidth="1.3" />

      {/* SOL İYONİK TAŞ SÜTUN */}
      <g>
        <rect x="-8" y="34" width="62" height="546" rx="6" fill="url(#uwColumnBody)" />
        {/* Sütun olukları */}
        <g stroke="rgba(96, 67, 42, 0.34)" strokeWidth="2.4">
          <line x1="6" y1="68" x2="6" y2="562" />
          <line x1="20" y1="68" x2="20" y2="562" />
          <line x1="34" y1="68" x2="34" y2="562" />
          <line x1="46" y1="68" x2="46" y2="562" />
        </g>
        {/* Üst başlık */}
        <rect x="-12" y="14" width="84" height="28" rx="8" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.5" />
        <circle cx="52" cy="48" r="14" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.6" />
        <circle cx="52" cy="48" r="6" fill="none" stroke="#8b6949" strokeWidth="1.5" />
        {/* Orta taş çıkıntı / raf (Lee koltuğunun arkasındaki çıkıntı) */}
        <rect x="-6" y="256" width="96" height="36" rx="7" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.6" />
        <rect x="-4" y="292" width="88" height="9" rx="3" fill="rgba(76, 51, 29, 0.34)" />
        {/* Sütun kaidesi */}
        <rect x="-10" y="556" width="74" height="28" rx="6" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.5" />
      </g>

      {/* SAĞ İYONİK TAŞ SÜTUN */}
      <g>
        <rect x="366" y="276" width="62" height="316" rx="6" fill="url(#uwColumnBody)" />
        <g stroke="rgba(96, 67, 42, 0.34)" strokeWidth="2.4">
          <line x1="376" y1="306" x2="376" y2="578" />
          <line x1="390" y1="306" x2="390" y2="578" />
          <line x1="404" y1="306" x2="404" y2="578" />
        </g>
        {/* Sağ üst taş konsol */}
        <rect x="342" y="0" width="86" height="58" rx="10" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.6" />
        <rect x="352" y="58" width="76" height="12" rx="4" fill="rgba(76, 51, 29, 0.28)" />
        {/* Sağ orta sütun başlığı */}
        <rect x="348" y="270" width="82" height="28" rx="8" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.5" />
        <circle cx="364" cy="304" r="13" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.6" />
        <circle cx="364" cy="304" r="5.5" fill="none" stroke="#8b6949" strokeWidth="1.5" />
        {/* Sağ alt devrilmiş taş blok */}
        <rect x="350" y="576" width="76" height="34" rx="7" fill="url(#uwColumnCap)" stroke="#8b6949" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

/**
 * Ortadaki atılan kartın etrafında dönen, aktif UNO renginde parlayan 2 kıvrımlı yön oku!
 */
function GlowingDirectionArrowsSvg({
  color,
  direction,
}: {
  color: UnoColor | null;
  direction: 1 | -1;
}) {
  const palette: Record<UnoColor, { main: string; light: string; glow: string }> = {
    green: { main: '#46dc2c', light: '#b4ff66', glow: 'rgba(72, 232, 42, 0.72)' },
    red: { main: '#f23426', light: '#ff9680', glow: 'rgba(245, 58, 42, 0.72)' },
    blue: { main: '#1e90ff', light: '#8ae0ff', glow: 'rgba(38, 152, 255, 0.75)' },
    yellow: { main: '#f5c400', light: '#fff282', glow: 'rgba(255, 214, 24, 0.78)' },
  };
  const c = palette[color || 'green'];

  return (
    <svg
      className={`reka-unow-dir-arrows ${direction === -1 ? 'is-ccw' : 'is-cw'}`}
      viewBox="0 0 230 230"
      aria-hidden="true"
      style={{ filter: `drop-shadow(0 0 11px ${c.glow})` }}
    >
      <defs>
        <linearGradient id="uwArrowGrad1" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={c.main} stopOpacity="0.12" />
          <stop offset="55%" stopColor={c.main} stopOpacity="0.92" />
          <stop offset="100%" stopColor={c.light} stopOpacity="1" />
        </linearGradient>
        <linearGradient id="uwArrowGrad2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c.main} stopOpacity="0.12" />
          <stop offset="55%" stopColor={c.main} stopOpacity="0.92" />
          <stop offset="100%" stopColor={c.light} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* Üst-sol -> üst-sağ kıvrımlı ok (saat yönü) */}
      <path
        d="M 38 92 A 84 84 0 0 1 124 31"
        fill="none"
        stroke="url(#uwArrowGrad1)"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <polygon points="116,17 148,34 114,47" fill={c.light} />

      {/* Alt-sağ -> alt-sol kıvrımlı ok (saat yönü) */}
      <path
        d="M 192 138 A 84 84 0 0 1 106 199"
        fill="none"
        stroke="url(#uwArrowGrad2)"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <polygon points="114,213 82,196 116,183" fill={c.light} />
    </svg>
  );
}

/**
 * Rakip veya Oyuncu Yuvarlak Avatar + Süre Halkası + Üstte Yelpaze Kartlar + Alt İsim Bandı
 */
function UnoWonderSeat({
  slot,
  name,
  username,
  avatarUrl,
  botEmoji,
  cardCount,
  isActive,
  isLeft,
  calledUno,
  isVulnerable,
  timerRatio,
  isLowTime,
  reaction,
  onCatchUno,
}: {
  slot: SeatSlotName;
  name: string;
  username: string;
  avatarUrl?: string | null;
  botEmoji?: string;
  cardCount: number;
  isActive: boolean;
  isLeft: boolean;
  calledUno: boolean;
  isVulnerable: boolean;
  timerRatio: number;
  isLowTime: boolean;
  reaction?: FloatingUnoReaction | null;
  onCatchUno?: () => void;
}) {
  const isTopSeat = slot === 'top';
  const fanCount = Math.min(Math.max(cardCount, 0), 5);
  const r = 44;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - Math.max(0, Math.min(1, timerRatio)));

  return (
    <div
      className={`reka-unow-seat reka-unow-seat--${slot} ${isActive ? 'is-active' : ''} ${
        isLeft ? 'is-left' : ''
      }`}
    >
      {/* Avatar Üstünde Yelpaze Kapalı Kartlar + Kalan Kart Sayısı */}
      <div className="reka-unow-opp-fan" aria-label={`${name}: ${cardCount} kart`}>
        {Array.from({ length: fanCount }).map((_, idx) => {
          const mid = (fanCount - 1) / 2;
          const deg = (idx - mid) * 11;
          const lift = Math.abs(idx - mid) * 2.5;
          return (
            <span
              key={idx}
              className="reka-unow-opp-card-back"
              style={{
                transform: `rotate(${deg}deg) translateY(${lift}px)`,
                zIndex: idx + 1,
              }}
            >
              {idx === 0 && <span className="reka-unow-opp-count">{cardCount}</span>}
            </span>
          );
        })}
        {cardCount === 0 && <span className="reka-unow-opp-count is-zero">0</span>}
      </div>

      {/* Yuvarlak Avatar + Süre Halkası */}
      <div className={`reka-unow-avatar-ring ${isTopSeat ? 'is-blue' : 'is-coral'} ${isActive ? 'is-turn' : ''}`}>
        <svg className="reka-unow-timer-svg" viewBox="0 0 100 100" aria-hidden="true">
          {isActive && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={isLowTime ? '#ff3b30' : '#ffe44d'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 50 50)"
            />
          )}
        </svg>
        <div className="reka-unow-avatar-core">
          {botEmoji && !avatarUrl ? (
            <span className="reka-unow-bot-face" aria-hidden="true">
              {botEmoji}
            </span>
          ) : (
            <RekaAvatar src={avatarUrl} displayName={name} username={username} size={50} />
          )}
        </div>

        {/* UNO! veya YAKALA Rozeti */}
        {isVulnerable ? (
          <button
            type="button"
            className="reka-unow-seat-catch-pill"
            onClick={onCatchUno}
          >
            YAKALA! +2
          </button>
        ) : calledUno || cardCount === 1 ? (
          <span className="reka-unow-seat-uno-pill">UNO!</span>
        ) : null}
      </div>

      {/* İsim Bandı */}
      <div className={`reka-unow-nameplate ${isTopSeat ? 'is-blue' : 'is-coral'}`}>
        <span>{name}</span>
      </div>

      {/* Canlı Emoji Tepki Baloncuğu */}
      {reaction && (
        <div key={reaction.id} className={`reka-unow-rx-bubble is-${slot}`}>
          <span>{reaction.emoji}</span>
          {reaction.label && <small>{reaction.label}</small>}
        </div>
      )}
    </div>
  );
}

export function UnoMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomCode && (!roomId || roomId === 'practice');
  const subRef = useRef<UnoRoomSubscription | null>(null);
  const serverOffsetMsRef = useRef(0);
  const actionLockRef = useRef(false);
  const timeoutCheckRef = useRef(false);

  const [settings, setSettings] = useState<UnoSettings>(() => loadUnoSettings());
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [sortByValue, setSortByValue] = useState(false);

  const [loading, setLoading] = useState(!isPractice);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  // Online oda durumu
  const [room, setRoom] = useState<UnoRoomRecord | null>(null);
  const [players, setPlayers] = useState<UnoRoomPlayerRecord[]>([]);
  const [myHand, setMyHand] = useState<UnoMyHandRecord | null>(null);

  // Etkileşim & Animasyonlar
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [armedUno, setArmedUno] = useState(false);
  const [rejectedCardId, setRejectedCardId] = useState<string | null>(null);
  const [discardAnimKey, setDiscardAnimKey] = useState(0);
  const [discardOrigin, setDiscardOrigin] = useState<'bottom' | 'left' | 'top' | 'right'>('bottom');
  const [recentDiscards, setRecentDiscards] = useState<UnoCard[]>([]);
  const [turnSecLeft, setTurnSecLeft] = useState(TURN_TOTAL_SEC);
  const [sharingResult, setSharingResult] = useState(false);

  // Sürükle-Yukarı At (Drag-to-Play) durumu
  const [dragCard, setDragCard] = useState<{
    card: UnoCard;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    dragging: boolean;
  } | null>(null);
  const suppressClickCardRef = useRef<string | null>(null);

  // Canlı Emoji Baloncukları (userId veya seatId -> reaction)
  const [reactionsByUser, setReactionsByUser] = useState<Record<string, FloatingUnoReaction>>({});

  // 4 Kişilik Antrenman (Sen + 3 Bot: Mert, Deniz, Selin)
  const [practice, setPractice] = useState<PracticeState>(() => createInitialPracticeState());

  useEffect(() => {
    unoSound.configure(settings);
    saveUnoSettings(settings);
  }, [settings]);

  const showToast = useCallback((msg: string, ms = 2600) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  const flashUserReaction = useCallback((uid: string, emoji: string, label?: string) => {
    const id = `${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setReactionsByUser((prev) => ({ ...prev, [uid]: { id, emoji, label } }));
    window.setTimeout(() => {
      setReactionsByUser((prev) => {
        if (prev[uid]?.id !== id) return prev;
        const next = { ...prev };
        delete next[uid];
        return next;
      });
    }, 2600);
  }, []);

  // Odayı yükle (online)
  const loadOnlineRoom = useCallback(async () => {
    if (isPractice || !user) return;
    setLoading(true);
    setFatalError(null);
    try {
      if (roomCode) {
        const joined = await joinUnoRoom({ roomCode });
        navigate(`/games/uno/${joined.id}`, { replace: true });
        return;
      }
      if (!roomId) {
        setFatalError('Geçersiz UNO oda bağlantısı.');
        return;
      }

      let r = await fetchUnoRoom(roomId);
      if (!r) {
        try {
          r = await joinUnoRoom({ roomId });
        } catch (joinErr) {
          setFatalError(formatUnoErrorMessage(joinErr));
          return;
        }
      }

      const [pl, hand] = await Promise.all([
        fetchUnoRoomPlayers(r.id),
        fetchMyUnoHand(r.id, user.id),
      ]);
      setRoom(r);
      setPlayers(pl);
      setMyHand(hand);
      if (r.top_discard_card) {
        setRecentDiscards([r.top_discard_card]);
      }
    } catch (err) {
      setFatalError(formatUnoErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isPractice, user, roomId, roomCode, navigate]);

  useEffect(() => {
    void loadOnlineRoom();
  }, [loadOnlineRoom]);

  // Realtime abonelik + Heartbeat + Canlı Emoji Yayını
  useEffect(() => {
    if (isPractice || !roomId || !user || roomCode) return;

    const refreshAllFromServer = () => {
      void Promise.all([
        fetchUnoRoom(roomId),
        fetchUnoRoomPlayers(roomId),
        fetchMyUnoHand(roomId, user.id),
      ])
        .then(([r, pl, hand]) => {
          if (r) setRoom(r);
          setPlayers(pl);
          if (hand) setMyHand(hand);
        })
        .catch(() => {});
    };

    const sub = subscribeToUnoRoom(roomId, user.id, {
      onConnectionStatus: (isConn) => {
        setConnected(isConn);
        if (isConn) refreshAllFromServer();
      },
      onReaction: (rx) => {
        if (rx.senderId !== user.id) {
          unoSound.playReaction();
          flashUserReaction(rx.senderId, rx.emoji, rx.label);
        }
      },
      onRoomUpdated: (updated) => {
        setRoom((prev) => {
          if (prev && updated.version !== prev.version) {
            if (updated.top_discard_card && updated.top_discard_card.id !== prev.top_discard_card?.id) {
              setDiscardAnimKey((k) => k + 1);
              setRecentDiscards((old) => {
                const filtered = old.filter((c) => c.id !== updated.top_discard_card!.id);
                return [...filtered.slice(-2), updated.top_discard_card!];
              });
            }
            const t = updated.last_action_json?.type;
            if (updated.last_action_json?.card?.kind === 'reverse') {
              unoSound.playReverse();
            } else if (
              t === 'play_draw2' ||
              t === 'uno_caught' ||
              t === 'wild4_accepted' ||
              t === 'wild4_challenge_lost'
            ) {
              unoSound.playPenalty();
            } else if (t === 'uno_called') {
              unoSound.playUnoShout();
            } else if (t === 'play_wild4' || t === 'play_card') {
              unoSound.playCardSnap();
            } else if (t === 'draw_pass' || t === 'draw_playable') {
              unoSound.playDraw();
            }
            if (
              (prev.status !== 'round_over' && updated.status === 'round_over') ||
              (prev.status !== 'finished' && updated.status === 'finished')
            ) {
              unoSound.playRoundWin(
                updated.round_winner_id === user.id || updated.winner_id === user.id
              );
            }
          }
          return updated;
        });
        void fetchUnoRoomPlayers(roomId).then(setPlayers).catch(() => {});
        void fetchMyUnoHand(roomId, user.id).then((h) => {
          if (h) setMyHand(h);
        });
      },
      onPlayersChanged: () => {
        void fetchUnoRoomPlayers(roomId).then(setPlayers).catch(() => {});
      },
      onMyHandUpdated: (hand) => {
        setMyHand(hand);
      },
    });

    subRef.current = sub;

    const pulse = () => {
      void sendUnoHeartbeat(roomId)
        .then((srvMs) => {
          serverOffsetMsRef.current = srvMs - Date.now();
        })
        .catch(() => {});
    };
    pulse();
    const hbTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') pulse();
    }, 10_000);

    const onOnline = () => {
      setConnected(true);
      pulse();
      refreshAllFromServer();
      showToast('Bağlantı yenilendi — güncel masa yüklendi.', 2200);
    };
    const onOffline = () => setConnected(false);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        pulse();
        refreshAllFromServer();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(hbTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVis);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, roomId, roomCode, user, showToast, flashUserReaction]);

  // Sunucu saatli 45 sn sıra geri sayımı
  useEffect(() => {
    if (isPractice || !room || room.status !== 'playing') return;

    const tick = () => {
      const estNow = Date.now() + serverOffsetMsRef.current;
      if (room.turn_deadline_at) {
        const left = Math.max(0, Math.ceil((Date.parse(room.turn_deadline_at) - estNow) / 1000));
        setTurnSecLeft(left);
        if (left <= 0 && !timeoutCheckRef.current) {
          timeoutCheckRef.current = true;
          void claimUnoTimeoutServer(room.id)
            .then((res) => {
              serverOffsetMsRef.current = res.serverTimeMs - Date.now();
              setRoom(res.room);
            })
            .catch(() => {})
            .finally(() => {
              window.setTimeout(() => {
                timeoutCheckRef.current = false;
              }, 2200);
            });
        }
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [isPractice, room]);

  // Arkadaş arama (bekleme odası daveti)
  useEffect(() => {
    if (!inviteModalOpen || !user) return;
    const q = inviteQuery.trim();
    if (!q) {
      setInviteResults([]);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (!cancelled) setInviteResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {
          if (!cancelled) setInviteResults([]);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [inviteModalOpen, inviteQuery, user]);

  // =========================================================================
  // 4 KİŞİLİK ANTRENMAN BOT MOTORU (Mert · Deniz · Selin)
  // =========================================================================
  useEffect(() => {
    if (!isPractice || practice.phase === 'finished') return;
    const activeSeatId = PRACTICE_ORDER[practice.turnIndex];
    if (activeSeatId === 'me') return;

    const timer = window.setTimeout(() => {
      const myName = profile?.display_name || 'Sen';
      setPractice((prev) => {
        if (prev.phase === 'finished') return prev;
        const actorIdx = prev.turnIndex;
        const actorId = PRACTICE_ORDER[actorIdx];
        if (actorId === 'me') return prev;

        const drawState = { draw: [...prev.drawPile], discard: [...prev.discardPile] };
        const drawCards = (target: UnoCard[], count: number): UnoCard[] => {
          const drawn: UnoCard[] = [];
          for (let i = 0; i < count; i += 1) {
            const rep = replenishDrawPile(drawState.draw, drawState.discard);
            drawState.draw = rep.drawPile;
            drawState.discard = rep.discardPile;
            const c = drawState.draw.pop();
            if (c) {
              target.push(c);
              drawn.push(c);
            }
          }
          return drawn;
        };

        const cloneHands = (): Record<PracticeSeatId, UnoCard[]> => ({
          me: [...prev.hands.me],
          bot_left: [...prev.hands.bot_left],
          bot_top: [...prev.hands.bot_top],
          bot_right: [...prev.hands.bot_right],
        });

        const sumOtherHands = (hands: Record<PracticeSeatId, UnoCard[]>, winnerIdx: number): number => {
          let sum = 0;
          PRACTICE_ORDER.forEach((id, i) => {
            if (i !== winnerIdx) sum += computeUnoHandPoints(hands[id]);
          });
          return sum;
        };

        // 1) Bot +4 İtiraz Kararı
        if (prev.phase === 'wild4_challenge' && prev.pendingWild4) {
          const pw = prev.pendingWild4;
          const hands = cloneHands();
          const playedById = PRACTICE_ORDER[pw.playedByIndex];
          const targetId = PRACTICE_ORDER[pw.targetIndex];
          const botChallenges = Math.random() < 0.34;

          if (!botChallenges) {
            drawCards(hands[targetId], 4);
            unoSound.playPenalty();
            if (pw.finishesRound) {
              const pts = sumOtherHands(hands, pw.playedByIndex);
              unoSound.playRoundWin(pw.playedByIndex === 0);
              return {
                ...prev,
                drawPile: drawState.draw,
                discardPile: drawState.discard,
                hands,
                scores: { ...prev.scores, [playedById]: prev.scores[playedById] + pts },
                phase: 'finished',
                pendingWild4: null,
                winnerIndex: pw.playedByIndex,
                roundPoints: pts,
                summary: `${practiceSeatName(pw.targetIndex, myName)} +4 kabul etti — ${practiceSeatName(pw.playedByIndex, myName)} turu kazandı (+${pts}p)!`,
              };
            }
            const nextTurn = getNextTurnIndex(4, pw.targetIndex, prev.direction, 1);
            return {
              ...prev,
              drawPile: drawState.draw,
              discardPile: drawState.discard,
              hands,
              turnIndex: nextTurn,
              phase: 'play',
              pendingWild4: null,
              summary: `${practiceSeatName(pw.targetIndex, myName)} +4 çekti!`,
            };
          }

          if (pw.wasIllegal) {
            drawCards(hands[playedById], 4);
            unoSound.playPenalty();
            return {
              ...prev,
              drawPile: drawState.draw,
              discardPile: drawState.discard,
              hands,
              turnIndex: pw.targetIndex,
              phase: 'play',
              pendingWild4: null,
              summary: `${practiceSeatName(pw.targetIndex, myName)} itirazı KAZANDI! ${practiceSeatName(pw.playedByIndex, myName)} +4 çekti!`,
            };
          } else {
            drawCards(hands[targetId], 6);
            unoSound.playPenalty();
            if (pw.finishesRound) {
              const pts = sumOtherHands(hands, pw.playedByIndex);
              unoSound.playRoundWin(pw.playedByIndex === 0);
              return {
                ...prev,
                drawPile: drawState.draw,
                discardPile: drawState.discard,
                hands,
                scores: { ...prev.scores, [playedById]: prev.scores[playedById] + pts },
                phase: 'finished',
                pendingWild4: null,
                winnerIndex: pw.playedByIndex,
                roundPoints: pts,
                summary: `${practiceSeatName(pw.targetIndex, myName)} itirazda yanıldı (+6) — ${practiceSeatName(pw.playedByIndex, myName)} kazandı (+${pts}p)!`,
              };
            }
            const nextTurn = getNextTurnIndex(4, pw.targetIndex, prev.direction, 1);
            return {
              ...prev,
              drawPile: drawState.draw,
              discardPile: drawState.discard,
              hands,
              turnIndex: nextTurn,
              phase: 'play',
              pendingWild4: null,
              summary: `${practiceSeatName(pw.targetIndex, myName)} itirazda yanıldı ve +6 kart çekti!`,
            };
          }
        }

        // 2) Bot Normal Hamlesi
        const hands = cloneHands();
        const myHandArr = hands[actorId];
        const top = drawState.discard[drawState.discard.length - 1];
        const pick = chooseBotCard(myHandArr, top, prev.activeColor);
        const actorName = practiceSeatName(actorIdx, myName);
        const actorSlot = practiceIdxToSlot(actorIdx);

        if (!pick) {
          const [drawn] = drawCards(myHandArr, 1);
          unoSound.playDraw();
          if (drawn && isUnoCardPlayable(drawn, top, prev.activeColor)) {
            myHandArr.pop();
            drawState.discard.push(drawn);
            setDiscardOrigin(actorSlot);
            setDiscardAnimKey((k) => k + 1);
            const nextCol: UnoColor =
              drawn.color === 'wild'
                ? (UNO_COLORS_ORDER[Math.floor(Math.random() * 4)] as UnoColor)
                : drawn.color;
            const nextDir: 1 | -1 =
              drawn.kind === 'reverse' ? (prev.direction === 1 ? -1 : 1) : prev.direction;

            if (drawn.kind === 'wild4') {
              unoSound.playAction();
              const targetIdx = getNextTurnIndex(4, actorIdx, nextDir, 1);
              return {
                ...prev,
                drawPile: drawState.draw,
                discardPile: drawState.discard,
                hands,
                turnIndex: targetIdx,
                phase: 'wild4_challenge',
                activeColor: nextCol,
                direction: nextDir,
                unoVulnerableIndex: null,
                lastActorSlot: actorSlot,
                pendingWild4: {
                  playedByIndex: actorIdx,
                  targetIndex: targetIdx,
                  previousColor: prev.activeColor,
                  chosenColor: nextCol,
                  wasIllegal: false,
                  finishesRound: myHandArr.length === 0,
                },
                summary: `${actorName} çektiği +4 kartını oynadı (${formatUnoColorName(nextCol)})!`,
              };
            }

            let steps = 1;
            if (drawn.kind === 'skip') {
              steps = 2;
              unoSound.playAction();
            } else if (drawn.kind === 'reverse') {
              unoSound.playReverse();
            } else if (drawn.kind === 'draw2') {
              const victimIdx = getNextTurnIndex(4, actorIdx, nextDir, 1);
              drawCards(hands[PRACTICE_ORDER[victimIdx]], 2);
              steps = 2;
              unoSound.playPenalty();
            } else {
              unoSound.playCardSnap();
            }

            const nextTurn = getNextTurnIndex(4, actorIdx, nextDir, steps);
            return {
              ...prev,
              drawPile: drawState.draw,
              discardPile: drawState.discard,
              hands,
              calledUno: { ...prev.calledUno, [actorId]: false },
              turnIndex: nextTurn,
              phase: 'play',
              activeColor: nextCol,
              direction: nextDir,
              unoVulnerableIndex: null,
              lastActorSlot: actorSlot,
              summary: `${actorName} kart çekip ${formatUnoCardName(drawn)} oynadı.`,
            };
          }

          const nextTurn = getNextTurnIndex(4, actorIdx, prev.direction, 1);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            calledUno: { ...prev.calledUno, [actorId]: false },
            turnIndex: nextTurn,
            phase: 'play',
            unoVulnerableIndex: null,
            summary: `${actorName} 1 kart çekti.`,
          };
        }

        const card = myHandArr.splice(pick.index, 1)[0];
        const illegalW4 =
          card.kind === 'wild4' && isWild4PlayIllegal(myHandArr, card.id, prev.activeColor);
        drawState.discard.push(card);
        setDiscardOrigin(actorSlot);
        setDiscardAnimKey((k) => k + 1);

        const nextDir: 1 | -1 =
          card.kind === 'reverse' ? (prev.direction === 1 ? -1 : 1) : prev.direction;
        const forgotUno = myHandArr.length === 1 && Math.random() < 0.3;
        const nextCalled = {
          ...prev.calledUno,
          [actorId]: myHandArr.length === 1 && !forgotUno,
        };
        const nextVuln = forgotUno ? actorIdx : null;
        if (myHandArr.length === 1 && !forgotUno) {
          unoSound.playUnoShout();
          flashUserReaction(actorId, '💥', 'UNO!');
        }

        if (card.kind === 'wild4') {
          unoSound.playAction();
          const targetIdx = getNextTurnIndex(4, actorIdx, nextDir, 1);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            calledUno: nextCalled,
            turnIndex: targetIdx,
            phase: 'wild4_challenge',
            activeColor: pick.chosenColor,
            direction: nextDir,
            unoVulnerableIndex: nextVuln,
            lastActorSlot: actorSlot,
            pendingWild4: {
              playedByIndex: actorIdx,
              targetIndex: targetIdx,
              previousColor: prev.activeColor,
              chosenColor: pick.chosenColor,
              wasIllegal: illegalW4,
              finishesRound: myHandArr.length === 0,
            },
            summary: `${actorName} +4 oynadı · Renk: ${formatUnoColorName(pick.chosenColor)}`,
          };
        }

        let steps = 1;
        if (card.kind === 'draw2') {
          const victimIdx = getNextTurnIndex(4, actorIdx, nextDir, 1);
          drawCards(hands[PRACTICE_ORDER[victimIdx]], 2);
          steps = 2;
          unoSound.playPenalty();
        } else if (card.kind === 'skip') {
          steps = 2;
          unoSound.playAction();
        } else if (card.kind === 'reverse') {
          unoSound.playReverse();
        } else {
          unoSound.playCardSnap();
        }

        if (myHandArr.length === 0) {
          const pts = sumOtherHands(hands, actorIdx);
          unoSound.playRoundWin(false);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            scores: { ...prev.scores, [actorId]: prev.scores[actorId] + pts },
            calledUno: nextCalled,
            phase: 'finished',
            activeColor: pick.chosenColor,
            direction: nextDir,
            winnerIndex: actorIdx,
            roundPoints: pts,
            lastActorSlot: actorSlot,
            summary: `${actorName} son kartını oynayarak turu kazandı (+${pts}p)!`,
          };
        }

        const nextTurn = getNextTurnIndex(4, actorIdx, nextDir, steps);
        return {
          ...prev,
          drawPile: drawState.draw,
          discardPile: drawState.discard,
          hands,
          calledUno: nextCalled,
          turnIndex: nextTurn,
          phase: 'play',
          activeColor: pick.chosenColor,
          direction: nextDir,
          unoVulnerableIndex: nextVuln,
          lastActorSlot: actorSlot,
          summary: `${actorName}: ${formatUnoCardName(card)}${
            card.color === 'wild' ? ` (${formatUnoColorName(pick.chosenColor)})` : ''
          }`,
        };
      });
    }, 920);

    return () => window.clearTimeout(timer);
  }, [isPractice, practice.phase, practice.turnIndex, profile?.display_name, flashUserReaction]);

  // =========================================================================
  // TÜRETİLMİŞ DURUMLAR
  // =========================================================================
  const sortedMyCards = useMemo(() => {
    const raw = isPractice ? practice.hands.me : myHand?.cards || [];
    return sortByValue ? sortUnoHandByValue(raw) : sortUnoHand(raw);
  }, [isPractice, practice.hands.me, myHand?.cards, sortByValue]);

  const topDiscard = isPractice
    ? practice.discardPile[practice.discardPile.length - 1] || null
    : room?.top_discard_card || null;

  const underDiscardCards = useMemo(() => {
    if (isPractice) {
      return practice.discardPile.slice(-3, -1);
    }
    return recentDiscards.slice(-3, -1);
  }, [isPractice, practice.discardPile, recentDiscards]);

  const activeColor: UnoColor | null = isPractice
    ? practice.activeColor
    : room?.active_color || null;

  const activeTurnPhase = isPractice ? practice.phase : room?.turn_phase || 'play';
  const activeDirection: 1 | -1 = isPractice ? practice.direction : room?.direction || 1;
  const drawnCardId = isPractice ? practice.drawnCardId : myHand?.drawn_card_id || null;

  const isMyTurn = isPractice
    ? practice.phase !== 'finished' && practice.turnIndex === 0
    : Boolean(room && room.status === 'playing' && room.current_turn_user_id === user?.id);

  const canPlayAnyNow =
    isMyTurn && (activeTurnPhase === 'play' || activeTurnPhase === 'drawn_playable') && !actionBusy;

  const canPlayCardNow = useCallback(
    (card: UnoCard) => {
      if (!canPlayAnyNow) return false;
      if (activeTurnPhase === 'drawn_playable' && drawnCardId && card.id !== drawnCardId) {
        return false;
      }
      return isUnoCardPlayable(card, topDiscard, activeColor);
    },
    [canPlayAnyNow, activeTurnPhase, drawnCardId, topDiscard, activeColor]
  );

  const hasAnyPlayableInHand = useMemo(
    () => sortedMyCards.some((c) => canPlayCardNow(c)),
    [sortedMyCards, canPlayCardNow]
  );

  // =========================================================================
  // OYUNCU AKSİYONLARI
  // =========================================================================
  const executePlayCard = async (card: UnoCard, chosenColor: UnoColor | null) => {
    if (actionLockRef.current || actionBusy) return;

    if (isPractice) {
      actionLockRef.current = true;
      setActionBusy(true);
      setPendingWildCard(null);
      setDiscardOrigin('bottom');
      setDiscardAnimKey((k) => k + 1);

      const willCallUno = armedUno || practice.calledUno.me;
      setArmedUno(false);

      setPractice((prev) => {
        const hands: Record<PracticeSeatId, UnoCard[]> = {
          me: [...prev.hands.me],
          bot_left: [...prev.hands.bot_left],
          bot_top: [...prev.hands.bot_top],
          bot_right: [...prev.hands.bot_right],
        };
        const idx = hands.me.findIndex((c) => c.id === card.id);
        if (idx < 0) return prev;
        hands.me.splice(idx, 1);

        const illegalW4 =
          card.kind === 'wild4' && isWild4PlayIllegal(hands.me, card.id, prev.activeColor);
        const drawState = { draw: [...prev.drawPile], discard: [...prev.discardPile, card] };
        const nextColor: UnoColor =
          card.color === 'wild' ? chosenColor || 'green' : card.color;
        const nextDir: 1 | -1 =
          card.kind === 'reverse' ? (prev.direction === 1 ? -1 : 1) : prev.direction;

        const nextVuln = hands.me.length === 1 && !willCallUno ? 0 : null;
        if (hands.me.length === 1 && willCallUno) {
          unoSound.playUnoShout();
          flashUserReaction('me', '💥', 'UNO!');
        }

        if (card.kind === 'wild4') {
          unoSound.playAction();
          const targetIdx = getNextTurnIndex(4, 0, nextDir, 1);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            calledUno: { ...prev.calledUno, me: hands.me.length === 1 && willCallUno },
            turnIndex: targetIdx,
            phase: 'wild4_challenge',
            activeColor: nextColor,
            direction: nextDir,
            drawnCardId: null,
            unoVulnerableIndex: nextVuln,
            lastActorSlot: 'bottom',
            pendingWild4: {
              playedByIndex: 0,
              targetIndex: targetIdx,
              previousColor: prev.activeColor,
              chosenColor: nextColor,
              wasIllegal: illegalW4,
              finishesRound: hands.me.length === 0,
            },
            summary: `+4 oynadın (${formatUnoColorName(nextColor)})!`,
          };
        }

        let steps = 1;
        if (card.kind === 'draw2') {
          const victimIdx = getNextTurnIndex(4, 0, nextDir, 1);
          const victimId = PRACTICE_ORDER[victimIdx];
          for (let i = 0; i < 2; i += 1) {
            const rep = replenishDrawPile(drawState.draw, drawState.discard);
            drawState.draw = rep.drawPile;
            drawState.discard = rep.discardPile;
            const c = drawState.draw.pop();
            if (c) hands[victimId].push(c);
          }
          steps = 2;
          unoSound.playPenalty();
        } else if (card.kind === 'skip') {
          steps = 2;
          unoSound.playAction();
        } else if (card.kind === 'reverse') {
          unoSound.playReverse();
        } else {
          unoSound.playCardSnap();
        }

        if (hands.me.length === 0) {
          const pts =
            computeUnoHandPoints(hands.bot_left) +
            computeUnoHandPoints(hands.bot_top) +
            computeUnoHandPoints(hands.bot_right);
          unoSound.playRoundWin(true);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            scores: { ...prev.scores, me: prev.scores.me + pts },
            phase: 'finished',
            activeColor: nextColor,
            direction: nextDir,
            drawnCardId: null,
            winnerIndex: 0,
            roundPoints: pts,
            lastActorSlot: 'bottom',
            summary: `Tebrikler! Turu kazandın (+${pts} puan)!`,
          };
        }

        const nextTurn = getNextTurnIndex(4, 0, nextDir, steps);
        return {
          ...prev,
          drawPile: drawState.draw,
          discardPile: drawState.discard,
          hands,
          calledUno: { ...prev.calledUno, me: hands.me.length === 1 && willCallUno },
          turnIndex: nextTurn,
          phase: 'play',
          activeColor: nextColor,
          direction: nextDir,
          drawnCardId: null,
          unoVulnerableIndex: nextVuln,
          lastActorSlot: 'bottom',
          summary: `${formatUnoCardName(card)} oynadın.`,
        };
      });

      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 180);
      return;
    }

    if (!room || !user) return;
    actionLockRef.current = true;
    setActionBusy(true);
    setPendingWildCard(null);
    const shouldCallUno = armedUno;
    setArmedUno(false);

    try {
      const res = await playUnoCardServer({
        roomId: room.id,
        cardId: card.id,
        chosenColor,
        callUno: shouldCallUno,
        expectedVersion: room.version,
        clientActionId: createUnoActionId(),
      });
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      setDiscardOrigin('bottom');
      setDiscardAnimKey((k) => k + 1);
      setRoom(res.room);
      if (card.kind === 'reverse') unoSound.playReverse();
      else unoSound.playCardSnap();
      const [pl, hand] = await Promise.all([
        fetchUnoRoomPlayers(room.id),
        fetchMyUnoHand(room.id, user.id),
      ]);
      setPlayers(pl);
      if (hand) setMyHand(hand);
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 3200);
      if (String(err).includes('VERSION_CONFLICT')) {
        void loadOnlineRoom();
      }
    } finally {
      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 190);
    }
  };

  // Tek dokunuşla anında oynama (UNO Wonder akışı!)
  const tryPlayCardImmediate = (card: UnoCard) => {
    if (!isMyTurn) {
      showToast('Şu an hamle sırası sende değil.', 1600);
      return;
    }
    if (activeTurnPhase === 'wild4_challenge') {
      showToast('Önce bekleyen +4 itiraz kararını ver.', 2000);
      return;
    }
    if (!canPlayCardNow(card)) {
      setRejectedCardId(card.id);
      window.setTimeout(() => setRejectedCardId((id) => (id === card.id ? null : id)), 340);
      showToast(explainUnplayableCard(card, topDiscard, activeColor, drawnCardId), 2800);
      return;
    }
    if (card.kind === 'wild' || card.kind === 'wild4') {
      setPendingWildCard(card);
      return;
    }
    void executePlayCard(card, null);
  };

  // Yukarı sürükle-at etkileşimi
  const handleCardPointerDown = (card: UnoCard, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canPlayCardNow(card)) return;
    setDragCard({
      card,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      dragging: false,
    });
  };

  const handleArenaPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragCard) return;
    const dx = e.clientX - dragCard.startX;
    const dy = e.clientY - dragCard.startY;
    if (Math.hypot(dx, dy) > 12 || dragCard.dragging) {
      setDragCard((prev) => (prev ? { ...prev, dx, dy, dragging: true } : null));
    }
  };

  const handleArenaPointerUp = () => {
    if (!dragCard) return;
    const { card, dy, dragging } = dragCard;
    setDragCard(null);
    if (!dragging) return;

    suppressClickCardRef.current = card.id;
    window.setTimeout(() => {
      if (suppressClickCardRef.current === card.id) suppressClickCardRef.current = null;
    }, 90);

    if (dy < -42) {
      tryPlayCardImmediate(card);
    }
  };

  const handleDrawCard = async () => {
    if (actionLockRef.current || actionBusy || !isMyTurn || activeTurnPhase !== 'play') return;

    if (isPractice) {
      actionLockRef.current = true;
      setActionBusy(true);
      unoSound.playDraw();
      setPractice((prev) => {
        const rep = replenishDrawPile(prev.drawPile, prev.discardPile);
        const draw = [...rep.drawPile];
        const discard = [...rep.discardPile];
        const card = draw.pop();
        if (!card) {
          return {
            ...prev,
            turnIndex: getNextTurnIndex(4, 0, prev.direction, 1),
            summary: 'Çekilecek kart kalmadı, sıra geçti.',
          };
        }
        const nextMeHand = [...prev.hands.me, card];
        const top = discard[discard.length - 1];
        const playable = isUnoCardPlayable(card, top, prev.activeColor);
        if (playable) {
          showToast(`${formatUnoCardName(card)} çektin! Oynayabilir veya Pas geçebilirsin.`, 2600);
          return {
            ...prev,
            drawPile: draw,
            discardPile: discard,
            hands: { ...prev.hands, me: nextMeHand },
            calledUno: { ...prev.calledUno, me: false },
            phase: 'drawn_playable',
            drawnCardId: card.id,
            unoVulnerableIndex: null,
            summary: `${formatUnoCardName(card)} çektin — oyna veya Pas geç.`,
          };
        }
        return {
          ...prev,
          drawPile: draw,
          discardPile: discard,
          hands: { ...prev.hands, me: nextMeHand },
          calledUno: { ...prev.calledUno, me: false },
          turnIndex: getNextTurnIndex(4, 0, prev.direction, 1),
          phase: 'play',
          drawnCardId: null,
          unoVulnerableIndex: null,
          summary: `${formatUnoCardName(card)} çektin — sıra geçti.`,
        };
      });
      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 200);
      return;
    }

    if (!room || !user) return;
    actionLockRef.current = true;
    setActionBusy(true);
    try {
      const res = await drawUnoCardServer({
        roomId: room.id,
        expectedVersion: room.version,
        clientActionId: createUnoActionId(),
      });
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      unoSound.playDraw();
      setRoom(res.room);
      const [pl, hand] = await Promise.all([
        fetchUnoRoomPlayers(room.id),
        fetchMyUnoHand(room.id, user.id),
      ]);
      setPlayers(pl);
      if (hand) setMyHand(hand);
      if (res.playable && res.drawnCard) {
        showToast(`${formatUnoCardName(res.drawnCard)} çektin! Oyna veya Pas geç.`, 2800);
      } else {
        showToast('1 kart çekildi — sıra geçti.', 2000);
      }
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 3000);
    } finally {
      window.setTimeout(() => {
        setActionBusy(false);
        actionLockRef.current = false;
      }, 200);
    }
  };

  const handlePassAfterDraw = async () => {
    if (actionLockRef.current || actionBusy || !isMyTurn || activeTurnPhase !== 'drawn_playable') {
      return;
    }

    if (isPractice) {
      setPractice((prev) => ({
        ...prev,
        turnIndex: getNextTurnIndex(4, 0, prev.direction, 1),
        phase: 'play',
        drawnCardId: null,
        summary: 'Kartı elinde tuttun, sıra geçti.',
      }));
      return;
    }

    if (!room || !user) return;
    actionLockRef.current = true;
    setActionBusy(true);
    try {
      const res = await passUnoAfterDrawServer({
        roomId: room.id,
        expectedVersion: room.version,
        clientActionId: createUnoActionId(),
      });
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      setRoom(res.room);
      const hand = await fetchMyUnoHand(room.id, user.id);
      if (hand) setMyHand(hand);
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 3000);
    } finally {
      setActionBusy(false);
      actionLockRef.current = false;
    }
  };

  const handleResolveWild4 = async (action: 'accept' | 'challenge') => {
    if (actionLockRef.current || actionBusy || activeTurnPhase !== 'wild4_challenge') return;

    if (isPractice) {
      const myName = profile?.display_name || 'Sen';
      setPractice((prev) => {
        if (!prev.pendingWild4) return prev;
        const pw = prev.pendingWild4;
        const drawState = { draw: [...prev.drawPile], discard: [...prev.discardPile] };
        const drawN = (target: UnoCard[], count: number) => {
          for (let i = 0; i < count; i += 1) {
            const rep = replenishDrawPile(drawState.draw, drawState.discard);
            drawState.draw = rep.drawPile;
            drawState.discard = rep.discardPile;
            const c = drawState.draw.pop();
            if (c) target.push(c);
          }
        };
        const hands: Record<PracticeSeatId, UnoCard[]> = {
          me: [...prev.hands.me],
          bot_left: [...prev.hands.bot_left],
          bot_top: [...prev.hands.bot_top],
          bot_right: [...prev.hands.bot_right],
        };
        const playedById = PRACTICE_ORDER[pw.playedByIndex];
        const sumOther = (winnerIdx: number) => {
          let sum = 0;
          PRACTICE_ORDER.forEach((id, i) => {
            if (i !== winnerIdx) sum += computeUnoHandPoints(hands[id]);
          });
          return sum;
        };

        if (action === 'accept') {
          drawN(hands.me, 4);
          unoSound.playPenalty();
          if (pw.finishesRound) {
            const pts = sumOther(pw.playedByIndex);
            unoSound.playRoundWin(false);
            return {
              ...prev,
              drawPile: drawState.draw,
              discardPile: drawState.discard,
              hands,
              scores: { ...prev.scores, [playedById]: prev.scores[playedById] + pts },
              phase: 'finished',
              pendingWild4: null,
              winnerIndex: pw.playedByIndex,
              roundPoints: pts,
              summary: `4 kart çektin — ${practiceSeatName(pw.playedByIndex, myName)} kazandı (+${pts}p).`,
            };
          }
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            turnIndex: getNextTurnIndex(4, 0, prev.direction, 1),
            phase: 'play',
            pendingWild4: null,
            summary: '+4 kabul edildi — 4 kart çektin.',
          };
        }

        if (pw.wasIllegal) {
          drawN(hands[playedById], 4);
          unoSound.playAction();
          showToast('İtiraz BAŞARILI! Rakip yasadışı +4 oynamıştı (+4 kart çekti)!', 2800);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            turnIndex: 0,
            phase: 'play',
            pendingWild4: null,
            summary: 'İtiraz BAŞARILI! Sıra sende.',
          };
        }

        drawN(hands.me, 6);
        unoSound.playPenalty();
        showToast('İtiraz başarısız — hamle yasaldı (+6 kart çektin).', 2800);
        if (pw.finishesRound) {
          const pts = sumOther(pw.playedByIndex);
          unoSound.playRoundWin(false);
          return {
            ...prev,
            drawPile: drawState.draw,
            discardPile: drawState.discard,
            hands,
            scores: { ...prev.scores, [playedById]: prev.scores[playedById] + pts },
            phase: 'finished',
            pendingWild4: null,
            winnerIndex: pw.playedByIndex,
            roundPoints: pts,
            summary: `İtiraz başarısız (+6) — ${practiceSeatName(pw.playedByIndex, myName)} kazandı (+${pts}p).`,
          };
        }
        return {
          ...prev,
          drawPile: drawState.draw,
          discardPile: drawState.discard,
          hands,
          turnIndex: getNextTurnIndex(4, 0, prev.direction, 1),
          phase: 'play',
          pendingWild4: null,
          summary: 'İtiraz başarısız (+6 kart).',
        };
      });
      return;
    }

    if (!room || !user) return;
    actionLockRef.current = true;
    setActionBusy(true);
    try {
      const res = await resolveUnoWild4Server({
        roomId: room.id,
        action,
        expectedVersion: room.version,
        clientActionId: createUnoActionId(),
      });
      serverOffsetMsRef.current = res.serverTimeMs - Date.now();
      setRoom(res.room);
      if (res.challengeSuccess === true) {
        unoSound.playAction();
        showToast('İtiraz BAŞARILI! Rakip 4 kart çekti!', 3200);
      } else if (res.challengeSuccess === false) {
        unoSound.playPenalty();
        showToast('İtiraz başarısız — 6 kart çektin.', 3200);
      } else {
        unoSound.playPenalty();
      }
      const [pl, hand] = await Promise.all([
        fetchUnoRoomPlayers(room.id),
        fetchMyUnoHand(room.id, user.id),
      ]);
      setPlayers(pl);
      if (hand) setMyHand(hand);
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 3000);
    } finally {
      setActionBusy(false);
      actionLockRef.current = false;
    }
  };

  const handleUnoDomePress = async () => {
    // Eğer UNO demeyi unutan rakip varsa yakala!
    if (isVulnerableOpponent) {
      await handleCatchUno();
      return;
    }

    if (isPractice) {
      if (practice.hands.me.length === 2 && practice.turnIndex === 0) {
        setArmedUno((v) => !v);
        unoSound.playUnoShout();
        flashUserReaction('me', '💥', 'UNO!');
        showToast(!armedUno ? 'UNO! hazır — kartını oyna!' : 'UNO iptal edildi.', 1800);
        return;
      }
      if (practice.hands.me.length === 1 && practice.unoVulnerableIndex === 0) {
        unoSound.playUnoShout();
        flashUserReaction('me', '💥', 'UNO!');
        setPractice((p) => ({
          ...p,
          unoVulnerableIndex: null,
          calledUno: { ...p.calledUno, me: true },
          summary: 'UNO! dedin ve güvendesin!',
        }));
        return;
      }
      showToast('UNO butonu elinde 1 veya 2 kart kaldığında aktif olur.', 2000);
      return;
    }

    if (!room) return;
    if (sortedMyCards.length === 2 && isMyTurn) {
      setArmedUno((v) => !v);
      unoSound.playUnoShout();
      if (user) flashUserReaction(user.id, '💥', 'UNO!');
      return;
    }
    if (isVulnerableMe) {
      try {
        const updated = await callUnoServer(room.id);
        unoSound.playUnoShout();
        setRoom(updated);
        if (user) flashUserReaction(user.id, '💥', 'UNO!');
        showToast('UNO! bildirildi!', 2200);
      } catch (err) {
        showToast(formatUnoErrorMessage(err), 2600);
      }
      return;
    }
    showToast('UNO yalnızca elinde 1 veya 2 kart kaldığında söylenir.', 2000);
  };

  const handleCatchUno = async () => {
    if (isPractice) {
      const vulnIdx = practice.unoVulnerableIndex;
      if (vulnIdx === null || vulnIdx === 0) return;
      const vulnId = PRACTICE_ORDER[vulnIdx];
      unoSound.playPenalty();
      setPractice((prev) => {
        const drawState = { draw: [...prev.drawPile], discard: [...prev.discardPile] };
        const targetH = [...prev.hands[vulnId]];
        for (let i = 0; i < 2; i += 1) {
          const rep = replenishDrawPile(drawState.draw, drawState.discard);
          drawState.draw = rep.drawPile;
          drawState.discard = rep.discardPile;
          const c = drawState.draw.pop();
          if (c) targetH.push(c);
        }
        return {
          ...prev,
          drawPile: drawState.draw,
          discardPile: drawState.discard,
          hands: { ...prev.hands, [vulnId]: targetH },
          unoVulnerableIndex: null,
          summary: `${practiceSeatName(vulnIdx, profile?.display_name || 'Sen')} UNO demeyi unuttu! +2 ceza!`,
        };
      });
      showToast('UNO yakalandı! +2 ceza kartı çekti!', 2400);
      return;
    }

    if (!room) return;
    try {
      const res = await catchUnoServer(room.id);
      unoSound.playPenalty();
      setRoom(res.room);
      showToast('UNO yakalandı! Rakip +2 ceza kartı çekti!', 2600);
      void fetchUnoRoomPlayers(room.id).then(setPlayers).catch(() => {});
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 2600);
    }
  };

  const handleSendReaction = (emoji: string, label?: string) => {
    setEmojiOpen(false);
    unoSound.playReaction();
    const myKey = isPractice ? 'me' : user?.id || 'me';
    flashUserReaction(myKey, emoji, label);
    if (!isPractice && user && subRef.current) {
      subRef.current.sendReaction({ senderId: user.id, emoji, label });
    }
  };

  const handleCopyInviteLink = async () => {
    if (!room) return;
    const url = `${window.location.origin}/games/uno/join/${room.room_code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`UNO oda bağlantısı kopyalandı (#${room.room_code})!`, 2400);
    } catch {
      showToast(`Oda Kodu: ${room.room_code}`, 3000);
    }
  };

  const handleInviteFriendToRoom = async (target: ProfileSummary) => {
    if (!room || !user || inviteBusyId) return;
    setInviteBusyId(target.id);
    try {
      await inviteUnoPlayer(room.id, target.id);
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🃏 @${profile?.username || 'reka'} seni çevrim içi UNO odasına (#${room.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'uno_invite',
            roomId: room.id,
            roomCode: room.room_code,
            inviterId: user.id,
            inviterUsername: profile?.username || 'reka',
            targetScore: room.target_score,
          },
        },
      }).catch(() => {});
      showToast(`@${target.username} UNO odasına davet edildi!`);
      void fetchUnoRoomPlayers(room.id).then(setPlayers).catch(() => {});
    } catch (err) {
      showToast(formatUnoErrorMessage(err), 3000);
    } finally {
      setInviteBusyId(null);
    }
  };

  const handleShareFinalResultToDm = async () => {
    if (!room || !user || sharingResult) return;
    const firstOpp = players.find((p) => p.user_id !== user.id);
    if (!firstOpp) return;
    setSharingResult(true);
    try {
      const convId =
        room.conversation_id || (await createOrGetDirectConversation(firstOpp.user_id));
      const winnerPlayer = players.find((p) => p.user_id === room.winner_id);
      const winnerName = winnerPlayer?.profile?.display_name || 'Kazanan';
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🃏 UNO Maç Sonucu · Kazanan: ${winnerName} (${winnerPlayer?.score ?? 0} puan · ${room.round_number} tur)`,
        metadata: {
          reka_game_card: {
            kind: 'uno_result',
            roomId: room.id,
            winnerName,
            winnerScore: winnerPlayer?.score ?? 0,
            roundsPlayed: room.round_number,
          },
        },
      });
      showToast('UNO maç sonucu sohbete paylaşıldı!');
      navigate(`/messages/${convId}`);
    } catch {
      showToast('Maç sonucu paylaşılamadı.');
    } finally {
      setSharingResult(false);
    }
  };

  // =========================================================================
  // HATA / YÜKLENİYOR / İPTAL EKRANLARI
  // =========================================================================
  if (fatalError) {
    return (
      <div className="reka-uno-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>UNO Odası Açılamadı</h2>
          <p>{fatalError}</p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => void loadOnlineRoom()}
            >
              <RefreshCw size={15} />
              <span>Tekrar Dene</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--secondary"
              onClick={() => navigate('/games/uno/practice')}
            >
              <Play size={15} />
              <span>4 Kişilik Antrenman</span>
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

  if (loading || (!isPractice && !room)) {
    return (
      <div className="reka-uno-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-uno-hero-emblem" style={{ margin: '0 auto' }}>
            <span>UNO</span>
          </div>
          <h2>UNO Masası Hazırlanıyor</h2>
          <p>Oda durumu ve gizli elin sunucudan senkronize ediliyor...</p>
          <Loader2 size={22} className="spin" style={{ margin: '0 auto', color: '#5f6d78' }} />
        </div>
      </div>
    );
  }

  if (!isPractice && room && room.status === 'cancelled') {
    return (
      <div className="reka-uno-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>UNO Odası Kapatıldı</h2>
          <p>Bu bekleme odası iptal edildi. Oyun Merkezi’nden yeni bir UNO odası kurabilirsin.</p>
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

  // =========================================================================
  // BEKLEME ODASI (status === 'waiting')
  // =========================================================================
  if (!isPractice && room && room.status === 'waiting') {
    const joinedPlayers = players.filter((p) => p.status === 'joined');
    const invitedPlayers = players.filter((p) => p.status === 'invited');
    const amHost = room.host_id === user?.id;
    const myRow = joinedPlayers.find((p) => p.user_id === user?.id);
    const allGuestsReady = joinedPlayers
      .filter((p) => p.user_id !== room.host_id)
      .every((p) => p.is_ready);
    const canHostStart = amHost && joinedPlayers.length >= 2 && allGuestsReady;
    const nowEst = Date.now() + serverOffsetMsRef.current;

    return (
      <div className="reka-uno-screen">
        <header className="reka-uno-topbar">
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={() => navigate('/games')}
            aria-label="Oyun merkezine dön"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="reka-uno-top-meta">
            <span className="reka-uno-brand-pill">UNO LOBİ</span>
            <span className="reka-uno-round-chip">
              {joinedPlayers.length}/{room.max_players} Oyuncu
            </span>
            <span className="reka-uno-round-chip">
              {room.target_score === 0 ? 'Tek Tur' : '500 Puan'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span className={`reka-bg-conn-pill ${connected ? 'is-live' : 'is-reconnecting'}`}>
              {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span>{connected ? 'Canlı' : 'Bağlanıyor'}</span>
            </span>
            <button
              type="button"
              className="reka-bil-icon-btn"
              onClick={() => setRulesOpen(true)}
              aria-label="UNO nasıl oynanır?"
            >
              <BookOpen size={17} />
            </button>
          </div>
        </header>

        {toast && (
          <div className="reka-uno-toast" role="status">
            {toast}
          </div>
        )}

        <div className="reka-uno-lobby-wrap">
          <div className="reka-uno-lobby-card">
            <div className="reka-bg-lobby-head">
              <div>
                <h2>{room.mode === 'open' ? 'Açık UNO Odası' : 'Özel UNO Odası'}</h2>
                <p style={{ margin: '3px 0 0', fontSize: '0.76rem', color: '#5f6d78' }}>
                  2–{room.max_players} oyuncu · Klasik 108 kart ·{' '}
                  {room.target_score === 0 ? 'Tek Tur' : 'İlk 500 Puan'}
                </p>
              </div>
              <span className="reka-bg-room-code-pill">#{room.room_code}</span>
            </div>

            {joinedPlayers.length < 2 && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: '#d9f1f7',
                  border: '1px solid #b8d6e0',
                  fontSize: '0.77rem',
                  fontWeight: 700,
                  color: '#26343e',
                }}
              >
                Odada henüz tek başınasın. Başlamak için en az 1 arkadaşını davet et veya oda kodunu paylaş.
              </div>
            )}

            <div className="reka-uno-player-list">
              {joinedPlayers.map((p) => {
                const isHost = p.user_id === room.host_id;
                const isOnline = nowEst - Date.parse(p.last_seen_at) <= ONLINE_WINDOW_MS;
                return (
                  <div
                    key={p.user_id}
                    className={`reka-uno-player-row ${p.is_ready || isHost ? 'is-ready' : ''}`}
                  >
                    <RekaAvatar
                      src={p.profile?.avatar_url}
                      displayName={p.profile?.display_name || 'Oyuncu'}
                      username={p.profile?.username || 'reka'}
                      size={38}
                    />
                    <div className="reka-games-match-info">
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span>{p.profile?.display_name || 'Oyuncu'}</span>
                        {isHost && <Crown size={13} color="#5f6d78" />}
                      </strong>
                      <span>
                        @{p.profile?.username || 'oyuncu'} · {isOnline ? 'Bağlı' : 'Bağlantı zayıf'}
                      </span>
                    </div>
                    <span
                      className={`reka-bg-ready-tag ${p.is_ready || isHost ? 'is-yes' : 'is-no'}`}
                    >
                      {isHost ? 'Oda Sahibi' : p.is_ready ? 'Hazır ✓' : 'Bekliyor'}
                    </span>
                  </div>
                );
              })}

              {invitedPlayers.map((p) => (
                <div
                  key={p.user_id}
                  className="reka-uno-player-row"
                  style={{ opacity: 0.72, borderStyle: 'dashed' }}
                >
                  <RekaAvatar
                    src={p.profile?.avatar_url}
                    displayName={p.profile?.display_name || 'Davetli'}
                    username={p.profile?.username || 'reka'}
                    size={36}
                  />
                  <div className="reka-games-match-info">
                    <strong>@{p.profile?.username || 'oyuncu'}</strong>
                    <span>Davet gönderildi · Katılım bekleniyor...</span>
                  </div>
                  <span className="reka-bg-ready-tag is-no">Davetli</span>
                </div>
              ))}
            </div>

            <div className="reka-bg-lobby-actions">
              {amHost ? (
                <button
                  type="button"
                  className="reka-bg-primary-cta"
                  style={{ width: '100%' }}
                  disabled={!canHostStart || actionBusy}
                  onClick={async () => {
                    setActionBusy(true);
                    try {
                      const started = await startUnoGame(room.id);
                      setRoom(started);
                      const [pl, hand] = await Promise.all([
                        fetchUnoRoomPlayers(room.id),
                        fetchMyUnoHand(room.id, user!.id),
                      ]);
                      setPlayers(pl);
                      if (hand) setMyHand(hand);
                    } catch (err) {
                      showToast(formatUnoErrorMessage(err), 3200);
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                >
                  {actionBusy ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
                  <span>
                    {joinedPlayers.length < 2
                      ? 'En Az 2 Oyuncu Gerekli'
                      : !allGuestsReady
                        ? 'Tüm Oyuncuların Hazır Olması Bekleniyor'
                        : `Oyunu Başlat (${joinedPlayers.length} Oyuncu)`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-bg-primary-cta"
                  style={{ width: '100%' }}
                  disabled={actionBusy}
                  onClick={async () => {
                    setActionBusy(true);
                    try {
                      const updated = await setUnoReady(room.id, !myRow?.is_ready);
                      setRoom(updated);
                      void fetchUnoRoomPlayers(room.id).then(setPlayers).catch(() => {});
                    } catch (err) {
                      showToast(formatUnoErrorMessage(err), 3000);
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                >
                  <Check size={16} />
                  <span>{myRow?.is_ready ? 'Hazır Onayını Geri Al' : 'Hazırım'}</span>
                </button>
              )}

              <div className="reka-bg-share-row">
                <button
                  type="button"
                  className="reka-bg-secondary-cta"
                  onClick={() => void handleCopyInviteLink()}
                >
                  <Copy size={14} />
                  <span>Kodu/Linki Kopyala</span>
                </button>
                <button
                  type="button"
                  className="reka-bg-secondary-cta"
                  disabled={joinedPlayers.length + invitedPlayers.length >= room.max_players}
                  onClick={() => setInviteModalOpen(true)}
                >
                  <UserPlus size={14} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => {
                  void leaveUnoRoomServer(room.id)
                    .catch(() => {})
                    .finally(() => navigate('/games'));
                }}
              >
                <LogOut size={15} />
                <span>Odadan Ayrıl</span>
              </button>
            </div>
          </div>
        </div>

        {inviteModalOpen && (
          <div className="reka-bil-modal-backdrop" onClick={() => setInviteModalOpen(false)}>
            <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-bil-modal-head">
                <h3>UNO Odasına Davet Et (#{room.room_code})</h3>
                <button
                  type="button"
                  className="reka-bil-icon-btn"
                  onClick={() => setInviteModalOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>
              <div className="reka-games-search-box">
                <Search size={16} />
                <input
                  type="text"
                  value={inviteQuery}
                  onChange={(e) => setInviteQuery(e.target.value)}
                  placeholder="Arkadaşının kullanıcı adını ara..."
                  autoFocus
                />
              </div>
              <div className="reka-games-invite-results">
                {inviteResults.length === 0 ? (
                  <div className="reka-games-empty">
                    {inviteQuery.trim()
                      ? 'Kullanıcı bulunamadı.'
                      : 'Davet göndermek istediğin kişinin adını yaz.'}
                  </div>
                ) : (
                  inviteResults.map((p) => (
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
                        disabled={inviteBusyId === p.id}
                        onClick={() => void handleInviteFriendToRoom(p)}
                      >
                        {inviteBusyId === p.id ? (
                          <Loader2 size={14} className="spin" />
                        ) : (
                          <Send size={13} />
                        )}
                        <span>Davet Et</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <UnoRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // =========================================================================
  // AKTİF UNO WONDER MASASI (4 KOLTUKLU GÜNEŞLİ TAŞ AVLU ARENASI)
  // =========================================================================
  const myRoomPlayer = !isPractice
    ? players.find((p) => p.user_id === user?.id) || null
    : null;

  const seatedOpponents: Array<{
    slot: SeatSlotName;
    userId: string;
    name: string;
    username: string;
    avatarUrl: string | null;
    botEmoji?: string;
    cardCount: number;
    score: number;
    isActive: boolean;
    isLeft: boolean;
    calledUno: boolean;
    isVulnerable: boolean;
  }> = (() => {
    if (isPractice) {
      const slots: Array<{ slot: SeatSlotName; idx: number; bot: PracticeBotProfile }> = [
        { slot: 'left', idx: 1, bot: PRACTICE_BOTS[0] },
        { slot: 'top', idx: 2, bot: PRACTICE_BOTS[1] },
        { slot: 'right', idx: 3, bot: PRACTICE_BOTS[2] },
      ];
      return slots.map(({ slot, idx, bot }) => ({
        slot,
        userId: bot.id,
        name: bot.name,
        username: bot.username,
        avatarUrl: null,
        botEmoji: bot.emoji,
        cardCount: practice.hands[bot.id].length,
        score: practice.scores[bot.id],
        isActive: practice.phase !== 'finished' && practice.turnIndex === idx,
        isLeft: false,
        calledUno: practice.calledUno[bot.id],
        isVulnerable: practice.unoVulnerableIndex === idx,
      }));
    }

    const activeRing = players.filter((p) => p.status !== 'invited');
    const myIdx = activeRing.findIndex((p) => p.user_id === user?.id);
    const orderedOpps =
      myIdx >= 0
        ? [...activeRing.slice(myIdx + 1), ...activeRing.slice(0, myIdx)]
        : activeRing.filter((p) => p.user_id !== user?.id);

    const slotMap: Record<number, SeatSlotName[]> = {
      1: ['top'],
      2: ['left', 'right'],
      3: ['left', 'top', 'right'],
      4: ['left', 'top-left', 'top-right', 'right'],
      5: ['left', 'top-left', 'top', 'top-right', 'right'],
    };
    const assigned = slotMap[Math.min(Math.max(orderedOpps.length, 1), 5)] || ['top'];

    return orderedOpps.slice(0, 5).map((p, idx) => ({
      slot: assigned[idx] || 'top',
      userId: p.user_id,
      name: p.profile?.display_name || 'Oyuncu',
      username: p.profile?.username || 'oyuncu',
      avatarUrl: p.profile?.avatar_url || null,
      cardCount: p.card_count,
      score: p.score,
      isActive: room?.status === 'playing' && room.current_turn_user_id === p.user_id,
      isLeft: p.status === 'left',
      calledUno: p.called_uno,
      isVulnerable: Boolean(room && room.uno_vulnerable_user_id === p.user_id),
    }));
  })();

  const drawPileCount = isPractice ? practice.drawPile.length : room?.draw_pile_count ?? 0;
  const myScore = isPractice ? practice.scores.me : myRoomPlayer?.score ?? 0;

  const isVulnerableMe = isPractice
    ? practice.unoVulnerableIndex === 0
    : Boolean(room && user && room.uno_vulnerable_user_id === user.id);
  const isVulnerableOpponent = isPractice
    ? practice.unoVulnerableIndex !== null && practice.unoVulnerableIndex !== 0
    : Boolean(room && user && room.uno_vulnerable_user_id && room.uno_vulnerable_user_id !== user.id);

  const unoUrgent =
    (isMyTurn && sortedMyCards.length === 2 && activeTurnPhase !== 'wild4_challenge') ||
    isVulnerableMe ||
    isVulnerableOpponent;

  const isRoundOver = !isPractice && room?.status === 'round_over';
  const isGameFinished = isPractice ? practice.phase === 'finished' : room?.status === 'finished';

  const rankedPlayers = isPractice
    ? PRACTICE_ORDER.map((id, idx) => ({
        id,
        name: practiceSeatName(idx, profile?.display_name || 'Sen'),
        score: practice.scores[id],
      })).sort((a, b) => b.score - a.score)
    : [...players]
        .filter((p) => p.status !== 'invited')
        .map((p) => ({
          id: p.user_id,
          name: p.profile?.display_name || `@${p.profile?.username || 'oyuncu'}`,
          score: p.score,
        }))
        .sort((a, b) => b.score - a.score);

  const myDisplayName = profile?.display_name || 'Sen';
  const myAvatarUrl = profile ? resolveAvatarUrl(profile) : null;
  const myReaction = reactionsByUser[isPractice ? 'me' : user?.id || 'me'];

  const timerRatio = isPractice ? 1 : Math.max(0, Math.min(1, turnSecLeft / TURN_TOTAL_SEC));
  const isLowTime = !isPractice && turnSecLeft <= 10;
  const activeColorMeta = getUnoColorIndicator(activeColor);

  // Elimizdeki kartların 2 kademeli / kavisli yelpaze hesabı (görseldeki gibi dinamik!)
  const myHandRows = useMemo(() => {
    if (sortedMyCards.length <= 7) {
      return [sortedMyCards];
    }
    const splitAt = Math.ceil(sortedMyCards.length / 2);
    return [sortedMyCards.slice(0, splitAt), sortedMyCards.slice(splitAt)];
  }, [sortedMyCards]);

  const myRingR = 44;
  const myRingCirc = 2 * Math.PI * myRingR;
  const myRingDash = myRingCirc * (1 - timerRatio);

  return (
    <div
      className="reka-unow-viewport"
      onPointerMove={handleArenaPointerMove}
      onPointerUp={handleArenaPointerUp}
      onPointerCancel={() => setDragCard(null)}
    >
      {/* Geniş ekranlarda görseldeki gibi yumuşak bulanık kenar ambiyansı + ortada dikey UNO Wonder arenası */}
      <div className="reka-unow-stage">
        <UnoTempleBackdropSvg />

        {/* Bağlantı Koptu Yüzen Uyarı */}
        {!isPractice && !connected && (
          <div className="reka-unow-conn-banner">
            <WifiOff size={13} />
            <span>Yeniden bağlanılıyor...</span>
          </div>
        )}

        {/* Sağ Üst: Parlak Mavi Ayarlar / Menü Dişli Butonu (Görseldeki ⚙ ikonu) */}
        <button
          type="button"
          className="reka-unow-gear-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="UNO menü ve ayarlar"
        >
          <Settings size={21} strokeWidth={2.4} />
        </button>

        {/* Sol Üst: İnce Aktif Renk + Tur Hapı (Erişilebilirlik için net renk + sembol) */}
        <div
          className="reka-unow-color-chip"
          style={{
            background: activeColorMeta.hex,
            color: activeColor === 'yellow' ? '#1d252c' : '#ffffff',
          }}
          title={`Aktif renk: ${activeColorMeta.label}`}
        >
          <span aria-hidden="true">{activeColorMeta.symbol}</span>
          <span>{activeColorMeta.label}</span>
        </div>

        {/* Yüzen Kısa Bildirim */}
        {toast && (
          <div className="reka-unow-toast" role="status">
            {toast}
          </div>
        )}

        {/* ================= RAKİP KOLTUKLARI (ÜST, SOL, SAĞ) ================= */}
        {seatedOpponents.map((opp) => (
          <UnoWonderSeat
            key={opp.userId}
            slot={opp.slot}
            name={opp.name}
            username={opp.username}
            avatarUrl={opp.avatarUrl}
            botEmoji={opp.botEmoji}
            cardCount={opp.cardCount}
            isActive={opp.isActive}
            isLeft={opp.isLeft}
            calledUno={opp.calledUno}
            isVulnerable={opp.isVulnerable}
            timerRatio={timerRatio}
            isLowTime={isLowTime}
            reaction={reactionsByUser[opp.userId]}
            onCatchUno={() => void handleCatchUno()}
          />
        ))}

        {/* ================= ORTA MASA: YÖN OKLARI + ÇEKME + ATILAN + KIRMIZI UNO BUTONU ================= */}
        <div className="reka-unow-center-zone">
          {/* Sol Orta: Eğik 3D Çekme Destesi */}
          <button
            type="button"
            className={`reka-unow-draw-deck ${
              isMyTurn && activeTurnPhase === 'play' && !actionBusy
                ? hasAnyPlayableInHand
                  ? 'is-ready'
                  : 'is-must-draw'
                : ''
            }`}
            disabled={!isMyTurn || activeTurnPhase !== 'play' || actionBusy}
            onClick={() => void handleDrawCard()}
            aria-label={`Çekme destesinden 1 kart çek (${drawPileCount} kart kaldı)`}
          >
            <span className="reka-unow-deck-layer is-b2" aria-hidden="true" />
            <span className="reka-unow-deck-layer is-b1" aria-hidden="true" />
            <UnoCardView faceDown size="sm" className="reka-unow-deck-top" />
            <span className="reka-unow-deck-count">{drawPileCount}</span>
          </button>

          {/* Tam Orta: Parlayan Renkli Yön Okları + Eğik Atılan Kart Yığını */}
          <div className="reka-unow-discard-hub">
            <GlowingDirectionArrowsSvg color={activeColor} direction={activeDirection} />

            {/* Altta duran önceki kartlar (gerçek yığın derinliği) */}
            {underDiscardCards.map((c, idx) => (
              <div
                key={`under-${c.id}-${idx}`}
                className="reka-unow-under-card"
                style={{
                  transform: `rotate(${idx === 0 ? 9 : -5}deg) translate(${idx === 0 ? 5 : -4}px, ${idx === 0 ? -5 : 4}px)`,
                }}
                aria-hidden="true"
              >
                <UnoCardView card={c} size="md" />
              </div>
            ))}

            {/* En Üstteki Aktif Atılan Kart */}
            <div
              key={`top-${discardAnimKey}`}
              className={`reka-unow-top-discard is-from-${discardOrigin}`}
              style={
                {
                  '--uw-active-glow':
                    activeColor === 'yellow'
                      ? 'rgba(255, 224, 41, 0.85)'
                      : activeColor === 'green'
                        ? 'rgba(74, 224, 52, 0.82)'
                        : activeColor === 'blue'
                          ? 'rgba(37, 150, 255, 0.84)'
                          : 'rgba(255, 59, 47, 0.84)',
                } as CSSProperties
              }
            >
              <UnoCardView card={topDiscard} size="md" />
            </div>
          </div>

          {/* Sağ Orta: Görseldeki İkonik 3D Kırmızı Yuvarlak UNO! Butonu */}
          <button
            type="button"
            className={`reka-unow-red-uno-btn ${unoUrgent ? 'is-urgent' : ''} ${
              armedUno ? 'is-armed' : ''
            } ${isVulnerableOpponent ? 'is-catch' : ''}`}
            onClick={() => void handleUnoDomePress()}
            aria-label={
              isVulnerableOpponent
                ? 'UNO demeyen rakibi yakala (+2 ceza)'
                : armedUno
                  ? 'UNO hazır'
                  : 'UNO söyle'
            }
          >
            <span className="reka-unow-red-uno-base" aria-hidden="true" />
            <span className="reka-unow-red-uno-dome">
              <span className="reka-unow-red-uno-shine" aria-hidden="true" />
              <span className="reka-unow-red-uno-text">UNO</span>
            </span>
            {isVulnerableOpponent && (
              <span className="reka-unow-catch-ribbon">YAKALA +2</span>
            )}
            {armedUno && !isVulnerableOpponent && (
              <span className="reka-unow-armed-ribbon">HAZIR ✓</span>
            )}
          </button>
        </div>

        {/* +4 İTİRAZ KARTI (Hedef Oyuncu Karar Paneli) */}
        {activeTurnPhase === 'wild4_challenge' && isMyTurn && (
          <div className="reka-unow-challenge-overlay" role="alertdialog" aria-label="Dört Kart Çek İtirazı">
            <div className="reka-unow-challenge-card">
              <div className="reka-unow-challenge-head">
                <ShieldAlert size={20} color="#ff3b2f" />
                <strong>Dört Kart Çek (+4) Oynandı!</strong>
              </div>
              <p>
                Önceki renk:{' '}
                <b>
                  {formatUnoColorName(
                    isPractice
                      ? practice.pendingWild4?.previousColor
                      : room?.pending_wild4?.previousColor
                  )}
                </b>
                . Oynayanın elinde bu renk vardıysa <b>+4</b> o çeker; yoksa sen <b>+6</b> çekersin!
              </p>
              <div className="reka-unow-challenge-btns">
                <button
                  type="button"
                  className="reka-unow-btn-challenge"
                  disabled={actionBusy}
                  onClick={() => void handleResolveWild4('challenge')}
                >
                  İtiraz Et!
                </button>
                <button
                  type="button"
                  className="reka-unow-btn-accept"
                  disabled={actionBusy}
                  onClick={() => void handleResolveWild4('accept')}
                >
                  Kabul (+4 Çek)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= ALT BÖLGE: YELPAZE KARTLAR + MAVİ SOL BUTON + AVATARIM ================= */}
        <div className="reka-unow-bottom-zone">
          {/* Sol Alt: Yuvarlak Mavi 3D Buton (Pas Geç / Kart Sırala) */}
          <button
            type="button"
            className={`reka-unow-circle-blue-btn ${
              isMyTurn && activeTurnPhase === 'drawn_playable' ? 'is-pass' : ''
            }`}
            onClick={() => {
              if (isMyTurn && activeTurnPhase === 'drawn_playable') {
                void handlePassAfterDraw();
              } else {
                setSortByValue((v) => !v);
                showToast(
                  !sortByValue ? 'Kartlar değere göre sıralandı.' : 'Kartlar renge göre sıralandı.',
                  1500
                );
              }
            }}
            aria-label={
              isMyTurn && activeTurnPhase === 'drawn_playable'
                ? 'Pas geç ve çekilen kartı tut'
                : 'Kartları sırala'
            }
            title={
              isMyTurn && activeTurnPhase === 'drawn_playable'
                ? 'Pas Geç'
                : 'Kartları Sırala'
            }
          >
            {isMyTurn && activeTurnPhase === 'drawn_playable' ? (
              <>
                <Hand size={19} />
                <span className="reka-unow-circle-sub">PAS</span>
              </>
            ) : (
              <ArrowUpDown size={21} />
            )}
          </button>

          {/* Kavisli & Örtüşmeli Oyuncu Eli (Oynanabilir Kartlar Altın Sarısı Parlar!) */}
          <div className="reka-unow-hand-area" role="list" aria-label="Elindeki UNO kartları">
            {myHandRows.map((row, rowIdx) => {
              const overlapPx =
                row.length <= 4
                  ? -14
                  : row.length === 5
                    ? -22
                    : row.length === 6
                      ? -29
                      : row.length === 7
                        ? -35
                        : -40;
              return (
              <div
                key={`row-${rowIdx}`}
                className={`reka-unow-hand-row ${myHandRows.length > 1 ? `is-tier-${rowIdx}` : 'is-single'}`}
                style={{ '--hand-overlap': `${overlapPx}px` } as CSSProperties}
              >
                {row.map((card, idx) => {
                  const playable = canPlayCardNow(card);
                  const rejected = rejectedCardId === card.id;
                  const isNewlyDrawn =
                    activeTurnPhase === 'drawn_playable' && drawnCardId === card.id;
                  const mid = (row.length - 1) / 2;
                  const fanAngle = (idx - mid) * (row.length > 6 ? 4.2 : 6.2);
                  const arcDrop = Math.abs(idx - mid) * Math.abs(idx - mid) * 1.45;
                  const isBeingDragged = dragCard?.dragging && dragCard.card.id === card.id;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="listitem"
                      className={`reka-unow-hand-card ${
                        playable ? 'is-playable' : isMyTurn ? 'is-dimmed' : ''
                      } ${rejected ? 'reka-uno-card-reject' : ''} ${
                        isNewlyDrawn ? 'reka-uno-card-new' : ''
                      } ${isBeingDragged ? 'is-dragging' : ''}`}
                      style={
                        {
                          '--fan-rot': `${fanAngle}deg`,
                          '--fan-y': `${arcDrop}px`,
                          zIndex: isBeingDragged ? 60 : idx + 1 + (playable ? 10 : 0),
                          transform: isBeingDragged
                            ? `translate(${dragCard.dx}px, ${dragCard.dy}px) scale(1.12) rotate(0deg)`
                            : undefined,
                        } as CSSProperties
                      }
                      onPointerDown={(e) => handleCardPointerDown(card, e)}
                      onClick={() => {
                        if (suppressClickCardRef.current === card.id) {
                          suppressClickCardRef.current = null;
                          return;
                        }
                        tryPlayCardImmediate(card);
                      }}
                      aria-label={`${formatUnoCardName(card)}${playable ? ', oynanabilir' : ', oynanamaz'}`}
                    >
                      {isNewlyDrawn && <span className="reka-unow-new-tag">YENİ</span>}
                      <UnoCardView card={card} size="md" />
                    </button>
                  );
                })}
              </div>
              );
            })}
          </div>

          {/* Alt Orta: Kendi Avatarın + Sohbet/Emoji İkonu + Mavi İsim Bandı */}
          <div className="reka-unow-me-seat">
            <div className={`reka-unow-me-avatar-wrap ${isMyTurn ? 'is-turn' : ''}`}>
              <svg className="reka-unow-timer-svg" viewBox="0 0 100 100" aria-hidden="true">
                {isMyTurn && (
                  <circle
                    cx="50"
                    cy="50"
                    r={myRingR}
                    fill="none"
                    stroke={isLowTime ? '#ff3b30' : '#ffe44d'}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={myRingCirc}
                    strokeDashoffset={myRingDash}
                    transform="rotate(-90 50 50)"
                  />
                )}
              </svg>
              <div className="reka-unow-me-avatar-core">
                <RekaAvatar
                  src={myAvatarUrl}
                  displayName={myDisplayName}
                  username={profile?.username || 'sen'}
                  size={48}
                />
              </div>

              {/* Görseldeki avatar yanındaki mini sohbet/emoji balonu butonu */}
              <button
                type="button"
                className="reka-unow-chat-bubble-btn"
                onClick={() => setEmojiOpen((v) => !v)}
                aria-label="Hızlı emoji gönder"
              >
                <MessageCircle size={13} fill="#ffffff" />
              </button>

              {myReaction && (
                <div key={myReaction.id} className="reka-unow-rx-bubble is-bottom">
                  <span>{myReaction.emoji}</span>
                  {myReaction.label && <small>{myReaction.label}</small>}
                </div>
              )}
            </div>

            <div className="reka-unow-nameplate is-blue is-me">
              <span>{myDisplayName}</span>
            </div>

            {/* Hızlı Emoji Seçici */}
            {emojiOpen && (
              <div className="reka-unow-emoji-tray" role="menu">
                <div className="reka-unow-emoji-row">
                  {UNO_QUICK_REACTIONS.filter((r) => !r.label).map((r) => (
                    <button
                      key={r.emoji}
                      type="button"
                      className="reka-unow-emoji-btn"
                      onClick={() => handleSendReaction(r.emoji)}
                    >
                      {r.emoji}
                    </button>
                  ))}
                </div>
                <div className="reka-unow-quip-row">
                  {UNO_QUICK_REACTIONS.filter((r) => r.label).map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      className="reka-unow-quip-btn"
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

        {/* ================= ALT KIRMIZI-TURUNCU BAKLAVA DESENLİ UNO ŞERİDİ ================= */}
        <footer className="reka-unow-brand-footer" aria-label="UNO durum bilgisi">
          <div className="reka-unow-footer-stat is-left">
            <span>TUR {isPractice ? practice.roundNumber : room?.round_number ?? 1}</span>
          </div>
          <div className="reka-unow-footer-logo">
            <span className="reka-unow-logo-oval">
              <span className="reka-unow-logo-uno">UNO</span>
            </span>
            <span className="reka-unow-logo-sub">Reka</span>
          </div>
          <div className="reka-unow-footer-stat is-right">
            <span>{myScore} PUAN</span>
          </div>
        </footer>

        {/* ================= DAİRESEL 4 RENKLİ JOKER ÇARKI ================= */}
        {pendingWildCard && (
          <div
            className="reka-unow-wheel-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Yeni renk seç"
            onClick={() => setPendingWildCard(null)}
          >
            <div className="reka-unow-wheel-box" onClick={(e) => e.stopPropagation()}>
              <h3>Renk Seç</h3>
              {pendingWildCard.kind === 'wild4' &&
                isWild4PlayIllegal(sortedMyCards, pendingWildCard.id, activeColor) && (
                  <p className="reka-unow-wild4-warn">
                    Elinde {formatUnoColorName(activeColor)} var — rakip itiraz ederse +4 çekersin!
                  </p>
                )}
              <div className="reka-unow-color-wheel">
                {UNO_COLORS_ORDER.map((c) => {
                  const meta = UNO_COLOR_META[c];
                  return (
                    <button
                      key={c}
                      type="button"
                      className={`reka-unow-wheel-quad is-${c}`}
                      style={{ background: meta.hex, color: meta.textHex }}
                      onClick={() => void executePlayCard(pendingWildCard, c)}
                    >
                      <span className="reka-unow-quad-sym" aria-hidden="true">
                        {meta.symbol}
                      </span>
                      <span className="reka-unow-quad-lbl">{meta.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="reka-unow-wheel-cancel"
                  onClick={() => setPendingWildCard(null)}
                  aria-label="İptal"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= AYARLAR / MENÜ MODALI (SAĞ ÜST DİŞLİ BUTONU) ================= */}
      {menuOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setMenuOpen(false)}>
          <div
            className="reka-unow-menu-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="UNO menüsü"
          >
            <div className="reka-unow-menu-head">
              <div>
                <h3>REKA UNO</h3>
                <small>
                  {isPractice
                    ? `4 Kişilik Antrenman · Tur ${practice.roundNumber}`
                    : `Oda #${room?.room_code} · Tur ${room?.round_number ?? 1}`}
                </small>
              </div>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setMenuOpen(false)}
                aria-label="Kapat"
              >
                <X size={17} />
              </button>
            </div>

            <div className="reka-unow-menu-scores">
              {rankedPlayers.map((rp, idx) => (
                <div key={rp.id} className="reka-unow-menu-score-row">
                  <span>
                    #{idx + 1} {rp.name}
                  </span>
                  <strong>{rp.score}p</strong>
                </div>
              ))}
            </div>

            <div className="reka-unow-menu-actions">
              <button
                type="button"
                className="reka-unow-menu-btn"
                onClick={() =>
                  setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                }
              >
                {settings.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
                <span>Ses Efektleri: {settings.soundEnabled ? 'Açık' : 'Kapalı'}</span>
              </button>

              <button
                type="button"
                className="reka-unow-menu-btn"
                onClick={() => {
                  setSortByValue((v) => !v);
                  setMenuOpen(false);
                }}
              >
                <ArrowUpDown size={17} />
                <span>Sıralama: {sortByValue ? 'Değere Göre' : 'Renge Göre'}</span>
              </button>

              <button
                type="button"
                className="reka-unow-menu-btn"
                onClick={() => {
                  setMenuOpen(false);
                  setRulesOpen(true);
                }}
              >
                <BookOpen size={17} />
                <span>UNO Nasıl Oynanır?</span>
              </button>

              {isPractice ? (
                <button
                  type="button"
                  className="reka-unow-menu-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    setPractice(createInitialPracticeState());
                    showToast('Yeni 4 kişilik el başladı!');
                  }}
                >
                  <RefreshCw size={17} />
                  <span>Yeni El Başlat</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-unow-menu-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleCopyInviteLink();
                  }}
                >
                  <Copy size={17} />
                  <span>Oda Kodunu Kopyala (#{room?.room_code})</span>
                </button>
              )}

              <button
                type="button"
                className="reka-unow-menu-btn is-danger"
                onClick={() => {
                  setMenuOpen(false);
                  if (!isPractice && (room?.status === 'playing' || room?.status === 'round_over')) {
                    setLeaveModalOpen(true);
                  } else {
                    navigate('/games');
                  }
                }}
              >
                <Home size={17} />
                <span>Oyun Merkezine Dön</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TUR TAMAMLANDI / OYUN BİTTİ SKOR MODALI ================= */}
      {(isRoundOver || isGameFinished) && (
        <div className="reka-bil-modal-backdrop" role="dialog" aria-modal="true">
          <div className="reka-bil-modal-card" style={{ textAlign: 'center' }}>
            <div className="reka-uno-hero-emblem" style={{ margin: '0 auto' }}>
              <span>UNO</span>
            </div>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.15rem', color: '#26343e' }}>
              {isGameFinished ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Trophy size={19} />
                  <span>{isPractice ? `${practice.roundNumber}. Tur Bitti!` : 'Oyun Bitti!'}</span>
                </span>
              ) : (
                `${room?.round_number ?? 1}. Tur Tamamlandı!`
              )}
            </h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#5f6d78', fontWeight: 700 }}>
              {isPractice
                ? `${
                    practice.winnerIndex === 0
                      ? 'Tebrikler, kazandın!'
                      : `${practiceSeatName(practice.winnerIndex ?? 1, myDisplayName)} kazandı`
                  } (+${practice.roundPoints} puan)`
                : `+${room?.round_points_awarded ?? 0} tur puanı kazanıldı`}
            </p>

            <div className="reka-uno-player-list" style={{ textAlign: 'left' }}>
              {rankedPlayers.map((rp, idx) => (
                <div
                  key={rp.id}
                  className={`reka-uno-player-row ${idx === 0 ? 'is-ready' : ''}`}
                >
                  <strong style={{ width: 22, textAlign: 'center', color: '#5f6d78' }}>
                    #{idx + 1}
                  </strong>
                  <div className="reka-games-match-info">
                    <strong>{rp.name}</strong>
                    <span>
                      {!isPractice && room?.target_score
                        ? `${rp.score} / ${room.target_score} puan`
                        : `${rp.score} puan`}
                    </span>
                  </div>
                  {idx === 0 && <Trophy size={16} color="#5f6d78" />}
                </div>
              ))}
            </div>

            <div className="reka-bg-lobby-actions">
              {isPractice ? (
                <button
                  type="button"
                  className="reka-bg-primary-cta"
                  style={{ width: '100%' }}
                  onClick={() =>
                    setPractice((prev) =>
                      createInitialPracticeState(prev.scores, prev.roundNumber + 1)
                    )
                  }
                >
                  <RefreshCw size={15} />
                  <span>Yeni Tur Oyna</span>
                </button>
              ) : isRoundOver ? (
                room?.host_id === user?.id ? (
                  <button
                    type="button"
                    className="reka-bg-primary-cta"
                    style={{ width: '100%' }}
                    disabled={actionBusy}
                    onClick={async () => {
                      setActionBusy(true);
                      try {
                        const next = await startNextUnoRound(room.id);
                        setRoom(next);
                        const [pl, hand] = await Promise.all([
                          fetchUnoRoomPlayers(room.id),
                          fetchMyUnoHand(room.id, user!.id),
                        ]);
                        setPlayers(pl);
                        if (hand) setMyHand(hand);
                      } catch (err) {
                        showToast(formatUnoErrorMessage(err), 3000);
                      } finally {
                        setActionBusy(false);
                      }
                    }}
                  >
                    {actionBusy ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                    <span>{(room?.round_number ?? 1) + 1}. Turu Başlat</span>
                  </button>
                ) : (
                  <div className="reka-games-empty">
                    Oda sahibinin sonraki turu başlatması bekleniyor...
                  </div>
                )
              ) : (
                <button
                  type="button"
                  className="reka-bg-primary-cta"
                  style={{ width: '100%' }}
                  disabled={sharingResult}
                  onClick={() => void handleShareFinalResultToDm()}
                >
                  <Send size={15} />
                  <span>Sonucu Sohbete Paylaş</span>
                </button>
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

      {/* ================= OYUNDAN ÇIKMA ONAYI ================= */}
      {leaveModalOpen && !isPractice && room && (
        <div className="reka-bil-modal-backdrop" onClick={() => setLeaveModalOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-bil-modal-head">
              <h3>UNO Masasından Ayrıl</h3>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setLeaveModalOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#5f6d78', lineHeight: 1.45 }}>
              Kısa süreliğine çıkarsan Oyun Merkezi’nden veya oda bağlantısından aynı ele geri
              dönebilirsin. Kalıcı ayrılırsan kartların desteye iade edilir.
            </p>
            <div className="reka-bg-lobby-actions">
              <button
                type="button"
                className="reka-bg-secondary-cta"
                onClick={() => {
                  setLeaveModalOpen(false);
                  navigate('/games');
                }}
              >
                <Home size={15} />
                <span>Geçici Çık (Geri Dönebilirim)</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--danger"
                onClick={() => {
                  setLeaveModalOpen(false);
                  void leaveUnoRoomServer(room.id)
                    .catch(() => {})
                    .finally(() => navigate('/games'));
                }}
              >
                <LogOut size={15} />
                <span>Oyundan Kalıcı Ayrıl</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <UnoRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
