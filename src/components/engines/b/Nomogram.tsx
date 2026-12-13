import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Frame, Stat } from '@/components/tools/Frame';
import { Segmented, Slider, Toggle, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { assessApap, nomogramLine, ugToUmol, umolToUg, type ApapResult } from '@/lib/clinical/engines2';
import { clamp } from '@/lib/utils';
import { fmt, pathFrom, svgPoint } from './svg';

type Unit = 'ug' | 'umol';
const W = 360, H = 290, L = 46, R = 346, T = 14, B = 246;
const H_MAX = 26;
const Y_MIN = Math.log10(2), Y_MAX = Math.log10(1000);
const xOf = (h: number) => L + (clamp(h, 0, H_MAX) / H_MAX) * (R - L);
const yOf = (ug: number) => B - ((Math.log10(clamp(ug, 2, 1000)) - Y_MIN) / (Y_MAX - Y_MIN)) * (B - T);
const hOf = (x: number) => clamp(((x - L) / (R - L)) * H_MAX, 0, H_MAX);
const ugOf = (y: number) => 10 ** (Y_MIN + ((B - clamp(y, T, B)) / (B - T)) * (Y_MAX - Y_MIN));
const linePts = (c4: number) => {
  const pts: [number, number][] = [];
  for (let h = 4; h <= 24.001; h += 0.5) pts.push([xOf(h), yOf(nomogramLine(h, c4))]);
  return pts;
};

const PRESETS = [
  { l: '8 h · 90', h: 8, ug: 90, f: {} },
  { l: '10 h · 40', h: 10, ug: 40, f: {} },
  { l: '6 h · 400', h: 6, ug: 400, f: {} },
  { l: 'ER 6 h · 60', h: 6, ug: 60, f: { er: true } },
  { l: '3 h · 120', h: 3, ug: 120, f: {} },
] as const;

export function Nomogram() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hours, setHours] = useState(8);
  const [ug, setUg] = useState(90);
  const [unit, setUnit] = useState<Unit>('ug');
  const [history, setHistory] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [repeated, setRepeated] = useState(false);
  const [er, setEr] = useState(false);
  const [coing, setCoing] = useState(false);
  const [effects, setEffects] = useState(true);
  const [gap, setGap] = useState(5);
  const [ug2, setUg2] = useState(40);
  const [drag, setDrag] = useState(false);

  const res = assessApap({ hours, level: ug, timeUnknown: unknown, repeated, extendedRelease: er, anticholOpioid: coing, anticholEffects: effects });
  const h2 = hours + gap;
  const res2 = res.action === 'repeat' ? assessApap({ hours: h2, level: ug2 }) : null;
  const disp = (v: number) => (unit === 'ug' ? fmt(v, v < 10 ? 1 : 0) : fmt(ugToUmol(v), 0));
  const uLabel = unit === 'ug' ? 'µg/mL' : 'µmol/L';

  const lines = useMemo(() => ({ l150: pathFrom(linePts(150)), l300: pathFrom(linePts(300)), l200: pathFrom(linePts(200)) }), []);
  const bands = useMemo(() => {
    const up = linePts(300), mid = linePts(150);
    const top = `${xOf(24)},${T} ${xOf(4)},${T}`;
    const bot = `${xOf(24)},${B} ${xOf(4)},${B}`;
    const s = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(' ');
    return {
      red: `${s(up)} ${top}`,
      amber: `${s(mid)} ${s([...up].reverse())}`,
      green: `${s(mid)} ${bot}`,
    };
  }, []);

  const yTicks = unit === 'ug' ? [2, 5, 10, 20, 50, 100, 200, 500, 1000] : [20, 50, 100, 200, 500, 1000, 2000, 5000].map((u) => umolToUg(u));
  const setFromPointer = (e: RPointerEvent<SVGSVGElement>) => {
    const p = svgPoint(e, svgRef.current);
    if (!p) return;
    setHours(Math.round(hOf(p.x) * 2) / 2);
    const v = ugOf(p.y);
    setUg(v >= 100 ? Math.round(v / 5) * 5 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  };
  const preset = (p: (typeof PRESETS)[number]) => {
    setHours(p.h); setUg(p.ug); setUnknown(false); setRepeated(false); setCoing(false);
    setEr('er' in p.f); setUg2(40); setGap(5);
  };

  return (
    <Frame id="nomogram" title="Rumack-Matthew nomogram" sub="Single acute acetaminophen ingestion: plot the level against hours since the ingestion began. Tap or drag on the chart." src={['eb-dart2023', 'eb-acetadote', 'eb-rumack1975']}>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Preset patients">
        {PRESETS.map((p) => (
          <Button key={p.l} variant="soft" className="px-2.5 py-1 text-xs" onClick={() => preset(p)}>{p.l}</Button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full touch-none select-none"
            role="img"
            aria-label={`Nomogram with the level ${disp(ug)} ${uLabel} at ${hours} hours plotted ${res.aboveTreatment ? 'on or above' : 'below'} the treatment line`}
            onPointerDown={(e) => { svgRef.current?.setPointerCapture(e.pointerId); setDrag(true); setFromPointer(e); }}
            onPointerMove={(e) => { if (drag) setFromPointer(e); }}
            onPointerUp={() => setDrag(false)}
            onPointerCancel={() => setDrag(false)}
          >
            <rect x={L} y={T} width={xOf(4) - L} height={B - T} fill="currentColor" className="text-muted-foreground" opacity={0.1} />
            <rect x={xOf(24)} y={T} width={R - xOf(24)} height={B - T} fill="currentColor" className="text-muted-foreground" opacity={0.1} />
            <polygon points={bands.red} fill="hsl(350 80% 55% / .16)" />
            <polygon points={bands.amber} fill="hsl(35 90% 55% / .16)" />
            <polygon points={bands.green} fill="hsl(150 60% 45% / .13)" />
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={L} x2={R} y1={yOf(v)} y2={yOf(v)} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.25} strokeWidth={0.5} />
                <text x={L - 4} y={yOf(v) + 3} fontSize={10.5} textAnchor="end" fill="currentColor" className="text-muted-foreground">{unit === 'ug' ? v : Math.round(ugToUmol(v))}</text>
              </g>
            ))}
            {[0, 4, 8, 12, 16, 20, 24].map((h) => (
              <g key={h}>
                <line x1={xOf(h)} x2={xOf(h)} y1={T} y2={B} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.25} strokeWidth={0.5} />
                <text x={xOf(h)} y={B + 12} fontSize={10.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{h}</text>
              </g>
            ))}
            <text x={(L + R) / 2} y={B + 26} fontSize={11.5} textAnchor="middle" fill="currentColor">Hours since ingestion began</text>
            <text x={11} y={(T + B) / 2} fontSize={11.5} textAnchor="middle" fill="currentColor" transform={`rotate(-90 11 ${(T + B) / 2})`}>Acetaminophen ({uLabel}, log)</text>
            <text x={(L + xOf(4)) / 2} y={T + 12} fontSize={9.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">too early</text>
            <text x={(xOf(24) + R) / 2} y={T + 12} fontSize={9.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">&gt;24 h</text>
            {history && <path d={lines.l200} fill="none" stroke="currentColor" className="text-muted-foreground" strokeWidth={1.4} strokeDasharray="2 3" />}
            <path d={lines.l300} fill="none" stroke="hsl(350 75% 55%)" strokeWidth={1.8} strokeDasharray="6 3" />
            <path d={lines.l150} fill="none" stroke="hsl(var(--primary))" strokeWidth={2.4} />
            <text x={xOf(4) + 3} y={yOf(300) - 4} fontSize={10.5} fill="hsl(350 75% 55%)">300 high-risk (2023)</text>
            <text x={xOf(4) + 3} y={yOf(150) + 12} fontSize={10.5} fill="hsl(var(--primary))" fontWeight={600}>150 treatment line</text>
            {history && <text x={xOf(13)} y={yOf(nomogramLine(13, 200)) - 5} fontSize={9.5} fill="currentColor" className="text-muted-foreground">200 original (1975)</text>}
            <text x={xOf(24) - 2} y={yOf(nomogramLine(24)) + 11} fontSize={9.5} textAnchor="end" fill="hsl(var(--primary))">4.7 at 24 h</text>
            {res2 && (
              <g>
                <line x1={xOf(hours)} y1={yOf(ug)} x2={xOf(h2)} y2={yOf(ug2)} stroke="currentColor" strokeDasharray="3 2" strokeWidth={1} />
                <circle cx={xOf(h2)} cy={yOf(ug2)} r={5} fill={res2.aboveTreatment ? 'hsl(350 75% 55%)' : 'hsl(150 60% 40%)'} stroke="hsl(var(--background))" strokeWidth={1.5} />
              </g>
            )}
            <circle cx={xOf(hours)} cy={yOf(ug)} r={drag ? 9 : 7} fill={res.aboveTreatment ? 'hsl(350 75% 55%)' : 'hsl(150 60% 40%)'} stroke="hsl(var(--background))" strokeWidth={2} style={{ transition: drag ? 'none' : 'cx .25s, cy .25s' }} />
          </svg>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Lines halve every 4 h. Shaded: too early (&lt;4 h) and outside the window (&gt;24 h).</span>
            <button type="button" className="underline" onClick={() => setHistory((v) => !v)} aria-pressed={history}>{history ? 'Hide' : 'Show'} 1975 line</button>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <Segmented<Unit> label="Units" value={unit} onChange={setUnit} options={[{ v: 'ug', l: 'µg/mL (mg/L)' }, { v: 'umol', l: 'µmol/L' }]} />
          <Slider label="Hours since ingestion began" value={hours} min={0} max={H_MAX} step={0.5} unit=" h" onChange={setHours} />
          <label className="block text-sm">
            <span className="font-medium">Level ({uLabel})</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 tabular-nums"
              value={unit === 'ug' ? Number(ug.toFixed(1)) : Math.round(ugToUmol(ug))}
              onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0) setUg(unit === 'ug' ? v : umolToUg(v)); }}
              aria-describedby="apap-conv"
            />
            <span id="apap-conv" className="text-xs text-muted-foreground">µmol/L = µg/mL × 6.614 (equals {unit === 'ug' ? `${fmt(ugToUmol(ug))} µmol/L` : `${fmt(ug, 1)} µg/mL`})</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Stat label={`Line at ${hours} h`} value={`${disp(res.line150)}`} />
            <Stat label="Level ÷ line" value={`${fmt(res.ratio, 2)}×`} tone={res.aboveTreatment ? 'hsl(350 75% 55%)' : undefined} />
          </div>
          <div className="space-y-1.5">
            <Toggle label="Time of ingestion unknown or unreliable" on={unknown} onChange={setUnknown} />
            <Toggle label="Repeated supratherapeutic ingestion" hint="Multiple ingestions over more than 24 h" on={repeated} onChange={setRepeated} />
            <Toggle label="Extended-release product" on={er} onChange={setEr} />
            <Toggle label="Anticholinergic or opioid co-ingestion" on={coing} onChange={setCoing} />
            {coing && <Toggle label="Anticholinergic or opioid effects on exam" on={effects} onChange={setEffects} />}
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <ApapVerdict r={res} hours={hours} disp={disp} uLabel={uLabel} er={er} />
        {res2 && (
          <div className="rounded-xl border p-3">
            <div className="mb-2 text-sm font-semibold">Second level</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Slider label="Drawn after the first" value={gap} min={4} max={6} step={0.5} unit=" h" onChange={setGap} hint={`Second sample at ${h2} h`} />
              <Slider label={`Second level (${uLabel})`} value={unit === 'ug' ? Math.round(ug2) : Math.round(ugToUmol(ug2))} min={0} max={unit === 'ug' ? 200 : 1300} step={1} onChange={(v) => setUg2(unit === 'ug' ? v : umolToUg(v))} />
            </div>
            <div className="mt-2" aria-live="polite">
              {res2.aboveTreatment ? (
                <Verdict tone="stop" title={`Second level ${disp(ug2)} is above the line (${disp(res2.line150)} at ${h2} h): start acetylcysteine`} />
              ) : (
                <Verdict tone="ok" title={`Second level ${disp(ug2)} is below the line (${disp(res2.line150)} at ${h2} h)`}>The repeat level stays under the treatment line, so the nomogram does not call for acetylcysteine.</Verdict>
              )}
            </div>
          </div>
        )}
        <details className="rounded-xl border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Treatment and stopping rules</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Acetylcysteine: at least 300 mg/kg IV or orally over the first 20-24 h; a 150 mg/kg loading dose runs over at least 1 h. <Cite ids={['eb-dart2023']} /></li>
            <li>Label 3-bag IV regimen: 150 mg/kg over 1 h, then 50 mg/kg over 4 h, then 100 mg/kg over 16 h; reduce diluent volume by weight in children to avoid hyponatremia and seizures. <Cite ids={['eb-acetadote']} /></li>
            <li>Duration follows stopping criteria, not a fixed time: acetaminophen &lt;10 µg/mL, INR &lt;2.0, AST/ALT normal or down 25-50% from peak, and the patient clinically well. <Cite ids={['eb-umem-stop']} /></li>
            <li>High-risk ingestion: ≥30 g, or a level above the 300 line. An increased acetylcysteine dose may be warranted with a poison center or toxicologist; no specific dose is recommended. <Cite ids={['eb-dart2023']} /></li>
            <li>Children under 6 years: refer to a poison center when more than 150 mg/kg was taken over 24 h. <Cite ids={['eb-dart2023']} /></li>
          </ul>
        </details>
      </div>
    </Frame>
  );
}

