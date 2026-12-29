import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchScript } from '../../app/scripts';
import { addPreset, allPresets, changePreset, choosePreset, removePreset, renamePreset, useGame, usePracticing, usePreset, useSettings } from '../../app/store';
import { NAME_LENGTH, fileName, isOfficial, lacks, missingNote, nameInFile, ownRules, readScript, writeScript, type Preset } from '../../game/presets';
import { EDITIONS, ROLES, TEAMS, editionOf, roleName, teamOf, teamTitle } from '../../game/roles';
import { isSiteLink, readScriptLink } from '../../game/scriptLink';
import type { RoleId } from '../../game/types';
import { Cta, HoldButton, IconButton, Pill, Sheet } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';

/** A preset can only be swapped before the game. After that, somebody has one of its characters. */
const useMaySwap = (): boolean => {
  const setup = useGame((g) => g.stage === 'setup');
  return !usePracticing() && setup;
};

const many = (count: number): string => (count === 1 ? '1 character' : `${count} characters`);
const madeFor = ({ players }: Preset): string => (players ? ` for ${players.join(' or ')} players` : '');

/** Which characters there are to choose from, on top of every page that is about them. */
export function PresetBar() {
  const preset = usePreset();
  const [open, setOpen] = useState<'list' | 'edit' | null>(null);
  return (
    <div className="preset">
      <button type="button" className="preset__now" onClick={() => setOpen('list')}>
        <Icon name="list" />
        <span>
          <span className="caps">{preset.name}</span>
          <small>
            Preset with {many(preset.roles.length)}
            {madeFor(preset)}
          </small>
        </span>
        <span className="micro preset__change">
          Change <Icon name="chevron" line={9} />
        </span>
      </button>
      <Pill icon="pencil" onClick={() => setOpen('edit')}>
        Add or remove characters
      </Pill>
      {open === 'list' && <PresetSheet onClose={() => setOpen(null)} onEdit={() => setOpen('edit')} />}
      {open === 'edit' && <PresetEditor onClose={() => setOpen(null)} />}
    </div>
  );
}

// Choosing one ------------------------------------------------------------------------------------

function PresetSheet({ onClose, onEdit }: { onClose: () => void; onEdit: () => void }) {
  const now = usePreset();
  const own = useSettings((s) => s.presets);
  const maySwap = useMaySwap();
  const [view, setView] = useState<{ kind: 'export'; preset: Preset } | { kind: 'import' } | null>(null);

  if (view?.kind === 'export') return <ExportSheet preset={view.preset} onClose={() => setView(null)} />;
  if (view?.kind === 'import') return <ImportSheet onClose={() => setView(null)} onDone={maySwap ? onClose : () => setView(null)} />;

  const row = (preset: Preset) => {
    const { id, name, roles, author } = preset;
    const isNow = id === now.id;
    return (
      <li key={id} data-now={isNow ? '' : undefined}>
        <button
          type="button"
          className="presets__pick"
          aria-pressed={isNow}
          disabled={!maySwap && !isNow}
          onClick={() => {
            choosePreset(id);
            onClose();
          }}
        >
          <i aria-hidden="true">{isNow && <Icon name="check" line={11} />}</i>
          <span>
            <span className="caps">{name}</span>
            <small>
              {many(roles.length)}
              {madeFor(preset)}
              {author && ` · by ${author}`}
            </small>
          </span>
        </button>
        {!isOfficial(id) && (maySwap || isNow) && (
          <IconButton
            icon="pencil"
            caption="Edit"
            label={`Edit ${name}`}
            onClick={() => {
              choosePreset(id);
              onEdit();
            }}
          />
        )}
        <IconButton icon="share" caption="Export" label={`Export ${name}`} onClick={() => setView({ kind: 'export', preset })} />
      </li>
    );
  };

  return (
    <Sheet title="Presets" onClose={onClose}>
      <div className="stack">
        <p className="dim">A preset is the set of characters you play with. Everything here and in the players’ guide is about these, and nothing else.</p>
        {!maySwap && <p className="issues">You are in the middle of a game. You can choose another preset once it is over.</p>}
        <ul className="presets">{allPresets({ presets: [] }).map(row)}</ul>
        <section className="presets__own">
          <h3 className="micro dim">Your own, saved on this device</h3>
          {own.length > 0 ? <ul className="presets">{own.map(row)}</ul> : <p className="fine dim">None yet. Make one, import one, or change one of those above, which makes a copy.</p>}
        </section>
        <div className="actions">
          <Pill
            icon="plus"
            disabled={!maySwap}
            onClick={() => {
              addPreset({ name: 'My characters', roles: [...now.roles] });
              onEdit();
            }}
          >
            New preset
          </Pill>
          <Pill icon="import" onClick={() => setView({ kind: 'import' })}>
            Import
          </Pill>
        </div>
        <p className="fine dim">You can import scripts from botcscripts.com, and upload what you export here to that site.</p>
      </div>
    </Sheet>
  );
}

