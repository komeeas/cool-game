import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_INCOME, ACHIEVEMENTS, CHARACTERS, OFFLINE, ORDERS, PRESTIGE, RANKS, UPGRADES } from '../src/config.js';
import {
  achievementMultiplier, advance, buyUpgrade, characterIncome, clickCoin, collectOffline, createState, levelMultiplier,
  playerClickValue, pull, pullPrice, pullWithTokens, pullsToPity, rankOdds, restoreState, teamIncome, upgradeCost,
} from '../src/game.js';
import { earnedFor, ingotsFor, remelt } from '../src/prestige.js';
import {
  achievementView, claimAchievement, claimAll, claimOrder, fillOrders, orderView, readyCount,
} from '../src/quests.js';
import { formatNumber, formatPercent, formatDuration, plural } from '../src/format.js';

const rich = () => Object.assign(createState(0), { coins: 1e15 });
/** Детерминированный rng из заданной последовательности (по кругу). */
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('клик даёт 1 монету без команды и больше с командой', () => {
  const s = createState(0);
  assert.deepEqual(clickCoin(s), { value: 1, big: false, combo: 1, mult: 1 });
  assert.equal(s.coins, 1);
  s.team.dragon = 1;
  assert.equal(playerClickValue(s), Math.floor(1 + characterIncome(s, 'dragon') * 0.1));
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
  // Всегда Носок: Выдра посреди серии могла бы дать лишнюю капсулу.
  assert.equal(pull(s, 10, seq(0)).length, 10);
  assert.equal(s.coins, 0);
  assert.equal(s.pulls, 10);
});

test('цена ×10 равна сумме десяти одиночных', () => {
  const a = rich();
  const b = rich();
  // Всегда выпадает Носок: Кот посреди серии снизил бы цену следующих капсул.
  pull(a, 10, seq(0));
  for (let i = 0; i < 10; i += 1) pull(b, 1, seq(0));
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
    // Команда пустая, чтобы Рыбка не меняла удачу посреди подсчёта.
    s.pity = 0; s.pulls = 0; s.coins = 1e6; s.team = {};
    const [r] = pull(s, 1);
    count[r.rank] = (count[r.rank] ?? 0) + 1;
  }
  for (const o of odds) assert.ok(Math.abs((count[o.rank] ?? 0) / n - o.chance) < 0.015, o.rank);
});

test('удача поднимает шанс S и снижает шанс F', () => {
  const s = createState(0);
  const [a, b] = [rankOdds(s, { luck: 0 }), rankOdds(s, { luck: 20 })];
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
    s.team = { cat: 1, rock: 3 };
    const timers = {};
    for (let i = 0; i < n; i += 1) advance(s, timers, step);
    return s.coins;
  };
  assert.equal(run(0.1, 600), run(60, 1));
  assert.equal(run(60, 1), 24 * 60 + 12 * 3 * levelMultiplier(3));
});

