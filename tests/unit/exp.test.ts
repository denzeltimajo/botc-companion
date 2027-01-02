import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { cueFor, explain, meaningOf, recap, signsAt, signsOn, skipNote, tonight } from '../../src/game/coach';
import { checkWin, execute, fateOf, goOn, hearGossip, nominationVerdict, setNominee, slayerShot } from '../../src/game/day';
import { killSeat, placeToken, shieldOf, strike } from '../../src/game/effects';
import {
  announceDeaths,
  assignRole,
  createGame,
  currentStep,
  dealBag,
  endGame,
  fillBag,
  finishStep,
  markTold,
  moveSeat,
  newSeat,
  seatMarionette,
  setBelief,
  settleSecrets,
  skipStep,
  startDay,
  startNight,
  strayMarionette,
} from '../../src/game/game';
import { blankAnswer, cardsFor, choiceOf, fillAnswer, isWaiting, nightSteps, outcomeOf, relevantRegisters, type Step } from '../../src/game/night';
import { giftOptions, rollGift } from '../../src/game/plans';
import { readScript } from '../../src/game/presets';
import { defaultControls, toPublicState, type RevealSeat } from '../../src/game/publicState';
import { chance, pick, sample, seededRng } from '../../src/game/random';
import { ROLES, alignmentOf, isDemon, teamOf } from '../../src/game/roles';
import { alivePlayers, giftOf, holds, isImpaired, players, seatById, sideOf } from '../../src/game/seating';
import { beliefPool } from '../../src/game/setup';
import type { Answer, Game, RoleId } from '../../src/game/types';
import { GrimoireSpot } from '../../src/ui/PlayerCard';
import { seat, table } from './helpers';

/** The Ogre, the Boffin and the Marionette, as in “good time a brewin” by Chris Grace: https://www.botcscripts.com/script/7355/1.0.0 */
const SCRIPT = [
  { id: '_meta', name: 'good time a brewin', author: 'Chris Grace' },
  ...['chef', 'empath', 'fortuneteller', 'investigator', 'librarian', 'mayor', 'monk', 'ravenkeeper', 'slayer', 'soldier', 'undertaker', 'virgin', 'washerwoman'],
  ...['drunk', 'recluse', 'saint', 'ogre', 'baron', 'poisoner', 'scarletwoman', 'spy', 'boffin', 'marionette', 'imp'],
];
const brew = readScript(JSON.stringify(SCRIPT)).preset!;
const BREW: ReadonlySet<RoleId> = new Set(brew.roles);
const EVERY: ReadonlySet<RoleId> = new Set(ROLES.map((r) => r.id));

function made(roles: Array<RoleId | null>, more: Partial<Game> = {}, believes: Partial<Record<number, RoleId>> = {}): Game {
  const game = table(...roles);
  Object.assign(game, { bluffs: ['chef', 'monk', 'soldier'] satisfies RoleId[] }, more);
  for (const [i, role] of Object.entries(believes)) seat(game, Number(i)).believes = role!;
  for (const s of players(game)) markTold(game, s.id);
  return game;
}
const begin = (game: Game): void => {
  startNight(game, EVERY, seededRng(2));
};
const stepFor = (game: Game, role: RoleId): Step | undefined => nightSteps(game).find((s) => s.type === 'role' && s.role === role);
const keys = (game: Game) => nightSteps(game).map((s) => s.key);

function choose(game: Game, step: Step, patch: Partial<Answer> = {}): void {
  game.night.answers[step.key] = { ...blankAnswer(), ...patch };
  const now = nightSteps(game).find((s) => s.key === step.key)!;
  const filled = fillAnswer(game, now, { ...blankAnswer(), truthful: !now.impaired, ...patch }, EVERY, seededRng(4));
  game.night.answers[step.key] = { ...filled, ...(patch.role !== undefined ? { role: patch.role } : {}), ...(patch.pick !== undefined ? { pick: patch.pick } : {}) };
}
/** Plays the night until this step is up, or over. Everybody before chooses whatever the last seats are. */
function playTo(game: Game, key: string, choices: Record<string, Partial<Answer>> = {}): void {
  for (let i = 0; i < 80 && currentStep(game).key !== key; i++) {
    const step = currentStep(game);
    if (step.type === 'dawn') return;
    if (step.type === 'role') {
      const choice = choiceOf(game, step);
      const free = players(game).filter((s) => !choice?.blocked.includes(s.id)).slice(-(choice?.count ?? 0) || undefined);
      choose(game, step, choices[step.key] ?? (choice?.optional ? { pass: true } : choice && choice.count > 0 ? { targets: free.map((s) => s.id) } : {}));
    }
    finishStep(game, EVERY, seededRng(3));
  }
}
const day = (game: Game, executed?: string, lives?: boolean) => {
  startDay(game);
  announceDeaths(game);
  game.day.morning = 'open';
  execute(game, executed ?? null, executed ? 'vote' : 'none', lives);
};
const leads = (cards: ShowCard[]) => cards.map((c) => ('lead' in c ? `${c.lead}${'role' in c && c.role ? ` ${c.role}` : ''}` : c.kind));

