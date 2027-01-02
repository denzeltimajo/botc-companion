import { livedBecause, livesBecause } from './acts/demons';
import { feign, killSeat, log, placeToken, shieldOf, strike, wouldFeign } from './effects';
import { uid } from './random';
import { isDemon, isMinion, roleName, teamOf } from './roles';
import type { Tale } from './savant';
import { actingRole, aliveDemon, alivePlayers, can, chosenBy, clockwiseFrom, disguiseOf, flawOf, has, hasSpent, isAlive, isDupe, isGood, isImpaired, isThe, players, seatById, seatName, sideOf, survivors, working } from './seating';
import type { ActiveVote, CountWay, DayState, Execution, Game, Nomination, RoleId, Seat, Win } from './types';

/**
 * The Demon kills none of the players on the first night. So the story goes that they got the storyteller, and that gives the
 * town somebody to look for. Unless a player has died after all.
 */
export const storytellerDied = (cycle: number, deaths: readonly string[]): boolean => cycle === 1 && deaths.length === 0;

export const emptyDay = (): DayState => ({ morning: 'wake', nominations: [], vote: null, execution: null, goesOn: false });

/** Every raised hand, and what the storyteller added. */
export const tallyOf = ({ votes, extra = 0, hands }: { votes: readonly string[]; extra?: number; hands?: number }): number => hands ?? votes.length + extra;

export const votesNeeded = (game: Game): number => Math.ceil(alivePlayers(game).length / 2);

/** The highest qualifying tally so far today. A tie at the top means nobody is about to die. */
export function onTheBlock(game: Game): { seat: string | null; votes: number; tied: boolean } {
  let best = 0;
  let seat: string | null = null;
  let tied = false;
  for (const nomination of game.day.nominations) {
    const tally = tallyOf(nomination);
    if (nomination.outcome === 'virgin' || tally < nomination.needed || tally === 0) continue;
    if (tally > best) {
      best = tally;
      seat = nomination.target;
      tied = false;
    } else if (tally === best) {
      seat = null;
      tied = true;
    }
  }
  return { seat, votes: best, tied };
}

/** Votes the current nominee needs to be about to die: half the living, and more than today's best. */
export function votesToBlock(game: Game): number {
  const { votes } = onTheBlock(game);
  return Math.max(votesNeeded(game), votes + 1);
}

export const canVote = (game: Game, id: string): boolean => {
  const seat = seatById(game, id);
  return seat !== undefined && (isAlive(seat) || seat.ghostVote);
};

/** The hand starts with the player after the nominee and ends on the nominee. */
export function voteOrder(game: Game, target: string): string[] {
  return [...clockwiseFrom(game, target).map((s) => s.id), target].filter((id) => canVote(game, id));
}

export const hasNominated = (game: Game, id: string): boolean => game.day.nominations.some((n) => n.by === id);
export const wasNominated = (game: Game, id: string): boolean => game.day.nominations.some((n) => n.target === id);

export const newVote = (): ActiveVote => ({
  by: null,
  target: null,
  stage: 'who',
  order: [],
  cursor: -1,
  running: false,
  votes: [],
});

export function setNominee(game: Game, by: string | null, target: string): void {
  const vote = game.day.vote ?? newVote();
  game.day.vote = { ...vote, by, target, stage: 'ready', order: voteOrder(game, target), cursor: -1, votes: [], extra: 0 };
}

export function toggleVote(game: Game, id: string): void {
  const vote = game.day.vote;
  if (!vote || !vote.order.includes(id)) return;
  const voter = seatById(game, id);
  // Where hands are only counted, names are about last votes. The hand itself has been counted like any other.
  if (vote.hands !== undefined && voter && isAlive(voter)) return;
  vote.votes = vote.votes.includes(id) ? vote.votes.filter((v) => v !== id) : [...vote.votes, id];
  // The extra vote was the Butler's. Now that their own hand is up, they would count twice.
  if (vote.extra && vote.votes.includes(id) && voter && has(game, voter, 'butler')) vote.extra = 0;
}

/**
 * One vote more than there are hands, or not. Meant for a Butler who kept their hand down although their master voted. It
 * counts like any other, but nobody at the table gets to see whose it is.
 */
