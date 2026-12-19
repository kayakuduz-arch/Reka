import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Copy,
  Eye,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Trophy,
  UserPlus,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getTrackSpec, TRACKS_CATALOG } from '../games/racing/catalog/tracksCatalog';
import { getVehicleSpec } from '../games/racing/catalog/vehiclesCatalog';
import { GarageManager } from '../games/racing/systems/GarageManager';
import type { TouchAction } from '../games/racing/systems/InputManager';
import { LobbyManager } from '../games/racing/systems/LobbyManager';
import { MatchmakingManager, RANK_TIER_META } from '../games/racing/systems/MatchmakingManager';
import {
  RaceManager,
  type RaceHudTelemetry,
} from '../games/racing/systems/RaceManager';
import {
  RekaIntegration,
  type RekaFriendWithRacingStatus,
} from '../games/racing/systems/RekaIntegration';
import { RACE_MODE_META, UIManager } from '../games/racing/systems/UIManager';
import { VehicleCustomization } from '../games/racing/systems/VehicleCustomization';
import type {
  CameraPreset,
  RaceFinishReward,
  RaceMode,
  RacingGameSettings,
  RacingRoomBundle,
  VehicleCustomizationConfig,
  VehicleRuntimeState,
} from '../games/racing/types';
import {
  formatRacingErrorMessage,
  getOrInitRacingProfile,
  submitRacingFinish,
} from '../services/racingService';
import { supabase } from '../services/supabaseClient';

