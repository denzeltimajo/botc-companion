import { useState } from 'react';
import { act, enabledRoles, listRole, useGame } from '../../app/store';
import { meaningOf } from '../../game/coach';
import { TOKEN_LABEL, placeToken, reviveSeat } from '../../game/effects';
import { assignRole, dieByHand, markTold, setHerring } from '../../game/game';
import { secureRng } from '../../game/random';
import { roleName } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import type { RoleId, TokenKind } from '../../game/types';
import { HoldButton, IconButton, Pill, Segments, Sheet, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { AboutSheet, topicOf } from './About';
import { BeliefPicker } from './BeliefPicker';
import { RolePicker } from './RolePicker';
import { MarkIcon, RoleChip, markTitle } from './marks';
import { showCards } from './session';

const ADDABLE: Array<{ kind: TokenKind; source: RoleId }> = [
  { kind: 'poisoned', source: 'poisoner' },
  { kind: 'protected', source: 'monk' },
  { kind: 'herring', source: 'fortuneteller' },
  { kind: 'master', source: 'butler' },
  { kind: 'spent', source: 'virgin' },
  { kind: 'spent', source: 'slayer' },
  { kind: 'newdemon', source: 'scarletwoman' },
];

/** Everything about one player. The private half stays shut by day until it is held open. */
export function SeatSheet({ id, revealed, theme, onClose }: { id: string; revealed: boolean; theme: 'night' | 'day'; onClose: () => void }) {
  const game = useGame((g) => g);
  const seat = seatById(game, id);
  const [unlocked, setUnlocked] = useState(false);
  const [picking, setPicking] = useState<'role' | 'belief' | null>(null);
  const [about, setAbout] = useState(false);
  const [note, setNote] = useState('');
  // Someone without a character has nothing to hide, which keeps recording a hand-drawn bag quick.
  const [blank] = useState(seat?.role == null);
  if (!seat) return null;

  const name = seatName(game, id);
  const started = game.stage !== 'setup';
  const open = revealed || unlocked || blank;
  const holder = (role: RoleId) => players(game).find((s) => s.role === role && s.id !== id);

  if (picking === 'role')
    return (
      <RolePicker
        title={`${name} is the…`}
        value={seat.role}
        note={(role) => (holder(role) ? seatName(game, holder(role)!.id) : null)}
        onClose={() => setPicking(null)}
        onPick={(role) => {
          listRole(role);
          act('Change character', (g) => assignRole(g, id, role, enabledRoles(), secureRng));
          setPicking(null);
        }}
      />
    );
  if (picking === 'belief') return <BeliefPicker id={id} onClose={() => setPicking(null)} />;

  // By day, what the town has been told. An unannounced death must not show here either.
  const alive = open ? seat.alive : !seat.shownDead;

  return (
    <Sheet title={name} onClose={onClose} theme={theme}>
      {started && (
        <section className="stack">
          <Segments
            label="Alive or dead"
            value={alive ? 'alive' : 'dead'}
            options={[
              { value: 'alive', label: 'Alive' },
              { value: 'dead', label: 'Dead' },
            ]}
            onChange={(value) =>
              act(value === 'dead' ? `${name} dies` : `${name} lives`, (g) => (value === 'dead' ? dieByHand(g, id, enabledRoles(), secureRng) : reviveSeat(g, id)))
            }
          />
          {!alive && (
            <Switch
              checked={seat.ghostVote}
              onChange={(on) => act('Change dead vote', (g) => void (seatById(g, id)!.ghostVote = on))}
              note="Each dead player votes once more in the whole game."
            >
              Still has a vote
            </Switch>
          )}
        </section>
      )}

      {!open ? (
        <HoldButton className="unlock" onDone={() => setUnlocked(true)}>
          Hold to open private details
        </HoldButton>
      ) : (
        <section className="stack">
          <div className="line">
            <RoleChip role={seat.role} onClick={() => setPicking('role')} />
            {seat.role && (
              <Pill
                icon="phone"
                onClick={() => {
                  const shown = seat.role === 'drunk' ? seat.believes : seat.role;
                  if (shown) showCards([{ kind: 'role', lead: 'You are the', role: shown, own: true }], { viewer: id });
                  act(null, (g) => markTold(g, id));
                  onClose();
                }}
              >
                Show them
              </Pill>
            )}
          </div>
          {seat.role && (
            <button type="button" className="aside" onClick={() => setAbout(true)}>
              <Icon name="help" /> <span>What the {roleName(seat.role)} does</span>
            </button>
          )}
          {seat.role === 'drunk' && (
            <div className="line">
              <span className="micro dim">Thinks they are</span>
              <RoleChip role={seat.believes} onClick={() => setPicking('belief')} />
            </div>
          )}

          {seat.tokens.length > 0 && <h3 className="micro dim">Signs</h3>}
          {seat.tokens.length > 0 && (
            <ul className="ledger marks">
              {seat.tokens.map((token) => (
                <li key={token.id}>
                  <span className="marks__name">
                    <MarkIcon token={token} />
                    <span>
                      {markTitle(token)}
                      <small>{meaningOf(token)}</small>
                    </span>
                  </span>
                  <IconButton
                    icon="close"
                    label={`Remove ${markTitle(token)}`}
                    onClick={() =>
                      act('Remove reminder', (g) => {
                        const target = seatById(g, id)!;
                        target.tokens = target.tokens.filter((t) => t.id !== token.id);
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="micro dim">Add a sign</p>
          <div className="names">
            {ADDABLE.map(({ kind, source }) => (
              <Pill
                key={`${kind}${source}`}
                onClick={() =>
                  act(`Add ${TOKEN_LABEL[kind].toLowerCase()}`, (g) => (kind === 'herring' ? setHerring(g, id) : placeToken(g, id, kind, source)))
                }
              >
                <MarkIcon token={{ kind, source }} /> {TOKEN_LABEL[kind]}
                {kind === 'spent' && ` · ${roleName(source)}`}
              </Pill>
            ))}
          </div>
          <form
            className="add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.trim()) return;
              act('Add note', (g) => placeToken(g, id, 'custom', null, { label: note.trim() }));
              setNote('');
            }}
          >
            <input className="field" aria-label="Your own reminder" placeholder="Your own reminder" maxLength={28} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="submit" className="icon-button" aria-label="Add reminder" disabled={!note.trim()}>
              <Icon name="plus" />
            </button>
          </form>
        </section>
      )}
      {about && seat.role && <AboutSheet game={game} topic={topicOf(seat.role, id)} theme={theme} onClose={() => setAbout(false)} />}
    </Sheet>
  );
}
