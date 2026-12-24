import type { PublicScene } from './publicState';

/** Nights have their own music. Everything else counts as day: before the game, every part of the day, and the end. */
export type Half = 'night' | 'day';

/** For each half a piece of music, `auto` to change with what is happening, or null for silence. */
export type MusicChoices = Record<Half, string | null>;

export const defaultMusic = (): MusicChoices => ({ night: 'night', day: 'auto' });

/** The piece written for each moment of a game. Null is silence. */
const SCORE = {
  lobby: 'day',
  join: 'day',
  night: 'night',
  card: 'night',
  wake: 'dawn',
  news: 'dawn',
  day: 'day',
  vote: 'vote',
  execution: null,
  ongoing: null,
  /** Somebody is explaining. */
  lesson: null,
  over: 'finale',
} as const satisfies Partial<Record<PublicScene, string | null>>;

export type Moment = keyof typeof SCORE;

export const scoreFor = (scene: PublicScene): string | null => (scene in SCORE ? SCORE[scene as Moment] : null);

/** What will really be heard. A song this screen does not have gives way to the app's own music. */
export const playable = (half: Half, choice: string | null, onScreen: readonly string[] | null): string | null =>
  choice === null || choice === 'auto' || !onScreen || onScreen.includes(choice) ? choice : defaultMusic()[half];

/** The music for this moment. `onScreen` lists what the screen can play, or is null while that is not known. */
export function trackFor(moment: Moment, music: MusicChoices, onScreen: readonly string[] | null): string | null {
  const half: Half = moment === 'night' || moment === 'card' ? 'night' : 'day';
  const choice = playable(half, music[half], onScreen);
  return choice === 'auto' ? SCORE[moment] : choice;
}

/** The choices saved on this phone. Older versions had one for the whole game, which carries over to both halves. */
export function savedMusic(saved: { music?: Partial<MusicChoices>; track?: string | null } | undefined): MusicChoices {
  if (saved?.music) return { ...defaultMusic(), ...saved.music };
  if (saved?.track === undefined || saved.track === 'auto') return defaultMusic();
  return { night: saved.track, day: saved.track };
}
