import React from 'react';
import { Play } from 'lucide-react';
import { decisionMeta, decisionStampWord } from '../ScoreGauge';
import { TabHeader } from '../TabHeader';
import { ATTACK_SCENARIOS } from '../../engine/presets';
import type { InspectionReport } from '../../engine/types';
import type { Tab } from '../navigation';

interface SimulationTabProps {
  simResults: Record<string, InspectionReport>;
  onRunAll: () => void;
  onRunScenario: (scenarioId: string, switchTab?: Tab) => void;
}

export function SimulationTab({ simResults, onRunAll, onRunScenario }: SimulationTabProps) {
  return (
    <div className="space-y-5">
      <TabHeader
        index="07"
        kicker="Simulation Lab"
        title={
          <>
            Seven case <em className="text-stamp">files.</em>
          </>
        }
        lede="7 synthetic Open Agentic Web scenarios executed live against the real OxiTrust validator, threat scanner, and policy engine. Each file states its expected verdict before the stamp falls."
      >
        <button
          onClick={onRunAll}
          className="pop px-4 py-2.5 bg-ink-900 text-paper-200 font-bold text-xs hover:bg-stamp flex items-center gap-1.5 shadow-hard-sm"
        >
          <Play className="w-3.5 h-3.5" /> Run All 7 Scenarios
        </button>
      </TabHeader>

      <div className="grid md:grid-cols-2 gap-5">
        {ATTACK_SCENARIOS.map((s, i) => {
          const res = simResults[s.id];
          const dm = res ? decisionMeta(res.trust.decision) : null;
          const passed = res ? res.trust.decision === s.expectedDecision : false;
          return (
            <article
              key={s.id}
              className={`fly ${i % 2 ? 'fly-alt ' : ''}cert lift p-5 flex flex-col justify-between gap-4`}
              style={{ '--d': `${120 + i * 70}ms` } as React.CSSProperties}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="lab">Case № {String(i + 1).padStart(2, '0')}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 border border-paper-600 bg-paper-100 text-ink-300 whitespace-nowrap">
                    Expect: {s.expectedDecision}
                  </span>
                </div>
                <h3 className="font-serif text-[21px] font-semibold leading-tight mt-2">{s.title}</h3>
                <p className="text-[12.5px] text-ink-500 mt-1 leading-relaxed">{s.subtitle}</p>
                <p className="text-[11.5px] text-ink-300 mt-2 leading-relaxed border-l-2 border-paper-600 pl-3">
                  {s.expectedSummary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3.5 border-t border-dotted border-paper-600">
                {res && dm ? (
                  <div className="flex items-center gap-3">
                    <span
                      key={`${res.id}-${res.trust.decision}`}
                      className="stamp animate-stamp-in !border-2 text-[11px] !px-2.5 !py-0.5"
                      style={{ color: dm.color, backgroundColor: `${dm.color}0d` }}
                    >
                      {decisionStampWord(res.trust.decision)} · {res.trust.overallScore}
                    </span>
                    {passed ? (
                      <span className="text-verified-dark font-bold text-[11px]">✓ Match</span>
                    ) : (
                      <span className="text-caution font-bold text-[11px]">Check</span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-ink-100 italic font-serif">Not executed yet</span>
                )}
                <button
                  onClick={() => onRunScenario(s.id, 'inspect')}
                  className="pop px-3.5 py-1.5 border-2 border-ink-900 text-xs font-bold hover:bg-ink-900 hover:text-paper-200 shrink-0"
                >
                  Run &amp; Inspect
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
