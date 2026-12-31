import { describe, expect, it } from 'vitest';
import { TOKEN_LABEL, tokenLabels } from '../../src/game/effects';
import { currentStep, finishStep, startNight } from '../../src/game/game';
import { defaultControls, toPublicState } from '../../src/game/publicState';
import { seededRng } from '../../src/game/random';
import { roleName } from '../../src/game/roles';
import type { Game, RoleId, Token, TokenKind } from '../../src/game/types';
import { ALL, table } from './helpers';

const SHOWN_TWO = ['washerwoman', 'librarian', 'investigator'] as const;

/** What the public screen writes below the names while the Spy looks at the Grimoire. */
const signs = (game: Game): Map<string, string[]> => {
  const state = toPublicState(game, defaultControls(), { card: { kind: 'grimoire' }, guide: '', tips: true, joinUrl: null, lesson: null, tracks: null, now: 0 });
  return new Map(state.grimoire!.map((s) => [s.id, s.tokens]));
};
const sign = (kind: TokenKind, source: RoleId | null = null, label?: string): Token => ({ id: `${kind}${source}`, kind, source, ...(label === undefined ? {} : { label }) });

describe('the signs that the Spy reads below the names', () => {
  it('say whose clue somebody is, and that it is the clue that is false', () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = seededRng(seed);
      const game = table(...SHOWN_TWO, 'spy', 'imp', 'recluse', 'butler', 'monk', 'chef', 'mayor');
      startNight(game, ALL, rng);
      const shown = new Map<RoleId, { targets: string[]; role: RoleId | null }>();
      while (currentStep(game).role !== 'spy' || currentStep(game).type !== 'role') {
        const { key, type, role } = currentStep(game);
        const answer = game.night.answers[key];
        if (type === 'role' && role && answer && SHOWN_TWO.some((id) => id === role)) shown.set(role, { targets: answer.targets, role: answer.role });
        finishStep(game, ALL, rng);
      }
      expect([...shown.keys()]).toEqual(SHOWN_TWO);
      const read = signs(game);
      for (const [who, { targets, role }] of shown) {
        const about = (id: string) => read.get(id)!.filter((text) => text.includes(roleName(who)));
        expect(targets.flatMap(about).map((text) => text.split(' for ')[0]).sort()).toEqual(['Clue', 'False clue']);
        const holder = targets.find((id) => game.seats.find((s) => s.id === id)!.role === role);
        if (holder) expect(about(holder)[0]).toMatch(/^Clue for the /);
        // And nobody else has anything to do with it.
        for (const { id } of game.seats) if (!targets.includes(id)) expect(about(id)).toEqual([]);
      }
      for (const text of [...read.values()].flat()) if (/clue/i.test(text)) expect(text).toMatch(/^(Clue|False clue) for the (Washerwoman|Librarian|Investigator)/);
    }
    expect(Object.values(TOKEN_LABEL)).not.toContain('Wrong');
  });

  it('say once what several of them have in common', () => {
    expect(tokenLabels([sign('wrong', 'washerwoman')])).toEqual(['False clue for the Washerwoman']);
    expect(tokenLabels(SHOWN_TWO.map((id) => sign('wrong', id)))).toEqual(['False clue for the Washerwoman, the Librarian and the Investigator']);
    expect(tokenLabels([sign('townsfolk', 'washerwoman'), sign('poisoned', 'poisoner'), sign('wrong', 'librarian'), sign('minion', 'investigator')])).toEqual([
      'Clue for the Washerwoman and the Investigator',
      'Poisoned',
      'False clue for the Librarian',
    ]);
    expect(tokenLabels([sign('spent', 'virgin'), sign('spent', 'slayer')])).toEqual(['No ability']);
    expect(tokenLabels([])).toEqual([]);
  });

  it('leave the storyteller’s own words alone', () => {
    expect(tokenLabels([sign('custom', null, ' Wrong seat '), sign('outsider', 'librarian')])).toEqual(['Wrong seat', 'Clue for the Librarian']);
    expect(tokenLabels([sign('custom', null, '  ')])).toEqual([TOKEN_LABEL.custom]);
  });
});
