import { actOf, and, isGift, isGiven, namesOf, turnOf, weakness, type Reason, type Step } from './acts';
import { grandmother } from './plans';
import { answerFrom, hintSeat } from './hints';
import { blankAnswer, choiceOf, isNaming, nightSteps, stepName } from './night';
import { teaLadyGuards } from './effects';
import { OTHER_NIGHT_ORDER } from './order';
import { isDemon, isMinion, roleName } from './roles';
import { chosenBy, giftOf, holds, isDupe, isImpaired, players, seatById, seatName, sideOf } from './seating';
import { evilLearns } from './setup';
import type { Answer, Game, PairRole, RoleId, Seat, Token } from './types';

export type { Reason } from './acts';

/**
 * What the app tells somebody who runs a game for the first time: what to do right now, why an answer is what it is, and
 * what the signs on the table mean. They have played before, so they know the game, but not this side of it. What there is
 * to say about a single character's turn stands with that turn, in `acts`.
 */

// What to do ------------------------------------------------------------------------------------

/** Wake somebody, then tell them something if they have made a choice first, and in the end wait for them to sleep. */
export type Phase = 'wake' | 'tell' | 'sleep';

/** The one thing to do in the room now. It stands right above the main button. `tapping` is for a character that is chosen on the phone. */
export function cueFor(game: Game, step: Step, phase: Phase, tapping = false): string | null {
  const who = namesOf(game, step.seats);
  if (step.type === 'dusk' || step.type === 'dawn') return null;
  if (step.quiet) return 'Nobody is woken for this. Let everybody sleep.';
  if (phase === 'sleep') return step.seats.length > 1 ? `Wait until ${who} have closed their eyes.` : `Wait until ${who} has closed their eyes.`;
  const act = step.type === 'role' ? actOf(step.role) : undefined;
  if (phase === 'tell') return act?.tell?.(who) ?? `Now show ${who} the answer.`;
  switch (step.type) {
    case 'character': {
      // Shutting the card on this phone moves on to the next player at once, so this is where the last one is waited for.
      const steps = nightSteps(game).filter((s) => s.type === 'character');
      const before = steps[steps.findIndex((s) => s.key === step.key) - 1];
      return before && game.night.done.includes(before.key)
        ? `Wait until ${namesOf(game, before.seats)} has closed their eyes. Then wake ${who} and show them who they are.`
        : `Wake ${who} and show them who they are.`;
    }
    case 'minions':
      return step.seats.length > 1 ? `Wake ${who} together. Show them the Demon, and then each other.` : `Wake ${who}. Show them who the Demon is.`;
    case 'demon': {
      const minions = players(game).filter((s) => isMinion(s.role) && s.role !== 'marionette');
      const there = (role: RoleId) => players(game).some((s) => s.role === role);
      const extras = [...(there('marionette') ? ['who the Marionette is'] : []), ...(there('lunatic') ? ['who the Lunatic is'] : [])];
      if (!evilLearns(game)) return `Wake ${who} and show them ${extras.join(', and then ')}.`;
      // In the order of the cards.
      const parts = [...(minions.length > 0 ? [namesOf(game, minions.map((s) => s.id))] : []), ...(there('marionette') ? ['who the Marionette is'] : []), 'these three', ...(there('lunatic') ? ['who the Lunatic is'] : [])];
      return `Wake ${who}. Show them ${parts.map((part, i) => (i === 0 ? part : i === parts.length - 1 && i > 1 ? `, and then ${part}` : `, then ${part}`)).join('')}.`;
    }
    case 'gift':
      return `Wake ${who} together. Show them what else the Demon can do.`;
    case 'fooled':
      return `Wake ${who} as if they were the Demon. Show them these Minions, then these three.`;
    case 'become': {
      const self = seatById(game, step.seats[0]);
      const more = [...(players(game).some((s) => s.role === 'marionette' && s.id !== self?.id) ? ['who the Marionette is'] : []), ...(self && giftOf(game, self) ? ['what else they can do'] : [])];
      return `Wake ${who} and show them that they are the ${roleName(step.role ?? 'imp')} now${more.length > 0 ? `. Then show them ${and(more)}` : ''}.`;
    }
    case 'turned':
      return `Wake ${who} and show them that they are ${sideOf(seatById(game, step.seats[0])!)} now.`;
    case 'stopped':
      return `Wake ${who} and show them who has found them. They do nothing tonight.`;
    case 'report':
      return `Wake ${who} and show them whom the Lunatic has chosen.`;
    case 'role': {
      if (tapping && act?.tap) {
        // They have pointed at a player, and only the character is missing.
        const pointed = isNaming(game, step) && choiceOf(game, step)!.count > 0;
        return pointed ? `Now show ${who} this phone. They tap the character they think it is.` : `Wake ${who}. ${act.tap}`;
      }
      const ask = typeof act?.ask === 'function' ? act.ask(game, step) : act?.ask;
      return ask ? `${act?.wake?.(who) ?? `Wake ${who}.`} ${ask}` : `Wake ${who} and show them this.`;
    }
  }
}

