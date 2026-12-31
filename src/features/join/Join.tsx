import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useThemeColor } from '../../app/hooks';
import type { PlayerView } from '../../game/claims';
import { decodeGuide, type GuideConfig } from '../../game/guideLink';
import { PlayerLink, type JoinSnapshot } from '../../net/playerLink';
import { Cta, Pill } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { fitName } from '../../ui/PlayerCard';
import { Lava } from '../../ui/Lava';
import { Cut } from '../../ui/Type';
import { Guide } from '../guide/Guide';
import { CharacterScreen } from './CharacterScreen';

/** A character comes with a guide. Without one, there is nothing to say about anybody else, and no advice. */
const NO_GUIDE: GuideConfig = { roles: [], tips: false, notes: false };

/** What a player sees after scanning the storyteller's code: their name, then their character, then the guide. */
export function Join({ code }: { code: string }) {
  const [snapshot, setSnapshot] = useState<JoinSnapshot | null>(null);
  const link = useRef<PlayerLink | null>(null);
  useThemeColor('#000000');

  useEffect(() => {
    const line = new PlayerLink(code, setSnapshot);
    link.current = line;
    line.start();
    return () => {
      line.stop();
      link.current = null;
    };
  }, [code]);

  // The character has the screen to itself. The phone's own back button has to close it too.
  const showing = snapshot?.role != null;
  useEffect(() => {
    if (!showing) return;
    history.pushState({ character: true }, '');
    const cover = () => link.current?.cover();
    addEventListener('popstate', cover);
    return () => {
      removeEventListener('popstate', cover);
      if ((history.state as { character?: boolean } | null)?.character) history.back();
    };
  }, [showing]);

  if (!snapshot) return null;
  return (
    <>
      <Page snapshot={snapshot} link={link.current} />
      {snapshot.role && <CharacterScreen role={snapshot.role} first={snapshot.first} guide={decodeGuide(snapshot.view?.guide ?? '') ?? NO_GUIDE} onDone={() => link.current?.cover()} />}
    </>
  );
}

function Page({ snapshot, link }: { snapshot: JoinSnapshot; link: PlayerLink | null }) {
  const { status, view, asking, problem } = snapshot;
  const online = status === 'joined';

  if (status === 'broken')
    return <Notice lines={['Wrong', 'link']}>This is not a code from the storyteller. Scan theirs again.</Notice>;
  if (status === 'unsupported')
    return <Notice lines={['Another', 'browser']}>This browser cannot connect to other phones. Open the link in Safari or Chrome.</Notice>;
  if (status === 'outdated')
    return (
      <Notice lines={['Start', 'afresh']} action={<Cta icon="turn" onClick={() => location.reload()}>Reload</Cta>}>
        Your page and the storyteller’s are different versions. Reload this one. If that does not help, ask the storyteller to reload theirs.
      </Notice>
    );
  if (!view)
    return status === 'lost' ? (
      <Notice lines={['No', 'answer']} action={<Cta icon="turn" onClick={() => link?.retry()}>Try again</Cta>}>
        The storyteller’s phone is not answering. Ask them to keep the app open on it. Being on the same Wi-Fi often helps.
      </Notice>
    ) : (
      <Notice lines={['One', 'moment']}>Looking for the storyteller’s phone.</Notice>
    );

  const { you } = view;
  if (you && !you.waiting && view.dealt)
    return (
      <Guide
        code={view.guide}
        you={{
          name: you.name,
          // Offered while the line is down as well, because the question waits until it is back.
          canLook: view.again,
          asking,
          problem: problem === 'unreachable' ? 'The storyteller’s phone is not answering.' : null,
          onLook: () => link?.look(),
          players: view.players,
        }}
      />
    );
  if (!view.dealt)
    return (
      <Notice lines={['Not', 'yet']} online={online}>
        {you ? `${you.name}, your ${you.kept ? 'next ' : ''}character is on its way.` : 'The storyteller is still getting ready.'} This page changes by itself.
      </Notice>
    );
  if (you) return <Confirm you={you} asking={asking} unreachable={problem === 'unreachable'} online={online} onShow={() => link?.look()} onNot={() => link?.drop()} />;
  return <Names names={view.names} taken={problem === 'taken'} online={online} onPick={(id) => link?.pick(id)} />;
}

