import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));

test('страница загружает файлы по адресу с версией, лишнее сервер не отдаёт', async (t) => {
  const child = spawn(process.execPath, [path('scripts/serve.js')], { env: { ...process.env, PORT: '0' } });
  t.after(() => child.kill());
  const [line] = await once(child.stdout, 'data');
  const origin = String(line).match(/http:\S+/)[0];

  const page = await fetch(`${origin}/`);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  const base = (await page.text()).match(/<base href="(v\/[0-9a-f]{12}\/)">/)?.[1];
  assert.ok(base, 'в странице есть версия');
  for (const file of ['src/main.js', 'src/ui/quests.js', 'styles.css', 'assets/coin.webp']) {
    const res = await fetch(`${origin}/${base}${file}`);
    assert.equal(res.status, 200, file);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), await readFile(path(file)), file);
  }
  for (const file of ['package.json', `${base}package.json`, `${base}..%2f.git/config`, `${base}src/%2e%2e/package.json`]) {
    assert.equal((await fetch(`${origin}/${file}`)).status, 404, file);
  }
});
