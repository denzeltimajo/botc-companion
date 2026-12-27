import { createGame, newSeat } from '../../src/game/game';
import { BMR_IDS, EXP_IDS, ROLE_IDS, TB_IDS, type Game, type RoleId } from '../../src/game/types';

/** The characters of Trouble Brewing, and those of Bad Moon Rising. */
export const ALL: ReadonlySet<RoleId> = new Set<RoleId>(TB_IDS);
export const BMR: ReadonlySet<RoleId> = new Set<RoleId>(BMR_IDS);
/** “good time a brewin” by Chris Grace, https://www.botcscripts.com/script/7355/1.0.0 */
export const BREW: ReadonlySet<RoleId> = new Set<RoleId>([...TB_IDS.filter((id) => id !== 'butler'), ...EXP_IDS]);
/** Every character there is. */
export const EVERY: ReadonlySet<RoleId> = new Set<RoleId>(ROLE_IDS);
/** What random games are played with, one after the other. */
export const LISTS = [ALL, BMR, BREW, EVERY] as const;

/** A game with one named player per character, in seat order. `null` makes a gap. */
export function table(...roles: Array<RoleId | null>): Game {
  const game = createGame(
    roles.map((role, i) => {
      const seat = newSeat(role === null ? 'empty' : 'player', role === null ? '' : `P${i}`);
      return { ...seat, id: `s${i}`, role };
    }),
  );
  game.bag = roles.filter((r): r is RoleId => r !== null);
  // The storyteller has decided everything there is to decide.
  game.mayLook = true;
  return game;
}

export const seat = (game: Game, index: number) => game.seats[index]!;
