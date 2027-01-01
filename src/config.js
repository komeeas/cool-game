// Весь баланс игры лежит здесь. После правок запусти `npm run simulate`,
// чтобы увидеть, как изменился темп прохождения.

/** Ранги от слабого к сильному. weight — базовый вес выпадения. SS выпадает только с баннера. */
export const RANKS = [
  { id: 'F', weight: 45 },
  { id: 'E', weight: 28 },
  { id: 'D', weight: 15 },
  { id: 'C', weight: 8 },
  { id: 'B', weight: 3 },
  { id: 'A', weight: 0.9 },
  { id: 'S', weight: 0.1 },
  { id: 'SS', weight: 0.03 },
];

/** Особый ранг: в капсулах не выпадает, персонаж приходит за дни в игре. */
export const SPECIAL_RANK = 'EX';

/** Гарант выдаёт персонажа этого ранга или выше. */
export const PITY_RANK = 'A';

/**
 * power — монет за один клик на 1 уровне, interval — секунд между кликами.
 * Картинка: assets/pins/<id>.webp, 512×512, прозрачный фон.
 */
export const CHARACTERS = [
  { id: 'sock', rank: 'F', name: 'Носок', power: 1, interval: 2, note: 'Пару так и не нашёл. Зато нашёл работу.' },
  { id: 'rock', rank: 'F', name: 'Камень', power: 3, interval: 5, note: 'Кликает редко. Лежит уверенно.' },
  { id: 'mushroom', rank: 'E', name: 'Мухомор', power: 2, interval: 1.4, note: 'Не ешь его. Он на смене.' },
  { id: 'frog', rank: 'E', name: 'Лягушка', power: 6, interval: 3.5, note: 'Бьёт по монете языком. Монета против.' },
  { id: 'hamster', rank: 'D', name: 'Хомяк', power: 5, interval: 1, note: 'Половину заработка держит за щекой.' },
  { id: 'owl', rank: 'D', name: 'Сова', power: 20, interval: 3.5, note: 'Берёт только ночные смены.' },
  { id: 'hedgehog', rank: 'C', name: 'Ёж-курьер', power: 16, interval: 0.8, note: 'Доставит клик за тридцать минут или быстрее.' },
  { id: 'cat', rank: 'C', name: 'Кот-бухгалтер', power: 60, interval: 2.5, note: 'Знает, куда делись твои монеты.' },
  { id: 'raccoon', rank: 'C', name: 'Енот-старьёвщик', power: 36, interval: 1.6, note: 'В рюкзаке есть всё. Половина даже работает.' },
  { id: 'goose', rank: 'B', name: 'Гусь', power: 70, interval: 0.8, note: 'Договориться с ним нельзя.' },
  { id: 'penguin', rank: 'B', name: 'Лорд Пингвин', power: 260, interval: 2.5, note: 'Кликает тростью, чтобы не снимать перчатки.' },
  { id: 'otter', rank: 'B', name: 'Выдра', power: 110, interval: 1.2, note: 'Ракушку не отдаст. Монету принесёт.' },
  { id: 'octopus', rank: 'A', name: 'Осьминог', power: 200, interval: 0.5, note: 'Восемь щупалец — восемь кликов за раз.' },
  { id: 'robot', rank: 'A', name: 'Кликер-3000', power: 1000, interval: 2, note: 'Собран ради одной кнопки.' },
  { id: 'fox', rank: 'A', name: 'Лис-ниндзя', power: 360, interval: 0.8, note: 'Клик слышно уже после того, как он ушёл.' },
  { id: 'dragon', rank: 'S', name: 'Дракон-казначей', power: 6000, interval: 2.5, note: 'Монету обнял и больше не отдаст.' },
  { id: 'goldfish', rank: 'S', name: 'Золотая Рыбка', power: 3000, interval: 1, note: 'Все три желания уже потратила на тебя.' },
  { id: 'whale', rank: 'SS', name: 'Космокит', power: 24000, interval: 3, note: 'Проплывал мимо планеты и увидел монету.' },
  { id: 'bear', rank: 'SS', name: 'Северный Медведь', power: 45000, interval: 5, note: 'Правит зимой. В основном лёжа.' },
  { id: 'phoenix', rank: 'SS', name: 'Феникс', power: 8500, interval: 1, note: 'Сгорает на работе. Каждый раз возвращается.' },
  { id: 'turtle', rank: SPECIAL_RANK, name: 'Вечная Черепаха', power: 5000, interval: 5, note: 'Никуда не спешит. Помнит каждый твой день.' },
];

