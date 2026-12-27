import { describe, expect, it } from 'vitest';
import { explain, explainHint } from '../../src/game/coach';
import { placeToken } from '../../src/game/effects';
import { assignRole, createGame, currentStep, dealBag, goToStep, newSeat, setBelief, startNight } from '../../src/game/game';
import { PAIR_ROLES, hintSeat, rollHint, setHintNone, setHintPlayer, setHintRole, settleHints } from '../../src/game/hints';
import { cardsFor } from '../../src/game/night';
import { defaultControls, toPublicState } from '../../src/game/publicState';
import { pick, seededRng } from '../../src/game/random';
import { PAIRS } from '../../src/game/readings';
import { ROLES, teamOf } from '../../src/game/roles';
import { actingRole, players, seatById } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import { TB_IDS, type Game, type PairRole, type RoleId } from '../../src/game/types';
import { table } from './helpers';

const ALL = new Set<RoleId>(TB_IDS);

/** Characters are dealt, and nobody has looked. s0 is P0, and so on. */
function dealt(roles: RoleId[], believes?: RoleId): Game {
  const game = table(...roles);
  Object.assign(game, { stage: 'setup', cycle: 0 });
  for (const seat of game.seats) if (seat.role === 'drunk') seat.believes = believes ?? 'washerwoman';
  settleHints(game, ALL, seededRng(7));
  return game;
}
const shown = (game: Game, which: PairRole) => {
  const { role, targets } = game.hints![which]!;
  return [role, [...targets].sort().join()];
};
/** Goes to the turn of one of the three on the first night. */
function wake(game: Game, which: PairRole, poisoned = false) {
  startNight(game, ALL, seededRng(3));
  const seat = hintSeat(game, which)!;
  if (poisoned) placeToken(game, seat.id, 'poisoned', 'poisoner');
  goToStep(game, `${which}:${seat.id}`, ALL, seededRng(5));
  const step = currentStep(game);
  const answer = game.night.answers[step.key]!;
  return { step, answer, reason: explain(game, step, answer), card: cardsFor(game, step, answer)[0] };
}
/** A whole random game, as the app deals it. */
function random(count: number, seed: number): Game {
  const rng = seededRng(seed);
  const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `P${i}`), id: `s${i}` })));
  game.bag = generateBag(count, ALL, rng);
  dealBag(game, ALL, ALL, rng);
  return game;
}

const TABLE: RoleId[] = ['washerwoman', 'chef', 'monk', 'saint', 'poisoner', 'imp', 'empath'];

