import { useEffect } from 'react';
import { Cite } from '@/components/ui/Cite';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';

interface F { name: string; formula: string; example: string; note?: string }
const GROUPS: { title: string; src: string[]; items: F[] }[] = [
  {
    title: 'Acid-base',
    src: ['cr-berend2014', 'cr-winters1967', 'cr-figge1998'],
    items: [
      { name: 'Anion gap', formula: 'AG = Na − (Cl + HCO₃)', example: 'Na 138, Cl 100, HCO₃ 10 → 28', note: 'The normal range depends on the analyzer; know your lab’s.' },
      { name: 'Albumin-corrected AG', formula: 'AGc = AG + 2.5 × (4 − albumin g/dL)', example: 'AG 12, albumin 2.0 → 17', note: 'Each 1 g/dL fall in albumin hides about 2.5 mEq/L of gap.' },
      { name: 'Delta ratio', formula: 'ΔAG / ΔHCO₃ = (AG − 12) / (24 − HCO₃)', example: 'AG 28, HCO₃ 10 → 16 / 14 ≈ 1.1 (pure HAGMA)', note: '<0.4 normal-gap acidosis; 0.4–0.8 mixed HAGMA and normal-gap; 0.8–2 pure HAGMA; >2 added metabolic alkalosis or chronic respiratory acidosis.' },
      { name: 'Winter’s formula', formula: 'expected PaCO₂ = 1.5 × HCO₃ + 8 ± 2', example: 'HCO₃ 10 → 21–25 mmHg; PaCO₂ 32 means an added respiratory acidosis' },
      { name: 'Metabolic alkalosis', formula: 'PaCO₂ rises ≈ 0.7 per 1 mEq/L rise in HCO₃', example: 'HCO₃ 34 (+10) → PaCO₂ ≈ 47', note: 'Compensation rarely pushes PaCO₂ above 55.' },
      { name: 'Respiratory acidosis', formula: 'HCO₃ rises 1 (acute) or 3.5 (chronic) per 10 mmHg PaCO₂ rise', example: 'PaCO₂ 60 chronic → HCO₃ ≈ 31' },
      { name: 'Respiratory alkalosis', formula: 'HCO₃ falls 2 (acute) or 4 (chronic) per 10 mmHg PaCO₂ fall', example: 'PaCO₂ 30 acute → HCO₃ ≈ 22' },
    ],
  },
  {
    title: 'Osmolality and sodium',
    src: ['cr-purssell2001', 'tx-hoffman-1993', 'cr-katz1973', 'cr-hillier1999', 'cr-ada2024'],
    items: [
      { name: 'Calculated osmolality', formula: '2 × Na + glucose/18 + BUN/2.8 (+ ethanol/3.7), all mg/dL', example: 'Na 140, glucose 90, BUN 14, ethanol 0 → 290' },
      { name: 'Osmolal gap', formula: 'measured − calculated osmolality', example: 'Measured 330, calculated 290 → 40', note: 'Healthy people: −2 ± 6. A normal gap never excludes a toxic alcohol; the gap shrinks as the parent alcohol is metabolized.' },
      { name: 'Effective osmolality (tonicity)', formula: '2 × Na + glucose/18', example: 'Na 145, glucose 900 → 340', note: 'Urea crosses cell membranes, so it is left out. HHS: >300 mOsm/kg.' },
      { name: 'Corrected sodium', formula: 'Na + 1.6 × (glucose − 100)/100  (Hillier: 2.4)', example: 'Na 130, glucose 600 → 138 (1.6) or 142 (2.4)', note: 'Falling glucose should raise the measured Na; a falling corrected Na during treatment raises cerebral edema concern in children.' },
    ],
  },
  {
    title: 'Toxicology',
    src: ['eb-dart2023', 'tx-acetadote', 'tx-digifab', 'eb-drew2010', 'tx-fomepizole'],
    items: [
      { name: 'Acetaminophen units', formula: 'µmol/L = µg/mL × 6.614', example: '150 µg/mL → 992 µmol/L' },
      { name: 'Rumack-Matthew treatment line', formula: '150 µg/mL at 4 h, halving every 4 h', example: '75 at 8 h, 37.5 at 12 h, ≈4.7 at 24 h', note: 'Single acute ingestion with a known time only.' },
      { name: 'IV acetylcysteine (21 h)', formula: '300 mg/kg total: two-bag 200 mg/kg over 4 h, then 100 mg/kg over 16 h', example: '70 kg → 14 g, then 7 g', note: 'Dose patients over 100 kg as 100 kg (label).' },
      { name: 'Digoxin Fab vials (from level)', formula: 'vials = level (ng/mL) × weight (kg) / 100', example: '4 ng/mL × 70 kg / 100 = 2.8 → 3 vials' },
      { name: 'Digoxin Fab vials (from dose)', formula: 'vials = mg ingested × 0.8 / 0.5', example: '10 mg tablets → 16 vials', note: 'Each vial binds about 0.5 mg; 0.8 is tablet bioavailability.' },
      { name: 'QTc (Bazett)', formula: 'QT / √RR (seconds)', example: 'QT 400 ms, HR 100 (RR 0.6 s) → 516 ms', note: 'Overcorrects above about 85/min; Fridericia (QT / ∛RR) gives 474 ms here.' },
      { name: 'Fomepizole', formula: '15 mg/kg load, then 10 mg/kg every 12 h × 4, then 15 mg/kg every 12 h', example: '80 kg → 1,200 mg, then 800 mg', note: 'Dose every 4 h during hemodialysis.' },
    ],
  },
];

export default function Formulas() {
  const visit = useProgress((s) => s.visit);
  useEffect(() => visit('formulas'), [visit]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Formulas</h1>
        <p className="mt-1 text-muted-foreground">The bedside formulas, each with a worked example. Calculators sit at the bottom.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{g.title}</h2><Cite ids={g.src} /></div>
          <div className="overflow-hidden rounded-2xl border">
            {g.items.map((f) => (
              <div key={f.name} className="grid gap-1 border-b p-3 last:border-b-0 sm:grid-cols-[11rem_1fr]">
                <div className="text-sm font-semibold">{f.name}</div>
                <div className="space-y-0.5 text-sm">
                  <code className="block rounded bg-muted px-2 py-1 font-mono text-[13px]">{f.formula}</code>
                  <div className="text-muted-foreground">e.g. {f.example}</div>
                  {f.note && <div className="text-xs text-muted-foreground">{f.note}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Calculators</h2>
        {TOOLS['na-osm']()}
        {TOOLS['osm-gap']()}
        {TOOLS['digifab']()}
      </section>
    </div>
  );
}
