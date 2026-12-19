import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Crown,
  Heart,
  Lightbulb,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Shuffle,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  HangmanCanvas3D,
  type HangmanCanvas3DHandle,
} from '../games/hangman/HangmanCanvas3D';
import {
  applyIndependentHint,
  applyIndependentLetterGuess,
  buildMaskedChars,
  computeHangmanRoundPoints,
  createHangmanRoundState,
  normalizeTurkishLetter,
  pickBotHangmanLetter,
  TURKISH_ALPHABET_SET,
  TURKISH_KEYBOARD_ROWS,
} from '../games/hangman/hangmanEngine';
import { HangmanRulesModal } from '../games/hangman/HangmanRulesModal';
import { hangmanSound } from '../games/hangman/hangmanSoundEngine';
import {
  getHangmanTopicMeta,
  HANGMAN_TOPICS,
  HANGMAN_TOTAL_WORD_COUNT,
  isValidHangmanTopicId,
  pickRandomTopicId,
  pickRandomWordForTopic,
  type HangmanTopicId,
} from '../games/hangman/topics';
import {
  HANGMAN_DEFAULT_ROUND_SECONDS,
  HANGMAN_HINT_COST_POINTS,
  HANGMAN_MAX_HEARTS,
  HANGMAN_MAX_HINTS_PER_ROUND,
  type HangmanBotDifficulty,
  type HangmanMyBoardRecord,
  type HangmanPracticeMode,
  type HangmanRoomPlayerRecord,
  type HangmanRoomRecord,
  type HangmanRoundState,
} from '../games/hangman/types';
import {
  claimHangmanTimeoutServer,
  fetchHangmanRoomBundle,
  formatHangmanErrorMessage,
  guessHangmanLetterServer,
  joinHangmanRoom,
  leaveHangmanRoom,
  sendHangmanHeartbeat,
  setHangmanReady,
  startHangmanRoundServer,
  subscribeToHangmanRoom,
  type HangmanRealtimeSubscription,
} from '../services/hangmanService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { restoreDefaultOrientation } from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

const BOT_RIVALS = [
  { id: 'bot-kralice', name: 'Bulmaca Kraliçesi', emoji: '👸', baseScore: 1180 },
  { id: 'bot-bilgin', name: 'Sözlük Bilgini', emoji: '🧙', baseScore: 1090 },
  { id: 'bot-kasif', name: 'Harf Kaşifi', emoji: '🧭', baseScore: 1040 },
] as const;

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function renderHeartsRow(heartsLeft: number, compact = false) {
  return (
    <span
      className={`reka-hm-hearts-row ${compact ? 'is-compact' : ''}`}
      aria-label={`${heartsLeft} / ${HANGMAN_MAX_HEARTS} kalp`}
    >
      {Array.from({ length: HANGMAN_MAX_HEARTS }).map((_, idx) => {
        const alive = idx < heartsLeft;
        return (
          <Heart
            key={idx}
            size={compact ? 11 : 14}
            className={`reka-hm-heart-ic ${alive ? 'is-alive' : 'is-lost'}`}
            fill={alive ? '#ff465e' : 'none'}
          />
        );
      })}
    </span>
  );
}