/**
 * Числа способностей. Способность работает, пока персонаж в команде, и не зависит от уровня.
 * Это начальные числа, фрагменты поднимают их по SKILL_UP.
 * Правила и описания — в src/abilities.js, описания подставляют эти же числа.
 */
export const ABILITIES = {
  sock: { perMember: 0.01 }, // доход команды за каждого персонажа
  rock: { offline: 0.1 }, // прибавка к доле офлайн-дохода
  mushroom: { ranks: ['F', 'E', 'D'], boost: 0.5 },
  frog: { click: 0.2 },
  hamster: { every: 30, seconds: 3 }, // раз в every секунд отдаёт доход команды за seconds секунд
  owl: { from: 21, to: 6, boost: 0.25 }, // часы по времени игрока
  hedgehog: { shorter: 0.2 },
  cat: { discount: 0.08 },
  goose: { chance: 0.1, power: 10 },
  penguin: { ranks: ['B', 'A', 'S', 'SS'], boost: 0.15 },
  octopus: { every: 8, power: 8 },
  robot: { faster: 0.1 },
  dragon: { ingots: 0.2 },
  goldfish: { luck: 3 },
  raccoon: { discount: 0.1 }, // скидка на улучшения
  otter: { bonus: 0.03 }, // к шансу бесплатной капсулы
  fox: { fusion: 0.05 }, // к шансу двойного дубля
  whale: { boost: 0.3 },
  bear: { offline: 0.4 }, // прибавка к доле офлайн-дохода
  phoenix: { tokens: 15 }, // жетонов после каждой переплавки
  turtle: { perDay: 0.1 }, // к своему доходу за каждый сыгранный день
};

/**
 * Улучшение способностей за фрагменты, только у персонажей навсегда. SKILL_PRICES — цена каждой ступени,
 * SKILL_UP — на сколько одна ступень меняет число способности.
 */
export const SKILL_PRICES = [5, 10, 20, 35, 50];
export const SKILL_UP = {
  sock: { perMember: 0.002 },
  rock: { offline: 0.02 },
  mushroom: { boost: 0.2 },
  frog: { click: 0.1 },
  hamster: { seconds: 1 },
  owl: { boost: 0.05 },
  hedgehog: { shorter: 0.04 },
  cat: { discount: 0.02 },
  goose: { chance: 0.02 },
  penguin: { boost: 0.04 },
  octopus: { power: 2 },
  robot: { faster: 0.02 },
  dragon: { ingots: 0.06 },
  goldfish: { luck: 1 },
  raccoon: { discount: 0.03 },
  otter: { bonus: 0.01 },
  fox: { fusion: 0.02 },
  whale: { boost: 0.06 },
  bear: { offline: 0.04 },
  phoenix: { tokens: 3 },
  turtle: { perDay: 0.02 },
};

/**
 * Прокачка персонажа монетами. Каждый уровень даёт +power к силе (умножается), а следующий уровень
 * стоит в growth раз дороже. Цена и прибавка одинаковые у всех рангов — ранг задаёт только базу.
 */
export const LEVEL = { max: 1000, base: 500, growth: 1.02, power: 1.015 };

/** Персонажи выпадают навсегда, а дубль превращается в жетоны. Чем выше ранг, тем больше жетонов. */
export const DUPE_TOKENS = { F: 1, E: 1, D: 2, C: 2, B: 3, A: 5, S: 8, SS: 12, [SPECIAL_RANK]: 6 };

export const PULL_PRICE = { base: 25, scale: 10, exponent: 3 };

/**
 * Номер баланса записывается в сохранение и в код переноса. После переделки гачи старые балансы
 * не поддерживаются: см. SAVE_VERSION в src/game.js и очистку ключей в src/storage.js.
 */
export const ECONOMY = 3;

/**
 * Временный баннер. Баннеры из BANNERS сменяются по кругу каждые days дней, считая от start.
 * price — во сколько раз капсула дороже обычной (в монетах и в жетонах), pity — за сколько капсул
 * баннера точно выпадет SS, share — доля персонажа из featured внутри своего ранга.
 */
export const BANNER = { start: Date.UTC(2026, 11, 21), days: 7, price: 2, pity: 200, share: 0.6 };
/** ss — единственный SS этого баннера, featured — персонажи с повышенным шансом, не больше одного на ранг. */
export const BANNERS = [
  { id: 'space', name: 'Космическая смена', ss: 'whale', featured: ['robot', 'otter', 'raccoon'] },
  { id: 'winter', name: 'Зимняя смена', ss: 'bear', featured: ['fox', 'penguin', 'cat'] },
  { id: 'fire', name: 'Огненная смена', ss: 'phoenix', featured: ['dragon', 'goose', 'hedgehog'] },
];

