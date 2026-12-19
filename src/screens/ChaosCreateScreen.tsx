import { ArrowLeft, Bot, Check, Crown, Globe, Lock, Palette, Play, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  CHAOS_BACKS,
  CHAOS_BODY_COLORS,
  CHAOS_HATS,
  CHAOS_PATTERNS,
} from '../games/chaos/chaosCosmetics';
import { CHAOS_MAPS } from '../games/chaos/chaosMaps';
import type {
  ChaosCharacterCosmetics,
  ChaosLifetimeStats,
  ChaosOpenRoomItem,
  ChaosRoundCount,
} from '../games/chaos/types';
import {
  createChaosRoom,
  fetchChaosLifetimeStats,
  formatChaosErrorMessage,
  joinChaosRoom,
  listOpenChaosRooms,
  loadLocalChaosCosmetics,
  saveChaosCosmeticsServer,
} from '../services/chaosService';
import '../styles/chaos.css';

export function ChaosCreateScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [tab, setTab] = useState<'play' | 'costume'>('play');
  const [mode, setMode] = useState<'bots' | 'online' | 'practice'>('bots');
  const [roundCount, setRoundCount] = useState<ChaosRoundCount>(3);
  const [playerCap, setPlayerCap] = useState<number>(20);
  const [selectedMapId, setSelectedMapId] = useState<number>(0); // 0 = random shuffle
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');

  const [codeInput, setCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<ChaosOpenRoomItem[]>([]);
  const [stats, setStats] = useState<ChaosLifetimeStats | null>(null);
  const [cosmetics, setCosmetics] = useState<ChaosCharacterCosmetics>(() => loadLocalChaosCosmetics());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const refreshOpen = () => {
    void listOpenChaosRooms(12).then(setOpenRooms);
  };

  useEffect(() => {
    refreshOpen();
    if (user?.id) {
      void fetchChaosLifetimeStats(user.id).then((st) => {
        if (st) {
          setStats(st);
          if (st.selected_cosmetics && Object.keys(st.selected_cosmetics).length > 0) {
            setCosmetics((prev) => ({ ...prev, ...st.selected_cosmetics }));
          }
        }
      });
    }
  }, [user?.id]);

  const unlocked = new Set(stats?.unlocked_cosmetics || ['solid', 'chevron', 'none', 'bunny', 'visor', 'cape']);
  const coins = stats?.coins ?? 200;

  const handleEquip = async (patch: Partial<ChaosCharacterCosmetics>, id?: string, cost = 0) => {
    const isOwned = !id || cost === 0 || unlocked.has(id);
    if (!isOwned && coins < cost) {
      showToast(`Bu kostüm için ${cost} Kaos Altını gerekiyor (Mevcut: ${coins}).`);
      return;
    }
    const next = { ...cosmetics, ...patch };
    setCosmetics(next);
    try {
      const updated = await saveChaosCosmeticsServer(next, isOwned ? undefined : id, isOwned ? 0 : cost);
      if (updated) setStats(updated);
      showToast(isOwned ? 'Kostüm kuşanıldı!' : 'Yeni kostüm açıldı!');
    } catch (e) {
      showToast(formatChaosErrorMessage(e));
    }
  };

  const handleLaunch = async () => {
    if (busy) return;
    if (mode === 'bots' || mode === 'practice') {
      const bots = mode === 'practice' ? 0 : Math.max(1, playerCap - 1);
      const qs = new URLSearchParams({
        rounds: String(mode === 'practice' ? 1 : roundCount),
        bots: String(bots),
        map: String(selectedMapId),
      });
      navigate(`/games/chaos/practice?${qs.toString()}`);
      return;
    }
    setBusy(true);
    try {
      const room = await createChaosRoom({
        settings: {
          maxPlayers: playerCap,
          roundCount,
          selectedMapId,
          visibility,
        },
      });
      navigate(`/games/chaos/${room.id}`);
    } catch (e) {
      showToast(formatChaosErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async () => {
    const clean = codeInput.trim().toUpperCase();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const room = await joinChaosRoom({ roomCode: clean });
      navigate(`/games/chaos/${room.id}`);
    } catch (e) {
      showToast(formatChaosErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reka-chaos-page">
      <div className="reka-chaos-shell">
        <header className="reka-chaos-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="reka-chaos-btn" onClick={() => navigate('/games')}>
              <ArrowLeft size={16} /> Oyunlar
            </button>
            <div>
              <strong style={{ fontSize: '1.08rem', display: 'block' }}>👑 REKA KAOS PARKURU</strong>
              <span style={{ fontSize: '0.74rem', color: '#475569' }}>
                30 Benzersiz 3D Harita · 1–30 Oyuncu · Eleme Turnuvası
              </span>
            </div>
          </div>
          <span
            style={{
              padding: '5px 11px',
              borderRadius: 999,
              background: '#fef9c3',
              border: '2px solid #0d224a',
              fontWeight: 900,
              fontSize: '0.78rem',
            }}
          >
            🪙 {coins}
          </span>
        </header>

        <div className="reka-chaos-chip-row">
          <button
            type="button"
            className={`reka-chaos-chip ${tab === 'play' ? 'is-active' : ''}`}
            onClick={() => setTab('play')}
          >
            <Play size={14} /> Turnuva & 30 Harita
          </button>
          <button
            type="button"
            className={`reka-chaos-chip ${tab === 'costume' ? 'is-active' : ''}`}
            onClick={() => setTab('costume')}
          >
            <Palette size={14} /> Karakter Özelleştirme
          </button>
        </div>

        {tab === 'play' ? (
          <>
            <section className="reka-chaos-hero">
              <span style={{ fontSize: '0.72rem', fontWeight: 900, color: '#ffe14d' }}>
                30 FARKLI 3D DÜNYA · TEK / ÇİFT / ÜÇ TUR ELEME · 1–30 OYUNCU
              </span>
              <h2 style={{ margin: '4px 0 6px', fontSize: '1.38rem' }}>
                Zıpla, Dal, Engelleri Aş ve Tacı Kap!
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#fef9c3', lineHeight: 1.48 }}>
                Jelibon tepelerinden yel değirmenlerine, dev çekiçlerden çöken altıgen stadyuma kadar
                30 farklı 3D parkur! Botlarla 30 kişilik kaosa anında gir veya arkadaşlarınla gerçek
                oyunculu özel oda kur!
              </p>
            </section>

            {/* Turnuva Ayarları */}
            <section className="reka-chaos-card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: 6 }}>1. Oyun Modu</strong>
                <div className="reka-chaos-chip-row">
                  <button
                    type="button"
                    className={`reka-chaos-chip ${mode === 'bots' ? 'is-active' : ''}`}
                    onClick={() => setMode('bots')}
                  >
                    <Bot size={14} /> Botlarla Eleme Turnuvası (1–30 Kişi)
                  </button>
                  <button
                    type="button"
                    className={`reka-chaos-chip ${mode === 'online' ? 'is-active' : ''}`}
                    onClick={() => setMode('online')}
                  >
                    <Globe size={14} /> Çevrim İçi Oda (Gerçek Oyuncular)
                  </button>
                  <button
                    type="button"
                    className={`reka-chaos-chip ${mode === 'practice' ? 'is-active' : ''}`}
                    onClick={() => setMode('practice')}
                  >
                    <Crown size={14} /> Tek Kişilik Antrenman
                  </button>
                </div>
              </div>

              {mode !== 'practice' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                  <div>
                    <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                      Tur & Eleme Sistemi:
                    </strong>
                    <div className="reka-chaos-chip-row">
                      {([
                        [1, 'Tek Tur (1 Parkur)'],
                        [2, 'Çift Tur (Eleme + Final)'],
                        [3, 'Üç Tur (Büyük Turnuva)'],
                      ] as const).map(([rc, lbl]) => (
                        <button
                          key={rc}
                          type="button"
                          className={`reka-chaos-chip ${roundCount === rc ? 'is-active' : ''}`}
                          onClick={() => setRoundCount(rc)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                      Oyuncu Sayısı:
                    </strong>
                    <div className="reka-chaos-chip-row">
                      {[6, 12, 20, 30].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          className={`reka-chaos-chip ${playerCap === cnt ? 'is-active' : ''}`}
                          onClick={() => setPlayerCap(cnt)}
                        >
                          {cnt} Kişi
                        </button>
                      ))}
                    </div>
                  </div>

                  {mode === 'online' && (
                    <div>
                      <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
                        Oda Türü:
                      </strong>
                      <div className="reka-chaos-chip-row">
                        <button
                          type="button"
                          className={`reka-chaos-chip ${visibility === 'private' ? 'is-active' : ''}`}
                          onClick={() => setVisibility('private')}
                        >
                          <Lock size={13} /> Özel
                        </button>
                        <button
                          type="button"
                          className={`reka-chaos-chip ${visibility === 'public' ? 'is-active' : ''}`}
                          onClick={() => setVisibility('public')}
                        >
                          <Globe size={13} /> Açık
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 30 HARİTA SEÇİCİ */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.88rem' }}>
                    2. Başlangıç Haritası Seç (30 Farklı 3D Harita)
                  </strong>
                  <button
                    type="button"
                    className={`reka-chaos-chip ${selectedMapId === 0 ? 'is-active' : ''}`}
                    onClick={() => setSelectedMapId(0)}
                  >
                    🎲 Rastgele Turnuva
                  </button>
                </div>

                <div className="reka-chaos-map-grid">
                  {CHAOS_MAPS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`reka-chaos-map-card ${selectedMapId === m.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedMapId(m.id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: 900 }}>
                        <span style={{ color: '#2563eb' }}>#{String(m.id).padStart(2, '0')}</span>
                        <span style={{ color: m.archetype === 'crown_final' ? '#d97706' : '#ec4899' }}>
                          {m.archetype === 'crown_final'
                            ? '👑 FİNAL'
                            : m.archetype === 'survival'
                              ? '🔥 HAYATTA KAL'
                              : m.archetype === 'climb'
                                ? '⛰️ TIRMAN'
                                : '🏁 YARIŞ'}
                        </span>
                      </div>
                      <strong style={{ fontSize: '0.78rem' }}>{m.name}</strong>
                      <span style={{ fontSize: '0.68rem', color: '#475569', lineHeight: 1.3 }}>
                        {m.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="reka-chaos-btn reka-chaos-btn--yellow"
                style={{ padding: '14px 18px', fontSize: '0.98rem' }}
                disabled={busy}
                onClick={() => void handleLaunch()}
              >
                {mode === 'online' ? (
                  <>
                    <Sparkles size={18} /> Çevrim İçi Kaos Odası Oluştur ({roundCount} Tur)
                  </>
                ) : mode === 'practice' ? (
                  <>
                    <Play size={18} /> Tek Kişilik Antrenmana Başla
                  </>
                ) : (
                  <>
                    <Bot size={18} /> {playerCap} Kişilik Botlu Eleme Turnuvasına Gir!
                  </>
                )}
              </button>
            </section>

            {/* Oda Kodu & Açık Odalar */}
            <section className="reka-chaos-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.92rem' }}>🔑 Oda Koduyla Katıl & Açık Turnuvalar</strong>
                <button type="button" className="reka-chaos-btn" style={{ padding: '5px 10px' }} onClick={refreshOpen}>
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
                  placeholder="Oda kodu gir (örn: KAOS482)"
                  maxLength={12}
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '2px solid #0d224a',
                    fontWeight: 800,
                  }}
                />
                <button
                  type="button"
                  className="reka-chaos-btn reka-chaos-btn--blue"
                  disabled={busy || !codeInput.trim()}
                  onClick={() => void handleJoinCode()}
                >
                  <Play size={14} /> Katıl
                </button>
              </div>

              {openRooms.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: '#475569', textAlign: 'center', padding: 10 }}>
                  Şu an açık bekleyen Kaos Parkuru odası yok. İlk turnuvayı başlatabilir veya botlarla
                  anında 30 kişilik yarışa girebilirsin!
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
                          <span style={{ fontSize: '0.72rem', color: '#475569' }}>
                            {r.round_count} Tur · {r.player_count}/{r.max_players} Oyuncu
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="reka-chaos-btn reka-chaos-btn--pink"
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                        onClick={() => {
                          void joinChaosRoom({ roomId: r.id })
                            .then((joined) => navigate(`/games/chaos/${joined.id}`))
                            .catch((e) => showToast(formatChaosErrorMessage(e)));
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
          /* KARAKTER ÖZELLEŞTİRME STÜDYOSU */
          <section className="reka-chaos-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <strong>🎨 Gövde Rengi</strong>
              <div className="reka-chaos-chip-row" style={{ marginTop: 8 }}>
                {CHAOS_BODY_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`reka-chaos-chip ${cosmetics.primaryColor === c.primary ? 'is-active' : ''}`}
                    onClick={() => void handleEquip({ primaryColor: c.primary, secondaryColor: c.secondary })}
                  >
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        background: c.primary,
                        border: '1.5px solid #0d224a',
                      }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <strong>✨ Parlak Vinil Deseni</strong>
              <div className="reka-chaos-chip-row" style={{ marginTop: 8 }}>
                {CHAOS_PATTERNS.map((p) => {
                  const owned = p.cost === 0 || unlocked.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`reka-chaos-chip ${cosmetics.pattern === p.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquip({ pattern: p.id }, p.id, p.cost)}
                    >
                      {p.name} {!owned && `(🪙 ${p.cost})`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong>👑 3D Şapka & Başlık</strong>
              <div className="reka-chaos-chip-row" style={{ marginTop: 8 }}>
                {CHAOS_HATS.map((h) => {
                  const owned = h.cost === 0 || unlocked.has(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      className={`reka-chaos-chip ${cosmetics.hat === h.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquip({ hat: h.id }, h.id, h.cost)}
                    >
                      {h.emoji} {h.name} {cosmetics.hat === h.id ? <Check size={13} /> : !owned && `(🪙 ${h.cost})`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong>🎒 3D Sırt Aksesuarı</strong>
              <div className="reka-chaos-chip-row" style={{ marginTop: 8 }}>
                {CHAOS_BACKS.map((b) => {
                  const owned = b.cost === 0 || unlocked.has(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`reka-chaos-chip ${cosmetics.back === b.id ? 'is-active' : ''}`}
                      onClick={() => void handleEquip({ back: b.id }, b.id, b.cost)}
                    >
                      {b.emoji} {b.name} {!owned && `(🪙 ${b.cost})`}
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
            fontWeight: 900,
            fontSize: '0.84rem',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