describe('What the Washerwoman, the Librarian and the Investigator are going to learn', () => {
  it('is there as soon as characters are dealt: true for them, and false for a Drunk who thinks they are one', () => {
    let drunks = 0;
    let alone = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const game = random(5 + (seed % 11), seed);
      const acting = players(game).map(actingRole);
      expect(Object.keys(game.hints!).sort()).toEqual(PAIR_ROLES.filter((r) => acting.includes(r)).sort());
      for (const which of PAIR_ROLES) {
        const seat = hintSeat(game, which);
        if (!seat) continue;
        const hint = game.hints![which]!;
        if (seat.role === 'drunk') drunks++;
        if (hint.role) {
          expect(teamOf(hint.role)).toBe(PAIRS[which]);
          expect(new Set(hint.targets).size).toBe(2);
          expect(hint.targets).not.toContain(seat.id);
        } else if (which !== 'librarian') {
          // With a Baron at a small table, nobody else may be a Townsfolk. Then the storyteller has to think of something.
          expect(players(game).filter((s) => s.id !== seat.id && (teamOf(s.role!) === PAIRS[which] || s.role === 'spy'))).toEqual([]);
          alone++;
          continue;
        } else expect(hint.targets).toEqual([]);
        expect([seed, which, explainHint(game, which)?.right]).toEqual([seed, which, seat.role !== 'drunk']);
      }
    }
    expect(drunks).toBeGreaterThan(20);
    expect(alone).toBeLessThan(10);
  });

  it('is exactly what they are shown on the first night', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const game = random(6 + (seed % 10), seed);
      for (const which of PAIR_ROLES) {
        if (!hintSeat(game, which) || (which !== 'librarian' && !game.hints![which]!.role)) continue;
        const night = structuredClone(game);
        const { answer, card } = wake(night, which);
        expect([answer.role, answer.targets, answer.none]).toEqual([game.hints![which]!.role, game.hints![which]!.targets, game.hints![which]!.role === null]);
        if (answer.role) expect(card).toMatchObject({ kind: 'seats', role: answer.role });
      }
    }
  });

  it('follows the character the storyteller picks: whoever has it is one of the two', () => {
    const game = dealt(TABLE);
    setHintRole(game, 'washerwoman', 'monk', ALL, seededRng(1));
    const hint = game.hints!.washerwoman!;
    expect(hint.role).toBe('monk');
    expect(hint.targets).toContain('s2');
    expect(explainHint(game, 'washerwoman')).toMatchObject({ right: true });
    // Only as much changes as has to: one of the two was there before, in the same place.
    const at = 1 - hint.targets.indexOf('s2');
    game.hints!.washerwoman!.targets[at] = 's5';
    setHintRole(game, 'washerwoman', 'empath', ALL, seededRng(1));
    const after = game.hints!.washerwoman!.targets;
    expect(after).toContain('s6');
    expect([after[at] === 's5', after[1 - at] === 's2'].filter(Boolean)).toHaveLength(1);
  });

  it('follows the players the storyteller picks: one of them has the character', () => {
    const game = dealt(TABLE);
    setHintPlayer(game, 'washerwoman', 0, 's1', ALL, seededRng(1));
    setHintPlayer(game, 'washerwoman', 1, 's5', ALL, seededRng(1));
    expect(shown(game, 'washerwoman')).toEqual(['chef', 's1,s5']);
    expect(explainHint(game, 'washerwoman')!.text).toBe('True. P1 is the Chef. P5, the Imp, is only there to confuse.');
    // The Chef makes way for the Monk, and the character goes with them.
    setHintPlayer(game, 'washerwoman', 0, 's2', ALL, seededRng(1));
    expect(shown(game, 'washerwoman')).toEqual(['monk', 's2,s5']);
  });

  it('never changes what was picked by hand, even if that makes it false', () => {
    const game = dealt(TABLE);
    setHintRole(game, 'washerwoman', 'monk', ALL, seededRng(1));
    setHintPlayer(game, 'washerwoman', 0, 's4', ALL, seededRng(1));
    // The character is fixed and so is one player, so the other one has to be the Monk.
    expect(shown(game, 'washerwoman')).toEqual(['monk', 's2,s4']);
    setHintPlayer(game, 'washerwoman', game.hints!.washerwoman!.targets[0] === 's2' ? 0 : 1, 's5', ALL, seededRng(1));
    expect(shown(game, 'washerwoman')).toEqual(['monk', 's4,s5']);
    expect(explainHint(game, 'washerwoman')).toEqual({ right: false, text: expect.stringMatching(/^False because you chose so\. Really, P[45] is the .* and P[45] is the /) });
    const { answer, card } = wake(game, 'washerwoman');
    expect([answer.role, [...answer.targets].sort()]).toEqual(['monk', ['s4', 's5']]);
    expect(card).toEqual({ kind: 'seats', lead: 'One of these two is the', role: 'monk', seats: ['s4', 's5'] });
  });

  it('stays false for a Drunk, whatever is picked, as long as something can still give way', () => {
    const game = dealt(['drunk', 'chef', 'monk', 'saint', 'poisoner', 'imp', 'empath'], 'washerwoman');
    for (let seed = 1; seed < 40; seed++) {
      rollHint(game, 'washerwoman', ALL, seededRng(seed));
      setHintRole(game, 'washerwoman', 'monk', ALL, seededRng(seed));
      expect(game.hints!.washerwoman!.targets).not.toContain('s2');
      expect(explainHint(game, 'washerwoman')!.text).toMatch(/^False on purpose, because P0 is the Drunk\. Really, /);
      rollHint(game, 'washerwoman', ALL, seededRng(seed));
      setHintPlayer(game, 'washerwoman', 0, 's1', ALL, seededRng(seed));
      expect(game.hints!.washerwoman!.role).not.toBe('chef');
    }
    // The storyteller may still tell them the truth.
    setHintRole(game, 'washerwoman', 'chef', ALL, seededRng(1));
    expect(shown(game, 'washerwoman')[0]).toBe('chef');
    expect(explainHint(game, 'washerwoman')!.text).toMatch(/^True, even though P0 is the Drunk\. P1 is the Chef\./);
  });

  it('can tell the Librarian that there are no Outsiders, and take it back by picking somebody', () => {
    const none = dealt(['librarian', 'chef', 'monk', 'virgin', 'poisoner', 'imp', 'empath']);
    expect(shown(none, 'librarian')).toEqual([null, '']);
    expect(explainHint(none, 'librarian')).toEqual({ right: true, text: 'True. There are no Outsiders in this game.' });
    expect(wake(none, 'librarian').answer).toMatchObject({ none: true, role: null, targets: [], truthful: true });

    const game = dealt(['librarian', 'chef', 'monk', 'saint', 'poisoner', 'imp', 'empath']);
    expect(game.hints!.librarian!.role).toBe('saint');
    setHintNone(game);
    expect(explainHint(game, 'librarian')).toEqual({ right: false, text: 'False because you chose so. Really, P3 is the Saint.' });
    const told = structuredClone(game);
    expect(wake(told, 'librarian').answer).toMatchObject({ none: true, truthful: false });
    setHintRole(game, 'librarian', 'saint', ALL, seededRng(1));
    expect(game.hints!.librarian!.targets).toContain('s3');
    expect(explainHint(game, 'librarian')!.right).toBe(true);
  });

  it('may count on a Spy or a Recluse who passes for something else', () => {
    const game = dealt(['investigator', 'washerwoman', 'spy', 'recluse', 'saint', 'imp', 'empath']);
    setHintPlayer(game, 'washerwoman', 0, 's2', ALL, seededRng(1));
    setHintPlayer(game, 'washerwoman', 1, 's5', ALL, seededRng(1));
    setHintRole(game, 'washerwoman', 'virgin', ALL, seededRng(1));
    expect(explainHint(game, 'washerwoman')!.text).toBe('True. P2 is the Spy, and passes for the Virgin here. P5, the Imp, is only there to confuse.');
    setHintPlayer(game, 'investigator', 0, 's3', ALL, seededRng(1));
    setHintPlayer(game, 'investigator', 1, 's6', ALL, seededRng(1));
    expect(explainHint(game, 'investigator')!.text).toMatch(/^True\. P3 is the Recluse, and passes for the .* here\./);
    // Whoever really has the character comes first.
    rollHint(game, 'washerwoman', ALL, seededRng(2));
    setHintRole(game, 'washerwoman', 'empath', ALL, seededRng(2));
    expect(game.hints!.washerwoman!.targets).toContain('s6');
  });

  it('misleads somebody who is poisoned in the night, unless the storyteller has picked it themselves', () => {
    const game = dealt(TABLE);
    const chance = structuredClone(game);
    expect(wake(chance, 'washerwoman', true).reason).toMatchObject({ right: false, text: expect.stringContaining('False on purpose, because P0 is poisoned.') });

    setHintRole(game, 'washerwoman', 'monk', ALL, seededRng(1));
    const { answer, reason } = wake(game, 'washerwoman', true);
    expect(answer.role).toBe('monk');
    expect(reason).toMatchObject({ right: true, text: expect.stringContaining('True, even though P0 is poisoned. P2 is the Monk.') });
  });

  it('is picked again when characters change hands and it is no longer right, and kept when it still is', () => {
    const game = dealt(TABLE);
    setHintRole(game, 'washerwoman', 'monk', ALL, seededRng(1));
    setHintPlayer(game, 'washerwoman', game.hints!.washerwoman!.targets[0] === 's2' ? 1 : 0, 's5', ALL, seededRng(1));
    const mine = structuredClone(game.hints!.washerwoman!);
    assignRole(game, 's6', 'saint', ALL, seededRng(1));
    expect(game.hints!.washerwoman).toEqual(mine);
    // Now the Monk and the Chef trade places.
    assignRole(game, 's1', 'monk', ALL, seededRng(1));
    expect(game.hints!.washerwoman!.chosen).toEqual({ role: false, targets: [] });
    expect(explainHint(game, 'washerwoman')!.right).toBe(true);
    // Somebody else is the Washerwoman, and is never one of the two themselves.
    assignRole(game, 's5', 'washerwoman', ALL, seededRng(1));
    expect(game.hints!.washerwoman!.targets).not.toContain('s5');
    // Nobody is.
    assignRole(game, 's5', 'virgin', ALL, seededRng(1));
    expect(game.hints!.washerwoman).toBeUndefined();
  });

  it('comes and goes with what the Drunk thinks', () => {
    const game = dealt(['drunk', 'chef', 'monk', 'virgin', 'poisoner', 'imp', 'empath'], 'soldier');
    expect(game.hints).toEqual({});
    setBelief(game, 's0', 'investigator', ALL, seededRng(1));
    expect(explainHint(game, 'investigator')!.right).toBe(false);
    setBelief(game, 's0', 'slayer', ALL, seededRng(1));
    expect(game.hints).toEqual({});
  });

  it('waits until everybody has a character', () => {
    const game = dealt(TABLE);
    game.seats[4]!.role = null;
    settleHints(game, ALL, seededRng(1));
    expect(game.hints).toEqual({});
  });

  it('is made up on the spot in a game that was saved before this existed', () => {
    const game = dealt(TABLE);
    game.stage = 'night';
    game.cycle = 1;
    delete game.hints;
    goToStep(game, 'washerwoman:s0', ALL, seededRng(5));
    expect(game.night.answers['washerwoman:s0']!.role).not.toBeNull();
  });

  it('keeps every single pick, and makes the best of the rest, in thousands of games', () => {
    let truths = 0;
    let lies = 0;
    for (let seed = 1; seed <= 1500; seed++) {
      const game = random(5 + (seed % 11), seed);
      const which = PAIR_ROLES.find((r) => hintSeat(game, r));
      if (!which) continue;
      const rng = seededRng(seed * 31);
      const self = hintSeat(game, which)!;
      const others = players(game).filter((s) => s.id !== self.id);
      const fixed: { role?: RoleId; players: string[] } = { players: [] };
      for (let turn = 0; turn < 3; turn++) {
        if (rng() < 0.4) {
          fixed.role = pick(ROLES.filter((r) => r.team === PAIRS[which] && r.id !== which), rng)!.id;
          setHintRole(game, which, fixed.role, ALL, rng);
        } else {
          const index = rng() < 0.5 ? 0 : 1;
          const { targets } = game.hints![which]!;
          const id = pick(others, rng)!.id;
          setHintPlayer(game, which, index, id, ALL, rng);
          // Whoever was in that place is free again, unless the two only traded places.
          const freed = targets[1 - index] === id && targets[index] ? undefined : targets[index];
          fixed.players = [...new Set([...fixed.players.filter((p) => p !== freed), id])];
        }
        const hint = game.hints![which]!;
        if (fixed.role) expect([seed, turn, hint.role]).toEqual([seed, turn, fixed.role]);
        for (const id of fixed.players) expect([seed, turn, hint.targets.includes(id)]).toEqual([seed, turn, true]);
        expect(new Set(hint.targets).size).toBe(2);
        expect(hint.targets).not.toContain(self.id);
        expect(teamOf(hint.role!)).toBe(PAIRS[which]);
        const { right } = explainHint(game, which)!;
        expect(right).toBe(hint.truthful);
        const wanted = self.role !== 'drunk';
        // After a single pick there is always a way to get it right, unless nobody has such a character.
        const possible = !wanted || others.some((s) => (fixed.role ? s.role === fixed.role : teamOf(s.role!) === PAIRS[which]));
        if (turn === 0 && possible) expect([seed, right]).toEqual([seed, wanted]);
        if (right) truths++;
        else lies++;
      }
      // And that is what they get to see.
      const mine = structuredClone(game.hints![which]!);
      expect(shown(game, which)).toEqual([mine.role, [...mine.targets].sort().join()]);
      expect(wake(game, which).answer).toMatchObject({ role: mine.role, targets: mine.targets, truthful: mine.truthful });
    }
    expect([truths > 1000, lies > 300]).toEqual([true, true]);
  });

  it('never reaches the public screen before it is shown', () => {
    const game = dealt(TABLE);
    const extras = { card: null, guide: '', tips: true, joinUrl: 'x', lesson: null, now: 0, tracks: [], tokenLabel: (kind: string) => kind };
    expect(JSON.stringify(toPublicState(game, defaultControls(), extras))).not.toMatch(/hint|truthful|monk|chef/i);
    expect(seatById(game, 's0')!.role).toBe('washerwoman');
  });
});
