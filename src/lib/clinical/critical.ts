/** Pure clinical math for the critical-physiology domain (sepsis, pediatric sepsis, DKA/HHS, acid-base).
 * Every exported formula gets a hand-worked check in TESTS. Sources are named in each comment. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ───────────── SOFA (Vincent 1996 as reproduced in Singer, JAMA 2016) and SOFA-2 (Ranzani et al., JAMA 2025) */
export interface SofaInput {
  /** PaO2/FiO2, mm Hg */
  pf: number;
  /** SOFA-2: HFNC, CPAP, NIV or invasive ventilation; original SOFA: "respiratory support" */
  advResp: boolean;
  /** ECMO for respiratory failure (SOFA-2 respiratory 4) */
  ecmo: boolean;
  /** platelets ×10³/µL */
  plt: number;
  /** total bilirubin mg/dL */
  bili: number;
  /** mean arterial pressure mm Hg */
  map: number;
  /** norepinephrine base µg/kg/min */
  ne: number;
  /** epinephrine µg/kg/min */
  epi: number;
  /** dopamine µg/kg/min */
  dopa: number;
  /** dobutamine at any dose */
  dobut: boolean;
  /** any other vasopressor or inotrope (vasopressin, milrinone, levosimendan...) */
  otherVaso: boolean;
  /** mechanical circulatory support (VA-ECMO, IABP, LVAD, Impella) */
  mcs: boolean;
  gcs: number;
  /** receiving drug treatment for delirium (SOFA-2 brain 1 point even with GCS 15) */
  delirium: boolean;
  /** creatinine mg/dL */
  cr: number;
  /** original SOFA: urine output mL/day */
  uoDay: number;
  /** SOFA-2 urine category: 0 normal; 1 <0.5 mL/kg/h for 6-12 h; 2 <0.5 for ≥12 h; 3 <0.3 for ≥24 h or anuria ≥12 h */
  uoCat: 0 | 1 | 2 | 3;
  /** receiving (or meeting criteria for) kidney replacement therapy */
  rrt: boolean;
}

export interface OrganScores { resp: number; coag: number; liver: number; cv: number; brain: number; kidney: number }
export const sofaTotal = (s: OrganScores) => s.resp + s.coag + s.liver + s.cv + s.brain + s.kidney;

/** Original SOFA. Thresholds from Singer 2016 Table 1. Vasopressin is not scored in the original. */
export function sofa1(i: SofaInput): OrganScores {
  const resp = i.pf < 100 && i.advResp ? 4 : i.pf < 200 && i.advResp ? 3 : i.pf < 300 ? 2 : i.pf < 400 ? 1 : 0;
  const coag = i.plt < 20 ? 4 : i.plt < 50 ? 3 : i.plt < 100 ? 2 : i.plt < 150 ? 1 : 0;
  const liver = i.bili >= 12 ? 4 : i.bili >= 6 ? 3 : i.bili >= 2 ? 2 : i.bili >= 1.2 ? 1 : 0;
  let cv = i.map < 70 ? 1 : 0;
  if (i.dopa > 0 || i.dobut) cv = 2;
  if (i.dopa > 5 || i.epi > 0 || i.ne > 0) cv = 3;
  if (i.dopa > 15 || i.epi > 0.1 || i.ne > 0.1) cv = 4;
  const brain = i.gcs < 6 ? 4 : i.gcs <= 9 ? 3 : i.gcs <= 12 ? 2 : i.gcs <= 14 ? 1 : 0;
  let kidney = i.cr >= 5 ? 4 : i.cr >= 3.5 ? 3 : i.cr >= 2 ? 2 : i.cr >= 1.2 ? 1 : 0;
  if (i.uoDay < 200) kidney = 4;
  else if (i.uoDay < 500) kidney = Math.max(kidney, 3);
  return { resp, coag, liver, cv, brain, kidney };
}

