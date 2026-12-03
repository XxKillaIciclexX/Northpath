import { useEffect, useState, type CSSProperties } from 'react';
import type { RewardBoard, RewardBoardRotation } from './model';
import { portraitSize, type RewardTile } from './reward-board-model';
import './overlay-scene.css';
import './reward-board.css';

function RewardArtwork({ tile }: { tile: RewardTile }) {
  const [imageFailed, setImageFailed] = useState(false);
  return <span className="reward-tile-art" aria-hidden="true">
    {tile.rewardImage && !imageFailed ? <img className="reward-tile-art-image" src={tile.rewardImage} alt="" referrerPolicy="no-referrer"
      onError={() => setImageFailed(true)} /> : tile.artwork}
  </span>;
}

export default function RewardBoardScene({ board, slots = board.tiles.length }: { board: RewardBoard; slots?: number }) {
  if (!board.tiles.length) return null;
  const { portraitMargins } = board;
  const columns = portraitMargins ? 2 : Math.min(board.columns, slots);
  const portraitRows = Math.ceil(board.tiles.length / 2);
  const grid = {
    '--board-columns': columns, '--board-rows': Math.ceil(slots / columns), '--board-scale': board.scale / 100,
    ...(portraitMargins && {
      '--portrait-rows': portraitRows,
      '--portrait-left': `${portraitMargins.left * 100 / portraitSize.width}cqw`,
      '--portrait-right': `${portraitMargins.right * 100 / portraitSize.width}cqw`,
      '--portrait-top': `${portraitMargins.top * 100 / portraitSize.height}cqh`,
      '--portrait-bottom': `${portraitMargins.bottom * 100 / portraitSize.height}cqh`,
    }),
  } as CSSProperties;
  return <div className="stream-overlay-stage reward-board-stage" data-layout={portraitMargins ? 'portrait' : undefined}>
    <div className="stream-overlay-anchor" data-position={board.position}>
      <ul className="reward-board" style={grid} aria-label="TikTok triggers and ARK rewards">
        {board.tiles.map((tile, index) => {
          const { artworkX = 0, artworkY = 0, artworkScale = 100, giftScale = 100, textScale = 100, showGiftName = true } = tile.layout ?? {};
          const layout = tile.layout && {
            '--artwork-x': artworkX / 100, '--artwork-y': artworkY / 100,
            '--artwork-scale': artworkScale / 100, '--gift-scale': giftScale / 100,
            '--reward-text-scale': textScale / 100,
          } as CSSProperties;
          return <li className="reward-tile" data-tone={tile.tone} data-portrait-side={portraitMargins && (index < portraitRows ? 'left' : 'right')}
            data-trigger-art={tile.giftImage ? 'gift' : tile.badge ? 'badge' : undefined}
            key={index} style={layout}
            aria-label={showGiftName ? undefined : `${tile.trigger} → ${tile.title}`}>
            <div className="reward-tile-face">
              {showGiftName && <span className="reward-tile-trigger">{tile.trigger}</span>}
              <RewardArtwork key={tile.rewardImage ?? ''} tile={tile} />
              <div className="reward-tile-caption">
                <span className="reward-tile-title">{tile.quantity !== undefined && <strong>×{tile.quantity} </strong>}{tile.title}</span>
                {tile.detail && <span className="reward-tile-detail">{tile.detail}</span>}
              </div>
            </div>
            {tile.giftImage ? <img key={tile.giftImage} className="reward-tile-gift-image" src={tile.giftImage} alt="" referrerPolicy="no-referrer"
              onError={event => { event.currentTarget.hidden = true; }} />
              : tile.badge && <span className="reward-tile-badge" aria-hidden="true">{tile.badge}</span>}
          </li>;
        })}
      </ul>
    </div>
  </div>;
}

export function RotatingRewardBoard({ rotation }: { rotation: RewardBoardRotation }) {
  const { pages, ...grid } = rotation;
  const [currentPage, setCurrentPage] = useState(0);
  const seconds = pages[currentPage].seconds;
  const slots = Math.max(...pages.map(page => page.tiles.length));
  useEffect(() => {
    const timeout = window.setTimeout(() => setCurrentPage((currentPage + 1) % pages.length), seconds * 1000);
    return () => window.clearTimeout(timeout);
  }, [currentPage, pages.length, seconds]);

  return <>{pages.map(({ tiles }, index) => <div key={index} hidden={index !== currentPage}>
    <RewardBoardScene board={{ ...grid, tiles }} slots={slots} />
  </div>)}</>;
}
