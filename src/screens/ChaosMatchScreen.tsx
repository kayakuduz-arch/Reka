import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Eye,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  Trophy,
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
import { generateBotIdentity } from '../games/chaos/chaosCosmetics';
import { buildTournamentMapIds, getChaosMapById } from '../games/chaos/chaosMaps';
import { resetRacersForMap } from '../games/chaos/chaosPhysics';
import { ChaosScene3D, type ChaosScene3DHandle } from '../games/chaos/ChaosScene3D';
import { chaosSound } from '../games/chaos/chaosSoundEngine';
import {
  computeQualifyQuota,
  type ChaosGraphicsQuality,
  type ChaosRacerRuntime,
  type ChaosRoundCount,
} from '../games/chaos/types';
import {
  advanceChaosRoundServer,
  fetchChaosRoomBundle,
  formatChaosErrorMessage,
  joinChaosRoom,
  leaveChaosRoomServer,
  loadLocalChaosCosmetics,
  reportChaosFinishServer,
  restartChaosMatchServer,
  sendChaosHeartbeat,
  setChaosReadyServer,
  startChaosGameServer,
  subscribeChaosRoomRealtime,
  type ChaosRealtimeHandle,
  type ChaosRoomBundle,
} from '../services/chaosService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';
import {
  enterLandscapeAllowBoth,
  lockLandscapeOrientation,
  lockPortraitOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import '../styles/chaos.css';

function buildLocalRacers(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  botCount: number;
}): ChaosRacerRuntime[] {
  const list: ChaosRacerRuntime[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername,
      displayName: params.myDisplayName,
      avatarUrl: params.myAvatarUrl,
      isBot: false,
      isHost: true,
      isReady: true,
      online: true,
      cosmetics: loadLocalChaosCosmetics(),
      x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
      grounded: true, coyoteTimer: 0, diveTimer: 0, diveCooldown: 0,
      slideTimer: 0, stunTimer: 0, climbTimer: 0, anim: 'idle',
      respawnX: 0, respawnY: 1.5, respawnZ: 0,
      progress: 0, qualified: false, eliminated: false,
      finishRank: null, finishTimeMs: null, totalPoints: 0,
      botLaneOffset: 0, botJumpCooldown: 0,
    },
  ];
  for (let i = 0; i < params.botCount; i++) {
    const bot = generateBotIdentity(i);
    list.push({
      id: `chaos_bot_${i + 1}`,
      seatIndex: i + 1,
      username: bot.username,
      displayName: bot.displayName,
      avatarUrl: null,
      isBot: true,
      isHost: false,
      isReady: true,
      online: true,
      cosmetics: bot.cosmetics,
      x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
      grounded: true, coyoteTimer: 0, diveTimer: 0, diveCooldown: 0,
      slideTimer: 0, stunTimer: 0, climbTimer: 0, anim: 'idle',
      respawnX: 0, respawnY: 1.5, respawnZ: 0,
      progress: 0, qualified: false, eliminated: false,
      finishRank: null, finishTimeMs: null, totalPoints: 0,
      botLaneOffset: ((i % 5) - 2) * 1.4, botJumpCooldown: 0,
    });
  }
  return list;
}

