import { describe, expect, it } from 'vitest';
import { actOf } from '../../src/game/acts';
import type { ShowCard } from '../../src/game/cards';
import { cueFor, explain, meaningOf, recap, skipNote, tonight } from '../../src/game/coach';
import { checkWin, curse, curseNote, execute, executionNote, fateOf, gossipNote, hearGossip, votesNeeded } from '../../src/game/day';
import { killSeat, placeToken, shieldOf, strike, teaLadyGuards } from '../../src/game/effects';
import { announceDeaths, currentStep, dealBag, finishStep, markTold, skipStep, startDay, startNight } from '../../src/game/game';
import { blankAnswer, cardsFor, choiceOf, decisionOf, fillAnswer, isNaming, isWaiting, namesCharacter, nightSteps, outcomeOf, type Step } from '../../src/game/night';
import { setBelief } from '../../src/game/game';
import { rollDelusion, rollGrandchild, setGrandchild } from '../../src/game/plans';
import { seededRng } from '../../src/game/random';
import { alignmentOf, isDemon, teamOf } from '../../src/game/roles';
import { alivePlayers, isImpaired, players, seatById, sideOf, weaknessOf } from '../../src/game/seating';
import { countTeams, generateBag, outsiderCounts } from '../../src/game/setup';
import { ROLE_IDS, type Answer, type Game, type RoleId } from '../../src/game/types';
import { ALL, BMR, seat, table } from './helpers';

/** Bad Moon Rising, played through with the examples of the official rules. Players are P0, P1 and so on, in seat order. */

type Choices = Partial<Record<RoleId, Partial<Answer>>>;

/** A table where everybody knows who they are. The last filler is quiet, so that nobody gets a turn by accident. */
function made(...roles: Parameters<typeof table>): Game {
  const game = table(...roles);
  for (const s of players(game)) {
    if (s.role === 'lunatic') s.believes = 'po';
    markTold(game, s.id);
  }
  return game;
}

const stepFor = (game: Game, role: RoleId): Step | undefined => nightSteps(game).find((s) => s.type === 'role' && s.role === role);

/** Fills in what somebody chooses, the way the storyteller's phone does it. */
function choose(game: Game, step: Step, patch: Partial<Answer>, rng = seededRng(5)): void {
  game.night.answers[step.key] = { ...blankAnswer(), ...patch };
  const now = nightSteps(game).find((s) => s.key === step.key)!;
  const { pick, ...rest } = patch;
  const filled = fillAnswer(game, now, { ...blankAnswer(), truthful: !now.impaired, ...rest }, BMR, rng);
  game.night.answers[step.key] = { ...filled, ...(patch.role !== undefined ? { role: patch.role } : {}), ...(pick !== undefined ? { pick } : {}) };
}

/** Plays the night to its end. Whoever is not mentioned chooses nobody if they may, and otherwise themselves. */
function night(game: Game, choices: Choices = {}): string[] {
  const rng = seededRng(3);
  startNight(game, BMR, rng);
  return playOn(game, choices);
}
function playOn(game: Game, choices: Choices = {}): string[] {
  const rng = seededRng(3);
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) {
    const step = currentStep(game);
    if (step.type === 'dawn') break;
    if (step.type === 'role' && step.role) {
      seen.push(step.role);
      const wish = choices[step.role];
      const choice = choiceOf(game, step);
      if (wish) choose(game, step, wish);
      else if (choice?.optional) choose(game, step, { pass: true });
      else if (choice) choose(game, step, { targets: players(game).filter((s) => !choice.blocked.includes(s.id)).slice(-choice.count).map((s) => s.id), role: choice.guess ? 'fool' : null });
      else if (step.quiet) choose(game, step, { pick: null });
      expect([step.key, isWaiting(game, currentStep(game), game.night.answers[step.key])]).toEqual([step.key, false]);
    } else if (step.type !== 'dusk') seen.push(step.type);
    finishStep(game, BMR, rng);
  }
  expect(currentStep(game).type).toBe('dawn');
  return seen;
}
const day = (game: Game, executed?: string, lives?: boolean) => {
  startDay(game);
  announceDeaths(game);
  game.day.morning = 'open';
  // A Pacifist only saves somebody here if the test says so.
  execute(game, executed ?? null, executed ? 'vote' : 'none', lives ?? (executed && fateOf(game, executed).open ? false : undefined));
};
const dead = (game: Game) => players(game).filter((s) => !s.alive).map((s) => s.name);
const cards = (game: Game, role: RoleId): ShowCard[] => {
  const step = stepFor(game, role)!;
  return cardsFor(game, step, game.night.answers[step.key], BMR);
};
/** Up to the turn of this character, which is prepared but not over. */
function until(game: Game, role: RoleId | Step['type'], choices: Choices = {}): Step {
  const rng = seededRng(3);
  for (let i = 0; i < 60; i++) {
    const step = currentStep(game);
    if (step.type === 'dawn' && role !== 'dawn') throw new Error(`${role} was not woken`);
    if (step.type === role || (step.type === 'role' && step.role === role)) return step;
    const wish = step.role && step.type === 'role' ? choices[step.role] : undefined;
    const choice = choiceOf(game, step);
    if (wish) choose(game, step, wish);
    else if (choice?.optional) choose(game, step, { pass: true });
    else if (choice) choose(game, step, { targets: players(game).filter((s) => !choice.blocked.includes(s.id)).slice(-choice.count).map((s) => s.id), role: choice.guess ? 'fool' : null });
    else if (step.quiet) choose(game, step, { pick: null });
    finishStep(game, BMR, rng);
  }
  throw new Error('endless night');
}

