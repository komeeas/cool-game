// Персонажи и их способности. Выпал из капсулы — значит в команде навсегда: переплавка его не забирает.
import { CHARACTERS, SKILL_PRICES } from './config.js';

/** Персонаж с тобой: он выпадал из капсул или пришёл за дни в игре. */
export const isForever = (state, id) => (state.team[id] ?? 0) > 0;

/** Все, кто сейчас в команде. Отсюда же берутся и походы, и способности. */
export const foreverTeam = (state) => Object.keys(state.team).filter((id) => state.team[id] > 0);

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

/** Читает фрагменты и улучшения способностей из сохранения, битое пропускает. */
export function restoreForever(state, raw) {
  const whole = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  state.fragments = whole(raw.fragments);
  for (const { id } of CHARACTERS) {
    const level = Math.min(SKILL_PRICES.length, whole(raw.skills?.[id]));
    if (level) state.skills[id] = level;
  }
}
