import { Capacitor } from '@capacitor/core';
import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CHAT_MEDIA_LIMITS } from '../../services/messagingAdapters';
import {
  loadDeviceGalleryFile,
  type DeviceGalleryItem,
} from '../../utils/nativeGallery';
import {
  pickMultipleImagesNative,
  pickSingleImageNative,
} from '../../utils/nativeMediaPicker';
import {
  InlineDeviceGalleryGrid,
  type ExtraGalleryTile,
} from '../social/InlineDeviceGalleryGrid';

export interface SelectedChatMedia {
  localId: string;
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
  rotationDeg: number;
  squareCrop: boolean;
}

interface MediaPickerSheetProps {
  open: boolean;
  onClose: () => void;
  onSendMedia: (
    items: SelectedChatMedia[],
    caption: string,
    onProgress: (pct: number) => void,
    options?: { viewOnce?: boolean }
  ) => Promise<void>;
}

function readMediaDimensions(
  file: File,
  previewUrl: string
): Promise<{ width: number | null; height: number | null; durationMs: number | null }> {
  return new Promise((resolve) => {
    if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        resolve({
          width: v.videoWidth || null,
          height: v.videoHeight || null,
          durationMs: Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : null,
        });
      };
      v.onerror = () => resolve({ width: null, height: null, durationMs: null });
      v.src = previewUrl;
      return;
    }

    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || null, height: img.naturalHeight || null, durationMs: null });
    };
    img.onerror = () => resolve({ width: null, height: null, durationMs: null });
    img.src = previewUrl;
  });
}

async function normalizeChatUploadFile(item: SelectedChatMedia): Promise<File> {
  if (item.mediaType !== 'image') {
    try {
      const ab = await item.file.arrayBuffer();
      return new File([ab], item.file.name || 'video.mp4', {
        type: item.file.type || 'video/mp4',
      });
    } catch {
      return item.file;
    }
  }

  // Kamera veya cihaz seçiciden zaten temiz standart JPEG/PNG/WebP (<= 4 MB) geldiyse
  // WebView canvas'tan tekrar geçirmeden doğrudan bayt kopyası ile yükle (sıfır glitch).
  const safeMime = (item.file.type || '').toLowerCase();
  if (
    item.rotationDeg === 0 &&
    !item.squareCrop &&
    item.file.size > 0 &&
    item.file.size <= 4 * 1024 * 1024 &&
    (safeMime === 'image/jpeg' || safeMime === 'image/png' || safeMime === 'image/webp')
  ) {
    try {
      const ab = await item.file.arrayBuffer();
      return new File([ab], item.file.name || 'photo.jpg', { type: safeMime });
    } catch {
      // devam et
    }
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
      } catch {
        // ignore
      }
      const iw = img.naturalWidth || 1080;
      const ih = img.naturalHeight || 1080;
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      const rawW = Math.max(2, Math.round(iw * scale));
      const rawH = Math.max(2, Math.round(ih * scale));
      const canvas = document.createElement('canvas');
      canvas.width = rawW > 2 ? rawW - (rawW % 2) : rawW;
      canvas.height = rawH > 2 ? rawH - (rawH % 2) : rawH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(item.file);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(item.file);
            return;
          }
          const baseName = (item.file.name || 'photo').replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.88
      );
    };
    img.onerror = async () => {
      try {
        const ab = await item.file.arrayBuffer();
        resolve(new File([ab], item.file.name || 'photo.jpg', { type: item.file.type || 'image/jpeg' }));
      } catch {
        resolve(item.file);
      }
    };
    img.src = item.previewUrl;
  });
}

