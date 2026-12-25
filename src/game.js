// Правила игры без DOM: всё можно проверить тестами и прогнать в симуляции.
import {
  ACHIEVEMENT_INCOME, ACHIEVEMENTS, AD, BANNER, CHARACTERS, CLICK_TEAM_SHARE, COMBO, ECONOMY, EVENTS, GUIDE, LEGACY_ECONOMY, LOOKS, LEVEL_MILESTONES, OFFLINE,
  ORDERS, PITY_RANK, PRESTIGE,
  PULL_PRICE, RANKS, RARE_RANK, SIGIL_UPGRADES, UPGRADES,
} from './config.js';
import {
  bigClickPower, bonusCapsule, capsulePriceFactor, critAverage, fusionBonus, hitBoost, intervalFactor, luckBonus,
  offlineRate, playerClickBoost, rollCrits, stashOf, upgradePriceFactor,
} from './abilities.js';
import { bossMultiplier, restoreBoss } from './bosses.js';
import { restoreForever } from './forever.js';
import { PROMO_CODES, promoHash } from './promo.js';
import { activeTeam, arrive, findsMultiplier, restoreTrips } from './trips.js';

export const SAVE_VERSION = 1;

const upgradeById = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const characterById = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
const rankIndex = Object.fromEntries(RANKS.map((r, i) => [r.id, i]));
const pityIndex = rankIndex[PITY_RANK];
const rareIndex = rankIndex[RARE_RANK];
const bannerIndex = rankIndex.SS;

/** Счётчики за всё время; по ним считаются задания. */
const STATS = ['clicks', 'capsules', 'dupes', 'rare', 'upgrades', 'earned', 'events', 'trips', 'combo', 'sigils'];

export function createState(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    economy: ECONOMY,
    // Сбрасывается при переплавке:
    coins: 0,
    earned: 0, // монет за этот заход
    pulls: 0, // купленных капсул, от них растёт цена
    pity: 0, // капсул подряд без персонажа A или S
    team: {}, // id персонажа -> уровень
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    orders: [], // поручения: { id, target, from }
    // Остаётся навсегда:
    tokens: 0, // жетоны, каждый открывает одну капсулу
    ingots: 0, // получено за всё время, все дают прибавку к доходу
    spent: 0, // из них потрачено на персонажей навсегда
    kept: {}, // id персонажей, купленных навсегда
    fragments: 0, // фрагменты из походов, ими улучшают способности
    skills: {}, // id персонажа -> куплено ступеней способности
    remelts: 0,
    ssPity: 0, // капсул баннера подряд без SS, общий счёт для всех баннеров
    days: 0, // сыгранных дней
    daysClaimed: 0, // за сколько из них получена награда
    lastDay: 0, // номер последнего сыгранного дня
    adDay: 0, // день, когда смотрели рекламу за жетоны
    adCount: 0, // роликов за этот день
    adBoost: 0, // сколько секунд ещё действует усиление за рекламу; пока игра закрыта, время стоит
    discovered: {}, // id персонажей, найденных хоть раз
    looks: {}, // купленные облики
    worn: {}, // id персонажа -> надетый облик
    trips: {}, // походы: id маршрута -> { party, endsAt, home }; home — отряд уже не занят
    finds: {}, // находки из походов
    promoUsed: {}, // отпечатки использованных промокодов: второй раз код не сработает
    sigils: 0, // печати с боссов: на них покупаются улучшения боевого отряда
    sigilUpgrades: Object.fromEntries(SIGIL_UPGRADES.map((u) => [u.id, 0])),
    squad: [], // до пяти персонажей, которых игрок сам выбрал для боёв
    bossWins: {}, // id босса -> сколько раз повержен
    bossAt: {}, // id босса -> когда снова готов к бою (мс)
    bossKills: 0, // сколько боссов повержено за всё время; каждая победа даёт +0,5% к доходу
    combo: 0, // серия быстрых кликов игрока подряд, растёт множитель клика
    comboAt: 0, // когда был последний клик игрока, от него считается комбо
    guide: {}, // прочитанные подсказки обучения
    achievements: Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 0])), // полученных ступеней
    stats: Object.fromEntries(STATS.map((key) => [key, 0])),
    lastSeen: now,
    muted: false,
    music: true,
    // Не сохраняется: игра обновляет это по часам игрока.
    night: false,
    effects: {}, // усиления от событий: id -> сколько секунд осталось
  };
}

