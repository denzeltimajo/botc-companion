import { describe, expect, it } from 'vitest';
import {
  butlerNote,
  checkWin,
  closeVote,
  countBy,
  execute,
  executionNote,
  goOn,
  nominationVerdict,
  onTheBlock,
  resolveShot,
  setNominee,
  slayerShot,
  startCount,
  toggleVote,
  voteOrder,
  votesNeeded,
  votesToBlock,
} from '../../src/game/day';
import { placeToken } from '../../src/game/effects';
import { closeDay } from '../../src/game/game';
import type { Game } from '../../src/game/types';
import { seat, table } from './helpers';

function vote(game: Game, by: string, target: string, votes: string[]) {
  setNominee(game, by, target);
  for (const id of votes) toggleVote(game, id);
  return closeVote(game)!;
}

const dayOf = (...roles: Parameters<typeof table>) => {
  const game = table(...roles);
  game.stage = 'day';
  game.cycle = 1;
  game.day.morning = 'open';
  return game;
};

describe('votes', () => {
  it('needs half of the living, rounded up', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'spy', 'imp');
    expect(votesNeeded(game)).toBe(4);
    seat(game, 0).alive = false;
    expect(votesNeeded(game)).toBe(3);
  });

  it('counts clockwise from the player after the nominee and ends on the nominee', () => {
    const game = dayOf('chef', 'empath', null, 'monk', 'saint', 'imp');
    expect(voteOrder(game, 's3')).toEqual(['s4', 's5', 's0', 's1', 's3']);
    seat(game, 5).alive = false;
    seat(game, 5).ghostVote = false;
    seat(game, 0).alive = false;
    expect(voteOrder(game, 's3')).toEqual(['s4', 's0', 's1', 's3']);
  });

  it('puts the highest tally on the block, and a tie frees them', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    expect(vote(game, 's0', 's1', ['s0', 's2']).outcome).toBe('short');
    expect(onTheBlock(game).seat).toBeNull();
    expect(vote(game, 's1', 's2', ['s0', 's1', 's3']).outcome).toBe('block');
    expect(onTheBlock(game)).toEqual({ seat: 's2', votes: 3, tied: false });
    expect(votesToBlock(game)).toBe(4);
    expect(vote(game, 's2', 's3', ['s0', 's1', 's4']).outcome).toBe('tie');
    expect(onTheBlock(game)).toEqual({ seat: null, votes: 3, tied: true });
    expect(vote(game, 's3', 's4', ['s0', 's1', 's2', 's5']).outcome).toBe('block');
    expect(onTheBlock(game).seat).toBe('s4');
  });

  it('spends a dead player’s only vote', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'imp');
    seat(game, 0).alive = false;
    vote(game, 's1', 's2', ['s0', 's1']);
    expect(seat(game, 0).ghostVote).toBe(false);
    expect(seat(game, 1).ghostVote).toBe(true);
    setNominee(game, 's2', 's3');
    toggleVote(game, 's0');
    expect(game.day.vote!.votes).toEqual([]);
  });

  it('notices a Butler voting without their master', () => {
    const game = dayOf('butler', 'empath', 'monk', 'saint', 'imp');
    placeToken(game, 's1', 'master', 'butler');
    expect(butlerNote(game, ['s0', 's2'])).toContain('did not');
    expect(butlerNote(game, ['s0', 's1'])).toBeNull();
    expect(butlerNote(game, ['s2'])).toBeNull();
  });
});

describe('Virgin', () => {
  it('executes a Townsfolk nominator and closes nominations', () => {
    const game = dayOf('virgin', 'chef', 'monk', 'saint', 'imp');
    const verdict = nominationVerdict(game, 's1', 's0');
    verdict.act!(game);
    expect(seat(game, 1).alive).toBe(false);
    expect(game.day.execution).toEqual({ seat: 's1', cause: 'virgin', died: true });
    expect(nominationVerdict(game, 's2', 's0').act).toBeNull();
  });

  it('is used up harmlessly by anyone else, by a Drunk, and while poisoned', () => {
    for (const nominator of ['s3', 's4']) {
      const game = dayOf('virgin', 'chef', 'monk', 'drunk', 'imp');
      nominationVerdict(game, nominator, 's0').act!(game);
      expect(game.day.execution).toBeNull();
      expect(nominationVerdict(game, 's1', 's0').act).toBeNull();
    }
    const game = dayOf('virgin', 'chef', 'monk', 'drunk', 'imp');
    placeToken(game, 's0', 'poisoned', 'poisoner');
    nominationVerdict(game, 's1', 's0').act!(game);
    expect(seat(game, 1).alive).toBe(true);
  });

  it('does nothing for a Drunk who thinks they are the Virgin', () => {
    const game = dayOf('drunk', 'chef', 'monk', 'saint', 'imp');
    seat(game, 0).believes = 'virgin';
    expect(nominationVerdict(game, 's1', 's0').act).toBeNull();
  });
});

