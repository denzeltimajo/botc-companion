import { describe, expect, it } from 'vitest';
import { DECKS, hasNight, slidesOf, type DeckId, type Play, type Slide, type TableView } from '../../src/game/lessons';
import { ROLES, isEvilTeam, roleOf, teamOf } from '../../src/game/roles';
import { ROLE_IDS } from '../../src/game/types';

const start: Play = { picks: [], seed: 1 };
const words = (text: string) => text.split(/\s+/).filter(Boolean);
const views = (slide: Slide): TableView[] => (slide.scene.kind === 'table' ? slide.scene.views : []);
const last = (slide: Slide): TableView => views(slide).at(-1)!;

/** Every way a deck can go: whoever is tapped, and a few other seatings. */
function everyWay(deck: DeckId): Array<{ play: Play; slides: Slide[] }> {
  const first = slidesOf(deck, start);
  const asks = first.find((s) => s.pick);
  const out = Array.from({ length: 12 }, (_, i) => ({ picks: [] as string[], seed: i + 1 }));
  if (asks) {
    const ids = last(asks).people.map((p) => p.id).filter((id) => !asks.pick!.blocked.includes(id));
    for (const seed of [1, 2, 3])
      for (const a of ids)
        if (asks.pick!.count === 1) out.push({ picks: [a], seed });
        else for (const b of ids) if (a !== b) out.push({ picks: [a, b], seed });
  }
  return out.map((play) => ({ play, slides: slidesOf(deck, play) }));
}

describe('tutorials', () => {
  it('introduces the game in six slides, in the order that was asked for', () => {
    const slides = slidesOf('intro', start);
    expect(slides.map((s) => s.id)).toEqual(['similar', 'everyone', 'sides', 'kinds', 'good', 'evil']);
    expect(slides[0]!.title).toMatch(/werewolf.*mafia/i);
    // Seven good against three evil, and only the evil ones are connected.
    const sides = views(slides[2]!);
    const linked = new Set(sides[1]!.links.flatMap((l) => [l.from, l.to]));
    expect(linked.size).toBe(3);
    expect(sides[1]!.people.filter((p) => linked.has(p.id)).every((p) => p.face && isEvilTeam(teamOf(p.face)) && p.eyes === 'open')).toBe(true);
    expect(sides[2]!.people).toHaveLength(10);
    // Good wins when the Demon has been executed.
    const won = last(slides[4]!);
    expect(won.people.find((p) => p.face === 'imp')).toMatchObject({ dead: true, badge: 'blade' });
    expect(won.middle).toMatchObject({ word: 'Good wins' });
    // Evil wins with the Demon and one other player alive.
    const lost = last(slides[5]!);
    expect(lost.people.filter((p) => !p.dead)).toHaveLength(2);
    expect(lost.people.find((p) => p.face === 'imp')!.dead).toBeUndefined();
    expect(lost.middle).toMatchObject({ word: 'Evil wins' });
  });

  it('has a deck for the rules and one for every character', () => {
    expect(DECKS).toEqual(['intro', 'game', ...ROLE_IDS]);
    for (const deck of DECKS) expect([deck, slidesOf(deck, start).length >= 3]).toEqual([deck, true]);
  });

  it('never overloads a slide with text', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const { title, line = '', say, scene } of slides) {
          if (scene.kind === 'role') expect([deck, scene.short, words(scene.short).length <= 7, words(scene.when ?? '').length <= 5]).toEqual([deck, scene.short, true, true]);
          // One line on a television.
          expect([deck, title, title.length <= 28 && words(title).length <= 6]).toEqual([deck, title, true]);
          expect([deck, line, line.length <= 34 && words(line).length <= 6]).toEqual([deck, line, true]);
          expect([deck, title, words(`${title} ${line}`).length <= 11]).toEqual([deck, title, true]);
          if (scene.kind === 'table') for (const view of scene.views) if (view.line) expect([deck, view.line.text, words(view.line.text).length <= 6]).toEqual([deck, view.line.text, true]);
          // The explanation is for the storyteller, and short enough to glance at.
          expect([deck, title, say.length > 20 && say.length <= 260]).toEqual([deck, title, true]);
          expect(`${title}${line}${say}`).not.toMatch(/\p{Extended_Pictographic}|—/u);
        }
  });

  it('shows pictures: every slide has a scene in which somebody or something is seen', () => {
    for (const deck of DECKS)
      for (const slide of slidesOf(deck, start))
        if (slide.scene.kind === 'table') for (const view of slide.scene.views) expect(view.people.length).toBeGreaterThanOrEqual(7);
  });

  it('never flashes: whatever goes on and on stays black, or stays paper', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const { scene, title } of slides) {
          if (scene.kind !== 'table') continue;
          const changes = scene.views.filter((v, i) => i > 0 && v.sky !== scene.views[i - 1]!.sky).length;
          expect([deck, title, scene.dark === true || changes <= (scene.loop ? 0 : 1)]).toEqual([deck, title, true]);
        }
  });

  it('plays the night through for everybody who wakes at night: asleep, awake, and what they are shown or do', () => {
    const wakes = ROLES.filter((r) => r.wakes !== 'never').map((r) => r.id);
    expect(ROLE_IDS.filter(hasNight).sort()).toEqual([...wakes].sort());
    for (const role of wakes)
      for (const { slides } of everyWay(role)) {
        const nights = slides.flatMap(views).filter((v) => v.sky === 'night');
        const mine = (v: TableView) => v.people.find((p) => p.id === 's0')!;
        expect([role, nights.some((v) => v.people.every((p) => p.eyes !== 'open'))]).toEqual([role, true]);
        expect([role, nights.some((v) => mine(v).eyes === 'open' && v.people.filter((p) => p.eyes === 'open').length === 1)]).toEqual([role, true]);
        expect([role, nights.some((v) => v.card?.to === 's0')]).toEqual([role, true]);
      }
  });

  it('shrugs off seats and numbers that make no sense, so that a phone with another version cannot break a screen', () => {
    for (const deck of DECKS)
      for (const play of [{ picks: ['s9', 'nobody'], seed: 1 }, { picks: ['s99', 's3'], seed: 0 }, { picks: [], seed: Number.NaN }, { picks: [], seed: -3.5 }]) expect([deck, slidesOf(deck, play).length]).toEqual([deck, slidesOf(deck, start).length]);
  });

  it('only points at people who are there, and always gives the same slides for the same taps', () => {
    for (const deck of DECKS)
      for (const { play, slides } of everyWay(deck)) {
        expect(slidesOf(deck, play)).toEqual(slides);
        for (const view of slides.flatMap(views)) {
          const ids = view.people.map((p) => p.id);
          for (const link of view.links) expect(ids.includes(link.from) && ids.includes(link.to) && link.from !== link.to).toBe(true);
          if (view.card) expect(ids).toContain(view.card.to);
          expect(new Set(view.people.map((p) => p.name)).size).toBe(ids.length);
        }
      }
  });
});

