/** Pure clinical math for this domain. Every exported formula gets a hand-worked check in TESTS. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ─────────────────────────── Acetaminophen / acetylcysteine ─────────────────────────── */

/** Acetadote label: dosing weight is capped at 100 kg (no studies above it). */
export const NAC_WEIGHT_CAP_KG = 100;
export const nacDosingWeight = (kg: number) => Math.min(Math.max(kg, 1), NAC_WEIGHT_CAP_KG);

export interface NacBag {
  label: string;
  mg: number;
  hours: number;
  /** mL of diluent per the label's weight band; null when the label gives none for that regimen */
  mlDiluent: number | null;
  mgPerHour: number;
  mlPerHour: number | null;
}

/** Diluent volumes for the 21-hour three-bag IV course (Acetadote label, by weight band). */
function labelVolumes(kg: number): [number, number, number] {
  if (kg <= 20) return [3 * kg, 7 * kg, 14 * kg];
  if (kg <= 40) return [100, 250, 500];
  return [200, 500, 1000];
}

const bag = (label: string, mg: number, hours: number, ml: number | null): NacBag => ({
  label,
  mg: Math.round(mg),
  hours,
  mlDiluent: ml === null ? null : Math.round(ml),
  mgPerHour: Math.round(mg / hours),
  mlPerHour: ml === null ? null : Math.round(ml / hours),
});

/** 150 mg/kg over 1 h, 50 mg/kg over 4 h, 100 mg/kg over 16 h = 300 mg/kg over 21 h. */
export function nacThreeBag(weightKg: number): { dosingWeight: number; bags: NacBag[]; totalMg: number } {
  const w = nacDosingWeight(weightKg);
  const [v1, v2, v3] = labelVolumes(w);
  const bags = [bag('Bag 1 — 150 mg/kg', 150 * w, 1, v1), bag('Bag 2 — 50 mg/kg', 50 * w, 4, v2), bag('Bag 3 — 100 mg/kg', 100 * w, 16, v3)];
  return { dosingWeight: w, bags, totalMg: bags.reduce((s, b) => s + b.mg, 0) };
}

/** 200 mg/kg over 4 h then 100 mg/kg over 16 h = 300 mg/kg over 20 h (volumes per local protocol). */
export function nacTwoBag(weightKg: number): { dosingWeight: number; bags: NacBag[]; totalMg: number } {
  const w = nacDosingWeight(weightKg);
  const bags = [bag('Bag 1 — 200 mg/kg', 200 * w, 4, null), bag('Bag 2 — 100 mg/kg', 100 * w, 16, null)];
  return { dosingWeight: w, bags, totalMg: bags.reduce((s, b) => s + b.mg, 0) };
}

/** Oral course: 140 mg/kg load then 70 mg/kg every 4 h for 17 maintenance doses. */
export function nacOral(weightKg: number): { loadMg: number; maintenanceMg: number; doses: number; totalMg: number; hours: number } {
  const w = Math.max(weightKg, 1);
  const loadMg = Math.round(140 * w);
  const maintenanceMg = Math.round(70 * w);
  return { loadMg, maintenanceMg, doses: 17, totalMg: loadMg + 17 * maintenanceMg, hours: 68 };
}

/** Rumack-Matthew treatment line: 150 µg/mL at 4 h, falling with a 4-hour half-life. */
export const apapTreatmentLine = (hours: number) => 150 * Math.pow(2, -(Math.max(hours, 4) - 4) / 4);
/** 2023 consensus high-risk line: 300 µg/mL at 4 h, same slope. */
export const apapHighRiskLine = (hours: number) => 2 * apapTreatmentLine(hours);

export type ApapZone = 'below' | 'treat' | 'high-risk';
export function apapZone(hours: number, levelUgMl: number): ApapZone {
  if (hours < 4) return 'below';
  if (levelUgMl >= apapHighRiskLine(hours)) return 'high-risk';
  return levelUgMl >= apapTreatmentLine(hours) ? 'treat' : 'below';
}

/* ─────────────────────────── Salicylate ─────────────────────────── */

/** EXTRIP pairs its thresholds as 100 mg/dL = 7.2 mmol/L. */
export const salToMmol = (mgDl: number) => mgDl * 0.0724;
export const salToMgDl = (mmol: number) => mmol / 0.0724;

