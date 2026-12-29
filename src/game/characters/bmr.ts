import type { About } from '../roles';
import type { BMR_IDS } from '../types';

// Written for this app, like the texts for Trouble Brewing.
export const BAD_MOON_RISING: Record<(typeof BMR_IDS)[number], About> = {
  grandmother: {
    name: 'Grandmother',
    team: 'townsfolk',
    wakes: 'first',
    ability: 'On the first night you learn about one good player and which character they are. If the Demon kills that player, you die as well.',
    how: [
      'That player is your grandchild. They are not told, so it is up to you whether they hear of it.',
      'You only die with them if the Demon kills them. If they are executed, or die in some other way, nothing happens to you.',
      'If you are drunk or poisoned, the character you see can be wrong, and their death does not touch you.',
    ],
    tips: {
      play: [
        'You know one player for certain. Tell them in private, and you have an ally from the first day on.',
        'As long as they live, you live. Do not show the Demon how much you care about them.',
        'If you both die in the same night, the town can be sure that the Demon attacked your grandchild. The dead can talk, so tell them.',
      ],
      bluff: ['Claim it for a teammate, and you vouch for them. Or ask somebody quietly who they are, and pretend later that you have seen it.'],
      facing: ['Let the grandchild name their character before the Grandmother does. If the two fit, both are probably telling the truth.'],
    },
  },
  sailor: {
    name: 'Sailor',
    team: 'townsfolk',
    wakes: 'every',
    ability: 'Each night, choose a living player: one of you two is drunk until the next evening. While you are sober, you cannot die.',
    how: [
      'The storyteller decides which of you two is drunk, and tells neither.',
      'While you are sober nothing kills you, not even an execution. While you are drunk, you can die like anybody else.',
      'You may choose yourself, but then you are the one who is drunk.',
    ],
    tips: {
      play: [
        'A good player you make drunk loses their ability until the next evening. Choose somebody who can spare it.',
        'Better still, choose somebody you suspect. A drunk Demon kills nobody.',
        'You can offer to be executed as a proof. It only works if you are sober that day, and you cannot know.',
      ],
      bluff: ['A good reason for still being alive after many nights. It gets difficult when the town wants to test it.'],
      facing: ['A Sailor who survives an execution has proven a lot. One who dies may simply have been drunk.'],
    },
  },
  chambermaid: {
    name: 'Chambermaid',
    team: 'townsfolk',
    wakes: 'every',
    ability: 'Each night, choose two other living players: you learn how many of them were woken tonight by their own ability.',
    how: [
      'Somebody who was drunk or poisoned when they were woken still counts.',
      'The evil team meeting on the first night does not count, and neither does being woken because of somebody else’s ability.',
      'Whoever has used up an ability that works only once is not woken for it any more.',
    ],
    tips: {
      play: [
        'Check what people claim. An Innkeeper is woken every night except the first. A Minstrel never is.',
        'Choose one player you are sure about and one you doubt. Then the number is about the second one.',
        'Check what people claim. An Empath is woken every night, but a Clockmaker only on the first. An Artist never is.',
        'The first night is different from all others. Exorcists, Gamblers and most Demons sleep through it.',
      ],
      bluff: ['You need a number every night that fits what people claim. Listen first, and name yours afterwards.'],
      facing: ['Ask for both names as well as the number. Then work out together who could have been awake.'],
    },
  },
  exorcist: {
    name: 'Exorcist',
    team: 'townsfolk',
    wakes: 'others',
    ability:
      'Each night except the first, choose a player, but not the one from the night before. If they are the Demon, they learn who you are and do not act tonight.',
    how: [
      'You are not told whether you have found the Demon. A morning without a death may be your only sign.',
      'It only stops the Demon. Others can still kill, and somebody the Pukka poisoned the night before still dies.',
      'If you are drunk or poisoned, the Demon acts as if nothing had happened.',
    ],
    tips: {
      play: [
        'Remember whom you chose each night, and what the morning was like. A quiet morning is a lead.',
        'Come back to the same player two nights later. If nobody dies again, you are close.',
        'Once you have found the Demon, they know you. Tell somebody what you know as soon as you can.',
      ],
      bluff: ['After a night without a death, say that you chose a good player. The town will look at them, and not at you.'],
      facing: ['A night without a death can have many reasons. Ask who else was protected, or drunk, before you believe in this one.'],
    },
  },
  innkeeper: {
    name: 'Innkeeper',
    team: 'townsfolk',
    wakes: 'others',
    ability: 'Each night except the first, choose two players: neither of them can die tonight, but one is drunk until the next evening.',
    how: [
      'They are safe from everything that kills at night, not only from the Demon. In the morning that is over, so they can be executed.',
      'The storyteller decides which of the two is drunk, and tells nobody.',
      'You may choose yourself. If you are the one who gets drunk, nobody is protected.',
    ],
    tips: {
      play: [
        'Choose two players who can do without their ability tonight. Then it costs nothing that one of them is drunk.',
        'Change your choices. A Demon who knows them simply attacks somebody else.',
        'Tell the two in the morning, so that they know why their information could be wrong.',
      ],
      bluff: ['When nobody dies, say that you protected a teammate. When somebody does, you chose two others.'],
      facing: ['Somebody who is still alive after several attacks may have been protected. Ask whom the Innkeeper chose each night.'],
    },
  },
  gambler: {
    name: 'Gambler',
    team: 'townsfolk',
    wakes: 'others',
    ability: 'Each night except the first, choose a player and guess their character. If you guess wrong, you die.',
    how: [
      'You are not told whether you were right. If you are still alive in the morning, you probably were.',
      'You may choose yourself and name your own character, which is safe.',
      'Somebody who is mistaken about themselves, such as the Lunatic, counts as what they really are.',
      'If you are drunk or poisoned you survive any guess, and learn nothing from it.',
    ],
    tips: {
      play: [
        'Wait until somebody claims a character, then guess exactly that. If you live, they probably told the truth.',
        'Tell somebody in the evening what you are going to guess. If you die, your guess still helps the town.',
        'Without a good guess, choose yourself. Nobody has to know.',
      ],
      bluff: ['Say that you checked a teammate and lived. That clears them, and nobody can prove you wrong.'],
      facing: ['Before you trust the result, ask whether the Gambler could have been protected or drunk that night.'],
    },
  },
  gossip: {
    name: 'Gossip',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'Once each day, you may say something about the game in public. If it is true, somebody dies that night.',
    how: [
      'Say it so that the whole table can hear it, and say that it is your gossip. The storyteller does not comment on it.',
      'The storyteller decides who dies. It can be anybody.',
      'You have to be alive and sober at night. If the Demon kills you first, nobody dies because of you.',
    ],
    tips: {
      play: [
        'Say something you want to know. One death too many in the morning means that it was true.',
        'Keep it short and exact, such as “Ana is evil” or “The Demon is a Po”.',
        'Something everybody knows already costs a life and tells you nothing.',
      ],
      bluff: ['Say something false, and explain afterwards why nobody died. Or claim an extra death that a Minion has caused.'],
      facing: ['Count the deaths of the night. If there is one more than the Demon can have caused, the statement may have been true.'],
    },
  },
  courtier: {
    name: 'Courtier',
    team: 'townsfolk',
    wakes: 'every',
    when: 'Wakes every night, until they have used their ability',
    ability: 'Once per game, at night, choose a character: whoever has it is drunk for three nights and three days.',
    how: [
      'You choose a character and not a player, and you are not told whether anybody has it.',
      'It begins that very night, and ends on the evening of the third day.',
      'If you die, it ends at once. While you are drunk or poisoned yourself, it does not work either.',
    ],
    tips: {
      play: [
        'Choose a Demon. If it is the right one, they kill nobody for three nights, and the town knows whom it is up against.',
        'Do not wait too long. You can only use it while you are alive.',
        'Tell the town which character you chose, so that everybody can make sense of the next mornings.',
      ],
      bluff: ['A few nights without a death? Say that you chose a Demon, and name the wrong one.'],
      facing: ['If the deaths stop as soon as the Courtier has chosen a Demon, you probably know which Demon it is.'],
    },
  },
  professor: {
    name: 'Professor',
    team: 'townsfolk',
    wakes: 'others',
    when: 'Wakes every night except the first, until they have used their ability',
    ability: 'Once per game, at night but not on the first, choose a dead player: if they are a Townsfolk, they come back to life.',
    how: [
      'They get their ability back, even if it works only once. Whoever learns something on the first night learns something again.',
      'If they are not a Townsfolk nothing happens, and your ability is used up all the same.',
      'In the morning the storyteller tells the town who is alive again.',
    ],
    tips: {
      play: [
        'Bring back somebody whose character you are sure about. If it works, the town can trust you both.',
        'Somebody with information, or with an ability they can use once more, is worth the most.',
        'If nobody comes back, they were not a Townsfolk, or you were drunk.',
      ],
      bluff: ['Say that you tried it on a good player and that it failed. Now the town wonders what they really were.'],
      facing: ['Whoever comes back is a Townsfolk, unless it was the Shabaloth who let them go. Find out which Demon is in the game.'],
    },
  },
  minstrel: {
    name: 'Minstrel',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'When a Minion dies by execution, everybody except you is drunk until the evening of the next day.',
    how: [
      'That includes the Demon, so usually nobody dies in the night that follows.',
      'It also includes your own team. Whatever they learn that night can be wrong.',
      'The Minion has to die, and you have to be alive and sober.',
    ],
    tips: {
      play: [
        'If nobody dies in the night after an execution, you may have caught a Minion. That is the moment to say who you are.',
        'Argue for executions. Every Minion you catch gives the town a quiet night.',
        'Be careful all the same: somebody may have been protected, or the Demon may have waited.',
      ],
      bluff: ['After a quiet night, say that the player who was executed must have been a Minion. It works best if they were good.'],
      facing: ['Do not rely on anything that was learned in the night after a Minion’s execution.'],
    },
  },
  tealady: {
    name: 'Tea Lady',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'As long as both of your living neighbors are good, neither of them can die.',
    how: [
      'It protects your two neighbors, but not you.',
      'Dead players are skipped, so your neighbors change when somebody next to you dies.',
      'It works by day and by night. A neighbor who is executed survives.',
    ],
    tips: {
      play: [
        'Let the town execute one of your neighbors. If they survive, both of your neighbors are most likely good.',
        'If one of your neighbors dies, at least one of the two was evil, or you were drunk.',
        'Your neighbors lose their protection when you die, so do not tell everybody too early.',
      ],
      bluff: ['Claim it next to a good player, and they have a reason to defend you.'],
      facing: ['Somebody next to the Tea Lady who survives an execution is probably good, and so is the neighbor on the other side.'],
    },
  },
  pacifist: {
    name: 'Pacifist',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'When a good player is executed, they may survive it.',
    how: [
      'The storyteller decides each time. The town only hears that the player was executed, and lives.',
      'It never saves anybody evil.',
      'Others can survive an execution as well, such as a Sailor, a Fool, or whoever the Devil’s Advocate has chosen.',
    ],
    tips: {
      play: [
        'When somebody survives their execution, say who you are. It is a hint that they are good.',
        'Do not promise it to anybody. The storyteller may just as well let them die.',
        'You have to be alive for it, so keep out of sight until it has worked once.',
      ],
      bluff: ['When the Devil’s Advocate has saved a teammate, claim to be the Pacifist and call them good.'],
      facing: ['Ask who else could have saved that player before you trust them.'],
    },
  },
  fool: {
    name: 'Fool',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'The first time something would kill you, you survive.',
    how: [
      'It works once, by day or by night, whatever would have killed you.',
      'If something else protects you, your ability is not used up.',
      'When it happens at night, nobody tells you.',
    ],
    tips: {
      play: [
        'Be a target. An attack on you is one that hits nobody else.',
        'You can let the town execute you. If you survive, they have a good reason to trust you.',
        'It may have been used up in the night without your knowledge, so do not count on it late in the game.',
      ],
      bluff: ['A good story for somebody whom the Demon never kills. If the town wants to see it, you need the Devil’s Advocate.'],
      facing: ['Surviving an execution fits a Fool, but also a Sailor, and anybody the Devil’s Advocate has chosen.'],
    },
  },
  goon: {
    name: 'Goon',
    team: 'outsider',
    wakes: 'never',
    when: 'Wakes only when they change sides',
    ability: 'Each night, the first player who chooses you with their ability is drunk until the next evening, and you join their side.',
    how: [
      'Their ability fails, whatever it was. If the Demon is the first to choose you, you survive.',
      'If you change sides, the storyteller wakes you and shows you which one you are on now.',
      'You win or lose with the side you are on when the game ends.',
    ],
    tips: {
      play: [
        'You begin as a good player, but any night can change that. Do not promise too much.',
        'Ask players you trust to choose you. Whoever is woken before the Demon keeps you on the good side.',
        'If you have become evil, tell nobody except the Demon’s team. Nobody else knows.',
      ],
      bluff: ['Claim it to explain why somebody’s ability failed on you.'],
      facing: ['Find out who chose the Goon, and who of them was woken first. That one decides which side they are on.'],
    },
  },
  lunatic: {
    name: 'Lunatic',
    team: 'outsider',
    wakes: 'every',
    when: 'Thinks they are the Demon, and is woken like one',
    ability: 'You think you are the Demon, but you are not. The real Demon knows who you are, and learns whom you choose at night.',
    how: [
      'You are given a Demon character, and woken like a Demon: to meet your Minions, to see three characters, and to attack. None of it is real.',
      'You are a good player, and you win with the good team.',
      'The real Demon hears whom you have attacked, and may attack the same players to keep you fooled.',
    ],
    tips: {
      play: [
        'If players survive your attacks, or your Minions do not seem to know you, you may be the Lunatic.',
        'Once you are sure, say so. The real Demon has known about you since the first night.',
      ],
      bluff: ['A way out for a Demon who has been caught: “I thought I was the Demon, but nobody I chose ever died.”'],
      facing: ['Somebody who admits that they thought they were the Demon may be the Lunatic, or a Demon with a good excuse. Compare what they did with who died.'],
    },
  },
  tinker: {
    name: 'Tinker',
    team: 'outsider',
    wakes: 'never',
    ability: 'You can die at any moment, for no reason at all.',
    how: [
      'The storyteller decides when, and whether it happens at all. It can be by day or by night.',
      'If something keeps you from dying, the storyteller cannot do it either.',
    ],
    tips: {
      play: [
        'Tell the town who you are. A death that nobody can explain is less confusing if they know about you.',
        'Your death may mean nothing at all, so ask the others not to build a theory on it.',
      ],
      bluff: ['When there is one death too many, say that the dead player told you they were the Tinker.'],
      facing: ['One death too many? It may be the Tinker, the Gossip or a Minion. Do not settle on one of them too soon.'],
    },
  },
  moonchild: {
    name: 'Moonchild',
    team: 'outsider',
    wakes: 'never',
    ability: 'When you learn that you have died, choose a living player in public. If they are good, they die that night.',
    how: [
      'Choose as soon as the storyteller says that you are dead, and say the name out loud.',
      'If you choose an evil player, nothing happens to them.',
      'If you are executed but survive, you have not died, so you do not choose.',
    ],
    tips: {
      play: [
        'Know at any time whom you would choose. Take somebody you believe to be evil.',
        'If the player you chose is alive the next morning, that is a strong hint that they are evil.',
        'Tell the town before it executes you. It could cost them two good players instead of one.',
      ],
      bluff: ['When you die, choose somebody whom the Demon is going to kill that night. It will look real.'],
      facing: ['Watch whether the chosen player dies. If they do not, ask whether somebody could have protected them.'],
    },
  },
  godfather: {
    name: 'Godfather',
    team: 'minion',
    wakes: 'every',
    when: 'Wakes on the first night, and later only if an Outsider died that day',
    ability:
      'On the first night you learn which Outsiders are in play, one more or one fewer than usual. If one of them dies by day, choose a player that night: they die.',
    how: [
      'You choose one player, even if two Outsiders died that day.',
      'Outsiders who die at night do not count.',
      'The change to the number of Outsiders is made before the game begins, while the characters are chosen.',
    ],
    tips: {
      play: [
        'You know every Outsider. Make the town execute them, and you kill somebody each time.',
        'You also know which Outsiders nobody has, so you can safely claim to be one of those.',
        'Tell the Demon who the Goon is, so that they leave them alone.',
      ],
      facing: [
        'If an Outsider was executed and there is one death too many that night, there may be a Godfather.',
        'Count the Outsiders. One more or one fewer than your table should have points to them as well.',
      ],
    },
  },
  devilsadvocate: {
    name: 'Devil’s Advocate',
    team: 'minion',
    wakes: 'every',
    ability: 'Each night, choose a living player, but not the one from the night before: if they are executed tomorrow, they survive.',
    how: [
      'The town sees that the player was executed and lives. Nobody is told why.',
      'You may choose yourself.',
      'If you are dead, drunk or poisoned by then, they die after all.',
    ],
    tips: {
      play: [
        'Choose the Demon on the night before the town is going to vote for them.',
        'Choose a good player now and then. A Sailor or a Fool who survives looks no different from your Demon.',
        'You cannot save the same player two days in a row, so have another plan for the day in between.',
      ],
      facing: [
        'Surviving an execution proves nothing by itself. Execute the same player again the next day: the Devil’s Advocate cannot save them twice in a row.',
        'If nobody claims to have saved that player, ask why.',
      ],
    },
  },
  assassin: {
    name: 'Assassin',
    team: 'minion',
    wakes: 'others',
    when: 'Wakes every night except the first, until they have used their ability',
    ability: 'Once per game, at night but not on the first, choose a player: they die, no matter what protects them.',
    how: [
      'It works on a Sailor, on a Fool, and on anybody the Innkeeper or the Tea Lady protects.',
      'You are woken every night. Shake your head for as long as you want to keep it.',
      'If you are drunk or poisoned when you use it, nobody dies, and it is gone.',
    ],
    tips: {
      play: [
        'Keep it for somebody whom the Demon cannot kill.',
        'Near the end, one more death at night can decide the game before the town votes again.',
        'If there may be a Gossip or a Tinker, your extra death is easy to explain.',
      ],
      facing: ['If somebody dies who cannot die, there is an Assassin. It only ever happens once.'],
    },
  },
  mastermind: {
    name: 'Mastermind',
    team: 'minion',
    wakes: 'never',
    ability: 'If the Demon dies by execution, the game goes on for one more day. If somebody is executed on that day, their team loses.',
    how: [
      'The storyteller does not say that the Demon is dead. A dead Demon does not act any more.',
      'On the last day it only counts who is executed, even if they survive it. If it is a good player, evil wins. If it is an evil one, or nobody, good wins.',
      'You have to be alive and sober when the Demon is executed.',
    ],
    tips: {
      play: [
        'Stay alive. You only matter once the Demon has been caught.',
        'On the last day, do whatever it takes to get a good player executed.',
        'Have an explanation for the quiet night: an Innkeeper, an Exorcist, a Sailor.',
      ],
      facing: ['No death in the night after an execution? The Demon may be dead already. Then it is safest to execute nobody.'],
    },
  },
  zombuul: {
    name: 'Zombuul',
    team: 'demon',
    wakes: 'others',
    when: 'Wakes on the first night to meet the Minions, then only if nobody died that day',
    ability:
      'Each night except the first, if nobody died that day, choose a player: they die. The first time something would kill you, you live on, but everybody takes you for dead.',
    how: [
      'From then on you count as a dead player, with one vote left, but you still wake up and kill.',
      'The second time you really die, and good wins. That is also what happens if you are drunk or poisoned the first time.',
      'The game goes on until only two players are really alive, and you are one of them.',
    ],
    tips: {
      play: [
        'After a day without a death you kill, so argue against executions.',
        'Once everybody takes you for dead, help them to look for the Demon among the living.',
        'Do not draw attention to yourself. Dead players can be executed as well.',
      ],
      facing: [
        'If somebody only ever dies in the night after a day without a death, it may be a Zombuul.',
        'Then the Demon may be among the dead. You can nominate and execute them, too.',
      ],
    },
  },
  pukka: {
    name: 'Pukka',
    team: 'demon',
    wakes: 'every',
    when: 'Wakes every night, even the first',
    ability: 'Each night, choose a player: they are poisoned. The player you chose before them dies.',
    how: [
      'You act on the first night already, but nobody dies of it before the second.',
      'The player you chose stays poisoned all through the next day, until they die the following night.',
      'If the Exorcist stops you, you do not choose, but the player you chose before still dies.',
    ],
    tips: {
      play: [
        'Your victims get wrong answers before they die. Choose players who have a lot to say.',
        'Whoever dies tonight was chosen yesterday, so plan a day ahead.',
        'Being poisoned is a good excuse. Say that your own information was wrong as well.',
      ],
      facing: ['Do not rely on what a player learned in the night before they died. They were poisoned by then.'],
    },
  },
  shabaloth: {
    name: 'Shabaloth',
    team: 'demon',
    wakes: 'others',
    ability: 'Each night except the first, choose two players: they die. Now and then, one of your victims from the night before comes back to life.',
    how: [
      'The storyteller decides whether somebody comes back, and who. It happens right before you choose.',
      'Whoever comes back has their ability again.',
      'You may choose somebody who is dead already if you want fewer deaths.',
    ],
    tips: {
      play: [
        'No other Demon is as fast as you. First take out those who protect others.',
        'Two deaths every night give you away. Choose a dead player now and then to look like another Demon.',
        'When somebody comes back, ask the town what they had to pay for it.',
      ],
      facing: [
        'Two deaths a night, again and again, mean a Shabaloth. There are not many days left, so use every one of them.',
        'Whoever comes back to life is not proven good. A Professor only brings back Townsfolk, but a Shabaloth lets go of anybody.',
      ],
    },
  },
  po: {
    name: 'Po',
    team: 'demon',
    wakes: 'others',
    ability: 'Each night except the first, you may choose a player: they die. If you chose nobody the last time, you choose three.',
    how: [
      'Shake your head to choose nobody. The next time you are woken you have to choose three players.',
      'If the Exorcist stops you, that does not count as choosing nobody.',
    ],
    tips: {
      play: [
        'A quiet night and then three deaths tell everybody who you are. Do it when it hurts the most.',
        'With six players left, three deaths in one night can almost end the game.',
        'Have an explanation for the quiet night: an Innkeeper, an Exorcist, a Sailor.',
      ],
      facing: [
        'Nobody died? It may be a Po who is getting ready. Do not let the day pass without an execution.',
        'Three deaths in the night after a quiet one almost certainly mean a Po.',
      ],
    },
  },
};
