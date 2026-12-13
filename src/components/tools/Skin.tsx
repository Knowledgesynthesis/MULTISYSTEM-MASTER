/* eslint-disable react-refresh/only-export-components -- the tool registry lives with its components by design */
import { useMemo, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import {
  AGE_BANDS, DETACH_LABEL, FEATURES, GLUCOSE_MGDL_PER_MMOL, REGION, REGISCAR_ITEMS, REGISCAR_LABEL, REGISCAR_MAX, REGISCAR_MIN,
  UREA_MGDL_PER_MMOL, bsaOf, detachmentClass, rankRash, regiscar, regiscarBand, scortenItems, scortenMortality,
  type AgeBand, type FeatureGroup, type ScortenInput,
} from '@/lib/clinical/skin';

/* ───────────── shared bits */
function Presets<T>({ list, onPick }: { list: { name: string; v: T }[]; onPick: (v: T) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1.5" aria-label="Presets">
      {list.map((p) => (
        <button key={p.name} type="button" onClick={() => onPick(p.v)} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5">{p.name}</button>
      ))}
    </div>
  );
}
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const pressKey = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };

/* ═════════════ BSA map: Lund-Browder, detached vs erythema */
type Paint = 0 | 1 | 2; // 0 clear, 1 erythema only, 2 detached/detachable
type Shape = { kind: 'rect'; x: number; y: number; w: number; h: number } | { kind: 'ell'; cx: number; cy: number; rx: number; ry: number };
const rect = (cx: number, y: number, w: number, h: number): Shape => ({ kind: 'rect', x: cx - w / 2, y, w, h });
const ell = (cx: number, cy: number, rx: number, ry: number): Shape => ({ kind: 'ell', cx, cy, rx, ry });

/** Figure geometry. Front view: the patient's right is on the viewer's left. Back view: the patient's right is on the viewer's right. */
function figure(side: 'f' | 'b', cx: number): { id: string; s: Shape }[] {
  const out: { id: string; s: Shape }[] = [
    { id: `head-${side}`, s: ell(cx, 24, 14, 17) },
    { id: `neck-${side}`, s: rect(cx, 41, 12, 9) },
  ];
  if (side === 'f') out.push({ id: 'trunk-f', s: rect(cx, 50, 48, 76) }, { id: 'genit-f', s: rect(cx, 126, 10, 12) });
  else out.push({ id: 'trunk-b', s: rect(cx, 50, 48, 68) }, { id: 'butt-r-b', s: rect(cx + 12, 118, 24, 20) }, { id: 'butt-l-b', s: rect(cx - 12, 118, 24, 20) });
  const legTop = side === 'f' ? 128 : 140;
  for (const lr of ['r', 'l'] as const) {
    const d = (lr === 'r') === (side === 'f') ? -1 : 1;
    out.push(
      { id: `uarm-${lr}-${side}`, s: rect(cx + d * 31, 52, 12, 44) },
      { id: `farm-${lr}-${side}`, s: rect(cx + d * 33, 98, 11, 40) },
      { id: `hand-${lr}-${side}`, s: ell(cx + d * 34, 147, 6, 8) },
      { id: `thigh-${lr}-${side}`, s: rect(cx + d * 14, legTop, 18, 188 - legTop) },
      { id: `leg-${lr}-${side}`, s: rect(cx + d * 14, 190, 15, 56) },
      { id: `foot-${lr}-${side}`, s: ell(cx + d * 15, 254, 9, 6) },
    );
  }
  return out;
}
const FIG = [...figure('f', 90), ...figure('b', 270)];
const ALL_IDS = FIG.map((r) => r.id);
const only = (ids: string[], p: Paint) => Object.fromEntries(ids.map((i) => [i, p])) as Record<string, Paint>;
const BSA_PRESETS: { name: string; v: Record<string, Paint> }[] = [
  { name: 'Clear', v: {} },
  { name: 'SJS: face + front neck detached', v: { ...only(['trunk-f', 'trunk-b'], 1), ...only(['head-f', 'neck-f'], 2) } },
  { name: 'Red everywhere, back peeling', v: { ...only(ALL_IDS, 1), ...only(['trunk-b'], 2) } },
  { name: 'TEN: trunk, arms, thighs', v: only(['trunk-f', 'trunk-b', 'uarm-r-f', 'uarm-l-f', 'uarm-r-b', 'uarm-l-b', 'farm-r-f', 'farm-l-f', 'thigh-r-f', 'thigh-l-f', 'head-f'], 2) },
];