/** What a choice does, as far as nobody would see it otherwise. */
export function effectOf(game: Game, step: Step, answer: Answer): string | null {
  const turn = step.type === 'role' && answer.targets[0] ? turnOf(game, step, answer) : null;
  return (turn && actOf(step.role)?.effect?.(turn, weakness(game, step))) ?? null;
}

/** What it means to go on without waking anybody. Reads the same before and after, for the history. */
export function skipNote(game: Game, step: Step): string {
  const who = namesOf(game, step.seats);
  const learns = `${who} ${step.seats.length > 1 ? 'do' : 'does'} not learn`;
  switch (step.type) {
    case 'character':
      return `${learns} who they are.`;
    case 'minions':
      return `${learns} who the Demon is.`;
    case 'demon':
      return evilLearns(game)
        ? `${learns} who the Minions are, or what is safe to claim.`
        : `${learns} who ${and(players(game).flatMap((s) => (s.role === 'lunatic' || s.role === 'marionette' ? [`the ${roleName(s.role)}`] : [])))} ${players(game).filter((s) => s.role === 'lunatic' || s.role === 'marionette').length > 1 ? 'are' : 'is'}.`;
    case 'gift':
      return `They do not learn what else the Demon can do. The Demon has the ability all the same.`;
    case 'fooled':
      return `${who} is not told who their Minions would be. They may guess that they are not the Demon.`;
    case 'become':
      return `${learns} that they are the ${roleName(step.role ?? 'imp')} now.`;
    case 'turned':
      return `${learns} that they have changed sides.`;
    case 'stopped':
      return `${learns} who the Exorcist is. They still do nothing tonight.`;
    case 'report':
      return `${learns} whom the Lunatic has chosen.`;
    default:
      return actOf(step.role)?.skipped(who) ?? `${who} learns nothing tonight.`;
  }
}

/** What happened in a turn that is over, as it was then. The truth may have changed since. */
export function recap(game: Game, step: Step, answer: Answer | undefined): string {
  if (step.type === 'character') return `${namesOf(game, step.seats)} has seen their character.`;
  const turn = step.type === 'role' && answer ? turnOf(game, step, answer) : null;
  if (!turn) return '';
  const chosen = namesOf(game, turn.answer.targets);
  return actOf(step.role)?.recap?.(turn, chosen) ?? (chosen ? `They chose ${chosen}.` : '');
}

// Why -------------------------------------------------------------------------------------------

/** Why the player is shown this, and what is true if it is not. Null while there is nothing to show yet. */
export function explain(game: Game, step: Step, answer: Answer): Reason | null {
  const turn = turnOf(game, step, answer);
  const found = turn && actOf(step.role)?.why?.(turn);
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
  const step: Step = { key: `${which}:${seat.id}`, type: 'role', role: which, seats: [seat.id], impaired: isImpaired(game, seat) };
  return explain(game, step, { ...blankAnswer(), ...answerFrom(which, hint) });
}

