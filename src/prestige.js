// Переплавка: сброс захода в обмен на постоянные слитки.
import { PRESTIGE } from './config.js';
import { ingotFactor, rebirthTokens } from './abilities.js';
import { foreverTeam } from './forever.js';
import { createState } from './game.js';
import { claimAll, fillOrders } from './quests.js';

const RUN_KEYS = ['coins', 'earned', 'pulls', 'pity', 'team', 'upgrades', 'orders'];

/** Сколько слитков даёт заработанное без способностей. 0 — ещё закрыта. */
export function ingotsFor(earned) {
  if (earned < PRESTIGE.unlock) return 0;
  return Math.floor(PRESTIGE.firstReward * (earned / PRESTIGE.unlock) ** PRESTIGE.exponent + 1e-9);
}

/** Сколько всего нужно заработать за заход, чтобы получить не меньше count слитков. */
export const earnedFor = (count) => (
  PRESTIGE.unlock * Math.max(1, count / PRESTIGE.firstReward) ** (1 / PRESTIGE.exponent)
);

/** Сколько слитков получит игрок с учётом Дракона. */
export function remeltGain(state) {
  const base = ingotsFor(state.earned);
  return base ? Math.ceil(base * ingotFactor(state) - 1e-9) : 0;
}

/** Переплавляет монету. Готовые награды забираются сами. Возвращает число слитков, 0 — ещё рано. */
export function remelt(state, rng = Math.random) {
  const gained = remeltGain(state);
  if (gained < 1) return 0;
  claimAll(state, rng);
  // Персонажи навсегда не сгорают, но начинают заново с 1 уровня.
  const team = Object.fromEntries(foreverTeam(state).map((id) => [id, 1]));
  const fresh = createState();
  for (const key of RUN_KEYS) state[key] = fresh[key];
  state.team = team;
  // Бой идёт только с теми, кто остался в команде: отряд мог потерять участников.
  state.squad = state.squad.filter((id) => state.team[id] > 0);
  state.effects = {};
  // Походы продолжаются, но отряд они больше не держат: с новой командой каждый на счету.
  for (const trip of Object.values(state.trips)) trip.home = true;
  state.tokens += rebirthTokens(state);
  state.ingots += gained;
  state.remelts += 1;
  fillOrders(state, rng);
  return gained;
}
