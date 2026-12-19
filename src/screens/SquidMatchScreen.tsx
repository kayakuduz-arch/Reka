import { ArrowLeft, Copy, Play, RotateCcw, Send, Settings, Trophy, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { SquidScene3D, type SquidScene3DHandle } from '../games/squid/SquidScene3D';
import {
  DalgonaOverlay,
  DdakjiOverlay,
  GlassBridgeOverlay,
  MarblesOverlay,
  TugOfWarOverlay,
} from '../games/squid/SquidStageOverlays';
import {
  buildGlassBridge,
  buildSquidStageSequence,
  buildTournamentRoster,
  resolveStageBotSurvivors,
  type GlassBridgeStep,
} from '../games/squid/squidTournamentEngine';
import {
  SQUID_STAGE_META,
  formatPlayerNum,
  type DalgonaShape,
  type SquidBotDifficulty,
  type SquidContestant,
  type SquidGraphicsQuality,
  type SquidStageId,
} from '../games/squid/types';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import {
  advanceSquidStageServer,
  fetchSquidRoomBundle,
  finishSquidTournamentServer,
  formatSquidErrorMessage,
  joinSquidRoom,
  leaveSquidRoomServer,
  loadSquidAppearance,
  reportSquidPlayerStatusServer,
  setSquidReadyServer,
  startSquidTournamentServer,
  subscribeSquidRoomRealtime,
  type SquidRoomBundle,
} from '../services/squidService';
import type { ProfileSummary } from '../types/social';
import {
  enterLandscapeAllowBoth,
  lockLandscapeOrientation,
  lockPortraitOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import '../styles/squid.css';

const DALGONA_SHAPES: DalgonaShape[] = ['circle', 'triangle', 'star', 'umbrella'];

export function SquidMatchScreen() {
  const navigate = useNavigate();
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();

  const isOnline = Boolean(roomId || roomCode);
  const myId = user?.id || 'local_456';

  const offlineCap = Number(searchParams.get('capacity') || 50);
  const offlineDiff = (searchParams.get('difficulty') as SquidBotDifficulty) || 'normal';
  const offlineDdakji = searchParams.get('ddakji') !== '0';
  const watchOnlyBots = searchParams.get('spectatorBots') === '1';

  const [bundle, setBundle] = useState<SquidRoomBundle | null>(null);
  const [resolvedRoomId, setResolvedRoomId] = useState<string | null>(roomId || null);

  const includeDdakji = isOnline ? bundle?.room.include_ddakji ?? true : offlineDdakji;
  const stageSeq = useMemo(() => buildSquidStageSequence(includeDdakji), [includeDdakji]);

  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(isOnline);
  const [stage, setStage] = useState<SquidStageId>('dormitory');
  const [stageIdx, setStageIdx] = useState(0);
  const [dormCountdown, setDormCountdown] = useState(9);
  const [stageResultBanner, setStageResultBanner] = useState<{
    title: string;
    detail: string;
    survived: boolean;
    nextStage: SquidStageId | null;
  } | null>(null);

  const [quality, setQuality] = useState<SquidGraphicsQuality>(
    window.innerWidth <= 900 ? 'medium' : 'high'
  );
  const [isLandscapeUi, setIsLandscapeUi] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Stage-specific interactive state
  const [rlState, setRlState] = useState<{ light: 'green' | 'turning' | 'red'; timeLeft: number }>({
    light: 'green',
    timeLeft: 65,
  });
  const [dalgonaShape, setDalgonaShape] = useState<DalgonaShape>('star');
  const [ropeOffset, setRopeOffset] = useState(0); // -10 (Left wins) .. +10 (Right wins)
  const [bridgeSteps, setBridgeSteps] = useState<GlassBridgeStep[]>(() => buildGlassBridge(14, 456));
  const [myBridgeStep, setMyBridgeStep] = useState(-1);
  const [bridgeQueueIndex, setBridgeQueueIndex] = useState(0);
  const [championContestant, setChampionContestant] = useState<SquidContestant | null>(null);

  // Dormitory chat & invite modal
  const [dormChat, setDormChat] = useState<Array<{ senderName: string; number: number; text: string }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);

  const rosterRef = useRef<SquidContestant[]>([]);
  const sceneRef = useRef<SquidScene3DHandle | null>(null);
  const rtRef = useRef<ReturnType<typeof subscribeSquidRoomRealtime> | null>(null);
  const [rosterRev, setRosterRev] = useState(0);

  // Virtual Joystick state
  const joyOriginRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  const showToast = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((p) => (p === m ? null : p)), 3000);
  }, []);

  // Support both landscape & portrait (starts landscape on match!)
  useEffect(() => {
    void enterLandscapeAllowBoth();
    const onOri = () => setIsLandscapeUi(window.innerWidth >= window.innerHeight);
    window.addEventListener('resize', onOri);
    return () => {
      window.removeEventListener('resize', onOri);
      void restoreDefaultOrientation();
    };
  }, []);

  // Initialize Offline Bot Tournament Roster
  useEffect(() => {
    if (isOnline) return;
    const app = loadSquidAppearance();
    const humans = watchOnlyBots
      ? []
      : [
          {
            userId: myId,
            displayName: profile?.display_name || profile?.username || 'Sen',
            username: profile?.username || 'reka',
            avatarUrl: profile?.avatar_url || null,
            playerNumber: Math.min(456, offlineCap),
            faceModelId: app.face,
            hairStyleId: app.hair,
            isMe: true,
          },
        ];
    rosterRef.current = buildTournamentRoster({
      totalCapacity: offlineCap,
      humans,
      fillBots: true,
      difficulty: offlineDiff,
      seed: Date.now() % 100000,
    });
    setRosterRev((v) => v + 1);
  }, [isOnline, myId, offlineCap, offlineDiff, watchOnlyBots, profile?.display_name, profile?.username, profile?.avatar_url]);

  // Online Room Join + Refresh + Realtime Sync
  const refreshOnline = useCallback(
    async (rid: string) => {
      const b = await fetchSquidRoomBundle(rid);
      if (!b) return;
      setBundle(b);
      if (b.room.phase === 'lobby') {
        setOnlineLobbyOpen(true);
      } else {
        setOnlineLobbyOpen(false);
        if (rosterRef.current.length === 0) {
          rosterRef.current = buildTournamentRoster({
            totalCapacity: b.room.capacity,
            humans: b.players.map((rp) => ({
              userId: rp.user_id,
              displayName: rp.display_name,
              username: rp.username,
              avatarUrl: rp.avatar_url,
              playerNumber: rp.player_number,
              faceModelId: rp.face_model_id,
              hairStyleId: rp.hair_style_id,
              isMe: rp.user_id === myId,
            })),
            fillBots: b.room.fill_bots,
            difficulty: b.room.bot_difficulty,
            seed: b.room.stage_seed,
          });
          setRosterRev((v) => v + 1);
        }
        if (b.room.current_stage !== stage && b.room.current_stage !== 'dormitory') {
          setStage(b.room.current_stage);
          setStageIdx(b.room.stage_index);
        }
      }
    },
    [myId, stage]
  );

  useEffect(() => {
    if (!isOnline) return;
    let alive = true;
    const init = async () => {
      let rid = roomId || null;
      if (!rid && roomCode) {
        try {
          const joined = await joinSquidRoom({ roomCode });
          rid = joined.id;
        } catch (err) {
          showToast(formatSquidErrorMessage(err));
          navigate('/games/squid/new', { replace: true });
          return;
        }
      }
      if (!rid || !alive) return;
      setResolvedRoomId(rid);
      await refreshOnline(rid);

      rtRef.current?.unsubscribe();
      rtRef.current = subscribeSquidRoomRealtime({
        roomId: rid,
        onRoomUpdated: () => void refreshOnline(rid!),
        onRemotePose: (pose) => sceneRef.current?.applyRemotePose(pose),
        onDormChat: (m) => setDormChat((prev) => [...prev.slice(-14), m]),
      });
    };
    void init();
    return () => {
      alive = false;
      rtRef.current?.unsubscribe();
    };
  }, [isOnline, roomId, roomCode, navigate, refreshOnline, showToast]);

  // Helper: Position all alive contestants cleanly for each stage!
  const prepareStagePositions = useCallback((nextStage: SquidStageId) => {
    const alive = rosterRef.current.filter((c) => c.alive);
    alive.forEach((c) => {
      c.qualifiedCurrentStage = false;
      c.vx = 0;
      c.vy = 0;
      c.vz = 0;
      c.y = 0;
    });

    if (nextStage === 'dormitory') {
      alive.forEach((c, idx) => {
        const col = idx % 8;
        const row = Math.floor(idx / 8);
        c.x = (col - 3.5) * 1.9;
        c.z = (row - 2) * 1.9;
        c.yaw = Math.PI;
        c.anim = 'idle';
      });
    } else if (nextStage === 'red_light') {
      alive.forEach((c, idx) => {
        c.x = ((idx % 12) - 5.5) * 2.2;
        c.z = 5.2 + Math.floor(idx / 12) * 1.1;
        c.yaw = Math.PI;
        c.anim = 'idle';
      });
      setRlState({ light: 'green', timeLeft: 65 });
    } else if (nextStage === 'dalgona') {
      setDalgonaShape(DALGONA_SHAPES[Math.floor(Math.random() * DALGONA_SHAPES.length)]);
    } else if (nextStage === 'tug_of_war') {
      alive.forEach((c, idx) => {
        c.teamSide = idx % 2 === 0 ? 'left' : 'right';
      });
      setRopeOffset(0);
    } else if (nextStage === 'marbles') {
      alive.forEach((c) => {
        c.marblesCount = 10;
      });
    } else if (nextStage === 'glass_bridge') {
      const steps = buildGlassBridge(14, Date.now() % 10000);
      setBridgeSteps(steps);
      sceneRef.current?.updateBridgeSteps(steps);
      // Assign queue order; put player near middle so they can observe prior clues!
      const ordered = [...alive];
      const meIdx = ordered.findIndex((c) => c.isMe);
      if (meIdx >= 0 && ordered.length > 3) {
        const [meObj] = ordered.splice(meIdx, 1);
        ordered.splice(Math.min(3, ordered.length), 0, meObj);
      }
      ordered.forEach((c, idx) => {
        c.bridgeOrder = idx + 1;
        c.bridgeStep = -1;
        c.x = (idx % 3 - 1) * 1.2;
        c.z = 3.8 + Math.floor(idx / 3) * 0.9;
        c.yaw = Math.PI;
      });
      setMyBridgeStep(-1);
      setBridgeQueueIndex(0);
    } else if (nextStage === 'squid_final') {
      // Strictly Final 2 survivors!
      const finalists = alive.slice(0, 2);
      alive.slice(2).forEach((extra) => {
        extra.alive = false;
        extra.eliminatedAtStage = 'glass_bridge';
      });
      if (finalists[0]) {
        finalists[0].x = 0;
        finalists[0].z = 5.4;
        finalists[0].yaw = Math.PI;
      }
      if (finalists[1]) {
        finalists[1].x = 0;
        finalists[1].z = -2.2;
        finalists[1].yaw = 0;
      }
    }
    setRosterRev((v) => v + 1);
  }, []);

  // Enter next stage via Iconic Pastel Pink Staircase Transition!
  const enterStageWithStaircase = useCallback(
    (targetStage: SquidStageId, nextIndex: number) => {
      setStageResultBanner(null);
      setStage('staircase');
      window.setTimeout(() => {
        prepareStagePositions(targetStage);
        setStage(targetStage);
        setStageIdx(nextIndex);
        if (isOnline && resolvedRoomId && bundle?.room.host_id === myId) {
          const aliveCnt = rosterRef.current.filter((c) => c.alive).length;
          void advanceSquidStageServer({
            roomId: resolvedRoomId,
            nextStage: targetStage,
            stageIndex: nextIndex,
            aliveCount: aliveCnt,
            eliminatedCount: rosterRef.current.length - aliveCnt,
          });
        }
      }, 2400);
    },
    [prepareStagePositions, isOnline, resolvedRoomId, bundle?.room.host_id, myId]
  );

  // Dormitory auto-countdown into next stage in strict sequence
  useEffect(() => {
    if (onlineLobbyOpen || stage !== 'dormitory' || stageResultBanner) return;
    setDormCountdown(8);
    const iv = window.setInterval(() => {
      setDormCountdown((t) => {
        if (t <= 1) {
          window.clearInterval(iv);
          const nextTarget = stageSeq[stageIdx] || 'squid_final';
          enterStageWithStaircase(nextTarget, stageIdx);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [onlineLobbyOpen, stage, stageIdx, stageSeq, stageResultBanner, enterStageWithStaircase]);

  // Complete a Stage -> Return to Dormitory with Result Summary (or crown Champion!)
  const completeCurrentStage = useCallback(
    (playerSurvived: boolean, detail: string) => {
      const curStage = stage;
      const me = rosterRef.current.find((c) => c.isMe);
      if (me && !playerSurvived && curStage !== 'ddakji') {
        me.alive = false;
        me.eliminatedAtStage = curStage;
      } else if (me && playerSurvived) {
        me.qualifiedCurrentStage = true;
      }

      if (isOnline && resolvedRoomId && me) {
        void reportSquidPlayerStatusServer(resolvedRoomId, me.alive, playerSurvived, curStage);
      }

      resolveStageBotSurvivors(rosterRef.current, curStage, Date.now() % 9999);

      // Ensure at least 2 survivors remain before Squid Final!
      const aliveNow = rosterRef.current.filter((c) => c.alive);
      if (curStage !== 'squid_final' && aliveNow.length < 2 && rosterRef.current.length >= 2) {
        const fallback = rosterRef.current.find((c) => !c.alive && !c.isMe);
        if (fallback) fallback.alive = true;
      }

      const nextIdx = stageIdx + 1;
      const nextStage = stageSeq[nextIdx] || null;
      setStageIdx(nextIdx);
      setRosterRev((v) => v + 1);

      if (!nextStage || curStage === 'squid_final') {
        const winner = rosterRef.current.find((c) => c.alive) || rosterRef.current[0];
        setChampionContestant(winner || null);
        setStage('champion');
        if (isOnline && resolvedRoomId && bundle?.room.host_id === myId && winner) {
          void finishSquidTournamentServer({
            roomId: resolvedRoomId,
            winnerUserId: winner.userId,
            winnerNumber: winner.playerNumber,
            stagesCompleted: stageSeq.length,
            results: rosterRef.current
              .filter((c) => c.isHuman && c.userId)
              .map((c) => ({
                user_id: c.userId!,
                player_number: c.playerNumber,
                display_name: c.displayName,
                survived_stages: c.alive ? stageSeq.length : stageIdx,
                won: c.id === winner.id,
              })),
          });
        }
        return;
      }

      // Return to Dormitory between every stage!
      prepareStagePositions('dormitory');
      setStage('dormitory');
      setStageResultBanner({
        title:
          curStage === 'ddakji'
            ? playerSurvived
              ? '🟥 DDAKJI KAZANILDI! (+Avantaj)'
              : '🟥 DDAKJI TAMAMLANDI'
            : playerSurvived
              ? '✅ ETABI GEÇTİN!'
              : '❌ ELENDİN (Seyirci Modu)',
        detail,
        survived: playerSurvived,
        nextStage,
      });
    },
    [stage, stageIdx, stageSeq, isOnline, resolvedRoomId, bundle?.room.host_id, myId, prepareStagePositions]
  );

  // Tug of War live rope physics loop (bot opponents continuously pull against player's team!)
  useEffect(() => {
    if (stage !== 'tug_of_war') return;
    const me = rosterRef.current.find((c) => c.isMe);
    const mySide = me?.teamSide || 'left';
    let ended = false;
    const iv = window.setInterval(() => {
      setRopeOffset((prev) => {
        if (ended) return prev;
        // Opponent bots pull opposite direction steadily
        const oppPull = (mySide === 'left' ? 1 : -1) * (0.28 + Math.random() * 0.22);
        const allyAssist = (mySide === 'left' ? -1 : 1) * (0.12 + Math.random() * 0.14);
        const next = prev + oppPull + allyAssist;
        sceneRef.current?.setRopeOffset(next);
        if (next <= -9.5 || next >= 9.5) {
          ended = true;
          const winnerSide: 'left' | 'right' = next <= -9.5 ? 'left' : 'right';
          rosterRef.current.forEach((c) => {
            if (c.alive && c.teamSide && c.teamSide !== winnerSide) {
              c.alive = false;
              c.eliminatedAtStage = 'tug_of_war';
            }
          });
          const iWon = !me || !me.alive || me.teamSide === winnerSide;
          window.setTimeout(
            () =>
              completeCurrentStage(
                iWon,
                winnerSide === 'left' ? 'Sol Takım halatı çekip kazandı!' : 'Sağ Takım halatı çekip kazandı!'
              ),
            700
          );
        }
        return next;
      });
    }, 180);
    return () => window.clearInterval(iv);
  }, [stage, completeCurrentStage]);

  // Glass Bridge Bot Queue Step Simulation (Bots ahead test & shatter glass, leaving clues!)
  useEffect(() => {
    if (stage !== 'glass_bridge') return;
    const aliveOrdered = rosterRef.current
      .filter((c) => c.alive)
      .sort((a, b) => a.bridgeOrder - b.bridgeOrder);
    const activeWalker = aliveOrdered[bridgeQueueIndex];
    if (!activeWalker || activeWalker.isMe) return;

    const iv = window.setTimeout(() => {
      const nextStepIdx = activeWalker.bridgeStep + 1;
      if (nextStepIdx >= bridgeSteps.length) {
        activeWalker.qualifiedCurrentStage = true;
        activeWalker.z = -bridgeSteps.length * 2.2 - 3.0;
        setBridgeQueueIndex((q) => q + 1);
        return;
      }
      const st = bridgeSteps[nextStepIdx];
      // Smart Bot Memory: if safe panel already revealed, remembers based on memoryAccuracy!
      let pick: 'left' | 'right';
      if (st.revealedSafe && Math.random() < activeWalker.ai.memoryAccuracy) {
        pick = st.safeSide;
      } else if (st.leftBroken) {
        pick = 'right';
      } else if (st.rightBroken) {
        pick = 'left';
      } else {
        pick = Math.random() < 0.5 ? 'left' : 'right';
      }

      const copy = bridgeSteps.map((s) => ({ ...s }));
      if (pick === st.safeSide) {
        copy[nextStepIdx].revealedSafe = true;
        activeWalker.bridgeStep = nextStepIdx;
        activeWalker.x = pick === 'left' ? -1.25 : 1.25;
        activeWalker.z = -nextStepIdx * 2.2 - 1.2;
      } else {
        if (pick === 'left') copy[nextStepIdx].leftBroken = true;
        else copy[nextStepIdx].rightBroken = true;
        copy[nextStepIdx].revealedSafe = true;
        activeWalker.alive = false;
        activeWalker.eliminatedAtStage = 'glass_bridge';
        activeWalker.y = -6;
        setBridgeQueueIndex((q) => q + 1);
      }
      setBridgeSteps(copy);
      sceneRef.current?.updateBridgeSteps(copy);
      setRosterRev((v) => v + 1);
    }, 900);

    return () => window.clearTimeout(iv);
  }, [stage, bridgeQueueIndex, bridgeSteps]);

  // Friend search for DM invites
  useEffect(() => {
    if (!inviteOpen || !inviteQuery.trim()) {
      setInviteResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then(setInviteResults).catch(() => {});
    }, 240);
    return () => window.clearTimeout(t);
  }, [inviteOpen, inviteQuery, myId]);

  const sendFriendInvite = async (target: ProfileSummary) => {
    if (!user || !bundle?.room) return;
    try {
      const convId = await createOrGetDirectConversation(target.id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `○△□ @${profile?.username || 'reka'} seni Squid Game Sezon 1 (${bundle.room.capacity} Kişilik Turnuva) odasına (#${bundle.room.room_code}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'squid_invite',
            roomId: bundle.room.id,
            roomCode: bundle.room.room_code,
            capacity: bundle.room.capacity,
            humanCount: bundle.players.length,
            hostName: profile?.display_name || profile?.username || 'Reka',
            inviterId: user.id,
            inviterUsername: profile?.username || 'reka',
          },
        },
      });
      showToast(`@${target.username} davet edildi!`);
    } catch (err) {
      showToast(formatSquidErrorMessage(err));
    }
  };

  const me = rosterRef.current.find((c) => c.isMe);
  const aliveList = rosterRef.current.filter((c) => c.alive);
  const eliminatedCount = rosterRef.current.length - aliveList.length;
  const stageMeta = SQUID_STAGE_META[stage];
  const isHost = !isOnline || bundle?.room.host_id === myId;
  const marblesOpponent =
    aliveList.find((c) => !c.isMe) || rosterRef.current.find((c) => !c.isMe) || rosterRef.current[0];

  const aliveBridgeOrdered = aliveList.sort((a, b) => a.bridgeOrder - b.bridgeOrder);
  const isMyBridgeTurn = Boolean(me && me.alive && aliveBridgeOrdered[bridgeQueueIndex]?.id === me.id);
  const showJoystick = stage === 'dormitory' || stage === 'red_light' || stage === 'squid_final';
  void rosterRev;

  return (
    <div className="reka-sq-shell">
      {/* FULL 3D SQUID GAME WORLD */}
      <SquidScene3D
        ref={sceneRef}
        stage={stage}
        quality={quality}
        contestants={rosterRef.current}
        myId={myId}
        active={!onlineLobbyOpen && !stageResultBanner && stage !== 'champion'}
        isOnline={isOnline}
        isHost={isHost}
        bridgeSteps={bridgeSteps}
        ropeOffset={ropeOffset}
        onRedLightStateChange={setRlState}
        onPlayerQualified={(cid) => {
          if (cid === myId) {
            completeCurrentStage(true, 'Kırmızı Işık, Yeşil Işık bitiş çizgisini güvenle geçtin!');
          }
        }}
        onPlayerEliminated={(cid, reason) => {
          if (cid === myId) {
            completeCurrentStage(false, reason);
          }
        }}
        onSquidFinalWinner={(winnerId, reason) => {
          const w = rosterRef.current.find((c) => c.id === winnerId) || me || rosterRef.current[0];
          rosterRef.current.forEach((c) => {
            if (c.id !== w?.id) c.alive = false;
          });
          setChampionContestant(w || null);
          completeCurrentStage(winnerId === myId, reason);
        }}
        onBroadcastMyPose={(p) => rtRef.current?.broadcastPose(p)}
      />

      {/* TOP HUD */}
      <div className="reka-sq-hud-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="reka-sq-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              if (isOnline && resolvedRoomId) void leaveSquidRoomServer(resolvedRoomId);
              navigate('/games');
            }}
          >
            <ArrowLeft size={14} /> Çık
          </button>
          <span className="reka-sq-pill reka-sq-pill--pink">
            {stageMeta.numberLabel} · {stageMeta.title}
          </span>
          {me && (
            <span className="reka-sq-pill reka-sq-pill--teal">
              #{formatPlayerNum(me.playerNumber)} {me.alive ? '● HAYATTA' : '✕ ELENDİ'}
            </span>
          )}
          <span className="reka-sq-pill">
            👥 Kalan: {aliveList.length}/{rosterRef.current.length}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className="reka-sq-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              if (isLandscapeUi) {
                setIsLandscapeUi(false);
                void lockPortraitOrientation();
              } else {
                setIsLandscapeUi(true);
                void lockLandscapeOrientation();
              }
            }}
          >
            🔄 {isLandscapeUi ? 'Dikey' : 'Yatay'}
          </button>
          <button
            type="button"
            className="reka-sq-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={14} />
          </button>
        </div>
      </div>

      {/* RED LIGHT / GREEN LIGHT LIVE INDICATOR */}
      {stage === 'red_light' && !onlineLobbyOpen && (
        <div
          className="reka-sq-light-banner"
          style={{
            background:
              rlState.light === 'green'
                ? '#16a34a'
                : rlState.light === 'turning'
                  ? '#ca8a04'
                  : '#dc2626',
          }}
        >
          {rlState.light === 'green'
            ? `🟢 YEŞİL IŞIK — KOŞ! (${rlState.timeLeft}s)`
            : rlState.light === 'turning'
              ? `🟡 BEBEK DÖNÜYOR — DUR!`
              : `🔴 KIRMIZI IŞIK — HAREKET ETME! (${rlState.timeLeft}s)`}
        </div>
      )}

      {/* DORMITORY GUARD ANNOUNCEMENT & NEXT STAGE COUNTDOWN */}
      {stage === 'dormitory' && !onlineLobbyOpen && !stageResultBanner && (
        <div
          className="reka-sq-light-banner"
          style={{ background: 'rgba(13,20,29,0.92)', borderColor: '#e11d64', fontSize: '0.82rem' }}
        >
          □ YATAKHANE · Sonraki Oyun: {SQUID_STAGE_META[stageSeq[stageIdx] || 'squid_final'].title} ({dormCountdown}s)
        </div>
      )}

      {/* STAIRCASE TRANSITION BANNER */}
      {stage === 'staircase' && (
        <div className="reka-sq-light-banner" style={{ background: '#e11d64' }}>
          ○ △ □ Görevliler eşliğinde sonraki oyun alanına geçiliyor...
        </div>
      )}

      {/* DORMITORY LIVE CHAT BAR */}
      {stage === 'dormitory' && !onlineLobbyOpen && !stageResultBanner && (
        <div
          style={{
            position: 'absolute',
            right: 12,
            bottom: 14,
            width: 240,
            background: 'rgba(13,20,29,0.88)',
            border: '1.5px solid rgba(255,255,255,0.22)',
            borderRadius: 14,
            padding: 8,
            zIndex: 25,
          }}
        >
          <div style={{ maxHeight: 74, overflowY: 'auto', fontSize: '0.7rem', marginBottom: 6 }}>
            {dormChat.length === 0 ? (
              <span style={{ color: '#94a3b8' }}>Yatakhane sohbeti...</span>
            ) : (
              dormChat.map((m, i) => (
                <div key={i}>
                  <strong style={{ color: '#5eead4' }}>#{formatPlayerNum(m.number)}:</strong> {m.text}
                </div>
              ))
            )}
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <input
              type="text"
              placeholder="Sohbet et..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                fontSize: '0.74rem',
              }}
            />
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              style={{ padding: '5px 9px', fontSize: '0.72rem' }}
              onClick={() => {
                if (!chatInput.trim()) return;
                const msg = {
                  senderName: profile?.display_name || 'Oyuncu',
                  number: me?.playerNumber || 456,
                  text: chatInput.trim(),
                };
                setDormChat((p) => [...p.slice(-14), msg]);
                rtRef.current?.broadcastDormChat(msg);
                setChatInput('');
              }}
            >
              Gönder
            </button>
          </div>
        </div>
      )}

      {/* VIRTUAL JOYSTICK FOR FREE 3D MOVEMENT STAGES (Dormitory, Red Light, Squid Final) */}
      {showJoystick && !onlineLobbyOpen && !stageResultBanner && (
        <div className="reka-sq-controls-row">
          <div
            className="reka-sq-joy"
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
              const o = joyOriginRef.current;
              if (!o || o.id !== e.pointerId) return;
              const maxR = 40;
              const dx = e.clientX - o.cx;
              const dy = e.clientY - o.cy;
              const d = Math.hypot(dx, dy);
              const c = Math.min(maxR, d);
              const nx = d > 1 ? (dx / d) * c : 0;
              const ny = d > 1 ? (dy / d) * c : 0;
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
              className="reka-sq-joy-knob"
              style={{
                transform: `translate(calc(-50% + ${knobPos.x}px), calc(-50% + ${knobPos.y}px))`,
              }}
            />
          </div>

          {stage === 'squid_final' && (
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              style={{ height: 64, minWidth: 112 }}
              onClick={() => sceneRef.current?.triggerAction()}
            >
              💥 İT / HAMLE
            </button>
          )}
        </div>
      )}

      {/* STAGE-SPECIFIC INTERACTIVE OVERLAYS */}
      {!onlineLobbyOpen && !stageResultBanner && stage === 'ddakji' && (
        <DdakjiOverlay
          onThrow={(pw, acc, fl) => sceneRef.current?.triggerDdakjiThrow(pw, acc, fl)}
          onComplete={(won) => {
            if (me) me.ddakjiBonus = won;
            completeCurrentStage(won, won ? 'Ddakji kazanıldı! Dalgona etabında +12sn bonus kazandın.' : 'Ana turnuvaya geçiliyor.');
          }}
        />
      )}

      {!onlineLobbyOpen && !stageResultBanner && stage === 'dalgona' && me?.alive && (
        <DalgonaOverlay
          shape={dalgonaShape}
          hasDdakjiBonus={Boolean(me.ddakjiBonus)}
          onSuccess={() => completeCurrentStage(true, 'Şekli kırmadan mükemmel şekilde çıkardın!')}
          onBreak={(reason) => completeCurrentStage(false, reason)}
        />
      )}

      {!onlineLobbyOpen && !stageResultBanner && stage === 'tug_of_war' && me?.alive && (
        <TugOfWarOverlay
          ropeOffset={ropeOffset}
          myTeamSide={me.teamSide || 'left'}
          onPullBoost={(force) => {
            const dir = (me.teamSide || 'left') === 'left' ? -1 : 1;
            setRopeOffset((prev) => {
              const n = prev + dir * force;
              sceneRef.current?.setRopeOffset(n);
              return n;
            });
          }}
        />
      )}

      {!onlineLobbyOpen && !stageResultBanner && stage === 'marbles' && me?.alive && marblesOpponent && (
        <MarblesOverlay
          opponent={marblesOpponent}
          onWin={() => completeCurrentStage(true, 'Rakibinin tüm 10 misketini kazanarak bir üst tura geçtin!')}
          onLose={() => completeCurrentStage(false, 'Tüm misketlerini kaybettin!')}
        />
      )}

      {!onlineLobbyOpen && !stageResultBanner && stage === 'glass_bridge' && me?.alive && (
        <GlassBridgeOverlay
          steps={bridgeSteps}
          myStep={myBridgeStep}
          myOrder={me.bridgeOrder || 1}
          canStepNow={isMyBridgeTurn}
          onStep={(side) => {
            const nextIdx = myBridgeStep + 1;
            if (nextIdx >= bridgeSteps.length) {
              completeCurrentStage(true, 'Cam Köprünün tamamını sağ salim geçtin!');
              return;
            }
            const copy = bridgeSteps.map((s) => ({ ...s }));
            const st = copy[nextIdx];
            if (side === st.safeSide) {
              st.revealedSafe = true;
              setBridgeSteps(copy);
              sceneRef.current?.updateBridgeSteps(copy);
              setMyBridgeStep(nextIdx);
              me.bridgeStep = nextIdx;
              me.x = side === 'left' ? -1.25 : 1.25;
              me.z = -nextIdx * 2.2 - 1.2;
              if (nextIdx >= bridgeSteps.length - 1) {
                window.setTimeout(() => completeCurrentStage(true, 'Cam Köprüyü geçerek Finale yükseldin!'), 650);
              }
            } else {
              if (side === 'left') st.leftBroken = true;
              else st.rightBroken = true;
              st.revealedSafe = true;
              setBridgeSteps(copy);
              sceneRef.current?.updateBridgeSteps(copy);
              me.y = -6;
              window.setTimeout(() => completeCurrentStage(false, 'Kırılabilir cama bastın ve elendin!'), 650);
            }
          }}
          onWait={() => setBridgeQueueIndex((q) => (q + 1) % Math.max(1, aliveBridgeOrdered.length))}
        />
      )}

      {/* SPECTATOR ADVANCE BUTTON WHEN PLAYER ALREADY ELIMINATED */}
      {!onlineLobbyOpen && !stageResultBanner && me && !me.alive && stage !== 'dormitory' && stage !== 'staircase' && stage !== 'champion' && (
        <div className="reka-sq-overlay-bottom">
          <div className="reka-sq-panel" style={{ maxWidth: 340, textAlign: 'center' }}>
            <strong>👁️ SEYİRCİ MODU</strong>
            <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
              Bu etaptan elendin. Turnuvanın geri kalanını hızlandırıp izleyebilirsin.
            </span>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              onClick={() => completeCurrentStage(false, 'Seyirci modu — sonraki tura geçildi.')}
            >
              Sonraki Etaba Geç ➡️
            </button>
          </div>
        </div>
      )}

      {/* STAGE RESULT SUMMARY MODAL (Between Every Stage!) */}
      {stageResultBanner && (
        <div className="reka-sq-center-modal">
          <div className="reka-sq-panel" style={{ textAlign: 'center' }}>
            <h2 style={{ margin: 0, color: stageResultBanner.survived ? '#4ade80' : '#f87171' }}>
              {stageResultBanner.title}
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#e2e8f0' }}>{stageResultBanner.detail}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ padding: 10, borderRadius: 12, background: 'rgba(12,107,88,0.4)' }}>
                <span style={{ display: 'block', fontSize: '0.72rem' }}>Kalan Oyuncu</span>
                <strong style={{ fontSize: '1.25rem', color: '#5eead4' }}>{aliveList.length}</strong>
              </div>
              <div style={{ padding: 10, borderRadius: 12, background: 'rgba(225,29,100,0.35)' }}>
                <span style={{ display: 'block', fontSize: '0.72rem' }}>Elenen Oyuncu</span>
                <strong style={{ fontSize: '1.25rem', color: '#fda4af' }}>{eliminatedCount}</strong>
              </div>
            </div>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              onClick={() => setStageResultBanner(null)}
            >
              Yatakhaneye Dön ({stageResultBanner.nextStage ? SQUID_STAGE_META[stageResultBanner.nextStage].title : 'Final'})
            </button>
          </div>
        </div>
      )}

      {/* ONLINE 20+ PLAYER TOURNAMENT LOBBY */}
      {isOnline && onlineLobbyOpen && bundle?.room && (
        <div className="reka-sq-center-modal">
          <div className="reka-sq-panel" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>○ △ □ Turnuva Lobisi</h2>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                  Kapasite: {bundle.room.capacity} · {bundle.room.fill_bots ? 'Eksikler Botla Dolar' : 'Tamamen Gerçek Oyuncular'}
                </span>
              </div>
              <button
                type="button"
                className="reka-sq-btn reka-sq-btn--pink"
                style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                onClick={() => {
                  void navigator.clipboard?.writeText(bundle.room.room_code);
                  showToast(`Oda kodu kopyalandı: ${bundle.room.room_code}`);
                }}
              >
                <Copy size={13} /> {bundle.room.room_code}
              </button>
            </div>

            {/* Live 20+ Real Human Player Requirement Counter! */}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: bundle.players.length >= 20 ? 'rgba(22,163,74,0.28)' : 'rgba(225,29,100,0.25)',
                border: `1.5px solid ${bundle.players.length >= 20 ? '#4ade80' : '#fda4af'}`,
                fontSize: '0.8rem',
                fontWeight: 800,
              }}
            >
              <Users size={15} style={{ verticalAlign: 'middle' }} /> Canlı Gerçek Oyuncu:{' '}
              <strong>{bundle.players.length} / 20 Minimum</strong> (Maks {bundle.room.capacity})
              {bundle.players.length < 20 && (
                <div style={{ fontSize: '0.72rem', color: '#fde68a', marginTop: 3 }}>
                  Gerçek çok oyunculu turnuvayı başlatmak için en az 20 gerçek oyuncu bekleniyor!
                </div>
              )}
            </div>

            <div style={{ maxHeight: 160, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {bundle.players.map((p) => (
                <div
                  key={p.user_id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 9px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RekaAvatar src={p.avatar_url} displayName={p.display_name} username={p.username} size={28} />
                    <strong style={{ fontSize: '0.8rem' }}>
                      #{formatPlayerNum(p.player_number)} {p.display_name}
                    </strong>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: p.is_ready ? '#4ade80' : '#fde047' }}>
                    {p.is_ready ? '✓ Hazır' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="reka-sq-btn" style={{ flex: 1 }} onClick={() => setInviteOpen(true)}>
                <Send size={14} /> Arkadaş Davet Et
              </button>
              <button
                type="button"
                className="reka-sq-btn reka-sq-btn--teal"
                style={{ flex: 1 }}
                onClick={() => {
                  const mine = bundle.players.find((p) => p.user_id === myId);
                  void setSquidReadyServer(bundle.room.id, !(mine?.is_ready ?? false));
                }}
              >
                Hazırım
              </button>
            </div>

            {isHost && (
              <button
                type="button"
                className="reka-sq-btn reka-sq-btn--pink"
                disabled={bundle.players.length < 20}
                onClick={() =>
                  void startSquidTournamentServer(bundle.room.id).catch((err) =>
                    showToast(formatSquidErrorMessage(err))
                  )
                }
              >
                <Play size={16} />
                <span>
                  {bundle.players.length >= 20
                    ? 'Turnuvayı Başlat!'
                    : `Başlatmak İçin ${20 - bundle.players.length} Oyuncu Daha Gerekli`}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* CHAMPION FINAL VICTORY SCREEN */}
      {stage === 'champion' && (
        <div className="reka-sq-center-modal">
          <div className="reka-sq-panel" style={{ textAlign: 'center' }}>
            <Trophy size={48} color="#fde047" style={{ margin: '0 auto' }} />
            <h2 style={{ margin: '4px 0', color: '#fde047' }}>
              🏆 TURNUVA ŞAMPİYONU: #{formatPlayerNum(championContestant?.playerNumber || 456)}
            </h2>
            <p style={{ margin: 0, fontSize: '0.9rem' }}>
              {championContestant?.displayName || 'Son Hayatta Kalan'} tüm 6 etabı aşarak büyük ödülü kazandı!
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="reka-sq-btn reka-sq-btn--pink"
                onClick={() => navigate('/games/squid/new')}
              >
                <RotateCcw size={15} /> Yeni Turnuva
              </button>
              <button type="button" className="reka-sq-btn" onClick={() => navigate('/games')}>
                Oyun Merkezi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVITE & SETTINGS MODALS */}
      {inviteOpen && (
        <div className="reka-sq-center-modal" onClick={() => setInviteOpen(false)}>
          <div className="reka-sq-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>📩 Turnuvaya Davet Et</h3>
              <button type="button" className="reka-sq-btn" style={{ padding: 6 }} onClick={() => setInviteOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              placeholder="Kullanıcı adı ara..."
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
              style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.08)', color: '#fff' }}
            />
            {inviteResults.map((u) => (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RekaAvatar src={u.avatar_url} displayName={u.display_name || u.username} username={u.username} size={30} />
                  <strong>@{u.username}</strong>
                </div>
                <button type="button" className="reka-sq-btn reka-sq-btn--pink" style={{ padding: '6px 10px' }} onClick={() => void sendFriendInvite(u)}>
                  Davet Et
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="reka-sq-center-modal" onClick={() => setSettingsOpen(false)}>
          <div className="reka-sq-panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>⚙️ Grafik Kalitesi</h3>
            <div className="reka-sq-option-row">
              {(['low', 'medium', 'high', 'ultra'] as SquidGraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`reka-sq-chip ${quality === q ? 'is-active' : ''}`}
                  onClick={() => setQuality(q)}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#94a3b8' }}>
              {stageMeta.instruction}
            </p>
            <button type="button" className="reka-sq-btn reka-sq-btn--teal" onClick={() => setSettingsOpen(false)}>
              Kapat
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="reka-sq-light-banner" style={{ top: 112, background: '#e11d64', fontSize: '0.8rem' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
