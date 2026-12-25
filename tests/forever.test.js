import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityNumber } from '../src/abilities.js';
import { CHARACTERS, KEEP_PRICE, PRESTIGE, RANKS, SKILL_PRICES, SKILL_UP } from '../src/config.js';
import {
  canImprove, canKeep, foreverTeam, freeIngots, improve, isForever, keep, KEEPABLE, keepStatus, skillPrice,
} from '../src/forever.js';
import { clickPower, createState, ingotMultiplier, pullPrice, restoreState, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { exportCode, readCode } from '../src/transfer.js';

const make = (fields) => Object.assign(createState(0), fields);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} и ${b}`);

test('навсегда: цена есть у всех, кроме SS и Черепахи, и растёт с рангом', () => {
  assert.deepEqual(CHARACTERS.filter((c) => !KEEPABLE.includes(c)).map((c) => c.rank).sort(), ['EX', 'SS', 'SS', 'SS']);
  const prices = RANKS.filter((r) => r.id !== 'SS').map((r) => KEEP_PRICE[r.id]);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  assert.ok(PRESTIGE.firstReward >= 2 * KEEP_PRICE.F, 'первой переплавки хватает хотя бы на двоих');
  assert.deepEqual(Object.keys(SKILL_UP).sort(), CHARACTERS.map((c) => c.id).sort());
});

test('навсегда: купить можно только найденного и только на свои слитки, прибавка остаётся', () => {
  const s = make({ ingots: 6, team: { goose: 7 }, discovered: { goose: true, cat: true } });
  const income = ingotMultiplier(s.ingots);
  assert.equal(keepStatus(s, 'owl'), 'locked');
  assert.equal(keep(s, 'owl'), false);
  assert.equal(canKeep(s, 'goose'), false, 'нужно 8 слитков');
  assert.equal(keep(s, 'cat'), true);
  assert.deepEqual([s.team.cat, freeIngots(s), ingotMultiplier(s.ingots)], [1, 1, income]);
  assert.equal(keep(s, 'cat'), false, 'второй раз не продаётся');
  s.ingots = 20;
  assert.equal(keep(s, 'goose'), true);
  assert.equal(s.team.goose, 7, 'уровень этого захода не теряется');
  assert.equal(keep(make({ ingots: 99, team: { whale: 1 }, discovered: { whale: true } }), 'whale'), false);
});

test('навсегда: переплавка оставляет купленных, SS и Черепаху с 1 уровня, остальные сгорают', () => {
  const s = make({ earned: PRESTIGE.unlock, team: { cat: 30, goose: 9, whale: 4, turtle: 1 }, kept: { cat: true } });
  assert.deepEqual(foreverTeam(s), ['cat', 'whale', 'turtle']);
  Object.assign(s, { fragments: 4, skills: { cat: 2 } });
  assert.ok(remelt(s) > 0);
  assert.deepEqual(s.team, { cat: 1, whale: 1, turtle: 1 });
  assert.deepEqual([s.kept, s.skills, s.fragments], [{ cat: true }, { cat: 2 }, 4]);
  assert.equal(freeIngots(s), s.ingots);
});

test('способности: улучшаются только у персонажей навсегда и до предела', () => {
  const s = make({ fragments: 1000, team: { cat: 1, sock: 1, whale: 1 }, kept: { cat: true } });
  assert.equal(improve(s, 'sock'), false);
  const [price, power] = [pullPrice(s, 10), clickPower(s, 'cat')];
  for (const cost of SKILL_PRICES) {
    assert.equal(skillPrice(s, 'cat'), cost);
    assert.equal(improve(s, 'cat'), true);
  }
  assert.equal(s.fragments, 1000 - SKILL_PRICES.reduce((a, b) => a + b, 0));
  assert.equal(skillPrice(s, 'cat'), null);
  assert.equal(improve(s, 'cat'), false);
  assert.ok(pullPrice(s, 10) < price);
  improve(s, 'whale');
  near(clickPower(s, 'cat') / power, 1.36 / 1.3);
  s.fragments = 0;
  assert.equal(canImprove(s, 'whale'), false);
});

test('способности: каждая ступень делает лучше, а не хуже', () => {
  for (const { id } of CHARACTERS) {
    const [key] = Object.keys(SKILL_UP[id]);
    assert.ok(SKILL_UP[id][key] > 0, id);
    assert.notEqual(abilityNumber(null, id), abilityNumber(null, id, 1));
  }
  const all = make({ team: Object.fromEntries(CHARACTERS.map((c) => [c.id, 1])) });
  const before = teamIncome(all);
  for (const c of CHARACTERS) all.skills[c.id] = SKILL_PRICES.length;
  assert.ok(teamIncome(all) > before);
});

test('навсегда: сохранение и код помнят всё, битое отбрасывается, старое читается', () => {
  const s = make({ ingots: 9, spent: 5, fragments: 7, team: { cat: 3 }, discovered: { cat: true }, kept: { cat: true }, skills: { cat: 2 } });
  for (const copy of [restoreState(JSON.parse(JSON.stringify(s)), 0), readCode(exportCode(s, 0), 0).state]) {
    for (const key of ['ingots', 'spent', 'fragments', 'team', 'kept', 'skills']) assert.deepEqual(copy[key], s[key], key);
  }
  const broken = restoreState({ version: 1, ingots: 2, spent: 50, fragments: -3, kept: { cat: true, whale: true, x: true }, skills: { cat: 99, y: 1 } }, 0);
  assert.deepEqual([freeIngots(broken), broken.fragments, broken.kept, broken.team, broken.skills], [0, 0, { cat: true }, { cat: 1 }, { cat: SKILL_PRICES.length }]);
  const old = restoreState({ version: 1, ingots: 4, team: { whale: 2 } }, 0);
  assert.deepEqual([freeIngots(old), old.kept, isForever(old, 'whale')], [4, {}, true]);
});
