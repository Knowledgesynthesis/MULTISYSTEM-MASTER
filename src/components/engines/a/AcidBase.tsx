import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ListChecks } from 'lucide-react';
import { Frame } from '@/components/tools/Frame';
import { Button } from '@/components/ui/Button';
import { Segmented, Verdict } from '@/components/ui/Controls';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import { AB_PRESETS, AG_REF, interpretAcidBase, compensationBands, hhPH, type AbInput, type Chronicity } from '@/lib/clinical/engines';
import { C, Pill } from './charts';

type NumKey = 'ph' | 'pco2' | 'hco3' | 'na' | 'cl' | 'albumin' | 'k' | 'glucose' | 'bun' | 'osm' | 'lactate' | 'ethanol';
const FIELDS: { k: NumKey; label: string; unit: string; step: number; min: number; max: number; optional?: boolean }[] = [
  { k: 'ph', label: 'pH', unit: '', step: 0.01, min: 6.5, max: 7.9 },
  { k: 'pco2', label: 'PaCO₂', unit: 'mm Hg', step: 1, min: 5, max: 150 },
  { k: 'hco3', label: 'HCO₃', unit: 'mmol/L', step: 1, min: 1, max: 60 },
  { k: 'na', label: 'Na', unit: 'mmol/L', step: 1, min: 100, max: 180 },
  { k: 'cl', label: 'Cl', unit: 'mmol/L', step: 1, min: 60, max: 140 },
  { k: 'albumin', label: 'Albumin', unit: 'g/dL', step: 0.1, min: 0.5, max: 6 },
  { k: 'k', label: 'K', unit: 'mmol/L', step: 0.1, min: 1, max: 9, optional: true },
  { k: 'glucose', label: 'Glucose', unit: 'mg/dL', step: 1, min: 10, max: 2000, optional: true },
  { k: 'bun', label: 'BUN', unit: 'mg/dL', step: 1, min: 1, max: 250, optional: true },
  { k: 'osm', label: 'Measured osm', unit: 'mOsm/kg', step: 1, min: 200, max: 450, optional: true },
  { k: 'lactate', label: 'Lactate', unit: 'mmol/L', step: 0.1, min: 0, max: 30, optional: true },
  { k: 'ethanol', label: 'Ethanol', unit: 'mg/dL', step: 1, min: 0, max: 800, optional: true },
];
const STEP_TONE: Record<string, 'ok' | 'warn' | 'stop' | 'info'> = { ok: 'ok', warn: 'warn', stop: 'stop', info: 'info' };