export function ChaosMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const myId = user?.id || 'local_me';
  const myUsername = profile?.username || 'reka';
  const myDisplayName = profile?.display_name || profile?.username || 'Yarışmacı';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;
  const isOnline = Boolean(roomId || roomCode);

  const localCfg = useMemo(() => {
    const rRaw = Number(searchParams.get('rounds') || '3');
    const roundCount: ChaosRoundCount = rRaw === 1 ? 1 : rRaw === 2 ? 2 : 3;
    const bots = Math.max(0, Math.min(29, Number(searchParams.get('bots') || '15')));
    const mapPref = Number(searchParams.get('map') || '0');
    return { roundCount, bots, mapPref };
  }, [searchParams]);

  const sceneRef = useRef<ChaosScene3DHandle | null>(null);
  const realtimeRef = useRef<ChaosRealtimeHandle | null>(null);

  // Online state
  const [bundle, setBundle] = useState<ChaosRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(isOnline);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  // Local tournament state (with 0..29 bots!)
  const [localMapIds, setLocalMapIds] = useState<number[]>(() =>
    buildTournamentMapIds(localCfg.roundCount, localCfg.mapPref)
  );
  const [localRound, setLocalRound] = useState(1);
  const [localPhase, setLocalPhase] = useState<'countdown' | 'playing' | 'elimination' | 'finished'>('countdown');
  const [localRacers, setLocalRacers] = useState<ChaosRacerRuntime[]>(() => {
    const list = buildLocalRacers({
      myId, myUsername, myDisplayName, myAvatarUrl, botCount: localCfg.bots,
    });
    const m0 = getChaosMapById(buildTournamentMapIds(localCfg.roundCount, localCfg.mapPref)[0]);
    resetRacersForMap(list, m0);
    return list;
  });
  const [lastEliminatedNames, setLastEliminatedNames] = useState<string[]>([]);
  const [countdownNum, setCountdownNum] = useState(3);
  const [roundTimerSec, setRoundTimerSec] = useState(85);
  const [hudInfo, setHudInfo] = useState({ myProgress: 0, aliveCount: 1, qualifiedCount: 0, myRank: 1 });

  // UI & Settings
  const [quality, setQuality] = useState<ChaosGraphicsQuality>('high');
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Virtual joystick visual knob state
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const stickPointerRef = useRef<number | null>(null);
  const stickOriginRef = useRef({ x: 0, y: 0 });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  const flashBanner = useCallback((msg: string) => {
    setBanner(msg);
    window.setTimeout(() => setBanner((prev) => (prev === msg ? null : prev)), 2400);
  }, []);

  // Online sync
  const lastRoundSyncedRef = useRef<number>(0);
  const refreshOnlineBundle = useCallback(async (targetId: string) => {
    const next = await fetchChaosRoomBundle(targetId);
    if (!next) {
      setErrorMsg('Kaos Parkuru odası bulunamadı.');
      return;
    }
    if (next.room.phase === 'playing' && next.room.current_round !== lastRoundSyncedRef.current) {
      lastRoundSyncedRef.current = next.room.current_round;
      const m = getChaosMapById(next.room.map_ids[next.room.current_round - 1] || 1);
      resetRacersForMap(next.players, m);
      setRoundTimerSec(m.durationSec);
    }
    setBundle(next);
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    let hb = 0;

    const init = async () => {
      try {
        let resolvedId = roomId || '';
        if (roomCode) {
          const joined = await joinChaosRoom({ roomCode });
          resolvedId = joined.id;
        } else if (resolvedId) {
          await joinChaosRoom({ roomId: resolvedId }).catch(() => {});
        }
        if (!active || !resolvedId) return;

        await refreshOnlineBundle(resolvedId);
        if (!active) return;
        setLoadingOnline(false);

        realtimeRef.current = subscribeChaosRoomRealtime({
          roomId: resolvedId,
          onRoomUpdated: () => void refreshOnlineBundle(resolvedId),
          onRemotePose: (pose) => sceneRef.current?.applyRemotePose(pose),
          onStatusChange: (ok) => setConnected(ok),
        });

        hb = window.setInterval(() => {
          void sendChaosHeartbeat(resolvedId).catch(() => {});
        }, 14_000);
      } catch (e) {
        if (!active) return;
        setErrorMsg(formatChaosErrorMessage(e));
        setLoadingOnline(false);
      }
    };
    void init();

    return () => {
      active = false;
      if (hb) window.clearInterval(hb);
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
    };
  }, [isOnline, roomId, roomCode, refreshOnlineBundle]);

  useEffect(() => {
    if (!showInviteModal || !myId) return;
    const t = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then((res) => setInviteResults(res.slice(0, 10)));
    }, 220);
    return () => window.clearTimeout(t);
  }, [showInviteModal, inviteQuery, myId]);

  const racers = isOnline ? bundle?.players || [] : localRacers;
  const roundCount = isOnline ? (bundle?.room.round_count || 3) : localCfg.roundCount;
  const currentRound = isOnline ? (bundle?.room.current_round || 1) : localRound;
  const mapIds = isOnline ? (bundle?.room.map_ids || [1, 10, 30]) : localMapIds;
  const activeMap = useMemo(
    () => getChaosMapById(mapIds[Math.min(currentRound - 1, mapIds.length - 1)] || 1),
    [mapIds, currentRound]
  );

  const aliveRacers = racers.filter((r) => !r.eliminated);
  const qualifyQuota = isOnline
    ? bundle?.room.qualify_quota || 1
    : computeQualifyQuota(aliveRacers.length, currentRound, roundCount);

  const phase = isOnline ? bundle?.room.phase || 'lobby' : localPhase;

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

  // Opening 3-2-1-GO countdown for local matches
  useEffect(() => {
    if (isOnline || localPhase !== 'countdown') return;
    setCountdownNum(3);
    chaosSound.playCountdownTick(false);
    const t1 = window.setTimeout(() => { setCountdownNum(2); chaosSound.playCountdownTick(false); }, 900);
    const t2 = window.setTimeout(() => { setCountdownNum(1); chaosSound.playCountdownTick(false); }, 1800);
    const t3 = window.setTimeout(() => {
      setCountdownNum(0);
      chaosSound.playCountdownTick(true);
      setRoundTimerSec(activeMap.durationSec);
      setLocalPhase('playing');
    }, 2700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isOnline, localPhase, activeMap.durationSec]);

  // Conclude a local round -> eliminate bottom players -> advance to next map OR crown Champion!
  const concludeLocalRound = useCallback(() => {
    if (isOnline || localPhase !== 'playing') return;

    const alive = localRacers.filter((r) => !r.eliminated);
    const quota = computeQualifyQuota(alive.length, localRound, localCfg.roundCount);

    // Sort alive racers: qualified first (by finishRank), then highest progress!
    const ranked = [...alive].sort(
      (a, b) =>
        (a.qualified ? 0 : 1) - (b.qualified ? 0 : 1) ||
        (a.finishRank ?? 999) - (b.finishRank ?? 999) ||
        b.progress - a.progress
    );

    const survivorIds = new Set(ranked.slice(0, quota).map((r) => r.id));
    const newlyEliminated: string[] = [];

    for (let i = 0; i < ranked.length; i++) {
      const r = ranked[i];
      if (survivorIds.has(r.id)) {
        r.totalPoints += Math.max(15, 120 - i * 10);
      } else if (alive.length > 2 || localRound >= localCfg.roundCount) {
        r.eliminated = true;
        newlyEliminated.push(r.displayName);
      }
    }

    setLastEliminatedNames(newlyEliminated);

    const remainingAfter = localRacers.filter((r) => !r.eliminated);
    if (localRound >= localCfg.roundCount || remainingAfter.length <= 1) {
      setLocalPhase('finished');
      chaosSound.playCrownVictory();
      return;
    }

    // Show Elimination Overlay then automatically launch next round map!
    setLocalPhase('elimination');
    window.setTimeout(() => {
      const nextR = localRound + 1;
      const nextMap = getChaosMapById(localMapIds[Math.min(nextR - 1, localMapIds.length - 1)] || 30);
      resetRacersForMap(localRacers, nextMap);
      setLocalRound(nextR);
      setLocalPhase('countdown');
    }, 3600);
  }, [isOnline, localPhase, localRacers, localRound, localCfg.roundCount, localMapIds]);

  // Round countdown timer
  useEffect(() => {
    if (phase !== 'playing') return;
    const iv = window.setInterval(() => {
      setRoundTimerSec((prev) => {
        if (prev <= 1) {
          if (!isOnline) {
            concludeLocalRound();
          } else if (bundle?.room.host_id === myId) {
            void advanceChaosRoundServer(bundle.room.id);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [phase, isOnline, concludeLocalRound, bundle?.room.host_id, bundle?.room.id, myId]);

  const handleRacerQualified = useCallback(
    (racerId: string, timeMs: number) => {
      if (isOnline && bundle?.room) {
        if (racerId === myId) {
          flashBanner('🎉 TURU GEÇTİN! TEBRİKLER!');
          void reportChaosFinishServer(bundle.room.id, timeMs).catch(() => {});
        }
        return;
      }

      const r = localRacers.find((p) => p.id === racerId);
      if (!r) return;
      const alreadyQual = localRacers.filter((p) => p.qualified).length;
      r.finishRank = alreadyQual;
      r.finishTimeMs = timeMs;
      if (racerId === myId) {
        flashBanner(
          localRound >= localCfg.roundCount ? '👑 ŞAMPİYON OLDUN!' : `🎉 #${alreadyQual} SIRADA TURU GEÇTİN!`
        );
      }
      if (alreadyQual >= qualifyQuota) {
        concludeLocalRound();
      }
    },
    [isOnline, bundle?.room, myId, flashBanner, localRacers, localRound, localCfg.roundCount, qualifyQuota, concludeLocalRound]
  );

  const handleRacerEliminated = useCallback(
    (racerId: string) => {
      if (racerId === myId) {
        flashBanner('💥 ELENDİN! Seyirci moduna geçtin.');
      }
      if (!isOnline) {
        const remaining = localRacers.filter((p) => !p.eliminated).length;
        if (remaining <= qualifyQuota) {
          concludeLocalRound();
        }
      }
    },
    [myId, flashBanner, isOnline, localRacers, qualifyQuota, concludeLocalRound]
  );

  const handleRestartLocal = () => {
    const newMaps = buildTournamentMapIds(localCfg.roundCount, localCfg.mapPref);
    const fresh = buildLocalRacers({
      myId, myUsername, myDisplayName, myAvatarUrl, botCount: localCfg.bots,
    });
    resetRacersForMap(fresh, getChaosMapById(newMaps[0]));
    setLocalMapIds(newMaps);
    setLocalRacers(fresh);
    setLocalRound(1);
    setLastEliminatedNames([]);
    setLocalPhase('countdown');
  };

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
          body: `👑 ${myDisplayName} seni REKA KAOS PARKURU (${bundle.room.round_count} Tur) turnuvasına davet etti! Oda Kodu: #${bundle.room.room_code}`,
          metadata: {
            reka_game_card: {
              kind: 'chaos_invite',
              roomId: bundle.room.id,
              roomCode: bundle.room.room_code,
              hostName: myDisplayName,
              inviterId: myId,
              inviterUsername: myUsername,
              roundCount: bundle.room.round_count,
              playerCount: racers.length,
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

  const handleExit = async () => {
    if (isOnline && bundle?.room.id) {
      await leaveChaosRoomServer(bundle.room.id).catch(() => {});
    }
    navigate('/games');
  };

  const podiumStandings = useMemo(
    () =>
      [...racers].sort(
        (a, b) =>
          (a.eliminated ? 1 : 0) - (b.eliminated ? 1 : 0) ||
          b.totalPoints - a.totalPoints ||
          (a.finishRank ?? 99) - (b.finishRank ?? 99)
      ),
    [racers]
  );

  const meRacer = racers.find((r) => r.id === myId);
  const amSpectating = Boolean(meRacer && (meRacer.eliminated || meRacer.qualified));

  if (loadingOnline) {
    return (
      <div className="reka-chaos-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-chaos-card" style={{ padding: 26, textAlign: 'center' }}>
          <strong>👑 Kaos Parkuru Arenası Hazırlanıyor...</strong>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="reka-chaos-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-chaos-card" style={{ padding: 24, maxWidth: 400, textAlign: 'center' }}>
          <strong style={{ display: 'block', marginBottom: 12 }}>{errorMsg}</strong>
          <button type="button" className="reka-chaos-btn reka-chaos-btn--yellow" onClick={() => navigate('/games/chaos/new')}>
            Kaos Menüsüne Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-chaos-match-root">
      {/* 1. TAM EKRAN 3D KAOS PARKURU ARENASI */}
      <ChaosScene3D
        ref={sceneRef}
        map={activeMap}
        racers={racers}
        myUserId={myId}
        isOnline={isOnline}
        phase={phase === 'lobby' ? 'countdown' : phase === 'cancelled' ? 'finished' : phase}
        quality={quality}
        onRacerQualified={handleRacerQualified}
        onRacerEliminated={handleRacerEliminated}
        onHudTick={setHudInfo}
        onBroadcastMyPose={
          isOnline ? (pose) => realtimeRef.current?.broadcastPose(pose) : undefined
        }
      />

      {/* 2. ÜST HUD */}
      <div className="reka-chaos-hud-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="reka-chaos-pill" style={{ cursor: 'pointer' }} onClick={() => void handleExit()}>
            <ArrowLeft size={14} /> Çık
          </button>
          <span className="reka-chaos-pill reka-chaos-pill--yellow">
            Tur {currentRound}/{roundCount} · #{String(activeMap.id).padStart(2, '0')} {activeMap.name}
          </span>
          <span className="reka-chaos-pill reka-chaos-pill--pink">
            🏆 Geçen: {hudInfo.qualifiedCount}/{qualifyQuota}
          </span>
          <span className="reka-chaos-pill">
            ⏱️ {roundTimerSec}s · Sıra #{hudInfo.myRank}/{hudInfo.aliveCount}
          </span>
          {isOnline && bundle?.room && (
            <span className="reka-chaos-pill">
              {connected ? <Wifi size={12} color="#4ade80" /> : <WifiOff size={12} color="#f87171" />}
              #{bundle.room.room_code}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="reka-chaos-pill"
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
          >
            🔄 {isLandscapeUi ? 'Dikey' : 'Yatay'}
          </button>
          {amSpectating && phase === 'playing' && (
            <button
              type="button"
              className="reka-chaos-pill reka-chaos-pill--yellow"
              style={{ cursor: 'pointer' }}
              onClick={() => sceneRef.current?.cycleSpectator()}
            >
              <Eye size={13} /> Seyirci Değiştir
            </button>
          )}
          <button
            type="button"
            className="reka-chaos-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              const n = !muted;
              setMuted(n);
              chaosSound.setMuted(n);
            }}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            type="button"
            className="reka-chaos-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => setShowSettings(true)}
          >
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* İlerleme Çubuğu */}
      {phase === 'playing' && activeMap.archetype !== 'survival' && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(280px, 64vw)',
            height: 8,
            borderRadius: 999,
            background: 'rgba(13,34,74,0.65)',
            border: '1.5px solid rgba(255,255,255,0.6)',
            zIndex: 20,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${Math.round(hudInfo.myProgress * 100)}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #38bdf8, #ffe14d)',
              transition: 'width 0.12s linear',
            }}
          />
        </div>
      )}

      {/* 3-2-1 BAŞLA GERİ SAYIM */}
      {phase === 'countdown' && (
        <div className="reka-chaos-countdown">
          <div style={{ fontSize: '1.1rem', color: '#ffffff', marginBottom: 4 }}>
            {activeMap.name}
          </div>
          {countdownNum > 0 ? countdownNum : 'BAŞLA!'}
        </div>
      )}

      {banner && (
        <div
          style={{
            position: 'absolute',
            top: '24%',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 35,
            padding: '12px 24px',
            borderRadius: 18,
            background: '#0d224a',
            border: '3px solid #ffe14d',
            color: '#ffe14d',
            fontWeight: 900,
            fontSize: '1.18rem',
            boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
          }}
        >
          {banner}
        </div>
      )}

      {/* 3. MOBİL & DOKUNMATİK KONTROLLER (Sol Joystick + Sağ Zıpla/Dalış/Kay/Tutun) */}
      {phase === 'playing' && !amSpectating && (
        <div className="reka-chaos-controls-layer">
          <div
            className="reka-chaos-joystick"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              stickPointerRef.current = e.pointerId;
              const rect = e.currentTarget.getBoundingClientRect();
              stickOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== stickPointerRef.current) return;
              e.stopPropagation();
              const dx = e.clientX - stickOriginRef.current.x;
              const dy = e.clientY - stickOriginRef.current.y;
              const maxR = 42;
              const dist = Math.hypot(dx, dy);
              const clamped = Math.min(maxR, dist);
              const nx = dist > 1 ? (dx / dist) * clamped : 0;
              const ny = dist > 1 ? (dy / dist) * clamped : 0;
              setKnobPos({ x: nx, y: ny });
              sceneRef.current?.setVirtualStick(nx / maxR, ny / maxR);
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== stickPointerRef.current) return;
              stickPointerRef.current = null;
              setKnobPos({ x: 0, y: 0 });
              sceneRef.current?.setVirtualStick(0, 0);
            }}
            onPointerCancel={() => {
              stickPointerRef.current = null;
              setKnobPos({ x: 0, y: 0 });
              sceneRef.current?.setVirtualStick(0, 0);
            }}
          >
            <div
              className="reka-chaos-joystick-knob"
              style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
            />
          </div>

          <div className="reka-chaos-action-pad">
            <button
              type="button"
              className="reka-chaos-act-btn"
              style={{ background: 'linear-gradient(135deg, #ec4899, #db2777)' }}
              onPointerDown={(e) => { e.stopPropagation(); sceneRef.current?.triggerDive(); }}
            >
              <span>💨</span>
              <span>DALIŞ</span>
            </button>
            <button
              type="button"
              className="reka-chaos-act-btn"
              style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}
              onPointerDown={(e) => { e.stopPropagation(); sceneRef.current?.triggerJump(); }}
            >
              <span>⬆️</span>
              <span>ZIPLA</span>
            </button>
            <button
              type="button"
              className="reka-chaos-act-btn"
              style={{ background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)' }}
              onPointerDown={(e) => { e.stopPropagation(); sceneRef.current?.setSlideHeld(true); }}
              onPointerUp={() => sceneRef.current?.setSlideHeld(false)}
              onPointerLeave={() => sceneRef.current?.setSlideHeld(false)}
            >
              <span>⚡</span>
              <span>KAY</span>
            </button>
            <button
              type="button"
              className="reka-chaos-act-btn"
              style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
              onPointerDown={(e) => { e.stopPropagation(); sceneRef.current?.setGrabHeld(true); }}
              onPointerUp={() => sceneRef.current?.setGrabHeld(false)}
              onPointerLeave={() => sceneRef.current?.setGrabHeld(false)}
            >
              <span>✋</span>
              <span>TUTUN</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. ELEME & SONRAKİ TUR EKRANI */}
      {phase === 'elimination' && (
        <div className="reka-chaos-modal-backdrop">
          <div className="reka-chaos-modal" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.2rem' }}>🔥👑</div>
            <h2 style={{ margin: 0 }}>Tur {currentRound} Tamamlandı!</h2>
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#16a34a' }}>
              Sonraki Tura Kalan: {aliveRacers.length} Yarışmacı
            </div>
            {lastEliminatedNames.length > 0 && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 12,
                  background: '#fef2f2',
                  border: '1.5px solid #fca5a5',
                  fontSize: '0.76rem',
                  color: '#991b1b',
                }}
              >
                <strong>Elenenler ({lastEliminatedNames.length}):</strong>{' '}
                {lastEliminatedNames.slice(0, 8).join(', ')}
                {lastEliminatedNames.length > 8 ? ` +${lastEliminatedNames.length - 8} kişi` : ''}
              </div>
            )}
            <div
              style={{
                padding: 12,
                borderRadius: 14,
                background: '#eff6ff',
                border: '2px solid #2563eb',
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 900, color: '#2563eb' }}>
                SIRADAKİ HARİTA HAZIRLANIYOR...
              </span>
              <strong style={{ display: 'block', fontSize: '1.02rem', marginTop: 3 }}>
                #{String(getChaosMapById(mapIds[currentRound] || 30).id).padStart(2, '0')}{' '}
                {getChaosMapById(mapIds[currentRound] || 30).name}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* 5. ONLINE BEKLEME LOBİSİ */}
      {isOnline && phase === 'lobby' && bundle?.room && (
        <div className="reka-chaos-modal-backdrop">
          <div className="reka-chaos-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.12rem' }}>👑 Kaos Parkuru Lobisi</h2>
                <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                  {bundle.room.round_count} Tur · 1–{bundle.room.max_players} Gerçek Oyuncu
                </span>
              </div>
              <button
                type="button"
                className="reka-chaos-btn reka-chaos-btn--yellow"
                style={{ padding: '6px 11px', fontSize: '0.79rem' }}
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
                Yarışmacılar ({racers.length}/{bundle.room.max_players})
              </strong>
              <button
                type="button"
                className="reka-chaos-btn reka-chaos-btn--blue"
                style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                onClick={() => setShowInviteModal(true)}
              >
                <Send size={13} /> Arkadaş Davet Et
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {racers.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '7px 10px',
                    borderRadius: 12,
                    border: '2px solid #cbdcf3',
                    background: '#f8fbff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={30} />
                    <strong style={{ fontSize: '0.83rem' }}>
                      {p.displayName} {p.isHost && '👑'}
                    </strong>
                  </div>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: p.isReady ? '#dcfce7' : '#f1f5f9',
                      color: p.isReady ? '#166534' : '#475569',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                    }}
                  >
                    {p.isReady ? 'Hazır ✓' : 'Bekliyor'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {bundle.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-chaos-btn reka-chaos-btn--yellow"
                  style={{ flex: 1, padding: 12 }}
                  onClick={() =>
                    void startChaosGameServer(bundle.room.id).catch((e) =>
                      showToast(formatChaosErrorMessage(e))
                    )
                  }
                >
                  <Play size={16} /> Turnuvayı Başlat
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-chaos-btn reka-chaos-btn--blue"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const me = racers.find((p) => p.id === myId);
                    void setChaosReadyServer(bundle.room.id, !me?.isReady);
                  }}
                >
                  <Check size={16} /> Hazır Ol
                </button>
              )}
              <button type="button" className="reka-chaos-btn" onClick={() => void handleExit()}>
                Ayrıl
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. FİNAL ŞAMPİYON PODYUMU */}
      {phase === 'finished' && (
        <div className="reka-chaos-modal-backdrop">
          <div className="reka-chaos-modal" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.8rem' }}>👑🏆</div>
            <h2 style={{ margin: 0 }}>
              {podiumStandings[0]?.displayName || 'Şampiyon'} TAÇ KAZANDI!
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 700 }}>
              Tamamlanan Tur: {currentRound}/{roundCount} · Toplam Yarışmacı: {racers.length}
            </span>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
              {podiumStandings.slice(0, 5).map((p, idx) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 11px',
                    borderRadius: 12,
                    border: idx === 0 ? '2.5px solid #eab308' : '1.5px solid #cbdcf3',
                    background: idx === 0 ? '#fefce8' : '#f8fbff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>#{idx + 1}</strong>
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={30} />
                    <strong>
                      {p.displayName} {idx === 0 && <Crown size={14} color="#ca8a04" />}
                    </strong>
                  </div>
                  <strong style={{ color: '#2563eb' }}>{p.totalPoints} puan</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {isOnline && bundle?.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-chaos-btn reka-chaos-btn--yellow"
                  onClick={() =>
                    void restartChaosMatchServer(
                      bundle.room.id,
                      buildTournamentMapIds(bundle.room.round_count, 0)
                    ).catch((e) => showToast(formatChaosErrorMessage(e)))
                  }
                >
                  <RefreshCw size={15} /> Yeniden Oyna
                </button>
              ) : !isOnline ? (
                <button
                  type="button"
                  className="reka-chaos-btn reka-chaos-btn--yellow"
                  onClick={handleRestartLocal}
                >
                  <Trophy size={15} /> Yeni Turnuva
                </button>
              ) : null}
              <button type="button" className="reka-chaos-btn reka-chaos-btn--blue" onClick={() => void handleExit()}>
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. AYARLAR MODALI */}
      {showSettings && (
        <div className="reka-chaos-modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="reka-chaos-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>⚙️ Grafik & Kontrol Ayarları</h3>
              <button type="button" className="reka-chaos-btn" onClick={() => setShowSettings(false)}>
                <X size={15} />
              </button>
            </div>
            <div>
              <strong style={{ fontSize: '0.82rem' }}>Grafik Kalitesi (60 FPS Optimizasyonu):</strong>
              <div className="reka-chaos-chip-row" style={{ marginTop: 7 }}>
                {([
                  ['low', 'Düşük'],
                  ['medium', 'Orta'],
                  ['high', 'Yüksek'],
                  ['ultra', 'Ultra'],
                ] as const).map(([q, lbl]) => (
                  <button
                    key={q}
                    type="button"
                    className={`reka-chaos-chip ${quality === q ? 'is-active' : ''}`}
                    onClick={() => setQuality(q)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569', lineHeight: 1.5 }}>
              <strong>Bilgisayar:</strong> <code>WASD</code> hareket, <code>Space</code> zıplama,{' '}
              <code>Ctrl / E</code> öne dalış, <code>Shift</code> kayma, <code>F</code> kenardan tutunma,
              fare sürükleme kamera.
            </p>
          </div>
        </div>
      )}

      {/* 8. ARKADAŞ DAVET MODALI */}
      {showInviteModal && (
        <div className="reka-chaos-modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="reka-chaos-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>
                <Users size={16} /> Arkadaşını Kaos Parkuru’na Davet Et
              </h3>
              <button type="button" className="reka-chaos-btn" onClick={() => setShowInviteModal(false)}>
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 250, overflowY: 'auto' }}>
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
                    className="reka-chaos-btn reka-chaos-btn--pink"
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
            fontWeight: 900,
            fontSize: '0.82rem',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
