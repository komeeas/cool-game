// Способности персонажей: что они меняют в правилах и как описаны. Числа — в config.js.
import { ABILITIES, CHARACTERS, OFFLINE, SKILL_UP } from './config.js';
import { skillLevel } from './forever.js';
import { formatPercent, plural } from './format.js';
import { activeTeam, isAway } from './trips.js';

const rankOf = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.rank]));
const has = (state, id) => state.team[id] > 0 && !isAway(state, id);
const A = ABILITIES;

/** Главное число способности с учётом улучшений. Без state — начальное. */
const KEY = Object.fromEntries(Object.entries(SKILL_UP).map(([id, up]) => [id, Object.keys(up)[0]]));
const power = (state, id) => A[id][KEY[id]] + skillLevel(state, id) * SKILL_UP[id][KEY[id]];

// ---------- Доход команды ----------

/** Прибавка Черепахи за сыгранные дни. */
export const daysBonus = (state) => power(state, 'turtle') * state.days;

/** Во сколько раз сильнее бьёт персонаж id благодаря команде. */
export function hitBoost(state, id) {
  let boost = 1;
  if (has(state, 'sock')) boost *= 1 + power(state, 'sock') * activeTeam(state).length;
  if (has(state, 'mushroom') && A.mushroom.ranks.includes(rankOf[id])) boost *= 1 + power(state, 'mushroom');
  if (has(state, 'penguin') && A.penguin.ranks.includes(rankOf[id])) boost *= 1 + power(state, 'penguin');
  if (has(state, 'owl') && state.night) boost *= 1 + power(state, 'owl');
  if (id === 'turtle') boost *= 1 + daysBonus(state);
  if (has(state, 'whale')) boost *= 1 + power(state, 'whale');
  return boost;
}

export const intervalFactor = (state) => (has(state, 'robot') ? 1 - power(state, 'robot') : 1);

/** Средний множитель от критов. */
export const critAverage = (state, id) => (id === 'goose' ? 1 + power(state, 'goose') * (A.goose.power - 1) : 1);

/** Бросает крит на каждый из count кликов. hits — сколько обычных ударов это заменяет. */
export function rollCrits(state, id, count, rng) {
  if (id !== 'goose') return { hits: count, crit: false };
  let hits = 0;
  for (let i = 0; i < count; i += 1) hits += rng() < power(state, 'goose') ? A.goose.power : 1;
  return { hits, crit: hits > count };
}

/** Запасы Хомяка { every, seconds } или null. */
export const stashOf = (state, id) => (id === 'hamster' && has(state, 'hamster') ? { every: A.hamster.every, seconds: power(state, 'hamster') } : null);

export const isNight = (hour) => hour >= A.owl.from || hour < A.owl.to;

export const offlineRate = (state) => (
  OFFLINE.rate + (has(state, 'rock') ? power(state, 'rock') : 0) + (has(state, 'bear') ? power(state, 'bear') : 0)
);

// ---------- Клик игрока ----------

export const playerClickBoost = (state) => (has(state, 'frog') ? 1 + power(state, 'frog') : 1);

/** Множитель клика с порядковым номером number. */
export const bigClickPower = (state, number) => (
  has(state, 'octopus') && number % A.octopus.every === 0 ? power(state, 'octopus') : 1
);

// ---------- Гача, поручения, переплавка ----------

export const capsulePriceFactor = (state) => (has(state, 'cat') ? 1 - power(state, 'cat') : 1);
export const luckBonus = (state) => (has(state, 'goldfish') ? power(state, 'goldfish') : 0);
export const upgradePriceFactor = (state) => (has(state, 'raccoon') ? 1 - power(state, 'raccoon') : 1);
export const bonusCapsule = (state) => (has(state, 'otter') ? power(state, 'otter') : 0);
export const fusionBonus = (state) => (has(state, 'fox') ? power(state, 'fox') : 0);
export const rebirthTokens = (state) => (has(state, 'phoenix') ? power(state, 'phoenix') : 0);
export const orderFactor = (state) => (has(state, 'hedgehog') ? 1 - power(state, 'hedgehog') : 1);
export const ingotFactor = (state) => (has(state, 'dragon') ? 1 + power(state, 'dragon') : 1);

