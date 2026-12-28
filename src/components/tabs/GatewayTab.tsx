import React from 'react';
import { RefreshCw } from 'lucide-react';
import { CountUp } from '../CountUp';
import { decisionMeta, decisionStampWord } from '../ScoreGauge';
import { TabHeader } from '../TabHeader';
import { TrustOrb } from '../TrustOrb';
import { DEFAULT_TRUST_WEIGHTS } from '../../engine/trustEngine';
import type { InspectionReport, TrustAssessment, TrustWeights } from '../../engine/types';
import type { Tab } from '../navigation';

interface GatewayTabProps {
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
  report,
  activeTrust,
  activeMeta,
  weights,
  onWeightsChange,
  consentGranted,
  onConsentChange,
  onGoToTab,
}: GatewayTabProps) {
  const agentLabels = (report.network?.tools ?? report.network?.agents ?? [])
    .map((a) => a?.name)
    .filter((n): n is string => Boolean(n))
    .slice(0, 3);

  return (
    <div className="space-y-5">
      <TabHeader
        index="05"
        kicker="Trust Gateway"
        title={
          <>
            The verdict, <em className="text-stamp">stamped.</em>
          </>
        }
        lede="Enforces policy decisions before delegation. Adjust dimension weights live — critical findings still override high averages."
      />

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* Decision certificate */}
        <div
          key={report.id}
          className="fly cert lift overflow-hidden p-6 space-y-4"
          style={{ '--d': '130ms' } as React.CSSProperties}
        >
          <div className="scan-line" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <span className="lab">Policy Decision · {report.targetLabel}</span>
            <span
              key={`${report.id}-${activeTrust.decision}`}
              className="stamp animate-stamp-in text-[13px]"
              style={{ color: activeMeta.color, backgroundColor: `${activeMeta.color}0d` }}
            >
              {decisionStampWord(activeTrust.decision)}
            </span>
          </div>

          <div className="flex items-center gap-5">
            <TrustOrb decision={activeTrust.decision} size={148} labels={agentLabels} caption={null} />
            <div>
              <div className="font-serif text-[64px] leading-none">
                <CountUp value={activeTrust.overallScore} />
                <small className="text-[18px] text-ink-200">/100</small>
              </div>
              <div className="lab mt-1.5">{activeMeta.label}</div>
              {activeTrust.criticalOverrideApplied && (
                <div className="text-[10px] font-bold uppercase tracking-wider text-stamp-dark mt-2">
                  Critical override applied
                </div>
              )}
            </div>
          </div>

          {activeTrust.overrideReason && (
            <div className="border-l-[3px] border-stamp bg-stamp-soft p-3 text-xs text-stamp-dark font-medium leading-relaxed">
              ⚠ {activeTrust.overrideReason}
            </div>
          )}
          <p className="text-[13px] text-ink-500 leading-relaxed">{activeTrust.decisionReason}</p>

          <div>
            <div className="lab mb-2">Requested Capabilities</div>
            <ul className="space-y-1.5 text-[12.5px] text-ink-700">
              {activeTrust.requiredCapabilities.map((c, i) => (
                <li key={i} className="row-hover flex items-center gap-2.5 border-b border-dotted border-paper-600 pb-1.5 px-1 -mx-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-stamp shrink-0" />
                  {c}
                </li>
              ))}
            </ul>
          </div>

          {activeTrust.restrictions.length > 0 && (
            <div className="border-l-[3px] border-caution bg-caution-soft p-3 space-y-1 text-xs text-caution">
              <div className="font-bold uppercase tracking-wide text-[10.5px]">
                Runtime Restrictions Enforced
              </div>
              {activeTrust.restrictions.map((r, i) => (
                <div key={i}>• {r}</div>
              ))}
            </div>
          )}

          {/* Consent actions */}
          <div className="pt-1 flex flex-wrap gap-2.5">
            {activeTrust.decision === 'block' ? (
              <button
                onClick={() => onGoToTab('repair')}
                className="pop flex-1 px-4 py-2.5 bg-caution text-paper-50 font-bold text-xs hover:bg-stamp"
              >
                Delegation Blocked — Repair Manifest First →
              </button>
            ) : (
              <button
                onClick={() => onConsentChange(report.id, true)}
                className="pop flex-1 px-4 py-2.5 bg-verified text-paper-50 font-bold text-xs hover:bg-verified-dark"
              >
                {consentGranted[report.id]
                  ? '✓ Consent Granted for This Session'
                  : 'Approve Scoped Delegation'}
              </button>
            )}
            <button
              onClick={() => onConsentChange(report.id, false)}
              className="pop px-4 py-2.5 border-2 border-stamp text-stamp font-bold text-xs hover:bg-stamp hover:text-paper-50"
            >
              {consentGranted[report.id] === false ? '✕ Denied' : 'Deny'}
            </button>
          </div>
          {consentGranted[report.id] !== undefined && (
            <p
              className={`text-[11.5px] font-bold ${consentGranted[report.id] ? 'text-verified-dark' : 'text-stamp-dark'}`}
              role="status"
            >
              {consentGranted[report.id]
                ? '✓ Scoped delegation approved for this session. Deny revokes it.'
                : '✕ Delegation denied for this session. Nothing will be delegated.'}
            </p>
          )}
        </div>

        {/* Configurable weights ledger */}
        <div
          className="fly fly-alt cert lift p-6 space-y-4"
          style={{ '--d': '230ms' } as React.CSSProperties}
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="font-serif text-[20px] font-semibold leading-tight">
                Configurable scoring weights
              </div>
              <div className="lab !text-[9px] mt-0.5">The auditor&apos;s ledger · live</div>
            </div>
            <button
              onClick={() => onWeightsChange(DEFAULT_TRUST_WEIGHTS)}
              className="pop text-[11px] font-bold text-stamp hover:underline flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Reset
            </button>
          </div>
          <div>
            {activeTrust.dimensions.map((d) => (
              <div key={d.key} className="dim-row py-3 px-1 -mx-1 border-b border-dotted border-paper-600 last:border-b-0">
                <div className="flex justify-between text-xs gap-3">
                  <span className="font-semibold text-ink-900">{d.label}</span>
                  <span className="font-mono text-ink-300 whitespace-nowrap">
                    Score: <strong className="text-ink-900 tabular-nums">{d.score}</strong> · Weight:{' '}
                    {d.weight}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={5}
                  value={weights[d.key]}
                  onChange={(e) => onWeightsChange({ ...weights, [d.key]: Number(e.target.value) })}
                  className="w-full mt-2"
                />
                <div className="text-[10.5px] text-ink-300 mt-1 leading-relaxed">{d.notes}</div>
              </div>
            ))}
          </div>
          <div className="text-[11.5px] text-ink-500 bg-paper-100 border border-paper-500 p-3 leading-relaxed">
            Raw weighted average:{' '}
            <span className="font-mono font-bold text-ink-900 tabular-nums">
              {activeTrust.rawWeightedScore}/100
            </span>
            {activeTrust.criticalOverrideApplied &&
              ' → capped at 39 due to critical threat override. The stamp does not negotiate.'}
          </div>
        </div>
      </div>
    </div>
  );
}
