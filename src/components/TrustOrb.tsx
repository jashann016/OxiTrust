import React, { useEffect, useRef } from 'react';
import type { PolicyDecision } from '../engine/types';

/**
 * TrustOrb — the living verdict seal (design direction J).
 *
 * A rotating 3D wireframe sphere drawn with plain canvas projection
 * (no WebGL, no library): latitude/longitude lines depth-faded, agent
 * nodes orbiting on tilted rings, and a shield glyph at the core.
 * The seal's color and glyph come from the policy decision:
 *   block → stamp red + ✕ · require_consent → amber + !
 *   allow_with_restrictions → slate blue + ✓ · allow → verified green + ✓
 *
 * Respects prefers-reduced-motion (single static frame), pauses when the
 * tab is hidden or the seal is off-screen, and cancels rAF on unmount.
 */

const DECISION_STYLE: Record<PolicyDecision, { rgb: string; glyph: 'cross' | 'bang' | 'check' }> = {
  block: { rgb: '199,62,44', glyph: 'cross' },
  require_consent: { rgb: '185,122,30', glyph: 'bang' },
  allow_with_restrictions: { rgb: '53,88,108', glyph: 'check' },
  allow: { rgb: '76,122,91', glyph: 'check' },
};

const INK = '#17202B';
const INK_FAINT = 'rgba(23,32,43,0.35)';
const MUTED = '#6B6252';
const PAPER = 'rgba(255,253,247,0.92)';

// Unit-sphere wireframe, built once.
function buildWireframe(): Array<Array<[number, number, number]>> {
  const lines: Array<Array<[number, number, number]>> = [];
  for (let i = 0; i <= 10; i++) {
    const phi = -Math.PI / 2 + (Math.PI * i) / 10;
    const ring: Array<[number, number, number]> = [];
    for (let j = 0; j <= 44; j++) {
      const th = (2 * Math.PI * j) / 44;
      ring.push([Math.cos(phi) * Math.sin(th), Math.sin(phi), Math.cos(phi) * Math.cos(th)]);
    }
    lines.push(ring);
  }
  for (let i = 0; i < 14; i++) {
    const th = (2 * Math.PI * i) / 14;
    const ring: Array<[number, number, number]> = [];
    for (let j = 0; j <= 44; j++) {
      const phi = -Math.PI / 2 + (Math.PI * j) / 44;
      ring.push([Math.cos(phi) * Math.sin(th), Math.sin(phi), Math.cos(phi) * Math.cos(th)]);
    }
    lines.push(ring);
  }
  return lines;
}

const WIREFRAME = buildWireframe();

function rotate(p: [number, number, number], ay: number, ax: number): [number, number, number] {
  const [x, y, z] = p;
  const x1 = x * Math.cos(ay) + z * Math.sin(ay);
  const z1 = -x * Math.sin(ay) + z * Math.cos(ay);
  const y2 = y * Math.cos(ax) - z1 * Math.sin(ax);
  const z2 = y * Math.sin(ax) + z1 * Math.cos(ax);
  return [x1, y2, z2];
}

