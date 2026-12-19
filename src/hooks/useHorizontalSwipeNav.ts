import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useLocation } from 'react-router-dom';

export type SwipeEnterDir = 'from-left' | 'from-right';

interface UseHorizontalSwipeNavOptions {
  enabled?: boolean;
  /** Parmağı sağdan sola (←) çekince — sağdaki sayfaya geç (örn: Ana Menü -> DM veya Yeni Gönderi -> Ana Menü) */
  onSwipeToRightPage?: () => void;
  /** Parmağı soldan sağa (→) çekince — soldaki sayfaya geç (örn: Ana Menü -> Yeni Gönderi veya DM -> Ana Menü) */
  onSwipeToLeftPage?: () => void;
  rightPageLabel?: string;
  leftPageLabel?: string;
}

const AXIS_LOCK_PX = 6;
const DISTANCE_THRESHOLD_PX = 38;
const FAST_FLICK_MIN_PX = 20;
const FAST_FLICK_VELOCITY = 0.16; // px/ms (son ~110ms anlık hız)

function isAlwaysBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [data-no-page-swipe="true"], [role="dialog"], .sheet-backdrop, .reka-modal-backdrop, .story-viewer-overlay'
    )
  );
}

/**
 * İçteki yatay kaydırılabilir alanların (hikâye şeridi, çoklu fotoğraf karuseli, not şeridi vb.)
 * kullanıcının kaydırdığı yönde hâlâ kayacak payı olup olmadığını kontrol eder.
 * Tek fotoğraflı gönderilerde veya şeridin başında/sonunda sayfa geçişine tam izin verir.
 */
