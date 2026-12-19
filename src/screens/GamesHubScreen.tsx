import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Crown,
  Dices,
  Eye,
  Flame,
  Gamepad2,
  History,
  Loader2,
  Play,
  Search,
  Send,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { MainLayout } from '../components/social/MainLayout';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { formatWinReasonLabel } from '../games/billiards/rulesEngine';
import type {
  BilliardsMatchHistoryItem,
  BilliardsMatchRecord,
  BilliardsPlayerStats,
} from '../games/billiards/types';
import { formatChessEndReason } from '../games/chess/chessEngine';
import {
  CHESS_TIME_CONTROLS,
  type ChessMatchHistoryItem,
  type ChessMatchRecord,
  type ChessPlayerStats,
  type ChessTimeControlSeconds,
} from '../games/chess/types';
import { formatBackgammonWinLabel } from '../games/backgammon/backgammonEngine';
import { BackgammonRulesModal } from '../games/backgammon/BackgammonRulesModal';
import type {
  BackgammonMatchHistoryItem,
  BackgammonMatchRecord,
  BackgammonOpenRoomItem,
  BackgammonPlayerStats,
} from '../games/backgammon/types';
import {
  createBackgammonInvite,
  fetchBackgammonMatchHistory,
  fetchBackgammonPlayerStats,
  fetchMyActiveBackgammonMatches,
  findOrCreateOpenBackgammonMatch,
  formatBackgammonErrorMessage,
  joinBackgammonRoom,
  listOpenBackgammonRooms,
  respondBackgammonInvite,
} from '../services/backgammonService';
import { UnoRulesModal } from '../games/uno/UnoRulesModal';
import { HangmanRulesModal } from '../games/hangman/HangmanRulesModal';
import { VampireRulesModal } from '../games/vampire/VampireRulesModal';
import { WhoAmIRulesModal } from '../games/whoami/WhoAmIRulesModal';
import { TruthDareRulesModal } from '../games/truthdare/TruthDareRulesModal';
import { LiarCafeRulesModal } from '../games/liarcafe/LiarCafeRulesModal';
import { DrawGuessRulesModal } from '../games/drawguess/DrawGuessRulesModal';
import { MoleRulesModal } from '../games/mole/MoleRulesModal';
import { EmojiGuessRulesModal } from '../games/emojiguess/EmojiGuessRulesModal';
import type {
  EmojiGuessMatchHistoryItem,
  EmojiGuessOpenRoomItem,
  EmojiGuessPlayerStats,
} from '../games/emojiguess/types';
import {
  EMOJI_CATEGORY_COUNT,
  EMOJI_TOTAL_WORD_COUNT,
  getEmojiCategoryMeta,
} from '../games/emojiguess/wordbank/manifest';
import {
  createEmojiGuessRoom,
  fetchEmojiGuessMatchHistory,
  fetchEmojiGuessPlayerStats,
  formatEmojiGuessErrorMessage,
  invitePlayerToEmojiGuessRoom,
  joinEmojiGuessRoom,
  joinRandomEmojiGuessRoom,
  listOpenEmojiGuessRooms,
} from '../services/emojiGuessService';
import { getHallThemeSpec } from '../games/bowling/bowlingCatalog';
import type {
  BowlingLifetimeStats,
  BowlingMatchHistoryItem,
  BowlingOpenRoomItem,
} from '../games/bowling/types';
import {
  createBowlingRoom,
  fetchBowlingLifetimeStats,
  fetchBowlingMatchHistory,
  formatBowlingErrorMessage,
  joinBowlingRoom,
  listOpenBowlingRooms,
} from '../services/bowlingService';
import type {
  JengaLifetimeStats,
  JengaMatchHistoryItem,
  JengaOpenRoomItem,
} from '../games/jenga/types';
import {
  createJengaRoom,
  fetchJengaLifetimeStats,
  fetchJengaMatchHistory,
  formatJengaErrorMessage,
  joinJengaRoom,
  listOpenJengaRooms,
} from '../services/jengaService';
import type {
  MinigolfLifetimeStats,
  MinigolfMatchHistoryItem,
  MinigolfOpenRoomItem,
} from '../games/minigolf/types';
import {
  createMinigolfRoom,
  fetchMinigolfLifetimeStats,
  fetchMinigolfMatchHistory,
  formatMinigolfErrorMessage,
  joinMinigolfRoom,
  listOpenMinigolfRooms,
} from '../services/minigolfService';
import type {
  ChaosLifetimeStats,
  ChaosMatchHistoryItem,
  ChaosOpenRoomItem,
} from '../games/chaos/types';
import {
  createChaosRoom,
  fetchChaosLifetimeStats,
  fetchChaosMatchHistory,
  formatChaosErrorMessage,
  joinChaosRoom,
  listOpenChaosRooms,
} from '../services/chaosService';
import type {
  BasketballLifetimeStats,
  BasketballMatchHistoryItem,
  BasketballOpenRoomItem,
} from '../games/basketball/types';
import {
  createBasketballRoom,
  fetchBasketballLifetimeStats,
  fetchBasketballMatchHistory,
  formatBasketballErrorMessage,
  joinBasketballRoom,
  listOpenBasketballRooms,
} from '../services/basketballService';
import type {
  SquidLifetimeStats,
  SquidMatchHistoryItem,
  SquidOpenRoomItem,
} from '../games/squid/types';
import {
  createSquidRoom,
  fetchSquidLifetimeStats,
  fetchSquidMatchHistory,
  formatSquidErrorMessage,
  joinSquidRoom,
  listOpenSquidRooms,
} from '../services/squidService';
import { getCategoryMeta as getMoleCategory } from '../games/mole/moleEngine';
import type {
  MoleMatchHistoryItem,
  MoleOpenRoomItem,
  MolePlayerStats,
} from '../games/mole/types';
import {
  MOLE_CATEGORY_COUNT,
  MOLE_TOTAL_WORD_COUNT,
} from '../games/mole/wordbank/manifest';
import {
  createMoleRoom,
  fetchMoleMatchHistory,
  fetchMolePlayerStats,
  formatMoleErrorMessage,
  invitePlayerToMoleRoom,
  joinMoleRoom,
  joinRandomMoleRoom,
  listOpenMoleRooms,
} from '../services/moleService';
import type {
  DrawGuessOpenRoomItem,
  DrawGuessPlayerStats,
} from '../games/drawguess/types';
import {
  DRAWGUESS_CATEGORIES,
  DRAWGUESS_DEFAULT_CATEGORY_IDS,
  getDrawGuessCategory,
  getTotalDrawGuessWordCount,
} from '../games/drawguess/wordbank';
import {
  createDrawGuessRoom,
  fetchDrawGuessPlayerStats,
  formatDrawGuessErrorMessage,
  joinDrawGuessRoom,
  joinRandomDrawGuessRoom,
  listOpenDrawGuessRooms,
} from '../services/drawGuessService';
import type {
  LiarCafeMatchHistoryItem,
  LiarCafeOpenRoomItem,
  LiarCafePlayerStats,
} from '../games/liarcafe/types';
import {
  createLiarCafeRoom,
  fetchLiarCafeMatchHistory,
  fetchLiarCafePlayerStats,
  fetchMyActiveLiarCafeRooms,
  formatLiarCafeErrorMessage,
  joinLiarCafeRoom,
  listOpenLiarCafeRooms,
  type MyLiarCafeRoomSummary,
} from '../services/liarCafeService';
import type {
  TruthDareLifetimeStats,
  TruthDareOpenRoomSummary,
} from '../games/truthdare/types';
import {
  createTruthDareRoom,
  fetchTruthDareLifetimeStats,
  formatTruthDareErrorMessage,
  joinTruthDareRoom,
  listOpenTruthDareRooms,
} from '../services/truthDareService';
import type { WhoAmILifetimeStats, WhoAmIMatchHistoryItem } from '../games/whoami/types';
import {
  createWhoAmIMatch,
  fetchWhoAmILifetimeStats,
  fetchWhoAmIMatchHistory,
  findQuickWhoAmIMatch,
  formatWhoAmIErrorMessage,
  joinWhoAmIByCode,
} from '../services/whoamiService';
import type {
  VampireKillRule,
  VampireLifetimeStats,
  VampireMatchHistoryItem,
  VampireOpenRoomSummary,
  VampireRole,
} from '../games/vampire/types';
import {
  createVampireRoom,
  fetchVampireLifetimeStats,
  fetchVampireMatchHistory,
  findQuickVampireMatch,
  formatVampireErrorMessage,
  joinVampireRoom,
  listOpenVampireRooms,
} from '../services/vampireService';
import {
  getHangmanTopicMeta,
  HANGMAN_TOPICS,
  type HangmanTopicId,
} from '../games/hangman/topics';
import type {
  HangmanMatchHistoryItem,
  HangmanOpenRoomItem,
  HangmanPlayerStats,
} from '../games/hangman/types';
import {
  createHangmanRoom,
  declineHangmanInvite,
  fetchHangmanMatchHistory,
  fetchHangmanPlayerStats,
  fetchMyActiveHangmanRooms,
  formatHangmanErrorMessage,
  joinHangmanRoom,
  listOpenHangmanRooms,
  type MyHangmanRoomSummary,
} from '../services/hangmanService';
import type {
  UnoMatchHistoryItem,
  UnoOpenRoomItem,
  UnoPlayerStats,
} from '../games/uno/types';
import {
  createUnoRoom,
  declineUnoInvite,
  fetchMyActiveUnoRooms,
  fetchUnoMatchHistory,
  fetchUnoPlayerStats,
  formatUnoErrorMessage,
  joinUnoRoom,
  listOpenUnoRooms,
  type MyUnoRoomSummary,
} from '../services/unoService';
import {
  fetchBilliardsMatchHistory,
  fetchBilliardsPlayerStats,
  fetchMyPendingAndActiveMatches,
  formatBilliardsErrorMessage,
  supabaseBilliardsTransport,
} from '../services/billiardsService';
import {
  cancelQuickChessMatch,
  createChessInvite,
  fetchChessMatchHistory,
  fetchChessPlayerStats,
  fetchMyActiveChessMatches,
  fetchPublicLiveChessMatches,
  findOrCreateQuickChessMatch,
  formatChessErrorMessage,
  respondChessInvite,
} from '../services/chessService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { formatRelativeTurkishTime, resolveAvatarUrl } from '../utils/socialUtils';

type GameTab = 'billiards' | 'chess' | 'backgammon' | 'uno' | 'hangman' | 'vampire' | 'whoami' | 'truthdare' | 'liarcafe' | 'drawguess' | 'mole' | 'emojiguess' | 'bowling' | 'jenga' | 'minigolf' | 'chaos' | 'basketball' | 'squid';

