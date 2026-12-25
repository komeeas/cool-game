import { KEEPABLE } from '../src/forever.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { adsLeft, rewardAd } from '../src/ads.js';
import { createCloud } from '../src/cloud.js';
import { ACHIEVEMENTS, AD, CHARACTERS, GUIDE, LOOKS, ORDERS, SKILL_PRICES, TRIPS, UPGRADES } from '../src/config.js';
import { play } from '../src/events.js';
import { collectOffline, createState, steadyIncome, teamIncome } from '../src/game.js';
import { remelt } from '../src/prestige.js';
import { exportCode, readCode } from '../src/transfer.js';

/** Облако в памяти. fail(n) обрывает связь после n записей. */
function memory() {
  const data = {};
  let writes = Infinity;
  let online = true;
  return {
    data,
    online(value) { online = value; writes = Infinity; },
    fail(after) { writes = after; },
    async get(keys) {
      if (!online) throw new Error('нет связи');
      return Object.fromEntries(keys.map((key) => [key, data[key] ?? '']));
    },
    async set(key, value) {
      if (!online || writes <= 0) throw new Error('нет связи');
      writes -= 1;
      assert.match(key, /^[a-zA-Z_\-0-9]{1,100}$/);
      assert.ok(JSON.stringify(value).length <= 2236, 'значение помещается в VK Storage');
      data[key] = value;
    },
  };
}
const withCoins = (coins) => Object.assign(createState(), { coins });

/** Самое большое сохранение: всё открыто, числа длинные. */
function fullState() {
  const s = createState();
  for (const c of CHARACTERS) { s.team[c.id] = 12345; s.discovered[c.id] = true; }
  for (const l of LOOKS) { s.looks[l.id] = true; s.worn[l.character] = l.id; }
  for (const g of GUIDE) s.guide[g.id] = true;
  for (const u of UPGRADES) s.upgrades[u.id] = u.max;
  for (const a of ACHIEVEMENTS) s.achievements[a.id] = a.tiers.length;
  for (const key of Object.keys(s.stats)) s.stats[key] = 1.2345678901234567e25;
  for (const c of KEEPABLE) s.kept[c.id] = true;
  for (const c of CHARACTERS) { s.skills[c.id] = SKILL_PRICES.length; }
  for (const t of TRIPS) {
    s.trips[t.id] = { party: t.suited.slice(0, 3), endsAt: 1798000000000, home: false };
    for (const f of t.finds) s.finds[f.id] = true;
  }
  s.coins = 1.2345678901234567e25;
  s.orders = ORDERS.slice(0, 3).map((o) => ({ id: o.id, target: 1.2345678901234567e22, from: 1.2345678901234567e22 }));
  return s;
}

test('облако: прогресс доходит до другого устройства без потерь, даже самый большой', async () => {
  const storage = memory();
  const state = fullState();
  assert.equal(await createCloud({ storage }).push(() => state), null);
  const got = await createCloud({ storage }).check();
  assert.deepEqual({ ...got, lastSeen: 0 }, { ...state, lastSeen: 0 });
});

test('облако: свой прогресс не считается чужим, номер растёт и запоминается', async () => {
  const storage = memory();
  const revs = [];
  const cloud = createCloud({ storage, onRev: (r) => revs.push(r) });
  for (let i = 1; i <= 4; i += 1) assert.equal(await cloud.push(() => withCoins(i)), null);
  assert.equal(await cloud.check(), null);
  assert.deepEqual(revs, [1, 2, 3, 4]);
  // То же устройство после перезапуска: номер совпал, значит, на нём прогресс не старее.
  assert.equal(await createCloud({ storage, rev: 4 }).check(), null);
});

test('облако: если играли на другом устройстве, старое его прогресс не затирает', async () => {
  const storage = memory();
  const phone = createCloud({ storage });
  await phone.push(() => withCoins(10));
  const computer = createCloud({ storage });
  assert.equal((await computer.check()).coins, 10);
  await computer.push(() => withCoins(500));

  assert.equal((await phone.push(() => withCoins(11))).coins, 500);
  assert.equal((await createCloud({ storage }).check()).coins, 500);
});