/**
 * Случайные события. every — границы паузы между ними в секундах, first — пауза перед самым первым.
 * weight — вес выпадения, flight — секунд на сцене, lasts — сколько действует усиление,
 * taps — сколько раз нужно нажать. Картинка: assets/events/<id>.webp, 384×384.
 */
export const EVENTS = {
  first: 45,
  every: [75, 150],
  kinds: [
    { id: 'gold', weight: 35, flight: 9, lasts: 15, income: 3 }, // множитель дохода
    { id: 'purse', weight: 30, flight: 9, seconds: 30, min: 15 }, // доход команды за seconds, не меньше min
    { id: 'energy', weight: 20, flight: 9, lasts: 10, click: 7 }, // множитель клика игрока
    { id: 'thief', weight: 15, flight: 12, taps: 6, tokens: 1 },
  ],
};

/** Награды за вход по дням, список идёт по кругу. Персонаж приходит один раз, дальше вместо него жетоны again. */
export const DAILY = {
  rewards: [{ tokens: 2 }, { tokens: 2 }, { tokens: 3 }, { tokens: 3 }, { tokens: 4 }, { tokens: 5 }, { character: 'turtle', again: 10 }],
};

/**
 * Обучение: часть игры открывается, когда счётчик stat за всё время дошёл до from. Подсказки к
 * ним лежат в src/ui/guide.js. forever — сколько персонажей уже в команде. strict — открыть
 * можно только так: ни прочитанная подсказка, ни старое сохранение не помогут.
 */
export const GUIDE = [
  { id: 'team', stat: 'capsules', from: 1 },
  { id: 'upgrades', stat: 'capsules', from: 3 },
  { id: 'quests', stat: 'capsules', from: 5 },
  { id: 'daily', stat: 'capsules', from: 8 },
  { id: 'banner', stat: 'capsules', from: 12 },
  { id: 'looks', stat: 'capsules', from: 20 },
  { id: 'boss', stat: 'capsules', from: 25 },
  { id: 'sigils', stat: 'sigils', from: 1 },
  { id: 'level', stat: 'earned', from: 1e5 },
  { id: 'forge', stat: 'earned', from: 1e6 },
  { id: 'trips', stat: 'forever', from: 3, strict: true },
];

/**
 * Боевой отряд: до пяти персонажей, которых игрок выбирает сам. Бой с боссом идёт в отдельной арене:
 * отряд бьёт сам, игрок добавляет удары рукой, а время боя ограничено.
 * Урон персонажа растёт с рангом и с уровнем его способности (фрагменты).
 */
export const SQUAD = {
  size: 5,
  ranks: { F: 1, E: 2, D: 4, C: 8, B: 14, A: 24, S: 40, SS: 60, [SPECIAL_RANK]: 30 },
  skill: 0.15, // к урону за каждую ступень способности
};

/**
 * Боссы. Идут от слабого к сильному: здоровье, время боя и время возрождения растут.
 * tokens, fragments и sigils — награда за победу (sigils — новая валюта, падает только с боссов),
 * crowns — сколько корон даёт победа, каждая корона навсегда прибавляет crownIncome к доходу.
 */
export const BOSS = {
  crownIncome: 0.005,
  crownCap: 100,
  attackMs: 900, // раз в столько миллисекунд отряд бьёт сам
  tapMs: 220, // чаще этого рукой не ударить
  failRest: 0.25, // недобитый босс отдыхает эту долю обычного времени
};
export const BOSSES = [
  {
    id: 'king', name: 'Король Монет', title: 'Лёгкий',
    note: 'Считает себя главным. Корона тяжёлая, голова нет.',
    hp: 3000, seconds: 45, cooldown: 600, tokens: 1, fragments: 2, sigils: 1,
  },
  {
    id: 'piggy', name: 'Мадам Копилка', title: 'Средний',
    note: 'Копит всё, что плохо лежит. И всё, что хорошо лежит.',
    hp: 22000, seconds: 60, cooldown: 1800, tokens: 2, fragments: 4, sigils: 2,
  },
  {
    id: 'dragon', name: 'Дракон-Скупердяй', title: 'Тяжёлый',
    note: 'Один раз отдал монету. С тех пор об этом жалеет.',
    hp: 110000, seconds: 75, cooldown: 3600, tokens: 3, fragments: 6, sigils: 4,
  },
];

/**
 * Улучшения за печати: боевой потенциал всей команды. Работают только в боях с боссами.
 * step — прибавка за ступень, у rest — сколько времени возрождения снимает ступень.
 */
