import React from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, XCircle } from 'lucide-react';
import { TabHeader } from '../TabHeader';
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

function DocumentEditor({
  title,
  accent,
  value,
  onChange,
  placeholder,
  action,
  delayMs = 0,
}: {
  title: string;
  accent: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  action?: React.ReactNode;
  delayMs?: number;
}) {
  return (
    <div
      className="fly lift border-2 border-ink-900 bg-paper-50 shadow-cert focus-within:shadow-[9px_9px_0_rgba(199,62,44,0.35)]"
      style={{ '--d': `${delayMs}ms` } as React.CSSProperties}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-paper-500">
        <span className="text-xs font-bold font-mono" style={{ color: accent }}>
          {title}
        </span>
        {action ?? <span className="lab !text-[9px]">Editable document</span>}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={11}
        spellCheck={false}
        className="w-full bg-transparent p-4 text-[11px] leading-relaxed font-mono text-ink-700 outline-none focus:bg-paper-100/60 resize-y placeholder:text-ink-100 placeholder:italic"
      />
    </div>
  );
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
    <div className="space-y-5">
      <TabHeader
        index="02"
        kicker="Inspect Agent"
        title={
          <>
            Examine the <em className="text-stamp">documents.</em>
          </>
        }
        lede="Validate any public URL or paste manifest & network JSON directly against WWAW MVP 0.3 rules. The auditor reads exactly what the agent published — nothing more, nothing assumed."
      >
        {INSPECTOR_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onRunScenario(p.scenarioId)}
            className="chip-pop bg-paper-50/70 border border-paper-700 rounded-full px-3 py-1.5 text-[11px] font-semibold hover:border-stamp hover:text-stamp"
          >
            {p.label}
          </button>
        ))}
      </TabHeader>

      <div className="grid lg:grid-cols-2 gap-5">
        <DocumentEditor
          delayMs={120}
          title="agent-manifest.json"
          accent="#C73E2C"
          value={manifestJson}
          onChange={onManifestJsonChange}
          placeholder="Blank — paste an agent-manifest.json here, inspect a URL from Overview, or click a preset above. Nothing is preloaded."
        />
        <DocumentEditor
          delayMs={210}
          title="<network>.network.json"
          accent="#4C7A5B"
          value={networkJson}
          onChange={onNetworkJsonChange}
          placeholder="Blank — paste the matching network JSON here, then Run Validation."
          action={
            <button
              onClick={onInspectManualJson}
              className="pop px-3.5 py-1.5 bg-ink-900 text-paper-200 font-bold text-[11px] hover:bg-stamp"
            >
              Run Validation
            </button>
          }
        />
      </div>
      {scanError && (
        <div className="fly text-xs text-stamp-dark bg-stamp-soft border border-stamp/40 p-3">
          {scanError}
        </div>
      )}

      {report && (
        <div
          key={report.id}
          className="fly fly-alt cert overflow-hidden"
          style={{ '--d': '180ms' } as React.CSSProperties}
        >
          <div className="px-6 py-4 border-b-2 border-ink-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="w-5 h-5 text-stamp" />
              <div>
                <div className="font-serif text-[19px] font-semibold leading-tight">
                  Spec conformance results
                </div>
                <div className="lab !text-[9px] mt-0.5">
                  {report.targetLabel} · SHA {report.manifestHash.slice(0, 8)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span
                className="stamp text-[12px]"
                style={{
                  color:
                    report.complianceStatus === 'compliant'
                      ? '#4C7A5B'
                      : report.complianceStatus === 'partially_compliant'
                        ? '#B97A1E'
                        : '#C73E2C',
                }}
              >
                {report.complianceStatus.replace(/_/g, ' ')}
              </span>
              <button
                onClick={() => onGoToTab('repair')}
                className="pop px-3.5 py-1.5 border-2 border-caution text-caution text-[11px] font-bold hover:bg-caution hover:text-paper-50"
              >
                Open Repair Studio →
              </button>
            </div>
          </div>
          <div>
            {report.checks.map((c, idx) => (
              <div
                key={idx}
                className="row-hover px-6 py-3 flex items-start gap-3 text-xs border-b border-dotted border-paper-600 last:border-b-0 animate-rise"
                style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
              >
                {c.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-verified shrink-0 mt-0.5" />
                ) : c.status === 'fail' ? (
                  <XCircle className="w-4 h-4 text-stamp shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-caution shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[10.5px] px-1.5 py-0.5 border border-paper-600 bg-paper-100">
                      {c.code}
                    </span>
                    <span className="font-bold text-ink-900">{c.title}</span>
                    <span className="text-[10px] text-ink-100 font-mono">({c.spec})</span>
                  </div>
                  <div className="text-ink-500 mt-0.5 leading-relaxed">{c.message}</div>
                  <div className="text-[10px] font-mono text-ink-300 mt-0.5">Path: {c.path}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {!report && (
        <div
          className="fly fly-alt cert lift p-10 text-center"
          style={{ '--d': '300ms' } as React.CSSProperties}
        >
          <span className="stamp stamp-awaiting text-[12px]">Awaiting Inspection</span>
          <p className="font-serif text-[20px] font-semibold mt-5">No conformance ledger yet</p>
          <p className="text-xs text-ink-400 mt-1.5 max-w-[440px] mx-auto leading-relaxed">
            Paste both documents and Run Validation, inspect a URL from Overview, or click a
            preset — the spec checks will be entered here, pass and fail alike.
          </p>
        </div>
      )}
    </div>
  );
}