describe('the script from botcscripts.com', () => {
  it('is understood completely', () => {
    expect(brew).toEqual({ name: 'good time a brewin', author: 'Chris Grace', roles: expect.any(Array) });
    expect(brew.roles).toHaveLength(24);
    expect(['townsfolk', 'outsider', 'minion', 'demon'].map((team) => brew.roles.filter((id) => teamOf(id) === team).length)).toEqual([13, 4, 6, 1]);
  });
});

describe('the Ogre', () => {
  const at = (friend: number, roles: Array<RoleId | null> = ['ogre', 'chef', 'imp', 'recluse', 'spy', 'poisoner', 'monk']) => {
    const game = made(roles);
    begin(game);
    playTo(game, 'ogre:s0', { 'poisoner:s5': { targets: ['s6'] } });
    choose(game, currentStep(game), { targets: [`s${friend}`] });
    return game;
  };

  it('is asked once, on the first night, after the Spy and before the Chambermaid, and never for themselves', () => {
    const game = made(['ogre', 'chambermaid', 'imp', 'spy', 'monk', 'empath', 'chef']);
    begin(game);
    const order = keys(game);
    expect(order.indexOf('spy:s3')).toBeLessThan(order.indexOf('ogre:s0'));
    expect(order.indexOf('ogre:s0')).toBeLessThan(order.indexOf('chambermaid:s1'));
    expect(choiceOf(game, stepFor(game, 'ogre')!)).toMatchObject({ count: 1, blocked: ['s0'] });
    playTo(game, 'dawn');
    day(game);
    begin(game);
    expect(stepFor(game, 'ogre')).toBeUndefined();
  });

  it('joins the side of whoever they choose, and hears nothing about it', () => {
    for (const [friend, side] of [[1, 'good'], [2, 'evil'], [4, 'evil'], [5, 'evil']] as const) {
      const game = at(friend);
      const step = currentStep(game);
      expect(leads(cardsFor(game, step, game.night.answers[step.key]))).toEqual(['Choose whose side you are on']);
      expect(outcomeOf(game, step, game.night.answers[step.key]!).at(-1)).toEqual({ who: 'P0', text: side === 'evil' ? 'is evil from now on. Do not tell them.' : 'stays good. Do not tell them.' });
      finishStep(game, EVERY, seededRng(1));
      expect(sideOf(seat(game, 0))).toBe(side);
      expect(seat(game, friend).tokens.some((t) => t.kind === 'friend')).toBe(true);
      expect(game.log.at(-1)!.text).toBe(`P0, Ogre, chose P${friend}, and ${side === 'evil' ? 'is evil now' : 'stays good'}.`);
    }
  });

  it('can be made evil by a Recluse, which is up to the storyteller, and is told then', () => {
    const game = at(3);
    const step = currentStep(game);
    const answer = game.night.answers[step.key]!;
    expect(relevantRegisters(game, step, answer)).toEqual(['recluse']);
    const as = (recluse: boolean) => ({ ...answer, registers: { ...answer.registers, recluse } });
    expect(leads(cardsFor(game, step, as(false)))).toEqual(['Choose whose side you are on']);
    expect(leads(cardsFor(game, step, as(true)))).toEqual(['Choose whose side you are on', 'You are evil now']);
    game.night.answers[step.key] = as(true);
    finishStep(game, EVERY, seededRng(1));
    expect(sideOf(seat(game, 0))).toBe('evil');
    // Nobody else needs a switch.
    const other = at(1);
    expect(relevantRegisters(other, currentStep(other), other.night.answers['ogre:s0']!)).toEqual([]);
  });

  it('does it while drunk or poisoned as well, but not if they only think they are the Ogre', () => {
    const poisoned = made(['ogre', 'chef', 'imp', 'monk', 'poisoner']);
    begin(poisoned);
    playTo(poisoned, 'ogre:s0', { 'poisoner:s4': { targets: ['s0'] } });
    expect(isImpaired(poisoned, seat(poisoned, 0))).toBe(true);
    choose(poisoned, currentStep(poisoned), { targets: ['s2'] });
    finishStep(poisoned, EVERY, seededRng(1));
    expect(sideOf(seat(poisoned, 0))).toBe('evil');

    const fake = made(['marionette', 'imp', 'chef', 'monk', 'empath'], {}, { 0: 'ogre' });
    begin(fake);
    playTo(fake, 'ogre:s0');
    choose(fake, currentStep(fake), { targets: ['s2'] });
    expect(outcomeOf(fake, currentStep(fake), fake.night.answers['ogre:s0']!)).toEqual([{ text: 'Nothing happens. P0 only thinks that they are the Ogre.' }]);
    finishStep(fake, EVERY, seededRng(1));
    expect(seat(fake, 0).turned).toBeUndefined();
    expect(sideOf(seat(fake, 0))).toBe('evil');
    expect(seat(fake, 2).tokens).toEqual([]);
  });

  it('keeps their side, whatever becomes of their friend', () => {
    const game = made(['ogre', 'goon', 'po', 'monk', 'godfather', 'chef', 'sailor']);
    begin(game);
    playTo(game, 'dawn', { 'sailor:s6': { targets: ['s3'], pick: 's3' }, 'ogre:s0': { targets: ['s1'] } });
    expect([sideOf(seat(game, 0)), sideOf(seat(game, 1))]).toEqual(['good', 'good']);
    day(game);
    begin(game);
    playTo(game, 'dawn', { 'sailor:s6': { targets: ['s3'], pick: 's3' }, 'monk:s3': { targets: ['s5'] }, 'po:s2': { targets: ['s1'] } });
    expect([sideOf(seat(game, 0)), sideOf(seat(game, 1))]).toEqual(['good', 'evil']);
  });

  it('finds out at the end: the public screen gives an evil Ogre a red border, and the Spy’s look at the Grimoire stays without any color', () => {
    for (const [friend, evil] of [['s2', true], ['s1', false]] as const) {
      const game = made(['ogre', 'chef', 'imp', 'monk', 'spy']);
      begin(game);
      playTo(game, 'dawn', { 'ogre:s0': { targets: [friend] } });
      const picture = (card: ShowCard | null = null) =>
        toPublicState(game, defaultControls(), { card, guide: '', tips: true, joinUrl: null, lesson: null, tracks: null, now: 0 });
      const spot = (colored: boolean, secrets: RevealSeat[] | null) => {
        const { role, believes, turned } = secrets!.find(({ id }) => id === 's0')!;
        return renderToStaticMarkup(createElement(GrimoireSpot, { seat: { id: 's0', name: 'P0', empty: false, dead: false, role, believes, turned }, name: 'P0', colored }));
      };
      expect(picture().reveal).toBeNull();
      expect(spot(false, picture({ kind: 'grimoire' }).grimoire)).not.toMatch(/data-t(urned|eam)/);
      endGame(game, { team: 'evil', reason: 'Only two players are alive.' });
      expect(spot(true, picture().reveal).includes('data-turned="evil"')).toBe(evil);
    }
  });

  it('counts as evil for everybody else from then on', () => {
    const game = at(2, ['ogre', 'empath', 'imp', 'mastermind', 'pacifist', 'poisoner', 'monk']);
    finishStep(game, EVERY, seededRng(1));
    playTo(game, 'dawn');
    startDay(game);
    // Between an evil Ogre and the Imp.
    begin(game);
    const step = stepFor(game, 'empath')!;
    expect(fillAnswer(game, step, blankAnswer(), EVERY, seededRng(1)).number).toBe(2);
    startDay(game);
    expect(fateOf(game, 's0').open).toBe(false);
    game.lastDay = game.cycle;
    killSeat(game, 's2');
    game.day.execution = { seat: 's0', cause: 'vote', died: true };
    expect(checkWin(game, { dayOver: true })?.team).toBe('good');
  });
});