function BsaMap() {
  const [age, setAge] = useState<AgeBand>('15+');
  const [mode, setMode] = useState<'2' | '1' | '0'>('2');
  const [paint, setPaint] = useState<Record<string, Paint>>(BSA_PRESETS[2].v);
  const det = ALL_IDS.filter((i) => paint[i] === 2);
  const ery = ALL_IDS.filter((i) => paint[i] === 1);
  const detPct = bsaOf(det, age);
  const eryPct = bsaOf(ery, age);
  const cls = detachmentClass(detPct);
  const tone: Tone = cls === 0 ? 'warn' : 'stop';
  const tap = (id: string) => {
    const m = Number(mode) as Paint;
    setPaint((p) => ({ ...p, [id]: p[id] === m ? 0 : m }));
  };
  const fill = (p: Paint | undefined) => (p === 2 ? 'hsl(350 75% 45%)' : p === 1 ? 'hsl(350 85% 70%)' : 'currentColor');
  const op = (p: Paint | undefined) => (p === 2 ? 0.9 : p === 1 ? 0.45 : 0.08);
  return (
    <Frame id="bsa-map" title="Detachment map (Lund-Browder)" sub="Tap a region to paint it. Count only skin that is detached or detachable (Nikolsky positive). Redness alone does not count." src={['sk-bad2016', 'sk-bastuji1993', 'sk-lundbrowder']}>
      <Presets list={BSA_PRESETS} onPick={setPaint} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented label="Age" value={age} options={AGE_BANDS} onChange={setAge} />
        <Segmented label="Paint with" value={mode} onChange={setMode} options={[{ v: '2', l: 'Detached / detachable' }, { v: '1', l: 'Erythema only' }, { v: '0', l: 'Clear' }]} />
      </div>
      <svg viewBox="0 0 360 285" className="mt-3 h-auto w-full max-w-xl" role="group" aria-label="Body map, front and back">
        {FIG.map(({ id, s }) => {
          const r = REGION[id];
          const p = paint[id];
          const state = p === 2 ? 'detached' : p === 1 ? 'erythema only' : 'clear';
          const common = {
            fill: fill(p), fillOpacity: op(p), stroke: 'currentColor', strokeOpacity: 0.35, strokeWidth: 1,
          };
          return (
            <g key={id} role="button" tabIndex={0} aria-pressed={p === 2} aria-label={`${r.label}, ${fmt(r.pct(age))}%, ${state}`}
              onClick={() => tap(id)} onKeyDown={pressKey(() => tap(id))} className="cursor-pointer outline-none [&:focus-visible>*]:stroke-[3]">
              <title>{`${r.label}: ${fmt(r.pct(age))}%`}</title>
              {s.kind === 'rect' ? <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={4} {...common} /> : <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />}
            </g>
          );
        })}
        <text x="90" y="280" textAnchor="middle" fontSize="12" fill="currentColor">Front</text>
        <text x="270" y="280" textAnchor="middle" fontSize="12" fill="currentColor">Back</text>
        <text x="48" y="44" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".6">R</text>
        <text x="132" y="44" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".6">L</text>
        <text x="228" y="44" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".6">L</text>
        <text x="312" y="44" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".6">R</text>
      </svg>
      <div className="mt-2 grid grid-cols-2 gap-2" aria-live="polite">
        <Stat label="Detached + detachable" value={`${fmt(detPct)}%`} tone="hsl(350 75% 45%)" />
        <Stat label="Erythema only (not counted)" value={`${fmt(eryPct)}%`} />
      </div>
      <svg viewBox="0 0 320 34" className="mt-3 h-auto w-full" role="img" aria-label={`Detachment ${fmt(detPct)} percent of body surface; thresholds at 10 and 30 percent`}>
        <rect x="0" y="6" width="320" height="14" rx="7" fill="currentColor" fillOpacity=".1" />
        <rect x="0" y="6" width={Math.min(320, (detPct / 100) * 320)} height="14" rx="7" fill={`hsl(${cls === 0 ? 40 : cls === 1 ? 20 : 350} 75% 50%)`} />
        {[10, 30].map((t) => (
          <g key={t}>
            <line x1={t * 3.2} x2={t * 3.2} y1="2" y2="24" stroke="hsl(var(--foreground))" strokeWidth="1.5" />
            <text x={t * 3.2} y="33" fontSize="9" textAnchor="middle" fill="currentColor">{t}%</text>
          </g>
        ))}
        <text x="318" y="33" fontSize="9" textAnchor="end" fill="currentColor">100%</text>
      </svg>
      <div className="mt-2">
        <Verdict tone={tone} title={DETACH_LABEL[cls]}>
          {cls === 0 && 'Under 10% detached. Mucosal erosions plus dusky macules or flat atypical targets still mean SJS, a skin emergency.'}
          {cls === 1 && '10 to 30% detached: SJS/TEN overlap. Stop every suspect drug and move to a burn or intensive care unit with dermatology input.'}
          {cls === 2 && 'Over 30% detached: TEN. Burn or intensive care, fluids, eye review, SCORTEN within 24 h of admission.'}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        BAD 2016: detachment includes "detachable epidermis (i.e. Nikolsky positive), as well as detached epidermis". Painting erythema as detachment is the common error that turns SJS into &quot;TEN&quot;.
        Children have larger heads and smaller legs; switch the age to see the head share move from 19% (under 1 y) to 9% (15 y).
      </p>
    </Frame>
  );
}

