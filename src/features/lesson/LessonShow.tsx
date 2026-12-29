import { useMemo } from 'react';
import { isDeck, pictureSlides, type Lesson } from '../../game/lessons';
import { isRole } from '../../game/roles';
import { LessonSlide } from './LessonSlide';

/**
 * The slide a presentation has reached. The phone only says which one, and the public screen draws it for itself. How many
 * people sit at the table it knows anyway.
 */
export function LessonShow({ lesson, players }: { lesson: Lesson; players: number }) {
  const { deck, at, picks, roles } = lesson;
  const chosen = picks.join();
  const slides = useMemo(() => (isDeck(deck) ? pictureSlides(deck, chosen ? chosen.split(',') : []) : []), [deck, chosen]);
  const slide = slides[Math.max(0, Math.min(at, slides.length - 1))];
  return slide ? <LessonSlide slide={slide} id={`${deck}/${at}/${chosen}`} roles={roles?.filter(isRole)} players={players} /> : null;
}
