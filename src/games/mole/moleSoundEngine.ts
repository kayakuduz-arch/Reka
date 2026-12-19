// ============================================================================
// REKA "KÖSTEBEK KİM?" — PROSEDÜREL WEB AUDIO SES MOTORU
// ============================================================================

class MoleSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playRoleReveal(isMole: boolean) {
    if (isMole) {
      this.playTone(220, 0.25, 'triangle', 0.14, 0);
      this.playTone(196, 0.35, 'sawtooth', 0.08, 0.14);
      this.playTone(165, 0.45, 'triangle', 0.12, 0.28);
    } else {
      this.playTone(523.25, 0.16, 'sine', 0.11, 0);
      this.playTone(659.25, 0.22, 'sine', 0.12, 0.1);
      this.playTone(783.99, 0.3, 'triangle', 0.1, 0.2);
    }
  }

  playClueSubmit() {
    this.playTone(587.33, 0.11, 'sine', 0.1, 0);
    this.playTone(880, 0.16, 'sine', 0.09, 0.07);
  }

  playYourTurn() {
    this.playTone(659.25, 0.12, 'triangle', 0.11, 0);
    this.playTone(987.77, 0.2, 'triangle', 0.11, 0.1);
  }

  playVoteCast() {
    this.playTone(440, 0.1, 'triangle', 0.12, 0);
    this.playTone(330, 0.14, 'sine', 0.1, 0.08);
  }

  playMoleCaught() {
    this.playTone(311.13, 0.18, 'sawtooth', 0.1, 0);
    this.playTone(466.16, 0.18, 'sawtooth', 0.1, 0.16);
    this.playTone(622.25, 0.36, 'triangle', 0.14, 0.32);
  }

  playTick() {
    this.playTone(820, 0.05, 'sine', 0.05, 0);
  }

  playVictory(didWin: boolean) {
    if (didWin) {
      this.playTone(523.25, 0.15, 'triangle', 0.13, 0);
      this.playTone(659.25, 0.15, 'triangle', 0.13, 0.12);
      this.playTone(783.99, 0.18, 'triangle', 0.14, 0.24);
      this.playTone(1046.5, 0.42, 'sine', 0.15, 0.38);
    } else {
      this.playTone(392, 0.2, 'triangle', 0.1, 0);
      this.playTone(349.23, 0.22, 'triangle', 0.1, 0.16);
      this.playTone(293.66, 0.38, 'sine', 0.1, 0.32);
    }
  }
}

export const moleSoundEngine = new MoleSoundEngine();
