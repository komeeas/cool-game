import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS, BOSSES, COMBO, SIGIL_UPGRADES, SQUAD } from '../src/config.js';
import {
  attackMs, autoSquad, autoStrikes, bossById, bossMultiplier, bossReady, bossRest, buySigilUpgrade, characterDamage,
  cooldownSeconds, endFight, fightSeconds, sigilCost, sigilReward, squadDamage, squadMembers, squadReady, startFight,
  tapBoss, toggleSquad,
} from '../src/bosses.js';
import { advance, clickCoin, createState, restoreState, teamIncome } from '../src/game.js';
import { improve } from '../src/forever.js';
import { remelt } from '../src/prestige.js';

/** Отряд из пяти: трое A и двое S дают приличный урон. */
function strongSquad(state) {
  Object.assign(state.team, { octopus: 1, robot: 1, fox: 1, dragon: 1, goldfish: 1 });
  state.squad = ['octopus', 'robot', 'fox', 'dragon', 'goldfish'];
  return state;
}

const king = bossById.king;

test('отряд: до пяти персонажей, только из команды, и сумма урона', () => {
  const s = createState(0);
  s.team.sock = 1;
  assert.equal(toggleSquad(s, 'sock'), true);
  assert.equal(toggleSquad(s, 'dragon'), false, 'персонажа нет в команде — в отряд не берём');
  assert.deepEqual(squadMembers(s), ['sock']);
  assert.equal(squadReady(s), false);
  strongSquad(s);
  assert.deepEqual(squadMembers(s), ['octopus', 'robot', 'fox', 'dragon', 'goldfish']);
  assert.equal(squadReady(s), true);
  // Урон от ранга: A — 24, S — 40.
  assert.equal(characterDamage(s, 'octopus'), SQUAD.ranks.A);
  assert.equal(characterDamage(s, 'dragon'), SQUAD.ranks.S);
  assert.equal(squadDamage(s), 24 * 3 + 40 * 2);
  assert.equal(toggleSquad(s, 'goldfish'), true, 'из отряда убрать можно');
  assert.equal(squadMembers(s).length, 4);
});

test('отряд: способность усиливает урон, а «сильнейшие» добирают по урону', () => {
  const s = createState(0);
  s.kept.octopus = true;
  s.team.octopus = 1;
  s.fragments = 5;
  const before = characterDamage(s, 'octopus');
  assert.equal(improve(s, 'octopus'), true);
  assert.ok(Math.abs(characterDamage(s, 'octopus') - before * (1 + SQUAD.skill)) < 1e-9);

  Object.assign(s.team, { sock: 1, rock: 1, mushroom: 1, robot: 1, dragon: 1 });
  assert.equal(autoSquad(s), SQUAD.size);
  assert.equal(squadMembers(s)[0], 'dragon', 'первым идёт самый сильный ранг');
  assert.ok(!squadMembers(s).includes('rock'), 'самого слабого в отряд не берём');
});

test('бой: удар рукой ограничен темпом, отряд бьёт сам, победа даёт награды и корону', () => {
  const s = strongSquad(createState(0));
  const now = 1_000_000;
  const fight = startFight(s, 'king', now);
  assert.deepEqual([fight.hp, fight.total], [king.hp, king.hp]);
  const perHit = squadDamage(s);

  assert.equal(tapBoss(s, fight, now).dealt, perHit);
  assert.equal(tapBoss(s, fight, now + 50), null, 'чаще, чем раз в tapMs, бить нельзя');
  assert.equal(tapBoss(s, fight, now + BOSS.tapMs).dealt, perHit);

  // Отряд бьёт сам раз в attackMs.
  const auto = autoStrikes(s, fight, now + BOSS.attackMs);
  assert.ok(auto >= 1);
  assert.equal(fight.dealt, perHit * (2 + auto));

  // Добиваем: награда, корона и отдых.
  for (let i = 0; i < 40 && fight.hp > 0; i += 1) tapBoss(s, fight, now + BOSS.attackMs + (i + 1) * BOSS.tapMs);
  assert.equal(fight.hp, 0);
  const ended = endFight(s, fight, now + 60_000);
  assert.equal(ended.won, true);
  assert.deepEqual(ended.rewards, { tokens: king.tokens, fragments: king.fragments, sigils: king.sigils, crowns: 1 });
  assert.deepEqual([s.tokens, s.fragments, s.sigils, s.bossKills, s.bossWins.king], [king.tokens, king.fragments, king.sigils, 1, 1]);
  assert.equal(bossReady(s, 'king', now + 60_000), false, 'после победы босс отдыхает');
  assert.equal(bossRest(s, 'king', now + 60_000), cooldownSeconds(s, king));
  assert.equal(endFight(s, fight, now + 60_001), null, 'второй раз награду не выдать');
});

