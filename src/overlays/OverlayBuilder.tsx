import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Copy, ExternalLink, Play, Plus, Trash2 } from 'lucide-react';
import type { OverlayRule } from '../../companion/src/App';
import { hasGiftRegion, type GiftCatalogLoader } from '../../companion/src/GiftLibrary';
import OverlayScene from './OverlayScene';
import RewardBoardControls from './RewardBoardControls';
import RewardBoardScene from './RewardBoardScene';
import { getOverlayUrl, getPublishedOverlayUrl, getRewardBoardRotationUrl, getRewardBoardUrl, loadOverlayProjects, motions,
  overlayProjectLimit, positions, readOverlayHash, sampleEvents, starterRewardBoard, templates,
  type OverlayProject, type OverlayStyle, type SampleEvent } from './model';
import { deleteAccountOverlay, loadAccountOverlays, saveAccountOverlay, type AccountOverlay, type AccountOverlayDraft } from './account-overlays';
import { buildRewardTiles, chosenBoardRules, defaultBoard, portraitSize } from './reward-board-model';
import { wikilyArtwork } from './wikily-artwork';
import './overlay-builder.css';

const colorFields = [['accent', 'Accent color'], ['color', 'Text color']] as const;
const sliderFields = [
  { key: 'scale', label: 'Size', min: 60, max: 150, suffix: '%' },
  { key: 'opacity', label: 'Background opacity', min: 0, max: 100, suffix: '%' },
  { key: 'duration', label: 'Alert duration', min: 2, max: 15, suffix: ' s' },
] as const;

