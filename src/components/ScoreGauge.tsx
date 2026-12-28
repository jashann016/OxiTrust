import React from 'react';
import type { PolicyDecision } from '../engine/types';

export function decisionMeta(decision: PolicyDecision) {
  switch (decision) {
    case 'allow':
      return {
        label: 'Allow',
        color: '#10B981',
        bg: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400',
        lightBg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      };
    case 'allow_with_restrictions':
      return {
        label: 'Allow (Restricted)',
        color: '#22D3EE',
        bg: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300',
        lightBg: 'bg-cyan-50 border-cyan-200 text-cyan-700',
      };
    case 'require_consent':
      return {
        label: 'Require Consent',
        color: '#F59E0B',
        bg: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
        lightBg: 'bg-amber-50 border-amber-200 text-amber-700',
      };
    case 'block':
      return {
        label: 'Block',
        color: '#EF4444',
        bg: 'bg-red-500/15 border-red-500/40 text-red-300',
        lightBg: 'bg-red-50 border-red-200 text-red-700',
      };
  }
}

export function ScoreGauge({
  score,
  decision,
  overrideApplied,
  size = 190,
}: {
  score: number;
  decision: PolicyDecision;
  overrideApplied?: boolean;
  size?: number;
}) {
  const meta = decisionMeta(decision);
  const r = 74;
  const cx = 100;
  const cy = 96;
  const startAngle = Math.PI;
  const totalCircum = Math.PI * r;
  const clamped = Math.max(0, Math.min(100, score));
  const filled = (clamped / 100) * totalCircum;

  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 0.62} viewBox="0 0 200 124" className="overflow-visible">
        <path
          d={arcPath}
          fill="none"
          stroke="currentColor"
          className="text-slate-700/40 dark:text-slate-700/60"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d={arcPath}
          fill="none"
          stroke={meta.color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${totalCircum}`}
          style={{ transition: 'stroke-dasharray 0.55s ease, stroke 0.3s ease' }}
        />
        <text
          x={cx}
          y={cy - 14}
          textAnchor="middle"
          fontSize="36"
          fontWeight="800"
          fill={meta.color}
          className="font-mono tabular-nums"
        >
          {clamped}
        </text>
        <text
          x={cx}
          y={cy + 8}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="currentColor"
          className="text-slate-400"
        >
          / 100 TRUST SCORE
        </text>
        <text x={cx - r} y={cy + 20} textAnchor="middle" fontSize="9" fill="#64748B">
          0
        </text>
        <text x={cx + r} y={cy + 20} textAnchor="middle" fontSize="9" fill="#64748B">
          100
        </text>
      </svg>
      {overrideApplied && (
        <span className="mt-1 text-[10px] font-semibold text-red-400 bg-red-500/10 border border-red-500/30 rounded-full px-2.5 py-0.5">
          Critical Override Applied
        </span>
      )}
    </div>
  );
}
