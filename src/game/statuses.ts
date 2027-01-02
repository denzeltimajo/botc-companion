import { TB_IDS, type RoleId } from './types';

/** What can be wrong with a player's ability. The ids are not those of characters: one of them is called the Drunk. */
export const STATUS_IDS = ['is-poisoned', 'is-drunk'] as const;
export type StatusId = (typeof STATUS_IDS)[number];

/** A status in the words that fit the characters of this game. */
export interface Status {
  id: StatusId;
  name: string;
  /** What it means for you, as short as an ability. */
  meaning: string;
  /** The rules behind it, always there. The characters it comes from have a link to them, and do not repeat them. */
  effect: { title: string; points: string[] };
  /** Advice, which the storyteller can switch off. */
  tips: string[];
}

/** Who can bring it about. Without any of these characters in the game, nobody can have it. */
const CAUSES: Record<StatusId, readonly RoleId[]> = {
  'is-poisoned': ['poisoner', 'pukka'],
  'is-drunk': ['drunk', 'sailor', 'innkeeper', 'courtier', 'minstrel', 'goon', 'philosopher'],
};

const NAMES: Record<StatusId, { name: string; title: string }> = {
  'is-poisoned': { name: 'Poisoned', title: 'What poison does' },
  'is-drunk': { name: 'Drunk', title: 'What being drunk does' },
};

export const isStatus = (id: string): id is StatusId => (STATUS_IDS as readonly string[]).includes(id);

/** What this character does to somebody, or what is the matter with them. */
export const statusFrom = (role: RoleId): { id: StatusId; title: string } | undefined => {
  const id = STATUS_IDS.find((s) => CAUSES[s].includes(role));
  return id && { id, title: NAMES[id].title };
};

/** The ones that can happen with these characters. */
export const statusesWith = (listed: readonly RoleId[]): StatusId[] => STATUS_IDS.filter((id) => CAUSES[id].some((role) => listed.includes(role)));

/** The first of these sentences that is about somebody on the list. */
const first = (listed: readonly RoleId[], ...lines: Array<[RoleId, string]>): string => lines.find(([role]) => listed.includes(role))?.[1] ?? '';

/** How long it lasts depends on who it comes from. */
const LASTS: Partial<Record<RoleId, string>> = {
  poisoner: 'From the Poisoner, it lasts for that night and the whole next day, or until the Poisoner dies.',
  pukka: 'From the Pukka, it lasts until the player dies of it the night after, or until the Pukka dies.',
  drunk: 'The Drunk is drunk from the first night until the end of the game, and thinks they are a Townsfolk.',
  sailor: 'From the Sailor, it lasts until the next evening. It is either the Sailor or the player they chose.',
  innkeeper: 'From the Innkeeper, it lasts until the next evening. It is one of the two players they protect.',
  courtier: 'From the Courtier, it lasts for three nights and three days. It is whoever has the character they chose.',
  minstrel: 'From the Minstrel, it lasts until the next evening. It is everybody else, after a Minion was executed.',
  goon: 'From the Goon, it lasts until the next evening. It is the first player who chose the Goon that night.',
  philosopher: 'From the Philosopher, it lasts until the Philosopher dies, or is drunk or poisoned themselves. It is whoever has the character they chose.',
};

