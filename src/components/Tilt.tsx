import React, { useRef } from 'react';

/**
 * Tilt — the certificate leans toward the cursor (max ~2°), like paper
 * being picked up by one corner. Transform only, rAF-throttled, and it
 * holds perfectly still under prefers-reduced-motion.
 */
export function Tilt({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.transform = `perspective(1100px) rotateY(${(px * 3).toFixed(2)}deg) rotateX(${(-py * 3).toFixed(2)}deg)`;
    });
  };

  const onLeave = () => {
    const el = ref.current;
    cancelAnimationFrame(frame.current);
    if (el) el.style.transform = '';
  };

  return (
    <div
      ref={ref}
      className={className}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        transition: 'transform 0.35s cubic-bezier(0.2,0.9,0.3,1)',
        willChange: 'transform',
        ...style,
      }}
    >
      {children}
    </div>
  );
}
