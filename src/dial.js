// The Moments disc as SVG, matching the website's dial (460×460 viewBox).
const NS = 'http://www.w3.org/2000/svg';
export const C = 230;
export const R = 164;

export function wedgePath(frac) {
  if (frac <= 0) return '';
  if (frac >= 1) return `M${C} ${C - R} A${R} ${R} 0 1 1 ${C - 0.001} ${C - R} Z`;
  const a = frac * Math.PI * 2;
  return `M${C} ${C} L${C} ${C - R} A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${(C + R * Math.sin(a)).toFixed(2)} ${(C - R * Math.cos(a)).toFixed(2)} Z`;
}

/** Where a pointer is on the dial: 0 up to 60, clockwise from 12 o'clock. */
export function dialAt(x, y, rect) {
  const a = Math.atan2(x - rect.left - rect.width / 2, -(y - rect.top - rect.height / 2));
  return ((a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2)) * 60;
}

/** Follow a drag to a new dial position the short way round, so passing 12 o'clock goes past 60 or below 0. */
export function follow(total, at) {
  return total + (((at - total) % 60) + 90) % 60 - 30;
}

/** Whole minutes the dial can show (1–60). */
export const toMinutes = (total) => Math.max(1, Math.min(60, Math.round(total)));

export function buildDial(doc) {
  const el = (tag, attrs) => {
    const n = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  const svg = el('svg', { viewBox: '0 0 460 460', class: 'moments-dial' });
  svg.append(el('circle', { cx: C, cy: C, r: 226, class: 'moments-rim' }));
  svg.append(el('circle', { cx: C, cy: C, r: 200, class: 'moments-face' }));
  const ticks = el('g', { 'aria-hidden': 'true' });
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30;
    const major = i % 5 === 0;
    const r1 = major ? 176 : 184;
    ticks.append(el('line', {
      x1: (C + Math.sin(a) * r1).toFixed(2), y1: (C - Math.cos(a) * r1).toFixed(2),
      x2: (C + Math.sin(a) * 191).toFixed(2), y2: (C - Math.cos(a) * 191).toFixed(2),
      class: major ? 'moments-major' : 'moments-tick',
    }));
    if (major) {
      const t = el('text', {
        x: (C + Math.sin(a) * 210).toFixed(2), y: (C + 5 - Math.cos(a) * 210).toFixed(2),
        'text-anchor': 'middle', class: 'moments-num',
      });
      t.textContent = String(i);
      ticks.append(t);
    }
  }
  svg.append(ticks);
  svg.append(el('circle', { cx: C, cy: C, r: R, class: 'moments-inner' }));
  const wedge = el('path', { d: '', class: 'moments-wedge' });
  svg.append(wedge);
  svg.append(el('circle', { cx: C, cy: C, r: 12, class: 'moments-hub' }));
  svg.append(el('circle', { cx: C, cy: C, r: 4, class: 'moments-hub-dot' }));
  return { svg, wedge };
}