export function statusOf(id: StatusId, listed: readonly RoleId[] = TB_IDS): Status {
  const { name, title } = NAMES[id];
  const causes = CAUSES[id].filter((role) => listed.includes(role));
  const only = (role: RoleId) => causes.length === 1 && causes[0] === role;
  const adjective = id === 'is-poisoned' ? 'poisoned' : 'drunk';

  const learns = first(
    listed,
    ['empath', `A ${adjective} Empath can be shown a 0 while sitting next to a Minion.`],
    ['chambermaid', `A ${adjective} Chambermaid can be shown a 2 although nobody was woken.`],
    ['chef', `A ${adjective} Chef can be shown a 0 although two Minions sit side by side.`],
  );
  const does = first(
    listed,
    ['innkeeper', `A ${adjective} Innkeeper protects nobody, and a ${adjective} Demon kills nobody.`],
    ['monk', `A ${adjective} Monk protects nobody${listed.includes('slayer') ? `, and a ${adjective} Slayer cannot kill the Demon` : ''}.`],
  );
  const safe = first(
    listed,
    ['sailor', `A ${adjective} Sailor can die like anybody else.`],
    ['soldier', `A ${adjective} Soldier can be killed at night.`],
    ['fool', `A ${adjective} Fool dies the first time.`],
  );

  if (id === 'is-poisoned' && (only('poisoner') || causes.length === 0))
    return {
      id,
      name,
      meaning: 'Your ability does not work, tonight and during the next day. Nobody tells you.',
      effect: {
        title,
        points: [
          'The poisoned player’s ability stops working, for that night and the whole next day.',
          'Nobody tells them. They are still woken, asked to choose and given an answer, as if nothing were wrong.',
          `Anything they learn may be false. ${learns}`.trim(),
          `Anything they do has no effect. ${does}`.trim(),
          `Protection is gone as well. ${safe}`.trim(),
          'It wears off when the next night begins, or at once if the Poisoner dies.',
        ],
      },
      tips: [
        'If one answer does not fit, you may have been poisoned that night. Your other answers can still be right.',
        'When somebody’s ability fails, they may be lying, or they may be poisoned. Ask who evil wanted to silence that night.',
      ],
    };

  if (id === 'is-drunk' && (only('drunk') || causes.length === 0))
    return {
      id,
      name,
      meaning: 'Your ability never works, but you think it does. Nobody tells you.',
      effect: {
        title,
        points: [
          'The Drunk’s ability does not work, from the first night until the end of the game.',
          'Nobody tells them. They think they are a Townsfolk, and they are woken, asked to choose and given an answer, as if it were true.',
          `Anything they learn may be false. ${first(listed, ['empath', 'A Drunk who thinks they are the Empath can be shown a 0 while sitting next to a Minion.'], ['chef', 'A Drunk who thinks they are the Chef can be shown any number.'], ['chambermaid', 'A Drunk who thinks they are the Chambermaid can be shown any number.'])}`.trim(),
          `Anything they do has no effect. ${first(listed, ['monk', 'A Drunk who thinks they are the Monk protects nobody.'], ['innkeeper', 'A Drunk who thinks they are the Innkeeper protects nobody.'])}`.trim(),
          'It never wears off. Apart from that, it is the same as being poisoned.',
          'The Drunk is an Outsider, so they win with the good team.',
        ],
      },
      tips: [
        'If your answers are wrong night after night, you may be the Drunk. Say so early, and the town can leave your information out.',
        'Every Townsfolk could be the Drunk, so nobody can be completely sure of their own ability.',
      ],
    };

  return {
    id,
    name,
    meaning: only('pukka') ? 'Your ability does not work, and you die the night after. Nobody tells you.' : 'Your ability does not work for some time. Nobody tells you.',
    effect: {
      title,
      points: [
        `A ${adjective} player’s ability does not work. ${id === 'is-poisoned' ? 'Being drunk' : 'Being poisoned'} is the same thing by another name.`,
        'Nobody tells them. They are still woken, asked to choose and given an answer, as if nothing were wrong.',
        `Anything they learn may be false. ${learns}`.trim(),
        `Anything they do has no effect. ${does}`.trim(),
        `Protection is gone as well. ${safe}`.trim(),
        ...causes.map((role) => LASTS[role]!),
      ],
    },
    tips:
      id === 'is-poisoned'
        ? [
            'If one answer does not fit, you may have been poisoned that night. Your other answers can still be right.',
            `When somebody dies, ask what they learned in the ${listed.includes('pukka') ? 'night before. They may have been poisoned by then.' : 'last nights.'}`,
          ]
        : [
            'If an answer does not fit, you may have been drunk that night. Ask who could have caused it before you call anybody a liar.',
            'It can hit the Demon as well. A night without a death may simply mean that the Demon was drunk.',
          ],
  };
}
