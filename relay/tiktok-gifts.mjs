import regions from './tiktok-gift-regions.json' with { type: 'json' };

const apiEndpoint = 'https://api.eulerstream.com/webcast/gifts';
const catalogHost = 'eulerstream-tiktok.f00699f0017e82344b8bed18c38dab38.r2.cloudflarestorage.com';
const freshFor = 6 * 60 * 60 * 1000;
const usableFor = 7 * 24 * 60 * 60 * 1000;

export const isGiftRegion = region => typeof region === 'string' && Object.hasOwn(regions, region);

async function readJson(response, limit) {
  if (!response.ok || !response.body) throw Error('Gift provider request failed.');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > limit) throw Error('Gift catalog response is too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'));
}

function giftImage(gift) {
  const urls = gift.image?.url_list;
  if (!Array.isArray(urls)) return;
  return urls.find(value => {
    const url = typeof value === 'string' && value.length <= 2048 ? URL.parse(value) : null;
    return url?.protocol === 'https:' && /^p\d+-webcast\.tiktokcdn\.com$/.test(url.hostname) &&
      !url.port && !url.username && !url.password;
  });
}

function normalizeCatalog(rows, time) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Gift provider returned an empty catalog.');
  const gifts = new Map();
  for (const gift of rows) {
    if (!gift || (typeof gift.id !== 'string' && !Number.isSafeInteger(gift.id))) continue;
    const id = String(gift.id);
    const name = typeof gift.name === 'string' ? gift.name.trim() : '';
    const coins = gift.diamond_count;
    const expiry = gift.expiration_timestamp;
    if (!/^[1-9]\d{0,19}$/.test(id) || !name || name.length > 120 || !Number.isSafeInteger(coins) || coins < 1 ||
        gift.lock_info?.lock === true || (Number.isSafeInteger(expiry) && expiry > 0 && expiry <= time / 1000)) continue;
    gifts.set(id, { id, name, coins, image: giftImage(gift) });
  }
  if (!gifts.size) throw Error('Gift provider returned no usable entries.');
  return [...gifts.values()].sort((a, b) => a.coins - b.coins || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function createGiftCatalog({ apiKey, fetcher = fetch, now = Date.now } = {}) {
  const cache = new Map();

  async function fetchCatalog(region) {
    const url = new URL(apiEndpoint);
    url.search = new URLSearchParams({ region, webcast_language: 'en', redirect: 'false' });
    const options = { signal: AbortSignal.timeout(10000), redirect: 'error' };
    const result = await readJson(await fetcher(url, { ...options, ...(apiKey && { headers: { 'x-api-key': apiKey } }) }), 16 * 1024);
    const catalog = typeof result?.url === 'string' ? URL.parse(result.url) : null;
    if (catalog?.origin !== 'https://' + catalogHost || catalog.username || catalog.password ||
        catalog.pathname !== `/gifts/region/en-${region}-gifts.json`) throw Error('Gift provider returned an unexpected catalog URL.');
    const payload = await readJson(await fetcher(catalog, options), 20 * 1024 * 1024);
    const time = now();
    return { region, refreshedAt: new Date(time).toISOString(), stale: false, gifts: normalizeCatalog(payload?.data?.gifts, time) };
  }

  return async function getCatalog(region) {
    if (!isGiftRegion(region)) throw Error('Unknown TikTok region.');
    const entry = cache.get(region) ?? {};
    cache.set(region, entry);
    if (entry.snapshot && now() - entry.updatedAt < freshFor) return entry.snapshot;
    if (entry.pending) return entry.pending;
    const lastAvailable = () => {
      if (entry.snapshot && now() - entry.updatedAt < usableFor) return { ...entry.snapshot, stale: true };
      throw Error('Regional gift catalog unavailable.');
    };
    if (now() < (entry.retryAt ?? 0)) return lastAvailable();
    entry.pending = fetchCatalog(region).then(snapshot => {
      entry.snapshot = snapshot;
      entry.updatedAt = now();
      return snapshot;
    }).catch(() => {
      entry.retryAt = now() + 60000;
      return lastAvailable();
    }).finally(() => { entry.pending = undefined; });
    return entry.pending;
  };
}
