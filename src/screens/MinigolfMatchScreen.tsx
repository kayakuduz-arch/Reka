import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Eye,
  Flag,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  Target,
  Trophy,
  UserX,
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
import { getMinigolfThemeSpec } from '../games/minigolf/minigolfCatalog';
import { buildCourseHoleIds, getHoleById } from '../games/minigolf/minigolfCourses';
import { createTeeBallState, selectNextTurnPlayer } from '../games/minigolf/minigolfPhysics';
import {
  MinigolfScene3D,
  type MinigolfScene3DHandle,
  type MinigolfShotResolution,
} from '../games/minigolf/MinigolfScene3D';
import { minigolfSound } from '../games/minigolf/minigolfSoundEngine';
import {
  getGolfScoreTerm,
  PLAYER_BALL_COLORS,
  type MinigolfCourseSelection,
  type MinigolfGraphicsQuality,
  type MinigolfHoleCount,
  type MinigolfPlayerEntity,
} from '../games/minigolf/types';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import {
  fetchMinigolfRoomBundle,
  formatMinigolfErrorMessage,
  joinMinigolfRoom,
  kickMinigolfPlayerServer,
  leaveMinigolfRoomServer,
  loadLocalMinigolfCosmetics,
  restartMinigolfMatchServer,
  sendMinigolfHeartbeat,
  setMinigolfReadyServer,
  startMinigolfGameServer,
  submitMinigolfShotServer,
  subscribeMinigolfRoomRealtime,
  type MinigolfRealtimeHandle,
  type MinigolfRoomBundle,
} from '../services/minigolfService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';
import '../styles/minigolf.css';

