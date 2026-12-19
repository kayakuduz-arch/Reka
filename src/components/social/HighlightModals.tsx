import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Check,
  Clock,
  ImagePlus,
  Loader2,
  MapPin,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  MAX_HIGHLIGHTS_PER_USER,
  MAX_STORIES_PER_HIGHLIGHT,
  addStoryToHighlight,
  createHighlight,
  deleteHighlight,
  fetchUserHighlights,
  removeStoryFromHighlight,
  updateHighlight,
} from '../../services/highlightsService';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import { fetchAllOwnStoriesForHighlights } from '../../services/socialService';
import type {
  ProfileSummary,
  StoryElement,
  StoryHighlight,
  StoryHighlightItem,
  StoryItem,
} from '../../types/social';
import {
  buildStoryTextStyle,
  getMediaFilter,
  getStoryAnimationClass,
} from '../../utils/mediaFilters';
import { decodeMusicLabel } from '../../utils/musicCodec';
import { pickSingleImageNative } from '../../utils/nativeMediaPicker';
import { AlertBanner } from '../AlertBanner';
import { MentionText } from './MentionText';

const TURKISH_MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

function formatStoryDateBadge(iso: string): { day: string; month: string; full: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { day: '', month: '', full: '' };
  }
  const day = String(d.getDate());
  const month = TURKISH_MONTHS_SHORT[d.getMonth()] || '';
  const year = d.getFullYear();
  const currentYear = new Date().getFullYear();
  const full = year === currentYear ? `${day} ${month}` : `${day} ${month} ${year}`;
  return { day, month, full };
}

function isLikelyVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?|$|#)/i.test(url || '');
}

/**
 * Instagram tarzı kesikli çember içinde kalp "Öne Çıkar" ikonu.
 */
export function HighlightCircleHeartIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeDasharray="4.2 2.4"
        strokeLinecap="round"
      />
      <path
        d="M12 15.6C12 15.6 8.3 13.3 8.3 10.6C8.3 9.35 9.25 8.5 10.35 8.5C11.08 8.5 11.68 8.9 12 9.48C12.32 8.9 12.92 8.5 13.65 8.5C14.75 8.5 15.7 9.35 15.7 10.6C15.7 13.3 12 15.6 12 15.6Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Öne çıkan dairesel kapak görseli (fotoğraf veya video önizleme destekli).
 */
export function HighlightCoverThumb({
  coverUrl,
  fallbackMediaUrl,
  fallbackMediaType,
  alt,
  className = '',
}: {
  coverUrl?: string;
  fallbackMediaUrl?: string;
  fallbackMediaType?: 'image' | 'video';
  alt: string;
  className?: string;
}) {
  const src = coverUrl || fallbackMediaUrl || '';
  const isVideo =
    Boolean(src) &&
    (isLikelyVideoUrl(src) || (!coverUrl && fallbackMediaType === 'video'));

  if (!src) {
    return (
      <div className={`hl-cover-fallback ${className}`} aria-label={alt}>
        <HighlightCircleHeartIcon size={22} />
      </div>
    );
  }

  if (isVideo) {
    return (
      <video
        src={`${src}#t=0.5`}
        className={`hl-cover-media ${className}`}
        muted
        playsInline
        preload="metadata"
      />
    );
  }

  return <img src={src} alt={alt} className={`hl-cover-media ${className}`} loading="lazy" />;
}

// ============================================================================
// 1) HİKÂYE İÇİNDEN "ÖNE ÇIKANLARA EKLE" HIZLI ALT SAYFASI
// ============================================================================

interface AddToHighlightSheetProps {
  open: boolean;
  userId: string;
  story: StoryItem | null;
  onClose: () => void;
  onChanged?: (message: string) => void;
}