// ---------- Описания ----------

const pct = formatPercent;
const plus = (v) => `+${v}`;
const whole = (v) => String(v);
const ranks = (list) => `${list.slice(0, -1).join(', ')} и ${list.at(-1)}`;
const away = (v) => pct(OFFLINE.rate + v);

/** Название, как показать число способности и описание. n — это число, state нужен, если упомянут кто-то ещё. */
const TEXTS = {
  sock: ['Больше не один', pct, (n) => `Вся команда зарабатывает на ${n} больше за каждого персонажа в ней.`],
  rock: ['Лежачий камень', away, (n) => `Пока тебя нет, команда приносит ${n} дохода вместо ${pct(OFFLINE.rate)}.`],
  mushroom: ['Грибница', pct, (n) => `Персонажи рангов ${ranks(A.mushroom.ranks)} зарабатывают на ${n} больше.`],
  frog: ['Липкий язык', pct, (n) => `Твой клик на ${n} сильнее.`],
  hamster: ['Запасы за щекой', (v) => `${v} ${plural(v, 'секунду', 'секунды', 'секунд')}`, (n) => `Каждые ${A.hamster.every} секунд высыпает доход всей команды за ${n}.`],
  owl: ['Ночная смена', pct, (n) => `С ${A.owl.from}:00 до ${A.owl.to}:00 вся команда зарабатывает на ${n} больше, пока игра открыта.`],
  hedgehog: ['Срочная доставка', pct, (n) => `Новые поручения на ${n} короче.`],
  cat: ['Налоговый вычет', pct, (n) => `Капсулы дешевле на ${n}.`],
  goose: ['Щипок', pct, (n) => `С шансом ${n} бьёт в ${A.goose.power} раз сильнее.`],
  penguin: ['Светский приём', pct, (n) => `Персонажи рангов ${ranks(A.penguin.ranks)} зарабатывают на ${n} больше.`],
  octopus: ['Восемь щупалец', (v) => `в ${v} раз`, (n) => `Каждый ${A.octopus.every}-й твой клик ${n} сильнее.`],
  robot: ['Разгон', pct, (n) => `Вся команда кликает чаще: паузы короче на ${n}.`],
  dragon: ['Сокровищница', pct, (n) => `Переплавка даёт на ${n} больше слитков. Дракон должен быть в команде.`],
  goldfish: ['Три желания', plus, (n) => `${n} к удаче: редкие персонажи выпадают чаще.`],
  raccoon: ['Вторсырьё', pct, (n) => `Улучшения гачи за жетоны дешевле на ${n}.`],
  otter: ['Карман под лапой', pct, (n) => `+${n} к шансу бесплатной капсулы.`],
  fox: ['Теневой клон', pct, (n) => `С шансом ${n} дубль приносит вдвое больше жетонов.`],
  whale: ['Притяжение', pct, (n) => `Вся команда зарабатывает на ${n} больше.`],
  bear: ['Зимняя спячка', away, (n, state) => `Пока тебя нет, команда приносит ${n} дохода вместо ${pct(OFFLINE.rate)}. Вместе с Камнем ${away(power(state, 'bear') + power(state, 'rock'))}.`],
  phoenix: ['Из пепла', whole, (n) => `После каждой переплавки приносит ${n} ${plural(Number(n), 'жетон', 'жетона', 'жетонов')}.`],
  turtle: ['Выслуга лет', pct, (n) => `Зарабатывает на ${n} больше за каждый день, в который ты заходил в игру.`],
};

/** Главное число способности словами. extra = 1 — каким оно станет после улучшения. */
export function abilityNumber(state, id, extra = 0) {
  return TEXTS[id][1](power({ skills: { [id]: skillLevel(state, id) + extra } }, id));
}

/** { name, text }. Без state — способность без улучшений. */
export const abilityText = (id, state) => ({
  name: TEXTS[id][0], text: TEXTS[id][2](abilityNumber(state, id), state),
});
