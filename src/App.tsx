import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot } from 'lucide-react';
import { AgentChatDrawer } from './components/AgentChatDrawer';
import { AwaitingTab } from './components/EmptyState';
import { NAV_ITEMS, type Tab } from './components/navigation';
import { decisionMeta, decisionStampWord } from './components/ScoreGauge';
import { BadgeSdkTab } from './components/tabs/BadgeSdkTab';
import { GatewayTab } from './components/tabs/GatewayTab';
import { InspectTab } from './components/tabs/InspectTab';
import { NetworkTab } from './components/tabs/NetworkTab';
import { OverviewTab } from './components/tabs/OverviewTab';
import { RepairTab } from './components/tabs/RepairTab';
import { SimulationTab } from './components/tabs/SimulationTab';
import { ThreatsTab } from './components/tabs/ThreatsTab';
import {
  fetchExternalAgentSite,
  generateTrustBadgeSvg,
  runFullInspection,
} from './engine/inspector';
import { ATTACK_SCENARIOS, INSPECTOR_PRESETS } from './engine/presets';
import { proposeManifestRepairs } from './engine/repairStudio';
import { DEFAULT_TRUST_WEIGHTS, evaluateTrust } from './engine/trustEngine';
import type {
  AgentManifest,
  AgentNetworkDef,
  InspectionReport,
  Severity,
  TrustWeights,
} from './engine/types';

declare global {
  interface Window {
    __OXITRUST_BRIDGE__?: {
      inspectManifest: (preset?: string) => Promise<unknown>;
      scanThreats: (severityFilter?: string) => unknown;
      evaluateTrust: () => unknown;
      proposeRepair: () => unknown;
      loadAttackScenario: (scenarioId: string) => Promise<unknown>;
    };
  }
}

const HISTORY_KEY = 'oxitrust_audit_history_v1';

