import { useEffect, useState, type ReactNode } from 'react';
import type { PictureId } from '../../game/lessons';
import { TEAM_LABEL, teamOf } from '../../game/roles';
import { TB_IDS, type RoleId, type Team } from '../../game/types';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { Burst } from '../../ui/Type';

/** Counts up while a picture is on screen, for the ones that change by themselves. */
export function useBeat(ms: number): number {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setBeat((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return beat;
}

export function Picture({ id, beat }: { id: PictureId; beat: number }) {
  switch (id) {
    case 'similar':
      return <Similar />;
    case 'everyone':
      return <Everyone />;
    case 'kinds':
      return <Kinds />;
    case 'secret':
      return <Secret />;
    case 'cycle':
      return <Cycle day={beat % 2 === 1} />;
    case 'button':
      return <BigButton />;
    case 'box':
      return <HeldBox />;
    case 'undo':
      return <Undo />;
  }
}

const Sign = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <li>
    <Icon name={icon} line={4.6} />
    <span className="caps">{children}</span>
  </li>
);

/** The two games everybody knows walk in from the sides, and ours stands between them. */
const Similar = () => (
  <div className="pic pic--similar">
    <Burst className="pic__burst" rays={32} />
    <div className="trio">
      <span className="trio__side">
        <Icon name="wolf" line={3.4} />
      </span>
      <span className="trio__tower">
        <Icon name="tower" line={3} />
      </span>
      <span className="trio__side">
        <Icon name="mafia" line={3.4} />
      </span>
    </div>
    <ul className="signs">
      <Sign icon="eye-closed">Secret roles</Sign>
      <Sign icon="moon">Night kills</Sign>
      <Sign icon="hand">Day votes</Sign>
    </ul>
  </div>
);

const TURNS: RoleId[][] = [
  ['empath', 'chef', 'slayer', 'butler', 'spy', 'monk'],
  ['virgin', 'fortuneteller', 'saint', 'imp', 'mayor', 'undertaker'],
  ['poisoner', 'soldier', 'washerwoman', 'recluse', 'ravenkeeper', 'baron'],
];

/** Plain faces turn into characters. Next to them somebody dies, and goes on talking and voting. */
function Everyone() {
  const beat = useBeat(2600);
  const roles = beat === 0 ? null : TURNS[(beat - 1) % TURNS.length]!;
  return (
    <div className="pic pic--everyone">
      <figure>
        <div className="faces">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="faces__one" style={{ '--i': i } as React.CSSProperties}>
              <span className="faces__side" key={roles?.[i] ?? '?'} data-team={roles ? teamOf(roles[i]!) : undefined}>
                {roles ? <RoleIcon role={roles[i]!} line={4} /> : <b className="numeral">?</b>}
              </span>
            </span>
          ))}
        </div>
        <figcaption className="caps">
          Everyone has <em>a character</em>
        </figcaption>
      </figure>
      <figure>
        <div className="spirit">
          <Icon name="ghost" line={3.2} className="spirit__ghost" />
          <Icon name="speech" line={4.4} className="spirit__talk" />
          <Icon name="hand" line={4.4} className="spirit__hand" />
        </div>
        <figcaption className="caps">
          The dead <em>play on</em>
        </figcaption>
      </figure>
    </div>
  );
}

const ABOUT: Record<Team, string> = { townsfolk: 'helpful', outsider: 'good, but trouble', minion: 'help the Demon', demon: 'kills' };

const Kind = ({ team }: { team: Team }) => (
  <div className="kind" data-team={team}>
    <p className="display">{TEAM_LABEL[team].many}</p>
    <p className="caps">
      <em>{ABOUT[team]}</em>
    </p>
    <div className="kind__faces">
      {/* An example is enough, and these are the ones that new players meet first. */}
      {TB_IDS.filter((id) => teamOf(id) === team).map((id, i) => (
        <RoleIcon key={id} role={id} line={team === 'demon' ? 3 : 4.6} className={`kind__${i % 3}`} />
      ))}
    </div>
  </div>
);

const Kinds = () => (
  <div className="pic pic--kinds">
    <section>
      <h2 className="caps">Good</h2>
      <Kind team="townsfolk" />
      <Kind team="outsider" />
    </section>
    <section>
      <h2 className="caps">Evil</h2>
      <Kind team="minion" />
      <Kind team="demon" />
    </section>
  </div>
);

