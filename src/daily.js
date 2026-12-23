// Награды за вход. Дни копятся и не сгорают: пропуск ничего не отнимает.
import { DAILY } from './config.js';

const DAY = 24 * 3600 * 1000;
const WEEK = DAILY.rewards.length;

/** Номер календарного дня по местному времени игрока. */
export const dayNumber = (date) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / DAY);

/** Отмечает сыгранный день. Возвращает true, если он новый. */
export function visit(state, date = new Date()) {
  const today = dayNumber(date);
  if (today > state.lastDay) {
    state.lastDay = today;
    state.days += 1;
    return true;
  }
  // Часы были переведены далеко вперёд и вернулись: иначе новые дни не считались бы до той даты.
  // На один день назад дата сдвигается и при перелёте, это не трогаем.
  if (state.lastDay - today > 1) state.lastDay = today;
  return false;
}

/** Сколько наград ждёт игрока. */
export const pendingDays = (state) => Math.max(0, state.days - state.daysClaimed);

/** Награда за день: { tokens } или { character }. */
export function rewardOf(day) {
  const { tokens, character, again } = DAILY.rewards[(day - 1) % WEEK];
  if (character && day <= WEEK) return { character };
  return { tokens: tokens ?? again };
}

/** Неделя наград, на которой сейчас игрок: [{ day, reward, status }], status — claimed, ready или next. */
export function dailyWeek(state) {
  const current = pendingDays(state) ? state.daysClaimed + 1 : Math.max(1, state.daysClaimed);
  const start = Math.floor((current - 1) / WEEK) * WEEK;
  return DAILY.rewards.map((_, i) => {
    const day = start + i + 1;
    return { day, reward: rewardOf(day), status: day <= state.daysClaimed ? 'claimed' : day <= state.days ? 'ready' : 'next' };
  });
}

/** Забирает самую раннюю награду. Возвращает { day, tokens } или { day, character }, null — ждать нечего. */
export function claimDay(state) {
  if (!pendingDays(state)) return null;
  state.daysClaimed += 1;
  const day = state.daysClaimed;
  const { tokens, character } = rewardOf(day);
  if (!character) {
    state.tokens += tokens;
    return { day, tokens };
  }
  state.team[character] = 1; // уровней у него нет, растёт от дней в игре
  state.discovered[character] = true;
  return { day, character };
}
