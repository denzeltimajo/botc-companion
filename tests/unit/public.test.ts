import { encode } from 'uqr';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { countHand, setNominee, startCount, toggleVote } from '../../src/game/day';
import { TOKEN_LABEL } from '../../src/game/effects';
import {
  announceDeaths,
  closeDay,
  createGame,
  currentStep,
  dealBag,
  endGame,
  finishStep,
  markTold,
  newSeat,
  openDay,
  startDay,
  startNight,
} from '../../src/game/game';
import { GUIDE_NAME, decodeGuide, encodeGuide, guideTitle, guideUrl } from '../../src/game/guideLink';
import { choiceOf, fillAnswer } from '../../src/game/night';
import type { ShowCard } from '../../src/game/cards';
import type { Lesson } from '../../src/game/lessons';
import { defaultControls, toPublicState, type ScreenControls } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import { ROLES } from '../../src/game/roles';
import { nearestFraction, ringPoint, screenFraction } from '../../src/game/ring';
import { alivePlayers } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import { BMR_IDS, ROLE_IDS, TB_IDS, type Game, type RoleId } from '../../src/game/types';
import { ALL, LISTS, seat, table } from './helpers';

const guide = 'https://example.github.io/botc-companion/#/guide/1abc';
const snapshot = (game: Game, card: Parameters<typeof toPublicState>[2]['card'] = null) =>
  toPublicState(game, defaultControls(), { card, guide, tips: true, joinUrl: null, lesson: null, tracks: null, now: 0, tokenLabel: (k) => TOKEN_LABEL[k as 'poisoned'] });

/** Words that would give a character or a private marker away. */
const SECRETS = [
  ...ROLES.flatMap((r) => [r.id, r.name.toLowerCase()]),
  ...Object.values(TOKEN_LABEL).map((l) => l.toLowerCase()),
  'townsfolk',
  'outsider',
  'minion',
  'demon',
  'believes":"',
].filter((w) => w !== 'note' && w !== 'executed');

/** Everything in it, except for the one word that has a Sage in it. */
const textOf = (state: unknown): string => JSON.stringify(state).toLowerCase().replaceAll('"message":', '');

function expectNoSecrets(game: Game) {
  const text = textOf(snapshot(game));
  for (const secret of SECRETS) expect(text, `${game.stage} leaks "${secret}"`).not.toContain(secret);
}

describe('public screen privacy', () => {
  it('never carries a character or a reminder while the game is running', () => {
    for (let seed = 0; seed < 88; seed++) {
      const rng = seededRng(seed);
      const list = LISTS[seed % LISTS.length]!;
      const game = createGame(Array.from({ length: 5 + (seed % 11) }, (_, i) => newSeat('player', `Player ${i}`)));
      game.bag = generateBag(game.seats.length, list, rng);
      dealBag(game, list, list, rng);
      expectNoSecrets(game);
      for (let night = 0; night < 3 && alivePlayers(game).length > 3; night++) {
        startNight(game, list, rng);
        while (currentStep(game).type !== 'dawn') {
          const step = currentStep(game);
          const answer = game.night.answers[step.key];
          const choice = choiceOf(game, step);
          if (answer && choice) {
            const targets = alivePlayers(game).filter((s) => !choice.blocked.includes(s.id)).slice(0, choice.count).map((s) => s.id);
            game.night.answers[step.key] = { ...fillAnswer(game, step, { ...answer, targets }, list, rng), ...(choice.guess ? { role: [...list][seed % list.size]! } : {}) };
          }
          finishStep(game, list, rng);
          expectNoSecrets(game);
        }
        startDay(game);
        expectNoSecrets(game);
        announceDeaths(game);
        expectNoSecrets(game);
        openDay(game);
        const [by, target] = alivePlayers(game);
        if (!by || !target) break;
        setNominee(game, by.id, target.id);
        toggleVote(game, by.id);
        expectNoSecrets(game);
        game.day.vote = null;
        closeDay(game, target.id);
        expectNoSecrets(game);
        game.day.goesOn = true;
        expectNoSecrets(game);
      }
    }
  });

  it('keeps a night death off the screen until it is announced', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    startNight(game, ALL, seededRng(1));
    startDay(game);
    startNight(game, ALL, seededRng(1));
    seat(game, 0).alive = false;
    game.night.deaths = ['s0'];
    const dead = () => snapshot(game).seats.filter((s) => s.dead).map((s) => s.id);
    expect(snapshot(game).alive).toBe(6);
    expect(dead()).toEqual([]);
    startDay(game);
    expect(snapshot(game).scene).toBe('wake');
    expect(snapshot(game).needed).toBe(3);
    expect(dead()).toEqual([]);
    announceDeaths(game);
    expect(snapshot(game)).toMatchObject({ scene: 'news', news: ['s0'], alive: 5 });
    expect(dead()).toEqual(['s0']);
  });

  it('shows a card only at night, and characters only once the game is over', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    const card = { kind: 'role', lead: 'You are now the', role: 'imp' } as const;
    startNight(game, ALL, seededRng(1));
    expect(snapshot(game, card)).toMatchObject({ scene: 'card', card });
    expect(snapshot(game, { kind: 'grimoire' }).grimoire).toHaveLength(6);
    startDay(game);
    expect(snapshot(game, card)).toMatchObject({ scene: 'wake', card: null, grimoire: null });
    expect(snapshot(game).reveal).toBeNull();
    endGame(game, { team: 'good', reason: 'The Demon is dead.' });
    expect(snapshot(game).reveal).toHaveLength(6);
  });
});