describe('going on with a nomination', () => {
  const nominate = (game: Game, by: string, target: string) => {
    setNominee(game, by, target);
    return nominationVerdict(game, by, target).note;
  };

  it('executes the Townsfolk who nominated the Virgin, without a vote', () => {
    const game = dayOf('virgin', 'chef', 'monk', 'saint', 'imp');
    expect(nominate(game, 's1', 's0')).toContain('Go on, and P1 is executed at once');
    goOn(game, true);
    expect(seat(game, 1).alive).toBe(false);
    expect(game.day.vote).toBeNull();
    expect(game.day.execution).toEqual({ seat: 's1', cause: 'virgin', died: true });
  });

  it('counts the votes for everybody else, and says so', () => {
    const cases: Array<[string, string, string]> = [
      ['s1', 's2', 'No special rule'],
      ['s4', 's0', 'is not a Townsfolk'],
      ['s1', 's3', 'evil wins'],
    ];
    for (const [by, target, reason] of cases) {
      const game = dayOf('virgin', 'chef', 'monk', 'saint', 'imp');
      const note = nominate(game, by, target);
      expect(note).toContain(reason);
      expect(note).toContain('Go on to count the votes.');
      goOn(game, true);
      expect(game.day.vote).toMatchObject({ by, target, stage: 'sweep', byHand: true, running: false, cursor: -1, votes: [] });
      expect(game.seats.every((s) => s.alive)).toBe(true);
    }
  });

  it('uses up the Virgin’s ability exactly once, whichever way it goes on', () => {
    for (const go of [goOn, startCount])
      for (const by of ['s1', 's4']) {
        const game = dayOf('virgin', 'chef', 'monk', 'saint', 'imp');
        nominate(game, by, 's0');
        go(game, true);
        expect(seat(game, 0).tokens.filter((t) => t.kind === 'spent')).toHaveLength(1);
      }
  });

  it('leaves the Spy to the storyteller', () => {
    const game = dayOf('virgin', 'chef', 'spy', 'saint', 'imp');
    expect(nominate(game, 's2', 's0')).toContain('tap Count anyway');
    const executed = structuredClone(game);
    goOn(executed, true);
    expect(executed.day.execution?.seat).toBe('s2');
    startCount(game, true);
    expect(game.day.vote?.stage).toBe('sweep');
    expect(seat(game, 2).alive).toBe(true);
  });

  it('only ever names buttons that exist', () => {
    const game = dayOf('virgin', 'chef', 'spy', 'saint', 'imp');
    for (const by of game.seats) for (const target of game.seats) expect(nominationVerdict(game, by.id, target.id).note).not.toMatch(/resolve|apply|start the/i);
  });
});

describe('counting', () => {
  const start = (byHand: boolean) => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    setNominee(game, 's1', 's2');
    startCount(game, byHand);
    return game;
  };

  it('by hand, nothing moves by itself, and everybody can be tapped in any order', () => {
    const game = start(true);
    expect(game.day.vote).toMatchObject({ stage: 'sweep', byHand: true, running: false, cursor: -1 });
    for (const id of ['s5', 's0', 's3', 's0']) toggleVote(game, id);
    expect(game.day.vote!.votes).toEqual(['s5', 's3']);
    toggleVote(game, 's0');
    expect(closeVote(game)).toMatchObject({ target: 's2', votes: ['s5', 's3', 's0'], outcome: 'block' });
  });

  it('spends the last vote of the dead, and leaves out those who have none', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    seat(game, 0).alive = false;
    seat(game, 3).alive = false;
    seat(game, 3).ghostVote = false;
    setNominee(game, 's1', 's2');
    startCount(game, true);
    for (const id of ['s0', 's3', 's4']) toggleVote(game, id);
    expect(closeVote(game)!.votes).toEqual(['s0', 's4']);
    expect(seat(game, 0).ghostVote).toBe(false);
  });

  it('can change over to the moving hand and back without losing a vote', () => {
    const game = start(true);
    toggleVote(game, 's4');
    countBy(game, false);
    expect(game.day.vote).toMatchObject({ byHand: false, running: true, cursor: -1, votes: ['s4'] });
    game.day.vote!.cursor = 3;
    countBy(game, false);
    expect(game.day.vote!.cursor).toBe(3);
    countBy(game, true);
    expect(game.day.vote).toMatchObject({ byHand: true, running: false, cursor: -1, votes: ['s4'] });
    game.day.vote!.stage = 'tally';
    countBy(game, false);
    expect(game.day.vote).toMatchObject({ stage: 'tally', byHand: true });
  });
});

