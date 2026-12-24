import { pick, sample, shuffle, type Rng } from './random';
import { ROLES, TEAM_LABEL, alignmentOf, roleName, teamOf } from './roles';
import { players } from './seating';
import { ROLE_IDS, type Game, type RoleId, type Team } from './types';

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
  /** Picked by the storyteller. They are in, whatever a standard game would have. */
  chosen?: readonly RoleId[];
  /** Townsfolk a Drunk could believe in. May be wider than the characters that can be drawn. */
  believable?: ReadonlySet<RoleId>;
}

/**
 * Fills a bag for this table at random, using only the characters in `pool`, around the ones already chosen.
 * With nothing chosen this is a random standard game. Comes out short only when the pool runs out of Townsfolk.
 */
export function generateBag(playerCount: number, pool: ReadonlySet<RoleId>, rng: Rng, options: DrawOptions = {}): RoleId[] {
  const { chosen = [], believable = pool } = options;
  const bag = [...new Set<RoleId>([...chosen, 'imp'])];
  const have = (team: Team) => bag.filter((id) => teamOf(id) === team).length;
  const free = (team: Team) => poolOf(team, pool).filter((id) => !bag.includes(id));
  const drawUpTo = (wanted: number, team: Team, from = free(team)) => {
    const room = playerCount - bag.length;
    bag.push(...sample(from, Math.max(0, Math.min(room, wanted - have(team))), rng));
  };

  const base = baseCounts(playerCount);
  // Minions first, because a Baron changes how many Outsiders there should be. Only drawn when two more of them fit.
  const baronFits = have('outsider') + free('outsider').length >= base.outsider + 2 && have('townsfolk') <= base.townsfolk - 2;
  drawUpTo(
    base.minion,
    'minion',
    free('minion').filter((id) => id !== 'baron' || baronFits),
  );
  drawUpTo(base.minion, 'minion');
  drawUpTo(expectedCounts(playerCount, bag).outsider, 'outsider');
  // Whoever is still missing becomes a Townsfolk, so nobody is left without a character.
  drawUpTo(playerCount, 'townsfolk');

  // The Drunk needs a Townsfolk nobody holds to believe in.
  if (bag.includes('drunk') && !chosen.includes('drunk') && spareTownsfolk(bag, believable).length === 0) {
    const other = pick(free('outsider'), rng);
    if (other) bag[bag.indexOf('drunk')] = other;
  }
  return bag;
}

/** The draw cannot finish this bag, because no Townsfolk are left that it may use. */
export const drawRunsDry = (playerCount: number, bag: readonly RoleId[], pool: ReadonlySet<RoleId>): boolean =>
  bag.length < playerCount && poolOf('townsfolk', pool).every((id) => bag.includes(id));

export interface BagCheck {
  counts: Counts;
  expected: Counts;
  /** How many more characters the table needs. */
  missing: number;
  ok: boolean;
  issues: string[];
}

export function checkBag(playerCount: number, bag: readonly RoleId[], enabled: ReadonlySet<RoleId>): BagCheck {
  const counts = countTeams(bag);
  const expected = expectedCounts(playerCount, bag);
  const issues: string[] = [];
  if (playerCount < MIN_PLAYERS) issues.push(`Add at least ${MIN_PLAYERS - playerCount} more to play. The game needs five.`);
  if (playerCount > MAX_PLAYERS) issues.push(`Trouble Brewing seats up to ${MAX_PLAYERS} players without Travellers.`);
  const extra = bag.length - playerCount;
  if (extra > 0) issues.push(`${extra} too many for this table. Tap ${extra === 1 ? 'one' : extra} to take ${extra === 1 ? 'it' : 'them'} out.`);
  if (!bag.includes('imp')) issues.push('There is no Demon.');
  if (bag.includes('drunk') && spareTownsfolk(bag, enabled).length === 0)
    issues.push('The Drunk needs a Townsfolk that is not in play to believe in.');
  for (const id of bag) if (!enabled.has(id)) issues.push(`${roleName(id)} is in the bag but switched off in the players’ guide.`);
  // The Demon learns three good characters nobody has. They work best if the players have heard of them.
  const bluffs = ROLES.filter((r) => alignmentOf(r.id) === 'good' && r.id !== 'drunk' && enabled.has(r.id) && !bag.includes(r.id)).length;
  if (playerCount >= EVIL_INFO_FROM && bluffs < BLUFF_COUNT)
    issues.push(
      `The players’ guide has ${bluffs === 0 ? 'no good character' : `only ${bluffs} good ${bluffs === 1 ? 'character' : 'characters'}`} left that nobody holds. The Demon is shown ${BLUFF_COUNT}, so some of them will not be in the guide. Show a few more there to avoid that.`,
    );
  const matches = (Object.keys(counts) as Team[]).every((team) => counts[team] === expected[team]);
  if (extra === 0 && !matches && playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS) {
    const usual = (['townsfolk', 'outsider', 'minion'] as const).map((team) => `${expected[team]} ${expected[team] === 1 ? TEAM_LABEL[team].one : TEAM_LABEL[team].many}`);
    issues.push(`A standard game for ${playerCount} has ${usual[0]}, ${usual[1]} and ${usual[2]}. Yours is different, which is fine if you want it that way.`);
  }
  return { counts, expected, missing: Math.max(0, -extra), ok: extra === 0 && issues.length === 0 && matches, issues };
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

/** What the storyteller can choose from. Characters missing from the players' guide only come in when it has too few to offer. */
export function bluffChoices(game: Game, enabled: ReadonlySet<RoleId>): RoleId[] {
  const listed = bluffPool(game, enabled);
  return listed.length >= BLUFF_COUNT ? listed : bluffPool(game, new Set(ROLE_IDS));
}

/** Always three, whatever the players' guide lists. Characters the players have heard of come first. */
export function pickBluffs(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId[] {
  const listed = sample(bluffPool(game, enabled), BLUFF_COUNT, rng);
  const others = bluffPool(game, new Set(ROLE_IDS)).filter((id) => !listed.includes(id));
  return [...listed, ...sample(others, BLUFF_COUNT - listed.length, rng)];
}

/** Whether the Demon and the Minions learn about each other on the first night, and the Demon about three characters nobody has. */
export const evilLearns = (game: Game): boolean => players(game).length >= EVIL_INFO_FROM || game.tellEvil;

/** One good player who will always look like the Demon to the Fortune Teller. */
export const pickHerring = (game: Game, rng: Rng, not?: string | null): string | null => {
  const good = players(game).filter((s) => s.role !== null && alignmentOf(s.role) === 'good');
  const others = good.filter((s) => s.id !== not);
  return pick(others.length > 0 ? others : good, rng)?.id ?? null;
};

export const dealOrder = (bag: readonly RoleId[], rng: Rng): RoleId[] => shuffle(bag, rng);
