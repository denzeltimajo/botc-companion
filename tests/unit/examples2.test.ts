import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { checkWin, curse, execute, fateOf, hearGossip } from '../../src/game/day';
import { EXAMPLES } from '../../src/game/examples';
import { announceDeaths, createGame, currentStep, finishStep, newSeat, startDay, startNight } from '../../src/game/game';
import { blankAnswer, cardsFor, choiceOf, fillAnswer, nightSteps, type Step } from '../../src/game/night';
import { seededRng } from '../../src/game/random';
import { empathCount } from '../../src/game/readings';
import { ROLES } from '../../src/game/roles';
import { giftOf, isImpaired, players, seatById, sideOf } from '../../src/game/seating';
import type { Answer, Game, RoleId } from '../../src/game/types';

/**
 * The examples for Bad Moon Rising and for the characters from other scripts, played through night by night with the
 * functions of the real game. Everybody has their name as their id.
 */

type Cast = Array<[name: string, role: RoleId, believes?: RoleId]>;
type Choices = Record<string, Partial<Answer>>;
const ALL: ReadonlySet<RoleId> = new Set(ROLES.map((r) => r.id));
/** Quiet at night, and nothing about them matters here. */
const FILLERS: RoleId[] = ['slayer', 'virgin', 'saint', 'recluse', 'baron'];

/** The people from an example, whoever else is needed, and quiet company. It is the day before `night`. */
function before(night: number, id: RoleId, others: Cast = [], swap: Partial<Record<string, RoleId>> = {}): Game {
  const cast: Cast = [...EXAMPLES[id].seats.map((s): Cast[number] => (s.believes ? [s.name, s.role, s.believes] : [s.name, s.role])), ...others];
  const everyone: Cast = [...cast, ...FILLERS.filter((role) => !cast.some(([, held]) => held === role)).map((role): Cast[number] => [role, role])];
  const seats = everyone.map(([name, role, believes]) => ({ ...newSeat('player', name), id: name, role: swap[name] ?? role, believes: believes ?? null, told: believes ?? role }));
  return { ...createGame(seats), stage: night === 1 ? 'setup' : 'day', cycle: night - 1, bluffs: ['chef', 'monk', 'soldier'] };
}

const turnOf = (g: Game, who: string, role?: RoleId): Step | undefined => nightSteps(g).find((s) => s.type === 'role' && s.seats[0] === who && (!role || s.role === role));

/** One night with these choices, and then the morning. Whoever is not mentioned does nothing that matters. */
function night(g: Game, choices: Choices = {}, watch: (step: Step, cards: ShowCard[]) => void = () => {}): string[] {
  startNight(g, ALL, seededRng(1));
  for (let i = 0; i < 60 && currentStep(g).type !== 'dawn'; i++) {
    const step = currentStep(g);
    if (step.type === 'role') {
      const choice = choiceOf(g, step);
      const wish = choices[`${step.seats[0]} as ${step.role}`] ?? choices[step.seats[0]!];
      const idle: Partial<Answer> | null = !choice ? null : choice.optional ? { pass: true } : { targets: players(g).filter((s) => !choice.blocked.includes(s.id)).slice(-choice.count).map((s) => s.id), role: null };
      if (wish || idle || step.quiet) {
        const { pick, role, ...rest } = wish ?? idle ?? {};
        g.night.answers[step.key] = { ...blankAnswer(), ...rest };
        const now = currentStep(g);
        const filled = fillAnswer(g, now, { ...blankAnswer(), truthful: !now.impaired, ...rest }, ALL, seededRng(3));
        g.night.answers[step.key] = { ...filled, ...(role !== undefined ? { role } : {}), ...(pick !== undefined ? { pick } : step.quiet ? { pick: null } : {}) };
      }
    }
    watch(currentStep(g), cardsFor(g, currentStep(g), g.night.answers[step.key]));
    finishStep(g, ALL, seededRng(2));
  }
  startDay(g);
  announceDeaths(g);
  g.day.morning = 'open';
  return [...g.night.deaths].sort();
}
const lives = (g: Game, who: string): boolean => seatById(g, who)!.alive;
/** Whoever is not in the example dies in their place. */
const NOBODY = 'baron';