/** Собирает корректное состояние из сохранения; битые поля заменяет начальными. */
export function restoreState(raw, now = Date.now()) {
  const state = createState(now);
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return state;
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  state.coins = num(raw.coins);
  for (const key of ['pulls', 'pity', 'tokens', 'ingots', 'remelts', 'ssPity', 'days', 'daysClaimed', 'lastDay', 'adDay', 'adCount']) {
    state[key] = Math.floor(num(raw[key]));
  }
  state.adBoost = num(raw.adBoost);
  state.daysClaimed = Math.min(state.daysClaimed, state.days);
  const legacy = raw.economy !== ECONOMY;
  if (legacy) state.pulls = legacyPulls(state.pulls);
  for (const c of CHARACTERS) {
    const level = Math.floor(num(raw.team?.[c.id]));
    if (level > 0) state.team[c.id] = level;
    if (level > 0 || raw.discovered?.[c.id] === true) state.discovered[c.id] = true;
  }
  for (const l of LOOKS) {
    if (raw.looks?.[l.id] !== true) continue;
    state.looks[l.id] = true;
    if (raw.worn?.[l.character] === l.id) state.worn[l.character] = l.id;
  }
  restoreForever(state, raw);
  restoreTrips(state, raw);
  restoreBoss(state, raw);
  // Комбо живёт только пока клики идут плотно: после паузы серия начинается заново.
  if (Number.isFinite(raw.comboAt) && now - raw.comboAt <= COMBO.windowMs) {
    state.combo = Math.min(COMBO.max, Math.floor(num(raw.combo)));
    state.comboAt = raw.comboAt;
  }
  // Помним только отпечатки известных кодов: так сохранение не разрастается от чужих записей.
  if (raw.promoUsed && typeof raw.promoUsed === 'object') {
    state.promoUsed = Object.fromEntries(
      Object.keys(raw.promoUsed).filter((hash) => PROMO_CODES[hash]).map((hash) => [hash, 1]),
    );
  }
  // Обучения раньше не было: кто уже играл, тому открыто всё, кроме strict, и подсказки не нужны.
  for (const { id, strict } of GUIDE) if (raw.guide ? raw.guide[id] === true : !strict) state.guide[id] = true;
  for (const u of UPGRADES) state.upgrades[u.id] = Math.min(u.max, Math.floor(num(raw.upgrades?.[u.id])));
  if (raw.stats && typeof raw.stats === 'object') {
    state.earned = num(raw.earned) * (legacy ? PRESTIGE.unlock / LEGACY_ECONOMY.unlock : 1);
    for (const key of STATS) state.stats[key] = num(raw.stats[key]);
  } else {
    // Сохранение до появления заданий: восстанавливаем счётчики из того, что известно.
    state.earned = state.coins + spentCoins(state);
    const levels = Object.values(state.team);
    Object.assign(state.stats, {
      clicks: Math.floor(num(raw.clicks)),
      capsules: Math.floor(num(raw.pulls)),
      dupes: Math.max(0, levels.reduce((a, b) => a + b, 0) - levels.length),
      upgrades: Object.values(state.upgrades).reduce((a, b) => a + b, 0),
      earned: state.earned,
    });
  }
  for (const a of ACHIEVEMENTS) {
    state.achievements[a.id] = Math.min(a.tiers.length, Math.floor(num(raw.achievements?.[a.id])));
  }
  if (Array.isArray(raw.orders)) {
    state.orders = raw.orders
      .filter((o) => ORDERS.some((d) => d.id === o?.id) && num(o.target) > 0 && num(o.from) <= state.stats[o.id])
      .map((o) => ({ id: o.id, target: o.target, from: num(o.from) }));
  }
  // Если часы перевели назад, доход за отсутствие просто не начисляется.
  state.lastSeen = Number.isFinite(raw.lastSeen) ? Math.min(raw.lastSeen, now) : now;
  state.muted = raw.muted === true;
  // Музыки раньше не было: кто выключил звук, тому её не включаем.
  state.music = typeof raw.music === 'boolean' ? raw.music : !state.muted;
  return state;
}

/** Число покупок, при котором капсула по новой формуле стоит столько же, сколько стоила по старой. */
function legacyPulls(pulls) {
  const growth = (1 + pulls / LEGACY_ECONOMY.scale) ** (LEGACY_ECONOMY.exponent / PULL_PRICE.exponent);
  return Math.floor((growth - 1) * PULL_PRICE.scale);
}

