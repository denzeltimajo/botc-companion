import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DOES, ofType, sixes, type PictureId } from '../../game/lessons';
import { TEAMS, TEAM_LABEL, roleName, teamCount, teamOf, teamTitle } from '../../game/roles';
import { TABLE_SIZES, baseCounts, isTableSize } from '../../game/setup';
import type { RoleId, Team } from '../../game/types';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { Burst } from '../../ui/Type';

interface Shown {
  /** The characters people are going to play with. Nobody should wait for one that is not among them. */
  roles: readonly RoleId[];
}

/** Everything on a slide is there at once, and stays. Whatever still moves is only breathing. */
export function Picture({ id, roles, players }: Shown & { id: PictureId; players: number }) {
  switch (id) {
    case 'games':
      return <Games />;
    case 'ending':
      return <Ending />;
    case 'similar':
      return <Similar />;
    case 'everyone':
      return <Everyone roles={roles} />;
    case 'good':
      return <Side teams={['townsfolk', 'outsider']} roles={roles} />;
    case 'evil':
      return <Side teams={['minion', 'demon']} roles={roles} />;
    case 'kinds':
      return <Kinds roles={roles} />;
    case 'numbers':
      return <Numbers players={players} />;
    case 'townsfolk':
    case 'outsider':
    case 'minion':
      return <Three team={id} roles={roles} />;
    case 'demon':
      return <TheDemon roles={roles} />;
    case 'join':
      return <Join roles={roles} />;
    case 'sleep':
      return (
        <Watching room={<Room />}>
          <Icon name="moon" line={3} />
          <p className="display">Close your eyes</p>
        </Watching>
      );
    case 'learn':
      return (
        <Watching room={<Room awake={3} />}>
          <p className="numeral">1</p>
          <p className="caps">of your two living neighbors is evil</p>
        </Watching>
      );
    case 'point':
      return (
        <Watching room={<Room awake={1} points />}>
          <p className="caps">Choose a player</p>
          <div className="tv__ring">
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} data-on={i === 2 ? '' : undefined} style={{ '--at': i / 7 } as CSSProperties} />
            ))}
          </div>
        </Watching>
      );
    case 'morning':
      return (
        <Watching day room={<Room awake="all" dead={5} />}>
          <p className="display">Farah</p>
          <p className="caps">
            died <em>in the night</em>
          </p>
        </Watching>
      );
    case 'truth':
      return <Truth />;
    case 'views':
      return <Views />;
    case 'wake':
      return (
        <Steps>
          <Step icon="eye">
            Wake <em>one of them</em>
          </Step>
          <Step icon="phone">
            Show <em>the card</em>
          </Step>
          <Step icon="eye-closed">
            Wait <em>until asleep</em>
          </Step>
        </Steps>
      );
    case 'day':
      return (
        <Steps>
          <Step icon="speech">
            Let them <em>talk</em>
          </Step>
          <Step icon="point">
            Take <em>nominations</em>
          </Step>
          <Step icon="hand">
            Count <em>the votes</em>
          </Step>
        </Steps>
      );
    case 'button':
      return <BigButton />;
    case 'box':
      return <HeldBox />;
    case 'undo':
      return <Undo />;
  }
}

// Games of this kind ----------------------------------------------------------------------------

const GAMES: ReadonlyArray<[IconName, string]> = [
  ['mafia', 'Mafia'],
  ['wolf', 'Werewolf'],
  ['helmet', 'Among Us'],
  ['hood', 'The Traitors'],
  ['pilgrim', 'Town of Salem'],
  ['sword', 'Avalon'],
];

const Games = () => (
  <ul className="pic pic--games">
    {GAMES.map(([icon, name]) => (
      <li key={name}>
        <Icon name={icon} line={3.6} />
        <span className="caps">{name}</span>
      </li>
    ))}
  </ul>
);

/** Who is left in the end: `p` for a villager and `w` for a wolf, in capitals if they are out. */
const Left = ({ who }: { who: string }) => (
  <div className="left">
    {[...who].map((c, i) => (
      <span key={i} data-team={c.toLowerCase() === 'w' ? 'demon' : 'townsfolk'} data-dead={c === c.toUpperCase() ? '' : undefined}>
        <Icon name={c.toLowerCase() === 'w' ? 'wolf' : 'person'} line={4.6} />
      </span>
    ))}
  </div>
);

const Ending = () => (
  <div className="pic pic--ending">
    <section data-team="townsfolk">
      <h2 className="display">The villagers win</h2>
      <p className="caps">if every wolf is out</p>
      <Left who="pppWW" />
    </section>
    <section data-team="demon">
      <h2 className="display">The wolves win</h2>
      <p className="caps">if they are half of you</p>
      <Left who="ppwwP" />
    </section>
  </div>
);

// Introduction ----------------------------------------------------------------------------------

const Sign = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <li>
    <Icon name={icon} line={4.6} />
    <span className="caps">{children}</span>
  </li>
);

/** The two games everybody knows, and ours between them. */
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