test('бой: время вышло — награды нет, отдых короткий', () => {
  const s = strongSquad(createState(0));
  const now = 0;
  const fight = startFight(s, 'dragon', now);
  tapBoss(s, fight, now);
  const late = now + fightSeconds(s, bossById.dragon) * 1000 + 1;
  const ended = endFight(s, fight, late);
  assert.equal(ended.won, false);
  assert.equal(ended.damage, squadDamage(s));
  assert.equal(s.bossKills, 0);
  assert.equal(s.sigils, 0);
  assert.ok(bossRest(s, 'dragon', late) <= cooldownSeconds(s, bossById.dragon) * BOSS.failRest + 1, 'неудачный бой ненадолго');
  assert.equal(endFight(s, fight, late + 1), null);
});

test('бой: без отряда из пяти и на отдыхе бой не начинается', () => {
  const s = createState(0);
  s.team.dragon = 1;
  s.squad = ['dragon'];
  assert.equal(startFight(s, 'king', 0), null);
  strongSquad(s);
  assert.ok(startFight(s, 'king', 0));
  s.bossAt.king = 5000;
  assert.equal(startFight(s, 'king', 1000), null, 'босс ещё отдыхает');
  assert.ok(startFight(s, 'king', 5000));
  assert.equal(startFight(s, 'nobody', 9000), null, 'такого босса нет');
});

test('печати: улучшения дорожают, покупаются за печати и усиливают отряд', () => {
  const s = strongSquad(createState(0));
  const base = squadDamage(s);
  const first = sigilCost(s, 'power');
  assert.equal(first, SIGIL_UPGRADES.find((u) => u.id === 'power').cost);
  assert.equal(buySigilUpgrade(s, 'power'), false, 'без печатей не купить');

  s.sigils = 100;
  assert.equal(buySigilUpgrade(s, 'power'), true);
  assert.equal(s.sigils, 100 - first);
  assert.equal(sigilCost(s, 'power'), Math.round(first * SIGIL_UPGRADES[0].growth));
  assert.ok(squadDamage(s) > base, 'урон вырос');

  s.sigils = 1000;
  for (let i = 0; i < 10; i += 1) buySigilUpgrade(s, 'speed');
  const fast = attackMs(s);
  assert.ok(fast < BOSS.attackMs, 'отряд бьёт чаще');

  buySigilUpgrade(s, 'time');
  assert.equal(fightSeconds(s, king), king.seconds + 3);
  buySigilUpgrade(s, 'trophy');
  assert.ok(sigilReward(s, king) > king.sigils);
  buySigilUpgrade(s, 'rest');
  assert.ok(cooldownSeconds(s, king) < king.cooldown);

  // Максимум: дальше не улучшить, цена null.
  const maxed = strongSquad(createState(0));
  maxed.sigils = 1e9;
  const u = SIGIL_UPGRADES.find((x) => x.id === 'power');
  for (let i = 0; i < u.max; i += 1) assert.equal(buySigilUpgrade(maxed, 'power'), true);
  assert.equal(sigilCost(maxed, 'power'), null);
  assert.equal(buySigilUpgrade(maxed, 'power'), false);
});

test('доход и клики больше не бьют боссов: бой только на арене', () => {
  const s = createState(0);
  s.team.dragon = 1;
  advance(s, {}, 120);
  clickCoin(s, 0);
  assert.deepEqual([s.bossKills, s.sigils], [0, 0]);
});

