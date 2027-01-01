import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityNumber } from '../src/abilities.js';
import { CHARACTERS, LEVEL, PRESTIGE, SKILL_PRICES, SKILL_UP } from '../src/config.js';
import { canImprove, foreverTeam, improve, isForever, skillPrice } from '../src/forever.js';
import { createState, pullPrice, restoreState, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { exportCode, readCode } from '../src/transfer.js';

const make = (fields) => Object.assign(createState(0), fields);

test('навсегда: любой выпавший персонаж остаётся в команде, у всех есть способность', () => {
  const s = make({ team: { cat: 7, goose: 1 } });
  assert.deepEqual(foreverTeam(s), ['cat', 'goose']);
  assert.equal(isForever(s, 'cat'), true);
  assert.equal(isForever(s, 'sock'), false);
  assert.deepEqual(Object.keys(SKILL_UP).sort(), CHARACTERS.map((c) => c.id).sort());
});

test('навсегда: переплавка оставляет всех с их уровнями', () => {
  const s = make({ earned: PRESTIGE.unlock, team: { cat: 30, goose: 9, whale: 4, turtle: 1 } });
  Object.assign(s, { fragments: 4, skills: { cat: 2 } });
  assert.ok(remelt(s) > 0);
  assert.deepEqual(s.team, { cat: 30, goose: 9, whale: 4, turtle: 1 });
  assert.deepEqual([s.skills, s.fragments], [{ cat: 2 }, 4]);
  assert.deepEqual(foreverTeam(s), ['cat', 'goose', 'whale', 'turtle']);
});

test('способности: улучшаются у персонажей из команды и до предела', () => {
  const s = make({ fragments: 1000, team: { cat: 1, whale: 1 } });
  assert.equal(improve(s, 'sock'), false, 'кого нет в команде, того не улучшить');
  const [price, income] = [pullPrice(s, 10), teamIncome(s)];
  for (const cost of SKILL_PRICES) {
    assert.equal(skillPrice(s, 'cat'), cost);
    assert.equal(improve(s, 'cat'), true);
  }
  assert.equal(s.fragments, 1000 - SKILL_PRICES.reduce((a, b) => a + b, 0));
  assert.equal(skillPrice(s, 'cat'), null);
  assert.equal(improve(s, 'cat'), false);
  assert.ok(pullPrice(s, 10) < price, 'Кот со способностью делает капсулы дешевле');
  for (let i = 0; i < SKILL_PRICES.length; i += 1) improve(s, 'whale');
  assert.ok(teamIncome(s) > income, 'Космокит со способностью приносит больше');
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

test('уровни персонажей: у всех один потолок и одна цена', () => {
  assert.equal(LEVEL.max, 1000);
  assert.ok(LEVEL.base > 0 && LEVEL.growth > 1);
  const s = make({ team: { sock: 1, whale: 1 } });
  s.coins = 1e9;
  assert.equal(foreverTeam(s).length, 2);
});

test('навсегда: сохранение и код помнят фрагменты и способности, битое отбрасывается', () => {
  const s = make({ fragments: 7, team: { cat: 3 }, discovered: { cat: true }, skills: { cat: 2 } });
  for (const copy of [restoreState(JSON.parse(JSON.stringify(s)), 0), readCode(exportCode(s, 0), 0).state]) {
    for (const key of ['fragments', 'team', 'skills']) assert.deepEqual(copy[key], s[key], key);
  }
  const broken = restoreState({ version: s.version, fragments: -3, skills: { cat: 99, y: 1 } }, 0);
  assert.deepEqual([broken.fragments, broken.skills], [0, { cat: SKILL_PRICES.length }]);
});
