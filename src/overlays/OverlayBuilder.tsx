import { useEffect, useId, useState, type CSSProperties } from 'react';
import { Copy, ExternalLink, Play, Plus, Trash2 } from 'lucide-react';
import type { OverlayRule } from '../../companion/src/App';
import { hasGiftRegion, type GiftCatalogLoader } from '../../companion/src/GiftLibrary';
import OverlayScene from './OverlayScene';
import RewardBoardControls from './RewardBoardControls';
import RewardBoardScene from './RewardBoardScene';
import { getOverlayUrl, getRewardBoardRotationUrl, getRewardBoardUrl, loadOverlayProjects, motions, positions, sampleEvents, starterRewardBoard, templates, type OverlayProject, type OverlayStyle, type SampleEvent } from './model';
import { buildRewardTiles, chosenBoardRules, defaultBoard, portraitSize } from './reward-board-model';
import { wikilyArtwork } from './wikily-artwork';
import './overlay-builder.css';

const projectLimit = 30;
const colorFields = [['accent', 'Accent color'], ['color', 'Text color']] as const;
const sliderFields = [
  { key: 'scale', label: 'Size', min: 60, max: 150, suffix: '%' },
  { key: 'opacity', label: 'Background opacity', min: 0, max: 100, suffix: '%' },
  { key: 'duration', label: 'Alert duration', min: 2, max: 15, suffix: ' s' },
] as const;

export default function OverlayBuilder({ workspaceId = 'guest', rules, openRules, region, loadGiftCatalog }: {
  workspaceId?: string; rules: OverlayRule[]; openRules: () => void; region: string; loadGiftCatalog?: GiftCatalogLoader;
}) {
  const storageKey = `northpath.icepack.overlays.v1.${workspaceId}`;
  const sourceInputId = useId();
  const [projects, setProjects] = useState(() => loadOverlayProjects(storageKey));
  const [selectedId, setSelectedId] = useState(() => projects[0].id);
  const [boardPageId, setBoardPageId] = useState('');
  const [sample, setSample] = useState<SampleEvent>('gift');
  const [trial, setTrial] = useState<{ event: SampleEvent; key: number }>();
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState(false);
  const [giftAttempt, setGiftAttempt] = useState(0);
  const [giftArtwork, setGiftArtwork] = useState<{
    region: string; load: GiftCatalogLoader; attempt: number; images: Map<string, string> | null;
  }>();
  const selected = projects.find(project => project.id === selectedId) ?? projects[0];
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
  function buildSource(revision?: string) {
    if (!isBoard) return getOverlayUrl(style, undefined, revision);
    if (loadingArtwork || !pages.length) return '';
    if (pages.length === 1) return getRewardBoardUrl({ ...grid, tiles: pages[0].tiles }, undefined, revision);
    return getRewardBoardRotationUrl({ ...grid, pages }, undefined, revision);
  }

  const source = buildSource(selected.sourceRevision);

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
    setProjects(current => current.map(project => project.id === selected.id ? { ...project, ...patch } : project));
  }

  function addOverlay() {
    const id = crypto.randomUUID();
    setProjects(current => [...current, { id, name: 'Untitled overlay', style: { ...starterRewardBoard.style } }]);
    setSelectedId(id);
    setTrial(undefined);
    setMessage('');
  }

  function deleteOverlay() {
    if (projects.length < 2 || !window.confirm(`Delete “${selected.name || 'Untitled overlay'}” from this browser?`)) return;
    const remaining = projects.filter(project => project.id !== selected.id);
    setProjects(remaining);
    setSelectedId(remaining[0].id);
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
    if (!buildSource(sourceRevision)) {
      setMessage('This board is too large to generate a new URL. Remove a few tiles and try again.');
      return;
    }
    updateProject({ sourceRevision });
    setMessage('New URL generated. Copy it into your OBS Browser Source.');
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end gap-3">
      <label className="block w-full max-w-xs text-sm text-slate-300">Saved overlays
        <select className="field mt-1" aria-label="Saved overlays" value={selected.id} onChange={event => { setSelectedId(event.target.value); setTrial(undefined); setMessage(''); }}>
          {projects.map(project => <option key={project.id} value={project.id}>{project.name || 'Untitled overlay'}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost" onClick={addOverlay} disabled={projects.length >= projectLimit}><Plus size={16} /> New overlay</button>
      {projects.length > 1 && <button type="button" className="btn btn-ghost" onClick={deleteOverlay}><Trash2 size={15} /> Delete overlay</button>}
      <p className="pb-2 text-xs text-slate-400" role={saveError ? 'alert' : undefined}>
        {saveError ? 'Browser storage is unavailable. Copy the OBS URL to keep this design.' : 'Saved in this browser'}
      </p>
    </div>

    <div className="overlay-editor-workspace" data-display={style.mode}>
      <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="overlay-source-title">
        <h2 className="font-semibold text-white" id="overlay-source-title">OBS browser source</h2>
        <p className="mt-2 text-sm text-slate-300">Add a Browser source in OBS, paste this URL, and set Width to {width} and Height to {height}. Copy again after editing.</p>
        {style.mode === 'alert' && <p className="mt-2 text-sm text-slate-300">Event alerts are preview-only in this build. Use the test source to try an alert in OBS.</p>}
        {isBoard && <div className="mt-2 space-y-2 text-sm text-slate-300 empty:hidden">
          {pages.length > 1 && <p>OBS cycles through populated pages in order.</p>}
          {loadingArtwork && <p role="status">Loading TikTok gift images…</p>}
          {giftCount > 0 && !loadGiftCatalog && <p>Sign in to load gift images from TikTok’s regional catalog.</p>}
          {giftCount > 0 && loadGiftCatalog && !lookupRegion && <p>Choose a TikTok gift region in Reward Rules to load gift images.</p>}
          {currentArtwork?.images === null && <p role="status">TikTok gift images are temporarily unavailable. <button type="button" className="text-cyan-300 hover:underline"
            onClick={() => setGiftAttempt(attempt => attempt + 1)}>Retry</button></p>}
          {currentArtwork?.images && missingArtwork > 0 && <p>{missingArtwork === 1 ? 'One gift has' : `${missingArtwork} gifts have`} no image in this region’s catalog.</p>}
          {pages.length > 1 && !loadingArtwork && !source && <p role="status">This board is too large for one OBS URL. Remove a few tiles or split it into two overlays.</p>}
        </div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={!source} onClick={() => void copySource()}><Copy size={16} /> Copy OBS URL</button>
          {source && <a className="btn btn-ghost" href={isBoard ? source : getOverlayUrl(style, sample, selected.sourceRevision)} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> {isBoard ? 'Open board source' : 'Open test source'}
          </a>}
        </div>
        <label className="mt-3 block text-sm text-slate-300" htmlFor={sourceInputId}>Browser source URL</label>
        <div className="field mt-1 flex items-stretch gap-1 !p-1 focus-within:border-cyan-400">
          <input id={sourceInputId} className="min-w-0 flex-1 bg-transparent px-2 font-mono text-xs focus-visible:outline-none"
            value={source} readOnly onFocus={event => event.target.select()} />
          <button type="button" className="btn btn-ghost shrink-0 !px-2.5 !py-1.5" disabled={!source} onClick={generateSource}>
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
        {isBoard ? <RewardBoardControls key={selected.id} rules={rules} chosen={chosen} board={board} page={page} selectPage={setBoardPageId}
          change={board => updateProject({ board })} openRules={openRules} /> : style.mode === 'banner' ? <>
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
      </section>
    </div>
  </div>;
}
