import { startNight, setHerring } from './game';
import { cardsFor, isWaiting, type Step } from './night';
import { players, seatById, seatName } from './seating';
import type { Rng } from './random';
import { TB_IDS, type Game, type RoleId } from './types';
import { seatPeople, type Cast } from './lessons/table';

/** Eight people who do not exist, with something in it for a storyteller to learn from every one of them. */
export const PRACTICE_CAST: Cast = ['washerwoman', 'fortuneteller', 'imp', 'monk', ['drunk', 'empath'], 'poisoner', 'virgin', 'undertaker'];

/** The characters that anybody in this game may have. */
export const PRACTICE_LIST: ReadonlySet<RoleId> = new Set(TB_IDS);

/** An invented table at nightfall, for somebody who wants to run a game once before anybody is watching. */
export function practiceGame(rng: Rng): Game {
  const game = seatPeople(PRACTICE_CAST);
  game.cycle = 0;
  game.bag = PRACTICE_CAST.map((entry) => (typeof entry === 'string' ? entry : entry[0]));
  game.bluffs = ['chef', 'soldier', 'mayor'];
  setHerring(game, 's3');
  startNight(game, PRACTICE_LIST, rng);
  return game;
}

/** What to pretend right now. There are no players, so the storyteller plays them as well. */
export function practiceHint(game: Game, step: Step | null): string {
  if (game.stage === 'over') return 'You have run a whole game.';
  if (game.stage === 'night' && step) {
    const who = step.seats.map((id) => seatName(game, id)).join(' and ');
    const done = game.night.done.includes(step.key);
    switch (step.type) {
      case 'dusk':
        return game.cycle === 1 ? 'Eight invented players. Pretend they all close their eyes.' : 'Another night. They all close their eyes again.';
      case 'dawn':
        return game.cycle === 1 ? 'That was a whole night. Wake them up.' : 'Morning again. Wake them up.';
      default:
        if (done) return 'This is over. Go on with the big button.';
        if (isWaiting(game, step, game.night.answers[step.key])) return `You play ${who} as well. Tap somebody they could point at.`;
        return cardsFor(game, step, game.night.answers[step.key]).some((c) => c.kind !== 'choose')
          ? `Show the card and read it as ${who} would. Close it again at the bottom, then go on.`
          : 'They have chosen. Go on with the big button.';
    }
  }
  const { morning, vote, nominations, execution } = game.day;
  if (morning === 'wake') return 'Hold the box to see who died. Then tell the invented town.';
  if (morning === 'news') return 'This is what you say out loud.';
  if (vote?.stage === 'sweep') {
    if (vote.hands !== undefined) return 'Pretend that a few hands go up, and tap +1 for each. Then record the vote.';
    return vote.byHand ? 'Tap a few seats, as if their hands were up. Then record the vote.' : 'Tap a few names, as if their hands were up.';
  }
  if (vote?.stage === 'tally') return 'Every seat can still be corrected. Then record the vote.';
  if (vote) return 'Hold the box, read it, and go on.';
  if (execution) return 'On to the next night. Leave whenever you have seen enough.';
  // Two nominations that are worth seeing: one with a count, and one that ends quite differently.
  const [ana, ben, , , , farah, gus] = players(game);
  if (nominations.length === 0 && ben?.alive && farah?.alive) return 'Nobody talks here, so nominate somebody: Ben nominates Farah.';
  const free = (id: string | undefined) => seatById(game, id)?.alive && !nominations.some((n) => n.by === id);
  if (gus?.alive && !gus.tokens.some((t) => t.kind === 'spent') && free(ana?.id) && !nominations.some((n) => n.target === gus.id)) return 'Now let Ana nominate Gus, who is the Virgin, and read the box.';
  return 'Nominate somebody else, or end the day.';
}
