import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useSize } from '../../app/hooks';
import type { Middle, Person, TableView } from '../../game/lessons';
import { isEvilTeam, roleName, teamOf } from '../../game/roles';
import type { Team } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { SeatRing } from '../../ui/SeatRing';

/** A longer headline gives the table another place on the slide. It moves there with the people round it, instead of jumping. */
function useGlide(ref: RefObject<HTMLElement | null>): void {
  const last = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Where it belongs, whatever is moving at the moment.
    const now = { x: element.offsetWidth / 2, y: element.offsetHeight / 2 };
    for (let e: HTMLElement | null = element; e && !e.classList.contains('lesson'); e = e.offsetParent as HTMLElement | null) {
      now.x += e.offsetLeft;
      now.y += e.offsetTop;
    }
    const before = last.current;
    last.current = now;
    if (!before || (before.x === now.x && before.y === now.y) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate([{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(0.2, 0.75, 0.15, 1)' });
  });
}

/** People round a table, seen from above. On the storyteller's phone they can be tapped when somebody has to be chosen. */
export function LessonTable({ view, onPick, blocked = [] }: { view: TableView; onPick?: (id: string) => void; blocked?: readonly string[] }) {
  const [ref, ring] = useSize<HTMLDivElement>();
  const unit = Math.min(ring.width, ring.height);
  // Neither tall nor wide: people are close to the middle from every side, and give it some room.
  const square = ring.width > ring.height * 0.85 && ring.width < ring.height * 1.7;
  useGlide(ref);
  const evil = (id: string) => {
    const team = teamFor(view.people.find((p) => p.id === id));
    return team !== undefined && isEvilTeam(team);
  };
  return (
    <div className="ltable" ref={ref} data-open={view.people.length % 2 === 1 ? '' : undefined}>
      <SeatRing
        seats={view.people}
        place={(i, n) => i / n}
        max={Math.max(40, unit * (square ? 0.25 : 0.3))}
        min={26}
        share={0.3}
        // Room for the eyes above everybody, and for a raised hand.
        gap={unit * 0.05}
        labels={{ height: Math.max(12, unit * 0.062), width: Math.max(38, unit * 0.16) }}
        links={view.links.map(({ from, to, kind, stopped }) => ({
          from,
          to,
          className: `link link--${kind}${kind === 'bond' && evil(from) && evil(to) ? ' link--evil' : ''}${stopped ? ' link--stopped' : ''}`,
        }))}
        render={(person, index, layout) =>
          onPick ? (
            <button type="button" className="who" {...state(person, layout.points[index]!.x)} disabled={blocked.includes(person.id)} aria-pressed={person.lit === true} aria-label={person.name} onClick={() => onPick(person.id)}>
              <Face person={person} />
            </button>
          ) : (
            <span className="who" {...state(person, layout.points[index]!.x)}>
              <Face person={person} />
            </span>
          )
        }
      >
        {view.middle && <Centre {...view.middle} />}
      </SeatRing>
    </div>
  );
}

const teamFor = (p: Person | undefined): Team | undefined => (p?.face ? teamOf(p.face) : p?.team);

const state = (p: Person, x: number) => ({
  // Hands and voices are on the side that faces the table, where there is room.
  'data-side': x > 1 ? 'right' : x < -1 ? 'left' : undefined,
  'data-team': teamFor(p),
  'data-eyes': p.eyes,
  'data-lit': p.lit ? '' : undefined,
  'data-dead': p.dead ? '' : undefined,
  'data-weak': p.weak ? '' : undefined,
});

function Face({ person }: { person: Person }) {
  const { face, figure, also, name, eyes, badge, hand, talks } = person;
  return (
    <>
      <span className="who__oval">
        {/* A new face turns over like a card. */}
        <span className="who__face" key={face ?? figure ?? '?'}>
          {face ? <RoleIcon role={face} line={4} label={roleName(face)} /> : figure ? <Icon name={figure} line={4.4} /> : <b className="numeral">?</b>}
        </span>
      </span>
      {eyes && (
        <i className="who__eyes" key={eyes}>
          <Icon name={eyes === 'open' ? 'eye' : 'eye-closed'} line={8} />
        </i>
      )}
      {also && (
        <i className="who__also" data-team={teamOf(also)}>
          <RoleIcon role={also} line={6} label={roleName(also)} />
        </i>
      )}
      {badge && (
        <i className="who__badge">
          <Icon name={badge} line={7.5} />
        </i>
      )}
      {hand && (
        <i className="who__hand" data-hand={hand}>
          <Icon name="hand" line={6.4} />
        </i>
      )}
      {talks && (
        <i className="who__talk">
          <Icon name="speech" line={6.4} />
        </i>
      )}
      <span className="who__name">{name}</span>
    </>
  );
}

const Centre = ({ icon, number, word, team }: Middle) => (
  <div className="lmiddle" data-team={team} data-word={number === undefined && word ? '' : undefined} key={`${icon}${number}${word}`}>
    {icon && <Icon name={icon} line={3.4} />}
    {number !== undefined && <span className="numeral">{number}</span>}
    {word && <span className={number === undefined ? 'display' : 'caps'}>{word}</span>}
  </div>
);
