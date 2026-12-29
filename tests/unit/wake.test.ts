import { describe, expect, it } from 'vitest';
import { execute } from '../../src/game/day';
import { TOKEN_LABEL, killSeat, strike } from '../../src/game/effects';
import { createGame, dealBag, newSeat, startNight } from '../../src/game/game';
import { slidesOf, wakesUp, type Chair, type Play, type Slide, type WakeScene } from '../../src/game/lessons';
import { blankAnswer, cardsFor, commitStep, nightSteps } from '../../src/game/night';
import { defaultControls, toPracticeState, toPublicState, type PublicState } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import { nearestMinion } from '../../src/game/readings';
import { ROLES, editionOf, isEvilTeam, teamOf } from '../../src/game/roles';
import { livingNeighbors, players } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import { ROLE_IDS, type Game, type RoleId } from '../../src/game/types';
import { ALL } from './helpers';

const start: Play = { picks: [], seed: 1, actor: null, round: 0, yes: null, number: null, guess: null, pass: false };
const PEOPLE = ['Vera', 'Wim', 'Xena', 'Yara', 'Zoe', 'Otto', 'Paul', 'Rosa', 'Sam', 'Tess', 'Uma', 'Nils', 'Mia', 'Leo', 'Kim'];
const chairs = (count: number): Chair[] => PEOPLE.slice(0, count).map((name, i) => ({ id: `p${i}`, name, empty: false }));
const extras = { guide: 'https://example.org/', tips: true, tracks: null, now: 0, tokenLabel: (k: string) => TOKEN_LABEL[k as 'poisoned'] };

const night = (role: RoleId, play: Partial<Play> = {}, table: Chair[] = chairs(8)): Array<Slide & { scene: WakeScene }> =>
  slidesOf(role, { ...start, ...play }, table).filter((s): s is Slide & { scene: WakeScene } => s.scene.kind === 'wake');
const cards = (role: RoleId, play: Partial<Play> = {}, table?: Chair[]) => night(role, play, table).flatMap((s) => (s.scene.card ? [s.scene.card] : []));
const roleIn = (game: Game, id: string) => players(game).find((s) => s.id === id)!.role!;
const WOKEN = ROLE_IDS.filter(wakesUp);

