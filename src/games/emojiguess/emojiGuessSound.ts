class EmojiGuessSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getCtx(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.1, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playPop() {
    this.tone(660, 0.07, 'sine', 0.09, 0);
  }

  playSendEmojis() {
    this.tone(523.25, 0.1, 'triangle', 0.11, 0);
    this.tone(783.99, 0.16, 'triangle', 0.12, 0.08);
  }

  playCorrect() {
    this.tone(587.33, 0.11, 'triangle', 0.13, 0);
    this.tone(880, 0.14, 'triangle', 0.14, 0.09);
    this.tone(1174.66, 0.24, 'sine', 0.13, 0.18);
  }

  playTick() {
    this.tone(840, 0.05, 'sine', 0.05, 0);
  }

  playTurnReveal() {
    this.tone(440, 0.14, 'triangle', 0.11, 0);
    this.tone(554.37, 0.14, 'triangle', 0.11, 0.1);
    this.tone(659.25, 0.24, 'sine', 0.11, 0.2);
  }

  playVictory() {
    this.tone(523.25, 0.14, 'triangle', 0.13, 0);
    this.tone(659.25, 0.14, 'triangle', 0.13, 0.11);
    this.tone(783.99, 0.16, 'triangle', 0.14, 0.22);
    this.tone(1046.5, 0.4, 'sine', 0.15, 0.34);
  }
}

export const emojiGuessSound = new EmojiGuessSoundEngine();