export function MediaPickerSheet({ open, onClose, onSendMedia }: MediaPickerSheetProps) {
  // Kameradan çekilen veya web dosya seçiciden eklenen öğeler
  const [extraPool, setExtraPool] = useState<SelectedChatMedia[]>([]);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  // Cihaz MediaStore galerisinden doğrudan seçilen öğeler
  const [selectedNativeItems, setSelectedNativeItems] = useState<DeviceGalleryItem[]>([]);

  const [caption, setCaption] = useState('');
  const [viewOnce, setViewOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setUploadPct(0);
      setViewOnce(false);
    }
  }, [open]);

  if (!open) return null;

  const totalSelected = selectedExtraIds.length + selectedNativeItems.length;
  const selectedNativeKeys = selectedNativeItems.map((it) => `${it.mediaType}:${it.id}`);

  const appendPickedBlobs = async (
    picked: Array<{ blob: Blob; previewUrl: string; name?: string }>
  ) => {
    if (picked.length === 0) return;
    setError(null);
    const nextItems: SelectedChatMedia[] = [];
    for (const p of picked) {
      const mime = p.blob.type || 'image/jpeg';
      const file = new File([p.blob], p.name || `photo-${Date.now()}.jpg`, { type: mime });
      const dims = await readMediaDimensions(file, p.previewUrl);
      nextItems.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: p.previewUrl,
        mediaType: mime.startsWith('video/') ? 'video' : 'image',
        width: dims.width,
        height: dims.height,
        durationMs: dims.durationMs,
        rotationDeg: 0,
        squareCrop: false,
      });
    }
    setExtraPool((prev) => [...nextItems, ...prev]);
    setSelectedExtraIds((prev) => {
      const merged = [...prev];
      const maxRemaining = Math.max(
        0,
        CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND - selectedNativeItems.length
      );
      for (const it of nextItems) {
        if (merged.length < maxRemaining) {
          merged.push(it.localId);
        }
      }
      return merged;
    });
  };

  const handleOpenCamera = async () => {
    setError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('camera');
        if (picked) await appendPickedBlobs([picked]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Kamera açılamadı.');
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleSystemGalleryFallback = async () => {
    setError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const remaining = Math.max(
          1,
          CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND - totalSelected
        );
        const picked = await pickMultipleImagesNative(remaining);
        await appendPickedBlobs(picked);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Galeri açılamadı.');
      }
      return;
    }
    galleryInputRef.current?.click();
  };

  const handleFilesAdded = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const nextItems: SelectedChatMedia[] = [];

    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setError('Yalnızca fotoğraf ve video dosyaları seçilebilir.');
        continue;
      }
      if (isImage && file.size > CHAT_MEDIA_LIMITS.MAX_IMAGE_BYTES) {
        setError('Fotoğraflar en fazla 15 MB olabilir.');
        continue;
      }
      if (isVideo && file.size > CHAT_MEDIA_LIMITS.MAX_VIDEO_BYTES) {
        setError('Videolar en fazla 45 MB olabilir.');
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      const dims = await readMediaDimensions(file, previewUrl);
      nextItems.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl,
        mediaType: isVideo ? 'video' : 'image',
        width: dims.width,
        height: dims.height,
        durationMs: dims.durationMs,
        rotationDeg: 0,
        squareCrop: false,
      });
    }

    setExtraPool((prev) => [...nextItems, ...prev]);
    setSelectedExtraIds((prev) => {
      const merged = [...prev];
      const maxRemaining = Math.max(
        0,
        CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND - selectedNativeItems.length
      );
      for (const it of nextItems) {
        if (merged.length < maxRemaining) {
          merged.push(it.localId);
        }
      }
      return merged;
    });
  };

  const toggleNativeItem = (item: DeviceGalleryItem) => {
    setError(null);
    const key = `${item.mediaType}:${item.id}`;
    setSelectedNativeItems((prev) => {
      const exists = prev.some((x) => `${x.mediaType}:${x.id}` === key);
      if (exists) {
        return prev.filter((x) => `${x.mediaType}:${x.id}` !== key);
      }
      if (prev.length + selectedExtraIds.length >= CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND) {
        setError(
          `Tek seferde en fazla ${CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND} medya seçebilirsin.`
        );
        return prev;
      }
      return [...prev, item];
    });
  };

  const toggleExtraTile = (tile: ExtraGalleryTile) => {
    setError(null);
    setSelectedExtraIds((prev) => {
      if (prev.includes(tile.id)) return prev.filter((x) => x !== tile.id);
      if (prev.length + selectedNativeItems.length >= CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND) {
        setError(
          `Tek seferde en fazla ${CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND} medya seçebilirsin.`
        );
        return prev;
      }
      return [...prev, tile.id];
    });
  };

  const handleSend = async () => {
    if (totalSelected === 0 || uploading) return;
    setUploading(true);
    setError(null);
    setUploadPct(6);
    const tempBlobUrls: string[] = [];

    try {
      const prepared: SelectedChatMedia[] = [];

      const extraOrdered = selectedExtraIds
        .map((id) => extraPool.find((p) => p.localId === id))
        .filter((x): x is SelectedChatMedia => Boolean(x));

      for (const item of extraOrdered) {
        prepared.push({
          ...item,
          file: await normalizeChatUploadFile(item),
        });
      }

      for (let i = 0; i < selectedNativeItems.length; i += 1) {
        const nativeItem = selectedNativeItems[i];
        const loaded = await loadDeviceGalleryFile({
          id: nativeItem.id,
          mediaType: nativeItem.mediaType,
        });
        tempBlobUrls.push(loaded.previewUrl);
        prepared.push({
          localId: `native-${nativeItem.mediaType}-${nativeItem.id}`,
          file: loaded.file,
          previewUrl: loaded.previewUrl,
          mediaType: nativeItem.mediaType,
          width: loaded.width ?? nativeItem.width ?? null,
          height: loaded.height ?? nativeItem.height ?? null,
          durationMs: nativeItem.durationMs || null,
          rotationDeg: 0,
          squareCrop: false,
        });
        setUploadPct(
          Math.min(35, Math.round(((i + 1) / Math.max(1, selectedNativeItems.length)) * 30))
        );
      }

      await onSendMedia(
        prepared,
        caption.trim(),
        (pct) => setUploadPct(Math.max(35, Math.round(35 + pct * 0.65))),
        { viewOnce }
      );

      extraPool.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      tempBlobUrls.forEach((u) => URL.revokeObjectURL(u));
      setExtraPool([]);
      setSelectedExtraIds([]);
      setSelectedNativeItems([]);
      setCaption('');
      setViewOnce(false);
      onClose();
    } catch (err) {
      tempBlobUrls.forEach((u) => URL.revokeObjectURL(u));
      setError(err instanceof Error ? err.message : 'Medya gönderilemedi.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="reka-sheet-drawer reka-sheet-drawer--gallery" role="dialog" aria-label="Galeri ve medya seçici">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          void handleFilesAdded(e.target.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        hidden
        onChange={(e) => {
          void handleFilesAdded(e.target.files);
          e.currentTarget.value = '';
        }}
      />

      <div className="reka-sheet-handle" />

      {error && (
        <div className="reka-inline-banner reka-inline-banner--error" role="alert">
          {error}
        </div>
      )}

      <InlineDeviceGalleryGrid
        mode="multi"
        maxSelect={CHAT_MEDIA_LIMITS.MAX_ATTACHMENTS_PER_SEND}
        includeVideos
        selectedNativeIds={selectedNativeKeys}
        extraTiles={extraPool.map((p) => ({
          id: p.localId,
          previewUrl: p.previewUrl,
          mediaType: p.mediaType,
          rotationDeg: p.rotationDeg,
        }))}
        selectedExtraIds={selectedExtraIds}
        gridClassName="reka-inline-gallery-grid--sheet"
        headerRight={
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        }
        onSelectNativeItem={toggleNativeItem}
        onSelectExtraTile={toggleExtraTile}
        onCameraCapture={() => void handleOpenCamera()}
        onSystemGalleryFallback={() => void handleSystemGalleryFallback()}
      />

      {totalSelected > 0 && (
        <div className="reka-media-footer">
          {uploading && (
            <div
              className="reka-upload-progress-track"
              role="progressbar"
              aria-valuenow={uploadPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="reka-upload-progress-fill" style={{ width: `${uploadPct}%` }} />
            </div>
          )}
          {viewOnce && (
            <div className="reka-view-once-hint">
              Tek gösterimlik fotoğraf seçili · Açıldıktan sonra tekrar görüntülenemez.
            </div>
          )}
          <div className="reka-media-caption-row">
            <button
              type="button"
              className={`reka-view-once-toggle ${viewOnce ? 'reka-view-once-toggle--on' : ''}`}
              onClick={() => setViewOnce((v) => !v)}
              disabled={uploading}
              aria-pressed={viewOnce}
              aria-label="Tek gösterimlik fotoğraf"
              title="Tek gösterimlik fotoğraf"
            >
              <span>1</span>
            </button>
            <input
              type="text"
              className="reka-chat-input"
              placeholder={viewOnce ? 'Tek gösterimlik açıklama...' : 'Açıklama ekle...'}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={uploading}
            />
            <button
              type="button"
              className="reka-chat-send-btn"
              disabled={uploading}
              onClick={() => void handleSend()}
              aria-label={`${totalSelected} medyayı gönder`}
            >
              <Send size={17} />
              <span className="reka-send-count">{totalSelected}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
