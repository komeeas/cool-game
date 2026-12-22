// Общее для сервера и сборки: версия игры и страница, которая на неё ссылается.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
/** Всё, что нужно игре в браузере, кроме index.html. */
export const PUBLIC = { files: ['styles.css'], dirs: ['src', 'assets'] };

/** Хэш содержимого всех файлов игры: меняется при любой правке. */
export async function gameVersion() {
  const nested = await Promise.all(PUBLIC.dirs.map(async (dir) => (
    (await readdir(join(root, dir), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name)))
  )));
  const hash = createHash('sha256');
  for (const file of [...PUBLIC.files, ...nested.flat()].sort()) {
    hash.update(file.split(sep).join('/')).update(await readFile(join(root, file)));
  }
  return hash.digest('hex').slice(0, 12);
}

/**
 * Все файлы страницы загружаются из v/<версия>/. Иначе после обновления браузер может
 * взять из кэша старые скрипты для новой страницы, и часть игры не появится.
 */
export async function renderPage(version) {
  const html = await readFile(join(root, 'index.html'), 'utf8');
  return html.replace('<head>', `<head>\n  <base href="v/${version}/">`);
}
