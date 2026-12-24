import { ROLE_IDS, type Alignment, type RoleId, type Team } from './types';

/** When the character is woken by the storyteller. */
export type Wakes = 'first' | 'every' | 'others' | 'death' | 'never';

export interface Tips {
  /** Advice for the player holding the character. */
  play: string[];
  /** Advice for an evil player claiming it. */
  bluff?: string[];
  /** Advice for everyone else at the table. */
  facing: string[];
}

export interface Role {
  id: RoleId;
  name: string;
  team: Team;
  wakes: Wakes;
  ability: string;
  /** What this character does to somebody else, when the ability alone does not explain it. A rule, not a tip, so it is there with tips switched off. */
  effect?: { title: string; points: string[] };
  how: string[];
  tips: Tips;
}

// Every description below is written for this app. It explains the same rules as the
// published game without reproducing the official text.
const ROLE_DATA: Record<RoleId, Omit<Role, 'id'>> = {
  washerwoman: {
    name: 'Washerwoman',
    team: 'townsfolk',
    wakes: 'first',
    ability: 'On the first night you are shown two players and one Townsfolk character. One of those two players is that character.',
    how: [
      'You are not told which of the two it is. The other player can be anybody, good or evil, and is only there to make you work for it.',
      'The Spy can register as a Townsfolk, so once in a while the match you find is the Spy.',
    ],
    tips: {
      play: [
        'Talk to both players separately, and let them name their character before you say what you saw. A match nobody prompted is worth far more.',
        'Once you know which of the two it is, you have a near-certain ally. Compare notes with them every day.',
        'Your job is finished after the first night. Hint at a stronger character so the Demon wastes a kill on you.',
      ],
      bluff: [
        'An easy claim: you only need one character and one player. Vouching for a real Townsfolk buys you their trust.',
      ],
      facing: [
        'If neither player fits what the Washerwoman saw, someone is drunk, poisoned or lying. Work out which before you throw the information away.',
      ],
    },
  },
  librarian: {
    name: 'Librarian',
    team: 'townsfolk',
    wakes: 'first',
    ability:
      'On the first night you are shown two players and one Outsider character. One of those two players is that character. If there are no Outsiders, you learn that instead.',
    how: [
      'This works like the Washerwoman, but for Outsiders.',
      'The Drunk counts. If you are shown the Drunk, one of those two players believes they are a Townsfolk and is wrong.',
      'The Spy can register as an Outsider.',
    ],
    tips: {
      play: [
        'If you are shown the Drunk, tell both players. One of them has information nobody can rely on, and knowing which one can decide the game.',
        'Count Outsider claims against the number expected for your table. Two too many points to a Baron.',
        'If you learned there are no Outsiders, be suspicious of anyone who claims to be one later.',
      ],
      bluff: ['Saying there are no Outsiders makes honest Outsiders look like liars, until a second person contradicts you.'],
      facing: ['A Librarian who can vouch for a Saint or a Butler saves the town an execution. Ask them early.'],
    },
  },
  investigator: {
    name: 'Investigator',
    team: 'townsfolk',
    wakes: 'first',
    ability: 'On the first night you are shown two players and one Minion character. One of those two players is that Minion.',
    how: [
      'You are not told which of the two it is. The other player can be anybody, good or evil.',
      'The Recluse can register as a Minion, so both of your suspects may turn out to be good.',
    ],
    tips: {
      play: [
        'You have a coin flip from the first morning. Share it if your group likes to act fast, or hold it for a day and watch how the two behave.',
        'Which Minion you saw matters too. A Poisoner means someone has wrong information. A Baron means two extra Outsiders. A Spy means evil knows every character. A Scarlet Woman means the Demon may have a replacement.',
        'Ask whether either suspect is the Recluse before you push for an execution.',
      ],
      bluff: [
        'Naming two good players can cost the town a day or two. Pick players who already look a little suspicious.',
      ],
      facing: ['Catching a Minion does not win the game. Look at who the suspect defended, and who voted to save them.'],
    },
  },
  chef: {
    name: 'Chef',
    team: 'townsfolk',
    wakes: 'first',
    ability: 'On the first night you learn how many pairs of evil players sit next to each other.',
    how: [
      'Every two evil neighbors make one pair, so three evil players in a row make two pairs. The circle is closed: the last seat is next to the first.',
      'The Recluse can add to the count, and the Spy can hide from it.',
    ],
    tips: {
      play: [
        'Zero is useful. Once you find one evil player, both of their neighbors look better.',
        'One or more is a map. When an evil player is caught, look at the seats on either side first.',
        'Share your number early. It gets stronger every time the town becomes sure about someone.',
      ],
      bluff: [
        'A number is easy to invent. Say zero when you sit beside a teammate, or one when you want two good neighbors to suspect each other.',
      ],
      facing: [
        'Compare the Chef with the Empath. If their numbers cannot both be true, one of them is drunk, poisoned or evil.',
      ],
    },
  },
  empath: {
    name: 'Empath',
    team: 'townsfolk',
    wakes: 'every',
    ability: 'Each night, you learn how many of your two nearest living neighbors are evil.',
    how: [
      'You get 0, 1 or 2 every night. Dead players are skipped, so when a neighbor dies the next living player on that side takes their place.',
      'The Recluse may count as evil, and the Spy may count as good.',
    ],
    tips: {
      play: [
        'A zero on the first night gives you two people to work with. Do it.',
        'Compare numbers from night to night. When a neighbor dies and your number changes, you learn about both the player who left and the one who replaced them.',
        'Your information keeps coming for as long as you live, so stay quiet. Tell your neighbors before you tell the town.',
      ],
      bluff: ['Sit beside a teammate and say zero. You clear them and yourself in one move. Keep your numbers consistent as people die.'],
      facing: ['Ask for the number from every night, not only the last one. Real results form a story that holds together.'],
    },
  },
  fortuneteller: {
    name: 'Fortune Teller',
    team: 'townsfolk',
    wakes: 'every',
    ability:
      'Each night, choose two players: you learn whether either of them is the Demon. One good player always shows up as the Demon to you.',
    how: [
      'Pick any two players, alive or dead, yourself included. You get a yes or a no.',
      'One good player is your red herring for the whole game. They give a yes every time, and nobody tells you who it is. It can even be you.',
      'The Recluse may also show up as the Demon.',
    ],
    tips: {
      play: [
        'A no clears two players at once. Build a list of cleared players and use them to test everyone else.',
        'After a yes, check each of the two again next to someone you have already cleared.',
        'If the same player keeps giving you a yes, they are the Demon or your red herring. Look for other evidence before you push for an execution.',
        'Write down every pair and every answer. The Imp can pass the Demon role to a Minion, so an old no can go out of date.',
      ],
      bluff: ['A false yes puts real pressure on good players, and the red herring explains it if you turn out to be wrong.'],
      facing: ['The Demon wants this player dead more than anyone else. If you know who it is, help them hide.'],
    },
  },
  undertaker: {
    name: 'Undertaker',
    team: 'townsfolk',
    wakes: 'others',
    ability: 'Each night except the first, you learn the character of the player who was executed that day.',
    how: [
      'If someone died by execution during the day, you are shown their character that night. No execution means no information.',
      'You see the real character: an executed Drunk shows up as the Drunk. The Recluse and the Spy can show up as something they are not.',
    ],
    tips: {
      play: [
        'Your ability depends on executions. Argue for one every day, even an uncertain one.',
        'Wait until the dead player has made a claim, then compare it with what you saw.',
        'Stay alive. Pretend to be someone whose job is finished, like a Chef or a Washerwoman.',
      ],
      bluff: [
        'Say you saw a harmless character to close the case on a dead teammate, or a Minion to make a good player’s death look deserved.',
      ],
      facing: [
        'When the Undertaker’s story matches what the dead claimed, both become easier to trust. When it does not, ask who might have been poisoned.',
      ],
    },
  },
  monk: {
    name: 'Monk',
    team: 'townsfolk',
    wakes: 'others',
    ability: 'Each night except the first, choose another player: the Demon cannot harm them tonight.',
    how: [
      'The protection only stops the Demon. The player can still be poisoned, or executed the next day.',
      'If you are drunk or poisoned, your choice does nothing.',
    ],
    tips: {
      play: [
        'Protect whoever the Demon most wants dead. That is usually the player giving out the best information.',
        'A night without a death might be your work. It might also be a Soldier, a poisoned Imp, or an Imp who attacked a dead player on purpose.',
        'Keep your choice secret, and avoid protecting the same person every night.',
      ],
      bluff: ['When nobody dies, claim the save and name a teammate as the one you protected.'],
      facing: ['Ask who they protected on each night, in order. An invented list is hard to keep straight.'],
    },
  },
  ravenkeeper: {
    name: 'Ravenkeeper',
    team: 'townsfolk',
    wakes: 'death',
    ability: 'If you die at night, you wake up and choose a player: you learn their character.',
    how: [
      'It only works if you die during the night. Being executed does nothing.',
      'You can choose anyone, alive or dead. The Recluse and the Spy can show up as something they are not.',
      'If you are poisoned when you die, the character you see can be wrong.',
    ],
    tips: {
      play: [
        'You want to be attacked. Act like a character worth killing, such as the Fortune Teller or the Undertaker.',
        'Decide each evening who you would check. The best choice is someone the town keeps arguing about.',
        'If you are about to be executed, say what you are. Dying during the day wastes your ability.',
      ],
      bluff: ['If you die at night as a Minion, you can claim Ravenkeeper and name any character for any player.'],
      facing: ['Someone who died at night was probably attacked by the Demon, so take their last discovery seriously.'],
    },
  },
  virgin: {
    name: 'Virgin',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'The first time you are nominated, if the nominator is a Townsfolk, they are executed immediately.',
    how: [
      'It works once. If the first player to nominate you is a Townsfolk, they die on the spot, and that is the day’s execution.',
      'If the nominator is not a Townsfolk, nothing happens and the ability is used up anyway.',
      'If you are poisoned at that moment, nothing happens and the ability is still spent. The Spy can register as a Townsfolk.',
    ],
    tips: {
      play: [
        'Come out early and ask a Townsfolk whose job is done, such as a Chef or a Washerwoman, to nominate you. If they die, the town can trust you both.',
        'Tell the town who you are before a careless nomination wastes your ability.',
        'If nobody dies, one of you is not who you claim to be, or one of you is drunk or poisoned.',
      ],
      bluff: ['Risky, because one nomination tests the lie. Get a teammate to nominate you first, or have a poisoning story ready.'],
      facing: ['When it works, this is the closest thing to proof in the game. It clears two players at once, unless the Spy was involved.'],
    },
  },
  slayer: {
    name: 'Slayer',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'Once per game, during the day, publicly choose a player: if they are the Demon, they die.',
    how: [
      'Say it out loud to the whole town. The storyteller resolves it on the spot.',
      'You get one shot, and a miss uses it up. The Recluse may register as the Demon and die.',
      'If you are drunk or poisoned, the shot fails even if you were right.',
    ],
    tips: {
      play: [
        'Wait for real evidence. A yes from the Fortune Teller makes a better target than a first-day guess.',
        'Do not wait forever. If you expect to die tonight or hang today, take the shot.',
        'A miss still helps. If the town trusts you, it learns that your target is probably not the Demon.',
      ],
      bluff: ['Anyone can claim the shot. Missing your own Demon in public makes them look innocent.'],
      facing: ['When a shot misses, ask who gains from it before you clear the target.'],
    },
  },
  soldier: {
    name: 'Soldier',
    team: 'townsfolk',
    wakes: 'never',
    ability: 'The Demon cannot kill you.',
    how: [
      'If the Demon attacks you at night, you survive. You are not told that it happened.',
      'You can still be executed, and a poisoned Soldier can be killed.',
    ],
    tips: {
      play: [
        'Look like a valuable target. Every attack on you is a kill the Demon does not get.',
        'After a night with no death, tell someone you trust. It helps the town work out what happened.',
        'If you live to the last few days you will look suspicious. Explain yourself before the final vote, not during it.',
      ],
      bluff: ['A favorite claim for the Demon, because it explains why they never die at night.'],
      facing: ['A night with no death supports the claim but does not prove it. A Monk, or a Demon who chose not to kill, looks the same.'],
    },
  },
  mayor: {
    name: 'Mayor',
    team: 'townsfolk',
    wakes: 'never',
    ability:
      'If only three players are alive and nobody is executed that day, your team wins. If you would die at night, another player might die instead.',
    how: [
      'If you are one of the last three alive, a day that ends without an execution is a win for good.',
      'If the Demon attacks you, the storyteller may let someone else die in your place.',
      'Neither part works while you are drunk or poisoned.',
    ],
    tips: {
      play: [
        'Your aim is to reach the last three alive and to be believed when you get there. Start building that trust early.',
        'Tell a few trusted players first. A Mayor who only speaks up on the last day sounds like the Demon.',
        'A strange death at night may have been meant for you.',
      ],
      bluff: ['In the last three, claiming Mayor asks the town not to execute anyone. If they listen, evil wins that night.'],
      facing: ['Believing the wrong Mayor on the last day loses the game. Check what they said and did on the days before.'],
    },
  },
  butler: {
    name: 'Butler',
    team: 'outsider',
    wakes: 'every',
    ability: 'Each night, choose another player: the next day, you may only vote when they are voting.',
    how: [
      'Your master must have their hand up, or have already voted on that nomination, before you can vote on it.',
      'You are trusted to follow the rule yourself. The storyteller will not announce it if you slip.',
      'The restriction ends when you die, so your dead vote is your own.',
    ],
    tips: {
      play: [
        'Choose someone you trust who votes often. A quiet master means a silent Butler.',
        'Tell the town what you are. It helps them count Outsiders and explains your voting.',
        'Pay attention to how your master votes. You have a reason to watch them that nobody will question.',
      ],
      bluff: ['A modest claim that explains away the votes you would rather not cast.'],
      facing: ['If the Butler keeps their hand down, ask who their master is before you read anything into it.'],
    },
  },
  drunk: {
    name: 'Drunk',
    team: 'outsider',
    wakes: 'never',
    ability: 'You do not know you are the Drunk. You think you are a Townsfolk, but your ability does not work.',
    how: [
      'The Drunk is given a Townsfolk character and believes it. The storyteller plays along by waking them, asking for choices and giving them information that may be wrong.',
      'The Drunk never copies a Townsfolk who is really in play. If two players claim the same character, at least one of them is lying.',
    ],
    tips: {
      play: [
        'Any Townsfolk could be the Drunk, including you. If your information clashes with everything else, consider it.',
        'Say your doubts out loud. A Drunk who admits it might be them does less damage than one who insists.',
      ],
      facing: [
        'Count the Outsiders. If one fewer is claimed than your table should have, the missing one may be a Drunk.',
        'Evil players like to blame the Drunk for information that was never real. Ask for the details first.',
      ],
    },
  },
  recluse: {
    name: 'Recluse',
    team: 'outsider',
    wakes: 'never',
    ability: 'You might register as evil, and as a Minion or the Demon, even when dead.',
    how: [
      'You are good and you win with good, but other abilities can mistake you for evil.',
      'You can raise a Chef or Empath number, appear to the Investigator, give the Fortune Teller a yes, show up as evil to the Undertaker, or die to the Slayer.',
    ],
    tips: {
      play: [
        'Tell the town early. Everyone needs to know which results you may have spoiled.',
        'Say who you could be affecting: an Empath sitting near you, or any suspect pair that includes you.',
        'Argue against being executed as a test. The Undertaker may see a Minion, and the town learns nothing.',
      ],
      bluff: ['Claiming Recluse explains away almost any evidence against you.'],
      facing: ['Check a Recluse claim against the number of Outsiders you expect before you accept it or dismiss it.'],
    },
  },
  saint: {
    name: 'Saint',
    team: 'outsider',
    wakes: 'never',
    ability: 'If you die by execution, your team loses.',
    how: [
      'Only execution counts. Dying at night does your team no harm.',
      'If you are poisoned when you are executed, the game goes on.',
    ],
    tips: {
      play: [
        'Say what you are before nominations start. A Saint who only speaks up on the gallows sounds like a liar.',
        'Convince two or three respected players early so they can speak for you.',
        'Dying at night is fine. The danger is gone, and the Demon spent a kill on you.',
      ],
      bluff: ['Popular with evil, because the threat stops people from testing it.'],
      facing: ['Do not execute a Saint claim on a hunch, and do not ignore it either. Use the Outsider count, the Librarian and the Fortune Teller first.'],
    },
  },
  poisoner: {
    name: 'Poisoner',
    team: 'minion',
    wakes: 'every',
    ability: 'Each night, choose a player: they are poisoned tonight and during the next day.',
    effect: {
      title: 'What poison does',
      points: [
        'The poisoned player’s ability stops working, for that night and the whole next day.',
        'Nobody tells them. They are still woken, asked to choose and given an answer, as if nothing were wrong.',
        'Anything they learn may be false. A poisoned Empath can be shown a 0 while sitting next to a Minion.',
        'Anything they do has no effect. A poisoned Monk protects nobody, and a poisoned Slayer cannot kill the Demon.',
        'Protection is gone as well. A poisoned Soldier can be killed at night.',
        'It wears off when the next night begins, or at once if the Poisoner dies.',
      ],
    },
    how: [
      'You wake before the other characters, so whoever you poison tonight is already affected when their turn comes.',
      'You can choose anyone, and you can choose the same player again.',
    ],
    tips: {
      play: [
        'The first night is your best one, because several characters only learn something then.',
        'After that, aim for characters who act every night: Fortune Teller, Empath, Undertaker.',
        'Poison the Monk or the Soldier on the night the Demon wants a guarded player dead.',
        'Leave the Saint alone when they are about to hang. A poisoned Saint does not lose the game for good.',
        'Move around. One player with three nights of nonsense tells the town you exist.',
      ],
      facing: [
        'When information conflicts, ask who evil had a reason to poison on that night.',
        'A Virgin or a Slayer whose ability fails may have been poisoned. Do not condemn them on that alone.',
      ],
    },
  },
  spy: {
    name: 'Spy',
    team: 'minion',
    wakes: 'every',
    ability:
      'Each night, you look at the Grimoire. You might register as good, and as a Townsfolk or an Outsider, even when dead.',
    how: [
      'You see every character and every reminder on the table, every night.',
      'Abilities that check you may see you as good. You can be vouched for by a Washerwoman, slip past an Empath or set off the Virgin.',
    ],
    tips: {
      play: [
        'Tell the Demon what matters first: who the Fortune Teller, the Undertaker and the Monk are, and who is drunk.',
        'Do not know too much in public. Information only the Spy could have is how Spies get caught.',
        'Claim a character you know nobody holds, and use the real setup to make it fit.',
      ],
      facing: [
        'If evil always kills the right person, assume there is a Spy and stop relying on secrets.',
        'A player confirmed by a single ability might still be the Spy in disguise.',
      ],
    },
  },
  scarletwoman: {
    name: 'Scarlet Woman',
    team: 'minion',
    wakes: 'never',
    ability: 'If the Demon dies while five or more players are alive, you become the Demon.',
    how: [
      'The dying Demon counts toward the five. You become the Imp and start killing the next night.',
      'If the Imp chooses itself at night with five or more alive, you are the Minion who takes over.',
      'If you are poisoned at that moment, nothing changes.',
    ],
    tips: {
      play: [
        'Be the most trustworthy person at the table. You only matter if you are alive when the Demon falls.',
        'Keep your distance from the Demon, so nobody looks at you after they are executed.',
        'Prepare a claim that still works later, one that explains why you keep surviving.',
      ],
      facing: [
        'If the game continues after you execute someone you were sure about, you may have been right. Ask who would have taken over.',
        'With four or fewer players alive, there is no takeover: killing the Demon ends the game.',
      ],
    },
  },
  baron: {
    name: 'Baron',
    team: 'minion',
    wakes: 'never',
    ability: 'Two extra Outsiders are in play, in place of two Townsfolk.',
    how: ['The change happens during setup, before anyone gets a character. After that you have no ability to use.'],
    tips: {
      play: [
        'Your work is done before the game starts, so spend the game lying.',
        'Claim to be an Outsider. The count is already strange, so one more barely stands out.',
        'Cast doubt on the real Outsiders. If the town never trusts the count, it never finds you.',
      ],
      facing: [
        'Count the Outsider claims. Two more than your table should have points to a Baron.',
        'When only one Minion is in play, proving the Baron also rules out a Poisoner, a Spy and a Scarlet Woman.',
      ],
    },
  },
  imp: {
    name: 'Imp',
    team: 'demon',
    wakes: 'others',
    ability:
      'Each night except the first, choose a player: they die. If you choose yourself, you die and a Minion becomes the Imp.',
    how: [
      'With seven or more players, the first night tells you who your Minions are and gives you three good characters that are not in play. They are safe to claim.',
      'You can attack a dead player if you want a night with no death.',
      'When you choose yourself, one of your living Minions becomes the new Imp.',
    ],
    tips: {
      play: [
        'Settle on a claim during the first night and start living it on the first day.',
        'Kill the players whose information keeps growing. Leave the ones the town already doubts.',
        'Passing the role to a Minion works best the night before the town catches you.',
        'Give your spare claims to your Minions as soon as you can talk.',
      ],
      facing: [
        'Look at who gains from each night’s death, and who has lived longer than they should have.',
        'There is only ever one living Demon. If good information pointed at someone who then died at night, the role may have moved.',
      ],
    },
  },
};

