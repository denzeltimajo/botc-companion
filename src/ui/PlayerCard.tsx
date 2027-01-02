import type { CSSProperties } from 'react';
import { useSize } from '../app/hooks';
import type { ShowCard } from '../game/cards';
import { TEAMS, TEAM_LABEL, isEvilTeam, roleOf, teamOf } from '../game/roles';
import type { Alignment, RoleId } from '../game/types';
import { Icon, RoleIcon } from './Icon';
import { SeatRing } from './SeatRing';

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
      return (
        <div className="card card--guess" data-complete={done ? '' : undefined} style={castGrid(card.roles.length)}>
          {onGuess && !mirror ? (
            // One line that never changes, or the characters would move away from the finger. The button below says who it is.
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
              <p className="caps card__lead">{done && !card.tapped ? 'Is this right?' : card.lead}</p>
              <p className="caps card__names" aria-live="polite">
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

/** Every character there is to choose from. */
function Cast({ roles, chosen, onGuess, large }: { roles: readonly RoleId[]; chosen: RoleId | null; onGuess?: ((role: RoleId) => void) | undefined; large?: boolean | undefined }) {
  const [ref, size] = useSize<HTMLUListElement>();
  return (
    <ul ref={ref} className="card__cast" style={large || size.width === 0 ? undefined : handGrid(roles.length, size.width, size.height)}>
      {/* Together with their own kind, as on a character sheet, but without a word about it. */}
      {TEAMS.flatMap((team) => roles.filter((id) => teamOf(id) === team)).map((id) => {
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
          <li key={id}>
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
  );
}

/** Between two of them, the lowest a finger can hit, and the smallest letters an eye can read in the dark. All in pixels. */
const [GAP, LOWEST, SMALLEST] = [5, 42, 11];

/**
 * For a phone or tablet in somebody's hands: as large as all of them fit at once. If they cannot, the list scrolls, and has as
 * many next to each other as can still be read. Washerwoman is almost 7 times as wide as its letters are high, and the few
 * names that are longer get smaller letters.
 */
function handGrid(count: number, width: number, height: number): CSSProperties {
  const options = Array.from({ length: 12 }, (_, i) => {
    const columns = i + 1;
    const rows = Math.ceil(count / columns);
    const [w, h] = [(width - GAP * i) / columns, (height - GAP * (rows - 1)) / rows];
    return { columns, fits: h >= LOWEST, letters: Math.min((w - 6) / 7.2, Math.max(h, LOWEST) * 0.3, 30), icon: Math.min(w * 0.5, Math.max(h, LOWEST) * 0.48) };
  }).filter((o) => o.columns === 1 || o.letters >= SMALLEST);
  const fitting = options.filter((o) => o.fits);
  const best = fitting.length > 0 ? fitting.reduce((a, b) => (b.letters > a.letters ? b : a)) : options[options.length - 1]!;
  return { '--columns': best.columns, '--letters': `${best.letters.toFixed(1)}px`, '--icon': `${best.icon.toFixed(1)}px` } as CSSProperties;
}

/**
 * The number of columns that leaves the most room for letters, for a space that is so many times as wide as it is high. The
 * style sheet has the same two limits: Scarlet Woman has to fit across, and Devil’s Advocate on two lines below its picture.
 */
function columnsFor(count: number, shape: number): number {
  const letters = (columns: number) => Math.min(shape / columns / 7.9, 0.195 / Math.ceil(count / columns));
  return Array.from({ length: 14 }, (_, i) => i + 1).reduce((best, columns) => (letters(columns) > letters(best) ? columns : best));
}

/** For the characters on the public screen: lying down, the same above a video, and standing up. */
const castGrid = (count: number): CSSProperties => {
  const [wide, flat, tall] = [columnsFor(count, 2.7), columnsFor(count, 3.6), columnsFor(count, 0.72)];
  const rows = (columns: number) => Math.ceil(count / columns);
  return { '--wide': wide, '--wide-rows': rows(wide), '--flat': flat, '--flat-rows': rows(flat), '--tall': tall, '--tall-rows': rows(tall) } as CSSProperties;
};

/** Smaller type for a long name, so that it can be read to its end: on the public screen, and on a phone, where seats are narrower. */
export const fitWhole = (name: string): CSSProperties => {
  const fit = (letters: number) => Math.max(0.6, Math.min(1, letters / Math.max(1, name.length)));
  return { '--fit': fit(8.4), '--fit-hand': fit(7.5) } as CSSProperties;
};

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
