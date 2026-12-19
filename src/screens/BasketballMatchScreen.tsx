import {
  ArrowLeft,
  Copy,
  Play,
  RotateCcw,
  Send,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  SHOOTOUT_SPOTS,
  SPECIAL_MOVES_CATALOG,
  generateBasketballBot,
} from '../games/basketball/basketballCourts';
import {
  createInitialBall,
  type BasketballPhysicsEvent,
} from '../games/basketball/basketballPhysics';
import {
  BasketballScene3D,
  type BasketballScene3DHandle,
} from '../games/basketball/BasketballScene3D';
import { basketballSound } from '../games/basketball/basketballSoundEngine';
import {
  DEFAULT_BASKETBALL_COSMETICS,
  type BasketballBallRuntime,
  type BasketballCourtId,
  type BasketballGraphicsQuality,
  type BasketballMode,
  type BasketballPlayerRuntime,
  type BasketballRemotePacket,
  type BasketballShotQuota,
  type BasketballSpecialMove,
  type BasketballTeam,
  type BasketballWinRule,
} from '../games/basketball/types';
import {
  fetchBasketballRoomBundle,
  finishBasketballMatchServer,
  formatBasketballErrorMessage,
  joinBasketballRoom,
  leaveBasketballRoomServer,
  loadLocalBasketballCosmetics,
  restartBasketballMatchServer,
  setBasketballReadyServer,
  startBasketballGameServer,
  subscribeBasketballRoomRealtime,
  switchBasketballTeamServer,
  type BasketballRoomBundle,
} from '../services/basketballService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import {
  enterLandscapeAllowBoth,
  lockLandscapeOrientation,
  lockPortraitOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import '../styles/basketball.css';

function parseWinRule(rule: BasketballWinRule): { targetScore: number | null; timeSec: number | null } {
  if (rule === 'score_11') return { targetScore: 11, timeSec: null };
  if (rule === 'score_15') return { targetScore: 15, timeSec: null };
  if (rule === 'score_21') return { targetScore: 21, timeSec: null };
  if (rule === 'time_3m') return { targetScore: null, timeSec: 180 };
  if (rule === 'time_7m') return { targetScore: null, timeSec: 420 };
  return { targetScore: null, timeSec: 300 };
}

function makePlayer(
  id: string,
  seatIndex: number,
  displayName: string,
  username: string,
  avatarUrl: string | null,
  team: BasketballTeam,
  isBot: boolean,
  cosPatch: Partial<typeof DEFAULT_BASKETBALL_COSMETICS>
): BasketballPlayerRuntime {
  return {
    id,
    seatIndex,
    username,
    displayName,
    avatarUrl,
    team,
    isBot,
    isHost: seatIndex === 0,
    isReady: true,
    online: true,
    cosmetics: {
      ...DEFAULT_BASKETBALL_COSMETICS,
      ...cosPatch,
      jerseyPrimary: team === 'blue' ? '#1d4ed8' : '#dc2626',
    },
    x: team === 'blue' ? (seatIndex % 2 === 0 ? -1.4 : 1.4) : seatIndex % 2 === 0 ? -1.8 : 1.8,
    y: 0,
    z: team === 'blue' ? 1.8 : -2.2,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI,
    grounded: true,
    stamina: 100,
    skillCooldown: 0,
    skillActiveTimer: 0,
    anim: 'idle',
    animTime: 0,
    dribbleHand: 'right',
    dribblePhase: 0,
    activeMove: null,
    moveTimer: 0,
    dunkType: null,
    dunkTimer: 0,
    dunkStartX: 0,
    dunkStartZ: 0,
    shotAnimType: 'jump_shot',
    shotMeterActive: false,
    shotMeterValue: 0,
    shotMeterDir: 1,
    blockCooldown: 0,
    stealCooldown: 0,
    stunTimer: 0,
    defending: false,
    stats: {
      points: 0,
      shotsMade: 0,
      shotsAttempted: 0,
      threesMade: 0,
      dunks: 0,
      assists: 0,
      blocks: 0,
      steals: 0,
      fouls: 0,
    },
    shotsTaken: 0,
  };
}

