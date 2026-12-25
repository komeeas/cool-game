import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { CHARACTERS } from '../src/config.js';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));

test('сборка: страница ссылается на папку версии, все нужные файлы на месте', async () => {
  execFileSync(process.execPath, [path('scripts/build.js')]);
  const html = await readFile(path('dist/index.html'), 'utf8');
  const base = html.match(/<base href="(v\/[0-9a-f]{12}\/)">/)?.[1];
  assert.ok(base);
  const links = [...html.matchAll(/(?:src|href)="((?:src|assets|styles)[^"]*)"/g)].map((m) => m[1]);
  assert.ok(links.length > 3);
  for (const file of [...links, ...CHARACTERS.map((c) => `assets/pins/${c.id}.webp`)]) await access(path(`dist/${base}${file}`));
  // Замороженные копии для ВКонтакте и политика конфиденциальности тоже уезжают на сайт.
  for (const entry of await readdir(path('.'), { withFileTypes: true })) {
    if (entry.isDirectory() && /^vk-\d+\.\d+$/.test(entry.name)) {
      await access(path(`dist/${entry.name}/index.html`));
    }
  }
  await access(path('dist/store/rustore/privacy.html'));
});