/** Сколько монет ушло на капсулы и улучшения. Скидка берётся текущая, поэтому это оценка снизу. */
function spentCoins(state) {
  let total = pullPrice({ ...state, pulls: 0 }, state.pulls);
  for (const u of UPGRADES) {
    for (let level = 0; level < state.upgrades[u.id]; level += 1) total += Math.round(u.cost * u.growth ** level);
  }
  return total;
}

// ---------- Персонажи и доход ----------

export function earn(state, amount) {
  state.coins += amount;
  state.earned += amount;
  state.stats.earned += amount;
}

/**
 * Вводит промокод владельца игры. Успех: { reward }. Иначе { error }: 'empty' — пусто,
 * 'unknown' — такого кода нет, 'used' — на этом сохранении уже был использован.
 */
export function redeemPromo(state, code, codes = PROMO_CODES) {
  const hash = promoHash(code);
  if (!hash) return { error: 'empty' };
  const reward = codes[hash];
  if (!reward) return { error: 'unknown' };
  if (state.promoUsed[hash]) return { error: 'used' };
  state.promoUsed[hash] = 1;
  if (reward.coins) earn(state, reward.coins);
  if (reward.tokens) state.tokens += reward.tokens;
  if (reward.ingots) state.ingots += reward.ingots;
  return { reward };
}

/** Постоянный множитель дохода от слитков. */
export const ingotMultiplier = (ingots) => 1 + ingots * PRESTIGE.incomePerIngot;

/** Постоянный множитель дохода от полученных ступеней достижений. */
export const achievementMultiplier = (state) => (
  1 + ACHIEVEMENT_INCOME * Object.values(state.achievements).reduce((sum, tiers) => sum + tiers, 0)
);

export function levelMultiplier(level) {
  return level * 2 ** LEVEL_MILESTONES.filter((m) => level >= m).length;
}

export const nextMilestone = (level) => LEVEL_MILESTONES.find((m) => m > level) ?? null;

const eventPower = (state, id, key) => (state.effects[id] > 0 ? EVENTS.kinds.find((e) => e.id === id)[key] : 1);

/** Состояние без временных усилений: событий и рекламы. */
export const withoutBoosts = (state) => ({ ...state, effects: {}, adBoost: 0 });

/** Сколько монет персонаж из команды приносит за один свой клик. */
export const clickPower = (state, id) => (
  characterById[id].power * levelMultiplier(state.team[id])
    * ingotMultiplier(state.ingots) * achievementMultiplier(state) * findsMultiplier(state) * hitBoost(state, id) * bossMultiplier(state)
    * eventPower(state, 'gold', 'income') * (state.adBoost > 0 ? AD.income : 1)
);

/** Секунд между кликами персонажа с учётом ускорения. */
export const clickInterval = (state, id) => characterById[id].interval * intervalFactor(state);

/** Средний доход от одних только кликов персонажа. */
const hitIncome = (state, id) => (clickPower(state, id) * critAverage(state, id)) / clickInterval(state, id);

const teamHitIncome = (state) => activeTeam(state).reduce((sum, id) => sum + hitIncome(state, id), 0);

/** Средний доход персонажа в секунду. Хомяку засчитываются и его запасы. */
export function characterIncome(state, id) {
  const stash = stashOf(state, id);
  return hitIncome(state, id) + (stash ? (teamHitIncome(state) * stash.seconds) / stash.every : 0);
}

export function teamIncome(state) {
  return activeTeam(state).reduce((sum, id) => sum + characterIncome(state, id), 0);
}

/** Доход без временных усилений: по нему считаются цели, награды и офлайн. */
export const steadyIncome = (state) => teamIncome(withoutBoosts(state));

/** Обычный клик игрока, без ударов Осьминога. */
export const playerClickValue = (state, mult = 1) => (
  // Комбо усиливает только часть клика от дохода команды: в самом начале клик и так главный, ускорять его не надо.
  Math.floor((1 + teamIncome(state) * CLICK_TEAM_SHARE * mult) * playerClickBoost(state) * eventPower(state, 'energy', 'click'))
);

/** Множитель ручного клика от комбо: первые клики без изменений, дальше растёт до ×3. */
export const comboMultiplier = (combo) => (
  1 + Math.max(0, Math.min(COMBO.max, combo) - (COMBO.start - 1)) * COMBO.per
);

/** Что показать игроку про комбо сейчас: серия, множитель и сколько миллисекунд ещё осталось её держать. */
export function comboState(state, now = Date.now()) {
  const leftMs = state.comboAt ? COMBO.windowMs - (now - state.comboAt) : 0;
  if (leftMs <= 0 || state.combo < 1) return { count: 0, mult: 1, leftMs: 0 };
  return { count: state.combo, mult: comboMultiplier(state.combo), leftMs: Math.min(COMBO.windowMs, leftMs) };
}

