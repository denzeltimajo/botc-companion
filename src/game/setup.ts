import { pick, sample, shuffle, type Rng } from './random';
import { ROLES, TEAM_LABEL, alignmentOf, roleName, teamOf } from './roles';
import { players } from './seating';
import type { Game, RoleId, Team } from './types';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 15;
/** From this many players on, evil learns each other on the first night. */
export const EVIL_INFO_FROM = 7;
export const BLUFF_COUNT = 3;

export type Counts = Record<Team, number>;

const TABLE: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1],
  6: [3, 1, 1, 1],
  7: [5, 0, 1, 1],
  8: [5, 1, 1, 1],
  9: [5, 2, 1, 1],
  10: [7, 0, 2, 1],
  11: [7, 1, 2, 1],
  12: [7, 2, 2, 1],
  13: [9, 0, 3, 1],
  14: [9, 1, 3, 1],
  15: [9, 2, 3, 1],
};

export function baseCounts(playerCount: number): Counts {
  const row = TABLE[Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, playerCount))]!;
  return { townsfolk: row[0], outsider: row[1], minion: row[2], demon: row[3] };
}

/** Table for this player count, with the Baron's two extra Outsiders applied when he is in the bag. */
export function expectedCounts(playerCount: number, bag: readonly RoleId[]): Counts {
  const counts = baseCounts(playerCount);
  if (bag.includes('baron')) {
    counts.townsfolk -= 2;
    counts.outsider += 2;
  }
  return counts;
}

export function countTeams(bag: readonly RoleId[]): Counts {
  const counts: Counts = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
  for (const id of bag) counts[teamOf(id)]++;
  return counts;
}

const poolOf = (team: Team, enabled: ReadonlySet<RoleId>): RoleId[] =>
  ROLES.filter((r) => r.team === team && enabled.has(r.id)).map((r) => r.id);

interface DrawOptions {
  /** Already in the bag. They stay in unless they no longer fit, so leaving one character out does not reshuffle the rest. */
  keep?: readonly RoleId[];
  /** Townsfolk a Drunk could believe in. May be wider than the characters that can be drawn. */
  believable?: ReadonlySet<RoleId>;
}

/**
 * A random legal set of characters for this table, using only the ones in `pool`.
 * Shorter than `playerCount` only when the pool is too small.
 */
export function generateBag(playerCount: number, pool: ReadonlySet<RoleId>, rng: Rng, options: DrawOptions = {}): RoleId[] {
  const { keep = [], believable = pool } = options;
  const base = baseCounts(playerCount);
  const outsiders = poolOf('outsider', pool);
  const townsfolk = poolOf('townsfolk', pool);
  const minions = poolOf('minion', pool);
  const draw = (from: RoleId[], count: number): RoleId[] =>
    [
      ...shuffle(
        from.filter((id) => keep.includes(id)),
        rng,
      ),
      ...shuffle(
        from.filter((id) => !keep.includes(id)),
        rng,
      ),
    ].slice(0, Math.max(0, count));

  // The Baron only fits when there are two more Outsiders to add.
  const baronFits = outsiders.length >= base.outsider + 2;
  let evil = draw(
    minions.filter((id) => id !== 'baron' || baronFits),
    base.minion,
  );
  if (evil.length < base.minion && !evil.includes('baron') && minions.includes('baron')) evil = [...evil, 'baron'];

  const counts = expectedCounts(playerCount, evil);
  let chosenOutsiders = draw(outsiders, counts.outsider);
  // Any Outsider we cannot supply is replaced by a Townsfolk so nobody is left without a character.
  const townsfolkNeeded = counts.townsfolk + (counts.outsider - chosenOutsiders.length) + (base.minion - evil.length);
  const chosenTownsfolk = draw(townsfolk, townsfolkNeeded);

  // The Drunk needs a Townsfolk nobody holds to believe in.
  if (chosenOutsiders.includes('drunk') && spareTownsfolk(chosenTownsfolk, believable).length === 0) {
    const spare = outsiders.find((id) => id !== 'drunk' && !chosenOutsiders.includes(id));
    if (spare) chosenOutsiders = chosenOutsiders.map((id) => (id === 'drunk' ? spare : id));
  }

  return [...chosenTownsfolk, ...chosenOutsiders, ...evil, 'imp'];
}