export const ROLES: Role[] = ROLE_IDS.map((id) => ({ id, ...ROLE_DATA[id] }));

const BY_ID = Object.fromEntries(ROLES.map((role) => [role.id, role])) as Record<RoleId, Role>;

export const roleOf = (id: RoleId): Role => BY_ID[id];
export const roleName = (id: RoleId): string => BY_ID[id].name;
export const teamOf = (id: RoleId): Team => BY_ID[id].team;
export const isEvilTeam = (team: Team): boolean => team === 'minion' || team === 'demon';
export const alignmentOf = (id: RoleId): Alignment => (isEvilTeam(teamOf(id)) ? 'evil' : 'good');

export const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

export const TEAM_LABEL: Record<Team, { one: string; many: string; about: string }> = {
  townsfolk: { one: 'Townsfolk', many: 'Townsfolk', about: 'Good characters with useful abilities.' },
  outsider: { one: 'Outsider', many: 'Outsiders', about: 'Good characters who make things harder for their own team.' },
  minion: { one: 'Minion', many: 'Minions', about: 'Evil characters who protect the Demon.' },
  demon: { one: 'Demon', many: 'Demon', about: 'The evil character the town has to kill.' },
};

const WAKES_LABEL: Record<Wakes, string> = {
  first: 'Wakes on the first night only',
  every: 'Wakes every night',
  others: 'Wakes every night except the first',
  death: 'Wakes only if killed at night',
  never: 'Does not wake at night',
};

/** With seven or more players the evil team also wakes on the first night to meet each other. */
export function wakesLabel(role: Role): string {
  if (role.team === 'demon') return 'Wakes on the first night to meet the Minions, then every night to kill';
  if (role.team === 'minion' && role.wakes === 'never') return 'Wakes on the first night to meet the Demon';
  return WAKES_LABEL[role.wakes];
}

/** Night order, checked against the publisher's night sheet. */
export const FIRST_NIGHT_ORDER: RoleId[] = [
  'poisoner',
  'washerwoman',
  'librarian',
  'investigator',
  'chef',
  'empath',
  'fortuneteller',
  'butler',
  'spy',
];

export const OTHER_NIGHT_ORDER: RoleId[] = [
  'poisoner',
  'monk',
  'scarletwoman',
  'imp',
  'ravenkeeper',
  'empath',
  'fortuneteller',
  'undertaker',
  'butler',
  'spy',
];
