import assert from 'node:assert/strict';
import test from 'node:test';
import { readOverlayHash, starterOverlay } from '../src/overlays/model.ts';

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
