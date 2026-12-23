// Обучение: части игры открываются по одной, чтобы новичок не разбирался со всем сразу.
import { GUIDE } from './config.js';
import { pullPrice } from './game.js';

/**
 * Открыта ли часть игры. Условия считаются по счётчикам за всё время, поэтому переплавка
 * ничего не закрывает. Прочитанная подсказка открывает часть навсегда.
 */
export function isOpen(state, id) {
  const { stat, from } = GUIDE.find((g) => g.id === id);
  return state.guide[id] === true || state.stats[stat] >= from;
}

/** Что объяснить сейчас: 'click', 'pull', id из GUIDE или null. */
export function guideStep(state) {
  if (state.stats.capsules === 0) return state.coins < pullPrice(state) ? 'click' : 'pull';
  return GUIDE.find((g) => !state.guide[g.id] && isOpen(state, g.id))?.id ?? null;
}

/** Отмечает подсказку прочитанной. */
export function learn(state, id) {
  if (GUIDE.some((g) => g.id === id)) state.guide[id] = true;
}
