// Случайные события: что пролетает через сцену, что даёт и сколько действует.
import { EVENTS } from './config.js';
import { advance, earn, steadyIncome } from './game.js';

export const eventById = Object.fromEntries(EVENTS.kinds.map((e) => [e.id, e]));

/** Секунд до следующего события. Самое первое приходит раньше, чтобы новичок узнал о них. */
export function nextDelay(state, rng = Math.random) {
  const [min, max] = EVENTS.every;
  return state.stats.events === 0 ? EVENTS.first : min + rng() * (max - min);
}

export function pickEvent(rng = Math.random) {
  let roll = rng() * EVENTS.kinds.reduce((sum, e) => sum + e.weight, 0);
  return EVENTS.kinds.find((e) => { roll -= e.weight; return roll < 0; }) ?? EVENTS.kinds.at(-1);
}

/** Выдаёт награду за пойманное. Возвращает { coins, tokens }, у временных усилений оба нули. */
export function catchEvent(state, id) {
  const { lasts, seconds, min, tokens = 0 } = eventById[id];
  state.stats.events += 1;
  if (lasts) state.effects[id] = lasts;
  const coins = seconds ? Math.max(min, Math.floor(steadyIncome(state) * seconds)) : 0;
  if (coins) earn(state, coins);
  state.tokens += tokens;
  return { coins, tokens };
}

/** Как advance, но усиления заканчиваются точно в срок, даже если шаг длиннее. */
export function play(state, timers, seconds, rng = Math.random) {
  const hits = [];
  for (let left = seconds; left > 1e-9;) {
    const step = Math.min(left, state.adBoost || Infinity, ...Object.values(state.effects));
    hits.push(...advance(state, timers, step, rng));
    for (const id of Object.keys(state.effects)) {
      state.effects[id] -= step;
      if (state.effects[id] <= 1e-9) delete state.effects[id];
    }
    state.adBoost = state.adBoost - step > 1e-9 ? state.adBoost - step : 0;
    left -= step;
  }
  return hits;
}
