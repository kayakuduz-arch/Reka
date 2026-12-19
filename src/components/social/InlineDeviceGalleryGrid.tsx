import { Camera, Check, ChevronDown, ImagePlus, Loader2, RefreshCw, Video } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchDeviceGalleryMedia,
  isNativeGalleryAvailable,
  type DeviceGalleryItem,
} from '../../utils/nativeGallery';

export interface ExtraGalleryTile {
  id: string;
  previewUrl: string;
  mediaType: 'image' | 'video';
  rotationDeg?: number;
}

interface InlineDeviceGalleryGridProps {
  mode: 'single' | 'multi';
  maxSelect?: number;
  includeVideos?: boolean;
  /** Yalnızca videoları göster (Reks video seçici için) */
  videosOnly?: boolean;
  /** Koyu stüdyo teması (Reks oluşturucu için) */
  darkTheme?: boolean;
  /** Seçili native öğe id'leri (sıra numarası için dizideki indeks kullanılır) */
  selectedNativeIds?: string[];
  /** Web veya kameradan çekilmiş ekstra kare öğeler (Kamera karesinin hemen yanında gösterilir) */
  extraTiles?: ExtraGalleryTile[];
  /** Extra tile seçili id'leri */
  selectedExtraIds?: string[];
  /** Şu anda tam çözünürlüğü okunan öğe id'si */
  busyItemId?: string | null;
  /** Üst albüm başlık çubuğunu göster (varsayılan true) */
  showHeader?: boolean;
  /** Başlık çubuğunda sağ tarafta ek eylemler (örn. Kapat butonu) */
  headerRight?: React.ReactNode;
  /** Izgara kapsayıcısına özel maks yükseklik / sınıf */
  gridClassName?: string;
  onSelectNativeItem: (item: DeviceGalleryItem) => void;
  onSelectExtraTile?: (tile: ExtraGalleryTile) => void;
  onCameraCapture: () => void;
  onSystemGalleryFallback?: () => void;
}