export function BasketballMatchScreen() {
  const navigate = useNavigate();
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();

  const isOnline = Boolean(roomId || roomCode);
  const myId = user?.id || 'local_me';

  // Offline query config
  const offlineMode = (searchParams.get('mode') as BasketballMode) || 'match_2v2';
  const offlineCourt = (searchParams.get('court') as BasketballCourtId) || 'modern_arena';
  const offlineShots = (Number(searchParams.get('shots')) as BasketballShotQuota) || 10;
  const offlineRule = (searchParams.get('rule') as BasketballWinRule) || 'score_15';
  const offlineBots = Number(searchParams.get('bots') ?? (offlineMode === 'match_2v2' ? 3 : 0));

  const [bundle, setBundle] = useState<BasketballRoomBundle | null>(null);
  const [resolvedRoomId, setResolvedRoomId] = useState<string | null>(roomId || null);

  const mode: BasketballMode = isOnline ? bundle?.room.mode || 'match_2v2' : offlineMode;
  const courtId: BasketballCourtId = isOnline
    ? bundle?.room.court_id || 'modern_arena'
    : offlineCourt;
  const shotQuota: BasketballShotQuota = isOnline ? bundle?.room.shot_quota || 10 : offlineShots;
  const winRule: BasketballWinRule = isOnline ? bundle?.room.win_rule || 'score_15' : offlineRule;

  const [phase, setPhase] = useState<'lobby' | 'playing' | 'finished'>(
    isOnline ? 'lobby' : 'playing'
  );
  const [quality, setQuality] = useState<BasketballGraphicsQuality>(
    window.innerWidth <= 900 ? 'medium' : 'high'
  );
  const [muted, setMuted] = useState(true);
  const [isLandscapeUi, setIsLandscapeUi] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // En başta yatay aç, hem dikey hem yatay oynanabilsin; çıkınca varsayılana dön
  useEffect(() => {
    void enterLandscapeAllowBoth();
    const onOri = () => setIsLandscapeUi(window.innerWidth >= window.innerHeight);
    window.addEventListener('resize', onOri);
    return () => {
      window.removeEventListener('resize', onOri);
      void restoreDefaultOrientation();
    };
  }, []);
  const [movesOpen, setMovesOpen] = useState(false);
  const [selectedMove, setSelectedMove] = useState<BasketballSpecialMove>('crossover');

  // Scores, timer & shootout spot
  const [blueScore, setBlueScore] = useState(0);
  const [redScore, setRedScore] = useState(0);
  const [clockLeft, setClockLeft] = useState<number>(() => parseWinRule(winRule).timeSec ?? 300);
  const [shootoutSpotIdx, setShootoutSpotIdx] = useState(0);
  const [shootoutTurnIdx, setShootoutTurnIdx] = useState(0);
  const [callout, setCallout] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);

  // Live HUD snapshot (10Hz throttled from 3D loop)
  const [hud, setHud] = useState({
    myStamina: 100,
    mySkillCd: 0,
    myHasBall: true,
    myCanDunk: false,
    shotMeterActive: false,
    shotMeterValue: 0,
    myFouls: 0,
    bluePossession: true,
  });

  // Mutable 3D runtime arrays (zero React re-renders per frame!)
  const playersRef = useRef<BasketballPlayerRuntime[]>([]);
  const ballRef = useRef<BasketballBallRuntime>(createInitialBall());
  const sceneRef = useRef<BasketballScene3DHandle | null>(null);
  const rtRef = useRef<ReturnType<typeof subscribeBasketballRoomRealtime> | null>(null);
  const [rosterVersion, setRosterVersion] = useState(0);

  // Joystick visual knob state
  const joyOriginRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  const showCallout = useCallback((msg: string) => {
    setCallout(msg);
    window.setTimeout(() => setCallout((p) => (p === msg ? null : p)), 1650);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((p) => (p === msg ? null : p)), 2800);
  }, []);

  // Setup offline players & ball cleanly
  const resetCourtPositions = useCallback(
    (list: BasketballPlayerRuntime[], possessionTeam: BasketballTeam = 'blue', spotIdx = 0) => {
      const b = ballRef.current;
      if (mode === 'shootout') {
        const spot = SHOOTOUT_SPOTS[spotIdx % SHOOTOUT_SPOTS.length];
        list.forEach((p, idx) => {
          p.x = idx === 0 ? spot.x : spot.x + (idx % 2 === 0 ? -1.4 : 1.4) * Math.ceil(idx / 2);
          p.z = idx === 0 ? spot.z : spot.z + 1.5;
          p.y = 0;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
        });
        const shooter = list[shootoutTurnIdx % Math.max(1, list.length)];
        if (shooter) {
          shooter.x = spot.x;
          shooter.z = spot.z;
          b.ownerId = shooter.id;
          b.state = 'held';
          b.shotPointsValue = spot.points;
        }
      } else {
        // Half-court 2v2 check-ball formation
        let bSlot = 0;
        let rSlot = 0;
        for (const p of list) {
          p.y = 0;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
          p.dunkType = null;
          p.dunkTimer = 0;
          p.shotMeterActive = false;
          if (p.team === possessionTeam) {
            p.x = bSlot === 0 ? 0 : 3.2;
            p.z = bSlot === 0 ? 2.4 : 0.6;
            if (bSlot === 0) {
              b.ownerId = p.id;
              b.state = 'dribbling';
              b.lastTouchId = p.id;
              b.lastTouchTeam = p.team;
            }
            bSlot++;
          } else {
            p.x = rSlot === 0 ? 0 : 2.6;
            p.z = rSlot === 0 ? -0.4 : -1.8;
            rSlot++;
          }
        }
      }
    },
    [mode, shootoutTurnIdx]
  );

  // Initialize Offline Roster
  useEffect(() => {
    if (isOnline) return;
    const myCos = loadLocalBasketballCosmetics();
    const list: BasketballPlayerRuntime[] = [
      makePlayer(
        myId,
        0,
        profile?.display_name || profile?.username || 'Sen',
        profile?.username || 'reka',
        profile?.avatar_url || null,
        'blue',
        false,
        myCos
      ),
    ];

    if (offlineMode === 'match_2v2') {
      const botCount = Math.max(3, offlineBots);
      for (let i = 0; i < botCount; i++) {
        const bp = generateBasketballBot(i);
        const team: BasketballTeam = i === 0 ? 'blue' : 'red';
        list.push(makePlayer(`bot_${i}`, i + 1, bp.name, bp.username, null, team, true, bp.cos));
      }
    } else if (offlineBots > 0) {
      for (let i = 0; i < Math.min(3, offlineBots); i++) {
        const bp = generateBasketballBot(i);
        list.push(makePlayer(`bot_${i}`, i + 1, bp.name, bp.username, null, 'red', true, bp.cos));
      }
    }

    playersRef.current = list;
    resetCourtPositions(list, 'blue', 0);
    setClockLeft(parseWinRule(offlineRule).timeSec ?? 300);
    setRosterVersion((v) => v + 1);
  }, [isOnline, myId, offlineMode, offlineBots, offlineRule, profile?.display_name, profile?.username, profile?.avatar_url, resetCourtPositions]);

  // Online Room Join + Load + Realtime Subscription
  const refreshOnline = useCallback(async (rid: string) => {
    const b = await fetchBasketballRoomBundle(rid);
    if (!b) return;
    setBundle(b);
    setBlueScore(b.room.blue_score);
    setRedScore(b.room.red_score);
    setPhase(b.room.phase === 'playing' ? 'playing' : b.room.phase === 'finished' ? 'finished' : 'lobby');

    // Merge online players preserving runtime kinematics
    const prevMap = new Map(playersRef.current.map((p) => [p.id, p]));
    const nextList = b.players.map((pl) => {
      const ex = prevMap.get(pl.id);
      if (ex && b.room.phase === 'playing') {
        return { ...ex, team: pl.team, isReady: pl.isReady };
      }
      return pl;
    });
    playersRef.current = nextList;
    if (b.room.phase === 'playing' && !ballRef.current.ownerId && nextList.length > 0) {
      resetCourtPositions(nextList, 'blue', 0);
    }
    setRosterVersion((v) => v + 1);
  }, [resetCourtPositions]);

  useEffect(() => {
    if (!isOnline) return;
    let activeFlag = true;

    const init = async () => {
      let rid = roomId || null;
      if (!rid && roomCode) {
        try {
          const joined = await joinBasketballRoom({ roomCode });
          rid = joined.id;
        } catch (err) {
          showToast(formatBasketballErrorMessage(err));
          navigate('/games/basketball/new', { replace: true });
          return;
        }
      }
      if (!rid || !activeFlag) return;
      setResolvedRoomId(rid);
      await refreshOnline(rid);

      rtRef.current?.unsubscribe();
      rtRef.current = subscribeBasketballRoomRealtime({
        roomId: rid,
        onRoomUpdated: () => void refreshOnline(rid!),
        onPacket: (pkt: BasketballRemotePacket) => {
          if (pkt.kind === 'score_sync') {
            const p = pkt.payload as { blue: number; red: number; label?: string };
            setBlueScore(p.blue);
            setRedScore(p.red);
            if (p.label) showCallout(p.label);
          } else {
            sceneRef.current?.applyRemotePacket(pkt);
          }
        },
      });
    };

    void init();
    return () => {
      activeFlag = false;
      rtRef.current?.unsubscribe();
    };
  }, [isOnline, roomId, roomCode, navigate, refreshOnline, showToast, showCallout]);

  // Countdown timer for timed 2v2 rules
  const ruleCfg = useMemo(() => parseWinRule(winRule), [winRule]);
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'match_2v2' || !ruleCfg.timeSec) return;
    const id = window.setInterval(() => {
      setClockLeft((prev) => {
        if (prev <= 1) {
          setPhase('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, mode, ruleCfg.timeSec]);

  // Finish Match Persistence
  const finishMatch = useCallback(
    (finalBlue: number, finalRed: number) => {
      setPhase('finished');
      const list = playersRef.current;
      const sorted = [...list].sort((a, b) => b.stats.points - a.stats.points);
      const mvp = sorted[0];
      const winnerTeam: BasketballTeam | null =
        mode === 'match_2v2' ? (finalBlue >= finalRed ? 'blue' : 'red') : null;
      const winnerUserId = mode === 'shootout' ? mvp?.id || null : null;

      if (isOnline && resolvedRoomId && bundle?.room.host_id === myId) {
        void finishBasketballMatchServer({
          roomId: resolvedRoomId,
          blueScore: finalBlue,
          redScore: finalRed,
          winnerTeam,
          winnerUserId,
          mvpUserId: mvp && !mvp.isBot ? mvp.id : null,
          results: list.map((p) => ({
            user_id: p.id,
            display_name: p.displayName,
            team: p.team,
            points: p.stats.points,
            assists: p.stats.assists,
            blocks: p.stats.blocks,
            steals: p.stats.steals,
          })),
        });
      }
    },
    [mode, isOnline, resolvedRoomId, bundle?.room.host_id, myId]
  );

  // Handle 3D Physics Events (Scores, Misses, Dunks, Blocks, Steals, Fouls)
  const handlePhysicsEvent = useCallback(
    (ev: BasketballPhysicsEvent) => {
      if (ev.label) showCallout(ev.label);

      if (ev.kind === 'swish' || ev.kind === 'score') {
        const pts = ev.points || 2;
        if (mode === 'shootout') {
          const nextSpot = (shootoutSpotIdx + 1) % SHOOTOUT_SPOTS.length;
          const nextTurn = (shootoutTurnIdx + 1) % Math.max(1, playersRef.current.length);
          setShootoutSpotIdx(nextSpot);
          setShootoutTurnIdx(nextTurn);

          const allDone = playersRef.current.every((p) => p.shotsTaken >= shotQuota);
          if (allDone) {
            window.setTimeout(() => finishMatch(blueScore, redScore), 900);
          } else {
            window.setTimeout(() => {
              resetCourtPositions(playersRef.current, 'blue', nextSpot);
            }, 950);
          }
          setRosterVersion((v) => v + 1);
          return;
        }

        // 2v2 Match Score Update
        const nextBlue = ev.team === 'blue' ? blueScore + pts : blueScore;
        const nextRed = ev.team === 'red' ? redScore + pts : redScore;
        setBlueScore(nextBlue);
        setRedScore(nextRed);

        if (isOnline && bundle?.room.host_id === myId) {
          rtRef.current?.broadcast({
            kind: 'score_sync',
            senderId: myId,
            ts: Date.now(),
            payload: { blue: nextBlue, red: nextRed, label: ev.label },
          });
        }

        if (ruleCfg.targetScore && (nextBlue >= ruleCfg.targetScore || nextRed >= ruleCfg.targetScore)) {
          window.setTimeout(() => finishMatch(nextBlue, nextRed), 1000);
        } else {
          // Give possession to opposing team after score!
          const nextPoss: BasketballTeam = ev.team === 'blue' ? 'red' : 'blue';
          window.setTimeout(() => resetCourtPositions(playersRef.current, nextPoss, 0), 1150);
        }
      } else if (ev.kind === 'miss' && mode === 'shootout') {
        const nextSpot = (shootoutSpotIdx + 1) % SHOOTOUT_SPOTS.length;
        const nextTurn = (shootoutTurnIdx + 1) % Math.max(1, playersRef.current.length);
        setShootoutSpotIdx(nextSpot);
        setShootoutTurnIdx(nextTurn);
        const allDone = playersRef.current.every((p) => p.shotsTaken >= shotQuota);
        if (allDone) {
          window.setTimeout(() => finishMatch(blueScore, redScore), 850);
        } else {
          window.setTimeout(() => resetCourtPositions(playersRef.current, 'blue', nextSpot), 900);
        }
        setRosterVersion((v) => v + 1);
      }
    },
    [
      mode,
      shootoutSpotIdx,
      shootoutTurnIdx,
      shotQuota,
      blueScore,
      redScore,
      ruleCfg.targetScore,
      isOnline,
      bundle?.room.host_id,
      myId,
      showCallout,
      resetCourtPositions,
      finishMatch,
    ]
  );

  // Friend search for DM invite modal
  useEffect(() => {
    if (!inviteOpen || !inviteQuery.trim()) {
      setInviteResults([]);
      return;
    }
    const id = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then(setInviteResults).catch(() => {});
    }, 240);
    return () => window.clearTimeout(id);
  }, [inviteOpen, inviteQuery, myId]);

  const sendFriendInvite = async (target: ProfileSummary) => {
    if (!user || !bundle?.room) return;
    try {
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🏀 @${profile?.username || 'reka'} seni Basketbol Düellosu (${bundle.room.mode === 'match_2v2' ? '2v2 Maç' : 'Potaya Atış'}) maçına (#${bundle.room.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'basketball_invite',
            roomId: bundle.room.id,
            roomCode: bundle.room.room_code,
            mode: bundle.room.mode,
            courtId: bundle.room.court_id,
            hostName: profile?.display_name || profile?.username || 'Reka',
            inviterId: user.id,
            inviterUsername: profile?.username || 'reka',
            playerCount: bundle.players.length,
            maxPlayers: bundle.room.max_players,
          },
        },
      });
      showToast(`@${target.username} kullanıcısına davet gönderildi!`);
    } catch (err) {
      showToast(formatBasketballErrorMessage(err));
    }
  };

  const handleRestart = async () => {
    setBlueScore(0);
    setRedScore(0);
    setClockLeft(ruleCfg.timeSec ?? 300);
    setShootoutSpotIdx(0);
    setShootoutTurnIdx(0);
    for (const p of playersRef.current) {
      p.shotsTaken = 0;
      p.stats = {
        points: 0,
        shotsMade: 0,
        shotsAttempted: 0,
        threesMade: 0,
        dunks: 0,
        assists: 0,
        blocks: 0,
        steals: 0,
        fouls: 0,
      };
    }
    if (isOnline && resolvedRoomId && bundle?.room.host_id === myId) {
      await restartBasketballMatchServer(resolvedRoomId);
    } else {
      resetCourtPositions(playersRef.current, 'blue', 0);
      setPhase('playing');
    }
  };

  const isHost = !isOnline || bundle?.room.host_id === myId;
  const activeSpot = SHOOTOUT_SPOTS[shootoutSpotIdx % SHOOTOUT_SPOTS.length];
  const myPlayer = playersRef.current.find((p) => p.id === myId);
  const fmtClock = `${Math.floor(clockLeft / 60)}:${String(clockLeft % 60).padStart(2, '0')}`;
  void rosterVersion;

  return (
    <div className="reka-bb-shell">
      {/* 3D Basketball Court & Athletic Players */}
      <BasketballScene3D
        ref={sceneRef}
        courtId={courtId}
        mode={mode}
        quality={quality}
        players={playersRef.current}
        ball={ballRef.current}
        myUserId={myId}
        active={phase === 'playing'}
        isOnline={isOnline}
        isHost={isHost}
        onEvent={handlePhysicsEvent}
        onHudTick={setHud}
        onBroadcastPacket={(pkt) => rtRef.current?.broadcast(pkt)}
      />

      {/* TOP BROADCAST SCOREBOARD HUD */}
      <div className="reka-bb-hud-top">
        <button
          type="button"
          className="reka-bb-icon-btn"
          onClick={() => {
            if (isOnline && resolvedRoomId) void leaveBasketballRoomServer(resolvedRoomId);
            navigate('/games');
          }}
        >
          <ArrowLeft size={18} />
        </button>

        {mode === 'match_2v2' ? (
          <div className="reka-bb-scoreboard">
            <div className="reka-bb-team-box reka-bb-team-box--blue">
              <span>{hud.bluePossession ? '🏀' : ''} MAVİ</span>
              <span className="reka-bb-score-num">{blueScore}</span>
            </div>
            <span className="reka-bb-clock-pill">
              {ruleCfg.targetScore ? `HEDEF ${ruleCfg.targetScore}` : fmtClock}
            </span>
            <div className="reka-bb-team-box reka-bb-team-box--red">
              <span className="reka-bb-score-num">{redScore}</span>
              <span>KIRMIZI {!hud.bluePossession ? '🏀' : ''}</span>
            </div>
          </div>
        ) : (
          <div className="reka-bb-scoreboard">
            <span style={{ fontWeight: 900, fontSize: '0.84rem', color: '#ffe14d' }}>
              🎯 {activeSpot.label}
            </span>
            <span className="reka-bb-clock-pill">
              {myPlayer?.shotsTaken || 0}/{shotQuota} Atış · {myPlayer?.stats.points || 0} Puan
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="reka-bb-icon-btn"
            style={{ width: 'auto', padding: '0 9px', fontSize: '0.72rem', fontWeight: 900 }}
            onClick={() => {
              if (isLandscapeUi) {
                setIsLandscapeUi(false);
                void lockPortraitOrientation();
              } else {
                setIsLandscapeUi(true);
                void lockLandscapeOrientation();
              }
            }}
            title="Dikey / Yatay Geçiş"
          >
            🔄 {isLandscapeUi ? 'Dikey' : 'Yatay'}
          </button>
          <button
            type="button"
            className="reka-bb-icon-btn"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              basketballSound.setMuted(next);
            }}
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button
            type="button"
            className="reka-bb-icon-btn"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={17} />
          </button>
        </div>
      </div>

      {/* LIVE ACTION CALLOUT BANNER */}
      {callout && <div className="reka-bb-callout">{callout}</div>}
      {toast && (
        <div className="reka-bb-callout" style={{ top: 118, background: '#0d224a' }}>
          {toast}
        </div>
      )}

      {/* SHOT TIMING SWEET-SPOT METER */}
      {phase === 'playing' && hud.shotMeterActive && (
        <div className="reka-bb-shot-meter">
          <div className="reka-bb-shot-sweet" />
          <div
            className="reka-bb-shot-fill"
            style={{ height: `${Math.round(hud.shotMeterValue * 100)}%` }}
          />
        </div>
      )}

      {/* BOTTOM CONTROLS: VIRTUAL JOYSTICK + CONTEXTUAL OFFENSE/DEFENSE BUTTONS */}
      {phase === 'playing' && (
        <div className="reka-bb-controls">
          {mode === 'match_2v2' ? (
            <div>
              <div className="reka-bb-stamina-bar">
                <div className="reka-bb-stamina-fill" style={{ width: `${hud.myStamina}%` }} />
              </div>
              <div
                className="reka-bb-joy-pad"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const r = e.currentTarget.getBoundingClientRect();
                  joyOriginRef.current = {
                    id: e.pointerId,
                    cx: r.left + r.width / 2,
                    cy: r.top + r.height / 2,
                  };
                }}
                onPointerMove={(e) => {
                  const org = joyOriginRef.current;
                  if (!org || org.id !== e.pointerId) return;
                  const maxR = 42;
                  const dx = e.clientX - org.cx;
                  const dy = e.clientY - org.cy;
                  const dist = Math.hypot(dx, dy);
                  const cl = Math.min(maxR, dist);
                  const nx = dist > 1 ? (dx / dist) * cl : 0;
                  const ny = dist > 1 ? (dy / dist) * cl : 0;
                  setKnobPos({ x: nx, y: ny });
                  sceneRef.current?.setMobileJoystick(nx / maxR, ny / maxR);
                }}
                onPointerUp={(e) => {
                  if (joyOriginRef.current?.id === e.pointerId) {
                    joyOriginRef.current = null;
                    setKnobPos({ x: 0, y: 0 });
                    sceneRef.current?.setMobileJoystick(0, 0);
                  }
                }}
              >
                <div
                  className="reka-bb-joy-knob"
                  style={{
                    transform: `translate(calc(-50% + ${knobPos.x}px), calc(-50% + ${knobPos.y}px))`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 14,
                background: 'rgba(11,20,40,0.82)',
                border: '1.5px solid rgba(255,225,77,0.5)',
                fontSize: '0.76rem',
                fontWeight: 800,
              }}
            >
              ŞUT butonuna basılı tut, yeşil bölgede bırak!
            </div>
          )}

          {/* Right Contextual Controls */}
          {mode === 'shootout' ? (
            <button
              type="button"
              className="reka-bb-act-btn reka-bb-act-btn--shoot"
              style={{ minWidth: 118, height: 74, fontSize: '0.95rem' }}
              onPointerDown={() => sceneRef.current?.setMobileShootHeld(true)}
              onPointerUp={() => sceneRef.current?.setMobileShootHeld(false)}
              onPointerCancel={() => sceneRef.current?.setMobileShootHeld(false)}
            >
              <span>🏀 ŞUT ÇEK</span>
              <span style={{ fontSize: '0.68rem', opacity: 0.9 }}>Bas & Bırak</span>
            </button>
          ) : hud.myHasBall ? (
            <div className="reka-bb-action-grid">
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--skill"
                disabled={hud.mySkillCd > 0}
                onClick={() => sceneRef.current?.triggerSkill()}
              >
                <span>✨</span>
                <span>{hud.mySkillCd > 0 ? `${hud.mySkillCd}s` : 'Yetenek'}</span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn"
                onClick={() => sceneRef.current?.triggerSpecialMove(selectedMove)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMovesOpen(true);
                }}
              >
                <span>🔥 Çalım</span>
                <span style={{ fontSize: '0.62rem', color: '#ffe14d' }} onClick={(e) => { e.stopPropagation(); setMovesOpen(true); }}>
                  Değiştir ▾
                </span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--pass"
                onClick={() => sceneRef.current?.triggerPass(true)}
              >
                <span>🙌</span>
                <span>Alley-Oop</span>
              </button>

              <button
                type="button"
                className="reka-bb-act-btn"
                onPointerDown={() => sceneRef.current?.setMobileSprint(true)}
                onPointerUp={() => sceneRef.current?.setMobileSprint(false)}
              >
                <span>🏃</span>
                <span>Sprint</span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--pass"
                onClick={() => sceneRef.current?.triggerPass(false)}
              >
                <span>⚡</span>
                <span>Pas</span>
              </button>
              {hud.myCanDunk ? (
                <button
                  type="button"
                  className="reka-bb-act-btn reka-bb-act-btn--dunk"
                  onClick={() => sceneRef.current?.triggerDunk()}
                >
                  <span>💥 SMAÇ!</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-bb-act-btn reka-bb-act-btn--shoot"
                  onPointerDown={() => sceneRef.current?.setMobileShootHeld(true)}
                  onPointerUp={() => sceneRef.current?.setMobileShootHeld(false)}
                  onPointerCancel={() => sceneRef.current?.setMobileShootHeld(false)}
                >
                  <span>🏀 ŞUT</span>
                  <span style={{ fontSize: '0.62rem' }}>Bas-Bırak</span>
                </button>
              )}
            </div>
          ) : (
            <div className="reka-bb-action-grid">
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--skill"
                disabled={hud.mySkillCd > 0}
                onClick={() => sceneRef.current?.triggerSkill()}
              >
                <span>✨</span>
                <span>{hud.mySkillCd > 0 ? `${hud.mySkillCd}s` : 'Yetenek'}</span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn"
                onPointerDown={() => sceneRef.current?.setMobileSprint(true)}
                onPointerUp={() => sceneRef.current?.setMobileSprint(false)}
              >
                <span>🏃</span>
                <span>Sprint</span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--def"
                onClick={() => sceneRef.current?.triggerSteal()}
              >
                <span>⚡</span>
                <span>Top Çal</span>
              </button>

              <button
                type="button"
                className="reka-bb-act-btn"
                style={{ gridColumn: 'span 2' }}
                onPointerDown={() => sceneRef.current?.setMobileDefend(true)}
                onPointerUp={() => sceneRef.current?.setMobileDefend(false)}
              >
                <span>🛡️ SAVUNMA DURUŞU (Basılı Tut)</span>
              </button>
              <button
                type="button"
                className="reka-bb-act-btn reka-bb-act-btn--shoot"
                onClick={() => sceneRef.current?.triggerBlock()}
              >
                <span>🖐️ BLOK</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 12 ÖZEL HAREKET SEÇİCİ MODAL */}
      {movesOpen && (
        <div className="reka-bb-modal-backdrop" onClick={() => setMovesOpen(false)}>
          <div className="reka-bb-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>🔥 12 Özel Hücum Hareketi</h3>
              <button type="button" className="reka-bb-btn" style={{ padding: 6 }} onClick={() => setMovesOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
              {SPECIAL_MOVES_CATALOG.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`reka-bb-pill ${selectedMove === m.id ? 'is-active' : ''}`}
                  style={{ textAlign: 'left', padding: '9px' }}
                  onClick={() => {
                    setSelectedMove(m.id);
                    setMovesOpen(false);
                    sceneRef.current?.triggerSpecialMove(m.id);
                  }}
                >
                  <strong style={{ display: 'block', fontSize: '0.78rem' }}>{m.label}</strong>
                  <span style={{ fontSize: '0.66rem', opacity: 0.8 }}>{m.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ONLINE BEKLEME LOBİSİ (Mavi / Kırmızı Takım Seçimi + Hazır + Davet + Başlat) */}
      {isOnline && phase === 'lobby' && bundle?.room && (
        <div className="reka-bb-modal-backdrop">
          <div className="reka-bb-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
                  🏀 {bundle.room.mode === 'match_2v2' ? '2v2 Basketbol Lobisi' : 'Potaya Atış Lobisi'}
                </h2>
                <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                  {bundle.players.length}/{bundle.room.max_players} Gerçek Oyuncu
                </span>
              </div>
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--yellow"
                style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                onClick={() => {
                  void navigator.clipboard?.writeText(bundle.room.room_code);
                  showToast(`Oda kodu kopyalandı: ${bundle.room.room_code}`);
                }}
              >
                <Copy size={13} /> {bundle.room.room_code}
              </button>
            </div>

            {bundle.room.mode === 'match_2v2' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  className="reka-bb-btn reka-bb-btn--blue"
                  onClick={() =>
                    void switchBasketballTeamServer(bundle.room.id, 'blue').catch((e) =>
                      showToast(formatBasketballErrorMessage(e))
                    )
                  }
                >
                  🔵 Mavi Takıma Geç
                </button>
                <button
                  type="button"
                  className="reka-bb-btn reka-bb-btn--primary"
                  onClick={() =>
                    void switchBasketballTeamServer(bundle.room.id, 'red').catch((e) =>
                      showToast(formatBasketballErrorMessage(e))
                    )
                  }
                >
                  🔴 Kırmızı Takıma Geç
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {bundle.players.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 12,
                    border: `2px solid ${p.team === 'blue' ? '#3b82f6' : '#ef4444'}`,
                    background: '#f8fbff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={32} />
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.84rem' }}>{p.displayName}</strong>
                      <span style={{ fontSize: '0.72rem', color: '#475569' }}>
                        {p.team === 'blue' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım'}
                      </span>
                    </div>
                  </div>
                  <span style={{ fontSize: '0.76rem', fontWeight: 900, color: p.isReady ? '#16a34a' : '#f59e0b' }}>
                    {p.isReady ? '✓ Hazır' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="reka-bb-btn" style={{ flex: 1 }} onClick={() => setInviteOpen(true)}>
                <Send size={14} /> Arkadaş Davet
              </button>
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--yellow"
                style={{ flex: 1 }}
                onClick={() => {
                  const me = bundle.players.find((p) => p.id === myId);
                  void setBasketballReadyServer(bundle.room.id, !(me?.isReady ?? false));
                }}
              >
                Hazırım
              </button>
            </div>

            {isHost && (
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--primary"
                onClick={() =>
                  void startBasketballGameServer(bundle.room.id).catch((e) =>
                    showToast(formatBasketballErrorMessage(e))
                  )
                }
              >
                <Play size={16} /> Maçı Başlat
              </button>
            )}
          </div>
        </div>
      )}

      {/* ARKADAŞ DAVET MODALI */}
      {inviteOpen && (
        <div className="reka-bb-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="reka-bb-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>📩 Basketbola Davet Et</h3>
              <button type="button" className="reka-bb-btn" style={{ padding: 6 }} onClick={() => setInviteOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              placeholder="Kullanıcı adı ara..."
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
              style={{ padding: '10px 12px', borderRadius: 12, border: '2px solid #cbdcf3' }}
            />
            {inviteResults.map((u) => (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RekaAvatar src={u.avatar_url} displayName={u.display_name || u.username} username={u.username} size={32} />
                  <strong>@{u.username}</strong>
                </div>
                <button type="button" className="reka-bb-btn reka-bb-btn--blue" style={{ padding: '6px 10px' }} onClick={() => void sendFriendInvite(u)}>
                  Davet Et
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GRAFİK AYARLARI MODALI */}
      {settingsOpen && (
        <div className="reka-bb-modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="reka-bb-modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>⚙️ Grafik & Kontrol Ayarları</h3>
            <div className="reka-bb-pill-row">
              {(['low', 'medium', 'high', 'ultra'] as BasketballGraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`reka-bb-pill ${quality === q ? 'is-active' : ''}`}
                  onClick={() => setQuality(q)}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569' }}>
              PC Tuşları: WASD Hareket · Shift Sprint · Space Şut (Bas-Bırak) · F Smaç · E Pas · Q Alley-Oop · C/X/Z Özel Çalımlar · R Blok · T Top Çal · V Yetenek
            </p>
            <button type="button" className="reka-bb-btn reka-bb-btn--blue" onClick={() => setSettingsOpen(false)}>
              Kapat
            </button>
          </div>
        </div>
      )}

      {/* MAÇ SONU & MVP BOX SCORE EKRANI */}
      {phase === 'finished' && (
        <div className="reka-bb-modal-backdrop">
          <div className="reka-bb-modal">
            <div style={{ textAlign: 'center' }}>
              <Trophy size={42} color="#f59e0b" />
              <h2 style={{ margin: '6px 0 2px' }}>
                {mode === 'match_2v2'
                  ? blueScore >= redScore
                    ? '🔵 MAVİ TAKIM KAZANDI!'
                    : '🔴 KIRMIZI TAKIM KAZANDI!'
                  : '🏆 POTAYA ATIŞ TAMAMLANDI!'}
              </h2>
              {mode === 'match_2v2' && (
                <strong style={{ fontSize: '1.35rem', color: '#1d4ed8' }}>
                  {blueScore} — {redScore}
                </strong>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[...playersRef.current]
                .sort((a, b) => b.stats.points - a.stats.points)
                .map((p, idx) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: idx === 0 ? '#fef9c3' : '#f8fbff',
                      border: idx === 0 ? '2px solid #eab308' : '1.5px solid #cbdcf3',
                    }}
                  >
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.84rem' }}>
                        {idx === 0 ? '🏅 MVP · ' : ''}{p.displayName}
                      </strong>
                      <span style={{ fontSize: '0.7rem', color: '#475569' }}>
                        {p.stats.shotsMade}/{p.stats.shotsAttempted} Şut · {p.stats.assists} Ast · {p.stats.blocks} Blk · {p.stats.steals} Çal
                      </span>
                    </div>
                    <strong style={{ fontSize: '1.05rem', color: '#0d224a' }}>{p.stats.points}p</strong>
                  </div>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button type="button" className="reka-bb-btn reka-bb-btn--primary" onClick={() => void handleRestart()}>
                <RotateCcw size={15} /> Tekrar Oyna
              </button>
              <button type="button" className="reka-bb-btn" onClick={() => navigate('/games')}>
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
