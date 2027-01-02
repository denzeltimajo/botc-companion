import type { ReactNode } from 'react';
import type { ShowCard } from '../../game/cards';
import { exampleFor } from '../../game/examples';
import { roleName, teamOf } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';

/** How a character plays out at the table: who is involved, what is shown at night, and what it means. One of the tips. */
export function ExampleBox({ role, listed }: { role: RoleId; listed: readonly RoleId[] }) {
  const { seats, row, card, to, story } = exampleFor(role, listed);
  return (
    <section className="example">
      <h4 className="caps">For example</h4>
      <div className="example__scene">
        <ul className="example__seats" data-row={row ? '' : undefined}>
          {seats.map((seat) => (
            <li
              key={seat.name}
              data-team={teamOf(seat.role)}
              data-you={seat.name === 'You' ? '' : undefined}
              data-marked={seat.marked && ''}
              data-dead={seat.dead && ''}
            >
              <span className="example__oval">
                <RoleIcon role={seat.role} line={4.8} />
                {seat.believes && (
                  <i className="example__belief" data-team={teamOf(seat.believes)}>
                    <RoleIcon role={seat.believes} line={7} />
                  </i>
                )}
                {seat.badge && (
                  <i className="example__badge">
                    <Icon name={seat.badge} line={7} />
                  </i>
                )}
              </span>
              <b>{seat.name}</b>
              <small>{roleName(seat.role)}</small>
            </li>
          ))}
        </ul>
        {card && (
          <div className="example__card" data-theme="night">
            <p className="micro">{to ? `${to} is shown` : 'You are shown'}</p>
            <Shown card={card} />
          </div>
        )}
      </div>
      <div className="example__story">
        {story.map((part) => (
          <p key={part}>{part}</p>
        ))}
      </div>
    </section>
  );
}

/** The night card in one line, in the same words, so players know it when they see the real one. */
function Shown({ card }: { card: ShowCard }) {
  const line = (sign: ReactNode, text: ReactNode) => (
    <>
      <span className="example__sign">{sign}</span>
      <p className="caps">{text}</p>
    </>
  );
  switch (card.kind) {
    case 'seats':
      return line(
        card.role ? <RoleIcon role={card.role} line={3.6} /> : <Icon name="players" line={4} />,
        <>
          {card.lead}{' '}
          {card.role && <b>{roleName(card.role)}</b>}
          <em>{card.seats.join(' or ')}</em>
        </>,
      );
    case 'role':
      return line(
        <RoleIcon role={card.role} line={3.6} />,
        <>
          {card.lead}{' '}
          <b>{roleName(card.role)}</b>
        </>,
      );
    case 'roles':
      return line(
        card.roles.map((id) => <RoleIcon key={id} role={id} line={3.6} />),
        <>
          {card.lead}
          <em>{card.roles.map(roleName).join(', ')}</em>
        </>,
      );
    case 'number':
      return line(<span className="numeral">{card.n}</span>, card.note);
    case 'yesno':
      return line(
        <span className="numeral">{card.yes ? 'Yes' : 'No'}</span>,
        <>
          {card.note}
          <em>{card.seats?.join(' + ')}</em>
        </>,
      );
    case 'grimoire':
      return line(<Icon name="ring" line={4} />, 'The Grimoire, with every character in it');
    default:
      return null;
  }
}