export function toggleExtra(game: Game): void {
  const vote = game.day.vote;
  if (vote) vote.extra = vote.extra ? 0 : 1;
}

/** One raised hand more, or one less after a mistake. There are never more than people who can vote. */
export function countHand(game: Game, step: 1 | -1): void {
  const vote = game.day.vote;
  if (vote?.hands === undefined) return;
  vote.hands = Math.max(0, Math.min(vote.order.length, vote.hands + step));
}

/** Counts the current vote, spends dead votes and files the nomination. */
export function closeVote(game: Game): Nomination | null {
  const vote = game.day.vote;
  if (!vote?.target) return null;
  const needed = votesNeeded(game);
  const { votes: best } = onTheBlock(game);
  const tally = tallyOf(vote);
  const nomination: Nomination = {
    id: uid(),
    by: vote.by,
    target: vote.target,
    votes: [...vote.votes],
    ...(vote.extra ? { extra: vote.extra } : {}),
    ...(vote.hands === undefined ? {} : { hands: vote.hands }),
    needed,
    outcome: tally < needed || tally < best || tally === 0 ? 'short' : tally === best ? 'tie' : 'block',
  };
  const last = vote.votes.flatMap((id) => seatById(game, id) ?? []).filter((seat) => !isAlive(seat));
  for (const seat of last) seat.ghostVote = false;
  game.day.nominations.push(nomination);
  game.day.vote = null;
  log(
    game,
    `${nomination.by ? `${seatName(game, nomination.by)} nominated ` : ''}${seatName(game, nomination.target)}${
      nomination.by ? '' : ' was nominated'
    }: ${tally} ${tally === 1 ? 'vote' : 'votes'}, ${needed} needed.${vote.extra ? ' You added one of them.' : ''}${
      last.length > 0 ? ` Last vote of ${last.map((seat) => seatName(game, seat.id)).join(', ')}.` : ''
    }`,
  );
  return nomination;
}

export interface Verdict {
  /** For the storyteller only. Ends with what the main button is about to do. */
  note: string;
  /** What the rule does. Null if there is nothing to it but the count. */
  act: ((game: Game) => void) | null;
}

const COUNT = 'Go on to count the votes.';

/** Rules that trigger the moment a nomination is made. For the storyteller only. */
export function nominationVerdict(game: Game, by: string | null, target: string): Verdict {
  const nominee = seatById(game, target);
  const nominator = seatById(game, by);
  const nothing: Verdict = { note: `No special rule applies. ${COUNT}`, act: null };
  if (!nominee) return nothing;
  const who = seatName(game, by);

  if (has(game, nominee, 'virgin') && nominee.alive && !hasSpent(nominee, 'virgin')) {
    const spend = (g: Game) => placeToken(g, target, 'spent', 'virgin');
    const isVirgin = isThe(game, nominee, 'virgin');
    if (!can(game, nominee, 'virgin')) return { note: `${isVirgin}, but ${flawOf(game, nominee, 'virgin')}, so nothing happens. The ability is used up. ${COUNT}`, act: spend };
    const executes = (id: string) => (g: Game) => {
      spend(g);
      virginExecution(g, id, target);
    };
    if (nominator?.role && teamOf(nominator.role) === 'townsfolk')
      return { note: `${isVirgin}${nominee.role === 'virgin' ? '' : ','} and ${who} is a Townsfolk. Go on, and ${who} is executed at once. Nobody votes, and the nominations are over for today.`, act: executes(nominator.id) };
    if (nominator?.role === 'spy' && !isImpaired(game, nominator))
      return { note: `${isVirgin}${nominee.role === 'virgin' ? '' : ','} and ${who} is the Spy, who may pass for a Townsfolk. Go on to execute ${who} at once. If you would rather let it pass, tap Count anyway.`, act: executes(nominator.id) };
    return { note: `${isVirgin}, but ${nominator ? `${who} is not a Townsfolk` : 'nobody nominated them'}, so nothing happens. The ability is used up. ${COUNT}`, act: spend };
  }
  if (nominee.alive && can(game, nominee, 'saint')) return { note: `${isThe(game, nominee, 'saint')}. If they are executed, ${sideOf(nominee) === 'good' ? 'evil' : 'good'} wins. ${COUNT}`, act: null };
  return nothing;
}

