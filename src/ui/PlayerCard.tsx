import { useMemo, type CSSProperties } from 'react';
import { useSize } from '../app/hooks';
import type { ShowCard } from '../game/cards';
import { TEAMS, TEAM_LABEL, isEvilTeam, roleOf, teamOf, teamTitle } from '../game/roles';
import type { Alignment, RoleId } from '../game/types';
import { Icon, RoleIcon } from './Icon';
import { SeatRing } from './SeatRing';
import { fitCast } from './fitCast';

/** What a card needs to know about the table. Works from the phone's game or the public screen's picture. */
export interface CardSeat {
  id: string;
  name: string;
  empty: boolean;
  dead: boolean;
  role?: RoleId | null;
  believes?: RoleId | null;
  tokens?: string[];
  turned?: Alignment | undefined;
}

interface Props {
  card: ShowCard;
  seats: readonly CardSeat[];
  place: (index: number, count: number) => number;
  /** Lets the player tap their choice. Without it they point, and the card shows who the storyteller has picked for them. */
  onPick?: (id: string) => void;
  picked?: readonly string[];
  /** The same for a character. */
  onGuess?: (role: RoleId) => void;
  guess?: RoleId | null;
  /** A copy of the card on the public screen: it reads the same as there, and the storyteller taps for the player. */
  mirror?: boolean;
  /** Names on the ring scale up on a television. */
  large?: boolean;
}

function Names({ seats, ids, join }: { seats: readonly CardSeat[]; ids: readonly string[]; join: string }) {
  return (
    <>
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && <i>{join}</i>}
          <em>{nameOf(seats, id)}</em>
        </span>
      ))}
    </>
  );
}

const nameOf = (seats: readonly CardSeat[], id: string): string => {
  const index = seats.findIndex((s) => s.id === id);
  return seats[index]?.name.trim() || `Seat ${index + 1}`;
};

/**
 * The dark card itself. Outlines on black only: no filled areas that would light up a face or a room. And one color for
 * everything, because blue or red would tell the neighbors which side someone is on before they could read a word.
 */
