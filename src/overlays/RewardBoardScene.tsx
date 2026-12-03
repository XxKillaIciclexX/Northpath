import type { CSSProperties } from 'react';
import type { RewardBoard } from './model';
import './overlay-scene.css';
import './reward-board.css';

export default function RewardBoardScene({ board }: { board: RewardBoard }) {
  if (!board.tiles.length) return null;
  const columns = Math.min(board.columns, board.tiles.length);
  const grid = {
    '--board-columns': columns, '--board-rows': Math.ceil(board.tiles.length / columns), '--board-scale': board.scale / 100,
  } as CSSProperties;
  return <div className="stream-overlay-stage reward-board-stage">
    <div className="stream-overlay-anchor" data-position={board.position}>
      <ul className="reward-board" style={grid} aria-label="TikTok triggers and ARK rewards">
        {board.tiles.map((tile, index) => <li className="reward-tile" data-tone={tile.tone} key={index}>
          <div className="reward-tile-face">
            <span className="reward-tile-trigger">{tile.trigger}</span>
            <span className="reward-tile-art" aria-hidden="true">{tile.artwork}</span>
            <div className="reward-tile-caption">
              <span className="reward-tile-title">{tile.quantity !== undefined && <strong>×{tile.quantity} </strong>}{tile.title}</span>
              {tile.detail && <span className="reward-tile-detail">{tile.detail}</span>}
            </div>
          </div>
          {tile.giftImage ? <img key={tile.giftImage} className="reward-tile-gift-image" src={tile.giftImage} alt="" referrerPolicy="no-referrer"
            onError={event => { event.currentTarget.hidden = true; }} />
            : tile.badge && <span className="reward-tile-badge" aria-hidden="true">{tile.badge}</span>}
        </li>)}
      </ul>
    </div>
  </div>;
}
