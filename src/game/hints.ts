import { pick, type Rng } from './random';
import { PAIRS, falsePair, mayMisregister, rollRegisters, truePair } from './readings';
import { ROLES, teamOf } from './roles';
import { actingRole, players, seatById } from './seating';
import type { Answer, Game, Hint, PairRole, RoleId, Seat } from './types';

/**
 * The first night of the Washerwoman, the Librarian and the Investigator, decided before it begins. Everything is picked at
 * random first. What the storyteller then picks by hand stays, and the rest changes to go with it: true for somebody whose
 * ability works, and false for a Drunk who only thinks they have it.
 */

export const PAIR_ROLES = Object.keys(PAIRS) as PairRole[];

export const isPairRole = (role: RoleId | null): role is PairRole => role !== null && role in PAIRS;

/** Who will be shown it: whoever has the character, or a Drunk who thinks so. */
export const hintSeat = (game: Game, which: PairRole): Seat | undefined => players(game).find((s) => actingRole(s) === which);

const ownerOf = (seat: Seat): string => `${seat.id}/${seat.role}`;
const byHand = ({ chosen }: Hint): boolean => chosen.role || chosen.targets.length > 0;

type Truth = 'real' | 'passes' | 'false';

/** Whether one of the two really has the character, or at least passes for it: a Spy for somebody good, a Recluse for a Minion. */
function truthOf(game: Game, which: PairRole, role: RoleId | null, targets: readonly string[]): Truth {
  const team = PAIRS[which];
  if (!role) return players(game).some((s) => s.role !== null && teamOf(s.role) === team) ? 'false' : 'real';
  const shown = targets.map((id) => seatById(game, id)).filter((s): s is Seat => s !== undefined);
  if (shown.some((s) => s.role === role)) return 'real';
  return role !== 'drunk' && shown.some((s) => mayMisregister(game, s, team === 'minion' ? 'recluse' : 'spy')) ? 'passes' : 'false';
}

/** A Spy or a Recluse makes it true or false, whichever was meant. Otherwise there is only one answer. */
const holds = (truth: Truth, truthful: boolean): boolean => truth === 'passes' || (truth === 'real') === truthful;

/** A new one at random, true or false depending on who it is for. */
export function rollHint(game: Game, which: PairRole, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = hintSeat(game, which);
  if (!seat) return;
  const truthful = seat.role !== 'drunk';
  const registers = rollRegisters(rng);
  const { role, targets } = truthful
    ? truePair(game, seat.id, PAIRS[which], registers, enabled, rng)
    : falsePair(game, seat.id, PAIRS[which], which, enabled, rng);
  game.hints = { ...game.hints, [which]: { for: ownerOf(seat), role, targets, truthful, registers, chosen: { role: false, targets: [] } } };
}

function isSound(game: Game, which: PairRole, hint: Hint, seat: Seat): boolean {
  const there = hint.targets.every((id) => id !== seat.id && seatById(game, id)?.kind === 'player');
  return hint.for === ownerOf(seat) && there && holds(truthOf(game, which, hint.role, hint.targets), hint.truthful);
}

/** One for everybody who needs one. Those that still hold are kept, and the others are picked again. */
export function settleHints(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const hints = { ...game.hints };
  const complete = players(game).every((s) => s.role !== null);
  for (const which of PAIR_ROLES) {
    const seat = hintSeat(game, which);
    const hint = hints[which];
    if (!complete || !seat || (hint && !isSound(game, which, hint, seat))) delete hints[which];
  }
  game.hints = hints;
  if (complete) for (const which of PAIR_ROLES) if (!hints[which]) rollHint(game, which, enabled, rng);
}

/**
 * Finds what goes best with everything picked by hand: as true or as false as it should be, and then as close as possible to
 * what was there before. There are never more than a thousand ways, so it simply looks at all of them.
 */
