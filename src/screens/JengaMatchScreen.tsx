import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Crown,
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
import {
  JengaScene3D,
  type JengaScene3DHandle,
  type JengaSceneHudState,
} from '../games/jenga/JengaScene3D';
import { jengaSound } from '../games/jenga/jengaSoundEngine';
import type {
  JengaCameraPreset,
  JengaGameMode,
  JengaGraphicsQuality,
  JengaPlayerEntity,
  JengaTowerSnapshot,
} from '../games/jenga/types';
import {
  commitJengaMoveServer,
  fetchJengaRoomBundle,
  formatJengaErrorMessage,
  joinJengaRoom,
  leaveJengaRoomServer,
  reportJengaCollapseServer,
  restartJengaMatchServer,
  sendJengaHeartbeat,
  setJengaReadyServer,
  startJengaGameServer,
  subscribeJengaRoomRealtime,
  type JengaRealtimeHandle,
  type JengaRoomBundle,
} from '../services/jengaService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { resolveAvatarUrl } from '../utils/socialUtils';
import '../styles/jenga.css';

function createLocalPlayers(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  count: number;
}): JengaPlayerEntity[] {
  const safeCount = Math.max(1, Math.min(4, params.count));
  const list: JengaPlayerEntity[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername,
      displayName: params.myDisplayName,
      avatarUrl: params.myAvatarUrl,
      isHost: true,
      isReady: true,
      online: true,
      successfulMoves: 0,
      isLoser: false,
    },
  ];
  for (let i = 1; i < safeCount; i++) {
    list.push({
      id: `local_p_${i + 1}`,
      seatIndex: i,
      username: `oyuncu${i + 1}`,
      displayName: `Oyuncu ${i + 1}`,
      avatarUrl: null,
      isHost: false,
      isReady: true,
      online: true,
      successfulMoves: 0,
      isLoser: false,
    });
  }
  return list;
}

