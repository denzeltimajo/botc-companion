import { useState } from 'react';
import { createPortal } from 'react-dom';
import { setControls, setSettings, toggleRole, useSettings } from '../../app/store';
import { guideUrl } from '../../game/guideLink';
import { ROLES, TEAMS, TEAM_LABEL } from '../../game/roles';
import { ROLE_IDS } from '../../game/types';
import { Cta, IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { QrCode } from '../../ui/QrCode';
import { PageTitle } from './PageTitle';
import { linkStore } from './session';
import { openTutorials } from './Tutorials';

/**
 * The code players scan. This page never mentions who or what is in play, because the storyteller holds it out
 * for the whole table to see.
 */
export function GuidePage() {
  const enabled = useSettings((s) => s.enabled);
  const tips = useSettings((s) => s.tips);
  const lookAgain = useSettings((s) => s.lookAgain);
  const scene = useSettings((s) => s.controls.scene);
  const linked = linkStore.use((l) => l.status === 'linked');
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = guideUrl({ roles: enabled, tips }, location);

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
      <PageTitle lines={['Players’', 'guide']} note={`${enabled.length} of ${ROLE_IDS.length} listed`} />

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
      </div>
      <Switch checked={lookAgain} onChange={(on) => setSettings({ lookAgain: on })} note="For players who joined with their own phone. Adds a button to their guide.">
        See their own character again
      </Switch>

      {TEAMS.map((team) => {
        const roles = ROLES.filter((r) => r.team === team);
        const on = roles.filter((r) => enabled.includes(r.id)).length;
        return (
          <section key={team} className="switches">
            <h2 className="micro">
              <span>{TEAM_LABEL[team].many}</span>
              <span className="dim">
                {on} / {roles.length}
              </span>
            </h2>
            {roles.map((role) => (
              <Switch key={role.id} checked={enabled.includes(role.id)} disabled={role.id === 'imp'} onChange={() => toggleRole(role.id)}>
                <span className="switches__role">
                  <RoleIcon role={role.id} line={4.2} tint />
                  <span className="caps">{role.name}</span>
                </span>
              </Switch>
            ))}
          </section>
        );
      })}
      <p className="fine dim">Switched-off characters disappear from the guide and are never drawn for a new game.</p>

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