test('облако: без связи при запуске ничего не пишет, потом берёт прогресс из облака', async () => {
  const storage = memory();
  await createCloud({ storage }).push(() => withCoins(900));
  storage.online(false);
  const cloud = createCloud({ storage });
  await assert.rejects(cloud.check());
  await assert.rejects(cloud.push(() => withCoins(1)));
  storage.online(true);
  assert.equal(cloud.isKnown(), false);
  assert.equal(await cloud.push(() => withCoins(1), { trust: true }), null);
  assert.equal((await createCloud({ storage }).check()).coins, 900, 'сворачивание не затёрло облако');
  assert.equal((await cloud.push(() => withCoins(1))).coins, 900);
});

test('облако: обрыв посреди записи не портит прошлое сохранение', async () => {
  const storage = memory();
  const cloud = createCloud({ storage });
  const big = (coins) => Object.assign(fullState(), { coins });
  await cloud.push(() => big(1));
  await cloud.push(() => big(2));
  storage.fail(1);
  await assert.rejects(cloud.push(() => big(3)));
  assert.equal((await createCloud({ storage }).check()).coins, 2);
  storage.fail(Infinity);
  assert.equal(await cloud.push(() => big(4)), null);
  assert.equal((await createCloud({ storage }).check()).coins, 4);
});

test('облако: потерянный ответ о своём сохранении не выглядит как другое устройство', async () => {
  const storage = memory();
  let lose = true;
  const flaky = { get: storage.get, async set(key, value) { await storage.set(key, value); if (lose) throw new Error('ответ потерялся'); } };
  const cloud = createCloud({ storage: flaky });
  await assert.rejects(cloud.push(() => withCoins(5)));
  lose = false;
  assert.equal(await cloud.push(() => withCoins(6)), null);
  assert.equal((await createCloud({ storage }).check()).coins, 6);
});

test('облако: сохранение более новой версии игры не затирается', async () => {
  const storage = memory();
  await createCloud({ storage }).push(() => Object.assign(withCoins(7), { economy: 999 }));
  const before = { ...storage.data };
  const cloud = createCloud({ storage });
  await assert.rejects(cloud.push(() => withCoins(1)));
  assert.deepEqual(storage.data, before);
});

const day = (n) => new Date(2026, 11, n, 12);

test('реклама: усиление только за положенное число роликов в день, назавтра счёт с начала', () => {
  const state = createState();
  assert.equal(adsLeft(state, day(22)), AD.perDay);
  for (let i = 1; i <= AD.perDay; i += 1) {
    assert.equal(rewardAd(state, day(22)), true);
    assert.equal(state.adBoost, AD.seconds * i, 'время складывается');
  }
  assert.equal(rewardAd(state, day(22)), false);
  assert.equal(state.adBoost, AD.seconds * AD.perDay);
  assert.equal(state.tokens, 0);

  const saved = readCode(exportCode(state)).state;
  saved.earned = 1e9;
  remelt(saved);
  assert.equal(adsLeft(saved, day(22)), 0, 'перезапуск и переплавка счёт не сбрасывают');
  assert.equal(adsLeft(saved, day(23)), AD.perDay);
  assert.equal(saved.adBoost, AD.seconds * AD.perDay, 'усиление тоже остаётся');
});

test('реклама: доход вдвое больше ровно на срок усиления, офлайн и цели считаются без него', () => {
  const state = Object.assign(createState(0), { team: { cat: 1 } });
  const income = teamIncome(state);
  const calm = structuredClone(state);
  rewardAd(state, day(22));
  assert.equal(teamIncome(state), income * AD.income);
  assert.equal(steadyIncome(state), income);
  assert.equal(collectOffline(structuredClone(state), 3600e3).amount, collectOffline(calm, 3600e3).amount);

  state.effects.gold = 15; // золотая монета умножает поверх рекламы
  assert.equal(teamIncome(state), income * AD.income * 3);
  state.effects = {};
  play(state, {}, AD.seconds + 100, () => 0.5);
  assert.equal(state.adBoost, 0);
  assert.ok(Math.abs(state.coins - income * (AD.seconds * AD.income + 100)) < income * 5);
});
