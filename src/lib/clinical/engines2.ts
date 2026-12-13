/** Pure clinical math for the flagship visual engines (group B). Every exported formula gets a hand-worked check in TESTS. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ───────────── Acetaminophen nomogram (Rumack-Matthew; Dart 2023 consensus) */

/** µmol/L per µg/mL of acetaminophen (Dart 2023: "to convert to micromoles per liter, multiply by 6.614"). */
export const APAP_UMOL_PER_UG = 6.614;
export const ugToUmol = (ugPerMl: number) => ugPerMl * APAP_UMOL_PER_UG;
export const umolToUg = (umolPerL: number) => umolPerL / APAP_UMOL_PER_UG;

/**
 * Concentration (µg/mL) on a nomogram line that starts at `c4` µg/mL at 4 h and halves every 4 h
 * (the Acetadote label defines the treatment line as 150 µg/mL at 4 h joined to 37.5 µg/mL at 12 h).
 * Lines: 150 = treatment line (US/Canada), 200 = original 1975 line, 300 = 2023 high-risk line.
 */
export function nomogramLine(hours: number, c4 = 150): number {
  return c4 * Math.pow(2, -(hours - 4) / 4);
}

export interface ApapInput {
  hours: number;
  /** µg/mL */
  level: number;
  timeUnknown?: boolean;
  repeated?: boolean;
  extendedRelease?: boolean;
  anticholOpioid?: boolean;
  /** anticholinergic or opioid effects present on exam */
  anticholEffects?: boolean;
}

export type ApapAction = 'treat' | 'treat-high' | 'no-treat' | 'repeat' | 'gate-early' | 'gate-late' | 'gate-unknown' | 'gate-repeated';

export interface ApapResult {
  action: ApapAction;
  applies: boolean;
  line150: number;
  line300: number;
  aboveTreatment: boolean;
  aboveHighRisk: boolean;
  /** ratio of the level to the treatment line at that hour */
  ratio: number;
}

/** Applies the 2023 US/Canada consensus decision rules (Dart et al., JAMA Netw Open 2023). */
export function assessApap(i: ApapInput): ApapResult {
  const line150 = nomogramLine(i.hours, 150);
  const line300 = nomogramLine(i.hours, 300);
  const aboveTreatment = i.level >= line150;
  const aboveHighRisk = i.level >= line300;
  const base = { line150, line300, aboveTreatment, aboveHighRisk, ratio: i.level / line150 };
  if (i.repeated) return { ...base, action: 'gate-repeated', applies: false };
  if (i.timeUnknown) return { ...base, action: 'gate-unknown', applies: false };
  if (i.hours < 4) return { ...base, action: 'gate-early', applies: false };
  if (i.hours > 24) return { ...base, action: 'gate-late', applies: false };
  if (aboveHighRisk) return { ...base, action: 'treat-high', applies: true };
  if (aboveTreatment) return { ...base, action: 'treat', applies: true };
  // below the treatment line: second-level rules
  if (i.extendedRelease && i.hours <= 12 && i.level > 10) return { ...base, action: 'repeat', applies: true };
  if (i.anticholOpioid && i.anticholEffects && i.level > 10) return { ...base, action: 'repeat', applies: true };
  return { ...base, action: 'no-treat', applies: true };
}

/* ───────────── ECG arithmetic (25 mm/s, 10 mm/mV) */

/** 1 mm (one small box) = 40 ms at 25 mm/s. */
export const msFromMm = (mm: number) => mm * 40;
export const mmFromMs = (ms: number) => ms / 40;
/** 1 mm = 0.1 mV at standard gain. */
export const mvFromMm = (mm: number) => mm * 0.1;
/** Heart rate from the R-R interval in ms. */
export const hrFromRrMs = (rrMs: number) => 60000 / rrMs;
export const rrSecFromHr = (hr: number) => 60 / hr;

/** Bazett: QTc = QT / √RR (RR in seconds). Drew 2010 AHA/ACCF statement. */
export function qtcBazett(qtMs: number, hr: number): number {
  return qtMs / Math.sqrt(rrSecFromHr(hr));
}
/** Fridericia: QTc = QT / ∛RR (RR in seconds). */
export function qtcFridericia(qtMs: number, hr: number): number {
  return qtMs / Math.cbrt(rrSecFromHr(hr));
}

