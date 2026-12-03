import release from '../../companion/src/icepack-release.json';

const version = /^(\d+\.\d+)-alpha$/.exec(release.version)?.[1];
const file = `IcePackCompanionStreamer-${version}-win-x64-Setup.exe`;
const releaseUrl = `https://github.com/XxKillaIciclexX/Northpath/releases/download/streamer-v${version}-win-x64`;

export const windowsCompanionDownload = version && import.meta.env.VITE_ICEPACK_WINDOWS_DOWNLOAD_ENABLED === 'true'
  ? { version, setup: `${releaseUrl}/${file}`, checksum: `${releaseUrl}/${file}.sha256` }
  : null;
