import { ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AspectRatioOption } from '../../types/social';
import { cropImageToBlob } from '../../utils/socialUtils';
import { Button } from '../Button';
import { BottomSheet } from './BottomSheet';

type CropAspect = AspectRatioOption | '9:16' | 'banner';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string | null;
  aspect?: CropAspect;
  allowAspectSwitch?: boolean;
  title?: string;
  onClose: () => void;
  onConfirm: (croppedBlob: Blob, chosenAspect: CropAspect) => void;
}

export function ImageCropModal({
  open,
  imageSrc,
  aspect = '1:1',
  allowAspectSwitch = false,
  title = 'Fotoğrafı kırp ve konumlandır',
  onClose,
  onConfirm,
}: ImageCropModalProps) {
  const [selectedAspect, setSelectedAspect] = useState<CropAspect>(aspect);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedAspect(aspect);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    }
  }, [open, aspect, imageSrc]);

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );

  if (!open || !imageSrc) return null;

  const previewAspectRatio =
    selectedAspect === '1:1'
      ? '1 / 1'
      : selectedAspect === '4:5'
        ? '4 / 5'
        : selectedAspect === '9:16'
          ? '9 / 16'
          : selectedAspect === 'banner'
            ? '16 / 6'
            : '4 / 3';

  const handleConfirm = async () => {
    setProcessing(true);
    try {
      const blob = await cropImageToBlob(imageSrc, {
        aspect: selectedAspect,
        zoom,
        offsetX,
        offsetY,
      });
      onConfirm(blob, selectedAspect);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      {allowAspectSwitch && (
        <div className="chip-row" role="group" aria-label="Görsel oranı">
          {(
            [
              { id: '1:1', label: '1:1 Kare' },
              { id: '4:5', label: '4:5 Dikey' },
              { id: 'original', label: 'Özgün' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip-btn ${
                selectedAspect === opt.id ? 'chip-btn--active' : ''
              }`}
              onClick={() => setSelectedAspect(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <div
        style={{
          width: '100%',
          maxHeight: 340,
          aspectRatio: previewAspectRatio,
          margin: '0 auto',
          borderRadius: 16,
          overflow: 'hidden',
          position: 'relative',
          backgroundColor: '#C7E3EA',
          border: '1.5px solid var(--mecnun-pale-sky)',
          touchAction: 'none',
          cursor: 'grab',
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            ox: offsetX,
            oy: offsetY,
          };
        }}
        onPointerMove={(e) => {
          if (!dragStartRef.current) return;
          const dx = (e.clientX - dragStartRef.current.x) * 0.25;
          const dy = (e.clientY - dragStartRef.current.y) * 0.25;
          setOffsetX(Math.max(-50, Math.min(50, dragStartRef.current.ox + dx)));
          setOffsetY(Math.max(-50, Math.min(50, dragStartRef.current.oy + dy)));
        }}
        onPointerUp={() => {
          dragStartRef.current = null;
        }}
      >
        <img
          src={imageSrc}
          alt="Kırpma önizlemesi"
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: selectedAspect === 'original' ? 'contain' : 'cover',
            transform: `scale(${zoom}) translate(${offsetX * 0.45}%, ${offsetY * 0.45}%)`,
            transformOrigin: 'center center',
            userSelect: 'none',
          }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label
          htmlFor="crop-zoom-slider"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.84rem',
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ZoomIn size={16} aria-hidden="true" /> Yakınlaştırma
          </span>
          <span>{Math.round(zoom * 100)}%</span>
        </label>
        <input
          id="crop-zoom-slider"
          type="range"
          min={1}
          max={2.6}
          step={0.05}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ width: '100%', accentColor: '#5F6D78' }}
        />
        <span className="field-hint">
          Konumlandırmak için görseli parmağınla veya fareyle sürükle.
        </span>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <Button variant="secondary" onClick={onClose} disabled={processing}>
          Vazgeç
        </Button>
        <Button
          variant="primary"
          onClick={handleConfirm}
          loading={processing}
          loadingText="Hazırlanıyor..."
        >
          Uygula
        </Button>
      </div>
    </BottomSheet>
  );
}
