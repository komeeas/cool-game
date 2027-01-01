import test from 'node:test';
import assert from 'node:assert/strict';

// Новая версия игры живёт под своим префиксом, а сохранения прежних версий стираются при запуске.
const data = new Map([
  ['cool-game:save', 'старое сохранение'],
  ['cool-game:save:rev', '7'],
  ['cool-game:vk:42', 'старое сохранение ВКонтакте'],
  ['cool-game:v3:save', 'уже новое'],
  ['чужой ключ', 'x'],
]);
globalThis.localStorage = {
  getItem: (key) => (data.has(key) ? data.get(key) : null),
  setItem: (key, value) => data.set(key, String(value)),
  removeItem: (key) => data.delete(key),
  get length() { return data.size; },
  key: (i) => [...data.keys()][i] ?? null,
};
globalThis.window = { addEventListener() {} };

const storage = await import('../src/storage.js');

test('сохранения прошлых версий стираются, чужие ключи остаются', () => {
  assert.deepEqual([...data.keys()], ['cool-game:v3:save', 'чужой ключ']);
});

test('игра пишет и читает только новый ключ, в том числе во ВКонтакте', () => {
  storage.saveState({ version: 3, coins: 5 });
  assert.equal(JSON.parse(data.get('cool-game:v3:save')).coins, 5, 'обычное сохранение');
  storage.useSlot('vk:1');
  storage.saveState({ version: 3, coins: 7 });
  assert.equal(JSON.parse(data.get('cool-game:v3:vk:1')).coins, 7, 'своё место для игрока ВКонтакте');
});
