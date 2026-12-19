import {
  ArrowLeft,
  Car,
  Check,
  Crown,
  Dices,
  Eye,
  Flame,
  Gamepad2,
  Home,
  Lightbulb,
  Lock,
  Play,
  Send,
  Settings,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  getTrackSpec,
  pickRandomTrackExcludingRecent,
  TRACKS_CATALOG,
} from '../games/racing/catalog/tracksCatalog';
import {
  getVehicleSpec,
  VEHICLE_CLASSES,
  VEHICLE_CLASS_LABELS,
  VEHICLES_CATALOG,
} from '../games/racing/catalog/vehiclesCatalog';
import { AudioManager } from '../games/racing/systems/AudioManager';
import { GarageManager } from '../games/racing/systems/GarageManager';
import {
  LobbyManager,
  type PrivateRoomConfig,
} from '../games/racing/systems/LobbyManager';
import {
  MatchmakingManager,
  RANK_TIER_META,
} from '../games/racing/systems/MatchmakingManager';
import {
  RekaIntegration,
  type RekaFriendWithRacingStatus,
} from '../games/racing/systems/RekaIntegration';
import { RACE_MODE_META, UIManager } from '../games/racing/systems/UIManager';
import {
  BUMPER_OPTIONS,
  EXHAUST_OPTIONS,
  HEADLIGHT_COLORS,
  HOOD_OPTIONS,
  NEON_COLORS,
  NITRO_EFFECT_COLORS,
  PAINT_FINISHES,
  PAINT_SWATCHES,
  RIM_OPTIONS,
  SIDE_SKIRT_OPTIONS,
  SPOILER_OPTIONS,
  STICKER_OPTIONS,
  TIRE_OPTIONS,
  VehicleCustomization,
  VINYL_OPTIONS,
  WINDOW_TINT_OPTIONS,
} from '../games/racing/systems/VehicleCustomization';
import type {
  RaceMode,
  RacingGameSettings,
  RacingProfileData,
  VehicleClass,
  VehicleCustomizationConfig,
} from '../games/racing/types';
import {
  formatRacingErrorMessage,
  getOrInitRacingProfile,
  saveRacingVehicleCustomization,
  unlockRacingVehicle,
  type OpenRacingRoomSummary,
} from '../services/racingService';

type GaragePanel =
  | 'home'
  | 'race_hub'
  | 'cars'
  | 'garage_collection'
  | 'customize'
  | 'friends'
  | 'private_room'
  | 'settings';

type CustomizeTab =
  | 'paint'
  | 'rim'
  | 'rimColor'
  | 'tire'
  | 'spoiler'
  | 'hood'
  | 'bumper'
  | 'skirt'
  | 'exhaust'
  | 'headlight'
  | 'neon'
  | 'nitro'
  | 'plate'
  | 'window'
  | 'vinyl'
  | 'sticker';

const CUSTOMIZE_TABS: Array<{ id: CustomizeTab; label: string }> = [
  { id: 'paint', label: 'GÖVDE RENGİ' },
  { id: 'rim', label: 'JANT' },
  { id: 'rimColor', label: 'JANT RENGİ' },
  { id: 'tire', label: 'LASTİK' },
  { id: 'spoiler', label: 'SPOİLER' },
  { id: 'hood', label: 'KAPUT' },
  { id: 'bumper', label: 'TAMPON' },
  { id: 'skirt', label: 'YAN ETEK' },
  { id: 'exhaust', label: 'EGZOZ' },
  { id: 'headlight', label: 'FAR RENGİ' },
  { id: 'neon', label: 'ALT NEON' },
  { id: 'nitro', label: 'NİTRO EFEKTİ' },
  { id: 'vinyl', label: 'KAPLAMA' },
  { id: 'sticker', label: 'STICKER' },
  { id: 'window', label: 'CAM RENGİ' },
  { id: 'plate', label: 'PLAKA' },
];

