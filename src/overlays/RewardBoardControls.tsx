import { useState } from 'react';
import type { OverlayRule } from '../../companion/src/App';
import { boardLimit, boardPageLimit, boardTones, chosenBoardRules, defaultPortraitMargins, pageDuration, portraitEdges,
  portraitMarginLimits, tileSliders, usesWikily,
  type BoardPageSettings, type BoardSettings, type BoardTone, type TileSettings } from './reward-board-model';
import { wikilyArtwork } from './wikily-artwork';
import { wikilyImageUrl } from './wikily-image-url';

export default function RewardBoardControls({ rules, chosen, board, page, selectPage, change, openRules }: {
  rules: OverlayRule[]; chosen: OverlayRule[]; board: BoardSettings; page: BoardPageSettings; selectPage: (id: string) => void;
  change: (board: BoardSettings) => void; openRules: () => void;
}) {
  const [editing, setEditing] = useState('');
  const selectedIds = chosen.map(rule => rule.id);
  const chosenIds = new Set(selectedIds);
  const tile = chosen.find(rule => rule.id === editing) ?? chosen[0];
  const settings = board.tiles.find(entry => entry.id === tile?.id);
  const layout = settings?.layout;
  const wiki = tile && wikilyArtwork(tile.reward, tile.catalogId);
  const imageText = settings?.wikilyUrl?.trim();
  const margins = board.portrait?.margins ?? defaultPortraitMargins;

  function updatePage(patch: Partial<BoardPageSettings>) {
    change({ ...board, pages: board.pages.map(entry => entry.id === page.id ? { ...entry, ...patch } : entry) });
  }

  function addPage() {
    const pages = board.pages.map(entry => entry.ruleIds === null
      ? { ...entry, ruleIds: chosenBoardRules(rules, entry).map(rule => rule.id) } : entry);
    const assigned = new Set(pages.flatMap(entry => entry.ruleIds ?? []));
    const ruleIds = rules.filter(rule => !assigned.has(rule.id)).slice(0, boardLimit).map(rule => rule.id);
    const id = crypto.randomUUID();
    change({ ...board, pages: [...pages, { id, ruleIds, seconds: pageDuration.initial }] });
    selectPage(id);
  }

  function removePage() {
    if (chosen.length && !window.confirm('Remove this page from the reward board?')) return;
    const index = board.pages.indexOf(page);
    const pages = board.pages.filter(entry => entry.id !== page.id);
    change({ ...board, pages });
    selectPage(pages[Math.min(index, pages.length - 1)].id);
  }

  function customize(id: string, patch: Partial<TileSettings>) {
    const current = board.tiles.find(entry => entry.id === id) ?? { id, artwork: '' };
    const stillAvailable = new Set(rules.map(rule => rule.id));
    const other = board.tiles.filter(entry => entry.id !== id && stillAvailable.has(entry.id));
    const next = { ...current, ...patch };
    const customized = next.tone || next.artwork.trim() || next.useWikily !== undefined || next.wikilyUrl?.trim() ||
      Object.values(next.layout ?? {}).some(value => value !== undefined);
    change({ ...board, tiles: customized ? [...other.slice(1 - boardLimit * boardPageLimit), next] : other });
  }

  return <div className="space-y-4">
    <label className="block text-sm text-slate-300">Board layout
      <select className="field mt-1" value={board.portrait?.enabled ? 'portrait' : 'landscape'} onChange={event =>
        change({ ...board, portrait: { enabled: event.currentTarget.value === 'portrait', margins } })}>
        <option value="landscape">Landscape grid</option>
        <option value="portrait">Portrait side screen</option>
      </select>
    </label>
    {board.portrait?.enabled ? <fieldset>
      <legend className="mb-2 text-sm text-slate-300">Canvas margins</legend>
      <div className="grid grid-cols-2 gap-3">
        {portraitEdges.map(edge => {
          const label = `${edge[0].toUpperCase()}${edge.slice(1)} margin`;
          return <label key={edge} className="min-w-0 text-sm text-slate-300">
            <span className="flex flex-wrap items-baseline justify-between gap-x-2">{label}
              <span className="tabular-nums text-cyan-200">{margins[edge]} px</span>
            </span>
            <input className="mt-1 block w-full accent-cyan-400" type="range" aria-label={label} aria-valuetext={`${margins[edge]} pixels`}
              min={0} max={portraitMarginLimits[edge]} value={margins[edge]} onChange={event =>
                change({ ...board, portrait: { enabled: true, margins: { ...margins, [edge]: event.currentTarget.valueAsNumber } } })} />
          </label>;
        })}
      </div>
    </fieldset> : <label className="block text-sm text-slate-300">Columns
      <select aria-label="Board columns" className="field mt-1" value={board.columns} onChange={event => change({ ...board, columns: Number(event.target.value) })}>
        {[2, 3, 4, 5].map(columns => <option key={columns} value={columns}>{columns}</option>)}
      </select>
    </label>}
    <label className="flex items-start gap-2 text-sm text-slate-300">
      <input type="checkbox" className="mt-1 accent-cyan-400" checked={Boolean(board.preferWikily)}
        onChange={event => change({ ...board, preferWikily: event.target.checked })} />
      Use Wikily artwork by default
    </label>
    <fieldset className="space-y-3 border-t border-slate-700 pt-2">
      <legend className="pr-2 text-sm text-slate-300">Board pages</legend>
      <label className="block text-sm text-slate-300">Preview page
        <select className="field mt-1" value={page.id} onChange={event => selectPage(event.currentTarget.value)}>
          {board.pages.map((entry, index) => <option key={entry.id} value={entry.id}>Page {index + 1}</option>)}
        </select>
      </label>
      {board.pages.length > 1 && <label className="block text-sm text-slate-300">
        <span className="flex justify-between gap-2">Time on screen<span className="tabular-nums text-cyan-200">{page.seconds} s</span></span>
        <input className="mt-1 block w-full accent-cyan-400" type="range" aria-label="Time on screen" aria-valuetext={`${page.seconds} seconds`}
          min={pageDuration.min} max={pageDuration.max} value={page.seconds}
          onChange={event => updatePage({ seconds: event.currentTarget.valueAsNumber })} />
      </label>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost" disabled={board.pages.length >= boardPageLimit} onClick={addPage}>Add page</button>
        {board.pages.length > 1 && <button type="button" className="btn btn-ghost" onClick={removePage}>Remove page</button>}
      </div>
    </fieldset>
    <fieldset>
      <legend className="text-sm text-slate-300">Rules to display</legend>
      {rules.length > 0 && <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-700 p-2">
        {rules.map(rule => <label key={rule.id} className="flex items-start gap-2 text-sm leading-5 text-slate-200">
          <input type="checkbox" className="mt-1 accent-cyan-400" checked={chosenIds.has(rule.id)}
            disabled={selectedIds.length === boardLimit && !chosenIds.has(rule.id)} onChange={event => {
              const ruleIds = event.target.checked ? [...selectedIds, rule.id] : selectedIds.filter(id => id !== rule.id);
              updatePage({ ruleIds });
            }} />
          <span className="min-w-0 break-words">{rule.triggerLabel} → {rule.title}</span>
        </label>)}
      </div>}
      <p className="mt-2 text-xs text-slate-400">{rules.length ? `${selectedIds.length} of ${boardLimit} tiles shown.`
        : 'Enable a rule with a configured reward. Gift rules also need a TikTok gift ID.'}</p>
      <button type="button" className="mt-2 text-sm font-medium text-cyan-300 hover:underline" onClick={openRules}>Edit Reward Rules</button>
    </fieldset>
    {tile && <fieldset className="space-y-2 border-t border-slate-700 pt-3">
      <legend className="sr-only">Customize a tile</legend>
      <label className="block text-sm text-slate-300">Customize tile
        <select aria-label="Customize tile" className="field mt-1" value={tile.id} onChange={event => setEditing(event.target.value)}>
          {chosen.map(rule => <option key={rule.id} value={rule.id}>{rule.triggerLabel} → {rule.title}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0 text-sm text-slate-300">Tile color
          <select aria-label="Tile color" className="field mt-1" value={settings?.tone ?? ''}
            onChange={event => customize(tile.id, { tone: event.target.value as BoardTone || undefined })}>
            <option value="">Automatic</option>
            {Object.entries(boardTones).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm text-slate-300">Reward artwork
          <select aria-label="Reward artwork" className="field mt-1" value={settings?.useWikily === undefined ? 'default' : settings.useWikily ? 'wikily' : 'emoji'}
            onChange={event => customize(tile.id, { useWikily: event.target.value === 'default' ? undefined : event.target.value === 'wikily' })}>
            <option value="default">Board default</option>
            <option value="emoji">Emoji</option>
            <option value="wikily">Wikily image</option>
          </select>
        </label>
      </div>
      {usesWikily(board, settings) ? <>
        <label className="block text-sm text-slate-300">Wikily image URL
          <input className="field mt-1" type="url" value={settings?.wikilyUrl ?? ''} maxLength={1024}
            placeholder={wiki?.image ? 'Use the matched image' : 'Paste image URL'} aria-invalid={Boolean(imageText && !wikilyImageUrl(imageText))}
            aria-describedby="wikily-artwork-help" onChange={event => customize(tile.id, { wikilyUrl: event.target.value })} />
        </label>
        <p id="wikily-artwork-help" className="text-xs leading-5 text-slate-400">
          {imageText && !wikilyImageUrl(imageText) ? 'Paste the image address copied from Wikily.'
            : wiki?.image ? 'Leave blank to use the matched Wikily image, or paste another image address.'
              : 'This reward uses its emoji until you paste a Wikily image address.'}
        </p>
        {wiki && <a className="text-sm font-medium text-cyan-300 hover:underline" href={wiki.page} target="_blank" rel="noreferrer">Find artwork on Wikily</a>}
      </> : <label className="block text-sm text-slate-300">Reward emoji
        <input className="field mt-1" value={settings?.artwork ?? ''} maxLength={12} placeholder="Automatic"
          onChange={event => customize(tile.id, { artwork: event.target.value })} />
      </label>}
      <fieldset className="mt-3 space-y-3 border-t border-slate-700 pt-2">
        <legend className="pr-2 text-sm text-slate-300">Tile layout</legend>
        {tileSliders.filter(({ key }) => key !== 'giftScale' || tile.trigger === 'gift').map(({ key, label, min, max, initial }) => {
          const value = layout?.[key] ?? initial;
          const direction = key === 'artworkX' ? (value < 0 ? 'left' : 'right') : (value < 0 ? 'up' : 'down');
          const offset = key === 'artworkX' || key === 'artworkY';
          const valueText = offset ? (value === 0 ? 'Centered' : `${Math.abs(value)}% ${direction}`) : `${value}%`;
          return <label key={key} className="block text-sm text-slate-300">
            <span className="flex items-center justify-between gap-2">{label}<span className="shrink-0 tabular-nums text-cyan-200">{valueText}</span></span>
            <input className="mt-1 block w-full accent-cyan-400" type="range" aria-label={label} aria-valuetext={valueText}
              min={min} max={max} value={value} onChange={event => {
                const next = event.currentTarget.valueAsNumber;
                customize(tile.id, { layout: { ...layout, [key]: next === initial ? undefined : next } });
              }} />
          </label>;
        })}
        {tile.trigger === 'gift' && <label className="flex items-start gap-2 text-sm text-slate-300">
          <input className="mt-1 accent-cyan-400" type="checkbox" checked={layout?.showGiftName !== false}
            onChange={event => customize(tile.id, { layout: { ...layout, showGiftName: event.currentTarget.checked ? undefined : false } })} />
          Show gift name
        </label>}
        {Object.values(layout ?? {}).some(value => value !== undefined) && <button type="button" className="text-sm font-medium text-cyan-300 hover:underline"
          onClick={() => customize(tile.id, { layout: undefined })}>Reset tile layout</button>}
      </fieldset>
    </fieldset>}
  </div>;
}
