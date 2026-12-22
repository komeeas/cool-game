// Собирает папку dist/ для статического хостинга: npm run build
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gameVersion, PUBLIC, renderPage, root } from './site.js';

const out = join(root, 'dist');
const version = await gameVersion();
const target = join(out, 'v', version);

await rm(out, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const name of [...PUBLIC.files, ...PUBLIC.dirs]) await cp(join(root, name), join(target, name), { recursive: true });
await writeFile(join(out, 'index.html'), await renderPage(version));
console.log(`Готово: dist/, версия ${version}`);
