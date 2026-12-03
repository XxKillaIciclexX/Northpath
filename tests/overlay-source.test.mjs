import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { getRewardBoardRotationUrl, getRewardBoardUrl, readOverlayHash, starterOverlay, starterRewardBoard } from '../src/overlays/model.ts';
import { parseAccountOverlayDraft } from '../src/overlays/account-overlays.ts';
import { buildRewardTiles, chosenBoardRules, defaultBoard, parseBoardSettings } from '../src/overlays/reward-board-model.ts';
import { wikilyArtwork } from '../src/overlays/wikily-artwork.ts';
import { wikilyImageUrl } from '../src/overlays/wikily-image-url.ts';
import catalog from '../companion/src/reviewed-catalog.json' with { type: 'json' };
import wikilyIndex from '../src/overlays/wikily-reward-artwork.json' with { type: 'json' };

const hash = (style, extra = {}) => '#' + new URLSearchParams({ v: '1', style: JSON.stringify(style), ...extra });
const catalogArtwork = rule => wikilyArtwork(rule.reward, rule.catalogId).image;

test('account overlay drafts retain only fields needed for cross-browser editing', () => {
  const project = { ...starterRewardBoard, secret: 'ignore this', board: defaultBoard };
  const rule = { id: 'rose', trigger: 'gift', triggerLabel: 'Rose', giftId: '5655',
    reward: 'item', title: 'Stone', detail: '', quantity: 5, artworkHint: 'Stone', catalogId: 'Stone', command: 'ignore this' };
  const draft = { version: 1, project, rules: [rule], region: 'US', privateField: 'ignore this' };
  const parsed = parseAccountOverlayDraft(draft);
  assert.equal(parsed.project.id, project.id);
  assert.equal(parsed.region, 'US');
  assert.equal(parsed.rules[0].giftId, '5655');
  assert.equal(parsed.rules[0].catalogId, 'Stone');
  assert.deepEqual(parsed.project.board.pages, defaultBoard.pages);
  assert.ok(!JSON.stringify(parsed).includes('ignore this'));
  assert.equal(parseAccountOverlayDraft({ ...draft, rules: [rule, rule] }), null);
  assert.equal(parseAccountOverlayDraft({ ...draft, rules: [{ ...rule, giftId: 'invalid' }] }), null);
});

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
  const settings = parseBoardSettings({ columns: 5, ruleIds: ['rose'], tiles: [{ id: 'rose', artwork: '💎', tone: 'blue' }] });
  const chosen = chosenBoardRules([rule, { ...rule, id: 'other' }], settings.pages[0]);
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

test('existing boards migrate to one page and new pages retain their own rules and timers', () => {
  const legacy = { columns: 4, ruleIds: ['rose'], tiles: [] };
  const migrated = parseBoardSettings(legacy);
  assert.deepEqual(migrated.pages, [{ id: 'first-page', ruleIds: ['rose'], seconds: 10 }]);
  const pages = [...migrated.pages, { id: 'second-page', ruleIds: ['like'], seconds: 25 }];
  const rules = [{ id: 'rose' }, { id: 'like' }];
  const saved = parseBoardSettings(JSON.parse(JSON.stringify({ ...migrated, pages })));
  assert.deepEqual(saved.pages, pages);
  assert.deepEqual(saved.pages.map(page => chosenBoardRules(rules, page)), [[rules[0]], [rules[1]]]);
  assert.equal(parseBoardSettings({ ...migrated, pages: [pages[0], pages[0]] }), null);
  assert.equal(parseBoardSettings({ ...migrated, pages: [{ ...pages[0], seconds: 61 }] }), null);
});