function ApapVerdict({ r, hours, disp, uLabel, er }: { r: ApapResult; hours: number; disp: (v: number) => string; uLabel: string; er: boolean }) {
  const lv = `${disp(r.ratio * r.line150)} ${uLabel}`;
  switch (r.action) {
    case 'gate-repeated':
      return <Verdict tone="warn" title="Nomogram does not apply: repeated supratherapeutic ingestion">The revised nomogram is not used for ingestions that span more than 24 h. Give acetylcysteine if the level is above 20 µg/mL ({ugToUmol(20).toFixed(0)} µmol/L) or AST/ALT is abnormal, and continue until stopping criteria are met. <Cite ids={['eb-dart2023']} /></Verdict>;
    case 'gate-unknown':
      return <Verdict tone="warn" title="Nomogram does not apply: time of ingestion unknown">With an unreliable or unknown time the level cannot be placed on the chart. If there is any doubt about the history, give acetylcysteine and involve a poison center. <Cite ids={['eb-dart2023']} /></Verdict>;
    case 'gate-early':
      return <Verdict tone="info" title={`Too early: ${hours} h`}>A level drawn before 4 h cannot risk-stratify on the nomogram{er ? ' (with extended-release products, early levels mislead even longer)' : ''}. Repeat at 4 h. A nondetectable level at 2-4 h typically excludes a significant ingestion; confirm with a poison center. <Cite ids={['eb-dart2023', 'eb-acetadote']} /></Verdict>;
    case 'gate-late':
      return <Verdict tone="warn" title="Beyond 24 h: nomogram does not apply">Acute ingestion covers presentation 4-24 h after the overdose began. Later presenters need acetaminophen, AST/ALT and INR; start acetylcysteine while awaiting results if symptomatic, and call a poison center. <Cite ids={['eb-dart2023']} /></Verdict>;
    case 'treat-high':
      return <Verdict tone="stop" title={`Above the 300 high-risk line at ${hours} h: treat, high-risk ingestion`}>{lv} exceeds {disp(r.line300)} on the high-risk line. Start acetylcysteine now; an increased dose may be warranted in consultation with a poison center or toxicologist. <Cite ids={['eb-dart2023']} /></Verdict>;
    case 'treat':
      return <Verdict tone="stop" title={`On or above the treatment line at ${hours} h: give acetylcysteine`}>{lv} is at or above {disp(r.line150)} on the 150 line. Continue until stopping criteria are met. <Cite ids={['eb-dart2023']} /></Verdict>;
    case 'repeat':
      return <Verdict tone="warn" title="Below the line, but draw a second level">{er ? 'Extended-release product: a 4-12 h level below the treatment line but above 10 µg/mL is measured again 4-6 h after the first.' : 'Anticholinergic or opioid co-ingestion with those effects: a level above 10 µg/mL but below the line is measured again 4-6 h after the first.'} Treat if the second level crosses the line. <Cite ids={['eb-dart2023']} /></Verdict>;
    default:
      return <Verdict tone="ok" title={`Below the treatment line at ${hours} h: acetylcysteine not indicated`}>{lv} is under {disp(r.line150)}. This holds only for a single acute ingestion with a reliable time; levels of 10 µg/mL or less after anticholinergic or opioid co-ingestion need no repeat. <Cite ids={['eb-dart2023']} /></Verdict>;
  }
}
