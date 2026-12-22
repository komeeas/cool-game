// Маленький сервер для разработки без зависимостей: npm start
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 8000;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const allowed = ['index.html', 'styles.css', `src${sep}`, `assets${sep}`];

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '') || 'index.html';
    if (!allowed.some((a) => file === a || (a.endsWith(sep) && file.startsWith(a)))) throw new Error('not found');
    const path = join(root, file);
    if (!(await stat(path)).isFile()) throw new Error('not found');
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(path).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Не найдено');
  }
}).listen(port, '0.0.0.0', () => console.log(`Игра запущена: http://localhost:${port}`));
