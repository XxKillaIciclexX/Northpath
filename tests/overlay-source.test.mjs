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
  const rule = { id: 'rose', trigger: 'gift', giftId: '5655', triggerLabel: 'Rose', title: 'Stone', reward: 'item',
    detail: '', quantity: 5, artworkHint: 'Stone Resources' };
  const giftImage = 'https://p16-webcast.tiktokcdn.com/img/rose.webp';
  const settings = { ...defaultBoard, ruleIds: ['rose'], tiles: [{ id: 'rose', artwork: '💎', tone: 'blue' }] };
  const chosen = chosenBoardRules([rule, { ...rule, id: 'other' }], settings);
  const tiles = buildRewardTiles(chosen, settings, new Map([['5655', giftImage], ['Rose', 'https://p2-webcast.tiktokcdn.com/other.webp']]));
  assert.deepEqual(tiles, [{ trigger: 'Rose', badge: '', giftImage, title: 'Stone', detail: '', quantity: 5, artwork: '💎', tone: 'blue' }]);
  assert.equal(buildRewardTiles(chosen, settings)[0].badge, '');
  const board = { position: 'center', scale: 100, columns: 5, tiles };
  const boardHash = value => '#v=2&board=' + Buffer.from(JSON.stringify(value)).toString('base64url');
  assert.deepEqual(readOverlayHash(boardHash(board)), { board });
  const legacy = { ...board, tiles: [{ ...tiles[0], badge: '🌹', giftImage: undefined }] };
  assert.equal(readOverlayHash(boardHash(legacy)).board.tiles[0].badge, '🌹');
  for (const invalid of ['http://p16-webcast.tiktokcdn.com/img/rose.webp', 'https://p16-webcast.tiktokcdn.com.example.com/rose.webp',
    'https://user@p16-webcast.tiktokcdn.com/img/rose.webp', 'data:image/svg+xml,<svg/>']) {
    const rejected = readOverlayHash(boardHash({ ...board, tiles: [{ ...tiles[0], giftImage: invalid }] }));
    assert.equal(rejected.board.tiles[0].giftImage, undefined);
    assert.equal(rejected.board.tiles[0].trigger, 'Rose');
  }
  assert.equal(readOverlayHash(boardHash({ ...board, tiles: Array(11).fill(tiles[0]) })), null);
  assert.equal(readOverlayHash(boardHash({ ...board, tiles: [{ ...tiles[0], tone: 'arbitrary' }] })), null);
});