export const SIGIL_UPGRADES = [
  { id: 'power', name: 'Сила отряда', max: 10, cost: 3, growth: 1.25, step: 0.06 },
  { id: 'speed', name: 'Темп атаки', max: 8, cost: 4, growth: 1.25, step: 0.05 },
  { id: 'time', name: 'Время боя', max: 6, cost: 6, growth: 1.3, step: 3 },
  { id: 'trophy', name: 'Добыча', max: 6, cost: 8, growth: 1.3, step: 1 }, // +1 печать за победу
  { id: 'rest', name: 'Передышка', max: 6, cost: 5, growth: 1.3, step: 0.07 },
];

/** Куда писать игрокам, показывается в окне «Об игре». */
export const SUPPORT = { text: 'группа ВКонтакте', url: 'https://vk.ru/club244489161' };

/** Реклама за награду, только в версии для ВКонтакте: множитель дохода, на сколько секунд и сколько раз в день. */
export const AD = { income: 2, seconds: 600, perDay: 5 };

/** Облики: другой вид персонажа за жетоны, на доход не влияют. Картинка: assets/looks/<id>.webp, 512×512. */
export const LOOKS = [
  { id: 'sock-gift', character: 'sock', name: 'Подарочный', price: 15 },
  { id: 'rock-disco', character: 'rock', name: 'Диско-шар', price: 15 },
  { id: 'frog-princess', character: 'frog', name: 'Царевна', price: 20 },
  { id: 'hamster-space', character: 'hamster', name: 'Космонавт', price: 25 },
  { id: 'cat-newyear', character: 'cat', name: 'Новогодний', price: 30 },
  { id: 'goose-pirate', character: 'goose', name: 'Пират', price: 40 },
  { id: 'octopus-dj', character: 'octopus', name: 'Диджей', price: 60 },
  { id: 'dragon-ice', character: 'dragon', name: 'Ледяной', price: 90 },
];

/**
 * Походы, только для персонажей навсегда. tokens, fragments и chance (шанс находки) — от самого слабого отряда до полной силы, suited — чей это
 * родной маршрут, extra — жетоны вместо находки, когда собраны все. Картинка: assets/finds/<id>.webp, 512×512.
 */
export const TRIPS = [
  {
    id: 'forest', name: 'Грибной лес', hours: 1, tokens: [1, 4], fragments: [2, 4], chance: [0.1, 0.4], extra: 1,
    suited: ['mushroom', 'frog', 'owl', 'hedgehog', 'raccoon', 'fox', 'bear'],
    finds: [
      { id: 'acorn', name: 'Золотой жёлудь', note: 'Дуб отдал его сам. Сказал, что не жадный.' },
      { id: 'fireflies', name: 'Банка светлячков', note: 'Светит, пока им весело. Им пока весело.' },
      { id: 'pie', name: 'Черничный пирог', note: 'Стоял на пеньке. Один кусок съели по дороге, не признаются кто.' },
    ],
  },
  {
    id: 'sea', name: 'Тёплое море', hours: 4, tokens: [4, 12], fragments: [5, 12], chance: [0.25, 0.7], extra: 4,
    suited: ['goose', 'penguin', 'otter', 'octopus', 'goldfish', 'whale', 'turtle'],
    finds: [
      { id: 'bottle', name: 'Письмо в бутылке', note: 'Внутри написано: «Верните бутылку».' },
      { id: 'compass', name: 'Капитанский компас', note: 'Показывает не на север, а на ближайшую монету.' },
      { id: 'helmet', name: 'Водолазный шлем', note: 'Осьминог уверяет, что это его дача.' },
    ],
  },
  {
    id: 'mine', name: 'Старая шахта', hours: 8, tokens: [8, 20], fragments: [10, 22], chance: [0.4, 1], extra: 8,
    suited: ['sock', 'rock', 'hamster', 'cat', 'robot', 'dragon', 'phoenix'],
    finds: [
      { id: 'crystal', name: 'Поющий кристалл', note: 'Знает одну ноту, зато держит её хорошо.' },
      { id: 'hardhat', name: 'Каска с фонарём', note: 'Велика всем, кроме Дракона. Ему мала.' },
      { id: 'minecart', name: 'Вагонетка золота', note: 'Катили в горку всем отрядом. Кот считал сдачу.' },
    ],
  },
];
export const PARTY_SIZE = 3;
/** Сила отряда: очки за ранг, на родном маршруте в suited раз больше. С full очков добыча наибольшая. */

/** Комбо ручных кликов: серия без пауз длиннее windowMs растит множитель клика до ×3 на сотом ударе. */
export const COMBO = { windowMs: 1600, max: 100, start: 10, per: 0.0035 };

