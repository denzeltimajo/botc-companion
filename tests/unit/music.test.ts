import { describe, expect, it } from 'vitest';
import { TRACKS } from '../../src/audio/tracks';
import type { ShowCard } from '../../src/game/cards';
import { endGame, startDay, startNight } from '../../src/game/game';
import { defaultMusic, defaultVolumes, playable, savedMusic, savedVolumes, scoreFor, type MusicChoices } from '../../src/game/music';
import { defaultControls, toPublicState, type ScreenControls } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import type { Lesson } from '../../src/game/lessons';
import type { Game } from '../../src/game/types';
import { ALL, table } from './helpers';

const OWN = TRACKS.map((t) => t.id);
type More = { scene?: ScreenControls['scene']; card?: ShowCard; tracks?: string[] | null; controls?: Partial<ScreenControls>; lesson?: Lesson };
const sound = (game: Game, music: MusicChoices, more: More = {}) =>
  toPublicState(
    game,
    { ...defaultControls(), ...more.controls, scene: more.scene ?? 'auto', music },
    { card: more.card ?? null, guide: '', tips: true, joinUrl: null, lesson: more.lesson ?? null, tracks: more.tracks === undefined ? OWN : more.tracks, now: 0, tokenLabel: (k) => k },
  ).music;
const playing = (game: Game, music: MusicChoices, more: More = {}) => sound(game, music, more).track;

/** Every moment of a game in order, and what plays there. */
const evening = (music: MusicChoices, more: More = {}) => through((game, extra) => playing(game, music, { ...more, ...extra }));

function through<T>(at: (game: Game, extra: More) => T): Record<string, T> {
  const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
  const heard: Record<string, T> = {};
  const listen = (moment: string, extra: More = {}) => (heard[moment] = at(game, extra));
  listen('before');
  startNight(game, ALL, seededRng(1));
  listen('night');
  listen('card', { card: { kind: 'grimoire' } satisfies ShowCard });
  startDay(game);
  listen('wake');
  game.day.morning = 'news';
  listen('news');
  game.day.morning = 'open';
  listen('day');
  game.day.vote = { by: 's0', target: 's1', stage: 'ready', running: false, order: [], cursor: -1, votes: [] };
  listen('vote');
  game.day.vote = null;
  game.day.execution = { seat: 's1', died: true, cause: 'vote' };
  listen('execution');
  game.day.goesOn = true;
  listen('ongoing');
  startNight(game, ALL, seededRng(2));
  listen('second night');
  endGame(game, { team: 'good', reason: 'The Demon is dead.' });
  listen('over');
  return heard;
}

