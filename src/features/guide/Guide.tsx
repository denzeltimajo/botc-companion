import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useThemeColor } from '../../app/hooks';
import { decodeGuide } from '../../game/guideLink';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, ROLES, TEAMS, TEAM_LABEL, roleName } from '../../game/roles';
import { MAX_PLAYERS, MIN_PLAYERS, baseCounts } from '../../game/setup';
import { isStatus, statusesWith } from '../../game/statuses';
import { ROLE_IDS, type RoleId } from '../../game/types';
import { Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Burst } from '../../ui/Type';
import { Pins } from './Pins';
import { Row } from './Row';
import { usePins, type EntryId } from './usePins';

const RULES: Array<[string, string]> = [
  ['Two teams', 'Townsfolk and Outsiders are good. Minions and the Demon are evil, and with seven or more players they know each other.'],
  ['Your character', 'Before the first night the storyteller shows you, and only you, which character you are.'],
  ['Winning', 'Good wins when the Demon dies. Evil wins when only two players are left alive.'],
  ['Night', 'Close your eyes. The storyteller wakes some players to learn something or make a choice.'],
  ['Day', 'Talk to anyone, in public or in private. You may lie about everything. Just never show anybody your character.'],
  ['Nominations', 'Each living player can nominate once a day, and each player can be nominated once a day.'],
  ['Execution', 'A nominee needs votes from at least half of the living, and more votes than anyone else that day.'],
  ['Death', 'The dead keep talking and still win or lose with their team. They have one vote left for the rest of the game.'],
];

const calm = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const rowOf = (id: EntryId) => document.getElementById(`role-${id}`);

/** A player who joined with their own phone. Their character is never named here, only a way to see it. */
export interface GuideReader {
  name: string;
  canLook: boolean;
  asking: boolean;
  problem: string | null;
  onLook: () => void;
}

