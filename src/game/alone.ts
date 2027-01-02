import { linesFor, roleOf, wakesLabel } from './roles';
import { statusFrom, type StatusId } from './statuses';
import type { RoleId } from './types';

/**
 * Players read about their own character right after they have learned it, before they have seen the guide. Nobody else is on
 * that page, so a sentence that names another character would only raise questions. On the left is the sentence in the guide,
 * and on the right what is left of it on its own.
 */
export const WITHOUT_NAMES: Record<string, string> = {
  // Washerwoman
  'The Spy can register as a Townsfolk, so once in a while the match you find is the Spy.': 'Once in a while the match is an evil player who passes for a Townsfolk.',
  // Librarian
  'The Drunk counts. If you are shown the Drunk, one of those two players believes they are a Townsfolk and is wrong.':
    'One kind of Outsider does not know it. You can be shown them as well: they believe they are a Townsfolk, and are wrong.',
  'The Spy can register as an Outsider.': 'Once in a while the match is an evil player who passes for an Outsider.',
  'If you are shown the Drunk, tell both players. One of them has information nobody can rely on, and knowing which one can decide the game.':
    'If you are shown an Outsider who does not know it, tell both players. One of them has information nobody can rely on, and knowing which one can decide the game.',
  'Count Outsider claims against the number expected for your table. Two too many points to a Baron.':
    'Count how many players claim to be Outsiders, and compare it with the number expected for your table.',
  // Investigator
  'The Recluse can register as a Minion, so both of your suspects may turn out to be good.':
    'Once in a while it is a good player who passes for a Minion, so both of your suspects may turn out to be good.',
  'Which Minion you saw matters too. A Poisoner means someone has wrong information. A Baron means two extra Outsiders. A Spy means evil knows every character. A Scarlet Woman means the Demon may have a replacement.':
    'Which Minion you saw matters too. The guide says what they can do.',
  'Which Minion you saw matters too. With a Baron, expect both a Klutz and a Drunk. With a Scarlet Woman, the Demon may have a replacement.':
    'Which Minion you saw matters too. The guide says what they can do.',
  'Ask whether either suspect is the Recluse before you push for an execution.':
    'Before you push for an execution, ask both suspects who they are. One of them may be a good player who passes for a Minion.',
  // Chef
  'The Recluse can add to the count, and the Spy can hide from it.': 'Once in a while somebody passes for the other side. That makes the number too high or too low.',
  // Empath
  'The Recluse may count as evil, and the Spy may count as good.': 'Once in a while somebody passes for the other side: a good player may count as evil, and an evil one as good.',
  // Fortune Teller
  'The Recluse may also show up as the Demon.': 'Once in a while another good player passes for the Demon as well.',
  'Write down every pair and every answer. The Imp can pass the Demon role to a Minion, so an old no can go out of date.':
    'Write down every pair and every answer. A Minion can become the Demon during the game, so an old no can go out of date.',
  // Undertaker
  'You see the real character: an executed Drunk shows up as the Drunk. The Recluse and the Spy can show up as something they are not.':
    'You see who they really were, even if they were wrong about it themselves. Only a few characters can show up as something they are not.',
  'Stay alive. Pretend to be someone whose job is finished, like a Chef or a Washerwoman.': 'Stay alive. Pretend to be someone whose job was finished after the first night.',
  // Monk
  'A night without a death might be your work. It might also be a Soldier, a poisoned Imp, or an Imp who attacked a dead player on purpose.':
    'A night without a death might be your work. The Demon may also have attacked somebody they cannot kill, or a dead player on purpose.',
  // Ravenkeeper
  'You can choose anyone, alive or dead. The Recluse and the Spy can show up as something they are not.':
    'You can choose anyone, alive or dead. Only a few characters can show up as something they are not.',
  'You want to be attacked. Act like a character worth killing, such as the Fortune Teller or the Undertaker.':
    'You want to be attacked. Act like a character worth killing, one who learns something every night.',
  // Virgin
  'If you are poisoned at that moment, nothing happens and the ability is still spent. The Spy can register as a Townsfolk.':
    'If you are poisoned at that moment, nothing happens and the ability is still spent. Once in a while an evil player passes for a Townsfolk, and dies.',
  'Come out early and ask a Townsfolk whose job is done, such as a Chef or a Washerwoman, to nominate you. If they die, the town can trust you both.':
    'Come out early and ask a Townsfolk whose job is done to nominate you. If they die, the town can trust you both.',
  // Slayer
  'You get one shot, and a miss uses it up. The Recluse may register as the Demon and die.':
    'You get one shot, and a miss uses it up. Once in a while a good player passes for the Demon, and dies.',
  'Wait for real evidence. A yes from the Fortune Teller makes a better target than a first-day guess.':
    'Wait for real evidence. Whoever learns something at night can give you a better target than a first-day guess.',
  // Recluse
  'You can raise a Chef or Empath number, appear to the Investigator, give the Fortune Teller a yes, show up as evil to the Undertaker, or die to the Slayer.':
    'Whoever learns something about you may be told that you are evil, a Minion or even the Demon. An ability that only kills the Demon may kill you.',
  'Say who you could be affecting: an Empath sitting near you, or any suspect pair that includes you.':
    'Say who you could be affecting: anybody near you who counts evil neighbors, or any suspect pair that includes you.',
  'Argue against being executed as a test. The Undertaker may see a Minion, and the town learns nothing.':
    'Argue against being executed as a test. Whoever looks up your character afterward may see a Minion, and the town learns nothing.',
  // Poisoner
  'After that, aim for characters who act every night: Fortune Teller, Empath, Undertaker.': 'After that, aim for characters who learn something every night.',
  'Poison the Monk or the Soldier on the night the Demon wants a guarded player dead.':
    'If somebody is guarded, poison whoever guards them on the night the Demon wants them dead.',
  'Leave the Saint alone when they are about to hang. A poisoned Saint does not lose the game for good.':
    'If somebody’s execution would lose the game for good, leave them alone when they are about to hang. While they are poisoned, it does not.',
  // Spy
  'Abilities that check you may see you as good. You can be vouched for by a Washerwoman, slip past an Empath or set off the Virgin.':
    'Abilities that check you may see you as good. So good players may vouch for you without knowing better.',
  'Tell the Demon what matters first: who the Fortune Teller, the Undertaker and the Monk are, and who is drunk.':
    'Tell the Demon what matters first: who learns something every night, who guards others, and who is drunk.',
  // Scarlet Woman
  'The dying Demon counts toward the five. You become the Imp and start killing the next night.':
    'The dying Demon counts toward the five. You become the same Demon and start killing the next night.',
  'If the Imp chooses itself at night with five or more alive, you are the Minion who takes over.':
    'If the Demon kills themselves at night with five or more alive, you are the Minion who takes over.',
  // Exorcist
  'It only stops the Demon. Others can still kill, and somebody the Pukka poisoned the night before still dies.':
    'It only stops the Demon, and only for this night. Others can still kill, and so can something the Demon did the night before.',
  // Gambler
  'Somebody who is mistaken about themselves, such as the Lunatic, counts as what they really are.': 'Somebody who is mistaken about themselves counts as what they really are.',
  // Pacifist
  'Others can survive an execution as well, such as a Sailor, a Fool, or whoever the Devil’s Advocate has chosen.':
    'Others can survive an execution as well, because of their own ability or somebody else’s.',
  // Assassin
  'It works on a Sailor, on a Fool, and on anybody the Innkeeper or the Tea Lady protects.': 'It works on players who could not die otherwise, and on anybody who is protected.',
  'If there may be a Gossip or a Tinker, your extra death is easy to explain.': 'Some good characters bring about a death as well, so your extra death may be easy to explain.',
  // Pukka
  'If the Exorcist stops you, you do not choose, but the player you chose before still dies.':
    'If somebody’s ability stops you for a night, you do not choose, but the player you chose before still dies.',
  // Po
  'If the Exorcist stops you, that does not count as choosing nobody.': 'If somebody’s ability stops you for a night, that does not count as choosing nobody.',
  // Po and Mastermind
  'Have an explanation for the quiet night: an Innkeeper, an Exorcist, a Sailor.':
    'Have an explanation for the quiet night: somebody may have been protected, or the Demon may have been stopped.',
  // Dreamer
  'The Recluse and the Spy can show up as something they are not.': 'Only a few characters can show up as something they are not.',
  // Ogre
  'If you choose the Recluse, you may become evil. Only in that case, you are told.':
    'Once in a while a good player passes for an evil one. If you choose them, you may become evil. Only in that case, you are told.',
  // Clockmaker
  'The Recluse may pass for a Minion, and the Spy for somebody good.':
    'Once in a while a good player passes for a Minion, or a Minion for somebody good. Then you have counted to somebody else.',
  // Chambermaid
  'Check what people claim. An Innkeeper is woken every night except the first. A Minstrel never is.':
    'Check what people claim. Some characters are woken every night, some only on the first, and some never.',
  'Check what people claim. An Empath is woken every night, but a Clockmaker only on the first. An Artist never is.':
    'Check what people claim. Some characters are woken every night, some only on the first, and some never.',
  'The first night is different from all others. Exorcists, Gamblers and most Demons sleep through it.':
    'The first night is different from all others. Some characters and most Demons sleep through it.',
  // Gossip
  'Keep it short and exact, such as “Ana is evil” or “The Demon is a Po”.': 'Keep it short and exact, such as “Ana is evil” or “Ben is a Minion”.',
  // Godfather
  'Tell the Demon who the Goon is, so that they leave them alone.': 'Look up in the guide what your Outsiders can do. The Demon had better leave some of them alone.',
  // Devil’s Advocate
  'Choose a good player now and then. A Sailor or a Fool who survives looks no different from your Demon.':
    'Choose a good player now and then. Some of them could have survived without you, so nobody can tell the difference.',
};

/** In the guide these are a page of their own. Here one sentence has to do. */
const MEANS: Record<StatusId, string> = {
  'is-poisoned': 'While somebody is poisoned, their ability does not work. What they learn may be false, what they do has no effect, and nobody tells them.',
  'is-drunk': 'While somebody is drunk, their ability does not work. What they learn may be false, what they do has no effect, and nobody tells them.',
};

/** Everything the guide says to somebody who has this character, in words that need nobody else. What it says to all the others is not in here. */
export function ownWords(id: RoleId, listed: readonly RoleId[]): { wakes: string; how: string[]; play: string[] } {
  const role = roleOf(id);
  // Two sentences in the guide can come down to the same one here.
  const words = (lines: readonly string[] | undefined) => [...new Set(linesFor([...listed, id], lines).map((line) => WITHOUT_NAMES[line] ?? line))];
  const status = statusFrom(id);
  return { wakes: wakesLabel(role), how: [...words(role.how), ...(status ? [MEANS[status.id]] : [])], play: words(role.tips.play) };
}
