import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useHeld, useHoldToConfirm } from '../app/hooks';
import { Icon, type IconName } from './Icon';

/** The one main action of a view. */
export function Cta(props: { children: ReactNode; onClick: () => void; disabled?: boolean; icon?: IconName; quiet?: boolean; className?: string }) {
  return (
    <button
      type="button"
      className={`cta caps ${props.quiet ? 'cta--quiet' : ''} ${props.className ?? ''}`}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      <span>{props.children}</span>
      <Icon name={props.icon ?? 'arrow'} />
    </button>
  );
}

/** Secondary action: small capitals in a drawn oval. */
export function Pill(props: {
  children: ReactNode;
  onClick?: () => void;
  icon?: IconName;
  disabled?: boolean;
  active?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`pill micro ${props.className ?? ''}`}
      onClick={props.onClick}
      disabled={props.disabled}
      aria-pressed={props.active}
      aria-label={props.label}
    >
      {props.icon && <Icon name={props.icon} />}
      {props.children && <span>{props.children}</span>}
    </button>
  );
}

/** `label` is what it does in full. `caption` is a word below the drawing, for everybody who does not know it by heart yet. */
export function IconButton(props: { icon: IconName; label: string; caption?: string; onClick?: () => void; disabled?: boolean; active?: boolean; className?: string }) {
  return (
    <button
      type="button"
      className={`icon-button ${props.caption ? 'icon-button--named' : ''} ${props.className ?? ''}`}
      onClick={props.onClick}
      disabled={props.disabled}
      aria-label={props.label}
      aria-pressed={props.active}
      title={props.label}
    >
      <Icon name={props.icon} />
      {props.caption && <span>{props.caption}</span>}
    </button>
  );
}

export function Switch(props: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; note?: ReactNode; disabled?: boolean }) {
  return (
    <label className="switch">
      <span className="switch__text">
        <span>{props.children}</span>
        {props.note && <small>{props.note}</small>}
      </span>
      <input type="checkbox" role="switch" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

export function Segments<T extends string | number>(props: {
  label: string;
  value: T | null;
  options: ReadonlyArray<{ value: T; label: ReactNode; name?: string }>;
  onChange: (value: T) => void;
  big?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={`segments ${props.big ? 'segments--big' : ''}`}>
      <legend className="sr-only">{props.label}</legend>
      {props.options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            checked={option.value === props.value}
            onChange={() => props.onChange(option.value)}
            aria-label={option.name}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Text nobody else should read. Blank until held, blank again the moment the finger lifts.
 * It is always there, even with nothing to say, so its presence never gives anything away. `idle` says what is in it.
 */
export function Whisper({ children, idle, onRead }: { children: ReactNode; idle: string; onRead?: () => void }) {
  const { held, props } = useHeld();
  const read = useRef(onRead);
  read.current = onRead;
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => read.current?.(), 200);
    return () => clearTimeout(timer);
  }, [held]);
  return (
    <button type="button" className="whisper" data-open={held ? '' : undefined} aria-label={held ? undefined : idle} {...props}>
      {held ? (
        <span className="whisper__text">{children}</span>
      ) : (
        <span className="whisper__idle micro">
          <Icon name="eye-closed" />
          {idle}
        </span>
      )}
    </button>
  );
}

export function HoldButton(props: { children: ReactNode; onDone: () => void; ms?: number; className?: string }) {
  const ms = props.ms ?? 700;
  const { held, props: hold } = useHoldToConfirm(props.onDone, ms);
  return (
    <button
      type="button"
      className={`hold micro ${props.className ?? ''}`}
      data-held={held ? '' : undefined}
      style={{ '--hold': `${ms}ms` } as React.CSSProperties}
      {...hold}
    >
      <span>{props.children}</span>
    </button>
  );
}

/** Panel that slides up from the bottom, within reach of a thumb. */
export function Sheet(props: { title: ReactNode; onClose: () => void; children: ReactNode; theme?: 'night' | 'day' }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(props.onClose);
  close.current = props.onClose;
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      data-theme={props.theme ?? 'night'}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close.current();
      }}
    >
      <div className="sheet__body">
        <header className="sheet__head">
          <h2 className="caps">{props.title}</h2>
          <IconButton icon="close" label="Close" onClick={() => close.current()} />
        </header>
        {props.children}
      </div>
    </dialog>
  );
}
