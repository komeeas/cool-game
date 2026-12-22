// Маленький сервер для разработки без зависимостей: npm start
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT ?? 8000);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const allowed = ['styles.css', `src${sep}`, `assets${sep}`];

/** Хэш содержимого всех файлов игры: меняется при любой правке. */
async function gameVersion() {
  const nested = await Promise.all(['src', 'assets'].map(async (dir) => (
    (await readdir(join(root, dir), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
  )));
  const hash = createHash('sha256');
  for (const path of [join(root, 'styles.css'), ...nested.flat().sort()]) hash.update(path).update(await readFile(path));
  return hash.digest('hex').slice(0, 12);
}

/**
 * Все файлы страницы загружаются из v/<версия>/. Иначе после обновления браузер может
 * взять из кэша старые скрипты для новой страницы, и часть игры не появится.
 */
async function page() {
  const html = await readFile(join(root, 'index.html'), 'utf8');
  return html.replace('<head>', `<head>\n  <base href="v/${await gameVersion()}/">`);
}

const server = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/' || pathname === '/index.html') {
      const html = await page();
      res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' }).end(html);
      return;
    }
    const file = normalize(decodeURIComponent(pathname).replace(/^\/v\/[0-9a-f]+\//, '/')).replace(/^[/\\]+/, '');
    if (!allowed.some((a) => file === a || (a.endsWith(sep) && file.startsWith(a)))) throw new Error('not found');
    const path = join(root, file);
    if (!(await stat(path)).isFile()) throw new Error('not found');
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(path).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Не найдено');
  }
});
server.listen(port, '0.0.0.0', () => console.log(`Игра запущена: http://localhost:${server.address().port}`));
