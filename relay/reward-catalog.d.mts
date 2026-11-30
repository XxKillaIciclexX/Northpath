import type { PlayerEffect } from './player-effects.mjs';
export type HostedReward = {
  id: string;
  label: string;
  category: string;
  item?: { catalogId: string; name: string; category: string; blueprint: string };
  creature?: string;
  creatureName?: string;
  contentPack?: string;
  tamed?: boolean;
  effect?: PlayerEffect;
};
export const defaultItemQuantity: number;
export const maxItemQuantity: number;
export const defaultDinosaurLevel: number;
export const maxDinosaurLevel: number;
export const rewardCatalog: HostedReward[];
export const rewardsById: Map<string, HostedReward>;
export function hostedEffectReward(id: string): { effectId: string; value?: number | 'all'; label: string; detail: string } | undefined;
