import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerAt } from '../src/banners.js';
import { BANNER, BANNERS, CHARACTERS, OFFLINE, PRESTIGE, RANKS, UPGRADES } from '../src/config.js';
import {
  bonusChance, characterById, collectOffline, createState, fusionChance, pull, pullPrice, pullWithTokens, pullsToSS,
  rankOdds, restoreState, teamIncome, upgradeCost,
} from '../src/game.js';
import { remelt } from '../src/prestige.js';

const DAY = 24 * 3600e3;
const space = bannerAt(BANNER.start);
const rich = () => Object.assign(createState(0), { coins: 1e15 });
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('баннеры идут по кругу и сменяются ровно в срок', () => {
  const ids = Array.from({ length: BANNERS.length + 1 }, (_, i) => bannerAt(BANNER.start + i * BANNER.days * DAY).id);
  assert.deepEqual(ids, [...BANNERS.map((b) => b.id), BANNERS[0].id]);
  assert.equal(bannerAt(space.endsAt - 1).id, space.id);
  assert.equal(bannerAt(space.endsAt).id, space.next.id);
  assert.equal(bannerAt(BANNER.start - 1).id, BANNERS.at(-1).id, 'часы раньше начала расписания');
  assert.equal(bannerAt(Date.UTC(2027, 0, 1)).id, 'winter');
});

test('у каждого SS свой баннер, featured из разных рангов и без SS', () => {
  assert.deepEqual(BANNERS.map((b) => b.ss).sort(), CHARACTERS.filter((c) => c.rank === 'SS').map((c) => c.id).sort());
  for (const b of BANNERS) {
    const ranks = b.featured.map((id) => characterById[id].rank);
    assert.equal(new Set(ranks).size, ranks.length, b.id);
    assert.ok(!ranks.includes('SS'));
  }
});

test('SS выпадает только с баннера', () => {
  const s = rich();
  const chance = (banner) => rankOdds(s, { banner }).find((o) => o.rank === 'SS').chance;
  assert.equal(chance(null), 0);
  assert.ok(chance(space) > 0 && chance(space) < rankOdds(s, { banner: space })[6].chance);
  // Самый большой бросок: обычная капсула даёт S, капсула баннера SS.
  assert.equal(pull(s, 1, () => 0.9999999)[0].rank, 'S');
  assert.equal(pull(s, 1, () => 0.9999999, space)[0].id, 'whale');
});

test('показанные шансы баннера совпадают с фактическими, featured выпадают чаще', () => {
  const s = rich();
  s.upgrades.luck = 20;
  const odds = rankOdds(s, { banner: space });
  const n = 40000;
  const count = {};
  for (let i = 0; i < n; i += 1) {
    Object.assign(s, { pity: 0, ssPity: 0, pulls: 0, coins: 1e6, team: {} });
    const [r] = pull(s, 1, Math.random, space);
    for (const key of [r.rank, r.id]) count[key] = (count[key] ?? 0) + 1;
  }
  for (const o of odds) assert.ok(Math.abs((count[o.rank] ?? 0) / n - o.chance) < 0.015, o.rank);
  for (const id of space.featured) {
    assert.ok(Math.abs(count[id] / count[characterById[id].rank] - BANNER.share) < 0.05, id);
  }
  assert.equal(count.whale, count.SS);
});

test('капсула баннера вдвое дороже в монетах и жетонах', () => {
  const s = Object.assign(createState(0), { pulls: 30, tokens: 3 });
  assert.equal(pullPrice(s, 10, space), 2 * pullPrice(s, 10));
  assert.equal(pullWithTokens(s, 2, seq(0), space), null);
  assert.equal(pullWithTokens(s, 1, seq(0), space).length, 1);
  assert.equal(s.tokens, 1);
  s.coins = pullPrice(s, 1, space) - 1;
  assert.equal(pull(s, 1, seq(0), space), null);
  s.coins += 1;
  assert.ok(pull(s, 1, seq(0), space));
  assert.equal(s.coins, 0);
});

test('гарант SS срабатывает на обещанной капсуле и не зависит от обычных капсул', () => {
  const s = rich();
  s.ssPity = BANNER.pity - 3;
  pull(s, 5, seq(0));
  assert.equal(pullsToSS(s), 3);
  assert.deepEqual(pull(s, 2, seq(0), space).map((r) => r.rank).includes('SS'), false);
  const saved = restoreState(JSON.parse(JSON.stringify(s)), 1);
  assert.equal(pullsToSS(saved), 1, 'счёт переживает сохранение');
  const winter = space.next;
  const [got] = pull(saved, 1, seq(0), bannerAt(space.endsAt));
  assert.deepEqual([got.id, got.guaranteed], [winter.ss, true]);
  assert.equal(pullsToSS(saved), BANNER.pity);
});

test('переплавка оставляет SS с 1 уровня и счёт до гаранта', () => {
  const s = Object.assign(createState(0), { earned: PRESTIGE.unlock, ssPity: 50, team: { whale: 7, goose: 3 } });
  remelt(s);
  assert.deepEqual(s.team, { whale: 1 });
  assert.equal(s.ssPity, 50);
});

test('способности новых персонажей', () => {
  const withTeam = (...ids) => Object.assign(createState(0), { team: Object.fromEntries(ids.map((id) => [id, 1])) });
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, b), `${a} и ${b}`);
  for (const u of UPGRADES) near(upgradeCost(withTeam('raccoon'), u.id), Math.round(u.cost * 0.9));
  near(bonusChance(withTeam('otter')), 0.03);
  near(fusionChance(withTeam('fox')), 0.05);
  near(teamIncome(withTeam('whale')), 8000 * 1.3);
  const s = withTeam('bear', 'rock');
  const income = teamIncome(s);
  assert.equal(collectOffline(s, 3600e3).amount, Math.floor(income * 3600 * (OFFLINE.rate + 0.5)));

  const phoenix = Object.assign(withTeam('phoenix'), { earned: PRESTIGE.unlock });
  const plain = Object.assign(withTeam('bear'), { earned: PRESTIGE.unlock });
  remelt(phoenix); remelt(plain);
  assert.equal(phoenix.tokens - plain.tokens, 15);
});

test('старое сохранение открывается: новых персонажей нет, счёт SS с нуля', () => {
  const s = restoreState({ version: 1, economy: 2, team: { sock: 3 }, stats: {}, achievements: { found: 4, ranks: 7 } }, 1);
  assert.deepEqual([s.ssPity, s.achievements.found, s.achievements.ranks, s.team], [0, 4, 7, { sock: 3 }]);
  assert.equal(RANKS.at(-1).id, 'SS');
});
