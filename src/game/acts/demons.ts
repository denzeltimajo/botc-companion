import { clearTokens, diedToday, grandmothersOf, passDemon, placeToken, resolveAttack, resurrect, shieldOf, strike, type Attack, type Shield } from '../effects';
import { chance, pick } from '../random';
import { roleName } from '../roles';
import { can, hasSign, isImpaired, isThe, players, seatById, seatName, weaknessOf } from '../seating';
import type { Game, RoleId, Seat, Token } from '../types';
import { goonAmong, namesOf, trial, type Act, type Choice, type Outcome, type Step, type Turn } from './act';

/** The Demons, and the Lunatic who thinks they are one. */

// Attacks -----------------------------------------------------------------------------------------

export interface Blow {
  target: string;
  attack: Attack;
}

/** Why nobody dies of it. The first is for the moment, the second for the history. */
const REASON: Record<Shield, [now: (name: string, the: (role: RoleId) => string) => string, then: string]> = {
  dead: [(name) => `${name} is already dead.`, 'they were already dead'],
  protected: [(name) => `The Monk is protecting ${name}.`, 'the Monk protected them'],
  soldier: [(_, the) => `${the('soldier')}.`, 'the Soldier is safe from the Demon'],
  safe: [(name) => `The Innkeeper is protecting ${name}.`, 'the Innkeeper protected them'],
  sailor: [(_, the) => `${the('sailor')}, and sober.`, 'the Sailor cannot die'],
  tealady: [(name) => `${name} is next to the Tea Lady, and both of the Tea Lady’s neighbors are good.`, 'the Tea Lady protected them'],
  pardoned: [(name) => `The Devil’s Advocate has chosen ${name}.`, 'the Devil’s Advocate had chosen them'],
  fool: [(_, the) => `${the('fool')}, and survives the first time.`, 'the Fool survives the first time'],
};
export const livesBecause = (game: Game, id: string, shield: Shield): string => REASON[shield][0](seatName(game, id), (role) => isThe(game, seatById(game, id)!, role));
export const livedBecause = (shield: Shield): string => REASON[shield][1];

const called = ({ step, self }: Turn): string => roleName(step.role ?? self.role!);

/** Why the Demon's attack comes to nothing. */
function failure(turn: Turn, { target, attack }: Blow, past: boolean): string {
  if (attack.kind !== 'none') return '';
  if (attack.why === 'impaired') return past ? `the ${called(turn)} was ${weaknessOf(turn.game, turn.self) ?? 'drunk'}` : `The ${called(turn)} is ${weaknessOf(turn.game, turn.self) ?? 'drunk'}.`;
  if (attack.why === 'goon') return past ? 'the Goon had made them drunk' : `The Goon has made the ${called(turn)} drunk.`;
  return past ? livedBecause(attack.why) : livesBecause(turn.game, target, attack.why);
}

/** From the Goon on, the Demon is drunk. */
function blow({ game, step, self, answer }: Turn, i: number): Blow {
  const target = answer.targets[i]!;
  const goon = goonAmong(game, step.key, answer.targets);
  return { target, attack: goon >= 0 && goon <= i && !isImpaired(game, self) ? { kind: 'none', why: 'goon' } : resolveAttack(game, self.id, target) };
}

function land({ game, answer }: Turn, { target, attack }: Blow): void {
  if (attack.kind === 'dies') strike(game, target, 'demon');
  else if (attack.kind === 'mayor') strike(game, answer.bounce ?? target, 'demon');
  else if (attack.kind === 'passes') passDemon(game, target, answer.heir);
  // It has saved them, and that only works once.
  else if (attack.why === 'fool') strike(game, target, 'demon');
}

/** What comes of each choice, one after the other, because one death can change what happens to the next player. */
export function blowsOf(turn: Turn): Blow[] {
  if (turn.answer.targets.length < 2) return turn.answer.targets.map((_, i) => blow(turn, i));
  const game = trial(turn.game);
  const copy = { ...turn, game, self: seatById(game, turn.self.id)! };
  return turn.answer.targets.map((_, i) => {
    const next = blow(copy, i);
    land(copy, next);
    return next;
  });
}

function outcomes(turn: Turn, blows: readonly Blow[]): Outcome[] {
  const { game, answer } = turn;
  const name = (id: string) => seatName(game, id);
  const several = blows.length > 1;
  return blows.flatMap((b): Outcome[] => {
    const { target, attack } = b;
    if (attack.kind === 'none') return several ? [{ who: name(target), text: `lives. ${failure(turn, b, false)}` }] : [{ text: `Nobody dies. ${failure(turn, b, false)}` }];
    // There is something to decide, and that says who dies.
    if (attack.kind === 'mayor') return [];
    if (attack.kind === 'passes')
      return [
        {
          who: name(target),
          text: answer.heir ? `dies. ${name(answer.heir)} becomes the Imp${attack.forced ? ', because the Scarlet Woman always takes over' : ''}.` : 'dies. No Minion is left to take over, so good wins.',
        },
      ];
    return [{ who: name(target), text: 'dies.' }, ...grieving(game, target)];
  });
}

