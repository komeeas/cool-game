// Поручения и достижения. Прогресс поручения — разница счётчика с моментом выдачи.
import { ACHIEVEMENTS, ACTIVE_ORDERS, CHARACTERS, ORDERS, RANKS, RARE_RANK, UPGRADES } from './config.js';
import { orderFactor } from './abilities.js';
import { formatNumber, plural } from './format.js';
import { steadyIncome } from './game.js';

const orderById = Object.fromEntries(ORDERS.map((o) => [o.id, o]));

const times = (n) => `${formatNumber(n)} ${plural(n, 'раз', 'раза', 'раз')}`;
const capsules = (n) => `${formatNumber(n)} ${plural(n, 'капсулу', 'капсулы', 'капсул')}`;
const upgrades = (n) => `${formatNumber(n)} ${plural(n, 'улучшение', 'улучшения', 'улучшений')}`;

const ORDER_TITLES = {
  clicks: (n) => `Кликни по монете ${times(n)}`,
  capsules: (n) => `Открой ${capsules(n)}`,
  earned: (n) => `Заработай ${formatNumber(n)}`,
  dupes: (n) => `Получи ${n} ${plural(n, 'дубль', 'дубля', 'дублей')}`,
  rare: (n) => `Выбей ${n} ${plural(n, 'персонажа', 'персонажей', 'персонажей')} ранга ${RARE_RANK} или выше`,
  upgrades: (n) => `Купи ${upgrades(n)}`,
};

const foundCount = (state) => Object.keys(state.discovered).length;

/** title(цель, номер ступени) и value(состояние, номер ступени) для каждой цепочки. */
const ACHIEVEMENT_RULES = {
  capsules: { title: (n) => `Открой ${capsules(n)}`, value: (s) => s.stats.capsules },
  found: { title: (n) => `Найди ${n} разных персонажей`, value: foundCount },
  ranks: {
    title: (n, tier) => `Собери всех персонажей ранга ${RANKS[tier].id}`,
    value: (s, tier) => CHARACTERS.filter((c) => c.rank === RANKS[tier].id && s.discovered[c.id]).length,
  },
  level: { title: (n) => `Подними любого персонажа до ${n} уровня`, value: (s) => Math.max(0, ...Object.values(s.team)) },
  goose: { title: (n) => `Подними Гуся до ${n} уровня`, value: (s) => s.team.goose ?? 0 },
  income: { title: (n) => `Доведи доход до ${formatNumber(n)} в секунду`, value: steadyIncome },
  clicks: { title: (n) => `Кликни по монете ${times(n)}`, value: (s) => s.stats.clicks },
  upgrades: { title: (n) => `Купи ${upgrades(n)}`, value: (s) => s.stats.upgrades },
  events: { title: (n) => `Поймай что-нибудь на лету ${times(n)}`, value: (s) => s.stats.events },
  trips: { title: (n) => `Заверши ${n} ${plural(n, 'поход', 'похода', 'походов')}`, value: (s) => s.stats.trips },
  bosses: { title: (n) => `Повергни ${n} ${plural(n, 'стража', 'стража', 'стражей')}`, value: (s) => s.bossKills },
  combo: { title: (n) => `Доведи комбо до ${n}`, value: (s) => s.stats.combo },
  remelts: { title: (n) => `Переплавь монету ${times(n)}`, value: (s) => s.remelts },
};

const view = (title, value, target, reward) => ({
  title, target, reward, value: Math.min(value, target), done: value >= target,
});

/** Округляет до двух значащих цифр, чтобы цель читалась легко. */
function roundTarget(n) {
  const size = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.ceil(n / size) * size;
}

function orderTarget(state, def) {
  const factor = orderFactor(state);
  if (def.id === 'earned') return roundTarget(Math.max(def.min, steadyIncome(state) * def.seconds) * factor);
  return Math.max(1, Math.round(def.target * factor));
}

/** Выдаёт недостающие поручения. avoid — тип, который только что выполнили. */
export function fillOrders(state, rng = Math.random, avoid = null) {
  while (state.orders.length < ACTIVE_ORDERS) state.orders.push(newOrder(state, rng, avoid));
}

function newOrder(state, rng, avoid) {
  const upgradesLeft = UPGRADES.some((u) => state.upgrades[u.id] < u.max);
  const pool = ORDERS.filter((d) => d.id !== avoid
    && !state.orders.some((o) => o.id === d.id)
    && (d.id !== 'upgrades' || upgradesLeft));
  const def = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  return { id: def.id, target: orderTarget(state, def), from: state.stats[def.id] };
}

export const orderView = (state, order) => view(
  ORDER_TITLES[order.id](order.target), state.stats[order.id] - order.from, order.target, orderById[order.id].reward,
);

/** Забирает награду и ставит на то же место новое поручение. Возвращает число жетонов. */
export function claimOrder(state, index, rng = Math.random) {
  const order = state.orders[index];
  if (!order) return 0;
  const { done, reward } = orderView(state, order);
  if (!done) return 0;
  state.tokens += reward;
  state.orders[index] = newOrder(state, rng, order.id);
  return reward;
}

/** Текущая ступень цепочки или null, если пройдены все. */
export function achievementView(state, id) {
  const { tiers } = ACHIEVEMENTS.find((a) => a.id === id);
  const tier = state.achievements[id];
  if (tier >= tiers.length) return null;
  const [target, reward] = tiers[tier];
  const rule = ACHIEVEMENT_RULES[id];
  return { ...view(rule.title(target, tier), rule.value(state, tier), target, reward), tier, tiers: tiers.length };
}

export function claimAchievement(state, id) {
  const current = achievementView(state, id);
  if (!current?.done) return 0;
  state.tokens += current.reward;
  state.achievements[id] += 1;
  return current.reward;
}

/** Сколько наград можно забрать прямо сейчас. */
export function readyCount(state) {
  return state.orders.filter((o) => orderView(state, o).done).length
    + ACHIEVEMENTS.filter((a) => achievementView(state, a.id)?.done).length;
}

/** Забирает всё готовое, в том числе несколько ступеней подряд. */
export function claimAll(state, rng = Math.random) {
  let tokens = 0;
  state.orders.forEach((_, i) => { tokens += claimOrder(state, i, rng); });
  for (const { id } of ACHIEVEMENTS) {
    for (let got = claimAchievement(state, id); got > 0; got = claimAchievement(state, id)) tokens += got;
  }
  return tokens;
}
