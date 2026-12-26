import { killSeat, log, placeToken } from './effects';
import { uid } from './random';
import { roleName, teamOf } from './roles';
import { aliveDemon, alivePlayers, clockwiseFrom, isImpaired, isPoisoned, players, seatById, seatName } from './seating';
import type { ActiveVote, DayState, Execution, Game, Nomination, RoleId, Seat, Win } from './types';

export const emptyDay = (): DayState => ({ morning: 'wake', nominations: [], vote: null, execution: null, goesOn: false });

/** Every raised hand, and what the storyteller added. */
export const tallyOf = ({ votes, extra = 0 }: { votes: readonly string[]; extra?: number }): number => votes.length + extra;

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
  return seat !== undefined && (seat.alive || seat.ghostVote);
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
  vote.votes = vote.votes.includes(id) ? vote.votes.filter((v) => v !== id) : [...vote.votes, id];
  // The extra vote was the Butler's. Now that their own hand is up, they would count twice.
  if (vote.extra && vote.votes.includes(id) && seatById(game, id)?.role === 'butler') vote.extra = 0;
}

/**
 * One vote more than there are hands, or not. Meant for a Butler who kept their hand down although their master voted. It
 * counts like any other, but nobody at the table gets to see whose it is.
 */
export function toggleExtra(game: Game): void {
  const vote = game.day.vote;
  if (vote) vote.extra = vote.extra ? 0 : 1;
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
    needed,
    outcome: tally < needed || tally < best || tally === 0 ? 'short' : tally === best ? 'tie' : 'block',
  };
  for (const id of vote.votes) {
    const seat = seatById(game, id);
    if (seat && !seat.alive) seat.ghostVote = false;
  }
  game.day.nominations.push(nomination);
  game.day.vote = null;
  log(
    game,
    `${nomination.by ? `${seatName(game, nomination.by)} nominated ` : ''}${seatName(game, nomination.target)}${
      nomination.by ? '' : ' was nominated'
    }: ${tally} ${tally === 1 ? 'vote' : 'votes'}, ${needed} needed.${vote.extra ? ' You added one of them.' : ''}`,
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
  const name = seatName(game, target);
  const who = seatName(game, by);

  if (nominee.role === 'virgin' && nominee.alive && !hasSpent(nominee, 'virgin')) {
    const spend = (g: Game) => placeToken(g, target, 'spent', 'virgin');
    if (isPoisoned(nominee)) return { note: `${name} is the Virgin, but poisoned, so nothing happens. The ability is used up. ${COUNT}`, act: spend };
    const executes = (id: string) => (g: Game) => {
      spend(g);
      virginExecution(g, id, target);
    };
    if (nominator?.role && teamOf(nominator.role) === 'townsfolk')
      return { note: `${name} is the Virgin and ${who} is a Townsfolk. Go on, and ${who} is executed at once. Nobody votes, and the nominations are over for today.`, act: executes(nominator.id) };
    if (nominator?.role === 'spy' && !isPoisoned(nominator))
      return { note: `${name} is the Virgin and ${who} is the Spy, who may pass for a Townsfolk. Go on to execute ${who} at once. If you would rather let it pass, tap Count anyway.`, act: executes(nominator.id) };
    return { note: `${name} is the Virgin, but ${nominator ? `${who} is not a Townsfolk` : 'nobody nominated them'}, so nothing happens. The ability is used up. ${COUNT}`, act: spend };
  }
  if (nominee.role === 'saint' && nominee.alive && !isPoisoned(nominee)) return { note: `${name} is the Saint. If they are executed, evil wins. ${COUNT}`, act: null };
  return nothing;
}

/**
 * The count begins. By hand, the storyteller points at everyone in turn and taps who votes. Otherwise a hand sets off around
 * the table by itself. A Virgin's ability is used up by now, whatever became of it.
 */
export function startCount(game: Game, byHand: boolean): void {
  const vote = game.day.vote;
  if (!vote?.target) return;
  spendVirgin(game, vote.target);
  Object.assign(vote, { stage: 'sweep', cursor: -1, running: !byHand, byHand, votes: [], extra: 0 });
}

/** Changes over in the middle of a count. Whoever has voted so far still has. */
export function countBy(game: Game, byHand: boolean): void {
  const vote = game.day.vote;
  if (vote?.stage !== 'sweep' || Boolean(vote.byHand) === byHand) return;
  Object.assign(vote, { cursor: -1, running: !byHand, byHand });
}

/**
 * Goes on with a nomination the way the rules say. One button for every nomination, because a button that only turns up
 * for a Virgin would tell everybody who can see the phone.
 */