describe('the Boffin', () => {
  const party: Array<RoleId | null> = ['boffin', 'chef', 'imp', 'monk', 'poisoner', 'saint', 'empath'];
  const given = (gift: RoleId, roles = party, more: Partial<Game> = {}) => made(roles, { gift, ...more });

  it('gives the Demon a good character that nobody has or thinks they have', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = made(['boffin', 'drunk', 'imp', 'monk', 'poisoner', 'ogre', 'chef'], {}, { 1: 'empath' });
      settleSecrets(game, BREW, seededRng(seed));
      const { gift } = game;
      expect(gift && alignmentOf(gift)).toBe('good');
      expect(['drunk', 'lunatic', 'ogre', 'monk', 'chef']).not.toContain(gift);
      expect(gift).not.toBe(seat(game, 1).believes);
      expect(BREW.has(gift!)).toBe(true);
      // It stays, until somebody else has it.
      settleSecrets(game, BREW, seededRng(seed + 1));
      expect(game.gift).toBe(gift);
      assignRole(game, 's6', gift!, BREW, seededRng(seed));
      expect(game.gift).not.toBe(gift);
      rollGift(game, BREW, seededRng(seed));
      expect(giftOptions(game, BREW)).toContain(game.gift);
    }
    const without = made(['ogre', 'chef', 'imp', 'monk', 'poisoner']);
    without.gift = 'empath';
    settleSecrets(without, BREW, seededRng(1));
    expect(without.gift).toBeUndefined();
  });

  it('is woken together with the Demon first of all, even at a small table', () => {
    for (const roles of [party, party.slice(0, 5)]) {
      const game = given('undertaker', roles);
      begin(game);
      const steps = nightSteps(game).filter((s) => s.type !== 'dusk');
      expect(steps[0]).toMatchObject({ type: 'gift', seats: ['s0', 's2'] });
      expect(cardsFor(game, steps[0]!, undefined)).toEqual([{ kind: 'role', lead: 'The Demon also has the ability of the', role: 'undertaker' }]);
      expect(cueFor(game, steps[0]!, 'wake')).toBe('Wake P0 and P2 together. Show them what else the Demon can do.');
      expect(cueFor(game, steps[0]!, 'sleep')).toBe('Wait until P0 and P2 have closed their eyes.');
      expect(tonight(game, 'x')[0]).toMatchObject({ role: 'boffin', title: 'Boffin', who: 'P0 and P2' });
    }
  });

  it('lets the Demon take the turns of that character, with the truth, however poisoned the Demon is', () => {
    const game = given('empath', ['boffin', 'chef', 'imp', 'spy', 'poisoner', 'saint', 'monk']);
    begin(game);
    playTo(game, 'empath:s2', { 'poisoner:s4': { targets: ['s2'] } });
    const step = currentStep(game);
    expect(step).toMatchObject({ key: 'empath:s2', role: 'empath', seats: ['s2'], impaired: false });
    const answer = game.night.answers[step.key]!;
    expect(answer.truthful).toBe(true);
    expect(explain(game, step, answer)!.right).toBe(true);
    finishStep(game, EVERY, seededRng(1));
    expect(game.log.at(-1)!.text).toMatch(/^P2, Imp with the ability of the Empath, learned [012]\.$/);
    // The Demon's own ability is another matter.
    playTo(game, 'dawn');
    day(game);
    begin(game);
    playTo(game, 'imp:s2', { 'poisoner:s4': { targets: ['s2'] } });
    expect(currentStep(game).impaired).toBe(true);
    expect(tonight(game, 'x').find((t) => t.key === 'empath:s2')!.note).toBe('The Demon, thanks to the Boffin');
  });

  it('ends while the Boffin is poisoned, and when the Boffin dies', () => {
    const game = given('empath', ['boffin', 'chef', 'imp', 'monk', 'poisoner', 'saint', 'soldier']);
    begin(game);
    expect(giftOf(game, seat(game, 2))).toBe('empath');
    expect(giftOf(game, seat(game, 1))).toBeNull();
    placeToken(game, 's0', 'poisoned', 'poisoner', { by: 's4' });
    expect(giftOf(game, seat(game, 2))).toBeNull();
    expect(keys(game)).not.toContain('empath:s2');
    expect(signsAt(game, seat(game, 2)).at(-1)).toMatchObject({ kind: 'gift', source: 'empath', label: 'Also the Empath', void: true });
    // The poison goes with the Poisoner.
    killSeat(game, 's4');
    expect(giftOf(game, seat(game, 2))).toBe('empath');
    expect(signsAt(game, seat(game, 2)).at(-1)!.void).toBeUndefined();
    killSeat(game, 's0');
    expect(giftOf(game, seat(game, 2))).toBeNull();
    expect(signsAt(game, seat(game, 2)).some((t) => t.kind === 'gift')).toBe(false);
  });

  it('passes to whoever becomes the Demon, who is told', () => {
    const game = given('empath', ['boffin', 'chef', 'imp', 'monk', 'scarletwoman', 'saint', 'marionette'], {});
    seat(game, 6).believes = 'chef';
    begin(game);
    playTo(game, 'dawn');
    day(game, 's2');
    expect(game.pendingDemon).toBe('s4');
    expect(giftOf(game, seat(game, 4))).toBe('empath');
    expect(giftOf(game, seat(game, 2))).toBeNull();
    begin(game);
    const step = nightSteps(game).find((s) => s.type === 'become')!;
    expect(leads(cardsFor(game, step, undefined))).toEqual(['You are now the imp', 'They do not know it, but this is your marionette', 'You also have the ability of the empath']);
    expect(cueFor(game, step, 'wake')).toBe('Wake P4 and show them that they are the Imp now. Then show them who the Marionette is and what else they can do.');
    expect(keys(game)).toContain('empath:s4');
  });

  it('protects the Demon with what protects others', () => {
    const at = (gift: RoleId) => {
      const game = given(gift);
      game.stage = 'day';
      game.cycle = 2;
      return game;
    };
    const imp = (game: Game) => seat(game, 2);
    expect(shieldOf(at('sailor'), imp(at('sailor')), 'execution')).toBe('sailor');
    expect(shieldOf(at('soldier'), imp(at('soldier')), 'demon')).toBe('soldier');
    const fool = at('fool');
    expect(fateOf(fool, 's2')).toMatchObject({ lives: true, note: 'P2, the Demon, has the ability of the Fool, and survives the first time. They are executed, but live. Do not say why.' });
    execute(fool, 's2', 'vote');
    expect(imp(fool).alive).toBe(true);
    expect(shieldOf(fool, imp(fool), 'execution')).toBeNull();
    const gone = at('fool');
    killSeat(gone, 's0');
    expect(shieldOf(gone, imp(gone), 'execution')).toBeNull();
  });

  it('only costs the Demon the gift if the Demon gets drunk by it', () => {
    const game = given('sailor', ['boffin', 'chef', 'imp', 'monk', 'poisoner', 'saint', 'empath']);
    begin(game);
    playTo(game, 'dawn', { 'sailor:s2': { targets: ['s1'], pick: 's1' } });
    day(game);
    begin(game);
    playTo(game, 'sailor:s2');
    choose(game, currentStep(game), { targets: ['s1'], pick: 's2' });
    expect(outcomeOf(game, currentStep(game), game.night.answers['sailor:s2']!)[0]!.text).toBe('is still the Demon, but loses the ability of the Sailor until tomorrow evening. Until then they can die like anybody else.');
    finishStep(game, EVERY, seededRng(1));
    const demon = seat(game, 2);
    expect(isImpaired(game, demon)).toBe(false);
    expect(shieldOf(game, demon, 'execution')).toBeNull();
    // The sign itself is not idle: it says why the gift does not work.
    expect(holds(game, demon.tokens.find((t) => t.kind === 'drunk')!)).toBe(true);
    playTo(game, 'dawn', { 'monk:s3': { targets: ['s6'] }, 'imp:s2': { targets: ['s1'] }, 'poisoner:s4': { targets: ['s5'] } });
    expect(seat(game, 1).alive).toBe(false);
  });

  it('works by day as well: Virgin, Slayer, Saint, Mayor and Gossip', () => {
    const open = (gift: RoleId, roles = party) => {
      const game = given(gift, roles);
      begin(game);
      playTo(game, 'dawn');
      startDay(game);
      game.day.morning = 'open';
      return game;
    };
    const virgin = open('virgin');
    expect(nominationVerdict(virgin, 's1', 's2').note).toBe('P2, the Demon, has the ability of the Virgin, and P1 is a Townsfolk. Go on, and P1 is executed at once. Nobody votes, and the nominations are over for today.');
    setNominee(virgin, 's1', 's2');
    goOn(virgin, 'names');
    expect(seat(virgin, 1).alive).toBe(false);
    expect(nominationVerdict(virgin, 's3', 's2').act).toBeNull();

    const slayer = open('slayer');
    expect(slayerShot(slayer, 's2', 's4')).toMatchObject({ dies: false, note: 'P4 is not the Demon. Nothing happens.' });
    expect(slayerShot(slayer, 's1', 's2').note).toMatch(/is not the Slayer/);

    const saint = open('saint', ['boffin', 'chef', 'imp', 'monk', 'scarletwoman', 'virgin', 'empath']);
    expect(nominationVerdict(saint, 's1', 's2').note).toMatch(/^P2, the Demon, has the ability of the Saint\. If they are executed, good wins\./);
    execute(saint, 's2', 'vote');
    expect(saint.win).toMatchObject({ team: 'good' });

    const mayor = open('mayor');
    for (const id of ['s1', 's3', 's4', 's5']) killSeat(mayor, id);
    execute(mayor, null, 'none');
    expect(alivePlayers(mayor)).toHaveLength(3);
    expect(checkWin(mayor, { dayOver: true })).toEqual({ team: 'evil', reason: 'Three players are alive, nobody was executed, and P2, the Demon, has the ability of the Mayor.' });

    const gossip = open('gossip');
    hearGossip(gossip, 's2', true);
    begin(gossip);
    expect(keys(gossip)).toContain('gossip:s2');
  });

  it('does not get past the Exorcist, and a Goon’s ability leaves the Demon evil', () => {
    const stopped = given('chambermaid', ['boffin', 'exorcist', 'po', 'monk', 'godfather', 'fool', 'sailor']);
    stopped.stage = 'day';
    stopped.cycle = 1;
    begin(stopped);
    playTo(stopped, 'dawn', { 'exorcist:s1': { targets: ['s2'] }, 'sailor:s6': { targets: ['s3'], pick: 's3' } });
    expect(stopped.night.done).toContain('stopped:s2');
    expect(stopped.night.done).not.toContain('chambermaid:s2');

    const goon = given('goon', ['boffin', 'chef', 'po', 'monk', 'godfather', 'fool', 'innkeeper']);
    goon.stage = 'day';
    goon.cycle = 1;
    begin(goon);
    playTo(goon, 'po:s2', { 'innkeeper:s6': { targets: ['s2', 's5'], pick: 's5' } });
    expect(seat(goon, 6).tokens.some((t) => t.kind === 'drunk' && t.source === 'goon')).toBe(true);
    expect(sideOf(seat(goon, 2))).toBe('evil');
    expect(goon.night.done.some((k) => k.startsWith('turned'))).toBe(false);
    expect(goon.log.some((l) => l.text === 'P2, with the ability of the Goon, made P6 drunk.')).toBe(true);
    // A Demon who chooses themselves does not trip over it.
    choose(goon, currentStep(goon), { targets: ['s2'] });
    finishStep(goon, EVERY, seededRng(1));
    expect(seat(goon, 2).alive).toBe(false);
  });

  it('brings a red herring along if it is the Fortune Teller', () => {
    const game = given('fortuneteller', ['boffin', 'chef', 'imp', 'monk', 'poisoner', 'saint', 'empath']);
    settleSecrets(game, EVERY, seededRng(1));
    expect(players(game).filter((s) => s.tokens.some((t) => t.kind === 'herring'))).toHaveLength(1);
    game.gift = 'virgin';
    settleSecrets(game, EVERY, seededRng(1));
    expect(players(game).some((s) => s.tokens.some((t) => t.kind === 'herring'))).toBe(false);
  });
});

