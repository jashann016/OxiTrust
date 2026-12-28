import React from 'react';

/**
 * Shared tab header in design direction J: numbered red kicker,
 * serif headline, plain-language lede, actions on the right,
 * closed by the certificate's double rule.
 */
export function TabHeader({
  index,
  kicker,
  title,
  lede,
  children,
}: {
  index: string;
  kicker: string;
  title: React.ReactNode;
  lede: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="fly">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="kick">
            {index} · {kicker}
          </div>
          <h2 className="font-serif text-[34px] leading-[1.05] font-medium mt-1.5">{title}</h2>
          <p className="text-[13.5px] text-ink-500 leading-relaxed mt-1.5 max-w-2xl">{lede}</p>
        </div>
        {children && <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>}
      </div>
      <div className="border-t-2 border-ink-900 mt-4" />
      <div className="border-t border-paper-600 mt-[3px]" />
    </div>
  );
}