test('боссы и печати: сохранение помнит всё, битое и чужих в отряде отбрасывает', () => {
  const s = strongSquad(createState(0));
  s.sigils = 7;
  s.sigilUpgrades.power = 2;
  s.bossWins.piggy = 3;
  s.bossAt.king = 9999;
  s.bossKills = 4;
  s.squad.push('sock'); // Носка в команде нет
  const fresh = restoreState(JSON.parse(JSON.stringify(s)), 0);
  assert.deepEqual([fresh.sigils, fresh.sigilUpgrades.power, fresh.bossWins.piggy, fresh.bossKills], [7, 2, 3, 4]);
  assert.equal(fresh.bossAt.king, 9999);
  assert.deepEqual(squadMembers(fresh), ['octopus', 'robot', 'fox', 'dragon', 'goldfish']);

  const junk = restoreState({
    version: 1, team: { sock: 1 }, sigils: -4, sigilUpgrades: { power: 999 }, bossWins: { king: -2 }, bossAt: { king: 'x' }, squad: ['nobody', 'sock', 'sock'],
  }, 0);
  assert.deepEqual([junk.sigils, junk.sigilUpgrades.power, junk.bossWins.king ?? 0, junk.bossAt.king ?? 0], [0, SIGIL_UPGRADES[0].max, 0, 0]);
  assert.deepEqual(junk.squad, ['sock'], 'совпадения убраны, незнакомые отброшены');

  const old = restoreState({ version: 1, bossKills: 12 }, 0);
  assert.deepEqual([old.sigils, old.bossKills, old.squad.length], [0, 12, 0], 'сохранение до боссов-openarena просто получает пустые поля');
});

test('корона: победы дают прибавку к доходу, переплавка её, печати и улучшения не забирает', () => {
  const s = strongSquad(createState(0));
  s.team.sock = 1;
  s.bossKills = 20;
  const income = teamIncome(s);
  s.bossKills = 40;
  assert.ok(Math.abs(teamIncome(s) / income - (1 + 40 * BOSS.crownIncome) / (1 + 20 * BOSS.crownIncome)) < 1e-9);
  s.bossKills = 10_000;
  assert.equal(bossMultiplier(s), 1 + BOSS.crownCap * BOSS.crownIncome, 'прибавка корон не выше потолка');

  const r = strongSquad(createState(0));
  r.sigils = 5;
  r.sigilUpgrades.power = 2;
  r.bossWins.king = 2;
  r.bossKills = 2;
  Object.assign(r.team, { octopus: 1 });
  r.squad = ['octopus', 'dragon'];
  r.kept.dragon = true;
  r.coins = 1e12;
  r.earned = 1e12;
  remelt(r, () => 0.5);
  assert.deepEqual([r.sigils, r.sigilUpgrades.power, r.bossKills, r.bossWins.king], [5, 2, 2, 2]);
  assert.deepEqual(squadMembers(r), ['dragon'], 'в отряде остаются только те, кто есть в команде');
});

test('комбо: каждый клик в серию, спадает от паузы', () => {
  const s = createState(0);
  const at = (t) => clickCoin(s, t);
  assert.deepEqual([at(0).combo, at(10).combo, at(20).combo], [1, 2, 3], 'быстрые клики, хоть двумя пальцами, все в серии');
  let last;
  for (let i = 1; i <= 60; i += 1) last = at(i * 200);
  assert.equal(last.combo, 63);
  assert.ok(last.mult > 1.15, 'к шестидесятому клику множитель заметно больше одного');
  assert.equal(s.stats.combo, 63);
  assert.equal(at(60 * 200 + COMBO.windowMs + 1).combo, 1, 'пауза длиннее окна сбрасывает серию');
  for (let i = 0; i < 200; i += 1) last = at(100_000 + i * 200);
  assert.equal(last.combo, COMBO.max, 'выше сотни комбо не бывает');
  assert.ok(Math.abs(last.mult - (1 + (COMBO.max - COMBO.start + 1) * COMBO.per)) < 1e-9);
});

test('комбо: сохранение помнит серию, протухшую сбрасывает', () => {
  const s = createState(0);
  s.combo = 30;
  s.comboAt = 1000;
  s.stats.combo = 30;
  assert.equal(restoreState(JSON.parse(JSON.stringify(s)), 1000 + COMBO.windowMs).combo, 30);
  assert.equal(restoreState(JSON.parse(JSON.stringify(s)), 1000 + COMBO.windowMs + 1).combo, 0);
  assert.equal(restoreState({ version: 1, combo: 9999, comboAt: 5 }, 10).combo, COMBO.max);
});

test('боссы: три штуки, сложность растёт, здоровье и время боя поднимаются', () => {
  assert.deepEqual(BOSSES.map((b) => b.id), ['king', 'piggy', 'dragon']);
  for (let i = 1; i < BOSSES.length; i += 1) {
    assert.ok(BOSSES[i].hp > BOSSES[i - 1].hp * 3, 'здоровье заметно выше');
    assert.ok(BOSSES[i].cooldown > BOSSES[i - 1].cooldown, 'возрождается дольше');
    assert.ok(BOSSES[i].sigils > BOSSES[i - 1].sigils, 'печатей больше');
  }
  const s = createState(0);
  assert.equal(bossRest(s, 'king'), 0);
});
