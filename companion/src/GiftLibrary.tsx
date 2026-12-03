import { useEffect, useState } from 'react';
import { Gift, Search } from 'lucide-react';
import regions from '../../relay/tiktok-gift-regions.json';

export type TikTokGift = { id: string; name: string; coins: number; image?: string };
export type TikTokGiftCatalog = { region: string; refreshedAt: string; stale: boolean; gifts: TikTokGift[] };
export type GiftCatalogLoader = (region: string, signal: AbortSignal) => Promise<TikTokGiftCatalog>;
const labels = new Map<string, string>(Object.entries(regions));
export const hasGiftRegion = (region: string) => labels.has(region);
const pageSize = 24;
const coinFormat = new Intl.NumberFormat();

export function GiftRegionSelect({ value, onChange }: { value: string; onChange: (region: string) => void }) {
  return <label className="block text-sm text-slate-300">TikTok gift region
    <select className="field mt-1" value={hasGiftRegion(value) ? value : 'Other'} onChange={event => onChange(event.target.value)}>
      <option value="Other">Select a region</option>
      {[...labels].map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  </label>;
}

function GiftResults({ region, load, selectedId, choose }: {
  region: string; load: GiftCatalogLoader; selectedId: string; choose: (gift: TikTokGift) => void;
}) {
  const [catalog, setCatalog] = useState<TikTokGiftCatalog>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void load(region, controller.signal).then(result => {
      if (!controller.signal.aborted) setCatalog(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Gift catalog unavailable. Try again or enter the gift ID below.');
    });
    return () => controller.abort();
  }, [region, load, attempt]);

  if (error) return <div className="space-y-2">
    <p role="alert" className="text-sm text-amber-200">{error}</p>
    <button type="button" className="btn btn-ghost" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>
  </div>;
  if (!catalog || catalog.region !== region) return <p role="status" className="text-sm text-slate-300">Loading gifts for {labels.get(region)}…</p>;

  const term = query.trim().toLowerCase();
  const matches = catalog.gifts.filter(gift => gift.id.includes(term) || gift.name.toLowerCase().includes(term));
  const end = Math.min((page + 1) * pageSize, matches.length);
  return <div className="space-y-3">
    <label className="block max-w-md text-sm text-slate-300">Search by gift name or ID
      <input type="search" className="field mt-1" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} />
    </label>
    {catalog.stale && <p role="status" className="text-sm text-amber-200">Showing the last available catalog for {labels.get(region)}.</p>}
    {matches.length === 0 ? <p role="status" className="text-sm text-slate-300">No gifts match in {labels.get(region)}.</p> : <>
      <ul className="grid gap-2 md:grid-cols-2">
        {matches.slice(page * pageSize, end).map(gift => <li key={gift.id}>
          <button type="button" aria-pressed={selectedId === gift.id} onClick={() => choose(gift)}
            className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left hover:border-cyan-400 ${selectedId === gift.id ? 'border-teal-400 bg-teal-500/10' : 'border-slate-700 bg-[#0a1524]'}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-cyan-300">
              {gift.image ? <img loading="lazy" decoding="async" referrerPolicy="no-referrer" src={gift.image} alt="" width="28" height="28" className="object-contain" /> : <Gift size={16} />}
            </span>
            <span className="min-w-0 break-words">
              <span className="block text-sm font-medium text-white">{gift.name}</span>
              <span className="text-xs text-slate-400">{coinFormat.format(gift.coins)} {gift.coins === 1 ? 'coin' : 'coins'} · ID {gift.id}</span>
            </span>
          </button>
        </li>)}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">{page * pageSize + 1}–{end} of {matches.length} gifts · {labels.get(region)}</p>
        {matches.length > pageSize && <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous</button>
          <button type="button" className="btn btn-ghost" disabled={end === matches.length} onClick={() => setPage(value => value + 1)}>Next</button>
        </div>}
      </div>
    </>}
  </div>;
}

export function GiftLibrary({ region, load, selectedId, onChoose }: {
  region: string; load?: GiftCatalogLoader; selectedId: string; onChoose: (gift: TikTokGift) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!load) return null;
  if (!hasGiftRegion(region)) return <p className="text-sm text-slate-300">Choose a TikTok gift region to browse its gift library.</p>;
  return <div className="space-y-3">
    <button type="button" aria-expanded={open} className="btn btn-ghost" onClick={() => setOpen(value => !value)}>
      <Search size={15} /> {open ? 'Close gift library' : 'Browse gift library'}
    </button>
    {open && <GiftResults key={region} region={region} load={load} selectedId={selectedId} choose={gift => {
      onChoose(gift);
      setOpen(false);
    }} />}
  </div>;
}
