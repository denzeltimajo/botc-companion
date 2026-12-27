import { createGame, newSeat } from '../../src/game/game';
import { BMR_IDS, TB_IDS, type Game, type RoleId } from '../../src/game/types';

/** The characters of Trouble Brewing, and those of Bad Moon Rising. */
export const ALL: ReadonlySet<RoleId> = new Set<RoleId>(TB_IDS);
export const BMR: ReadonlySet<RoleId> = new Set<RoleId>(BMR_IDS);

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
