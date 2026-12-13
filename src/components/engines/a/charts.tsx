import { useId } from 'react';
export { C } from './colors';

export interface ChartSeries { label: string; color: string; pts: [number, number][]; dash?: string }
export interface ChartBand { y0: number; y1: number; color: string; label?: string }
export interface ChartLine { y: number; label: string; color?: string }

/** Small responsive line chart (viewBox 320 wide; scales to its container, readable in dark mode). */
export function MiniChart({
  title, unit, xMax, xTicks, xFmt, yMin, yMax, series, bands = [], lines = [], height = 120, now,
}: {
  title: string; unit: string; xMax: number; xTicks: number[]; xFmt: (x: number) => string; yMin: number; yMax: number;
  series: ChartSeries[]; bands?: ChartBand[]; lines?: ChartLine[]; height?: number; now?: number;
}) {
  const id = useId();
  const W = 320, L = 34, R = 8, T = 16, B = 18;
  const H = height;
  const x = (v: number) => L + (Math.min(v, xMax) / Math.max(1, xMax)) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin)) * (H - T - B);
  const yTicks = [yMin, (yMin + yMax) / 2, yMax];
  const last = series.map((s) => s.pts[s.pts.length - 1]).filter(Boolean);
  const desc = series.map((s) => { const p = s.pts[s.pts.length - 1]; return p ? `${s.label} ${Math.round(p[1] * 10) / 10} ${unit}` : ''; }).join(', ');
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full text-foreground" role="img" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{`${title}: latest ${desc}`}</title>
        <text x={L} y={11} fontSize={10.5} fontWeight={600} fill="currentColor">{title}</text>
        <text x={W - R} y={11} fontSize={9} textAnchor="end" fill="currentColor" opacity={0.6}>{unit}</text>
        {bands.map((b, i) => (
          <g key={i}>
            <rect x={L} width={W - L - R} y={y(Math.min(b.y1, yMax))} height={Math.max(0, y(Math.max(b.y0, yMin)) - y(Math.min(b.y1, yMax)))} fill={b.color} opacity={0.14} />
            {b.label && <text x={W - R - 2} y={y(Math.min(b.y1, yMax)) + 9} fontSize={8} textAnchor="end" fill={b.color}>{b.label}</text>}
          </g>
        ))}
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="hsl(var(--border))" strokeWidth={0.6} />
            <text x={L - 4} y={y(t) + 3} fontSize={8.5} textAnchor="end" fill="currentColor" opacity={0.65}>{Math.round(t * 10) / 10}</text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 5} fontSize={8.5} textAnchor="middle" fill="currentColor" opacity={0.65}>{xFmt(t)}</text>
        ))}
        {lines.map((l) => (
          <g key={l.label}>
            <line x1={L} x2={W - R} y1={y(l.y)} y2={y(l.y)} stroke={l.color ?? 'currentColor'} strokeDasharray="4 3" strokeWidth={1} opacity={0.8} />
            <text x={L + 3} y={y(l.y) - 3} fontSize={8} fill={l.color ?? 'currentColor'} opacity={0.9}>{l.label}</text>
          </g>
        ))}
        {now !== undefined && <line x1={x(now)} x2={x(now)} y1={T} y2={H - B} stroke="currentColor" opacity={0.25} strokeWidth={1} />}
        {series.map((s) => (
          <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash} points={s.pts.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(' ')} />
        ))}
        {last.map((p, i) => <circle key={i} cx={x(p[0])} cy={y(p[1])} r={3} fill={series[i].color} />)}
      </svg>
      {series.length > 1 && (
        <figcaption className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
          {series.map((s) => <span key={s.label}><span className="mr-1 inline-block h-2 w-3 rounded-sm align-middle" style={{ background: s.color }} />{s.label}</span>)}
        </figcaption>
      )}
    </figure>
  );
}


/** Small status pill. */
export function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'stop' | 'info' | 'muted'; children: React.ReactNode }) {
  const cls = {
    ok: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    warn: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
    stop: 'bg-rose-500/15 text-rose-800 dark:text-rose-200',
    info: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
    muted: 'bg-muted text-muted-foreground',
  }[tone];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

/** Label shown on every modeled display. */
export function ModelBadge() {
  return <Pill tone="info">Illustrative model, not patient data</Pill>;
}
