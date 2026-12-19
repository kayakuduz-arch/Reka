import {
  ArrowLeft,
  Bot,
  Check,
  Coins,
  Globe,
  Lock,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  BOWLING_AVATAR_FRAMES,
  BOWLING_BALLS,
  BOWLING_GAME_MODES,
  BOWLING_HALL_THEMES,
  BOWLING_OUTFITS,
  BOWLING_PRACTICE_DRILLS,
  BOWLING_STRIKE_EFFECTS,
  BOWLING_TRAIL_EFFECTS,
  BOWLING_WIN_ANIMS,
} from '../games/bowling/bowlingCatalog';
import type {
  BowlingGameMode,
  BowlingHallThemeId,
  BowlingLifetimeStats,
  BowlingOpenRoomItem,
  BowlingPlayerCosmetics,
  BowlingPracticeDrillId,
} from '../games/bowling/types';
import {
  createBowlingRoom,
  fetchBowlingLifetimeStats,
  formatBowlingErrorMessage,
  joinBowlingRoom,
  listOpenBowlingRooms,
  loadLocalBowlingCosmetics,
  saveBowlingCosmeticsServer,
} from '../services/bowlingService';
import '../styles/bowling.css';

export function BowlingCreateScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [tab, setTab] = useState<'play' | 'cosmetics' | 'rooms'>('play');
  const [gameMode, setGameMode] = useState<BowlingGameMode>('classic');
  const [hallTheme, setHallTheme] = useState<BowlingHallThemeId>('modern');
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [botCount, setBotCount] = useState<number>(2);
  const [botSkill, setBotSkill] = useState<'easy' | 'normal' | 'pro'>('normal');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [practiceDrill, setPracticeDrill] = useState<BowlingPracticeDrillId>('full_rack');
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const [cosmetics, setCosmetics] = useState<BowlingPlayerCosmetics>(() =>
    loadLocalBowlingCosmetics()
  );
  const [stats, setStats] = useState<BowlingLifetimeStats | null>(null);
  const [openRooms, setOpenRooms] = useState<BowlingOpenRoomItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    if (user?.id) {
      void fetchBowlingLifetimeStats(user.id).then((st) => {
        if (st) {
          setStats(st);
          if (st.selected_cosmetics && Object.keys(st.selected_cosmetics).length > 0) {
            setCosmetics((prev) => ({ ...prev, ...st.selected_cosmetics }));
          }
        }
      });
    }
    void listOpenBowlingRooms().then(setOpenRooms);
  }, [user?.id]);

  const unlockedSet = new Set<string>(
    stats?.unlocked_cosmetics || [
      'classic_black',
      'crimson_red',
      'cobalt_blue',
      'royal_purple',
      'emerald_marble',
      'none',
      'sparkle',
      'confetti',
      'classic',
      'blue_pro',
      'pro_jersey',
      'trophy_lift',
      'fist_pump',
    ]
  );

  const coins = stats?.coins ?? 500;
  const totalFrames: 5 | 10 =
    gameMode === 'quick' || gameMode === 'tournament' ? 5 : 10;

  const handleSelectCosmetic = async <K extends keyof BowlingPlayerCosmetics>(
    field: K,
    id: BowlingPlayerCosmetics[K],
    priceCoins: number
  ) => {
    const isUnlocked = priceCoins === 0 || unlockedSet.has(id);
    if (!isUnlocked && coins < priceCoins) {
      showToast(`Bu kozmetik için ${priceCoins} Bowling Altını gerekli (Mevcut: ${coins}).`);
      return;
    }
    const next = { ...cosmetics, [field]: id };
    setCosmetics(next);
    const updated = await saveBowlingCosmeticsServer(
      next,
      isUnlocked ? undefined : id,
      isUnlocked ? 0 : priceCoins
    );
    if (updated) {
      setStats(updated);
      if (!isUnlocked) showToast('Kozmetik açıldı ve kuşanıldı!');
    }
  };

  const handleCreateOnlineRoom = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const room = await createBowlingRoom({
        settings: {
          maxPlayers,
          gameMode,
          hallTheme,
          visibility,
          totalFrames,
          teamMode: gameMode === 'team',
          practiceDrill,
        },
      });
      navigate(`/games/bowling/${room.id}`);
    } catch (err) {
      showToast(formatBowlingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async () => {
    const clean = roomCodeInput.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    try {
      const room = await joinBowlingRoom({ roomCode: clean });
      navigate(`/games/bowling/${room.id}`);
    } catch (err) {
      showToast(formatBowlingErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStartLocalOrBots = (solo: boolean) => {
    const qs = new URLSearchParams({
      mode: solo ? 'practice' : gameMode,
      theme: hallTheme,
      bots: solo ? '0' : String(botCount),
      skill: botSkill,
      frames: String(totalFrames),
      drill: practiceDrill,
    });
    navigate(`/games/bowling/practice?${qs.toString()}`);
  };

  return (
    <div className="reka-bowl-page">
      <div className="reka-bowl-shell">
        <header className="reka-bowl-header">
          <button
            type="button"
            className="reka-bowl-btn reka-bowl-btn--yellow"
            onClick={() => navigate('/games')}
          >
            <ArrowLeft size={16} />
            <span>Oyun Merkezi</span>
          </button>

          <div className="reka-bowl-ribbon">
            <span>🎳</span>
            <span>REKA 3D BOWLING</span>
          </div>

          <div className="reka-bowl-btn reka-bowl-btn--soft" style={{ cursor: 'default' }}>
            <Coins size={15} color="#ca8a04" />
            <span>{coins} Altın</span>
            {stats && <span>· En İyi: {stats.high_score}</span>}
          </div>
        </header>

        <div className="reka-bowl-tabs">
          <button
            type="button"
            className={`reka-bowl-btn ${tab === 'play' ? 'reka-bowl-btn--blue' : ''}`}
            onClick={() => setTab('play')}
          >
            <Play size={15} />
            <span>Salon & Maç Kur</span>
          </button>
          <button
            type="button"
            className={`reka-bowl-btn ${tab === 'cosmetics' ? 'reka-bowl-btn--blue' : ''}`}
            onClick={() => setTab('cosmetics')}
          >
            <Sparkles size={15} />
            <span>Top & Kozmetik ({BOWLING_BALLS.length} Top)</span>
          </button>
          <button
            type="button"
            className={`reka-bowl-btn ${tab === 'rooms' ? 'reka-bowl-btn--blue' : ''}`}
            onClick={() => {
              setTab('rooms');
              void listOpenBowlingRooms().then(setOpenRooms);
            }}
          >
            <Users size={15} />
            <span>Açık Odalar ({openRooms.length})</span>
          </button>
        </div>

        {tab === 'play' && (
          <div className="reka-bowl-grid">
            {/* SOL PANEL: MOD, OYUNCU SAYISI, BOT & ÇEVRİM İÇİ ODA */}
            <section className="reka-bowl-card">
              <div className="reka-bowl-card-head">
                <span>🎯 Oyun Modu ve Ayarlar</span>
                <span>{totalFrames} Frame</span>
              </div>
              <div className="reka-bowl-card-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {BOWLING_GAME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`reka-bowl-theme-card ${gameMode === m.id ? 'is-selected' : ''}`}
                      onClick={() => setGameMode(m.id)}
                    >
                      <strong style={{ fontSize: '0.88rem' }}>
                        {m.emoji} {m.name}
                      </strong>
                      <span style={{ fontSize: '0.73rem', color: '#475569' }}>{m.subtitle}</span>
                    </button>
                  ))}
                </div>

                {gameMode === 'practice' && (
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 900, marginBottom: 6 }}>
                      Antrenman Dizilimi:
                    </div>
                    <div className="reka-bowl-chip-row">
                      {BOWLING_PRACTICE_DRILLS.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className={`reka-bowl-chip ${practiceDrill === d.id ? 'is-active' : ''}`}
                          onClick={() => setPracticeDrill(d.id)}
                          title={d.description}
                        >
                          {d.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 900, marginBottom: 6 }}>
                    Çevrim İçi Kapasite (2–6 Gerçek Oyuncu):
                  </div>
                  <div className="reka-bowl-chip-row">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`reka-bowl-chip ${maxPlayers === n ? 'is-active' : ''}`}
                        onClick={() => setMaxPlayers(n)}
                      >
                        {n} Kişi
                      </button>
                    ))}
                  </div>
                </div>

                <div className="reka-bowl-chip-row">
                  <button
                    type="button"
                    className={`reka-bowl-chip ${visibility === 'public' ? 'is-active' : ''}`}
                    onClick={() => setVisibility('public')}
                  >
                    <Globe size={13} /> Herkese Açık
                  </button>
                  <button
                    type="button"
                    className={`reka-bowl-chip ${visibility === 'private' ? 'is-active' : ''}`}
                    onClick={() => setVisibility('private')}
                  >
                    <Lock size={13} /> Özel Oda
                  </button>
                </div>

                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  disabled={busy}
                  onClick={() => void handleCreateOnlineRoom()}
                  style={{ width: '100%', padding: '12px 16px', fontSize: '0.96rem' }}
                >
                  <Users size={18} />
                  <span>{busy ? 'Oda Oluşturuluyor...' : 'Gerçek Oyunculu Oda Oluştur'}</span>
                </button>

                <hr style={{ border: 'none', borderTop: '2px solid #e2eefc', margin: '4px 0' }} />

                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 900, marginBottom: 6 }}>
                    Botlarla Hızlı Maç (1–5 Kişi Toplam):
                  </div>
                  <div className="reka-bowl-chip-row" style={{ marginBottom: 6 }}>
                    {[0, 1, 2, 3, 4].map((b) => (
                      <button
                        key={b}
                        type="button"
                        className={`reka-bowl-chip ${botCount === b ? 'is-active' : ''}`}
                        onClick={() => setBotCount(b)}
                      >
                        {b === 0 ? 'Tek Kişilik' : `Sen + ${b} Bot`}
                      </button>
                    ))}
                  </div>
                  {botCount > 0 && (
                    <div className="reka-bowl-chip-row">
                      {(['easy', 'normal', 'pro'] as const).map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          className={`reka-bowl-chip ${botSkill === sk ? 'is-active' : ''}`}
                          onClick={() => setBotSkill(sk)}
                        >
                          {sk === 'easy' ? 'Kolay Bot' : sk === 'normal' ? 'Normal Bot' : 'Pro Bot'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    className="reka-bowl-btn reka-bowl-btn--blue"
                    onClick={() => handleStartLocalOrBots(false)}
                  >
                    <Bot size={16} />
                    <span>{botCount === 0 ? 'Solo Oyna' : `Botlarla Başla`}</span>
                  </button>
                  <button
                    type="button"
                    className="reka-bowl-btn"
                    onClick={() => handleStartLocalOrBots(true)}
                  >
                    <Trophy size={16} />
                    <span>Antrenman</span>
                  </button>
                </div>
              </div>
            </section>

            {/* SAĞ PANEL: 7 FARKLI 3D BOWLING SALONU TEMASI */}
            <section className="reka-bowl-card">
              <div className="reka-bowl-card-head">
                <span>🏟️ 3D Bowling Salonu Seç</span>
                <span>{BOWLING_HALL_THEMES.length} Tema</span>
              </div>
              <div className="reka-bowl-card-body">
                <div className="reka-bowl-theme-grid">
                  {BOWLING_HALL_THEMES.map((t) => {
                    const sel = hallTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`reka-bowl-theme-card ${sel ? 'is-selected' : ''}`}
                        onClick={() => setHallTheme(t.id)}
                      >
                        <div
                          className="reka-bowl-swatch-bar"
                          style={{
                            background: `linear-gradient(90deg, ${t.bgHex} 0%, ${t.ceilingLightPrimary} 55%, ${t.ceilingLightSecondary} 100%)`,
                            color: '#ffffff',
                          }}
                        >
                          <span>{t.emoji}</span>
                          {sel && <Check size={16} strokeWidth={3} />}
                        </div>
                        <strong style={{ fontSize: '0.84rem' }}>{t.name}</strong>
                        <span style={{ fontSize: '0.72rem', color: '#475569', lineHeight: 1.3 }}>
                          {t.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === 'cosmetics' && (
          <section className="reka-bowl-card">
            <div className="reka-bowl-card-head">
              <span>🎨 Bowling Topu & Oyuncu Kişiselleştirme</span>
              <span>Fiziksel avantaj yok · %100 Kozmetik</span>
            </div>
            <div className="reka-bowl-card-body">
              <div>
                <strong style={{ fontSize: '0.9rem' }}>1. Bowling Topunu Seç (10 Özel Tasarım)</strong>
                <div className="reka-bowl-theme-grid" style={{ marginTop: 8 }}>
                  {BOWLING_BALLS.map((ball) => {
                    const isSel = cosmetics.ballId === ball.id;
                    const isUnlocked = ball.priceCoins === 0 || unlockedSet.has(ball.id);
                    return (
                      <button
                        key={ball.id}
                        type="button"
                        className={`reka-bowl-theme-card ${isSel ? 'is-selected' : ''}`}
                        onClick={() => void handleSelectCosmetic('ballId', ball.id, ball.priceCoins)}
                      >
                        <div
                          className="reka-bowl-swatch-bar"
                          style={{
                            background: `radial-gradient(circle at 30% 30%, ${ball.accentHex}, ${ball.secondaryHex} 45%, ${ball.primaryHex} 95%)`,
                            color: '#ffffff',
                          }}
                        >
                          <span>🎳</span>
                          <span style={{ fontSize: '0.72rem', fontWeight: 900 }}>
                            {isSel ? 'SEÇİLİ' : isUnlocked ? 'AÇIK' : `${ball.priceCoins}🪙`}
                          </span>
                        </div>
                        <strong style={{ fontSize: '0.82rem' }}>{ball.name}</strong>
                        <span style={{ fontSize: '0.7rem', color: '#475569' }}>{ball.description}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>2. Atış İzi Efekti</strong>
                <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                  {BOWLING_TRAIL_EFFECTS.map((ef) => {
                    const unlocked = ef.priceCoins === 0 || unlockedSet.has(ef.id);
                    return (
                      <button
                        key={ef.id}
                        type="button"
                        className={`reka-bowl-chip ${cosmetics.trailEffectId === ef.id ? 'is-active' : ''}`}
                        onClick={() => void handleSelectCosmetic('trailEffectId', ef.id, ef.priceCoins)}
                      >
                        {ef.emoji} {ef.name} {!unlocked && `(${ef.priceCoins}🪙)`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>3. Strike Kutlama Efekti</strong>
                <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                  {BOWLING_STRIKE_EFFECTS.map((ef) => {
                    const unlocked = ef.priceCoins === 0 || unlockedSet.has(ef.id);
                    return (
                      <button
                        key={ef.id}
                        type="button"
                        className={`reka-bowl-chip ${cosmetics.strikeEffectId === ef.id ? 'is-active' : ''}`}
                        onClick={() => void handleSelectCosmetic('strikeEffectId', ef.id, ef.priceCoins)}
                      >
                        {ef.emoji} {ef.name} {!unlocked && `(${ef.priceCoins}🪙)`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>4. Avatar Çerçevesi, Kıyafet & Kazanma Animasyonu</strong>
                <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                  {BOWLING_AVATAR_FRAMES.map((fr) => {
                    const unlocked = fr.priceCoins === 0 || unlockedSet.has(fr.id);
                    return (
                      <button
                        key={fr.id}
                        type="button"
                        className={`reka-bowl-chip ${cosmetics.avatarFrameId === fr.id ? 'is-active' : ''}`}
                        onClick={() => void handleSelectCosmetic('avatarFrameId', fr.id, fr.priceCoins)}
                      >
                        {fr.emoji} {fr.name} {!unlocked && `(${fr.priceCoins}🪙)`}
                      </button>
                    );
                  })}
                </div>
                <div className="reka-bowl-chip-row" style={{ marginTop: 6 }}>
                  {BOWLING_OUTFITS.map((o) => {
                    const unlocked = o.priceCoins === 0 || unlockedSet.has(o.id);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className={`reka-bowl-chip ${cosmetics.outfitId === o.id ? 'is-active' : ''}`}
                        onClick={() => void handleSelectCosmetic('outfitId', o.id, o.priceCoins)}
                      >
                        {o.emoji} {o.name} {!unlocked && `(${o.priceCoins}🪙)`}
                      </button>
                    );
                  })}
                  {BOWLING_WIN_ANIMS.map((w) => {
                    const unlocked = w.priceCoins === 0 || unlockedSet.has(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        className={`reka-bowl-chip ${cosmetics.winAnimId === w.id ? 'is-active' : ''}`}
                        onClick={() => void handleSelectCosmetic('winAnimId', w.id, w.priceCoins)}
                      >
                        {w.emoji} {w.name} {!unlocked && `(${w.priceCoins}🪙)`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'rooms' && (
          <section className="reka-bowl-card">
            <div className="reka-bowl-card-head">
              <span>🌐 Açık Salonlar & Oda Koduyla Katıl</span>
              <button
                type="button"
                className="reka-bowl-btn"
                style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                onClick={() => void listOpenBowlingRooms().then(setOpenRooms)}
              >
                <RefreshCw size={13} /> Yenile
              </button>
            </div>
            <div className="reka-bowl-card-body">
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="Oda kodu gir (örn. REKABOWL82)"
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '2.5px solid #0d224a',
                    fontWeight: 800,
                    fontSize: '0.9rem',
                  }}
                />
                <button
                  type="button"
                  className="reka-bowl-btn reka-bowl-btn--yellow"
                  disabled={busy || !roomCodeInput.trim()}
                  onClick={() => void handleJoinByCode()}
                >
                  Katıl
                </button>
              </div>

              {openRooms.length === 0 ? (
                <div style={{ padding: 16, textAlign: 'center', color: '#475569', fontWeight: 700 }}>
                  Şu an bekleyen açık bowling salonu yok. Hemen yeni oda oluşturup arkadaşlarını davet edebilirsin!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {openRooms.map((rm) => (
                    <div
                      key={rm.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 14,
                        border: '2px solid #cbdcf3',
                        background: '#f8fbff',
                      }}
                    >
                      <div>
                        <strong>
                          {rm.room_code} · {rm.host?.display_name || 'Bowling Salonu'}
                        </strong>
                        <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                          {rm.player_count}/{rm.max_players} Oyuncu · {rm.total_frames} Frame · {rm.hall_theme}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="reka-bowl-btn reka-bowl-btn--blue"
                        onClick={() =>
                          void joinBowlingRoom({ roomId: rm.id })
                            .then((joined) => navigate(`/games/bowling/${joined.id}`))
                            .catch((e) => showToast(formatBowlingErrorMessage(e)))
                        }
                      >
                        Katıl
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            padding: '10px 18px',
            borderRadius: 999,
            background: '#0d224a',
            color: '#ffe14d',
            border: '2px solid #ffe14d',
            fontWeight: 800,
            fontSize: '0.84rem',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