test('a compressed OBS URL preserves page order, individual durations and up to ten tiles per page', () => {
  const tile = { trigger: 'Rose', badge: '', title: 'Stone', detail: '', quantity: 5, artwork: '🪨', tone: 'blue',
    giftImage: 'https://p16-webcast.tiktokcdn.com/img/rose.webp', layout: { artworkX: -15, textScale: 175, showGiftName: false } };
  const pages = Array.from({ length: 10 }, (_, index) => ({
    seconds: 2 + index, tiles: Array.from({ length: 10 }, (_, slot) => ({
      ...tile, trigger: `Gift ${index + 1} · ${slot + 1}`, quantity: index * 10 + slot + 1,
    })),
  }));
  const rotation = { position: 'center', scale: 100, columns: 5, pages };
  const url = new URL(getRewardBoardRotationUrl(rotation, 'https://northpath.ai'));
  assert.ok(url.href.length < 32767);
  assert.deepEqual(readOverlayHash(url.hash), { rotation });
  const encode = json => '#v=3&board=' + deflateRawSync(json).toString('base64url');
  for (const invalid of [[pages[0]], [...pages, pages[0]], [{ ...pages[0], seconds: 0 }, pages[1]],
    [{ ...pages[0], tiles: [] }, pages[1]], [{ ...pages[0], tiles: Array(11).fill(tile) }, pages[1]]]) {
    assert.equal(readOverlayHash(encode(JSON.stringify({ ...rotation, pages: invalid }))), null);
  }
  assert.equal(readOverlayHash(encode(' '.repeat(600_000) + JSON.stringify(rotation))), null);
  assert.equal(readOverlayHash('#v=3&board=bad-data'), null);
});

test('generating a fresh browser source changes the request URL and preserves the overlay snapshot', () => {
  const origin = 'https://northpath.ai';
  const tiles = [{ trigger: 'Rose', badge: '', title: 'Stone', detail: '', artwork: '🪨', tone: 'ember' }];
  const grid = { position: 'center', scale: 100, columns: 5 };
  const board = { ...grid, tiles };
  const rotation = { ...grid, pages: [{ seconds: 2, tiles }, { seconds: 6, tiles }] };
  for (const makeUrl of [
    revision => getRewardBoardUrl(board, origin, revision),
    revision => getRewardBoardRotationUrl(rotation, origin, revision),
  ]) {
    const original = new URL(makeUrl());
    const first = new URL(makeUrl('9ee180ec-1ddc-4725-ae87-9c8228e52ab7'));
    const second = new URL(makeUrl('09cdf5bf-92b7-4092-abe3-252de58045a0'));
    assert.equal(original.search, '');
    assert.equal(first.pathname, original.pathname);
    assert.equal(first.hash, original.hash);
    assert.equal(second.hash, original.hash);
    assert.match(first.search, /^\?rev=[\da-f-]+$/);
    assert.notEqual(second.search, first.search);
    assert.deepEqual(readOverlayHash(second.hash), readOverlayHash(original.hash));
  }
});

test('portrait margins persist in projects and in both static and rotating OBS URLs', () => {
  const margins = { left: 0, right: 93, top: 65, bottom: 170 };
  const project = { ...defaultBoard, portrait: { enabled: true, margins } };
  assert.deepEqual(parseBoardSettings(JSON.parse(JSON.stringify(project))).portrait, project.portrait);
  assert.deepEqual(parseBoardSettings({ ...project, portrait: { enabled: false, margins } }).portrait, { enabled: false, margins });

  const origin = 'https://northpath.ai';
  const tile = { trigger: 'Rose', badge: '', title: 'Stone', detail: '', quantity: 5, artwork: '🪨', tone: 'ember' };
  const grid = { position: 'center', scale: 100, columns: 2, portraitMargins: margins };
  const board = { ...grid, tiles: [tile] };
  const rotation = { ...grid, pages: [{ seconds: 2, tiles: [tile] }, { seconds: 6, tiles: [tile] }] };
  assert.deepEqual(readOverlayHash(new URL(getRewardBoardUrl(board, origin)).hash), { board });
  assert.deepEqual(readOverlayHash(new URL(getRewardBoardRotationUrl(rotation, origin)).hash), { rotation });
  for (const portraitMargins of [{ ...margins, left: -1 }, { ...margins, right: 201 }, { ...margins, top: '12' }, { ...margins, bottom: 9.5 }, {}]) {
    assert.equal(parseBoardSettings({ ...project, portrait: { enabled: true, margins: portraitMargins } }), null);
    assert.equal(readOverlayHash(new URL(getRewardBoardUrl({ ...board, portraitMargins }, origin)).hash), null);
    assert.equal(readOverlayHash(new URL(getRewardBoardRotationUrl({ ...rotation, portraitMargins }, origin)).hash), null);
  }
});

