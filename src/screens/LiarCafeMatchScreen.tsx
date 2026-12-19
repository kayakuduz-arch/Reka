import {
  AlertTriangle,
  ArrowLeft,
  Bomb,
  BookOpen,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Scissors,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Smile,
  Sparkles,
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
import { LiarCafeRulesModal } from '../games/liarcafe/LiarCafeRulesModal';
import { LiarCafeScene3D } from '../games/liarcafe/LiarCafeScene3D';
import {
  advancePracticeAfterBomb,
  advancePracticeAfterReveal,
  applyPracticeTurnTimeout,
  challengePracticePlay,
  createPracticeLiarCafeMatch,
  cutPracticeBombWire,
  decideBotAction,
  getBombRiskFraction,
  pickBotBombWire,
  playPracticeCards,
  type PracticeMatchState,
} from '../games/liarcafe/liarCafeEngine';
import { liarCafeSound } from '../games/liarcafe/liarCafeSoundEngine';
import { getCardFaceDataUrl } from '../games/liarcafe/liarCafeTextures';
import {
  BOMB_WIRE_META,
  LIAR_CAFE_DEFAULT_PLAYERS,
  LIAR_CAFE_EMOTES,
  LIAR_CAFE_MAX_PLAYERS,
  LIAR_CAFE_MIN_PLAYERS,
  LIAR_CAFE_QUICK_CHAT,
  LIAR_CARD_META,
  type LiarCafeAvatarAnimState,
  type LiarCafeCardFlightEvent,
  type LiarCafeChatMessage,
  type LiarCafeEmoteId,
  type LiarCafeGraphicsQuality,
  type LiarCafePhase,
  type LiarCafeScenePlayer,
  type LiarCafeWireCutEvent,
  type LiarCard,
  type LiarCardType,
} from '../games/liarcafe/types';
import { VampireProximityVoiceEngine } from '../games/vampire/vampireVoiceEngine';
import {
  advanceLiarCafeAfterBombServer,
  advanceLiarCafeAfterRevealServer,
  challengeLiarCafeServer,
  claimLiarCafeTimeoutServer,
  cutLiarCafeWireServer,
  fetchLiarCafeRoomBundle,
  formatLiarCafeErrorMessage,
  inviteLiarCafePlayer,
  joinLiarCafeRoom,
  leaveLiarCafeRoomServer,
  playLiarCafeCardsServer,
  restartLiarCafeMatch,
  sendLiarCafeHeartbeat,
  setLiarCafeReady,
  startLiarCafeGame,
  subscribeToLiarCafeRoom,
  type LiarCafeRoomBundle,
  type LiarCafeRoomSubscription,
} from '../services/liarCafeService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import {
  lockLandscapeOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

function detectDefaultGraphicsQuality(): LiarCafeGraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  const cores = navigator.hardwareConcurrency || 4;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && cores <= 4) return 'medium';
  return 'high';
}

const EMOTE_BY_ID = new Map(LIAR_CAFE_EMOTES.map((e) => [e.id, e]));