function formatDurationMs(ms: number): string {
  if (!ms || ms <= 0) return '0:01';
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function InlineDeviceGalleryGrid({
  mode,
  maxSelect = 10,
  includeVideos = true,
  videosOnly = false,
  darkTheme = false,
  selectedNativeIds = [],
  extraTiles = [],
  selectedExtraIds = [],
  busyItemId = null,
  showHeader = true,
  headerRight,
  gridClassName = '',
  onSelectNativeItem,
  onSelectExtraTile,
  onCameraCapture,
  onSystemGalleryFallback,
}: InlineDeviceGalleryGridProps) {
  const nativeSupported = isNativeGalleryAvailable();

  const [items, setItems] = useState<DeviceGalleryItem[]>([]);
  const [albums, setAlbums] = useState<string[]>(['Yakınlardakiler']);
  const [activeAlbum, setActiveAlbum] = useState<string>('Yakınlardakiler');
  const [albumMenuOpen, setAlbumMenuOpen] = useState(false);
  const [loading, setLoading] = useState(nativeSupported);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const offsetRef = useRef(0);
  const loadingRef = useRef(false);

  const loadPage = useCallback(
    async (bucket: string, reset: boolean) => {
      if (!nativeSupported) return;
      if (loadingRef.current) return;
      loadingRef.current = true;

      if (reset) {
        setLoading(true);
        setLoadError(null);
        offsetRef.current = 0;
      } else {
        setLoadingMore(true);
      }

      try {
        const res = await fetchDeviceGalleryMedia({
          limit: videosOnly ? 48 : 36,
          offset: reset ? 0 : offsetRef.current,
          bucketName: bucket === 'Yakınlardakiler' ? '' : bucket,
          includeVideos: videosOnly ? true : includeVideos,
          videosOnly,
        });

        if (res.permissionDenied) {
          setPermissionDenied(true);
          setItems([]);
          setHasMore(false);
          return;
        }

        setPermissionDenied(false);
        if (res.albums && res.albums.length > 0) {
          setAlbums(res.albums);
        }

        const rawIncoming = res.items || [];
        const incoming = videosOnly
          ? rawIncoming.filter((it) => it.mediaType === 'video')
          : rawIncoming;
        if (reset) {
          setItems(incoming);
          offsetRef.current = rawIncoming.length;
        } else {
          setItems((prev) => {
            const seen = new Set(prev.map((x) => `${x.mediaType}:${x.id}`));
            const fresh = incoming.filter((x) => !seen.has(`${x.mediaType}:${x.id}`));
            return [...prev, ...fresh];
          });
          offsetRef.current += rawIncoming.length;
        }
        setHasMore(Boolean(res.hasMore));
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Galeri medyaları yüklenemedi.');
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [nativeSupported, includeVideos, videosOnly]
  );

  useEffect(() => {
    if (!nativeSupported) return;
    void loadPage(activeAlbum, true);
  }, [nativeSupported, activeAlbum, loadPage]);

  const handleGridScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!nativeSupported || !hasMore || loadingMore || loading) return;
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
      void loadPage(activeAlbum, false);
    }
  };

  const totalSelectedCount = selectedNativeIds.length + selectedExtraIds.length;

  return (
    <div
      className={`reka-inline-gallery-wrap ${
        darkTheme ? 'reka-inline-gallery-wrap--dark' : ''
      }`}
    >
      {showHeader && (
        <div className="reka-inline-gallery-head">
          <div className="reka-inline-gallery-album-wrap">
            <button
              type="button"
              className="reka-album-dropdown"
              onClick={() => {
                if (albums.length > 1) {
                  setAlbumMenuOpen((v) => !v);
                }
              }}
              aria-expanded={albumMenuOpen}
              aria-label="Albüm seç"
            >
              <span>{activeAlbum}</span>
              {albums.length > 1 && <ChevronDown size={16} />}
            </button>

            {albumMenuOpen && albums.length > 1 && (
              <div className="reka-inline-album-menu" role="menu">
                {albums.map((al) => (
                  <button
                    key={al}
                    type="button"
                    role="menuitem"
                    className={`reka-inline-album-option ${
                      al === activeAlbum ? 'reka-inline-album-option--active' : ''
                    }`}
                    onClick={() => {
                      setAlbumMenuOpen(false);
                      if (al !== activeAlbum) {
                        setActiveAlbum(al);
                      }
                    }}
                  >
                    <span>{al}</span>
                    {al === activeAlbum && <Check size={15} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="reka-inline-gallery-head-right">
            {mode === 'multi' && totalSelectedCount > 0 && (
              <span className="reka-inline-gallery-count">
                {totalSelectedCount}/{maxSelect}
              </span>
            )}
            {headerRight}
          </div>
        </div>
      )}

      {permissionDenied ? (
        <div className="reka-inline-gallery-permission">
          <p>
            {videosOnly
              ? 'Galerindeki tüm videoları görebilmek için medya erişim izni gerekiyor.'
              : 'Galerindeki tüm fotoğrafları kare ızgara halinde görebilmek için fotoğraf erişim izni gerekiyor.'}
          </p>
          <div className="reka-inline-gallery-perm-actions">
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--primary"
              onClick={() => void loadPage(activeAlbum, true)}
            >
              <RefreshCw size={15} />
              <span>Galeri izni ver</span>
            </button>
            {onSystemGalleryFallback && (
              <button
                type="button"
                className="reka-pill-btn"
                onClick={onSystemGalleryFallback}
              >
                <ImagePlus size={15} />
                <span>Dosyadan seç</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`reka-inline-gallery-grid ${gridClassName}`}
          onScroll={handleGridScroll}
        >
          {/* Kare #1: Kamera Karesi (Instagram tarzı 1:1 kare buton) */}
          <button
            type="button"
            className="reka-inline-gallery-tile reka-inline-gallery-tile--camera"
            onClick={onCameraCapture}
            aria-label="Kamera ile çek"
          >
            <Camera size={26} aria-hidden="true" />
            <span>Kamera</span>
          </button>

          {/* Web (tarayıcı) ortamında cihaz MediaStore olmadığı için Kare #2: Cihazdan Seç karesi */}
          {!nativeSupported && onSystemGalleryFallback && (
            <button
              type="button"
              className="reka-inline-gallery-tile reka-inline-gallery-tile--picker"
              onClick={onSystemGalleryFallback}
              aria-label={videosOnly ? 'Cihazdan video seç' : 'Cihaz galerisinden seç'}
            >
              {videosOnly ? (
                <Video size={24} aria-hidden="true" />
              ) : (
                <ImagePlus size={24} aria-hidden="true" />
              )}
              <span>{videosOnly ? 'Video Seç' : 'Galeri'}</span>
            </button>
          )}

          {/* Kameradan yeni çekilen veya web seçiciden eklenen kare öğeler */}
          {extraTiles.map((tile) => {
            const selIdx = selectedExtraIds.indexOf(tile.id);
            const selected = selIdx >= 0;
            return (
              <button
                key={`extra-${tile.id}`}
                type="button"
                className={`reka-inline-gallery-tile ${
                  selected ? 'reka-inline-gallery-tile--selected' : ''
                }`}
                onClick={() => onSelectExtraTile?.(tile)}
                aria-label={selected ? 'Seçimi kaldır' : 'Fotoğrafı seç'}
              >
                {tile.mediaType === 'video' ? (
                  <video src={tile.previewUrl} muted playsInline />
                ) : (
                  <img
                    src={tile.previewUrl}
                    alt="Çekilen fotoğraf"
                    style={
                      tile.rotationDeg ? { transform: `rotate(${tile.rotationDeg}deg)` } : undefined
                    }
                  />
                )}
                {mode === 'multi' && (
                  <span
                    className={`reka-media-order-badge ${
                      selected ? 'reka-media-order-badge--active' : ''
                    }`}
                  >
                    {selected ? selIdx + 1 : ''}
                  </span>
                )}
              </button>
            );
          })}

          {/* İlk yükleme iskelet kareleri */}
          {loading &&
            items.length === 0 &&
            Array.from({ length: 11 }).map((_, i) => (
              <div
                key={`sk-${i}`}
                className="reka-inline-gallery-tile reka-inline-gallery-tile--skeleton"
              />
            ))}

          {/* Gerçek cihaz galerisi 1:1 kare fotoğrafları ve videoları */}
          {items.map((item) => {
            const key = `${item.mediaType}:${item.id}`;
            const nativeSelIdx = selectedNativeIds.indexOf(key);
            const selected = nativeSelIdx >= 0;
            const displayOrder = selected ? selectedExtraIds.length + nativeSelIdx + 1 : 0;
            const isBusy = busyItemId === key;

            return (
              <button
                key={key}
                type="button"
                className={`reka-inline-gallery-tile ${
                  selected ? 'reka-inline-gallery-tile--selected' : ''
                }`}
                onClick={() => onSelectNativeItem(item)}
                aria-label={
                  selected
                    ? `${item.displayName} seçimini kaldır`
                    : `${item.displayName} seç`
                }
              >
                {item.thumbnailDataUrl ? (
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.displayName}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#1B242D',
                      color: '#D9F1F7',
                    }}
                  >
                    <Video size={26} aria-hidden="true" />
                  </div>
                )}

                {mode === 'multi' && (
                  <span
                    className={`reka-media-order-badge ${
                      selected ? 'reka-media-order-badge--active' : ''
                    }`}
                  >
                    {selected ? displayOrder : ''}
                  </span>
                )}

                {item.mediaType === 'video' && (
                  <span className="reka-media-video-tag">
                    <Video size={10} />
                    {formatDurationMs(item.durationMs)}
                  </span>
                )}

                {isBusy && (
                  <span className="reka-inline-gallery-busy">
                    <Loader2 size={20} className="reka-spin" />
                  </span>
                )}
              </button>
            );
          })}

          {loadError && (
            <div className="reka-inline-gallery-footer-cell">
              <span>{loadError}</span>
              <button
                type="button"
                className="reka-pill-btn"
                onClick={() => void loadPage(activeAlbum, true)}
              >
                Tekrar dene
              </button>
            </div>
          )}

          {hasMore && !loading && (
            <div className="reka-inline-gallery-footer-cell">
              <button
                type="button"
                className="reka-pill-btn"
                disabled={loadingMore}
                onClick={() => void loadPage(activeAlbum, false)}
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={14} className="reka-spin" />
                    <span>Yükleniyor...</span>
                  </>
                ) : (
                  <span>
                    {videosOnly ? 'Daha fazla video göster' : 'Daha fazla fotoğraf göster'}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
