import { describe, expect, it } from 'vitest';
import { closeVote, goOn, nominationVerdict, setNominee, toggleVote } from '../../src/game/day';
import { announceDeaths, closeDay, currentStep, endGame, finishStep, openDay, startDay, startNight } from '../../src/game/game';
import { DECKS, isDeck, pictureSlides, slidesOf } from '../../src/game/lessons';
import { choiceOf, fillAnswer, randomTargets } from '../../src/game/night';
import { practiceGame, practiceHint } from '../../src/game/practice';
import { seededRng } from '../../src/game/random';
import { alignmentOf } from '../../src/game/roles';
import { knowsCharacter, players, seatName } from '../../src/game/seating';
import { checkBag } from '../../src/game/setup';
import type { Game } from '../../src/game/types';
import { ALL } from './helpers';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe('the storyteller’s own tutorial', () => {
  const slides = pictureSlides('host', []);

  it('is short, and has as few words as the others', () => {
    expect(slides).toHaveLength(8);
    for (const { title, line = '', say, scene } of slides) {
      expect([title, title.length <= 28 && words(title) <= 6]).toEqual([title, true]);
      expect([line, line.length <= 34 && words(line) <= 6]).toEqual([line, true]);
      expect([say, say.length <= 130 && !/example|\p{Extended_Pictographic}/iu.test(say)]).toEqual([say, true]);
      if (scene.kind !== 'table') continue;
      for (const view of scene.views) if (view.line) expect([view.line.text, words(view.line.text) <= 6]).toEqual([view.line.text, true]);
      // Whatever goes on and on stays black, or stays paper.
      expect(new Set(scene.views.map((v) => v.sky)).size).toBe(1);
    }
    expect(slides.at(-1)!.next).toBe('Try it');
  });

  it('is not among the ones for the players', () => {
    expect(DECKS).not.toContain('host');
    expect(isDeck('host')).toBe(true);
    expect(slidesOf('host', { picks: [], seed: 1, actor: null, round: 0, yes: null, number: null, guess: null, pass: false }, [])).toHaveLength(8);
  });
});

describe('practice game', () => {
  const play = (game: Game, seed: number, hints: Set<string>) => {
    const rng = seededRng(seed);
    const note = () => {
      const hint = practiceHint(game, game.stage === 'night' ? currentStep(game) : null);
      expect(hint).toMatch(/^[A-Z].{10,85}[.]$/);
      expect(hint).not.toMatch(/undefined|null|nobody could/i);
      hints.add(hint);
    };
    const night = () => {
      for (let i = 0; i < 30; i++) {
        note();
        const step = currentStep(game);
        if (step.type === 'dawn') break;
        if (choiceOf(game, step)) {
          game.night.answers[step.key] = fillAnswer(game, step, { ...game.night.answers[step.key]!, targets: randomTargets(game, step, rng) }, ALL, rng);
          note();
        }
        finishStep(game, ALL, rng);
      }
    };
    const nominate = (by: number, target: number, votes: number) => {
      const [from, to] = [players(game)[by]!, players(game)[target]!];
      setNominee(game, from.id, to.id);
      note();
      goOn(game, seed % 2 === 0);
      note();
      if (!game.day.vote) return;
      game.day.vote.order.slice(0, votes).forEach((id) => toggleVote(game, id));
      if (!game.day.vote.byHand) game.day.vote.stage = 'tally';
      note();
      closeVote(game);
      note();
    };
    return { note, night, nominate, rng };
  };

  it('is a proper table for eight, and everybody knows who they are', () => {
    const game = practiceGame(seededRng(1));
    expect(checkBag(8, game.bag, ALL).ok).toBe(true);
    expect(players(game).every(knowsCharacter)).toBe(true);
    expect(currentStep(game).type).toBe('dusk');
    expect(game.cycle).toBe(1);
    const herring = players(game).find((s) => s.tokens.some((t) => t.kind === 'herring'))!;
    expect(alignmentOf(herring.role!)).toBe('good');
    for (const id of game.bluffs) expect(game.bag.includes(id) || game.seats.some((s) => s.believes === id)).toBe(false);
  });

  it('always has something to suggest, from the first night to the end', () => {
    const hints = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = practiceGame(seededRng(seed));
      const { note, night, nominate, rng } = play(game, seed, hints);
      night();
      startDay(game);
      note();
      announceDeaths(game);
      note();
      openDay(game);
      expect(practiceHint(game, null)).toBe('Nobody talks here, so nominate somebody: Ben nominates Farah.');
      nominate(1, 5, 5);
      expect(practiceHint(game, null)).toBe('Now let Ana nominate Gus, who is the Virgin, and read the box.');
      const gus = players(game)[6]!;
      const verdict = nominationVerdict(game, players(game)[0]!.id, gus.id);
      expect(verdict.note).toContain('Gus is the Virgin');
      nominate(0, 6, 1);
      if (!game.day.execution) closeDay(game, null);
      note();
      startNight(game, ALL, rng);
      night();
      endGame(game, { team: 'good', reason: 'The Demon is dead.' });
      note();
    }
    expect(hints.size).toBeGreaterThan(12);
  });

  it('uses the names people see on the table', () => {
    const game = practiceGame(seededRng(1));
    expect(players(game).map((s) => seatName(game, s.id))).toEqual(['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus', 'Hana']);
  });
});
