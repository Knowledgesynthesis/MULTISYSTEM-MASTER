/* eslint-disable react-refresh/only-export-components -- the tool registry lives with its components by design */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Segmented, Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn, hsl } from '@/lib/utils';
import {
  CIWA_MAX, alcoholGapCourse, anionGap, calculatedOsmolality, ciwaBand, ciwaTotal, digifabFromAmount,
  digifabFromLevel, extripSalicylate, highDoseInsulin, nacOral, nacThreeBag, nacTwoBag, osmolalGap,
  salToMgDl, salToMmol, salicylateIonizedFraction,
} from '@/lib/clinical/tox';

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

/** Tick-box list: the verdict beside it only turns green when every item is ticked. */
function CheckList({ items, checked, onToggle }: { items: { id: string; label: string }[]; checked: string[]; onToggle: (id: string) => void }) {
  return (
    <ul className="space-y-1.5">
      {items.map((i) => {
        const on = checked.includes(i.id);
        return (
          <li key={i.id}>
            <button
              type="button" onClick={() => onToggle(i.id)} aria-pressed={on}
              className={cn('flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-emerald-500/50 bg-emerald-500/10' : 'hover:bg-muted')}
            >
              <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border', on && 'border-emerald-600 bg-emerald-600 text-white')}>
                {on && <Check className="h-3 w-3" />}
              </span>
              <span>{i.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function KeyVal({ rows }: { rows: { k: string; v: ReactNode }[] }) {
  return (
    <dl className="divide-y text-sm">
      {rows.map((r) => (
        <div key={r.k} className="flex flex-wrap justify-between gap-x-4 py-1.5">
          <dt className="text-muted-foreground">{r.k}</dt>
          <dd className="text-right font-medium">{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ═══════════════════ 1. Toxidrome finder ═══════════════════ */

type Axis = 'pupils' | 'skin' | 'temp' | 'hr' | 'bp' | 'bowel' | 'mental' | 'tone' | 'resp';

const AXES: { id: Axis; label: string; options: { v: string; l: string }[] }[] = [
  { id: 'pupils', label: 'Pupils', options: [{ v: 'miosis', l: 'Pinpoint' }, { v: 'normal', l: 'Normal' }, { v: 'mydriasis', l: 'Dilated' }] },
  { id: 'skin', label: 'Skin', options: [{ v: 'dry', l: 'Dry, flushed' }, { v: 'normal', l: 'Normal' }, { v: 'wet', l: 'Sweaty' }] },
  { id: 'temp', label: 'Temperature', options: [{ v: 'low', l: 'Low' }, { v: 'normal', l: 'Normal' }, { v: 'high', l: 'Febrile' }] },
  { id: 'hr', label: 'Heart rate', options: [{ v: 'brady', l: 'Slow' }, { v: 'normal', l: 'Normal' }, { v: 'tachy', l: 'Fast' }] },
  { id: 'bp', label: 'Blood pressure', options: [{ v: 'low', l: 'Low' }, { v: 'normal', l: 'Normal' }, { v: 'high', l: 'High' }] },
  { id: 'bowel', label: 'Bowel sounds', options: [{ v: 'absent', l: 'Silent' }, { v: 'normal', l: 'Normal' }, { v: 'loud', l: 'Loud' }] },
  { id: 'mental', label: 'Mental status', options: [{ v: 'depressed', l: 'Depressed' }, { v: 'normal', l: 'Normal' }, { v: 'agitated', l: 'Agitated' }, { v: 'delirium', l: 'Delirium' }] },
  { id: 'tone', label: 'Tone', options: [{ v: 'normal', l: 'Normal' }, { v: 'rigid', l: 'Rigid' }, { v: 'clonus', l: 'Clonus' }, { v: 'fascic', l: 'Fasciculations' }] },
  { id: 'resp', label: 'Breathing', options: [{ v: 'low', l: 'Slow, shallow' }, { v: 'normal', l: 'Normal' }, { v: 'high', l: 'Fast, deep' }] },
];

type Findings = Record<Axis, string>;
const NEUTRAL: Findings = { pupils: 'normal', skin: 'normal', temp: 'normal', hr: 'normal', bp: 'normal', bowel: 'normal', mental: 'normal', tone: 'normal', resp: 'normal' };

interface Profile { name: string; hue: number; expect: Partial<Record<Axis, string[]>>; next: string; src: string[] }

const PROFILES: Profile[] = [
  {
    name: 'Anticholinergic', hue: 25,
    expect: { pupils: ['mydriasis'], skin: ['dry'], temp: ['high'], hr: ['tachy'], bowel: ['absent'], mental: ['delirium', 'agitated'], tone: ['normal'] },
    next: 'Benzodiazepines and cooling. With true delirium and a narrow QRS, physostigmine 2 mg IV at no more than 1 mg/min (child 0.02 mg/kg, maximum 2 mg), atropine at the bedside.',
    src: ['tx-physostigmine', 'tx-burns-2000'],
  },
  {
    name: 'Sympathomimetic', hue: 350,
    expect: { pupils: ['mydriasis'], skin: ['wet'], temp: ['high'], hr: ['tachy'], bp: ['high'], bowel: ['loud', 'normal'], mental: ['agitated'], resp: ['high'] },
    next: 'Benzodiazepines (Class I for cocaine chest pain), fluids, active cooling. No beta-blocker, labetalol included, in the acute setting.',
    src: ['tx-cocaine-2008'],
  },
  {
    name: 'Cholinergic', hue: 140,
    expect: { pupils: ['miosis'], skin: ['wet'], hr: ['brady'], bp: ['low', 'normal'], bowel: ['loud'], mental: ['depressed'], tone: ['fascic'], resp: ['low'] },
    next: 'Atropine 1-3 mg IV doubled every 5 min until the chest is clear, heart rate above 80/min and systolic above 80 mmHg, then 10-20% of the load per hour. Pralidoxime 1-2 g (child 20-50 mg/kg) once atropine works.',
    src: ['tx-eddleston-2008', 'tx-protopam'],
  },
  {
    name: 'Opioid', hue: 210,
    expect: { pupils: ['miosis'], skin: ['normal'], temp: ['normal', 'low'], hr: ['brady', 'normal'], bowel: ['absent'], mental: ['depressed'], resp: ['low'] },
    next: 'Ventilate, then naloxone 0.4-2 mg IV (child 0.01 mg/kg, then 0.1 mg/kg) titrated to breathing. Watch for re-sedation as naloxone wears off.',
    src: ['tx-naloxone'],
  },
  {
    name: 'Sedative-hypnotic', hue: 265,
    expect: { pupils: ['normal'], skin: ['normal'], temp: ['normal'], hr: ['normal'], bp: ['normal', 'low'], bowel: ['normal'], mental: ['depressed'], resp: ['normal', 'low'] },
    next: 'Supportive care and an airway watch. Flumazenil is contraindicated with signs of serious cyclic antidepressant overdose, or when the benzodiazepine is treating a life-threatening condition.',
    src: ['tx-flumazenil'],
  },
  {
    name: 'Serotonin toxicity', hue: 300,
    expect: { pupils: ['mydriasis'], skin: ['wet'], temp: ['high'], hr: ['tachy'], bp: ['high'], bowel: ['loud'], mental: ['agitated'], tone: ['clonus'] },
    next: 'Stop the serotonergic drugs, give benzodiazepines, cyproheptadine 12 mg then 2 mg every 2 h. Above 41.1 °C sedate, paralyse and intubate. No antipyretics, no restraints.',
    src: ['tx-hunter-2003', 'tx-boyer-2005'],
  },
];

const PRESETS: { label: string; f: Findings }[] = [
  { label: 'Diphenhydramine', f: { ...NEUTRAL, pupils: 'mydriasis', skin: 'dry', temp: 'high', hr: 'tachy', bowel: 'absent', mental: 'delirium' } },
  { label: 'Cocaine', f: { ...NEUTRAL, pupils: 'mydriasis', skin: 'wet', temp: 'high', hr: 'tachy', bp: 'high', bowel: 'loud', mental: 'agitated', resp: 'high' } },
  { label: 'Organophosphate', f: { ...NEUTRAL, pupils: 'miosis', skin: 'wet', hr: 'brady', bp: 'low', bowel: 'loud', mental: 'depressed', tone: 'fascic', resp: 'low' } },
  { label: 'Fentanyl', f: { ...NEUTRAL, pupils: 'miosis', hr: 'brady', bowel: 'absent', mental: 'depressed', resp: 'low' } },
  { label: 'Sertraline + linezolid', f: { ...NEUTRAL, pupils: 'mydriasis', skin: 'wet', temp: 'high', hr: 'tachy', bp: 'high', bowel: 'loud', mental: 'agitated', tone: 'clonus' } },
];

function axLabel(a: Axis, v: string) {
  const ax = AXES.find((x) => x.id === a);
  return `${ax?.label}: ${ax?.options.find((o) => o.v === v)?.l ?? v}`;
}

/** Body figure that redraws from the findings: pupil size, skin, sweat, bowel sounds, vitals. */
function BodyFigure({ f }: { f: Findings }) {
  const pupilR = f.pupils === 'miosis' ? 2 : f.pupils === 'mydriasis' ? 7 : 4.5;
  const skinFill = f.skin === 'dry' && f.temp === 'high' ? hsl(10, 75, 60, 0.35) : f.skin === 'wet' ? hsl(200, 70, 60, 0.25) : hsl(220, 10, 60, 0.18);
  const bowelWaves = f.bowel === 'loud' ? 3 : f.bowel === 'normal' ? 1 : 0;
  const mentalLabel = AXES.find((a) => a.id === 'mental')?.options.find((o) => o.v === f.mental)?.l ?? '';
  return (
    <svg viewBox="0 0 320 200" className="h-auto w-full" role="img"
      aria-label={`Patient figure. ${AXES.map((a) => axLabel(a.id, f[a.id])).join('. ')}`}>
      <ellipse cx="90" cy="42" rx="30" ry="33" fill={skinFill} stroke="currentColor" strokeOpacity=".35" />
      <path d="M90 75 C 60 85 55 120 58 170 L122 170 C125 120 120 85 90 75 Z" fill={skinFill} stroke="currentColor" strokeOpacity=".35" />
      <circle cx="78" cy="38" r="9" fill="white" stroke="currentColor" strokeOpacity=".4" />
      <circle cx="102" cy="38" r="9" fill="white" stroke="currentColor" strokeOpacity=".4" />
      <circle cx="78" cy="38" r={pupilR} fill="#111" />
      <circle cx="102" cy="38" r={pupilR} fill="#111" />
      {f.skin === 'wet' && [0, 1, 2].map((k) => <circle key={k} cx={60 + k * 2} cy={24 + k * 13} r="3" fill={hsl(200, 80, 55)} />)}
      {f.skin === 'dry' && <text x="122" y="30" className="fill-current text-[9px] opacity-70">dry, flushed</text>}
      {Array.from({ length: bowelWaves }).map((_, k) => (
        <path key={k} d={`M${98 + k * 10} 132 q 5 -7 10 0`} fill="none" stroke={hsl(140, 60, 45)} strokeWidth="1.6" opacity={0.9 - k * 0.2} />
      ))}
      {bowelWaves === 0 && <text x="98" y="135" className="fill-current text-[9px] opacity-70">silent</text>}
      {f.tone !== 'normal' && (
        <text x="56" y="186" className="fill-current text-[9px] font-semibold opacity-80">
          {f.tone === 'clonus' ? 'clonus, legs worse' : f.tone === 'rigid' ? 'lead-pipe rigidity' : 'fasciculations'}
        </text>
      )}
      <g className="fill-current text-[10px]">
        <text x="190" y="30">Temp {f.temp === 'high' ? '39.2 °C' : f.temp === 'low' ? '35.4 °C' : '36.8 °C'}</text>
        <text x="190" y="52">HR {f.hr === 'tachy' ? '128/min' : f.hr === 'brady' ? '44/min' : '78/min'}</text>
        <text x="190" y="74">BP {f.bp === 'high' ? '186/104' : f.bp === 'low' ? '82/48' : '124/76'}</text>
        <text x="190" y="96">RR {f.resp === 'high' ? '34/min' : f.resp === 'low' ? '7/min' : '16/min'}</text>
        <text x="190" y="118">{mentalLabel}</text>
      </g>
      <rect x="190" y="140" width="110" height="10" rx="5" fill="currentColor" opacity=".12" />
      <rect x="190" y="140" width={f.temp === 'high' ? 104 : f.temp === 'low' ? 26 : 62} height="10" rx="5"
        fill={f.temp === 'high' ? hsl(10, 80, 55) : f.temp === 'low' ? hsl(210, 75, 55) : hsl(140, 60, 45)} />
      <text x="190" y="166" className="fill-current text-[9px] opacity-70">core temperature</text>
    </svg>
  );
}

function ToxidromeFinder() {
  const [f, setF] = useState<Findings>({ ...NEUTRAL });
  const set = (a: Axis, v: string) => setF((p) => ({ ...p, [a]: v }));

  const ranked = useMemo(() => PROFILES.map((p) => {
    const axes = Object.keys(p.expect) as Axis[];
    const matched = axes.filter((a) => p.expect[a]!.includes(f[a]));
    const missed = axes.filter((a) => !p.expect[a]!.includes(f[a]));
    return { p, matched, missed, score: matched.length / axes.length };
  }).sort((a, b) => b.score - a.score), [f]);

  const top = ranked[0];
  const anyFinding = AXES.some((a) => f[a.id] !== NEUTRAL[a.id]);

  return (
    <Frame id="toxidrome" title="Toxidrome finder" sub="Set what you find; read the ranked pattern" src={['tx-physostigmine', 'tx-naloxone', 'tx-epa-op']}>
      <div className="mb-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => <Button key={p.label} variant="outline" onClick={() => setF({ ...p.f })}>{p.label}</Button>)}
        <Button variant="ghost" onClick={() => setF({ ...NEUTRAL })}><RotateCcw className="h-4 w-4" /> Clear</Button>
      </div>

      <div className="rounded-xl bg-muted/40 p-2"><BodyFigure f={f} /></div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {AXES.map((a) => <Segmented key={a.id} label={a.label} value={f[a.id]} options={a.options} onChange={(v) => set(a.id, v)} />)}
      </div>

      <div className="mt-4 space-y-2">
        {!anyFinding ? (
          <Verdict tone="info" title="No findings set">Tap a preset, or start with pupils, skin and bowel sounds: those three separate most of the classes.</Verdict>
        ) : (
          <Verdict tone={top.score >= 0.75 ? 'ok' : top.score >= 0.5 ? 'warn' : 'info'} title={`Best fit: ${top.p.name} — ${top.matched.length} of ${top.matched.length + top.missed.length} features`}>
            {top.score < 0.5 ? 'This pattern fits no class well. Look for a co-ingestant, or for a non-toxicologic cause.' : top.p.next}
          </Verdict>
        )}
        {anyFinding && ranked.map((r) => (
          <details key={r.p.name} className="rounded-xl border p-2" open={r === top}>
            <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium">
              <span>{r.p.name}</span>
              <span className="flex items-center gap-2">
                <span className="block h-2 w-24 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full" style={{ width: `${r.score * 100}%`, background: hsl(r.p.hue, 70, 50) }} />
                </span>
                <span className="tabular-nums text-xs text-muted-foreground">{Math.round(r.score * 100)}%</span>
              </span>
            </summary>
            <div className="mt-2 space-y-1 text-xs">
              <div><span className="font-semibold text-emerald-700 dark:text-emerald-300">Fits: </span>{r.matched.map((a) => axLabel(a, f[a])).join(' · ') || 'nothing yet'}</div>
              <div><span className="font-semibold text-rose-700 dark:text-rose-300">Against: </span>{r.missed.map((a) => `${axLabel(a, f[a])}, expected ${r.p.expect[a]!.join(' or ')}`).join(' · ') || 'nothing'}</div>
              <div className="pt-1"><span className="font-semibold">Next: </span>{r.p.next}</div>
              <Cite ids={r.p.src} className="pt-1" />
            </div>
          </details>
        ))}
      </div>
    </Frame>
  );
}

/* ═══════════════════ 2. Antidote cards and quiz ═══════════════════ */

interface AntidoteCard { toxin: string; antidote: string; adult: string; peds: string; trigger: string; caution: string; src: string[] }

const ANTIDOTES: AntidoteCard[] = [
  { toxin: 'Diphenhydramine, benztropine, jimson weed', antidote: 'Physostigmine', adult: '2 mg IV at no more than 1 mg/min', peds: '0.02 mg/kg at no more than 0.5 mg/min, repeated to a maximum of 2 mg', trigger: 'Antimuscarinic delirium with a narrow QRS', caution: 'Barred when the ECG shows sodium-channel blockade: asystole has followed its use in tricyclic poisoning. Keep atropine at the bedside.', src: ['tx-physostigmine', 'tx-pentel-1980'] },
  { toxin: 'Organophosphate or carbamate pesticide', antidote: 'Atropine, then pralidoxime', adult: 'Atropine 1-3 mg IV doubled every 5 min; pralidoxime 1-2 g over 15-30 min', peds: 'Atropine 0.02 mg/kg doubled every 5 min; pralidoxime 20-50 mg/kg then 10-20 mg/kg/h', trigger: 'Bronchorrhoea and wheeze — a wet chest, not the pupil size', caution: 'The endpoint is a clear chest, heart rate above 80/min and systolic above 80 mmHg. Watch for the intermediate syndrome at 24-96 h.', src: ['tx-eddleston-2008', 'tx-protopam', 'tx-epa-op'] },
  { toxin: 'Opioid', antidote: 'Naloxone', adult: '0.4-2 mg IV, repeated every 2-3 min', peds: '0.01 mg/kg, then 0.1 mg/kg if there is no response', trigger: 'Hypoventilation, not sedation alone', caution: 'Titrate to breathing. Re-sedation follows when naloxone wears off before the opioid.', src: ['tx-naloxone'] },
  { toxin: 'Benzodiazepine, isolated and iatrogenic', antidote: 'Flumazenil', adult: '0.2 mg over 30 s, then 0.3 mg, then 0.5 mg at 1-min intervals; most respond to 1-3 mg', peds: 'Not a routine overdose antidote; discuss with a poison centre', trigger: 'Reversal of procedural sedation in a patient not on chronic benzodiazepines', caution: 'Contraindicated with signs of serious cyclic antidepressant overdose, or when the benzodiazepine treats status epilepticus or raised intracranial pressure.', src: ['tx-flumazenil'] },
  { toxin: 'Cyanide, smoke inhalation', antidote: 'Hydroxocobalamin', adult: '5 g IV over 15 min, a second 5 g if needed', peds: '70 mg/kg is used outside the United States; US paediatric use is not established', trigger: 'Fire exposure with a high lactate and shock', caution: 'Stains skin and urine red and interferes with colorimetric assays.', src: ['tx-cyanokit'] },
  { toxin: 'Benzocaine, dapsone, nitrites', antidote: 'Methylene blue', adult: '1 mg/kg IV over 5-30 min, repeatable once at 1 h, maximum two doses', peds: '1 mg/kg, same limits', trigger: 'Methaemoglobinaemia: cyanosis with a saturation gap that oxygen does not fix', caution: 'Contraindicated in G6PD deficiency, and boxed for serotonin syndrome with serotonergic drugs.', src: ['tx-provayblue'] },
  { toxin: 'Sulfonylurea', antidote: 'Octreotide, with dextrose', adult: '50 µg subcutaneously or IV, then three further 50 µg doses every 6 h', peds: '1-1.5 µg/kg, then 2-3 doses 6 h apart', trigger: 'Recurrent hypoglycaemia after dextrose alone', caution: 'Dextrose alone provokes more insulin release; octreotide shuts it off.', src: ['tx-octreotide-2012'] },
  { toxin: 'Iron', antidote: 'Deferoxamine', adult: 'Infusion up to 15 mg/kg/h, maximum 6000 mg in 24 h', peds: 'Same rate ceiling', trigger: 'Shock, acidosis or a high iron level after a large ingestion', caution: 'Infusions beyond 24 h are linked with acute respiratory distress syndrome.', src: ['tx-desferal'] },
  { toxin: 'Methanol, ethylene glycol', antidote: 'Fomepizole', adult: '15 mg/kg load, then 10 mg/kg every 12 h for four doses, then 15 mg/kg every 12 h', peds: 'Same mg/kg schedule', trigger: 'Suspected ingestion with an osmolal or anion gap, before the confirmatory level', caution: 'Every 4 h during haemodialysis, because fomepizole is dialysable.', src: ['tx-fomepizole'] },
  { toxin: 'Digoxin', antidote: 'Digoxin immune Fab', adult: 'Vials = level × kg / 100, or 20 vials empirically for an unknown acute ingestion', peds: '6 vials at 20 kg or more, 1 vial under 20 kg, for chronic toxicity', trigger: 'Life-threatening dysrhythmia, or potassium above 5.5 mEq/L with progressive symptoms', caution: 'Levels rise and stay high after Fab, because the assay measures bound drug.', src: ['tx-digifab'] },
  { toxin: 'Acetaminophen', antidote: 'Acetylcysteine', adult: '150 mg/kg over 1 h, 50 mg/kg over 4 h, 100 mg/kg over 16 h, capped at 100 kg', peds: 'Same mg/kg, with reduced diluent volumes below 40 kg', trigger: 'A level above the treatment line, or a reported ingestion above 200 mg/kg or 10 g', caution: 'Stop only when the drug is under 10 µg/mL, aminotransferases are improving and the INR is under 2.0.', src: ['tx-acetadote', 'tx-dart-2023', 'tx-acmt-2026'] },
  { toxin: 'Local anaesthetic, bupivacaine', antidote: 'Intravenous lipid emulsion', adult: '1.5 mL/kg of 20% emulsion, then 0.25 mL/kg/min', peds: 'Same mL/kg', trigger: 'Cardiac arrest or life-threatening toxicity, after ACLS has started', caution: 'Not first line for tricyclics, calcium channel blockers or cocaine.', src: ['tx-ile-2016'] },
];

function AntidoteTool() {
  const [mode, setMode] = useState<'cards' | 'quiz'>('cards');
  const [pick, setPick] = useState(0);
  const [qi, setQi] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  const order = useMemo(() => ANTIDOTES.map((_, k) => (k * 5 + 3) % ANTIDOTES.length), []);
  const q = ANTIDOTES[order[qi % ANTIDOTES.length]];
  const options = useMemo(() => {
    const names = ANTIDOTES.map((x) => x.antidote).filter((n) => n !== q.antidote);
    const wrong = [0, 1, 2].map((k) => names[(qi * 3 + k * 4) % names.length]);
    return Array.from(new Set([q.antidote, ...wrong])).sort((a, b) => (a.length + a.charCodeAt(0) + qi) - (b.length + b.charCodeAt(0) + qi));
  }, [q, qi]);

  const a = ANTIDOTES[pick];

  return (
    <Frame id="antidote" title="Antidotes" sub="Toxin, dose, and the trigger that earns the drug" src={['tx-naloxone', 'tx-cyanokit', 'tx-fomepizole']}>
      <Segmented value={mode} options={[{ v: 'cards', l: 'Cards' }, { v: 'quiz', l: 'Quiz' }]} onChange={(v) => setMode(v)} />

      {mode === 'cards' ? (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ANTIDOTES.map((x, k) => (
              <button key={x.toxin} type="button" onClick={() => setPick(k)}
                className={cn('rounded-full border px-2.5 py-1 text-xs transition', k === pick ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>
                {x.antidote}
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-xl border p-3" aria-live="polite">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{a.toxin}</div>
            <div className="text-lg font-semibold">{a.antidote}</div>
            <div className="mt-2"><KeyVal rows={[{ k: 'Adult', v: a.adult }, { k: 'Child', v: a.peds }, { k: 'Trigger', v: a.trigger }]} /></div>
            <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-sm">{a.caution}</p>
            <Cite ids={a.src} className="mt-2" />
          </div>
        </>
      ) : (
        <div className="mt-3" aria-live="polite">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Question {(qi % ANTIDOTES.length) + 1} of {ANTIDOTES.length}</span><span>{score} right</span>
          </div>
          <div className="rounded-xl border-2 border-dashed p-3 text-sm">
            <span className="font-medium">{q.toxin}</span>
            <span className="block text-muted-foreground">{q.trigger}</span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {options.map((o) => {
              const right = answer !== null && o === q.antidote;
              const wrong = answer === o && o !== q.antidote;
              return (
                <button key={o} type="button" disabled={answer !== null}
                  onClick={() => { setAnswer(o); if (o === q.antidote) setScore((s) => s + 1); }}
                  className={cn('flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-sm transition', answer === null && 'hover:border-primary hover:bg-primary/5', right && 'border-emerald-500 bg-emerald-500/10', wrong && 'border-rose-500 bg-rose-500/10')}>
                  {o}
                  {right && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                  {wrong && <X className="h-4 w-4 shrink-0 text-rose-600" />}
                </button>
              );
            })}
          </div>
          {answer !== null && (
            <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm">
              <div><span className="font-semibold">{q.antidote}: </span>{q.adult}</div>
              <div className="text-muted-foreground">Child: {q.peds}</div>
              <div className="mt-1">{q.caution}</div>
              <div className="mt-2 flex justify-end"><Button onClick={() => { setQi(qi + 1); setAnswer(null); }}>Next</Button></div>
            </div>
          )}
        </div>
      )}
    </Frame>
  );
}

/* ═══════════════════ 3. Hyperthermic syndromes ═══════════════════ */

interface Syndrome { id: string; name: string; hue: number; onset: string; drug: string; tone: string; reflex: string; pupils: string; skin: string; bowel: string; treat: string; src: string[] }

const SYNDROMES: Syndrome[] = [
  { id: 'ss', name: 'Serotonin toxicity', hue: 300, onset: 'Under 12 h from a drug change', drug: 'SSRI, MAOI, linezolid, tramadol', tone: 'Increased, legs worse', reflex: 'Hyperreflexia, clonus', pupils: 'Dilated', skin: 'Sweaty', bowel: 'Loud, diarrhoea', treat: 'Benzodiazepines; cyproheptadine 12 mg then 2 mg every 2 h, maintenance 8 mg every 6 h. Above 41.1 °C sedate, paralyse and intubate. No antipyretics and no restraints.', src: ['tx-hunter-2003', 'tx-boyer-2005'] },
  { id: 'nms', name: 'Neuroleptic malignant syndrome', hue: 265, onset: '1-3 days, within 72 h of exposure', drug: 'Dopamine antagonist, or agonist withdrawal', tone: 'Lead-pipe rigidity', reflex: 'Normal or reduced, bradykinesia', pupils: 'Normal', skin: 'Sweaty, pale', bowel: 'Normal or reduced', treat: 'Stop the antagonist, cool, give fluids and benzodiazepines, and watch for rhabdomyolysis. The consensus criteria weight exposure 20, fever 18, rigidity 17 and mental status 13.', src: ['tx-nms-2011', 'tx-boyer-2005'] },
  { id: 'ach', name: 'Anticholinergic', hue: 25, onset: 'Within hours of ingestion', drug: 'Diphenhydramine, benztropine, tricyclic', tone: 'Normal', reflex: 'Normal', pupils: 'Dilated', skin: 'Dry, flushed', bowel: 'Silent, retention', treat: 'Benzodiazepines and cooling; physostigmine 2 mg IV (child 0.02 mg/kg) for delirium when the QRS is narrow.', src: ['tx-physostigmine', 'tx-burns-2000'] },
  { id: 'sym', name: 'Sympathomimetic', hue: 350, onset: 'Minutes to hours', drug: 'Cocaine, amphetamine, cathinone', tone: 'Normal, or agitated rigidity', reflex: 'Normal', pupils: 'Dilated', skin: 'Sweaty', bowel: 'Normal or loud', treat: 'Benzodiazepines, fluids and active cooling. No beta-blocker, labetalol included, in acute cocaine toxicity.', src: ['tx-cocaine-2008'] },
  { id: 'mh', name: 'Malignant hyperthermia', hue: 140, onset: 'Minutes, during anaesthesia', drug: 'Volatile agent or succinylcholine', tone: 'Masseter spasm, generalised rigidity', reflex: 'Normal', pupils: 'Normal', skin: 'Mottled, sweaty', bowel: 'Normal', treat: 'Stop the trigger; dantrolene (label minimum 1 mg/kg to a cumulative 10 mg/kg, MHAUS advises starting at 2.5 mg/kg), 100% oxygen at 10 L/min, cool to below 38 °C, treat hyperkalaemia and acidosis.', src: ['tx-dantrolene', 'tx-mhaus'] },
];

const SYN_ROWS: { k: string; f: (s: Syndrome) => string }[] = [
  { k: 'Onset', f: (s) => s.onset },
  { k: 'Drug', f: (s) => s.drug },
  { k: 'Tone', f: (s) => s.tone },
  { k: 'Reflexes', f: (s) => s.reflex },
  { k: 'Pupils', f: (s) => s.pupils },
  { k: 'Skin', f: (s) => s.skin },
  { k: 'Bowel', f: (s) => s.bowel },
];

const HUNTER_NODES: Record<string, TreeNode> = {
  agent: {
    q: 'Has the patient taken a serotonergic agent?',
    help: 'SSRI, SNRI, MAOI, tramadol, linezolid, triptan, lithium, methylene blue, MDMA.',
    options: [
      { label: 'Yes', next: 'spont' },
      { label: 'No', result: { tone: 'info', title: 'The criteria do not apply', body: 'The Hunter rules start from a serotonergic agent. Without one, work through the other hyperthermic syndromes: a dopamine antagonist, an anaesthetic trigger, an antimuscarinic drug or a sympathomimetic.', src: ['tx-hunter-2003'] } },
    ],
  },
  spont: {
    q: 'Spontaneous clonus?',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Serotonin toxicity established', body: 'Spontaneous clonus alone meets the criteria. Stop the serotonergic drugs, give benzodiazepines and cyproheptadine 12 mg then 2 mg every 2 h. The rules are 84% sensitive and 97% specific.', src: ['tx-hunter-2003', 'tx-boyer-2005'] } },
      { label: 'No', next: 'induc' },
    ],
  },
  induc: {
    q: 'Inducible clonus with agitation or diaphoresis?',
    help: 'Rapid passive dorsiflexion of the ankle; clonus is lower-limb predominant.',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Serotonin toxicity established', body: 'Inducible clonus with agitation or diaphoresis meets the criteria. Benzodiazepines, cyproheptadine and active cooling; above 41.1 °C sedate, paralyse and intubate.', src: ['tx-hunter-2003', 'tx-boyer-2005'] } },
      { label: 'No', next: 'ocular' },
    ],
  },
  ocular: {
    q: 'Ocular clonus with agitation or diaphoresis?',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Serotonin toxicity established', body: 'Ocular clonus — slow, continuous, horizontal eye movements — with agitation or diaphoresis meets the criteria.', src: ['tx-hunter-2003'] } },
      { label: 'No', next: 'tremor' },
    ],
  },
  tremor: {
    q: 'Tremor with hyperreflexia?',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Serotonin toxicity established', body: 'Tremor with hyperreflexia meets the criteria without any clonus. Stop the agents and treat with benzodiazepines.', src: ['tx-hunter-2003'] } },
      { label: 'No', next: 'hyper' },
    ],
  },
  hyper: {
    q: 'Hypertonia with temperature above 38 °C and ocular or inducible clonus?',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Serotonin toxicity established, severe', body: 'This is the severe end of the spectrum. Sedation, paralysis and intubation are needed above 41.1 °C; antipyretics do not work and restraints worsen the hyperthermia.', src: ['tx-hunter-2003', 'tx-boyer-2005'] } },
      { label: 'No', result: { tone: 'ok', title: 'Not established by these criteria', body: 'No rule is met, so serotonin toxicity is not established. Look again for lead-pipe rigidity with bradykinesia (neuroleptic malignant syndrome), dry skin with a silent abdomen (anticholinergic), or an anaesthetic trigger (malignant hyperthermia).', src: ['tx-hunter-2003', 'tx-nms-2011'] } },
    ],
  },
};

function HyperthermiaTool() {
  const [sel, setSel] = useState('ss');
  const s = SYNDROMES.find((x) => x.id === sel) ?? SYNDROMES[0];
  return (
    <div className="space-y-3">
      <Frame id="hyperthermia" title="Hot and rigid: which syndrome?" sub="Five look-alikes, side by side" src={['tx-boyer-2005', 'tx-nms-2011', 'tx-mhaus']}>
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr>
                <th className="px-2 py-1 text-left font-medium text-muted-foreground">Feature</th>
                {SYNDROMES.map((x) => (
                  <th key={x.id} className="px-2 py-1 text-left">
                    <button type="button" onClick={() => setSel(x.id)} aria-pressed={sel === x.id}
                      className={cn('rounded-lg px-1.5 py-1 text-left font-semibold transition', sel !== x.id && 'hover:bg-muted')}
                      style={sel === x.id ? { background: hsl(x.hue, 70, 50, 0.16), boxShadow: `inset 0 0 0 2px ${hsl(x.hue, 70, 50, 0.5)}` } : undefined}>
                      {x.name}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SYN_ROWS.map((r) => (
                <tr key={r.k}>
                  <th className="border-t px-2 py-1.5 text-left font-medium text-muted-foreground">{r.k}</th>
                  {SYNDROMES.map((x) => (
                    <td key={x.id} className="border-t px-2 py-1.5 align-top" style={sel === x.id ? { background: hsl(x.hue, 70, 50, 0.08) } : undefined}>{r.f(x)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <Verdict tone="warn" title={`Treatment: ${s.name}`}>{s.treat}</Verdict>
          <Cite ids={s.src} className="mt-2" />
        </div>
      </Frame>

      <Tree id="hyperthermia-hunter" title="Hunter criteria walker" sub="Five rules, applied in order" src={['tx-hunter-2003']} start="agent" nodes={HUNTER_NODES} />
    </div>
  );
}

/* ═══════════════════ 4. Acetylcysteine ═══════════════════ */

const NAC_STOP = [
  { id: 'apap', label: 'Acetaminophen concentration under 10 µg/mL' },
  { id: 'tx', label: 'ALT and AST at the patient’s baseline, or fallen 25-50% from peak' },
  { id: 'inr', label: 'INR under 2.0' },
  { id: 'other', label: 'Creatinine, lactate, pH and phosphate all improving' },
];

function NacTool() {
  const [kg, setKg] = useState(70);
  const [route, setRoute] = useState<'three' | 'two' | 'oral'>('three');
  const [stopped, setStopped] = useState<string[]>([]);

  const three = nacThreeBag(kg);
  const two = nacTwoBag(kg);
  const oral = nacOral(kg);
  const capped = kg > 100;
  const bags = route === 'two' ? two.bags : three.bags;
  const totalMg = route === 'oral' ? oral.totalMg : route === 'two' ? two.totalMg : three.totalMg;
  const unmet = NAC_STOP.length - stopped.length;

  return (
    <Frame id="nac" title="Acetylcysteine by weight" sub="The 21-hour courses, the oral course, and when to stop" src={['tx-acetadote', 'tx-dart-2023', 'tx-acmt-2026']}>
      <Slider label="Weight" value={kg} min={5} max={160} unit=" kg" onChange={setKg}
        hint={capped ? 'Dose calculation is capped at 100 kg' : 'Dosing weight equals actual weight up to 100 kg'} />
      <div className="mt-3">
        <Segmented value={route} label="Regimen" onChange={(v) => setRoute(v)}
          options={[{ v: 'three', l: 'IV three-bag' }, { v: 'two', l: 'IV two-bag' }, { v: 'oral', l: 'Oral 72 h' }]} />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Dosing weight" value={`${three.dosingWeight} kg`} tone={capped ? hsl(35, 80, 45) : undefined} />
        <Stat label="Total dose" value={`${totalMg.toLocaleString()} mg`} />
        <Stat label="Course" value={route === 'oral' ? '≈68 h' : route === 'two' ? '20 h' : '21 h'} />
      </div>

      {route === 'oral' ? (
        <div className="mt-3 rounded-xl border p-3" aria-live="polite">
          <KeyVal rows={[
            { k: 'Loading dose, 140 mg/kg', v: `${oral.loadMg.toLocaleString()} mg` },
            { k: 'Each maintenance dose, 70 mg/kg', v: `${oral.maintenanceMg.toLocaleString()} mg` },
            { k: 'Maintenance doses', v: `${oral.doses}, every 4 h` },
            { k: 'Total delivered', v: `${oral.totalMg.toLocaleString()} mg` },
          ]} />
          <p className="mt-2 text-sm text-muted-foreground">Repeat any dose vomited within 1 h. Oral is as acceptable as intravenous provided at least 300 mg/kg is delivered in the first 20-24 h.</p>
        </div>
      ) : (
        <div className="-mx-1 mt-3 overflow-x-auto px-1" aria-live="polite">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="py-1 text-left">Bag</th><th className="py-1 text-right">Dose</th><th className="py-1 text-right">Over</th><th className="py-1 text-right">Rate</th><th className="py-1 text-right">Diluent</th></tr>
            </thead>
            <tbody>
              {bags.map((b) => (
                <tr key={b.label} className="border-t">
                  <td className="py-1.5 pr-2 font-medium">{b.label}</td>
                  <td className="py-1.5 text-right tabular-nums">{b.mg.toLocaleString()} mg</td>
                  <td className="py-1.5 text-right tabular-nums">{b.hours} h</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {b.mgPerHour.toLocaleString()} mg/h
                    {b.mlPerHour !== null && <span className="block text-xs text-muted-foreground">{b.mlPerHour} mL/h</span>}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{b.mlDiluent === null ? <span className="text-xs text-muted-foreground">local protocol</span> : `${b.mlDiluent} mL`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {route === 'three' && kg <= 40 && (
          <Verdict tone="warn" title="Reduced diluent volume">Below 40 kg the label cuts the volumes — 100/250/500 mL for 21-40 kg, and 3/7/14 mL/kg at 20 kg or less. Unreduced volumes have caused fluid overload, hyponatraemia, seizure and death.</Verdict>
        )}
        {route === 'two' && (
          <Verdict tone="info" title="Two bags, the same 300 mg/kg">Anaphylactoid reactions fell from 14% to 5% with the gentler start, and meta-analysis found no hepatotoxicity difference (OR 0.88, 95% CI 0.72-1.08) with fewer reactions (OR 0.24, 95% CI 0.17-0.35). Diluent volumes are in no FDA label.</Verdict>
        )}
        {capped && (
          <Verdict tone="warn" title="Weight capped at 100 kg">{`At ${kg} kg, actual weight would give a ${(150 * kg).toLocaleString()} mg load; the label and the 2023 consensus cap it at 15 000 mg.`}</Verdict>
        )}
      </div>

      <div className="mt-3 rounded-xl border p-3">
        <div className="text-sm font-semibold">High-risk ingestion</div>
        <p className="mt-1 text-sm text-muted-foreground">At least 30 g ingested, or a level above the high-risk line of 300 µg/mL at 4 h. A higher acetylcysteine dose may be warranted with poison centre advice, though no specific dose is recommended and fomepizole was not endorsed. Haemodialysis plus acetylcysteine at 900 µg/mL or more with acidosis or altered consciousness, running acetylcysteine at a minimum of 12.5 mg/kg/h — {Math.round(12.5 * three.dosingWeight).toLocaleString()} mg/h at this dosing weight.</p>
        <Cite ids={['tx-dart-2023']} className="mt-2" />
      </div>

      <div className="mt-3">
        <div className="mb-1.5 text-sm font-semibold">Stop criteria — all four, not the clock</div>
        <CheckList items={NAC_STOP} checked={stopped} onToggle={(id) => setStopped((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
        <div className="mt-2">
          {unmet === 0
            ? <Verdict tone="ok" title="Acetylcysteine can stop">All four criteria are met.</Verdict>
            : <Verdict tone="stop" title={`Keep infusing — ${unmet} of 4 criteria unmet`}>Continuing past 21 h is essential while hepatotoxicity or detectable drug persists.</Verdict>}
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════ 5. Salicylate ═══════════════════ */

/** Ionised fraction against pH, with the patient's pH marked: the ion-trapping curve. */
function IonTrapFigure({ pH }: { pH: number }) {
  const x = (p: number) => 20 + ((p - 2) / 6) * 280;
  const y = (frac: number) => 110 - frac * 85;
  const pts = Array.from({ length: 61 }, (_, k) => 2 + k * 0.1).map((p) => `${x(p).toFixed(1)},${y(salicylateIonizedFraction(p)).toFixed(1)}`).join(' ');
  const frac = salicylateIonizedFraction(pH);
  return (
    <svg viewBox="0 0 320 140" className="h-auto w-full" role="img"
      aria-label={`At pH ${pH.toFixed(2)}, ${(frac * 100).toFixed(2)} per cent of salicylate is ionised and held outside cells`}>
      <line x1="20" y1="110" x2="300" y2="110" stroke="currentColor" strokeOpacity=".3" />
      <line x1="20" y1="25" x2="20" y2="110" stroke="currentColor" strokeOpacity=".3" />
      <polyline points={pts} fill="none" stroke={hsl(200, 70, 50)} strokeWidth="2" />
      <line x1={x(7.4)} y1="25" x2={x(7.4)} y2="110" stroke="currentColor" strokeOpacity=".2" strokeDasharray="3 3" />
      <text x={x(7.4) - 28} y="22" className="fill-current text-[8px] opacity-60">pH 7.4</text>
      <circle cx={x(pH)} cy={y(frac)} r="4.5" fill={hsl(350, 75, 50)} />
      <text x={Math.min(x(pH) + 7, 230)} y={Math.max(y(frac) - 6, 20)} className="fill-current text-[9px] font-semibold">{(frac * 100).toFixed(2)}% ionised</text>
      <text x="20" y="126" className="fill-current text-[8px] opacity-70">pH 2</text>
      <text x="284" y="126" className="fill-current text-[8px] opacity-70">pH 8</text>
      <text x="24" y="34" className="fill-current text-[8px] opacity-70">charged: held out of cells and in urine</text>
      <text x="24" y="106" className="fill-current text-[8px] opacity-70">uncharged: crosses into brain</text>
    </svg>
  );
}

function SalicylateTool() {
  const [units, setUnits] = useState<'mgdl' | 'mmol'>('mgdl');
  const [level, setLevel] = useState(96);
  const [pH, setPH] = useState(7.44);
  const [kidney, setKidney] = useState(false);
  const [mental, setMental] = useState(false);
  const [hypoxemia, setHypoxemia] = useState(false);
  const [failed, setFailed] = useState(false);
  const [depleted, setDepleted] = useState(true);

  const mgDl = units === 'mgdl' ? level : salToMgDl(level);
  const v = extripSalicylate({ levelMgDl: mgDl, pH, impairedKidney: kidney, alteredMental: mental, hypoxemia, standardTherapyFailed: failed });
  const tone: Tone = v.verdict === 'recommended' ? 'stop' : v.verdict === 'suggested' ? 'warn' : 'ok';
  const title = v.verdict === 'recommended' ? 'Extracorporeal treatment recommended (strong, 1D)'
    : v.verdict === 'suggested' ? 'Extracorporeal treatment suggested (weak, 2D)' : 'No EXTRIP criterion met';

  const switchUnits = (u: 'mgdl' | 'mmol') => {
    if (u === units) return;
    setUnits(u);
    setLevel(u === 'mgdl' ? Number(salToMgDl(level).toFixed(0)) : Number(salToMmol(level).toFixed(1)));
  };

  return (
    <Frame id="salicylate" title="Salicylate: dialyse or alkalinise?" sub="EXTRIP criteria, then the alkalinisation plan" src={['tx-extrip-sal', 'tx-urinealk', 'tx-padis-sal']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Segmented value={units} label="Level units" onChange={switchUnits} options={[{ v: 'mgdl', l: 'mg/dL' }, { v: 'mmol', l: 'mmol/L' }]} />
          <Num label="Salicylate" value={level} onChange={setLevel} step={units === 'mgdl' ? 1 : 0.1}
            unit={units === 'mgdl' ? 'mg/dL' : 'mmol/L'} hint={units === 'mgdl' ? `${salToMmol(mgDl).toFixed(1)} mmol/L` : `${mgDl.toFixed(0)} mg/dL`} />
          <Slider label="Blood pH" value={pH} min={6.9} max={7.7} step={0.01} onChange={setPH} />
        </div>
        <div className="space-y-2">
          <Toggle label="Impaired kidney function" on={kidney} onChange={setKidney} hint="eGFR under 45, or AKI stage 2-3" />
          <Toggle label="Altered mental status" on={mental} onChange={setMental} />
          <Toggle label="New hypoxaemia needing oxygen" on={hypoxemia} onChange={setHypoxemia} />
          <Toggle label="Standard therapy has failed" on={failed} onChange={setFailed} />
          <Toggle label="Volume depleted" on={depleted} onChange={setDepleted} hint="Changes what comes first, not the dialysis verdict" />
        </div>
      </div>

      <div className="mt-3">
        <Verdict tone={tone} title={title}>
          {v.verdict === 'not-indicated'
            ? 'Alkalinise, replace potassium and repeat the level and the gas. The dialysis triggers are mental status, new hypoxaemia, failed therapy, the level and the pH.'
            : 'Call nephrology now and keep the bicarbonate infusion running until the circuit starts. Intermittent haemodialysis is the preferred modality.'}
        </Verdict>
      </div>

      <ul className="mt-3 space-y-1 text-sm">
        {v.criteria.map((c) => (
          <li key={c.text} className={cn('flex items-start gap-2 rounded-lg px-2 py-1', c.fired ? 'bg-rose-500/10' : 'opacity-60')}>
            <span className="mt-0.5 shrink-0">{c.fired ? <Check className="h-4 w-4 text-rose-600" /> : <X className="h-4 w-4 text-muted-foreground" />}</span>
            <span>{c.text} <span className="text-xs text-muted-foreground">({c.grade})</span></span>
          </li>
        ))}
      </ul>

      <div className="mt-3 rounded-xl bg-muted/40 p-2"><IonTrapFigure pH={pH} /></div>
      <p className="mt-1 text-xs text-muted-foreground">Salicylic acid has a pKa near 3, so at blood pH nearly all of it is charged. Every fall in pH multiplies the uncharged fraction that crosses into the brain, which is why acidaemia — and a ventilator set too slow — are so dangerous.</p>

      <div className="mt-3 rounded-xl border p-3">
        <div className="text-sm font-semibold">Alkalinisation plan</div>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
          {depleted && <li>Replace volume first: alkalinisation fails in a dry, oliguric patient, and established or incipient renal failure is a contraindication.</li>}
          <li>150 mmol of 8.4% bicarbonate in 850 mL of 5% dextrose at twice maintenance — an institutional recipe, since no guideline gives numbers.</li>
          <li>Replace potassium and hold it at 4.0-5.0 mmol/L: hypokalaemia is the commonest complication and defeats alkalinisation.</li>
          <li>Give dextrose for altered mental status even when the bedside glucose is normal.</li>
        </ol>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="Urine pH target" value="7.5-8" />
          <Stat label="Serum pH ceiling" value="7.55" />
          <Stat label="Stop dialysis below" value="19 mg/dL" />
        </div>
        <Cite ids={['tx-urinealk', 'tx-padis-sal', 'tx-thurston-1970', 'tx-extrip-sal']} className="mt-2" />
      </div>
    </Frame>
  );
}

/* ═══════════════════ 6. Osmolal gap ═══════════════════ */

/** The crossover: the osmolal gap falls as the parent alcohol becomes acid and the anion gap rises. */
function GapCrossover({ hours }: { hours: number }) {
  const x = (h: number) => 24 + (h / 24) * 272;
  const y = (g: number) => 108 - (g / 45) * 84;
  const line = (pick: (h: number) => number) => Array.from({ length: 49 }, (_, k) => k / 2).map((h) => `${x(h).toFixed(1)},${y(pick(h)).toFixed(1)}`).join(' ');
  const now = alcoholGapCourse(hours, 40);
  return (
    <svg viewBox="0 0 320 130" className="h-auto w-full" role="img"
      aria-label={`At ${hours} hours the modelled osmolal gap is ${now.osmGap.toFixed(0)} and the anion gap is ${now.anionGap.toFixed(0)}`}>
      <line x1="24" y1="108" x2="300" y2="108" stroke="currentColor" strokeOpacity=".3" />
      <line x1="24" y1="20" x2="24" y2="108" stroke="currentColor" strokeOpacity=".3" />
      <polyline points={line((h) => alcoholGapCourse(h, 40).osmGap)} fill="none" stroke={hsl(280, 70, 55)} strokeWidth="2" />
      <polyline points={line((h) => alcoholGapCourse(h, 40).anionGap)} fill="none" stroke={hsl(10, 75, 55)} strokeWidth="2" />
      <line x1={x(hours)} y1="20" x2={x(hours)} y2="108" stroke="currentColor" strokeOpacity=".25" />
      <circle cx={x(hours)} cy={y(now.osmGap)} r="4" fill={hsl(280, 70, 55)} />
      <circle cx={x(hours)} cy={y(now.anionGap)} r="4" fill={hsl(10, 75, 55)} />
      <text x="30" y="28" className="text-[9px]" fill={hsl(280, 70, 45)}>osmolal gap</text>
      <text x="214" y="40" className="text-[9px]" fill={hsl(10, 75, 45)}>anion gap</text>
      <text x="24" y="124" className="fill-current text-[8px] opacity-70">0 h</text>
      <text x="282" y="124" className="fill-current text-[8px] opacity-70">24 h</text>
    </svg>
  );
}

function OsmGapTool() {
  const [na, setNa] = useState(141);
  const [glu, setGlu] = useState(108);
  const [bun, setBun] = useState(22);
  const [etoh, setEtoh] = useState(0);
  const [meas, setMeas] = useState(302);
  const [cl, setCl] = useState(103);
  const [hco3, setHco3] = useState(7);
  const [hours, setHours] = useState(4);

  const calc = calculatedOsmolality(na, glu, bun, etoh);
  const gap = osmolalGap(meas, na, glu, bun, etoh);
  const ag = anionGap(na, cl, hco3);
  const tone: Tone = gap > 10 ? 'stop' : ag > 20 ? 'warn' : 'info';

  return (
    <Frame id="osm-gap" title="Osmolal gap and anion gap" sub="Both gaps, and how they trade places over time" src={['tx-purssell-2001', 'tx-hoffman-1993']}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Num label="Sodium" value={na} onChange={setNa} unit="mmol/L" />
        <Num label="Glucose" value={glu} onChange={setGlu} unit="mg/dL" />
        <Num label="BUN" value={bun} onChange={setBun} unit="mg/dL" />
        <Num label="Ethanol" value={etoh} onChange={setEtoh} unit="mg/dL" hint="divided by 3.7" />
        <Num label="Measured osm" value={meas} onChange={setMeas} unit="mOsm/kg" />
        <Num label="Chloride" value={cl} onChange={setCl} unit="mmol/L" />
        <Num label="Bicarbonate" value={hco3} onChange={setHco3} unit="mmol/L" />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Calculated osm" value={calc.toFixed(0)} />
        <Stat label="Osmolal gap" value={gap.toFixed(0)} tone={gap > 10 ? hsl(350, 75, 45) : undefined} />
        <Stat label="Anion gap" value={ag.toFixed(0)} tone={ag > 20 ? hsl(350, 75, 45) : undefined} />
      </div>

      <div className="mt-3">
        <Verdict tone={tone} title={`Osmolal gap ${gap.toFixed(0)}, anion gap ${ag.toFixed(0)}`}>
          {gap > 10
            ? 'Unmeasured osmoles are likely: consider methanol, ethylene glycol, isopropanol, diethylene glycol and propylene glycol, and block alcohol dehydrogenase on clinical grounds rather than waiting for a level. Ketoacidosis, lactic acidosis and kidney failure also widen the gap, usually less.'
            : ag > 20
              ? 'A closed osmolal gap with a wide anion gap is the late presentation: the parent alcohol has already become acid. A normal gap excludes nothing: it was -2 ± 6 mOsm in 305 adults.'
              : 'Both gaps are unremarkable, which still does not exclude ingestion: the reference range is wide and shifts with the equation used.'}
        </Verdict>
      </div>

      <div className="mt-3">
        <Slider label="Hours since ingestion (teaching model, 40 mOsm start)" value={hours} min={0} max={24} onChange={setHours} unit=" h" />
        <div className="mt-1 rounded-xl bg-muted/40 p-2"><GapCrossover hours={hours} /></div>
        <p className="mt-1 text-xs text-muted-foreground">Modelled, not measured: an osmole with an 8-hour half-life turning into an unmeasured anion. It shows the shape of the course, which is why the hour of ingestion decides which test is abnormal.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════ 7. Alcohol pathways ═══════════════════ */

interface Pathway {
  id: string; name: string; hue: number;
  steps: { enzyme: string; to: string }[];
  parent: string; organ: string; dialysis: string; cofactor: string; src: string[];
}

const PATHWAYS: Pathway[] = [
  {
    id: 'meoh', name: 'Methanol', hue: 300, parent: 'Methanol',
    steps: [{ enzyme: 'Alcohol dehydrogenase', to: 'Formaldehyde' }, { enzyme: 'Formaldehyde dehydrogenase', to: 'Formic acid' }],
    organ: 'Formate inhibits cytochrome oxidase, drives the acidosis and is the prime cause of ocular toxicity, and acidaemia pushes it into cells. Methanol peaks at 30-60 min, then a latent period of about 12-24 h precedes acidosis and visual failure.',
    dialysis: 'Coma, seizures, new visual deficits, pH 7.15 or less, persistent acidosis despite antidote, or an anion gap above 24 mmol/L; or above 700 mg/L on fomepizole, 600 mg/L on ethanol, 500 mg/L with no blocker. Stop below 200 mg/L.',
    cofactor: 'Folinic acid intravenously, to speed formate breakdown.',
    src: ['tx-aact-methanol', 'tx-extrip-meoh'],
  },
  {
    id: 'eg', name: 'Ethylene glycol', hue: 200, parent: 'Ethylene glycol',
    steps: [{ enzyme: 'Alcohol dehydrogenase', to: 'Glycolaldehyde' }, { enzyme: 'Aldehyde dehydrogenase', to: 'Glycolate' }, { enzyme: 'Glycolate oxidase (rate-limiting)', to: 'Glyoxylate, then oxalate' }],
    organ: 'Glycolate drives the acidaemia. Calcium oxalate deposition causes acute kidney injury and neurologic complications, with hypocalcaemia and envelope-shaped urinary crystals.',
    dialysis: 'Coma, seizures or acute kidney injury; glycolate above 12 mmol/L or an anion gap above 27 mmol/L; on ethanol, ethylene glycol above 50 mmol/L or an osmol gap above 50. Stop once the anion gap is below 18 mmol/L.',
    cofactor: 'Thiamine and pyridoxine, to shunt glyoxylate away from oxalate — clinical utility never determined.',
    src: ['tx-extrip-eg'],
  },
  {
    id: 'ipa', name: 'Isopropanol', hue: 140, parent: 'Isopropanol',
    steps: [{ enzyme: 'Alcohol dehydrogenase', to: 'Acetone' }],
    organ: 'Acetone is a ketone, not an acid: expect sedation and respiratory depression with an osmolal gap, ketonaemia and ketonuria, and a normal bicarbonate. Half-life 2.5-8 h for isopropanol and 7.7-27 h for acetone.',
    dialysis: 'Removes both isopropanol and acetone, but is reserved for very severe poisoning; care is otherwise supportive.',
    cofactor: 'None. Blocking alcohol dehydrogenase only prolongs the sedation, because the metabolite is not the poison.',
    src: ['tx-isopropanol-2014'],
  },
];

function PathwayFigure({ p, blocked }: { p: Pathway; blocked: boolean }) {
  const height = 46 + p.steps.length * 46;
  return (
    <svg viewBox={`0 0 320 ${height}`} className="h-auto w-full" role="img"
      aria-label={`${p.name} pathway${blocked ? ', alcohol dehydrogenase blocked' : ''}: ${p.parent}, then ${p.steps.map((s) => `${s.enzyme} to ${s.to}`).join(', then ')}`}>
      <rect x="40" y="6" width="240" height="26" rx="8" fill={hsl(p.hue, 70, 50, 0.16)} stroke={hsl(p.hue, 60, 50, 0.6)} />
      <text x="160" y="23" textAnchor="middle" className="fill-current text-[11px] font-semibold">{p.parent}</text>
      {p.steps.map((s, k) => {
        const top = 32 + k * 46;
        const dead = blocked && k === 0;
        const last = k === p.steps.length - 1;
        return (
          <g key={s.to}>
            <line x1="160" y1={top} x2="160" y2={top + 18} stroke={dead ? hsl(350, 75, 50) : 'currentColor'} strokeOpacity={dead ? 1 : 0.5} strokeWidth="2" />
            <polygon points={`160,${top + 20} 156,${top + 13} 164,${top + 13}`} fill={dead ? hsl(350, 75, 50) : 'currentColor'} fillOpacity={dead ? 1 : 0.5} />
            <text x="170" y={top + 13} className="fill-current text-[9px] opacity-80">{s.enzyme}</text>
            {dead && (
              <g stroke={hsl(350, 80, 50)} strokeWidth="2.5">
                <line x1="150" y1={top + 4} x2="170" y2={top + 16} />
                <line x1="170" y1={top + 4} x2="150" y2={top + 16} />
              </g>
            )}
            <rect x="40" y={top + 20} width="240" height="26" rx="8"
              fill={dead ? 'transparent' : hsl(last ? 10 : p.hue, 70, 50, 0.16)}
              stroke={dead ? 'currentColor' : hsl(last ? 10 : p.hue, 60, 50, 0.6)}
              strokeOpacity={dead ? 0.25 : 1} strokeDasharray={dead ? '4 3' : undefined} />
            <text x="160" y={top + 37} textAnchor="middle" className="fill-current text-[11px] font-semibold" opacity={dead ? 0.35 : 1}>{s.to}</text>
          </g>
        );
      })}
    </svg>
  );
}

function AlcoholPathTool() {
  const [id, setId] = useState('meoh');
  const [blocked, setBlocked] = useState(false);
  const [cofactor, setCofactor] = useState(false);
  const p = PATHWAYS.find((x) => x.id === id) ?? PATHWAYS[0];
  return (
    <Frame id="alcohol-path" title="Toxic alcohol pathways" sub="Where the poison is made, and what blocking the enzyme does" src={['tx-aact-methanol', 'tx-extrip-eg', 'tx-fomepizole']}>
      <Segmented value={id} options={PATHWAYS.map((x) => ({ v: x.id, l: x.name }))} onChange={setId} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Toggle label="Block alcohol dehydrogenase" on={blocked} onChange={setBlocked} hint="Fomepizole 15 mg/kg, then 10 mg/kg every 12 h × 4, then 15 mg/kg" />
        <Toggle label="Show the cofactor" on={cofactor} onChange={setCofactor} hint="Folinic acid, or thiamine with pyridoxine" />
      </div>

      <div className="mt-3 rounded-xl bg-muted/40 p-2"><PathwayFigure p={p} blocked={blocked} /></div>

      <div className="mt-3 space-y-2" aria-live="polite">
        {blocked && (
          <Verdict tone={p.id === 'ipa' ? 'warn' : 'ok'} title={p.id === 'ipa' ? 'Blocking does not help here' : 'Pathway blocked at the first step'}>
            {p.id === 'ipa'
              ? 'Acetone is not an acid, so there is nothing to prevent: blocking only prolongs the sedation.'
              : 'Nothing downstream is made, so the parent alcohol leaves by the kidney or the dialyser instead. Fomepizole is dialysable, so give it every 4 h while the circuit runs, and continue until the alcohol is under 20 mg/dL with a normal pH and no symptoms.'}
          </Verdict>
        )}
        {cofactor && <Verdict tone="info" title="Cofactor">{p.cofactor}</Verdict>}
        <div className="rounded-xl border p-3 text-sm">
          <div className="font-semibold">Which metabolite does what</div>
          <p className="mt-1 text-muted-foreground">{p.organ}</p>
          <div className="mt-2 font-semibold">Dialysis</div>
          <p className="mt-1 text-muted-foreground">{p.dialysis}</p>
          <Cite ids={p.src} className="mt-2" />
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════ 8. CIWA-Ar ═══════════════════ */

const CIWA_ITEMS: { label: string; max: number; anchors: string[] }[] = [
  { label: 'Nausea and vomiting', max: 7, anchors: ['no nausea, no vomiting', 'mild nausea, no vomiting', '', '', 'intermittent nausea with dry heaves', '', '', 'constant nausea, frequent dry heaves and vomiting'] },
  { label: 'Tremor', max: 7, anchors: ['no tremor', 'not visible, felt at the fingertips', '', '', 'moderate with the arms extended', '', '', 'severe, even with the arms not extended'] },
  { label: 'Paroxysmal sweats', max: 7, anchors: ['none visible', 'barely perceptible, palms moist', '', '', 'beads of sweat on the forehead', '', '', 'drenching sweats'] },
  { label: 'Anxiety', max: 7, anchors: ['at ease', 'mildly anxious', '', '', 'moderately anxious or guarded', '', '', 'panic, as in severe delirium'] },
  { label: 'Agitation', max: 7, anchors: ['normal activity', 'somewhat more than normal', '', '', 'fidgety and restless', '', '', 'paces or thrashes about'] },
  { label: 'Tactile disturbance', max: 7, anchors: ['none', 'very mild itch, pins and needles', 'mild', 'moderate', 'moderately severe hallucinations', 'severe', 'extremely severe', 'continuous hallucinations'] },
  { label: 'Auditory disturbance', max: 7, anchors: ['not present', 'very mild harshness', 'mild', 'moderate', 'moderately severe hallucinations', 'severe', 'extremely severe', 'continuous hallucinations'] },
  { label: 'Visual disturbance', max: 7, anchors: ['not present', 'very mild sensitivity', 'mild', 'moderate', 'moderately severe hallucinations', 'severe', 'extremely severe', 'continuous hallucinations'] },
  { label: 'Headache', max: 7, anchors: ['not present', 'very mild', 'mild', 'moderate', 'moderately severe', 'severe', 'very severe', 'extremely severe'] },
  { label: 'Orientation and clouding of sensorium', max: 4, anchors: ['oriented, can do serial additions', 'cannot do serial additions, or unsure of the date', 'disoriented to date by no more than 2 days', 'disoriented to date by more than 2 days', 'disoriented to place or person'] },
];

/** The withdrawal clock, as bands from the last drink. */
function WithdrawalTimeline({ hour }: { hour: number }) {
  const bands = [
    { from: 6, to: 12, label: 'Tremor, anxiety, sweats', hue: 50 },
    { from: 12, to: 24, label: 'Hallucinosis, sensorium intact', hue: 35 },
    { from: 24, to: 48, label: 'Withdrawal seizures', hue: 20 },
    { from: 48, to: 72, label: 'Delirium tremens', hue: 0 },
  ];
  const x = (h: number) => 10 + (h / 84) * 180;
  return (
    <svg viewBox="0 0 320 96" className="h-auto w-full" role="img" aria-label={`Withdrawal timeline with a marker at ${hour} hours since the last drink`}>
      {bands.map((b, k) => (
        <g key={b.label}>
          <rect x={x(b.from)} y={8 + k * 18} width={x(b.to) - x(b.from)} height="14" rx="4" fill={hsl(b.hue, 80, 55, 0.8)} />
          <text x={x(b.to) + 4} y={19 + k * 18} className="fill-current text-[8px]">{b.label}</text>
        </g>
      ))}
      <line x1={x(hour)} y1="4" x2={x(hour)} y2="84" stroke="currentColor" strokeWidth="1.5" />
      <text x={Math.min(x(hour) + 3, 170)} y="93" className="fill-current text-[8px] font-semibold">{hour} h since the last drink</text>
      <text x="10" y="84" className="fill-current text-[8px] opacity-70">0 h</text>
      <text x={x(84) - 12} y="84" className="fill-current text-[8px] opacity-70">84 h</text>
    </svg>
  );
}

function CiwaTool() {
  const [vals, setVals] = useState<number[]>(Array(10).fill(0));
  const [hour, setHour] = useState(30);
  const total = ciwaTotal(vals);
  const band = ciwaBand(total);
  const tone: Tone = band.band === 'severe' ? 'stop' : band.band === 'moderate' ? 'warn' : 'ok';
  const set = (k: number, v: number) => setVals((p) => p.map((x, i) => (i === k ? v : x)));

  return (
    <Frame id="ciwa" title="CIWA-Ar" sub="Ten items, the band, and the clock since the last drink" src={['tx-ciwa-scale', 'tx-asam-2020', 'tx-mirijello-2015']}>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Total" value={`${total} / ${CIWA_MAX}`} />
        <Stat label="Band" value={band.band} tone={band.band === 'severe' ? hsl(350, 75, 45) : band.band === 'moderate' ? hsl(35, 80, 45) : hsl(140, 60, 40)} />
      </div>
      <div className="mt-3"><Verdict tone={tone} title={`${total} of ${CIWA_MAX} — ${band.band}`}>{band.action}</Verdict></div>

      <div className="mt-3 space-y-2.5">
        {CIWA_ITEMS.map((it, k) => (
          <Slider key={it.label} label={it.label} value={vals[k]} min={0} max={it.max} onChange={(v) => set(k, v)}
            hint={it.anchors[vals[k]] || `score ${vals[k]} of ${it.max}`} />
        ))}
        <div className="flex justify-end"><Button variant="ghost" onClick={() => setVals(Array(10).fill(0))}><RotateCcw className="h-4 w-4" /> Reset</Button></div>
      </div>

      <Verdict tone="info" title="Do not score it in delirium">CIWA-Ar depends on patient report, so the guideline recommends against it in delirium: use a scale based on objective autonomic signs, or RASS with a delirium tool in critical care.</Verdict>

      <div className="mt-3">
        <Slider label="Hours since the last drink" value={hour} min={0} max={84} onChange={setHour} unit=" h" />
        <div className="mt-1 rounded-xl bg-muted/40 p-2"><WithdrawalTimeline hour={hour} /></div>
        <p className="mt-1 text-xs text-muted-foreground">Delirium tremens lasts 5-7 days and is fatal in 1-5%. Thiamine 100 mg daily for 3-5 days prevents Wernicke encephalopathy.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════ 9. DigiFab ═══════════════════ */

const DIGI_INDICATIONS = [
  { id: 'arr', label: 'Life-threatening dysrhythmia' },
  { id: 'brady', label: 'Atropine-refractory bradycardia or high-grade block' },
  { id: 'dose', label: 'Ingestion of 10 mg or more in an adult, or 4 mg or more in a child' },
  { id: 'level', label: 'Steady-state level above 6 ng/mL in an adult, or 4 ng/mL in a child' },
  { id: 'k', label: 'Potassium above 5.5 mEq/L (adult) or 6 mEq/L (child) with rapidly progressive symptoms' },
];

function DigifabTool() {
  const [mode, setMode] = useState<'level' | 'amount'>('level');
  const [who, setWho] = useState<'adult' | 'child'>('adult');
  const [levelNg, setLevelNg] = useState(4);
  const [kg, setKg] = useState(70);
  const [mg, setMg] = useState(5);
  const [k, setK] = useState(5.9);
  const [ticked, setTicked] = useState<string[]>([]);

  const fromLevel = digifabFromLevel(levelNg, kg);
  const fromAmount = digifabFromAmount(mg);
  const vials = mode === 'level' ? fromLevel.vials : fromAmount.vials;
  const raw = mode === 'level' ? fromLevel.raw : fromAmount.raw;
  const kHigh = who === 'adult' ? k > 5.5 : k > 6;
  const empiric = mode === 'amount' ? '20 vials' : who === 'child' && kg < 20 ? '1 vial' : '6 vials';

  return (
    <Frame id="digifab" title="Digoxin immune Fab" sub="Vials from a level or an amount, with the triggers" src={['tx-digifab']}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Segmented value={mode} label="Basis" onChange={(v) => setMode(v)} options={[{ v: 'level', l: 'Steady-state level' }, { v: 'amount', l: 'Amount ingested' }]} />
        <Segmented value={who} label="Patient" onChange={(v) => setWho(v)} options={[{ v: 'adult', l: 'Adult' }, { v: 'child', l: 'Child' }]} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {mode === 'level' ? (
          <>
            <Num label="Digoxin level" value={levelNg} onChange={setLevelNg} step={0.1} unit="ng/mL" />
            <Num label="Weight" value={kg} onChange={setKg} unit="kg" />
          </>
        ) : (
          <Num label="Digoxin ingested" value={mg} onChange={setMg} step={0.25} unit="mg" hint="tablets, bioavailability 0.8" />
        )}
        <Num label="Potassium" value={k} onChange={setK} step={0.1} unit="mmol/L" />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Calculated" value={raw.toFixed(1)} />
        <Stat label="Vials, rounded up" value={vials} tone={hsl(350, 75, 45)} />
        <Stat label="Empiric alternative" value={empiric} />
      </div>

      <div className="mt-2 rounded-xl border p-3 text-sm" aria-live="polite">
        {mode === 'level'
          ? <>Vials = level × weight / 100 = {levelNg} × {kg} / 100 = {raw.toFixed(1)}, so give <b>{vials} vials</b>. One 40 mg vial binds about 0.5 mg of digoxin.</>
          : <>Body load = {mg} mg × 0.8 = {fromAmount.bodyLoadMg.toFixed(1)} mg, then vials = {fromAmount.bodyLoadMg.toFixed(1)} / 0.5 = {raw.toFixed(1)}, so give <b>{vials} vials</b>.</>}
        <div className="mt-1 text-muted-foreground">Infuse over at least 30 min, and bolus only for imminent arrest. An unknown acute ingestion takes 20 vials, often 10 then 10 to limit febrile reactions; chronic toxicity takes 6 vials in adults and children of 20 kg or more, and 1 vial under 20 kg.</div>
      </div>

      <div className="mt-3">
        <Verdict tone={kHigh ? 'stop' : 'ok'} title={`Potassium ${k.toFixed(1)} mmol/L — ${kHigh ? 'above' : 'below'} the Fab threshold for ${who === 'adult' ? 'an adult' : 'a child'}`}>
          {kHigh
            ? 'In acute poisoning this is an indication for Fab rather than a problem to treat with insulin and calcium alone: the potassium falls as the pump is freed.'
            : 'Watch it after Fab, because potassium shifts back into cells and hypokalaemia can follow. In chronic toxicity the potassium is often low already, from diuretics.'}
        </Verdict>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 text-sm font-semibold">Indications — any one is enough</div>
        <CheckList items={DIGI_INDICATIONS} checked={ticked} onToggle={(id) => setTicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
        {ticked.length > 0 && (
          <Verdict tone="stop" title="Give Fab">{`${ticked.length} indication${ticked.length === 1 ? '' : 's'} ticked. Draw the digoxin level before giving it: assays measure bound plus free drug, so levels rise and stay high for days afterwards.`}</Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ═══════════════════ 10. Calcium channel blocker and beta-blocker ═══════════════════ */

const CCB_BB_CLUES: { feature: string; ccb: string; bb: string }[] = [
  { feature: 'Glucose', ccb: 'High: blocked pancreatic L-type channels cut insulin release. Median peak 364 mg/dL in severe cases against 145 mg/dL', bb: 'Normal or low, especially in children' },
  { feature: 'Mental status', ccb: 'Often preserved until perfusion fails', bb: 'Depressed early with lipophilic agents such as propranolol' },
  { feature: 'Seizures', ccb: 'Uncommon', bb: 'Propranolol, from sodium-channel blockade' },
  { feature: 'QRS', ccb: 'Narrow unless hypoperfused', bb: 'May widen with propranolol' },
  { feature: 'Peripheries', ccb: 'Warm and vasodilated with dihydropyridines', bb: 'Cool, low output' },
];

const CCB_STEPS: { label: string; detail: string }[] = [
  { label: 'Fluids and calcium', detail: 'Calcium chloride 10% 10-20 mL (1-2 g) or calcium gluconate 10% 30-60 mL (3-6 g) every 10-20 min, or by infusion at 0.2-0.4 and 0.6-1.2 mL/kg/h.' },
  { label: 'High-dose insulin', detail: 'Regular insulin 1 U/kg bolus then 1 U/kg/h, with dextrose and close potassium monitoring.' },
  { label: 'Catecholamine', detail: 'Noradrenaline or adrenaline; dobutamine or adrenaline where the shock is cardiogenic. Atropine 0.5 mg every 3-5 min for symptomatic bradycardia.' },
  { label: 'Escalate the insulin', detail: 'Titrate towards 10 U/kg/h in non-responders — supported by case series only.' },
  { label: 'Lipid emulsion', detail: 'Not first line here: a rescue once standard therapy has failed, and recommended in cardiac arrest alongside calcium.' },
  { label: 'Pacing', detail: 'For unstable bradycardia or high-grade block, after drug therapy has started.' },
  { label: 'VA-ECMO', detail: 'Suggested when refractory shock has a significant cardiogenic component.' },
];

function CcbBbTool() {
  const [kg, setKg] = useState(70);
  const [step, setStep] = useState(1);
  const hdi = highDoseInsulin(kg);
  return (
    <Frame id="ccb-bb" title="Calcium channel and beta-blocker poisoning" sub="The stepwise package, with the insulin numbers" src={['tx-ccb-2017', 'tx-levine-2007', 'tx-ile-2016', 'tx-glucagon-2003']}>
      <Slider label="Weight" value={kg} min={5} max={160} unit=" kg" onChange={setKg} />
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Insulin bolus" value={`${hdi.bolusU} U`} />
        <Stat label="Infusion" value={`${hdi.startUPerH} U/h`} />
        <Stat label="Ceiling, 10 U/kg/h" value={`${hdi.maxUPerH} U/h`} tone={hsl(35, 80, 45)} />
        <Stat label="Dextrose cover" value={`${hdi.dextroseGPerH} g/h`} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Dextrose is shown at 0.5 g/kg/h as a starting estimate; titrate it to euglycaemia. Potassium falls as insulin drives it into cells, so replace it and check often — the consensus sets no numeric threshold.</p>

      <div className="mt-3">
        <div className="mb-1.5 text-sm font-semibold">Build the plan</div>
        <ol className="space-y-1.5">
          {CCB_STEPS.slice(0, step).map((s, k) => (
            <li key={s.label} className="fade-in flex gap-2 rounded-xl bg-emerald-500/10 p-2 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">{k + 1}</span>
              <span><b>{s.label}.</b> <span className="text-muted-foreground">{s.detail}</span></span>
            </li>
          ))}
        </ol>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {step < CCB_STEPS.length
            ? <Button onClick={() => setStep(step + 1)}>Still shocked — next step</Button>
            : <span className="text-sm text-muted-foreground">Every rung of the consensus ladder is on screen.</span>}
          {step > 1 && <Button variant="ghost" onClick={() => setStep(1)}><RotateCcw className="h-4 w-4" /> Start over</Button>}
        </div>
      </div>

      <Verdict tone="info" title="Glucagon: know the evidence">No human controlled study exists in either poisoning. In animals it raised heart rate and cardiac output at least transiently and reversed second and third degree block, without reliable effects on pressure or survival. Expect vomiting, and do not let it delay insulin.</Verdict>

      <div className="-mx-1 mt-3 overflow-x-auto px-1">
        <table className="w-full min-w-[520px] text-xs">
          <thead className="text-muted-foreground">
            <tr><th className="py-1 text-left">Clue</th><th className="py-1 text-left">Calcium channel blocker</th><th className="py-1 text-left">Beta-blocker</th></tr>
          </thead>
          <tbody>
            {CCB_BB_CLUES.map((c) => (
              <tr key={c.feature} className="border-t align-top">
                <th className="py-1.5 pr-2 text-left font-medium">{c.feature}</th>
                <td className="py-1.5 pr-2">{c.ccb}</td>
                <td className="py-1.5">{c.bb}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Cite ids={['tx-levine-2007', 'tx-ccb-2017']} className="mt-2" />
    </Frame>
  );
}

/* ═══════════════════ registry ═══════════════════ */

export const TOOLS_TOX: Record<string, () => ReactElement> = {
  'toxidrome': () => <ToxidromeFinder />,
  'antidote': () => <AntidoteTool />,
  'hyperthermia': () => <HyperthermiaTool />,
  'nac': () => <NacTool />,
  'salicylate': () => <SalicylateTool />,
  'osm-gap': () => <OsmGapTool />,
  'alcohol-path': () => <AlcoholPathTool />,
  'ciwa': () => <CiwaTool />,
  'digifab': () => <DigifabTool />,
  'ccb-bb': () => <CcbBbTool />,
};
