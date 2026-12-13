/* eslint-disable react-refresh/only-export-components -- the tool registry lives with its components by design */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Minus, RotateCcw, X } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type TreeNode } from './Kit';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import {
  PHOENIX_MAP, calcOsm, classifyCrisis, corrNa, effOsm, osmGap, phoenix, qsofa, sirs, sofa1, sofa2, sofaTotal,
  type AgeBand, type CrisisInput, type OrganScores, type PhoenixInput, type SofaInput,
} from '@/lib/clinical/critical';

/* ───────────── shared bits */
function Num({ label, value, onChange, step = 1, min, max, unit, hint }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; hint?: string;
}) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="flex items-baseline justify-between gap-1"><span className="truncate font-medium">{label}</span>{unit && <span className="shrink-0 text-xs text-muted-foreground">{unit}</span>}</span>
      <input
        type="number" inputMode="decimal" value={Number.isFinite(value) ? value : ''} step={step} min={min} max={max}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        className="mt-0.5 w-full rounded-lg border bg-background px-2 py-1.5 tabular-nums"
        aria-label={label}
      />
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

const ptHue = (p: number, max: number) => (max === 0 ? 140 : 140 - (p / max) * 140);

/** Segmented point bars: one row per organ, filled boxes = points. */
function OrganBars({ rows }: { rows: { label: string; pts: number; max: number }[] }) {
  const rowH = 26;
  return (
    <svg viewBox={`0 0 320 ${rows.length * rowH + 4}`} className="h-auto w-full" role="img" aria-label={rows.map((r) => `${r.label} ${r.pts} of ${r.max}`).join(', ')}>
      {rows.map((r, k) => {
        const w = 180 / r.max;
        return (
          <g key={r.label} transform={`translate(0 ${k * rowH + 2})`}>
            <text x="0" y="16" fontSize="11" fill="currentColor">{r.label}</text>
            {Array.from({ length: r.max }, (_, j) => (
              <rect key={j} x={100 + j * w} y="4" width={w - 3} height="16" rx="3"
                fill={j < r.pts ? `hsl(${ptHue(j + 1, r.max)} 70% 50%)` : 'currentColor'} fillOpacity={j < r.pts ? 0.9 : 0.1} />
            ))}
            <text x="300" y="17" fontSize="13" fontWeight="700" textAnchor="end" fill="currentColor">{r.pts}</text>
          </g>
        );
      })}
    </svg>
  );
}

function CheckRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-1.5 text-sm">
      {ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="met" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="not met" />}
      <span className={ok ? '' : 'text-muted-foreground'}>{children}</span>
    </li>
  );
}

function Presets<T>({ list, onPick }: { list: { name: string; v: T }[]; onPick: (v: T) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {list.map((p) => (
        <button key={p.name} type="button" onClick={() => onPick(p.v)} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5">{p.name}</button>
      ))}
    </div>
  );
}

/* ═════════════ SOFA / SOFA-2 with qSOFA and SIRS */
type SofaState = SofaInput & { rr: number; sbp: number; temp: number; hr: number; paco2: number; wbc: number; bands: number; lactate: number; baseline: number };
const SOFA_DEFAULT: SofaState = {
  pf: 260, advResp: false, ecmo: false, plt: 118, bili: 1.6, map: 63, ne: 0.12, epi: 0, dopa: 0, dobut: false, otherVaso: false, mcs: false,
  gcs: 14, delirium: false, cr: 1.9, uoDay: 700, uoCat: 1, rrt: false, rr: 26, sbp: 88, temp: 39.0, hr: 118, paco2: 30, wbc: 17.5, bands: 6, lactate: 3.4, baseline: 0,
};
const SOFA_PRESETS: { name: string; v: SofaState }[] = [
  { name: 'Urosepsis on norepinephrine', v: SOFA_DEFAULT },
  { name: 'Pneumonia on high-flow', v: { ...SOFA_DEFAULT, pf: 140, advResp: true, plt: 165, bili: 0.8, map: 74, ne: 0, gcs: 15, cr: 1.0, uoDay: 1500, uoCat: 0, rr: 30, sbp: 112, temp: 38.6, hr: 104, paco2: 34, wbc: 14, bands: 3, lactate: 1.6 } },
  { name: 'Refractory shock', v: { ...SOFA_DEFAULT, pf: 70, advResp: true, plt: 42, bili: 4.2, map: 64, ne: 0.38, otherVaso: true, gcs: 7, cr: 3.8, uoDay: 150, uoCat: 3, rr: 28, sbp: 86, temp: 35.6, hr: 134, wbc: 2.6, bands: 18, lactate: 7.1 } },
  { name: 'Cellulitis, CKD baseline 2', v: { ...SOFA_DEFAULT, pf: 420, plt: 210, bili: 0.6, map: 88, ne: 0, gcs: 15, cr: 2.4, uoDay: 1400, uoCat: 0, rr: 18, sbp: 132, temp: 38.4, hr: 96, paco2: 38, wbc: 13, bands: 2, lactate: 1.2, baseline: 2 } },
];
const SOFA_TABLE: Record<'v2' | 'v1', { organ: string; cells: string[] }[]> = {
  v2: [
    { organ: 'Respiratory (PaO₂/FiO₂)', cells: ['>300', '≤300', '≤225', '≤150 + advanced support', '≤75 + advanced support, or ECMO'] },
    { organ: 'Hemostasis (platelets ×10³/µL)', cells: ['>150', '≤150', '≤100', '≤80', '≤50'] },
    { organ: 'Liver (bilirubin mg/dL)', cells: ['≤1.2', '≤3.0', '≤6.0', '≤12.0', '>12.0'] },
    { organ: 'Cardiovascular', cells: ['MAP ≥70, no drugs', 'MAP <70, no drugs', 'NE+epi ≤0.2, or any other agent', 'NE+epi >0.2–0.4, or ≤0.2 + other agent', 'NE+epi >0.4, or >0.2–0.4 + other, or mechanical support'] },
    { organ: 'Brain (GCS)', cells: ['15', '13–14, or delirium drugs', '9–12', '6–8', '3–5'] },
    { organ: 'Kidney (creatinine mg/dL, urine)', cells: ['≤1.2', '≤2.0, or UO <0.5 mL/kg/h 6–12 h', '≤3.5, or UO <0.5 ≥12 h', '>3.5, or UO <0.3 ≥24 h, or anuria ≥12 h', 'Kidney replacement therapy (or meets criteria)'] },
  ],
  v1: [
    { organ: 'Respiration (PaO₂/FiO₂)', cells: ['≥400', '<400', '<300', '<200 + respiratory support', '<100 + respiratory support'] },
    { organ: 'Coagulation (platelets ×10³/µL)', cells: ['≥150', '<150', '<100', '<50', '<20'] },
    { organ: 'Liver (bilirubin mg/dL)', cells: ['<1.2', '1.2–1.9', '2.0–5.9', '6.0–11.9', '≥12.0'] },
    { organ: 'Cardiovascular (µg/kg/min)', cells: ['MAP ≥70', 'MAP <70', 'Dopamine <5 or dobutamine', 'Dopamine 5.1–15, epi ≤0.1 or NE ≤0.1', 'Dopamine >15, epi >0.1 or NE >0.1'] },
    { organ: 'CNS (GCS)', cells: ['15', '13–14', '10–12', '6–9', '<6'] },
    { organ: 'Renal (creatinine mg/dL, urine)', cells: ['<1.2', '1.2–1.9', '2.0–3.4', '3.5–4.9 or UO <500 mL/d', '≥5.0 or UO <200 mL/d'] },
  ],
};