export function explainGrandchild(game: Game): Reason | null {
  const seat = grandmother(game);
  const plan = game.grandchild;
  if (!seat || !plan) return null;
  const step: Step = { key: `grandmother:${seat.id}`, type: 'role', role: 'grandmother', seats: [seat.id], impaired: isImpaired(game, seat) };
  return explain(game, step, { ...blankAnswer(), targets: [plan.seat], role: plan.role });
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

const NOTES: Partial<Record<Step['type'], string>> = {
  fooled: 'Is told what a Demon is told',
  stopped: 'Found by the Exorcist, so they do nothing',
  report: 'Whom the Lunatic has chosen',
  turned: 'Has changed sides',
  gift: 'To see what else the Demon can do',
};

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
      who: characters.length === 1 ? namesOf(game, characters[0]!.seats) : `${characters.length} players, one by one`,
      state: characters.some((s) => s.key === now) ? 'now' : left.length === 0 ? 'done' : 'later',
      note: 'To see who they are',
    });
  }
  for (const step of steps) {
    const { key, type } = step;
    if (type === 'dusk' || type === 'dawn' || type === 'character') continue;
    const role = type === 'minions' ? null : type === 'demon' ? (seatById(game, step.seats[0])?.role ?? null) : step.role;
    const self = seatById(game, step.seats[0]);
    const note = step.quiet ? 'Nobody is woken for this' : self && isGift(step, self) ? 'The Demon, thanks to the Boffin' : self && isGiven(step, self) ? 'The Philosopher, who has chosen this' : NOTES[type];
    turns.push({ key, role, title: stepName(step), who: namesOf(game, step.seats), state: state(key), ...(note ? { note } : {}) });
  }

  if (game.cycle > 1)
    for (const [seat, role] of players(game).flatMap((s) => [[s, isDupe(s) ? s.believes : s.role] as const, [s, chosenBy(s)] as const])) {
      const note = seat.alive && role ? actOf(role)?.asleep?.(game, seat) : null;
      if (!role || !note || turns.some((t) => t.key === `${role}:${seat.id}` || t.key === `stopped:${seat.id}`)) continue;
      // Where they would come if they did wake up.
      const rank = OTHER_NIGHT_ORDER.indexOf(role);
      const at = turns.findIndex((t) => t.role !== null && OTHER_NIGHT_ORDER.indexOf(t.role) > rank);
      turns.splice(at < 0 ? turns.length : at, 0, { key: `asleep:${role}:${seat.id}`, role, title: roleName(role), who: seatName(game, seat.id), state: 'asleep', note });
    }
  return turns;
}

// Signs -----------------------------------------------------------------------------------------

type Sign = Pick<Token, 'kind' | 'source' | 'void' | 'label'>;

/** `works` is false while a sign has no effect for the moment, because whoever it comes from is drunk or poisoned. */
export function meaningOf(token: Sign, works = true): string {
  const source = token.source ? roleName(token.source) : 'storyteller';
  const text: Record<Token['kind'], string> = {
    poisoned: token.source === 'pukka' ? 'Their ability does not work, and they die the night after.' : 'Their ability does not work until the next night.',
    drunk: `Their ability does not work. That comes from the ${source}.`,
    protected: 'The Demon cannot kill them tonight.',
    safe: token.source === 'tealady' ? 'Both living neighbors of the Tea Lady are good, so neither can die.' : 'Nothing can kill them tonight.',
    pardoned: 'If they are executed today, they survive.',
    herring: 'Always looks like the Demon to the Fortune Teller.',
    master: 'The Butler may only vote when they do.',
    townsfolk: `Has the character the ${source} was shown.`,
    outsider: `Has the character the ${source} was shown.`,
    minion: `Has the character the ${source} was shown.`,
    wrong: `Was shown to the ${source} as well, only to confuse.`,
    grandchild: 'If the Demon kills them, the Grandmother dies as well.',
    exorcised: 'The Exorcist has chosen them. The Demon would do nothing tonight.',
    gossiped: 'Has said something true today, so somebody dies tonight.',
    cursed: 'Was chosen by the Moonchild, and dies tonight.',
    undead: 'Has died once, but lives. Everybody takes them for dead.',
    gained: `Has chosen this as the Philosopher, and can do what the ${source} does.`,
    friend: 'The Ogre has chosen them, and has been on the side they were on ever since.',
    gift: `The Demon can also do what the ${source} does, as long as the Boffin is alive, sober and healthy.`,
    executed: 'Was executed today.',
    spent: 'Has used up their ability.',
    newdemon: 'Has become the Demon.',
    custom: 'A note of your own.',
  };
  const idle = token.kind === 'gift' && token.void ? ' Not right now, because the Boffin is drunk or poisoned.' : token.kind === 'gained' && (token.void || !works) ? ` No effect, because they ${token.void ? 'were drunk or poisoned when they chose it' : 'are drunk or poisoned right now'}. Do not let them notice.` : token.void ? ' No effect, because it came from somebody drunk or poisoned.' : works ? '' : ' No effect right now, because whoever it comes from is drunk or poisoned.';
  return `${text[token.kind]}${idle}`;
}