function canInnerHorizontalScroll(target: EventTarget | null, dx: number): boolean {
  if (!(target instanceof Element) || dx === 0) return false;
  let node: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  while (node && node !== document.body) {
    if (node.scrollWidth > node.clientWidth + 8) {
      const style = window.getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        if (dx < 0) {
          // Parmağı sola çekerken iç alan sağa doğru daha kayabiliyorsa iç kaydırmaya bırak
          if (node.scrollLeft + node.clientWidth < node.scrollWidth - 4) {
            return true;
          }
        } else {
          // Parmağı sağa çekerken iç alan sola doğru daha kayabiliyorsa iç kaydırmaya bırak
          if (node.scrollLeft > 4) {
            return true;
          }
        }
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function useHorizontalSwipeNav({
  enabled = true,
  onSwipeToRightPage,
  onSwipeToLeftPage,
  rightPageLabel,
  leftPageLabel,
}: UseHorizontalSwipeNavOptions) {
  const location = useLocation();
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingX, setIsDraggingX] = useState(false);

  const onRightRef = useRef(onSwipeToRightPage);
  const onLeftRef = useRef(onSwipeToLeftPage);
  onRightRef.current = onSwipeToRightPage;
  onLeftRef.current = onSwipeToLeftPage;

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const startTargetRef = useRef<EventTarget | null>(null);
  const lockedAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const lastDxRef = useRef<number>(0);
  const hapticFiredRef = useRef<boolean>(false);
  // Son 110ms'lik hareket pencerelerini tutarak anlık kaydırma hızını hassas hesapla
  const samplesRef = useRef<Array<{ x: number; t: number }>>([]);

  const [enterDir, setEnterDir] = useState<SwipeEnterDir | null>(() => {
    const st = location.state as { swipeEnter?: SwipeEnterDir } | null;
    return st?.swipeEnter || null;
  });

  useEffect(() => {
    const st = location.state as { swipeEnter?: SwipeEnterDir } | null;
    if (st?.swipeEnter) {
      setEnterDir(st.swipeEnter);
      const t = window.setTimeout(() => setEnterDir(null), 240);
      return () => window.clearTimeout(t);
    }
    setEnterDir(null);
  }, [location.key, location.state]);

  const resetGesture = useCallback(() => {
    startXRef.current = null;
    startYRef.current = null;
    startTargetRef.current = null;
    lockedAxisRef.current = 'none';
    lastDxRef.current = 0;
    hapticFiredRef.current = false;
    samplesRef.current = [];
    setDragOffsetX(0);
    setIsDraggingX(false);
  }, []);

  /**
   * Ekranın herhangi bir yerinden (sadece kenarlardan değil, orta alandan da)
   * yatay kaydırmanın kesintisiz çalışması için pencere düzeyinde non-passive
   * touchmove dinleyicisi kullanılır; yatay eksen kilitlendiğinde dikey kaydırmayı
   * preventDefault ile durdurarak WebView touchcancel kesintisini engeller.
   */
  useEffect(() => {
    if (!enabled) {
      resetGesture();
      return;
    }

    const handleTouchStart = (e: globalThis.TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (isAlwaysBlockedTarget(e.target)) return;
      const touch = e.touches[0];
      const now = Date.now();
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      startTargetRef.current = e.target;
      lockedAxisRef.current = 'none';
      lastDxRef.current = 0;
      hapticFiredRef.current = false;
      samplesRef.current = [{ x: touch.clientX, t: now }];
    };

    const handleTouchMove = (e: globalThis.TouchEvent) => {
      if (startXRef.current === null || startYRef.current === null) return;
      if (e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      const now = Date.now();
      const dx = touch.clientX - startXRef.current;
      const dy = touch.clientY - startYRef.current;

      const samples = samplesRef.current;
      samples.push({ x: touch.clientX, t: now });
      while (samples.length > 2 && now - samples[0].t > 110) {
        samples.shift();
      }

      if (lockedAxisRef.current === 'y') return;

      if (lockedAxisRef.current === 'none') {
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);
        if (absDx < AXIS_LOCK_PX && absDy < AXIS_LOCK_PX) return;

        // Doğal tek el başparmak yayını ekranın her yerinden yatay olarak algıla
        const isHorizontal =
          (absDx >= AXIS_LOCK_PX && absDx >= absDy * 0.85) ||
          (absDx >= 14 && absDx >= absDy * 0.72);

        if (isHorizontal) {
          if (dx < 0 && !onRightRef.current) {
            lockedAxisRef.current = 'y';
            return;
          }
          if (dx > 0 && !onLeftRef.current) {
            lockedAxisRef.current = 'y';
            return;
          }
          if (canInnerHorizontalScroll(startTargetRef.current, dx)) {
            lockedAxisRef.current = 'y';
            return;
          }
          lockedAxisRef.current = 'x';
          setIsDraggingX(true);
        } else if (absDy >= 16 && absDy > absDx * 1.15) {
          lockedAxisRef.current = 'y';
          return;
        } else {
          return;
        }
      }

      if (dx < 0 && !onRightRef.current) {
        lastDxRef.current = 0;
        setDragOffsetX(0);
        return;
      }
      if (dx > 0 && !onLeftRef.current) {
        lastDxRef.current = 0;
        setDragOffsetX(0);
        return;
      }

      // Yatay geçiş aktifken tarayıcının dikey kaydırma / touchcancel başlatmasını engelle
      if (e.cancelable) {
        e.preventDefault();
      }

      lastDxRef.current = dx;
      if (!hapticFiredRef.current && Math.abs(dx) >= DISTANCE_THRESHOLD_PX) {
        hapticFiredRef.current = true;
        try {
          navigator.vibrate?.(8);
        } catch {
          // ignore
        }
      }
      const damped = Math.max(-108, Math.min(108, Math.round(dx * 0.42)));
      setDragOffsetX(damped);
    };

    const handleTouchEnd = () => {
      if (lockedAxisRef.current !== 'x') {
        resetGesture();
        return;
      }

      const dx = lastDxRef.current;
      const samples = samplesRef.current;
      let recentVelocity = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = Math.max(1, last.t - first.t);
        recentVelocity = Math.abs(last.x - first.x) / dt;
      }

      const triggered =
        Math.abs(dx) >= DISTANCE_THRESHOLD_PX ||
        (Math.abs(dx) >= FAST_FLICK_MIN_PX && recentVelocity >= FAST_FLICK_VELOCITY);

      resetGesture();

      if (!triggered) return;
      if (dx < 0 && onRightRef.current) {
        onRightRef.current();
      } else if (dx > 0 && onLeftRef.current) {
        onLeftRef.current();
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', resetGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', resetGesture);
    };
  }, [enabled, resetGesture]);

  const swipeStyle: CSSProperties | undefined =
    isDraggingX && dragOffsetX !== 0
      ? {
          transform: `translate3d(${dragOffsetX}px, 0, 0)`,
          transition: 'none',
          willChange: 'transform',
        }
      : undefined;

  const swipeClassName = enterDir ? `reka-swipe-enter--${enterDir}` : '';

  const activeHint =
    isDraggingX && Math.abs(dragOffsetX) >= 10
      ? dragOffsetX < 0
        ? rightPageLabel
          ? {
              side: 'right' as const,
              label: rightPageLabel,
              ready: Math.abs(lastDxRef.current) >= DISTANCE_THRESHOLD_PX,
            }
          : null
        : leftPageLabel
          ? {
              side: 'left' as const,
              label: leftPageLabel,
              ready: Math.abs(lastDxRef.current) >= DISTANCE_THRESHOLD_PX,
            }
          : null
      : null;

  return {
    touchHandlers: {},
    swipeStyle,
    swipeClassName,
    activeHint,
  };
}
