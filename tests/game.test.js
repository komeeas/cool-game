import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, OFFLINE, RANKS, UPGRADES } from '../src/config.js';
import {
  advance, buyUpgrade, characterIncome, clickCoin, collectOffline, createState, levelMultiplier,
  playerClickValue, pull, pullPrice, pullsToPity, rankOdds, restoreState, teamIncome, upgradeCost,
} from '../src/game.js';
import { formatNumber, formatPercent, formatDuration, plural } from '../src/format.js';

const rich = () => Object.assign(createState(0), { coins: 1e15 });
/** Детерминированный rng из заданной последовательности (по кругу). */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('клик даёт 1 монету без команды и больше с командой', () => {
  const s = createState(0);
  assert.equal(clickCoin(s), 1);
  assert.equal(s.coins, 1);
  s.team.dragon = 1;
  assert.equal(playerClickValue(s), Math.floor(1 + characterIncome('dragon', 1) * 0.1));
});

test('в каждом ранге есть персонажи, id уникальны', () => {
  for (const r of RANKS) assert.ok(CHARACTERS.some((c) => c.rank === r.id), r.id);
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length);
});

test('более высокий ранг всегда зарабатывает больше', () => {
  const income = (rank) => CHARACTERS.filter((c) => c.rank === rank).map((c) => c.power / c.interval);
  for (let i = 1; i < RANKS.length; i += 1) {
    assert.ok(Math.min(...income(RANKS[i].id)) > Math.max(...income(RANKS[i - 1].id)), RANKS[i].id);
  }
});

test('гача списывает точную цену и не работает в долг', () => {
  const s = createState(0);
  assert.equal(pull(s, 1), null);
  assert.equal(s.pulls, 0);
  s.coins = pullPrice(s, 10);
  assert.equal(pull(s, 10).length, 10);
  assert.equal(s.coins, 0);
  assert.equal(s.pulls, 10);
});

test('цена ×10 равна сумме десяти одиночных', () => {
  const a = rich();
  const b = rich();
  pull(a, 10);
  for (let i = 0; i < 10; i += 1) pull(b, 1);
  assert.equal(a.coins, b.coins);
});

test('дубликат повышает уровень, «Двойной дубль» может дать два', () => {
  const s = rich();
  assert.deepEqual(pull(s, 1, seq(0))[0], {
    id: 'sock', rank: 'F', isNew: true, gained: 1, level: 1, bonus: false, guaranteed: false,
  });
  assert.equal(pull(s, 1, seq(0))[0].level, 2);
  s.upgrades.fusion = 1;
  const again = pull(s, 1, seq(0))[0];
  assert.equal(again.gained, 2);
  assert.equal(s.team.sock, 4);
});

test('гарант выдаёт A или S ровно на обещанной капсуле', () => {
  const s = rich();
  const first = pullsToPity(s);
  for (let i = 1; i < first; i += 1) assert.equal(pull(s, 1, seq(0))[0].rank, 'F');
  assert.equal(pullsToPity(s), 1);
  const got = pull(s, 1, seq(0))[0];
  assert.equal(got.rank, 'A');
  assert.equal(got.guaranteed, true);
  assert.equal(pullsToPity(s), first);
});

test('улучшение гаранта посреди серии не ломает счётчик', () => {
  const s = rich();
  s.pity = 58;
  s.upgrades.pity = 10;
  assert.equal(pullsToPity(s), 1);
  assert.equal(pull(s, 1, seq(0))[0].rank, 'A');
});

test('показанные шансы совпадают с фактическими', () => {
  const s = rich();
  s.upgrades.luck = 10;
  const odds = rankOdds(s);
  assert.ok(Math.abs(odds.reduce((a, o) => a + o.chance, 0) - 1) < 1e-9);
  const n = 40000;
  const count = {};
  for (let i = 0; i < n; i += 1) {
    s.pity = 0; s.pulls = 0; s.coins = 1e6;
    const [r] = pull(s, 1);
    count[r.rank] = (count[r.rank] ?? 0) + 1;
  }
  for (const o of odds) assert.ok(Math.abs((count[o.rank] ?? 0) / n - o.chance) < 0.015, o.rank);
});

