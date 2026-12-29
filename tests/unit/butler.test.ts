import { describe, expect, it } from 'vitest';
import { butlerNote, butlerRule, closeVote, countBy, goOn, onTheBlock, setNominee, startCount, tallyOf, toggleExtra, toggleVote, votesToBlock } from '../../src/game/day';
import { killSeat, placeToken } from '../../src/game/effects';
import { counted, defaultControls, toPublicState } from '../../src/game/publicState';
import type { Game, RoleId } from '../../src/game/types';
import { table } from './helpers';

/** P0 is the Butler and P1 the master. P4 has been nominated, and the count has begun. */
function counting(...roles: RoleId[]): Game {
  const game = table(...(roles.length ? roles : (['butler', 'empath', 'monk', 'saint', 'spy', 'imp'] as RoleId[])));
  game.stage = 'day';
  game.cycle = 1;
  game.day = { morning: 'open', nominations: [], vote: null, execution: null, goesOn: false };
  placeToken(game, 's1', 'master', 'butler');
  setNominee(game, 's2', 's4');
  startCount(game, 'names');
  return game;
}
const vote = (game: Game, ...ids: string[]) => ids.forEach((id) => toggleVote(game, id));
const extras = { card: null, guide: '', tips: true, joinUrl: null, lesson: null, now: 0, tracks: [], tokenLabel: (kind: string) => kind };

describe('A Butler who keeps their hand down although their master votes', () => {
  it('is mentioned to the storyteller, together with a way to count them', () => {
    const game = counting();
    expect(butlerNote(game, [])).toBeNull();
    vote(game, 's1');
    expect(butlerNote(game, game.day.vote!.votes)).toBe('P1 voted, but P0, their Butler, did not. Tap +1 to count one more vote. The screen does not say whose it is.');
    vote(game, 's0');
    expect(butlerNote(game, game.day.vote!.votes)).toBeNull();
  });

  it('can be counted with one more vote, and not counted again', () => {
    const game = counting();
    vote(game, 's1', 's2');
    toggleExtra(game);
    expect([tallyOf(game.day.vote!), game.day.vote!.votes]).toEqual([3, ['s1', 's2']]);
    expect(butlerNote(game, game.day.vote!.votes, 1)).toBe('You added one vote for P0, the Butler of P1.');
    toggleExtra(game);
    expect(tallyOf(game.day.vote!)).toBe(2);
  });

  it('is never counted twice: their own hand takes the place of the extra vote', () => {
    const game = counting();
    vote(game, 's1');
    toggleExtra(game);
    vote(game, 's0');
    expect([tallyOf(game.day.vote!), game.day.vote!.votes, game.day.vote!.extra]).toEqual([2, ['s1', 's0'], 0]);
    // Anybody else's hand is simply one more.
    toggleExtra(game);
    vote(game, 's2');
    expect(tallyOf(game.day.vote!)).toBe(4);
  });

  it('decides like any other vote who is about to die, and what it takes to change that', () => {
    const game = counting();
    vote(game, 's1', 's2');
    toggleExtra(game);
    expect(closeVote(game)).toMatchObject({ votes: ['s1', 's2'], extra: 1, needed: 3, outcome: 'block' });
    expect(onTheBlock(game)).toEqual({ seat: 's4', votes: 3, tied: false });
    expect(votesToBlock(game)).toBe(4);
    expect(game.log.at(-1)?.text).toBe('P2 nominated P4: 3 votes, 3 needed. You added one of them.');
    // Three raised hands for somebody else are a tie.
    setNominee(game, 's1', 's5');
    startCount(game, 'names');
    vote(game, 's0', 's1', 's2');
    expect(closeVote(game)?.outcome).toBe('tie');
  });

  it('leaves no trace of the extra vote without one', () => {
    const game = counting();
    vote(game, 's1', 's2', 's3');
    expect(closeVote(game)).not.toHaveProperty('extra');
    expect(game.log.at(-1)?.text).toBe('P2 nominated P4: 3 votes, 3 needed.');
  });

  it('starts every count without it, and keeps it when the way of counting changes', () => {
    const game = counting();
    toggleExtra(game);
    countBy(game, 'clock');
    expect(game.day.vote!.extra).toBe(1);
    startCount(game, 'names');
    expect(game.day.vote!.extra).toBe(0);
    toggleExtra(game);
    setNominee(game, 's2', 's5');
    goOn(game, 'names');
    expect(game.day.vote!.extra).toBe(0);
  });

  it('is part of the count on the public screen, which never says whose vote it is', () => {
    const game = counting();
    vote(game, 's1', 's2');
    toggleExtra(game);
    const shown = toPublicState(game, defaultControls(), extras);
    expect(counted(shown.vote!)).toBe(3);
    expect(shown.vote!.votes).toEqual(['s1', 's2']);
    expect(JSON.stringify(shown)).not.toMatch(/butler|extra|added/i);
    // A phone that has not been updated sends no count of its own.
    const { tally: _, ...older } = shown.vote!;
    expect(counted(older)).toBe(2);
  });

  it('is something to look out for when only hands are counted', () => {
    expect(butlerRule(counting())).toBe('P0 is the Butler of P1. If only P1 votes, you can tap +1 for P0 as well. If only P0 votes, do not count them.');
  });

  it('is no matter when the Butler is dead or poisoned, or has no master', () => {
    const dead = counting();
    killSeat(dead, 's0');
    const poisoned = counting('butler', 'empath', 'monk', 'saint', 'poisoner', 'imp');
    placeToken(poisoned, 's0', 'poisoned', 'poisoner');
    const free = counting();
    free.seats[1]!.tokens = [];
    for (const game of [dead, poisoned, free]) expect([butlerNote(game, ['s1']), butlerRule(game)]).toEqual([null, null]);
  });

  it('is pointed out when nothing calls for the extra vote any more', () => {
    const game = counting();
    expect(butlerNote(game, [], 1)).toBe('Nothing calls for the extra vote. Tap +1 again to take it back.');
    expect(butlerNote(game, ['s0'], 1)).toMatch(/^P0 is the Butler and voted, but their master P1 did not\. .* Nothing calls for the extra vote\./);
  });
});
