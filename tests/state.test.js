import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, current, move, operate, parsePresets, totals, updateSettings } from '../js/state.js';
import { restore, save } from '../js/storage.js';

test('clamps both limits and restores the actual previous value', () => {
  const s = createState();
  s.settings.max = 100;
  operate(s, 'add', 90);
  const capped = operate(s, 'add', 20);
  assert.deepEqual([capped.before, capped.raw, capped.after, capped.applied], [90, 110, 100, 10]);
  move(s, -1);
  assert.equal(current(s), 90);
  move(s, 1);
  assert.equal(current(s), 100);
  const drained = operate(s, 'subtract', -150);
  assert.deepEqual([drained.raw, drained.after, drained.applied], [-50, 0, -100]);
  assert.deepEqual(totals(s), { gained: 100, spent: 100 });
  move(s, -1);
  assert.deepEqual(totals(s), { gained: 100, spent: 0 });
  operate(s, 'subtract', -20);
  assert.equal(move(s, 1), null);
});

test('rapid operations preserve order, including taps at a limit', () => {
  const s = createState();
  s.settings.max = 100;
  for (let i = 0; i < 100; i++) operate(s, 'add', 10, i);
  assert.equal(s.entries.length, 100);
  assert.equal(s.entries[99].applied, 0);
  assert.equal(totals(s).gained, 100);
  for (let i = 0; i < 91; i++) move(s, -1);
  assert.equal(current(s), 90);
});

test('direct entry and reset are reversible and reset starts a fresh total', () => {
  const s = createState();
  s.settings.max = 100;
  operate(s, 'add', 20);
  operate(s, 'set', 1000);
  operate(s, 'subtract', -30);
  assert.equal(current(s), 70);
  operate(s, 'reset');
  assert.equal(current(s), 0);
  assert.deepEqual(totals(s), { gained: 0, spent: 0 });
  move(s, -1);
  assert.equal(current(s), 70);
  assert.deepEqual(totals(s), { gained: 20, spent: 30 });
  move(s, 1);
  assert.equal(current(s), 0);
});

test('range edits preserve history and establish a valid undo boundary', () => {
  const s = createState();
  operate(s, 'add', 100);
  assert.throws(() => updateSettings(s, { ...s.settings, min: 300 }));
  updateSettings(s, { ...s.settings, min: -20, max: 40, initial: -4 });
  assert.equal(current(s), 40);
  assert.equal(move(s, -1), null);
  operate(s, 'reset');
  assert.equal(current(s), -4);
  move(s, -1);
  assert.equal(current(s), 40);
});

test('imports versioned JSON and rejects invalid values and shapes', () => {
  const preset = { name: ' A ', add: [12, 30], subtract: [2] };
  const encode = p => JSON.stringify({ version: 1, presets: [p] });
  assert.equal(parsePresets(encode(preset))[0].name, 'A');
  for (const add of [[], ['10'], [0], [-1], [2.5], [1000000], Array(19).fill(1)]) {
    assert.throws(() => parsePresets(encode({ ...preset, add })));
  }
  for (const json of ['null', '{}', 'invalid', '{"version":2,"presets":[]}']) assert.throws(() => parsePresets(json));
});

test('persists settings, active preset, history and redo across reload', () => {
  const s = createState();
  s.presets.push({ name: 'Match', add: [11], subtract: [32] });
  s.active = 1;
  s.settings.theme = 'light';
  operate(s, 'add', 11);
  operate(s, 'subtract', -32);
  move(s, -1);
  let json;
  const storage = { getItem: () => json ?? null, setItem: (_, value) => { json = value; } };
  assert.equal(save(s, storage), '');
  const { state, warning } = restore(storage);
  assert.deepEqual(state, s);
  assert.equal(warning, '');
  assert.equal(move(state, 1), -11);
  json = 'corrupt';
  assert.ok(restore(storage).warning);
  assert.ok(save(s, { setItem() { throw new Error(); } }));
});

test('ships shot cost buttons and updates existing default settings without changing history', () => {
  const fresh = createState();
  assert.equal(fresh.settings.max, 300);
  assert.deepEqual(fresh.presets[0].subtract, [40, 50, 60, 70, 80, 100]);
  const legacy = createState();
  legacy.version = 1;
  legacy.settings.max = 100;
  legacy.presets[0].subtract = [10, 20, 30, 40, 50, 100];
  legacy.presets.push({ name: 'Custom', add: [10], subtract: [23] });
  operate(legacy, 'add', 150);
  const storage = { getItem: () => JSON.stringify(legacy) };
  const migrated = restore(storage).state;
  assert.equal(migrated.version, 2);
  assert.equal(migrated.settings.max, 300);
  assert.equal(current(migrated), 100);
  assert.deepEqual(migrated.presets, [fresh.presets[0], legacy.presets[1]]);
  operate(migrated, 'subtract', -80);
  assert.equal(current(migrated), 20);
  move(migrated, -1);
  assert.equal(current(migrated), 100);
});