export function goOn(game: Game, byHand: boolean): void {
  const vote = game.day.vote;
  if (!vote?.target) return;
  nominationVerdict(game, vote.by, vote.target).act?.(game);
  startCount(game, byHand);
}

const hasSpent = (seat: Seat, source: RoleId): boolean => seat.tokens.some((t) => t.kind === 'spent' && t.source === source);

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
  if (nominee?.role === 'virgin' && nominee.alive && !hasSpent(nominee, 'virgin')) placeToken(game, target, 'spent', 'virgin');
}

/** Ends the day's executions. Passing null records that nobody was executed. */
export function execute(game: Game, seatId: string | null, cause: Execution['cause']): void {
  const seat = seatById(game, seatId);
  if (!seat) {
    game.day.execution = { seat: null, cause: 'none', died: false };
    log(game, 'Nobody was executed.');
    return;
  }
  const died = seat.alive;
  const saint = seat.role === 'saint' && died && !isPoisoned(seat);
  game.day.execution = { seat: seat.id, cause, died };
  log(game, `${seatName(game, seat.id)} was executed${died ? '' : ', but was already dead'}.`);
  if (!died) return;
  placeToken(game, seat.id, 'executed', 'undertaker');
  killSeat(game, seat.id);
  if (saint) game.win = { team: 'evil', reason: 'The Saint was executed.' };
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
  if (shooter.role !== 'slayer') return { dies: false, optional: false, note: `${seatName(game, by)} is not the Slayer. Nothing happens.` };
  if (!shooter.alive) return { dies: false, optional: false, note: 'The Slayer is dead. Nothing happens.' };
  if (hasSpent(shooter, 'slayer'))
    return { dies: false, optional: false, note: 'The Slayer has already used their shot. Nothing happens.' };
  if (isImpaired(shooter)) return { dies: false, optional: false, note: 'The Slayer is poisoned. The shot is used up and nothing happens.' };
  if (!victim.alive) return { dies: false, optional: false, note: `${name} is already dead. The shot is used up.` };
  if (victim.role === 'imp') return { dies: true, optional: false, note: `${name} is the Demon and dies.` };
  if (victim.role === 'recluse' && !isPoisoned(victim))
    return { dies: true, optional: true, note: `${name} is the Recluse and may register as the Demon. You decide whether they die.` };
  return { dies: false, optional: false, note: `${name} is not the Demon. Nothing happens.` };
}

export function resolveShot(game: Game, by: string, target: string, dies: boolean): void {
  const shooter = seatById(game, by);
  if (shooter?.role === 'slayer' && shooter.alive && !hasSpent(shooter, 'slayer'))
    placeToken(game, by, 'spent', 'slayer');
  log(game, `${seatName(game, by)} used the Slayer’s shot on ${seatName(game, target)}: ${dies ? 'they died' : 'nothing happened'}.`);
  if (dies) killSeat(game, target);
}

/**
 * A Butler and their master who did not vote alike, and what can be done about it. Private, because nobody should learn who
 * the Butler is, and because the rule is on the player to follow.
 */
export function butlerNote(game: Game, votes: readonly string[], extra = 0): string | null {
  const butler = players(game).find((s) => s.role === 'butler' && s.alive && !isPoisoned(s));
  const master = players(game).find((s) => s.tokens.some((t) => t.kind === 'master' && !t.void));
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

/** Whether the game should end now. `dayOver` turns on the Mayor's check. */
export function checkWin(game: Game, options: { dayOver?: boolean } = {}): Win | null {
  if (game.win) return game.win;
  const alive = alivePlayers(game);
  const everyone = players(game);
  if (!everyone.some((s) => s.role === 'imp')) return null;
  if (!aliveDemon(game)) return { team: 'good', reason: 'The Demon is dead.' };
  if (alive.length <= 2) return { team: 'evil', reason: 'Only two players are left alive.' };
  if (options.dayOver && alive.length === 3 && !game.day.execution?.seat) {
    const mayor = alive.find((s) => s.role === 'mayor');
    if (mayor && !isPoisoned(mayor))
      return { team: 'good', reason: `Three players are alive, nobody was executed, and ${seatName(game, mayor.id)} is the Mayor.` };
  }
  return null;
}

/** Private summary after an execution that did not end the game. */
export function executionNote(game: Game): string {
  const execution = game.day.execution;
  if (game.pendingDemon) return `The Demon died, but ${seatName(game, game.pendingDemon)} was the Scarlet Woman and is now the Imp. Keep that to yourself. The game goes on.`;
  const seat = seatById(game, execution?.seat);
  if (!seat) return 'Nobody died. The game goes on.';
  return `${seatName(game, seat.id)} was the ${seat.role ? roleName(seat.role) : 'unknown'}. Keep that to yourself. The game goes on.`;
}