describe('the Marionette', () => {
  const people = (count: number) => createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat(i === 3 ? 'empty' : 'player', i === 3 ? '' : `P${i}`), id: `s${i}` })));

  it('always sits next to the Demon, however many play, and thinks they are a good character that nobody has', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 240; seed++) {
      const game = people(6 + (seed % 11));
      game.bag = ['marionette'];
      game.picked = ['marionette'];
      const rng = seededRng(seed);
      fillBag(game, BREW, BREW, rng, ['marionette']);
      dealBag(game, BREW, BREW, rng);
      expect(game.bag).toHaveLength(players(game).length);
      expect([seed, strayMarionette(game)]).toEqual([seed, null]);
      const puppet = players(game).find((s) => s.role === 'marionette')!;
      const { believes } = puppet;
      expect(believes && alignmentOf(believes)).toBe('good');
      expect(['drunk', 'lunatic']).not.toContain(believes);
      expect(players(game).some((s) => s !== puppet && (s.role === believes || s.believes === believes))).toBe(false);
      expect(game.bluffs).not.toContain(believes);
      kinds.add(teamOf(believes!));
      // Everybody has exactly one character, and the ones that were in the bag.
      expect(players(game).map((s) => s.role).sort()).toEqual([...game.bag].sort());
      const drunk = players(game).find((s) => s.role === 'drunk');
      if (drunk) expect(teamOf(drunk.believes!)).toBe('townsfolk');
    }
    expect([...kinds].sort()).toEqual(['outsider', 'townsfolk']);
  });

  it('leaves alone whoever was given a character by hand, and tells the storyteller', () => {
    const game = made(['marionette', 'chef', 'monk', 'imp', 'empath', 'virgin', 'poisoner']);
    for (const s of players(game)) s.given = true;
    seatMarionette(game, seededRng(1));
    expect(strayMarionette(game)).toMatchObject({ puppet: { id: 's0' }, demon: { id: 's3' } });
    seatMarionette(game, seededRng(1), true);
    expect(strayMarionette(game)).toBeNull();
    // Only those who have to trade do.
    const loose = made(['marionette', 'chef', 'monk', 'imp', 'empath', 'virgin', 'poisoner']);
    seat(loose, 0).given = true;
    seatMarionette(loose, seededRng(1));
    expect(seat(loose, 0).role).toBe('marionette');
    expect(strayMarionette(loose)).toBeNull();
    // Somebody changes seats afterwards.
    moveSeat(loose, 's0', 3);
    expect(typeof strayMarionette(loose)).toBe('object');
  });

  it('does not meet the evil team, and only the Demon is shown who they are', () => {
    const game = made(['imp', 'marionette', 'monk', 'chef', 'poisoner', 'virgin', 'saint'], {}, { 1: 'empath' });
    begin(game);
    const steps = nightSteps(game);
    expect(steps.find((s) => s.type === 'minions')!.seats).toEqual(['s4']);
    const demon = steps.find((s) => s.type === 'demon')!;
    expect(cardsFor(game, demon, undefined)).toEqual([
      { kind: 'seats', lead: 'This is your Minion', seats: ['s4'] },
      { kind: 'seats', lead: 'They do not know it, but this is your', role: 'marionette', seats: ['s1'] },
      { kind: 'roles', lead: 'These characters are not in play', roles: game.bluffs },
    ]);
    expect(cueFor(game, demon, 'wake')).toBe('Wake P0. Show them P4, then who the Marionette is, and then these three.');

    const alone = made(['imp', 'marionette', 'monk', 'chef', 'empath', 'virgin', 'saint'], {}, { 1: 'mayor' });
    begin(alone);
    expect(nightSteps(alone).some((s) => s.type === 'minions')).toBe(false);
    expect(leads(cardsFor(alone, nightSteps(alone).find((s) => s.type === 'demon')!, undefined))).toEqual(['They do not know it, but this is your marionette', 'These characters are not in play']);

    const small = made(['imp', 'marionette', 'monk', 'chef', 'empath'], {}, { 1: 'mayor' });
    begin(small);
    const step = nightSteps(small).find((s) => s.type === 'demon')!;
    expect(leads(cardsFor(small, step, undefined))).toEqual(['They do not know it, but this is your marionette']);
    expect(cueFor(small, step, 'wake')).toBe('Wake P0 and show them who the Marionette is.');
    expect(skipNote(small, step)).toBe('P0 does not learn who the Marionette is.');
  });

  it('is woken like the character they believe in, and misled', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = made(['imp', 'marionette', 'monk', 'chef', 'poisoner', 'virgin', 'saint'], {}, { 1: 'empath' });
      startNight(game, EVERY, seededRng(seed));
      playTo(game, 'empath:s1');
      const step = currentStep(game);
      expect(step.impaired).toBe(true);
      const reason = explain(game, step, game.night.answers[step.key]!)!;
      expect(reason.right).toBe(false);
      expect(reason.text).toMatch(/^False on purpose, because P1 is the Marionette\./);
    }
    // The same for what is planned before the first night.
    for (let seed = 1; seed <= 20; seed++) {
      const game = made(['imp', 'marionette', 'monk', 'chef', 'poisoner', 'virgin', 'saint'], {}, { 1: 'washerwoman' });
      settleSecrets(game, BREW, seededRng(seed));
      const hint = game.hints!.washerwoman!;
      expect(hint.truthful).toBe(false);
      expect(hint.targets.some((id) => seatById(game, id)!.role === hint.role)).toBe(false);
    }
  });

  it('is a Minion for everybody who looks, and can become the Imp', () => {
    const game = made(['imp', 'marionette', 'undertaker', 'chef', 'poisoner', 'virgin', 'saint'], {}, { 1: 'empath' });
    begin(game);
    expect(fillAnswer(game, stepFor(game, 'chef')!, blankAnswer(), EVERY, seededRng(1)).number).toBe(1);
    playTo(game, 'dawn');
    day(game, 's1');
    begin(game);
    expect(fillAnswer(game, stepFor(game, 'undertaker')!, blankAnswer(), EVERY, seededRng(1)).role).toBe('marionette');

    // Somebody who knows that they are a Minion comes first. Without one, it is the Marionette.
    const pass = (others: RoleId) => {
      const g = made(['imp', 'marionette', 'monk', 'chef', others, 'virgin', 'saint'], {}, { 1: 'empath' });
      g.stage = 'day';
      g.cycle = 1;
      begin(g);
      playTo(g, 'dawn', { 'imp:s0': { targets: ['s0'] }, 'monk:s2': { targets: ['s3'] }, 'poisoner:s4': { targets: ['s3'] } });
      return g;
    };
    expect(seat(pass('poisoner'), 4).role).toBe('imp');
    const alone = pass('soldier');
    expect(seat(alone, 1)).toMatchObject({ role: 'imp', believes: null, told: 'imp' });
    expect(isImpaired(alone, seat(alone, 1))).toBe(false);
  });

  it('can be given another belief, and only one that nobody has', () => {
    const game = made(['imp', 'marionette', 'monk', 'drunk', 'poisoner', 'virgin', 'saint'], {}, { 1: 'empath', 3: 'chef' });
    const pool = beliefPool(game, seat(game, 1), BREW);
    expect(pool).toContain('recluse');
    expect(pool).toContain('ogre');
    for (const taken of ['monk', 'chef', 'saint', 'drunk', 'imp'] as const) expect(pool).not.toContain(taken);
    expect(beliefPool(game, seat(game, 3), BREW).every((id) => teamOf(id) === 'townsfolk')).toBe(true);
    setBelief(game, 's1', 'ogre', BREW, seededRng(1));
    settleSecrets(game, BREW, seededRng(2));
    expect(seat(game, 1).believes).toBe('ogre');
  });
});

