import React from 'react';
import { RefreshCw } from 'lucide-react';
import { decisionMeta, ScoreGauge } from '../ScoreGauge';
import { DEFAULT_TRUST_WEIGHTS } from '../../engine/trustEngine';
import type { InspectionReport, TrustAssessment, TrustWeights } from '../../engine/types';
import type { Tab } from '../navigation';

interface GatewayTabProps {
  dark: boolean;
  report: InspectionReport;
  activeTrust: TrustAssessment;
  activeMeta: ReturnType<typeof decisionMeta>;
  weights: TrustWeights;
  onWeightsChange: (weights: TrustWeights) => void;
  consentGranted: Record<string, boolean>;
  onConsentChange: (reportId: string, granted: boolean) => void;
  onGoToTab: (tab: Tab) => void;
}

export function GatewayTab({
  dark,
  report,
  activeTrust,
  activeMeta,
  weights,
  onWeightsChange,
  consentGranted,
  onConsentChange,
  onGoToTab,
}: GatewayTabProps) {
  return (
  <div className="space-y-4">
    <div>
      <h2 className="text-xl font-extrabold">Trust Gateway &amp; Consent Enforcement</h2>
      <p className="text-xs text-slate-400">
        Enforces policy decisions before delegation. Adjust dimension weights live — critical findings still override high averages.
      </p>
    </div>

    <div className="grid lg:grid-cols-2 gap-4">
      {/* Decision + Consent Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Policy Decision</span>
          <span className={`px-3 py-1 rounded-full border text-xs font-extrabold ${dark ? activeMeta.bg : activeMeta.lightBg}`}>
            {activeMeta.label.toUpperCase()}
          </span>
        </div>
        <ScoreGauge
          score={activeTrust.overallScore}
          decision={activeTrust.decision}
          overrideApplied={activeTrust.criticalOverrideApplied}
          size={210}
        />
        {activeTrust.overrideReason && (
          <div className="rounded-xl p-3 bg-red-500/10 border border-red-500/35 text-xs text-red-400 font-medium">
            ⚠ {activeTrust.overrideReason}
          </div>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{activeTrust.decisionReason}</p>

        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Requested Capabilities
          </div>
          <ul className="space-y-1 text-xs">
            {activeTrust.requiredCapabilities.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                {c}
              </li>
            ))}
          </ul>
        </div>

        {activeTrust.restrictions.length > 0 && (
          <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 space-y-1 text-xs text-amber-700 dark:text-amber-200">
            <div className="font-bold">Runtime Restrictions Enforced:</div>
            {activeTrust.restrictions.map((r, i) => (
              <div key={i}>• {r}</div>
            ))}
          </div>
        )}

        {/* Consent Action Buttons */}
        <div className="pt-2 flex flex-wrap gap-2">
          {activeTrust.decision === 'block' ? (
            <button
              onClick={() => onGoToTab('repair')}
              className="flex-1 px-4 py-2 rounded-xl bg-amber-500 text-obsidian-950 font-bold text-xs hover:bg-amber-400"
            >
              Delegation Blocked — Repair Manifest First →
            </button>
          ) : (
            <button
              onClick={() => onConsentChange(report.id, true)}
              className="flex-1 px-4 py-2 rounded-xl bg-emerald-500 text-obsidian-950 font-bold text-xs hover:bg-emerald-400"
            >
              {consentGranted[report.id]
                ? '✓ Consent Granted for This Session'
                : 'Approve Scoped Delegation'}
            </button>
          )}
          <button
            onClick={() => onConsentChange(report.id, false)}
            className="px-4 py-2 rounded-xl border border-red-500/40 text-red-400 font-bold text-xs hover:bg-red-500/10"
          >
            Deny
          </button>
        </div>
      </div>

      {/* Configurable Weights */}
      <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold">Configurable Scoring Weights</div>
          <button
            onClick={() => onWeightsChange(DEFAULT_TRUST_WEIGHTS)}
            className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Reset
          </button>
        </div>
        <div className="space-y-4">
          {activeTrust.dimensions.map((d) => (
            <div key={d.key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold">{d.label}</span>
                <span className="font-mono text-slate-400">
                  Score: <strong className="text-slate-900 dark:text-white">{d.score}</strong> · Weight: {d.weight}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={5}
                value={weights[d.key]}
                onChange={(e) => onWeightsChange({ ...weights, [d.key]: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <div className="text-[10.5px] text-slate-400">{d.notes}</div>
            </div>
          ))}
        </div>
        <div className="text-[11px] text-slate-400 bg-slate-50 dark:bg-obsidian-850 rounded-xl p-3 border border-slate-200 dark:border-obsidian-700">
          Raw weighted average: <span className="font-mono font-bold">{activeTrust.rawWeightedScore}/100</span>
          {activeTrust.criticalOverrideApplied && ' → Capped at 39 due to critical threat override.'}
        </div>
      </div>
    </div>
  </div>
  );
}
