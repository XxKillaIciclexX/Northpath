import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { downloadStreamerUpdate, findStreamerUpdate } from '../scripts/windows/StreamerUpdate.mjs';

const payload = Buffer.from('Windows setup test fixture');
const digest = createHash('sha256').update(payload).digest('hex');
const release = version => {
  const tag = `streamer-v${version}-win-x64`;
  const name = `IcePackCompanionStreamer-${version}-win-x64-Setup.exe`;
  return { draft: false, tag_name: tag, assets: [{ name, size: payload.length, state: 'uploaded', digest: `sha256:${digest}`,
    browser_download_url: `https://github.com/XxKillaIciclexX/Northpath/releases/download/${tag}/${name}` }] };
};

test('updater picks the newest published Streamer installer with an official SHA-256 digest', () => {
  const draft = { ...release('9.2'), draft: true };
  const unverified = release('9.1');
  unverified.assets[0].digest = null;
  const unexpected = release('9.0');
  unexpected.assets[0].browser_download_url = 'https://elsewhere.example/Setup.exe';
  assert.equal(findStreamerUpdate([release('5.9'), draft, unverified, release('5.10'), unexpected, release('5.8')], '5.8').version, '5.10');
  assert.equal(findStreamerUpdate([release('5.10'), release('5.9')], '5.10'), undefined);
});

test('updates are saved only after checking the CDN redirect, size, and SHA-256', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'streamer-update-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const update = findStreamerUpdate([release('5.11')], '5.10');
  const path = await downloadStreamerUpdate(update, { directory, fetcher: async url => url.hostname === 'github.com'
    ? Response.redirect('https://release-assets.githubusercontent.com/test-file') : new Response(payload) });
  assert.deepEqual(await readFile(path), payload);
  await Promise.all([
    assert.rejects(downloadStreamerUpdate(update, { directory, fetcher: async () => Response.redirect('https://external.example/Setup.exe') }), /location/),
    assert.rejects(downloadStreamerUpdate(update, { directory, fetcher: async () => new Response(Buffer.alloc(payload.length)) }), /SHA-256/),
    assert.rejects(downloadStreamerUpdate(update, { directory, fetcher: async () => new Response(Buffer.alloc(payload.length + 1)) }), /size/),
  ]);
  assert.equal((await readdir(directory)).length, 1);
});
