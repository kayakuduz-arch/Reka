import type { GraphicsQuality, RaceMode, RacingGameSettings } from '../types';

const SETTINGS_STORAGE_KEY = 'reka_velocity_3d_settings_v1';

export const RACE_MODE_META: Record<
  RaceMode,
  { label: string; shortDesc: string; icon: string }
> = {
  classic: {
    label: 'KLASİK YARIŞ',
    shortDesc: 'Bitiş çizgisine ilk ulaşan kazanır.',
    icon: '🏁',
  },
  checkpoint: {
    label: 'CHECKPOINT RACE',
    shortDesc: 'Süre bitmeden kapılardan geç, her checkpoint ek süre kazandırır.',
    icon: '⏱️',
  },
  elimination: {
    label: 'ELIMINATION',
    shortDesc: 'Her 35 saniyede son sıradaki yarışçı elenir!',
    icon: '💥',
  },
  time_attack: {
    label: 'TIME ATTACK',
    shortDesc: 'En temiz çizgiyle en hızlı tur ve toplam süre mücadelesi.',
    icon: '⚡',
  },
  team: {
    label: 'TEAM RACE',
    shortDesc: 'Mavi vs Kırmızı takım: pilotların bitiş sıralama puanları toplanır.',
    icon: '🛡️',
  },
  knockout: {
    label: 'KNOCKOUT',
    shortDesc: 'Her turun sonunda en son sıradaki yarışçı yarış dışı kalır.',
    icon: '🥊',
  },
  endurance: {
    label: 'ENDURANCE',
    shortDesc: '10–15 dakikalık uzun dayanıklılık ve konsantrasyon maratonu.',
    icon: '🔥',
  },
  drift_race: {
    label: 'DRIFT RACE',
    shortDesc: 'Kontrollü yüksek hızlı drift ustalığı ve bitiş sırası birleşimi.',
    icon: '💨',
  },
};

/**
 * UIManager — Kalıcı oyun ayarları (Varsayılan: Dört Yön Tuşu), mobil FPS adaptif
 * kalite ölçeklendirme, süre formatlayıcılar ve yatay (landscape) ekran kilidini yönetir.
 */
export class UIManager {
  static loadSettings(): RacingGameSettings {
    const defaults: RacingGameSettings = {
      controlScheme: 'dpad', // Varsayılan kontrol: DÖRT YÖN TUŞU
      cameraPreset: 'normal',
      graphicsQuality: 'high',
      targetFps: 60,
      masterVolume: 0.85,
      engineVolume: 0.82,
      musicVolume: 0.42,
      tiltSensitivity: 1.0,
      joystickSensitivity: 1.0,
      autoThrottle: false,
      hapticsEnabled: true,
      showSpeedLines: true,
    };

    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<RacingGameSettings>;
      return { ...defaults, ...parsed };
    } catch {
      return defaults;
    }
  }

  static saveSettings(settings: RacingGameSettings): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  static getPixelRatioForQuality(quality: GraphicsQuality): number {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 960;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2.0);
    switch (quality) {
      case 'low':
        return Math.min(0.85, dpr);
      case 'medium':
        return Math.min(1.05, dpr);
      case 'high':
        return Math.min(isMobile ? 1.25 : 1.5, dpr);
      case 'ultra':
        return Math.min(isMobile ? 1.45 : 1.85, dpr);
    }
  }

  static formatRaceClock(ms: number | null | undefined): string {
    if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--.--';
    const totalSec = Math.max(0, ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const hundredths = Math.floor((totalSec - Math.floor(totalSec)) * 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
  }

  static async tryLockLandscape(): Promise<void> {
    try {
      const scr = window.screen as Screen & {
        orientation?: ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      };
      if (scr.orientation?.lock) {
        await scr.orientation.lock('landscape');
      }
    } catch {
      // Tarayıcı / Android otomatik döndürme kilidi varsa CSS 90° yatay adaptör devreye girer
    }
  }

  static unlockOrientation(): void {
    try {
      const scr = window.screen as Screen & {
        orientation?: ScreenOrientation & { unlock?: () => void };
      };
      scr.orientation?.unlock?.();
    } catch {
      // ignore
    }
  }
}
