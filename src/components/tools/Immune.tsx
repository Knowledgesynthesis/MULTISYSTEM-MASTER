/* eslint-disable react-refresh/only-export-components -- the tool registry lives with its components by design */
import { Fragment, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { create } from 'zustand';
import { Check, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import {
  AAV_ITEMS, AAV_THRESH, GCA_ITEMS, RA_JOINT_PTS, RA_SERO_PTS, SLE_DOMAINS, SLE_ITEMS,
  aavScores, gcaScore, kdDoses, kdPathway, miscClassify, raJointCategory, raScore, seroClass, sleScore, zCategory,
  type KdOutcome, type MiscOutcome, type RaJoints, type RaSero, type ZCat,
} from '@/lib/clinical/immune';

/* ───────────── shared bits */
function Num({ label, value, onChange, step = 1, min, max, unit }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string;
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
    </label>
  );
}

/** Tick button with a weight badge. */
function Tick({ on, onClick, label, pts, muted, hint }: { on: boolean; onClick: () => void; label: ReactNode; pts?: string; muted?: boolean; hint?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={hint}
      className={cn(
        'flex w-full min-w-0 items-start gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition',
        on ? 'border-primary bg-primary/10' : 'hover:bg-muted',
        on && muted && 'opacity-60',
      )}
    >
      <span className={cn('mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}>
        {on && <Check className="h-3 w-3" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn(on && muted && 'line-through')}>{label}</span>
        {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
      </span>
      {pts && <span className="shrink-0 rounded bg-muted px-1.5 text-xs font-semibold tabular-nums">{pts}</span>}
    </button>
  );
}

/** Points bar with a threshold line. */
function PointsBar({ value, max, threshold, min = 0, label }: { value: number; max: number; threshold: number; min?: number; label: string }) {
  const W = 300;
  const x = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * W;
  const ok = value >= threshold;
  return (
    <svg viewBox={`0 0 ${W} 34`} className="h-auto w-full" role="img" aria-label={`${label}: ${value} of threshold ${threshold}`}>
      <rect x={0} y={6} width={W} height={14} rx={7} className="fill-muted" />
      {min < 0 && <line x1={x(0)} x2={x(0)} y1={4} y2={22} stroke="currentColor" strokeOpacity={0.35} />}
      <rect x={min < 0 ? Math.min(x(0), x(value)) : 0} y={6} width={min < 0 ? Math.abs(x(value) - x(0)) : x(value)} height={14} rx={7} fill={ok ? 'hsl(150 60% 42%)' : 'hsl(30 85% 52%)'} />
      <line x1={x(threshold)} x2={x(threshold)} y1={2} y2={24} stroke="hsl(var(--foreground))" strokeWidth={2} strokeDasharray="3 2" />
      <text x={x(threshold)} y={33} textAnchor="middle" fontSize={9} fill="currentColor">≥{threshold}</text>
      <text x={2} y={33} fontSize={9} fill="currentColor" opacity={0.6}>{min}</text>
      <text x={W - 2} y={33} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>{max}</text>
    </svg>
  );
}

function Presets<T>({ items, onPick }: { items: { label: string; v: T }[]; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((p) => (
        <Button key={p.label} variant="soft" className="px-3 py-1 text-xs" onClick={() => onPick(p.v)}>{p.label}</Button>
      ))}
    </div>
  );
}

const toggleIn = (arr: string[], id: string) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

/* ═════════════ 1. SLE 2019 calculator */
const SLE_PRESETS: { label: string; v: { ana: boolean; t: string[] } }[] = [
  { label: 'Nephritis', v: { ana: true, t: ['ln34', 'c3andc4', 'dsdna'] } },
  { label: 'Skin + joints', v: { ana: true, t: ['acle', 'ulcers', 'joint', 'c3orc4', 'dsdna'] } },
  { label: 'Serology only', v: { ana: true, t: ['dsdna', 'sm', 'c3andc4', 'apl'] } },
  { label: 'ANA negative', v: { ana: false, t: ['acle', 'joint', 'pericarditis', 'dsdna'] } },
];

function SleCriteria() {
  const [ana, setAna] = useState(true);
  const [t, setT] = useState<string[]>(['acle', 'ulcers', 'joint', 'c3orc4', 'dsdna']);
  const r = sleScore(ana, t);
  const tone: Tone = r.classified ? 'ok' : !ana ? 'stop' : 'warn';
  return (
    <Frame id="sle-criteria" title="2019 EULAR/ACR SLE classification" sub="Tick what is present and not better explained by another cause. Only the highest item in each domain counts." src={['im-aringer2019', 'im-msd-sle']}>
      <div className="space-y-3">
        <Presets items={SLE_PRESETS} onPick={(p) => { setAna(p.ana); setT(p.t); }} />
        <Toggle label="Entry: ANA ≥1:80 on HEp-2 cells (ever)" on={ana} onChange={setAna} hint="A gate, not a point. Without it, stop." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-2">Domain</th><th className="py-1">Items (weight)</th><th className="py-1 pl-2 text-right">Counts</th></tr></thead>
            <tbody>
              {SLE_DOMAINS.map((d) => {
                const items = SLE_ITEMS.filter((i) => i.domain === d);
                const counted = r.counted[d];
                const w = counted ? SLE_ITEMS.find((i) => i.id === counted)?.weight ?? 0 : 0;
                return (
                  <tr key={d} className="border-t align-top">
                    <td className="py-1.5 pr-2 text-xs font-medium">{d}<span className="block text-[10px] font-normal text-muted-foreground">{items[0].clinical ? 'clinical' : 'immunologic'}</span></td>
                    <td className="space-y-1 py-1.5">
                      {items.map((i) => (
                        <Tick key={i.id} on={t.includes(i.id)} onClick={() => setT(toggleIn(t, i.id))} label={i.label} pts={`${i.weight}`} hint={i.def} muted={t.includes(i.id) && counted !== i.id} />
                      ))}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-semibold tabular-nums">{w || '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Total" value={r.total} />
          <Stat label="Clinical item" value={r.hasClinical ? 'yes' : 'no'} />
          <Stat label="ANA gate" value={ana ? 'met' : 'not met'} />
        </div>
        <PointsBar value={r.total} max={Math.max(30, r.total)} threshold={10} label="SLE points" />
        <Verdict tone={tone} title={r.classified ? `Classified as SLE (${r.total} points)` : !ana ? 'Cannot be classified: ANA entry criterion not met' : !r.hasClinical && r.total >= 10 ? `${r.total} points but no clinical item: not classified` : `${r.total} points: below 10, not classified`}>
          Struck-through ticks sit in a domain where a heavier item already counts. Classification needs ANA ≥1:80, ≥10 points and at least one clinical item. In the validation cohort the criteria had 96.1% sensitivity and 93.4% specificity. They classify patients for research; a clinician can still diagnose SLE below 10 points.
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 2. Autoantibody explorer + quiz */
interface Ab { id: string; name: string; assoc: string; perf?: string; tracks: string; clue: string; src: string[] }
const ABS: Ab[] = [
  { id: 'ana', name: 'ANA (HEp-2)', assoc: 'Entry gate for SLE classification at ≥1:80. Also positive in other connective tissue diseases and in healthy people.', perf: '97.8% sensitive for SLE at ≥1:80; low specificity', tracks: 'No: titer does not track activity; do not repeat to monitor.', clue: 'The 2019 SLE criteria use it only as an entry gate at ≥1:80.', src: ['im-aringer2019'] },
  { id: 'dsdna', name: 'Anti-dsDNA', assoc: 'SLE (6 points, assay ≥90% specific). Usually absent in drug-induced lupus except with TNF inhibitors.', tracks: 'Yes: rising titer with falling C3/C4 signals activity, especially nephritis.', clue: 'Rising titer with falling C3 and C4 warns of a lupus nephritis flare.', src: ['im-aringer2019', 'im-dil'] },
  { id: 'sm', name: 'Anti-Sm', assoc: 'SLE (6 points). Highly specific, shares a domain with anti-dsDNA so only one counts.', tracks: 'No.', clue: 'Highly specific for SLE but shares a criteria domain with anti-dsDNA.', src: ['im-aringer2019'] },
  { id: 'ro', name: 'Anti-Ro/SSA', assoc: "Sjögren (3 points, 2016 criteria); maternal antibody causes neonatal lupus and congenital heart block (~2% first exposed pregnancy, ~18% recurrence).", tracks: 'No. Drives fetal echo surveillance at 16-26 weeks.', clue: 'Maternal antibody that crosses the placenta and causes congenital heart block.', src: ['im-ss2016', 'im-acr-repro2020'] },
  { id: 'la', name: 'Anti-La/SSB', assoc: 'Often with anti-Ro. In the 2016 Sjögren criteria anti-La alone no longer counts.', tracks: 'No.', clue: 'Alone it no longer counts in the 2016 Sjögren criteria.', src: ['im-ss2016'] },
  { id: 'rnp', name: 'Anti-U1-RNP', assoc: 'Defines mixed connective tissue disease (high titer). Pulmonary arterial hypertension is a major cause of death.', tracks: 'No.', clue: 'High titer defines an overlap disease whose main killer is pulmonary arterial hypertension.', src: ['im-mctd'] },
  { id: 'histone', name: 'Anti-histone', assoc: 'Drug-induced lupus: >95% with hydralazine or procainamide.', tracks: 'Falls after the drug is stopped.', clue: 'Positive in >95% of hydralazine- or procainamide-induced lupus.', src: ['im-dil'] },
  { id: 'centromere', name: 'Anticentromere', assoc: 'Systemic sclerosis: 3 points in 2013 criteria (one of three SSc antibodies; ≥9 classifies).', tracks: 'No.', clue: 'One of three SSc antibodies worth 3 points; the pattern on HEp-2 is discrete speckles.', src: ['im-ssc2013'] },
  { id: 'scl70', name: 'Anti-Scl-70 (topoisomerase I)', assoc: 'Systemic sclerosis: 3 points in 2013 criteria.', tracks: 'No.', clue: 'SSc antibody named after the enzyme topoisomerase I.', src: ['im-ssc2013'] },
  { id: 'rnap', name: 'Anti-RNA polymerase III', assoc: 'Systemic sclerosis: 3 points in 2013 criteria.', tracks: 'No.', clue: 'SSc antibody against an RNA polymerase, added in the 2013 criteria.', src: ['im-ssc2013'] },
  { id: 'jo1', name: 'Anti-Jo-1', assoc: 'Idiopathic inflammatory myopathy: the only autoantibody in the 2017 EULAR/ACR criteria (3.9 points without biopsy, 3.8 with).', tracks: 'No.', clue: 'The only autoantibody in the 2017 myositis criteria.', src: ['im-iim2017'] },
  { id: 'ccp', name: 'Anti-CCP (ACPA)', assoc: 'Rheumatoid arthritis. High-positive (>3×ULN) scores 3 in 2010 criteria; predicts erosions.', perf: 'Sensitivity 67%, specificity 95%', tracks: 'No.', clue: 'RA antibody with 95% specificity that predicts erosive disease.', src: ['im-nishimura', 'im-aletaha2010'] },
  { id: 'rf', name: 'Rheumatoid factor (IgM)', assoc: 'Rheumatoid arthritis; also mixed cryoglobulinemia (IgM with RF activity), Sjögren and chronic infection.', perf: 'Sensitivity 69%, specificity 85% for RA', tracks: 'No.', clue: 'IgM with this activity forms mixed cryoglobulins in HCV.', src: ['im-nishimura', 'im-cryo'] },
  { id: 'pr3', name: 'PR3-ANCA (cANCA)', assoc: 'Granulomatosis with polyangiitis: +5 GPA, −1 MPA, −3 EGPA in 2022 criteria.', tracks: 'Not reliably; treat by clinical activity.', clue: 'Worth +5 toward GPA and −3 toward EGPA.', src: ['im-gpa2022', 'im-mpa2022', 'im-egpa2022'] },
  { id: 'mpo', name: 'MPO-ANCA (pANCA)', assoc: 'Microscopic polyangiitis: +6 MPA, −1 GPA in 2022 criteria.', tracks: 'Not reliably; treat by clinical activity.', clue: 'Worth +6 toward MPA, the heaviest single item in that score.', src: ['im-mpa2022', 'im-gpa2022'] },
  { id: 'gbm', name: 'Anti-GBM', assoc: 'Anti-GBM disease: linear IgG on glomerular (± alveolar) basement membrane. 30-40% are also ANCA-positive.', tracks: 'Yes: plasma exchange continues until antibody is suppressed.', clue: 'Linear IgG along the basement membrane; plasma exchange continues until it is gone.', src: ['im-antigbm', 'im-chcc2012'] },
  { id: 'apl', name: 'Antiphospholipid (LA, aCL, anti-β2GPI)', assoc: 'APS (2023 lab domain up to 7 points; persistent LA 5) and SLE (2 points).', tracks: 'Persistence (≥12 weeks) matters, not activity.', clue: 'A single positive lupus anticoagulant scores 1; persistent scores 5.', src: ['im-aps2023', 'im-aringer2019'] },
  { id: 'cryo', name: 'Cryoglobulins', assoc: 'Mixed cryoglobulinemic vasculitis: purpura, weakness, arthralgia, neuropathy, MPGN; HCV in 70% to nearly 100%.', tracks: 'Partly; C4 stays low or undetectable.', clue: 'Proteins that precipitate in the cold, with very low C4 and near-normal C3.', src: ['im-cryo'] },
];

function seeded(n: number) { let s = n * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

function AutoAb() {
  const [mode, setMode] = useState<'explore' | 'quiz'>('explore');
  const [sel, setSel] = useState('dsdna');
  const [round, setRound] = useState(1);
  const [pick, setPick] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, done: 0 });
  const q = useMemo(() => {
    const rnd = seeded(round);
    const target = ABS[Math.floor(rnd() * ABS.length)];
    const others = ABS.filter((a) => a.id !== target.id).sort(() => rnd() - 0.5).slice(0, 3);
    const choices = [target, ...others].sort(() => rnd() - 0.5);
    return { target, choices };
  }, [round]);
  const a = ABS.find((x) => x.id === sel) ?? ABS[0];
  return (
    <Frame id="autoab" title="Autoantibody map" sub="Tap an antibody for its disease, weight in criteria, test performance where sourced, and whether it tracks activity." src={['im-aringer2019', 'im-nishimura', 'im-ssc2013', 'im-iim2017', 'im-ss2016']}>
      <div className="space-y-3">
        <Segmented value={mode} onChange={(v) => { setMode(v); setPick(null); }} options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz' }]} label="Mode" />
        {mode === 'explore' ? (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Antibodies">
              {ABS.map((x) => (
                <button key={x.id} type="button" aria-pressed={sel === x.id} onClick={() => setSel(x.id)} className={cn('rounded-full border px-2.5 py-1 text-xs transition', sel === x.id ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{x.name}</button>
              ))}
            </div>
            <div className="rounded-xl border p-3 text-sm" aria-live="polite">
              <div className="font-semibold">{a.name}</div>
              <p className="mt-1">{a.assoc}</p>
              {a.perf && <p className="mt-1"><span className="font-medium">Performance:</span> {a.perf}</p>}
              <p className="mt-1"><span className="font-medium">Tracks activity?</span> {a.tracks}</p>
              <p className="mt-1 text-xs text-muted-foreground">Sources: {a.src.join(', ')}</p>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <div className="rounded-xl bg-muted/60 p-3 text-sm"><span className="font-medium">Which antibody?</span> {q.target.clue}</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {q.choices.map((c) => {
                const state = pick === null ? '' : c.id === q.target.id ? 'border-emerald-500 bg-emerald-500/10' : c.id === pick ? 'border-rose-500 bg-rose-500/10' : 'opacity-60';
                return (
                  <button key={c.id} type="button" disabled={pick !== null} onClick={() => { setPick(c.id); setScore((s) => ({ right: s.right + (c.id === q.target.id ? 1 : 0), done: s.done + 1 })); }} className={cn('rounded-lg border px-3 py-2 text-left text-sm transition', state || 'hover:bg-muted')}>{c.name}</button>
                );
              })}
            </div>
            {pick !== null && (
              <Verdict tone={pick === q.target.id ? 'ok' : 'warn'} title={pick === q.target.id ? 'Correct' : `It was ${q.target.name}`}>{q.target.assoc}</Verdict>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="tabular-nums text-muted-foreground">{score.right}/{score.done} right</span>
              <Button variant="outline" className="px-3 py-1 text-xs" onClick={() => { setRound((r) => r + 1); setPick(null); }}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </Frame>
  );
}

/* ═════════════ 3. Complement pathways */
type CNode = 'c1' | 'mbl' | 'c4' | 'c2' | 'cconv' | 'tick' | 'fb' | 'aconv' | 'c3' | 'c5' | 'mac' | 'c1inh' | 'fh';
const CN: Record<CNode, { x: number; y: number; l: string; reg?: boolean }> = {
  c1: { x: 50, y: 30, l: 'C1q·r·s' }, mbl: { x: 50, y: 95, l: 'MBL/MASP' }, c4: { x: 135, y: 45, l: 'C4' }, c2: { x: 135, y: 85, l: 'C2' },
  cconv: { x: 215, y: 65, l: 'C4b2a' }, tick: { x: 50, y: 160, l: 'C3 tickover' }, fb: { x: 135, y: 160, l: 'Factor B, D' }, aconv: { x: 215, y: 160, l: 'C3bBb' },
  c3: { x: 290, y: 110, l: 'C3' }, c5: { x: 290, y: 175, l: 'C5' }, mac: { x: 290, y: 225, l: 'C5b-9 (MAC)' },
  c1inh: { x: 50, y: 215, l: 'C1-INH', reg: true }, fh: { x: 175, y: 215, l: 'Factor H', reg: true },
};
const CEDGES: [CNode, CNode][] = [['c1', 'c4'], ['c1', 'c2'], ['mbl', 'c4'], ['mbl', 'c2'], ['c4', 'cconv'], ['c2', 'cconv'], ['cconv', 'c3'], ['tick', 'fb'], ['fb', 'aconv'], ['aconv', 'c3'], ['c3', 'c5'], ['c5', 'mac']];
interface CCond { id: string; name: string; consumed: CNode[]; broken?: CNode[]; c3: 'low' | 'normal' | 'variable'; c4: 'low' | 'normal' | 'variable'; text: string; src: string[] }
const CCONDS: CCond[] = [
  { id: 'sle', name: 'SLE flare', consumed: ['c1', 'c4', 'c2', 'cconv', 'c3'], c3: 'low', c4: 'low', text: 'Immune complexes fix C1q and consume C4, C2 and C3 through the classical pathway. Low C3 and C4 together score 4 in the 2019 criteria; falling levels with rising anti-dsDNA track nephritis activity.', src: ['im-aringer2019'] },
  { id: 'psgn', name: 'Post-streptococcal GN', consumed: ['tick', 'fb', 'aconv', 'c3'], c3: 'low', c4: 'normal', text: 'Alternative-pathway activation: C3 and CH50 low, C4 normal or minimally reduced. C3 returns to normal within 6-8 weeks in 80%. Still low beyond 12 weeks → biopsy for C3 glomerulopathy.', src: ['im-pign', 'im-c3g'] },
  { id: 'c3g', name: 'C3 glomerulopathy / MPGN', consumed: ['aconv', 'c3'], broken: ['fh'], c3: 'low', c4: 'normal', text: 'Alternative-pathway dysregulation in >90%: C3 nephritic factor stabilizes C3bBb (about 80% of dense deposit disease, 50% of C3GN) or factor H fails. Biopsy shows C3 at least 2 orders of magnitude above immunoglobulin. Iptacopan (factor B inhibitor, 2025) and pegcetacoplan (C3 inhibitor, age ≥12, 2025) are now approved.', src: ['im-c3g', 'im-c3g-drugs'] },
  { id: 'cryo', name: 'Cryoglobulinemia', consumed: ['c1', 'c4', 'c2'], c3: 'normal', c4: 'low', text: 'Mixed cryoglobulins (IgM-RF bound to IgG) activate the classical pathway early: C4 low or undetectable, C3 near normal. HCV is the cause in most patients.', src: ['im-cryo'] },
  { id: 'hae', name: 'Hereditary angioedema', consumed: ['c4', 'c2'], broken: ['c1inh'], c3: 'normal', c4: 'low', text: 'C1 inhibitor deficiency lets C1 cleave C4 unchecked, and bradykinin (not histamine) causes the swelling, so antihistamines and epinephrine do not work. Test C1-INH function, C1-INH protein and C4; C1q is normal in HAE but low in about 75% of acquired C1-INH deficiency. On-demand: IV C1-INH, ecallantide or icatibant.', src: ['im-hae2021'] },
  { id: 'sepsis', name: 'Sepsis', consumed: ['c1', 'mbl', 'tick', 'c3', 'c5', 'mac'], c3: 'variable', c4: 'variable', text: 'All three pathways activate; C5a and the MAC drive inflammation. Earlier studies found lower C3 and C5 in non-survivors, but a 2023 cohort did not replicate it, so complement levels are not a prognostic test.', src: ['im-sepsis-c'] },
];

function Complement() {
  const [id, setId] = useState('sle');
  const c = CCONDS.find((x) => x.id === id) ?? CCONDS[0];
  const lvl = (v: string) => (v === 'low' ? 'text-rose-600 dark:text-rose-400' : v === 'normal' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400');
  return (
    <Frame id="complement" title="Complement pathways and what consumes them" sub="Pick a condition; consumed components turn red, failing regulators amber." src={['im-aringer2019', 'im-pign', 'im-c3g', 'im-cryo', 'im-hae2021', 'im-sepsis-c']}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Conditions">
          {CCONDS.map((x) => (
            <button key={x.id} type="button" aria-pressed={id === x.id} onClick={() => setId(x.id)} className={cn('rounded-full border px-2.5 py-1 text-xs transition', id === x.id ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{x.name}</button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <svg viewBox="0 0 345 250" className="h-auto w-full min-w-[300px]" role="img" aria-label={`Complement cascade with ${c.name} highlighted`}>
            <text x={4} y={12} fontSize={9} fill="currentColor" opacity={0.6}>Classical</text>
            <text x={4} y={80} fontSize={9} fill="currentColor" opacity={0.6}>Lectin</text>
            <text x={4} y={140} fontSize={9} fill="currentColor" opacity={0.6}>Alternative</text>
            {CEDGES.map(([a, b]) => (
              <line key={a + b} x1={CN[a].x} y1={CN[a].y} x2={CN[b].x} y2={CN[b].y} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.5} />
            ))}
            <line x1={CN.c1inh.x} y1={CN.c1inh.y - 12} x2={CN.mbl.x} y2={CN.mbl.y + 12} stroke="hsl(40 85% 50%)" strokeDasharray="3 3" />
            <line x1={CN.fh.x} y1={CN.fh.y - 12} x2={CN.aconv.x} y2={CN.aconv.y + 12} stroke="hsl(40 85% 50%)" strokeDasharray="3 3" />
            {(Object.keys(CN) as CNode[]).map((k) => {
              const n = CN[k];
              const used = c.consumed.includes(k);
              const broken = c.broken?.includes(k);
              const fill = broken ? 'hsl(40 85% 50% / 0.35)' : used ? 'hsl(0 70% 50% / 0.3)' : 'hsl(var(--muted))';
              const stroke = broken ? 'hsl(40 85% 45%)' : used ? 'hsl(0 70% 50%)' : 'currentColor';
              return (
                <g key={k}>
                  <rect x={n.x - 34} y={n.y - 12} width={68} height={24} rx={n.reg ? 12 : 6} fill={fill} stroke={stroke} strokeOpacity={used || broken ? 1 : 0.35} />
                  <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize={10} fill="currentColor" fontWeight={used || broken ? 700 : 400}>{n.l}</text>
                </g>
              );
            })}
            <text x={70} y={243} fontSize={8} fill="currentColor" opacity={0.6}>dashed: regulators (C1-INH also blocks MASP)</text>
          </svg>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="C3" value={<span className={lvl(c.c3)}>{c.c3}</span>} />
          <Stat label="C4" value={<span className={lvl(c.c4)}>{c.c4}</span>} />
        </div>
        <Verdict tone="info" title={c.name}>{c.text}</Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ shared joint counts (joint-map → ra-criteria) */
const useJoints = create<{ large: number; small: number; fromMap: boolean; set: (large: number, small: number) => void }>((set) => ({
  large: 0, small: 0, fromMap: false, set: (large, small) => set({ large, small, fromMap: true }),
}));

/* ═════════════ 4. Joint map */
type JKind = 'large' | 'small' | 'dip' | 'cmc1' | 'mtp1';
interface Joint { id: string; x: number; y: number; kind: JKind; name: string }
function buildJoints(): Joint[] {
  const j: Joint[] = [];
  const L = (id: string, x: number, y: number, name: string) => j.push({ id, x, y, kind: 'large', name });
  L('shL', 62, 62, 'Right shoulder'); L('shR', 118, 62, 'Left shoulder'); L('elL', 48, 100, 'Right elbow'); L('elR', 132, 100, 'Left elbow');
  L('hipL', 76, 138, 'Right hip'); L('hipR', 104, 138, 'Left hip'); L('knL', 72, 186, 'Right knee'); L('knR', 108, 186, 'Left knee'); L('anL', 70, 232, 'Right ankle'); L('anR', 110, 232, 'Left ankle');
  ([['R', 168, 1], ['L', 296, -1]] as const).forEach(([side, x0, dir]) => {
    const nm = side === 'R' ? 'Right' : 'Left';
    j.push({ id: `wr${side}`, x: x0 + dir * 34, y: 128, kind: 'small', name: `${nm} wrist` });
    j.push({ id: `cmc${side}`, x: x0 + dir * 6, y: 116, kind: 'cmc1', name: `${nm} 1st CMC` });
    j.push({ id: `mcp1${side}`, x: x0, y: 100, kind: 'small', name: `${nm} thumb MCP` });
    j.push({ id: `ip1${side}`, x: x0 - dir * 6, y: 84, kind: 'small', name: `${nm} thumb IP` });
    for (let f = 2; f <= 5; f++) {
      const x = x0 + dir * (12 + (f - 2) * 14);
      j.push({ id: `mcp${f}${side}`, x, y: 92, kind: 'small', name: `${nm} MCP${f}` });
      j.push({ id: `pip${f}${side}`, x, y: 70, kind: 'small', name: `${nm} PIP${f}` });
      j.push({ id: `dip${f}${side}`, x, y: 50, kind: 'dip', name: `${nm} DIP${f}` });
    }
  });
  ([['R', 168, 1], ['L', 296, -1]] as const).forEach(([side, x0, dir]) => {
    const nm = side === 'R' ? 'Right' : 'Left';
    j.push({ id: `mtp1${side}`, x: x0, y: 212, kind: 'mtp1', name: `${nm} 1st MTP` });
    for (let f = 2; f <= 5; f++) j.push({ id: `mtp${f}${side}`, x: x0 + dir * (12 + (f - 2) * 11), y: 216 + (f - 2) * 2, kind: 'small', name: `${nm} MTP${f}` });
  });
  return j;
}
const JOINTS = buildJoints();
const RA_HAND = ['mcp2', 'mcp3', 'mcp4', 'pip2', 'pip3', 'wr'];

interface JFeat { stiff: '<30' | '30-60' | '>60'; axial: boolean; enthesitis: boolean; dactylitis: boolean; psoriasis: boolean; acute: boolean; sleSigns: boolean; infection: boolean }
const JM_PRESETS: { label: string; v: { on: string[]; f: JFeat } }[] = [
  { label: 'Early RA', v: { on: [...RA_HAND.map((x) => `${x}R`), ...RA_HAND.map((x) => `${x}L`), 'mtp2R', 'mtp3L'], f: { stiff: '>60', axial: false, enthesitis: false, dactylitis: false, psoriasis: false, acute: false, sleSigns: false, infection: false } } },
  { label: 'Hand OA', v: { on: ['dip2R', 'dip3R', 'dip2L', 'dip4L', 'cmcR', 'knL'], f: { stiff: '<30', axial: false, enthesitis: false, dactylitis: false, psoriasis: false, acute: false, sleSigns: false, infection: false } } },
  { label: 'Psoriatic', v: { on: ['dip3R', 'pip3R', 'mcp3R', 'dip4L', 'knL'], f: { stiff: '30-60', axial: true, enthesitis: true, dactylitis: true, psoriasis: true, acute: false, sleSigns: false, infection: false } } },
  { label: 'Podagra', v: { on: ['mtp1R'], f: { stiff: '<30', axial: false, enthesitis: false, dactylitis: false, psoriasis: false, acute: true, sleSigns: false, infection: false } } },
];

function rankPatterns(on: Joint[], f: JFeat) {
  const n = (k: JKind) => on.filter((j) => j.kind === k).length;
  const small = n('small'), large = n('large'), dip = n('dip'), cmc = n('cmc1'), mtp1 = n('mtp1');
  const total = on.length;
  const left = on.filter((j) => j.id.endsWith('L')).length, right = total - left;
  const symmetric = total >= 4 && Math.abs(left - right) <= Math.max(1, total * 0.25);
  const lowerLarge = on.filter((j) => j.kind === 'large' && /^(kn|an|hip)/.test(j.id)).length;
  const r: { name: string; score: number; why: string[] }[] = [];
  const add = (name: string, parts: [boolean, number, string][]) => {
    const hit = parts.filter((p) => p[0]);
    r.push({ name, score: hit.reduce((s, p) => s + p[1], 0), why: hit.map((p) => `${p[1] > 0 ? '+' : ''}${p[1]} ${p[2]}`) });
  };
  add('Rheumatoid arthritis', [[small >= 3, 3, '≥3 small joints (MCP/PIP/wrist/MTP2-5)'], [symmetric, 2, 'symmetric'], [f.stiff === '>60', 2, 'stiffness >60 min'], [f.stiff === '30-60', 1, 'stiffness 30-60 min'], [dip > 0 && small === 0, -2, 'DIP-only disease'], [f.dactylitis, -1, 'dactylitis'], [f.axial, -1, 'axial disease'], [f.acute && total <= 2, -2, 'acute monoarthritis']]);
  add('Osteoarthritis', [[dip > 0, 3, 'DIP involvement'], [cmc > 0, 2, '1st CMC'], [f.stiff === '<30', 2, 'stiffness <30 min'], [lowerLarge > 0, 1, 'knee or hip'], [small >= 3 && dip === 0, -1, 'MCP/wrist pattern without DIPs'], [f.acute, -2, 'acute red joint']]);
  add('Psoriatic arthritis', [[f.psoriasis, 3, 'psoriasis'], [dip > 0, 2, 'DIP involvement'], [f.dactylitis, 2, 'dactylitis'], [f.enthesitis, 1, 'enthesitis'], [f.axial, 1, 'axial disease'], [total >= 2 && !symmetric, 1, 'asymmetric']]);
  add('Gout', [[mtp1 > 0, 3, '1st MTP'], [f.acute, 3, 'acute red monoarthritis'], [total > 0 && total <= 2, 1, '1-2 joints'], [symmetric && small >= 4, -2, 'symmetric small-joint polyarthritis']]);
  add('SLE arthritis', [[f.sleSigns, 3, 'rash, ulcers, cytopenia or serositis'], [small >= 2 && symmetric, 1, 'symmetric small joints'], [dip > 0, -1, 'DIPs'], [f.acute && total <= 2, -1, 'acute monoarthritis']]);
  add('Reactive arthritis', [[f.infection, 3, 'diarrhea or urethritis 1-4 weeks earlier'], [lowerLarge >= 1 && total <= 4 && !symmetric, 2, 'asymmetric lower-limb oligoarthritis'], [f.enthesitis, 1, 'enthesitis'], [f.dactylitis, 1, 'dactylitis'], [f.axial, 1, 'axial disease']]);
  return { ranked: r.sort((a, b) => b.score - a.score), small, large, dip, cmc, mtp1 };
}

function JointMap() {
  const [on, setOn] = useState<string[]>(JM_PRESETS[0].v.on);
  const [f, setF] = useState<JFeat>(JM_PRESETS[0].v.f);
  const setShared = useJoints((s) => s.set);
  const sel = JOINTS.filter((j) => on.includes(j.id));
  const res = rankPatterns(sel, f);
  const top = Math.max(1, ...res.ranked.map((x) => x.score));
  const col = (k: JKind) => (k === 'large' ? 'hsl(210 70% 50%)' : k === 'small' ? 'hsl(30 85% 50%)' : 'hsl(280 50% 55%)');
  const ft = (k: keyof JFeat) => (v: boolean) => setF({ ...f, [k]: v });
  return (
    <Frame id="joint-map" title="Joint map: which arthritis pattern?" sub="Tap involved joints, add features, and see a ranked differential. Counts feed the RA criteria tool." src={['im-aletaha2010', 'im-caspar', 'im-gout2015', 'im-aringer2019']}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Presets items={JM_PRESETS} onPick={(p) => { setOn(p.on); setF(p.f); }} />
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setOn([])} aria-label="Clear joints"><RotateCcw className="h-3.5 w-3.5" />Clear</Button>
        </div>
        <div className="overflow-x-auto">
          <svg viewBox="0 0 340 250" className="h-auto w-full min-w-[300px]" role="group" aria-label="Clickable joint map">
            <circle cx={90} cy={30} r={13} fill="none" stroke="currentColor" strokeOpacity={0.4} />
            <path d="M90 43 V130 M62 62 H118 M62 62 L48 100 L40 130 M118 62 L132 100 L140 130 M76 138 H104 M76 138 L72 186 L70 232 M104 138 L108 186 L110 232 M90 130 L76 138 M90 130 L104 138" fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={2} />
            <text x={232} y={14} textAnchor="middle" fontSize={9} fill="currentColor" opacity={0.6}>Hands (palms down)</text>
            <text x={150} y={42} fontSize={8} fill="currentColor" opacity={0.6}>R</text><text x={318} y={42} fontSize={8} fill="currentColor" opacity={0.6}>L</text>
            <text x={232} y={200} textAnchor="middle" fontSize={9} fill="currentColor" opacity={0.6}>Feet</text>
            {JOINTS.map((jt) => {
              const s = on.includes(jt.id);
              return (
                <circle
                  key={jt.id} cx={jt.x} cy={jt.y} r={jt.kind === 'large' ? 7 : 5}
                  role="button" tabIndex={0} aria-pressed={s} aria-label={jt.name}
                  onClick={() => setOn(toggleIn(on, jt.id))}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOn(toggleIn(on, jt.id)); } }}
                  fill={s ? col(jt.kind) : 'hsl(var(--muted))'} stroke={col(jt.kind)} strokeWidth={1.5} className="cursor-pointer"
                >
                  <title>{jt.name}</title>
                </circle>
              );
            })}
          </svg>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: col('large') }} />large</span>
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: col('small') }} />small (RA count)</span>
          <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: col('dip') }} />DIP, 1st CMC, 1st MTP (excluded from RA count)</span>
        </div>
        <Segmented value={f.stiff} onChange={(v) => setF({ ...f, stiff: v })} options={[{ v: '<30', l: '<30 min' }, { v: '30-60', l: '30-60 min' }, { v: '>60', l: '>60 min' }]} label="Morning stiffness" />
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle label="Psoriasis (now or history)" on={f.psoriasis} onChange={ft('psoriasis')} />
          <Toggle label="Dactylitis (sausage digit)" on={f.dactylitis} onChange={ft('dactylitis')} />
          <Toggle label="Enthesitis" on={f.enthesitis} onChange={ft('enthesitis')} />
          <Toggle label="Inflammatory back pain" on={f.axial} onChange={ft('axial')} />
          <Toggle label="Acute, red, very painful" on={f.acute} onChange={ft('acute')} />
          <Toggle label="SLE signs (rash, ulcers, serositis)" on={f.sleSigns} onChange={ft('sleSigns')} />
          <Toggle label="Diarrhea or urethritis 1-4 wk before" on={f.infection} onChange={ft('infection')} />
        </div>
        <div className="space-y-1.5" aria-live="polite">
          {res.ranked.map((p, i) => (
            <div key={p.name} className="rounded-lg border p-2 text-sm">
              <div className="flex items-center justify-between gap-2"><span className={cn(i === 0 && 'font-semibold')}>{i + 1}. {p.name}</span><span className="tabular-nums text-xs">{p.score}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(0, (p.score / top) * 100)}%` }} /></div>
              {p.why.length > 0 && <div className="mt-1 text-xs text-muted-foreground">{p.why.join(' · ')}</div>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Small (RA)" value={res.small} /><Stat label="Large" value={res.large} /><Stat label="Excluded" value={res.dip + res.cmc + res.mtp1} />
        </div>
        <Button variant="outline" className="w-full" onClick={() => setShared(res.large, res.small)}>Send {res.large} large + {res.small} small joints to RA criteria</Button>
        <p className="text-xs text-muted-foreground">The ranking is a teaching heuristic built from classification features, not a validated score. A red, hot monoarthritis needs aspiration; crystals settle gout and infection must be excluded.</p>
      </div>
    </Frame>
  );
}

/* ═════════════ 5. RA 2010 criteria */
const JOINT_OPTS: { v: RaJoints; l: string }[] = [
  { v: 'one-large', l: '1 large (0)' }, { v: 'large-2-10', l: '2-10 large (1)' }, { v: 'small-1-3', l: '1-3 small (2)' }, { v: 'small-4-10', l: '4-10 small (3)' }, { v: 'over-10', l: '>10, ≥1 small (5)' },
];
const RA_PRESETS: { label: string; v: { j: RaJoints; x: number; apr: boolean; six: boolean } }[] = [
  { label: 'Seropositive polyarthritis', v: { j: 'small-4-10', x: 9, apr: true, six: true } },
  { label: 'Seronegative, 2 knees', v: { j: 'large-2-10', x: 0.5, apr: true, six: true } },
  { label: 'Early, low RF', v: { j: 'small-1-3', x: 2, apr: false, six: false } },
];

function RaCriteria() {
  const shared = useJoints();
  const [gate1, setGate1] = useState(true);
  const [gate2, setGate2] = useState(true);
  const [j, setJ] = useState<RaJoints>('small-4-10');
  const [x, setX] = useState(2);
  const [apr, setApr] = useState(true);
  const [six, setSix] = useState(true);
  const s: RaSero = seroClass(x);
  const total = raScore(j, s, apr, six);
  const gate = gate1 && gate2;
  const ok = gate && total >= 6;
  const segs = [
    { l: 'Joints', v: RA_JOINT_PTS[j], max: 5, h: 30 },
    { l: 'Serology', v: RA_SERO_PTS[s], max: 3, h: 200 },
    { l: 'CRP/ESR', v: apr ? 1 : 0, max: 1, h: 150 },
    { l: 'Duration', v: six ? 1 : 0, max: 1, h: 270 },
  ];
  let acc = 0;
  return (
    <Frame id="ra-criteria" title="2010 ACR/EULAR rheumatoid arthritis criteria" sub="Apply only to a patient with ≥1 swollen joint not better explained by another disease. ≥6 of 10 classifies." src={['im-aletaha2010']}>
      <div className="space-y-3">
        <Presets items={RA_PRESETS} onPick={(p) => { setJ(p.j); setX(p.x); setApr(p.apr); setSix(p.six); }} />
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle label="≥1 joint with definite swelling" on={gate1} onChange={setGate1} />
          <Toggle label="Not better explained (OA, gout, PsA, SLE…)" on={gate2} onChange={setGate2} />
        </div>
        {shared.fromMap && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <span>Joint map: {shared.large} large, {shared.small} small → {JOINT_OPTS.find((o) => o.v === raJointCategory(shared.large, shared.small))?.l}</span>
            <Button variant="outline" className="px-3 py-1 text-xs" onClick={() => setJ(raJointCategory(shared.large, shared.small))}>Use</Button>
          </div>
        )}
        <Segmented value={j} onChange={setJ} options={JOINT_OPTS} label="A. Joint involvement (DIP, 1st CMC, 1st MTP excluded; wrists are small)" />
        <Slider label="B. Highest RF or ACPA titer" value={x} min={0} max={10} step={0.5} unit=" × ULN" onChange={setX} hint={`≤1 negative (0), >1 to ≤3 low-positive (2), >3 high-positive (3). Now: ${s === 'neg' ? 'negative' : s === 'low' ? 'low-positive' : 'high-positive'}`} />
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle label="C. Abnormal CRP or ESR (1)" on={apr} onChange={setApr} />
          <Toggle label="D. Symptoms ≥6 weeks (1)" on={six} onChange={setSix} />
        </div>
        <svg viewBox="0 0 300 44" className="h-auto w-full" role="img" aria-label={`RA points ${total} of 10, threshold 6`}>
          <rect x={0} y={8} width={300} height={16} rx={4} className="fill-muted" />
          {segs.map((sg) => {
            const x0 = (acc / 10) * 300;
            acc += sg.v;
            return sg.v > 0 ? <rect key={sg.l} x={x0} y={8} width={(sg.v / 10) * 300} height={16} fill={`hsl(${sg.h} 65% 50%)`} stroke="hsl(var(--background))" /> : null;
          })}
          <line x1={180} x2={180} y1={2} y2={30} stroke="hsl(var(--foreground))" strokeWidth={2} strokeDasharray="3 2" />
          <text x={180} y={42} textAnchor="middle" fontSize={9} fill="currentColor">6</text>
          <text x={298} y={42} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>10</text>
        </svg>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {segs.map((sg) => <Stat key={sg.l} label={`${sg.l} (max ${sg.max})`} value={sg.v} tone={`hsl(${sg.h} 65% 45%)`} />)}
        </div>
        <Verdict tone={!gate ? 'stop' : ok ? 'ok' : 'warn'} title={!gate ? 'Criteria do not apply' : ok ? `Definite RA: ${total}/10` : `${total}/10: not classified yet`}>
          {!gate ? 'They classify only synovitis that no other disease explains better.' : ok ? 'Serology scores once at its highest level; RF and ACPA are not added.' : 'Below 6 is not "not RA": re-score as joints, serology or duration change.'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 6. Vessel map (Chapel Hill 2012) */
const VCOLS = ['Aorta', 'Large artery', 'Medium artery', 'Small artery', 'Arteriole', 'Capillary', 'Venule', 'Vein'];
interface Vas { id: string; name: string; group: 'Large' | 'Medium' | 'ANCA small' | 'Immune complex small'; span: [number, number]; vessels: string; features: string; labs: string; tx: string; src: string[] }
const VAS: Vas[] = [
  { id: 'tak', name: 'Takayasu arteritis', group: 'Large', span: [0, 2], vessels: 'Aorta and its major branches', features: 'Onset usually <50 (criteria allow ≤60); limb claudication, reduced pulses, arm SBP difference ≥20 mmHg, bruits, angina', labs: 'Imaging evidence of large-vessel vasculitis is required (MRA, CTA, PET)', tx: 'Glucocorticoid + a non-glucocorticoid immunosuppressant (e.g., methotrexate) rather than tocilizumab first', src: ['im-chcc2012', 'im-tak2022', 'im-acr-gca2021'] },
  { id: 'gca', name: 'Giant cell arteritis', group: 'Large', span: [0, 2], vessels: 'Aorta, carotid and vertebral branches, temporal arteries', features: 'Age ≥50; new temporal headache, jaw claudication, visual loss, scalp tenderness, shoulder/neck stiffness', labs: 'ESR ≥50 mm/h or CRP ≥10 mg/L; temporal ± axillary ultrasound halo or positive biopsy', tx: 'High-dose glucocorticoids now (pulse IV for threatened vision) + tocilizumab; upadacitinib approved 2025', src: ['im-chcc2012', 'im-gca2022', 'im-acr-gca2021', 'im-upa-gca'] },
  { id: 'pan', name: 'Polyarteritis nodosa', group: 'Medium', span: [2, 3], vessels: 'Medium and small arteries; no capillaries, venules or glomeruli', features: 'Mononeuritis, renal and mesenteric ischemia, hypertension; HBV-associated forms', labs: 'ANCA negative; angiography shows microaneurysms; screen HBV', tx: 'Severe: pulse IV glucocorticoids + cyclophosphamide; non-severe: glucocorticoid + another immunosuppressant; DADA2: TNF inhibitor', src: ['im-chcc2012', 'im-acr-pan2021'] },
  { id: 'kd', name: 'Kawasaki disease', group: 'Medium', span: [2, 3], vessels: 'Medium and small arteries, coronary arteries above all', features: 'Young children; fever ≥5 days + conjunctivitis, oral changes, rash, extremity changes, cervical node', labs: 'CRP ≥3.0 mg/dL or ESR ≥40 mm/h; echo coronary Z-scores', tx: 'IVIG 2 g/kg + aspirin; add glucocorticoids if age <6 months or Z ≥2.5', src: ['im-chcc2012', 'im-aha-kd2017', 'im-acr-kd2021'] },
  { id: 'gpa', name: 'Granulomatosis with polyangiitis', group: 'ANCA small', span: [3, 6], vessels: 'Small vessels (capillaries, venules, arterioles, small arteries), some medium arteries', features: 'Nasal crusting, sinusitis, cartilage damage, hearing loss, lung nodules/cavities, glomerulonephritis', labs: 'PR3-ANCA (+5 GPA); granulomas on biopsy', tx: 'Glucocorticoid + rituximab or cyclophosphamide; maintenance rituximab or azathioprine 18 months-4 years', src: ['im-chcc2012', 'im-gpa2022', 'im-kdigo-aav2024'] },
  { id: 'mpa', name: 'Microscopic polyangiitis', group: 'ANCA small', span: [3, 6], vessels: 'Small vessels; no granulomas', features: 'Rapidly progressive glomerulonephritis, alveolar hemorrhage, lung fibrosis', labs: 'MPO-ANCA (+6 MPA); pauci-immune GN', tx: 'Glucocorticoid + rituximab or cyclophosphamide; plasma exchange only for creatinine >3.4 mg/dL, dialysis or hypoxemic hemorrhage', src: ['im-chcc2012', 'im-mpa2022', 'im-kdigo-aav2024'] },
  { id: 'egpa', name: 'Eosinophilic GPA', group: 'ANCA small', span: [3, 6], vessels: 'Small to medium vessels', features: 'Asthma, nasal polyps, mononeuritis multiplex', labs: 'Eosinophils ≥1 ×10⁹/L (+5 EGPA); ANCA often negative', tx: 'Treatment was not reviewed from a primary source for this build', src: ['im-chcc2012', 'im-egpa2022'] },
  { id: 'gbm', name: 'Anti-GBM disease', group: 'Immune complex small', span: [5, 5], vessels: 'Glomerular and/or pulmonary capillaries', features: 'Rapidly progressive GN ± alveolar hemorrhage', labs: 'Anti-GBM antibody; linear IgG on biopsy; 30-40% also ANCA-positive', tx: 'Daily plasma exchange + cyclophosphamide + prednisolone 1 mg/kg/day (max 60 mg)', src: ['im-chcc2012', 'im-antigbm'] },
  { id: 'igav', name: 'IgA vasculitis', group: 'Immune complex small', span: [4, 6], vessels: 'Capillaries, venules, arterioles', features: 'Lower-limb purpura + abdominal pain, arthritis, nephritis', labs: 'IgA1-dominant deposits; urinalysis for hematuria and proteinuria', tx: 'Treatment was not reviewed from a primary source for this build; follow the urine', src: ['im-chcc2012', 'im-ankara2008'] },
  { id: 'cryo', name: 'Cryoglobulinemic vasculitis', group: 'Immune complex small', span: [4, 6], vessels: 'Capillaries, venules, arterioles', features: 'Purpura, weakness, arthralgia, neuropathy, MPGN', labs: 'Cryoglobulins; low or undetectable C4; HCV in most', tx: 'Treat the cause (HCV); severe disease needs immunosuppression (not detailed here)', src: ['im-chcc2012', 'im-cryo'] },
  { id: 'huv', name: 'Hypocomplementemic urticarial vasculitis', group: 'Immune complex small', span: [4, 6], vessels: 'Capillaries, venules, arterioles', features: 'Urticaria with vasculitis, often glomerulonephritis, arthritis, eye and lung disease', labs: 'Anti-C1q antibodies; low complement', tx: 'Treatment was not reviewed from a primary source for this build', src: ['im-chcc2012'] },
];
const VHUE: Record<Vas['group'], number> = { Large: 0, Medium: 35, 'ANCA small': 200, 'Immune complex small': 280 };

function VesselMap() {
  const [id, setId] = useState('gca');
  const v = VAS.find((x) => x.id === id) ?? VAS[0];
  const cw = 44, x0 = 4;
  const widths = [26, 20, 14, 9, 6, 3, 6, 12];
  return (
    <Frame id="vessel-map" title="Chapel Hill 2012: vessel size map" sub="Drawn after the CHCC figure. Tap a disease bar for vessels, features, labs and first-line treatment. Any category can involve any size artery." src={['im-chcc2012']}>
      <div className="space-y-3">
        <div className="overflow-x-auto">
          <svg viewBox="0 0 360 290" className="h-auto w-full min-w-[320px]" role="group" aria-label="Vasculitis by vessel size">
            {VCOLS.map((c, i) => (
              <g key={c}>
                <rect x={x0 + i * cw + cw / 2 - widths[i] / 2} y={8} width={widths[i]} height={26} rx={widths[i] / 2} fill={i === 7 ? 'hsl(220 60% 55% / 0.5)' : 'hsl(0 65% 55% / 0.5)'} />
                <text x={x0 + i * cw + cw / 2} y={46} textAnchor="middle" fontSize={7.5} fill="currentColor">{c.split(' ')[0]}</text>
                {c.includes(' ') && <text x={x0 + i * cw + cw / 2} y={55} textAnchor="middle" fontSize={7.5} fill="currentColor">{c.split(' ')[1]}</text>}
                <line x1={x0 + i * cw} x2={x0 + i * cw} y1={60} y2={285} stroke="currentColor" strokeOpacity={0.08} />
              </g>
            ))}
            {VAS.map((d, i) => {
              const y = 64 + i * 20;
              const sel = d.id === id;
              const xa = x0 + d.span[0] * cw + 3, xb = x0 + (d.span[1] + 1) * cw - 3;
              return (
                <g key={d.id} role="button" tabIndex={0} aria-pressed={sel} aria-label={d.name} className="cursor-pointer"
                  onClick={() => setId(d.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setId(d.id); } }}>
                  <rect x={xa} y={y} width={xb - xa} height={16} rx={8} fill={`hsl(${VHUE[d.group]} 70% 50% / ${sel ? 0.9 : 0.35})`} stroke={sel ? 'hsl(var(--foreground))' : 'none'} />
                  <text x={d.span[0] >= 4 ? xa - 3 : xb + 3} y={y + 11.5} textAnchor={d.span[0] >= 4 ? 'end' : 'start'} fontSize={8.5} fill="currentColor" fontWeight={sel ? 700 : 400}>{d.name}</text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {(Object.keys(VHUE) as Vas['group'][]).map((g) => <span key={g}><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: `hsl(${VHUE[g]} 70% 50%)` }} />{g}</span>)}
        </div>
        <div className="rounded-xl border p-3 text-sm" aria-live="polite">
          <div className="font-semibold">{v.name} <span className="text-xs font-normal text-muted-foreground">({v.group} vessel vasculitis)</span></div>
          <dl className="mt-1 grid gap-1 sm:grid-cols-[7rem_1fr]">
            <dt className="font-medium">Vessels</dt><dd>{v.vessels}</dd>
            <dt className="font-medium">Features</dt><dd>{v.features}</dd>
            <dt className="font-medium">Labs/imaging</dt><dd>{v.labs}</dd>
            <dt className="font-medium">First line</dt><dd>{v.tx}</dd>
          </dl>
          <p className="mt-1 text-xs text-muted-foreground">Sources: {v.src.join(', ')}</p>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════ 7. ANCA vasculitis 2022 criteria */
const AAV_PRESETS: { label: string; v: string[] }[] = [
  { label: 'GPA', v: ['nasal', 'pr3', 'nodules', 'sinus'] },
  { label: 'MPA', v: ['mpo', 'gn', 'ild'] },
  { label: 'EGPA', v: ['asthma', 'polyps', 'eos', 'mononeuritis'] },
  { label: 'Mixed', v: ['nasal', 'mpo', 'gn', 'hematuria'] },
];

function AncaCriteria() {
  const [gate, setGate] = useState(true);
  const [t, setT] = useState<string[]>(AAV_PRESETS[0].v);
  const s = aavScores(t);
  const cols = [
    { k: 'gpa' as const, l: 'GPA', th: AAV_THRESH.gpa, v: s.gpa },
    { k: 'mpa' as const, l: 'MPA', th: AAV_THRESH.mpa, v: s.mpa },
    { k: 'egpa' as const, l: 'EGPA', th: AAV_THRESH.egpa, v: s.egpa },
  ];
  const met = cols.filter((c) => c.v >= c.th);
  const w = (n: number) => (n === 0 ? '·' : n > 0 ? `+${n}` : `${n}`);
  return (
    <Frame id="anca-criteria" title="2022 ACR/EULAR GPA, MPA and EGPA criteria" sub="One set of ticks, three scores. Use only after small- or medium-vessel vasculitis is diagnosed and mimics are excluded." src={['im-gpa2022', 'im-mpa2022', 'im-egpa2022']}>
      <div className="space-y-3">
        <Presets items={AAV_PRESETS} onPick={setT} />
        <Toggle label="Small/medium vessel vasculitis diagnosed; mimics excluded" on={gate} onChange={setGate} hint="These are classification criteria, not a diagnostic test." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[340px] text-sm">
            <thead><tr className="text-xs text-muted-foreground"><th className="py-1 text-left">Item</th>{cols.map((c) => <th key={c.k} className="w-11 py-1 text-right">{c.l}</th>)}</tr></thead>
            <tbody>
              {(['Clinical', 'Laboratory, imaging, biopsy'] as const).map((g) => (
                <Fragment key={g}>
                  <tr><td colSpan={4} className="pt-2 text-xs font-semibold text-muted-foreground">{g}</td></tr>
                  {AAV_ITEMS.filter((i) => i.group === g).map((i) => (
                    <tr key={i.id} className="border-t align-top">
                      <td className="py-1 pr-1"><Tick on={t.includes(i.id)} onClick={() => setT(toggleIn(t, i.id))} label={i.label} /></td>
                      {cols.map((c) => <td key={c.k} className={cn('py-1 text-right tabular-nums text-xs', i[c.k] > 0 ? 'text-emerald-600 dark:text-emerald-400' : i[c.k] < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground', t.includes(i.id) && 'font-bold')}>{w(i[c.k])}</td>)}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {cols.map((c) => <Stat key={c.k} label={`${c.l} (≥${c.th})`} value={c.v} tone={c.v >= c.th ? 'hsl(150 60% 40%)' : undefined} />)}
        </div>
        {cols.map((c) => <div key={c.k} className="flex items-center gap-2"><span className="w-10 text-xs font-medium">{c.l}</span><div className="min-w-0 flex-1"><PointsBar value={c.v} min={-10} max={15} threshold={c.th} label={c.l} /></div></div>)}
        <Verdict tone={!gate ? 'stop' : met.length === 1 ? 'ok' : met.length > 1 ? 'warn' : 'info'} title={!gate ? 'Do not apply yet' : met.length === 0 ? 'No score reaches its threshold' : met.length === 1 ? `Classified as ${met[0].l}` : `Meets ${met.map((m) => m.l).join(' and ')}`}>
          {!gate ? 'Diagnose vasculitis first and exclude mimics (infection, drugs, malignancy, cocaine-levamisole).' : met.length > 1 ? 'More than one set of criteria met: the papers allow this; weigh the clinical picture.' : 'Eosinophils ≥1 ×10⁹/L push away from GPA and MPA (−4 each); PR3 pushes away from EGPA (−3).'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 8. GCA 2022 criteria + red flags */
const GCA_PRESETS: { label: string; v: { age: number; t: string[]; vis: boolean } }[] = [
  { label: 'Classic cranial', v: { age: 74, t: ['headache', 'jaw', 'esr', 'scalp'], vis: false } },
  { label: 'Vision loss', v: { age: 79, t: ['vision', 'jaw', 'esr'], vis: true } },
  { label: 'Large-vessel GCA', v: { age: 66, t: ['stiff', 'esr', 'axillary', 'pet'], vis: false } },
  { label: 'Age 45', v: { age: 45, t: ['headache', 'esr', 'tab'], vis: false } },
];

function GcaCriteria() {
  const [age, setAge] = useState(74);
  const [t, setT] = useState<string[]>(GCA_PRESETS[0].v.t);
  const [vis, setVis] = useState(false);
  const r = gcaScore(age, t);
  const flag = vis || t.includes('vision');
  return (
    <Frame id="gca-criteria" title="2022 ACR/EULAR giant cell arteritis criteria" sub="Entry: age ≥50 at diagnosis, after vasculitis is diagnosed. ≥6 points classifies." src={['im-gca2022', 'im-acr-gca2021', 'im-eular-lvv-img2023']}>
      <div className="space-y-3">
        <Presets items={GCA_PRESETS} onPick={(p) => { setAge(p.age); setT(p.t); setVis(p.vis); }} />
        {flag && (
          <Verdict tone="stop" title="Red flag: visual symptoms → treat now">
            Start high-dose glucocorticoids immediately; ACR/VF 2021 favors pulse IV methylprednisolone for threatened vision. Do not wait for ultrasound or biopsy: EULAR 2023 says imaging within 72 h of starting steroids is still informative.
          </Verdict>
        )}
        <Slider label="Age at diagnosis" value={age} min={30} max={95} unit=" y" onChange={setAge} hint={r.entry ? 'Entry criterion met' : 'Under 50: criteria do not apply'} />
        <Toggle label="Any visual symptom now (amaurosis, diplopia, blurring)" on={vis} onChange={setVis} hint="Not a scored item; a treatment trigger." />
        {(['Clinical', 'Laboratory, imaging, biopsy'] as const).map((g) => (
          <div key={g}>
            <div className="mb-1 text-xs font-semibold text-muted-foreground">{g}</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {GCA_ITEMS.filter((i) => i.group === g).map((i) => <Tick key={i.id} on={t.includes(i.id)} onClick={() => setT(toggleIn(t, i.id))} label={i.label} pts={`+${i.pts}`} />)}
            </div>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2"><Stat label="Total" value={r.total} /><Stat label="Age gate" value={r.entry ? 'met' : 'not met'} /></div>
        <PointsBar value={r.total} max={Math.max(15, r.total)} threshold={6} label="GCA points" />
        <Verdict tone={!r.entry ? 'stop' : r.classified ? 'ok' : 'warn'} title={!r.entry ? 'Age <50: not GCA by these criteria' : r.classified ? `Classified as GCA (${r.total} points)` : `${r.total} points: below 6`}>
          {!r.entry ? 'Think Takayasu arteritis (entry age ≤60 with imaging) or a mimic.' : 'Treatment: high-dose glucocorticoids + tocilizumab (methotrexate if not possible); upadacitinib 15 mg is FDA-approved since April 2025. Sensitivity 87.0%, specificity 94.8%.'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════ 9. Kawasaki pathway walker */
const KD_FEATURES = ['Bilateral non-exudative conjunctival injection', 'Lips/mouth: red cracked lips, strawberry tongue, red oropharynx', 'Polymorphous rash', 'Extremities: red swollen hands/feet (acute) or periungual peeling (2-3 wk)', 'Cervical node ≥1.5 cm, usually unilateral'];
const KD_LABS = ['Anemia for age', 'Platelets ≥450,000/mm³ after day 7', 'Albumin ≤3.0 g/dL', 'Elevated ALT', 'WBC ≥15,000/mm³', 'Urine ≥10 WBC/hpf'];
const KD_PRESETS: { label: string; v: { day: number; age: number; f: number[]; crp: number; esr: number; labs: number[]; echo: boolean; z: number } }[] = [
  { label: 'Classic, day 5', v: { day: 5, age: 30, f: [0, 1, 2, 3], crp: 8, esr: 60, labs: [], echo: false, z: 1.2 } },
  { label: 'Incomplete', v: { day: 6, age: 20, f: [0, 1], crp: 11, esr: 78, labs: [2, 3, 4, 5], echo: false, z: 1.5 } },
  { label: 'Infant, no features', v: { day: 8, age: 4, f: [], crp: 9, esr: 55, labs: [1, 2, 4], echo: false, z: 3.1 } },
  { label: 'Low CRP', v: { day: 6, age: 36, f: [0, 2], crp: 1.5, esr: 22, labs: [], echo: false, z: 0.8 } },
];
const KD_OUT: Record<KdOutcome, { tone: Tone; title: string; why: string }> = {
  complete: { tone: 'stop', title: 'Complete KD: treat now', why: 'Fever with ≥4 principal features. With 4 features KD can be diagnosed on day 4.' },
  'incomplete-treat': { tone: 'stop', title: 'Incomplete KD: treat now', why: 'CRP ≥3.0 mg/dL or ESR ≥40 mm/h plus ≥3 supplemental labs or a positive echo. Treat at diagnosis; do not wait for day 10.' },
  serial: { tone: 'warn', title: 'Below inflammatory cutoffs: serial review', why: 'CRP <3.0 and ESR <40: reassess daily while fever persists; echo if typical peeling develops.' },
  'not-kd-yet': { tone: 'warn', title: 'Inflamed but <3 labs: echo decides', why: 'With fewer than 3 supplemental labs, a positive echo (Z ≥2.5 or ≥3 other echo features) triggers treatment; otherwise repeat echo and review.' },
  'below-eval': { tone: 'info', title: 'Does not yet meet evaluation criteria', why: 'Evaluate for incomplete KD with fever ≥5 days and 2-3 features, or an infant ≤6 months with fever ≥7 days and no explanation.' },
};
const ZTXT: Record<ZCat, string> = { none: 'No involvement (Z <2)', dilation: 'Dilation only (Z 2 to <2.5)', small: 'Small aneurysm (Z 2.5 to <5)', medium: 'Medium aneurysm (Z 5 to <10, <8 mm)', giant: 'Large/giant aneurysm (Z ≥10 or ≥8 mm)' };

function Kawasaki() {
  const [day, setDay] = useState(6);
  const [age, setAge] = useState(20);
  const [f, setF] = useState<number[]>([0, 1]);
  const [crp, setCrp] = useState(11);
  const [esr, setEsr] = useState(78);
  const [labs, setLabs] = useState<number[]>([2, 3, 4, 5]);
  const [z, setZ] = useState(1.5);
  const [mm, setMm] = useState(2.5);
  const [kg, setKg] = useState(12);
  const echoPos = z >= 2.5;
  const labCount = labs.filter((i) => i !== 1 || day >= 7).length;
  const out = kdPathway({ feverDays: day, features: f.length, ageMonths: age, crp, esr, supplemental: labCount, echoPositive: echoPos });
  const o = KD_OUT[out];
  const zc = zCategory(z, mm);
  const highRisk = age < 6 || z >= 2.5;
  const d = kdDoses(kg);
  const treat = out === 'complete' || out === 'incomplete-treat';
  const tl = (n: number) => 10 + (n - 1) * 23;
  const tog = (arr: number[], i: number) => (arr.includes(i) ? arr.filter((x) => x !== i) : [...arr, i]);
  return (
    <Frame id="kawasaki" title="Kawasaki disease pathway (AHA 2017)" sub="Fever timeline, principal features, the incomplete-KD algorithm, coronary Z-score and treatment doses." src={['im-aha-kd2017', 'im-chop-ikd', 'im-acr-kd2021', 'im-aha-kd2024']}>
      <div className="space-y-3">
        <Presets items={KD_PRESETS} onPick={(p) => { setDay(p.day); setAge(p.age); setF(p.f); setCrp(p.crp); setEsr(p.esr); setLabs(p.labs); setZ(p.z); }} />
        <svg viewBox="0 0 340 52" className="h-auto w-full" role="img" aria-label={`Fever day ${day}`}>
          {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
            <g key={n}>
              <rect x={tl(n) - 9} y={14} width={18} height={14} rx={3} fill={n <= day ? 'hsl(10 80% 55%)' : 'hsl(var(--muted))'} opacity={n <= day ? 0.85 : 1} />
              <text x={tl(n)} y={24} textAnchor="middle" fontSize={8} fill="currentColor">{n}</text>
            </g>
          ))}
          {[[4, '≥4 features'], [5, 'eval'], [7, 'infant'], [10, 'IVIG window']].map(([n, l]) => (
            <g key={String(l)}>
              <line x1={tl(Number(n)) + 9} x2={tl(Number(n)) + 9} y1={8} y2={34} stroke="hsl(var(--foreground))" strokeDasharray="2 2" strokeOpacity={0.6} />
              <text x={tl(Number(n)) + 9} y={44} textAnchor="middle" fontSize={7} fill="currentColor">{String(l)}</text>
            </g>
          ))}
          <text x={2} y={9} fontSize={7} fill="currentColor" opacity={0.6}>Fever day (day 1 = first febrile day)</text>
        </svg>
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Fever day" value={day} min={1} max={14} onChange={setDay} />
          <Slider label="Age" value={age} min={1} max={120} unit=" mo" onChange={setAge} hint={age <= 6 ? 'Infant ≤6 months: evaluate after 7 days of fever even without features' : undefined} />
        </div>
        <div>
          <div className="mb-1 text-sm font-medium">Principal features ({f.length}/5)</div>
          <div className="grid gap-1.5">{KD_FEATURES.map((x, i) => <Tick key={x} on={f.includes(i)} onClick={() => setF(tog(f, i))} label={x} />)}</div>
        </div>
        {out !== 'complete' && out !== 'below-eval' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Num label="CRP" unit="mg/dL" value={crp} step={0.1} onChange={setCrp} />
              <Num label="ESR" unit="mm/h" value={esr} onChange={setEsr} />
            </div>
            <div>
              <div className="mb-1 text-sm font-medium">Supplemental labs ({labCount}/6, need ≥3)</div>
              <div className="grid gap-1.5 sm:grid-cols-2">{KD_LABS.map((x, i) => <Tick key={x} on={labs.includes(i)} onClick={() => setLabs(tog(labs, i))} label={x} muted={i === 1 && day < 7} hint={i === 1 && day < 7 ? 'Counts only after day 7' : undefined} />)}</div>
            </div>
          </>
        )}
        <Verdict tone={o.tone} title={o.title}>{o.why}</Verdict>
        <div className="rounded-xl border p-3">
          <div className="mb-2 text-sm font-semibold">Echo: largest LAD or RCA</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Z-score" value={z} min={0} max={15} step={0.1} onChange={setZ} />
            <Slider label="Internal diameter" value={mm} min={1} max={12} step={0.5} unit=" mm" onChange={setMm} />
          </div>
          <div className="mt-2 text-sm" aria-live="polite"><span className="font-medium">{ZTXT[zc]}</span>{highRisk && <span className="ml-1 text-rose-600 dark:text-rose-400">· high risk ({age < 6 ? 'age <6 months' : ''}{age < 6 && z >= 2.5 ? ', ' : ''}{z >= 2.5 ? 'Z ≥2.5' : ''})</span>}</div>
        </div>
        <div className="rounded-xl border p-3 text-sm">
          <div className="mb-2 flex items-center justify-between gap-2"><span className="font-semibold">Treatment card</span><span className="text-xs text-muted-foreground">{treat ? 'indicated' : 'if KD is confirmed'}</span></div>
          <Slider label="Weight" value={kg} min={3} max={50} unit=" kg" onChange={setKg} />
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>IVIG 2 g/kg = <b>{d.ivigG} g</b> as one infusion over 10-12 h, within 10 days of fever onset (later if fever or inflammation persists).</li>
            <li>Aspirin until afebrile: high {d.aspHigh[0]}-{d.aspHigh[1]} mg/day or moderate {d.aspMod[0]}-{d.aspMod[1]} mg/day, divided every 6 h.</li>
            <li>Then low-dose {d.aspLow[0]}-{d.aspLow[1]} mg/day until coronaries are normal at 6-8 weeks. Avoid ibuprofen.</li>
            {highRisk && <li className="text-rose-700 dark:text-rose-300">High risk: add prednisone 2 mg/kg/day (max 60 mg) = {Math.min(60, 2 * kg)} mg/day, tapered over 15 days.</li>}
            <li>Fever ≥36 h after IVIG ends = resistance (10-20%): second IVIG 2 g/kg, or glucocorticoids or infliximab 5 mg/kg.</li>
          </ul>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════ 10. MIS-C checker + comparison */
const MISC_ORGANS = ['Cardiac: LVEF <55%, coronary dilatation/aneurysm, or raised troponin', 'Mucocutaneous: rash, mucositis, conjunctivitis', 'Shock', 'Gastrointestinal: pain, vomiting, diarrhea', 'Hematologic: platelets <150,000/µL or ALC <1,000/µL'];
const MISC_OUT: Record<MiscOutcome, { tone: Tone; title: string; body: string }> = {
  confirmed: { tone: 'stop', title: 'Confirmed MIS-C', body: 'Clinical criteria + laboratory evidence of SARS-CoV-2 (RNA or antigen within 60 days, or antibody). First tier: IVIG 2 g/kg (max 100 g) + glucocorticoid 1-2 mg/kg/day after a cardiac and fluid check.' },
  probable: { tone: 'warn', title: 'Probable MIS-C', body: 'Clinical criteria + close contact with confirmed or probable COVID-19 within 60 days, without laboratory evidence.' },
  'clinical-only': { tone: 'info', title: 'Clinical criteria met, no SARS-CoV-2 link', body: 'Not reportable as MIS-C without laboratory evidence or contact. Keep KD, TSS and sepsis in view.' },
  no: { tone: 'info', title: 'Does not meet the MIS-C clinical criteria', body: 'Needs age <21, fever ≥38.0 °C, hospitalization, CRP ≥3.0 mg/dL, ≥2 organ categories, and no more likely diagnosis.' },
};
const CMP: [string, string, string, string][] = [
  ['Trigger', 'SARS-CoV-2 in prior ~60 days', 'Unknown', 'Staphylococcal toxin'],
  ['Defining fever', '≥38.0 °C, any duration', '≥5 days (≥4 with 4 features)', '≥38.9 °C'],
  ['Defining rule', 'CRP ≥3.0 + ≥2 organ categories', '≥4 of 5 principal features or incomplete algorithm', 'Rash, hypotension, ≥3 organ systems'],
  ['Skin', 'Rash, mucositis common', 'Polymorphous rash, periungual peeling 2-3 wk', 'Diffuse macular erythroderma; desquamation 1-2 wk'],
  ['Typical age', 'School age and teens', 'Young children', 'Any age (tampon use, wounds)'],
  ['Heart', 'Ventricular dysfunction, shock', 'Coronary aneurysms', 'Shock without coronary disease'],
  ['Blood', 'Lymphopenia, low platelets', 'Platelets ≥450,000 after day 7', 'Platelets <100,000/mm³ counts as an organ system'],
  ['First treatment', 'IVIG + glucocorticoid; no 2nd IVIG if refractory', 'IVIG + aspirin; 2nd IVIG if resistant', 'Source control, antibiotics, supportive care'],
];

function Misc() {
  const [age, setAge] = useState(10);
  const [fever, setFever] = useState(true);
  const [hosp, setHosp] = useState(true);
  const [crp, setCrp] = useState(22);
  const [org, setOrg] = useState<number[]>([0, 2, 3]);
  const [lab, setLab] = useState(true);
  const [contact, setContact] = useState(false);
  const [alt, setAlt] = useState(false);
  const out = miscClassify({ age, fever, hospitalized: hosp, crp, organs: org.length, lab, contact, altDx: alt });
  const m = MISC_OUT[out];
  return (
    <Frame id="misc" title="MIS-C case definition (CDC 2023) and its look-alikes" sub="Check the CDC/CSTE criteria, then compare MIS-C with Kawasaki disease and toxic shock syndrome." src={['im-cdc-misc2023', 'im-acr-misc3', 'im-aha-kd2017', 'im-cdc-tss']}>
      <div className="space-y-3">
        <Presets items={[
          { label: 'Confirmed', v: () => { setAge(10); setFever(true); setHosp(true); setCrp(22); setOrg([0, 2, 3]); setLab(true); setContact(false); setAlt(false); } },
          { label: 'Probable', v: () => { setAge(7); setFever(true); setHosp(true); setCrp(14); setOrg([1, 3]); setLab(false); setContact(true); setAlt(false); } },
          { label: 'Other diagnosis', v: () => { setAge(15); setFever(true); setHosp(true); setCrp(18); setOrg([1, 2, 3]); setLab(false); setContact(false); setAlt(true); } },
        ]} onPick={(fn) => fn()} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Age" value={age} min={0} max={25} unit=" y" onChange={setAge} />
          <Num label="CRP" unit="mg/dL" value={crp} step={0.1} onChange={setCrp} />
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle label="Fever ≥38.0 °C" on={fever} onChange={setFever} />
          <Toggle label="Hospitalized or died" on={hosp} onChange={setHosp} />
        </div>
        <div>
          <div className="mb-1 text-sm font-medium">New organ involvement ({org.length}, need ≥2)</div>
          <div className="grid gap-1.5">{MISC_ORGANS.map((x, i) => <Tick key={x} on={org.includes(i)} onClick={() => setOrg(org.includes(i) ? org.filter((y) => y !== i) : [...org, i])} label={x} />)}</div>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle label="Lab evidence of SARS-CoV-2" on={lab} onChange={setLab} hint="RNA/antigen ≤60 days before or during admission, or antibody" />
          <Toggle label="Close contact within 60 days" on={contact} onChange={setContact} />
          <Toggle label="Another diagnosis is more likely (incl. final KD)" on={alt} onChange={setAlt} />
        </div>
        <Verdict tone={m.tone} title={m.title}>{m.body}</Verdict>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-xs">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1 pr-2" /><th className="py-1 pr-2">MIS-C</th><th className="py-1 pr-2">Kawasaki</th><th className="py-1">Staph TSS</th></tr></thead>
            <tbody>{CMP.map((r) => <tr key={r[0]} className="border-t align-top"><td className="py-1 pr-2 font-medium">{r[0]}</td><td className="py-1 pr-2">{r[1]}</td><td className="py-1 pr-2">{r[2]}</td><td className="py-1">{r[3]}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Typical age, heart and blood rows are general patterns, not case-definition items.</p>
      </div>
    </Frame>
  );
}

export const TOOLS_IMMUNE: Record<string, () => ReactElement> = {
  'sle-criteria': () => <SleCriteria />,
  'autoab': () => <AutoAb />,
  'complement': () => <Complement />,
  'joint-map': () => <JointMap />,
  'ra-criteria': () => <RaCriteria />,
  'vessel-map': () => <VesselMap />,
  'anca-criteria': () => <AncaCriteria />,
  'gca-criteria': () => <GcaCriteria />,
  'kawasaki': () => <Kawasaki />,
  'misc': () => <Misc />,
};
