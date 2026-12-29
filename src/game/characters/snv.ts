import type { About } from '../roles';
import type { SNV_IDS } from '../types';

// Written for this app, like all the others.
export const SECTS_AND_VIOLETS: Record<(typeof SNV_IDS)[number], About> = {
  clockmaker: {
    name: 'Clockmaker',
    team: 'townsfolk',
    wakes: 'first',
    ability: 'On the first night you learn how many steps it is from the Demon to the nearest Minion.',
    how: [
      'Players who sit next to each other are one step apart. It is always counted the shorter way round the circle.',
      'You are not told where to begin, or in which direction to look.',
      'The Recluse may pass for a Minion, and the Spy for somebody good.',
    ],
    tips: {
      play: [
        'Share your number early. It gets better with everything the town finds out.',
        'Once a Minion is caught, count from their seat. The Demon sits exactly that many steps away, on one side or the other.',
        'It works the other way round as well. If two players look like the Demon and a Minion, but sit too close or too far apart, one of them is innocent.',
      ],
      bluff: ['Name a number that leads away from your Demon, and stay with it. With a one, everybody looks at pairs of neighbors.'],
      facing: ['Try the number on every pair you suspect. If it never fits, the Clockmaker may be drunk, or evil.'],
    },
  },
  artist: {
    name: 'Artist',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'Once per game, during the day, take the storyteller aside and ask any question that can be answered with yes or no.',
    how: [
      'The answer is yes, no, or that the storyteller does not know. It is the truth, unless you are drunk or poisoned.',
      'Nobody else has to hear it. Whether you tell the others is up to you.',
      'You have one question for the whole game, and only as long as you are alive.',
    ],
    tips: {
      play: [
        'Take your time over the wording. The best question splits the players you suspect into two halves.',
        'You can ask about several things at once, such as “Is the Demon Ana, Ben or Cleo?”.',
        'Do not wait too long. If the Demon kills you first, you have never asked anything.',
      ],
      bluff: ['Go and talk to the storyteller where everybody can see it. Then come back with an answer that helps your Demon.'],
      facing: ['Ask for the exact words of the question, not only for the answer. Somebody who has made it up often gets them wrong the second time.'],
    },
  },
  sage: {
    name: 'Sage',
    team: 'townsfolk',
    wakes: 'death',
    when: 'Wakes only if the Demon kills them',
    ability: 'If the Demon kills you, you are shown two players. One of them is the Demon.',
    how: [
      'It only works if the Demon kills you. If you are executed, or die in some other way, you learn nothing.',
      'You are not told which of the two it is.',
      'If you are drunk or poisoned at that moment, it may be neither of them.',
    ],
    tips: {
      play: [
        'You want to be attacked. Act like somebody who knows too much, and never say that you are the Sage.',
        'In the morning, name both players at once. The dead can talk, and the town now has two suspects.',
        'If you are about to be executed, say what you are. It is worth more to the town if the Demon does it.',
      ],
      bluff: ['If you die at night as a Minion, say that you were the Sage, and name two good players.'],
      facing: ['Somebody who died at night was probably attacked by the Demon, so take the two names seriously. Then ask who gains from it if they are wrong.'],
    },
  },
  klutz: {
    name: 'Klutz',
    team: 'outsider',
    wakes: 'never',
    ability: 'When you learn that you have died, choose a living player in public. If they are evil, your team loses.',
    how: [
      'Choose as soon as you hear that you are dead, and say the name out loud. You have to choose somebody.',
      'If the player is evil, the game is over on the spot, and good has lost. If they are good, nothing happens.',
      'It does not matter how you died. If you are drunk or poisoned when you choose, nothing happens either.',
    ],
    tips: {
      play: [
        'From the first day on, look for one player you would trust with the whole game. That matters more than finding the Demon.',
        'Tell the town early that you are the Klutz. Nobody good wants to see you dead before you are sure about somebody.',
        'If you have chosen well, the whole town knows that this player is good.',
      ],
      bluff: ['Popular with evil. When you die, choose a teammate. Nothing happens, and they look innocent.'],
      facing: ['Help them to find somebody they can trust, and do not execute them on a hunch.'],
    },
  },
};
