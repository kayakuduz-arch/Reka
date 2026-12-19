import {
  formatUnoCardName,
  getUnoCardShortLabel,
  getUnoColorIndicator,
} from './unoEngine';
import type { UnoCard } from './types';

interface UnoCardViewProps {
  card?: UnoCard | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

function WildCenterGraphic({ isPlusFour }: { isPlusFour: boolean }) {
  if (isPlusFour) {
    return (
      <svg
        className="reka-uno-card-art-svg"
        viewBox="0 0 64 68"
        fill="none"
        aria-hidden="true"
        style={{ filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.55))' }}
      >
        <rect
          x="5"
          y="22"
          width="21"
          height="32"
          rx="4.5"
          fill="#1b80f5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          transform="rotate(-14 15 38)"
        />
        <rect
          x="16"
          y="13"
          width="21"
          height="32"
          rx="4.5"
          fill="#3cc92a"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          transform="rotate(-5 26 29)"
        />
        <rect
          x="27"
          y="19"
          width="21"
          height="32"
          rx="4.5"
          fill="#f22b23"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          transform="rotate(6 37 35)"
        />
        <rect
          x="36"
          y="10"
          width="21"
          height="32"
          rx="4.5"
          fill="#ffd91a"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          transform="rotate(15 46 26)"
        />
      </svg>
    );
  }
  return (
    <svg
      className="reka-uno-card-art-svg"
      viewBox="0 0 62 62"
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.58))' }}
    >
      <circle cx="31" cy="31" r="26" fill="#FFFFFF" />
      <path d="M31 7 A24 24 0 0 1 55 31 L31 31 Z" fill="#f22b23" />
      <path d="M55 31 A24 24 0 0 1 31 55 L31 31 Z" fill="#1b80f5" />
      <path d="M31 55 A24 24 0 0 1 7 31 L31 31 Z" fill="#3cc92a" />
      <path d="M7 31 A24 24 0 0 1 31 7 L31 31 Z" fill="#ffd91a" />
      <circle cx="31" cy="31" r="24" stroke="#FFFFFF" strokeWidth="2.5" />
      <circle cx="31" cy="31" r="8" fill="#181d25" stroke="#FFFFFF" strokeWidth="2" />
    </svg>
  );
}

function DrawTwoCenterGraphic() {
  return (
    <svg
      className="reka-uno-card-art-svg"
      viewBox="0 0 54 58"
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(2px 3px 2px rgba(0,0,0,0.48))' }}
    >
      <rect
        x="7"
        y="19"
        width="23"
        height="33"
        rx="5"
        fill="#FFFFFF"
        stroke="#182028"
        strokeWidth="2.2"
        transform="rotate(-11 18 35)"
      />
      <rect
        x="22"
        y="7"
        width="23"
        height="33"
        rx="5"
        fill="#FFFFFF"
        stroke="#182028"
        strokeWidth="2.2"
        transform="rotate(9 33 23)"
      />
    </svg>
  );
}

function SkipCenterGraphic() {
  return (
    <svg
      className="reka-uno-card-art-svg"
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(2px 3px 1px rgba(0,0,0,0.52))' }}
    >
      <circle cx="28" cy="28" r="19" stroke="#FFFFFF" strokeWidth="7.5" />
      <line x1="15" y1="41" x2="41" y2="15" stroke="#FFFFFF" strokeWidth="7.5" strokeLinecap="round" />
    </svg>
  );
}

function ReverseCenterGraphic() {
  return (
    <svg
      className="reka-uno-card-art-svg"
      viewBox="0 0 58 58"
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(2px 3px 1px rgba(0,0,0,0.52))' }}
    >
      <path
        d="M17 24 C17 16 25 12 34 15 L37 16"
        stroke="#FFFFFF"
        strokeWidth="6.2"
        strokeLinecap="round"
      />
      <polygon points="34,7 47,17 32,23" fill="#FFFFFF" />
      <path
        d="M41 34 C41 42 33 46 24 43 L21 42"
        stroke="#FFFFFF"
        strokeWidth="6.2"
        strokeLinecap="round"
      />
      <polygon points="24,51 11,41 26,35" fill="#FFFFFF" />
    </svg>
  );
}

export function UnoCardView({
  card,
  faceDown = false,
  size = 'md',
  className = '',
}: UnoCardViewProps) {
  if (faceDown || !card) {
    return (
      <div
        className={`reka-uno-card reka-uno-card--${size} reka-uno-card--back ${className}`}
        aria-label="Kapalı UNO kartı"
      >
        <div className="reka-uno-card-gloss" aria-hidden="true" />
        <div className="reka-uno-card-oval reka-uno-card-oval--back" />
        <span className="reka-uno-card-back-logo">UNO</span>
      </div>
    );
  }

  const shortVal = getUnoCardShortLabel(card);
  const cb = getUnoColorIndicator(card.color);
  const cbTag = `${cb.symbol}${cb.letter}`;

  return (
    <div
      className={`reka-uno-card reka-uno-card--${size} reka-uno-card--${card.color} ${className}`}
      aria-label={`${formatUnoCardName(card)} (${cb.label} ${cb.symbol})`}
    >
      <div className="reka-uno-card-gloss" aria-hidden="true" />
      <div className={`reka-uno-card-oval ${card.color === 'wild' ? 'reka-uno-card-oval--wild' : ''}`} />

      {/* Sol üst köşe (değer + renk körlüğü sembol/harf) */}
      <div className="reka-uno-card-corner reka-uno-card-corner--tl">
        <span className="reka-uno-card-corner-val">{shortVal}</span>
        <span className="reka-uno-card-corner-cb">{cbTag}</span>
      </div>

      {/* Orta büyük sayı veya aksiyon simgesi */}
      <div className="reka-uno-card-center">
        {card.kind === 'wild' ? (
          <WildCenterGraphic isPlusFour={false} />
        ) : card.kind === 'wild4' ? (
          <WildCenterGraphic isPlusFour={true} />
        ) : card.kind === 'draw2' ? (
          <DrawTwoCenterGraphic />
        ) : card.kind === 'skip' ? (
          <SkipCenterGraphic />
        ) : card.kind === 'reverse' ? (
          <ReverseCenterGraphic />
        ) : (
          <span className="reka-uno-card-num-glyph">{shortVal}</span>
        )}
      </div>

      {/* Sağ alt köşe */}
      <div className="reka-uno-card-corner reka-uno-card-corner--br">
        <span className="reka-uno-card-corner-val">{shortVal}</span>
        <span className="reka-uno-card-corner-cb">{cbTag}</span>
      </div>
    </div>
  );
}
