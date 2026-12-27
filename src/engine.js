import {
  createTimer, applyCommand, normalizeCommand, isTimerState, remainingAt, isFinished, isTicking,
  formatClock, sanitizeLabel, MINUTE, MAX_DURATION,
} from './core/index.js';

/** A finish older than this (e.g. the computer was asleep) is shown quietly: no chime, no notice. */
export const QUIET_AFTER = MINUTE;

/** A saved timer that is safe to use, or null. Stricter than isTimerState: times must also be in range. */
export function restoreState(s, now) {
  if (!isTimerState(s)) return null;
  if (s.remaining < 0 || s.remaining > MAX_DURATION) return null;
  if (s.status === 'running' && s.endsAt > now + MAX_DURATION) return null;
  return { ...s, label: sanitizeLabel(s.label) };
}

/**
 * One local timer for the plugin. Pure logic plus a clock, so it can be tested without Obsidian.
 * Uses the same state machine and commands as the Moments website.
 */
export class Engine {
  /**
   * @param {{ state?: object, duration?: number, color?: string, now?: () => number,
   *           onChange?: (state: object) => void, onFinish?: (state: object, quiet: boolean) => void }} opts
   */
  constructor({ state, duration, color, now = Date.now, onChange = () => {}, onFinish = () => {} } = {}) {
    this.now = now;
    this.onChange = onChange;
    this.onFinish = onFinish;
    this.state = restoreState(state, now()) ?? createTimer({ duration, color });
    // Already over when loaded: it was announced before a reload, or ended while Obsidian was closed.
    this.announced = isFinished(this.state, now()) ? this.state.endsAt : null;
  }

  /** Apply a command ({ op: 'start' } etc.). Returns true when the state changed. */
  act(cmd) {
    const { state, changed } = applyCommand(this.state, normalizeCommand(cmd), this.now());
    if (!changed) return false;
    this.state = state;
    this.onChange(state);
    return true;
  }

  /** Start if not ticking, pause if ticking. A finished timer restarts. */
  toggle() {
    return this.act({ op: isTicking(this.state, this.now()) ? 'pause' : 'start' });
  }

  /** Set a new duration; a running timer keeps running with the new time. */
  setDuration(ms, { start = false } = {}) {
    const keep = isTicking(this.state, this.now());
    return this.act({ op: 'set', duration: ms, autostart: start || keep });
  }

  /** Use a new default length, unless the timer was started or is paused. */
  setDefault(ms) {
    const st = this.state;
    if (st.status !== 'ready' || st.remaining !== st.duration) return false;
    return this.setDuration(ms);
  }

  /** Call often (a few times a second). Fires onFinish once per finish. */
  tick() {
    const now = this.now();
    if (!isFinished(this.state, now) || this.announced === this.state.endsAt) return;
    this.announced = this.state.endsAt;
    this.onFinish(this.state, now - this.state.endsAt > QUIET_AFTER);
  }

  view() {
    const now = this.now();
    const st = this.state;
    const rem = remainingAt(st, now);
    const finished = isFinished(st, now);
    const ticking = isTicking(st, now);
    // Dial shows up to 60 minutes; longer timers use their own length as the full circle.
    const scale = Math.max(60 * MINUTE, st.duration);
    return {
      state: st,
      remaining: rem,
      clock: formatClock(rem),
      frac: Math.min(1, rem / scale),
      long: scale > 60 * MINUTE,
      finished,
      ticking,
      status: finished ? 'done' : ticking ? 'running' : st.status,
    };
  }
}