export interface SalicylateInput {
  levelMgDl: number;
  pH: number;
  impairedKidney: boolean;
  alteredMental: boolean;
  hypoxemia: boolean;
  standardTherapyFailed: boolean;
}
export interface ExtripCriterion { text: string; grade: string; fired: boolean }
export interface ExtripVerdict { verdict: 'recommended' | 'suggested' | 'not-indicated'; criteria: ExtripCriterion[] }

export function extripSalicylate(i: SalicylateInput): ExtripVerdict {
  const L = i.levelMgDl;
  const strong: ExtripCriterion[] = [
    { text: 'Altered mental status', grade: '1D', fired: i.alteredMental },
    { text: 'New hypoxemia requiring supplemental oxygen', grade: '1D', fired: i.hypoxemia },
    { text: 'Standard therapy (supportive care, bicarbonate) has failed', grade: '1D', fired: i.standardTherapyFailed },
    { text: `Salicylate > 100 mg/dL (7.2 mmol/L) — level ${L.toFixed(0)} mg/dL`, grade: '1D', fired: L > 100 },
    { text: 'Salicylate > 90 mg/dL (6.5 mmol/L) with impaired kidney function', grade: '1D', fired: i.impairedKidney && L > 90 },
  ];
  const weak: ExtripCriterion[] = [
    { text: 'Salicylate > 90 mg/dL (6.5 mmol/L)', grade: '2D', fired: L > 90 },
    { text: 'Salicylate > 80 mg/dL (5.8 mmol/L) with impaired kidney function', grade: '2D', fired: i.impairedKidney && L > 80 },
    { text: `Blood pH ≤ 7.20 — pH ${i.pH.toFixed(2)}`, grade: '2D', fired: i.pH <= 7.2 },
  ];
  const criteria = [...strong, ...weak];
  if (strong.some((c) => c.fired)) return { verdict: 'recommended', criteria };
  if (weak.some((c) => c.fired)) return { verdict: 'suggested', criteria };
  return { verdict: 'not-indicated', criteria };
}

/** Fraction of salicylate in the ion-trapped (charged) form at a given pH; pKa of salicylic acid 3.0. */
export const salicylateIonizedFraction = (pH: number) => 1 / (1 + Math.pow(10, 3 - pH));

/* ─────────────────────────── Toxic alcohols ─────────────────────────── */

/** 2 Na + glucose/18 + BUN/2.8 + ethanol/3.7 (mg/dL in, mOsm/kg out). */
export const calculatedOsmolality = (na: number, glucoseMgDl: number, bunMgDl: number, ethanolMgDl = 0) =>
  2 * na + glucoseMgDl / 18 + bunMgDl / 2.8 + ethanolMgDl / 3.7;

export const osmolalGap = (measuredOsm: number, na: number, glucoseMgDl: number, bunMgDl: number, ethanolMgDl = 0) =>
  measuredOsm - calculatedOsmolality(na, glucoseMgDl, bunMgDl, ethanolMgDl);

export const anionGap = (na: number, cl: number, hco3: number) => na - cl - hco3;

/**
 * Teaching model of the osmolal-gap / anion-gap crossover: the parent alcohol (an osmole) is
 * metabolized to acid (an unmeasured anion), so the two gaps trade places over time.
 */
export function alcoholGapCourse(hours: number, startOsmGap: number, halfLifeH = 8): { osmGap: number; anionGap: number } {
  const remaining = Math.pow(2, -Math.max(hours, 0) / halfLifeH);
  return { osmGap: startOsmGap * remaining, anionGap: 12 + startOsmGap * 0.8 * (1 - remaining) };
}

/* ─────────────────────────── Alcohol withdrawal ─────────────────────────── */

/** CIWA-Ar: items 1-9 score 0-7, item 10 (orientation) scores 0-4; maximum 67. */
export const CIWA_MAX = 67;
export function ciwaTotal(items: number[]): number {
  return items.reduce((s, v, k) => s + Math.min(Math.max(v, 0), k === 9 ? 4 : 7), 0);
}
export function ciwaBand(total: number): { band: 'mild' | 'moderate' | 'severe'; action: string } {
  if (total < 10) return { band: 'mild', action: 'Mild: supportive care alone may be enough when the risk of complicated withdrawal is minimal.' };
  if (total <= 18) return { band: 'moderate', action: 'Moderate: give pharmacotherapy — a longer-acting benzodiazepine, symptom-triggered where trained staff can monitor.' };
  return { band: 'severe', action: 'Severe: front-load diazepam or chlordiazepoxide and manage where care can be escalated.' };
}

