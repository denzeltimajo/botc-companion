import { go } from '../../app/router';
import { useGame } from '../../app/store';
import { jukebox } from '../../audio';
import { encodeGuide } from '../../game/guideLink';
import { players } from '../../game/seating';
import { ROLE_IDS } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Burst, Cut, Marquee } from '../../ui/Type';

export function Home() {
  const stage = useGame((g) => g.stage);
  const cycle = useGame((g) => g.cycle);
  const count = useGame((g) => players(g).length);
  const running = stage === 'night' || stage === 'day';

  return (
    <main className="home grain">
      <header className="home__top">
        <div className="home__brand micro">
          <Icon name="bell" />
          <span>
            Belfry
            <br />
            Storyteller’s companion
          </span>
        </div>
        <a className="micro link" href={`#/guide/${encodeGuide({ roles: [...ROLE_IDS], tips: true })}`}>
          Characters
        </a>
      </header>

      <div className="home__hero">
        <h1 className="display">
          <Burst className="home__burst" />
          <span className="home__line">
            <Cut text="Belfry" cuts={[{ at: 31, lean: 2.4, slip: 0.06 }, { at: 66, lean: -1.6, slip: 0.02 }]} />
          </span>
          <span className="home__line">
            <Cut text="Trouble" cuts={[{ at: 46, lean: -2, slip: -0.05 }]} />
          </span>
          <span className="home__line">
            <Cut text="Brewing" cuts={[{ at: 24, lean: 1.5, slip: 0.05, line: false }, { at: 70, lean: 2.2, slip: -0.02 }]} />
          </span>
          <span className="home__line">
            <Cut text="Tonight" cuts={[{ at: 58, lean: -2.4, slip: 0.055 }]} />
          </span>
        </h1>
      </div>

      <nav className="home__choices" aria-label="Choose what this device is">
        {running && (
          <button type="button" className="caps" data-wide onClick={() => go('storyteller')}>
            <span>
              Resume <em>{stage === 'night' ? `night ${cycle}` : `day ${cycle}`}</em>
            </span>
            <Icon name="arrow" />
            <small>{count} players at the table</small>
          </button>
        )}
        {!running && (
          <button type="button" className="caps" onClick={() => go('storyteller')}>
            <span>
              I am the <em>storyteller</em>
            </span>
            <Icon name="arrow" />
            <small>Run the game from this phone or tablet</small>
          </button>
        )}
        <button
          type="button"
          className="caps"
          onClick={() => {
            // Sound has to be allowed from inside a tap, and this is the last one the screen will get.
            void jukebox.unlock();
            go('screen');
          }}
        >
          <span>
            This is the <em>public screen</em>
          </span>
          <Icon name="arrow" />
          <small>Show the town on a TV, laptop or spare tablet</small>
        </button>
      </nav>

      <footer className="home__foot">
        <RoleIcon role="imp" />
        <p>
          A free, unofficial fan project for running Blood on the Clocktower in person. Not made or endorsed by The Pandemonium Institute.
          You still need the <a href="https://bloodontheclocktower.com/">real game</a>.
        </p>
      </footer>
      <Marquee items={['Close your eyes', 'Trust nobody', 'Good night', 'Somebody is lying']} />
    </main>
  );
}
