import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Severity, ThreatFinding } from '../../engine/types';

function severityBadge(sev: Severity) {
  switch (sev) {
    case 'critical':
      return 'bg-red-500/15 text-red-400 border-red-500/35';
    case 'high':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/35';
    case 'medium':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/35';
    case 'low':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35';
    default:
      return 'bg-slate-500/15 text-slate-400 border-slate-500/35';
  }
}

interface ThreatsTabProps {
  filteredFindings: ThreatFinding[];
  severityFilter: 'all' | Severity;
  onSeverityFilterChange: (filter: 'all' | Severity) => void;
}

export function ThreatsTab({
  filteredFindings,
  severityFilter,
  onSeverityFilterChange,
}: ThreatsTabProps) {
  return (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-extrabold">Deterministic Threat Findings</h2>
        <p className="text-xs text-slate-400">
          Rule-based static security analysis — LLM explanations are strictly optional, never the primary defense.
        </p>
      </div>
      <div className="flex gap-1.5">
        {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => onSeverityFilterChange(sev)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase border ${
              severityFilter === sev
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
                : 'border-slate-200 dark:border-obsidian-700 text-slate-400'
            }`}
          >
            {sev}
          </button>
        ))}
      </div>
    </div>

    {filteredFindings.length === 0 ? (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
        <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
        <div className="font-bold text-emerald-400">No threat findings in this filter</div>
        <p className="text-xs text-slate-400 mt-1">Try loading the Prompt Injection or sly_data Leak preset to inspect real detections.</p>
      </div>
    ) : (
      <div className="space-y-3">
        {filteredFindings.map((f) => (
          <div
            key={f.id}
            className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${severityBadge(f.severity)}`}>
                  {f.severity}
                </span>
                <span className="text-xs font-mono text-slate-400">{f.id}</span>
                <span className="text-sm font-bold">{f.title}</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-obsidian-800 text-slate-400">
                {f.category} · {f.confidence} confidence
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 p-2.5 text-[11px] font-mono text-red-500 dark:text-red-300">
              Evidence ({f.agent} @ {f.path}): &ldquo;{f.evidence}&rdquo;
            </div>
            <div className="grid md:grid-cols-2 gap-3 text-xs">
              <div className="text-slate-600 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">Why it matters: </strong>
                {f.explanation}
              </div>
              <div className="text-emerald-700 dark:text-emerald-300">
                <strong>Remediation: </strong>
                {f.remediation}
              </div>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
  );
}
