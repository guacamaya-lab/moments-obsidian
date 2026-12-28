import { ItemView, setIcon } from 'obsidian';
import { MINUTE, SECOND } from './core/index.js';
import { buildDial, wedgePath, dialAt, follow, toMinutes } from './dial.js';

export const VIEW_TYPE = 'moments-timer';
/** Pixels the pointer must move before it changes a timer that was already started. */
const DRAG_MIN = 5;
export const PRESETS = [5, 10, 15, 25, 45, 60];

const STATUS = { ready: 'Ready', running: 'In progress', paused: 'Paused', done: "Time's up" };

/** The sidebar panel: disc, time, label and controls. It only draws the plugin's timer and sends commands. */
export class MomentsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.preview = null; // minutes while dragging the disc or using its keys
    this.keyTimer = null; // set while a key change waits to be applied
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return 'Moments'; }
  getIcon() { return 'timer'; }

  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass('moments');
    const doc = root.ownerDocument;

    const top = root.createDiv({ cls: 'moments-top' });
    const { svg, wedge } = buildDial(doc);
    svg.setAttribute('role', 'slider');
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('aria-label', 'Timer length in minutes. Drag or use arrow keys.');
    svg.setAttribute('aria-valuemin', '1');
    svg.setAttribute('aria-valuemax', '60');
    top.append(svg);
    this.dial = svg;
    this.wedge = wedge;

    const side = top.createDiv({ cls: 'moments-side' });
    this.statusEl = side.createDiv({ cls: 'moments-status' });
    this.clockEl = side.createDiv({ cls: 'moments-clock', attr: { role: 'timer', 'aria-live': 'off' } });
    const actions = side.createDiv({ cls: 'moments-actions' });
    this.startBtn = actions.createEl('button', { cls: 'moments-start mod-cta' });
    this.startBtn.addEventListener('click', () => this.plugin.toggle());
    this.addBtn = actions.createEl('button', { cls: 'moments-add', text: '+1 min', attr: { 'aria-label': 'Add one minute' } });
    this.addBtn.addEventListener('click', () => this.plugin.act({ op: 'add', ms: MINUTE }));
    this.resetBtn = actions.createEl('button', { cls: 'moments-reset clickable-icon', attr: { 'aria-label': 'Reset' } });
    setIcon(this.resetBtn, 'rotate-ccw');
    this.resetBtn.addEventListener('click', () => this.plugin.act({ op: 'reset' }));

    this.labelEl = root.createEl('input', {
      cls: 'moments-label',
      attr: { type: 'text', maxlength: '80', placeholder: 'What is this time for?', 'aria-label': 'Timer label' },
    });
    this.labelEl.addEventListener('change', () => this.plugin.act({ op: 'label', label: this.labelEl.value }));
    this.labelEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.labelEl.blur();
    });

    const presets = root.createDiv({ cls: 'moments-presets', attr: { role: 'group', 'aria-label': 'Quick times' } });
    this.presetBtns = PRESETS.map((m) => {
      const b = presets.createEl('button', { cls: 'moments-preset', text: `${m} min` });
      b.addEventListener('click', () => this.plugin.setDuration(m * MINUTE));
      return { m, b };
    });

    this.bindDial();
    this.render();
  }

  async onClose() {
    this.cancelKeys();
    this.contentEl.empty();
  }

  /** Drop a key change that hasn't been applied yet. */
  cancelKeys() {
    if (this.keyTimer === null) return;
    window.clearTimeout(this.keyTimer);
    this.keyTimer = null;
    this.preview = null;
  }

  /** Apply a waiting key change now. */
  applyKeys() {
    if (this.keyTimer === null) return;
    const m = this.preview;
    this.cancelKeys();
    if (m) this.plugin.setDuration(m * MINUTE);
  }

  bindDial() {
    const dial = this.dial;
    let drag = null;
    dial.addEventListener('pointerdown', (e) => {
      if (drag || e.button > 0) return;
      e.preventDefault();
      this.cancelKeys();
      dial.setPointerCapture(e.pointerId);
      dial.focus({ preventScroll: true });
      const total = dialAt(e.clientX, e.clientY, dial.getBoundingClientRect());
      // A stray click must not change a timer in progress; dragging still does.
      const waiting = ['running', 'paused'].includes(this.plugin.engine.view().status);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, total, waiting };
      if (waiting) return;
      this.preview = toMinutes(total);
      this.render();
    });
    dial.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.waiting && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_MIN) return;
      drag.waiting = false;
      drag.total = follow(drag.total, dialAt(e.clientX, e.clientY, dial.getBoundingClientRect()));
      this.preview = toMinutes(drag.total);
      this.render();
    });
    const end = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      drag = null;
      const m = this.preview;
      this.preview = null;
      if (e.type === 'pointerup' && m) this.plugin.setDuration(m * MINUTE);
      this.render();
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', end);
    dial.addEventListener('lostpointercapture', end);
    dial.addEventListener('keydown', (e) => {
      if (drag || e.ctrlKey || e.metaKey || e.altKey) return;
      const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };
      const cur = this.preview ?? Math.max(1, Math.round(this.plugin.engine.state.duration / MINUTE));
      let m;
      if (e.key in steps) m = cur + steps[e.key];
      else if (e.key === 'Home') m = 1;
      else if (e.key === 'End') m = 60;
      else return;
      e.preventDefault();
      this.preview = Math.max(1, Math.min(60, m));
      this.render();
      // Key repeats become one command.
      window.clearTimeout(this.keyTimer);
      this.keyTimer = window.setTimeout(() => this.applyKeys(), 500);
    });
  }

  render() {
    if (!this.wedge) return;
    const v = this.plugin.engine.view();
    const st = v.state;
    const root = this.contentEl;
    root.dataset.color = st.color;
    root.toggleClass('is-done', v.finished);
    root.toggleClass('is-long', v.long && this.preview == null);
    root.toggleClass('no-digits', !this.plugin.settings.showDigits);

    const frac = this.preview != null ? this.preview / 60 : v.frac;
    this.wedge.setAttribute('d', wedgePath(frac));
    const shown = this.preview != null ? `${String(this.preview).padStart(2, '0')}:00` : v.clock;
    if (this.clockEl.textContent !== shown) this.clockEl.textContent = shown;
    this.statusEl.textContent = st.label ? `${STATUS[v.status]} · ${st.label}` : STATUS[v.status];
    const mins = this.preview ?? Math.round(st.duration / MINUTE);
    this.dial.setAttribute('aria-valuenow', String(Math.max(1, Math.min(60, mins))));
    this.dial.setAttribute('aria-valuetext', mins ? `${mins} minutes` : `${Math.round(st.duration / SECOND)} seconds`);

    const label = v.ticking ? 'Pause' : st.status === 'paused' ? 'Resume' : 'Start';
    if (this.startBtn.dataset.state !== label) {
      this.startBtn.dataset.state = label;
      this.startBtn.empty();
      setIcon(this.startBtn.createSpan({ cls: 'moments-ico' }), v.ticking ? 'pause' : 'play');
      this.startBtn.createSpan({ cls: 'moments-start-text', text: label });
      this.startBtn.setAttribute('aria-label', label);
    }
    this.resetBtn.toggleClass('is-hidden', st.status === 'ready' && !v.finished && v.remaining === st.duration);
    if (root.ownerDocument.activeElement !== this.labelEl && this.labelEl.value !== st.label) this.labelEl.value = st.label;
    for (const { m, b } of this.presetBtns) b.setAttribute('aria-pressed', String(st.duration === m * MINUTE));
  }
}