describe('players joining', () => {
  const url = 'https://example.github.io/botc-companion/#/join/CDFGHJKLMN';
  const picture = (game: Game, joinUrl: string | null = url) =>
    toPublicState(game, defaultControls(), { card: null, guide, tips: true, joinUrl, lesson: null, tracks: null, now: 0, tokenLabel: (k) => TOKEN_LABEL[k as 'poisoned'] });

  it('puts the code up once players may look, and only before the first night', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    game.mayLook = false;
    expect(picture(game)).toMatchObject({ scene: 'lobby', join: null });
    game.mayLook = true;
    expect(picture(game, null)).toMatchObject({ scene: 'lobby', join: null });
    expect(picture(game)).toMatchObject({ scene: 'join', join: { url, ready: [] } });
    seat(game, 5).role = null;
    expect(picture(game)).toMatchObject({ scene: 'lobby', join: null });
    seat(game, 5).role = 'imp';
    startNight(game, ALL, seededRng(1));
    expect(picture(game)).toMatchObject({ scene: 'night', join: null });
  });

  it('shows who has looked, and never what they saw', () => {
    const game = table('chef', 'drunk', 'monk', 'saint', 'spy', 'imp');
    seat(game, 1).believes = 'empath';
    for (const id of ['s1', 's4', 's5']) markTold(game, id);
    expect(picture(game).join?.ready).toEqual(['s1', 's4', 's5']);
    const text = textOf(picture(game));
    for (const secret of SECRETS) expect(text).not.toContain(secret);
  });
});

describe('a vote on the public screen', () => {
  const voting = () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    game.stage = 'day';
    game.cycle = 2;
    game.day.morning = 'open';
    for (const i of [0, 3]) Object.assign(seat(game, i), { alive: false, shownDead: true });
    setNominee(game, 's1', 's2');
    return game;
  };
  const picture = (game: Game) =>
    toPublicState(game, defaultControls(), { card: null, guide, tips: true, joinUrl: null, lesson: null, tracks: null, now: 0, tokenLabel: (k) => TOKEN_LABEL[k as 'poisoned'] });

  it('has a number and no names while hands are only counted, and a last vote is gone as soon as somebody says so', () => {
    const game = voting();
    startCount(game, 'hands');
    for (let i = 0; i < 3; i++) countHand(game, 1);
    toggleVote(game, 's3');
    const shown = picture(game);
    expect(shown.vote).toMatchObject({ stage: 'sweep', tally: 3, votes: [], needed: 2, cursor: -1, running: false });
    expect(shown.seats.map((s) => s.ghostVote)).toEqual([true, true, true, false, true, true]);
    // Taken back, it is there again.
    toggleVote(game, 's3');
    expect(picture(game).seats[3]!.ghostVote).toBe(true);
  });

  it('shows everybody who has raised their hand if the storyteller taps names, and leaves last votes alone until it is recorded', () => {
    const game = voting();
    startCount(game, 'names');
    for (const id of ['s3', 's4']) toggleVote(game, id);
    const shown = picture(game);
    expect(shown.vote).toMatchObject({ tally: 2, votes: ['s3', 's4'] });
    expect(shown.seats.every((s) => s.ghostVote)).toBe(true);
  });
});

