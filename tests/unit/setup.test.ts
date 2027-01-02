import { describe, expect, it } from 'vitest';
import { assignRole, dealBag, dealRest, fillBag, handPicked, keepTold, markTold, removeSeat, setBelief, setBluff, settleSecrets, startNight, takeAllBack, toggleInBag } from '../../src/game/game';
import { seededRng, type Rng } from '../../src/game/random';
import { ROLES, alignmentOf, teamOf } from '../../src/game/roles';
import { baseCounts, bluffPool, checkBag, countTeams, drawRunsDry, expectedCounts, generateBag, rolesInPlay } from '../../src/game/setup';
import { BMR_IDS, TB_IDS, type Game, type RoleId } from '../../src/game/types';
import { createGame, newSeat, shuffleSeats } from '../../src/game/game';
import { ALL, seat, table } from './helpers';

describe('roles', () => {
  it('covers all 22 characters of Trouble Brewing, all 25 of Bad Moon Rising, and eleven more', () => {
    // The order counts, because the links of players’ guides that are out there depend on it.
    expect(ROLES.map((r) => r.id)).toEqual([...TB_IDS, ...BMR_IDS, 'ogre', 'boffin', 'marionette', 'clockmaker', 'artist', 'sage', 'klutz', 'dreamer', 'oracle', 'savant', 'philosopher']);
    expect(countTeams(TB_IDS)).toEqual({ townsfolk: 13, outsider: 4, minion: 4, demon: 1 });
    expect(countTeams(BMR_IDS)).toEqual({ townsfolk: 13, outsider: 4, minion: 4, demon: 4 });
  });

  it('gives every character a description and tips', () => {
    for (const role of ROLES) {
      expect(role.ability.length, role.id).toBeGreaterThan(20);
      expect(role.how.length, role.id).toBeGreaterThan(0);
      expect(role.tips.play.length + role.tips.facing.length, role.id).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('shuffling the seats', () => {
  /** `o` is somebody, and `.` is a gap. */
  const seats = (plan: string) => [...plan].map((c, i) => ({ ...newSeat(c === '.' ? 'empty' : 'player', c === '.' ? '' : `P${i}`), id: `s${i}` }));
  const shuffled = (plan: string, seed: number) => {
    const game = createGame(seats(plan));
    shuffleSeats(game, seededRng(seed));
    return game.seats;
  };

  it('never moves a gap, wherever it is and however many there are', () => {
    for (const plan of ['oo.ooooo', '.oooooo', 'ooooooo.', 'oo..ooo.o', '.o.o.o.o.o', 'ooooo', 'o.', '...', ''])
      for (let seed = 0; seed < 200; seed++) {
        const now = shuffled(plan, seed);
        expect(now.map((s) => (s.kind === 'empty' ? '.' : 'o')).join('')).toBe(plan);
        // Not even with another gap. And nobody is lost, or there twice.
        expect(now.flatMap((s, i) => (s.kind === 'empty' ? [[s.id, i]] : []))).toEqual([...plan].flatMap((c, i) => (c === '.' ? [[`s${i}`, i]] : [])));
        expect(now.map((s) => s.id).sort()).toEqual(seats(plan).map((s) => s.id).sort());
      }
  });

  it('lets every player end up in every other place', () => {
    const plan = 'oo.oo.o';
    const places = [...plan].flatMap((c, i) => (c === 'o' ? [i] : []));
    const seen = new Set<string>();
    for (let seed = 0; seed < 300; seed++) shuffled(plan, seed).forEach((s, i) => s.kind === 'player' && seen.add(`${s.id} in ${i}`));
    expect(seen.size).toBe(places.length ** 2);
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
    expect(check.missing).toBe(4);
    expect(checkBag(5, ['chef', 'empath', 'monk', 'imp', 'spy'], new Set<RoleId>([...ALL].filter((id) => id !== 'chef'))).issues.join(' ')).toContain('Chef');
  });
});

describe('drawing around what was picked by hand', () => {
  const some = (rng: Rng, share: number) => TB_IDS.filter((id) => id === 'imp' || rng() < share);

  it('never draws a character that a draw may not use, and says when it runs dry', () => {
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const pool = new Set<RoleId>(some(rng, 0.3 + (seed % 7) / 10));
      const count = 5 + (seed % 11);
      const bag = generateBag(count, pool, rng, { believable: ALL });
      expect(bag.every((id) => pool.has(id))).toBe(true);
      expect(new Set(bag).size).toBe(bag.length);
      expect(drawRunsDry(count, bag, pool)).toBe(bag.length < count);
    }
  });

  it('keeps every pick, and still makes a standard game whenever the picks allow one', () => {
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const count = 5 + (seed % 11);
      // Part of a standard game, so one can always be completed from it.
      const chosen = generateBag(count, ALL, rng).filter((id) => id === 'baron' || (id !== 'imp' && rng() < 0.5));
      const bag = generateBag(count, ALL, rng, { chosen });
      expect(bag).toEqual(expect.arrayContaining(chosen));
      expect(checkBag(count, bag, ALL).issues).toEqual([]);
    }
  });

  it('works around any picks at all, however odd', () => {
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const count = 5 + (seed % 11);
      const chosen = some(rng, rng()).filter((id) => id !== 'imp');
      const bag = generateBag(count, ALL, rng, { chosen });
      expect(bag).toEqual(expect.arrayContaining([...chosen, 'imp']));
      expect(bag).toHaveLength(Math.max(count, chosen.length + 1));
      expect(new Set(bag).size).toBe(bag.length);
    }
  });

  it('does not draw a Baron whose Outsiders would no longer fit', () => {
    const chosen: RoleId[] = ['chef', 'empath', 'monk', 'virgin', 'slayer'];
    for (let seed = 0; seed < 300; seed++) expect(generateBag(8, ALL, seededRng(seed), { chosen })).not.toContain('baron');
  });

  it('makes room for the Outsiders when the Baron was picked', () => {
    for (let seed = 0; seed < 100; seed++) expect(countTeams(generateBag(8, ALL, seededRng(seed), { chosen: ['baron'] }))).toEqual({ townsfolk: 3, outsider: 3, minion: 1, demon: 1 });
  });

  it('explains a game that is not standard, without calling it wrong', () => {
    const odd = checkBag(6, ['chef', 'empath', 'spy', 'poisoner', 'saint', 'imp'], ALL);
    expect(odd.issues).toEqual(['A standard game for 6 has 3 Townsfolk, 1 Outsider and 1 Minion. Yours is different, which is fine if you want it that way.']);
    expect(checkBag(5, ['chef', 'empath', 'monk', 'virgin', 'spy', 'imp'], ALL).issues[0]).toBe('1 too many for this table. Tap one to take it out.');
  });
});

describe('a players’ guide without the characters that are left out', () => {
  const bag: RoleId[] = ['chef', 'empath', 'monk', 'virgin', 'mayor', 'spy', 'imp'];
  const only = (...more: RoleId[]) => new Set<RoleId>([...bag, ...more]);
  const warning = (enabled: ReadonlySet<RoleId>, cast = bag) => checkBag(cast.length, cast, enabled).issues.filter((issue) => /The Demon is shown/.test(issue));

  it('says so when it lists too few characters for the Demon to hide behind', () => {
    expect(warning(only('soldier', 'saint', 'butler'))).toEqual([]);
    expect(warning(only('soldier', 'saint'))[0]).toContain('only 2 good characters left that nobody holds');
    expect(warning(only('soldier', 'drunk', 'baron'))[0]).toContain('only 1 good character left');
    expect(warning(only())[0]).toContain('no good character left');
    expect(warning(ALL)).toEqual([]);
  });

  it('does not matter at a small table, where the Demon learns nothing', () => {
    expect(warning(new Set<RoleId>(['chef', 'empath', 'monk', 'spy', 'imp']), ['chef', 'empath', 'monk', 'spy', 'imp'])).toEqual([]);
  });
});

describe('the bag and the people at the table', () => {
  const setup = (count = 7, seed = 3) => {
    const rng = seededRng(seed);
    const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `P${i}`), id: `s${i}` })));
    return { game, rng };
  };
  const held = (game: Game) => game.seats.map((s) => s.role);

  it('puts in and takes out exactly the character that was tapped', () => {
    const { game } = setup();
    for (const id of ['chef', 'spy', 'imp', 'saint'] as const) toggleInBag(game, id, ALL);
    expect(new Set(game.bag)).toEqual(new Set(['imp', 'chef', 'spy', 'saint']));
    expect(game.picked).toEqual(['chef', 'spy', 'saint']);
    toggleInBag(game, 'spy', ALL);
    expect(new Set(game.bag)).toEqual(new Set(['imp', 'chef', 'saint']));
    expect(game.picked).toEqual(['chef', 'saint']);
  });

  it('redraws everything except the picks', () => {
    const { game, rng } = setup(9);
    toggleInBag(game, 'spy', ALL);
    toggleInBag(game, 'drunk', ALL);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      fillBag(game, ALL, ALL, rng, game.picked);
      expect(game.bag).toHaveLength(9);
      expect(game.bag).toEqual(expect.arrayContaining(['spy', 'drunk', 'imp']));
      expect(game.picked).toEqual(['spy', 'drunk']);
      seen.add([...game.bag].sort().join());
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it('only takes a character from the player who held it', () => {
    const { game, rng } = setup();
    fillBag(game, ALL, ALL, rng);
    dealBag(game, ALL, ALL, rng);
    const before = held(game);
    const at = before.findIndex((id) => teamOf(id!) === 'townsfolk');
    markTold(game, `s${at}`);
    toggleInBag(game, before[at]!, ALL);
    expect(held(game)).toEqual(before.map((id, i) => (i === at ? null : id)));
    expect(game.seats[at]).toMatchObject({ told: null, tokens: [] });
  });

  it('gives chosen characters to chosen players, and deals only the rest', () => {
    for (let seed = 0; seed < 200; seed++) {
      const { game, rng } = setup(9, seed);
      fillBag(game, ALL, ALL, rng);
      const minion = game.bag.find((id) => teamOf(id) === 'minion')!;
      assignRole(game, 's4', 'imp', ALL, rng);
      assignRole(game, 's0', minion, ALL, rng);
      expect(held(game).filter((id) => id !== null)).toHaveLength(2);
      expect(game.bag).toHaveLength(9);
      dealRest(game, ALL, ALL, rng);
      expect(held(game)[4]).toBe('imp');
      expect(held(game)[0]).toBe(minion);
      expect([...held(game)].sort()).toEqual([...game.bag].sort());
    }
  });

  it('deals the others again around the players who were given theirs by hand', () => {
    const { game, rng } = setup(9);
    fillBag(game, ALL, ALL, rng);
    assignRole(game, 's4', 'imp', ALL, rng);
    dealRest(game, ALL, ALL, rng);
    markTold(game, 's4');
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      dealBag(game, ALL, ALL, rng);
      expect(game.seats[4]).toMatchObject({ role: 'imp', given: true, told: 'imp' });
      expect(game.seats.filter((s) => s.given)).toHaveLength(1);
      expect([...held(game)].sort()).toEqual([...game.bag].sort());
      seen.add(held(game).join());
    }
    expect(seen.size).toBeGreaterThan(30);
  });

  it('never draws away a character that was given to someone by hand', () => {
    const { game, rng } = setup(9);
    fillBag(game, ALL, ALL, rng);
    const drawn = game.bag.find((id) => teamOf(id) === 'townsfolk')!;
    assignRole(game, 's2', drawn, ALL, rng);
    expect(handPicked(game)).toEqual([drawn]);
    for (let i = 0; i < 40; i++) {
      fillBag(game, ALL, ALL, rng, handPicked(game));
      expect(held(game)[2]).toBe(drawn);
    }
    // Taken back, it is an ordinary drawn character again.
    assignRole(game, 's2', null, ALL, rng);
    expect(handPicked(game)).toEqual([]);
  });

  it('deals a whole game around one choice, with nothing picked beforehand', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { game, rng } = setup(8, seed);
      assignRole(game, 's6', 'baron', ALL, rng);
      dealRest(game, ALL, ALL, rng);
      expect(held(game)[6]).toBe('baron');
      expect(checkBag(8, held(game) as RoleId[], ALL).issues).toEqual([]);
    }
  });

  it('keeps a hand-given mark with the player it was made for', () => {
    const { game, rng } = setup(5);
    (['chef', 'empath', 'monk', 'spy', 'imp'] as const).forEach((id) => toggleInBag(game, id, ALL));
    dealRest(game, ALL, ALL, rng);
    const [a, b] = [game.seats[0]!, game.seats[1]!];
    assignRole(game, 's0', b.role, ALL, rng);
    expect([a.given, b.given]).toEqual([true, false]);
    assignRole(game, 's1', b.role, ALL, rng);
    expect(b.given).toBe(true);
    // Taking a character from someone while having none leaves them without, and without a mark.
    assignRole(game, 's0', null, ALL, rng);
    assignRole(game, 's0', b.role, ALL, rng);
    expect(b).toMatchObject({ role: null, given: false });
    takeAllBack(game);
    expect(game.seats.every((s) => s.role === null && !s.given)).toBe(true);
    expect(game.bag).toHaveLength(5);
  });

  it('follows people who leave or arrive after the deal', () => {
    const { game, rng } = setup(9);
    fillBag(game, ALL, ALL, rng);
    dealBag(game, ALL, ALL, rng);
    removeSeat(game, 's3');
    expect(game.bag).toHaveLength(8);
    expect([...held(game)].sort()).toEqual([...game.bag].sort());
    const before = held(game);
    game.seats.push({ ...newSeat('player', 'Late'), id: 'late' });
    dealRest(game, ALL, ALL, rng);
    expect(held(game).slice(0, 8)).toEqual(before);
    expect(held(game)[8]).not.toBeNull();
    expect(new Set(held(game)).size).toBe(9);
  });

  it('lets two players trade, and takes any character, in the bag or not', () => {
    const { game, rng } = setup(5);
    (['chef', 'empath', 'monk', 'spy', 'imp'] as const).forEach((role, i) => assignRole(game, `s${i}`, role, ALL, rng));
    expect(game.bag).toHaveLength(5);
    assignRole(game, 's0', 'imp', ALL, rng);
    expect(held(game)).toEqual(['imp', 'empath', 'monk', 'spy', 'chef']);
    assignRole(game, 's1', 'saint', ALL, rng);
    expect(held(game)).toEqual(['imp', 'saint', 'monk', 'spy', 'chef']);
    expect([...game.bag].sort()).toEqual(['chef', 'imp', 'monk', 'saint', 'spy']);
  });

  it('can take a character back without losing it from the game', () => {
    const { game, rng } = setup(5);
    (['chef', 'empath', 'monk', 'spy', 'imp'] as const).forEach((role, i) => assignRole(game, `s${i}`, role, ALL, rng));
    assignRole(game, 's2', null, ALL, rng);
    expect(held(game)).toEqual(['chef', 'empath', null, 'spy', 'imp']);
    expect(game.bag).toContain('monk');
    dealRest(game, ALL, ALL, rng);
    expect(held(game)[2]).toBe('monk');
  });

  it('records a real bag seat by seat, starting from nothing', () => {
    const { game, rng } = setup(5);
    assignRole(game, 's0', 'chef', ALL, rng);
    assignRole(game, 's3', 'drunk', ALL, rng);
    expect(game.bag).toEqual(['chef', 'drunk']);
    expect(held(game)).toEqual(['chef', null, null, 'drunk', null]);
  });
});

