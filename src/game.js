// Правила игры без DOM: всё можно проверить тестами и прогнать в симуляции.
import {
  CHARACTERS, CLICK_TEAM_SHARE, LEVEL_MILESTONES, OFFLINE, PITY_RANK, PULL_PRICE, RANKS, UPGRADES,
} from './config.js';

export const SAVE_VERSION = 1;

const upgradeById = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const characterById = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
const rankIndex = Object.fromEntries(RANKS.map((r, i) => [r.id, i]));
const pityIndex = rankIndex[PITY_RANK];

export function createState(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    coins: 0,
    clicks: 0,
    pulls: 0,
    pity: 0, // капсул подряд без персонажа A или S
    team: {}, // id персонажа -> уровень
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    lastSeen: now,
    muted: false,
  };
}

/** Собирает корректное состояние из сохранения; битые поля заменяет начальными. */
export function restoreState(raw, now = Date.now()) {
  const state = createState(now);
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return state;
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  state.coins = num(raw.coins);
  for (const key of ['clicks', 'pulls', 'pity']) state[key] = Math.floor(num(raw[key]));
  for (const c of CHARACTERS) {
    const level = Math.floor(num(raw.team?.[c.id]));
    if (level > 0) state.team[c.id] = level;
  }
  for (const u of UPGRADES) state.upgrades[u.id] = Math.min(u.max, Math.floor(num(raw.upgrades?.[u.id])));
  // Если часы перевели назад, доход за отсутствие просто не начисляется.
  state.lastSeen = Number.isFinite(raw.lastSeen) ? Math.min(raw.lastSeen, now) : now;
  state.muted = raw.muted === true;
  return state;
}

// ---------- Персонажи и доход ----------

export function levelMultiplier(level) {
  return level * 2 ** LEVEL_MILESTONES.filter((m) => level >= m).length;
}

export const nextMilestone = (level) => LEVEL_MILESTONES.find((m) => m > level) ?? null;

export const clickPower = (id, level) => characterById[id].power * levelMultiplier(level);

export const characterIncome = (id, level) => clickPower(id, level) / characterById[id].interval;

export function teamIncome(state) {
  return Object.entries(state.team).reduce((sum, [id, level]) => sum + characterIncome(id, level), 0);
}

export const playerClickValue = (state) => Math.floor(1 + teamIncome(state) * CLICK_TEAM_SHARE);

export function clickCoin(state) {
  const value = playerClickValue(state);
  state.coins += value;
  state.clicks += 1;
  return value;
}

/**
 * Продвигает время на seconds. timers — несохраняемые таймеры персонажей.
 * Возвращает сделанные клики: [{ id, count, amount }].
 */
export function advance(state, timers, seconds) {
  const hits = [];
  for (const [id, level] of Object.entries(state.team)) {
    const { interval } = characterById[id];
    const elapsed = (timers[id] ?? 0) + seconds;
    // Небольшой допуск, чтобы 10 шагов по 0,1 с давали ровно 1 секунду.
    const count = Math.floor(elapsed / interval + 1e-9);
    timers[id] = Math.max(0, elapsed - count * interval);
    if (count === 0) continue;
    const amount = count * clickPower(id, level);
    state.coins += amount;
    hits.push({ id, count, amount });
  }
  return hits;
}

/** Начисляет доход за время, пока игра была закрыта. */
export function collectOffline(state, now = Date.now()) {
  const away = Math.max(0, (now - state.lastSeen) / 1000);
  state.lastSeen = now;
  if (away < OFFLINE.minSeconds) return { seconds: away, amount: 0 };
  const seconds = Math.min(away, OFFLINE.maxSeconds);
  const amount = Math.floor(teamIncome(state) * seconds * OFFLINE.rate);
  state.coins += amount;
  return { seconds, amount };
}

// ---------- Гача ----------

export const discountFactor = (state) => (1 - upgradeById.discount.step) ** state.upgrades.discount;

/** Цена следующих count капсул. Каждая следующая чуть дороже. */
export function pullPrice(state, count = 1) {
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const raw = PULL_PRICE.base * (1 + (state.pulls + i) / PULL_PRICE.scale) ** PULL_PRICE.exponent;
    total += Math.max(1, Math.round(raw * discountFactor(state)));
  }
  return total;
}

function rankWeights(luck) {
  return RANKS.map((r, i) => r.weight * upgradeById.luck.step ** (i * luck));
}

/** Честные шансы обычной капсулы (без гаранта), в сумме 1. */
export function rankOdds(state, luck = state.upgrades.luck) {
  const weights = rankWeights(luck);
  const total = weights.reduce((a, b) => a + b, 0);
  return RANKS.map((r, i) => ({ rank: r.id, chance: weights[i] / total }));
}

export const pityLimit = (state) => upgradeById.pity.base - upgradeById.pity.step * state.upgrades.pity;

/** Сколько капсул осталось до гаранта, включая гарантированную. */
export const pullsToPity = (state) => Math.max(1, pityLimit(state) - state.pity);

export const bonusChance = (state) => upgradeById.bonus.step * state.upgrades.bonus;
export const fusionChance = (state) => upgradeById.fusion.step * state.upgrades.fusion;

function pickRank(state, rng) {
  const weights = rankWeights(state.upgrades.luck);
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

function openCapsule(state, rng, bonus) {
  const guaranteed = pullsToPity(state) === 1;
  const index = pickRank(state, rng);
  const pool = CHARACTERS.filter((c) => c.rank === RANKS[index].id);
  const { id, rank } = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  state.pity = index >= pityIndex ? 0 : state.pity + 1;

  const before = state.team[id] ?? 0;
  const gained = before > 0 && rng() < fusionChance(state) ? 2 : 1;
  state.team[id] = before + gained;
  return { id, rank, isNew: before === 0, gained, level: before + gained, bonus, guaranteed };
}

/** Покупает count капсул. Возвращает список выпавшего или null, если не хватает монет. */
export function pull(state, count = 1, rng = Math.random) {
  const price = pullPrice(state, count);
  if (state.coins < price) return null;
  state.coins -= price;
  const results = [];
  for (let i = 0; i < count; i += 1) {
    state.pulls += 1;
    results.push(openCapsule(state, rng, false));
    if (rng() < bonusChance(state)) results.push(openCapsule(state, rng, true));
  }
  return results;
}

// ---------- Улучшения ----------

export function upgradeCost(state, id) {
  const u = upgradeById[id];
  const level = state.upgrades[id];
  return level >= u.max ? null : Math.round(u.cost * u.growth ** level);
}

export function buyUpgrade(state, id) {
  const cost = upgradeCost(state, id);
  if (cost === null || state.coins < cost) return false;
  state.coins -= cost;
  state.upgrades[id] += 1;
  return true;
}
