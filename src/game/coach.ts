import { answerFrom, hintSeat } from './hints';
import { blankAnswer, choiceOf, executedToday, nightSteps, pairTeamOf, relevantRegisters, type Step } from './night';
import { chefPairs, demonAmong, empathCount } from './readings';
import { OTHER_NIGHT_ORDER, roleName, teamOf } from './roles';
import { actingRole, isEvil, isImpaired, isPoisoned, livingNeighbors, players, seatById, seatName } from './seating';
import type { Answer, Game, PairRole, RoleId, Seat, Token } from './types';

/**
 * What the app tells somebody who runs a game for the first time: what to do right now, why an answer is what it is, and
 * what the signs on the table mean. They have played before, so they know the game, but not this side of it.
 */

const and = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const everyone = (game: Game, ids: readonly string[]): string => and(ids.map((id) => seatName(game, id)));

// What to do ------------------------------------------------------------------------------------

/** Wake somebody, then tell them something if they have made a choice first, and in the end wait for them to sleep. */
export type Phase = 'wake' | 'tell' | 'sleep';

const WAKE: Partial<Record<RoleId, string>> = {
  poisoner: 'They point at a player to poison.',
  monk: 'They point at a player to protect, but not at themselves.',
  imp: 'They point at a player to kill.',
  butler: 'They point at a master, but not at themselves.',
  fortuneteller: 'They point at two players.',
  spy: 'They may look at the Grimoire for as long as they like.',
};

/** The one thing to do in the room now. It stands right above the main button. */
export function cueFor(game: Game, step: Step, phase: Phase): string | null {
  const who = everyone(game, step.seats);
  if (step.type === 'dusk' || step.type === 'dawn') return null;
  if (phase === 'sleep') return step.seats.length > 1 ? `Wait until ${who} have closed their eyes.` : `Wait until ${who} has closed their eyes.`;
  if (phase === 'tell') return step.role === 'ravenkeeper' ? `Now show ${who} which character that is.` : `Now show ${who} the answer.`;
  switch (step.type) {
    case 'character': {
      // Shutting the card on this phone moves on to the next player at once, so this is where the last one is waited for.
      const steps = nightSteps(game).filter((s) => s.type === 'character');
      const before = steps[steps.findIndex((s) => s.key === step.key) - 1];
      return before && game.night.done.includes(before.key)
        ? `Wait until ${everyone(game, before.seats)} has closed their eyes. Then wake ${who} and show them who they are.`
        : `Wake ${who} and show them who they are.`;
    }
    case 'minions':
      return step.seats.length > 1 ? `Wake ${who} together. Show them the Demon, and then each other.` : `Wake ${who}. Show them who the Demon is.`;
    case 'demon': {
      const minions = players(game).filter((s) => s.role !== null && teamOf(s.role) === 'minion');
      return `Wake ${who}. Show them ${everyone(game, minions.map((s) => s.id))}, then these three.`;
    }
    case 'become':
      return `Wake ${who} and show them that they are the Imp now.`;
    case 'role':
      if (step.role === 'ravenkeeper') return `${who} died tonight. Wake them. They point at a player.`;
      return step.role && WAKE[step.role] ? `Wake ${who}. ${WAKE[step.role]}` : `Wake ${who} and show them this.`;
  }
}

/** What a choice does, as far as nobody would see it otherwise. */
export function effectOf(game: Game, step: Step, answer: Answer): string | null {
  const target = seatById(game, answer.targets[0]);
  if (!target) return null;
  const who = everyone(game, step.seats);
  const name = seatName(game, target.id);
  const weak = weakness(game, step);
  switch (step.role) {
    case 'poisoner':
      return weak ? `${weak}, so nothing happens to ${name}.` : `${name} is poisoned until tomorrow night. Their ability does not work, and what they learn may be false.`;
    case 'monk':
      return weak ? `${weak}, so ${name} is not protected.` : `The Demon cannot kill ${name} tonight.`;
    case 'butler':
      return weak ? `${weak}, so they may vote as they like tomorrow.` : `Tomorrow, ${who} may only vote when ${name} does.`;
    default:
      return null;
  }
}

