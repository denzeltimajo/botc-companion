import { useState } from 'react';
import { setControls, useGame, useSettings } from '../../app/store';
import { TRACKS } from '../../audio/tracks';
import { playable, type Half } from '../../game/music';
import { Segments, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { linkStore } from './session';

/** Music for the nights and for the days. Both are remembered, and the screen changes from one to the other by itself. */
export function Music() {
  const info = linkStore.use((l) => l.info);
  const { music, volume, voice } = useSettings((s) => s.controls);
  const now: Half = useGame((g) => (g.stage === 'night' ? 'night' : 'day'));
  const [half, setHalf] = useState<Half>(now);

  const tracks = info?.tracks ?? TRACKS.map(({ id, name }) => ({ id, name }));
  const onScreen = info?.tracks.map((t) => t.id) ?? null;
  const chosen = (which: Half) => playable(which, music[which], onScreen);
  const nameOf = (id: string | null) => (id === null ? 'Silence' : id === 'auto' ? 'Follow the game' : (tracks.find((t) => t.id === id)?.name ?? 'Your song'));
  const face = (which: Half) => (
    <>
      <Icon name={which === 'night' ? 'moon' : 'sun'} />
      <b>
        {which === 'night' ? 'Night' : 'Day'}
        {which === now && ' · now'}
      </b>
      <em className="caps">{nameOf(chosen(which))}</em>
    </>
  );

  return (
    <section className="block music">
      <h2 className="micro dim">Music</h2>
      {info && !info.sound && <p className="issues">The screen is muted by its browser. Tap or click it once to allow sound.</p>}
      <Segments
        label="Choose music for"
        value={half}
        options={[
          { value: 'night', label: face('night') },
          { value: 'day', label: face('day') },
        ]}
        onChange={setHalf}
      />
      {chosen(half) !== music[half] && <p className="issues">The song you chose is not on this screen. Add it there again, or pick something else.</p>}
      <ul className="tracks" aria-label={half === 'night' ? 'At night' : 'By day'}>
        {[
          // At night there is nothing to follow: it is one piece from dusk to dawn.
          ...(half === 'day' ? [{ id: 'auto', name: nameOf('auto'), hint: 'Mornings, votes and the end have their own' }] : []),
          { id: null, name: nameOf(null), hint: null },
          ...tracks.map(({ id, name }) => ({ id, name, hint: null })),
        ].map(({ id, name, hint }) => (
          <li key={id ?? 'none'}>
            <button type="button" aria-pressed={chosen(half) === id} onClick={() => setControls({ music: { ...music, [half]: id } })}>
              <span>
                <span className="caps">{name}</span>
                {hint && <small>{hint}</small>}
              </span>
              {chosen(half) === id && <Icon name={id === null ? 'mute' : 'volume'} />}
            </button>
          </li>
        ))}
      </ul>
      <p className="fine dim">The screen changes over by itself at nightfall and in the morning. Day also covers the time before the first night and after the game.</p>
      <label className="slider">
        <Icon name="volume" />
        <input type="range" min={0} max={1} step={0.05} value={volume} aria-label="Music volume" onChange={(e) => setControls({ volume: Number(e.target.value) })} />
      </label>
      <p className="fine dim">To play your own songs, open the menu on the screen itself and add files there. They will be listed here.</p>
      <Switch checked={voice} onChange={(on) => setControls({ voice: on })} note="Reads out nightfall, morning, deaths and executions.">
        Spoken announcements
      </Switch>
    </section>
  );
}
