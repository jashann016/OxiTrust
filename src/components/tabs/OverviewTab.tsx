import React from 'react';
import { History, Search } from 'lucide-react';
import { decisionMeta, ScoreGauge } from '../ScoreGauge';
import { INSPECTOR_PRESETS } from '../../engine/presets';
import type { InspectionReport, TrustAssessment } from '../../engine/types';
import type { Tab } from '../navigation';

interface OverviewTabProps {
  dark: boolean;
  report: InspectionReport | null;
  activeTrust: TrustAssessment | null;
  activeMeta: ReturnType<typeof decisionMeta> | null;
  history: InspectionReport[];
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  scanning: boolean;
  scanError: string | null;
  totalCritical: number;
  totalHigh: number;
  totalSpecFails: number;
  onInspectUrl: () => void;
  onSelfInspect: () => void;
  onRunScenario: (scenarioId: string, switchTab?: Tab) => void;
  onOpenHistory: (report: InspectionReport) => void;
  onClearHistory: () => void;
  onGoToTab: (tab: Tab) => void;
}

export function OverviewTab({
  dark,
  report,
  activeTrust,
  activeMeta,
  history,
  urlInput,
  onUrlInputChange,
  scanning,
  scanError,
  totalCritical,
  totalHigh,
  totalSpecFails,
  onInspectUrl,
  onSelfInspect,
  onRunScenario,
  onOpenHistory,
  onClearHistory,
  onGoToTab,
}: OverviewTabProps) {
  return (
  <>
    <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-6 dot-grid">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-600 dark:text-cyan-300 text-[10.5px] font-bold uppercase tracking-wider mb-2">
            Open Agentic Web Trust Gateway
          </span>
          <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
            Trust Before Delegation.
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            Inspect any Open Agentic Web site in your browser — validate MVP 0.3 conformance, detect prompt injections &amp; data leaks, enforce policy decisions, repair manifests, and generate embeddable trust badges.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {INSPECTOR_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => onRunScenario(p.scenarioId, 'inspect')}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-obsidian-700 bg-slate-50 dark:bg-obsidian-850 hover:border-cyan-500/50 transition"
            >
              Try: {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary URL Inspection Bar */}
      <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-300 dark:border-obsidian-700 focus-within:border-cyan-400">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            value={urlInput}
            onChange={(e) => onUrlInputChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onInspectUrl()}
            placeholder="https://your-agentic-site.example/  (or click Self-Inspect)"
            className="w-full bg-transparent text-sm outline-none font-mono"
          />
        </div>
        <button
          onClick={onInspectUrl}
          disabled={scanning}
          className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-obsidian-950 font-bold text-sm transition disabled:opacity-50"
        >
          {scanning ? 'Inspecting…' : 'Start Inspection'}
        </button>
        <button
          onClick={onSelfInspect}
          className="px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 dark:text-emerald-300 font-bold text-xs hover:bg-emerald-500/20"
        >
          Self-Inspect OxiTrust
        </button>
      </div>
      {scanError && (
        <div className="mt-3 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
          {scanError}
        </div>
      )}
    </div>

    {/* KPI Row (REAL metrics from active scan & local history only) */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4">
        <div className="text-[11px] font-semibold text-slate-400">Active Trust Score</div>
        <div className="text-3xl font-extrabold font-mono mt-1 tabular-nums text-cyan-400">
          {activeTrust?.overallScore ?? '--'}
          <span className="text-sm text-slate-500">/100</span>
        </div>
        <div className="text-[11px] text-slate-400 mt-1">
          {activeMeta?.label ?? 'Not scanned'}
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4">
        <div className="text-[11px] font-semibold text-slate-400">Critical Findings</div>
        <div className="text-3xl font-extrabold font-mono mt-1 tabular-nums text-red-400">
          {totalCritical}
        </div>
        <div className="text-[11px] text-slate-400 mt-1">{totalHigh} high severity</div>
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4">
        <div className="text-[11px] font-semibold text-slate-400">Spec Checks Failed</div>
        <div className="text-3xl font-extrabold font-mono mt-1 tabular-nums text-amber-400">
          {totalSpecFails}
        </div>
        <div className="text-[11px] text-slate-400 mt-1">
          of {report?.checks.length ?? 0} checks executed
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4">
        <div className="text-[11px] font-semibold text-slate-400">Recorded Local Scans</div>
        <div className="text-3xl font-extrabold font-mono mt-1 tabular-nums text-emerald-400">
          {history.length}
        </div>
        <div className="text-[11px] text-slate-400 mt-1">
          Scan latency: {report?.scanDurationMs ?? 0} ms
        </div>
      </div>
    </div>

    {/* Lower Split: Gauge + Recent Audit History */}
    <div className="grid lg:grid-cols-5 gap-4">
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm font-bold">Explainable Trust Assessment</div>
          <button onClick={() => onGoToTab('gateway')} className="text-xs text-cyan-400 hover:underline">
            Policy Gateway →
          </button>
        </div>
        {activeTrust && (
          <>
            <ScoreGauge
              score={activeTrust.overallScore}
              decision={activeTrust.decision}
              overrideApplied={activeTrust.criticalOverrideApplied}
            />
            <div className="mt-3 space-y-2">
              {activeTrust.dimensions.map((d) => (
                <div key={d.key} className="text-[11px]">
                  <div className="flex justify-between mb-0.5">
                    <span className="text-slate-500 dark:text-slate-300 font-medium">{d.label}</span>
                    <span className="font-mono font-bold">{d.score}/100</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-obsidian-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${d.score}%`,
                        backgroundColor:
                          d.score >= 80 ? '#10B981' : d.score >= 55 ? '#F59E0B' : '#EF4444',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <History className="w-4 h-4 text-cyan-400" /> Recent Inspections (Real Local History)
          </div>
          {history.length > 0 && (
            <button
              onClick={onClearHistory}
              className="text-[11px] text-slate-400 hover:text-red-400"
            >
              Clear
            </button>
          )}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-obsidian-700 overflow-y-auto max-h-72">
          {history.slice(0, 6).map((h) => {
            const dm = decisionMeta(h.trust.decision);
            return (
              <button
                key={h.id}
                onClick={() => onOpenHistory(h)}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-obsidian-850 px-2 rounded-lg transition"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{h.targetLabel}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {new Date(h.timestamp).toLocaleTimeString()} · SHA {h.manifestHash.slice(0, 8)} · {h.findings.length} finding(s)
                  </div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-bold ${dark ? dm.bg : dm.lightBg}`}>
                  {dm.label} · {h.trust.overallScore}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  </>
  );
}
