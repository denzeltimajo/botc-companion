import { describe, expect, it } from 'vitest';
import type { Kit } from '../../src/audio/instruments';
import { TRACKS, type Track } from '../../src/audio/tracks';
import { seededRng } from '../../src/game/random';

interface Sound {
  voice: string;
  note: number;
  from: number;
  to: number;
}

/** Writes down what a piece plays, instead of playing it. Notes last as long as they are clearly heard. */
function listen(track: Track, sections: number): Sound[] {
  const heard: Sound[] = [];
  const add = (voice: string, note: number, from: number, length: number) => heard.push({ voice, note, from, to: from + length });
  const kit = {
    keys: (note, at) => add('keys', note, at, 0.9),
    box: (note, at) => add('box', note, at, 0.7),
    bell: (note, at) => add('bell', note, at, 2.5),
    flute: (note, at, length) => add('flute', note, at, length),
    pad: (notes, at, length, _velocity, fade) => {
      for (const note of notes) add('pad', note, at + (fade === undefined ? 1 : fade * 0.6), length - (fade === undefined ? 0.4 : fade * 0.3));
    },
    heart: (at) => add('heart', 0, at, 0),
    drum: (at) => add('drum', 0, at, 0),
    tick: () => undefined,
    knock: () => undefined,
    wind: () => undefined,
  } satisfies Omit<Kit, 'ctx'> as unknown as Kit;
  const random = seededRng(1);
  for (let i = 0; i < sections; i++) track.play(kit, i, i * track.section, random);
  return heard;
}

describe('the music', () => {
  it('never lets two notes a half step apart rub against each other', () => {
    // The night piece does it on purpose, softly, with two notes of one chord.
    for (const track of TRACKS.filter((t) => t.id !== 'night')) {
      const notes = listen(track, 12).filter((s) => s.note > 0);
      const rubs = notes.flatMap((a, i) =>
        notes.slice(i + 1).flatMap((b) => {
          const together = Math.min(a.to, b.to) - Math.max(a.from, b.from);
          return Math.abs(a.note - b.note) === 1 && together > 0.35 ? [`${track.name}: ${a.voice} ${a.note}, ${b.voice} ${b.note} at ${Math.max(a.from, b.from).toFixed(1)}s`] : [];
        }),
      );
      expect(rubs).toEqual([]);
    }
  });

  it('stays inside its section, so pieces loop and fade without gaps or pile-ups', () => {
    for (const track of TRACKS) {
      const heard = listen(track, 6);
      expect(Math.min(...heard.map((s) => s.from))).toBeGreaterThanOrEqual(0);
      expect(Math.max(...heard.map((s) => s.from))).toBeLessThan(6 * track.section);
      // Something new at least every ten seconds, and never a flurry.
      const starts = [...new Set(heard.map((s) => s.from))].sort((a, b) => a - b);
      expect(Math.max(...starts.slice(1).map((t, i) => t - starts[i]!))).toBeLessThan(10);
      expect(heard.length / (6 * track.section)).toBeLessThan(5);
    }
  });
});
