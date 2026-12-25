// Боссы и боевой отряд: урон, бой на арене, награды, печати и улучшения за них.
import { BOSS, BOSSES, CHARACTERS, SIGIL_UPGRADES, SQUAD } from './config.js';
import { skillLevel } from './forever.js';

const rankOf = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.rank]));
const upgradeById = Object.fromEntries(SIGIL_UPGRADES.map((u) => [u.id, u]));

export const bossById = Object.fromEntries(BOSSES.map((b) => [b.id, b]));
export const BOSS_ORDER = BOSSES.map((b) => b.id);

const level = (state, id) => state.sigilUpgrades?.[id] ?? 0;

/** Сколько раз босс уже повержен. */
export const bossWins = (state, id) => state.bossWins?.[id] ?? 0;

// ---------- Отряд ----------

/** Кого игрок взял в бой: только те, кто сейчас в команде. */
export const squadMembers = (state) => (
  (Array.isArray(state.squad) ? state.squad : []).filter((id) => (state.team?.[id] ?? 0) > 0).slice(0, SQUAD.size)
);

export const squadReady = (state) => squadMembers(state).length === SQUAD.size;

/** Берёт персонажа в отряд или убирает из него. Больше пяти не влезает. */
export function toggleSquad(state, id) {
  if (!((state.team?.[id] ?? 0) > 0) || !rankOf[id]) return false;
  const members = squadMembers(state);
  if (members.includes(id)) state.squad = members.filter((x) => x !== id);
  else if (members.length < SQUAD.size) state.squad = [...members, id];
  else return false;
  return true;
}

/** Собирает отряд из самых сильных: удобно, когда персонажей уже много. */
export function autoSquad(state) {
  state.squad = Object.keys(state.team).filter((id) => rankOf[id])
    .sort((a, b) => characterDamage(state, b) - characterDamage(state, a))
    .slice(0, SQUAD.size);
  return state.squad.length;
}

/** Урон одного персонажа за удар: ранг и ступени его способности. */
export const characterDamage = (state, id) => (
  (SQUAD.ranks[rankOf[id]] ?? 0) * (1 + SQUAD.skill * skillLevel(state, id))
);

/** Прибавки от печатей: к урону, темпу, времени боя, добыче и отдыху боссов. */
export const powerBonus = (state) => upgradeById.power.step * level(state, 'power');
export const speedBonus = (state) => upgradeById.speed.step * level(state, 'speed');
export const timeBonus = (state) => upgradeById.time.step * level(state, 'time');
export const trophyBonus = (state) => upgradeById.trophy.step * level(state, 'trophy');
export const restBonus = (state) => upgradeById.rest.step * level(state, 'rest');

/** Урон всего отряда за один удар. */
export const squadDamage = (state) => Math.round(
  squadMembers(state).reduce((sum, id) => sum + characterDamage(state, id), 0) * (1 + powerBonus(state)),
);

/** Удар отряда сам по себе идёт раз в столько миллисекунд; «Темп атаки» его ускоряет. */
export const attackMs = (state) => Math.round(BOSS.attackMs / (1 + speedBonus(state)));

/** Сколько секунд даётся на бой с этим боссом. */
export const fightSeconds = (state, boss) => boss.seconds + timeBonus(state);

/** Сколько секунд босс отдыхает после победы. */
export const cooldownSeconds = (state, boss) => Math.round(boss.cooldown * (1 - restBonus(state)));

/** Сколько печатей падает за победу. */
export const sigilReward = (state, boss) => boss.sigils + trophyBonus(state);

/** Доход от корон: каждая победа навсегда прибавляет crownIncome, но не больше crownCap побед. */
export const bossMultiplier = (state) => 1 + Math.min(BOSS.crownCap, state.bossKills ?? 0) * BOSS.crownIncome;

/** Когда босс снова готов к бою. */
export const bossReadyAt = (state, id) => state.bossAt?.[id] ?? 0;
export const bossReady = (state, id, now = Date.now()) => bossReadyAt(state, id) <= now;
export const bossRest = (state, id, now = Date.now()) => Math.max(0, (bossReadyAt(state, id) - now) / 1000);

// ---------- Бой ----------

/**
 * Начинает бой. null — нельзя: босс отдыхает или отряд не собран.
 * fight живёт только в текущем заходе: закрыл игру посреди боя — бой пропал, босса ждать не нужно.
 */
