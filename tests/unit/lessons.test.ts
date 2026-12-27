import { describe, expect, it } from 'vitest';
import { DECKS, pictureSlides, slidesOf, wakesUp, type DeckId, type Play, type Slide, type TableView } from '../../src/game/lessons';
import { isEvilTeam, roleOf, teamOf } from '../../src/game/roles';
import { ROLE_IDS } from '../../src/game/types';

const start: Play = { picks: [], seed: 1, actor: null, round: 0, yes: null, number: null, guess: null, pass: false };
const words = (text: string) => text.split(/\s+/).filter(Boolean);
const views = (slide: Slide): TableView[] => (slide.scene.kind === 'table' ? slide.scene.views : []);
const last = (slide: Slide): TableView => views(slide).at(-1)!;

/** Every way an animated deck can go: nobody tapped yet, or anybody who can be. */
function everyWay(deck: DeckId): Array<{ picks: string[]; slides: Slide[] }> {
  const asks = pictureSlides(deck, []).find((s) => s.pick);
  const ids = asks ? last(asks).people.map((p) => p.id).filter((id) => !asks.pick!.blocked.includes(id)) : [];
  return [[], ...ids.map((id) => [id])].map((picks) => ({ picks, slides: pictureSlides(deck, picks) }));
}

describe('animated tutorials', () => {
  it('introduce the game in seven slides, in the order that was asked for', () => {
    const slides = pictureSlides('intro', []);
    expect(slides.map((s) => s.id)).toEqual(['similar', 'everyone', 'evil-knows', 'good-many', 'kinds', 'good', 'evil']);
    expect(slides[0]!.title).toMatch(/werewolf.*mafia/i);
    // Three evil players who are awake and connected, on a slide of their own.
    const few = last(slides[2]!);
    const linked = new Set(few.links.flatMap((l) => [l.from, l.to]));
    expect(few.people).toHaveLength(10);
    expect(linked.size).toBe(3);
    expect(few.people.filter((p) => linked.has(p.id)).every((p) => p.face && isEvilTeam(teamOf(p.face)) && p.eyes === 'open' && p.lit)).toBe(true);
    expect(few.middle).toMatchObject({ number: 3 });
    // Then the other seven, who are asleep, connected to nobody, and nothing but question marks.
    const many = last(slides[3]!);
    expect(views(slides[3]!)).toHaveLength(1);
    expect(many.links).toEqual([]);
    expect(many.people.every((p) => p.face === null && p.eyes === 'closed')).toBe(true);
    expect(many.people.filter((p) => p.lit).map((p) => p.id)).toEqual(few.people.filter((p) => !linked.has(p.id)).map((p) => p.id));
    expect(many.people.filter((p) => p.lit).every((p) => p.team && !isEvilTeam(p.team))).toBe(true);
    expect(many.middle).toMatchObject({ number: 7 });
    // Good wins when the Demon has been executed.
    const won = last(slides[5]!);
    expect(won.people.find((p) => p.face === 'imp')).toMatchObject({ dead: true, badge: 'blade' });
    expect(won.middle).toMatchObject({ word: 'Good wins' });
    // Evil wins with the Demon and one other player alive.
    const lost = last(slides[6]!);
    expect(lost.people.filter((p) => !p.dead)).toHaveLength(2);
    expect(lost.people.find((p) => p.face === 'imp')!.dead).toBeUndefined();
    expect(lost.middle).toMatchObject({ word: 'Evil wins' });
  });

  it('there is one for the rules, and every character is introduced and then either explained or practiced', () => {
    expect(DECKS).toEqual(['intro', 'game', ...ROLE_IDS]);
    for (const role of ROLE_IDS) {
      const [meet, ...more] = pictureSlides(role, []);
      expect(meet!.scene).toMatchObject({ kind: 'role', role });
      expect(meet!.say).toBe(roleOf(role).ability);
      expect([role, more.length > 0 || wakesUp(role)]).toEqual([role, true]);
    }
  });

  it('never overload a slide with text', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const { title, line = '', scene } of slides) {
          if (scene.kind === 'role') expect([deck, scene.short, words(scene.short).length <= 7, words(scene.when ?? '').length <= 5]).toEqual([deck, scene.short, true, true]);
          // One line on a television.
          expect([deck, title, title.length <= 28 && words(title).length <= 6]).toEqual([deck, title, true]);
          expect([deck, line, line.length <= 34 && words(line).length <= 6]).toEqual([deck, line, true]);
          if (scene.kind === 'table') for (const view of scene.views) if (view.line) expect([deck, view.line.text, words(view.line.text).length <= 6]).toEqual([deck, view.line.text, true]);
        }
  });

  it('leave the explaining to the storyteller, in notes short enough to glance at', () => {
    for (const deck of DECKS)
      for (const { title, line = '', say } of slidesOf(deck, start, [])) {
        expect([deck, title, say.length > 20 && say.length <= 260]).toEqual([deck, title, true]);
        expect(`${title}${line}${say}`).not.toMatch(/\p{Extended_Pictographic}|—/u);
        // Nobody asked for examples.
        expect(`${title}${line}${say}`).not.toMatch(/example/i);
      }
  });

  it('never flash: whatever goes on and on stays black, or stays paper', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const { scene, title } of slides) {
          if (scene.kind !== 'table') continue;
          const changes = scene.views.filter((v, i) => i > 0 && v.sky !== scene.views[i - 1]!.sky).length;
          expect([deck, title, scene.dark === true || changes <= (scene.loop ? 0 : 1)]).toEqual([deck, title, true]);
        }
  });

  it('shrug off seats that make no sense, so that a phone with another version cannot break a screen', () => {
    for (const deck of DECKS) for (const picks of [['s9', 'nobody'], ['s99', 's3']]) expect([deck, pictureSlides(deck, picks).length]).toEqual([deck, pictureSlides(deck, []).length]);
  });

  it('only point at people who are there', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const view of slides.flatMap(views)) {
          const ids = view.people.map((p) => p.id);
          expect(ids.length).toBeGreaterThanOrEqual(7);
          for (const link of view.links) expect(ids.includes(link.from) && ids.includes(link.to) && link.from !== link.to).toBe(true);
          expect(new Set(view.people.map((p) => p.name)).size).toBe(ids.length);
        }
  });

  it('Virgin: only a Townsfolk dies for nominating them. Slayer: only the Demon falls', () => {
    const virgin = ['virgin', 'chef', 'imp', 'monk', 'poisoner', 'butler', 'empath'] as const;
    const dead = (slides: Slide[]) => last(slides.find((s) => s.id === 'table-result')!).people.filter((p) => p.dead).map((p) => p.id);
    for (const { picks, slides } of everyWay('virgin').filter((w) => w.picks.length === 1)) expect(dead(slides)).toEqual(teamOf(virgin[Number(picks[0]!.slice(1))]!) === 'townsfolk' ? picks : []);
    for (const { picks, slides } of everyWay('slayer').filter((w) => w.picks.length === 1)) expect(dead(slides)).toEqual(picks[0] === 's2' ? ['s2'] : []);
  });
});