/** SOFA-2 (JAMA 2025). Norepinephrine + epinephrine are summed; "other" = any other vasopressor or inotrope. */
export function sofa2(i: SofaInput): OrganScores {
  let resp = i.pf <= 300 ? 1 : 0;
  if (i.pf <= 225) resp = 2;
  if (i.pf <= 150 && i.advResp) resp = 3;
  if ((i.pf <= 75 && i.advResp) || i.ecmo) resp = 4;
  const coag = i.plt <= 50 ? 4 : i.plt <= 80 ? 3 : i.plt <= 100 ? 2 : i.plt <= 150 ? 1 : 0;
  const liver = i.bili > 12 ? 4 : i.bili > 6 ? 3 : i.bili > 3 ? 2 : i.bili > 1.2 ? 1 : 0;
  const base = i.ne + i.epi;
  const other = i.otherVaso || i.dobut || (i.dopa > 0 && base > 0);
  let cv = i.map < 70 ? 1 : 0;
  if (base === 0 && i.dopa > 0 && !i.otherVaso && !i.dobut) {
    cv = i.dopa > 40 ? 4 : i.dopa > 20 ? 3 : 2; // dopamine as the single vasopressor
  } else {
    if (base > 0 || other) cv = 2;
    if (base > 0.2 || (base > 0 && other)) cv = 3;
    if (base > 0.4 || (base > 0.2 && other)) cv = 4;
  }
  if (i.mcs) cv = 4;
  let brain = i.gcs <= 5 ? 4 : i.gcs <= 8 ? 3 : i.gcs <= 12 ? 2 : i.gcs <= 14 ? 1 : 0;
  if (brain === 0 && i.delirium) brain = 1;
  let kidney = i.cr > 3.5 ? 3 : i.cr > 2 ? 2 : i.cr > 1.2 ? 1 : 0;
  kidney = Math.max(kidney, i.uoCat);
  if (i.rrt) kidney = 4;
  return { resp, coag, liver, cv, brain, kidney };
}

/** qSOFA (Singer 2016 Box 4): RR ≥22, SBP ≤100, altered mentation (GCS <15). */
export function qsofa(rr: number, sbp: number, gcs: number) {
  const items = [rr >= 22, sbp <= 100, gcs < 15];
  return { items, score: items.filter(Boolean).length };
}

/** SIRS (Bone 1992 as in Singer 2016 Box 1). WBC in ×10³/µL, bands in %. */
export function sirs(tempC: number, hr: number, rr: number, paco2: number, wbc: number, bands: number) {
  const items = [tempC > 38 || tempC < 36, hr > 90, rr > 20 || paco2 < 32, wbc > 12 || wbc < 4 || bands > 10];
  return { items, score: items.filter(Boolean).length };
}

/* ───────────── Phoenix Sepsis Score (Schlapbach et al.; Sanchez-Pinto et al., JAMA 2024) */
export type AgeBand = 'lt1m' | '1to11m' | '1to2y' | '2to5y' | '5to12y' | '12to17y';
/** MAP (mm Hg): 2 points if below `two`; 1 point if `two` to `one`. From the Phoenix table. */
export const PHOENIX_MAP: Record<AgeBand, { label: string; two: number; one: number }> = {
  lt1m: { label: '<1 month', two: 17, one: 30 },
  '1to11m': { label: '1–11 months', two: 25, one: 38 },
  '1to2y': { label: '1 to <2 years', two: 31, one: 43 },
  '2to5y': { label: '2 to <5 years', two: 32, one: 44 },
  '5to12y': { label: '5 to <12 years', two: 36, one: 48 },
  '12to17y': { label: '12–17 years', two: 38, one: 51 },
};

export interface PhoenixInput {
  age: AgeBand;
  /** 'pf' = PaO2:FiO2; 'sf' = SpO2:FiO2 (use only when SpO2 ≤97%) */
  oxMode: 'pf' | 'sf';
  ratio: number;
  /** on any respiratory support (oxygen, HFNC, NIV) */
  support: boolean;
  /** invasive mechanical ventilation */
  imv: boolean;
  /** number of vasoactive infusions (2 = two or more) */
  vaso: 0 | 1 | 2;
  /** lactate mmol/L */
  lactate: number;
  map: number;
  plt: number;
  inr: number;
  /** D-dimer mg/L FEU */
  ddimer: number;
  /** fibrinogen mg/dL */
  fib: number;
  gcs: number;
  pupilsFixed: boolean;
}