export function startFight(state, bossId, now = Date.now()) {
  const boss = bossById[bossId];
  if (!boss || !bossReady(state, bossId, now) || !squadReady(state)) return null;
  return {
    bossId, hp: boss.hp, total: boss.hp,
    endsAt: now + fightSeconds(state, boss) * 1000,
    nextAuto: now,
    hits: 0, dealt: 0, lastTap: -Infinity, over: false, done: false,
  };
}

/** Наносит урон боссу: hp не уходит ниже нуля, возвращает снятое. */
function hit(fight, amount) {
  const dealt = Math.min(fight.hp, amount);
  fight.hp -= dealt;
  fight.dealt += dealt;
  if (fight.hp <= 0) fight.over = true;
  return dealt;
}

/** Удар рукой. null — рано бить снова или бой уже кончился. */
export function tapBoss(state, fight, now = Date.now()) {
  if (!fight || fight.over || now - fight.lastTap < BOSS.tapMs) return null;
  fight.lastTap = now;
  fight.hits += 1;
  return { dealt: hit(fight, squadDamage(state)), over: fight.over };
}

/** Удары отряда, которые он успел сделать сам. Возвращает число таких ударов. */
export function autoStrikes(state, fight, now = Date.now()) {
  if (!fight || fight.over) return 0;
  let count = 0;
  const step = attackMs(state);
  // Если игра была свёрнута дольше боя, босс просто не получает эти удары.
  fight.nextAuto = Math.max(fight.nextAuto, now - step);
  while (fight.nextAuto <= now && !fight.over && count < 500) {
    count += 1;
    hit(fight, squadDamage(state));
    fight.nextAuto += step;
  }
  return count;
}

/**
 * Заканчивает бой. Возвращает { won, rewards } или null, если бой ещё идёт.
 * За победу — жетоны, фрагменты, печати и корона; за поражение босс отдыхает недолго.
 */
export function endFight(state, fight, now = Date.now()) {
  if (!fight || fight.done) return null;
  if (!fight.over && now < fight.endsAt) return null;
  fight.done = true;
  const boss = bossById[fight.bossId];
  const won = fight.hp <= 0;
  if (!won) {
    state.bossAt[boss.id] = now + Math.round(cooldownSeconds(state, boss) * BOSS.failRest) * 1000;
    return { won: false, boss, damage: fight.dealt };
  }
  const rewards = {
    tokens: boss.tokens,
    fragments: boss.fragments,
    sigils: sigilReward(state, boss),
    crowns: 1,
  };
  state.bossAt[boss.id] = now + cooldownSeconds(state, boss) * 1000;
  state.bossWins[boss.id] = bossWins(state, boss.id) + 1;
  state.bossKills = (state.bossKills ?? 0) + 1;
  state.stats.sigils = (state.stats.sigils ?? 0) + rewards.sigils;
  state.tokens += rewards.tokens;
  state.fragments += rewards.fragments;
  state.sigils = (state.sigils ?? 0) + rewards.sigils;
  return { won: true, boss, rewards, damage: fight.dealt };
}

// ---------- Улучшения за печати ----------

export function sigilCost(state, id) {
  const u = upgradeById[id];
  const lv = level(state, id);
  return lv >= u.max ? null : Math.round(u.cost * u.growth ** lv);
}

export function buySigilUpgrade(state, id) {
  const cost = sigilCost(state, id);
  if (cost === null || (state.sigils ?? 0) < cost) return false;
  state.sigils -= cost;
  state.sigilUpgrades[id] = level(state, id) + 1;
  return true;
}

// ---------- Сохранение ----------

/** Читает отряд, печати, улучшения и отдых боссов из сохранения; битое заменяет пустым. */
export function restoreBoss(state, raw) {
  const whole = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  state.bossKills = whole(raw.bossKills);
  state.sigils = whole(raw.sigils);
  for (const u of SIGIL_UPGRADES) state.sigilUpgrades[u.id] = Math.min(u.max, whole(raw.sigilUpgrades?.[u.id]));
  const squad = Array.isArray(raw.squad) ? [...new Set(raw.squad)] : [];
  state.squad = squad.filter((id) => (state.team[id] ?? 0) > 0 && rankOf[id]).slice(0, SQUAD.size);
  for (const { id } of BOSSES) {
    if (raw.bossWins?.[id] > 0) state.bossWins[id] = whole(raw.bossWins[id]);
    if (Number.isFinite(raw.bossAt?.[id]) && raw.bossAt[id] > 0) state.bossAt[id] = raw.bossAt[id];
  }
}
