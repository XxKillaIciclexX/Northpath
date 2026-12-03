import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import OverlayScene from './OverlayScene';
import RewardBoardScene, { RotatingRewardBoard } from './RewardBoardScene';
import { isOverlayUUID, readOverlayHash, sampleEvents } from './model';

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
const publishedEndpoint = projectUrl && new URL('/rest/v1/rpc/read_published_companion_overlay', projectUrl);

function Source({ hash }: { hash: string }) {
  const configuration = readOverlayHash(hash);
  const style = configuration?.style;
  const sample = configuration?.sample;
  const [testing, setTesting] = useState(Boolean(sample));
  const duration = style?.duration;
  useEffect(() => {
    if (duration === undefined || !testing) return;
    const timeout = window.setTimeout(() => setTesting(false), duration * 1000);
    return () => window.clearTimeout(timeout);
  }, [testing, duration]);
  if (configuration?.board) return <RewardBoardScene board={configuration.board} />;
  if (configuration?.rotation) return <RotatingRewardBoard rotation={configuration.rotation} />;
  if (!style) return null;
  return <OverlayScene style={style} event={testing && sample ? sampleEvents[sample] : undefined} />;
}

function PublishedSource({ id }: { id: string }) {
  const [publishedHash, setPublishedHash] = useState<string | null>(null);
  useEffect(() => {
    if (!publishedEndpoint || !publishableKey) return;
    const endpoint = publishedEndpoint;
    const key = publishableKey;
    let stopped = false;
    let revision: string | null = null;
    let pollTimer: number | undefined;
    let request: AbortController | undefined;

    async function poll() {
      request = new AbortController();
      const timeout = window.setTimeout(() => request?.abort(), 8000);
      try {
        const response = await fetch(endpoint, {
          method: 'POST', cache: 'no-store', signal: request.signal,
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_public_id: id, p_revision: revision }),
        });
        if (!response.ok) return;
        const result = await response.json();
        if (stopped) return;
        if (result === null) {
          revision = null;
          setPublishedHash(null);
        } else if (isOverlayUUID(result?.revision) && typeof result.hash === 'string' && readOverlayHash(result.hash)) {
          revision = result.revision;
          setPublishedHash(result.hash);
        }
      } catch {
        // Keep displaying the last published design through a temporary connection failure.
      } finally {
        window.clearTimeout(timeout);
        if (!stopped) pollTimer = window.setTimeout(() => void poll(), 5000);
      }
    }
    void poll();
    return () => {
      stopped = true;
      request?.abort();
      window.clearTimeout(pollTimer);
    };
  }, [id]);
  return publishedHash ? <Source key={publishedHash} hash={publishedHash} /> : null;
}

function OverlaySource() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const id = new URLSearchParams(hash.slice(1)).get('published');
  return isOverlayUUID(id) ? <PublishedSource key={id} id={id} /> : <Source key={hash} hash={hash} />;
}

createRoot(document.getElementById('root')!).render(<OverlaySource />);
