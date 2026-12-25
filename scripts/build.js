// Собирает папку dist/ для статического хостинга: npm run build
import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gameVersion, PUBLIC, renderPage, root } from './site.js';

const out = join(root, 'dist');
const version = await gameVersion();
const target = join(out, 'v', version);

await rm(out, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const name of [...PUBLIC.files, ...PUBLIC.dirs]) await cp(join(root, name), join(target, name), { recursive: true });
await writeFile(join(out, 'index.html'), await renderPage(version));

// Замороженные копии для ВКонтакте (папки vk-<версия> в корне) публикуются рядом с игрой:
// корень обновляется, а они остаются как есть, пока ВКонтакте смотрит на такую копию.
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isDirectory() && /^vk-\d+\.\d+$/.test(entry.name)) {
    await cp(join(root, entry.name), join(out, entry.name), { recursive: true });
  }
}

// Политика конфиденциальности для RuStore живёт на том же сайте.
const policy = join(root, 'store/rustore/privacy.html');
if (await stat(policy).catch(() => null)) {
  await mkdir(join(out, 'store/rustore'), { recursive: true });
  await cp(policy, join(out, 'store/rustore/privacy.html'));
}

console.log(`Готово: dist/, версия ${version}`);
