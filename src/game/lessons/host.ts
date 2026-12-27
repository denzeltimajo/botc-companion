import { PRACTICE_CAST } from '../practice';
import type { Slide } from './scene';
import { look, seatPeople, still } from './table';

/**
 * For the storyteller alone: the other side of a game they have only seen as a player. The eight people of the practice game
 * wait on the last slide.
 */
export function hosting(): Slide[] {
  return [
    {
      id: 'host-all',
      title: 'You know everything',
      say: 'You are on nobody’s side. Keep it fair, keep it secret, and keep it exciting until the end.',
      scene: { kind: 'picture', picture: 'views' },
    },
    {
      id: 'host-night',
      title: 'At night: wake, show, wait',
      say: 'Tap their shoulder. Do not speak, and never say a name: everybody can hear you.',
      scene: { kind: 'picture', picture: 'wake', sky: 'night' },
    },
    {
      id: 'host-button',
      title: 'Follow the big button',
      line: 'Above it: what to do now',
      say: 'It shows the right card to the right player, and then takes you to the next one.',
      scene: { kind: 'picture', picture: 'button', sky: 'night' },
    },
    {
      id: 'host-false',
      title: 'Some answers are false',
      say: 'The app picks something false for you and tells you why. You can always change it.',
      scene: { kind: 'picture', picture: 'truth', sky: 'night' },
    },
    {
      id: 'host-day',
      title: 'By day, let them talk',
      say: 'Do not rush them. Once the talking slows down, call them back and ask for nominations.',
      scene: { kind: 'picture', picture: 'day', sky: 'day' },
    },
    {
      id: 'host-box',
      title: 'Check every nomination',
      line: 'Every time, so nobody can tell',
      say: 'A nomination can do more than start a vote. The box tells you, and the big button does it.',
      scene: { kind: 'picture', picture: 'box', sky: 'day' },
    },
    {
      id: 'host-undo',
      title: 'Something went wrong?',
      line: 'Take your time. Nobody minds.',
      say: 'Say you need a moment. Undo takes back step after step, and in a player’s seat you can change everything.',
      scene: { kind: 'picture', picture: 'undo' },
    },
    {
      id: 'host-try',
      title: 'Now try it yourself',
      line: 'With eight invented players',
      say: 'A night and a day in the real app. Nobody else sees it, and your own table stays as it is.',
      scene: still(look(seatPeople(PRACTICE_CAST), { sky: 'night', awake: [], middle: { icon: 'moon' } })),
      next: 'Try it',
    },
  ];
}
