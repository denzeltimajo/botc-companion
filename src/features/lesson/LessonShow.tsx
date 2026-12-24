import { useMemo } from 'react';
import { isDeck, slidesOf, type Lesson } from '../../game/lessons';
import { LessonSlide } from './LessonSlide';

/** The slide a presentation has reached. The phone only says which one, and every device draws it for itself. */
export function LessonShow({ lesson, onPick }: { lesson: Lesson; onPick?: (id: string) => void }) {
  const { deck, at, picks, seed } = lesson;
  const chosen = picks.join();
  const slides = useMemo(() => (isDeck(deck) ? slidesOf(deck, { picks: chosen ? chosen.split(',') : [], seed }) : []), [deck, chosen, seed]);
  const slide = slides[Math.max(0, Math.min(at, slides.length - 1))];
  return slide ? <LessonSlide slide={slide} id={`${deck}/${at}/${chosen}/${seed}`} {...(onPick ? { onPick } : {})} /> : null;
}
