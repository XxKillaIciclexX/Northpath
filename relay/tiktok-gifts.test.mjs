import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createRelay } from './relay.mjs';
import { createGiftCatalog } from './tiktok-gifts.mjs';

const catalogOrigin = 'https://eulerstream-tiktok.f00699f0017e82344b8bed18c38dab38.r2.cloudflarestorage.com';
const site = 'https://northpath.test';
const gift = (id, name, diamond_count, extra = {}) => ({ id, name, diamond_count, ...extra });

test('regional catalogs cache independently and return selectable gift IDs without leaking the provider key', async () => {
  const calls = [];
  const catalogs = {
    US: [gift(5655, 'Rose', 1), gift(9001, 'US gift', 100), gift(9002, 'Locked', 20, { lock_info: { lock: true } }),
      gift(9003, 'Expired', 30, { expiration_timestamp: 100 }), gift('null', 'Invalid', 5)],
    GB: [gift(5655, 'Rose', 1), gift('9004', 'UK gift', 10, { image: { url_list: ['https://p16-webcast.tiktokcdn.com/img/example.webp'] } })],
  };
  const load = createGiftCatalog({ apiKey: 'fixture-api-key', now: () => 5000000, async fetcher(url, options) {
    calls.push(url.hostname);
    assert.equal(options.redirect, 'error');
    if (url.hostname === 'api.eulerstream.com') {
      assert.equal(options.headers['x-api-key'], 'fixture-api-key');
      const region = url.searchParams.get('region');
      assert.equal(url.searchParams.get('webcast_language'), 'en');
      return Response.json({ url: `${catalogOrigin}/gifts/region/en-${region}-gifts.json?signature=fixture` });
    }
    assert.equal(options.headers, undefined);
    return Response.json({ data: { gifts: catalogs[/en-([A-Z]{2})-/.exec(url.pathname)[1]] } });
  } });
  const [us, sameUs, gb] = await Promise.all([load('US'), load('US'), load('GB')]);
  assert.equal(us, sameUs);
  assert.equal(await load('US'), us);
  assert.deepEqual(us.gifts.map(gift => [gift.id, gift.name]), [['5655', 'Rose'], ['9001', 'US gift']]);
  assert.deepEqual(gb.gifts.map(gift => [gift.id, gift.name]), [['5655', 'Rose'], ['9004', 'UK gift']]);
  assert.equal(gb.gifts[1].image, 'https://p16-webcast.tiktokcdn.com/img/example.webp');
  assert.deepEqual(calls.sort(), ['api.eulerstream.com', 'api.eulerstream.com', new URL(catalogOrigin).hostname, new URL(catalogOrigin).hostname]);
  await assert.rejects(load('__proto__'), /Unknown TikTok region/);
});

test('provider failures only reuse a recent catalog for the requested region', async () => {
  let time = 0;
  let fail = false;
  let providerCalls = 0;
  const load = createGiftCatalog({ now: () => time, async fetcher(url) {
    if (url.hostname === 'api.eulerstream.com') {
      providerCalls++;
      if (fail) return Response.json({}, { status: 429 });
      return Response.json({ url: `${catalogOrigin}/gifts/region/en-CA-gifts.json` });
    }
    return Response.json({ data: { gifts: [gift(5655, 'Rose', 1)] } });
  } });
  assert.equal((await load('CA')).stale, false);
  await assert.rejects(load('JP'), /Regional gift catalog unavailable/);
  time = 12 * 60 * 60 * 1000;
  fail = true;
  assert.equal((await load('CA')).stale, true);
  assert.equal((await load('CA')).region, 'CA');
  assert.equal(providerCalls, 3);
  time = 8 * 24 * 60 * 60 * 1000;
  await assert.rejects(load('CA'), /Regional gift catalog unavailable/);
});

test('only signed-in streamers can request a supported catalog through the relay', async t => {
  const regions = [];
  const server = createRelay({ config: { origin: site }, store: {
    authenticate: async token => token === 'streamer-token' ? '238fc7ec-c121-4ee4-8a67-f9bed33eb901' : null,
  }, getGiftCatalog: async region => {
    regions.push(region);
    return { region, refreshedAt: '2026-12-03T00:00:00.000Z', stale: false, gifts: [{ id: '5655', name: 'Rose', coins: 1 }] };
  } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const request = (region, token = 'streamer-token') => fetch(`http://127.0.0.1:${server.address().port}/v1/pilot`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, Origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'gift-catalog', region }),
  });
  assert.equal((await request('GB', 'wrong-token')).status, 401);
  assert.equal((await request('ZZ')).status, 400);
  assert.equal((await (await request('GB')).json()).gifts[0].id, '5655');
  assert.deepEqual(regions, ['GB']);
});