describe('simulated nights follow the rules', () => {
  const at = (slides: Slide[], id: string) => last(slides.find((s) => s.id === id)!);

  it('Fortune Teller: yes for the Demon and for the one good player who looks like it, otherwise no', () => {
    for (const { play, slides } of everyWay('fortuneteller').filter((w) => w.play.picks.length === 2)) {
      const card = at(slides, 'table-see').card!.show;
      const yes = play.picks.includes('s2') || play.picks.includes('s3');
      expect(card).toMatchObject({ kind: 'yesno', yes });
      expect(slides.find((s) => s.id === 'table-truth')!.title).toBe(play.picks.includes('s2') ? 'Cleo is the Demon' : yes ? 'A false alarm' : 'Neither is the Demon');
    }
  });

  it('Empath and Chef: another example shows another number', () => {
    for (const deck of ['empath', 'chef'] as const) {
      const numbers = [1, 2, 3].map((seed) => {
        const card = at(slidesOf(deck, { picks: [], seed }), 'table-see').card!.show;
        return card.kind === 'number' ? card.n : -1;
      });
      expect([deck, ...numbers].join()).toBe(`${deck},1,0,2`);
    }
  });

  it('Empath and Chef: the number on the card is the number on the table', () => {
    for (const { slides } of everyWay('empath')) {
      const shown = at(slides, 'table-see').card!.show;
      const table = at(slides, 'table-truth');
      const near = [table.people[1]!, table.people.at(-1)!];
      const count = near.filter((p) => isEvilTeam(teamOf(p.face!))).length;
      expect(shown).toMatchObject({ kind: 'number', n: count });
    }
    for (const { slides } of everyWay('chef')) {
      const { people, links } = at(slides, 'table-truth');
      const count = people.filter((p, i) => isEvilTeam(teamOf(p.face!)) && isEvilTeam(teamOf(people[(i + 1) % people.length]!.face!))).length;
      expect(at(slides, 'table-see').card!.show).toMatchObject({ kind: 'number', n: count });
      expect(links).toHaveLength(count);
    }
  });

  it('Washerwoman, Librarian and Investigator: one of the two really is the character on the card', () => {
    for (const [role, team] of [['washerwoman', 'townsfolk'], ['librarian', 'outsider'], ['investigator', 'minion']] as const)
      for (const { slides } of everyWay(role)) {
        const card = at(slides, 'table-see').card!.show;
        if (card.kind !== 'seats') throw new Error('wrong card');
        const { people } = at(slides, 'table-truth');
        const faces = card.seats.map((id) => people.find((p) => p.id === id)!.face);
        expect(faces.filter((f) => f === card.role)).toHaveLength(1);
        expect(teamOf(card.role!)).toBe(team);
      }
  });

  it('Imp: kills whoever is chosen, except the Soldier, and passes the Demon on when choosing itself', () => {
    for (const { play, slides } of everyWay('imp').filter((w) => w.play.picks.length === 1)) {
      const dead = at(slides, 'table-morning').people.filter((p) => p.dead).map((p) => p.id);
      const [target] = play.picks;
      if (target === 's2') expect(dead).toEqual([]);
      else if (target === 's5') expect(dead).toHaveLength(1);
      else expect(dead).toEqual([target]);
      if (target === 's0') expect(at(slides, 'table-morning').people.filter((p) => p.face === 'imp' && !p.dead)).toHaveLength(1);
    }
  });

  it('Monk: nobody dies, unless it was the Demon who was protected', () => {
    for (const { play, slides } of everyWay('monk').filter((w) => w.play.picks.length === 1))
      expect(at(slides, 'table-morning').people.filter((p) => p.dead)).toHaveLength(play.picks[0] === 's4' ? 1 : 0);
  });

  it('Undertaker and Ravenkeeper: the card shows who that player really is', () => {
    for (const deck of ['undertaker', 'ravenkeeper'] as const) {
      const cast = deck === 'undertaker' ? ['undertaker', 'butler', 'poisoner', 'monk', 'imp', 'chef', 'scarletwoman'] : ['ravenkeeper', 'monk', 'imp', 'chef', 'saint', 'poisoner', 'empath'];
      for (const { play, slides } of everyWay(deck).filter((w) => w.play.picks.length === 1))
        expect(at(slides, 'table-see').card!.show).toMatchObject({ kind: 'role', role: cast[Number(play.picks[0]!.slice(1))] });
    }
  });

  it('Virgin: only a Townsfolk dies for nominating them. Slayer: only the Demon falls', () => {
    const virgin = ['virgin', 'chef', 'imp', 'monk', 'poisoner', 'butler', 'empath'] as const;
    for (const { play, slides } of everyWay('virgin').filter((w) => w.play.picks.length === 1)) {
      const townsfolk = teamOf(virgin[Number(play.picks[0]!.slice(1))]!) === 'townsfolk';
      expect(at(slides, 'table-result').people.filter((p) => p.dead).map((p) => p.id)).toEqual(townsfolk ? play.picks : []);
    }
    for (const { play, slides } of everyWay('slayer').filter((w) => w.play.picks.length === 1))
      expect(at(slides, 'table-result').people.filter((p) => p.dead).map((p) => p.id)).toEqual(play.picks[0] === 's2' ? ['s2'] : []);
  });

  it('Poisoner: information that reaches a poisoned player is false', () => {
    const hit = at(slidesOf('poisoner', { picks: ['s1'], seed: 1 }), 'table-effect');
    expect(hit.people[1]).toMatchObject({ face: 'empath', badge: 'drop', weak: true });
    // This Empath sits between the Poisoner and the Monk, so the truth would be one.
    expect(hit.card!.show.kind === 'number' && hit.card!.show.n !== 1).toBe(true);
    expect(at(slidesOf('poisoner', { picks: ['s4'], seed: 1 }), 'table-effect').card!.show).toMatchObject({ kind: 'yesno', yes: false });
  });

  it('describes each character in the storyteller’s notes', () => {
    for (const id of ROLE_IDS) expect(slidesOf(id, start)[0]!.say).toBe(roleOf(id).ability);
  });
});
