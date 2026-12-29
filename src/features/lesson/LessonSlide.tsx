import type { CSSProperties, ReactNode } from 'react';
import type { Pick, Slide, TableView } from '../../game/lessons';
import { TEAM_LABEL, isEvilTeam, teamOf } from '../../game/roles';
import { isTableSize } from '../../game/setup';
import { TB_IDS, type RoleId, type Team } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Lava } from '../../ui/Lava';
import { LessonTable } from './LessonTable';
import { Picture } from './pictures';

interface Props {
  slide: Slide;
  /** Changes with every slide. */
  id: string;
  /** The characters people are going to play with. Slides about characters show some of them, and no others. */
  roles?: readonly RoleId[] | undefined;
  /** How many people are at the table right now. */
  players: number;
  /** On the phone, the people who can be chosen are buttons. */
  onPick?: (id: string) => void;
}

/** One slide, filling whatever it is put in: a television, a phone, or the small preview on the storyteller's remote. */
export function LessonSlide({ slide, id, roles, players, onPick }: Props) {
  const { title, team, scene } = slide;
  if (scene.kind === 'role') return <Meet {...scene} name={title} key={id} />;
  if (scene.kind === 'wake') return null;
  const sky = scene.kind === 'table' ? scene.view.sky : scene.sky;
  // The only slide that is about the people who are really there.
  const line = scene.kind === 'picture' && scene.picture === 'numbers' && isTableSize(players) ? `There are ${players} of you` : slide.line;
  return (
    <Stage title={title} line={line ? { text: line, team } : undefined} sky={sky} lava={scene.kind === 'picture' && scene.picture === 'similar'}>
      {scene.kind === 'table' ? <LessonTable view={scene.view} {...tap(slide.pick, onPick, scene.view)} /> : <Picture id={scene.picture} roles={roles?.length ? roles : TB_IDS} players={players} key={id} />}
    </Stage>
  );
}

const tap = (pick: Pick | undefined, onPick: Props['onPick'], view: TableView) => (pick && onPick ? { onPick, blocked: pick.blocked.filter((id) => view.people.some((p) => p.id === id)) } : {});

function Stage(props: { title: string; line: { text: string; team: Team | undefined } | undefined; sky: TableView['sky'] | undefined; lava: boolean; children: ReactNode }) {
  const { title, line, sky, lava, children } = props;
  return (
    <section className="lesson" data-theme={sky === 'day' ? 'day' : 'night'}>
      {lava && <Lava className="lesson__lava" />}
      <div className="lesson__stage">
        {sky && (
          <span className="lesson__sky" data-day={sky === 'day' ? '' : undefined} aria-hidden="true">
            <Icon name="moon" line={4} />
            <Icon name="sun" line={4} />
          </span>
        )}
        <header className="lesson__words" key={title}>
          <h1 className="display">{title}</h1>
          {line && (
            <p className="caps" data-team={line.team}>
              <em>{line.text}</em>
            </p>
          )}
        </header>
        <div className="lesson__art">{children}</div>
      </div>
    </section>
  );
}

/** A character walks on: who they are and the shortest way to say what they do. */
function Meet({ role, name, short, when }: { role: RoleId; name: string; short: string; when: string | null }) {
  const team = teamOf(role);
  return (
    <section className="lesson lesson--meet" data-theme="night">
      <div className="lesson__stage" data-team={team}>
        <Lava className="meet__lava" />
        <RoleIcon role={role} line={2.6} className="meet__icon" />
        <div className="meet__words">
          <p className="caps meet__team">
            {TEAM_LABEL[team].one}, <em>{isEvilTeam(team) ? 'evil' : 'good'}</em>
          </p>
          <h1 className="display" style={{ '--len': Math.max(...name.split(' ').map((word) => word.length)) } as CSSProperties}>
            {name}
          </h1>
          <p className="caps meet__short">{short}</p>
          {when && (
            <p className="micro meet__when">
              <Icon name="moon" line={7} /> {when}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
