import { deflateSync, Inflate } from 'fflate';
import { boardPageLimit, parseBoardSettings, parsePortraitMargins, parseRewardTiles, validPageDuration,
  type BoardSettings, type PortraitMargins, type RewardTile } from './reward-board-model.ts';

export const templates = {
  frost: { label: 'Frosted card', accent: '#67e8f9' },
  arcade: { label: 'Arcade', accent: '#facc15' },
  lower: { label: 'Lower third', accent: '#34d399' },
};
export const positions = {
  'top-left': 'Top left', 'top-center': 'Top center', 'top-right': 'Top right',
  center: 'Center', 'bottom-left': 'Bottom left', 'bottom-center': 'Bottom center', 'bottom-right': 'Bottom right',
};
export const motions = { fade: 'Fade', slide: 'Slide', pop: 'Pop', none: 'None' };
export const sampleEvents = {
  gift: { label: 'Gift', title: 'River sent a Rose', subtitle: 'Reward: 5 Stone' },
  likes: { label: '25 likes', title: '25 likes reached', subtitle: 'Reward: 25 Stone' },
  follow: { label: 'New follower', title: 'River followed', subtitle: 'Welcome to the stream' },
  subscribe: { label: 'Super Fan', title: 'River became a Super Fan', subtitle: 'Thanks for the support' },
};

export type OverlayStyle = {
  template: keyof typeof templates; position: keyof typeof positions; motion: keyof typeof motions;
  mode: 'banner' | 'alert' | 'board'; title: string; subtitle: string; alertTitle: string; alertSubtitle: string; accent: string; color: string;
  opacity: number; scale: number; duration: number;
};
export type OverlayProject = { id: string; name: string; style: OverlayStyle; board?: BoardSettings; sourceRevision?: string };
type RewardBoardGrid = { position: OverlayStyle['position']; scale: number; columns: number; portraitMargins?: PortraitMargins };
export type RewardBoard = RewardBoardGrid & { tiles: RewardTile[] };
export type RewardBoardRotation = RewardBoardGrid & { pages: { seconds: number; tiles: RewardTile[] }[] };
export type SampleEvent = keyof typeof sampleEvents;
export const overlayProjectLimit = 30;
const exampleStyle: OverlayStyle = {
  template: 'frost', position: 'bottom-left', motion: 'slide', mode: 'banner', title: 'The Ice Pack', subtitle: 'ARK: Survival Ascended',
  alertTitle: '', alertSubtitle: '', accent: templates.frost.accent, color: '#f8fafc', opacity: 92, scale: 100, duration: 5,
};
export const starterOverlay: OverlayProject = { id: 'starter', name: 'Stream banner', style: exampleStyle };
export const starterRewardBoard: OverlayProject = { id: 'starter-board', name: 'Reward board',
  style: { ...exampleStyle, mode: 'board', position: 'center' } };

const includesKey = <T extends object>(object: T, key: unknown): key is keyof T =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(object, key);
const colorPattern = /^#[\da-f]{6}$/i;
const revisionPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const boundedInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function parseOverlayStyle(value: unknown): OverlayStyle | null {
  if (!value || typeof value !== 'object') return null;
  const { template, position, motion, mode, title, subtitle, alertTitle = '', alertSubtitle = '',
    accent, color, opacity, scale, duration } = value as Record<string, unknown>;
  if (!includesKey(templates, template) || !includesKey(positions, position) || !includesKey(motions, motion) ||
      (mode !== 'banner' && mode !== 'alert' && mode !== 'board') || typeof title !== 'string' || title.length > 70 ||
      typeof subtitle !== 'string' || subtitle.length > 100 || typeof alertTitle !== 'string' || alertTitle.length > 70 ||
      typeof alertSubtitle !== 'string' || alertSubtitle.length > 100 || typeof accent !== 'string' || !colorPattern.test(accent) ||
      typeof color !== 'string' || !colorPattern.test(color) || !boundedInteger(opacity, 0, 100) ||
      !boundedInteger(scale, 60, 150) || !boundedInteger(duration, 2, 15)) return null;
  return { template, position, motion, mode, title, subtitle, alertTitle, alertSubtitle, accent, color, opacity, scale, duration };
}

export function loadOverlayProjects(storageKey: string): OverlayProject[] {
  try {
    const stored: OverlayProject[] = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    const ids = new Set<string>();
    if (Array.isArray(stored)) {
      const projects = stored.slice(0, overlayProjectLimit).flatMap(entry => {
        const project = parseOverlayProject(entry);
        if (!project || ids.has(project.id)) return [];
        ids.add(project.id);
        return [project];
      });
      if (projects.length) return projects;
    }
  } catch { /* Use the starter when no saved workspace can be read. */ }
  return [starterRewardBoard];
}

export function parseOverlayProject(value: unknown): OverlayProject | null {
  if (!value || typeof value !== 'object') return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.id !== 'string' || !entry.id || entry.id.length > 160 ||
      typeof entry.name !== 'string' || entry.name.length > 48) return null;
  const style = parseOverlayStyle(entry.style);
  if (!style) return null;
  const board = parseBoardSettings(entry.board) ?? undefined;
  const sourceRevision = isOverlayUUID(entry.sourceRevision) ? entry.sourceRevision : undefined;
  return { id: entry.id, name: entry.name, style, board, sourceRevision };
}

