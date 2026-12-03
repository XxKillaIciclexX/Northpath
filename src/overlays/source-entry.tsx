import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import OverlayScene from './OverlayScene';
import RewardBoardScene, { RotatingRewardBoard } from './RewardBoardScene';
import { readOverlayHash, sampleEvents } from './model';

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
