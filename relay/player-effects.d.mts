export type PlayerEffect = {
  id: string;
  label: string;
  parameter?: { unit: string; min: number; max: number; defaultValue?: number; allowAll?: boolean };
};
export const playerEffects: readonly PlayerEffect[];
export function describePlayerEffect(effectId: string, value?: number | 'all'): { label: string; detail: string };
export function buildPlayerEffectCommand(input: { effectId: string; value?: number | 'all'; playerId: string }): string;
