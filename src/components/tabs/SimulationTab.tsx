import React from 'react';
import { Play } from 'lucide-react';
import { decisionMeta } from '../ScoreGauge';
import { ATTACK_SCENARIOS } from '../../engine/presets';
import type { InspectionReport } from '../../engine/types';
import type { Tab } from '../navigation';

interface SimulationTabProps {
  dark: boolean;
  simResults: Record<string, InspectionReport>;
  onRunAll: () => void;
  onRunScenario: (scenarioId: string, switchTab?: Tab) => void;
}

export function SimulationTab({
  dark,
  simResults,
  onRunAll,
  onRunScenario,
}: SimulationTabProps) {
  return (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-extrabold">Live Attack Simulation Lab</h2>
        <p className="text-xs text-slate-400">
          7 synthetic Open Agentic Web scenarios executed live against the real OxiTrust validator, threat scanner, and policy engine.
        </p>
      </div>
      <button
        onClick={onRunAll}
        className="px-4 py-2 rounded-xl bg-cyan-500 text-obsidian-950 font-bold text-xs hover:bg-cyan-400 flex items-center gap-1.5"
      >
        <Play className="w-3.5 h-3.5" /> Run All 7 Scenarios
      </button>
    </div>

    <div className="grid md:grid-cols-2 gap-4">
      {ATTACK_SCENARIOS.map((s) => {
        const res = simResults[s.id];
        const dm = res ? decisionMeta(res.trust.decision) : null;
        const passed = res ? res.trust.decision === s.expectedDecision : false;
        return (
          <div
            key={s.id}
            className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-bold">{s.title}</div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-obsidian-800 text-slate-400">
                  Expect: {s.expectedDecision}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{s.subtitle}</p>
              <div className="text-[11px] text-slate-400 mt-2">{s.expectedSummary}</div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-obsidian-700">
              {res && dm ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className={`px-2 py-0.5 rounded-full border font-bold text-[10.5px] ${dark ? dm.bg : dm.lightBg}`}>
                    {dm.label} · {res.trust.overallScore}/100
                  </span>
                  {passed ? (
                    <span className="text-emerald-400 font-bold text-[11px]">✓ Match</span>
                  ) : (
                    <span className="text-amber-400 font-bold text-[11px]">Check</span>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">Not executed yet</span>
              )}
              <button
                onClick={() => onRunScenario(s.id, 'inspect')}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-obsidian-800 hover:bg-cyan-500/20 text-xs font-semibold"
              >
                Run &amp; Inspect
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
  );
}
