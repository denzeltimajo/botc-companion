import { useState } from 'react';
import { act, enabledRoles, useGame } from '../../app/store';
import { setHerring } from '../../game/game';
import { secureRng } from '../../game/random';
import { alignmentOf, teamOf } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import { bluffChoices, pickBelief, pickBluffs, pickHerring } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { IconButton } from '../../ui/Controls';
import { RolePicker } from './RolePicker';
import { NamePills, RoleChip } from './marks';

/** Decisions the rules leave to the storyteller. All made at random, all replaceable. */
export function Secrets() {
  const game = useGame((g) => g);
  const [picking, setPicking] = useState<{ kind: 'bluff'; index: number } | { kind: 'belief'; seat: string } | { kind: 'herring' } | null>(null);
  const everyone = players(game);
  const drunk = everyone.find((s) => s.role === 'drunk');
  const teller = everyone.find((s) => s.role === 'fortuneteller');
  const herring = everyone.find((s) => s.tokens.some((t) => t.kind === 'herring'));
  const pool = bluffChoices(game, enabledRoles());

  return (
    <div className="secrets">
      <p className="fine dim">Picked for you, and shown to you when the time comes. Tap to change.</p>
      <section>
        <h3 className="micro dim">Safe for the Demon to claim</h3>
        <div className="chips">
          {game.bluffs.map((id, index) => (
            <RoleChip key={id} role={id} onClick={() => setPicking({ kind: 'bluff', index })} />
          ))}
          <IconButton icon="dice" label="Pick three others" onClick={() => act('Change bluffs', (g) => void (g.bluffs = pickBluffs(g, enabledRoles(), secureRng)))} />
        </div>
      </section>
      {drunk && (
        <section>
          <h3 className="micro dim">{seatName(game, drunk.id)} is the Drunk and thinks they are the</h3>
          <div className="chips">
            <RoleChip role={drunk.believes} onClick={() => setPicking({ kind: 'belief', seat: drunk.id })} />
            <IconButton
              icon="dice"
              label="Pick another"
              onClick={() =>
                act('Change belief', (g) => {
                  const seat = seatById(g, drunk.id)!;
                  seat.believes = pickBelief(g, enabledRoles(), secureRng, seat.believes);
                })
              }
            />
          </div>
        </section>
      )}
      {teller && (
        <section>
          <h3 className="micro dim">Always looks like the Demon to the Fortune Teller</h3>
          <div className="chips">
            <button type="button" className="chip" onClick={() => setPicking(picking?.kind === 'herring' ? null : { kind: 'herring' })}>
              <span className="caps">{herring ? seatName(game, herring.id) : 'Nobody'}</span>
            </button>
            <IconButton icon="dice" label="Pick someone else" onClick={() => act('Change red herring', (g) => setHerring(g, pickHerring(g, secureRng, herring?.id)))} />
          </div>
          {picking?.kind === 'herring' && (
            <NamePills
              label="Red herring"
              ids={everyone.filter((s) => s.role && alignmentOf(s.role) === 'good').map((s) => s.id)}
              value={herring?.id ?? null}
              name={(id) => seatName(game, id)}
              onPick={(id) => {
                act('Change red herring', (g) => setHerring(g, id));
                setPicking(null);
              }}
            />
          )}
        </section>
      )}

      {picking?.kind === 'bluff' && (
        <RolePicker
          title="Safe to claim"
          value={game.bluffs[picking.index] ?? null}
          options={(id) => pool.includes(id)}
          onClose={() => setPicking(null)}
          onPick={(id: RoleId) => {
            act('Change bluff', (g) => {
              const swap = g.bluffs.indexOf(id);
              if (swap >= 0) g.bluffs[swap] = g.bluffs[picking.index]!;
              g.bluffs[picking.index] = id;
            });
            setPicking(null);
          }}
        />
      )}
      {picking?.kind === 'belief' && (
        <RolePicker
          title="Thinks they are the…"
          value={drunk?.believes ?? null}
          options={(id) => teamOf(id) === 'townsfolk' && !everyone.some((s) => s.role === id)}
          onClose={() => setPicking(null)}
          onPick={(id) => {
            act('Change belief', (g) => void (seatById(g, picking.seat)!.believes = id));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
