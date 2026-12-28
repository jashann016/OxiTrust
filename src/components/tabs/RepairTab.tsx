import React from 'react';
import { Copy } from 'lucide-react';
import { TabHeader } from '../TabHeader';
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
    <div className="space-y-5">
      <TabHeader
        index="06"
        kicker="Manifest Studio"
        title={
          <>
            Redline the <em className="text-stamp">manifest.</em>
          </>
        }
        lede="Deterministic before/after patches — never invents real URLs or credentials; placeholders requiring user review are flagged explicitly, in the margin, like an editor would."
      >
        <button
          onClick={() => onCopyText(JSON.stringify(repairResult.repairedManifest, null, 2), 'repaired_m')}
          className="pop px-3.5 py-2 border-2 border-ink-900 text-xs font-bold flex items-center gap-1.5 hover:bg-ink-900 hover:text-paper-200"
        >
          <Copy className="w-3.5 h-3.5" />
          {copiedId === 'repaired_m' ? 'Copied!' : copiedId === 'failed:repaired_m' ? 'Copy failed' : 'Copy Manifest'}
        </button>
        <button
          onClick={onApplyRepairs}
          disabled={repairResult.patches.length === 0}
          className="pop px-4 py-2 bg-verified text-paper-50 font-bold text-xs hover:bg-verified-dark disabled:opacity-40"
        >
          Apply All &amp; Revalidate
        </button>
      </TabHeader>

      {repairResult.patches.length === 0 ? (
        <div
          className="fly fly-alt cert lift p-10 text-center"
          style={{ '--d': '140ms' } as React.CSSProperties}
        >
          <span className="stamp text-[13px] text-verified" style={{ backgroundColor: 'rgba(76,122,91,0.06)' }}>
            Clean
          </span>
          <p className="font-serif text-[20px] font-semibold mt-4">
            No automated repairs needed
          </p>
          <p className="text-xs text-ink-400 mt-1">
            Manifest and network look structurally clean — the document passes as written.
          </p>
        </div>
      ) : (
        <div
          className="fly cert overflow-hidden"
          style={{ '--d': '140ms' } as React.CSSProperties}
        >
          <div className="px-6 py-3.5 border-b-2 border-ink-900 flex items-center justify-between">
            <span className="lab">
              Proposed corrections · {repairResult.patches.length} patch
              {repairResult.patches.length === 1 ? '' : 'es'}
            </span>
            <span className="text-[11px] font-mono text-ink-300">
              <span className="text-stamp-dark font-bold">− struck</span> ·{' '}
              <span className="text-verified-dark font-bold">+ inserted</span>
            </span>
          </div>
          {repairResult.patches.map((p, i) => (
            <article
              key={p.id}
              className="row-hover px-6 py-4 border-b border-paper-500 last:border-b-0 animate-rise"
              style={{ animationDelay: `${Math.min(i, 8) * 70}ms` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="font-mono font-bold px-1.5 py-0.5 border border-paper-600 bg-paper-100 text-stamp-dark">
                    {p.id}
                  </span>
                  <span className="font-serif text-[16px] font-semibold">{p.description}</span>
                </div>
                {p.requiresUserInput && (
                  <span className="stamp !border-2 text-[9.5px] !px-2 !py-0.5 text-caution" style={{ backgroundColor: 'rgba(185,122,30,0.07)' }}>
                    Review Required
                  </span>
                )}
              </div>
              <div className="text-[10.5px] font-mono text-ink-300 mt-1.5">
                {p.target} @ {p.path}
              </div>
              <div className="grid md:grid-cols-2 gap-2.5 mt-3 text-[11px] font-mono leading-relaxed">
                <div className="p-3 border-l-[3px] border-stamp bg-stamp-soft text-stamp-dark break-all">
                  <span className="line-through decoration-stamp/60">− {p.before}</span>
                </div>
                <div className="p-3 border-l-[3px] border-verified bg-verified-soft text-verified-dark break-all">
                  + {p.after}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