export function RacingGarageScreen() {
  const { user, profile: rekaProfile } = useAuth();
  const navigate = useNavigate();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const garageMgrRef = useRef<GarageManager | null>(null);
  const audioMgrRef = useRef<AudioManager | null>(null);

  const [isPortraitRotated, setIsPortraitRotated] = useState(
    () => window.innerHeight > window.innerWidth
  );
  const [panel, setPanel] = useState<GaragePanel>('home');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [racingProfile, setRacingProfile] = useState<RacingProfileData | null>(null);
  const [customizationsByCar, setCustomizationsByCar] = useState<
    Record<string, Partial<VehicleCustomizationConfig>>
  >({});
  const [previewCarId, setPreviewCarId] = useState<string>('vortex_s1');
  const [classFilter, setClassFilter] = useState<VehicleClass | 'ALL'>('ALL');

  const [custTab, setCustTab] = useState<CustomizeTab>('paint');
  const [draftCust, setDraftCust] = useState<VehicleCustomizationConfig>(() =>
    VehicleCustomization.resolveConfig('vortex_s1')
  );
  const [headlightsOn, setHeadlightsOn] = useState(true);
  const [engineIdleOn, setEngineIdleOn] = useState(true);

  const [selectedTrackId, setSelectedTrackId] = useState<string>('neon_metropol');
  const [selectedRaceMode, setSelectedRaceMode] = useState<RaceMode>('classic');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinPasswordInput, setJoinPasswordInput] = useState('');

  const [privateCfg, setPrivateCfg] = useState<PrivateRoomConfig>(() =>
    LobbyManager.getDefaultPrivateConfig('neon_metropol')
  );
  const [tournamentTitle, setTournamentTitle] = useState('Reka Grand Prix');
  const [friends, setFriends] = useState<RekaFriendWithRacingStatus[]>([]);
  const [openRooms, setOpenRooms] = useState<OpenRacingRoomSummary[]>([]);
  const [settings, setSettings] = useState<RacingGameSettings>(() => UIManager.loadSettings());

  const lobbyMgr = useMemo(() => new LobbyManager(), []);
  const matchMgr = useMemo(() => new MatchmakingManager(), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Yatay (Landscape) ekran kilidi + dikey tutulursa otomatik 90° yatay adaptör
  useEffect(() => {
    void UIManager.tryLockLandscape();
    const onResize = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortraitRotated(portrait);
      const w = portrait ? window.innerHeight : window.innerWidth;
      const h = portrait ? window.innerWidth : window.innerHeight;
      garageMgrRef.current?.resize(w, h);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      UIManager.unlockOrientation();
    };
  }, []);

  // 3B Garaj Sahnesi Başlatma
  useEffect(() => {
    if (!canvasRef.current) return;
    const gm = new GarageManager();
    const am = new AudioManager();
    garageMgrRef.current = gm;
    audioMgrRef.current = am;

    gm.mount(canvasRef.current, settings.graphicsQuality);
    const portrait = window.innerHeight > window.innerWidth;
    gm.resize(
      portrait ? window.innerHeight : window.innerWidth,
      portrait ? window.innerWidth : window.innerHeight
    );
    gm.setShowcaseVehicle(previewCarId, draftCust);

    return () => {
      gm.dispose();
      am.dispose();
      garageMgrRef.current = null;
      audioMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sunucudan Oyuncu Garaj Profili ve Özelleştirmeleri Yükle
  useEffect(() => {
    let cancelled = false;
    getOrInitRacingProfile()
      .then((res) => {
        if (cancelled) return;
        setRacingProfile(res.profile);
        const map: Record<string, Partial<VehicleCustomizationConfig>> = {};
        for (const [vid, entry] of Object.entries(res.customizations || {})) {
          map[vid] = entry.customization || {};
        }
        setCustomizationsByCar(map);
        const activeCar = res.profile.selected_vehicle_id || 'vortex_s1';
        setPreviewCarId(activeCar);
        const resolved = VehicleCustomization.resolveConfig(activeCar, map[activeCar]);
        setDraftCust(resolved);
        garageMgrRef.current?.setShowcaseVehicle(activeCar, resolved);
      })
      .catch(() => {
        // Çevrimdışı / ilk açılış yedek profili
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Seçilen araç veya kozmetik değiştiğinde 3B Garaj modelini canlı yenile
  useEffect(() => {
    garageMgrRef.current?.setShowcaseVehicle(previewCarId, draftCust);
    const spec = getVehicleSpec(previewCarId);
    audioMgrRef.current?.setVehicleAudioProfile(spec.soundFamily, spec.hasTurbo);
  }, [previewCarId, draftCust]);

  // Arkadaşlar ve Açık Odalar sekmesi açıldığında canlı verileri çek
  useEffect(() => {
    if ((panel === 'friends' || panel === 'race_hub') && user?.id) {
      void RekaIntegration.fetchFriendsWithRacingStatus(user.id).then(setFriends);
      void lobbyMgr.listOpenRooms().then(setOpenRooms);
    }
  }, [panel, user?.id, lobbyMgr]);

  const activeVehicleSpec = useMemo(() => getVehicleSpec(previewCarId), [previewCarId]);
  const selectedTrackSpec = useMemo(() => getTrackSpec(selectedTrackId), [selectedTrackId]);
  const unlockedList = racingProfile?.unlocked_vehicles ?? [
    'vortex_s1',
    'nova_gt',
    'striker_r',
    'titan_xr',
    'tempest',
    'mirage',
    'comet',
    'reka_one',
  ];
  const isCarUnlocked = unlockedList.includes(previewCarId);
  const rankMeta = RANK_TIER_META[racingProfile?.rank_tier ?? 'bronze'];

  const selectCarForPreview = (vehicleId: string) => {
    setPreviewCarId(vehicleId);
    const resolved = VehicleCustomization.resolveConfig(vehicleId, customizationsByCar[vehicleId]);
    setDraftCust(resolved);
  };

  const handleUnlockOrEquipCar = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await unlockRacingVehicle(activeVehicleSpec.id, activeVehicleSpec.priceCoins);
      setRacingProfile(updated);
      showToast(
        isCarUnlocked
          ? `${activeVehicleSpec.name} yarış aracı olarak seçildi!`
          : `🎉 ${activeVehicleSpec.name} garajına eklendi!`
      );
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCustomization = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await saveRacingVehicleCustomization({
        vehicleId: previewCarId,
        customization: draftCust,
        selectVehicle: isCarUnlocked,
      });
      setRacingProfile(updated);
      setCustomizationsByCar((prev) => ({ ...prev, [previewCarId]: draftCust }));
      showToast('✨ Araç özelleştirmeleri kaydedildi!');
      setPanel('home');
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const equippedCarId = isCarUnlocked
    ? previewCarId
    : racingProfile?.selected_vehicle_id || 'vortex_s1';
  const equippedCust = VehicleCustomization.resolveConfig(
    equippedCarId,
    equippedCarId === previewCarId ? draftCust : customizationsByCar[equippedCarId]
  );

  const handleQuickRace = async (preferredTrack?: string | null) => {
    if (busy) return;
    setBusy(true);
    try {
      const room = await matchMgr.findQuickRace({
        vehicleId: equippedCarId,
        customization: equippedCust,
        preferredTrack: preferredTrack ?? null,
        raceMode: selectedRaceMode,
      });
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRankedRace = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const room = await matchMgr.findRankedRace({
        vehicleId: equippedCarId,
        customization: equippedCust,
      });
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRandomTrackRace = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const room = await matchMgr.startRandomTrackRace({
        recentTracks: racingProfile?.recent_tracks ?? [],
        vehicleId: equippedCarId,
        customization: equippedCust,
      });
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePrivateRoom = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const trackToUse = privateCfg.useRandomTrack
        ? pickRandomTrackExcludingRecent(racingProfile?.recent_tracks ?? []).id
        : privateCfg.trackId;
      const room = await lobbyMgr.createPrivateLobby(
        privateCfg,
        trackToUse,
        equippedCarId,
        equippedCust
      );
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStartTournament = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const t1 = pickRandomTrackExcludingRecent(racingProfile?.recent_tracks ?? []);
      const t2 = pickRandomTrackExcludingRecent([t1.id]);
      const t3 = pickRandomTrackExcludingRecent([t1.id, t2.id]);
      const { room } = await matchMgr.createTournamentStageRoom({
        title: tournamentTitle,
        trackIds: [t1.id, t2.id, t3.id],
        maxPlayers: 8,
        vehicleId: equippedCarId,
        customization: equippedCust,
      });
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleInviteFriendWithCard = async (friend: RekaFriendWithRacingStatus) => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const room = await lobbyMgr.createPrivateLobby(
        { ...privateCfg, trackId: selectedTrackId, isPublic: false },
        selectedTrackId,
        equippedCarId,
        equippedCust,
        [friend.id]
      );
      await RekaIntegration.sendRaceInviteCardToFriend({
        senderId: user.id,
        senderDisplayName: rekaProfile?.display_name || rekaProfile?.username || 'Oyuncu',
        senderUsername: rekaProfile?.username || 'reka',
        targetUserId: friend.id,
        room,
        playerCount: 1,
      });
      showToast(`🏎️ @${friend.username} sohbetine Yarışa Davet kartı gönderildi!`);
      navigate(`/games/racing/${room.id}`);
    } catch (err) {
      showToast(formatRacingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const filteredCars = useMemo(() => {
    const base =
      panel === 'garage_collection'
        ? VEHICLES_CATALOG.filter((v) => unlockedList.includes(v.id))
        : VEHICLES_CATALOG;
    if (classFilter === 'ALL') return base;
    return base.filter((v) => v.vehicleClass === classFilter);
  }, [panel, classFilter, unlockedList]);

  const mapPointerX = (e: React.PointerEvent) => (isPortraitRotated ? e.clientY : e.clientX);

  return (
    <div
      className={`reka-rc-viewport ${isPortraitRotated ? 'reka-rc-viewport--rotated' : ''}`}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'CANVAS') {
          audioMgrRef.current?.init(activeVehicleSpec.soundFamily, activeVehicleSpec.hasTurbo);
          if (engineIdleOn) audioMgrRef.current?.startGarageIdle();
          garageMgrRef.current?.onPointerDown(mapPointerX(e));
        }
      }}
      onPointerMove={(e) => garageMgrRef.current?.onPointerMove(mapPointerX(e))}
      onPointerUp={() => garageMgrRef.current?.onPointerUp()}
    >
      <canvas ref={canvasRef} className="reka-rc-canvas" />

      {/* ÜST BAR */}
      <header className="reka-rc-topbar">
        <div className="reka-rc-top-group">
          <button
            type="button"
            className="reka-rc-icon-btn"
            onClick={() => (panel === 'home' ? navigate('/games') : setPanel('home'))}
            aria-label="Geri"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            className="reka-rc-icon-btn"
            onClick={() => navigate('/home')}
            aria-label="Reka Ana Sayfa"
          >
            <Home size={17} />
          </button>
          <div className="reka-rc-brand-badge">
            <strong>REKA VELOCITY 3D</strong>
            <span style={{ fontSize: 11, color: rankMeta.color, fontWeight: 800 }}>
              {rankMeta.badge} {rankMeta.label} ({racingProfile?.mmr ?? 1000})
            </span>
          </div>
        </div>

        <div className="reka-rc-top-group">
          <button
            type="button"
            className={`reka-rc-icon-btn ${headlightsOn ? 'reka-rc-icon-btn--active' : ''}`}
            title="Farları Aç / Kapat"
            onClick={() => {
              const next = garageMgrRef.current?.toggleHeadlights() ?? !headlightsOn;
              setHeadlightsOn(next);
            }}
          >
            <Lightbulb size={17} />
          </button>
          <button
            type="button"
            className={`reka-rc-icon-btn ${engineIdleOn ? 'reka-rc-icon-btn--active' : ''}`}
            title="Motor Rölanti & Egzoz Dumanı"
            onClick={() => {
              const next = !engineIdleOn;
              setEngineIdleOn(next);
              garageMgrRef.current?.setEngineRunning(next);
              if (next) {
                audioMgrRef.current?.init(activeVehicleSpec.soundFamily, activeVehicleSpec.hasTurbo);
                audioMgrRef.current?.startGarageIdle();
              } else {
                audioMgrRef.current?.setVolumes(0, 0, 0);
              }
            }}
          >
            <Flame size={17} />
          </button>
          <div className="reka-rc-currency-pill">
            <span style={{ color: '#facc15' }}>🪙</span>
            <span>{(racingProfile?.coins ?? 25000).toLocaleString('tr-TR')}</span>
          </div>
          <div className="reka-rc-currency-pill">
            <span style={{ color: '#c084fc' }}>💎</span>
            <span>{(racingProfile?.gems ?? 3250).toLocaleString('tr-TR')}</span>
          </div>
          <button
            type="button"
            className="reka-rc-icon-btn"
            onClick={() => setPanel('settings')}
            aria-label="Ayarlar"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* ANA MENÜ SOL BUTONLARI (7 ANA BUTON) */}
      {(panel === 'home' || panel === 'cars' || panel === 'garage_collection') && (
        <nav className="reka-rc-garage-nav" aria-label="Garaj Ana Menü">
          <button
            type="button"
            className="reka-rc-nav-btn reka-rc-nav-btn--hero"
            onClick={() => setPanel('race_hub')}
          >
            <Play size={17} fill="currentColor" />
            <span>YARIŞ</span>
          </button>
          <button
            type="button"
            className={`reka-rc-nav-btn ${panel === 'cars' ? 'reka-rc-nav-btn--selected' : ''}`}
            onClick={() => setPanel(panel === 'cars' ? 'home' : 'cars')}
          >
            <Car size={16} />
            <span>ARABALAR (40)</span>
          </button>
          <button
            type="button"
            className={`reka-rc-nav-btn ${panel === 'garage_collection' ? 'reka-rc-nav-btn--selected' : ''}`}
            onClick={() =>
              setPanel(panel === 'garage_collection' ? 'home' : 'garage_collection')
            }
          >
            <Trophy size={16} />
            <span>GARAJ ({unlockedList.length})</span>
          </button>
          <button
            type="button"
            className="reka-rc-nav-btn"
            onClick={() => setPanel('customize')}
          >
            <Sparkles size={16} />
            <span>ÖZELLEŞTİR</span>
          </button>
          <button
            type="button"
            className="reka-rc-nav-btn"
            onClick={() => setPanel('friends')}
          >
            <Users size={16} />
            <span>ARKADAŞLARLA OYNA</span>
          </button>
          <button
            type="button"
            className="reka-rc-nav-btn"
            onClick={() => setPanel('private_room')}
          >
            <Sliders size={16} />
            <span>ÖZEL ODA</span>
          </button>
          <button
            type="button"
            className="reka-rc-nav-btn"
            onClick={() => setPanel('settings')}
          >
            <Wrench size={16} />
            <span>AYARLAR</span>
          </button>
        </nav>
      )}

      {/* SAĞ ARAÇ KARAKTERİSTİK KARTI (10 FİZİK PARAMETRESİ) */}
      {(panel === 'home' || panel === 'cars' || panel === 'garage_collection') && (
        <aside className="reka-rc-car-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="reka-rc-class-chip">
              {activeVehicleSpec.vehicleClass} · {VEHICLE_CLASS_LABELS[activeVehicleSpec.vehicleClass]}
            </span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {activeVehicleSpec.stats.weight} KG
            </span>
          </div>
          <h2 style={{ margin: '5px 0 2px', fontSize: 19, fontStyle: 'italic', fontWeight: 900 }}>
            {activeVehicleSpec.name}
          </h2>
          <p style={{ margin: '0 0 8px', fontSize: 11, color: '#cbd5e1', lineHeight: 1.3 }}>
            {activeVehicleSpec.tagline}
          </p>

          {[
            { label: 'Maks. Hız', val: `${activeVehicleSpec.stats.maxSpeed} km/s`, pct: ((activeVehicleSpec.stats.maxSpeed - 240) / 180) * 100 },
            { label: 'Hızlanma', val: activeVehicleSpec.stats.acceleration, pct: activeVehicleSpec.stats.acceleration },
            { label: 'Viraj & Tutuş', val: activeVehicleSpec.stats.cornering, pct: (activeVehicleSpec.stats.cornering + activeVehicleSpec.stats.grip) * 0.5 },
            { label: 'Drift', val: activeVehicleSpec.stats.drift, pct: activeVehicleSpec.stats.drift },
            { label: 'Fren & Denge', val: activeVehicleSpec.stats.braking, pct: (activeVehicleSpec.stats.braking + activeVehicleSpec.stats.balance) * 0.5 },
            { label: 'Nitro Güç/Tank', val: activeVehicleSpec.stats.nitroCapacity, pct: activeVehicleSpec.stats.nitroPower },
          ].map((st) => (
            <div key={st.label} className="reka-rc-stat-row">
              <span>{st.label}</span>
              <div className="reka-rc-stat-bar">
                <div
                  className="reka-rc-stat-fill"
                  style={{ width: `${Math.max(12, Math.min(100, st.pct))}%` }}
                />
              </div>
              <strong style={{ width: 48, textAlign: 'right', fontSize: 10.5 }}>{st.val}</strong>
            </div>
          ))}

          <div style={{ marginTop: 10, display: 'flex', gap: 7 }}>
            {isCarUnlocked ? (
              <button
                type="button"
                className="reka-rc-save-btn"
                style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                disabled={busy || racingProfile?.selected_vehicle_id === activeVehicleSpec.id}
                onClick={handleUnlockOrEquipCar}
              >
                {racingProfile?.selected_vehicle_id === activeVehicleSpec.id
                  ? '✓ SEÇİLİ ARAÇ'
                  : 'BU ARACI SEÇ'}
              </button>
            ) : (
              <button
                type="button"
                className="reka-rc-save-btn"
                style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                disabled={busy}
                onClick={handleUnlockOrEquipCar}
              >
                🔓 AÇ ({activeVehicleSpec.priceCoins.toLocaleString('tr-TR')} 🪙)
              </button>
            )}
          </div>
          <div style={{ marginTop: 6, fontSize: 10, color: '#94a3b8', textAlign: 'center' }}>
            Parmağınla aracı sağa-sola döndürerek 360° incele
          </div>
        </aside>
      )}

      {/* ARABALAR / GARAJ KOLEKSİYONU ALT KARUSELİ */}
      {(panel === 'cars' || panel === 'garage_collection') && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 222,
              right: 272,
              top: 58,
              display: 'flex',
              gap: 5,
              overflowX: 'auto',
              zIndex: 19,
            }}
          >
            {(['ALL', ...VEHICLE_CLASSES] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border:
                    classFilter === cls
                      ? '1px solid #c084fc'
                      : '1px solid rgba(148,163,184,0.25)',
                  background:
                    classFilter === cls ? 'rgba(124,58,237,0.75)' : 'rgba(15,23,42,0.78)',
                  color: '#fff',
                  fontSize: 10.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {cls === 'ALL' ? 'TÜMÜ (40)' : cls}
              </button>
            ))}
          </div>

          <div className="reka-rc-bottom-strip">
            {filteredCars.map((car) => {
              const unlocked = unlockedList.includes(car.id);
              const active = car.id === previewCarId;
              return (
                <button
                  key={car.id}
                  type="button"
                  className={`reka-rc-thumb-card ${active ? 'reka-rc-thumb-card--active' : ''}`}
                  onClick={() => selectCarForPreview(car.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        background: car.defaultColor,
                        border: `2px solid ${car.defaultAccent}`,
                      }}
                    />
                    <span style={{ fontSize: 9.5, color: '#c084fc', fontWeight: 800 }}>
                      {car.vehicleClass}
                    </span>
                  </div>
                  <strong style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
                    {car.name}
                  </strong>
                  <span style={{ fontSize: 10, color: unlocked ? '#34d399' : '#fbbf24' }}>
                    {unlocked ? `${car.stats.maxSpeed} km/s` : `🔒 ${car.priceCoins.toLocaleString('tr-TR')} 🪙`}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* ==================== 18 KATEGORİLİ 3D ÖZELLEŞTİRME STÜDYOSU (REFERANS GÖRSEL 1!) ==================== */}
      {panel === 'customize' && (
        <>
          <div
            className="reka-rc-garage-nav"
            style={{ justifyContent: 'flex-start', overflowY: 'auto', paddingRight: 4 }}
          >
            {CUSTOMIZE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`reka-rc-nav-btn ${custTab === t.id ? 'reka-rc-nav-btn--selected' : ''}`}
                style={{ minHeight: 35, flexShrink: 0 }}
                onClick={() => setCustTab(t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {custTab === 'paint' && (
            <aside className="reka-rc-cust-palette">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {PAINT_FINISHES.map((fin) => (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => setDraftCust((d) => ({ ...d, paintFinish: fin.id }))}
                    style={{
                      padding: '5px 4px',
                      borderRadius: 8,
                      border:
                        draftCust.paintFinish === fin.id
                          ? '1px solid #c084fc'
                          : '1px solid rgba(148,163,184,0.25)',
                      background:
                        draftCust.paintFinish === fin.id
                          ? 'rgba(109,40,217,0.65)'
                          : 'rgba(15,23,42,0.75)',
                      color: '#fff',
                      fontSize: 10.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {fin.label}
                  </button>
                ))}
              </div>

              <div className="reka-rc-swatch-grid">
                {PAINT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`reka-rc-swatch ${draftCust.bodyColor === hex ? 'reka-rc-swatch--active' : ''}`}
                    style={{ background: hex }}
                    onClick={() => setDraftCust((d) => ({ ...d, bodyColor: hex }))}
                    aria-label={hex}
                  />
                ))}
              </div>

              <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
                <span>Özel Gövde / Vurgu:</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="color"
                    value={draftCust.bodyColor}
                    onChange={(e) => setDraftCust((d) => ({ ...d, bodyColor: e.target.value }))}
                  />
                  <input
                    type="color"
                    value={draftCust.accentColor}
                    onChange={(e) => setDraftCust((d) => ({ ...d, accentColor: e.target.value }))}
                  />
                </div>
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 10, color: '#94a3b8' }}>
                Kozmetik parçalar aracın hız veya tutuş performansını değiştirmez.
              </p>
            </aside>
          )}

          {custTab === 'plate' && (
            <aside className="reka-rc-cust-palette">
              <label style={{ fontSize: 11.5, fontWeight: 800, display: 'block', marginBottom: 6 }}>
                Özel Araç Plakası (Maks. 9 Karakter)
              </label>
              <input
                type="text"
                maxLength={9}
                value={draftCust.plateText}
                onChange={(e) =>
                  setDraftCust((d) => ({ ...d, plateText: e.target.value.toUpperCase() }))
                }
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1px solid #a855f7',
                  background: '#090d16',
                  color: '#fff',
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                }}
              />
            </aside>
          )}

          <div className="reka-rc-bottom-strip" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', flex: 1 }}>
              {custTab === 'rim' &&
                RIM_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.rimId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, rimId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'rimColor' &&
                PAINT_SWATCHES.slice(0, 12).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.rimColor === hex ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, rimColor: hex }))}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: hex,
                      }}
                    />
                  </button>
                ))}
              {custTab === 'tire' &&
                TIRE_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.tireId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, tireId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'spoiler' &&
                SPOILER_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.spoilerId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, spoilerId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'hood' &&
                HOOD_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.hoodId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, hoodId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'bumper' &&
                BUMPER_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.bumperId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, bumperId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'skirt' &&
                SIDE_SKIRT_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.sideSkirtId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, sideSkirtId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'exhaust' &&
                EXHAUST_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.exhaustId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, exhaustId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'headlight' &&
                HEADLIGHT_COLORS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.headlightColor === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, headlightColor: o.id }))}
                  >
                    <span style={{ color: o.previewColor }}>●</span> <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'neon' &&
                NEON_COLORS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.neonColor === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, neonColor: o.id }))}
                  >
                    <span style={{ color: o.previewColor }}>●</span> <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'nitro' &&
                NITRO_EFFECT_COLORS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.nitroColor === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, nitroColor: o.id }))}
                  >
                    <span style={{ color: o.previewColor }}>🔥</span> <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'vinyl' &&
                VINYL_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.vinylId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, vinylId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'sticker' &&
                STICKER_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.stickerId === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, stickerId: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
              {custTab === 'window' &&
                WINDOW_TINT_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`reka-rc-thumb-card ${draftCust.windowTint === o.id ? 'reka-rc-thumb-card--active' : ''}`}
                    onClick={() => setDraftCust((d) => ({ ...d, windowTint: o.id }))}
                  >
                    <strong>{o.label}</strong>
                  </button>
                ))}
            </div>

            <button
              type="button"
              className="reka-rc-save-btn"
              disabled={busy}
              onClick={handleSaveCustomization}
            >
              ✓ KAYDET
            </button>
          </div>
        </>
      )}

      {/* ==================== YARIŞ & 20 HARİTA SEÇİMİ EKRANI (REFERANS GÖRSEL 2!) ==================== */}
      {panel === 'race_hub' && (
        <div
          className="reka-rc-modal-overlay"
          style={{
            background: `linear-gradient(125deg, rgba(8,6,20,0.94) 0%, ${selectedTrackSpec.palette.skyTop}dd 55%, ${selectedTrackSpec.palette.skyBottom}aa 100%)`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="reka-rc-icon-btn"
                onClick={() => setPanel('home')}
              >
                <ArrowLeft size={18} />
              </button>
              <strong style={{ fontSize: 16, fontStyle: 'italic', letterSpacing: '0.06em' }}>
                🏁 HARİTA & MULTIPLAYER SEÇİMİ
              </strong>
            </div>

            {/* Multiplayer Hızlı Mod Butonları */}
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="reka-rc-nav-btn reka-rc-nav-btn--selected"
                style={{ height: 34 }}
                disabled={busy}
                onClick={() => handleQuickRace(null)}
              >
                <Zap size={14} /> <span>Hızlı Yarış (6–10)</span>
              </button>
              <button
                type="button"
                className="reka-rc-nav-btn"
                style={{ height: 34, borderColor: '#facc15' }}
                disabled={busy}
                onClick={handleRankedRace}
              >
                <Crown size={14} color="#facc15" /> <span>Dereceli Yarış</span>
              </button>
              <button
                type="button"
                className="reka-rc-nav-btn"
                style={{ height: 34 }}
                disabled={busy}
                onClick={handleStartTournament}
              >
                <Trophy size={14} color="#38bdf8" /> <span>Özel Turnuva</span>
              </button>
              <button
                type="button"
                className="reka-rc-nav-btn"
                style={{ height: 34 }}
                onClick={() =>
                  navigate(
                    `/games/racing/practice?track=${selectedTrackId}&mode=${selectedRaceMode}&car=${equippedCarId}`
                  )
                }
              >
                <Gamepad2 size={14} /> <span>Hızlı Antrenman (Botlu)</span>
              </button>
            </div>
          </div>

          {/* Orta Bölüm: Seçili Pist Detayları + 8 Yarış Modu Seçici */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 1fr',
              gap: 16,
              marginTop: 12,
              flex: 1,
              alignItems: 'center',
            }}
          >
            <div>
              <span className="reka-rc-class-chip">
                HARİTA #{selectedTrackSpec.index} / 20 · {selectedTrackSpec.defaultLaps} TUR ·{' '}
                {(selectedTrackSpec.lengthMeters / 1000).toFixed(1)} KM / TUR · TAHMİNİ{' '}
                {selectedTrackSpec.estimatedMinutes}
              </span>
              <h1
                style={{
                  margin: '6px 0 6px',
                  fontSize: 28,
                  fontStyle: 'italic',
                  fontWeight: 900,
                  color: '#fff',
                  textShadow: `0 0 22px ${selectedTrackSpec.palette.neonPrimary}`,
                }}
              >
                {selectedTrackSpec.name}
              </h1>
              <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#e2e8f0', maxWidth: 460 }}>
                {selectedTrackSpec.description}
              </p>

              {/* Pist Uzunluğu / Zorluk / Tempo 5 Kademeli Neon Barlar (Referans Görsel 2!) */}
              {[
                { label: 'Pist Uzunluğu', score: selectedTrackSpec.lengthRating },
                { label: 'Zorluk', score: selectedTrackSpec.difficultyRating },
                { label: 'Tempo', score: selectedTrackSpec.tempoRating },
              ].map((bar) => (
                <div
                  key={bar.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 6,
                    maxWidth: 310,
                  }}
                >
                  <span style={{ width: 105, fontSize: 11.5, color: '#cbd5e1', fontWeight: 700 }}>
                    {bar.label}
                  </span>
                  <div style={{ display: 'flex', gap: 4, flex: 1 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        style={{
                          flex: 1,
                          height: 7,
                          borderRadius: 3,
                          transform: 'skewX(-16deg)',
                          background:
                            n <= bar.score
                              ? selectedTrackSpec.palette.neonPrimary
                              : 'rgba(51,65,85,0.55)',
                          boxShadow:
                            n <= bar.score
                              ? `0 0 8px ${selectedTrackSpec.palette.neonPrimary}`
                              : 'none',
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Sağ Taraf: 8 Yarış Modu + Oda Koduyla Katıl + RASTGELE PİST / OYNA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, alignItems: 'flex-end' }}>
              <div
                style={{
                  width: '100%',
                  padding: 10,
                  borderRadius: 13,
                  background: 'rgba(10,11,24,0.78)',
                  border: '1px solid rgba(168,85,247,0.32)',
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: '#c084fc', marginBottom: 6 }}>
                  YARIŞ MODU (8 MOD):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {(Object.keys(RACE_MODE_META) as RaceMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedRaceMode(m)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 7,
                        border:
                          selectedRaceMode === m
                            ? '1px solid #f43f5e'
                            : '1px solid rgba(148,163,184,0.22)',
                        background:
                          selectedRaceMode === m
                            ? 'rgba(225,29,72,0.55)'
                            : 'rgba(15,23,42,0.7)',
                        color: '#fff',
                        fontSize: 10,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {RACE_MODE_META[m].icon} {RACE_MODE_META[m].label}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 5 }}>
                  {RACE_MODE_META[selectedRaceMode].shortDesc}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="reka-rc-nav-btn"
                  disabled={busy}
                  onClick={() => {
                    const rnd = pickRandomTrackExcludingRecent(
                      racingProfile?.recent_tracks ?? [selectedTrackId]
                    );
                    setSelectedTrackId(rnd.id);
                    void handleRandomTrackRace();
                  }}
                >
                  <Dices size={16} />
                  <span>RASTGELE PİST</span>
                </button>

                <button
                  type="button"
                  className="reka-rc-play-cta"
                  disabled={busy}
                  onClick={() => handleQuickRace(selectedTrackId)}
                >
                  <Play size={17} fill="currentColor" />
                  <span>OYNA</span>
                </button>
              </div>
            </div>
          </div>

          {/* Alt 20 Harita Karuseli */}
          <div
            style={{
              display: 'flex',
              gap: 9,
              overflowX: 'auto',
              paddingTop: 8,
              paddingBottom: 4,
            }}
          >
            {TRACKS_CATALOG.map((tr) => {
              const active = tr.id === selectedTrackId;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setSelectedTrackId(tr.id)}
                  style={{
                    flex: '0 0 148px',
                    padding: '10px 11px',
                    borderRadius: 13,
                    textAlign: 'left',
                    cursor: 'pointer',
                    border: active
                      ? `2px solid ${tr.palette.neonPrimary}`
                      : '1px solid rgba(148,163,184,0.25)',
                    background: `linear-gradient(145deg, ${tr.palette.skyTop}, ${tr.palette.skyBottom})`,
                    boxShadow: active ? `0 0 18px ${tr.palette.neonPrimary}` : 'none',
                    color: '#fff',
                  }}
                >
                  <div style={{ fontSize: 9.5, opacity: 0.85, fontWeight: 800 }}>
                    #{tr.index} · {tr.estimatedMinutes}
                  </div>
                  <strong
                    style={{
                      display: 'block',
                      fontSize: 12,
                      fontStyle: 'italic',
                      marginTop: 3,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {tr.name}
                  </strong>
                  <div style={{ fontSize: 9.5, color: '#e2e8f0', marginTop: 2 }}>
                    {tr.defaultLaps} Tur · {tr.roadWidth}m Yol
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== ARKADAŞLARLA OYNA ("Yarışta" Durumu + Davet Kartı + Oda Kodu) ==================== */}
      {panel === 'friends' && (
        <div className="reka-rc-modal-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" className="reka-rc-icon-btn" onClick={() => setPanel('home')}>
                <ArrowLeft size={18} />
              </button>
              <strong style={{ fontSize: 16 }}>👥 ARKADAŞLARLA YARIŞ & AÇIK LOBİLER</strong>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="Oda Kodu (RACE-4821)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 9,
                  border: '1px solid rgba(168,85,247,0.45)',
                  background: '#0b0a18',
                  color: '#fff',
                  fontSize: 12,
                  width: 146,
                }}
              />
              <input
                type="password"
                placeholder="Şifre (varsa)"
                value={joinPasswordInput}
                onChange={(e) => setJoinPasswordInput(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 9,
                  border: '1px solid rgba(148,163,184,0.3)',
                  background: '#0b0a18',
                  color: '#fff',
                  fontSize: 12,
                  width: 104,
                }}
              />
              <button
                type="button"
                className="reka-rc-save-btn"
                style={{ padding: '6px 14px', fontSize: 12 }}
                disabled={!joinCodeInput.trim() || busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await lobbyMgr.joinLobby({
                      roomCode: joinCodeInput,
                      password: joinPasswordInput || undefined,
                      vehicleId: equippedCarId,
                      customization: equippedCust,
                    });
                    navigate(`/games/racing/${r.id}`);
                  } catch (err) {
                    showToast(formatRacingErrorMessage(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                KATIL
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1, overflowY: 'auto' }}>
            {/* Sol: Reka Arkadaşları ve Canlı "Yarışta" Durumu */}
            <div style={{ background: 'rgba(12,11,26,0.8)', borderRadius: 14, padding: 12, border: '1px solid rgba(168,85,247,0.28)' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8, color: '#e9d5ff' }}>
                REKA ARKADAŞLARIN ({friends.length})
              </div>
              {friends.length === 0 ? (
                <p style={{ fontSize: 12, color: '#94a3b8' }}>
                  Henüz karşılıklı takipleştiğin arkadaş bulunamadı. Oda kodunu paylaşarak davet edebilirsin.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {friends.map((fr) => (
                    <div
                      key={fr.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        borderRadius: 10,
                        background: 'rgba(20,18,40,0.75)',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 12.5 }}>{fr.display_name || fr.username}</strong>
                        <div style={{ fontSize: 11, color: fr.liveRacing.isRacing ? '#34d399' : '#94a3b8' }}>
                          {fr.liveRacing.isRacing
                            ? `🏎️ Yarışta · ${getTrackSpec(fr.liveRacing.trackId || '').name} (${fr.liveRacing.playerCount}/${fr.liveRacing.maxPlayers})`
                            : `@${fr.username}`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {fr.liveRacing.isRacing && fr.liveRacing.roomId && (
                          <button
                            type="button"
                            className="reka-rc-nav-btn reka-rc-nav-btn--selected"
                            style={{ height: 30, padding: '0 10px', fontSize: 11 }}
                            onClick={() => navigate(`/games/racing/${fr.liveRacing.roomId}`)}
                          >
                            Yarışa Katıl
                          </button>
                        )}
                        <button
                          type="button"
                          className="reka-rc-nav-btn"
                          style={{ height: 30, padding: '0 10px', fontSize: 11 }}
                          disabled={busy}
                          onClick={() => handleInviteFriendWithCard(fr)}
                        >
                          <Send size={12} /> <span>Davet Kartı</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sağ: Açık Çok Oyunculu Odalar */}
            <div style={{ background: 'rgba(12,11,26,0.8)', borderRadius: 14, padding: 12, border: '1px solid rgba(56,189,248,0.28)' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8, color: '#bae6fd' }}>
                AKTİF AÇIK YARIŞ ODALARI ({openRooms.length})
              </div>
              {openRooms.length === 0 ? (
                <p style={{ fontSize: 12, color: '#94a3b8' }}>
                  Şu an bekleyen açık lobi yok. &quot;Hızlı Yarış&quot; veya &quot;Özel Oda&quot; ile hemen yeni bir yarış başlat!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {openRooms.map((rm) => (
                    <div
                      key={rm.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'rgba(15,23,42,0.8)',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 12.5 }}>
                          {getTrackSpec(rm.track_id).name} · #{rm.room_code}
                        </strong>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          Kurucu: {rm.host_name} · {rm.player_count}/{rm.max_players} Oyuncu · {rm.lap_count} Tur
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {rm.phase === 'lobby' ? (
                          <button
                            type="button"
                            className="reka-rc-save-btn"
                            style={{ padding: '5px 12px', fontSize: 11 }}
                            onClick={() => navigate(`/games/racing/${rm.id}`)}
                          >
                            {rm.has_password ? <Lock size={11} /> : null} Katıl
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="reka-rc-nav-btn"
                            style={{ height: 30, padding: '0 10px', fontSize: 11 }}
                            onClick={() => navigate(`/games/racing/${rm.id}?spectate=1`)}
                          >
                            <Eye size={12} /> <span>Seyret</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ÖZEL ODA OLUŞTURUCU (TÜM ODA SAHİBİ AYARLARI!) ==================== */}
      {panel === 'private_room' && (
        <div className="reka-rc-modal-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" className="reka-rc-icon-btn" onClick={() => setPanel('home')}>
                <ArrowLeft size={18} />
              </button>
              <strong style={{ fontSize: 16 }}>⚙️ ÖZEL YARIŞ ODASI OLUŞTUR (2–10 OYUNCU)</strong>
            </div>
            <button
              type="button"
              className="reka-rc-play-cta"
              disabled={busy}
              onClick={handleCreatePrivateRoom}
            >
              <Check size={17} /> <span>ODAYI KUR</span>
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 10,
              fontSize: 12,
            }}
          >
            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Oyuncu Sayısı (2–10): <strong>{privateCfg.maxPlayers}</strong></div>
              <input
                type="range"
                min={2}
                max={10}
                value={privateCfg.maxPlayers}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, maxPlayers: Number(e.target.value) }))}
                style={{ width: '100%' }}
              />
            </label>

            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Pist Seçimi:</div>
              <select
                value={privateCfg.useRandomTrack ? '__RANDOM__' : privateCfg.trackId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__RANDOM__') {
                    setPrivateCfg((c) => ({ ...c, useRandomTrack: true }));
                  } else {
                    const sp = getTrackSpec(val);
                    setPrivateCfg((c) => ({
                      ...c,
                      useRandomTrack: false,
                      trackId: val,
                      lapCount: sp.defaultLaps,
                    }));
                  }
                }}
                style={{ width: '100%', marginTop: 5, padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
              >
                <option value="__RANDOM__">🎲 Rastgele Pist (Son 3 Hariç)</option>
                {TRACKS_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.index} {t.name} ({t.estimatedMinutes})
                  </option>
                ))}
              </select>
            </label>

            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Tur Sayısı: <strong>{privateCfg.lapCount} Tur</strong></div>
              <input
                type="range"
                min={1}
                max={12}
                value={privateCfg.lapCount}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, lapCount: Number(e.target.value) }))}
                style={{ width: '100%' }}
              />
            </label>

            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Yarış Modu:</div>
              <select
                value={privateCfg.raceMode}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, raceMode: e.target.value as RaceMode }))}
                style={{ width: '100%', marginTop: 5, padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
              >
                {(Object.keys(RACE_MODE_META) as RaceMode[]).map((m) => (
                  <option key={m} value={m}>
                    {RACE_MODE_META[m].label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Araç Sınıfı Sınırı:</div>
              <select
                value={privateCfg.vehicleClassFilter}
                onChange={(e) =>
                  setPrivateCfg((c) => ({ ...c, vehicleClassFilter: e.target.value as VehicleClass | 'ALL' }))
                }
                style={{ width: '100%', marginTop: 5, padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
              >
                <option value="ALL">Tüm Araç Sınıfları</option>
                {VEHICLE_CLASSES.map((vc) => (
                  <option key={vc} value={vc}>
                    {vc} — {VEHICLE_CLASS_LABELS[vc]}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11 }}>
              <div>Hava Durumu & Zaman:</div>
              <div style={{ display: 'flex', gap: 5, marginTop: 5 }}>
                <select
                  value={privateCfg.weather}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, weather: e.target.value as PrivateRoomConfig['weather'] }))}
                  style={{ flex: 1, padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
                >
                  <option value="clear">Açık</option>
                  <option value="rain">Yağmur</option>
                  <option value="storm">Fırtına</option>
                  <option value="fog">Sis</option>
                  <option value="snow">Kar</option>
                  <option value="dynamic">Değişken</option>
                </select>
                <select
                  value={privateCfg.timeOfDay}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, timeOfDay: e.target.value as PrivateRoomConfig['timeOfDay'] }))}
                  style={{ flex: 1, padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
                >
                  <option value="day">Gündüz</option>
                  <option value="sunset">Gün Batımı</option>
                  <option value="night">Gece</option>
                </select>
              </div>
            </label>

            <div style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Nitro Sistemi</span>
                <input
                  type="checkbox"
                  checked={privateCfg.nitroEnabled}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, nitroEnabled: e.target.checked }))}
                />
              </label>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Araç Çarpışmaları</span>
                <input
                  type="checkbox"
                  checked={privateCfg.collisionsEnabled}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, collisionsEnabled: e.target.checked }))}
                />
              </label>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Performans Eşitleme</span>
                <input
                  type="checkbox"
                  checked={privateCfg.performanceEqualized}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, performanceEqualized: e.target.checked }))}
                />
              </label>
            </div>

            <div style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Yapay Zekâ Rakipleri</span>
                <input
                  type="checkbox"
                  checked={privateCfg.aiBotsEnabled}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, aiBotsEnabled: e.target.checked }))}
                />
              </label>
              <select
                value={privateCfg.aiDifficulty}
                disabled={!privateCfg.aiBotsEnabled}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, aiDifficulty: e.target.value as PrivateRoomConfig['aiDifficulty'] }))}
                style={{ padding: 5, borderRadius: 7, background: '#090d16', color: '#fff' }}
              >
                <option value="easy">Bot Seviyesi: Kolay</option>
                <option value="normal">Bot Seviyesi: Normal</option>
                <option value="hard">Bot Seviyesi: Zor</option>
                <option value="expert">Bot Seviyesi: Uzman</option>
              </select>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Seyirci Modu</span>
                <input
                  type="checkbox"
                  checked={privateCfg.allowSpectators}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, allowSpectators: e.target.checked }))}
                />
              </label>
            </div>

            <div style={{ background: 'rgba(15,23,42,0.8)', padding: 10, borderRadius: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                type="text"
                placeholder="Özel Oda Kodu (İsteğe bağlı)"
                value={privateCfg.customCode}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, customCode: e.target.value.toUpperCase() }))}
                style={{ padding: '5px 8px', borderRadius: 7, background: '#090d16', color: '#fff', border: '1px solid #475569' }}
              />
              <input
                type="password"
                placeholder="Oda Şifresi (İsteğe bağlı)"
                value={privateCfg.roomPassword}
                onChange={(e) => setPrivateCfg((c) => ({ ...c, roomPassword: e.target.value }))}
                style={{ padding: '5px 8px', borderRadius: 7, background: '#090d16', color: '#fff', border: '1px solid #475569' }}
              />
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Herkese Açık Lobi Listesi</span>
                <input
                  type="checkbox"
                  checked={privateCfg.isPublic}
                  onChange={(e) => setPrivateCfg((c) => ({ ...c, isPublic: e.target.checked }))}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ==================== AYARLAR EKRANI (KONTROL ŞEMASI, KAMERA, GRAFİK, FPS, SES) ==================== */}
      {panel === 'settings' && (
        <div className="reka-rc-modal-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" className="reka-rc-icon-btn" onClick={() => setPanel('home')}>
                <ArrowLeft size={18} />
              </button>
              <strong style={{ fontSize: 16 }}>🎛️ KONTROL, GRAFİK VE SES AYARLARI</strong>
            </div>
            <button
              type="button"
              className="reka-rc-save-btn"
              onClick={() => {
                UIManager.saveSettings(settings);
                showToast('✓ Ayarlar kaydedildi!');
                setPanel('home');
              }}
            >
              ✓ KAYDET
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12.5 }}>
            <div style={{ background: 'rgba(15,23,42,0.82)', padding: 12, borderRadius: 12 }}>
              <strong style={{ display: 'block', marginBottom: 8, color: '#c084fc' }}>
                Mobil Sürüş Kontrol Düzeni (Varsayılan: Dört Yön Tuşu)
              </strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {(
                  [
                    { id: 'dpad', label: '十字 Dört Yön Tuşu (↑←→↓)' },
                    { id: 'joystick', label: '🕹️ Analog Joystick' },
                    { id: 'arrows', label: '⬅️➡️ Yön Okları + Pedal' },
                    { id: 'tilt', label: '📱 Telefon Eğimi (Gyro)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`reka-rc-nav-btn ${settings.controlScheme === opt.id ? 'reka-rc-nav-btn--selected' : ''}`}
                    style={{ justifyContent: 'center', fontSize: 11.5, height: 36 }}
                    onClick={() => setSettings((s) => ({ ...s, controlScheme: opt.id }))}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span>Direksiyon / Joystick Hassasiyeti ({(settings.joystickSensitivity ?? 1.0).toFixed(2)}x)</span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={settings.joystickSensitivity ?? 1.0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSettings((s) => ({ ...s, joystickSensitivity: v, tiltSensitivity: v }));
                    }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>Otomatik Gaz Desteği (İsteğe Bağlı)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.autoThrottle)}
                    onChange={(e) => setSettings((s) => ({ ...s, autoThrottle: e.target.checked }))}
                  />
                </label>
              </div>

              <strong style={{ display: 'block', margin: '12px 0 8px', color: '#c084fc' }}>
                Üçüncü Şahıs Kamera Mesafesi
              </strong>
              <div style={{ display: 'flex', gap: 6 }}>
                {(
                  [
                    { id: 'close', label: 'Yakın' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'far', label: 'Uzak' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    className={`reka-rc-nav-btn ${settings.cameraPreset === cam.id ? 'reka-rc-nav-btn--selected' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setSettings((s) => ({ ...s, cameraPreset: cam.id }))}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ background: 'rgba(15,23,42,0.82)', padding: 12, borderRadius: 12 }}>
              <strong style={{ display: 'block', marginBottom: 8, color: '#38bdf8' }}>
                Grafik Kalitesi & FPS Hedefi
              </strong>
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                {(
                  [
                    { id: 'low', label: 'Düşük' },
                    { id: 'medium', label: 'Orta' },
                    { id: 'high', label: 'Yüksek' },
                    { id: 'ultra', label: 'Ultra' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`reka-rc-nav-btn ${settings.graphicsQuality === q.id ? 'reka-rc-nav-btn--selected' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setSettings((s) => ({ ...s, graphicsQuality: q.id }))}
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                {([60, 30] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    className={`reka-rc-nav-btn ${settings.targetFps === fps ? 'reka-rc-nav-btn--selected' : ''}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => setSettings((s) => ({ ...s, targetFps: fps }))}
                  >
                    {fps === 60 ? '60 FPS (Akıcı Performans)' : '30 FPS (Düşük Cihaz / Pil)'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Volume2 size={14} /> <span style={{ width: 92 }}>Motor Sesi</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.engineVolume}
                    onChange={(e) => setSettings((s) => ({ ...s, engineVolume: Number(e.target.value) }))}
                    style={{ flex: 1 }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Volume2 size={14} /> <span style={{ width: 92 }}>Yarış Müziği</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    onChange={(e) => setSettings((s) => ({ ...s, musicVolume: Number(e.target.value) }))}
                    style={{ flex: 1 }}
                  />
                </label>
              </div>
            </div>
          </div>

          <input
            type="hidden"
            value={tournamentTitle}
            onChange={(e) => setTournamentTitle(e.target.value)}
          />
        </div>
      )}

      {toast && <div className="reka-rc-center-banner">{toast}</div>}
    </div>
  );
}
