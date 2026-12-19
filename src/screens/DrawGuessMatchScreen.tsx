import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Lightbulb,
  Loader2,
  Palette,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  DrawGuessCanvas,
  type DrawGuessCanvasHandle,
} from '../games/drawguess/DrawGuessCanvas';
import { DrawGuessRulesModal } from '../games/drawguess/DrawGuessRulesModal';
import {
  buildBotSketchCommands,
  computeGuesserPoints,
  DRAWER_POINTS_PER_GUESS,
  evaluateTurkishGuess,
  maskSecretWord,
  pickTwoWordOptions,
  revealOneMaskLetter,
} from '../games/drawguess/drawGuessEngine';
import { drawGuessSound } from '../games/drawguess/drawGuessSoundEngine';
import {
  DRAWGUESS_CHAT_EMOJIS,
  type DrawBroadcastPacket,
  type DrawGuessMessageRecord,
  type DrawGuessPhase,
  type DrawGuessTurnSummary,
  type DrawGuessWordOption,
} from '../games/drawguess/types';
import {
  DRAWGUESS_DEFAULT_CATEGORY_IDS,
  getDrawGuessCategory,
} from '../games/drawguess/wordbank';
import {
  advanceDrawGuessTurnServer,
  chooseDrawGuessWordServer,
  fetchDrawGuessRoomBundle,
  finishDrawGuessTurnServer,
  formatDrawGuessErrorMessage,
  inviteDrawGuessPlayer,
  joinDrawGuessRoom,
  leaveDrawGuessRoomServer,
  restartDrawGuessMatchServer,
  revealDrawGuessHintServer,
  sendDrawGuessHeartbeat,
  setDrawGuessReady,
  startDrawGuessGame,
  submitDrawGuessGuessServer,
  subscribeToDrawGuessRoom,
  type DrawGuessRoomBundle,
  type DrawGuessRoomSubscription,
} from '../services/drawGuessService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';

interface PracticePlayer {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isBot: boolean;
  isHost: boolean;
  isReady: boolean;
  score: number;
  hasGuessedCurrent: boolean;
  currentTurnPoints: number;
}

interface PracticeState {
  phase: DrawGuessPhase;
  currentRound: number;
  totalRounds: number;
  targetScore: number;
  drawSeconds: number;
  categoryIds: string[];
  players: PracticePlayer[];
  currentDrawerId: string;
  currentCategoryId: string;
  wordOptions: [DrawGuessWordOption, DrawGuessWordOption];
  secretWord: string | null;
  wordMask: string | null;
  hintCount: number;
  revealedWord: string | null;
  turnSummary: DrawGuessTurnSummary | null;
  usedWords: string[];
  winnerId: string | null;
  phaseDeadlineMs: number | null;
  messages: DrawGuessMessageRecord[];
}

function createInitialPracticeState(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  categoryIds: string[];
  targetScore: number;
  drawSeconds: number;
  totalRounds: number;
}): PracticeState {
  const players: PracticePlayer[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername,
      displayName: params.myDisplayName,
      avatarUrl: params.myAvatarUrl,
      isBot: false,
      isHost: true,
      isReady: true,
      score: 0,
      hasGuessedCurrent: false,
      currentTurnPoints: 0,
    },
    {
      id: 'bot-efe',
      seatIndex: 1,
      username: 'efe_cizer',
      displayName: 'Efe',
      avatarUrl: null,
      isBot: true,
      isHost: false,
      isReady: true,
      score: 0,
      hasGuessedCurrent: false,
      currentTurnPoints: 0,
    },
    {
      id: 'bot-nil',
      seatIndex: 2,
      username: 'nil_sanat',
      displayName: 'Nil',
      avatarUrl: null,
      isBot: true,
      isHost: false,
      isReady: true,
      score: 0,
      hasGuessedCurrent: false,
      currentTurnPoints: 0,
    },
    {
      id: 'bot-arda',
      seatIndex: 3,
      username: 'arda_pro',
      displayName: 'Arda',
      avatarUrl: null,
      isBot: true,
      isHost: false,
      isReady: true,
      score: 0,
      hasGuessedCurrent: false,
      currentTurnPoints: 0,
    },
  ];

  const opts = pickTwoWordOptions(params.categoryIds, []);
  return {
    phase: 'choosing_word',
    currentRound: 1,
    totalRounds: params.totalRounds,
    targetScore: params.targetScore,
    drawSeconds: params.drawSeconds,
    categoryIds: params.categoryIds,
    players,
    currentDrawerId: params.myId,
    currentCategoryId: opts[0].categoryId,
    wordOptions: opts,
    secretWord: null,
    wordMask: null,
    hintCount: 0,
    revealedWord: null,
    turnSummary: null,
    usedWords: [],
    winnerId: null,
    phaseDeadlineMs: Date.now() + 18000,
    messages: [
      {
        id: 'sys-start',
        room_id: 'practice',
        sender_id: null,
        sender_name: 'Sistem',
        body: 'Pratik masası başladı! İki kelimeden birini seçip çizmeye başla.',
        kind: 'system',
        points_awarded: 0,
        created_at: new Date().toISOString(),
      },
    ],
  };
}