/** Gamblegram: cations (Na + K) beside anions (Cl, HCO3, albumin, excess unmeasured anion, other). */
function Gamblegram({ x, agCorr }: { x: AbInput; agCorr: number }) {
  const k = x.k ?? 0;
  const cat = x.na + k;
  const alb = 2.5 * x.albumin; // mEq/L of albumin charge, 2.5 per g/dL (Figge)
  const excess = Math.max(0, agCorr - AG_REF);
  const other = Math.max(0, cat - x.cl - x.hco3 - alb - excess);
  const top = Math.max(cat, x.cl + x.hco3 + alb + excess + other);
  const H = 230, T = 10, colW = 92, gap = 26, L = 40;
  const sc = (v: number) => (v / top) * (H - T - 14);
  const stackA = [
    { l: 'Cl⁻', v: x.cl, c: C.green },
    { l: 'HCO₃⁻', v: x.hco3, c: C.teal },
    { l: 'Albumin⁻', v: alb, c: C.violet },
    { l: 'Excess anion', v: excess, c: C.red, hl: true },
    { l: 'Other anions', v: other, c: C.gray },
  ];
  const stackC = [{ l: 'Na⁺', v: x.na, c: C.blue }, ...(k ? [{ l: 'K⁺', v: k, c: C.pink }] : [])];
  let yA = H - 14, yC = H - 14;
  const gapTop = H - 14 - sc(cat);
  const gapBot = H - 14 - sc(x.cl + x.hco3);
  const xA = L + colW + gap;
  return (
    <svg viewBox={`0 0 ${L + 2 * colW + gap + 96} ${H}`} className="h-auto w-full text-foreground" role="img" aria-label={`Gamblegram. Cations ${cat.toFixed(0)} mEq/L. Anions: chloride ${x.cl}, bicarbonate ${x.hco3}, albumin ${alb.toFixed(1)}, excess unmeasured anion ${excess.toFixed(1)}. Anion gap ${(x.na - x.cl - x.hco3).toFixed(0)}.`}>
      {stackC.map((b) => { const h = sc(b.v); yC -= h; return (
        <g key={b.l}><rect x={L} y={yC} width={colW} height={h} fill={b.c} opacity={0.8} rx={3} /><text x={L + colW / 2} y={yC + h / 2 + 4} fontSize={11} textAnchor="middle" fill="#fff" fontWeight={600}>{b.l} {b.v.toFixed(0)}</text></g>
      ); })}
      {stackA.map((b) => { const h = sc(b.v); yA -= h; if (h < 0.5) return null; return (
        <g key={b.l}>
          <rect x={xA} y={yA} width={colW} height={h} fill={b.c} opacity={b.hl ? 0.95 : 0.75} rx={3} stroke={b.hl ? 'currentColor' : 'none'} strokeWidth={b.hl ? 1.5 : 0} strokeDasharray={b.hl ? '3 2' : undefined} />
          {h > 11 && <text x={xA + colW / 2} y={yA + h / 2 + 4} fontSize={h > 18 ? 11 : 9} textAnchor="middle" fill="#fff" fontWeight={600}>{b.v.toFixed(0)}</text>}
          <text x={xA + colW + 6} y={yA + Math.min(h, 22) / 2 + 4} fontSize={9.5} fill={b.hl ? b.c : 'currentColor'} fontWeight={b.hl ? 700 : 400}>{b.l}</text>
        </g>
      ); })}
      <line x1={L - 6} x2={L - 6} y1={gapTop} y2={gapBot} stroke={C.red} strokeWidth={2} />
      <line x1={L - 10} x2={L - 2} y1={gapTop} y2={gapTop} stroke={C.red} strokeWidth={2} />
      <line x1={L - 10} x2={L - 2} y1={gapBot} y2={gapBot} stroke={C.red} strokeWidth={2} />
      <text x={L - 12} y={(gapTop + gapBot) / 2 + 3} fontSize={9.5} textAnchor="end" fill={C.red} fontWeight={700}>AG {(x.na - x.cl - x.hco3).toFixed(0)}</text>
      <text x={L + colW / 2} y={H - 2} fontSize={10} textAnchor="middle" fill="currentColor">Cations</text>
      <text x={xA + colW / 2} y={H - 2} fontSize={10} textAnchor="middle" fill="currentColor">Anions</text>
    </svg>
  );
}

/** Acid-base map: PaCO2 (x) vs HCO3 (y), compensation bands computed from the sourced rules, pH isopleths, patient point. */
function AbMap({ pco2, hco3, onPick }: { pco2: number; hco3: number; onPick: (pco2: number, hco3: number) => void }) {
  const W = 320, H = 260, L = 30, R = 8, T = 8, B = 26;
  const xMin = 10, xMax = 90, yMin = 0, yMax = 50;
  const x = (v: number) => L + ((v - xMin) / (xMax - xMin)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  const bands = useMemo(() => compensationBands(), []);
  const iso = [7.0, 7.2, 7.4, 7.6].map((ph) => ({ ph, pts: [xMin, xMax].map((c) => [c, Math.min(yMax, 0.03 * c * 10 ** (ph - 6.1))] as [number, number]) }));
  const pick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    const c = xMin + ((px - L) / (W - L - R)) * (xMax - xMin);
    const h = yMin + (1 - (py - T) / (H - T - B)) * (yMax - yMin);
    if (c >= xMin && c <= xMax && h > 1 && h <= yMax) onPick(Math.round(c), Math.round(h));
  };
  const inside = bands.filter((b) => pointInPoly([pco2, hco3], b.pts)).map((b) => b.label);
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full cursor-crosshair text-foreground" onClick={pick} role="img" aria-label={`Acid-base map. Patient at PaCO₂ ${pco2} mm Hg, HCO₃ ${hco3} mmol/L${inside.length ? `, inside the ${inside.join(' and ')} band` : ', outside every simple-disorder band'}.`}>
        {[20, 40, 60, 80].map((c) => <g key={c}><line x1={x(c)} x2={x(c)} y1={T} y2={H - B} stroke="hsl(var(--border))" strokeWidth={0.6} /><text x={x(c)} y={H - B + 11} fontSize={9} textAnchor="middle" fill="currentColor" opacity={0.7}>{c}</text></g>)}
        {[10, 20, 30, 40, 50].map((h) => <g key={h}><line x1={L} x2={W - R} y1={y(h)} y2={y(h)} stroke="hsl(var(--border))" strokeWidth={0.6} /><text x={L - 4} y={y(h) + 3} fontSize={9} textAnchor="end" fill="currentColor" opacity={0.7}>{h}</text></g>)}
        {bands.map((b) => (
          <polygon key={b.id} points={b.pts.filter(([c, h]) => c >= xMin && c <= xMax && h >= yMin && h <= yMax).map(([c, h]) => `${x(c).toFixed(1)},${y(h).toFixed(1)}`).join(' ')} fill={`hsl(${b.hue} 70% 50%)`} opacity={inside.includes(b.label) ? 0.45 : 0.22} stroke={`hsl(${b.hue} 70% 50%)`} strokeWidth={0.8} />
        ))}
        {iso.map((i) => (
          <g key={i.ph}>
            <line x1={x(i.pts[0][0])} y1={y(i.pts[0][1])} x2={x(i.pts[1][0])} y2={y(i.pts[1][1])} stroke="currentColor" strokeDasharray="2 3" opacity={0.45} />
            <text x={x(Math.min(xMax - 4, (yMax - 1) / (0.03 * 10 ** (i.ph - 6.1))))} y={y(Math.min(yMax - 1, 0.03 * (xMax - 4) * 10 ** (i.ph - 6.1))) - 3} fontSize={8.5} fill="currentColor" opacity={0.7}>pH {i.ph.toFixed(1)}</text>
          </g>
        ))}
        <rect x={x(35)} y={y(26)} width={x(45) - x(35)} height={y(22) - y(26)} fill="none" stroke={C.green} strokeWidth={1.5} />
        <circle cx={x(Math.min(xMax, Math.max(xMin, pco2)))} cy={y(Math.min(yMax, Math.max(yMin, hco3)))} r={6} fill={C.red} stroke="hsl(var(--background))" strokeWidth={2} />
        <text x={(L + W - R) / 2} y={H - 3} fontSize={10} textAnchor="middle" fill="currentColor">PaCO₂ (mm Hg)</text>
        <text x={9} y={(T + H - B) / 2} fontSize={10} textAnchor="middle" fill="currentColor" transform={`rotate(-90 9 ${(T + H - B) / 2})`}>HCO₃ (mmol/L)</text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {bands.map((b) => <span key={b.id}><span className="mr-1 inline-block h-2 w-3 rounded-sm align-middle" style={{ background: `hsl(${b.hue} 70% 50%)` }} />{b.short}</span>)}
        <span>Green box: normal. Tap to place a point (pH recalculated).</span>
      </figcaption>
    </figure>
  );
}

