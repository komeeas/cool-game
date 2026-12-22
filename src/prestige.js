// Переплавка: сброс захода в обмен на постоянные слитки.
import { PRESTIGE } from './config.js';
import { createState } from './game.js';
import { claimAll, fillOrders } from './quests.js';

const RUN_KEYS = ['coins', 'earned', 'pulls', 'pity', 'team', 'upgrades', 'orders'];

/** Сколько слитков даст переплавка сейчас. 0 — ещё закрыта. */
export function ingotsFor(earned) {
  if (earned < PRESTIGE.unlock) return 0;
  return Math.floor(PRESTIGE.firstReward * (earned / PRESTIGE.unlock) ** PRESTIGE.exponent + 1e-9);
}

/** Сколько всего нужно заработать за заход, чтобы получить не меньше count слитков. */
export const earnedFor = (count) => (
  PRESTIGE.unlock * Math.max(1, count / PRESTIGE.firstReward) ** (1 / PRESTIGE.exponent)
);

/** Переплавляет монету. Готовые награды забираются сами. Возвращает число слитков, 0 — ещё рано. */
export function remelt(state, rng = Math.random) {
  const gained = ingotsFor(state.earned);
  if (gained < 1) return 0;
  claimAll(state, rng);
  const fresh = createState();
  for (const key of RUN_KEYS) state[key] = fresh[key];
  state.ingots += gained;
  state.remelts += 1;
  fillOrders(state, rng);
  return gained;
}
