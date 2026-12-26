import { useEffect, useState, type ReactNode } from 'react';
import { act, enabledRoles, useGame } from '../../app/store';
import { explainHint } from '../../game/coach';
import { setBelief, setHerring } from '../../game/game';
import { PAIR_ROLES, hintSeat, rollHint, settleHints } from '../../game/hints';
import { secureRng } from '../../game/random';
import { roleName, teamOf } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import { EVIL_INFO_FROM, evilLearns, pickBelief, pickBluffs, pickHerring } from '../../game/setup';
import type { Game, PairRole, RoleId } from '../../game/types';
import { IconButton, Switch } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { BeliefPicker, BluffPicker, HerringPicker, HintPlayerPicker, HintRolePicker } from './pickers';

/** Decisions the rules leave to the storyteller. All made at random, all replaceable. */
export function Secrets() {
  const game = useGame((g) => g);
  const [picking, setPicking] = useState<'belief' | 'herring' | number | null>(null);
  const everyone = players(game);
  const name = (id: string) => seatName(game, id);
  const drunk = everyone.find((s) => s.role === 'drunk');
  const teller = everyone.find((s) => s.role === 'fortuneteller');
  const herring = everyone.find((s) => s.tokens.some((t) => t.kind === 'herring'));
  // Whoever is the Imp later on may have been a Minion when these were shown.
  const demon = game.stage === 'setup' ? everyone.find((s) => s.role === 'imp') : undefined;
  const small = game.stage === 'setup' && everyone.length < EVIL_INFO_FROM;
  const done = () => setPicking(null);

  // A game that was dealt before this existed has none yet.
  const planned = PAIR_ROLES.filter((which) => game.stage === 'setup' && hintSeat(game, which));
  const missing = planned.some((which) => !game.hints?.[which]);
  useEffect(() => {
    if (missing) act(null, (g) => settleHints(g, enabledRoles(), secureRng));
  }, [missing]);

  return (
    <div className="secrets">
      {drunk && (
        <Secret
          role="drunk"
          title={
            <>
              {name(drunk.id)} <em>is the Drunk</em>
            </>
          }
          text="Thinks they are the"
        >
          <Pick
            dice="Pick another Townsfolk at random"
            onDice={() =>
              act('Change what the Drunk thinks', (g) => setBelief(g, drunk.id, pickBelief(g, enabledRoles(), secureRng, seatById(g, drunk.id)!.believes), enabledRoles(), secureRng))
            }
          >
            <button type="button" className="slot" data-team="townsfolk" onClick={() => setPicking('belief')}>
              <RoleIcon role={drunk.believes ?? 'drunk'} line={4.4} />
              <span className="caps">{drunk.believes ? roleName(drunk.believes) : 'Choose'}</span>
              <Icon name="pencil" />
            </button>
          </Pick>
          {game.stage === 'setup' && drunk.told !== null && drunk.told === drunk.believes && (
            <p className="fine">{name(drunk.id)} has seen this already. If you change it now, they notice.</p>
          )}
        </Secret>
      )}

      {(small || evilLearns(game)) && (
        <Secret
          role="imp"
          title={
            demon ? (
              <>
                {name(demon.id)} <em>is the Imp</em>
              </>
            ) : (
              <>
                The Demon’s <em>three</em>
              </>
            )
          }
          text={!evilLearns(game) ? 'With five or six players, evil normally learns nothing' : demon ? 'Learns that nobody has these three' : 'Shown on night one as not in the game'}
        >
          {evilLearns(game) && (
            <Pick dice="Pick three others at random" onDice={() => act('Change what the Demon may claim', (g) => void (g.bluffs = pickBluffs(g, enabledRoles(), secureRng)))}>
              <div className="slots">
                {game.bluffs.map((id, index) => (
                  <button key={id} type="button" className="slot slot--tall" data-team={teamOf(id)} onClick={() => setPicking(index)}>
                    <RoleIcon role={id} line={4.4} />
                    <span className="caps">{roleName(id)}</span>
                  </button>
                ))}
              </div>
            </Pick>
          )}
          {small && (
            <Switch checked={game.tellEvil} onChange={(on) => act(on ? 'Tell the evil team' : 'Tell the evil team nothing', (g) => void (g.tellEvil = on))}>
              Tell the evil team anyway
            </Switch>
          )}
        </Secret>
      )}

      {teller && (
        <Secret
          role="fortuneteller"
          title={
            <>
              {name(teller.id)} <em>is the Fortune Teller</em>
            </>
          }
          text="Red herring: always looks like the Demon to them"
        >
          <Pick dice="Pick another player at random" onDice={() => act('Change the red herring', (g) => setHerring(g, pickHerring(g, secureRng, herring?.id)))}>
            <button type="button" className="slot" data-team={herring?.role ? teamOf(herring.role) : undefined} onClick={() => setPicking('herring')}>
              {herring?.role ? <RoleIcon role={herring.role} line={4.4} /> : <Icon name="fish" />}
              <span className="caps">
                {herring ? name(herring.id) : 'Choose'}
                {herring?.role && <small>{roleName(herring.role)}</small>}
              </span>
              <Icon name="pencil" />
            </button>
          </Pick>
        </Secret>
      )}

      {planned.map((which) => (
        <HintSecret key={which} game={game} which={which} />
      ))}

      {picking === 'belief' && drunk && <BeliefPicker id={drunk.id} onClose={done} />}
      {picking === 'herring' && <HerringPicker onClose={done} />}
      {typeof picking === 'number' && <BluffPicker index={picking} onClose={done} />}
    </div>
  );
}

