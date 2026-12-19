import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Copy,
  Crown,
  Link2,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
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
  enterLandscapeAllowBoth,
  lockLandscapeOrientation,
  lockPortraitOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import {
  BOWLING_BALLS,
  BOWLING_HALL_THEMES,
  BOWLING_PRACTICE_DRILLS,
  getHallThemeSpec,
} from '../games/bowling/bowlingCatalog';
import {
  computeBotShot,
  simulateFullThrow,
} from '../games/bowling/bowlingPhysics';
import {
  computeBowlingScorecard,
  evaluatePostRollTransition,
  getStrikeCallout,
} from '../games/bowling/bowlingScoring';
import {
  BowlingScene3D,
  type BowlingScene3DHandle,
} from '../games/bowling/BowlingScene3D';
import { bowlingSound } from '../games/bowling/bowlingSoundEngine';
import {
  DEFAULT_BOWLING_COSMETICS,
  FULL_PIN_MASK,
  type BowlingCameraMode,
  type BowlingGameMode,
  type BowlingGraphicsQuality,
  type BowlingHallThemeId,
  type BowlingPlayerEntity,
  type BowlingPracticeDrillId,
  type BowlingShotParams,
} from '../games/bowling/types';
import {
  fetchBowlingRoomBundle,
  formatBowlingErrorMessage,
  joinBowlingRoom,
  leaveBowlingRoomServer,
  loadLocalBowlingCosmetics,
  restartBowlingMatchServer,
  sendBowlingHeartbeat,
  setBowlingReadyServer,
  startBowlingGameServer,
  submitBowlingThrowServer,
  subscribeToBowlingRoom,
  type BowlingRealtimeHandle,
  type BowlingRoomBundle,
} from '../services/bowlingService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';
import '../styles/bowling.css';

const BOT_NAMES = ['Mert Pro', 'Selin Strike', 'Arda Spin', 'Defne VIP'];
const BOT_BALLS = ['crimson_red', 'royal_purple', 'luxury_gold', 'inferno_flame'] as const;

const CAMERA_MODES: ReadonlyArray<{ id: BowlingCameraMode; label: string }> = [
  { id: 'player', label: 'Oyuncu' },
  { id: 'closeup', label: 'Yakın' },
  { id: 'follow', label: 'Atış' },
  { id: 'pins', label: 'Lobut' },
  { id: 'cinematic', label: 'Sinematik' },
  { id: 'overview', label: 'Salon' },
];

function createLocalPlayers(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  botCount: number;
  botSkill: 'easy' | 'normal' | 'pro';
  totalFrames: number;
  teamMode: boolean;
  initialPinMask: number;
}): BowlingPlayerEntity[] {
  const myCos = loadLocalBowlingCosmetics();
  const list: BowlingPlayerEntity[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername,
      displayName: params.myDisplayName,
      avatarUrl: params.myAvatarUrl,
      isHost: true,
      isBot: false,
      isReady: true,
      teamId: params.teamMode ? 1 : null,
      online: true,
      cosmetics: myCos,
      rolls: [],
      standingPinMask: params.initialPinMask,
      scorecard: computeBowlingScorecard([], params.totalFrames),
    },
  ];

  const safeBots = Math.max(0, Math.min(4, params.botCount));
  for (let i = 0; i < safeBots; i++) {
    list.push({
      id: `bot-${i + 1}`,
      seatIndex: i + 1,
      username: `bot_${i + 1}`,
      displayName: BOT_NAMES[i] || `Bot ${i + 1}`,
      avatarUrl: null,
      isHost: false,
      isBot: true,
      botSkill: params.botSkill,
      isReady: true,
      teamId: params.teamMode ? ((i + 1) % 2 === 0 ? 1 : 2) : null,
      online: true,
      cosmetics: {
        ...DEFAULT_BOWLING_COSMETICS,
        ballId: BOT_BALLS[i % BOT_BALLS.length],
      },
      rolls: [],
      standingPinMask: FULL_PIN_MASK,
      scorecard: computeBowlingScorecard([], params.totalFrames),
    });
  }
  return list;
}

