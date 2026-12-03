import { Download } from 'lucide-react';
import { windowsCompanionDownload } from '../lib/windows-companion-download';

export default function WindowsDownload() {
  if (!windowsCompanionDownload) return null;
  return <section className="panel max-w-3xl space-y-3 p-5 md:p-6" aria-labelledby="windows-download-title">
    <h2 id="windows-download-title" className="font-semibold text-white">Install Windows Companion</h2>
    <p className="text-sm text-slate-300">Windows x64 · v{windowsCompanionDownload.version}. Run setup and open Ice Pack Companion Streamer from Start.</p>
    <div className="flex flex-wrap items-center gap-3">
      <a className="btn btn-primary" href={windowsCompanionDownload.setup}><Download size={16} aria-hidden="true" /> Download for Windows</a>
      <a className="text-sm text-cyan-300 hover:underline" href={windowsCompanionDownload.checksum}>SHA-256 checksum</a>
    </div>
  </section>;
}
