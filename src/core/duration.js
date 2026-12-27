import { SECOND, MINUTE, HOUR, MIN_DURATION, MAX_DURATION } from './limits.js';

const inRange = (ms) => (ms >= MIN_DURATION && ms <= MAX_DURATION ? ms : null);

/**
 * Parse human duration strings used in URLs and inputs.
 * Accepts: "25" (minutes), "25m", "90s", "1h", "1h30", "1h30m", "2h15m30s", "10:00", "1:30:00".
 * Returns milliseconds, or null when malformed or outside 1 s – 24 h.
 */
export function parseDuration(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (!s || s.length > 16) return null;

  if (/^\d{1,4}$/.test(s)) return inRange(Number(s) * MINUTE);

  let m = s.match(/^(\d{1,4}):([0-5]\d)$/);
  if (m) return inRange(Number(m[1]) * MINUTE + Number(m[2]) * SECOND);

  m = s.match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
  if (m) return inRange(Number(m[1]) * HOUR + Number(m[2]) * MINUTE + Number(m[3]) * SECOND);

  m = s.match(/^(\d{1,2})h([0-5]?\d)$/);
  if (m) return inRange(Number(m[1]) * HOUR + Number(m[2]) * MINUTE);

  m = s.match(/^(?:(\d{1,2})h)?(?:(\d{1,4})m(?:in)?)?(?:(\d{1,5})s)?$/);
  if (m && (m[1] || m[2] || m[3])) {
    return inRange(Number(m[1] || 0) * HOUR + Number(m[2] || 0) * MINUTE + Number(m[3] || 0) * SECOND);
  }
  return null;
}

/** Compact duration slug for URLs: 25m, 1h30, 90s, 1h, 2m30s. */
export function durationSlug(ms) {
  const total = Math.round(ms / SECOND);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (s) return (h ? h + 'h' : '') + (m || h ? m + 'm' : '') + s + 's';
  if (h) return m ? `${h}h${m}` : `${h}h`;
  return `${m}m`;
}

/** Clock text. Rounds up so 00:00 appears only when time is really up. */
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / SECOND));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const MAX_FIXED_END_AHEAD = 366 * 24 * HOUR;

/**
 * Parse the epoch in /t/<epoch>. Seconds (10 digits) or milliseconds (13 digits).
 * Must fall within a day in the past and a year ahead of `now`.
 */
export function parseEndEpoch(input, now) {
  if (typeof input !== 'string' || !/^\d{9,13}$/.test(input)) return null;
  const ms = input.length >= 12 ? Number(input) : Number(input) * SECOND;
  if (!Number.isSafeInteger(ms)) return null;
  if (ms < now - 24 * HOUR || ms > now + MAX_FIXED_END_AHEAD) return null;
  return ms;
}
