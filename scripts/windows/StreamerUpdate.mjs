import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const repository = 'XxKillaIciclexX/Northpath';
const releases = `https://api.github.com/repos/${repository}/releases?per_page=30`;
const downloadHosts = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const limit = 128 * 1024 * 1024;
const versionPattern = /^(\d{1,4})\.(\d{1,4})$/;
const versionNumber = version => Number(version.split('.')[0]) * 10000 + Number(version.split('.')[1]);

export function findStreamerUpdate(items, currentVersion) {
  if (!versionPattern.test(currentVersion) || !Array.isArray(items)) throw Error('Could not read Windows release information.');
  let best;
  for (const release of items) {
    const version = /^streamer-v(\d{1,4}\.\d{1,4})-win-x64$/.exec(release?.tag_name)?.[1];
    if (!version || release.draft !== false || !Array.isArray(release.assets) ||
        versionNumber(version) <= versionNumber(best?.version ?? currentVersion)) continue;
    const name = `IcePackCompanionStreamer-${version}-win-x64-Setup.exe`;
    const url = `https://github.com/${repository}/releases/download/${release.tag_name}/${name}`;
    const asset = release.assets?.find(asset => asset?.name === name && asset.browser_download_url === url && asset.state === 'uploaded' &&
      /^sha256:[a-f0-9]{64}$/.test(asset.digest) && Number.isSafeInteger(asset.size) && asset.size > 0 && asset.size <= limit);
    if (asset) best = { version, name, url, size: asset.size, digest: asset.digest.slice(7) };
  }
  return best;
}

async function check(current, signal) {
  const response = await fetch(releases, { signal, redirect: 'error', headers: { Accept: 'application/vnd.github+json' } });
  if (!response.ok) throw Error('Could not reach Northpath releases. Try again later.');
  return findStreamerUpdate(await response.json(), current);
}

export async function downloadStreamerUpdate(update, { fetcher = fetch, directory = tmpdir() } = {}) {
  const signal = AbortSignal.timeout(180000);
  let url = new URL(update.url);
  let response;
  for (let request = 0; request < 4; request++) {
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !downloadHosts.has(url.hostname)) throw Error('Unexpected Windows download location.');
    response = await fetcher(url, { signal, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) throw Error('Missing Windows download location.');
    url = new URL(location, url);
  }
  if (!response?.ok || !response.body) throw Error('Could not download the Windows update.');

  const folder = await mkdtemp(join(directory, 'icepack-update-'));
  const path = join(folder, update.name);
  const hash = createHash('sha256');
  let size = 0;
  try {
    await pipeline(response.body, async function* (source) {
      for await (const chunk of source) {
        size += chunk.byteLength;
        if (size > update.size) throw Error('Windows update exceeds its published size.');
        hash.update(chunk);
        yield chunk;
      }
    }, createWriteStream(path, { flags: 'wx' }), { signal });
    if (size !== update.size || hash.digest('hex') !== update.digest) throw Error('The Windows update failed its SHA-256 check.');
    return path;
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const [action, requestedVersion] = process.argv.slice(2);
  const { version } = JSON.parse(await readFile(new URL('../../streamer-install.json', import.meta.url), 'utf8'));
  const update = await check(version, AbortSignal.timeout(12000));
  if (action === 'check') return { version: update?.version ?? null };
  if (action !== 'download' || !update || update.version !== requestedVersion) throw Error('The available Windows version changed. Check again.');
  return { path: await downloadStreamerUpdate(update) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await main())); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