/* ─────────────────────────── Cardiotoxins ─────────────────────────── */

/** DigiFab: one vial binds about 0.5 mg digoxin. Vials = level (ng/mL) × weight (kg) / 100. */
export function digifabFromLevel(levelNgMl: number, weightKg: number): { raw: number; vials: number } {
  const raw = (levelNgMl * weightKg) / 100;
  return { raw, vials: Math.max(1, Math.ceil(raw)) };
}
/** Vials = (mg ingested × 0.8 tablet bioavailability) / 0.5 mg bound per vial. */
export function digifabFromAmount(mgIngested: number, bioavailability = 0.8): { bodyLoadMg: number; raw: number; vials: number } {
  const bodyLoadMg = mgIngested * bioavailability;
  const raw = bodyLoadMg / 0.5;
  return { bodyLoadMg, raw, vials: Math.max(1, Math.ceil(raw)) };
}

/** High-dose insulin for CCB/BB poisoning: 1 U/kg bolus, 1 U/kg/h, titrated to at most 10 U/kg/h. */
export function highDoseInsulin(weightKg: number): { bolusU: number; startUPerH: number; maxUPerH: number; dextroseGPerH: number } {
  const w = Math.max(weightKg, 1);
  return { bolusU: Math.round(w), startUPerH: Math.round(w), maxUPerH: Math.round(10 * w), dextroseGPerH: Math.round(0.5 * w) };
}

export type QrsRisk = 'low' | 'seizure' | 'arrhythmia';
/** Boehnert 1985: no events below 100 ms; seizures from 100 ms; ventricular arrhythmias from 160 ms. */
export function qrsRisk(qrsMs: number): QrsRisk {
  if (qrsMs >= 160) return 'arrhythmia';
  return qrsMs >= 100 ? 'seizure' : 'low';
}

/* ─────────────────────────── Hyperthermic syndromes ─────────────────────────── */

export interface HunterFeatures {
  serotonergicAgent: boolean;
  spontaneousClonus: boolean;
  inducibleClonus: boolean;
  ocularClonus: boolean;
  agitation: boolean;
  diaphoresis: boolean;
  tremor: boolean;
  hyperreflexia: boolean;
  hypertonia: boolean;
  tempOver38: boolean;
}
/** Hunter criteria (Dunkley 2003): rules applied in order, in the presence of a serotonergic agent. */
export function hunterSerotonin(f: HunterFeatures): { positive: boolean; rule: string } {
  if (!f.serotonergicAgent) return { positive: false, rule: 'No serotonergic agent — the criteria do not apply.' };
  if (f.spontaneousClonus) return { positive: true, rule: 'Spontaneous clonus.' };
  if (f.inducibleClonus && (f.agitation || f.diaphoresis)) return { positive: true, rule: 'Inducible clonus with agitation or diaphoresis.' };
  if (f.ocularClonus && (f.agitation || f.diaphoresis)) return { positive: true, rule: 'Ocular clonus with agitation or diaphoresis.' };
  if (f.tremor && f.hyperreflexia) return { positive: true, rule: 'Tremor with hyperreflexia.' };
  if (f.hypertonia && f.tempOver38 && (f.ocularClonus || f.inducibleClonus)) return { positive: true, rule: 'Hypertonia with temperature above 38 °C and ocular or inducible clonus.' };
  return { positive: false, rule: 'No rule met — serotonin toxicity not established by these criteria.' };
}

/** NMS international consensus priority scores (Gurrera 2011); the items total 100. */
export const NMS_ITEMS: { id: string; label: string; points: number }[] = [
  { id: 'exposure', label: 'Dopamine antagonist exposure or agonist withdrawal within 72 h', points: 20 },
  { id: 'fever', label: 'Hyperthermia > 38.0 °C on at least 2 occasions, measured orally', points: 18 },
  { id: 'rigidity', label: 'Rigidity', points: 17 },
  { id: 'mental', label: 'Mental status alteration (reduced or fluctuating consciousness)', points: 13 },
  { id: 'ck', label: 'Creatine kinase at least 4× the upper limit of normal', points: 10 },
  { id: 'sns', label: 'Sympathetic lability (≥ 2 of BP rise, BP swing, diaphoresis, incontinence)', points: 10 },
  { id: 'hyper', label: 'Hypermetabolism: heart rate ≥ 25% and respiratory rate ≥ 50% above baseline', points: 5 },
  { id: 'workup', label: 'Negative work-up for infectious, toxic, metabolic or neurologic causes', points: 7 },
];
export function nmsPriorityScore(selected: string[]): number {
  return NMS_ITEMS.filter((i) => selected.includes(i.id)).reduce((s, i) => s + i.points, 0);
}

