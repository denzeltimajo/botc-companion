import type { CSSProperties } from 'react';
import { useEnlarged } from '../../app/hooks';
import { go } from '../../app/router';
import { useGame, usePreset, useSettings } from '../../app/store';
import { jukebox } from '../../audio';
import { encodeGuide } from '../../game/guideLink';
import { guideName } from '../../game/presets';
import { players } from '../../game/seating';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Lava } from '../../ui/Lava';
import { Cut, Marquee } from '../../ui/Type';

export function Home() {
  const stage = useGame((g) => g.stage);
  const cycle = useGame((g) => g.cycle);
  const count = useGame((g) => players(g).length);
  const running = stage === 'night' || stage === 'day';
  // What this device plays with. For everybody but the storyteller that is the edition to begin with.
  const preset = usePreset();
  const tips = useSettings((s) => s.tips);
  const notes = useSettings((s) => s.notes);
  const enlarged = useEnlarged();

  return (
    <main className="home grain" data-enlarged={enlarged > 1 ? '' : undefined} style={{ '--enlarged': enlarged } as CSSProperties}>
      <Lava className="home__lava" />
      <header className="home__top">
        <div className="home__brand micro">
          <Icon name="bell" />
          <span>
            Sentry Bell
            <br />
            Storyteller’s companion
          </span>
        </div>
        <a className="micro link" href={`#/guide/${encodeGuide({ roles: preset.roles, tips, notes, ...guideName(preset) })}`}>
          Characters
        </a>
      </header>

      <div className="home__hero">
        <hgroup className="display">
          {/* Two lines each on an upright screen, one each on a wide one. */}
          <h1>
            <span>
              <Cut text="Sentry" cuts={[{ at: 31, lean: 2.4, slip: 0.06 }, { at: 66, lean: -1.6, slip: 0.02 }]} />
            </span>{' '}
            <span>
              <Cut text="Bell" cuts={[{ at: 52, lean: -2, slip: -0.05 }]} />
            </span>
          </h1>
          <p>A Blood on the Clocktower companion app</p>
        </hgroup>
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