test('per-tile artwork, caption size and gift display survive saved settings and the OBS link', () => {
  const rule = { id: 'rose', trigger: 'gift', giftId: '5655', triggerLabel: 'Rose', title: 'Stone', reward: 'item',
    detail: '', quantity: 5, artworkHint: 'Stone Resources' };
  const layout = { artworkX: -15, artworkY: 20, artworkScale: 130, textScale: 165, giftScale: 75, showGiftName: false };
  const project = { ...defaultBoard, tiles: [{ id: 'rose', artwork: '', layout }] };
  const settings = parseBoardSettings(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(settings.tiles[0].layout, layout);
  const giftImage = 'https://p16-webcast.tiktokcdn.com/img/rose.webp';
  const images = new Map([['5655', giftImage]]);
  const [gift] = buildRewardTiles([rule], settings, images);
  assert.deepEqual(gift.layout, layout);
  assert.equal(gift.trigger, 'Rose');
  assert.equal(gift.giftImage, giftImage);
  const [follow] = buildRewardTiles([{ ...rule, trigger: 'follow', triggerLabel: 'New follower' }], settings, images);
  assert.deepEqual(follow.layout, { artworkX: -15, artworkY: 20, artworkScale: 130, textScale: 165 });
  assert.equal(follow.badge, '⭐');
  const board = { position: 'center', scale: 100, columns: 5, tiles: [gift, follow] };
  const boardHash = value => '#v=2&board=' + Buffer.from(JSON.stringify(value)).toString('base64url');
  assert.deepEqual(readOverlayHash(boardHash(board)), { board });
  for (const invalid of [{ artworkX: -26 }, { artworkY: '10' }, { artworkScale: 176 }, { textScale: 59 }, { textScale: 176 },
    { giftScale: 49 }, { showGiftName: 0 }, []]) {
    assert.equal(parseBoardSettings({ ...project, tiles: [{ ...project.tiles[0], layout: invalid }] }), null);
    assert.equal(readOverlayHash(boardHash({ ...board, tiles: [{ ...gift, layout: invalid }] })), null);
  }
});

test('reward images match by catalog ID and retain the emoji fallback in OBS', () => {
  const rule = { id: 'rose', trigger: 'gift', triggerLabel: 'Rose', title: 'Stone', reward: 'item', catalogId: 'Stone',
    detail: '', quantity: 5, artworkHint: 'Stone Resources' };
  const art = wikilyArtwork('item', 'Stone');
  const dodo = wikilyArtwork('dinosaur', 'Dodo');
  assert.ok(art.image.endsWith('stone_icon.webp'));
  assert.ok(dodo.image.endsWith('dodo_character_bp_c.webp'));
  assert.equal(wikilyArtwork('dinosaur', 'Stone').image, undefined);
  const settings = { ...defaultBoard, tiles: [{ id: 'rose', artwork: '💎', useWikily: true }] };
  const [tile] = buildRewardTiles([rule], settings, undefined, catalogArtwork);
  assert.equal(tile.rewardImage, art.image);
  assert.equal(tile.artwork, '💎');
  const board = { position: 'center', scale: 100, columns: 5, tiles: [tile] };
  const hash = '#v=2&board=' + Buffer.from(JSON.stringify(board)).toString('base64url');
  assert.deepEqual(readOverlayHash(hash), { board });

  const manual = { ...settings, tiles: [{ ...settings.tiles[0], wikilyUrl: dodo.image }] };
  assert.equal(buildRewardTiles([rule], manual)[0].rewardImage, dodo.image);
  manual.tiles[0].useWikily = false;
  assert.equal(buildRewardTiles([rule], manual)[0].rewardImage, undefined);
});

test('the artwork snapshot maps verified rewards to Wikily pages and valid media', () => {
  for (const [kind, reward] of [['items', 'item'], ['dinosaurs', 'dinosaur']]) {
    const verifiedIds = new Set(catalog[kind].filter(entry => entry.enabled && entry.verified && entry.blueprint).map(entry => entry.id));
    for (const id of Object.keys(wikilyIndex[kind])) {
      assert.ok(verifiedIds.has(id), id);
      const { page, image } = wikilyArtwork(reward, id);
      assert.match(page, new RegExp(`^https://wikily\\.gg/ark-survival-ascended/${kind}/[a-z0-9-]+$`));
      assert.ok(image, id);
      assert.equal(wikilyImageUrl(image), image, id);
    }
  }
  assert.equal(wikilyArtwork('item', '__proto__').image, undefined);
  assert.ok(wikilyArtwork('item', 'ElectricalGenerator').page.endsWith('/power-generator'));
  assert.ok(wikilyArtwork('dinosaur', 'WoollyRhino').image.endsWith('rhino_character_bp_c.webp'));
  assert.ok(wikilyArtwork('dinosaur', 'TekRex').image.endsWith('bionicrex_character_bp_c.webp'));
  assert.ok(wikilyArtwork('dinosaur', 'Aureliax').image.endsWith('snowdragon_character_bp_c.webp'));
});

test('a board-wide artwork default respects tile overrides and missing images', () => {
  const rule = { id: 'rose', trigger: 'gift', triggerLabel: 'Rose', title: 'Stone', reward: 'item', catalogId: 'Stone',
    detail: '', quantity: 5, artworkHint: 'Stone Resources' };
  const rules = [rule, { ...rule, id: 'custom' }, { ...rule, id: 'emoji' }, { ...rule, id: 'missing', catalogId: 'unknown' }];
  const settings = parseBoardSettings({ ...defaultBoard, preferWikily: true,
    tiles: [{ id: 'custom', artwork: '💎' }, { id: 'emoji', artwork: '', useWikily: false }] });
  const [automatic, custom, emoji, missing] = buildRewardTiles(rules, settings, undefined, catalogArtwork);
  assert.equal(automatic.rewardImage, catalogArtwork(rule));
  assert.equal(custom.rewardImage, undefined);
  assert.equal(custom.artwork, '💎');
  assert.equal(emoji.rewardImage, undefined);
  assert.equal(missing.rewardImage, undefined);
  assert.ok(missing.artwork);
});

test('Wikily media links are normalized and other image hosts are rejected', () => {
  const { image, page } = wikilyArtwork('item', 'Stone');
  const sourcePath = new URL(image).pathname;
  const optimized = 'https://img.wikily.gg/unsafe/w:640/' + Buffer.from(image).toString('base64url');
  assert.equal(wikilyImageUrl(image), image);
  assert.equal(wikilyImageUrl(optimized), image);
  assert.equal(wikilyImageUrl('https://wikily.gg/api/media' + sourcePath + '?w=96'), image);
  for (const value of [page, 'http://media.wikily.gg' + sourcePath, 'https://media.wikily.gg.example.com' + sourcePath,
    'https://img.wikily.gg/unsafe/w:640/' + Buffer.from('https://example.com/image.webp').toString('base64url'),
    image.replace('.webp', '.svg')]) assert.equal(wikilyImageUrl(value), undefined);
});
