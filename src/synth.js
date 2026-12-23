// Собирает музыку из нот в готовую петлю звука. Обычные вычисления, без Web Audio: так на порядок быстрее.
import { BPM, createScore, LOOP_BEATS } from './score.js';

export const RATE = 24000; // для мягкого фона хватает, а памяти нужно вдвое меньше
const BEAT = (60 / BPM) * RATE; // отсчётов в доле
export const LOOP_FRAMES = Math.round(LOOP_BEATS * BEAT);
const LEVEL = 0.014; // средняя громкость: тише звона монет
const NOTES_PER_STEP = 24; // после стольких нот отдаём управление игре
const ECHO = { delay: Math.round(BEAT * 1.5), feedback: 0.3, damp: 0.4 };

/**
 * Обертоны: [кратность частоты, громкость, во сколько раз быстрее затухает].
 * ring — сколько секунд нота звучит после своей длины, pan — от -1 (слева) до 1.
 */
const VOICES = {
  bell: { partials: [[1, 1, 1], [2, 0.22, 1.6], [4, 0.12, 4]], volume: 0.2, ring: 1.1, attack: 0.006, pan: 0.18, echo: 0.3 },
  keys: { partials: [[1, 1, 1], [2, 0.3, 2]], volume: 0.06, ring: 0.5, attack: 0.012, pan: -0.2, echo: 0.1 },
  bass: { partials: [[1, 1, 1], [2, 0.35, 1.5], [3, 0.12, 2]], volume: 0.17, ring: 0.15, attack: 0.012, pan: 0, echo: 0 },
  kick: { hz: 58, partials: [[1, 1, 1], [1.6, 0.5, 4]], volume: 0.2, ring: 0, attack: 0.004, pan: 0, echo: 0 },
  click: { hz: 1250, partials: [[1, 1, 1], [1.52, 0.5, 1.5]], volume: 0.035, ring: 0, attack: 0.001, pan: -0.3, echo: 0.1 },
  shaker: { volume: 0.024, ring: 0, attack: 0.012, pan: 0.3 },
};

const hertz = (note) => 440 * 2 ** ((note - 69) / 12);

/** Петля для двух каналов: [Float32Array, Float32Array]. pause() вызывается между порциями работы. */
export async function renderLoop(pause = () => {}) {
  const size = LOOP_FRAMES;
  const left = new Float32Array(size);
  const right = new Float32Array(size);
  const send = new Float32Array(size); // что уходит в эхо
  const score = createScore();

  for (let i = 0; i < score.length; i += 1) {
    if (i % NOTES_PER_STEP === 0) await pause();
    addNote(score[i]);
  }
  await pause();
  addEcho();
  await pause();
  level();
  return [left, right];

  // Всё пишется по кругу: хвост последних нот попадает в начало, поэтому стыка не слышно.
  function addNote({ voice, at, note, length, volume }) {
    const v = VOICES[voice];
    const start = Math.round(at * BEAT);
    const attack = v.attack * RATE;
    const full = (length * BEAT) + v.ring * RATE;
    const l = Math.sqrt((1 - v.pan) / 2);
    const r = Math.sqrt((1 + v.pan) / 2);
    const put = (n, x) => {
      const y = n < attack ? (x * n) / attack : x;
      const k = (start + n) % size;
      left[k] += y * l;
      right[k] += y * r;
      if (v.echo) send[k] += y * v.echo;
    };
    if (!v.partials) {
      // Шейкер: белый шум без низких частот.
      let a = 0;
      let b = 0;
      for (let n = 0; n < full; n += 1) {
        const x = Math.random() * 2 - 1;
        put(n, (x - 2 * a + b) * v.volume * volume * (1 - n / full) ** 2);
        b = a;
        a = x;
      }
      return;
    }
    for (const [ratio, loud, faster] of v.partials) {
      // Затухающая синусоида рекуррентно: y[n] = 2·d·cos(w)·y[n-1] - d²·y[n-2]. За frames громкость падает в 1000 раз.
      const frames = Math.floor(full / faster);
      const w = (2 * Math.PI * (note === null ? v.hz : hertz(note)) * ratio) / RATE;
      const d = 0.001 ** (1 / frames);
      const c = 2 * d * Math.cos(w);
      let older = -Math.sin(w) / d * v.volume * volume * loud;
      let last = 0;
      for (let n = 0; n < frames; n += 1) {
        put(n, last);
        const next = c * last - d * d * older;
        older = last;
        last = next;
      }
    }
  }

  /** Повторы через три восьмых. Два круга, чтобы эхо конца петли дозвучало в её начале. */
  function addEcho() {
    const wet = new Float32Array(size);
    let low = 0;
    for (let n = 0; n < size * 2; n += 1) {
      const k = n % size;
      const from = (k - ECHO.delay + size) % size;
      low += ECHO.damp * (send[from] + wet[from] * ECHO.feedback - low);
      wet[k] = low;
    }
    for (let k = 0; k < size; k += 1) { left[k] += wet[k]; right[k] += wet[k]; }
  }

  function level() {
    let power = 0;
    for (let k = 0; k < size; k += 1) power += left[k] * left[k] + right[k] * right[k];
    const gain = LEVEL / Math.sqrt(power / (2 * size));
    for (let k = 0; k < size; k += 1) { left[k] *= gain; right[k] *= gain; }
  }
}
