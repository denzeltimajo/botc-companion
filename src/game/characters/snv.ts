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
  dreamer: {
    name: 'Dreamer',
    team: 'townsfolk',
    wakes: 'every',
    ability: 'Every night you choose another player and are shown a good and an evil character. That player is one of the two.',
    how: [
      'You can choose anybody except yourself, alive or dead.',
      'You are not told which of the two is right. The other one may not even be in the game.',
      'You are shown who they really are, even if they are wrong about it themselves.',
      'The Recluse and the Spy can show up as something they are not.',
    ],
    tips: {
      play: [
        'Before you say what you saw, ask the player who they are. If they name neither of your two, something is wrong.',
        'Compare the good character with what everybody else claims. If it clearly belongs to somebody else, your player is the evil one.',
        'Choose players the town knows little about. Somebody you can trust already has nothing to tell you.',
      ],
      bluff: ['Ask somebody good who they are. Then say that you saw exactly that character and a Minion, and they will believe you.'],
      facing: ['If the Dreamer has seen you, say at once which of the two you are. If it is neither, one of you is lying, drunk or poisoned.'],
    },
  },
  oracle: {
    name: 'Oracle',
    team: 'townsfolk',
    wakes: 'others',
    ability: 'Every night except the first, you learn how many of the dead players are evil.',
    how: [
      'You learn a number, but not who it is about.',
      'Players who die in that same night already count.',
      'The Recluse may count as evil, and the Spy may count as good.',
    ],
    tips: {
      play: [
        'Every execution is a question, and you get the answer that night. If your number goes up, the town has most likely caught somebody evil.',
        'Write down each number, together with who was dead by then.',
        'A zero is worth a lot. It means that the town can trust every dead player.',
      ],
      bluff: ['Say a number that is one too high. The town will think that it has already caught somebody, and stop looking.'],
      facing: ['Ask for the number of every night, not only for the last one. It hardly ever goes down.'],
    },
  },
  savant: {
    name: 'Savant',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'Once a day you can visit the storyteller and learn two things in private. One of them is true, and the other is false.',
    how: [
      'The storyteller does not call you. If you do not come, you learn nothing that day.',
      'It can be anything about this game. You are not told which of the two is true.',
      'If you are drunk or poisoned, both may be false, or both true.',
      'It only works as long as you are alive.',
    ],
    tips: {
      play: [
        'Write both sentences down word for word. Old ones get better with everything the town finds out.',
        'Always think of the two as a pair. As soon as you know that one is false, you know that the other one is true.',
        'Go every day. Each pair rules out something, and after three days only a few possibilities are left.',
      ],
      bluff: ['Talk to the storyteller every day where everybody can see it, and come back with two sentences. Neither of them should be plainly impossible.'],
      facing: ['Write their sentences down as well. Somebody who makes them up will sooner or later come back with a pair that cannot be right.'],
    },
  },
  philosopher: {
    name: 'Philosopher',
    team: 'townsfolk',
    wakes: 'every',
    when: 'Wakes every night until they choose',
    ability: 'Once per game, at night, choose a good character. From then on you have its ability, and whoever is that character is drunk.',
    how: [
      'Shake your head if you would rather wait. You can choose on any night, even on the first.',
      'You are woken whenever that character would be. If it only learns something on the first night, you learn it on the night you choose.',
      'You are not told whether anybody else has that character. If so, they are drunk until you die, or until you are drunk or poisoned yourself.',
      'If you are drunk or poisoned when you choose, you gain nothing, and you cannot choose again.',
    ],
    tips: {
      play: [
        'If you choose early, you can use the ability for longer. If you wait, you can choose what the town needs most.',
        'Look for a character nobody has claimed. Otherwise you may take an ability away from your own side.',
        'Tell the town which ability you have chosen. Whoever really is that character should know that they cannot rely on theirs any more.',
      ],
      bluff: ['Say that you have chosen the same character as somebody good, and share other answers than they do. The town will think that the real one is drunk.'],
      facing: ['If they have chosen your character, yours has not worked since that night. What you learned before still counts.'],
    },
  },
};
