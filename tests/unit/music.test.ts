import { describe, expect, it } from 'vitest';
import { TRACKS } from '../../src/audio/tracks';
import type { ShowCard } from '../../src/game/cards';
import { endGame, startDay, startNight } from '../../src/game/game';
import { defaultMusic, playable, savedMusic, scoreFor, type MusicChoices } from '../../src/game/music';
import { defaultControls, toPublicState, type ScreenControls } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import type { Game } from '../../src/game/types';
import { ALL, table } from './helpers';

const OWN = TRACKS.map((t) => t.id);
const playing = (game: Game, music: MusicChoices, more: { scene?: ScreenControls['scene']; card?: ShowCard; tracks?: string[] | null } = {}) =>
  toPublicState(
    game,
    { ...defaultControls(), scene: more.scene ?? 'auto', music },
    { card: more.card ?? null, guide: '', tips: true, joinUrl: null, lesson: null, tracks: more.tracks === undefined ? OWN : more.tracks, now: 0, tokenLabel: (k) => k },
  ).music.track;

/** Every moment of a game in order, and what plays there. */
function evening(music: MusicChoices, more: Parameters<typeof playing>[2] = {}): Record<string, string | null> {
  const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
  const heard: Record<string, string | null> = {};
  const listen = (moment: string, extra = {}) => (heard[moment] = playing(game, music, { ...more, ...extra }));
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

  it('knows what belongs to a picture sent by an older phone', () => {
    expect([scoreFor('night'), scoreFor('vote'), scoreFor('execution'), scoreFor('guide')]).toEqual(['night', 'vote', null, null]);
  });
});
