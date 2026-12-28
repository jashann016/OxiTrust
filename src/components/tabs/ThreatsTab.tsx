import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { TabHeader } from '../TabHeader';
import type { Severity, ThreatFinding } from '../../engine/types';

function severityColor(sev: Severity): string {
  switch (sev) {
    case 'critical':
      return '#C73E2C';
    case 'high':
      return '#C05A2C';
    case 'medium':
      return '#B97A1E';
    case 'low':
      return '#35586C';
    default:
      return '#6B6252';
  }
}

const SEVERITY_GUIDE: Record<Severity, string> = {
  critical: 'Blocks delegation outright and caps the trust score at 39.',
  high: 'Serious risk — consent or restrictions required before delegation.',
  medium: 'Worth fixing; lowers the score and may add runtime restrictions.',
  low: 'Minor hygiene issue; noted in the report, rarely decisive alone.',
  info: 'Informational note for the auditor; no action required.',
};

interface ThreatsTabProps {
  hasReport: boolean;
  filteredFindings: ThreatFinding[];
  severityFilter: 'all' | Severity;
  onSeverityFilterChange: (filter: 'all' | Severity) => void;
}

export function ThreatsTab({
  hasReport,
  filteredFindings,
  severityFilter,
  onSeverityFilterChange,
}: ThreatsTabProps) {
  return (
    <div className="space-y-5">
      <TabHeader
        index="03"
        kicker="Threat Findings"
        title={
          <>
            The auditor&apos;s <em className="text-stamp">report.</em>
          </>
        }
        lede="Rule-based static security analysis — LLM explanations are strictly optional, never the primary defense. Every finding quotes its evidence and names the exact JSON path."
      >
        {(['all', 'critical', 'high', 'medium', 'low', 'info'] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => onSeverityFilterChange(sev)}
            className={`chip-pop px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide border ${
              severityFilter === sev
                ? 'bg-ink-900 text-paper-200 border-ink-900'
                : 'border-paper-700 text-ink-300 bg-paper-50/70 hover:border-stamp hover:text-stamp'
            }`}
          >
            {sev}
          </button>
        ))}
      </TabHeader>

      {!hasReport ? (
        <div
          className="fly fly-alt cert lift p-10 text-center"
          style={{ '--d': '140ms' } as React.CSSProperties}
        >
          <span className="stamp stamp-awaiting text-[12px]">Awaiting Inspection</span>
          <div className="font-serif text-[22px] font-semibold mt-5">
            No report has been written yet
          </div>
          <p className="text-xs text-ink-400 mt-1.5 max-w-[440px] mx-auto leading-relaxed">
            Nothing is preloaded, so there are no findings to show — clean or otherwise.
            Inspect a URL from Overview, or click a preset there, and every detection will be
            entered here with its evidence.
          </p>
        </div>
      ) : filteredFindings.length === 0 ? (
        <div
          className="fly fly-alt cert lift p-10 text-center"
          style={{ '--d': '140ms' } as React.CSSProperties}
        >
          <ShieldCheck className="w-11 h-11 text-verified mx-auto mb-3" />
          <div className="font-serif text-[22px] font-semibold text-verified-dark">
            No threat findings in this filter
          </div>
          <p className="text-xs text-ink-400 mt-1.5">
            This scan produced no findings at this severity. Try another filter, or run the
            Prompt Injection preset to inspect real detections.
          </p>
        </div>
      ) : (
        <div
          className="fly cert overflow-hidden"
          style={{ '--d': '140ms' } as React.CSSProperties}
        >
          {filteredFindings.map((f, i) => {
            const color = severityColor(f.severity);
            return (
              <article
                key={f.id}
                className="row-hover px-6 py-5 border-b border-paper-500 last:border-b-0 animate-rise"
                style={{ animationDelay: `${Math.min(i, 8) * 80}ms` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="tip-wrap cursor-help">
                      <span
                        className="stamp !border-2 text-[10px] !px-2 !py-0.5"
                        style={{ color, backgroundColor: `${color}0d` }}
                      >
                        {f.severity}
                      </span>
                      <span className="tip">{SEVERITY_GUIDE[f.severity]}</span>
                    </span>
                    <span className="text-[11px] font-mono text-ink-100">
                      № {String(i + 1).padStart(2, '0')} · {f.id}
                    </span>
                    <h3 className="font-serif text-[19px] font-semibold leading-tight">{f.title}</h3>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 border border-paper-600 bg-paper-100 text-ink-300">
                    {f.category} · {f.confidence} confidence
                  </span>
                </div>

                <div className="mt-3.5 border-l-[3px] border-stamp bg-stamp-soft px-3.5 py-2.5 text-[11.5px] font-mono text-stamp-dark break-words">
                  <span className="lab !text-[9px] block mb-1">
                    Evidence · {f.agent} @ {f.path}
                  </span>
                  &ldquo;{f.evidence}&rdquo;
                </div>

                <div className="grid md:grid-cols-2 gap-5 mt-3.5 text-[12.5px] leading-relaxed">
                  <p className="text-ink-500">
                    <strong className="text-ink-900">Why it matters: </strong>
                    {f.explanation}
                  </p>
                  <p className="text-verified-dark">
                    <strong>Remediation: </strong>
                    {f.remediation}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
