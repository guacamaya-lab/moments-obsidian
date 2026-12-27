// A tiny stand-in for Obsidian's API, just enough to run the plugin in a plain browser for tests.
window.activeDocument = document;
// It is NOT Obsidian: it checks our code draws and reacts correctly, not Obsidian's own behavior.
const P = HTMLElement.prototype;
function make(parent, tag, o = {}) {
  const el = document.createElement(tag);
  if (typeof o === 'string') o = { cls: o };
  if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(' ') : o.cls;
  if (o.text != null) el.textContent = o.text;
  if (o.type) el.setAttribute('type', o.type);
  for (const [k, v] of Object.entries(o.attr || {})) el.setAttribute(k, v);
  parent.append(el);
  return el;
}
P.createEl = function (tag, o) { return make(this, tag, o); };
P.createDiv = function (o) { return make(this, 'div', o); };
P.createSpan = function (o) { return make(this, 'span', o); };
P.empty = function () { this.replaceChildren(); };
P.addClass = function (...c) { this.classList.add(...c); };
P.toggleClass = function (c, on) { this.classList.toggle(c, on); };
P.setText = function (t) { this.textContent = t; };
SVGElement.prototype.toggleClass = P.toggleClass;

const ICONS = { play: '▶', pause: '❚❚', timer: '◔', 'rotate-ccw': '↺' };
export function setIcon(el, name) { el.textContent = ICONS[name] || '•'; el.dataset.icon = name; }

export const Platform = { isDesktopApp: true };
export const notices = [];
export class Notice { constructor(msg) { notices.push(msg); const n = document.getElementById('notices'); if (n) n.textContent = msg; } }

export class ItemView {
  constructor(leaf) { this.leaf = leaf; this.containerEl = leaf.el; this.contentEl = leaf.el; }
}
export class Modal { constructor(app) { this.app = app; this.contentEl = document.createElement('div'); this.contentEl.className = 'modal'; } open() { document.body.append(this.contentEl); this.onOpen(); } close() { this.onClose(); this.contentEl.remove(); } }
export class Setting {
  constructor(el) { this.el = make(el, 'div', 'setting-item'); }
  setName(n) { make(this.el, 'div', { cls: 'setting-name', text: n }); return this; }
  setDesc() { return this; }
  addButton(fn) { const b = make(this.el, 'button'); fn({ setButtonText(t) { b.textContent = t; return this; }, setCta() { return this; }, onClick(f) { b.onclick = f; return this; } }); return this; }
  addToggle() { return this; }
  addText() { return this; }
  addDropdown() { return this; }
}
export class PluginSettingTab { constructor(app, plugin) { this.app = app; this.plugin = plugin; this.containerEl = document.createElement('div'); } }

class Leaf {
  constructor(ws) { this.ws = ws; this.el = document.getElementById('sidebar'); this.view = null; }
  async setViewState({ type }) { this.view = this.ws.factories[type](this); this.type = type; await this.view.onOpen(); }
}
class Workspace {
  constructor() { this.factories = {}; this.leaves = []; }
  getLeavesOfType(t) { return this.leaves.filter((l) => l.type === t); }
  getRightLeaf() { const l = new Leaf(this); this.leaves.push(l); return l; }
  revealLeaf() {}
  iterateAllLeaves(f) { this.leaves.forEach(f); }
  on(name, f) { (this.handlers ??= {})[name] = f; return {}; }
}

export class Plugin {
  constructor() { this.app = { workspace: new Workspace() }; this.commands = {}; this.data = JSON.parse(localStorage.getItem('plugin-data') || 'null'); }
  async loadData() { return this.data; }
  async saveData(d) { this.data = d; localStorage.setItem('plugin-data', JSON.stringify(d)); }
  registerView(type, f) { this.app.workspace.factories[type] = f; }
  addRibbonIcon(icon, title, cb) { const b = make(document.getElementById('ribbon'), 'button', { cls: 'ribbon', attr: { 'aria-label': title } }); b.onclick = cb; }
  addStatusBarItem() { return make(document.getElementById('statusbar'), 'div', 'status-bar-item'); }
  addCommand(c) { this.commands[c.id] = c; }
  addSettingTab(t) { this.settingTab = t; }
  registerDomEvent(el, ev, fn, opts) { el.addEventListener(ev, fn, opts); }
  registerInterval(id) { return id; }
  registerEvent() {}
}
