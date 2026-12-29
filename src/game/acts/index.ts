import type { RoleId } from '../types';
import type { Act } from './act';
import { BMR_ACTS } from './bmr';
import { EXP_ACTS } from './exp';
import { SNV_ACTS } from './snv';
import { TB_ACTS } from './tb';

/** Every character that has a turn at night, and what happens in it. */
const ACTS: Partial<Record<RoleId, Act>> = { ...TB_ACTS, ...BMR_ACTS, ...EXP_ACTS, ...SNV_ACTS };

export const actOf = (role: RoleId | null | undefined): Act | undefined => (role ? ACTS[role] : undefined);
export * from './act';
export { executedToday } from './tb';
