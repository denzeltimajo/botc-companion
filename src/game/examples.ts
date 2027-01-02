import type { ShowCard } from './cards';
import { namedIn } from './roles';
import type { RoleId } from './types';

export interface ExampleSeat {
  /** "You" has the character being explained. Everyone else is made up. */
  name: string;
  /** The character they really have, whatever they believe or claim. */
  role: RoleId;
  believes?: RoleId;
  /** Chosen, shown, or what the number is about. */
  marked?: true;
  dead?: true;
  badge?: 'shield' | 'drop' | 'blade' | 'hand' | 'dizzy';
}

/** One moment from a made-up game, to show how a character works in practice. Tests replay every one against the rules. */
export interface Example {
  seats: ExampleSeat[];
  /** These people sit side by side, and that matters here. */
  row?: true;
  /** What the storyteller shows, worded as on the real card. Seats are given by name. */
  card?: ShowCard;
  /** Who sees the card, if it is not you. */
  to?: string;
  /** What happens, then what follows or how it could have gone. */
  story: [string, string];
}

export const EXAMPLES: Record<RoleId, Example> = {
  washerwoman: {
    seats: [
      { name: 'You', role: 'washerwoman' },
      { name: 'Ana', role: 'chef', marked: true },
      { name: 'Ben', role: 'butler', marked: true },
    ],
    card: { kind: 'seats', lead: 'One of these two is the', role: 'chef', seats: ['Ana', 'Ben'] },
    story: [
      'You are shown this on the first night. It means that Ana is the Chef, or Ben is. You are not told which, and the other one could be anybody.',
      'The next day you ask them both who they are. Ben says Butler. Ana says Chef, which fits what you saw, so you can probably trust Ana.',
    ],
  },
  librarian: {
    seats: [
      { name: 'You', role: 'librarian' },
      { name: 'Cleo', role: 'saint', marked: true },
      { name: 'Dana', role: 'soldier', marked: true },
    ],
    card: { kind: 'seats', lead: 'One of these two is the', role: 'saint', seats: ['Cleo', 'Dana'] },
    story: [
      'On the first night you learn that Cleo or Dana is the Saint, but not which of them.',
      'Later the town wants to execute Cleo, who claims to be the Saint. You speak up, because that fits what you saw, and executing a Saint loses the game. If there were no Outsiders at all, you would have been shown a 0.',
    ],
  },
  investigator: {
    seats: [
      { name: 'You', role: 'investigator' },
      { name: 'Eli', role: 'poisoner', marked: true },
      { name: 'Farah', role: 'monk', marked: true },
    ],
    card: { kind: 'seats', lead: 'One of these two is the', role: 'poisoner', seats: ['Eli', 'Farah'] },
    story: [
      'On the first night you learn that Eli or Farah is the Poisoner. One of them is evil, and you have to find out which.',
      'The next day you tell the town. The Washerwoman can vouch for Farah, so that leaves Eli.',
    ],
  },
  chef: {
    seats: [
      { name: 'You', role: 'chef' },
      { name: 'Ana', role: 'virgin' },
      { name: 'Ben', role: 'poisoner', marked: true },
      { name: 'Cleo', role: 'imp', marked: true },
      { name: 'Dana', role: 'slayer' },
    ],
    row: true,
    card: { kind: 'number', n: 1, note: 'pair of evil neighbors' },
    story: [
      'Ben and Cleo are both evil, and they sit next to each other. That is one pair, so you are shown a 1 on the first night.',
      'If Ana sat between them there would be no pair, and you would be shown a 0. You only learn the number, never who it is about.',
    ],
  },
  empath: {
    seats: [
      { name: 'Cleo', role: 'imp' },
      { name: 'Ana', role: 'chef', marked: true },
      { name: 'You', role: 'empath' },
      { name: 'Ben', role: 'poisoner', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 1, note: 'of your two living neighbors is evil' },
    story: [
      'Ana and Ben sit next to you. Ben is evil and Ana is not, so you are shown a 1. You do not learn which of them it is.',
      'Then Ana dies. Dead players are skipped, so your neighbors are now Cleo and Ben. That night you are shown a 2: both of them are evil.',
    ],
  },
  fortuneteller: {
    seats: [
      { name: 'You', role: 'fortuneteller' },
      { name: 'Ana', role: 'monk', marked: true },
      { name: 'Ben', role: 'virgin', marked: true },
      { name: 'Cleo', role: 'imp' },
    ],
    card: { kind: 'yesno', yes: false, note: 'Is one of them the Demon?', seats: ['Ana', 'Ben'] },
    story: [
      'You choose Ana and Ben, and the answer is no. Neither of them is the Demon.',
      'The next night you choose Ana and Cleo, and the answer is yes. Ana is already cleared, so it must be about Cleo. Either Cleo is the Demon, or Cleo is the one good player who always gives you a yes.',
    ],
  },
  undertaker: {
    seats: [
      { name: 'You', role: 'undertaker' },
      { name: 'Dana', role: 'poisoner', dead: true, badge: 'blade' },
    ],
    card: { kind: 'role', lead: 'Dana was the', role: 'poisoner' },
    story: [
      'Dana claims to be the Monk, but the town executes them. That night you are shown this. Dana was lying, and the town got rid of a Minion.',
      'The next day nobody is executed, so that night you learn nothing.',
    ],
  },
  monk: {
    seats: [
      { name: 'You', role: 'monk' },
      { name: 'Ana', role: 'fortuneteller', marked: true, badge: 'shield' },
      { name: 'Cleo', role: 'imp' },
    ],
    story: [
      'On the second night you choose Ana. The Demon attacks Ana as well, but Ana survives. In the morning the storyteller announces that nobody died.',
      'You are not told that you saved someone. If the Demon had chosen Ben instead, Ben would have died.',
    ],
  },
  ravenkeeper: {
    seats: [
      { name: 'You', role: 'ravenkeeper', dead: true },
      { name: 'Ben', role: 'imp', marked: true },
    ],
    card: { kind: 'role', lead: 'Ben is the', role: 'imp' },
    story: [
      'The Demon kills you on the second night. The storyteller wakes you, you point at Ben, and you are shown this. You have found the Demon.',
      'In the morning everyone hears that you died. The dead can still talk, so you tell the town about Ben.',
    ],
  },
  virgin: {
    seats: [
      { name: 'You', role: 'virgin' },
      { name: 'Ana', role: 'chef', dead: true, badge: 'blade' },
    ],
    story: [
      'Ana is the first player to nominate you. Ana is the Chef, a Townsfolk, so Ana is executed on the spot, without a vote. Now the town has good reason to trust you both.',
      'If Dana the Poisoner had been the first to nominate you, nothing would have happened. Your ability would be used up all the same.',
    ],
  },
  slayer: {
    seats: [
      { name: 'You', role: 'slayer' },
      { name: 'Cleo', role: 'imp', dead: true },
    ],
    story: [
      'On the third day you tell the whole table that you are the Slayer and that you shoot Cleo. Cleo is the Imp, so Cleo dies on the spot and good wins.',
      'If you had shot Ana the Monk, nothing would have happened. You do not get a second shot.',
    ],
  },
  soldier: {
    seats: [
      { name: 'You', role: 'soldier', badge: 'shield' },
      { name: 'Cleo', role: 'imp' },
    ],
    story: [
      'The Demon attacks you at night, and you survive. In the morning the storyteller announces that nobody died. You are not told that it was you.',
      'The next day the town votes to execute you. That does kill you, because you are only safe from the Demon.',
    ],
  },
  mayor: {
    seats: [
      { name: 'You', role: 'mayor' },
      { name: 'Ana', role: 'chef' },
      { name: 'Cleo', role: 'imp' },
    ],
    story: [
      'Only you, Ana and Cleo are still alive. You and Ana do not vote for anyone, so the day ends without an execution. Good wins, even though the Demon is alive.',
      'Earlier in the game the Demon attacked you at night, and the storyteller let Ben die instead of you.',
    ],
  },
  butler: {
    seats: [
      { name: 'You', role: 'butler' },
      { name: 'Ana', role: 'empath', marked: true, badge: 'hand' },
    ],
    story: [
      'At night you choose Ana as your master. The next day Dana is nominated. Ana votes, so you may vote too.',
      'Then Eli is nominated, and Ana does not vote. You have to keep your hand down, even if you are sure that Eli is the Demon.',
    ],
  },
  drunk: {
    seats: [
      { name: 'Ana', role: 'monk', marked: true },
      { name: 'You', role: 'drunk', believes: 'empath' },
      { name: 'Ben', role: 'poisoner', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 0, note: 'of your two living neighbors are evil' },
    story: [
      'You are given the Empath, so that is who you think you are. The storyteller wakes you every night and shows you a number, just like a real Empath.',
      'Tonight it is a 0, so you tell the town that Ana and Ben are safe. In fact Ben is the Poisoner. You did not lie. You were the Drunk all along.',
    ],
  },
  recluse: {
    seats: [
      { name: 'Dana', role: 'monk', marked: true },
      { name: 'Ana', role: 'empath' },
      { name: 'You', role: 'recluse', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 1, note: 'of your two living neighbors is evil' },
    to: 'Ana',
    story: [
      'You sit next to Ana, the Empath. You are good, but Ana’s ability can mistake you for evil. Ana is shown a 1 and starts to suspect you.',
      'You tell everyone that you are the Recluse. Now the town knows that the 1 may be about you, and not about a real enemy.',
    ],
  },
  saint: {
    seats: [
      { name: 'You', role: 'saint', dead: true, badge: 'blade' },
      { name: 'Cleo', role: 'imp' },
    ],
    story: [
      'The town thinks you are the Demon. You tell them that you are the Saint, but they vote to execute you anyway. You die, and evil wins immediately.',
      'If the Demon had killed you at night instead, the game would simply have gone on.',
    ],
  },
  poisoner: {
    seats: [
      { name: 'You', role: 'poisoner' },
      { name: 'Ana', role: 'chef', marked: true, badge: 'drop' },
    ],
    card: { kind: 'number', n: 0, note: 'pairs of evil neighbors' },
    to: 'Ana',
    story: [
      'On the first night you choose Ana, who happens to be the Chef. The right number is 1, but the storyteller shows Ana a 0. Ana has no idea that it is wrong.',
      'The next night you choose the Monk. Whoever the Monk protects can be killed by the Demon after all.',
    ],
  },
  spy: {
    seats: [
      { name: 'Ana', role: 'fortuneteller' },
      { name: 'You', role: 'spy' },
      { name: 'Dana', role: 'empath' },
    ],
    row: true,
    card: { kind: 'grimoire' },
    story: [
      'On the first night you look at the Grimoire and see that Ana is the Fortune Teller. The next day you quietly tell the Demon, and that night Ana dies.',
      'Dana, on your other side, is the Empath. Dana is shown a 0, because abilities can mistake you for a good player.',
    ],
  },
  scarletwoman: {
    seats: [
      { name: 'You', role: 'scarletwoman' },
      { name: 'Cleo', role: 'imp', dead: true, badge: 'blade' },
    ],
    story: [
      'Six players are alive when the town executes Cleo, the Imp. The game does not end. You are the Imp now, and tonight you choose who dies.',
      'If only four players had been alive, nobody would have taken over, and good would have won.',
    ],
  },
  baron: {
    seats: [
      { name: 'You', role: 'baron' },
      { name: 'Ana', role: 'butler' },
      { name: 'Ben', role: 'saint' },
      { name: 'Dana', role: 'recluse' },
    ],
    story: [
      'With eight players there is normally one Outsider. Because you are in the game there are three: Ana, Ben and Dana.',
      'On the first day all three say so. The town expected one, so either they work out that there is a Baron, or they start to accuse people who are telling the truth.',
    ],
  },
  imp: {
    seats: [
      { name: 'You', role: 'imp' },
      { name: 'Ana', role: 'empath', dead: true },
      { name: 'Dana', role: 'poisoner' },
    ],
    story: [
      'On the second night you choose Ana. In the morning the storyteller announces that Ana died.',
      'Later the town is about to catch you. That night you choose yourself. You die, your Minion Dana becomes the Imp, and the game goes on.',
    ],
  },

  grandmother: {
    seats: [
      { name: 'You', role: 'grandmother' },
      { name: 'Ana', role: 'gambler', marked: true },
    ],
    card: { kind: 'seats', lead: 'Your grandchild is the', role: 'gambler', seats: ['Ana'] },
    story: [
      'On the first night you learn that Ana is the Gambler. You tell Ana in private, and from then on you two can trust each other.',
      'On the third night the Demon kills Ana, and you die in the same night. If the town had executed Ana instead, you would still be alive.',
    ],
  },
  sailor: {
    seats: [
      { name: 'You', role: 'sailor' },
      { name: 'Cleo', role: 'po', marked: true, badge: 'dizzy' },
    ],
    story: [
      'At night you choose Cleo, and the storyteller decides that Cleo is the one who is drunk. Cleo is the Demon, so nobody dies that night.',
      'The next night you choose Cleo again, but this time you are drunk yourself. If the Demon attacks you now, you die.',
    ],
  },
  chambermaid: {
    seats: [
      { name: 'You', role: 'chambermaid' },
      { name: 'Ana', role: 'innkeeper', marked: true },
      { name: 'Ben', role: 'minstrel', marked: true },
    ],
    card: { kind: 'number', n: 1, note: 'of the two was woken tonight' },
    story: [
      'On the second night you choose Ana and Ben. Ana is the Innkeeper and was woken, and Ben is the Minstrel and was not. You see a 1, but not who it is about.',
      'The next day Ben claims to be the Exorcist. An Exorcist would have been woken too, so you would have seen a 2. Something is wrong here.',
    ],
  },
  exorcist: {
    seats: [
      { name: 'You', role: 'exorcist' },
      { name: 'Cleo', role: 'shabaloth', marked: true },
    ],
    story: [
      'On the third night you choose Cleo, who is the Demon. Cleo is woken, learns that you are the Exorcist, and goes back to sleep without attacking anybody.',
      'In the morning nobody has died. You cannot choose Cleo two nights in a row, so the next night you have to choose somebody else.',
    ],
  },
  innkeeper: {
    seats: [
      { name: 'You', role: 'innkeeper' },
      { name: 'Ana', role: 'professor', marked: true, badge: 'shield' },
      { name: 'Ben', role: 'fool', marked: true, badge: 'dizzy' },
    ],
    story: [
      'You choose Ana and Ben. The Demon attacks Ana, but Ana cannot die tonight. In the morning the storyteller announces that nobody died.',
      'One of the two is drunk until the evening, and it is Ben, the Fool. When the town executes Ben that day, Ben dies. A sober Fool would have survived it.',
    ],
  },
  gambler: {
    seats: [
      { name: 'You', role: 'gambler' },
      { name: 'Dana', role: 'courtier', marked: true },
      { name: 'Eli', role: 'assassin' },
    ],
    story: [
      'Dana claims to be the Courtier. That night you point at Dana, and then choose the Courtier. The next morning you are alive, so Dana told the truth.',
      'The night after, you guess that Eli is the Professor. Eli is the Assassin, and in the morning you are dead. But now the town knows that Eli lied.',
    ],
  },
  gossip: {
    seats: [
      { name: 'You', role: 'gossip' },
      { name: 'Ben', role: 'assassin' },
      { name: 'Ana', role: 'chambermaid', marked: true, dead: true },
    ],
    story: [
      'You tell the whole table: “Ben is evil.” Ben is the Assassin, so it is true. That night Ana dies because of it, and the Demon kills somebody else.',
      'The next day you say that Ana was evil. That is not true, so this time nobody dies because of you.',
    ],
  },
  courtier: {
    seats: [
      { name: 'You', role: 'courtier' },
      { name: 'Cleo', role: 'shabaloth', marked: true, badge: 'dizzy' },
    ],
    story: [
      'On the second night you point at the Shabaloth. Cleo really is the Shabaloth, and is drunk now. For three nights Cleo’s attacks kill nobody.',
      'You are not told whether it worked, but the quiet mornings speak for themselves. If you had chosen the Po, nothing would have changed, because nobody has it.',
    ],
  },
  professor: {
    seats: [
      { name: 'You', role: 'professor' },
      { name: 'Ana', role: 'chambermaid', marked: true },
    ],
    story: [
      'Ana was killed on the second night. On the third night you point at Ana, who is the Chambermaid, a Townsfolk. In the morning Ana is alive again.',
      'If Ana had been the Tinker, nothing would have happened, because the Tinker is an Outsider. Either way, you only have this one attempt.',
    ],
  },
  minstrel: {
    seats: [
      { name: 'You', role: 'minstrel' },
      { name: 'Dana', role: 'godfather', dead: true, badge: 'blade' },
      { name: 'Cleo', role: 'po', marked: true, badge: 'dizzy' },
    ],
    story: [
      'The town executes Dana, who is the Godfather, a Minion. Now everybody except you is drunk, and that includes Cleo, the Demon. Nobody dies that night.',
      'Ana, the Chambermaid, is drunk as well and is shown a wrong number. On the evening of the next day they are all sober again.',
    ],
  },
  tealady: {
    seats: [
      { name: 'Ana', role: 'gambler', marked: true, badge: 'shield' },
      { name: 'You', role: 'tealady' },
      { name: 'Ben', role: 'professor', marked: true, badge: 'shield' },
    ],
    row: true,
    story: [
      'Ana and Ben sit next to you, and both are good. The Demon attacks Ana at night, and the next day the town executes Ben. Both of them survive.',
      'If Ben had been the Assassin, neither of them would have been safe, and Ana would have died in the night.',
    ],
  },
  pacifist: {
    seats: [
      { name: 'You', role: 'pacifist' },
      { name: 'Ana', role: 'courtier', marked: true, badge: 'blade' },
    ],
    story: [
      'The town executes Ana, who is good. The storyteller says that Ana was executed, but lives. You tell everybody that you are the Pacifist, so Ana is probably good.',
      'The next day the town executes Ben, who is good as well. This time the storyteller lets it happen, and Ben dies.',
    ],
  },
  fool: {
    seats: [
      { name: 'You', role: 'fool', badge: 'shield' },
      { name: 'Cleo', role: 'po' },
    ],
    story: [
      'The Demon attacks you on the second night, and you survive. Nobody tells you, so you do not know that your ability is used up.',
      'The next day you let the town execute you to prove who you are. This time you die, because it only works once.',
    ],
  },
  goon: {
    seats: [
      { name: 'You', role: 'goon' },
      { name: 'Cleo', role: 'zombuul', marked: true, badge: 'dizzy' },
      { name: 'Ana', role: 'innkeeper' },
    ],
    story: [
      'Cleo, the Demon, is the first to choose you tonight. You survive, because Cleo is drunk now. But you are evil from this moment on, and you are woken to be told.',
      'The next night Ana, the Innkeeper, is the first to choose you. Now Ana is drunk, and you are good again.',
    ],
  },
  lunatic: {
    seats: [
      { name: 'You', role: 'lunatic', believes: 'po' },
      { name: 'Cleo', role: 'po' },
      { name: 'Ana', role: 'gossip', marked: true, dead: true },
    ],
    story: [
      'You are told that you are the Po, the Demon. On the second night you choose Ana, and in the morning Ana is dead. Everything seems to be right.',
      'But the real Demon is Cleo, who was shown whom you chose, and attacked Ana as well. The next night Cleo attacks somebody else, and you begin to wonder.',
    ],
  },
  tinker: {
    seats: [
      { name: 'You', role: 'tinker', dead: true },
      { name: 'Cleo', role: 'pukka' },
    ],
    story: [
      'On the third morning two players are dead. One of them was killed by the Demon. The other one is you, and there was no reason for it.',
      'The town suspects an Assassin or a Gossip. You tell them that you were the Tinker, and that your death probably means nothing.',
    ],
  },
  moonchild: {
    seats: [
      { name: 'You', role: 'moonchild', dead: true, badge: 'blade' },
      { name: 'Ben', role: 'gambler', marked: true },
      { name: 'Dana', role: 'godfather' },
    ],
    story: [
      'The town executes you. Right away you say: “I am the Moonchild, and I choose Ben.” Ben is good, so Ben dies that night.',
      'If you had chosen Dana, the Godfather, Dana would have been alive the next morning. That would have been a reason to suspect Dana.',
    ],
  },
  godfather: {
    seats: [
      { name: 'You', role: 'godfather' },
      { name: 'Ana', role: 'tinker', dead: true, badge: 'blade' },
      { name: 'Ben', role: 'moonchild' },
    ],
    card: { kind: 'roles', lead: 'These Outsiders are in play', roles: ['tinker', 'moonchild'] },
    story: [
      'On the first night you are shown the Tinker and the Moonchild. Now you know that two players have them, but not who.',
      'On the second day the town executes Ana, who is the Tinker. That night you are woken and choose a player, who dies in addition to the Demon’s victim.',
    ],
  },
  devilsadvocate: {
    seats: [
      { name: 'You', role: 'devilsadvocate' },
      { name: 'Cleo', role: 'shabaloth', marked: true, badge: 'shield' },
    ],
    story: [
      'The town is after Cleo, your Demon, so at night you choose Cleo. The next day Cleo is executed, but lives, and claims to be the Sailor.',
      'That night you may not choose Cleo again. If the town executes Cleo once more on the next day, Cleo dies.',
    ],
  },
  assassin: {
    seats: [
      { name: 'You', role: 'assassin' },
      { name: 'Ana', role: 'sailor', marked: true, dead: true },
    ],
    story: [
      'Everybody believes that Ana is the Sailor and cannot die. On the fourth night you point at Ana, and in the morning Ana is dead.',
      'From then on you sleep like everybody else. You had only this one attempt.',
    ],
  },
  mastermind: {
    seats: [
      { name: 'You', role: 'mastermind' },
      { name: 'Cleo', role: 'po', dead: true, badge: 'blade' },
      { name: 'Ana', role: 'exorcist', marked: true },
    ],
    story: [
      'The town executes Cleo, who is the Demon. The storyteller only says that the game goes on, and that night nobody dies.',
      'The next day you talk the town into executing Ana. Ana is good, so evil wins. If nobody had been executed, good would have won.',
    ],
  },
  zombuul: {
    seats: [
      { name: 'You', role: 'zombuul', dead: true, badge: 'blade' },
      { name: 'Ana', role: 'gossip', marked: true, dead: true },
    ],
    story: [
      'The town executes you on the first day. The storyteller says that you are dead, but you are still alive. The next day nobody is executed, so at night you kill Ana.',
      'Nobody suspects you, because everybody takes you for dead. If the town executes you once more, you really die, and good wins.',
    ],
  },
  pukka: {
    seats: [
      { name: 'You', role: 'pukka' },
      { name: 'Ana', role: 'chambermaid', dead: true },
      { name: 'Ben', role: 'gambler', marked: true, badge: 'drop' },
    ],
    story: [
      'On the first night you choose Ana, who is poisoned from then on. On the second night you choose Ben. Now Ben is poisoned, and Ana dies.',
      'Ana was the Chambermaid. The number Ana saw on the first night was wrong, and so was what Ana told the town.',
    ],
  },
  shabaloth: {
    seats: [
      { name: 'You', role: 'shabaloth' },
      { name: 'Ana', role: 'innkeeper', marked: true, dead: true },
      { name: 'Ben', role: 'courtier', marked: true, dead: true },
    ],
    story: [
      'On the second night you choose Ana and Ben, and both die. On the third night the storyteller lets Ben come back to life, and then you choose two more.',
      'In the morning the town hears who has died, and that Ben is alive again. Now everybody wonders whether there is a Professor.',
    ],
  },
  po: {
    seats: [
      { name: 'You', role: 'po' },
      { name: 'Ana', role: 'gossip', marked: true, dead: true },
      { name: 'Ben', role: 'gambler', marked: true, dead: true },
      { name: 'Dana', role: 'minstrel', marked: true, dead: true },
    ],
    story: [
      'On the second night you shake your head, and nobody dies. On the third night you have to choose three players: Ana, Ben and Dana. In the morning all three are dead.',
      'The night after that you choose one player again, or shake your head once more.',
    ],
  },

  ogre: {
    seats: [
      { name: 'You', role: 'ogre' },
      { name: 'Cleo', role: 'poisoner', marked: true },
      { name: 'Ana', role: 'chef' },
    ],
    story: [
      'On the first night you point at Cleo. Nobody tells you anything. But Cleo is the Poisoner, so you are evil from this moment on.',
      'The next day you tell Cleo in private, who seems strangely happy about it. You begin to wonder, and vote the way Cleo does. In the end evil wins, and you win with them.',
    ],
  },
  boffin: {
    seats: [
      { name: 'You', role: 'boffin' },
      { name: 'Cleo', role: 'imp', marked: true },
      { name: 'Ana', role: 'monk' },
    ],
    card: { kind: 'role', lead: 'The Demon also has the ability of the', role: 'empath' },
    story: [
      'On the first night you and Cleo open your eyes together, and you both see this. So Cleo is the Demon, and is also shown a number every night, like an Empath.',
      'Cleo tells the town what those numbers were, and they are all true. Then you are executed. From now on Cleo has to make them up.',
    ],
  },
  marionette: {
    seats: [
      { name: 'Cleo', role: 'imp', marked: true },
      { name: 'You', role: 'marionette', believes: 'empath' },
      { name: 'Ben', role: 'monk', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 0, note: 'of your two living neighbors are evil' },
    story: [
      'You are given the Empath, and shown a 0 on the first night. So you tell everybody that Cleo and Ben are safe.',
      'But Cleo is the Demon, and has known from the beginning that you are the Marionette. Evil wins with your help, and only then do you find out that you were on that side.',
    ],
  },

  clockmaker: {
    seats: [
      { name: 'You', role: 'clockmaker' },
      { name: 'Ana', role: 'baron', marked: true },
      { name: 'Ben', role: 'empath' },
      { name: 'Cleo', role: 'imp', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 2, note: 'steps from the Demon to the nearest Minion' },
    story: [
      'Cleo is the Demon, and Ana is the only Minion. From Cleo it is one step to Ben and a second one to Ana, so on the first night you are shown a 2.',
      'The next day the town finds out that Ana is the Baron. Now you know that the Demon sits two steps away from Ana. It is Cleo, or the player two steps away on the other side.',
    ],
  },
  artist: {
    seats: [
      { name: 'You', role: 'artist' },
      { name: 'Ben', role: 'sage', marked: true },
      { name: 'Cleo', role: 'imp', marked: true },
    ],
    story: [
      'On the first day you take the storyteller aside and ask: “Is the Demon Ben or Cleo?” The answer is yes, so it is one of the two. For the rest of the game you cannot ask anything else.',
      'That night the Demon kills Ben. That leaves Cleo, so the next day the town executes Cleo, and good wins.',
    ],
  },
  sage: {
    seats: [
      { name: 'You', role: 'sage', dead: true },
      { name: 'Ana', role: 'empath', marked: true },
      { name: 'Cleo', role: 'imp', marked: true },
    ],
    card: { kind: 'seats', lead: 'One of these two is the Demon', seats: ['Ana', 'Cleo'] },
    story: [
      'The Demon kills you on the second night. The storyteller wakes you, and you are shown this. Then you close your eyes again, and in the morning everybody hears that you are dead.',
      'The dead can still talk, so you name them both. Ana is the Empath, and everything Ana has learned so far was right. So it has to be Cleo.',
    ],
  },
  klutz: {
    seats: [
      { name: 'You', role: 'klutz', dead: true, badge: 'blade' },
      { name: 'Ana', role: 'investigator', marked: true },
      { name: 'Dana', role: 'scarletwoman' },
    ],
    story: [
      'The town executes you on the first day. Right away you say: “I am the Klutz, and I choose Ana.” Ana is good, so nothing happens, and now everybody knows that Ana can be trusted.',
      'If you had chosen Dana, the Scarlet Woman, the good team would have lost on the spot.',
    ],
  },
  dreamer: {
    seats: [
      { name: 'You', role: 'dreamer' },
      { name: 'Ben', role: 'baron', marked: true },
    ],
    card: { kind: 'roles', lead: 'Ben is one of these two', roles: ['artist', 'baron'] },
    story: [
      'On the first night you point at Ben, and are shown this. So Ben is the Artist or the Baron. You are not told which.',
      'The next day you ask Ben, who claims to be the Clockmaker. That is neither of the two. Somebody good would have no reason to lie about it, so Ben is most likely the Baron.',
    ],
  },
  oracle: {
    seats: [
      { name: 'You', role: 'oracle' },
      { name: 'Dana', role: 'poisoner', marked: true, dead: true, badge: 'blade' },
      { name: 'Ana', role: 'empath', dead: true },
    ],
    card: { kind: 'number', n: 1, note: 'of the dead players is evil' },
    story: [
      'On the first day the town executes Dana, and that night the Demon kills Ana. Dana is the Poisoner, so you are shown a 1.',
      'It could be either of them. But the Demon rarely kills their own team, so you tell everybody that it was probably Dana. The next night somebody good has died, and it is still a 1.',
    ],
  },
  savant: {
    seats: [
      { name: 'You', role: 'savant' },
      { name: 'Ben', role: 'klutz', marked: true },
      { name: 'Cleo', role: 'imp', marked: true },
    ],
    story: [
      'On the first day you go to the storyteller, who tells you: “Ben is evil. Cleo is evil.” One is true and the other is false, so exactly one of the two is evil.',
      'That night the Demon kills Ben. Evil rarely does that to its own team, so it is most likely Cleo. The next day you can hear two more things.',
    ],
  },
  philosopher: {
    seats: [
      { name: 'You', role: 'philosopher' },
      { name: 'Ana', role: 'empath', marked: true, badge: 'dizzy' },
    ],
    story: [
      'On the first night you choose the Empath. From now on you are woken every night and shown a number, as if you were the Empath. Ana is the real one, and is drunk.',
      'The next day you tell the town. Now Ana knows that only your numbers count. If the Demon kills you, Ana is sober again, and there is still an Empath.',
    ],
  },
};

/** For a list on which somebody from the usual example is missing. All of these get by with the characters of No Greater Joy. */
export const SMALL_EXAMPLES: Partial<Record<RoleId, Example>> = {
  investigator: {
    seats: [
      { name: 'You', role: 'investigator' },
      { name: 'Eli', role: 'baron', marked: true },
      { name: 'Farah', role: 'sage', marked: true },
    ],
    card: { kind: 'seats', lead: 'One of these two is the', role: 'baron', seats: ['Eli', 'Farah'] },
    story: [
      'On the first night you learn that Eli or Farah is the Baron. One of them is evil, and you have to find out which. You also know now that there are more Outsiders than usual.',
      'On the second night the Demon kills Farah. It would be strange if evil had killed its own Baron, so the next day you tell the town about Eli.',
    ],
  },
  empath: {
    seats: [
      { name: 'Cleo', role: 'imp' },
      { name: 'Ana', role: 'artist', marked: true },
      { name: 'You', role: 'empath' },
      { name: 'Ben', role: 'baron', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 1, note: 'of your two living neighbors is evil' },
    story: [
      'Ana and Ben sit next to you. Ben is evil and Ana is not, so you are shown a 1. You do not learn which of them it is.',
      'Then Ana dies. Dead players are skipped, so your neighbors are now Cleo and Ben. That night you are shown a 2: both of them are evil.',
    ],
  },
  chambermaid: {
    seats: [
      { name: 'You', role: 'chambermaid' },
      { name: 'Ana', role: 'clockmaker', marked: true },
      { name: 'Ben', role: 'artist', marked: true },
    ],
    card: { kind: 'number', n: 1, note: 'of the two was woken tonight' },
    story: [
      'On the first night you choose Ana and Ben. Ana is the Clockmaker and was woken, and Ben is the Artist and was not. You see a 1, but not who it is about.',
      'If Ben claimed to be the Investigator, something would be wrong. An Investigator is woken on the first night as well, so you would have seen a 2.',
    ],
  },
  drunk: {
    seats: [
      { name: 'Ana', role: 'sage', marked: true },
      { name: 'You', role: 'drunk', believes: 'empath' },
      { name: 'Ben', role: 'baron', marked: true },
    ],
    row: true,
    card: { kind: 'number', n: 0, note: 'of your two living neighbors are evil' },
    story: [
      'You are given the Empath, so that is who you think you are. The storyteller wakes you every night and shows you a number, just like a real Empath.',
      'Tonight it is a 0, so you tell the town that Ana and Ben are safe. In fact Ben is the Baron. You did not lie. You were the Drunk all along.',
    ],
  },
  baron: {
    seats: [
      { name: 'You', role: 'baron' },
      { name: 'Ana', role: 'drunk', believes: 'empath' },
      { name: 'Ben', role: 'klutz' },
    ],
    story: [
      'With five players there are normally no Outsiders. Because you are in the game there are two: Ana and Ben.',
      'Ben tells everybody about being the Klutz. Now the town can work out that there is a Baron. But nobody knows yet that Ana, who seems to be the Empath, is really the Drunk.',
    ],
  },
  imp: {
    seats: [
      { name: 'You', role: 'imp' },
      { name: 'Ana', role: 'empath', dead: true },
      { name: 'Dana', role: 'baron' },
    ],
    story: [
      'On the second night you choose Ana. In the morning the storyteller announces that Ana died.',
      'Later the town is about to catch you. That night you choose yourself. You die, your Minion Dana becomes the Imp, and the game goes on.',
    ],
  },
};

/** Everybody in it is on this list, in the picture as well as in the words. */
const isAbout = ({ seats, card, story }: Example, listed: readonly RoleId[]): boolean =>
  [...seats.flatMap((s) => [s.role, ...(s.believes ? [s.believes] : [])]), ...(card && 'role' in card && card.role ? [card.role] : []), ...story.flatMap(namedIn)].every((id) => listed.includes(id));

/** The example that goes with these characters. */
export function exampleFor(role: RoleId, listed: readonly RoleId[]): Example {
  const small = SMALL_EXAMPLES[role];
  return small && !isAbout(EXAMPLES[role], listed) && isAbout(small, listed) ? small : EXAMPLES[role];
}
