import { ArrowLeft, ArrowRight, Clock, Search, Send, Star, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  EMOJI_CATALOG,
  EMOJI_CATEGORIES,
  loadFavoriteEmojis,
  loadRecentEmojis,
  pushRecentEmoji,
  toggleFavoriteEmoji,
  type EmojiCategoryId,
} from './emojiCatalog';
import { emojiGuessSound } from './emojiGuessSound';

interface EmojiPickerPanelProps {
  selectedEmojis: string[];
  onChange: (next: string[]) => void;
  onSend: () => void;
  sending: boolean;
  hasSentBefore: boolean;
}

type FilterTab = EmojiCategoryId | 'recent' | 'favorites';

export function EmojiPickerPanel({
  selectedEmojis,
  onChange,
  onSend,
  sending,
  hasSentBefore,
}: EmojiPickerPanelProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('faces');
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>(() => loadRecentEmojis());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteEmojis());
  const [favMode, setFavMode] = useState(false);

  const visibleEmojis = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (q) {
      return EMOJI_CATALOG.filter(
        (item) =>
          item.keywords.toLocaleLowerCase('tr-TR').includes(q) || item.char.includes(q)
      ).map((x) => x.char);
    }
    if (activeTab === 'recent') return recents;
    if (activeTab === 'favorites') return favorites;
    return EMOJI_CATALOG.filter((item) => item.category === activeTab).map((x) => x.char);
  }, [activeTab, query, recents, favorites]);

  const handleTapEmoji = (char: string) => {
    if (favMode) {
      setFavorites(toggleFavoriteEmoji(char));
      return;
    }
    if (selectedEmojis.length >= 16) return;
    emojiGuessSound.playPop();
    setRecents(pushRecentEmoji(char));
    onChange([...selectedEmojis, char]);
  };

  const handleRemoveAt = (idx: number) => {
    const next = [...selectedEmojis];
    next.splice(idx, 1);
    onChange(next);
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= selectedEmojis.length) return;
    const next = [...selectedEmojis];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div className="eg-picker-wrap">
      {/* Seçilen Emojiler & Sıra Değiştirme Çubuğu */}
      <div className="eg-selected-tray">
        <div className="eg-selected-tray-head">
          <span>Seçilen Emojiler ({selectedEmojis.length}/16)</span>
          {selectedEmojis.length > 0 && (
            <button
              type="button"
              className="eg-mini-link"
              onClick={() => onChange([])}
            >
              <Trash2 size={13} />
              Temizle
            </button>
          )}
        </div>

        {selectedEmojis.length === 0 ? (
          <div className="eg-selected-empty">
            Aşağıdaki panelden emojilere dokunarak kombinasyonunu oluştur (Örn: 🕷️ 🕸️ 🦸‍♂️ 🏙️)
          </div>
        ) : (
          <div className="eg-selected-chips">
            {selectedEmojis.map((em, idx) => (
              <div key={`${em}-${idx}`} className="eg-selected-chip">
                <span className="eg-selected-emoji-char">{em}</span>
                <div className="eg-selected-chip-ctrls">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="Sola taşı"
                    aria-label="Sola taşı"
                  >
                    <ArrowLeft size={11} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === selectedEmojis.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="Sağa taşı"
                    aria-label="Sağa taşı"
                  >
                    <ArrowRight size={11} />
                  </button>
                  <button
                    type="button"
                    className="del"
                    onClick={() => handleRemoveAt(idx)}
                    title="Kaldır"
                    aria-label="Kaldır"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          className="eg-btn eg-btn-yellow"
          style={{ width: '100%', padding: '12px 16px', fontSize: '0.98rem' }}
          disabled={sending || selectedEmojis.length === 0}
          onClick={onSend}
        >
          <Send size={17} />
          {sending
            ? 'Gönderiliyor...'
            : hasSentBefore
              ? 'Emoji Kombinasyonunu Güncelle & Gönder'
              : 'Emojileri Oyunculara Gönder!'}
        </button>
      </div>

      {/* Arama & Favori Düzenleme */}
      <div className="eg-picker-search-row">
        <div style={{ position: 'relative', flex: 1 }}>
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
            style={{ paddingLeft: 34, paddingTop: 8, paddingBottom: 8, fontSize: '0.86rem' }}
            placeholder="Emoji ara (örn: örümcek, ateş, kalp, kedi, uzay...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`eg-btn eg-btn-sm ${favMode ? 'eg-btn-yellow' : 'eg-btn-soft'}`}
          onClick={() => setFavMode((v) => !v)}
          title="Favori emoji ekle/çıkar"
        >
          <Star size={14} fill={favMode ? '#0f2454' : 'none'} />
          {favMode ? 'Favori Seçimi Açık' : 'Favorile'}
        </button>
      </div>

      {/* 12 Kategori + Son Kullanılan + Favoriler Sekmeleri */}
      <div className="eg-picker-tabs">
        <button
          type="button"
          className={`eg-picker-tab ${activeTab === 'recent' && !query ? 'active' : ''}`}
          onClick={() => {
            setQuery('');
            setActiveTab('recent');
          }}
        >
          <Clock size={13} />
          Son
        </button>
        <button
          type="button"
          className={`eg-picker-tab ${activeTab === 'favorites' && !query ? 'active' : ''}`}
          onClick={() => {
            setQuery('');
            setActiveTab('favorites');
          }}
        >
          <Star size={13} />
          Favoriler
        </button>
        {EMOJI_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`eg-picker-tab ${activeTab === cat.id && !query ? 'active' : ''}`}
            onClick={() => {
              setQuery('');
              setActiveTab(cat.id);
            }}
            title={cat.label}
          >
            <span>{cat.icon}</span>
            <span>{cat.label.split(' ')[0]}</span>
          </button>
        ))}
      </div>

      {/* Emoji Izgarası */}
      <div className="eg-picker-grid">
        {visibleEmojis.length === 0 ? (
          <div className="eg-picker-empty">
            {query
              ? 'Bu aramayla eşleşen emoji bulunamadı.'
              : activeTab === 'recent'
                ? 'Henüz son kullanılan emoji yok.'
                : 'Henüz favori emoji eklenmedi.'}
          </div>
        ) : (
          visibleEmojis.map((char, i) => {
            const isFav = favorites.includes(char);
            return (
              <button
                key={`${char}-${i}`}
                type="button"
                className={`eg-emoji-cell ${favMode && isFav ? 'is-fav' : ''}`}
                onClick={() => handleTapEmoji(char)}
              >
                <span>{char}</span>
                {favMode && isFav && <span className="eg-fav-dot">★</span>}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