export const countWay = ({ hands, byHand }: ActiveVote): CountWay => (hands !== undefined ? 'hands' : byHand ? 'names' : 'clock');

/** From the beginning, and with the hand on its way if it goes round by itself. */
function setOff(vote: ActiveVote, way: CountWay): void {
  Object.assign(vote, { cursor: -1, running: way === 'clock', byHand: way === 'names' });
  if (way !== 'hands') delete vote.hands;
}

/** The count begins. A Virgin's ability is used up by now, whatever became of it. */
export function startCount(game: Game, way: CountWay): void {
  const vote = game.day.vote;
  if (!vote?.target) return;
  spendVirgin(game, vote.target);
  Object.assign(vote, { stage: 'sweep', votes: [], extra: 0, hands: 0 });
  setOff(vote, way);
}

/**
 * Changes over in the middle of a count. Names turn into a number, and whoever has voted so far still has. The other way round
 * nobody knows whose hands they were, so only the last votes of the dead stay.
 */
export function countBy(game: Game, way: CountWay): void {
  const vote = game.day.vote;
  if (vote?.stage !== 'sweep' || countWay(vote) === way) return;
  if (way === 'hands') Object.assign(vote, { hands: tallyOf(vote), extra: 0, votes: vote.votes.filter((id) => !isAlive(seatById(game, id)!)) });
  setOff(vote, way);
}

/**
 * Goes on with a nomination the way the rules say. One button for every nomination, because a button that only turns up
 * for a Virgin would tell everybody who can see the phone.
 */
export function goOn(game: Game, way: CountWay): void {
  const vote = game.day.vote;
  if (!vote?.target) return;
  nominationVerdict(game, vote.by, vote.target).act?.(game);
  startCount(game, way);
}

function virginExecution(game: Game, nominator: string, target: string): void {
  game.day.nominations.push({
    id: uid(),
    by: nominator,
    target,
    votes: [],
    needed: votesNeeded(game),
    outcome: 'virgin',
  });
  game.day.vote = null;
  execute(game, nominator, 'virgin');
}

function spendVirgin(game: Game, target: string): void {
  const nominee = seatById(game, target);
  if (nominee && has(game, nominee, 'virgin') && nominee.alive && !hasSpent(nominee, 'virgin')) placeToken(game, target, 'spent', 'virgin');
}

// Executions --------------------------------------------------------------------------------------

/** Characters who can make an execution end differently. With any of them on the list, there is something to check. */
export const MERCY: readonly RoleId[] = ['sailor', 'tealady', 'fool', 'pacifist', 'devilsadvocate', 'zombuul'];

export interface Fate {
  /** What the rules say, or what the app suggests if they leave it open. */
  lives: boolean;
  /** Up to the storyteller. */
  open: boolean;
  /** For the storyteller only. */
  note: string;
}

/** The same every time it is looked at, and different for every player and every day. */
const toss = (game: Game, id: string): boolean => [...`${game.id}${game.cycle}${id}`].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % 2 === 0;

/** What an execution would do to this player. */
export function fateOf(game: Game, seatId: string): Fate {
  const seat = seatById(game, seatId);
  if (!seat) return { lives: false, open: false, note: 'Nobody is executed.' };
  const name = seatName(game, seatId);
  if (seat.feigns) return { lives: false, open: false, note: `${name} is the Zombuul, who only seems dead. This time they really die.` };
  const shield = shieldOf(game, seat, 'execution');
  if (shield === 'dead') return { lives: false, open: false, note: `${name} is dead already. Nothing happens, but nobody else can be executed today.` };
  if (shield) return { lives: true, open: false, note: `${livesBecause(game, seatId, shield)} They are executed, but live. Do not say why.` };
  if (wouldFeign(game, seat, 'execution')) return { lives: false, open: false, note: `${name} is the Zombuul. They live on, but say that they have died, and everybody will take them for dead.` };
  const pacifist = working(game, 'pacifist')[0];
  if (pacifist && isGood(seat)) {
    const lives = toss(game, seatId);
    return { lives, open: true, note: `${name} is good, and ${seatName(game, pacifist.id)} is the Pacifist, so it is up to you. The app suggests that they ${lives ? 'live' : 'die'}.` };
  }
  return { lives: false, open: false, note: `Nothing protects ${name}. They die.` };
}