export default function App() {
  const [tab, setTab] = useState<Tab>('overview');
  const [chatOpen, setChatOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Every screen starts from the top: switching tabs (or clicking the
  // OxiTrust name, or re-clicking the active tab) resets the page scroll.
  const goToTab = useCallback((next: Tab) => {
    setScanError(null);
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab]);

  const [urlInput, setUrlInput] = useState('');
  // Nothing is preloaded: both documents start blank until the user
  // inspects a URL, self-inspects, clicks a preset, or pastes JSON.
  const [manifestJson, setManifestJson] = useState('');
  const [networkJson, setNetworkJson] = useState('');
  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState<InspectionReport | null>(null);
  const [weights, setWeights] = useState<TrustWeights>(DEFAULT_TRUST_WEIGHTS);
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
  const [simResults, setSimResults] = useState<Record<string, InspectionReport>>({});
  const [consentGranted, setConsentGranted] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [history, setHistory] = useState<InspectionReport[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as InspectionReport[]) : [];
    } catch {
      return [];
    }
  });

  const recordHistory = useCallback((next: InspectionReport) => {
    setHistory((prev) => {
      const updated = [next, ...prev.filter((h) => h.id !== next.id)].slice(0, 20);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      } catch {
        // storage quota safe
      }
      return updated;
    });
  }, []);

  const runScenario = useCallback(
    async (scenarioId: string, switchTab?: Tab) => {
      const s = ATTACK_SCENARIOS.find((x) => x.id === scenarioId);
      if (!s) return null;
      setManifestJson(JSON.stringify(s.manifest, null, 2));
      setNetworkJson(JSON.stringify(s.network, null, 2));
      setScanError(null);
      const rep = await runFullInspection({
        targetLabel: s.title,
        manifest: s.manifest,
        network: s.network,
        corsStatus: 'local',
        sourceMode: 'preset',
        weights,
      });
      setReport(rep);
      recordHistory(rep);
      setSimResults((prev) => ({ ...prev, [s.id]: rep }));
      if (switchTab) goToTab(switchTab);
      return rep;
    },
    [recordHistory, weights, goToTab]
  );

  // No auto-scan: first visit is a blank certificate. A scan exists only
  // after the user asks for one (URL, Self-Inspect, or a preset click).

  // Recompute trust dynamically when user adjusts weights
  const activeTrust = useMemo(() => {
    if (!report) return null;
    return evaluateTrust(report.checks, report.findings, report.manifest, report.network, weights);
  }, [report, weights]);

  const repairResult = useMemo(() => {
    if (!report) return null;
    return proposeManifestRepairs(report.manifest, report.network);
  }, [report]);

  const badgeSvg = useMemo(() => {
    if (!report) return '';
    return generateTrustBadgeSvg({ ...report, trust: activeTrust ?? report.trust });
  }, [report, activeTrust]);

  const copyText = async (text: string, id: string) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // Clipboard API unavailable/blocked — fall back to a temp textarea.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    setCopiedId(ok ? id : `failed:${id}`);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const handleInspectUrl = async () => {
    if (!urlInput.trim()) {
      setScanError('Paste an agent URL first — or click Self-Inspect OxiTrust, or run a preset below.');
      return;
    }
    setScanning(true);
    setScanError(null);
    const fetched = await fetchExternalAgentSite(urlInput.trim());
    if (!fetched.ok || !fetched.manifest) {
      setScanError(fetched.error || 'Unable to inspect URL.');
      setScanning(false);
      return;
    }
    const net = fetched.network || {};
    setManifestJson(JSON.stringify(fetched.manifest, null, 2));
    setNetworkJson(JSON.stringify(net, null, 2));
    const rep = await runFullInspection({
      targetLabel: fetched.manifest.brand || fetched.baseUrl || urlInput.trim(),
      targetUrl: fetched.baseUrl || urlInput.trim(),
      manifest: fetched.manifest,
      network: net,
      corsStatus: fetched.corsStatus,
      sourceMode: 'live_url',
      weights,
    });
    setReport(rep);
    recordHistory(rep);
    setScanning(false);
    goToTab('inspect');
  };

  const handleInspectManualJson = async () => {
    setScanError(null);
    if (!manifestJson.trim() || !networkJson.trim()) {
      setScanError(
        'Both documents are blank. Paste agent-manifest.json and the network JSON, inspect a URL from Overview, or click a preset above.'
      );
      return;
    }
    let m: AgentManifest;
    let n: AgentNetworkDef;
    try {
      m = JSON.parse(manifestJson) as AgentManifest;
    } catch (e) {
      setScanError(`Invalid manifest JSON: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    try {
      n = JSON.parse(networkJson) as AgentNetworkDef;
    } catch (e) {
      setScanError(`Invalid network JSON: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    const rep = await runFullInspection({
      targetLabel: m.brand || 'Manual JSON Inspection',
      manifest: m,
      network: n,
      corsStatus: 'local',
      sourceMode: 'uploaded_json',
      weights,
    });
    setReport(rep);
    recordHistory(rep);
  };

  const applyRepairsAndRevalidate = async () => {
    if (!repairResult) return;
    setManifestJson(JSON.stringify(repairResult.repairedManifest, null, 2));
    setNetworkJson(JSON.stringify(repairResult.repairedNetwork, null, 2));
    const rep = await runFullInspection({
      targetLabel: `${report?.targetLabel || 'Repaired'} (Repaired)`,
      manifest: repairResult.repairedManifest,
      network: repairResult.repairedNetwork,
      corsStatus: report?.corsStatus ?? 'local',
      sourceMode: 'uploaded_json',
      weights,
    });
    setReport(rep);
    recordHistory(rep);
    goToTab('inspect');
  };

  const runAllSimulations = async () => {
    for (const s of ATTACK_SCENARIOS) {
      const rep = await runFullInspection({
        targetLabel: s.title,
        manifest: s.manifest,
        network: s.network,
        corsStatus: 'local',
        sourceMode: 'preset',
        weights,
      });
      setSimResults((prev) => ({ ...prev, [s.id]: rep }));
    }
  };

  // Expose live bridge for public/site-actions.js (Open Agentic Web grounded actions)
  useEffect(() => {
    window.__OXITRUST_BRIDGE__ = {
      inspectManifest: async (preset?: string) => {
        if (preset && preset !== 'current') {
          const match = INSPECTOR_PRESETS.find((p) => p.id === preset);
          if (match) {
            const rep = await runScenario(match.scenarioId);
            return rep
              ? {
                  target: rep.targetLabel,
                  complianceStatus: rep.complianceStatus,
                  checks: rep.checks.map((c) => ({ code: c.code, status: c.status, path: c.path, message: c.message })),
                }
              : { ok: false };
          }
        }
        return report
          ? {
              target: report.targetLabel,
              complianceStatus: report.complianceStatus,
              checks: report.checks.map((c) => ({ code: c.code, status: c.status, path: c.path, message: c.message })),
            }
          : { ok: false, message: 'No scan loaded yet.' };
      },
      scanThreats: (severityFilterArg?: string) => {
        if (!report) return { ok: false, message: 'No scan loaded yet.' };
        const filtered =
          severityFilterArg && severityFilterArg !== 'all'
            ? report.findings.filter((f) => f.severity === severityFilterArg)
            : report.findings;
        return { count: filtered.length, findings: filtered };
      },
      evaluateTrust: () => {
        if (!report || !activeTrust) return { ok: false, message: 'No scan loaded yet.' };
        return { target: report.targetLabel, ...activeTrust };
      },
      proposeRepair: () => {
        if (!repairResult) return { ok: false, message: 'No scan loaded yet.' };
        return { patchCount: repairResult.patches.length, patches: repairResult.patches };
      },
      loadAttackScenario: async (scenarioId: string) => {
        const rep = await runScenario(scenarioId);
        return rep
          ? { scenarioId, decision: rep.trust.decision, score: rep.trust.overallScore, findingCount: rep.findings.length }
          : { ok: false, error: `Unknown scenario "${scenarioId}".` };
      },
    };
  }, [report, activeTrust, repairResult, runScenario]);

  const filteredFindings = useMemo(() => {
    if (!report) return [];
    return severityFilter === 'all'
      ? report.findings
      : report.findings.filter((f) => f.severity === severityFilter);
  }, [report, severityFilter]);

  const totalSpecFails = report?.checks.filter((c) => c.status === 'fail').length ?? 0;
  const totalCritical = report?.findings.filter((f) => f.severity === 'critical').length ?? 0;
  const totalHigh = report?.findings.filter((f) => f.severity === 'high').length ?? 0;
  const activeMeta = activeTrust ? decisionMeta(activeTrust.decision) : null;

  const handleSelfInspect = async () => {
    if (typeof window === 'undefined') return;
    setUrlInput(`${window.location.origin}/`);
    setScanError(null);
    setScanning(true);
    const res = await fetchExternalAgentSite(`${window.location.origin}/`);
    if (res.ok && res.manifest) {
      const rep = await runFullInspection({
        targetLabel: 'OxiTrust (Self-Inspection)',
        targetUrl: `${window.location.origin}/`,
        manifest: res.manifest,
        network: res.network || {},
        corsStatus: 'allowed',
        sourceMode: 'live_url',
        weights,
      });
      setManifestJson(JSON.stringify(res.manifest, null, 2));
      setNetworkJson(JSON.stringify(res.network || {}, null, 2));
      setReport(rep);
      recordHistory(rep);
      goToTab('inspect');
    } else {
      setScanError(res.error || 'Self-inspection failed — could not load this site\'s own agent-manifest.json.');
    }
    setScanning(false);
  };

  const openHistoryReport = (h: InspectionReport) => {
    setReport(h);
    setManifestJson(JSON.stringify(h.manifest, null, 2));
    setNetworkJson(JSON.stringify(h.network, null, 2));
    goToTab('inspect');
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  };

  return (
    <div className="min-h-screen flex text-ink-900">
      {/* Numbered index sidebar — the certificate's table of contents */}
      <aside className="w-[248px] shrink-0 hidden md:flex flex-col border-r-2 border-ink-900 px-[22px] py-7 sticky top-0 h-screen">
        <button
          onClick={() => goToTab('overview')}
          aria-label="OxiTrust — go to Overview"
          title="OxiTrust — go to Overview"
          className="pop text-left font-serif text-[30px] font-bold leading-none cursor-pointer hover:text-stamp transition-colors"
        >
          Oxi<span className="text-stamp">Trust</span>
        </button>
        <div className="text-[9.5px] tracking-[0.22em] uppercase whitespace-nowrap mt-1.5 mb-8 text-ink-300">
          Trust Gateway · Est. 2026
        </div>

        <nav className="flex flex-col">
          {NAV_ITEMS.map(({ id, label }, i) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => goToTab(id)}
                className={`group flex items-baseline gap-3 px-0.5 py-[11px] text-left text-sm border-b transition-all duration-200 hover:pl-2.5 hover:text-ink-900 hover:bg-paper-100/80 ${
                  active
                    ? 'text-ink-900 font-bold border-b-2 border-stamp'
                    : 'text-ink-700 border-paper-500'
                }`}
              >
                <span className="text-[10px] text-ink-100 tabular-nums transition-colors group-hover:text-stamp group-hover:font-bold">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {label}
                {id === 'threats' && (report?.findings.length ?? 0) > 0 && (
                  <span className="ml-auto bg-stamp text-white rounded-full px-2 py-px text-[11px] font-bold tabular-nums transition-transform duration-200 group-hover:scale-125">
                    {report?.findings.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto text-[11px] text-ink-300 leading-[1.7] border-t border-paper-500 pt-3.5">
          <span className="inline-block w-[7px] h-[7px] rounded-full bg-stamp mr-1.5 animate-pulse-dot" />
          Seal live
          {activeTrust && activeMeta
            ? ` · ${decisionStampWord(activeTrust.decision)} verdict holding`
            : ' · awaiting verdict'}
          <br />
          {report ? (
            <>
              Report SHA-256 {report.manifestHash.slice(0, 4)}…{report.manifestHash.slice(-4)}
              <br />
              Scanned{' '}
              {new Date(report.timestamp).toLocaleString([], {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
              <br />
            </>
          ) : null}
          <span className="text-verified-dark font-semibold">● Spec-Compliant · MVP 0.3</span>
          <br />
          Serves <span className="font-mono">agent-manifest.json</span> + browser runtime.
          <br />
          By Oxi · MIT
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-5 lg:px-8 py-3 border-b border-paper-500 bg-paper-100/70 backdrop-blur flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => goToTab('overview')}
              aria-label="OxiTrust — go to Overview"
              className="md:hidden pop font-serif font-bold text-lg cursor-pointer hover:text-stamp transition-colors"
            >
              Oxi<span className="text-stamp">Trust</span>
            </button>
            <span className="text-[11.5px] font-mono text-ink-300 hidden sm:inline truncate">
              {report
                ? `Active scan: ${report.targetLabel} · SHA ${report.manifestHash.slice(0, 8)}`
                : 'Ready to inspect'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {activeTrust && activeMeta && (
              <span
                className="hidden sm:inline-block stamp !border-2 text-[10.5px] !px-2.5 !py-0.5"
                style={{ color: activeMeta.color, backgroundColor: `${activeMeta.color}0d` }}
              >
                {decisionStampWord(activeTrust.decision)} · {activeTrust.overallScore}/100
              </span>
            )}
            <button
              onClick={() => setChatOpen((v) => !v)}
              aria-expanded={chatOpen}
              className="pop inline-flex items-center gap-1.5 px-3.5 py-2 bg-ink-900 text-paper-200 text-xs font-bold hover:bg-stamp shadow-hard-sm"
            >
              <Bot className="w-3.5 h-3.5" />
              Ask Coordinator
            </button>
          </div>
        </header>

        {/* Mobile tab bar */}
        <div className="md:hidden flex gap-1.5 overflow-x-auto px-3 py-2 border-b border-paper-500 bg-paper-100/70">
          {NAV_ITEMS.map(({ id, label }, i) => (
            <button
              key={id}
              onClick={() => goToTab(id)}
              className={`chip-pop shrink-0 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
                tab === id
                  ? 'bg-ink-900 text-paper-200 border-ink-900'
                  : 'text-ink-500 border-paper-700 bg-paper-50/70'
              }`}
            >
              {String(i + 1).padStart(2, '0')} {label}
            </button>
          ))}
        </div>

        <main className="flex-1 px-5 lg:px-[42px] py-7 max-w-[1180px] w-full mx-auto">
          <div key={tab} className="animate-fade-slide">
            {tab === 'overview' && (
              <OverviewTab
                report={report}
                activeTrust={activeTrust}
                activeMeta={activeMeta}
                history={history}
                urlInput={urlInput}
                onUrlInputChange={setUrlInput}
                scanning={scanning}
                scanError={scanError}
                totalCritical={totalCritical}
                totalHigh={totalHigh}
                totalSpecFails={totalSpecFails}
                onInspectUrl={handleInspectUrl}
                onSelfInspect={handleSelfInspect}
                onRunScenario={(scenarioId, switchTab) => void runScenario(scenarioId, switchTab)}
                onOpenHistory={openHistoryReport}
                onClearHistory={clearHistory}
                onGoToTab={goToTab}
              />
            )}
            {tab === 'inspect' && (
              <InspectTab
                report={report}
                manifestJson={manifestJson}
                networkJson={networkJson}
                onManifestJsonChange={setManifestJson}
                onNetworkJsonChange={setNetworkJson}
                onInspectManualJson={handleInspectManualJson}
                scanError={scanError}
                onRunScenario={(scenarioId, switchTab) => void runScenario(scenarioId, switchTab)}
                onGoToTab={goToTab}
              />
            )}
            {tab === 'threats' && (
              <ThreatsTab
                hasReport={report !== null}
                filteredFindings={filteredFindings}
                severityFilter={severityFilter}
                onSeverityFilterChange={setSeverityFilter}
              />
            )}
            {tab === 'network' &&
              (report ? (
                <NetworkTab
                  report={report}
                  decision={activeTrust?.decision ?? report.trust.decision}
                />
              ) : (
                <AwaitingTab
                  index="04"
                  kicker="Agent Network"
                  title={<>Delegation, <em className="text-stamp">mapped on paper.</em></>}
                  lede="Interactive risk-colored graph showing delegation paths, local site actions, and external origin boundaries."
                  message="No agent has been inspected yet, so there is no delegation map to draw. Run an inspection and every agent, tool, and external boundary will be plotted here."
                  onGoOverview={() => goToTab('overview')}
                />
              ))}
            {tab === 'gateway' && !(report && activeTrust && activeMeta) && (
              <AwaitingTab
                index="05"
                kicker="Trust Gateway"
                title={<>The verdict, <em className="text-stamp">stamped.</em></>}
                lede="Enforces policy decisions before delegation. Adjust dimension weights live — critical findings still override high averages."
                message="No verdict exists yet. Inspect an agent first; then this page stamps Allow, Consent, Restricted, or Block with the full reasoning."
                onGoOverview={() => goToTab('overview')}
              />
            )}
            {tab === 'gateway' && report && activeTrust && activeMeta && (
              <GatewayTab
                report={report}
                activeTrust={activeTrust}
                activeMeta={activeMeta}
                weights={weights}
                onWeightsChange={setWeights}
                consentGranted={consentGranted}
                onConsentChange={(reportId, granted) =>
                  setConsentGranted((p) => ({ ...p, [reportId]: granted }))
                }
                onGoToTab={goToTab}
              />
            )}
            {tab === 'repair' && !(report && repairResult) && (
              <AwaitingTab
                index="06"
                kicker="Manifest Studio"
                title={<>Redline the <em className="text-stamp">manifest.</em></>}
                lede="Deterministic before/after patches — never invents real URLs or credentials; placeholders requiring user review are flagged explicitly."
                message="Nothing to redline yet. Inspect an agent (or run the Malformed preset) and every proposed correction will appear here as a before/after edit."
                onGoOverview={() => goToTab('overview')}
              />
            )}
            {tab === 'repair' && report && repairResult && (
              <RepairTab
                repairResult={repairResult}
                copiedId={copiedId}
                onCopyText={copyText}
                onApplyRepairs={applyRepairsAndRevalidate}
              />
            )}
            {tab === 'simulation' && (
              <SimulationTab
                simResults={simResults}
                onRunAll={runAllSimulations}
                onRunScenario={(scenarioId, switchTab) => void runScenario(scenarioId, switchTab)}
              />
            )}
            {tab === 'badge_sdk' && (
              <BadgeSdkTab
                report={report}
                onGoOverview={() => goToTab('overview')}
                badgeSvg={badgeSvg}
                copiedId={copiedId}
                onCopyText={copyText}
              />
            )}
          </div>
        </main>
      </div>

      {/* Interactive Browser-Native Coordinator Chat */}
      <AgentChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        report={report}
        onRunPreset={(presetId) => {
          const match = INSPECTOR_PRESETS.find((p) => p.id === presetId);
          if (match) void runScenario(match.scenarioId, presetId === 'malformed' ? 'repair' : 'threats');
        }}
      />
    </div>
  );
}