export function LiarCafeMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomId && !roomCode;
  const myId = user?.id || 'local-player';
  const myUsername = profile?.username || 'oyuncu';
  const myDisplayName = profile?.display_name || profile?.username || 'Sen';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const initialPracticeCount = useMemo(() => {
    const raw = Number(searchParams.get('players') || String(LIAR_CAFE_DEFAULT_PLAYERS));
    if (!Number.isFinite(raw)) return LIAR_CAFE_DEFAULT_PLAYERS;
    return Math.max(LIAR_CAFE_MIN_PLAYERS, Math.min(LIAR_CAFE_MAX_PLAYERS, Math.floor(raw)));
  }, [searchParams]);

  // ── Oyun Durumu (Online veya Pratik Bot Modu) ──
  const [practiceCount, setPracticeCount] = useState<number>(initialPracticeCount);
  const [practiceState, setPracticeState] = useState<PracticeMatchState>(() =>
    createPracticeLiarCafeMatch({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      playerCount: initialPracticeCount,
    })
  );
  const [onlineBundle, setOnlineBundle] = useState<LiarCafeRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState<boolean>(!isPractice);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connected, setConnected] = useState<boolean>(true);
  const [pingMs, setPingMs] = useState<number>(38);

  // ── Kart Seçimi & 3D Olay Tetikleyicileri ──
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [cardFlight, setCardFlight] = useState<LiarCafeCardFlightEvent | null>(null);
  const [wireCutEvent, setWireCutEvent] = useState<LiarCafeWireCutEvent | null>(null);
  const [playerAnims, setPlayerAnims] = useState<
    Record<string, { state: LiarCafeAvatarAnimState; until: number }>
  >({});
  const [liveEmotes, setLiveEmotes] = useState<
    Record<string, { emoji: string; until: number }>
  >({});
  const [speechBubbles, setSpeechBubbles] = useState<
    Record<string, { text: string; until: number }>
  >({});
  const [voiceStates, setVoiceStates] = useState<
    Record<string, { micActive: boolean; speaking: boolean }>
  >({});
  const [micActive, setMicActive] = useState<boolean>(false);

  // ── Arayüz Panelleri ──
  const [graphicsQuality, setGraphicsQuality] = useState<LiarCafeGraphicsQuality>(() =>
    detectDefaultGraphicsQuality()
  );
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => liarCafeSound.isMuted());
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [emoteOpen, setEmoteOpen] = useState<boolean>(false);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<LiarCafeChatMessage[]>([
    {
      id: 'welcome-sys',
      senderId: 'system',
      senderName: 'Kahvehane',
      text: 'Yalancı Kahvehane masasına hoş geldin! Blöfleri yakala, bombadan sağ çık.',
      sentAt: Date.now(),
      isSystem: true,
    },
  ]);
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [inviteQuery, setInviteQuery] = useState<string>('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [inviteSearching, setInviteSearching] = useState<boolean>(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const subRef = useRef<LiarCafeRoomSubscription | null>(null);
  const voiceEngineRef = useRef<VampireProximityVoiceEngine | null>(null);
  const lastEventSeqRef = useRef<number>(0);
  const lastBombResultAtRef = useRef<number>(0);
  const lastPhaseRef = useRef<LiarCafePhase>('lobby');
  const lastRoundRef = useRef<number>(0);
  const advanceLockRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Mobil yatay ekran kilidi (masa & tüm oyuncular geniş açı görünsün!)
  useEffect(() => {
    void lockLandscapeOrientation();
    return () => {
      void restoreDefaultOrientation();
    };
  }, []);

  // Süre sayacı ve geçici animasyon / balon temizleyici
  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(iv);
  }, []);

  const triggerPlayerAnim = useCallback(
    (pid: string, animState: LiarCafeAvatarAnimState, durationMs = 2200) => {
      setPlayerAnims((prev) => ({
        ...prev,
        [pid]: { state: animState, until: Date.now() + durationMs },
      }));
    },
    []
  );

  const pushSpeechBubble = useCallback((pid: string, text: string, durationMs = 3400) => {
    setSpeechBubbles((prev) => ({
      ...prev,
      [pid]: { text, until: Date.now() + durationMs },
    }));
  }, []);

  // ── Oda Koduyla Katılım Rotası (/games/liarcafe/join/:roomCode) ──
  useEffect(() => {
    if (!roomCode || roomId) return;
    let active = true;
    setLoadingOnline(true);
    void joinLiarCafeRoom({ roomCode })
      .then((joined) => {
        if (active) navigate(`/games/liarcafe/${joined.id}`, { replace: true });
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(formatLiarCafeErrorMessage(err));
          setLoadingOnline(false);
        }
      });
    return () => {
      active = false;
    };
  }, [roomCode, roomId, navigate]);

  const refreshOnline = useCallback(async () => {
    if (!roomId || !user?.id) return;
    try {
      const b = await fetchLiarCafeRoomBundle(roomId, user.id);
      if (!b) {
        setErrorMsg('Yalancı Kahvehane odası bulunamadı.');
        setLoadingOnline(false);
        return;
      }
      setOnlineBundle(b);
      setLoadingOnline(false);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(formatLiarCafeErrorMessage(err));
      setLoadingOnline(false);
    }
  }, [roomId, user?.id]);

  // ── Online Realtime Aboneliği, WebRTC Mikrofon & Yeniden Bağlanma ──
  useEffect(() => {
    if (isPractice || !roomId || !user?.id) return;
    let active = true;
    setLoadingOnline(true);

    const voice = new VampireProximityVoiceEngine();
    voiceEngineRef.current = voice;

    void joinLiarCafeRoom({ roomId })
      .catch(() => {})
      .finally(() => {
        if (active) void refreshOnline();
      });

    const sub = subscribeToLiarCafeRoom(roomId, user.id, {
      onRoomUpdated: (updatedRoom) => {
        if (!active) return;
        setOnlineBundle((prev) => (prev ? { ...prev, room: updatedRoom } : prev));
        // Yeni tur başladıysa ya da bomba çözüldüyse oyuncu el ve kart sayılarını tazele
        void refreshOnline();
      },
      onPlayersChanged: () => {
        if (active) void refreshOnline();
      },
      onMyHandUpdated: (hand) => {
        if (!active) return;
        setOnlineBundle((prev) => (prev ? { ...prev, myHand: hand.cards } : prev));
      },
      onEventInserted: (ev) => {
        if (!active || ev.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = ev.seq;

        if (ev.event_type === 'cards_played') {
          const actorId = String(ev.payload.actor_id || ev.actor_id || '');
          const count = Number(ev.payload.count || 1);
          const claimedType = (ev.payload.claimed_type as LiarCardType) || 'sun';
          setCardFlight({
            key: `ev-${ev.seq}`,
            actorId,
            count,
            claimedType,
          });
          triggerPlayerAnim(actorId, 'play_card', 1400);
          liarCafeSound.playCardsPlaced(count);
        } else if (ev.event_type === 'challenge_reveal') {
          const accusedId = String(ev.payload.accused_id || '');
          const outcome = String(ev.payload.outcome || '');
          const cardsArr = Array.isArray(ev.payload.cards) ? ev.payload.cards : [];
          liarCafeSound.playChallengeAlert();
          window.setTimeout(() => {
            liarCafeSound.playCardsReveal(outcome === 'bluff_caught', cardsArr.length);
          }, 340);
          if (accusedId) {
            triggerPlayerAnim(accusedId, outcome === 'bluff_caught' ? 'shock' : 'laugh', 2600);
          }
        } else if (ev.event_type === 'bomb_exploded' || ev.event_type === 'bomb_survived') {
          const uid = String(ev.payload.user_id || ev.actor_id || '');
          const wireIdx = Number(ev.payload.wire_index ?? 0) as 0 | 1 | 2;
          const exploded = Boolean(ev.payload.exploded);
          setWireCutEvent({
            key: `ev-wire-${ev.seq}`,
            userId: uid,
            wireIndex: wireIdx,
            exploded,
          });
          liarCafeSound.playWireSnip();
          if (exploded) {
            liarCafeSound.playBombExplosion();
            triggerPlayerAnim(uid, 'shock', 2200);
          } else {
            liarCafeSound.playBombSurvived();
            triggerPlayerAnim(uid, 'laugh', 2200);
          }
        }
      },
      onConnectionStatus: (isConn) => {
        if (!active) return;
        setConnected(isConn);
        if (isConn) void refreshOnline();
      },
      onChat: (msg) => {
        if (!active) return;
        setChatMessages((prev) => [...prev.slice(-39), msg]);
        pushSpeechBubble(msg.senderId, msg.text);
        triggerPlayerAnim(msg.senderId, 'speak', 2200);
        liarCafeSound.playReactionPop();
      },
      onEmote: (ev) => {
        if (!active) return;
        const meta = EMOTE_BY_ID.get(ev.emoteId);
        if (!meta) return;
        setLiveEmotes((prev) => ({
          ...prev,
          [ev.senderId]: { emoji: meta.emoji, until: Date.now() + 2800 },
        }));
        triggerPlayerAnim(ev.senderId, meta.animState, 2400);
        liarCafeSound.playReactionPop();
      },
      onVoiceState: (ev) => {
        if (!active) return;
        setVoiceStates((prev) => ({
          ...prev,
          [ev.senderId]: { micActive: ev.micActive, speaking: ev.speaking },
        }));
      },
      onVoiceSignal: (sig) => {
        void voice.handleIncomingSignal(sig);
      },
    });
    subRef.current = sub;

    voice.configure({
      localId: user.id,
      onSignalOut: (sig) => sub.sendVoiceSignal(sig),
      onSpeakingChange: (speaking) => {
        setVoiceStates((prev) => ({
          ...prev,
          [user.id]: { micActive: voice.isMicActive(), speaking },
        }));
        sub.sendVoiceState({
          senderId: user.id,
          micActive: voice.isMicActive(),
          speaking,
        });
      },
    });

    const hbTimer = window.setInterval(() => {
      void sendLiarCafeHeartbeat(roomId)
        .then((ms) => {
          if (active) setPingMs(ms);
        })
        .catch(() => {});
    }, 10000);

    const onOnlineAgain = () => {
      if (active) void refreshOnline();
    };
    window.addEventListener('online', onOnlineAgain);

    return () => {
      active = false;
      window.clearInterval(hbTimer);
      window.removeEventListener('online', onOnlineAgain);
      sub.unsubscribe();
      subRef.current = null;
      voice.dispose();
      voiceEngineRef.current = null;
    };
  }, [isPractice, roomId, user?.id, refreshOnline, triggerPlayerAnim, pushSpeechBubble]);

  // ── Birleştirilmiş Aktif Oyun Durumu (Online + Pratik Tek Arayüzde) ──
  const view = useMemo(() => {
    if (isPractice) {
      const me = practiceState.players.find((p) => p.id === myId) || practiceState.players[0];
      return {
        phase: practiceState.phase,
        roundNumber: practiceState.roundNumber,
        mainCard: practiceState.mainCard as LiarCardType | null,
        currentTurnId: practiceState.currentTurnId,
        lastPlayUserId: practiceState.lastPlayUserId,
        lastPlayCount: practiceState.lastPlayCount,
        tablePileCount: practiceState.tablePileCount,
        challengerId: practiceState.challengerId,
        challengeIsAuto: practiceState.challengeIsAuto,
        revealedCards: practiceState.revealedCards,
        challengeOutcome: practiceState.challengeOutcome,
        punishedUserId: practiceState.punishedUserId,
        lastBombResult: practiceState.lastBombResult,
        winnerId: practiceState.winnerId,
        lastActionSummary: practiceState.lastActionSummary,
        turnDeadlineMs: practiceState.turnDeadlineMs,
        phaseDeadlineMs: practiceState.phaseDeadlineMs,
        roomCode: 'PRATİK',
        maxPlayers: practiceState.players.length,
        hostId: myId,
        version: practiceState.version,
        myHand: me?.hand || [],
        rawPlayers: practiceState.players.map((p) => ({
          id: p.id,
          seatIndex: p.seatIndex,
          username: p.username,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl,
          isLocal: p.isLocal,
          isBot: p.isBot,
          isHost: p.isHost,
          isReady: p.isReady,
          isAlive: p.isAlive,
          cardCount: p.hand.length,
          bombWiresLeft: p.bombWiresLeft,
          cutWires: p.cutWires,
          bluffsCaught: p.bluffsCaught,
          challengesWon: p.challengesWon,
        })),
      };
    }

    const r = onlineBundle?.room;
    const pls = (onlineBundle?.players || []).filter((p) => p.status === 'joined');
    return {
      phase: (r?.phase || 'lobby') as LiarCafePhase,
      roundNumber: r?.round_number || 0,
      mainCard: r?.main_card || null,
      currentTurnId: r?.current_turn_user_id || null,
      lastPlayUserId: r?.last_play_user_id || null,
      lastPlayCount: r?.last_play_count || 0,
      tablePileCount: r?.table_pile_count || 0,
      challengerId: r?.challenger_user_id || null,
      challengeIsAuto: Boolean(r?.challenge_is_auto),
      revealedCards: r?.revealed_cards_json || null,
      challengeOutcome: r?.challenge_outcome || null,
      punishedUserId: r?.punished_user_id || null,
      lastBombResult: r?.last_bomb_result_json || null,
      winnerId: r?.winner_id || null,
      lastActionSummary: r?.last_action_summary || '',
      turnDeadlineMs: r?.turn_deadline_at ? Date.parse(r.turn_deadline_at) : null,
      phaseDeadlineMs: r?.phase_deadline_at ? Date.parse(r.phase_deadline_at) : null,
      roomCode: r?.room_code || '',
      maxPlayers: r?.max_players || 3,
      hostId: r?.host_id || '',
      version: r?.version || 1,
      myHand: onlineBundle?.myHand || [],
      rawPlayers: pls.map((p) => ({
        id: p.user_id,
        seatIndex: p.seat_index,
        username: p.profile?.username || 'reka',
        displayName: p.profile?.display_name || p.profile?.username || 'Oyuncu',
        avatarUrl: p.profile?.avatar_url ?? null,
        isLocal: p.user_id === myId,
        isBot: false,
        isHost: p.user_id === r?.host_id,
        isReady: p.is_ready,
        isAlive: p.is_alive,
        cardCount: p.card_count,
        bombWiresLeft: p.bomb_wires_left,
        cutWires: p.cut_wires || [],
        bluffsCaught: p.bluffs_caught,
        challengesWon: p.challenges_won,
      })),
    };
  }, [isPractice, practiceState, onlineBundle, myId]);

  // 3D sahneye aktarılacak oyuncu animasyon & rozet modelleri
  const scenePlayers: LiarCafeScenePlayer[] = useMemo(() => {
    return view.rawPlayers.map((p) => {
      const overrideAnim = playerAnims[p.id];
      const hasOverride = overrideAnim && overrideAnim.until > nowMs;
      const emoteRec = liveEmotes[p.id];
      const speechRec = speechBubbles[p.id];
      const vState = voiceStates[p.id];

      let animState: LiarCafeAvatarAnimState = 'idle';
      if (!p.isAlive) {
        animState = 'eliminated';
      } else if (view.phase === 'finished' && view.winnerId === p.id) {
        animState = 'victory';
      } else if (hasOverride) {
        animState = overrideAnim.state;
      } else if (view.phase === 'bomb_cut' && view.punishedUserId === p.id) {
        animState = 'reach_bomb';
      } else if (view.phase === 'playing' && view.currentTurnId === p.id) {
        animState = 'inspect_cards';
      } else if (view.phase === 'playing' && view.lastPlayUserId === p.id) {
        animState = 'idle';
      } else if (view.phase === 'reveal') {
        animState = view.punishedUserId === p.id ? 'shock' : 'suspect';
      }

      return {
        id: p.id,
        seatIndex: p.seatIndex,
        username: p.username,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        isLocal: p.isLocal,
        isBot: p.isBot,
        isHost: p.isHost,
        isReady: p.isReady,
        isAlive: p.isAlive,
        isSpeaking: Boolean(vState?.speaking) || Boolean(speechRec && speechRec.until > nowMs),
        micActive: p.isLocal ? micActive : Boolean(vState?.micActive),
        cardCount: p.cardCount,
        bombWiresLeft: p.bombWiresLeft,
        cutWires: p.cutWires,
        animState,
        emoteEmoji: emoteRec && emoteRec.until > nowMs ? emoteRec.emoji : null,
        speechBubble: speechRec && speechRec.until > nowMs ? speechRec.text : null,
      };
    });
  }, [view, playerAnims, liveEmotes, speechBubbles, voiceStates, micActive, nowMs]);

  const myPlayer = useMemo(
    () => view.rawPlayers.find((p) => p.isLocal) || null,
    [view.rawPlayers]
  );

  // Tur / el değiştiğinde geçersiz kart seçimlerini temizle & yeni tur sesi çal
  useEffect(() => {
    const validIds = new Set(view.myHand.map((c) => c.id));
    setSelectedCardIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [view.myHand]);

  useEffect(() => {
    if (view.roundNumber > 0 && view.roundNumber !== lastRoundRef.current) {
      lastRoundRef.current = view.roundNumber;
      liarCafeSound.playRoundDeal();
      setSelectedCardIds([]);
    }
  }, [view.roundNumber]);

  useEffect(() => {
    if (view.phase !== lastPhaseRef.current) {
      lastPhaseRef.current = view.phase;
      if (view.phase === 'finished') {
        liarCafeSound.playVictoryFanfare();
      }
    }
  }, [view.phase]);

  // Bomba aktifken gerilim bip ritmi
  useEffect(() => {
    if (view.phase !== 'bomb_cut') return;
    const targetP = view.rawPlayers.find((p) => p.id === view.punishedUserId);
    const wiresLeft = targetP?.bombWiresLeft ?? 3;
    const urgency: 1 | 2 | 3 = wiresLeft === 1 ? 3 : wiresLeft === 2 ? 2 : 1;
    const ms = urgency === 3 ? 420 : urgency === 2 ? 680 : 980;
    const iv = window.setInterval(() => {
      liarCafeSound.playBombTick(urgency);
    }, ms);
    return () => window.clearInterval(iv);
  }, [view.phase, view.punishedUserId, view.rawPlayers]);

  // Online modda bomba sonucu kaçırılmışsa 3D patlama/kıvılcım senkronizasyonu
  useEffect(() => {
    if (!view.lastBombResult || view.lastBombResult.at <= lastBombResultAtRef.current) return;
    lastBombResultAtRef.current = view.lastBombResult.at;
    setWireCutEvent({
      key: `res-${view.lastBombResult.at}`,
      userId: view.lastBombResult.user_id,
      wireIndex: view.lastBombResult.wire_index,
      exploded: view.lastBombResult.exploded,
    });
  }, [view.lastBombResult]);

  // ── Faz Geçişleri & Süre Dolumu Otomatik Yönetimi (Hem Pratik Hem Online!) ──
  useEffect(() => {
    if (view.phase === 'reveal' && view.phaseDeadlineMs && nowMs >= view.phaseDeadlineMs) {
      if (nowMs - advanceLockRef.current < 1200) return;
      advanceLockRef.current = nowMs;
      if (isPractice) {
        setPracticeState((prev) => advancePracticeAfterReveal(prev));
      } else if (roomId) {
        void advanceLiarCafeAfterRevealServer(roomId)
          .then((r) => setOnlineBundle((prev) => (prev ? { ...prev, room: r } : prev)))
          .catch(() => {});
      }
    } else if (
      view.phase === 'bomb_result' &&
      view.phaseDeadlineMs &&
      nowMs >= view.phaseDeadlineMs
    ) {
      if (nowMs - advanceLockRef.current < 1200) return;
      advanceLockRef.current = nowMs;
      if (isPractice) {
        setPracticeState((prev) => advancePracticeAfterBomb(prev));
      } else if (roomId) {
        void advanceLiarCafeAfterBombServer(roomId)
          .then(() => void refreshOnline())
          .catch(() => {});
      }
    } else if (
      (view.phase === 'playing' || view.phase === 'bomb_cut') &&
      view.turnDeadlineMs &&
      nowMs >= view.turnDeadlineMs + 800
    ) {
      if (nowMs - advanceLockRef.current < 2200) return;
      advanceLockRef.current = nowMs;
      if (isPractice) {
        // KURAL: Sıra süresi dolunca yalnızca otomatik 1 kart oynar, ASLA otomatik sorgulamaz!
        const actor = practiceState.players.find((p) => p.id === practiceState.currentTurnId);
        if (practiceState.phase === 'playing' && actor) {
          setCardFlight({
            key: `to-${Date.now()}`,
            actorId: actor.id,
            count: 1,
            claimedType: practiceState.mainCard,
          });
          liarCafeSound.playCardsPlaced(1);
        }
        setPracticeState((prev) => applyPracticeTurnTimeout(prev));
      } else if (roomId) {
        void claimLiarCafeTimeoutServer(roomId)
          .then(() => void refreshOnline())
          .catch(() => {});
      }
    }
  }, [
    view.phase,
    view.phaseDeadlineMs,
    view.turnDeadlineMs,
    nowMs,
    isPractice,
    roomId,
    practiceState,
    refreshOnline,
  ]);

  // ── Pratik Mod Akıllı AI Bot Tur Motoru ──
  useEffect(() => {
    if (!isPractice) return;
    if (practiceState.phase === 'playing' && practiceState.currentTurnId) {
      const actor = practiceState.players.find((p) => p.id === practiceState.currentTurnId);
      if (!actor || !actor.isBot || !actor.isAlive) return;

      const delay = 1350 + Math.floor(Math.random() * 850);
      const timer = window.setTimeout(() => {
        const decision = decideBotAction(practiceState, actor.id);
        if (decision.action === 'challenge') {
          liarCafeSound.playChallengeAlert();
          pushSpeechBubble(actor.id, 'Sorguluyorum! Blöf yapıyorsun!');
          triggerPlayerAnim(actor.id, 'suspect', 1800);
          setPracticeState((prev) => {
            const next = challengePracticePlay(prev, actor.id);
            window.setTimeout(() => {
              liarCafeSound.playCardsReveal(
                next.challengeOutcome === 'bluff_caught',
                next.revealedCards?.length || 1
              );
            }, 340);
            return next;
          });
        } else {
          const cnt = decision.cardIds.length;
          setCardFlight({
            key: `bot-play-${Date.now()}-${actor.id}`,
            actorId: actor.id,
            count: cnt,
            claimedType: practiceState.mainCard,
          });
          triggerPlayerAnim(actor.id, 'play_card', 1400);
          liarCafeSound.playCardsPlaced(cnt);
          pushSpeechBubble(
            actor.id,
            `${cnt} adet ${LIAR_CARD_META[practiceState.mainCard].label}!`
          );
          setPracticeState((prev) => {
            const next = playPracticeCards(prev, actor.id, decision.cardIds);
            if (next.phase === 'reveal' && next.challengeIsAuto) {
              liarCafeSound.playChallengeAlert();
              window.setTimeout(() => {
                liarCafeSound.playCardsReveal(
                  next.challengeOutcome === 'bluff_caught',
                  next.revealedCards?.length || 1
                );
              }, 380);
            }
            return next;
          });
        }
      }, delay);
      return () => window.clearTimeout(timer);
    }

    if (practiceState.phase === 'bomb_cut' && practiceState.punishedUserId) {
      const punished = practiceState.players.find((p) => p.id === practiceState.punishedUserId);
      if (!punished || !punished.isBot || !punished.isAlive) return;

      const timer = window.setTimeout(() => {
        const wireIdx = pickBotBombWire(punished);
        triggerPlayerAnim(punished.id, 'cut_wire', 1400);
        liarCafeSound.playWireSnip();
        setPracticeState((prev) => {
          const next = cutPracticeBombWire(prev, punished.id, wireIdx);
          const exploded = Boolean(next.lastBombResult?.exploded);
          if (exploded) {
            liarCafeSound.playBombExplosion();
            pushSpeechBubble(punished.id, 'HAYIR! BOMBA!');
          } else {
            liarCafeSound.playBombSurvived();
            pushSpeechBubble(punished.id, 'Oh be, kurtuldum!');
            triggerPlayerAnim(punished.id, 'laugh', 2200);
          }
          return next;
        });
      }, 1750);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isPractice, practiceState, pushSpeechBubble, triggerPlayerAnim]);

  // ── Arkadaş Arama (Lobi Davet Modalı) ──
  useEffect(() => {
    if (!inviteOpen || !user?.id) return;
    const q = inviteQuery.trim();
    if (!q) {
      setInviteResults([]);
      return;
    }
    let active = true;
    setInviteSearching(true);
    const t = window.setTimeout(() => {
      void searchProfiles(q, user.id)
        .then((rows) => {
          if (active) setInviteResults(rows.filter((r) => r.id !== user.id));
        })
        .catch(() => {
          if (active) setInviteResults([]);
        })
        .finally(() => {
          if (active) setInviteSearching(false);
        });
    }, 240);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [inviteOpen, inviteQuery, user?.id]);

  // ── Kullanıcı Oyun Aksiyonları ──
  const isMyPlayTurn =
    view.phase === 'playing' && view.currentTurnId === myId && Boolean(myPlayer?.isAlive);
  const canChallenge =
    isMyPlayTurn &&
    Boolean(view.lastPlayUserId) &&
    view.lastPlayUserId !== myId &&
    view.lastPlayCount > 0;
  const canLocalCutWire =
    view.phase === 'bomb_cut' && view.punishedUserId === myId && Boolean(myPlayer?.isAlive);

  const toggleSelectCard = (card: LiarCard) => {
    if (!isMyPlayTurn || busy) return;
    setSelectedCardIds((prev) => {
      if (prev.includes(card.id)) {
        liarCafeSound.playCardSelect(false);
        return prev.filter((id) => id !== card.id);
      }
      if (prev.length >= 3) {
        showToast('Tek seferde en fazla 3 kart oynayabilirsin.');
        return prev;
      }
      liarCafeSound.playCardSelect(true);
      return [...prev, card.id];
    });
  };

  const handlePlaySelectedCards = async () => {
    if (!isMyPlayTurn || busy || selectedCardIds.length < 1 || selectedCardIds.length > 3) return;
    const ids = [...selectedCardIds];
    const mainType = view.mainCard || 'sun';

    if (isPractice) {
      setSelectedCardIds([]);
      setCardFlight({
        key: `me-play-${Date.now()}`,
        actorId: myId,
        count: ids.length,
        claimedType: mainType,
      });
      liarCafeSound.playCardsPlaced(ids.length);
      setPracticeState((prev) => {
        const next = playPracticeCards(prev, myId, ids);
        if (next.phase === 'reveal' && next.challengeIsAuto) {
          liarCafeSound.playChallengeAlert();
          window.setTimeout(() => {
            liarCafeSound.playCardsReveal(
              next.challengeOutcome === 'bluff_caught',
              next.revealedCards?.length || 1
            );
          }, 380);
        }
        return next;
      });
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      setSelectedCardIds([]);
      setCardFlight({
        key: `me-play-${Date.now()}`,
        actorId: myId,
        count: ids.length,
        claimedType: mainType,
      });
      liarCafeSound.playCardsPlaced(ids.length);
      await playLiarCafeCardsServer({
        roomId,
        cardIds: ids,
        expectedVersion: view.version,
      });
      await refreshOnline();
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
      await refreshOnline();
    } finally {
      setBusy(false);
    }
  };

  const handleChallenge = async () => {
    if (!canChallenge || busy) return;

    if (isPractice) {
      liarCafeSound.playChallengeAlert();
      setPracticeState((prev) => {
        const next = challengePracticePlay(prev, myId);
        window.setTimeout(() => {
          liarCafeSound.playCardsReveal(
            next.challengeOutcome === 'bluff_caught',
            next.revealedCards?.length || 1
          );
        }, 340);
        return next;
      });
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      liarCafeSound.playChallengeAlert();
      await challengeLiarCafeServer({
        roomId,
        expectedVersion: view.version,
      });
      await refreshOnline();
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
      await refreshOnline();
    } finally {
      setBusy(false);
    }
  };

  const handleCutWire = useCallback(
    async (wireIndex: 0 | 1 | 2) => {
      if (!canLocalCutWire || busy) return;
      if (myPlayer?.cutWires.includes(wireIndex)) return;

      if (isPractice) {
        liarCafeSound.playWireSnip();
        setPracticeState((prev) => {
          const next = cutPracticeBombWire(prev, myId, wireIndex);
          if (next.lastBombResult?.exploded) {
            liarCafeSound.playBombExplosion();
          } else {
            liarCafeSound.playBombSurvived();
          }
          return next;
        });
        return;
      }

      if (!roomId) return;
      setBusy(true);
      try {
        liarCafeSound.playWireSnip();
        const res = await cutLiarCafeWireServer({
          roomId,
          wireIndex,
          expectedVersion: view.version,
        });
        if (res.exploded) {
          liarCafeSound.playBombExplosion();
        } else {
          liarCafeSound.playBombSurvived();
        }
        await refreshOnline();
      } catch (err) {
        showToast(formatLiarCafeErrorMessage(err));
        await refreshOnline();
      } finally {
        setBusy(false);
      }
    },
    [canLocalCutWire, busy, myPlayer?.cutWires, isPractice, myId, roomId, view.version, refreshOnline, showToast]
  );

  const handleToggleMic = async () => {
    if (isPractice) {
      setMicActive((prev) => !prev);
      showToast(micActive ? 'Mikrofon kapatıldı.' : 'Mikrofon açıldı (pratik önizleme).');
      return;
    }
    const voice = voiceEngineRef.current;
    if (!voice) return;
    const next = !micActive;
    const res = await voice.setMicEnabled(next);
    if (!res.ok) {
      showToast(res.error || 'Mikrofon açılamadı.');
      return;
    }
    setMicActive(next);
    subRef.current?.sendVoiceState({ senderId: myId, micActive: next, speaking: false });
    if (next) {
      for (const pl of view.rawPlayers) {
        if (!pl.isLocal && myId < pl.id) {
          void voice.connectToPeer(pl.id, true);
        }
      }
    }
  };

  const handleSendEmote = (emoteId: LiarCafeEmoteId) => {
    const meta = EMOTE_BY_ID.get(emoteId);
    if (!meta) return;
    setEmoteOpen(false);
    setLiveEmotes((prev) => ({
      ...prev,
      [myId]: { emoji: meta.emoji, until: Date.now() + 2800 },
    }));
    liarCafeSound.playReactionPop();
    subRef.current?.sendEmote(myId, emoteId);
    if (isPractice) {
      setChatMessages((prev) => [
        ...prev.slice(-39),
        {
          id: `em-${Date.now()}`,
          senderId: myId,
          senderName: myDisplayName,
          text: `${meta.emoji} ${meta.label}`,
          sentAt: Date.now(),
        },
      ]);
    }
  };

  const handleSendChat = (textRaw: string) => {
    const text = textRaw.trim().slice(0, 140);
    if (!text) return;
    setChatInput('');
    const msg: LiarCafeChatMessage = {
      id: `local-${Date.now()}`,
      senderId: myId,
      senderName: myDisplayName,
      text,
      sentAt: Date.now(),
    };
    setChatMessages((prev) => [...prev.slice(-39), msg]);
    pushSpeechBubble(myId, text);
    liarCafeSound.playReactionPop();
    subRef.current?.sendChat({
      senderId: myId,
      senderName: myDisplayName,
      text,
    });
  };

  const handleInviteFriendToLobby = async (target: ProfileSummary) => {
    if (!roomId || !user?.id || !onlineBundle) return;
    try {
      await inviteLiarCafePlayer(roomId, target.id);
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `💣 @${myUsername} seni Yalancı Kahvehane 3D masasına (#${onlineBundle.room.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'liarcafe_invite',
            roomId: onlineBundle.room.id,
            roomCode: onlineBundle.room.room_code,
            hostName: myDisplayName,
            inviterId: user.id,
            inviterUsername: myUsername,
            playerCount: view.rawPlayers.length,
            maxPlayers: onlineBundle.room.max_players,
          },
        },
      }).catch(() => {});
      setInvitedIds((prev) => ({ ...prev, [target.id]: true }));
      showToast(`@${target.username} masaya davet edildi!`);
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
    }
  };

  const handleRestartMatch = async () => {
    if (isPractice) {
      setSelectedCardIds([]);
      setPracticeState(
        createPracticeLiarCafeMatch({
          myId,
          myUsername,
          myDisplayName,
          myAvatarUrl,
          playerCount: practiceCount,
        })
      );
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await restartLiarCafeMatch(roomId);
      await refreshOnline();
    } catch (err) {
      showToast(formatLiarCafeErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveAndBack = async () => {
    if (!isPractice && roomId) {
      await leaveLiarCafeRoomServer(roomId).catch(() => {});
    }
    navigate('/games');
  };

  // Kalan süre saniyesi
  const turnSecondsLeft = useMemo(() => {
    if (!view.turnDeadlineMs) return null;
    return Math.max(0, Math.ceil((view.turnDeadlineMs - nowMs) / 1000));
  }, [view.turnDeadlineMs, nowMs]);

  const activeTurnPlayer = view.rawPlayers.find((p) => p.id === view.currentTurnId) || null;
  const punishedPlayer = view.rawPlayers.find((p) => p.id === view.punishedUserId) || null;
  const winnerPlayer = view.rawPlayers.find((p) => p.id === view.winnerId) || null;
  const mainCardMeta = view.mainCard ? LIAR_CARD_META[view.mainCard] : null;
  const allNonHostReady = view.rawPlayers
    .filter((p) => !p.isHost)
    .every((p) => p.isReady);

  // Yükleme / Hata Ekranı
  if (!isPractice && loadingOnline && !onlineBundle) {
    return (
      <div className="reka-lc-viewport reka-lc-overlay-center">
        <div className="reka-lc-glass-card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <Loader2 size={32} className="spin" color="#f5b83d" />
          <strong>Yalancı Kahvehane 3D masası hazırlanıyor...</strong>
          <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>
            Sunucu bağlantısı ve Reka avatarları yükleniyor.
          </span>
        </div>
      </div>
    );
  }

  if (!isPractice && errorMsg && !onlineBundle) {
    return (
      <div className="reka-lc-viewport reka-lc-overlay-center">
        <div className="reka-lc-glass-card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <AlertTriangle size={34} color="#fb7185" />
          <strong>Bağlantı Hatası</strong>
          <span style={{ fontSize: 13, color: '#cbd5e1' }}>{errorMsg}</span>
          <button
            type="button"
            className="reka-lc-action-btn reka-lc-action-btn--play"
            onClick={() => navigate('/games')}
          >
            <ArrowLeft size={16} />
            <span>Oyun Merkezine Dön</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-lc-viewport">
      {/* ── TAM EKRAN 3D KAHVEHANE SAHNESİ ── */}
      <div className="reka-lc-scene-layer">
        <LiarCafeScene3D
          players={scenePlayers}
          phase={view.phase}
          mainCard={view.mainCard}
          currentTurnId={view.currentTurnId}
          punishedUserId={view.punishedUserId}
          winnerId={view.winnerId}
          tablePileCount={view.tablePileCount}
          revealedCards={view.revealedCards}
          cardFlight={cardFlight}
          wireCutEvent={wireCutEvent}
          canLocalCutWire={canLocalCutWire}
          graphicsQuality={graphicsQuality}
          onCutWireClick={(wIdx) => void handleCutWire(wIdx)}
        />
      </div>

      {/* ── ÜST HUD BAR ── */}
      <header className="reka-lc-topbar">
        <div className="reka-lc-top-left">
          <button
            type="button"
            className="reka-lc-icon-btn"
            onClick={() => void handleLeaveAndBack()}
            aria-label="Masadan çık"
            title="Masadan Çık"
          >
            <ArrowLeft size={17} />
          </button>

          {mainCardMeta ? (
            <div
              className="reka-lc-maincard-pill"
              style={{
                borderColor: mainCardMeta.accentHex,
                boxShadow: `0 0 22px ${mainCardMeta.glowRgba}, 0 4px 16px rgba(0,0,0,0.45)`,
              }}
            >
              <span className="reka-lc-maincard-emoji">{mainCardMeta.emoji}</span>
              <div className="reka-lc-maincard-text">
                <small>TUR {view.roundNumber} · BU TURUN ANA KARTI</small>
                <strong style={{ color: mainCardMeta.secondaryHex }}>
                  {mainCardMeta.upperLabel}
                </strong>
              </div>
            </div>
          ) : (
            <div className="reka-lc-maincard-pill">
              <Sparkles size={16} color="#fde68a" />
              <div className="reka-lc-maincard-text">
                <small>YALANCI KAHVEHANE</small>
                <strong>#{view.roomCode}</strong>
              </div>
            </div>
          )}
        </div>

        {/* Merkez canlı durum & süre göstergesi */}
        <div className="reka-lc-top-center">
          <div
            className={`reka-lc-status-banner ${
              view.phase === 'bomb_cut' ||
              (view.phase === 'bomb_result' && view.lastBombResult?.exploded) ||
              (view.phase === 'reveal' && view.challengeOutcome === 'bluff_caught')
                ? 'is-danger'
                : view.phase === 'bomb_result' && !view.lastBombResult?.exploded
                  ? 'is-success'
                  : ''
            }`}
          >
            {view.phase === 'playing' && activeTurnPlayer ? (
              <>
                {activeTurnPlayer.isLocal
                  ? 'Sıra sende! 1–3 kart oyna veya Sorgula.'
                  : `Sıra: ${activeTurnPlayer.displayName}`}
                {turnSecondsLeft !== null && (
                  <span
                    className={`reka-lc-timer-chip ${turnSecondsLeft <= 7 ? 'is-urgent' : ''}`}
                  >
                    <Clock size={11} />
                    {turnSecondsLeft}s
                  </span>
                )}
              </>
            ) : (
              <>
                {view.lastActionSummary || 'Masa hazırlanıyor...'}
                {view.phase === 'bomb_cut' && turnSecondsLeft !== null && (
                  <span className="reka-lc-timer-chip is-urgent">
                    <Clock size={11} />
                    {turnSecondsLeft}s
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Sağ üst: oyuncu sayısı, ping, mikrofon, ses, kurallar, ayarlar */}
        <div className="reka-lc-top-right">
          <div className="reka-lc-pill" title="Oyuncu sayısı">
            <Users size={14} color="#fde68a" />
            <span>
              {view.rawPlayers.filter((p) => p.isAlive).length}/{view.rawPlayers.length}
            </span>
          </div>

          <div className="reka-lc-pill" title="Bağlantı durumu">
            {connected ? (
              <Wifi size={14} color="#4ade80" />
            ) : (
              <WifiOff size={14} color="#fb7185" />
            )}
            <span>{isPractice ? '3D Masa' : `${pingMs} ms`}</span>
          </div>

          <button
            type="button"
            className={`reka-lc-icon-btn ${micActive ? 'is-active' : ''}`}
            onClick={() => void handleToggleMic()}
            aria-label="Mikrofon"
            title={micActive ? 'Mikrofonu Kapat' : 'Mikrofonu Aç'}
          >
            {micActive ? <Mic size={16} /> : <MicOff size={16} />}
          </button>

          <button
            type="button"
            className="reka-lc-icon-btn"
            onClick={() => setSfxMuted(liarCafeSound.toggleMute())}
            aria-label="Ses efektleri"
            title="Ses Efektleri"
          >
            {sfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            className="reka-lc-icon-btn"
            onClick={() => setRulesOpen(true)}
            aria-label="Kurallar"
            title="Oyun Kuralları"
          >
            <BookOpen size={16} />
          </button>

          <button
            type="button"
            className="reka-lc-icon-btn"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Ayarlar"
            title="Grafik & Oda Ayarları"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* ── GRAFİK & ODA AYARLARI POPOVER ── */}
      {settingsOpen && (
        <div className="reka-lc-settings-popover" role="dialog" aria-label="Ayarlar">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>Grafik & Performans</strong>
            <button
              type="button"
              className="reka-lc-icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() => setSettingsOpen(false)}
            >
              <X size={14} />
            </button>
          </div>
          <div className="reka-lc-quality-row">
            {(
              [
                ['low', 'Düşük'],
                ['medium', 'Orta'],
                ['high', 'Yüksek'],
              ] as const
            ).map(([q, label]) => (
              <button
                key={q}
                type="button"
                className={`reka-lc-quality-btn ${graphicsQuality === q ? 'is-active' : ''}`}
                onClick={() => {
                  setGraphicsQuality(q);
                  showToast(`Grafik kalitesi: ${label}`);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {isPractice ? (
            <>
              <strong style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                Masa Oyuncu Sayısı (2–4)
              </strong>
              <div className="reka-lc-quality-row">
                {[2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-lc-quality-btn ${practiceCount === cnt ? 'is-active' : ''}`}
                    onClick={() => {
                      setPracticeCount(cnt);
                      setPracticeState(
                        createPracticeLiarCafeMatch({
                          myId,
                          myUsername,
                          myDisplayName,
                          myAvatarUrl,
                          playerCount: cnt,
                        })
                      );
                      setSettingsOpen(false);
                    }}
                  >
                    {cnt} Oyuncu
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
              <span>Oda Kodu: #{view.roomCode}</span>
              <button
                type="button"
                className="reka-lc-quality-btn is-active"
                style={{ padding: '4px 9px' }}
                onClick={() => {
                  void navigator.clipboard?.writeText(view.roomCode);
                  showToast('Oda kodu kopyalandı!');
                }}
              >
                Kopyala
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── SOL ALT KİŞİSEL BOMBA VE REKA PROFİL PANELİ ── */}
      {myPlayer && view.phase !== 'lobby' && (
        <aside className="reka-lc-self-panel">
          <div className="reka-lc-self-head">
            <RekaAvatar
              src={myPlayer.avatarUrl}
              displayName={myPlayer.displayName}
              username={myPlayer.username}
              size={36}
              disablePhotoPreview
            />
            <div className="reka-lc-self-meta">
              <strong>{myPlayer.displayName}</strong>
              <span>
                {!myPlayer.isAlive
                  ? 'Elendin (İzleyici)'
                  : myPlayer.cardCount === 0 && view.phase === 'playing'
                    ? 'Kartın bitti · Pasif'
                    : `${myPlayer.cardCount} kart elde`}
              </span>
            </div>
          </div>
          <div className="reka-lc-bomb-meter">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Bomb size={14} color={myPlayer.bombWiresLeft === 1 ? '#fb7185' : '#fbbf24'} />
              <span>
                {myPlayer.isAlive
                  ? `Risk ${getBombRiskFraction(myPlayer.bombWiresLeft)}`
                  : 'Patladı'}
              </span>
            </span>
            <div className="reka-lc-wire-dots">
              {BOMB_WIRE_META.map((w) => (
                <span
                  key={w.index}
                  className={`reka-lc-wire-dot ${
                    !myPlayer.isAlive || myPlayer.cutWires.includes(w.index) ? 'is-cut' : ''
                  }`}
                  style={{ background: w.colorHex }}
                  title={w.name}
                />
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* ── SAĞ ETKİLEŞİM BUTONLARI (KART OYNA / SORGULA / SOHBET / EMOJİ) ── */}
      {view.phase !== 'lobby' && view.phase !== 'finished' && (
        <div className="reka-lc-right-dock">
          {view.phase === 'playing' && (
            <>
              <button
                type="button"
                className="reka-lc-action-btn reka-lc-action-btn--challenge"
                disabled={!canChallenge || busy}
                onClick={() => void handleChallenge()}
              >
                <ShieldAlert size={16} />
                <span>SORGULA</span>
              </button>

              <button
                type="button"
                className="reka-lc-action-btn reka-lc-action-btn--play"
                disabled={!isMyPlayTurn || selectedCardIds.length === 0 || busy}
                onClick={() => void handlePlaySelectedCards()}
              >
                <Flame size={16} />
                <span>
                  {selectedCardIds.length > 0
                    ? `KART OYNA (${selectedCardIds.length})`
                    : 'KART OYNA'}
                </span>
              </button>
            </>
          )}

          <div className="reka-lc-mini-tools">
            <button
              type="button"
              className={`reka-lc-icon-btn ${emoteOpen ? 'is-active' : ''}`}
              onClick={() => {
                setEmoteOpen((v) => !v);
                setChatOpen(false);
              }}
              aria-label="Hızlı tepkiler"
              title="Emoji & Tepkiler"
            >
              <Smile size={17} />
            </button>
            <button
              type="button"
              className={`reka-lc-icon-btn ${chatOpen ? 'is-active' : ''}`}
              onClick={() => {
                setChatOpen((v) => !v);
                setEmoteOpen(false);
              }}
              aria-label="Sohbet"
              title="Masa Sohbeti"
            >
              <MessageCircle size={17} />
            </button>
          </div>
        </div>
      )}

      {/* ── EMOJİ VE HIZLI TEPKİLER POPOVER ── */}
      {emoteOpen && (
        <div className="reka-lc-emote-popover" role="menu">
          {LIAR_CAFE_EMOTES.map((em) => (
            <button
              key={em.id}
              type="button"
              className="reka-lc-emote-item"
              onClick={() => handleSendEmote(em.id)}
            >
              <span>{em.emoji}</span>
              <span>{em.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── ŞEFFAF MASA SOHBET ÇEKMECESİ ── */}
      {chatOpen && (
        <aside className="reka-lc-chat-drawer" aria-label="Masa sohbeti">
          <div className="reka-lc-chat-head">
            <span>Kahvehane Sohbeti</span>
            <button
              type="button"
              className="reka-lc-icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() => setChatOpen(false)}
            >
              <X size={14} />
            </button>
          </div>
          <div className="reka-lc-chat-list">
            {chatMessages.map((m) => (
              <div
                key={m.id}
                className={`reka-lc-chat-msg ${m.isSystem ? 'is-system' : ''}`}
              >
                {!m.isSystem && <strong>{m.senderName}:</strong>}
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <div className="reka-lc-quick-chips">
            {LIAR_CAFE_QUICK_CHAT.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="reka-lc-quick-chip"
                onClick={() => handleSendChat(phrase)}
              >
                {phrase}
              </button>
            ))}
          </div>
          <form
            className="reka-lc-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat(chatInput);
            }}
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Mesaj yaz..."
              maxLength={140}
            />
            <button
              type="submit"
              className="reka-lc-icon-btn"
              style={{ width: 34, height: 34 }}
              aria-label="Gönder"
            >
              <Send size={14} />
            </button>
          </form>
        </aside>
      )}

      {/* ── ALT ORTA: KENDİ KART YELPAZEM + SIRA AKIŞI ── */}
      {view.phase === 'playing' && myPlayer?.isAlive && (
        <div className="reka-lc-bottom-stage">
          {view.myHand.length > 0 && (
            <div className="reka-lc-hand-fan" aria-label="Elindeki kartlar">
              {view.myHand.map((card, idx) => {
                const n = view.myHand.length;
                const rel = idx - (n - 1) / 2;
                const selIndex = selectedCardIds.indexOf(card.id);
                const isSelected = selIndex >= 0;
                const rotDeg = rel * 7.5;
                const dropPx = Math.abs(rel) * 6;
                const liftPx = isSelected ? -28 : 0;
                const isMain = view.mainCard === card.type;

                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`reka-lc-card-btn ${isSelected ? 'is-selected' : ''} ${
                      isMain ? 'is-main-match' : ''
                    }`}
                    disabled={!isMyPlayTurn || busy}
                    style={{
                      zIndex: idx + 1,
                      transform: `translateY(${dropPx + liftPx}px) rotate(${rotDeg}deg) scale(${
                        isSelected ? 1.07 : 1
                      })`,
                    }}
                    onClick={() => toggleSelectCard(card)}
                    aria-pressed={isSelected}
                    title={`${LIAR_CARD_META[card.type].label} kartı`}
                  >
                    <img
                      src={getCardFaceDataUrl(card.type)}
                      alt={LIAR_CARD_META[card.type].label}
                      draggable={false}
                    />
                    {isSelected && (
                      <span className="reka-lc-card-order-badge">{selIndex + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Sıra akışı şeridi (referans görsel alt barı) */}
          <div className="reka-lc-turn-strip">
            <span>Sıra:</span>
            {view.rawPlayers.map((p, idx) => (
              <span
                key={p.id}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span
                  className={`reka-lc-turn-node ${
                    view.currentTurnId === p.id ? 'is-current' : ''
                  } ${!p.isAlive ? 'is-dead' : ''}`}
                >
                  <RekaAvatar
                    src={p.avatarUrl}
                    displayName={p.displayName}
                    username={p.username}
                    size={20}
                    disableFrame
                    disablePhotoPreview
                  />
                  <span>{p.isLocal ? 'Sen' : p.displayName.slice(0, 8)}</span>
                </span>
                {idx < view.rawPlayers.length - 1 && <span>→</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── BOMBA KABLO KESME ETKİLEŞİM ÇUBUĞU ── */}
      {canLocalCutWire && myPlayer && (
        <div className="reka-lc-wire-dock" role="dialog" aria-label="Bomba kablosu kes">
          <div className="reka-lc-wire-title">
            <Scissors size={18} color="#fb7185" />
            <span>
              3D bombadaki bir kabloya tıkla veya aşağıdan kes · Patlama Riski:{' '}
              {getBombRiskFraction(myPlayer.bombWiresLeft)}
            </span>
          </div>
          <div className="reka-lc-wire-buttons">
            {BOMB_WIRE_META.map((w) => {
              const alreadyCut = myPlayer.cutWires.includes(w.index);
              return (
                <button
                  key={w.index}
                  type="button"
                  className="reka-lc-wire-btn"
                  style={{ color: w.colorHex }}
                  disabled={alreadyCut || busy}
                  onClick={() => void handleCutWire(w.index)}
                >
                  <Scissors size={15} />
                  <span>{alreadyCut ? `${w.name} (Kesildi)` : w.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Rakip kablo keserken bilgi bandı */}
      {view.phase === 'bomb_cut' && !canLocalCutWire && punishedPlayer && (
        <div className="reka-lc-wire-dock" style={{ padding: '10px 18px' }}>
          <div className="reka-lc-wire-title">
            <Bomb size={17} color="#fbbf24" />
            <span>
              {punishedPlayer.displayName} bomba kablosu seçiyor... (Risk:{' '}
              {getBombRiskFraction(punishedPlayer.bombWiresLeft)})
            </span>
          </div>
        </div>
      )}

      {/* ── ÇEVRİMİÇİ LOBİ KARTI ── */}
      {!isPractice && view.phase === 'lobby' && onlineBundle && (
        <div className="reka-lc-overlay-center">
          <div className="reka-lc-glass-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="reka-lc-hero-emblem" style={{ width: 42, height: 42 }}>
                  <Bomb size={21} color="#fde68a" />
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: 16 }}>Yalancı Kahvehane 3D</strong>
                  <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                    Oda Kodu: <strong>#{view.roomCode}</strong> · {view.rawPlayers.length}/
                    {view.maxPlayers} Oyuncu
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="reka-lc-icon-btn"
                onClick={() => {
                  void navigator.clipboard?.writeText(view.roomCode);
                  setCopiedCode(true);
                  window.setTimeout(() => setCopiedCode(false), 1800);
                }}
                title="Oda kodunu kopyala"
              >
                {copiedCode ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
              </button>
            </div>

            <div className="reka-lc-lobby-players">
              {view.rawPlayers.map((pl) => (
                <div key={pl.id} className="reka-lc-lobby-row">
                  <RekaAvatar
                    src={pl.avatarUrl}
                    displayName={pl.displayName}
                    username={pl.username}
                    size={36}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 13 }}>
                      {pl.displayName} {pl.isHost ? '👑' : ''}
                    </strong>
                    <span style={{ fontSize: 11.5, color: '#94a3b8' }}>@{pl.username}</span>
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: pl.isReady || pl.isHost ? '#4ade80' : '#fbbf24',
                    }}
                  >
                    {pl.isHost ? 'Oda Sahibi' : pl.isReady ? 'Hazır ✓' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="reka-lc-action-btn"
                style={{ flex: 1 }}
                onClick={() => setInviteOpen(true)}
              >
                <UserPlus size={15} />
                <span>Arkadaş Davet Et</span>
              </button>

              {view.hostId === myId ? (
                <button
                  type="button"
                  className="reka-lc-action-btn reka-lc-action-btn--play"
                  style={{ flex: 1 }}
                  disabled={busy || view.rawPlayers.length < 2 || !allNonHostReady}
                  onClick={async () => {
                    if (!roomId) return;
                    setBusy(true);
                    try {
                      await startLiarCafeGame(roomId);
                      await refreshOnline();
                    } catch (err) {
                      showToast(formatLiarCafeErrorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Play size={15} />
                  <span>Oyunu Başlat</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-lc-action-btn reka-lc-action-btn--play"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={async () => {
                    if (!roomId || !myPlayer) return;
                    setBusy(true);
                    try {
                      await setLiarCafeReady(roomId, !myPlayer.isReady);
                      await refreshOnline();
                    } catch (err) {
                      showToast(formatLiarCafeErrorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Check size={15} />
                  <span>{myPlayer?.isReady ? 'Hazırım ✓' : 'Hazır Ol'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── ZAFER / SONUÇ EKRANI ── */}
      {view.phase === 'finished' && (
        <div className="reka-lc-overlay-center">
          <div className="reka-lc-glass-card" style={{ alignItems: 'center', textAlign: 'center' }}>
            <div
              className="reka-lc-hero-emblem"
              style={{ width: 62, height: 62, borderRadius: 20 }}
            >
              <Trophy size={30} color="#fde047" />
            </div>
            <h2 style={{ margin: 0, fontSize: 22, color: '#fef3c7' }}>
              {winnerPlayer?.isLocal
                ? 'Masadan Galip Ayrıldın!'
                : `${winnerPlayer?.displayName || 'Oyuncu'} Kazandı!`}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
              {view.roundNumber} tur sonunda bombalardan kurtulan son oyuncu zaferi aldı.
            </p>

            <div className="reka-lc-lobby-players" style={{ width: '100%', textAlign: 'left' }}>
              {view.rawPlayers.map((pl) => (
                <div key={pl.id} className="reka-lc-lobby-row">
                  <RekaAvatar
                    src={pl.avatarUrl}
                    displayName={pl.displayName}
                    username={pl.username}
                    size={34}
                  />
                  <div style={{ flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: 13 }}>
                      {pl.displayName} {pl.id === view.winnerId ? '🏆' : ''}
                    </strong>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      Yakalanan Blöf: {pl.challengesWon} · Kalan Kablo: {pl.bombWiresLeft}/3
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: pl.isAlive ? '#4ade80' : '#f87171',
                    }}
                  >
                    {pl.isAlive ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Crown size={13} /> Kazanan
                      </span>
                    ) : (
                      'Elendi'
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, width: '100%' }}>
              <button
                type="button"
                className="reka-lc-action-btn"
                style={{ flex: 1 }}
                onClick={() => void handleLeaveAndBack()}
              >
                <ArrowLeft size={15} />
                <span>Çık</span>
              </button>
              {(isPractice || view.hostId === myId) && (
                <button
                  type="button"
                  className="reka-lc-action-btn reka-lc-action-btn--play"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => void handleRestartMatch()}
                >
                  <RefreshCw size={15} />
                  <span>Yeniden Başlat</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── ARKADAŞ DAVET MODALI (Lobi içinden) ── */}
      {inviteOpen && (
        <div
          className="reka-lc-overlay-center"
          style={{ zIndex: 42 }}
          onClick={() => setInviteOpen(false)}
        >
          <div className="reka-lc-glass-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Masaya Arkadaş Davet Et</strong>
              <button
                type="button"
                className="reka-lc-icon-btn"
                style={{ width: 30, height: 30 }}
                onClick={() => setInviteOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="reka-games-search-box">
              <Search size={15} />
              <input
                type="text"
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
                placeholder="Reka kullanıcı adı ara..."
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 240, overflowY: 'auto' }}>
              {inviteSearching ? (
                <span style={{ fontSize: 12.5, color: '#94a3b8', textAlign: 'center' }}>
                  Aranıyor...
                </span>
              ) : inviteResults.length === 0 ? (
                <span style={{ fontSize: 12.5, color: '#94a3b8', textAlign: 'center' }}>
                  {inviteQuery.trim()
                    ? 'Kullanıcı bulunamadı.'
                    : 'Davet etmek istediğin Reka arkadaşının adını yaz.'}
                </span>
              ) : (
                inviteResults.map((p) => (
                  <div key={p.id} className="reka-lc-lobby-row">
                    <RekaAvatar
                      src={resolveAvatarUrl(p)}
                      displayName={p.display_name}
                      username={p.username}
                      size={34}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: 13 }}>{p.display_name}</strong>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>@{p.username}</span>
                    </div>
                    <button
                      type="button"
                      className="reka-lc-quality-btn is-active"
                      disabled={Boolean(invitedIds[p.id])}
                      onClick={() => void handleInviteFriendToLobby(p)}
                    >
                      {invitedIds[p.id] ? 'Davet Edildi' : 'Davet Et'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <LiarCafeRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {toast && <div className="reka-lc-toast">{toast}</div>}
    </div>
  );
}
