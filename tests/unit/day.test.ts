import { describe, expect, it } from 'vitest';
import {
  butlerNote,
  checkWin,
  closeVote,
  countBy,
  countHand,
  countWay,
  execute,
  executionNote,
  goOn,
  nominationVerdict,
  onTheBlock,
  resolveShot,
  setNominee,
  slayerShot,
  startCount,
  tallyOf,
  toggleExtra,
  toggleVote,
  voteOrder,
  votesNeeded,
  votesToBlock,
} from '../../src/game/day';
import { placeToken } from '../../src/game/effects';
import { closeDay } from '../../src/game/game';
import type { CountWay, Game } from '../../src/game/types';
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
    goOn(game, 'names');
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
      goOn(game, 'names');
      expect(game.day.vote).toMatchObject({ by, target, stage: 'sweep', byHand: true, running: false, cursor: -1, votes: [] });
      expect(game.seats.every((s) => s.alive)).toBe(true);
    }
  });

  it('uses up the Virgin’s ability exactly once, whichever way it goes on', () => {
    for (const go of [goOn, startCount])
      for (const by of ['s1', 's4']) {
        const game = dayOf('virgin', 'chef', 'monk', 'saint', 'imp');
        nominate(game, by, 's0');
        go(game, 'hands');
        expect(seat(game, 0).tokens.filter((t) => t.kind === 'spent')).toHaveLength(1);
      }
  });

  it('leaves the Spy to the storyteller', () => {
    const game = dayOf('virgin', 'chef', 'spy', 'saint', 'imp');
    expect(nominate(game, 's2', 's0')).toContain('tap Count anyway');
    const executed = structuredClone(game);
    goOn(executed, 'names');
    expect(executed.day.execution?.seat).toBe('s2');
    startCount(game, 'names');
    expect(game.day.vote?.stage).toBe('sweep');
    expect(seat(game, 2).alive).toBe(true);
  });

  it('only ever names buttons that exist', () => {
    const game = dayOf('virgin', 'chef', 'spy', 'saint', 'imp');
    for (const by of game.seats) for (const target of game.seats) expect(nominationVerdict(game, by.id, target.id).note).not.toMatch(/resolve|apply|start the/i);
  });
});

