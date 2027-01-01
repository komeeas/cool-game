// Прогоняет игру ботом и печатает темп прохождения: npm run simulate
import { BANNER, CHARACTERS, LEVEL, PARTY_SIZE, SPECIAL_RANK, TRIPS, UPGRADES } from '../src/config.js';
import { bannerAt } from '../src/banners.js';
import {
  affordableLevels, buyUpgrade, characterById, clickCoin, createState, levelUp, pull, pullPrice, teamIncome, upgradeCost,
} from '../src/game.js';
import { catchEvent, nextDelay, pickEvent, play } from '../src/events.js';
import { ingotsFor, remelt, remeltGain } from '../src/prestige.js';
import { claimAll, fillOrders } from '../src/quests.js';
import { canImprove, foreverTeam, improve, skillPrice } from '../src/forever.js';
import { isOpen } from '../src/guide.js';
import { arrive, claimTrip, isAway, readyToGo, startTrip, tripPower } from '../src/trips.js';

// Бот переплавляет монету, когда получит не меньше слитков, чем указано, и хотя бы половину от уже накопленных.
// `npm run simulate -- --no-prestige` покажет игру без переплавок.
const PRESTIGE_AT = process.argv.includes('--no-prestige') ? Infinity : 5;

// `-- --banner`: как только в команде появится A, бот открывает только капсулы баннера.
const BANNER_NOW = process.argv.includes('--banner') ? bannerAt(BANNER.start) : null;

// `-- --no-events` выключает случайные события. Пока игрок активен, он ловит большинство, потом немногие.
const EVENTS_ON = !process.argv.includes('--no-events');
const CATCHES = { active: 0.8, idle: 0.3 };

// `-- --no-trips`: бот не ходит в походы. `-- --no-levels`: не качает уровни за монеты.
const TRIPS_ON = !process.argv.includes('--no-trips');
const LEVELS_ON = !process.argv.includes('--no-levels');

/**
 * Прокачка за монеты: бот откладывает на следующую капсулу и вкладывает в самого сильного
 * четверть остатка. Капсулы важнее в начале, уровни — когда цена капсулы улетает вперёд.
 */
function levelBest(state) {
  const spare = Math.floor((state.coins - pullPrice(state, 1)) / 4);
  if (spare <= 0) return;
  const owned = foreverTeam(state).sort((a, b) => characterById[b].power - characterById[a].power);
  const id = owned[0];
  if (!id) return;
  const { levels } = affordableLevels({ ...state, coins: spare }, id, LEVEL.max);
  if (levels > 0) levelUp(state, id, levels);
}

/** Раз в минуту бот забирает добычу, улучшает самое дешёвое и отправляет самых сильных. */
function hike(state, now, rng) {
  arrive(state, now);
  for (const { id } of TRIPS) {
    claimTrip(state, id, rng, now);
    const team = foreverTeam(state);
    const away = team.filter((member) => isAway(state, member)).length;
    const party = readyToGo(state).sort((a, b) => tripPower(id, b) - tripPower(id, a)).slice(0, PARTY_SIZE);
    // Отряд уходит, только если дома остаётся не меньше половины команды: иначе доход падает в ноль.
    if (party.length === PARTY_SIZE && team.length - away - PARTY_SIZE >= Math.ceil(team.length / 2)) {
      startTrip(state, id, party, now);
    }
  }
  const next = foreverTeam(state).filter((id) => canImprove(state, id)).sort((a, b) => skillPrice(state, a) - skillPrice(state, b))[0];
  if (next) improve(state, next);
}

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
  const banner = () => (seen.A ? BANNER_NOW : null);
  fillOrders(state, rng);
  const eventRng = rngFrom(run + 1000);
  const tripRng = rngFrom(run + 2000);
  let tripTokens = 0;
  let untilEvent = nextDelay(state, eventRng);
  for (let s = 1; s <= MARKS.at(-1) * 60; s += 1) {
    // Первые 15 минут игрок активно кликает, дальше заглядывает на 10 секунд в минуту.
    if (s < 900 || s % 60 < 10) for (let i = 0; i < CLICKS_PER_SECOND; i += 1) clickCoin(state, s * 1000 + i * 250);
    play(state, timers, 1, rng);
    untilEvent -= 1;
    if (EVENTS_ON && untilEvent <= 0) {
      if (eventRng() < (s < 900 ? CATCHES.active : CATCHES.idle)) catchEvent(state, pickEvent(eventRng).id);
      untilEvent = 5 + nextDelay(state, eventRng);
    }
    claimAll(state, rng);
    for (const u of UPGRADES) {
      const cost = upgradeCost(state, u.id);
      if (cost !== null && cost <= state.tokens / 2) buyUpgrade(state, u.id);
    }
    if (LEVELS_ON) levelBest(state);
    if (TRIPS_ON && s % 60 === 0 && isOpen(state, 'trips')) {
      seen.trips ??= s / 60;
      const before = state.tokens;
      hike(state, s * 1000, tripRng);
      tripTokens += state.tokens - before;
    }
    for (let n = 0; n < 20; n += 1) {
      const got = pull(state, 1, rng, banner());
      if (!got) break;
      for (const g of got) seen[g.rank] ??= s / 60;
    }
    if (CHARACTERS.every((c) => ['SS', SPECIAL_RANK].includes(c.rank) || state.discovered[c.id])) seen.all ??= s / 60;
    const gain = remeltGain(state);
    if (gain >= PRESTIGE_AT && gain >= state.ingots / 2) {
      remelt(state, rng);
      seen[`#${state.remelts}`] = s / 60;
    }
    const mark = MARKS.indexOf(s / 60);
    if (mark >= 0) samples[mark].push({ tripTokens, top: Math.max(0, ...Object.values(state.team)), levels: state.stats.levels, skills: Object.values(state.skills).reduce((a, b) => a + b, 0), finds: Object.keys(state.finds).length, pulls: state.stats.capsules, ingots: state.ingots, earned: state.earned, stages: Object.values(state.achievements).reduce((a, b) => a + b, 0), income: teamIncome(state), team: Object.keys(state.team).length, ups: Object.values(state.upgrades).reduce((a, b) => a + b, 0) });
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
  'достижений': median(samples[i].map((x) => x.stages)),
  'жетонов из походов': median(samples[i].map((x) => x.tripTokens)),
  'топ-уровень': median(samples[i].map((x) => x.top)),
  'уровней всего': median(samples[i].map((x) => x.levels)),
  'ступеней': median(samples[i].map((x) => x.skills)),
  'находок': median(samples[i].map((x) => x.finds)),
  'слитков': median(samples[i].map((x) => x.ingots)),
  'слитков даст': ingotsFor(median(samples[i].map((x) => x.earned))),
})));
console.log('Первое появление, минуты (all — вся коллекция без SS, trips — походы, #N — переплавка):');
console.table(Object.fromEntries(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'all', 'trips', '#1', '#2', '#3', '#4', '#5', '#6'].map((k) => [k, { 'медиана': +median(firsts[k] ?? [NaN]).toFixed(1), 'в прогонах': firsts[k]?.length ?? 0 }])));
