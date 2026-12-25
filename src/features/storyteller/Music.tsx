import { useState } from 'react';
import { addLink, removeLink, setControls, settingsStore, useGame, useSettings } from '../../app/store';
import { TRACKS } from '../../audio/tracks';
import { playable, type Half } from '../../game/music';
import { readLink, videoOf } from '../../game/youtube';
import type { VideoProblem } from '../../net/protocol';
import { askYouTube, type Answer } from '../../net/youtube';
import { IconButton, Pill, Segments, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { linkStore, playableOn } from './session';

const PROBLEM: Record<VideoProblem, string> = {
  tap: 'The browser of the public screen wants somebody to tap the video once. After that it plays by itself.',
  missing: 'YouTube does not have this video, or it is private.',
  forbidden: 'The owner of this video only lets it play on YouTube itself.',
  offline: 'The public screen cannot reach YouTube.',
  broken: 'YouTube’s player gave up on this video.',
};

/** Music for the nights and for the days. Both are remembered, and the screen changes from one to the other by itself. */
export function Music() {
  const info = linkStore.use((l) => l.info);
  const links = useSettings((s) => s.links);
  const { music, volumes, muteDay, retry, voice } = useSettings((s) => s.controls);
  const now: Half = useGame((g) => (g.stage === 'night' ? 'night' : 'day'));
  const [half, setHalf] = useState<Half>(now);

  const tracks = info?.tracks ?? TRACKS.map(({ id, name }) => ({ id, name }));
  const onScreen = playableOn(info);
  const chosen = (which: Half) => playable(which, music[which], onScreen);
  const linkName = (id: string) => links.find((l) => l.id === id)?.name || (videoOf(id)?.list ? 'A playlist' : 'A video');
  const nameOf = (id: string | null) =>
    id === null ? 'Silence' : id === 'auto' ? 'Follow the game' : videoOf(id) ? linkName(id) : (tracks.find((t) => t.id === id)?.name ?? 'Your song');
  const choose = (id: string | null) => setControls({ music: { ...settingsStore.get().controls.music, [half]: id } });
  const face = (which: Half) => (
    <>
      <Icon name={which === 'night' ? 'moon' : 'sun'} />
      <b>
        {which === 'night' ? 'Night' : 'Day'}
        {which === 'day' && muteDay ? ' · muted' : which === now && ' · now'}
      </b>
      <em className="caps">{nameOf(chosen(which))}</em>
    </>
  );

  const wanted = music[half];
  const video = videoOf(wanted) ? wanted : null;
  const problem = info?.videos?.find((v) => v.id === video)?.problem;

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
      <label className="slider">
        <Icon name="volume" />
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volumes[half]}
          aria-label={half === 'night' ? 'Volume at night' : 'Volume by day'}
          onChange={(e) => setControls({ volumes: { ...volumes, [half]: Number(e.target.value) } })}
        />
      </label>
      {half === 'day' && (
        <Switch checked={muteDay} onChange={(on) => setControls({ muteDay: on })} note="Before the first night, all day long, and after the game. Bells still ring, and the night keeps its music.">
          Mute the day’s music
        </Switch>
      )}

      {video && info && !info.videos ? (
        <p className="issues">The public screen is still running an older version of this app. Reload it there to play links.</p>
      ) : problem ? (
        <div className="trouble">
          <p className="issues">
            {PROBLEM[problem]}
            {problem !== 'tap' && ' Until that changes, the app plays its own music.'}
          </p>
          {problem !== 'tap' && (
            <Pill icon="turn" onClick={() => setControls({ retry: retry + 1 })}>
              Try again
            </Pill>
          )}
        </div>
      ) : (
        chosen(half) !== wanted && <p className="issues">The song you chose is not on this screen. Add it there again, or pick something else.</p>
      )}

      <ul className="tracks" aria-label={half === 'night' ? 'At night' : 'By day'}>
        {[
          // At night there is nothing to follow: it is one piece from dusk to dawn.
          ...(half === 'day' ? [{ id: 'auto', hint: 'Mornings, votes and the end have their own', link: false }] : []),
          { id: null, hint: null, link: false },
          ...tracks.map(({ id }) => ({ id, hint: null, link: false })),
          ...links.map(({ id }) => ({ id, hint: 'YouTube', link: true })),
        ].map(({ id, hint, link }) => {
          // A video that does not play stays marked as chosen, because it is what the storyteller wants to hear.
          const on = (video ?? chosen(half)) === id;
          return (
            <li key={id ?? 'none'}>
              <button type="button" aria-pressed={on} onClick={() => choose(id)}>
                <span>
                  <span className="caps">{nameOf(id)}</span>
                  {hint && <small>{hint}</small>}
                </span>
                {on && <Icon name={id === null || (half === 'day' && muteDay) ? 'mute' : 'volume'} />}
              </button>
              {link && <IconButton icon="close" label={`Take ${nameOf(id)} off the list`} onClick={() => removeLink(id!)} />}
            </li>
          );
        })}
      </ul>
      <LinkField onAdd={choose} />
      <p className="fine dim">The screen changes over by itself at nightfall and in the morning. Day also covers the time before the first night and after the game.</p>
      <p className="fine dim">To play your own songs, open the menu on the screen itself and add files there. They will be listed here.</p>
      <Switch checked={voice} onChange={(on) => setControls({ voice: on })} note="Reads out nightfall, morning, deaths and executions.">
        Spoken announcements
      </Switch>
    </section>
  );
}

type Trouble = 'nolink' | NonNullable<Answer['problem']>;

const TROUBLE: Record<Trouble, string> = {
  nolink: 'That is no link to a video or playlist on YouTube.',
  missing: 'YouTube does not have this one. Tap the plus to add it anyway.',
  closed: 'This one is private, or its owner only lets it play on YouTube itself. Tap the plus to add it anyway.',
};

/** Pasting is enough. The button is for everybody who types. */
function LinkField({ onAdd }: { onAdd: (id: string) => void }) {
  const [text, setText] = useState('');
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [asking, setAsking] = useState(false);
  const add = async (from: string, anyway: boolean) => {
    const id = readLink(from);
    if (!id) return setTrouble('nolink');
    setText(from.trim());
    setTrouble(null);
    setAsking(true);
    const { name, problem } = await askYouTube(id);
    setAsking(false);
    if (problem && !anyway) return setTrouble(problem);
    addLink(id, name);
    onAdd(id);
    setText('');
  };
  return (
    <>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void add(text, trouble === 'missing' || trouble === 'closed');
        }}
      >
        <input
          className="field"
          inputMode="url"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Link to a video or playlist on YouTube"
          placeholder="Paste a YouTube link"
          value={text}
          readOnly={asking}
          onChange={(e) => {
            setText(e.target.value);
            setTrouble(null);
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (asking || !readLink(pasted)) return;
            e.preventDefault();
            void add(pasted, false);
          }}
        />
        <button type="submit" className="icon-button" aria-label="Add this link" disabled={asking || !text.trim()}>
          <Icon name="plus" />
        </button>
      </form>
      {trouble ? (
        <p className="issues" role="alert">
          {TROUBLE[trouble]}
        </p>
      ) : (
        <p className="fine dim">The video plays on the public screen, small and in a corner. YouTube does not allow hiding it, so pick a dark one for the night.</p>
      )}
    </>
  );
}