describe('examples for Bad Moon Rising', () => {
  it('grandmother: knows Ana, and dies with Ana if it was the Demon', () => {
    const g = before(1, 'grandmother', [['Cleo', 'po']]);
    g.grandchild = { for: 'You/grandmother', seat: 'Ana', role: 'gambler', chosen: { seat: true, role: false } };
    const seen: ShowCard[] = [];
    night(g, {}, (step, cards) => void (step.role === 'grandmother' && seen.push(...cards)));
    expect(seen).toEqual([EXAMPLES.grandmother.card]);
    const executed = structuredClone(g);
    execute(executed, 'Ana', 'vote');
    expect([lives(executed, 'Ana'), lives(executed, 'You')]).toEqual([false, true]);
    execute(g, null, 'none');
    expect(night(g, { Cleo: { targets: ['Ana'] } })).toEqual(['Ana', 'You']);
  });

  it('sailor: a drunk Demon kills nobody, and a drunk Sailor can die', () => {
    const g = before(2, 'sailor');
    expect(night(g, { You: { targets: ['Cleo'], pick: 'Cleo' }, Cleo: { targets: [NOBODY] } })).toEqual([]);
    expect(night(g, { You: { targets: ['Cleo'], pick: 'You' }, Cleo: { targets: ['You'] } })).toEqual(['You']);
  });

  it('chambermaid: a 1 about the Innkeeper and the Minstrel, and a 2 about an Exorcist', () => {
    for (const [ben, n] of [['minstrel', 1], ['exorcist', 2]] as const) {
      const g = before(2, 'chambermaid', [['Cleo', 'po']], { Ben: ben });
      const seen: ShowCard[] = [];
      night(g, { You: { targets: ['Ana', 'Ben'] } }, (step, cards) => void (step.role === 'chambermaid' && seen.push(...cards)));
      expect(seen.at(-1)).toMatchObject({ kind: 'number', n });
      if (n === 1) expect(seen.at(-1)).toEqual(EXAMPLES.chambermaid.card);
    }
  });

  it('exorcist: Cleo is woken, told, and does nothing, and cannot be chosen again the next night', () => {
    const g = before(3, 'exorcist');
    const told: ShowCard[] = [];
    expect(night(g, { You: { targets: ['Cleo'] }, Cleo: { targets: ['Ana', NOBODY] } }, (step, cards) => void (step.type === 'stopped' && told.push(...cards)))).toEqual([]);
    expect(told).toEqual([{ kind: 'seats', lead: 'You do nothing tonight. You were found by the', role: 'exorcist', seats: ['You'] }]);
    startNight(g, ALL, seededRng(1));
    expect(choiceOf(g, turnOf(g, 'You')!)!.blocked).toEqual(['Cleo']);
  });

  it('innkeeper: Ana cannot die, and a drunk Fool can', () => {
    const g = before(2, 'innkeeper', [['Cleo', 'po']]);
    expect(night(g, { You: { targets: ['Ana', 'Ben'], pick: 'Ben' }, Cleo: { targets: ['Ana'] } })).toEqual([]);
    execute(g, 'Ben', 'vote');
    expect(lives(g, 'Ben')).toBe(false);
    const sober = before(2, 'innkeeper', [['Cleo', 'po']]);
    night(sober, { You: { targets: ['Ana', 'Ben'], pick: 'Ana' } });
    execute(sober, 'Ben', 'vote');
    expect(lives(sober, 'Ben')).toBe(true);
  });

  it('gambler: lives after a right guess, and dies of a wrong one', () => {
    const g = before(2, 'gambler', [['Cleo', 'po']]);
    expect(night(g, { You: { targets: ['Dana'], role: 'courtier' }, Cleo: { targets: ['saint'] } })).toEqual(['saint']);
    expect(night(g, { You: { targets: ['Eli'], role: 'professor' }, Cleo: { targets: [NOBODY] } })).toEqual(['You', NOBODY]);
  });

  it('gossip: somebody dies if it was true, on top of the Demon’s victim, and not otherwise', () => {
    const g = before(2, 'gossip', [['Cleo', 'po']]);
    hearGossip(g, 'You', true);
    expect(night(g, { You: { pick: 'Ana' }, Cleo: { targets: [NOBODY] } })).toEqual(['Ana', NOBODY]);
    hearGossip(g, 'You', false);
    expect(night(g, { You: { pick: 'saint' } })).toEqual([]);
  });

  it('courtier: the Shabaloth is drunk for three nights, and a character that nobody has changes nothing', () => {
    const g = before(2, 'courtier');
    const attack = { Cleo: { targets: ['saint', NOBODY], pick: null } };
    expect(night(g, { You: { role: 'shabaloth' }, ...attack })).toEqual([]);
    expect(night(g, attack)).toEqual([]);
    expect(night(g, attack)).toEqual([]);
    expect(night(g, attack)).toEqual([NOBODY, 'saint']);
    const other = before(2, 'courtier');
    expect(night(other, { You: { role: 'po' }, ...attack })).toEqual([NOBODY, 'saint']);
  });

  it('professor: brings the Chambermaid back, but not the Tinker, and only once', () => {
    for (const [ana, back] of [['chambermaid', true], ['tinker', false]] as const) {
      const g = before(2, 'professor', [['Cleo', 'po']], { Ana: ana });
      expect(night(g, { Cleo: { targets: ['Ana'] } })).toEqual(['Ana']);
      night(g, { You: { targets: ['Ana'] } });
      expect(lives(g, 'Ana')).toBe(back);
      expect(g.night.revived ?? []).toEqual(back ? ['Ana'] : []);
      startNight(g, ALL, seededRng(1));
      expect(turnOf(g, 'You')).toBeUndefined();
    }
  });

  it('minstrel: everybody else is drunk after a Minion was executed, until the next evening', () => {
    const g = before(2, 'minstrel', [['Ana', 'chambermaid']]);
    execute(g, 'Dana', 'vote');
    const wrong: boolean[] = [];
    expect(night(g, { Cleo: { targets: [NOBODY] }, Ana: { targets: ['You', 'saint'] } }, (step) => void (step.role === 'chambermaid' && wrong.push(!g.night.answers[step.key]!.truthful)))).toEqual([]);
    expect(wrong).toEqual([true]);
    expect(players(g).filter((s) => !isImpaired(g, s)).map((s) => s.id)).toEqual(['You']);
    expect(night(g, { Cleo: { targets: [NOBODY] } })).toEqual([NOBODY]);
    expect(players(g).some((s) => s.alive && isImpaired(g, s))).toBe(false);
  });

  it('tealady: Ana and Ben survive the Demon and the town, unless one of them is evil', () => {
    const g = before(2, 'tealady', [['Cleo', 'po']]);
    expect(night(g, { Cleo: { targets: ['Ana'] } })).toEqual([]);
    execute(g, 'Ben', 'vote');
    expect(lives(g, 'Ben')).toBe(true);
    const evil = before(2, 'tealady', [['Cleo', 'po']], { Ben: 'assassin' });
    expect(night(evil, { Cleo: { targets: ['Ana'] } })).toEqual(['Ana']);
  });

  it('pacifist: a good player may live, and may die', () => {
    const g = before(2, 'pacifist', [['Cleo', 'po'], ['Ben', 'gambler']]);
    expect([fateOf(g, 'Ana').open, fateOf(g, 'Ben').open, fateOf(g, 'Cleo').open]).toEqual([true, true, false]);
    execute(g, 'Ana', 'vote', true);
    expect([lives(g, 'Ana'), g.day.execution?.survived]).toEqual([true, true]);
    night(g);
    execute(g, 'Ben', 'vote', false);
    expect(lives(g, 'Ben')).toBe(false);
  });

  it('fool: survives the Demon, and then dies by execution', () => {
    const g = before(2, 'fool');
    expect(night(g, { Cleo: { targets: ['You'] } })).toEqual([]);
    execute(g, 'You', 'vote');
    expect(lives(g, 'You')).toBe(false);
  });

  it('goon: evil after the Demon, who kills nobody, and good again after the Innkeeper, who is drunk', () => {
    const g = before(2, 'goon');
    const woken: string[] = [];
    // The Innkeeper chooses somebody else that night.
    expect(night(g, { Ana: { targets: ['saint', NOBODY], pick: 'saint' }, Cleo: { targets: ['You'] } }, (step) => void woken.push(`${step.type}:${step.seats[0]}`))).toEqual([]);
    expect([sideOf(seatById(g, 'You')!), woken.includes('turned:You')]).toEqual(['evil', true]);
    night(g, { Ana: { targets: ['You', NOBODY], pick: NOBODY }, Cleo: { targets: ['saint'] } });
    expect(sideOf(seatById(g, 'You')!)).toBe('good');
    expect(seatById(g, 'Ana')!.tokens.some((t) => t.kind === 'drunk' && t.source === 'goon')).toBe(true);
  });

  it('lunatic: is told that they are the Po, and Cleo sees whom they chose', () => {
    const g = before(2, 'lunatic');
    expect(seatById(g, 'You')!.told).toBe('po');
    const told: ShowCard[] = [];
    expect(night(g, { You: { targets: ['Ana'] }, Cleo: { targets: ['Ana'] } }, (step, cards) => void (step.type === 'report' && told.push(...cards)))).toEqual(['Ana']);
    expect(told).toEqual([{ kind: 'seats', lead: 'The Lunatic has chosen', seats: ['Ana'] }]);
    expect(night(g, { You: { targets: ['saint'] }, Cleo: { targets: [NOBODY] } })).toEqual([NOBODY]);
  });

  it('tinker: two dead in one night', () => {
    const g = before(2, 'tinker');
    night(g, { Cleo: { targets: [NOBODY] } });
    expect(night(g, { Cleo: { targets: ['saint'] }, You: { pick: 'You' } })).toEqual(['You', NOBODY]);
  });

  it('moonchild: Ben is good and dies, and Dana would have lived', () => {
    for (const [chosen, dead] of [['Ben', ['Ben']], ['Dana', []]] as const) {
      const g = before(2, 'moonchild', [['Cleo', 'po']]);
      execute(g, 'You', 'vote');
      curse(g, 'You', chosen);
      expect(night(g, { Dana: { targets: ['You'] } })).toEqual(dead);
    }
  });

  it('godfather: sees both Outsiders, and kills after one of them was executed', () => {
    const others: Cast = [['Cleo', 'po'], ['Eli', 'fool'], ['Farah', 'gambler'], ['Gus', 'slayer']];
    const g = before(1, 'godfather', others);
    // Only the Outsiders from the example.
    g.seats = g.seats.filter((s) => s.role !== 'saint' && s.role !== 'recluse');
    const seen: ShowCard[] = [];
    night(g, {}, (step, cards) => void (step.role === 'godfather' && seen.push(...cards)));
    expect(seen).toEqual([EXAMPLES.godfather.card]);
    execute(g, null, 'none');
    night(g);
    execute(g, 'Ana', 'vote');
    expect(night(g, { You: { targets: ['Farah'] }, Cleo: { targets: ['Gus'] } })).toEqual(['Farah', 'Gus']);
  });

  it('devil’s advocate: Cleo survives the first execution, and not the second', () => {
    const g = before(2, 'devilsadvocate');
    night(g, { You: { targets: ['Cleo'] } });
    execute(g, 'Cleo', 'vote');
    expect(lives(g, 'Cleo')).toBe(true);
    night(g, { You: { targets: ['You'] } });
    expect(g.memory!['devilsadvocate:You']!.targets).toEqual(['You']);
    execute(g, 'Cleo', 'vote');
    expect(lives(g, 'Cleo')).toBe(false);
    const again = before(2, 'devilsadvocate');
    night(again, { You: { targets: ['Cleo'] } });
    startNight(again, ALL, seededRng(1));
    expect(choiceOf(again, turnOf(again, 'You')!)!.blocked).toContain('Cleo');
  });

  it('assassin: kills even a sober Sailor, once', () => {
    const g = before(4, 'assassin', [['Cleo', 'po']]);
    expect(night(g, { Ana: { targets: [NOBODY], pick: NOBODY }, You: { targets: ['Ana'] } })).toEqual(['Ana']);
    startNight(g, ALL, seededRng(1));
    expect(turnOf(g, 'You')).toBeUndefined();
  });

  it('mastermind: one more day, on which executing Ana wins it for evil, and nobody for good', () => {
    for (const [executed, winner] of [['Ana', 'evil'], [null, 'good']] as const) {
      const g = before(2, 'mastermind');
      execute(g, 'Cleo', 'vote');
      expect(checkWin(g, { dayOver: true })).toBeNull();
      expect(night(g)).toEqual([]);
      execute(g, executed, executed ? 'vote' : 'none');
      expect(checkWin(g, { dayOver: true })?.team).toBe(winner);
    }
  });

  it('zombuul: executed and alive, kills after a day without a death, and dies the second time', () => {
    const g = before(2, 'zombuul');
    execute(g, 'You', 'vote');
    expect([lives(g, 'You'), seatById(g, 'You')!.feigns, checkWin(g, { dayOver: true })]).toEqual([true, true, null]);
    expect(night(g)).toEqual([]);
    execute(g, null, 'none');
    expect(night(g, { You: { targets: ['Ana'] } })).toEqual(['Ana']);
    execute(g, 'You', 'vote');
    expect([lives(g, 'You'), checkWin(g)?.team]).toEqual([false, 'good']);
  });

  it('pukka: Ana sees a wrong number, and dies when Ben is poisoned', () => {
    const g = before(1, 'pukka');
    const truthful: boolean[] = [];
    expect(night(g, { You: { targets: ['Ana'] }, Ana: { targets: ['Ben', 'saint'] } }, (step) => void (step.role === 'chambermaid' && truthful.push(g.night.answers[step.key]!.truthful)))).toEqual([]);
    expect(truthful).toEqual([false]);
    execute(g, null, 'none');
    expect(night(g, { You: { targets: ['Ben'] } })).toEqual(['Ana']);
    expect(seatById(g, 'Ben')!.tokens.some((t) => t.kind === 'poisoned')).toBe(true);
  });

  it('shabaloth: kills Ana and Ben, and lets go of Ben', () => {
    const g = before(2, 'shabaloth');
    expect(night(g, { You: { targets: ['Ana', 'Ben'], pick: null } })).toEqual(['Ana', 'Ben']);
    expect(night(g, { You: { targets: ['saint', NOBODY], pick: 'Ben' } })).toEqual([NOBODY, 'saint']);
    expect([g.night.revived, lives(g, 'Ben')]).toEqual([['Ben'], true]);
  });

  it('po: nobody, then three, then one again', () => {
    const g = before(2, 'po');
    expect(night(g, { You: { pass: true } })).toEqual([]);
    expect(night(g, { You: { targets: ['Ana', 'Ben', 'Dana'] } })).toEqual(['Ana', 'Ben', 'Dana']);
    startNight(g, ALL, seededRng(1));
    expect(choiceOf(g, turnOf(g, 'You')!)).toMatchObject({ count: 1, optional: true });
  });
});

