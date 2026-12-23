// Сохранение в облаке: правила без сети и DOM. storage — { get(keys), set(key, value) }.
import { exportCode, readCode } from './transfer.js';

const PART = 2000; // символов в одной переменной; VK Storage хранит не больше 2236
const PARTS = 3;
// Записываем по очереди в два места: если связь оборвётся посередине, прошлое сохранение останется целым.
const keysOf = (rev) => Array.from({ length: PARTS }, (_, i) => `save-${rev % 2 ? 'a' : 'b'}${i}`);
const KEYS = [...keysOf(1), ...keysOf(2)];

/** Каждая часть начинается с заголовка «номер.сеанс.частей.», чтобы не склеить части разных сохранений. */
function pack(rev, session, code) {
  const count = Math.ceil(code.length / PART);
  if (count > PARTS) throw new Error('Сохранение не помещается в облако');
  return keysOf(rev).slice(0, count).map((key, i) => [key, `${rev}.${session}.${count}.${code.slice(i * PART, (i + 1) * PART)}`]);
}

function unpack(values, keys) {
  const parts = keys.map((key) => /^(\d+)\.(\w+)\.(\d)\.(.*)$/.exec(values[key] ?? ''));
  if (!parts[0]) return null;
  const [, rev, session, count] = parts[0];
  const used = parts.slice(0, Number(count));
  if (used.some((p) => !p || p[1] !== rev || p[2] !== session || p[3] !== count)) return null;
  const { state, error } = readCode(used.map((p) => p[4]).join(''));
  // Сохранение сделала более новая версия игры: затирать его нельзя.
  if (error === 'newer') throw new Error('Сохранение из более новой версии игры');
  return error ? null : { rev: Number(rev), session, state };
}

/**
 * rev — номер облачного сохранения, на котором основан прогресс этого устройства. Если в облаке номер
 * больше, значит, после нас играли на другом устройстве, и прогресс нужно взять оттуда.
 * onRev(rev) запоминает новый номер.
 */
export function createCloud({ storage, rev = 0, session = Math.random().toString(36).slice(2, 10), onRev = () => {} }) {
  let known = false; // пока облако ни разу не прочитано, писать в него нельзя
  let queue = Promise.resolve();
  const inTurn = (job) => {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  };

  async function read() {
    const values = await storage.get(KEYS);
    const [best] = [unpack(values, keysOf(1)), unpack(values, keysOf(2))].filter(Boolean).sort((a, b) => b.rev - a.rev);
    known = true;
    if (!best || best.rev <= rev) return null;
    rev = best.rev;
    onRev(rev);
    // Наше же сохранение, ответ о котором потерялся.
    return best.session === session ? null : best.state;
  }

  return {
    /** Облако уже читали, и прогресс устройства с ним сверен. */
    isKnown: () => known,
    /** Возвращает прогресс с другого устройства, если он новее, иначе null. */
    check: () => inTurn(read),
    /**
     * Сохраняет getState(). Сначала сверяется с облаком и, если там новее, ничего не пишет и возвращает
     * тот прогресс. trust пропускает сверку: игру сворачивают, и времени мало.
     */
    push: (getState, { trust = false } = {}) => inTurn(async () => {
      if (!known && trust) return null;
      if (!trust) {
        const newer = await read();
        if (newer) return newer;
      }
      const next = rev + 1;
      for (const [key, value] of pack(next, session, exportCode(getState()))) await storage.set(key, value);
      rev = next;
      onRev(rev);
      return null;
    }),
  };
}