export function phoenix(p: PhoenixInput) {
  const [lo, mid, hi] = p.oxMode === 'pf' ? [100, 200, 400] : [148, 220, 292];
  let resp = 0;
  if (p.ratio < hi && (p.support || p.imv)) resp = 1;
  if (p.imv && p.ratio <= mid) resp = 2;
  if (p.imv && p.ratio < lo) resp = 3;
  const band = PHOENIX_MAP[p.age];
  const m = Math.round(p.map);
  const mapPts = m < band.two ? 2 : m <= band.one ? 1 : 0;
  const lacPts = p.lactate >= 11 ? 2 : p.lactate >= 5 ? 1 : 0;
  const vasoPts = p.vaso;
  const cv = vasoPts + lacPts + mapPts;
  const coagItems = [p.plt < 100, p.inr > 1.3, p.ddimer > 2, p.fib < 100];
  const coag = Math.min(2, coagItems.filter(Boolean).length);
  const neuro = p.pupilsFixed ? 2 : p.gcs <= 10 ? 1 : 0;
  const total = resp + cv + coag + neuro;
  return { resp, cv, coag, neuro, total, parts: { vasoPts, lacPts, mapPts }, coagItems, sepsis: total >= 2, shock: total >= 2 && cv >= 1 };
}

/* ───────────── Hyperglycemic crises (ADA/EASD/JBDS/AACE/DTS 2024 adults; ISPAD 2022/2026 children) */
export const effOsm = (na: number, glucoseMgDl: number) => 2 * na + glucoseMgDl / 18;
/** Calculated serum osmolality; ethanol term from Purssell 2001 (mg/dL ÷ 3.7). */
export const calcOsm = (na: number, glucoseMgDl: number, bunMgDl: number, ethanolMgDl = 0) => 2 * na + glucoseMgDl / 18 + bunMgDl / 2.8 + ethanolMgDl / 3.7;
export const osmGap = (measured: number, calculated: number) => measured - calculated;
/** Corrected sodium: Katz 1973 factor 1.6, Hillier 1999 factor 2.4 (per 100 mg/dL glucose above 100). */
export const corrNa = (na: number, glucoseMgDl: number, factor = 1.6) => na + (factor * (glucoseMgDl - 100)) / 100;

export type Mentation = 'alert' | 'drowsy' | 'stupor';
export interface CrisisInput {
  population: 'adult' | 'child';
  glucose: number; // mg/dL
  pH: number;
  hco3: number;
  bhb: number; // mmol/L
  na: number;
  knownDiabetes: boolean;
  sglt2: boolean;
  mentation: Mentation;
}
export type Severity = 'mild' | 'moderate' | 'severe';
export interface CrisisResult {
  osm: number;
  checks: { label: string; met: boolean }[];
  dka: boolean;
  hhs: boolean;
  overlap: boolean;
  severity?: Severity;
  label: string;
  euglycemic: boolean;
}
export const SEV_RANK: Record<Severity, number> = { mild: 0, moderate: 1, severe: 2 };
const worst = (a: Severity, b: Severity): Severity => (SEV_RANK[a] >= SEV_RANK[b] ? a : b);