/* ─────────────────────────── Self tests ─────────────────────────── */

const threeBag70 = nacThreeBag(70);
const threeBag120 = nacThreeBag(120);
const twoBag70 = nacTwoBag(70);
const oral70 = nacOral(70);
const sal95 = extripSalicylate({ levelMgDl: 95, pH: 7.35, impairedKidney: false, alteredMental: false, hypoxemia: false, standardTherapyFailed: false });
const course = alcoholGapCourse(8, 40, 8);
const hunterSpontaneous = hunterSerotonin({
  serotonergicAgent: true, spontaneousClonus: true, inducibleClonus: false, ocularClonus: false,
  agitation: false, diaphoresis: false, tremor: false, hyperreflexia: false, hypertonia: false, tempOver38: false,
});

export const TESTS: SelfTest[] = [
  ['NAC three-bag loading dose, 70 kg (150 mg/kg)', threeBag70.bags[0].mg, 10500, 1],
  ['NAC three-bag total, 70 kg (300 mg/kg over 21 h)', threeBag70.totalMg, 21000, 1],
  ['NAC dose capped at 100 kg: loading dose for a 120 kg patient', threeBag120.bags[0].mg, 15000, 1],
  ['NAC three-bag bag 3 volume, 70 kg (41-100 kg band)', threeBag70.bags[2].mlDiluent ?? 0, 1000, 1],
  ['NAC two-bag first bag rate, 70 kg (14 000 mg over 4 h)', twoBag70.bags[0].mgPerHour, 3500, 1],
  ['Oral NAC loading dose, 70 kg (140 mg/kg)', oral70.loadMg, 9800, 1],
  ['APAP treatment line at 8 h (150 µg/mL at 4 h, 4-h half-life)', apapTreatmentLine(8), 75, 0.5],
  ['APAP high-risk line at 4 h', apapHighRiskLine(4), 300, 0.5],
  ['Salicylate 100 mg/dL in mmol/L', salToMmol(100), 7.2, 0.1],
  ['EXTRIP verdict for 95 mg/dL with normal kidneys is "suggested" (1 = yes)', sal95.verdict === 'suggested' ? 1 : 0, 1, 0],
  ['Calculated osmolality: Na 140, glucose 90, BUN 14, no ethanol', calculatedOsmolality(140, 90, 14, 0), 290, 0.5],
  ['Osmolal gap with ethanol 185 mg/dL and measured 360', osmolalGap(360, 140, 90, 14, 185), 20, 0.5],
  ['Anion gap: Na 140, Cl 100, HCO3 10', anionGap(140, 100, 10), 30, 0.01],
  ['Osmolal gap after one half-life (start 40)', course.osmGap, 20, 0.5],
  ['CIWA-Ar maximum (nine items at 7 plus orientation 4)', ciwaTotal([7, 7, 7, 7, 7, 7, 7, 7, 7, 4]), 67, 0],
  ['DigiFab vials from level 4 ng/mL in a 70 kg adult', digifabFromLevel(4, 70).vials, 3, 0],
  ['DigiFab vials after 5 mg of tablets ingested (0.8 bioavailability)', digifabFromAmount(5).vials, 8, 0],
  ['High-dose insulin bolus for 80 kg (1 U/kg)', highDoseInsulin(80).bolusU, 80, 0],
  ['High-dose insulin ceiling for 80 kg (10 U/kg/h)', highDoseInsulin(80).maxUPerH, 800, 0],
  ['QRS 165 ms predicts ventricular arrhythmia (1 = yes)', qrsRisk(165) === 'arrhythmia' ? 1 : 0, 1, 0],
  ['NMS priority score: exposure + fever + rigidity + mental status', nmsPriorityScore(['exposure', 'fever', 'rigidity', 'mental']), 68, 0],
  ['Hunter criteria positive on spontaneous clonus alone (1 = yes)', hunterSpontaneous.positive ? 1 : 0, 1, 0],
];
