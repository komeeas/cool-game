import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS, COMBO } from '../src/config.js';
import { bossMaxHp, bossMultiplier, bossOf, bossReward, damageBoss } from '../src/bosses.js';
import { advance, clickCoin, clickPower, collectOffline, createState, restoreState, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';

test('стражи: здоровье растёт, награды растут с потолком, идут по кругу', () => {
  assert.equal(bossMaxHp(1), BOSS.baseHp);
  assert.ok(bossMaxHp(10) > bossMaxHp(9) * 1.3);
  assert.deepEqual(bossReward(1), { tokens: 0, fragments: 1 });
  assert.deepEqual([bossReward(5).tokens, bossReward(50).tokens], [1, 2]);
  assert.deepEqual(bossReward(30), { tokens: 1, fragments: BOSS.fragmentCap });
  assert.equal(bossOf(1).id, 'king');
  assert.equal(bossOf(4).id, bossOf(1).id);
});

test('стражи: урон, победа, награды и корона к доходу', () => {
  const s = createState(0);
  assert.equal(damageBoss(s, 100).length, 0);
  assert.equal(s.boss.hp, BOSS.baseHp - 100);
  const fallen = damageBoss(s, BOSS.baseHp); // добивает первого и бьёт второго на 100
  assert.deepEqual(fallen, [{ level: 1, tokens: 0, fragments: 1 }]);
  assert.deepEqual([s.boss.level, s.boss.hp, s.bossKills, s.tokens, s.fragments], [2, bossMaxHp(2) - 100, 1, 0, 1]);
  assert.equal(bossMultiplier(s), 1.005);
  s.bossKills = 10_000;
  assert.equal(bossMultiplier(s), 1 + BOSS.crownCap * BOSS.crownIncome, 'прибавка корон не выше потолка');
});

test('стражи: сильный удар валит нескольких подряд', () => {
  const s = createState(0);
  const fallen = damageBoss(s, bossMaxHp(1) + bossMaxHp(2) + bossMaxHp(3));
  assert.deepEqual(fallen.map((f) => f.level), [1, 2, 3]);
  assert.equal(s.boss.level, 4);
  assert.equal(s.boss.hp, bossMaxHp(4));
});

test('стражи: доход и клики бьют стража, переплавка его не трогает', () => {
  const s = createState(0);
  s.team.sock = 1; // 1 за клик с учётом способности Носка, раз в 2 секунды
  advance(s, {}, 100);
  assert.equal(s.boss.hp, BOSS.baseHp - 50.5);
  clickCoin(s, 1000);
  const hp = BOSS.baseHp - 51.5;
  assert.equal(s.boss.hp, hp, 'клик игрока тоже наносит урон');
  s.coins = 1e12; s.earned = 1e12; s.bossKills = 3;
  remelt(s, () => 0.5);
  assert.deepEqual([s.boss.level, s.boss.hp, s.bossKills], [1, hp, 3], 'страж и короны остаются после плавки');
});

test('стражи: офлайн-доход бьёт стража на сумму монет', () => {
  const s = createState(0);
  s.team.dragon = 1;
  s.boss.hp = 100;
  const { amount } = collectOffline(s, 3600 * 1000);
  assert.ok(amount > 100);
  assert.ok(s.boss.level > 1 && s.bossKills >= 1);
});

test('стражи: корона усиливает силу клика персонажа', () => {
  const s = createState(0);
  s.team.sock = 1;
  const before = clickPower(s, 'sock');
  const incomeBefore = teamIncome(s);
  s.bossKills = 50;
  assert.ok(Math.abs(clickPower(s, 'sock') / before - 1.25) < 1e-9);
  assert.ok(Math.abs(teamIncome(s) / incomeBefore - 1.25) < 1e-9);
});

test('комбо: растёт от плотных кликов, не растёт от автокликера, спадает от паузы', () => {
  const s = createState(0);
  const at = (t) => clickCoin(s, t);
  assert.deepEqual([at(0).combo, at(10).combo, at(20).combo], [1, 1, 1], 'щелчки чаще 120 мс серию не растят');
  let last;
  for (let i = 1; i <= 60; i += 1) last = at(i * 200);
  assert.equal(last.combo, 61);
  assert.ok(last.mult > 1.6, 'к шестидесятому клику множитель заметно больше одного');
  assert.equal(s.stats.combo, 61);
  assert.equal(at(60 * 200 + COMBO.windowMs + 1).combo, 1, 'пауза длиннее окна сбрасывает серию');
  for (let i = 0; i < 200; i += 1) last = at(100_000 + i * 200);
  assert.equal(last.combo, COMBO.max, 'выше сотни комбо не бывает');
  assert.ok(Math.abs(last.mult - (1 + (COMBO.max - COMBO.start + 1) * COMBO.per)) < 1e-9);
});

test('комбо и стражи: сохранение помнит, битое отбрасывает, протухшее комбо сбрасывает', () => {
  const s = createState(0);
  s.boss = { level: 5, hp: 123 };
  s.bossKills = 7;
  s.combo = 30;
  s.comboAt = 1000;
  s.stats.combo = 30;
  const fresh = restoreState(JSON.parse(JSON.stringify(s)), 1000 + COMBO.windowMs);
  assert.deepEqual([fresh.boss, fresh.bossKills, fresh.combo], [{ level: 5, hp: 123 }, 7, 30]);
  const stale = restoreState(JSON.parse(JSON.stringify(s)), 1000 + COMBO.windowMs + 1);
  assert.equal(stale.combo, 0);
  const fixed = restoreState({ version: 1, boss: { level: -2, hp: 'x' }, bossKills: -1, combo: 9999, comboAt: 5 }, 10);
  assert.deepEqual(fixed.boss, { level: 1, hp: BOSS.baseHp });
  assert.deepEqual([fixed.bossKills, fixed.combo], [0, COMBO.max]);
  assert.equal(restoreState({}, 0).boss.level, 1, 'старые сохранения без стража получают первого');
});