export function RacingMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile: rekaProfile } = useAuth();

  const isPractice = location.pathname.endsWith('/practice');
  const isSpectatorQuery = searchParams.get('spectate') === '1';

  const raceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const podiumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const raceMgrRef = useRef<RaceManager | null>(null);
  const podiumMgrRef = useRef<GarageManager | null>(null);

  const [isPortraitRotated, setIsPortraitRotated] = useState(
    () => window.innerHeight > window.innerWidth
  );
  const [settings, setSettings] = useState<RacingGameSettings>(() => UIManager.loadSettings());
  const [localVehicleId, setLocalVehicleId] = useState<string>(
    () => searchParams.get('car') || 'vortex_s1'
  );
  const [localCust, setLocalCust] = useState<VehicleCustomizationConfig>(() =>
    VehicleCustomization.resolveConfig(searchParams.get('car') || 'vortex_s1')
  );
  const [profileLoaded, setProfileLoaded] = useState(isPractice);

  const [bundle, setBundle] = useState<RacingRoomBundle | null>(null);
  const [needPassword, setNeedPassword] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [liveControlsModalOpen, setLiveControlsModalOpen] = useState(false);
  const [friends, setFriends] = useState<RekaFriendWithRacingStatus[]>([]);
  const [addedFriendIds, setAddedFriendIds] = useState<Set<string>>(new Set());

  const [hud, setHud] = useState<RaceHudTelemetry | null>(null);
  const [pressedBtns, setPressedBtns] = useState<Record<TouchAction, boolean>>({
    up: false,
    down: false,
    left: false,
    right: false,
    nitro: false,
    drift: false,
  });
  const [joyVec, setJoyVec] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  const [finalStandings, setFinalStandings] = useState<VehicleRuntimeState[] | null>(null);
  const [reward, setReward] = useState<RaceFinishReward | null>(null);

  const lobbyMgr = useMemo(() => new LobbyManager(), []);
  const matchMgr = useMemo(() => new MatchmakingManager(), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Yatay (Landscape) ekran kilidi & boyutlandırma
  useEffect(() => {
    void UIManager.tryLockLandscape();
    const onResize = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortraitRotated(portrait);
      const w = portrait ? window.innerHeight : window.innerWidth;
      const h = portrait ? window.innerWidth : window.innerHeight;
      raceMgrRef.current?.resize(w, h);
      podiumMgrRef.current?.resize(w, h);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      UIManager.unlockOrientation();
    };
  }, []);

  // Oyuncunun seçili aracını ve özelleştirmesini yükle
  useEffect(() => {
    let cancelled = false;
    getOrInitRacingProfile()
      .then((res) => {
        if (cancelled) return;
        const vid = searchParams.get('car') || res.profile.selected_vehicle_id || 'vortex_s1';
        const cust = VehicleCustomization.resolveConfig(
          vid,
          res.customizations?.[vid]?.customization
        );
        setLocalVehicleId(vid);
        setLocalCust(cust);
        setProfileLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setProfileLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Oda Kodu ile Katılım (/games/racing/join/:roomCode)
  const attemptCodeJoin = useCallback(
    async (pwd?: string) => {
      if (!roomCode || !profileLoaded) return;
      setBusy(true);
      try {
        const joined = await lobbyMgr.joinLobby({
          roomCode,
          password: pwd,
          asSpectator: isSpectatorQuery,
          vehicleId: localVehicleId,
          customization: localCust,
        });
        setNeedPassword(false);
        navigate(`/games/racing/${joined.id}${isSpectatorQuery ? '?spectate=1' : ''}`, {
          replace: true,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('WRONG_ROOM_PASSWORD')) {
          setNeedPassword(true);
          if (pwd) showToast('Oda şifresi hatalı.');
        } else {
          showToast(formatRacingErrorMessage(err));
        }
      } finally {
        setBusy(false);
      }
    },
    [roomCode, profileLoaded, lobbyMgr, isSpectatorQuery, localVehicleId, localCust, navigate, showToast]
  );

  useEffect(() => {
    if (roomCode && profileLoaded) {
      void attemptCodeJoin();
    }
  }, [roomCode, profileLoaded, attemptCodeJoin]);

  // Oda Verisi Yükleme ve Realtime Lobi Aboneliği
  const reloadBundle = useCallback(async () => {
    if (!roomId) return;
    const b = await lobbyMgr.getBundle(roomId);
    if (b) {
      setBundle(b);
      if (b.room.finish_deadline_at) {
        raceMgrRef.current?.setFinishDeadlineFromServer(b.room.finish_deadline_at);
      }
      // Rövanş odası açıldıysa diğer oyuncuları bilgilendir
      if (b.room.next_rematch_room_id && finalStandings) {
        showToast('🔄 Rövanş odası hazır! "Rövanş İste" butonuyla katılabilirsin.');
      }
    }
  }, [roomId, lobbyMgr, finalStandings, showToast]);

  useEffect(() => {
    if (!roomId || !profileLoaded || isPractice) return;
    let active = true;

    lobbyMgr
      .joinLobby({
        roomId,
        asSpectator: isSpectatorQuery,
        vehicleId: localVehicleId,
        customization: localCust,
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('WRONG_ROOM_PASSWORD')) setNeedPassword(true);
      })
      .finally(() => {
        if (active) void reloadBundle();
      });

    const ch = supabase
      .channel(`reka_racing_lobby_watch_${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'racing_rooms', filter: `id=eq.${roomId}` },
        () => void reloadBundle()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'racing_room_players', filter: `room_id=eq.${roomId}` },
        () => void reloadBundle()
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(ch);
    };
  }, [roomId, profileLoaded, isPractice, isSpectatorQuery, localVehicleId, localCust, lobbyMgr, reloadBundle]);

  // 3B YARIŞ MOTORUNU BAŞLAT (Antrenman modunda hemen, Çok Oyunculuda phase === 'racing' / 'finishing' olduğunda)
  const shouldRun3DRace =
    !finalStandings &&
    profileLoaded &&
    (isPractice || (bundle !== null && (bundle.room.phase === 'racing' || bundle.room.phase === 'finishing')));

  useEffect(() => {
    if (!shouldRun3DRace || !raceCanvasRef.current || !user) return;
    if (raceMgrRef.current) return;

    const rm = new RaceManager();
    raceMgrRef.current = rm;

    const trackId = isPractice
      ? searchParams.get('track') || 'neon_metropol'
      : bundle!.room.track_id;
    const trackSpec = getTrackSpec(trackId);
    const mode = (
      isPractice ? searchParams.get('mode') || 'classic' : bundle!.room.race_mode
    ) as RaceMode;
    const laps = isPractice ? trackSpec.defaultLaps : bundle!.room.lap_count;

    rm.mountAndStart(raceCanvasRef.current, minimapCanvasRef.current, {
      roomId: isPractice ? null : bundle!.room.id,
      localUserId: user.id,
      localDisplayName: rekaProfile?.display_name || rekaProfile?.username || 'Oyuncu',
      localUsername: rekaProfile?.username || 'oyuncu',
      localAvatarUrl: rekaProfile?.avatar_url ?? null,
      localVehicleId,
      localCustomization: localCust,
      trackId,
      raceMode: mode,
      lapCount: laps,
      maxPlayers: isPractice ? 8 : bundle!.room.max_players,
      nitroEnabled: isPractice ? true : bundle!.room.nitro_enabled,
      collisionsEnabled: isPractice ? true : bundle!.room.collisions_enabled,
      performanceEqualized: isPractice ? false : bundle!.room.performance_equalized,
      weather: isPractice ? trackSpec.defaultWeather : bundle!.room.weather,
      timeOfDay: isPractice ? trackSpec.defaultTimeOfDay : bundle!.room.time_of_day,
      aiBotsEnabled: isPractice ? true : bundle!.room.ai_bots_enabled,
      aiDifficulty: isPractice ? 'normal' : bundle!.room.ai_difficulty,
      vehicleClassFilter: isPractice ? 'ALL' : bundle!.room.vehicle_class_filter,
      remotePlayers: isPractice ? [] : bundle!.players,
      settings,
      onHudUpdate: (nextHud) => setHud(nextHud),
      onLocalFinished: (summary) => {
        if (!isPractice && bundle?.room.id) {
          void submitRacingFinish({
            roomId: bundle.room.id,
            finishTimeMs: summary.finishTimeMs,
            bestLapMs: summary.bestLapMs,
            topSpeedKmh: summary.topSpeedKmh,
            driftMeters: summary.driftMeters,
            nearMisses: summary.nearMisses,
            cleanSections: summary.cleanSections,
            minPossibleMs: summary.minPossibleMs,
            placementOverride: summary.position,
          })
            .then((rw) => setReward(rw))
            .catch(() => undefined);
        } else {
          // Antrenman modu yerel ödül özeti
          setReward({
            position: summary.position,
            coinsEarned: Math.max(350, 1100 - (summary.position - 1) * 120),
            xpEarned: Math.max(200, 620 - (summary.position - 1) * 60),
            carXpEarned: 380,
            cosmeticXpEarned: 150,
            mmrDelta: 0,
            newMmr: 1000,
            newRankTier: 'bronze',
            finishDeadlineAt: null,
          });
        }
      },
      onRaceFullyEnded: (standings) => {
        setFinalStandings(standings);
      },
    });

    const portrait = window.innerHeight > window.innerWidth;
    rm.resize(
      portrait ? window.innerHeight : window.innerWidth,
      portrait ? window.innerWidth : window.innerHeight
    );

    return () => {
      rm.dispose();
      raceMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRun3DRace]);

  // YARIŞ SONU 3B İLK 3 PODYUM SAHNESİ
  useEffect(() => {
    if (!finalStandings || !podiumCanvasRef.current) return;
    const gm = new GarageManager();
    podiumMgrRef.current = gm;
    gm.mount(podiumCanvasRef.current, settings.graphicsQuality);
    const portrait = window.innerHeight > window.innerWidth;
    gm.resize(
      portrait ? window.innerHeight : window.innerWidth,
      portrait ? window.innerWidth : window.innerHeight
    );

    const top3 = finalStandings.slice(0, 3).map((r, idx) => ({
      position: (idx + 1) as 1 | 2 | 3,
      displayName: r.displayName,
      vehicleId: r.vehicleId,
      customization: r.customization,
    }));
    gm.showPodium(top3);

    return () => {
      gm.dispose();
      podiumMgrRef.current = null;
    };
  }, [finalStandings, settings.graphicsQuality]);

  const bindTouchBtn = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      raceMgrRef.current?.inputManager.setActionPointer(action, e.pointerId, true);
      setPressedBtns((p) => ({ ...p, [action]: true }));
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      raceMgrRef.current?.inputManager.setActionPointer(action, e.pointerId, false);
      const still = raceMgrRef.current?.inputManager.isActionPressed(action) ?? false;
      setPressedBtns((p) => ({ ...p, [action]: still }));
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      raceMgrRef.current?.inputManager.setActionPointer(action, e.pointerId, false);
      const still = raceMgrRef.current?.inputManager.isActionPressed(action) ?? false;
      setPressedBtns((p) => ({ ...p, [action]: still }));
    },
  });

  const cycleCameraPreset = () => {
    const order: CameraPreset[] = ['close', 'normal', 'far'];
    const next = order[(order.indexOf(settings.cameraPreset) + 1) % order.length];
    const updated = { ...settings, cameraPreset: next };
    setSettings(updated);
    UIManager.saveSettings(updated);
    raceMgrRef.current?.updateLiveSettings(updated);
    showToast(
      `📷 Kamera: ${next === 'close' ? 'Yakın' : next === 'normal' ? 'Normal' : 'Uzak'}`
    );
  };

  // ==================== 1. ŞİFRELİ ODA GİRİŞ EKRANI ====================
  if (needPassword) {
    return (
      <div className={`reka-rc-viewport ${isPortraitRotated ? 'reka-rc-viewport--rotated' : ''}`}>
        <div className="reka-rc-modal-overlay" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 320, padding: 18, borderRadius: 16, background: '#110f24', border: '1px solid #a855f7' }}>
            <h3 style={{ margin: '0 0 8px' }}>🔒 Şifreli Yarış Odası</h3>
            <input
              type="password"
              placeholder="Oda Şifresini Gir"
              value={passwordPrompt}
              onChange={(e) => setPasswordPrompt(e.target.value)}
              style={{ width: '100%', padding: 9, borderRadius: 9, background: '#070612', color: '#fff', border: '1px solid #6d28d9', marginBottom: 10 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="reka-rc-nav-btn" style={{ flex: 1 }} onClick={() => navigate('/games/racing')}>
                Geri
              </button>
              <button
                type="button"
                className="reka-rc-save-btn"
                style={{ flex: 1 }}
                disabled={busy}
                onClick={() => {
                  if (roomCode) void attemptCodeJoin(passwordPrompt);
                  else if (roomId) {
                    void lobbyMgr
                      .joinLobby({
                        roomId,
                        password: passwordPrompt,
                        vehicleId: localVehicleId,
                        customization: localCust,
                      })
                      .then(() => {
                        setNeedPassword(false);
                        void reloadBundle();
                      })
                      .catch((err) => showToast(formatRacingErrorMessage(err)));
                  }
                }}
              >
                Giriş Yap
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. YARIŞ SONU 3D PODYUM & SOSYAL SONUÇ EKRANI ====================
  if (finalStandings) {
    const trackName = getTrackSpec(
      isPractice ? searchParams.get('track') || 'neon_metropol' : bundle?.room.track_id || 'neon_metropol'
    ).name;

    return (
      <div className={`reka-rc-viewport ${isPortraitRotated ? 'reka-rc-viewport--rotated' : ''}`}>
        <canvas ref={podiumCanvasRef} className="reka-rc-canvas" />

        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(90deg, rgba(6,5,16,0.18) 0%, rgba(6,5,16,0.88) 54%, rgba(6,5,16,0.96) 100%)',
            display: 'grid',
            gridTemplateColumns: '1.05fr 1fr',
            padding: '14px 18px',
            zIndex: 20,
          }}
        >
          {/* Sol: 3B İlk 3 Podyum Etiketleri + Ödül Kartı */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <span className="reka-rc-class-chip">🏁 YARIŞ TAMAMLANDI · {trackName}</span>
              <h1 style={{ margin: '6px 0 2px', fontSize: 24, fontStyle: 'italic', fontWeight: 900 }}>
                🏆 3D ŞAMPİYONLAR PODYUMU
              </h1>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                {finalStandings.slice(0, 3).map((p, i) => (
                  <div
                    key={p.id}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 10,
                      background: 'rgba(13,12,28,0.82)',
                      border: `1px solid ${i === 0 ? '#facc15' : i === 1 ? '#94a3b8' : '#d97706'}`,
                      fontSize: 11.5,
                    }}
                  >
                    <strong>
                      {i === 0 ? '🥇 1.' : i === 1 ? '🥈 2.' : '🥉 3.'} {p.displayName}
                    </strong>
                    <div style={{ fontSize: 10, color: '#cbd5e1' }}>
                      {getVehicleSpec(p.vehicleId).name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {reward && (
              <div
                style={{
                  maxWidth: 370,
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: 'rgba(14,12,32,0.88)',
                  border: '1px solid rgba(192,132,252,0.5)',
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#e9d5ff', marginBottom: 6 }}>
                  KAZANILAN ÖDÜLLER (Tamamlama + Temiz Sürüş + Drift + Hız + Sollama)
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 13, fontWeight: 900 }}>
                  <span style={{ color: '#facc15' }}>+{reward.coinsEarned} 🪙</span>
                  <span style={{ color: '#38bdf8' }}>+{reward.xpEarned} XP</span>
                  <span style={{ color: '#c084fc' }}>+{reward.carXpEarned} Araç XP</span>
                  {reward.mmrDelta !== 0 && (
                    <span style={{ color: reward.mmrDelta > 0 ? '#34d399' : '#fb7185' }}>
                      {reward.mmrDelta > 0 ? `+${reward.mmrDelta}` : reward.mmrDelta} MMR
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sağ: 1..10 Sıralama Listesi + Yarış Sonrası Sosyal Butonlar */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden' }}>
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {finalStandings.map((r, idx) => {
                const isMe = r.userId === user?.id;
                const canSocial = !r.isBot && !isMe;
                return (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: 10,
                      background: isMe ? 'rgba(109,40,217,0.55)' : 'rgba(15,23,42,0.82)',
                      border: isMe ? '1px solid #c084fc' : '1px solid rgba(148,163,184,0.18)',
                      fontSize: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ width: 22 }}>{idx + 1}.</strong>
                      <div>
                        <strong>{r.displayName}</strong>{' '}
                        <span style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          ({getVehicleSpec(r.vehicleId).name})
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 11.5, color: '#cbd5e1' }}>
                        {r.eliminated
                          ? 'ELENDİ'
                          : UIManager.formatRaceClock(r.finishTimeMs)}
                      </span>
                      {canSocial && (
                        <>
                          <button
                            type="button"
                            className="reka-rc-icon-btn"
                            style={{ width: 28, height: 28 }}
                            title="Arkadaş Ekle"
                            disabled={addedFriendIds.has(r.userId)}
                            onClick={async () => {
                              if (!user) return;
                              await RekaIntegration.addFriendAfterRace(user.id, r.userId).catch(() => undefined);
                              setAddedFriendIds((s) => new Set(s).add(r.userId));
                              showToast(`✓ @${r.username} takip edildi!`);
                            }}
                          >
                            {addedFriendIds.has(r.userId) ? <Check size={13} /> : <UserPlus size={13} />}
                          </button>
                          <button
                            type="button"
                            className="reka-rc-icon-btn"
                            style={{ width: 28, height: 28 }}
                            title="Profili Gör"
                            onClick={() => navigate(`/u/${r.username}`)}
                          >
                            <Eye size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Yarış Sonrası 4 Ana Aksiyon: Rövanş İste / Yeni Yarış / Lobiye Dön / Garaj */}
            <div style={{ display: 'flex', gap: 7, marginTop: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {!isPractice && bundle?.room.id && (
                <button
                  type="button"
                  className="reka-rc-nav-btn"
                  style={{ height: 36, borderColor: '#38bdf8' }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const remRoom = await lobbyMgr.rematch(bundle.room.id);
                      setFinalStandings(null);
                      setReward(null);
                      navigate(`/games/racing/${remRoom.id}`);
                    } catch (err) {
                      showToast(formatRacingErrorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <RefreshCw size={14} /> <span>Rövanş İste</span>
                </button>
              )}

              <button
                type="button"
                className="reka-rc-play-cta"
                style={{ padding: '8px 16px', fontSize: 13 }}
                disabled={busy}
                onClick={async () => {
                  if (isPractice) {
                    setFinalStandings(null);
                    setReward(null);
                    return;
                  }
                  setBusy(true);
                  try {
                    const nextRoom = await matchMgr.findQuickRace({
                      vehicleId: localVehicleId,
                      customization: localCust,
                    });
                    setFinalStandings(null);
                    setReward(null);
                    navigate(`/games/racing/${nextRoom.id}`);
                  } catch (err) {
                    showToast(formatRacingErrorMessage(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Play size={14} fill="currentColor" /> <span>Yeni Yarış</span>
              </button>

              <button
                type="button"
                className="reka-rc-nav-btn"
                style={{ height: 36 }}
                onClick={async () => {
                  if (bundle?.room.id) {
                    await lobbyMgr.leave(bundle.room.id).catch(() => undefined);
                  }
                  navigate('/games/racing');
                }}
              >
                <Trophy size={14} /> <span>Lobiye Dön</span>
              </button>
            </div>
          </div>
        </div>

        {toast && <div className="reka-rc-center-banner">{toast}</div>}
      </div>
    );
  }

  // ==================== 3. GERÇEK ZAMANLI MULTIPLAYER BEKLEME LOBİSİ (2–10 OYUNCU) ====================
  if (!isPractice && (!bundle || bundle.room.phase === 'lobby')) {
    const rm = bundle?.room;
    const track = getTrackSpec(rm?.track_id || 'neon_metropol');
    const racers = (bundle?.players || []).filter((p) => !p.is_spectator);
    const isHost = rm?.host_id === user?.id;
    const myRow = racers.find((p) => p.user_id === user?.id);

    return (
      <div className={`reka-rc-viewport ${isPortraitRotated ? 'reka-rc-viewport--rotated' : ''}`}>
        <div
          className="reka-rc-modal-overlay"
          style={{
            background: `linear-gradient(135deg, #070514 0%, ${track.palette.skyTop}ee 60%, ${track.palette.skyBottom}aa 100%)`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="reka-rc-icon-btn"
                onClick={async () => {
                  if (rm?.id) await lobbyMgr.leave(rm.id).catch(() => undefined);
                  navigate('/games/racing');
                }}
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <strong style={{ fontSize: 15.5, fontStyle: 'italic' }}>
                  🏎️ YARIŞ LOBİSİ · { rm ? `#${rm.room_code}` : 'Bağlanıyor...' }
                </strong>
                <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                  {racers.length}/{rm?.max_players ?? 10} Oyuncu · Hedef 6–10 Oyuncu (En az 2 kişiyle veya botlarla başlar)
                </div>
              </div>
            </div>

            {rm && (
              <div style={{ display: 'flex', gap: 7 }}>
                <button
                  type="button"
                  className="reka-rc-nav-btn"
                  style={{ height: 34 }}
                  onClick={() => {
                    void navigator.clipboard?.writeText(rm.room_code);
                    showToast(`📋 Oda kodu kopyalandı: ${rm.room_code}`);
                  }}
                >
                  <Copy size={14} /> <span>{rm.room_code}</span>
                </button>
                <button
                  type="button"
                  className="reka-rc-nav-btn"
                  style={{ height: 34 }}
                  onClick={() => {
                    setInviteModalOpen(true);
                    if (user?.id) {
                      void RekaIntegration.fetchFriendsWithRacingStatus(user.id).then(setFriends);
                    }
                  }}
                >
                  <Users size={14} /> <span>Arkadaş Davet Et</span>
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 14, marginTop: 12, flex: 1, overflow: 'hidden' }}>
            {/* Sol: Oyuncu Grid Listesi (2–10 Koltuk) */}
            <div style={{ background: 'rgba(10,11,24,0.82)', borderRadius: 14, padding: 12, overflowY: 'auto', border: '1px solid rgba(168,85,247,0.3)' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#e9d5ff', marginBottom: 8 }}>
                BAŞLANGIÇ GRİDİ ({racers.length} / {rm?.max_players ?? 10})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                {racers.map((pl, idx) => {
                  const rMeta = RANK_TIER_META[pl.rank_tier || 'bronze'];
                  return (
                    <div
                      key={pl.user_id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: pl.user_id === user?.id ? 'rgba(109,40,217,0.45)' : 'rgba(15,23,42,0.85)',
                        border: pl.is_ready ? '1px solid #34d399' : '1px solid rgba(148,163,184,0.2)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <strong>
                          #{idx + 1} {pl.display_name || pl.username}
                        </strong>
                        <span style={{ color: pl.is_ready ? '#34d399' : '#fbbf24', fontSize: 10.5, fontWeight: 800 }}>
                          {pl.user_id === rm?.host_id ? '👑 KURUCU' : pl.is_ready ? '✓ HAZIR' : 'BEKLİYOR'}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 3 }}>
                        {getVehicleSpec(pl.vehicle_id).name} ·{' '}
                        <span style={{ color: rMeta.color }}>
                          {rMeta.badge} {rMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sağ: Seçilen Pist Özeti & Oda Sahibi Kontrolleri */}
            <div style={{ background: 'rgba(10,11,24,0.82)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: '1px solid rgba(56,189,248,0.28)' }}>
              <div>
                <span className="reka-rc-class-chip">
                  {RACE_MODE_META[rm?.race_mode || 'classic'].icon}{' '}
                  {RACE_MODE_META[rm?.race_mode || 'classic'].label}
                </span>
                <h2 style={{ margin: '6px 0 4px', fontSize: 20, fontStyle: 'italic' }}>
                  {track.name}
                </h2>
                <p style={{ margin: '0 0 8px', fontSize: 11.5, color: '#cbd5e1' }}>
                  {rm?.lap_count ?? track.defaultLaps} Tur · Hava: {rm?.weather ?? 'clear'} ·{' '}
                  {rm?.nitro_enabled ? 'Nitro Açık' : 'Nitro Kapalı'} ·{' '}
                  {rm?.collisions_enabled ? 'Çarpışma Açık' : 'Hayalet Modu'} ·{' '}
                  {rm?.ai_bots_enabled ? `Botlar (${rm.ai_difficulty})` : 'Sadece Gerçek Oyuncular'}
                </p>

                {isHost && rm && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <select
                      value={rm.track_id}
                      onChange={(e) => {
                        const sp = getTrackSpec(e.target.value);
                        void lobbyMgr.updateSettings(rm.id, {
                          trackId: sp.id,
                          lapCount: sp.defaultLaps,
                        });
                      }}
                      style={{ flex: 1, padding: 6, borderRadius: 8, background: '#090d16', color: '#fff', fontSize: 11.5 }}
                    >
                      {TRACKS_CATALOG.map((t) => (
                        <option key={t.id} value={t.id}>
                          #{t.index} {t.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={rm.lap_count}
                      onChange={(e) =>
                        void lobbyMgr.updateSettings(rm.id, { lapCount: Number(e.target.value) })
                      }
                      style={{ width: 84, padding: 6, borderRadius: 8, background: '#090d16', color: '#fff', fontSize: 11.5 }}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 10].map((l) => (
                        <option key={l} value={l}>
                          {l} Tur
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                {!isHost && rm && (
                  <button
                    type="button"
                    className="reka-rc-save-btn"
                    onClick={() =>
                      void lobbyMgr.toggleReady(
                        rm.id,
                        !myRow?.is_ready,
                        localVehicleId,
                        localCust
                      )
                    }
                  >
                    {myRow?.is_ready ? 'HAZIR (İptal)' : '✓ HAZIRIM'}
                  </button>
                )}

                {isHost && rm && (
                  <button
                    type="button"
                    className="reka-rc-play-cta"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await lobbyMgr.startRace(rm.id);
                        await reloadBundle();
                      } catch (err) {
                        showToast(formatRacingErrorMessage(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Play size={16} fill="currentColor" />
                    <span>YARIŞI BAŞLAT</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Arkadaşa Reka Mesajlarından "Yarışa Davet" Kartı Gönderme Modalı */}
          {inviteModalOpen && rm && (
            <div className="reka-rc-modal-overlay" style={{ background: 'rgba(6,5,16,0.94)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong>📨 REKA MESAJLARINDAN YARIŞA DAVET KARTI GÖNDER</strong>
                <button
                  type="button"
                  className="reka-rc-nav-btn"
                  style={{ height: 32 }}
                  onClick={() => setInviteModalOpen(false)}
                >
                  Kapat
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, overflowY: 'auto' }}>
                {friends.map((fr) => (
                  <div
                    key={fr.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: 'rgba(20,18,42,0.88)',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 12.5 }}>{fr.display_name || fr.username}</strong>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>@{fr.username}</div>
                    </div>
                    <button
                      type="button"
                      className="reka-rc-save-btn"
                      style={{ padding: '5px 12px', fontSize: 11 }}
                      onClick={async () => {
                        if (!user) return;
                        await RekaIntegration.sendRaceInviteCardToFriend({
                          senderId: user.id,
                          senderDisplayName: rekaProfile?.display_name || rekaProfile?.username || 'Oyuncu',
                          senderUsername: rekaProfile?.username || 'reka',
                          targetUserId: fr.id,
                          room: rm,
                          playerCount: racers.length,
                        });
                        showToast(`🏎️ @${fr.username} sohbetine Yarışa Davet kartı gönderildi!`);
                      }}
                    >
                      <Send size={12} /> Gönder
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {toast && <div className="reka-rc-center-banner">{toast}</div>}
      </div>
    );
  }

  // ==================== 4. TAM EKRAN 3D YARIŞ SAHNESİ & MOBİL HUD (REFERANS GÖRSEL 4!) ====================
  const litSegments = Math.round(((hud?.nitroAmount ?? 55) / 100) * 10);

  return (
    <div className={`reka-rc-viewport ${isPortraitRotated ? 'reka-rc-viewport--rotated' : ''}`}>
      <canvas ref={raceCanvasRef} className="reka-rc-canvas" />

      {/* Yüksek Hız & Nitro Ekran Hız Çizgileri */}
      {settings.showSpeedLines && ((hud?.isNitroActive ?? false) || (hud?.speedKmh ?? 0) > 295) && (
        <div className="reka-rc-speedlines" />
      )}

      {/* SOL ÜST: POZİSYON (3 / 10) + İLK 4 CANLI SIRALAMA */}
      <div className="reka-rc-hud-topleft">
        <div className="reka-rc-pos-box">
          <span className="reka-rc-pos-main">{hud?.position ?? 1}</span>
          <span className="reka-rc-pos-sub">/ {hud?.totalRacers ?? 8}</span>
        </div>

        <div className="reka-rc-mini-board">
          {(hud?.leaderboard || []).slice(0, 4).map((row) => {
            const isMe = row.userId === user?.id;
            return (
              <div
                key={row.id}
                className={`reka-rc-mini-row ${isMe ? 'reka-rc-mini-row--me' : ''}`}
              >
                <strong style={{ width: 14 }}>{row.position}</strong>
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: 1,
                  }}
                >
                  {row.displayName}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ÜST ORTA: TUR (🏁 2 / 4), SÜRE VE MOD SAYAÇLARI */}
      <div className="reka-rc-hud-topcenter">
        <div className="reka-rc-lap-pill">
          🏁 {hud?.currentLap ?? 1} / {hud?.totalLaps ?? 4}
        </div>
        <div
          style={{
            padding: '5px 12px',
            borderRadius: 9,
            background: 'rgba(13,12,28,0.82)',
            border: '1px solid rgba(148,163,184,0.3)',
            fontFamily: 'monospace',
            fontSize: 13,
            fontWeight: 800,
          }}
        >
          {UIManager.formatRaceClock(hud?.elapsedMs ?? 0)}
        </div>

        {hud?.modeTimerSec !== null && hud?.modeTimerSec !== undefined && (
          <div
            style={{
              padding: '5px 12px',
              borderRadius: 9,
              background: 'rgba(190,18,60,0.86)',
              border: '1px solid #fda4af',
              fontSize: 12.5,
              fontWeight: 900,
            }}
          >
            ⏱️ {hud.modeTimerSec}sn
          </div>
        )}

        {hud?.finishCountdownSec !== null && hud?.finishCountdownSec !== undefined && (
          <div
            style={{
              padding: '5px 12px',
              borderRadius: 9,
              background: 'rgba(217,119,6,0.9)',
              border: '1px solid #fde68a',
              fontSize: 12.5,
              fontWeight: 900,
            }}
          >
            🏁 Bitiş Süresi: {hud.finishCountdownSec}sn
          </div>
        )}

        {hud?.teamScores && (
          <div
            style={{
              padding: '5px 10px',
              borderRadius: 9,
              background: 'rgba(13,12,28,0.86)',
              fontSize: 11.5,
              fontWeight: 900,
            }}
          >
            <span style={{ color: '#38bdf8' }}>Mavi {hud.teamScores.team1Points}</span> ·{' '}
            <span style={{ color: '#fb7185' }}>Kırmızı {hud.teamScores.team2Points}</span>
          </div>
        )}

        {hud?.connectionState === 'reconnecting' && (
          <div
            style={{
              padding: '5px 10px',
              borderRadius: 9,
              background: 'rgba(234,88,12,0.92)',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11.5,
              fontWeight: 800,
            }}
          >
            <WifiOff size={13} /> Yeniden Bağlanıyor ({hud.reconnectRemainingSec}sn)
          </div>
        )}
      </div>

      {/* SAĞ ÜST HIZLI KAMERA / PİSTE DÖN / ÇIKIŞ İKONLARI + MİNİ HARİTA */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 142,
          display: 'flex',
          gap: 6,
          zIndex: 20,
        }}
      >
        <button
          type="button"
          className="reka-rc-icon-btn"
          title="Sürüş Kontrolü (Joystick / Yön Tuşları) & Ayarlar"
          onClick={() => setLiveControlsModalOpen((v) => !v)}
        >
          <Settings size={16} />
        </button>
        <button
          type="button"
          className="reka-rc-icon-btn"
          title="Kamera Açısı (Yakın / Normal / Uzak)"
          onClick={cycleCameraPreset}
        >
          <Camera size={16} />
        </button>
        <button
          type="button"
          className="reka-rc-icon-btn"
          title="Son Checkpoint'e Sıfırla"
          onClick={() => raceMgrRef.current?.inputManager.requestManualReset()}
        >
          <RotateCcw size={16} />
        </button>
        <button
          type="button"
          className="reka-rc-icon-btn"
          title="Garaja Çık"
          onClick={async () => {
            if (bundle?.room.id) await lobbyMgr.leave(bundle.room.id).catch(() => undefined);
            navigate('/games/racing');
          }}
        >
          <ArrowLeft size={16} />
        </button>
      </div>

      <div className="reka-rc-hud-minimap">
        <canvas ref={minimapCanvasRef} width={118} height={118} />
      </div>

      {/* ORTA 3 - 2 - 1 - BAŞLA! VE BİLDİRİMLER */}
      {hud?.countdownLabel && (
        <div className="reka-rc-center-countdown">{hud.countdownLabel}</div>
      )}
      {(hud?.bannerMessage || toast) && (
        <div className="reka-rc-center-banner">{toast || hud?.bannerMessage}</div>
      )}

      {/* ALT ORTA: HIZ GÖSTERGESİ (287 KM/H) + VİTES + SEGMENTLİ NİTRO BARI */}
      <div className="reka-rc-hud-speedbox">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8 }}>
          <span className="reka-rc-speed-num">{hud?.speedKmh ?? 0}</span>
          <span style={{ fontSize: 12, fontWeight: 900, color: '#cbd5e1', fontStyle: 'italic' }}>
            KM/H
          </span>
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 5,
              background: 'rgba(168,85,247,0.32)',
              color: '#e9d5ff',
              fontSize: 11,
              fontWeight: 900,
            }}
          >
            V{hud?.gear ?? 1}
          </span>
        </div>

        <div className="reka-rc-nitro-segments">
          {Array.from({ length: 10 }).map((_, idx) => (
            <span
              key={idx}
              className={`reka-rc-nitro-seg ${idx < litSegments ? 'reka-rc-nitro-seg--lit' : ''}`}
            />
          ))}
        </div>
      </div>

      {/* YARIŞ İÇİ CANLI KONTROL SEÇİCİ (DÖRT YÖN / JOYSTICK / YÖN OKLARI / EĞİM) */}
      {liveControlsModalOpen && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            right: 142,
            width: 310,
            padding: 13,
            borderRadius: 15,
            background: 'rgba(10, 9, 24, 0.94)',
            border: '1.5px solid rgba(192, 132, 252, 0.65)',
            backdropFilter: 'blur(14px)',
            zIndex: 40,
            fontSize: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ color: '#e9d5ff' }}>🕹️ Sürüş Kontrolü & Ayarlar</strong>
            <button
              type="button"
              className="reka-rc-nav-btn"
              style={{ height: 26, padding: '0 9px', fontSize: 11 }}
              onClick={() => setLiveControlsModalOpen(false)}
            >
              Tamam
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 9 }}>
            {(
              [
                { id: 'dpad', label: '十字 Dört Yön Tuşu' },
                { id: 'joystick', label: '🕹️ Analog Joystick' },
                { id: 'arrows', label: '⬅️➡️ Oklar + Pedal' },
                { id: 'tilt', label: '📱 Telefon Eğimi' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`reka-rc-nav-btn ${settings.controlScheme === opt.id ? 'reka-rc-nav-btn--selected' : ''}`}
                style={{ height: 34, fontSize: 11, justifyContent: 'center' }}
                onClick={() => {
                  const next = { ...settings, controlScheme: opt.id };
                  setSettings(next);
                  UIManager.saveSettings(next);
                  raceMgrRef.current?.inputManager.clearAllTouches();
                  raceMgrRef.current?.updateLiveSettings(next);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
            <span>Hassasiyet ({(settings.joystickSensitivity ?? 1.0).toFixed(2)}x)</span>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={settings.joystickSensitivity ?? 1.0}
              onChange={(e) => {
                const v = Number(e.target.value);
                const next = { ...settings, joystickSensitivity: v, tiltSensitivity: v };
                setSettings(next);
                UIManager.saveSettings(next);
                raceMgrRef.current?.updateLiveSettings(next);
              }}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Otomatik Gaz Desteği</span>
            <input
              type="checkbox"
              checked={Boolean(settings.autoThrottle)}
              onChange={(e) => {
                const next = { ...settings, autoThrottle: e.target.checked };
                setSettings(next);
                UIManager.saveSettings(next);
                raceMgrRef.current?.updateLiveSettings(next);
              }}
            />
          </label>
        </div>
      )}

      {/* SOL ALT KONTROLLER: DÖRT YÖN TUŞU / ANALOG JOYSTICK / YÖN OKLARI / EĞİM */}
      {!isSpectatorQuery && settings.controlScheme === 'dpad' && (
        <div className="reka-rc-dpad" aria-label="Dört Yön Sürüş Kontrolü">
          <button
            type="button"
            className={`reka-rc-dpad-btn reka-rc-dpad-btn--up ${pressedBtns.up ? 'reka-rc-dpad-btn--pressed' : ''}`}
            aria-label="Gaz"
            {...bindTouchBtn('up')}
          >
            <ArrowUp size={24} />
          </button>
          <button
            type="button"
            className={`reka-rc-dpad-btn reka-rc-dpad-btn--left ${pressedBtns.left ? 'reka-rc-dpad-btn--pressed' : ''}`}
            aria-label="Sola Direksiyon"
            {...bindTouchBtn('left')}
          >
            <ArrowLeft size={24} />
          </button>
          <button
            type="button"
            className={`reka-rc-dpad-btn reka-rc-dpad-btn--right ${pressedBtns.right ? 'reka-rc-dpad-btn--pressed' : ''}`}
            aria-label="Sağa Direksiyon"
            {...bindTouchBtn('right')}
          >
            <ArrowRight size={24} />
          </button>
          <button
            type="button"
            className={`reka-rc-dpad-btn reka-rc-dpad-btn--down ${pressedBtns.down ? 'reka-rc-dpad-btn--pressed' : ''}`}
            aria-label="Fren ve Geri Vites"
            {...bindTouchBtn('down')}
          >
            <ArrowDown size={24} />
          </button>
        </div>
      )}

      {!isSpectatorQuery && settings.controlScheme === 'arrows' && (
        <div
          style={{
            position: 'absolute',
            left: 18,
            bottom: 22,
            display: 'flex',
            gap: 12,
            zIndex: 22,
          }}
        >
          <button
            type="button"
            className={`reka-rc-dpad-btn ${pressedBtns.left ? 'reka-rc-dpad-btn--pressed' : ''}`}
            style={{ position: 'static', width: 72, height: 66 }}
            aria-label="Sola Direksiyon"
            {...bindTouchBtn('left')}
          >
            <ArrowLeft size={28} />
          </button>
          <button
            type="button"
            className={`reka-rc-dpad-btn ${pressedBtns.right ? 'reka-rc-dpad-btn--pressed' : ''}`}
            style={{ position: 'static', width: 72, height: 66 }}
            aria-label="Sağa Direksiyon"
            {...bindTouchBtn('right')}
          >
            <ArrowRight size={28} />
          </button>
        </div>
      )}

      {!isSpectatorQuery && settings.controlScheme === 'joystick' && (
        <div
          style={{
            position: 'absolute',
            left: 22,
            bottom: 18,
            width: 146,
            height: 146,
            borderRadius: '50%',
            border: '2px solid rgba(192,132,252,0.62)',
            background: 'radial-gradient(circle, rgba(88,28,135,0.28), rgba(14,11,32,0.58))',
            boxShadow: '0 0 22px rgba(168,85,247,0.28)',
            zIndex: 22,
            touchAction: 'none',
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            joyOriginRef.current = { x: cx, y: cy };
            const rawDx = e.clientX - cx;
            const rawDy = e.clientY - cy;
            const dx = isPortraitRotated ? rawDy : rawDx;
            const dy = isPortraitRotated ? -rawDx : rawDy;
            const nx = Math.max(-1, Math.min(1, dx / 54));
            const ny = Math.max(-1, Math.min(1, dy / 54));
            // Parmağı merkeze koyduğunda dahi gaz akışı başlasın veya yukarı ittikçe artsın
            const effY = Math.abs(ny) < 0.18 ? -0.82 : ny;
            setJoyVec({ x: nx, y: ny, active: true });
            raceMgrRef.current?.inputManager.setJoystickVector(nx, effY, true);
          }}
          onPointerMove={(e) => {
            if (!joyOriginRef.current) return;
            const rawDx = e.clientX - joyOriginRef.current.x;
            const rawDy = e.clientY - joyOriginRef.current.y;
            const dx = isPortraitRotated ? rawDy : rawDx;
            const dy = isPortraitRotated ? -rawDx : rawDy;
            const dist = Math.hypot(dx, dy);
            const maxR = 54;
            const clampedScale = dist > maxR ? maxR / dist : 1;
            const nx = (dx * clampedScale) / maxR;
            const ny = (dy * clampedScale) / maxR;
            const effY = ny > 0.24 ? ny : -Math.max(0.78, Math.abs(ny));
            setJoyVec({ x: nx, y: ny, active: true });
            raceMgrRef.current?.inputManager.setJoystickVector(nx, effY, true);
          }}
          onPointerUp={() => {
            joyOriginRef.current = null;
            setJoyVec({ x: 0, y: 0, active: false });
            raceMgrRef.current?.inputManager.setJoystickVector(0, 0, false);
          }}
          onPointerCancel={() => {
            joyOriginRef.current = null;
            setJoyVec({ x: 0, y: 0, active: false });
            raceMgrRef.current?.inputManager.setJoystickVector(0, 0, false);
          }}
        >
          {/* Merkez kılavuz çemberi */}
          <div
            style={{
              position: 'absolute',
              inset: 34,
              borderRadius: '50%',
              border: '1px dashed rgba(192,132,252,0.35)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 35%, #e879f9, #7c3aed)',
              border: '2px solid #ffffff',
              boxShadow: '0 0 18px rgba(232,121,249,0.75)',
              left: 45 + joyVec.x * 42,
              top: 45 + joyVec.y * 42,
              pointerEvents: 'none',
            }}
          />
        </div>
      )}

      {!isSpectatorQuery && settings.controlScheme === 'tilt' && (
        <div style={{ position: 'absolute', left: 20, bottom: 20, display: 'flex', gap: 10, zIndex: 22 }}>
          <button
            type="button"
            className="reka-rc-nav-btn"
            onClick={() => {
              raceMgrRef.current?.inputManager.calibrateTilt();
              showToast('📱 Telefon eğim merkezi sıfırlandı');
            }}
          >
            📱 Eğimi Sıfırla
          </button>
        </div>
      )}

      {/* SAĞ ALT KONTROLLER: (JOYSTICK/OKLAR/EĞİM MODUNDA GAZ & FREN PEDALLARI) + DRIFT + NİTRO */}
      {!isSpectatorQuery && (
        <div className="reka-rc-right-controls">
          {settings.controlScheme !== 'dpad' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <button
                type="button"
                className={`reka-rc-dpad-btn ${pressedBtns.down ? 'reka-rc-dpad-btn--pressed' : ''}`}
                style={{ position: 'static', width: 54, height: 56, fontSize: 10.5, fontWeight: 900 }}
                aria-label="Fren"
                {...bindTouchBtn('down')}
              >
                FREN
              </button>
              <button
                type="button"
                className={`reka-rc-dpad-btn ${pressedBtns.up ? 'reka-rc-dpad-btn--pressed' : ''}`}
                style={{
                  position: 'static',
                  width: 58,
                  height: 76,
                  fontSize: 11.5,
                  fontWeight: 900,
                  borderColor: 'rgba(52,211,153,0.65)',
                }}
                aria-label="Gaz Pedalı"
                {...bindTouchBtn('up')}
              >
                GAZ
              </button>
            </div>
          )}

          <button
            type="button"
            className={`reka-rc-drift-btn ${pressedBtns.drift ? 'reka-rc-action-pressed' : ''}`}
            aria-label="El Freni ve Drift"
            {...bindTouchBtn('drift')}
          >
            <span style={{ fontSize: 16 }}>💨</span>
            <span>DRIFT</span>
          </button>

          <button
            type="button"
            className={`reka-rc-nitro-btn ${pressedBtns.nitro ? 'reka-rc-action-pressed' : ''}`}
            aria-label="Nitro"
            {...bindTouchBtn('nitro')}
          >
            <Zap size={24} fill="currentColor" />
            <span>NİTRO</span>
          </button>
        </div>
      )}
    </div>
  );
}