function adapt(game: Game, which: PairRole, hint: Hint, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = hintSeat(game, which);
  if (!seat) return;
  const team = PAIRS[which];
  const others = players(game).filter((s) => s.id !== seat.id);
  const wanted = seat.role !== 'drunk';
  const roles = hint.chosen.role
    ? [hint.role]
    : ROLES.filter((r) => r.team === team && r.id !== which && (enabled.has(r.id) || others.some((s) => s.role === r.id))).map((r) => r.id);

  let least = Infinity;
  let best: Array<{ role: RoleId | null; targets: string[]; truth: Truth }> = [];
  for (const role of roles)
    for (const [i, a] of others.entries())
      for (const b of others.slice(i + 1)) {
        const targets = [a.id, b.id];
        if (!hint.chosen.targets.every((id) => targets.includes(id))) continue;
        const truth = truthOf(game, which, role, targets);
        // The real one before somebody who passes for it.
        const wrong = holds(truth, wanted) ? (wanted && truth === 'passes' ? 1 : 0) : 2;
        // Whoever is put in place of the player with the character is probably meant to have one of their own.
        const cost = wrong * 100 + (role === hint.role ? 0 : 2) + targets.filter((id) => !hint.targets.includes(id)).length * 3;
        if (cost < least) [least, best] = [cost, []];
        if (cost === least) best.push({ role, targets, truth });
      }
  const found = pick(best, rng);
  if (!found) return;
  // Whoever stays keeps their place.
  const fresh = found.targets.filter((id) => !hint.targets.includes(id));
  const targets = [0, 1].map((i) => (hint.targets[i] !== undefined && found.targets.includes(hint.targets[i]) ? hint.targets[i] : fresh.shift()!));
  const truthful = found.truth === 'passes' ? wanted : found.truth === 'real';
  const passes = found.truth === 'passes' && truthful;
  game.hints = { ...game.hints, [which]: { ...hint, for: ownerOf(seat), role: found.role, targets, truthful, registers: { recluse: passes, spy: passes } } };
}

/** The storyteller picks what one of the two is said to be. */
export function setHintRole(game: Game, which: PairRole, role: RoleId, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const hint = game.hints?.[which];
  if (hint) adapt(game, which, { ...hint, role, chosen: { ...hint.chosen, role: true } }, enabled, rng);
}

/** The storyteller picks one of the two players. Somebody who is the other one already trades places. */
export function setHintPlayer(game: Game, which: PairRole, index: 0 | 1, id: string, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const hint = game.hints?.[which];
  if (!hint) return;
  const before = hint.targets[index];
  const other = hint.targets[1 - index];
  const targets = id === other && before ? [...hint.targets].reverse() : Object.assign([...hint.targets], { [index]: id });
  const chosen = [...new Set([...hint.chosen.targets.filter((t) => targets.includes(t)), id])];
  // Told that there are no Outsiders, nobody is shown. Picking a player is the end of that.
  adapt(game, which, { ...hint, targets, chosen: { role: hint.chosen.role && hint.role !== null, targets: chosen } }, enabled, rng);
}

/** For the Librarian: there are no Outsiders. */
export function setHintNone(game: Game): void {
  const hint = game.hints?.librarian;
  if (!hint) return;
  const truthful = truthOf(game, 'librarian', null, []) === 'real';
  game.hints = { ...game.hints, librarian: { ...hint, role: null, targets: [], truthful, chosen: { role: true, targets: [] } } };
}

type Planned = Pick<Answer, 'role' | 'targets' | 'none' | 'truthful' | 'registers'>;

/** The hint as the answer it will be. Also to read about it before the night. */
export const answerFrom = (which: PairRole, hint: Hint, truthful = hint.truthful): Planned => ({
  role: hint.role,
  targets: [...hint.targets],
  none: which === 'librarian' && hint.role === null,
  truthful,
  registers: { ...hint.registers },
});

/**
 * What the player is shown when their turn comes. The storyteller's own choice in any case. One that was left to chance
 * only if it still does what it should: somebody who has been poisoned since then is misled.
 */
export function plannedAnswer(game: Game, which: PairRole, impaired: boolean): Planned | null {
  const hint = game.hints?.[which];
  const seat = hintSeat(game, which);
  if (!hint || !seat || hint.for !== ownerOf(seat)) return null;
  // Too few players to show anything. Only a Librarian can be told so.
  if (hint.role === null ? which !== 'librarian' : hint.targets.length < 2) return null;
  const truth = truthOf(game, which, hint.role, hint.targets);
  const truthful = truth === 'passes' ? hint.truthful : truth === 'real';
  return byHand(hint) || (truthful === hint.truthful && truthful === !impaired) ? answerFrom(which, hint, truthful) : null;
}
