import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../src/config.js';
import { collectOffline, createState, pull, teamIncome } from '../src/game.js';
import { fillOrders } from '../src/quests.js';
import { exportCode, readCode } from '../src/transfer.js';

function played() {
  const s = Object.assign(createState(1000), { coins: 1e9, ingots: 12, remelts: 2, tokens: 7, ssPity: 41 });
  pull(s, 60);
  s.team.whale = 3; s.discovered.whale = true;
  s.achievements.capsules = 1;
  fillOrders(s);
  s.coins += 0.123456789;
  return s;
}

test('код переносит весь прогресс без потерь', () => {
  const s = played();
  assert.deepEqual(readCode(exportCode(s, 5000), 5000).state, { ...s, lastSeen: 5000 });
});

test('настройка звука остаётся на устройстве', () => {
  const s = Object.assign(played(), { muted: true });
  assert.equal(readCode(exportCode(s)).state.muted, false);
});

test('переносы строк и текст вокруг кода не мешают', () => {
  const s = played();
  const code = exportCode(s, 5000);
  const wrapped = `Мой код:\n${code.match(/.{1,60}/g).join('\n  ')}\n\nсохрани его`;
  assert.deepEqual(readCode(wrapped, 5000).state.team, s.team);
});

test('испорченный код не загружается', () => {
  const code = exportCode(played());
  const swapped = code.replace(/^(KAPSULMON1:.{40})(.)/, (_, head, c) => head + (c === 'A' ? 'B' : 'A'));
  for (const bad of [code.slice(0, -1), code.slice(0, 200), code.slice(0, 60) + code.slice(61), swapped, 'KAPSULMON1:']) {
    assert.deepEqual(readCode(bad), { error: 'broken' }, bad.slice(0, 80));
  }
  assert.deepEqual(readCode(code.slice(10)), { error: 'unknown' });
  assert.deepEqual(readCode('привет'), { error: 'unknown' });
  assert.deepEqual(readCode(' \n'), { error: 'empty' });
});

test('код из более новой версии игры отклоняется', () => {
  assert.deepEqual(readCode(exportCode({ ...played(), economy: ECONOMY + 1 })), { error: 'newer' });
  assert.deepEqual(readCode('KAPSULMON2:abc:00000000'), { error: 'newer' });
});

test('за время в пути начисляется обычный офлайн-доход', () => {
  const s = Object.assign(createState(0), { team: { cat: 1 } });
  const loaded = readCode(exportCode(s, 1e6), 1e6 + 3600e3).state;
  assert.equal(collectOffline(loaded, 1e6 + 3600e3).amount, Math.floor(teamIncome(s) * 3600 * 0.5));
});

test('код с прежним названием игры тоже загружается', () => {
  const old = exportCode({ ...createState(), coins: 77 }).replace('KAPSULMON1:', 'MONETKA1:');
  assert.equal(readCode(old).state.coins, 77);
  assert.deepEqual(readCode('MONETKA1:abc:00000000'), { error: 'broken' });
});
