export const defaults = {
  initial: 0, min: 0, max: 300, vibration: false, sound: false,
  animation: true, theme: 'dark', wake: false
};

export const defaultPreset = {
  name: '標準', add: [10, 20, 30, 40, 50, 100], subtract: [40, 50, 60, 70, 80, 100]
};

export const limit = 999999;
export const maxButtons = 18;
export const integer = n => Number.isInteger(n) && Math.abs(n) <= limit;
export const clamp = (n, settings) => Math.min(settings.max, Math.max(settings.min, n));

export function createState() {
  return { version: 2, settings: { ...defaults }, presets: [structuredClone(defaultPreset)],
    active: 0, base: defaults.initial, entries: [], cursor: 0, floor: 0 };
}

export function validateSettings(value) {
  return value && integer(value.min) && integer(value.max) && integer(value.initial) &&
    value.min < value.max && clamp(value.initial, value) === value.initial &&
    ['vibration', 'sound', 'animation', 'wake'].every(key => typeof value[key] === 'boolean') &&
    ['dark', 'light'].includes(value.theme);
}

export function validatePreset(value) {
  return value && typeof value.name === 'string' && value.name.trim().length > 0 &&
    value.name.length <= 60 && ['add', 'subtract'].every(key =>
      Array.isArray(value[key]) && value[key].length >= 1 && value[key].length <= maxButtons &&
      value[key].every(n => integer(n) && n > 0));
}

export function parsePresets(json) {
  const data = JSON.parse(json);
  if (data?.version !== 1 || !Array.isArray(data.presets) || !data.presets.length ||
      data.presets.length > 100 || !data.presets.every(validatePreset)) {
    throw new Error('プリセットの形式、名前、またはボタンの値を確認してください。');
  }
  return data.presets.map(({ name, add, subtract }) => ({ name: name.trim(), add, subtract }));
}

export const current = state => state.entries[state.cursor - 1]?.after ?? state.base;

export function operate(state, type, value, time = Date.now()) {
  const before = current(state);
  const raw = type === 'reset' ? state.settings.initial :
    type === 'set' || type === 'range' ? value : before + value;
  const after = clamp(raw, state.settings);
  const entry = { time, type, requested: raw - before, before, raw, after, applied: after - before };
  state.entries.splice(state.cursor, state.entries.length, entry);
  state.cursor++;
  return entry;
}

export function move(state, step) {
  const next = state.cursor + step;
  if (next < state.floor || next > state.entries.length) return null;
  const before = current(state);
  state.cursor = next;
  return current(state) - before;
}

export function updateSettings(state, settings) {
  if (!validateSettings(settings)) throw new Error('最小値 < 最大値、かつ初期値が範囲内になるように入力してください。');
  const before = current(state);
  const boundsChanged = settings.min !== state.settings.min || settings.max !== state.settings.max;
  state.settings = settings;
  if (boundsChanged) {
    operate(state, 'range', before);
    state.floor = state.cursor;
  }
}

export function totals(state) {
  let gained = 0;
  let spent = 0;
  for (let i = state.cursor - 1; i >= 0; i--) {
    const entry = state.entries[i];
    if (entry.type === 'reset') break;
    if (entry.type === 'add') gained += entry.applied;
    if (entry.type === 'subtract') spent -= entry.applied;
  }
  return { gained, spent };
}