export const TRIP_POWER = { ranks: { F: 1, E: 2, D: 3, C: 4, B: 6, A: 8, S: 10, SS: 12, [SPECIAL_RANK]: 10 }, suited: 2, full: 36 };
/** Каждая находка навсегда даёт столько к доходу. Прибавки складываются. */
export const FIND_INCOME = 0.03;

/** Клик игрока: 1 монета + доля от дохода команды в секунду. */
export const CLICK_TEAM_SHARE = 0.1;

export const OFFLINE = { maxSeconds: 8 * 3600, rate: 0.5, minSeconds: 60 };

/**
 * Улучшения гачи: покупаются за жетоны и остаются навсегда. cost — цена первой ступени в жетонах,
 * growth — во сколько раз дорожает каждая следующая, step — что даёт ступень.
 */
export const UPGRADES = [
  { id: 'luck', name: 'Удача', max: 20, cost: 2, growth: 1.4, step: 1.035 },
  { id: 'discount', name: 'Скидка', max: 15, cost: 3, growth: 1.45, step: 0.03 },
  { id: 'pity', name: 'Гарант', max: 10, cost: 5, growth: 1.6, step: 4, base: 60 },
  { id: 'bonus', name: 'Лишняя капсула', max: 10, cost: 4, growth: 1.55, step: 0.03 },
  { id: 'fusion', name: 'Двойные жетоны', max: 10, cost: 4, growth: 1.55, step: 0.05 },
];

/** Поручения: ACTIVE штук одновременно, после награды на их место приходят новые. */
export const ACTIVE_ORDERS = 3;
export const ORDERS = [
  { id: 'clicks', target: 400, reward: 1 },
  { id: 'capsules', target: 15, reward: 1 },
  { id: 'earned', seconds: 480, min: 500, reward: 1 }, // цель зависит от дохода команды
  { id: 'dupes', target: 12, reward: 1 },
  { id: 'rare', target: 4, reward: 2 },
  { id: 'upgrades', target: 3, reward: 1 },
];
/** Поручение rare засчитывает персонажей этого ранга и выше. */
export const RARE_RANK = 'C';

/** Достижения: ступени [цель, награда в жетонах]. Не сбрасываются при переплавке. */
export const ACHIEVEMENTS = [
  { id: 'capsules', tiers: [[25, 1], [100, 2], [300, 3], [1000, 5], [3000, 10]] },
  { id: 'found', tiers: [[7, 1], [10, 1], [12, 2], [14, 5], [17, 5], [20, 10], [21, 10]] },
  { id: 'ranks', tiers: RANKS.map((r, i) => [CHARACTERS.filter((c) => c.rank === r.id).length, Math.max(1, i - 1)]) },
  { id: 'level', tiers: [[10, 1], [50, 2], [100, 3], [250, 5], [500, 10], [1000, 20]] },
  { id: 'goose', tiers: [[10, 1], [50, 3], [200, 5]] },
  { id: 'income', tiers: [[100, 1], [1e3, 1], [1e4, 2], [1e5, 3], [1e6, 5], [1e7, 10]] },
  { id: 'clicks', tiers: [[500, 1], [2e3, 2], [1e4, 4], [5e4, 8]] },
  { id: 'upgrades', tiers: [[10, 1], [30, 2], [80, 3], [200, 5]] },
  { id: 'events', tiers: [[5, 1], [25, 2], [100, 4], [300, 8]] },
  { id: 'trips', tiers: [[1, 1], [5, 2], [20, 4], [60, 8]] },
  { id: 'bosses', tiers: [[1, 1], [5, 2], [15, 3], [40, 5], [100, 8]] },
  { id: 'combo', tiers: [[25, 1], [50, 2], [100, 4]] },
  { id: 'remelts', tiers: [[1, 3], [3, 4], [5, 5], [10, 10]] },
];
/** Каждая полученная ступень навсегда даёт столько к доходу. Прибавки складываются. */
export const ACHIEVEMENT_INCOME = 0.01;

/**
 * Переплавка (престиж). Открывается, когда за заход заработано unlock монет, и сразу даёт
 * firstReward слитков, дальше firstReward * (заработано / unlock) ^ exponent.
 * Персонажи, их уровни и улучшения гачи остаются, поэтому каждый следующий заход требует больше
 * монет: порог растёт в step раз после каждой переплавки.
 * Каждый слиток навсегда даёт +incomePerIngot к доходу, каждая переплавка — +1 к удаче.
 */
export const PRESTIGE = { unlock: 30e6, step: 3, firstReward: 3, exponent: 1 / 3, incomePerIngot: 0.1, maxLuck: 10 };
