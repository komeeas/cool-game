// Двойной доход за просмотр рекламы. Просмотры считаются по календарным дням игрока.
import { AD } from './config.js';
import { dayNumber } from './daily.js';

export const adsLeft = (state, date = new Date()) => (
  state.adDay === dayNumber(date) ? Math.max(0, AD.perDay - state.adCount) : AD.perDay
);

/** Усиливает доход за досмотренный ролик. Если усиление ещё идёт, время прибавляется. Возвращает, дана ли награда. */
export function rewardAd(state, date = new Date()) {
  if (!adsLeft(state, date)) return false;
  const today = dayNumber(date);
  state.adCount = state.adDay === today ? state.adCount + 1 : 1;
  state.adDay = today;
  state.adBoost += AD.seconds;
  return true;
}