describe('music for night and day', () => {
  it('plays at night and is silent for everything else, without anyone touching the settings', () => {
    const heard = evening({ night: 'night', day: null });
    expect(heard.night).toBe('night');
    expect(heard.card).toBe('night');
    expect(heard['second night']).toBe('night');
    for (const moment of ['before', 'wake', 'news', 'day', 'vote', 'execution', 'ongoing', 'over']) expect([moment, heard[moment]]).toEqual([moment, null]);
  });

  it('can be the other way round, or two different pieces', () => {
    expect(evening({ night: null, day: 'dawn' })).toMatchObject({ before: 'dawn', night: null, card: null, wake: 'dawn', vote: 'dawn', 'second night': null, over: 'dawn' });
    expect(evening({ night: 'vote', day: 'day' })).toMatchObject({ before: 'day', night: 'vote', wake: 'day', vote: 'day', 'second night': 'vote' });
  });

  it('follows the game by default, with a piece for each part of the day', () => {
    expect(evening(defaultMusic())).toEqual({
      before: 'day',
      night: 'night',
      card: 'night',
      wake: 'dawn',
      news: 'dawn',
      day: 'day',
      vote: 'vote',
      execution: null,
      ongoing: null,
      'second night': 'night',
      over: 'finale',
    });
    for (const id of Object.values(evening(defaultMusic()))) if (id) expect(OWN).toContain(id);
  });

  it('goes by the game and not by the picture, so the QR code can stay up from night to day', () => {
    for (const scene of ['guide', 'message', 'blank'] as const)
      expect(evening({ night: 'night', day: null }, { scene })).toEqual(evening({ night: 'night', day: null }));
  });

  it('plays the app’s own music when the chosen song is not on this screen', () => {
    const music = { night: 'file-Lullaby.mp3-123', day: 'file-Birds.mp3-9' };
    expect(evening(music, { tracks: [...OWN, music.night, music.day] })).toMatchObject({ night: music.night, day: music.day });
    expect(evening(music)).toEqual(evening(defaultMusic()));
    // Nothing is replaced before the screen has said what it has.
    expect(evening(music, { tracks: null })).toMatchObject({ night: music.night, day: music.day });
    expect(playable('day', null, OWN)).toBeNull();
  });

  it('carries over the one choice an older version saved', () => {
    expect(savedMusic(undefined)).toEqual(defaultMusic());
    expect(savedMusic({ track: 'auto' })).toEqual(defaultMusic());
    expect(savedMusic({ track: null })).toEqual({ night: null, day: null });
    expect(savedMusic({ track: 'vote' })).toEqual({ night: 'vote', day: 'vote' });
    expect(savedMusic({ track: 'vote', music: { night: 'night', day: null } })).toEqual({ night: 'night', day: null });
  });

  it('has a volume for the night and one for everything else', () => {
    const loud = through((game, extra) => sound(game, defaultMusic(), { ...extra, controls: { volumes: { night: 0.9, day: 0.2 } } }).volume);
    for (const [moment, volume] of Object.entries(loud)) expect([moment, volume]).toEqual([moment, ['night', 'card', 'second night'].includes(moment) ? 0.9 : 0.2]);
  });

  it('is muted from the morning until nightfall if the storyteller likes, and never at any other time', () => {
    const controls = { volumes: { night: 0.7, day: 0.5 }, muteDay: true };
    const heard = through((game, extra) => sound(game, defaultMusic(), { ...extra, controls }));
    for (const moment of ['wake', 'news', 'day', 'vote', 'execution', 'ongoing']) expect([moment, heard[moment]!.volume]).toEqual([moment, 0]);
    for (const [moment, volume] of [['before', 0.5], ['night', 0.7], ['card', 0.7], ['second night', 0.7], ['over', 0.5]] as const) expect([moment, heard[moment]!.volume]).toEqual([moment, volume]);
    // The piece stays the same, so it can go on where it was.
    expect(Object.values(heard).map((s) => s.track)).toEqual(Object.values(evening(defaultMusic())));
  });

  it('carries over the one volume an older version saved', () => {
    expect(savedVolumes(undefined)).toEqual(defaultVolumes());
    expect(savedVolumes({ volume: 0.35 })).toEqual({ night: 0.35, day: 0.35 });
    expect(savedVolumes({ volume: 0 })).toEqual({ night: 0, day: 0 });
    expect(savedVolumes({ volume: 0.35, volumes: { day: 0.1 } })).toEqual({ night: defaultVolumes().night, day: 0.1 });
  });

  it('plays a link like any other piece, and keeps it away from tutorials', () => {
    const [night, day] = ['youtube:dQw4w9WgXcQ', 'youtube:list:PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf'];
    const heard = evening({ night, day }, { tracks: [...OWN, night, day] });
    for (const [moment, track] of Object.entries(heard)) expect([moment, track]).toEqual([moment, ['night', 'card', 'second night'].includes(moment) ? night : day]);
    // One that cannot be played gives way to the app's own music.
    expect(evening({ night, day }, { tracks: [...OWN, day] })).toMatchObject({ night: 'night', day });
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    const lesson: Lesson = { deck: 'intro', at: 0, picks: [] };
    expect(playing(game, { night, day }, { tracks: [...OWN, night, day], lesson })).toBeNull();
  });

  it('knows what belongs to a picture sent by an older phone', () => {
    expect([scoreFor('night'), scoreFor('vote'), scoreFor('execution'), scoreFor('guide')]).toEqual(['night', 'vote', null, null]);
  });
});
