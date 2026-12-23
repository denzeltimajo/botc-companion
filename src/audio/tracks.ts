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

function waltz(kit: Kit, theme: typeof THEME_A, at: number, voice: 'box' | 'harp' | 'flute' | 'none', padded: boolean) {
  const bar = WALTZ_BEAT * 3;
  theme.chords.forEach((chord, i) => {
    const start = at + i * bar;
    const [bass, ...upper] = chord.map(n) as [number, ...number[]];
    kit.pluck(bass, start, 0.62);
    for (const beat of [1, 2]) upper.forEach((note, k) => kit.pluck(note, start + beat * WALTZ_BEAT + k * 0.014, 0.26));
    if (padded && i % 2 === 0) kit.pad([bass + 12, ...upper.slice(0, 2)], start, bar * 2, 0.32);
  });
  if (voice === 'none') return;
  let cursor = at;
  for (const bars of theme.melody)
    for (const [name, beats] of bars) {
      const note = n(name);
      const length = beats * WALTZ_BEAT;
      if (voice === 'box') kit.box(note + 12, cursor, 0.42);
      else if (voice === 'harp') kit.pluck(note, cursor, 0.6);
      else kit.flute(note, cursor, length * 0.94, 0.5);
      cursor += length;
    }
}

const day: Track = {
  id: 'day',
  name: 'Town square',
  section: 16 * 3 * WALTZ_BEAT,
  play(kit, section, at) {
    switch (section % 6) {
      case 0:
        return waltz(kit, THEME_A, at, 'box', false);
      case 1:
        return waltz(kit, THEME_A, at, 'harp', true);
      case 2:
        return waltz(kit, THEME_B, at, 'flute', true);
      case 3:
        return waltz(kit, THEME_A, at, 'none', true);
      case 4:
        return waltz(kit, THEME_B, at, 'box', false);
      default:
        return waltz(kit, THEME_A, at, 'flute', true);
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
    const low = ['D2', 'D2', 'Eb2', 'D2'].map(n);
    for (let beat = 0; beat < 16; beat++) {
      const start = at + beat * VOTE_BEAT;
      const root = low[Math.floor(beat / 4)]!;
      if (beat % 2 === 0) kit.heart(start, 0.5);
      kit.pluck(root, start, 0.55);
      kit.pluck(root + 12, start + VOTE_BEAT / 2, 0.26);
      if (section % 2 === 1 && beat % 4 === 3) kit.pluck(root + 19, start + VOTE_BEAT / 2, 0.3);
    }
    kit.pad([n('D3'), n('A3')], at, 8 * VOTE_BEAT, 0.4);
    kit.pad([n('Eb3'), n('Bb3')], at + 8 * VOTE_BEAT, 4 * VOTE_BEAT, 0.42);
    kit.pad([n('D3'), n('A3'), n('F4')], at + 12 * VOTE_BEAT, 4 * VOTE_BEAT, 0.42);
    if (section % 2 === 1) [n('A5'), n('Bb5'), n('A5')].forEach((note, i) => kit.box(note, at + (6 + i * 4) * VOTE_BEAT, 0.2));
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
    climb.forEach((note, i) => kit.pluck(note, at + i * 0.5, 0.28 + i * 0.03));
    kit.box(climb[5]! + 12, at + 4 + random() * 0.05, 0.24);
    kit.box(climb[4]! + 12, at + 5.5, 0.18);
  },
};

const FINALE: string[][] = [
  ['D3', 'F3', 'A3', 'D4'],
  ['Bb2', 'F3', 'Bb3', 'D4'],
  ['G2', 'G3', 'Bb3', 'D4'],
  ['A2', 'E3', 'A3', 'C#4'],
];

const finale: Track = {
  id: 'finale',
  name: 'Last bell',
  section: 9,
  play(kit, section, at) {
    const chord = FINALE[section % FINALE.length]!.map(n);
    kit.pad(chord, at, 9, 0.7);
    kit.pluck(chord[0]! - 12, at, 0.6);
    chord.slice(1).forEach((note, i) => kit.pluck(note + 12, at + 1.5 + i * 0.75, 0.34));
    if (section % 2 === 0) kit.bell(n('D3'), at, 0.36, 9);
  },
};

export const TRACKS: Track[] = [day, night, vote, dawn, finale];
export const trackById = (id: string): Track | undefined => TRACKS.find((t) => t.id === id);
