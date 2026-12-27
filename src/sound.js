/**
 * Gentle chime made with Web Audio, so there is nothing to download.
 * Browsers only allow audio after a user gesture in each tab, so every participant
 * has to unlock it themselves; the UI offers an explicit button for that.
 */
export class Chime {
  constructor() {
    this.ctx = null;
  }

  get supported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  get unlocked() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Call from inside a user gesture. */
  unlock() {
    if (!this.supported) return Promise.resolve(false);
    try {
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      return this.ctx.resume().then(() => this.unlocked, () => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  play({ quiet = false } = {}) {
    const ctx = this.ctx;
    if (!ctx) return false;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    const notes = quiet ? [659.25] : [523.25, 659.25, 783.99];
    const peak = quiet ? 0.06 : 0.14;
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime + 0.05 + i * 0.32;
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.8);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.85);
    });
    return true;
  }
}
