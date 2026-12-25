import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, redeemPromo, restoreState } from '../src/game.js';
import { PROMO_CODES, normalizePromo, promoHash } from '../src/promo.js';

const CODE = 'KAPSA-TESTX-12345';
const codes = { [promoHash(CODE)]: { coins: 777, tokens: 2, ingots: 1 } };

test('промокоды: регистр, пробелы и дефисы не мешают вводить код', () => {
  const s = createState(0);
  assert.equal(normalizePromo(' kapsa-testx 12345 '), 'KAPSATESTX12345');
  assert.deepEqual(redeemPromo(s, ' kapsa testx-12345', codes).reward, { coins: 777, tokens: 2, ingots: 1 });
  assert.deepEqual([s.coins, s.tokens, s.ingots], [777, 2, 1]);
});

test('промокоды: пустой и неизвестный код ничего не начисляют', () => {
  const s = createState(0);
  assert.deepEqual(redeemPromo(s, '  ', codes), { error: 'empty' });
  assert.deepEqual(redeemPromo(s, 'KAPSA-NOPE0-00000', codes), { error: 'unknown' });
  assert.deepEqual([s.coins, s.tokens, s.ingots], [0, 0, 0]);
});

test('промокоды: один код — один раз, и пометка переживает сохранение', () => {
  const s = createState(0);
  assert.ok(redeemPromo(s, CODE, codes).reward);
  assert.deepEqual(redeemPromo(s, CODE, codes), { error: 'used' });
  assert.equal(s.coins, 777, 'второй ввод ничего не добавил');
  const realHash = Object.keys(PROMO_CODES)[0];
  const restored = restoreState({ ...s, promoUsed: { [realHash]: 1, deadbeefdeadbeef: 1 } });
  assert.deepEqual(Object.keys(restored.promoUsed), [realHash], 'чужие отпечатки отбрасываются, свои помнятся');
});

test('промокоды: в игре есть выданные коды, и их отпечатки не повторяются', () => {
  const entries = Object.entries(PROMO_CODES);
  assert.ok(entries.length >= 30, 'первая партия для владельца уже в игре');
  for (const [hash, reward] of entries) {
    assert.match(hash, /^[0-9a-f]{16}$/);
    assert.ok(Object.values(reward).every((v) => v > 0), 'награда положительная');
  }
});
