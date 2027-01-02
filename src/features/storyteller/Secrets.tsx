import { useEffect, useState, type ReactNode } from 'react';
import { act, enabledRoles, useGame } from '../../app/store';
import { explainGrandchild, explainHint } from '../../game/coach';
import { seatMarionette, setBelief, setHerring, settleSecrets, strayMarionette } from '../../game/game';
import { PAIR_ROLES, hintSeat, rollHint, settleHints } from '../../game/hints';
import { boffinSeat, grandmother, lunaticSeat, pickDelusion, rollDelusion, rollGift, rollGrandchild, settlePlans } from '../../game/plans';
import { pick, secureRng } from '../../game/random';
import { isDemon, roleName, teamOf } from '../../game/roles';
import { has, isDupe, isThe, players, seatById, seatName } from '../../game/seating';
import { EVIL_INFO_FROM, evilLearns, pickBelief, pickBluffs, pickHerring } from '../../game/setup';
import type { Game, PairRole, RoleId, Seat } from '../../game/types';
import { IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { BeliefPicker, BluffPicker, FakeBluffPicker, FakeMinionPicker, GiftPicker, GrandchildPicker, GrandchildRolePicker, HerringPicker, HintPlayerPicker, HintRolePicker } from './pickers';

/** Decisions the rules leave to the storyteller. All made at random, all replaceable. */
export function Secrets() {
  const game = useGame((g) => g);
  const [picking, setPicking] = useState<'herring' | number | null>(null);
  const everyone = players(game);
  const name = (id: string) => seatName(game, id);
  // The Demon can have that ability from the Boffin, and a Philosopher can have chosen it.
  const teller = everyone.find((s) => s.role === 'fortuneteller') ?? everyone.find((s) => has(game, s, 'fortuneteller'));
  const herring = everyone.find((s) => s.tokens.some((t) => t.kind === 'herring'));
  // Whoever is the Demon later on may have been a Minion when these were shown.
  const demon = game.stage === 'setup' ? everyone.find((s) => isDemon(s.role)) : undefined;
  const small = game.stage === 'setup' && everyone.length < EVIL_INFO_FROM;
  const done = () => setPicking(null);

  // A game that was dealt before this existed has none yet.
  const planned = PAIR_ROLES.filter((which) => game.stage === 'setup' && hintSeat(game, which));
  const setup = game.stage === 'setup';
  const missing = planned.some((which) => !game.hints?.[which]) || (setup && ((grandmother(game) && !game.grandchild) || (lunaticSeat(game) && !game.delusion) || (boffinSeat(game) && !game.gift)) ? true : false);
  useEffect(() => {
    if (!missing) return;
    act(null, (g) => {
      settleHints(g, enabledRoles(), secureRng);
      settlePlans(g, enabledRoles(), secureRng);
    });
  }, [missing]);

  return (
    <div className="secrets">
      {everyone.filter(isDupe).map((seat) => (
        <DupeSecret key={seat.id} game={game} seat={seat} />
      ))}
      <BoffinSecret game={game} />

      {(small || evilLearns(game)) && (
        <Secret
          role={demon?.role ?? everyone.find((s) => isDemon(s.role))?.role ?? 'imp'}
          title={
            demon ? (
              <>
                {name(demon.id)} <em>is the {roleName(demon.role!)}</em>
              </>
            ) : (
              <>
                The Demon’s <em>three bluffs</em>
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
              {name(teller.id)} <em>{teller.role === 'fortuneteller' ? 'is' : 'has the ability of'} the Fortune Teller</em>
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
      {setup && <GrandmotherSecret game={game} />}
      <LunaticSecret game={game} />

      {picking === 'herring' && <HerringPicker onClose={done} />}
      {typeof picking === 'number' && <BluffPicker index={picking} onClose={done} />}
    </div>
  );
}

/** Who a Drunk or a Marionette thinks they are. */
function DupeSecret({ game, seat }: { game: Game; seat: Seat }) {
  const [picking, setPicking] = useState(false);
  const { id, role, believes } = seat;
  const name = seatName(game, id);
  const which = roleName(role!);
  return (
    <>
      <Secret
        role={role!}
        title={
          <>
            {name} <em>is the {which}</em>
          </>
        }
        text="Thinks they are the"
      >
        <Pick
          dice={role === 'drunk' ? 'Pick another Townsfolk at random' : 'Pick another good character at random'}
          onDice={() =>
            act(`Change what the ${which} thinks`, (g) => {
              const now = seatById(g, id)!;
              setBelief(g, id, pickBelief(g, now, enabledRoles(), secureRng, now.believes), enabledRoles(), secureRng);
            })
          }
        >
          <button type="button" className="slot" data-team={teamOf(believes ?? 'chef')} onClick={() => setPicking(true)}>
            <RoleIcon role={believes ?? role!} line={4.4} />
            <span className="caps">{believes ? roleName(believes) : 'Choose'}</span>
            <Icon name="pencil" />
          </button>
        </Pick>
        {game.stage === 'setup' && seat.told !== null && seat.told === believes && <p className="fine">{name} has seen this already. If you change it now, they notice.</p>}
        {role === 'marionette' && <StrayNote game={game} />}
      </Secret>
      {picking && <BeliefPicker id={id} onClose={() => setPicking(false)} />}
    </>
  );
}

/** The Marionette sits next to the Demon. If they do not, because of what was given out by hand or who has moved, two players can trade. */
export function StrayNote({ game }: { game: Game }) {
  const stray = game.stage === 'setup' ? strayMarionette(game) : null;
  if (!stray) return null;
  return (
    <div className="stray">
      <p className="issues">
        {isThe(game, stray.puppet, 'marionette')}, and should sit next to {seatName(game, stray.demon.id)}, the Demon.
      </p>
      <Pill
        icon="turn"
        onClick={() =>
          act('Seat the Marionette next to the Demon', (g) => {
            seatMarionette(g, secureRng, true);
            settleSecrets(g, enabledRoles(), secureRng);
          })
        }
      >
        Let two players trade
      </Pill>
    </div>
  );
}

/** What the Demon can do as well. The Boffin and the Demon are shown it at the very beginning of the first night. */
function BoffinSecret({ game }: { game: Game }) {
  const [picking, setPicking] = useState(false);
  const seat = boffinSeat(game);
  const { gift } = game;
  if (!seat || !gift) return null;
  return (
    <>
      <Secret
        role="boffin"
        title={
          <>
            {seatName(game, seat.id)} <em>is the Boffin</em>
          </>
        }
        text="Gives the Demon the ability of the"
      >
        <Pick dice="Pick another good character at random" onDice={() =>
            act('Change what the Demon can do', (g) => {
              rollGift(g, enabledRoles(), secureRng);
              if (g.stage === 'setup') settleSecrets(g, enabledRoles(), secureRng);
            })
          }
        >
          <button type="button" className="slot" data-team={teamOf(gift)} onClick={() => setPicking(true)}>
            <RoleIcon role={gift} line={4.4} />
            <span className="caps">{roleName(gift)}</span>
            <Icon name="pencil" />
          </button>
        </Pick>
      </Secret>
      {picking && <GiftPicker onClose={() => setPicking(false)} />}
    </>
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
            {seatName(game, seat.id)} <em>{isDupe(seat) ? 'thinks they are' : 'is'} the {roleName(which)}</em>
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

/** Whom the Grandmother is shown on the first night. */
function GrandmotherSecret({ game }: { game: Game }) {
  const [picking, setPicking] = useState<'seat' | 'role' | null>(null);
  const self = grandmother(game);
  const plan = game.grandchild;
  const seat = seatById(game, plan?.seat);
  if (!self || !plan || !seat) return null;
  const drunk = isDupe(self);
  const reason = explainGrandchild(game);
  return (
    <>
      <Secret
        role="grandmother"
        title={
          <>
            {seatName(game, self.id)} <em>{drunk ? 'thinks they are' : 'is'} the Grandmother</em>
          </>
        }
        text="Learns who their grandchild is"
      >
        <Pick dice="Pick another grandchild at random" onDice={() => act('Change the grandchild', (g) => rollGrandchild(g, enabledRoles(), secureRng))}>
          <div className="slots slots--hint">
            <button type="button" className="slot" data-team={seat.role ? teamOf(seat.role) : undefined} onClick={() => setPicking('seat')}>
              {seat.role && <RoleIcon role={seat.role} line={4.4} />}
              <span className="caps">
                {seatName(game, seat.id)}
                <small>{seat.role ? roleName(seat.role) : ''}</small>
              </span>
              <Icon name="pencil" />
            </button>
            {/* The real one is always told the truth. */}
            {drunk && (
              <button type="button" className="slot" data-team={teamOf(plan.role)} onClick={() => setPicking('role')}>
                <RoleIcon role={plan.role} line={4.4} />
                <span className="caps">{roleName(plan.role)}</span>
                <Icon name="pencil" />
              </button>
            )}
          </div>
        </Pick>
        {reason && drunk && (
          <p className="truth" data-false={reason.right ? undefined : ''}>
            {reason.text}
          </p>
        )}
      </Secret>
      {picking === 'seat' && <GrandchildPicker onClose={() => setPicking(null)} />}
      {picking === 'role' && <GrandchildRolePicker onClose={() => setPicking(null)} />}
    </>
  );
}

/** Which Demon the Lunatic thinks they are, and what they are told on the first night. */
function LunaticSecret({ game }: { game: Game }) {
  const [picking, setPicking] = useState<{ part: 'belief' | 'minions' | 'bluffs'; index: number } | null>(null);
  const seat = lunaticSeat(game);
  if (!seat) return null;
  const setup = game.stage === 'setup';
  const told = setup && evilLearns(game) ? game.delusion : undefined;
  const others = [...enabledRoles()].filter((id) => isDemon(id) && id !== seat.believes);
  const done = () => setPicking(null);
  return (
    <>
      <Secret
        role="lunatic"
        title={
          <>
            {seatName(game, seat.id)} <em>is the Lunatic</em>
          </>
        }
        text="Thinks they are the"
      >
        <Pick dice="Pick another Demon at random" onDice={() => act('Change what the Lunatic thinks', (g) => setBelief(g, seat.id, pick(others, secureRng) ?? pickDelusion(g, enabledRoles(), secureRng), enabledRoles(), secureRng))}>
          <button type="button" className="slot" data-team="demon" onClick={() => setPicking({ part: 'belief', index: 0 })}>
            <RoleIcon role={seat.believes ?? 'lunatic'} line={4.4} />
            <span className="caps">{seat.believes ? roleName(seat.believes) : 'Choose'}</span>
            <Icon name="pencil" />
          </button>
        </Pick>
        {setup && seat.told !== null && seat.told === seat.believes && <p className="fine">{seatName(game, seat.id)} has seen this already. If you change it now, they notice.</p>}
        {told && (
          <>
            <p>Who they take for their Minions</p>
            <Pick dice="Pick others at random" onDice={() => act('Change what the Lunatic is told', (g) => rollDelusion(g, enabledRoles(), secureRng, 'minions'))}>
              <div className="slots slots--hint">
                {told.minions.map((id, index) => (
                  <button key={index} type="button" className={`slot ${told.minions.length > 1 ? 'slot--half' : ''}`} onClick={() => setPicking({ part: 'minions', index })}>
                    <span className="caps">
                      {seatName(game, id)}
                      <small>{seatById(game, id)?.role ? roleName(seatById(game, id)!.role!) : ''}</small>
                    </span>
                  </button>
                ))}
              </div>
            </Pick>
            <p>What they think nobody has</p>
            <Pick dice="Pick three others at random" onDice={() => act('Change what the Lunatic is told', (g) => rollDelusion(g, enabledRoles(), secureRng, 'bluffs'))}>
              <div className="slots">
                {told.bluffs.map((id, index) => (
                  <button key={id} type="button" className="slot slot--tall" data-team={teamOf(id)} onClick={() => setPicking({ part: 'bluffs', index })}>
                    <RoleIcon role={id} line={4.4} />
                    <span className="caps">{roleName(id)}</span>
                  </button>
                ))}
              </div>
            </Pick>
          </>
        )}
      </Secret>
      {picking?.part === 'belief' && <BeliefPicker id={seat.id} onClose={done} />}
      {picking?.part === 'minions' && <FakeMinionPicker index={picking.index} onClose={done} />}
      {picking?.part === 'bluffs' && <FakeBluffPicker index={picking.index} onClose={done} />}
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
