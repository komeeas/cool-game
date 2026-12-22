import { restoreState } from './game.js';

const KEY = 'cool-game:save';
const OWNER_KEY = 'cool-game:tab';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export const loadState = () => restoreState(read());

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* приватный режим: играем без сохранения */ }
}

/**
 * Две вкладки затирали бы сохранения друг друга, поэтому играет только последняя
 * открытая. onLost вызывается, когда игру забрала другая вкладка.
 */
export function claimTab(onLost) {
  try { localStorage.setItem(OWNER_KEY, `${Date.now()}-${Math.random()}`); } catch { return; }
  window.addEventListener('storage', (e) => { if (e.key === OWNER_KEY) onLost(); });
}