/** Grandmothers who die along with this player. */
const grieving = (game: Game, id: string): Outcome[] =>
  grandmothersOf(game, id)
    .filter((g) => shieldOf(game, g, 'ability') === null)
    .map((g) => ({ who: seatName(game, g.id), text: `dies as well. They ${g.role === 'grandmother' ? 'are the Grandmother' : 'have the ability of the Grandmother'}, and ${seatName(game, id)} is their grandchild.` }));

/** Somebody who knows that they are a Minion makes for less of a surprise than a Marionette. */
const aware = (game: Game, heirs: readonly string[]): readonly string[] => {
  const others = heirs.filter((id) => seatById(game, id)?.role !== 'marionette');
  return others.length > 0 ? others : heirs;
};

interface Options {
  choice: NonNullable<Act['choice']>;
  ask: NonNullable<Act['ask']>;
  due?: Act['due'];
  asleep?: Act['asleep'];
}

/** A Demon who chooses players, and they die. */
export const attack = ({ due, asleep, ...options }: Options): Act => ({
  ...options,
  ...(due ? { due } : {}),
  ...(asleep ? { asleep } : {}),
  fill: (turn, _, rng) => {
    const { game, answer } = turn;
    const attacks = answer.targets.map((__, i) => blow(turn, i).attack);
    const mayor = attacks.find((a) => a.kind === 'mayor');
    const passes = attacks.find((a) => a.kind === 'passes');
    return {
      ...answer,
      bounce: mayor && chance(0.5, rng) ? (pick(mayor.candidates, rng) ?? null) : null,
      heir: passes ? (pick(aware(game, passes.heirs), rng) ?? null) : null,
    };
  },
  commit: (turn, say) => {
    const { game, answer } = turn;
    const name = (id: string) => seatName(game, id);
    if (answer.targets.length === 0) return say('chose nobody.');
    if (answer.targets.length > 1) {
      const blows = blowsOf(turn);
      const dead = blows.filter((b) => b.attack.kind !== 'none').map((b) => (b.attack.kind === 'mayor' ? (answer.bounce ?? b.target) : b.target));
      const lived = blows.filter((b) => b.attack.kind === 'none').map((b) => ` ${name(b.target)} lived: ${failure(turn, b, true)}.`);
      say(`attacked ${namesOf(game, answer.targets)}. ${dead.length > 0 ? `Killed: ${namesOf(game, dead)}.` : 'Nobody died.'}${lived.join('')}`);
      for (const b of blows) land(turn, b);
      return;
    }
    const only = blow(turn, 0);
    const { target, attack: result } = only;
    if (result.kind === 'none') say(`attacked ${name(target)}. Nobody died: ${failure(turn, only, true)}.`);
    else if (result.kind === 'passes') say('chose themselves.');
    else if (result.kind === 'mayor' && answer.bounce) say(`attacked the Mayor, ${name(target)}. ${name(answer.bounce)} died instead.`);
    else say(`killed ${name(target)}.`);
    land(turn, only);
  },
  outcome: (turn) => outcomes(turn, blowsOf(turn)),
  skipped: () => 'The Demon kills nobody tonight.',
});

// Bad Moon Rising ---------------------------------------------------------------------------------

const one = (lead: string) => (): Choice => ({ count: 1, lead, blocked: [] });

export const zombuulSleeps = (game: Game): boolean => diedToday(game).length > 0;

/** The Po's last choice was nobody, however long ago that is. */
export const poIsReady = (game: Game, step: Step): boolean => game.memory?.[step.key]?.targets.length === 0;

const po = attack({
  choice: (game, step) => (poIsReady(game, step) ? { count: 3, lead: 'Choose three players to kill', blocked: [] } : { count: 1, lead: 'Choose a player to kill', blocked: [], optional: true }),
  ask: (game, step) => (poIsReady(game, step) ? 'They chose nobody the last time, so now they point at three players.' : 'They point at a player to kill, or shake their head.'),
});

/** Whom the Shabaloth killed last night and could let go of now. */
export const eaten = (game: Game, step: Step): string[] => {
  const last = game.memory?.[step.key];
  return last?.cycle === game.cycle - 1 ? (last.killed ?? []).filter((id) => seatById(game, id)?.alive === false) : [];
};

const shabaloth = attack({ choice: () => ({ count: 2, lead: 'Choose two players to kill', blocked: [] }), ask: 'They point at two players to kill.' });

const poisonOf = (pukka: Seat) => (t: Token): boolean => t.kind === 'poisoned' && t.source === 'pukka' && (t.by === undefined || t.by === pukka.id);

/** The player the Pukka chose last, who dies tonight. */
export const pukkaVictim = (game: Game, pukka: Seat): Seat | undefined => players(game).find((s) => s.alive && s.tokens.some((t) => poisonOf(pukka)(t) && !t.void));