export type QtBand = 'normal' | 'prolonged' | 'high';
/** Drew 2010: prolonged above the 99th percentile (470 ms males, 480 ms females); >500 ms highly abnormal. */
export function qtBand(qtc: number, sex: 'm' | 'f'): QtBand {
  if (qtc > 500) return 'high';
  if (qtc > (sex === 'm' ? 470 : 480)) return 'prolonged';
  return 'normal';
}

export type NaRisk = 'low' | 'seizure' | 'arrhythmia';
/** Boehnert & Lovejoy 1985: no events <100 ms; seizures at ≥100 ms; ventricular arrhythmias only at ≥160 ms. */
export function tcaRisk(qrsMs: number): NaRisk {
  if (qrsMs >= 160) return 'arrhythmia';
  if (qrsMs >= 100) return 'seizure';
  return 'low';
}
/** Liebelt 1995: terminal R in aVR ≥3 mm, or R/S in aVR ≥0.7, predicted seizures or arrhythmias. */
export const avrPositive = (rMm: number, rsRatio: number) => rMm >= 3 || rsRatio >= 0.7;

/** Illustrative mapping from QRS width to the terminal R wave in aVR (mm) used by the simulator. */
export function avrTerminalR(qrsMs: number): number {
  return Math.max(0, Math.min(8, (qrsMs - 80) * 0.06));
}

/* ───────────── Untreated HIV course, illustrative curves shaped after Pantaleo, Graziosi & Fauci 1993 */

export const WEEK = 1 / 52;
/** CD4 (cells/mm³) at time t (years since infection), untreated. Shape only. */
export function cd4Untreated(t: number): number {
  const w = t / WEEK;
  if (w <= 6) return 1000 - 520 * Math.sin((w / 6) * (Math.PI / 2)) ** 2;
  if (w <= 12) return 480 + 270 * Math.sin(((w - 6) / 6) * (Math.PI / 2)) ** 2;
  const y = t - 12 * WEEK;
  // steady loss ~60 cells/yr, accelerating late
  return Math.max(15, 750 - 62 * y - 4.5 * Math.max(0, y - 6) ** 2);
}

/** log10 HIV RNA copies/mL at time t (years), untreated. Shape only. */
export function vlUntreated(t: number): number {
  const w = t / WEEK;
  if (w < 1.5) return 0; // eclipse: undetectable
  if (w <= 4) return 1.7 + (7 - 1.7) * Math.sin(((w - 1.5) / 2.5) * (Math.PI / 2));
  if (w <= 12) return 7 - 2.5 * Math.sin(((w - 4) / 8) * (Math.PI / 2));
  const y = t - 12 * WEEK;
  return Math.min(6.4, 4.5 + 0.06 * y + 0.035 * Math.max(0, y - 7) ** 2);
}

/** log10 VL after ART started at tArt (years). Reaches <50 copies/mL (log 1.7) at about 10 weeks (DHHS: generally 8 to 12 weeks). */
export function vlTreated(t: number, tArt: number): number {
  if (t <= tArt) return vlUntreated(t);
  const v0 = vlUntreated(tArt);
  const w = (t - tArt) / WEEK;
  // two-phase decay: fast first 2 weeks, slower thereafter
  const drop = 1.5 * (1 - Math.exp(-w)) + 0.17 * w;
  return Math.max(1.3, v0 - drop);
}

/** CD4 after ART started at tArt: about +120 cells in year 1 (DHHS: 50-150), faster in the first 3 months, then ~75/yr. Shape only. */
export function cd4Treated(t: number, tArt: number): number {
  if (t <= tArt) return cd4Untreated(t);
  const c0 = cd4Untreated(tArt);
  const y = t - tArt;
  const gain = 120 * (0.6 * (1 - Math.exp(-y / 0.12)) + 0.4 * Math.min(1, y)) + 75 * Math.max(0, y - 1);
  return Math.min(1000, c0 + gain);
}

/** Weeks after ART start until the modeled VL first falls below 50 copies/mL. */
export function weeksToSuppression(tArt: number): number {
  for (let w = 0; w <= 52; w += 0.25) if (vlTreated(tArt + w * WEEK, tArt) < Math.log10(50)) return w;
  return Infinity;
}

/* ───────────── Desmoglein compensation (Amagai; Kasperkiewicz 2017) */