function toRaw(x: AbInput): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of FIELDS) { const v = x[f.k]; if (v !== undefined) out[f.k] = String(v); }
  return out;
}

function pointInPoly([px, py]: [number, number], poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export default function AcidBase() {
  const [x, setXState] = useState<AbInput>(AB_PRESETS[0].x);
  const [raw, setRaw] = useState<Record<string, string>>(() => toRaw(AB_PRESETS[0].x));
  const setX = (f: (v: AbInput) => AbInput) => { const next = f(x); setXState(next); setRaw(toRaw(next)); };
  const [presetId, setPresetId] = useState(AB_PRESETS[0].id);
  const [step, setStep] = useState(0);
  const [all, setAll] = useState(false);
  const r = useMemo(() => interpretAcidBase(x), [x]);
  const load = (id: string) => { const p = AB_PRESETS.find((q) => q.id === id)!; setPresetId(id); setX(() => p.x); setStep(0); setAll(false); };
  const setField = (k: NumKey, raw: string, optional?: boolean) => {
    setPresetId('');
    setRaw((r) => ({ ...r, [k]: raw }));
    const n = Number(raw);
    if (raw === '' && optional) setXState((cur) => { const next = { ...cur } as AbInput & Record<string, unknown>; delete next[k]; return next as AbInput; });
    else if (raw !== '' && Number.isFinite(n) && (n > 0 || (k === 'ethanol' && n === 0))) setXState((cur) => ({ ...cur, [k]: n }));
  };
  const visible = all ? r.steps : r.steps.slice(0, step + 1);
  const cur = r.steps[Math.min(step, r.steps.length - 1)];

  return (
    <Frame id="acid-base" title="Acid-base interpreter" sub="Seven steps from pH to differential. Load a case or enter your own gas." src={['ea-berend-2014', 'ea-merck-ab', 'ea-kidney360']}>
      <div className="space-y-4">
        <div>
          <div className="mb-1 text-sm font-medium">Cases</div>
          <div className="flex flex-wrap gap-1.5">
            {AB_PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={presetId === p.id} onClick={() => load(p.id)}
                className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', presetId === p.id ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{p.label}</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FIELDS.map((f) => (
            <label key={f.k} className="min-w-0 text-xs">
              <span className="font-medium">{f.label}</span>{f.unit && <span className="text-muted-foreground"> {f.unit}</span>}{f.optional && <span className="text-muted-foreground"> (opt.)</span>}
              <input type="number" inputMode="decimal" step={f.step} min={f.min} max={f.max} value={raw[f.k] ?? ''} placeholder={f.optional ? '—' : undefined}
                onChange={(e) => setField(f.k, e.target.value, f.optional)} className="mt-0.5 w-full rounded-lg border bg-background px-2 py-1.5 text-sm tabular-nums" />
            </label>
          ))}
        </div>
        <Segmented<Chronicity> label="Respiratory process" value={x.chronicity} onChange={(c) => setX((v) => ({ ...v, chronicity: c }))} options={[{ v: 'auto', l: 'Infer' }, { v: 'acute', l: 'Acute (<3–5 d)' }, { v: 'chronic', l: 'Chronic' }]} />
        {Math.abs(r.hh - x.ph) > 0.04 && <Verdict tone="warn" title="Values do not fit Henderson–Hasselbalch">Your PaCO₂ and HCO₃ predict pH {r.hh.toFixed(2)}. <button type="button" className="underline" onClick={() => setX((v) => ({ ...v, ph: Math.round(hhPH(v.hco3, v.pco2) * 100) / 100 }))}>Use {r.hh.toFixed(2)}</button></Verdict>}

        {/* Progress rail */}
        <ol className="flex gap-1" aria-label="Steps">
          {r.steps.map((s, i) => (
            <li key={s.key} className="min-w-0 flex-1">
              <button type="button" onClick={() => { setStep(i); setAll(false); }} aria-current={i === step && !all ? 'step' : undefined} aria-label={s.title}
                className={cn('h-2 w-full rounded-full transition', i <= step || all ? (s.tone === 'stop' ? 'bg-rose-500' : s.tone === 'warn' ? 'bg-amber-500' : 'bg-primary') : 'bg-muted')} />
              <span className="mt-0.5 block text-center text-[10px] text-muted-foreground">{i + 1}</span>
            </li>
          ))}
        </ol>

        <div className="space-y-2" aria-live="polite">
          {visible.map((s) => (
            <Verdict key={s.key} tone={STEP_TONE[s.tone]} title={s.title}>
              <div className="font-medium">{s.verdict}</div>
              <div className="mt-0.5 text-xs opacity-90">{s.detail}</div>
              <Cite ids={s.src} className="mt-1" />
            </Verdict>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" disabled={step === 0 || all} onClick={() => setStep((v) => Math.max(0, v - 1))}><ChevronLeft className="h-4 w-4" aria-hidden />Back</Button>
          <Button disabled={all || step >= r.steps.length - 1} onClick={() => setStep((v) => Math.min(r.steps.length - 1, v + 1))}>Next step<ChevronRight className="h-4 w-4" aria-hidden /></Button>
          <Button variant="ghost" onClick={() => setAll((v) => !v)}><ListChecks className="h-4 w-4" aria-hidden />{all ? 'Step through' : 'Show all steps'}</Button>
        </div>
        {!all && step < r.steps.length - 1 && <p className="text-xs text-muted-foreground">Current: {cur.title}. Work it out, then press Next.</p>}

        {(all || step === r.steps.length - 1) && (
          <div className="rounded-xl border p-3" aria-live="polite">
            <div className="mb-1 flex flex-wrap gap-1.5">{r.disorders.length ? r.disorders.map((d) => <Pill key={d} tone="warn">{d}</Pill>) : <Pill tone="ok">no disorder</Pill>}</div>
            {r.causes.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm">{r.causes.slice(0, 8).map((c) => <li key={c}>{c}</li>)}</ul>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-sm font-medium">Gamblegram (mEq/L)</div>
            <Gamblegram x={x} agCorr={r.agCorr} />
            <p className="text-xs text-muted-foreground">Red dashed block: corrected anion gap above {AG_REF} (corrected AG {r.agCorr.toFixed(1)}). Albumin charge drawn at 2.5 mEq/L per g/dL.</p>
          </div>
          <div>
            <div className="mb-1 text-sm font-medium">Acid-base map</div>
            <AbMap pco2={x.pco2} hco3={x.hco3} onPick={(c, h) => { setPresetId(''); setX((v) => ({ ...v, pco2: c, hco3: h, ph: Math.round(hhPH(h, c) * 100) / 100 })); }} />
            <p className="text-xs text-muted-foreground">Bands are drawn from the compensation rules in step 3 (±1–2 margins), not copied from a published nomogram.</p>
          </div>
        </div>
      </div>
    </Frame>
  );
}
