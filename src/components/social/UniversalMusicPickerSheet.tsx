import {
  Bookmark,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { searchMusicCatalog } from '../../services/messagingAdapters';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import type { ChatThemeId, NoteMusicTrack } from '../../types/messaging';
import {
  formatTrackDuration,
  getSavedMusicTracks,
  toggleSavedMusicTrack,
} from '../../utils/musicCodec';

type MusicCategoryId = 'for_you' | 'trending' | 'saved' | 'turkce_pop' | 'rap' | 'chill';

const MUSIC_CATEGORIES: Array<{
  id: MusicCategoryId;
  label: string;
  seedQuery: string;
}> = [
  { id: 'for_you', label: 'Sizin İçin', seedQuery: 'türkçe pop hit' },
  { id: 'trending', label: 'Gündemde', seedQuery: 'semicenk uzi mabel matiz' },
  { id: 'saved', label: 'Kaydedilenler', seedQuery: '' },
  { id: 'turkce_pop', label: 'Türkçe Pop', seedQuery: 'sezen aksu tarkan hadise' },
  { id: 'rap', label: 'Rap', seedQuery: 'lvbel c5 uzi motive ezhel' },
  { id: 'chill', label: 'Sakin', seedQuery: 'duman mor ve ötesi teoman' },
];

interface UniversalMusicPickerSheetProps {
  open: boolean;
  onClose: () => void;
  onSelectTrack: (track: NoteMusicTrack) => void;
  selectedTrack?: NoteMusicTrack | null;
  onRemoveTrack?: () => void;
  title?: string;
  chatThemeId?: ChatThemeId;
}

export function UniversalMusicPickerSheet({
  open,
  onClose,
  onSelectTrack,
  selectedTrack,
  onRemoveTrack,
  chatThemeId,
}: UniversalMusicPickerSheetProps) {
  const { user } = useAuth();
  const playerId = useId();

  const [category, setCategory] = useState<MusicCategoryId>('for_you');
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<NoteMusicTrack[]>([]);
  const [savedTracks, setSavedTracks] = useState<NoteMusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  };

  useEffect(() => {
    return registerAudioPlayer(playerId, () => {
      audioRef.current?.pause();
      setPlayingId(null);
    });
  }, [playerId]);

  useEffect(() => {
    if (!open) {
      stopAudio();
      return;
    }
    setSavedTracks(getSavedMusicTracks(user?.id));
  }, [open, user?.id]);

  useEffect(() => {
    if (!open) return;

    const trimmed = query.trim();
    if (!trimmed && category === 'saved') {
      setTracks(getSavedMusicTracks(user?.id));
      setError(null);
      setLoading(false);
      return;
    }

    const activeTerm =
      trimmed.length >= 2
        ? trimmed
        : MUSIC_CATEGORIES.find((c) => c.id === category)?.seedQuery || 'türkçe pop';

    let cancelled = false;
    const delay = trimmed.length >= 2 ? 280 : 0;

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      void searchMusicCatalog(activeTerm)
        .then((res) => {
          if (cancelled) return;
          setTracks(res.tracks);
          if (res.error) setError(res.error);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, category, query, user?.id]);

  if (!open) return null;

  const togglePlayPreview = (track: NoteMusicTrack) => {
    if (!track.previewUrl) return;
    if (playingId === track.id) {
      stopAudio();
      return;
    }
    notifyAudioStarted(playerId);
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingId(null);
    }
    audioRef.current.src = track.previewUrl;
    void audioRef.current
      .play()
      .then(() => setPlayingId(track.id))
      .catch(() => setPlayingId(null));
  };

  const handleToggleSave = (track: NoteMusicTrack) => {
    const next = toggleSavedMusicTrack(user?.id, track);
    setSavedTracks(next);
    if (category === 'saved' && !query.trim()) {
      setTracks(next);
    }
  };

  const handleChoose = (track: NoteMusicTrack) => {
    stopAudio();
    onSelectTrack(track);
    onClose();
  };

  const savedIdSet = new Set(savedTracks.map((t) => t.id));
  const hasTheme = Boolean(chatThemeId);
  const sheetSurface = hasTheme ? getChatThemeSurface(chatThemeId) : null;
  const sheetThemeVars = hasTheme ? getChatThemeSurfaceCssVars(chatThemeId) : undefined;

  return (
    <div
      className="reka-music-picker-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Müzik seç"
      onClick={onClose}
    >
      <div
        className={`reka-music-picker-sheet ${
          hasTheme
            ? `reka-music-picker-sheet--themed ${
                sheetSurface?.isDark
                  ? 'reka-music-picker-sheet--dark'
                  : 'reka-music-picker-sheet--light'
              }`
            : ''
        }`}
        style={sheetThemeVars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-sheet-handle" />

        {/* Üst arama çubuğu */}
        <div className="reka-music-picker-top">
          <div className="reka-tray-search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ara..."
            />
            {query && (
              <button
                type="button"
                className="reka-clear-input-btn"
                onClick={() => setQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={20} />
          </button>
        </div>

        {/* Seçili şarkıyı kaldırma şeridi */}
        {selectedTrack && onRemoveTrack && (
          <div className="reka-music-current-bar">
            <div className="reka-music-current-info">
              <Music2 size={15} />
              <span>
                <strong>{selectedTrack.title}</strong> · {selectedTrack.artist}
              </span>
            </div>
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--danger"
              onClick={() => {
                stopAudio();
                onRemoveTrack();
                onClose();
              }}
            >
              Kaldır
            </button>
          </div>
        )}

        {/* Kategori hapları (Referans Görsel 1) */}
        <div className="reka-music-cats" role="tablist">
          {MUSIC_CATEGORIES.map((cat) => {
            const active = category === cat.id && !query.trim();
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`reka-music-cat-pill ${active ? 'reka-music-cat-pill--active' : ''}`}
                onClick={() => {
                  setQuery('');
                  setCategory(cat.id);
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {error && <div className="reka-inline-banner">{error}</div>}

        {/* Şarkı listesi (Kapak + Başlık + Sanatçı • Süre + Kaydet ikonu) */}
        <div className="reka-music-picker-list">
          {loading ? (
            <div className="reka-music-picker-empty">
              <Loader2 size={22} className="spin" />
              <span>Şarkılar yükleniyor...</span>
            </div>
          ) : tracks.length === 0 ? (
            <div className="reka-music-picker-empty">
              <Music2 size={24} />
              <span>
                {category === 'saved' && !query.trim()
                  ? 'Henüz kaydettiğin bir şarkı yok. Sağdaki yer imi simgesiyle şarkı kaydedebilirsin.'
                  : 'Aramanla eşleşen şarkı bulunamadı.'}
              </span>
            </div>
          ) : (
            tracks.map((tr) => {
              const isPlaying = playingId === tr.id;
              const isSaved = savedIdSet.has(tr.id);
              const isSelected = selectedTrack?.id === tr.id;
              return (
                <div
                  key={tr.id}
                  className={`reka-music-picker-row ${
                    isSelected ? 'reka-music-picker-row--selected' : ''
                  }`}
                >
                  {/* Kapak fotoğrafı + tek dokunuşla 30 sn oynat/duraklat */}
                  <button
                    type="button"
                    className="reka-music-cover-btn"
                    onClick={() => togglePlayPreview(tr)}
                    aria-label={
                      tr.previewUrl
                        ? isPlaying
                          ? 'Ön izlemeyi duraklat'
                          : 'Şarkıyı dinle'
                        : 'Ön izleme yok'
                    }
                  >
                    {tr.coverUrl ? (
                      <img src={tr.coverUrl} alt={tr.title} />
                    ) : (
                      <span className="reka-music-cover-placeholder">
                        <Music2 size={20} />
                      </span>
                    )}
                    {tr.previewUrl && (
                      <span
                        className={`reka-music-play-badge ${
                          isPlaying ? 'reka-music-play-badge--playing' : ''
                        }`}
                      >
                        {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                      </span>
                    )}
                  </button>

                  {/* Şarkı adı + ↗ Sanatçı • Süre (dokununca seç) */}
                  <button
                    type="button"
                    className="reka-music-row-select"
                    onClick={() => handleChoose(tr)}
                  >
                    <strong className="reka-music-row-title">{tr.title}</strong>
                    <span className="reka-music-row-sub">
                      <TrendingUp size={12} aria-hidden="true" />
                      <span>
                        {tr.artist} • {formatTrackDuration(tr.durationMs)}
                      </span>
                    </span>
                  </button>

                  {/* Kaydet (yer imi) */}
                  <button
                    type="button"
                    className={`reka-music-bookmark-btn ${
                      isSaved ? 'reka-music-bookmark-btn--saved' : ''
                    }`}
                    onClick={() => handleToggleSave(tr)}
                    aria-label={isSaved ? 'Kayıtlardan çıkar' : 'Şarkıyı kaydet'}
                  >
                    <Bookmark size={20} fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
