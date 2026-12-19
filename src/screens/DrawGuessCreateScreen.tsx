import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Globe,
  Layers,
  Loader2,
  Lock,
  Palette,
  Play,
  Repeat,
  Settings,
  Tag,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DRAWGUESS_DRAW_SECONDS,
  DRAWGUESS_TARGET_SCORES,
  DRAWGUESS_TOTAL_ROUNDS,
  type DrawGuessRoomSettings,
} from '../games/drawguess/types';
import {
  DRAWGUESS_ALL_CATEGORY_IDS,
  DRAWGUESS_CATEGORIES,
  DRAWGUESS_DEFAULT_CATEGORY_IDS,
} from '../games/drawguess/wordbank';
import {
  createDrawGuessRoom,
  formatDrawGuessErrorMessage,
} from '../services/drawGuessService';

type CategoryGroupFilter = 'all' | 'classic' | 'daily' | 'world' | 'fandom';

export function DrawGuessCreateScreen() {
  const navigate = useNavigate();

  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [targetScore, setTargetScore] = useState<60 | 90 | 120 | 180 | 240>(120);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [drawSeconds, setDrawSeconds] = useState<60 | 80 | 100 | 120>(80);
  const [totalRounds, setTotalRounds] = useState<2 | 3 | 5 | 7 | 10>(3);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    DRAWGUESS_DEFAULT_CATEGORY_IDS
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<CategoryGroupFilter>('all');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const previewCode = useMemo(
    () => `REKA${Math.floor(100 + Math.random() * 900)}`,
    []
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const selectedSet = useMemo(() => new Set(selectedCategories), [selectedCategories]);

  const selectedWordTotal = useMemo(() => {
    let sum = 0;
    for (const c of DRAWGUESS_CATEGORIES) {
      if (selectedSet.has(c.id)) sum += c.words.length;
    }
    return sum;
  }, [selectedSet]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return DRAWGUESS_CATEGORIES.filter((c) => {
      if (groupFilter !== 'all' && c.group !== groupFilter) return false;
      if (!q) return true;
      return (
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.description.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [searchQuery, groupFilter]);

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateOnlineRoom = async () => {
    if (busy) return;
    if (selectedCategories.length === 0) {
      showToast('En az 1 konu kategorisi seçmelisin!');
      return;
    }
    setBusy(true);
    try {
      const settings: DrawGuessRoomSettings = {
        maxPlayers,
        targetScore,
        isPublic,
        language: 'tr',
        drawSeconds,
        totalRounds,
        categoryIds: selectedCategories,
      };
      const room = await createDrawGuessRoom({ settings });
      navigate(`/games/drawguess/${room.id}`);
    } catch (err) {
      showToast(formatDrawGuessErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStartPractice = () => {
    if (selectedCategories.length === 0) {
      showToast('En az 1 konu kategorisi seçmelisin!');
      return;
    }
    const qs = new URLSearchParams({
      cats: selectedCategories.join(','),
      target: String(targetScore),
      secs: String(drawSeconds),
      rounds: String(totalRounds),
    });
    navigate(`/games/drawguess/practice?${qs.toString()}`);
  };

  return (
    <div className="reka-dg-page reka-dg-scroll-page">
      {/* Üst Kurdele Başlık */}
      <header className="reka-dg-create-header">
        <button
          type="button"
          className="reka-dg-back-yellow"
          onClick={() => navigate('/games')}
        >
          <ArrowLeft size={16} />
          <span>Geri</span>
        </button>

        <div className="reka-dg-ribbon">
          <Palette size={23} />
          <span>YENİ ODA</span>
        </div>
      </header>

      {/* İki Sütunlu Ana Kart */}
      <main className="reka-dg-create-shell">
        {/* SOL PANEL: ODA AYARLARI */}
        <section className="reka-dg-card">
          <div className="reka-dg-section-title">
            <h2>
              <Settings size={17} />
              <span>ODA AYARLARI</span>
            </h2>
          </div>

          <div className="reka-dg-field-row">
            <label className="reka-dg-field-label" htmlFor="dg-max-players">
              <Users size={16} color="#1b6ef3" />
              <span>OYUNCU SAYISI</span>
            </label>
            <select
              id="dg-max-players"
              className="reka-dg-select"
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  2–{n} Kişi
                </option>
              ))}
            </select>
          </div>

          <div className="reka-dg-field-row">
            <label className="reka-dg-field-label" htmlFor="dg-target-score">
              <Trophy size={16} color="#1b6ef3" />
              <span>PUAN HEDEFİ</span>
            </label>
            <select
              id="dg-target-score"
              className="reka-dg-select"
              value={targetScore}
              onChange={(e) =>
                setTargetScore(Number(e.target.value) as 60 | 90 | 120 | 180 | 240)
              }
            >
              {DRAWGUESS_TARGET_SCORES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt} Puan
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="reka-dg-field-label" style={{ marginBottom: 6 }}>
              <Lock size={16} color="#1b6ef3" />
              <span>ODA TÜRÜ</span>
            </div>
            <div className="reka-dg-toggle-group">
              <button
                type="button"
                className={`reka-dg-toggle-btn ${isPublic ? 'is-active' : ''}`}
                onClick={() => setIsPublic(true)}
              >
                <Globe size={14} />
                <span>Herkese Açık</span>
              </button>
              <button
                type="button"
                className={`reka-dg-toggle-btn ${!isPublic ? 'is-active' : ''}`}
                onClick={() => setIsPublic(false)}
              >
                <Lock size={14} />
                <span>Özel</span>
              </button>
            </div>
          </div>

          <div className="reka-dg-field-row">
            <span className="reka-dg-field-label">
              <Globe size={16} color="#1b6ef3" />
              <span>DİL</span>
            </span>
            <select className="reka-dg-select" value="tr" disabled>
              <option value="tr">Türkçe</option>
            </select>
          </div>

          <div className="reka-dg-field-row">
            <label className="reka-dg-field-label" htmlFor="dg-draw-secs">
              <Clock size={16} color="#1b6ef3" />
              <span>ÇİZİM SÜRESİ</span>
            </label>
            <select
              id="dg-draw-secs"
              className="reka-dg-select"
              value={drawSeconds}
              onChange={(e) =>
                setDrawSeconds(Number(e.target.value) as 60 | 80 | 100 | 120)
              }
            >
              {DRAWGUESS_DRAW_SECONDS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec} sn
                </option>
              ))}
            </select>
          </div>

          <div className="reka-dg-field-row">
            <label className="reka-dg-field-label" htmlFor="dg-total-rounds">
              <Repeat size={16} color="#1b6ef3" />
              <span>TUR SAYISI</span>
            </label>
            <select
              id="dg-total-rounds"
              className="reka-dg-select"
              value={totalRounds}
              onChange={(e) =>
                setTotalRounds(Number(e.target.value) as 2 | 3 | 5 | 7 | 10)
              }
            >
              {DRAWGUESS_TOTAL_ROUNDS.map((r) => (
                <option key={r} value={r}>
                  {r} Tur
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <div className="reka-dg-field-label" style={{ marginBottom: 5 }}>
              <Layers size={15} color="#1b6ef3" />
              <span>ODA KODU / DAVET</span>
            </div>
            <div className="reka-dg-code-box">
              <strong>{previewCode}</strong>
              <button
                type="button"
                className="reka-dg-mini-btn is-active"
                onClick={() => {
                  showToast('Oda oluşturulduğunda gerçek davet kodu otomatik kopyalanabilir!');
                }}
                title="Oda kodu önizleme"
              >
                <Copy size={14} />
              </button>
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 6, fontWeight: 600 }}>
              Seçili: <strong>{selectedCategories.length}</strong> konu ·{' '}
              <strong>{selectedWordTotal.toLocaleString('tr-TR')}</strong> benzersiz kelime
            </div>
          </div>
        </section>

        {/* SAĞ PANEL: 60 KONU SEÇİMİ */}
        <section className="reka-dg-card">
          <div className="reka-dg-section-title">
            <h2>
              <Tag size={17} />
              <span>KONU SEÇ</span>
            </h2>
            <span className="reka-dg-yellow-pill">
              {DRAWGUESS_CATEGORIES.length} KONU
            </span>
          </div>

          <div className="reka-dg-cat-controls">
            <input
              type="text"
              className="reka-dg-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Kategori ara (örn. Anime, Minecraft, Yemekler)..."
            />
            <button
              type="button"
              className="reka-dg-mini-btn is-active"
              onClick={() => setSelectedCategories([...DRAWGUESS_ALL_CATEGORY_IDS])}
            >
              Tümünü Seç
            </button>
            <button
              type="button"
              className="reka-dg-mini-btn"
              onClick={() => setSelectedCategories([])}
            >
              Seçimi Kaldır
            </button>
          </div>

          <div className="reka-dg-cat-controls">
            {(
              [
                ['all', `Tümü (${DRAWGUESS_CATEGORIES.length})`],
                ['classic', 'Klasik'],
                ['daily', 'Günlük Yaşam'],
                ['world', 'Dünya & Doğa'],
                ['fandom', 'Anime & Fandomlar'],
              ] as const
            ).map(([gId, label]) => (
              <button
                key={gId}
                type="button"
                className={`reka-dg-mini-btn ${groupFilter === gId ? 'is-active' : ''}`}
                onClick={() => setGroupFilter(gId)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="reka-dg-cat-grid" role="group" aria-label="Konu kategorileri">
            {filteredCategories.map((cat) => {
              const isSel = selectedSet.has(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`reka-dg-cat-card ${isSel ? 'is-selected' : ''}`}
                  onClick={() => toggleCategory(cat.id)}
                  title={`${cat.name}: ${cat.description}`}
                  aria-pressed={isSel}
                >
                  <span className="reka-dg-cat-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3.2} />
                  </span>
                  <span
                    className="reka-dg-cat-icon-circle"
                    style={{
                      background: cat.badgeBg,
                      boxShadow: `inset 0 -4px 0 ${cat.badgeRing}`,
                    }}
                  >
                    {cat.emoji}
                  </span>
                  <span className="reka-dg-cat-name">{cat.name}</span>
                  <span className="reka-dg-cat-count">{cat.words.length} kelime</span>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Alt Aksiyon Şeridi */}
      <footer className="reka-dg-create-footer">
        <button
          type="button"
          className="reka-dg-cta-yellow"
          disabled={busy || selectedCategories.length === 0}
          onClick={() => void handleCreateOnlineRoom()}
        >
          {busy ? <Loader2 size={20} className="spin" /> : <Palette size={20} />}
          <span>ODA OLUŞTUR</span>
        </button>

        <button
          type="button"
          className="reka-dg-cta-blue"
          disabled={selectedCategories.length === 0}
          onClick={handleStartPractice}
        >
          <Play size={16} />
          <span>Botlarla Hemen Pratik Yap</span>
        </button>
      </footer>

      {toast && <div className="reka-dg-toast">{toast}</div>}
    </div>
  );
}
