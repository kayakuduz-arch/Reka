import { ArrowLeft, Flame, Loader2, Play, Sparkles, Trophy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  BASKETBALL_COURTS,
  BASKETBALL_SKILLS,
  HAIR_COLORS,
  JERSEY_COLORS,
  SHOE_COLORS,
  SKIN_TONES,
} from '../games/basketball/basketballCourts';
import type {
  BasketballCosmetics,
  BasketballCourtId,
  BasketballDunkType,
  BasketballHairStyle,
  BasketballMode,
  BasketballOpenRoomItem,
  BasketballSeriesLength,
  BasketballShotQuota,
  BasketballWinRule,
} from '../games/basketball/types';
import {
  createBasketballRoom,
  formatBasketballErrorMessage,
  joinBasketballRoom,
  listOpenBasketballRooms,
  loadLocalBasketballCosmetics,
  saveBasketballCosmeticsServer,
} from '../services/basketballService';
import '../styles/basketball.css';

const HAIR_OPTIONS: Array<{ id: BasketballHairStyle; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'dreads', label: 'Rasta' },
  { id: 'afro', label: 'Afro' },
  { id: 'braids', label: 'Örgü' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'buzz', label: 'Kısa' },
];

const DUNK_OPTIONS: Array<{ id: BasketballDunkType; label: string }> = [
  { id: 'one_hand', label: 'Tek El' },
  { id: 'two_hand_power', label: 'Çift El Güç' },
  { id: 'reverse', label: 'Ters Smaç' },
  { id: 'spin_360', label: '360° Smaç' },
  { id: 'running', label: 'Koşu Smaç' },
  { id: 'rim_hang', label: 'Potaya Asıl' },
];

const WIN_RULES: Array<{ id: BasketballWinRule; label: string }> = [
  { id: 'score_11', label: '11 Sayı' },
  { id: 'score_15', label: '15 Sayı' },
  { id: 'score_21', label: '21 Sayı' },
  { id: 'time_3m', label: '3 Dakika' },
  { id: 'time_5m', label: '5 Dakika' },
  { id: 'time_7m', label: '7 Dakika' },
];

