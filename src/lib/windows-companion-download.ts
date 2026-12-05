// Publish this website build after both GitHub release assets are available.
const version = '5.12';
const file = `IcePackCompanionStreamer-${version}-win-x64-Setup.exe`;
const releaseUrl = `https://github.com/XxKillaIciclexX/Northpath/releases/download/streamer-v${version}-win-x64`;

export const windowsCompanionDownload = import.meta.env.VITE_ICEPACK_WINDOWS_DOWNLOAD_ENABLED !== 'false'
  ? { version, setup: `${releaseUrl}/${file}`, checksum: `${releaseUrl}/${file}.sha256` }
  : null;
