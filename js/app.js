import { current, move, operate, totals } from './state.js';
import { restore, save } from './storage.js';
import { byId, presetOptions, setupSettings } from './settings.js';

const loaded = restore();
const state = loaded.state;
const number = byId('value');
const delta = byId('change');
const gauge = byId('gauge');
const score = document.querySelector('.score');
const presetSelect = byId('active-preset');
const labels = { add: '獲得', subtract: '消費', set: '直接入力', reset: 'リセット', range: '範囲変更' };
const signed = value => value > 0 ? '+' + value : String(value).replace('-', '−');
const clock = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dateTime = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'medium' });
let wakeLock;
let requestingWake = false;
let audio;
let feedbackAnimation;
let deltaTimer;
let pendingFrame = false;

function warning(text) {
  byId('warning').textContent = text;
  byId('warning').hidden = !text;
}

function persist() {
  warning(save(state));
}

function render() {
  const { min, max, theme, animation } = state.settings;
  const value = current(state);
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.motion = animation ? 'on' : 'off';
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#10131b' : '#eef2f7';
  number.textContent = value;
  gauge.setAttribute('aria-valuenow', value);
  gauge.setAttribute('aria-valuemin', min);
  gauge.setAttribute('aria-valuemax', max);
  byId('fill').style.width = ((value - min) / (max - min)) * 100 + '%';
  byId('min-label').textContent = min;
  byId('max-label').textContent = max;
  byId('undo').disabled = state.cursor <= state.floor;
  byId('redo').disabled = state.cursor >= state.entries.length;

  const { gained, spent } = totals(state);
  const totalText = '累計獲得 ' + gained + ' ／ 累計消費 ' + spent;
  byId('totals').textContent = totalText;
  byId('history-totals').textContent = totalText + '（試合内の反映値）';
  const entries = state.entries.slice(Math.max(0, state.cursor - 3), state.cursor).reverse();
  byId('recent-list').replaceChildren(...entries.map(entry => {
    const item = document.createElement('li');
    const detail = document.createElement('span');
    detail.textContent = clock.format(entry.time) + '　' + labels[entry.type];
    const amount = document.createElement('strong');
    amount.textContent = signed(entry.applied);
    amount.className = entry.applied > 0 ? 'gain-text' : entry.applied < 0 ? 'loss-text' : '';
    item.append(detail, amount);
    return item;
  }));
}

function renderPads() {
  presetOptions(presetSelect, state.presets, state.active);
  const preset = state.presets[state.active];
  for (const [key, sign] of [['add', 1], ['subtract', -1]]) {
    byId(key + '-buttons').replaceChildren(...preset[key].map(value => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = signed(sign * value);
      button.setAttribute('aria-label', (sign > 0 ? '加算 ' : '減算 ') + value);
      button.onclick = () => commit(operate(state, key, sign * value).applied);
      return button;
    }));
  }
}

function feedback(applied) {
  clearTimeout(deltaTimer);
  feedbackAnimation?.cancel();
  delta.textContent = signed(applied);
  delta.className = applied > 0 ? 'gain-text' : applied < 0 ? 'loss-text' : '';
  deltaTimer = setTimeout(() => { delta.textContent = ''; }, 900);
  if (!applied) return;
  const { vibration, sound, animation } = state.settings;
  if (animation && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    feedbackAnimation = score.animate([
      { boxShadow: 'inset 0 0 26px ' + (applied > 0 ? '#28d99a66' : '#ff648166') },
      { boxShadow: 'inset 0 0 0 transparent' }
    ], { duration: 280 });
  }
  if (vibration) navigator.vibrate?.(18);
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (sound && Audio) {
    try {
      audio ??= new Audio();
      audio.resume().catch(() => {});
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      const time = audio.currentTime;
      oscillator.frequency.value = applied > 0 ? 660 : 330;
      envelope.gain.setValueAtTime(0.07, time);
      envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
      oscillator.connect(envelope);
      envelope.connect(audio.destination);
      oscillator.start(time);
      oscillator.stop(time + 0.1);
    } catch { /* Audio availability can change with browser permissions. */ }
  }
}

function commit(applied) {
  if (applied === null) return;
  persist();
  feedback(applied);
  if (!pendingFrame) {
    pendingFrame = true;
    requestAnimationFrame(() => {
      pendingFrame = false;
      render();
    });
  }
}

async function syncWake() {
  if (!state.settings.wake || document.visibilityState !== 'visible') {
    if (wakeLock && !wakeLock.released) await wakeLock.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || requestingWake || (wakeLock && !wakeLock.released)) return;
  requestingWake = true;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    if (!state.settings.wake || document.visibilityState !== 'visible') await wakeLock.release();
  } catch { /* Browser policy or device power settings may deny wake lock. */ }
  finally { requestingWake = false; }
}

byId('undo').onclick = () => commit(move(state, -1));
byId('redo').onclick = () => commit(move(state, 1));
presetSelect.onchange = () => {
  state.active = Number(presetSelect.value);
  renderPads();
  persist();
};

for (const close of document.querySelectorAll('[data-close]')) {
  close.onclick = () => close.closest('dialog').close();
}

byId('direct-open').onclick = () => {
  const field = byId('direct-value');
  field.value = current(state);
  byId('direct-range').textContent = '適用範囲 ' + state.settings.min + ' ～ ' + state.settings.max;
  byId('direct').showModal();
  field.select();
};
byId('direct-form').onsubmit = event => {
  event.preventDefault();
  const field = byId('direct-value');
  if (!Number.isSafeInteger(field.valueAsNumber) ||
      !Number.isSafeInteger(field.valueAsNumber - current(state))) return;
  commit(operate(state, 'set', field.valueAsNumber).applied);
  byId('direct').close();
};

byId('reset-open').onclick = () => {
  byId('reset-message').textContent = '初期値 ' + state.settings.initial + ' に戻し、試合の累計をリセットします。';
  byId('reset').showModal();
};
byId('reset-confirm').onclick = () => {
  commit(operate(state, 'reset').applied);
  byId('reset').close();
};

byId('history-open').onclick = () => {
  const fragment = document.createDocumentFragment();
  for (let index = state.entries.length - 1; index >= 0; index--) {
    const entry = state.entries[index];
    const row = document.createElement('tr');
    const undone = index >= state.cursor;
    if (undone) row.className = 'undone';
    for (const value of [dateTime.format(entry.time), labels[entry.type] + (undone ? '（取消済）' : ''),
      signed(entry.requested), entry.before, entry.raw, entry.after, signed(entry.applied)]) {
      row.insertCell().textContent = value;
    }
    fragment.append(row);
  }
  byId('history-body').replaceChildren(fragment);
  byId('history-empty').hidden = state.entries.length > 0;
  byId('history').showModal();
};

setupSettings(state, () => {
  persist();
  renderPads();
  render();
  void syncWake();
});
document.addEventListener('visibilitychange', syncWake);
renderPads();
render();
if (loaded.warning) warning(loaded.warning);
else persist();
void syncWake();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    warning('オフライン用の準備に失敗しました。接続を確認して再読み込みしてください。');
  });
}
