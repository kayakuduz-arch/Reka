import { ArrowLeft, Bot, Eye, Loader2, Play, Trophy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import type {
  SquidBotDifficulty,
  SquidLifetimeStats,
  SquidMatchHistoryItem,
  SquidOpenRoomItem,
  SquidTournamentMode,
} from '../games/squid/types';
import {
  createSquidRoom,
  fetchSquidLifetimeStats,
  fetchSquidMatchHistory,
  formatSquidErrorMessage,
  joinSquidRoom,
  listOpenSquidRooms,
  loadSquidAppearance,
  saveSquidAppearance,
} from '../services/squidService';
import '../styles/squid.css';

const CAPACITIES = [20, 30, 50, 100, 200, 456] as const;
const FACE_LABELS = ['Yüz Modeli A', 'Yüz Modeli B (Gözlüklü)', 'Yüz Modeli C', 'Yüz Modeli D'];
const HAIR_LABELS = ['Klasik Kısa', 'Orta Dalgalı', 'Dağınık', 'Düz Yan', 'Uzun/At Kuyruğu', 'Kısa Kesim'];

export function SquidCreateScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [mode, setMode] = useState<SquidTournamentMode>('bot_tournament');
  const [capacity, setCapacity] = useState<20 | 30 | 50 | 100 | 200 | 456>(50);
  const [difficulty, setDifficulty] = useState<SquidBotDifficulty>('normal');
  const [includeDdakji, setIncludeDdakji] = useState(true);
  const [fillBots, setFillBots] = useState(true);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');

  const initApp = loadSquidAppearance();
  const [faceId, setFaceId] = useState<0 | 1 | 2 | 3>(initApp.face);
  const [hairId, setHairId] = useState<0 | 1 | 2 | 3 | 4 | 5>(initApp.hair);

  const [codeInput, setCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<SquidOpenRoomItem[]>([]);
  const [stats, setStats] = useState<SquidLifetimeStats | null>(null);
  const [history, setHistory] = useState<SquidMatchHistoryItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((p) => (p === m ? null : p)), 3200);
  };

  useEffect(() => {
    void listOpenSquidRooms(12).then(setOpenRooms);
    if (user) {
      void fetchSquidLifetimeStats(user.id).then(setStats);
      void fetchSquidMatchHistory(user.id, 8).then(setHistory);
    }
  }, [user]);

  const updateAppearance = (f: 0 | 1 | 2 | 3, h: 0 | 1 | 2 | 3 | 4 | 5) => {
    setFaceId(f);
    setHairId(h);
    saveSquidAppearance(f, h);
  };

  const launchBotTournament = (watchOnlyBots = false) => {
    const qs = new URLSearchParams({
      capacity: String(capacity),
      difficulty,
      ddakji: includeDdakji ? '1' : '0',
      spectatorBots: watchOnlyBots ? '1' : '0',
    });
    navigate(`/games/squid/practice?${qs.toString()}`);
  };

  const handleCreateOnline = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const room = await createSquidRoom({
        settings: {
          mode: 'multiplayer_20plus',
          capacity,
          fillBots,
          botDifficulty: difficulty,
          includeDdakji,
          visibility,
        },
      });
      navigate(`/games/squid/${room.id}`);
    } catch (err) {
      showToast(formatSquidErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async () => {
    if (!codeInput.trim() || busy) return;
    setBusy(true);
    try {
      const room = await joinSquidRoom({ roomCode: codeInput.trim() });
      navigate(`/games/squid/${room.id}`);
    } catch (err) {
      showToast(formatSquidErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reka-sq-page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <button type="button" className="reka-sq-btn" onClick={() => navigate('/games')}>
          <ArrowLeft size={16} /> Oyunlar
        </button>
        <div style={{ textAlign: 'center' }}>
          <strong style={{ display: 'block', fontSize: '1.04rem', letterSpacing: '0.06em', color: '#fda4af' }}>
            ○ △ □ SQUID GAME SEASON 1
          </strong>
          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
            7 Etaplı 3D Hayatta Kalma Turnuvası (20–456 Oyuncu)
          </span>
        </div>
        <span className="reka-sq-badge">#456</span>
      </div>

      {toast && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: '#e11d64',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '0.82rem',
            marginBottom: 10,
          }}
        >
          {toast}
        </div>
      )}

      {/* İKİ TURNUVA SİSTEMİ: A) BOTLU MOD & B) GERÇEK 20+ MULTIPLAYER */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
        <button
          type="button"
          onClick={() => setMode('bot_tournament')}
          style={{
            padding: '14px 12px',
            borderRadius: 18,
            border: mode === 'bot_tournament' ? '2.5px solid #5eead4' : '1.5px solid rgba(255,255,255,0.18)',
            background: mode === 'bot_tournament' ? 'linear-gradient(145deg, #064e3b, #0c6b58)' : 'rgba(17,25,36,0.9)',
            color: '#ffffff',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <Bot size={22} color="#5eead4" />
          <strong style={{ display: 'block', marginTop: 4, fontSize: '0.92rem' }}>A) BOTLU TURNUVA</strong>
          <span style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
            Tek gerçek oyuncuyla hemen başla · 19–455 akıllı bot
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMode('multiplayer_20plus')}
          style={{
            padding: '14px 12px',
            borderRadius: 18,
            border: mode === 'multiplayer_20plus' ? '2.5px solid #fda4af' : '1.5px solid rgba(255,255,255,0.18)',
            background: mode === 'multiplayer_20plus' ? 'linear-gradient(145deg, #881337, #e11d64)' : 'rgba(17,25,36,0.9)',
            color: '#ffffff',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <Users size={22} color="#fda4af" />
          <strong style={{ display: 'block', marginTop: 4, fontSize: '0.92rem' }}>B) GERÇEK 20+ ONLINE</strong>
          <span style={{ fontSize: '0.72rem', color: '#ffe4e6' }}>
            En az 20 gerçek oyuncu şartı · 20–456 kişilik dev turnuva
          </span>
        </button>
      </div>

      {/* TURNUVA AYARLARI */}
      <div className="reka-sq-card">
        <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
          👥 Turnuva Kapasitesi ({capacity} Yarışmacı)
        </strong>
        <div className="reka-sq-option-row" style={{ marginBottom: 12 }}>
          {CAPACITIES.map((cap) => (
            <button
              key={cap}
              type="button"
              className={`reka-sq-chip ${capacity === cap ? 'is-active' : ''}`}
              onClick={() => setCapacity(cap)}
            >
              {cap} Kişi
            </button>
          ))}
        </div>

        <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
          🧠 Bot Yapay Zekâ Zorluğu
        </strong>
        <div className="reka-sq-option-row" style={{ marginBottom: 12 }}>
          {(
            [
              ['easy', 'Kolay'],
              ['normal', 'Normal'],
              ['hard', 'Zor'],
            ] as Array<[SquidBotDifficulty, string]>
          ).map(([d, lbl]) => (
            <button
              key={d}
              type="button"
              className={`reka-sq-chip ${difficulty === d ? 'is-active' : ''}`}
              onClick={() => setDifficulty(d)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="reka-sq-option-row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`reka-sq-chip ${includeDdakji ? 'is-active' : ''}`}
            onClick={() => setIncludeDdakji((v) => !v)}
          >
            🟥 Oyun 0: Ddakji {includeDdakji ? 'Açık' : 'Kapalı'}
          </button>
          {mode === 'multiplayer_20plus' && (
            <>
              <button
                type="button"
                className={`reka-sq-chip ${fillBots ? 'is-active' : ''}`}
                onClick={() => setFillBots((v) => !v)}
              >
                {fillBots ? '🤖 Eksikleri Botla Doldur' : '👥 Sadece Gerçek Oyuncular'}
              </button>
              <button
                type="button"
                className={`reka-sq-chip ${visibility === 'public' ? 'is-active' : ''}`}
                onClick={() => setVisibility(visibility === 'public' ? 'private' : 'public')}
              >
                {visibility === 'public' ? '🌐 Açık Eşleştirme' : '🔒 Özel Oda Kodu'}
              </button>
            </>
          )}
        </div>

        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 12 }}>
          Sıralı Sezon 1 Etapları: {includeDdakji ? 'Ddakji → ' : ''}Kırmızı/Yeşil Işık → Dalgona →
          Halat Çekme → Misket → Cam Köprü → Squid Game Finali
        </div>

        {mode === 'bot_tournament' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              onClick={() => launchBotTournament(false)}
            >
              <Play size={16} /> HEMEN BAŞLA (1 + {capacity - 1} Bot)
            </button>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--teal"
              onClick={() => launchBotTournament(true)}
              title="Tamamen Botlardan Oluşan Turnuvayı İzle"
            >
              <Eye size={15} /> Bot İzle
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="reka-sq-btn reka-sq-btn--pink"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleCreateOnline}
          >
            {busy ? <Loader2 size={16} className="spin" /> : <Users size={16} />}
            <span>20+ Gerçek Oyunculu Turnuva Odası Kur ({capacity} Kişilik)</span>
          </button>
        )}
      </div>

      {/* YARIŞMACI YÜZ & SAÇ MODELİ (Yeşil eşofman standart, yüz & saç kilitli!) */}
      <div className="reka-sq-card">
        <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
          🧍 Yarışmacı Karakter Bilgileri (Yeşil Eşofman Sabit)
        </strong>
        <div className="reka-sq-option-row" style={{ marginBottom: 8 }}>
          {FACE_LABELS.map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              className={`reka-sq-chip ${faceId === idx ? 'is-active' : ''}`}
              onClick={() => updateAppearance(idx as 0 | 1 | 2 | 3, hairId)}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="reka-sq-option-row">
          {HAIR_LABELS.map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              className={`reka-sq-chip ${hairId === idx ? 'is-active' : ''}`}
              onClick={() => updateAppearance(faceId, idx as 0 | 1 | 2 | 3 | 4 | 5)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* ODA KODUYLA KATIL & AÇIK EŞLEŞTİRME ODALARI */}
      <div className="reka-sq-card">
        <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
          🔑 Oda Koduyla Katıl / Açık Turnuvalar
        </strong>
        <div style={{ display: 'flex', gap: 8, marginBottom: openRooms.length > 0 ? 10 : 0 }}>
          <input
            type="text"
            placeholder="Oda kodu (örn: SQUID456)..."
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: 12,
              border: '1.5px solid rgba(255,255,255,0.28)',
              background: 'rgba(255,255,255,0.08)',
              color: '#ffffff',
              fontWeight: 800,
            }}
          />
          <button
            type="button"
            className="reka-sq-btn reka-sq-btn--teal"
            disabled={!codeInput.trim() || busy}
            onClick={handleJoinCode}
          >
            Katıl
          </button>
        </div>

        {openRooms.map((r) => (
          <div
            key={r.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 10px',
              borderRadius: 12,
              background: 'rgba(255,255,255,0.06)',
              marginTop: 7,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <RekaAvatar
                src={r.host?.avatar_url}
                displayName={r.host?.display_name || 'Oda'}
                username={r.host?.username || 'reka'}
                size={34}
              />
              <div>
                <strong style={{ display: 'block', fontSize: '0.82rem' }}>
                  {r.host?.display_name || 'Yönetici'} · #{r.room_code}
                </strong>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  👥 {r.human_count}/20+ Gerçek · Kapasite {r.capacity}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              style={{ padding: '6px 12px', fontSize: '0.75rem' }}
              onClick={() =>
                void joinSquidRoom({ roomId: r.id })
                  .then((joined) => navigate(`/games/squid/${joined.id}`))
                  .catch((err) => showToast(formatSquidErrorMessage(err)))
              }
            >
              Katıl
            </button>
          </div>
        ))}
      </div>

      {/* İSTATİSTİKLER & GEÇMİŞ */}
      {stats && (
        <div className="reka-sq-card">
          <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
            <Trophy size={15} style={{ verticalAlign: 'middle' }} /> Turnuva Kariyerin
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
            <div style={{ padding: 8, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
              <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8' }}>Şampiyonluk</span>
              <strong style={{ fontSize: '1.15rem', color: '#fde047' }}>{stats.championships_won}</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
              <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8' }}>Geçilen Etap</span>
              <strong style={{ fontSize: '1.15rem', color: '#5eead4' }}>{stats.stages_cleared}</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
              <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8' }}>Turnuva</span>
              <strong style={{ fontSize: '1.15rem' }}>{stats.tournaments_played}</strong>
            </div>
          </div>
          {history.length > 0 && (
            <div style={{ marginTop: 10, fontSize: '0.75rem', color: '#cbd5e1' }}>
              Son Turnuva Kazananı: #{String(history[0].winner_number || 456).padStart(3, '0')} (
              {history[0].capacity} kişilik)
            </div>
          )}
        </div>
      )}
    </div>
  );
}
