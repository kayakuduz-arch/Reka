import { ArrowLeft, Globe, Lock, Play, RefreshCw, Sparkles, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { JENGA_MODE_CATALOG, type JengaGameMode, type JengaOpenRoomItem } from '../games/jenga/types';
import {
  createJengaRoom,
  formatJengaErrorMessage,
  joinJengaRoom,
  listOpenJengaRooms,
} from '../services/jengaService';
import '../styles/jenga.css';

export function JengaCreateScreen() {
  const navigate = useNavigate();

  const [mode, setMode] = useState<JengaGameMode>('classic');
  const [playType, setPlayType] = useState<'online' | 'local'>('local');
  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [targetMoves, setTargetMoves] = useState<number>(15);

  const [codeInput, setCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<JengaOpenRoomItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const selectedModeMeta = JENGA_MODE_CATALOG.find((m) => m.id === mode) || JENGA_MODE_CATALOG[0];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const refreshOpenRooms = () => {
    void listOpenJengaRooms(12).then(setOpenRooms);
  };

  useEffect(() => {
    refreshOpenRooms();
  }, []);

  const handleSelectMode = (nextMode: JengaGameMode) => {
    setMode(nextMode);
    const meta = JENGA_MODE_CATALOG.find((m) => m.id === nextMode);
    if (meta?.soloOnly) {
      setPlayType('local');
      setMaxPlayers(1);
    }
  };

  const handleStartMatch = async () => {
    if (busy) return;
    if (playType === 'local' || selectedModeMeta.soloOnly) {
      const playersCount = selectedModeMeta.soloOnly ? 1 : maxPlayers;
      const qs = new URLSearchParams({
        mode,
        players: String(playersCount),
        target: String(targetMoves),
      });
      navigate(`/games/jenga/practice?${qs.toString()}`);
      return;
    }

    setBusy(true);
    try {
      const room = await createJengaRoom({
        settings: {
          gameMode: 'classic',
          maxPlayers: Math.max(2, Math.min(4, maxPlayers)),
          visibility,
        },
      });
      navigate(`/games/jenga/${room.id}`);
    } catch (err) {
      showToast(formatJengaErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async () => {
    const clean = codeInput.trim().toUpperCase();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const room = await joinJengaRoom({ roomCode: clean });
      navigate(`/games/jenga/${room.id}`);
    } catch (err) {
      showToast(formatJengaErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reka-jenga-page">
      <div className="reka-jenga-shell">
        <header className="reka-jenga-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="reka-jenga-btn" onClick={() => navigate('/games')}>
              <ArrowLeft size={16} />
              <span>Oyunlar</span>
            </button>
            <div>
              <strong style={{ fontSize: '1.05rem', display: 'block' }}>🪵 Reka 3D Jenga</strong>
              <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                54 Ahşap Blok · Gerçek 3D Rijit Cisim Fiziği · 1–4 Oyuncu
              </span>
            </div>
          </div>
        </header>

        <section className="reka-jenga-hero">
          <span style={{ fontSize: '0.72rem', fontWeight: 900, color: '#ffe14d', letterSpacing: 0.6 }}>
            GERÇEK 3D FİZİK SİMÜLASYONU · RAPIER 3D ENGINE
          </span>
          <h2 style={{ margin: '4px 0 6px', fontSize: '1.35rem' }}>
            Kuleyi Yükselt, Dengeni Koru, Devirme!
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#dbeafe', lineHeight: 1.48 }}>
            Her ahşap bloğun kendine özgü kütlesi, sürtünmesi ve ağırlık merkezi vardır. Gevşek blokları
            hissederek çek, üst kata dikey yerleştir — kuleyi deviren kaybeder!
          </p>
        </section>

        {/* Oyun Modu Seçimi */}
        <section className="reka-jenga-card">
          <strong style={{ fontSize: '0.94rem' }}>1. Oyun Modunu Seç</strong>
          <div className="reka-jenga-mode-grid">
            {JENGA_MODE_CATALOG.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`reka-jenga-mode-btn ${mode === m.id ? 'is-active' : ''}`}
                onClick={() => handleSelectMode(m.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '1.25rem' }}>{m.emoji}</span>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: mode === m.id ? '#1453c6' : '#e2e8f0',
                      color: mode === m.id ? '#ffffff' : '#0d224a',
                    }}
                  >
                    {m.badge}
                  </span>
                </div>
                <strong style={{ fontSize: '0.88rem' }}>{m.name}</strong>
                <span style={{ fontSize: '0.74rem', color: '#475569', lineHeight: 1.35 }}>
                  {m.description}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Oda / Oyuncu Ayarları */}
        <section className="reka-jenga-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong style={{ fontSize: '0.94rem' }}>2. Masa & Oyuncu Ayarları</strong>

          {!selectedModeMeta.soloOnly && (
            <div>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, display: 'block', marginBottom: 6 }}>
                Bağlantı Türü:
              </span>
              <div className="reka-jenga-chip-row">
                <button
                  type="button"
                  className={`reka-jenga-chip ${playType === 'online' ? 'is-active' : ''}`}
                  onClick={() => {
                    setPlayType('online');
                    if (maxPlayers < 2) setMaxPlayers(2);
                  }}
                >
                  <Globe size={14} /> Çevrim İçi Multiplayer (Oda Kodu)
                </button>
                <button
                  type="button"
                  className={`reka-jenga-chip ${playType === 'local' ? 'is-active' : ''}`}
                  onClick={() => setPlayType('local')}
                >
                  <Users size={14} /> Tek Cihaz / Yerel Masa (1–4 Oyuncu)
                </button>
              </div>
            </div>
          )}

          {!selectedModeMeta.soloOnly && (
            <div>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, display: 'block', marginBottom: 6 }}>
                Oyuncu Sayısı:
              </span>
              <div className="reka-jenga-chip-row">
                {(playType === 'online' ? [2, 3, 4] : [1, 2, 3, 4]).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-jenga-chip ${maxPlayers === cnt ? 'is-active' : ''}`}
                    onClick={() => setMaxPlayers(cnt)}
                  >
                    {cnt} Oyuncu
                  </button>
                ))}
              </div>
            </div>
          )}

          {playType === 'online' && !selectedModeMeta.soloOnly && (
            <div>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, display: 'block', marginBottom: 6 }}>
                Oda Görünürlüğü:
              </span>
              <div className="reka-jenga-chip-row">
                <button
                  type="button"
                  className={`reka-jenga-chip ${visibility === 'private' ? 'is-active' : ''}`}
                  onClick={() => setVisibility('private')}
                >
                  <Lock size={14} /> Özel (Oda Kodu & Davet)
                </button>
                <button
                  type="button"
                  className={`reka-jenga-chip ${visibility === 'public' ? 'is-active' : ''}`}
                  onClick={() => setVisibility('public')}
                >
                  <Globe size={14} /> Açık Oda (Herkese Görünür)
                </button>
              </div>
            </div>
          )}

          {mode === 'target' && (
            <div>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, display: 'block', marginBottom: 6 }}>
                Hedef Başarılı Hamle:
              </span>
              <div className="reka-jenga-chip-row">
                {[10, 15, 20, 25].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`reka-jenga-chip ${targetMoves === t ? 'is-active' : ''}`}
                    onClick={() => setTargetMoves(t)}
                  >
                    🎯 {t} Hamle
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            className="reka-jenga-btn reka-jenga-btn--yellow"
            style={{ padding: '13px 18px', fontSize: '0.96rem', marginTop: 4 }}
            disabled={busy}
            onClick={() => void handleStartMatch()}
          >
            {playType === 'online' && !selectedModeMeta.soloOnly ? (
              <>
                <Sparkles size={17} /> Çevrim İçi Jenga Odası Oluştur
              </>
            ) : (
              <>
                <Play size={17} /> 3D Jenga Masasına Gir
              </>
            )}
          </button>
        </section>

        {/* Oda Kodu ile Katıl + Açık Odalar */}
        <section className="reka-jenga-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.94rem' }}>🔑 Oda Koduyla Katıl & Açık Masalar</strong>
            <button type="button" className="reka-jenga-btn" style={{ padding: '5px 10px' }} onClick={refreshOpenRooms}>
              <RefreshCw size={13} /> Yenile
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleJoinByCode();
              }}
              placeholder="Oda kodu gir (örn: JENGA482)"
              maxLength={12}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 12,
                border: '2px solid #cbdcf3',
                fontWeight: 800,
                fontSize: '0.88rem',
              }}
            />
            <button
              type="button"
              className="reka-jenga-btn reka-jenga-btn--blue"
              disabled={busy || !codeInput.trim()}
              onClick={() => void handleJoinByCode()}
            >
              <Play size={14} /> Katıl
            </button>
          </div>

          {openRooms.length === 0 ? (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: '#f8fbff',
                border: '1.5px dashed #cbdcf3',
                fontSize: '0.8rem',
                color: '#475569',
                textAlign: 'center',
              }}
            >
              Şu an açık bekleyen Jenga masası yok. Yukarıdan yeni bir oda kurabilir veya tek başına
              hemen oynayabilirsin!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {openRooms.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 11px',
                    borderRadius: 13,
                    background: '#f8fbff',
                    border: '1.5px solid #cbdcf3',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <RekaAvatar
                      src={r.host?.avatar_url}
                      displayName={r.host?.display_name || 'Masa Sahibi'}
                      size={36}
                    />
                    <div>
                      <strong style={{ fontSize: '0.85rem', display: 'block' }}>
                        {r.host?.display_name || 'Masa Sahibi'} · #{r.room_code}
                      </strong>
                      <span style={{ fontSize: '0.73rem', color: '#475569' }}>
                        {r.player_count}/{r.max_players} Oyuncu · Klasik 3D Jenga
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="reka-jenga-btn reka-jenga-btn--blue"
                    style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    onClick={() => {
                      void joinJengaRoom({ roomId: r.id })
                        .then((joined) => navigate(`/games/jenga/${joined.id}`))
                        .catch((e) => showToast(formatJengaErrorMessage(e)));
                    }}
                  >
                    <Play size={13} /> Katıl
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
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
            boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