// Adding and removing characters --------------------------------------------------------------------

function PresetEditor({ onClose }: { onClose: () => void }) {
  const preset = usePreset();
  const official = isOfficial(preset.id);
  const { roles } = preset;
  const problem = lacks(roles);
  const has = (id: RoleId) => roles.includes(id);

  return createPortal(
    <div className="overlay editor" role="dialog" aria-modal="true" aria-label="Characters in this preset">
      <header className="editor__top">
        {official ? <h2 className="display">{preset.name}</h2> : <PresetName key={preset.id} preset={preset} />}
        <p className="micro dim" role="status">
          {many(roles.length)}
          {official && ' · Your first change makes a copy of your own'}
        </p>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      <div className="editor__list">
        <ul className="editor__sets">
          {EDITIONS.map(({ id, name, roles: all }) => {
            const count = all.filter(has).length;
            return (
              <li key={id}>
                <span>
                  <span className="caps">{name}</span>
                  <small>
                    {count} of {all.length}
                  </small>
                </span>
                <button type="button" className="micro" disabled={count === all.length} onClick={() => changePreset(all, true)}>
                  All
                </button>
                <button type="button" className="micro" disabled={count === 0} onClick={() => changePreset(all, false)}>
                  None
                </button>
              </li>
            );
          })}
        </ul>
        {TEAMS.map((team) => {
          const all = ROLES.filter((r) => r.team === team);
          const count = all.filter((r) => has(r.id)).length;
          return (
            <section key={team} className="roster roster--edit" data-team={team}>
              <header>
                <h3 className="caps tint">{teamTitle(team, all.length)}</h3>
                <p className="micro">
                  {count} <span className="dim">of {all.length}</span>
                </p>
              </header>
              <ul>
                {all.map(({ id, name }) => (
                  <li key={id} data-in={has(id) ? '' : undefined}>
                    <button type="button" className="roster__pick" aria-pressed={has(id)} onClick={() => changePreset([id], !has(id))}>
                      <RoleIcon role={id} line={4} />
                      <span className="caps">{name}</span>
                      {has(id) && <Icon name="check" className="roster__check" />}
                      <small className="micro">{editionOf(id).name}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {preset.others && preset.others.length > 0 && <p className="fine dim">{missingNote(preset.others)}</p>}
        <OwnRules preset={preset} />
        {!official && (
          <HoldButton
            className="editor__delete"
            onDone={() => {
              removePreset(preset.id);
              onClose();
            }}
          >
            Hold to delete this preset
          </HoldButton>
        )}
      </div>
      <footer>
        {problem && <p className="issues">{problem}</p>}
        <Cta icon="check" onClick={onClose}>
          Done
        </Cta>
      </footer>
    </div>,
    document.body,
  );
}

/** Saved as soon as the field is left. An empty one keeps the old name. */
function PresetName({ preset }: { preset: Preset }) {
  const [name, setName] = useState(preset.name);
  const save = () => {
    if (name.trim() && name.trim() !== preset.name) renamePreset(preset.id, name);
    else setName(preset.name);
  };
  return (
    <form
      className="editor__name"
      onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <input className="field display" aria-label="Name of this preset" value={name} maxLength={NAME_LENGTH} enterKeyHint="done" autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={save} />
      <Icon name="pencil" />
    </form>
  );
}

// Files ---------------------------------------------------------------------------------------------

function ExportSheet({ preset, onClose }: { preset: Preset; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = writeScript(preset);
  const file = () => new File([text], fileName(preset.name), { type: 'application/json' });
  const shares = 'canShare' in navigator && navigator.canShare({ files: [file()] });

  const save = () => {
    const url = URL.createObjectURL(file());
    const link = Object.assign(document.createElement('a'), { href: url, download: fileName(preset.name) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Sheet title={<>Export <em>{preset.name}</em></>} onClose={onClose}>
      <div className="stack">
        <p>
          {many(preset.roles.length + (preset.others?.length ?? 0))} in the format of the official script tool. botcscripts.com takes this file when you upload a script there, and other apps for the game can read it, too.
        </p>
        <Cta icon="import" onClick={save}>
          Save <em>the file</em>
        </Cta>
        <div className="actions">
          {shares && (
            <Pill icon="share" onClick={() => void navigator.share({ files: [file()], title: preset.name }).catch(() => undefined)}>
              Share the file
            </Pill>
          )}
          <Pill icon={copied ? 'check' : 'copy'} onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy its text'}
          </Pill>
        </div>
        <p className="fine dim">That site asks for a name when you upload it. It has to be exactly the one in the file: {preset.name}</p>
      </div>
    </Sheet>
  );
}

/** Whether it is a script rather than a link to one. It may well have links in it, but it never begins with one. */
const isText = (pasted: string): boolean => /^\s*[[{]/.test(pasted);

function ImportSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const maySwap = useMaySwap();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [done, setDone] = useState<Preset | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // Whoever closes this while the site is still busy has changed their mind.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const take = (content: string, name = '') => {
    const read = readScript(content, name);
    if (!read.preset) return setProblem(read.problem);
    setProblem(null);
    setDone(addPreset(read.preset, maySwap));
  };

  /** A link, or the script itself. */
  const takeText = async () => {
    const pasted = text.trim();
    if (isText(pasted)) return take(pasted);
    const link = readScriptLink(pasted);
    if (!link) {
      if (isSiteLink(pasted)) return setProblem('This link does not lead to a script. Open the script on botcscripts.com, and copy the link of its page.');
      if (/^https?:/i.test(pasted)) return setProblem('Only links to botcscripts.com work here. From another site, download the script and choose the file.');
      return take(pasted);
    }
    setProblem(null);
    setFetching(true);
    const found = await fetchScript(link);
    if (!open.current) return;
    setFetching(false);
    if ('problem' in found) setProblem(found.problem);
    else take(found.text);
  };

  if (done)
    return (
      <Sheet title="Imported" onClose={onDone}>
        <div className="stack">
          <p>
            <b>{done.name}</b>
            {done.author && ` by ${done.author}`} is on this device now, with {many(done.roles.length)}. {maySwap ? 'You are playing with it from now on.' : 'You can choose it once this game is over.'}
          </p>
          <p className="fine dim">{TEAMS.map((team) => done.roles.filter((id) => teamOf(id) === team).map(roleName).join(', ')).filter(Boolean).join(' / ')}</p>
          {done.others && <p className="issues">{missingNote(done.others)}</p>}
          {lacks(done.roles) && <p className="issues">{lacks(done.roles)}</p>}
          <OwnRules preset={done} />
          <Cta icon="check" onClick={onDone}>
            Done
          </Cta>
        </div>
      </Sheet>
    );

  return (
    <Sheet title="Import a preset" onClose={onClose}>
      <div className="stack">
        <label htmlFor="script-text">
          Open a script on <b>botcscripts.com</b>, copy the link of its page, and paste it here.
        </label>
        <textarea
          id="script-text"
          className="field presets__text"
          rows={3}
          placeholder="Link or text of a script"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // A link has no second line.
            if (e.key !== 'Enter' || !text.trim() || isText(text)) return;
            e.preventDefault();
            void takeText();
          }}
        />
        <Cta icon="import" disabled={!text.trim() || fetching} onClick={() => void takeText()}>
          {fetching ? (
            'One moment'
          ) : (
            <>
              Import <em>it</em>
            </>
          )}
        </Cta>
        {problem && (
          <p className="issues" role="alert">
            {problem}
          </p>
        )}
        <p className="dim">Or use a file: the JSON that you can download there, or one from the official script tool.</p>
        <input
          ref={file}
          type="file"
          accept=".json,.txt,application/json,text/plain"
          hidden
          aria-label="Script file"
          onChange={(e) => {
            const [chosen] = e.target.files ?? [];
            // The same file can be chosen again after something went wrong with it.
            e.target.value = '';
            if (chosen) void chosen.text().then((content) => take(content, nameInFile(chosen.name)), () => setProblem('This file could not be read.'));
          }}
        />
        <div className="actions">
          <Pill icon="import" onClick={() => file.current?.click()}>
            Choose a file
          </Pill>
        </div>
      </div>
    </Sheet>
  );
}

/** What only the storyteller can do about an imported script. */
function OwnRules({ preset }: { preset: Preset }) {
  const rules = ownRules(preset);
  return (
    rules.length > 0 && (
      <ul className="presets__rules">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    )
  );
}