/** Characters, and there are many more of them than fit on a slide. Next to them somebody who is dead and still takes part. */
function Everyone({ roles }: Shown) {
  const [turn, setTurn] = useState(0);
  const turns = sixes(roles);
  useEffect(() => {
    const timer = setInterval(() => setTurn((n) => n + 1), 3200);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="pic pic--everyone">
      <figure>
        <Faces roles={turns[turn % turns.length]!} />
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
          The dead <em>talk and vote</em>
        </figcaption>
      </figure>
    </div>
  );
}

const Faces = ({ roles }: { roles: ReadonlyArray<RoleId | null> }) => (
  <div className="faces">
    {roles.map((role, i) => (
      <span key={i} className="faces__one" style={{ '--i': i } as CSSProperties}>
        <span className="faces__side" key={role ?? '?'} data-team={role ? teamOf(role) : undefined}>
          {role ? <RoleIcon role={role} line={4} /> : <b className="numeral">?</b>}
        </span>
      </span>
    ))}
  </div>
);

// The types of characters ------------------------------------------------------------------------

/** What each of them is there for. */
const JOB: Record<Team, string> = { townsfolk: 'find the Demon', outsider: 'get in the way', minion: 'help the Demon', demon: 'kills at night' };

/** The same for somebody who hears of them for the first time. */
const FIRST: Record<Team, string> = { ...JOB, townsfolk: 'helpful abilities', outsider: 'good, but a burden' };

const Kind = ({ team, about, faces }: { team: Team; about: string; faces: readonly RoleId[] }) => (
  <div className="kind" data-team={team} data-faces={faces.length === 1 ? 'one' : faces.length > 4 ? 'many' : 'few'}>
    <p className="display">{TEAM_LABEL[team].many}</p>
    <p className="caps">
      <em>{about}</em>
    </p>
    <div className="kind__faces">
      {faces.map((id, i) => (
        <RoleIcon key={id} role={id} line={faces.length === 1 ? 3 : 4.6} className={`kind__${i % 3}`} />
      ))}
    </div>
  </div>
);

/** Everybody on one side. */
const Side = ({ teams, roles }: Shown & { teams: readonly Team[] }) => (
  <div className="pic pic--side">
    {teams.map((team) => (
      <Kind key={team} team={team} about={FIRST[team]} faces={ofType(roles, team).slice(0, team === 'townsfolk' ? 6 : 4)} />
    ))}
  </div>
);

/** Everybody there is, as far as there is room. */
const Kinds = ({ roles }: Shown) => {
  const kind = (team: Team) => <Kind team={team} about={JOB[team]} faces={ofType(roles, team).slice(0, 15)} />;
  return (
    <div className="pic pic--kinds">
      <section>
        <h2 className="caps">Good</h2>
        {kind('townsfolk')}
        {kind('outsider')}
      </section>
      <section>
        <h2 className="caps">Evil</h2>
        {kind('minion')}
        {kind('demon')}
      </section>
    </div>
  );
};

/** The official numbers for every table, with the one that is here right now marked. */
const Numbers = ({ players }: { players: number }) => (
  <div className="pic">
    <ul className="numbers" data-marked={isTableSize(players) ? '' : undefined}>
      <li className="numbers__names" aria-hidden="true">
        <b className="caps">Players</b>
        {TEAMS.map((team) => (
          <b key={team} className="caps" data-team={team}>
            {teamTitle(team, 1)}
          </b>
        ))}
      </li>
      {TABLE_SIZES.map((size) => {
        const counts = baseCounts(size);
        const here = size === players;
        return (
          <li key={size} data-here={here ? '' : undefined} data-theme={here ? 'day' : undefined}>
            <span className="sr-only">
              {size} players{here && ', as many as you are'}: {TEAMS.map((team) => teamCount(team, counts[team])).join(', ')}
            </span>
            <b className="numeral" aria-hidden="true">
              {size}
            </b>
            {TEAMS.map((team) => (
              <b key={team} className="numeral" data-team={team} aria-hidden="true">
                {counts[team]}
              </b>
            ))}
          </li>
        );
      })}
    </ul>
  </div>
);

/** Three of a kind, and what sort of thing they do. */
const Three = ({ team, roles }: Shown & { team: Team }) => {
  const some = ofType(roles, team).slice(0, 3);
  return (
    <div className="pic pic--three" data-team={team} style={{ '--n': some.length } as CSSProperties}>
      {some.map((role) => (
        <figure key={role}>
          <RoleIcon role={role} line={3} />
          <figcaption>
            <b className="display">{roleName(role)}</b>
            <span className="caps">{DOES[role]}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
};

/** There is one in every game, but a list can have several who might be it. */
const TheDemon = ({ roles }: Shown) => {
  const demons = ofType(roles, 'demon').slice(0, 4);
  return (
    <div className="pic pic--demon" data-team="demon">
      {demons.length === 1 ? (
        <RoleIcon role={demons[0]!} line={2.6} />
      ) : (
        <div className="demons">
          {demons.map((role) => (
            <figure key={role}>
              <RoleIcon role={role} line={3.4} />
              <figcaption className="caps">{roleName(role)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <ul className="signs">
        <Sign icon="moon">Kills at night</Sign>
        <Sign icon="speech">Lies by day</Sign>
        <Sign icon="blade">Dies? Good wins</Sign>
      </ul>
    </div>
  );
};

// How to play -------------------------------------------------------------------------------------

/** Three things to do on a phone of one's own. The name has to fit on it. */
const Join = ({ roles }: Shown) => {
  const mine = ofType(roles, 'townsfolk').find((id) => roleName(id).length < 9) ?? 'empath';
  return (
    <div className="pic pic--steps">
      <figure>
        <span className="step__art">
          <Icon name="qr" line={4.4} />
        </span>
        <figcaption className="caps">
          Scan <em>the code</em>
        </figcaption>
      </figure>
      <figure>
        <span className="step__art step__phone">
          {['Ana', 'Ben', 'Cleo'].map((name) => (
            <b key={name} data-on={name === 'Ben' ? '' : undefined}>
              {name}
            </b>
          ))}
        </span>
        <figcaption className="caps">
          Tap <em>your name</em>
        </figcaption>
      </figure>
      <figure>
        <span className="step__art step__phone">
          <RoleIcon role={mine} line={3.6} />
          <b className="display">{roleName(mine)}</b>
        </span>
        <figcaption className="caps">
          See <em>who you are</em>
        </figcaption>
      </figure>
    </div>
  );
};

/** The public screen as it stands in the room. */
const Tv = ({ day, children }: { day?: boolean | undefined; children: ReactNode }) => (
  <div className="tv" data-theme={day ? 'day' : 'night'}>
    <div className="tv__glass">{children}</div>
  </div>
);

/** The people in front of it, with their eyes open or closed. */
const Room = ({ awake, dead, points }: { awake?: number | 'all'; dead?: number; points?: boolean }) => (
  <div className="room">
    {Array.from({ length: 7 }, (_, i) => {
      const open = awake === 'all' || awake === i;
      return (
        <span key={i} data-open={open ? '' : undefined} data-one={awake === i ? '' : undefined} data-dead={dead === i ? '' : undefined}>
          <Icon name={open && dead !== i ? 'eye' : 'eye-closed'} line={6} />
          {points && awake === i && <Icon name="point" line={5} className="room__hand" />}
        </span>
      );
    })}
  </div>
);

const Watching = ({ day, room, children }: { day?: boolean; room: ReactNode; children: ReactNode }) => (
  <div className="pic pic--watching">
    <Tv day={day}>{children}</Tv>
    {room}
  </div>
);

/** The same question, answered twice. */
const Truth = () => (
  <div className="pic pic--truth">
    <figure>
      <Tv>
        <p className="numeral">1</p>
      </Tv>
      <figcaption className="caps">
        Healthy
        <em>true</em>
      </figcaption>
    </figure>
    <figure>
      <Tv>
        <p className="numeral">0</p>
        <Icon name="drop" line={5} className="tv__drop" />
      </Tv>
      <figcaption className="caps">
        Drunk or poisoned
        <em>maybe false</em>
      </figcaption>
    </figure>
  </div>
);

// For the storyteller alone -------------------------------------------------------------------------

const Steps = ({ children }: { children: ReactNode }) => <div className="pic pic--steps">{children}</div>;
const Step = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <figure>
    <span className="step__art">
      <Icon name={icon} line={3.8} />
    </span>
    <figcaption className="caps">{children}</figcaption>
  </figure>
);

const Views = () => (
  <div className="pic pic--everyone">
    <figure>
      <Faces roles={[null, null, null, null, null, null]} />
      <figcaption className="caps">
        What <em>the players see</em>
      </figcaption>
    </figure>
    <figure>
      <Faces roles={['washerwoman', 'fortuneteller', 'imp', 'monk', 'drunk', 'poisoner']} />
      <figcaption className="caps">
        What <em>you see</em>
      </figcaption>
    </figure>
  </div>
);

/** The page as it looks at night: the table, what to do, and the button. */
const BigButton = () => (
  <div className="pic pic--button">
    <div className="piece">
      <div className="piece__table">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} data-awake={i === 0 ? '' : undefined} style={{ '--at': i / 8 } as CSSProperties} />
        ))}
      </div>
      <p className="piece__cue">
        <Icon name="eye" line={5} /> Wake Ana and show them this.
      </p>
      <p className="piece__cta caps">
        <span>
          Show <em>Ana</em>
        </span>
        <Icon name="phone" line={4} />
      </p>
      <Icon name="point" line={4} className="piece__finger" />
    </div>
  </div>
);

/** The box while it is held, and the button below it, which never says anything that somebody else could not read. */
const HeldBox = () => (
  <div className="pic pic--box">
    <div className="piece">
      <p className="piece__box">
        <span>
          <Icon name="eye" line={5} /> Hold to check for special rules
        </span>
        No special rule applies.
      </p>
      <p className="piece__cta caps">
        <span>
          Go <em>on</em>
        </span>
        <Icon name="hand" line={4} />
      </p>
      <Icon name="point" line={4} className="piece__finger" />
    </div>
  </div>
);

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
