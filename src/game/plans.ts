import { pick, sample, type Rng } from './random';
import { ROLES, alignmentOf, isDemon, teamOf } from './roles';
import { actingRole, isGood, players, seatById } from './seating';
import { bluffPool, canClaim, kin, rolesInPlay } from './setup';
import type { Answer, Delusion, Game, Grandchild, RoleId, Seat } from './types';

/**
 * More that the storyteller decides before the first night: whom the Grandmother is shown, what the Lunatic is made to
 * believe, and what the Boffin gives the Demon. Like the hints, everything is picked at random first, and what is then picked by hand stays.
 */

const ownerOf = (seat: Seat): string => `${seat.id}/${seat.role}`;

// The Grandmother ---------------------------------------------------------------------------------

/** Who will be shown a grandchild: the Grandmother, or a Drunk who thinks so. */
export const grandmother = (game: Game): Seat | undefined => players(game).find((s) => actingRole(s) === 'grandmother');

const isSober = (seat: Seat): boolean => seat.role === 'grandmother';

/** Who it can be. A Drunk may be shown anybody. */
export const grandchildren = (game: Game): Seat[] => {
  const self = grandmother(game);
  return self ? players(game).filter((s) => s.id !== self.id && s.role !== null && (!isSober(self) || isGood(s))) : [];
};

