// Печатает новые одноразовые промокоды для владельца игры.
// Запуск: node scripts/make-promos.mjs
// Результат: promo-codes.txt (в .gitignore, в репозиторий не попадает) — сами коды
// и готовые строки отпечатков для src/promo.js в консоль.
import { randomInt } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { promoHash } from '../src/promo.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без похожих букв и цифр: 0/O, 1/I
const BATCHES = [
  { count: 15, reward: { coins: 1000 } },
  { count: 8, reward: { coins: 5000 } },
  { count: 4, reward: { tokens: 5 } },
  { count: 3, reward: { ingots: 3 } },
];

const label = (reward) => Object.entries(reward).map(([k, v]) => `${k}: ${v}`).join(', ');
const makeCode = () => {
  const part = () => Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `KAPSA-${part()}-${part()}`;
};

const seen = new Set();
const lines = ['Промокоды «Капсулмона». Один код срабатывает один раз на одном сохранении.', ''];
const snippet = [];
for (const { count, reward } of BATCHES) {
  for (let i = 0; i < count; i += 1) {
    let code = makeCode();
    while (seen.has(code)) code = makeCode(); // повторы в одной партии не нужны
    seen.add(code);
    lines.push(`${code} — ${label(reward)}`);
    snippet.push(`  '${promoHash(code)}': ${JSON.stringify(reward)},`);
  }
}
await writeFile(new URL('../promo-codes.txt', import.meta.url), `${lines.join('\n')}\n`);

console.log(lines.join('\n'));
console.log('\nСтроки для src/promo.js (между /*__PROMOS__*/):\n');
console.log(snippet.join('\n'));