export interface BagCheck {
  counts: Counts;
  expected: Counts;
  ok: boolean;
  issues: string[];
}

export function checkBag(playerCount: number, bag: readonly RoleId[], enabled: ReadonlySet<RoleId>): BagCheck {
  const counts = countTeams(bag);
  const expected = expectedCounts(playerCount, bag);
  const issues: string[] = [];
  if (playerCount < MIN_PLAYERS) issues.push(`Add at least ${MIN_PLAYERS - playerCount} more to play. The game needs five.`);
  if (playerCount > MAX_PLAYERS) issues.push(`Trouble Brewing seats up to ${MAX_PLAYERS} players without Travellers.`);
  if (bag.length < playerCount) issues.push(`${playerCount - bag.length} more needed so everyone has a character.`);
  if (bag.length > playerCount) issues.push(`${bag.length - playerCount} too many for this table.`);
  if (!bag.includes('imp')) issues.push('There is no Demon.');
  if (bag.includes('drunk') && spareTownsfolk(bag, enabled).length === 0)
    issues.push('The Drunk needs a Townsfolk that is not in play to believe in.');
  for (const id of bag) if (!enabled.has(id)) issues.push(`${roleName(id)} is in the bag but switched off in the players’ guide.`);
  const matches = (Object.keys(counts) as Team[]).every((team) => counts[team] === expected[team]);
  return { counts, expected, ok: issues.length === 0 && matches, issues };
}

/** What to allow so that the draw can fill a standard bag. Empty when there is enough to draw from. */
export function missingFromPool(playerCount: number, bag: readonly RoleId[], pool: ReadonlySet<RoleId>): string[] {
  const expected = expectedCounts(playerCount, bag);
  return (['townsfolk', 'outsider', 'minion'] as const).flatMap((team) => {
    const missing = expected[team] - poolOf(team, pool).length;
    if (missing <= 0) return [];
    const { one, many } = TEAM_LABEL[team];
    return [`Allow ${missing} more ${missing === 1 ? one : many}${bag.length < playerCount ? '' : ' for a standard game'}.`];
  });
}

const spareTownsfolk = (inPlay: readonly RoleId[], enabled: ReadonlySet<RoleId>): RoleId[] =>
  poolOf('townsfolk', enabled).filter((id) => !inPlay.includes(id));

/** A Townsfolk nobody holds, for a Drunk to believe in. Falls back to switched-off ones, then to any. */
export function pickBelief(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng, not?: RoleId | null): RoleId {
  const inPlay = rolesInPlay(game);
  const all = ROLES.filter((r) => r.team === 'townsfolk').map((r) => r.id);
  const options = [
    spareTownsfolk(inPlay, enabled).filter((id) => id !== not),
    all.filter((id) => !inPlay.includes(id) && id !== not),
    all.filter((id) => id !== not),
  ];
  return pick(options.find((list) => list.length > 0)!, rng)!;
}

/** Characters actually held by players. */
export const rolesInPlay = (game: Game): RoleId[] =>
  players(game).flatMap((s) => (s.role === null ? [] : [s.role]));

/** Good characters that are safe for the Demon to claim: nobody holds them or believes they do. */
export function bluffPool(game: Game, enabled: ReadonlySet<RoleId>): RoleId[] {
  const taken = new Set<RoleId>([...rolesInPlay(game), ...players(game).flatMap((s) => (s.believes ? [s.believes] : []))]);
  return ROLES.filter((r) => alignmentOf(r.id) === 'good' && r.id !== 'drunk' && enabled.has(r.id) && !taken.has(r.id)).map(
    (r) => r.id,
  );
}

export const pickBluffs = (game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId[] =>
  sample(bluffPool(game, enabled), BLUFF_COUNT, rng);

/** One good player who will always look like the Demon to the Fortune Teller. */
export const pickHerring = (game: Game, rng: Rng, not?: string | null): string | null => {
  const good = players(game).filter((s) => s.role !== null && alignmentOf(s.role) === 'good');
  const others = good.filter((s) => s.id !== not);
  return pick(others.length > 0 ? others : good, rng)?.id ?? null;
};

export const dealOrder = (bag: readonly RoleId[], rng: Rng): RoleId[] => shuffle(bag, rng);
