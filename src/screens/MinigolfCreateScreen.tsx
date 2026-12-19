import { ArrowLeft, Check, Globe, Lock, Palette, Play, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  MINIGOLF_BALL_SKINS,
  MINIGOLF_CLUB_SKINS,
  MINIGOLF_HIT_EFFECTS,
  MINIGOLF_THEMES,
  MINIGOLF_TRAILS,
} from '../games/minigolf/minigolfCatalog';
import type {
  MinigolfCosmetics,
  MinigolfCourseSelection,
  MinigolfHoleCount,
  MinigolfLifetimeStats,
  MinigolfOpenRoomItem,
} from '../games/minigolf/types';
import {
  createMinigolfRoom,
  fetchMinigolfLifetimeStats,
  formatMinigolfErrorMessage,
  joinMinigolfRoom,
  listOpenMinigolfRooms,
  loadLocalMinigolfCosmetics,
  saveMinigolfCosmeticsServer,
} from '../services/minigolfService';
import '../styles/minigolf.css';

export function MinigolfCreateScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [tab, setTab] = useState<'play' | 'cosmetics'>('play');
  const [playMode, setPlayMode] = useState<'online' | 'practice'>('online');
  const [course, setCourse] = useState<MinigolfCourseSelection>('grand_tour');
  const [holeCount, setHoleCount] = useState<MinigolfHoleCount>(9);
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');

  const [codeInput, setCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<MinigolfOpenRoomItem[]>([]);
  const [stats, setStats] = useState<MinigolfLifetimeStats | null>(null);
  const [cosmetics, setCosmetics] = useState<MinigolfCosmetics>(() => loadLocalMinigolfCosmetics());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const refreshOpen = () => {
    void listOpenMinigolfRooms(12).then(setOpenRooms);
  };

  useEffect(() => {
    refreshOpen();
    if (user?.id) {
      void fetchMinigolfLifetimeStats(user.id).then((st) => {
        if (st) {
          setStats(st);
          if (st.selected_cosmetics && Object.keys(st.selected_cosmetics).length > 0) {
            setCosmetics((prev) => ({ ...prev, ...st.selected_cosmetics }));
          }
        }
      });
    }
  }, [user?.id]);

  const unlockedSet = new Set(
    stats?.unlocked_cosmetics || ['classic_white', 'crimson_tour', 'cobalt_metal', 'air', 'puff', 'chrome']
  );
  const coins = stats?.coins ?? 150;

  const handleEquipOrUnlock = async (
    patch: Partial<MinigolfCosmetics>,
    itemId: string,
    cost: number
  ) => {
    const isUnlocked = cost === 0 || unlockedSet.has(itemId);
    if (!isUnlocked && coins < cost) {
      showToast(`Bu kozmetik için ${cost} Golf Altını gerekiyor (Mevcut: ${coins}).`);
      return;
    }
    const next = { ...cosmetics, ...patch };
    setCosmetics(next);
    try {
      const updated = await saveMinigolfCosmeticsServer(next, isUnlocked ? undefined : itemId, isUnlocked ? 0 : cost);
      if (updated) setStats(updated);
      showToast(isUnlocked ? 'Kozmetik kuşanıldı!' : 'Yeni kozmetik açıldı ve kuşanıldı!');
    } catch (e) {
      showToast(formatMinigolfErrorMessage(e));
    }
  };

  const handleLaunch = async () => {
    if (busy) return;
    if (playMode === 'practice') {
      const qs = new URLSearchParams({ course, holes: String(holeCount) });
      navigate(`/games/minigolf/practice?${qs.toString()}`);
      return;
    }
    setBusy(true);
    try {
      const room = await createMinigolfRoom({
        settings: { course, holeCount, maxPlayers, visibility },
      });
      navigate(`/games/minigolf/${room.id}`);
    } catch (e) {
      showToast(formatMinigolfErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async () => {
    const clean = codeInput.trim().toUpperCase();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const room = await joinMinigolfRoom({ roomCode: clean });
      navigate(`/games/minigolf/${room.id}`);
    } catch (e) {
      showToast(formatMinigolfErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reka-mg-page">
      <div className="reka-mg-shell">
        <header className="reka-mg-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="reka-mg-btn" onClick={() => navigate('/games')}>
              <ArrowLeft size={16} /> Oyunlar
            </button>
            <div>
              <strong style={{ fontSize: '1.05rem', display: 'block' }}>⛳ Reka 3D Mini Golf</strong>
              <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                6 Tema · 18 Parkur · 15 Fiziksel Engel · 1–6 Gerçek Oyuncu
              </span>
            </div>
          </div>
          <span
            style={{
              padding: '5px 11px',
              borderRadius: 999,
              background: '#fef9c3',
              border: '1.5px solid #eab308',
              fontWeight: 900,
              fontSize: '0.78rem',
            }}
          >
            🪙 {coins} Altın
          </span>
        </header>

        {/* Sekmeler: Oyna / Kozmetik */}
        <div className="reka-mg-chip-row">
          <button
            type="button"
            className={`reka-mg-chip ${tab === 'play' ? 'is-active' : ''}`}
            onClick={() => setTab('play')}
          >
            <Play size={14} /> Parkur & Oda Kur
          </button>
          <button
            type="button"
            className={`reka-mg-chip ${tab === 'cosmetics' ? 'is-active' : ''}`}
            onClick={() => setTab('cosmetics')}
          >
            <Palette size={14} /> Top & Sopa Stüdyosu
          </button>
        </div>

        {tab === 'play' ? (
          <>
            <section className="reka-mg-hero">
              <span style={{ fontSize: '0.72rem', fontWeight: 900, color: '#ffe14d' }}>
                REKA MINI GOLF ARENA · GERÇEK 3D FİZİK · ÇOK OYUNCULU
              </span>
              <h2 style={{ margin: '4px 0 6px', fontSize: '1.32rem' }}>
                Yel Değirmenleri, Portallar, Rampalar & 6 Eşsiz Dünya!
              </h2>
              <p style={{ margin: 0, fontSize: '0.83rem', color: '#e0f2fe', lineHeight: 1.46 }}>
                Sadece gerçek oyuncularla 1–6 kişilik canlı maçlar veya tek kişilik antrenman! En az
                vuruş yapan kazanır; beraberlikte Altın Delik uzatması oynanır.
              </p>
            </section>

            {/* Parkur & Mod Ayarları */}
            <section className="reka-mg-card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <strong style={{ fontSize: '0.9rem', display: 'block', marginBottom: 6 }}>1. Oyun Modu</strong>
                <div className="reka-mg-chip-row">
                  <button
                    type="button"
                    className={`reka-mg-chip ${playMode === 'online' ? 'is-active' : ''}`}
                    onClick={() => setPlayMode('online')}
                  >
                    <Globe size={14} /> Arkadaşlarla Çok Oyunculu (1–6 Gerçek Oyuncu)
                  </button>
                  <button
                    type="button"
                    className={`reka-mg-chip ${playMode === 'practice' ? 'is-active' : ''}`}
                    onClick={() => setPlayMode('practice')}
                  >
                    <Trophy size={14} /> Tek Kişilik Antrenman
                  </button>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.9rem', display: 'block' }}>2. Parkur / Tema Seçimi</strong>
                <div className="reka-mg-grid">
                  <button
                    type="button"
                    className={`reka-mg-tile ${course === 'grand_tour' ? 'is-active' : ''}`}
                    onClick={() => setCourse('grand_tour')}
                  >
                    <span style={{ fontSize: '1.25rem' }}>🌍</span>
                    <strong style={{ fontSize: '0.84rem' }}>Büyük Dünya Turu</strong>
                    <span style={{ fontSize: '0.71rem', color: '#475569' }}>
                      6 temanın tamamından karma seçkin parkurlar
                    </span>
                  </button>
                  {MINIGOLF_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      className={`reka-mg-tile ${course === th.id ? 'is-active' : ''}`}
                      onClick={() => setCourse(th.id)}
                    >
                      <span style={{ fontSize: '1.25rem' }}>{th.emoji}</span>
                      <strong style={{ fontSize: '0.84rem' }}>{th.name}</strong>
                      <span style={{ fontSize: '0.71rem', color: '#475569' }}>{th.tagline}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                    Oyun Uzunluğu:
                  </strong>
                  <div className="reka-mg-chip-row">
                    {([9, 18] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`reka-mg-chip ${holeCount === cnt ? 'is-active' : ''}`}
                        onClick={() => setHoleCount(cnt)}
                      >
                        ⛳ {cnt} Delik
                      </button>
                    ))}
                  </div>
                </div>

                {playMode === 'online' && (
                  <>
                    <div>
                      <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                        Oyuncu Kapasitesi:
                      </strong>
                      <div className="reka-mg-chip-row">
                        {[2, 3, 4, 6].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            className={`reka-mg-chip ${maxPlayers === cnt ? 'is-active' : ''}`}
                            onClick={() => setMaxPlayers(cnt)}
                          >
                            {cnt} Kişi
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                        Oda Türü:
                      </strong>
                      <div className="reka-mg-chip-row">
                        <button
                          type="button"
                          className={`reka-mg-chip ${visibility === 'private' ? 'is-active' : ''}`}
                          onClick={() => setVisibility('private')}
                        >
                          <Lock size={13} /> Özel
                        </button>
                        <button
                          type="button"
                          className={`reka-mg-chip ${visibility === 'public' ? 'is-active' : ''}`}
                          onClick={() => setVisibility('public')}
                        >
                          <Globe size={13} /> Açık
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                className="reka-mg-btn reka-mg-btn--yellow"
                style={{ padding: '13px 18px', fontSize: '0.96rem' }}
                disabled={busy}
                onClick={() => void handleLaunch()}
              >
                {playMode === 'online' ? (
                  <>
                    <Sparkles size={17} /> Mini Golf Odası Oluştur
                  </>
                ) : (
                  <>
                    <Play size={17} /> Tek Kişilik Antrenmana Başla ({holeCount} Delik)
                  </>
                )}
              </button>
            </section>

            {/* Oda Kodu ile Katıl & Açık Odalar */}
            <section className="reka-mg-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.92rem' }}>🔑 Oda Koduyla Katıl & Açık Odalar</strong>
                <button type="button" className="reka-mg-btn" style={{ padding: '5px 10px' }} onClick={refreshOpen}>
                  <RefreshCw size={13} /> Yenile
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinCode();
                  }}
                  placeholder="Oda kodu gir (örn: GOLF482)"
                  maxLength={12}
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '2px solid #cbdcf3',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  className="reka-mg-btn reka-mg-btn--blue"
                  disabled={busy || !codeInput.trim()}
                  onClick={() => void handleJoinCode()}
                >
                  <Play size={14} /> Katıl
                </button>
              </div>

              {openRooms.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#475569', textAlign: 'center', padding: 12 }}>
                  Şu an açık bekleyen Mini Golf odası yok. İlk odayı kurup arkadaşlarını davet et!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {openRooms.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 10px',
                        borderRadius: 13,
                        background: '#f8fbff',
                        border: '1.5px solid #cbdcf3',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <RekaAvatar src={r.host?.avatar_url} displayName={r.host?.display_name || 'Host'} size={36} />
                        <div>
                          <strong style={{ fontSize: '0.84rem', display: 'block' }}>
                            {r.host?.display_name || 'Oda Sahibi'} · #{r.room_code}
                          </strong>
                          <span style={{ fontSize: '0.73rem', color: '#475569' }}>
                            {r.hole_count} Delik · {r.player_count}/{r.max_players} Oyuncu
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="reka-mg-btn reka-mg-btn--blue"
                        style={{ padding: '6px 11px', fontSize: '0.77rem' }}
                        onClick={() => {
                          void joinMinigolfRoom({ roomId: r.id })
                            .then((joined) => navigate(`/games/minigolf/${joined.id}`))
                            .catch((e) => showToast(formatMinigolfErrorMessage(e)));
                        }}
                      >
                        <Play size={13} /> Katıl
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          /* KOZMETİK STÜDYOSU (Tamamen görsel, oynanış avantajı vermez) */
          <section className="reka-mg-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <strong>⛳ Golf Topu Tasarımları</strong>
              <div className="reka-mg-grid">
                {MINIGOLF_BALL_SKINS.map((b) => {
                  const owned = b.cost === 0 || unlockedSet.has(b.id);
                  const active = cosmetics.ballSkinId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`reka-mg-tile ${active ? 'is-active' : ''}`}
                      onClick={() => void handleEquipOrUnlock({ ballSkinId: b.id }, b.id, b.cost)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: '50%',
                            background: `radial-gradient(circle at 30% 30%, ${b.secondary}, ${b.primary})`,
                            border: '2px solid #0d224a',
                          }}
                        />
                        <span style={{ fontSize: '0.72rem', fontWeight: 800 }}>
                          {active ? <Check size={14} color="#16a34a" /> : owned ? 'Açık' : `🪙 ${b.cost}`}
                        </span>
                      </div>
                      <strong style={{ fontSize: '0.82rem' }}>{b.name}</strong>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong>✨ Top İzi Efektleri</strong>
              <div className="reka-mg-chip-row" style={{ marginTop: 8 }}>
                {MINIGOLF_TRAILS.map((t) => {
                  const owned = t.cost === 0 || unlockedSet.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`reka-mg-chip ${cosmetics.trailId === t.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquipOrUnlock({ trailId: t.id }, t.id, t.cost)}
                    >
                      {t.name} {!owned && `(🪙 ${t.cost})`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong>💥 Vuruş Efektleri</strong>
              <div className="reka-mg-chip-row" style={{ marginTop: 8 }}>
                {MINIGOLF_HIT_EFFECTS.map((h) => {
                  const owned = h.cost === 0 || unlockedSet.has(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      className={`reka-mg-chip ${cosmetics.hitEffectId === h.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquipOrUnlock({ hitEffectId: h.id }, h.id, h.cost)}
                    >
                      {h.name} {!owned && `(🪙 ${h.cost})`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong>🏌️ Golf Sopası Görünümleri</strong>
              <div className="reka-mg-chip-row" style={{ marginTop: 8 }}>
                {MINIGOLF_CLUB_SKINS.map((c) => {
                  const owned = c.cost === 0 || unlockedSet.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`reka-mg-chip ${cosmetics.clubSkinId === c.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquipOrUnlock({ clubSkinId: c.id }, c.id, c.cost)}
                    >
                      {c.name} {!owned && `(🪙 ${c.cost})`}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            padding: '10px 18px',
            borderRadius: 999,
            background: '#0d224a',
            color: '#ffe14d',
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