export function AddToHighlightSheet({
  open,
  userId,
  story,
  onClose,
  onChanged,
}: AddToHighlightSheetProps) {
  const [highlights, setHighlights] = useState<StoryHighlight[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'pick' | 'create'>('pick');
  const [title, setTitle] = useState('');
  const [customCoverBlob, setCustomCoverBlob] = useState<File | Blob | null>(null);
  const [customCoverPreview, setCustomCoverPreview] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quickCoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
    };
  }, [customCoverPreview]);

  useEffect(() => {
    if (!open || !userId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setTitle('');
    setCustomCoverBlob(null);
    setCustomCoverPreview(null);

    fetchUserHighlights(userId)
      .then((list) => {
        if (!active) return;
        setHighlights(list);
        setViewMode(list.length === 0 ? 'create' : 'pick');
      })
      .catch(() => {
        if (!active) return;
        setHighlights([]);
        setViewMode('create');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, userId]);

  if (!open || !story) return null;

  const canCreateMore = highlights.length < MAX_HIGHLIGHTS_PER_USER;

  const handleQuickPickCover = async () => {
    setError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (!picked) return;
        if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
        setCustomCoverBlob(picked.blob);
        setCustomCoverPreview(picked.previewUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Kapak fotoğrafı seçilemedi.');
      }
      return;
    }
    quickCoverInputRef.current?.click();
  };

  const handleQuickFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const memBlob = new Blob([buf], { type: file.type || 'image/jpeg' });
      if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
      setCustomCoverBlob(memBlob);
      setCustomCoverPreview(URL.createObjectURL(memBlob));
    } catch {
      setError('Seçilen fotoğraf okunamadı.');
    }
  };

  const handleCreateAndAdd = async () => {
    if (creating) return;
    if (!canCreateMore) {
      setError(`En fazla ${MAX_HIGHLIGHTS_PER_USER} öne çıkan oluşturabilirsin.`);
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await createHighlight({
        userId,
        title: title.trim() || 'Öne Çıkanlar',
        stories: [story],
        coverFile: customCoverBlob,
      });
      setHighlights((prev) => [...prev, created]);
      onChanged?.(`"${created.title}" öne çıkanına eklendi.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Öne çıkan oluşturulamadı.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleExisting = async (hl: StoryHighlight) => {
    if (busyId) return;
    const alreadyIn = hl.items.some((it) => it.story_id === story.id);
    setBusyId(hl.id);
    setError(null);
    try {
      if (alreadyIn) {
        const updated = await removeStoryFromHighlight(userId, hl.id, story.id);
        if (!updated) {
          setHighlights((prev) => prev.filter((x) => x.id !== hl.id));
          onChanged?.(`"${hl.title}" öne çıkanı kaldırıldı.`);
        } else {
          setHighlights((prev) => prev.map((x) => (x.id === hl.id ? updated : x)));
          onChanged?.(`"${hl.title}" öne çıkanından çıkarıldı.`);
        }
      } else {
        const updated = await addStoryToHighlight(userId, hl.id, story);
        setHighlights((prev) => prev.map((x) => (x.id === hl.id ? updated : x)));
        onChanged?.(`"${hl.title}" öne çıkanına eklendi.`);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="story-dark-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Öne çıkanlara ekle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="story-dark-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="story-dark-sheet-handle" />

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '32px 0' }}>
            <Loader2 size={24} className="spin" color="#E6EEF2" />
          </div>
        ) : viewMode === 'create' ? (
          <div className="hl-quick-create">
            <div className="hl-quick-header">
              {highlights.length > 0 && (
                <button
                  type="button"
                  className="hl-quick-header-btn"
                  onClick={() => {
                    setError(null);
                    setViewMode('pick');
                  }}
                  aria-label="Geri"
                >
                  <ArrowLeft size={20} />
                </button>
              )}
              <h3 className="hl-quick-title">Öne çıkanlara ekle</h3>
              <span style={{ width: 32 }} />
            </div>

            {error && (
              <div style={{ width: '100%', paddingInline: 16 }}>
                <AlertBanner variant="error">{error}</AlertBanner>
              </div>
            )}

            <div
              className="hl-quick-preview-ring"
              onClick={() => void handleQuickPickCover()}
              style={{ cursor: 'pointer' }}
            >
              <HighlightCoverThumb
                coverUrl={customCoverPreview || undefined}
                fallbackMediaUrl={story.mediaUrl}
                fallbackMediaType={story.media_type}
                alt="Öne çıkan kapağı"
              />
            </div>

            <button
              type="button"
              className="hl-edit-cover-link"
              onClick={() => void handleQuickPickCover()}
            >
              Kapağı Düzenle
            </button>

            <input
              ref={quickCoverInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => void handleQuickFileChange(e)}
            />

            <input
              type="text"
              className="hl-quick-name-input"
              placeholder="Öne Çıkanlar"
              value={title}
              maxLength={24}
              autoFocus
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCreateAndAdd();
                }
              }}
            />

            <button
              type="button"
              className="hl-quick-submit-btn"
              onClick={() => void handleCreateAndAdd()}
              disabled={creating}
            >
              {creating ? <Loader2 size={18} className="spin" /> : 'Ekle'}
            </button>
          </div>
        ) : (
          <div className="hl-quick-picker">
            <div className="hl-quick-header">
              <span style={{ width: 32 }} />
              <h3 className="hl-quick-title">Öne Çıkanlara Ekle</h3>
              <button
                type="button"
                className="hl-quick-header-btn"
                onClick={() => {
                  if (!canCreateMore) {
                    setError(`En fazla ${MAX_HIGHLIGHTS_PER_USER} öne çıkan oluşturabilirsin.`);
                    return;
                  }
                  setError(null);
                  setTitle('');
                  setViewMode('create');
                }}
                aria-label="Yeni öne çıkan oluştur"
                title={
                  canCreateMore
                    ? 'Yeni öne çıkan'
                    : `Maksimum ${MAX_HIGHLIGHTS_PER_USER} öne çıkan`
                }
                style={{ opacity: canCreateMore ? 1 : 0.4 }}
              >
                <Plus size={24} />
              </button>
            </div>

            {error && (
              <div style={{ paddingInline: 16, marginBottom: 8 }}>
                <AlertBanner variant="error">{error}</AlertBanner>
              </div>
            )}

            <div className="hl-quick-row">
              {highlights.map((hl) => {
                const isSelected = hl.items.some((it) => it.story_id === story.id);
                const isBusy = busyId === hl.id;
                const firstItem = hl.items[0];
                return (
                  <button
                    key={hl.id}
                    type="button"
                    className={`hl-quick-circle-item ${isSelected ? 'hl-quick-circle-item--active' : ''}`}
                    onClick={() => void handleToggleExisting(hl)}
                    disabled={Boolean(busyId)}
                  >
                    <span className="hl-quick-circle-ring">
                      <HighlightCoverThumb
                        coverUrl={hl.cover_url}
                        fallbackMediaUrl={firstItem?.media_url}
                        fallbackMediaType={firstItem?.media_type}
                        alt={hl.title}
                      />
                      {isBusy ? (
                        <span className="hl-quick-circle-badge">
                          <Loader2 size={13} className="spin" />
                        </span>
                      ) : isSelected ? (
                        <span className="hl-quick-circle-badge hl-quick-circle-badge--checked">
                          <Check size={13} strokeWidth={2.8} />
                        </span>
                      ) : null}
                    </span>
                    <span className="hl-quick-circle-label">{hl.title}</span>
                    <span className="hl-quick-circle-count">
                      {hl.items.length}/{MAX_STORIES_PER_HIGHLIGHT}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2) PROFİL "+ YENİ" & ÖNE ÇIKAN DÜZENLEME TAM EKRAN MODALI
// ============================================================================

interface HighlightEditorModalProps {
  open: boolean;
  userId: string;
  mode: 'create' | 'edit';
  editingHighlight?: StoryHighlight | null;
  currentHighlightCount: number;
  onClose: () => void;
  onSaved: (highlight: StoryHighlight | null, message: string) => void;
}

export function HighlightEditorModal({
  open,
  userId,
  mode,
  editingHighlight,
  currentHighlightCount,
  onClose,
  onSaved,
}: HighlightEditorModalProps) {
  const [step, setStep] = useState<'select' | 'details'>(mode === 'edit' ? 'details' : 'select');
  const [allStories, setAllStories] = useState<StoryItem[]>([]);
  const [loadingStories, setLoadingStories] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [selectedCoverUrl, setSelectedCoverUrl] = useState<string>('');
  const [customCoverFile, setCustomCoverFile] = useState<File | Blob | null>(null);
  const [customCoverPreview, setCustomCoverPreview] = useState<string | null>(null);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !userId) return;
    let active = true;

    setStep(mode === 'edit' ? 'details' : 'select');
    setTitle(mode === 'edit' && editingHighlight ? editingHighlight.title : '');
    setSelectedCoverUrl(mode === 'edit' && editingHighlight ? editingHighlight.cover_url : '');
    setCustomCoverFile(null);
    setCustomCoverPreview(null);
    setCoverPickerOpen(false);
    setConfirmDelete(false);
    setError(null);
    setLoadingStories(true);

    fetchAllOwnStoriesForHighlights(userId)
      .then((fetched) => {
        if (!active) return;

        // Mevcut öne çıkandaki ama stories tablosundan silinmiş öğeleri de listede koru
        const byId = new Map<string, StoryItem>();
        for (const s of fetched) {
          byId.set(s.id, s);
        }
        if (mode === 'edit' && editingHighlight) {
          for (const it of editingHighlight.items) {
            if (!byId.has(it.story_id)) {
              byId.set(it.story_id, {
                id: it.story_id,
                author_id: userId,
                storage_path: it.storage_path,
                media_type: it.media_type,
                filter_name: it.filter_name,
                elements: it.elements,
                caption: it.caption,
                music_label: it.music_label,
                audience: 'everyone',
                created_at: it.story_created_at,
                expires_at: it.story_created_at,
                mediaUrl: it.media_url,
                viewedByMe: true,
                viewsCount: 0,
                likesCount: 0,
                likedByMe: false,
                commentsCount: 0,
                recentComments: [],
              });
            }
          }
          setSelectedIds(editingHighlight.items.map((it) => it.story_id));
        } else {
          setSelectedIds([]);
        }

        const merged = Array.from(byId.values()).sort((a, b) =>
          b.created_at.localeCompare(a.created_at)
        );
        setAllStories(merged);
      })
      .catch(() => {
        if (active) setAllStories([]);
      })
      .finally(() => {
        if (active) setLoadingStories(false);
      });

    return () => {
      active = false;
    };
  }, [open, userId, mode, editingHighlight]);

  useEffect(() => {
    return () => {
      if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
    };
  }, [customCoverPreview]);

  const selectedStories = useMemo(() => {
    const map = new Map(allStories.map((s) => [s.id, s]));
    return selectedIds
      .map((id) => map.get(id))
      .filter((s): s is StoryItem => Boolean(s));
  }, [allStories, selectedIds]);

  const activeCoverMediaType =
    customCoverPreview
      ? 'image'
      : selectedCoverUrl
        ? selectedStories.find((s) => s.mediaUrl === selectedCoverUrl)?.media_type || 'image'
        : selectedStories[0]?.media_type || 'image';

  if (!open) return null;

  const toggleStorySelection = (storyId: string) => {
    setError(null);
    setSelectedIds((prev) => {
      if (prev.includes(storyId)) {
        return prev.filter((id) => id !== storyId);
      }
      if (prev.length >= MAX_STORIES_PER_HIGHLIGHT) {
        setError(`Bir öne çıkana en fazla ${MAX_STORIES_PER_HIGHLIGHT} hikâye ekleyebilirsin.`);
        return prev;
      }
      return [...prev, storyId];
    });
  };

  const handlePickCoverFromGallery = async () => {
    setError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (!picked) return;
        if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
        setCustomCoverFile(picked.blob);
        setCustomCoverPreview(picked.previewUrl);
        setCoverPickerOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Galeriden fotoğraf seçilemedi.');
      }
      return;
    }
    coverInputRef.current?.click();
  };

  const handleCoverFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const memBlob = new Blob([buf], { type: file.type || 'image/jpeg' });
      if (customCoverPreview) URL.revokeObjectURL(customCoverPreview);
      setCustomCoverFile(memBlob);
      setCustomCoverPreview(URL.createObjectURL(memBlob));
      setCoverPickerOpen(false);
    } catch {
      setError('Fotoğraf dosyası okunamadı. Lütfen başka bir fotoğraf dene.');
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (mode === 'create' && currentHighlightCount >= MAX_HIGHLIGHTS_PER_USER) {
      setError(`En fazla ${MAX_HIGHLIGHTS_PER_USER} öne çıkan oluşturabilirsin.`);
      return;
    }
    if (selectedStories.length === 0) {
      setError('En az 1 hikâye seçmelisin.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (mode === 'create') {
        const created = await createHighlight({
          userId,
          title: title.trim() || 'Öne Çıkanlar',
          stories: selectedStories,
          coverUrl: customCoverFile ? undefined : selectedCoverUrl || undefined,
          coverFile: customCoverFile,
        });
        onSaved(created, `"${created.title}" öne çıkanı oluşturuldu.`);
        onClose();
      } else if (editingHighlight) {
        const updated = await updateHighlight({
          userId,
          highlightId: editingHighlight.id,
          title: title.trim() || 'Öne Çıkanlar',
          coverUrl: customCoverFile ? undefined : selectedCoverUrl,
          coverFile: customCoverFile,
          stories: selectedStories,
        });
        onSaved(updated, `"${updated.title}" öne çıkanı güncellendi.`);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Öne çıkan kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHighlight = async () => {
    if (!editingHighlight || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteHighlight(userId, editingHighlight.id);
      onSaved(null, `"${editingHighlight.title}" öne çıkanı silindi.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Öne çıkan silinemedi.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="hl-editor-overlay" role="dialog" aria-modal="true" aria-label="Öne çıkan düzenleyici">
      {step === 'select' ? (
        <>
          <header className="hl-editor-topbar">
            <button
              type="button"
              className="hl-editor-icon-btn"
              onClick={() => {
                if (mode === 'edit') {
                  setStep('details');
                } else {
                  onClose();
                }
              }}
              aria-label="Geri"
            >
              <ArrowLeft size={22} />
            </button>
            <div className="hl-editor-topbar-title-wrap">
              <h2 className="hl-editor-topbar-title">Öne çıkanlara ekle</h2>
              <span className="hl-editor-topbar-sub">
                {selectedIds.length}/{MAX_STORIES_PER_HIGHLIGHT} hikâye seçildi
              </span>
            </div>
            <button
              type="button"
              className="hl-editor-next-btn"
              disabled={selectedIds.length === 0}
              onClick={() => {
                setError(null);
                setStep('details');
              }}
            >
              {mode === 'edit' ? 'Tamam' : 'İleri'}
            </button>
          </header>

          {error && (
            <div style={{ padding: '8px 14px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          <div className="hl-editor-grid-scroll">
            {loadingStories ? (
              <div className="hl-editor-center">
                <Loader2 size={26} className="spin" color="#E6EEF2" />
              </div>
            ) : allStories.length === 0 ? (
              <div className="hl-editor-center" style={{ padding: 28, textAlign: 'center' }}>
                <HighlightCircleHeartIcon size={44} />
                <p style={{ margin: '12px 0 4px', fontWeight: 700, color: '#F4F8FA' }}>
                  Henüz hikâyen yok
                </p>
                <p style={{ margin: 0, fontSize: '0.86rem', color: '#9BA8B4' }}>
                  Öne çıkan oluşturmak için önce bir hikâye paylaşmalısın.
                </p>
              </div>
            ) : (
              <div className="hl-select-grid">
                {allStories.map((st) => {
                  const selIdx = selectedIds.indexOf(st.id);
                  const isSelected = selIdx >= 0;
                  const badge = formatStoryDateBadge(st.created_at);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      className={`hl-select-cell ${isSelected ? 'hl-select-cell--selected' : ''}`}
                      onClick={() => toggleStorySelection(st.id)}
                    >
                      {st.media_type === 'video' ? (
                        <video
                          src={`${st.mediaUrl}#t=0.5`}
                          className="hl-select-media"
                          muted
                          playsInline
                          preload="metadata"
                        />
                      ) : (
                        <img
                          src={st.mediaUrl}
                          alt="Hikâye"
                          className="hl-select-media"
                          loading="lazy"
                        />
                      )}

                      {badge.day && (
                        <span className="hl-select-date-pill">
                          <strong>{badge.day}</strong>
                          <span>{badge.month}</span>
                        </span>
                      )}

                      <span
                        className={`hl-select-check ${isSelected ? 'hl-select-check--checked' : ''}`}
                      >
                        {isSelected ? <Check size={14} strokeWidth={3} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <header className="hl-editor-topbar">
            <button
              type="button"
              className="hl-editor-icon-btn"
              onClick={() => {
                if (mode === 'create') {
                  setStep('select');
                } else {
                  onClose();
                }
              }}
              aria-label="Geri"
            >
              <ArrowLeft size={22} />
            </button>
            <h2 className="hl-editor-topbar-title">
              {mode === 'edit' ? 'Öne çıkanı düzenle' : 'Yeni öne çıkan'}
            </h2>
            <button
              type="button"
              className="hl-editor-next-btn"
              disabled={saving || selectedStories.length === 0}
              onClick={() => void handleSave()}
            >
              {saving ? <Loader2 size={18} className="spin" /> : 'Bitti'}
            </button>
          </header>

          {error && (
            <div style={{ padding: '8px 14px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          <div className="hl-details-body">
            <div className="hl-details-cover-ring" onClick={() => setCoverPickerOpen(true)}>
              <HighlightCoverThumb
                coverUrl={customCoverPreview || selectedCoverUrl}
                fallbackMediaUrl={selectedStories[0]?.mediaUrl}
                fallbackMediaType={activeCoverMediaType}
                alt="Öne çıkan kapağı"
              />
            </div>

            <button
              type="button"
              className="hl-edit-cover-link"
              onClick={() => setCoverPickerOpen((v) => !v)}
            >
              Kapağı Düzenle
            </button>

            <input
              type="text"
              className="hl-details-title-input"
              placeholder="Öne Çıkanlar"
              value={title}
              maxLength={24}
              onChange={(e) => setTitle(e.target.value)}
            />

            <p className="hl-details-meta">
              {selectedStories.length} / {MAX_STORIES_PER_HIGHLIGHT} hikâye seçili
            </p>

            {coverPickerOpen && (
              <div className="hl-cover-picker-card">
                <div className="hl-cover-picker-head">
                  <span>Kapak fotoğrafı seç</span>
                  <button
                    type="button"
                    className="hl-cover-upload-btn"
                    onClick={() => void handlePickCoverFromGallery()}
                  >
                    <ImagePlus size={16} />
                    Galeriden seç
                  </button>
                </div>

                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleCoverFileSelected(e)}
                />

                <div className="hl-cover-story-strip">
                  {selectedStories.map((st) => {
                    const isCurrent =
                      !customCoverPreview &&
                      (selectedCoverUrl ? selectedCoverUrl === st.mediaUrl : selectedStories[0]?.id === st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        className={`hl-cover-story-opt ${isCurrent ? 'hl-cover-story-opt--active' : ''}`}
                        onClick={() => {
                          setCustomCoverFile(null);
                          if (customCoverPreview) {
                            URL.revokeObjectURL(customCoverPreview);
                            setCustomCoverPreview(null);
                          }
                          setSelectedCoverUrl(st.mediaUrl);
                        }}
                      >
                        <HighlightCoverThumb
                          fallbackMediaUrl={st.mediaUrl}
                          fallbackMediaType={st.media_type}
                          alt="Kapak seçeneği"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'edit' && (
              <div className="hl-edit-extra-actions">
                <button
                  type="button"
                  className="hl-edit-secondary-btn"
                  onClick={() => setStep('select')}
                >
                  <Plus size={17} />
                  Hikâyeleri düzenle ({selectedStories.length}/{MAX_STORIES_PER_HIGHLIGHT})
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    className="hl-edit-danger-btn"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={17} />
                    Öne çıkanı sil
                  </button>
                ) : (
                  <div className="hl-delete-confirm-row">
                    <span>Bu öne çıkanı silmek istiyor musun?</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="hl-edit-secondary-btn"
                        style={{ flex: 1 }}
                        onClick={() => setConfirmDelete(false)}
                        disabled={deleting}
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        className="hl-edit-danger-btn"
                        style={{ flex: 1 }}
                        onClick={() => void handleDeleteHighlight()}
                        disabled={deleting}
                      >
                        {deleting ? <Loader2 size={16} className="spin" /> : 'Evet, sil'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 3) TAM EKRAN ÖNE ÇIKAN İZLEYİCİ (HIGHLIGHT VIEWER)
// ============================================================================

interface HighlightViewerModalProps {
  highlights: StoryHighlight[];
  initialIndex: number;
  owner: ProfileSummary;
  isOwnProfile: boolean;
  userId: string;
  onClose: () => void;
  onEditHighlight?: (hl: StoryHighlight) => void;
  onHighlightsChanged?: () => void;
}

const HIGHLIGHT_IMAGE_MS = 5000;

export function HighlightViewerModal({
  highlights,
  initialIndex,
  owner,
  isOwnProfile,
  userId,
  onClose,
  onEditHighlight,
  onHighlightsChanged,
}: HighlightViewerModalProps) {
  const audioId = useId();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [localHighlights, setLocalHighlights] = useState<StoryHighlight[]>(highlights);
  const [hlIndex, setHlIndex] = useState(Math.max(0, Math.min(initialIndex, highlights.length - 1)));
  const [itemIndex, setItemIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setLocalHighlights(highlights);
  }, [highlights]);

  const currentHighlight = localHighlights[hlIndex];
  const currentItem: StoryHighlightItem | undefined = currentHighlight?.items[itemIndex];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2400);
  }, []);

  const goNext = useCallback(() => {
    if (!currentHighlight) {
      onClose();
      return;
    }
    if (itemIndex + 1 < currentHighlight.items.length) {
      setItemIndex((i) => i + 1);
      setProgress(0);
      return;
    }
    if (hlIndex + 1 < localHighlights.length) {
      setHlIndex((g) => g + 1);
      setItemIndex(0);
      setProgress(0);
      return;
    }
    onClose();
  }, [currentHighlight, hlIndex, itemIndex, localHighlights.length, onClose]);

  const goPrev = useCallback(() => {
    if (itemIndex > 0) {
      setItemIndex((i) => i - 1);
      setProgress(0);
      return;
    }
    if (hlIndex > 0) {
      const prevHl = localHighlights[hlIndex - 1];
      setHlIndex((g) => g - 1);
      setItemIndex(Math.max(0, (prevHl?.items.length || 1) - 1));
      setProgress(0);
    }
  }, [hlIndex, itemIndex, localHighlights]);

  // Görsel ilerleme zamanlayıcısı
  useEffect(() => {
    if (!currentItem || paused || currentItem.media_type === 'video') return;
    const stepMs = 50;
    const increment = (stepMs / HIGHLIGHT_IMAGE_MS) * 100;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          goNext();
          return 0;
        }
        return prev + increment;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [currentItem, paused, goNext]);

  // Video duraklatma senkronizasyonu
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted;
    if (paused) {
      vid.pause();
    } else {
      vid.play().catch(() => {});
    }
  }, [paused, muted, currentItem?.id]);

  // Müzik oynatma
  const decodedMusic = useMemo(
    () => decodeMusicLabel(currentItem?.music_label || ''),
    [currentItem?.music_label]
  );

  useEffect(() => {
    const unregister = registerAudioPlayer(audioId, () => {
      audioRef.current?.pause();
    });
    return () => {
      unregister();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [audioId]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    const previewUrl = decodedMusic.track?.previewUrl;
    if (!previewUrl) return;
    const audio = new Audio(previewUrl);
    audio.loop = true;
    audio.muted = muted;
    audioRef.current = audio;
    if (!paused) {
      notifyAudioStarted(audioId);
      audio.play().catch(() => {});
    }
    return () => {
      audio.pause();
    };
  }, [audioId, decodedMusic.track?.previewUrl, currentItem?.id]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.muted = muted;
    if (paused) {
      a.pause();
    } else {
      notifyAudioStarted(audioId);
      a.play().catch(() => {});
    }
  }, [audioId, muted, paused]);

  if (!currentHighlight || !currentItem) return null;

  const filterDef = getMediaFilter(currentItem.filter_name);
  const dateInfo = formatStoryDateBadge(currentItem.story_created_at);
  const visibleElements = (currentItem.elements || []).filter((el) => el.type !== 'meta');

  const handleRemoveCurrentFromHighlight = async () => {
    if (removing) return;
    setRemoving(true);
    setPaused(true);
    try {
      const updated = await removeStoryFromHighlight(
        userId,
        currentHighlight.id,
        currentItem.story_id
      );
      onHighlightsChanged?.();
      if (!updated) {
        const nextList = localHighlights.filter((h) => h.id !== currentHighlight.id);
        if (nextList.length === 0) {
          onClose();
          return;
        }
        setLocalHighlights(nextList);
        setHlIndex((prev) => Math.min(prev, nextList.length - 1));
        setItemIndex(0);
        setProgress(0);
        showToast('Öne çıkan kaldırıldı.');
      } else {
        setLocalHighlights((prev) =>
          prev.map((h) => (h.id === updated.id ? updated : h))
        );
        setItemIndex((prev) => Math.min(prev, updated.items.length - 1));
        setProgress(0);
        showToast('Hikâye öne çıkandan çıkarıldı.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setRemoving(false);
      setPaused(false);
    }
  };

  return (
    <div
      className="fullscreen-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={currentHighlight.title}
    >
      <div className="story-viewer-frame">
        {/* Medya */}
        {currentItem.media_type === 'video' ? (
          <video
            ref={videoRef}
            key={currentItem.id}
            src={currentItem.media_url}
            className="story-viewer-media"
            style={{ filter: filterDef.cssFilter }}
            playsInline
            autoPlay
            muted={muted}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration && Number.isFinite(v.duration)) {
                setProgress(Math.min(100, (v.currentTime / v.duration) * 100));
              }
            }}
            onEnded={goNext}
          />
        ) : (
          <img
            key={currentItem.id}
            src={currentItem.media_url}
            alt={currentHighlight.title}
            className="story-viewer-media"
            style={{ filter: filterDef.cssFilter }}
          />
        )}

        {filterDef.overlayTint && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: filterDef.overlayTint,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Üst ve alt karartma */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 120,
            background: 'linear-gradient(180deg, rgba(16, 22, 28, 0.72) 0%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 13,
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 170,
            background: 'linear-gradient(0deg, rgba(14, 19, 24, 0.86) 0%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 13,
          }}
        />

        {/* İlerleme çubukları */}
        <div className="story-progress-row">
          {currentHighlight.items.map((it, idx) => (
            <div key={it.id} className="story-progress-track">
              <div
                className="story-progress-fill"
                style={{
                  width:
                    idx < itemIndex
                      ? '100%'
                      : idx === itemIndex
                        ? `${Math.min(100, progress)}%`
                        : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Üst bilgi çubuğu */}
        <div className="story-viewer-header">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: '#F4F8FA',
              minWidth: 0,
            }}
          >
            <span className="hl-viewer-avatar-ring">
              <HighlightCoverThumb
                coverUrl={currentHighlight.cover_url}
                fallbackMediaUrl={currentHighlight.items[0]?.media_url}
                fallbackMediaType={currentHighlight.items[0]?.media_type}
                alt={currentHighlight.title}
              />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {currentHighlight.title}
                </span>
                {dateInfo.full && (
                  <span style={{ fontSize: '0.75rem', opacity: 0.78 }}>{dateInfo.full}</span>
                )}
              </div>
              {decodedMusic.displayText ? (
                <button
                  type="button"
                  className="reka-story-music-pill-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (decodedMusic.track?.previewUrl) {
                      setMuted((m) => !m);
                    }
                  }}
                >
                  {decodedMusic.track?.previewUrl ? (
                    muted ? <VolumeX size={12} /> : <Volume2 size={12} />
                  ) : (
                    <Music2 size={11} />
                  )}
                  <span>{decodedMusic.displayText}</span>
                </button>
              ) : (
                <div style={{ fontSize: '0.74rem', opacity: 0.78 }}>@{owner.username}</div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {(currentItem.media_type === 'video' || Boolean(decodedMusic.track?.previewUrl)) && (
              <button
                type="button"
                className="icon-action-btn"
                style={{ color: '#F4F8FA' }}
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            )}
            <button
              type="button"
              className="icon-action-btn"
              style={{ color: '#F4F8FA' }}
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Devam ettir' : 'Duraklat'}
            >
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            <button
              type="button"
              className="icon-action-btn"
              style={{ color: '#F4F8FA' }}
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        {/* Hikâye üst katmanları */}
        {visibleElements.map((el: StoryElement) => (
          <div
            key={el.id}
            className={`story-element-chip ${
              el.type === 'text' ? getStoryAnimationClass(el.textAnimation) : ''
            }`}
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              ...(el.type === 'text' ? buildStoryTextStyle(el) : {}),
            }}
          >
            {el.type === 'location' ? (
              <span className="story-sticker-pill">
                <MapPin size={13} />
                {el.text}
              </span>
            ) : el.type === 'time' ? (
              <span className="story-sticker-pill">
                <Clock size={13} />
                {el.text}
              </span>
            ) : el.type === 'music' ? (
              <span className="story-sticker-pill story-sticker-pill--music">
                <Music2 size={13} />
                {el.text}
              </span>
            ) : (
              el.text
            )}
          </div>
        ))}

        {/* Dokunmatik geçiş bölgeleri */}
        <div className="story-tap-zones">
          <div onClick={goPrev} aria-label="Önceki" />
          <div onClick={goNext} aria-label="Sonraki" />
        </div>

        {/* Toast */}
        {toast && <div className="story-viewer-toast">{toast}</div>}

        {/* Alt kısım: açıklama + sahipse düzenle/çıkar çubuğu */}
        <div className="story-viewer-footer">
          {currentItem.caption && (
            <div className="story-viewer-caption-pill">
              <MentionText
                text={currentItem.caption}
                onBeforeNavigate={onClose}
                mentionColor="#D9F1F7"
              />
            </div>
          )}

          {isOwnProfile && (
            <div className="hl-viewer-own-bar">
              <button
                type="button"
                className="story-own-action-item"
                onClick={() => {
                  setPaused(true);
                  onEditHighlight?.(currentHighlight);
                }}
              >
                <span className="story-own-action-icon">
                  <Pencil size={20} />
                </span>
                <span className="story-own-action-label">Öne çıkanı düzenle</span>
              </button>

              <button
                type="button"
                className="story-own-action-item"
                onClick={() => void handleRemoveCurrentFromHighlight()}
                disabled={removing}
              >
                <span className="story-own-action-icon">
                  {removing ? <Loader2 size={20} className="spin" /> : <Trash2 size={20} />}
                </span>
                <span className="story-own-action-label">Öne çıkanlardan çıkar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
