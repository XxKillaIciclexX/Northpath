import type { CSSProperties } from 'react';
import type { OverlayStyle } from './model';
import './overlay-scene.css';

type EventCopy = { title: string; subtitle: string };

export default function OverlayScene({ style, event }: { style: OverlayStyle; event?: EventCopy }) {
  const copy = event && style.mode === 'alert' ? {
    title: style.alertTitle.trim() || event.title,
    subtitle: style.alertSubtitle.trim() || event.subtitle,
  } : event ?? style;
  if ((!event && style.mode === 'alert') || (!copy.title.trim() && !copy.subtitle.trim())) return null;
  const variables = {
    '--overlay-accent': style.accent,
    '--overlay-text': style.color,
    '--overlay-alpha': style.opacity / 100,
    '--overlay-scale': style.scale / 100,
  } as CSSProperties;
  return <div className="stream-overlay-stage" aria-live="polite">
    <div className="stream-overlay-anchor" data-position={style.position}>
      <div className="stream-overlay-graphic" data-template={style.template} data-motion={event ? style.motion : undefined} style={variables}>
        <div className="stream-overlay-copy">
          {copy.title.trim() && <p className="stream-overlay-title">{copy.title}</p>}
          {copy.subtitle.trim() && <p className="stream-overlay-subtitle">{copy.subtitle}</p>}
        </div>
      </div>
    </div>
  </div>;
}
