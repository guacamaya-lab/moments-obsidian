import {
  MIN_DURATION, MAX_DURATION, MAX_ADD, MINUTE, DEFAULT_DURATION, LABEL_MAX, COLORS, DEFAULT_COLOR,
} from './limits.js';

/**
 * Timer state, identical for solo timers and rooms.
 * status: 'ready' (set, not started) | 'running' | 'paused'.
 * A running timer whose endsAt has passed is finished; see isFinished().
 * remaining is authoritative only when not running; endsAt only when running.
 */
export function createTimer({ duration = DEFAULT_DURATION, label = '', color = DEFAULT_COLOR } = {}) {
  return {
    duration,
    remaining: duration,
    endsAt: null,
    status: 'ready',
    label: sanitizeLabel(label),
    color: COLORS.includes(color) ? color : DEFAULT_COLOR,
    rev: 0,
    updatedAt: 0,
  };
}

export const remainingAt = (state, now) =>
  state.status === 'running' ? Math.max(0, state.endsAt - now) : Math.max(0, state.remaining);

export const isFinished = (state, now) => state.status === 'running' && state.endsAt <= now;

export const isTicking = (state, now) => state.status === 'running' && state.endsAt > now;

// Control, zero-width and bidi-override characters.
const INVISIBLE = new RegExp(
  '[' + [[0x00, 0x1f], [0x7f, 0x9f], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]]
    .map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']',
  'g',
);

export function sanitizeLabel(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .normalize('NFC')
    .replace(INVISIBLE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, LABEL_MAX).join('');
}

export class CommandError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const isDuration = (v) => Number.isInteger(v) && v >= MIN_DURATION && v <= MAX_DURATION;

/**
 * Validate and normalize a command payload. Only known fields survive.
 * Throws CommandError for invalid input.
 */
export function normalizeCommand(cmd) {
  if (!cmd || typeof cmd !== 'object') throw new CommandError('bad_command', 'Command must be an object');
  switch (cmd.op) {
    case 'start':
    case 'pause':
    case 'reset':
      return { op: cmd.op };
    case 'set':
      if (!isDuration(cmd.duration)) throw new CommandError('bad_duration', 'Duration must be 1 second to 24 hours');
      return { op: 'set', duration: cmd.duration, autostart: cmd.autostart === true };
    case 'add': {
      const ms = cmd.ms === undefined ? MINUTE : cmd.ms;
      if (!Number.isInteger(ms) || ms < 1000 || ms > MAX_ADD) throw new CommandError('bad_duration', 'Can add 1 second to 1 hour');
      return { op: 'add', ms };
    }
    case 'label':
      if (typeof cmd.label !== 'string' || cmd.label.length > LABEL_MAX * 4) throw new CommandError('bad_label', 'Label is too long');
      return { op: 'label', label: sanitizeLabel(cmd.label) };
    case 'color':
      if (!COLORS.includes(cmd.color)) throw new CommandError('bad_color', 'Unknown color');
      return { op: 'color', color: cmd.color };
    default:
      throw new CommandError('bad_op', 'Unknown command');
  }
}

/**
 * Apply a normalized command at time `now`. Pure.
 * Returns { state, changed }. Unchanged commands (e.g. start while running)
 * keep the same revision, so repeated or concurrent explicit commands converge.
 */
export function applyCommand(state, cmd, now) {
  const next = { ...state };
  switch (cmd.op) {
    case 'set':
      next.duration = cmd.duration;
      next.remaining = cmd.duration;
      next.status = cmd.autostart ? 'running' : 'ready';
      next.endsAt = cmd.autostart ? now + cmd.duration : null;
      break;
    case 'start': {
      if (isTicking(state, now)) return { state, changed: false };
      let rem = state.status === 'running' ? 0 : state.remaining;
      if (rem <= 0) rem = state.duration;
      next.status = 'running';
      next.remaining = rem;
      next.endsAt = now + rem;
      break;
    }
    case 'pause':
      if (!isTicking(state, now)) return { state, changed: false };
      next.status = 'paused';
      next.remaining = state.endsAt - now;
      next.endsAt = null;
      break;
    case 'reset':
      if (state.status === 'ready' && state.remaining === state.duration) return { state, changed: false };
      next.status = 'ready';
      next.remaining = state.duration;
      next.endsAt = null;
      break;
    case 'add':
      if (state.status === 'running') {
        const base = Math.max(state.endsAt, now);
        next.endsAt = Math.min(base + cmd.ms, now + MAX_DURATION);
        next.remaining = next.endsAt - now;
        next.duration = Math.max(state.duration, next.remaining);
      } else {
        next.remaining = Math.min(state.remaining + cmd.ms, MAX_DURATION);
        next.duration = Math.max(state.duration, next.remaining);
      }
      break;
    case 'label':
      if (state.label === cmd.label) return { state, changed: false };
      next.label = cmd.label;
      break;
    case 'color':
      if (state.color === cmd.color) return { state, changed: false };
      next.color = cmd.color;
      break;
    default:
      throw new CommandError('bad_op', 'Unknown command');
  }
  next.rev = state.rev + 1;
  next.updatedAt = now;
  return { state: next, changed: true };
}

/** Check a state object received from storage or the network. */
export function isTimerState(s) {
  return !!s && typeof s === 'object'
    && Number.isInteger(s.duration) && s.duration >= MIN_DURATION && s.duration <= MAX_DURATION
    && Number.isFinite(s.remaining)
    && ['ready', 'running', 'paused'].includes(s.status)
    && (s.status !== 'running' || Number.isFinite(s.endsAt))
    && typeof s.label === 'string'
    && COLORS.includes(s.color)
    && Number.isInteger(s.rev) && s.rev >= 0;
}
