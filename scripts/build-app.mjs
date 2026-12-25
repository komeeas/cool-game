// Собирает dist-app/ для Android: обычная веб-сборка плюс native.js с плагинами Capacitor.
// Запуск: npm run build:app, дальше: npx cap sync android
import { execFileSync } from 'node:child_process';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { build } from 'esbuild';
import { root } from './site.js';

execFileSync(process.execPath, [join(root, 'scripts/build.js')], { stdio: 'inherit' });

const out = join(root, 'dist-app');
await rm(out, { recursive: true, force: true });
const distDir = join(root, 'dist');
await cp(distDir, out, {
  recursive: true,
  // Снимки для ВКонтакте и материалы магазинов в приложение не нужны: только сама игра.
  filter: (src) => {
    const [head] = relative(distDir, src).split(sep);
    return !(/^vk-\d+\.\d+$/.test(head) || head === 'store');
  },
});

await build({
  entryPoints: [join(root, 'src/native-app.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outfile: join(out, 'native.js'),
  logLevel: 'warning',
});

const page = join(out, 'index.html');
const html = await readFile(page, 'utf8');
const mainScript = '<script type="module" src="src/main.js"';
if (!html.includes(mainScript)) throw new Error('В dist-app/index.html не нашлось скрипта игры');
await writeFile(page, html.replace(mainScript, '<script type="module" src="/native.js"></script>\n  ' + mainScript));
console.log('Готово: dist-app/ для Android');
