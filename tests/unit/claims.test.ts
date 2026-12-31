import { describe, expect, it } from 'vitest';
import { dropName, freeName, isFree, lookUp, pickName, pruneClaims, seatOf, viewFor, type Claims } from '../../src/game/claims';
import { assignRole, commitTold, createGame, dealBag, dealRest, fillBag, markTold, newSeat, rematch, removeSeat, setBelief, startNight, takeAllBack, toggleInBag } from '../../src/game/game';
import { seededRng } from '../../src/game/random';
import { ROLES } from '../../src/game/roles';
import { actingRole, knowsCharacter, players, seatById } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import type { Game } from '../../src/game/types';
import { ALL, LISTS, seat, table } from './helpers';

const guide = { roles: ROLES.map((r) => r.id), tips: true, notes: true };
const view = (game: Game, claims: Claims, device: string, again = true) => viewFor(game, claims, device, { again, guide });
const freeNames = (game: Game, claims: Claims, device: string) => view(game, claims, device).names.filter((n) => n.free).map((n) => n.id);

const setup = () => {
  const game = table('chef', 'drunk', null, 'poisoner', 'imp', 'saint');
  seat(game, 1).believes = 'empath';
  return game;
};

/** What a phone does: take a name, ask for the character, and report that it is on screen. */
function look(game: Game, claims: Claims, device: string, seatId: string): Claims {
  const picked = pickName(game, claims, device, seatId)!;
  const answer = lookUp(game, picked, device, false)!;
  commitTold(game, seatId, answer.role);
  return answer.claims;
}

describe('taking a name', () => {
  it('offers every player once characters are dealt, and no gaps', () => {
    const game = setup();
    expect(view(game, {}, 'a').names.map((n) => n.id)).toEqual(['s0', 's1', 's3', 's4', 's5']);
    expect(freeNames(game, {}, 'a')).toHaveLength(5);
    seat(game, 4).role = null;
    expect(view(game, {}, 'a')).toMatchObject({ dealt: false, names: [] });
  });

  it('keeps a picked name from everyone else at once', () => {
    const game = setup();
    const claims = pickName(game, {}, 'a', 's0')!;
    expect(pickName(game, claims, 'b', 's0')).toBeNull();
    expect(freeNames(game, claims, 'b')).toEqual(['s1', 's3', 's4', 's5']);
    expect(view(game, claims, 'a')).toMatchObject({ you: { name: 'P0', waiting: true }, names: [] });
  });

  it('lets a phone change its mind until it has seen a character, and never after', () => {
    const game = setup();
    let claims = pickName(game, {}, 'a', 's0')!;
    claims = pickName(game, claims, 'a', 's5')!;
    expect(Object.keys(claims)).toEqual(['s5']);
    claims = dropName(claims, 'a');
    expect(claims).toEqual({});

    claims = look(game, claims, 'a', 's0');
    expect(pickName(game, claims, 'a', 's3')).toBeNull();
    expect(dropName(claims, 'a')).toBe(claims);
    expect(seatOf(claims, 'a')).toBe('s0');
  });

  it('closes a name for good once its character has been seen, by phone or by hand', () => {
    const game = setup();
    const claims = look(game, {}, 'a', 's0');
    markTold(game, 's3');
    for (const id of ['s0', 's3']) {
      expect(isFree(game, claims, id)).toBe(false);
      expect(pickName(game, claims, 'b', id)).toBeNull();
    }
    startNight(game, ALL, seededRng(1));
    expect(freeNames(game, claims, 'b')).toEqual(['s1', 's4', 's5']);
  });

  it('locks a phone to its name as soon as a character is sent, even if it never reports back', () => {
    const game = setup();
    const { claims, role } = lookUp(game, pickName(game, {}, 'a', 's4')!, 'a', false)!;
    expect(role).toBe('imp');
    expect(pickName(game, claims, 'a', 's5')).toBeNull();
    expect(pickName(game, claims, 'b', 's4')).toBeNull();
    // It can still ask again, because as far as anyone knows nothing was seen.
    expect(lookUp(game, claims, 'a', false)?.role).toBe('imp');
  });
});

