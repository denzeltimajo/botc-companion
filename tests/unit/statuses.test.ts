import { describe, expect, it } from 'vitest';
import { ROLES } from '../../src/game/roles';
import { STATUS_IDS, isStatus, statusFrom, statusOf, statusesWith } from '../../src/game/statuses';
import { BMR_IDS, ROLE_IDS, TB_IDS, type RoleId } from '../../src/game/types';

const TABLES: Array<readonly RoleId[]> = [TB_IDS, BMR_IDS, ROLE_IDS, ['imp', 'poisoner', 'sailor', 'monk'], ['pukka', 'drunk', 'empath'], ['courtier', 'imp', 'chef']];

describe('Statuses in the players’ guide', () => {
  it('are poisoned and drunk, and never mistaken for the character called the Drunk', () => {
    expect(STATUS_IDS.map((id) => statusOf(id).name)).toEqual(['Poisoned', 'Drunk']);
    expect(ROLE_IDS.some(isStatus)).toBe(false);
  });

  it('are listed only if tonight’s characters can cause them', () => {
    const names = (ids: readonly RoleId[]) => statusesWith(ids).map((id) => statusOf(id).name);
    expect(names(TB_IDS)).toEqual(['Poisoned', 'Drunk']);
    expect(names(TB_IDS.filter((id) => id !== 'poisoner'))).toEqual(['Drunk']);
    expect(names(TB_IDS.filter((id) => id !== 'drunk'))).toEqual(['Poisoned']);
    expect(names(['imp', 'chef'])).toEqual([]);
    expect(names(BMR_IDS)).toEqual(['Poisoned', 'Drunk']);
    expect(names(['pukka', 'fool'])).toEqual(['Poisoned']);
    expect(names(['po', 'minstrel'])).toEqual(['Drunk']);
  });

  it('say what they mean in no more words than an ability', () => {
    const longest = Math.max(...ROLES.map((r) => r.ability.length));
    for (const listed of TABLES)
      for (const id of statusesWith(listed)) {
        const { meaning, effect, tips } = statusOf(id, listed);
        expect(meaning.length).toBeLessThanOrEqual(longest);
        expect(effect.points.length).toBeGreaterThan(3);
        expect(effect.points.every((p) => p.length > 20 && !/undefined|  /.test(p))).toBe(true);
        expect(tips.length).toBeGreaterThan(0);
      }
  });

  it('only talk about characters who are on the list', () => {
    for (const listed of TABLES)
      for (const id of statusesWith(listed)) {
        const { meaning, effect, tips } = statusOf(id, listed);
        const text = [meaning, ...effect.points, ...tips].join(' ');
        for (const { id: role, name } of ROLES) if (!listed.includes(role) && name !== 'Drunk') expect([listed.length, name, new RegExp(`\\b${name}\\b`).test(text)]).toEqual([listed.length, name, false]);
      }
  });

  it('are where those who cause them lead to, and nobody else, and are explained only there', () => {
    const leads = Object.fromEntries(ROLES.flatMap((r) => (statusFrom(r.id) ? [[r.id, statusOf(statusFrom(r.id)!.id).name]] : [])));
    expect(leads).toEqual({ drunk: 'Drunk', poisoner: 'Poisoned', sailor: 'Drunk', innkeeper: 'Drunk', courtier: 'Drunk', minstrel: 'Drunk', goon: 'Drunk', philosopher: 'Drunk', pukka: 'Poisoned' });
    for (const { id } of ROLES) {
      const from = statusFrom(id);
      if (!from) continue;
      const own = JSON.stringify(ROLES.find((r) => r.id === id));
      for (const point of statusOf(from.id, [id]).effect.points) expect(own).not.toContain(point);
    }
  });
});
