import type { OverlayRule } from '../../companion/src/App';
import { wikilyImageUrl } from './wikily-image-url.ts';

export const boardLimit = 10;
export const boardPageLimit = 10;
export const pageDuration = { min: 2, max: 60, initial: 10 };
export const portraitSize = { width: 1080, height: 1920 };
export const portraitEdges = ['left', 'right', 'top', 'bottom'] as const;
type PortraitEdge = typeof portraitEdges[number];
export type PortraitMargins = Record<PortraitEdge, number>;
export const defaultPortraitMargins: PortraitMargins = { left: 32, right: 32, top: 64, bottom: 64 };
export const portraitMarginLimits: PortraitMargins = { left: 200, right: 200, top: 360, bottom: 360 };
export const boardTones = { ember: 'Ember', rose: 'Pink', violet: 'Violet', blue: 'Blue', lime: 'Lime', gold: 'Gold' };
export type BoardTone = keyof typeof boardTones;
export const tileSliders = [
  { key: 'textScale', label: 'Reward text size', min: 60, max: 175, initial: 100 },
  { key: 'artworkScale', label: 'Reward artwork size', min: 50, max: 175, initial: 100 },
  { key: 'artworkX', label: 'Move artwork left or right', min: -25, max: 25, initial: 0 },
  { key: 'artworkY', label: 'Move artwork up or down', min: -25, max: 25, initial: 0 },
  { key: 'giftScale', label: 'Gift image size', min: 50, max: 150, initial: 100 },
] as const;
type TileLayout = Partial<Record<typeof tileSliders[number]['key'], number>> & { showGiftName?: boolean };
export type TileSettings = { id: string; artwork: string; tone?: BoardTone; useWikily?: boolean; wikilyUrl?: string; layout?: TileLayout };
export type BoardPageSettings = { id: string; ruleIds: string[] | null; seconds: number };
export type BoardSettings = { columns: number; pages: BoardPageSettings[]; tiles: TileSettings[]; preferWikily?: boolean;
  portrait?: { enabled: boolean; margins: PortraitMargins } };
export type RewardTile = { trigger: string; badge: string; giftImage?: string; artwork: string; rewardImage?: string;
  title: string; detail: string; quantity?: number; tone: BoardTone; layout?: TileLayout };
export const defaultBoard: BoardSettings = { columns: 5, pages: [{ id: 'first-page', ruleIds: null, seconds: pageDuration.initial }], tiles: [] };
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

function parseTileLayout(value: unknown): TileLayout | null {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = value as Record<string, unknown>;
  const layout: TileLayout = {};
  for (const { key, min, max, initial } of tileSliders) {
    const setting = fields[key];
    if (setting === undefined) continue;
    if (typeof setting !== 'number' || !Number.isInteger(setting) || setting < min || setting > max) return null;
    if (setting !== initial) layout[key] = setting;
  }
  if (fields.showGiftName !== undefined && typeof fields.showGiftName !== 'boolean') return null;
  if (fields.showGiftName === false) layout.showGiftName = false;
  return layout;
}

export function validPageDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= pageDuration.min && value <= pageDuration.max;
}

export function parsePortraitMargins(value: unknown): PortraitMargins | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = value as Record<string, unknown>;
  const margins = { ...defaultPortraitMargins };
  for (const edge of portraitEdges) {
    const margin = fields[edge];
    if (typeof margin !== 'number' || !Number.isInteger(margin) || margin < 0 || margin > portraitMarginLimits[edge]) return null;
    margins[edge] = margin;
  }
  return margins;
}

function parseBoardPage(value: unknown): BoardPageSettings | null {
  if (!value || typeof value !== 'object') return null;
  const { id, ruleIds, seconds } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !id || id.length > 160 || !validPageDuration(seconds) ||
      (ruleIds !== null && (!Array.isArray(ruleIds) || ruleIds.length > boardLimit ||
        !ruleIds.every(id => typeof id === 'string' && id.length <= 160)))) return null;
  return { id, ruleIds: ruleIds === null ? null : [...new Set<string>(ruleIds)], seconds };
}