/**
 * Ends the day's executions. Passing null records that nobody was executed. `lives` is the storyteller's word on whether they
 * survive, and without it the rules decide.
 */
export function execute(game: Game, seatId: string | null, cause: Execution['cause'], lives?: boolean): void {
  const seat = seatById(game, seatId);
  if (!seat) {
    game.day.execution = { seat: null, cause: 'none', died: false };
    log(game, 'Nobody was executed.');
    return;
  }
  const name = seatName(game, seat.id);
  if (!seat.alive) {
    game.day.execution = { seat: seat.id, cause, died: false };
    log(game, `${name} was executed, but was already dead.`);
    return;
  }
  const shield = shieldOf(game, seat, 'execution');
  if (lives ?? fateOf(game, seat.id).lives) {
    game.day.execution = { seat: seat.id, cause, died: false, survived: true };
    log(game, `${name} was executed, but lives${shield && shield !== 'dead' ? `: ${livedBecause(shield)}` : ''}.`);
    // It has saved them, and that only works once.
    if (shield === 'fool') strike(game, seat.id, 'execution');
    return;
  }

  const saint = can(game, seat, 'saint');
  const minstrels = isMinion(seat.role) ? working(game, 'minstrel') : [];
  const mastermind = isDemon(seat.role) ? working(game, 'mastermind')[0] : undefined;
  game.day.execution = { seat: seat.id, cause, died: true };
  log(game, `${name} was executed.`);
  placeToken(game, seat.id, 'executed', 'undertaker');
  if (wouldFeign(game, seat, 'execution')) return feign(game, seat.id);
  killSeat(game, seat.id);
  if (saint)
    game.win = {
      team: sideOf(seat) === 'good' ? 'evil' : 'good',
      reason: seat.role === 'saint' ? 'The Saint was executed.' : `The ${isDemon(seat.role) ? 'Demon' : roleName(seat.role!)} had the ability of the Saint, and was executed.`,
    };
  for (const minstrel of minstrels) {
    for (const other of players(game)) if (other.id !== minstrel.id) placeToken(game, other.id, 'drunk', 'minstrel', { by: minstrel.id, until: game.cycle + 2 });
    log(game, `${seatName(game, minstrel.id)}, the Minstrel, made everybody else drunk until tomorrow evening.`);
  }
  if (mastermind && !aliveDemon(game)) {
    game.lastDay = game.cycle + 1;
    log(game, `The Demon is dead, but ${seatName(game, mastermind.id)} is the Mastermind, so there is one more day.`);
  }
}

// What players do out loud ------------------------------------------------------------------------

export interface Said {
  /** For the storyteller only. */
  note: string;
  /** Whether it makes a difference what the storyteller answers. */
  counts: boolean;
}

/** Any player may say that they are the Gossip. Only the real one can make somebody die, tonight. */
export function gossipNote(game: Game, by: string): Said {
  const seat = seatById(game, by);
  const name = seatName(game, by);
  if (!seat || !has(game, seat, 'gossip')) return { counts: false, note: `${name} is not the Gossip. Nothing happens, whatever you tap.` };
  if (!isAlive(seat)) return { counts: false, note: `${isThe(game, seat, 'gossip')}, but dead. Nothing happens, whatever you tap.` };
  if (seat.tokens.some((t) => t.kind === 'gossiped')) return { counts: false, note: `${name} has said something true today already. Only one statement a day counts.` };
  return { counts: true, note: `${isThe(game, seat, 'gossip')}. If what they said is true, somebody dies tonight, and the app will ask you who.` };
}

