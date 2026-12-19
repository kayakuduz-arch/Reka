import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  Clock,
  Copy,
  Flame,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  SkipForward,
  Smile,
  Sparkles,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { TruthDareRulesModal } from '../games/truthdare/TruthDareRulesModal';
import { TruthDareTable3D } from '../games/truthdare/TruthDareTable3D';
import { validateTruthDareContent } from '../games/truthdare/safetyFilter';
import {
  advanceToNextSpinOrFinish,
  chooseTruthOrDareMode,
  createPracticeTruthDareLobby,
  declineTargetTask,
  handlePhaseTimeout,
  markTargetCompleted,
  reviewTargetCompletion,
  spinTruthDareBottle,
  startTruthDareMatch,
  submitCustomPrompt,
  submitModerationReport,
  useTargetPass,
} from '../games/truthdare/truthDareEngine';
import { truthDareSound } from '../games/truthdare/truthDareSoundEngine';
import {
  DEFAULT_TRUTHDARE_SETTINGS,
  TRUTHDARE_EMOTES,
  TRUTHDARE_MAX_ANSWER_CHARS,
  TRUTHDARE_MAX_PLAYERS,
  TRUTHDARE_MAX_PROMPT_CHARS,
  TRUTHDARE_MIN_PLAYERS,
  TRUTHDARE_REPORT_REASONS,
  type TruthDareEmoteId,
  type TruthDareMatchState,
  type TruthDareMode,
  type TruthDarePlayer,
  type TruthDareReportReason,
  type TruthDareRoomSettings,
} from '../games/truthdare/types';
import {
  advanceTruthDareRoundServer,
  chooseTruthDareModeServer,
  createTruthDareRoom,
  declineTruthDareTaskServer,
  fetchTruthDareRoomBundle,
  formatTruthDareErrorMessage,
  invitePlayerToTruthDareRoom,
  joinTruthDareRoom,
  leaveTruthDareRoomServer,
  markTruthDareDoneServer,
  reviewTruthDareTaskServer,
  sendTruthDareHeartbeat,
  setTruthDareReadyServer,
  spinTruthDareBottleServer,
  startTruthDareGameServer,
  submitTruthDarePromptServer,
  submitTruthDareReportServer,
  subscribeToTruthDareRoom,
  updateTruthDareSettingsServer,
  useTruthDarePassServer,
  type TruthDareRealtimeSub,
  type TruthDareRoomBundle,
} from '../services/truthDareService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import {
  lockLandscapeOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

const PRACTICE_BOT_TRUTHS = [
  'En sevdiğin çocukluk anın hangisi?',
  'Bu masada en çok kiminle tatile çıkmak isterdin?',
  'Bir günlüğüne görünmez olsan ilk ne yapardın?',
  'Son zamanlarda seni en çok güldüren olay neydi?',
];

const PRACTICE_BOT_DARES = [
  '10 saniye boyunca komik bir robot dansı yap!',
  'Masadaki herkesin ismini tersten söylemeye çalış!',
  'En sevdiğin şarkının nakaratını gülerek mırıldan!',
  '3 farklı hayvan sesi taklidi yap!',
];

const PRACTICE_BOT_ANSWERS = [
  'Kesinlikle geçen yaz arkadaşlarla yaptığımız gece yürüyüşüydü!',
  'Hiç düşünmeden tüm masayı alıp deniz kenarına giderdim.',
  'En komik anım okulda yanlış sınıfa girip derse oturmuş olmamdı!',
];