function Sofa() {
  const [s, setS] = useState<SofaState>(SOFA_DEFAULT);
  const [mode, setMode] = useState<'v2' | 'v1'>('v2');
  const set = <K extends keyof SofaState>(k: K) => (v: SofaState[K]) => setS((p) => ({ ...p, [k]: v }));
  const sc: OrganScores = mode === 'v2' ? sofa2(s) : sofa1(s);
  const total = sofaTotal(sc);
  const delta = total - s.baseline;
  const q = qsofa(s.rr, s.sbp, s.gcs);
  const si = sirs(s.temp, s.hr, s.rr, s.paco2, s.wbc, s.bands);
  const onPressor = s.ne + s.epi + s.dopa > 0 || s.otherVaso;
  const shock = onPressor && s.lactate > 2;
  const rowsPts = [sc.resp, sc.coag, sc.liver, sc.cv, sc.brain, sc.kidney];
  const rows = SOFA_TABLE[mode].map((r, k) => ({ label: r.organ.split(' (')[0], pts: rowsPts[k], max: 4 }));
  const X = (v: number) => 10 + (v / 24) * 300;
  return (
    <Frame id="sofa" title="SOFA-2 and SOFA organ-by-organ" sub="Score each organ 0–4. An acute rise of ≥2 from baseline marks organ dysfunction (Sepsis-3)." src={['cr-sofa2', 'cr-singer2016', 'cr-ssc2021', 'cr-ssc2026']}>
      <Presets list={SOFA_PRESETS} onPick={setS} />
      <Segmented value={mode} onChange={setMode} label="Version" options={[{ v: 'v2', l: 'SOFA-2 (JAMA 2025)' }, { v: 'v1', l: 'Original SOFA (1996)' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="min-w-0 space-y-3">
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Respiratory and labs</legend>
            <Num label="PaO₂/FiO₂" value={s.pf} onChange={set('pf')} unit="mm Hg" />
            <Num label="Platelets" value={s.plt} onChange={set('plt')} unit="×10³/µL" />
            <Num label="Bilirubin" value={s.bili} onChange={set('bili')} step={0.1} unit="mg/dL" />
            <Num label="Creatinine" value={s.cr} onChange={set('cr')} step={0.1} unit="mg/dL" />
            <div className="col-span-2 grid gap-2 sm:grid-cols-2">
              <Toggle label={mode === 'v2' ? 'Advanced ventilatory support' : 'Respiratory support'} hint={mode === 'v2' ? 'HFNC, CPAP, NIV or invasive' : 'Ventilation'} on={s.advResp} onChange={set('advResp')} />
              {mode === 'v2' && <Toggle label="ECMO for respiratory failure" on={s.ecmo} onChange={set('ecmo')} />}
            </div>
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Circulation and brain</legend>
            <Num label="MAP" value={s.map} onChange={set('map')} unit="mm Hg" />
            <Num label="GCS" value={s.gcs} onChange={(v) => set('gcs')(Math.max(3, Math.min(15, v)))} min={3} max={15} hint="Sedated: last GCS before sedation" />
            <Num label="Norepinephrine" value={s.ne} onChange={set('ne')} step={0.01} unit="µg/kg/min" hint="As base" />
            <Num label="Epinephrine" value={s.epi} onChange={set('epi')} step={0.01} unit="µg/kg/min" />
            <Num label="Dopamine" value={s.dopa} onChange={set('dopa')} step={1} unit="µg/kg/min" />
            <Num label="Lactate" value={s.lactate} onChange={set('lactate')} step={0.1} unit="mmol/L" />
            <div className="col-span-2 grid gap-2 sm:grid-cols-2">
              <Toggle label="Dobutamine" on={s.dobut} onChange={set('dobut')} />
              <Toggle label="Other vasopressor/inotrope" hint={mode === 'v2' ? 'Vasopressin, milrinone…' : 'Not scored in original SOFA'} on={s.otherVaso} onChange={set('otherVaso')} />
              {mode === 'v2' && <Toggle label="Mechanical circulatory support" hint="VA-ECMO, IABP, Impella" on={s.mcs} onChange={set('mcs')} />}
              {mode === 'v2' && <Toggle label="Drug treatment for delirium" on={s.delirium} onChange={set('delirium')} />}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Urine and kidney support</legend>
            {mode === 'v2' ? (
              <Segmented value={String(s.uoCat) as '0' | '1' | '2' | '3'} onChange={(v) => set('uoCat')(Number(v) as 0 | 1 | 2 | 3)} label="Urine output"
                options={[{ v: '0', l: 'Normal' }, { v: '1', l: '<0.5 6–12 h' }, { v: '2', l: '<0.5 ≥12 h' }, { v: '3', l: '<0.3 ≥24 h / anuria' }]} />
            ) : (
              <Num label="Urine output" value={s.uoDay} onChange={set('uoDay')} step={50} unit="mL/day" />
            )}
            {mode === 'v2' && <div className="mt-2"><Toggle label="Kidney replacement therapy" hint="Or meets criteria: creatinine >1.2 mg/dL or urine <0.3 mL/kg/h for >6 h, plus K ≥6.0 or pH ≤7.20 with HCO₃ ≤12" on={s.rrt} onChange={set('rrt')} /></div>}
          </fieldset>
          <Slider label="Known baseline SOFA" value={s.baseline} min={0} max={10} onChange={set('baseline')} hint="Assume 0 unless pre-existing organ dysfunction is known." />
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <OrganBars rows={rows} />
          <svg viewBox="0 0 320 54" className="h-auto w-full" role="img" aria-label={`Total ${total} of 24; baseline ${s.baseline}`}>
            <rect x="10" y="14" width="300" height="14" rx="7" fill="currentColor" fillOpacity="0.1" />
            <rect x="10" y="14" width={Math.max(0, X(total) - 10)} height="14" rx="7" fill={`hsl(${ptHue(Math.min(total, 16), 16)} 70% 50%)`} />
            <line x1={X(s.baseline + 2)} x2={X(s.baseline + 2)} y1="8" y2="34" stroke="hsl(0 70% 50%)" strokeWidth="2" strokeDasharray="3 2" />
            <text x={X(s.baseline + 2)} y="46" fontSize="10" textAnchor="middle" fill="hsl(0 70% 50%)">baseline + 2</text>
            <line x1={X(s.baseline)} x2={X(s.baseline)} y1="10" y2="32" stroke="currentColor" strokeWidth="2" />
            <text x="10" y="9" fontSize="10" fill="currentColor">0</text>
            <text x="310" y="9" fontSize="10" textAnchor="end" fill="currentColor">24</text>
          </svg>
          <div className="grid grid-cols-3 gap-2">
            <Stat label={mode === 'v2' ? 'SOFA-2' : 'SOFA'} value={total} />
            <Stat label="Baseline" value={s.baseline} />
            <Stat label="Change" value={delta >= 0 ? `+${delta}` : delta} tone={delta >= 2 ? 'hsl(0 70% 50%)' : undefined} />
          </div>
          {delta >= 2 ? (
            <Verdict tone="stop" title={`Organ dysfunction: +${delta} points`}>
              With suspected infection this meets Sepsis-3 sepsis. {shock ? 'Vasopressor running and lactate >2 mmol/L: if this persists after adequate fluids, it meets the septic shock construct (vasopressors for MAP ≥65 and lactate >2).' : 'Septic shock also needs vasopressors to hold MAP ≥65 mm Hg and lactate >2 mmol/L after adequate fluids.'}
            </Verdict>
          ) : (
            <Verdict tone="ok" title={`Change ${delta >= 0 ? '+' : ''}${delta}: below the ≥2 threshold`}>
              No new organ dysfunction by this score. Keep reassessing: SOFA is sequential, and infection can still need antibiotics.
            </Verdict>
          )}
          <div className="rounded-xl border p-3">
            <div className="mb-2 text-sm font-semibold">Same patient, bedside screens</div>
            <div className="grid grid-cols-3 gap-2">
              <Num label="RR" value={s.rr} onChange={set('rr')} unit="/min" />
              <Num label="SBP" value={s.sbp} onChange={set('sbp')} unit="mm Hg" />
              <Num label="Temp" value={s.temp} onChange={set('temp')} step={0.1} unit="°C" />
              <Num label="HR" value={s.hr} onChange={set('hr')} unit="/min" />
              <Num label="WBC" value={s.wbc} onChange={set('wbc')} step={0.1} unit="×10³/µL" />
              <Num label="Bands" value={s.bands} onChange={set('bands')} unit="%" />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-sm font-semibold">qSOFA {q.score}/3</div>
                <ul className="mt-1 space-y-0.5">
                  <CheckRow ok={q.items[0]}>RR ≥22/min</CheckRow>
                  <CheckRow ok={q.items[1]}>SBP ≤100 mm Hg</CheckRow>
                  <CheckRow ok={q.items[2]}>Altered mentation (GCS &lt;15)</CheckRow>
                </ul>
              </div>
              <div>
                <div className="text-sm font-semibold">SIRS {si.score}/4</div>
                <ul className="mt-1 space-y-0.5">
                  <CheckRow ok={si.items[0]}>Temp &gt;38 or &lt;36 °C</CheckRow>
                  <CheckRow ok={si.items[1]}>HR &gt;90/min</CheckRow>
                  <CheckRow ok={si.items[2]}>RR &gt;20 or PaCO₂ &lt;32</CheckRow>
                  <CheckRow ok={si.items[3]}>WBC &gt;12, &lt;4 or bands &gt;10%</CheckRow>
                </ul>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              qSOFA ≥2 flags higher risk of death or a long ICU stay; it is prognostic, not diagnostic. SSC 2021 recommends against qSOFA as a single screening tool (poor sensitivity); SSC 2026 prefers NEWS/NEWS2, MEWS or SIRS for screening. SIRS is sensitive but nonspecific: 1 in 8 ICU patients with infection and new organ failure had fewer than 2 SIRS criteria. Neither replaces SOFA for defining sepsis.
            </p>
          </div>
        </div>
      </div>
      <details className="mt-4 rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Cut-offs for {mode === 'v2' ? 'SOFA-2' : 'original SOFA'} (your patient's cell is highlighted)</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <thead><tr className="text-left text-muted-foreground"><th className="p-1">Organ</th>{[0, 1, 2, 3, 4].map((p) => <th key={p} className="p-1">{p}</th>)}</tr></thead>
            <tbody>
              {SOFA_TABLE[mode].map((r, k) => (
                <tr key={r.organ} className="border-t align-top">
                  <td className="p-1 font-medium">{r.organ}</td>
                  {r.cells.map((c, p) => <td key={p} className={cn('p-1', rowsPts[k] === p && 'rounded bg-primary/15 font-semibold')}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {mode === 'v2'
            ? 'SOFA-2 renamed organs (brain, kidney, hemostasis), sums norepinephrine and epinephrine, counts any other vasopressor or inotrope and mechanical support, adds urine-output windows and lets delirium drugs score 1. SpO₂/FiO₂ (when PaO₂ is unavailable and SpO₂ <98%) uses ≤300/≤250/≤200/≤120; not modeled here.'
            : 'Original SOFA: vasopressor doses in µg/kg/min given for at least 1 h; vasopressin is not scored.'}
        </p>
      </details>
    </Frame>
  );
}

/* ═════════════ Shock types: hemodynamic profiles + quiz */
type Dir = 'up' | 'down' | 'n' | 'upn' | 'downn';
type ShockKey = 'distributive' | 'hypovolemic' | 'cardiogenic' | 'obstructive';
interface Profile { co: Dir; svr: Dir; cvp: Dir; pcwp: Dir; svo2: Dir; skin: 'warm' | 'cold' }
const SHOCK: Record<ShockKey, { name: string; hue: number; p: Profile; examples: string; why: string; first: string }> = {
  distributive: {
    name: 'Distributive', hue: 280,
    p: { co: 'upn', svr: 'down', cvp: 'downn', pcwp: 'downn', svo2: 'upn', skin: 'warm' },
    examples: 'Septic shock (most common shock overall), anaphylaxis, neurogenic shock, adrenal crisis.',
    why: 'Vasodilation drops SVR; after fluids the heart pumps more (high CO) into a leaky, dilated circuit. Tissues extract less O₂, so SvO₂ is normal or high even while lactate rises.',
    first: 'Fluids, then norepinephrine to MAP 65 (adults); source control and antibiotics for sepsis; IM epinephrine for anaphylaxis.',
  },
  hypovolemic: {
    name: 'Hypovolemic', hue: 200,
    p: { co: 'down', svr: 'up', cvp: 'down', pcwp: 'down', svo2: 'down', skin: 'cold' },
    examples: 'Hemorrhage, vomiting/diarrhea (children), burns, DKA.',
    why: 'Too little preload: low CVP and PCWP mean low stroke volume and CO. Sympathetic tone raises SVR (cold, clammy skin), and tissues extract more O₂ so SvO₂ falls.',
    first: 'Restore volume: blood products for hemorrhage, crystalloid for fluid loss; stop the loss.',
  },
  cardiogenic: {
    name: 'Cardiogenic', hue: 0,
    p: { co: 'down', svr: 'up', cvp: 'up', pcwp: 'up', svo2: 'down', skin: 'cold' },
    examples: 'Acute MI, myocarditis, decompensated cardiomyopathy, arrhythmia, acute valve failure.',
    why: 'The pump fails: CO falls while blood backs up behind the left ventricle (high PCWP, pulmonary edema) and often the right (high CVP). SVR rises to defend pressure.',
    first: 'Inotrope or vasopressor support, revascularization for MI, avoid large fluid boluses.',
  },
  obstructive: {
    name: 'Obstructive', hue: 35,
    p: { co: 'down', svr: 'up', cvp: 'up', pcwp: 'downn', svo2: 'down', skin: 'cold' },
    examples: 'Massive PE, cardiac tamponade, tension pneumothorax.',
    why: 'Flow is blocked before or at the heart: CVP rises behind the block while the left heart is underfilled (low or normal PCWP in PE and tension PTX). In tamponade, CVP and PCWP rise and equalize.',
    first: 'Relieve the obstruction: needle/finger decompression, pericardiocentesis, thrombolysis or embolectomy.',
  },
};
const ROWS: { k: keyof Omit<Profile, 'skin'>; label: string }[] = [
  { k: 'co', label: 'Cardiac output / index' },
  { k: 'svr', label: 'Systemic vascular resistance' },
  { k: 'cvp', label: 'CVP (right-sided filling)' },
  { k: 'pcwp', label: 'PCWP (left-sided filling)' },
  { k: 'svo2', label: 'Mixed/central venous O₂ sat' },
];
function DirIcon({ d }: { d: Dir }) {
  const cls = 'h-4 w-4';
  if (d === 'up') return <span className="inline-flex items-center gap-0.5 font-semibold text-rose-600 dark:text-rose-400"><ArrowUp className={cls} />high</span>;
  if (d === 'down') return <span className="inline-flex items-center gap-0.5 font-semibold text-sky-600 dark:text-sky-400"><ArrowDown className={cls} />low</span>;
  if (d === 'upn') return <span className="inline-flex items-center gap-0.5 font-semibold text-rose-600 dark:text-rose-400"><ArrowUp className={cls} />high or normal</span>;
  if (d === 'downn') return <span className="inline-flex items-center gap-0.5 font-semibold text-sky-600 dark:text-sky-400"><ArrowDown className={cls} />low or normal</span>;
  return <span className="inline-flex items-center gap-0.5 text-muted-foreground"><Minus className={cls} />normal</span>;
}
const lvl = (d: Dir) => (d === 'up' ? 1 : d === 'upn' ? 0.5 : d === 'down' ? -1 : d === 'downn' ? -0.5 : 0);

function Circulation({ p, kind }: { p: Profile; kind: ShockKey }) {
  const co = lvl(p.co);
  const heartR = 20 + co * 6;
  const artW = 9 - lvl(p.svr) * 5; // high SVR = narrow arterioles
  const cvpFill = 0.5 + lvl(p.cvp) * 0.35;
  const pcwpFill = 0.5 + lvl(p.pcwp) * 0.35;
  const dur = `${2.2 - co}s`;
  const skinHue = p.skin === 'warm' ? 15 : 210;
  return (
    <svg viewBox="0 0 320 190" className="h-auto w-full" role="img" aria-label={`${SHOCK[kind].name} shock circulation diagram`}>
      <path d="M 80 60 L 40 60 L 40 160 L 160 160" fill="none" stroke="hsl(220 60% 55%)" strokeWidth="10" strokeLinecap="round" />
      <path d="M 186 50 L 270 50 L 270 160 L 160 160" fill="none" stroke="hsl(0 70% 55%)" strokeWidth={artW} strokeLinecap="round" />
      <path d="M 186 50 L 270 50 L 270 160 L 160 160" fill="none" stroke="white" strokeOpacity="0.7" strokeWidth="2" strokeDasharray="4 10">
        <animate attributeName="stroke-dashoffset" from="28" to="0" dur={dur} repeatCount="indefinite" />
      </path>
      {/* venous reservoir */}
      <rect x="14" y="82" width="22" height="56" rx="4" fill="none" stroke="currentColor" strokeOpacity="0.5" />
      <rect x="15" y={83 + 54 * (1 - cvpFill)} width="20" height={54 * cvpFill} rx="3" fill="hsl(220 60% 55%)" fillOpacity="0.8" />
      <text x="25" y="150" fontSize="9" textAnchor="middle" fill="currentColor">CVP</text>
      {/* left atrium / PCWP */}
      <rect x="196" y="72" width="22" height="40" rx="4" fill="none" stroke="currentColor" strokeOpacity="0.5" />
      <rect x="197" y={73 + 38 * (1 - pcwpFill)} width="20" height={38 * pcwpFill} rx="3" fill="hsl(330 60% 55%)" fillOpacity="0.8" />
      <text x="207" y="124" fontSize="9" textAnchor="middle" fill="currentColor">PCWP</text>
      {/* heart */}
      <circle cx="140" cy="52" r={heartR} fill="hsl(0 70% 50%)" fillOpacity="0.85">
        <animate attributeName="r" values={`${heartR};${heartR * 0.85};${heartR}`} dur="0.9s" repeatCount="indefinite" />
      </circle>
      <text x="140" y="56" fontSize="10" textAnchor="middle" fill="white" fontWeight="700">CO</text>
      <line x1={140 + heartR} y1="52" x2="186" y2="50" stroke="hsl(0 70% 55%)" strokeWidth="8" />
      <line x1="80" y1="60" x2={140 - heartR} y2="56" stroke="hsl(220 60% 55%)" strokeWidth="8" />
      {kind === 'obstructive' && (
        <g>
          <rect x="94" y="44" width="10" height="28" rx="2" fill="hsl(35 90% 50%)" />
          <text x="99" y="38" fontSize="9" textAnchor="middle" fill="hsl(35 90% 45%)">block</text>
        </g>
      )}
      <text x="282" y="105" fontSize="9" fill="currentColor" transform="rotate(90 282 105)" textAnchor="middle">arterioles (SVR)</text>
      {/* capillary bed */}
      <path d="M 150 160 l 6 -8 l 6 16 l 6 -16 l 6 16 l 6 -8" fill="none" stroke="currentColor" strokeOpacity="0.6" />
      <text x="165" y="182" fontSize="9" textAnchor="middle" fill="currentColor">tissues (SvO₂ {p.svo2.startsWith('up') ? 'high/normal' : 'low'})</text>
      <rect x="230" y="168" width="80" height="18" rx="9" fill={`hsl(${skinHue} 70% 55%)`} fillOpacity="0.25" stroke={`hsl(${skinHue} 70% 50%)`} />
      <text x="270" y="181" fontSize="10" textAnchor="middle" fill="currentColor">skin: {p.skin}</text>
    </svg>
  );
}

const QUIZ: { clue: string; ans: ShockKey; p: Profile }[] = [
  { clue: 'Fever, flushed warm skin, bounding pulses after 2 L of fluid', ans: 'distributive', p: SHOCK.distributive.p },
  { clue: 'Motorcycle crash, flat neck veins, cool mottled legs', ans: 'hypovolemic', p: SHOCK.hypovolemic.p },
  { clue: 'Crushing chest pain, crackles to the apices, S3', ans: 'cardiogenic', p: SHOCK.cardiogenic.p },
  { clue: 'Post-op day 5, sudden dyspnea, RV dilated on echo, clear lungs', ans: 'obstructive', p: SHOCK.obstructive.p },
  { clue: 'Peanut exposure, urticaria, wheeze', ans: 'distributive', p: SHOCK.distributive.p },
  { clue: 'Infant with 3 days of diarrhea, sunken fontanelle, capillary refill 5 s', ans: 'hypovolemic', p: SHOCK.hypovolemic.p },
  { clue: 'Stab wound to chest, muffled heart sounds, pulsus paradoxus; CVP = PCWP', ans: 'obstructive', p: { ...SHOCK.obstructive.p, pcwp: 'up' } },
  { clue: 'Viral prodrome, gallop, hepatomegaly in a 6-year-old', ans: 'cardiogenic', p: SHOCK.cardiogenic.p },
];

function ProfileTable({ p }: { p: Profile }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {ROWS.map((r) => (
          <tr key={r.k} className="border-b last:border-0"><td className="py-1 pr-2 text-muted-foreground">{r.label}</td><td className="py-1 text-right"><DirIcon d={p[r.k]} /></td></tr>
        ))}
        <tr><td className="py-1 pr-2 text-muted-foreground">Skin</td><td className="py-1 text-right font-semibold">{p.skin}</td></tr>
      </tbody>
    </table>
  );
}

function ShockTypes() {
  const [tab, setTab] = useState<'explore' | 'quiz'>('explore');
  const [kind, setKind] = useState<ShockKey>('distributive');
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState<ShockKey | null>(null);
  const [score, setScore] = useState({ right: 0, done: 0 });
  const q = QUIZ[qi % QUIZ.length];
  const info = SHOCK[kind];
  const choose = (k: ShockKey) => {
    if (pick) return;
    setPick(k);
    setScore((s) => ({ right: s.right + (k === q.ans ? 1 : 0), done: s.done + 1 }));
  };
  return (
    <Frame id="shock-types" title="Shock types: hemodynamic profiles" sub="Low CO with high SVR (cold) versus high CO with low SVR (warm). Filling pressures tell you where the problem sits." src={['cr-vincent2013', 'cr-ssc2021']}>
      <Segmented value={tab} onChange={setTab} options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz: name the shock' }]} />
      {tab === 'explore' ? (
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Shock type">
            {(Object.keys(SHOCK) as ShockKey[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                className={cn('rounded-xl border p-2 text-sm font-semibold transition', kind === k ? 'ring-2 ring-primary' : 'hover:bg-muted')}
                style={{ background: `hsl(${SHOCK[k].hue} 70% 50% / .12)` }}>{SHOCK[k].name}</button>
            ))}
          </div>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <Circulation p={info.p} kind={kind} />
            <div className="min-w-0" aria-live="polite">
              <ProfileTable p={info.p} />
              <p className="mt-2 text-sm"><b>Why:</b> {info.why}</p>
              <p className="mt-1 text-sm"><b>Examples:</b> {info.examples}</p>
              <p className="mt-1 text-sm"><b>First move:</b> {info.first}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Mixed pictures are common: septic shock with septic cardiomyopathy shows low CO with low SVR, and children with septic shock often present cold (high SVR, low CO). Re-assess after each intervention; lactate and capillary refill track perfusion, not the type.</p>
        </div>
      ) : (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Case {(qi % QUIZ.length) + 1} of {QUIZ.length}</span><span>{score.right}/{score.done} right</span></div>
          <div className="rounded-xl border-2 border-dashed p-3">
            <div className="text-sm font-medium">{q.clue}</div>
            <div className="mt-2"><ProfileTable p={q.p} /></div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(SHOCK) as ShockKey[]).map((k) => (
              <button key={k} type="button" disabled={!!pick} onClick={() => choose(k)}
                className={cn('rounded-xl border p-2 text-sm font-semibold transition', pick && k === q.ans && 'ring-2 ring-emerald-500', pick === k && k !== q.ans && 'ring-2 ring-rose-500')}
                style={{ background: `hsl(${SHOCK[k].hue} 70% 50% / .12)` }}>{SHOCK[k].name}</button>
            ))}
          </div>
          {pick && (
            <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
              <b>{pick === q.ans ? 'Right. ' : `It is ${SHOCK[q.ans].name.toLowerCase()}. `}</b>{SHOCK[q.ans].why}
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setQi(0); setPick(null); setScore({ right: 0, done: 0 }); }}><RotateCcw className="h-4 w-4" /> Reset</Button>
                <Button onClick={() => { setQi(qi + 1); setPick(null); }}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Frame>
  );
}

/* ═════════════ Phoenix Sepsis Score */
const PHX_DEFAULT: PhoenixInput = { age: '2to5y', oxMode: 'sf', ratio: 240, support: true, imv: false, vaso: 0, lactate: 3.1, map: 46, plt: 140, inr: 1.2, ddimer: 1.1, fib: 260, gcs: 15, pupilsFixed: false };
const PHX_PRESETS: { name: string; v: PhoenixInput }[] = [
  { name: 'Toddler, pneumonia on HFNC', v: PHX_DEFAULT },
  { name: 'Infant, fluid-refractory shock', v: { age: '1to11m', oxMode: 'sf', ratio: 260, support: true, imv: false, vaso: 1, lactate: 6.2, map: 33, plt: 88, inr: 1.6, ddimer: 3.2, fib: 150, gcs: 12, pupilsFixed: false } },
  { name: 'Teen, meningococcemia, intubated', v: { age: '12to17y', oxMode: 'pf', ratio: 150, support: true, imv: true, vaso: 2, lactate: 11.5, map: 40, plt: 45, inr: 2.1, ddimer: 8, fib: 80, gcs: 8, pupilsFixed: false } },
  { name: 'School-age UTI, well', v: { age: '5to12y', oxMode: 'sf', ratio: 470, support: false, imv: false, vaso: 0, lactate: 1.4, map: 70, plt: 260, inr: 1.0, ddimer: 0.4, fib: 300, gcs: 15, pupilsFixed: false } },
];

function MapGauge({ age, map }: { age: AgeBand; map: number }) {
  const b = PHOENIX_MAP[age];
  const X = (v: number) => 10 + (Math.min(Math.max(v, 0), 100) / 100) * 300;
  return (
    <svg viewBox="0 0 320 50" className="h-auto w-full" role="img" aria-label={`MAP ${map} mm Hg; 2 points below ${b.two}, 1 point ${b.two} to ${b.one} for ${b.label}`}>
      <rect x={X(0)} y="12" width={X(b.two) - X(0)} height="14" fill="hsl(0 70% 50%)" fillOpacity="0.55" />
      <rect x={X(b.two)} y="12" width={X(b.one + 1) - X(b.two)} height="14" fill="hsl(38 90% 50%)" fillOpacity="0.55" />
      <rect x={X(b.one + 1)} y="12" width={X(100) - X(b.one + 1)} height="14" fill="hsl(140 60% 45%)" fillOpacity="0.35" />
      <text x={(X(0) + X(b.two)) / 2} y="23" fontSize="9" textAnchor="middle" fill="currentColor">2 pts</text>
      <text x={(X(b.two) + X(b.one + 1)) / 2} y="23" fontSize="9" textAnchor="middle" fill="currentColor">1 pt</text>
      <text x={X(b.two)} y="40" fontSize="9" textAnchor="middle" fill="currentColor">{b.two}</text>
      <text x={X(b.one + 1)} y="40" fontSize="9" textAnchor="middle" fill="currentColor">{b.one + 1}</text>
      <polygon points={`${X(map)},10 ${X(map) - 5},2 ${X(map) + 5},2`} fill="currentColor" />
      <line x1={X(map)} x2={X(map)} y1="10" y2="28" stroke="currentColor" strokeWidth="2" />
      <text x="310" y="48" fontSize="9" textAnchor="end" fill="currentColor">MAP, mm Hg (0–100)</text>
    </svg>
  );
}

function Phoenix() {
  const [p, setP] = useState<PhoenixInput>(PHX_DEFAULT);
  const set = <K extends keyof PhoenixInput>(k: K) => (v: PhoenixInput[K]) => setP((s) => ({ ...s, [k]: v }));
  const r = phoenix(p);
  const tone: Tone = r.shock ? 'stop' : r.sepsis ? 'warn' : 'ok';
  return (
    <Frame id="phoenix" title="Phoenix Sepsis Score (children <18 y)" sub="Suspected infection + score ≥2 = sepsis; sepsis with ≥1 cardiovascular point = septic shock." src={['cr-phoenix', 'cr-phoenix-dev']}>
      <Presets list={PHX_PRESETS} onPick={setP} />
      <Segmented value={p.age} onChange={set('age')} label="Age (not corrected for prematurity)" options={(Object.keys(PHOENIX_MAP) as AgeBand[]).map((k) => ({ v: k, l: PHOENIX_MAP[k].label }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Respiratory (0–3)</legend>
            <Segmented value={p.oxMode} onChange={set('oxMode')} options={[{ v: 'pf', l: 'PaO₂:FiO₂' }, { v: 'sf', l: 'SpO₂:FiO₂ (SpO₂ ≤97%)' }]} />
            <Slider label={p.oxMode === 'pf' ? 'PaO₂:FiO₂' : 'SpO₂:FiO₂'} value={p.ratio} min={50} max={500} step={5} onChange={set('ratio')} hint={p.oxMode === 'pf' ? 'Cut-offs 400 / 200 / 100' : 'Cut-offs 292 / 220 / 148'} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Toggle label="Any respiratory support" hint="O₂, HFNC, NIV" on={p.support} onChange={set('support')} />
              <Toggle label="Invasive ventilation" on={p.imv} onChange={set('imv')} />
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cardiovascular (0–6)</legend>
            <Segmented value={String(p.vaso) as '0' | '1' | '2'} onChange={(v) => set('vaso')(Number(v) as 0 | 1 | 2)} label="Vasoactive infusions" options={[{ v: '0', l: 'None' }, { v: '1', l: 'One (1 pt)' }, { v: '2', l: '≥2 (2 pts)' }]} />
            <Slider label="Lactate" value={p.lactate} min={0} max={15} step={0.1} unit=" mmol/L" onChange={set('lactate')} hint="5–10.9 = 1 pt; ≥11 = 2 pts" />
            <Slider label="Mean arterial pressure" value={p.map} min={10} max={100} onChange={set('map')} unit=" mm Hg" />
            <MapGauge age={p.age} map={p.map} />
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coagulation (1 pt each, max 2)</legend>
            <Num label="Platelets" value={p.plt} onChange={set('plt')} unit="×10³/µL" hint="<100" />
            <Num label="INR" value={p.inr} onChange={set('inr')} step={0.1} hint=">1.3" />
            <Num label="D-dimer" value={p.ddimer} onChange={set('ddimer')} step={0.1} unit="mg/L FEU" hint=">2" />
            <Num label="Fibrinogen" value={p.fib} onChange={set('fib')} unit="mg/dL" hint="<100" />
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Neurologic (0–2)</legend>
            <Slider label="Glasgow Coma Scale" value={p.gcs} min={3} max={15} onChange={set('gcs')} hint="≤10 = 1 pt" />
            <Toggle label="Both pupils fixed" hint="2 pts" on={p.pupilsFixed} onChange={set('pupilsFixed')} />
          </fieldset>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <OrganBars rows={[{ label: 'Respiratory', pts: r.resp, max: 3 }, { label: 'Cardiovascular', pts: r.cv, max: 6 }, { label: 'Coagulation', pts: r.coag, max: 2 }, { label: 'Neurologic', pts: r.neuro, max: 2 }]} />
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Phoenix total" value={r.total} />
            <Stat label="CV points" value={r.cv} tone={r.cv >= 1 ? 'hsl(0 70% 50%)' : undefined} />
            <Stat label="Max possible" value={13} />
          </div>
          <div className="rounded-xl bg-muted/50 p-3 text-xs">
            CV detail: vasoactives {r.parts.vasoPts} + lactate {r.parts.lacPts} + MAP {r.parts.mapPts} (for {PHOENIX_MAP[p.age].label}: 2 pts &lt;{PHOENIX_MAP[p.age].two}, 1 pt {PHOENIX_MAP[p.age].two}–{PHOENIX_MAP[p.age].one}). Coagulation: {['platelets', 'INR', 'D-dimer', 'fibrinogen'].filter((_, k) => r.coagItems[k]).join(', ') || 'none abnormal'}.
          </div>
          <Verdict tone={tone} title={r.shock ? 'Septic shock (if infection suspected)' : r.sepsis ? 'Sepsis (if infection suspected)' : `Score ${r.total}: below the sepsis threshold`}>
            {r.shock
              ? 'Score ≥2 with cardiovascular dysfunction. Mortality in the derivation data was 10.8% (higher-resource) and 33.5% (lower-resource). Antibiotics ideally within 1 h; 10–20 mL/kg boluses guided by reassessment.'
              : r.sepsis
                ? 'Score ≥2 in respiratory, coagulation or neurologic systems: potentially life-threatening organ dysfunction. Mortality 7.1% (higher-resource) and 28.5% (lower-resource).'
                : 'Phoenix is not an early screening tool. A child can still have serious infection and evolving shock: keep reassessing perfusion, mental status and lactate.'}
          </Verdict>
          <p className="text-xs text-muted-foreground">
            <b>2005 IPSCC, for contrast:</b> sepsis was SIRS (≥2 age-adjusted criteria, one being abnormal temperature or leukocyte count) plus suspected infection, with a separate "severe sepsis" tier. Phoenix drops SIRS and "severe sepsis" and defines sepsis by organ dysfunction. Missing values score 0; Phoenix excludes birth hospitalizations and postconceptional age &lt;37 weeks.
          </p>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════ AAP 2021 febrile infant pathway */
const IM_HELP = 'Abnormal inflammatory marker: procalcitonin >0.5 ng/mL, CRP >20 mg/L (2.0 mg/dL), ANC >4,000/mm³ (>5,200 if procalcitonin unavailable), or temperature >38.5 °C.';
const FI_SRC = ['cr-aap-fi2021'];
const FI_NODES: Record<string, TreeNode> = {
  start: {
    q: 'Does the infant fit the guideline: well-appearing, born ≥37 weeks, 8–60 days old, temperature ≥38.0 °C?',
    help: 'Exclusions include ill appearance, prematurity, the first week of life, focal bacterial infection, clinical bronchiolitis and high suspicion of HSV (vesicles).',
    options: [
      { label: 'Yes', next: 'age' },
      { label: 'No: ill-appearing', result: { tone: 'stop', title: 'Treat as possible sepsis, outside this pathway', body: 'Full evaluation (blood, urine and CSF cultures), immediate empirical parenteral antibiotics, resuscitation and admission. Apply Phoenix criteria to judge organ dysfunction.', src: ['cr-aap-fi2021', 'cr-phoenix'] } },
      { label: 'No: 0–7 days old or preterm', result: { tone: 'info', title: 'Outside this guideline', body: 'Newborns in the birth hospitalization are assessed for early-onset sepsis with the AAP 2018 clinical reports (≥35 0/7 and ≤34 6/7 weeks), which support categorical risk, multivariate risk (the Neonatal Early-Onset Sepsis Calculator) or enhanced clinical observation.', src: ['cr-eos35', 'cr-eos34'] } },
    ],
  },
  age: {
    q: 'Age band?',
    options: [
      { label: '8–21 days', result: { tone: 'stop', title: '8–21 days: full evaluation, treat, admit', body: (<ul className="list-disc space-y-0.5 pl-4"><li>Catheter or suprapubic urine for UA and culture; blood culture (should).</li><li>CSF for analysis and culture (strong).</li><li>Inflammatory markers optional (may).</li><li>Start parenteral antibiotics (strong) and admit.</li><li>Example regimen from a hospital pathway: ampicillin + ceftazidime; add acyclovir when HSV risk factors are present.</li></ul>), src: ['cr-aap-fi2021', 'cr-cmn-fever'] } },
      { label: '22–28 days', next: 'im22' },
      { label: '29–60 days', next: 'im29' },
    ],
  },
  im22: {
    q: 'Urinalysis, blood culture and inflammatory markers sent. Any inflammatory marker abnormal?',
    help: IM_HELP,
    options: [
      { label: 'Yes, at least one abnormal', result: { tone: 'stop', title: '22–28 days, abnormal IM: LP, admit, antibiotics', body: 'Obtain CSF (should). Admit. Start parenteral antibiotics: strong if CSF suggests meningitis or UA is positive; otherwise "may" with an abnormal IM, and most teams treat. Use meningitic doses when CSF is abnormal.', src: FI_SRC } },
      { label: 'No, all normal', next: 'ua22' },
    ],
  },
  ua22: {
    q: 'Urinalysis result?',
    help: 'Positive: leukocyte esterase, nitrite or pyuria.',
    options: [
      { label: 'Positive', result: { tone: 'warn', title: '22–28 days, UTI likely', body: 'Admit and start parenteral antibiotics (strong). CSF may be obtained. Send urine culture.', src: FI_SRC } },
      { label: 'Negative', next: 'csf22' },
    ],
  },
  csf22: {
    q: 'Lumbar puncture (optional when UA and IMs are normal)?',
    options: [
      { label: 'Done: CSF normal or enterovirus-positive', result: { tone: 'ok', title: 'May manage at home', body: 'Home is an option with normal UA, IMs and CSF, completed teaching and follow-up within 24 h. If managed at home, the guideline says to give a parenteral antimicrobial even when everything is reassuring (C, moderate). Admission with observation is the alternative.', src: FI_SRC } },
      { label: 'Done: CSF abnormal', result: { tone: 'stop', title: 'Possible meningitis', body: 'Admit and start parenteral antibiotics at meningitic doses (strong).', src: FI_SRC } },
      { label: 'Not done or uninterpretable', result: { tone: 'warn', title: 'Admit', body: 'Admit when CSF is not obtained or is uninterpretable (B, weak). Parenteral antibiotics may be given; if given without CSF, later meningitis cannot be excluded on CSF alone.', src: FI_SRC } },
    ],
  },
  im29: {
    q: 'Urinalysis, blood culture and inflammatory markers sent. Any inflammatory marker abnormal?',
    help: IM_HELP,
    options: [
      { label: 'Yes, at least one abnormal', result: { tone: 'warn', title: '29–60 days, abnormal IM: shared decision', body: 'May obtain CSF (C, weak). May give parenteral antibiotics (B, moderate) and may hospitalize (B, moderate). Admit if CSF is abnormal (A, strong).', src: FI_SRC } },
      { label: 'No, all normal', next: 'ua29' },
    ],
  },
  ua29: {
    q: 'Urinalysis result?',
    help: 'Positive: leukocyte esterase, nitrite or pyuria.',
    options: [
      { label: 'Positive', result: { tone: 'warn', title: '29–60 days, UTI with normal IMs', body: 'CSF need not be obtained. Start oral antibiotics (B, strong) if CSF is normal or not obtained. Send urine culture; discharge or continue home care when blood and CSF cultures are negative.', src: FI_SRC } },
      { label: 'Negative', result: { tone: 'ok', title: '29–60 days, low risk: home', body: 'CSF need not be obtained (B, moderate). No antibiotics. Manage at home with teaching and follow-up within 24 h (should).', src: FI_SRC } },
    ],
  },
};
function FebrileInfant() {
  return <Tree id="febrile-infant" title="Febrile infant 8–60 days (AAP 2021)" sub="Well-appearing term infants with fever ≥38.0 °C. Tap to walk the age-banded pathway." src={['cr-aap-fi2021']} start="start" nodes={FI_NODES} />;
}

/* ═════════════ DKA / HHS classifier */
const DKA_DEFAULT: CrisisInput = { population: 'adult', glucose: 520, pH: 6.95, hco3: 6, bhb: 7.2, na: 131, knownDiabetes: true, sglt2: false, mentation: 'drowsy' };
const DKA_PRESETS: { name: string; v: CrisisInput }[] = [
  { name: 'Adult T1D, severe DKA', v: DKA_DEFAULT },
  { name: 'SGLT2 inhibitor, glucose 180', v: { population: 'adult', glucose: 180, pH: 7.18, hco3: 11, bhb: 5.1, na: 137, knownDiabetes: true, sglt2: true, mentation: 'alert' } },
  { name: 'Older adult HHS', v: { population: 'adult', glucose: 980, pH: 7.36, hco3: 22, bhb: 0.8, na: 148, knownDiabetes: true, sglt2: false, mentation: 'drowsy' } },
  { name: 'DKA + HHS overlap', v: { population: 'adult', glucose: 850, pH: 7.22, hco3: 14, bhb: 4.0, na: 142, knownDiabetes: true, sglt2: false, mentation: 'drowsy' } },
  { name: 'Child, new-onset DKA', v: { population: 'child', glucose: 450, pH: 7.15, hco3: 8, bhb: 5.5, na: 134, knownDiabetes: false, sglt2: false, mentation: 'alert' } },
];
function PhScale({ pH, child }: { pH: number; child: boolean }) {
  const lo = 6.8, hi = 7.45;
  const X = (v: number) => 10 + ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * 300;
  const bands = child
    ? [{ a: lo, b: 7.1, l: 'severe', h: 0 }, { a: 7.1, b: 7.2, l: 'moderate', h: 25 }, { a: 7.2, b: 7.3, l: 'mild', h: 48 }]
    : [{ a: lo, b: 7.0, l: 'severe', h: 0 }, { a: 7.0, b: 7.25, l: 'moderate', h: 25 }, { a: 7.25, b: 7.3, l: 'mild', h: 48 }];
  return (
    <svg viewBox="0 0 320 50" className="h-auto w-full" role="img" aria-label={`pH ${pH.toFixed(2)} on the ${child ? 'ISPAD' : 'adult 2024'} severity scale`}>
      {bands.map((b) => (
        <g key={b.l}>
          <rect x={X(b.a)} y="12" width={X(b.b) - X(b.a)} height="14" fill={`hsl(${b.h} 80% 50%)`} fillOpacity="0.5" />
          <text x={(X(b.a) + X(b.b)) / 2} y="23" fontSize="8" textAnchor="middle" fill="currentColor">{b.l}</text>
        </g>
      ))}
      <rect x={X(7.3)} y="12" width={X(hi) - X(7.3)} height="14" fill="hsl(140 60% 45%)" fillOpacity="0.3" />
      {[6.9, 7.0, 7.1, 7.2, 7.3, 7.4].map((t) => <text key={t} x={X(t)} y="40" fontSize="9" textAnchor="middle" fill="currentColor">{t.toFixed(1)}</text>)}
      <polygon points={`${X(pH)},10 ${X(pH) - 5},2 ${X(pH) + 5},2`} fill="currentColor" />
      <line x1={X(pH)} x2={X(pH)} y1="10" y2="28" stroke="currentColor" strokeWidth="2" />
      <text x="310" y="49" fontSize="8" textAnchor="end" fill="currentColor">pH bands; HCO₃ and {child ? '' : 'BHB/mental status '}can upgrade severity</text>
    </svg>
  );
}
function DkaClassify() {
  const [x, setX] = useState<CrisisInput>(DKA_DEFAULT);
  const set = <K extends keyof CrisisInput>(k: K) => (v: CrisisInput[K]) => setX((s) => ({ ...s, [k]: v }));
  const r = classifyCrisis(x);
  const child = x.population === 'child';
  const tone: Tone = r.dka || r.hhs ? (r.severity === 'severe' || r.overlap || r.hhs ? 'stop' : 'warn') : 'ok';
  const next: string[] = [];
  if (r.dka && !child) {
    next.push('Fluids: balanced crystalloid (or 0.9% saline) 500–1,000 mL/h for the first 2–4 h; smaller boluses in older adults or with heart/kidney failure.');
    next.push('Potassium first: if K <3.5 mmol/L give 10 mmol/h and delay insulin until K >3.5; start K once below 5.0, aiming for 4–5.');
    next.push(r.severity === 'severe' || r.overlap ? 'IV insulin fixed rate 0.1 U/kg/h (a 0.1 U/kg bolus only if infusion start is delayed).' : 'Mild or uncomplicated moderate DKA: subcutaneous rapid-acting analog every 1–2 h is an option; otherwise IV 0.1 U/kg/h.');
    next.push('Add 5–10% dextrose when glucose <250 mg/dL and keep insulin running until ketones clear.');
    next.push('Resolved: BHB <0.6 mmol/L and venous pH ≥7.3 or HCO₃ ≥18. Give basal insulin 1–2 h before stopping the drip. Bicarbonate only if pH <7.0.');
  } else if (r.dka && child) {
    next.push('Fluids: 0.9% saline 10–20 mL/kg over 20–30 min (20 mL/kg if poor perfusion); then deficit (5–10%) plus maintenance over 24–48 h.');
    next.push('Insulin 0.05–0.1 U/kg/h starting at least 1 h after fluids; no IV bolus. Potassium 40 mmol/L in fluids; defer insulin if K is low.');
    next.push('Add dextrose when glucose falls to about 250–300 mg/dL. Bicarbonate only for pH <6.9 with poor contractility or life-threatening hyperkalemia.');
    next.push('Watch for cerebral injury (0.5–0.9%): headache, slowing heart rate, rising BP, altered mentation. Treat at once with mannitol 0.5–1 g/kg or 3% saline 2.5–5 mL/kg over 10–15 min.');
  } else if (r.hhs) {
    next.push(child ? 'ISPAD HHS: initial bolus ≥20 mL/kg isotonic saline; insulin starts later and at a lower dose than in DKA.' : 'HHS: fluids first; insulin 0.05 U/kg/h (use 0.1 U/kg/h and treat as DKA if ketoacidosis coexists).');
    if (!child) next.push('Lower glucose no faster than 90–120 mg/dL/h, sodium ≤10 mmol/L in 24 h, osmolality 3–8 mOsm/kg/h. Resolved when osmolality <300, glucose <250, urine >0.5 mL/kg/h and mentation improves.');
  }
  return (
    <Frame id="dka-classify" title="DKA, HHS or both? Classifier" sub="Adults: 2024 ADA/EASD/JBDS/AACE/DTS consensus. Children: ISPAD 2022 (HHS pH per ISPAD 2026)." src={['cr-ada2024', 'cr-ispad2022', 'cr-ispad2026']}>
      <Presets list={DKA_PRESETS} onPick={setX} />
      <Segmented value={x.population} onChange={set('population')} options={[{ v: 'adult', l: 'Adult' }, { v: 'child', l: 'Child (ISPAD)' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Slider label="Glucose" value={x.glucose} min={60} max={1500} step={10} unit=" mg/dL" onChange={set('glucose')} hint={`${(x.glucose / 18).toFixed(1)} mmol/L`} />
          <Slider label="Venous pH" value={x.pH} min={6.8} max={7.45} step={0.01} onChange={set('pH')} />
          <Slider label="Bicarbonate" value={x.hco3} min={2} max={30} onChange={set('hco3')} unit=" mmol/L" />
          <Slider label="β-hydroxybutyrate" value={x.bhb} min={0} max={10} step={0.1} unit=" mmol/L" onChange={set('bhb')} />
          <Slider label="Sodium (measured)" value={x.na} min={115} max={170} onChange={set('na')} unit=" mmol/L" />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Known diabetes" on={x.knownDiabetes} onChange={set('knownDiabetes')} />
            <Toggle label="On an SGLT2 inhibitor" on={x.sglt2} onChange={set('sglt2')} />
          </div>
          {!child && <Segmented value={x.mentation} onChange={set('mentation')} label="Mental status" options={[{ v: 'alert', l: 'Alert' }, { v: 'drowsy', l: 'Drowsy' }, { v: 'stupor', l: 'Stupor/coma' }]} />}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <ul className="space-y-1">{r.checks.map((c) => <CheckRow key={c.label} ok={c.met}>{c.label}</CheckRow>)}</ul>
          <PhScale pH={x.pH} child={child} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Effective osmolality" value={`${r.osm.toFixed(0)}`} />
            <Stat label="Corrected Na (×1.6 / ×2.4)" value={`${corrNa(x.na, x.glucose, 1.6).toFixed(0)} / ${corrNa(x.na, x.glucose, 2.4).toFixed(0)}`} />
          </div>
          <Verdict tone={tone} title={r.label}>
            {r.euglycemic && 'Glucose <200 mg/dL with ketoacidosis. '}
            {r.euglycemic && x.sglt2 && 'SGLT2 inhibitors cause most euglycemic DKA: stop the drug, give dextrose with insulin from the start. '}
            {r.overlap && 'Both ketoacidosis and hyperosmolality: treat as DKA (insulin 0.1 U/kg/h) and lower osmolality slowly. '}
            {!r.dka && !r.hhs && x.bhb >= 1 && x.bhb < 3 && 'Ketosis without crisis criteria: look for starvation ketosis, alcoholic ketoacidosis or early DKA, and recheck. '}
            {r.dka && child && `ISPAD severity uses pH and HCO₃ only (mild pH <7.3 or HCO₃ <18; moderate <7.2 or <10; severe <7.1 or <5). `}
            {r.dka && !child && 'Adult severity (2024): mild pH >7.25–<7.30 or HCO₃ 15–18; moderate pH 7.0–7.25 or HCO₃ 10–<15; severe pH <7.0, HCO₃ <10, BHB >6.0 or stupor. '}
          </Verdict>
          {next.length > 0 && (
            <div className="rounded-xl border p-3">
              <div className="mb-1 text-sm font-semibold">Next steps</div>
              <ul className="list-disc space-y-1 pl-4 text-sm">{next.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════ Corrected sodium and osmolality with water-shift picture */
function NaOsm() {
  const [mode, setMode] = useState<'glu' | 'pseudo'>('glu');
  const [na, setNa] = useState(128);
  const [glu, setGlu] = useState(800);
  const [bun, setBun] = useState(30);
  const [etoh, setEtoh] = useState(0);
  const [useMeas, setUseMeas] = useState(false);
  const [meas, setMeas] = useState(330);
  const [solids, setSolids] = useState(18);
  const eff = effOsm(na, glu);
  const calc = calcOsm(na, glu, bun, etoh);
  const gap = osmGap(meas, calc);
  const c16 = corrNa(na, glu, 1.6);
  const c24 = corrNa(na, glu, 2.4);
  // Cell volume drawn relative to normal effective osmolality 285: water leaves cells as ECF tonicity rises.
  const cellR = Math.max(22, Math.min(46, 38 * Math.sqrt(285 / eff)));
  const shift = eff > 295 ? 'out' : eff < 275 ? 'in' : 'none';
  const dots = useMemo(() => Array.from({ length: Math.min(40, Math.round(glu / 40)) }, (_, k) => ({ x: 200 + ((k * 37) % 100), y: 40 + ((k * 53) % 100) })), [glu]);
  // Pseudohyponatremia: plasma water Na stays ~150 mmol/L of water; an indirect ISE assumes ~93% water.
  const indirect = 150.5 * (1 - solids / 100);
  return (
    <Frame id="na-osm" title="Corrected sodium, osmolality and where the water goes" sub="Glucose pulls water out of cells and dilutes sodium (translocational). Lipid or protein excess fakes a low sodium (pseudo)." src={['cr-katz1973', 'cr-hillier1999', 'cr-ada2024', 'cr-purssell2001', 'cr-aziz2023']}>
      <Segmented value={mode} onChange={setMode} options={[{ v: 'glu', l: 'Hyperglycemia: translocational' }, { v: 'pseudo', l: 'Pseudohyponatremia: lab artifact' }]} />
      {mode === 'glu' ? (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <Slider label="Measured sodium" value={na} min={115} max={165} onChange={setNa} unit=" mmol/L" />
            <Slider label="Glucose" value={glu} min={70} max={1500} step={10} onChange={setGlu} unit=" mg/dL" />
            <Slider label="BUN" value={bun} min={5} max={150} onChange={setBun} unit=" mg/dL" />
            <Slider label="Ethanol" value={etoh} min={0} max={400} step={5} onChange={setEtoh} unit=" mg/dL" />
            <Toggle label="I have a measured osmolality" on={useMeas} onChange={setUseMeas} />
            {useMeas && <Slider label="Measured osmolality" value={meas} min={250} max={450} onChange={setMeas} unit=" mOsm/kg" />}
          </div>
          <div className="min-w-0 space-y-3" aria-live="polite">
            <svg viewBox="0 0 320 180" className="h-auto w-full" role="img" aria-label={`Cell drawn ${shift === 'out' ? 'shrunken as water moves out' : shift === 'in' ? 'swollen as water moves in' : 'normal size'}; effective osmolality ${eff.toFixed(0)}`}>
              <rect x="4" y="20" width="312" height="150" rx="14" fill="hsl(200 70% 50%)" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.25" />
              <text x="250" y="14" fontSize="10" textAnchor="middle" fill="currentColor">Extracellular fluid (plasma)</text>
              <text x="80" y="14" fontSize="10" textAnchor="middle" fill="currentColor">Cell (ICF)</text>
              <circle cx="80" cy="95" r={cellR} fill="hsl(140 55% 45%)" fillOpacity="0.35" stroke="hsl(140 55% 40%)" strokeWidth="2" style={{ transition: 'r .4s' }} />
              <text x="80" y="99" fontSize="10" textAnchor="middle" fill="currentColor">H₂O</text>
              {dots.map((d, k) => <circle key={k} cx={d.x} cy={d.y} r="3" fill="hsl(35 90% 50%)" />)}
              <text x="250" y="160" fontSize="9" textAnchor="middle" fill="currentColor">● glucose (stays outside cells without insulin)</text>
              {shift !== 'none' && (
                <g>
                  <line x1={shift === 'out' ? 128 : 182} x2={shift === 'out' ? 182 : 128} y1="95" y2="95" stroke="hsl(210 80% 50%)" strokeWidth="4" markerEnd="url(#cr-arrow)" />
                  <text x="155" y="86" fontSize="9" textAnchor="middle" fill="currentColor">water {shift === 'out' ? 'out' : 'in'}</text>
                </g>
              )}
              <defs><marker id="cr-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="hsl(210 80% 50%)" /></marker></defs>
            </svg>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Corrected Na (Katz 1.6)" value={c16.toFixed(1)} />
              <Stat label="Corrected Na (Hillier 2.4)" value={c24.toFixed(1)} />
              <Stat label="Effective osm (2Na + glu/18)" value={eff.toFixed(0)} tone={eff > 300 ? 'hsl(0 70% 50%)' : undefined} />
              <Stat label="Calculated osm" value={calc.toFixed(0)} />
              {useMeas && <Stat label="Osmolar gap" value={gap.toFixed(0)} tone={gap > 10 ? 'hsl(0 70% 50%)' : undefined} />}
            </div>
            <Verdict tone={c16 > 145 ? 'stop' : eff > 300 ? 'warn' : 'info'} title={`Measured ${na} but corrected ${c16.toFixed(0)}–${c24.toFixed(0)} mmol/L`}>
              Every 100 mg/dL of glucose above 100 lowers measured Na by about 1.6 (Katz, theory) to 2.4 (Hillier, measured) mmol/L. As insulin brings glucose down, water re-enters cells, so measured Na should rise by the same amount; a corrected Na above 145 means a large free-water deficit (typical of HHS). BUN adds to total but not effective osmolality because urea crosses cell membranes.
              {useMeas && gap > 10 && ' Osmolar gap above about 10 mOsm/kg after counting ethanol: think methanol, ethylene glycol, isopropanol, propylene glycol, mannitol, or ketoacidosis/lactic acidosis/kidney failure.'}
            </Verdict>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <Slider label="Plasma solids (lipid + protein)" value={solids} min={7} max={30} onChange={setSolids} unit="%" hint="Normal about 7%. Raised by severe hypertriglyceridemia, paraproteins (myeloma), lipoprotein-X." />
            <svg viewBox="0 0 320 170" className="h-auto w-full" role="img" aria-label={`Plasma tube: ${solids}% solids`}>
              <rect x="110" y="10" width="100" height="150" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2" />
              <rect x="112" y={12} width="96" height={146 * (solids / 100)} rx="10" fill="hsl(45 90% 55%)" fillOpacity="0.7" />
              <rect x="112" y={12 + 146 * (solids / 100)} width="96" height={146 * (1 - solids / 100)} rx="10" fill="hsl(200 70% 55%)" fillOpacity="0.35" />
              <text x="160" y={12 + (146 * solids) / 200 + 4} fontSize="10" textAnchor="middle" fill="currentColor">solids {solids}%</text>
              <text x="160" y="110" fontSize="10" textAnchor="middle" fill="currentColor">plasma water</text>
              <text x="160" y="124" fontSize="10" textAnchor="middle" fill="currentColor">Na ≈150 mmol/L water</text>
              <text x="20" y="60" fontSize="10" fill="currentColor">Direct ISE</text>
              <text x="20" y="74" fontSize="12" fontWeight="700" fill="currentColor">≈140</text>
              <text x="230" y="60" fontSize="10" fill="currentColor">Indirect ISE</text>
              <text x="230" y="74" fontSize="12" fontWeight="700" fill={indirect < 135 ? 'hsl(0 70% 50%)' : 'currentColor'}>≈{indirect.toFixed(0)}</text>
            </svg>
          </div>
          <div className="min-w-0 space-y-3" aria-live="polite">
            <Verdict tone={indirect < 135 ? 'warn' : 'ok'} title={indirect < 135 ? `Pseudohyponatremia: indirect ISE ≈${indirect.toFixed(0)}` : 'No artifact at this solids level'}>
              Core-lab analyzers dilute the sample (indirect ion-selective electrode) and assume normal plasma water. Extra lipid or protein shrinks the water fraction, so the reported Na falls while the Na in plasma water, the blood-gas (direct ISE) Na and the measured osmolality stay normal. No water moves across cells and no treatment for the Na is needed; treating it can harm.
            </Verdict>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[300px] text-xs">
                <thead><tr className="text-left text-muted-foreground"><th className="p-1">Low measured Na with…</th><th className="p-1">Measured osm</th><th className="p-1">Mechanism</th></tr></thead>
                <tbody>
                  <tr className="border-t"><td className="p-1">Lipid/protein excess</td><td className="p-1">Normal</td><td className="p-1">Lab artifact (pseudo)</td></tr>
                  <tr className="border-t"><td className="p-1">Hyperglycemia, mannitol</td><td className="p-1">High</td><td className="p-1">Water shifts out of cells (translocational)</td></tr>
                  <tr className="border-t"><td className="p-1">Excess water (SIADH, etc.)</td><td className="p-1">Low</td><td className="p-1">True hypotonic hyponatremia</td></tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Model: plasma-water Na fixed at 150.5 mmol/L; indirect ISE ≈ 150.5 × water fraction. Illustrative.</p>
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ═════════════ Gap causes sorter */
const GAP_ITEMS = [
  { text: 'Ethylene glycol (antifreeze) ingestion', bucket: 'hagma', why: 'G of GOLD MARK: glycols. Metabolized to glycolate and oxalate; early on the osmolar gap is high, later the anion gap.' },
  { text: 'Watery diarrhea for 5 days', bucket: 'nagma', why: 'Stool bicarbonate loss with chloride retained: normal (hyperchloremic) gap. Urine anion gap is negative because the kidney excretes NH₄Cl appropriately.' },
  { text: 'Long-term acetaminophen use in an undernourished woman', bucket: 'hagma', why: 'O of GOLD MARK: 5-oxoproline (pyroglutamic acid) from glutathione depletion.' },
  { text: 'Recurrent vomiting from pyloric stenosis', bucket: 'alk-sr', why: 'Loss of HCl and volume: chloride-depleted alkalosis. Urine chloride is low; saline with potassium corrects it.' },
  { text: 'Septic shock with lactate 7 mmol/L', bucket: 'hagma', why: 'L of GOLD MARK: L-lactate from hypoperfusion.' },
  { text: '6 L of 0.9% saline resuscitation', bucket: 'nagma', why: 'Dilution and chloride load (saline has 154 mmol/L Cl): hyperchloremic normal-gap acidosis.' },
  { text: 'Primary hyperaldosteronism with hypertension', bucket: 'alk-sres', why: 'Mineralocorticoid excess drives H⁺ and K⁺ secretion. Volume is expanded, urine chloride is high and saline does not correct it.' },
  { text: 'Short-bowel syndrome after carbohydrate binge', bucket: 'hagma', why: 'D of GOLD MARK: D-lactate from colonic bacteria; the usual lactate assay misses it.' },
  { text: 'Acetazolamide for altitude sickness', bucket: 'nagma', why: 'Carbonic anhydrase inhibition causes renal bicarbonate wasting: normal gap.' },
  { text: 'Moonshine ingestion with visual blurring', bucket: 'hagma', why: 'M of GOLD MARK: methanol → formic acid. Check the osmolar gap.' },
  { text: 'Nasogastric suction after surgery', bucket: 'alk-sr', why: 'Same physiology as vomiting: acid and chloride lost from the stomach. Saline-responsive.' },
  { text: 'Gitelman syndrome', bucket: 'alk-sres', why: 'Thiazide-like salt wasting with high urine chloride, hypokalemia and hypomagnesemia. Saline-resistant.' },
  { text: 'Salicylate overdose with tinnitus', bucket: 'hagma', why: 'A of GOLD MARK: aspirin. Classic mixed picture: primary respiratory alkalosis plus high-gap acidosis.' },
  { text: 'Distal (type 1) renal tubular acidosis', bucket: 'nagma', why: 'The kidney cannot excrete acid: normal gap, positive urine anion gap, urine pH >5.5.' },
  { text: 'Loop diuretic stopped 2 weeks ago, still alkalotic', bucket: 'alk-sr', why: 'Remote diuretic use leaves a chloride-depleted, contracted state with low urine chloride once the drug is gone. During active use, urine chloride is high.' },
  { text: 'Missed insulin in type 1 diabetes, BHB 6 mmol/L', bucket: 'hagma', why: 'K of GOLD MARK: ketoacidosis.' },
  { text: 'Cushing syndrome from ectopic ACTH', bucket: 'alk-sres', why: 'Cortisol excess acts on mineralocorticoid receptors: hypokalemic alkalosis with hypertension, saline-resistant.' },
  { text: 'End-stage kidney disease, missed dialysis', bucket: 'hagma', why: 'R of GOLD MARK: renal failure retains sulfate, phosphate and urate anions.' },
];
function GapCauses() {
  return (
    <Sorter id="gap-causes" title="Sort the cause: gap acidosis, normal-gap acidosis or alkalosis" sub="High gap = added unmeasured acid (GOLD MARK). Normal gap = bicarbonate lost or chloride gained. Alkalosis splits by urine chloride: low (saline-responsive) or high (saline-resistant)." src={['cr-goldmark', 'cr-berend2014', 'cr-figge1998']}
      buckets={[
        { id: 'hagma', label: 'High anion gap acidosis', hue: 0, hint: 'GOLD MARK' },
        { id: 'nagma', label: 'Normal gap acidosis', hue: 200, hint: 'HCO₃ loss or Cl gain' },
        { id: 'alk-sr', label: 'Alkalosis, saline-responsive', hue: 140, hint: 'Low urine Cl' },
        { id: 'alk-sres', label: 'Alkalosis, saline-resistant', hue: 280, hint: 'High urine Cl' },
      ]}
      items={GAP_ITEMS} />
  );
}

export const TOOLS_CRITICAL: Record<string, () => ReactElement> = {
  'sofa': () => <Sofa />,
  'shock-types': () => <ShockTypes />,
  'phoenix': () => <Phoenix />,
  'febrile-infant': () => <FebrileInfant />,
  'dka-classify': () => <DkaClassify />,
  'na-osm': () => <NaOsm />,
  'gap-causes': () => <GapCauses />,
};