function Frame({ children, online = true }: { children: ReactNode; online?: boolean }) {
  return (
    <main className="join-page grain">
      <p className="micro join-page__brand">
        <Icon name="bell" /> Sentry Bell
        {!online && (
          <span className="join-page__line" role="status">
            Reconnecting
          </span>
        )}
      </p>
      {children}
    </main>
  );
}

const Title = ({ lines }: { lines: [string, string] }) => (
  <h1 className="display join-page__title">
    <span>{lines[0]}</span>{' '}
    <span>
      <Cut text={lines[1]} cuts={[{ at: 46, lean: 2.2, slip: 0.05 }]} />
    </span>
  </h1>
);

function Notice({ lines, children, action, online }: { lines: [string, string]; children: ReactNode; action?: ReactNode; online?: boolean }) {
  return (
    <Frame {...(online === undefined ? {} : { online })}>
      <Lava className="join-page__lava" />
      <Title lines={lines} />
      <p role="status">{children}</p>
      {action && <div className="join-page__foot">{action}</div>}
    </Frame>
  );
}

function Names({ names, taken, online, onPick }: { names: PlayerView['names']; taken: boolean; online: boolean; onPick: (id: string) => void }) {
  const left = names.some((n) => n.free);
  return (
    <Frame online={online}>
      <Title lines={['Who', 'are you']} />
      <p>{left ? 'Tap your name. From then on nobody else can take it.' : 'Every name is taken.'}</p>
      {taken && (
        <p className="issues" role="alert">
          That name is taken. If it is yours, tell the storyteller.
        </p>
      )}
      <ul className="join-page__names">
        {names.map(({ id, name, free }) => (
          <li key={id}>
            {/* A taken name can still be tapped. The storyteller's phone turns it down, and the player is told why nothing happens. */}
            <button
              type="button"
              className="caps"
              style={fitName(name)}
              disabled={!online}
              aria-disabled={!free}
              data-taken={free ? undefined : ''}
              aria-label={free ? name : `${name}, taken`}
              onClick={() => onPick(id)}
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
      <p className="fine dim">Is your name missing, or taken by someone else? Tell the storyteller.</p>
    </Frame>
  );
}

/** As large as the longest word of it fits on one line. Letters are too different to go by how many there are. */
function OwnName({ name }: { name: string }) {
  const line = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const element = line.current!;
    const fit = () => {
      if (!element.isConnected) return;
      element.style.cssText = '--fit: 1; overflow-wrap: normal';
      const { scrollWidth, clientWidth } = element;
      element.style.cssText = `--fit: ${scrollWidth > clientWidth ? (0.99 * clientWidth) / scrollWidth : 1}`;
    };
    fit();
    // The letters themselves may still be on their way.
    void document.fonts.ready.then(fit);
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [name]);
  return (
    <h1 ref={line} className="display join-page__you">
      {name}
    </h1>
  );
}

function Confirm(props: { you: NonNullable<PlayerView['you']>; asking: boolean; unreachable: boolean; online: boolean; onShow: () => void; onNot: () => void }) {
  const { you } = props;
  useEffect(() => {
    // The list of names may have been scrolled.
    scrollTo(0, 0);
  }, []);
  return (
    <Frame online={props.online}>
      <Lava className="join-page__lava" />
      <p className="caps join-page__lead">
        {you.kept ? (
          <>
            A new character <em>for</em>
          </>
        ) : (
          <>
            So <em>you are</em>
          </>
        )}
      </p>
      <OwnName name={you.name} />
      <p>
        Hold your phone close, so that nobody else can see it. Your character is written small on purpose, and you can tap its description to read more. <b>Close it once you have seen it</b> to go on to the guide.
      </p>
      {props.unreachable && (
        <p className="issues" role="alert">
          The storyteller’s phone is not answering. Try again in a moment.
        </p>
      )}
      <div className="join-page__foot">
        <Cta icon="eye" disabled={props.asking} onClick={props.onShow}>
          {props.asking ? (
            <>One moment</>
          ) : (
            <>
              Show <em>my character</em>
            </>
          )}
        </Cta>
        {!you.kept && (
          <Pill icon="arrow-left" onClick={props.onNot}>
            That is not me
          </Pill>
        )}
      </div>
    </Frame>
  );
}
