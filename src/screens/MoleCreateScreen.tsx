import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Globe,
  HelpCircle,
  Lock,
  Play,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MoleRulesModal } from '../games/mole/MoleRulesModal';
import {
  MOLE_CLUE_SECONDS,
  MOLE_DISCUSSION_SECONDS,
  MOLE_MAX_ROUNDS,
  MOLE_VOTING_SECONDS,
  type MoleGameMode,
  type MoleRoomSettings,
} from '../games/mole/types';
import {
  MOLE_CATEGORIES,
  MOLE_CATEGORY_COUNT,
  MOLE_TOTAL_WORD_COUNT,
} from '../games/mole/wordbank/manifest';
import { createMoleRoom } from '../services/moleService';

export function MoleCreateScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMode: MoleGameMode =
    searchParams.get('mode') === 'close_word' ? 'close_word' : 'classic';

  const [gameMode, setGameMode] = useState<MoleGameMode>(initialMode);
  const [maxPlayers, setMaxPlayers] = useState<number>(6);
  const [moleCount, setMoleCount] = useState<1 | 2>(1);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [clueSeconds, setClueSeconds] = useState<20 | 35 | 45 | 60>(35);
  const [discussionSeconds, setDiscussionSeconds] = useState<45 | 60 | 90 | 120>(90);
  const [votingSeconds, setVotingSeconds] = useState<25 | 35 | 45 | 60>(35);
  const [maxRounds, setMaxRounds] = useState<1 | 2 | 3 | 5>(3);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'genel',
    'hayvanlar',
    'yemekler',
    'meslekler',
    'teknoloji',
    'minecraft',
  ]);
  const [catQuery, setCatQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return MOLE_CATEGORIES;
    return MOLE_CATEGORIES.filter(
      (c) =>
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.description.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [catQuery]);

  const selectedWordTotal = useMemo(() => {
    const sel = new Set(selectedCategories);
    return MOLE_CATEGORIES.filter((c) => sel.has(c.id)).reduce((acc, c) => acc + c.wordCount, 0);
  }, [selectedCategories]);

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const buildSettings = (): MoleRoomSettings => ({
    maxPlayers,
    moleCount: maxPlayers >= 5 ? moleCount : 1,
    gameMode,
    visibility,
    categoryIds: selectedCategories.length > 0 ? selectedCategories : ['genel'],
    clueSeconds,
    discussionSeconds,
    votingSeconds,
    maxRounds,
  });

  const handleCreateOnline = async () => {
    if (selectedCategories.length === 0) {
      setError('Lütfen en az 1 kategori seçin.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const room = await createMoleRoom(buildSettings());
      navigate(`/games/mole/${room.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Oda oluşturulamadı.');
    } finally {
      setCreating(false);
    }
  };

  const handleStartPractice = () => {
    if (selectedCategories.length === 0) {
      setError('Lütfen en az 1 kategori seçin.');
      return;
    }
    const settings = buildSettings();
    navigate('/games/mole/practice', { state: { settings } });
  };

  return (
    <div className="mole-page">
      <div className="mole-shell">
        {/* Üst Başlık */}
        <div className="mole-topbar">
          <button
            type="button"
            className="mole-btn mole-btn-sm"
            onClick={() => navigate('/games')}
          >
            <ArrowLeft size={16} />
            Oyunlara Dön
          </button>

          <div className="mole-banner-title">
            <span style={{ fontSize: '1.5rem' }}>🕵️</span>
            <div>
              <h1>YENİ KÖSTEBEK ODASI</h1>
              <span className="mole-banner-sub">
                {MOLE_CATEGORY_COUNT} Kategori · {MOLE_TOTAL_WORD_COUNT.toLocaleString('tr-TR')}{' '}
                Doğrulanmış Türkçe Kelime
              </span>
            </div>
          </div>

          <button
            type="button"
            className="mole-btn mole-btn-sm mole-btn-soft"
            onClick={() => setRulesOpen(true)}
          >
            <HelpCircle size={16} />
            Kurallar
          </button>
        </div>

        {error && <div className="mole-alert mole-alert-error">{error}</div>}

        <div className="mole-create-grid">
          {/* Sol Panel: Oda Ayarları */}
          <div className="mole-card">
            <div className="mole-card-header">
              <h2>⚙️ Oda Ayarları</h2>
              <span className="mole-badge-pill">3–10 Oyuncu</span>
            </div>

            <div className="mole-card-body">
              <div className="mole-field" style={{ marginTop: 0 }}>
                <label>🎭 Oyun Modu</label>
                <div className="mole-mode-cards">
                  <button
                    type="button"
                    className={`mole-mode-card ${gameMode === 'classic' ? 'active' : ''}`}
                    onClick={() => setGameMode('classic')}
                  >
                    <strong>🕵️ Klasik Köstebek</strong>
                    <span>
                      Normal oyuncular kelimeyi görür. Köstebek kelimeyi görmez, ipuçlarından bulmaya çalışır.
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`mole-mode-card ${gameMode === 'close_word' ? 'active' : ''}`}
                    onClick={() => setGameMode('close_word')}
                  >
                    <strong>🔄 Yakın Kelimeli</strong>
                    <span>
                      Normal oyunculara <em>Çay</em>, köstebeğe <em>Kahve</em> gibi benzer kelime verilir!
                    </span>
                  </button>
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>
                    <Users size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Oyuncu Sayısı
                  </span>
                  <strong>{maxPlayers} Kişi</strong>
                </label>
                <div className="mole-chip-row">
                  {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`mole-chip ${maxPlayers === n ? 'active' : ''}`}
                      onClick={() => {
                        setMaxPlayers(n);
                        if (n < 5 && moleCount === 2) setMoleCount(1);
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>🕵️ Köstebek Sayısı</span>
                  <strong>{maxPlayers < 5 ? '1 (5+ oyuncuda 2 açılır)' : `${moleCount} Köstebek`}</strong>
                </label>
                <div className="mole-chip-row">
                  <button
                    type="button"
                    className={`mole-chip ${moleCount === 1 ? 'active' : ''}`}
                    onClick={() => setMoleCount(1)}
                  >
                    1 Köstebek
                  </button>
                  <button
                    type="button"
                    className={`mole-chip ${moleCount === 2 ? 'active' : ''}`}
                    disabled={maxPlayers < 5}
                    onClick={() => setMoleCount(2)}
                  >
                    2 Köstebek (5+ kişi)
                  </button>
                </div>
              </div>

              <div className="mole-field">
                <label>🔐 Oda Türü</label>
                <div className="mole-chip-row">
                  <button
                    type="button"
                    className={`mole-chip ${visibility === 'public' ? 'active' : ''}`}
                    onClick={() => setVisibility('public')}
                  >
                    <Globe size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Herkese Açık
                  </button>
                  <button
                    type="button"
                    className={`mole-chip ${visibility === 'private' ? 'active' : ''}`}
                    onClick={() => setVisibility('private')}
                  >
                    <Lock size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Özel (Kod / Davet)
                  </button>
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>
                    <Clock size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                    İpucu Süresi
                  </span>
                  <strong>{clueSeconds} sn</strong>
                </label>
                <div className="mole-chip-row">
                  {MOLE_CLUE_SECONDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`mole-chip ${clueSeconds === s ? 'active' : ''}`}
                      onClick={() => setClueSeconds(s)}
                    >
                      {s} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>💬 Tartışma Süresi</span>
                  <strong>{discussionSeconds} sn</strong>
                </label>
                <div className="mole-chip-row">
                  {MOLE_DISCUSSION_SECONDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`mole-chip ${discussionSeconds === s ? 'active' : ''}`}
                      onClick={() => setDiscussionSeconds(s)}
                    >
                      {s} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>🗳️ Oylama Süresi</span>
                  <strong>{votingSeconds} sn</strong>
                </label>
                <div className="mole-chip-row">
                  {MOLE_VOTING_SECONDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`mole-chip ${votingSeconds === s ? 'active' : ''}`}
                      onClick={() => setVotingSeconds(s)}
                    >
                      {s} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="mole-field">
                <label>
                  <span>🔁 Maksimum Tur</span>
                  <strong>{maxRounds} Tur</strong>
                </label>
                <div className="mole-chip-row">
                  {MOLE_MAX_ROUNDS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`mole-chip ${maxRounds === r ? 'active' : ''}`}
                      onClick={() => setMaxRounds(r)}
                    >
                      {r} Tur
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="mole-btn mole-btn-yellow"
                  disabled={creating || selectedCategories.length === 0}
                  onClick={handleCreateOnline}
                  style={{ width: '100%', padding: '13px 16px', fontSize: '1rem' }}
                >
                  <Play size={18} />
                  {creating ? 'Oda Oluşturuluyor...' : 'Çevrimiçi Oda Oluştur'}
                </button>

                <button
                  type="button"
                  className="mole-btn mole-btn-soft"
                  disabled={selectedCategories.length === 0}
                  onClick={handleStartPractice}
                  style={{ width: '100%' }}
                >
                  <Bot size={17} />
                  Botlarla Hemen Pratik Yap ({maxPlayers} Kişi)
                </button>
              </div>
            </div>
          </div>

          {/* Sağ Panel: 50 Kategori Seçimi */}
          <div className="mole-card">
            <div className="mole-card-header">
              <h2>
                <Sparkles size={17} />
                Konu Seç ({selectedCategories.length}/{MOLE_CATEGORY_COUNT})
              </h2>
              <span className="mole-badge-pill">
                {selectedWordTotal.toLocaleString('tr-TR')} Kelime Hazır
              </span>
            </div>

            <div className="mole-card-body">
              <div className="mole-cat-toolbar">
                <div style={{ position: 'relative', flex: '1 1 200px' }}>
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#64748b',
                    }}
                  />
                  <input
                    type="text"
                    className="mole-input"
                    style={{ paddingLeft: 34 }}
                    placeholder="50 kategori içinde ara (örn. Minecraft, Yemekler...)"
                    value={catQuery}
                    onChange={(e) => setCatQuery(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="mole-btn mole-btn-sm mole-btn-blue"
                  onClick={() => setSelectedCategories(MOLE_CATEGORIES.map((c) => c.id))}
                >
                  Tümünü Seç (50)
                </button>
                <button
                  type="button"
                  className="mole-btn mole-btn-sm"
                  onClick={() => setSelectedCategories([])}
                >
                  Seçimi Kaldır
                </button>
              </div>

              <div className="mole-cat-grid">
                {filteredCategories.map((cat) => {
                  const isSel = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={`mole-cat-tile ${isSel ? 'selected' : ''}`}
                      onClick={() => toggleCategory(cat.id)}
                      title={cat.description}
                    >
                      {isSel && (
                        <span className="mole-cat-check">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                      <span
                        className="mole-cat-icon"
                        style={{ backgroundColor: cat.badgeBg, borderColor: cat.badgeRing }}
                      >
                        {cat.emoji}
                      </span>
                      <span className="mole-cat-name">{cat.name}</span>
                      <span className="mole-cat-count">{cat.wordCount} kelime</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <MoleRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
