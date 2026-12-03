import type { OverlayRule } from '../../companion/src/App';
import { wikilyImageUrl } from './wikily-image-url.ts';

export const boardLimit = 10;
export const boardTones = { ember: 'Ember', rose: 'Pink', violet: 'Violet', blue: 'Blue', lime: 'Lime', gold: 'Gold' };
export type BoardTone = keyof typeof boardTones;
export type TileSettings = { id: string; artwork: string; tone?: BoardTone; useWikily?: boolean; wikilyUrl?: string };
export type BoardSettings = { columns: number; ruleIds: string[] | null; tiles: TileSettings[]; preferWikily?: boolean };
export type RewardTile = { trigger: string; badge: string; giftImage?: string; artwork: string; rewardImage?: string;
  title: string; detail: string; quantity?: number; tone: BoardTone };
export const defaultBoard: BoardSettings = { columns: 5, ruleIds: null, tiles: [] };
const tones = Object.keys(boardTones) as BoardTone[];
const playerIcons = new Map([
  ['launch', '🚀'], ['force-poop', '💩'], ['damage', '💥'], ['heal', '💚'], ['freeze', '🧊'], ['kill', '💀'],
  ['force-sleep', '💤'], ['live-ping', '📍'], ['random-buff', '✨'], ['clear-inventory', '🗑️'],
]);
const triggerBadges = { like: '❤️', follow: '⭐', 'super-fan': '👑' };
const catalogArtwork: [RegExp, string][] = [
  [/\bdodo\b/i, '🦤'], [/\b(?:rex|giga|raptor|carcha)/i, '🦖'], [/\b(?:ptera|argentavis|quetzal|bird)/i, '🦅'],
  [/\b(?:stone|flint|obsidian|metal|ore)\b/i, '🪨'], [/\b(?:crystal|element|gems?)\b/i, '💎'], [/\b(?:wood|thatch)\b/i, '🪵'],
  [/\b(?:meat|mutton|jerky)\b/i, '🍖'], [/\b(?:berry|berries|food|kibble)\b/i, '🍒'], [/\b(?:fish|salmon)\b/i, '🐟'],
  [/\b(?:armor|armour|shield|flak)\b/i, '🛡️'], [/\b(?:weapons?|sword|spear|gun)\b/i, '⚔️'],
  [/\b(?:structure|structures|wall|foundation|building)\b/i, '🧱'], [/\b(?:fiber|fibre|hide|leather)\b/i, '🧵'], [/\b(?:egg|eggs)\b/i, '🥚'],
];

function validTone(value: unknown): value is BoardTone {
  return typeof value === 'string' && tones.some(tone => tone === value);
}

function tikTokGiftImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && /^p\d+-webcast\.tiktokcdn\.com$/.test(url.hostname) &&
        !url.port && !url.username && !url.password && url.href.length <= 2048) return url.href;
  } catch { /* The trigger text can still be shown. */ }
}

export function parseBoardSettings(value: unknown): BoardSettings | null {
  if (!value || typeof value !== 'object') return null;
  const { columns, ruleIds, tiles, preferWikily } = value as Record<string, unknown>;
  if (typeof columns !== 'number' || ![2, 3, 4, 5].includes(columns) || !Array.isArray(tiles) || tiles.length > 100 ||
      (preferWikily !== undefined && typeof preferWikily !== 'boolean') ||
      (ruleIds !== null && (!Array.isArray(ruleIds) || ruleIds.length > boardLimit ||
        !ruleIds.every(id => typeof id === 'string' && id.length <= 160)))) return null;
  const checkedTiles: TileSettings[] = [];
  for (const row of tiles) {
    if (!row || typeof row.id !== 'string' || row.id.length > 160 || typeof row.artwork !== 'string' || row.artwork.length > 12 ||
        (row.tone !== undefined && !validTone(row.tone)) || (row.useWikily !== undefined && typeof row.useWikily !== 'boolean') ||
        (row.wikilyUrl !== undefined && (typeof row.wikilyUrl !== 'string' || row.wikilyUrl.length > 1024))) return null;
    checkedTiles.push({ id: row.id, artwork: row.artwork, tone: row.tone, useWikily: row.useWikily, wikilyUrl: row.wikilyUrl });
  }
  return { columns, ruleIds: ruleIds === null ? null : [...new Set<string>(ruleIds)], tiles: checkedTiles, preferWikily };
}

export function chosenBoardRules(rules: OverlayRule[], settings: BoardSettings) {
  const ids = settings.ruleIds === null ? null : new Set(settings.ruleIds);
  return rules.filter(rule => ids?.has(rule.id) ?? true).slice(0, boardLimit);
}

export function usesWikily(board: BoardSettings, tile?: TileSettings) {
  return tile?.useWikily ?? (Boolean(board.preferWikily) && !tile?.artwork.trim());
}

export function buildRewardTiles(rules: OverlayRule[], settings: BoardSettings, giftImages?: ReadonlyMap<string, string>,
  catalogImage?: (rule: OverlayRule) => string | undefined): RewardTile[] {
  const overrides = new Map(settings.tiles.map(tile => [tile.id, tile]));
  return rules.map((rule, index) => {
    const override = overrides.get(rule.id);
    const badge = rule.trigger === 'gift' ? '' : triggerBadges[rule.trigger];
    const giftImage = rule.trigger === 'gift' && rule.giftId ? tikTokGiftImage(giftImages?.get(rule.giftId)) : undefined;
    const artwork = rule.reward === 'kit' ? '🎒' : rule.reward === 'effect' ? playerIcons.get(rule.artworkHint) ?? '⚡'
      : catalogArtwork.find(([pattern]) => pattern.test(rule.artworkHint))?.[1] ?? (rule.reward === 'dinosaur' ? '🦕' : '📦');
    const rewardImage = usesWikily(settings, override)
      ? wikilyImageUrl(override?.wikilyUrl?.trim() || catalogImage?.(rule)) : undefined;
    return { trigger: rule.triggerLabel.slice(0, 42), badge, ...(giftImage && { giftImage }), title: rule.title.slice(0, 52), detail: rule.detail.slice(0, 42),
      artwork: override?.artwork.trim() || artwork, ...(rewardImage && { rewardImage }), quantity: rule.quantity, tone: override?.tone ?? tones[index % tones.length] };
  });
}

export function parseRewardTiles(value: unknown): RewardTile[] | null {
  if (!Array.isArray(value) || value.length > boardLimit) return null;
  const tiles: RewardTile[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object') return null;
    const { trigger, badge, giftImage, title, detail, artwork, rewardImage, quantity, tone } = row as Record<string, unknown>;
    if (typeof trigger !== 'string' || trigger.length > 42 || typeof badge !== 'string' || badge.length > 12 ||
        typeof title !== 'string' || title.length > 52 || typeof detail !== 'string' || detail.length > 42 ||
        typeof artwork !== 'string' || artwork.length > 12 || !validTone(tone) ||
        (quantity !== undefined && (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000))) return null;
    const image = tikTokGiftImage(giftImage);
    const art = wikilyImageUrl(rewardImage);
    tiles.push({ trigger, badge, ...(image && { giftImage: image }), title, detail, artwork, ...(art && { rewardImage: art }), quantity, tone });
  }
  return tiles;
}