/**
 * The poison of last night kills, whether or not the Pukka wakes up. Whoever dies of it is still poisoned at that moment, so
 * nothing of their own can save them. While the Pukka is drunk or poisoned the old poison waits. `choose` poisons somebody new
 * first, as the rules have it.
 */
export function pukkaStrikes(game: Game, pukka: Seat, works: boolean, choose: () => void = () => {}): string[] {
  const victim = pukkaVictim(game, pukka);
  const old = players(game).flatMap((s) => s.tokens.filter(poisonOf(pukka)).map((t) => t.id));
  choose();
  const dead = works && victim ? strike(game, victim.id, 'demon') : [];
  clearTokens(game, (t) => old.includes(t.id) && (works || t.void === true));
  return dead;
}

/** `weak` is what keeps the Pukka's ability from working, and `chosen` whoever is poisoned tonight. */
export function pukkaOutcome(game: Game, pukka: Seat, weak: string | null, chosen?: string): Outcome[] {
  const victim = pukkaVictim(game, pukka);
  if (!victim) return [];
  const name = seatName(game, victim.id);
  if (weak) return [{ who: name, text: `was chosen before, and lives, because the Pukka is ${weak}.` }];
  const shield = shieldOf(game, victim, 'demon');
  if (shield) return [{ who: name, text: `was chosen before, but lives. ${livesBecause(game, victim.id, shield)}` }];
  return [{ who: name, text: 'was chosen before, and dies.' }, ...grieving(game, victim.id).filter((o) => o.who !== (chosen && seatName(game, chosen)))];
}

const pukka: Act = {
  choice: one('Choose a player to poison'),
  ask: 'They point at a player to poison.',
  outcome: ({ game, step, self, answer }) => {
    const target = seatById(game, answer.targets[0]);
    const weak = weaknessOf(game, self) ?? (step.impaired ? 'drunk' : null);
    if (!target) return pukkaOutcome(game, self, weak);
    const name = seatName(game, target.id);
    return [
      ...pukkaOutcome(game, self, weak, target.id),
      weak
        ? { who: name, text: `is not poisoned, because the Pukka is ${weak}.` }
        : spared(game, target)
          ? { who: name, text: 'is safe from the Demon, and is not poisoned.' }
          : { who: name, text: 'is poisoned from now on, and dies tomorrow night.' },
    ];
  },
  commit: ({ game, step, self, answer }, say) => {
    const target = seatById(game, answer.targets[0]);
    const before = pukkaVictim(game, self);
    const dead = pukkaStrikes(game, self, !step.impaired, () => {
      if (target) placeToken(game, target.id, 'poisoned', 'pukka', { void: step.impaired || spared(game, target), by: self.id });
    });
    const past = before ? ` ${seatName(game, before.id)}, chosen before, ${dead.includes(before.id) ? 'died' : 'lived'}.` : '';
    say(`${target ? `poisoned ${seatName(game, target.id)}.` : 'chose nobody.'}${past}`);
  },
  skipped: () => 'The Pukka poisons nobody, and nobody dies of poison tonight.',
};

/** The Demon can do nothing to them, not even poison them. */
const spared = (game: Game, seat: Seat): boolean => hasSign(game, seat, 'protected') || can(game, seat, 'soldier');

export const BMR_DEMONS = {
  zombuul: attack({
    choice: one('Choose a player to kill'),
    ask: 'They point at a player to kill.',
    due: (game) => !zombuulSleeps(game),
    asleep: (game) => (zombuulSleeps(game) ? 'Sleeps, because somebody died today' : null),
  }),
  pukka,
  shabaloth: {
    ...shabaloth,
    decision: ({ game, step }) => {
      const options = eaten(game, step);
      return options.length > 0 ? { label: 'Who comes back to life', nobody: 'Nobody', options } : null;
    },
    // Rarely, so that it stays a surprise.
    fill: (turn, enabled, rng) => {
      const options = eaten(turn.game, turn.step);
      const kept = turn.answer.pick !== undefined ? turn.answer.pick : chance(0.3, rng) ? (pick(options, rng) ?? null) : null;
      return { ...shabaloth.fill!(turn, enabled, rng), pick: kept };
    },
    outcome: (turn) => {
      const { game, answer } = turn;
      const back = answer.pick ? [{ who: seatName(game, answer.pick), text: 'comes back to life.' }] : [];
      return [...back, ...shabaloth.outcome!(turn)];
    },
    commit: (turn, say) => {
      const { game, answer } = turn;
      if (answer.pick) {
        resurrect(game, answer.pick);
        say(`let go of ${seatName(game, answer.pick)}, who is alive again.`);
      }
      shabaloth.commit!(turn, say);
    },
  },
  po,
} satisfies Partial<Record<RoleId, Act>>;

/** The one who thinks they are a Demon is asked for the same things, at the same times. */
export const lunaticWakes = (game: Game, seat: Seat): boolean => {
  if (game.cycle === 1) return seat.believes === 'pukka';
  return !(seat.believes === 'zombuul' && zombuulSleeps(game));
};
