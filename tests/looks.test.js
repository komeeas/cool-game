import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { LOOKS, PRESTIGE } from '../src/config.js';
import { SAVE_VERSION, characterById, createState, restoreState, teamIncome } from '../src/game.js';
import { buyLook, looksOf, lookStatus, wearLook, wornLook } from '../src/looks.js';
import { remelt } from '../src/prestige.js';
import { exportCode, readCode } from '../src/transfer.js';

const rich = () => Object.assign(createState(0), { tokens: 100, team: { cat: 5, goose: 1 }, discovered: { cat: true, goose: true } });

test('у каждого облика есть персонаж, цена и картинка', async () => {
  assert.equal(new Set(LOOKS.map((l) => l.id)).size, LOOKS.length);
  for (const l of LOOKS) {
    assert.ok(characterById[l.character] && l.name && Number.isInteger(l.price) && l.price > 0);
    await access(new URL(`../assets/looks/${l.id}.webp`, import.meta.url));
  }
  assert.deepEqual(looksOf('cat').map((l) => l.id), ['cat-newyear']);
});

test('облик покупается один раз, сразу надевается и не меняет доход', () => {
  const s = rich();
  const income = teamIncome(s);
  assert.equal(lookStatus(s, 'cat-newyear'), 'sale');
  assert.equal(buyLook(s, 'cat-newyear'), true);
  assert.deepEqual([s.tokens, wornLook(s, 'cat'), lookStatus(s, 'cat-newyear')], [70, 'cat-newyear', 'worn']);
  assert.equal(buyLook(s, 'cat-newyear'), false);
  assert.equal(s.tokens, 70);
  assert.equal(teamIncome(s), income);
});

test('без жетонов или без персонажа облик не купить', () => {
  const s = rich();
  s.tokens = 29;
  assert.equal(buyLook(s, 'cat-newyear'), false);
  s.tokens = 500;
  assert.equal(lookStatus(s, 'dragon-ice'), 'locked');
  assert.equal(buyLook(s, 'dragon-ice'), false);
  assert.deepEqual([s.tokens, s.looks, s.worn], [500, {}, {}]);
});

test('облик можно снять и надеть снова, чужой или некупленный — нельзя', () => {
  const s = rich();
  buyLook(s, 'cat-newyear');
  wearLook(s, 'cat', null);
  assert.deepEqual([wornLook(s, 'cat'), lookStatus(s, 'cat-newyear')], [null, 'owned']);
  assert.equal(wearLook(s, 'cat', 'cat-newyear'), true);
  assert.equal(wearLook(s, 'goose', 'cat-newyear'), false);
  assert.equal(wearLook(s, 'goose', 'goose-pirate'), false);
  assert.equal(wornLook(s, 'goose'), null);
});

test('облики переживают переплавку, сохранение и перенос', () => {
  const s = rich();
  buyLook(s, 'cat-newyear');
  buyLook(s, 'goose-pirate');
  wearLook(s, 'goose', null);
  s.earned = PRESTIGE.unlock;
  assert.ok(remelt(s) > 0);
  for (const copy of [s, restoreState(JSON.parse(JSON.stringify(s))), readCode(exportCode(s)).state]) {
    assert.deepEqual(copy.looks, { 'cat-newyear': true, 'goose-pirate': true });
    assert.deepEqual(copy.worn, { cat: 'cat-newyear' });
  }
});

test('битое сохранение не даёт обликов', () => {
  const s = restoreState({ version: SAVE_VERSION, looks: { 'cat-newyear': 1, nope: true, 'goose-pirate': true }, worn: { cat: 'cat-newyear', goose: 'cat-newyear', nope: 'x' } });
  assert.deepEqual([s.looks, s.worn], [{ 'goose-pirate': true }, {}]);
  assert.deepEqual([restoreState({ version: SAVE_VERSION }).looks, restoreState({ version: SAVE_VERSION, looks: null, worn: 5 }).worn], [{}, {}]);
});
