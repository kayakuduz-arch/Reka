import { Capacitor, registerPlugin } from '@capacitor/core';

interface RekaOrientationNativePlugin {
  setOrientation(options: { mode: 'landscape' | 'landscape_free' | 'portrait' | 'auto' }): Promise<void>;
}

const RekaOrientation = registerPlugin<RekaOrientationNativePlugin>('RekaOrientation');

/**
 * Oyunu başlangıçta yatay (landscape) açar, ardından hem dikey hem yatay dönüşe serbestçe izin verir.
 */
export async function enterLandscapeAllowBoth(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await RekaOrientation.setOrientation({ mode: 'landscape_free' });
      return;
    } catch {
      // fallback below
    }
  }
  try {
    const orient = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (type: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape');
      window.setTimeout(() => {
        try {
          orient.unlock?.();
        } catch {
          // ignore
        }
      }, 650);
    }
  } catch {
    // ignore
  }
}

export async function lockPortraitOrientation(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await RekaOrientation.setOrientation({ mode: 'portrait' });
      return;
    } catch {
      // fallback below
    }
  }
  try {
    const orient = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (type: string) => Promise<void> })
      | undefined;
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('portrait');
    }
  } catch {
    // ignore
  }
}

/**
 * 3D Bilardo açıldığında ekranı otomatik yataya çevirir (Android native + Web API);
 * çıkıldığında normal dikey kullanıma geri döndürür.
 */
export async function lockLandscapeOrientation(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await RekaOrientation.setOrientation({ mode: 'landscape' });
      return;
    } catch {
      // fallback to web API below
    }
  }
  try {
    const orient = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (type: string) => Promise<void> })
      | undefined;
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape');
    }
  } catch {
    // Bazı tarayıcılar tam ekran olmadan orientation.lock izni vermez; CSS yatay destekler
  }
}

export async function restoreDefaultOrientation(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await RekaOrientation.setOrientation({ mode: 'auto' });
      return;
    } catch {
      // fallback to web API below
    }
  }
  try {
    const orient = window.screen?.orientation as
      | (ScreenOrientation & { unlock?: () => void })
      | undefined;
    if (orient && typeof orient.unlock === 'function') {
      orient.unlock();
    }
  } catch {
    // ignore
  }
}
