// Стражи монеты: боссы, которых бьёт доход команды и клики игрока.
import { BOSS, BOSSES } from './config.js';

/** Кто сейчас страж: боссы идут по кругу по номеру уровня. */
export const bossOf = (level) => BOSSES[(level - 1) % BOSSES.length];

/** Сколько у стражу здоровья на этом уровне. */
export const bossMaxHp = (level) => Math.round(BOSS.baseHp * BOSS.growth ** (level - 1));

/** Награда за победу над стражем этого уровня: жетоны и фрагменты, с потолком на высоких уровнях. */
// Токены — сильная валюта (бесплатные капсулы): ими страж платит только за каждого пятого поверженного.
export const bossReward = (level) => ({
  tokens: level % 5 === 0 ? Math.min(BOSS.tokenCap, 1 + Math.floor(level / 50)) : 0,
  fragments: Math.min(BOSS.fragmentCap, 1 + Math.floor((level - 1) / 10)),
});

/** Постоянная прибавка к доходу от побед: crownIncome за каждую, но не больше crownCap. */
export const bossMultiplier = (state) => 1 + Math.min(BOSS.crownCap, state.bossKills) * BOSS.crownIncome;

/** Самый первый страж для нового сохранения. */
export function freshBoss() {
  return { level: 1, hp: bossMaxHp(1) };
}

/** Восстанавливает стража из сохранения; битые поля заменяет начальными. */
export function restoreBoss(state, raw) {
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  const level = Math.max(1, Math.floor(num(raw.boss?.level)) || 1);
  const maxHp = bossMaxHp(level);
  const hp = num(raw.boss?.hp);
  state.boss = { level, hp: hp > 0 && hp <= maxHp ? hp : maxHp };
  state.bossKills = Math.floor(num(raw.bossKills));
}

/**
 * Наносит урон стражу. Вернувшиеся награды — список поверженных: [{ level, tokens, fragments }].
 * Один сильный удар (или офлайн-доход) может свалить сразу нескольких.
 */
export function damageBoss(state, amount) {
  const fallen = [];
  if (!(amount > 0) || !state.boss) return fallen;
  let rest = amount;
  let guard = 0;
  while (rest >= state.boss.hp && guard < 200) {
    guard += 1;
    const { level, hp } = state.boss;
    const reward = bossReward(level);
    state.tokens += reward.tokens;
    state.fragments += reward.fragments;
    state.bossKills += 1;
    fallen.push({ level, ...reward });
    rest -= hp;
    state.boss = { level: level + 1, hp: bossMaxHp(level + 1) };
  }
  if (guard < 200 && rest > 0) state.boss.hp -= rest;
  return fallen;
}