export function BasketballCreateScreen() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [tab, setTab] = useState<'play' | 'studio'>('play');
  const [mode, setMode] = useState<BasketballMode>('match_2v2');
  const [courtId, setCourtId] = useState<BasketballCourtId>('modern_arena');
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [shotQuota, setShotQuota] = useState<BasketballShotQuota>(10);
  const [winRule, setWinRule] = useState<BasketballWinRule>('score_15');
  const [seriesLength, setSeriesLength] = useState<BasketballSeriesLength>(1);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');

  const [codeInput, setCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<BasketballOpenRoomItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [cos, setCos] = useState<BasketballCosmetics>(() => loadLocalBasketballCosmetics());

  const showToast = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((p) => (p === m ? null : p)), 3000);
  };

  useEffect(() => {
    void listOpenBasketballRooms(12).then(setOpenRooms);
  }, []);

  const updateCos = (patch: Partial<BasketballCosmetics>) => {
    const next = { ...cos, ...patch };
    setCos(next);
    void saveBasketballCosmeticsServer(next);
  };

  const handleCreateOnline = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const room = await createBasketballRoom({
        settings: {
          mode,
          courtId,
          maxPlayers: mode === 'match_2v2' ? 4 : maxPlayers,
          shotQuota,
          winRule,
          seriesLength,
          visibility,
        },
      });
      navigate(`/games/basketball/${room.id}`);
    } catch (err) {
      showToast(formatBasketballErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async () => {
    if (!codeInput.trim() || busy) return;
    setBusy(true);
    try {
      const room = await joinBasketballRoom({ roomCode: codeInput.trim() });
      navigate(`/games/basketball/${room.id}`);
    } catch (err) {
      showToast(formatBasketballErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const launchOffline = (offlineMode: BasketballMode, bots: number) => {
    const qs = new URLSearchParams({
      mode: offlineMode,
      court: courtId,
      shots: String(shotQuota),
      rule: winRule,
      series: String(seriesLength),
      bots: String(bots),
    });
    navigate(`/games/basketball/practice?${qs.toString()}`);
  };

  return (
    <div className="reka-bb-page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <button type="button" className="reka-bb-btn" onClick={() => navigate('/games')}>
          <ArrowLeft size={16} /> Oyunlar
        </button>
        <div style={{ textAlign: 'center' }}>
          <strong style={{ display: 'block', fontSize: '1.1rem', fontWeight: 900 }}>
            🏀 BASKETBOL DÜELLOSU 3D
          </strong>
          <span style={{ fontSize: '0.73rem', color: '#475569' }}>
            Potaya Atış & 2v2 Gerçekçi Streetball
          </span>
        </div>
        <button
          type="button"
          className={`reka-bb-btn ${tab === 'studio' ? 'reka-bb-btn--yellow' : ''}`}
          onClick={() => setTab(tab === 'play' ? 'studio' : 'play')}
        >
          <Sparkles size={15} /> {tab === 'play' ? 'Karakterim' : 'Maç Kur'}
        </button>
      </div>

      {toast && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: '#0d224a',
            color: '#ffe14d',
            fontWeight: 800,
            marginBottom: 10,
            fontSize: '0.84rem',
          }}
        >
          {toast}
        </div>
      )}

      {tab === 'play' ? (
        <>
          {/* İki Büyük Oyun Modu */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            <button
              type="button"
              onClick={() => setMode('shootout')}
              style={{
                padding: '16px 12px',
                borderRadius: 18,
                border: mode === 'shootout' ? '3px solid #f97316' : '2px solid #cbdcf3',
                background:
                  mode === 'shootout'
                    ? 'linear-gradient(145deg, #0d224a, #1d4ed8)'
                    : '#ffffff',
                color: mode === 'shootout' ? '#ffffff' : '#0d224a',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '1.6rem', marginBottom: 4 }}>🎯</div>
              <strong style={{ display: 'block', fontSize: '0.96rem', fontWeight: 900 }}>
                MOD A · POTAYA ATIŞ
              </strong>
              <span style={{ fontSize: '0.74rem', opacity: 0.88 }}>
                1–4 oyuncu · 1/2/3/4 puanlık noktalar · Zamanlama barı
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode('match_2v2')}
              style={{
                padding: '16px 12px',
                borderRadius: 18,
                border: mode === 'match_2v2' ? '3px solid #ffe14d' : '2px solid #cbdcf3',
                background:
                  mode === 'match_2v2'
                    ? 'linear-gradient(145deg, #7c2d12, #dc2626)'
                    : '#ffffff',
                color: mode === 'match_2v2' ? '#ffffff' : '#0d224a',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '1.6rem', marginBottom: 4 }}>🏀</div>
              <strong style={{ display: 'block', fontSize: '0.96rem', fontWeight: 900 }}>
                MOD B · 2v2 MAÇ
              </strong>
              <span style={{ fontSize: '0.74rem', opacity: 0.88 }}>
                Mavi vs Kırmızı · 12 özel çalım · Smaç · Pas · Blok
              </span>
            </button>
          </div>

          {/* 5 Özgün Basketbol Sahası */}
          <div className="reka-bb-card">
            <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.9rem' }}>
              🏟️ Basketbol Sahası Seç (5 Özgün 3D Saha)
            </strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {BASKETBALL_COURTS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCourtId(c.id)}
                  style={{
                    padding: '10px',
                    borderRadius: 14,
                    border: courtId === c.id ? '2.5px solid #f97316' : '1.5px solid #cbdcf3',
                    background:
                      courtId === c.id
                        ? `linear-gradient(135deg, ${c.skyTop}, ${c.paintColor})`
                        : '#f8fbff',
                    color: courtId === c.id ? '#ffffff' : '#0d224a',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: courtId === c.id ? '#ffe14d' : '#e2e8f0',
                      color: '#0d224a',
                      fontSize: '0.64rem',
                      fontWeight: 900,
                      marginBottom: 4,
                    }}
                  >
                    {c.badge}
                  </span>
                  <strong style={{ display: 'block', fontSize: '0.82rem' }}>{c.name}</strong>
                </button>
              ))}
            </div>
          </div>

          {/* Mod Ayarları */}
          <div className="reka-bb-card">
            {mode === 'shootout' ? (
              <>
                <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                  🎯 Atış Hakkı
                </strong>
                <div className="reka-bb-pill-row" style={{ marginBottom: 12 }}>
                  {([5, 10, 15, 20] as BasketballShotQuota[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      className={`reka-bb-pill ${shotQuota === q ? 'is-active' : ''}`}
                      onClick={() => setShotQuota(q)}
                    >
                      {q} Atış
                    </button>
                  ))}
                </div>
                <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                  👥 Online Oyuncu Limiti
                </strong>
                <div className="reka-bb-pill-row">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`reka-bb-pill ${maxPlayers === n ? 'is-active' : ''}`}
                      onClick={() => setMaxPlayers(n)}
                    >
                      {n} Kişi
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                  🏆 Kazanma Kuralı (Yarı Saha Streetball)
                </strong>
                <div className="reka-bb-pill-row" style={{ marginBottom: 12 }}>
                  {WIN_RULES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`reka-bb-pill ${winRule === r.id ? 'is-active' : ''}`}
                      onClick={() => setWinRule(r.id)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                  🔥 Seri Uzunluğu
                </strong>
                <div className="reka-bb-pill-row">
                  {([1, 3, 5] as BasketballSeriesLength[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`reka-bb-pill ${seriesLength === s ? 'is-active' : ''}`}
                      onClick={() => setSeriesLength(s)}
                    >
                      {s} Maçlık Seri
                    </button>
                  ))}
                </div>
              </>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                className={`reka-bb-pill ${visibility === 'public' ? 'is-active' : ''}`}
                onClick={() => setVisibility('public')}
              >
                🌐 Açık Oda
              </button>
              <button
                type="button"
                className={`reka-bb-pill ${visibility === 'private' ? 'is-active' : ''}`}
                onClick={() => setVisibility('private')}
              >
                🔒 Özel Oda (Kodla)
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--primary"
                disabled={busy}
                onClick={handleCreateOnline}
              >
                {busy ? <Loader2 size={16} className="spin" /> : <Users size={16} />}
                <span>Online Oda Kur</span>
              </button>
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--yellow"
                onClick={() => launchOffline(mode, mode === 'match_2v2' ? 3 : 0)}
              >
                <Play size={16} />
                <span>{mode === 'match_2v2' ? 'Hızlı 2v2 Maç' : 'Tek Antrenman'}</span>
              </button>
            </div>

            {mode === 'shootout' && (
              <button
                type="button"
                className="reka-bb-btn reka-bb-btn--blue"
                style={{ width: '100%', marginTop: 8 }}
                onClick={() => launchOffline('shootout', 3)}
              >
                <Flame size={16} /> 4 Kişilik Potaya Atış Turnuvası (Botlara Karşı)
              </button>
            )}
          </div>

          {/* Oda Koduyla Katıl & Açık Odalar */}
          <div className="reka-bb-card">
            <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
              🔑 Oda Koduyla Katıl
            </strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Örn: BASKET482"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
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
                className="reka-bb-btn reka-bb-btn--blue"
                disabled={!codeInput.trim() || busy}
                onClick={handleJoinCode}
              >
                Katıl
              </button>
            </div>

            {openRooms.length > 0 && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {openRooms.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: '#f8fbff',
                      border: '1.5px solid #cbdcf3',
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
                          {r.host?.display_name || 'Oyuncu'} · #{r.room_code}
                        </strong>
                        <span style={{ fontSize: '0.72rem', color: '#475569' }}>
                          {r.mode === 'match_2v2' ? '2v2 Maç' : 'Potaya Atış'} · {r.player_count}/{r.max_players}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="reka-bb-btn reka-bb-btn--yellow"
                      style={{ padding: '6px 12px', fontSize: '0.76rem' }}
                      onClick={() => {
                        void joinBasketballRoom({ roomId: r.id })
                          .then((joined) => navigate(`/games/basketball/${joined.id}`))
                          .catch((err) => showToast(formatBasketballErrorMessage(err)));
                      }}
                    >
                      Katıl
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        /* KARAKTER & YETENEK STÜDYOSU */
        <div className="reka-bb-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong style={{ fontSize: '1rem' }}>⛹️ Basketbol Karakterim</strong>
            <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 800 }}>
              Otomatik Kaydedilir
            </span>
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Saç Modeli
          </label>
          <div className="reka-bb-pill-row" style={{ marginBottom: 10 }}>
            {HAIR_OPTIONS.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`reka-bb-pill ${cos.hairStyle === h.id ? 'is-active' : ''}`}
                onClick={() => updateCos({ hairStyle: h.id })}
              >
                {h.label}
              </button>
            ))}
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Saç Rengi & Ten Rengi
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {HAIR_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateCos({ hairColor: hex })}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: hex,
                  border: cos.hairColor === hex ? '3px solid #f97316' : '2px solid #cbd5e1',
                  cursor: 'pointer',
                }}
              />
            ))}
            <span style={{ width: 8 }} />
            {SKIN_TONES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateCos({ skinTone: hex })}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: hex,
                  border: cos.skinTone === hex ? '3px solid #1d4ed8' : '2px solid #cbd5e1',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Forma Rengi & Numarası (#{cos.jerseyNumber})
          </label>
          <div className="reka-bb-pill-row" style={{ marginBottom: 10 }}>
            {JERSEY_COLORS.map((jc) => (
              <button
                key={jc.label}
                type="button"
                className={`reka-bb-pill ${cos.jerseyPrimary === jc.primary ? 'is-active' : ''}`}
                onClick={() => updateCos({ jerseyPrimary: jc.primary, jerseyAccent: jc.accent })}
              >
                {jc.label}
              </button>
            ))}
            <input
              type="number"
              min={0}
              max={99}
              value={cos.jerseyNumber}
              onChange={(e) =>
                updateCos({ jerseyNumber: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })
              }
              style={{ width: 64, padding: '6px 8px', borderRadius: 10, border: '2px solid #cbdcf3', fontWeight: 900 }}
            />
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Ayakkabı Rengi & Aksesuarlar
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
            {SHOE_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => updateCos({ shoeColor: hex })}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  background: hex,
                  border: cos.shoeColor === hex ? '3px solid #f97316' : '1.5px solid #cbd5e1',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
          <div className="reka-bb-pill-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`reka-bb-pill ${cos.headband ? 'is-active' : ''}`}
              onClick={() => updateCos({ headband: !cos.headband })}
            >
              Kafa Bandı
            </button>
            <button
              type="button"
              className={`reka-bb-pill ${cos.armSleeve ? 'is-active' : ''}`}
              onClick={() => updateCos({ armSleeve: !cos.armSleeve })}
            >
              Kol Bandı
            </button>
            <button
              type="button"
              className={`reka-bb-pill ${cos.wristband ? 'is-active' : ''}`}
              onClick={() => updateCos({ wristband: !cos.wristband })}
            >
              Bileklik
            </button>
            <button
              type="button"
              className={`reka-bb-pill ${cos.kneeSleeve ? 'is-active' : ''}`}
              onClick={() => updateCos({ kneeSleeve: !cos.kneeSleeve })}
            >
              Dizlik
            </button>
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Özel Smaç Stili
          </label>
          <div className="reka-bb-pill-row" style={{ marginBottom: 12 }}>
            {DUNK_OPTIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`reka-bb-pill ${cos.dunkStyle === d.id ? 'is-active' : ''}`}
                onClick={() => updateCos({ dunkStyle: d.id })}
              >
                {d.label}
              </button>
            ))}
          </div>

          <label style={{ display: 'block', fontWeight: 800, fontSize: '0.8rem', marginBottom: 6 }}>
            Dengeli Özel Yetenek
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
            {BASKETBALL_SKILLS.map((sk) => (
              <button
                key={sk.id}
                type="button"
                className={`reka-bb-pill ${cos.activeSkill === sk.id ? 'is-active' : ''}`}
                style={{ textAlign: 'left', padding: '9px 10px' }}
                onClick={() => updateCos({ activeSkill: sk.id })}
              >
                <strong style={{ display: 'block', fontSize: '0.78rem' }}>{sk.label}</strong>
                <span style={{ fontSize: '0.67rem', opacity: 0.82 }}>{sk.desc}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="reka-bb-btn reka-bb-btn--primary"
            style={{ width: '100%', marginTop: 14 }}
            onClick={() => setTab('play')}
          >
            <Trophy size={16} /> Kaydet ve Sahaya Dön
          </button>
        </div>
      )}
    </div>
  );
}
