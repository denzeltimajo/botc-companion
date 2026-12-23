import { describe, expect, it } from 'vitest';
import { assignRole, dealBag, fillBag, refreshBag, settleSecrets, startNight } from '../../src/game/game';
import { seededRng } from '../../src/game/random';
import { ROLES, alignmentOf, teamOf } from '../../src/game/roles';
import { baseCounts, bluffPool, checkBag, countTeams, expectedCounts, generateBag, missingFromPool, rolesInPlay } from '../../src/game/setup';
import { ROLE_IDS, type RoleId } from '../../src/game/types';
import { createGame, newSeat } from '../../src/game/game';
import { ALL, table } from './helpers';

describe('roles', () => {
  it('covers the 22 Trouble Brewing characters', () => {
    expect(ROLES).toHaveLength(22);
    expect(countTeams(ROLE_IDS)).toEqual({ townsfolk: 13, outsider: 4, minion: 4, demon: 1 });
  });

  it('gives every character a description and tips', () => {
    for (const role of ROLES) {
      expect(role.ability.length, role.id).toBeGreaterThan(20);
      expect(role.how.length, role.id).toBeGreaterThan(0);
      expect(role.tips.play.length + role.tips.facing.length, role.id).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('generateBag', () => {
  it('is always legal, for every table size', () => {
    for (let count = 5; count <= 15; count++) {
      expect(Object.values(baseCounts(count)).reduce((a, b) => a + b)).toBe(count);
      for (let seed = 0; seed < 400; seed++) {
        const bag = generateBag(count, ALL, seededRng(seed * 31 + count));
        expect(new Set(bag).size).toBe(count);
        expect(countTeams(bag)).toEqual(expectedCounts(count, bag));
        expect(checkBag(count, bag, ALL).ok).toBe(true);
      }
    }
  });

  it('uses every character sooner or later', () => {
    const seen = new Set<RoleId>();
    for (let seed = 0; seed < 300; seed++) generateBag(9, ALL, seededRng(seed)).forEach((id) => seen.add(id));
    expect(seen.size).toBe(22);
  });

  it('respects characters that are switched off', () => {
    const enabled = new Set<RoleId>([...ALL].filter((id) => !['spy', 'poisoner', 'drunk', 'chef'].includes(id)));
    for (let seed = 0; seed < 300; seed++) {
      const bag = generateBag(12, enabled, seededRng(seed));
      expect(bag.every((id) => enabled.has(id))).toBe(true);
      expect(bag).toHaveLength(12);
    }
  });

  it('leaves the Baron out when there are not enough Outsiders to add', () => {
    const enabled = new Set<RoleId>([...ALL].filter((id) => !['saint', 'recluse', 'butler'].includes(id)));
    for (let seed = 0; seed < 200; seed++) expect(generateBag(9, enabled, seededRng(seed))).not.toContain('baron');
  });

  it('says what is wrong with a bad bag', () => {
    const check = checkBag(7, ['chef', 'empath', 'imp'], ALL);
    expect(check.ok).toBe(false);
    expect(check.issues.join(' ')).toContain('4 more needed');
    expect(checkBag(5, ['chef', 'empath', 'monk', 'imp', 'spy'], new Set<RoleId>([...ALL].filter((id) => id !== 'chef'))).issues.join(' ')).toContain('Chef');
  });
});

describe('choosing who can be drawn', () => {
  const without = (...ids: RoleId[]) => new Set<RoleId>([...ALL].filter((id) => !ids.includes(id)));

  it('never draws a character that was left out, whatever is left out', () => {
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const pool = new Set<RoleId>(ROLE_IDS.filter((id) => id === 'imp' || rng() < 0.65));
      const count = 5 + (seed % 11);
      const bag = generateBag(count, pool, rng, { believable: ALL });
      expect(bag.every((id) => pool.has(id))).toBe(true);
      expect(new Set(bag).size).toBe(bag.length);
      // A standard bag whenever there is enough to draw from, and otherwise a plain list of what to allow.
      expect(checkBag(count, bag, ALL).ok).toBe(missingFromPool(count, bag, pool).length === 0);
    }
  });

  it('draws exactly the chosen characters when only that many are allowed', () => {
    const chosen: RoleId[] = ['chef', 'empath', 'monk', 'virgin', 'slayer', 'drunk', 'saint', 'spy', 'imp'];
    for (let seed = 0; seed < 50; seed++) expect(generateBag(9, new Set(chosen), seededRng(seed), { believable: ALL }).sort()).toEqual([...chosen].sort());
  });

  it('swaps out one character and leaves the rest of the bag alone', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = seededRng(seed);
      const bag = generateBag(9, ALL, rng);
      const target = bag.find((id) => teamOf(id) === 'townsfolk')!;
      const next = generateBag(9, without(target), rng, { keep: bag });
      expect(next).not.toContain(target);
      expect(next.filter((id) => bag.includes(id))).toHaveLength(8);
      expect(checkBag(9, next, ALL).ok).toBe(true);
      // Allowing something else afterwards changes nothing.
      expect(generateBag(9, ALL, rng, { keep: next }).sort()).toEqual([...next].sort());
    }
  });

  it('stays legal when the Baron is taken out', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = seededRng(seed);
      const bag = generateBag(8, ALL, rng);
      if (!bag.includes('baron')) continue;
      const next = generateBag(8, without('baron'), rng, { keep: bag });
      expect(checkBag(8, next, ALL).ok).toBe(true);
      expect(countTeams(next).outsider).toBe(1);
    }
  });

  it('settles at once, so a page that keeps the bag in line never goes round in circles', () => {
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const pool = new Set<RoleId>(ROLE_IDS.filter((id) => id === 'imp' || rng() < 0.2 + (seed % 9) / 10));
      const game = createGame(Array.from({ length: 5 + (seed % 11) }, (_, i) => newSeat('player', `P${i}`)));
      if (seed % 2) fillBag(game, ALL, ALL, rng);
      refreshBag(game, pool, ALL, rng);
      const settled = [...game.bag];
      expect(settled.every((id) => pool.has(id))).toBe(true);
      for (let again = 0; again < 4; again++) refreshBag(game, pool, ALL, rng);
      expect(game.bag).toEqual(settled);
    }
  });

  it('says what to allow, team by team', () => {
    const say = (count: number, ...pool: RoleId[]) => {
      const set = new Set<RoleId>([...pool, 'imp']);
      return missingFromPool(count, generateBag(count, set, seededRng(1), { believable: ALL }), set);
    };
    expect(say(5, 'chef', 'empath', 'monk', 'spy')).toEqual([]);
    expect(say(5, 'chef', 'spy')).toEqual(['Allow 2 more Townsfolk.']);
    expect(say(6, 'chef', 'empath', 'monk', 'virgin', 'spy')).toEqual(['Allow 1 more Outsider for a standard game.']);
    expect(say(5, 'chef', 'empath', 'monk')).toEqual(['Allow 1 more Minion.']);
  });

  it('never finishes or clears a real bag that is being recorded by hand', () => {
    const rng = seededRng(4);
    const game = createGame(Array.from({ length: 7 }, (_, i) => newSeat('player', `P${i}`)));
    assignRole(game, game.seats[0]!.id, 'chef', ALL, rng);
    assignRole(game, game.seats[1]!.id, 'drunk', ALL, rng);
    refreshBag(game, without('chef'), ALL, rng);
    expect(game.seats.map((s) => s.role)).toEqual(['chef', 'drunk', null, null, null, null, null]);
    // Complete, though not a standard bag: two Outsiders where there should be none.
    (['saint', 'monk', 'virgin', 'spy', 'imp'] as const).forEach((role, i) => assignRole(game, game.seats[i + 2]!.id, role, ALL, rng));
    refreshBag(game, without('mayor'), ALL, rng);
    expect(game.seats.map((s) => s.role)).toEqual(['chef', 'drunk', 'saint', 'monk', 'virgin', 'spy', 'imp']);
  });

  it('takes back dealt characters only when the bag really changed', () => {
    const rng = seededRng(9);
    const game = createGame(Array.from({ length: 7 }, (_, i) => newSeat('player', `P${i}`)));
    fillBag(game, ALL, ALL, rng);
    dealBag(game, ALL, rng);
    const dealt = game.seats.map((s) => s.role);
    refreshBag(game, ALL, ALL, rng);
    refreshBag(game, without(...ROLE_IDS.filter((id) => !dealt.includes(id))), ALL, rng);
    expect(game.seats.map((s) => s.role)).toEqual(dealt);
    const townsfolk = dealt.find((id) => teamOf(id!) === 'townsfolk')!;
    refreshBag(game, without(townsfolk), ALL, rng);
    expect(game.bag).not.toContain(townsfolk);
    expect(game.seats.every((s) => s.role === null && s.tokens.length === 0)).toBe(true);
  });
});