describe('the Demons', () => {
  it('Zombuul: only kills after a day without a death, and dies twice', () => {
    const game = made('zombuul', 'fool', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game);
    day(game);
    expect(night(game, { zombuul: { targets: ['s2'] } })).toContain('zombuul');
    expect(dead(game)).toEqual(['P2']);
    day(game, 's0');
    // Everybody takes them for dead, but the game goes on.
    expect(seat(game, 0)).toMatchObject({ alive: true, feigns: true, shownDead: true, ghostVote: true });
    expect(alivePlayers(game)).toHaveLength(5);
    expect(votesNeeded(game)).toBe(3);
    expect(checkWin(game)).toBeNull();
    expect(executionNote(game)).toContain('is still alive');
    // They count as somebody who died today, so they sleep.
    expect(night(game)).not.toContain('zombuul');
    day(game);
    expect(night(game, { zombuul: { targets: ['s3'] } })).toContain('zombuul');
    expect(dead(game)).toEqual(['P2', 'P3']);
    day(game, 's0');
    expect(checkWin(game)?.team).toBe('good');
  });

  it('Zombuul: drunk or poisoned, the first death is the last', () => {
    const game = made('zombuul', 'fool', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor');
    startDay(game);
    placeToken(game, 's0', 'drunk', 'courtier');
    execute(game, 's0', 'vote');
    expect(checkWin(game)?.team).toBe('good');
  });

  it('Zombuul: the game goes on until only one other player is alive', () => {
    const game = made('zombuul', 'fool', 'gossip', 'minstrel', 'godfather');
    startDay(game);
    execute(game, 's0', 'vote');
    killSeat(game, 's1');
    killSeat(game, 's2');
    // It looks as if two were left, but there are three.
    expect(alivePlayers(game)).toHaveLength(2);
    expect(checkWin(game)).toBeNull();
    killSeat(game, 's3');
    expect(checkWin(game)?.team).toBe('evil');
  });

  it('Pukka: poisons tonight, and whoever was poisoned before dies', () => {
    const game = made('pukka', 'chambermaid', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game, { pukka: { targets: ['s1'] } });
    expect(dead(game)).toEqual([]);
    expect(weaknessOf(game, seat(game, 1))).toBe('poisoned');
    day(game);
    expect(weaknessOf(game, seat(game, 1))).toBe('poisoned');
    night(game, { pukka: { targets: ['s5'] } });
    expect(dead(game)).toEqual(['P1']);
    expect(weaknessOf(game, seat(game, 5))).toBe('poisoned');
    expect(seat(game, 1).tokens).toEqual([]);
  });

  it('Pukka: stopped by the Exorcist, does not wake, but the Pacifist from the night before still dies', () => {
    const game = made('pukka', 'exorcist', 'pacifist', 'gossip', 'godfather', 'minstrel', 'fool');
    night(game, { pukka: { targets: ['s2'] } });
    day(game);
    const woken = night(game, { exorcist: { targets: ['s0'] } });
    expect(woken).toContain('stopped');
    expect(woken).not.toContain('pukka');
    expect(dead(game)).toEqual(['P2']);
    expect(players(game).some((s) => isImpaired(game, s))).toBe(false);
  });

  it('Pukka: the poison ends with the Pukka, and a victim who cannot save themselves dies', () => {
    const game = made('pukka', 'sailor', 'fool', 'gossip', 'scarletwoman', 'minstrel', 'professor');
    night(game, { sailor: { targets: ['s1'] }, pukka: { targets: ['s1'] } });
    day(game);
    // Poisoned, the Sailor can die. So could the Fool.
    night(game, { sailor: { targets: ['s1'] }, pukka: { targets: ['s2'] } });
    expect(dead(game)).toEqual(['P1']);
    day(game, 's0');
    expect(isImpaired(game, seat(game, 2))).toBe(false);
    // The Scarlet Woman is the new Pukka, and has not poisoned anybody yet.
    expect(seat(game, 4).role).toBe('pukka');
    night(game, { pukka: { targets: ['s3'] } });
    expect(dead(game)).toEqual(['P0', 'P1']);
  });

  it('Shabaloth: two die, and one of them may come back the next night', () => {
    const game = made('shabaloth', 'fool', 'gossip', 'minstrel', 'godfather', 'exorcist', 'professor', 'courtier');
    night(game);
    day(game);
    night(game, { shabaloth: { targets: ['s2', 's3'] } });
    expect(dead(game)).toEqual(['P2', 'P3']);
    day(game);
    startNight(game, BMR, seededRng(1));
    const step = until(game, 'shabaloth');
    choose(game, step, { targets: ['s5', 's6'], pick: 's3' });
    expect(decisionOf(game, step, game.night.answers[step.key]!)?.options).toEqual(['s2', 's3']);
    expect(outcomeOf(game, step, game.night.answers[step.key]!).map((o) => `${o.who} ${o.text}`)).toEqual(['P3 comes back to life.', 'P5 dies.', 'P6 dies.']);
    playOnFrom(game);
    expect(dead(game)).toEqual(['P2', 'P5', 'P6']);
    // Nobody knows before the morning.
    expect(seat(game, 3).shownDead).toBe(true);
    startDay(game);
    announceDeaths(game);
    expect(seat(game, 3).shownDead).toBe(false);
    expect(game.night).toMatchObject({ deaths: ['s5', 's6'], revived: ['s3'] });
    expect(game.log.at(-1)!.text).toBe('Alive again: P3.');
  });

  it('Po: whoever waits chooses three the next time, even if the Exorcist came in between', () => {
    const game = made('po', 'exorcist', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor', 'courtier', 'tinker');
    night(game);
    day(game);
    night(game, { exorcist: { targets: ['s2'] }, po: { pass: true } });
    expect(dead(game)).toEqual([]);
    day(game);
    expect(night(game, { exorcist: { targets: ['s0'] } })).toContain('stopped');
    day(game);
    startNight(game, BMR, seededRng(1));
    const step = until(game, 'po', { exorcist: { targets: ['s4'] } });
    expect(choiceOf(game, step)).toMatchObject({ count: 3 });
    expect(choiceOf(game, step)!.optional).toBeUndefined();
    choose(game, step, { targets: ['s2', 's3', 's5'] });
    playOnFrom(game);
    expect(dead(game)).toEqual(['P2', 'P3', 'P5']);
    day(game);
    startNight(game, BMR, seededRng(1));
    expect(choiceOf(game, until(game, 'po', { exorcist: { targets: ['s7'] } }))).toMatchObject({ count: 1, optional: true });
  });

  it('kill one after the other, so an earlier death can take away protection', () => {
    const game = made('gambler', 'tealady', 'professor', 'shabaloth', 'godfather', 'minstrel', 'gossip');
    startNight(game, BMR, seededRng(1));
    game.cycle = 2;
    expect(teaLadyGuards(game).sort()).toEqual(['s0', 's2']);
    const step = stepFor(game, 'shabaloth')!;
    const hit = (targets: string[]) => outcomeOf(game, step, { ...blankAnswer(), targets }).map((o) => `${o.who} ${o.text.slice(0, 5)}`);
    expect(hit(['s0', 's1'])).toEqual(['P0 lives', 'P1 dies.']);
    expect(hit(['s1', 's0'])).toEqual(['P1 dies.', 'P0 dies.']);
  });
});

function playOnFrom(game: Game): void {
  finishStep(game, BMR, seededRng(2));
  playOn(game);
}

describe('who cannot die', () => {
  it('Sailor: never while sober, not even by execution', () => {
    const game = made('sailor', 'fool', 'gossip', 'minstrel', 'po', 'godfather', 'professor');
    night(game, { sailor: { targets: ['s1'], pick: 's1' } });
    expect([weaknessOf(game, seat(game, 0)), weaknessOf(game, seat(game, 1))]).toEqual([null, 'drunk']);
    day(game, 's0');
    expect(game.day.execution).toEqual({ seat: 's0', cause: 'vote', died: false, survived: true });
    expect(dead(game)).toEqual([]);
    // It wears off at dusk, and this time the Sailor is the drunk one.
    startNight(game, BMR, seededRng(1));
    expect(weaknessOf(game, seat(game, 1))).toBeNull();
    playOn(game, { sailor: { targets: ['s1'], pick: 's0' }, po: { targets: ['s0'] } });
    expect(dead(game)).toEqual(['P0']);
  });

  it('Fool: once, and only if nothing else has helped', () => {
    const game = made('fool', 'innkeeper', 'gossip', 'minstrel', 'po', 'godfather', 'professor');
    night(game);
    day(game);
    night(game, { innkeeper: { targets: ['s0', 's2'], pick: 's2' }, po: { targets: ['s0'] } });
    expect(seat(game, 0).tokens.some((t) => t.kind === 'spent')).toBe(false);
    day(game, 's0');
    expect(dead(game)).toEqual([]);
    expect(seat(game, 0).tokens.some((t) => t.kind === 'spent')).toBe(true);
    night(game, { innkeeper: { targets: ['s5', 's2'], pick: 's2' }, po: { targets: ['s0'] } });
    expect(dead(game)).toEqual(['P0']);
  });

  it('Innkeeper: neither can die tonight, but a drunk Fool dies the next day', () => {
    const game = made('innkeeper', 'fool', 'chambermaid', 'minstrel', 'po', 'godfather', 'professor');
    night(game);
    day(game);
    night(game, { innkeeper: { targets: ['s1', 's2'], pick: 's1' }, po: { targets: ['s2'] } });
    expect(dead(game)).toEqual([]);
    day(game, 's1');
    expect(dead(game)).toEqual(['P1']);
  });

  it('Innkeeper: nobody is safe once the Innkeeper is drunk or dead', () => {
    const drunk = made('innkeeper', 'gossip', 'chambermaid', 'minstrel', 'po', 'godfather', 'professor');
    night(drunk);
    day(drunk);
    night(drunk, { innkeeper: { targets: ['s0', 's2'], pick: 's0' }, po: { targets: ['s2'] } });
    expect(dead(drunk)).toEqual(['P2']);
    const gone = made('innkeeper', 'gossip', 'chambermaid', 'minstrel', 'shabaloth', 'godfather', 'professor');
    night(gone);
    day(gone);
    night(gone, { innkeeper: { targets: ['s1', 's2'], pick: 's1' }, shabaloth: { targets: ['s0', 's2'] } });
    expect(dead(gone)).toEqual(['P0', 'P2']);
  });

  it('Tea Lady: both living neighbors, as long as both are good', () => {
    const game = made('courtier', 'tealady', 'goon', 'mastermind', 'po', 'gossip', 'professor');
    startDay(game);
    expect(teaLadyGuards(game).sort()).toEqual(['s0', 's2']);
    expect(fateOf(game, 's0')).toMatchObject({ lives: true, open: false });
    seat(game, 2).turned = 'evil';
    expect(teaLadyGuards(game)).toEqual([]);
    delete seat(game, 2).turned;
    // The next living player on that side counts.
    killSeat(game, 's2');
    expect(teaLadyGuards(game)).toEqual([]);
    killSeat(game, 's3');
    expect(teaLadyGuards(game)).toEqual([]);
    placeToken(game, 's1', 'poisoned', 'pukka');
    expect(teaLadyGuards(game)).toEqual([]);
  });

  it('Devil’s Advocate: saves from an execution, never the same player twice in a row, and only while alive', () => {
    const game = made('devilsadvocate', 'po', 'gossip', 'minstrel', 'professor', 'pacifist', 'courtier');
    night(game, { devilsadvocate: { targets: ['s1'] } });
    day(game, 's1');
    expect(game.day.execution).toMatchObject({ survived: true });
    startNight(game, BMR, seededRng(1));
    expect(choiceOf(game, until(game, 'devilsadvocate'))!.blocked).toEqual(['s1']);
    choose(game, currentStep(game), { targets: ['s2'] });
    playOnFrom(game);
    startDay(game);
    expect(fateOf(game, 's1').lives).toBe(false);
    expect(fateOf(game, 's2').lives).toBe(true);
    killSeat(game, 's0');
    expect(fateOf(game, 's2').note).not.toContain('Devil');
    startNight(game, BMR, seededRng(1));
    expect(game.memory!['devilsadvocate:s0']).toMatchObject({ cycle: 2 });
  });

  it('Pacifist: up to the storyteller, and only for good players', () => {
    const game = made('pacifist', 'gossip', 'po', 'minstrel', 'godfather', 'professor', 'courtier');
    startDay(game);
    expect(fateOf(game, 's1')).toMatchObject({ open: true });
    expect(fateOf(game, 's1')).toEqual(fateOf(game, 's1'));
    expect(fateOf(game, 's4')).toMatchObject({ open: false, lives: false });
    execute(game, 's1', 'vote', true);
    expect([dead(game), game.day.execution!.survived]).toEqual([[], true]);
    game.day.execution = null;
    execute(game, 's3', 'vote', false);
    expect(dead(game)).toEqual(['P3']);
  });

  it('Assassin: gets past everything, once', () => {
    for (const [victim, protect] of [['sailor', null], ['fool', null], ['gossip', 'safe']] as const) {
      const game = made('assassin', victim, 'po', 'minstrel', 'professor', 'pacifist', 'courtier');
      night(game, { sailor: { targets: ['s3'], pick: 's3' } });
      day(game);
      startNight(game, BMR, seededRng(1));
      if (protect) placeToken(game, 's1', protect, 'innkeeper');
      const step = until(game, 'assassin', { sailor: { targets: ['s3'], pick: 's3' } });
      expect(choiceOf(game, step)).toMatchObject({ optional: true });
      choose(game, step, { targets: ['s1'] });
      expect(outcomeOf(game, step, game.night.answers[step.key]!)).toEqual([{ who: 'P1', text: 'dies, whatever protects them.' }]);
      playOnFrom(game);
      expect([victim, dead(game)]).toEqual([victim, ['P1']]);
      day(game);
      expect(night(game)).not.toContain('assassin');
    }
  });

  it('says why, for the storyteller only', () => {
    const game = made('sailor', 'fool', 'gossip', 'minstrel', 'po', 'godfather', 'professor');
    startNight(game, BMR, seededRng(1));
    expect(shieldOf(game, seat(game, 0), 'demon')).toBe('sailor');
    expect(shieldOf(game, seat(game, 0), 'assassin')).toBeNull();
    expect(shieldOf(game, seat(game, 1), 'ability')).toBe('fool');
    placeToken(game, 's0', 'drunk', 'innkeeper');
    expect(shieldOf(game, seat(game, 0), 'demon')).toBeNull();
  });
});

describe('who brings death', () => {
  it('Godfather: only after an Outsider died by day, and only once', () => {
    const game = made('godfather', 'tinker', 'moonchild', 'po', 'gossip', 'minstrel', 'professor', 'pacifist');
    night(game);
    expect(cards(game, 'godfather')).toEqual([{ kind: 'roles', lead: 'These Outsiders are in play', roles: ['tinker', 'moonchild'] }]);
    day(game);
    // At night does not count.
    expect(night(game, { po: { targets: ['s1'] } })).not.toContain('godfather');
    expect(tonight(game, 'dawn').find((t) => t.role === 'godfather')).toMatchObject({ state: 'asleep' });
    day(game, 's2', false);
    expect(night(game, { godfather: { targets: ['s4'] } })).toContain('godfather');
    expect(dead(game)).toEqual(['P1', 'P2', 'P4']);
  });

  it('Gossip: somebody dies if it was true, unless the Gossip is dead or drunk by then', () => {
    const start = () => {
      const game = made('gossip', 'po', 'minstrel', 'godfather', 'professor', 'pacifist', 'courtier');
      night(game);
      startDay(game);
      return game;
    };
    const game = start();
    expect(gossipNote(game, 's2').counts).toBe(false);
    hearGossip(game, 's2', true);
    expect(night(structuredClone(game))).not.toContain('gossip');
    hearGossip(game, 's0', false);
    expect(night(structuredClone(game))).not.toContain('gossip');
    hearGossip(game, 's0', true);
    const plain = structuredClone(game);
    expect(night(plain, { gossip: { pick: 's5' } })).toContain('gossip');
    expect(dead(plain)).toEqual(['P5']);
    expect(plain.seats[0]!.tokens).toEqual([]);
    // Killed by the Demon first.
    const killed = structuredClone(game);
    expect(night(killed, { po: { targets: ['s0'] } })).not.toContain('gossip');
    expect(dead(killed)).toEqual(['P0']);
    // Drunk by day, but sober at night: it works.
    const sober = start();
    placeToken(sober, 's0', 'drunk', 'sailor', { until: 2 });
    hearGossip(sober, 's0', true);
    night(sober, { gossip: { pick: 's5' } });
    expect(dead(sober)).toEqual(['P5']);
    // Drunk at night: it does not.
    const drunk = structuredClone(game);
    placeToken(drunk, 's0', 'drunk', 'courtier', { until: 5 });
    startNight(drunk, BMR, seededRng(1));
    const step = until(drunk, 'gossip');
    expect(step).toMatchObject({ quiet: true, impaired: true });
    expect(decisionOf(drunk, step, blankAnswer())).toBeNull();
    playOnFrom(drunk);
    expect(dead(drunk)).toEqual([]);
  });

  it('Gossip: never offers the Demon, or anybody who cannot die', () => {
    const game = made('gossip', 'po', 'sailor', 'godfather', 'fool', 'pacifist', 'courtier');
    startDay(game);
    hearGossip(game, 's0', true);
    startNight(game, BMR, seededRng(1));
    game.cycle = 2;
    expect(decisionOf(game, stepFor(game, 'gossip')!, blankAnswer())!.options.sort()).toEqual(['s0', 's3', 's5', 's6']);
  });

  it('Moonchild: chooses once dead, and only somebody good dies', () => {
    const game = made('moonchild', 'gossip', 'po', 'godfather', 'professor', 'pacifist', 'courtier');
    startDay(game);
    expect(curseNote(game, 's0', 's1').counts).toBe(false);
    execute(game, 's0', 'vote', false);
    expect(curseNote(game, 's1', 's3').counts).toBe(false);
    const evil = structuredClone(game);
    curse(evil, 's0', 's3');
    expect(night(evil, { godfather: { targets: ['s4'] } })).not.toContain('moonchild');
    curse(game, 's0', 's1');
    // Only once.
    expect(curseNote(game, 's0', 's4').counts).toBe(false);
    game.cycle = 1;
    expect(night(game, { godfather: { targets: ['s4'] } })).toContain('moonchild');
    expect(dead(game)).toEqual(['P0', 'P1', 'P4']);
  });

  it('Moonchild: a Goon who was good when chosen dies, whoever they side with at night', () => {
    const game = made('moonchild', 'goon', 'po', 'mastermind', 'professor', 'pacifist', 'courtier');
    game.cycle = 1;
    startDay(game);
    execute(game, 's0', 'vote', false);
    curse(game, 's0', 's1');
    night(game, { po: { targets: ['s1'] } });
    expect(dead(game)).toEqual(['P0', 'P1']);
  });

  it('Gambler: dies of a wrong guess, and never of a right one', () => {
    for (const [guess, dies] of [['courtier', false], ['professor', true]] as const) {
      const game = made('gambler', 'courtier', 'po', 'minstrel', 'godfather', 'pacifist', 'gossip');
      night(game);
      day(game);
      startNight(game, BMR, seededRng(1));
      const step = until(game, 'gambler');
      expect(cardsFor(game, step, undefined, BMR).map((c) => c.kind)).toEqual(['choose', 'guess']);
      choose(game, step, { targets: ['s1'], role: null });
      expect(isWaiting(game, step, game.night.answers[step.key])).toBe(true);
      choose(game, step, { targets: ['s1'], role: guess });
      expect(isWaiting(game, step, game.night.answers[step.key])).toBe(false);
      playOnFrom(game);
      expect([guess, dead(game)]).toEqual([guess, dies ? ['P0'] : []]);
    }
  });

  it('Gambler: a Lunatic counts as what they are, and a drunk Gambler survives anything', () => {
    const game = made('gambler', 'lunatic', 'po', 'minstrel', 'godfather', 'pacifist', 'gossip');
    startNight(game, BMR, seededRng(1));
    game.cycle = 2;
    const step = stepFor(game, 'gambler')!;
    expect(outcomeOf(game, step, { ...blankAnswer(), targets: ['s1'], role: 'po' }).at(-1)).toEqual({ who: 'P0', text: 'dies.' });
    expect(outcomeOf(game, step, { ...blankAnswer(), targets: ['s1'], role: 'lunatic' })).toHaveLength(1);
    placeToken(game, 's0', 'drunk', 'sailor');
    expect(outcomeOf(game, stepFor(game, 'gambler')!, { ...blankAnswer(), targets: ['s1'], role: 'po' }).at(-1)!.text).toContain('nobody dies');
  });

  it('Tinker: may die at night, but not while the Innkeeper protects them', () => {
    const game = made('tinker', 'innkeeper', 'po', 'minstrel', 'godfather', 'pacifist', 'gossip');
    night(game);
    day(game);
    const safe = structuredClone(game);
    expect(night(safe, { innkeeper: { targets: ['s0', 's3'], pick: 's3' } })).not.toContain('tinker');
    expect(night(game, { innkeeper: { targets: ['s5', 's3'], pick: 's3' }, tinker: { pick: 's0' } })).toContain('tinker');
    expect(dead(game)).toEqual(['P0']);
  });

  it('Grandmother: dies with a grandchild the Demon kills, and of nothing else', () => {
    const start = () => {
      const game = made('grandmother', 'gambler', 'po', 'minstrel', 'godfather', 'pacifist', 'gossip', 'assassin');
      setGrandchildNow(game);
      night(game);
      return game;
    };
    const game = start();
    expect(cards(game, 'grandmother')).toEqual([{ kind: 'seats', lead: 'Your grandchild is the', role: 'gambler', seats: ['s1'] }]);
    day(game);
    const gamble = structuredClone(game);
    night(gamble, { gambler: { targets: ['s3'], role: 'fool' } });
    expect(dead(gamble)).toEqual(['P1']);
    const killed = structuredClone(game);
    night(killed, { gambler: { targets: ['s1'], role: 'gambler' }, po: { targets: ['s1'] } });
    expect(dead(killed)).toEqual(['P0', 'P1']);
    const drunk = structuredClone(game);
    placeToken(drunk, 's0', 'drunk', 'sailor', { until: 9 });
    night(drunk, { gambler: { targets: ['s1'], role: 'gambler' }, po: { targets: ['s1'] } });
    expect(dead(drunk)).toEqual(['P1']);
    const executed = start();
    day(executed, 's1');
    expect(dead(executed)).toEqual(['P1']);
  });
});

const setGrandchildNow = (game: Game) => {
  rollGrandchild(game, BMR, seededRng(1));
  setGrandchild(game, 's1', BMR, seededRng(1));
};

describe('drunk and sober', () => {
  it('Courtier: three nights and three days, only while the Courtier is alive and sober', () => {
    const game = made('courtier', 'shabaloth', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor', 'chambermaid', 'fool');
    night(game, { courtier: { role: 'shabaloth' } });
    expect(seat(game, 0).tokens.map((t) => t.kind)).toEqual(['spent']);
    for (let n = 1; n <= 3; n++) {
      expect([n, weaknessOf(game, seat(game, 1))]).toEqual([n, 'drunk']);
      day(game);
      expect([n, weaknessOf(game, seat(game, 1))]).toEqual([n, 'drunk']);
      const attack = { targets: ['s2', 's3'] };
      if (n < 3) night(game, { shabaloth: attack });
      expect(dead(game)).toEqual([]);
    }
    expect(night(game, { shabaloth: { targets: ['s2', 's3'] } })).not.toContain('courtier');
    expect(dead(game)).toEqual(['P2', 'P3']);
  });

  it('Courtier: whoever is drunk because of a drunk Courtier is sober for as long', () => {
    const game = made('courtier', 'po', 'sailor', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game, { sailor: { targets: ['s2'] }, courtier: { role: 'po' } });
    expect(isImpaired(game, seat(game, 1))).toBe(true);
    placeToken(game, 's0', 'drunk', 'sailor', { by: 's2', until: 2 });
    // The Sailor chose themselves and is drunk, so nobody else is drunk because of them.
    expect(isImpaired(game, seat(game, 0))).toBe(false);
    placeToken(game, 's0', 'poisoned', 'poisoner', { until: 2 });
    expect(isImpaired(game, seat(game, 1))).toBe(false);
    expect(meaningOf({ kind: 'drunk', source: 'courtier' }, false)).toContain('No effect right now');
    startDay(game);
    startNight(game, BMR, seededRng(1));
    expect(isImpaired(game, seat(game, 1))).toBe(true);
    killSeat(game, 's0');
    expect(isImpaired(game, seat(game, 1))).toBe(false);
  });

  it('Courtier: a character that nobody has, and one chosen while drunk', () => {
    const game = made('courtier', 'po', 'sailor', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game, { sailor: { targets: ['s0'], pick: 's0' }, courtier: { role: 'po' } });
    expect(isImpaired(game, seat(game, 1))).toBe(false);
    day(game);
    // Sober again, but it was wasted.
    expect(night(game, { sailor: { targets: ['s4'], pick: 's4' } })).not.toContain('courtier');
    expect(isImpaired(game, seat(game, 1))).toBe(false);
    const nobody = made('courtier', 'po', 'fool', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(nobody, { courtier: { role: 'pukka' } });
    expect(players(nobody).some((s) => isImpaired(nobody, s))).toBe(false);
  });

  it('Minstrel: a Minion who dies by execution makes everybody else drunk until the next evening', () => {
    const game = made('minstrel', 'godfather', 'po', 'chambermaid', 'fool', 'pacifist', 'professor', 'devilsadvocate');
    night(game, { devilsadvocate: { targets: ['s1'] } });
    startDay(game);
    execute(game, 's1', 'vote');
    // Executed, but alive: nothing happens.
    expect(players(game).some((s) => isImpaired(game, s))).toBe(false);
    game.day.execution = null;
    execute(game, 's7', 'vote');
    expect(players(game).filter((s) => s.alive && isImpaired(game, s)).map((s) => s.name)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    night(game, { po: { targets: ['s5'] } });
    expect(dead(game)).toEqual(['P7']);
    startDay(game);
    expect(isImpaired(game, seat(game, 2))).toBe(true);
    startNight(game, BMR, seededRng(1));
    expect(players(game).some((s) => isImpaired(game, s))).toBe(false);
  });

  it('Goon: the first to choose them is drunk and decides their side, and they are told', () => {
    const game = made('goon', 'innkeeper', 'zombuul', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game);
    day(game);
    const evil = structuredClone(game);
    expect(night(evil, { innkeeper: { targets: ['s3', 's5'], pick: 's5' }, zombuul: { targets: ['s0'] } })).toEqual(['innkeeper', 'zombuul', 'turned', 'professor']);
    expect(dead(evil)).toEqual([]);
    expect(sideOf(evil.seats[0]!)).toBe('evil');
    expect(weaknessOf(evil, evil.seats[2]!)).toBe('drunk');
    // The next night somebody good is first.
    day(evil);
    startNight(evil, BMR, seededRng(1));
    expect(weaknessOf(evil, evil.seats[2]!)).toBeNull();
    const step = until(evil, 'innkeeper');
    choose(evil, step, { targets: ['s0', 's3'], pick: 's3' });
    expect(nightSteps(evil).find((s) => s.key === step.key)!.impaired).toBe(true);
    finishStep(evil, BMR, seededRng(1));
    expect(currentStep(evil).type).toBe('turned');
    expect(cardsFor(evil, currentStep(evil), undefined)).toEqual([{ kind: 'text', lead: 'You are good now', note: 'You win with the good team. You are still the Goon.' }]);
    // The protection has failed, and the Demon is only the second.
    playOn(evil, { zombuul: { targets: ['s0'] } });
    expect(dead(evil)).toEqual(['P0']);
  });

  it('Goon: only the first one counts, on the same side nobody is told, and an Assassin kills them', () => {
    const same = made('goon', 'exorcist', 'po', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(same);
    day(same);
    expect(night(same, { exorcist: { targets: ['s0'] } })).not.toContain('turned');
    expect(weaknessOf(same, seat(same, 1))).toBe('drunk');
    const game = made('goon', 'assassin', 'po', 'minstrel', 'gossip', 'pacifist', 'professor');
    night(game);
    day(game);
    night(game, { assassin: { targets: ['s0'] } });
    expect(dead(game)).toEqual(['P0']);
    expect(sideOf(seat(game, 0))).toBe('evil');
  });

  it('Goon: a Shabaloth who chooses them second still kills the first', () => {
    const game = made('goon', 'gossip', 'shabaloth', 'minstrel', 'godfather', 'pacifist', 'professor');
    night(game);
    day(game);
    const other = structuredClone(game);
    night(game, { shabaloth: { targets: ['s1', 's0'] } });
    expect(dead(game)).toEqual(['P1']);
    night(other, { shabaloth: { targets: ['s0', 's1'] } });
    expect(dead(other)).toEqual([]);
  });
});

describe('who learns something', () => {
  it('Chambermaid: counts who is woken for their own ability tonight', () => {
    const count = (game: Game, ...targets: string[]) => {
      const step = stepFor(game, 'chambermaid')!;
      const answer = fillAnswer(game, step, { ...blankAnswer(), targets }, BMR, seededRng(1));
      return [answer.number, explain(game, step, answer)?.right];
    };
    const game = made('chambermaid', 'innkeeper', 'po', 'minstrel', 'godfather', 'exorcist', 'sailor', 'assassin');
    startNight(game, BMR, seededRng(1));
    // The first night: the evil team has only met, but the Godfather has learned something.
    expect(count(game, 's2', 's7')).toEqual([0, true]);
    expect(count(game, 's4', 's6')).toEqual([2, true]);
    expect(count(game, 's1', 's5')).toEqual([0, true]);
    game.cycle = 2;
    expect(count(game, 's1', 's3')).toEqual([1, true]);
    expect(count(game, 's4', 's7')).toEqual([1, true]);
    // Drunk or poisoned still counts. Stopped by the Exorcist does not.
    placeToken(game, 's1', 'drunk', 'sailor');
    expect(count(game, 's1', 's2')).toEqual([2, true]);
    placeToken(game, 's2', 'exorcised', 'exorcist');
    expect(count(game, 's1', 's2')).toEqual([1, true]);
    placeToken(game, 's7', 'spent', 'assassin');
    expect(count(game, 's1', 's7')).toEqual([1, true]);
  });

  it('Professor: a Townsfolk comes back with their ability, and learns again what they learned on the first night', () => {
    const game = made('professor', 'grandmother', 'po', 'tinker', 'godfather', 'courtier', 'gossip', 'minstrel');
    night(game, { courtier: { role: 'fool' } });
    day(game, 's5');
    const other = structuredClone(game);
    startNight(game, BMR, seededRng(1));
    const step = until(game, 'professor');
    expect(choiceOf(game, step)!.blocked).toEqual(['s0', 's1', 's2', 's3', 's4', 's6', 's7']);
    choose(game, step, { targets: ['s5'] });
    playOnFrom(game);
    expect(dead(game)).toEqual([]);
    startDay(game);
    announceDeaths(game);
    expect(seat(game, 5)).toMatchObject({ alive: true, shownDead: false });
    // They can use it again.
    expect(night(game)).toEqual(expect.arrayContaining(['courtier']));
    // The Grandmother gets another grandchild.
    killSeat(other, 's1');
    other.seats[1]!.shownDead = true;
    startNight(other, BMR, seededRng(1));
    choose(other, until(other, 'professor'), { targets: ['s1'] });
    finishStep(other, BMR, seededRng(1));
    expect(playOn(other)).toContain('grandmother');
  });

  it('Professor: somebody who is no Townsfolk stays dead, and it is used up', () => {
    const game = made('professor', 'tinker', 'po', 'gossip', 'godfather', 'courtier', 'fool');
    night(game);
    day(game, 's1');
    night(game, { professor: { targets: ['s1'] } });
    expect(dead(game)).toEqual(['P1']);
    day(game);
    expect(night(game)).not.toContain('professor');
  });

  it('Exorcist: the Demon hears who it was, and nobody else is stopped', () => {
    const game = made('exorcist', 'po', 'assassin', 'minstrel', 'godfather', 'pacifist', 'gossip');
    night(game);
    day(game);
    startNight(game, BMR, seededRng(1));
    const step = until(game, 'exorcist');
    choose(game, step, { targets: ['s1'] });
    finishStep(game, BMR, seededRng(1));
    const stopped = currentStep(game);
    expect(stopped.type).toBe('stopped');
    expect(cardsFor(game, stopped, undefined)).toEqual([{ kind: 'seats', lead: 'You do nothing tonight. You were found by the', role: 'exorcist', seats: ['s0'] }]);
    expect(playOn(game)).toEqual(['stopped', 'assassin']);
    day(game);
    startNight(game, BMR, seededRng(1));
    expect(choiceOf(game, until(game, 'exorcist'))!.blocked).toEqual(['s1']);
    // Drunk, they find nobody.
    placeToken(game, 's0', 'drunk', 'courtier');
    game.memory = {};
    choose(game, currentStep(game), { targets: ['s1'] });
    expect(playOn(game, { exorcist: { targets: ['s1'] } })).toContain('po');
  });

  it('Godfather: sees every Outsider, or that there are none, and wrong ones while drunk', () => {
    const none = made('godfather', 'po', 'gossip', 'minstrel', 'professor');
    night(none);
    expect(cards(none, 'godfather')).toEqual([{ kind: 'number', n: 0, note: 'There are no Outsiders in play' }]);
    const game = made('godfather', 'tinker', 'po', 'gossip', 'minstrel', 'professor', 'sailor');
    startNight(game, BMR, seededRng(1));
    placeToken(game, 's0', 'drunk', 'sailor');
    const step = stepFor(game, 'godfather')!;
    const answer = fillAnswer(game, step, { ...blankAnswer(), truthful: false }, BMR, seededRng(1));
    expect(answer.roles!.every((id) => teamOf(id) === 'outsider' && id !== 'tinker')).toBe(true);
    expect(explain(game, step, answer)).toMatchObject({ right: false });
  });
});

describe('the Lunatic', () => {
  const table7 = () => made('lunatic', 'po', 'gossip', 'minstrel', 'godfather', 'pacifist', 'professor', 'exorcist');

  it('is told what a Demon is told, and the real Demon is told about them', () => {
    const game = table7();
    game.bluffs = ['sailor', 'fool', 'tealady'];
    rollDelusion(game, BMR, seededRng(2));
    startNight(game, BMR, seededRng(1));
    const fooled = until(game, 'fooled');
    const [minions, bluffs] = cardsFor(game, fooled, undefined);
    expect(minions).toMatchObject({ kind: 'seats', lead: 'This is your Minion' });
    expect((minions as { seats: string[] }).seats).not.toContain('s0');
    expect(bluffs).toMatchObject({ kind: 'roles', roles: game.delusion!.bluffs });
    expect(new Set(game.delusion!.bluffs).size).toBe(3);
    const demon = until(game, 'demon');
    expect(demon.seats).toEqual(['s1']);
    expect(cardsFor(game, demon, undefined).at(-1)).toEqual({ kind: 'seats', lead: 'They think they are you. This is the', role: 'lunatic', seats: ['s0'] });
    expect(cueFor(game, demon, 'wake')).toContain('Lunatic');
  });

  it('attacks nobody, and the Demon hears whom they chose', () => {
    const game = table7();
    night(game);
    day(game);
    expect(night(game, { lunatic: { targets: ['s2'] }, po: { targets: ['s3'] } }).slice(0, 4)).toEqual(['lunatic', 'report', 'exorcist', 'po']);
    expect(dead(game)).toEqual(['P3']);
    const report = nightSteps(game).find((s) => s.type === 'report')!;
    expect(report.seats).toEqual(['s1']);
    expect(cardsFor(game, report, undefined)).toEqual([{ kind: 'seats', lead: 'The Lunatic has chosen', seats: ['s2'] }]);
  });

  it('is woken when the Demon they believe in would be', () => {
    const game = table7();
    seat(game, 0).believes = 'zombuul';
    night(game);
    day(game, 's2', false);
    expect(night(game)).not.toContain('lunatic');
    const pukka = table7();
    seat(pukka, 0).believes = 'pukka';
    expect(night(pukka)).toContain('lunatic');
    const demon = nightSteps(pukka).find((s) => s.type === 'demon')!;
    expect(cardsFor(pukka, demon, undefined).at(-1)).toMatchObject({ lead: 'The Lunatic has chosen' });
    const po = table7();
    night(po);
    day(po);
    night(po, { lunatic: { pass: true } });
    day(po);
    startNight(po, BMR, seededRng(1));
    expect(choiceOf(po, until(po, 'lunatic'))).toMatchObject({ count: 3 });
  });

  it('believes in the Demon who is in the game, unless the storyteller picks another', () => {
    for (let seed = 1; seed < 80; seed++) {
      const game = table(...Array.from({ length: 8 }, () => null));
      for (const s of game.seats) Object.assign(s, { kind: 'player' });
      game.bag = generateBag(8, BMR, seededRng(seed), { chosen: ['lunatic'] });
      dealBag(game, BMR, BMR, seededRng(seed));
      const lunatic = players(game).find((s) => s.role === 'lunatic')!;
      const demon = players(game).find((s) => isDemon(s.role))!;
      expect(lunatic.believes).toBe(demon.role);
      expect(game.delusion!.minions).not.toContain(lunatic.id);
      expect(game.delusion!.bluffs.every((id) => alignmentOf(id) === 'good')).toBe(true);
      setBelief(game, lunatic.id, 'zombuul', BMR, seededRng(seed));
      expect(lunatic.believes).toBe('zombuul');
    }
  });
});

describe('the Mastermind', () => {
  const start = () => {
    const game = made('mastermind', 'po', 'godfather', 'gossip', 'minstrel', 'devilsadvocate', 'exorcist', 'fool');
    night(game);
    startDay(game);
    game.day.morning = 'open';
    execute(game, 's1', 'vote');
    return game;
  };

  it('gets one more day after the Demon was executed, and nobody is told', () => {
    const game = start();
    expect(checkWin(game, { dayOver: true })).toBeNull();
    expect(executionNote(game)).toContain('Do not say that the Demon is dead');
    // The dead Demon does not act.
    expect(night(game)).not.toContain('po');
    expect(checkWin(game)).toBeNull();
  });

  it('decides by who is executed on that day, even if they survive', () => {
    for (const [executed, lives, winner] of [['s3', false, 'evil'], ['s3', true, 'evil'], ['s2', true, 'good'], [null, false, 'good']] as const) {
      const game = start();
      night(game);
      startDay(game);
      execute(game, executed, executed ? 'vote' : 'none', lives);
      expect([executed, lives, checkWin(game, { dayOver: true })?.team]).toEqual([executed, lives, winner]);
    }
  });

  it('is too late once dead, and does nothing about a death at night or a Zombuul who only seems dead', () => {
    const late = made('mastermind', 'po', 'godfather', 'gossip', 'minstrel', 'exorcist', 'fool');
    startDay(late);
    killSeat(late, 's0');
    execute(late, 's1', 'vote');
    expect(checkWin(late)?.team).toBe('good');
    const atNight = made('mastermind', 'po', 'godfather', 'gossip', 'minstrel', 'exorcist', 'fool');
    startNight(atNight, BMR, seededRng(1));
    strike(atNight, 's1', 'ability');
    expect(checkWin(atNight)?.team).toBe('good');
    const zombuul = made('mastermind', 'zombuul', 'godfather', 'gossip', 'minstrel', 'exorcist', 'fool');
    startDay(zombuul);
    execute(zombuul, 's1', 'vote');
    expect(zombuul.lastDay).toBeUndefined();
    zombuul.day.execution = null;
    execute(zombuul, 's1', 'vote');
    expect(zombuul.lastDay).toBe(1);
  });
});

describe('dealing Bad Moon Rising', () => {
  it('draws one Demon out of four, and one Outsider more or fewer with a Godfather', () => {
    const demons = new Set<RoleId>();
    const shifts = new Set<number>();
    for (let count = 5; count <= 15; count++)
      for (let seed = 1; seed <= 60; seed++) {
        const bag = generateBag(count, BMR, seededRng(seed * 7 + count));
        const teams = countTeams(bag);
        expect([count, bag.length, new Set(bag).size, teams.demon]).toEqual([count, count, count, 1]);
        demons.add(bag.find(isDemon)!);
        const allowed = outsiderCounts(count, bag);
        expect([count, allowed.includes(teams.outsider)]).toEqual([count, true]);
        if (bag.includes('godfather')) shifts.add(teams.outsider - outsiderCounts(count, [])[0]!);
      }
    expect(demons.size).toBe(4);
    expect([...shifts].sort()).toEqual([-1, 1]);
  });

  it('never needs anything from Trouble Brewing, and the other way round', () => {
    for (const [list, other] of [[BMR, ALL], [ALL, BMR]] as const)
      for (let seed = 1; seed <= 60; seed++) {
        const game = table(...Array.from({ length: 5 + (seed % 11) }, () => null));
        for (const s of game.seats) Object.assign(s, { kind: 'player' });
        game.bag = generateBag(game.seats.length, list, seededRng(seed));
        dealBag(game, list, list, seededRng(seed));
        const used = [...players(game).flatMap((s) => [s.role, s.believes]), ...game.bluffs, ...(game.delusion?.bluffs ?? []), game.grandchild?.role];
        for (const id of used) if (id) expect([id, other.has(id)]).toEqual([id, false]);
      }
  });
});

describe('what the storyteller reads', () => {
  it('whoever names a character is handed the phone for that, and nobody else is', () => {
    const naming: RoleId[] = [];
    for (const role of ROLE_IDS) {
      const game = made(role, 'po', 'minstrel', 'pacifist', 'godfather', 'gossip', 'professor');
      const choice = actOf(role)?.choice?.(game, { key: `${role}:s0`, type: 'role', role, seats: ['s0'], impaired: false });
      expect([role, actOf(role)?.tap !== undefined]).toEqual([role, choice?.guess !== undefined]);
      if (choice?.guess) naming.push(role);
    }
    expect(naming).toEqual(['gambler', 'courtier', 'philosopher']);

    const game = made('courtier', 'gambler', 'po', 'minstrel', 'godfather', 'pacifist', 'sailor');
    night(game);
    startDay(game);
    startNight(game, BMR, seededRng(1));
    const [courtier, gambler, sailor] = (['courtier', 'gambler', 'sailor'] as const).map((role) => stepFor(game, role)!);
    expect([courtier, gambler, sailor].map((step) => namesCharacter(step!))).toEqual([true, true, false]);
    expect(cueFor(game, courtier!, 'wake')).toBe('Wake P0. They point at a character, or shake their head to wait.');
    expect(cueFor(game, courtier!, 'wake', true)).toBe('Wake P0. Show them this phone, and they tap a character, or “Not tonight”.');
    expect(isNaming(game, courtier!)).toBe(true);
    // The Gambler points at a player first, as everybody does, and only the character is chosen on the phone.
    expect(cueFor(game, gambler!, 'wake')).toBe('Wake P1. They point at a player, and then at a character.');
    expect(cueFor(game, gambler!, 'wake', true)).toBe('Wake P1. They point at a player, and then tap a character on this phone.');
    expect([isNaming(game, gambler!), isNaming(game, sailor!)]).toEqual([false, false]);
    game.night.answers[gambler!.key] = { ...blankAnswer(), targets: ['s2'] };
    expect(cueFor(game, gambler!, 'wake', true)).toBe('Now show P1 this phone. They tap the character they think it is.');
    expect(isNaming(game, gambler!)).toBe(true);
    expect(cueFor(game, gambler!, 'sleep', true)).toBe('Wait until P1 has closed their eyes.');
    // The Sailor has nothing to say after that.
    game.night.answers[sailor!.key] = { ...blankAnswer(), targets: ['s2'] };
    expect(isNaming(game, sailor!)).toBe(false);
    expect(cueFor(game, sailor!, 'wake', true)).toBe(cueFor(game, sailor!, 'wake'));
  });

  it('there is something to say about every turn, in every state', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const count = 7 + (seed % 9);
      const game = table(...Array.from({ length: count }, () => null));
      for (const s of game.seats) Object.assign(s, { kind: 'player' });
      game.bag = generateBag(count, BMR, seededRng(seed));
      dealBag(game, BMR, BMR, seededRng(seed));
      for (let n = 0; n < 2; n++) {
        startNight(game, BMR, seededRng(seed));
        for (let i = 0; i < 60 && currentStep(game).type !== 'dawn'; i++) {
          const step = currentStep(game);
          if (step.type !== 'dusk') {
            for (const phase of ['wake', 'tell', 'sleep'] as const) expect(cueFor(game, step, phase)!.length).toBeGreaterThan(15);
            expect(skipNote(game, step)).not.toMatch(/undefined|null|  /);
            expect(tonight(game, step.key).some((t) => t.state === 'now')).toBe(true);
          }
          const choice = choiceOf(game, step);
          if (choice) choose(game, step, { targets: players(game).filter((s) => !choice.blocked.includes(s.id)).slice(0, choice.count).map((s) => s.id), role: choice.guess ? 'fool' : null });
          const answer = game.night.answers[step.key];
          if (answer) for (const line of [...outcomeOf(game, step, answer).map((o) => o.text), recap(game, step, answer), explain(game, step, answer)?.text ?? '']) expect(line).not.toMatch(/undefined|null|  /);
          if (seed % 5 === 0 && i % 4 === 3) skipStep(game, BMR, seededRng(i));
          else finishStep(game, BMR, seededRng(i));
        }
        expect(currentStep(game).type).toBe('dawn');
        startDay(game);
        execute(game, alivePlayers(game).find((s) => !isDemon(s.role))?.id ?? null, 'vote');
      }
      for (const entry of game.log) expect(entry.text).not.toMatch(/undefined|null|  /);
      expect(seatById(game, 's0')).toBeDefined();
    }
  });
});
