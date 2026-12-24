import { n, type Kit } from './instruments';

/** A looping piece. `play` schedules one section at a time, starting at `at`. */
export interface Track {
  id: string;
  name: string;
  /** Seconds per section. */
  section: number;
  play(kit: Kit, section: number, at: number, random: () => number): void;
}

type Chord = [bass: string, ...rest: string[]];

const DM: Chord = ['D2', 'A3', 'D4', 'F4'];
const GM: Chord = ['G2', 'Bb3', 'D4', 'G4'];
const BB: Chord = ['Bb2', 'Bb3', 'D4', 'F4'];
const F: Chord = ['F2', 'A3', 'C4', 'F4'];
const C: Chord = ['C2', 'G3', 'C4', 'E4'];
const A7: Chord = ['A2', 'G3', 'C#4', 'E4'];

const WALTZ_BEAT = 60 / 92;

/** [note, beats] pairs, one inner list per bar of three. */
type Melody = Array<Array<[string, number]>>;

const THEME_A: { chords: Chord[]; melody: Melody } = {
  chords: [DM, DM, GM, DM, BB, F, GM, A7, DM, C, BB, F, GM, DM, A7, DM],
  melody: [
    [['A4', 2], ['D5', 1]],
    [['F5', 2], ['E5', 1]],
    [['D5', 1], ['Bb4', 1], ['G4', 1]],
    [['A4', 3]],
    [['D5', 2], ['F5', 1]],
    [['C5', 2], ['A4', 1]],
    [['Bb4', 1], ['A4', 1], ['G4', 1]],
    [['A4', 2], ['C#5', 1]],
    [['D5', 2], ['A4', 1]],
    [['E5', 2], ['C5', 1]],
    [['F5', 1], ['E5', 1], ['D5', 1]],
    [['C5', 2], ['A4', 1]],
    [['Bb4', 2], ['D5', 1]],
    [['A4', 2], ['F4', 1]],
    [['E4', 1], ['G4', 1], ['C#5', 1]],
    [['D5', 3]],
  ],
};

const THEME_B: typeof THEME_A = {
  chords: [F, C, DM, BB, F, C, BB, C, F, C, DM, A7, BB, GM, A7, DM],
  melody: [
    [['C5', 1], ['F5', 1], ['A5', 1]],
    [['G5', 2], ['E5', 1]],
    [['F5', 2], ['D5', 1]],
    [['Bb4', 1], ['D5', 1], ['F5', 1]],
    [['A5', 2], ['F5', 1]],
    [['E5', 2], ['G5', 1]],
    [['D5', 1], ['F5', 1], ['Bb5', 1]],
    [['G5', 3]],
    [['F5', 2], ['C5', 1]],
    [['E5', 2], ['G5', 1]],
    [['F5', 1], ['E5', 1], ['D5', 1]],
    [['C#5', 2], ['A4', 1]],
    [['D5', 2], ['Bb4', 1]],
    [['G4', 1], ['Bb4', 1], ['D5', 1]],
    [['C#5', 2], ['E5', 1]],
    [['D5', 3]],
  ],
};

/** Warm strings, a slow waltz on felt piano underneath, and every other time round a melody on top. */
function waltz(kit: Kit, theme: typeof THEME_A, at: number, voice: 'box' | 'keys' | 'flute' | null) {
  const bar = WALTZ_BEAT * 3;
  theme.chords.forEach((chord, i) => {
    const start = at + i * bar;
    const [bass, low, middle, high] = chord.map(n) as [number, number, number, number];
    kit.keys(bass + 12, start, 0.4);
    kit.keys(low, start + WALTZ_BEAT, 0.15);
    kit.keys(i % 2 === 0 ? middle : high, start + WALTZ_BEAT * 2, 0.17);
    // The strings change with the harmony, and hold a chord that comes twice.
    if (chord === theme.chords[i - 1]) return;
    const bars = chord === theme.chords[i + 1] ? 2 : 1;
    kit.pad([bass + 12, low, middle], start, bar * bars, 0.46, 0.8);
  });
  if (!voice) return;
  let cursor = at;
  for (const bars of theme.melody)
    for (const [name, beats] of bars) {
      const note = n(name);
      const length = beats * WALTZ_BEAT;
      if (voice === 'box') kit.box(note + 12, cursor, 0.3);
      else if (voice === 'keys') kit.keys(note, cursor, 0.42);
      else kit.flute(note, cursor, length * 0.94, 0.42);
      cursor += length;
    }
}

const day: Track = {
  id: 'day',
  name: 'Town square',
  section: 16 * 3 * WALTZ_BEAT,
  play(kit, section, at) {
    // People are talking over this, so it leaves them room half of the time.
    switch (section % 6) {
      case 0:
        return waltz(kit, THEME_A, at, 'flute');
      case 2:
        return waltz(kit, THEME_B, at, 'keys');
      case 4:
        return waltz(kit, THEME_A, at, 'box');
      default:
        return waltz(kit, section % 6 === 3 ? THEME_B : THEME_A, at, null);
    }
  },
};

const NIGHT_CHORDS: string[][] = [
  ['D3', 'A3', 'E4', 'F4'],
  ['Bb2', 'F3', 'A3', 'D4'],
  ['G2', 'D3', 'Bb3', 'F4'],
  ['A2', 'E3', 'A3', 'D4'],
];
const NIGHT_NOTES = ['D5', 'F5', 'G5', 'A5', 'C6', 'D6'].map(n);

