import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DECKS, DOES, SLIDES_VERSION, ofType, pictureSlides, sixes, slidesOf, wakesUp, type DeckId, type Play, type Slide, type TableView } from '../../src/game/lessons';
import { OFFICIAL } from '../../src/game/presets';
import { TEAMS, isEvilTeam, roleOf, teamOf } from '../../src/game/roles';
import { ROLE_IDS, TB_IDS, type RoleId } from '../../src/game/types';

const start: Play = { picks: [], seed: 1, actor: null, round: 0, yes: null, number: null, guess: null, pass: false };
const words = (text: string) => text.split(/\s+/).filter(Boolean);
const views = (slide: Slide): TableView[] => (slide.scene.kind === 'table' ? [slide.scene.view] : []);
const table = (slide: Slide | undefined): TableView => views(slide!)[0]!;
const scenes = (deck: DeckId) => pictureSlides(deck, []).map(({ scene }) => (scene.kind === 'picture' ? scene.picture : scene.kind));

/** Every way a deck can go: nobody tapped yet, or anybody who can be. */
function everyWay(deck: DeckId): Array<{ picks: string[]; slides: Slide[] }> {
  const asks = pictureSlides(deck, []).find((s) => s.pick);
  const ids = asks ? table(asks).people.map((p) => p.id).filter((id) => !asks.pick!.blocked.includes(id)) : [];
  return [[], ...ids.map((id) => [id])].map((picks) => ({ picks, slides: pictureSlides(deck, picks) }));
}