test('удача поднимает шанс S и снижает шанс F', () => {
  const s = createState(0);
  const [a, b] = [rankOdds(s, 0), rankOdds(s, 20)];
  assert.ok(b[6].chance > a[6].chance && b[0].chance < a[0].chance);
});

test('лишняя капсула бесплатна', () => {
  const s = rich();
  s.upgrades.bonus = 1;
  const price = pullPrice(s);
  const before = s.coins;
  const got = pull(s, 1, seq(0));
  assert.deepEqual(got.map((g) => g.bonus), [false, true]);
  assert.equal(before - s.coins, price);
});

test('улучшения дорожают и упираются в максимум', () => {
  for (const u of UPGRADES) {
    const s = Object.assign(createState(0), { coins: Number.MAX_VALUE });
    let last = 0;
    for (let i = 0; i < u.max; i += 1) {
      const cost = upgradeCost(s, u.id);
      assert.ok(cost > last);
      last = cost;
      assert.ok(buyUpgrade(s, u.id));
    }
    assert.equal(upgradeCost(s, u.id), null);
    assert.equal(buyUpgrade(s, u.id), false);
  }
  assert.equal(buyUpgrade(createState(0), 'luck'), false);
});

test('скидка снижает цену капсулы', () => {
  const s = createState(0);
  s.pulls = 50;
  const full = pullPrice(s);
  s.upgrades.discount = 5;
  assert.ok(pullPrice(s) < full);
});

test('персонажи кликают с заданным интервалом, мелкими и крупными шагами одинаково', () => {
  const run = (step, n) => {
    const s = createState(0);
    s.team = { hamster: 1, rock: 3 };
    const timers = {};
    for (let i = 0; i < n; i += 1) advance(s, timers, step);
    return s.coins;
  };
  assert.equal(run(0.1, 600), run(60, 1));
  assert.equal(run(60, 1), 60 * 5 + 12 * 3 * levelMultiplier(3));
});

test('офлайн-доход: половина, не больше 8 часов, без начисления при переводе часов назад', () => {
  const s = createState(0);
  s.team.hamster = 1;
  const { amount } = collectOffline(s, 100 * 3600 * 1000);
  assert.equal(amount, teamIncome(s) * OFFLINE.maxSeconds * OFFLINE.rate);
  assert.equal(collectOffline(s, 0).amount, 0);
});

test('сохранение переживает JSON, битые данные не ломают игру', () => {
  const s = rich();
  pull(s, 10);
  buyUpgrade(s, 'luck');
  s.lastSeen = 5;
  assert.deepEqual(restoreState(JSON.parse(JSON.stringify(s)), 10), s);
  for (const bad of [null, 'x', {}, { version: 99 }]) assert.equal(restoreState(bad, 1).coins, 0);
  const fixed = restoreState({ version: 1, coins: -5, team: { ghost: 3, sock: 'x', rock: 2.5 }, upgrades: { luck: 999 }, lastSeen: 1e18 }, 7);
  assert.equal(fixed.coins, 0);
  assert.deepEqual(fixed.team, { rock: 2 });
  assert.equal(fixed.upgrades.luck, 20);
  assert.equal(fixed.lastSeen, 7);
});

test('формат чисел', () => {
  const n = (v) => formatNumber(v).replace(/\s/g, ' ');
  assert.equal(n(0), '0');
  assert.equal(n(2.5), '2,5');
  assert.equal(n(9999), '9 999');
  assert.equal(n(12345), '12,3 тыс.');
  assert.equal(n(999999), '999 тыс.');
  assert.equal(n(1.5e6), '1,5 млн');
  assert.equal(n(2e12), '2 трлн');
  assert.equal(n(3.21e20), '3,21e20');
  assert.equal(formatPercent(0.001).replace(/\s/g, ' '), '0,1 %');
  assert.equal(formatDuration(3700).replace(/\s/g, ' '), '1 ч 1 мин');
  assert.deepEqual([1, 2, 5, 11, 21, 112].map((v) => plural(v, 'капсула', 'капсулы', 'капсул')),
    ['капсула', 'капсулы', 'капсул', 'капсул', 'капсула', 'капсул']);
});