/** A character for somebody who is shown a wrong one. */
const wrongRole = (seat: Seat, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId | undefined =>
  pick(
    [...enabled].filter((id) => alignmentOf(id) === 'good' && id !== seat.role && id !== 'grandmother' && id !== 'drunk' && id !== 'lunatic'),
    rng,
  );

export function rollGrandchild(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng, chosen?: Grandchild['chosen'], seatId?: string, role?: RoleId): void {
  const self = grandmother(game);
  const options = grandchildren(game);
  const seat = options.find((s) => s.id === seatId) ?? pick(options.filter((s) => s.id !== game.grandchild?.seat), rng) ?? options[0];
  if (!self || !seat?.role) return void delete game.grandchild;
  const shown = isSober(self) ? seat.role : (role ?? wrongRole(seat, enabled, rng) ?? seat.role);
  game.grandchild = { for: ownerOf(self), seat: seat.id, role: shown, chosen: chosen ?? { seat: false, role: false } };
}

/** The storyteller picks the player. A character picked by hand for a Drunk stays. */
export const setGrandchild = (game: Game, seatId: string, enabled: ReadonlySet<RoleId>, rng: Rng): void =>
  rollGrandchild(game, enabled, rng, { seat: true, role: game.grandchild?.chosen.role ?? false }, seatId, game.grandchild?.chosen.role ? game.grandchild.role : undefined);

/** The storyteller picks what a Drunk is told. For the real Grandmother it is always the truth. */
export function setGrandchildRole(game: Game, role: RoleId): void {
  const now = game.grandchild;
  if (now) game.grandchild = { ...now, role, chosen: { ...now.chosen, role: true } };
}

function settleGrandchild(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const self = grandmother(game);
  const now = game.grandchild;
  const complete = players(game).every((s) => s.role !== null);
  if (!self || !complete) return void delete game.grandchild;
  const seat = now && grandchildren(game).find((s) => s.id === now.seat);
  if (now && seat && now.for === ownerOf(self) && (isSober(self) ? now.role === seat.role : now.chosen.role || now.role !== seat.role)) return;
  // Somebody picked by hand stays, even if they have another character now.
  rollGrandchild(game, enabled, rng, now?.chosen.seat && seat ? { seat: true, role: false } : undefined, now?.chosen.seat ? seat?.id : undefined);
}

/** What the Grandmother is shown when her turn comes. Somebody who is drunk or poisoned by then is shown a wrong character. */
export function plannedGrandchild(game: Game, impaired: boolean): Pick<Answer, 'targets' | 'role' | 'truthful'> | null {
  const self = grandmother(game);
  const plan = game.grandchild;
  const seat = seatById(game, plan?.seat);
  if (!self || !plan || plan.for !== ownerOf(self) || !seat?.role) return null;
  if (impaired && isSober(self)) return { targets: [seat.id], role: null, truthful: false };
  return { targets: [seat.id], role: plan.role, truthful: plan.role === seat.role };
}

// The Lunatic -------------------------------------------------------------------------------------

export const lunaticSeat = (game: Game): Seat | undefined => players(game).find((s) => s.role === 'lunatic');

/** The Demon in the game, or any on the list. That keeps up the illusion for the longest. */
export const pickDelusion = (game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId => {
  const real = players(game).find((s) => isDemon(s.role))?.role;
  return real ?? pick([...enabled].filter(isDemon), rng) ?? pick([...kin(enabled)].filter(isDemon), rng) ?? 'imp';
};

/** As many as there really are, and anybody will do. */
const fakeMinions = (game: Game, self: Seat, rng: Rng): string[] =>
  sample(
    players(game)
      .filter((s) => s.id !== self.id)
      .map((s) => s.id),
    Math.max(1, players(game).filter((s) => s.role && teamOf(s.role) === 'minion').length),
    rng,
  );

/** Three characters that nobody has, but not the ones the real Demon is shown, if there are enough. */
const fakeBluffs = (game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId[] => {
  const free = bluffPool(game, enabled);
  const others = free.filter((id) => !game.bluffs.includes(id));
  const taken = rolesInPlay(game).filter((id) => alignmentOf(id) === 'good' && id !== 'lunatic' && id !== 'drunk');
  return [...sample(others, 3, rng), ...sample(free.filter((id) => game.bluffs.includes(id)), 3, rng), ...sample(taken, 3, rng)].slice(0, 3);
};

export function rollDelusion(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng, part?: 'minions' | 'bluffs'): void {
  const self = lunaticSeat(game);
  if (!self) return void delete game.delusion;
  const now = game.delusion;
  game.delusion = {
    for: self.id,
    minions: part === 'bluffs' && now ? now.minions : fakeMinions(game, self, rng),
    bluffs: part === 'minions' && now ? now.bluffs : fakeBluffs(game, enabled, rng),
  };
}

const swapIn = <T>(list: readonly T[], index: number, value: T): T[] => {
  const next = [...list];
  const at = next.indexOf(value);
  if (at >= 0) next[at] = next[index]!;
  next[index] = value;
  return next;
};
/** The storyteller picks one of the Lunatic's Minions, or one of their three characters. If it is there already, the two trade places. */
export function setDelusion(game: Game, part: 'minions' | 'bluffs', index: number, value: string): void {
  const now = game.delusion;
  if (now) game.delusion = { ...now, [part]: swapIn<string>(now[part], index, value) } as Delusion;
}

function settleDelusion(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const self = lunaticSeat(game);
  const now = game.delusion;
  const complete = players(game).every((s) => s.role !== null);
  if (!self || !complete) return void delete game.delusion;
  const there = now?.minions.every((id) => id !== self.id && seatById(game, id)?.kind === 'player');
  if (now?.for !== self.id || !there || now.bluffs.length < 3) rollDelusion(game, enabled, rng);
}

// The Boffin --------------------------------------------------------------------------------------

export const boffinSeat = (game: Game): Seat | undefined => players(game).find((s) => s.role === 'boffin');

/** Good abilities that help a Demon, for the app to choose from. The others would do nothing for them, or do them harm. */
const USEFUL: readonly RoleId[] = [
  'washerwoman', 'librarian', 'chef', 'empath', 'undertaker', 'virgin', 'slayer', 'mayor',
  'sailor', 'chambermaid', 'innkeeper', 'gossip', 'courtier', 'professor', 'minstrel', 'pacifist', 'fool',
  'artist', 'savant', 'dreamer',
];

/** What the Demon could be given: any good character nobody has, except for an Ogre, which the rules leave out. */
export const giftOptions = (game: Game, enabled: ReadonlySet<RoleId>): RoleId[] => {
  const taken = new Set(players(game).flatMap((s) => [s.role, s.believes]));
  const free = (listed: ReadonlySet<RoleId>) => ROLES.filter(({ id }) => canClaim(id) && id !== 'ogre' && listed.has(id) && !taken.has(id)).map((r) => r.id);
  const listed = free(enabled);
  return listed.length > 0 ? listed : free(kin(enabled));
};

export function rollGift(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const others = giftOptions(game, enabled).filter((id) => id !== game.gift);
  const useful = others.filter((id) => USEFUL.includes(id));
  const gift = pick(useful.length > 0 ? useful : others, rng) ?? game.gift;
  if (gift) game.gift = gift;
}

export function settleGift(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const complete = players(game).every((s) => s.role !== null);
  if (!boffinSeat(game) || !complete) return void delete game.gift;
  if (game.gift && !players(game).some((s) => s.role === game.gift || s.believes === game.gift)) return;
  delete game.gift;
  rollGift(game, enabled, rng);
}

/** Everything of this that is still missing, or no longer true. */
export function settlePlans(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  settleGrandchild(game, enabled, rng);
  settleDelusion(game, enabled, rng);
  settleGift(game, enabled, rng);
}
