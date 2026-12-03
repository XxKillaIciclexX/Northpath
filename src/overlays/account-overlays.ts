import type { SupabaseClient } from '@supabase/supabase-js';
import type { OverlayRule } from '../../companion/src/App';
import { isOverlayUUID, overlayProjectLimit, parseOverlayProject, readOverlayHash, type OverlayProject } from './model.ts';

export type AccountOverlayDraft = { version: 1; project: OverlayProject; rules: OverlayRule[]; region: string };
export type AccountOverlay = { draft: AccountOverlayDraft; revision: string; publicId: string; publishedHash: string | null };

const stringWithin = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit;
const conflict = 'This overlay changed on another device. Reopen Overlay Builder to load the latest saved version.';

export function parseAccountOverlayDraft(value: unknown): AccountOverlayDraft | null {
  if (!value || typeof value !== 'object') return null;
  const draft = value as Record<string, unknown>;
  const project = parseOverlayProject(draft.project);
  if (!project || draft.version !== 1 || !stringWithin(draft.region, 12) ||
      !Array.isArray(draft.rules) || draft.rules.length > 500) return null;
  const rules: OverlayRule[] = [];
  const ids = new Set<string>();
  for (const row of draft.rules) {
    if (!row || typeof row !== 'object') return null;
    const { id, trigger, triggerLabel, giftId, reward, title, detail, quantity, artworkHint, catalogId } = row as Record<string, unknown>;
    if (!stringWithin(id, 160) || !id || ids.has(id) || !stringWithin(triggerLabel, 120) ||
        !stringWithin(title, 120) || !stringWithin(detail, 120) || !stringWithin(artworkHint, 400) ||
        (trigger !== 'gift' && trigger !== 'follow' && trigger !== 'like' && trigger !== 'super-fan') ||
        (reward !== 'item' && reward !== 'dinosaur' && reward !== 'kit' && reward !== 'effect') ||
        (trigger === 'gift' && (typeof giftId !== 'string' || !/^[1-9]\d{0,19}$/.test(giftId))) ||
        (catalogId !== undefined && !stringWithin(catalogId, 160)) ||
        (quantity !== undefined && (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000))) return null;
    ids.add(id);
    rules.push({ id, trigger, triggerLabel, reward, title, detail, quantity, artworkHint, catalogId,
      ...(typeof giftId === 'string' && trigger === 'gift' && { giftId }) });
  }
  return { version: 1, project, rules, region: draft.region };
}

function parseAccountOverlay(value: unknown): AccountOverlay {
  if (!value || typeof value !== 'object') throw new Error('The saved overlay could not be opened.');
  const { id, draft: rawDraft, revision, public_id: publicId, published_hash: publishedHash } = value as Record<string, unknown>;
  const draft = parseAccountOverlayDraft(rawDraft);
  if (!draft || draft.project.id !== id || !isOverlayUUID(revision) || !isOverlayUUID(publicId) ||
      (publishedHash !== null && (typeof publishedHash !== 'string' || !readOverlayHash(publishedHash)))) {
    throw new Error('The saved overlay could not be opened.');
  }
  return { draft, revision, publicId, publishedHash };
}

export async function loadAccountOverlays(client: SupabaseClient, userId: string, signal: AbortSignal) {
  const { data, error } = await client.from('companion_overlays')
    .select('id, draft, revision, public_id, published_hash').eq('user_id', userId).order('id').limit(overlayProjectLimit).abortSignal(signal);
  if (error) throw new Error('Could not load your account overlays. Reopen Overlay Builder to try again.');
  return data.map(parseAccountOverlay);
}

export async function saveAccountOverlay(client: SupabaseClient, draft: AccountOverlayDraft,
  revision: string | null, publishedHash: string | null, signal: AbortSignal) {
  const checked = parseAccountOverlayDraft(draft);
  if (!checked) throw new Error('Check the overlay name and its reward rules before saving.');
  const { data, error } = await client.rpc('save_companion_overlay', {
    p_id: draft.project.id, p_draft: checked, p_revision: revision, p_publish: publishedHash,
  }).abortSignal(signal);
  if (error) throw new Error(error.code === '54000' ? 'Your account can hold up to 30 overlays.' : 'Could not save this overlay. Try again.');
  if (!data) throw new Error(conflict);
  return parseAccountOverlay(data);
}

export async function deleteAccountOverlay(client: SupabaseClient, record: AccountOverlay, signal: AbortSignal) {
  const { data, error } = await client.rpc('delete_companion_overlay', {
    p_id: record.draft.project.id, p_revision: record.revision,
  }).abortSignal(signal);
  if (error) throw new Error('Could not delete this overlay. Try again.');
  if (!data) throw new Error(conflict);
}
