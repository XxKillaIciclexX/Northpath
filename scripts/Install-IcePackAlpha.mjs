import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { handleInterruption, installPackages, launchInstalled } from './Test-IcePackCleanInstall.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const signal = handleInterruption();
const companionSource = join(here, '..', 'companion');
const releasePath = join(companionSource, 'src', 'icepack-release.json');
const bundledBridgeHash = 'd5e01c01ae423f58541024114a30ffb6c1c104c216e1965c6db62df13bb4720e';
const bundledCompanionDashboardHash = 'e708b3196be892a191bd2f964f31e1358b34075c10736b5f35b59c464547e3f1';
const bundledCompanionCatalogHash = 'd7cb27a4491b5ad5d08ba531b1b198152ff05aac24478f1f84b7407e4ce446be';
const bundledEngineDashboardHash = '847d9f1014035f503211f7262fdfc9b74da25f1ded15746a27ae02d158226fe3';
const bundledEngineRulesHash = 'b26538a9b27513f6b91274a2ec75877605a7f61091d40c408d637061a33fff46';

async function sha256(file) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(file)) sha.update(chunk);
  return sha.digest('hex');
}

async function verifyArchive(source, copy, expected, label) {
  if (!/^[a-f0-9]{64}$/i.test(expected ?? '')) {
    throw new Error(`Provide the verified SHA-256 for the ${label} ZIP`);
  }
  await copyFile(source, copy);
  const hash = await sha256(copy);
  if (hash !== expected.toLowerCase()) throw new Error(`${label} ZIP SHA-256 mismatch`);
  console.log(`PASS ${label} ZIP SHA-256`);
  return hash;
}

async function stageFirstRun(staged, companion, engine, releaseBytes) {
  const bridge = join(companion, 'agent-bridge', 'bridge.mjs');
  if (await sha256(bridge) !== bundledBridgeHash) {
    throw new Error('The Companion ZIP bridge does not match the supported v3.1 source bundle');
  }
  const dashboard = join(companion, 'src', 'App.tsx');
  if (await sha256(dashboard) !== bundledCompanionDashboardHash) {
    throw new Error('The Companion ZIP dashboard does not match the supported v3.1 source bundle');
  }
  const catalog = join(companion, 'src', 'catalog.json');
  if (await sha256(catalog) !== bundledCompanionCatalogHash) {
    throw new Error('The Companion ZIP catalog does not match the supported v3.1 source bundle');
  }
  const rules = join(engine, 'icepack-custom-rules.mjs');
  if (await sha256(rules) !== bundledEngineRulesHash) {
    throw new Error('The ARK Engine ZIP custom rules do not match the supported v3.2 engine source bundle');
  }
  const engineDashboard = join(engine, 'public', 'index.html');
  if (await sha256(engineDashboard) !== bundledEngineDashboardHash) {
    throw new Error('The ARK Engine ZIP dashboard does not match the supported v3.2 engine source bundle');
  }
  await copyFile(join(here, 'engine-overlay', 'icepack-custom-rules.mjs'), rules);
  await copyFile(join(here, 'engine-overlay', 'public', 'index.html'), engineDashboard);
  await copyFile(join(companionSource, 'src', 'App.tsx'), dashboard);
  await copyFile(join(companionSource, 'src', 'GiftLibrary.tsx'), join(companion, 'src', 'GiftLibrary.tsx'));
  await mkdir(join(staged, 'relay'), { recursive: true });
  for (const name of ['player-effects.mjs', 'player-effects.d.mts', 'tiktok-gift-regions.json']) {
    await copyFile(join(here, '..', 'relay', name), join(staged, 'relay', name));
  }
  await copyFile(join(companionSource, 'src', 'catalog.json'), catalog);
  await writeFile(join(companion, 'src', 'icepack-release.json'), releaseBytes);
  for (const name of ['bridge.mjs', 'draft-preview.mjs', 'sync.mjs']) {
    await copyFile(join(companionSource, 'agent-bridge', name), join(companion, 'agent-bridge', name));
  }
  const publicDir = join(companion, 'public');
  await mkdir(publicDir, { recursive: true });
  for (const name of ['first-run.html', 'first-run.js']) {
    await copyFile(join(companionSource, 'public', name), join(publicDir, name));
  }

  const previewRules = join(staged, 'preview-rules');
  await mkdir(previewRules);
  const writeSample = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  await writeSample(join(previewRules, 'ark-catalog-v2.json'), {
    schemaVersion: 2,
    dinosaurs: [],
    items: [{ id: 'Stone', name: 'Stone' }],
  });
  await writeSample(join(previewRules, 'streamer-config-v2.json'), {
    schemaVersion: 2,
    kits: [],
    rules: [{
      id: 'alpha-heart-me',
      giftName: 'Heart Me',
      reward: { type: 'item', itemId: 'Stone', quantity: 25, announcement: false },
    }],
  });
  // The engine's preview planner requires a numeric target. This placeholder is used only in the isolated installation.
  await writeSample(join(engine, 'rules-v06.json'), { playerId: '1', rules: [] });
}

