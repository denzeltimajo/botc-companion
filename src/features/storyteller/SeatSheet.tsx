import { useState } from 'react';
import { act, enabledRoles, listRole, useGame, usePreset } from '../../app/store';
import { meaningOf } from '../../game/coach';
import { TOKEN_LABEL, feign, killSeat, loseGain, placeToken, reviveSeat } from '../../game/effects';
import { assignRole, chooseAbility, dieByHand, markTold, setHerring } from '../../game/game';
import { secureRng } from '../../game/random';
import { isDemon, roleName } from '../../game/roles';
import { actingRole, gainOf, holds, isAlive, isMistaken, players, seatById, seatName, sideOf } from '../../game/seating';
import type { RoleId, TokenKind } from '../../game/types';
import { HoldButton, IconButton, Pill, Segments, Sheet, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { AboutSheet, topicOf } from './About';
import { RolePicker } from './RolePicker';
import { AbilityPicker, BeliefPicker, GiftPicker } from './pickers';
import { MarkIcon, RoleChip, markTitle } from './marks';
import { showCards } from './session';

/** `nights` is how long it lasts, for signs that do not come off by themselves in the evening. */
const ADDABLE: Array<{ kind: TokenKind; source: RoleId; nights?: number }> = [
  { kind: 'poisoned', source: 'poisoner' },
  { kind: 'protected', source: 'monk' },
  { kind: 'herring', source: 'fortuneteller' },
  { kind: 'master', source: 'butler' },
  { kind: 'spent', source: 'virgin' },
  { kind: 'spent', source: 'slayer' },
  { kind: 'newdemon', source: 'scarletwoman' },

  { kind: 'poisoned', source: 'pukka' },
  { kind: 'drunk', source: 'sailor', nights: 1 },
  { kind: 'drunk', source: 'innkeeper', nights: 1 },
  { kind: 'drunk', source: 'courtier', nights: 3 },
  { kind: 'drunk', source: 'goon', nights: 1 },
  { kind: 'drunk', source: 'minstrel', nights: 2 },
  { kind: 'drunk', source: 'philosopher' },
  { kind: 'safe', source: 'innkeeper' },
  { kind: 'exorcised', source: 'exorcist', nights: 1 },
  { kind: 'pardoned', source: 'devilsadvocate', nights: 1 },
  { kind: 'grandchild', source: 'grandmother' },
  { kind: 'gossiped', source: 'gossip' },
  { kind: 'cursed', source: 'moonchild' },
  { kind: 'spent', source: 'courtier' },
  { kind: 'spent', source: 'professor' },
  { kind: 'spent', source: 'fool' },
  { kind: 'spent', source: 'assassin' },
];

/** Everything about one player. The private half stays shut by day until it is held open. */
export function SeatSheet({ id, revealed, theme, onClose }: { id: string; revealed: boolean; theme: 'night' | 'day'; onClose: () => void }) {
  const game = useGame((g) => g);
  const seat = seatById(game, id);
  const [unlocked, setUnlocked] = useState(false);
  const [picking, setPicking] = useState<'role' | 'belief' | 'gift' | 'ability' | null>(null);
  const [about, setAbout] = useState(false);
  const [note, setNote] = useState('');
  const { roles: list } = usePreset();
  // Someone without a character has nothing to hide, which keeps recording a hand-drawn bag quick.
  const [blank] = useState(seat?.role == null);
  if (!seat) return null;

  const name = seatName(game, id);
  const started = game.stage !== 'setup';
  const open = revealed || unlocked || blank;
  const holder = (role: RoleId) => players(game).find((s) => s.role === role && s.id !== id);

  if (picking === 'role')
    return (
      <RolePicker
        title={`${name} is the…`}
        value={seat.role}
        more
        note={(role) => (holder(role) ? seatName(game, holder(role)!.id) : null)}
        onClose={() => setPicking(null)}
        onPick={(role) => {
          listRole(role);
          act('Change character', (g) => assignRole(g, id, role, enabledRoles(), secureRng));
          setPicking(null);
        }}
      />
    );
  if (picking === 'belief') return <BeliefPicker id={id} onClose={() => setPicking(null)} />;
  if (picking === 'gift') return <GiftPicker onClose={() => setPicking(null)} />;
  if (picking === 'ability')
    return (
      <AbilityPicker
        title={`${name} has the ability of the…`}
        value={gainOf(seat)?.source ?? null}
        onClose={() => setPicking(null)}
        onPick={(role) => {
          act('Change the chosen ability', (g) => chooseAbility(g, id, role, secureRng));
          setPicking(null);
        }}
      />
    );

  // These two can change sides, and so can a Philosopher who has chosen one of them.
  const turning = (['goon', 'ogre'] as const).find((role) => seat.role === role || (seat.role === 'philosopher' && gainOf(seat)?.source === role));

  // By day, what the town has been told. An unannounced death must not show here either.
  const alive = open ? isAlive(seat) : !seat.shownDead;
  // A Zombuul can also be somewhere in between.
  const life = open && seat.feigns ? 'undead' : alive ? 'alive' : 'dead';
  const die = (g: typeof game, as: string) => {
    if (as === 'alive') reviveSeat(g, id);
    else if (as === 'undead') {
      if (!seat.alive) reviveSeat(g, id);
      feign(g, id);
    } else if (seat.role === 'zombuul') killSeat(g, id);
    else dieByHand(g, id, enabledRoles(), secureRng);
  };

  return (
    <Sheet title={name} onClose={onClose} theme={theme}>
      {started && (
        <section className="stack">
          <Segments
            label="Alive or dead"
            value={life}
            options={[
              { value: 'alive', label: 'Alive' },
              ...(open && seat.role === 'zombuul' ? [{ value: 'undead', label: 'Seems dead' }] : []),
              { value: 'dead', label: 'Dead' },
            ]}
            onChange={(value) => act(value === 'alive' ? `${name} lives` : `${name} dies`, (g) => die(g, value))}
          />
          {!alive && (
            <Switch
              checked={seat.ghostVote}
              onChange={(on) => act('Change dead vote', (g) => void (seatById(g, id)!.ghostVote = on))}
              note="Each dead player votes once more in the whole game."
            >
              Still has a vote
            </Switch>
          )}
        </section>
      )}

      {!open ? (
        <HoldButton className="unlock" onDone={() => setUnlocked(true)}>
          Hold to open private details
        </HoldButton>
      ) : (
        <section className="stack">
          <div className="line">
            <RoleChip role={seat.role} onClick={() => setPicking('role')} />
            {seat.role && (
              <Pill
                icon="phone"
                onClick={() => {
                  const shown = actingRole(seat);
                  if (shown) showCards([{ kind: 'role', lead: 'You are the', role: shown, own: true }], { viewer: id });
                  act(null, (g) => markTold(g, id));
                  onClose();
                }}
              >
                Show them
              </Pill>
            )}
          </div>
          {seat.role && (
            <button type="button" className="aside" onClick={() => setAbout(true)}>
              <Icon name="help" /> <span>What the {roleName(seat.role)} does</span>
            </button>
          )}
          {isMistaken(seat) && (
            <div className="line">
              <span className="micro dim">Thinks they are</span>
              <RoleChip role={seat.believes} onClick={() => setPicking('belief')} />
            </div>
          )}

          {started && actingRole(seat) === 'philosopher' && (
            <div className="line">
              <span className="micro dim">Has the ability of</span>
              <RoleChip role={gainOf(seat)?.source ?? null} onClick={() => setPicking('ability')} />
            </div>
          )}

          {isDemon(seat.role) && game.gift && players(game).some((s) => s.role === 'boffin' && s.alive) && (
            <div className="line">
              <span className="micro dim">From the Boffin</span>
              <RoleChip role={game.gift} onClick={() => setPicking('gift')} />
            </div>
          )}

          {turning && (
            <Switch
              checked={sideOf(seat) === 'evil'}
              onChange={(on) =>
                act(`The ${roleName(seat.role!)} is ${on ? 'evil' : 'good'}`, (g) => {
                  const turned = seatById(g, id)!;
                  if (on) turned.turned = 'evil';
                  else delete turned.turned;
                })
              }
              note={`Whose side they are on now. The app changes it when ${turning === 'goon' ? 'somebody chooses them' : 'they choose somebody'}.`}
            >
              On the evil side
            </Switch>
          )}

          {seat.tokens.length > 0 && <h3 className="micro dim">Signs</h3>}
          {seat.tokens.length > 0 && (
            <ul className="ledger marks">
              {seat.tokens.map((token) => (
                <li key={token.id}>
                  <span className="marks__name">
                    <MarkIcon token={token} />
                    <span>
                      {markTitle(token)}
                      <small>{meaningOf(token, holds(game, token))}</small>
                    </span>
                  </span>
                  <IconButton
                    icon="close"
                    label={`Remove ${markTitle(token)}`}
                    onClick={() =>
                      act('Remove reminder', (g) => {
                        const target = seatById(g, id)!;
                        // Whoever is drunk because of it is sober again.
                        if (token.kind === 'gained') return loseGain(g, target);
                        target.tokens = target.tokens.filter((t) => t.id !== token.id);
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="micro dim">Add a sign</p>
          <div className="names">
            {ADDABLE.filter(({ source }) => list.includes(source) || players(game).some((s) => s.role === source)).map(({ kind, source, nights }) => (
              <Pill
                key={`${kind}${source}`}
                onClick={() =>
                  act(`Add ${TOKEN_LABEL[kind].toLowerCase()}`, (g) => (kind === 'herring' ? setHerring(g, id) : placeToken(g, id, kind, source, nights ? { until: g.cycle + nights } : {})))
                }
              >
                <MarkIcon token={{ kind, source }} /> {TOKEN_LABEL[kind]}
                {(kind === 'spent' || kind === 'drunk') && ` · ${roleName(source)}`}
              </Pill>
            ))}
          </div>
          <form
            className="add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.trim()) return;
              act('Add note', (g) => placeToken(g, id, 'custom', null, { label: note.trim() }));
              setNote('');
            }}
          >
            <input className="field" aria-label="Your own reminder" placeholder="Your own reminder" maxLength={28} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="submit" className="icon-button" aria-label="Add reminder" disabled={!note.trim()}>
              <Icon name="plus" />
            </button>
          </form>
        </section>
      )}
      {about && seat.role && <AboutSheet game={game} topic={topicOf(seat.role, id)} theme={theme} onClose={() => setAbout(false)} />}
    </Sheet>
  );
}
