import { Capacitor } from '@capacitor/core';
import {
  Eraser,
  FolderPlus,
  ImagePlus,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Scissors,
  Search,
  Send,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  getGifProviderStatus,
  searchGifsAdapter,
  searchMusicCatalog,
  type GifSearchItem,
  type OfflineStickerDef,
} from '../../services/messagingAdapters';
import {
  deleteCustomSticker,
  fetchCustomStickers,
  saveCustomSticker,
} from '../../services/messagingService';
import {
  getFavoriteEmojis,
  getRecentEmojis,
  pushRecentEmoji,
  toggleFavoriteEmoji,
} from '../../services/offlineChatQueue';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import {
  ALL_BUILT_IN_STICKERS,
  BUILT_IN_STICKER_PACKS,
  decodeStickerPackLabel,
  DEFAULT_CUSTOM_PACK,
  EMOJI_CATEGORIES,
  encodeStickerPackLabel,
  getSavedCustomStickerPacks,
  saveCustomStickerPackName,
} from '../../services/stickerCatalog';
import type { CustomStickerItem, NoteMusicTrack } from '../../types/messaging';
import { pickSingleImageNative } from '../../utils/nativeMediaPicker';

type TrayTab = 'emoji' | 'sticker' | 'gif' | 'cutout' | 'music';
type CutoutMask = 'circle' | 'rounded' | 'oval' | 'full';
type DrawStroke = {
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
};

const STUDIO_COLORS = [
  '#FFFFFF',
  '#26343E',
  '#5F6D78',
  '#4E8096',
  '#D9F1F7',
  '#E05252',
  '#F59E0B',
  '#2E9E68',
];

const STUDIO_BG_COLORS = [
  'transparent',
  '#D9F1F7',
  '#C7E3EA',
  '#FFFFFF',
  '#26343E',
];

interface RichTraySheetProps {
  open: boolean;
  userId: string;
  initialTab?: TrayTab;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  onSendOfflineSticker: (sticker: OfflineStickerDef) => Promise<void>;
  onSendCustomCutout: (cutout: CustomStickerItem) => Promise<void>;
  onSendGif: (gif: GifSearchItem) => Promise<void>;
  onSendMusic: (track: NoteMusicTrack) => Promise<void>;
  onOpenUniversalMusicPicker?: () => void;
}

