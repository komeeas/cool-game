import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CHARACTERS, FIND_INCOME, PARTY_SIZE, PRESTIGE, SPECIAL_RANK, TRIP_POWER, TRIPS } from '../src/config.js';
import { play } from '../src/events.js';
import { KEEPABLE } from '../src/forever.js';
import { characterIncome, collectOffline, createState, discountFactor, restoreState, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { achievementView } from '../src/quests.js';
import { exportCode, readCode } from '../src/transfer.js';
import {
  activeTeam, arrive, canStart, claimTrip, FINDS, isAway, readyToGo, readyTrips, recallTrip, startTrip, tripReward, tripStatus,
} from '../src/trips.js';

const HOUR = 3600e3;
const mark = (ids, value) => Object.fromEntries(ids.map((id) => [id, value]));
/** Команда, где все куплены навсегда. */
const withTeam = (...ids) => Object.assign(createState(0), {
  team: mark(ids, 1), kept: mark(ids.filter((id) => KEEPABLE.some((c) => c.id === id)), true),
});
const near = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(1, b * 1e-6), `${a} ≈ ${b}`);

test('походы: у каждого персонажа ровно один родной маршрут, у находок есть картинки', () => {
  assert.deepEqual(TRIPS.flatMap((t) => t.suited).sort(), CHARACTERS.map((c) => c.id).sort());
  assert.equal(new Set(FINDS.map((f) => f.id)).size, FINDS.length);
  for (const f of FINDS) assert.ok(existsSync(new URL(`../assets/finds/${f.id}.webp`, import.meta.url)), f.id);
  for (const r of [...new Set(CHARACTERS.map((c) => c.rank)), SPECIAL_RANK]) assert.ok(TRIP_POWER.ranks[r] > 0);
});

test('походы: ушедшие не кликают, их способности не работают, один всегда остаётся', () => {
  const s = withTeam('cat', 'hamster', 'goose');
  const cheap = discountFactor(s);
  const income = teamIncome(s);
  assert.equal(canStart(s, 'mine', ['cat', 'hamster', 'goose']), false);
  assert.equal(canStart(s, 'mine', []), false);
  assert.equal(canStart(s, 'mine', ['cat', 'cat']), false);
  assert.equal(canStart(s, 'mine', ['whale']), false);
  assert.equal(startTrip(s, 'mine', ['cat', 'hamster'], 0), true);
  assert.deepEqual(activeTeam(s), ['goose']);
  assert.ok(discountFactor(s) > cheap);
  assert.ok(teamIncome(s) < income);
  assert.deepEqual([...new Set(play(s, {}, 60, () => 0.5).map((h) => h.id))], ['goose']);
  assert.equal(startTrip(s, 'sea', ['cat'], 0), false, 'в двух местах сразу быть нельзя');
  assert.equal(startTrip(s, 'mine', ['goose'], 0), false, 'маршрут занят');
});

test('походы: ходят только SS, Черепаха и купленные навсегда', () => {
  const s = withTeam('whale', 'turtle', 'cat', 'goose');
  delete s.kept.goose;
  assert.deepEqual(readyToGo(s), ['whale', 'turtle', 'cat']);
  assert.equal(canStart(s, 'sea', ['goose']), false);
  assert.equal(startTrip(s, 'sea', ['whale', 'turtle', 'cat'], 0), true, 'у монеты остаётся Гусь');
  assert.deepEqual(readyToGo(s), []);
});

test('походы: через срок отряд сам возвращается к монете, добыча ждёт', () => {
  const s = withTeam('cat', 'hamster');
  s.finds.acorn = true; // первая находка на маршруте попадается точно, вторая — как повезёт
  startTrip(s, 'forest', ['cat'], 0);
  assert.equal(arrive(s, HOUR - 1), false);
  assert.equal(claimTrip(s, 'forest', () => 0, HOUR - 1), null);
  assert.equal(arrive(s, HOUR), true);
  assert.equal(isAway(s, 'cat'), false);
  assert.equal(tripStatus(s, 'forest', HOUR), 'done');
  assert.equal(readyTrips(s, HOUR), 1);
  const got = claimTrip(s, 'forest', () => 0.99, HOUR);
  assert.equal(got.find, null);
  assert.equal(s.tokens, got.tokens);
  assert.ok(got.fragments >= 1);
  assert.equal(s.fragments, got.fragments);
  assert.equal(s.stats.trips, 1);
  assert.equal(achievementView(s, 'trips').done, true);
  assert.equal(claimTrip(s, 'forest', () => 0, HOUR), null, 'дважды не забрать');
});