export function TruthDareMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomId && !roomCode;
  const myId = user?.id || 'local-player';
  const myUsername = profile?.username || 'oyuncu';
  const myDisplayName = profile?.display_name || profile?.username || 'Sen';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const initialBotCount = useMemo(() => {
    const raw = Number(searchParams.get('players') || '6');
    if (!Number.isFinite(raw)) return 6;
    return Math.max(TRUTHDARE_MIN_PLAYERS, Math.min(TRUTHDARE_MAX_PLAYERS, Math.floor(raw)));
  }, [searchParams]);

  // ── Core State ──
  const [practiceCount, setPracticeCount] = useState<number>(initialBotCount);
  const [practiceState, setPracticeState] = useState<TruthDareMatchState>(() =>
    createPracticeTruthDareLobby({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      playerCount: initialBotCount,
    })
  );
  const [onlineBundle, setOnlineBundle] = useState<TruthDareRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState<boolean>(!isPractice);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveEmotes, setLiveEmotes] = useState<
    Record<string, { emote: TruthDareEmoteId; at: number }>
  >({});

  // UI & Modals
  const [spinningVisual, setSpinningVisual] = useState<boolean>(false);
  const [promptInput, setPromptInput] = useState<string>('');
  const [promptSafetyError, setPromptSafetyError] = useState<string | null>(null);
  const [answerInput, setAnswerInput] = useState<string>('');
  const [voiceAnswerMock, setVoiceAnswerMock] = useState<boolean>(false);
  const [notDoneConfirmOpen, setNotDoneConfirmOpen] = useState<boolean>(false);
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [reportReason, setReportReason] = useState<TruthDareReportReason>('inappropriate_content');
  const [reportNote, setReportNote] = useState<string>('');
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [scoreboardOpen, setScoreboardOpen] = useState<boolean>(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsDraft, setSettingsDraft] = useState<TruthDareRoomSettings>(DEFAULT_TRUTHDARE_SETTINGS);
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [inviteQuery, setInviteQuery] = useState<string>('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [inviteLoading, setInviteLoading] = useState<boolean>(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => truthDareSound.isMuted());
  const [busy, setBusy] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const realtimeRef = useRef<TruthDareRealtimeSub | null>(null);
  const lastPlayedSpinKeyRef = useRef<string>('');
  const advanceLockRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // 16:9 Yatay Mobil Ekran Kilidi
  useEffect(() => {
    void lockLandscapeOrientation();
    return () => {
      void restoreDefaultOrientation();
    };
  }, []);

  // Join-by-code rotası
  useEffect(() => {
    if (!roomCode || roomId) return;
    let active = true;
    setLoadingOnline(true);
    void joinTruthDareRoom({ roomCode })
      .then((joined) => {
        if (active) navigate(`/games/truthdare/${joined.id}`, { replace: true });
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(formatTruthDareErrorMessage(err));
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
      const b = await fetchTruthDareRoomBundle(roomId);
      if (!b) {
        setErrorMsg('Doğruluk mu Cesaret mi? odası bulunamadı.');
        setLoadingOnline(false);
        return;
      }
      setOnlineBundle(b);
      setLoadingOnline(false);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(formatTruthDareErrorMessage(err));
      setLoadingOnline(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (isPractice || !roomId || !user?.id) return;
    let active = true;
    setLoadingOnline(true);

    void joinTruthDareRoom({ roomId })
      .then(() => {
        if (active) void refreshOnline();
      })
      .catch((joinErr) => {
        if (!active) return;
        const msg = joinErr instanceof Error ? joinErr.message : String(joinErr || '');
        if (
          msg.includes('ROOM_FULL') ||
          msg.includes('ROOM_ALREADY_STARTED') ||
          msg.includes('ROOM_ALREADY_FINISHED') ||
          msg.includes('ROOM_NOT_FOUND')
        ) {
          setErrorMsg(formatTruthDareErrorMessage(joinErr));
          setLoadingOnline(false);
          return;
        }
        void refreshOnline();
      });

    const sub = subscribeToTruthDareRoom(roomId, {
      onChange: () => {
        if (active) void refreshOnline();
      },
      onEmote: (e) => {
        setLiveEmotes((prev) => ({ ...prev, [e.userId]: { emote: e.emote, at: Date.now() } }));
      },
    });
    realtimeRef.current = sub;

    const hb = window.setInterval(() => {
      void sendTruthDareHeartbeat(roomId);
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(hb);
      sub.unsubscribe();
      realtimeRef.current = null;
    };
  }, [isPractice, roomId, user?.id, refreshOnline]);

  // Unified View Model
  const phase = isPractice ? practiceState.phase : onlineBundle?.room.phase ?? 'lobby';
  const roundNumber = isPractice ? practiceState.roundNumber : onlineBundle?.room.round_number ?? 0;
  const settings = isPractice
    ? practiceState.settings
    : onlineBundle?.settings ?? DEFAULT_TRUTHDARE_SETTINGS;
  const activeRoomCode = isPractice
    ? practiceState.roomCode
    : onlineBundle?.room.room_code ?? 'REKA-0000';
  const currentRound = isPractice
    ? practiceState.currentRound
    : onlineBundle?.room.current_round_json ?? null;
  const phaseEndsAtMs = useMemo(() => {
    if (isPractice) return practiceState.phaseEndsAtMs;
    const raw = onlineBundle?.room.phase_deadline_at;
    return raw ? Date.parse(raw) || 0 : 0;
  }, [isPractice, practiceState.phaseEndsAtMs, onlineBundle?.room.phase_deadline_at]);

  const players: TruthDarePlayer[] = useMemo(() => {
    const base = isPractice ? practiceState.players : onlineBundle?.players ?? [];
    return base.map((p) => {
      const em = liveEmotes[p.id];
      return em ? { ...p, activeEmote: em.emote, activeEmoteAt: em.at } : p;
    });
  }, [isPractice, practiceState.players, onlineBundle?.players, liveEmotes]);

  const seatedPlayers = useMemo(() => players.filter((p) => !p.isSpectator), [players]);
  const me = useMemo(() => players.find((p) => p.id === myId) ?? players[0], [players, myId]);
  const isHost = isPractice ? true : onlineBundle?.room.host_id === myId;

  const asker = useMemo(
    () => players.find((p) => p.id === currentRound?.askerId) ?? null,
    [players, currentRound?.askerId]
  );
  const target = useMemo(
    () => players.find((p) => p.id === currentRound?.targetId) ?? null,
    [players, currentRound?.targetId]
  );

  const amAsker = Boolean(currentRound && currentRound.askerId === myId);
  const amTarget = Boolean(currentRound && currentRound.targetId === myId);

  const spinKey = currentRound
    ? `${currentRound.roundNumber}-${currentRound.askerId}-${currentRound.targetId}-${currentRound.bottleSeed}`
    : '';

  // Şişe çevrildiğinde 3D fizik dönüşünü ve cam sürtünme sesini başlat!
  useEffect(() => {
    if (!spinKey || spinKey === lastPlayedSpinKeyRef.current) return;
    lastPlayedSpinKeyRef.current = spinKey;
    setSpinningVisual(true);
    setPromptInput('');
    setPromptSafetyError(null);
    setAnswerInput('');
    setVoiceAnswerMock(false);
    setNotDoneConfirmOpen(false);
    truthDareSound.playBottleSpin(3.25);
  }, [spinKey]);

  const handleSpinVisualDone = useCallback(() => {
    setSpinningVisual(false);
    truthDareSound.playBottleStop();
  }, []);

  // Geri sayım + Otomatik tur ilerleme + Pratik Bot Akışı
  useEffect(() => {
    const iv = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      if (isPractice) {
        setPracticeState((cur) => {
          if (cur.phase === 'round_result' && cur.phaseEndsAtMs > 0 && now >= cur.phaseEndsAtMs) {
            return advanceToNextSpinOrFinish(cur, now);
          }
          if (
            (cur.phase === 'choose_mode' ||
              cur.phase === 'write_prompt' ||
              cur.phase === 'perform' ||
              cur.phase === 'review') &&
            cur.phaseEndsAtMs > 0 &&
            now >= cur.phaseEndsAtMs
          ) {
            return handlePhaseTimeout(cur, now);
          }
          return cur;
        });
      } else if (
        roomId &&
        phase === 'round_result' &&
        phaseEndsAtMs > 0 &&
        now >= phaseEndsAtMs + 400 &&
        now - advanceLockRef.current > 2400
      ) {
        advanceLockRef.current = now;
        void advanceTruthDareRoundServer(roomId, false)
          .then(() => refreshOnline())
          .catch(() => {});
      }
    }, 400);
    return () => window.clearInterval(iv);
  }, [isPractice, roomId, phase, phaseEndsAtMs, refreshOnline]);

  // Pratik Bot Simülasyonu (Bot B veya Bot A olduğunda doğal sosyal parti akışı!)
  useEffect(() => {
    if (!isPractice || spinningVisual) return;
    const cur = practiceState;
    const r = cur.currentRound;
    if (!r) return;

    const askerObj = cur.players.find((p) => p.id === r.askerId);
    const targetObj = cur.players.find((p) => p.id === r.targetId);

    // Bot B -> Doğruluk veya Cesaret seçer
    if (cur.phase === 'choose_mode' && targetObj?.isBot) {
      const t = window.setTimeout(() => {
        const picked: TruthDareMode = Math.random() < 0.5 ? 'truth' : 'dare';
        truthDareSound.playModeSelect(picked);
        setPracticeState((s) => chooseTruthOrDareMode(s, targetObj.id, picked).nextState);
      }, 1400);
      return () => window.clearTimeout(t);
    }

    // Bot A -> Kendi eğlenceli sorusunu/görevini yazar (demo/pratik modunda bot rolü için)
    if (cur.phase === 'write_prompt' && askerObj?.isBot && r.mode) {
      const t = window.setTimeout(() => {
        const pool = r.mode === 'truth' ? PRACTICE_BOT_TRUTHS : PRACTICE_BOT_DARES;
        const text = pool[Math.floor(Math.random() * pool.length)];
        setPracticeState((s) => submitCustomPrompt(s, askerObj.id, text).nextState);
      }, 1700);
      return () => window.clearTimeout(t);
    }

    // Bot B -> Görevi yapar / cevabını verir
    if (cur.phase === 'perform' && targetObj?.isBot && r.mode) {
      const t = window.setTimeout(() => {
        const ans =
          r.mode === 'truth'
            ? PRACTICE_BOT_ANSWERS[Math.floor(Math.random() * PRACTICE_BOT_ANSWERS.length)]
            : undefined;
        setPracticeState((s) => markTargetCompleted(s, targetObj.id, { answerText: ans }).nextState);
      }, 2200);
      return () => window.clearTimeout(t);
    }

    // Bot A -> B'nin yaptığını onaylar
    if (cur.phase === 'review' && askerObj?.isBot) {
      const t = window.setTimeout(() => {
        truthDareSound.playCompleted((targetObj?.streak ?? 0) + 1);
        setPracticeState((s) => reviewTargetCompletion(s, askerObj.id, true).nextState);
      }, 1600);
      return () => window.clearTimeout(t);
    }
  }, [isPractice, practiceState, spinningVisual]);

  // Davet arama
  useEffect(() => {
    if (!inviteOpen || !user?.id) return;
    const q = inviteQuery.trim();
    const timer = window.setTimeout(() => {
      setInviteLoading(true);
      void searchProfiles(q, user.id)
        .then((res) => setInviteResults(res.slice(0, 12)))
        .catch(() => setInviteResults([]))
        .finally(() => setInviteLoading(false));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [inviteOpen, inviteQuery, user?.id]);

  // ── Aksiyonlar ──
  const handleStartMatch = async () => {
    if (seatedPlayers.length < TRUTHDARE_MIN_PLAYERS) {
      showToast(`Oyunu başlatmak için en az ${TRUTHDARE_MIN_PLAYERS} oyuncu gerekli.`);
      return;
    }
    if (isPractice) {
      setPracticeState((s) => startTruthDareMatch(s));
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await startTruthDareGameServer(roomId);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSpinBottle = async () => {
    if (phase !== 'spin' || busy) return;
    if (isPractice) {
      const res = spinTruthDareBottle(practiceState, myId);
      if (res.accepted) setPracticeState(res.nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await spinTruthDareBottleServer(roomId);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleChooseMode = async (mode: TruthDareMode) => {
    if (!amTarget || busy) return;
    truthDareSound.playModeSelect(mode);
    if (isPractice) {
      setPracticeState((s) => chooseTruthOrDareMode(s, myId, mode).nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await chooseTruthDareModeServer(roomId, mode);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPrompt = async () => {
    if (!amAsker || !currentRound?.mode || busy) return;
    const check = validateTruthDareContent(promptInput, currentRound.mode);
    if (!check.allowed) {
      setPromptSafetyError(
        check.message || 'Bu görev güvenlik kurallarına uygun olmadığı için gönderilemedi.'
      );
      return;
    }
    setPromptSafetyError(null);

    if (isPractice) {
      const res = submitCustomPrompt(practiceState, myId, promptInput);
      if (!res.accepted) {
        setPromptSafetyError(res.reason || 'Gönderilemedi.');
        return;
      }
      setPracticeState(res.nextState);
      setPromptInput('');
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await submitTruthDarePromptServer(roomId, promptInput.trim());
      setPromptInput('');
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTargetDone = async () => {
    if (!amTarget || !currentRound?.mode || busy) return;
    if (currentRound.mode === 'truth' && !voiceAnswerMock && answerInput.trim().length === 0) {
      showToast('Lütfen önce cevabını yaz.');
      return;
    }
    if (isPractice) {
      const res = markTargetCompleted(practiceState, myId, {
        answerText: answerInput,
        answerIsVoice: voiceAnswerMock,
      });
      if (res.accepted) setPracticeState(res.nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await markTruthDareDoneServer(roomId, answerInput.trim(), voiceAnswerMock);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUsePass = async (action: 'rewrite' | 'skip') => {
    if (!amTarget || busy) return;
    truthDareSound.playNeutral();
    if (isPractice) {
      const res = useTargetPass(practiceState, myId, action);
      if (!res.accepted) showToast(res.reason || 'Pas kullanılamadı.');
      else setPracticeState(res.nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await useTruthDarePassServer(roomId, action);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineTask = async () => {
    if (!amTarget || busy) return;
    truthDareSound.playNeutral();
    if (isPractice) {
      const res = declineTargetTask(practiceState, myId);
      if (res.accepted) setPracticeState(res.nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await declineTruthDareTaskServer(roomId);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDecision = async (approved: boolean) => {
    if (!amAsker || busy) return;
    setNotDoneConfirmOpen(false);
    if (approved) truthDareSound.playCompleted((target?.streak ?? 0) + 1);
    else truthDareSound.playNeutral();

    if (isPractice) {
      const res = reviewTargetCompletion(practiceState, myId, approved);
      if (res.accepted) setPracticeState(res.nextState);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await reviewTruthDareTaskServer(roomId, approved);
      await refreshOnline();
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    const reportedUid =
      reportTargetId || (amAsker ? currentRound?.targetId : currentRound?.askerId) || null;
    if (!reportedUid) return;

    if (isPractice) {
      const res = submitModerationReport(practiceState, {
        reporterId: myId,
        reportedUserId: reportedUid,
        reason: reportReason,
        note: reportNote,
      });
      if (!res.accepted) {
        showToast(res.reason || 'Rapor gönderilemedi.');
        return;
      }
      setPracticeState(res.nextState);
      setReportModalOpen(false);
      setReportNote('');
      showToast('Bildirimin moderasyon inceleme kuyruğuna iletildi.');
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await submitTruthDareReportServer({
        roomId,
        reportedUserId: reportedUid,
        reason: reportReason,
        note: reportNote,
      });
      setReportModalOpen(false);
      setReportNote('');
      showToast('Bildirimin moderasyon inceleme kuyruğuna iletildi.');
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendEmote = (emote: TruthDareEmoteId) => {
    setEmoteBarOpen(false);
    setLiveEmotes((prev) => ({ ...prev, [myId]: { emote, at: Date.now() } }));
    if (!isPractice) {
      realtimeRef.current?.broadcastEmote({ userId: myId, emote });
    }
  };

  const handleSaveSettings = async () => {
    if (isPractice) {
      setPracticeState((cur) => ({ ...cur, settings: { ...settingsDraft } }));
      setSettingsOpen(false);
      showToast('Oda ayarları güncellendi.');
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await updateTruthDareSettingsServer(roomId, settingsDraft);
      await refreshOnline();
      setSettingsOpen(false);
      showToast('Oda ayarları kaydedildi.');
    } catch (err) {
      showToast(formatTruthDareErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleInviteFriend = async (friend: ProfileSummary) => {
    if (!user?.id) return;
    setInvitedIds((p) => ({ ...p, [friend.id]: true }));
    try {
      let targetRoomId = roomId;
      let targetCode = activeRoomCode;
      let targetMax = settings.maxPlayers;
      let targetCount = seatedPlayers.length;

      if (isPractice || !targetRoomId) {
        const created = await createTruthDareRoom({
          maxPlayers: settings.maxPlayers,
          settings,
          inviteUserIds: [friend.id],
        });
        targetRoomId = created.id;
        targetCode = created.room_code;
        targetMax = created.max_players;
        targetCount = 1;
      } else {
        await invitePlayerToTruthDareRoom(targetRoomId, friend.id).catch(() => {});
      }

      const convId = await createOrGetDirectConversation(friend.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🍾 @${myUsername} seni Doğruluk mu Cesaret mi? 3D masasına (#${targetCode}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'truthdare_invite',
            roomId: targetRoomId,
            roomCode: targetCode,
            hostName: myDisplayName,
            inviterId: user.id,
            inviterUsername: myUsername,
            playerCount: targetCount,
            maxPlayers: targetMax,
          },
        },
      });
      showToast(`${friend.display_name || friend.username} oyuncusuna davet gönderildi!`);
      if (isPractice && targetRoomId) navigate(`/games/truthdare/${targetRoomId}`);
    } catch (err) {
      setInvitedIds((p) => ({ ...p, [friend.id]: false }));
      showToast(formatTruthDareErrorMessage(err));
    }
  };

  const handleLeave = async () => {
    if (!isPractice && roomId) {
      await leaveTruthDareRoomServer(roomId).catch(() => {});
    }
    navigate('/games');
  };

  const remainingSec =
    phaseEndsAtMs > 0 && phase !== 'lobby' && phase !== 'spin' && phase !== 'finished'
      ? Math.max(0, Math.ceil((phaseEndsAtMs - nowMs) / 1000))
      : 0;

  // Maç sonu ödülleri & sıralama
  const sortedLeaderboard = useMemo(
    () => [...seatedPlayers].sort((a, b) => b.score - a.score),
    [seatedPlayers]
  );
  const mostBrave = useMemo(
    () => [...seatedPlayers].sort((a, b) => b.dareCompleted - a.dareCompleted)[0] ?? null,
    [seatedPlayers]
  );
  const mostTruth = useMemo(
    () => [...seatedPlayers].sort((a, b) => b.truthCompleted - a.truthCompleted)[0] ?? null,
    [seatedPlayers]
  );
  const mostPass = useMemo(
    () => [...seatedPlayers].sort((a, b) => b.passesUsed - a.passesUsed)[0] ?? null,
    [seatedPlayers]
  );

  if (!isPractice && loadingOnline) {
    return (
      <div className="reka-td-viewport reka-td-center-view">
        <div className="reka-td-glass-card">
          <Loader2 size={28} className="reka-spin" color="#fde68a" />
          <h3>3D Şişe Masası Hazırlanıyor...</h3>
        </div>
      </div>
    );
  }

  if (!isPractice && errorMsg && !onlineBundle) {
    return (
      <div className="reka-td-viewport reka-td-center-view">
        <div className="reka-td-glass-card">
          <Flame size={30} color="#fb923c" />
          <h3>Doğruluk mu Cesaret mi? 3D</h3>
          <p>{errorMsg}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="reka-td-btn-primary"
              onClick={() => navigate('/games/truthdare/practice?players=6')}
            >
              3D Botlu Masada Oyna
            </button>
            <button
              type="button"
              className="reka-td-btn-ghost"
              onClick={() => navigate('/games')}
            >
              Oyun Merkezi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-td-viewport">
      {/* ═══ FULL-SCREEN 3D MASA & CAM ŞİŞE ═══ */}
      <div className="reka-td-scene-layer">
        <TruthDareTable3D
          players={players}
          phase={phase}
          askerId={currentRound?.askerId ?? null}
          targetId={currentRound?.targetId ?? null}
          spinKey={spinKey}
          bottleExtraTurns={currentRound?.bottleSeed ?? 5}
          onSpinAnimationFinished={handleSpinVisualDone}
        />
      </div>

      {/* ═══ ÜST HUD BAR (SOL: PROFİL · ORTA: TUR & SÜRE · SAĞ: PUAN & KONTROLLER) ═══ */}
      <header className="reka-td-topbar">
        <div className="reka-td-hud-left">
          <button
            type="button"
            className="reka-td-icon-btn"
            onClick={() => void handleLeave()}
            aria-label="Çıkış"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="reka-td-me-pill">
            <RekaAvatar
              src={me?.avatarUrl}
              displayName={me?.displayName || myDisplayName}
              username={me?.username || myUsername}
              size={30}
              disablePhotoPreview
            />
            <div>
              <strong>{me?.displayName || myDisplayName}</strong>
              <span>
                {me?.score ?? 0} Puan · {me?.passesLeft ?? settings.passesPerPlayer} Pas
              </span>
            </div>
          </div>
        </div>

        <div className="reka-td-hud-center">
          <div className="reka-td-turn-pill">
            <strong>
              {phase === 'lobby'
                ? `ODA #${activeRoomCode}`
                : settings.totalRounds > 0
                  ? `TUR ${roundNumber} / ${settings.totalRounds}`
                  : `TUR ${roundNumber}`}
            </strong>
            {remainingSec > 0 && !spinningVisual && (
              <span className="reka-td-timer-chip">
                <Clock size={12} />
                {remainingSec}s
              </span>
            )}
          </div>
        </div>

        <div className="reka-td-hud-right">
          {settings.emotesEnabled && (
            <button
              type="button"
              className={`reka-td-icon-btn ${emoteBarOpen ? 'is-active' : ''}`}
              onClick={() => setEmoteBarOpen((v) => !v)}
              aria-label="Emote"
            >
              <Smile size={16} />
            </button>
          )}
          <button
            type="button"
            className="reka-td-score-pill-btn"
            onClick={() => setScoreboardOpen(true)}
          >
            <Trophy size={13} color="#fde68a" />
            <span>Puanlar ({seatedPlayers.length})</span>
          </button>
          <button
            type="button"
            className="reka-td-icon-btn"
            onClick={() => {
              const next = !sfxMuted;
              setSfxMuted(next);
              truthDareSound.setMuted(next);
            }}
            aria-label="Ses"
          >
            {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            className="reka-td-icon-btn"
            onClick={() => setRulesOpen(true)}
            aria-label="Kurallar"
          >
            <BookOpen size={15} />
          </button>
          {isHost && phase === 'lobby' && (
            <button
              type="button"
              className="reka-td-icon-btn"
              onClick={() => {
                setSettingsDraft({ ...settings });
                setSettingsOpen(true);
              }}
              aria-label="Ayarlar"
            >
              <Settings size={15} />
            </button>
          )}
        </div>
      </header>

      {/* Emote Seçim Çubuğu */}
      {emoteBarOpen && settings.emotesEnabled && (
        <div className="reka-td-emote-bar">
          {TRUTHDARE_EMOTES.map((e) => (
            <button
              key={e.id}
              type="button"
              className="reka-td-emote-btn"
              onClick={() => handleSendEmote(e.id)}
              title={e.label}
            >
              {e.emoji}
            </button>
          ))}
        </div>
      )}

      {toast && <div className="reka-td-toast">{toast}</div>}

      {/* ═══ ALT ORTA ANA İŞLEM PANELİ ═══ */}
      {phase !== 'finished' && (
        <section className="reka-td-bottom-panel">
          {/* 1. LOBİ */}
          {phase === 'lobby' && (
            <div className="reka-td-panel-inner">
              <div className="reka-td-lobby-head">
                <div>
                  <strong>
                    3D Şişe Masası ({seatedPlayers.length}/{settings.maxPlayers} Oyuncu)
                  </strong>
                  <span>
                    {settings.totalRounds === 0 ? 'Sınırsız Tur' : `${settings.totalRounds} Tur`} ·{' '}
                    {settings.passesPerPlayer} Pas Hakkı · Hazır görev yok, her görev oyuncudan!
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="reka-td-mini-btn"
                    onClick={async () => {
                      await navigator.clipboard.writeText(activeRoomCode).catch(() => {});
                      setCopiedCode(true);
                      showToast(`Oda kodu kopyalandı: ${activeRoomCode}`);
                      window.setTimeout(() => setCopiedCode(false), 1600);
                    }}
                  >
                    {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                    <span>{activeRoomCode}</span>
                  </button>
                  <button
                    type="button"
                    className="reka-td-mini-btn is-accent"
                    onClick={() => setInviteOpen(true)}
                  >
                    <UserPlus size={13} />
                    <span>Davet</span>
                  </button>
                </div>
              </div>

              {isPractice && (
                <div className="reka-td-practice-counts">
                  <span>Masa Oyuncu Sayısı:</span>
                  {[3, 4, 6, 8, 12].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`reka-td-count-chip ${practiceCount === cnt ? 'is-selected' : ''}`}
                      onClick={() => {
                        setPracticeCount(cnt);
                        setPracticeState((s) =>
                          createPracticeTruthDareLobby({
                            myId,
                            myUsername,
                            myDisplayName,
                            myAvatarUrl,
                            playerCount: cnt,
                            settings: s.settings,
                          })
                        );
                      }}
                    >
                      {cnt} Kişi
                    </button>
                  ))}
                </div>
              )}

              <div className="reka-td-cta-row">
                {!isHost && (
                  <button
                    type="button"
                    className="reka-td-btn-primary"
                    disabled={busy}
                    onClick={async () => {
                      if (!roomId || !me) return;
                      await setTruthDareReadyServer(roomId, !me.isReady);
                      await refreshOnline();
                    }}
                  >
                    <Check size={16} />
                    <span>{me?.isReady ? 'Hazırım ✓' : 'Hazırım'}</span>
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="reka-td-btn-primary"
                    disabled={busy || seatedPlayers.length < TRUTHDARE_MIN_PLAYERS}
                    onClick={() => void handleStartMatch()}
                  >
                    <Play size={16} />
                    <span>
                      {seatedPlayers.length < TRUTHDARE_MIN_PLAYERS
                        ? `En az ${TRUTHDARE_MIN_PLAYERS} Oyuncu Gerekli`
                        : 'Oyunu Başlat'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. ŞİŞEYİ ÇEVİR */}
          {phase === 'spin' && (
            <div className="reka-td-panel-inner is-centered">
              <strong className="reka-td-big-heading">
                Tur {roundNumber} — Cam Şişeyi Çevir!
              </strong>
              <span className="reka-td-subline">
                Şişenin arkası soruyu soracak kişiyi, ağzı görevi yapacak kişiyi belirler.
              </span>
              <button
                type="button"
                className="reka-td-btn-spin"
                disabled={busy}
                onClick={() => void handleSpinBottle()}
              >
                <Sparkles size={18} />
                <span>ŞİŞEYİ ÇEVİR</span>
              </button>
            </div>
          )}

          {/* Şişe Dönerken */}
          {spinningVisual && phase !== 'spin' && (
            <div className="reka-td-panel-inner is-centered">
              <strong className="reka-td-big-heading">🍾 Şişe dönüyor...</strong>
              <span className="reka-td-subline">Bakalım bu turda kimi seçecek!</span>
            </div>
          )}

          {/* 3. SEÇİM AŞAMASI: DOĞRULUK MU CESARET Mİ? */}
          {!spinningVisual && phase === 'choose_mode' && asker && target && (
            <div className="reka-td-panel-inner is-centered">
              <div className="reka-td-pair-banner">
                <strong>
                  {asker.displayName.toLocaleUpperCase('tr-TR')} →{' '}
                  {target.displayName.toLocaleUpperCase('tr-TR')}
                </strong>
                <span>
                  {asker.displayName}, {target.displayName} oyuncusuna soruyor: Doğruluk mu,
                  Cesaret mi?
                </span>
              </div>

              {amTarget ? (
                <div className="reka-td-mode-row">
                  <button
                    type="button"
                    className="reka-td-mode-card is-truth"
                    disabled={busy}
                    onClick={() => void handleChooseMode('truth')}
                  >
                    <strong>DOĞRULUK</strong>
                    <span>Samimi cevap ver (+1 Puan)</span>
                  </button>
                  <button
                    type="button"
                    className="reka-td-mode-card is-dare"
                    disabled={busy}
                    onClick={() => void handleChooseMode('dare')}
                  >
                    <strong>CESARET</strong>
                    <span>Görevi yerine getir (+2 Puan)</span>
                  </button>
                </div>
              ) : (
                <div className="reka-td-wait-pill">
                  {target.displayName} seçim yapıyor...
                </div>
              )}
            </div>
          )}

          {/* 4. SORU / CESARET GÖREVİ YAZMA (HAZIR GÖREV YOK — TAMAMEN A YAZAR!) */}
          {!spinningVisual && phase === 'write_prompt' && asker && target && currentRound?.mode && (
            <div className="reka-td-panel-inner">
              <div className="reka-td-mode-announced">
                <span className={`reka-td-mode-tag is-${currentRound.mode}`}>
                  {target.displayName},{' '}
                  {currentRound.mode === 'truth' ? 'DOĞRULUK' : 'CESARET'} seçti!
                </span>
              </div>

              {amAsker ? (
                <div className="reka-td-write-box">
                  <label className="reka-td-write-label">
                    {currentRound.mode === 'truth'
                      ? `${target.displayName}'e Sorunu Yaz`
                      : `${target.displayName}'e Cesaret Görevi Yaz`}
                  </label>
                  <div className="reka-td-input-row">
                    <input
                      type="text"
                      value={promptInput}
                      maxLength={TRUTHDARE_MAX_PROMPT_CHARS}
                      onChange={(e) => {
                        setPromptInput(e.target.value);
                        if (promptSafetyError) setPromptSafetyError(null);
                      }}
                      placeholder={
                        currentRound.mode === 'truth' ? 'Sorunu yaz...' : 'Görevini yaz...'
                      }
                    />
                    <button
                      type="button"
                      className="reka-td-btn-primary"
                      style={{ flex: '0 0 auto' }}
                      disabled={busy || promptInput.trim().length < 4}
                      onClick={() => void handleSubmitPrompt()}
                    >
                      <Send size={14} />
                      <span>
                        {currentRound.mode === 'truth' ? 'SORUYU GÖNDER' : 'GÖREVİ GÖNDER'}
                      </span>
                    </button>
                  </div>
                  <div className="reka-td-char-row">
                    <span className="reka-td-safety-err">{promptSafetyError || ''}</span>
                    <span>
                      {promptInput.length} / {TRUTHDARE_MAX_PROMPT_CHARS}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="reka-td-wait-pill">
                  {asker.displayName}, {target.displayName} için özel{' '}
                  {currentRound.mode === 'truth' ? 'doğruluk sorusunu' : 'cesaret görevini'}{' '}
                  yazıyor...
                </div>
              )}
            </div>
          )}

          {/* 5. GÖREVİ GERÇEKLEŞTİRME / CEVAPLAMA */}
          {!spinningVisual && phase === 'perform' && asker && target && currentRound?.mode && (
            <div className="reka-td-panel-inner">
              <div className={`reka-td-prompt-card is-${currentRound.mode}`}>
                <div className="reka-td-prompt-head">
                  <span>
                    {currentRound.mode === 'truth' ? 'DOĞRULUK SORUSU' : 'GÖREVİ YAP · CESARET'}
                  </span>
                  <button
                    type="button"
                    className="reka-td-report-chip"
                    onClick={() => {
                      setReportTargetId(asker.id);
                      setReportModalOpen(true);
                    }}
                    title="Kural İhlali Bildir"
                  >
                    <ShieldAlert size={12} />
                    <span>Bildir</span>
                  </button>
                </div>
                <p>“{currentRound.promptText}”</p>
              </div>

              {amTarget ? (
                <div className="reka-td-perform-controls">
                  {currentRound.mode === 'truth' && (
                    <div className="reka-td-input-row">
                      <input
                        type="text"
                        value={answerInput}
                        maxLength={TRUTHDARE_MAX_ANSWER_CHARS}
                        onChange={(e) => setAnswerInput(e.target.value)}
                        placeholder="Doğruluk cevabını buraya yaz..."
                      />
                      {settings.allowVoiceAnswer && (
                        <button
                          type="button"
                          className={`reka-td-icon-btn ${voiceAnswerMock ? 'is-active' : ''}`}
                          onClick={() => {
                            setVoiceAnswerMock((v) => !v);
                            showToast(
                              !voiceAnswerMock
                                ? 'Sesli cevap hazırlandı (CEVABIM TAMAM ile kilitle).'
                                : 'Metin cevabına dönüldü.'
                            );
                          }}
                          title="Sesli Cevap"
                        >
                          <Mic size={15} />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="reka-td-cta-row">
                    <button
                      type="button"
                      className="reka-td-btn-yes"
                      disabled={busy}
                      onClick={() => void handleTargetDone()}
                    >
                      <Check size={15} />
                      <span>
                        {currentRound.mode === 'truth' ? 'CEVABIM TAMAM' : 'YAPTIM'}
                      </span>
                    </button>

                    {(me?.passesLeft ?? 0) > 0 && (
                      <button
                        type="button"
                        className="reka-td-btn-ghost"
                        disabled={busy}
                        onClick={() => void handleUsePass('skip')}
                      >
                        <SkipForward size={14} />
                        <span>PAS ({me?.passesLeft ?? 0})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="reka-td-btn-decline"
                      disabled={busy}
                      onClick={() => void handleDeclineTask()}
                    >
                      <X size={14} />
                      <span>GÖREVİ REDDET</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="reka-td-wait-pill">
                  {target.displayName}{' '}
                  {currentRound.mode === 'truth' ? 'cevabını yazıyor...' : 'görevi gerçekleştiriyor...'}
                </div>
              )}
            </div>
          )}

          {/* 6. GÖREV ONAYI (YALNIZCA GÖREVİ VEREN A ONAYLAR!) */}
          {!spinningVisual && phase === 'review' && asker && target && currentRound?.mode && (
            <div className="reka-td-panel-inner">
              <div className="reka-td-review-box">
                <strong>
                  {currentRound.mode === 'truth'
                    ? `${target.displayName} cevabını verdi.`
                    : `${target.displayName} görevi yaptığını belirtti.`}
                </strong>
                {currentRound.mode === 'truth' && currentRound.answerText && (
                  <p className="reka-td-answer-quote">“{currentRound.answerText}”</p>
                )}
              </div>

              {amAsker ? (
                <div className="reka-td-cta-row">
                  <button
                    type="button"
                    className="reka-td-btn-yes"
                    disabled={busy}
                    onClick={() => void handleReviewDecision(true)}
                  >
                    <Check size={16} />
                    <span>
                      {currentRound.mode === 'truth' ? 'DOĞRU / KABUL EDİYORUM' : '✓ YAPTI'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="reka-td-btn-decline"
                    disabled={busy}
                    onClick={() => setNotDoneConfirmOpen(true)}
                  >
                    <X size={16} />
                    <span>
                      {currentRound.mode === 'truth' ? 'KABUL ETMİYORUM' : '✕ YAPMADI'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="reka-td-wait-pill">
                  {asker.displayName} son onayı veriyor...
                </div>
              )}
            </div>
          )}

          {/* 7. TUR SONUCU & CESUR SERİ KUTLAMASI */}
          {phase === 'round_result' && currentRound && (
            <div className="reka-td-panel-inner is-centered">
              <strong className="reka-td-big-heading">
                {currentRound.outcomeNote || 'Tur tamamlandı.'}
              </strong>
              {currentRound.pointsAwarded > 0 && target && (
                <span className="reka-td-points-earned">
                  +{currentRound.pointsAwarded} Puan ({target.displayName})
                </span>
              )}
              {currentRound.streakAchieved >= 3 && (
                <div className="reka-td-streak-pill">
                  🔥 CESUR SERİ ×{currentRound.streakAchieved}
                </div>
              )}
              {(isPractice || isHost) && (
                <button
                  type="button"
                  className="reka-td-mini-btn is-accent"
                  onClick={() => {
                    if (isPractice) setPracticeState((s) => advanceToNextSpinOrFinish(s));
                    else if (roomId) void advanceTruthDareRoundServer(roomId, false).then(refreshOnline);
                  }}
                >
                  Sonraki Tur →
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ═══ YAPMADI 2. ONAY EKRANI (NORMAL TAMAMLANMADI vs AYRI RAPOR) ═══ */}
      {notDoneConfirmOpen && target && (
        <div className="reka-td-modal-backdrop" onClick={() => setNotDoneConfirmOpen(false)}>
          <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-td-modal-head">
              <h3>Görevin tamamlanmadığını mı düşünüyorsun?</h3>
              <button
                type="button"
                className="reka-td-icon-btn"
                onClick={() => setNotDoneConfirmOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="reka-td-modal-desc">
              <strong>Sadece Tamamlanmadı</strong> seçeneği yalnızca bu turun puanına etki eder;
              oyuncunun hesabına ceza veya moderasyon bildirimi oluşturmaz.
            </p>
            <div className="reka-td-stack-btns">
              <button
                type="button"
                className="reka-td-btn-primary"
                onClick={() => void handleReviewDecision(false)}
              >
                SADECE TAMAMLANMADI
              </button>
              <button
                type="button"
                className="reka-td-btn-warn"
                onClick={() => {
                  setNotDoneConfirmOpen(false);
                  setReportTargetId(target.id);
                  setReportModalOpen(true);
                }}
              >
                <AlertTriangle size={15} />
                <span>KURAL İHLALİ / ŞÜPHELİ DURUM BİLDİR</span>
              </button>
              <button
                type="button"
                className="reka-td-btn-ghost"
                onClick={() => setNotDoneConfirmOpen(false)}
              >
                GERİ DÖN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ AYRI MODERASYON RAPOR MODALI (OTOMATİK CEZA YOK -> İNCELEME KUYRUĞU) ═══ */}
      {reportModalOpen && (
        <div className="reka-td-modal-backdrop" onClick={() => setReportModalOpen(false)}>
          <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-td-modal-head">
              <h3>Kural İhlali Bildirimi</h3>
              <button
                type="button"
                className="reka-td-icon-btn"
                onClick={() => setReportModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="reka-td-modal-desc">
              Bildirimin moderasyon inceleme kuyruğuna gönderilir; tek bildirimle otomatik hesap
              cezası uygulanmaz.
            </p>

            <label className="reka-td-field">
              <span>Sebep</span>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as TruthDareReportReason)}
              >
                {TRUTHDARE_REPORT_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="reka-td-field">
              <span>Kısa Açıklama (İsteğe Bağlı)</span>
              <input
                type="text"
                maxLength={200}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="İnceleme için kısa not..."
              />
            </label>

            <div className="reka-td-cta-row">
              <button
                type="button"
                className="reka-td-btn-ghost"
                onClick={() => setReportModalOpen(false)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="reka-td-btn-warn"
                disabled={busy}
                onClick={() => void handleSubmitReport()}
              >
                Moderasyona Gönder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ MAÇ SONU PANELİ (3D MASA ARKADA GÖRÜNMEYE DEVAM EDER!) ═══ */}
      {phase === 'finished' && (
        <div className="reka-td-modal-backdrop is-translucent">
          <div className="reka-td-end-card">
            <div className="reka-td-end-head">
              <Trophy size={26} color="#fde68a" />
              <h2>OYUN BİTTİ</h2>
            </div>

            <div className="reka-td-end-grid">
              <div className="reka-td-rank-list">
                {sortedLeaderboard.map((p, idx) => (
                  <div key={p.id} className={`reka-td-rank-row ${idx === 0 ? 'is-first' : ''}`}>
                    <span className="reka-td-rank-num">{idx + 1}.</span>
                    <RekaAvatar
                      src={p.avatarUrl}
                      displayName={p.displayName}
                      username={p.username}
                      size={28}
                      disablePhotoPreview
                    />
                    <strong>{p.displayName}</strong>
                    <span className="reka-td-rank-score">{p.score} puan</span>
                  </div>
                ))}
              </div>

              <div className="reka-td-awards-col">
                <div className="reka-td-award-box">
                  <Award size={15} color="#fb923c" />
                  <div>
                    <span>EN CESUR</span>
                    <strong>
                      {mostBrave ? `${mostBrave.displayName} (${mostBrave.dareCompleted} Cesaret)` : '-'}
                    </strong>
                  </div>
                </div>
                <div className="reka-td-award-box">
                  <Sparkles size={15} color="#93c5fd" />
                  <div>
                    <span>EN ÇOK DOĞRULUK</span>
                    <strong>
                      {mostTruth ? `${mostTruth.displayName} (${mostTruth.truthCompleted} Doğruluk)` : '-'}
                    </strong>
                  </div>
                </div>
                <div className="reka-td-award-box">
                  <SkipForward size={15} color="#c4b5fd" />
                  <div>
                    <span>EN ÇOK PAS</span>
                    <strong>
                      {mostPass ? `${mostPass.displayName} (${mostPass.passesUsed} Pas)` : '-'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="reka-td-cta-row">
              <button
                type="button"
                className="reka-td-btn-primary"
                onClick={async () => {
                  if (isPractice) {
                    setPracticeState(
                      createPracticeTruthDareLobby({
                        myId,
                        myUsername,
                        myDisplayName,
                        myAvatarUrl,
                        playerCount: practiceCount,
                        settings,
                      })
                    );
                  } else {
                    const created = await createTruthDareRoom({
                      maxPlayers: settings.maxPlayers,
                      settings,
                    });
                    navigate(`/games/truthdare/${created.id}`);
                  }
                }}
              >
                <RefreshCw size={15} />
                <span>Tekrar Oyna</span>
              </button>
              <button
                type="button"
                className="reka-td-btn-ghost"
                onClick={() => navigate('/games')}
              >
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ PUAN DURUMU MODALI ═══ */}
      {scoreboardOpen && (
        <div className="reka-td-modal-backdrop" onClick={() => setScoreboardOpen(false)}>
          <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-td-modal-head">
              <h3>Puan Durumu</h3>
              <button
                type="button"
                className="reka-td-icon-btn"
                onClick={() => setScoreboardOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="reka-td-rank-list">
              {sortedLeaderboard.map((p, idx) => (
                <div key={p.id} className="reka-td-rank-row">
                  <span className="reka-td-rank-num">{idx + 1}.</span>
                  <RekaAvatar
                    src={p.avatarUrl}
                    displayName={p.displayName}
                    username={p.username}
                    size={28}
                    disablePhotoPreview
                  />
                  <strong>
                    {p.displayName} {p.isHost ? '👑' : ''}
                  </strong>
                  <span className="reka-td-rank-score">
                    {p.score}p · {p.passesLeft} pas
                  </span>
                </div>
              ))}
            </div>
            {isHost && phase !== 'lobby' && phase !== 'finished' && settings.totalRounds === 0 && (
              <button
                type="button"
                className="reka-td-btn-ghost"
                onClick={() => {
                  setScoreboardOpen(false);
                  if (isPractice) setPracticeState((s) => ({ ...s, phase: 'finished', finishedAtMs: Date.now() }));
                  else if (roomId) void advanceTruthDareRoundServer(roomId, true).then(refreshOnline);
                }}
              >
                Oyunu Bitir ve Sonuçları Göster
              </button>
            )}
          </div>
        </div>
      )}

      {/* ═══ ODA AYARLARI MODALI ═══ */}
      {settingsOpen && (
        <div className="reka-td-modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-td-modal-head">
              <h3>Oda Ayarları</h3>
              <button
                type="button"
                className="reka-td-icon-btn"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="reka-td-settings-list">
              <label className="reka-td-setting-row">
                <span>Oyuncu Sayısı ({settingsDraft.maxPlayers})</span>
                <input
                  type="range"
                  min={3}
                  max={12}
                  value={settingsDraft.maxPlayers}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, maxPlayers: Number(e.target.value) }))
                  }
                />
              </label>

              <label className="reka-td-setting-row">
                <span>Tur Sayısı</span>
                <select
                  value={settingsDraft.totalRounds}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, totalRounds: Number(e.target.value) }))
                  }
                >
                  <option value={10}>10 Tur</option>
                  <option value={15}>15 Tur</option>
                  <option value={20}>20 Tur</option>
                  <option value={0}>Sınırsız</option>
                </select>
              </label>

              <label className="reka-td-setting-row">
                <span>Pas Hakkı</span>
                <select
                  value={settingsDraft.passesPerPlayer}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, passesPerPlayer: Number(e.target.value) }))
                  }
                >
                  <option value={1}>1 Pas</option>
                  <option value={2}>2 Pas</option>
                  <option value={3}>3 Pas</option>
                </select>
              </label>

              <label className="reka-td-setting-row">
                <span>Cesaret Süresi</span>
                <select
                  value={settingsDraft.dareSeconds}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, dareSeconds: Number(e.target.value) }))
                  }
                >
                  <option value={30}>30 sn</option>
                  <option value={60}>60 sn</option>
                  <option value={120}>120 sn</option>
                </select>
              </label>

              <label className="reka-td-setting-row">
                <span>Puan Sistemi</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.scoringEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, scoringEnabled: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-td-setting-row">
                <span>Emote Açık</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.emotesEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, emotesEnabled: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-td-setting-row">
                <span>Sesli Cevap İzni (Doğruluk)</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.allowVoiceAnswer}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, allowVoiceAnswer: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-td-setting-row">
                <span>İzleyici Modu</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.allowSpectators}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, allowSpectators: e.target.checked }))
                  }
                />
              </label>

              <button
                type="button"
                className="reka-td-btn-primary"
                disabled={busy}
                onClick={() => void handleSaveSettings()}
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ ARKADAŞ DAVET MODALI ═══ */}
      {inviteOpen && (
        <div className="reka-td-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="reka-td-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-td-modal-head">
              <h3>Masaya Arkadaş Davet Et</h3>
              <button
                type="button"
                className="reka-td-icon-btn"
                onClick={() => setInviteOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              className="reka-td-search-input"
              placeholder="Reka kullanıcı adı ara..."
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
            />
            <div className="reka-td-rank-list">
              {inviteLoading ? (
                <div style={{ textAlign: 'center', padding: 14, color: '#94a3b8' }}>Aranıyor...</div>
              ) : inviteResults.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 14, color: '#94a3b8', fontSize: 12 }}>
                  Davet etmek istediğin arkadaşını ara.
                </div>
              ) : (
                inviteResults.map((p) => (
                  <div key={p.id} className="reka-td-rank-row">
                    <RekaAvatar
                      src={resolveAvatarUrl(p)}
                      displayName={p.display_name}
                      username={p.username}
                      size={30}
                      disablePhotoPreview
                    />
                    <strong style={{ flex: 1 }}>{p.display_name || p.username}</strong>
                    <button
                      type="button"
                      className="reka-td-mini-btn is-accent"
                      disabled={Boolean(invitedIds[p.id])}
                      onClick={() => void handleInviteFriend(p)}
                    >
                      {invitedIds[p.id] ? 'Gönderildi ✓' : 'Davet Et'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <TruthDareRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