/** Возвращает { value, big, combo, mult }: big — усиленный клик Лягушки, combo и mult — серия быстрых кликов. */
export function clickCoin(state, now = Date.now()) {
  state.stats.clicks += 1;
  const gap = state.combo > 0 ? now - state.comboAt : Infinity;
  // Каждый клик — в серию: два пальца, десять пальцев или автокликер разницы не делают.
  state.combo = gap <= COMBO.windowMs ? Math.min(COMBO.max, state.combo + 1) : 1;
  state.comboAt = now;
  state.stats.combo = Math.max(state.stats.combo, state.combo);
  const power = bigClickPower(state, state.stats.clicks);
  const mult = comboMultiplier(state.combo);
  const value = Math.floor(playerClickValue(state, mult) * power);
  earn(state, value);
  return { value, big: power > 1, combo: state.combo, mult };
}

/**
 * Продвигает время на seconds. timers — несохраняемые таймеры персонажей.
 * Возвращает сделанное: [{ id, count, amount, big }], big — крит Гуся или запасы Хомяка.
 */
export function advance(state, timers, seconds, rng = Math.random) {
  const hits = [];
  for (const id of activeTeam(state)) {
    const interval = clickInterval(state, id);
    const elapsed = (timers[id] ?? 0) + seconds;
    // Небольшой допуск, чтобы 10 шагов по 0,1 с давали ровно 1 секунду.
    const count = Math.floor(elapsed / interval + 1e-9);
    timers[id] = Math.max(0, elapsed - count * interval);
    if (count === 0) continue;
    const { hits: weight, crit } = rollCrits(state, id, count, rng);
    const amount = weight * clickPower(state, id);
    earn(state, amount);
    hits.push({ id, count, amount, big: crit });
  }
  const stash = stashOf(state, 'hamster');
  if (stash) {
    const elapsed = (timers.stash ?? 0) + seconds;
    const count = Math.floor(elapsed / stash.every + 1e-9);
    timers.stash = Math.max(0, elapsed - count * stash.every);
    if (count > 0) {
      const amount = count * stash.seconds * teamHitIncome(state);
      earn(state, amount);
      hits.push({ id: 'hamster', count: 0, amount, big: true });
    }
  }
  return hits;
}

/** Начисляет доход за время, пока игра была закрыта. */
export function collectOffline(state, now = Date.now()) {
  const away = Math.max(0, (now - state.lastSeen) / 1000);
  let from = state.lastSeen;
  state.lastSeen = now;
  if (away < OFFLINE.minSeconds) {
    arrive(state, now);
    return { seconds: away, amount: 0 };
  }
  const seconds = Math.min(away, OFFLINE.maxSeconds);
  const until = from + seconds * 1000;
  // Кто вернулся из похода, пока игрока не было, с этого момента снова зарабатывает.
  const returns = Object.values(state.trips).map((t) => t.endsAt).filter((t) => t > from && t < until).sort((a, b) => a - b);
  arrive(state, from);
  let total = 0;
  for (const to of [...returns, until]) {
    // Ночная прибавка Совы офлайн не действует: она только для тех, кто не спит.
    total += steadyIncome({ ...state, night: false }) * ((to - from) / 1000) * offlineRate(state);
    arrive(state, to);
    from = to;
  }
  arrive(state, now);
  const amount = Math.floor(total + 1e-6);
  earn(state, amount);
  return { seconds, amount };
}

// ---------- Гача ----------

/** Доля от полной цены капсулы: улучшение «Скидка» и скидка Кота. */
export const discountFactor = (state) => (
  (1 - upgradeById.discount.step) ** state.upgrades.discount * capsulePriceFactor(state)
);

/** Во сколько раз капсула баннера дороже обычной. banner — из bannerAt, null — обычная капсула. */
export const priceFactor = (banner) => (banner ? BANNER.price : 1);

/** Цена следующих count капсул. Каждая следующая чуть дороже. */
export function pullPrice(state, count = 1, banner = null) {
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const raw = PULL_PRICE.base * (1 + (state.pulls + i) / PULL_PRICE.scale) ** PULL_PRICE.exponent;
    total += Math.max(1, Math.round(raw * discountFactor(state))) * priceFactor(banner);
  }
  return total;
}

function rankWeights(luck, banner) {
  return RANKS.map((r, i) => (i === bannerIndex && !banner ? 0 : r.weight * upgradeById.luck.step ** (i * luck)));
}

