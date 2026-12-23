// Маленький сервер для разработки без зависимостей: npm start
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { gameVersion, PUBLIC, renderPage, root } from './site.js';

const port = Number(process.env.PORT ?? 8000);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2',
};
const allowed = [...PUBLIC.files, ...PUBLIC.dirs.map((dir) => dir + sep)];

const server = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/' || pathname === '/index.html') {
      const html = await renderPage(await gameVersion());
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
