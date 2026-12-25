// Все звуки синтезируются на лету, аудиофайлов нет.
let ctx = null;
let muted = false;
let asleep = false;

/** Общий для звуков и музыки. Вызывать после нажатия игрока, иначе браузер не даст звучать. */
export function audioContext() {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running' && !asleep && !document.hidden) ctx.resume();
  return ctx;
}

/** Пока игра скрыта, всё молчит и не тратит заряд; музыка продолжится с того же места. */
export function pauseAudio(paused) {
  asleep = paused;
  if (paused) ctx?.suspend();
  else ctx?.resume();
}

export const setMuted = (value) => { muted = value; };

function tone(freq, { at = 0, length = 0.12, volume = 0.08, type = 'sine', to = freq } = {}) {
  if (muted || asleep) return;
  audioContext();
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length);
}

export const sound = {
  coin(big) {
    if (big) tone(520, { length: 0.25, to: 1560, type: 'triangle', volume: 0.07 });
    const f = 1150 + Math.random() * 120;
    tone(f, { length: 0.07, volume: 0.05 });
    tone(f * 1.5, { at: 0.035, length: 0.14, volume: 0.04 });
  },
  crank() { for (let i = 0; i < 4; i += 1) tone(180 + i * 25, { at: i * 0.07, length: 0.05, type: 'square', volume: 0.03 }); },
  buy() { tone(520, { length: 0.09, type: 'triangle' }); tone(780, { at: 0.08, length: 0.16, type: 'triangle' }); },
  reward() { [660, 880, 1175].forEach((f, i) => tone(f, { at: i * 0.07, length: 0.18, type: 'triangle', volume: 0.06 })); },
  visitor() { [988, 1319, 1760].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.16, volume: 0.05 })); },
  escape() { [440, 370, 294].forEach((f, i) => tone(f, { at: i * 0.11, length: 0.16, type: 'square', volume: 0.025 })); },
  remelt() {
    tone(420, { length: 0.7, to: 70, type: 'sawtooth', volume: 0.05 });
    [392, 523, 659, 1047].forEach((f, i) => tone(f, { at: 0.7 + i * 0.09, length: 0.5, type: 'triangle', volume: 0.05 }));
  },
  /** Чем выше ранг (0–7), тем длиннее фанфара. */
  open(rank) {
    tone(260, { length: 0.08, to: 520, type: 'triangle', volume: 0.07 });
    const notes = [523, 659, 784, 1047, 1319, 1568, 2093, 2637].slice(0, rank < 2 ? 1 : rank + 1);
    notes.forEach((f, i) => tone(f, { at: 0.06 + i * 0.07, length: i === notes.length - 1 ? 0.5 : 0.16, type: 'triangle', volume: 0.05 }));
  },
};
