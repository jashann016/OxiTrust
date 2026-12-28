import React from 'react';
import { History } from 'lucide-react';
import { CountUp } from '../CountUp';
import { decisionMeta, decisionStampWord } from '../ScoreGauge';
import { Tilt } from '../Tilt';
import { TrustOrb } from '../TrustOrb';
import { INSPECTOR_PRESETS } from '../../engine/presets';
import type { InspectionReport, TrustAssessment } from '../../engine/types';
import type { Tab } from '../navigation';

interface OverviewTabProps {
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

const DIMENSION_GUIDE: Array<{ label: string; explains: string }> = [
  { label: 'Spec Compliance', explains: 'Does the site publish a valid MVP 0.3 manifest and network definition?' },
  { label: 'Instruction Safety', explains: 'Do agent instructions try to override caller policy or hide actions?' },
  { label: 'Privacy Protection', explains: 'Are secrets, credentials, or sly_data exposed where they should not be?' },
  { label: 'Capability Transparency', explains: 'Are agents, tools, and external endpoints honestly declared?' },
  { label: 'Execution Controls', explains: 'Is delegation bounded — closed peer policy, declared router, no runaway loops?' },
];

function dimensionColor(score: number): string {
  return score >= 80 ? '#4C7A5B' : score >= 55 ? '#D98A1F' : '#C73E2C';
}

export function OverviewTab({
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
  const agentLabels = (report?.network?.tools ?? report?.network?.agents ?? [])
    .map((a) => a?.name)
    .filter((n): n is string => Boolean(n))
    .slice(0, 3);
  const firstCritical = report?.findings.find((f) => f.severity === 'critical');
  const stampKey = report && activeTrust ? `${report.id}-${activeTrust.decision}` : 'pending';
  // Entrance choreography: on first load (blank certificate) the lower
  // blocks wait their turn in the cascade; when a verdict is arriving the
  // same blocks settle quickly so the result never feels delayed.
  const settle = report ? 0 : 260;

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <div>
        <div className="fly kick">Open Agentic Web · Living Audit Certificate</div>
        <h1 className="fly font-serif text-[44px] lg:text-[52px] leading-[1.02] font-medium mt-2">
          Trust before <em className="text-stamp">delegation.</em>
        </h1>
        <p
          className="fly text-[14.5px] leading-relaxed text-ink-500 max-w-[700px] mt-2.5"
          style={{ '--d': '80ms' } as React.CSSProperties}
        >
          Inspect any Open Agentic Web site in your browser — validate MVP 0.3 conformance,
          detect prompt injections &amp; data leaks, enforce policy decisions, repair manifests,
          and generate embeddable trust badges. Every verdict is stamped with evidence, before
          your agent delegates.
        </p>

        <div
          className="fly border-t-2 border-ink-900 mt-5"
          style={{ '--d': '140ms' } as React.CSSProperties}
        />
        {/* Primary URL inspection bar */}
        <div
          className="fly fly-alt flex flex-col sm:flex-row border-2 border-ink-900 border-t-0 bg-paper-50 shadow-hard transition-shadow duration-200 focus-within:shadow-[8px_8px_0_rgba(199,62,44,0.85)] hover:shadow-[7px_7px_0_rgba(23,32,43,0.9)]"
          style={{ '--d': '170ms' } as React.CSSProperties}
        >
          <input
            value={urlInput}
            onChange={(e) => onUrlInputChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onInspectUrl()}
            placeholder="https://your-agentic-site.example/  (or click Self-Inspect)"
            className="flex-1 min-w-0 bg-transparent px-[18px] py-[15px] text-[15px] outline-none placeholder:text-ink-100"
          />
          <button
            onClick={onInspectUrl}
            disabled={scanning}
            className="pop bg-ink-900 text-paper-200 px-6 py-3 sm:py-0 font-bold text-sm hover:bg-stamp disabled:opacity-50"
          >
            {scanning ? 'Inspecting…' : 'Start Inspection →'}
          </button>
          <button
            onClick={onSelfInspect}
            className="pop bg-transparent border-t sm:border-t-0 sm:border-l border-paper-500 px-[18px] py-3 sm:py-0 font-semibold text-sm hover:text-stamp"
          >
            Self-Inspect OxiTrust
          </button>
        </div>
        {scanError && (
          <div className="fly mt-3 text-xs text-stamp-dark bg-stamp-soft border border-stamp/40 px-3 py-2">
            {scanError}
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-3.5">
          {INSPECTOR_PRESETS.map((p, i) => (
            <button
              key={p.id}
              onClick={() => onRunScenario(p.scenarioId, 'inspect')}
              style={{ '--d': `${250 + i * 55}ms` } as React.CSSProperties}
              className="fly chip-pop bg-paper-50/70 border border-paper-700 rounded-full px-3.5 py-1.5 text-xs hover:border-stamp hover:text-stamp"
            >
              Try: {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* The certificate — blank until the user runs an inspection */}
      <Tilt
        className="fly"
        style={{ '--d': `${60 + settle}ms`, '--fly-y': '42px' } as React.CSSProperties}
      >
      <div className="cert overflow-hidden grid lg:grid-cols-[1.55fr_1fr_1fr]">
        <div className="scan-line" aria-hidden="true" />
        {/* Columns keyed by report: a fresh verdict re-settles into place. */}
        <div
          key={`score-${report?.id ?? 'blank'}`}
          className="fly px-6 py-5 border-b lg:border-b-0 lg:border-r border-paper-500"
          style={{ '--d': `${120 + settle}ms` } as React.CSSProperties}
        >
          <div className="lab tip-wrap inline-block cursor-help">
            Active Trust Score · Verdict Seal
            <span className="tip tip-below">
              Weighted score across five trust dimensions. A single critical finding caps it
              at 39 — danger is never averaged away.
            </span>
          </div>
          <div className="flex items-center gap-[18px] mt-1 pb-3.5">
            <TrustOrb
              decision={activeTrust?.decision ?? null}
              labels={agentLabels}
              caption={activeTrust ? undefined : 'Seal idle · awaiting inspection'}
            />
            <div className="min-w-0">
              <div className="font-serif text-[72px] leading-none">
                {activeTrust ? <CountUp value={activeTrust.overallScore} /> : <span className="text-[44px] text-ink-100 align-middle">––</span>}
                <small className="text-[20px] text-ink-200">/100</small>
              </div>
              {activeTrust && activeMeta ? (
                <span
                  key={stampKey}
                  className="stamp animate-stamp-in mt-2.5 text-base"
                  style={{
                    color: activeMeta.color,
                    backgroundColor: `${activeMeta.color}0d`,
                    animationDelay: '0.35s',
                  }}
                >
                  {decisionStampWord(activeTrust.decision)}
                </span>
              ) : (
                <span className="stamp stamp-awaiting mt-2.5 text-[13px]">Awaiting Inspection</span>
              )}
              <p className="text-[12.5px] text-ink-400 leading-relaxed mt-2.5 max-w-[260px]">
                {activeTrust?.criticalOverrideApplied
                  ? 'Critical override applied — a critical finding is never averaged away.'
                  : activeTrust
                    ? activeTrust.decisionReason
                    : 'No inspection yet — nothing is preloaded. Paste an agent URL above, click Self-Inspect, or run a preset, and the verdict will be stamped here.'}
              </p>
            </div>
          </div>
        </div>

        <div
          key={`critical-${report?.id ?? 'blank'}`}
          className="fly fly-alt px-6 py-5 border-b lg:border-b-0 lg:border-r border-paper-500"
          style={{ '--d': `${200 + settle}ms` } as React.CSSProperties}
        >
          <div className="lab tip-wrap inline-block cursor-help">
            Critical Findings
            <span className="tip tip-below">
              Prompt injections, credential harvesting, and data-leak instructions found in the
              published agent definitions — each quoted as evidence.
            </span>
          </div>
          <div className="font-serif text-[58px] leading-none mt-2.5">
            {report ? <CountUp value={totalCritical} durationMs={900} /> : <span className="text-[38px] text-ink-100 align-middle">––</span>}
          </div>
          <p className="text-[12.5px] text-ink-400 leading-relaxed mt-2">
            {!report && 'No scan yet — this counter only moves when you inspect an agent. '}
            {report && `${totalHigh} high severity`}
            {firstCritical ? (
              <>
                {' '}· {firstCritical.title.toLowerCase()} at{' '}
                <b className="text-ink-700 break-all">{firstCritical.path}</b>
              </>
            ) : report ? (
              ' · no critical findings in the active scan.'
            ) : (
              ''
            )}
          </p>
          <button
            onClick={() => onGoToTab('threats')}
            className="pop inline-block text-xs font-bold text-stamp hover:underline mt-3"
          >
            Read the findings →
          </button>
        </div>

        <div
          key={`spec-${report?.id ?? 'blank'}`}
          className="fly px-6 py-5"
          style={{ '--d': `${280 + settle}ms` } as React.CSSProperties}
        >
          <div className="lab tip-wrap inline-block cursor-help">
            Spec Checks Failed · Scans
            <span className="tip tip-below">
              MVP 0.3 conformance checks that failed, plus how many inspections this device has
              recorded. History is yours only — never seeded.
            </span>
          </div>
          <div className="font-serif text-[58px] leading-none mt-2.5">
            {report ? <CountUp value={totalSpecFails} durationMs={900} /> : <span className="text-[38px] text-ink-100 align-middle">––</span>}{' '}
            <small className="text-[18px] text-ink-200">
              / {report ? report.checks.length : '—'} · {history.length} scan
              {history.length === 1 ? '' : 's'}
            </small>
          </div>
          <p className="text-[12.5px] text-ink-400 leading-relaxed mt-2">
            {report
              ? totalSpecFails === 0
                ? 'Conformance clean. The danger, if any, is in the instructions — not the format.'
                : `${totalSpecFails} conformance check(s) failed against MVP 0.3.`
              : 'No scan recorded yet.'}{' '}
            {report && <span className="whitespace-nowrap">Scan latency: {report.scanDurationMs} ms.</span>}
          </p>
          <button
            onClick={() => onGoToTab('inspect')}
            className="pop inline-block text-xs font-bold text-stamp hover:underline mt-3"
          >
            Open the inspector →
          </button>
        </div>
      </div>
      </Tilt>

      {/* Dimensions + recent inspections */}
      <div className="grid lg:grid-cols-[1.55fr_1fr] gap-9">
        <div
          className="fly"
          style={{ '--d': `${180 + settle}ms` } as React.CSSProperties}
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-[21px] font-semibold">Explainable trust assessment</h2>
            <button
              onClick={() => onGoToTab('gateway')}
              className="pop inline-block text-xs font-bold text-stamp hover:underline shrink-0"
            >
              Policy Gateway →
            </button>
          </div>
          {activeTrust ? (
            <div className="mt-2">
              {activeTrust.dimensions.map((d, i) => (
                <div
                  key={d.key}
                  className="dim-row grid grid-cols-[150px_1fr_32px] sm:grid-cols-[190px_1fr_36px] gap-3 items-center text-[12.5px] py-[7px] px-1 -mx-1 border-b border-dotted border-paper-600"
                >
                  <span className="tip-wrap text-ink-700 cursor-help">
                    {d.label}
                    <span className="tip">
                      {DIMENSION_GUIDE.find((g) => g.label === d.label)?.explains} {d.notes}.
                    </span>
                  </span>
                  <div className="h-1.5 bg-paper-400 overflow-hidden">
                    <div
                      className="grow-bar h-full"
                      style={{
                        width: `${d.score}%`,
                        backgroundColor: dimensionColor(d.score),
                        transitionDelay: `${i * 110}ms`,
                      }}
                    />
                  </div>
                  <b className="tabular-nums text-right">{d.score}</b>
                </div>
              ))}
              {activeTrust.criticalOverrideApplied && (
                <p className="text-[11px] font-bold uppercase tracking-wider text-stamp-dark mt-2.5">
                  Critical override applied — score capped at 39
                </p>
              )}
            </div>
          ) : (
            <div className="mt-2">
              {DIMENSION_GUIDE.map((d) => (
                <div
                  key={d.label}
                  className="dim-row grid grid-cols-[150px_1fr_32px] sm:grid-cols-[190px_1fr_36px] gap-3 items-center text-[12.5px] py-[7px] px-1 -mx-1 border-b border-dotted border-paper-600"
                >
                  <span className="tip-wrap text-ink-300 cursor-help">
                    {d.label}
                    <span className="tip">{d.explains}</span>
                  </span>
                  <div className="h-2 border border-dashed border-paper-600 bg-paper-100/40" />
                  <b className="tabular-nums text-right text-ink-100">—</b>
                </div>
              ))}
              <p className="text-[12px] text-ink-300 italic font-serif mt-2.5">
                Five dimensions, scored only when you inspect an agent. Hover any row to see
                what it measures.
              </p>
            </div>
          )}
        </div>

        <div
          className="fly fly-alt"
          style={{ '--d': `${260 + settle}ms` } as React.CSSProperties}
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-[21px] font-semibold flex items-center gap-2">
              <History className="w-4 h-4 text-stamp" /> Recent inspections
            </h2>
            {history.length > 0 && (
              <button
                onClick={onClearHistory}
                className="pop text-[11px] text-ink-300 hover:text-stamp shrink-0"
              >
                Clear
              </button>
            )}
          </div>
          <div className="mt-1 overflow-y-auto max-h-72 pr-1">
            {history.length === 0 && (
              <div className="border border-dashed border-paper-600 bg-paper-100/50 px-4 py-5 mt-2 text-center">
                <span className="stamp stamp-awaiting !border-2 text-[10px] !px-2.5 !py-0.5">
                  No Entries
                </span>
                <p className="text-[12.5px] text-ink-400 leading-relaxed mt-3">
                  No inspections recorded on this device yet. Your first scan will be entered
                  here — history is never pre-filled.
                </p>
              </div>
            )}
            {history.slice(0, 6).map((h, i) => {
              const dm = decisionMeta(h.trust.decision);
              return (
                <button
                  key={h.id}
                  onClick={() => onOpenHistory(h)}
                  className="row-hover group w-full flex items-center justify-between gap-3 text-left py-2.5 px-1 border-b border-paper-500 animate-rise"
                  style={{ animationDelay: `${i * 110}ms` }}
                >
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold truncate">{h.targetLabel}</span>
                    <small className="block text-[11px] text-ink-300 font-mono truncate">
                      {new Date(h.timestamp).toLocaleTimeString()} · SHA {h.manifestHash.slice(0, 8)} ·{' '}
                      {h.findings.length} finding(s)
                    </small>
                  </span>
                  <span
                    className="shrink-0 font-extrabold text-[12px] uppercase tracking-wide whitespace-nowrap"
                    style={{ color: dm.color }}
                  >
                    {decisionStampWord(h.trust.decision)} · {h.trust.overallScore}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
