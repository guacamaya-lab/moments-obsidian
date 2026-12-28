// Browser check of the plugin panel, run against the Obsidian stand-in (not real Obsidian).
// Usage: node test/harness/build-harness.mjs && node test/panel.browser.mjs [shots-dir]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const { chromium } = pw.default ?? pw;
const url = pathToFileURL(new URL('./harness/out/index.html', import.meta.url).pathname).href;
const shots = process.argv[2];
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 900, height: 620 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => { await page.goto(url); await page.evaluate(() => window.ready); };
const text = (sel) => page.locator(sel).first().textContent();
const secs = (s) => s.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);

await ready();
await page.evaluate(() => localStorage.clear());
await ready();
assert.equal(await text('.moments-clock'), '25:00');
assert.equal(await page.locator('.moments-statusbar').isVisible(), false, 'status bar hidden while idle');

// Start, count down, status bar shows time.
await page.click('.moments-start');
await page.waitForTimeout(1300);
assert.ok(secs(await text('.moments-clock')) < 1500);
assert.equal(await text('.moments-status'), 'In progress');
assert.ok(await page.locator('.moments-statusbar').isVisible());
assert.match(await text('.moments-statusbar'), /^◔2[45]:\d\d$/);
assert.equal(await page.locator('.moments-start').getAttribute('aria-label'), 'Pause');
if (shots) await page.screenshot({ path: `${shots}/panel-running.png` });

// Pause holds the time; +1 min adds.
await page.click('.moments-start');
const held = await text('.moments-clock');
await page.waitForTimeout(1100);
assert.equal(await text('.moments-clock'), held);
assert.equal(await text('.moments-status'), 'Paused');
await page.click('.moments-add');
assert.equal(secs(await text('.moments-clock')), secs(held) + 60);

// Presets and reset.
await page.getByRole('button', { name: '10 min' }).click();
assert.equal(await text('.moments-clock'), '10:00');
assert.equal(await text('.moments-status'), 'Ready');
assert.equal(await page.getByRole('button', { name: '10 min' }).getAttribute('aria-pressed'), 'true');

// Drag the disc to 3 o'clock = 15 minutes.
const box = await page.locator('.moments-dial').boundingBox();
const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
await page.mouse.move(cx, cy - box.height * 0.3);
await page.mouse.down();
await page.mouse.move(cx + box.width * 0.3, cy, { steps: 6 });
await page.mouse.up();
assert.equal(await text('.moments-clock'), '15:00');

// Keyboard on the disc.
await page.locator('.moments-dial').focus();
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(700);
assert.equal(await text('.moments-clock'), '17:00');

// Dragging well past 12 o'clock stays at 60.
await page.mouse.move(cx - box.width * 0.3, cy);
await page.mouse.down();
await page.mouse.move(cx, cy - box.height * 0.3, { steps: 6 });
await page.mouse.move(cx + box.width * 0.3, cy, { steps: 6 });
await page.mouse.move(cx, cy + box.height * 0.3, { steps: 6 });
assert.equal(await text('.moments-clock'), '60:00');
await page.mouse.up();

// Shortcuts such as Cmd+arrow are left alone.
await page.locator('.moments-dial').focus();
await page.keyboard.press('Meta+ArrowDown');
await page.keyboard.press('Control+ArrowDown');
await page.waitForTimeout(600);
assert.equal(await page.evaluate(() => window.plugin.engine.state.duration), 60 * 60000);

// A click on the disc doesn't change a timer in progress, dragging does.
await page.click('.moments-start');
await page.mouse.click(cx + box.width * 0.3, cy);
assert.match(await text('.moments-clock'), /^(1:00:00|60:00|59:5\d)$/);
await page.mouse.move(cx + box.width * 0.3, cy);
await page.mouse.down();
await page.mouse.move(cx, cy + box.height * 0.3, { steps: 6 });
await page.mouse.up();
assert.match(await text('.moments-clock'), /^(30:00|29:5\d)$/);
await page.click('.moments-start');
await page.evaluate(() => window.plugin.setDuration(17 * 60000));

// A key change that is still waiting: Start applies it, a preset or closing the panel drops it.
await page.locator('.moments-dial').focus();
await page.keyboard.press('ArrowUp');
await page.click('.moments-start');
assert.match(await text('.moments-clock'), /^(18:00|17:59)$/);
await page.click('.moments-start');
await page.locator('.moments-dial').focus();
await page.keyboard.press('ArrowUp');
await page.getByRole('button', { name: '10 min' }).click();
await page.waitForTimeout(700);
assert.equal(await text('.moments-clock'), '10:00');
await page.locator('.moments-dial').focus();
await page.keyboard.press('End');
await page.evaluate(() => window.plugin.commands['start-5'].callback());
await page.waitForTimeout(700);
assert.match(await text('.moments-clock'), /^(05:00|04:59)$/, 'a command also drops it');
await page.locator('.moments-dial').focus();
await page.keyboard.press('End');
await page.evaluate(() => window.plugin.app.workspace.leaves[0].view.onClose());
await page.waitForTimeout(700);
assert.equal(await page.evaluate(() => window.plugin.engine.state.duration), 5 * 60000);
await ready();
await page.locator('.moments-dial').focus();

