// Промокоды, которыми владелец игры начисляет игрокам бонусы.
// В игре лежат только отпечатки (хеши) кодов: сами коды знает только владелец
// (файл promo-codes.txt, он в .gitignore и в репозиторий не попадает).
// Новые коды печатает scripts/make-promos.mjs — он выдаёт готовые строки для PROMO_CODES ниже.

/** Код можно вводить в любом регистре и с пробелами/дефисами: приводим к одному виду. */
export function normalizePromo(code) {
  return String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function fnv(text, seed) {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Отпечаток кода: по нему игра находит награду, а сам код в файлах игры не хранится. */
export function promoHash(code) {
  const text = normalizePromo(code);
  if (!text) return '';
  return fnv(text, 0x811c9dc5) + fnv(text.split('').reverse().join(''), 0x9e3779b9);
}

// Отпечаток -> награда. Редактирует scripts/make-promos.mjs (выдаёт строки для вставки).
export const PROMO_CODES = {
'ec5826ae445b340e': {coins: 1000},
  'b9fea73c0eda5fb0': {coins: 1000},
  '9004e13ce40b18d0': {coins: 1000},
  'bb19eeaef701e552': {coins: 1000},
  '4a9340974ef17f1b': {coins: 1000},
  'defbfd70c4bc9f30': {coins: 1000},
  'b0edfbb3695925cf': {coins: 1000},
  '05d926c4bd7c5ec8': {coins: 1000},
  'dc751d9cd30a3b48': {coins: 1000},
  '89542bec0881f6c0': {coins: 1000},
  'f9db761d93830191': {coins: 1000},
  'dd45d8426c6deebe': {coins: 1000},
  'ab66a1efeea86103': {coins: 1000},
  '7072f3c826c978f8': {coins: 1000},
  '2b6124545f74c9a4': {coins: 1000},
  'fba0b7ee8beb45aa': {coins: 5000},
  'd7cf65ea768d3a46': {coins: 5000},
  '16dfadbdc8f13b09': {coins: 5000},
  'e3dc92bfb6fe2a5b': {coins: 5000},
  'f5b659502f800864': {coins: 5000},
  '7721971774fb16d3': {coins: 5000},
  '017e70c18c891b85': {coins: 5000},
  '766e6d716487bab9': {coins: 5000},
  'f2af3efe716c6bfa': {tokens: 5},
  '9e24fb9ecb1229a2': {tokens: 5},
  '43345fdbcd0cd4bf': {tokens: 5},
  'e2218749e080503d': {tokens: 5},
  'de99c2c9adb5ee81': {ingots: 3},
  '845629bd44bacced': {ingots: 3},
  'f0ee922259a8bf1e': {ingots: 3},
};
