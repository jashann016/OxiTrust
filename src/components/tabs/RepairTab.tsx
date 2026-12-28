import React from 'react';
import { Copy } from 'lucide-react';
import type { RepairResult } from '../../engine/types';

interface RepairTabProps {
  repairResult: RepairResult;
  copiedId: string | null;
  onCopyText: (text: string, id: string) => void;
  onApplyRepairs: () => void;
}

export function RepairTab({
  repairResult,
  copiedId,
  onCopyText,
  onApplyRepairs,
}: RepairTabProps) {
  return (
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
          onClick={() => onCopyText(JSON.stringify(repairResult.repairedManifest, null, 2), 'repaired_m')}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-obsidian-700 text-xs font-semibold flex items-center gap-1.5"
        >
          <Copy className="w-3.5 h-3.5" />
          {copiedId === 'repaired_m' ? 'Copied!' : 'Copy Manifest'}
        </button>
        <button
          onClick={onApplyRepairs}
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
  );
}
