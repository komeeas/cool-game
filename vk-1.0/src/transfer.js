// Перенос сохранения кодом: KAPSULMON1:<сохранение в base64>:<контрольная сумма>.
import { ECONOMY } from './config.js';
import { restoreState } from './game.js';

const PREFIX = 'KAPSULMON1';
// Раньше игра называлась «Монетка», её коды тоже подходят.
const NAMES = /KAPSULMON|MONETKA/;
const KNOWN = /(?:KAPSULMON|MONETKA)1:/;
const PATTERN = new RegExp(`${KNOWN.source}([A-Za-z0-9+/]+):([0-9a-f]{8})`);

/** FNV-1a: ловит обрезанный или испорченный при копировании код, от подделки не защищает. */
function checksum(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Звук и музыка — настройки устройства, поэтому в код не попадают. */
export function exportCode(state, now = Date.now()) {
  const { muted, music, night, effects, ...progress } = state;
  const body = btoa(JSON.stringify({ ...progress, lastSeen: now })).replace(/=+$/, '');
  return `${PREFIX}:${body}:${checksum(body)}`;
}

/**
 * Читает код из вставленного текста: пробелы, переносы строк и слова вокруг не мешают.
 * Возвращает { state } или { error }: 'empty', 'unknown' — кода нет, 'broken' — скопирован
 * не целиком, 'newer' — код из более новой версии игры.
 */
export function readCode(text, now = Date.now()) {
  const compact = text.replace(/\s+/g, '');
  if (!compact) return { error: 'empty' };
  if (!NAMES.test(compact)) return { error: 'unknown' };
  if (!KNOWN.test(compact)) return { error: 'newer' };
  const [, body, sum] = compact.match(PATTERN) ?? [];
  if (!body || checksum(body) !== sum) return { error: 'broken' };
  let raw;
  try { raw = JSON.parse(atob(body)); } catch { return { error: 'broken' }; }
  if (raw?.economy > ECONOMY) return { error: 'newer' };
  return { state: restoreState(raw, now) };
}