describe('a sign on whoever has made themselves drunk', () => {
  it('has an effect', () => {
    const game = made(['sailor', 'chef', 'po', 'fool', 'godfather']);
    begin(game);
    playTo(game, 'dawn', { 'sailor:s0': { targets: ['s1'], pick: 's0' } });
    expect(isImpaired(game, seat(game, 0))).toBe(true);
    expect(signsOn(game).find((s) => s.token.kind === 'drunk')).toMatchObject({ who: 'P0', works: true });
  });
});

describe('random games with everybody', () => {
  /** Plays a whole game with whatever comes up, and looks at everything the storyteller and the players would see. */
  function play(list: ReadonlySet<RoleId>, count: number, seed: number): Game {
    const rng = seededRng(seed);
    const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `P${i}`), id: `s${i}` })));
    fillBag(game, list, list, rng, sample([...list].filter((id) => ['ogre', 'boffin', 'marionette'].includes(id)), 1 + (seed % 3), rng).slice(0, count < 10 ? 2 : 3));
    dealBag(game, list, list, rng);
    if (chance(0.5, rng)) for (const s of players(game)) markTold(game, s.id);
    const look = (step: Step, answer?: Answer) => {
      const cards = cardsFor(game, step, answer, list);
      for (const card of cards) {
        if ('role' in card && card.role) expect(EVERY.has(card.role)).toBe(true);
        if ('seats' in card && card.seats) for (const id of card.seats) expect(seatById(game, id)).toBeDefined();
        // Nobody is ever shown that they are the Marionette, the Drunk or the Lunatic.
        if (card.kind === 'role' && card.own) expect(['marionette', 'drunk', 'lunatic']).not.toContain(card.role);
      }
      const said = [cueFor(game, step, 'wake'), cueFor(game, step, 'tell'), cueFor(game, step, 'sleep'), skipNote(game, step), recap(game, step, answer), ...(answer ? outcomeOf(game, step, answer).map((o) => `${o.who ?? ''} ${o.text}`) : []), ...tonight(game, step.key).flatMap((t) => [t.title, t.who, t.note ?? '']), ...signsOn(game).map(({ token, works }) => meaningOf(token, works))];
      for (const line of said) expect(line ?? '').not.toMatch(/undefined|null|\[object|NaN|Nobody is the Marionette|  /);
    };
    for (let turn = 0; turn < 14 && !game.win; turn++) {
      startNight(game, list, rng);
      const keysNow = keys(game);
      expect(new Set(keysNow).size).toBe(keysNow.length);
      for (let i = 0; i < 90; i++) {
        const step = currentStep(game);
        look(step);
        if (step.type === 'dawn') break;
        if (step.type === 'role') {
          const choice = choiceOf(game, step);
          if (choice) {
            const free = players(game).filter((s) => !choice.blocked.includes(s.id)).map((s) => s.id);
            const pass = choice.optional && (free.length < choice.count || chance(0.4, rng));
            choose(game, step, pass ? { pass: true } : { targets: sample(free, choice.count, rng), ...(choice.guess ? { role: pick([...list], rng)! } : {}) });
            if (isWaiting(game, step, game.night.answers[step.key])) {
              // Nobody left to choose from.
              skipStep(game, list, rng);
              continue;
            }
          }
          look(currentStep(game), game.night.answers[step.key]);
          expect(() => explain(game, step, game.night.answers[step.key]!)).not.toThrow();
        }
        if (chance(0.05, rng) && step.type !== 'dusk') skipStep(game, list, rng);
        else finishStep(game, list, rng);
      }
      expect(currentStep(game).type).toBe('dawn');
      startDay(game);
      announceDeaths(game);
      game.day.morning = 'open';
      game.win = checkWin(game);
      if (game.win) break;
      const target = pick(alivePlayers(game), rng)!;
      const by = pick(alivePlayers(game), rng)!;
      expect(nominationVerdict(game, by.id, target.id).note).not.toMatch(/undefined|null/);
      expect(fateOf(game, target.id).note).not.toMatch(/undefined|null/);
      execute(game, chance(0.75, rng) ? target.id : null, 'vote');
      if (chance(0.15, rng)) strike(game, pick(alivePlayers(game), rng)?.id ?? 's0', 'ability');
      game.win = checkWin(game, { dayOver: true });
    }
    expect(players(game).filter((s) => s.alive && isDemon(s.role)).length).toBeLessThanOrEqual(1);
    return game;
  }

  it('from script 7355', () => {
    const wins = new Set<string>();
    for (let seed = 1; seed <= 90; seed++) {
      const { win } = play(BREW, 5 + (seed % 11), seed);
      if (win) wins.add(win.team);
    }
    expect([...wins].sort()).toEqual(['evil', 'good']);
  });
  it('from all characters', () => {
    for (let seed = 1; seed <= 110; seed++) play(EVERY, 5 + (seed % 11), seed * 7);
  });
});