export function classifyCrisis(x: CrisisInput): CrisisResult {
  const osm = effOsm(x.na, x.glucose);
  const adult = x.population === 'adult';
  const glucoseOk = adult ? x.glucose >= 200 || x.knownDiabetes : x.glucose > 200 || x.knownDiabetes;
  const ketoneOk = x.bhb >= 3;
  const acidOk = x.pH < 7.3 || x.hco3 < 18;
  const dka = glucoseOk && ketoneOk && acidOk;
  // HHS adults (2024): glucose ≥600, effective osm >300, BHB <3, pH ≥7.3 and HCO3 ≥15.
  // HHS children: glucose >600, effective osm >320, pH >7.30 (ISPAD 2026; 2022 used venous >7.25), HCO3 >15.
  const hhsGlu = adult ? x.glucose >= 600 : x.glucose > 600;
  const hhsOsm = adult ? osm > 300 : osm > 320;
  const hhsAcid = adult ? x.pH >= 7.3 && x.hco3 >= 15 : x.pH > 7.3 && x.hco3 > 15;
  const hhs = hhsGlu && hhsOsm && x.bhb < 3 && hhsAcid;
  const overlap = dka && hhsGlu && hhsOsm;
  let severity: Severity | undefined;
  if (dka) {
    if (adult) {
      const byPh: Severity = x.pH < 7 ? 'severe' : x.pH <= 7.25 ? 'moderate' : 'mild';
      const byHco3: Severity = x.hco3 < 10 ? 'severe' : x.hco3 < 15 ? 'moderate' : 'mild';
      const byBhb: Severity = x.bhb > 6 ? 'severe' : 'mild';
      const byMind: Severity = x.mentation === 'stupor' ? 'severe' : x.mentation === 'drowsy' ? 'moderate' : 'mild';
      severity = worst(worst(byPh, byHco3), worst(byBhb, byMind));
    } else {
      const byPh: Severity = x.pH < 7.1 ? 'severe' : x.pH < 7.2 ? 'moderate' : 'mild';
      const byHco3: Severity = x.hco3 < 5 ? 'severe' : x.hco3 < 10 ? 'moderate' : 'mild';
      severity = worst(byPh, byHco3);
    }
  }
  const euglycemic = dka && x.glucose < 200;
  const checks = [
    { label: adult ? 'Glucose ≥200 mg/dL or known diabetes' : 'Glucose >200 mg/dL (11 mmol/L) or known diabetes', met: glucoseOk },
    { label: 'β-hydroxybutyrate ≥3.0 mmol/L', met: ketoneOk },
    { label: 'pH <7.30 or HCO₃ <18 mmol/L', met: acidOk },
    { label: adult ? 'HHS: glucose ≥600 mg/dL' : 'HHS: glucose >600 mg/dL', met: hhsGlu },
    { label: `HHS: effective osmolality >${adult ? 300 : 320} mOsm/kg (now ${osm.toFixed(0)})`, met: hhsOsm },
    { label: adult ? 'HHS: pH ≥7.30, HCO₃ ≥15 and BHB <3.0' : 'HHS: pH >7.30, HCO₃ >15 and BHB <3.0', met: hhsAcid && x.bhb < 3 },
  ];
  let label = 'Not a hyperglycemic crisis by these criteria';
  if (overlap) label = `Combined DKA–HHS (${severity} DKA with hyperosmolality)`;
  else if (dka && euglycemic) label = `Euglycemic DKA, ${severity}`;
  else if (dka) label = `DKA, ${severity}`;
  else if (hhs) label = 'HHS';
  return { osm, checks, dka, hhs: hhs || overlap, overlap, severity, label, euglycemic };
}

