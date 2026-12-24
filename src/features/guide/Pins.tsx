import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { roleOf } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { RoleLine, paper } from './RoleRow';

/**
 * Characters a player wants to keep in sight. They stay on top of the screen wherever the page is scrolled to, and there
 * is no limit: they may cover all of it. More than one can be folded away for a moment to get at the list behind them.
 */
export function Pins({ ids, onUnpin, onClear, onShow }: { ids: RoleId[]; onUnpin: (id: RoleId) => void; onClear: () => void; onShow: (id: RoleId) => void }) {
  const area = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const height = useRef<number | null>(null);
  const count = useRef(ids.length);
  const [folded, setFolded] = useState(false);
  const many = ids.length > 1;
  const shut = folded && many;

  // The page underneath stays where it is, so whatever was just tapped is still under the finger.
  useLayoutEffect(() => {
    const now = area.current?.offsetHeight ?? 0;
    const before = height.current;
    height.current = now;
    document.documentElement.style.setProperty('--pins', `${now}px`);
    if (before !== null && now !== before) scrollBy(0, now - before);
    // With more of them than fit, the newest is the one to see.
    if (ids.length > count.current) list.current?.scrollTo({ top: list.current.scrollHeight });
    count.current = ids.length;
  }, [ids.length, shut]);

  // The phone was turned, or the font arrived.
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      height.current = area.current?.offsetHeight ?? 0;
      document.documentElement.style.setProperty('--pins', `${height.current}px`);
    });
    if (area.current) watch.observe(area.current);
    return () => watch.disconnect();
  }, [ids.length === 0]);
  useEffect(() => () => void document.documentElement.style.removeProperty('--pins'), []);

  if (ids.length === 0) return null;
  return (
    <section className="pins" aria-label="Pinned characters" ref={area}>
      {many && (
        <header className="pins__bar micro">
          <button type="button" aria-expanded={!shut} onClick={() => setFolded(!shut)}>
            <Icon name="chevron" line={9} />
            <span>{ids.length} pinned</span>
            {shut && (
              <span className="pins__faces">
                {ids.map((id) => (
                  <RoleIcon key={id} role={id} line={5.4} tint />
                ))}
              </span>
            )}
          </button>
          {!shut && (
            <button type="button" onClick={onClear}>
              Unpin all
            </button>
          )}
        </header>
      )}
      {!shut && (
        <ul ref={list}>
          {ids.map((id) => {
            const role = roleOf(id);
            return (
              <li key={id} className="role" {...paper(role)}>
                <RoleLine role={role} pinned onPin={() => onUnpin(id)} onTap={() => onShow(id)} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