test('походы: добыча растёт от ранга и родного маршрута, первая находка точно', () => {
  for (const { id, tokens, fragments, chance, suited } of TRIPS) {
    const s = createState(0);
    const strong = CHARACTERS.filter((c) => suited.includes(c.id)).slice(-PARTY_SIZE).map((c) => c.id);
    assert.deepEqual(tripReward(s, id, strong), { tokens: tokens[1], fragments: fragments[1], chance: 1 });
    s.finds[TRIPS.find((t) => t.id === id).finds[0].id] = true;
    assert.equal(tripReward(s, id, strong).chance, chance[1]);
    assert.ok(tripReward(s, id, [strong[0]]).chance < chance[1]);
  }
  const s = createState(0);
  s.finds.acorn = true;
  assert.ok(tripReward(s, 'forest', ['mushroom']).chance > tripReward(s, 'forest', ['sock']).chance);
});

test('походы: находки не повторяются, каждая прибавляет доход, потом вместо них жетоны', () => {
  const s = withTeam('dragon', 'hamster');
  const base = characterIncome(s, 'dragon');
  const route = TRIPS.find((t) => t.id === 'mine');
  for (let i = 1; i <= route.finds.length; i += 1) {
    startTrip(s, 'mine', ['hamster'], 0);
    assert.ok(claimTrip(s, 'mine', () => 0, route.hours * HOUR).find);
    near(characterIncome(s, 'dragon'), base * (1 + FIND_INCOME * i));
  }
  assert.equal(Object.keys(s.finds).length, route.finds.length);
  startTrip(s, 'mine', ['hamster'], 0);
  const before = s.tokens;
  const got = claimTrip(s, 'mine', () => 0, route.hours * HOUR);
  assert.deepEqual([got.find, got.extra], [null, route.extra]);
  assert.equal(s.tokens, before + got.tokens + route.extra);
});

test('походы: офлайн ушедшие зарабатывают только после возвращения', () => {
  const both = withTeam('cat', 'goose');
  const alone = withTeam('goose');
  const s = withTeam('cat', 'goose');
  startTrip(s, 'forest', ['cat'], 0);
  const got = collectOffline(s, 3 * HOUR).amount;
  near(got, collectOffline(alone, HOUR).amount + collectOffline(both, 2 * HOUR).amount);
  assert.equal(isAway(s, 'cat'), false);

  const long = withTeam('cat', 'goose');
  startTrip(long, 'mine', ['cat'], 0);
  collectOffline(long, 24 * HOUR);
  assert.equal(isAway(long, 'cat'), false, 'вернулся, даже если это после лимита офлайна');
});

test('походы: переплавка поход не прерывает и никого больше не держит', () => {
  const s = Object.assign(withTeam('whale', 'cat', 'hamster'), { earned: PRESTIGE.unlock });
  delete s.kept.hamster;
  s.finds.acorn = true;
  startTrip(s, 'sea', ['whale', 'cat'], 0);
  remelt(s);
  assert.deepEqual(activeTeam(s), ['whale', 'cat']);
  assert.equal(tripStatus(s, 'sea', HOUR), 'going');
  assert.equal(s.finds.acorn, true);
  assert.ok(claimTrip(s, 'sea', () => 0, 4 * HOUR).find);
});

test('походы: можно вернуть раньше без добычи, но не после возвращения', () => {
  const s = withTeam('cat', 'goose');
  startTrip(s, 'forest', ['cat'], 0);
  assert.equal(recallTrip(s, 'forest', HOUR), false, 'добыча уже ждёт');
  assert.equal(recallTrip(s, 'forest', HOUR - 1), true);
  assert.deepEqual([s.trips, s.tokens, s.stats.trips], [{}, 0, 0]);
});

test('походы: сохранение и код помнят всё, битое отбрасывается, часы назад не удлиняют путь', () => {
  const s = withTeam('cat', 'goose');
  s.discovered = { cat: true, goose: true };
  s.finds.pie = true;
  startTrip(s, 'forest', ['cat'], 1000);
  for (const copy of [restoreState(JSON.parse(JSON.stringify(s)), 1000), readCode(exportCode(s, 1000), 1000).state]) {
    assert.deepEqual([copy.trips, copy.finds], [s.trips, s.finds]);
  }
  const broken = restoreState({ version: 1, team: { cat: 1 }, trips: { forest: { party: ['нет', 'cat', 'cat'], endsAt: 5 }, sea: { party: 'cat', endsAt: 5 }, mine: { party: ['cat'] }, x: 1 }, finds: { gold: true } }, 1);
  assert.deepEqual([broken.trips, broken.finds], [{ forest: { party: ['cat'], endsAt: 5, home: false } }, {}]);
  s.trips.forest.endsAt = 1e12;
  arrive(s, 0);
  assert.equal(s.trips.forest.endsAt, HOUR);
});
