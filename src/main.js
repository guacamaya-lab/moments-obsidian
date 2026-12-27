import { Plugin, Notice, Modal, Setting, PluginSettingTab, setIcon } from 'obsidian';
import { parseDuration, durationSlug, COLORS, MINUTE, DEFAULT_DURATION } from './core/index.js';
import { Chime } from './sound.js';
import { Engine } from './engine.js';
import { MomentsView, VIEW_TYPE, PRESETS } from './view.js';

export const DEFAULT_SETTINGS = {
  color: 'red',
  defaultMinutes: DEFAULT_DURATION / MINUTE,
  sound: true,
  systemNotification: false,
  statusBar: true,
  showDigits: true,
};

const COLOR_NAMES = { red: 'Red', sage: 'Sage', ocean: 'Ocean', lavender: 'Lavender', golden: 'Golden', clay: 'Clay' };

export default class MomentsPlugin extends Plugin {
  async onload() {
    const data = (await this.loadData()) || {};
    this.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    this.chime = new Chime();
    this.engine = new Engine({
      state: data.timer,
      duration: this.settings.defaultMinutes * MINUTE,
      color: this.settings.color,
      onChange: () => {
        this.save();
        this.refresh();
      },
      onFinish: (state, quiet) => this.finished(state, quiet),
    });

    this.registerView(VIEW_TYPE, (leaf) => new MomentsView(leaf, this));
    this.addRibbonIcon('timer', 'Open Moments timer', () => this.openView());

    this.statusEl = this.addStatusBarItem();
    this.statusEl.addClass('moments-statusbar', 'mod-clickable');
    this.statusEl.setAttribute('aria-label', 'Moments timer: click to open');
    this.statusIco = this.statusEl.createSpan({ cls: 'moments-statusbar-ico' });
    setIcon(this.statusIco, 'timer');
    this.statusText = this.statusEl.createSpan();
    this.registerDomEvent(this.statusEl, 'click', () => this.openView());

    this.addCommand({ id: 'open', name: 'Open timer panel', callback: () => this.openView() });
    // Commands confirm with a short notice, since the panel or status bar may not be visible.
    this.addCommand({ id: 'toggle', name: 'Start or pause', callback: () => { this.toggle(); this.confirm(); } });
    this.addCommand({ id: 'add-minute', name: 'Add one minute', callback: () => { this.act({ op: 'add', ms: MINUTE }); this.confirm('+1 min'); } });
    this.addCommand({ id: 'reset', name: 'Reset', callback: () => { this.act({ op: 'reset' }); this.confirm('Reset'); } });
    this.addCommand({ id: 'set', name: 'Start a timer for…', callback: () => new DurationModal(this).open() });
    for (const m of PRESETS) {
      this.addCommand({ id: `start-${m}`, name: `Start ${m} minutes`, callback: () => { this.setDuration(m * MINUTE, { start: true }); this.confirm(`${m} min started`); } });
    }

    this.addSettingTab(new MomentsSettingTab(this.app, this));
    // Web Audio needs one user gesture before it can play; any click in Obsidian counts.
    this.registerDomEvent(activeDocument, 'pointerdown', () => this.settings.sound && !this.chime.unlocked && this.chime.unlock(), { capture: true });
    this.registerInterval(window.setInterval(() => this.loop(), 250));
    this.loop();
  }

  onunload() {
    // Obsidian keeps the panel's place in the layout; nothing else to clean up.
  }

  act(cmd) {
    const changed = this.engine.act(cmd);
    this.refresh();
    return changed;
  }

  toggle() {
    this.engine.toggle();
    this.refresh();
  }

  setDuration(ms, opts) {
    this.engine.setDuration(ms, opts);
    this.refresh();
  }

  /** Brief notice after a command: what happened and the time left. */
  confirm(what) {
    const v = this.engine.view();
    const head = what || (v.ticking ? 'Running' : v.status === 'paused' ? 'Paused' : 'Ready');
    new Notice(`Moments · ${head} · ${v.clock} left`, 2500);
  }

  loop() {
    this.engine.tick();
    this.refresh();
  }