export function BowlingMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isOnline = Boolean(roomId || roomCode);
  const myId = user?.id || 'local-player';
  const myUsername = profile?.username || 'oyuncu';
  const myDisplayName = profile?.display_name || profile?.username || 'Sen';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  // Query config for local/bot/practice mode
  const localCfg = useMemo(() => {
    const mode = (searchParams.get('mode') || 'classic') as BowlingGameMode;
    const theme = (searchParams.get('theme') || 'modern') as BowlingHallThemeId;
    const bots = Math.max(0, Math.min(4, Number(searchParams.get('bots') ?? '2')));
    const skill = (searchParams.get('skill') || 'normal') as 'easy' | 'normal' | 'pro';
    const frames = Number(searchParams.get('frames') || (mode === 'quick' || mode === 'tournament' ? '5' : '10')) === 5 ? 5 : 10;
    const drill = (searchParams.get('drill') || 'full_rack') as BowlingPracticeDrillId;
    const drillSpec = BOWLING_PRACTICE_DRILLS.find((d) => d.id === drill) || BOWLING_PRACTICE_DRILLS[0];
    return {
      mode,
      theme,
      bots: mode === 'practice' ? 0 : bots,
      skill,
      frames: frames as 5 | 10,
      teamMode: mode === 'team',
      drill,
      initialPinMask: mode === 'practice' ? drillSpec.initialPinMask : FULL_PIN_MASK,
    };
  }, [searchParams]);

  // Core UI & 3D state
  const sceneRef = useRef<BowlingScene3DHandle | null>(null);
  const [hallTheme, setHallTheme] = useState<BowlingHallThemeId>(localCfg.theme);
  const [cameraMode, setCameraMode] = useState<BowlingCameraMode>('player');
  const [quality, setQuality] = useState<BowlingGraphicsQuality>('high');
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);

  // Local / Bot match state
  const [localPlayers, setLocalPlayers] = useState<BowlingPlayerEntity[]>(() =>
    createLocalPlayers({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      botCount: localCfg.bots,
      botSkill: localCfg.skill,
      totalFrames: localCfg.frames,
      teamMode: localCfg.teamMode,
      initialPinMask: localCfg.initialPinMask,
    })
  );
  const [localTurnIndex, setLocalTurnIndex] = useState(0);
  const [localFinished, setLocalFinished] = useState(false);
  const [tournamentRound, setTournamentRound] = useState(1);

  // Online multiplayer state
  const [bundle, setBundle] = useState<BowlingRoomBundle | null>(null);
  const [connected, setConnected] = useState(!isOnline);
  const [loadingOnline, setLoadingOnline] = useState(isOnline);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const realtimeRef = useRef<BowlingRealtimeHandle | null>(null);
  const lastPlayedThrowIdRef = useRef<string | null>(null);

  // Aiming & animation lock state
  const [aimStartX, setAimStartX] = useState(0.08);
  const [aimAngle, setAimAngle] = useState(-0.01);
  const [aimPower, setAimPower] = useState(0.82);
  const [aimSpin, setAimSpin] = useState(-0.28);
  const [isAnimating, setIsAnimating] = useState(false);
  const [viewingPlayerId, setViewingPlayerId] = useState<string | null>(null);
  const [callout, setCallout] = useState<{ text: string; kind: 'strike' | 'spare' | 'gutter' | 'normal' } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Friend invite modal state
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

  const flashCallout = useCallback((text: string, kind: 'strike' | 'spare' | 'gutter' | 'normal') => {
    setCallout({ text, kind });
    window.setTimeout(() => setCallout((cur) => (cur?.text === text ? null : cur)), 2100);
  }, []);

  // Derived active match entities
  const players: BowlingPlayerEntity[] = isOnline ? bundle?.players || [] : localPlayers;
  const totalFrames: number = isOnline ? bundle?.room.total_frames ?? 10 : localCfg.frames;
  const isTeamMode: boolean = isOnline ? Boolean(bundle?.room.team_mode) : localCfg.teamMode;
  const phase: 'lobby' | 'playing' | 'finished' = isOnline
    ? bundle?.room.phase === 'lobby'
      ? 'lobby'
      : bundle?.room.phase === 'finished'
        ? 'finished'
        : 'playing'
    : localFinished
      ? 'finished'
      : 'playing';

  const activePlayer: BowlingPlayerEntity | null = useMemo(() => {
    if (players.length === 0) return null;
    if (isOnline) {
      return players.find((p) => p.id === bundle?.room.current_turn_user_id) || players[0];
    }
    return players[localTurnIndex % players.length] || players[0];
  }, [players, isOnline, bundle?.room.current_turn_user_id, localTurnIndex]);

  const scoreboardPlayer = useMemo(() => {
    if (viewingPlayerId) {
      const found = players.find((p) => p.id === viewingPlayerId);
      if (found) return found;
    }
    return activePlayer || players[0] || null;
  }, [viewingPlayerId, players, activePlayer]);

  const isMyTurn = Boolean(
    phase === 'playing' && activePlayer && !activePlayer.isBot && activePlayer.id === myId
  );

  const currentStandingMask = isOnline
    ? bundle?.room.current_standing_mask ?? FULL_PIN_MASK
    : activePlayer?.standingPinMask ?? FULL_PIN_MASK;

  // En başta yatay aç, hem dikey hem yatay oynanabilsin; çıkınca varsayılana dön
  const [isLandscapeUi, setIsLandscapeUi] = useState(true);
  useEffect(() => {
    void enterLandscapeAllowBoth();
    const onOri = () => setIsLandscapeUi(window.innerWidth >= window.innerHeight);
    window.addEventListener('resize', onOri);
    return () => {
      window.removeEventListener('resize', onOri);
      void restoreDefaultOrientation();
    };
  }, []);

  // Keep overhead 3D monitor synced
  useEffect(() => {
    if (!activePlayer) return;
    sceneRef.current?.updateMonitor({
      playerName: activePlayer.displayName,
      frameNumber: Math.min(totalFrames, activePlayer.scorecard.currentFrameIndex + 1),
      totalFrames,
      score: activePlayer.scorecard.totalScore,
      banner: callout ? callout.text : null,
    });
  }, [activePlayer, totalFrames, callout]);

  // Initial pin setup on local start
  useEffect(() => {
    if (!isOnline) {
      sceneRef.current?.setStandingPinsImmediate(localCfg.initialPinMask);
    }
  }, [isOnline, localCfg.initialPinMask]);

  // ===========================================================================
  // ONLINE MULTIPLAYER LOAD & REALTIME SUBSCRIPTION
  // ===========================================================================
  const refreshOnlineBundle = useCallback(
    async (targetRoomId: string) => {
      const b = await fetchBowlingRoomBundle(targetRoomId);
      if (!b) return;
      setBundle(b);
      setHallTheme(b.room.hall_theme);

      // Eğer başka bir oyuncu yeni bir atış yaptıysa, 3D sahnede birebir aynı fizikle oynat!
      const lt = b.room.last_throw_json;
      if (lt && lt.throwId && lt.throwId !== lastPlayedThrowIdRef.current) {
        lastPlayedThrowIdRef.current = lt.throwId;
        if (lt.userId !== myId) {
          const thrower = b.players.find((p) => p.id === lt.userId);
          const timeline = simulateFullThrow(lt.params);
          setIsAnimating(true);
          void sceneRef.current
            ?.playThrowAnimation(
              timeline,
              thrower?.cosmetics.ballId || 'emerald_marble',
              thrower?.cosmetics.trailEffectId || 'sparkle',
              thrower?.cosmetics.strikeEffectId || 'confetti'
            )
            .then(async () => {
              if (lt.wasStrike) flashCallout('STRIKE! 🎳', 'strike');
              else if (lt.wasSpare) flashCallout('SPARE! ✨', 'spare');
              else if (lt.wasGutter) flashCallout('KANAL! 😅', 'gutter');
              await sceneRef.current?.runPinsetterReset(b.room.current_standing_mask);
              setIsAnimating(false);
            });
        }
      } else if (!isAnimating) {
        sceneRef.current?.setStandingPinsImmediate(b.room.current_standing_mask);
      }
    },
    [myId, flashCallout, isAnimating]
  );

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    let resolvedId = roomId || '';

    const boot = async () => {
      setLoadingOnline(true);
      setErrorMsg(null);
      try {
        if (!resolvedId && roomCode) {
          const joined = await joinBowlingRoom({ roomCode });
          resolvedId = joined.id;
        }
        if (!resolvedId) throw new Error('ROOM_NOT_FOUND');
        await refreshOnlineBundle(resolvedId);
        if (!active) return;

        realtimeRef.current = subscribeToBowlingRoom(resolvedId, {
          onConnectionChange: (ok) => setConnected(ok),
          onRoomChanged: () => void refreshOnlineBundle(resolvedId),
          onRemoteAim: (p) => {
            if (p.userId !== myId && !isAnimating) {
              setAimStartX(p.startX);
              setAimAngle(p.aimAngle);
              setAimSpin(p.spin);
            }
          },
        });
      } catch (err) {
        if (active) setErrorMsg(formatBowlingErrorMessage(err));
      } finally {
        if (active) setLoadingOnline(false);
      }
    };

    void boot();

    const hb = window.setInterval(() => {
      if (resolvedId) void sendBowlingHeartbeat(resolvedId);
    }, 15_000);

    return () => {
      active = false;
      window.clearInterval(hb);
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
    };
  }, [isOnline, roomId, roomCode, myId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ===========================================================================
  // ATIŞ YÜRÜTME (Hem Oyuncu Hem Bot — Deterministik 3B Fizik + Senkron!)
  // ===========================================================================
  const executeThrow = useCallback(
    async (shotInput: { startX: number; aimAngle: number; power: number; spin: number }) => {
      if (isAnimating || phase !== 'playing' || !activePlayer) return;
      setIsAnimating(true);

      const shotParams: BowlingShotParams = {
        startX: shotInput.startX,
        aimAngle: shotInput.aimAngle,
        power: shotInput.power,
        spin: shotInput.spin,
        standingMaskBefore: currentStandingMask,
        seed: Math.floor(Date.now() % 100000),
      };

      const timeline = simulateFullThrow(shotParams);
      const res = timeline.result;

      // 3B fizik animasyonunu oynat
      await sceneRef.current?.playThrowAnimation(
        timeline,
        activePlayer.cosmetics.ballId,
        activePlayer.cosmetics.trailEffectId,
        activePlayer.cosmetics.strikeEffectId
      );

      // Resmi 10-frame / 5-frame puanlama geçişi
      const transition = evaluatePostRollTransition({
        rollsBefore: activePlayer.rolls,
        pinsKnocked: res.pinsKnocked,
        standingMaskAfter: res.standingMaskAfter,
        totalFrames,
      });

      if (transition.wasStrike) {
        flashCallout(getStrikeCallout(transition.scorecard.strikeStreak), 'strike');
      } else if (transition.wasSpare) {
        flashCallout('SPARE! ✨', 'spare');
      } else if (res.wasGutter) {
        flashCallout('KANAL! 😅', 'gutter');
      } else if (res.isSplitRemaining) {
        flashCallout(`${res.pinsKnocked} LOBUT · SPLİT!`, 'normal');
      } else {
        flashCallout(`${res.pinsKnocked} LOBUT!`, 'normal');
      }

      if (isOnline && bundle) {
        try {
          const updatedRoom = await submitBowlingThrowServer({
            roomId: bundle.room.id,
            shotParams,
            pinsKnocked: res.pinsKnocked,
            standingMaskAfter: res.standingMaskAfter,
            wasStrike: transition.wasStrike,
            wasSpare: transition.wasSpare,
            wasGutter: res.wasGutter,
            frameEnded: transition.frameEnded,
            nextStandingMask: transition.nextStandingMask,
            totalScore: transition.scorecard.totalScore,
            totalStrikes: transition.scorecard.totalStrikes,
            totalSpares: transition.scorecard.totalSpares,
            isPlayerComplete: transition.scorecard.isComplete,
          });
          if (updatedRoom.last_throw_json?.throwId) {
            lastPlayedThrowIdRef.current = updatedRoom.last_throw_json.throwId;
          }
          await sceneRef.current?.runPinsetterReset(updatedRoom.current_standing_mask);
          await refreshOnlineBundle(bundle.room.id);
        } catch (err) {
          showToast(formatBowlingErrorMessage(err));
        }
      } else {
        // Yerel / Bot maç state güncelleme
        const nextPinMaskForPlayer =
          localCfg.mode === 'practice' && transition.shouldResetRack
            ? localCfg.initialPinMask
            : transition.nextStandingMask;

        let nextPlayersSnapshot: BowlingPlayerEntity[] = [];
        setLocalPlayers((prev) => {
          const updated = prev.map((p) => {
            if (p.id !== activePlayer.id) return p;
            return {
              ...p,
              rolls: transition.nextRolls,
              standingPinMask: nextPinMaskForPlayer,
              scorecard: transition.scorecard,
            };
          });
          nextPlayersSnapshot = updated;
          return updated;
        });

        // Sıradaki oyuncuyu bul
        let nextIdx = localTurnIndex;
        let nextMaskToDisplay = nextPinMaskForPlayer;
        let allComplete = false;

        if (transition.frameEnded) {
          const totalP = localPlayers.length;
          let foundNext = -1;
          for (let step = 1; step <= totalP; step++) {
            const candIdx = (localTurnIndex + step) % totalP;
            const cand = nextPlayersSnapshot[candIdx] || localPlayers[candIdx];
            if (cand && !cand.scorecard.isComplete) {
              foundNext = candIdx;
              break;
            }
          }
          if (foundNext === -1) {
            allComplete = true;
            nextMaskToDisplay = FULL_PIN_MASK;
          } else {
            nextIdx = foundNext;
            nextMaskToDisplay =
              (nextPlayersSnapshot[foundNext] || localPlayers[foundNext])?.standingPinMask ??
              FULL_PIN_MASK;
          }
        }

        await sceneRef.current?.runPinsetterReset(nextMaskToDisplay);
        if (allComplete) {
          setLocalFinished(true);
        } else {
          setLocalTurnIndex(nextIdx);
        }
      }

      setIsAnimating(false);
    },
    [
      isAnimating,
      phase,
      activePlayer,
      currentStandingMask,
      totalFrames,
      flashCallout,
      isOnline,
      bundle,
      refreshOnlineBundle,
      showToast,
      localCfg.mode,
      localCfg.initialPinMask,
      localTurnIndex,
      localPlayers,
    ]
  );

  // Bot sırası geldiğinde otomatik akıllı atış yap!
  useEffect(() => {
    if (isOnline || phase !== 'playing' || isAnimating || !activePlayer?.isBot) return;
    const timer = window.setTimeout(() => {
      const botShot = computeBotShot(
        activePlayer.standingPinMask,
        activePlayer.botSkill || 'normal',
        Date.now() + activePlayer.seatIndex * 997
      );
      setAimStartX(botShot.startX);
      setAimAngle(botShot.aimAngle);
      setAimPower(botShot.power);
      setAimSpin(botShot.spin);
      void executeThrow(botShot);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [isOnline, phase, isAnimating, activePlayer, executeThrow]);

  // Friend search inside invite modal
  useEffect(() => {
    if (!showInviteModal || !myId) return;
    const t = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then((res) => setInviteResults(res.slice(0, 10)));
    }, 220);
    return () => window.clearTimeout(t);
  }, [showInviteModal, inviteQuery, myId]);

  const handleInviteFriend = async (target: ProfileSummary) => {
    if (!bundle?.room || invitingId) return;
    setInvitingId(target.id);
    try {
      const convId = await createOrGetDirectConversation(target.id);
      if (convId) {
        await sendChatMessage({
          conversationId: convId,
          senderId: myId,
          messageType: 'text',
          body: `🎳 ${myDisplayName} seni Reka 3D Bowling salonuna davet etti! Oda Kodu: #${bundle.room.room_code}`,
          metadata: {
            reka_game_card: {
              kind: 'bowling_invite',
              roomId: bundle.room.id,
              roomCode: bundle.room.room_code,
              hostName: myDisplayName,
              inviterId: myId,
              inviterUsername: myUsername,
              hallTheme: bundle.room.hall_theme,
              totalFrames: bundle.room.total_frames,
              playerCount: players.length,
              maxPlayers: bundle.room.max_players,
            },
          },
        });
      }
      showToast(`${target.display_name || target.username} davet edildi!`);
    } catch {
      showToast('Davet gönderilemedi.');
    } finally {
      setInvitingId(null);
    }
  };

  const handleRestartLocal = () => {
    setLocalPlayers(
      createLocalPlayers({
        myId,
        myUsername,
        myDisplayName,
        myAvatarUrl,
        botCount: localCfg.bots,
        botSkill: localCfg.skill,
        totalFrames: localCfg.frames,
        teamMode: localCfg.teamMode,
        initialPinMask: localCfg.initialPinMask,
      })
    );
    setLocalTurnIndex(0);
    setLocalFinished(false);
    setCallout(null);
    sceneRef.current?.setStandingPinsImmediate(localCfg.initialPinMask);
  };

  const handleExit = async () => {
    bowlingSound.stopRollingLoop();
    if (isOnline && bundle?.room.id) {
      await leaveBowlingRoomServer(bundle.room.id).catch(() => {});
    }
    navigate('/games');
  };

  const sortedStandings = useMemo(
    () =>
      [...players].sort(
        (a, b) =>
          b.scorecard.totalScore - a.scorecard.totalScore ||
          b.scorecard.totalStrikes - a.scorecard.totalStrikes
      ),
    [players]
  );

  const teamTotals = useMemo(() => {
    if (!isTeamMode) return null;
    const t1 = players
      .filter((p) => p.teamId === 1)
      .reduce((s, p) => s + p.scorecard.totalScore, 0);
    const t2 = players
      .filter((p) => p.teamId === 2)
      .reduce((s, p) => s + p.scorecard.totalScore, 0);
    return { t1, t2 };
  }, [isTeamMode, players]);

  const themeSpec = getHallThemeSpec(hallTheme);

  if (loadingOnline) {
    return (
      <div className="reka-bowl-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-bowl-card" style={{ padding: 26, textAlign: 'center' }}>
          <strong style={{ fontSize: '1.1rem' }}>🎳 3D Bowling Salonu Hazırlanıyor...</strong>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="reka-bowl-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-bowl-card" style={{ padding: 24, maxWidth: 420, textAlign: 'center' }}>
          <strong style={{ display: 'block', marginBottom: 10 }}>{errorMsg}</strong>
          <button
            type="button"
            className="reka-bowl-btn reka-bowl-btn--yellow"
            onClick={() => navigate('/games/bowling/new')}
          >
            Bowling Menüsüne Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-bowl-match-root">
      {/* 1. TAM EKRAN 3D BOWLING SALONU */}
      <BowlingScene3D
        ref={sceneRef}
        hallTheme={hallTheme}
        quality={quality}
        cameraMode={cameraMode}
        activeBallId={activePlayer?.cosmetics.ballId || 'emerald_marble'}
        canAimAndThrow={isMyTurn && !isAnimating}
        aimStartX={aimStartX}
        aimAngle={aimAngle}
        aimPower={aimPower}
        aimSpin={aimSpin}
        onAimChange={(next) => {
          if (next.startX !== undefined) setAimStartX(next.startX);
          if (next.aimAngle !== undefined) setAimAngle(next.aimAngle);
          if (next.power !== undefined) setAimPower(next.power);
          if (isOnline && realtimeRef.current) {
            realtimeRef.current.broadcastAim({
              userId: myId,
              startX: next.startX ?? aimStartX,
              aimAngle: next.aimAngle ?? aimAngle,
              spin: aimSpin,
            });
          }
        }}
        onGestureThrow={(shot) => {
          void executeThrow({ ...shot, spin: aimSpin });
        }}
      />

      {/* 2. ÜST HUD + PROFESYONEL BOWLING SKOR TABLOSU */}
      <div className="reka-bowl-hud-top">
        <div className="reka-bowl-hud-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="reka-bowl-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => void handleExit()}
            >
              <ArrowLeft size={14} />
              <span>Çık</span>
            </button>
            <span className="reka-bowl-pill reka-bowl-pill--yellow">
              {themeSpec.emoji} {themeSpec.name}
            </span>
            {isOnline && bundle?.room && (
              <span className="reka-bowl-pill">
                {connected ? <Wifi size={13} color="#4ade80" /> : <WifiOff size={13} color="#f87171" />}
                <span>{bundle.room.room_code}</span>
              </span>
            )}
            {localCfg.mode === 'tournament' && !isOnline && (
              <span className="reka-bowl-pill">🏆 Turnuva Turu {tournamentRound}</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              className="reka-bowl-pill"
              style={{ cursor: 'pointer', fontWeight: 900 }}
              onClick={() => {
                if (isLandscapeUi) {
                  setIsLandscapeUi(false);
                  void lockPortraitOrientation();
                } else {
                  setIsLandscapeUi(true);
                  void lockLandscapeOrientation();
                }
              }}
              aria-label="Dikey / Yatay Değiştir"
            >
              🔄 {isLandscapeUi ? 'Dikey' : 'Yatay'}
            </button>
            <button
              type="button"
              className="reka-bowl-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                const next = !muted;
                setMuted(next);
                bowlingSound.setMuted(next);
              }}
              aria-label="Sesi aç/kapat"
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button
              type="button"
              className="reka-bowl-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => setShowRules(true)}
            >
              <BookOpen size={14} />
            </button>
            <button
              type="button"
              className="reka-bowl-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => setShowSettings(true)}
            >
              <Settings size={14} />
            </button>
          </div>
        </div>

        {/* Profesyonel Frame-by-Frame Skor Tablosu */}
        {phase !== 'lobby' && scoreboardPlayer && (
          <div className="reka-bowl-scoreboard">
            <div className="reka-bowl-players-strip">
              {players.map((p) => {
                const isTurn = activePlayer?.id === p.id && phase === 'playing';
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`reka-bowl-player-pill ${isTurn ? 'is-turn' : ''}`}
                    onClick={() => setViewingPlayerId(p.id === viewingPlayerId ? null : p.id)}
                  >
                    <RekaAvatar
                      displayName={p.displayName}
                      username={p.username}
                      src={p.avatarUrl}
                      size={22}
                      disableFrame
                      disablePhotoPreview
                    />
                    <span>{p.displayName}</span>
                    {p.teamId && (
                      <span
                        style={{
                          padding: '1px 5px',
                          borderRadius: 999,
                          background: p.teamId === 1 ? '#2563eb' : '#eab308',
                          color: p.teamId === 1 ? '#fff' : '#0d224a',
                          fontSize: '0.62rem',
                        }}
                      >
                        T{p.teamId}
                      </span>
                    )}
                    <strong style={{ color: '#ffe14d' }}>{p.scorecard.totalScore}</strong>
                  </button>
                );
              })}

              {teamTotals && (
                <span className="reka-bowl-player-pill" style={{ marginLeft: 'auto', cursor: 'default' }}>
                  Mavi {teamTotals.t1} — {teamTotals.t2} Sarı
                </span>
              )}
            </div>

            <div className="reka-bowl-frames-row">
              {scoreboardPlayer.scorecard.frames.map((fr, idx) => {
                const isAct =
                  scoreboardPlayer.id === activePlayer?.id &&
                  idx === scoreboardPlayer.scorecard.currentFrameIndex &&
                  phase === 'playing';
                return (
                  <div
                    key={fr.frameNumber}
                    className={`reka-bowl-frame-cell ${isAct ? 'is-active' : ''}`}
                  >
                    <div className="reka-bowl-frame-num">{fr.frameNumber}</div>
                    <div className="reka-bowl-frame-rolls">
                      {fr.symbols.map((sym, sIdx) => (
                        <span
                          key={sIdx}
                          className={
                            sym === 'X' ? 'is-strike' : sym === '/' ? 'is-spare' : ''
                          }
                        >
                          {sym || '·'}
                        </span>
                      ))}
                    </div>
                    <div className="reka-bowl-frame-cum">
                      {fr.cumulativeScore !== null ? fr.cumulativeScore : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 6 Kamera Açısı Şeridi */}
        {phase === 'playing' && (
          <div className="reka-bowl-cam-strip">
            <span className="reka-bowl-cam-btn" style={{ cursor: 'default', opacity: 0.85 }}>
              <Camera size={11} style={{ verticalAlign: -1 }} /> Kamera:
            </span>
            {CAMERA_MODES.map((cm) => (
              <button
                key={cm.id}
                type="button"
                className={`reka-bowl-cam-btn ${cameraMode === cm.id ? 'is-active' : ''}`}
                onClick={() => setCameraMode(cm.id)}
              >
                {cm.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. STRIKE / SPARE / GUTTER KUTLAMA BANDI */}
      {callout && (
        <div
          className={`reka-bowl-callout ${
            callout.kind === 'spare' ? 'is-spare' : callout.kind === 'gutter' ? 'is-gutter' : ''
          }`}
        >
          {callout.text}
        </div>
      )}

      {/* 4. ALT ATIŞ KONTROL PANELİ (Sadece Senin Sıran Geldiğinde!) */}
      {phase === 'playing' && (
        <div className="reka-bowl-controls-dock">
          {isMyTurn && !isAnimating ? (
            <div className="reka-bowl-controls-box">
              <div className="reka-bowl-sliders">
                <label className="reka-bowl-slider-col">
                  <span>Pozisyon ({aimStartX >= 0 ? `+${Math.round(aimStartX * 100)}` : Math.round(aimStartX * 100)})</span>
                  <input
                    type="range"
                    min={-0.42}
                    max={0.42}
                    step={0.01}
                    value={aimStartX}
                    onChange={(e) => setAimStartX(Number(e.target.value))}
                  />
                </label>

                <label className="reka-bowl-slider-col">
                  <span>Yön ({Math.round((aimAngle * 180) / Math.PI)}°)</span>
                  <input
                    type="range"
                    min={-0.14}
                    max={0.14}
                    step={0.004}
                    value={aimAngle}
                    onChange={(e) => setAimAngle(Number(e.target.value))}
                  />
                </label>

                <label className="reka-bowl-slider-col">
                  <span>Falso / Spin ({Math.round(aimSpin * 100)}%)</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={aimSpin}
                    onChange={(e) => setAimSpin(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="reka-bowl-throw-row">
                <label className="reka-bowl-slider-col" style={{ flex: 1 }}>
                  <span>Güç: %{Math.round(aimPower * 100)} (veya topu aşağı çekip yukarı fırlat!)</span>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.01}
                    value={aimPower}
                    onChange={(e) => setAimPower(Number(e.target.value))}
                  />
                </label>

                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  style={{ padding: '11px 22px', fontSize: '0.95rem', flexShrink: 0 }}
                  onClick={() =>
                    void executeThrow({
                      startX: aimStartX,
                      aimAngle,
                      power: aimPower,
                      spin: aimSpin,
                    })
                  }
                >
                  <span>🎳 ATIŞ YAP</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="reka-bowl-pill" style={{ pointerEvents: 'auto' }}>
              {isAnimating
                ? `🎳 ${activePlayer?.displayName || 'Oyuncu'} atış yapıyor...`
                : `⏳ Sıra: ${activePlayer?.displayName || 'Oyuncu'}`}
            </div>
          )}
        </div>
      )}

      {/* 5. ÇEVRİM İÇİ BEKLEME SALONU (LOBİ OVERLAY) */}
      {isOnline && phase === 'lobby' && bundle?.room && (
        <div className="reka-bowl-modal-backdrop">
          <div className="reka-bowl-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>🎳 Bowling Bekleme Salonu</h2>
              <span className="reka-bowl-pill reka-bowl-pill--yellow">{bundle.room.room_code}</span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="reka-bowl-btn reka-bowl-btn--soft"
                onClick={() => {
                  void navigator.clipboard?.writeText(bundle.room.room_code);
                  showToast('Oda kodu kopyalandı!');
                }}
              >
                <Copy size={14} /> Kodu Kopyala
              </button>
              <button
                type="button"
                className="reka-bowl-btn reka-bowl-btn--soft"
                onClick={() => {
                  const link = `${window.location.origin}/games/bowling/join/${bundle.room.room_code}`;
                  void navigator.clipboard?.writeText(link);
                  showToast('Davet bağlantısı kopyalandı!');
                }}
              >
                <Link2 size={14} /> Davet Linki
              </button>
              <button
                type="button"
                className="reka-bowl-btn reka-bowl-btn--blue"
                onClick={() => setShowInviteModal(true)}
              >
                <UserPlus size={14} /> Arkadaş Davet Et
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <strong style={{ fontSize: '0.84rem' }}>
                Oyuncular ({players.length}/{bundle.room.max_players}) · {bundle.room.total_frames} Frame · {themeSpec.name}
              </strong>
              {players.map((p) => {
                const ballSpec = BOWLING_BALLS.find((b) => b.id === p.cosmetics.ballId);
                return (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 12,
                      border: '2px solid #cbdcf3',
                      background: '#f8fbff',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RekaAvatar
                        displayName={p.displayName}
                        username={p.username}
                        src={p.avatarUrl}
                        size={34}
                      />
                      <div>
                        <strong style={{ fontSize: '0.85rem' }}>
                          {p.displayName} {p.isHost && '👑'}
                        </strong>
                        <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                          Top: {ballSpec?.name || 'Mermer'}
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: p.isReady ? '#dcfce7' : '#f1f5f9',
                        color: p.isReady ? '#166534' : '#475569',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}
                    >
                      {p.isReady ? 'Hazır ✓' : 'Bekliyor'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              {bundle.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  style={{ flex: 1, padding: '12px' }}
                  onClick={() =>
                    void startBowlingGameServer(bundle.room.id).catch((e) =>
                      showToast(formatBowlingErrorMessage(e))
                    )
                  }
                >
                  <Play size={16} /> Maçı Başlat
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--blue"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const me = players.find((p) => p.id === myId);
                    void setBowlingReadyServer(bundle.room.id, !me?.isReady);
                  }}
                >
                  <Check size={16} /> Hazır Durumunu Değiştir
                </button>
              )}
              <button type="button" className="reka-bowl-btn" onClick={() => void handleExit()}>
                Ayrıl
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MAÇ SONU PODYUM & TURNUVA SONUÇ MODALI */}
      {phase === 'finished' && (
        <div className="reka-bowl-modal-backdrop">
          <div className="reka-bowl-modal" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.4rem' }}>🏆</div>
            <h2 style={{ margin: 0 }}>
              {isTeamMode && teamTotals
                ? teamTotals.t1 >= teamTotals.t2
                  ? 'Mavi Takım Kazandı!'
                  : 'Sarı Takım Kazandı!'
                : `${sortedStandings[0]?.displayName || 'Şampiyon'} Kazandı!`}
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, textAlign: 'left' }}>
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 12px',
                    borderRadius: 14,
                    border: idx === 0 ? '2.5px solid #eab308' : '2px solid #cbdcf3',
                    background: idx === 0 ? '#fefce8' : '#f8fbff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>#{idx + 1}</strong>
                    <RekaAvatar
                      displayName={p.displayName}
                      username={p.username}
                      src={p.avatarUrl}
                      size={34}
                    />
                    <div>
                      <strong>
                        {p.displayName} {idx === 0 && <Crown size={14} color="#ca8a04" />}
                      </strong>
                      <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                        {p.scorecard.totalStrikes} Strike · {p.scorecard.totalSpares} Spare
                      </div>
                    </div>
                  </div>
                  <strong style={{ fontSize: '1.15rem', color: '#1453c6' }}>
                    {p.scorecard.totalScore}
                  </strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {isOnline && bundle?.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  onClick={() =>
                    void restartBowlingMatchServer(bundle.room.id).catch((e) =>
                      showToast(formatBowlingErrorMessage(e))
                    )
                  }
                >
                  <RefreshCw size={15} /> Rövanş Başlat
                </button>
              ) : !isOnline ? (
                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  onClick={() => {
                    if (localCfg.mode === 'tournament') setTournamentRound((r) => r + 1);
                    handleRestartLocal();
                  }}
                >
                  <Trophy size={15} />{' '}
                  {localCfg.mode === 'tournament' ? 'Sonraki Turnuva Turu' : 'Tekrar Oyna'}
                </button>
              ) : null}
              <button
                type="button"
                className="reka-bowl-btn reka-bowl-btn--blue"
                onClick={() => void handleExit()}
              >
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. GRAFİK & SALON AYARLARI MODALI */}
      {showSettings && (
        <div className="reka-bowl-modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="reka-bowl-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>⚙️ Grafik & Salon Ayarları</h3>
              <button type="button" className="reka-bowl-btn" onClick={() => setShowSettings(false)}>
                <X size={15} />
              </button>
            </div>

            <div>
              <strong style={{ fontSize: '0.82rem' }}>Grafik Kalitesi (60 FPS Optimizasyonu):</strong>
              <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                {(
                  [
                    ['low', 'Düşük'],
                    ['medium', 'Orta'],
                    ['high', 'Yüksek'],
                    ['ultra', 'Ultra'],
                  ] as const
                ).map(([q, label]) => (
                  <button
                    key={q}
                    type="button"
                    className={`reka-bowl-chip ${quality === q ? 'is-active' : ''}`}
                    onClick={() => setQuality(q)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {!isOnline && (
              <div>
                <strong style={{ fontSize: '0.82rem' }}>Anlık Salon Teması Değiştir:</strong>
                <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                  {BOWLING_HALL_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      className={`reka-bowl-chip ${hallTheme === th.id ? 'is-active' : ''}`}
                      onClick={() => setHallTheme(th.id)}
                    >
                      {th.emoji} {th.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. KURALLAR MODALI */}
      {showRules && (
        <div className="reka-bowl-modal-backdrop" onClick={() => setShowRules(false)}>
          <div className="reka-bowl-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>🎳 3D Bowling Kuralları</h3>
              <button type="button" className="reka-bowl-btn" onClick={() => setShowRules(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
              <strong>• 10 Frame & Maksimum 300 Puan:</strong> İlk atışta 10 lobut devirirsen{' '}
              <strong>STRIKE (X)</strong> olur ve sonraki 2 atışın puanı bonus olarak eklenir. İki atışta
              10 lobut tamamlarsan <strong>SPARE (/)</strong> olur ve sonraki 1 atış bonus eklenir.
            </p>
            <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
              <strong>• 10. Frame Ekstra Haklar:</strong> Son frame’de Strike yapanlar 2, Spare yapanlar 1
              ekstra atış hakkı kazanır.
            </p>
            <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
              <strong>• Gerçekçi Falso (Hook):</strong> Pistin ilk 12 metresi yağlı, arka kısmı kurudur.
              Falso (Spin) verdiğinde top arka bölgede keskin şekilde 1–3 strike cebine kırılır!
            </p>
          </div>
        </div>
      )}

      {/* 9. ARKADAŞ DAVET MODALI */}
      {showInviteModal && (
        <div className="reka-bowl-modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="reka-bowl-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>
                <Users size={16} /> Arkadaşını Bowling Salonuna Davet Et
              </h3>
              <button type="button" className="reka-bowl-btn" onClick={() => setShowInviteModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#64748b' }} />
              <input
                type="text"
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
                placeholder="Kullanıcı adı ara..."
                style={{
                  width: '100%',
                  padding: '8px 10px 8px 32px',
                  borderRadius: 11,
                  border: '2px solid #0d224a',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {inviteResults.map((pr) => (
                <div
                  key={pr.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '7px 9px',
                    borderRadius: 11,
                    background: '#f8fbff',
                    border: '1.5px solid #cbdcf3',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RekaAvatar
                      displayName={pr.display_name || pr.username}
                      username={pr.username}
                      src={resolveAvatarUrl(pr) ?? pr.avatar_url}
                      size={30}
                    />
                    <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>
                      {pr.display_name || pr.username}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="reka-bowl-btn reka-bowl-btn--blue"
                    style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                    disabled={invitingId === pr.id}
                    onClick={() => void handleInviteFriend(pr)}
                  >
                    <Send size={12} /> Davet
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            padding: '9px 16px',
            borderRadius: 999,
            background: '#0d224a',
            color: '#ffe14d',
            border: '2px solid #ffe14d',
            fontWeight: 800,
            fontSize: '0.8rem',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