/** What it means to go on without waking anybody. Reads the same before and after, for the history. */
export function skipNote(game: Game, step: Step): string {
  const who = everyone(game, step.seats);
  const learns = `${who} ${step.seats.length > 1 ? 'do' : 'does'} not learn`;
  switch (step.type) {
    case 'character':
      return `${learns} who they are.`;
    case 'minions':
      return `${learns} who the Demon is.`;
    case 'demon':
      return `${learns} who the Minions are, or what is safe to claim.`;
    case 'become':
      return `${learns} that they are the Imp now.`;
    default:
      switch (step.role) {
        case 'poisoner':
          return 'Nobody is poisoned tonight.';
        case 'monk':
          return 'Nobody is protected tonight.';
        case 'imp':
          return 'The Demon kills nobody tonight.';
        case 'butler':
          return `${who} has no master tomorrow.`;
        case 'spy':
          return `${who} does not see the Grimoire tonight.`;
        default:
          return `${who} learns nothing tonight.`;
      }
  }
}

/** What happened in a turn that is over, as it was then. The truth may have changed since. */
export function recap(game: Game, step: Step, answer: Answer | undefined): string {
  if (step.type === 'character') return `${everyone(game, step.seats)} has seen their character.`;
  if (step.type !== 'role' || !answer) return '';
  const chosen = answer.targets.map((id) => seatName(game, id));
  const role = answer.role ? roleName(answer.role) : null;
  switch (step.role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
      return answer.none ? 'They were shown that there are no Outsiders.' : `They were shown the ${role}: ${chosen.join(' or ')}.`;
    case 'chef':
    case 'empath':
      return `They were shown ${answer.number}.`;
    case 'fortuneteller':
      return `${and(chosen)}: ${answer.yes ? 'yes' : 'no'}.`;
    case 'undertaker':
      return `They were shown the ${role}.`;
    case 'ravenkeeper':
      return `${and(chosen)}: they were shown the ${role}.`;
    case 'spy':
      return 'They have seen the Grimoire.';
    default:
      return chosen.length > 0 ? `They chose ${and(chosen)}.` : '';
  }
}

// Why -------------------------------------------------------------------------------------------

export interface Reason {
  /** What the player is shown is right. That includes whatever a Recluse or a Spy passes for. */
  right: boolean;
  text: string;
}

const weakness = (game: Game, step: Step): string | null => {
  const seat = seatById(game, step.seats[0]);
  if (!seat) return null;
  return seat.role === 'drunk' ? `${seatName(game, seat.id)} is the Drunk` : isPoisoned(seat) ? `${seatName(game, seat.id)} is poisoned` : null;
};

/** Why the player is shown this, and what is true if it is not. Null while there is nothing to show yet. */
export function explain(game: Game, step: Step, answer: Answer): Reason | null {
  const found = compare(game, step, answer);
  if (!found) return null;
  const weak = weakness(game, step);
  if (found.right) return { right: true, text: `True${weak ? `, even though ${weak}` : ''}. ${found.text}` };
  return { right: false, text: `False ${weak ? `on purpose, because ${weak}` : 'because you chose so'}. ${found.text}` };
}

/** The same about something that has only been planned for the first night. */
export function explainHint(game: Game, which: PairRole): Reason | null {
  const seat = hintSeat(game, which);
  const hint = game.hints?.[which];
  if (!seat || !hint) return null;
  const step: Step = { key: `${which}:${seat.id}`, type: 'role', role: which, seats: [seat.id], impaired: isImpaired(seat) };
  return explain(game, step, { ...blankAnswer(), ...answerFrom(which, hint) });
}