describe('dealing', () => {
  it('settles the Drunk, the red herring and the bluffs without contradictions', () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = seededRng(seed);
      const game = createGame(Array.from({ length: 5 + (seed % 11) }, (_, i) => newSeat('player', `P${i}`)));
      game.bag = generateBag(game.seats.length, ALL, rng);
      dealBag(game, ALL, rng);
      const inPlay = rolesInPlay(game);
      expect([...inPlay].sort()).toEqual([...game.bag].sort());

      for (const seat of game.seats) {
        if (seat.role === 'drunk') {
          expect(teamOf(seat.believes!)).toBe('townsfolk');
          expect(inPlay).not.toContain(seat.believes);
        } else expect(seat.believes).toBeNull();
      }

      const herrings = game.seats.filter((s) => s.tokens.some((t) => t.kind === 'herring'));
      expect(herrings).toHaveLength(inPlay.includes('fortuneteller') ? 1 : 0);
      for (const seat of herrings) expect(alignmentOf(seat.role!)).toBe('good');

      expect(game.bluffs).toHaveLength(3);
      for (const id of game.bluffs) {
        expect(alignmentOf(id)).toBe('good');
        expect(inPlay).not.toContain(id);
        expect(game.seats.map((s) => s.believes)).not.toContain(id);
      }
    }
  });

  it('keeps valid secrets when nothing forced a change', () => {
    const rng = seededRng(4);
    const game = table('fortuneteller', 'drunk', 'chef', 'monk', 'empath', 'spy', 'imp');
    settleSecrets(game, ALL, rng);
    const before = JSON.stringify([game.bluffs, game.seats.map((s) => [s.believes, s.tokens.length])]);
    settleSecrets(game, ALL, rng);
    startNight(game, ALL, rng);
    expect(JSON.stringify([game.bluffs, game.seats.map((s) => [s.believes, s.tokens.length])])).toBe(before);
    expect(bluffPool(game, ALL)).not.toContain('drunk');
  });
});