/** Удача от улучшения, переплавок и Золотой Рыбки. */
export const prestigeLuck = (remelts) => Math.min(PRESTIGE.maxLuck, remelts);
export const totalLuck = (state) => (
  state.upgrades.luck + prestigeLuck(state.remelts) + luckBonus(state)
);

/** Честные шансы капсулы (без гаранта), в сумме 1. */
export function rankOdds(state, { luck = totalLuck(state), banner = null } = {}) {
  const weights = rankWeights(luck, banner);
  const total = weights.reduce((a, b) => a + b, 0);
  return RANKS.map((r, i) => ({ rank: r.id, chance: weights[i] / total }));
}

export const pityLimit = (state) => upgradeById.pity.base - upgradeById.pity.step * state.upgrades.pity;

/** Сколько капсул осталось до гаранта, включая гарантированную. */
export const pullsToPity = (state) => Math.max(1, pityLimit(state) - state.pity);

/** То же для SS на баннере. */
export const pullsToSS = (state) => Math.max(1, BANNER.pity - state.ssPity);

export const bonusChance = (state) => upgradeById.bonus.step * state.upgrades.bonus + bonusCapsule(state);
export const fusionChance = (state) => upgradeById.fusion.step * state.upgrades.fusion + fusionBonus(state);

function pickRank(state, rng, banner) {
  if (banner && pullsToSS(state) === 1) return bannerIndex;
  const weights = rankWeights(totalLuck(state), banner);
  if (pullsToPity(state) === 1) weights.fill(0, 0, pityIndex);
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  let last = 0;
  for (let i = 0; i < weights.length; i += 1) {
    if (weights[i] === 0) continue;
    last = i;
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return last;
}

function pickCharacter(index, rng, banner) {
  if (index === bannerIndex) return characterById[banner.ss];
  const pool = CHARACTERS.filter((c) => c.rank === RANKS[index].id);
  const featured = banner && pool.find((c) => banner.featured.includes(c.id));
  if (featured && rng() < BANNER.share) return featured;
  const rest = featured ? pool.filter((c) => c !== featured) : pool;
  return rest[Math.min(rest.length - 1, Math.floor(rng() * rest.length))];
}

function openCapsule(state, rng, bonus, banner) {
  const guaranteed = pullsToPity(state) === 1 || (banner !== null && pullsToSS(state) === 1);
  const index = pickRank(state, rng, banner);
  const { id, rank } = pickCharacter(index, rng, banner);
  state.pity = index >= pityIndex ? 0 : state.pity + 1;
  if (banner) state.ssPity = index === bannerIndex ? 0 : state.ssPity + 1;

  const before = state.team[id] ?? 0;
  const gained = before > 0 && rng() < fusionChance(state) ? 2 : 1;
  state.team[id] = before + gained;
  state.discovered[id] = true;
  state.stats.capsules += 1;
  if (before > 0) state.stats.dupes += 1;
  if (index >= rareIndex) state.stats.rare += 1;
  return { id, rank, isNew: before === 0, gained, level: before + gained, bonus, guaranteed };
}

function openCapsules(state, count, rng, banner) {
  const results = [];
  for (let i = 0; i < count; i += 1) {
    results.push(openCapsule(state, rng, false, banner));
    if (rng() < bonusChance(state)) results.push(openCapsule(state, rng, true, banner));
  }
  return results;
}

/** Покупает count капсул. Возвращает список выпавшего или null, если не хватает монет. */
export function pull(state, count = 1, rng = Math.random, banner = null) {
  const price = pullPrice(state, count, banner);
  if (state.coins < price) return null;
  state.coins -= price;
  state.pulls += count;
  return openCapsules(state, count, rng, banner);
}

/** Открывает count капсул за жетоны. Цена обычных капсул от этого не растёт. */
export function pullWithTokens(state, count, rng = Math.random, banner = null) {
  const price = count * priceFactor(banner);
  if (count < 1 || state.tokens < price) return null;
  state.tokens -= price;
  return openCapsules(state, count, rng, banner);
}

// ---------- Улучшения ----------

export function upgradeCost(state, id) {
  const u = upgradeById[id];
  const level = state.upgrades[id];
  return level >= u.max ? null : Math.round(u.cost * u.growth ** level * upgradePriceFactor(state));
}

export function buyUpgrade(state, id) {
  const cost = upgradeCost(state, id);
  if (cost === null || state.coins < cost) return false;
  state.coins -= cost;
  state.upgrades[id] += 1;
  state.stats.upgrades += 1;
  return true;
}
