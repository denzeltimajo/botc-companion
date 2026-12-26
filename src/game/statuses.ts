import type { RoleId } from './types';

/** What can be wrong with a player's ability. The ids are not those of characters: one of them is called the Drunk. */
export const STATUS_IDS = ['is-poisoned', 'is-drunk'] as const;
export type StatusId = (typeof STATUS_IDS)[number];

export interface Status {
  id: StatusId;
  name: string;
  /** Where it comes from. Without this character in the game, nobody can have it. */
  cause: RoleId;
  /** What it means for you, as short as an ability. */
  meaning: string;
  /** The rules behind it, always there. The character it comes from has a link to them, and does not repeat them. */
  effect: { title: string; points: string[] };
  /** Advice, which the storyteller can switch off. */
  tips: string[];
}

export const STATUSES: readonly Status[] = [
  {
    id: 'is-poisoned',
    name: 'Poisoned',
    cause: 'poisoner',
    meaning: 'Your ability does not work, tonight and during the next day. Nobody tells you.',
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
    tips: [
      'If one answer does not fit, you may have been poisoned that night. Your other answers can still be right.',
      'When somebody’s ability fails, they may be lying, or they may be poisoned. Ask who evil wanted to silence that night.',
    ],
  },
  {
    id: 'is-drunk',
    name: 'Drunk',
    cause: 'drunk',
    meaning: 'Your ability never works, but you think it does. Nobody tells you.',
    effect: {
      title: 'What being drunk does',
      points: [
        'The Drunk’s ability does not work, from the first night until the end of the game.',
        'Nobody tells them. They think they are a Townsfolk, and they are woken, asked to choose and given an answer, as if it were true.',
        'Anything they learn may be false. A Drunk who thinks they are the Empath can be shown a 0 while sitting next to a Minion.',
        'Anything they do has no effect. A Drunk who thinks they are the Monk protects nobody.',
        'It never wears off. Apart from that, it is the same as being poisoned.',
        'The Drunk is an Outsider, so they win with the good team.',
      ],
    },
    tips: [
      'If your answers are wrong night after night, you may be the Drunk. Say so early, and the town can leave your information out.',
      'Every Townsfolk could be the Drunk, so nobody can be completely sure of their own ability.',
    ],
  },
];

export const isStatus = (id: string): id is StatusId => (STATUS_IDS as readonly string[]).includes(id);
export const statusOf = (id: StatusId): Status => STATUSES.find((s) => s.id === id)!;

/** What this character does to somebody, or what is the matter with them. */
export const statusFrom = (role: RoleId): Status | undefined => STATUSES.find((s) => s.cause === role);

/** The ones that can happen with these characters. */
export const statusesWith = (roles: readonly RoleId[]): Status[] => STATUSES.filter((s) => roles.includes(s.cause));