export function DrawGuessMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomId && !roomCode;
  const myId = user?.id || 'local-player';
  const myUsername = profile?.username || 'oyuncu';
  const myDisplayName = profile?.display_name || profile?.username || 'Sen';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const practiceConfig = useMemo(() => {
    const rawCats = (searchParams.get('cats') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const target = Number(searchParams.get('target') || '120');
    const secs = Number(searchParams.get('secs') || '80');
    const rounds = Number(searchParams.get('rounds') || '3');
    return {
      categoryIds: rawCats.length > 0 ? rawCats : DRAWGUESS_DEFAULT_CATEGORY_IDS,
      targetScore: [60, 90, 120, 180, 240].includes(target) ? target : 120,
      drawSeconds: [60, 80, 100, 120].includes(secs) ? secs : 80,
      totalRounds: [2, 3, 5, 7, 10].includes(rounds) ? rounds : 3,
    };
  }, [searchParams]);

  const [practiceState, setPracticeState] = useState<PracticeState>(() =>
    createInitialPracticeState({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      ...practiceConfig,
    })
  );

  const [onlineBundle, setOnlineBundle] = useState<DrawGuessRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState<boolean>(!isPractice);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drawerLocalOptions, setDrawerLocalOptions] = useState<
    [DrawGuessWordOption, DrawGuessWordOption] | null
  >(null);
  const [turnSnapshotUrl, setTurnSnapshotUrl] = useState<string | null>(null);

  const [guessInput, setGuessInput] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});
  const [sfxMuted, setSfxMuted] = useState(() => drawGuessSound.isMuted());
  const [copiedCode, setCopiedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const canvasRef = useRef<DrawGuessCanvasHandle | null>(null);
  const subRef = useRef<DrawGuessRoomSubscription | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastTurnIndexRef = useRef<number>(-1);
  const lastPhaseRef = useRef<DrawGuessPhase>('lobby');
  const phaseLockRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(iv);
  }, []);

  // Oda koduyla doğrudan katılım rotası (/games/drawguess/join/:roomCode)
  useEffect(() => {
    if (!roomCode || roomId) return;
    let active = true;
    setLoadingOnline(true);
    void joinDrawGuessRoom({ roomCode })
      .then((joined) => {
        if (active) navigate(`/games/drawguess/${joined.id}`, { replace: true });
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(formatDrawGuessErrorMessage(err));
          setLoadingOnline(false);
        }
      });
    return () => {
      active = false;
    };
  }, [roomCode, roomId, navigate]);

  const refreshOnline = useCallback(async () => {
    if (!roomId) return;
    try {
      const b = await fetchDrawGuessRoomBundle(roomId);
      if (!b) {
        setErrorMsg('Çiz ve Tahmin odası bulunamadı.');
        setLoadingOnline(false);
        return;
      }
      setOnlineBundle(b);
      setLoadingOnline(false);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(formatDrawGuessErrorMessage(err));
      setLoadingOnline(false);
    }
  }, [roomId]);

  // Online Realtime + Canlı Çizim Broadcast Senkronizasyonu
  useEffect(() => {
    if (isPractice || !roomId || !user?.id) return;
    let active = true;
    setLoadingOnline(true);

    void joinDrawGuessRoom({ roomId })
      .catch(() => {})
      .finally(() => {
        if (active) void refreshOnline();
      });

    const sub = subscribeToDrawGuessRoom(roomId, {
      onRoomChanged: (updatedRoom) => {
        if (!active) return;
        setOnlineBundle((prev) => (prev ? { ...prev, room: updatedRoom } : prev));
        void refreshOnline();
      },
      onPlayersChanged: () => {
        if (active) void refreshOnline();
      },
      onMessageInserted: (msg) => {
        if (!active) return;
        if (msg.kind === 'correct') drawGuessSound.playCorrectGuess();
        setOnlineBundle((prev) => {
          if (!prev) return prev;
          if (prev.messages.some((m) => m.id === msg.id)) return prev;
          return { ...prev, messages: [...prev.messages.slice(-79), msg] };
        });
      },
      onDrawPacket: (packet) => {
        if (!active) return;
        if (packet.type === 'sync_request') {
          // Aktif çizen isek yeniden bağlanan oyuncuya mevcut çizimi anında gönder!
          if (
            onlineBundle?.room.current_drawer_id === user.id &&
            canvasRef.current
          ) {
            sub.sendDrawPacket({
              type: 'sync_state',
              targetId: packet.requesterId,
              commands: canvasRef.current.getCommands(),
            });
          }
          return;
        }
        if (packet.type === 'sync_state' && packet.targetId && packet.targetId !== user.id) {
          return;
        }
        canvasRef.current?.applyRemotePacket(packet);
      },
      onConnectionStatus: (conn) => {
        if (conn && active) {
          void refreshOnline();
          sub.sendDrawPacket({ type: 'sync_request', requesterId: user.id });
        }
      },
    });
    subRef.current = sub;

    const hb = window.setInterval(() => {
      void sendDrawGuessHeartbeat(roomId).catch(() => {});
    }, 10000);

    return () => {
      active = false;
      window.clearInterval(hb);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, roomId, user?.id, refreshOnline]);

  // Birleştirilmiş ekran görünüm modeli
  const view = useMemo(() => {
    if (isPractice) {
      return {
        phase: practiceState.phase,
        roomCode: 'PRATİK',
        isPublic: true,
        hostId: myId,
        maxPlayers: practiceState.players.length,
        targetScore: practiceState.targetScore,
        drawSeconds: practiceState.drawSeconds,
        totalRounds: practiceState.totalRounds,
        currentRound: practiceState.currentRound,
        turnIndex: practiceState.currentRound * 10 + practiceState.usedWords.length,
        categoryIds: practiceState.categoryIds,
        currentDrawerId: practiceState.currentDrawerId,
        currentCategoryId: practiceState.currentCategoryId,
        wordMask: practiceState.wordMask,
        hintCount: practiceState.hintCount,
        revealedWord: practiceState.revealedWord,
        turnSummary: practiceState.turnSummary,
        winnerId: practiceState.winnerId,
        phaseDeadlineMs: practiceState.phaseDeadlineMs,
        myChosenWord: practiceState.currentDrawerId === myId ? practiceState.secretWord : null,
        wordOptions: practiceState.wordOptions,
        usedWords: practiceState.usedWords,
        messages: practiceState.messages,
        players: practiceState.players.map((p) => ({
          id: p.id,
          seatIndex: p.seatIndex,
          username: p.username,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl,
          isHost: p.isHost,
          isReady: p.isReady,
          score: p.score,
          hasGuessedCurrent: p.hasGuessedCurrent,
          currentTurnPoints: p.currentTurnPoints,
          isBot: p.isBot,
        })),
      };
    }

    const r = onlineBundle?.room;
    const pls = (onlineBundle?.players || []).filter((p) => p.status === 'joined');
    return {
      phase: (r?.phase || 'lobby') as DrawGuessPhase,
      roomCode: r?.room_code || '',
      isPublic: r?.is_public !== false,
      hostId: r?.host_id || '',
      maxPlayers: r?.max_players || 8,
      targetScore: r?.target_score || 120,
      drawSeconds: r?.draw_seconds || 80,
      totalRounds: r?.total_rounds || 3,
      currentRound: r?.current_round || 1,
      turnIndex: r?.turn_index || 0,
      categoryIds: r?.category_ids || DRAWGUESS_DEFAULT_CATEGORY_IDS,
      currentDrawerId: r?.current_drawer_id || null,
      currentCategoryId: r?.current_category_id || null,
      wordMask: r?.word_mask || null,
      hintCount: r?.hint_count || 0,
      revealedWord: r?.revealed_word || null,
      turnSummary: r?.turn_summary_json || null,
      winnerId: r?.winner_id || null,
      phaseDeadlineMs: r?.phase_deadline_at ? Date.parse(r.phase_deadline_at) : null,
      myChosenWord:
        r?.current_drawer_id === myId ? onlineBundle?.mySecret?.chosen_word || null : null,
      wordOptions: drawerLocalOptions,
      usedWords: r?.used_words || [],
      messages: onlineBundle?.messages || [],
      players: pls.map((p) => ({
        id: p.user_id,
        seatIndex: p.seat_index,
        username: p.profile?.username || 'reka',
        displayName: p.profile?.display_name || p.profile?.username || 'Oyuncu',
        avatarUrl: p.profile?.avatar_url ?? null,
        isHost: p.user_id === r?.host_id,
        isReady: p.is_ready,
        score: p.score,
        hasGuessedCurrent: p.has_guessed_current,
        currentTurnPoints: p.current_turn_points,
        isBot: false,
      })),
    };
  }, [isPractice, practiceState, onlineBundle, myId, drawerLocalOptions]);

  const isDrawer = view.currentDrawerId === myId;
  const myPlayer = view.players.find((p) => p.id === myId) || null;
  const currentDrawer = view.players.find((p) => p.id === view.currentDrawerId) || null;
  const activeCategory = getDrawGuessCategory(view.currentCategoryId || view.categoryIds[0]);

  // Çizim sırası online modda bana geldiğinde seçili kategorilerden 2 taze kelime hazırla!
  useEffect(() => {
    if (isPractice) return;
    if (view.phase === 'choosing_word' && isDrawer) {
      const opts = pickTwoWordOptions(view.categoryIds, view.usedWords);
      setDrawerLocalOptions(opts);
      drawGuessSound.playTurnStart();
    } else {
      setDrawerLocalOptions(null);
    }
  }, [isPractice, view.phase, isDrawer, view.turnIndex]);

  // Yeni turda tuvali sıfırla, tur sonunda snapshot al
  useEffect(() => {
    if (view.phase === 'choosing_word' && view.turnIndex !== lastTurnIndexRef.current) {
      lastTurnIndexRef.current = view.turnIndex;
      canvasRef.current?.resetCanvas();
      setTurnSnapshotUrl(null);
    }
    if (view.phase !== lastPhaseRef.current) {
      if (view.phase === 'turn_result') {
        setTurnSnapshotUrl(canvasRef.current?.captureSnapshot() ?? null);
        drawGuessSound.playRoundEnd();
      } else if (view.phase === 'finished') {
        drawGuessSound.playVictory();
      }
      lastPhaseRef.current = view.phase;
    }
  }, [view.phase, view.turnIndex]);

  // Sohbet otomatik en alta kaydır
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [view.messages.length]);

  const secondsLeft = useMemo(() => {
    if (!view.phaseDeadlineMs) return null;
    return Math.max(0, Math.ceil((view.phaseDeadlineMs - nowMs) / 1000));
  }, [view.phaseDeadlineMs, nowMs]);

  // Son 8 saniyede hafif geri sayım tiki
  const lastTickSecRef = useRef<number>(-1);
  useEffect(() => {
    if (
      view.phase === 'drawing' &&
      secondsLeft !== null &&
      secondsLeft > 0 &&
      secondsLeft <= 8 &&
      secondsLeft !== lastTickSecRef.current
    ) {
      lastTickSecRef.current = secondsLeft;
      drawGuessSound.playTickUrgent();
    }
  }, [view.phase, secondsLeft]);

  // ── Pratik Mod Yardımcıları ──
  const closePracticeTurn = useCallback((prev: PracticeState): PracticeState => {
    if (prev.phase !== 'drawing') return prev;
    const guessers = prev.players
      .filter((p) => p.hasGuessedCurrent)
      .sort((a, b) => b.currentTurnPoints - a.currentTurnPoints)
      .map((p, idx) => ({
        user_id: p.id,
        display_name: p.displayName,
        points: p.currentTurnPoints,
        rank: idx + 1,
      }));
    const drawer = prev.players.find((p) => p.id === prev.currentDrawerId);
    const summary: DrawGuessTurnSummary = {
      word: prev.secretWord || '',
      category_id: prev.currentCategoryId,
      drawer_id: prev.currentDrawerId,
      drawer_points: drawer?.currentTurnPoints || 0,
      correct_count: guessers.length,
      guessers,
    };
    return {
      ...prev,
      phase: 'turn_result',
      revealedWord: prev.secretWord,
      turnSummary: summary,
      phaseDeadlineMs: Date.now() + 5000,
      messages: [
        ...prev.messages.slice(-79),
        {
          id: `sys-end-${Date.now()}`,
          room_id: 'practice',
          sender_id: null,
          sender_name: 'Sistem',
          body: `Tur bitti! Kelime: "${prev.secretWord || '?'}" (${guessers.length} kişi bildi).`,
          kind: 'system',
          points_awarded: 0,
          created_at: new Date().toISOString(),
        },
      ],
    };
  }, []);

  const advancePracticeTurn = useCallback((prev: PracticeState): PracticeState => {
    const topScore = prev.players.reduce((m, p) => Math.max(m, p.score), 0);
    if (topScore >= prev.targetScore) {
      const sorted = [...prev.players].sort((a, b) => b.score - a.score);
      return {
        ...prev,
        phase: 'finished',
        winnerId: sorted[0]?.id || null,
        phaseDeadlineMs: null,
      };
    }

    const idx = prev.players.findIndex((p) => p.id === prev.currentDrawerId);
    let nextIdx = idx + 1;
    let nextRound = prev.currentRound;
    if (nextIdx >= prev.players.length) {
      nextIdx = 0;
      nextRound += 1;
    }
    if (nextRound > prev.totalRounds) {
      const sorted = [...prev.players].sort((a, b) => b.score - a.score);
      return {
        ...prev,
        phase: 'finished',
        winnerId: sorted[0]?.id || null,
        phaseDeadlineMs: null,
      };
    }

    const nextDrawer = prev.players[nextIdx];
    const opts = pickTwoWordOptions(prev.categoryIds, prev.usedWords);
    return {
      ...prev,
      phase: 'choosing_word',
      currentRound: nextRound,
      currentDrawerId: nextDrawer.id,
      currentCategoryId: opts[0].categoryId,
      wordOptions: opts,
      secretWord: null,
      wordMask: null,
      hintCount: 0,
      revealedWord: null,
      turnSummary: null,
      phaseDeadlineMs: Date.now() + 18000,
      players: prev.players.map((p) => ({
        ...p,
        hasGuessedCurrent: false,
        currentTurnPoints: 0,
      })),
    };
  }, []);

  // Süre bitimi otomatik faz geçişleri (Online & Pratik)
  useEffect(() => {
    if (!view.phaseDeadlineMs || nowMs < view.phaseDeadlineMs) return;
    if (nowMs - phaseLockRef.current < 1500) return;
    phaseLockRef.current = nowMs;

    if (isPractice) {
      if (practiceState.phase === 'choosing_word') {
        const pick = practiceState.wordOptions[0];
        setPracticeState((prev) => ({
          ...prev,
          phase: 'drawing',
          secretWord: pick.word,
          currentCategoryId: pick.categoryId,
          wordMask: maskSecretWord(pick.word),
          usedWords: [...prev.usedWords, pick.word],
          phaseDeadlineMs: Date.now() + prev.drawSeconds * 1000,
        }));
      } else if (practiceState.phase === 'drawing') {
        setPracticeState((prev) => closePracticeTurn(prev));
      } else if (practiceState.phase === 'turn_result') {
        setPracticeState((prev) => advancePracticeTurn(prev));
      }
      return;
    }

    if (!roomId) return;
    if (view.phase === 'choosing_word' && isDrawer && drawerLocalOptions) {
      const autoPick = drawerLocalOptions[0];
      void chooseDrawGuessWordServer(roomId, autoPick.word, autoPick.categoryId).catch(() => {});
    } else if (view.phase === 'drawing') {
      void finishDrawGuessTurnServer(roomId, false).catch(() => {});
    } else if (view.phase === 'turn_result' || view.phase === 'choosing_word') {
      void advanceDrawGuessTurnServer(roomId).catch(() => {});
    }
  }, [
    view.phase,
    view.phaseDeadlineMs,
    nowMs,
    isPractice,
    roomId,
    isDrawer,
    drawerLocalOptions,
    practiceState,
    closePracticeTurn,
    advancePracticeTurn,
  ]);

  // Pratik Mod Bot Otomasyonu (Bot kelime seçer, taslak çizer ve senin çizimini tahmin eder!)
  useEffect(() => {
    if (!isPractice) return;

    // 1) Bot kelime seçiyor
    if (practiceState.phase === 'choosing_word' && practiceState.currentDrawerId !== myId) {
      const t = window.setTimeout(() => {
        const pick = practiceState.wordOptions[Math.floor(Math.random() * 2)];
        setPracticeState((prev) => ({
          ...prev,
          phase: 'drawing',
          secretWord: pick.word,
          currentCategoryId: pick.categoryId,
          wordMask: maskSecretWord(pick.word),
          usedWords: [...prev.usedWords, pick.word],
          phaseDeadlineMs: Date.now() + prev.drawSeconds * 1000,
        }));
      }, 1600);
      return () => window.clearTimeout(t);
    }

    // 2) Bot çiziyor -> adım adım canlı şekil/çizgi gönder + 20 sn sonra harf ipucu aç
    if (practiceState.phase === 'drawing' && practiceState.currentDrawerId !== myId) {
      const cmds = buildBotSketchCommands(practiceState.secretWord || 'reka');
      const timers = cmds.map((cmd, idx) =>
        window.setTimeout(() => {
          canvasRef.current?.applyRemotePacket({ type: 'commit_cmd', cmd });
        }, 900 + idx * 1400)
      );
      const hintTimer = window.setTimeout(() => {
        setPracticeState((prev) =>
          prev.phase === 'drawing' && prev.secretWord
            ? {
                ...prev,
                wordMask: revealOneMaskLetter(prev.secretWord, prev.wordMask || ''),
                hintCount: prev.hintCount + 1,
              }
            : prev
        );
      }, 12000);
      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        window.clearTimeout(hintTimer);
      };
    }

    // 3) Sen çizerken botlar gerçekçi tahminler gönderir!
    if (practiceState.phase === 'drawing' && practiceState.currentDrawerId === myId) {
      const iv = window.setInterval(() => {
        setPracticeState((prev) => {
          if (prev.phase !== 'drawing' || !prev.secretWord) return prev;
          const remainingBots = prev.players.filter((p) => p.isBot && !p.hasGuessedCurrent);
          if (remainingBots.length === 0) return prev;
          const bot = remainingBots[Math.floor(Math.random() * remainingBots.length)];

          const strokesDrawn = canvasRef.current?.getCommands().length || 0;
          const willGuessRight = strokesDrawn >= 2 && Math.random() < 0.36;

          if (willGuessRight) {
            const alreadyCnt = prev.players.filter((p) => p.hasGuessedCurrent).length;
            const remSec = prev.phaseDeadlineMs
              ? Math.max(1, (prev.phaseDeadlineMs - Date.now()) / 1000)
              : prev.drawSeconds / 2;
            const pts = computeGuesserPoints(alreadyCnt, remSec, prev.drawSeconds);
            drawGuessSound.playCorrectGuess();
            const nextPls = prev.players.map((p) => {
              if (p.id === bot.id) {
                return {
                  ...p,
                  score: p.score + pts,
                  hasGuessedCurrent: true,
                  currentTurnPoints: pts,
                };
              }
              if (p.id === prev.currentDrawerId) {
                return {
                  ...p,
                  score: p.score + DRAWER_POINTS_PER_GUESS,
                  currentTurnPoints: p.currentTurnPoints + DRAWER_POINTS_PER_GUESS,
                };
              }
              return p;
            });
            const updated: PracticeState = {
              ...prev,
              players: nextPls,
              messages: [
                ...prev.messages.slice(-79),
                {
                  id: `bot-ok-${Date.now()}`,
                  room_id: 'practice',
                  sender_id: bot.id,
                  sender_name: bot.displayName,
                  body: `🎉 ${bot.displayName} doğru tahmin etti! (+${pts} puan)`,
                  kind: 'correct',
                  points_awarded: pts,
                  created_at: new Date().toISOString(),
                },
              ],
            };
            const allDone = nextPls
              .filter((p) => p.id !== prev.currentDrawerId)
              .every((p) => p.hasGuessedCurrent);
            return allDone ? closePracticeTurn(updated) : updated;
          }

          // Yanlış tahmin (seçili kategoriden rastgele başka kelime)
          const cat = getDrawGuessCategory(prev.currentCategoryId);
          const randomWrong = cat.words[Math.floor(Math.random() * cat.words.length)];
          if (randomWrong === prev.secretWord) return prev;
          return {
            ...prev,
            messages: [
              ...prev.messages.slice(-79),
              {
                id: `bot-g-${Date.now()}`,
                room_id: 'practice',
                sender_id: bot.id,
                sender_name: bot.displayName,
                body: randomWrong,
                kind: 'guess',
                points_awarded: 0,
                created_at: new Date().toISOString(),
              },
            ],
          };
        });
      }, 3600);
      return () => window.clearInterval(iv);
    }
    return undefined;
  }, [isPractice, practiceState.phase, practiceState.currentDrawerId, practiceState.secretWord, myId, closePracticeTurn]);

  // Lobi Arkadaş Arama
  useEffect(() => {
    if (!inviteOpen || !user?.id) return;
    const q = inviteQuery.trim();
    if (!q) {
      setInviteResults([]);
      return;
    }
    let active = true;
    setInviteBusy(true);
    const t = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (active) setInviteResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {
          if (active) setInviteResults([]);
        })
        .finally(() => {
          if (active) setInviteBusy(false);
        });
    }, 240);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [inviteOpen, inviteQuery, user?.id]);

  // ── Kullanıcı Aksiyonları ──
  const handleSelectWord = async (opt: DrawGuessWordOption) => {
    if (busy) return;
    drawGuessSound.playPop();

    if (isPractice) {
      setPracticeState((prev) => ({
        ...prev,
        phase: 'drawing',
        secretWord: opt.word,
        currentCategoryId: opt.categoryId,
        wordMask: maskSecretWord(opt.word),
        hintCount: 0,
        usedWords: [...prev.usedWords, opt.word],
        phaseDeadlineMs: Date.now() + prev.drawSeconds * 1000,
      }));
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      await chooseDrawGuessWordServer(roomId, opt.word, opt.categoryId);
      await refreshOnline();
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmitDrawPacket = useCallback((packet: DrawBroadcastPacket) => {
    subRef.current?.sendDrawPacket(packet);
  }, []);

  const handleRevealHint = async () => {
    if (!isDrawer || view.phase !== 'drawing' || view.hintCount >= 2) return;
    drawGuessSound.playPop();
    if (isPractice) {
      setPracticeState((prev) =>
        prev.secretWord
          ? {
              ...prev,
              wordMask: revealOneMaskLetter(prev.secretWord, prev.wordMask || ''),
              hintCount: prev.hintCount + 1,
            }
          : prev
      );
      return;
    }
    if (!roomId) return;
    await revealDrawGuessHintServer(roomId).catch(() => {});
  };

  const handleFinishEarly = async () => {
    if (!isDrawer || view.phase !== 'drawing') return;
    if (isPractice) {
      setPracticeState((prev) => closePracticeTurn(prev));
      return;
    }
    if (!roomId) return;
    await finishDrawGuessTurnServer(roomId, true).catch(() => {});
  };

  const handleSubmitGuess = async (rawText: string) => {
    const clean = rawText.trim().slice(0, 120);
    if (!clean) return;
    setGuessInput('');

    if (isPractice) {
      setPracticeState((prev) => {
        if (prev.phase !== 'drawing' || prev.currentDrawerId === myId) {
          return {
            ...prev,
            messages: [
              ...prev.messages.slice(-79),
              {
                id: `me-${Date.now()}`,
                room_id: 'practice',
                sender_id: myId,
                sender_name: myDisplayName,
                body: clean,
                kind: 'guess',
                points_awarded: 0,
                created_at: new Date().toISOString(),
              },
            ],
          };
        }

        const me = prev.players.find((p) => p.id === myId);
        if (me?.hasGuessedCurrent) {
          showToast('Bu turu zaten doğru bildin!');
          return prev;
        }

        const match = evaluateTurkishGuess(clean, prev.secretWord || '');
        if (match === 'exact' || match === 'typo_ok') {
          const alreadyCnt = prev.players.filter((p) => p.hasGuessedCurrent).length;
          const remSec = prev.phaseDeadlineMs
            ? Math.max(1, (prev.phaseDeadlineMs - Date.now()) / 1000)
            : prev.drawSeconds / 2;
          const pts = computeGuesserPoints(alreadyCnt, remSec, prev.drawSeconds);
          drawGuessSound.playCorrectGuess();
          showToast(`Doğru bildin! +${pts} puan 🎉`);

          const nextPls = prev.players.map((p) => {
            if (p.id === myId) {
              return { ...p, score: p.score + pts, hasGuessedCurrent: true, currentTurnPoints: pts };
            }
            if (p.id === prev.currentDrawerId) {
              return {
                ...p,
                score: p.score + DRAWER_POINTS_PER_GUESS,
                currentTurnPoints: p.currentTurnPoints + DRAWER_POINTS_PER_GUESS,
              };
            }
            return p;
          });
          const updated: PracticeState = {
            ...prev,
            players: nextPls,
            messages: [
              ...prev.messages.slice(-79),
              {
                id: `me-ok-${Date.now()}`,
                room_id: 'practice',
                sender_id: myId,
                sender_name: myDisplayName,
                body: `🎉 ${myDisplayName} doğru tahmin etti! (+${pts} puan)`,
                kind: 'correct',
                points_awarded: pts,
                created_at: new Date().toISOString(),
              },
            ],
          };
          return closePracticeTurn(updated);
        }

        if (match === 'close') {
          drawGuessSound.playCloseGuess();
          showToast('Çok yaklaştın! Bir harf daha dikkat et.');
          return prev;
        }

        return {
          ...prev,
          messages: [
            ...prev.messages.slice(-79),
            {
              id: `me-g-${Date.now()}`,
              room_id: 'practice',
              sender_id: myId,
              sender_name: myDisplayName,
              body: clean,
              kind: 'guess',
              points_awarded: 0,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
      return;
    }

    if (!roomId) return;
    try {
      const res = await submitDrawGuessGuessServer(roomId, clean, myDisplayName);
      if (res.status === 'correct') {
        drawGuessSound.playCorrectGuess();
        showToast(`Doğru bildin! +${res.points || 0} puan 🎉`);
      } else if (res.status === 'close') {
        drawGuessSound.playCloseGuess();
        showToast(res.message || 'Çok yaklaştın!');
      } else if (res.status === 'blocked_spoiler') {
        showToast('Çizen oyuncu cevabı sohbete yazamaz!');
      } else if (res.status === 'already_guessed') {
        showToast('Bu kelimeyi zaten bildin!');
      }
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    }
  };

  const handleInviteFriend = async (target: ProfileSummary) => {
    if (!roomId || !user?.id || !onlineBundle) return;
    try {
      await inviteDrawGuessPlayer(roomId, target.id);
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🎨 @${myUsername} seni Çiz ve Tahmin odasına (#${onlineBundle.room.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'drawguess_invite',
            roomId: onlineBundle.room.id,
            roomCode: onlineBundle.room.room_code,
            hostName: myDisplayName,
            inviterId: user.id,
            inviterUsername: myUsername,
            categoryCount: onlineBundle.room.category_ids.length,
            playerCount: view.players.length,
            maxPlayers: onlineBundle.room.max_players,
          },
        },
      }).catch(() => {});
      setInvitedIds((prev) => ({ ...prev, [target.id]: true }));
      showToast(`@${target.username} odaya davet edildi!`);
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    }
  };

  const handleRestart = async () => {
    if (isPractice) {
      canvasRef.current?.resetCanvas();
      setPracticeState(
        createInitialPracticeState({
          myId,
          myUsername,
          myDisplayName,
          myAvatarUrl,
          ...practiceConfig,
        })
      );
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await restartDrawGuessMatchServer(roomId);
      await refreshOnline();
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!isPractice && roomId) {
      await leaveDrawGuessRoomServer(roomId).catch(() => {});
    }
    navigate('/games');
  };

  const sortedPlayers = useMemo(
    () => [...view.players].sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex),
    [view.players]
  );

  if (!isPractice && loadingOnline && !onlineBundle) {
    return (
      <div className="reka-dg-page" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-dg-modal-card" style={{ alignItems: 'center' }}>
          <Loader2 size={32} className="spin" color="#1b6ef3" />
          <strong>Çiz ve Tahmin odasına bağlanılıyor...</strong>
        </div>
      </div>
    );
  }

  if (!isPractice && errorMsg && !onlineBundle) {
    return (
      <div className="reka-dg-page" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-dg-modal-card" style={{ alignItems: 'center' }}>
          <AlertTriangle size={32} color="#ef4444" />
          <strong>Bağlantı Hatası</strong>
          <span style={{ fontSize: 13 }}>{errorMsg}</span>
          <button type="button" className="reka-dg-cta-yellow" onClick={() => navigate('/games')}>
            <ArrowLeft size={16} />
            <span>Oyun Merkezine Dön</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-dg-page">
      {/* ── ÜST BİLGİ ŞERİDİ ── */}
      <header className="reka-dg-game-top">
        <div className="reka-dg-top-group">
          <button
            type="button"
            className="reka-dg-back-yellow"
            style={{ position: 'static', padding: '5px 10px', fontSize: 12 }}
            onClick={() => void handleLeave()}
            aria-label="Çık"
          >
            <ArrowLeft size={15} />
          </button>

          <span className="reka-dg-top-badge">
            <Pencil size={13} />
            <span>Çizen: {currentDrawer?.displayName || '—'}</span>
          </span>

          <span className="reka-dg-top-badge">
            <span>
              Tur {Math.max(1, view.currentRound)}/{view.totalRounds}
            </span>
          </span>

          <span className="reka-dg-top-badge">
            <span>
              {activeCategory.emoji} {activeCategory.name}
            </span>
          </span>
        </div>

        {/* Kelime Göstergesi (Çizen tam kelimeyi, diğerleri maskeyi görür!) */}
        {view.phase === 'drawing' && (
          <div className="reka-dg-word-banner">
            {isDrawer ? (
              <>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b' }}>KELİMEN:</span>
                <span className="reka-dg-word-secret">{view.myChosenWord}</span>
                {view.hintCount < 2 && (
                  <button
                    type="button"
                    className="reka-dg-mini-btn is-active"
                    onClick={() => void handleRevealHint()}
                    title="Diğer oyunculara 1 harf ipucu aç"
                  >
                    <Lightbulb size={13} /> İpucu
                  </button>
                )}
                <button
                  type="button"
                  className="reka-dg-mini-btn"
                  onClick={() => void handleFinishEarly()}
                >
                  Bitir
                </button>
              </>
            ) : (
              <>
                <span className="reka-dg-word-mask">{view.wordMask || '_ _ _ _'}</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b' }}>
                  ({(view.wordMask || '').replace(/\s/g, '').length} harf)
                </span>
              </>
            )}
          </div>
        )}

        <div className="reka-dg-top-group">
          {secondsLeft !== null && view.phase !== 'lobby' && view.phase !== 'finished' && (
            <span className={`reka-dg-timer-pill ${secondsLeft <= 10 ? 'is-urgent' : ''}`}>
              <Clock size={14} />
              <span>{secondsLeft} sn</span>
            </span>
          )}

          <span className="reka-dg-top-badge">
            <Users size={13} />
            <span>
              {view.players.length}/{view.maxPlayers}
            </span>
          </span>

          <button
            type="button"
            className="reka-dg-mini-btn"
            onClick={() => setSfxMuted(drawGuessSound.toggleMute())}
            aria-label="Ses"
          >
            {sfxMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <button
            type="button"
            className="reka-dg-mini-btn"
            onClick={() => setRulesOpen(true)}
            aria-label="Kurallar"
          >
            <BookOpen size={14} />
          </button>
        </div>
      </header>

      {/* ── ANA 3 SÜTUNLU OYUN ALANI ── */}
      <div className="reka-dg-game-body">
        {/* SOL BÖLÜM: OYUNCULAR & PUANLAR */}
        <aside className="reka-dg-panel">
          <div className="reka-dg-panel-head">
            <span>Oyuncular ({view.players.length})</span>
            <span>Hedef: {view.targetScore}p</span>
          </div>
          <div className="reka-dg-players-list">
            {sortedPlayers.map((pl, rankIdx) => {
              const drawingNow = pl.id === view.currentDrawerId && view.phase === 'drawing';
              return (
                <div
                  key={pl.id}
                  className={`reka-dg-player-row ${drawingNow ? 'is-drawer' : ''} ${
                    pl.hasGuessedCurrent ? 'is-guessed' : ''
                  }`}
                >
                  <strong style={{ fontSize: 12, width: 16, color: '#64748b' }}>
                    #{rankIdx + 1}
                  </strong>
                  <RekaAvatar
                    src={pl.avatarUrl}
                    displayName={pl.displayName}
                    username={pl.username}
                    size={34}
                    disablePhotoPreview
                  />
                  <div className="reka-dg-player-meta">
                    <strong>
                      {pl.displayName} {pl.isHost ? '👑' : ''}
                    </strong>
                    <span>{pl.score} puan</span>
                  </div>
                  {drawingNow && <Pencil size={15} color="#1b6ef3" />}
                  {pl.hasGuessedCurrent && <Check size={16} color="#16a34a" strokeWidth={3} />}
                </div>
              );
            })}
          </div>
        </aside>

        {/* ORTA BÖLÜM: BÜYÜK BEYAZ ÇİZİM TUVALİ + ARAÇLAR */}
        <section className="reka-dg-center-col">
          <DrawGuessCanvas
            ref={canvasRef}
            canDraw={view.phase === 'drawing' && isDrawer}
            onEmitPacket={handleEmitDrawPacket}
          />
        </section>

        {/* SAĞ BÖLÜM: GERÇEK ZAMANLI TAHMİN & SOHBET */}
        <aside className="reka-dg-panel">
          <div className="reka-dg-panel-head">
            <span>Tahmin & Sohbet</span>
            {!isPractice && <span>#{view.roomCode}</span>}
          </div>

          <div className="reka-dg-chat-list">
            {view.messages.map((m) => (
              <div
                key={m.id}
                className={`reka-dg-msg ${
                  m.kind === 'correct' ? 'is-correct' : m.kind === 'system' ? 'is-system' : ''
                }`}
              >
                {m.kind === 'guess' || m.kind === 'emoji' ? (
                  <>
                    <strong>{m.sender_name}:</strong>
                    <span>{m.body}</span>
                  </>
                ) : (
                  <span>{m.body}</span>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div className="reka-dg-emoji-strip">
            {DRAWGUESS_CHAT_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="reka-dg-emoji-btn"
                onClick={() => void handleSubmitGuess(em)}
              >
                {em}
              </button>
            ))}
          </div>

          <form
            className="reka-dg-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitGuess(guessInput);
            }}
          >
            <input
              type="text"
              value={guessInput}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder={
                isDrawer && view.phase === 'drawing'
                  ? 'Çizim yapıyorsun (ipucu verme!)'
                  : myPlayer?.hasGuessedCurrent
                    ? 'Doğru bildin! Tebrikler 🎉'
                    : 'Tahminini buraya yaz...'
              }
              maxLength={120}
            />
            <button type="submit" className="reka-dg-mini-btn is-active" aria-label="Gönder">
              <Send size={15} />
            </button>
          </form>
        </aside>
      </div>

      {/* ── BEKLEME LOBİSİ OVERLAY (Online Oda) ── */}
      {!isPractice && view.phase === 'lobby' && onlineBundle && (
        <div className="reka-dg-modal-backdrop">
          <div className="reka-dg-modal-card">
            <div className="reka-dg-ribbon" style={{ alignSelf: 'center', fontSize: 18, padding: '7px 24px' }}>
              <Palette size={19} />
              <span>ODA #{view.roomCode}</span>
            </div>

            <div className="reka-dg-code-box">
              <strong>{view.roomCode}</strong>
              <button
                type="button"
                className="reka-dg-mini-btn is-active"
                onClick={() => {
                  void navigator.clipboard?.writeText(view.roomCode);
                  setCopiedCode(true);
                  window.setTimeout(() => setCopiedCode(false), 1800);
                }}
              >
                {copiedCode ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>

            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
              {view.categoryIds.length} Konu · {view.totalRounds} Tur · {view.drawSeconds} sn · Hedef{' '}
              {view.targetScore} Puan · {view.isPublic ? 'Herkese Açık' : 'Özel Oda'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', maxHeight: 210, overflowY: 'auto' }}>
              {view.players.map((pl) => (
                <div key={pl.id} className="reka-dg-player-row">
                  <RekaAvatar
                    src={pl.avatarUrl}
                    displayName={pl.displayName}
                    username={pl.username}
                    size={34}
                  />
                  <div className="reka-dg-player-meta">
                    <strong>
                      {pl.displayName} {pl.isHost ? '👑' : ''}
                    </strong>
                    <span style={{ color: '#64748b' }}>@{pl.username}</span>
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: pl.isReady || pl.isHost ? '#16a34a' : '#d97706',
                    }}
                  >
                    {pl.isHost ? 'Oda Sahibi' : pl.isReady ? 'Hazır ✓' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="reka-dg-cta-blue"
                onClick={() => setInviteOpen(true)}
              >
                <UserPlus size={16} />
                <span>Arkadaş Davet Et</span>
              </button>

              {view.hostId === myId ? (
                <button
                  type="button"
                  className="reka-dg-cta-yellow"
                  style={{ padding: '10px 24px', fontSize: 15 }}
                  disabled={busy || view.players.length < 2}
                  onClick={async () => {
                    if (!roomId) return;
                    setBusy(true);
                    try {
                      await startDrawGuessGame(roomId);
                      await refreshOnline();
                    } catch (err) {
                      showToast(formatDrawGuessErrorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Play size={17} />
                  <span>Oyunu Başlat</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-dg-cta-yellow"
                  style={{ padding: '10px 24px', fontSize: 15 }}
                  disabled={busy}
                  onClick={async () => {
                    if (!roomId || !myPlayer) return;
                    setBusy(true);
                    try {
                      await setDrawGuessReady(roomId, !myPlayer.isReady);
                      await refreshOnline();
                    } catch (err) {
                      showToast(formatDrawGuessErrorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Check size={17} />
                  <span>{myPlayer?.isReady ? 'Hazırım ✓' : 'Hazır Ol'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── KELİME SEÇME EKRANI ("SENİN SIRAN! Çizmek için bir kelime seç.") ── */}
      {view.phase === 'choosing_word' && (
        <div className="reka-dg-modal-backdrop">
          <div className="reka-dg-modal-card">
            {isDrawer && view.wordOptions ? (
              <>
                <div className="reka-dg-ribbon" style={{ alignSelf: 'center', fontSize: 20, padding: '7px 26px' }}>
                  <Sparkles size={19} />
                  <span>SENİN SIRAN!</span>
                </div>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#334155' }}>
                  Çizmek için bir kelime seç.
                </p>

                <div className="reka-dg-word-choices">
                  {view.wordOptions.map((opt) => {
                    const cat = getDrawGuessCategory(opt.categoryId);
                    return (
                      <button
                        key={opt.word}
                        type="button"
                        className="reka-dg-word-choice-btn"
                        disabled={busy}
                        onClick={() => void handleSelectWord(opt)}
                      >
                        <span style={{ fontSize: 12, fontWeight: 800, opacity: 0.8 }}>
                          {cat.emoji} Konu: {cat.name}
                        </span>
                        <strong>{opt.word}</strong>
                      </button>
                    );
                  })}
                </div>

                {secondsLeft !== null && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>
                    Otomatik seçim için kalan süre: {secondsLeft} sn
                  </span>
                )}
              </>
            ) : (
              <>
                <div className="reka-dg-hero-emblem" style={{ width: 54, height: 54, alignSelf: 'center' }}>
                  <Pencil size={26} color="#0d224a" />
                </div>
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  {currentDrawer?.displayName || 'Oyuncu'} kelime seçiyor...
                </h2>
                <p style={{ margin: 0, fontSize: 13.5, color: '#475569' }}>
                  Birazdan çizim başlayacak, tahmin etmeye hazır ol!
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── TUR SONUCU ÖZETİ ── */}
      {view.phase === 'turn_result' && view.turnSummary && (
        <div className="reka-dg-modal-backdrop">
          <div className="reka-dg-modal-card">
            <div className="reka-dg-ribbon" style={{ alignSelf: 'center', fontSize: 18, padding: '6px 22px' }}>
              <span>Doğru Kelime: {view.turnSummary.word}</span>
            </div>

            {turnSnapshotUrl && (
              <img
                src={turnSnapshotUrl}
                alt="Çizim özeti"
                style={{
                  width: '100%',
                  maxHeight: 165,
                  objectFit: 'contain',
                  borderRadius: 14,
                  border: '2px solid #0d224a',
                  background: '#ffffff',
                }}
              />
            )}

            <div style={{ fontSize: 13, fontWeight: 800, color: '#1453c6' }}>
              Çizen Puanı: +{view.turnSummary.drawer_points} · Doğru Tahmin:{' '}
              {view.turnSummary.correct_count} kişi
            </div>

            {view.turnSummary.guessers.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, textAlign: 'left' }}>
                {view.turnSummary.guessers.map((g) => {
                  const pl = view.players.find((p) => p.id === g.user_id);
                  return (
                    <div key={g.user_id} className="reka-dg-player-row is-guessed">
                      <strong>#{g.rank}</strong>
                      <span style={{ flex: 1, fontWeight: 800 }}>
                        {pl?.displayName || g.display_name || 'Oyuncu'}
                      </span>
                      <strong style={{ color: '#15803d' }}>+{g.points} Puan</strong>
                    </div>
                  );
                })}
              </div>
            ) : (
              <span style={{ fontSize: 13, color: '#64748b' }}>
                Bu turda kimse doğru tahmin edemedi!
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── OYUN SONU SIRALAMA & 1-2-3 PODYUMU ── */}
      {view.phase === 'finished' && (
        <div className="reka-dg-modal-backdrop">
          <div className="reka-dg-modal-card">
            <div className="reka-dg-ribbon" style={{ alignSelf: 'center', fontSize: 20, padding: '7px 26px' }}>
              <Trophy size={20} />
              <span>OYUN BİTTİ!</span>
            </div>

            <div className="reka-dg-podium">
              {[sortedPlayers[1], sortedPlayers[0], sortedPlayers[2]].map((pl, slotIdx) => {
                const rank = slotIdx === 1 ? 1 : slotIdx === 0 ? 2 : 3;
                if (!pl) return <div key={`empty-${rank}`} />;
                return (
                  <div key={pl.id} className={`reka-dg-podium-slot rank-${rank}`}>
                    <span style={{ fontSize: 20 }}>
                      {rank === 1 ? '🏆' : rank === 2 ? '🥈' : '🥉'}
                    </span>
                    <RekaAvatar
                      src={pl.avatarUrl}
                      displayName={pl.displayName}
                      username={pl.username}
                      size={rank === 1 ? 48 : 38}
                    />
                    <strong style={{ fontSize: 13 }}>{pl.displayName}</strong>
                    <span style={{ fontSize: 12, fontWeight: 900, color: '#1453c6' }}>
                      {pl.score} puan
                    </span>
                  </div>
                );
              })}
            </div>

            {sortedPlayers.length > 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, textAlign: 'left' }}>
                {sortedPlayers.slice(3).map((pl, i) => (
                  <div key={pl.id} className="reka-dg-player-row">
                    <strong>#{i + 4}</strong>
                    <span style={{ flex: 1, fontWeight: 800 }}>{pl.displayName}</span>
                    <strong>{pl.score} puan</strong>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="reka-dg-cta-blue" onClick={() => void handleLeave()}>
                <ArrowLeft size={15} />
                <span>Oyun Merkezi</span>
              </button>
              {(isPractice || view.hostId === myId) && (
                <button
                  type="button"
                  className="reka-dg-cta-yellow"
                  style={{ padding: '10px 26px', fontSize: 15 }}
                  disabled={busy}
                  onClick={() => void handleRestart()}
                >
                  <RefreshCw size={16} />
                  <span>Tekrar Oyna</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── ARKADAŞ DAVET MODALI ── */}
      {inviteOpen && (
        <div
          className="reka-dg-modal-backdrop"
          style={{ zIndex: 55 }}
          onClick={() => setInviteOpen(false)}
        >
          <div className="reka-dg-modal-card" style={{ textAlign: 'left' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 16 }}>Odaya Arkadaş Davet Et</strong>
              <button
                type="button"
                className="reka-dg-mini-btn"
                onClick={() => setInviteOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Search size={16} color="#1b6ef3" />
              <input
                type="text"
                className="reka-dg-search-input"
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
                placeholder="Reka kullanıcı adı ara..."
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {inviteBusy ? (
                <span style={{ fontSize: 12.5, color: '#64748b' }}>Aranıyor...</span>
              ) : inviteResults.length === 0 ? (
                <span style={{ fontSize: 12.5, color: '#64748b' }}>
                  {inviteQuery.trim() ? 'Kullanıcı bulunamadı.' : 'Davet etmek için kullanıcı adı yaz.'}
                </span>
              ) : (
                inviteResults.map((p) => (
                  <div key={p.id} className="reka-dg-player-row">
                    <RekaAvatar
                      src={resolveAvatarUrl(p)}
                      displayName={p.display_name}
                      username={p.username}
                      size={34}
                    />
                    <div className="reka-dg-player-meta">
                      <strong>{p.display_name}</strong>
                      <span style={{ color: '#64748b' }}>@{p.username}</span>
                    </div>
                    <button
                      type="button"
                      className="reka-dg-mini-btn is-active"
                      disabled={Boolean(invitedIds[p.id])}
                      onClick={() => void handleInviteFriend(p)}
                    >
                      {invitedIds[p.id] ? 'Gönderildi' : 'Davet Et'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <DrawGuessRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      {toast && <div className="reka-dg-toast">{toast}</div>}
    </div>
  );
}