/** The answer next to the truth. */
function compare(game: Game, step: Step, answer: Answer): Reason | null {
  const name = (seat: Seat) => seatName(game, seat.id);
  const held = (seat: Seat) => (seat.role ? roleName(seat.role) : 'nobody yet');
  const isWho = (seat: Seat) => `${name(seat)} is the ${held(seat)}`;
  /** The Recluse or the Spy, if this answer is only right because of what they pass for. */
  const passing = (): string =>
    relevantRegisters(game, step, answer)
      .filter((which) => answer.registers[which])
      .map((which) => players(game).find((s) => s.role === which)!)
      .map((seat) => ` ${name(seat)} is the ${held(seat)}, and passes for ${seat.role === 'spy' ? 'good' : 'evil'} here.`)
      .join('');

  switch (step.role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator': {
      if (answer.none) {
        const real = players(game).filter((s) => s.role !== null && teamOf(s.role) === pairTeamOf(step));
        return real.length === 0 ? { right: true, text: 'There are no Outsiders in this game.' } : { right: false, text: `Really, ${and(real.map(isWho))}.` };
      }
      const shown = answer.targets.map((id) => seatById(game, id)).filter((s): s is Seat => s !== undefined);
      if (!answer.role || shown.length < 2) return null;
      const real = shown.find((s) => s.role === answer.role);
      // Without this, a true reading that names a character nobody holds looks like a mistake.
      const stand = answer.truthful ? shown.find((s) => s.role === (step.role === 'investigator' ? 'recluse' : 'spy') && !isPoisoned(s)) : undefined;
      const match = real ?? stand;
      if (!match) return { right: false, text: `Really, ${and(shown.map(isWho))}.` };
      const other = shown.find((s) => s.id !== match.id)!;
      return {
        right: true,
        text: `${isWho(match)}${real ? '' : `, and passes for the ${roleName(answer.role)} here`}. ${name(other)}, the ${held(other)}, is only there to confuse.`,
      };
    }
    case 'chef': {
      const pairs = chefPairs(game, answer.registers);
      if (answer.number !== pairs.length) return { right: false, text: `The true number is ${pairs.length}.` };
      const text = pairs.length === 0 ? 'No two evil players sit next to each other.' : `Evil neighbors: ${pairs.map((pair) => and(pair.map(name))).join(', ')}.`;
      return { right: true, text: text + passing() };
    }
    case 'empath': {
      const truth = empathCount(game, step.seats[0]!, answer.registers);
      if (answer.number !== truth) return { right: false, text: `The true number is ${truth}.` };
      const around = livingNeighbors(game, step.seats[0]!);
      const sides = and(around.map((s) => `${name(s)}, who is ${isEvil(s) ? 'evil' : 'good'}`)).replace(/ and /, ', and ');
      return { right: true, text: `Their living ${around.length === 1 ? 'neighbor is' : 'neighbors are'} ${sides}.${passing()}` };
    }
    case 'fortuneteller': {
      if (answer.targets.length < 2 || answer.yes === null) return null;
      const yes = demonAmong(game, answer.targets, answer.registers);
      const chosen = answer.targets.map((id) => seatById(game, id)!);
      const demon = chosen.find((s) => s.role === 'imp');
      const herring = chosen.find((s) => s.tokens.some((t) => t.kind === 'herring'));
      const recluse = chosen.find((s) => s.role === 'recluse');
      const why = !yes
        ? 'Neither of them is the Demon.'
        : demon
          ? `${name(demon)} is the Demon.`
          : herring
            ? `${name(herring)} is the red herring, who always looks like the Demon to them.`
            : `${recluse ? name(recluse) : 'One of them'} is the Recluse, and passes for the Demon here.`;
      return answer.yes === yes ? { right: true, text: why } : { right: false, text: `The true answer is ${yes ? 'yes' : 'no'}. ${why}` };
    }
    case 'undertaker':
    case 'ravenkeeper': {
      const seat = seatById(game, answer.targets[0]);
      if (!seat?.role || !answer.role) return null;
      const verb = step.role === 'undertaker' ? 'was' : 'is';
      if (answer.role === seat.role) return { right: true, text: `${name(seat)} ${verb} the ${held(seat)}.` };
      const passes = answer.truthful && (seat.role === 'recluse' || seat.role === 'spy') && answer.registers[seat.role] && !isPoisoned(seat);
      return passes
        ? { right: true, text: `${name(seat)} ${verb} the ${held(seat)}, and passes for the ${roleName(answer.role)} here.` }
        : { right: false, text: `Really, ${name(seat)} ${verb} the ${held(seat)}.` };
    }
    default:
      return null;
  }
}

