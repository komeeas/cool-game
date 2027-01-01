import { restoreState } from './game.js';

/** Все сохранения этой версии игры живут под своим префиксом. */
const PREFIX = 'cool-game:v3';
let KEY = `${PREFIX}:save`;
const OWNER_KEY = `${PREFIX}:tab`;

/**
 * Старые сохранения (до переделки гачи) у всех стираются: игра начинается заново.
 * Ключи прежних версий начинаются с cool-game:, но не с нового префикса.
 */
function purgeOld() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key) keys.push(key);
    }
    for (const key of keys) {
      if (key.startsWith('cool-game:') && !key.startsWith(`${PREFIX}:`)) localStorage.removeItem(key);
    }
  } catch { /* приватный режим: чистить нечего */ }
}
purgeOld();

/** Отдельное место для сохранений, например своё у каждого пользователя ВКонтакте. */
export function useSlot(name) { KEY = `${PREFIX}:${name}`; }

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export const loadState = () => restoreState(read());

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* приватный режим: играем без сохранения */ }
}

/** Номер облачного сохранения, на котором основан прогресс этого устройства. */
export function loadRev() {
  try { return Math.floor(Number(localStorage.getItem(`${KEY}:rev`))) || 0; } catch { return 0; }
}

export function saveRev(rev) {
  try { localStorage.setItem(`${KEY}:rev`, String(rev)); } catch { /* играем без сохранения на устройстве */ }
}

/**
 * Две вкладки затирали бы сохранения друг друга, поэтому играет только последняя
 * открытая. onLost вызывается, когда игру забрала другая вкладка.
 */
export function claimTab(onLost) {
  try { localStorage.setItem(OWNER_KEY, `${Date.now()}-${Math.random()}`); } catch { return; }
  window.addEventListener('storage', (e) => { if (e.key === OWNER_KEY) onLost(); });
}