describe('practice nights', () => {
  it('exist for everybody who is ever woken, at every size of table', () => {
    for (const { id, wakes } of ROLES) if (wakes !== 'never') expect([id, wakesUp(id)]).toEqual([id, true]);
    expect(ROLE_IDS.filter((id) => !wakesUp(id))).toEqual(['virgin', 'slayer', 'soldier', 'mayor', 'recluse', 'saint', 'gossip', 'minstrel', 'tealady', 'pacifist', 'fool', 'tinker', 'moonchild', 'artist', 'klutz']);
    for (const role of WOKEN)
      for (let count = 5; count <= 15; count++)
        for (const seed of [1, 2, 3]) {
          expect([role, count, night(role, { seed }, chairs(count)).filter((s) => s.scene.card).length > 0]).toEqual([role, count, true]);
        }
  });

  it('begin and end with everybody asleep, and nobody is awake twice in a row', () => {
    for (const role of WOKEN) {
      const slides = night(role);
      expect([role, slides[0]!.scene.card, slides.at(-1)!.scene.card]).toEqual([role, null, null]);
      expect(slides[0]!.next).toMatch(/^Wake /);
      expect(slides.at(-1)!.next).toBe('Done');
      slides.forEach((s, i) => i > 0 && !s.scene.card && expect([role, i, slides[i - 1]!.scene.card !== null]).toEqual([role, i, true]));
      for (const s of slides) if (s.next === 'Back to sleep') expect(slides[slides.indexOf(s) + 1]!.scene.card).toBeNull();
    }
  });

  it('ask and answer in the order of a real night', () => {
    const kinds = (role: RoleId, table?: Chair[]) => cards(role, {}, table).map((c) => c.kind).join(' ');
    expect(kinds('fortuneteller')).toBe('choose yesno');
    expect(kinds('ravenkeeper')).toBe('choose role');
    for (const role of ['monk', 'butler'] as const) expect(kinds(role)).toBe('choose');
    for (const role of ['washerwoman', 'librarian', 'investigator'] as const) expect(kinds(role)).toBe('seats');
    for (const role of ['chef', 'empath', 'drunk'] as const) expect(kinds(role)).toBe('number');
    expect(kinds('undertaker')).toBe('role');
    // The evil team meets first.
    expect(kinds('poisoner')).toBe('seats choose');
    expect(kinds('spy')).toBe('seats grimoire');
    expect(kinds('baron')).toBe('seats');
    expect(kinds('scarletwoman')).toBe('seats role');
    expect(kinds('imp')).toBe('seats roles choose');
    // Two Minions see each other.
    expect(kinds('baron', chairs(10))).toBe('seats seats');
    // A small table goes through all of it as well, and hears that it is up to the storyteller.
    expect(kinds('imp', chairs(5))).toBe('seats roles choose');
    for (const [count, said] of [[5, true], [6, true], [7, false]] as const) expect([count, night('imp', {}, chairs(count)).some((s) => /fewer than seven/.test(s.say))]).toEqual([count, said]);
  });

  it('hand the phone to whoever names a character, and only for the character', () => {
    for (const role of WOKEN) {
      const asked = (pointing: boolean) => night(role, { pointing, picks: ['p3'] }).filter((s) => s.scene.card?.kind === 'choose' || s.scene.card?.kind === 'guess');
      const [handed, pointed] = [asked(false), asked(true)];
      expect(handed.map((s) => s.scene.card!.kind)).toEqual(pointed.map((s) => s.scene.card!.kind));
      for (const { title, say, pick, scene } of pointed) {
        expect(title).toBe('The screen asks Vera');
        expect(pick!.hint).toContain('Vera points at');
        expect(`${say} ${JSON.stringify(scene.card)}`).not.toMatch(/phone|tapped/);
      }
      for (const [i, { title, say, pick, scene }] of handed.entries()) {
        const other = pointed[i]!;
        // A player is pointed at, whoever does it. The Gambler hears what comes after that.
        if (scene.card!.kind === 'choose') {
          expect([title, pick, scene.card]).toEqual([other.title, other.pick, other.scene.card]);
          if (role !== 'gambler') expect(say).toBe(other.say);
          else expect(say).toMatch(/point at a player\. After that I show you my phone/);
          continue;
        }
        expect(['gambler', 'courtier']).toContain(role);
        expect(title).toBe('The phone asks Vera');
        expect(pick!.hint).toBe('Tap the character Vera chooses');
        expect(say).toContain('tap');
        expect(say).not.toContain('point');
        expect(scene.card).toMatchObject({ tapped: true });
      }
    }
  });

  it('put the same pictures on the public screen as a real night with the same people', () => {
    const picture = (state: PublicState) => ({ ...state, practice: null, music: null });
    for (const role of WOKEN)
      for (const count of [7, 11]) {
        const picks = ['fortuneteller', 'chambermaid', 'innkeeper', 'shabaloth'].includes(role) ? ['p2', 'p4'] : ['p3'];
        const slides = night(role, { picks, seed: 5, pointing: true }, chairs(count));
        for (const { scene } of slides) {
          const { game, card } = scene;
          // A real game, dealt by hand to the same people and played up to this night by the storyteller's own functions.
          const real = createGame(slides[0]!.scene.game.seats.map(({ id, name, role: is, believes, told }) => ({ ...newSeat('player', name), id, role: is, believes, told })));
          const all = new Set<RoleId>(editionOf(role).roles);
          startNight(real, all, seededRng(1));
          if (game.cycle === 2) {
            real.stage = 'day';
            const executed = game.day.execution?.seat;
            if (executed) execute(real, executed, 'vote', false);
            startNight(real, all, seededRng(1));
            for (const id of game.night.deaths) if (game.night.byDemon?.includes(id)) strike(real, id, 'demon');
              else killSeat(real, id);
            for (const key of game.night.done) {
              // The Demon attacks the Goon.
              real.night.answers[key] = { ...game.night.answers[key]! };
              commitStep(real, nightSteps(real).find((s) => s.key === key)!);
            }
          }
          real.bluffs = [...game.bluffs];
          if (game.delusion) real.delusion = game.delusion;
          const step = nightSteps(real).find((s) => s.seats.includes('p0') && (card ? cardsFor(real, s, blankAnswer()).length > 0 || s.type === 'role' : true));
          expect([role, step !== undefined]).toEqual([role, true]);
          expect(picture(toPracticeState(game, card, defaultControls(), extras))).toEqual(picture({ ...toPublicState(real, defaultControls(), { ...extras, card, joinUrl: null, lesson: null }), ...(card?.kind === 'grimoire' ? { grimoire: toPracticeState(game, card, defaultControls(), extras).grimoire } : {}) }));
          // Questions and introductions are word for word the ones of the real night.
          const words = nightSteps(real).filter((s) => s.seats.includes('p0')).flatMap((s) => cardsFor(real, s, undefined, all));
          if (card && (card.kind === 'choose' || (card.kind === 'roles' && role !== 'godfather') || (card.kind === 'seats' && !card.role && role !== 'sage') || (card.kind === 'role' && card.own)))
            expect(words).toContainEqual(card.kind === 'choose' ? { kind: 'choose', lead: card.lead, count: card.count, blocked: card.blocked, ...(card.optional ? { optional: true } : {}) } : card);
        }
      }
  });

  it('show the Imp three good characters that nobody has', () => {
    for (let count = 5; count <= 15; count++)
      for (const seed of [1, 2, 3, 4, 5]) {
        const slide = night('imp', { seed }, chairs(count)).find((s) => s.scene.card?.kind === 'roles')!;
        const card = slide.scene.card!;
        if (card.kind !== 'roles') throw new Error('wrong card');
        expect(new Set(card.roles).size).toBe(3);
        const taken = players(slide.scene.game).flatMap((s) => [s.role, s.believes]);
        for (const role of card.roles) expect([role, isEvilTeam(teamOf(role)), taken.includes(role)]).toEqual([role, false, false]);
      }
  });

  it('show the answer that the real night would give', () => {
    for (const count of [5, 7, 9, 12, 15])
      for (const seed of [1, 2, 3, 4]) {
        const table = chairs(count);
        // Fortune Teller: yes for the Demon and for the one good player who looks like it.
        for (const picks of [['p1', 'p2'], ['p3', 'p0'], ['p2', 'p4']]) {
          const slides = night('fortuneteller', { picks, seed }, table);
          const { game, card } = slides[2]!.scene;
          const yes = picks.some((id) => roleIn(game, id) === 'imp' || players(game).find((s) => s.id === id)!.tokens.some((t) => t.kind === 'herring'));
          expect(slides[1]!.scene.card).toMatchObject({ kind: 'choose', count: 2, picked: picks });
          expect(card).toMatchObject({ kind: 'yesno', yes });
        }
        const empath = night('empath', { seed }, table)[1]!.scene;
        expect(empath.card).toMatchObject({ n: livingNeighbors(empath.game, 'p0').filter((s) => isEvilTeam(teamOf(s.role!))).length });
        const clock = night('clockmaker', { seed }, table)[1]!.scene;
        expect(clock.card).toMatchObject({ n: nearestMinion(clock.game, { recluse: false, spy: false })!.steps });
        expect(clock.tune).toEqual({ kind: 'number', n: (clock.card as { n: number }).n, min: 1, max: Math.floor(count / 2) });
        const sage = night('sage', { seed }, table)[1]!.scene;
        if (sage.card?.kind !== 'seats') throw new Error('the Sage was shown nothing');
        expect([sage.card.seats.length, sage.card.seats.filter((id) => roleIn(sage.game, id) === 'imp').length, sage.card.seats.includes('p0')]).toEqual([2, 1, false]);
        expect(sage.tune).toEqual({ kind: 'other' });
        const chef = night('chef', { seed }, table)[1]!.scene;
        const ring = players(chef.game).map((s) => isEvilTeam(teamOf(s.role!)));
        expect(chef.card).toMatchObject({ n: ring.filter((evil, i) => evil && ring[(i + 1) % ring.length]).length });
        for (const [role, team] of [['washerwoman', 'townsfolk'], ['librarian', 'outsider'], ['investigator', 'minion']] as const) {
          const { game, card } = night(role, { seed }, table)[1]!.scene;
          if (card?.kind !== 'seats' || !card.role) throw new Error(`${role} was shown nothing`);
          expect(teamOf(card.role)).toBe(team);
          expect(card.seats.filter((id) => roleIn(game, id) === card.role)).toHaveLength(1);
          expect(card.seats).not.toContain('p0');
        }
        const raven = night('ravenkeeper', { seed, picks: ['p2'] }, table)[2]!.scene;
        expect(raven.card).toMatchObject({ kind: 'role', lead: 'Xena is the', role: roleIn(raven.game, 'p2') });
        const undertaker = night('undertaker', { seed }, table)[1]!.scene;
        const executed = undertaker.game.day.execution!.seat!;
        expect(undertaker.card).toMatchObject({ kind: 'role', role: roleIn(undertaker.game, executed) });
        // What a Drunk sees is wrong, and looks like the real thing.
        const drunk = night('drunk', { seed }, table)[1]!.scene;
        expect(drunk.card).toMatchObject({ kind: 'number', note: expect.stringContaining('living neighbors') });
        expect(drunk.card).not.toMatchObject({ n: livingNeighbors(drunk.game, 'p0').filter((s) => isEvilTeam(teamOf(s.role!))).length });
      }
  });

  it('let anybody play the character, and nobody choose themselves who may not', () => {
    for (const role of WOKEN)
      for (const actor of ['p0', 'p3', 'p7']) {
        const slides = night(role, { actor });
        for (const s of slides) expect([role, s.scene.actor]).toEqual([role, actor]);
        expect(roleIn(slides[0]!.scene.game, actor)).toBe(role);
      }
    for (const role of ['monk', 'butler'] as const) expect(cards(role, { actor: 'p4' })[0]).toMatchObject({ blocked: ['p4'] });
    for (const role of ['fortuneteller', 'poisoner', 'imp', 'ravenkeeper'] as const) expect(cards(role, { actor: 'p4' }).find((c) => c.kind === 'choose')).toMatchObject({ blocked: [] });
  });

  it('show what the storyteller decides to show, as a real night does', () => {
    for (const yes of [true, false]) expect(cards('fortuneteller', { picks: ['p1', 'p2'], yes })[1]).toMatchObject({ yes });
    for (const number of [0, 1, 2]) {
      expect(cards('empath', { number })[0]).toMatchObject({ n: number });
      expect(cards('chef', { number })[0]).toMatchObject({ n: number });
    }
    const seen = new Set(Array.from({ length: 8 }, (_, round) => JSON.stringify(cards('washerwoman', { round })[0])));
    expect(seen.size).toBeGreaterThan(2);
    // Asking for another pair does not change who is who.
    const [a, b] = [0, 5].map((round) => night('washerwoman', { round })[0]!.scene.game.seats.map((s) => s.role).join());
    expect(a).toBe(b);
  });

  it('use the people and chairs that are really there, or a made-up table without enough players', () => {
    const table: Chair[] = [...chairs(6), { id: 'e1', name: '', empty: true }];
    expect(night('monk', {}, table)[0]!.scene.game.seats.map((s) => [s.id, s.name, s.kind])).toEqual([...PEOPLE.slice(0, 6).map((n, i) => [`p${i}`, n, 'player']), ['e1', '', 'empty']]);
    for (const few of [[], chairs(4)]) expect(night('monk', {}, few)[0]!.scene.game.seats.map((s) => s.name)).toEqual(['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus']);
  });

  it('know nothing about who is who in the real game', () => {
    // Two real games with the same people and different characters. The practice night cannot tell them apart.
    const deal = (seed: number) => {
      const game = createGame(PEOPLE.slice(0, 9).map((name, i) => ({ ...newSeat('player', name), id: `p${i}` })));
      game.bag = generateBag(9, ALL, seededRng(seed));
      dealBag(game, ALL, ALL, seededRng(seed));
      startNight(game, ALL, seededRng(seed));
      return game;
    };
    const chairsOf = (game: Game): Chair[] => game.seats.map(({ id, name, kind }) => ({ id, name, empty: kind === 'empty' }));
    expect(deal(1).seats.map((s) => s.role)).not.toEqual(deal(2).seats.map((s) => s.role));
    for (const role of WOKEN) expect(cards(role, { picks: ['p1', 'p2'] }, chairsOf(deal(1)))).toEqual(cards(role, { picks: ['p1', 'p2'] }, chairsOf(deal(2))));
  });

  it('are labelled and quiet on the public screen, and stay in the dark', () => {
    for (const role of WOKEN)
      for (const s of night(role)) {
        const state = toPracticeState(s.scene.game, s.scene.card, { ...defaultControls(), scene: 'message', message: 'Back soon', music: { night: 'night', day: 'day' } }, extras);
        expect(state).toMatchObject({ practice: true, scene: s.scene.card ? 'card' : 'night', lesson: null, message: '' });
        expect(state.music.track).toBeNull();
        expect(state.introductions).toBe(false);
      }
  });

  it('always come out the same for the same taps', () => {
    const plain = (role: RoleId) => night(role, { picks: ['p1', 'p2'], seed: 9 }).map(({ title, say, scene }) => [title, say, scene.card, scene.game.seats.map((s) => [s.role, s.alive, s.tokens.map((t) => t.kind)])]);
    for (const role of WOKEN) expect(plain(role)).toEqual(plain(role));
  });
});
