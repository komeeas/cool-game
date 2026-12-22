// Прогоняет игру ботом и печатает темп прохождения: npm run simulate
import { CHARACTERS, UPGRADES } from '../src/config.js';
import {
  advance, buyUpgrade, clickCoin, createState, pull, pullPrice, teamIncome, upgradeCost,
} from '../src/game.js';

const CLICKS_PER_SECOND = 4;
const RUNS = 40;
const MARKS = [1, 5, 15, 30, 60, 120, 240, 480]; // минуты

function rngFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const samples = MARKS.map(() => []);
const firsts = {};

for (let run = 0; run < RUNS; run += 1) {
  const state = createState(0);
  const timers = {};
  const rng = rngFrom(run + 1);
  const seen = {};
  for (let s = 1; s <= MARKS.at(-1) * 60; s += 1) {
    // Первые 15 минут игрок активно кликает, дальше заглядывает на 10 секунд в минуту.
    if (s < 900 || s % 60 < 10) for (let i = 0; i < CLICKS_PER_SECOND; i += 1) clickCoin(state);
    advance(state, timers, 1);
    for (const u of UPGRADES) {
      const cost = upgradeCost(state, u.id);
      if (cost !== null && cost < pullPrice(state) * 4) buyUpgrade(state, u.id);
    }
    for (let n = 0; n < 20; n += 1) {
      const got = pull(state, 1, rng);
      if (!got) break;
      for (const g of got) seen[g.rank] ??= s / 60;
    }
    if (Object.keys(state.team).length === CHARACTERS.length) seen.all ??= s / 60;
    const mark = MARKS.indexOf(s / 60);
    if (mark >= 0) samples[mark].push({ pulls: state.pulls, income: teamIncome(state), team: Object.keys(state.team).length, ups: Object.values(state.upgrades).reduce((a, b) => a + b, 0) });
  }
  for (const [k, v] of Object.entries(seen)) (firsts[k] ??= []).push(v);
}

console.log('Медианы по', RUNS, 'прогонам');
console.table(MARKS.map((m, i) => ({
  'минута': m,
  'капсул': median(samples[i].map((x) => x.pulls)),
  'доход/с': Math.round(median(samples[i].map((x) => x.income))),
  'персонажей': median(samples[i].map((x) => x.team)),
  'улучшений': median(samples[i].map((x) => x.ups)),
})));
console.log('Первое появление, минуты:');
console.table(Object.fromEntries(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'all'].map((k) => [k, { 'медиана': +median(firsts[k] ?? [NaN]).toFixed(1), 'в прогонах': firsts[k]?.length ?? 0 }])));
