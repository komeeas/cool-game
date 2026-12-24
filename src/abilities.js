// Способности персонажей: что они меняют в правилах и как описаны. Числа — в config.js.
import { ABILITIES, CHARACTERS, OFFLINE } from './config.js';
import { formatPercent, plural } from './format.js';
import { activeTeam, isAway } from './trips.js';

const rankOf = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.rank]));
const has = (state, id) => state.team[id] > 0 && !isAway(state, id);
const A = ABILITIES;

// ---------- Доход команды ----------

/** Прибавка Черепахи за сыгранные дни. */
export const daysBonus = (state) => A.turtle.perDay * state.days;

/** Во сколько раз сильнее бьёт персонаж id благодаря команде. */
export function hitBoost(state, id) {
  let boost = 1;
  if (has(state, 'sock')) boost *= 1 + A.sock.perMember * activeTeam(state).length;
  if (has(state, 'mushroom') && A.mushroom.ranks.includes(rankOf[id])) boost *= 1 + A.mushroom.boost;
  if (has(state, 'penguin') && A.penguin.ranks.includes(rankOf[id])) boost *= 1 + A.penguin.boost;
  if (has(state, 'owl') && state.night) boost *= 1 + A.owl.boost;
  if (id === 'turtle') boost *= 1 + daysBonus(state);
  if (has(state, 'whale')) boost *= 1 + A.whale.boost;
  return boost;
}

export const intervalFactor = (state) => (has(state, 'robot') ? 1 - A.robot.faster : 1);

/** Средний множитель от критов. */
export const critAverage = (id) => (id === 'goose' ? 1 + A.goose.chance * (A.goose.power - 1) : 1);

/** Бросает крит на каждый из count кликов. hits — сколько обычных ударов это заменяет. */
export function rollCrits(id, count, rng) {
  if (id !== 'goose') return { hits: count, crit: false };
  let hits = 0;
  for (let i = 0; i < count; i += 1) hits += rng() < A.goose.chance ? A.goose.power : 1;
  return { hits, crit: hits > count };
}

/** Запасы Хомяка { every, seconds } или null. */
export const stashOf = (state, id) => (id === 'hamster' && has(state, 'hamster') ? A.hamster : null);

export const isNight = (hour) => hour >= A.owl.from || hour < A.owl.to;

export const offlineRate = (state) => (
  OFFLINE.rate + (has(state, 'rock') ? A.rock.offline : 0) + (has(state, 'bear') ? A.bear.offline : 0)
);

// ---------- Клик игрока ----------

export const playerClickBoost = (state) => (has(state, 'frog') ? 1 + A.frog.click : 1);

/** Множитель клика с порядковым номером number. */
export const bigClickPower = (state, number) => (
  has(state, 'octopus') && number % A.octopus.every === 0 ? A.octopus.power : 1
);

// ---------- Гача, поручения, переплавка ----------

export const capsulePriceFactor = (state) => (has(state, 'cat') ? 1 - A.cat.discount : 1);
export const luckBonus = (state) => (has(state, 'goldfish') ? A.goldfish.luck : 0);
export const upgradePriceFactor = (state) => (has(state, 'raccoon') ? 1 - A.raccoon.discount : 1);
export const bonusCapsule = (state) => (has(state, 'otter') ? A.otter.bonus : 0);
export const fusionBonus = (state) => (has(state, 'fox') ? A.fox.fusion : 0);
export const rebirthTokens = (state) => (has(state, 'phoenix') ? A.phoenix.tokens : 0);
export const orderFactor = (state) => (has(state, 'hedgehog') ? 1 - A.hedgehog.shorter : 1);
export const ingotFactor = (state) => (has(state, 'dragon') ? 1 + A.dragon.ingots : 1);

// ---------- Описания ----------

const pct = formatPercent;
const ranks = (list) => `${list.slice(0, -1).join(', ')} и ${list.at(-1)}`;

export const ABILITY_TEXT = {
  sock: ['Больше не один', `Вся команда зарабатывает на ${pct(A.sock.perMember)} больше за каждого персонажа в ней.`],
  rock: ['Лежачий камень', `Пока тебя нет, команда приносит ${pct(OFFLINE.rate + A.rock.offline)} дохода вместо ${pct(OFFLINE.rate)}.`],
  mushroom: ['Грибница', `Персонажи рангов ${ranks(A.mushroom.ranks)} зарабатывают на ${pct(A.mushroom.boost)} больше.`],
  frog: ['Липкий язык', `Твой клик на ${pct(A.frog.click)} сильнее.`],
  hamster: ['Запасы за щекой', `Каждые ${A.hamster.every} секунд высыпает доход всей команды за ${A.hamster.seconds} ${plural(A.hamster.seconds, 'секунду', 'секунды', 'секунд')}.`],
  owl: ['Ночная смена', `С ${A.owl.from}:00 до ${A.owl.to}:00 вся команда зарабатывает на ${pct(A.owl.boost)} больше, пока игра открыта.`],
  hedgehog: ['Срочная доставка', `Новые поручения на ${pct(A.hedgehog.shorter)} короче.`],
  cat: ['Налоговый вычет', `Капсулы дешевле на ${pct(A.cat.discount)}.`],
  goose: ['Щипок', `С шансом ${pct(A.goose.chance)} бьёт в ${A.goose.power} раз сильнее.`],
  penguin: ['Светский приём', `Персонажи рангов ${ranks(A.penguin.ranks)} зарабатывают на ${pct(A.penguin.boost)} больше.`],
  octopus: ['Восемь щупалец', `Каждый ${A.octopus.every}-й твой клик в ${A.octopus.power} раз сильнее.`],
  robot: ['Разгон', `Вся команда кликает чаще: паузы короче на ${pct(A.robot.faster)}.`],
  dragon: ['Сокровищница', `Переплавка даёт на ${pct(A.dragon.ingots)} больше слитков. Дракон должен быть в команде.`],
  goldfish: ['Три желания', `+${A.goldfish.luck} к удаче: редкие персонажи выпадают чаще.`],
  raccoon: ['Вторсырьё', `Улучшения гачи дешевле на ${pct(A.raccoon.discount)}.`],
  otter: ['Карман под лапой', `+${pct(A.otter.bonus)} к шансу бесплатной капсулы.`],
  fox: ['Теневой клон', `+${pct(A.fox.fusion)} к шансу получить за дубль сразу 2 уровня.`],
  whale: ['Притяжение', `Вся команда зарабатывает на ${pct(A.whale.boost)} больше.`],
  bear: ['Зимняя спячка', `Пока тебя нет, команда приносит ${pct(OFFLINE.rate + A.bear.offline)} дохода вместо ${pct(OFFLINE.rate)}. Вместе с Камнем ${pct(OFFLINE.rate + A.bear.offline + A.rock.offline)}.`],
  phoenix: ['Из пепла', `После каждой переплавки приносит ${A.phoenix.tokens} ${plural(A.phoenix.tokens, 'жетон', 'жетона', 'жетонов')}.`],
  turtle: ['Выслуга лет', `Зарабатывает на ${pct(A.turtle.perDay)} больше за каждый день, в который ты заходил в игру.`],
};
