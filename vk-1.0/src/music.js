// Фоновая музыка. Петля один раз собирается в память и дальше просто крутится: это не нагружает телефон.
import { audioContext } from './sound.js';
import { RATE, renderLoop } from './synth.js';

const FADE = { in: 1.5, out: 0.25 }; // секунды

/** Музыка собирается порциями, чтобы игра в это время не подтормаживала. */
const breathe = () => new Promise((resolve) => { setTimeout(resolve); });

async function buildLoop(ctx) {
  const channels = await renderLoop(breathe);
  const buffer = ctx.createBuffer(channels.length, channels[0].length, RATE);
  channels.forEach((data, i) => buffer.getChannelData(i).set(data));
  return buffer;
}

let wanted = false;
let touched = false; // браузер не даёт звучать, пока игрок ничего не нажал
let loop = null; // обещание с готовой петлёй
let playing = null; // { source, gain }

async function update() {
  if (wanted && touched && !playing) {
    const ctx = audioContext();
    loop ??= buildLoop(ctx);
    let buffer;
    try { buffer = await loop; } catch { return; } // без музыки играть можно
    if (!wanted || playing) return; // пока собирали, всё изменилось
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE.in);
    source.connect(gain).connect(ctx.destination);
    source.start();
    playing = { source, gain };
  } else if (!wanted && playing) {
    const { source, gain } = playing;
    const now = audioContext().currentTime;
    playing = null;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE.out / 4);
    source.stop(now + FADE.out * 2);
  }
}

export function setMusic(on) {
  wanted = on;
  update();
}

/** Вызывается при каждом нажатии: первое разрешает музыку, остальные будят её после звонка или сна. */
export function wakeMusic() {
  touched = true;
  if (wanted) audioContext();
  update();
}