const night: Track = {
  id: 'night',
  name: 'Eyes closed',
  section: 10,
  play(kit, section, at, random) {
    const chord = NIGHT_CHORDS[section % NIGHT_CHORDS.length]!.map(n);
    kit.pad(chord, at, 10, 0.62);
    kit.pad([n('D2')], at, 10, 0.5);
    if (section % 2 === 0) kit.wind(at, 16, 0.7);
    if (section % 4 === 0) kit.bell(n('D3'), at + 0.4, 0.34, 9);
    let time = at + 1 + random() * 2;
    let step = Math.floor(random() * NIGHT_NOTES.length);
    while (time < at + 9) {
      kit.box(NIGHT_NOTES[step]!, time, 0.16 + random() * 0.14);
      step = Math.max(0, Math.min(NIGHT_NOTES.length - 1, step + (random() < 0.5 ? -1 : 1) * (random() < 0.75 ? 1 : 2)));
      time += 1.4 + random() * 2.4;
    }
  },
};

const VOTE_BEAT = 60 / 76;

const vote: Track = {
  id: 'vote',
  name: 'Show of hands',
  section: 16 * VOTE_BEAT,
  play(kit, section, at) {
    const beat = (count: number) => at + count * VOTE_BEAT;
    // A heartbeat, and low strings that lean up by the smallest step there is before they sink back.
    for (let i = 0; i < 16; i += 2) kit.heart(beat(i), 0.5);
    kit.drum(beat(0), 0.5);
    kit.drum(beat(8), 0.44);
    kit.drum(beat(12), 0.36);
    kit.pad([n('D2'), n('A2'), n('D3')], beat(0), 8 * VOTE_BEAT, 0.9, 1);
    kit.pad([n('Eb2'), n('Bb2'), n('Eb3')], beat(8), 4 * VOTE_BEAT, 0.9, 1);
    kit.pad([n('D2'), n('A2'), n('D3')], beat(12), 4 * VOTE_BEAT, 0.9, 1);
    kit.pad([n('A3'), n('F4')], beat(4), 4 * VOTE_BEAT, 0.42, 1.2);
    kit.pad([n('Bb3'), n('G4')], beat(8), 4 * VOTE_BEAT, 0.46, 1.2);
    if (section % 2 === 0) return;
    for (const [name, from, length] of [
      ['A4', 1, 5],
      ['Bb4', 8, 3.5],
      ['A4', 12, 3.5],
    ] as const)
      kit.flute(n(name), beat(from), length * VOTE_BEAT, 0.2);
  },
};

const DAWN_CHORDS: string[][] = [
  ['F2', 'C3', 'A3', 'C4'],
  ['C3', 'G3', 'C4', 'E4'],
  ['Bb2', 'F3', 'Bb3', 'D4'],
  ['F2', 'C3', 'A3', 'F4'],
];

const dawn: Track = {
  id: 'dawn',
  name: 'First light',
  section: 8,
  play(kit, section, at, random) {
    const chord = DAWN_CHORDS[section % DAWN_CHORDS.length]!.map(n);
    kit.pad(chord, at, 8, 0.6);
    const climb = [chord[1]!, chord[2]!, chord[3]!, chord[1]! + 12, chord[2]! + 12, chord[3]! + 12];
    climb.forEach((note, i) => kit.keys(note, at + i * 0.55, 0.24 + i * 0.02));
    kit.box(climb[5]! + 12, at + 4 + random() * 0.05, 0.24);
    kit.box(climb[4]! + 12, at + 5.5, 0.18);
  },
};

/** A chord, and what the flute answers every other time round: note, start and length in seconds. */
const FINALE: Array<{ chord: string[]; answer: Array<[string, number, number]> }> = [
  { chord: ['D3', 'F3', 'A3', 'D4'], answer: [['A4', 1, 3], ['F4', 4.2, 3.4]] },
  { chord: ['Bb2', 'F3', 'Bb3', 'D4'], answer: [['D5', 1, 2], ['C5', 3.1, 1.3], ['Bb4', 4.6, 3.2]] },
  { chord: ['G2', 'G3', 'Bb3', 'D4'], answer: [['Bb4', 1, 2], ['A4', 3.1, 1.3], ['G4', 4.6, 3.2]] },
  { chord: ['A2', 'E3', 'A3', 'C#4'], answer: [['E4', 1, 3], ['C#5', 4.2, 3.6]] },
];

const finale: Track = {
  id: 'finale',
  name: 'Last bell',
  section: 9,
  play(kit, section, at) {
    const { chord, answer } = FINALE[section % FINALE.length]!;
    const [bass, ...upper] = chord.map(n) as [number, ...number[]];
    kit.pad([bass, ...upper], at, 9, 0.8);
    kit.keys(bass, at, 0.42);
    upper.forEach((note, i) => kit.keys(note, at + 1.5 + i * 1.5, 0.28));
    if (section % 2 === 0) kit.bell(n('D3'), at, 0.36, 9);
    if (section % 8 >= 4) for (const [name, from, length] of answer) kit.flute(n(name), at + from, length, 0.34);
  },
};

export const TRACKS: Track[] = [day, night, vote, dawn, finale];
export const trackById = (id: string): Track | undefined => TRACKS.find((t) => t.id === id);
