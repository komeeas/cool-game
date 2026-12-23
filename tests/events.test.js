import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { EVENTS, PRESTIGE } from '../src/config.js';
import { catchEvent, eventById, nextDelay, pickEvent, play } from '../src/events.js';
import { collectOffline, createState, playerClickValue, restoreState, steadyIncome, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { achievementView, fillOrders } from '../src/quests.js';
import { exportCode, readCode } from '../src/transfer.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} и ${b}`);
const withCat = () => Object.assign(createState(0), { team: { cat: 1 } }); // 24 монеты в секунду

test('у каждого события есть картинка', async () => {
  for (const { id } of EVENTS.kinds) await access(new URL(`../assets/events/${id}.webp`, import.meta.url));
});

test('события выпадают по весам, паузы в заданных границах', () => {
  const n = 40000;
  const count = {};
  for (let i = 0; i < n; i += 1) { const { id } = pickEvent(); count[id] = (count[id] ?? 0) + 1; }
  const total = EVENTS.kinds.reduce((sum, e) => sum + e.weight, 0);
  for (const e of EVENTS.kinds) assert.ok(Math.abs(count[e.id] / n - e.weight / total) < 0.015, e.id);
  assert.equal(pickEvent(() => 0.9999999999).id, EVENTS.kinds.at(-1).id);

  const s = createState(0);
  assert.equal(nextDelay(s), EVENTS.first);
  s.stats.events = 1;
  assert.deepEqual([nextDelay(s, () => 0), nextDelay(s, () => 1)], EVENTS.every);
});

test('золотая монета умножает доход и заканчивается точно в срок', () => {
  const { income, lasts } = eventById.gold;
  const s = withCat();
  assert.deepEqual(catchEvent(s, 'gold'), { coins: 0, tokens: 0 });
  near(teamIncome(s), 24 * income);
  near(steadyIncome(s), 24);
  // Кот кликает раз в 2,5 с, и длинный шаг начисляет столько же, сколько короткие.
  const small = structuredClone(s);
  const timers = {};
  play(s, {}, 60);
  for (let i = 0; i < 600; i += 1) play(small, timers, 0.1);
  near(s.coins, 24 * (lasts * income + 60 - lasts));
  near(small.coins, s.coins);
  assert.deepEqual([s.effects, small.effects], [{}, {}]);
});

test('повторная поимка продлевает усиление до полного срока, а не складывает', () => {
  const s = withCat();
  catchEvent(s, 'gold');
  play(s, {}, 5);
  catchEvent(s, 'gold');
  near(s.effects.gold, eventById.gold.lasts);
});

test('энергетик усиливает только клик игрока', () => {
  const s = withCat();
  const click = playerClickValue(s);
  s.effects.energy = 1;
  near(teamIncome(s), 24);
  assert.ok(playerClickValue(s) >= click * eventById.energy.click);
});

test('кошелёк даёт доход без усилений, новичку не меньше минимума; Гусь отдаёт жетон', () => {
  const fresh = createState(0);
  assert.equal(catchEvent(fresh, 'purse').coins, eventById.purse.min);
  const s = withCat();
  s.effects.gold = 5;
  assert.equal(catchEvent(s, 'purse').coins, 24 * eventById.purse.seconds);
  assert.deepEqual([s.coins, s.earned, s.stats.earned], Array(3).fill(24 * eventById.purse.seconds));
  assert.deepEqual(catchEvent(s, 'thief'), { coins: 0, tokens: 1 });
  assert.deepEqual([s.tokens, s.stats.events], [1, 2]);
});

test('усиления не влияют на офлайн, задания, сохранение и код переноса', () => {
  const s = withCat();
  s.team.dragon = 1;
  const calm = structuredClone(s);
  s.effects = { gold: 10, energy: 10 };
  assert.equal(achievementView(s, 'income').value, achievementView(calm, 'income').value);
  fillOrders(s, () => 0.4); fillOrders(calm, () => 0.4);
  assert.deepEqual(s.orders, calm.orders);
  assert.deepEqual(restoreState(JSON.parse(JSON.stringify(s)), 1).effects, {});
  assert.deepEqual(readCode(exportCode(s)).state.effects, {});
  assert.equal(collectOffline(s, 3600e3).amount, collectOffline(calm, 3600e3).amount);
});

test('пойманное считается в достижениях, переплавка снимает усиления', () => {
  const s = createState(0);
  for (let i = 0; i < 5; i += 1) catchEvent(s, 'gold');
  assert.equal(achievementView(s, 'events').done, true);
  s.earned = PRESTIGE.unlock;
  remelt(s);
  assert.deepEqual([s.effects, s.stats.events], [{}, 5]);
});
