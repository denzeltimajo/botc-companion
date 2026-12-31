import { useState } from 'react';
import { createPortal } from 'react-dom';
import { guideConfig, listRoles, setControls, setSettings, usePreset, useSettings } from '../../app/store';
import { guideUrl } from '../../game/guideLink';
import { TEAMS, isDemon, roleName, teamOf, teamTitle } from '../../game/roles';
import { Cta, IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { QrCode } from '../../ui/QrCode';
import { PageTitle } from './PageTitle';
import { PresetBar } from './Presets';
import { linkStore } from './session';
import { openTutorials } from './Tutorials';

/**
 * The code players scan. This page never mentions who or what is in play, because the storyteller holds it out
 * for the whole table to see.
 */
export function GuidePage() {
  const enabled = useSettings((s) => s.enabled);
  const tips = useSettings((s) => s.tips);
  const notes = useSettings((s) => s.notes);
  const lookAgain = useSettings((s) => s.lookAgain);
  const scene = useSettings((s) => s.controls.scene);
  const linked = linkStore.use((l) => l.status === 'linked');
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);
  const { roles: list } = usePreset();
  const url = guideUrl(guideConfig(), location);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page grain">
      <PageTitle lines={['Players’', 'guide']} note={`${enabled.length} of ${list.length} listed`} />

      <button type="button" className="qr-card" data-theme="day" onClick={() => setFull(true)}>
        <QrCode value={url} label="QR code for the players’ character guide" />
        <span>
          <span className="caps">
            Players’ <em>guide</em>
          </span>
          <small>{tips ? 'With tips and tricks' : 'Without tips'}</small>
          <span className="micro link">
            Full screen <Icon name="expand" />
          </span>
        </span>
      </button>
      <p className="fine dim">
        This code lists every character and never says who has which. To see their own, players scan the code in the Grimoire. After a change below, have them scan this one
        again.
      </p>
      <div className="actions">
        <Pill icon={copied ? 'check' : 'copy'} onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </Pill>
        {'share' in navigator && (
          <Pill icon="share" onClick={() => void navigator.share({ title: 'Character guide', url }).catch(() => undefined)}>
            Share
          </Pill>
        )}
        {linked && (
          <Pill icon="screen" active={scene === 'guide'} onClick={() => setControls({ scene: scene === 'guide' ? 'auto' : 'guide' })}>
            {scene === 'guide' ? 'On the screen' : 'Put on the screen'}
          </Pill>
        )}
      </div>

      <button type="button" className="deck deck--open" onClick={openTutorials}>
        <Icon name="slides" line={3.6} />
        <span>
          <span className="caps">Tutorials</span>
          <small>Slides for new players, a practice night for every character you wake{linked ? ', on the public screen' : ''}, and one for you as the storyteller</small>
        </span>
        <Icon name="arrow" />
      </button>

      <div className="rule">
        <Switch checked={tips} onChange={(on) => setSettings({ tips: on })} note="Advice for playing, claiming and facing each character, with an example.">
          Tips and tricks
        </Switch>
        <Switch checked={notes} onChange={(on) => setSettings({ notes: on })} note="Players can type and draw notes during the game. It suggests the names of characters and players.">
          Notepad
        </Switch>
      </div>
      <Switch checked={lookAgain} onChange={(on) => setSettings({ lookAgain: on })} note="For players who joined with their own phone. Adds a button to their guide.">
        See their own character again
      </Switch>

      <h2 className="micro dim guide-list">Characters in the guide</h2>
      <PresetBar />
      {TEAMS.map((team) => {
        const roles = list.filter((id) => teamOf(id) === team);
        if (roles.length === 0) return null;
        const on = roles.filter((id) => enabled.includes(id)).length;
        return (
          <section key={team} className="switches">
            <h2 className="micro">
              <span>{teamTitle(team, roles.length)}</span>
              <span className="dim">
                {on} / {roles.length}
              </span>
            </h2>
            {roles.map((id) => (
              // One Demon has to stay, or there would be no game.
              <Switch key={id} checked={enabled.includes(id)} disabled={isDemon(id) && on === 1 && enabled.includes(id)} onChange={(shown) => listRoles([id], shown)}>
                <span className="switches__role">
                  <RoleIcon role={id} line={4.2} tint />
                  <span className="caps">{roleName(id)}</span>
                </span>
              </Switch>
            ))}
          </section>
        );
      })}
      <p className="fine dim">Players do not see a character that is switched off here, and it is never drawn for a new game. It stays in your preset.</p>

      {full &&
        createPortal(
          <div className="overlay qr-full" data-theme="day" role="dialog" aria-modal="true" aria-label="Players’ guide">
            <IconButton icon="close" label="Close" onClick={() => setFull(false)} />
            <p className="display">
              Who <br />
              could be <br />
              here?
            </p>
            <QrCode value={url} label="QR code for the players’ character guide" />
            <p className="caps">
              Scan for <em>every character</em>
              {tips && (
                <>
                  {' '}
                  and <em>how to play them</em>
                </>
              )}
            </p>
            <Cta quiet icon="close" onClick={() => setFull(false)}>
              Done
            </Cta>
          </div>,
          document.body,
        )}
    </div>
  );
}
