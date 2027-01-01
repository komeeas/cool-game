import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_INCOME, ACHIEVEMENTS, CHARACTERS, DUPE_TOKENS, LEVEL, OFFLINE, ORDERS, PRESTIGE, RANKS, UPGRADES } from '../src/config.js';
import {
  SAVE_VERSION, achievementMultiplier, advance, affordableLevels, buyUpgrade, characterIncome, clickCoin, collectOffline,
  createState, levelCost, levelMultiplier, levelPrice, levelUp, playerClickValue, pull, pullPrice,
  pullsToPity, rankOdds, restoreState, teamIncome, upgradeCost,
} from '../src/game.js';
import { earnedFor, ingotsFor, remelt, remeltGain, unlockFor } from '../src/prestige.js';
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

test('персонаж выпадает навсегда, а дубль превращается в жетоны', () => {
  const s = rich();
  assert.deepEqual(pull(s, 1, seq(0))[0], {
    id: 'sock', rank: 'F', isNew: true, tokens: 0, bonus: false, guaranteed: false,
  });
  assert.equal(s.team.sock, 1, 'выпал — значит в команде');
  const dupe = pull(s, 1, seq(0))[0];
  assert.equal(dupe.isNew, false);
  assert.equal(dupe.tokens, DUPE_TOKENS.F);
  assert.equal(s.tokens, DUPE_TOKENS.F);
  assert.equal(s.team.sock, 1, 'дубль уровень не поднимает');
  assert.equal(s.stats.dupes, 1);
  // «Двойные жетоны»: с шансом rng() < step дубль приносит вдвое больше
  s.upgrades.fusion = 10;
  assert.equal(pull(s, 1, seq(0))[0].tokens, DUPE_TOKENS.F * 2);
});

