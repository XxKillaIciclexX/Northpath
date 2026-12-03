import assert from 'node:assert/strict';
import test from 'node:test';
import { readOverlayHash, starterOverlay } from '../src/overlays/model.ts';
import { buildRewardTiles, chosenBoardRules, defaultBoard } from '../src/overlays/reward-board-model.ts';

const hash = (style, extra = {}) => '#' + new URLSearchParams({ v: '1', style: JSON.stringify(style), ...extra });

test('the browser source preserves text and ignores fields outside its versioned format', () => {
  const style = { ...starterOverlay.style, title: 'The North Pack 🎮 #1', subtitle: 'ARK & friends', token: 'discard me' };
  const { token: _ignored, ...expected } = style;
  assert.deepEqual(readOverlayHash(hash(style, { test: 'likes' })), { style: expected, sample: 'likes' });
  assert.deepEqual(readOverlayHash(hash(style, { test: 'unknown' })), { style: expected, sample: null });
});

test('the browser source ignores unsupported, oversized, and malformed settings', () => {
  const { style } = starterOverlay;
  for (const invalid of [hash(style, { v: '2' }), hash({ ...style, accent: 'url(https://example.com)' }),
    hash({ ...style, position: '__proto__' }), hash({ ...style, scale: 999 }), hash({ ...style, duration: 0 }),
    hash({ ...style, title: 'x'.repeat(5000) }), '#v=1&style=not-json']) {
    assert.equal(readOverlayHash(invalid), null);
  }
});

test('the board source preserves triggers, rewards and quantities in a bounded snapshot', () => {
  const rule = { id: 'rose', trigger: 'gift', triggerLabel: 'Rose', title: 'Stone', reward: 'item',
    detail: '', quantity: 5, artworkHint: 'Stone Resources' };
  const settings = { ...defaultBoard, ruleIds: ['rose'], tiles: [{ id: 'rose', artwork: '💎', tone: 'blue' }] };
  const tiles = buildRewardTiles(chosenBoardRules([rule, { ...rule, id: 'other' }], settings), settings);
  assert.deepEqual(tiles, [{ trigger: 'Rose', badge: '🌹', title: 'Stone', detail: '', quantity: 5, artwork: '💎', tone: 'blue' }]);
  const board = { position: 'center', scale: 100, columns: 5, tiles };
  const boardHash = value => '#v=2&board=' + Buffer.from(JSON.stringify(value)).toString('base64url');
  assert.deepEqual(readOverlayHash(boardHash(board)), { board });
  assert.equal(readOverlayHash(boardHash({ ...board, tiles: Array(11).fill(tiles[0]) })), null);
  assert.equal(readOverlayHash(boardHash({ ...board, tiles: [{ ...tiles[0], tone: 'arbitrary' }] })), null);
});