describe('seeing a character', () => {
  it('sends a phone its own character and nothing else', () => {
    const game = setup();
    expect(lookUp(game, {}, 'a', true)).toBeNull();
    const claims = pickName(game, {}, 'a', 's1')!;
    // The Drunk is told who they think they are.
    expect(lookUp(game, claims, 'a', false)?.role).toBe('empath');
    expect(lookUp(game, claims, 'b', true)).toBeNull();
  });

  it('shows it again only while the storyteller allows it', () => {
    const game = setup();
    const claims = look(game, {}, 'a', 's5');
    expect(view(game, claims, 'a')).toMatchObject({ again: true, you: { waiting: false } });
    expect(lookUp(game, claims, 'a', true)?.role).toBe('saint');
    expect(view(game, claims, 'a', false).again).toBe(false);
    expect(lookUp(game, claims, 'a', false)).toBeNull();
  });

  it('never tells a phone about a change in the middle of a game before the storyteller does', () => {
    const game = setup();
    const claims = look(game, {}, 'a', 's3');
    startNight(game, ALL, seededRng(1));
    // The Imp passes the role to the Poisoner.
    seat(game, 3).role = 'imp';
    expect(view(game, claims, 'a').you?.waiting).toBe(false);
    expect(lookUp(game, claims, 'a', true)?.role).toBe('poisoner');
    markTold(game, 's3');
    expect(lookUp(game, claims, 'a', true)?.role).toBe('imp');
  });

  it('has a new character ready on the same phones after a new deal, a swap or a rematch', () => {
    const game = setup();
    let claims = look(game, {}, 'a', 's0');
    claims = look(game, claims, 'b', 's5');
    assignRole(game, 's0', 'monk', ALL, seededRng(1));
    expect(view(game, claims, 'a').you?.waiting).toBe(true);
    expect(view(game, claims, 'b').you?.waiting).toBe(false);
    game.mayLook = true;
    expect(lookUp(game, claims, 'a', false)?.role).toBe('monk');

    dealBag(game, ALL, ALL, seededRng(5));
    game.mayLook = true;
    for (const device of ['a', 'b']) {
      const held = seatById(game, seatOf(claims, device))!;
      expect(view(game, claims, device).you?.waiting).toBe(true);
      expect(lookUp(game, claims, device, false)?.role).toBe(actingRole(held));
    }

    const next = rematch(game);
    expect(pruneClaims(next, claims)).toBe(claims);
    expect(view(next, claims, 'a')).toMatchObject({ dealt: false, you: { name: 'P0', waiting: false }, names: [] });
  });

  it('shows nobody a character while the storyteller is still giving them out', () => {
    const game = setup();
    const claims = pickName(game, {}, 'a', 's0')!;
    assignRole(game, 's5', null, ALL, seededRng(1));
    expect(view(game, claims, 'a')).toMatchObject({ dealt: false });
    expect(lookUp(game, claims, 'a', true)).toBeNull();
    dealRest(game, ALL, ALL, seededRng(1));
    expect(view(game, claims, 'a')).toMatchObject({ dealt: false });
    expect(lookUp(game, claims, 'a', true)).toBeNull();
    game.mayLook = true;
    expect(view(game, claims, 'a')).toMatchObject({ dealt: true, you: { waiting: true } });
    expect(lookUp(game, claims, 'a', true)?.role).toBe('chef');
  });

  it('waits for the storyteller, who may still have something to decide', () => {
    const game = setup();
    game.mayLook = false;
    expect(view(game, {}, 'a')).toMatchObject({ dealt: false, you: null, names: [] });
    game.mayLook = true;
    const claims = pickName(game, {}, 'a', 's1')!;
    // Stopped once more, with a phone that is just about to look.
    game.mayLook = false;
    expect(view(game, claims, 'a')).toMatchObject({ dealt: false, you: { name: 'P1' } });
    expect(lookUp(game, claims, 'a', true)).toBeNull();
    setBelief(game, 's1', 'slayer', ALL, seededRng(1));
    expect(lookUp(game, claims, 'a', true)).toBeNull();
    game.mayLook = true;
    expect(lookUp(game, claims, 'a', false)?.role).toBe('slayer');
  });

  it('closes again whenever characters change hands, and never for a choice that changes nobody else’s', () => {
    const closes = (change: (game: Game) => void) => {
      const game = setup();
      change(game);
      return !game.mayLook;
    };
    const rng = seededRng(3);
    expect(closes((g) => dealBag(g, ALL, ALL, rng))).toBe(true);
    expect(closes((g) => takeAllBack(g))).toBe(true);
    expect(closes((g) => assignRole(g, 's0', 'imp', ALL, rng))).toBe(true);
    expect(closes((g) => assignRole(g, 's0', null, ALL, rng))).toBe(true);
    // Theirs already: only marked as chosen on purpose.
    expect(closes((g) => assignRole(g, 's0', 'chef', ALL, rng))).toBe(false);
    expect(closes((g) => setBelief(g, 's1', 'mayor', ALL, rng))).toBe(false);
    expect(closes((g) => removeSeat(g, 's0'))).toBe(false);
    expect(rematch(setup()).mayLook).toBe(false);
  });

  it('is open to everybody from the first night on', () => {
    const game = setup();
    game.mayLook = false;
    startNight(game, ALL, seededRng(1));
    const claims = pickName(game, {}, 'late', 's4')!;
    expect(lookUp(game, claims, 'late', false)?.role).toBe('imp');
  });

  it('leaves everyone who knows their character in the guide while someone else’s is changed', () => {
    const game = setup();
    let claims = look(game, {}, 'a', 's0');
    claims = look(game, claims, 'b', 's5');
    assignRole(game, 's5', null, ALL, seededRng(1));
    expect(view(game, claims, 'a')).toMatchObject({ dealt: true, again: true, you: { waiting: false } });
    expect(lookUp(game, claims, 'a', true)?.role).toBe('chef');
    // The one it was taken from waits for the next, and cannot look the old one up.
    expect(view(game, claims, 'b')).toMatchObject({ dealt: false, again: false, you: { waiting: false } });
    expect(lookUp(game, claims, 'b', true)).toBeNull();
  });

  it('does not take a report about an old character for a new one', () => {
    const game = setup();
    const claims = pickName(game, {}, 'a', 's0')!;
    const { role } = lookUp(game, claims, 'a', false)!;
    assignRole(game, 's0', 'monk', ALL, seededRng(1));
    commitTold(game, 's0', role);
    expect(view(game, claims, 'a').you?.waiting).toBe(true);
  });
});