describe('tutorials on the public screen', () => {
  const lesson: Lesson = { deck: 'slayer', at: 2, picks: ['s2'] };
  const picture = (game: Game, patch: Partial<ScreenControls> = {}, card: ShowCard | null = null, shown: Lesson | null = lesson) =>
    toPublicState(game, { ...defaultControls(), ...patch }, { card, guide, tips: true, joinUrl: null, lesson: shown, tracks: null, now: 0, tokenLabel: (k) => TOKEN_LABEL[k as 'poisoned'] });

  it('come before anything else on the screen, and leave it as it was', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    for (const scene of ['auto', 'guide', 'message', 'blank'] as const) {
      expect(picture(game, { scene })).toMatchObject({ scene: 'lesson', lesson });
      expect(picture(game, { scene }, null, null)).toMatchObject({ scene: scene === 'auto' ? 'lobby' : scene, lesson: null });
    }
  });

  it('never cover the card of a player who has just been woken', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    startNight(game, ALL, seededRng(1));
    expect(picture(game, {}, { kind: 'number', n: 1, note: 'pair' })).toMatchObject({ scene: 'card', lesson: null });
    expect(picture(game)).toMatchObject({ scene: 'lesson', card: null });
  });

  it('only say which slide it is, and nothing about who is who at the real table', () => {
    const game = table('chef', 'drunk', 'monk', 'saint', 'spy', 'imp');
    seat(game, 1).believes = 'empath';
    const { lesson: sent, ...rest } = picture(game);
    expect(Object.keys(sent!).sort()).toEqual(['at', 'deck', 'picks']);
    // Slides about characters need the list everybody can read in the guide, and nothing else the phone knows about a tutorial.
    const general = { deck: 'types', at: 1, picks: [], roles: ['chef', 'imp'], seed: 7, actor: 's1' } as Lesson;
    expect(picture(game, {}, null, general).lesson).toEqual({ deck: 'types', at: 1, picks: [], roles: ['chef', 'imp'] });
    const text = textOf(rest);
    for (const secret of SECRETS) expect(text).not.toContain(secret);
  });

  it('are quiet, unless the storyteller has picked a song for the day', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    expect(picture(game).music.track).toBeNull();
    expect(picture(game, {}, null, null).music.track).toBe('day');
    expect(picture(game, { music: { night: 'night', day: 'vote' } }).music.track).toBe('vote');
  });
});

describe('showing characters on the public screen', () => {
  it('says that it is happening, but never to whom, how many are left, or what they saw', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'spy', 'imp');
    startNight(game, ALL, seededRng(1));
    const pictures: string[] = [];
    while (!currentStep(game).role) {
      expectNoSecrets(game);
      pictures.push(JSON.stringify(snapshot(game)));
      if (currentStep(game).type === 'character') expect(snapshot(game)).toMatchObject({ scene: 'night', introductions: true });
      finishStep(game, ALL, seededRng(1));
    }
    // One and the same picture between players, from the first to the last.
    expect(new Set(pictures).size).toBe(1);
    expect(snapshot(game).introductions).toBe(false);
  });
});