/* ═════════════ SCORTEN */
type ScState = ScortenInput;
const SC_DEFAULT: ScState = { age: 58, malignancy: false, hr: 112, bsa: 22, ureaMmol: 8, glucoseMmol: 9, bicarb: 21 };
const SC_PRESETS: { name: string; v: ScState }[] = [
  { name: 'Young, well (0)', v: { age: 24, malignancy: false, hr: 96, bsa: 6, ureaMmol: 4, glucoseMmol: 6, bicarb: 24 } },
  { name: 'Overlap, 58 y (2)', v: SC_DEFAULT },
  { name: 'TEN, sick (5)', v: { age: 71, malignancy: true, hr: 128, bsa: 45, ureaMmol: 14, glucoseMmol: 11, bicarb: 21 } },
];
function Scorten() {
  const [p, setP] = useState<ScState>(SC_DEFAULT);
  const [us, setUs] = useState<'si' | 'us'>('si');
  const set = <K extends keyof ScState>(k: K) => (v: ScState[K]) => setP((s) => ({ ...s, [k]: v }));
  const items = scortenItems(p);
  const score = items.filter((i) => i.hit).length;
  const mort = scortenMortality(score);
  const uF = us === 'us' ? UREA_MGDL_PER_MMOL : 1;
  const gF = us === 'us' ? GLUCOSE_MGDL_PER_MMOL : 1;
  return (
    <Frame id="scorten" title="SCORTEN" sub="Seven 1-point items. Predicted hospital mortality from the published logistic equation." src={['sk-scorten2000', 'sk-bad2016', 'sk-shah2024']}>
      <Presets list={SC_PRESETS} onPick={setP} />
      <Segmented label="Lab units" value={us} onChange={setUs} options={[{ v: 'si', l: 'mmol/L' }, { v: 'us', l: 'mg/dL (BUN, glucose)' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Age" value={p.age} min={1} max={95} unit=" y" onChange={set('age')} />
        <Slider label="Heart rate" value={p.hr} min={50} max={180} unit="/min" onChange={set('hr')} />
        <Slider label="Detached BSA at admission" value={p.bsa} min={1} max={100} unit="%" onChange={set('bsa')} hint="Use the map above: detached + detachable only" />
        <Slider label="Bicarbonate" value={p.bicarb} min={8} max={32} unit=" mmol/L" onChange={set('bicarb')} />
        <Slider label={us === 'us' ? 'BUN' : 'Serum urea'} value={Math.round(p.ureaMmol * uF * 10) / 10} min={Math.round(2 * uF)} max={Math.round(40 * uF)} step={us === 'us' ? 1 : 0.5}
          unit={us === 'us' ? ' mg/dL' : ' mmol/L'} onChange={(v) => set('ureaMmol')(v / uF)} hint={us === 'us' ? 'Cut-off >28 mg/dL (urea >10 mmol/L)' : 'Cut-off >10 mmol/L'} />
        <Slider label="Glucose" value={Math.round(p.glucoseMmol * gF * 10) / 10} min={Math.round(3 * gF)} max={Math.round(30 * gF)} step={us === 'us' ? 1 : 0.5}
          unit={us === 'us' ? ' mg/dL' : ' mmol/L'} onChange={(v) => set('glucoseMmol')(v / gF)} hint={us === 'us' ? 'Cut-off >252 mg/dL (>14 mmol/L)' : 'Cut-off >14 mmol/L'} />
      </div>
      <div className="mt-3"><Toggle label="Malignancy" hint="Active cancer, solid or blood" on={p.malignancy} onChange={set('malignancy')} /></div>
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Items">
        {items.map((i) => (
          <li key={i.key} className={cn('rounded-full border px-2 py-0.5 text-xs', i.hit ? 'border-rose-500/60 bg-rose-500/10 font-semibold' : 'text-muted-foreground')}>
            {i.hit ? '+1 ' : '0 '}{i.label}
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2" aria-live="polite">
        <Stat label="SCORTEN" value={`${score} / 7`} />
        <Stat label="Predicted mortality" value={`${Math.round(mort * 100)}%`} tone={`hsl(${120 - mort * 120} 70% 42%)`} />
      </div>
      <svg viewBox="0 0 320 130" className="mt-3 h-auto w-full" role="img" aria-label="Predicted mortality by SCORTEN 0 to 7: 1, 4, 12, 32, 62, 85, 95, 99 percent">
        {Array.from({ length: 8 }, (_, s) => {
          const m = scortenMortality(s);
          const h = m * 90;
          const x = 12 + s * 38;
          return (
            <g key={s}>
              <rect x={x} y={100 - h} width="28" height={h} rx="3" fill={`hsl(${120 - m * 120} 70% 50%)`} fillOpacity={s === score ? 1 : 0.35}
                stroke={s === score ? 'hsl(var(--foreground))' : 'none'} strokeWidth="2" />
              <text x={x + 14} y={96 - h} fontSize="9" textAnchor="middle" fill="currentColor">{Math.round(m * 100)}%</text>
              <text x={x + 14} y="114" fontSize="10" textAnchor="middle" fill="currentColor" fontWeight={s === score ? 700 : 400}>{s}</text>
            </g>
          );
        })}
        <text x="160" y="128" fontSize="9" textAnchor="middle" fill="currentColor" opacity=".7">SCORTEN</text>
      </svg>
      <div className="mt-2">
        <Verdict tone={score >= 3 ? 'stop' : score >= 2 ? 'warn' : 'info'} title="When to score">
          Score within 24 h of admission (BAD 2016) and again on day 3, because the score climbs over the first days. Use only urea, glucose and bicarbonate from the first 24 h for the day-1 score.
          SCORTEN was built in adults; the BAD children&apos;s guideline says only to &quot;consider&quot; it, so do not quote adult mortality to a child&apos;s family.
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ RegiSCAR + latency timeline */
const RS_PRESETS: { name: string; v: number[] }[] = [
  { name: 'All unknown', v: [0, 0, 0, 0, 0, 1, 1, 0, 0, 0] },
  { name: 'Day 3, workup pending', v: [1, 1, 1, 0, 1, 2, 1, 1, 0, 0] },
  { name: 'Classic DRESS', v: [1, 1, 2, 1, 1, 2, 1, 2, 1, 1] },
];
// Latency (days from drug start, or from infection for EM). Lag times per Shah 2024 table, BAD 2016, Kardaun 2013, Ernst 2022.
const LAT: { name: string; lo: number; hi: number; mid?: number; note: string; hue: number; dashed?: boolean }[] = [
  { name: 'Fixed drug eruption (GBFDE)', lo: 0.02, hi: 2, note: '30 min to 48 h on re-exposure', hue: 270 },
  { name: 'AGEP', lo: 1, hi: 11, note: '≈1 d (antibiotics) to ≈11 d (other drugs)', hue: 45 },
  { name: 'Morbilliform (MPE)', lo: 5, hi: 14, note: '5 to 14 d', hue: 200 },
  { name: 'SJS/TEN', lo: 4, hi: 28, note: '4 to 28 d; rare after 8 wk', hue: 350 },
  { name: 'DRESS', lo: 14, hi: 56, mid: 22, note: '2 to 8 wk; median 22 d', hue: 20 },
  { name: 'EM (after HSV/Mycoplasma)', lo: 7, hi: 10, note: '7 to 10 d after the infection, not a drug', hue: 150, dashed: true },
];
const DAYS = [0.04, 0.5, 1, 2, 3, 5, 7, 10, 14, 21, 28, 35, 42, 56, 70, 90];
const lx = (d: number) => 110 + ((Math.log10(d) - Math.log10(0.02)) / (Math.log10(90) - Math.log10(0.02))) * 200;

function Regiscar() {
  const [c, setC] = useState<number[]>(RS_PRESETS[1].v);
  const [di, setDi] = useState(9);
  const day = DAYS[di];
  const total = regiscar(c);
  const band = regiscarBand(total);
  const pos = (v: number) => ((v - REGISCAR_MIN) / (REGISCAR_MAX - REGISCAR_MIN)) * 300 + 10;
  const fits = LAT.filter((l) => day >= l.lo && day <= l.hi).map((l) => l.name);
  return (
    <Frame id="regiscar" title="RegiSCAR DRESS score and latency" sub="Points per item, including the negative ones. Unknown usually scores the same as no." src={['sk-kardaun2007', 'sk-kardaun2013', 'sk-littlehales2018']}>
      <Presets list={RS_PRESETS} onPick={setC} />
      <div className="space-y-2">
        {REGISCAR_ITEMS.map((it, i) => (
          <div key={it.key} className="rounded-xl border p-2">
            <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
              <span className="font-medium">{it.label}</span>
              {it.hint && <span className="text-xs text-muted-foreground">{it.hint}</span>}
            </div>
            <div className="mt-1 flex flex-wrap gap-1" role="radiogroup" aria-label={it.label}>
              {it.options.map((o, k) => (
                <button key={o.l} type="button" role="radio" aria-checked={c[i] === k} onClick={() => setC((s) => s.map((x, j) => (j === i ? k : x)))}
                  className={cn('rounded-lg border px-2 py-1 text-xs transition', c[i] === k ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>
                  {o.l} <span className={cn('tabular-nums', o.pts < 0 ? 'text-rose-600 dark:text-rose-400' : o.pts > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>({o.pts > 0 ? '+' : ''}{o.pts})</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <svg viewBox="0 0 320 50" className="mt-3 h-auto w-full" role="img" aria-label={`RegiSCAR total ${total}, ${REGISCAR_LABEL[band]}`}>
        {[[REGISCAR_MIN, 1.5, 0], [1.5, 3.5, 1], [3.5, 5.5, 2], [5.5, REGISCAR_MAX, 3]].map(([a, b, k]) => (
          <rect key={k} x={pos(a)} y="10" width={pos(b) - pos(a)} height="14" fill={`hsl(${[200, 45, 20, 350][k]} 70% 50%)`} fillOpacity={k === band ? 0.85 : 0.25} />
        ))}
        <line x1={pos(total)} x2={pos(total)} y1="4" y2="30" stroke="hsl(var(--foreground))" strokeWidth="3" />
        {[REGISCAR_MIN, 0, 2, 4, 6, REGISCAR_MAX].map((t) => <text key={t} x={pos(t)} y="42" fontSize="9" textAnchor="middle" fill="currentColor">{t}</text>)}
      </svg>
      <div className="mt-2 grid grid-cols-2 gap-2" aria-live="polite">
        <Stat label="Total (−4 to 9)" value={total} />
        <Stat label="Category" value={REGISCAR_LABEL[band]} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Score again as results arrive: a day-3 score with pending cultures and no 15-day course yet is lower than it will be.</p>

      <h4 className="mt-5 text-sm font-semibold">Latency: how long after the drug started?</h4>
      <Slider label="Days since the drug started" value={di} min={0} max={DAYS.length - 1} onChange={setDi}
        hint={`${day < 1 ? `${Math.round(day * 24)} h` : `${day} d`}`} />
      <svg viewBox="0 0 320 150" className="mt-2 h-auto w-full" role="img" aria-label={`Latency ranges. At ${day} days the fitting patterns are: ${fits.join(', ') || 'none'}`}>
        {LAT.map((l, k) => {
          const y = 10 + k * 20;
          const on = day >= l.lo && day <= l.hi;
          return (
            <g key={l.name}>
              <text x="0" y={y + 9} fontSize="9" fill="currentColor" fontWeight={on ? 700 : 400}>{l.name.length > 22 ? l.name.slice(0, 21) + '…' : l.name}</text>
              <rect x={lx(l.lo)} y={y} width={Math.max(3, lx(l.hi) - lx(l.lo))} height="12" rx="3" fill={`hsl(${l.hue} 70% 50%)`} fillOpacity={on ? 0.9 : 0.35}
                strokeDasharray={l.dashed ? '3 2' : undefined} stroke={l.dashed ? 'currentColor' : 'none'} />
              {l.mid && <line x1={lx(l.mid)} x2={lx(l.mid)} y1={y - 2} y2={y + 14} stroke="hsl(var(--foreground))" strokeWidth="1.5" />}
            </g>
          );
        })}
        {[[0.04, '1 h'], [1, '1 d'], [7, '1 wk'], [28, '4 wk'], [56, '8 wk']].map(([d, t]) => (
          <text key={t as string} x={lx(d as number)} y="140" fontSize="8" textAnchor="middle" fill="currentColor" opacity=".7">{t}</text>
        ))}
        <line x1={lx(day)} x2={lx(day)} y1="4" y2="130" stroke="hsl(var(--foreground))" strokeWidth="2" strokeDasharray="4 3" />
      </svg>
      <div aria-live="polite" className="mt-1 text-sm">
        <span className="font-medium">Fits this latency: </span>{fits.length ? fits.join(', ') : 'none of the classic patterns'}.
        <span className="block text-xs text-muted-foreground">{LAT.map((l) => `${l.name}: ${l.note}`).join(' · ')}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Sources for latency: <Cite ids={['sk-shah2024', 'sk-bad2016', 'sk-kardaun2013', 'sk-ernst2022', 'sk-trayes2019']} /></p>
    </Frame>
  );
}

/* ═════════════ Blister sorter with split level */
type BId = 'pv' | 'pf' | 'pnp' | 'bp' | 'dh' | 'lad' | 'eba' | 'ssss' | 'ten';
const BUCKETS: { id: BId; label: string; hue: number; y: number; level: string; antigen: string }[] = [
  { id: 'pv', label: 'Pemphigus vulgaris', hue: 280, y: 57, level: 'Suprabasal (acantholysis just above the basal layer)', antigen: 'Desmoglein 3 (mucosal) ± desmoglein 1 (mucocutaneous). DIF: intercellular IgG/C3, fishnet.' },
  { id: 'pf', label: 'Pemphigus foliaceus', hue: 310, y: 24, level: 'Subcorneal / granular layer', antigen: 'Desmoglein 1 only, so mucosa is spared (Dsg3 holds mucosa together).' },
  { id: 'pnp', label: 'Paraneoplastic pemphigus', hue: 250, y: 57, level: 'Suprabasal acantholysis; histology varies', antigen: 'Plakins (envoplakin, periplakin) plus desmogleins. DIF intercellular and along the basement membrane; rat bladder IIF.' },
  { id: 'bp', label: 'Bullous pemphigoid', hue: 200, y: 67, level: 'Subepidermal, lamina lucida', antigen: 'BP180 (collagen XVII) and BP230. DIF linear IgG/C3, n-serrated; salt-split roof.' },
  { id: 'dh', label: 'Dermatitis herpetiformis', hue: 40, y: 73, level: 'Subepidermal, at the tips of the dermal papillae', antigen: 'Epidermal transglutaminase (TG3); serum anti-TG2 IgA. DIF granular IgA in papillae.' },
  { id: 'lad', label: 'Linear IgA disease', hue: 170, y: 67, level: 'Subepidermal, lamina lucida', antigen: 'LAD-1 (shed BP180 ectodomain). DIF linear IgA; usually roof binding.' },
  { id: 'eba', label: 'Epidermolysis bullosa acquisita', hue: 225, y: 76, level: 'Subepidermal, below the lamina densa', antigen: 'Type VII collagen (anchoring fibrils). DIF u-serrated; salt-split floor.' },
  { id: 'ssss', label: 'Staph scalded skin', hue: 60, y: 22, level: 'Granular layer (subcorneal)', antigen: 'Exfoliative toxins A/B cleave desmoglein 1. Not autoimmune; mucosa spared.' },
  { id: 'ten', label: 'TEN', hue: 350, y: 66, level: 'Full-thickness epidermal necrosis, split at the dermoepidermal junction', antigen: 'No target antigen: drug-specific cytotoxic T cells kill keratinocytes. Mucosa involved.' },
];
const VIGNETTES: { text: string; b: BId; why: string }[] = [
  { text: '58 y: three months of painful mouth erosions, now flaccid blisters on the chest that extend with pressure.', b: 'pv', why: 'Mucosa first, then flaccid skin blisters: anti-Dsg3 then Dsg1.' },
  { text: '45 y: crusted, scaly erosions on scalp, face and upper back like cornflakes. Mouth normal.', b: 'pf', why: 'Seborrheic crusts with no mucosal disease: Dsg1 alone.' },
  { text: '62 y with follicular lymphoma: severe stomatitis with lip crusts that resists treatment; now short of breath.', b: 'pnp', why: 'Intractable stomatitis plus a lymphoid neoplasm; breathlessness raises bronchiolitis obliterans.' },
  { text: '81 y: months of itch, then tense blisters on urticarial plaques on the inner thighs. No mouth lesions. On sitagliptin for a year.', b: 'bp', why: 'Elderly, itch, tense blisters, no mucosa; DPP-4 inhibitors are linked to BP.' },
  { text: '34 y: very itchy grouped vesicles and excoriations on elbows, knees and buttocks; iron-deficiency anemia.', b: 'dh', why: 'Extensor grouped vesicles with a clue to celiac disease.' },
  { text: '67 y on IV vancomycin for 8 days: tense blisters at the edges of annular plaques ("string of pearls").', b: 'lad', why: 'Vancomycin is the classic trigger of drug-induced linear IgA disease.' },
  { text: '4 y: tense blisters in rosettes around the genitals and mouth ("cluster of jewels").', b: 'lad', why: 'Linear IgA disease is the most frequent autoimmune blistering disease of childhood.' },
  { text: '50 y with Crohn disease: fragile skin, blisters on hands and elbows after minor knocks, healing with scars and milia.', b: 'eba', why: 'Trauma-induced acral blisters with scars and milia: anchoring-fibril disease.' },
  { text: '3 y: fever, tender red skin in the folds, then superficial peeling; crusts around the mouth; inside of mouth normal.', b: 'ssss', why: 'Tender erythema, perioral crusts and no mucosal erosions in a young child.' },
  { text: '40 y, 10 days after starting lamotrigine: fever, dusky macules, hemorrhagic lip crusts, red eyes, sheets of skin peeling over 35% BSA.', b: 'ten', why: 'Drug latency, mucositis and >30% detachment.' },
  { text: '72 y: tense blisters; anti-BP180 ELISA positive; on salt-split skin IgG binds the roof.', b: 'bp', why: 'BP180 sits high (lamina lucida), so IgG stays with the roof.' },
  { text: '55 y: tense blisters; DIF u-serrated; on salt-split skin IgG binds the floor.', b: 'eba', why: 'Type VII collagen sits below the lamina densa, so it stays with the floor.' },
];

function SplitDiagram({ b }: { b: (typeof BUCKETS)[number] }) {
  const ten = b.id === 'ten';
  const papillae = 'M0 70 Q 20 60 40 70 T 80 70 T 120 70 T 160 70 T 200 70 T 240 70';
  return (
    <svg viewBox="0 0 320 110" className="h-auto w-full" role="img" aria-label={`Split level: ${b.level}`}>
      <rect x="0" y="10" width="240" height="8" fill="hsl(40 60% 60%)" fillOpacity=".5" />
      <rect x="0" y="18" width="240" height="10" fill="hsl(30 60% 55%)" fillOpacity=".35" />
      <rect x="0" y="28" width="240" height="30" fill="hsl(20 50% 60%)" fillOpacity=".25" />
      <rect x="0" y="58" width="240" height="8" fill="hsl(10 50% 45%)" fillOpacity=".4" />
      {ten && <rect x="0" y="10" width="240" height="56" fill="hsl(350 75% 45%)" fillOpacity=".35" />}
      <path d={papillae} fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="2" />
      <rect x="0" y="72" width="240" height="38" fill="hsl(350 40% 70%)" fillOpacity=".18" />
      <line x1="0" x2="240" y1={b.y} y2={b.y} stroke={`hsl(${b.hue} 80% 45%)`} strokeWidth="3" strokeDasharray="6 4" />
      {b.id === 'dh' && [20, 60, 100, 140, 180, 220].map((x) => <circle key={x} cx={x} cy="66" r="4" fill="hsl(40 80% 50%)" />)}
      {[['Corneum', 15], ['Granular', 25], ['Spinous', 45], ['Basal', 63], ['BMZ', 71], ['Dermis', 92]].map(([t, y]) => (
        <text key={t as string} x="246" y={y as number} fontSize="9" fill="currentColor">{t}</text>
      ))}
    </svg>
  );
}

function BlisterSort() {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<BId | null>(null);
  const [score, setScore] = useState(0);
  const done = i >= VIGNETTES.length;
  const v = VIGNETTES[i];
  const B = useMemo(() => Object.fromEntries(BUCKETS.map((b) => [b.id, b])) as Record<BId, (typeof BUCKETS)[number]>, []);
  const choose = (b: BId) => { if (pick) return; setPick(b); if (b === v.b) setScore((s) => s + 1); };
  return (
    <Frame id="blister-sort" title="Blister sort" sub="Read the vignette, pick the disease, then see where the skin splits and which protein is attacked." src={['sk-vanbeek2024', 'sk-mahoney1999', 'sk-amagai2000', 'sk-kim2019']}>
      {done ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center" aria-live="polite">
          <div className="text-lg font-semibold">{score} / {VIGNETTES.length} right</div>
          <Button variant="outline" onClick={() => { setI(0); setPick(null); setScore(0); }}><RotateCcw className="h-4 w-4" /> Again</Button>
        </div>
      ) : (
        <>
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground"><span>Case {i + 1} of {VIGNETTES.length}</span><span>{score} right</span></div>
          <div className="rounded-xl border-2 border-dashed p-3 font-medium">{v.text}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {BUCKETS.map((b) => {
              const right = pick && b.id === v.b;
              const wrong = pick === b.id && b.id !== v.b;
              return (
                <button key={b.id} type="button" disabled={!!pick} onClick={() => choose(b.id)}
                  className={cn('rounded-xl border p-2 text-left text-sm font-semibold transition', !pick && 'hover:shadow', right && 'ring-2 ring-emerald-500', wrong && 'animate-[shake_.3s] ring-2 ring-rose-500')}
                  style={{ background: `hsl(${b.hue} 70% 50% / .12)`, borderColor: `hsl(${b.hue} 60% 50% / .5)` }}>
                  {b.label}
                </button>
              );
            })}
          </div>
          {pick && (
            <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
              <div><span className="font-semibold">{pick === v.b ? 'Right: ' : `It is ${B[v.b].label}: `}</span>{v.why}</div>
              <div className="mt-2"><span className="font-medium">Split: </span>{B[v.b].level}</div>
              <div><span className="font-medium">Target: </span>{B[v.b].antigen}</div>
              {pick !== v.b && <div className="mt-1 text-muted-foreground">Your pick, {B[pick].label}, splits at: {B[pick].level.toLowerCase()}.</div>}
              <div className="mt-2"><SplitDiagram b={B[v.b]} /></div>
              <div className="mt-2 flex justify-end"><Button onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 === VIGNETTES.length ? 'Score' : 'Next'}</Button></div>
            </div>
          )}
        </>
      )}
    </Frame>
  );
}

/* ═════════════ Rash clue ranker */
const GROUPS: FeatureGroup[] = ['Morphology', 'Where', 'Body', 'Context'];
const FL = Object.fromEntries(FEATURES.map((f) => [f.id, f.label]));
const RC_PRESETS: { name: string; v: string[] }[] = [
  { name: 'Clear', v: [] },
  { name: 'Hiker, wrist spots', v: ['tick', 'wrists', 'fever', 'palms'] },
  { name: 'Student, purpura, shock', v: ['petechiae', 'fever', 'shock'] },
  { name: 'Tampon, red, shocked', v: ['tampon', 'erythroderma', 'shock', 'fever', 'gi'] },
  { name: 'Child, 5 d fever', v: ['fever5', 'conj', 'mucositis', 'desquam', 'nodes', 'young'] },
  { name: 'Dialysis, net-like ulcers', v: ['dialysis', 'retiform', 'fatty'] },
  { name: 'New drug, swollen face', v: ['newdrug', 'faceedema', 'eos', 'fever', 'morbilliform', 'nodes'] },
];
function RashClue() {
  const [sel, setSel] = useState<string[]>(RC_PRESETS[1].v);
  const hits = useMemo(() => rankRash(sel).slice(0, 5), [sel]);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Frame id="rash-clue" title="Rash as a clue" sub="Pick what you see. Diagnoses rank by weighted pattern match, with the time-critical action and the confirming test." src={['sk-mmwr-rmsf2016', 'sk-cdc-tss2011', 'sk-aha-kd2017', 'sk-duke2023']}>
      <Presets list={RC_PRESETS} onPick={setSel} />
      <div className="space-y-2">
        {GROUPS.map((g) => (
          <div key={g}>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</div>
            <div className="flex flex-wrap gap-1.5">
              {FEATURES.filter((f) => f.group === g).map((f) => (
                <button key={f.id} type="button" aria-pressed={sel.includes(f.id)} onClick={() => toggle(f.id)}
                  className={cn('rounded-full border px-2.5 py-1 text-xs transition', sel.includes(f.id) ? 'border-primary bg-primary/15 font-semibold' : 'hover:bg-muted')}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2" aria-live="polite">
        {hits.length === 0 && <p className="text-sm text-muted-foreground">Pick at least one feature.</p>}
        {hits.map((h, k) => (
          <div key={h.dx.id} className={cn('rounded-xl border p-3', k === 0 && 'border-primary')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{k + 1}. {h.dx.name}</span>
              <Cite ids={h.dx.src} />
            </div>
            <svg viewBox="0 0 200 8" className="mt-1 h-2 w-full" aria-hidden>
              <rect x="0" y="0" width="200" height="8" rx="4" fill="currentColor" fillOpacity=".1" />
              <rect x="0" y="0" width={Math.max(4, (h.score / h.max) * 200)} height="8" rx="4" fill={`hsl(${h.dx.urgent ? 350 : 200} 70% 50%)`} />
            </svg>
            <div className="mt-1 text-xs text-muted-foreground">
              Matched: {h.matched.map((m) => FL[m]).join('; ')}{h.against.length > 0 && <> · <span className="text-rose-600 dark:text-rose-400">Against: {h.against.map((m) => FL[m]).join('; ')}</span></>}
            </div>
            {k < 3 && (
              <div className="mt-2 space-y-1">
                <Verdict tone={h.dx.urgent ? 'stop' : 'info'} title={h.dx.urgent ? 'Act now' : 'Next step'}>{h.dx.action}</Verdict>
                <p className="text-xs"><span className="font-medium">Confirm: </span>{h.dx.test}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      <Note>Pattern ranking is a teaching aid. Fever with purpura gets blood cultures and antibiotics in minutes, before any ranking settles.</Note>
    </Frame>
  );
}
function Note({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-xs text-muted-foreground">{children}</p>;
}

export const TOOLS_SKIN: Record<string, () => ReactElement> = {
  'bsa-map': () => <BsaMap />,
  'scorten': () => <Scorten />,
  'regiscar': () => <Regiscar />,
  'blister-sort': () => <BlisterSort />,
  'rash-clue': () => <RashClue />,
};