export function HangmanMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomId && !roomCode;
  const myId = user?.id || 'local-player';

  const canvasRef = useRef<HangmanCanvas3DHandle | null>(null);
  const subRef = useRef<HangmanRealtimeSubscription | null>(null);
  const usedWordsRef = useRef<Set<string>>(new Set());
  const roundAwardedRef = useRef<number>(0);

  // Genel UI
  const [muted, setMuted] = useState(() => hangmanSound.isMuted());
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [topicsModalOpen, setTopicsModalOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [recentLetterFlash, setRecentLetterFlash] = useState<{
    letter: string;
    hit: boolean;
    key: number;
  } | null>(null);

  // Pratik / Bot Yarışı Durumu
  const initialTopicParam = searchParams.get('topic');
  const initialModeParam = searchParams.get('mode');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<HangmanTopicId | 'random'>(() =>
    initialTopicParam && isValidHangmanTopicId(initialTopicParam) ? initialTopicParam : 'random'
  );
  const [practiceMode, setPracticeMode] = useState<HangmanPracticeMode>(() =>
    initialModeParam === 'solo' || initialModeParam === 'bot_4p' ? initialModeParam : 'bot_1v1'
  );
  const [botDifficulty, setBotDifficulty] = useState<HangmanBotDifficulty>('orta');
  const [practiceRound, setPracticeRound] = useState<HangmanRoundState | null>(null);
  const [practiceScores, setPracticeScores] = useState<Record<string, number>>(() => ({
    [myId]: 1350,
    'bot-kralice': 1180,
    'bot-bilgin': 1090,
    'bot-kasif': 1040,
  }));
  const [practiceRoundsWon, setPracticeRoundsWon] = useState<Record<string, number>>({});
  const [practiceSecLeft, setPracticeSecLeft] = useState(HANGMAN_DEFAULT_ROUND_SECONDS);
  const [loadingWord, setLoadingWord] = useState(false);

  // Online Oda Durumu
  const [onlineLoading, setOnlineLoading] = useState(!isPractice);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [room, setRoom] = useState<HangmanRoomRecord | null>(null);
  const [players, setPlayers] = useState<HangmanRoomPlayerRecord[]>([]);
  const [myBoard, setMyBoard] = useState<HangmanMyBoardRecord | null>(null);
  const [onlineSecLeft, setOnlineSecLeft] = useState(HANGMAN_DEFAULT_ROUND_SECONDS);
  const [actionBusy, setActionBusy] = useState(false);

  // Online Davet Modalı (Bekleme Odasında)
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const showToast = useCallback((msg: string, ms = 2600) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  // Adam Asmaca 3D dikey (portrait) oyun ekranıdır; açılışta normal dikey yönü koru
  useEffect(() => {
    void restoreDefaultOrientation();
  }, []);

  // =========================================================================
  // 1) PRATİK / BOT YARIŞI TUR BAŞLATICI (20 KONU × 3.000 = 60.000 KELİME)
  // =========================================================================
  const startPracticeRound = useCallback(
    async (
      overrideTopic?: HangmanTopicId | 'random',
      overrideMode?: HangmanPracticeMode,
      nextRoundNum?: number
    ) => {
      const targetTopicPref = overrideTopic ?? selectedTopicFilter;
      const targetMode = overrideMode ?? practiceMode;
      const chosenTopicId: HangmanTopicId =
        targetTopicPref === 'random' ? pickRandomTopicId() : targetTopicPref;

      setLoadingWord(true);
      try {
        const picked = await pickRandomWordForTopic(chosenTopicId, usedWordsRef.current);
        usedWordsRef.current.add(picked.word);
        if (usedWordsRef.current.size > 400) {
          usedWordsRef.current.clear();
        }

        const participantIds =
          targetMode === 'solo'
            ? [myId]
            : targetMode === 'bot_1v1'
              ? [myId, BOT_RIVALS[0].id]
              : [myId, BOT_RIVALS[0].id, BOT_RIVALS[1].id, BOT_RIVALS[2].id];

        const rNum = nextRoundNum ?? (practiceRound ? practiceRound.roundNumber + 1 : 1);
        roundAwardedRef.current = 0;

        const nextRound = createHangmanRoundState({
          roundNumber: rNum,
          topicId: chosenTopicId,
          secretWord: picked.word,
          playerIds: participantIds,
        });
        setPracticeRound(nextRound);
        setPracticeSecLeft(HANGMAN_DEFAULT_ROUND_SECONDS);
        canvasRef.current?.resetCamera();
      } finally {
        setLoadingWord(false);
      }
    },
    [selectedTopicFilter, practiceMode, myId, practiceRound]
  );

  // İlk açılışta pratik turunu otomatik başlat
  const practiceInitializedRef = useRef(false);
  useEffect(() => {
    if (!isPractice || practiceInitializedRef.current) return;
    practiceInitializedRef.current = true;
    void startPracticeRound(selectedTopicFilter, practiceMode, 1);
  }, [isPractice, startPracticeRound, selectedTopicFilter, practiceMode]);

  // Pratik / Bot turu bitince puanları tek seferlik dağıt
  useEffect(() => {
    if (!isPractice || !practiceRound || practiceRound.status === 'active') return;
    if (roundAwardedRef.current === practiceRound.roundNumber) return;
    roundAwardedRef.current = practiceRound.roundNumber;

    const elapsedSec = Math.max(0, (Date.now() - practiceRound.startedAtMs) / 1000);
    setPracticeScores((prev) => {
      const next = { ...prev };
      for (const [pid, b] of Object.entries(practiceRound.boards)) {
        const won = practiceRound.winnerId === pid;
        const pts = computeHangmanRoundPoints(b, won, elapsedSec);
        next[pid] = (next[pid] ?? 1000) + pts;
      }
      return next;
    });

    if (practiceRound.winnerId) {
      setPracticeRoundsWon((prev) => ({
        ...prev,
        [practiceRound.winnerId!]: (prev[practiceRound.winnerId!] ?? 0) + 1,
      }));
      if (practiceRound.winnerId === myId) {
        hangmanSound.playWin();
        canvasRef.current?.triggerCorrectBurst();
      } else {
        hangmanSound.playLose();
      }
    } else {
      hangmanSound.playLose();
    }
  }, [isPractice, practiceRound, myId]);

  // Pratik geri sayım sayacı
  useEffect(() => {
    if (!isPractice || !practiceRound || practiceRound.status !== 'active') return;
    const timer = window.setInterval(() => {
      setPracticeSecLeft((prev) => {
        if (prev <= 1) {
          setPracticeRound((cur) =>
            cur && cur.status === 'active' ? { ...cur, status: 'timeout' } : cur
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPractice, practiceRound?.roundNumber, practiceRound?.status]);

  // Bot rakiplerin eş zamanlı bağımsız tahmini (her bot YALNIZCA kendi tahtasını çözer!)
  useEffect(() => {
    if (!isPractice || practiceMode === 'solo' || !practiceRound || practiceRound.status !== 'active') {
      return;
    }

    const botIds =
      practiceMode === 'bot_1v1'
        ? [BOT_RIVALS[0].id]
        : [BOT_RIVALS[0].id, BOT_RIVALS[1].id, BOT_RIVALS[2].id];

    const baseInterval =
      botDifficulty === 'usta' ? 2350 : botDifficulty === 'orta' ? 3200 : 4400;

    const timers = botIds.map((botId, idx) =>
      window.setInterval(() => {
        setPracticeRound((cur) => {
          if (!cur || cur.status !== 'active') return cur;
          const bBoard = cur.boards[botId];
          if (!bBoard || bBoard.eliminated || bBoard.solved) return cur;
          const pick = pickBotHangmanLetter(cur, botId, botDifficulty);
          if (!pick) return cur;
          const res = applyIndependentLetterGuess(cur, botId, pick);
          return res.nextState;
        });
      }, baseInterval + idx * 580)
    );

    return () => {
      for (const t of timers) window.clearInterval(t);
    };
  }, [isPractice, practiceMode, practiceRound?.roundNumber, practiceRound?.status, botDifficulty]);

  // =========================================================================
  // 2) ONLINE ÇOK OYUNCULU ODA YÜKLEME & REALTIME SENKRONİZASYON
  // =========================================================================
  const syncOnlineBundle = useCallback(
    async (targetRoomId: string) => {
      if (!user) return;
      const bundle = await fetchHangmanRoomBundle(targetRoomId, user.id);
      if (!bundle) {
        setFatalError('Adam Asmaca 3D odası bulunamadı veya kapatıldı.');
        return;
      }
      setRoom(bundle.room);
      setPlayers(bundle.players);
      setMyBoard(bundle.myBoard);
    },
    [user]
  );

  useEffect(() => {
    if (isPractice || !user) return;
    let cancelled = false;
    setOnlineLoading(true);
    setFatalError(null);

    const bootstrap = async () => {
      try {
        let activeRoomId = roomId || '';
        if (roomCode && !roomId) {
          const joined = await joinHangmanRoom({ roomCode });
          if (cancelled) return;
          activeRoomId = joined.id;
          navigate(`/games/hangman/${joined.id}`, { replace: true });
        }
        if (!activeRoomId) {
          setFatalError('Geçersiz oda adresi.');
          return;
        }
        await syncOnlineBundle(activeRoomId);
      } catch (err) {
        if (!cancelled) setFatalError(formatHangmanErrorMessage(err));
      } finally {
        if (!cancelled) setOnlineLoading(false);
      }
    };
    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [isPractice, roomId, roomCode, user, navigate, syncOnlineBundle]);

  useEffect(() => {
    if (isPractice || !roomId || !user) return;

    const sub = subscribeToHangmanRoom(roomId, user.id, {
      onConnectionStatus: (isConn) => {
        setConnected(isConn);
        if (isConn) {
          void syncOnlineBundle(roomId);
        }
      },
      onRoomOrPlayersChanged: () => {
        void syncOnlineBundle(roomId);
      },
      onMyBoardChanged: (board) => {
        setMyBoard(board);
      },
      onReaction: (rx) => {
        if (rx.senderId !== user.id) {
          showToast(`${rx.emoji} ${rx.label || ''}`.trim(), 1800);
        }
      },
    });
    subRef.current = sub;

    void sendHangmanHeartbeat(roomId);
    const hb = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendHangmanHeartbeat(roomId);
      }
    }, 10_000);

    return () => {
      window.clearInterval(hb);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, roomId, user, syncOnlineBundle, showToast]);

  // Online geri sayım + süre dolunca turu sonlandır
  const timeoutTriggeredRef = useRef<number>(0);
  useEffect(() => {
    if (isPractice || !room || room.status !== 'playing' || !room.round_deadline_at) return;
    const tick = () => {
      const deadlineMs = Date.parse(room.round_deadline_at || '');
      const left = Number.isFinite(deadlineMs)
        ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
        : 0;
      setOnlineSecLeft(left);
      if (left <= 0 && timeoutTriggeredRef.current !== room.round_number) {
        timeoutTriggeredRef.current = room.round_number;
        void claimHangmanTimeoutServer(room.id)
          .then(() => void syncOnlineBundle(room.id))
          .catch(() => {});
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isPractice, room, syncOnlineBundle]);

  // Online tur bitimi sesi
  const prevOnlineStatusRef = useRef<string>('');
  useEffect(() => {
    if (isPractice || !room) return;
    const prev = prevOnlineStatusRef.current;
    prevOnlineStatusRef.current = `${room.round_number}:${room.status}`;
    if (
      prev.endsWith(':playing') &&
      (room.status === 'round_over' || room.status === 'finished')
    ) {
      if (room.round_winner_id === user?.id) {
        hangmanSound.playWin();
        canvasRef.current?.triggerCorrectBurst();
      } else {
        hangmanSound.playLose();
      }
    }
  }, [isPractice, room, user?.id]);

  // Davet arama
  useEffect(() => {
    if (!inviteModalOpen || !user) return;
    const q = inviteQuery.trim();
    if (!q) {
      setInviteResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (!cancelled) setInviteResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {});
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [inviteModalOpen, inviteQuery, user]);

  // =========================================================================
  // 3) ORTAK OYUN DURUMU VE HARF TAHMİNİ / İPUCU İŞLEYİCİLERİ
  // =========================================================================
  const activeTopicId: HangmanTopicId = useMemo(() => {
    if (isPractice) return practiceRound?.topicId ?? 'hayvanlar';
    if (room?.active_topic_id && isValidHangmanTopicId(room.active_topic_id)) {
      return room.active_topic_id;
    }
    if (room?.topic_id && isValidHangmanTopicId(room.topic_id)) {
      return room.topic_id;
    }
    return 'hayvanlar';
  }, [isPractice, practiceRound?.topicId, room?.active_topic_id, room?.topic_id]);

  const activeTopicMeta = getHangmanTopicMeta(activeTopicId);

  const myActiveBoard = useMemo(() => {
    if (isPractice) {
      const b = practiceRound?.boards[myId];
      const revealAll = Boolean(practiceRound && practiceRound.status !== 'active');
      const masked = practiceRound
        ? buildMaskedChars(practiceRound.secretWord, b?.correctLetters ?? [], revealAll)
        : [];
      return {
        maskedChars: masked,
        guessed: new Set(b?.guessedLetters ?? []),
        correct: new Set(b?.correctLetters ?? []),
        wrong: new Set(b?.wrongLetters ?? []),
        mistakes: b?.mistakes ?? 0,
        heartsLeft: b?.heartsLeft ?? HANGMAN_MAX_HEARTS,
        hintsUsed: b?.hintsUsed ?? 0,
        revealedCount: b?.revealedCount ?? 0,
        totalLetters: b?.totalLetters ?? 0,
        solved: b?.solved ?? false,
        eliminated: b?.eliminated ?? false,
      };
    }

    const roundFinished = room?.status === 'round_over' || room?.status === 'finished';
    const masked =
      roundFinished && room?.revealed_word_after_round
        ? Array.from(room.revealed_word_after_round)
        : myBoard?.masked_chars || [];

    return {
      maskedChars: masked,
      guessed: new Set(myBoard?.guessed_letters ?? []),
      correct: new Set(myBoard?.correct_letters ?? []),
      wrong: new Set(myBoard?.wrong_letters ?? []),
      mistakes: myBoard?.mistakes ?? 0,
      heartsLeft: myBoard?.hearts_left ?? HANGMAN_MAX_HEARTS,
      hintsUsed: myBoard?.hints_used ?? 0,
      revealedCount: myBoard?.revealed_count ?? 0,
      totalLetters: room?.word_letter_count ?? 0,
      solved: myBoard?.solved ?? false,
      eliminated: myBoard?.eliminated ?? false,
    };
  }, [isPractice, practiceRound, myId, room, myBoard]);

  const isRoundPlaying = isPractice
    ? practiceRound?.status === 'active'
    : room?.status === 'playing';
  const isRoundEnded = isPractice
    ? Boolean(practiceRound && practiceRound.status !== 'active')
    : room?.status === 'round_over' || room?.status === 'finished';
  const roundWinnerId = isPractice ? practiceRound?.winnerId ?? null : room?.round_winner_id ?? null;

  const canGuessNow =
    isRoundPlaying && !myActiveBoard.eliminated && !myActiveBoard.solved && !actionBusy && !loadingWord;

  const canvasOutcome: 'playing' | 'won' | 'lost' = useMemo(() => {
    if (myActiveBoard.solved || (isRoundEnded && roundWinnerId === myId)) return 'won';
    if (myActiveBoard.eliminated || (isRoundEnded && roundWinnerId !== myId)) return 'lost';
    return 'playing';
  }, [myActiveBoard.solved, myActiveBoard.eliminated, isRoundEnded, roundWinnerId, myId]);

  const handleGuessLetter = useCallback(
    async (rawLetter: string) => {
      const letter = normalizeTurkishLetter(rawLetter);
      if (!canGuessNow || !TURKISH_ALPHABET_SET.has(letter)) return;
      if (myActiveBoard.guessed.has(letter)) return;

      hangmanSound.playTileTap();

      if (isPractice) {
        if (!practiceRound) return;
        const res = applyIndependentLetterGuess(practiceRound, myId, letter);
        if (!res.accepted) {
          if (res.reason) showToast(res.reason, 1800);
          return;
        }
        setPracticeRound(res.nextState);
        setRecentLetterFlash({ letter, hit: res.isHit, key: Date.now() });
        if (res.isHit) {
          hangmanSound.playCorrect(res.occurrences);
          canvasRef.current?.triggerCorrectBurst();
          if (res.actorBoard.solved) {
            showToast('Tebrikler! Kelimeyi ilk sen çözdün! 🎉', 3000);
          }
        } else {
          hangmanSound.playWrong(res.actorBoard.mistakes);
          canvasRef.current?.triggerWrongShake();
          if (res.actorBoard.eliminated) {
            showToast('5 kalp hakkın bitti! Bu turda elendin.', 2800);
          }
        }
        return;
      }

      if (!room) return;
      setActionBusy(true);
      try {
        const res = await guessHangmanLetterServer({ roomId: room.id, letter });
        setMyBoard(res.board);
        setRoom(res.room);
        setRecentLetterFlash({ letter: res.letter, hit: res.is_hit, key: Date.now() });
        if (res.is_hit) {
          hangmanSound.playCorrect(res.occurrences);
          canvasRef.current?.triggerCorrectBurst();
        } else {
          hangmanSound.playWrong(res.board.mistakes);
          canvasRef.current?.triggerWrongShake();
        }
        void syncOnlineBundle(room.id);
      } catch (err) {
        showToast(formatHangmanErrorMessage(err), 2500);
      } finally {
        setActionBusy(false);
      }
    },
    [canGuessNow, myActiveBoard.guessed, isPractice, practiceRound, myId, room, showToast, syncOnlineBundle]
  );

  const handleUseHint = useCallback(async () => {
    if (!canGuessNow) return;
    if (myActiveBoard.hintsUsed >= HANGMAN_MAX_HINTS_PER_ROUND) {
      showToast(`Her turda en fazla ${HANGMAN_MAX_HINTS_PER_ROUND} ipucu kullanabilirsin.`, 2200);
      return;
    }

    if (isPractice) {
      if (!practiceRound) return;
      const res = applyIndependentHint(practiceRound, myId);
      if (!res.accepted) {
        if (res.reason) showToast(res.reason, 2000);
        return;
      }
      hangmanSound.playHint();
      canvasRef.current?.triggerCorrectBurst();
      setPracticeRound(res.nextState);
      setRecentLetterFlash({ letter: res.letter, hit: true, key: Date.now() });
      showToast(`İpucu: "${res.letter}" harfi yalnızca senin tahtanda açıldı!`, 2200);
      return;
    }

    if (!room) return;
    setActionBusy(true);
    try {
      const res = await guessHangmanLetterServer({ roomId: room.id, useHint: true });
      hangmanSound.playHint();
      canvasRef.current?.triggerCorrectBurst();
      setMyBoard(res.board);
      setRoom(res.room);
      setRecentLetterFlash({ letter: res.letter, hit: true, key: Date.now() });
      showToast(`İpucu: "${res.letter}" harfi yalnızca senin tahtanda açıldı!`, 2200);
      void syncOnlineBundle(room.id);
    } catch (err) {
      showToast(formatHangmanErrorMessage(err), 2500);
    } finally {
      setActionBusy(false);
    }
  }, [canGuessNow, myActiveBoard.hintsUsed, isPractice, practiceRound, myId, room, showToast, syncOnlineBundle]);

  // Fiziksel klavye desteği
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen || topicsModalOpen || rulesOpen || inviteModalOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1) {
        const letter = normalizeTurkishLetter(e.key);
        if (TURKISH_ALPHABET_SET.has(letter)) {
          e.preventDefault();
          void handleGuessLetter(letter);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGuessLetter, settingsOpen, topicsModalOpen, rulesOpen, inviteModalOpen]);

  // Online Host: Yeni Turu Başlat (20 konu × 3.000 kelimeden rastgele çeker!)
  const handleStartOnlineRound = async () => {
    if (!room || actionBusy) return;
    setActionBusy(true);
    try {
      const chosenTopic: HangmanTopicId =
        room.topic_id === 'random' || !isValidHangmanTopicId(room.topic_id)
          ? pickRandomTopicId()
          : room.topic_id;
      const picked = await pickRandomWordForTopic(chosenTopic, usedWordsRef.current);
      usedWordsRef.current.add(picked.word);
      const updated = await startHangmanRoundServer({
        roomId: room.id,
        activeTopicId: chosenTopic,
        secretWord: picked.word,
      });
      setRoom(updated);
      await syncOnlineBundle(room.id);
    } catch (err) {
      showToast(formatHangmanErrorMessage(err), 3000);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCopyRoomCode = async () => {
    if (!room) return;
    const url = `${window.location.origin}/games/hangman/join/${room.room_code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Oda bağlantısı kopyalandı (#${room.room_code})!`, 2200);
    } catch {
      showToast(`Oda Kodu: #${room.room_code}`, 2600);
    }
  };

  const handleSendRoomInvite = async (target: ProfileSummary) => {
    if (!room || !user || invitingId) return;
    setInvitingId(target.id);
    try {
      const convId = await createOrGetDirectConversation(target.id);
      const topicLabel =
        room.topic_id === 'random' ? 'Rastgele Konu' : getHangmanTopicMeta(room.topic_id).name;
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🪢 @${profile?.username || 'reka'} seni Adam Asmaca 3D yarışına (#${room.room_code} · ${topicLabel}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'hangman_invite',
            roomId: room.id,
            roomCode: room.room_code,
            topicName: topicLabel,
            totalRounds: room.total_rounds,
            inviterId: user.id,
            inviterUsername: profile?.username || 'reka',
          },
        },
      });
      showToast(`@${target.username} sohbetine davet gönderildi!`, 2400);
    } catch {
      showToast('Davet gönderilemedi.', 2200);
    } finally {
      setInvitingId(null);
    }
  };

  const handleExitGame = async () => {
    if (!isPractice && room && room.status !== 'finished' && room.status !== 'cancelled') {
      await leaveHangmanRoom(room.id).catch(() => {});
    }
    navigate('/games');
  };

  // =========================================================================
  // 4) OYUNCU KARTLARI (2 KİŞİ: VS DÜZENİ | 3–6 KİŞİ: ÇOK OYUNCULU ŞERİT)
  // =========================================================================
  const displayRacers = useMemo(() => {
    if (isPractice) {
      const myName = profile?.display_name || 'Kelime Ustası';
      const myAvatar = resolveAvatarUrl(profile) ?? null;
      const myBoardState = practiceRound?.boards[myId];
      const list = [
        {
          id: myId,
          name: myName,
          username: profile?.username || 'oyuncu',
          avatarUrl: myAvatar,
          emoji: null as string | null,
          score: practiceScores[myId] ?? 1350,
          heartsLeft: myBoardState?.heartsLeft ?? HANGMAN_MAX_HEARTS,
          revealedCount: myBoardState?.revealedCount ?? 0,
          totalLetters: myBoardState?.totalLetters ?? 0,
          solved: myBoardState?.solved ?? false,
          eliminated: myBoardState?.eliminated ?? false,
          online: true,
          isMe: true,
        },
      ];

      const activeBots =
        practiceMode === 'solo'
          ? []
          : practiceMode === 'bot_1v1'
            ? [BOT_RIVALS[0]]
            : [...BOT_RIVALS];

      for (const bot of activeBots) {
        const bb = practiceRound?.boards[bot.id];
        list.push({
          id: bot.id,
          name: bot.name,
          username: 'bot',
          avatarUrl: null,
          emoji: bot.emoji,
          score: practiceScores[bot.id] ?? bot.baseScore,
          heartsLeft: bb?.heartsLeft ?? HANGMAN_MAX_HEARTS,
          revealedCount: bb?.revealedCount ?? 0,
          totalLetters: bb?.totalLetters ?? 0,
          solved: bb?.solved ?? false,
          eliminated: bb?.eliminated ?? false,
          online: true,
          isMe: false,
        });
      }
      return list;
    }

    const joined = players.filter((p) => p.status === 'joined');
    return joined.map((p) => ({
      id: p.user_id,
      name: p.profile?.display_name || p.profile?.username || 'Oyuncu',
      username: p.profile?.username || 'oyuncu',
      avatarUrl: p.profile?.avatar_url ?? null,
      emoji: null as string | null,
      score: p.score,
      heartsLeft: p.hearts_left,
      revealedCount: p.revealed_count,
      totalLetters: room?.word_letter_count ?? 0,
      solved: p.solved,
      eliminated: p.eliminated,
      online: Date.now() - Date.parse(p.last_seen_at || '') < 30_000,
      isMe: p.user_id === myId,
    }));
  }, [isPractice, profile, practiceRound, myId, practiceScores, practiceMode, players, room?.word_letter_count]);

  const leftHeroPlayer = displayRacers.find((r) => r.isMe) || displayRacers[0];
  const rightHeroPlayer =
    displayRacers.find((r) => !r.isMe) ||
    (isPractice && practiceMode === 'solo'
      ? {
          id: 'solo-target',
          name: activeTopicMeta.name,
          username: 'konu',
          avatarUrl: null,
          emoji: activeTopicMeta.emoji,
          score: activeTopicMeta.wordCount,
          heartsLeft: HANGMAN_MAX_HEARTS,
          revealedCount: 0,
          totalLetters: myActiveBoard.totalLetters,
          solved: false,
          eliminated: false,
          online: true,
          isMe: false,
        }
      : null);

  // Merkez altın şerit başlığı
  const centerRibbonLabel = useMemo(() => {
    if (isRoundEnded) {
      if (roundWinnerId === myId) return 'Kazandın! 🏆';
      if (roundWinnerId) {
        const w = displayRacers.find((r) => r.id === roundWinnerId);
        return w ? `${w.name} Kazandı` : 'Tur Tamamlandı';
      }
      return 'Kelime Açıldı';
    }
    if (myActiveBoard.eliminated) return 'Elendin (0 Kalp)';
    if (isPractice && practiceMode === 'solo') return 'Harf Tahmin Et';
    return 'Sıra Sende · Yarış!';
  }, [isRoundEnded, roundWinnerId, myId, displayRacers, myActiveBoard.eliminated, isPractice, practiceMode]);

  // 3D Pankart yazısı
  const canvasBannerText = useMemo(() => {
    if (!isPractice) {
      return players.filter((p) => p.status === 'joined').length > 2
        ? 'Çok Oyunculu\nMaç'
        : 'Canlı 1v1\nYarış';
    }
    if (practiceMode === 'bot_4p') return 'Çok Oyunculu\nMaç';
    if (practiceMode === 'bot_1v1') return 'Çok Oyunculu\nMaç';
    return 'Tek Kişilik\nMeydan Okuma';
  }, [isPractice, practiceMode, players]);

  // Kelimeyi boşluklardan satırlara böl (çok kelimeli Türkçe terimler ortadan bölünmez!)
  const wordGroups = useMemo(() => {
    const groups: Array<{ chars: Array<{ ch: string; idx: number }> }> = [];
    let current: Array<{ ch: string; idx: number }> = [];
    myActiveBoard.maskedChars.forEach((ch, idx) => {
      if (ch === ' ') {
        if (current.length > 0) {
          groups.push({ chars: current });
          current = [];
        }
      } else {
        current.push({ ch, idx });
      }
    });
    if (current.length > 0) groups.push({ chars: current });
    return groups;
  }, [myActiveBoard.maskedChars]);

  const totalCharLen = myActiveBoard.maskedChars.length;
  const wordSizeClass =
    totalCharLen >= 16 ? 'is-xs' : totalCharLen >= 12 ? 'is-sm' : totalCharLen >= 9 ? 'is-md' : 'is-lg';

  const chalkShortMask = useMemo(() => {
    return myActiveBoard.maskedChars.slice(0, 10).join(' ');
  }, [myActiveBoard.maskedChars]);

  const activeCountdown = isPractice ? practiceSecLeft : onlineSecLeft;

  // =========================================================================
  // 5) HATA / YÜKLEME / ONLINE BEKLEME LOBİSİ EKRANLARI
  // =========================================================================
  if (fatalError) {
    return (
      <div className="reka-hm-viewport">
        <div className="reka-hm-state-card">
          <h2>Adam Asmaca 3D Açılamadı</h2>
          <p>{fatalError}</p>
          <div className="reka-hm-state-actions">
            <button
              type="button"
              className="reka-hm-gold-btn"
              onClick={() => navigate('/games/hangman/practice', { replace: true })}
            >
              <Play size={16} />
              <span>Bot Yarışında Oyna</span>
            </button>
            <button
              type="button"
              className="reka-hm-wood-btn"
              onClick={() => navigate('/games')}
            >
              <span>Oyun Merkezine Dön</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isPractice && (onlineLoading || !room)) {
    return (
      <div className="reka-hm-viewport">
        <div className="reka-hm-state-card">
          <Loader2 size={28} className="spin" color="#f5cf74" />
          <h2>Adam Asmaca 3D Odası Yükleniyor...</h2>
          <p>60.000 kelimelik Türkçe sözlük ve 3D sahne hazırlanıyor.</p>
        </div>
      </div>
    );
  }

  // Online Bekleme Odası (status === 'waiting')
  if (!isPractice && room && room.status === 'waiting') {
    const joinedPlayers = players.filter((p) => p.status === 'joined');
    const isHost = room.host_id === user?.id;
    const myPlayerRow = joinedPlayers.find((p) => p.user_id === user?.id);
    const topicDisplay =
      room.topic_id === 'random'
        ? '🎲 Rastgele Konu (20 Tema)'
        : `${getHangmanTopicMeta(room.topic_id).emoji} ${getHangmanTopicMeta(room.topic_id).name}`;

    return (
      <div className="reka-hm-viewport">
        <div className="reka-hm-lobby-shell">
          <div className="reka-hm-lobby-head">
            <button
              type="button"
              className="reka-hm-wood-icon-btn"
              onClick={() => void handleExitGame()}
              aria-label="Geri"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="reka-hm-title-plaque is-compact">
              <span>Adam Asmaca 3D</span>
            </div>
            <button
              type="button"
              className="reka-hm-wood-icon-btn"
              onClick={() => setRulesOpen(true)}
              aria-label="Kurallar"
            >
              <BookOpen size={18} />
            </button>
          </div>

          <div className="reka-hm-lobby-card">
            <div className="reka-hm-lobby-code-row">
              <div>
                <small>ODA KODU</small>
                <strong>#{room.room_code}</strong>
              </div>
              <button type="button" className="reka-hm-wood-btn" onClick={() => void handleCopyRoomCode()}>
                <Copy size={14} />
                <span>Paylaş</span>
              </button>
            </div>

            <div className="reka-hm-lobby-meta-chips">
              <span>{topicDisplay}</span>
              <span>{room.total_rounds} Tur</span>
              <span>5 Kalp · Bağımsız Yarış</span>
            </div>

            <div className="reka-hm-lobby-players">
              <h4>
                Oyuncular ({joinedPlayers.length} / {room.max_players})
              </h4>
              {joinedPlayers.map((p) => (
                <div key={p.user_id} className="reka-hm-lobby-player-row">
                  <RekaAvatar
                    src={p.profile?.avatar_url}
                    displayName={p.profile?.display_name || 'Oyuncu'}
                    username={p.profile?.username || 'oyuncu'}
                    size={36}
                  />
                  <div className="reka-hm-lobby-player-info">
                    <strong>
                      {p.profile?.display_name || 'Oyuncu'}
                      {p.user_id === room.host_id ? ' 👑' : ''}
                    </strong>
                    <span>@{p.profile?.username || 'oyuncu'}</span>
                  </div>
                  <span className={`reka-hm-ready-tag ${p.is_ready ? 'is-yes' : ''}`}>
                    {p.is_ready ? 'Hazır' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div className="reka-hm-lobby-actions">
              <button
                type="button"
                className="reka-hm-wood-btn"
                onClick={() => setInviteModalOpen(true)}
              >
                <UserPlus size={15} />
                <span>Arkadaş Davet Et</span>
              </button>

              {isHost ? (
                <button
                  type="button"
                  className="reka-hm-gold-btn"
                  disabled={actionBusy || joinedPlayers.length < 2}
                  onClick={() => void handleStartOnlineRound()}
                >
                  {actionBusy ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
                  <span>
                    {joinedPlayers.length < 2 ? 'En Az 2 Oyuncu Bekleniyor' : 'Yarışı Başlat'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-hm-gold-btn"
                  disabled={actionBusy}
                  onClick={() => {
                    setActionBusy(true);
                    void setHangmanReady(room.id, !myPlayerRow?.is_ready)
                      .then(() => void syncOnlineBundle(room.id))
                      .finally(() => setActionBusy(false));
                  }}
                >
                  <Check size={16} />
                  <span>{myPlayerRow?.is_ready ? 'Hazırım ✓' : 'Hazır Ol'}</span>
                </button>
              )}
            </div>
          </div>

          {toast && <div className="reka-hm-toast">{toast}</div>}
        </div>

        {/* Arkadaş Davet Modalı */}
        {inviteModalOpen && (
          <div className="reka-bil-modal-backdrop" onClick={() => setInviteModalOpen(false)}>
            <div className="reka-hm-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-hm-modal-head">
                <h3>Odaya Arkadaş Davet Et</h3>
                <button
                  type="button"
                  className="reka-hm-wood-icon-btn"
                  onClick={() => setInviteModalOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <input
                type="text"
                className="reka-hm-search-input"
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
                placeholder="Kullanıcı adı ara..."
                autoFocus
              />
              <div className="reka-hm-invite-list">
                {inviteResults.length === 0 ? (
                  <p className="reka-hm-muted-note">Arkadaşının kullanıcı adını yaz.</p>
                ) : (
                  inviteResults.map((p) => (
                    <div key={p.id} className="reka-hm-lobby-player-row">
                      <RekaAvatar
                        src={resolveAvatarUrl(p)}
                        displayName={p.display_name}
                        username={p.username}
                        size={34}
                      />
                      <div className="reka-hm-lobby-player-info">
                        <strong>{p.display_name}</strong>
                        <span>@{p.username}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-hm-gold-btn is-sm"
                        disabled={invitingId === p.id}
                        onClick={() => void handleSendRoomInvite(p)}
                      >
                        <Send size={13} />
                        <span>Davet Et</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <HangmanRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // =========================================================================
  // 6) ANA 3D ADAM ASMACA OYUN EKRANI (GÖRSELLE BİREBİR AHŞAP & TAŞ ARAYÜZ)
  // =========================================================================
  const hintsRemaining = Math.max(0, HANGMAN_MAX_HINTS_PER_ROUND - myActiveBoard.hintsUsed);

  return (
    <div className="reka-hm-viewport">
      <div className="reka-hm-stage">
        {/* ARKA PLAN TAM 3D THREE.JS SAHNESİ */}
        <div className="reka-hm-3d-backdrop">
          <HangmanCanvas3D
            ref={canvasRef}
            mistakes={myActiveBoard.mistakes}
            outcome={canvasOutcome}
            bannerText={canvasBannerText}
            chalkMask={chalkShortMask}
          />
        </div>

        {/* ÜST BÖLÜM: GERİ + ASILI AHŞAP TABELA "ADAM ASMACA 3D" + AYARLAR */}
        <header className="reka-hm-topbar">
          <button
            type="button"
            className="reka-hm-wood-icon-btn"
            onClick={() => void handleExitGame()}
            aria-label="Oyun merkezine dön"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="reka-hm-title-plaque">
            <span className="reka-hm-plaque-chain is-left" aria-hidden="true" />
            <span className="reka-hm-plaque-chain is-right" aria-hidden="true" />
            <strong>Adam Asmaca</strong>
            <small>🌿 3D 🌿</small>
          </div>

          <button
            type="button"
            className="reka-hm-wood-icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Ayarlar"
          >
            <Settings size={20} />
          </button>
        </header>

        {/* OYUNCU KARŞILAŞMA ŞERİDİ (2 Kişilik VS Kartı veya 3–6 Kişilik Canlı Yarışçılar) */}
        {displayRacers.length <= 2 ? (
          <section className="reka-hm-vs-bar" aria-label="Oyuncu skorları">
            {/* Sol Oyuncu (Sen) */}
            {leftHeroPlayer && (
              <div className="reka-hm-player-card is-left is-active">
                <div className="reka-hm-avatar-ring">
                  {leftHeroPlayer.avatarUrl ? (
                    <RekaAvatar
                      src={leftHeroPlayer.avatarUrl}
                      displayName={leftHeroPlayer.name}
                      username={leftHeroPlayer.username}
                      size={44}
                      disablePhotoPreview
                    />
                  ) : (
                    <span className="reka-hm-avatar-emoji">🧑</span>
                  )}
                </div>
                <div className="reka-hm-player-meta">
                  <strong>{leftHeroPlayer.name}</strong>
                  <div className="reka-hm-score-line">
                    <Trophy size={12} color="#ffd359" />
                    <span>{leftHeroPlayer.score.toLocaleString('tr-TR')}</span>
                    <em className="reka-hm-prog-tag">
                      {leftHeroPlayer.revealedCount}/{leftHeroPlayer.totalLetters}
                    </em>
                  </div>
                  <div className="reka-hm-online-line">
                    <i className="reka-hm-dot is-on" />
                    <span>Çevrimiçi</span>
                  </div>
                </div>
              </div>
            )}

            {/* Orta Altın VS Madalyonu */}
            <div className="reka-hm-vs-badge" aria-hidden="true">
              <span>VS</span>
            </div>

            {/* Sağ Oyuncu (Rakip / Bot / Konu Kartı) */}
            {rightHeroPlayer && (
              <div className={`reka-hm-player-card is-right ${rightHeroPlayer.eliminated ? 'is-eliminated' : ''}`}>
                <div className="reka-hm-player-meta">
                  <strong>{rightHeroPlayer.name}</strong>
                  <div className="reka-hm-score-line">
                    <Trophy size={12} color="#ffd359" />
                    <span>{rightHeroPlayer.score.toLocaleString('tr-TR')}</span>
                    {rightHeroPlayer.id !== 'solo-target' && (
                      <em className="reka-hm-prog-tag">
                        {rightHeroPlayer.revealedCount}/{rightHeroPlayer.totalLetters}
                      </em>
                    )}
                  </div>
                  <div className="reka-hm-online-line">
                    {rightHeroPlayer.id === 'solo-target' ? (
                      <span>3.000 Kelime</span>
                    ) : (
                      <>
                        {renderHeartsRow(rightHeroPlayer.heartsLeft, true)}
                        <i className={`reka-hm-dot ${rightHeroPlayer.online ? 'is-on' : ''}`} />
                      </>
                    )}
                  </div>
                </div>
                <div className="reka-hm-avatar-ring is-opp">
                  {rightHeroPlayer.avatarUrl ? (
                    <RekaAvatar
                      src={rightHeroPlayer.avatarUrl}
                      displayName={rightHeroPlayer.name}
                      username={rightHeroPlayer.username}
                      size={44}
                      disablePhotoPreview
                    />
                  ) : (
                    <span className="reka-hm-avatar-emoji">{rightHeroPlayer.emoji || '👸'}</span>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="reka-hm-multi-strip" aria-label="Çok oyunculu yarışçılar">
            {displayRacers.map((racer) => (
              <div
                key={racer.id}
                className={`reka-hm-multi-chip ${racer.isMe ? 'is-me' : ''} ${
                  racer.solved ? 'is-won' : racer.eliminated ? 'is-eliminated' : ''
                }`}
              >
                <div className="reka-hm-multi-top">
                  <span className="reka-hm-multi-name">
                    {racer.emoji ? `${racer.emoji} ` : ''}
                    {racer.name}
                  </span>
                  <span className="reka-hm-multi-prog">
                    {racer.revealedCount}/{racer.totalLetters}
                  </span>
                </div>
                <div className="reka-hm-multi-bot">
                  {renderHeartsRow(racer.heartsLeft, true)}
                  <b>{racer.score}</b>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* DURUM ŞERİDİ: SAYAÇ + ALTIN ŞERİT ("Sıra Sende") + 5 KALP / HATA SAYACI */}
        <section className="reka-hm-status-row">
          <div className={`reka-hm-wood-pill reka-hm-timer-pill ${activeCountdown <= 15 ? 'is-low' : ''}`}>
            <Clock size={14} color="#ffd359" />
            <span>{formatClock(activeCountdown)}</span>
          </div>

          <div className="reka-hm-gold-ribbon">
            <span>{centerRibbonLabel}</span>
          </div>

          <div className="reka-hm-wood-pill reka-hm-hearts-pill">
            {renderHeartsRow(myActiveBoard.heartsLeft, true)}
            <small>
              Hata: {myActiveBoard.mistakes}/{HANGMAN_MAX_HEARTS}
            </small>
          </div>
        </section>

        {/* BAĞLANTI / BİLDİRİM TOAST */}
        {!isPractice && !connected && (
          <div className="reka-hm-conn-pill">
            <WifiOff size={13} />
            <span>Yeniden bağlanılıyor...</span>
          </div>
        )}
        {toast && (
          <div className="reka-hm-toast" role="status">
            {toast}
          </div>
        )}

        {/* ORTA BOŞLUK: 3D DARAĞACI, FENER, PANKART, KUKLA VE KARA TAHTA NET GÖRÜNÜR */}
        <div className="reka-hm-3d-spacer" aria-hidden="true" />

        {/* ALT OYUN PANELİ: KATEGORİ TABELASI + YOSUNLU TAŞ KELİME + AKSİYONLAR + AHŞAP KLAVYE */}
        <section className="reka-hm-bottom-deck">
          {/* Kategori Tabelası (Tıklanınca 20 Konu listesini açar!) */}
          <button
            type="button"
            className="reka-hm-category-plaque"
            onClick={() => setTopicsModalOpen(true)}
            title="20 Konu / 60.000 Kelime kataloğunu aç"
          >
            <span className="reka-hm-cat-emoji">{activeTopicMeta.emoji}</span>
            <span>
              Kategori: <strong>{activeTopicMeta.name}</strong>
            </span>
          </button>

          {/* Yosunlu Oyma Taş Kelime Tableti */}
          <div className={`reka-hm-stone-word-box ${wordSizeClass}`} aria-live="polite">
            <span className="reka-hm-vine is-left" aria-hidden="true">🌿</span>
            <span className="reka-hm-vine is-right" aria-hidden="true">🌿</span>

            {loadingWord ? (
              <div className="reka-hm-word-loading">
                <Loader2 size={18} className="spin" />
                <span>Kelime seçiliyor...</span>
              </div>
            ) : (
              <div className="reka-hm-word-lines">
                {wordGroups.map((grp, gIdx) => (
                  <div key={gIdx} className="reka-hm-word-token">
                    {grp.chars.map(({ ch, idx }) => {
                      const isBlank = ch === '_';
                      const isMissedReveal =
                        isRoundEnded &&
                        !myActiveBoard.correct.has(ch) &&
                        ch !== '_';
                      const isJustHit =
                        recentLetterFlash &&
                        recentLetterFlash.hit &&
                        recentLetterFlash.letter === ch;

                      return (
                        <span
                          key={idx}
                          className={`reka-hm-letter-slot ${isBlank ? 'is-blank' : 'is-open'} ${
                            isMissedReveal ? 'is-missed' : ''
                          } ${isJustHit ? 'is-pop' : ''}`}
                        >
                          {isBlank ? '' : ch}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Orta Aksiyon Satırı: Yeni Tur / Kamera + Altın İpucu + A-Z 20 Konu Kitabı */}
          <div className="reka-hm-action-row">
            <button
              type="button"
              className="reka-hm-round-wood-btn"
              onClick={() => {
                if (isPractice) {
                  void startPracticeRound();
                } else {
                  canvasRef.current?.resetCamera();
                  showToast('3D kamera ortalandı.', 1400);
                }
              }}
              aria-label={isPractice ? 'Yeni rastgele kelime' : '3D kamerayı sıfırla'}
              title={isPractice ? 'Yeni Rastgele Kelime' : '3D Kamerayı Ortala'}
            >
              {isPractice ? <RefreshCw size={20} /> : <RotateCcw size={20} />}
            </button>

            {isRoundEnded ? (
              <button
                type="button"
                className="reka-hm-hint-gold-btn is-next-round"
                disabled={actionBusy || (!isPractice && room?.host_id !== user?.id && room?.status === 'round_over')}
                onClick={() => {
                  if (isPractice) {
                    void startPracticeRound();
                  } else if (room?.status === 'finished') {
                    navigate('/games');
                  } else if (room?.host_id === user?.id) {
                    void handleStartOnlineRound();
                  }
                }}
              >
                <Crown size={18} />
                <span>
                  {isPractice
                    ? 'Sonraki Kelime'
                    : room?.status === 'finished'
                      ? 'Maç Bitti · Dön'
                      : room?.host_id === user?.id
                        ? `${(room?.round_number || 1) + 1}. Turu Başlat`
                        : 'Kurucu Yeni Turu Başlatıyor...'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="reka-hm-hint-gold-btn"
                disabled={!canGuessNow || hintsRemaining <= 0}
                onClick={() => void handleUseHint()}
              >
                <Lightbulb size={19} className="reka-hm-bulb-ic" />
                <strong>İpucu</strong>
                <span className="reka-hm-hint-cost">
                  ⭐ {hintsRemaining > 0 ? `${HANGMAN_HINT_COST_POINTS} (${hintsRemaining})` : 'Bitti'}
                </span>
              </button>
            )}

            <button
              type="button"
              className="reka-hm-round-wood-btn"
              onClick={() => setTopicsModalOpen(true)}
              aria-label="20 Konu ve 60.000 Kelime Kataloğu"
              title="20 Konu · Her Konuda 3.000 Kelime"
            >
              <span className="reka-hm-az-book">A-Z</span>
            </button>
          </div>

          {/* 29 Harfli 3D Oyma Ahşap Türkçe Klavye */}
          <div className="reka-hm-keyboard" role="group" aria-label="Türkçe harf klavyesi">
            {TURKISH_KEYBOARD_ROWS.map((row, rowIdx) => (
              <div
                key={rowIdx}
                className={`reka-hm-kb-row ${rowIdx === 2 ? 'is-last-row' : ''}`}
              >
                {row.map((letter) => {
                  const isCorrect = myActiveBoard.correct.has(letter);
                  const isWrong = myActiveBoard.wrong.has(letter);
                  const used = isCorrect || isWrong;
                  return (
                    <button
                      key={letter}
                      type="button"
                      className={`reka-hm-key ${isCorrect ? 'is-correct' : ''} ${
                        isWrong ? 'is-wrong' : ''
                      }`}
                      disabled={!canGuessNow || used}
                      onClick={() => void handleGuessLetter(letter)}
                      aria-label={`${letter} harfi${
                        isCorrect ? ', doğru tahmin' : isWrong ? ', yanlış tahmin' : ''
                      }`}
                    >
                      <span>{letter}</span>
                      {isCorrect && <i className="reka-hm-key-badge is-ok">✓</i>}
                      {isWrong && <i className="reka-hm-key-badge is-no">×</i>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        {/* TUR SONU / MAÇ SONU ÖZET BANDI */}
        {isRoundEnded && (
          <div className="reka-hm-result-float" role="status">
            <div className="reka-hm-result-copy">
              <strong>
                {roundWinnerId === myId
                  ? '🏆 Harika! Kelimeyi ilk sen çözdün!'
                  : roundWinnerId
                    ? `🏁 ${displayRacers.find((r) => r.id === roundWinnerId)?.name || 'Rakip'} önce bitirdi!`
                    : '⏳ Tur sona erdi!'}
              </strong>
              <span>
                Doğru Kelime:{' '}
                <b>
                  {isPractice
                    ? practiceRound?.secretWord
                    : room?.revealed_word_after_round || '—'}
                </b>{' '}
                · {activeTopicMeta.emoji} {activeTopicMeta.name}
              </span>
              {isPractice && practiceRoundsWon[myId] ? (
                <small>Toplam kazanılan tur: {practiceRoundsWon[myId]}</small>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* ================= 20 KONU / 60.000 KELİME SEÇİCİ MODALI ================= */}
      {topicsModalOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setTopicsModalOpen(false)}>
          <div className="reka-hm-modal-card is-tall" onClick={(e) => e.stopPropagation()}>
            <div className="reka-hm-modal-head">
              <div>
                <h3>20 Konu · {HANGMAN_TOTAL_WORD_COUNT.toLocaleString('tr-TR')} Seçkin Kelime</h3>
                <p className="reka-hm-modal-sub">
                  Tamamı bilinen, tahmin edilebilir gerçek kelimeler ve karakterler
                </p>
              </div>
              <button
                type="button"
                className="reka-hm-wood-icon-btn"
                onClick={() => setTopicsModalOpen(false)}
                aria-label="Kapat"
              >
                <X size={17} />
              </button>
            </div>

            {isPractice && (
              <button
                type="button"
                className={`reka-hm-topic-random-btn ${selectedTopicFilter === 'random' ? 'is-selected' : ''}`}
                onClick={() => {
                  setSelectedTopicFilter('random');
                  setTopicsModalOpen(false);
                  void startPracticeRound('random');
                }}
              >
                <Shuffle size={16} />
                <span>Rastgele Konu (Tüm 60.000 Kelimeden Karışık)</span>
              </button>
            )}

            <div className="reka-hm-topics-grid">
              {HANGMAN_TOPICS.map((topic, idx) => {
                const isActive = activeTopicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    className={`reka-hm-topic-tile ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      if (isPractice) {
                        setSelectedTopicFilter(topic.id);
                        setTopicsModalOpen(false);
                        void startPracticeRound(topic.id);
                      } else {
                        setTopicsModalOpen(false);
                        showToast(`${topic.emoji} ${topic.name}: 3.000 benzersiz kelime`, 2200);
                      }
                    }}
                  >
                    <div className="reka-hm-topic-top">
                      <span className="reka-hm-topic-em">{topic.emoji}</span>
                      <span className="reka-hm-topic-cnt">3.000</span>
                    </div>
                    <strong>
                      {idx + 1}. {topic.name}
                    </strong>
                    <small>{topic.shortDesc}</small>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= AYARLAR MODALI ================= */}
      {settingsOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="reka-hm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-hm-modal-head">
              <h3>Adam Asmaca 3D Ayarları</h3>
              <button
                type="button"
                className="reka-hm-wood-icon-btn"
                onClick={() => setSettingsOpen(false)}
                aria-label="Kapat"
              >
                <X size={17} />
              </button>
            </div>

            <div className="reka-hm-settings-body">
              <button
                type="button"
                className="reka-hm-setting-row"
                onClick={() => {
                  const next = !muted;
                  hangmanSound.setMuted(next);
                  setMuted(next);
                }}
              >
                <span>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />} Ses Efektleri</span>
                <b>{muted ? 'Kapalı' : 'Açık'}</b>
              </button>

              {isPractice && (
                <>
                  <div className="reka-hm-setting-group">
                    <label>
                      <Users size={14} /> Yarış Modu
                    </label>
                    <div className="reka-hm-seg-row">
                      {(
                        [
                          ['bot_1v1', '1v1 Bot'],
                          ['bot_4p', '4 Kişilik Yarış'],
                          ['solo', 'Tek Kişilik'],
                        ] as const
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          className={`reka-hm-seg-btn ${practiceMode === m ? 'is-active' : ''}`}
                          onClick={() => {
                            setPracticeMode(m);
                            setSettingsOpen(false);
                            void startPracticeRound(selectedTopicFilter, m, 1);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {practiceMode !== 'solo' && (
                    <div className="reka-hm-setting-group">
                      <label>Bot Hızı & Zekası</label>
                      <div className="reka-hm-seg-row">
                        {(['kolay', 'orta', 'usta'] as const).map((diff) => (
                          <button
                            key={diff}
                            type="button"
                            className={`reka-hm-seg-btn ${botDifficulty === diff ? 'is-active' : ''}`}
                            onClick={() => setBotDifficulty(diff)}
                          >
                            {diff === 'kolay' ? 'Kolay' : diff === 'orta' ? 'Orta' : 'Usta'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {!isPractice && room && (
                <div className="reka-hm-setting-row is-static">
                  <span>
                    <Wifi size={15} /> Oda Kodu
                  </span>
                  <b>#{room.room_code}</b>
                </div>
              )}

              <button
                type="button"
                className="reka-hm-wood-btn"
                onClick={() => {
                  setSettingsOpen(false);
                  setRulesOpen(true);
                }}
              >
                <BookOpen size={15} />
                <span>Oyun Kuralları</span>
              </button>

              <button
                type="button"
                className="reka-hm-danger-btn"
                onClick={() => void handleExitGame()}
              >
                <span>Oyundan Çık</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <HangmanRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
