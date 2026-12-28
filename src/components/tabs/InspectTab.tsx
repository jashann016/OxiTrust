import React from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, XCircle } from 'lucide-react';
import { INSPECTOR_PRESETS } from '../../engine/presets';
import type { InspectionReport } from '../../engine/types';
import type { Tab } from '../navigation';

interface InspectTabProps {
  report: InspectionReport | null;
  manifestJson: string;
  networkJson: string;
  onManifestJsonChange: (value: string) => void;
  onNetworkJsonChange: (value: string) => void;
  onInspectManualJson: () => void;
  scanError: string | null;
  onRunScenario: (scenarioId: string, switchTab?: Tab) => void;
  onGoToTab: (tab: Tab) => void;
}

export function InspectTab({
  report,
  manifestJson,
  networkJson,
  onManifestJsonChange,
  onNetworkJsonChange,
  onInspectManualJson,
  scanError,
  onRunScenario,
  onGoToTab,
}: InspectTabProps) {
  return (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-extrabold">Agent Website Inspector</h2>
        <p className="text-xs text-slate-400">
          Validate any public URL or paste manifest &amp; network JSON directly against WWAW MVP 0.3 rules.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {INSPECTOR_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onRunScenario(p.scenarioId)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 hover:border-cyan-400 text-[11px] font-semibold"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>

    <div className="grid lg:grid-cols-2 gap-4">
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold font-mono text-cyan-400">agent-manifest.json</span>
          <span className="text-[10px] text-slate-400">Editable</span>
        </div>
        <textarea
          value={manifestJson}
          onChange={(e) => onManifestJsonChange(e.target.value)}
          rows={11}
          className="w-full rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 p-3 text-[11px] font-mono outline-none focus:border-cyan-400"
        />
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold font-mono text-emerald-400">&lt;network&gt;.network.json</span>
          <button
            onClick={onInspectManualJson}
            className="px-3 py-1 rounded-lg bg-cyan-500 text-obsidian-950 font-bold text-[11px] hover:bg-cyan-400"
          >
            Run Validation
          </button>
        </div>
        <textarea
          value={networkJson}
          onChange={(e) => onNetworkJsonChange(e.target.value)}
          rows={11}
          className="w-full rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 p-3 text-[11px] font-mono outline-none focus:border-cyan-400"
        />
      </div>
    </div>
    {scanError && (
      <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{scanError}</div>
    )}

    {report && (
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-obsidian-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <FileCheck2 className="w-4 h-4 text-cyan-400" />
            Spec Conformance Results ({report.complianceStatus.replace(/_/g, ' ').toUpperCase()})
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onGoToTab('repair')}
              className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[11px] font-bold hover:bg-amber-500/25"
            >
              Open Repair Studio →
            </button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-obsidian-700">
          {report.checks.map((c, idx) => (
            <div key={idx} className="px-5 py-3 flex items-start gap-3 text-xs">
              {c.status === 'pass' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : c.status === 'fail' ? (
                <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-obsidian-800">
                    {c.code}
                  </span>
                  <span className="font-bold">{c.title}</span>
                  <span className="text-[10px] text-slate-400 font-mono">({c.spec})</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">{c.message}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">Path: {c.path}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
  );
}
