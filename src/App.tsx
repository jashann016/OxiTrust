import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  History,
  Lock,
  Moon,
  Network,
  Play,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AgentChatDrawer } from './components/AgentChatDrawer';
import { AgentGraph } from './components/AgentGraph';
import { decisionMeta, ScoreGauge } from './components/ScoreGauge';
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

type Tab =
  | 'overview'
  | 'inspect'
  | 'threats'
  | 'network'
  | 'gateway'
  | 'repair'
  | 'simulation'
  | 'badge_sdk';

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

const NAV_ITEMS: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'inspect', label: 'Inspect Agent', icon: Search },
  { id: 'threats', label: 'Threat Findings', icon: ShieldAlert },
  { id: 'network', label: 'Agent Network', icon: Network },
  { id: 'gateway', label: 'Trust Gateway', icon: Lock },
  { id: 'repair', label: 'Manifest Studio', icon: Wrench },
  { id: 'simulation', label: 'Simulation Lab', icon: Play },
  { id: 'badge_sdk', label: 'Badge & SDK', icon: Code2 },
];

function severityBadge(sev: Severity) {
  switch (sev) {
    case 'critical':
      return 'bg-red-500/15 text-red-400 border-red-500/35';
    case 'high':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/35';
    case 'medium':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/35';
    case 'low':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35';
    default:
      return 'bg-slate-500/15 text-slate-400 border-slate-500/35';
  }
}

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
          {/* ============ OVERVIEW ============ */}
          {tab === 'overview' && (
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
                        onClick={() => runScenario(p.scenarioId, 'inspect')}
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
                      onChange={(e) => setUrlInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleInspectUrl()}
                      placeholder="https://your-agentic-site.example/  (or click Self-Inspect)"
                      className="w-full bg-transparent text-sm outline-none font-mono"
                    />
                  </div>
                  <button
                    onClick={handleInspectUrl}
                    disabled={scanning}
                    className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-obsidian-950 font-bold text-sm transition disabled:opacity-50"
                  >
                    {scanning ? 'Inspecting…' : 'Start Inspection'}
                  </button>
                  <button
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        setUrlInput(`${window.location.origin}/`);
                        void (async () => {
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
                        })();
                      }
                    }}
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
                    <button onClick={() => setTab('gateway')} className="text-xs text-cyan-400 hover:underline">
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
                        onClick={() => {
                          setHistory([]);
                          localStorage.removeItem(HISTORY_KEY);
                        }}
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
                          onClick={() => {
                            setReport(h);
                            setManifestJson(JSON.stringify(h.manifest, null, 2));
                            setNetworkJson(JSON.stringify(h.network, null, 2));
                            setTab('inspect');
                          }}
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
          )}

          {/* ============ INSPECT AGENT ============ */}
          {tab === 'inspect' && (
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
                      onClick={() => runScenario(p.scenarioId)}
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
                    onChange={(e) => setManifestJson(e.target.value)}
                    rows={11}
                    className="w-full rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 p-3 text-[11px] font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold font-mono text-emerald-400">&lt;network&gt;.network.json</span>
                    <button
                      onClick={handleInspectManualJson}
                      className="px-3 py-1 rounded-lg bg-cyan-500 text-obsidian-950 font-bold text-[11px] hover:bg-cyan-400"
                    >
                      Run Validation
                    </button>
                  </div>
                  <textarea
                    value={networkJson}
                    onChange={(e) => setNetworkJson(e.target.value)}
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
                        onClick={() => setTab('repair')}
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
          )}

          {/* ============ THREAT FINDINGS ============ */}
          {tab === 'threats' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">Deterministic Threat Findings</h2>
                  <p className="text-xs text-slate-400">
                    Rule-based static security analysis — LLM explanations are strictly optional, never the primary defense.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase border ${
                        severityFilter === sev
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
                          : 'border-slate-200 dark:border-obsidian-700 text-slate-400'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              {filteredFindings.length === 0 ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
                  <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                  <div className="font-bold text-emerald-400">No threat findings in this filter</div>
                  <p className="text-xs text-slate-400 mt-1">Try loading the Prompt Injection or sly_data Leak preset to inspect real detections.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredFindings.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${severityBadge(f.severity)}`}>
                            {f.severity}
                          </span>
                          <span className="text-xs font-mono text-slate-400">{f.id}</span>
                          <span className="text-sm font-bold">{f.title}</span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-obsidian-800 text-slate-400">
                          {f.category} · {f.confidence} confidence
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 p-2.5 text-[11px] font-mono text-red-500 dark:text-red-300">
                        Evidence ({f.agent} @ {f.path}): &ldquo;{f.evidence}&rdquo;
                      </div>
                      <div className="grid md:grid-cols-2 gap-3 text-xs">
                        <div className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-slate-100">Why it matters: </strong>
                          {f.explanation}
                        </div>
                        <div className="text-emerald-700 dark:text-emerald-300">
                          <strong>Remediation: </strong>
                          {f.remediation}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============ AGENT NETWORK GRAPH ============ */}
          {tab === 'network' && report && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold">Agent Network Visualizer</h2>
                <p className="text-xs text-slate-400">
                  Interactive risk-colored graph showing delegation paths, local site actions, and external origin boundaries.
                </p>
              </div>
              <AgentGraph
                manifest={report.manifest}
                network={report.network}
                findings={report.findings}
                decision={activeTrust?.decision ?? report.trust.decision}
              />
            </div>
          )}

          {/* ============ TRUST GATEWAY ============ */}
          {tab === 'gateway' && report && activeTrust && activeMeta && (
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
                        onClick={() => setTab('repair')}
                        className="flex-1 px-4 py-2 rounded-xl bg-amber-500 text-obsidian-950 font-bold text-xs hover:bg-amber-400"
                      >
                        Delegation Blocked — Repair Manifest First →
                      </button>
                    ) : (
                      <button
                        onClick={() => setConsentGranted((p) => ({ ...p, [report.id]: true }))}
                        className="flex-1 px-4 py-2 rounded-xl bg-emerald-500 text-obsidian-950 font-bold text-xs hover:bg-emerald-400"
                      >
                        {consentGranted[report.id]
                          ? '✓ Consent Granted for This Session'
                          : 'Approve Scoped Delegation'}
                      </button>
                    )}
                    <button
                      onClick={() => setConsentGranted((p) => ({ ...p, [report.id]: false }))}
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
                      onClick={() => setWeights(DEFAULT_TRUST_WEIGHTS)}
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
                          onChange={(e) => setWeights((prev) => ({ ...prev, [d.key]: Number(e.target.value) }))}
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
          )}

          {/* ============ MANIFEST REPAIR STUDIO ============ */}
          {tab === 'repair' && report && repairResult && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">Manifest Repair Studio</h2>
                  <p className="text-xs text-slate-400">
                    Deterministic before/after patches — never invents real URLs or credentials; placeholders requiring user review are flagged explicitly.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => copyText(JSON.stringify(repairResult.repairedManifest, null, 2), 'repaired_m')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-obsidian-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === 'repaired_m' ? 'Copied!' : 'Copy Manifest'}
                  </button>
                  <button
                    onClick={applyRepairsAndRevalidate}
                    disabled={repairResult.patches.length === 0}
                    className="px-4 py-1.5 rounded-xl bg-emerald-500 text-obsidian-950 font-bold text-xs hover:bg-emerald-400 disabled:opacity-40"
                  >
                    Apply All &amp; Revalidate
                  </button>
                </div>
              </div>

              {repairResult.patches.length === 0 ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-sm text-emerald-400 font-semibold">
                  ✓ No automated repairs needed — manifest and network look structurally clean!
                </div>
              ) : (
                <div className="space-y-3">
                  {repairResult.patches.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400">{p.id}</span>
                          <span className="font-bold">{p.description}</span>
                        </div>
                        {p.requiresUserInput && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            Review Required
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {p.target} @ {p.path}
                      </div>
                      <div className="grid md:grid-cols-2 gap-2 text-[11px] font-mono">
                        <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-400 break-all">
                          − {p.before}
                        </div>
                        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 break-all">
                          + {p.after}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============ SIMULATION LAB ============ */}
          {tab === 'simulation' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">Live Attack Simulation Lab</h2>
                  <p className="text-xs text-slate-400">
                    7 synthetic Open Agentic Web scenarios executed live against the real OxiTrust validator, threat scanner, and policy engine.
                  </p>
                </div>
                <button
                  onClick={runAllSimulations}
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
                          onClick={() => runScenario(s.id, 'inspect')}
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
          )}

          {/* ============ BADGE & DEVELOPER SDK ============ */}
          {tab === 'badge_sdk' && report && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold">Trust Badge &amp; Reusable Developer SDK</h2>
                <p className="text-xs text-slate-400">
                  Evidence-linked SVG badge (no fake certifications) plus copyable TypeScript SDK usage for any Open Agentic Website.
                </p>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-3">
                  <div className="text-sm font-bold">Embeddable Spec-Checked Badge</div>
                  <div
                    className="p-5 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-obsidian-700 flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: badgeSvg }}
                  />
                  <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
                    <div>Manifest Hash: {report.manifestHash}</div>
                    <div>Spec Profile: {report.specProfile}</div>
                    <div>Inspected At: {new Date(report.timestamp).toLocaleString()}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => copyText(badgeSvg, 'svg')}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500 text-obsidian-950 font-bold text-xs flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copiedId === 'svg' ? 'Copied!' : 'Copy SVG'}
                    </button>
                    <button
                      onClick={() => {
                        const blob = new Blob([badgeSvg], { type: 'image/svg+xml' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `oxitrust-badge-${report.manifestHash.slice(0, 6)}.svg`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-obsidian-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download SVG
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5 space-y-3">
                  <div className="text-sm font-bold">Open-Source Modules (`src/engine/`)</div>
                  <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">validator.ts</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">threatScanner.ts</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">trustEngine.ts</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400">repairStudio.ts</span>
                  </div>
                  <pre className="p-3 rounded-xl bg-obsidian-950 text-cyan-200 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`import { runFullInspection } from './src/engine/inspector';

const report = await runFullInspection({
  targetLabel: 'Peer Agent Site',
  manifest,
  network,
  sourceMode: 'live_url',
});

if (report.trust.decision === 'block') {
  throw new Error(report.trust.decisionReason);
}`}
                  </pre>
                  <div className="text-[11px] text-slate-400">
                    Self-published artifacts:{' '}
                    <a href="./agent-manifest.json" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                      agent-manifest.json <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    ·{' '}
                    <a href="./oxitrust_gateway.network.json" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                      oxitrust_gateway.network.json <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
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
