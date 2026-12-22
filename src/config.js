// Весь баланс игры лежит здесь. После правок запусти `npm run simulate`,
// чтобы увидеть, как изменился темп прохождения.

/** Ранги от слабого к сильному. weight — базовый вес выпадения. */
export const RANKS = [
  { id: 'F', weight: 45 },
  { id: 'E', weight: 28 },
  { id: 'D', weight: 15 },
  { id: 'C', weight: 8 },
  { id: 'B', weight: 3 },
  { id: 'A', weight: 0.9 },
  { id: 'S', weight: 0.1 },
];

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
  { id: 'goose', rank: 'B', name: 'Гусь', power: 70, interval: 0.8, note: 'Договориться с ним нельзя.' },
  { id: 'penguin', rank: 'B', name: 'Лорд Пингвин', power: 260, interval: 2.5, note: 'Кликает тростью, чтобы не снимать перчатки.' },
  { id: 'octopus', rank: 'A', name: 'Осьминог', power: 200, interval: 0.5, note: 'Восемь щупалец — восемь кликов за раз.' },
  { id: 'robot', rank: 'A', name: 'Кликер-3000', power: 1000, interval: 2, note: 'Собран ради одной кнопки.' },
  { id: 'dragon', rank: 'S', name: 'Дракон-казначей', power: 6000, interval: 2.5, note: 'Монету обнял и больше не отдаст.' },
  { id: 'goldfish', rank: 'S', name: 'Золотая Рыбка', power: 3000, interval: 1, note: 'Все три желания уже потратила на тебя.' },
];

/** Дубликат поднимает уровень. На этих уровнях доход дополнительно удваивается. */
export const LEVEL_MILESTONES = [5, 10, 25, 50, 100, 200];

export const PULL_PRICE = { base: 20, scale: 6, exponent: 3 };

/** Клик игрока: 1 монета + доля от дохода команды в секунду. */
export const CLICK_TEAM_SHARE = 0.1;

export const OFFLINE = { maxSeconds: 8 * 3600, rate: 0.5, minSeconds: 60 };

/** Все улучшения относятся к гаче. */
export const UPGRADES = [
  { id: 'luck', name: 'Удача', max: 20, cost: 300, growth: 2.2, step: 1.035 },
  { id: 'discount', name: 'Скидка', max: 15, cost: 500, growth: 2.3, step: 0.03 },
  { id: 'pity', name: 'Гарант', max: 10, cost: 1500, growth: 3, step: 4, base: 60 },
  { id: 'bonus', name: 'Лишняя капсула', max: 10, cost: 1000, growth: 3, step: 0.03 },
  { id: 'fusion', name: 'Двойной дубль', max: 10, cost: 2500, growth: 3, step: 0.05 },
];
