import { defaults, limit, maxButtons, parsePresets, updateSettings, validatePreset } from './state.js';

export const byId = id => document.getElementById(id);

function message(id, text) {
  const node = byId(id);
  node.textContent = text;
  node.hidden = !text;
}

export function presetOptions(select, presets, selected) {
  select.replaceChildren(...presets.map((preset, index) => new Option(preset.name, index)));
  select.value = selected;
}

export function setupSettings(state, changed) {
  const dialog = byId('settings');
  const settingsForm = byId('settings-form');
  const presetForm = byId('preset-form');
  const picker = byId('preset-select');
  const name = byId('preset-name');
  const file = byId('import-file');
  let selected = 0;
  let draft;

  function renderSettings() {
    for (const [key, value] of Object.entries(state.settings)) {
      const input = settingsForm.elements.namedItem(key);
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
    }
    const unsupported = [];
    if (typeof navigator.vibrate !== 'function') unsupported.push('振動');
    if (!navigator.wakeLock) unsupported.push('画面スリープ防止');
    settingsForm.elements.vibration.disabled = unsupported.includes('振動');
    settingsForm.elements.wake.disabled = unsupported.includes('画面スリープ防止');
    message('device-note', unsupported.length ? 'この環境では利用できません · ' + unsupported.join('、') : '');
  }

  function renderRows() {
    for (const key of ['add', 'subtract']) {
      const container = byId('edit-' + key);
      container.replaceChildren(...draft[key].map((value, index, values) => {
        const row = document.createElement('div');
        row.className = 'edit-row';
        const input = document.createElement('input');
        Object.assign(input, { type: 'number', required: true, min: 1, max: limit, value });
        input.setAttribute('aria-label', (key === 'add' ? '加算' : '減算') + 'ボタン ' + (index + 1));
        input.addEventListener('input', () => { values[index] = input.value; });
        row.append(input);
        for (const [label, symbol, target] of [
          ['上へ', '↑', index - 1], ['下へ', '↓', index + 1], ['削除', '×', null]
        ]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = symbol;
          button.setAttribute('aria-label', (index + 1) + '番目を' + label);
          button.disabled = target === null ? values.length === 1 : target < 0 || target >= values.length;
          button.addEventListener('click', () => {
            if (target === null) values.splice(index, 1);
            else [values[index], values[target]] = [values[target], values[index]];
            renderRows();
            container.children[target ?? Math.min(index, values.length - 1)]?.firstElementChild.focus();
          });
          row.append(button);
        }
        return row;
      }));
      dialog.querySelector('[data-append="' + key + '"]').disabled = draft[key].length >= maxButtons;
    }
  }

  function edit(index) {
    selected = index;
    presetOptions(picker, state.presets, selected);
    draft = structuredClone(state.presets[selected]);
    name.value = draft.name;
    byId('preset-delete').disabled = state.presets.length <= 1;
    renderRows();
  }

  byId('settings-open').onclick = () => {
    renderSettings();
    edit(state.active);
    message('settings-status', '');
    message('preset-status', '');
    dialog.showModal();
  };
  settingsForm.onsubmit = event => {
    event.preventDefault();
    const next = {};
    for (const key of Object.keys(defaults)) {
      const input = settingsForm.elements.namedItem(key);
      next[key] = input.type === 'checkbox' ? input.checked : input.type === 'number' ? input.valueAsNumber : input.value;
    }
    try {
      updateSettings(state, next);
      changed();
      message('settings-status', '設定を保存しました。');
    } catch (error) {
      message('settings-status', error.message);
    }
  };
  byId('settings-default').onclick = () => {
    if (!confirm('テンション範囲と表示・フィードバックを初期設定に戻しますか？')) return;
    updateSettings(state, { ...defaults });
    changed();
    renderSettings();
    message('settings-status', '初期設定に戻しました。');
  };
  picker.onchange = () => edit(Number(picker.value));

  for (const button of dialog.querySelectorAll('[data-append]')) {
    button.onclick = () => {
      draft[button.dataset.append].push(10);
      renderRows();
      byId('edit-' + button.dataset.append).lastElementChild.firstElementChild.focus();
    };
  }

  function create(preset) {
    if (state.presets.length >= 100) {
      message('preset-status', 'プリセットは100件まで保存できます。');
      return;
    }
    state.presets.push(preset);
    edit(state.presets.length - 1);
    changed();
    name.focus();
    name.select();
    message('preset-status', 'プリセットを追加しました。');
  }

  byId('preset-new').onclick = () => create({ name: '新規プリセット', add: [10], subtract: [10] });
  byId('preset-copy').onclick = () => {
    const copy = structuredClone(state.presets[selected]);
    copy.name = copy.name.slice(0, 55) + ' のコピー';
    create(copy);
  };
  byId('preset-delete').onclick = () => {
    if (state.presets.length <= 1 || !confirm('「' + state.presets[selected].name + '」を削除しますか？')) return;
    state.presets.splice(selected, 1);
    if (state.active > selected) state.active--;
    else if (state.active === selected) state.active = Math.min(selected, state.presets.length - 1);
    edit(Math.min(selected, state.presets.length - 1));
    changed();
    message('preset-status', 'プリセットを削除しました。');
  };
  presetForm.onsubmit = event => {
    event.preventDefault();
    const preset = { name: name.value.trim(), add: draft.add.map(Number), subtract: draft.subtract.map(Number) };
    if (!validatePreset(preset)) {
      message('preset-status', '名前と各ボタンに正の整数を入力してください。');
      return;
    }
    state.presets[selected] = preset;
    edit(selected);
    changed();
    message('preset-status', 'プリセットを保存しました。');
  };

  byId('export-presets').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, presets: state.presets }, null, 2)],
      { type: 'application/json' }));
    link.download = 'tension-presets.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  byId('import-presets').onclick = () => file.click();
  file.onchange = async () => {
    try {
      const selectedFile = file.files[0];
      if (!selectedFile) return;
      if (selectedFile.size > 256000) throw new Error('256 KB以下のJSONを選択してください。');
      const presets = parsePresets(await selectedFile.text());
      if (state.presets.length + presets.length > 100) throw new Error('合計100件まで保存できます。');
      state.presets.push(...presets);
      edit(state.presets.length - presets.length);
      changed();
      message('preset-status', presets.length + '件のプリセットを追加しました。');
    } catch (error) {
      message('preset-status', error instanceof SyntaxError ? 'JSONを読み込めません。ファイルの形式を確認してください。' : error.message);
    } finally {
      file.value = '';
    }
  };
}