/** Two players, one of whom is said to have a certain character. Shown to the Washerwoman, the Librarian or the Investigator on night one. */
function HintSecret({ game, which }: { game: Game; which: PairRole }) {
  const [picking, setPicking] = useState<'role' | 0 | 1 | null>(null);
  const seat = hintSeat(game, which);
  const hint = game.hints?.[which];
  if (!seat || !hint) return null;
  const reason = explainHint(game, which);
  const done = () => setPicking(null);
  return (
    <>
      <Secret
        role={which}
        title={
          <>
            {seatName(game, seat.id)} <em>{seat.role === 'drunk' ? 'thinks they are' : 'is'} the {roleName(which)}</em>
          </>
        }
        text={hint.role ? 'Learns that one of the two is the' : which === 'librarian' ? 'Learns that there are' : 'There is nobody to show them. Think of something yourself'}
      >
        <Pick dice="Pick something else for them at random" onDice={() => act('Change what they learn', (g) => rollHint(g, which, enabledRoles(), secureRng))}>
          <div className="slots slots--hint">
            <button type="button" className="slot" data-team={hint.role ? teamOf(hint.role) : undefined} onClick={() => setPicking('role')}>
              {hint.role ? <RoleIcon role={hint.role} line={4.4} /> : <Icon name={which === 'librarian' ? 'close' : 'token'} />}
              <span className="caps">{hint.role ? roleName(hint.role) : which === 'librarian' ? 'No Outsiders' : 'Choose'}</span>
              <Icon name="pencil" />
            </button>
            {hint.targets.map((id, index) => {
              const shown = seatById(game, id);
              return (
                <button key={index} type="button" className="slot slot--half" data-team={shown?.role ? teamOf(shown.role) : undefined} onClick={() => setPicking(index as 0 | 1)}>
                  {shown?.role && <RoleIcon role={shown.role} line={4.4} />}
                  <span className="caps">
                    {seatName(game, id)}
                    {shown?.role && <small>{roleName(shown.role)}</small>}
                  </span>
                </button>
              );
            })}
          </div>
        </Pick>
        {reason && (
          <p className="truth" data-false={reason.right ? undefined : ''}>
            {reason.text}
          </p>
        )}
      </Secret>
      {picking === 'role' && <HintRolePicker which={which} onClose={done} />}
      {(picking === 0 || picking === 1) && <HintPlayerPicker which={which} index={picking} onClose={done} />}
    </>
  );
}

function Secret(props: { role: RoleId; title: ReactNode; text: string; children: ReactNode }) {
  return (
    <section className="secret">
      <header>
        <RoleIcon role={props.role} line={4} tint />
        <div>
          <h3 className="caps">{props.title}</h3>
          <p>{props.text}</p>
        </div>
      </header>
      {props.children}
    </section>
  );
}

/** What has been picked, and next to it the dice for something else. */
const Pick = ({ dice, onDice, children }: { dice: string; onDice: () => void; children: ReactNode }) => (
  <div className="secret__pick">
    {children}
    <IconButton icon="dice" label={dice} onClick={onDice} />
  </div>
);
