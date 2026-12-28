import React from 'react';
import { Copy, Download, ExternalLink } from 'lucide-react';
import { decisionMeta, decisionStampWord } from '../ScoreGauge';
import { TabHeader } from '../TabHeader';
import type { InspectionReport } from '../../engine/types';

interface BadgeSdkTabProps {
  report: InspectionReport | null;
  badgeSvg: string;
  copiedId: string | null;
  onCopyText: (text: string, id: string) => void;
  onGoOverview: () => void;
}

export function BadgeSdkTab({ report, badgeSvg, copiedId, onCopyText, onGoOverview }: BadgeSdkTabProps) {
  const dm = report ? decisionMeta(report.trust.decision) : null;
  return (
    <div className="space-y-5">
      <TabHeader
        index="08"
        kicker="Badge & SDK"
        title={
          <>
            The printed <em className="text-stamp">certificate.</em>
          </>
        }
        lede="Evidence-linked SVG badge (no fake certifications) plus copyable TypeScript SDK usage for any Open Agentic Website. The badge carries its hash, its date, and its verdict — like paper would."
      />

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* Printed certificate — blank until a real inspection exists */}
        {!report || !dm ? (
          <div
            className="fly cert lift overflow-hidden p-7 space-y-4 text-center"
            style={{ '--d': '130ms' } as React.CSSProperties}
          >
            <div className="lab">Embeddable Spec-Checked Badge</div>
            <div className="font-serif text-[24px] font-semibold leading-tight">
              Certificate of inspection
            </div>
            <p className="text-[12px] text-ink-400 -mt-2">
              No agent has been examined yet, so no badge has been issued. OxiTrust never
              prints a badge for a scan that did not happen.
            </p>
            <div className="py-10 px-4 border border-dashed border-paper-600 bg-paper-100/50">
              <span className="stamp stamp-awaiting text-[12px]">Awaiting Inspection</span>
            </div>
            <button
              onClick={onGoOverview}
              className="pop px-5 py-2.5 bg-ink-900 text-paper-200 font-bold text-xs hover:bg-stamp shadow-hard-sm"
            >
              Run an inspection first →
            </button>
          </div>
        ) : (
        <div
          key={report.id}
          className="fly cert lift overflow-hidden p-7 space-y-4 text-center"
          style={{ '--d': '130ms' } as React.CSSProperties}
        >
          <div className="scan-line" aria-hidden="true" />
          <div className="lab">Embeddable Spec-Checked Badge</div>
          <div className="font-serif text-[24px] font-semibold leading-tight">
            Certificate of inspection
          </div>
          <p className="text-[12px] text-ink-400 -mt-2">
            This is to certify that <b className="text-ink-700">{report.targetLabel}</b> was
            examined against {report.specProfile}.
          </p>
          <div
            className="py-6 px-4 border border-paper-500 bg-paper-100/70 flex items-center justify-center"
            dangerouslySetInnerHTML={{ __html: badgeSvg }}
          />
          <div>
            <span
              className="stamp text-[13px]"
              style={{ color: dm.color, backgroundColor: `${dm.color}0d` }}
            >
              {decisionStampWord(report.trust.decision)} · {report.trust.overallScore}/100
            </span>
          </div>
          <dl className="text-left text-[11px] font-mono text-ink-400 space-y-0">
            {[
              ['Manifest Hash', report.manifestHash],
              ['Spec Profile', report.specProfile],
              ['Inspected At', new Date(report.timestamp).toLocaleString()],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex justify-between gap-4 py-1.5 border-b border-dotted border-paper-600 last:border-b-0"
              >
                <dt className="lab !text-[9px] shrink-0 pt-px">{k}</dt>
                <dd className="break-all text-right text-ink-700">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex justify-center gap-2.5 pt-1">
            <button
              onClick={() => onCopyText(badgeSvg, 'svg')}
              className="pop px-4 py-2 bg-ink-900 text-paper-200 font-bold text-xs flex items-center gap-1.5 hover:bg-stamp"
            >
              <Copy className="w-3.5 h-3.5" /> {copiedId === 'svg' ? 'Copied!' : copiedId === 'failed:svg' ? 'Copy failed' : 'Copy SVG'}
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
              className="pop px-4 py-2 border-2 border-ink-900 text-xs font-bold flex items-center gap-1.5 hover:bg-ink-900 hover:text-paper-200"
            >
              <Download className="w-3.5 h-3.5" /> Download SVG
            </button>
          </div>
        </div>
        )}

        {/* SDK plate */}
        <div
          className="fly fly-alt cert lift p-6 space-y-4"
          style={{ '--d': '230ms' } as React.CSSProperties}
        >
          <div>
            <div className="font-serif text-[20px] font-semibold leading-tight">
              Open-source modules
            </div>
            <div className="lab !text-[9px] mt-0.5">src/engine/ · reusable, not npm-published</div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
            {['validator.ts', 'threatScanner.ts', 'trustEngine.ts', 'repairStudio.ts'].map((m) => (
              <span key={m} className="px-2 py-0.5 border border-paper-600 bg-paper-100 text-stamp-dark cursor-default">
                {m}
              </span>
            ))}
          </div>
          <pre className="p-4 bg-ink-900 text-paper-200 text-[11px] font-mono overflow-x-auto leading-relaxed shadow-hard-sm">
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
          <div className="text-[11.5px] text-ink-400 leading-relaxed">
            Self-published artifacts:{' '}
            <a
              href="./agent-manifest.json"
              target="_blank"
              rel="noreferrer"
              className="text-stamp font-semibold hover:underline inline-flex items-center gap-0.5"
            >
              agent-manifest.json <ExternalLink className="w-3 h-3" />
            </a>{' '}
            ·{' '}
            <a
              href="./oxitrust_gateway.network.json"
              target="_blank"
              rel="noreferrer"
              className="text-stamp font-semibold hover:underline inline-flex items-center gap-0.5"
            >
              oxitrust_gateway.network.json <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
