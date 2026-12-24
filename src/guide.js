// Обучение: части игры открываются по одной, чтобы новичок не разбирался со всем сразу.
import { GUIDE } from './config.js';
import { foreverTeam } from './forever.js';
import { pullPrice } from './game.js';

/** Сколько набралось по счётчику из GUIDE. */
export function guideProgress(state, id) {
  const { stat } = GUIDE.find((g) => g.id === id);
  if (stat === 'forever') return foreverTeam(state).length;
  return stat === 'ingots' ? state.ingots : state.stats[stat];
}

/**
 * Открыта ли часть игры. Условия считаются по счётчикам за всё время, поэтому переплавка
 * ничего не закрывает. Прочитанная подсказка открывает часть навсегда, кроме частей с пометкой strict.
 */
export function isOpen(state, id) {
  const { from, strict } = GUIDE.find((g) => g.id === id);
  return (state.guide[id] === true && !strict) || guideProgress(state, id) >= from;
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
