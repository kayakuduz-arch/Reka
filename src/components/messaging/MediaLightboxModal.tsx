import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useState } from 'react';
import type { MessageAttachmentItem } from '../../types/messaging';

interface MediaLightboxModalProps {
  items: MessageAttachmentItem[];
  initialIndex: number;
  onClose: () => void;
}

export function MediaLightboxModal({
  items,
  initialIndex,
  onClose,
}: MediaLightboxModalProps) {
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, items.length - 1)));
  const [zoom, setZoom] = useState(1);

  if (items.length === 0) return null;
  const current = items[index];
  if (!current) return null;

  const canPrev = index > 0;
  const canNext = index < items.length - 1;

  return (
    <div className="reka-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Medya görüntüleyici">
      <div className="reka-lightbox-top">
        <button
          type="button"
          className="reka-lightbox-btn"
          onClick={onClose}
          aria-label="Kapat"
        >
          <X size={20} />
        </button>
        <span className="reka-lightbox-counter">
          {index + 1} / {items.length}
        </span>
        <div className="reka-lightbox-actions">
          {current.media_type === 'image' && (
            <>
              <button
                type="button"
                className="reka-lightbox-btn"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                aria-label="Uzaklaştır"
              >
                <ZoomOut size={18} />
              </button>
              <button
                type="button"
                className="reka-lightbox-btn"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                aria-label="Yakınlaştır"
              >
                <ZoomIn size={18} />
              </button>
            </>
          )}
          {current.signedUrl && (
            <a
              href={current.signedUrl}
              download
              target="_blank"
              rel="noreferrer"
              className="reka-lightbox-btn"
              aria-label="İndir"
            >
              <Download size={18} />
            </a>
          )}
        </div>
      </div>

      <div className="reka-lightbox-stage">
        {canPrev && (
          <button
            type="button"
            className="reka-lightbox-nav reka-lightbox-nav--prev"
            onClick={() => {
              setIndex((i) => i - 1);
              setZoom(1);
            }}
            aria-label="Önceki medya"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        {current.media_type === 'video' ? (
          <video
            src={current.signedUrl || undefined}
            controls
            autoPlay
            playsInline
            className="reka-lightbox-media"
          />
        ) : (
          <img
            src={current.signedUrl || undefined}
            alt="Paylaşılan görsel"
            className="reka-lightbox-media"
            style={{ transform: `scale(${zoom})` }}
            onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
          />
        )}

        {canNext && (
          <button
            type="button"
            className="reka-lightbox-nav reka-lightbox-nav--next"
            onClick={() => {
              setIndex((i) => i + 1);
              setZoom(1);
            }}
            aria-label="Sonraki medya"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>
    </div>
  );
}