export default function OverlayBuilder({ workspaceId = 'guest', rules: workspaceRules, openRules, region: workspaceRegion, loadGiftCatalog,
  accountClient, accountOverlaysEnabled = false }: {
  workspaceId?: string; rules: OverlayRule[]; openRules: () => void; region: string; loadGiftCatalog?: GiftCatalogLoader;
  accountClient?: SupabaseClient; accountOverlaysEnabled?: boolean;
}) {
  const storageKey = `northpath.icepack.overlays.v1.${workspaceId}`;
  const sourceInputId = useId();
  const [projects, setProjects] = useState(() => loadOverlayProjects(storageKey));
  const [selectedId, setSelectedId] = useState('');
  const [accountRecords, setAccountRecords] = useState<AccountOverlay[]>([]);
  const [accountEdits, setAccountEdits] = useState(new Map<string, AccountOverlayDraft>());
  const [accountLoad, setAccountLoad] = useState<'loading' | 'ready' | 'error'>(accountClient ? 'loading' : 'ready');
  const [accountMessage, setAccountMessage] = useState('');
  const [operation, setOperation] = useState<'save' | 'publish' | 'delete' | null>(null);
  const [useSnapshot, setUseSnapshot] = useState(false);
  const accountRequest = useRef<AbortController | null>(null);
  const [boardPageId, setBoardPageId] = useState('');
  const [sample, setSample] = useState<SampleEvent>('gift');
  const [trial, setTrial] = useState<{ event: SampleEvent; key: number }>();
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState(false);
  const [giftAttempt, setGiftAttempt] = useState(0);
  const [giftArtwork, setGiftArtwork] = useState<{
    region: string; load: GiftCatalogLoader; attempt: number; images: Map<string, string> | null;
  }>();
  const accountIds = new Set(accountRecords.map(record => record.draft.project.id));
  const availableProjects = [
    ...accountRecords.map(({ draft }) => accountEdits.get(draft.project.id)?.project ?? draft.project),
    ...projects.filter(project => !accountIds.has(project.id)),
  ];
  const selected = availableProjects.find(project => project.id === selectedId) ?? availableProjects[0] ?? starterRewardBoard;
  const accountRecord = accountRecords.find(record => record.draft.project.id === selected.id);
  const accountDraft = accountEdits.get(selected.id) ?? accountRecord?.draft;
  const rules = accountDraft?.rules ?? workspaceRules;
  const region = accountDraft?.region ?? workspaceRegion;
  const busy = operation !== null || accountLoad === 'loading';
  const style = selected.style;
  const isBoard = style.mode === 'board';
  const board = selected.board ?? defaultBoard;
  const isPortrait = isBoard && Boolean(board.portrait?.enabled);
  const width = isPortrait ? portraitSize.width : 1920;
  const height = isPortrait ? portraitSize.height : 1080;
  const page = board.pages.find(entry => entry.id === boardPageId) ?? board.pages[0];
  const pageRules = isBoard ? board.pages.map(entry => ({ ...entry, chosen: chosenBoardRules(rules, entry) })) : [];
  const chosen = pageRules.find(entry => entry.id === page.id)?.chosen ?? [];
  const giftCount = pageRules.flatMap(entry => entry.chosen).filter(rule => rule.trigger === 'gift').length;
  const lookupRegion = giftCount && hasGiftRegion(region) && loadGiftCatalog ? region : undefined;
  const currentArtwork = giftArtwork && giftArtwork.region === lookupRegion && giftArtwork.load === loadGiftCatalog && giftArtwork.attempt === giftAttempt
    ? giftArtwork : undefined;
  const loadingArtwork = Boolean(lookupRegion && !currentArtwork);
  const allPages = pageRules.map(entry => ({
    id: entry.id, seconds: entry.seconds,
    tiles: buildRewardTiles(entry.chosen, board, currentArtwork?.images ?? undefined, rule => wikilyArtwork(rule.reward, rule.catalogId).image),
  }));
  const pages = allPages.filter(entry => entry.tiles.length).map(({ seconds, tiles }) => ({ seconds, tiles }));
  const missingArtwork = giftCount - pages.flatMap(entry => entry.tiles).filter(tile => tile.giftImage).length;
  const grid = { position: style.position, scale: style.scale, columns: isPortrait ? 2 : board.columns,
    ...(isPortrait && { portraitMargins: board.portrait?.margins }) };
  const scene = { ...grid, tiles: allPages.find(entry => entry.id === page.id)?.tiles ?? [] };
  const slots = Math.max(0, ...pages.map(entry => entry.tiles.length));
  function buildSnapshot(revision?: string) {
    if (!isBoard) return getOverlayUrl(style, undefined, revision);
    if (loadingArtwork || !pages.length) return '';
    if (pages.length === 1) return getRewardBoardUrl({ ...grid, tiles: pages[0].tiles }, undefined, revision);
    return getRewardBoardRotationUrl({ ...grid, pages }, undefined, revision);
  }

  const snapshot = buildSnapshot(selected.sourceRevision);
  const publishedHash = accountRecord?.publishedHash;
  const permanent = Boolean(publishedHash && !useSnapshot);
  const source = permanent && accountRecord ? getPublishedOverlayUrl(accountRecord.publicId, selected.sourceRevision) : snapshot;
  const published = permanent && publishedHash ? readOverlayHash(publishedHash) : null;
  const sourcePortrait = permanent ? Boolean(published?.board?.portraitMargins ?? published?.rotation?.portraitMargins) : isPortrait;

  useEffect(() => {
    if (!accountClient) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadAccountOverlays(accountClient, workspaceId, signal).then(records => {
      if (signal.aborted) return;
      setAccountRecords(records);
      setAccountLoad('ready');
    }).catch(error => {
      if (signal.aborted) return;
      setAccountLoad('error');
      setAccountMessage(error instanceof Error ? error.message : 'Could not load your account overlays.');
    });
    return () => controller.abort();
  }, [accountClient, workspaceId]);

  useEffect(() => () => accountRequest.current?.abort(), []);

  useEffect(() => {
    if (!lookupRegion || !loadGiftCatalog) return;
    const controller = new AbortController();
    const run = { region: lookupRegion, load: loadGiftCatalog, attempt: giftAttempt };
    void loadGiftCatalog(lookupRegion, controller.signal).then(catalog => {
      if (controller.signal.aborted) return;
      const images = new Map<string, string>();
      for (const gift of catalog.gifts) if (gift.image) images.set(gift.id, gift.image);
      setGiftArtwork({ ...run, images });
    }).catch(() => {
      if (!controller.signal.aborted) setGiftArtwork({ ...run, images: null });
    });
    return () => controller.abort();
  }, [lookupRegion, loadGiftCatalog, giftAttempt]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(projects)); }
    catch { setSaveError(true); }
  }, [projects, storageKey]);

  useEffect(() => {
    if (!trial) return;
    const timeout = window.setTimeout(() => setTrial(undefined), style.duration * 1000);
    return () => window.clearTimeout(timeout);
  }, [trial, style.duration]);

  function updateProject(patch: Partial<OverlayProject>) {
    setMessage('');
    setSelectedId(selected.id);
    if (accountDraft) {
      setAccountEdits(current => new Map(current).set(selected.id, { ...accountDraft, project: { ...selected, ...patch } }));
    } else {
      setProjects(current => current.map(project => project.id === selected.id ? { ...project, ...patch } : project));
    }
  }

  function addOverlay() {
    const id = crypto.randomUUID();
    setProjects(current => [...current, { id, name: 'Untitled overlay', style: { ...starterRewardBoard.style } }]);
    setSelectedId(id);
    setUseSnapshot(false);
    setTrial(undefined);
    setMessage('');
  }

  async function changeAccountOverlay(action: 'save' | 'publish' | 'delete') {
    if (!accountClient || accountLoad !== 'ready' || accountRequest.current) return;
    const controller = new AbortController();
    accountRequest.current = controller;
    const { signal } = controller;
    setOperation(action);
    setAccountMessage('');
    try {
      if (action === 'delete' && accountRecord) {
        await deleteAccountOverlay(accountClient, accountRecord, signal);
        if (signal.aborted) return;
        setAccountRecords(current => current.filter(record => record.draft.project.id !== selected.id));
        const remaining = projects.filter(project => project.id !== selected.id);
        setProjects(remaining.length ? remaining : [starterRewardBoard]);
        setSelectedId('');
        setUseSnapshot(false);
        setTrial(undefined);
        setMessage('');
        setAccountMessage('Account overlay deleted.');
      } else if (action !== 'delete') {
        const publication = isBoard ? snapshot : getOverlayUrl({ ...style, alertTitle: '', alertSubtitle: '' });
        const publishedHash = action === 'publish' ? new URL(publication).hash : null;
        const saved = await saveAccountOverlay(accountClient, { version: 1, project: selected, rules, region },
          accountRecord?.revision ?? null, publishedHash, signal);
        if (signal.aborted) return;
        setAccountRecords(current => [...current.filter(record => record.draft.project.id !== selected.id), saved]);
        setSelectedId(selected.id);
        if (action === 'publish') {
          setUseSnapshot(false);
          setMessage(accountRecord?.publishedHash ? 'Changes published. OBS will pick them up automatically.'
            : 'Changes published. Copy the permanent URL into OBS.');
        } else setMessage('Overlay draft saved to your account.');
      }
      setAccountEdits(current => {
        const next = new Map(current);
        next.delete(selected.id);
        return next;
      });
    } catch (error) {
      if (!signal.aborted) setAccountMessage(error instanceof Error ? error.message : 'The overlay request failed.');
    } finally {
      accountRequest.current = null;
      if (!signal.aborted) setOperation(null);
    }
  }

  function deleteOverlay() {
    const name = selected.name || 'Untitled overlay';
    if (accountRecord) {
      if (window.confirm(`Delete “${name}” from your account? Its permanent URL will stop showing this overlay.`)) void changeAccountOverlay('delete');
      return;
    }
    if (availableProjects.length < 2 || !window.confirm(`Delete “${name}” from this browser?`)) return;
    setProjects(projects.filter(project => project.id !== selected.id));
    setSelectedId('');
    setUseSnapshot(false);
    setTrial(undefined);
    setMessage('Overlay deleted. Previously copied OBS links still use their original settings.');
  }

  function updateStyle(patch: Partial<OverlayStyle>) {
    updateProject({ style: { ...style, ...patch } });
  }

  function play(event = sample) {
    setTrial({ event, key: performance.now() });
  }

  async function copySource() {
    try {
      await navigator.clipboard.writeText(source);
      setMessage('OBS browser source URL copied.');
    } catch { setMessage('Select the browser source URL below and copy it.'); }
  }

  function generateSource() {
    const sourceRevision = crypto.randomUUID();
    if (!permanent && !buildSnapshot(sourceRevision)) {
      setMessage('This board is too large to generate a new URL. Remove a few tiles and try again.');
      return;
    }
    updateProject({ sourceRevision });
    setMessage('New URL generated. Copy it into your OBS Browser Source.');
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end gap-3">
      <label className="block w-full max-w-xs text-sm text-slate-300">Saved overlays
        <select className="field mt-1" aria-label="Saved overlays" disabled={busy} value={selected.id} onChange={event => {
          setSelectedId(event.target.value); setUseSnapshot(false); setTrial(undefined); setMessage(''); setAccountMessage('');
        }}>
          {availableProjects.map(project => <option key={project.id} value={project.id}>{project.name || 'Untitled overlay'}{accountIds.has(project.id) ? ' · Account' : ''}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost" onClick={addOverlay} disabled={busy || projects.length >= overlayProjectLimit}><Plus size={16} /> New overlay</button>
      {(availableProjects.length > 1 || accountRecord) && <button type="button" className="btn btn-ghost" disabled={busy} onClick={deleteOverlay}><Trash2 size={15} /> Delete overlay</button>}
      <p className="pb-2 text-xs text-slate-400" role={saveError ? 'alert' : undefined}>
        {accountLoad === 'loading' ? 'Loading account overlays…' : accountRecord ? (accountEdits.has(selected.id) ? 'Unsaved account changes' : 'Saved to your account')
          : saveError ? 'Browser storage is unavailable. Copy the OBS URL to keep this design.' : 'Saved in this browser'}
      </p>
    </div>

    <div className="overlay-editor-workspace" data-display={style.mode}>
      <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="overlay-source-title">
        <h2 className="font-semibold text-white" id="overlay-source-title">OBS browser source</h2>
        <p className="mt-2 text-sm text-slate-300">Add a Browser source in OBS, paste this URL, and set Width to {sourcePortrait ? portraitSize.width : 1920} and Height to {sourcePortrait ? portraitSize.height : 1080}.
          {permanent ? ' OBS picks up published changes automatically.' : ' Copy again after editing.'}</p>
        {style.mode === 'alert' && <p className="mt-2 text-sm text-slate-300">Event alerts are preview-only in this build. Use the test source to try an alert in OBS.</p>}
        {isBoard && <div className="mt-2 space-y-2 text-sm text-slate-300 empty:hidden">
          {pages.length > 1 && <p>OBS cycles through populated pages in order.</p>}
          {loadingArtwork && <p role="status">Loading TikTok gift images…</p>}
          {giftCount > 0 && !loadGiftCatalog && <p>Sign in to load gift images from TikTok’s regional catalog.</p>}
          {giftCount > 0 && loadGiftCatalog && !lookupRegion && <p>Choose a TikTok gift region in Reward Rules to load gift images.</p>}
          {currentArtwork?.images === null && <p role="status">TikTok gift images are temporarily unavailable. <button type="button" className="text-cyan-300 hover:underline"
            onClick={() => setGiftAttempt(attempt => attempt + 1)}>Retry</button></p>}
          {currentArtwork?.images && missingArtwork > 0 && <p>{missingArtwork === 1 ? 'One gift has' : `${missingArtwork} gifts have`} no image in this region’s catalog.</p>}
          {pages.length > 1 && !loadingArtwork && !snapshot && <p role="status">This board is too large for one OBS URL. Remove a few tiles or split it into two overlays.</p>}
        </div>}
        {accountClient ? <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" disabled={busy || accountLoad !== 'ready'} onClick={() => void changeAccountOverlay('save')}>
            {operation === 'save' ? 'Saving…' : 'Save to account'}
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy || accountLoad !== 'ready' || !snapshot || style.mode === 'alert'}
            onClick={() => void changeAccountOverlay('publish')}>
            {operation === 'publish' ? 'Publishing…' : 'Publish changes'}
          </button>
          <p className="w-full text-xs text-slate-400">Publishing shares the overlay with anyone who has its permanent URL.</p>
        </div> : accountOverlaysEnabled && <p className="mt-2 text-sm text-slate-300">Sign in to save overlays and publish a permanent OBS URL.</p>}
        {accountMessage && <p role="status" className="mt-2 text-sm text-slate-300">{accountMessage}</p>}
        {publishedHash && <label className="mt-3 block text-sm text-slate-300">URL type
          <select className="field mt-1" value={useSnapshot ? 'snapshot' : 'permanent'} onChange={event => {
            setUseSnapshot(event.target.value === 'snapshot'); setMessage('');
          }}>
            <option value="permanent">Permanent OBS URL</option>
            <option value="snapshot">Snapshot URL</option>
          </select>
        </label>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={!source} onClick={() => void copySource()}><Copy size={16} /> Copy OBS URL</button>
          {source && <a className="btn btn-ghost" href={permanent || isBoard ? source : getOverlayUrl(style, sample, selected.sourceRevision)} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> {permanent ? 'Open published overlay' : isBoard ? 'Open board source' : 'Open test source'}
          </a>}
        </div>
        <label className="mt-3 block text-sm text-slate-300" htmlFor={sourceInputId}>Browser source URL</label>
        <div className="field mt-1 flex items-stretch gap-1 !p-1 focus-within:border-cyan-400">
          <input id={sourceInputId} className="min-w-0 flex-1 bg-transparent px-2 font-mono text-xs focus-visible:outline-none"
            value={source} readOnly onFocus={event => event.target.select()} />
          <button type="button" className="btn btn-ghost shrink-0 !px-2.5 !py-1.5" disabled={!source || busy} onClick={generateSource}>
            Generate new URL
          </button>
        </div>
        {message && <p className="mt-3 text-sm text-emerald-200" role="status">{message}</p>}
      </section>

      <section className="panel overlay-editor-preview min-w-0 p-4 sm:p-5" aria-labelledby="overlay-preview-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-white" id="overlay-preview-title">Preview</h2>
          <span className="text-xs tabular-nums text-slate-400">{width} × {height}</span>
        </div>
        <div className="overlay-editor-canvas" data-layout={isPortrait ? 'portrait' : undefined}>
          {isBoard ? <RewardBoardScene board={scene} slots={slots} /> :
            <OverlayScene key={trial?.key ?? 'banner'} style={style} event={trial ? sampleEvents[trial.event] : undefined} />}
          {isBoard && !chosen.length && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-slate-200">Choose a reward rule for this page.</p>}
        </div>
        {!isBoard && <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="text-sm text-slate-300">Sample event
            <select className="field mt-1" aria-label="Sample event" value={sample} onChange={event => setSample(event.target.value as SampleEvent)}>
              {Object.entries(sampleEvents).map(([key, event]) => <option key={key} value={key}>{event.label}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-primary" onClick={() => play()}><Play size={15} /> Play sample</button>
        </div>}
      </section>

      <section className="panel overlay-editor-design min-w-0 space-y-4 p-4 sm:p-5" aria-labelledby="overlay-design-title">
        <h2 id="overlay-design-title" className="font-semibold text-white">Design</h2>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <label className="block text-sm text-slate-300">Overlay name
            <input className="field mt-1" value={selected.name} maxLength={48} onChange={event => updateProject({ name: event.target.value })} />
          </label>
          {!isBoard && <fieldset>
            <legend className="mb-2 text-sm text-slate-300">Template</legend>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(templates).map(([key, template]) => <button type="button" key={key} aria-pressed={style.template === key}
                className="overlay-template" data-template={key} style={{ '--swatch': template.accent } as CSSProperties}
                onClick={() => updateStyle({ template: key as OverlayStyle['template'], accent: template.accent })}>
                <span className="overlay-template-swatch" aria-hidden="true" /><span>{template.label}</span>
              </button>)}
            </div>
          </fieldset>}
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0 text-sm text-slate-300">Display
              <select className="field mt-1" aria-label="Display" value={style.mode} onChange={event => {
                const mode = event.target.value as OverlayStyle['mode'];
                updateStyle({ mode });
                if (mode === 'alert') play();
                else setTrial(undefined);
              }}><option value="board">Reward board</option><option value="banner">Banner</option><option value="alert">Event alert</option></select>
            </label>
            {!isPortrait && <label className="min-w-0 text-sm text-slate-300">Position
              <select className="field mt-1" aria-label="Position" value={style.position} onChange={event => updateStyle({ position: event.target.value as OverlayStyle['position'] })}>
                {Object.entries(positions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
          </div>
          {isBoard ? <>
            {accountDraft && <button type="button" className="btn btn-ghost" onClick={() => {
              setAccountEdits(current => new Map(current).set(selected.id, { ...accountDraft, rules: workspaceRules, region: workspaceRegion }));
              setMessage('Reward rules loaded from this browser. Save to keep them with this overlay.');
            }}>Use this browser’s reward rules</button>}
            <RewardBoardControls key={selected.id} rules={rules} chosen={chosen} board={board} page={page} selectPage={setBoardPageId}
              change={board => updateProject({ board })} openRules={openRules} />
          </> : style.mode === 'banner' ? <>
            <label className="block text-sm text-slate-300">Title<input className="field mt-1" value={style.title} maxLength={70} onChange={event => updateStyle({ title: event.target.value })} /></label>
            <label className="block text-sm text-slate-300">Subtitle<input className="field mt-1" value={style.subtitle} maxLength={100} onChange={event => updateStyle({ subtitle: event.target.value })} /></label>
          </> : <>
            <label className="block text-sm text-slate-300">Custom alert title
              <input className="field mt-1" value={style.alertTitle} maxLength={70} placeholder={sampleEvents[sample].title}
                onChange={event => { updateStyle({ alertTitle: event.target.value }); if (!trial) play(); }} />
            </label>
            <label className="block text-sm text-slate-300">Custom alert subtitle
              <input className="field mt-1" value={style.alertSubtitle} maxLength={100} placeholder={sampleEvents[sample].subtitle}
                onChange={event => { updateStyle({ alertSubtitle: event.target.value }); if (!trial) play(); }} />
            </label>
          </>}
          {!isBoard && <div className="grid grid-cols-2 gap-3">
            {colorFields.map(([field, label]) => <label key={field} className="min-w-0 text-sm text-slate-300">{label}
              <input className="field mt-1 !px-2" type="color" value={style[field]} onChange={event => updateStyle({ [field]: event.target.value })} />
            </label>)}
          </div>}
          {!isBoard && <label className="block text-sm text-slate-300">Alert animation
            <select className="field mt-1" aria-label="Alert animation" value={style.motion} onChange={event => updateStyle({ motion: event.target.value as OverlayStyle['motion'] })}>
              {Object.entries(motions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>}
          {sliderFields.filter(({ key }) => !isBoard || key === 'scale').map(({ key, label, min, max, suffix }) => <label key={key} className="block text-sm text-slate-300">
            <span className="flex items-center justify-between gap-2">{label}<span className="tabular-nums text-cyan-200">{style[key]}{suffix}</span></span>
            <input className="mt-2 block w-full accent-cyan-400" type="range" aria-label={label} min={min} max={max} value={style[key]}
              onChange={event => updateStyle({ [key]: Number(event.target.value) })} />
          </label>)}
        </fieldset>
      </section>
    </div>
  </div>;
}
