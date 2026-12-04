import { createState, defaultPreset, integer, validatePreset, validateSettings } from './state.js';

const key = 'tension-tracker-v1';

export function restore(storage = localStorage) {
  try {
    const data = JSON.parse(storage.getItem(key));
    if (data === null) return { state: createState(), warning: '' };
    if (![1, 2].includes(data?.version) || !validateSettings(data.settings) ||
        !Array.isArray(data.presets) || !data.presets.every(validatePreset) ||
        !Number.isInteger(data.active) || !data.presets[data.active] || !integer(data.base) ||
        !Array.isArray(data.entries) || !Number.isInteger(data.cursor) || !Number.isInteger(data.floor) ||
        data.floor < 0 || data.cursor < data.floor || data.cursor > data.entries.length ||
        !data.entries.every((entry, index) => entry && integer(entry.after) &&
          Number.isFinite(entry.time) && ['add', 'subtract', 'set', 'reset', 'range'].includes(entry.type) &&
          entry.before === (index ? data.entries[index - 1].after : data.base) &&
          Number.isSafeInteger(entry.raw) && entry.requested === entry.raw - entry.before &&
          entry.applied === entry.after - entry.before)) throw new Error();
    if (data.version === 1) {
      if (data.settings.max === 100) data.settings.max = 300;
      const formerButtons = '10,20,30,40,50,100';
      const standard = data.presets.find(preset => preset.name === defaultPreset.name &&
        preset.add.join(',') === formerButtons && preset.subtract.join(',') === formerButtons);
      if (standard) standard.subtract = [...defaultPreset.subtract];
      data.version = 2;
    }
    return { state: data, warning: '' };
  } catch {
    return { state: createState(), warning: '保存データを読み込めませんでした。' };
  }
}

export function save(state, storage = localStorage) {
  try {
    storage.setItem(key, JSON.stringify(state));
    return '';
  } catch {
    return '端末に保存できません。ページを閉じると今の操作が失われる場合があります。';
  }
}