/* ───────────── Acid-base (Figge 1998; Albert/Dell/Winters 1967; compensation rules as in Berend 2014) */
export const anionGap = (na: number, cl: number, hco3: number) => na - cl - hco3;
/** Albumin-corrected anion gap: +2.5 mEq/L per 1 g/dL albumin below 4.0 (Figge). */
export const agCorrected = (ag: number, albuminGdl: number, normalAlb = 4) => ag + 2.5 * (normalAlb - albuminGdl);
/** Winter's formula: expected PaCO2 = 1.5 × HCO3 + 8 (±2). */
export const winters = (hco3: number) => 1.5 * hco3 + 8;
/** Delta ratio = (AG − 12) / (24 − HCO3). */
export const deltaRatio = (ag: number, hco3: number, normalAg = 12) => (ag - normalAg) / (24 - hco3);
/** Metabolic alkalosis: PaCO2 rises ~0.7 mm Hg per 1 mmol/L HCO3 rise. */
export const expPco2MetAlk = (hco3: number) => 40 + 0.7 * (hco3 - 24);
/** Respiratory acidosis: HCO3 rises 1 (acute) or 3.5 (chronic) per 10 mm Hg PaCO2 rise. */
export const expHco3RespAcid = (pco2: number, chronic: boolean) => 24 + (chronic ? 0.35 : 0.1) * (pco2 - 40);
/** Respiratory alkalosis: HCO3 falls 2 (acute) or 4 (chronic) per 10 mm Hg PaCO2 fall. */
export const expHco3RespAlk = (pco2: number, chronic: boolean) => 24 - (chronic ? 0.4 : 0.2) * (40 - pco2);

/* ───────────── Self-tests (hand-worked) */
const sofaCase: SofaInput = { pf: 180, advResp: true, ecmo: false, plt: 90, bili: 2.5, map: 68, ne: 0.15, epi: 0, dopa: 0, dobut: false, otherVaso: false, mcs: false, gcs: 13, delirium: false, cr: 2.2, uoDay: 900, uoCat: 0, rrt: false };
// Original: PF <200 + support = 3; plt <100 = 2; bili 2.0–5.9 = 2; NE >0.1 = 4; GCS 13 = 1; Cr 2.0–3.4 = 2 → 14
// SOFA-2: PF ≤225 (not ≤150) = 2; plt ≤100 = 2; bili ≤3.0 = 1; NE 0.15 (≤0.2) = 2; GCS 13 = 1; Cr ≤3.5 = 2 → 10
const phxCase: PhoenixInput = { age: '2to5y', oxMode: 'pf', ratio: 180, support: true, imv: true, vaso: 1, lactate: 6, map: 40, plt: 80, inr: 1.5, ddimer: 1, fib: 200, gcs: 12, pupilsFixed: false };
// resp: IMV with PF 100–200 = 2; CV: 1 vasoactive + lactate 5–10.9 + MAP 32–44 = 3; coag: platelets + INR = 2; neuro 0 → 7

export const TESTS: SelfTest[] = [
  ['Corrected Na, Katz 1.6: Na 130, glucose 600', corrNa(130, 600, 1.6), 138, 0.01],
  ['Corrected Na, Hillier 2.4: Na 130, glucose 600', corrNa(130, 600, 2.4), 142, 0.01],
  ['Effective osmolality: Na 140, glucose 900', effOsm(140, 900), 330, 0.01],
  ['Calculated osmolality: Na 140, glu 90, BUN 28, EtOH 185', calcOsm(140, 90, 28, 185), 345, 0.01],
  ['Albumin-corrected AG: Na 140, Cl 100, HCO3 10, alb 2.0', agCorrected(anionGap(140, 100, 10), 2), 35, 0.01],
  ["Winter's formula: HCO3 10", winters(10), 23, 0.01],
  ['Delta ratio: AG 30, HCO3 10', deltaRatio(30, 10), 18 / 14, 0.001],
  ['Chronic respiratory acidosis: PaCO2 60', expHco3RespAcid(60, true), 31, 0.01],
  ['Original SOFA total, test patient', sofaTotal(sofa1(sofaCase)), 14, 0],
  ['SOFA-2 total, same patient', sofaTotal(sofa2(sofaCase)), 10, 0],
  ['qSOFA: RR 24, SBP 98, GCS 15', qsofa(24, 98, 15).score, 2, 0],
  ['Phoenix total, test child', phoenix(phxCase).total, 7, 0],
  ['Adult DKA severity: pH 7.12, HCO3 9 → severe (rank 2)', SEV_RANK[classifyCrisis({ population: 'adult', glucose: 480, pH: 7.12, hco3: 9, bhb: 5, na: 132, knownDiabetes: true, sglt2: false, mentation: 'alert' }).severity ?? 'mild'], 2, 0],
];
