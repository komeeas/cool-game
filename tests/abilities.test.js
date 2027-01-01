import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityNumber, abilityText, isNight } from '../src/abilities.js';
import { CHARACTERS, OFFLINE, ORDERS, PRESTIGE, SKILL_PRICES } from '../src/config.js';
import {
  advance, characterIncome, clickCoin, clickInterval, clickPower, collectOffline, createState, playerClickValue, pullPrice,
  restoreState, teamIncome, totalLuck,
} from '../src/game.js';
import { remelt, remeltGain, unlockFor } from '../src/prestige.js';
import { fillOrders } from '../src/quests.js';

const withTeam = (...ids) => Object.assign(createState(0), { team: Object.fromEntries(ids.map((id) => [id, 1])) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} и ${b}`);

test('у каждого персонажа есть способность с описанием', () => {
  for (const { id } of CHARACTERS) {
    const s = Object.assign(createState(0), { skills: { [id]: SKILL_PRICES.length } });
    for (const { name, text } of [abilityText(id), abilityText(id, s)]) assert.ok(name && !/undefined|NaN/.test(text), text);
    // Каждая ступень должна быть видна игроку: число меняется и в описании, и в подсказке «Дальше».
    const numbers = SKILL_PRICES.map((_, i) => abilityNumber({ skills: { [id]: i } }, id, 1));
    assert.equal(new Set([abilityNumber(createState(0), id), ...numbers]).size, SKILL_PRICES.length + 1, id);
    assert.ok(abilityText(id, s).text.includes(numbers.at(-1)), id);
  }
});

test('Носок усиливает всех за каждого персонажа', () => {
  near(clickPower(withTeam('cat', 'sock'), 'cat'), 60 * 1.02);
  near(clickPower(withTeam('cat', 'sock', 'rock', 'frog'), 'cat'), 60 * 1.04);
});

test('Мухомор усиливает F, E, D, а Пингвин B, A, S', () => {
  const s = withTeam('mushroom', 'penguin', 'rock', 'cat', 'dragon');
  near(clickPower(s, 'rock'), 3 * 1.5);
  near(clickPower(s, 'mushroom'), 2 * 1.5);
  near(clickPower(s, 'cat'), 60);
  near(clickPower(s, 'dragon'), 6000 * 1.15);
  near(clickPower(s, 'penguin'), 260 * 1.15);
});

test('Сова работает только ночью, офлайн не считается', () => {
  assert.deepEqual([20, 21, 23, 0, 5, 6, 12].map(isNight), [false, true, true, true, true, false, false]);
  const s = withTeam('owl', 'cat');
  const day = teamIncome(s);
  s.night = true;
  near(teamIncome(s), day * 1.25);
  assert.equal(collectOffline(s, 3600e3).amount, Math.floor(day * 3600 * OFFLINE.rate));
  assert.equal(restoreState(JSON.parse(JSON.stringify(s)), 1).night, false);
});

test('Камень поднимает офлайн-доход', () => {
  const s = withTeam('rock');
  assert.equal(collectOffline(s, 3600e3).amount, Math.floor(0.6 * 3600 * 0.6));
});

test('Кликер-3000 ускоряет всех', () => {
  near(clickInterval(withTeam('robot', 'cat'), 'cat'), 2.5 * 0.9);
  const s = withTeam('robot');
  assert.equal(advance(s, {}, 18).find((h) => h.id === 'robot').count, 10);
});

test('Хомяк раз в 30 секунд отдаёт доход команды за 3 секунды', () => {
  const s = withTeam('hamster', 'cat');
  const timers = {};
  assert.ok(!advance(s, timers, 29.9).some((h) => h.big));
  const [bonus] = advance(s, timers, 0.1).filter((h) => h.big);
  near(bonus.amount, 3 * (5 + 24));
  near(teamIncome(s), 29 * 1.1);
});

test('Гусь: крит ×10, средний доход учитывает криты', () => {
  const s = withTeam('goose');
  const [hit] = advance(s, {}, 1.6, () => 0.05);
  assert.deepEqual([hit.count, hit.amount, hit.big], [2, 1400, true]);
  const [plain] = advance(s, {}, 1.6, () => 0.5);
  assert.deepEqual([plain.amount, plain.big], [140, false]);
  near(characterIncome(s, 'goose'), (70 * 1.9) / 0.8);
});

test('начисленное совпадает со средним доходом полной команды', () => {
  const s = withTeam(...CHARACTERS.map((c) => c.id));
  let i = 0;
  const seconds = 36000;
  const income = teamIncome(s);
  advance(s, {}, seconds, () => (i++ % 10) / 10);
  assert.ok(Math.abs(s.coins / seconds / income - 1) < 0.001);
});

test('Лягушка усиливает клик, Осьминог каждый восьмой', () => {
  assert.equal(playerClickValue(withTeam('frog', 'cat')), Math.floor((1 + teamIncome(withTeam('frog', 'cat')) * 0.1) * 1.2));
  const s = withTeam('octopus');
  const usual = playerClickValue(s);
  const clicks = Array.from({ length: 16 }, () => clickCoin(s));
  assert.deepEqual(clicks.map((c) => c.big).flatMap((b, i) => (b ? [i + 1] : [])), [8, 16]);
  assert.equal(clicks[7].value, usual * 8);
  assert.equal(clicks[6].value, usual);
});

test('Кот снижает цену, Рыбка даёт удачу, Ёж сокращает поручения', () => {
  const plain = Object.assign(createState(0), { pulls: 50 });
  near(pullPrice({ ...plain, team: { cat: 1 } }) / pullPrice(plain), 0.92);
  assert.equal(totalLuck(withTeam('goldfish')), 3);
  const s = withTeam('hedgehog');
  fillOrders(s, () => 0);
  assert.equal(s.orders[0].target, ORDERS[0].target * 0.8);
});

test('Дракон добавляет слитки, только если он в команде', () => {
  const s = withTeam('sock');
  s.earned = unlockFor(s.remelts);
  assert.equal(remeltGain(s), 3);
  s.team.dragon = 1;
  assert.equal(remeltGain(s), 4);
  assert.equal(remelt(s), 4);
  // после переплавки порог вырос, поэтому тот же заработок уже не даёт слитков
  s.earned = unlockFor(s.remelts) - 1;
  assert.equal(remeltGain(s), 0);
  s.earned = unlockFor(s.remelts);
  assert.equal(remeltGain(s), 4, 'Дракон всё ещё в команде: он никуда не пропал');
  s.earned = 0; s.team.dragon = 1;
  assert.equal(remeltGain(s), 0);
});