export function PlayerCard({ card, seats, place, onPick, picked = [], onGuess, guess = null, mirror, large }: Props) {
  const map = (marked: readonly string[], { blocked = [], pickable = false }: { blocked?: readonly string[]; pickable?: boolean } = {}) => (
    <div className="card__map">
      <SeatRing
        seats={seats}
        place={place}
        max={large ? 150 : (width, height) => Math.max(84, Math.min(width, height) * 0.17)}
        min={large ? 60 : mirror && !onPick ? 28 : 38}
        squareness={2.3}
        {...(large ? { aspect: (w: number, h: number) => (w > h * 1.2 ? 1.36 : 0.96) } : {})}
        ray={(seat) => (seat.empty ? null : marked.includes(seat.id) ? 'lit' : '')}
        render={(seat) => {
          // A gap is only room between two people.
          if (seat.empty) return null;
          const name = nameOf(seats, seat.id);
          const className = 'spot';
          const on = marked.includes(seat.id);
          const state = {
            'data-dead': seat.dead ? '' : undefined,
            'data-marked': on ? '' : undefined,
          };
          return pickable ? (
            <button type="button" className={className} {...state} disabled={blocked.includes(seat.id)} aria-pressed={on} onClick={() => onPick?.(seat.id)}>
              <span style={fitWhole(name)}>{name}</span>
            </button>
          ) : (
            <span className={className} {...state}>
              <span style={fitWhole(name)}>{name}</span>
            </span>
          );
        }}
      />
    </div>
  );

  switch (card.kind) {
    case 'text':
      return (
        <div className="card card--text">
          <p className="display card__huge">{card.lead}</p>
          {card.note && <p className="card__note">{card.note}</p>}
        </div>
      );
    case 'role': {
      const role = roleOf(card.role);
      return (
        <div className="card">
          <p className="caps card__lead">{card.lead}</p>
          <RoleIcon role={card.role} className="card__icon" line={2.6} />
          <p className="display card__name" style={fitName(role.name)}>
            {role.name}
          </p>
          {card.own && <Side role={card.role} />}
          <p className="card__note">{card.note ?? role.ability}</p>
        </div>
      );
    }
    case 'roles':
      return (
        <div className="card">
          <p className="caps card__lead">{card.lead}</p>
          <ul className="card__roles">
            {card.roles.map((id) => (
              <li key={id}>
                <RoleIcon role={id} line={3} />
                <span className="caps">{roleOf(id).name}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'seats':
      return (
        <div className="card card--map">
          <div className="card__head">
            <p className="caps card__lead">{card.lead}</p>
            {card.role && (
              <p className="card__role">
                <RoleIcon role={card.role} line={3.2} />
                <span className="display">{roleOf(card.role).name}</span>
              </p>
            )}
            <p className="caps card__names">
              <Names seats={seats} ids={card.seats} join={card.role ? ' or ' : ', '} />
            </p>
          </div>
          {map(card.seats)}
        </div>
      );
    case 'number':
      return (
        <div className="card">
          <p className="numeral card__number">{card.n}</p>
          <p className="caps card__lead">{card.note}</p>
        </div>
      );
    case 'yesno':
      return (
        <div className="card">
          {card.seats && card.seats.length > 0 && (
            <p className="caps card__names">
              <Names seats={seats} ids={card.seats} join=" + " />
            </p>
          )}
          <Icon name={card.yes ? 'check' : 'close'} className="card__icon" line={2.6} />
          <p className="display card__huge">{card.yes ? 'Yes' : 'No'}</p>
          <p className="caps card__lead">{card.note}</p>
        </div>
      );
    case 'choose': {
      if (onPick && !mirror)
        return (
          <div className="card card--map">
            <div className="card__head">
              <p className="caps card__names">{card.lead}</p>
            </div>
            {map(picked, { blocked: card.blocked, pickable: true })}
          </div>
        );
      const chosen = card.picked ?? [];
      const complete = chosen.length >= card.count || card.pass === true;
      return (
        // Always two lines at the top, so the ring stays put while names come and go.
        <div className="card card--map" data-complete={complete ? '' : undefined}>
          <div className="card__head">
            <p className="caps card__lead">{complete ? 'Is this right?' : card.lead}</p>
            <p className="caps card__names" aria-live="polite">
              {card.pass ? (
                <em>Nobody</em>
              ) : chosen.length === 0 ? (
                <i>{card.optional ? 'Or shake your head' : `Point at ${card.count > 1 ? 'them' : 'someone'}`}</i>
              ) : (
                <>
                  <Names seats={seats} ids={chosen} join=" + " />
                  {!complete && <i> + …</i>}
                </>
              )}
            </p>
          </div>
          {map(chosen, { blocked: card.blocked, pickable: onPick !== undefined })}
        </div>
      );
    }
    case 'guess': {
      const chosen = onGuess && !mirror ? guess : (card.picked ?? null);
      const done = chosen !== null || card.pass === true;
      const who = card.who ? nameOf(seats, card.who) : null;
      const lead = done && !card.tapped ? 'Is this right?' : card.lead;
      return (
        <div className="card card--guess" data-complete={done ? '' : undefined}>
          {onGuess && !mirror ? (
            // What never changes, or the characters would move away from the finger. The button below says who it is.
            <div className="card__head">
              <p className="caps card__names">
                {who ? (
                  <>
                    <em>{who}</em> is the…
                  </>
                ) : (
                  card.lead
                )}
              </p>
            </div>
          ) : (
            <div className="card__head">
              <p className="caps card__lead card__line" style={fitLine(lead)}>
                {lead}
              </p>
              <p className="caps card__names card__line" style={fitLine(who && chosen ? `${who} is the ${roleOf(chosen).name}` : ON_PHONE)} aria-live="polite">
                {card.pass ? (
                  <em>Not tonight</em>
                ) : who || chosen ? (
                  <>
                    {who && <em>{who}</em>}
                    {who && <i> is the </i>}
                    {chosen ? <em>{roleOf(chosen).name}</em> : <i>…</i>}
                  </>
                ) : (
                  <i>{card.tapped ? ON_PHONE : card.optional ? 'Or shake your head' : 'Point at one'}</i>
                )}
              </p>
            </div>
          )}
          <Cast roles={card.roles} chosen={chosen} onGuess={onGuess} large={large} />
        </div>
      );
    }
    case 'grimoire': {
      const largest = (width: number, height: number) => (large ? Math.min(168, Math.min(width, height) * 0.168) : 70);
      return (
        <div className="card card--map card--grimoire">
          <div className="card__map">
            <SeatRing
              seats={seats}
              place={place}
              labels={(width, height, seat) => {
                const lines = linesUnder(seat);
                const oval = largest(width, height);
                // On a phone the letters are always about as small as they can be. On the public screen they go by the ovals.
                return large ? { height: oval * (0.29 + 0.171 * lines), width: oval * 1.3 } : { height: 15 + 10 * lines, width: 68 };
              }}
              {...(large ? { textUntil: 65, gap: 10 } : {})}
              max={largest}
              min={26}
              squareness={2.6}
              render={(seat) => <GrimoireSpot seat={seat} name={nameOf(seats, seat.id)} />}
            />
          </div>
        </div>
      );
    }
  }
}

/** Where the player really looks, for a table that watches a practice night on the public screen. */
const ON_PHONE = 'On the storyteller’s phone';

/**
 * Every character there is to choose from, each type below its name, as on a character sheet. Somebody who has just been woken
 * knows that they are looking for a Minion, and not where among 25 characters it is. In one color, like everything on a card.
 */
function Cast({ roles, chosen, onGuess, large }: { roles: readonly RoleId[]; chosen: RoleId | null; onGuess?: ((role: RoleId) => void) | undefined; large?: boolean | undefined }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const groups = TEAMS.map((team) => ({ team, ids: roles.filter((id) => teamOf(id) === team) })).filter(({ ids }) => ids.length > 0);
  const counts = groups.map(({ ids }) => ids.length).join();
  const layout = useMemo(() => (size.width > 0 && counts ? fitCast(counts.split(',').map(Number), size, large) : null), [counts, size, large]);
  const style = layout && { gridTemplateColumns: layout.columns, gridTemplateRows: layout.rows, '--letters': `${layout.letters.toFixed(1)}px`, '--icon': `${layout.icon.toFixed(1)}px`, '--title': `${layout.title.toFixed(1)}px` };
  return (
    <div ref={ref} className="card__cast" style={(style ?? undefined) as CSSProperties | undefined}>
      {layout &&
        groups.map(({ team, ids }, g) => {
          const { heading, fields } = layout.groups[g]!;
          return (
            <section key={team}>
              <h3 className="caps" style={{ gridRow: heading.row, gridColumn: `${heading.from} / ${heading.to}` }}>
                {teamTitle(team, ids.length)}
              </h3>
              <ul>
                {ids.map((id, i) => {
                  const face = (
                    <>
                      <RoleIcon role={id} line={large ? 3.4 : 4.4} />
                      <span className="caps" data-long={roleOf(id).name.length > 12 ? '' : undefined}>
                        {roleOf(id).name}
                      </span>
                    </>
                  );
                  const state = { 'data-marked': id === chosen ? '' : undefined };
                  return (
                    <li key={id} style={{ gridRow: fields[i]!.row, gridColumn: fields[i]!.column }}>
                      {onGuess ? (
                        <button type="button" {...state} aria-pressed={id === chosen} onClick={() => onGuess(id)}>
                          {face}
                        </button>
                      ) : (
                        <span {...state}>{face}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
    </div>
  );
}

/** Smaller type for a long name, so that it can be read to its end: on the public screen, and on a phone, where seats are narrower. */
export const fitWhole = (name: string): CSSProperties => {
  const fit = (letters: number) => Math.max(0.6, Math.min(1, letters / Math.max(1, name.length)));
  return { '--fit': fit(8.4), '--fit-hand': fit(7.5) } as CSSProperties;
};

/** Smaller type for a long line, so that it never becomes two, and nothing below it moves. */
const fitLine = (text: string): CSSProperties => ({ '--fit': Math.min(1, 25 / text.length) }) as CSSProperties;

/** Smaller type for long words, so that even the Washerwoman fits across a phone. */
export const fitName = (name: string): CSSProperties => ({ '--fit': Math.min(1, 9 / Math.max(...name.split(' ').map((word) => word.length))) }) as CSSProperties;

/** Which kind of character it is and whose side that puts you on. New players cannot tell from the name. */
export function Side({ role }: { role: RoleId }) {
  const { team } = roleOf(role);
  return (
    <p className="caps side">
      {team === 'demon' ? 'The Demon' : TEAM_LABEL[team].one}, <em>you are {isEvilTeam(team) ? 'evil' : 'good'}</em>
    </p>
  );
}

/** What is written below a name in the Grimoire: the character, and who the Drunk thinks they are. */
const characterOf = ({ role, believes, turned }: CardSeat): string =>
  `${role ? roleOf(role).name : ''}${believes ? ` (${roleOf(believes).name})` : ''}${turned ? `, ${turned}` : ''}`;

/** How many lines this takes below a name in the Grimoire, where about 17 letters fit next to each other. */
function linesOf(text: string): number {
  let [lines, used] = [1, 0];
  for (const { length } of text.split(' ')) {
    if (used > 0 && used + 1 + length > 17) [lines, used] = [lines + 1, 0];
    used += used > 0 ? length + 1 : length;
  }
  return lines;
}

/** The same for everything below it, with the space above each sign. */
export const linesUnder = (seat: CardSeat): number => (seat.tokens ?? []).reduce((lines, sign) => lines + 0.3 + linesOf(sign), linesOf(characterOf(seat)));

/**
 * A seat with its character showing. In colors only at the end of the game, when everybody may know: that of the character's
 * team, and a red border for whoever has become evil, because an Ogre may find out only now.
 */
export function GrimoireSpot({ seat, name, colored }: { seat: CardSeat; name: string; colored?: boolean }) {
  if (seat.empty) return null;
  const role = seat.role ? roleOf(seat.role) : null;
  return (
    <span className="reveal" data-dead={seat.dead ? '' : undefined} data-team={colored ? role?.team : undefined} data-turned={colored ? seat.turned : undefined}>
      <span className="reveal__oval">{role && <RoleIcon role={role.id} line={4} />}</span>
      <span className="reveal__name" style={{ '--n': name.length } as CSSProperties}>
        {name}
      </span>
      <small>{characterOf(seat)}</small>
      {/* Not in one line with the character, or it would seem to be about that. */}
      {seat.tokens?.map((sign) => (
        <small key={sign} className="reveal__sign">
          {sign}
        </small>
      ))}
    </span>
  );
}
