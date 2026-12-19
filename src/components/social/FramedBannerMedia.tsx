import { useEffect, useState, type SyntheticEvent } from 'react';
import type { ProfileFrameDef } from '../../services/profileFrames';

interface FramedBannerMediaProps {
  src: string;
  alt?: string;
  frame?: ProfileFrameDef | null;
  className?: string;
}

/**
 * Banner fotoğrafını veya hareketli GIF'ini seçili banner çerçevesinin
 * gerçek iç pencere ölçülerine (innerInset) göre otomatik ölçeklendirir ve sığdırır.
 *
 * - Çerçeve yoksa: normal tam alan `object-fit: cover`.
 * - Çerçeve varsa: medya çerçevenin iç penceresine konumlandırılır; böylece
 *   çerçeve kenarlıkları fotoğrafın/GIF'in üst, alt veya yanlarını örtüp kesmez.
 * - Görsel oranı iç pencereye yakınsa (<= 1.32x, örn. banner kırpılmış fotoğraf):
 *   tam pencereye eksiksiz sığdırılır.
 * - Görsel daha dikey/dar oranlıysa (örn. 16:9 veya 4:3 GIF):
 *   arka planda yumuşak renkli bulanık dolgu + önde kesilmeden tam sığan (`contain`)
 *   net görüntü gösterilir; hiçbir kenar kesilmez, yüzler/şekiller esnemez.
 */
export function FramedBannerMedia({
  src,
  alt = '',
  frame,
  className = 'reka-profile-banner-img',
}: FramedBannerMediaProps) {
  const [naturalAspect, setNaturalAspect] = useState<number | null>(null);

  useEffect(() => {
    setNaturalAspect(null);
  }, [src]);

  const inset = frame?.innerInset;
  const hasInset = Boolean(
    inset &&
      (inset.top > 0 || inset.right > 0 || inset.bottom > 0 || inset.left > 0)
  );

  if (!hasInset || !inset) {
    return <img src={src} alt={alt} className={className} />;
  }

  const innerW = Math.max(20, 100 - inset.left - inset.right);
  const innerH = Math.max(20, 100 - inset.top - inset.bottom);
  const frameOuterAspect =
    frame && frame.width > 0 && frame.height > 0
      ? frame.width / frame.height
      : 2109 / 745;
  const innerAspect = frameOuterAspect * (innerW / innerH);

  // Görsel oranı iç pencereye göre çok daha darsa (örn. 16:9 / 4:3 / 1:1 GIF veya fotoğraf)
  // esnetmek yerine yumuşak ambiyans arka plan + eksiksiz contain uygula.
  const needsAmbientContain =
    naturalAspect !== null && innerAspect / naturalAspect > 1.32;

  const handleLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalAspect(img.naturalWidth / img.naturalHeight);
    }
  };

  return (
    <div
      className="reka-framed-banner-viewport"
      style={{
        top: `${inset.top}%`,
        right: `${inset.right}%`,
        bottom: `${inset.bottom}%`,
        left: `${inset.left}%`,
      }}
    >
      {needsAmbientContain && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          className="reka-framed-banner-backdrop"
          draggable={false}
        />
      )}
      <img
        src={src}
        alt={alt}
        onLoad={handleLoad}
        className={`reka-framed-banner-media ${
          needsAmbientContain
            ? 'reka-framed-banner-media--contain'
            : 'reka-framed-banner-media--fit'
        }`}
        draggable={false}
      />
    </div>
  );
}
