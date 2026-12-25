import { killSeat } from '../effects';
import { PRACTICE_CAST } from '../practice';
import type { Slide } from './scene';
import { idsOf, look, loop, point, seatPeople, still } from './table';

/**
 * For the storyteller alone: the other side of a game they have only seen as a player. The same eight people wait at the end
 * for a practice game, so nobody has to be introduced twice.
 */
export function hosting(): Slide[] {
  const table = seatPeople(PRACTICE_CAST);
  const all = idsOf(table);
  const asleep = (text: string) => look(table, { sky: 'night', awake: [], line: { text } });
  const farah = 's5';
  const after = seatPeople(PRACTICE_CAST);
  killSeat(after, farah);
  const voters = ['s6', 's7', 's0', 's1'];
  const asks = (view: { yes: boolean; weak: boolean; text: string }) =>
    look(table, {
      sky: 'night',
      awake: ['s1'],
      lit: ['s1'],
      links: point('s1', 's2', 's3'),
      middle: { word: view.yes ? 'Yes' : 'No', team: view.weak ? 'demon' : 'townsfolk' },
      ...(view.weak ? { weak: ['s1'], badges: { s1: 'drop' as const } } : {}),
      line: { text: view.text, team: view.weak ? 'demon' : 'townsfolk' },
    });

  return [
    {
      id: 'host-all',
      title: 'You know everything',
      say: 'You are on nobody’s side. Keep it fair, keep it secret, and keep it exciting until the end.',
      scene: loop([look(table, { sky: 'night', known: [], line: { text: 'What the players see' } }), look(table, { sky: 'night', lit: all, line: { text: 'What you see' } })], 2800),
    },
    {
      id: 'host-night',
      title: 'At night: wake, show, wait',
      say: 'Tap their shoulder. Do not speak, and never say a name: everybody can hear you.',
      scene: loop(
        [
          asleep('Everybody sleeps'),
          look(table, { sky: 'night', awake: ['s4'], as: { s4: 'empath' }, lit: ['s4'], line: { text: 'Wake one of them' } }),
          look(table, { sky: 'night', awake: ['s4'], as: { s4: 'empath' }, lit: ['s4'], middle: { number: 1 }, line: { text: 'Show them the phone' } }),
          asleep('Wait until they sleep'),
          look(table, { sky: 'night', awake: [farah], lit: [farah], line: { text: 'Wake the next one' } }),
          look(table, { sky: 'night', awake: [farah], lit: [farah], links: point(farah, 's1'), line: { text: 'Let them point' } }),
          asleep('Wait until they sleep'),
        ],
        1900,
      ),
    },
    {
      id: 'host-button',
      title: 'Follow the big button',
      line: 'Above it: what to do now',
      say: 'It shows the right card to the right player, and then takes you to the next one.',
      scene: { kind: 'picture', picture: 'button' },
    },
    {
      id: 'host-false',
      title: 'Some answers are false',
      say: 'The app picks something false for you and tells you why. You can always change it.',
      scene: loop([asks({ yes: true, weak: false, text: 'Healthy: the truth' }), asks({ yes: false, weak: true, text: 'Drunk or poisoned: something false' })], 3000),
    },
    {
      id: 'host-day',
      title: 'By day, let them talk',
      say: 'Do not rush them. Once the talking slows down, call them back and ask for nominations.',
      scene: loop(
        [
          look(table, { sky: 'day', known: [], talk: ['s0', 's3', 's6'], line: { text: 'Let them whisper' } }),
          look(table, { sky: 'day', known: [], talk: ['s1', 's2', 's5'], line: { text: 'Let them whisper' } }),
          look(table, { sky: 'day', known: [], lit: [farah], links: point('s1', farah), line: { text: 'Then ask who nominates' } }),
          look(table, { sky: 'day', known: [], lit: [farah], links: point('s1', farah), line: { text: 'Then ask who nominates' } }),
          ...voters.map((_, i) => look(table, { sky: 'day', known: [], lit: [farah], up: voters.slice(0, i + 1), middle: { number: i + 1 }, line: { text: 'Count the hands' } })),
          look(after, { sky: 'day', known: [], lit: [farah], badges: { [farah]: 'blade' }, line: { text: 'Enough votes: executed' } }),
          look(after, { sky: 'day', known: [], lit: [farah], badges: { [farah]: 'blade' }, line: { text: 'Enough votes: executed' } }),
        ],
        1250,
      ),
    },
    {
      id: 'host-box',
      title: 'Check every nomination',
      line: 'Every time, so nobody can tell',
      say: 'A nomination can do more than start a vote. The box tells you, and the big button does it.',
      scene: { kind: 'picture', picture: 'box' },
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
      scene: still(look(table, { sky: 'night', awake: [], middle: { icon: 'moon' } })),
      next: 'Try it',
    },
  ];
}