describe('examples for characters from other scripts', () => {
  it('ogre: Cleo is evil, and so is the Ogre from then on', () => {
    const g = before(1, 'ogre', [['Eli', 'imp']]);
    const seen: ShowCard[] = [];
    night(g, { You: { targets: ['Cleo'] } }, (step, cards) => void (step.role === 'ogre' && seen.push(...cards)));
    expect(sideOf(seatById(g, 'You')!)).toBe('evil');
    // Only the question. Nobody tells them.
    expect(seen.map((c) => c.kind)).toEqual(['choose']);
  });

  it('boffin: Cleo learns true numbers like an Empath, until the Boffin is executed', () => {
    const g = before(1, 'boffin');
    g.gift = 'empath';
    const seen: Array<{ step: Step; cards: ShowCard[] }> = [];
    night(g, {}, (step, cards) => void seen.push({ step, cards }));
    expect(seen.find((s) => s.step.type === 'gift')).toMatchObject({ step: { seats: ['You', 'Cleo'] }, cards: [EXAMPLES.boffin.card] });
    const shown = seen.find((s) => s.step.key === 'empath:Cleo')!.cards[0]!;
    expect(shown.kind === 'number' && shown.n).toBe(empathCount(g, 'Cleo', { recluse: false, spy: false }));
    execute(g, 'You', 'vote');
    expect(giftOf(g, seatById(g, 'Cleo')!)).toBeNull();
    night(g, {}, (step) => void expect(step.key).not.toBe('empath:Cleo'));
  });

  it('marionette: is shown a 0 between Ben and the Demon, who knows who they are', () => {
    const zeros: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const g = before(1, 'marionette');
      startNight(g, ALL, seededRng(seed));
      const step = turnOf(g, 'You')!;
      expect([step.role, step.impaired]).toEqual(['empath', true]);
      const card = cardsFor(g, step, fillAnswer(g, step, { ...blankAnswer(), truthful: false }, ALL, seededRng(seed)))[0]!;
      if (card.kind === 'number' && card.n === 0) {
        zeros.push(seed);
        expect(card).toEqual(EXAMPLES.marionette.card);
      }
      expect(empathCount(g, 'You', { recluse: false, spy: false })).toBe(1);
      expect(cardsFor(g, nightSteps(g).find((s) => s.type === 'demon')!, undefined)).toContainEqual({ kind: 'seats', lead: 'They do not know it, but this is your', role: 'marionette', seats: ['You'] });
    }
    expect(zeros.length).toBeGreaterThan(5);
  });

  it('every one of them is replayed here or next door', () => {
    const { length } = Object.keys(EXAMPLES);
    expect(length).toBe(22 + 25 + 3 + 4);
  });
});