describe('names for the notepad', () => {
  const told = (game: Game, claims: Claims, device: string, notes = true) => viewFor(game, claims, device, { again: true, guide: { ...guide, notes } }).players;

  it('are those of everybody at the table, in seat order, for a phone that belongs to one of them', () => {
    const game = setup();
    const claims = pickName(game, {}, 'a', 's3')!;
    expect(told(game, claims, 'a')).toEqual(['P0', 'P1', 'P3', 'P4', 'P5']);
    expect(told(game, claims, 'stranger')).toEqual([]);
    game.seats[0]!.name = 'Ana';
    game.seats[1]!.name = ' ';
    expect(told(game, claims, 'a')).toEqual(['Ana', 'Seat 2', 'P3', 'P4', 'P5']);
  });

  it('are nobody’s business without one', () => {
    const game = setup();
    expect(told(game, pickName(game, {}, 'a', 's3')!, 'a', false)).toEqual([]);
  });
});

describe('the storyteller’s side', () => {
  it('can free a name that the wrong person took', () => {
    const game = setup();
    let claims = look(game, {}, 'a', 's0');
    claims = freeName(claims, 's0');
    seat(game, 0).told = null;
    expect(view(game, claims, 'a').you).toBeNull();
    expect(freeNames(game, claims, 'b')).toContain('s0');
  });

  it('forgets a claim when its seat is removed', () => {
    const game = setup();
    const claims = look(game, {}, 'a', 's0');
    removeSeat(game, 's0');
    expect(pruneClaims(game, claims)).toEqual({});
  });
});