function extract(archive, destination) {
  signal.throwIfAborted();
  const command = windows
    ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
      "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:ICEPACK_ARCHIVE -DestinationPath $env:ICEPACK_EXTRACT_TO"]
    : ['unzip', '-q', archive, '-d', destination];
  const [executable, ...args] = command;
  const result = spawnSync(executable, args, {
    encoding: 'utf8',
    env: { ...process.env, ICEPACK_ARCHIVE: archive, ICEPACK_EXTRACT_TO: destination },
    timeout: 60_000,
  });
  if (result.error) throw result.error;
  // Info-ZIP normalizes Windows path separators and returns a warning for these archives.
  const normalizedWindowsPaths = !windows && result.status === 1 &&
    /^warning: {2}[^\r\n]+ appears to use backslashes as path separators\s*$/.test(result.stderr);
  if (result.status !== 0 && !normalizedWindowsPaths) {
    throw new Error(`Could not extract ${archive}: ${result.stderr.trim()}`);
  }
}

async function assertAvailable(path) {
  try {
    await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  throw new Error(`Installation already exists at ${path}`);
}

async function install(values) {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new Error('Use Node.js 22.12 or newer for these packages');
  }
  const releaseBytes = await readFile(releasePath);
  const { version: release } = JSON.parse(releaseBytes.toString('utf8'));
  const match = typeof release === 'string' && /^(\d+\.\d+)-alpha$/.exec(release);
  if (!match) throw new Error('Invalid alpha release metadata');
  const version = `v${match[1]}`;
  const appData = process.env.LOCALAPPDATA;
  const installRoot = values['install-root'] ??
    (appData && join(appData, 'IcePackCompanion', 'alpha-installs'));
  if (!installRoot || !values.companion || !values.engine) {
    throw new Error('Provide --companion <ZIP>, --companion-sha256 <hash>, --engine <ZIP>, --engine-sha256 <hash>, and --install-root <folder> if LOCALAPPDATA is unavailable');
  }
  const parent = resolve(installRoot);
  const destination = join(parent, version);
  await assertAvailable(destination);
  await mkdir(parent, { recursive: true });

  const scratch = await mkdtemp(join(parent, `.${version}-staging-`));
  try {
    const appZip = join(scratch, 'companion.zip');
    const engineZip = join(scratch, 'engine.zip');
    const companionHash = await verifyArchive(values.companion, appZip, values['companion-sha256'], 'Companion');
    const engineHash = await verifyArchive(values.engine, engineZip, values['engine-sha256'], 'ARK Engine');
    const appSource = join(scratch, 'app-source');
    const engineSource = join(scratch, 'engine-source');
    extract(appZip, appSource);
    extract(engineZip, engineSource);

    const staged = join(scratch, 'ready');
    await mkdir(staged);
    const companion = join(staged, 'companion');
    const engine = join(staged, 'engine');
    await rename(join(appSource, 'companion'), companion);
    await rename(join(engineSource, 'engine'), engine);
    await stageFirstRun(staged, companion, engine, releaseBytes);
    installPackages(companion, engine, scratch);
    for (const file of [
      join(companion, 'dist', 'index.html'),
      join(companion, 'dist', 'first-run.html'),
      join(companion, 'agent-bridge', 'bridge.mjs'),
      join(engine, 'server.mjs'),
    ]) {
      if (!(await lstat(file)).isFile()) throw new Error(`Expected installation file: ${file}`);
    }

    for (const name of ['Install-IcePackAlpha.mjs', 'Test-IcePackCleanInstall.mjs', 'Test-IcePackEngineDraft.mjs', 'Update-IcePackEngine.mjs', 'Stage-IcePackMigration.mjs', 'Apply-IcePackMigration.mjs', 'Verify-IcePackMigration.mjs']) {
      await copyFile(join(here, name), join(staged, name));
    }
    await writeFile(join(staged, 'alpha-install.json'), JSON.stringify({
      version: release,
      companionSha256: companionHash,
      engineSha256: engineHash,
    }, null, 2) + '\n');

    signal.throwIfAborted();
    const lock = join(parent, `.${version}-publish-lock`);
    await mkdir(lock);
    try {
      await assertAvailable(destination);
      await rename(staged, destination);
    } finally {
      await rmdir(lock);
    }
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  }
  console.log(`PASS installed Ice Pack Companion ${version} Alpha at ${destination}`);
  console.log(`Start local preview: node "${join(destination, 'Install-IcePackAlpha.mjs')}" --start`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      companion: { type: 'string' },
      'companion-sha256': { type: 'string' },
      engine: { type: 'string' },
      'engine-sha256': { type: 'string' },
      'install-root': { type: 'string' },
      start: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('Install-IcePackAlpha.mjs --companion <ZIP> --companion-sha256 <hash> --engine <ZIP> --engine-sha256 <hash> [--install-root <folder>]');
    console.log('Run the installed copy with --start to open a local preview session.');
    return;
  }
  if (values.start) {
    if (!(await lstat(join(here, 'alpha-install.json'))).isFile()) throw new Error('Run --start from the installed copy');
    await launchInstalled(here);
    return;
  }
  await install(values);
}

main().catch(error => {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
});
