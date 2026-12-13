/** Pure clinical math for the infection domain. Every exported formula gets a hand-worked check in TESTS. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ───────────── CURB-65 (Lim, Thorax 2003) */
export interface Curb65Input { confusion: boolean; bunMgDl: number; rr: number; sbp: number; dbp: number; age: number }
/** One point each: confusion; urea >7 mmol/L (BUN >19 mg/dL); RR ≥30; SBP <90 or DBP ≤60; age ≥65. */
export function curb65Items(x: Curb65Input) {
  return {
    C: x.confusion ? 1 : 0,
    U: x.bunMgDl > 19 ? 1 : 0,
    R: x.rr >= 30 ? 1 : 0,
    B: x.sbp < 90 || x.dbp <= 60 ? 1 : 0,
    '65': x.age >= 65 ? 1 : 0,
  };
}
export function curb65(x: Curb65Input): number {
  return Object.values(curb65Items(x)).reduce((a, b) => a + b, 0);
}
/** 30-day mortality (%) by score, Lim 2003 derivation cohort (abstract). */
export const CURB65_MORTALITY = [0.7, 3.2, 3, 17, 41.5, 57];

/* ───────────── ATS/IDSA 2019 severe CAP: 1 of 2 major OR ≥3 of 9 minor */
export function severeCap(majors: number, minors: number): boolean {
  return majors >= 1 || minors >= 3;
}

/* ───────────── TST (CDC): positive at ≥5, ≥10 or ≥15 mm depending on risk group */
export function tstPositive(mm: number, cutoff: 5 | 10 | 15): boolean {
  return mm >= cutoff;
}

/* ───────────── LTBI dosing (CDC) */
const roundUp50 = (mg: number) => Math.ceil(mg / 50) * 50;
/** 3HP isoniazid weekly: 15 mg/kg (≥12 y) or 25 mg/kg (2-11 y), rounded up to the nearest 50 mg, max 900 mg. */
export function inh3hp(kg: number, ageY: number): number {
  const perKg = ageY >= 12 ? 15 : 25;
  return Math.min(900, roundUp50(perKg * kg));
}
/** 3HP rifapentine weekly by weight band (≥10 kg). Returns 0 below 10 kg (no band). */
export function rpt3hp(kg: number): number {
  if (kg < 10) return 0;
  if (kg <= 14) return 300;
  if (kg <= 25) return 450;
  if (kg <= 32) return 600;
  if (kg < 50) return 750;
  return 900;
}
/** 4R rifampin daily: adults 10 mg/kg, children 15-20 mg/kg (20 used), max 600 mg. */
export function rif4r(kg: number, ageY: number): number {
  const perKg = ageY >= 18 ? 10 : 20;
  return Math.min(600, Math.round(perKg * kg));
}

/* ───────────── 4-month HPMZ (CDC 2022): pyrazinamide bands */
export function pzaHpmz(kg: number): number {
  if (kg < 40) return 0;
  if (kg < 55) return 1000;
  if (kg <= 75) return 1500;
  return 2000;
}

/* ───────────── CSF */
export function csfSerumRatio(csfGlucose: number, serumGlucose: number): number {
  if (serumGlucose <= 0) return 0;
  return Math.round((csfGlucose / serumGlucose) * 100) / 100;
}

/* ───────────── Pediatric CAP amoxicillin: 90 mg/kg/day in 2 doses, max 4 g/day (PIDS/IDSA 2011) */
export function amoxPedsDose(kg: number): { perDose: number; perDay: number } {
  const perDay = Math.min(4000, 90 * kg);
  return { perDose: Math.round(perDay / 2), perDay: Math.round(perDay) };
}

/* ───────────── Benzathine penicillin G for children: 50,000 units/kg up to 2.4 million units */
export function bpgChildUnits(kg: number): number {
  return Math.min(2_400_000, 50_000 * kg);
}

/* ───────────── Acyclovir: 10 mg/kg q8h (HSV encephalitis); neonates 20 mg/kg q8h */
export function acyclovirDose(kg: number, neonate: boolean): number {
  return Math.round((neonate ? 20 : 10) * kg);
}

/* ───────────── Syphilis titers: dilution steps and fourfold change */
/** Titers as denominators (1:32 → 32; 0 = nonreactive). Steps of twofold dilution from a to b (positive = fall). */
export function dilutionSteps(from: number, to: number): number {
  if (from <= 0) return 0;
  if (to <= 0) return Math.log2(from) + 1;
  return Math.log2(from / to);
}
/** Fourfold decline = fall of ≥2 dilutions (e.g., 1:32 → 1:8). */
export function fourfoldDecline(from: number, to: number): boolean {
  return dilutionSteps(from, to) >= 2;
}

/* ───────────── HIV window periods (CDC): days after exposure when each test usually detects HIV */
export const WINDOWS = {
  nat: [10, 33],
  agabLab: [18, 45],
  agabRapid: [18, 90],
  antibody: [23, 90],
} as const;
export type WindowKey = keyof typeof WINDOWS;
/** 0 = before earliest detection, 1 = may detect, 2 = past the usual window (a negative is reliable). */
export function windowState(test: WindowKey, day: number): 0 | 1 | 2 {
  const [lo, hi] = WINDOWS[test];
  if (day < lo) return 0;
  if (day < hi) return 1;
  return 2;
}

/* ───────────── nPEP timing (CDC 2025): first dose no later than 72 h */
export function npepTimely(hours: number): boolean {
  return hours <= 72;
}