export function GamesHubScreen() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<GameTab>('billiards');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Bilardo Verileri
  const [billiardsMatches, setBilliardsMatches] = useState<BilliardsMatchRecord[]>([]);
  const [billiardsStats, setBilliardsStats] = useState<BilliardsPlayerStats | null>(null);
  const [billiardsHistory, setBilliardsHistory] = useState<BilliardsMatchHistoryItem[]>([]);

  // Satranç Verileri
  const [chessMatches, setChessMatches] = useState<ChessMatchRecord[]>([]);
  const [livePublicChess, setLivePublicChess] = useState<ChessMatchRecord[]>([]);
  const [chessStats, setChessStats] = useState<ChessPlayerStats | null>(null);
  const [chessHistory, setChessHistory] = useState<ChessMatchHistoryItem[]>([]);
  const [chessTimeControl, setChessTimeControl] = useState<ChessTimeControlSeconds>(300);
  const [quickMatching, setQuickMatching] = useState(false);

  // Tavla Verileri
  const [bgMatches, setBgMatches] = useState<BackgammonMatchRecord[]>([]);
  const [bgOpenRooms, setBgOpenRooms] = useState<BackgammonOpenRoomItem[]>([]);
  const [bgStats, setBgStats] = useState<BackgammonPlayerStats | null>(null);
  const [bgHistory, setBgHistory] = useState<BackgammonMatchHistoryItem[]>([]);
  const [bgOpenBusy, setBgOpenBusy] = useState(false);
  const [bgCodeInput, setBgCodeInput] = useState('');
  const [bgJoinBusy, setBgJoinBusy] = useState(false);
  const [bgRulesOpen, setBgRulesOpen] = useState(false);

  // UNO Verileri
  const [unoRooms, setUnoRooms] = useState<MyUnoRoomSummary[]>([]);
  const [unoOpenRooms, setUnoOpenRooms] = useState<UnoOpenRoomItem[]>([]);
  const [unoStats, setUnoStats] = useState<UnoPlayerStats | null>(null);
  const [unoHistory, setUnoHistory] = useState<UnoMatchHistoryItem[]>([]);
  const [unoTargetScore, setUnoTargetScore] = useState<0 | 500>(500);
  const [unoMaxPlayers, setUnoMaxPlayers] = useState<number>(6);
  const [unoCreateBusy, setUnoCreateBusy] = useState(false);
  const [unoCodeInput, setUnoCodeInput] = useState('');
  const [unoJoinBusy, setUnoJoinBusy] = useState(false);
  const [unoRulesOpen, setUnoRulesOpen] = useState(false);

  // Adam Asmaca 3D Verileri
  const [hmRooms, setHmRooms] = useState<MyHangmanRoomSummary[]>([]);
  const [hmOpenRooms, setHmOpenRooms] = useState<HangmanOpenRoomItem[]>([]);
  const [hmStats, setHmStats] = useState<HangmanPlayerStats | null>(null);
  const [hmHistory, setHmHistory] = useState<HangmanMatchHistoryItem[]>([]);
  const [hmTopicPref, setHmTopicPref] = useState<HangmanTopicId | 'random'>('random');
  const [hmMaxPlayers, setHmMaxPlayers] = useState<number>(4);
  const [hmTotalRounds, setHmTotalRounds] = useState<1 | 3 | 5>(3);
  const [hmCreateBusy, setHmCreateBusy] = useState(false);
  const [hmCodeInput, setHmCodeInput] = useState('');
  const [hmJoinBusy, setHmJoinBusy] = useState(false);
  const [hmRulesOpen, setHmRulesOpen] = useState(false);

  // Vampir Köylü 3D Verileri
  const [vvOpenRooms, setVvOpenRooms] = useState<VampireOpenRoomSummary[]>([]);
  const [vvStats, setVvStats] = useState<VampireLifetimeStats | null>(null);
  const [vvHistory, setVvHistory] = useState<VampireMatchHistoryItem[]>([]);
  const [vvMaxPlayers, setVvMaxPlayers] = useState<number>(12);
  const [vvBotCount, setVvBotCount] = useState<number>(10);
  const [vvTestRole, setVvTestRole] = useState<VampireRole | 'random'>('random');
  const [vvKillRule, setVvKillRule] = useState<VampireKillRule>('majority');
  const [vvBusy, setVvBusy] = useState(false);
  const [vvCodeInput, setVvCodeInput] = useState('');
  const [vvJoinBusy, setVvJoinBusy] = useState(false);
  const [vvRulesOpen, setVvRulesOpen] = useState(false);

  // Ben Kimim? 3D Verileri
  const [waStats, setWaStats] = useState<WhoAmILifetimeStats | null>(null);
  const [waHistory, setWaHistory] = useState<WhoAmIMatchHistoryItem[]>([]);
  const [waBusy, setWaBusy] = useState(false);
  const [waCodeInput, setWaCodeInput] = useState('');
  const [waJoinBusy, setWaJoinBusy] = useState(false);
  const [waRulesOpen, setWaRulesOpen] = useState(false);

  // Doğruluk mu Cesaret mi? 3D Verileri
  const [tdOpenRooms, setTdOpenRooms] = useState<TruthDareOpenRoomSummary[]>([]);
  const [tdStats, setTdStats] = useState<TruthDareLifetimeStats | null>(null);
  const [tdMaxPlayers, setTdMaxPlayers] = useState<number>(8);
  const [tdRounds, setTdRounds] = useState<number>(10);
  const [tdBotCount, setTdBotCount] = useState<number>(6);
  const [tdBusy, setTdBusy] = useState(false);
  const [tdCodeInput, setTdCodeInput] = useState('');
  const [tdJoinBusy, setTdJoinBusy] = useState(false);
  const [tdRulesOpen, setTdRulesOpen] = useState(false);

  // Yalancı Kahvehane 3D Verileri
  const [lcRooms, setLcRooms] = useState<MyLiarCafeRoomSummary[]>([]);
  const [lcOpenRooms, setLcOpenRooms] = useState<LiarCafeOpenRoomItem[]>([]);
  const [lcStats, setLcStats] = useState<LiarCafePlayerStats | null>(null);
  const [lcHistory, setLcHistory] = useState<LiarCafeMatchHistoryItem[]>([]);
  const [lcMaxPlayers, setLcMaxPlayers] = useState<number>(3);
  const [lcBotCount, setLcBotCount] = useState<number>(3);
  const [lcBusy, setLcBusy] = useState(false);
  const [lcCodeInput, setLcCodeInput] = useState('');
  const [lcJoinBusy, setLcJoinBusy] = useState(false);
  const [lcRulesOpen, setLcRulesOpen] = useState(false);

  // Çiz ve Tahmin Verileri
  const [dgOpenRooms, setDgOpenRooms] = useState<DrawGuessOpenRoomItem[]>([]);
  const [dgStats, setDgStats] = useState<DrawGuessPlayerStats | null>(null);
  const [dgCodeInput, setDgCodeInput] = useState('');
  const [dgBusy, setDgBusy] = useState(false);
  const [dgRulesOpen, setDgRulesOpen] = useState(false);

  // Köstebek Kim? Verileri
  const [moleOpenRooms, setMoleOpenRooms] = useState<MoleOpenRoomItem[]>([]);
  const [moleStats, setMoleStats] = useState<MolePlayerStats | null>(null);
  const [moleHistory, setMoleHistory] = useState<MoleMatchHistoryItem[]>([]);
  const [moleCodeInput, setMoleCodeInput] = useState('');
  const [moleBusy, setMoleBusy] = useState(false);
  const [moleRulesOpen, setMoleRulesOpen] = useState(false);

  // Emoji Anlat ve Tahmin Et Verileri
  const [egOpenRooms, setEgOpenRooms] = useState<EmojiGuessOpenRoomItem[]>([]);
  const [egStats, setEgStats] = useState<EmojiGuessPlayerStats | null>(null);
  const [egHistory, setEgHistory] = useState<EmojiGuessMatchHistoryItem[]>([]);
  const [egCodeInput, setEgCodeInput] = useState('');
  const [egBusy, setEgBusy] = useState(false);
  const [egRulesOpen, setEgRulesOpen] = useState(false);

  // 3D Bowling Verileri
  const [bowlOpenRooms, setBowlOpenRooms] = useState<BowlingOpenRoomItem[]>([]);
  const [bowlStats, setBowlStats] = useState<BowlingLifetimeStats | null>(null);
  const [bowlHistory, setBowlHistory] = useState<BowlingMatchHistoryItem[]>([]);
  const [bowlCodeInput, setBowlCodeInput] = useState('');
  const [bowlBusy, setBowlBusy] = useState(false);

  // 3D Jenga Verileri
  const [jengaOpenRooms, setJengaOpenRooms] = useState<JengaOpenRoomItem[]>([]);
  const [jengaStats, setJengaStats] = useState<JengaLifetimeStats | null>(null);
  const [jengaHistory, setJengaHistory] = useState<JengaMatchHistoryItem[]>([]);
  const [jengaCodeInput, setJengaCodeInput] = useState('');
  const [jengaBusy, setJengaBusy] = useState(false);

  // 3D Mini Golf Verileri
  const [mgOpenRooms, setMgOpenRooms] = useState<MinigolfOpenRoomItem[]>([]);
  const [mgStats, setMgStats] = useState<MinigolfLifetimeStats | null>(null);
  const [mgHistory, setMgHistory] = useState<MinigolfMatchHistoryItem[]>([]);
  const [mgCodeInput, setMgCodeInput] = useState('');
  const [mgBusy, setMgBusy] = useState(false);

  // 3D Kaos Parkuru Verileri
  const [chaosOpenRooms, setChaosOpenRooms] = useState<ChaosOpenRoomItem[]>([]);
  const [chaosStats, setChaosStats] = useState<ChaosLifetimeStats | null>(null);
  const [chaosHistory, setChaosHistory] = useState<ChaosMatchHistoryItem[]>([]);
  const [chaosCodeInput, setChaosCodeInput] = useState('');
  const [chaosBusy, setChaosBusy] = useState(false);

  // 3D Basketbol Düellosu Verileri
  const [bbOpenRooms, setBbOpenRooms] = useState<BasketballOpenRoomItem[]>([]);
  const [bbStats, setBbStats] = useState<BasketballLifetimeStats | null>(null);
  const [bbHistory, setBbHistory] = useState<BasketballMatchHistoryItem[]>([]);
  const [bbCodeInput, setBbCodeInput] = useState('');
  const [bbBusy, setBbBusy] = useState(false);

  // 3D Squid Game Sezon 1 Turnuva Verileri
  const [sqOpenRooms, setSqOpenRooms] = useState<SquidOpenRoomItem[]>([]);
  const [sqStats, setSqStats] = useState<SquidLifetimeStats | null>(null);
  const [sqHistory, setSqHistory] = useState<SquidMatchHistoryItem[]>([]);
  const [sqCodeInput, setSqCodeInput] = useState('');
  const [sqBusy, setSqBusy] = useState(false);

  // Ortak Arkadaş Davet Modalı
  const [inviteForGame, setInviteForGame] = useState<GameTab | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ProfileSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [sendingInviteId, setSendingInviteId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const loadedTabsRef = useRef<Set<GameTab>>(new Set());

  const loadTabData = useCallback(
    async (tab: GameTab, force = false) => {
      if (!user) return;
      if (!force && loadedTabsRef.current.has(tab)) return;
      loadedTabsRef.current.add(tab);
      setLoading(true);
      try {
        switch (tab) {
          case 'billiards': {
            const [bMatches, bStats, bHist] = await Promise.all([
              fetchMyPendingAndActiveMatches(user.id),
              fetchBilliardsPlayerStats(user.id),
              fetchBilliardsMatchHistory(user.id, 15),
            ]);
            setBilliardsMatches(bMatches);
            setBilliardsStats(bStats);
            setBilliardsHistory(bHist);
            break;
          }
          case 'chess': {
            const [cMatches, cLive, cStats, cHist] = await Promise.all([
              fetchMyActiveChessMatches(user.id),
              fetchPublicLiveChessMatches(8),
              fetchChessPlayerStats(user.id),
              fetchChessMatchHistory(user.id, 15),
            ]);
            setChessMatches(cMatches);
            setLivePublicChess(
              cLive.filter((m) => m.white_player_id !== user.id && m.black_player_id !== user.id)
            );
            setChessStats(cStats);
            setChessHistory(cHist);
            break;
          }
          case 'backgammon': {
            const [tMatches, tOpen, tStats, tHist] = await Promise.all([
              fetchMyActiveBackgammonMatches(user.id),
              listOpenBackgammonRooms(10),
              fetchBackgammonPlayerStats(user.id),
              fetchBackgammonMatchHistory(user.id, 15),
            ]);
            setBgMatches(tMatches);
            setBgOpenRooms(tOpen);
            setBgStats(tStats);
            setBgHistory(tHist);
            break;
          }
          case 'uno': {
            const [uRooms, uOpen, uStats, uHist] = await Promise.all([
              fetchMyActiveUnoRooms(user.id),
              listOpenUnoRooms(10),
              fetchUnoPlayerStats(user.id),
              fetchUnoMatchHistory(user.id, 12),
            ]);
            setUnoRooms(uRooms);
            setUnoOpenRooms(uOpen);
            setUnoStats(uStats);
            setUnoHistory(uHist);
            break;
          }
          case 'hangman': {
            const [hRooms, hOpen, hStats, hHist] = await Promise.all([
              fetchMyActiveHangmanRooms(user.id),
              listOpenHangmanRooms(10),
              fetchHangmanPlayerStats(user.id),
              fetchHangmanMatchHistory(user.id, 12),
            ]);
            setHmRooms(hRooms);
            setHmOpenRooms(hOpen);
            setHmStats(hStats);
            setHmHistory(hHist);
            break;
          }
          case 'vampire': {
            const [vOpen, vStats, vHist] = await Promise.all([
              listOpenVampireRooms(10),
              fetchVampireLifetimeStats(user.id),
              fetchVampireMatchHistory(user.id, 12),
            ]);
            setVvOpenRooms(vOpen);
            setVvStats(vStats);
            setVvHistory(vHist);
            break;
          }
          case 'whoami': {
            const [wStats, wHist] = await Promise.all([
              fetchWhoAmILifetimeStats(user.id),
              fetchWhoAmIMatchHistory(user.id, 12),
            ]);
            setWaStats(wStats);
            setWaHistory(wHist);
            break;
          }
          case 'truthdare': {
            const [tdOpen, tdSt] = await Promise.all([
              listOpenTruthDareRooms(10),
              fetchTruthDareLifetimeStats(user.id),
            ]);
            setTdOpenRooms(tdOpen);
            setTdStats(tdSt);
            break;
          }
          case 'liarcafe': {
            const [lcMy, lcOpen, lcSt, lcHist] = await Promise.all([
              fetchMyActiveLiarCafeRooms(user.id),
              listOpenLiarCafeRooms(10),
              fetchLiarCafePlayerStats(user.id),
              fetchLiarCafeMatchHistory(user.id, 12),
            ]);
            setLcRooms(lcMy);
            setLcOpenRooms(lcOpen);
            setLcStats(lcSt);
            setLcHistory(lcHist);
            break;
          }
          case 'drawguess': {
            const [dgOpen, dgSt] = await Promise.all([
              listOpenDrawGuessRooms(16),
              fetchDrawGuessPlayerStats(user.id),
            ]);
            setDgOpenRooms(dgOpen);
            setDgStats(dgSt);
            break;
          }
          case 'mole': {
            const [mOpen, mSt, mHist] = await Promise.all([
              listOpenMoleRooms().catch(() => [] as MoleOpenRoomItem[]),
              fetchMolePlayerStats(user.id).catch(() => null),
              fetchMoleMatchHistory(user.id).catch(() => [] as MoleMatchHistoryItem[]),
            ]);
            setMoleOpenRooms(mOpen);
            setMoleStats(mSt);
            setMoleHistory(mHist);
            break;
          }
          case 'emojiguess': {
            const [egOpen, egSt, egHist] = await Promise.all([
              listOpenEmojiGuessRooms().catch(() => [] as EmojiGuessOpenRoomItem[]),
              fetchEmojiGuessPlayerStats(user.id).catch(() => null),
              fetchEmojiGuessMatchHistory(user.id).catch(() => [] as EmojiGuessMatchHistoryItem[]),
            ]);
            setEgOpenRooms(egOpen);
            setEgStats(egSt);
            setEgHistory(egHist);
            break;
          }
          case 'bowling': {
            const [bwOpen, bwSt, bwHist] = await Promise.all([
              listOpenBowlingRooms(12).catch(() => [] as BowlingOpenRoomItem[]),
              fetchBowlingLifetimeStats(user.id).catch(() => null),
              fetchBowlingMatchHistory(user.id, 10).catch(() => [] as BowlingMatchHistoryItem[]),
            ]);
            setBowlOpenRooms(bwOpen);
            setBowlStats(bwSt);
            setBowlHistory(bwHist);
            break;
          }
          case 'jenga': {
            const [jgOpen, jgSt, jgHist] = await Promise.all([
              listOpenJengaRooms(12).catch(() => [] as JengaOpenRoomItem[]),
              fetchJengaLifetimeStats(user.id).catch(() => null),
              fetchJengaMatchHistory(user.id, 10).catch(() => [] as JengaMatchHistoryItem[]),
            ]);
            setJengaOpenRooms(jgOpen);
            setJengaStats(jgSt);
            setJengaHistory(jgHist);
            break;
          }
          case 'minigolf': {
            const [mgOpen, mgSt, mgHist] = await Promise.all([
              listOpenMinigolfRooms(12).catch(() => [] as MinigolfOpenRoomItem[]),
              fetchMinigolfLifetimeStats(user.id).catch(() => null),
              fetchMinigolfMatchHistory(user.id, 10).catch(() => [] as MinigolfMatchHistoryItem[]),
            ]);
            setMgOpenRooms(mgOpen);
            setMgStats(mgSt);
            setMgHistory(mgHist);
            break;
          }
          case 'chaos': {
            const [chOpen, chSt, chHist] = await Promise.all([
              listOpenChaosRooms(12).catch(() => [] as ChaosOpenRoomItem[]),
              fetchChaosLifetimeStats(user.id).catch(() => null),
              fetchChaosMatchHistory(user.id, 10).catch(() => [] as ChaosMatchHistoryItem[]),
            ]);
            setChaosOpenRooms(chOpen);
            setChaosStats(chSt);
            setChaosHistory(chHist);
            break;
          }
          case 'basketball': {
            const [bOpen, bSt, bHist] = await Promise.all([
              listOpenBasketballRooms(12).catch(() => [] as BasketballOpenRoomItem[]),
              fetchBasketballLifetimeStats(user.id).catch(() => null),
              fetchBasketballMatchHistory(user.id, 10).catch(() => [] as BasketballMatchHistoryItem[]),
            ]);
            setBbOpenRooms(bOpen);
            setBbStats(bSt);
            setBbHistory(bHist);
            break;
          }
          case 'squid': {
            const [sOpen, sSt, sHist] = await Promise.all([
              listOpenSquidRooms(12).catch(() => [] as SquidOpenRoomItem[]),
              fetchSquidLifetimeStats(user.id).catch(() => null),
              fetchSquidMatchHistory(user.id, 10).catch(() => [] as SquidMatchHistoryItem[]),
            ]);
            setSqOpenRooms(sOpen);
            setSqStats(sSt);
            setSqHistory(sHist);
            break;
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  const loadHub = useCallback(async () => {
    await loadTabData(activeTab, true);
  }, [activeTab, loadTabData]);

  useEffect(() => {
    void loadTabData(activeTab, false);
  }, [activeTab, loadTabData]);

  // Hızlı Maç kuyruğu temizliği + Realtime kaçırılırsa polling yedeklemesi
  useEffect(() => {
    if (!quickMatching || !user) return;
    const startedAt = Date.now() - 5000;
    let cancelled = false;
    const poll = window.setInterval(() => {
      void fetchMyActiveChessMatches(user.id)
        .then((list) => {
          if (cancelled) return;
          const found = list.find(
            (m) =>
              m.mode === 'quick' &&
              m.status === 'active' &&
              Date.parse(m.created_at) >= startedAt
          );
          if (found) {
            setQuickMatching(false);
            navigate(`/games/chess/${found.id}`);
          }
        })
        .catch(() => {});
    }, 3500);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      void cancelQuickChessMatch().catch(() => {});
    };
  }, [quickMatching, user, navigate]);

  useEffect(() => {
    if (!inviteForGame || !user) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (!cancelled) setSearchResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [inviteForGame, searchQuery, user]);

  const handleInviteFriend = async (target: ProfileSummary) => {
    if (!user || !inviteForGame || sendingInviteId) return;
    setSendingInviteId(target.id);
    try {
      const convId = await createOrGetDirectConversation(target.id);
      if (inviteForGame === 'billiards') {
        const match = await supabaseBilliardsTransport.createInvite(target.id, convId);
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🎱 @${profile?.username || 'reka'} seni 1v1 3D Bilardo maçına davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'billiards_invite',
              matchId: match.id,
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              inviterName: profile?.display_name || 'Oyuncu',
              opponentId: target.id,
              opponentUsername: target.username,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/billiards/${match.id}`);
      } else if (inviteForGame === 'chess') {
        const match = await createChessInvite({
          opponentId: target.id,
          timeControlSeconds: chessTimeControl,
          conversationId: convId,
          isPublic: true,
        });
        const tcLabel =
          chessTimeControl === 0 ? 'Süresiz' : `${Math.round(chessTimeControl / 60)} dk`;
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `♟️ @${profile?.username || 'reka'} seni 1v1 3D Satranç maçına (${tcLabel}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'chess_invite',
              matchId: match.id,
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              timeControlLabel: tcLabel,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/chess/${match.id}`);
      } else if (inviteForGame === 'backgammon') {
        const match = await createBackgammonInvite({
          opponentId: target.id,
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🎲 @${profile?.username || 'reka'} seni 1v1 Çevrim İçi Tavla maçına (#${match.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'backgammon_invite',
              matchId: match.id,
              roomCode: match.room_code,
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/backgammon/${match.id}`);
      } else if (inviteForGame === 'uno') {
        const room = await createUnoRoom({
          mode: 'private',
          maxPlayers: unoMaxPlayers,
          targetScore: unoTargetScore,
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🃏 @${profile?.username || 'reka'} seni çevrim içi UNO masasına (#${room.room_code}) davet etti!`,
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
        setInviteForGame(null);
        navigate(`/games/uno/${room.id}`);
      } else if (inviteForGame === 'hangman') {
        const topicName =
          hmTopicPref === 'random' ? 'Rastgele Konu' : getHangmanTopicMeta(hmTopicPref).name;
        const room = await createHangmanRoom({
          mode: 'private',
          maxPlayers: hmMaxPlayers,
          totalRounds: hmTotalRounds,
          topicId: hmTopicPref,
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🪢 @${profile?.username || 'reka'} seni Adam Asmaca 3D yarışına (#${room.room_code} · ${topicName}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'hangman_invite',
              roomId: room.id,
              roomCode: room.room_code,
              topicName,
              totalRounds: room.total_rounds,
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/hangman/${room.id}`);
      } else if (inviteForGame === 'vampire') {
        const room = await createVampireRoom({
          mode: 'friends',
          maxPlayers: vvMaxPlayers,
          settings: {
            maxPlayers: vvMaxPlayers,
            isPrivate: true,
            vampireKillRule: vvKillRule,
          },
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🦇 @${profile?.username || 'reka'} seni Vampir Köylü 3D oyununa (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'vampire_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              playerCount: 1,
              maxPlayers: room.max_players,
              mode: room.mode,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/vampire/${room.id}`);
      } else if (inviteForGame === 'whoami') {
        const match = await createWhoAmIMatch({
          mode: 'invite',
          opponentId: target.id,
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `❓ @${profile?.username || 'reka'} seni Ben Kimim? 3D maçına (#${match.room_code} · Tablo #${match.board_id}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'whoami_invite',
              matchId: match.id,
              roomCode: match.room_code,
              boardId: match.board_id,
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/whoami/${match.id}`);
      } else if (inviteForGame === 'liarcafe') {
        const room = await createLiarCafeRoom({
          mode: 'private',
          maxPlayers: lcMaxPlayers,
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `💣 @${profile?.username || 'reka'} seni Yalancı Kahvehane 3D masasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'liarcafe_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/liarcafe/${room.id}`);
      } else if (inviteForGame === 'drawguess') {
        const room = await createDrawGuessRoom({
          settings: {
            maxPlayers: 8,
            targetScore: 120,
            isPublic: false,
            language: 'tr',
            drawSeconds: 80,
            totalRounds: 3,
            categoryIds: DRAWGUESS_DEFAULT_CATEGORY_IDS,
          },
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🎨 @${profile?.username || 'reka'} seni Çiz ve Tahmin odasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'drawguess_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              categoryCount: room.category_ids.length,
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/drawguess/${room.id}`);
      } else if (inviteForGame === 'mole') {
        const room = await createMoleRoom({
          maxPlayers: 6,
          moleCount: 1,
          gameMode: 'classic',
          visibility: 'private',
          categoryIds: ['genel', 'hayvanlar', 'yemekler', 'meslekler', 'teknoloji', 'minecraft'],
          clueSeconds: 35,
          discussionSeconds: 90,
          votingSeconds: 35,
          maxRounds: 3,
        });
        await invitePlayerToMoleRoom(
          room.id,
          room.room_code,
          target.id,
          user.id,
          profile?.display_name || profile?.username || 'Reka',
          profile?.username || 'reka',
          room.game_mode,
          room.category_ids.length
        );
        setInviteForGame(null);
        navigate(`/games/mole/${room.id}`);
      } else if (inviteForGame === 'emojiguess') {
        const room = await createEmojiGuessRoom({
          maxPlayers: 8,
          visibility: 'private',
          categoryIds: ['genel', 'hayvanlar', 'yemekler', 'turk_filmleri', 'yabanci_filmler', 'anime', 'deyimler_ifadeler'],
          turnSeconds: 60,
          totalRounds: 3,
          difficulty: 'all',
          targetScore: 0,
        });
        await invitePlayerToEmojiGuessRoom(
          room.id,
          room.room_code,
          target.id,
          user.id,
          profile?.display_name || profile?.username || 'Reka',
          profile?.username || 'reka',
          room.category_ids.length,
          room.max_players
        );
        setInviteForGame(null);
        navigate(`/games/emojiguess/${room.id}`);
      } else if (inviteForGame === 'bowling') {
        const room = await createBowlingRoom({
          settings: {
            gameMode: 'classic',
            hallTheme: 'modern',
            maxPlayers: 4,
            visibility: 'private',
            totalFrames: 10,
            teamMode: false,
          },
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🎳 @${profile?.username || 'reka'} seni Reka 3D Bowling salonuna (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'bowling_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              hallTheme: room.hall_theme,
              totalFrames: room.total_frames,
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/bowling/${room.id}`);
      } else if (inviteForGame === 'jenga') {
        const room = await createJengaRoom({
          settings: {
            gameMode: 'classic',
            maxPlayers: 4,
            visibility: 'private',
          },
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🪵 @${profile?.username || 'reka'} seni Reka 3D Jenga masasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'jenga_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/jenga/${room.id}`);
      } else if (inviteForGame === 'minigolf') {
        const room = await createMinigolfRoom({
          settings: {
            course: 'grand_tour',
            holeCount: 9,
            maxPlayers: 6,
            visibility: 'private',
          },
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `⛳ @${profile?.username || 'reka'} seni Reka 3D Mini Golf (9 Delik) maçına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'minigolf_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              holeCount: room.hole_count,
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/minigolf/${room.id}`);
      } else if (inviteForGame === 'chaos') {
        const room = await createChaosRoom({
          settings: {
            roundCount: 3,
            maxPlayers: 30,
            selectedMapId: 0,
            visibility: 'private',
          },
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `👑 @${profile?.username || 'reka'} seni REKA KAOS PARKURU (3 Tur · 30 Harita) turnuvasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'chaos_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              roundCount: room.round_count,
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/chaos/${room.id}`);
      } else if (inviteForGame === 'basketball') {
        const room = await createBasketballRoom({
          settings: {
            mode: 'match_2v2',
            courtId: 'modern_arena',
            maxPlayers: 4,
            shotQuota: 10,
            winRule: 'score_15',
            seriesLength: 1,
            visibility: 'private',
          },
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🏀 @${profile?.username || 'reka'} seni Basketbol Düellosu (2v2 3D Maç) odasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'basketball_invite',
              roomId: room.id,
              roomCode: room.room_code,
              mode: room.mode,
              courtId: room.court_id,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/basketball/${room.id}`);
      } else if (inviteForGame === 'squid') {
        const room = await createSquidRoom({
          settings: {
            mode: 'multiplayer_20plus',
            capacity: 50,
            fillBots: true,
            botDifficulty: 'normal',
            includeDdakji: true,
            visibility: 'private',
          },
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `○△□ @${profile?.username || 'reka'} seni Squid Game Sezon 1 Turnuvasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'squid_invite',
              roomId: room.id,
              roomCode: room.room_code,
              capacity: room.capacity,
              humanCount: 1,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
            },
          },
        });
        setInviteForGame(null);
        navigate(`/games/squid/${room.id}`);
      } else {
        const room = await createTruthDareRoom({
          maxPlayers: tdMaxPlayers,
          settings: { maxPlayers: tdMaxPlayers, totalRounds: tdRounds },
          inviteUserIds: [target.id],
          conversationId: convId,
        });
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'text',
          body: `🍾 @${profile?.username || 'reka'} seni Doğruluk mu Cesaret mi? 3D masasına (#${room.room_code}) davet etti!`,
          metadata: {
            reka_game_card: {
              kind: 'truthdare_invite',
              roomId: room.id,
              roomCode: room.room_code,
              hostName: profile?.display_name || profile?.username || 'Reka',
              inviterId: user.id,
              inviterUsername: profile?.username || 'reka',
              playerCount: 1,
              maxPlayers: room.max_players,
            },
          },
        }).catch(() => {});
        setInviteForGame(null);
        navigate(`/games/truthdare/${room.id}`);
      }
    } catch (err) {
      showToast(
        inviteForGame === 'billiards'
          ? formatBilliardsErrorMessage(err)
          : inviteForGame === 'chess'
            ? formatChessErrorMessage(err)
            : inviteForGame === 'backgammon'
              ? formatBackgammonErrorMessage(err)
              : inviteForGame === 'uno'
                ? formatUnoErrorMessage(err)
                : inviteForGame === 'hangman'
                  ? formatHangmanErrorMessage(err)
                  : inviteForGame === 'vampire'
                    ? formatVampireErrorMessage(err)
                    : inviteForGame === 'whoami'
                      ? formatWhoAmIErrorMessage(err)
                      : inviteForGame === 'liarcafe'
                        ? formatLiarCafeErrorMessage(err)
                        : inviteForGame === 'drawguess'
                          ? formatDrawGuessErrorMessage(err)
                          : formatTruthDareErrorMessage(err)
      );
    } finally {
      setSendingInviteId(null);
    }
  };

  const handleJoinDrawGuessByCode = async () => {
    const clean = dgCodeInput.trim().toUpperCase();
    if (!clean || dgBusy) return;
    setDgBusy(true);
    try {
      const room = await joinDrawGuessRoom({ roomCode: clean });
      setDgCodeInput('');
      navigate(`/games/drawguess/${room.id}`);
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    } finally {
      setDgBusy(false);
    }
  };

  const handleJoinRandomDrawGuess = async () => {
    if (dgBusy) return;
    setDgBusy(true);
    try {
      const room = await joinRandomDrawGuessRoom();
      navigate(`/games/drawguess/${room.id}`);
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    } finally {
      setDgBusy(false);
    }
  };

  const handleJoinRandomMole = async () => {
    if (moleBusy) return;
    setMoleBusy(true);
    try {
      const room = await joinRandomMoleRoom();
      navigate(`/games/mole/${room.id}`);
    } catch (err) {
      showToast(formatMoleErrorMessage(err));
    } finally {
      setMoleBusy(false);
    }
  };

  const handleJoinMoleByCode = async () => {
    const clean = moleCodeInput.trim().toUpperCase();
    if (!clean || moleBusy) return;
    setMoleBusy(true);
    try {
      const room = await joinMoleRoom({ roomCode: clean });
      setMoleCodeInput('');
      navigate(`/games/mole/${room.id}`);
    } catch (err) {
      showToast(formatMoleErrorMessage(err));
    } finally {
      setMoleBusy(false);
    }
  };

  const handleJoinRandomEmojiGuess = async () => {
    if (egBusy) return;
    setEgBusy(true);
    try {
      const room = await joinRandomEmojiGuessRoom();
      navigate(`/games/emojiguess/${room.id}`);
    } catch (err) {
      showToast(formatEmojiGuessErrorMessage(err));
    } finally {
      setEgBusy(false);
    }
  };

  const handleJoinEmojiGuessByCode = async () => {
    const clean = egCodeInput.trim().toUpperCase();
    if (!clean || egBusy) return;
    setEgBusy(true);
    try {
      const room = await joinEmojiGuessRoom({ roomCode: clean });
      setEgCodeInput('');
      navigate(`/games/emojiguess/${room.id}`);
    } catch (err) {
      showToast(formatEmojiGuessErrorMessage(err));
    } finally {
      setEgBusy(false);
    }
  };

  const handleCreateLiarCafeRoom = async (mode: 'open' | 'private') => {
    if (lcBusy) return;
    setLcBusy(true);
    try {
      const room = await createLiarCafeRoom({
        mode,
        maxPlayers: lcMaxPlayers,
      });
      navigate(`/games/liarcafe/${room.id}`);
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
    } finally {
      setLcBusy(false);
    }
  };

  const handleJoinLiarCafeByCode = async () => {
    const clean = lcCodeInput.trim().toUpperCase();
    if (!clean || lcJoinBusy) return;
    setLcJoinBusy(true);
    try {
      const room = await joinLiarCafeRoom({ roomCode: clean });
      setLcCodeInput('');
      navigate(`/games/liarcafe/${room.id}`);
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
    } finally {
      setLcJoinBusy(false);
    }
  };

  const handleCreateTruthDareRoom = async () => {
    if (tdBusy) return;
    setTdBusy(true);
    try {
      const room = await createTruthDareRoom({
        maxPlayers: tdMaxPlayers,
        settings: { maxPlayers: tdMaxPlayers, totalRounds: tdRounds },
      });
      navigate(`/games/truthdare/${room.id}`);
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setTdBusy(false);
    }
  };

  const handleJoinTruthDareByCode = async () => {
    const clean = tdCodeInput.trim().toUpperCase();
    if (!clean || tdJoinBusy) return;
    setTdJoinBusy(true);
    try {
      const room = await joinTruthDareRoom({ roomCode: clean });
      setTdCodeInput('');
      navigate(`/games/truthdare/${room.id}`);
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setTdJoinBusy(false);
    }
  };

  const handleQuickWhoAmI = async () => {
    if (waBusy) return;
    setWaBusy(true);
    try {
      const m = await findQuickWhoAmIMatch();
      navigate(`/games/whoami/${m.id}`);
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setWaBusy(false);
    }
  };

  const handleCreateWhoAmIPrivate = async () => {
    if (waBusy) return;
    setWaBusy(true);
    try {
      const m = await createWhoAmIMatch({ mode: 'private' });
      navigate(`/games/whoami/${m.id}`);
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setWaBusy(false);
    }
  };

  const handleJoinWhoAmIByCode = async () => {
    const clean = waCodeInput.trim().toUpperCase();
    if (!clean || waJoinBusy) return;
    setWaJoinBusy(true);
    try {
      const m = await joinWhoAmIByCode(clean);
      setWaCodeInput('');
      navigate(`/games/whoami/${m.id}`);
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setWaJoinBusy(false);
    }
  };

  const handleQuickVampireMatch = async () => {
    if (vvBusy) return;
    setVvBusy(true);
    try {
      const room = await findQuickVampireMatch();
      navigate(`/games/vampire/${room.id}`);
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setVvBusy(false);
    }
  };

  const handleCreateVampireRoom = async (mode: 'private' | 'friends') => {
    if (vvBusy) return;
    setVvBusy(true);
    try {
      const room = await createVampireRoom({
        mode,
        maxPlayers: vvMaxPlayers,
        settings: {
          maxPlayers: vvMaxPlayers,
          isPrivate: mode === 'private',
          vampireKillRule: vvKillRule,
        },
      });
      navigate(`/games/vampire/${room.id}`);
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setVvBusy(false);
    }
  };

  const handleJoinVampireByCode = async () => {
    const clean = vvCodeInput.trim().toUpperCase();
    if (!clean || vvJoinBusy) return;
    setVvJoinBusy(true);
    try {
      const room = await joinVampireRoom({ roomCode: clean });
      setVvCodeInput('');
      navigate(`/games/vampire/${room.id}`);
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setVvJoinBusy(false);
    }
  };

  const handleCreateHangmanRoom = async (mode: 'open' | 'private') => {
    if (hmCreateBusy) return;
    setHmCreateBusy(true);
    try {
      const room = await createHangmanRoom({
        mode,
        maxPlayers: hmMaxPlayers,
        totalRounds: hmTotalRounds,
        topicId: hmTopicPref,
      });
      navigate(`/games/hangman/${room.id}`);
    } catch (err) {
      showToast(formatHangmanErrorMessage(err));
    } finally {
      setHmCreateBusy(false);
    }
  };

  const handleJoinHangmanByCode = async () => {
    const clean = hmCodeInput.trim().toUpperCase();
    if (!clean || hmJoinBusy) return;
    setHmJoinBusy(true);
    try {
      const room = await joinHangmanRoom({ roomCode: clean });
      setHmCodeInput('');
      navigate(`/games/hangman/${room.id}`);
    } catch (err) {
      showToast(formatHangmanErrorMessage(err));
    } finally {
      setHmJoinBusy(false);
    }
  };

  const handleCreateUnoRoom = async (mode: 'open' | 'private') => {
    if (unoCreateBusy) return;
    setUnoCreateBusy(true);
    try {
      const room = await createUnoRoom({
        mode,
        maxPlayers: unoMaxPlayers,
        targetScore: unoTargetScore,
      });
      navigate(`/games/uno/${room.id}`);
    } catch (err) {
      showToast(formatUnoErrorMessage(err));
    } finally {
      setUnoCreateBusy(false);
    }
  };

  const handleJoinUnoByCode = async () => {
    const clean = unoCodeInput.trim().toUpperCase();
    if (!clean || unoJoinBusy) return;
    setUnoJoinBusy(true);
    try {
      const room = await joinUnoRoom({ roomCode: clean });
      setUnoCodeInput('');
      navigate(`/games/uno/${room.id}`);
    } catch (err) {
      showToast(formatUnoErrorMessage(err));
    } finally {
      setUnoJoinBusy(false);
    }
  };

  const handleOpenBackgammonMatch = async () => {
    if (bgOpenBusy) return;
    setBgOpenBusy(true);
    try {
      const res = await findOrCreateOpenBackgammonMatch();
      navigate(`/games/backgammon/${res.match.id}`);
    } catch (err) {
      showToast(formatBackgammonErrorMessage(err));
    } finally {
      setBgOpenBusy(false);
    }
  };

  const handleJoinBackgammonByCode = async () => {
    const clean = bgCodeInput.trim().toUpperCase();
    if (!clean || bgJoinBusy) return;
    setBgJoinBusy(true);
    try {
      const match = await joinBackgammonRoom({ roomCode: clean });
      setBgCodeInput('');
      navigate(`/games/backgammon/${match.id}`);
    } catch (err) {
      showToast(formatBackgammonErrorMessage(err));
    } finally {
      setBgJoinBusy(false);
    }
  };

  const handleToggleQuickChess = async () => {
    if (quickMatching) {
      setQuickMatching(false);
      await cancelQuickChessMatch().catch(() => {});
      showToast('Hızlı maç araması iptal edildi.');
      return;
    }
    const quickTc: Exclude<ChessTimeControlSeconds, 0> =
      chessTimeControl === 0 ? 300 : chessTimeControl;
    setQuickMatching(true);
    try {
      const res = await findOrCreateQuickChessMatch(quickTc);
      if (res.matched && res.match) {
        setQuickMatching(false);
        navigate(`/games/chess/${res.match.id}`);
      } else {
        showToast(`${Math.round(quickTc / 60)} dk hızlı maç için uygun rakip aranıyor...`);
      }
    } catch (err) {
      setQuickMatching(false);
      showToast(formatChessErrorMessage(err));
    }
  };

  return (
    <MainLayout>
      <div className="reka-games-page">
        <header className="reka-games-header">
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate(-1)}
            aria-label="Geri"
          >
            <ArrowLeft size={21} />
          </button>
          <div className="reka-games-header-title">
            <Gamepad2 size={20} />
            <h1>Oyun Merkezi</h1>
          </div>
          <span className="reka-games-badge">19 Canlı Oyun</span>
        </header>

        {/* Öne Çıkan Amiral Gemisi: REKA VELOCITY 3D Online Arcade Araba Yarışı */}
        <div style={{ padding: '12px 12px 2px' }}>
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 18,
              background:
                'linear-gradient(135deg, #0b071e 0%, #3b0764 52%, #831843 100%)',
              border: '1.5px solid rgba(192, 132, 252, 0.55)',
              boxShadow: '0 10px 28px rgba(109, 40, 217, 0.28)',
              color: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 200, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(192, 132, 252, 0.25)',
                    border: '1px solid #c084fc',
                    fontSize: 10.5,
                    fontWeight: 800,
                    color: '#f3e8ff',
                  }}
                >
                  YENİ · 2–10 OYUNCU ONLINE 3D
                </span>
                <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700 }}>
                  40 Araç · 20 Harita · 8 Mod
                </span>
              </div>
              <strong style={{ display: 'block', fontSize: 16.5, fontStyle: 'italic', fontWeight: 900 }}>
                🏎️ REKA VELOCITY 3D — Online Arcade Araba Yarışı
              </strong>
              <span style={{ fontSize: 12, color: '#e2e8f0' }}>
                3D Siber Garaj, gerçek süspansiyon & drift fiziği, nitro, dereceli lig ve arkadaşlarla canlı yarış!
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => navigate('/games/racing')}
                style={{
                  padding: '10px 16px',
                  borderRadius: 12,
                  border: '1px solid #f0abfc',
                  background: 'linear-gradient(135deg, #7c3aed, #db2777)',
                  color: '#fff',
                  fontWeight: 900,
                  fontSize: 12.5,
                  fontStyle: 'italic',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Play size={15} fill="currentColor" />
                <span>3D GARAJA GİR</span>
              </button>
            </div>
          </div>

          {/* Öne Çıkan Amiral Gemisi #2: REKA KAOS PARKURU (Botlarla & 1–30 Online) */}
          <div
            style={{
              marginTop: 10,
              padding: '13px 15px',
              borderRadius: 18,
              background:
                'linear-gradient(135deg, #1b0b4b 0%, #7c3aed 48%, #ff3fa4 100%)',
              border: '1.5px solid rgba(255, 225, 77, 0.72)',
              boxShadow: '0 8px 22px rgba(219, 39, 119, 0.25)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 190, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#ffe14d',
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: '#1b0b4b',
                  }}
                >
                  30 HARİTA · 1–30 OYUNCU
                </span>
                <span style={{ fontSize: 11, color: '#fde68a', fontWeight: 700 }}>
                  Botlu & Online Eleme
                </span>
              </div>
              <strong style={{ display: 'block', fontSize: 16, fontWeight: 900 }}>
                👑 REKA KAOS PARKURU — 3D Parti Eleme Yarışı
              </strong>
              <span style={{ fontSize: 12, color: '#f8fafc' }}>
                Botlarla tek tıkla 16/30 kişilik turnuva başlat veya arkadaşlarınla DM’den yarış!
              </span>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigate('/games/chaos/practice?mode=bots&bots=15&rounds=3')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid #1b0b4b',
                  background: '#ffe14d',
                  color: '#1b0b4b',
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Play size={14} fill="currentColor" />
                <span>🤖 Botlarla Oyna</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/games/chaos/new')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.6)',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                👑 Stüdyo & Oda
              </button>
            </div>
          </div>

          {/* Öne Çıkan Amiral Gemisi #3: REKA BASKETBOL DÜELLOSU 3D */}
          <div
            style={{
              marginTop: 10,
              padding: '13px 15px',
              borderRadius: 18,
              background:
                'linear-gradient(135deg, #0d224a 0%, #1d4ed8 46%, #ea580c 100%)',
              border: '1.5px solid rgba(255, 225, 77, 0.72)',
              boxShadow: '0 8px 22px rgba(234, 88, 12, 0.25)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 190, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#ffe14d',
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: '#0d224a',
                  }}
                >
                  YENİ · 5 SAHA · POTAYA ATIŞ & 2v2
                </span>
              </div>
              <strong style={{ display: 'block', fontSize: 16, fontWeight: 900 }}>
                🏀 REKA BASKETBOL DÜELLOSU 3D
              </strong>
              <span style={{ fontSize: 12, color: '#f8fafc' }}>
                Gerçek top & file fiziği, 12 özel çalım, 8 smaç, pas/alley-oop, blok ve 2v2 online maç!
              </span>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigate('/games/basketball/practice?mode=match_2v2&court=modern_arena&bots=3')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid #0d224a',
                  background: '#ffe14d',
                  color: '#0d224a',
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Play size={14} fill="currentColor" />
                <span>🏀 Hızlı 2v2</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/games/basketball/new')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.6)',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                🎯 Modlar & Stüdyo
              </button>
            </div>
          </div>

          {/* Öne Çıkan Amiral Gemisi #4: REKA SQUID GAME SEASON 1 TOURNAMENT */}
          <div
            style={{
              marginTop: 10,
              padding: '13px 15px',
              borderRadius: 18,
              background: 'linear-gradient(135deg, #064e3b 0%, #0c6b58 46%, #e11d64 100%)',
              border: '1.5px solid rgba(253, 164, 175, 0.8)',
              boxShadow: '0 8px 22px rgba(225, 29, 100, 0.28)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 190, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#ffe14d',
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: '#0b1428',
                  }}
                >
                  YENİ · 7 ETAP · 20–456 OYUNCU
                </span>
              </div>
              <strong style={{ display: 'block', fontSize: 16, fontWeight: 900 }}>
                ○ △ □ REKA SQUID GAME — SEZON 1 TURNUVASI
              </strong>
              <span style={{ fontSize: 12, color: '#f8fafc' }}>
                Yatakhane, Ddakji, Kırmızı/Yeşil Işık, Dalgona, Halat Çekme, Misket, Cam Köprü & Final!
              </span>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigate('/games/squid/practice?capacity=50&difficulty=normal&ddakji=1')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid #0b1428',
                  background: '#ffe14d',
                  color: '#0b1428',
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Play size={14} fill="currentColor" />
                <span>🤖 Botlarla Oyna</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/games/squid/new')}
                style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.6)',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                ○△□ 20+ Online & Ayarlar
              </button>
            </div>
          </div>
        </div>

        {/* Oyun Seçim Sekmeleri (5×2) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: 5,
            padding: '12px 12px 0',
          }}
        >
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'billiards' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('billiards')}
          >
            <span>🎱 Bilardo</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'chess' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('chess')}
          >
            <span>♟️ Satranç</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'backgammon' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('backgammon')}
          >
            <span>🎲 Tavla</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'uno' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('uno')}
          >
            <span>🃏 UNO</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'hangman' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('hangman')}
          >
            <span>🪢 Asmaca</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'vampire' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('vampire')}
          >
            <span>🦇 Vampir</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'whoami' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('whoami')}
          >
            <span>❓ Ben Kimim</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'truthdare' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('truthdare')}
          >
            <span>🍾 D/C 3D</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'liarcafe' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('liarcafe')}
          >
            <span>💣 Kahvehane</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'drawguess' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('drawguess')}
          >
            <span>🎨 Çiz/Tahmin</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'mole' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('mole')}
          >
            <span>🕵️ Köstebek</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'emojiguess' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('emojiguess')}
          >
            <span>😎 Emoji</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'bowling' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('bowling')}
          >
            <span>🎳 Bowling</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'jenga' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('jenga')}
          >
            <span>🪵 Jenga</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'minigolf' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{ padding: '8px 2px', fontSize: '0.7rem' }}
            onClick={() => setActiveTab('minigolf')}
          >
            <span>⛳ Mini Golf</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'chaos' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{
              gridColumn: 'span 2',
              padding: '9px 4px',
              fontSize: '0.73rem',
              fontWeight: 900,
              background:
                activeTab === 'chaos'
                  ? 'linear-gradient(135deg, #ff3fa4, #7c3aed)'
                  : 'linear-gradient(135deg, rgba(255,63,164,0.14), rgba(124,58,237,0.14))',
              borderColor: activeTab === 'chaos' ? '#ffe14d' : 'rgba(255,63,164,0.45)',
              color: activeTab === 'chaos' ? '#ffffff' : undefined,
            }}
            onClick={() => setActiveTab('chaos')}
          >
            <span>👑 Kaos</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'basketball' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{
              gridColumn: 'span 1',
              padding: '9px 2px',
              fontSize: '0.71rem',
              fontWeight: 900,
              background:
                activeTab === 'basketball'
                  ? 'linear-gradient(135deg, #f97316, #dc2626)'
                  : 'linear-gradient(135deg, rgba(249,115,22,0.15), rgba(220,38,38,0.15))',
              borderColor: activeTab === 'basketball' ? '#ffe14d' : 'rgba(249,115,22,0.45)',
              color: activeTab === 'basketball' ? '#ffffff' : undefined,
            }}
            onClick={() => setActiveTab('basketball')}
          >
            <span>🏀</span>
          </button>
          <button
            type="button"
            className={`reka-bil-btn ${
              activeTab === 'squid' ? 'reka-bil-btn--primary' : 'reka-bil-btn--ghost'
            }`}
            style={{
              gridColumn: 'span 2',
              padding: '9px 4px',
              fontSize: '0.73rem',
              fontWeight: 900,
              background:
                activeTab === 'squid'
                  ? 'linear-gradient(135deg, #0c6b58, #e11d64)'
                  : 'linear-gradient(135deg, rgba(12,107,88,0.18), rgba(225,29,100,0.18))',
              borderColor: activeTab === 'squid' ? '#fda4af' : 'rgba(225,29,100,0.5)',
              color: activeTab === 'squid' ? '#ffffff' : undefined,
            }}
            onClick={() => setActiveTab('squid')}
          >
            <span>○△□ Squid S1</span>
          </button>
        </div>

        {toast && (
          <div className="reka-games-toast" role="status">
            {toast}
          </div>
        )}

        {activeTab === 'billiards' ? (
          <>
            {/* 3D Bilardo Kartı */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-games-hero-ball" aria-hidden="true">
                  <span>8</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">REKA ARENA · 8-TOP · YATAY 3D</span>
                  <h2>3D Bilardo (1v1)</h2>
                  <p>
                    Gerçekçi 3D falso fiziği, canlı sıra sistemi ve resmi 8-top kurallarıyla
                    arkadaşlarınla karşılıklı oyna.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => setInviteForGame('billiards')}
                >
                  <Users size={16} />
                  <span>Arkadaşla 1v1</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--secondary"
                  onClick={() => navigate('/games/billiards/practice')}
                >
                  <Play size={16} />
                  <span>Serbest Antrenman</span>
                </button>
              </div>
            </section>

            {/* Bilardo İstatistikleri */}
            <section className="reka-games-stats-grid" aria-label="Bilardo istatistiklerin">
              <div className="reka-games-stat-box">
                <Trophy size={16} />
                <strong>{billiardsStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Sparkles size={16} />
                <strong>{billiardsStats?.losses ?? 0}</strong>
                <span>Mağlubiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Flame size={16} />
                <strong>{billiardsStats?.current_streak ?? 0}</strong>
                <span>Güncel Seri</span>
              </div>
              <div className="reka-games-stat-box">
                <Clock size={16} />
                <strong>{billiardsStats?.best_streak ?? 0}</strong>
                <span>En İyi Seri</span>
              </div>
            </section>

            {/* Aktif Bilardo Maçları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>Aktif Bilardo Maçları &amp; Davetler</h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {billiardsMatches.length === 0 ? (
                <div className="reka-games-empty">
                  Bekleyen bilardo davetin veya devam eden 1v1 maçın yok.
                </div>
              ) : (
                <div className="reka-games-list">
                  {billiardsMatches.map((m) => {
                    const isIncoming = m.status === 'pending' && m.player2_id === user?.id;
                    const opp = m.player1_id === user?.id ? m.player2 : m.player1;
                    return (
                      <div key={m.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={opp?.avatar_url}
                          displayName={opp?.display_name || 'Oyuncu'}
                          username={opp?.username || 'reka'}
                          size={40}
                        />
                        <div className="reka-games-match-info">
                          <strong>@{opp?.username || 'oyuncu'}</strong>
                          <span>
                            {m.status === 'active'
                              ? `Canlı Maç · Skor ${m.player1_score}-${m.player2_score}`
                              : isIncoming
                                ? 'Sana 3D Bilardo daveti gönderdi'
                                : 'Davet onayı bekleniyor...'}
                          </span>
                        </div>
                        <div className="reka-games-match-cta">
                          {isIncoming ? (
                            <>
                              <button
                                type="button"
                                className="reka-bil-mini-accept"
                                onClick={() => {
                                  void supabaseBilliardsTransport
                                    .respondInvite(m.id, 'accept')
                                    .then(() => navigate(`/games/billiards/${m.id}`))
                                    .catch((e) => showToast(formatBilliardsErrorMessage(e)));
                                }}
                              >
                                <Check size={14} />
                                <span>Gir</span>
                              </button>
                              <button
                                type="button"
                                className="reka-bil-mini-decline"
                                onClick={() => {
                                  void supabaseBilliardsTransport
                                    .respondInvite(m.id, 'decline')
                                    .then(() => void loadHub())
                                    .catch(() => {});
                                }}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="reka-bil-mini-accept"
                              onClick={() => navigate(`/games/billiards/${m.id}`)}
                            >
                              <Play size={13} />
                              <span>{m.status === 'active' ? 'Devam Et' : 'Oda'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Bilardo Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Bilardo Maç Geçmişi</span>
                </h3>
              </div>
              {billiardsHistory.length === 0 ? (
                <div className="reka-games-empty">Tamamlanan 1v1 bilardo maçların burada saklanır.</div>
              ) : (
                <div className="reka-games-list">
                  {billiardsHistory.map((item) => {
                    const won = item.winner_id === user?.id;
                    const mins = Math.floor(item.duration_seconds / 60);
                    const secs = item.duration_seconds % 60;
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            @{item.opponent?.username || 'rakip'} · {item.player1_score}-
                            {item.player2_score}
                          </strong>
                          <span>
                            {formatWinReasonLabel(item.win_reason)} · {mins}dk {secs}sn · Faul{' '}
                            {item.player1_id === user?.id ? item.player1_fouls : item.player2_fouls}
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
      ) : activeTab === 'chess' ? (
          <>
            {/* 3D Satranç Kartı */}
            <section className="reka-games-hero-card reka-chess-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-chess-hero-emblem" aria-hidden="true">
                  <Crown size={28} />
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">REKA ARENA · SUNUCU DOĞRULAMALI 3D</span>
                  <h2>3D Satranç (1v1)</h2>
                  <p>
                    Eksiksiz FIDE kuralları (rok, en passant, terfi), sunucu kontrollü saatler ve
                    Elo puanıyla canlı satranç oyna.
                  </p>
                </div>
              </div>

              {/* Zaman Kontrolü Seçici */}
              <div className="reka-chess-tc-row" role="group" aria-label="Zaman kontrolü">
                {CHESS_TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.seconds}
                    type="button"
                    className={`reka-chess-tc-pill ${
                      chessTimeControl === tc.seconds ? 'is-active' : ''
                    }`}
                    onClick={() => setChessTimeControl(tc.seconds)}
                  >
                    {tc.shortLabel}
                  </button>
                ))}
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => void handleToggleQuickChess()}
                >
                  {quickMatching ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}
                  <span>{quickMatching ? 'Aranıyor (İptal)' : 'Hızlı Maç'}</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--secondary"
                  onClick={() => setInviteForGame('chess')}
                >
                  <Users size={15} />
                  <span>Arkadaşla 1v1</span>
                </button>
              </div>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => navigate('/games/chess/practice')}
              >
                <Play size={15} />
                <span>Serbest Tahta / Antrenman Modu</span>
              </button>
            </section>

            {/* Satranç İstatistikleri & Elo */}
            <section className="reka-games-stats-grid" aria-label="Satranç istatistiklerin">
              <div className="reka-games-stat-box">
                <Crown size={16} />
                <strong>{chessStats?.elo_rating ?? 1200}</strong>
                <span>Elo Puanı</span>
              </div>
              <div className="reka-games-stat-box">
                <Trophy size={16} />
                <strong>{chessStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Sparkles size={16} />
                <strong>
                  {chessStats?.losses ?? 0}/{chessStats?.draws ?? 0}
                </strong>
                <span>M / B</span>
              </div>
              <div className="reka-games-stat-box">
                <Flame size={16} />
                <strong>{chessStats?.current_streak ?? 0}</strong>
                <span>Seri</span>
              </div>
            </section>

            {/* Aktif Satranç Maçları & Gelen Davetler */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>Aktif Satranç Maçların &amp; Davetler</h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {chessMatches.length === 0 ? (
                <div className="reka-games-empty">
                  Aktif satranç maçın veya bekleyen davetin yok. Hızlı Maç başlat veya arkadaşını davet et!
                </div>
              ) : (
                <div className="reka-games-list">
                  {chessMatches.map((m) => {
                    const isIncoming = m.status === 'pending' && m.black_player_id === user?.id;
                    const opp = m.white_player_id === user?.id ? m.black_player : m.white_player;
                    const tcLabel =
                      m.time_control_seconds === 0
                        ? 'Süresiz'
                        : `${Math.round(m.time_control_seconds / 60)} dk`;
                    return (
                      <div key={m.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={opp?.avatar_url}
                          displayName={opp?.display_name || 'Oyuncu'}
                          username={opp?.username || 'reka'}
                          size={40}
                        />
                        <div className="reka-games-match-info">
                          <strong>@{opp?.username || 'oyuncu'}</strong>
                          <span>
                            {m.status === 'active'
                              ? `Canlı · ${tcLabel} · ${m.move_count} hamle`
                              : isIncoming
                                ? `Sana 3D Satranç daveti gönderdi (${tcLabel})`
                                : `Davet bekleniyor (${tcLabel})...`}
                          </span>
                        </div>
                        <div className="reka-games-match-cta">
                          {isIncoming ? (
                            <>
                              <button
                                type="button"
                                className="reka-bil-mini-accept"
                                onClick={() => {
                                  void respondChessInvite(m.id, 'accept')
                                    .then(() => navigate(`/games/chess/${m.id}`))
                                    .catch((e) => showToast(formatChessErrorMessage(e)));
                                }}
                              >
                                <Check size={14} />
                                <span>Gir</span>
                              </button>
                              <button
                                type="button"
                                className="reka-bil-mini-decline"
                                onClick={() => {
                                  void respondChessInvite(m.id, 'decline')
                                    .then(() => void loadHub())
                                    .catch(() => {});
                                }}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="reka-bil-mini-accept"
                              onClick={() => navigate(`/games/chess/${m.id}`)}
                            >
                              <Play size={13} />
                              <span>{m.status === 'active' ? 'Devam Et' : 'Oda'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* İzleyici Modu — Toplulukta Devam Eden Canlı Satranç Maçları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Eye size={15} />
                  <span>Canlı İzle (Topluluk Maçları)</span>
                </h3>
              </div>
              {livePublicChess.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an toplulukta canlı devam eden açık satranç maçı yok.
                </div>
              ) : (
                <div className="reka-games-list">
                  {livePublicChess.map((m) => (
                    <div key={m.id} className="reka-games-match-row">
                      <div className="reka-games-match-info">
                        <strong>
                          @{m.white_player?.username || 'beyaz'} vs @{m.black_player?.username || 'siyah'}
                        </strong>
                        <span>
                          {m.time_control_seconds === 0
                            ? 'Süresiz'
                            : `${Math.round(m.time_control_seconds / 60)} dk`}{' '}
                          · {m.move_count} hamle
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => navigate(`/games/chess/${m.id}`)}
                      >
                        <Eye size={13} />
                        <span>İzle</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Satranç Maç Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Satranç Maç Geçmişi</span>
                </h3>
              </div>
              {chessHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan satranç maçların ve tekrar izleme kayıtların burada görünür.
                </div>
              ) : (
                <div className="reka-games-list">
                  {chessHistory.map((item) => {
                    const isDraw = item.winner_id === null;
                    const won = item.winner_id === user?.id;
                    const delta =
                      item.white_player_id === user?.id
                        ? item.white_elo_delta
                        : item.black_elo_delta;
                    return (
                      <div
                        key={item.id}
                        className="reka-games-history-row"
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate(`/games/chess/${item.match_id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <span
                          className={`reka-games-res-pill ${
                            isDraw ? '' : won ? 'is-win' : 'is-loss'
                          }`}
                          style={isDraw ? { background: '#d9f1f7', color: '#26343e' } : undefined}
                        >
                          {isDraw ? 'B' : won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            @{item.opponent?.username || 'rakip'} ·{' '}
                            {delta >= 0 ? `+${delta}` : delta} Elo
                          </strong>
                          <span>
                            {formatChessEndReason(item.end_reason)} · {item.move_count} hamle
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'backgammon' ? (
          <>
            {/* Çevrim İçi Tavla Kartı */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-bg-hero-emblem" aria-hidden="true">
                  <Dices size={28} />
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">REKA ARENA · SUNUCU DOĞRULAMALI 1v1</span>
                  <h2>Çevrim İçi Tavla</h2>
                  <p>
                    Sunucuda üretilen adil zarlar, standart bar/kırma/toplama kuralları ve Mars /
                    Katmerli Mars puanlamasıyla canlı tavla oyna.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={bgOpenBusy}
                  onClick={() => void handleOpenBackgammonMatch()}
                >
                  {bgOpenBusy ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}
                  <span>{bgOpenBusy ? 'Eşleşiliyor...' : 'Açık Eşleşme'}</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--secondary"
                  onClick={() => setInviteForGame('backgammon')}
                >
                  <Users size={15} />
                  <span>Arkadaşla 1v1</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => navigate('/games/backgammon/practice')}
                >
                  <Play size={14} />
                  <span>Antrenman</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setBgRulesOpen(true)}
                >
                  <BookOpen size={14} />
                  <span>Tavla Kuralları</span>
                </button>
              </div>

              <div className="reka-bg-code-join-row">
                <input
                  type="text"
                  className="reka-bg-code-input"
                  value={bgCodeInput}
                  maxLength={8}
                  onChange={(e) => setBgCodeInput(e.target.value.toUpperCase())}
                  placeholder="ODA KODU (ÖR. TVL4K9)"
                  aria-label="Tavla oda kodu ile katıl"
                />
                <button
                  type="button"
                  className="reka-bil-mini-accept"
                  disabled={bgJoinBusy || !bgCodeInput.trim()}
                  onClick={() => void handleJoinBackgammonByCode()}
                >
                  {bgJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={13} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* Tavla İstatistikleri */}
            <section className="reka-games-stats-grid" aria-label="Tavla istatistiklerin">
              <div className="reka-games-stat-box">
                <Trophy size={16} />
                <strong>{bgStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Sparkles size={16} />
                <strong>{bgStats?.total_points ?? 0}</strong>
                <span>Puan</span>
              </div>
              <div className="reka-games-stat-box">
                <Crown size={16} />
                <strong>
                  {bgStats?.gammons ?? 0}/{bgStats?.backgammons ?? 0}
                </strong>
                <span>Mars / K.M.</span>
              </div>
              <div className="reka-games-stat-box">
                <Flame size={16} />
                <strong>{bgStats?.current_streak ?? 0}</strong>
                <span>Seri</span>
              </div>
            </section>

            {/* Aktif Tavla Odaları & Davetler */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>Aktif Tavla Odaların &amp; Davetler</h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {bgMatches.length === 0 ? (
                <div className="reka-games-empty">
                  Aktif tavla odan veya bekleyen davetin yok. Açık Eşleşme başlat veya arkadaşını davet et!
                </div>
              ) : (
                <div className="reka-games-list">
                  {bgMatches.map((m) => {
                    const isIncoming =
                      m.status === 'waiting' && m.mode === 'friend' && m.player2_id === user?.id;
                    const opp = m.player1_id === user?.id ? m.player2 : m.player1;
                    return (
                      <div key={m.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={opp?.avatar_url}
                          displayName={opp?.display_name || 'Rakip'}
                          username={opp?.username || 'reka'}
                          size={40}
                        />
                        <div className="reka-games-match-info">
                          <strong>
                            {opp ? `@${opp.username}` : `Açık Oda #${m.room_code}`}
                          </strong>
                          <span>
                            {m.status === 'active'
                              ? `Canlı · Toplanan ${m.borne_off_p1}-${m.borne_off_p2} · Seri ${m.player1_score}-${m.player2_score}`
                              : isIncoming
                                ? `Sana Tavla daveti gönderdi (#${m.room_code})`
                                : m.player2_id
                                  ? `Hazır onayı bekleniyor (#${m.room_code})`
                                  : `Rakip aranıyor (#${m.room_code})...`}
                          </span>
                        </div>
                        <div className="reka-games-match-cta">
                          {isIncoming ? (
                            <>
                              <button
                                type="button"
                                className="reka-bil-mini-accept"
                                onClick={() => {
                                  void respondBackgammonInvite(m.id, 'accept')
                                    .then(() => navigate(`/games/backgammon/${m.id}`))
                                    .catch((e) => showToast(formatBackgammonErrorMessage(e)));
                                }}
                              >
                                <Check size={14} />
                                <span>Gir</span>
                              </button>
                              <button
                                type="button"
                                className="reka-bil-mini-decline"
                                onClick={() => {
                                  void respondBackgammonInvite(m.id, 'decline')
                                    .then(() => void loadHub())
                                    .catch(() => {});
                                }}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="reka-bil-mini-accept"
                              onClick={() => navigate(`/games/backgammon/${m.id}`)}
                            >
                              <Play size={13} />
                              <span>{m.status === 'active' ? 'Devam Et' : 'Oda'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Açık Eşleşme Odaları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Tavla Odaları (Hemen Katıl)</span>
                </h3>
              </div>
              {bgOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık oda yok. Yukarıdan Açık Eşleşme ile ilk odayı sen açabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {bgOpenRooms.map((room) => (
                    <div key={room.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={room.host?.avatar_url}
                        displayName={room.host?.display_name || 'Oyuncu'}
                        username={room.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>@{room.host?.username || 'oyuncu'}</strong>
                        <span>
                          Açık Oda #{room.room_code} · {formatRelativeTurkishTime(room.created_at)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinBackgammonRoom({ matchId: room.id })
                            .then((joined) => navigate(`/games/backgammon/${joined.id}`))
                            .catch((e) => showToast(formatBackgammonErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Tavla Maç Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Tavla Maç Geçmişi</span>
                </h3>
              </div>
              {bgHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan çevrim içi tavla maçların burada saklanır.
                </div>
              ) : (
                <div className="reka-games-list">
                  {bgHistory.map((item) => {
                    const won = item.winner_id === user?.id;
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            @{item.opponent?.username || 'rakip'} ·{' '}
                            {won ? `+${item.points_awarded}` : `-${item.points_awarded}`} puan
                          </strong>
                          <span>
                            {formatBackgammonWinLabel(item.win_type, item.end_reason)} ·{' '}
                            {item.move_count} hamle
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'uno' ? (
          <>
            {/* Çevrim İçi Klasik UNO Kartı */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-uno-hero-emblem" aria-hidden="true">
                  <span>UNO</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">REKA ARENA · 2–6 OYUNCU · 108 KART</span>
                  <h2>Klasik UNO</h2>
                  <p>
                    Sunucu doğrulamalı gizli deste, +4 itiraz kuralı, UNO yakalama cezası ve 500
                    puan veya tek tur seçeneğiyle arkadaşlarınla oyna.
                  </p>
                </div>
              </div>

              {/* Oda Ayarları: Hedef Puan + Oyuncu Kapasitesi */}
              <div className="reka-chess-tc-row" role="group" aria-label="UNO tur modu">
                <button
                  type="button"
                  className={`reka-chess-tc-pill ${unoTargetScore === 500 ? 'is-active' : ''}`}
                  onClick={() => setUnoTargetScore(500)}
                >
                  500 Puan
                </button>
                <button
                  type="button"
                  className={`reka-chess-tc-pill ${unoTargetScore === 0 ? 'is-active' : ''}`}
                  onClick={() => setUnoTargetScore(0)}
                >
                  Tek Tur
                </button>
                {[2, 4, 6].map((cnt) => (
                  <button
                    key={`uno-max-${cnt}`}
                    type="button"
                    className={`reka-chess-tc-pill ${unoMaxPlayers === cnt ? 'is-active' : ''}`}
                    onClick={() => setUnoMaxPlayers(cnt)}
                  >
                    {cnt} Kişi
                  </button>
                ))}
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={unoCreateBusy}
                  onClick={() => void handleCreateUnoRoom('open')}
                >
                  {unoCreateBusy ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}
                  <span>Açık Oda Kur</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--secondary"
                  onClick={() => setInviteForGame('uno')}
                >
                  <Users size={15} />
                  <span>Arkadaşla UNO</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={unoCreateBusy}
                  onClick={() => void handleCreateUnoRoom('private')}
                >
                  <span>Özel Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => navigate('/games/uno/practice')}
                >
                  <span>Bot Antrenman</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setUnoRulesOpen(true)}
                >
                  <span>Kurallar</span>
                </button>
              </div>

              <div className="reka-bg-code-join-row">
                <input
                  type="text"
                  className="reka-bg-code-input"
                  value={unoCodeInput}
                  maxLength={8}
                  onChange={(e) => setUnoCodeInput(e.target.value.toUpperCase())}
                  placeholder="UNO ODA KODU (ÖR. UNO7K2)"
                  aria-label="UNO oda kodu ile katıl"
                />
                <button
                  type="button"
                  className="reka-bil-mini-accept"
                  disabled={unoJoinBusy || !unoCodeInput.trim()}
                  onClick={() => void handleJoinUnoByCode()}
                >
                  {unoJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={13} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* UNO İstatistikleri */}
            <section className="reka-games-stats-grid" aria-label="UNO istatistiklerin">
              <div className="reka-games-stat-box">
                <Trophy size={16} />
                <strong>{unoStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Sparkles size={16} />
                <strong>{unoStats?.total_points ?? 0}</strong>
                <span>Puan</span>
              </div>
              <div className="reka-games-stat-box">
                <Crown size={16} />
                <strong>{unoStats?.rounds_won ?? 0}</strong>
                <span>Kazanılan Tur</span>
              </div>
              <div className="reka-games-stat-box">
                <Flame size={16} />
                <strong>{unoStats?.current_streak ?? 0}</strong>
                <span>Seri</span>
              </div>
            </section>

            {/* Aktif UNO Odaların & Gelen Davetler */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>Aktif UNO Odaların &amp; Davetler</h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {unoRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Aktif UNO odan veya bekleyen davetin yok. Yukarıdan yeni oda kur veya açık odaya
                  katıl!
                </div>
              ) : (
                <div className="reka-games-list">
                  {unoRooms.map(({ room, myStatus, players: rPlayers }) => {
                    const joinedCnt = rPlayers.filter((p) => p.status === 'joined').length;
                    const hostP = rPlayers.find((p) => p.user_id === room.host_id)?.profile;
                    const isInvite = myStatus === 'invited' && room.status === 'waiting';
                    return (
                      <div key={room.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={hostP?.avatar_url}
                          displayName={hostP?.display_name || 'UNO'}
                          username={hostP?.username || 'uno'}
                          size={40}
                        />
                        <div className="reka-games-match-info">
                          <strong>
                            UNO #{room.room_code} · {joinedCnt}/{room.max_players} Oyuncu
                          </strong>
                          <span>
                            {room.status === 'playing'
                              ? `Canlı · ${room.round_number}. Tur`
                              : room.status === 'round_over'
                                ? `${room.round_number}. Tur tamamlandı`
                                : isInvite
                                  ? `@${hostP?.username || 'arkadaşın'} seni UNO’ya davet etti`
                                  : `Bekleme odası (${room.target_score === 0 ? 'Tek Tur' : '500 Puan'})`}
                          </span>
                        </div>
                        <div className="reka-games-match-cta">
                          {isInvite ? (
                            <>
                              <button
                                type="button"
                                className="reka-bil-mini-accept"
                                onClick={() => {
                                  void joinUnoRoom({ roomId: room.id })
                                    .then((joined) => navigate(`/games/uno/${joined.id}`))
                                    .catch((e) => showToast(formatUnoErrorMessage(e)));
                                }}
                              >
                                <Check size={14} />
                                <span>Katıl</span>
                              </button>
                              <button
                                type="button"
                                className="reka-bil-mini-decline"
                                onClick={() => {
                                  void declineUnoInvite(room.id)
                                    .then(() => void loadHub())
                                    .catch(() => {});
                                }}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="reka-bil-mini-accept"
                              onClick={() => navigate(`/games/uno/${room.id}`)}
                            >
                              <Play size={13} />
                              <span>{room.status === 'waiting' ? 'Oda' : 'Devam Et'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Açık UNO Odaları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık UNO Odaları</span>
                </h3>
              </div>
              {unoOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık UNO odası yok. Açık Oda Kur butonuyla ilk masayı açabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {unoOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oyuncu'}
                        username={openRoom.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>
                          @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu ·{' '}
                          {openRoom.target_score === 0 ? 'Tek Tur' : '500 Puan'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinUnoRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/uno/${joined.id}`))
                            .catch((e) => showToast(formatUnoErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* UNO Maç Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>UNO Maç Geçmişi</span>
                </h3>
              </div>
              {unoHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan çevrim içi UNO maçların burada saklanır.
                </div>
              ) : (
                <div className="reka-games-list">
                  {unoHistory.map((item) => {
                    const won = item.winner_id === user?.id;
                    const myEntry = item.results_json?.find((r) => r.user_id === user?.id);
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            Kazanan: @{item.winner?.username || 'oyuncu'} · {myEntry?.score ?? 0}p
                          </strong>
                          <span>
                            {item.player_ids.length} oyuncu · {item.rounds_played} tur ·{' '}
                            {item.target_score === 0 ? 'Tek Tur' : '500 Puan'}
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'hangman' ? (
          <>
            {/* 3D Adam Asmaca Kartı (20 Konu × 3.000 Kelime = 60.000 Kelime) */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-hm-hero-emblem" aria-hidden="true">
                  <span>🪢</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">
                    3D SAHNE · 20 KONU · 4.325 SEÇKİN KELİME · 5 KALP
                  </span>
                  <h2>Adam Asmaca 3D</h2>
                  <p>
                    Özenle seçilmiş, tamamı tahmin edilebilir gerçek Türkçe kelimeler ve popüler karakterler!
                    Herkes 5 kalp hakkıyla kendi tahtasında bağımsız çözer; ilk bitiren kazanır.
                  </p>
                </div>
              </div>

              {/* Konu Seçici (20 Konu + Rastgele) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <select
                  className="reka-bg-code-input"
                  style={{ width: '100%', textTransform: 'none', letterSpacing: 0 }}
                  value={hmTopicPref}
                  onChange={(e) => setHmTopicPref(e.target.value as HangmanTopicId | 'random')}
                  aria-label="Adam Asmaca 3D konusu seç"
                >
                  <option value="random">🎲 Rastgele Konu (20 Konu · 4.325 Seçkin Kelime)</option>
                  {HANGMAN_TOPICS.map((t, idx) => (
                    <option key={t.id} value={t.id}>
                      {idx + 1}. {t.emoji} {t.name} ({t.wordCount} kelime)
                    </option>
                  ))}
                </select>

                <div className="reka-chess-tc-row" role="group" aria-label="Oda kapasitesi ve tur">
                  {([1, 3, 5] as const).map((r) => (
                    <button
                      key={`hm-r-${r}`}
                      type="button"
                      className={`reka-chess-tc-pill ${hmTotalRounds === r ? 'is-active' : ''}`}
                      onClick={() => setHmTotalRounds(r)}
                    >
                      {r} Tur
                    </button>
                  ))}
                  {[2, 4, 6].map((cnt) => (
                    <button
                      key={`hm-p-${cnt}`}
                      type="button"
                      className={`reka-chess-tc-pill ${hmMaxPlayers === cnt ? 'is-active' : ''}`}
                      onClick={() => setHmMaxPlayers(cnt)}
                    >
                      {cnt} Kişi
                    </button>
                  ))}
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() =>
                    navigate(
                      `/games/hangman/practice?mode=bot_1v1&topic=${encodeURIComponent(hmTopicPref)}`
                    )
                  }
                >
                  <Play size={15} />
                  <span>3D Bot Yarışı</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--secondary"
                  onClick={() => setInviteForGame('hangman')}
                >
                  <Users size={15} />
                  <span>Arkadaşla Yarış</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={hmCreateBusy}
                  onClick={() => void handleCreateHangmanRoom('open')}
                >
                  {hmCreateBusy ? <Loader2 size={14} className="spin" /> : <span>Açık Oda</span>}
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() =>
                    navigate(
                      `/games/hangman/practice?mode=bot_4p&topic=${encodeURIComponent(hmTopicPref)}`
                    )
                  }
                >
                  <span>4 Kişilik Bot</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() =>
                    navigate(
                      `/games/hangman/practice?mode=solo&topic=${encodeURIComponent(hmTopicPref)}`
                    )
                  }
                >
                  <span>Tek Kişilik</span>
                </button>
              </div>

              <div className="reka-bg-code-join-row">
                <input
                  type="text"
                  className="reka-bg-code-input"
                  value={hmCodeInput}
                  maxLength={8}
                  onChange={(e) => setHmCodeInput(e.target.value.toUpperCase())}
                  placeholder="ODA KODU (ÖR. ASM7K2)"
                  aria-label="Adam Asmaca oda kodu ile katıl"
                />
                <button
                  type="button"
                  className="reka-bil-mini-accept"
                  disabled={hmJoinBusy || !hmCodeInput.trim()}
                  onClick={() => void handleJoinHangmanByCode()}
                >
                  {hmJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={13} />}
                  <span>Katıl</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ padding: '7px 10px' }}
                  onClick={() => setHmRulesOpen(true)}
                  aria-label="Kurallar"
                >
                  <BookOpen size={15} />
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            <section className="reka-games-stats-grid" aria-label="Adam Asmaca 3D istatistiklerin">
              <div className="reka-games-stat-box">
                <Trophy size={16} />
                <strong>{hmStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-box">
                <Sparkles size={16} />
                <strong>{hmStats?.total_points ?? 0}</strong>
                <span>Puan</span>
              </div>
              <div className="reka-games-stat-box">
                <Crown size={16} />
                <strong>{hmStats?.words_solved ?? 0}</strong>
                <span>Çözülen</span>
              </div>
              <div className="reka-games-stat-box">
                <Flame size={16} />
                <strong>{hmStats?.current_streak ?? 0}</strong>
                <span>Seri</span>
              </div>
            </section>

            {/* Aktif Odalar & Davetler */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>Aktif Adam Asmaca Odaların &amp; Davetler</h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {hmRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Aktif çevrim içi Adam Asmaca odan yok. Yukarıdan hemen 3D Bot Yarışı başlatabilir
                  veya arkadaşını davet edebilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {hmRooms.map(({ room, myStatus, players: rPlayers }) => {
                    const joinedCnt = rPlayers.filter((p) => p.status === 'joined').length;
                    const hostP = rPlayers.find((p) => p.user_id === room.host_id)?.profile;
                    const isInvite = myStatus === 'invited' && room.status === 'waiting';
                    const tName =
                      room.topic_id === 'random'
                        ? 'Rastgele Konu'
                        : getHangmanTopicMeta(room.topic_id).name;
                    return (
                      <div key={room.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={hostP?.avatar_url}
                          displayName={hostP?.display_name || '3D'}
                          username={hostP?.username || 'asmaca'}
                          size={40}
                        />
                        <div className="reka-games-match-info">
                          <strong>
                            #{room.room_code} · {tName} ({joinedCnt}/{room.max_players})
                          </strong>
                          <span>
                            {room.status === 'playing'
                              ? `Canlı · ${room.round_number}/${room.total_rounds}. Tur`
                              : isInvite
                                ? `@${hostP?.username || 'arkadaşın'} seni 3D yarışa davet etti`
                                : `Bekleme odası · ${room.total_rounds} Tur · 5 Kalp`}
                          </span>
                        </div>
                        <div className="reka-games-match-cta">
                          {isInvite ? (
                            <>
                              <button
                                type="button"
                                className="reka-bil-mini-accept"
                                onClick={() => {
                                  void joinHangmanRoom({ roomId: room.id })
                                    .then((joined) => navigate(`/games/hangman/${joined.id}`))
                                    .catch((e) => showToast(formatHangmanErrorMessage(e)));
                                }}
                              >
                                <Check size={14} />
                                <span>Katıl</span>
                              </button>
                              <button
                                type="button"
                                className="reka-bil-mini-decline"
                                onClick={() => {
                                  void declineHangmanInvite(room.id)
                                    .then(() => void loadHub())
                                    .catch(() => {});
                                }}
                              >
                                <X size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="reka-bil-mini-accept"
                              onClick={() => navigate(`/games/hangman/${room.id}`)}
                            >
                              <Play size={13} />
                              <span>{room.status === 'waiting' ? 'Oda' : 'Devam Et'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Açık Odalar */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Adam Asmaca 3D Odaları</span>
                </h3>
              </div>
              {hmOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık oda yok. Açık Oda butonuyla yeni yarış başlatabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {hmOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oyuncu'}
                        username={openRoom.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>
                          @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu ·{' '}
                          {openRoom.topic_id === 'random'
                            ? 'Rastgele Konu'
                            : getHangmanTopicMeta(openRoom.topic_id).name}{' '}
                          · {openRoom.total_rounds} Tur
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinHangmanRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/hangman/${joined.id}`))
                            .catch((e) => showToast(formatHangmanErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Geçmiş */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Adam Asmaca 3D Geçmişi</span>
                </h3>
              </div>
              {hmHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan çevrim içi Adam Asmaca 3D yarışların burada saklanır.
                </div>
              ) : (
                <div className="reka-games-list">
                  {hmHistory.map((item) => {
                    const won = item.winner_id === user?.id;
                    const myEntry = item.results_json?.find((r) => r.user_id === user?.id);
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            Kazanan: @{item.winner?.username || 'oyuncu'} · {myEntry?.score ?? 0}p
                          </strong>
                          <span>
                            {item.player_ids.length} oyuncu · {item.rounds_played} tur
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'vampire' ? (
          <>
            {/* Vampir Köylü 3D Hero Kartı */}
            <section className="reka-games-hero-card reka-vv-hub-hero">
              <div className="reka-games-hero-top">
                <div className="reka-vv-hero-emblem" aria-hidden="true">
                  <span>🦇</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">REKA 3D SOSYAL ÇIKARIM · 7–20 OYUNCU</span>
                  <h2>Vampir Köylü 3D</h2>
                  <p>
                    3D köy meydanında avatarınla gez, sesli sohbetle tartış! Vampirler gece ortak
                    karar veya oy fazlalığıyla tek hedef seçer, Doktor korur, Dedektif araştırır.
                  </p>
                </div>
              </div>

              {/* Hızlı Oda Tercihleri */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 10,
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>Kapasite:</span>
                {[7, 10, 12, 15, 20].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-chess-tc-pill ${vvMaxPlayers === cnt ? 'is-active' : ''}`}
                    onClick={() => setVvMaxPlayers(cnt)}
                  >
                    {cnt} Kişi
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 8,
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>Vampir Kuralı:</span>
                <button
                  type="button"
                  className={`reka-chess-tc-pill ${vvKillRule === 'majority' ? 'is-active' : ''}`}
                  onClick={() => setVvKillRule('majority')}
                >
                  Oy Fazlalığı
                </button>
                <button
                  type="button"
                  className={`reka-chess-tc-pill ${vvKillRule === 'consensus' ? 'is-active' : ''}`}
                  onClick={() => setVvKillRule('consensus')}
                >
                  Ortak Karar
                </button>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={vvBusy}
                  onClick={() => void handleQuickVampireMatch()}
                >
                  {vvBusy ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}
                  <span>Hızlı Maç</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={vvBusy}
                  onClick={() => void handleCreateVampireRoom('private')}
                >
                  <Crown size={15} />
                  <span>Özel Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setInviteForGame('vampire')}
                >
                  <Send size={15} />
                  <span>Arkadaşlarla Oyna</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setVvRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={vvCodeInput}
                  onChange={(e) => setVvCodeInput(e.target.value.toUpperCase())}
                  placeholder="Oda kodu gir (örn: VK4827)"
                  maxLength={10}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 38,
                    padding: '0 12px',
                    borderRadius: 11,
                    border: '1px solid rgba(147,197,253,0.32)',
                    background: 'rgba(15,23,42,0.72)',
                    color: '#f8fafc',
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={vvJoinBusy || !vvCodeInput.trim()}
                  onClick={() => void handleJoinVampireByCode()}
                >
                  {vvJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* Anında 3D Botlu Köy Deneyimi (7-20 Kişi) */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Sparkles size={15} />
                  <span>Anında 3D Botlu Köy (7–20 Kişi)</span>
                </h3>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: 12,
                  borderRadius: 16,
                  background: 'var(--bg-card, #fff)',
                  border: '1px solid var(--border-subtle, rgba(148,163,184,0.22))',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.78 }}>Oyuncu:</span>
                  {[7, 10, 12, 15, 20].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`reka-chess-tc-pill ${vvBotCount === cnt ? 'is-active' : ''}`}
                      onClick={() => setVvBotCount(cnt)}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.78 }}>Test Rolü:</span>
                  {(['random', 'vampire', 'doctor', 'detective', 'villager'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`reka-chess-tc-pill ${vvTestRole === r ? 'is-active' : ''}`}
                      onClick={() => setVvTestRole(r)}
                    >
                      {r === 'random'
                        ? 'Rastgele'
                        : r === 'vampire'
                          ? '🦇 Vampir'
                          : r === 'doctor'
                            ? '🩺 Doktor'
                            : r === 'detective'
                              ? '🔍 Dedektif'
                              : '🏘️ Köylü'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() =>
                    navigate(`/games/vampire/practice?players=${vvBotCount}&role=${vvTestRole}`)
                  }
                >
                  <Play size={15} />
                  <span>3D Köy Meydanına Gir ({vvBotCount} Oyuncu)</span>
                </button>
              </div>
            </section>

            {/* Vampir Köylü İstatistikleri */}
            <section className="reka-games-stats-grid">
              <div className="reka-games-stat-card">
                <Trophy size={16} />
                <strong>{vvStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-card">
                <Flame size={16} />
                <strong>{vvStats?.correct_votes ?? 0}</strong>
                <span>Doğru Oy</span>
              </div>
              <div className="reka-games-stat-card">
                <Eye size={16} />
                <strong>
                  {(vvStats?.successful_saves ?? 0) + (vvStats?.successful_investigations ?? 0)}
                </strong>
                <span>Koruma / İpucu</span>
              </div>
              <div className="reka-games-stat-card">
                <Users size={16} />
                <strong>{vvStats?.total_matches ?? 0}</strong>
                <span>Toplam Maç</span>
              </div>
            </section>

            {/* Açık Vampir Köylü Odaları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Vampir Köylü Odaları</span>
                </h3>
                {loading && <Loader2 size={15} className="spin" />}
              </div>
              {vvOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık 3D köy odası yok. Hızlı Maç veya Özel Oda ile ilk köyü kur!
                </div>
              ) : (
                <div className="reka-games-list">
                  {vvOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oyuncu'}
                        username={openRoom.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>
                          @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu ·{' '}
                          {openRoom.mode === 'quick' ? 'Hızlı Maç' : 'Arkadaş Odası'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinVampireRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/vampire/${joined.id}`))
                            .catch((e) => showToast(formatVampireErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Maç Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Vampir Köylü Geçmişi</span>
                </h3>
              </div>
              {vvHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan çevrim içi Vampir Köylü maçların burada saklanır.
                </div>
              ) : (
                <div className="reka-games-list">
                  {vvHistory.map((item) => {
                    const myEntry = item.results_json?.find((r) => r.user_id === user?.id);
                    const won = Boolean(myEntry?.won);
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            {item.winner_side === 'vampires'
                              ? 'Vampirler Kazandı'
                              : 'Köylüler Kazandı'}
                          </strong>
                          <span>
                            {item.player_count} oyuncu · {item.days_played} gün
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'whoami' ? (
          <>
            {/* Ben Kimim? 3D Hero Kartı */}
            <section className="reka-games-hero-card reka-wa-hub-hero">
              <div className="reka-games-hero-top">
                <div className="reka-wa-hero-emblem" aria-hidden="true">
                  <span>❓</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">
                    16:9 YATAY 3D · 2 OYUNCU · 30 TAHTA × 60 KARAKTER
                  </span>
                  <h2>Ben Kimim? 3D</h2>
                  <p>
                    Sunucu 30 tahtadan 1 tanesini rastgele kilitler! Gizli karakterini seç, 60 özel
                    Evet/Hayır sorusuyla rakibinin karakterini 2 tahmin hakkın dolmadan bul.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={waBusy}
                  onClick={() => void handleQuickWhoAmI()}
                >
                  {waBusy ? <Loader2 size={15} className="spin" /> : <Zap size={15} />}
                  <span>Hızlı 1v1 Maç</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={waBusy}
                  onClick={() => void handleCreateWhoAmIPrivate()}
                >
                  <Crown size={15} />
                  <span>Özel Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setInviteForGame('whoami')}
                >
                  <Send size={15} />
                  <span>Arkadaşla Oyna</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setWaRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={waCodeInput}
                  onChange={(e) => setWaCodeInput(e.target.value.toUpperCase())}
                  placeholder="Oda kodu gir (örn: BK4829)"
                  maxLength={10}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 38,
                    padding: '0 12px',
                    borderRadius: 11,
                    border: '1px solid rgba(253,230,138,0.35)',
                    background: 'rgba(15,23,42,0.72)',
                    color: '#f8fafc',
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={waJoinBusy || !waCodeInput.trim()}
                  onClick={() => void handleJoinWhoAmIByCode()}
                >
                  {waJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* Anında 3D Bot Maçı (Rastgele 30 Tahta) */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Sparkles size={15} />
                  <span>Anında 3D Bot Maçı (Rastgele Kilitli Tahta)</span>
                </h3>
              </div>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--primary"
                style={{ width: '100%' }}
                onClick={() => navigate('/games/whoami/practice')}
              >
                <Play size={15} />
                <span>3D Yatay Tahtada Hemen Oyna (60 Karakter · 60 Soru)</span>
              </button>
            </section>

            {/* İstatistikler */}
            <section className="reka-games-stats-grid">
              <div className="reka-games-stat-card">
                <Trophy size={16} />
                <strong>{waStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-card">
                <Flame size={16} />
                <strong>{waStats?.correct_guesses ?? 0}</strong>
                <span>Doğru Tahmin</span>
              </div>
              <div className="reka-games-stat-card">
                <Eye size={16} />
                <strong>{waStats?.questions_asked ?? 0}</strong>
                <span>Sorulan Soru</span>
              </div>
              <div className="reka-games-stat-card">
                <Users size={16} />
                <strong>{waStats?.total_matches ?? 0}</strong>
                <span>Toplam Maç</span>
              </div>
            </section>

            {/* Geçmiş */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Ben Kimim? 3D Geçmişi</span>
                </h3>
              </div>
              {waHistory.length === 0 ? (
                <div className="reka-games-empty">
                  Tamamlanan çevrim içi Ben Kimim? 3D maçların burada saklanır.
                </div>
              ) : (
                <div className="reka-games-list">
                  {waHistory.map((item) => {
                    const won = item.winner_id === user?.id;
                    return (
                      <div key={item.id} className="reka-games-history-row">
                        <span className={`reka-games-res-pill ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            @{item.opponent?.username || 'rakip'} · Tablo #{item.board_id}
                          </strong>
                          <span>
                            {item.questions_count} soru · {Math.floor(item.duration_seconds / 60)}dk{' '}
                            {item.duration_seconds % 60}sn
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(item.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'liarcafe' ? (
          <>
            {/* Yalancı Kahvehane 3D Hero Kartı */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-lc-hero-emblem" style={{ width: 58, height: 58, fontSize: '1.6rem' }} aria-hidden="true">
                  <span>💣</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">
                    3D MULTIPLAYER BLÖF · 2–4 OYUNCU · REKA AVATARLARI
                  </span>
                  <h2>Yalancı Kahvehane 3D</h2>
                  <p>
                    Güneş, Ay ve Yıldız kartlarıyla blöf yap, rakiplerin yalanlarını sorgula ve
                    kişisel 3D bombanın kablolarından sağ çık (1/3 → 1/2 → 1/1)!
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>Masa Kapasitesi:</span>
                {[2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-chess-tc-pill ${lcMaxPlayers === cnt ? 'is-active' : ''}`}
                    onClick={() => setLcMaxPlayers(cnt)}
                  >
                    {cnt} Oyuncu{cnt === 3 ? ' (Varsayılan)' : ''}
                  </button>
                ))}
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={lcBusy}
                  onClick={() => void handleCreateLiarCafeRoom('open')}
                >
                  {lcBusy ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                  <span>Açık Masa Kur</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={lcBusy}
                  onClick={() => void handleCreateLiarCafeRoom('private')}
                >
                  <Sparkles size={15} />
                  <span>Özel Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setInviteForGame('liarcafe')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setLcRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input
                  type="text"
                  value={lcCodeInput}
                  onChange={(e) => setLcCodeInput(e.target.value.toUpperCase())}
                  placeholder="Oda kodu gir (örn. X7K9Q2)"
                  maxLength={8}
                  className="reka-games-code-input"
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border-subtle, #334155)', background: 'transparent', color: 'inherit' }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={lcJoinBusy || !lcCodeInput.trim()}
                  onClick={() => void handleJoinLiarCafeByCode()}
                >
                  {lcJoinBusy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  <span>Katıl</span>
                </button>
              </div>

              {/* 3D Pratik Masa */}
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(148,163,184,0.2)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>3D Pratik:</span>
                  {[2, 3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`reka-chess-tc-pill ${lcBotCount === cnt ? 'is-active' : ''}`}
                      onClick={() => setLcBotCount(cnt)}
                    >
                      {cnt} Kişi
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => navigate(`/games/liarcafe/practice?players=${lcBotCount}`)}
                >
                  <Play size={15} />
                  <span>3D Kahvehane Masasına Otur ({lcBotCount} Oyuncu)</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            <section className="reka-games-stats-grid">
              <div className="reka-games-stat-card">
                <Trophy size={16} />
                <strong>{lcStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-card">
                <Eye size={16} />
                <strong>{lcStats?.bluffs_caught ?? 0}</strong>
                <span>Yakalanan Blöf</span>
              </div>
              <div className="reka-games-stat-card">
                <Flame size={16} />
                <strong>{lcStats?.wires_survived ?? 0}</strong>
                <span>Kurtulan Kablo</span>
              </div>
              <div className="reka-games-stat-card">
                <Zap size={16} />
                <strong>×{lcStats?.best_streak ?? 0}</strong>
                <span>En İyi Seri</span>
              </div>
            </section>

            {/* Aktif Odalarım */}
            {lcRooms.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>
                    <Crown size={15} />
                    <span>Aktif Kahvehane Masalarım</span>
                  </h3>
                </div>
                <div className="reka-games-list">
                  {lcRooms.map((item) => (
                    <div key={item.room.id} className="reka-games-match-row">
                      <div className="reka-lc-hero-emblem" style={{ width: 38, height: 38, fontSize: '1.1rem' }}>
                        💣
                      </div>
                      <div className="reka-games-match-info">
                        <strong>
                          Masa #{item.room.room_code} · {item.room.status === 'playing' ? 'Devam Ediyor' : 'Lobide'}
                        </strong>
                        <span>
                          {item.players.filter((p) => p.status === 'joined').length}/{item.room.max_players} oyuncu
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => navigate(`/games/liarcafe/${item.room.id}`)}
                      >
                        <Play size={13} />
                        <span>{item.myStatus === 'invited' ? 'Katıl' : 'Dön'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Açık Odalar */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Yalancı Kahvehane Masaları</span>
                </h3>
              </div>
              {lcOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık masa yok. Açık Masa Kur ile hemen yeni bir 3D masa açabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {lcOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oyuncu'}
                        username={openRoom.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>
                          @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinLiarCafeRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/liarcafe/${joined.id}`))
                            .catch((e) => showToast(formatLiarCafeErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Maç Geçmişi */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <History size={15} />
                  <span>Son Kahvehane Maçları</span>
                </h3>
              </div>
              {lcHistory.length === 0 ? (
                <div className="reka-games-empty">Henüz tamamlanmış çevrim içi maç yok.</div>
              ) : (
                <div className="reka-games-list">
                  {lcHistory.map((h) => {
                    const won = h.winner_id === user?.id;
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <span className={`reka-games-result-dot ${won ? 'is-win' : 'is-loss'}`}>
                          {won ? 'G' : 'M'}
                        </span>
                        <div className="reka-games-match-info">
                          <strong>
                            {won
                              ? 'Kazandın!'
                              : `Kazanan: @${h.winner?.username || 'oyuncu'}`}
                          </strong>
                          <span>
                            {h.rounds_played} tur · {Math.floor(h.duration_seconds / 60)}dk{' '}
                            {h.duration_seconds % 60}sn
                          </span>
                        </div>
                        <small className="reka-games-date">
                          {formatRelativeTurkishTime(h.played_at)}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'drawguess' ? (
          <>
            {/* Reka Çiz ve Tahmin Hero Kartı */}
            <section className="reka-games-hero-card">
              <div className="reka-games-hero-top">
                <div className="reka-dg-hero-emblem" style={{ width: 58, height: 58, fontSize: '1.65rem' }} aria-hidden="true">
                  <span>🎨</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">
                    2–10 OYUNCU · {DRAWGUESS_CATEGORIES.length} KONU ·{' '}
                    {getTotalDrawGuessWordCount().toLocaleString('tr-TR')}+ KELİME
                  </span>
                  <h2>Reka – Çiz ve Tahmin</h2>
                  <p>
                    Gartic.io mantığında canlı çizim ve tahmin! 60 farklı konuda (Anime, One Piece,
                    Naruto, Minecraft, Pokémon, Hayvanlar, Yemekler ve daha fazlası) arkadaşlarınla
                    çiz, hızlı bil, zirveye çık!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => navigate('/games/drawguess/new')}
                >
                  <Sparkles size={15} />
                  <span>Yeni Oda Oluştur ({DRAWGUESS_CATEGORIES.length} Konu)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  disabled={dgBusy}
                  onClick={() => void handleJoinRandomDrawGuess()}
                >
                  <Dices size={15} />
                  <span>Rastgele Odaya Katıl</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setInviteForGame('drawguess')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setDgRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input
                  type="text"
                  value={dgCodeInput}
                  onChange={(e) => setDgCodeInput(e.target.value.toUpperCase())}
                  placeholder="Oda kodu gir (örn. REKA728)"
                  maxLength={10}
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border-subtle, #334155)', background: 'transparent', color: 'inherit' }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={dgBusy || !dgCodeInput.trim()}
                  onClick={() => void handleJoinDrawGuessByCode()}
                >
                  {dgBusy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  <span>Katıl</span>
                </button>
              </div>

              {/* Hızlı Pratik */}
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(148,163,184,0.2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, opacity: 0.85 }}>Tek başına çizim & botlarla hızlı pratik:</span>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => navigate('/games/drawguess/practice')}
                >
                  <Play size={15} />
                  <span>Hemen Çizmeye Başla</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            <section className="reka-games-stats-grid">
              <div className="reka-games-stat-card">
                <Trophy size={16} />
                <strong>{dgStats?.wins ?? 0}</strong>
                <span>Galibiyet</span>
              </div>
              <div className="reka-games-stat-card">
                <Check size={16} />
                <strong>{dgStats?.words_guessed ?? 0}</strong>
                <span>Doğru Tahmin</span>
              </div>
              <div className="reka-games-stat-card">
                <Sparkles size={16} />
                <strong>{dgStats?.total_points ?? 0}</strong>
                <span>Toplam Puan</span>
              </div>
              <div className="reka-games-stat-card">
                <Zap size={16} />
                <strong>{dgStats?.best_score ?? 0}</strong>
                <span>En İyi Skor</span>
              </div>
            </section>

            {/* Açık Odaları Keşfet */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Çiz ve Tahmin Odaları</span>
                </h3>
              </div>
              {dgOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık oda yok. Yeni Oda Oluştur ile 60 konudan dilediğini seçip oda aç!
                </div>
              ) : (
                <div className="reka-games-list">
                  {dgOpenRooms.map((openRoom) => {
                    const catNames = openRoom.category_ids
                      .slice(0, 3)
                      .map((id) => getDrawGuessCategory(id).name)
                      .join(', ');
                    const moreCnt = Math.max(0, openRoom.category_ids.length - 3);
                    return (
                      <div key={openRoom.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={openRoom.host?.avatar_url}
                          displayName={openRoom.host?.display_name || 'Oyuncu'}
                          username={openRoom.host?.username || 'reka'}
                          size={38}
                        />
                        <div className="reka-games-match-info">
                          <strong>
                            @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                          </strong>
                          <span>
                            {openRoom.player_count}/{openRoom.max_players} oyuncu ·{' '}
                            {openRoom.total_rounds} tur ·{' '}
                            {openRoom.status === 'playing' ? 'Oynanıyor' : 'Bekliyor'}
                            <br />
                            Konular: {catNames}
                            {moreCnt > 0 ? ` +${moreCnt}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="reka-bil-mini-accept"
                          onClick={() => {
                            void joinDrawGuessRoom({ roomId: openRoom.id })
                              .then((joined) => navigate(`/games/drawguess/${joined.id}`))
                              .catch((e) => showToast(formatDrawGuessErrorMessage(e)));
                          }}
                        >
                          <Play size={13} />
                          <span>Katıl</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeTab === 'mole' ? (
          <>
            {/* Köstebek Kim? Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(135deg, #0f2454 0%, #1d6df2 60%, #38bdf8 100%)',
                color: '#ffffff',
                border: '2px solid #0f2454',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-dg-hero-emblem"
                  aria-hidden="true"
                  style={{ background: '#ffd43b', border: '3px solid #0f2454' }}
                >
                  <span style={{ fontSize: 28 }}>🕵️</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#fde047' }}>
                    SOSYAL ÇIKARIM · 3–10 OYUNCU · {MOLE_CATEGORY_COUNT} KATEGORİ ·{' '}
                    {MOLE_TOTAL_WORD_COUNT.toLocaleString('tr-TR')} KELİME
                  </span>
                  <h2 style={{ color: '#ffffff' }}>Reka – Köstebek Kim?</h2>
                  <p style={{ color: '#e0f2fe' }}>
                    Normal oyuncular gizli kelimeyi görür; Köstebek kelimeyi bilmeden (veya Yakın
                    Kelimeli modda benzer bir kelimeyle) blöf yapar! İpucu ver, sesli veya yazılı
                    tartış, gizli oylamayla köstebeği yakala!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffd43b', color: '#0f2454', borderColor: '#0f2454' }}
                  onClick={() => navigate('/games/mole/new?mode=classic')}
                >
                  <Play size={15} />
                  <span>Klasik Oda Oluştur</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffffff', color: '#0f2454', borderColor: '#0f2454' }}
                  onClick={() => navigate('/games/mole/new?mode=close_word')}
                >
                  <Sparkles size={15} />
                  <span>Yakın Kelimeli Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  disabled={moleBusy}
                  onClick={() => void handleJoinRandomMole()}
                >
                  <Dices size={15} />
                  <span>Rastgele Açık Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  onClick={() => setInviteForGame('mole')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  onClick={() => setMoleRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>
            </section>

            {/* Oda Kodu ile Katıl & Botlarla Pratik */}
            <section className="reka-games-section">
              <div className="reka-games-code-row">
                <input
                  type="text"
                  className="reka-games-code-input"
                  placeholder="Oda kodu gir (örn. REKA8241)"
                  value={moleCodeInput}
                  onChange={(e) => setMoleCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinMoleByCode();
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={moleBusy || !moleCodeInput.trim()}
                  onClick={() => void handleJoinMoleByCode()}
                >
                  {moleBusy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  <span>Katıl</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => navigate('/games/mole/practice')}
                >
                  <Play size={14} />
                  <span>Botlarla Hemen Pratik</span>
                </button>
              </div>
            </section>

            {/* İstatistikler & Seri Galibiyet */}
            {moleStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏆 Köstebek Kim? İstatistiklerin</h3>
                  <span className="reka-games-count">
                    🔥 Seri: {moleStats.current_streak} (En İyi: {moleStats.best_streak})
                  </span>
                </div>
                <div className="reka-games-stats-grid">
                  <div className="reka-games-stat-card">
                    <strong>{moleStats.matches_played}</strong>
                    <span>Oyun</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{moleStats.wins}</strong>
                    <span>Galibiyet</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{moleStats.mole_wins}</strong>
                    <span>Köstebek Zaferi</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{moleStats.total_score}</strong>
                    <span>Toplam Puan</span>
                  </div>
                </div>
              </section>
            )}

            {/* Açık Odaları Keşfet */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🌐 Açık Odaları Keşfet</h3>
                <span className="reka-games-count">{moleOpenRooms.length} açık oda</span>
              </div>
              {moleOpenRooms.length === 0 ? (
                <p className="reka-games-empty">
                  Şu an bekleyen açık Köstebek odası yok. Hemen yeni bir oda kurup arkadaşlarını
                  davet edebilirsin!
                </p>
              ) : (
                <div className="reka-games-list">
                  {moleOpenRooms.map((openRoom) => {
                    const catNames = openRoom.category_ids
                      .slice(0, 3)
                      .map((id) => getMoleCategory(id).name)
                      .join(', ');
                    const moreCnt = Math.max(0, openRoom.category_ids.length - 3);
                    return (
                      <div key={openRoom.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={openRoom.host?.avatar_url}
                          displayName={openRoom.host?.display_name || 'Oda Sahibi'}
                          size={40}
                        />
                        <div className="reka-games-match-meta">
                          <strong>
                            {openRoom.host?.display_name || 'Oda Sahibi'} · {openRoom.room_code}
                          </strong>
                          <span>
                            {openRoom.game_mode === 'classic' ? 'Klasik' : 'Yakın Kelimeli'} ·{' '}
                            {openRoom.player_count}/{openRoom.max_players} oyuncu · {openRoom.mole_count}{' '}
                            köstebek
                          </span>
                          <span>
                            Konular: {catNames}
                            {moreCnt > 0 ? ` +${moreCnt}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="reka-bil-mini-accept"
                          onClick={() => {
                            void joinMoleRoom({ roomId: openRoom.id })
                              .then((joined) => navigate(`/games/mole/${joined.id}`))
                              .catch((e) => showToast(formatMoleErrorMessage(e)));
                          }}
                        >
                          <Play size={13} />
                          <span>Katıl</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Oyun Geçmişi */}
            {moleHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Köstebek Maçların</h3>
                  <span className="reka-games-count">{moleHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {moleHistory.map((h) => {
                    const myRow = h.scores_json?.find((s) => s.userId === user?.id);
                    const cat = getMoleCategory(h.category_id);
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>{cat.emoji}</div>
                        <div className="reka-games-match-meta">
                          <strong>
                            {h.secret_word}
                            {h.close_word ? ` ↔ ${h.close_word}` : ''} ({h.room_code})
                          </strong>
                          <span>
                            {h.winner_team === 'civilians' ? 'Normal Oyuncular Kazandı' : 'Köstebek Kazandı'} ·{' '}
                            {myRow?.isMole ? 'Köstebek' : 'Normal'} · {formatRelativeTurkishTime(h.created_at)}
                          </span>
                        </div>
                        <span
                          className={`reka-games-badge`}
                          style={{
                            background: myRow?.won ? '#dcfce7' : '#fee2e2',
                            color: myRow?.won ? '#166534' : '#991b1b',
                          }}
                        >
                          {myRow?.won ? `+${myRow.delta} Kazandın` : 'Kaybettin'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'emojiguess' ? (
          <>
            {/* Emoji Anlat ve Tahmin Et Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(135deg, #1d6df2 0%, #3b8eff 60%, #0f2454 100%)',
                color: '#ffffff',
                border: '2px solid #0f2454',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-dg-hero-emblem"
                  aria-hidden="true"
                  style={{ background: '#ffd43b', border: '3px solid #0f2454' }}
                >
                  <span style={{ fontSize: 28 }}>😎</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#fde047' }}>
                    GERÇEK OYUNCULU · 2–10 OYUNCU · {EMOJI_CATEGORY_COUNT} KATEGORİ ·{' '}
                    {EMOJI_TOTAL_WORD_COUNT.toLocaleString('tr-TR')} KELİME
                  </span>
                  <h2 style={{ color: '#ffffff' }}>Reka – Emoji Anlat ve Tahmin Et</h2>
                  <p style={{ color: '#e0f2fe' }}>
                    Sırası gelen gerçek oyuncu gizli kelimeyi yalnızca emojilerle anlatır, diğer
                    gerçek oyuncular büyük emoji kombinasyonundan kelimeyi en hızlı tahmin etmeye
                    çalışır!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffd43b', color: '#0f2454', borderColor: '#0f2454' }}
                  onClick={() => navigate('/games/emojiguess/new')}
                >
                  <Play size={15} />
                  <span>Yeni Oda Oluştur (50 Konu)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  disabled={egBusy}
                  onClick={() => void handleJoinRandomEmojiGuess()}
                >
                  <Dices size={15} />
                  <span>Rastgele Açık Oda</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  onClick={() => setInviteForGame('emojiguess')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  onClick={() => setEgRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>
            </section>

            {/* Oda Koduyla Katıl */}
            <section className="reka-games-section">
              <div className="reka-games-code-row">
                <input
                  type="text"
                  className="reka-games-code-input"
                  placeholder="Oda kodu gir (örn. REKA8421)"
                  value={egCodeInput}
                  onChange={(e) => setEgCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinEmojiGuessByCode();
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={egBusy || !egCodeInput.trim()}
                  onClick={() => void handleJoinEmojiGuessByCode()}
                >
                  {egBusy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            {egStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏆 Emoji Anlat İstatistiklerin</h3>
                  <span className="reka-games-count">En Yüksek: {egStats.best_score} puan</span>
                </div>
                <div className="reka-games-stats-grid">
                  <div className="reka-games-stat-card">
                    <strong>{egStats.matches_played}</strong>
                    <span>Oyun</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{egStats.wins}</strong>
                    <span>Birincilik</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{egStats.total_correct_guesses}</strong>
                    <span>Doğru Tahmin</span>
                  </div>
                  <div className="reka-games-stat-card">
                    <strong>{egStats.total_score}</strong>
                    <span>Toplam Puan</span>
                  </div>
                </div>
              </section>
            )}

            {/* Açık Odalar */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🌐 Açık Odaları Keşfet</h3>
                <span className="reka-games-count">{egOpenRooms.length} açık oda</span>
              </div>
              {egOpenRooms.length === 0 ? (
                <p className="reka-games-empty">
                  Şu an bekleyen açık Emoji Anlat odası yok. Hemen yeni bir oda kurup arkadaşlarını
                  davet edebilirsin!
                </p>
              ) : (
                <div className="reka-games-list">
                  {egOpenRooms.map((openRoom) => {
                    const catNames = openRoom.category_ids
                      .slice(0, 3)
                      .map((id) => getEmojiCategoryMeta(id).name)
                      .join(', ');
                    const moreCnt = Math.max(0, openRoom.category_ids.length - 3);
                    return (
                      <div key={openRoom.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={openRoom.host?.avatar_url}
                          displayName={openRoom.host?.display_name || 'Oda Sahibi'}
                          size={40}
                        />
                        <div className="reka-games-match-meta">
                          <strong>
                            {openRoom.host?.display_name || 'Oda Sahibi'} · {openRoom.room_code}
                          </strong>
                          <span>
                            {openRoom.player_count}/{openRoom.max_players} oyuncu · {openRoom.total_rounds}{' '}
                            tur · {openRoom.turn_seconds} sn
                          </span>
                          <span>
                            Konular: {catNames}
                            {moreCnt > 0 ? ` +${moreCnt}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="reka-bil-mini-accept"
                          onClick={() => {
                            void joinEmojiGuessRoom({ roomId: openRoom.id })
                              .then((joined) => navigate(`/games/emojiguess/${joined.id}`))
                              .catch((e) => showToast(formatEmojiGuessErrorMessage(e)));
                          }}
                        >
                          <Play size={13} />
                          <span>Katıl</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Son Maçlar */}
            {egHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Emoji Anlat Maçların</h3>
                  <span className="reka-games-count">{egHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {egHistory.map((h) => {
                    const myRow = h.scores_json?.find((s) => s.userId === user?.id);
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>😎</div>
                        <div className="reka-games-match-meta">
                          <strong>
                            Oda {h.room_code} · {h.total_rounds} Tur
                          </strong>
                          <span>
                            {myRow ? `${myRow.rank}. sıra · ${myRow.score} puan · ${myRow.correctGuesses} doğru` : ''} ·{' '}
                            {formatRelativeTurkishTime(h.created_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'bowling' ? (
          <>
            {/* 3D Multiplayer Bowling Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background:
                  'linear-gradient(135deg, #0d224a 0%, #1453c6 58%, #2563eb 100%)',
                color: '#f8fbff',
                border: '2px solid #93c5fd',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg, #ffe14d, #f59e0b)',
                    color: '#0d224a',
                    fontSize: '1.65rem',
                  }}
                >
                  <span>🎳</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span
                    className="reka-games-kicker"
                    style={{ color: '#ffe14d', fontWeight: 900 }}
                  >
                    REKA ARENA 3D · 1–5 BOTLU & 2–6 ONLINE · 7 SALON
                  </span>
                  <h2 style={{ color: '#ffffff' }}>3D Multiplayer Bowling</h2>
                  <p style={{ color: '#dbeafe' }}>
                    Gerçek 3D falso ve lobut çarpışma fiziği, 7 farklı lüks salon teması, 10
                    parmak delikli özel top, 6 sinematik kamera ve resmi 10 frame (300 puan)
                    kuralları!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{
                    background: '#ffe14d',
                    color: '#0d224a',
                    borderColor: '#0d224a',
                    fontWeight: 900,
                  }}
                  onClick={() => navigate('/games/bowling/new')}
                >
                  <Sparkles size={15} />
                  <span>Salon & Oda Kur</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.45)',
                  }}
                  onClick={() =>
                    navigate('/games/bowling/practice?mode=classic&theme=modern&frames=10&bots=3&skill=normal')
                  }
                >
                  <Play size={15} />
                  <span>Hızlı Bot Maçı (4 Kişi)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.4)',
                  }}
                  onClick={() => navigate('/games/bowling/practice?mode=practice&theme=classic&frames=10&bots=0')}
                >
                  <Flame size={15} />
                  <span>Tek Kişilik Antrenman</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.4)',
                  }}
                  onClick={() => setInviteForGame('bowling')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={bowlCodeInput}
                  onChange={(e) => setBowlCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && bowlCodeInput.trim()) {
                      setBowlBusy(true);
                      void joinBowlingRoom({ roomCode: bowlCodeInput.trim() })
                        .then((r) => navigate(`/games/bowling/${r.id}`))
                        .catch((err) => showToast(formatBowlingErrorMessage(err)))
                        .finally(() => setBowlBusy(false));
                    }
                  }}
                  placeholder="Oda kodu gir (örn: REKABOWL82)"
                  maxLength={14}
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: '1.5px solid rgba(255,255,255,0.38)',
                    background: 'rgba(13,34,74,0.55)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={bowlBusy || !bowlCodeInput.trim()}
                  style={{
                    background: '#ffe14d',
                    color: '#0d224a',
                    fontWeight: 900,
                  }}
                  onClick={() => {
                    if (!bowlCodeInput.trim()) return;
                    setBowlBusy(true);
                    void joinBowlingRoom({ roomCode: bowlCodeInput.trim() })
                      .then((r) => navigate(`/games/bowling/${r.id}`))
                      .catch((err) => showToast(formatBowlingErrorMessage(err)))
                      .finally(() => setBowlBusy(false));
                  }}
                >
                  {bowlBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            {bowlStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏆 Bowling Kariyer İstatistiklerin</h3>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <div className="reka-games-stat-box">
                    <strong>{bowlStats.matches_played}</strong>
                    <span>Maç</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{bowlStats.wins}</strong>
                    <span>Galibiyet</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{bowlStats.high_score}</strong>
                    <span>En Yüksek</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{bowlStats.total_strikes}</strong>
                    <span>Strike</span>
                  </div>
                </div>
              </section>
            )}

            {/* Açık Bowling Odaları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🎳 Açık Bowling Salonları</h3>
                <span className="reka-games-count">{bowlOpenRooms.length} açık oda</span>
              </div>
              {bowlOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an açık bowling odası yok. İlk salonu kurup arkadaşlarını davet edebilir veya
                  botlarla hemen piste çıkabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {bowlOpenRooms.map((openRoom) => {
                    const theme = getHallThemeSpec(openRoom.hall_theme);
                    return (
                      <div key={openRoom.id} className="reka-games-match-row">
                        <RekaAvatar
                          src={openRoom.host?.avatar_url}
                          displayName={openRoom.host?.display_name || 'Oda Sahibi'}
                          size={40}
                        />
                        <div className="reka-games-match-meta">
                          <strong>
                            {openRoom.host?.display_name || 'Salon Sahibi'} · #{openRoom.room_code}
                          </strong>
                          <span>
                            {theme.emoji} {theme.name} · {openRoom.total_frames} Frame ·{' '}
                            {openRoom.player_count}/{openRoom.max_players} oyuncu
                          </span>
                        </div>
                        <button
                          type="button"
                          className="reka-bil-mini-accept"
                          onClick={() => {
                            void joinBowlingRoom({ roomId: openRoom.id })
                              .then((joined) => navigate(`/games/bowling/${joined.id}`))
                              .catch((e) => showToast(formatBowlingErrorMessage(e)));
                          }}
                        >
                          <Play size={13} />
                          <span>Katıl</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Son Bowling Maçları */}
            {bowlHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son 3D Bowling Maçların</h3>
                  <span className="reka-games-count">{bowlHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {bowlHistory.map((h) => {
                    const myRow = h.results_json?.find((s) => s.user_id === user?.id);
                    const theme = getHallThemeSpec(h.hall_theme);
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>{theme.emoji}</div>
                        <div className="reka-games-match-meta">
                          <strong>
                            {theme.name} · {h.game_mode === 'quick' ? '5 Frame' : '10 Frame'}
                          </strong>
                          <span>
                            {myRow
                              ? `${myRow.rank}. sıra · ${myRow.score} puan · ${myRow.strikes} Strike · ${myRow.spares} Spare`
                              : 'Maç tamamlandı'}{' '}
                            · {formatRelativeTurkishTime(h.played_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'jenga' ? (
          <>
            {/* 3D Jenga Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(135deg, #0d224a 0%, #1d4ed8 60%, #2563eb 100%)',
                color: '#f8fbff',
                border: '2px solid #93c5fd',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg, #ffe14d, #d97706)',
                    color: '#0d224a',
                    fontSize: '1.65rem',
                  }}
                >
                  <span>🪵</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#ffe14d', fontWeight: 900 }}>
                    GERÇEK 3D FİZİK · 54 AHŞAP BLOK · 1–4 OYUNCU
                  </span>
                  <h2 style={{ color: '#ffffff' }}>3D Jenga</h2>
                  <p style={{ color: '#dbeafe' }}>
                    18 katlı doğal ahşap kuleden gerçek sürtünme ve ağırlık merkezi fiziğiyle blok
                    çek, üst kata dikey yerleştir! Kuleyi deviren kaybeder.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{
                    background: '#ffe14d',
                    color: '#0d224a',
                    borderColor: '#0d224a',
                    fontWeight: 900,
                  }}
                  onClick={() => navigate('/games/jenga/new')}
                >
                  <Sparkles size={15} />
                  <span>Oda Kur & Mod Seç</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.45)',
                  }}
                  onClick={() => navigate('/games/jenga/practice?mode=survival&players=1')}
                >
                  <Play size={15} />
                  <span>Hemen Tek Başla</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.4)',
                  }}
                  onClick={() => setInviteForGame('jenga')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={jengaCodeInput}
                  onChange={(e) => setJengaCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && jengaCodeInput.trim()) {
                      setJengaBusy(true);
                      void joinJengaRoom({ roomCode: jengaCodeInput.trim() })
                        .then((r) => navigate(`/games/jenga/${r.id}`))
                        .catch((err) => showToast(formatJengaErrorMessage(err)))
                        .finally(() => setJengaBusy(false));
                    }
                  }}
                  placeholder="Oda kodu gir (örn: JENGA482)"
                  maxLength={12}
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: '1.5px solid rgba(255,255,255,0.38)',
                    background: 'rgba(13,34,74,0.55)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={jengaBusy || !jengaCodeInput.trim()}
                  style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                  onClick={() => {
                    if (!jengaCodeInput.trim()) return;
                    setJengaBusy(true);
                    void joinJengaRoom({ roomCode: jengaCodeInput.trim() })
                      .then((r) => navigate(`/games/jenga/${r.id}`))
                      .catch((err) => showToast(formatJengaErrorMessage(err)))
                      .finally(() => setJengaBusy(false));
                  }}
                >
                  {jengaBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            {jengaStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏆 Jenga Kariyer İstatistiklerin</h3>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <div className="reka-games-stat-box">
                    <strong>{jengaStats.matches_played}</strong>
                    <span>Maç</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{jengaStats.wins}</strong>
                    <span>Galibiyet</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{jengaStats.highest_tower_floors}</strong>
                    <span>Maks Kat</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{jengaStats.total_successful_pulls}</strong>
                    <span>Başarılı Çekiş</span>
                  </div>
                </div>
              </section>
            )}

            {/* Açık Jenga Odaları */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🪵 Açık 3D Jenga Masaları</h3>
                <span className="reka-games-count">{jengaOpenRooms.length} açık oda</span>
              </div>
              {jengaOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an açık bekleyen Jenga masası yok. İlk odayı kurup arkadaşlarını davet edebilir
                  veya tek başına rekor deneyebilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {jengaOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oda Sahibi'}
                        size={40}
                      />
                      <div className="reka-games-match-meta">
                        <strong>
                          {openRoom.host?.display_name || 'Masa Sahibi'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu · Klasik 3D Jenga
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinJengaRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/jenga/${joined.id}`))
                            .catch((e) => showToast(formatJengaErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Son Jenga Maçları */}
            {jengaHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son 3D Jenga Maçların</h3>
                  <span className="reka-games-count">{jengaHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {jengaHistory.map((h) => {
                    const myRow = h.results_json?.find((s) => s.user_id === user?.id);
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>🪵</div>
                        <div className="reka-games-match-meta">
                          <strong>
                            {h.max_floors} Kat · {h.total_moves} Toplam Hamle
                          </strong>
                          <span>
                            {myRow
                              ? `${myRow.is_loser ? 'Kuleyi devirdi' : 'Kazandı'} · ${myRow.moves} hamle`
                              : 'Maç tamamlandı'}{' '}
                            · {formatRelativeTurkishTime(h.played_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'minigolf' ? (
          <>
            {/* 3D Multiplayer Mini Golf Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(135deg, #0d224a 0%, #0e7490 55%, #16a34a 100%)',
                color: '#f8fbff',
                border: '2px solid #7dd3fc',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg, #ffe14d, #22c55e)',
                    color: '#0d224a',
                    fontSize: '1.65rem',
                  }}
                >
                  <span>⛳</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#ffe14d', fontWeight: 900 }}>
                    6 TEMA · 18 PARKUR · 15 FİZİKSEL ENGEL · 1–6 GERÇEK OYUNCU
                  </span>
                  <h2 style={{ color: '#ffffff' }}>3D Multiplayer Mini Golf</h2>
                  <p style={{ color: '#e0f2fe' }}>
                    Tropical Island, Neon Cyber, Candy World, Medieval Castle, Space Station ve
                    Forest Adventure temalarında 9 veya 18 delikli gerçek fizikli turnuvalar!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffe14d', color: '#0d224a', borderColor: '#0d224a', fontWeight: 900 }}
                  onClick={() => navigate('/games/minigolf/new')}
                >
                  <Sparkles size={15} />
                  <span>Oda Kur & Parkur Seç</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.45)' }}
                  onClick={() => navigate('/games/minigolf/practice?course=grand_tour&holes=9')}
                >
                  <Play size={15} />
                  <span>Tek Kişilik Antrenman (9 Delik)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.4)' }}
                  onClick={() => setInviteForGame('minigolf')}
                >
                  <Send size={15} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={mgCodeInput}
                  onChange={(e) => setMgCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && mgCodeInput.trim()) {
                      setMgBusy(true);
                      void joinMinigolfRoom({ roomCode: mgCodeInput.trim() })
                        .then((r) => navigate(`/games/minigolf/${r.id}`))
                        .catch((err) => showToast(formatMinigolfErrorMessage(err)))
                        .finally(() => setMgBusy(false));
                    }
                  }}
                  placeholder="Oda kodu gir (örn: GOLF482)"
                  maxLength={12}
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: '1.5px solid rgba(255,255,255,0.38)',
                    background: 'rgba(13,34,74,0.55)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={mgBusy || !mgCodeInput.trim()}
                  style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                  onClick={() => {
                    if (!mgCodeInput.trim()) return;
                    setMgBusy(true);
                    void joinMinigolfRoom({ roomCode: mgCodeInput.trim() })
                      .then((r) => navigate(`/games/minigolf/${r.id}`))
                      .catch((err) => showToast(formatMinigolfErrorMessage(err)))
                      .finally(() => setMgBusy(false));
                  }}
                >
                  {mgBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Katıl</span>
                </button>
              </div>
            </section>

            {mgStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏆 Mini Golf Kariyer İstatistiklerin</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                  <div className="reka-games-stat-box">
                    <strong>{mgStats.matches_played}</strong>
                    <span>Maç</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{mgStats.wins}</strong>
                    <span>Galibiyet</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{mgStats.holes_in_one}</strong>
                    <span>Hole in One</span>
                  </div>
                  <div className="reka-games-stat-box">
                    <strong>{mgStats.birdies + mgStats.eagles}</strong>
                    <span>Birdie/Eagle</span>
                  </div>
                </div>
              </section>
            )}

            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>⛳ Açık Mini Golf Odaları</h3>
                <span className="reka-games-count">{mgOpenRooms.length} açık oda</span>
              </div>
              {mgOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an açık bekleyen Mini Golf odası yok. İlk odayı kurup arkadaşlarını davet
                  edebilir veya tek başına antrenmana çıkabilirsin!
                </div>
              ) : (
                <div className="reka-games-list">
                  {mgOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oda Sahibi'}
                        size={40}
                      />
                      <div className="reka-games-match-meta">
                        <strong>
                          {openRoom.host?.display_name || 'Oda Sahibi'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.hole_count} Delik · {openRoom.player_count}/{openRoom.max_players} gerçek oyuncu
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinMinigolfRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/minigolf/${joined.id}`))
                            .catch((e) => showToast(formatMinigolfErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {mgHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Mini Golf Maçların</h3>
                  <span className="reka-games-count">{mgHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {mgHistory.map((h) => {
                    const myRow = h.results_json?.find((s) => s.user_id === user?.id);
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>⛳</div>
                        <div className="reka-games-match-meta">
                          <strong>{h.hole_count} Delik Mini Golf</strong>
                          <span>
                            {myRow
                              ? `${myRow.rank}. sıra · ${myRow.total_strokes} vuruş · ${myRow.holes_in_one} HIO`
                              : 'Maç tamamlandı'}{' '}
                            · {formatRelativeTurkishTime(h.played_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'chaos' ? (
          <>
            {/* REKA KAOS PARKURU — 30 Haritalı 3D Eleme Parkuru Hero Kartı */}
            <section
              className="reka-games-hero-card"
              style={{
                background:
                  'linear-gradient(145deg, #1b0b4b 0%, #5b1491 45%, #db2777 82%, #00a8e8 100%)',
                borderColor: 'rgba(255,225,77,0.6)',
                color: '#ffffff',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg, #ffe14d, #ff3fa4)',
                    color: '#1b0b4b',
                  }}
                >
                  <span>👑</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#ffe14d' }}>
                    30 FARKLI 3D HARİTA · 1–30 OYUNCU · ELEME TURNUVASI
                  </span>
                  <h2 style={{ color: '#ffffff' }}>REKA KAOS PARKURU</h2>
                  <p style={{ color: 'rgba(255,255,255,0.92)' }}>
                    Parlak şişme vinil parkurlar, dev döner çekiçler, çöken altıgen arenalar ve
                    zirvedeki Altın Taç! Tek, Çift veya Üç turlu eleme turnuvasını arkadaşlarınla
                    çevrimiçi veya 29 akıllı bota karşı hemen oyna.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{
                    background: '#ffe14d',
                    color: '#1b0b4b',
                    borderColor: '#1b0b4b',
                    fontWeight: 900,
                  }}
                  onClick={() => navigate('/games/chaos/new')}
                >
                  <Crown size={16} />
                  <span>Turnuva & Stüdyo</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.16)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.5)',
                  }}
                  onClick={() => navigate('/games/chaos/practice?mode=bots&bots=15&rounds=3')}
                >
                  <Play size={16} />
                  <span>Hızlı Botlu Turnuva (16 Kişi)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                    borderColor: 'rgba(255,255,255,0.4)',
                  }}
                  onClick={() => setInviteForGame('chaos')}
                >
                  <Send size={16} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <input
                  type="text"
                  placeholder="Oda kodu gir (örn: KAOS482)..."
                  value={chaosCodeInput}
                  onChange={(e) => setChaosCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && chaosCodeInput.trim() && !chaosBusy) {
                      setChaosBusy(true);
                      void joinChaosRoom({ roomCode: chaosCodeInput.trim() })
                        .then((r) => navigate(`/games/chaos/${r.id}`))
                        .catch((err) => showToast(formatChaosErrorMessage(err)))
                        .finally(() => setChaosBusy(false));
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: '10px 13px',
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.35)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffffff', color: '#1b0b4b', fontWeight: 900 }}
                  disabled={!chaosCodeInput.trim() || chaosBusy}
                  onClick={() => {
                    if (!chaosCodeInput.trim() || chaosBusy) return;
                    setChaosBusy(true);
                    void joinChaosRoom({ roomCode: chaosCodeInput.trim() })
                      .then((r) => navigate(`/games/chaos/${r.id}`))
                      .catch((err) => showToast(formatChaosErrorMessage(err)))
                      .finally(() => setChaosBusy(false));
                  }}
                >
                  {chaosBusy ? <Loader2 size={14} className="spin" /> : 'Katıl'}
                </button>
              </div>
            </section>

            {chaosStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>👑 Kaos Parkuru İstatistiklerin</h3>
                  <span className="reka-games-count">🪙 {chaosStats.coins} Altın</span>
                </div>
                <div className="reka-games-stats-grid">
                  <div className="reka-games-stat-card">
                    <span>Taç (Şampiyonluk)</span>
                    <strong>{chaosStats.crowns_won}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>Toplam Maç</span>
                    <strong>{chaosStats.matches_played}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>Geçilen Tur</span>
                    <strong>{chaosStats.rounds_qualified}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>En Hızlı Bitiş</span>
                    <strong>
                      {chaosStats.best_race_ms
                        ? `${(chaosStats.best_race_ms / 1000).toFixed(1)}s`
                        : '—'}
                    </strong>
                  </div>
                </div>
              </section>
            )}

            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🌐 Açık Kaos Parkuru Odaları</h3>
                <span className="reka-games-count">{chaosOpenRooms.length} oda</span>
              </div>
              {chaosOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Henüz açık turnuva yok. Yukarıdan 1–30 oyunculu özel oda kur veya 30 haritalı
                  botlu turnuvaya hemen dal!
                </div>
              ) : (
                <div className="reka-games-list">
                  {chaosOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oda'}
                        username={openRoom.host?.username || 'reka'}
                        size={40}
                      />
                      <div className="reka-games-match-meta">
                        <strong>
                          {openRoom.host?.display_name || 'Reka Oyuncusu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.round_count} Tur · {openRoom.player_count}/{openRoom.max_players} oyuncu
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinChaosRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/chaos/${joined.id}`))
                            .catch((e) => showToast(formatChaosErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {chaosHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Kaos Parkuru Turnuvaların</h3>
                  <span className="reka-games-count">{chaosHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {chaosHistory.map((h) => {
                    const isChamp = h.winner_user_id === user?.id;
                    return (
                      <div key={h.id} className="reka-games-match-row">
                        <div style={{ fontSize: 24 }}>{isChamp ? '👑' : '🏁'}</div>
                        <div className="reka-games-match-meta">
                          <strong>
                            {h.round_count} Turlu Kaos Parkuru {isChamp ? '· ŞAMPİYON!' : ''}
                          </strong>
                          <span>
                            {h.player_count || 1} oyuncu ·{' '}
                            {formatRelativeTurkishTime(h.played_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'basketball' ? (
          <>
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(145deg, #0d224a 0%, #1d4ed8 46%, #ea580c 100%)',
                borderColor: 'rgba(255,225,77,0.65)',
                color: '#ffffff',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{ background: 'linear-gradient(135deg, #ffe14d, #f97316)', color: '#0d224a' }}
                >
                  <span>🏀</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#ffe14d' }}>
                    5 ÖZGÜN 3D SAHA · POTAYA ATIŞ & 2v2 MULTIPLAYER
                  </span>
                  <h2 style={{ color: '#ffffff' }}>REKA BASKETBOL DÜELLOSU</h2>
                  <p style={{ color: 'rgba(255,255,255,0.92)' }}>
                    Gerçek panya, çember ve esneyen 3D file fiziği! Potaya Atış yarışması ve 12 özel
                    çalımlı, 8 smaçlı, pas/alley-oop/bloklu 2v2 basketbol maçları.
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                  onClick={() => navigate('/games/basketball/new')}
                >
                  <Trophy size={16} />
                  <span>Modlar & Stüdyo</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.5)' }}
                  onClick={() => navigate('/games/basketball/practice?mode=shootout&court=street_court&shots=10&bots=0')}
                >
                  <Play size={16} />
                  <span>Potaya Atış</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.4)' }}
                  onClick={() => setInviteForGame('basketball')}
                >
                  <Send size={16} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <input
                  type="text"
                  placeholder="Oda kodu gir (örn: BASKET482)..."
                  value={bbCodeInput}
                  onChange={(e) => setBbCodeInput(e.target.value.toUpperCase())}
                  style={{
                    flex: 1,
                    padding: '10px 13px',
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.35)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffffff', color: '#0d224a', fontWeight: 900 }}
                  disabled={!bbCodeInput.trim() || bbBusy}
                  onClick={() => {
                    if (!bbCodeInput.trim() || bbBusy) return;
                    setBbBusy(true);
                    void joinBasketballRoom({ roomCode: bbCodeInput.trim() })
                      .then((r) => navigate(`/games/basketball/${r.id}`))
                      .catch((err) => showToast(formatBasketballErrorMessage(err)))
                      .finally(() => setBbBusy(false));
                  }}
                >
                  {bbBusy ? <Loader2 size={14} className="spin" /> : 'Katıl'}
                </button>
              </div>
            </section>

            {bbStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>🏀 Basketbol İstatistiklerin</h3>
                  <span className="reka-games-count">🪙 {bbStats.coins} Altın</span>
                </div>
                <div className="reka-games-stats-grid">
                  <div className="reka-games-stat-card">
                    <span>Galibiyet</span>
                    <strong>{bbStats.wins}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>Toplam Sayı</span>
                    <strong>{bbStats.total_points}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>En İyi Atış</span>
                    <strong>{bbStats.best_shootout_score}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>Maç</span>
                    <strong>{bbStats.matches_played}</strong>
                  </div>
                </div>
              </section>
            )}

            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🌐 Açık Basketbol Odaları</h3>
                <span className="reka-games-count">{bbOpenRooms.length} oda</span>
              </div>
              {bbOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Henüz açık basketbol odası yok. Yeni oda kur veya hemen 2v2 / Potaya Atış maçına gir!
                </div>
              ) : (
                <div className="reka-games-list">
                  {bbOpenRooms.map((r) => (
                    <div key={r.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={r.host?.avatar_url}
                        displayName={r.host?.display_name || 'Oda'}
                        username={r.host?.username || 'reka'}
                        size={40}
                      />
                      <div className="reka-games-match-meta">
                        <strong>
                          {r.host?.display_name || 'Oyuncu'} · #{r.room_code}
                        </strong>
                        <span>
                          {r.mode === 'match_2v2' ? '2v2 Maç' : 'Potaya Atış'} · {r.player_count}/{r.max_players}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() =>
                          void joinBasketballRoom({ roomId: r.id })
                            .then((j) => navigate(`/games/basketball/${j.id}`))
                            .catch((e) => showToast(formatBasketballErrorMessage(e)))
                        }
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {bbHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Basketbol Maçların</h3>
                  <span className="reka-games-count">{bbHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {bbHistory.map((h) => (
                    <div key={h.id} className="reka-games-match-row">
                      <div style={{ fontSize: 24 }}>🏀</div>
                      <div className="reka-games-match-meta">
                        <strong>
                          {h.mode === 'match_2v2' ? `2v2 Maç (${h.blue_score}-${h.red_score})` : 'Potaya Atış'}
                        </strong>
                        <span>{formatRelativeTurkishTime(h.played_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : activeTab === 'squid' ? (
          <>
            <section
              className="reka-games-hero-card"
              style={{
                background: 'linear-gradient(145deg, #064e3b 0%, #0c6b58 46%, #e11d64 100%)',
                borderColor: 'rgba(253,164,175,0.75)',
                color: '#ffffff',
              }}
            >
              <div className="reka-games-hero-top">
                <div
                  className="reka-td-hero-emblem"
                  aria-hidden="true"
                  style={{ background: '#111827', color: '#fda4af', fontWeight: 900, fontSize: '0.95rem' }}
                >
                  <span>○△□</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker" style={{ color: '#ffe14d' }}>
                    SEZON 1 · 7 SIRALI ETAP · 20–456 OYUNCU
                  </span>
                  <h2 style={{ color: '#ffffff' }}>REKA SQUID GAME TURNUVASI</h2>
                  <p style={{ color: 'rgba(255,255,255,0.92)' }}>
                    Yatakhane, Pembe Merdivenler ve 7 tam oynanabilir etap: Ddakji, Kırmızı/Yeşil Işık,
                    Dalgona, Halat Çekme, Misket, Cam Köprü ve Squid Game Finali!
                  </p>
                </div>
              </div>

              <div className="reka-games-hero-actions">
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffe14d', color: '#0b1428', fontWeight: 900 }}
                  onClick={() => navigate('/games/squid/new')}
                >
                  <Trophy size={16} />
                  <span>Turnuva & 20+ Online</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.5)' }}
                  onClick={() => navigate('/games/squid/practice?capacity=50&difficulty=normal&ddakji=1')}
                >
                  <Play size={16} />
                  <span>Hızlı Botlu Turnuva (50)</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.4)' }}
                  onClick={() => setInviteForGame('squid')}
                >
                  <Send size={16} />
                  <span>Arkadaş Davet Et</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <input
                  type="text"
                  placeholder="Oda kodu gir (örn: SQUID456)..."
                  value={sqCodeInput}
                  onChange={(e) => setSqCodeInput(e.target.value.toUpperCase())}
                  style={{
                    flex: 1,
                    padding: '10px 13px',
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.35)',
                    background: 'rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  style={{ background: '#ffffff', color: '#0b1428', fontWeight: 900 }}
                  disabled={!sqCodeInput.trim() || sqBusy}
                  onClick={() => {
                    if (!sqCodeInput.trim() || sqBusy) return;
                    setSqBusy(true);
                    void joinSquidRoom({ roomCode: sqCodeInput.trim() })
                      .then((r) => navigate(`/games/squid/${r.id}`))
                      .catch((err) => showToast(formatSquidErrorMessage(err)))
                      .finally(() => setSqBusy(false));
                  }}
                >
                  {sqBusy ? <Loader2 size={14} className="spin" /> : 'Katıl'}
                </button>
              </div>
            </section>

            {sqStats && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>○ △ □ Turnuva İstatistiklerin</h3>
                  <span className="reka-games-count">{sqStats.tournaments_played} Turnuva</span>
                </div>
                <div className="reka-games-stats-grid">
                  <div className="reka-games-stat-card">
                    <span>Şampiyonluk</span>
                    <strong>{sqStats.championships_won}</strong>
                  </div>
                  <div className="reka-games-stat-card">
                    <span>Geçilen Etap</span>
                    <strong>{sqStats.stages_cleared}</strong>
                  </div>
                </div>
              </section>
            )}

            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>🌐 Açık 20+ Kişilik Turnuvalar</h3>
                <span className="reka-games-count">{sqOpenRooms.length} oda</span>
              </div>
              {sqOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Henüz açık turnuva yok. Hemen 20–456 kişilik botlu veya online turnuva başlat!
                </div>
              ) : (
                <div className="reka-games-list">
                  {sqOpenRooms.map((r) => (
                    <div key={r.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={r.host?.avatar_url}
                        displayName={r.host?.display_name || 'Oda'}
                        username={r.host?.username || 'reka'}
                        size={40}
                      />
                      <div className="reka-games-match-meta">
                        <strong>
                          {r.host?.display_name || 'Yönetici'} · #{r.room_code}
                        </strong>
                        <span>
                          👥 {r.human_count}/20+ gerçek · Kapasite {r.capacity}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() =>
                          void joinSquidRoom({ roomId: r.id })
                            .then((j) => navigate(`/games/squid/${j.id}`))
                            .catch((e) => showToast(formatSquidErrorMessage(e)))
                        }
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {sqHistory.length > 0 && (
              <section className="reka-games-section">
                <div className="reka-games-section-head">
                  <h3>📜 Son Squid Game Turnuvaların</h3>
                  <span className="reka-games-count">{sqHistory.length} kayıt</span>
                </div>
                <div className="reka-games-list">
                  {sqHistory.map((h) => (
                    <div key={h.id} className="reka-games-match-row">
                      <div style={{ fontSize: 20, fontWeight: 900, color: '#e11d64' }}>○△□</div>
                      <div className="reka-games-match-meta">
                        <strong>
                          {h.capacity} Kişilik Turnuva · Kazanan #{String(h.winner_number || 456).padStart(3, '0')}
                        </strong>
                        <span>{formatRelativeTurkishTime(h.played_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {/* Doğruluk mu Cesaret mi? 3D Hero Kartı */}
            <section className="reka-games-hero-card reka-td-hub-hero">
              <div className="reka-games-hero-top">
                <div className="reka-td-hero-emblem" aria-hidden="true">
                  <span>🍾</span>
                </div>
                <div className="reka-games-hero-copy">
                  <span className="reka-games-kicker">
                    3D FİZİKSEL ŞİŞE · 3–12 OYUNCU · 16:9 YATAY
                  </span>
                  <h2>Doğruluk mu Cesaret mi? 3D</h2>
                  <p>
                    Yuvarlak 3D masada cam şişeyi çevir! Hazır görev yok — oyuncular kendi Doğruluk
                    sorularını ve Cesaret görevlerini yazar, güvenlik filtresi ve ikili onay sistemi
                    korur.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>Kapasite:</span>
                {[4, 6, 8, 12].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-chess-tc-pill ${tdMaxPlayers === cnt ? 'is-active' : ''}`}
                    onClick={() => setTdMaxPlayers(cnt)}
                  >
                    {cnt} Kişi
                  </button>
                ))}
                <span style={{ fontSize: 12, opacity: 0.85, fontWeight: 700, marginLeft: 4 }}>Tur:</span>
                {[10, 15, 20, 0].map((rd) => (
                  <button
                    key={rd}
                    type="button"
                    className={`reka-chess-tc-pill ${tdRounds === rd ? 'is-active' : ''}`}
                    onClick={() => setTdRounds(rd)}
                  >
                    {rd === 0 ? 'Sınırsız' : `${rd}`}
                  </button>
                ))}
              </div>

              <div className="reka-games-hero-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={tdBusy}
                  onClick={() => void handleCreateTruthDareRoom()}
                >
                  {tdBusy ? <Loader2 size={15} className="spin" /> : <Crown size={15} />}
                  <span>Özel Oda Oluştur</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setInviteForGame('truthdare')}
                >
                  <Send size={15} />
                  <span>Arkadaşlarla Oyna</span>
                </button>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--ghost"
                  onClick={() => setTdRulesOpen(true)}
                >
                  <BookOpen size={15} />
                  <span>Kurallar</span>
                </button>
              </div>

              {/* Oda Koduyla Katıl */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  value={tdCodeInput}
                  onChange={(e) => setTdCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinTruthDareByCode();
                  }}
                  placeholder="Oda kodu gir (örn: REKA-4821 veya 4821)"
                  maxLength={12}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 38,
                    padding: '0 12px',
                    borderRadius: 11,
                    border: '1px solid rgba(253,230,138,0.35)',
                    background: 'rgba(15,23,42,0.72)',
                    color: '#f8fafc',
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  disabled={tdJoinBusy || !tdCodeInput.trim()}
                  onClick={() => void handleJoinTruthDareByCode()}
                >
                  {tdJoinBusy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>Odaya Katıl</span>
                </button>
              </div>
            </section>

            {/* Anında 3D Botlu Masa (3-12 Kişi) */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Sparkles size={15} />
                  <span>Anında 3D Botlu Masa (3–12 Kişi)</span>
                </h3>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: 12,
                  borderRadius: 16,
                  background: 'var(--bg-card, #fff)',
                  border: '1px solid var(--border-subtle, rgba(148,163,184,0.22))',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.78 }}>Masa:</span>
                  {[3, 4, 6, 8, 12].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`reka-chess-tc-pill ${tdBotCount === cnt ? 'is-active' : ''}`}
                      onClick={() => setTdBotCount(cnt)}
                    >
                      {cnt} Kişi
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => navigate(`/games/truthdare/practice?players=${tdBotCount}`)}
                >
                  <Play size={15} />
                  <span>3D Şişe Masasına Otur ({tdBotCount} Oyuncu)</span>
                </button>
              </div>
            </section>

            {/* İstatistikler */}
            <section className="reka-games-stats-grid">
              <div className="reka-games-stat-card">
                <Trophy size={16} />
                <strong>{tdStats?.total_points ?? 0}</strong>
                <span>Toplam Puan</span>
              </div>
              <div className="reka-games-stat-card">
                <Flame size={16} />
                <strong>{tdStats?.dares_completed ?? 0}</strong>
                <span>Cesaret</span>
              </div>
              <div className="reka-games-stat-card">
                <Eye size={16} />
                <strong>{tdStats?.truths_completed ?? 0}</strong>
                <span>Doğruluk</span>
              </div>
              <div className="reka-games-stat-card">
                <Zap size={16} />
                <strong>×{tdStats?.best_streak ?? 0}</strong>
                <span>En İyi Seri</span>
              </div>
            </section>

            {/* Açık Odalar */}
            <section className="reka-games-section">
              <div className="reka-games-section-head">
                <h3>
                  <Users size={15} />
                  <span>Açık Doğruluk / Cesaret Odaları</span>
                </h3>
              </div>
              {tdOpenRooms.length === 0 ? (
                <div className="reka-games-empty">
                  Şu an bekleyen açık oda yok. Özel Oda Oluştur ile masanı kurup arkadaşlarını davet et!
                </div>
              ) : (
                <div className="reka-games-list">
                  {tdOpenRooms.map((openRoom) => (
                    <div key={openRoom.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={openRoom.host?.avatar_url}
                        displayName={openRoom.host?.display_name || 'Oyuncu'}
                        username={openRoom.host?.username || 'reka'}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>
                          @{openRoom.host?.username || 'oyuncu'} · #{openRoom.room_code}
                        </strong>
                        <span>
                          {openRoom.player_count}/{openRoom.max_players} oyuncu
                        </span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        onClick={() => {
                          void joinTruthDareRoom({ roomId: openRoom.id })
                            .then((joined) => navigate(`/games/truthdare/${joined.id}`))
                            .catch((e) => showToast(formatTruthDareErrorMessage(e)));
                        }}
                      >
                        <Play size={13} />
                        <span>Katıl</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <BackgammonRulesModal open={bgRulesOpen} onClose={() => setBgRulesOpen(false)} />
        <UnoRulesModal open={unoRulesOpen} onClose={() => setUnoRulesOpen(false)} />
        <HangmanRulesModal open={hmRulesOpen} onClose={() => setHmRulesOpen(false)} />
        <VampireRulesModal open={vvRulesOpen} onClose={() => setVvRulesOpen(false)} />
        <WhoAmIRulesModal open={waRulesOpen} onClose={() => setWaRulesOpen(false)} />
        <TruthDareRulesModal open={tdRulesOpen} onClose={() => setTdRulesOpen(false)} />
        <LiarCafeRulesModal open={lcRulesOpen} onClose={() => setLcRulesOpen(false)} />
        <DrawGuessRulesModal open={dgRulesOpen} onClose={() => setDgRulesOpen(false)} />
        <MoleRulesModal open={moleRulesOpen} onClose={() => setMoleRulesOpen(false)} />
        <EmojiGuessRulesModal open={egRulesOpen} onClose={() => setEgRulesOpen(false)} />

        {/* Arkadaş Davet Modalı */}
        {inviteForGame && (
          <div className="reka-bil-modal-backdrop" onClick={() => setInviteForGame(null)}>
            <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-bil-modal-head">
                <h3>
                  {inviteForGame === 'billiards'
                    ? 'Arkadaşını 3D Bilardo’ya Davet Et'
                    : inviteForGame === 'chess'
                      ? 'Arkadaşını 3D Satranç’a Davet Et'
                      : inviteForGame === 'backgammon'
                        ? 'Arkadaşını Çevrim İçi Tavla’ya Davet Et'
                        : inviteForGame === 'uno'
                          ? 'Arkadaşını Klasik UNO’ya Davet Et'
                          : inviteForGame === 'hangman'
                            ? 'Arkadaşını Adam Asmaca 3D’ye Davet Et'
                            : inviteForGame === 'vampire'
                              ? 'Arkadaşını Vampir Köylü 3D’ye Davet Et'
                              : inviteForGame === 'whoami'
                                ? 'Arkadaşını Ben Kimim? 3D’ye Davet Et'
                                : inviteForGame === 'liarcafe'
                                  ? 'Arkadaşını Yalancı Kahvehane 3D’ye Davet Et'
                                  : inviteForGame === 'drawguess'
                                    ? 'Arkadaşını Çiz ve Tahmin’e Davet Et'
                                    : inviteForGame === 'mole'
                                      ? 'Arkadaşını Köstebek Kim?’e Davet Et'
                                      : inviteForGame === 'emojiguess'
                                        ? 'Arkadaşını Emoji Anlat ve Tahmin Et’e Davet Et'
                                        : inviteForGame === 'bowling'
                                          ? 'Arkadaşını 3D Bowling Salonuna Davet Et'
                                          : inviteForGame === 'jenga'
                                            ? 'Arkadaşını 3D Jenga Masasına Davet Et'
                                            : inviteForGame === 'minigolf'
                                              ? 'Arkadaşını 3D Mini Golf’e Davet Et'
                                              : inviteForGame === 'chaos'
                                                ? 'Arkadaşını REKA KAOS PARKURU’na Davet Et'
                                                : inviteForGame === 'basketball'
                                                  ? 'Arkadaşını 3D Basketbol Düellosu’na Davet Et'
                                                  : inviteForGame === 'squid'
                                                    ? 'Arkadaşını Squid Game Turnuvasına Davet Et'
                                                    : 'Arkadaşını Doğruluk mu Cesaret mi?’ye Davet Et'}
                </h3>
                <button
                  type="button"
                  className="reka-bil-icon-btn"
                  onClick={() => setInviteForGame(null)}
                >
                  <X size={17} />
                </button>
              </div>

              {inviteForGame === 'chess' && (
                <div className="reka-chess-tc-row">
                  {CHESS_TIME_CONTROLS.map((tc) => (
                    <button
                      key={tc.seconds}
                      type="button"
                      className={`reka-chess-tc-pill ${
                        chessTimeControl === tc.seconds ? 'is-active' : ''
                      }`}
                      onClick={() => setChessTimeControl(tc.seconds)}
                    >
                      {tc.shortLabel}
                    </button>
                  ))}
                </div>
              )}

              <div className="reka-games-search-box">
                <Search size={16} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Kullanıcı adı veya isim ara..."
                  autoFocus
                />
              </div>
              <div className="reka-games-invite-results">
                {searching ? (
                  <div className="reka-games-empty">Aranıyor...</div>
                ) : searchResults.length === 0 ? (
                  <div className="reka-games-empty">
                    {searchQuery.trim()
                      ? 'Kullanıcı bulunamadı.'
                      : 'Davet etmek istediğin arkadaşının kullanıcı adını yaz.'}
                  </div>
                ) : (
                  searchResults.map((p) => (
                    <div key={p.id} className="reka-games-match-row">
                      <RekaAvatar
                        src={resolveAvatarUrl(p)}
                        displayName={p.display_name}
                        username={p.username}
                        size={38}
                      />
                      <div className="reka-games-match-info">
                        <strong>{p.display_name}</strong>
                        <span>@{p.username}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-bil-mini-accept"
                        disabled={sendingInviteId === p.id}
                        onClick={() => void handleInviteFriend(p)}
                      >
                        {sendingInviteId === p.id ? (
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
      </div>
    </MainLayout>
  );
}