export function hearGossip(game: Game, by: string, isTrue: boolean): void {
  const real = gossipNote(game, by).counts;
  if (real && isTrue) placeToken(game, by, 'gossiped', 'gossip');
  log(game, `${seatName(game, by)} gossiped${real ? `, and it was ${isTrue ? 'true' : 'not true'}` : ', but nothing comes of it'}.`);
}

/** Any dead player may say that they are the Moonchild and choose somebody. */
export function curseNote(game: Game, by: string, target: string): Said {
  const seat = seatById(game, by);
  const victim = seatById(game, target);
  const [name, chosen] = [seatName(game, by), seatName(game, target)];
  if (!seat || !has(game, seat, 'moonchild')) return { counts: false, note: `${name} is not the Moonchild. Nothing happens.` };
  const who = isThe(game, seat, 'moonchild');
  if (isAlive(seat)) return { counts: false, note: `${who}, but alive. They only choose once they have died.` };
  if (hasSpent(seat, 'moonchild')) return { counts: false, note: `${name} has already chosen somebody. Nothing happens.` };
  if (!victim || !isAlive(victim)) return { counts: false, note: `${chosen} is dead. Let them choose somebody who is alive.` };
  if (!isGood(victim)) return { counts: true, note: `${who}, but ${chosen} is evil. Nothing happens to them tonight. Do not say so.` };
  return { counts: true, note: `${who}, and ${chosen} is good. They die tonight, and the app will remind you.` };
}

export function curse(game: Game, by: string, target: string): void {
  const { counts } = curseNote(game, by, target);
  log(game, `${seatName(game, by)} chose ${seatName(game, target)} as the Moonchild${counts ? '' : ', but nothing comes of it'}.`);
  if (!counts) return;
  placeToken(game, by, 'spent', 'moonchild');
  if (isGood(seatById(game, target)!)) placeToken(game, target, 'cursed', 'moonchild');
}

/** A Drunk who takes themselves for that character, or for a Philosopher who has chosen it. */
const onlyThinks = (seat: Seat, role: RoleId): boolean => isDupe(seat) && (actingRole(seat) === role || chosenBy(seat) === role);

/**
 * Any player may take the storyteller aside and say that they are the Artist. A Drunk who only thinks so gets an answer as well,
 * and must not find out that it is worth nothing.
 */
export function questionNote(game: Game, by: string): Said {
  const seat = seatById(game, by);
  const name = seatName(game, by);
  const thinks = seat !== undefined && onlyThinks(seat, 'artist');
  if (!seat || !(has(game, seat, 'artist') || thinks)) return { counts: false, note: `${name} is not the Artist, so you do not have to answer. Talk to them for a moment all the same. Nobody else has to know.` };
  if (!isAlive(seat)) return { counts: false, note: `${name} is dead, and cannot ask any more. Tell them so.` };
  if (hasSpent(seat, 'artist')) return { counts: false, note: `${name} has already asked their question. Tell them so.` };
  if (thinks) return { counts: true, note: `${name} is the ${roleName(seat.role!)}, and only thinks that they ${actingRole(seat) === 'artist' ? 'are' : 'have the ability of'} the Artist. Your answer may be false. Do not let them notice.` };
  if (!can(game, seat, 'artist')) return { counts: true, note: `${isThe(game, seat, 'artist')}, but ${flawOf(game, seat, 'artist') ?? 'drunk'}. Your answer may be false. Do not let them notice.` };
  return { counts: true, note: `${isThe(game, seat, 'artist')}. Answer truthfully, with yes or no. If you do not know, say so.` };
}

export type Reply = 'yes' | 'no' | 'unknown';

/** What the storyteller has answered, quietly. The question itself is between the two of them. */
export function answerQuestion(game: Game, by: string, reply: Reply): void {
  const { counts } = questionNote(game, by);
  const name = seatName(game, by);
  if (!counts) return log(game, `${name} asked a question as the Artist, but nothing comes of it.`);
  placeToken(game, by, 'spent', 'artist');
  log(game, `${name} asked a question as the Artist. Your answer was ${reply === 'unknown' ? 'that you do not know' : reply}.`);
}

export interface Visit extends Said {
  /** One of the two things has to be true. If not, neither has to be. */
  works: boolean;
}

