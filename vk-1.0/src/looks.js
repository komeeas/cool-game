// Облики: другой вид персонажа за жетоны. Покупаются навсегда и на доход не влияют.
import { LOOKS } from './config.js';

export const lookById = Object.fromEntries(LOOKS.map((l) => [l.id, l]));

export const looksOf = (character) => LOOKS.filter((l) => l.character === character);

/** Какой облик сейчас на персонаже. null — обычный вид. */
export const wornLook = (state, character) => state.worn[character] ?? null;

/** 'locked' — персонаж ещё не найден, 'sale', 'owned' — куплен, но не надет, 'worn'. */
export function lookStatus(state, id) {
  const { character } = lookById[id];
  if (!state.discovered[character]) return 'locked';
  if (!state.looks[id]) return 'sale';
  return state.worn[character] === id ? 'worn' : 'owned';
}

/** Покупает облик и сразу надевает. */
export function buyLook(state, id) {
  const look = lookById[id];
  if (lookStatus(state, id) !== 'sale' || state.tokens < look.price) return false;
  state.tokens -= look.price;
  state.looks[id] = true;
  state.worn[look.character] = id;
  return true;
}

/** Надевает купленный облик; id = null возвращает обычный вид. */
export function wearLook(state, character, id) {
  if (id === null) {
    delete state.worn[character];
    return true;
  }
  if (lookById[id]?.character !== character || !state.looks[id]) return false;
  state.worn[character] = id;
  return true;
}
