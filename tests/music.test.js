import test from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_VERSION, createState, restoreState } from '../src/game.js';
import { BAR, CHORDS, createScore, LOOP_BEATS, midi } from '../src/score.js';
import { LOOP_FRAMES, RATE, renderLoop } from '../src/synth.js';
import { exportCode } from '../src/transfer.js';

const score = createScore();

test('ноты стоят внутри петли, мелодия не накладывается сама на себя', () => {
  assert.equal(midi('A4'), 69);
  assert.equal(midi('Ab3'), 56);
  for (const n of score) {
    assert.ok(n.at >= 0 && n.at < LOOP_BEATS && n.length > 0 && n.volume > 0);
    assert.ok(n.note === null || Number.isInteger(n.note));
  }
  const melody = score.filter((n) => n.voice === 'bell');
  melody.forEach((n, i) => { if (i) assert.ok(n.at > melody[i - 1].at); });
  for (let bar = 0; bar < LOOP_BEATS / BAR; bar += 1) assert.ok(score.some((n) => n.voice === 'keys' && Math.floor(n.at / BAR) === bar));
});

test('мелодия не спорит с аккордом', () => {
  for (const n of score.filter((x) => x.voice === 'bell')) {
    const { bass, notes } = CHORDS[n.chord];
    for (const c of [...bass, ...notes]) assert.notEqual((n.note - midi(c)) % 12, 1, `такт ${Math.floor(n.at / BAR) + 1}: ${n.note} и ${c}`);
  }
});

test('петля тихая, без перегруза и без щелчка на стыке', async () => {
  let pauses = 0;
  const [left, right] = await renderLoop(() => { pauses += 1; });
  assert.ok(pauses > 20, 'работа разбита на порции');
  assert.equal(left.length, LOOP_FRAMES);
  assert.ok(LOOP_FRAMES / RATE > 60);
  for (const data of [left, right]) {
    let peak = 0;
    let power = 0;
    for (const x of data) { peak = Math.max(peak, Math.abs(x)); power += x * x; }
    assert.ok(peak < 0.3, `пик ${peak}`);
    assert.ok(Math.abs(Math.sqrt(power / data.length) - 0.014) < 0.003);
    assert.ok(Math.abs(data[0] - data.at(-1)) < 0.01);
  }
});

test('первая нота мелодии звучит на своей высоте', async () => {
  const [left] = await renderLoop();
  const loud = (note) => {
    const w = (2 * Math.PI * 440 * 2 ** ((note - 69) / 12)) / RATE;
    let re = 0;
    let im = 0;
    for (let n = 1000; n < 13000; n += 1) { re += left[n] * Math.cos(w * n); im += left[n] * Math.sin(w * n); }
    return Math.hypot(re, im);
  };
  const first = midi('E5');
  for (const other of [first - 1, first + 1]) assert.ok(loud(first) > loud(other) * 5);
});

test('музыка — настройка устройства: сохраняется, но в код не попадает', () => {
  assert.equal(createState().music, true);
  assert.equal(restoreState({ version: SAVE_VERSION, music: false }).music, false);
  assert.equal(restoreState({ version: SAVE_VERSION, muted: true }).music, false, 'в старом сохранении звук был выключен');
  assert.equal(restoreState({ version: SAVE_VERSION, muted: true, music: true }).music, true);
  assert.ok(!('music' in JSON.parse(atob(exportCode(createState()).split(':')[1]))));
});