export function parseBoardSettings(value: unknown): BoardSettings | null {
  if (!value || typeof value !== 'object') return null;
  const { columns, ruleIds, pages: storedPages, tiles, preferWikily, portrait: storedPortrait } = value as Record<string, unknown>;
  if (typeof columns !== 'number' || ![2, 3, 4, 5].includes(columns) || !Array.isArray(tiles) || tiles.length > boardLimit * boardPageLimit ||
      (preferWikily !== undefined && typeof preferWikily !== 'boolean')) return null;
  let portrait: BoardSettings['portrait'];
  if (storedPortrait !== undefined) {
    if (!storedPortrait || typeof storedPortrait !== 'object') return null;
    const { enabled, margins: rawMargins } = storedPortrait as Record<string, unknown>;
    const margins = parsePortraitMargins(rawMargins);
    if (typeof enabled !== 'boolean' || !margins) return null;
    portrait = { enabled, margins };
  }
  const pages: BoardPageSettings[] = [];
  const pageIds = new Set<string>();
  const rawPages = storedPages === undefined ? [{ ...defaultBoard.pages[0], ruleIds }] : storedPages;
  if (!Array.isArray(rawPages) || !rawPages.length || rawPages.length > boardPageLimit) return null;
  for (const rawPage of rawPages) {
    const page = parseBoardPage(rawPage);
    if (!page || pageIds.has(page.id)) return null;
    pageIds.add(page.id);
    pages.push(page);
  }
  const checkedTiles: TileSettings[] = [];
  for (const row of tiles) {
    if (!row || typeof row.id !== 'string' || row.id.length > 160 || typeof row.artwork !== 'string' || row.artwork.length > 12 ||
        (row.tone !== undefined && !validTone(row.tone)) || (row.useWikily !== undefined && typeof row.useWikily !== 'boolean') ||
        (row.wikilyUrl !== undefined && (typeof row.wikilyUrl !== 'string' || row.wikilyUrl.length > 1024))) return null;
    const layout = parseTileLayout(row.layout);
    if (!layout) return null;
    checkedTiles.push({ id: row.id, artwork: row.artwork, tone: row.tone, useWikily: row.useWikily, wikilyUrl: row.wikilyUrl,
      ...(Object.keys(layout).length && { layout }) });
  }
  return { columns, pages, tiles: checkedTiles, preferWikily, ...(portrait && { portrait }) };
}

export function chosenBoardRules(rules: OverlayRule[], page: BoardPageSettings) {
  const ids = page.ruleIds === null ? null : new Set(page.ruleIds);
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
    const { trigger } = rule;
    const isGift = trigger === 'gift';
    const badge = isGift ? '' : triggerBadges[trigger];
    const giftImage = isGift && rule.giftId ? tikTokGiftImage(giftImages?.get(rule.giftId)) : undefined;
    const layout = override?.layout && { ...override.layout };
    if (layout && !isGift) {
      delete layout.giftScale;
      delete layout.showGiftName;
    }
    const artwork = rule.reward === 'kit' ? '🎒' : rule.reward === 'effect' ? playerIcons.get(rule.artworkHint) ?? '⚡'
      : catalogArtwork.find(([pattern]) => pattern.test(rule.artworkHint))?.[1] ?? (rule.reward === 'dinosaur' ? '🦕' : '📦');
    const rewardImage = usesWikily(settings, override)
      ? wikilyImageUrl(override?.wikilyUrl?.trim() || catalogImage?.(rule)) : undefined;
    return { trigger: rule.triggerLabel.slice(0, 42), badge, ...(giftImage && { giftImage }), title: rule.title.slice(0, 52), detail: rule.detail.slice(0, 42),
      artwork: override?.artwork.trim() || artwork, ...(rewardImage && { rewardImage }), quantity: rule.quantity, tone: override?.tone ?? tones[index % tones.length],
      ...(layout && Object.keys(layout).length && { layout }) };
  });
}

export function parseRewardTiles(value: unknown): RewardTile[] | null {
  if (!Array.isArray(value) || value.length > boardLimit) return null;
  const tiles: RewardTile[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object') return null;
    const { trigger, badge, giftImage, title, detail, artwork, rewardImage, quantity, tone, layout: rawLayout } = row as Record<string, unknown>;
    if (typeof trigger !== 'string' || trigger.length > 42 || typeof badge !== 'string' || badge.length > 12 ||
        typeof title !== 'string' || title.length > 52 || typeof detail !== 'string' || detail.length > 42 ||
        typeof artwork !== 'string' || artwork.length > 12 || !validTone(tone) ||
        (quantity !== undefined && (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000))) return null;
    const image = tikTokGiftImage(giftImage);
    const art = wikilyImageUrl(rewardImage);
    const layout = parseTileLayout(rawLayout);
    if (!layout) return null;
    tiles.push({ trigger, badge, ...(image && { giftImage: image }), title, detail, artwork, ...(art && { rewardImage: art }), quantity, tone,
      ...(Object.keys(layout).length && { layout }) });
  }
  return tiles;
}