describe('after an execution', () => {
  it('tells the storyteller who it was, even if they play on after the end', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'imp');
    closeDay(game, 's4');
    expect(game.win?.team).toBe('good');
    expect(executionNote(game)).toContain('P4 was the Imp');
    expect(executionNote(game)).toContain('The game goes on.');
  });
});

describe('Slayer', () => {
  it('kills the Demon once, and only from the real Slayer', () => {
    const game = dayOf('slayer', 'chef', 'monk', 'recluse', 'imp');
    expect(slayerShot(game, 's1', 's4').dies).toBe(false);
    expect(slayerShot(game, 's0', 's3')).toMatchObject({ dies: true, optional: true });
    expect(slayerShot(game, 's0', 's4')).toMatchObject({ dies: true, optional: false });
    resolveShot(game, 's0', 's2', false);
    expect(slayerShot(game, 's0', 's4').dies).toBe(false);
  });

  it('misses while poisoned', () => {
    const game = dayOf('slayer', 'chef', 'monk', 'recluse', 'imp');
    placeToken(game, 's0', 'poisoned', 'poisoner');
    expect(slayerShot(game, 's0', 's4').dies).toBe(false);
  });
});

describe('winning', () => {
  it('good wins when the Demon is executed', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'imp');
    closeDay(game, 's4');
    expect(game.win?.team).toBe('good');
  });

  it('continues when the Scarlet Woman takes over with five alive, but not with four', () => {
    const five = dayOf('chef', 'empath', 'monk', 'scarletwoman', 'imp');
    closeDay(five, 's4');
    expect(five.win).toBeNull();
    expect(seat(five, 3).role).toBe('imp');

    const four = dayOf('chef', 'empath', 'monk', 'scarletwoman', 'imp');
    seat(four, 0).alive = false;
    closeDay(four, 's4');
    expect(four.win?.team).toBe('good');
  });

  it('evil wins at two alive, and when the Saint is executed', () => {
    const three = dayOf('chef', 'empath', 'imp');
    closeDay(three, 's0');
    expect(three.win?.team).toBe('evil');

    const saint = dayOf('saint', 'empath', 'monk', 'chef', 'imp');
    closeDay(saint, 's0');
    expect(saint.win).toEqual({ team: 'evil', reason: 'The Saint was executed.' });

    const poisoned = dayOf('saint', 'empath', 'monk', 'chef', 'imp');
    placeToken(poisoned, 's0', 'poisoned', 'poisoner');
    closeDay(poisoned, 's0');
    expect(poisoned.win).toBeNull();
  });

  it('the Mayor wins with three alive and no execution, unless poisoned', () => {
    const game = dayOf('mayor', 'empath', 'imp');
    expect(checkWin(game)).toBeNull();
    closeDay(game, null);
    expect(game.win?.team).toBe('good');

    const poisoned = dayOf('mayor', 'empath', 'imp');
    placeToken(poisoned, 's0', 'poisoned', 'poisoner');
    closeDay(poisoned, null);
    expect(poisoned.win).toBeNull();

    const four = dayOf('mayor', 'empath', 'chef', 'imp');
    closeDay(four, null);
    expect(four.win).toBeNull();
  });

  it('executing a dead player kills nobody but still counts as an execution', () => {
    const game = dayOf('mayor', 'empath', 'imp', 'chef');
    seat(game, 3).alive = false;
    execute(game, 's3', 'vote');
    expect(game.day.execution).toEqual({ seat: 's3', cause: 'vote', died: false });
    expect(checkWin(game, { dayOver: true })).toBeNull();
  });
});
