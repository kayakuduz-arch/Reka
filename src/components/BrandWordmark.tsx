interface BrandWordmarkProps {
  size?: 'md' | 'sm';
  centered?: boolean;
  showVersion?: boolean;
}

export function BrandWordmark({
  size = 'md',
  centered = false,
  showVersion = false,
}: BrandWordmarkProps) {
  return (
    <div
      className={`reka-brand ${centered ? 'reka-brand--centered' : ''}`}
      aria-label="Reka"
    >
      <span className="reka-mark" aria-hidden="true">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5.5 18.5V8.5C5.5 6.84315 6.84315 5.5 8.5 5.5H13.5C15.9853 5.5 18 7.51472 18 10C18 12.1636 16.4728 13.9708 14.4366 14.403L18.2 18.5"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9.8" cy="10" r="1.4" fill="#D9F1F7" />
        </svg>
      </span>
      <span
        className={`reka-wordmark ${size === 'sm' ? 'reka-wordmark--sm' : ''}`}
      >
        reka
      </span>
      {showVersion && <span className="reka-version-pill">0.1.5 Lite</span>}
    </div>
  );
}