test('офлайн-доход: половина, не больше 8 часов, без начисления при переводе часов назад', () => {
  const s = createState(0);
  s.team.hamster = 1;
  const income = teamIncome(s);
  const { amount } = collectOffline(s, 100 * 3600 * 1000);
  assert.equal(amount, income * OFFLINE.maxSeconds * OFFLINE.rate);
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

test('жетоны открывают капсулы, не тратят монеты и не поднимают цену', () => {
  const s = Object.assign(createState(0), { tokens: 3 });
  const price = pullPrice(s);
  assert.equal(pullWithTokens(s, 4), null);
  assert.equal(pullWithTokens(s, 0), null);
  assert.equal(pullWithTokens(s, 3, seq(0)).length, 3);
  assert.deepEqual([s.tokens, s.coins, s.pulls, s.pity, s.stats.capsules], [0, 0, 0, s.pity, 3]);
  assert.equal(pullPrice(s), price);
});

test('поручения: три разных, награда один раз, на месте выполненного — новое', () => {
  const s = createState(0);
  fillOrders(s);
  assert.equal(new Set(s.orders.map((o) => o.id)).size, 3);
  s.orders[1] = { id: 'clicks', target: 2, from: 0 };
  s.orders[0] = { id: 'dupes', target: 9, from: 0 };
  s.orders[2] = { id: 'rare', target: 9, from: 0 };
  assert.equal(claimOrder(s, 1), 0);
  clickCoin(s); clickCoin(s); clickCoin(s);
  assert.equal(orderView(s, s.orders[1]).value, 2);
  assert.equal(readyCount(s), 1);
  assert.equal(claimOrder(s, 1), 1);
  assert.equal(s.tokens, 1);
  assert.notEqual(s.orders[1].id, 'clicks');
  assert.equal(orderView(s, s.orders[1]).value, 0);
  assert.equal(claimOrder(s, 1), 0);
});

test('поручение на улучшения не выдаётся, когда всё куплено', () => {
  for (const roll of [0, 0.5, 0.999]) {
    const s = createState(0);
    for (const u of UPGRADES) s.upgrades[u.id] = u.max;
    fillOrders(s, () => roll);
    assert.ok(!s.orders.some((o) => o.id === 'upgrades'));
  }
});

test('достижения: ступени по порядку, лишнего не выдают, в конце цепочки null', () => {
  for (const { id, tiers } of ACHIEVEMENTS) {
    const s = createState(0);
    tiers.forEach(([target], tier) => {
      const v = achievementView(s, id);
      assert.equal(v.tier, tier);
      assert.equal(v.done, false, `${id} ${tier}`);
      assert.equal(claimAchievement(s, id), 0);
      if (id !== 'ranks' && tier > 0) assert.ok(target > tiers[tier - 1][0]);
      s.achievements[id] += 1;
    });
    assert.equal(achievementView(s, id), null);
    assert.equal(claimAchievement(s, id), 0);
  }
});

test('«Забрать всё» выдаёт несколько ступеней сразу и больше ничего не оставляет', () => {
  const s = createState(0);
  fillOrders(s, () => 0);
  s.stats.capsules = 100; s.orders = [];
  const first = ACHIEVEMENTS.find((a) => a.id === 'capsules').tiers.slice(0, 2);
  assert.equal(claimAll(s), first[0][1] + first[1][1]);
  assert.equal(readyCount(s), 0);
  assert.equal(claimAll(s), 0);
});

test('ступень достижения даёт процент к доходу только после получения и навсегда', () => {
  const s = createState(0);
  s.team = { cat: 1 };
  s.ingots = 5;
  const before = teamIncome(s);
  s.stats.capsules = 100; // готовы две ступени
  assert.equal(teamIncome(s), before);
  claimAchievement(s, 'capsules');
  claimAchievement(s, 'capsules');
  assert.ok(Math.abs(teamIncome(s) / before - (1 + 2 * ACHIEVEMENT_INCOME)) < 1e-9);
  const coins = s.coins;
  advance(s, {}, 2.5);
  assert.ok(Math.abs(s.coins - coins - teamIncome(s) * 2.5) < 1e-9, 'показанный доход равен начисленному');

  assert.equal(achievementMultiplier(restoreState(JSON.parse(JSON.stringify(s)), 1)), achievementMultiplier(s));
  s.earned = PRESTIGE.unlock;
  const bonus = achievementMultiplier(s);
  remelt(s);
  assert.ok(achievementMultiplier(s) >= bonus);
});

test('поручения процент к доходу не дают', () => {
  const s = createState(0);
  s.orders = [{ id: 'clicks', target: 1, from: 0 }];
  clickCoin(s);
  assert.equal(claimOrder(s, 0), 1);
  assert.equal(achievementMultiplier(s), 1);
});

test('слитки: порог открытия и согласованность двух формул', () => {
  assert.equal(ingotsFor(PRESTIGE.unlock - 1), 0);
  assert.equal(ingotsFor(PRESTIGE.unlock), PRESTIGE.firstReward);
  for (let n = PRESTIGE.firstReward + 1; n < 60; n += 1) {
    assert.equal(ingotsFor(earnedFor(n) * 1.0001), n);
    assert.equal(ingotsFor(earnedFor(n) * 0.9999), n - 1);
  }
});

test('переплавка сбрасывает заход, но сохраняет постоянное', () => {
  const s = createState(0);
  assert.equal(remelt(s), 0);
  Object.assign(s, { coins: 5e6, earned: PRESTIGE.unlock, pulls: 90, pity: 7, tokens: 2, team: { goose: 3, sock: 9 }, discovered: { goose: true, sock: true }, muted: true });
  s.upgrades.luck = 5;
  s.orders = [{ id: 'clicks', target: 1, from: 0 }, { id: 'dupes', target: 99, from: 0 }, { id: 'rare', target: 9, from: 0 }];
  clickCoin(s);
  const luckBefore = rankOdds(createState(0))[6].chance;
  assert.equal(remelt(s), PRESTIGE.firstReward);
  assert.deepEqual([s.coins, s.earned, s.pulls, s.pity, s.team, s.upgrades.luck], [0, 0, 0, 0, {}, 0]);
  assert.deepEqual([s.ingots, s.remelts, s.muted, s.stats.clicks], [3, 1, true, 1]);
  assert.deepEqual(s.discovered, { goose: true, sock: true });
  assert.ok(s.tokens > 2, 'готовые награды не пропали');
  assert.equal(s.orders.length, 3);
  assert.ok(s.orders.every((o) => orderView(s, o).value === 0));
  assert.ok(rankOdds(s)[6].chance > luckBefore);
  s.team.hamster = 1;
  assert.ok(achievementMultiplier(s) > 1, 'готовые достижения забраны вместе с процентом');
  assert.ok(Math.abs(teamIncome(s) - 5 * 1.3 * 1.1 * achievementMultiplier(s)) < 1e-9); // 1.1 — запасы Хомяка
});

test('сохранение без заданий и слитков переносится без потерь', () => {
  const old = { version: 1, coins: 1000, clicks: 321, pulls: 40, pity: 4, team: { sock: 10, cat: 2 }, upgrades: { luck: 3 }, lastSeen: 5, muted: false };
  const s = restoreState(old, 10);
  assert.deepEqual([s.coins, s.pity, s.upgrades.luck, s.ingots, s.tokens], [1000, 4, 3, 0, 0]);
  assert.deepEqual(s.team, { sock: 10, cat: 2 });
  assert.deepEqual(s.discovered, { sock: true, cat: true });
  assert.deepEqual([s.stats.clicks, s.stats.capsules, s.stats.dupes, s.stats.upgrades], [321, 40, 10, 3]);
  assert.ok(s.earned > 1000);
});

test('смена баланса не меняет цену капсулы и близость переплавки для старых сохранений', () => {
  for (const pulls of [0, 1, 10, 100, 500, 3000]) {
    const s = restoreState({ version: 1, pulls, earned: 7.5e6, stats: { capsules: pulls } }, 1);
    const oldPrice = 25 * (1 + pulls / 6) ** 3.2;
    const price = pullPrice(s);
    assert.ok(price <= oldPrice + 1 && price > oldPrice * 0.6, `${pulls}: ${price} и ${oldPrice}`);
    assert.equal(s.earned / PRESTIGE.unlock, 0.5);
    assert.equal(s.stats.capsules, pulls);
    const again = restoreState(JSON.parse(JSON.stringify(s)), 1);
    assert.deepEqual([again.pulls, again.earned], [s.pulls, s.earned], 'пересчёт только один раз');
  }
});

test('битые поручения и достижения отбрасываются', () => {
  const s = restoreState({ version: 1, stats: { clicks: 5 }, orders: [null, { id: 'nope', target: 1, from: 0 }, { id: 'clicks', target: 0, from: 0 }, { id: 'clicks', target: 9, from: 99 }, { id: 'clicks', target: 9, from: 1 }], achievements: { clicks: 99 }, ingots: -4 }, 1);
  assert.deepEqual(s.orders, [{ id: 'clicks', target: 9, from: 1 }]);
  assert.equal(achievementView(s, 'clicks'), null);
  assert.equal(s.ingots, 0);
  assert.ok(ORDERS.length > 3);
});
