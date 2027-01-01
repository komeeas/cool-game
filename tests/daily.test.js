import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, CHARACTERS, DAILY, PRESTIGE, SPECIAL_RANK } from '../src/config.js';
import { claimDay, dailyWeek, dayNumber, pendingDays, visit } from '../src/daily.js';
import { SAVE_VERSION, characterById, characterIncome, createState, pull, restoreState } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { exportCode, readCode } from '../src/transfer.js';

const at = (day, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute); // местное время
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} и ${b}`);

/** Состояние после days дней в игре; награды забраны, если claim. */
function after(days, claim = true) {
  const s = createState(0);
  for (let d = 1; d <= days; d += 1) { visit(s, at(d)); if (claim) claimDay(s); }
  return s;
}

test('день засчитывается один раз и меняется в местную полночь', () => {
  const s = createState(0);
  assert.equal(visit(s, at(1, 0, 1)), true);
  assert.equal(visit(s, at(1, 23, 59)), false);
  assert.equal(visit(s, at(2, 0, 0)), true);
  assert.equal(s.days, 2);
  assert.equal(dayNumber(at(2, 0, 0)) - dayNumber(at(1, 23, 59)), 1);
});

test('пропущенные дни не сбрасывают счёт', () => {
  const s = createState(0);
  for (const d of [1, 5, 20]) visit(s, at(d));
  assert.equal(s.days, 3);
});

test('перевод часов: назад на день ничего не даёт, из далёкого будущего счёт оживает', () => {
  const s = after(1);
  visit(s, at(30));
  assert.equal(visit(s, at(29)), false);
  assert.equal(visit(s, at(30)), false, 'перелёт на запад не даёт лишний день');
  assert.equal(visit(s, at(3)), false);
  assert.equal(visit(s, at(4)), true);
  assert.equal(s.days, 3);
});

test('награды выдаются по порядку и только за сыгранные дни', () => {
  const s = after(3, false);
  assert.equal(pendingDays(s), 3);
  assert.deepEqual(dailyWeek(s).map((c) => c.status), ['ready', 'ready', 'ready', 'next', 'next', 'next', 'next']);
  const got = [claimDay(s), claimDay(s), claimDay(s)];
  assert.deepEqual(got.map((g) => g.tokens), DAILY.rewards.slice(0, 3).map((r) => r.tokens));
  assert.equal(claimDay(s), null);
  assert.equal(s.tokens, got.reduce((sum, g) => sum + g.tokens, 0));
  assert.deepEqual(dailyWeek(s).map((c) => c.status), ['claimed', 'claimed', 'claimed', 'next', 'next', 'next', 'next']);
});

test('седьмой день приводит Черепаху, четырнадцатый даёт жетоны', () => {
  const s = after(6);
  assert.equal(s.team.turtle, undefined);
  visit(s, at(7));
  assert.deepEqual(claimDay(s), { day: 7, character: 'turtle' });
  assert.equal(s.discovered.turtle, true);
  assert.deepEqual(dailyWeek(s).map((c) => c.day), [1, 2, 3, 4, 5, 6, 7], 'полная неделя видна до следующего дня');
  visit(s, at(8));
  assert.deepEqual(dailyWeek(s).map((c) => c.day), [8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(dailyWeek(s).at(-1).reward, { tokens: 10 });
  const later = after(13);
  visit(later, at(14));
  assert.deepEqual(claimDay(later), { day: 14, tokens: 10 });
  assert.equal(later.team.turtle, 1);
});

test('доход Черепахи растёт с каждым днём, остальных это не касается', () => {
  const s = after(7);
  s.team.cat = 1;
  near(characterIncome(s, 'turtle'), 1000 * 1.7);
  s.days = 30;
  near(characterIncome(s, 'turtle'), 1000 * 4);
  near(characterIncome(s, 'cat'), 24);
});

test('Черепаха не выпадает из капсул и переживает переплавку', () => {
  assert.deepEqual(CHARACTERS.filter((c) => c.rank === SPECIAL_RANK).map((c) => c.id), ['turtle']);
  const s = Object.assign(after(14), { coins: 1e15, earned: PRESTIGE.unlock });
  for (const got of pull(s, 500)) assert.notEqual(characterById[got.id].rank, SPECIAL_RANK);
  s.team.whale = 5;
  const team = Object.keys(s.team).sort();
  remelt(s);
  assert.deepEqual(Object.keys(s.team).sort(), team, 'никто не пропал');
  assert.deepEqual([s.team.turtle, s.team.whale], [1, 5], 'уровни остались');
  assert.deepEqual([s.days, s.daysClaimed], [14, 14]);
});

test('дни переживают сохранение и перенос, битые значения не дают наград', () => {
  const s = after(9);
  for (const copy of [restoreState(JSON.parse(JSON.stringify(s)), 1), readCode(exportCode(s)).state]) {
    assert.deepEqual([copy.days, copy.daysClaimed, copy.lastDay, copy.team], [s.days, s.daysClaimed, s.lastDay, s.team]);
    assert.equal(visit(copy, at(9, 20)), false, 'второе устройство в тот же день лишнего не даёт');
  }
  const broken = restoreState({ version: SAVE_VERSION, days: 2, daysClaimed: 50, lastDay: 'x' }, 1);
  assert.deepEqual([broken.days, broken.daysClaimed, broken.lastDay], [2, 2, 0]);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'found').tiers.at(-1)[0], CHARACTERS.length);
});