/** The page behind the QR code. What it lists, and whether it gives advice, comes entirely from the link. */
export function Guide({ code, you }: { code: string; you?: GuideReader }) {
  const { roles: listed, tips } = useMemo(() => decodeGuide(code) ?? { roles: [...ROLE_IDS], tips: true }, [code]);
  const roles = ROLES.filter((r) => listed.includes(r.id));
  const statuses = statusesWith(listed);
  const [open, setOpen] = useState<ReadonlySet<EntryId>>(new Set());
  const { pins, toggle: togglePin, clear } = usePins();
  const top = useRef<HTMLElement>(null);
  const [below, setBelow] = useState(false);
  useThemeColor(you ? null : '#000000');

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setBelow(!entry!.isIntersecting));
    watch.observe(top.current!);
    return () => watch.disconnect();
  }, []);

  const toggle = (id: EntryId) =>
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  /** Closed from the far end, a character would otherwise leave the reader somewhere further down the list. */
  const close = (id: EntryId) => {
    toggle(id);
    requestAnimationFrame(() => rowOf(id)?.scrollIntoView({ block: 'nearest' }));
  };
  const show = (id: EntryId) => {
    setOpen((now) => new Set([...now, id]));
    requestAnimationFrame(() => {
      const row = rowOf(id);
      row?.scrollIntoView({ behavior: calm(), block: 'start' });
      // Whoever reads with a keyboard or a screen reader goes there as well.
      row?.querySelector<HTMLElement>('h3 button')?.focus({ preventScroll: true });
    });
  };
  const inGuide = (id: EntryId) => (isStatus(id) ? statuses.some((s) => s.id === id) : listed.includes(id));
  const row = (id: EntryId) => (
    <Row key={id} id={id} tips={tips} open={open.has(id)} pinned={pins.includes(id)} onToggle={() => toggle(id)} onClose={() => close(id)} onPin={() => togglePin(id)} onShow={show} />
  );
  const night = (order: RoleId[]) => order.filter((id) => listed.includes(id) && id !== 'scarletwoman');

  return (
    <main className="guide grain">
      <Pins ids={pins.filter(inGuide)} onUnpin={togglePin} onClear={clear} onShow={show} />

      <header className="guide__top" ref={top}>
        <Burst className="guide__burst" rays={26} />
        <p className="micro guide__brand">
          <Icon name="bell" /> Trouble Brewing
        </p>
        <h1 className="display">Who could be here</h1>
        <p className="guide__intro">
          {roles.length === ROLE_IDS.length ? 'Every character' : `The ${roles.length} characters`} that might be in tonight’s game. Not all of them will be. Tap one to
          read more, or <Icon name="pin" label="pin" className="inline-icon" /> it to keep it on top of the screen.
        </p>
        <p className="fine dim">Others can see your screen, so never pin only your own character.</p>
        {you && (
          <div className="guide__you">
            <p className="caps">
              Hello <em>{you.name}</em>
            </p>
            {you.canLook && (
              <Pill icon="eye" onClick={you.onLook} disabled={you.asking}>
                {you.asking ? 'One moment' : 'See my character'}
              </Pill>
            )}
            {you.problem && (
              <p className="micro guide__problem" role="alert">
                {you.problem}
              </p>
            )}
          </div>
        )}
      </header>

      <div className="guide__index">
        {TEAMS.map((team) => {
          const group = roles.filter((r) => r.team === team);
          if (group.length === 0) return null;
          return (
            <section key={team} data-team={team}>
              <h2 className="caps tint">
                {TEAM_LABEL[team].many} <span className="numeral">{group.length}</span>
              </h2>
              {group.map((role) => row(role.id))}
            </section>
          );
        })}
        {statuses.length > 0 && (
          <section>
            <h2 className="caps">
              Status <span className="numeral">{statuses.length}</span>
            </h2>
            {statuses.map((status) => row(status.id))}
          </section>
        )}
      </div>

      <Fold title="How the game works">
        <dl>
          {RULES.map(([term, text]) => (
            <div key={term}>
              <dt className="caps">{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Fold>

      <Fold title="How many of each">
        <table className="micro">
          <thead>
            <tr>
              <th scope="col">Players</th>
              {TEAMS.map((team) => (
                <th key={team} scope="col">
                  {TEAM_LABEL[team].many}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map((count) => {
              const counts = baseCounts(count);
              return (
                <tr key={count}>
                  <th scope="row">{count}</th>
                  {TEAMS.map((team) => (
                    <td key={team}>{counts[team]}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {listed.includes('baron') && <p className="guide__fine">With a Baron in play there are two more Outsiders and two fewer Townsfolk.</p>}
      </Fold>

      <Fold title="Order of the night">
        <div className="guide__nights">
          {(
            [
              ['First night', night(FIRST_NIGHT_ORDER)],
              ['Other nights', night(OTHER_NIGHT_ORDER)],
            ] as const
          ).map(([label, order]) => (
            <div key={label}>
              <h3 className="micro">{label}</h3>
              <ol>
                {order.map((id) => (
                  <li key={id}>
                    <RoleIcon role={id} line={5} tint /> {roleName(id)}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Fold>

      <footer className="guide__foot">
        <RoleIcon role="imp" />
        <p>
          An unofficial, free fan guide to Trouble Brewing, a script for Blood on the Clocktower. Not made or endorsed by The Pandemonium
          Institute. Written in our own words, so check the <a href="https://wiki.bloodontheclocktower.com/Trouble_Brewing">official wiki</a>{' '}
          for exact rulings.
        </p>
      </footer>
      {below && (
        <button type="button" className="guide__back" aria-label="Back to the top" onClick={() => scrollTo({ top: 0, behavior: calm() })}>
          <Icon name="arrow-up" line={6} />
        </button>
      )}
    </main>
  );
}

const Fold = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="guide__fold">
    <summary className="caps">
      {title} <Icon name="chevron" line={9} />
    </summary>
    {children}
  </details>
);
