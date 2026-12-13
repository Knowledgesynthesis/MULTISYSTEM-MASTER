import { useId, useMemo, useRef } from 'react';
import { sampleStrip, type Lead, type Strip } from './ecgModel';
import { svgPoint } from './svg';

const MM_PER_MS = 25 / 1000; // 25 mm/s
const MM_PER_MV = 10;
const BAND = 30;
const BASE = 17;
const STEP = 4;
const OFF = 10; // room for the calibration pulse

/** ECG grid paper (1 mm small boxes, 5 mm large boxes) with traces, a 1 mV calibration pulse and optional calipers. */
export function EcgStrip({ strip, leads, durMs, calA, calB, onTap, label }: {
  strip: Strip; leads: Lead[]; durMs: number; calA?: number | null; calB?: number | null; onTap?: (ms: number) => void; label: string;
}) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const W = OFF + durMs * MM_PER_MS;
  const H = BAND * leads.length;
  const paths = useMemo(() => leads.map((lead, li) => {
    const ys = sampleStrip(strip, lead, durMs, STEP);
    const top = li * BAND;
    let d = '';
    ys.forEach((mv, i) => {
      const x = i * STEP * MM_PER_MS;
      const y = Math.max(top + 1, Math.min(top + BAND - 1, top + BASE - mv * MM_PER_MV));
      d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
    });
    return d;
  }), [strip, leads, durMs]);

  const xA = calA != null ? calA * MM_PER_MS : null;
  const xB = calB != null ? calB * MM_PER_MS : null;
  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-rose-300/40 bg-rose-50/40 dark:border-rose-400/20 dark:bg-rose-950/20" tabIndex={0} aria-label="ECG strip, scroll sideways on small screens">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[600px] touch-manipulation sm:min-w-0"
        role="img"
        aria-label={label}
        onPointerDown={(e) => {
          if (!onTap) return;
          const p = svgPoint(e, svgRef.current);
          if (p) onTap(Math.round(Math.max(0, Math.min(durMs, (p.x - OFF) / MM_PER_MS))));
        }}
      >
        <defs>
          <pattern id={`s${uid}`} width={1} height={1} patternUnits="userSpaceOnUse">
            <path d="M1 0V1H0" fill="none" stroke="hsl(350 80% 60% / .28)" strokeWidth={0.06} />
          </pattern>
          <pattern id={`l${uid}`} width={5} height={5} patternUnits="userSpaceOnUse">
            <rect width={5} height={5} fill={`url(#s${uid})`} />
            <path d="M5 0V5H0" fill="none" stroke="hsl(350 80% 55% / .5)" strokeWidth={0.16} />
          </pattern>
        </defs>
        <rect width={W} height={H} fill={`url(#l${uid})`} />
        {leads.map((lead, li) => (
          <g key={lead}>
            <path d={`M1 ${li * BAND + BASE}h1v-10h5v10h1`} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={0.3} />
            <text x={1} y={li * BAND + 4.5} fontSize={4.5} fontWeight={700} fill="currentColor" className="text-foreground">{lead}</text>
          </g>
        ))}
        {paths.map((d, i) => (
          <path key={i} d={d} transform={`translate(${OFF} 0)`} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={0.32} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {[xA, xB].map((x, i) => x != null && (
          <g key={i}>
            <line x1={x + OFF} x2={x + OFF} y1={0} y2={H} stroke="hsl(210 90% 55%)" strokeWidth={0.35} strokeDasharray="1.2 0.8" />
            <text x={x + OFF + 0.8} y={H - 1.5} fontSize={4} fill="hsl(210 90% 55%)" fontWeight={700}>{i ? 'B' : 'A'}</text>
          </g>
        ))}
        {xA != null && xB != null && (
          <g>
            <line x1={Math.min(xA, xB) + OFF} x2={Math.max(xA, xB) + OFF} y1={H - 4} y2={H - 4} stroke="hsl(210 90% 55%)" strokeWidth={0.4} />
          </g>
        )}
      </svg>
    </div>
  );
}