// The night ahead -------------------------------------------------------------------------------

export interface Turn {
  key: string;
  /** Null for everything that is not one character's turn. */
  role: RoleId | null;
  title: string;
  who: string;
  state: 'done' | 'skipped' | 'now' | 'later' | 'asleep';
  note?: string;
}

export const wasSkipped = (game: Game, key: string): boolean => game.night.skipped !== undefined && key in game.night.skipped;

/** Who wakes tonight, in order, and who might have been expected to but does not. */
export function tonight(game: Game, now: string): Turn[] {
  const steps = nightSteps(game);
  const state = (key: string): Turn['state'] => (wasSkipped(game, key) ? 'skipped' : key === now ? 'now' : game.night.done.includes(key) ? 'done' : 'later');
  const turns: Turn[] = [];

  const characters = steps.filter((s) => s.type === 'character');
  if (characters.length > 0) {
    const left = characters.filter((s) => !game.night.done.includes(s.key));
    turns.push({
      key: 'characters',
      role: null,
      title: 'Everyone',
      who: characters.length === 1 ? everyone(game, characters[0]!.seats) : `${characters.length} players, one by one`,
      state: characters.some((s) => s.key === now) ? 'now' : left.length === 0 ? 'done' : 'later',
      note: 'To see who they are',
    });
  }
  for (const step of steps) {
    const { key, type, role } = step;
    if (type === 'dusk' || type === 'dawn' || type === 'character') continue;
    const title = type === 'minions' ? 'Minions' : type === 'demon' ? 'Demon' : type === 'become' ? 'New Demon' : roleName(role!);
    turns.push({ key, role: type === 'minions' ? null : type === 'demon' ? 'imp' : role, title, who: everyone(game, step.seats), state: state(key) });
  }

  if (game.cycle > 1) {
    const expected: Array<[RoleId, string]> = [
      ['ravenkeeper', 'Only if they die tonight'],
      ['undertaker', executedToday(game) ? '' : 'Sleeps, because nobody was executed'],
    ];
    for (const [role, note] of expected) {
      const seat = players(game).find((s) => s.alive && actingRole(s) === role);
      if (!seat || !note || turns.some((t) => t.role === role)) continue;
      // Where they would come if they did wake up.
      const rank = OTHER_NIGHT_ORDER.indexOf(role);
      const at = turns.findIndex((t) => t.role !== null && OTHER_NIGHT_ORDER.indexOf(t.role) > rank);
      turns.splice(at < 0 ? turns.length : at, 0, { key: role, role, title: roleName(role), who: seatName(game, seat.id), state: 'asleep', note });
    }
  }
  return turns;
}

// Signs -----------------------------------------------------------------------------------------

type Sign = Pick<Token, 'kind' | 'source' | 'void' | 'label'>;

export function meaningOf(token: Sign): string {
  const source = token.source ? roleName(token.source) : 'storyteller';
  const text: Record<Token['kind'], string> = {
    poisoned: 'Their ability does not work until the next night.',
    protected: 'The Demon cannot kill them tonight.',
    herring: 'Always looks like the Demon to the Fortune Teller.',
    master: 'The Butler may only vote when they do.',
    townsfolk: `Has the character the ${source} was shown.`,
    outsider: `Has the character the ${source} was shown.`,
    minion: `Has the character the ${source} was shown.`,
    wrong: `Was shown to the ${source} as well, only to confuse.`,
    executed: 'Was executed today.',
    spent: 'Has used up their ability.',
    newdemon: 'Has become the Demon.',
    custom: 'A note of your own.',
  };
  return `${text[token.kind]}${token.void ? ' No effect, because it came from somebody drunk or poisoned.' : ''}`;
}

