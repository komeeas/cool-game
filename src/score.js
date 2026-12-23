// Пьеса для фона: 32 такта по 4 доли, до мажор, как и фанфары капсул. Здесь только ноты, звучание — в synth.js.
export const BPM = 88;
export const BAR = 4;
const SWING = 0.08; // слабые восьмые чуть запаздывают, в долях

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'A5' или 'Ab5' -> номер ноты MIDI. */
export function midi(name) {
  const [, letter, flat, octave] = name.match(/^([A-G])(b?)(\d)$/);
  return 12 * (Number(octave) + 1) + STEPS[letter] - (flat ? 1 : 0);
}

/** Аккорды: бас и мягкие созвучия над ним. */
export const CHORDS = {
  C: { bass: ['C2', 'G2'], notes: ['E3', 'A3', 'D4', 'G4'] },
  Am: { bass: ['A2', 'E2'], notes: ['G3', 'C4', 'E4'] },
  Dm: { bass: ['D2', 'A2'], notes: ['F3', 'A3', 'C4'] },
  G: { bass: ['G2', 'D2'], notes: ['F3', 'A3', 'D4'] },
  Em: { bass: ['E2', 'B2'], notes: ['G3', 'B3', 'D4'] },
  F: { bass: ['F2', 'C2'], notes: ['A3', 'C4', 'E4'] },
  Fm: { bass: ['F2', 'C2'], notes: ['Ab3', 'C4', 'D4'] },
};

// Такт: аккорд и мелодия «доля нота длина». Последняя часть без мелодии, чтобы ухо отдохнуло.
const PARTS = [
  // Тема
  ['C', '0 E5 1, 1 G5 .5, 1.5 A5 1, 3 G5 1'],
  ['Am', '0 E5 1.5, 1.5 D5 .5, 2 C5 2'],
  ['Dm', '0 D5 1, 1 F5 .5, 1.5 A5 1, 3 F5 1'],
  ['G', '0 D5 3'],
  ['Em', '0 G5 1, 1 E5 .5, 1.5 D5 1, 3 B4 1'],
  ['Am', '0 C5 1.5, 1.5 D5 .5, 2 E5 2'],
  ['Dm', '0 F5 1, 1 E5 .5, 1.5 D5 1, 3 A4 1'],
  ['G', '0 D5 3'],
  // Тема с другим окончанием
  ['C', '0 E5 1, 1 G5 .5, 1.5 A5 1, 3 G5 .5, 3.5 A5 .5'],
  ['Am', '0 E5 1.5, 1.5 G5 .5, 2 A5 2'],
  ['Dm', '0 A5 1, 1 F5 .5, 1.5 D5 1, 3 E5 1'],
  ['G', '0 D5 2, 3 A4 .5, 3.5 D5 .5'],
  ['Em', '0 E5 1, 1 G5 .5, 1.5 B5 1, 3 G5 1'],
  ['Am', '0 A5 1.5, 1.5 G5 .5, 2 E5 2'],
  ['G', '0 D5 1, 1 E5 .5, 1.5 F5 1, 3 D5 1'],
  ['C', '0 C5 3'],
  // Середина
  ['F', '0 A5 1.5, 1.5 G5 .5, 2 E5 2'],
  ['G', '0 D5 1.5, 1.5 E5 .5, 2 G5 2'],
  ['Em', '0 G5 1, 1 E5 .5, 1.5 D5 1, 3 E5 1'],
  ['Am', '0 C5 3'],
  ['F', '0 A4 1, 1 C5 .5, 1.5 E5 1, 3 G5 1'],
  ['Fm', '0 F5 1.5, 1.5 D5 .5, 2 C5 2'],
  ['C', '0 E5 1.5, 1.5 D5 .5, 2 C5 2'],
  ['G', '0 D5 3'],
  // Передышка: вместо мелодии редкие колокольчики
  ['C', ''],
  ['Am', '2 E6 1, 3 C6 1'],
  ['Dm', ''],
  ['G', '2 D6 1, 3 A5 1'],
  ['Em', ''],
  ['Am', '2 E6 1, 3 G6 1'],
  ['Dm', '0 F5 1, 1 E5 .5, 1.5 D5 1, 3 A4 1'],
  ['G', '0 D5 2.5'],
];

export const LOOP_BEATS = PARTS.length * BAR;

const swung = (beat) => (beat % 1 === 0.5 ? beat + SWING : beat);

/** Все ноты петли: { voice, at, note, length, volume }, время в долях. У ударных note нет. */
export function createScore() {
  const out = [];
  PARTS.forEach(([name, melody], bar) => {
    const chord = CHORDS[name];
    const start = bar * BAR;
    const add = (voice, beat, note, length, volume) => out.push({ voice, at: start + swung(beat), note, length, volume, chord: name });
    const calm = bar >= 24; // в передышке ударные тише

    for (const item of melody ? melody.split(', ') : []) {
      const [beat, note, length] = item.split(' ');
      add('bell', Number(beat), midi(note), Number(length), Number(beat) === 0 ? 1 : 0.8);
    }
    // Аккорд берётся перебором, как на гитаре; ритм через такт меняется.
    for (const [beat, length, volume] of bar % 2 ? [[0, 1.4, 1], [2.5, 1.4, 0.7]] : [[0, 1.4, 1], [1.5, 1, 0.65], [3, 0.9, 0.75]]) {
      chord.notes.forEach((note, i) => add('keys', beat + i * 0.03, midi(note), length, volume));
    }
    const [root, fifth] = chord.bass.map(midi);
    add('bass', 0, root, 1.4, 1);
    add('bass', 1.5, root, 0.4, 0.6);
    add('bass', 2, fifth, 1.4, 0.85);
    add('bass', 3.5, fifth, 0.4, 0.55);

    if (!calm) { add('kick', 0, null, 0.3, 1); add('kick', 2, null, 0.3, 0.7); }
    for (const beat of [1, 3]) add('click', beat, null, 0.06, calm ? 0.4 : 1);
    for (let i = 0; i < 8; i += 1) add('shaker', i / 2, null, 0.07, (i % 2 ? 1 : 0.55) * (calm ? 0.6 : 1));
  });
  return out;
}