export function JengaMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const myId = user?.id || 'local_me';
  const myUsername = profile?.username || 'reka';
  const myDisplayName = profile?.display_name || profile?.username || 'Oyuncu 1';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const isOnline = Boolean(roomId || roomCode);

  const localCfg = useMemo(() => {
    const mode = (searchParams.get('mode') as JengaGameMode) || 'classic';
    const playersCount = Math.max(1, Math.min(4, Number(searchParams.get('players') || '1')));
    const targetMoves = Math.max(5, Math.min(50, Number(searchParams.get('target') || '15')));
    return { mode, playersCount, targetMoves };
  }, [searchParams]);

  const sceneRef = useRef<JengaScene3DHandle | null>(null);
  const realtimeRef = useRef<JengaRealtimeHandle | null>(null);
  const lastAppliedVersionRef = useRef<number>(0);

  // Online state
  const [bundle, setBundle] = useState<JengaRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(isOnline);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  // Local / Solo state
  const [localSeed, setLocalSeed] = useState(() => Math.floor(Math.random() * 900_000) + 100_000);
  const [localPlayers, setLocalPlayers] = useState<JengaPlayerEntity[]>(() =>
    createLocalPlayers({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      count: localCfg.playersCount,
    })
  );
  const [localTurnIndex, setLocalTurnIndex] = useState(0);
  const [localFinished, setLocalFinished] = useState(false);
  const [localTargetWon, setLocalTargetWon] = useState(false);
  const [localLoserId, setLocalLoserId] = useState<string | null>(null);
  const [localMaxFloors, setLocalMaxFloors] = useState(18);
  const [localTotalMoves, setLocalTotalMoves] = useState(0);

  // Shared UI & 3D settings
  const [quality, setQuality] = useState<JengaGraphicsQuality>('high');
  const [cameraPreset, setCameraPreset] = useState<JengaCameraPreset>('perspective');
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [hud, setHud] = useState<JengaSceneHudState>({
    phase: 'idle',
    selectedBlockId: null,
    pullResistance: 0,
    towerWobble: 0,
    placementSlot: 0,
    availableSlots: [-1, 0, 1],
    topLayer: 17,
    maxFloorsReached: 18,
    totalMoves: 0,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  // ESC hotkey on desktop opens/closes settings menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSettings((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load & subscribe to online multiplayer Jenga room
  const refreshOnlineBundle = useCallback(async (targetId: string) => {
    const next = await fetchJengaRoomBundle(targetId);
    if (!next) {
      setErrorMsg('Jenga odası bulunamadı veya kapatıldı.');
      return;
    }
    setBundle(next);

    // Sync authoritative tower snapshot whenever server version advances (including reconnect!)
    if (next.room.version !== lastAppliedVersionRef.current) {
      lastAppliedVersionRef.current = next.room.version;
      if (next.room.state_json && next.room.state_json.blocks?.length === 54) {
        sceneRef.current?.restoreSnapshot(next.room.state_json);
      } else if (next.room.phase === 'playing' && next.room.total_moves === 0) {
        sceneRef.current?.resetTower(next.room.seed);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    let heartbeatTimer = 0;

    const init = async () => {
      try {
        let resolvedId = roomId || '';
        if (roomCode) {
          const joined = await joinJengaRoom({ roomCode });
          resolvedId = joined.id;
        } else if (resolvedId) {
          await joinJengaRoom({ roomId: resolvedId }).catch(() => {});
        }
        if (!active || !resolvedId) return;

        await refreshOnlineBundle(resolvedId);
        if (!active) return;
        setLoadingOnline(false);

        realtimeRef.current = subscribeJengaRoomRealtime({
          roomId: resolvedId,
          onRoomUpdated: () => {
            void refreshOnlineBundle(resolvedId);
          },
          onTelemetry: (tel) => {
            sceneRef.current?.applyRemoteTelemetry(tel);
          },
          onStatusChange: (ok) => setConnected(ok),
        });

        heartbeatTimer = window.setInterval(() => {
          void sendJengaHeartbeat(resolvedId).catch(() => {});
        }, 14_000);
      } catch (err) {
        if (!active) return;
        setErrorMsg(formatJengaErrorMessage(err));
        setLoadingOnline(false);
      }
    };

    void init();
    return () => {
      active = false;
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
      jengaSound.stopScrapeLoop();
    };
  }, [isOnline, roomId, roomCode, refreshOnlineBundle]);

  // Friend search inside invite modal
  useEffect(() => {
    if (!showInviteModal || !myId) return;
    const t = window.setTimeout(() => {
      void searchProfiles(inviteQuery.trim(), myId).then((res) => setInviteResults(res.slice(0, 10)));
    }, 220);
    return () => window.clearTimeout(t);
  }, [showInviteModal, inviteQuery, myId]);

  const players = isOnline ? bundle?.players || [] : localPlayers;
  const gamePhase = isOnline ? bundle?.room.phase || 'lobby' : localFinished ? 'finished' : 'playing';
  const activePlayer = useMemo(() => {
    if (isOnline) {
      return players.find((p) => p.id === bundle?.room.current_turn_user_id) || players[0] || null;
    }
    return players[localTurnIndex % Math.max(1, players.length)] || null;
  }, [isOnline, players, bundle?.room.current_turn_user_id, localTurnIndex]);

  const canInteract =
    gamePhase === 'playing' &&
    (!isOnline || activePlayer?.id === myId);
  const isOnlineRemoteTurn =
    isOnline && gamePhase === 'playing' && activePlayer?.id !== myId;

  const totalMoves = isOnline ? bundle?.room.total_moves || 0 : localTotalMoves;
  const maxFloors = isOnline
    ? Math.max(bundle?.room.max_floors || 18, hud.maxFloorsReached)
    : Math.max(localMaxFloors, hud.maxFloorsReached);
  const activeSeed = isOnline ? bundle?.room.seed || 4242 : localSeed;

  // Move completed handler
  const handleMoveCompleted = useCallback(
    async (snapshot: JengaTowerSnapshot) => {
      if (isOnline && bundle?.room.id) {
        try {
          const updated = await commitJengaMoveServer(bundle.room.id, snapshot);
          lastAppliedVersionRef.current = updated.version;
          await refreshOnlineBundle(bundle.room.id);
        } catch (err) {
          showToast(formatJengaErrorMessage(err));
        }
        return;
      }

      // Local / Solo progression
      const curIdx = localTurnIndex % Math.max(1, localPlayers.length);
      const nextMoves = localTotalMoves + 1;
      setLocalTotalMoves(nextMoves);
      setLocalMaxFloors((prev) => Math.max(prev, snapshot.maxFloorsReached));
      setLocalPlayers((prev) =>
        prev.map((p, idx) =>
          idx === curIdx ? { ...p, successfulMoves: p.successfulMoves + 1 } : p
        )
      );

      // Check Target Mode victory!
      if (localCfg.mode === 'target' && nextMoves >= localCfg.targetMoves) {
        setLocalTargetWon(true);
        setLocalFinished(true);
        jengaSound.playWinFanfare();
        return;
      }

      setLocalTurnIndex((prev) => (prev + 1) % Math.max(1, localPlayers.length));
    },
    [
      isOnline,
      bundle?.room.id,
      refreshOnlineBundle,
      showToast,
      localTurnIndex,
      localPlayers.length,
      localTotalMoves,
      localCfg.mode,
      localCfg.targetMoves,
    ]
  );

  // Collapse handler — player whose turn caused the collapse is strictly the loser!
  const handleTowerCollapsed = useCallback(
    async (snapshot: JengaTowerSnapshot) => {
      if (isOnline && bundle?.room.id) {
        // Delay modal briefly so everyone enjoys watching the full 3D physics domino scatter!
        window.setTimeout(() => {
          void reportJengaCollapseServer(bundle.room.id, snapshot)
            .then(() => refreshOnlineBundle(bundle.room.id))
            .catch(() => {});
        }, 2100);
        return;
      }

      const loser = localPlayers[localTurnIndex % Math.max(1, localPlayers.length)];
      setLocalLoserId(loser?.id || null);
      setLocalMaxFloors((prev) => Math.max(prev, snapshot.maxFloorsReached));
      setLocalPlayers((prev) =>
        prev.map((p) => ({ ...p, isLoser: p.id === loser?.id }))
      );
      window.setTimeout(() => {
        setLocalFinished(true);
      }, 2100);
    },
    [isOnline, bundle?.room.id, refreshOnlineBundle, localPlayers, localTurnIndex]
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
          body: `🪵 ${myDisplayName} seni Reka 3D Jenga masasına davet etti! Oda Kodu: #${bundle.room.room_code}`,
          metadata: {
            reka_game_card: {
              kind: 'jenga_invite',
              roomId: bundle.room.id,
              roomCode: bundle.room.room_code,
              hostName: myDisplayName,
              inviterId: myId,
              inviterUsername: myUsername,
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
    const nextSeed = Math.floor(Math.random() * 900_000) + 100_000;
    setLocalSeed(nextSeed);
    setLocalPlayers(
      createLocalPlayers({
        myId,
        myUsername,
        myDisplayName,
        myAvatarUrl,
        count: localCfg.playersCount,
      })
    );
    setLocalTurnIndex(0);
    setLocalFinished(false);
    setLocalTargetWon(false);
    setLocalLoserId(null);
    setLocalMaxFloors(18);
    setLocalTotalMoves(0);
    sceneRef.current?.resetTower(nextSeed);
  };

  const handleExit = async () => {
    jengaSound.stopScrapeLoop();
    if (isOnline && bundle?.room.id) {
      await leaveJengaRoomServer(bundle.room.id).catch(() => {});
    }
    navigate('/games');
  };

  const loserPlayer = useMemo(() => {
    const lid = isOnline ? bundle?.room.loser_user_id : localLoserId;
    return players.find((p) => p.id === lid) || null;
  }, [isOnline, bundle?.room.loser_user_id, localLoserId, players]);

  const survivingWinners = useMemo(() => {
    if (localTargetWon) return players;
    const lid = isOnline ? bundle?.room.loser_user_id : localLoserId;
    return players
      .filter((p) => p.id !== lid)
      .sort((a, b) => b.successfulMoves - a.successfulMoves);
  }, [localTargetWon, isOnline, bundle?.room.loser_user_id, localLoserId, players]);

  const resistanceLabel =
    hud.pullResistance < 0.36
      ? 'Gevşek · Rahat Kayar'
      : hud.pullResistance < 0.68
        ? 'Orta Sürtünme · Dikkatli Çek'
        : 'Sıkışmış! Kuleyi Sallayabilir';
  const resistanceColor =
    hud.pullResistance < 0.36 ? '#22c55e' : hud.pullResistance < 0.68 ? '#f59e0b' : '#ef4444';

  const wobbleColor =
    hud.towerWobble < 0.28 ? '#22c55e' : hud.towerWobble < 0.58 ? '#f59e0b' : '#ef4444';

  if (loadingOnline) {
    return (
      <div className="reka-jenga-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-jenga-card" style={{ padding: 26, textAlign: 'center' }}>
          <strong>🪵 3D Jenga Masası Hazırlanıyor...</strong>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="reka-jenga-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="reka-jenga-card" style={{ padding: 24, maxWidth: 400, textAlign: 'center' }}>
          <strong style={{ display: 'block', marginBottom: 12 }}>{errorMsg}</strong>
          <button
            type="button"
            className="reka-jenga-btn reka-jenga-btn--yellow"
            onClick={() => navigate('/games/jenga/new')}
          >
            Jenga Menüsüne Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="reka-jenga-match-root">
      {/* 1. TAM EKRAN 3D JENGA FİZİK SAHNESİ */}
      <JengaScene3D
        ref={sceneRef}
        seed={activeSeed}
        quality={quality}
        cameraPreset={cameraPreset}
        canInteract={canInteract}
        isOnlineRemoteTurn={isOnlineRemoteTurn}
        players={players}
        activePlayerId={activePlayer?.id || null}
        myUserId={myId}
        onHudStateChange={setHud}
        onMoveCompleted={(snap) => void handleMoveCompleted(snap)}
        onTowerCollapsed={(snap) => void handleTowerCollapsed(snap)}
        onBroadcastTelemetry={
          isOnline
            ? (tel) => {
                realtimeRef.current?.broadcastTelemetry(tel);
              }
            : undefined
        }
      />

      {/* 2. ÜST HUD (Şeffaf & kuleyi asla kapatmaz) */}
      <div className="reka-jenga-hud-top">
        <div className="reka-jenga-hud-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="reka-jenga-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => void handleExit()}
            >
              <ArrowLeft size={14} /> Çık
            </button>
            <span className="reka-jenga-pill reka-jenga-pill--yellow">
              🏗️ {maxFloors} Kat · {totalMoves} Hamle
            </span>
            {!isOnline && localCfg.mode === 'target' && (
              <span className="reka-jenga-pill">
                🎯 Hedef: {totalMoves}/{localCfg.targetMoves}
              </span>
            )}
            {isOnline && bundle?.room && (
              <span className="reka-jenga-pill">
                {connected ? <Wifi size={13} color="#4ade80" /> : <WifiOff size={13} color="#f87171" />}
                #{bundle.room.room_code}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              className="reka-jenga-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                const next = !muted;
                setMuted(next);
                jengaSound.setMuted(next);
              }}
              aria-label="Ses aç/kapat"
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button
              type="button"
              className="reka-jenga-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => setShowRules(true)}
            >
              <BookOpen size={14} />
            </button>
            <button
              type="button"
              className="reka-jenga-pill"
              style={{ cursor: 'pointer' }}
              onClick={() => setShowSettings(true)}
            >
              <Settings size={14} />
            </button>
          </div>
        </div>

        {/* Oyuncu Sırası & Durum Şeridi */}
        {gamePhase !== 'lobby' && (
          <div className="reka-jenga-players-bar">
            {players.map((p, idx) => {
              const isTurn = activePlayer?.id === p.id && gamePhase === 'playing';
              return (
                <div
                  key={p.id}
                  className={`reka-jenga-player-chip ${isTurn ? 'is-turn' : ''}`}
                >
                  <RekaAvatar
                    src={p.avatarUrl}
                    displayName={p.displayName}
                    username={p.username}
                    size={22}
                    disableFrame
                    disablePhotoPreview
                  />
                  <span>
                    {idx + 1}. {p.displayName}
                  </span>
                  <strong style={{ color: '#ffe14d' }}>{p.successfulMoves}</strong>
                  {isOnline && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: p.online ? '#4ade80' : '#f87171',
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. SAĞ KAMERA AÇILARI ŞERİDİ */}
      {gamePhase === 'playing' && (
        <div className="reka-jenga-camera-strip">
          {(
            [
              ['perspective', '🎥 Klasik'],
              ['top', '⬆️ Üstten'],
              ['closeup', '🔍 Yakın'],
              ['overview', '🌐 Genel'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`reka-jenga-cam-btn ${cameraPreset === id ? 'is-active' : ''}`}
              onClick={() => {
                setCameraPreset(id);
                sceneRef.current?.setCameraPreset(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* 4. ALT KONTROL DOCK'U (Seçme / Çekme / Üste Yerleştirme) */}
      {gamePhase === 'playing' && (
        <div className="reka-jenga-hud-bottom">
          <div className="reka-jenga-dock">
            {/* Denge / Sallanma Göstergesi */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 900 }}>
                {hud.phase === 'collapsed'
                  ? '💥 Kule Devriliyor!'
                  : !canInteract
                    ? `👀 Sıra ${activePlayer?.displayName || 'rakibinde'} — İzliyorsun`
                    : hud.phase === 'placing'
                      ? '⬆️ Bloğu üst kata dikey yerleştir!'
                      : hud.phase === 'settling'
                        ? '⚖️ Kule dengeleniyor...'
                        : hud.phase === 'pulling'
                          ? `🪵 ${resistanceLabel}`
                          : `✨ Sıra Sende (${activePlayer?.displayName}) — Bir bloğa dokun ve çek`}
              </span>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', whiteSpace: 'nowrap' }}>
                Denge: %{Math.max(0, Math.round((1 - hud.towerWobble) * 100))}
              </span>
            </div>

            <div className="reka-jenga-meter-bar">
              <div
                className="reka-jenga-meter-fill"
                style={{
                  width: `${Math.min(100, Math.max(8, (hud.phase === 'pulling' ? hud.pullResistance : hud.towerWobble) * 100))}%`,
                  background: hud.phase === 'pulling' ? resistanceColor : wobbleColor,
                }}
              />
            </div>

            {/* Çekme Aşaması Yardımcı Kontrolleri */}
            {canInteract && hud.phase === 'pulling' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--blue"
                  style={{ flex: 1, padding: '8px 10px', fontSize: '0.78rem' }}
                  onClick={() => sceneRef.current?.nudgeSelectedBlock(-0.22)}
                >
                  ⬅️ Geri İt/Çek
                </button>
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--blue"
                  style={{ flex: 1, padding: '8px 10px', fontSize: '0.78rem' }}
                  onClick={() => sceneRef.current?.nudgeSelectedBlock(0.22)}
                >
                  İleri Çek ➡️
                </button>
                <button
                  type="button"
                  className="reka-jenga-btn"
                  style={{ padding: '8px 11px', fontSize: '0.78rem' }}
                  onClick={() => sceneRef.current?.deselectBlock()}
                >
                  Bırak
                </button>
              </div>
            )}

            {/* Üste Yerleştirme Aşaması Kontrolleri */}
            {canInteract && hud.phase === 'placing' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {([-1, 0, 1] as const).map((slot) => {
                  const avail = hud.availableSlots.includes(slot);
                  const label = slot === -1 ? 'Sol' : slot === 0 ? 'Orta' : 'Sağ';
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!avail}
                      className={`reka-jenga-btn ${hud.placementSlot === slot && avail ? 'reka-jenga-btn--blue' : ''}`}
                      style={{ flex: 1, padding: '8px 8px', fontSize: '0.78rem' }}
                      onClick={() => sceneRef.current?.setPlacementSlot(slot)}
                    >
                      {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--yellow"
                  style={{ flex: 1.5, padding: '8px 12px', fontSize: '0.82rem' }}
                  onClick={() => sceneRef.current?.dropPlacedBlock()}
                >
                  <Check size={15} /> Üste Bırak
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ONLINE BEKLEME LOBİSİ */}
      {isOnline && gamePhase === 'lobby' && bundle?.room && (
        <div className="reka-jenga-modal-backdrop">
          <div className="reka-jenga-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>🪵 3D Jenga Masası</h2>
                <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                  Klasik 54 Blok · En fazla {bundle.room.max_players} Oyuncu
                </span>
              </div>
              <button
                type="button"
                className="reka-jenga-btn reka-jenga-btn--yellow"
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
              <strong style={{ fontSize: '0.85rem' }}>
                Oyuncular ({players.length}/{bundle.room.max_players})
              </strong>
              <button
                type="button"
                className="reka-jenga-btn reka-jenga-btn--blue"
                style={{ padding: '6px 11px', fontSize: '0.76rem' }}
                onClick={() => setShowInviteModal(true)}
              >
                <Send size={13} /> Arkadaş Davet Et
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {players.map((p, idx) => (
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
                    <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={34} />
                    <div>
                      <strong style={{ fontSize: '0.85rem' }}>
                        {idx + 1}. {p.displayName} {p.isHost && '👑'}
                      </strong>
                      <div style={{ fontSize: '0.72rem', color: '#475569' }}>@{p.username}</div>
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
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              {bundle.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--yellow"
                  style={{ flex: 1, padding: 12 }}
                  onClick={() =>
                    void startJengaGameServer(bundle.room.id).catch((e) =>
                      showToast(formatJengaErrorMessage(e))
                    )
                  }
                >
                  <Play size={16} /> Oyunu Başlat
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--blue"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const me = players.find((p) => p.id === myId);
                    void setJengaReadyServer(bundle.room.id, !me?.isReady);
                  }}
                >
                  <Check size={16} /> Hazır Durumunu Değiştir
                </button>
              )}
              <button type="button" className="reka-jenga-btn" onClick={() => void handleExit()}>
                Ayrıl
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. OYUN SONU EKRANI (Kaybeden + Kazananlar + İstatistikler) */}
      {gamePhase === 'finished' && (
        <div className="reka-jenga-modal-backdrop">
          <div className="reka-jenga-modal" style={{ textAlign: 'center' }}>
            <div className="reka-jenga-loser-anim" style={{ fontSize: '2.6rem' }}>
              {localTargetWon ? '🏆' : '🪵💥'}
            </div>
            <h2 style={{ margin: 0 }}>
              {localTargetWon
                ? `Tebrikler! ${localCfg.targetMoves} Hamle Hedefine Ulaştın!`
                : players.length === 1
                  ? 'Kule Devrildi!'
                  : `${loserPlayer?.displayName || 'Bir oyuncu'} Kuleyi Devirdi!`}
            </h2>

            {!localTargetWon && survivingWinners.length > 0 && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 13,
                  background: '#fefce8',
                  border: '2px solid #eab308',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                }}
              >
                <Crown size={15} color="#ca8a04" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Kazanan{survivingWinners.length > 1 ? 'lar' : ''}:{' '}
                {survivingWinners.map((w) => w.displayName).join(', ')}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div
                style={{
                  padding: 10,
                  borderRadius: 13,
                  background: '#f8fbff',
                  border: '1.5px solid #cbdcf3',
                }}
              >
                <strong style={{ fontSize: '1.25rem', display: 'block', color: '#1453c6' }}>
                  {totalMoves}
                </strong>
                <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 700 }}>
                  Toplam Hamle
                </span>
              </div>
              <div
                style={{
                  padding: 10,
                  borderRadius: 13,
                  background: '#f8fbff',
                  border: '1.5px solid #cbdcf3',
                }}
              >
                <strong style={{ fontSize: '1.25rem', display: 'block', color: '#1453c6' }}>
                  {maxFloors} Kat
                </strong>
                <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 700 }}>
                  En Yüksek Kule
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
              {players.map((p) => {
                const isLoser = !localTargetWon && p.id === loserPlayer?.id;
                return (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 11px',
                      borderRadius: 12,
                      border: isLoser ? '2px solid #ef4444' : '1.5px solid #cbdcf3',
                      background: isLoser ? '#fef2f2' : '#f8fbff',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RekaAvatar src={p.avatarUrl} displayName={p.displayName} username={p.username} size={30} />
                      <div>
                        <strong style={{ fontSize: '0.84rem' }}>{p.displayName}</strong>
                        <div style={{ fontSize: '0.71rem', color: isLoser ? '#dc2626' : '#16a34a', fontWeight: 700 }}>
                          {isLoser ? 'Kuleyi devirdi (Kaybetti)' : 'Ayakta kaldı (Kazandı)'}
                        </div>
                      </div>
                    </div>
                    <strong style={{ fontSize: '0.9rem', color: '#1453c6' }}>
                      {p.successfulMoves} hamle
                    </strong>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {isOnline && bundle?.room.host_id === myId ? (
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--yellow"
                  onClick={() =>
                    void restartJengaMatchServer(bundle.room.id).catch((e) =>
                      showToast(formatJengaErrorMessage(e))
                    )
                  }
                >
                  <RefreshCw size={15} /> Tekrar Oyna (Rövanş)
                </button>
              ) : !isOnline ? (
                <button
                  type="button"
                  className="reka-jenga-btn reka-jenga-btn--yellow"
                  onClick={handleRestartLocal}
                >
                  <Trophy size={15} /> Tekrar Oyna
                </button>
              ) : null}
              <button
                type="button"
                className="reka-jenga-btn reka-jenga-btn--blue"
                onClick={() => void handleExit()}
              >
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. GRAFİK & OYUN AYARLARI MODALI (ESC ile açılır) */}
      {showSettings && (
        <div className="reka-jenga-modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="reka-jenga-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>⚙️ Grafik & Masa Ayarları</h3>
              <button type="button" className="reka-jenga-btn" onClick={() => setShowSettings(false)}>
                <X size={15} />
              </button>
            </div>

            <div>
              <strong style={{ fontSize: '0.82rem' }}>Grafik Kalitesi (Mobil & Masaüstü FPS):</strong>
              <div className="reka-jenga-chip-row" style={{ marginTop: 7 }}>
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
                    className={`reka-jenga-chip ${quality === q ? 'is-active' : ''}`}
                    onClick={() => setQuality(q)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {!isOnline && (
              <button
                type="button"
                className="reka-jenga-btn reka-jenga-btn--yellow"
                onClick={() => {
                  setShowSettings(false);
                  handleRestartLocal();
                }}
              >
                <RefreshCw size={15} /> Kuleyi Yeniden Kur (54 Blok)
              </button>
            )}

            <button
              type="button"
              className="reka-jenga-btn"
              onClick={() => void handleExit()}
            >
              <ArrowLeft size={15} /> Oyundan Ayrıl
            </button>
          </div>
        </div>
      )}

      {/* 8. KURALLAR & KONTROLLER MODALI */}
      {showRules && (
        <div className="reka-jenga-modal-backdrop" onClick={() => setShowRules(false)}>
          <div className="reka-jenga-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>🪵 3D Jenga Kuralları & Kontroller</h3>
              <button type="button" className="reka-jenga-btn" onClick={() => setShowRules(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.83rem', lineHeight: 1.5 }}>
              <strong>• 54 Blok & 18 Kat:</strong> Sırası gelen oyuncu, en üstteki tamamlanmış katın
              altındaki herhangi bir kattan bir blok çeker ve kulenin en üstüne dikey olarak yerleştirir.
            </p>
            <p style={{ margin: 0, fontSize: '0.83rem', lineHeight: 1.5 }}>
              <strong>• Gerçek 3D Fizik:</strong> Bazı bloklar gevşektir ve kolayca kayar, yük taşıyan
              bloklar ise sıkışıktır ve dikkatsiz çekilirse kuleyi sallar veya devirir!
            </p>
            <p style={{ margin: 0, fontSize: '0.83rem', lineHeight: 1.5 }}>
              <strong>• Mobil:</strong> Bloğa dokun ve sürükleyerek çek. Boş alanda tek parmakla 360°
              döndür, iki parmakla yakınlaştır.
            </p>
            <p style={{ margin: 0, fontSize: '0.83rem', lineHeight: 1.5 }}>
              <strong>• Bilgisayar:</strong> Sol tıkla blok seç ve çek, sağ tıkla kamerayı döndür,
              tekerlekle yakınlaştır, <code>ESC</code> ile menüyü aç.
            </p>
          </div>
        </div>
      )}

      {/* 9. ARKADAŞ DAVET MODALI */}
      {showInviteModal && (
        <div className="reka-jenga-modal-backdrop" onClick={() => setShowInviteModal(false)}>
          <div className="reka-jenga-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>
                <Users size={16} /> Arkadaşını 3D Jenga Masasına Davet Et
              </h3>
              <button type="button" className="reka-jenga-btn" onClick={() => setShowInviteModal(false)}>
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
                    className="reka-jenga-btn reka-jenga-btn--blue"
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
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