export function RichTraySheet({
  open,
  userId,
  initialTab = 'sticker',
  onClose,
  onSelectEmoji,
  onSendOfflineSticker,
  onSendCustomCutout,
  onSendGif,
  onSendMusic,
  onOpenUniversalMusicPicker,
}: RichTraySheetProps) {
  const audioPlayerId = useId();
  const [tab, setTab] = useState<TrayTab>(initialTab);
  const [query, setQuery] = useState('');

  // Emoji durumu
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [favEmojis, setFavEmojis] = useState<string[]>([]);
  const [activeEmojiCatId, setActiveEmojiCatId] = useState<string>(EMOJI_CATEGORIES[0].id);

  // GIF durumu
  const [gifs, setGifs] = useState<GifSearchItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);

  // Sticker klasörleri (Kişisel klasörler + 10 yerleşik 250'lik paket)
  const [cutouts, setCutouts] = useState<CustomStickerItem[]>([]);
  const [customPacks, setCustomPacks] = useState<string[]>([DEFAULT_CUSTOM_PACK]);
  const [activeStickerFolder, setActiveStickerFolder] = useState<string>(
    `builtin:${BUILT_IN_STICKER_PACKS[0].id}`
  );
  const [newFolderInputOpen, setNewFolderInputOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Sticker Stüdyosu (Fotoğraf + Yazı + Çizim + Şekil + Klasör)
  const [cutoutImgUrl, setCutoutImgUrl] = useState<string | null>(null);
  const [studioBg, setStudioBg] = useState<string>('transparent');
  const [cutoutMask, setCutoutMask] = useState<CutoutMask>('rounded');
  const [cutoutLabel, setCutoutLabel] = useState('');
  const [targetPackName, setTargetPackName] = useState<string>(DEFAULT_CUSTOM_PACK);
  const [overlayText, setOverlayText] = useState('');
  const [overlayTextColor, setOverlayTextColor] = useState('#FFFFFF');
  const [overlayTextPos, setOverlayTextPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [drawMode, setDrawMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#FFFFFF');
  const [brushSize, setBrushSize] = useState(6);
  const [strokes, setStrokes] = useState<DrawStroke[]>([]);
  const [cutoutSaving, setCutoutSaving] = useState(false);
  const [cutoutError, setCutoutError] = useState<string | null>(null);

  const cutoutFileRef = useRef<HTMLInputElement | null>(null);
  const studioCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedStudioImgRef = useRef<HTMLImageElement | null>(null);
  const drawingActiveRef = useRef(false);

  // Müzik durumu
  const [tracks, setTracks] = useState<NoteMusicTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

  const gifStatus = getGifProviderStatus();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) {
      musicAudioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    setRecentEmojis(getRecentEmojis(userId));
    setFavEmojis(getFavoriteEmojis(userId));
    const savedLocalPacks = getSavedCustomStickerPacks(userId);
    setCustomPacks(savedLocalPacks);
    void fetchCustomStickers(userId)
      .then((list) => {
        setCutouts(list);
        const fromDb = list.map((c) => decodeStickerPackLabel(c.label).packName);
        const merged = Array.from(new Set([...savedLocalPacks, ...fromDb]));
        setCustomPacks(merged);
      })
      .catch(() => {});
  }, [open, userId]);

  useEffect(() => {
    const stopTrayMusic = () => {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current.currentTime = 0;
        musicAudioRef.current.src = '';
      }
      setPlayingTrackId(null);
    };
    const unregister = registerAudioPlayer(audioPlayerId, stopTrayMusic);
    return () => {
      unregister();
      stopTrayMusic();
    };
  }, [audioPlayerId]);

  useEffect(() => {
    if (!open && musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.currentTime = 0;
      setPlayingTrackId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'gif') {
      if (!gifStatus.configured) {
        setGifs([]);
        setGifError(gifStatus.missingHint);
        return;
      }
      const t = window.setTimeout(() => {
        setGifLoading(true);
        setGifError(null);
        void searchGifsAdapter(query)
          .then((res) => {
            setGifs(res.items);
            if (res.error) setGifError(res.error);
          })
          .finally(() => setGifLoading(false));
      }, 260);
      return () => clearTimeout(t);
    }

    if (tab === 'music' && query.trim().length >= 2) {
      const t = window.setTimeout(() => {
        setMusicLoading(true);
        setMusicError(null);
        void searchMusicCatalog(query)
          .then((res) => {
            setTracks(res.tracks);
            if (res.error) setMusicError(res.error);
          })
          .finally(() => setMusicLoading(false));
      }, 320);
      return () => clearTimeout(t);
    }
  }, [open, tab, query, gifStatus.configured, gifStatus.missingHint]);

  // Sticker Stüdyosu canlı tuval çizimi
  const renderStudioToCanvas = (
    canvas: HTMLCanvasElement,
    size: number,
    img: HTMLImageElement | null
  ) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);

    const drawClipPath = () => {
      ctx.beginPath();
      if (cutoutMask === 'circle') {
        ctx.arc(size / 2, size / 2, size / 2 - size * 0.025, 0, Math.PI * 2);
      } else if (cutoutMask === 'oval') {
        ctx.ellipse(size / 2, size / 2, size * 0.42, size * 0.48, 0, 0, Math.PI * 2);
      } else if (cutoutMask === 'rounded') {
        const r = size * 0.16;
        const pad = size * 0.03;
        const w = size - pad * 2;
        const h = size - pad * 2;
        ctx.moveTo(pad + r, pad);
        ctx.arcTo(pad + w, pad, pad + w, pad + h, r);
        ctx.arcTo(pad + w, pad + h, pad, pad + h, r);
        ctx.arcTo(pad, pad + h, pad, pad, r);
        ctx.arcTo(pad, pad, pad + w, pad, r);
      } else {
        ctx.rect(0, 0, size, size);
      }
      ctx.closePath();
    };

    ctx.save();
    drawClipPath();
    ctx.clip();

    if (studioBg !== 'transparent') {
      ctx.fillStyle = studioBg;
      ctx.fillRect(0, 0, size, size);
    }

    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - minSide) / 2;
      const sy = (img.naturalHeight - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    }

    // Serbest çizimler (normalize 0..1 koordinatlardan hedef boyuta ölçeklenir)
    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = (stroke.size / 240) * size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * size, stroke.points[0].y * size);
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i].x * size, stroke.points[i].y * size);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Üstüne eklenen yazı
    const cleanText = overlayText.trim();
    if (cleanText) {
      const fontPx = Math.round(size * 0.115);
      ctx.save();
      ctx.font = `800 ${fontPx}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ty =
        overlayTextPos === 'top'
          ? size * 0.18
          : overlayTextPos === 'center'
            ? size * 0.5
            : size * 0.82;
      ctx.lineWidth = Math.max(4, Math.round(size * 0.022));
      ctx.strokeStyle = overlayTextColor === '#26343E' ? '#FFFFFF' : 'rgba(26, 38, 46, 0.88)';
      ctx.strokeText(cleanText, size / 2, ty, size * 0.86);
      ctx.fillStyle = overlayTextColor;
      ctx.fillText(cleanText, size / 2, ty, size * 0.86);
      ctx.restore();
    }

    ctx.restore();

    // Sticker kenar çerçevesi
    if (cutoutMask !== 'full') {
      ctx.save();
      drawClipPath();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(4, Math.round(size * 0.02));
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    if (!cutoutImgUrl) {
      loadedStudioImgRef.current = null;
      if (studioCanvasRef.current) {
        renderStudioToCanvas(studioCanvasRef.current, 240, null);
      }
      return;
    }
    const img = new Image();
    img.onload = () => {
      loadedStudioImgRef.current = img;
      if (studioCanvasRef.current) {
        renderStudioToCanvas(studioCanvasRef.current, 240, img);
      }
    };
    img.src = cutoutImgUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutoutImgUrl]);

  useEffect(() => {
    if (tab !== 'cutout' || !studioCanvasRef.current) return;
    renderStudioToCanvas(studioCanvasRef.current, 240, loadedStudioImgRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, studioBg, cutoutMask, overlayText, overlayTextColor, overlayTextPos, strokes]);

  const cutoutsByPack = useMemo(() => {
    const map = new Map<string, Array<CustomStickerItem & { displayLabel: string }>>();
    for (const p of customPacks) map.set(p, []);
    for (const c of cutouts) {
      const dec = decodeStickerPackLabel(c.label);
      const list = map.get(dec.packName) || [];
      list.push({ ...c, displayLabel: dec.label });
      map.set(dec.packName, list);
    }
    return map;
  }, [cutouts, customPacks]);

  if (!open) return null;

  const handlePickEmoji = (emoji: string) => {
    setRecentEmojis(pushRecentEmoji(userId, emoji));
    onSelectEmoji(emoji);
  };

  const handlePickStudioPhoto = async () => {
    setCutoutError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (picked) {
          if (cutoutImgUrl) URL.revokeObjectURL(cutoutImgUrl);
          setCutoutImgUrl(picked.previewUrl);
        }
      } catch (err) {
        setCutoutError(err instanceof Error ? err.message : 'Fotoğraf seçilemedi.');
      }
      return;
    }
    cutoutFileRef.current?.click();
  };

  const handleCutoutFile = (file: File | undefined) => {
    if (!file) return;
    if (cutoutImgUrl) URL.revokeObjectURL(cutoutImgUrl);
    setCutoutImgUrl(URL.createObjectURL(file));
    setCutoutError(null);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleStudioPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingActiveRef.current = true;
    const pt = getCanvasPoint(e);
    setStrokes((prev) => [...prev, { color: brushColor, size: brushSize, points: [pt] }]);
  };

  const handleStudioPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode || !drawingActiveRef.current) return;
    const pt = getCanvasPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const copy = prev.slice();
      const last = copy[copy.length - 1];
      copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
      return copy;
    });
  };

  const handleStudioPointerUp = () => {
    drawingActiveRef.current = false;
  };

  const handleCreateNewFolder = () => {
    const clean = newFolderName.trim().slice(0, 28);
    if (!clean) return;
    const next = saveCustomStickerPackName(userId, clean);
    setCustomPacks(next);
    setTargetPackName(clean);
    setActiveStickerFolder(`custom:${clean}`);
    setNewFolderName('');
    setNewFolderInputOpen(false);
  };

  const handleSaveCutout = async (alsoSend: boolean) => {
    const hasContent =
      Boolean(cutoutImgUrl) ||
      strokes.length > 0 ||
      overlayText.trim().length > 0 ||
      studioBg !== 'transparent';
    if (!hasContent || cutoutSaving) {
      setCutoutError('Önce bir fotoğraf seç, yazı ekle veya tuvalde çizim yap.');
      return;
    }

    setCutoutSaving(true);
    setCutoutError(null);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = 512;
      exportCanvas.height = 512;
      renderStudioToCanvas(exportCanvas, 512, loadedStudioImgRef.current);

      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('PNG oluşturulamadı.'))),
          'image/png'
        );
      });

      const encodedLabel = encodeStickerPackLabel(
        targetPackName,
        cutoutLabel.trim() || overlayText.trim() || 'Sticker'
      );
      const saved = await saveCustomSticker(userId, blob, encodedLabel);
      setCustomPacks(saveCustomStickerPackName(userId, targetPackName));
      setCutouts((prev) => [saved, ...prev]);

      if (cutoutImgUrl) URL.revokeObjectURL(cutoutImgUrl);
      setCutoutImgUrl(null);
      setCutoutLabel('');
      setOverlayText('');
      setStrokes([]);
      setStudioBg('transparent');

      if (alsoSend) {
        await onSendCustomCutout(saved);
        onClose();
      } else {
        setActiveStickerFolder(`custom:${targetPackName}`);
        setTab('sticker');
      }
    } catch (err) {
      setCutoutError(err instanceof Error ? err.message : 'Sticker kaydedilemedi.');
    } finally {
      setCutoutSaving(false);
    }
  };

  const toggleMusicPreview = (track: NoteMusicTrack) => {
    if (!track.previewUrl) return;
    if (playingTrackId === track.id) {
      musicAudioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    notifyAudioStarted(audioPlayerId);
    if (!musicAudioRef.current) {
      musicAudioRef.current = new Audio();
      musicAudioRef.current.onended = () => setPlayingTrackId(null);
    }
    musicAudioRef.current.src = track.previewUrl;
    void musicAudioRef.current.play().then(() => setPlayingTrackId(track.id)).catch(() => {});
  };

  const trimmedQuery = query.trim().toLowerCase();
  const isCustomFolderSelected = activeStickerFolder.startsWith('custom:');
  const activeCustomPackName = isCustomFolderSelected
    ? activeStickerFolder.slice('custom:'.length)
    : '';
  const activeBuiltInPack = !isCustomFolderSelected
    ? BUILT_IN_STICKER_PACKS.find(
        (p) => `builtin:${p.id}` === activeStickerFolder
      ) || BUILT_IN_STICKER_PACKS[0]
    : null;

  const filteredBuiltInStickers = trimmedQuery
    ? ALL_BUILT_IN_STICKERS.filter(
        (s) =>
          s.label.toLowerCase().includes(trimmedQuery) ||
          s.subtitle.toLowerCase().includes(trimmedQuery)
      )
    : activeBuiltInPack?.stickers || [];

  const visibleCustomStickers = trimmedQuery
    ? cutouts
        .map((c) => ({ ...c, displayLabel: decodeStickerPackLabel(c.label).label }))
        .filter((c) => c.displayLabel.toLowerCase().includes(trimmedQuery))
    : cutoutsByPack.get(activeCustomPackName) || [];

  const activeEmojiCategory =
    EMOJI_CATEGORIES.find((c) => c.id === activeEmojiCatId) || EMOJI_CATEGORIES[0];

  return (
    <div
      className="reka-sheet-drawer reka-sheet-drawer--rich"
      role="dialog"
      aria-label="Emoji, çıkartma, GIF ve müzik paneli"
    >
      <div className="reka-sheet-handle" />

      <div className="reka-tray-search-row">
        <div className="reka-tray-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'music'
                ? 'Şarkı veya sanatçı ara...'
                : tab === 'gif'
                  ? 'GIF ara...'
                  : '250+ sticker içinde ara...'
            }
          />
        </div>
        <button
          type="button"
          className="reka-msg-icon-btn"
          onClick={onClose}
          aria-label="Paneli kapat"
        >
          <X size={18} />
        </button>
      </div>

      <div className="reka-tray-body">
        {tab === 'emoji' && (
          <div className="reka-emoji-panel">
            <div className="reka-folder-strip">
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`reka-folder-pill ${
                    activeEmojiCatId === cat.id ? 'reka-folder-pill--active' : ''
                  }`}
                  onClick={() => setActiveEmojiCatId(cat.id)}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            {favEmojis.length > 0 && (
              <div className="reka-emoji-section">
                <div className="reka-emoji-section-title">Favoriler</div>
                <div className="reka-emoji-grid">
                  {favEmojis.map((em) => (
                    <button
                      key={`fav-${em}`}
                      type="button"
                      className="reka-emoji-cell"
                      onClick={() => handlePickEmoji(em)}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {recentEmojis.length > 0 && (
              <div className="reka-emoji-section">
                <div className="reka-emoji-section-title">Son kullanılanlar</div>
                <div className="reka-emoji-grid">
                  {recentEmojis.map((em) => (
                    <button
                      key={`rec-${em}`}
                      type="button"
                      className="reka-emoji-cell"
                      onClick={() => handlePickEmoji(em)}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="reka-emoji-section">
              <div className="reka-emoji-section-title">{activeEmojiCategory.label}</div>
              <div className="reka-emoji-grid">
                {activeEmojiCategory.emojis.map((em) => {
                  const isFav = favEmojis.includes(em);
                  return (
                    <div key={`${activeEmojiCategory.id}-${em}`} className="reka-emoji-item-wrap">
                      <button
                        type="button"
                        className="reka-emoji-cell"
                        onClick={() => handlePickEmoji(em)}
                      >
                        {em}
                      </button>
                      <button
                        type="button"
                        className={`reka-emoji-star ${isFav ? 'reka-emoji-star--on' : ''}`}
                        onClick={() => setFavEmojis(toggleFavoriteEmoji(userId, em))}
                        aria-label={`${em} favoriye ekle`}
                      >
                        <Star size={10} fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'sticker' && (
          <div className="reka-sticker-panel">
            {/* Klasör / Paket Seçici Şeridi (Kişisel Klasörler + 250 Yerleşik Sticker Paketi) */}
            <div className="reka-folder-strip">
              <button
                type="button"
                className="reka-folder-pill reka-folder-pill--action"
                onClick={() => setTab('cutout')}
              >
                <Plus size={14} />
                <span>Sticker Yap</span>
              </button>
              <button
                type="button"
                className="reka-folder-pill reka-folder-pill--action"
                onClick={() => setNewFolderInputOpen((v) => !v)}
              >
                <FolderPlus size={14} />
                <span>Yeni Klasör</span>
              </button>

              {customPacks.map((packName) => {
                const count = (cutoutsByPack.get(packName) || []).length;
                const key = `custom:${packName}`;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`reka-folder-pill ${
                      activeStickerFolder === key ? 'reka-folder-pill--active' : ''
                    }`}
                    onClick={() => setActiveStickerFolder(key)}
                  >
                    <span>📁 {packName}</span>
                    {count > 0 && <small>({count})</small>}
                  </button>
                );
              })}

              {BUILT_IN_STICKER_PACKS.map((pack) => {
                const key = `builtin:${pack.id}`;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`reka-folder-pill ${
                      activeStickerFolder === key ? 'reka-folder-pill--active' : ''
                    }`}
                    onClick={() => setActiveStickerFolder(key)}
                  >
                    <span>{pack.icon}</span>
                    <span>{pack.name}</span>
                  </button>
                );
              })}
            </div>

            {newFolderInputOpen && (
              <div className="reka-new-folder-row">
                <input
                  type="text"
                  className="reka-chat-input"
                  placeholder="Klasör adı (örn. Komikler, Kediler)..."
                  value={newFolderName}
                  maxLength={28}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateNewFolder();
                  }}
                />
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--primary"
                  onClick={handleCreateNewFolder}
                >
                  Oluştur
                </button>
              </div>
            )}

            {/* Arama yapılıyorsa hem kişisel hem 250 yerleşik sticker birlikte göster */}
            {(isCustomFolderSelected || (trimmedQuery && visibleCustomStickers.length > 0)) && (
              <>
                <div className="reka-emoji-section-title">
                  {trimmedQuery
                    ? `Kişisel Stickerların (${visibleCustomStickers.length})`
                    : `📁 ${activeCustomPackName} (${visibleCustomStickers.length})`}
                </div>
                {visibleCustomStickers.length === 0 ? (
                  <div className="reka-media-empty">
                    <p>
                      “{activeCustomPackName}” klasöründe henüz sticker yok. Fotoğraf yükleyip
                      yazı veya çizim ekleyerek kendi stickerını oluşturabilirsin!
                    </p>
                    <button
                      type="button"
                      className="reka-pill-btn reka-pill-btn--primary"
                      onClick={() => {
                        setTargetPackName(activeCustomPackName);
                        setTab('cutout');
                      }}
                    >
                      <Plus size={15} />
                      <span>Bu klasöre sticker yap</span>
                    </button>
                  </div>
                ) : (
                  <div className="reka-sticker-grid">
                    {visibleCustomStickers.map((c) => (
                      <div key={c.id} className="reka-cutout-card">
                        <button
                          type="button"
                          className="reka-cutout-send-btn"
                          onClick={() => {
                            void onSendCustomCutout(c).then(() => onClose());
                          }}
                        >
                          {c.signedUrl ? (
                            <img src={c.signedUrl} alt={c.displayLabel} />
                          ) : (
                            <span>{c.displayLabel}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          className="reka-cutout-del-btn"
                          aria-label="Stickerı sil"
                          onClick={() => {
                            void deleteCustomSticker(c.id, c.storage_path).then(() =>
                              setCutouts((prev) => prev.filter((x) => x.id !== c.id))
                            );
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {(!isCustomFolderSelected || trimmedQuery) && (
              <>
                <div className="reka-emoji-section-title">
                  {trimmedQuery
                    ? `Arama sonuçları (${filteredBuiltInStickers.length})`
                    : `${activeBuiltInPack?.icon} ${activeBuiltInPack?.name} · 250 Reka Sticker Paketi`}
                </div>
                <div className="reka-sticker-grid">
                  {filteredBuiltInStickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className="reka-offline-sticker-btn"
                      style={{ background: st.bg }}
                      onClick={() => {
                        void onSendOfflineSticker(st).then(() => onClose());
                      }}
                    >
                      <span className="reka-offline-sticker-emoji">{st.emoji}</span>
                      <span className="reka-offline-sticker-label">{st.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* STICKER STÜDYOSU: Fotoğraf + Yazı + Serbest Çizim + Şekil + Klasöre Kaydet */}
        {tab === 'cutout' && (
          <div className="reka-cutout-maker">
            <input
              ref={cutoutFileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                handleCutoutFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            {cutoutError && (
              <div className="reka-inline-banner reka-inline-banner--error">{cutoutError}</div>
            )}

            <div className="reka-studio-top">
              <div className="reka-studio-canvas-wrap">
                <canvas
                  ref={studioCanvasRef}
                  width={240}
                  height={240}
                  className={`reka-studio-canvas ${drawMode ? 'reka-studio-canvas--draw' : ''}`}
                  onPointerDown={handleStudioPointerDown}
                  onPointerMove={handleStudioPointerMove}
                  onPointerUp={handleStudioPointerUp}
                  onPointerCancel={handleStudioPointerUp}
                />
                {!cutoutImgUrl && strokes.length === 0 && !overlayText.trim() && (
                  <button
                    type="button"
                    className="reka-studio-empty-overlay"
                    onClick={() => void handlePickStudioPhoto()}
                  >
                    <ImagePlus size={24} />
                    <span>Fotoğraf seç</span>
                  </button>
                )}
              </div>

              <div className="reka-studio-side-actions">
                <button
                  type="button"
                  className="reka-pill-btn"
                  onClick={() => void handlePickStudioPhoto()}
                >
                  <ImagePlus size={14} />
                  <span>{cutoutImgUrl ? 'Foto Değiştir' : 'Foto Yükle'}</span>
                </button>
                <button
                  type="button"
                  className={`reka-pill-btn ${drawMode ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setDrawMode((v) => !v)}
                >
                  <Pencil size={14} />
                  <span>{drawMode ? 'Çizim Açık' : 'Üstüne Çiz'}</span>
                </button>
                {strokes.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                    >
                      <Undo2 size={14} />
                      <span>Geri al</span>
                    </button>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => setStrokes([])}
                    >
                      <Eraser size={14} />
                      <span>Temizle</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Şekil + Arka plan */}
            <div className="reka-studio-section">
              <div className="reka-segmented-row">
                {(['rounded', 'circle', 'oval', 'full'] as CutoutMask[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`reka-pill-btn ${cutoutMask === m ? 'reka-pill-btn--primary' : ''}`}
                    onClick={() => setCutoutMask(m)}
                  >
                    {m === 'rounded'
                      ? 'Kare'
                      : m === 'circle'
                        ? 'Daire'
                        : m === 'oval'
                          ? 'Oval'
                          : 'Tam'}
                  </button>
                ))}
              </div>
              <div className="reka-studio-color-row">
                <span className="reka-studio-mini-label">Zemin:</span>
                {STUDIO_BG_COLORS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    className={`reka-studio-swatch ${
                      studioBg === bg ? 'reka-studio-swatch--active' : ''
                    }`}
                    style={{
                      background:
                        bg === 'transparent'
                          ? 'repeating-conic-gradient(#d9dde2 0% 25%, #ffffff 0% 50%) 50% / 10px 10px'
                          : bg,
                    }}
                    onClick={() => setStudioBg(bg)}
                    aria-label={`Zemin ${bg}`}
                  />
                ))}
              </div>
            </div>

            {/* Çizim Fırça Renkleri & Kalınlığı */}
            {drawMode && (
              <div className="reka-studio-section">
                <div className="reka-studio-color-row">
                  <span className="reka-studio-mini-label">Kalem:</span>
                  {STUDIO_COLORS.map((c) => (
                    <button
                      key={`pen-${c}`}
                      type="button"
                      className={`reka-studio-swatch ${
                        brushColor === c ? 'reka-studio-swatch--active' : ''
                      }`}
                      style={{ background: c }}
                      onClick={() => setBrushColor(c)}
                      aria-label={`Kalem rengi ${c}`}
                    />
                  ))}
                </div>
                <div className="reka-segmented-row">
                  {[
                    { s: 3, t: 'İnce' },
                    { s: 6, t: 'Orta' },
                    { s: 12, t: 'Kalın' },
                  ].map((b) => (
                    <button
                      key={b.s}
                      type="button"
                      className={`reka-pill-btn ${brushSize === b.s ? 'reka-pill-btn--primary' : ''}`}
                      onClick={() => setBrushSize(b.s)}
                    >
                      {b.t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Yazı Ekleme */}
            <div className="reka-studio-section">
              <div className="reka-studio-text-row">
                <Type size={15} />
                <input
                  type="text"
                  className="reka-chat-input"
                  placeholder="Sticker üstüne yazı ekle..."
                  value={overlayText}
                  maxLength={32}
                  onChange={(e) => setOverlayText(e.target.value)}
                />
              </div>
              {overlayText.trim().length > 0 && (
                <>
                  <div className="reka-studio-color-row">
                    <span className="reka-studio-mini-label">Yazı:</span>
                    {STUDIO_COLORS.map((c) => (
                      <button
                        key={`txt-${c}`}
                        type="button"
                        className={`reka-studio-swatch ${
                          overlayTextColor === c ? 'reka-studio-swatch--active' : ''
                        }`}
                        style={{ background: c }}
                        onClick={() => setOverlayTextColor(c)}
                        aria-label={`Yazı rengi ${c}`}
                      />
                    ))}
                  </div>
                  <div className="reka-segmented-row">
                    {(['top', 'center', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        className={`reka-pill-btn ${
                          overlayTextPos === pos ? 'reka-pill-btn--primary' : ''
                        }`}
                        onClick={() => setOverlayTextPos(pos)}
                      >
                        {pos === 'top' ? 'Üst' : pos === 'center' ? 'Orta' : 'Alt'}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Klasör (Sticker Grubu) Seçimi + Kaydet */}
            <div className="reka-studio-section">
              <div className="reka-studio-pack-row">
                <label className="reka-studio-mini-label" htmlFor="reka-sticker-pack-sel">
                  Klasör:
                </label>
                <select
                  id="reka-sticker-pack-sel"
                  className="reka-studio-select"
                  value={targetPackName}
                  onChange={(e) => setTargetPackName(e.target.value)}
                >
                  {customPacks.map((p) => (
                    <option key={p} value={p}>
                      📁 {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="reka-pill-btn"
                  onClick={() => setNewFolderInputOpen((v) => !v)}
                >
                  <FolderPlus size={14} />
                  <span>Yeni</span>
                </button>
              </div>

              {newFolderInputOpen && (
                <div className="reka-new-folder-row">
                  <input
                    type="text"
                    className="reka-chat-input"
                    placeholder="Yeni klasör adı..."
                    value={newFolderName}
                    maxLength={28}
                    onChange={(e) => setNewFolderName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    onClick={handleCreateNewFolder}
                  >
                    Ekle
                  </button>
                </div>
              )}

              <input
                type="text"
                className="reka-chat-input"
                placeholder="Sticker etiketi (isteğe bağlı)"
                value={cutoutLabel}
                onChange={(e) => setCutoutLabel(e.target.value)}
              />

              <div className="reka-segmented-row">
                <button
                  type="button"
                  className="reka-pill-btn"
                  disabled={cutoutSaving}
                  onClick={() => void handleSaveCutout(false)}
                >
                  Klasöre Kaydet
                </button>
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--primary"
                  disabled={cutoutSaving}
                  onClick={() => void handleSaveCutout(true)}
                >
                  <Send size={14} />
                  <span>{cutoutSaving ? 'Kaydediliyor...' : 'Kaydet ve Gönder'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'gif' && (
          <div className="reka-gif-panel">
            {gifError && <div className="reka-inline-banner">{gifError}</div>}
            {gifLoading && <div className="reka-empty-muted">GIF’ler yükleniyor...</div>}
            {!gifLoading && gifs.length > 0 && (
              <div className="reka-gif-grid">
                {gifs.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="reka-gif-tile"
                    onClick={() => {
                      void onSendGif(g).then(() => onClose());
                    }}
                  >
                    <img src={g.previewUrl} alt={g.title} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'music' && (
          <div className="reka-music-panel">
            {musicError && <div className="reka-inline-banner">{musicError}</div>}
            {!query.trim() && (
              <div className="reka-empty-muted">
                Paylaşmak istediğin şarkıyı veya sanatçıyı yukarıdaki arama çubuğuna yaz.
              </div>
            )}
            {musicLoading && <div className="reka-empty-muted">Şarkılar aranıyor...</div>}
            <div className="reka-music-list">
              {tracks.map((tr) => {
                const isPlaying = playingTrackId === tr.id;
                return (
                  <div key={tr.id} className="reka-music-row">
                    {tr.coverUrl ? (
                      <img src={tr.coverUrl} alt={tr.title} className="reka-music-cover" />
                    ) : (
                      <div className="reka-music-cover reka-music-cover--fallback">
                        <Music size={18} />
                      </div>
                    )}
                    <div className="reka-music-info">
                      <strong>{tr.title}</strong>
                      <span>{tr.artist}</span>
                      {!tr.previewUrl && (
                        <small className="reka-music-nopreview">
                          Yalnızca bağlantı kartı (ses ön izlemesi yok)
                        </small>
                      )}
                    </div>
                    {tr.previewUrl && (
                      <button
                        type="button"
                        className="reka-msg-icon-btn"
                        onClick={() => toggleMusicPreview(tr)}
                        aria-label={isPlaying ? 'Duraklat' : '30 sn ön izleme dinle'}
                      >
                        {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                      </button>
                    )}
                    <button
                      type="button"
                      className="reka-pill-btn reka-pill-btn--primary"
                      onClick={() => {
                        musicAudioRef.current?.pause();
                        setPlayingTrackId(null);
                        void onSendMusic(tr).then(() => onClose());
                      }}
                    >
                      Gönder
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Alt geçiş çubuğu: Emoji / Sticker (250+) / GIF / Stüdyo / Müzik */}
      <div className="reka-tray-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'emoji'}
          className={`reka-tray-tab ${tab === 'emoji' ? 'reka-tray-tab--active' : ''}`}
          onClick={() => setTab('emoji')}
        >
          <Smile size={18} />
          <span>Emoji</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sticker'}
          className={`reka-tray-tab ${tab === 'sticker' ? 'reka-tray-tab--active' : ''}`}
          onClick={() => setTab('sticker')}
        >
          <Sparkles size={18} />
          <span>Sticker</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gif'}
          className={`reka-tray-tab ${tab === 'gif' ? 'reka-tray-tab--active' : ''}`}
          onClick={() => setTab('gif')}
        >
          <span className="reka-gif-badge-text">GIF</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'cutout'}
          className={`reka-tray-tab ${tab === 'cutout' ? 'reka-tray-tab--active' : ''}`}
          onClick={() => setTab('cutout')}
        >
          <Scissors size={18} />
          <span>Yap</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'music'}
          className={`reka-tray-tab ${tab === 'music' ? 'reka-tray-tab--active' : ''}`}
          onClick={() => {
            if (onOpenUniversalMusicPicker) onOpenUniversalMusicPicker();
            else setTab('music');
          }}
        >
          <Music size={18} />
          <span>Müzik</span>
        </button>
      </div>
    </div>
  );
}
