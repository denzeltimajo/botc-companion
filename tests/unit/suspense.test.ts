import { describe, expect, it } from 'vitest';
import { questionBefore } from '../../src/features/screen/useSuspense';
import { closeDay, endGame, startDay, startNight } from '../../src/game/game';
import { defaultControls, toPublicState, type PublicState } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import { ALL, seat, table } from './helpers';

const picture = (game: Parameters<typeof toPublicState>[0], volume = 0.7, suspense = true): PublicState =>
  toPublicState(game, { ...defaultControls(), volumes: { night: volume, day: volume }, suspense }, { card: null, guide: '', tips: true, joinUrl: null, lesson: null, tracks: null, now: 0, tokenLabel: (k) => k });

/** The end of a day on which `seatId` is executed. */
function dusk(seatId: string | null) {
  const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
  startNight(game, ALL, seededRng(1));
  startDay(game);
  game.day.morning = 'open';
  closeDay(game, seatId);
  return game;
}

describe('the end of a day', () => {
  it('goes from the execution to “the game goes on”, and from there into the night', () => {
    const game = dusk('s0');
    expect(picture(game).scene).toBe('execution');
    game.day.goesOn = true;
    expect(picture(game)).toMatchObject({ scene: 'ongoing', win: null, reveal: null, news: [] });
    startNight(game, ALL, seededRng(2));
    expect(picture(game).scene).toBe('night');
    startDay(game);
    game.day.morning = 'open';
    expect(picture(game).scene).toBe('day');
    closeDay(game, null);
    expect(picture(game).scene).toBe('execution');
  });

  it('asks the same question whether good wins, evil wins or nobody has won', () => {
    const asked = (['good', 'evil', null] as const).map((team) => {
      const game = dusk('s0');
      const before = picture(game);
      if (team) endGame(game, { team, reason: 'Because.' });
      else game.day.goesOn = true;
      const after = picture(game);
      expect(after.scene).toBe(team ? 'over' : 'ongoing');
      return questionBefore(before, after, null)!;
    });
    expect(asked[0]!.scene).toBe('question');
    expect(asked[1]).toEqual(asked[0]);
    expect(asked[2]).toEqual(asked[0]);
    expect(asked[0]).toMatchObject({ win: null, reveal: null });
  });

  it('does not ask unless the storyteller wants it to, which is not the case at first', () => {
    expect(defaultControls().suspense).toBe(false);
    for (const team of ['good', 'evil', null] as const) {
      const game = dusk('s0');
      const before = picture(game, 0.7, false);
      if (team) endGame(game, { team, reason: 'Because.' });
      else game.day.goesOn = true;
      expect(questionBefore(before, picture(game, 0.7, false), null)).toBeNull();
      // A phone that still runs an older version says nothing about it.
      const { suspense: _, ...older } = picture(game);
      expect(questionBefore(before, older as PublicState, null)).toBeNull();
    }
  });

  it('keeps asking when only a detail changes, and stops when the storyteller takes it back', () => {
    const game = dusk('s0');
    const execution = picture(game);
    game.day.goesOn = true;
    const answer = picture(game);
    const question = questionBefore(execution, answer, null);
    expect(question).not.toBeNull();
    expect(questionBefore(answer, picture(game, 0.2), question)).toBe(question);
    // Once it has been answered it stays answered.
    expect(questionBefore(answer, picture(game, 0.2), null)).toBeNull();
    expect(questionBefore(answer, execution, question)).toBeNull();
    startNight(game, ALL, seededRng(2));
    expect(questionBefore(answer, picture(game), question)).toBeNull();
  });

  it('only asks after an execution, and never when the screen has just joined', () => {
    const game = dusk('s0');
    const after = structuredClone(game);
    endGame(after, { team: 'good', reason: 'The Demon is dead.' });
    expect(questionBefore(null, picture(after), null)).toBeNull();
    game.day.execution = null;
    expect(picture(game).scene).toBe('day');
    expect(questionBefore(picture(game), picture(after), null)).toBeNull();
    game.day.morning = 'news';
    expect(questionBefore(picture(game), picture(after), null)).toBeNull();
  });

  it('is asked just the same when the Demon was executed and somebody else took over', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'scarletwoman', 'imp');
    startNight(game, ALL, seededRng(1));
    startDay(game);
    game.day.morning = 'open';
    closeDay(game, 's5');
    expect(game.win).toBeNull();
    expect(seat(game, 5).alive).toBe(false);
    const before = picture(game);
    game.day.goesOn = true;
    const question = questionBefore(before, picture(game), null);
    expect(question).toEqual({ ...before, scene: 'question' });
    expect(JSON.stringify([question, picture(game)])).not.toMatch(/scarlet|imp"|demon/i);
  });
});