export function isOverlayUUID(value: unknown): value is string {
  return typeof value === 'string' && revisionPattern.test(value);
}

function createSourceUrl(origin: string, revision?: string) {
  const url = new URL('/overlay/', origin);
  // A new query string loads a new document while the fragment keeps the overlay settings.
  if (revision) url.searchParams.set('rev', revision);
  return url;
}

export function getPublishedOverlayUrl(id: string, revision?: string) {
  const url = createSourceUrl(window.location.origin, revision);
  url.hash = new URLSearchParams({ published: id }).toString();
  return url.href;
}

export function getOverlayUrl(style: OverlayStyle, sample?: SampleEvent, revision?: string) {
  const url = createSourceUrl(window.location.origin, revision);
  url.hash = new URLSearchParams({ v: '1', style: JSON.stringify(style), ...(sample && { test: sample }) }).toString();
  return url.href;
}

export function getRewardBoardUrl(board: RewardBoard, origin = window.location.origin, revision?: string) {
  const url = createSourceUrl(origin, revision);
  url.hash = new URLSearchParams({ v: '2', board: encodeBoardBytes(new TextEncoder().encode(JSON.stringify(board))) }).toString();
  return url.href;
}

const rotationUrlLimit = 32767;
const rotationByteLimit = 512 * 1024;

function encodeBoardBytes(bytes: Uint8Array) {
  let text = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    text += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getRewardBoardRotationUrl(rotation: RewardBoardRotation, origin = window.location.origin, revision?: string) {
  const url = createSourceUrl(origin, revision);
  const bytes = new TextEncoder().encode(JSON.stringify(rotation));
  if (bytes.length > rotationByteLimit) return '';
  url.hash = new URLSearchParams({ v: '3', board: encodeBoardBytes(deflateSync(bytes)) }).toString();
  return url.href.length <= rotationUrlLimit ? url.href : '';
}

function expandBoardBytes(compressed: Uint8Array) {
  const output = new Uint8Array(rotationByteLimit);
  let length = 0;
  const inflater = new Inflate(chunk => {
    output.set(chunk, length);
    length += chunk.length;
  });
  // Bound the output even when a short, untrusted fragment expands heavily.
  for (let offset = 0; offset < compressed.length; offset += 1024) {
    inflater.push(compressed.subarray(offset, offset + 1024), offset + 1024 >= compressed.length);
  }
  return output.subarray(0, length);
}

function parseRewardBoardGrid(fields: Record<string, unknown>): RewardBoardGrid | null {
  const { position, scale, columns, portraitMargins: rawMargins } = fields;
  if (!includesKey(positions, position) || !boundedInteger(scale, 60, 150) || !boundedInteger(columns, 2, 5)) return null;
  if (rawMargins === undefined) return { position, scale, columns };
  const portraitMargins = parsePortraitMargins(rawMargins);
  return portraitMargins && { position, scale, columns, portraitMargins };
}

function parseRewardBoard(value: unknown): RewardBoard | null {
  if (!value || typeof value !== 'object') return null;
  const fields = value as Record<string, unknown>;
  const grid = parseRewardBoardGrid(fields);
  const tiles = parseRewardTiles(fields.tiles);
  return grid && tiles ? { ...grid, tiles } : null;
}

function parseRewardBoardRotation(value: unknown): RewardBoardRotation | null {
  if (!value || typeof value !== 'object') return null;
  const fields = value as Record<string, unknown>;
  const grid = parseRewardBoardGrid(fields);
  if (!grid || !Array.isArray(fields.pages) || fields.pages.length < 2 || fields.pages.length > boardPageLimit) return null;
  const pages: RewardBoardRotation['pages'] = [];
  for (const page of fields.pages) {
    if (!page || typeof page !== 'object' || !validPageDuration(page.seconds)) return null;
    const tiles = parseRewardTiles(page.tiles);
    if (!tiles?.length) return null;
    pages.push({ seconds: page.seconds, tiles });
  }
  return { ...grid, pages };
}

export function readOverlayHash(hash: string) {
  if (hash.length > 46000) return null;
  const query = new URLSearchParams(hash.slice(1));
  const version = query.get('v');
  try {
    if (version === '2' || version === '3') {
      const encoded = query.get('board');
      if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded) || (version === '3' && hash.length > rotationUrlLimit)) return null;
      const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
      if (version === '3') {
        const rotation = parseRewardBoardRotation(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(expandBoardBytes(bytes))));
        return rotation ? { rotation } : null;
      }
      const board = parseRewardBoard(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
      return board ? { board } : null;
    }
    if (version !== '1' || hash.length > 4096) return null;
    const style = parseOverlayStyle(JSON.parse(query.get('style') ?? 'null'));
    const sample = query.get('test');
    return style && style.mode !== 'board' ? { style, sample: includesKey(sampleEvents, sample) ? sample : null } : null;
  } catch { return null; }
}
