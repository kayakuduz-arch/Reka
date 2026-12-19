import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useResolvedAvatarFrame } from '../../services/profileFrames';
import { getInitials } from '../../utils/socialUtils';

interface RekaAvatarProps {
  src?: string | null;
  displayName?: string | null;
  username?: string | null;
  size?: number;
  className?: string;
  /** Özel önizleme için açık çerçeve kimliği (verilmezse kullanıcının seçili profil çerçevesi otomatik yüklenir) */
  frameId?: string | null;
  /** Çerçeveyi gizle (çok küçük iç rozetlerde isteğe bağlı) */
  disableFrame?: boolean;
  /** DM mesaj balonlarının yanındaki küçük avatarlarda uzun basınca profil fotoğrafı açılmasın */
  disablePhotoPreview?: boolean;
  /** Profil ekranı gibi yerlerde özel çoklu fotoğraf galerisini açmak için */
  onLongPressPhoto?: () => void;
}

const LONG_PRESS_MS = 430;

export function RekaAvatar({
  src,
  displayName,
  username,
  size = 40,
  className = '',
  frameId,
  disableFrame = false,
  disablePhotoPreview = false,
  onLongPressPhoto,
}: RekaAvatarProps) {
  const initials = getInitials(displayName, username);
  const fontSize = Math.max(12, Math.round(size * 0.36));
  const resolvedFrame = useResolvedAvatarFrame(username, frameId);
  const activeFrame = disableFrame ? null : resolvedFrame;

  const [previewOpen, setPreviewOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const canPreview = !disablePhotoPreview && (Boolean(src) || Boolean(onLongPressPhoto));

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!canPreview) return;
    longPressFiredRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    clearTimer();
    timerRef.current = setTimeout(() => {
      longPressFiredRef.current = true;
      if (onLongPressPhoto) {
        onLongPressPhoto();
      } else if (src) {
        setPreviewOpen(true);
      }
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!startPosRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimer();
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (longPressFiredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      longPressFiredRef.current = false;
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (!canPreview) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimer();
    if (onLongPressPhoto) {
      onLongPressPhoto();
    } else if (src) {
      setPreviewOpen(true);
    }
  };

  return (
    <>
      <span
        className={`reka-avatar ${activeFrame ? 'reka-avatar--framed' : ''} ${className}`.trim()}
        style={{ width: size, height: size, fontSize }}
        aria-hidden="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onPointerLeave={clearTimer}
        onClickCapture={handleClickCapture}
        onContextMenu={handleContextMenu}
      >
        <span className="reka-avatar-clip">
          {src ? (
            <img
              src={src}
              alt={displayName || username || 'Reka profil fotoğrafı'}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          ) : (
            <span>{initials}</span>
          )}
        </span>
        {activeFrame && (
          <img
            src={activeFrame.url}
            alt=""
            className="reka-avatar-frame-overlay"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        )}
      </span>

      {previewOpen &&
        src &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="reka-avatar-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Profil fotoğrafı"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewOpen(false);
            }}
          >
            <div
              className="reka-avatar-lightbox-card"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="reka-avatar-lightbox-close"
                onClick={() => setPreviewOpen(false)}
                aria-label="Kapat"
              >
                <X size={20} />
              </button>
              <img
                src={src}
                alt={displayName || username || 'Profil fotoğrafı'}
                className="reka-avatar-lightbox-img"
              />
              {(displayName || username) && (
                <div className="reka-avatar-lightbox-meta">
                  {displayName && <strong>{displayName}</strong>}
                  {username && <span>@{username}</span>}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