/* ───────────── Duke-ISCVID 2023 */
export interface DukeInput {
  pathologic: boolean;
  majorMicro: boolean;
  majorImaging: boolean;
  majorSurgical: boolean;
  minors: number;
  rejected: boolean;
}
/** The surgical major criterion counts only without a major imaging criterion. */
export function dukeMajors(x: Pick<DukeInput, 'majorMicro' | 'majorImaging' | 'majorSurgical'>): number {
  return (x.majorMicro ? 1 : 0) + (x.majorImaging ? 1 : 0) + (x.majorSurgical && !x.majorImaging ? 1 : 0);
}
export type DukeClass = 'definite' | 'possible' | 'rejected';
export function dukeClassify(x: DukeInput): { cls: DukeClass; rule: string } {
  const M = dukeMajors(x);
  const m = x.minors;
  if (x.pathologic) return { cls: 'definite', rule: 'Pathologic criterion met' };
  if (M >= 2) return { cls: 'definite', rule: '2 major criteria' };
  if (M >= 1 && m >= 3) return { cls: 'definite', rule: '1 major + 3 minor criteria' };
  if (m >= 5) return { cls: 'definite', rule: '5 minor criteria' };
  if (x.rejected) return { cls: 'rejected', rule: 'A rejection criterion is present' };
  if (M >= 1 && m >= 1) return { cls: 'possible', rule: '1 major + 1 minor criterion' };
  if (m >= 3) return { cls: 'possible', rule: '3 minor criteria' };
  return { cls: 'rejected', rule: 'Does not meet criteria for possible IE' };
}
const dukeNum = (c: DukeClass) => (c === 'definite' ? 2 : c === 'possible' ? 1 : 0);

export const TESTS: SelfTest[] = [
  ['CURB-65: 70 y, BUN 25, RR 32, BP 100/70, alert = 3', curb65({ confusion: false, bunMgDl: 25, rr: 32, sbp: 100, dbp: 70, age: 70 }), 3, 0],
  ['CURB-65: DBP 60 scores B (≤60)', curb65({ confusion: false, bunMgDl: 10, rr: 16, sbp: 120, dbp: 60, age: 40 }), 1, 0],
  ['CURB-65: BUN exactly 19 does not score', curb65({ confusion: false, bunMgDl: 19, rr: 16, sbp: 120, dbp: 80, age: 40 }), 0, 0],
  ['Severe CAP: 0 major + 3 minor = severe', severeCap(0, 3) ? 1 : 0, 1, 0],
  ['Severe CAP: 0 major + 2 minor = not severe', severeCap(0, 2) ? 1 : 0, 0, 0],
  ['TST 7 mm in HIV (≥5) positive', tstPositive(7, 5) ? 1 : 0, 1, 0],
  ['TST 12 mm, no risk (≥15) negative', tstPositive(12, 15) ? 1 : 0, 0, 0],
  ['3HP INH 70 kg adult: 15×70 = 1050 → max 900 mg', inh3hp(70, 30), 900, 0],
  ['3HP INH 18 kg child 6 y: 25×18 = 450 mg', inh3hp(18, 6), 450, 0],
  ['3HP INH 13 kg child: 25×13 = 325 → 350 mg', inh3hp(13, 3), 350, 0],
  ['3HP rifapentine 30 kg = 600 mg', rpt3hp(30), 600, 0],
  ['3HP rifapentine 49 kg = 750 mg', rpt3hp(49), 750, 0],
  ['4R rifampin 70 kg adult = 600 mg', rif4r(70, 40), 600, 0],
  ['HPMZ pyrazinamide 60 kg = 1500 mg', pzaHpmz(60), 1500, 0],
  ['CSF/serum glucose 30/120 = 0.25', csfSerumRatio(30, 120), 0.25, 0.001],
  ['Peds amoxicillin 20 kg: 900 mg per dose BID', amoxPedsDose(20).perDose, 900, 0],
  ['Peds amoxicillin 60 kg capped at 4000 mg/day', amoxPedsDose(60).perDay, 4000, 0],
  ['BPG 12 kg child = 600,000 units', bpgChildUnits(12), 600000, 0],
  ['Acyclovir neonate 3.5 kg = 70 mg q8h', acyclovirDose(3.5, true), 70, 0],
  ['RPR 1:32 → 1:8 is 2 dilutions', dilutionSteps(32, 8), 2, 0.001],
  ['RPR 1:32 → 1:16 is not fourfold', fourfoldDecline(32, 16) ? 1 : 0, 0, 0],
  ['Day 20: lab Ag/Ab may detect (state 1)', windowState('agabLab', 20), 1, 0],
  ['Day 40: NAT past window (state 2)', windowState('nat', 40), 2, 0],
  ['nPEP at 80 h: not timely', npepTimely(80) ? 1 : 0, 0, 0],
  ['Duke: 1 major + 3 minor = definite', dukeNum(dukeClassify({ pathologic: false, majorMicro: true, majorImaging: false, majorSurgical: false, minors: 3, rejected: false }).cls), 2, 0],
  ['Duke: 1 major + 1 minor = possible', dukeNum(dukeClassify({ pathologic: false, majorMicro: true, majorImaging: false, majorSurgical: false, minors: 1, rejected: false }).cls), 1, 0],
  ['Duke: 2 minor = rejected', dukeNum(dukeClassify({ pathologic: false, majorMicro: false, majorImaging: false, majorSurgical: false, minors: 2, rejected: false }).cls), 0, 0],
  ['Duke: surgical major ignored with imaging major', dukeMajors({ majorMicro: false, majorImaging: true, majorSurgical: true }), 1, 0],
];
