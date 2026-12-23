import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useThemeColor } from '../../app/hooks';
import { decodeGuide } from '../../game/guideLink';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, ROLES, TEAMS, TEAM_LABEL, roleName, wakesLabel, type Role } from '../../game/roles';
import { MAX_PLAYERS, MIN_PLAYERS, baseCounts } from '../../game/setup';
import { ROLE_IDS, type RoleId } from '../../game/types';
import { Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Burst, Cut, Marquee } from '../../ui/Type';
import { ExampleBox } from './ExampleBox';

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

const glideTo = (element: Element | null): void =>
  element?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

/** Set on the history entry added by jumping from the list to a character. */
const fromList = (): boolean => (history.state as { fromList?: boolean } | null)?.fromList === true;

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
  const [open, setOpen] = useState<ReadonlySet<RoleId>>(new Set());
  const list = useRef<HTMLElement>(null);
  const [pastList, setPastList] = useState(false);
  useThemeColor(you ? null : '#000000');

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setPastList(!entry!.isIntersecting && entry!.boundingClientRect.top < 0));
    watch.observe(list.current!);
    // The browser puts the page back where the list was left. If it does not, go there.
    const onBack = () =>
      setTimeout(() => {
        if (list.current && list.current.getBoundingClientRect().bottom < 0) list.current.scrollIntoView({ block: 'start' });
      }, 60);
    addEventListener('popstate', onBack);
    return () => {
      watch.disconnect();
      removeEventListener('popstate', onBack);
    };
  }, []);

  const toggle = (id: RoleId) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };
  const jump = (id: RoleId) => {
    setOpen(new Set([...open, id]));
    // With an entry of its own, the phone's back button returns to the list instead of leaving the guide.
    if (!fromList()) history.pushState({ fromList: true }, '');
    requestAnimationFrame(() => glideTo(document.getElementById(`role-${id}`)));
  };
  const backToList = () => {
    if (fromList()) history.back();
    else glideTo(list.current);
    list.current?.focus({ preventScroll: true });
  };
  const night = (order: RoleId[]) => order.filter((id) => listed.includes(id) && id !== 'scarletwoman');

  return (
    <main className="guide grain">
      <header className="guide__top">
        <Burst className="guide__burst" rays={26} />
        <p className="micro guide__brand">
          <Icon name="bell" /> Trouble Brewing
        </p>
        <h1 className="display">
          <span>Who</span> <span>could be</span>{' '}
          <span>
            <Cut text="here" cuts={[{ at: 52, lean: 2.2, slip: 0.055 }]} />
          </span>
        </h1>
        <p className="guide__intro">
          {roles.length === ROLE_IDS.length ? 'Every character' : `The ${roles.length} characters`} that might be in tonight’s game. Not all of them will be. Tap one to see how it works, with an example.
        </p>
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

      <nav className="guide__index" aria-label="Characters" ref={list} tabIndex={-1}>
        {TEAMS.map((team) => {
          const group = roles.filter((r) => r.team === team);
          if (group.length === 0) return null;
          return (
            <section key={team} data-team={team}>
              <h2 className="caps tint">
                {TEAM_LABEL[team].many} <span className="numeral">{group.length}</span>
              </h2>
              <ul>
                {group.map((role) => (
                  <li key={role.id}>
                    <button type="button" onClick={() => jump(role.id)}>
                      <span className="guide__stamp">
                        <RoleIcon role={role.id} line={4} />
                      </span>
                      <span className="micro">{role.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>

      <div className="guide__cards">
        {roles.map((role, i) => (
          <RoleCard key={role.id} role={role} index={i} total={roles.length} tips={tips} open={open.has(role.id)} onToggle={() => toggle(role.id)} />
        ))}
      </div>

      <section className="guide__plain">
        <h2 className="display">
          How it <span>works</span>
        </h2>
        <dl>
          {RULES.map(([term, text]) => (
            <div key={term}>
              <dt className="caps">{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="guide__plain">
        <h2 className="caps">
          How many <em>of each</em>
        </h2>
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
      </section>

      <section className="guide__plain">
        <h2 className="caps">
          Order <em>of the night</em>
        </h2>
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
      </section>

      <footer className="guide__foot">
        <RoleIcon role="imp" />
        <p>
          An unofficial, free fan guide to Trouble Brewing, a script for Blood on the Clocktower. Not made or endorsed by The Pandemonium
          Institute. Written in our own words, so check the <a href="https://wiki.bloodontheclocktower.com/Trouble_Brewing">official wiki</a>{' '}
          for exact rulings.
        </p>
      </footer>
      <Marquee items={['Trust nobody', 'Count the Outsiders', 'Somebody is lying', 'Ask again']} />
      {pastList && (
        <button type="button" className="guide__back caps" onClick={backToList}>
          <Icon name="arrow-up" line={6} /> All characters
        </button>
      )}
    </main>
  );
}

/** Paper tinted by team, each card a shade darker than the last, from the first Townsfolk down to the Demon. */
function RoleCard({ role, index, total, tips, open, onToggle }: { role: Role; index: number; total: number; tips: boolean; open: boolean; onToggle: () => void }) {
  const shade = 95 - (index / Math.max(1, total - 1)) * 16;
  const good = role.team === 'townsfolk' || role.team === 'outsider';
  return (
    <article id={`role-${role.id}`} className="rolecard" data-team={role.team} data-theme={role.team === 'demon' ? 'night' : 'day'} style={{ '--shade': `${shade.toFixed(1)}%` } as CSSProperties}>
      <span className="numeral rolecard__number" aria-hidden="true">
        {index + 1}
      </span>
      <RoleIcon role={role.id} line={3} className="rolecard__icon" />
      <p className="micro rolecard__team">{TEAM_LABEL[role.team].one}</p>
      <h2 className="display">{role.name}</h2>
      <p className="rolecard__ability">{role.ability}</p>
      {role.effect && (
        <section className="effect">
          <h3 className="caps">{role.effect.title}</h3>
          <ul>
            {role.effect.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      )}
      <ExampleBox role={role.id} />
      <button type="button" className="micro link" aria-expanded={open} onClick={onToggle}>
        {open ? 'Close' : tips ? 'How it works and tips' : 'How it works'} <Icon name={open ? 'arrow-up' : 'arrow-down'} />
      </button>
      {open && (
        <div className="rolecard__more">
          <p className="micro rolecard__wakes">
            <Icon name="moon" /> {wakesLabel(role)}
          </p>
          {role.how.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {tips && (
            <>
              <TipList title={role.id === 'drunk' ? 'If it might be you' : `Playing the ${role.name}`} items={role.tips.play} />
              {role.tips.bluff && <TipList title="Pretending to be one" items={role.tips.bluff} />}
              <TipList title={good ? 'When someone claims it' : 'Playing against one'} items={role.tips.facing} />
            </>
          )}
        </div>
      )}
    </article>
  );
}

const TipList = ({ title, items }: { title: string; items: string[] }) => (
  <section>
    <h3 className="caps">{title}</h3>
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </section>
);