/** Once a day, any player may also come as the Savant, and hear two things. What is true of the Artist is true here. */
export function visitNote(game: Game, by: string): Visit {
  const seat = seatById(game, by);
  const name = seatName(game, by);
  const not = (note: string): Visit => ({ counts: false, works: false, note });
  const thinks = seat !== undefined && onlyThinks(seat, 'savant');
  if (!seat || !(has(game, seat, 'savant') || thinks)) return not(`${name} is not the Savant, so you do not owe them anything. Talk to them for a moment all the same. Nobody else has to know.`);
  if (!isAlive(seat)) return not(`${name} is dead, and does not learn anything any more. Tell them so.`);
  if (game.day.visits?.includes(by)) return not(`${name} has already been told two things today. Tell them to come back tomorrow.`);
  const both = 'Both things may be false. Do not let them notice.';
  if (thinks) return { counts: true, works: false, note: `${name} is the ${roleName(seat.role!)}, and only thinks that they ${actingRole(seat) === 'savant' ? 'are' : 'have the ability of'} the Savant. ${both}` };
  if (!can(game, seat, 'savant')) return { counts: true, works: false, note: `${isThe(game, seat, 'savant')}, but ${flawOf(game, seat, 'savant') ?? 'drunk'}. ${both}` };
  return { counts: true, works: true, note: `${isThe(game, seat, 'savant')}. Tell them both things, but not which one is true.` };
}

/** What they have been told, if the storyteller has taken what the app came up with. */
export function tellSavant(game: Game, by: string, tales: readonly Tale[]): void {
  const { counts } = visitNote(game, by);
  const name = seatName(game, by);
  if (!counts) return log(game, `${name} came to you as the Savant, but nothing comes of it.`);
  game.day.visits = [...(game.day.visits ?? []), by];
  log(game, `${name}, as the Savant, was told two things${tales.length === 0 ? ' in your own words.' : `: ${tales.map((t) => `“${t.text}” (${t.right ? 'true' : 'false'})`).join(' ')}`}`);
}

export interface Stumble extends Said {
  /** What the rules say: the game is over, and the Klutz has lost it. */
  loses: boolean;
}

/** Any dead player may say that they are the Klutz and choose somebody. */
export function stumbleNote(game: Game, by: string, target: string): Stumble {
  const seat = seatById(game, by);
  const chosen = seatById(game, target);
  const [name, other] = [seatName(game, by), seatName(game, target)];
  const nothing = (note: string, counts = false): Stumble => ({ counts, loses: false, note });
  if (!seat || !has(game, seat, 'klutz')) return nothing(`${name} is not the Klutz. Nothing happens.`);
  const who = isThe(game, seat, 'klutz');
  if (isAlive(seat)) return nothing(`${who}, but alive. They only choose once they have died.`);
  if (hasSpent(seat, 'klutz')) return nothing(`${name} has already chosen somebody. Nothing happens.`);
  if (!chosen || !isAlive(chosen)) return nothing(`${other} is dead. Let them choose somebody who is alive.`);
  if (!can(game, seat, 'klutz')) return nothing(`${who}, but ${flawOf(game, seat, 'klutz')}. Nothing happens, whoever they choose.`, true);
  const team = sideOf(seat);
  const passes = disguiseOf(game, chosen);
  if (passes === 'recluse' && isGood(chosen)) return nothing(`${who}, and ${other} is the ${roleName(chosen.role!)}, who is good but may pass for evil. You decide whether the ${team} team loses. The app suggests that nothing happens.`, true);
  if (passes === 'spy') return { counts: true, loses: true, note: `${who}, and ${other} is the Spy, who is evil but may pass for good. You decide whether the ${team} team loses. The app suggests that they do.` };
  return isGood(chosen)
    ? nothing(`${who}, and ${other} is good. Nothing happens. Say so, and the game goes on.`, true)
    : { counts: true, loses: true, note: `${who}, and ${other} is evil. The ${team} team loses at once.` };
}

