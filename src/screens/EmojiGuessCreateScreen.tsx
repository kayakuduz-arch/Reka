import {
  ArrowLeft,
  Check,
  Clock,
  Globe,
  HelpCircle,
  Lock,
  Play,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmojiGuessRulesModal } from '../games/emojiguess/EmojiGuessRulesModal';
import {
  EMOJI_TARGET_SCORES,
  EMOJI_TOTAL_ROUNDS,
  EMOJI_TURN_SECONDS,
  type EmojiGuessDifficultyFilter,
  type EmojiGuessRoomSettings,
} from '../games/emojiguess/types';
import {
  EMOJI_CATEGORIES_META,
  EMOJI_CATEGORY_COUNT,
  EMOJI_TOTAL_WORD_COUNT,
} from '../games/emojiguess/wordbank/manifest';
import { createEmojiGuessRoom } from '../services/emojiGuessService';

export function EmojiGuessCreateScreen() {
  const navigate = useNavigate();

  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [turnSeconds, setTurnSeconds] = useState<30 | 45 | 60 | 90>(60);
  const [totalRounds, setTotalRounds] = useState<2 | 3 | 5 | 10>(3);
  const [difficulty, setDifficulty] = useState<EmojiGuessDifficultyFilter>('all');
  const [targetScore, setTargetScore] = useState<0 | 200 | 300 | 500 | 800>(0);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'genel',
    'hayvanlar',
    'yemekler',
    'turk_filmleri',
    'yabanci_filmler',
    'anime',
    'video_oyunlari',
    'deyimler_ifadeler',
  ]);
  const [catQuery, setCatQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return EMOJI_CATEGORIES_META;
    return EMOJI_CATEGORIES_META.filter(
      (c) =>
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.description.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [catQuery]);

  const selectedWordTotal = useMemo(() => {
    const sel = new Set(selectedCategories);
    return EMOJI_CATEGORIES_META.filter((c) => sel.has(c.id)).reduce((acc, c) => {
      if (difficulty === 'easy') return acc + c.easyCount;
      if (difficulty === 'medium') return acc + c.mediumCount;
      if (difficulty === 'hard') return acc + c.hardCount;
      return acc + c.wordCount;
    }, 0);
  }, [selectedCategories, difficulty]);

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async () => {
    if (selectedCategories.length === 0) {
      setError('Lütfen en az 1 kategori seçin.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const settings: EmojiGuessRoomSettings = {
        maxPlayers,
        visibility,
        categoryIds: selectedCategories,
        turnSeconds,
        totalRounds,
        difficulty,
        targetScore,
      };
      const room = await createEmojiGuessRoom(settings);
      navigate(`/games/emojiguess/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oda oluşturulamadı.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="eg-page">
      <div className="eg-shell">
        <div className="eg-topbar">
          <button
            type="button"
            className="eg-btn eg-btn-sm"
            onClick={() => navigate('/games')}
          >
            <ArrowLeft size={15} />
            Oyunlara Dön
          </button>

          <div className="eg-banner-title">
            <span style={{ fontSize: '1.5rem' }}>😎</span>
            <div>
              <h1>EMOJİ ANLAT · YENİ ODA</h1>
              <span className="eg-banner-sub">
                {EMOJI_CATEGORY_COUNT} Kategori · {EMOJI_TOTAL_WORD_COUNT.toLocaleString('tr-TR')}{' '}
                Benzersiz Kelime · Gerçek Oyuncularla Canlı
              </span>
            </div>
          </div>

          <button
            type="button"
            className="eg-btn eg-btn-sm eg-btn-soft"
            onClick={() => setRulesOpen(true)}
          >
            <HelpCircle size={15} />
            Kurallar
          </button>
        </div>

        {error && <div className="eg-alert eg-alert-error">{error}</div>}

        <div className="eg-create-grid">
          {/* Sol Panel: Oda Ayarları */}
          <div className="eg-card">
            <div className="eg-card-header">
              <h2>⚙️ Oda Ayarları</h2>
              <span className="eg-badge-pill">2–10 Oyuncu</span>
            </div>

            <div className="eg-card-body">
              <div className="eg-field" style={{ marginTop: 0 }}>
                <label>
                  <span>
                    <Users size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Oyuncu Sayısı
                  </span>
                  <strong>{maxPlayers} Kişi</strong>
                </label>
                <div className="eg-chip-row">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`eg-chip ${maxPlayers === n ? 'active' : ''}`}
                      onClick={() => setMaxPlayers(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="eg-field">
                <label>🔐 Oda Türü</label>
                <div className="eg-chip-row">
                  <button
                    type="button"
                    className={`eg-chip ${visibility === 'public' ? 'active' : ''}`}
                    onClick={() => setVisibility('public')}
                  >
                    <Globe size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Herkese Açık
                  </button>
                  <button
                    type="button"
                    className={`eg-chip ${visibility === 'private' ? 'active' : ''}`}
                    onClick={() => setVisibility('private')}
                  >
                    <Lock size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Özel (Kod / Davet)
                  </button>
                </div>
              </div>

              <div className="eg-field">
                <label>
                  <span>
                    <Clock size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Anlatım Süresi
                  </span>
                  <strong>{turnSeconds} sn</strong>
                </label>
                <div className="eg-chip-row">
                  {EMOJI_TURN_SECONDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`eg-chip ${turnSeconds === s ? 'active' : ''}`}
                      onClick={() => setTurnSeconds(s)}
                    >
                      {s} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="eg-field">
                <label>
                  <span>🔁 Tur Sayısı</span>
                  <strong>{totalRounds} Tur</strong>
                </label>
                <div className="eg-chip-row">
                  {EMOJI_TOTAL_ROUNDS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`eg-chip ${totalRounds === r ? 'active' : ''}`}
                      onClick={() => setTotalRounds(r)}
                    >
                      {r} Tur
                    </button>
                  ))}
                </div>
              </div>

              <div className="eg-field">
                <label>🎯 Zorluk Seviyesi</label>
                <div className="eg-chip-row">
                  {(
                    [
                      ['all', 'Karışık'],
                      ['easy', 'Kolay (%50)'],
                      ['medium', 'Orta (%35)'],
                      ['hard', 'Zor (%15)'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`eg-chip ${difficulty === val ? 'active' : ''}`}
                      onClick={() => setDifficulty(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="eg-field">
                <label>
                  <span>
                    <Trophy size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
                    Puan Hedefi
                  </span>
                  <strong>{targetScore === 0 ? 'Tur Sonu' : `${targetScore} Puan`}</strong>
                </label>
                <div className="eg-chip-row">
                  {EMOJI_TARGET_SCORES.map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      className={`eg-chip ${targetScore === sc ? 'active' : ''}`}
                      onClick={() => setTargetScore(sc)}
                    >
                      {sc === 0 ? 'Sınırsız' : sc}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="eg-btn eg-btn-yellow"
                  disabled={creating || selectedCategories.length === 0}
                  onClick={handleCreate}
                  style={{ width: '100%', padding: '13px 16px', fontSize: '1rem' }}
                >
                  <Play size={18} />
                  {creating ? 'Oda Oluşturuluyor...' : 'Gerçek Oyunculu Oda Oluştur'}
                </button>
              </div>
            </div>
          </div>

          {/* Sağ Panel: 50 Kategori Seçimi */}
          <div className="eg-card">
            <div className="eg-card-header">
              <h2>
                <Sparkles size={17} />
                Konu Seç ({selectedCategories.length}/{EMOJI_CATEGORY_COUNT})
              </h2>
              <span className="eg-badge-pill">
                {selectedWordTotal.toLocaleString('tr-TR')} Kelime Hazır
              </span>
            </div>

            <div className="eg-card-body">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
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
                    className="eg-input"
                    style={{ paddingLeft: 34 }}
                    placeholder="50 kategori içinde ara (örn. Anime, Türk Filmleri, Deyimler...)"
                    value={catQuery}
                    onChange={(e) => setCatQuery(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="eg-btn eg-btn-sm eg-btn-blue"
                  onClick={() => setSelectedCategories(EMOJI_CATEGORIES_META.map((c) => c.id))}
                >
                  Tümünü Seç (50)
                </button>
                <button
                  type="button"
                  className="eg-btn eg-btn-sm"
                  onClick={() => setSelectedCategories([])}
                >
                  Seçimi Kaldır
                </button>
              </div>

              <div className="eg-cat-grid">
                {filteredCategories.map((cat) => {
                  const isSel = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={`eg-cat-tile ${isSel ? 'selected' : ''}`}
                      onClick={() => toggleCategory(cat.id)}
                      title={cat.description}
                    >
                      {isSel && (
                        <span className="eg-cat-check">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                      <span
                        className="eg-cat-icon"
                        style={{ backgroundColor: cat.badgeBg, borderColor: cat.badgeRing }}
                      >
                        {cat.emoji}
                      </span>
                      <span className="eg-cat-name">{cat.name}</span>
                      <span className="eg-cat-count">{cat.wordCount} kelime</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <EmojiGuessRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