test('прокачка за монеты: цена растёт от уровня, потолок 1000', () => {
  const s = createState(0);
  s.team = { sock: 1 };
  s.coins = 1e6;
  assert.equal(levelCost(s, 'ghost'), null, 'нет персонажа — нет уровней');
  assert.equal(levelCost(s, 'sock', 1), levelPrice(1));
  assert.ok(levelPrice(2) > levelPrice(1));
  const one = levelUp(s, 'sock', 1);
  assert.deepEqual([one.levels, one.price, s.team.sock, s.stats.levels], [1, levelPrice(1), 2, 1]);
  // «до предела» берёт столько, на сколько хватает монет, и упирается в потолок
  s.coins = Number.MAX_VALUE;
  const max = levelUp(s, 'sock', LEVEL.max);
  assert.equal(s.team.sock, LEVEL.max);
  assert.equal(max.levels, LEVEL.max - 2);
  assert.equal(levelCost(s, 'sock'), null);
  assert.deepEqual(levelUp(s, 'sock', 10), { levels: 0, price: 0 });
  // уровни стоят монет, а не жетонов
  s.coins = 0;
  assert.deepEqual(affordableLevels(s, 'sock'), { levels: 0, price: 0 });
  assert.ok(levelPrice(LEVEL.max) > 1e9, 'последние уровни — цель надолго');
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

test('улучшения гачи покупаются за жетоны, дорожают и упираются в максимум', () => {
  for (const u of UPGRADES) {
    const s = Object.assign(createState(0), { tokens: 1e9 });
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
  const s = Object.assign(createState(0), { coins: 1e9 });
  assert.equal(buyUpgrade(s, 'luck'), false, 'за монеты гача не улучшается');
  s.tokens = upgradeCost(s, 'luck');
  assert.equal(buyUpgrade(s, 'luck'), true);
  assert.equal(s.tokens, 0);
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
  assert.ok(Math.abs(run(0.1, 600) - run(60, 1)) < 1e-6);
  // Камень на 3 уровне бьёт сильнее, чем на первом: каждый уровень прибавляет LEVEL.power.
  assert.ok(levelMultiplier(3) > levelMultiplier(2) && levelMultiplier(2) > 1);
  assert.ok(Math.abs(run(60, 1) - (24 * 60 + 12 * 3 * levelMultiplier(3))) < 1e-9);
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
  s.tokens = 50;
  pull(s, 10);
  buyUpgrade(s, 'luck');
  s.lastSeen = 5;
  assert.deepEqual(restoreState(JSON.parse(JSON.stringify(s)), 10), s);
  for (const bad of [null, 'x', {}, { version: 99 }]) assert.equal(restoreState(bad, 1).coins, 0);
  const fixed = restoreState({ version: SAVE_VERSION, coins: -5, team: { ghost: 3, sock: 'x', rock: 2.5 }, upgrades: { luck: 999 }, lastSeen: 1e18 }, 7);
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

test('жетоны копятся только на улучшения гачи: капсулы за них не продаются', () => {
  const s = Object.assign(createState(0), { tokens: 3 });
  const price = pullPrice(s);
  assert.equal(s.coins, 0);
  assert.equal(pull(s, 1), null, 'без монет капсулу не открыть');
  assert.deepEqual([s.tokens, s.pulls], [3, 0]);
  assert.equal(pullPrice(s), price);
  // на жетоны покупается улучшение гачи
  s.tokens = 100;
  assert.equal(buyUpgrade(s, 'discount'), true);
  assert.ok(s.tokens < 100);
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

test('переплавка сбрасывает монеты, но оставляет персонажей, уровни и улучшения гачи', () => {
  const s = createState(0);
  assert.equal(remelt(s), 0);
  Object.assign(s, { coins: 5e6, earned: PRESTIGE.unlock, pulls: 90, pity: 7, tokens: 2, team: { goose: 3, sock: 9 }, discovered: { goose: true, sock: true }, muted: true });
  s.upgrades.luck = 5;
  s.orders = [{ id: 'clicks', target: 1, from: 0 }, { id: 'dupes', target: 99, from: 0 }, { id: 'rare', target: 9, from: 0 }];
  clickCoin(s);
  const incomeBefore = teamIncome(s);
  const luckBefore = rankOdds(createState(0))[6].chance;
  assert.equal(remelt(s), PRESTIGE.firstReward);
  assert.deepEqual([s.coins, s.earned, s.pulls, s.pity], [0, 0, 0, 0]);
  assert.deepEqual(s.team, { goose: 3, sock: 9 }, 'уровни не сгорают');
  assert.equal(s.upgrades.luck, 5, 'улучшения гачи тоже остались');
  assert.deepEqual([s.ingots, s.remelts, s.muted, s.stats.clicks], [3, 1, true, 1]);
  assert.deepEqual(s.discovered, { goose: true, sock: true });
  assert.ok(s.tokens > 2, 'готовые награды не пропали');
  assert.equal(s.orders.length, 3);
  assert.ok(s.orders.every((o) => orderView(s, o).value === 0));
  assert.ok(rankOdds(s)[6].chance > luckBefore);
  assert.ok(achievementMultiplier(s) > 1, 'готовые достижения забраны вместе с процентом');
  assert.ok(teamIncome(s) > incomeBefore, 'слитки и достижения прибавили доход');
});

test('каждый следующий заход требует больше монет', () => {
  assert.equal(unlockFor(0), PRESTIGE.unlock);
  assert.equal(unlockFor(1), PRESTIGE.unlock * PRESTIGE.step);
  assert.ok(unlockFor(2) > unlockFor(1));
  assert.equal(ingotsFor(unlockFor(2) - 1, 2), 0);
  assert.equal(ingotsFor(unlockFor(2), 2), PRESTIGE.firstReward);
  const s = createState(0);
  s.remelts = 1;
  s.earned = unlockFor(1);
  assert.equal(remeltGain(s), PRESTIGE.firstReward);
});

test('сохранения прежней версии стираются: игра начинается заново', () => {
  const old = { version: 1, coins: 1000, pulls: 40, team: { sock: 10, cat: 2 }, upgrades: { luck: 3 }, lastSeen: 5 };
  const s = restoreState(old, 10);
  assert.deepEqual([s.coins, s.pulls, s.team, s.upgrades.luck], [0, 0, {}, 0]);
  const earlier = restoreState({ version: SAVE_VERSION - 1, coins: 5, tokens: 9 }, 10);
  assert.deepEqual([earlier.coins, earlier.tokens], [0, 0]);
});

test('битые поручения и достижения отбрасываются', () => {
  const s = restoreState({ version: SAVE_VERSION, stats: { clicks: 5 }, orders: [null, { id: 'nope', target: 1, from: 0 }, { id: 'clicks', target: 0, from: 0 }, { id: 'clicks', target: 9, from: 99 }, { id: 'clicks', target: 9, from: 1 }], achievements: { clicks: 99 }, ingots: -4 }, 1);
  assert.deepEqual(s.orders, [{ id: 'clicks', target: 9, from: 1 }]);
  assert.equal(achievementView(s, 'clicks'), null);
  assert.equal(s.ingots, 0);
  assert.ok(ORDERS.length > 3);
});