describe('what reaches players’ phones', () => {
  const ANY_CHARACTER = new RegExp(ROLES.flatMap((r) => [r.id, r.name]).join('|'), 'i');

  it('never holds a character, whoever joins, looks or leaves, and in whatever order', () => {
    const leaks: string[] = [];
    for (let seed = 0; seed < 80; seed++) {
      const rng = seededRng(seed);
      const list = LISTS[seed % LISTS.length]!;
      const count = 5 + (seed % 11);
      const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `Player ${i}`), id: `s${i}` })));
      game.bag = generateBag(count, list, rng);
      dealBag(game, list, list, rng);
      game.mayLook = true;
      const devices = Array.from({ length: count + 3 }, (_, i) => `d${i}`);
      const saw = new Map<string, Set<string>>();
      let claims: Claims = {};
      for (let turn = 0; turn < 160; turn++) {
        const device = devices[Math.floor(rng() * devices.length)]!;
        const target = `s${Math.floor(rng() * count)}`;
        const roll = rng();
        if (roll < 0.45) claims = pickName(game, claims, device, target) ?? claims;
        else if (roll < 0.6) claims = dropName(claims, device);
        else {
          const answer = lookUp(game, claims, device, rng() < 0.5);
          if (answer) {
            claims = answer.claims;
            const held = seatOf(claims, device)!;
            expect(answer.role).toBe(actingRole(seatById(game, held)!));
            // Nobody finds out that they are not who they think they are.
            expect(['drunk', 'lunatic', 'marionette']).not.toContain(answer.role);
            commitTold(game, held, answer.role);
            saw.set(device, (saw.get(device) ?? new Set()).add(held));
          }
        }
        for (const d of devices) {
          const text = JSON.stringify(view(game, claims, d));
          if (ANY_CHARACTER.test(text)) leaks.push(text);
        }
      }
      expect(leaks).toEqual([]);
      // One phone, one player. One player, one phone.
      expect([...saw.values()].every((seats) => seats.size === 1)).toBe(true);
      const seats = [...saw.values()].flatMap((s) => [...s]);
      expect(new Set(seats).size).toBe(seats.length);
      expect(players(game).filter((s) => s.told !== null).map((s) => s.id).sort()).toEqual(seats.sort());
    }
  });

  it('only ever shows a character that is final, however much the storyteller moves them around', () => {
    let looks = 0;
    for (let seed = 0; seed < 80; seed++) {
      const rng = seededRng(seed);
      const list = LISTS[seed % LISTS.length]!;
      const count = 5 + (seed % 11);
      const some = <T>(from: readonly T[]) => from[Math.floor(rng() * from.length)]!;
      const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `Player ${i}`), id: `s${i}` })));
      const devices = Array.from({ length: count }, (_, i) => `d${i}`);
      let claims: Claims = {};
      for (let turn = 0; turn < 200; turn++) {
        const target = `s${Math.floor(rng() * count)}`;
        const roll = rng();
        if (roll < 0.05) assignRole(game, target, rng() < 0.3 ? null : some([...list]), list, rng);
        else if (roll < 0.065) toggleInBag(game, some([...list]), list);
        else if (roll < 0.075) fillBag(game, list, list, rng, game.picked);
        else if (roll < 0.08) takeAllBack(game);
        else if (roll < 0.16) dealRest(game, list, list, rng);
        else if (roll < 0.32) game.mayLook = rng() < 0.85;
        else if (roll < 0.6) claims = pickName(game, claims, some(devices), target) ?? claims;
        else {
          const device = some(devices);
          const answer = lookUp(game, claims, device, rng() < 0.5);
          if (answer) {
            looks++;
            claims = answer.claims;
            const held = seatById(game, seatOf(claims, device))!;
            expect(answer.role).toBe(actingRole(held));
            expect(['drunk', 'lunatic', 'marionette']).not.toContain(answer.role);
            if (!knowsCharacter(held)) expect(game.mayLook && players(game).every((s) => s.role !== null)).toBe(true);
            commitTold(game, held.id, answer.role);
          }
        }
        for (const device of devices) {
          const seen = view(game, claims, device);
          expect(JSON.stringify(seen)).not.toMatch(ANY_CHARACTER);
          const held = seatById(game, seatOf(claims, device));
          if (held && knowsCharacter(held)) expect(seen).toMatchObject({ dealt: true, you: { waiting: false } });
        }
      }
    }
    expect(looks).toBeGreaterThan(1000);
  });
});
