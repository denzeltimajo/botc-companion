import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { setSettings, useGame, useSettings } from '../../app/store';
import { players, seatName } from '../../game/seating';
import type { TableStatus } from '../../net/tableHost';
import { Cta, IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { QrCode } from '../../ui/QrCode';
import { linkStore } from './session';
import { attendance, openTable, releaseSeat, tableStatus, tableStore, tableUrl, type Attendance } from './table';

const STATUS: Record<TableStatus, string> = {
  off: 'Getting ready',
  starting: 'Getting ready',
  ready: 'Ready to scan',
  offline: 'This phone is offline. Players can join once it is back.',
  unsupported: 'This browser cannot connect to other phones. Use Safari or Chrome.',
};

const PROGRESS: Record<Attendance, string> = { seen: 'has seen their character', choosing: 'is about to look', missing: 'has not joined yet' };

/** The code players scan to find out who they are. Held out to the whole table, so it only ever shows names. */
export function JoinSheet({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const claims = tableStore.use((t) => t.claims);
  const status = tableStatus.use((s) => s);
  const onScreen = linkStore.use((l) => l.status === 'linked');
  const lookAgain = useSettings((s) => s.lookAgain);
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(openTable, []);

  const everyone = players(game).map((seat) => ({ id: seat.id, name: seatName(game, seat.id), state: attendance(game, claims, seat.id) }));
  const seen = everyone.filter((p) => p.state === 'seen').length;
  const picked = everyone.find((p) => p.id === chosen);

  return createPortal(
    <div className="overlay joining" data-theme="day" role="dialog" aria-modal="true" aria-label="Players join">
      <IconButton icon="close" label="Close" onClick={onClose} />
      <header>
        <h2 className="display">
          Find out <br />
          who you are
        </h2>
        <QrCode value={tableUrl()} label="QR code for joining this table" />
        <p className="caps">
          Scan, tap your name, <em>see your character</em>
        </p>
        <p className="micro joining__status" role="status" data-bad={status === 'offline' || status === 'unsupported' ? '' : undefined}>
          {status === 'ready' && onScreen ? 'Ready to scan. Also on the public screen' : STATUS[status]}
        </p>
      </header>

      <section>
        <h3 className="caps">
          {seen === everyone.length ? (
            <>
              Everyone <em>has seen theirs</em>
            </>
          ) : (
            <>
              {seen} of {everyone.length} <em>have seen theirs</em>
            </>
          )}
        </h3>
        <ul className="joining__names">
          {everyone.map(({ id, name, state }) => (
            <li key={id}>
              <button
                type="button"
                data-state={state}
                aria-pressed={chosen === id}
                aria-label={`${name} ${PROGRESS[state]}`}
                onClick={() => setChosen(chosen === id ? null : id)}
              >
                {name}
                {state !== 'missing' && <Icon name={state === 'seen' ? 'check' : 'phone'} />}
              </button>
            </li>
          ))}
        </ul>
        {picked ? (
          <div className="joining__one">
            <p>
              <b>{picked.name}</b> {PROGRESS[picked.state]}.
              {picked.state === 'missing' ? ' You can also show them yourself when night one opens.' : ' If the wrong person took this name, free it. If they saw the character, hand the characters out again.'}
            </p>
            {picked.state !== 'missing' && (
              <Pill
                icon="undo"
                onClick={() => {
                  releaseSeat(picked.id);
                  setChosen(null);
                }}
              >
                Free this name
              </Pill>
            )}
          </div>
        ) : (
          <p className="fine dim">A name is taken as soon as someone taps it, and closed once its character has been seen.</p>
        )}
      </section>

      <Switch checked={lookAgain} onChange={(on) => setSettings({ lookAgain: on })} note="Adds a button to the guide on their own phone.">
        Let them see it again later
      </Switch>
      <Cta icon="check" onClick={onClose}>
        Done
      </Cta>
    </div>,
    document.body,
  );
}