/** `loses` is the storyteller's word, because a Recluse or a Spy can pass for something else. */
export function stumble(game: Game, by: string, target: string, loses: boolean): void {
  const seat = seatById(game, by);
  const { counts } = stumbleNote(game, by, target);
  log(game, `${seatName(game, by)} chose ${seatName(game, target)} as the Klutz${loses ? ', and lost the game for their team' : counts ? '. Nothing happened' : ', but nothing comes of it'}.`);
  if (counts) placeToken(game, by, 'spent', 'klutz');
  if (loses && seat) game.win = { team: sideOf(seat) === 'good' ? 'evil' : 'good', reason: `${seatName(game, by)}, ${seat.role === 'klutz' ? 'the Klutz' : 'with the ability of the Klutz'}, chose ${seatName(game, target)}, who ${isGood(seatById(game, target)!) ? 'passes for' : 'is'} evil.` };
}

/** Somebody who has just died and still has something to do. They have to speak up themselves, so this is only for the storyteller. */
export function lastWords(game: Game, id: string | null | undefined): string | null {
  const seat = seatById(game, id);
  const role = (['moonchild', 'klutz'] as const).find((r) => seat && !isAlive(seat) && has(game, seat, r) && !hasSpent(seat, r));
  return seat && role ? `${isThe(game, seat, role)}. As soon as they hear that they are dead, they choose a living player out loud. Then tap “${roleName(role)}”.` : null;
}

export interface ShotResult {
  dies: boolean;
  /** Only a storyteller decision when the Recluse is hit. */
  optional: boolean;
  note: string;
}

/** Any player may claim the Slayer's shot. Only the real, sober one can hit. */
export function slayerShot(game: Game, by: string, target: string): ShotResult {
  const shooter = seatById(game, by);
  const victim = seatById(game, target);
  const name = seatName(game, target);
  if (!shooter || !victim) return { dies: false, optional: false, note: 'Nothing happens.' };
  if (!has(game, shooter, 'slayer')) return { dies: false, optional: false, note: `${seatName(game, by)} is not the Slayer. Nothing happens.` };
  if (!shooter.alive) return { dies: false, optional: false, note: 'The Slayer is dead. Nothing happens.' };
  if (hasSpent(shooter, 'slayer'))
    return { dies: false, optional: false, note: 'The Slayer has already used their shot. Nothing happens.' };
  if (!can(game, shooter, 'slayer')) return { dies: false, optional: false, note: `${shooter.role === 'slayer' ? 'The Slayer is' : `${isThe(game, shooter, 'slayer')}, but`} ${flawOf(game, shooter, 'slayer')}. The shot is used up and nothing happens.` };
  if (!victim.alive) return { dies: false, optional: false, note: `${name} is already dead. The shot is used up.` };
  if (isDemon(victim.role)) return { dies: true, optional: false, note: `${name} is the Demon and dies.` };
  if (disguiseOf(game, victim) === 'recluse')
    return { dies: true, optional: true, note: `${name} is the ${roleName(victim.role!)} and may register as the Demon. You decide whether they die.` };
  return { dies: false, optional: false, note: `${name} is not the Demon. Nothing happens.` };
}

export function resolveShot(game: Game, by: string, target: string, dies: boolean): void {
  const shooter = seatById(game, by);
  if (shooter?.alive && has(game, shooter, 'slayer') && !hasSpent(shooter, 'slayer'))
    placeToken(game, by, 'spent', 'slayer');
  log(game, `${seatName(game, by)} used the Slayer’s shot on ${seatName(game, target)}: ${dies ? 'they died' : 'nothing happened'}.`);
  const victim = seatById(game, target);
  if (dies && victim) wouldFeign(game, victim, 'ability') ? feign(game, target) : killSeat(game, target);
}

function butlerAndMaster(game: Game): [Seat?, Seat?] {
  const butler = working(game, 'butler')[0];
  return [butler, players(game).find((s) => s.tokens.some((t) => t.kind === 'master' && !t.void && (t.by === undefined || t.by === butler?.id)))];
}

/** The same for a storyteller who only counts hands. The app cannot say what went wrong then, but it can say whom to look at. */
export function butlerRule(game: Game): string | null {
  const [butler, master] = butlerAndMaster(game);
  if (!butler || !master) return null;
  const who = seatName(game, butler.id);
  const boss = seatName(game, master.id);
  return `${who} is the Butler of ${boss}. If only ${boss} votes, you can tap +1 for ${who} as well. If only ${who} votes, do not count them.`;
}

