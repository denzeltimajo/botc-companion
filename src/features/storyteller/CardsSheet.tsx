import { useState } from 'react';
import { useGame } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { players, seatName } from '../../game/seating';
import type { RoleId, Team } from '../../game/types';
import { Pill, Sheet } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { RolePicker } from './RolePicker';
import { showCards } from './session';

/** These two say outright which team the players are on, so the card may use its color. */
const TEAM_OF_LEAD: Record<string, { team: Team }> = { 'This is the Demon': { team: 'demon' }, 'These are the Minions': { team: 'minion' } };

/** Any card, any time, for the moments no assistant can predict. */
export function CardsSheet({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const [role, setRole] = useState<{ lead: string } | null>(null);
  const [seats, setSeats] = useState<{ lead: string; ids: string[] } | null>(null);
  const [text, setText] = useState('');

  const show = (card: ShowCard) => {
    showCards([card]);
    onClose();
  };

  if (role)
    return <RolePicker title={`${role.lead}…`} value={null} onClose={() => setRole(null)} onPick={(id: RoleId) => show({ kind: 'role', lead: role.lead, role: id })} />;

  return (
    <Sheet title="Show a player" onClose={onClose}>
      <div className="stack">
        <section>
          <h3 className="micro dim">Answer</h3>
          <div className="names">
            <Pill icon="check" onClick={() => show({ kind: 'yesno', yes: true, note: '' })}>
              Yes
            </Pill>
            <Pill icon="close" onClick={() => show({ kind: 'yesno', yes: false, note: '' })}>
              No
            </Pill>
            {[0, 1, 2, 3, 4].map((n) => (
              <Pill key={n} label={`Number ${n}`} onClick={() => show({ kind: 'number', n, note: '' })}>
                {n}
              </Pill>
            ))}
          </div>
        </section>
        <section>
          <h3 className="micro dim">Character</h3>
          <div className="names">
            {['You are the', 'This player is the', 'You are now the', 'This is not in play'].map((lead) => (
              <Pill key={lead} onClick={() => setRole({ lead })}>
                {lead}…
              </Pill>
            ))}
          </div>
        </section>
        <section>
          <h3 className="micro dim">Players</h3>
          <div className="names">
            {['This is the Demon', 'These are the Minions', 'You learn about', 'Your master is'].map((lead) => (
              <Pill key={lead} active={seats?.lead === lead} onClick={() => setSeats(seats?.lead === lead ? null : { lead, ids: [] })}>
                {lead}…
              </Pill>
            ))}
          </div>
          {seats && (
            <div className="subpick">
              <div className="names">
                {players(game).map((s) => (
                  <Pill
                    key={s.id}
                    active={seats.ids.includes(s.id)}
                    onClick={() => setSeats({ ...seats, ids: seats.ids.includes(s.id) ? seats.ids.filter((id) => id !== s.id) : [...seats.ids, s.id] })}
                  >
                    {seatName(game, s.id)}
                  </Pill>
                ))}
              </div>
              <button type="button" className="link micro" disabled={seats.ids.length === 0} onClick={() => show({ kind: 'seats', lead: seats.lead, seats: game.seats.filter((s) => seats.ids.includes(s.id)).map((s) => s.id), ...TEAM_OF_LEAD[seats.lead] })}>
                Show <Icon name="arrow" />
              </button>
            </div>
          )}
        </section>
        <section>
          <h3 className="micro dim">Instruction</h3>
          <div className="names">
            {['Wake up', 'Choose a player', 'Use your ability?', 'Go back to sleep'].map((lead) => (
              <Pill key={lead} onClick={() => show(lead === 'Choose a player' ? { kind: 'choose', lead, count: 1, blocked: [] } : { kind: 'text', lead })}>
                {lead}
              </Pill>
            ))}
          </div>
          <form
            className="add"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) show({ kind: 'text', lead: text.trim() });
            }}
          >
            <input className="field" aria-label="Your own words" placeholder="Your own words" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="icon-button" aria-label="Show this text" disabled={!text.trim()}>
              <Icon name="arrow" />
            </button>
          </form>
        </section>
      </div>
    </Sheet>
  );
}
