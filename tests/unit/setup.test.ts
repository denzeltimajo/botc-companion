import { describe, expect, it } from 'vitest';
import { dealBag, settleSecrets, startNight } from '../../src/game/game';
import { seededRng } from '../../src/game/random';
import { ROLES, alignmentOf, teamOf } from '../../src/game/roles';
import { baseCounts, bluffPool, checkBag, countTeams, expectedCounts, generateBag, rolesInPlay } from '../../src/game/setup';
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