/** Everything there is to see at this seat, including what only follows from who sits where. */
export const signsAt = (game: Game, seat: Seat): Token[] => {
  const more: Token[] = [];
  if (teaLadyGuards(game).includes(seat.id)) more.push({ id: `tealady/${seat.id}`, kind: 'safe', source: 'tealady', label: 'Cannot die' });
  if (game.gift && seat.alive && isDemon(seat.role) && players(game).some((s) => s.role === 'boffin' && s.alive))
    more.push({ id: `gift/${seat.id}`, kind: 'gift', source: game.gift, label: `Also the ${roleName(game.gift)}`, ...(giftOf(game, seat) ? {} : { void: true }) });
  return more.length > 0 ? [...seat.tokens, ...more] : seat.tokens;
};

/** Every sign on the table once, with everybody who has it. */
export function signsOn(game: Game): Array<{ token: Token; who: string; works: boolean }> {
  const found = new Map<string, { token: Token; ids: string[] }>();
  for (const seat of players(game))
    for (const token of signsAt(game, seat)) {
      const key = [token.kind, token.source, token.void ?? false, token.label ?? '', holds(game, token)].join();
      const same = found.get(key);
      if (same) same.ids.push(seat.id);
      else found.set(key, { token, ids: [seat.id] });
    }
  return [...found.values()].map(({ token, ids }) => ({ token, who: namesOf(game, ids), works: holds(game, token) }));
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
  butler: ['They point at a master. The next day they may only vote when their master does.', 'Every count has a box that reminds you. If only their master votes, you may count one more with “+1”.'],
  drunk: ['They believe they are a Townsfolk, and you act as if they were. Wake them like the real one.', 'Nothing they do works, and what they learn may be false. The app picks something for you. Never tell them.'],
  recluse: ['They are good, but may pass for evil whenever somebody’s ability looks at them, even for a Minion or the Demon.', 'It is up to you, each time. A switch appears when it matters.'],
  saint: ['If they are executed, evil wins at once.'],
  poisoner: ['They point at somebody whose ability does not work tonight and tomorrow.', 'What that player learns may be false. The app picks something for you.'],
  spy: ['They may look at the Grimoire, with everybody’s character in it.', 'They are evil, but may pass for good whenever somebody’s ability looks at them, even for a Townsfolk or an Outsider. It is up to you, each time.'],
  scarletwoman: ['If the Demon dies while five or more players are alive, they become the Demon. The app notices, and tells you when to wake them.'],
  baron: ['With them there are two more Outsiders in the game. That has been taken care of when the characters were picked.'],
  imp: ['They point at a player, who dies. Nobody hears of it before morning.', 'If they point at themselves, they die and a Minion becomes the Imp.'],

  grandmother: ['Show them a good player and that player’s character: their grandchild. You can choose who it is in “Your choices”.', 'If the Demon kills the grandchild, the Grandmother dies as well. The app takes care of it.'],
  sailor: ['They point at a living player. One of the two is drunk until the next evening. You decide which, and the app suggests one.', 'While they are sober they cannot die, not even by execution. The app tells you.'],
  chambermaid: ['They point at two players. Show them how many of the two are woken tonight for their own ability. The app counts.'],
  exorcist: ['They point at a player, never the same one two nights in a row.', 'If it is the Demon, you wake the Demon and show them the Exorcist. The Demon does nothing that night.'],
  innkeeper: ['They point at two players, who cannot die tonight.', 'One of the two is drunk until the next evening. You decide which, and the app suggests one.'],
  gambler: ['They point at a player, and then choose a character. If that is wrong, the Gambler dies. Do not tell them either way.'],
  gossip: ['By day they say something out loud. Tap “Gossip”, and note whether it is true.', 'If it is, somebody dies at night. You decide who, and nobody is woken for it.'],
  courtier: ['Once, they choose a character. Whoever has it is drunk for three nights and three days. On all other nights they wait.', 'Never tell them whether anybody has it.'],
  professor: ['Once, from the second night on, they point at a dead player. Until then they shake their head.', 'A Townsfolk comes back to life, and you tell the town in the morning. Anybody else stays dead.'],
  minstrel: ['When a Minion dies by execution, everybody else is drunk until the next evening. The app takes care of it.'],
  tealady: ['While both of their living neighbors are good, those two cannot die, by day or by night. The app takes care of it.'],
  pacifist: ['When a good player is executed, you may let them live. The box you hold before an execution tells you.', 'Then say that the player was executed and lives, but not why.'],
  fool: ['The first time something would kill them, they survive. The app takes care of it.', 'If it happens at night, tell nobody.'],
  goon: ['Whoever chooses them first in a night is drunk until the next evening, and the Goon joins that player’s side.', 'If that changes their side, the app tells you to wake them.'],
  lunatic: ['They think they are the Demon, and you act as if they were. What they choose has no effect.', 'The real Demon learns on the first night who they are, and later whom they choose.'],
  tinker: ['They can die at any moment, and that is up to you. The app asks every night. By day, tap their seat.'],
  moonchild: ['When they hear that they are dead, they choose a living player out loud. Tap “Moonchild” and note who.', 'If that player is good, they die that night. Nobody is woken for it.'],
  godfather: ['On the first night, show them which Outsiders are in the game. There is one more or one fewer than usual.', 'If an Outsider died by day, they point at a player that night, who dies.'],
  devilsadvocate: ['They point at a living player, never the same one two nights in a row. If that player is executed the next day, they survive.'],
  assassin: ['Once, from the second night on, they point at a player, who dies whatever protects them. Until then they shake their head.'],
  mastermind: ['If the Demon dies by execution, there is one more day. Do not say that the Demon is dead. The app tells you what to do.', 'If somebody is executed on that day, their team loses. If nobody is, good wins.'],
  zombuul: ['They are only woken if nobody died that day. Then they point at a player, who dies.', 'The first time they would die, say that they have. They are still alive, and go on killing.'],
  pukka: ['They point at a player every night, even the first. That player is poisoned, and dies the night after.'],
  shabaloth: ['They point at two players, who die.', 'Before that, you may bring back somebody they killed the night before. The app suggests it now and then.'],
  po: ['They point at a player, who dies, or shake their head. After shaking their head, they point at three the next time.'],

  ogre: ['On the first night they point at another player. From then on they are on the side of that player. Do not tell them which one it is.', 'If they choose the Recluse, it is up to you whether that makes them evil. If it does, you tell them.'],
  boffin: ['You choose a good character that nobody has, in “Your choices”. The Demon has its ability as well, as long as the Boffin is alive, sober and healthy.', 'On the first night, wake the Boffin and the Demon together, and show them that character. The app tells you when to wake the Demon for it.'],
  clockmaker: ['Show them how many steps it is from the Demon to the nearest Minion, the shorter way round. Side by side is one step. The app counts.'],
  artist: ['Once, by day, they take you aside and ask something that has yes or no for an answer. If you do not know, say so.', 'Tap “Artist”. The box you hold tells you whether you have to tell the truth.'],
  sage: ['If the Demon kills them, wake them and show them two players, one of whom is the Demon. The app picks both, and you can change them.', 'If they die in any other way, they learn nothing.'],
  dreamer: ['They point at another player. Show them a good and an evil character, one of which is who that player is.', 'The app picks the wrong one, and you can change it. Best for somebody good is a Minion from this game, and for somebody evil whoever they claim to be.'],
  oracle: ['Show them how many of the dead players are evil. Who has died tonight counts as well.'],
  savant: ['Once a day they may come to you and hear two things about the game, one true and one false. Do not say which, and do not call them over.', 'Tap “Savant”. The box you hold suggests both, and you can make up your own. Keep them interesting, but do not name the Demon.'],
  philosopher: ['Once, they choose a good character, and have its ability from then on. Until then they shake their head.', 'Whoever really is that character is drunk while the Philosopher is alive, sober and healthy. Do not tell them. The app keeps track.'],
  klutz: ['When they hear that they are dead, they choose a living player out loud. Tap “Klutz”, and the box you hold says what it does.', 'If that player is evil, the good team loses on the spot. If they are good, nothing happens.'],

  marionette: ['They believe they are a good character, and you act as if they were. Nothing they do works, and what they learn may be false. Never tell them.', 'They sit next to the Demon. On the first night the Demon is shown who they are. The other Minions are not.'],
};

/** What to say about the two turns on the first night that belong to no single character. */
export const MEETING: Record<'minions' | 'demon', string[]> = {
  minions: ['On the first night, the Minions learn who the Demon is, and who the other Minions are.'],
  demon: ['On the first night, the Demon learns who the Minions are.', 'They also see three good characters that nobody has, so they can safely claim one of them. The app picks them, unless you have.'],
};

/** Whether the player makes a choice before anything else happens. */
export const choosesFirst = (game: Game, step: Step): boolean => choiceOf(game, step) !== null;
