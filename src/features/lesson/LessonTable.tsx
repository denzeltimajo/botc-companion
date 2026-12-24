import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useSize } from '../../app/hooks';
import type { Middle, Person, Scene, TableView } from '../../game/lessons';
import { isEvilTeam, roleName, teamOf } from '../../game/roles';
import { Icon, RoleIcon } from '../../ui/Icon';
import { PlayerCard } from '../../ui/PlayerCard';
import { SeatRing } from '../../ui/SeatRing';

type TableScene = Extract<Scene, { kind: 'table' }>;

/** The shorter side of a slide with room for the table and a card at the same time, and seats that a finger can hit. */
const ROOMY = 460;

/** Which moment of the scene is up. Starts from the beginning whenever `id` changes. */
export function useMoment(scene: TableScene, id: string): TableView {
  const [at, setAt] = useState(0);
  const [was, setWas] = useState(id);
  if (was !== id) {
    setWas(id);
    setAt(0);
  }
  const count = scene.views.length;
  const { ms, loop } = scene;
  useEffect(() => {
    if (count < 2) return;
    const timer = setInterval(() => setAt((n) => (loop ? (n + 1) % count : Math.min(n + 1, count - 1))), ms);
    return () => clearInterval(timer);
  }, [id, count, ms, loop]);
  return scene.views[was === id ? Math.min(at, count - 1) : 0]!;
}

/**
 * A card that comes or goes, or a longer headline, gives the table another place on the slide. It moves there together with
 * the people round it, instead of jumping.
 */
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
    element.animate([{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }], { duration: 800, easing: 'cubic-bezier(0.2, 0.75, 0.15, 1)' });
  });
}

/** People round a table, seen from above. On the storyteller's phone they can be tapped when somebody has to be chosen. */
export function LessonTable({ view, onPick, blocked = [] }: { view: TableView; onPick?: (id: string) => void; blocked?: readonly string[] }) {
  const [ref, whole] = useSize<HTMLDivElement>();
  const [ringRef, ring] = useSize<HTMLDivElement>();
  const unit = Math.min(ring.width, ring.height);
  // On a phone the card makes way for bigger seats while somebody has to be tapped. A public screen shows both.
  const card = onPick && Math.min(whole.width, whole.height) < ROOMY ? undefined : view.card;
  // Neither tall nor wide: people are close to the middle from every side, and give it some room.
  const square = ring.width > ring.height * 0.85 && ring.width < ring.height * 1.7;
  useGlide(ringRef);
  const faces = new Map(view.people.map((p) => [p.id, p.face]));
  const evil = (id: string) => {
    const face = faces.get(id);
    return face ? isEvilTeam(teamOf(face)) : false;
  };
  return (
    <div className="ltable" ref={ref} data-card={card ? '' : undefined} data-open={view.people.length % 2 === 1 ? '' : undefined}>
      <div className="ltable__ring" ref={ringRef}>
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
      {card && (
        <aside className="ltable__card" data-theme="night" key={card.show.kind}>
          <p className="micro">
            <Icon name="eye" /> Only {view.people.find((p) => p.id === card.to)!.name} sees this
          </p>
          <div className="ltable__paper">
            <PlayerCard
              card={card.show}
              seats={view.people.map((p) => ({ id: p.id, name: p.name, empty: false, dead: p.dead ?? false, role: p.face }))}
              place={(i, n) => i / n}
            />
          </div>
        </aside>
      )}
    </div>
  );
}

const state = (p: Person, x: number) => ({
  // Hands and voices are on the side that faces the table, where there is room.
  'data-side': x > 1 ? 'right' : x < -1 ? 'left' : undefined,
  'data-team': p.face ? teamOf(p.face) : p.team,
  'data-eyes': p.eyes,
  'data-lit': p.lit ? '' : undefined,
  'data-dead': p.dead ? '' : undefined,
  'data-weak': p.weak ? '' : undefined,
});

function Face({ person }: { person: Person }) {
  const { face, name, eyes, badge, hand, talks } = person;
  return (
    <>
      <span className="who__oval">
        {/* A new face turns over like a card. */}
        <span className="who__face" key={face ?? '?'}>
          {face ? <RoleIcon role={face} line={4} label={roleName(face)} /> : <b className="numeral">?</b>}
        </span>
      </span>
      {eyes && (
        <i className="who__eyes" key={eyes}>
          <Icon name={eyes === 'open' ? 'eye' : 'eye-closed'} line={8} />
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
