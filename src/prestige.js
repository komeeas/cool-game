// Переплавка: сброс монет и капсул в обмен на постоянные слитки.
// Персонажи, их уровни и улучшения гачи остаются, поэтому каждый следующий заход дороже.
import { PRESTIGE } from './config.js';
import { ingotFactor, rebirthTokens } from './abilities.js';
import { createState } from './game.js';
import { claimAll, fillOrders } from './quests.js';

const RUN_KEYS = ['coins', 'earned', 'pulls', 'pity', 'orders'];

/** Сколько монет нужно заработать за текущий заход до переплавки. Порог растёт с каждой переплавкой. */
export const unlockFor = (remelts = 0) => PRESTIGE.unlock * PRESTIGE.step ** remelts;

/** Сколько слитков даёт заработанное. 0 — ещё рано. */
export function ingotsFor(earned, remelts = 0) {
  const unlock = unlockFor(remelts);
  if (earned < unlock) return 0;
  return Math.floor(PRESTIGE.firstReward * (earned / unlock) ** PRESTIGE.exponent + 1e-9);
}

/** Сколько всего нужно заработать за заход, чтобы получить не меньше count слитков. */
export const earnedFor = (count, remelts = 0) => (
  unlockFor(remelts) * Math.max(1, count / PRESTIGE.firstReward) ** (1 / PRESTIGE.exponent)
);

/** Сколько слитков получит игрок с учётом Дракона. */
export function remeltGain(state) {
  const base = ingotsFor(state.earned, state.remelts);
  return base ? Math.ceil(base * ingotFactor(state) - 1e-9) : 0;
}

/** Переплавляет монету. Готовые награды забираются сами. Возвращает число слитков, 0 — ещё рано. */
export function remelt(state, rng = Math.random) {
  const gained = remeltGain(state);
  if (gained < 1) return 0;
  claimAll(state, rng);
  // Сгорают только монеты, капсулы и поручения: команда с уровнями и улучшения гачи остаются.
  const fresh = createState();
  for (const key of RUN_KEYS) state[key] = fresh[key];
  state.effects = {};
  state.tokens += rebirthTokens(state);
  state.ingots += gained;
  state.remelts += 1;
  fillOrders(state, rng);
  return gained;
}
