import { describe, expect, it } from 'vitest';
import { ROLES } from '../../src/game/roles';
import { STATUSES, isStatus, statusFrom, statusOf, statusesWith } from '../../src/game/statuses';
import { ROLE_IDS } from '../../src/game/types';

describe('Statuses in the players’ guide', () => {
  it('are poisoned and drunk, and never mistaken for the character called the Drunk', () => {
    expect(STATUSES.map((s) => s.name)).toEqual(['Poisoned', 'Drunk']);
    expect(ROLE_IDS.some(isStatus)).toBe(false);
    for (const status of STATUSES) expect(statusOf(status.id)).toBe(status);
  });

  it('are listed only if tonight’s characters can cause them', () => {
    const names = (ids: Parameters<typeof statusesWith>[0]) => statusesWith(ids).map((s) => s.name);
    expect(names(ROLE_IDS)).toEqual(['Poisoned', 'Drunk']);
    expect(names(ROLE_IDS.filter((id) => id !== 'poisoner'))).toEqual(['Drunk']);
    expect(names(ROLE_IDS.filter((id) => id !== 'drunk'))).toEqual(['Poisoned']);
    expect(names(['imp', 'chef'])).toEqual([]);
  });

  it('say what they mean in no more words than an ability', () => {
    const longest = Math.max(...ROLES.map((r) => r.ability.length));
    for (const { meaning, effect, tips } of STATUSES) {
      expect(meaning.length).toBeLessThanOrEqual(longest);
      expect(effect.points.length).toBeGreaterThan(3);
      expect(tips.length).toBeGreaterThan(0);
    }
  });

  it('are where the Poisoner and the Drunk lead to, and nobody else, and are explained only there', () => {
    expect(ROLES.flatMap((r) => (statusFrom(r.id) ? [[r.name, statusFrom(r.id)!.name]] : []))).toEqual([['Drunk', 'Drunk'], ['Poisoner', 'Poisoned']]);
    for (const { cause, effect } of STATUSES) {
      const own = JSON.stringify(ROLES.find((r) => r.id === cause));
      for (const point of effect.points) expect(own).not.toContain(point);
    }
  });
});
