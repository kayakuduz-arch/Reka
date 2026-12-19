import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Dices,
  Eye,
  HelpCircle,
  History,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { WhoAmIBoard3D } from '../games/whoami/WhoAmIBoard3D';
import { WhoAmIRulesModal } from '../games/whoami/WhoAmIRulesModal';
import { getWhoAmIBoard } from '../games/whoami/boardsData';
import { getCharacterPortraitDataUrl } from '../games/whoami/characterPortrait';
import {
  getQuestionsForBoard,
  WHOAMI_QUESTION_CATEGORIES,
} from '../games/whoami/questionsData';
import {
  WHOAMI_CHARACTERS_PER_BOARD,
  WHOAMI_MAX_GUESSES,
  WHOAMI_TOTAL_BOARDS,
  type WhoAmIMatchState,
  type WhoAmIQuestionCategory,
} from '../games/whoami/types';
import {
  computeBotTruthfulAnswer,
  confirmPracticeSecretCharacter,
  createInitialBoardNotes,
  createPracticeWhoAmIMatch,
  enterPlayingFromCountdown,
  getAskedQuestionIdsByPlayer,
  pickBotTurnDecision,
  submitPracticeAnswer,
  submitPracticeGuess,
  submitPracticeQuestion,
  toggleManualElimination,
  undoLastElimination,
  type PracticeMatchBundle,
  type PrivateBoardNotes,
} from '../games/whoami/whoamiEngine';
import { whoamiSound } from '../games/whoami/whoamiSoundEngine';
import {
  answerWhoAmIQuestionServer,
  askWhoAmIQuestionServer,
  claimWhoAmITimeoutServer,
  fetchWhoAmIMatchBundle,
  findQuickWhoAmIMatch,
  forfeitWhoAmIMatchServer,
  formatWhoAmIErrorMessage,
  joinWhoAmIByCode,
  makeWhoAmIGuessServer,
  requestWhoAmIRematchServer,
  selectWhoAmICharacterServer,
  sendWhoAmIHeartbeat,
  startWhoAmIPlayingServer,
  subscribeToWhoAmIMatch,
  type WhoAmIOnlineBundle,
} from '../services/whoamiService';
import {
  lockLandscapeOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

function formatMatchDuration(ms: number): string {
  const sec = Math.max(1, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WhoAmIMatchScreen() {
  const { matchId, roomCode } = useParams<{ matchId?: string; roomCode?: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !matchId && !roomCode;
  const myId = user?.id || 'local-player';
  const myProfile = useMemo(
    () => ({
      id: myId,
      username: profile?.username || 'oyuncu',
      displayName: profile?.display_name || profile?.username || 'Sen',
      avatarUrl: resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null,
      isBot: false,
    }),
    [myId, profile]
  );

  // ── Practice vs Online Match State ──
  const [practiceBundle, setPracticeBundle] = useState<PracticeMatchBundle>(() =>
    createPracticeWhoAmIMatch({ myProfile })
  );
  const [onlineBundle, setOnlineBundle] = useState<WhoAmIOnlineBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState<boolean>(!isPractice);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Oyuncunun TAMAMEN GİZLİ yerel kart eleme notları (rakibe ASLA gönderilmez!)
  const [notes, setNotes] = useState<PrivateBoardNotes>(() => createInitialBoardNotes());

  // UI Durumları
  const [pendingSelectId, setPendingSelectId] = useState<number | null>(null);
  const [guessMode, setGuessMode] = useState<boolean>(false);
  const [pendingGuessId, setPendingGuessId] = useState<number | null>(null);
  const [peekSecretOpen, setPeekSecretOpen] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<'questions' | 'history'>('questions');
  const [activeCategory, setActiveCategory] = useState<WhoAmIQuestionCategory>('age_general');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => whoamiSound.isMuted());
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [answerFlash, setAnswerFlash] = useState<{ text: string; isYes: boolean } | null>(null);
  const [guessFlash, setGuessFlash] = useState<{ correct: boolean; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const prevHistoryLenRef = useRef<number>(0);
  const prevGuessAtRef = useRef<number>(0);
  const prevCountdownStepRef = useRef<number>(-1);
  const timeoutLockRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // 16:9 Yatay Mobil Ekran Kilidi (Bilardo ile aynı native Capacitor + Web API)
  useEffect(() => {
    void lockLandscapeOrientation();
    return () => {
      void restoreDefaultOrientation();
    };
  }, []);

  // Join-by-code rotası (/games/whoami/join/:roomCode)
  useEffect(() => {
    if (!roomCode || matchId) return;
    let active = true;
    setLoadingOnline(true);
    void joinWhoAmIByCode(roomCode)
      .then((m) => {
        if (active) navigate(`/games/whoami/${m.id}`, { replace: true });
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(formatWhoAmIErrorMessage(err));
          setLoadingOnline(false);
        }
      });
    return () => {
      active = false;
    };
  }, [roomCode, matchId, navigate]);

  const refreshOnline = useCallback(async () => {
    if (!matchId || !user?.id) return;
    try {
      const b = await fetchWhoAmIMatchBundle(matchId, user.id);
      if (!b) {
        setErrorMsg('Ben Kimim? maçı bulunamadı.');
        setLoadingOnline(false);
        return;
      }
      // Rövanş oluşturulduysa her iki oyuncuyu da yeni rastgele kilitli tahtaya geçir!
      if (b.raw.rematch_match_id && b.raw.rematch_match_id !== matchId) {
        navigate(`/games/whoami/${b.raw.rematch_match_id}`, { replace: true });
        return;
      }
      setOnlineBundle(b);
      setLoadingOnline(false);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(formatWhoAmIErrorMessage(err));
      setLoadingOnline(false);
    }
  }, [matchId, user?.id, navigate]);

  // Yeni maç ID'sine geçildiğinde yerel gizli eleme notlarını sıfırla
  useEffect(() => {
    setNotes(createInitialBoardNotes());
    setPendingSelectId(null);
    setGuessMode(false);
    setPendingGuessId(null);
    setSelectedQuestionId(null);
    prevHistoryLenRef.current = 0;
  }, [matchId, practiceBundle.state.matchId]);

  useEffect(() => {
    if (isPractice || !matchId || !user?.id) return;
    let active = true;
    setLoadingOnline(true);
    void refreshOnline();

    const unsub = subscribeToWhoAmIMatch(matchId, {
      onChange: () => {
        if (active) void refreshOnline();
      },
    });
    const hb = window.setInterval(() => {
      void sendWhoAmIHeartbeat(matchId);
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(hb);
      unsub();
    };
  }, [isPractice, matchId, user?.id, refreshOnline]);

  // Birleştirilmiş Oyun Durumu
  const state: WhoAmIMatchState = isPractice
    ? practiceBundle.state
    : onlineBundle?.state ?? practiceBundle.state;

  const board = useMemo(() => getWhoAmIBoard(state.boardId), [state.boardId]);
  const questions = useMemo(() => getQuestionsForBoard(state.boardId), [state.boardId]);
  const categoryQuestions = useMemo(
    () => questions.filter((q) => q.category === activeCategory),
    [questions, activeCategory]
  );

  const amPlayer1 = state.player1.id === myId;
  const mePlayer = amPlayer1 ? state.player1 : state.player2;
  const oppPlayer = amPlayer1 ? state.player2 : state.player1;
  const mySelected = amPlayer1 ? state.p1Selected : state.p2Selected;
  const myGuessesLeft = amPlayer1 ? state.p1GuessesLeft : state.p2GuessesLeft;
  const oppGuessesLeft = amPlayer1 ? state.p2GuessesLeft : state.p1GuessesLeft;
  const isMyTurn = state.phase === 'playing' && state.currentTurnUserId === myId;
  const isMyAskTurn = isMyTurn && state.turnStage === 'ask';
  const needMyAnswer =
    state.phase === 'playing' &&
    state.turnStage === 'answer' &&
    Boolean(state.pendingQuestion) &&
    state.pendingQuestion!.askerId !== myId;

  const myAskedIds = useMemo(() => getAskedQuestionIdsByPlayer(state, myId), [state, myId]);
  const myQuestionHistory = useMemo(
    () => state.history.filter((h) => h.askerId === myId),
    [state.history, myId]
  );

  const mySecretChar = useMemo(() => {
    if (!state.mySecretCharacterId) return null;
    return board.characters[state.mySecretCharacterId - 1] ?? null;
  }, [state.mySecretCharacterId, board.characters]);

  const oppRevealedChar = useMemo(() => {
    const id = amPlayer1 ? state.revealedP2CharacterId : state.revealedP1CharacterId;
    if (!id) return null;
    return board.characters[id - 1] ?? null;
  }, [amPlayer1, state.revealedP1CharacterId, state.revealedP2CharacterId, board.characters]);

  // Cevap geldiğinde kısa "CEVAP: EVET / HAYIR" görsel & ses bildirimi
  useEffect(() => {
    if (state.history.length > prevHistoryLenRef.current) {
      const latest = state.history[state.history.length - 1];
      prevHistoryLenRef.current = state.history.length;
      if (latest && latest.askerId === myId && latest.answer) {
        const isYes = latest.answer === 'yes';
        whoamiSound.playAnswer(isYes);
        setAnswerFlash({ text: isYes ? 'CEVAP: EVET' : 'CEVAP: HAYIR', isYes });
        window.setTimeout(() => setAnswerFlash(null), 3200);
      }
    }
  }, [state.history, myId]);

  // Tahmin sonucu bildirimi
  useEffect(() => {
    const notice = state.lastGuessNotice;
    if (!notice || notice.atMs === prevGuessAtRef.current) return;
    prevGuessAtRef.current = notice.atMs;
    if (notice.correct) {
      whoamiSound.playMatchEnd(notice.guesserId === myId);
      setGuessFlash({
        correct: true,
        text:
          notice.guesserId === myId
            ? 'DOĞRU TAHMİN! Rakibinin karakterini buldun.'
            : `${oppPlayer.displayName} karakterini doğru tahmin etti!`,
      });
    } else {
      whoamiSound.playWrongGuess();
      setGuessFlash({
        correct: false,
        text:
          notice.guesserId === myId
            ? notice.remainingGuesses === 0
              ? 'YANLIŞ TAHMİN — Tahmin hakkı kalmadı!'
              : `YANLIŞ TAHMİN! Kalan Tahmin Hakkı: ${notice.remainingGuesses} / ${WHOAMI_MAX_GUESSES}`
            : `${oppPlayer.displayName} yanlış tahmin yaptı!`,
      });
    }
    window.setTimeout(() => setGuessFlash(null), 3200);
  }, [state.lastGuessNotice, myId, oppPlayer.displayName]);

  // Geri sayım + Tur Süresi + AFK / Bot Otomasyon Döngüsü
  useEffect(() => {
    const iv = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      if (state.phase === 'countdown' && state.countdownEndsAtMs > 0) {
        const left = Math.ceil((state.countdownEndsAtMs - now) / 1000);
        if (left !== prevCountdownStepRef.current && left >= 0 && left <= 3) {
          prevCountdownStepRef.current = left;
          whoamiSound.playCountdownTick(left === 0);
        }
        if (now >= state.countdownEndsAtMs) {
          if (isPractice) {
            setPracticeBundle((cur) => enterPlayingFromCountdown(cur, now));
          } else if (matchId && now - timeoutLockRef.current > 2000) {
            timeoutLockRef.current = now;
            void startWhoAmIPlayingServer(matchId)
              .then(() => refreshOnline())
              .catch(() => {});
          }
        }
      }

      if (state.phase === 'playing' && state.turnDeadlineMs > 0 && now >= state.turnDeadlineMs) {
        if (isPractice) {
          // Pratik modda süre biterse tur otomatik ilerler (AFK koruması)
          setPracticeBundle((cur) => {
            if (cur.state.phase !== 'playing') return cur;
            if (cur.state.turnStage === 'answer' && cur.state.pendingQuestion) {
              const respId =
                cur.state.pendingQuestion.askerId === cur.state.player1.id
                  ? cur.state.player2.id
                  : cur.state.player1.id;
              return submitPracticeAnswer(cur, respId, 'no', now).nextBundle;
            }
            const nextTurn =
              cur.state.currentTurnUserId === cur.state.player1.id
                ? cur.state.player2.id
                : cur.state.player1.id;
            return {
              ...cur,
              state: {
                ...cur.state,
                currentTurnUserId: nextTurn,
                turnNumber: cur.state.turnNumber + 1,
                turnDeadlineMs: now + 30_000,
              },
            };
          });
        } else if (matchId && now - timeoutLockRef.current > 2500) {
          timeoutLockRef.current = now;
          void claimWhoAmITimeoutServer(matchId)
            .then(() => refreshOnline())
            .catch(() => {});
        }
      }
    }, 250);
    return () => window.clearInterval(iv);
  }, [state.phase, state.countdownEndsAtMs, state.turnDeadlineMs, isPractice, matchId, refreshOnline]);

  // Bot Yapay Zekası — Soruyu Cevaplama & Kendi Turunda Soru Sorma / Tahmin Etme
  useEffect(() => {
    if (!isPractice || practiceBundle.state.phase !== 'playing') return;
    const s = practiceBundle.state;

    // 1. İnsan sordu -> Bot 1.1 sn sonra %100 doğru Evet/Hayır cevaplar
    if (s.turnStage === 'answer' && s.pendingQuestion?.askerId === myId) {
      const qId = s.pendingQuestion.questionId;
      const timer = window.setTimeout(() => {
        setPracticeBundle((cur) => {
          if (cur.state.phase !== 'playing' || cur.state.turnStage !== 'answer') return cur;
          const ans = computeBotTruthfulAnswer(cur, qId);
          return submitPracticeAnswer(cur, cur.state.player2.id, ans).nextBundle;
        });
      }, 1100);
      return () => window.clearTimeout(timer);
    }

    // 2. Botun soru sorma sırası -> 1.6 sn sonra en bilgilendirici soruyu sorar veya tahmin yapar
    if (s.turnStage === 'ask' && s.currentTurnUserId === s.player2.id) {
      const timer = window.setTimeout(() => {
        setPracticeBundle((cur) => {
          if (
            cur.state.phase !== 'playing' ||
            cur.state.turnStage !== 'ask' ||
            cur.state.currentTurnUserId !== cur.state.player2.id
          ) {
            return cur;
          }
          const dec = pickBotTurnDecision(cur);
          if (dec.kind === 'guess') {
            return submitPracticeGuess(cur, cur.state.player2.id, dec.characterId).nextBundle;
          }
          whoamiSound.playQuestionSent();
          return submitPracticeQuestion(cur, cur.state.player2.id, dec.questionId).nextBundle;
        });
      }, 1600);
      return () => window.clearTimeout(timer);
    }
  }, [isPractice, practiceBundle, myId]);

  // ── Kullanıcı Aksiyonları ──
  const handleCardTap = useCallback(
    (charId: number) => {
      if (state.phase === 'select_character') {
        if (mySelected) {
          showToast('Karakterin zaten kilitlendi, rakibin bekleniyor...');
          return;
        }
        whoamiSound.playCardFlip(false);
        setPendingSelectId(charId);
        return;
      }

      if (state.phase === 'playing') {
        if (guessMode) {
          whoamiSound.playCardFlip(false);
          setPendingGuessId(charId);
          return;
        }
        // Manuel 3D kart kapatma / tekrar açma (yalnızca kendi tahtanda!)
        setNotes((prev) => {
          const closing = !prev.eliminatedIds.includes(charId);
          whoamiSound.playCardFlip(closing);
          return toggleManualElimination(prev, charId);
        });
      }
    },
    [state.phase, mySelected, guessMode, showToast]
  );

  const handleConfirmSecret = async () => {
    if (!pendingSelectId) return;
    if (isPractice) {
      const res = confirmPracticeSecretCharacter(practiceBundle, pendingSelectId);
      if (!res.accepted) {
        showToast(res.reason || 'Seçim onaylanamadı.');
        return;
      }
      whoamiSound.playSelectLock();
      setPracticeBundle(res.nextBundle);
      setPendingSelectId(null);
      return;
    }
    if (!matchId) return;
    setBusy(true);
    try {
      await selectWhoAmICharacterServer(matchId, pendingSelectId);
      whoamiSound.playSelectLock();
      setPendingSelectId(null);
      await refreshOnline();
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendQuestion = async () => {
    if (!selectedQuestionId || !isMyAskTurn) return;
    if (myAskedIds.has(selectedQuestionId)) {
      showToast('Bu soruyu daha önce sordun.');
      return;
    }
    const qObj = questions.find((q) => q.id === selectedQuestionId);
    if (!qObj) return;

    if (isPractice) {
      const res = submitPracticeQuestion(practiceBundle, myId, qObj.id);
      if (!res.accepted) {
        showToast(res.reason || 'Soru gönderilemedi.');
        return;
      }
      whoamiSound.playQuestionSent();
      setPracticeBundle(res.nextBundle);
      setSelectedQuestionId(null);
      return;
    }
    if (!matchId) return;
    setBusy(true);
    try {
      await askWhoAmIQuestionServer(matchId, qObj.id, qObj.text);
      whoamiSound.playQuestionSent();
      setSelectedQuestionId(null);
      await refreshOnline();
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAnswer = async (ans: 'yes' | 'no') => {
    if (!needMyAnswer) return;
    if (isPractice) {
      const res = submitPracticeAnswer(practiceBundle, myId, ans);
      if (!res.accepted) {
        showToast(res.reason || 'Cevap gönderilemedi.');
        return;
      }
      whoamiSound.playAnswer(ans === 'yes');
      setPracticeBundle(res.nextBundle);
      return;
    }
    if (!matchId) return;
    setBusy(true);
    try {
      await answerWhoAmIQuestionServer(matchId, ans);
      whoamiSound.playAnswer(ans === 'yes');
      await refreshOnline();
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmGuess = async () => {
    if (!pendingGuessId || !isMyAskTurn) return;
    if (isPractice) {
      const res = submitPracticeGuess(practiceBundle, myId, pendingGuessId);
      if (!res.accepted) {
        showToast(res.reason || 'Tahmin yapılamadı.');
        return;
      }
      setPracticeBundle(res.nextBundle);
      setPendingGuessId(null);
      setGuessMode(false);
      return;
    }
    if (!matchId) return;
    setBusy(true);
    try {
      await makeWhoAmIGuessServer(matchId, pendingGuessId);
      setPendingGuessId(null);
      setGuessMode(false);
      await refreshOnline();
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRematch = async () => {
    if (isPractice) {
      // Rövanşta 30 tahtadan tekrar RASTGELE yeni tahta seçilir!
      setPracticeBundle(
        createPracticeWhoAmIMatch({ myProfile, excludeBoardId: state.boardId })
      );
      setNotes(createInitialBoardNotes());
      setGuessMode(false);
      return;
    }
    if (!matchId) return;
    setBusy(true);
    try {
      const next = await requestWhoAmIRematchServer(matchId);
      navigate(`/games/whoami/${next.id}`, { replace: true });
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleNewOpponent = async () => {
    if (isPractice) {
      await handleRematch();
      return;
    }
    setBusy(true);
    try {
      const m = await findQuickWhoAmIMatch();
      navigate(`/games/whoami/${m.id}`, { replace: true });
    } catch (err) {
      showToast(formatWhoAmIErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!isPractice && matchId && state.phase !== 'finished' && state.phase !== 'cancelled') {
      await forfeitWhoAmIMatchServer(matchId).catch(() => {});
    }
    navigate('/games');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      setCopiedCode(true);
      showToast(`Oda kodu kopyalandı: #${state.roomCode}`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Oda Kodu: #${state.roomCode}`);
    }
  };

  const countdownSec =
    state.phase === 'countdown' && state.countdownEndsAtMs > 0
      ? Math.max(0, Math.ceil((state.countdownEndsAtMs - nowMs) / 1000))
      : 0;

  const turnRemainingSec =
    state.phase === 'playing' && state.turnDeadlineMs > 0
      ? Math.max(0, Math.ceil((state.turnDeadlineMs - nowMs) / 1000))
      : 0;

  const pendingSelectChar = pendingSelectId ? board.characters[pendingSelectId - 1] : null;
  const pendingGuessChar = pendingGuessId ? board.characters[pendingGuessId - 1] : null;

  // ── Yükleme / Hata ──
  if (!isPractice && loadingOnline) {
    return (
      <div className="reka-wa-viewport reka-wa-center-view">
        <div className="reka-wa-glass-box">
          <Loader2 size={28} className="reka-spin" color="#a78bfa" />
          <h3>Ben Kimim? 3D Yükleniyor...</h3>
          <p>30 tahtadan kilitli tahta ve gizli eşleşme hazırlanıyor.</p>
        </div>
      </div>
    );
  }

  if (!isPractice && errorMsg && !onlineBundle) {
    return (
      <div className="reka-wa-viewport reka-wa-center-view">
        <div className="reka-wa-glass-box">
          <HelpCircle size={30} color="#fde68a" />
          <h3>Ben Kimim? 3D</h3>
          <p>{errorMsg}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="reka-wa-btn-primary"
              onClick={() => navigate('/games/whoami/practice')}
            >
              3D Bot Maçı Oyna
            </button>
            <button
              type="button"
              className="reka-wa-btn-ghost"
              onClick={() => navigate('/games')}
            >
              Oyun Merkezi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const interactiveMode: 'select' | 'play' | 'guess' =
    state.phase === 'select_character' ? 'select' : guessMode ? 'guess' : 'play';

  return (
    <div className="reka-wa-viewport">
      {/* ═══ ÜST HUD BAR (SOL: SEN · ORTA: KİLİTLİ TAHTA & SIRA & SÜRE · SAĞ: RAKİP) ═══ */}
      <header className="reka-wa-topbar">
        {/* Sol Üst: Kendi Profilin + Tahmin Hakkın */}
        <div className="reka-wa-player-cluster">
          <button
            type="button"
            className="reka-wa-icon-btn"
            onClick={() => void handleLeave()}
            aria-label="Çıkış"
          >
            <ArrowLeft size={16} />
          </button>

          <div className={`reka-wa-player-pill ${isMyTurn ? 'is-active-turn' : ''}`}>
            <RekaAvatar
              src={mePlayer.avatarUrl}
              displayName={mePlayer.displayName}
              username={mePlayer.username}
              size={30}
              disableFrame
              disablePhotoPreview
            />
            <div className="reka-wa-p-meta">
              <strong>{mePlayer.displayName}</strong>
              <span className="reka-wa-guess-dots" title="Tahmin Hakkın">
                Tahmin: {myGuessesLeft}/{WHOAMI_MAX_GUESSES}
              </span>
            </div>
          </div>
        </div>

        {/* Orta Üst: Kilitli Rastgele Tahta Bilgisi + Sıra & Geri Sayım */}
        <div className="reka-wa-center-hud">
          <div className="reka-wa-board-pill" title="Tahta sunucu tarafından rastgele seçildi ve kilitli">
            <Dices size={14} color="#fde68a" />
            <span>
              Tablo {state.boardId} / {WHOAMI_TOTAL_BOARDS} · {board.theme.title}
            </span>
            <Lock size={11} color="#c4b5fd" />
          </div>

          {state.phase === 'playing' && (
            <div className="reka-wa-turn-timer-row">
              <span className={`reka-wa-turn-badge ${isMyTurn ? 'is-me' : 'is-opp'}`}>
                {needMyAnswer
                  ? 'Cevap Ver!'
                  : isMyAskTurn
                    ? 'Sıra Sende'
                    : state.turnStage === 'answer'
                      ? 'Cevap Bekleniyor...'
                      : 'Rakibin Sırası'}
              </span>
              <span className={`reka-wa-hourglass ${turnRemainingSec <= 6 ? 'is-urgent' : ''}`}>
                <Clock size={12} />
                {turnRemainingSec}s
              </span>
            </div>
          )}
        </div>

        {/* Sağ Üst: Rakip Profili + Bilgi / Ses */}
        <div className="reka-wa-player-cluster is-right">
          <div className={`reka-wa-player-pill ${state.phase === 'playing' && !isMyTurn ? 'is-active-turn' : ''}`}>
            <div className="reka-wa-p-meta is-right">
              <strong>{oppPlayer.displayName}</strong>
              <span className="reka-wa-guess-dots">
                Tahmin: {oppGuessesLeft}/{WHOAMI_MAX_GUESSES}
              </span>
            </div>
            <RekaAvatar
              src={oppPlayer.avatarUrl}
              displayName={oppPlayer.displayName}
              username={oppPlayer.username}
              size={30}
              disableFrame
              disablePhotoPreview
            />
          </div>

          <button
            type="button"
            className="reka-wa-icon-btn"
            onClick={() => {
              const next = !sfxMuted;
              setSfxMuted(next);
              whoamiSound.setMuted(next);
            }}
            aria-label={sfxMuted ? 'Sesi Aç' : 'Sesi Kapat'}
          >
            {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            className="reka-wa-icon-btn"
            onClick={() => setRulesOpen(true)}
            aria-label="Kurallar"
          >
            <BookOpen size={15} />
          </button>
        </div>
      </header>

      {/* ═══ TOAST / CEVAP / TAHMİN BİLDİRİMLERİ ═══ */}
      {toast && <div className="reka-wa-toast">{toast}</div>}
      {answerFlash && (
        <div className={`reka-wa-answer-banner ${answerFlash.isYes ? 'is-yes' : 'is-no'}`}>
          {answerFlash.text}
        </div>
      )}
      {guessFlash && (
        <div className={`reka-wa-answer-banner ${guessFlash.correct ? 'is-yes' : 'is-no'}`}>
          {guessFlash.text}
        </div>
      )}

      {/* ═══ ANA 16:9 YATAY ALAN (%68–70 3D TAHTA + %28–30 SORU PANELİ) ═══ */}
      <main className="reka-wa-stage">
        {/* SOL/ORTA: 60 Karakterlik 3D Menteşeli Tahta */}
        <section className="reka-wa-board-col">
          {/* Seçim Aşaması Üst Talimat Şeridi */}
          {state.phase === 'select_character' && (
            <div className="reka-wa-select-banner">
              <strong>KARAKTERİNİ SEÇ — Bu maçın tahtası rastgele seçildi.</strong>
              <span>
                {mySelected
                  ? 'Gizli karakterin kilitlendi! Rakibinin seçimini tamamlaması bekleniyor...'
                  : 'Rakibinin bulmaya çalışacağı karakteri 60 karttan birine dokunarak seç.'}
              </span>
            </div>
          )}

          {guessMode && state.phase === 'playing' && (
            <div className="reka-wa-select-banner is-guess">
              <strong>🎯 TAHMİN MODU — Rakibinin gizli karakterine dokun!</strong>
              <button
                type="button"
                className="reka-wa-mini-cancel"
                onClick={() => {
                  setGuessMode(false);
                  setPendingGuessId(null);
                }}
              >
                Vazgeç
              </button>
            </div>
          )}

          <WhoAmIBoard3D
            characters={board.characters}
            eliminatedIds={notes.eliminatedIds}
            highlightedId={pendingSelectId ?? pendingGuessId ?? null}
            interactiveMode={interactiveMode}
            onCardTap={handleCardTap}
            onSecretCardTap={() => {
              if (mySecretChar) setPeekSecretOpen(true);
            }}
          />

          {/* Alt Kontrol Çubuğu: Tahmin Et · Senin Karakterin · Kapatılan · Son Seçimi Geri Al */}
          <div className="reka-wa-bottom-bar">
            <button
              type="button"
              className={`reka-wa-btn-guess ${guessMode ? 'is-armed' : ''}`}
              disabled={!isMyAskTurn || myGuessesLeft <= 0 || busy}
              onClick={() => {
                setGuessMode((v) => !v);
                setPendingGuessId(null);
              }}
            >
              <Target size={15} />
              <span>
                {guessMode ? 'Tahmini İptal Et' : `Tahmin Et (${myGuessesLeft}/${WHOAMI_MAX_GUESSES})`}
              </span>
            </button>

            <button
              type="button"
              className="reka-wa-secret-peek-btn"
              disabled={!mySecretChar}
              onClick={() => setPeekSecretOpen(true)}
            >
              <Eye size={14} color="#fde68a" />
              <span>
                SENİN KARAKTERİN {mySecretChar ? `(#${mySecretChar.id})` : '(Seçilmedi)'}
              </span>
            </button>

            <span className="reka-wa-elim-counter">
              Kapatılan: {notes.eliminatedIds.length}/{WHOAMI_CHARACTERS_PER_BOARD}
            </span>

            <button
              type="button"
              className="reka-wa-btn-undo"
              disabled={notes.undoStack.length === 0 || state.phase !== 'playing'}
              onClick={() => {
                whoamiSound.playCardFlip(false);
                setNotes((prev) => undoLastElimination(prev));
              }}
            >
              <RotateCcw size={14} />
              <span>Son Seçimi Geri Al</span>
            </button>
          </div>
        </section>

        {/* SAĞ PANEL: 60 Evet/Hayır Soru Sistemi & Özel Soru Geçmişi */}
        <aside className="reka-wa-question-panel">
          <div className="reka-wa-q-tabs">
            <button
              type="button"
              className={`reka-wa-q-tab ${rightTab === 'questions' ? 'is-active' : ''}`}
              onClick={() => setRightTab('questions')}
            >
              <HelpCircle size={13} />
              <span>Sorunu Seç ({questions.length - myAskedIds.size}/60)</span>
            </button>
            <button
              type="button"
              className={`reka-wa-q-tab ${rightTab === 'history' ? 'is-active' : ''}`}
              onClick={() => setRightTab('history')}
            >
              <History size={13} />
              <span>Geçmiş ({myQuestionHistory.length})</span>
            </button>
          </div>

          {rightTab === 'questions' ? (
            <>
              <div className="reka-wa-cat-row">
                {WHOAMI_QUESTION_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`reka-wa-cat-pill ${activeCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>

              <div className="reka-wa-q-list">
                {categoryQuestions.map((q) => {
                  const alreadyAsked = myAskedIds.has(q.id);
                  const isSelected = selectedQuestionId === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`reka-wa-q-item ${isSelected ? 'is-selected' : ''} ${alreadyAsked ? 'is-asked' : ''}`}
                      onClick={() => {
                        if (alreadyAsked) {
                          showToast('Bu soruyu daha önce sordun.');
                          return;
                        }
                        setSelectedQuestionId(q.id);
                      }}
                    >
                      <span className="reka-wa-q-text">{q.text}</span>
                      {alreadyAsked && <Check size={13} color="#4ade80" />}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="reka-wa-send-q-btn"
                disabled={!isMyAskTurn || !selectedQuestionId || busy}
                onClick={() => void handleSendQuestion()}
              >
                <Send size={14} />
                <span>
                  {isMyAskTurn ? 'SORUYU GÖNDER' : 'Sıranı Bekle'}
                </span>
              </button>
            </>
          ) : (
            <div className="reka-wa-history-list">
              {myQuestionHistory.length === 0 ? (
                <div className="reka-wa-history-empty">
                  Henüz soru sormadın. İlk Evet/Hayır sorunu seçip gönder!
                </div>
              ) : (
                myQuestionHistory.map((h, idx) => (
                  <div key={h.id} className="reka-wa-history-row">
                    <span className="reka-wa-h-idx">{idx + 1}.</span>
                    <span className="reka-wa-h-q">{h.questionText}</span>
                    <strong className={`reka-wa-h-ans ${h.answer === 'yes' ? 'is-yes' : 'is-no'}`}>
                      {h.answer === 'yes' ? 'EVET' : 'HAYIR'}
                    </strong>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </main>

      {/* ═══ BEKLEME ODASI OVERLAY (Online 2. Oyuncu Beklenirken) ═══ */}
      {state.phase === 'waiting' && (
        <div className="reka-wa-modal-backdrop">
          <div className="reka-wa-modal-card" style={{ maxWidth: 380, textAlign: 'center' }}>
            <Users size={30} color="#a78bfa" style={{ margin: '0 auto' }} />
            <h3 style={{ margin: 0 }}>Rakip Bekleniyor (1 / 2)</h3>
            <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
              Bu maçın tahtası kilitlendi: <strong>Tablo #{state.boardId} ({board.theme.title})</strong>.
              Oda kodunu arkadaşınla paylaş veya hızlı eşleşmeyi bekle.
            </p>
            <button
              type="button"
              className="reka-wa-code-copy-btn"
              onClick={() => void handleCopyCode()}
            >
              <span>Oda Kodu: #{state.roomCode}</span>
              {copiedCode ? <Check size={14} /> : <Copy size={14} />}
            </button>
            <button
              type="button"
              className="reka-wa-btn-ghost"
              onClick={() => void handleLeave()}
            >
              İptal Et ve Dön
            </button>
          </div>
        </div>
      )}

      {/* ═══ KARAKTER SEÇİMİ ONAY MODALI ═══ */}
      {state.phase === 'select_character' && pendingSelectChar && !mySelected && (
        <div className="reka-wa-modal-backdrop" onClick={() => setPendingSelectId(null)}>
          <div className="reka-wa-confirm-card" onClick={(e) => e.stopPropagation()}>
            <img
              src={getCharacterPortraitDataUrl(pendingSelectChar)}
              alt={pendingSelectChar.name}
              className="reka-wa-confirm-portrait"
            />
            <div className="reka-wa-confirm-body">
              <span className="reka-wa-kicker">GİZLİ KARAKTERİN</span>
              <h3>
                #{pendingSelectChar.id} {pendingSelectChar.name}
              </h3>
              <p>Bu karakteri seçmek istediğine emin misin? Onaylandıktan sonra değiştirilemez.</p>
              <div className="reka-wa-confirm-actions">
                <button
                  type="button"
                  className="reka-wa-btn-ghost"
                  onClick={() => setPendingSelectId(null)}
                >
                  GERİ DÖN
                </button>
                <button
                  type="button"
                  className="reka-wa-btn-primary"
                  disabled={busy}
                  onClick={() => void handleConfirmSecret()}
                >
                  SEÇİMİ ONAYLA
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ İKİ OYUNCU DA HAZIR → 3 - 2 - 1 - BAŞLA ═══ */}
      {state.phase === 'countdown' && (
        <div className="reka-wa-countdown-overlay">
          <div className="reka-wa-countdown-box">
            <Sparkles size={26} color="#fde68a" />
            <p>İki oyuncu da hazır.</p>
            <h1>{countdownSec > 0 ? countdownSec : 'BAŞLA!'}</h1>
            <span>
              İlk sıra: {state.currentTurnUserId === myId ? 'Sen başlıyorsun!' : `${oppPlayer.displayName} başlıyor!`}
            </span>
          </div>
        </div>
      )}

      {/* ═══ RAKİBİN SORUSUNA EVET / HAYIR CEVAP PANELİ ═══ */}
      {needMyAnswer && state.pendingQuestion && (
        <div className="reka-wa-answer-modal-wrap">
          <div className="reka-wa-answer-modal">
            <div className="reka-wa-answer-head">
              <span>{oppPlayer.displayName} soruyor:</span>
              <strong className="reka-wa-ans-timer">{turnRemainingSec}s</strong>
            </div>
            <h2>{state.pendingQuestion.questionText}</h2>
            {mySecretChar && (
              <div className="reka-wa-ans-self-hint">
                <img
                  src={getCharacterPortraitDataUrl(mySecretChar)}
                  alt={mySecretChar.name}
                />
                <span>
                  Senin gizli karakterin: <strong>#{mySecretChar.id} {mySecretChar.name}</strong>
                </span>
              </div>
            )}
            <div className="reka-wa-yesno-row">
              <button
                type="button"
                className="reka-wa-btn-yes"
                disabled={busy}
                onClick={() => void handleAnswer('yes')}
              >
                <Check size={18} />
                <span>EVET</span>
              </button>
              <button
                type="button"
                className="reka-wa-btn-no"
                disabled={busy}
                onClick={() => void handleAnswer('no')}
              >
                <X size={18} />
                <span>HAYIR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAHMİN ONAY MODALI ═══ */}
      {pendingGuessChar && state.phase === 'playing' && (
        <div className="reka-wa-modal-backdrop" onClick={() => setPendingGuessId(null)}>
          <div className="reka-wa-confirm-card" onClick={(e) => e.stopPropagation()}>
            <img
              src={getCharacterPortraitDataUrl(pendingGuessChar)}
              alt={pendingGuessChar.name}
              className="reka-wa-confirm-portrait"
            />
            <div className="reka-wa-confirm-body">
              <span className="reka-wa-kicker">
                TAHMİN HAKKI: {myGuessesLeft} / {WHOAMI_MAX_GUESSES}
              </span>
              <h3>
                #{pendingGuessChar.id} {pendingGuessChar.name}
              </h3>
              <p>
                Rakibinin karakterinin bu olduğundan emin misin?{' '}
                {myGuessesLeft === 1 && 'Dikkat: Bu son tahmin hakkın!'}
              </p>
              <div className="reka-wa-confirm-actions">
                <button
                  type="button"
                  className="reka-wa-btn-ghost"
                  onClick={() => setPendingGuessId(null)}
                >
                  VAZGEÇ
                </button>
                <button
                  type="button"
                  className="reka-wa-btn-primary"
                  disabled={busy}
                  onClick={() => void handleConfirmGuess()}
                >
                  TAHMİNİ ONAYLA
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ SENİN KARAKTERİN GİZLİ KART ÖNİZLEMESİ ═══ */}
      {peekSecretOpen && mySecretChar && (
        <div className="reka-wa-modal-backdrop" onClick={() => setPeekSecretOpen(false)}>
          <div className="reka-wa-confirm-card" onClick={(e) => e.stopPropagation()}>
            <img
              src={getCharacterPortraitDataUrl(mySecretChar)}
              alt={mySecretChar.name}
              className="reka-wa-confirm-portrait"
            />
            <div className="reka-wa-confirm-body">
              <span className="reka-wa-kicker">SENİN KARAKTERİN (RAKİBE GİZLİ)</span>
              <h3>
                #{mySecretChar.id} {mySecretChar.name}
              </h3>
              <p>Rakibin bu karakteri Evet/Hayır sorularıyla bulmaya çalışıyor.</p>
              <button
                type="button"
                className="reka-wa-btn-primary"
                onClick={() => setPeekSecretOpen(false)}
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ MAÇ SONU EKRANI (İKİ GİZLİ KARAKTER + İSTATİSTİKLER + RÖVANŞ) ═══ */}
      {state.phase === 'finished' && (
        <div className="reka-wa-modal-backdrop">
          <div className="reka-wa-end-card">
            <div className="reka-wa-end-header">
              <Trophy
                size={28}
                color={state.winnerId === myId ? '#fde047' : '#94a3b8'}
              />
              <div>
                <h2>
                  {state.winnerId === myId
                    ? 'KAZANDIN!'
                    : state.winReason === 'opponent_out_of_guesses'
                      ? 'TAHMİN HAKLARIN BİTTİ'
                      : 'RAKİBİN KARAKTERİNİ BULDU'}
                </h2>
                <p>
                  {state.winnerId === myId
                    ? state.winReason === 'correct_guess'
                      ? 'DOĞRU TAHMİN! Rakibinin gizli karakterini buldun.'
                      : 'Rakibin tahmin haklarını tüketti!'
                    : `Tablo #${state.boardId} (${board.theme.title}) tamamlandı.`}
                </p>
              </div>
            </div>

            <div className="reka-wa-end-body">
              {/* Yan Yana İki Gizli Karakter */}
              <div className="reka-wa-reveal-pair">
                {mySecretChar && (
                  <div className="reka-wa-reveal-slot">
                    <span>SENİN KARAKTERİN</span>
                    <img
                      src={getCharacterPortraitDataUrl(mySecretChar)}
                      alt={mySecretChar.name}
                    />
                    <strong>
                      Karakter {mySecretChar.id} · {mySecretChar.name}
                    </strong>
                  </div>
                )}
                {oppRevealedChar && (
                  <div className="reka-wa-reveal-slot is-opp">
                    <span>RAKİBİN KARAKTERİ</span>
                    <img
                      src={getCharacterPortraitDataUrl(oppRevealedChar)}
                      alt={oppRevealedChar.name}
                    />
                    <strong>
                      Karakter {oppRevealedChar.id} · {oppRevealedChar.name}
                    </strong>
                  </div>
                )}
              </div>

              {/* Maç İstatistikleri */}
              <div className="reka-wa-end-stats">
                <div className="reka-wa-stat-tile">
                  <span>Sorulan Soru</span>
                  <strong>{myQuestionHistory.length}</strong>
                </div>
                <div className="reka-wa-stat-tile">
                  <span>Kapatılan Karakter</span>
                  <strong>{notes.eliminatedIds.length}</strong>
                </div>
                <div className="reka-wa-stat-tile">
                  <span>Kullanılan Tahmin</span>
                  <strong>
                    {WHOAMI_MAX_GUESSES - myGuessesLeft + (state.winnerId === myId && state.winReason === 'correct_guess' ? 1 : 0)}
                  </strong>
                </div>
                <div className="reka-wa-stat-tile">
                  <span>Maç Süresi</span>
                  <strong>
                    {formatMatchDuration((state.finishedAtMs ?? Date.now()) - state.startedAtMs)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="reka-wa-end-actions">
              <button
                type="button"
                className="reka-wa-btn-primary"
                disabled={busy}
                onClick={() => void handleRematch()}
              >
                <RefreshCw size={15} />
                <span>RÖVANŞ (Yeni Rastgele Tahta)</span>
              </button>
              <button
                type="button"
                className="reka-wa-btn-ghost"
                disabled={busy}
                onClick={() => void handleNewOpponent()}
              >
                YENİ RAKİP
              </button>
              <button
                type="button"
                className="reka-wa-btn-ghost"
                onClick={() => navigate('/games')}
              >
                LOBİYE DÖN
              </button>
            </div>
          </div>
        </div>
      )}

      <WhoAmIRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
