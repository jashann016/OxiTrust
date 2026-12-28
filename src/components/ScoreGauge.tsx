import React from 'react';
import type { PolicyDecision } from '../engine/types';

/**
 * Decision presentation in design direction J (paper certificate):
 * stamp red = Block, caution amber = Consent, slate blue = Restricted,
 * verified green = Allow. `bg`/`lightBg` kept as the same paper classes
 * so existing callers keep working — there is only one (light) theme now.
 */
export function decisionMeta(decision: PolicyDecision) {
  switch (decision) {
    case 'allow':
      return {
        label: 'Allow',
        color: '#4C7A5B',
        bg: 'bg-verified-soft border-verified/50 text-verified-dark',
        lightBg: 'bg-verified-soft border-verified/50 text-verified-dark',
      };
    case 'allow_with_restrictions':
      return {
        label: 'Allow (Restricted)',
        color: '#35586C',
        bg: 'bg-slateblue/10 border-slateblue/50 text-slateblue',
        lightBg: 'bg-slateblue/10 border-slateblue/50 text-slateblue',
      };
    case 'require_consent':
      return {
        label: 'Require Consent',
        color: '#B97A1E',
        bg: 'bg-caution-soft border-caution/50 text-caution',
        lightBg: 'bg-caution-soft border-caution/50 text-caution',
      };
    case 'block':
      return {
        label: 'Block',
        color: '#C73E2C',
        bg: 'bg-stamp-soft border-stamp/50 text-stamp-dark',
        lightBg: 'bg-stamp-soft border-stamp/50 text-stamp-dark',
      };
  }
}

/** Short stamp word for the rubber stamp, e.g. BLOCK / CONSENT / ALLOW. */
export function decisionStampWord(decision: PolicyDecision): string {
  switch (decision) {
    case 'allow':
      return 'Allow';
    case 'allow_with_restrictions':
      return 'Restricted';
    case 'require_consent':
      return 'Consent';
    case 'block':
      return 'Block';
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
          stroke="#E4DBC6"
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
          style={{ transition: 'stroke-dasharray 0.9s cubic-bezier(0.2,0.8,0.2,1), stroke 0.3s ease' }}
        />
        <text
          x={cx}
          y={cy - 12}
          textAnchor="middle"
          fontSize="40"
          fill="#17202B"
          className="font-serif tabular-nums"
        >
          {clamped}
        </text>
        <text
          x={cx}
          y={cy + 10}
          textAnchor="middle"
          fontSize="10"
          fontWeight="600"
          letterSpacing="2"
          fill="#6B6252"
        >
          / 100 TRUST SCORE
        </text>
        <text x={cx - r} y={cy + 22} textAnchor="middle" fontSize="9" fill="#A3977E">
          0
        </text>
        <text x={cx + r} y={cy + 22} textAnchor="middle" fontSize="9" fill="#A3977E">
          100
        </text>
      </svg>
      {overrideApplied && (
        <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-stamp-dark bg-stamp-soft border border-stamp/40 px-2.5 py-0.5">
          Critical Override Applied
        </span>
      )}
    </div>
  );
}
