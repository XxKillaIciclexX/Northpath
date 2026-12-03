export type PlayerEffect = {
  id: string;
  label: string;
  parameter?: { unit: string; min: number; max: number; defaultValue?: number; allowAll?: boolean };
};
export const playerEffects: readonly PlayerEffect[];
export const maxEffectAnnouncementLength: number;
export function validEffectAnnouncement(value: unknown): value is string;
export function validEffectAnnouncementTemplate(value: unknown): value is string;
export function describePlayerEffect(effectId: string, value?: number | 'all'): { label: string; detail: string };
export function buildPlayerEffectCommand(input: { effectId: string; value?: number | 'all'; playerId: string }): string;
export function buildEffectAnnouncementCommand(input: { message: string; playerId: string }): string;
