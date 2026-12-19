import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ProfilePhoto } from '../../types/social';

interface ProfilePhotoGalleryModalProps {
  open: boolean;
  photos: ProfilePhoto[];
  fallbackUrl?: string | null;
  username: string;
  onClose: () => void;
}

export function ProfilePhotoGalleryModal({
  open,
  photos,
  fallbackUrl,
  username,
  onClose,
}: ProfilePhotoGalleryModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const items =
    photos.length > 0
      ? photos.map((p) => ({ id: p.id, url: p.publicUrl, position: p.position }))
      : fallbackUrl
        ? [{ id: 'fallback', url: fallbackUrl, position: 1 }]
        : [];

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const scrollTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, idx));
    setActiveIndex(clamped);
    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: clamped * trackRef.current.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div
      className="fullscreen-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`@${username} profil fotoğrafı galerisi`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 'max(14px, env(safe-area-inset-top))',
          left: 16,
          right: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 10,
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>@{username}</div>
          <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>
            {items.length > 0
              ? `${activeIndex + 1} / ${items.length} profil fotoğrafı`
              : 'Profil fotoğrafı yok'}
          </div>
        </div>
        <button
          type="button"
          className="icon-action-btn"
          style={{ color: '#F4F8FA' }}
          onClick={onClose}
          aria-label="Galeriyi kapat"
        >
          <X size={24} aria-hidden="true" />
        </button>
      </div>

      {items.length === 0 ? (
        <p style={{ color: 'rgba(244, 248, 250, 0.82)', fontSize: '0.95rem' }}>
          Henüz profil fotoğrafı eklenmemiş.
        </p>
      ) : (
        <div style={{ width: '100%', maxWidth: 460, position: 'relative' }}>
          <div
            ref={trackRef}
            className="post-media-track"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                setActiveIndex(Math.round(el.scrollLeft / el.clientWidth));
              }
            }}
          >
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  width: '100%',
                  flexShrink: 0,
                  scrollSnapAlign: 'center',
                  padding: '0 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <img
                  src={item.url}
                  alt={`@${username} profil fotoğrafı ${item.position}`}
                  style={{
                    width: '100%',
                    maxHeight: '72dvh',
                    aspectRatio: '1 / 1',
                    objectFit: 'cover',
                    borderRadius: 24,
                    border: '1px solid rgba(217, 241, 247, 0.25)',
                  }}
                />
              </div>
            ))}
          </div>

          {items.length > 1 && (
            <>
              {activeIndex > 0 && (
                <button
                  type="button"
                  className="carousel-arrow carousel-arrow--left"
                  onClick={() => scrollTo(activeIndex - 1)}
                  aria-label="Önceki fotoğraf"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
              )}
              {activeIndex < items.length - 1 && (
                <button
                  type="button"
                  className="carousel-arrow carousel-arrow--right"
                  onClick={() => scrollTo(activeIndex + 1)}
                  aria-label="Sonraki fotoğraf"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              )}

              <div className="carousel-dots" style={{ marginTop: 14 }}>
                {items.map((item, idx) => (
                  <span
                    key={item.id}
                    className={`carousel-dot ${
                      idx === activeIndex ? 'carousel-dot--active' : ''
                    }`}
                    style={{
                      backgroundColor:
                        idx === activeIndex ? '#D9F1F7' : 'rgba(244, 248, 250, 0.35)',
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
