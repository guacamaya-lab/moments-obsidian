/** A chime this many milliseconds late is worse than none. */
const LATE = 5000;

/**
 * Gentle chime made with Web Audio, so there is nothing to download.
 * Browsers only allow audio after a user gesture, and count gestures per window,
 * so the audio belongs to the window that was used (the main one or a popout).
 */
export class Chime {
  constructor() {
    this.ctx = null;
    this.win = null;
  }

  get unlocked() {
    return !!this.ctx && !this.win.closed && this.ctx.state === 'running';
  }

  /** Call from inside a user gesture, with the window it happened in. */
  unlock(win = window) {
    if (this.unlocked) return Promise.resolve(true);
    const Audio = win.AudioContext || win.webkitAudioContext;
    if (!Audio) return Promise.resolve(false);
    try {
      if (this.win !== win) this.close();
      this.win = win;
      this.ctx ??= new Audio();
      return this.ctx.resume().then(() => this.unlocked, () => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  /** Release the audio device. A later unlock() starts again. */
  close() {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.win = null;
  }

  play({ quiet = false } = {}) {
    // The popout that had the audio was closed: use the main window instead.
    if (this.win?.closed) this.unlock();
    const ctx = this.ctx;
    if (!ctx) return false;
    if (ctx.state === 'running') this.ring(ctx, quiet);
    else {
      // Audio can be asleep or still locked. Skip the chime if it only wakes much later.
      const asked = Date.now();
      ctx.resume().then(() => Date.now() - asked < LATE && this.ring(ctx, quiet), () => {});
    }
    return true;
  }

  ring(ctx, quiet) {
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
  }
}
