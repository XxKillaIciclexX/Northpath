import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import OverlayScene from './OverlayScene';
import { readOverlayHash, sampleEvents } from './model';

function Source({ hash }: { hash: string }) {
  const configuration = readOverlayHash(hash);
  const [testing, setTesting] = useState(Boolean(configuration?.sample));
  const duration = configuration?.style.duration;
  useEffect(() => {
    if (duration === undefined || !testing) return;
    const timeout = window.setTimeout(() => setTesting(false), duration * 1000);
    return () => window.clearTimeout(timeout);
  }, [testing, duration]);
  if (!configuration) return null;
  const event = testing && configuration.sample ? sampleEvents[configuration.sample] : undefined;
  return <OverlayScene style={configuration.style} event={event} />;
}

function OverlaySource() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  return <Source key={hash} hash={hash} />;
}

createRoot(document.getElementById('root')!).render(<OverlaySource />);
