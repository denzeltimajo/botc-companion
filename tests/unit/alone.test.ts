import { describe, expect, it } from 'vitest';
import { WITHOUT_NAMES, ownWords } from '../../src/game/alone';
import { OFFICIAL } from '../../src/game/presets';
import { ROLES, TEAM_LABEL, namedIn } from '../../src/game/roles';
import { ROLE_IDS, type RoleId } from '../../src/game/types';

const guideOf = (id: RoleId) => {
  const { how, tips } = ROLES.find((r) => r.id === id)!;
  return [...how, ...(tips.play ?? [])];
};
/** Every list a table may really play with, and one character with nobody else. */
const LISTS: Array<readonly RoleId[]> = [ROLE_IDS, ...OFFICIAL.map((p) => p.roles), []];

describe('what players read about their own character', () => {
  it.each(ROLES.map((r) => [r.name, r] as const))('%s: names nobody else, and is like nobody else', (_, role) => {
    for (const listed of LISTS) {
      const { wakes, how, play } = ownWords(role.id, listed);
      for (const line of [role.ability, wakes, ...how, ...play]) {
        expect(
          namedIn(line).filter((id) => id !== role.id),
          line,
        ).toEqual([]);
        expect(line).not.toMatch(/\b(works? like|the same as|similar to|as with|just like|unlike) (a|an|the) [A-Z]/);
      }
      expect(how.length, 'something to read behind the description').toBeGreaterThan(0);
      expect(new Set([...how, ...play]).size, 'nothing twice').toBe(how.length + play.length);
    }
  });

  it('says everything that the guide says to somebody who has the character', () => {
    for (const { id } of ROLES) {
      const { how, play } = ownWords(id, ROLE_IDS);
      const own = [...how, ...play];
      for (const line of guideOf(id)) expect(own, `${id}: ${line}`).toContain(WITHOUT_NAMES[line] ?? line);
    }
  });

  it('has another version of exactly those sentences that name somebody', () => {
    const naming = ROLES.flatMap((r) => guideOf(r.id).filter((line) => namedIn(line).some((id) => id !== r.id)));
    expect(new Set(Object.keys(WITHOUT_NAMES))).toEqual(new Set(naming));
  });

  it('is short, complete sentences, in the words of the guide', () => {
    for (const [long, short] of Object.entries(WITHOUT_NAMES)) {
      expect(short).toMatch(/^[A-Z][^]*[.”]$/);
      expect(short.length, short).toBeLessThanOrEqual(Math.max(150, long.length + 40));
      expect(short).not.toMatch(/['"]|—|\b(he|she|him|her|his|hers)\b|colour|favour|neighbour|afterwards/);
    }
  });

  it('leaves out what cannot happen in this game', () => {
    const all = ownWords('empath', ['empath', 'recluse', 'spy']).how;
    expect(all).toHaveLength(2);
    expect(ownWords('empath', ['empath', 'chef']).how).toEqual(all.slice(0, 1));
  });

  it('explains what being drunk or poisoned means to whoever brings it about', () => {
    expect(ownWords('poisoner', []).how.at(-1)).toMatch(/poisoned, their ability does not work/);
    expect(ownWords('sailor', []).how.at(-1)).toMatch(/drunk, their ability does not work/);
    expect(ownWords('chef', []).how.join()).not.toMatch(/their ability does not work/);
  });

  it('knows its way in the guide even if the character is not listed there', () => {
    expect(ownWords('imp', []).how.join()).toMatch(/becomes the new Imp/);
  });

  it('never needs more than the four types to be understood', () => {
    expect(Object.values(TEAM_LABEL).map((t) => t.one)).toEqual(['Townsfolk', 'Outsider', 'Minion', 'Demon']);
  });
});