export function MinigolfMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const myId = user?.id || 'local_me';
  const myUsername = profile?.username || 'reka';
  const myDisplayName = profile?.display_name || profile?.username || 'Oyuncu';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const isOnline = Boolean(roomId || roomCode);

  const practiceCfg = useMemo(() => {
    const course = (searchParams.get('course') as MinigolfCourseSelection) || 'grand_tour';
    const holes: MinigolfHoleCount = Number(searchParams.get('holes') || '9') === 18 ? 18 : 9;
    return { course, holes, holeIds: buildCourseHoleIds(course, holes) };
  }, [searchParams]);

  const sceneRef = useRef<MinigolfScene3DHandle | null>(null);
  const realtimeRef = useRef<MinigolfRealtimeHandle | null>(null);
  const lastPlayedShotSeqRef = useRef<number>(0);

  // Online multiplayer state
  const [bundle, setBundle] = useState<MinigolfRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(isOnline);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  // Solo practice state
  const [soloHoleIdx, setSoloHoleIdx] = useState(0);
  const [soloFinished, setSoloFinished] = useState(false);
  const [soloPlayers, setSoloPlayers] = useState<MinigolfPlayerEntity[]>(() => {
    const firstHole = getHoleById(practiceCfg.holeIds[0]);
    return [
      {
        id: myId,
        seatIndex: 0,
        username: myUsername,
        displayName: myDisplayName,
        avatarUrl: myAvatarUrl,
        color: PLAYER_BALL_COLORS[0],
        cosmetics: loadLocalMinigolfCosmetics(),
        isHost: true,
        isReady: true,
        online: true,
        totalStrokes: 0,
        holeScores: [],
        holesInOne: 0,
        ball: createTeeBallState(firstHole, 0),
      },
    ];
  });

  // Shared HUD & control state
  const [aimAngle, setAimAngle] = useState(0);
  const [aimPower, setAimPower] = useState(0.55);
  const [isShotInProgress, setIsShotInProgress] = useState(false);
  const [showAimLine, setShowAimLine] = useState(true);
  const [camMode, setCamMode] = useState<'follow' | 'overview'>('follow');
  const [quality, setQuality] = useState<MinigolfGraphicsQuality>('high');
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showScorecard, setShowScorecard] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [callout, setCallout] = useState<{ text: string; color: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  const flashCallout = useCallback((text: string, color = '#ffe14d') => {
    setCallout({ text, color });
    window.setTimeout(() => setCallout((prev) => (prev?.text === text ? null : prev)), 2200);
  }, []);

  const refreshOnlineBundle = useCallback(async (targetId: string) => {
    const next = await fetchMinigolfRoomBundle(targetId);
    if (!next) {
      setErrorMsg('Mini Golf odası bulunamadı veya kapatıldı.');
      return;
    }
    setBundle(next);

    // If another player shot while we missed broadcast, keep shot_seq synced
    if (next.room.shot_seq > lastPlayedShotSeqRef.current) {
      lastPlayedShotSeqRef.current = next.room.shot_seq;
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    let hb = 0;

    const init = async () => {
      try {
        let resolvedId = roomId || '';
        if (roomCode) {
          const joined = await joinMinigolfRoom({ roomCode });
          resolvedId = joined.id;
        } else if (resolvedId) {
          await joinMinigolfRoom({ roomId: resolvedId }).catch(() => {});
        }
        if (!active || !resolvedId) return;

        await refreshOnlineBundle(resolvedId);
        if (!active) return;
        setLoadingOnline(false);

        realtimeRef.current = subscribeMinigolfRoomRealtime({
          roomId: resolvedId,
          onRoomUpdated: () => {
            void refreshOnlineBundle(resolvedId);
          },
          onRemoteShotStart: (payload) => {
            if (payload.userId !== myId && payload.shotSeq > lastPlayedShotSeqRef.current) {
              lastPlayedShotSeqRef.current = payload.shotSeq;
              setIsShotInProgress(true);
              sceneRef.current?.executePutt(payload.userId, payload.angle, payload.power, payload.clockSec);
            }
          },
          onStatusChange: (ok) => setConnected(ok),
        });

        hb = window.setInterval(() => {
          void sendMinigolfHeartbeat(resolvedId).catch(() => {});
        }, 14_000);
      } catch (e) {
        if (!active) return;
        setErrorMsg(formatMinigolfErrorMessage(e));
        setLoadingOnline(false);
      }
    };

    void init();
    return () => {
      active = false;
      if (hb) window.clearInterval(hb);
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
      minigolfSound.stopRollLoop();
      minigolfSound.stopAmbient();
    };
  }, [isOnline, roomId, roomCode, myId, refreshOnlineBundle]);

  useEffect(() => {
    if (!showInviteModal || !myId) return;
    const t = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then((res) => setInviteResults(res.slice(0, 10)));
    }, 220);
    return () => window.clearTimeout(t);
  }, [showInviteModal, inviteQuery, myId]);

  const players = isOnline ? bundle?.players || [] : soloPlayers;
  const phase = isOnline ? bundle?.room.phase || 'lobby' : soloFinished ? 'finished' : 'playing';
  const holeIds = isOnline ? bundle?.room.hole_ids || practiceCfg.holeIds : practiceCfg.holeIds;
  const currentHoleIdx = isOnline ? bundle?.room.current_hole_index || 0 : soloHoleIdx;
  const activeHole = useMemo(
    () => getHoleById(holeIds[Math.min(currentHoleIdx, holeIds.length - 1)] || 1),
    [holeIds, currentHoleIdx]
  );
  const themeSpec = getMinigolfThemeSpec(activeHole.theme);

  const activePlayer = useMemo(() => {
    if (isOnline) {
      return players.find((p) => p.id === bundle?.room.current_turn_user_id) || players[0] || null;
    }
    return players[0] || null;
  }, [isOnline, players, bundle?.room.current_turn_user_id]);

  const canShoot =
    (phase === 'playing' || phase === 'tiebreaker') &&
    !isShotInProgress &&
    activePlayer?.id === myId &&
    !activePlayer.ball.sunk;

  // Trigger a putt (local drag OR bottom Putt button)
  const triggerMyPutt = useCallback(
    (angle: number, power: number, clockSec?: number) => {
      if (!canShoot || !activePlayer) return;
      const clk = clockSec ?? sceneRef.current?.getClockSec() ?? 0;
      setIsShotInProgress(true);
      if (isOnline && bundle?.room) {
        const nextSeq = bundle.room.shot_seq + 1;
        realtimeRef.current?.broadcastShotStart({
          userId: myId,
          angle,
          power,
          clockSec: clk,
          shotSeq: nextSeq,
        });
      }
      sceneRef.current?.executePutt(activePlayer.id, angle, power, clk);
    },
    [canShoot, activePlayer, isOnline, bundle?.room, myId]
  );

  // Called by 3D physics loop when the ball finishes rolling, sinks, or takes hazard penalty
  const handleShotFinished = useCallback(
    async (res: MinigolfShotResolution) => {
      setIsShotInProgress(false);

      // Enforce max stroke cap (par + 5) so no player gets stuck forever on a tough obstacle
      const maxStrokes = activeHole.par + 5;
      const forceComplete = !res.sunk && res.strokesThisHole >= maxStrokes;
      const finalSunk = res.sunk || forceComplete;

      if (finalSunk) {
        const term = getGolfScoreTerm(res.strokesThisHole, activeHole.par);
        flashCallout(
          forceComplete ? `Maks. Vuruş (+5)` : `${term.label} (${res.strokesThisHole})`,
          term.color
        );
      } else if (res.penalized) {
        flashCallout('💦 Su / Saha Dışı (+1 Ceza)', '#38bdf8');
      }

      if (isOnline && bundle?.room) {
        // Only the shooter submits the authoritative shot result!
        if (res.playerId !== myId) return;

        // Compute farthest-from-hole next turn player!
        const simulatedPlayers = players.map((p) =>
          p.id === res.playerId
            ? {
                ...p,
                ball: {
                  ...p.ball,
                  x: res.endPos[0],
                  y: res.endPos[1],
                  z: res.endPos[2],
                  sunk: finalSunk,
                  strokesThisHole: res.strokesThisHole,
                },
              }
            : p
        );
        const nextTurnPl = selectNextTurnPlayer(simulatedPlayers, activeHole.cup);
        const nextHoleId = holeIds[currentHoleIdx + 1];

        try {
          const updated = await submitMinigolfShotServer({
            roomId: bundle.room.id,
            expectedSeq: bundle.room.shot_seq,
            angle: res.angle,
            power: res.power,
            clockSec: res.clockSec,
            endPos: res.endPos,
            sunk: finalSunk,
            penalized: res.penalized,
            strokesThisHole: res.strokesThisHole,
            par: activeHole.par,
            nextTurnUserId: nextTurnPl?.id || myId,
            nextHoleId,
          });
          lastPlayedShotSeqRef.current = updated.shot_seq;
          await refreshOnlineBundle(bundle.room.id);
          if (updated.phase === 'finished') {
            minigolfSound.playWinFanfare();
          } else if (updated.current_turn_user_id !== myId) {
            minigolfSound.playTurnChange();
          }
        } catch (e) {
          showToast(formatMinigolfErrorMessage(e));
        }
        return;
      }

      // Solo Practice progression
      if (finalSunk) {
        const nextIdx = soloHoleIdx + 1;
        setSoloPlayers((prev) =>
          prev.map((p) => ({
            ...p,
            totalStrokes: p.totalStrokes + res.strokesThisHole,
            holeScores: [...p.holeScores, res.strokesThisHole],
            holesInOne: p.holesInOne + (res.strokesThisHole === 1 ? 1 : 0),
          }))
        );

        window.setTimeout(() => {
          if (nextIdx >= practiceCfg.holeIds.length) {
            setSoloFinished(true);
            minigolfSound.playWinFanfare();
          } else {
            const nextH = getHoleById(practiceCfg.holeIds[nextIdx]);
            setSoloHoleIdx(nextIdx);
            setAimAngle(0);
            setSoloPlayers((prev) =>
              prev.map((p) => ({ ...p, ball: createTeeBallState(nextH, p.seatIndex) }))
            );
          }
        }, 1250);
      }
    },
    [
      activeHole,
      flashCallout,
      isOnline,
      bundle?.room,
      myId,
      players,
      holeIds,
      currentHoleIdx,
      refreshOnlineBundle,
      showToast,
      soloHoleIdx,
      practiceCfg.holeIds,
    ]
  );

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
          body: `⛳ ${myDisplayName} seni Reka 3D Mini Golf (${bundle.room.hole_count} Delik) maçına davet etti! Oda Kodu: #${bundle.room.room_code}`,
          metadata: {
            reka_game_card: {
              kind: 'minigolf_invite',
              roomId: bundle.room.id,
              roomCode: bundle.room.room_code,
              hostName: myDisplayName,
              inviterId: myId,
              inviterUsername: myUsername,
              holeCount: bundle.room.hole_count,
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

  const handleRestartSolo = () => {
    const firstH = getHoleById(practiceCfg.holeIds[0]);
    setSoloHoleIdx(0);
    setSoloFinished(false);
    setAimAngle(0);
    setSoloPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        totalStrokes: 0,
        holeScores: [],
        holesInOne: 0,
        ball: createTeeBallState(firstH, p.seatIndex),
      }))
    );
  };

  const handleExit = async () => {
    minigolfSound.stopRollLoop();
    minigolfSound.stopAmbient();
    if (isOnline && bundle?.room.id) {
      await leaveMinigolfRoomServer(bundle.room.id).catch(() => {});
    }
    navigate('/games');
  };

  const sortedLeaderboard = useMemo(
    () =>
      [...players].sort(
        (a, b) => a.totalStrokes - b.totalStrokes || b.holesInOne - a.holesInOne || a.seatIndex - b.seatIndex
      ),
    [players]
  );

  const remainingOnHole = players.filter((p) => !p.ball.sunk).length;
  const powerColor =
    aimPower < 0.45 ? '#22c55e' : aimPower < 0.78 ? '#eab308' : '#ef4444';

  if (loadingOnline) {
    return (
      <div className="reka-mg-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-mg-card" style={{ padding: 26, textAlign: 'center' }}>
          <strong>⛳ 3D Mini Golf Parkuru Yükleniyor...</strong>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="reka-mg-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-mg-card" style={{ padding: 24, maxWidth: 400, textAlign: 'center' }}>
          <strong style={{ display: 'block', marginBottom: 12 }}>{errorMsg}</strong>
          <button
            type="button"
            className="reka-mg-btn reka-mg-btn--yellow"
            onClick={() => navigate('/games/minigolf/new')}
          >
            Mini Golf Menüsüne Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-mg-match-root">
      {/* 1. TAM EKRAN 3D MINI GOLF SAHNESİ */}
      <MinigolfScene3D
        ref={sceneRef}
        hole={activeHole}
        players={players}
        activePlayerId={activePlayer?.id || null}
        myUserId={myId}
        canShoot={canShoot}
        showAimLine={showAimLine}
        quality={quality}
        aimAngle={aimAngle}
        aimPower={aimPower}
        onAimChange={(next) => {
          if (next.angle !== undefined) setAimAngle(next.angle);
          if (next.power !== undefined) setAimPower(next.power);
        }}
        onLocalShotTriggered={(ang, pwr, clk) => triggerMyPutt(ang, pwr, clk)}
        onShotFinished={(res) => void handleShotFinished(res)}
      />

      {/* 2. ÜST HUD (Delik #, PAR, Tema, Sıra, Kalan Oyuncu) */}
      <div className="reka-mg-hud-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="reka-mg-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => void handleExit()}
          >
            <ArrowLeft size={14} /> Çık
          </button>
          <span className="reka-mg-pill reka-mg-pill--yellow">
            {phase === 'tiebreaker'
              ? '⚡ UZATMA ALTIN DELİK'
              : `⛳ Delik ${currentHoleIdx + 1}/${holeIds.length}`}
            {' · '}PAR {activeHole.par}
          </span>
          <span className="reka-mg-pill">
            {themeSpec.emoji} {activeHole.name}
          </span>
          {players.length > 1 && phase !== 'lobby' && (
            <span className="reka-mg-pill">
              <Flag size={12} /> Kalan: {remainingOnHole}
            </span>
          )}
          {isOnline && bundle?.room && (
            <span className="reka-mg-pill">
              {connected ? <Wifi size={12} color="#4ade80" /> : <WifiOff size={12} color="#f87171" />}
              #{bundle.room.room_code}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="reka-mg-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => setShowScorecard(true)}
          >
            <Trophy size={13} /> Skor
          </button>
          <button
            type="button"
            className="reka-mg-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              minigolfSound.setMuted(next);
            }}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            type="button"
            className="reka-mg-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => setShowSettings(true)}
          >
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* 3. SOL OYUNCU LİSTESİ (Kompakt, parkuru kapatmaz) */}
      {(phase === 'playing' || phase === 'tiebreaker') && (
        <div className="reka-mg-side-rail">
          {players.map((p) => {
            const isTurn = activePlayer?.id === p.id;
            return (
              <div key={p.id} className={`reka-mg-player-card ${isTurn ? 'is-turn' : ''}`}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: p.color,
                    border: '1.5px solid #0d224a',
                    flexShrink: 0,
                  }}
                />
                <RekaAvatar
                  src={p.avatarUrl}
                  displayName={p.displayName}
                  username={p.username}
                  size={22}
                  disableFrame
                  disablePhotoPreview
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 800,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.displayName}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#dbeafe' }}>
                    {p.ball.sunk ? '✓ Delikte' : `Vuruş: ${p.ball.strokesThisHole}`} · Top: {p.totalStrokes}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. SKOR CALLOUT BANNER (Hole in One / Birdie / Eagle) */}
      {callout && (
        <div className="reka-mg-callout" style={{ color: callout.color, borderColor: callout.color }}>
          {callout.text}
        </div>
      )}

      {/* 5. ALT KONTROL BAR'I (Kuvvet Göstergesi, Nişan, Kamera, Vuruş) */}
      {(phase === 'playing' || phase === 'tiebreaker') && (
        <div className="reka-mg-hud-bottom">
          <div className="reka-mg-dock">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', fontWeight: 800 }}>
              <span>
                {isShotInProgress
                  ? '⛳ Top hareket halinde...'
                  : canShoot
                    ? `✨ Sıra Sende · ${activeHole.mechanicTag}`
                    : `👀 Sıra: ${activePlayer?.displayName || 'Rakip'}`}
              </span>
              <span style={{ color: powerColor }}>Güç %{Math.round(aimPower * 100)}</span>
            </div>

            <div className="reka-mg-power-track">
              <div
                className="reka-mg-power-fill"
                style={{ width: `${Math.round(aimPower * 100)}%`, background: powerColor }}
              />
            </div>

            {canShoot && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="reka-mg-btn"
                  style={{ padding: '7px 10px' }}
                  onClick={() => setAimAngle((a) => a - 0.14)}
                >
                  ◀ Sol
                </button>
                <button
                  type="button"
                  className="reka-mg-btn"
                  style={{ padding: '7px 10px' }}
                  onClick={() => setAimAngle((a) => a + 0.14)}
                >
                  Sağ ▶
                </button>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(aimPower * 100)}
                  onChange={(e) => setAimPower(Number(e.target.value) / 100)}
                  style={{ flex: 1, minWidth: 80 }}
                />
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--green"
                  style={{ padding: '8px 15px', fontWeight: 900 }}
                  onClick={() => triggerMyPutt(aimAngle, aimPower)}
                >
                  ⛳ VUR
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
              <button
                type="button"
                className={`reka-mg-btn ${showAimLine ? 'reka-mg-btn--blue' : ''}`}
                style={{ flex: 1, padding: '6px 8px', fontSize: '0.73rem' }}
                onClick={() => setShowAimLine((v) => !v)}
              >
                <Target size={13} /> Nişan Çizgisi: {showAimLine ? 'Açık' : 'Kapalı'}
              </button>
              <button
                type="button"
                className="reka-mg-btn"
                style={{ flex: 1, padding: '6px 8px', fontSize: '0.73rem' }}
                onClick={() => {
                  const next = camMode === 'follow' ? 'overview' : 'follow';
                  setCamMode(next);
                  sceneRef.current?.setCameraMode(next);
                }}
              >
                <Eye size={13} /> Kamera: {camMode === 'follow' ? 'Top Takibi' : 'Kuş Bakışı'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. ONLINE BEKLEME LOBİSİ (Kopyala, Hazır, Oyuncu Çıkarma, Davet, Başlat) */}
      {isOnline && phase === 'lobby' && bundle?.room && (
        <div className="reka-mg-modal-backdrop">
          <div className="reka-mg-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>⛳ 3D Mini Golf Lobisi</h2>
                <span style={{ fontSize: '0.76rem', color: '#475569' }}>
                  {bundle.room.hole_count} Delik · 1–{bundle.room.max_players} Gerçek Oyuncu
                </span>
              </div>
              <button
                type="button"
                className="reka-mg-btn reka-mg-btn--yellow"
                style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                onClick={() => {
                  void navigator.clipboard?.writeText(bundle.room.room_code);
                  showToast(`Oda kodu kopyalandı: ${bundle.room.room_code}`);
                }}
              >
                <Copy size={13} /> {bundle.room.room_code}
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.84rem' }}>
                Oyuncular ({players.length}/{bundle.room.max_players})
              </strong>
              <button
                type="button"
                className="reka-mg-btn reka-mg-btn--blue"
                style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                onClick={() => setShowInviteModal(true)}
              >
                <Send size={13} /> Arkadaş Davet Et
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {players.map((p) => (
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
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        background: p.color,
                        border: '2px solid #0d224a',
                      }}
                    />
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={32} />
                    <div>
                      <strong style={{ fontSize: '0.84rem' }}>
                        {p.displayName} {p.isHost && '👑'}
                      </strong>
                      <div style={{ fontSize: '0.71rem', color: '#475569' }}>@{p.username}</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: p.isReady ? '#dcfce7' : '#f1f5f9',
                        color: p.isReady ? '#166534' : '#475569',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                      }}
                    >
                      {p.isReady ? 'Hazır ✓' : 'Bekliyor'}
                    </span>
                    {bundle.room.host_id === myId && p.id !== myId && (
                      <button
                        type="button"
                        className="reka-mg-btn"
                        style={{ padding: '4px 7px', color: '#dc2626', borderColor: '#fca5a5' }}
                        title="Odadan çıkar"
                        onClick={() =>
                          void kickMinigolfPlayerServer(bundle.room.id, p.id).catch((e) =>
                            showToast(formatMinigolfErrorMessage(e))
                          )
                        }
                      >
                        <UserX size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {bundle.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--yellow"
                  style={{ flex: 1, padding: 12 }}
                  onClick={() =>
                    void startMinigolfGameServer(bundle.room.id, holeIds[0] || 1).catch((e) =>
                      showToast(formatMinigolfErrorMessage(e))
                    )
                  }
                >
                  <Play size={16} /> Maçı Başlat
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--blue"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const me = players.find((p) => p.id === myId);
                    void setMinigolfReadyServer(bundle.room.id, !me?.isReady);
                  }}
                >
                  <Check size={16} /> Hazır Durumunu Değiştir
                </button>
              )}
              <button type="button" className="reka-mg-btn" onClick={() => void handleExit()}>
                Ayrıl
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MAÇ SONU PODYUMU & TÜM DELİKLER SKOR TABLOSU */}
      {phase === 'finished' && (
        <div className="reka-mg-modal-backdrop">
          <div className="reka-mg-modal" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem' }}>🏆⛳</div>
            <h2 style={{ margin: 0 }}>
              {sortedLeaderboard[0]?.displayName || 'Şampiyon'} Kazandı!
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, textAlign: 'left' }}>
              {sortedLeaderboard.map((p, idx) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 11px',
                    borderRadius: 13,
                    border: idx === 0 ? '2.5px solid #eab308' : '1.5px solid #cbdcf3',
                    background: idx === 0 ? '#fefce8' : '#f8fbff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>#{idx + 1}</strong>
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={34} />
                    <div>
                      <strong>
                        {p.displayName} {idx === 0 && <Crown size={14} color="#ca8a04" />}
                      </strong>
                      <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                        Hole in One: {p.holesInOne}
                      </div>
                    </div>
                  </div>
                  <strong style={{ fontSize: '1.1rem', color: '#1453c6' }}>
                    {p.totalStrokes} vuruş
                  </strong>
                </div>
              ))}
            </div>

            {/* Parkur Bazlı Skor Tablosu */}
            <div style={{ overflowX: 'auto' }}>
              <table className="reka-mg-score-table">
                <thead>
                  <tr>
                    <th>Oyuncu</th>
                    {holeIds.map((hid, i) => (
                      <th key={`${hid}_${i}`}>D{i + 1}</th>
                    ))}
                    <th>Top</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLeaderboard.map((p) => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 800, textAlign: 'left' }}>{p.displayName}</td>
                      {holeIds.map((_, i) => (
                        <td key={i}>{p.holeScores[i] ?? '–'}</td>
                      ))}
                      <td style={{ fontWeight: 900, color: '#1453c6' }}>{p.totalStrokes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {isOnline && bundle?.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--yellow"
                  onClick={() =>
                    void restartMinigolfMatchServer(bundle.room.id, holeIds[0] || 1).catch((e) =>
                      showToast(formatMinigolfErrorMessage(e))
                    )
                  }
                >
                  <RefreshCw size={15} /> Yeniden Oyna
                </button>
              ) : !isOnline ? (
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--yellow"
                  onClick={handleRestartSolo}
                >
                  <RefreshCw size={15} /> Yeniden Oyna
                </button>
              ) : null}
              <button
                type="button"
                className="reka-mg-btn reka-mg-btn--blue"
                onClick={() => void handleExit()}
              >
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. CANLI SKOR TABLOSU MODALI */}
      {showScorecard && (
        <div className="reka-mg-modal-backdrop" onClick={() => setShowScorecard(false)}>
          <div className="reka-mg-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>📊 Canlı Skor Tablosu</h3>
              <button type="button" className="reka-mg-btn" onClick={() => setShowScorecard(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="reka-mg-score-table">
                <thead>
                  <tr>
                    <th>Oyuncu</th>
                    {holeIds.map((hid, i) => (
                      <th key={`${hid}_${i}`}>D{i + 1}</th>
                    ))}
                    <th>Top</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLeaderboard.map((p) => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 800, textAlign: 'left' }}>{p.displayName}</td>
                      {holeIds.map((_, i) => (
                        <td key={i}>{p.holeScores[i] ?? '–'}</td>
                      ))}
                      <td style={{ fontWeight: 900, color: '#1453c6' }}>{p.totalStrokes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 9. GRAFİK AYARLARI MODALI */}
      {showSettings && (
        <div className="reka-mg-modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="reka-mg-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>⚙️ Grafik & Kontrol Ayarları</h3>
              <button type="button" className="reka-mg-btn" onClick={() => setShowSettings(false)}>
                <X size={15} />
              </button>
            </div>
            <div>
              <strong style={{ fontSize: '0.82rem' }}>Grafik Kalitesi (60 FPS Optimizasyonu):</strong>
              <div className="reka-mg-chip-row" style={{ marginTop: 7 }}>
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
                    className={`reka-mg-chip ${quality === q ? 'is-active' : ''}`}
                    onClick={() => setQuality(q)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569', lineHeight: 1.5 }}>
              <strong>Kontroller:</strong> Topun alt/arka bölgesinden geriye doğru sürükleyip bırakarak
              vuruş yapabilir, üst yarıda sürükleyerek veya sağ tıkla kamerayı 360° döndürebilirsin.
            </p>
          </div>
        </div>
      )}

      {/* 10. ARKADAŞ DAVET MODALI */}
      {showInviteModal && (
        <div className="reka-mg-modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="reka-mg-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>
                <Users size={16} /> Arkadaşını Mini Golf’e Davet Et
              </h3>
              <button type="button" className="reka-mg-btn" onClick={() => setShowInviteModal(false)}>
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
                    className="reka-mg-btn reka-mg-btn--blue"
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
            fontWeight: 800,
            fontSize: '0.82rem',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
