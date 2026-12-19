import type { ControlScheme, InputState } from '../types';

export type TouchAction = 'up' | 'down' | 'left' | 'right' | 'nitro' | 'drift';

/**
 * InputManager — Yatay mobil ekran için çoklu dokunmatik 4 yön tuşu (varsayılan),
 * sanal joystick, telefon eğimi (DeviceOrientation) ve klavye desteğini yönetir.
 * Aynı anda ↑ + ← + DRIFT veya ↑ + → + NİTRO kombinasyonlarını kayıpsız işler.
 */
export class InputManager {
  private scheme: ControlScheme = 'dpad';
  private tiltSensitivity = 1.0;
  private joystickSensitivity = 1.0;
  private autoThrottle = false;
  private activePointers: Record<TouchAction, Set<number>> = {
    up: new Set(),
    down: new Set(),
    left: new Set(),
    right: new Set(),
    nitro: new Set(),
    drift: new Set(),
  };

  private keys = new Set<string>();
  private joystickSteer = 0;
  private joystickThrottle = 0;
  private joystickActive = false;

  private tiltGamma = 0;
  private tiltBaseline: number | null = null;
  private tiltListening = false;

  private smoothedSteer = 0;
  private resetRequested = false;

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.code);
    if (e.code === 'KeyR') {
      this.resetRequested = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleOrientation = (e: DeviceOrientationEvent) => {
    // Yatay ekranda telefon eğimi beta/gamma eksenine göre okunur
    const angle = window.screen?.orientation?.angle ?? 90;
    const raw = angle === 270 || angle === -90 ? -(e.beta ?? 0) : (e.beta ?? e.gamma ?? 0);
    if (this.tiltBaseline === null) {
      this.tiltBaseline = raw;
    }
    this.tiltGamma = raw - (this.tiltBaseline ?? 0);
  };

  attach(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.disableTilt();
    this.clearAllTouches();
  }

  setControlScheme(
    scheme: ControlScheme,
    tiltSensitivity = 1.0,
    joystickSensitivity = 1.0,
    autoThrottle = false
  ): void {
    this.scheme = scheme;
    this.tiltSensitivity = tiltSensitivity;
    this.joystickSensitivity = joystickSensitivity;
    this.autoThrottle = autoThrottle;
    if (scheme === 'tilt') {
      this.enableTilt();
    } else {
      this.disableTilt();
    }
  }

  calibrateTilt(): void {
    this.tiltBaseline = null;
  }

  private enableTilt(): void {
    if (this.tiltListening) return;
    this.tiltListening = true;
    this.tiltBaseline = null;
    window.addEventListener('deviceorientation', this.handleOrientation, true);
  }

  private disableTilt(): void {
    if (!this.tiltListening) return;
    this.tiltListening = false;
    window.removeEventListener('deviceorientation', this.handleOrientation, true);
  }

  setActionPointer(action: TouchAction, pointerId: number, pressed: boolean): void {
    if (pressed) {
      this.activePointers[action].add(pointerId);
    } else {
      this.activePointers[action].delete(pointerId);
    }
  }

  isActionPressed(action: TouchAction): boolean {
    return this.activePointers[action].size > 0;
  }

  setJoystickVector(x: number, y: number, active: boolean): void {
    this.joystickActive = active;
    this.joystickSteer = active ? Math.max(-1, Math.min(1, x)) : 0;
    this.joystickThrottle = active ? Math.max(-1, Math.min(1, -y)) : 0;
  }

  requestManualReset(): void {
    this.resetRequested = true;
  }

  clearAllTouches(): void {
    (Object.keys(this.activePointers) as TouchAction[]).forEach((k) =>
      this.activePointers[k].clear()
    );
    this.joystickActive = false;
    this.joystickSteer = 0;
    this.joystickThrottle = 0;
  }

  sample(dt: number): InputState {
    const keyUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const keyDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const keyLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const keyRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const keyNitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN');
    const keyDrift = this.keys.has('Space');

    let throttle = keyUp || this.activePointers.up.size > 0 ? 1 : 0;
    let brake = keyDown || this.activePointers.down.size > 0 ? 1 : 0;
    let targetSteer = 0;

    if (keyLeft || this.activePointers.left.size > 0) targetSteer -= 1;
    if (keyRight || this.activePointers.right.size > 0) targetSteer += 1;

    if (this.scheme === 'joystick' && this.joystickActive) {
      targetSteer = Math.max(-1, Math.min(1, this.joystickSteer * this.joystickSensitivity));
      if (this.joystickThrottle >= 0.08) {
        throttle = Math.max(throttle, Math.min(1, this.joystickThrottle * 1.18));
      } else if (this.joystickThrottle <= -0.22) {
        brake = Math.max(brake, Math.min(1, -this.joystickThrottle));
      }
    } else if (this.scheme === 'tilt') {
      // Eğim modunda sağ/sol eğim + ekrandaki gaz/fren butonları
      const normTilt = Math.max(-1, Math.min(1, (this.tiltGamma / 24) * this.tiltSensitivity));
      if (Math.abs(targetSteer) < 0.05) {
        targetSteer = Math.abs(normTilt) < 0.05 ? 0 : normTilt;
      }
      if (throttle === 0 && brake === 0) {
        throttle = 1;
      }
    }

    if (this.autoThrottle && throttle === 0 && brake === 0) {
      throttle = 1;
    }

    // Joystick'te doğrudan analog tepki, yön tuşlarında pürüzsüz rampa geçişi
    const rampRate =
      this.scheme === 'joystick' && this.joystickActive
        ? 18.0
        : targetSteer === 0
          ? 11.5
          : 8.4;
    this.smoothedSteer += (targetSteer - this.smoothedSteer) * Math.min(1, dt * rampRate);
    if (Math.abs(this.smoothedSteer) < 0.01 && targetSteer === 0) {
      this.smoothedSteer = 0;
    }

    const reset = this.resetRequested;
    this.resetRequested = false;

    return {
      throttle,
      brake,
      steer: Math.max(-1, Math.min(1, this.smoothedSteer)),
      handbrake: keyDrift || this.activePointers.drift.size > 0,
      nitro: keyNitro || this.activePointers.nitro.size > 0,
      resetRequested: reset,
    };
  }
}