/**
 * A Butler and their master who did not vote alike, and what can be done about it. Private, because nobody should learn who
 * the Butler is, and because the rule is on the player to follow.
 */
export function butlerNote(game: Game, votes: readonly string[], extra = 0): string | null {
  const [butler, master] = butlerAndMaster(game);
  if (!butler || !master) return null;
  const who = seatName(game, butler.id);
  const boss = seatName(game, master.id);
  const [follows, leads] = [votes.includes(butler.id), votes.includes(master.id)];
  if (leads && !follows)
    return extra
      ? `You added one vote for ${who}, the Butler of ${boss}.`
      : `${boss} voted, but ${who}, their Butler, did not. Tap +1 to count one more vote. The screen does not say whose it is.`;
  const needless = extra ? 'Nothing calls for the extra vote. Tap +1 again to take it back.' : null;
  if (follows && !leads) return [`${who} is the Butler and voted, but their master ${boss} did not. Tap ${who} to take that vote away.`, needless].filter(Boolean).join(' ');
  return needless;
}

/** Whether the game should end now. `dayOver` turns on the checks for the end of a day. */
export function checkWin(game: Game, options: { dayOver?: boolean } = {}): Win | null {
  if (game.win) return game.win;
  if (!players(game).some((s) => isDemon(s.role))) return null;
  if (!aliveDemon(game)) {
    if (game.lastDay === undefined) return { team: 'good', reason: 'The Demon is dead.' };
    return game.cycle >= game.lastDay && options.dayOver ? lastExecution(game) : null;
  }
  // A Zombuul who only seems dead is one of them.
  if (survivors(game).length <= 2) return { team: 'evil', reason: 'Only two players are left alive.' };
  const alive = alivePlayers(game);
  if (options.dayOver && alive.length === 3 && !game.day.execution?.seat) {
    const mayor = alive.find((s) => can(game, s, 'mayor'));
    if (mayor) return { team: sideOf(mayor), reason: `Three players are alive, nobody was executed, and ${isThe(game, mayor, 'mayor')}.` };
  }
  return null;
}

/** The Mastermind's last day: whoever is executed loses it for their team, even if they survive. */
function lastExecution(game: Game): Win {
  const executed = seatById(game, game.day.execution?.seat);
  if (!executed) return { team: 'good', reason: 'The Demon was dead already, and nobody was executed on the last day.' };
  const side = sideOf(executed);
  return { team: side === 'good' ? 'evil' : 'good', reason: `The Demon was dead already. On the last day of the Mastermind, ${seatName(game, executed.id)} was executed, who is ${side}.` };
}

/** Private summary after an execution that did not end the game. */
export function executionNote(game: Game): string {
  const execution = game.day.execution;
  if (game.pendingDemon) return `The Demon died, but ${seatName(game, game.pendingDemon)} was the Scarlet Woman and is now the ${roleName(seatById(game, game.pendingDemon)?.role ?? 'imp')}. Keep that to yourself. The game goes on.`;
  const seat = seatById(game, execution?.seat);
  if (!seat) return 'Nobody died. The game goes on.';
  const who = `${seatName(game, seat.id)} ${seat.alive ? 'is' : 'was'} the ${seat.role ? roleName(seat.role) : 'unknown'}`;
  if (game.lastDay === game.cycle + 1 && !aliveDemon(game))
    return `${who}, and the Demon is dead. But there is a Mastermind, so the game goes on for one more day. Do not say that the Demon is dead. If somebody is executed tomorrow, their team loses. If nobody is, good wins.`;
  if (seat.feigns) return `${who}, and is still alive. Everybody takes them for dead now. Keep that to yourself. The game goes on.`;
  const last = lastWords(game, seat.id);
  if (last) return `${last.replace(' is the ', ' was the ')} The game goes on.`;
  return `${who}. ${execution?.survived ? 'They are still alive. ' : ''}Keep that to yourself. The game goes on.`;
}