describe('counting', () => {
  const start = (way: CountWay) => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    setNominee(game, 's1', 's2');
    startCount(game, way);
    return game;
  };

  it('only the hands: a number that goes up and down, and never beyond what is possible', () => {
    const game = start('hands');
    expect(game.day.vote).toMatchObject({ stage: 'sweep', hands: 0, byHand: false, running: false, cursor: -1, votes: [] });
    countHand(game, -1);
    expect(tallyOf(game.day.vote!)).toBe(0);
    for (const step of [1, 1, 1, -1, 1] as const) countHand(game, step);
    expect(tallyOf(game.day.vote!)).toBe(3);
    // Nobody can be tapped by accident, because everybody is alive.
    for (const { id } of game.seats) toggleVote(game, id);
    expect(game.day.vote).toMatchObject({ hands: 3, votes: [] });
    for (let i = 0; i < 20; i++) countHand(game, 1);
    expect(tallyOf(game.day.vote!)).toBe(6);
    for (let i = 0; i < 3; i++) countHand(game, -1);
    expect(closeVote(game)).toMatchObject({ target: 's2', votes: [], hands: 3, needed: 3, outcome: 'block' });
    expect(onTheBlock(game)).toEqual({ seat: 's2', votes: 3, tied: false });
    expect(game.log.at(-1)!.text).toBe('P1 nominated P2: 3 votes, 3 needed.');
  });

  it('only the hands: ties and too few of them work as with names', () => {
    const game = start('hands');
    const vote = (target: string, hands: number) => {
      setNominee(game, null, target);
      startCount(game, 'hands');
      expect(tallyOf(game.day.vote!)).toBe(0);
      for (let i = 0; i < hands; i++) countHand(game, 1);
      return closeVote(game)!.outcome;
    };
    expect([vote('s2', 2), vote('s3', 4), vote('s4', 3), vote('s5', 4)]).toEqual(['short', 'block', 'short', 'tie']);
    expect(onTheBlock(game)).toEqual({ seat: null, votes: 4, tied: true });
    expect(vote('s0', 5)).toBe('block');
    expect(onTheBlock(game)).toEqual({ seat: 's0', votes: 5, tied: false });
  });

  it('only the hands: tapping a dead player uses up their last vote, and changes nothing about the number', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    for (const i of [0, 3, 5]) seat(game, i).alive = false;
    seat(game, 3).ghostVote = false;
    setNominee(game, 's1', 's2');
    startCount(game, 'hands');
    // The living, and somebody without a vote.
    for (const id of ['s1', 's2', 's3', 's4']) toggleVote(game, id);
    expect(game.day.vote!.votes).toEqual([]);
    for (const id of ['s0', 's5', 's5']) toggleVote(game, id);
    expect(game.day.vote).toMatchObject({ votes: ['s0'], hands: 0 });
    // Nothing is gone before it has been recorded.
    expect(seat(game, 0).ghostVote).toBe(true);
    for (let i = 0; i < 9; i++) countHand(game, 1);
    // Three alive, and two dead players with a vote.
    expect(closeVote(game)).toMatchObject({ votes: ['s0'], hands: 5 });
    expect([0, 3, 5].map((i) => seat(game, i).ghostVote)).toEqual([false, false, true]);
    expect(game.log.at(-1)!.text).toBe('P1 nominated P2: 5 votes, 2 needed. Last vote of P0.');
  });

  it('can change between all three ways in the middle', () => {
    const game = dayOf('chef', 'empath', 'monk', 'saint', 'butler', 'imp');
    seat(game, 0).alive = false;
    setNominee(game, 's1', 's2');
    startCount(game, 'names');
    for (const id of ['s0', 's3', 's4']) toggleVote(game, id);
    toggleExtra(game);
    countBy(game, 'hands');
    // Three names and the one that was added. Only last votes still have a name.
    expect(game.day.vote).toMatchObject({ hands: 4, extra: 0, votes: ['s0'], byHand: false, running: false });
    expect(countWay(game.day.vote!)).toBe('hands');
    countHand(game, 1);
    countBy(game, 'names');
    expect(game.day.vote).toMatchObject({ votes: ['s0'], byHand: true, running: false });
    expect([countWay(game.day.vote!), tallyOf(game.day.vote!)]).toEqual(['names', 1]);
    countBy(game, 'clock');
    expect([countWay(game.day.vote!), game.day.vote!.running]).toEqual(['clock', true]);
    game.day.vote!.cursor = 2;
    toggleVote(game, 's5');
    countBy(game, 'hands');
    expect(game.day.vote).toMatchObject({ hands: 2, votes: ['s0'], cursor: -1, running: false });
    expect(closeVote(game)).toMatchObject({ votes: ['s0'], hands: 2 });
  });

  it('by name, nothing moves by itself, and everybody can be tapped in any order', () => {
    const game = start('names');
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
    startCount(game, 'names');
    for (const id of ['s0', 's3', 's4']) toggleVote(game, id);
    expect(closeVote(game)!.votes).toEqual(['s0', 's4']);
    expect(seat(game, 0).ghostVote).toBe(false);
  });

  it('can change over to the moving hand and back without losing a vote', () => {
    const game = start('names');
    toggleVote(game, 's4');
    countBy(game, 'clock');
    expect(game.day.vote).toMatchObject({ byHand: false, running: true, cursor: -1, votes: ['s4'] });
    game.day.vote!.cursor = 3;
    countBy(game, 'clock');
    expect(game.day.vote!.cursor).toBe(3);
    countBy(game, 'names');
    expect(game.day.vote).toMatchObject({ byHand: true, running: false, cursor: -1, votes: ['s4'] });
    game.day.vote!.stage = 'tally';
    countBy(game, 'clock');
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
