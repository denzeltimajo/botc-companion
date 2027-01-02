import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useMedia, useThemeColor } from '../../app/hooks';
import { decodeGuide, guideTitle, type GuideConfig } from '../../game/guideLink';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, type Slot } from '../../game/order';
import { EDITIONS, ROLES, TEAMS, actsAt, isRole, roleName, roleOf, teamOf, teamTitle } from '../../game/roles';
import { TABLE_SIZES, baseCounts } from '../../game/setup';
import { isStatus, statusesWith } from '../../game/statuses';
import { TB_IDS, type RoleId } from '../../game/types';
import { Pill, Segments } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Lava } from '../../ui/Lava';
import { Notepad } from '../notepad/Notepad';
import { useNames } from '../notepad/useNames';
import { Pins } from './Pins';
import { Row, inTeams } from './Row';
import { SIZES, useGuideSize } from './useGuideSize';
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
  /** What everybody at the table is called. Not every storyteller's phone says so. */
  players?: readonly string[] | undefined;
}

/** The page behind the QR code. What it lists, and whether it gives advice, comes entirely from the link. */
export function Guide({ code, you }: { code: string; you?: GuideReader }) {
  const config = useMemo((): GuideConfig => decodeGuide(code) ?? { roles: [...TB_IDS], tips: false, notes: true }, [code]);
  const { roles: listed, tips, notes } = config;
  const title = guideTitle(config);
  const roles = ROLES.filter((r) => listed.includes(r.id));
  // Everything that was published together, so there is nothing to count.
  const whole = EDITIONS.some((e) => e.roles.length === listed.length && e.roles.every((id) => listed.includes(id)));
  const statuses = statusesWith(listed);
  const [open, setOpen] = useState<ReadonlySet<EntryId>>(new Set());
  const { pins, toggle: togglePin, clear } = usePins();
  const [size, setSize] = useGuideSize();
  const top = useRef<HTMLElement>(null);
  const [below, setBelow] = useState(false);
  const { noting, beside, button, toggle: toggleNotes, close: closeNotes } = useNotepad(notes);
  const names = useNames(you?.players);
  const inOrder = useMemo(() => inTeams(listed), [listed]);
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
  const inGuide = (id: EntryId) => (isStatus(id) ? statuses.includes(id) : listed.includes(id));
  const row = (id: EntryId) => (
    <Row key={id} id={id} listed={listed} tips={tips} open={open.has(id)} pinned={pins.includes(id)} onToggle={() => toggle(id)} onClose={() => close(id)} onPin={() => togglePin(id)} onShow={show} />
  );
  const night = (order: readonly Slot[], which: 'first' | 'others') => order.filter((id): id is RoleId => isRole(id) && listed.includes(id) && actsAt(roleOf(id), which));
  const outsiders = listed.filter((id) => teamOf(id) === 'outsider').length;
  const shifts = [
    listed.includes('baron') && 'With a Baron in play there are two more Outsiders and two fewer Townsfolk.',
    listed.includes('godfather') && 'With a Godfather in play there is one Outsider more or one fewer, and one Townsfolk fewer or more.',
    // On a short list it can take more of them than there are.
    (listed.includes('baron') || listed.includes('godfather')) && outsiders > 0 && outsiders < 4 && `But there are never more Outsiders than the ${['', 'one', 'two', 'three'][outsiders]} on this list.`,
  ].filter((text): text is string => text !== false);

  const page = (
    <main className="guide grain" data-size={size} data-notes={notes ? '' : undefined} data-beside={noting && beside ? '' : undefined} inert={noting && !beside}>
      <Pins ids={pins.filter(inGuide)} listed={listed} onUnpin={togglePin} onClear={clear} onShow={show} />

      <header className="guide__top" ref={top}>
        <Lava className="guide__lava" />
        <p className="micro guide__brand">
          <Icon name="bell" /> {title}
        </p>
        <h1 className="display">Who could be here</h1>
        <p className="guide__intro">
          {whole ? 'Every character' : `The ${roles.length} characters`} that might be in tonight’s game. Not all of them will be. Tap one to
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
        <div className="guide__sizes">
          <span className="micro dim" aria-hidden="true">
            Size
          </span>
          <Segments label="Size of icons and text" value={size} options={SIZES} onChange={setSize} />
        </div>
      </header>

      <div className="guide__index">
        {TEAMS.map((team) => {
          const group = roles.filter((r) => r.team === team);
          if (group.length === 0) return null;
          return (
            <section key={team} data-team={team}>
              <h2 className="caps tint">
                {teamTitle(team, group.length)} <span className="numeral">{group.length}</span>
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
            {statuses.map(row)}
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
                  {teamTitle(team, 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TABLE_SIZES.map((count) => {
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
        {shifts.map((text) => (
          <p key={text} className="guide__fine">
            {text}
          </p>
        ))}
      </Fold>

      <Fold title="Order of the night">
        <div className="guide__nights">
          {(
            [
              ['First night', night(FIRST_NIGHT_ORDER, 'first')],
              ['Other nights', night(OTHER_NIGHT_ORDER, 'others')],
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
        <RoleIcon role={[...roles].reverse().find((r) => r.team === 'demon')?.id ?? 'imp'} />
        <p>
          An unofficial, free fan guide to characters from Blood on the Clocktower. Not made or endorsed by The Pandemonium Institute. Written in our own
          words, so check the <a href="https://wiki.bloodontheclocktower.com/">official wiki</a> for exact rulings.
        </p>
      </footer>
      {notes && (
        <button ref={button} type="button" className="guide__notes" aria-label="Notepad" title="Notepad" aria-expanded={noting} onClick={toggleNotes}>
          <Icon name="notepad" line={6} />
        </button>
      )}
      {below && (
        <button type="button" className="guide__back" aria-label="Back to the top" onClick={() => scrollTo({ top: 0, behavior: calm() })}>
          <Icon name="arrow-up" line={6} />
        </button>
      )}
    </main>
  );
  return (
    <>
      {page}
      {noting && <Notepad players={names} roles={inOrder} beside={beside} size={size} onClose={closeNotes} />}
    </>
  );
}

/** On a computer there is room for the guide and the notepad side by side. */
const ROOM_FOR_TWO = '(min-width: 1000px) and (pointer: fine)';
const inHistory = () => (history.state as { notes?: boolean } | null)?.notes === true;

/** Whether the notepad is open. On a phone it covers the guide, so the phone's own back button has to close it, too. */
function useNotepad(allowed: boolean) {
  // Phones close pages that nobody has looked at for a while, and load them again. The notepad is still open then.
  const [open, setOpen] = useState(inHistory);
  const beside = useMedia(ROOM_FOR_TWO);
  const button = useRef<HTMLButtonElement>(null);
  const noting = open && allowed;

  // The storyteller has switched it off. If it comes back, it does not do so on top of what somebody is reading.
  useEffect(() => {
    if (!allowed) setOpen(false);
  }, [allowed]);

  useEffect(() => {
    if (!noting || beside) return;
    if (!inHistory()) history.pushState({ notes: true }, '');
    const { scrollY: before } = window;
    const back = () => {
      if (!inHistory()) setOpen(false);
    };
    addEventListener('popstate', back);
    return () => {
      removeEventListener('popstate', back);
      if (inHistory()) history.back();
      // An iPhone moves the page behind the notepad to make room for its keyboard.
      scrollTo(0, before);
    };
  }, [noting, beside]);

  const change = (next: boolean) => {
    if (!beside) return flushSync(() => setOpen(next));
    // The guide gets narrower, or wider again. What is at the top of the screen stays there.
    const line = document.querySelector('.pins')?.getBoundingClientRect().bottom ?? 0;
    const rows = scrollY > 0 ? [...document.querySelectorAll('.guide__index .role, .guide__fold')] : [];
    const row = rows.find((element) => element.getBoundingClientRect().bottom > line);
    const before = row?.getBoundingClientRect().top ?? 0;
    flushSync(() => setOpen(next));
    if (row) scrollBy(0, row.getBoundingClientRect().top - before);
  };
  return {
    noting,
    beside,
    button,
    toggle: () => change(!open),
    close: () => {
      change(false);
      button.current?.focus({ preventScroll: true });
    },
  };
}

const Fold = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="guide__fold">
    <summary className="caps">
      {title} <Icon name="chevron" line={9} />
    </summary>
    {children}
  </details>
);