// The chime unlocks from the keyboard alone, moves to a popout's window, and closes on unload.
await page.evaluate(() => window.plugin.chime.close());
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.plugin.chime.unlocked);
await page.waitForTimeout(600);
const [popout] = await Promise.all([
  page.waitForEvent('popup'),
  page.evaluate(() => { window.pop = window.open('about:blank', '', 'width=300,height=300'); window.plugin.app.workspace.handlers['window-open'](null, window.pop); window.plugin.chime.close(); }),
]);
await popout.mouse.click(50, 50);
await page.waitForFunction(() => window.plugin.chime.unlocked && window.plugin.chime.win === window.pop);
await popout.close();
assert.equal(await page.evaluate(() => window.plugin.chime.unlocked), false);
assert.equal(await page.evaluate(() => window.plugin.chime.play() && window.plugin.chime.win === window), true, 'chime falls back to the main window');
await page.evaluate(() => window.plugin.chime.close());
await page.keyboard.press('ArrowDown');
await page.waitForFunction(() => window.plugin.chime.unlocked && window.plugin.chime.win === window);
await page.evaluate(() => window.plugin.onunload());
assert.equal(await page.evaluate(() => window.plugin.chime.ctx), null);
await page.evaluate(() => window.plugin.act({ op: 'reset' }));

// Label, commands, and the "Start a timer for…" box.
await page.fill('.moments-label', 'Deep work');
await page.locator('.moments-label').press('Enter');
assert.equal(await text('.moments-status'), 'Ready · Deep work');
await page.evaluate(() => window.plugin.commands['start-5'].callback());
assert.equal(await text('.moments-status'), 'In progress · Deep work');
await page.evaluate(() => window.plugin.commands.set.callback());
await page.fill('.moments-modal-input', 'banana');
await page.locator('.moments-modal-input').press('Enter');
assert.match(await text('.moments-modal-error'), /between 1 second and 24 hours/);
await page.fill('.moments-modal-input', '1:30');
await page.locator('.moments-modal-input').press('Enter');
assert.equal(await page.locator('.modal').count(), 0);
const early = await page.evaluate(() => window.shim.notices);
assert.ok(early.some((n) => /^Moments · 5 min started · 0?5:00 left$/.test(n)), 'start commands confirm with a notice');
assert.ok(early.some((n) => /^Moments · 1m30s started/.test(n)));
assert.match(await text('.moments-clock'), /^01:(30|29)$/);

// Survives a reload (Obsidian restart) while running.
await ready();
await page.waitForTimeout(1100);
assert.match(await text('.moments-clock'), /^01:2\d$/);
assert.equal(await text('.moments-status'), 'In progress · Deep work');

// Finishing: notice once, color shift, status bar says so.
await page.evaluate(() => window.plugin.setDuration(2000, { start: true }));
await page.waitForTimeout(2600);
assert.equal(await text('.moments-clock'), '00:00');
assert.ok(await page.locator('.moments.is-done').count());
assert.equal(await text('.moments-statusbar'), "◔Time's up");
const notices = await page.evaluate(() => window.shim.notices);
assert.equal(notices.filter((n) => n === "Deep work: time's up").length, 1);
if (shots) await page.screenshot({ path: `${shots}/panel-done.png` });

// Dark theme, a different color, and a narrow sidebar.
await page.evaluate(() => { window.plugin.act({ op: 'color', color: 'ocean' }); window.plugin.setDuration(25 * 60000, { start: true }); document.body.classList.add('theme-dark'); });
await page.waitForTimeout(300);
if (shots) await page.screenshot({ path: `${shots}/panel-dark.png` });
await page.evaluate(() => document.documentElement.style.setProperty('--w', '260px'));
await page.waitForTimeout(200);
const dial = await page.locator('.moments-dial').boundingBox();
const clock = await page.locator('.moments-clock').boundingBox();
assert.ok(clock.y > dial.y + dial.height - 1, 'narrow sidebar stacks the time under the disc');
if (shots) await page.screenshot({ path: `${shots}/panel-narrow.png` });

// The time box uses the default length when left empty.
await page.evaluate(() => { window.plugin.settings.defaultMinutes = 12; window.plugin.commands.set.callback(); });
await page.locator('.moments-modal-input').press('Enter');
assert.match(await text('.moments-clock'), /^(12:00|11:59)$/);

// Bad saved settings fall back to the defaults.
await page.evaluate(() => localStorage.setItem('plugin-data', JSON.stringify({ settings: { defaultMinutes: 'abc', color: 7, sound: 'no' } })));
await ready();
assert.equal(await text('.moments-clock'), '25:00');
assert.deepEqual(await page.evaluate(() => [window.plugin.settings.color, window.plugin.settings.sound]), ['red', true]);

assert.deepEqual(errors, []);
await browser.close();
console.log('panel browser checks passed');
