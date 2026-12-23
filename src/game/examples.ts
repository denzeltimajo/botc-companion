import type { ShowCard } from './cards';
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
  badge?: 'shield' | 'drop' | 'blade' | 'hand';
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
};
