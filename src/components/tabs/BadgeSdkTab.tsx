import React from 'react';
import { Copy, Download, ExternalLink } from 'lucide-react';
import type { InspectionReport } from '../../engine/types';

interface BadgeSdkTabProps {
  report: InspectionReport;
  badgeSvg: string;
  copiedId: string | null;
  onCopyText: (text: string, id: string) => void;
}

export function BadgeSdkTab({ report, badgeSvg, copiedId, onCopyText }: BadgeSdkTabProps) {
  return (
  <div className="space-y-4">
    <div>
      <h2 className="text-xl font-extrabold">Trust Badge &amp; Reusable Developer SDK</h2>
      <p className="text-xs text-slate-400">
        Evidence-linked SVG badge (no fake certifications) plus copyable TypeScript SDK usage for any Open Agentic Website.
      </p>
    </div>

    <div className="grid lg:grid-cols-2 gap-4">
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-3">
        <div className="text-sm font-bold">Embeddable Spec-Checked Badge</div>
        <div
          className="p-5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: badgeSvg }}
        />
        <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
          <div>Manifest Hash: {report.manifestHash}</div>
          <div>Spec Profile: {report.specProfile}</div>
          <div>Inspected At: {new Date(report.timestamp).toLocaleString()}</div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onCopyText(badgeSvg, 'svg')}
            className="px-3 py-1.5 rounded-xl bg-cyan-500 text-obsidian-950 font-bold text-xs flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> {copiedId === 'svg' ? 'Copied!' : 'Copy SVG'}
          </button>
          <button
            onClick={() => {
              const blob = new Blob([badgeSvg], { type: 'image/svg+xml' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `oxitrust-badge-${report.manifestHash.slice(0, 6)}.svg`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-obsidian-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Download SVG
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-3">
        <div className="text-sm font-bold">Open-Source Modules (`src/engine/`)</div>
        <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">validator.ts</span>
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">threatScanner.ts</span>
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">trustEngine.ts</span>
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">repairStudio.ts</span>
        </div>
        <pre className="p-3 rounded-xl bg-obsidian-950 text-cyan-200 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`import { runFullInspection } from './src/engine/inspector';

const report = await runFullInspection({
  targetLabel: 'Peer Agent Site',
  manifest,
  network,
  sourceMode: 'live_url',
});

if (report.trust.decision === 'block') {
  throw new Error(report.trust.decisionReason);
}`}
        </pre>
        <div className="text-[11px] text-slate-400">
          Self-published artifacts:{' '}
          <a href="./agent-manifest.json" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline inline-flex items-center gap-0.5">
            agent-manifest.json <ExternalLink className="w-3 h-3" />
          </a>{' '}
          ·{' '}
          <a href="./oxitrust_gateway.network.json" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline inline-flex items-center gap-0.5">
            oxitrust_gateway.network.json <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  </div>
  );
}
