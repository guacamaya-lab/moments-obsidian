import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine, QUIET_AFTER } from '../src/engine.js';
import { dialAt, follow, toMinutes, wedgePath } from '../src/dial.js';

const MIN = 60000;
const clock = (t = 1_000_000) => ({ t, now() { return this.t; } });

test('starts, pauses, resumes and counts down', () => {
  const c = clock();
  const e = new Engine({ duration: 25 * MIN, now: () => c.now() });
  assert.equal(e.view().clock, '25:00');
  e.toggle();
  c.t += 90_000;
  assert.equal(e.view().clock, '23:30');
  assert.equal(e.view().status, 'running');
  e.toggle();
  c.t += 10 * MIN;
  assert.equal(e.view().clock, '23:30');
  assert.equal(e.view().status, 'paused');
  e.toggle();
  c.t += 30_000;
  assert.equal(e.view().clock, '23:00');
});

test('setting a length keeps a running timer running', () => {
  const c = clock();
  const e = new Engine({ duration: 25 * MIN, now: () => c.now() });
  e.toggle();
  e.setDuration(10 * MIN);
  assert.equal(e.view().status, 'running');
  assert.equal(e.view().clock, '10:00');
  e.toggle();
  e.setDuration(5 * MIN);
  assert.equal(e.view().status, 'ready');
});

test('finish fires once, loud when live and quiet after a long absence', () => {
  const c = clock();
  const calls = [];
  const e = new Engine({ duration: 60_000, now: () => c.now(), onFinish: (_, quiet) => calls.push(quiet) });
  e.toggle();
  c.t += 61_000;
  e.tick();
  e.tick();
  assert.deepEqual(calls, [false]);
  assert.equal(e.view().finished, true);
  assert.equal(e.view().clock, '00:00');

  // Reloaded long after it finished: no second chime.
  c.t += QUIET_AFTER * 5;
  const again = new Engine({ state: e.state, now: () => c.now(), onFinish: (_, quiet) => calls.push(quiet) });
  again.tick();
  assert.deepEqual(calls, [false]);

  // Reloaded just after it finished, or it finished while Obsidian was closed: no late chime either.
  const c2 = clock();
  const e2 = new Engine({ duration: 60_000, now: () => c2.now() });
  e2.toggle();
  c2.t += 70_000;
  const reloaded = new Engine({ state: e2.state, now: () => c2.now(), onFinish: (_, quiet) => calls.push(quiet) });
  reloaded.tick();
  assert.deepEqual(calls, [false]);
  assert.equal(reloaded.view().finished, true);

  // Restarting that finished timer announces its next finish as usual.
  reloaded.toggle();
  c2.t += 61_000;
  reloaded.tick();
  assert.deepEqual(calls, [false, false]);

  // Still open but asleep when it ended: announced quietly.
  reloaded.toggle();
  c2.t += 60_000 + QUIET_AFTER + 1;
  reloaded.tick();
  assert.deepEqual(calls, [false, false, true]);
});

test('out-of-range saved times fall back to a fresh timer', () => {
  const good = new Engine({ duration: 25 * MIN, now: () => 0 }).state;
  const load = (s) => new Engine({ state: { ...good, ...s }, duration: 5 * MIN, now: () => 0 }).view().clock;
  assert.equal(load({}), '25:00');
  assert.equal(load({ status: 'paused', remaining: -5 }), '05:00');
  assert.equal(load({ status: 'paused', remaining: 1e15 }), '05:00');
  assert.equal(load({ status: 'running', endsAt: 1e15 }), '05:00');
});

test('a new default length only changes a timer that was not started', () => {
  const c = clock();
  const e = new Engine({ duration: 25 * MIN, now: () => c.now() });
  assert.equal(e.setDefault(10 * MIN), true);
  assert.equal(e.view().clock, '10:00');
  e.toggle();
  assert.equal(e.setDefault(5 * MIN), false);
  e.toggle();
  assert.equal(e.setDefault(5 * MIN), false);
  assert.equal(e.view().clock, '10:00');
});

test('saved state survives a reload; bad saved data falls back to a fresh timer', () => {
  const c = clock();
  const e = new Engine({ duration: 25 * MIN, now: () => c.now() });
  e.act({ op: 'label', label: 'Write' });
  e.toggle();
  const saved = JSON.parse(JSON.stringify(e.state));
  c.t += MIN;
  const back = new Engine({ state: saved, now: () => c.now() });
  assert.equal(back.view().clock, '24:00');
  assert.equal(back.state.label, 'Write');
  const fresh = new Engine({ state: { nonsense: true }, duration: 5 * MIN, now: () => c.now() });
  assert.equal(fresh.view().clock, '05:00');
});

test('long timers use their own length as the full circle', () => {
  const e = new Engine({ duration: 90 * MIN, now: () => 0 });
  assert.equal(e.view().long, true);
  assert.equal(e.view().frac, 1);
  const short = new Engine({ duration: 15 * MIN, now: () => 0 });
  assert.equal(short.view().frac, 0.25);
});

test('invalid commands throw instead of corrupting state', () => {
  const e = new Engine({ now: () => 0 });
  assert.throws(() => e.act({ op: 'set', duration: 0 }));
  assert.throws(() => e.act({ op: 'nope' }));
  assert.equal(e.view().clock, '25:00');
});

test('dial helpers', () => {
  const rect = { left: 0, top: 0, width: 200, height: 200 };
  assert.equal(toMinutes(dialAt(200, 100, rect)), 15);
  assert.equal(toMinutes(dialAt(100, 200, rect)), 30);
  assert.equal(toMinutes(dialAt(101, 1, rect)), 1);
  const drag = (from, ...stops) => stops.map((at) => toMinutes(from = follow(from, at)));
  assert.deepEqual(drag(58, 1, 16, 31, 16, 59, 50), [60, 60, 60, 60, 59, 50]); // stays at 60 past 12 o'clock, and back
  assert.deepEqual(drag(2, 59, 44, 59, 3), [1, 1, 1, 3]);
  assert.equal(wedgePath(0), '');
  assert.match(wedgePath(0.25), /^M230 230 L230 66 A164 164 0 0 1 394\.00 230\.00 Z$/);
});
