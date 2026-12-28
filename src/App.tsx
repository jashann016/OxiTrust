import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, Moon, Shield, Sun } from 'lucide-react';
import { AgentChatDrawer } from './components/AgentChatDrawer';
import { NAV_ITEMS, type Tab } from './components/navigation';
import { decisionMeta } from './components/ScoreGauge';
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
  const [dark, setDark] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');
  const [chatOpen, setChatOpen] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [manifestJson, setManifestJson] = useState(() =>
    JSON.stringify(ATTACK_SCENARIOS[1].manifest, null, 2)
  );
  const [networkJson, setNetworkJson] = useState(() =>
    JSON.stringify(ATTACK_SCENARIOS[1].network, null, 2)
  );
  const [scanError, setScanError] = useState<string | null>(null);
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

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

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
      if (switchTab) setTab(switchTab);
      return rep;
    },
    [recordHistory, weights]
  );

  // Run one initial real scan of the Prompt Injection demo so Overview is rich immediately (real deterministic scan, never fake!)
  useEffect(() => {
    if (!report) {
      void runScenario('injection');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const copyText = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleInspectUrl = async () => {
    if (!urlInput.trim()) return;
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
    setTab('inspect');
  };

  const handleInspectManualJson = async () => {
    setScanError(null);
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
    setTab('inspect');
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
      setTab('inspect');
    }
    setScanning(false);
  };

  const openHistoryReport = (h: InspectionReport) => {
    setReport(h);
    setManifestJson(JSON.stringify(h.manifest, null, 2));
    setNetworkJson(JSON.stringify(h.network, null, 2));
    setTab('inspect');
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {/* Left Sidebar (ctrl.ai / Aikido style) */}
      <aside className="w-60 shrink-0 hidden md:flex flex-col border-r border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-obsidian-700 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center">
            <Shield className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight">
              Oxi<span className="text-cyan-400">Trust</span>
            </div>
            <div className="text-[9.5px] font-mono uppercase tracking-widest text-slate-400">
              Trust Gateway
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-obsidian-800 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
                {id === 'threats' && (report?.findings.length ?? 0) > 0 && (
                  <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400">
                    {report?.findings.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-obsidian-700 space-y-2">
          <div className="rounded-xl p-2.5 bg-slate-50 dark:bg-obsidian-850 border border-slate-200 dark:border-obsidian-700 text-[10.5px]">
            <div className="flex items-center justify-between text-emerald-500 font-bold">
              <span>● Spec-Compliant</span>
              <span className="font-mono text-[9.5px]">MVP 0.3</span>
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-1">
              OxiTrust itself serves <span className="font-mono">agent-manifest.json</span> + browser runtime.
            </div>
          </div>
          <div className="flex items-center justify-between px-1 text-[10.5px] text-slate-400">
            <span>By Oxi · MIT</span>
            <button
              onClick={() => setDark((d) => !d)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-obsidian-800"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 px-5 border-b border-slate-200 dark:border-obsidian-700 bg-white/80 dark:bg-obsidian-900/80 backdrop-blur flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <span className="md:hidden font-extrabold text-sm">
              Oxi<span className="text-cyan-400">Trust</span>
            </span>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline truncate">
              {report ? `Active scan: ${report.targetLabel} · SHA ${report.manifestHash.slice(0, 8)}` : 'Ready to inspect'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {activeTrust && activeMeta && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                  dark ? activeMeta.bg : activeMeta.lightBg
                }`}
              >
                {activeMeta.label} · {activeTrust.overallScore}/100
              </span>
            )}
            <button
              onClick={() => setChatOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 text-obsidian-950 text-xs font-bold hover:bg-cyan-400 transition"
            >
              <Bot className="w-3.5 h-3.5" />
              Ask Coordinator
            </button>
          </div>
        </header>

        {/* Mobile Tab Bar */}
        <div className="md:hidden flex gap-1.5 overflow-x-auto px-3 py-2 border-b border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900">
          {NAV_ITEMS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                tab === id
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                  : 'text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-5 lg:p-6 max-w-6xl w-full mx-auto space-y-5">
          {tab === 'overview' && (
            <OverviewTab
              dark={dark}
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
              onGoToTab={setTab}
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
              onGoToTab={setTab}
            />
          )}
          {tab === 'threats' && (
            <ThreatsTab
              filteredFindings={filteredFindings}
              severityFilter={severityFilter}
              onSeverityFilterChange={setSeverityFilter}
            />
          )}
          {tab === 'network' && report && (
            <NetworkTab
              report={report}
              decision={activeTrust?.decision ?? report.trust.decision}
            />
          )}
          {tab === 'gateway' && report && activeTrust && activeMeta && (
            <GatewayTab
              dark={dark}
              report={report}
              activeTrust={activeTrust}
              activeMeta={activeMeta}
              weights={weights}
              onWeightsChange={setWeights}
              consentGranted={consentGranted}
              onConsentChange={(reportId, granted) =>
                setConsentGranted((p) => ({ ...p, [reportId]: granted }))
              }
              onGoToTab={setTab}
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
              dark={dark}
              simResults={simResults}
              onRunAll={runAllSimulations}
              onRunScenario={(scenarioId, switchTab) => void runScenario(scenarioId, switchTab)}
            />
          )}
          {tab === 'badge_sdk' && report && (
            <BadgeSdkTab
              report={report}
              badgeSvg={badgeSvg}
              copiedId={copiedId}
              onCopyText={copyText}
            />
          )}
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
