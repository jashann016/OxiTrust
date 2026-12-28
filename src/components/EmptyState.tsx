import React from 'react';
import { TabHeader } from './TabHeader';

/**
 * AwaitingTab — the designed empty state for tabs that need a scan first.
 * Nothing is preloaded in OxiTrust: until the user inspects a URL, clicks
 * Self-Inspect, or runs a preset, these pages show a blank certificate
 * with a dashed "Awaiting Inspection" stamp instead of invented data.
 */
export function AwaitingTab({
  index,
  kicker,
  title,
  lede,
  message,
  onGoOverview,
}: {
  index: string;
  kicker: string;
  title: React.ReactNode;
  lede: string;
  message: string;
  onGoOverview: () => void;
}) {
  return (
    <div className="space-y-5">
      <TabHeader index={index} kicker={kicker} title={title} lede={lede} />
      <div
        className="fly fly-alt cert lift overflow-hidden px-6 py-14 text-center"
        style={{ '--d': '130ms' } as React.CSSProperties}
      >
        <span className="stamp stamp-awaiting text-[13px]">Awaiting Inspection</span>
        <p className="font-serif text-[22px] font-semibold mt-6">This page is blank — on purpose.</p>
        <p className="text-[13px] text-ink-400 leading-relaxed mt-2 max-w-[480px] mx-auto">
          {message}
        </p>
        <button
          onClick={onGoOverview}
          className="pop mt-6 px-5 py-2.5 bg-ink-900 text-paper-200 font-bold text-xs hover:bg-stamp shadow-hard-sm"
        >
          Go to Overview &amp; run an inspection →
        </button>
      </div>
    </div>
  );
}
