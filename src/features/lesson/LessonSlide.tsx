import type { CSSProperties, ReactNode } from 'react';
import type { Pick, Slide, TableView } from '../../game/lessons';
import { TEAM_LABEL, isEvilTeam, teamOf } from '../../game/roles';
import type { RoleId, Team } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Burst } from '../../ui/Type';
import { LessonTable, useMoment } from './LessonTable';
import { Picture, useBeat } from './pictures';

interface Props {
  slide: Slide;
  /** Changes whenever the scene has to start over. */
  id: string;
  /** On the phone, the people who can be chosen are buttons. */
  onPick?: (id: string) => void;
}

/** One slide, filling whatever it is put in: a television, a phone, or the small preview on the storyteller's remote. */
export function LessonSlide(props: Props) {
  const { scene } = props.slide;
  if (scene.kind === 'table') return <TableSlide {...props} scene={scene} />;
  return <PictureSlide slide={props.slide} key={props.id} />;
}

function TableSlide({ slide, id, onPick, scene }: Props & { scene: Extract<Slide['scene'], { kind: 'table' }> }) {
  const view = useMoment(scene, id);
  const pick = onPick ? slide.pick : undefined;
  return (
    <Stage title={slide.title} line={view.line ?? (slide.line ? { text: slide.line, team: slide.team } : undefined)} day={view.sky === 'day' && !scene.dark} sky={view.sky}>
      <LessonTable view={view} {...tap(pick, onPick, view)} />
    </Stage>
  );
}

const tap = (pick: Pick | undefined, onPick: Props['onPick'], view: TableView) => (pick && onPick ? { onPick, blocked: pick.blocked.filter((id) => view.people.some((p) => p.id === id)) } : {});

function PictureSlide({ slide }: { slide: Slide }) {
  const beat = useBeat(5000);
  const { scene } = slide;
  if (scene.kind === 'role') return <Meet {...scene} name={slide.title} />;
  if (scene.kind !== 'picture') return null;
  return (
    <Stage title={slide.title} line={slide.line ? { text: slide.line } : undefined} day={scene.picture === 'box' || (scene.picture === 'cycle' && beat % 2 === 1)}>
      <Picture id={scene.picture} beat={beat} />
    </Stage>
  );
}

function Stage({ title, line, day, sky, children }: { title: string; line?: { text: string; team?: Team | undefined } | undefined; day: boolean; sky?: TableView['sky']; children: ReactNode }) {
  return (
    <section className="lesson" data-theme={day ? 'day' : 'night'}>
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
            <p className="caps" data-team={line.team} key={line.text}>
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
        <Burst className="meet__burst" rays={40} />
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
