import type { About } from '../roles';
import type { EXP_IDS } from '../types';

// Written for this app, like all the others.
export const EXPERIMENTAL: Record<(typeof EXP_IDS)[number], About> = {
  ogre: {
    name: 'Ogre',
    team: 'outsider',
    wakes: 'first',
    ability: 'On the first night, choose another player: from then on you are on the side they are on. You are not told which side that is.',
    how: [
      'If they are good, you stay good. If they are evil, you are evil from now on, and win with the evil team.',
      'It works even if you are drunk or poisoned.',
      'It only happens once. Whatever becomes of them later, you stay on the side you are on.',
      'If you choose the Recluse, you may become evil. Only in that case, you are told.',
    ],
    tips: {
      play: [
        'Find out what your friend is up to. Whoever they play for, you play for as well.',
        'Tell them early that you have chosen them. Good or evil, they will be glad to have you.',
        'As long as you are not sure, vote with them, and never against them.',
      ],
      bluff: ['Say that you have chosen somebody whom everybody trusts. Nobody can prove that you did not.'],
      facing: [
        'Ask them whom they have chosen. If that player turns out to be evil, so is the Ogre.',
        'The Ogre does not know their own side. If they say that they are good, that is only a hope.',
      ],
    },
  },
  boffin: {
    name: 'Boffin',
    team: 'minion',
    wakes: 'first',
    when: 'Wakes on the first night, together with the Demon',
    ability: 'The Demon also has the ability of a good character that nobody has. On the first night you both learn which one it is.',
    how: [
      'The two of you are woken together for that, so you know each other, however few players there are.',
      'The Demon has the ability on top of their own. It works even while the Demon is drunk or poisoned.',
      'It ends when you die. While you are drunk or poisoned yourself, it does not work either.',
      'If somebody else becomes the Demon, the ability is theirs from then on.',
    ],
    tips: {
      play: [
        'Stay alive. The Demon loses the ability when you die.',
        'Let the Demon claim that character, and vouch for them. What they can do is real, so it is easy to believe.',
        'Ask the Demon what they have learned. You can pass it on as your own.',
      ],
      facing: [
        'Somebody whose ability has clearly worked can still be the Demon. With a Boffin in the game, no proof is perfect.',
        'If an ability stops working right after an execution, look closely at both players.',
      ],
    },
  },
  marionette: {
    name: 'Marionette',
    team: 'minion',
    wakes: 'never',
    when: 'Wakes like the character they think they are',
    ability: 'You think you are a good character, but you are a Minion, and that ability does not work. The Demon sits next to you, and knows who you are.',
    how: [
      'Nobody tells you. You do not meet the evil team on the first night, and the other Minions do not know about you.',
      'You are woken like the character you believe in. What you learn may be false, and what you do has no effect.',
      'You are evil, so you win if the Demon does, even if you have fought them all along.',
    ],
    tips: {
      play: [
        'You cannot know it. But if nothing you learn ever fits, ask yourself whether you are the Marionette.',
        'Once you are sure, look at your two neighbors. One of them is the Demon, and on your side.',
        'Then change sides quietly. Everybody still believes that you are good.',
      ],
      facing: [
        'Even somebody who honestly tells you their character can be evil. Compare what they have learned with what others know.',
        'The Demon sits right next to the Marionette. If you have found one of them, look at the neighbors.',
      ],
    },
  },
};