export function TrustOrb({
  decision,
  size = 168,
  labels = [],
  caption = 'Live 3D seal · rotates while held',
}: {
  decision: PolicyDecision | null;
  size?: number;
  /** Up to 3 orbiting agent names; falls back to generic node labels. */
  labels?: string[];
  caption?: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Keep the latest decision/labels in refs so the animation loop never
  // restarts (rotation stays continuous when a new verdict lands).
  const decisionRef = useRef(decision);
  decisionRef.current = decision;
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  // Hover makes the seal spin up; it eases back down when the cursor leaves.
  const speedTargetRef = useRef(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const S = size * dpr;
    const C = S / 2;
    const R = S * 0.351; // sphere radius (demo: 118 of 336)
    const unit = S / 336; // demo was authored at 336px

    // Accumulated angles so hover speed changes never make the seal jump.
    let angleY = 0;
    let angleOrbit = 0;
    let speed = 1;
    let lastT = 0;

    const draw = (t: number) => {
      const dt = lastT ? Math.min(50, t - lastT) : 16;
      lastT = t;
      const idle = !decisionRef.current;
      // Idle seal turns slowly; hover spins any seal up ~2.4x.
      const target = speedTargetRef.current * (idle ? 0.45 : 1);
      speed += (target - speed) * 0.06;
      angleY += dt * 0.00055 * speed;
      angleOrbit += dt * 0.0009 * speed;

      const style = decisionRef.current ? DECISION_STYLE[decisionRef.current] : null;
      const rgb = style?.rgb ?? '163,151,126';
      const glyph = style?.glyph ?? 'none';
      // Only real agent names orbit the seal — never invented labels.
      const names = labelsRef.current;
      const nodes = [0, 1, 2].map((i) => ({
        a: i * 2.1,
        tilt: 0.5 + i * 0.28,
        label: names.length > 0 ? (names[i % names.length] || '').slice(0, 11) : '',
      }));

      ctx.clearRect(0, 0, S, S);
      const ay = angleY;
      const ax = 0.42 + Math.sin(t * 0.0004) * 0.12;

      // Outer seal rings.
      ctx.strokeStyle = `rgba(${rgb},0.85)`;
      ctx.lineWidth = 3 * unit;
      if (idle) ctx.setLineDash([6 * unit, 6 * unit]);
      ctx.beginPath();
      ctx.arc(C, C, R + 34 * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(23,32,43,0.55)';
      ctx.lineWidth = 1.4 * unit;
      ctx.setLineDash([3 * unit, 7 * unit]);
      ctx.beginPath();
      ctx.arc(C, C, R + 24 * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orbiting agent nodes on tilted rings, tethered to the core.
      nodes.forEach((n) => {
        const a = n.a + angleOrbit;
        const px = Math.cos(a) * (R + 34 * unit);
        const py = Math.sin(a) * (R + 34 * unit) * 0.34;
        const ca = Math.cos(n.tilt);
        const sa = Math.sin(n.tilt);
        const X = C + px * ca - py * sa;
        const Y = C + px * sa + py * ca;
        const front = Math.sin(a) > -0.2;
        ctx.strokeStyle = `rgba(${rgb},0.5)`;
        ctx.lineWidth = 1.4 * unit;
        ctx.beginPath();
        ctx.moveTo(X, Y);
        ctx.lineTo(C, C);
        ctx.stroke();
        ctx.fillStyle = front ? INK : INK_FAINT;
        ctx.beginPath();
        ctx.arc(X, Y, (front ? 6 : 4) * unit, 0, Math.PI * 2);
        ctx.fill();
        if (front && n.label) {
          ctx.fillStyle = MUTED;
          ctx.font = `600 ${15 * unit}px "Helvetica Neue", Arial, sans-serif`;
          ctx.textAlign = 'center';
          const labelX = Math.max(52 * unit, Math.min(S - 52 * unit, X));
          ctx.fillText(n.label, labelX, Y - 13 * unit);
        }
      });

      // Wireframe sphere, depth-faded.
      for (const line of WIREFRAME) {
        for (let j = 0; j < line.length - 1; j++) {
          const a = rotate(line[j], ay, ax);
          const b = rotate(line[j + 1], ay, ax);
          const d = (a[2] + b[2]) / 2;
          const alpha = 0.14 + 0.62 * ((d + 1) / 2);
          ctx.strokeStyle = `rgba(${rgb},${alpha})`;
          ctx.lineWidth = (d > 0 ? 2.1 : 1.2) * unit;
          ctx.beginPath();
          ctx.moveTo(C + a[0] * R, C + a[1] * R);
          ctx.lineTo(C + b[0] * R, C + b[1] * R);
          ctx.stroke();
        }
      }

      // Shield at the core, glyph by decision.
      const u = unit;
      ctx.fillStyle = PAPER;
      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.lineWidth = 3.4 * u;
      ctx.beginPath();
      ctx.moveTo(C, C - 40 * u);
      ctx.lineTo(C + 30 * u, C - 28 * u);
      ctx.lineTo(C + 30 * u, C + 6 * u);
      ctx.quadraticCurveTo(C + 30 * u, C + 34 * u, C, C + 46 * u);
      ctx.quadraticCurveTo(C - 30 * u, C + 34 * u, C - 30 * u, C + 6 * u);
      ctx.lineTo(C - 30 * u, C - 28 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (glyph === 'cross') {
        ctx.lineWidth = 6 * u;
        ctx.beginPath();
        ctx.moveTo(C - 13 * u, C - 12 * u);
        ctx.lineTo(C + 13 * u, C + 14 * u);
        ctx.moveTo(C + 13 * u, C - 12 * u);
        ctx.lineTo(C - 13 * u, C + 14 * u);
        ctx.stroke();
      } else if (glyph === 'check') {
        ctx.lineWidth = 6 * u;
        ctx.beginPath();
        ctx.moveTo(C - 15 * u, C + 1 * u);
        ctx.lineTo(C - 5 * u, C + 12 * u);
        ctx.lineTo(C + 16 * u, C - 14 * u);
        ctx.stroke();
      } else if (glyph === 'bang') {
        ctx.lineWidth = 6 * u;
        ctx.beginPath();
        ctx.moveTo(C, C - 16 * u);
        ctx.lineTo(C, C + 6 * u);
        ctx.stroke();
        ctx.fillStyle = `rgb(${rgb})`;
        ctx.beginPath();
        ctx.arc(C, C + 16 * u, 3.6 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      // glyph 'none' (idle): the shield stays blank until a verdict exists.
    };

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      draw(900); // one composed static frame
      // Still reflect decision changes while mounted.
      const id = window.setInterval(() => draw(900), 600);
      return () => window.clearInterval(id);
    }

    let raf = 0;
    let running = true;
    let visible = true;
    let onScreen = true;

    const loop = (t: number) => {
      if (!running) return;
      if (visible && onScreen) draw(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onVisibility = () => {
      visible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          onScreen = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.05 }
      );
      observer.observe(canvas);
    }

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, [size]);

  return (
    <div
      className="orb-wrap relative shrink-0"
      style={{ width: size, height: size }}
      onMouseEnter={() => {
        speedTargetRef.current = 2.4;
      }}
      onMouseLeave={() => {
        speedTargetRef.current = 1;
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size, display: 'block' }}
        role="img"
        aria-label={
          decision
            ? `Trust verdict seal: ${decision.replace(/_/g, ' ')}`
            : 'Trust verdict seal: awaiting inspection'
        }
      />
      {caption && (
        <div className="absolute left-1/2 -translate-x-1/2 -bottom-4 whitespace-nowrap text-[8px] tracking-[0.18em] uppercase text-ink-100">
          {caption}
        </div>
      )}
    </div>
  );
}