/** A card is turned over for one pair of eyes, and turned back before anybody else can look. */
const Secret = () => (
  <div className="pic pic--secret">
    <Icon name="eye-closed" line={4} className="peek peek--left" />
    <div className="flip">
      <div className="flip__card">
        <div className="flip__front" data-team="townsfolk">
          <RoleIcon role="empath" line={3} />
          <span className="display">Empath</span>
        </div>
        <div className="flip__back">
          <Icon name="bell" line={2.6} />
        </div>
      </div>
    </div>
    <Icon name="eye-closed" line={4} className="peek peek--right" />
    <span className="peek peek--you">
      <Icon name="eye" line={4} />
      <Icon name="eye-closed" line={4} />
    </span>
  </div>
);

/** Sun and moon take turns above the horizon, and the people under them close and open their eyes. */
const Cycle = ({ day }: { day: boolean }) => (
  <div className="pic pic--cycle" data-day={day ? '' : undefined}>
    <div className="orbit">
      <div className="orbit__disc">
        <Icon name="moon" line={2.8} />
        <Icon name="sun" line={2.8} />
      </div>
    </div>
    <div className="orbit__eyes">
      {Array.from({ length: 7 }, (_, i) => (
        <Icon key={`${i}${day}`} name={day ? 'eye' : 'eye-closed'} line={5.4} />
      ))}
    </div>
  </div>
);

// For the storyteller alone: pieces of the app itself, doing what they do in a game -------------

const BUTTON: Array<{ cue: string; icon: IconName; verb: string; who: string; end: IconName; awake?: number }> = [
  { cue: 'Wake Ana and show them this.', icon: 'eye', verb: 'Show', who: 'Ana', end: 'phone', awake: 0 },
  { cue: 'Wait until Ana has closed their eyes.', icon: 'eye-closed', verb: 'Next:', who: 'Empath', end: 'arrow' },
  { cue: 'Wake Eli and show them this.', icon: 'eye', verb: 'Show', who: 'Eli', end: 'phone', awake: 4 },
  { cue: 'Wait until Eli has closed their eyes.', icon: 'eye-closed', verb: 'Next:', who: 'Dawn', end: 'arrow' },
];

/** The main button of the night. It is pressed, and says something new. */
function BigButton() {
  const { cue, icon, verb, who, end, awake } = BUTTON[useBeat(2400) % BUTTON.length]!;
  return (
    <div className="pic pic--button">
      <div className="piece">
        {/* The page as it looks at night: the table, what to do, and the button. */}
        <div className="piece__table">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} data-awake={i === awake ? '' : undefined} style={{ '--at': i / 8 } as React.CSSProperties} />
          ))}
        </div>
        <p className="piece__cue" key={cue}>
          <Icon name={icon} line={5} /> {cue}
        </p>
        <p className="piece__cta caps" key={who + verb}>
          <span>
            {verb} <em>{who}</em>
          </span>
          <Icon name={end} line={4} />
        </p>
        <Icon name="point" line={4} className="piece__finger" key={`f${cue}`} />
      </div>
    </div>
  );
}

const BOX = ['No special rule applies. Go on to count the votes.', 'Gus is the Virgin and Ana is a Townsfolk. Go on, and Ana is executed at once.'];

/** The box is held open and falls shut again. The button below never changes, whatever it says. */
function HeldBox() {
  const beat = useBeat(1900);
  const open = beat % 2 === 1;
  return (
    <div className="pic pic--box">
      <div className="piece">
        <p className="piece__box" data-open={open ? '' : undefined}>
          {open ? (
            BOX[Math.floor(beat / 2) % BOX.length]
          ) : (
            <span>
              <Icon name="eye-closed" line={5} /> Hold to check for special rules
            </span>
          )}
        </p>
        <p className="piece__cta caps">
          <span>
            Go <em>on</em>
          </span>
          <Icon name="hand" line={4} />
        </p>
        <Icon name="point" line={4} className="piece__finger" data-down={open ? '' : undefined} />
      </div>
    </div>
  );
}

const Undo = () => (
  <div className="pic pic--everyone pic--undo">
    <figure>
      <Icon name="undo" line={3.6} />
      <figcaption className="caps">
        Undo <em>the last step</em>
      </figcaption>
    </figure>
    <figure>
      <span className="heldseat">
        <span>Dana</span>
      </span>
      <figcaption className="caps">
        Hold a seat <em>to change it</em>
      </figcaption>
    </figure>
  </div>
);