describe('guide link', () => {
  it('round-trips every combination that matters', () => {
    for (let seed = 0; seed < 500; seed++) {
      const rng = seededRng(seed);
      const roles = (seed % 2 ? ROLE_IDS : TB_IDS).filter(() => rng() < 0.6) as RoleId[];
      const tips = rng() < 0.5;
      const notes = rng() < 0.5;
      const name = ['', 'Friday night', 'Ça & l’été 50% / .', 'x'.repeat(80)][seed % 4]!;
      const read = decodeGuide(encodeGuide({ roles, tips, notes, ...(name ? { name } : {}) }));
      expect(read).toEqual({ roles, tips, notes, ...(name ? { name: name.slice(0, GUIDE_NAME).trim() } : {}) });
    }
    expect(decodeGuide(encodeGuide({ roles: [...ROLE_IDS], tips: true, notes: true }))!.roles).toHaveLength(ROLE_IDS.length);
  });

  it('still reads the codes of older versions, and writes them for Trouble Brewing', () => {
    // Taken from the app before there was anything but Trouble Brewing.
    expect(decodeGuide('14zsow')).toBeNull();
    expect(decodeGuide('14zsov')).toEqual({ roles: [...TB_IDS], tips: true, notes: true });
    expect(encodeGuide({ roles: [...TB_IDS], tips: true, notes: true })).toBe('14zsov');
    expect(encodeGuide({ roles: [...BMR_IDS], tips: true, notes: true })).toMatch(/^2[0-9a-z]{1,12}$/);
  });

  it('says that there is no notepad with a zero in front, which older versions read as nothing at all', () => {
    // How the app read a code before there was a notepad.
    const before = (code: string) => [...code.match(/^([12])([0-9a-z]{1,60})(?:\.(.*))?$/)![2]!].reduce((sum, digit) => sum * 36n + BigInt(Number.parseInt(digit, 36)), 0n);
    for (const roles of [[...TB_IDS], [...BMR_IDS], [...ROLE_IDS], [ROLE_IDS[0]]])
      for (const tips of [true, false]) {
        const [on, off] = [true, false].map((notes) => encodeGuide({ roles, tips, notes, name: 'Friday' })) as [string, string];
        expect(off).toBe(`${on[0]}0${on.slice(1)}`);
        expect(before(off)).toBe(before(on));
        expect([on, off].map((code) => decodeGuide(code)!.notes)).toEqual([true, false]);
      }
  });

  it('says what the characters are called', () => {
    const title = (roles: readonly RoleId[], name?: string) => guideTitle({ roles: [...roles], ...(name ? { name } : {}) });
    expect([title(TB_IDS), title(TB_IDS.slice(3)), title(BMR_IDS), title(ROLE_IDS), title(TB_IDS, 'Beginners')]).toEqual(['Trouble Brewing', 'Trouble Brewing', 'Bad Moon Rising', 'Tonight’s characters', 'Beginners']);
  });

  it('rejects anything else', () => {
    for (const bad of ['', '1', '2', '3abc', 'hello world', '1zzzzzzzzz', '1zzzzzz', '1-5', '14zsov.name', '2-5']) expect(decodeGuide(bad)).toBeNull();
  });

  it('changes when a role or one of the switches changes', () => {
    const base = encodeGuide({ roles: [...ROLE_IDS], tips: true, notes: true });
    expect(encodeGuide({ roles: [...ROLE_IDS], tips: false, notes: true })).not.toBe(base);
    expect(encodeGuide({ roles: [...ROLE_IDS], tips: true, notes: false })).not.toBe(base);
    expect(encodeGuide({ roles: ROLE_IDS.slice(1), tips: true, notes: true })).not.toBe(base);
  });

  it('produces a QR code that a real reader decodes', () => {
    const url = guideUrl({ roles: [...TB_IDS], tips: true, notes: true }, { origin: 'https://someone.github.io', pathname: '/botc-companion/index.html' });
    expect(url).toMatch(/^https:\/\/someone\.github\.io\/botc-companion\/#\/guide\/1/);
    const { data, size } = encode(url, { ecc: 'M', border: 4 });
    const scale = 6;
    const side = size * scale;
    const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++)
        if (data[Math.floor(y / scale)]![Math.floor(x / scale)]) pixels.set([0, 0, 0], (y * side + x) * 4);
    expect(jsQR(pixels, side, side)?.data).toBe(url);
  });
});

describe('ring', () => {
  it('starts at the top, runs clockwise and spaces seats evenly', () => {
    expect(ringPoint(0, 100, 200).y).toBeCloseTo(-200, 0);
    expect(ringPoint(0.25, 100, 200).x).toBeCloseTo(100, 0);
    expect(ringPoint(0.5, 100, 200).y).toBeCloseTo(200, 0);
    for (const squareness of [2, 2.6, 4]) {
      const points = Array.from({ length: 200 }, (_, i) => ringPoint(i / 200, 150, 230, squareness));
      const gaps = points.map((p, i) => Math.hypot(p.x - points[(i + 1) % 200]!.x, p.y - points[(i + 1) % 200]!.y));
      expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.2);
    }
  });

  it('finds the fraction under a finger', () => {
    for (const f of [0, 0.1, 0.33, 0.5, 0.77]) expect(nearestFraction(ringPoint(f, 150, 230), 150, 230)).toBeCloseTo(f, 2);
  });

  it('turns the public ring so the real screen is at the top', () => {
    expect(screenFraction(3, 12, 3 / 12, false)).toBeCloseTo(0);
    expect(screenFraction(4, 12, 3 / 12, false)).toBeCloseTo(1 / 12);
    expect(screenFraction(4, 12, 3 / 12, true)).toBeCloseTo(11 / 12);
  });
});

describe('what the town may know about today', () => {
  it('marks who has nominated and who was nominated, and forgets it overnight', () => {
    const game = table('chef', 'empath', 'monk', 'saint', 'imp');
    game.stage = 'day';
    game.cycle = 1;
    game.day.morning = 'open';
    game.day.nominations.push({ id: 'n', by: 's0', target: 's3', votes: [], needed: 3, outcome: 'short' });
    const today = () => snapshot(game).seats.map((s) => [s.nominated, s.accused]);
    expect(today()[0]).toEqual([true, false]);
    expect(today()[3]).toEqual([false, true]);
    startNight(game, ALL, seededRng(1));
    expect(today().flat()).not.toContain(true);
  });
});