/** Relative Dsg1/Dsg3 expression in six rows from superficial (0) to basal (5). Shapes follow the described distribution, not measured values. */
export const DSG_PROFILE = {
  skin: { dsg1: [1, 0.95, 0.85, 0.7, 0.55, 0.45], dsg3: [0, 0, 0.1, 0.35, 0.8, 1] },
  mucosa: { dsg1: [0.2, 0.15, 0.1, 0.1, 0.1, 0.1], dsg3: [1, 1, 1, 1, 1, 1] },
} as const;

/** Deepest row whose remaining desmoglein adhesion falls below 0.3 after antibodies block Dsg1 and/or Dsg3; -1 = no blister. */
export function dsgBlisterRow(tissue: 'skin' | 'mucosa', antiDsg1: boolean, antiDsg3: boolean): number {
  const p = DSG_PROFILE[tissue];
  let row = -1;
  for (let i = 0; i < 6; i++) {
    const left = (antiDsg1 ? 0 : p.dsg1[i]) + (antiDsg3 ? 0 : p.dsg3[i]);
    if (left < 0.3) row = i;
  }
  return row;
}

/* ───────────── Self-tests (hand-worked) */
export const TESTS: SelfTest[] = [
  // 150 at 4 h halves every 4 h: 75 at 8 h, 37.5 at 12 h, 150/32 = 4.6875 at 24 h
  ['Nomogram 150 line at 4 h', nomogramLine(4), 150, 1e-9],
  ['Nomogram 150 line at 12 h (label: 37.5)', nomogramLine(12), 37.5, 1e-9],
  ['Nomogram 150 line at 24 h', nomogramLine(24), 4.6875, 1e-9],
  ['Original 200 line at 12 h (label: 50)', nomogramLine(12, 200), 50, 1e-9],
  ['Original 200 line at 24 h', nomogramLine(24, 200), 6.25, 1e-9],
  ['High-risk 300 line at 8 h', nomogramLine(8, 300), 150, 1e-9],
  // 150 µg/mL × 6.614 = 992.1 µmol/L
  ['APAP 150 µg/mL to µmol/L', ugToUmol(150), 992.1, 0.01],
  ['APAP 1000 µmol/L to µg/mL', umolToUg(1000), 151.19, 0.01],
  // HR 60 → RR 1 s → QTc = QT
  ['Bazett QT 400 at HR 60', qtcBazett(400, 60), 400, 1e-9],
  // HR 100 → RR 0.6 s; √0.6 = 0.774597 → 360/0.774597 = 464.76
  ['Bazett QT 360 at HR 100', qtcBazett(360, 100), 464.76, 0.01],
  // ∛0.6 = 0.843433 → 360/0.843433 = 426.83
  ['Fridericia QT 360 at HR 100', qtcFridericia(360, 100), 426.83, 0.01],
  // HR 50 → RR 1.2 s; √1.2 = 1.095445 → 480/1.095445 = 438.18
  ['Bazett QT 480 at HR 50', qtcBazett(480, 50), 438.18, 0.01],
  // 2.5 small boxes × 40 ms = 100 ms; R-R 20 small boxes = 800 ms → 75/min
  ['2.5 small boxes in ms', msFromMm(2.5), 100, 1e-9],
  ['HR from R-R 800 ms', hrFromRrMs(800), 75, 1e-9],
  ['8 h, 90 µg/mL is above the 150 line (75 at 8 h)', assessApap({ hours: 8, level: 90 }).aboveTreatment ? 1 : 0, 1, 0],
  ['10 h, 40 µg/mL is below the line (53.0 at 10 h)', assessApap({ hours: 10, level: 40 }).aboveTreatment ? 1 : 0, 0, 0],
  ['Boehnert: QRS 120 ms = seizure band (1)', tcaRisk(120) === 'seizure' ? 1 : 0, 1, 0],
  // compensation: anti-Dsg3 alone spares skin (-1), splits mucosa suprabasally (row 5); anti-Dsg1 alone splits skin superficially (row 2)
  ['Anti-Dsg3 only: skin spared', dsgBlisterRow('skin', false, true), -1, 0],
  ['Anti-Dsg3 only: mucosa suprabasal', dsgBlisterRow('mucosa', false, true), 5, 0],
  ['Anti-Dsg1 only: skin superficial', dsgBlisterRow('skin', true, false), 2, 0],
  ['Anti-Dsg1 only: mucosa spared', dsgBlisterRow('mucosa', true, false), -1, 0],
];