/** Every sign on the table once, with everybody who has it. */
export function signsOn(game: Game): Array<{ token: Token; who: string }> {
  const found = new Map<string, { token: Token; ids: string[] }>();
  for (const seat of players(game))
    for (const token of seat.tokens) {
      const key = [token.kind, token.source, token.void ?? false, token.label ?? ''].join();
      const same = found.get(key);
      if (same) same.ids.push(seat.id);
      else found.set(key, { token, ids: [seat.id] });
    }
  return [...found.values()].map(({ token, ids }) => ({ token, who: everyone(game, ids) }));
}

// Characters ------------------------------------------------------------------------------------

/** What the storyteller does about each character. The players' guide says what the character does. */
export const RUN: Record<RoleId, string[]> = {
  washerwoman: ['Show them a Townsfolk and two players. One of the two is that Townsfolk, the other is only there to confuse.', 'The app has picked all three. Change them here, or before the first night in “Your choices”.'],
  librarian: ['Show them an Outsider and two players, one of whom is that Outsider.', 'If there are no Outsiders in the game, show them that instead.'],
  investigator: ['Show them a Minion and two players, one of whom is that Minion.', 'The Recluse may pass for a Minion here. The app tells you when it has used that.'],
  chef: ['Show them how many pairs of evil players sit side by side. Three in a row are two pairs.'],
  empath: ['Show them how many of their two living neighbors are evil. When a neighbor dies, the next living player on that side counts.'],
  fortuneteller: ['They point at two players. You answer yes if one of them is the Demon.', 'One good player always looks like the Demon to them. That is the red herring, and it stays the same all game.'],
  undertaker: ['Show them the character of whoever was executed today. If nobody was, they sleep.'],
  monk: ['They point at somebody else, whom the Demon cannot kill tonight.'],
  ravenkeeper: ['If they die at night, wake them. They point at any player, and you show them who that is.'],
  virgin: ['The first time somebody nominates them, a Townsfolk who does it is executed at once. The box you hold at every nomination tells you.', 'It only ever works the first time, even if nothing comes of it.'],
  slayer: ['Once, by day, they say out loud whom they shoot. If that is the Demon, the Demon dies. Tap “Slayer’s shot”.', 'Anybody may claim to be the Slayer. Then nothing happens, and you do not say why.'],
  soldier: ['If the Demon attacks them, nobody dies. The app takes care of it.'],
  mayor: ['If the Demon attacks them, you may let somebody else die instead. The app suggests who.', 'With three players alive and nobody executed that day, good wins.'],
  butler: ['They point at a master. The next day they may only vote when their master does.', 'At every count, a box tells you if they did not stick to that. If only their master votes, you may count one more with “+1”.'],
  drunk: ['They believe they are a Townsfolk, and you act as if they were. Wake them like the real one.', 'Nothing they do works, and what they learn may be false. The app picks something for you. Never tell them.'],
  recluse: ['They are good, but may pass for evil whenever somebody’s ability looks at them, even for a Minion or the Demon.', 'It is up to you, each time. A switch appears when it matters.'],
  saint: ['If they are executed, evil wins at once.'],
  poisoner: ['They point at somebody whose ability does not work tonight and tomorrow.', 'What that player learns may be false. The app picks something for you.'],
  spy: ['They may look at the Grimoire, with everybody’s character in it.', 'They are evil, but may pass for good whenever somebody’s ability looks at them, even for a Townsfolk or an Outsider. It is up to you, each time.'],
  scarletwoman: ['If the Demon dies while five or more players are alive, they become the Demon. The app notices, and tells you when to wake them.'],
  baron: ['With them there are two more Outsiders in the game. That has been taken care of when the characters were picked.'],
  imp: ['They point at a player, who dies. Nobody hears of it before morning.', 'If they point at themselves, they die and a Minion becomes the Imp.'],
};

/** What to say about the two turns on the first night that belong to no single character. */
export const MEETING: Record<'minions' | 'demon', string[]> = {
  minions: ['On the first night, the Minions learn who the Demon is, and who the other Minions are.'],
  demon: ['On the first night, the Demon learns who the Minions are.', 'They also see three good characters that nobody has, so they can safely claim one of them. The app picks them, unless you have.'],
};

/** Whether the player makes a choice before anything else happens. */
export const choosesFirst = (step: Step): boolean => choiceOf(step) !== null;