describe('dealing', () => {
  it('settles the Drunk, the red herring and the bluffs without contradictions', () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = seededRng(seed);
      const game = createGame(Array.from({ length: 5 + (seed % 11) }, (_, i) => newSeat('player', `P${i}`)));
      game.bag = generateBag(game.seats.length, ALL, rng);
      dealBag(game, ALL, ALL, rng);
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

  it('lets the Drunk’s belief go along with the character', () => {
    for (let seed = 0; seed < 60; seed++) {
      const rng = seededRng(seed);
      const game = table('drunk', 'chef', 'monk', 'fortuneteller', 'recluse', 'spy', 'imp');
      const drunk = () => game.seats.find((s) => s.role === 'drunk')!;
      settleSecrets(game, ALL, rng);
      setBelief(game, 's0', 'slayer', ALL, rng);
      // Somebody else becomes the Drunk, by hand or by dealing again.
      assignRole(game, 's4', 'drunk', ALL, rng);
      expect(drunk()).toMatchObject({ id: 's4', believes: 'slayer' });
      dealBag(game, ALL, ALL, rng);
      expect(drunk().believes).toBe('slayer');
      expect(game.seats.filter((s) => s.believes)).toHaveLength(1);
      // Unless somebody really is the Slayer now.
      const other = game.seats.find((s) => s.role === 'chef')!;
      assignRole(game, other.id, 'slayer', ALL, rng);
      expect(drunk().believes).not.toBe('slayer');
      expect(teamOf(drunk().believes!)).toBe('townsfolk');
      expect(rolesInPlay(game)).not.toContain(drunk().believes);
    }
  });

  it('replaces one of the Demon’s three when the Drunk believes in it, and leaves the other two alone', () => {
    for (let seed = 0; seed < 60; seed++) {
      const rng = seededRng(seed);
      const game = table('drunk', 'chef', 'monk', 'empath', 'recluse', 'spy', 'imp');
      settleSecrets(game, ALL, rng);
      game.bluffs = ['slayer', 'soldier', 'mayor'];
      setBelief(game, 's0', 'soldier', ALL, rng);
      expect(game.bluffs).toHaveLength(3);
      expect([game.bluffs[0], game.bluffs[2]]).toEqual(['slayer', 'mayor']);
      expect(game.bluffs[1]).not.toBe('soldier');
      expect(new Set(game.bluffs).size).toBe(3);
      for (const id of game.bluffs) expect(bluffPool(game, ALL)).toContain(id);
      // It stays like that until the Demon sees them.
      const chosen = [...game.bluffs];
      startNight(game, ALL, rng);
      expect(game.bluffs).toEqual(chosen);
      expect(game.seats[0]!.believes).toBe('soldier');
      // Too late for the Demon, so the note of what they saw stays true.
      setBelief(game, 's0', chosen[0]!, ALL, rng);
      expect(game.bluffs).toEqual(chosen);
    }
  });

  it('trades places when one of the Demon’s three is picked a second time', () => {
    const game = table('chef', 'monk', 'empath', 'recluse', 'virgin', 'spy', 'imp');
    game.bluffs = ['slayer', 'soldier', 'mayor'];
    setBluff(game, 0, 'mayor');
    expect(game.bluffs).toEqual(['mayor', 'soldier', 'slayer']);
    setBluff(game, 1, 'saint');
    expect(game.bluffs).toEqual(['mayor', 'saint', 'slayer']);
  });

  it('remembers who has looked when the storyteller goes back a step', () => {
    const before = table('chef', 'monk', 'empath', 'recluse', 'virgin', 'spy', 'imp');
    before.mayLook = false;
    seat(before, 1).told = 'monk';
    const later = structuredClone(before);
    later.mayLook = true;
    seat(later, 0).told = 'chef';
    seat(later, 2).told = 'slayer';
    seat(later, 1).told = null;
    keepTold(before, later);
    expect(before.seats.map((s) => s.told)).toEqual(['chef', 'monk', 'slayer', null, null, null, null]);
    // At night, going back is for showing somebody again.
    before.stage = 'night';
    seat(before, 0).told = null;
    keepTold(before, later);
    expect(seat(before, 0).told).toBeNull();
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
