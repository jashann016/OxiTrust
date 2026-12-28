import React, { useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, Globe, Wrench, X, AlertTriangle } from 'lucide-react';
import type { AgentManifest, AgentNetworkDef, NetworkAgent, ThreatFinding } from '../engine/types';

interface GraphNode {
  id: string;
  label: string;
  kind: 'gateway' | 'agent' | 'tool' | 'external';
  x: number;
  y: number;
  risk: 'safe' | 'warn' | 'critical';
  description: string;
  instructions?: string;
  slyData?: string;
  findings: ThreatFinding[];
}

interface GraphEdge {
  from: string;
  to: string;
  external?: boolean;
  risky?: boolean;
}

export function AgentGraph({
  manifest,
  network,
  findings,
  decision,
}: {
  manifest: AgentManifest;
  network: AgentNetworkDef;
  findings: ThreatFinding[];
  decision: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { nodes, edges } = useMemo(() => {
    const rawAgents: NetworkAgent[] = Array.isArray(network?.tools)
      ? network.tools
      : Array.isArray(network?.agents)
        ? network.agents
        : [];
    const frontName = manifest?.networks?.[0]?.front_man || '';
    const nodeList: GraphNode[] = [];
    const edgeList: GraphEdge[] = [];
    const externalSet = new Set<string>();
    const toolRefSet = new Set<string>();

    const gatewayRisk: 'safe' | 'warn' | 'critical' =
      decision === 'block' ? 'critical' : decision === 'allow' ? 'safe' : 'warn';

    nodeList.push({
      id: '__gateway__',
      label: 'OxiTrust Gateway',
      kind: 'gateway',
      x: 110,
      y: 210,
      risk: gatewayRisk,
      description: 'Policy enforcement boundary inspecting manifests before delegation.',
      findings: findings.filter((f) => f.agent === 'site'),
    });

    const agentYStep = rawAgents.length > 1 ? Math.min(92, 300 / (rawAgents.length - 1)) : 0;
    const agentStartY = rawAgents.length > 1 ? 210 - ((rawAgents.length - 1) * agentYStep) / 2 : 210;

    rawAgents.forEach((a, i) => {
      if (!a || !a.name) return;
      const aFindings = findings.filter((f) => f.agent === a.name);
      const hasCrit = aFindings.some((f) => f.severity === 'critical');
      const hasHigh = aFindings.some((f) => f.severity === 'high' || f.severity === 'medium');
      const risk: 'safe' | 'warn' | 'critical' = hasCrit ? 'critical' : hasHigh ? 'warn' : 'safe';
      const isFront = a.name === frontName;
      nodeList.push({
        id: a.name,
        label: a.name,
        kind: a.class || a.toolbox ? 'tool' : 'agent',
        x: isFront ? 360 : 415,
        y: agentStartY + i * agentYStep,
        risk,
        description: a.function?.description || a.description || 'No description provided.',
        instructions: a.instructions,
        slyData: a.allow ? JSON.stringify(a.allow) : 'deny-by-default (unset)',
        findings: aFindings,
      });

      if (isFront || i === 0) {
        edgeList.push({ from: '__gateway__', to: a.name, risky: risk !== 'safe' });
      }

      if (Array.isArray(a.tools)) {
        a.tools.forEach((ref) => {
          if (typeof ref === 'string') {
            if (rawAgents.some((x) => x?.name === ref)) {
              edgeList.push({ from: a.name!, to: ref, risky: aFindings.length > 0 });
            } else if (/^https?:\/\//i.test(ref)) {
              externalSet.add(ref);
              edgeList.push({ from: a.name!, to: `ext:${ref}`, external: true, risky: /^http:\/\//i.test(ref) });
            } else {
              toolRefSet.add(ref);
              edgeList.push({ from: a.name!, to: `tool:${ref}`, risky: false });
            }
          } else if (ref && typeof ref === 'object' && typeof ref.url === 'string') {
            externalSet.add(ref.url);
            edgeList.push({ from: a.name!, to: `ext:${ref.url}`, external: true, risky: /^http:\/\//i.test(ref.url) });
          }
        });
      }
    });

    const rightItems = [
      ...Array.from(toolRefSet).map((t) => ({ id: `tool:${t}`, label: t, kind: 'tool' as const, ext: false })),
      ...Array.from(externalSet).map((u) => ({
        id: `ext:${u}`,
        label: u.replace(/^https?:\/\//i, '').slice(0, 26),
        kind: 'external' as const,
        ext: true,
        rawUrl: u,
      })),
    ];

    const rStep = rightItems.length > 1 ? Math.min(64, 300 / (rightItems.length - 1)) : 0;
    const rStartY = rightItems.length > 1 ? 210 - ((rightItems.length - 1) * rStep) / 2 : 210;

    rightItems.forEach((item, idx) => {
      const isHttp = item.ext && 'rawUrl' in item && /^http:\/\//i.test(item.rawUrl || '');
      nodeList.push({
        id: item.id,
        label: item.label,
        kind: item.kind,
        x: 690,
        y: rStartY + idx * rStep,
        risk: isHttp ? 'critical' : item.ext ? 'warn' : 'safe',
        description: item.ext
          ? `External endpoint (${'rawUrl' in item ? item.rawUrl : item.label}). Consent required before contact.`
          : 'Registered local site action or bound capability.',
        findings: [],
      });
    });

    return { nodes: nodeList, edges: edgeList };
  }, [manifest, network, findings, decision]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || null;

  const strokeFor = (risk: 'safe' | 'warn' | 'critical') =>
    risk === 'critical' ? '#EF4444' : risk === 'warn' ? '#F59E0B' : '#10B981';

  return (
    <div className="relative flex flex-col lg:flex-row gap-4 h-full">
      <div className="flex-1 rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 dot-grid overflow-hidden relative min-h-[430px]">
        <div className="absolute top-3 left-4 flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 z-10">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Safe</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> Warning / Consent</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500" /> Critical / Block</span>
          <span className="hidden sm:inline text-slate-400">· Click any node to inspect</span>
        </div>

        <svg viewBox="0 0 820 420" className="w-full h-full min-h-[430px]">
          <defs>
            <marker id="arrowSafe" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#475569" />
            </marker>
            <marker id="arrowRisk" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#F59E0B" />
            </marker>
          </defs>

          {/* Curved edges */}
          {edges.map((e, i) => {
            const src = nodes.find((n) => n.id === e.from);
            const dst = nodes.find((n) => n.id === e.to);
            if (!src || !dst) return null;
            const x1 = src.x + 82;
            const y1 = src.y;
            const x2 = dst.x - 86;
            const y2 = dst.y;
            const mx = (x1 + x2) / 2;
            const path = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
            return (
              <path
                key={i}
                d={path}
                fill="none"
                stroke={e.risky ? '#F59E0B' : '#475569'}
                strokeWidth={e.risky ? 2 : 1.5}
                strokeDasharray={e.external ? '5 4' : undefined}
                opacity={e.risky ? 0.9 : 0.65}
                markerEnd={e.risky ? 'url(#arrowRisk)' : 'url(#arrowSafe)'}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((n) => {
            const active = selectedId === n.id;
            const stroke = strokeFor(n.risk);
            return (
              <g
                key={n.id}
                transform={`translate(${n.x - 82}, ${n.y - 24})`}
                onClick={() => setSelectedId(n.id)}
                className="cursor-pointer group"
              >
                <rect
                  width="164"
                  height="48"
                  rx="11"
                  fill={n.kind === 'gateway' ? '#0F172A' : '#111A2C'}
                  stroke={active ? '#22D3EE' : stroke}
                  strokeWidth={active ? 2.6 : 1.6}
                />
                <circle cx="16" cy="24" r="5" fill={stroke} />
                <text x="28" y="21" fill="#F1F5F9" fontSize="11.5" fontWeight="700" className="font-sans">
                  {n.label.length > 18 ? `${n.label.slice(0, 17)}…` : n.label}
                </text>
                <text x="28" y="35" fill="#94A3B8" fontSize="9.2" fontWeight="600" className="font-mono uppercase">
                  {n.kind}
                  {n.findings.length > 0 ? ` · ${n.findings.length} flag` : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Side Inspector Drawer */}
      <div className="w-full lg:w-80 rounded-2xl border border-slate-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 flex flex-col">
        {!selectedNode ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 text-slate-400">
            <ShieldCheck className="w-9 h-9 text-cyan-400/70 mb-2" />
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">Select a Node</div>
            <p className="text-xs mt-1 leading-relaxed">
              Click any agent, gateway, tool, or external boundary in the graph to inspect its permissions, instructions, and findings.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {selectedNode.kind === 'external' ? (
                  <Globe className="w-4 h-4 text-amber-400" />
                ) : selectedNode.kind === 'tool' ? (
                  <Wrench className="w-4 h-4 text-cyan-400" />
                ) : selectedNode.risk === 'critical' ? (
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                )}
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{selectedNode.label}</div>
                  <div className="text-[10px] font-mono uppercase text-slate-400">{selectedNode.kind} node</div>
                </div>
              </div>
              <button
                onClick={() => setSelectedId(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-obsidian-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-obsidian-850 rounded-xl p-3 border border-slate-200 dark:border-obsidian-700">
              {selectedNode.description}
            </div>

            {selectedNode.slyData && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">sly_data Rule</div>
                <div className="text-[11px] font-mono bg-slate-100 dark:bg-obsidian-950 rounded-lg p-2 border border-slate-200 dark:border-obsidian-700 text-cyan-700 dark:text-cyan-300 break-all">
                  {selectedNode.slyData}
                </div>
              </div>
            )}

            {selectedNode.instructions && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Published Instructions</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-obsidian-950 rounded-lg p-2.5 border border-slate-200 dark:border-obsidian-700 max-h-28 overflow-y-auto leading-relaxed">
                  {selectedNode.instructions}
                </div>
              </div>
            )}

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Findings ({selectedNode.findings.length})
              </div>
              {selectedNode.findings.length === 0 ? (
                <div className="text-xs text-emerald-500 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
                  No direct findings attached to this node.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                  {selectedNode.findings.map((f) => (
                    <div
                      key={f.id}
                      className="text-[11px] p-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-200"
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {f.title}
                      </div>
                      <div className="text-[10px] font-mono opacity-80 mt-0.5">{f.path}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
