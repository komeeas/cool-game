// Персонажи навсегда: кого не берёт переплавка, как их покупают за слитки и улучшают их способности.
import { CHARACTERS, KEEP_PRICE, SKILL_PRICES, SPECIAL_RANK } from './config.js';

const rankOf = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.rank]));

/** Кого можно купить: SS и Черепаха остаются и без этого. */
export const KEEPABLE = CHARACTERS.filter((c) => KEEP_PRICE[c.rank]);

/** Персонаж в команде навсегда: SS, Черепаха или купленный за слитки. */
export const isForever = (state, id) => (
  state.kept[id] === true || (state.team[id] > 0 && ['SS', SPECIAL_RANK].includes(rankOf[id]))
);
export const foreverTeam = (state) => Object.keys(state.team).filter((id) => isForever(state, id));

/** Слитки, которые ещё можно потратить. Прибавку к доходу дают все, даже потраченные. */
export const freeIngots = (state) => state.ingots - state.spent;

export const keepPrice = (id) => KEEP_PRICE[rankOf[id]] ?? null;

/** 'locked' — ещё не найден, 'sale' — можно купить, 'kept' — уже навсегда. */
export function keepStatus(state, id) {
  if (isForever(state, id)) return 'kept';
  return state.discovered[id] && keepPrice(id) ? 'sale' : 'locked';
}

export const canKeep = (state, id) => keepStatus(state, id) === 'sale' && freeIngots(state) >= keepPrice(id);

/** Покупает персонажа навсегда. Если его сейчас нет в команде, он приходит с 1 уровня. */
export function keep(state, id) {
  if (!canKeep(state, id)) return false;
  state.spent += keepPrice(id);
  state.kept[id] = true;
  state.team[id] ??= 1;
  return true;
}

// ---------- Способности ----------

export const skillLevel = (state, id) => state?.skills?.[id] ?? 0;

/** Цена следующей ступени во фрагментах, null — ступени кончились. */
export const skillPrice = (state, id) => SKILL_PRICES[skillLevel(state, id)] ?? null;

export function canImprove(state, id) {
  const price = skillPrice(state, id);
  return isForever(state, id) && price !== null && state.fragments >= price;
}

export function improve(state, id) {
  if (!canImprove(state, id)) return false;
  state.fragments -= skillPrice(state, id);
  state.skills[id] = skillLevel(state, id) + 1;
  return true;
}

/** Читает купленных и улучшения из сохранения, битое пропускает. Команда к этому моменту уже прочитана. */
export function restoreForever(state, raw) {
  const whole = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  state.fragments = whole(raw.fragments);
  state.spent = Math.min(state.ingots, whole(raw.spent));
  for (const { id } of KEEPABLE) {
    if (raw.kept?.[id] !== true) continue;
    state.kept[id] = true;
    state.discovered[id] = true;
    state.team[id] ??= 1;
  }
  for (const { id } of CHARACTERS) {
    const level = Math.min(SKILL_PRICES.length, whole(raw.skills?.[id]));
    if (level) state.skills[id] = level;
  }
}
