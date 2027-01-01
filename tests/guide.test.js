import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE } from '../src/config.js';
import { createState, pull, restoreState } from '../src/game.js';
import { guideStep, isOpen, learn } from '../src/guide.js';
import { exportCode, readCode } from '../src/transfer.js';

const openParts = (state) => GUIDE.filter((g) => isOpen(state, g.id)).map((g) => g.id);

test('обучение: сначала клики, потом капсула, потом команда', () => {
  const state = createState();
  assert.equal(guideStep(state), 'click');
  assert.deepEqual(openParts(state), []);
  state.coins = 25;
  assert.equal(guideStep(state), 'pull');
  pull(state, 1);
  assert.equal(guideStep(state), 'team');
  assert.deepEqual(openParts(state), ['team']);
  learn(state, 'team');
  assert.equal(guideStep(state), null);
});

test('обучение: части открываются по одной и объясняются по очереди', () => {
  const state = createState();
  const seen = [];
  for (let n = 1; n <= 30; n += 1) {
    state.stats.capsules = n;
    const before = openParts(state).length;
    const step = guideStep(state);
    if (step) { seen.push(step); learn(state, step); }
    assert.ok(before - seen.length <= 0, 'за раз открывается не больше одной части');
  }
  const next = () => { const step = guideStep(state); if (step) { seen.push(step); learn(state, step); } return guideStep(state); };
  state.stats.sigils = 1;
  assert.equal(next(), null, 'печати объясняются после первой победы');
  state.stats.earned = 1e5;
  assert.equal(next(), null, 'уровни объясняются, когда монет стало больше');
  state.stats.earned = 1e6;
  assert.equal(next(), null, 'плавка объясняется после миллиона за заход');
  for (const id of ['sock', 'rock']) state.team[id] = 1;
  assert.equal(next(), null, 'для походов нужны трое');
  state.team.whale = 1;
  next();
  assert.deepEqual(seen, GUIDE.map((g) => g.id));
});

test('обучение: если открылось сразу несколько частей, подсказки идут по порядку', () => {
  const state = createState();
  state.stats.capsules = 11;
  const seen = [];
  for (let step = guideStep(state); step; step = guideStep(state)) { seen.push(step); learn(state, step); }
  assert.deepEqual(seen, ['team', 'upgrades', 'quests', 'daily']);
});

test('обучение: прочитанное помнится, а походы открывают только персонажи', () => {
  const state = createState();
  state.stats.capsules = 3;
  state.stats.earned = 2e6;
  state.team = { sock: 1 };
  learn(state, 'team');
  for (const copy of [restoreState(JSON.parse(JSON.stringify(state))), readCode(exportCode(state)).state]) {
    assert.deepEqual(copy.guide, { team: true });
    assert.equal(guideStep(copy), 'upgrades');
    assert.equal(isOpen(copy, 'trips'), false, 'для походов нужно трое');
  }
  state.team = { sock: 1, rock: 1, turtle: 1 };
  assert.equal(isOpen(state, 'trips'), true);
  assert.deepEqual(openParts(state).filter((id) => id === 'trips'), ['trips']);
});
