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
  mode: 'banner' | 'alert'; title: string; subtitle: string; alertTitle: string; alertSubtitle: string; accent: string; color: string;
  opacity: number; scale: number; duration: number;
};
export type OverlayProject = { id: string; name: string; style: OverlayStyle };
export type SampleEvent = keyof typeof sampleEvents;
const exampleStyle: OverlayStyle = {
  template: 'frost', position: 'bottom-left', motion: 'slide', mode: 'banner', title: 'The Ice Pack', subtitle: 'ARK: Survival Ascended',
  alertTitle: '', alertSubtitle: '', accent: templates.frost.accent, color: '#f8fafc', opacity: 92, scale: 100, duration: 5,
};
export const starterOverlay: OverlayProject = { id: 'starter', name: 'Stream banner', style: exampleStyle };

const includesKey = <T extends object>(object: T, key: unknown): key is keyof T =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(object, key);
const colorPattern = /^#[\da-f]{6}$/i;
const boundedInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function parseOverlayStyle(value: unknown): OverlayStyle | null {
  if (!value || typeof value !== 'object') return null;
  const { template, position, motion, mode, title, subtitle, alertTitle = '', alertSubtitle = '',
    accent, color, opacity, scale, duration } = value as Record<string, unknown>;
  if (!includesKey(templates, template) || !includesKey(positions, position) || !includesKey(motions, motion) ||
      (mode !== 'banner' && mode !== 'alert') || typeof title !== 'string' || title.length > 70 ||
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
      const projects = stored.slice(0, 30).flatMap(entry => {
        if (typeof entry?.id !== 'string' || ids.has(entry.id) || typeof entry.name !== 'string' || entry.name.length > 48) return [];
        const style = parseOverlayStyle(entry.style);
        if (!style) return [];
        ids.add(entry.id);
        return [{ id: entry.id, name: entry.name, style }];
      });
      if (projects.length) return projects;
    }
  } catch { /* Use the starter when no saved workspace can be read. */ }
  return [starterOverlay];
}

export function getOverlayUrl(style: OverlayStyle, sample?: SampleEvent) {
  const url = new URL('/overlay/', window.location.origin);
  url.hash = new URLSearchParams({ v: '1', style: JSON.stringify(style), ...(sample && { test: sample }) }).toString();
  return url.href;
}

export function readOverlayHash(hash: string) {
  if (hash.length > 4096) return null;
  const query = new URLSearchParams(hash.slice(1));
  if (query.get('v') !== '1') return null;
  try {
    const style = parseOverlayStyle(JSON.parse(query.get('style') ?? 'null'));
    const sample = query.get('test');
    return style ? { style, sample: includesKey(sampleEvents, sample) ? sample : null } : null;
  } catch { return null; }
}
