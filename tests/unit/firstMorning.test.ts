import { describe, expect, it } from 'vitest';
import { announcement } from '../../src/features/screen/useScreenSound';
import { storytellerDied } from '../../src/game/day';
import { announceDeaths, createGame, newSeat, startDay } from '../../src/game/game';
import { defaultControls, toPublicState } from '../../src/game/publicState';
import type { Game } from '../../src/game/types';

/** The morning after a night in which these players have died, as the town is told about it. */
function morning(cycle: number, dead: string[]) {
  const game: Game = createGame(['Ana', 'Ben', 'Cleo', 'Dana', 'Eli'].map((name) => newSeat('player', name)));
  (['empath', 'monk', 'saint', 'poisoner', 'imp'] as const).forEach((role, i) => Object.assign(game.seats[i]!, { role, told: role }));
  Object.assign(game, { stage: 'night', cycle });
  const ids = game.seats.filter((seat) => dead.includes(seat.name)).map((seat) => seat.id);
  for (const seat of game.seats) if (ids.includes(seat.id)) seat.alive = false;
  game.night.deaths = ids;
  startDay(game);
  announceDeaths(game);
  return { game, state: toPublicState(game, defaultControls(), { card: null, guide: '', tips: false, joinUrl: null, lesson: null, tracks: null, now: 0, tokenLabel: String }) };
}

describe('the first morning', () => {
  it('tells that the storyteller has died, and whom to look for', () => {
    const { game, state } = morning(1, []);
    expect(state).toMatchObject({ scene: 'news', cycle: 1, news: [] });
    expect(storytellerDied(state.cycle, state.news)).toBe(true);
    expect(announcement(state)).toBe('The storyteller died in the night. Find the Demon who killed them.');
    // Only a story. Everybody is alive, and that is what the storyteller can look up.
    expect(state.alive).toBe(5);
    expect(game.log.at(-1)!.text).toBe('Nobody died in the night.');
  });

  it('is about a player if one has died after all', () => {
    const { state } = morning(1, ['Ben']);
    expect(storytellerDied(state.cycle, state.news)).toBe(false);
    expect(announcement(state)).toBe('Ben died in the night.');
  });

  it('is the only one like that', () => {
    for (const cycle of [2, 3, 7]) {
      const { state } = morning(cycle, []);
      expect(storytellerDied(state.cycle, state.news)).toBe(false);
      expect(announcement(state)).toBe('Nobody died in the night.');
    }
    expect(announcement(morning(2, ['Ana', 'Dana']).state)).toBe('Ana and Dana died in the night.');
  });
});