describe('tutorials', () => {
  it('begin with what games like this are about, then what is different here, the types of characters, and how to play', () => {
    expect(DECKS).toEqual(['genre', 'intro', 'types', 'game', 'numbers', ...ROLE_IDS]);
    for (const role of ROLE_IDS) {
      const [meet, ...more] = pictureSlides(role, []);
      expect(meet!.scene).toMatchObject({ kind: 'role', role });
      expect(meet!.say).toBe(roleOf(role).ability);
      expect([role, more.length > 0 || wakesUp(role)]).toEqual([role, true]);
    }
  });

  it('introduce the game in the order that was asked for: like Mafia, everyone plays, good, its goal, evil, its goal', () => {
    const slides = pictureSlides('intro', []);
    expect(scenes('intro')).toEqual(['similar', 'everyone', 'good', 'table', 'evil', 'table']);
    expect(slides[0]!.title).toMatch(/werewolf.*mafia/i);
    // Whoever knows those games knows this as well.
    for (const { title, line, say } of slides) expect(`${title} ${line} ${say}`).not.toMatch(/majority|know each other/i);
    // Good wins when the Demon has been voted out.
    const won = table(slides[3]);
    const demon = won.people.find((p) => p.face === 'imp')!;
    expect(demon).toMatchObject({ dead: true, lit: true });
    expect(won.sky).toBe('day');
    expect(won.people.filter((p) => p.dead)).toEqual([demon]);
    expect(won.people.filter((p) => p.hand === 'up').length).toBeGreaterThanOrEqual(won.people.length / 2);
    // Evil wins with the Demon and one other player alive, and everybody else dead already.
    const lost = table(slides[5]);
    expect(lost.people.filter((p) => !p.dead).map((p) => p.face)).toEqual(['imp', null]);
    expect(lost.people.filter((p) => p.dead)).toHaveLength(5);
    expect(lost.links).toEqual([]);
  });

  it('explain Mafia and its relatives without a single word that only our game has', () => {
    const slides = pictureSlides('genre', []);
    expect(scenes('genre')).toEqual(['games', 'table', 'table', 'table', 'table', 'ending']);
    for (const { title, line, say } of slides) expect(`${title} ${line} ${say}`).not.toMatch(/demon|minion|townsfolk|outsider|storyteller|ability|execut/i);
    for (const { people } of slides.flatMap(views)) {
      expect(people.every((p) => p.figure && p.face === null)).toBe(true);
      expect(people.filter((p) => p.figure === 'wolf').map((p) => p.id)).toEqual(['s2', 's6']);
    }
    // Two wolves strike in the night, that player is dead in the morning, and by day the table votes.
    const [, , night, day, vote] = slides.map((s) => views(s)[0]);
    const victim = night!.links[0]!.to;
    expect(night!.links.map((l) => [l.from, l.kind])).toEqual([['s2', 'kill'], ['s6', 'kill']]);
    expect(night!.people.filter((p) => p.eyes === 'open').map((p) => p.id)).toEqual(['s2', 's6']);
    for (const later of [day!, vote!]) expect(later.people.filter((p) => p.dead).map((p) => p.id)).toEqual([victim]);
  });

  it('show all four types of characters at once, then each of them, and how many there are', () => {
    const slides = pictureSlides('types', []);
    expect(scenes('types')).toEqual(['kinds', 'townsfolk', 'outsider', 'minion', 'demon', 'numbers']);
    expect(slides.slice(1, 5).map((s) => s.team)).toEqual(['townsfolk', 'outsider', 'minion', 'demon']);
    // The same slide is there by itself, for looking something up.
    expect(pictureSlides('numbers', [])).toEqual(slides.slice(-1));
  });

  it('say how many of each type there are at this table, without a word about the real game', () => {
    const chairs = (players: number, gaps = 0) => Array.from({ length: players + gaps }, (_, i) => ({ id: `s${i}`, name: `P${i}`, empty: i >= players }));
    const said = (players: number, gaps?: number, listed?: readonly RoleId[]) => (['types', 'numbers'] as const).map((deck) => slidesOf(deck, { ...start, listed }, chairs(players, gaps)).at(-1)!.say);
    expect(said(9)[0]).toBe('There are 9 of you. That means 5 Townsfolk, 2 Outsiders, 1 Minion and 1 Demon.');
    expect(said(13)[0]).toBe('There are 13 of you. That means 9 Townsfolk, no Outsiders, 3 Minions and 1 Demon.');
    // Whoever can change the numbers is named, but only if players find them in their guide as well.
    const [tb, bmr] = OFFICIAL.map((p) => p.roles) as [RoleId[], RoleId[]];
    const [baron, godfather, both, none] = [tb, bmr, ROLE_IDS, tb.filter((id) => id !== 'baron')].map((listed) => said(9, 0, listed)[0]!.replace(said(9)[0]!, '').trim());
    expect(baron).toBe('A Baron adds two Outsiders and takes away two Townsfolk, and I would not tell you.');
    expect(godfather).toBe('A Godfather adds or takes away one Outsider, and I would not tell you.');
    expect(both).toBe('A Baron or a Godfather changes these numbers, and I would not tell you.');
    expect(none).toBe('');
    for (let players = 0; players <= 20; players++) {
      const [types, numbers] = said(players);
      expect(types).toBe(numbers);
      // Somebody who left a gap does not count.
      expect(said(players, 2)[0]).toBe(types);
      expect([players, /^There are \d+ of you/.test(types!)]).toEqual([players, players >= 5 && players <= 15]);
      for (const listed of [tb, bmr, ROLE_IDS]) for (const say of said(players, 0, listed)) expect([players, say.length <= 260]).toEqual([players, true]);
      // Everybody is something.
      const [, ...each] = (types!.match(/\d+|\bno\b/g) ?? []).map((n) => (n === 'no' ? 0 : Number(n)));
      if (players >= 5 && players <= 15) expect([players, each.length, each.reduce((sum, n) => sum + n, 0)]).toEqual([players, 4, players]);
    }
  });

  it('show the characters of the preset, and never one that nobody can be', () => {
    const [tb, bmr] = OFFICIAL.map((p) => p.roles) as [RoleId[], RoleId[]];
    const three = (roles: RoleId[]) => TEAMS.map((team) => ofType(roles, team).slice(0, 3).join());
    expect(three(tb)).toEqual(['empath,monk,slayer', 'drunk,recluse,saint', 'poisoner,spy,baron', 'imp']);
    expect(three(bmr)).toEqual(['chambermaid,innkeeper,professor', 'goon,tinker,moonchild', 'godfather,assassin,mastermind', 'zombuul,pukka,shabaloth']);
    const own: RoleId[] = [...bmr.slice(3, 9), 'ogre', 'marionette', 'imp'];
    for (const list of [tb, bmr, own]) for (const team of TEAMS) expect(ofType(list, team).sort()).toEqual(list.filter((id) => teamOf(id) === team).sort());
    // Nothing to show is no picture, so then it is the best known ones.
    expect(ofType(['chef', 'spy', 'imp'], 'outsider').sort()).toEqual(TB_IDS.filter((id) => teamOf(id) === 'outsider').sort());
    for (const list of [tb, bmr, [...ROLE_IDS]]) {
      const sets = sixes(list);
      expect(sets).toHaveLength(Math.floor(list.length / 6));
      expect(new Set(sets.flat()).size).toBe(sets.length * 6);
      for (const set of sets) expect([set.length, set.some((id) => isEvilTeam(teamOf(id))), set.some((id) => !isEvilTeam(teamOf(id)))]).toEqual([6, true, true]);
    }
    expect(sixes(['chef', 'monk', 'spy', 'imp']).map((set) => set.length)).toEqual([4]);
  });

  it('say in a few words what everybody but the Demon does', () => {
    for (const id of ROLE_IDS) {
      const does = DOES[id];
      if (teamOf(id) === 'demon') expect([id, does]).toEqual([id, undefined]);
      else expect([id, does, does !== undefined && words(does).length <= 4 && does.length <= 19]).toEqual([id, does, true]);
    }
  });

  it('go through a night and a day as a player lives them, and end with the same two goals', () => {
    const slides = pictureSlides('game', []);
    expect(slides.map((s) => s.id)).toEqual([
      ...['join', 'sleep', 'learn', 'point', 'truth', 'morning'],
      ...['table-talk', 'table-meet', 'table-nominate', 'table-vote', 'table-execute', 'table-dead'],
      ...['table-good', 'table-evil'],
    ]);
    const goals = pictureSlides('intro', []).filter((s) => ['table-good', 'table-evil'].includes(s.id));
    expect(slides.slice(-2).map(({ title, line, scene }) => ({ title, line, scene }))).toEqual(goals.map(({ title, line, scene }) => ({ title, line, scene })));
    const at = (id: string) => table(slides.find((s) => s.id === id));
    // As many hands as the number in the middle says, and enough of them.
    const [nominated, vote] = [at('table-nominate').links[0]!.to, at('table-vote')];
    const alive = vote.people.filter((p) => !p.dead).length;
    expect(vote.people.filter((p) => p.hand === 'up')).toHaveLength(vote.middle!.number!);
    expect(vote.middle).toEqual({ number: Math.ceil(alive / 2), word: `of ${alive}` });
    // It is the same player from the nomination to the execution.
    expect(vote.people.find((p) => p.lit)!.id).toBe(nominated);
    expect(at('table-execute').people.find((p) => p.lit)).toMatchObject({ id: nominated, dead: true });
    // Nobody who is dead has died without anybody hearing of it.
    expect(at('table-dead').people.filter((p) => p.dead && (p.talks || p.hand))).toHaveLength(2);
  });

  it('say with a second face what somebody looks like, believes, or can do', () => {
    const second = (deck: DeckId) => pictureSlides(deck, []).flatMap(views).flatMap((v) => v.people.filter((p) => p.also).map((p) => [p.face, p.also]));
    expect(second('recluse')).toEqual([['recluse', 'imp']]);
    expect(second('marionette')).toEqual([['marionette', 'empath']]);
    expect(second('boffin')).toEqual([['imp', 'empath']]);
    expect(second('dreamer')).toEqual([['mayor', 'poisoner']]);
    expect(second('philosopher')).toEqual([['philosopher', 'monk'], ['philosopher', 'monk']]);
    for (const deck of DECKS) if (!['recluse', 'marionette', 'boffin', 'dreamer', 'philosopher'].includes(deck)) expect([deck, second(deck)]).toEqual([deck, []]);
  });

  it('never overload a slide with text', () => {
    for (const deck of DECKS)
      for (const { slides } of everyWay(deck))
        for (const { title, line = '', scene } of slides) {
          if (scene.kind === 'role') expect([deck, scene.short, words(scene.short).length <= 7, words(scene.when ?? '').length <= 5]).toEqual([deck, scene.short, true, true]);
          // One line on a television.
          expect([deck, title, title.length <= 28 && words(title).length <= 6]).toEqual([deck, title, true]);
          expect([deck, line, line.length <= 34 && words(line).length <= 6]).toEqual([deck, line, true]);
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

  it('have a new number whenever they change, so that a page with older ones can say so', () => {
    const all = DECKS.map((deck) => pictureSlides(deck, []).map(({ title, line, scene }) => [title, line, scene.kind === 'picture' ? scene.picture : scene.kind]));
    const print = createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 8);
    // Different? Then raise SLIDES_VERSION, and write down both values here.
    expect([SLIDES_VERSION, print]).toEqual([5, '5223d02c']);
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
    const dead = (slides: Slide[]) => table(slides.find((s) => s.id === 'table-result')).people.filter((p) => p.dead).map((p) => p.id);
    for (const { picks, slides } of everyWay('virgin').filter((w) => w.picks.length === 1)) expect(dead(slides)).toEqual(teamOf(virgin[Number(picks[0]!.slice(1))]!) === 'townsfolk' ? picks : []);
    for (const { picks, slides } of everyWay('slayer').filter((w) => w.picks.length === 1)) expect(dead(slides)).toEqual(picks[0] === 's2' ? ['s2'] : []);
  });
});