  refresh() {
    const v = this.engine.view();
    const idle = v.status === 'ready';
    this.statusEl.toggleClass('is-hidden', !this.settings.statusBar || idle);
    this.statusEl.toggleClass('is-paused', v.status === 'paused');
    this.statusEl.toggleClass('is-done', v.finished);
    const text = v.finished ? "Time's up" : v.clock;
    if (this.statusText.textContent !== text) this.statusText.textContent = text;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) leaf.view?.render?.();
  }

  finished(state, quiet) {
    this.refresh();
    if (quiet) return;
    const what = state.label ? `${state.label}: time's up` : `Time's up (${durationSlug(state.duration)})`;
    new Notice(what, 8000);
    if (this.settings.sound) this.chime.play();
    if (this.settings.systemNotification && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('Moments', { body: what, silent: true });
      } catch {
        // Mobile and some systems don't allow notifications from here; the notice above is enough.
      }
    }
  }

  async openView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      // The right sidebar can be missing (e.g. some mobile layouts); fall back to a new tab.
      leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf('tab');
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    await workspace.revealLeaf(leaf);
  }

  async save() {
    await this.saveData({ settings: this.settings, timer: this.engine.state });
  }
}

class DurationModal extends Modal {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
  }

  onOpen() {
    const { contentEl } = this;
    this.setTitle?.('Start a timer');
    contentEl.createEl('p', { text: 'Type a time: 25, 10m, 1:30, 1h15 or 90s.', cls: 'setting-item-description' });
    const input = contentEl.createEl('input', { type: 'text', cls: 'moments-modal-input', attr: { placeholder: '25', 'aria-label': 'Timer length' } });
    const error = contentEl.createEl('p', { cls: 'moments-modal-error' });
    const go = () => {
      const ms = parseDuration(input.value || '25');
      if (!ms) {
        error.setText('Use a time between 1 second and 24 hours, like 25 or 1:30.');
        return;
      }
      this.plugin.setDuration(ms, { start: true });
      this.plugin.confirm(`${durationSlug(ms)} started`);
      this.close();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') go();
    });
    new Setting(contentEl).addButton((b) => b.setButtonText('Start').setCta().onClick(go));
    window.setTimeout(() => input.focus(), 0);
  }

  onClose() {
    this.contentEl.empty();
  }
}

class MomentsSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    const p = this.plugin;
    const s = p.settings;
    const changed = async () => {
      await p.save();
      p.refresh();
    };
    containerEl.empty();

    new Setting(containerEl).setName('Color').setDesc('Color of the shrinking disc.').addDropdown((d) => {
      for (const c of COLORS) d.addOption(c, COLOR_NAMES[c]);
      d.setValue(s.color).onChange(async (v) => {
        s.color = v;
        p.engine.act({ op: 'color', color: v });
        await changed();
      });
    });
    new Setting(containerEl).setName('Default length (minutes)').setDesc('Used when the timer is first created.').addText((t) =>
      t.setValue(String(s.defaultMinutes)).onChange(async (v) => {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 1 && n <= 1440) {
          s.defaultMinutes = n;
          await changed();
        }
      }));
    new Setting(containerEl).setName('Chime when time is up').setDesc('A soft sound. Obsidian must be open; a sleeping device may miss it.').addToggle((t) =>
      t.setValue(s.sound).onChange(async (v) => {
        s.sound = v;
        if (v) p.chime.unlock();
        await changed();
      }));
    new Setting(containerEl).setName('System notification').setDesc('Also show a desktop notification when time is up (desktop only).').addToggle((t) =>
      t.setValue(s.systemNotification).onChange(async (v) => {
        if (v && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
          const res = await Notification.requestPermission().catch(() => 'denied');
          if (res !== 'granted') {
            new Notice('Notifications are blocked for Obsidian in your system settings.');
            t.setValue(false);
            return;
          }
        }
        s.systemNotification = v;
        await changed();
      }));
    new Setting(containerEl).setName('Show in status bar').setDesc('Time left at the bottom of the window while a timer runs or is paused.').addToggle((t) =>
      t.setValue(s.statusBar).onChange(async (v) => {
        s.statusBar = v;
        await changed();
      }));
    new Setting(containerEl).setName('Show digits in the panel').setDesc('Turn off to see only the disc.').addToggle((t) =>
      t.setValue(s.showDigits).onChange(async (v) => {
        s.showDigits = v;
        await changed();
      }));
  }
}

