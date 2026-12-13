/**
 * Pure models for the three flagship engines (septic shock, DKA/HHS, acid-base).
 * No React. Every sourced formula gets a hand-worked check in TESTS.
 *
 * Two kinds of numbers live here:
 * - SOURCED numbers (thresholds, doses, timing targets, formulas), each tied to a source id (ea-...).
 * - MODEL numbers (MAP rise per bolus, lactate clearance, glucose disposal, ketone clearance, K shifts):
 *   illustrative physiology chosen to be qualitatively right. The UI labels them as an illustrative model.
 */
export type SelfTest = [name: string, got: number, want: number, tol: number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d = 0) => { const f = 10 ** d; return Math.round(v * f) / f; };

/* ════════════════════════════ Shared acid-base and osmolality formulas ════════════════════════════ */

/** Upper reference anion gap used here (ADA 2024: AG > 12 mmol/L indicates high-AG acidosis). */
export const AG_REF = 12;
/** Osmolal gap above 10 is elevated (Lynd 2008 screening threshold). */
export const OSM_GAP_REF = 10;
/** Henderson-Hasselbalch: pH = 6.1 + log10(HCO3 / (0.03 × PCO2)). */
export const hhPH = (hco3: number, pco2: number) => 6.1 + Math.log10(Math.max(0.1, hco3) / (0.03 * Math.max(1, pco2)));
/** Winter's formula: expected PaCO2 = 1.5 × HCO3 + 8 (±2) mm Hg in metabolic acidosis. */
export const wintersPco2 = (hco3: number) => 1.5 * hco3 + 8;
/** Anion gap without potassium. */
export const anionGap = (na: number, cl: number, hco3: number) => na - cl - hco3;
/** Figge 1998: add 2.5 mEq/L for each 1 g/dL that albumin is below 4.0 g/dL. */
export const albuminCorrectedAG = (ag: number, albumin: number) => ag + 2.5 * (4 - albumin);
/** Delta ratio = rise in anion gap / fall in bicarbonate (reference AG 12, HCO3 24). */
export const deltaRatio = (agCorr: number, hco3: number, agRef = AG_REF, hco3Ref = 24) => (agCorr - agRef) / (hco3Ref - hco3);
/** Calculated serum osmolality (mOsm/kg): 2Na + glucose/18 + BUN/2.8 + ethanol/3.7 (mg/dL). */
export const calcOsm = (na: number, glucose: number, bun: number, ethanol = 0) => 2 * na + glucose / 18 + bun / 2.8 + ethanol / 3.7;
/** Effective serum osmolality (tonicity): 2Na + glucose/18. */
export const effectiveOsm = (na: number, glucose: number) => 2 * na + glucose / 18;
/** Corrected sodium: Na + 1.6 × (glucose − 100)/100 (mg/dL). */
export const correctedNa = (na: number, glucose: number) => na + 1.6 * ((glucose - 100) / 100);

/* ════════════════════════════ 1) Septic shock: first hours ════════════════════════════ */

export type ShockPresetId = 'pna' | 'hf' | 'child';
export type Fluid = 'balanced' | 'saline';
export interface ShockPreset {
  id: ShockPresetId;
  label: string;
  blurb: string;
  weight: number;
  age: number;
  child: boolean;
  hf: boolean;
  sourceNeeded: boolean;
  sourceLabel: string;
  /** lowest MAP accepted as at target (mm Hg) */
  mapLo: number;
  mapNote: string;
  bolusOptions: number[]; // mL
  // model constants (illustrative)
  normMap: number; vasoDrop: number; P0: number; tau: number; lungK: number; lung0: number;
  spo2Base: number; dropPerLung: number; leak: number; lactate0: number; temp: number; rr: number;
}

export const SHOCK_PRESETS: Record<ShockPresetId, ShockPreset> = {
  pna: {
    id: 'pna', label: 'Adult 70 kg, pneumonia', weight: 70, age: 58, child: false, hf: false, sourceNeeded: false,
    blurb: '58-year-old, 70 kg. Right lower lobe pneumonia, fever 39.2 °C, RR 30/min, confused. MAP 58 mm Hg, lactate 4.6 mmol/L.',
    sourceLabel: 'no drainable source (lobar pneumonia, no empyema on POCUS)',
    mapLo: 65, mapNote: 'Initial MAP target 65 mm Hg (SSC adults, strong recommendation).',
    bolusOptions: [500, 1000],
    normMap: 82, vasoDrop: 16, P0: -8, tau: 18, lungK: 0.08, lung0: 1, spo2Base: 91, dropPerLung: 1.6, leak: 0.5, lactate0: 4.6, temp: 39.2, rr: 30,
  },
  hf: {
    id: 'hf', label: 'Adult 80 kg, urosepsis + HF', weight: 80, age: 72, child: false, hf: true, sourceNeeded: true,
    blurb: '72-year-old, 80 kg, heart failure with EF 25%. Fever, flank pain, obstructing ureteral stone with infected hydronephrosis. MAP 56 mm Hg, lactate 3.8 mmol/L.',
    sourceLabel: 'urgent decompression of the obstructed infected kidney (nephrostomy or ureteral stent)',
    mapLo: 60, mapNote: 'Age ≥65 y: SSC 2026 suggests an initial MAP target of 60–65 mm Hg.',
    bolusOptions: [250, 500, 1000],
    normMap: 80, vasoDrop: 20, P0: -4, tau: 7, lungK: 0.22, lung0: 1.6, spo2Base: 94, dropPerLung: 1.9, leak: 0.35, lactate0: 3.8, temp: 38.9, rr: 26,
  },
  child: {
    id: 'child', label: 'Child 20 kg (6 y)', weight: 20, age: 6, child: true, hf: false, sourceNeeded: false,
    blurb: '6-year-old, 20 kg. Fever 39.8 °C, cold mottled legs, lethargic. MAP 44 mm Hg (Phoenix 1 point at age 5–<12 y), lactate 5.2 mmol/L (Phoenix 1 point).',
    sourceLabel: 'no drainable source identified (suspected bacteremia)',
    mapLo: 49, mapNote: 'Phoenix: MAP > 48 mm Hg scores 0 cardiovascular points at age 5–<12 y. SSC sets no MAP target in children.',
    bolusOptions: [200, 400],
    normMap: 66, vasoDrop: 12, P0: -10, tau: 22, lungK: 0.07, lung0: 0.6, spo2Base: 95, dropPerLung: 1.6, leak: 0.6, lactate0: 5.2, temp: 39.8, rr: 34,
  },
};

export type O2Level = 'ra' | 'nc' | 'hfnc' | 'vent';
export interface ShockLog { t: number; text: string; kind: 'act' | 'info' | 'warn' | 'good' }
export interface ShockPoint { t: number; map: number; hr: number; spo2: number; crt: number; uop: number; lactate: number; fluidPerKg: number; pressor: number }
export interface ShockState {
  preset: ShockPresetId;
  t: number; // minutes since recognition
  P: number; // preload shortfall, mm Hg (negative = deficit)
  lung: number; // lung water, arbitrary units
  S: number; // vasoplegia severity (1 = presentation)
  lactate: number;
  pressor: number; // µg/kg/min (norepinephrine, or epinephrine in the child if chosen)
  agent: 'ne' | 'epi';
  pressorStartT: number | null;
  vaso: boolean; vasoT: number | null;
  hydroT: number | null;
  abxT: number | null; culturesT: number | null; sourceT: number | null;
  lactateDraws: { t: number; v: number }[];
  o2: O2Level; o2T: number | null;
  intubDip: number;
  fluidML: number; salineML: number;
  boluses: { t: number; ml: number; fluid: Fluid }[];
  reassessT: number[];
  neHighSince: number | null;
  edemaT: number | null;
  log: ShockLog[];
  hist: ShockPoint[];
  ended: boolean;
}

export const SHOCK_STEP_MIN = 15;
export const SHOCK_END_MIN = 360;
export const fmtT = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

export interface ShockVitals { map: number; hr: number; spo2: number; crt: number; uop: number; perf: number; crackles: 'none' | 'basal' | 'diffuse'; resp: number; rr: number }

/** Bedside numbers from the hidden state (illustrative model). */
export function shockVitals(s: ShockState): ShockVitals {
  const p = SHOCK_PRESETS[s.preset];
  const resp = clamp(s.P / p.P0, 0, 1); // remaining fluid responsiveness 0..1
  const hydroBoost = s.hydroT !== null && s.t - s.hydroT >= 120 ? 0.15 : 0;
  const acid = clamp((s.lactate - 4) / 6, 0, 0.3);
  const sens = (1 - acid + hydroBoost) * (0.6 + 0.4 * (1 - resp));
  const emax = p.child ? 34 : 44;
  const pressorEff = s.pressor > 0 ? emax * (s.pressor / (s.pressor + 0.16)) * sens : 0;
  const vasoEff = s.vaso ? 7 * (0.7 + 0.3 * (1 - resp)) : 0;
  const map = p.normMap + s.P - p.vasoDrop * s.S + pressorEff + vasoEff - s.intubDip;
  const perf = clamp((map - (p.child ? 34 : 45)) / (p.child ? 16 : 20), 0, 1) * (0.55 + 0.45 * (1 - resp));
  const pressHr = s.agent === 'epi' ? s.pressor * 60 : s.pressor * 20;
  const hr = p.child
    ? 95 + 40 * s.S + 1.2 * Math.max(0, p.mapLo + 12 - map) + 15 * resp + pressHr + (p.temp - 37) * 8 * Math.min(1, s.S)
    : 72 + 25 * s.S + 1.0 * Math.max(0, 75 - map) + 10 * resp + pressHr + (p.temp - 37) * 6 * Math.min(1, s.S);
  const lungOver = Math.max(0, s.lung - 1);
  const o2Gain = s.o2 === 'nc' ? 4 : s.o2 === 'hfnc' ? 6 : s.o2 === 'vent' ? 8 : 0;
  const spo2 = clamp(p.spo2Base + o2Gain - p.dropPerLung * lungOver * (s.o2 === 'vent' ? 0.5 : 1), 70, 100);
  const crt = 2 + 3.5 * (1 - perf);
  const uop = p.child ? 0.2 + 1.6 * perf * perf : (p.hf ? 0.05 : 0.1) + 1.0 * perf * perf;
  const crackles = s.lung >= 5.5 ? 'diffuse' : s.lung >= 3 ? 'basal' : 'none';
  const rr = s.o2 === 'vent' ? 20 : p.rr + 4 * lungOver - 6 * (1 - s.S);
  return { map, hr: clamp(hr, 50, 210), spo2, crt, uop, perf, crackles, resp, rr: clamp(rr, 12, 60) };
}

function point(s: ShockState): ShockPoint {
  const v = shockVitals(s);
  const p = SHOCK_PRESETS[s.preset];
  return { t: s.t, map: round(v.map), hr: round(v.hr), spo2: round(v.spo2), crt: round(v.crt, 1), uop: round(v.uop, 2), lactate: round(s.lactate, 1), fluidPerKg: round(s.fluidML / p.weight, 1), pressor: s.pressor };
}

export function initShock(id: ShockPresetId): ShockState {
  const p = SHOCK_PRESETS[id];
  const s: ShockState = {
    preset: id, t: 0, P: p.P0, lung: p.lung0, S: 1, lactate: p.lactate0, pressor: 0, agent: 'ne', pressorStartT: null,
    vaso: false, vasoT: null, hydroT: null, abxT: null, culturesT: null, sourceT: null, lactateDraws: [], o2: 'ra', o2T: null,
    intubDip: 0, fluidML: 0, salineML: 0, boluses: [], reassessT: [], neHighSince: null, edemaT: null,
    log: [{ t: 0, text: `Septic shock recognized. ${p.blurb}`, kind: 'info' }], hist: [], ended: false,
  };
  s.hist.push(point(s));
  return s;
}

export type ShockAction =
  | { k: 'cultures' } | { k: 'lactate' } | { k: 'abx' } | { k: 'reassess' } | { k: 'source' } | { k: 'vaso' } | { k: 'hydro' }
  | { k: 'bolus'; ml: number; fluid: Fluid }
  | { k: 'pressor'; dose: number }
  | { k: 'agent'; agent: 'ne' | 'epi' }
  | { k: 'o2'; level: O2Level };

/** What a reassessment shows (exam + POCUS), from the hidden state. */
export function reassessText(s: ShockState): string {
  const p = SHOCK_PRESETS[s.preset];
  const v = shockVitals(s);
  const ivc = v.resp > 0.4 ? 'IVC small and collapsing (likely fluid responsive)' : v.resp > 0.15 ? 'IVC mid-size with some variation (response uncertain)' : 'IVC plump with little variation (unlikely to respond to more fluid)';
  const lungs = s.lung >= 5.5 ? 'diffuse B-lines, crackles to mid-zones' : s.lung >= 3 ? 'B-lines at both bases, basal crackles' : 'A-lines, no crackles';
  const lv = p.hf ? ' LV: severely reduced function.' : '';
  return `Cap refill ${v.crt.toFixed(1)} s, ${v.perf > 0.75 ? 'warm' : 'cool'} extremities, UOP ${v.uop.toFixed(1)} mL/kg/h. POCUS: ${ivc}; lungs: ${lungs}.${lv}`;
}

/** Apply one learner action at the current time (immediate effect). */
export function applyShock(prev: ShockState, a: ShockAction): ShockState {
  if (prev.ended) return prev;
  const s: ShockState = { ...prev, log: [...prev.log], boluses: [...prev.boluses], reassessT: [...prev.reassessT], lactateDraws: [...prev.lactateDraws] };
  const p = SHOCK_PRESETS[s.preset];
  const L = (text: string, kind: ShockLog['kind'] = 'act') => s.log.push({ t: s.t, text, kind });
  switch (a.k) {
    case 'cultures':
      if (s.culturesT !== null) return prev;
      s.culturesT = s.t;
      L(s.abxT === null ? 'Blood cultures × 2 drawn before antimicrobials.' : 'Blood cultures drawn after antimicrobials (lower yield).');
      break;
    case 'lactate':
      s.lactateDraws.push({ t: s.t, v: round(s.lactate, 1) });
      L(`Lactate ${s.lactate.toFixed(1)} mmol/L.`);
      break;
    case 'abx':
      if (s.abxT !== null) return prev;
      s.abxT = s.t;
      L('Broad-spectrum antimicrobials given (chosen by suspected source, local resistance and MRSA risk).');
      break;
    case 'bolus': {
      const perKg = a.ml / p.weight;
      const before = clamp(s.P / p.P0, 0, 1);
      const frac = 1 - Math.exp(-perKg / p.tau);
      s.P = s.P - s.P * frac;
      s.lung += perKg * (1 - before * frac) * p.lungK;
      s.fluidML += a.ml;
      if (a.fluid === 'saline') s.salineML += a.ml;
      s.boluses.push({ t: s.t, ml: a.ml, fluid: a.fluid });
      L(`${a.ml} mL ${a.fluid === 'balanced' ? 'balanced crystalloid' : '0.9% saline'} bolus (${perKg.toFixed(0)} mL/kg). Total ${Math.round(s.fluidML / p.weight)} mL/kg.`);
      break;
    }
    case 'reassess':
      s.reassessT.push(s.t);
      L(`Reassessed: ${reassessText(s)}`, 'info');
      break;
    case 'pressor': {
      const d = clamp(round(a.dose, 2), 0, p.child ? 1 : 1.5);
      if (d === s.pressor) return prev;
      const name = s.agent === 'epi' ? 'Epinephrine' : 'Norepinephrine';
      if (s.pressor === 0 && d > 0) { s.pressorStartT = s.pressorStartT ?? s.t; L(`${name} started at ${d.toFixed(2)} µg/kg/min (peripheral line acceptable while central access is placed).`); }
      else if (d === 0) L(`${name} stopped.`);
      else L(`${name} ${d > s.pressor ? 'increased' : 'decreased'} to ${d.toFixed(2)} µg/kg/min (${(d * p.weight).toFixed(1)} µg/min).`);
      s.pressor = d;
      break;
    }
    case 'agent':
      if (s.pressor > 0 || !p.child || s.agent === a.agent) return prev;
      s.agent = a.agent;
      L(`Vasoactive agent set to ${a.agent === 'epi' ? 'epinephrine' : 'norepinephrine'}.`, 'info');
      break;
    case 'vaso':
      if (s.vaso || p.child) return prev;
      s.vaso = true; s.vasoT = s.t;
      L('Vasopressin 0.03 U/min added (fixed dose, not titrated).');
      break;
    case 'hydro':
      if (s.hydroT !== null) return prev;
      s.hydroT = s.t;
      L(p.child ? 'Hydrocortisone given.' : 'Hydrocortisone 50 mg IV every 6 h (200 mg/day) started.');
      break;
    case 'source':
      if (s.sourceT !== null) return prev;
      s.sourceT = s.t;
      L(p.sourceNeeded ? `Source control: ${p.sourceLabel}.` : `Source search: ${p.sourceLabel}.`);
      break;
    case 'o2': {
      if (a.level === s.o2) return prev;
      if (a.level === 'vent') { s.intubDip = 10; L('Intubated and ventilated (induction drops MAP for a few minutes).'); }
      else L(a.level === 'nc' ? 'Nasal cannula oxygen started.' : a.level === 'hfnc' ? 'High-flow nasal oxygen started.' : 'Oxygen stopped.');
      s.o2 = a.level; s.o2T = s.o2T ?? s.t;
      break;
    }
  }
  return s;
}

/** Advance 15 minutes of illustrative physiology. */
export function advanceShock(prev: ShockState): ShockState {
  if (prev.ended) return prev;
  const s: ShockState = { ...prev, log: [...prev.log], hist: [...prev.hist] };
  const p = SHOCK_PRESETS[s.preset];
  const v0 = shockVitals(s);
  // Infection course: worsens without antimicrobials; improves ~1 h after them, slowly unless an indicated source is controlled.
  if (s.abxT === null) s.S += 0.02;
  else if (s.t - s.abxT >= 60) {
    const sourceOk = !p.sourceNeeded || (s.sourceT !== null && s.t - s.sourceT >= 45);
    s.S -= sourceOk ? 0.028 : 0.006;
  }
  if (p.sourceNeeded && s.sourceT === null && s.t > 180) s.S += 0.01;
  s.S = clamp(s.S, 0.15, 1.7);
  // Capillary leak erodes the preload gained by fluids.
  s.P = Math.max(p.P0 * 1.6, s.P - p.leak * s.S * s.S * 0.5);
  // Lactate: produced when perfusion is poor, cleared when it is restored; epinephrine adds a β2 lactate rise.
  const prod = 0.26 * s.S * (1 - v0.perf) + (s.agent === 'epi' ? 0.25 * s.pressor : 0);
  const clear = s.lactate * 0.065 * (0.35 + 0.65 * v0.perf);
  s.lactate = clamp(s.lactate + prod - clear, 0.6, 20);
  s.intubDip = Math.max(0, s.intubDip - 7);
  s.t += SHOCK_STEP_MIN;
  if (s.pressor >= 0.25 && s.neHighSince === null) s.neHighSince = s.t;
  if (s.pressor < 0.25) s.neHighSince = null;
  const v = shockVitals(s);
  if (s.lung >= 5.5 && s.edemaT === null) { s.edemaT = s.t; s.log.push({ t: s.t, text: `Pulmonary edema: diffuse crackles, SpO₂ ${Math.round(v.spo2)}%. More fluid now harms.`, kind: 'warn' }); }
  if (v.spo2 < 90 && s.o2 === 'ra') s.log.push({ t: s.t, text: `SpO₂ ${Math.round(v.spo2)}% on room air.`, kind: 'warn' });
  if (v.map < p.mapLo - 10) s.log.push({ t: s.t, text: `MAP ${Math.round(v.map)} mm Hg: severe hypotension.`, kind: 'warn' });
  s.hist.push(point(s));
  if (s.t >= SHOCK_END_MIN) s.ended = true;
  return s;
}

export const endShock = (s: ShockState): ShockState => ({ ...s, ended: true });

/** The next move a guideline-concordant clinician would make, with the reason. */
export function hintShock(s: ShockState): { text: string; src: string[] } {
  const p = SHOCK_PRESETS[s.preset];
  const v = shockVitals(s);
  const perKg = s.fluidML / p.weight;
  const lastBolus = s.boluses[s.boluses.length - 1];
  const reassessedSince = lastBolus ? s.reassessT.some((t) => t >= lastBolus.t) : true;
  const ssc = p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2026', 'ea-hour1'];
  if (s.lactateDraws.length === 0) return { text: 'Measure lactate now: it sets the baseline and the perfusion target.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-hour1', 'ea-ssc-2021'] };
  if (s.culturesT === null && s.abxT === null) return { text: 'Draw blood cultures now, then give antimicrobials without delay (cultures must not hold up the first dose).', src: ssc };
  if (s.abxT === null) return { text: 'Give broad-spectrum antimicrobials now: septic shock, ideally within 1 h of recognition.', src: ssc };
  if (lastBolus && !reassessedSince) return { text: 'Reassess before the next bolus: cap refill, lungs and POCUS (IVC, B-lines). Give more only if still hypoperfused and fluid responsive.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021'] };
  if (s.lung >= 3 && v.map < p.mapLo && s.pressor === 0) return { text: 'Fluid intolerant (crackles, B-lines): stop boluses and start a vasopressor to restore MAP.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021'] };
  const fluidGoal = p.child ? 40 : 30;
  const hypoperf = v.map < p.mapLo || s.lactate >= 2 || v.crt > 3;
  if (hypoperf && perKg < fluidGoal && v.resp > 0.2 && s.lung < 3) {
    return p.child
      ? { text: `Give a 10–20 mL/kg balanced crystalloid bolus (${p.weight * 10}–${p.weight * 20} mL), then reassess; up to 40–60 mL/kg in the first hour while shock persists and no overload appears.`, src: ['ea-ssc-peds-2026'] }
      : { text: `Give balanced crystalloid in ${p.hf ? '250–500' : '500–1000'} mL steps toward at least 30 mL/kg (${30 * p.weight} mL) within 3 h, reassessing after each step${p.hf ? ' and stopping at the first sign of fluid intolerance' : ''}.`, src: ['ea-ssc-2026', 'ea-ssc-2021'] };
  }
  if (v.map < p.mapLo && s.pressor === 0) return { text: p.child ? 'Shock persists after fluid: start epinephrine or norepinephrine (peripheral access is acceptable) and titrate to perfusion.' : `MAP below ${p.mapLo} mm Hg after fluid: start norepinephrine (a peripheral line is acceptable) at 0.05 µg/kg/min and titrate.`, src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021', 'ea-ssc-2026'] };
  if (p.sourceNeeded && s.sourceT === null) return { text: 'Arrange source control: decompress the obstructed infected kidney, ideally within 6 h of diagnosis (SSC 2026).', src: ['ea-ssc-2026'] };
  if (v.map < p.mapLo && !p.child && s.pressor >= 0.25 && !s.vaso) return { text: 'Norepinephrine is escalating: add vasopressin 0.03 U/min rather than pushing norepinephrine higher (2026 panel median start 0.3 µg/kg/min).', src: ['ea-ssc-2021', 'ea-ssc-2026'] };
  if (v.map < p.mapLo) return { text: `Titrate the vasopressor up by 0.05 µg/kg/min toward MAP ${p.child ? '> 48' : p.hf ? '60–65' : '65'} mm Hg.`, src: p.child ? ['ea-phoenix'] : ['ea-ssc-2026'] };
  if (!p.child && s.neHighSince !== null && s.t - s.neHighSince >= 240 && s.hydroT === null) return { text: 'Ongoing vasopressor need (here ≥0.25 µg/kg/min for ≥4 h, the 2021 trigger): consider IV hydrocortisone 200 mg/day (50 mg every 6 h). SSC 2026 suggests corticosteroids without a set trigger.', src: ['ea-ssc-2026', 'ea-ssc-2021'] };
  if (v.map > p.mapLo + 12 && s.pressor > 0) return { text: 'MAP well above target: wean the vasopressor by 0.05 µg/kg/min.', src: ['ea-ssc-2021'] };
  if (s.lactateDraws.length === 1 && s.lactateDraws[0].v > 2 && s.t >= 90) return { text: 'Initial lactate was >2 mmol/L: remeasure it to confirm it is falling.', src: ['ea-hour1'] };
  if (v.spo2 < 92 && s.o2 === 'ra') return { text: p.child ? 'Give oxygen for hypoxemia.' : 'Give oxygen; for sepsis-induced hypoxemic respiratory failure, high-flow nasal oxygen is preferred over NIV.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021'] };
  return { text: 'On track: keep reassessing perfusion every 15–30 min and advance time.', src: ssc };
}

export type GradeStatus = 'pass' | 'late' | 'missed' | 'na' | 'info';
export interface GradeItem { id: string; label: string; target: string; status: GradeStatus; when: string; why: string; src: string[] }

/** End-of-run debrief: each guideline item, when it was done, and pass/late/missed. */
export function gradeShock(s: ShockState): GradeItem[] {
  const p = SHOCK_PRESETS[s.preset];
  const at = (t: number | null) => (t === null ? 'not done' : `T+${fmtT(t)}`);
  const timed = (t: number | null, limit: number): GradeStatus => (t === null ? 'missed' : t <= limit ? 'pass' : 'late');
  const items: GradeItem[] = [];
  const firstLac = s.lactateDraws[0];
  items.push({ id: 'lactate', label: 'Lactate measured', target: '≤1 h', status: timed(firstLac ? firstLac.t : null, 60), when: at(firstLac ? firstLac.t : null), why: p.child ? 'SSC children 2026 recommends (strong) measuring lactate in the initial evaluation; ≥5 mmol/L scores a Phoenix cardiovascular point.' : 'Lactate defines septic shock (Sepsis-3: >2 mmol/L with vasopressor need) and guides resuscitation.', src: p.child ? ['ea-ssc-peds-2026', 'ea-phoenix'] : ['ea-hour1', 'ea-sepsis3'] });
  const cultStatus: GradeStatus = s.culturesT === null ? 'missed' : s.abxT !== null && s.culturesT > s.abxT ? 'late' : 'pass';
  items.push({ id: 'cultures', label: 'Blood cultures before antimicrobials', target: 'before the first dose, without delaying it', status: cultStatus, when: at(s.culturesT), why: 'Cultures drawn after antimicrobials lose yield; they must not delay the first dose (SSC 2021 restates "no substantial delay, i.e. <45 min").', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2026', 'ea-ssc-2021'] });
  items.push({ id: 'abx', label: 'Antimicrobials', target: '≤1 h', status: timed(s.abxT, 60), when: at(s.abxT), why: 'Septic shock: give antimicrobials immediately, ideally within 1 h of recognition (strong recommendation).', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2026'] });
  const cum = (limit: number) => s.boluses.filter((b) => b.t <= limit).reduce((a, b) => a + b.ml, 0) / p.weight;
  const reassessOk = s.boluses.every((b, i) => i === 0 || s.reassessT.some((t) => t >= s.boluses[i - 1].t && t <= b.t));
  if (p.child) {
    const h1 = cum(60);
    const shockGone = s.hist.some((h) => h.t <= 60 && h.map >= p.mapLo && h.crt <= 3);
    const stopped = s.reassessT.some((t) => t <= 60) && s.lung >= 3;
    const st: GradeStatus = h1 >= 40 && h1 <= 60 ? 'pass' : h1 > 60 ? 'late' : shockGone || stopped ? 'pass' : cum(120) >= 40 ? 'late' : 'missed';
    items.push({ id: 'fluid', label: 'Boluses of 10–20 mL/kg, up to 40–60 mL/kg in hour 1', target: '40–60 mL/kg by 1 h while shock persists', status: st, when: `${h1.toFixed(0)} mL/kg by 1 h`, why: 'SSC children (ICU available): up to 40–60 mL/kg in 10–20 mL/kg boluses over the first hour, stopping if shock resolves or overload appears.', src: ['ea-ssc-peds-2026'] });
  } else {
    const h3 = cum(180);
    const intolerant = s.reassessT.length > 0 && s.lung >= 3 && s.pressorStartT !== null;
    const st: GradeStatus = h3 >= 30 ? (p.hf && s.edemaT !== null ? 'late' : 'pass') : p.hf && intolerant && s.edemaT === null ? 'pass' : cum(SHOCK_END_MIN) >= 30 ? 'late' : 'missed';
    items.push({ id: 'fluid', label: '≥30 mL/kg crystalloid', target: 'within 3 h', status: st, when: `${h3.toFixed(0)} mL/kg by 3 h`, why: p.hf ? 'SSC suggests ≥30 mL/kg within 3 h; with EF 25%, give it in small steps with reassessment and switch to vasopressor at the first sign of fluid intolerance (pass if you did).' : 'SSC suggests at least 30 mL/kg IV crystalloid within the first 3 h for sepsis-induced hypoperfusion or septic shock.', src: ['ea-ssc-2026', 'ea-ssc-2021'] });
  }
  items.push({ id: 'reassess', label: 'Reassessed between boluses', target: 'before every repeat bolus', status: s.boluses.length < 2 ? (s.reassessT.length ? 'pass' : 'info') : reassessOk ? 'pass' : 'late', when: `${s.reassessT.length} reassessment${s.reassessT.length === 1 ? '' : 's'}`, why: p.child ? 'Reassess after each bolus for response and for hepatomegaly, crackles or B-lines; cardiac and lung POCUS is suggested where trained (2026).' : 'Dynamic measures (passive leg raise, response to a bolus, POCUS) beat static ones for deciding on more fluid.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021'] });
  const salineMost = s.fluidML > 0 && s.salineML / s.fluidML > 0.5;
  items.push({ id: 'balanced', label: 'Balanced crystalloid over 0.9% saline', target: 'most of the volume', status: s.fluidML === 0 ? 'na' : salineMost ? 'late' : 'pass', when: s.fluidML ? `${Math.round((100 * (s.fluidML - s.salineML)) / s.fluidML)}% balanced` : 'no fluid', why: 'Adult (2026, moderate certainty) and pediatric guidelines suggest balanced crystalloids over 0.9% saline.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2026'] });
  const need = s.hist.find((h) => h.map < p.mapLo && (h.fluidPerKg >= (p.child ? 40 : p.hf ? 6 : 14) || h.t >= 60 || (p.hf && h.t >= 30)));
  let vs: GradeStatus = 'na';
  if (need) vs = s.pressorStartT === null ? 'missed' : s.pressorStartT <= need.t + 60 ? 'pass' : 'late';
  items.push({ id: 'pressor', label: p.child ? 'Vasoactive for fluid-refractory shock' : 'Norepinephrine for persistent hypotension', target: 'within 1 h of hypotension persisting after fluid', status: vs, when: at(s.pressorStartT), why: p.child ? 'Start vasoactives peripherally rather than delay; SSC 2026 found insufficient evidence to prefer epinephrine or norepinephrine.' : "Hour-1 bundle: vasopressors if hypotensive during or after fluid to keep MAP ≥65 mm Hg; norepinephrine is first-line (strong). The 1 h window is this app's grading convention.", src: p.child ? ['ea-ssc-peds-2026'] : ['ea-hour1', 'ea-ssc-2021'] });
  const firstAtGoal = s.hist.find((h) => h.map >= p.mapLo);
  items.push({ id: 'map', label: p.child ? 'MAP out of the Phoenix hypotension band' : `MAP at target (≥${p.mapLo} mm Hg)`, target: p.child ? 'MAP > 48 mm Hg' : p.hf ? '60–65 mm Hg (age ≥65 y)' : '65 mm Hg', status: firstAtGoal ? (firstAtGoal.t <= 120 ? 'pass' : 'late') : 'missed', when: firstAtGoal ? `first at T+${fmtT(firstAtGoal.t)}` : 'never', why: p.child ? 'No pediatric MAP target is recommended; Phoenix scores MAP 36–48 mm Hg (age 5–<12 y) as cardiovascular dysfunction.' : 'Initial MAP target 65 mm Hg (strong); SSC 2026 suggests 60–65 mm Hg at age ≥65 y. Higher targets add vasopressor exposure without benefit. "By 2 h" is this app\'s grading convention.', src: p.child ? ['ea-phoenix'] : ['ea-ssc-2026', 'ea-ssc-2021'] });
  if (firstLac && firstLac.v > 2) {
    const rep = s.lactateDraws.find((d) => d.t > firstLac.t);
    items.push({ id: 'relactate', label: 'Lactate remeasured', target: 'initial >2 mmol/L: remeasure (graded ≤4 h)', status: rep ? (rep.t <= 240 ? 'pass' : 'late') : 'missed', when: rep ? `T+${fmtT(rep.t)}: ${rep.v} mmol/L` : 'not repeated', why: "Hour-1 bundle: remeasure if the initial lactate is >2 mmol/L; SSC suggests guiding resuscitation to a falling lactate. The 4 h window is this app's grading convention.", src: ['ea-hour1', 'ea-ssc-2021'] });
  }
  if (p.sourceNeeded) items.push({ id: 'source', label: 'Source control', target: '≤6 h of diagnosis', status: timed(s.sourceT, 360), when: at(s.sourceT), why: 'SSC 2026 suggests source control ideally within 6 h; antimicrobials alone cannot clear an obstructed infected kidney.', src: ['ea-ssc-2026'] });
  if (!p.child) {
    const highNe = s.hist.some((h) => h.pressor >= 0.25);
    items.push({ id: 'vaso', label: 'Vasopressin added as norepinephrine rises', target: 'norepinephrine escalating (panel median start 0.3 µg/kg/min)', status: !highNe ? (s.vaso ? 'info' : 'na') : s.vaso ? 'pass' : 'missed', when: at(s.vasoT), why: 'SSC 2026 suggests adding vasopressin for adults on escalating norepinephrine (conditional, moderate certainty); the panel starts it at a median 0.3 µg/kg/min (IQR 0.2–0.5). Dose 0.03 U/min is from 2021 and VASST. This sim grades it once norepinephrine reaches 0.25.', src: ['ea-ssc-2021', 'ea-ssc-2026'] });
    const steroidTrigger = s.hist.some((h, i) => h.pressor >= 0.25 && s.hist.slice(i, i + 17).length >= 17 && s.hist.slice(i, i + 17).every((x) => x.pressor >= 0.25));
    items.push({ id: 'hydro', label: 'IV hydrocortisone for ongoing vasopressor need', target: 'suggested, no set trigger (2021: ≥0.25 µg/kg/min for ≥4 h)', status: steroidTrigger ? (s.hydroT !== null ? 'pass' : 'info') : s.hydroT !== null ? 'info' : 'na', when: at(s.hydroT), why: 'SSC 2026 suggests IV corticosteroids for septic shock (conditional, low certainty) with no dose or trigger; most of the panel give hydrocortisone 200 mg/day. Not giving it shows as a note, not an error, because the recommendation is conditional.', src: ['ea-ssc-2021', 'ea-ssc-2026'] });
  } else {
    items.push({ id: 'hydro', label: 'Hydrocortisone', target: 'not if stable after fluid + vasoactives', status: s.hydroT === null ? 'info' : 'late', when: at(s.hydroT), why: 'SSC children 2026: suggests against IV hydrocortisone if stable after fluid and vasoactives; no recommendation if still unstable.', src: ['ea-ssc-peds-2026'] });
  }
  items.push({ id: 'overload', label: 'Avoided pulmonary edema', target: 'no fluid overload', status: s.edemaT === null ? 'pass' : 'missed', when: s.edemaT === null ? 'none' : `edema at T+${fmtT(s.edemaT)}`, why: p.hf ? 'With EF 25% the heart cannot use extra preload; fluid beyond the responsive phase goes to the lungs.' : 'Stop boluses when the patient is no longer fluid responsive or shows overload; switch to vasopressor.', src: p.child ? ['ea-ssc-peds-2026'] : ['ea-ssc-2021'] });
  return items;
}

/* ════════════════════════════ 2) DKA / HHS hour by hour ════════════════════════════ */

export type DkaMode = 'adult' | 'child';
export type DkaPresetId = 'dka' | 'hhs' | 'peds' | 'eu';
export type DkaFluid = 'ns' | 'balanced' | 'half';
export interface DkaPreset {
  id: DkaPresetId; label: string; blurb: string; mode: DkaMode; kind: 'dka' | 'hhs';
  weight: number; glucose: number; bhb: number; na: number; cl: number; k: number; ph: number; deficitPerKg: number; sglt2: boolean;
  /** endogenous insulin effect, U/kg/h equivalent (model): residual secretion in type 2 diabetes */
  endo: number;
}
export const DKA_PRESETS: Record<DkaPresetId, DkaPreset> = {
  dka: { id: 'dka', label: 'Adult DKA', mode: 'adult', kind: 'dka', weight: 70, glucose: 520, bhb: 6, na: 131, cl: 98, k: 5.4, ph: 7.08, deficitPerKg: 80, sglt2: false, endo: 0,
    blurb: '24-year-old, 70 kg, type 1 diabetes, missed insulin for 2 days. Kussmaul breathing, alert. pH 7.08, HCO₃ 8, glucose 520 mg/dL, K 5.4, β-hydroxybutyrate 6 mmol/L.' },
  hhs: { id: 'hhs', label: 'Adult HHS', mode: 'adult', kind: 'hhs', weight: 80, glucose: 980, bhb: 0.8, na: 143, cl: 109, k: 4.8, ph: 7.34, deficitPerKg: 120, sglt2: false, endo: 0.03,
    blurb: '68-year-old, 80 kg, type 2 diabetes, 1 week of polyuria, now obtunded. Glucose 980 mg/dL, effective osmolality 340 mOsm/kg, pH 7.34, β-hydroxybutyrate 0.8.' },
  peds: { id: 'peds', label: 'Child 25 kg, moderate DKA', mode: 'child', kind: 'dka', weight: 25, glucose: 450, bhb: 5, na: 134, cl: 102, k: 4.6, ph: 7.15, deficitPerKg: 70, sglt2: false, endo: 0,
    blurb: '8-year-old, 25 kg, new-onset type 1 diabetes. Moderate DKA (ISPAD: pH <7.2 or HCO₃ <10): pH 7.15, HCO₃ 9, glucose 450 mg/dL, K 4.6. Assume 7% dehydration.' },
  eu: { id: 'eu', label: 'Euglycemic DKA (SGLT2i)', mode: 'adult', kind: 'dka', weight: 70, glucose: 190, bhb: 5.5, na: 136, cl: 103, k: 4.4, ph: 7.12, deficitPerKg: 60, sglt2: true, endo: 0.01,
    blurb: '55-year-old, 70 kg, type 2 diabetes on empagliflozin, 2 days of vomiting after surgery. Glucose only 190 mg/dL, pH 7.12, HCO₃ 9, β-hydroxybutyrate 5.5.' },
};

/** Sourced thresholds by mode (ADA 2024 adults; ISPAD 2022 children). */
export const DKA_RULES = {
  adult: { kHoldInsulin: 3.5, kStartReplace: 5.0, dextroseAt: 250, bicarbBelowPh: 7.0, bhbResolved: 0.6 },
  child: { kHoldInsulin: 3.5, kStartReplace: 5.5, dextroseAt: 300, bicarbBelowPh: 6.9, bhbResolved: 1.0 },
} as const;

export interface DkaOrder {
  fluid: DkaFluid;
  /** adult: mL/h; child: mL/kg/h */
  rate: number;
  /** adult: extra mL bolus; child: mL/kg bolus over 20–30 min */
  bolus: number;
  insulin: number; // U/kg/h
  kPerL: number; // mmol/L in the running fluid
  dextrose: 0 | 5 | 10; // %
  bicarb: boolean;
}
export type DkaNote = { tone: 'ok' | 'warn' | 'stop' | 'info'; text: string; src: string[] };
export interface DkaHour {
  h: number; glucose: number; k: number; hco3: number; ag: number; bhb: number; ph: number; pco2: number; na: number; naCorr: number; cl: number; osm: number; uop: number;
  netFluidPerKg: number; order?: DkaOrder; notes: DkaNote[];
}
export interface DkaState {
  preset: DkaPresetId; h: number;
  glucose: number; bhb: number; nac: number; clc: number; k: number; pco2: number; deficit: number; dk: number; uop: number;
  insulinEverOn: boolean; resolvedAt: number | null; hist: DkaHour[]; flags: { h: number; tone: 'warn' | 'stop'; text: string }[];
  mental: number; // HHS mental status 0 (alert) .. 1 (obtunded)
}

const NA_FLUID: Record<DkaFluid, number> = { ns: 154, balanced: 130, half: 77 };
const CL_FLUID: Record<DkaFluid, number> = { ns: 154, balanced: 109, half: 77 };
export const DKA_FLUID_LABEL: Record<DkaFluid, string> = { ns: '0.9% NaCl', balanced: 'Balanced (Ringer’s lactate)', half: '0.45% NaCl' };

export interface DkaLabs { glucose: number; k: number; hco3: number; ag: number; bhb: number; ph: number; pco2: number; na: number; naCorr: number; cl: number; osm: number }
/** Measured values from the hidden state. HCO3 by electroneutrality: Na − Cl − 12 − 2.2 × β-OHB (model). */
export function dkaLabs(s: DkaState): DkaLabs {
  const na = s.nac - 1.6 * ((s.glucose - 100) / 100);
  const cl = s.clc * (na / s.nac);
  const hco3 = clamp(na - cl - AG_REF - 2.2 * s.bhb, 2, 34);
  const ph = hhPH(hco3, s.pco2);
  return { glucose: s.glucose, k: s.k, hco3, ag: na - cl - hco3, bhb: s.bhb, ph, pco2: s.pco2, na, naCorr: s.nac, cl, osm: effectiveOsm(na, s.glucose) };
}

function snap(s: DkaState, order: DkaOrder | undefined, notes: DkaNote[]): DkaHour {
  const p = DKA_PRESETS[s.preset];
  const l = dkaLabs(s);
  return { h: s.h, glucose: round(l.glucose), k: round(l.k, 1), hco3: round(l.hco3, 1), ag: round(l.ag), bhb: round(l.bhb, 2), ph: round(l.ph, 2), pco2: round(l.pco2), na: round(l.na), naCorr: round(l.naCorr), cl: round(l.cl), osm: round(l.osm), uop: round(s.uop, 1), netFluidPerKg: round((p.deficitPerKg * p.weight - s.deficit) / p.weight), order, notes };
}

export function initDka(id: DkaPresetId): DkaState {
  const p = DKA_PRESETS[id];
  const nac = correctedNa(p.na, p.glucose);
  const clc = p.cl * (nac / p.na);
  const hco3 = p.na - p.cl - AG_REF - 2.2 * p.bhb;
  const pco2 = hco3 / (0.03 * 10 ** (p.ph - 6.1));
  const s: DkaState = { preset: id, h: 0, glucose: p.glucose, bhb: p.bhb, nac, clc, k: p.k, pco2, deficit: p.deficitPerKg * p.weight, dk: 4.5, uop: p.kind === 'hhs' ? 0.4 : 1.5, insulinEverOn: false, resolvedAt: null, hist: [], flags: [], mental: p.kind === 'hhs' ? 1 : 0 };
  s.hist.push(snap(s, undefined, []));
  return s;
}

export interface Resolution { met: { label: string; ok: boolean }[]; resolved: boolean }
/** Resolution criteria: adult DKA and HHS (ADA 2024), child DKA (ISPAD 2022). */
export function dkaResolution(s: DkaState): Resolution {
  const p = DKA_PRESETS[s.preset];
  const l = dkaLabs(s);
  if (p.kind === 'hhs') {
    const met = [
      { label: 'Osmolality <300 mOsm/kg', ok: l.osm < 300 },
      { label: 'Glucose <250 mg/dL', ok: l.glucose < 250 },
      { label: 'Urine output >0.5 mL/kg/h', ok: s.uop > 0.5 },
      { label: 'Mental status improved', ok: s.mental < 0.3 },
    ];
    return { met, resolved: met.every((m) => m.ok) };
  }
  if (p.mode === 'child') {
    const met = [
      { label: 'Venous pH >7.3', ok: l.ph > 7.3 },
      { label: 'HCO₃ >18 mmol/L', ok: l.hco3 > 18 },
      { label: 'β-OHB <1 mmol/L', ok: l.bhb < 1 },
    ];
    return { met, resolved: met.every((m) => m.ok) };
  }
  const met = [
    { label: 'Ketones <0.6 mmol/L', ok: l.bhb < 0.6 },
    { label: 'pH ≥7.3 or HCO₃ ≥18', ok: l.ph >= 7.3 || l.hco3 >= 18 },
    { label: 'Glucose <200 (ideal)', ok: l.glucose < 200 },
  ];
  return { met, resolved: met[0].ok && met[1].ok };
}

/** Adults: dextrose runs as a side line of up to 200 mL/h (part of the hourly volume). Children: dextrose is in the whole running fluid (two-bag style). */
export const DEX_SIDE_ML = 200;
/** Volume (mL) given this hour, its potassium (mmol) and dextrose (g). */
export function dkaHourVolume(p: DkaPreset, o: DkaOrder) {
  const runML = p.mode === 'child' ? o.rate * p.weight : o.rate;
  const bolusML = p.mode === 'child' ? o.bolus * p.weight : o.bolus;
  const dexML = p.mode === 'adult' ? Math.min(runML, DEX_SIDE_ML) : runML;
  return { runML, bolusML, dexML, total: runML + bolusML, kMmol: (o.kPerL * runML) / 1000, dexG: (o.dextrose * 10 * dexML) / 1000 };
}

/** Run one hour of the illustrative model, then check the sourced safety rules. */
export function stepDka(prev: DkaState, o: DkaOrder): DkaState {
  const p = DKA_PRESETS[prev.preset];
  const R = DKA_RULES[p.mode];
  const W = p.weight;
  const s: DkaState = { ...prev, hist: [...prev.hist], flags: [...prev.flags] };
  const l0 = dkaLabs(prev);
  const notes: DkaNote[] = [];
  const srcG = p.mode === 'child' ? ['ea-ispad-2022'] : ['ea-ada-2024'];
  const note = (tone: DkaNote['tone'], text: string, src = srcG) => { notes.push({ tone, text, src }); if (tone === 'warn' || tone === 'stop') s.flags.push({ h: prev.h + 1, tone, text }); };
  const wasResolved = dkaResolution(prev).resolved;
  const vol = dkaHourVolume(p, o);
  // ── Rules on the orders, judged against the labs the learner saw
  const insulinOn = o.insulin > 0;
  if (insulinOn && l0.k < R.kHoldInsulin) note('stop', `Insulin given with K ${l0.k.toFixed(1)} mmol/L. Hold insulin until K >3.5 and replace K first${p.mode === 'adult' ? ' (10 mmol/h)' : ''}: insulin drives K into cells → arrhythmia, respiratory muscle weakness.`);
  if (insulinOn && !wasResolved && l0.bhb >= R.bhbResolved && l0.glucose < R.dextroseAt && o.dextrose === 0) note('stop', `Glucose ${Math.round(l0.glucose)} mg/dL with ketosis and no dextrose. ${p.mode === 'child' ? 'ISPAD: add 5% dextrose at glucose 250–300 mg/dL (10–12.5% if needed)' : 'ADA: add 5–10% dextrose once glucose <250 mg/dL'} and keep insulin running to clear ketones.`);
  if (prev.insulinEverOn && !insulinOn && !wasResolved && l0.k >= R.kHoldInsulin) note('stop', 'Insulin stopped before resolution: ketogenesis restarts. Keep the infusion until resolved, then overlap SC basal insulin by 1–2 h.', ['ea-ada-2024']);
  if (o.kPerL > 0 && l0.k >= R.kStartReplace) note('warn', `K ${l0.k.toFixed(1)} mmol/L: start potassium once K is below ${R.kStartReplace.toFixed(1)}${p.mode === 'child' ? ' and urine output is documented' : ''}.`);
  if (insulinOn && o.kPerL === 0 && l0.k < R.kStartReplace && vol.runML > 0) note('warn', `K ${l0.k.toFixed(1)} mmol/L with insulin running and no K in fluids. ${p.mode === 'child' ? 'ISPAD: 40 mmol/L.' : 'ADA: 20–30 mmol/L keeps K 4–5 mmol/L.'}`);
  if (p.mode === 'child' && prev.h === 0 && insulinOn) note('warn', 'Insulin in the first hour: ISPAD starts the infusion at least 1 h after fluids begin, with no IV bolus.');
  if (p.mode === 'child' && o.bolus > 0 && prev.h > 0 && l0.ph > 7.0) note('info', 'Repeat boluses are for poor perfusion only; deficit replacement belongs in the hourly rate over 24–48 h.');
  if (p.mode === 'adult' && p.kind === 'dka' && insulinOn && o.dextrose > 0 && o.insulin > 0.05 && l0.glucose < 250 && !wasResolved) note('info', 'ADA 2024: once glucose <250 mg/dL and dextrose is added, reduce the infusion to 0.05 U/kg/h and hold glucose near 200 mg/dL.');
  if (p.kind === 'hhs' && insulinOn && o.insulin > 0.05 && l0.bhb < 3) note('info', 'HHS without significant ketonemia: ADA 2024 uses 0.05 U/kg/h (0.1 only for mixed DKA/HHS).');
  if (o.fluid === 'half' && prev.h < 2) note('warn', 'Hypotonic fluid first: ADA uses isotonic saline or balanced crystalloid initially; 0.45% saline only if osmolality stops falling despite positive balance.', ['ea-ada-2024']);
  if (o.bicarb) note('info', p.mode === 'child' ? 'Bicarbonate: ISPAD reserves it for pH <6.9 with impaired cardiac contractility or life-threatening hyperkalemia.' : 'Bicarbonate: 100 mmol in 400 mL sterile water over 2 h, only if pH <7.0 (ADA 2024).');

  // ── Physiology (illustrative model)
  const TBW = 0.6 * W; // L
  const ECF = 0.2 * W; // L
  const hyd = 0.3 + 0.7 * clamp(1 - s.deficit / (p.deficitPerKg * W), 0, 1);
  const acid = clamp((7.3 - l0.ph) / 0.3, 0, 1);
  const sens = 0.45 + 0.35 * hyd + 0.2 * (1 - acid);
  const u = o.insulin + p.endo;
  const G = s.glucose;
  const renal = Math.max(0, G - 180) * (0.04 + 0.16 * hyd) + (p.sglt2 ? 25 * (G / (G + 100)) : 0);
  const dil = G * (vol.total / 1000 / TBW) * 0.7;
  const ins = 700 * u * sens * (G / (G + 120));
  const hgp = 20 * (0.01 / (u + 0.01)) - 14 * (G / (G + 80));
  const dex = (vol.dexG * 1000) / (4 * W);
  s.glucose = clamp(G - renal - dil - ins + hgp + dex, 20, 1500);
  const starving = s.glucose < 100 && o.dextrose === 0 ? 0.15 : 0;
  const prod = 0.6 * (0.01 / (u + 0.01)) ** 2 + starving;
  const clearFrac = 0.08 + 2.4 * u * sens * (0.6 + 0.4 * hyd);
  const bhbCleared = s.bhb * clearFrac;
  s.bhb = clamp(s.bhb + prod - bhbCleared, 0.05, 12);
  const glycos = clamp((s.glucose - 180) / 400, 0, 1) + (p.sglt2 ? 0.3 : 0);
  const urineL = W * (0.0003 + 0.0007 * hyd + 0.003 * glycos * hyd);
  s.uop = (urineL * 1000) / W;
  s.deficit = s.deficit - vol.total + urineL * 1000 + W * (p.mode === 'child' ? 1 : 0.5); // + insensible losses (model)
  const naF = NA_FLUID[o.fluid];
  s.nac += ((naF - s.nac) * (vol.total / 1000)) / TBW + ((s.nac - 75) * urineL) / TBW;
  s.clc += (((CL_FLUID[o.fluid] - s.clc) * (vol.total / 1000)) / ECF) * 0.6 + (((s.clc - 70) * urineL) / ECF) * 0.5 + bhbCleared * 0.2 * hyd + (s.nac - 36 - s.clc) * 0.04 * hyd;
  if (o.bicarb) s.nac += ((p.mode === 'child' ? W : 50) / ECF) * 0.5; // adult: half of 100 mmol per hour of a 2 h infusion
  const shift = 0.2 * (u / 0.1) ** 0.8 * clamp(s.dk / 4.5, 0.25, 1);
  const kRenal = 0.035 * (s.k / 4) * (1 + glycos);
  const kRepl = (0.3 * vol.kMmol) / ECF;
  s.dk = Math.max(0, s.dk - (0.7 * vol.kMmol) / W);
  const pcoTarget = Math.min(40, wintersPco2(Math.max(4, dkaLabs(s).hco3)) + 1);
  s.pco2 += (pcoTarget - s.pco2) * 0.45;
  const l1 = dkaLabs(s);
  s.k = clamp(s.k - shift - 3 * (l1.ph - l0.ph) - kRenal + kRepl - (o.bicarb ? 0.3 : 0), 1.5, 8);
  s.mental = p.kind === 'hhs' ? clamp((l1.osm - 305) / 30, 0, 1) : 0;
  if (insulinOn) s.insulinEverOn = true;
  s.h = prev.h + 1;
  const l = dkaLabs(s);
  // ── Outcome checks
  const gFall = l0.glucose - l.glucose;
  const osmFall = l0.osm - l.osm;
  if (l.glucose < 70) note('stop', `Hypoglycemia: glucose ${Math.round(l.glucose)} mg/dL. Give dextrose; keep insulin running if ketosis persists.`);
  if (l.k <= 2.5) note('stop', `Severe hypokalemia: K ${l.k.toFixed(1)} mmol/L (≤2.5 is linked to higher inpatient mortality). Hold insulin and replace K.`, ['ea-ada-2024']);
  else if (l.k < 3.5) note('warn', `Hypokalemia: K ${l.k.toFixed(1)} mmol/L. Increase K replacement.`);
  if (p.kind === 'hhs' && gFall > 120) note('warn', `Glucose fell ${Math.round(gFall)} mg/dL in 1 h: ADA 2024 keeps the fall ≤90–120 mg/dL/h in HHS (cerebral edema risk).`);
  if (p.kind === 'hhs' && osmFall > 8) note('warn', `Effective osmolality fell ${osmFall.toFixed(1)} mOsm/kg in 1 h: keep it ≤3–8 mOsm/kg/h.`);
  if (p.kind === 'hhs') {
    const past = s.hist.filter((x) => x.h >= s.h - 24);
    const maxNa = Math.max(...past.map((x) => x.na), l.na);
    if (maxNa - l.na > 10) note('warn', `Sodium fell ${Math.round(maxNa - l.na)} mmol/L within 24 h: ADA 2024 limit is 10 mmol/L per 24 h.`);
  }
  if (p.mode === 'child' && gFall > 90 && o.dextrose === 0) note('warn', `Glucose fell ${Math.round(gFall)} mg/dL in 1 h (>5 mmol/L/h): ISPAD adds dextrose sooner when the fall is this fast.`);
  const net = (p.deficitPerKg * W - s.deficit) / W;
  if (net > p.deficitPerKg + (p.mode === 'child' ? 30 : 40)) note('warn', `Net fluid +${Math.round(net)} mL/kg exceeds the estimated deficit: watch for overload${p.mode === 'child' ? ' and cerebral edema signs' : ''}.`);
  const res = dkaResolution(s);
  if (res.resolved && s.resolvedAt === null) { s.resolvedAt = s.h; note('ok', `${p.kind === 'hhs' ? 'HHS' : 'DKA'} resolved at hour ${s.h}. Give SC basal insulin and stop the infusion 1–2 h later.`, ['ea-ada-2024']); }
  const story = explainHour(l0, l, o, p);
  if (!notes.some((n) => n.tone === 'stop' || n.tone === 'warn')) notes.unshift({ tone: 'ok', text: story, src: srcG });
  else notes.push({ tone: 'info', text: story, src: srcG });
  s.hist.push(snap(s, o, notes));
  return s;
}

function explainHour(a: DkaLabs, b: DkaLabs, o: DkaOrder, p: DkaPreset): string {
  const parts = [`Glucose ${Math.round(a.glucose)}→${Math.round(b.glucose)} mg/dL`, `β-OHB ${a.bhb.toFixed(1)}→${b.bhb.toFixed(1)}`, `HCO₃ ${a.hco3.toFixed(0)}→${b.hco3.toFixed(0)}`, `K ${a.k.toFixed(1)}→${b.k.toFixed(1)}`];
  if (p.kind === 'hhs') parts.push(`osm ${a.osm.toFixed(0)}→${b.osm.toFixed(0)}`);
  const why: string[] = [];
  if (o.insulin > 0) why.push('insulin moves glucose and K into cells and switches off ketogenesis');
  if (o.rate + o.bolus > 0) why.push('fluid restores renal clearance of glucose and ketones');
  if (o.dextrose > 0) why.push('dextrose lets insulin keep clearing ketones without hypoglycemia');
  if (b.cl - a.cl > 1.5) why.push('chloride is rising (saline load, urinary ketoanion loss): HCO₃ lags the ketone fall');
  const w = why.join('; ');
  return `${parts.join(', ')}. ${w ? w[0].toUpperCase() + w.slice(1) + '.' : ''}`;
}

/** What to do this hour, per the sourced guideline. */
export function hintDka(s: DkaState): { text: string; src: string[] } {
  const p = DKA_PRESETS[s.preset];
  const R = DKA_RULES[p.mode];
  const l = dkaLabs(s);
  if (dkaResolution(s).resolved) return { text: 'Resolved: give SC basal insulin and stop the infusion 1–2 h later; resume the usual regimen or 0.5–0.6 U/kg/day if insulin-naive.', src: ['ea-ada-2024'] };
  if (p.mode === 'child') {
    if (s.h === 0) return { text: `Give 10–20 mL/kg 0.9% saline over 20–30 min (${10 * p.weight}–${20 * p.weight} mL), then replace the deficit (7% ≈ ${70 * p.weight} mL) plus maintenance evenly over 24–48 h (about 4 mL/kg/h here). No insulin this hour.`, src: ['ea-ispad-2022'] };
    if (l.k < R.kHoldInsulin) return { text: `K ${l.k.toFixed(1)}: replace potassium first and defer insulin until K ≥3.5 mmol/L.`, src: ['ea-ispad-2022'] };
    const dexNeed = l.glucose < R.dextroseAt;
    return { text: `Run ~4 mL/kg/h; insulin 0.05–0.1 U/kg/h (no bolus); K 40 mmol/L once K <5.5 and voiding${dexNeed ? '; glucose ≤300 mg/dL: add 5% dextrose (10–12.5% if it keeps falling) rather than cutting insulin' : ''}. Watch for headache, vomiting, slowing heart rate, rising BP, altered consciousness.`, src: ['ea-ispad-2022'] };
  }
  if (l.k < R.kHoldInsulin) return { text: `K ${l.k.toFixed(1)} mmol/L: hold insulin, give potassium 10 mmol/h until K >3.5, continue fluids.`, src: ['ea-ada-2024'] };
  if (p.kind === 'hhs') {
    if (s.h < 2) return { text: 'Isotonic fluid 500–1000 mL/h first; insulin 0.05 U/kg/h without significant ketonemia (some wait until glucose stops falling with fluid). Keep glucose fall ≤90–120 mg/dL/h and osmolality fall ≤3–8 mOsm/kg/h.', src: ['ea-ada-2024'] };
    return { text: 'Slow, steady correction: fluid by hemodynamics and sodium, insulin 0.05 U/kg/h, 5–10% dextrose once glucose <250, K 20–30 mmol/L when K <5.0. 0.45% saline only if osmolality stops falling despite positive balance.', src: ['ea-ada-2024'] };
  }
  const kAdvice = l.k < R.kStartReplace ? 'add K 20–30 mmol/L' : 'no K yet (K ≥5.0); recheck';
  if (l.glucose < 250) return { text: `Glucose <250 with ketosis: add 5–10% dextrose, insulin 0.05 U/kg/h (titrate to glucose ~200), ${kAdvice}, fluid 150–250 mL/h by volume status.`, src: ['ea-ada-2024'] };
  if (s.h < 3) return { text: `Isotonic saline or balanced crystalloid 500–1000 mL/h for the first 2–4 h; fixed-rate insulin 0.1 U/kg/h; ${kAdvice}.${l.ph < 7 ? ' pH <7.0: bicarbonate may be considered.' : ''}`, src: ['ea-ada-2024'] };
  return { text: `Continue insulin 0.1 U/kg/h, fluid 250–500 mL/h by hydration and sodium, ${kAdvice}. Add dextrose as soon as glucose <250 mg/dL.`, src: ['ea-ada-2024'] };
}

/** The order a guideline-concordant clinician would write now (used by hints and by the model test). */
export function suggestDkaOrder(s: DkaState): DkaOrder {
  const p = DKA_PRESETS[s.preset];
  const R = DKA_RULES[p.mode];
  const l = dkaLabs(s);
  const resolved = dkaResolution(s).resolved;
  const kPerL = l.k < 3.5 ? 40 : l.k < R.kStartReplace ? (p.mode === 'child' ? 40 : 30) : 0;
  if (p.mode === 'child') {
    const insulin = s.h === 0 || l.k < R.kHoldInsulin ? 0 : 0.1;
    const dextrose: DkaOrder['dextrose'] = l.glucose < 200 ? 10 : l.glucose < R.dextroseAt ? 5 : 0;
    return { fluid: s.h === 0 ? 'ns' : 'balanced', rate: 4, bolus: s.h === 0 ? 10 : 0, insulin: resolved ? 0.05 : insulin, kPerL: s.h === 0 ? 0 : kPerL, dextrose, bicarb: false };
  }
  if (p.kind === 'hhs') {
    const hs = s.hist;
    const lastFall = hs.length >= 2 ? hs[hs.length - 2].glucose - l.glucose : 999;
    const insulin = l.k < R.kHoldInsulin ? 0 : s.insulinEverOn || lastFall < 90 ? 0.05 : 0;
    const stalled = hs.length >= 3 && (hs[hs.length - 3].osm - l.osm) / 2 < 3 && s.deficit < p.deficitPerKg * p.weight;
    const net = p.deficitPerKg * p.weight - s.deficit;
    return { fluid: stalled ? 'half' : 'ns', rate: s.h < 3 ? 750 : net < 0.6 * p.deficitPerKg * p.weight ? 500 : 250, bolus: 0, insulin, kPerL, dextrose: l.glucose < 150 ? 10 : l.glucose < 250 ? 5 : 0, bicarb: false };
  }
  const insulin = l.k < R.kHoldInsulin ? 0 : l.glucose < 250 ? 0.05 : 0.1;
  const dextrose: DkaOrder['dextrose'] = l.glucose < 150 ? 10 : l.glucose < 250 || p.sglt2 ? 5 : 0;
  return { fluid: 'balanced', rate: s.h < 3 ? 1000 : l.glucose < 250 ? 200 : 300, bolus: 0, insulin: resolved ? 0.05 : insulin, kPerL, dextrose, bicarb: false };
}

/** Debrief summary numbers. */
export function dkaSummary(s: DkaState) {
  const hs = s.hist;
  let maxFall = 0, maxOsmFall = 0;
  for (let i = 1; i < hs.length; i++) { maxFall = Math.max(maxFall, hs[i - 1].glucose - hs[i].glucose); maxOsmFall = Math.max(maxOsmFall, hs[i - 1].osm - hs[i].osm); }
  return {
    resolvedAt: s.resolvedAt, minK: Math.min(...hs.map((x) => x.k)), minG: Math.min(...hs.map((x) => x.glucose)), maxFall, maxOsmFall,
    stops: s.flags.filter((f) => f.tone === 'stop').length, warns: s.flags.filter((f) => f.tone === 'warn').length, hypoHours: hs.filter((x) => x.glucose < 70).length,
  };
}

/* ════════════════════════════ 3) Acid-base interpreter ════════════════════════════ */

export type Chronicity = 'auto' | 'acute' | 'chronic';
export interface AbInput { ph: number; pco2: number; hco3: number; na: number; cl: number; k?: number; albumin: number; glucose?: number; bun?: number; osm?: number; lactate?: number; ethanol?: number; chronicity: Chronicity }
export type AbPrimary = 'metabolic acidosis' | 'metabolic alkalosis' | 'respiratory acidosis' | 'respiratory alkalosis' | 'none';
export interface AbStep { key: string; title: string; verdict: string; detail: string; tone: 'ok' | 'warn' | 'stop' | 'info'; src: string[] }
export interface AbResult {
  steps: AbStep[]; emia: 'acidemia' | 'alkalemia' | 'normal'; primary: AbPrimary; disorders: string[]; summary: string; causes: string[];
  ag: number; agCorr: number; dr: number | null; og: number | null; hh: number; expected: { lo: number; hi: number; what: 'PaCO2' | 'HCO3' } | null;
}

/** Expected compensation ranges for the six simple disorders. */
export function expectedComp(primary: AbPrimary, pco2: number, hco3: number) {
  switch (primary) {
    case 'metabolic acidosis': { const c = wintersPco2(hco3); return { acute: { lo: c - 2, hi: c + 2 }, chronic: null, what: 'PaCO2' as const }; }
    case 'metabolic alkalosis': { const d = hco3 - 24; return { acute: { lo: 40 + 0.6 * d - 2, hi: Math.min(55, 40 + 0.75 * d + 2) }, chronic: null, what: 'PaCO2' as const }; }
    case 'respiratory acidosis': { const d = (pco2 - 40) / 10; return { acute: { lo: 24 + 1 * d - 1, hi: 24 + 2 * d + 1 }, chronic: { lo: 24 + 3 * d - 1, hi: 24 + 4 * d + 1 }, what: 'HCO3' as const }; }
    case 'respiratory alkalosis': { const d = (40 - pco2) / 10; return { acute: { lo: 24 - 2 * d - 1, hi: 24 - 1 * d + 1 }, chronic: { lo: 24 - 5 * d - 1, hi: 24 - 4 * d + 1 }, what: 'HCO3' as const }; }
    default: return null;
  }
}

const CAUSES: Record<string, string[]> = {
  hagma: ['ketoacidosis (diabetic, alcoholic, starvation)', 'lactic acidosis (shock, sepsis, metformin, seizures)', 'toxic alcohols (methanol, ethylene glycol)', 'salicylate', 'advanced kidney failure', '5-oxoproline (chronic acetaminophen)'],
  nagma: ['diarrhea or ileostomy losses', 'large-volume 0.9% saline', 'renal tubular acidosis', 'early kidney disease', 'carbonic anhydrase inhibitors'],
  metalk: ['vomiting or nasogastric suction', 'loop or thiazide diuretics', 'mineralocorticoid excess', 'post-hypercapnia'],
  respacid: ['COPD or severe asthma', 'opioid or sedative depression', 'neuromuscular weakness', 'obesity hypoventilation'],
  respalk: ['hypoxemia, pneumonia, pulmonary embolism', 'sepsis', 'salicylate (early)', 'anxiety, pain', 'pregnancy, liver failure'],
};

export function interpretAcidBase(x: AbInput): AbResult {
  const steps: AbStep[] = [];
  const BER = ['ea-berend-2014', 'ea-merck-ab'];
  const hh = hhPH(x.hco3, x.pco2);
  const consistent = Math.abs(hh - x.ph) <= 0.04;
  // 1. pH
  const emia: AbResult['emia'] = x.ph < 7.35 ? 'acidemia' : x.ph > 7.45 ? 'alkalemia' : 'normal';
  steps.push({ key: 'ph', title: '1. Acidemia or alkalemia', verdict: emia === 'normal' ? `pH ${x.ph.toFixed(2)}: within 7.35–7.45` : `pH ${x.ph.toFixed(2)}: ${emia}`, detail: `${emia === 'normal' ? 'A normal pH does not exclude disorders: opposing processes can cancel. ' : ''}Henderson–Hasselbalch from your PaCO₂ and HCO₃ gives pH ${hh.toFixed(2)}${consistent ? ' (consistent).' : ', which differs by more than 0.04: recheck the values or the sample.'}`, tone: consistent ? 'info' : 'warn', src: BER });
  // 2. primary
  let primary: AbPrimary = 'none';
  const lowH = x.hco3 < 22, highH = x.hco3 > 26, highC = x.pco2 > 45, lowC = x.pco2 < 35;
  const disorders: string[] = [];
  let mixedPrimary = false;
  const metAcidWins = (24 - x.hco3) / 24 >= (x.pco2 - 40) / 40;
  const metAlkWins = (x.hco3 - 24) / 24 >= (40 - x.pco2) / 40;
  if (emia === 'acidemia') {
    if (lowH && highC) { mixedPrimary = true; primary = metAcidWins ? 'metabolic acidosis' : 'respiratory acidosis'; }
    else primary = lowH ? 'metabolic acidosis' : highC ? 'respiratory acidosis' : metAcidWins ? 'metabolic acidosis' : 'respiratory acidosis';
  } else if (emia === 'alkalemia') {
    if (highH && lowC) { mixedPrimary = true; primary = metAlkWins ? 'metabolic alkalosis' : 'respiratory alkalosis'; }
    else primary = highH ? 'metabolic alkalosis' : lowC ? 'respiratory alkalosis' : metAlkWins ? 'metabolic alkalosis' : 'respiratory alkalosis';
  } else if (lowH && lowC) primary = x.ph < 7.4 ? 'metabolic acidosis' : 'respiratory alkalosis';
  else if (highH && highC) primary = x.ph < 7.4 ? 'respiratory acidosis' : 'metabolic alkalosis';
  else if (lowH && x.ph <= 7.4) primary = 'metabolic acidosis';
  else if (highC && x.ph <= 7.4) primary = 'respiratory acidosis';
  else if (highH && x.ph >= 7.4) primary = 'metabolic alkalosis';
  else if (lowC && x.ph >= 7.4) primary = 'respiratory alkalosis';
  steps.push({
    key: 'primary', title: '2. Primary disorder',
    verdict: mixedPrimary ? `Mixed: ${emia === 'acidemia' ? 'metabolic + respiratory acidosis' : 'metabolic + respiratory alkalosis'}` : primary === 'none' ? 'PaCO₂ and HCO₃ normal' : primary,
    detail: mixedPrimary ? 'PaCO₂ and HCO₃ both push pH the same way: two primary disorders, so compensation cannot be assessed.' : primary === 'none' ? 'No primary respiratory or metabolic change; check the anion gap for a hidden acidosis balanced by an alkalosis.' : `${primary.startsWith('metabolic') ? `HCO₃ ${x.hco3} mmol/L` : `PaCO₂ ${x.pco2} mm Hg`} explains the direction of the pH${emia === 'normal' ? ` (pH on the ${x.ph < 7.4 ? 'acid' : 'alkaline'} side of 7.40)` : ''}.`,
    tone: 'info', src: BER,
  });
  if (mixedPrimary) disorders.push(emia === 'acidemia' ? 'metabolic acidosis' : 'metabolic alkalosis', emia === 'acidemia' ? 'respiratory acidosis' : 'respiratory alkalosis');
  // 3. compensation
  let expected: AbResult['expected'] = null;
  const exp = !mixedPrimary ? expectedComp(primary, x.pco2, x.hco3) : null;
  if (exp) {
    disorders.push(primary);
    if (exp.what === 'PaCO2') {
      const r = exp.acute;
      expected = { lo: r.lo, hi: r.hi, what: 'PaCO2' };
      const rule = primary === 'metabolic acidosis' ? "Winter's formula: PaCO₂ = 1.5 × HCO₃ + 8 ± 2 mm Hg" : 'PaCO₂ rises 0.6–0.75 mm Hg per 1 mmol/L rise in HCO₃ (±2 here; rarely above 55)';
      let v = `Expected PaCO₂ ${r.lo.toFixed(0)}–${r.hi.toFixed(0)} mm Hg; measured ${x.pco2}.`;
      let tone: AbStep['tone'] = 'ok';
      if (x.pco2 > r.hi + 0.01) { v += ' Higher than expected → additional respiratory acidosis.'; disorders.push('respiratory acidosis'); tone = 'warn'; }
      else if (x.pco2 < r.lo - 0.01) { v += ' Lower than expected → additional respiratory alkalosis.'; disorders.push('respiratory alkalosis'); tone = 'warn'; }
      else v += ' Appropriate compensation.';
      steps.push({ key: 'comp', title: '3. Expected compensation', verdict: v, detail: rule, tone, src: primary === 'metabolic acidosis' ? ['ea-winters-1967', 'ea-merck-ab'] : ['ea-merck-ab', 'ea-kidney360'] });
    } else {
      const ac = exp.acute, ch = exp.chronic!;
      const resp = primary === 'respiratory acidosis';
      const fitsA = x.hco3 >= ac.lo && x.hco3 <= ac.hi, fitsC = x.hco3 >= ch.lo && x.hco3 <= ch.hi;
      let pick: 'acute' | 'chronic' = x.chronicity === 'chronic' ? 'chronic' : x.chronicity === 'acute' ? 'acute' : fitsC && !fitsA ? 'chronic' : 'acute';
      if (x.chronicity === 'auto' && !fitsA && !fitsC) pick = resp ? (x.hco3 > ac.hi ? 'chronic' : 'acute') : (x.hco3 < ac.lo ? 'chronic' : 'acute');
      const r = pick === 'acute' ? ac : ch;
      expected = { lo: r.lo, hi: r.hi, what: 'HCO3' };
      let v = `Expected HCO₃ (${pick}) ${r.lo.toFixed(0)}–${r.hi.toFixed(0)} mmol/L; measured ${x.hco3}.`;
      let tone: AbStep['tone'] = 'ok';
      const between = x.chronicity === 'auto' && ((resp && x.hco3 > ac.hi && x.hco3 < ch.lo) || (!resp && x.hco3 < ac.lo && x.hco3 > ch.hi));
      if (between) { v = `HCO₃ ${x.hco3} lies between the acute (${ac.lo.toFixed(0)}–${ac.hi.toFixed(0)}) and chronic (${ch.lo.toFixed(0)}–${ch.hi.toFixed(0)}) ranges: evolving or acute-on-chronic, or a small added metabolic process.`; tone = 'info'; }
      else if (x.hco3 > r.hi + 0.01) { v += ' Higher than expected → additional metabolic alkalosis.'; disorders.push('metabolic alkalosis'); tone = 'warn'; }
      else if (x.hco3 < r.lo - 0.01) { v += ' Lower than expected → additional metabolic acidosis.'; disorders.push('metabolic acidosis'); tone = 'warn'; }
      else v += ` Fits ${pick} ${primary}.`;
      const rule = resp ? 'Per 10 mm Hg rise in PaCO₂: HCO₃ +1–2 (acute), +3–4 (chronic) mmol/L' : 'Per 10 mm Hg fall in PaCO₂: HCO₃ −1–2 (acute), −4–5 (chronic) mmol/L';
      steps.push({ key: 'comp', title: '3. Expected compensation', verdict: v, detail: `${rule}; ±1 mmol/L margin added here.`, tone, src: ['ea-merck-ab', 'ea-kidney360'] });
    }
  } else {
    steps.push({ key: 'comp', title: '3. Expected compensation', verdict: mixedPrimary ? 'Not applicable: two primary disorders.' : 'Not applicable: no primary disorder.', detail: 'Compensation rules apply to a single primary process.', tone: 'info', src: BER });
  }
  // 4. anion gap
  const ag = anionGap(x.na, x.cl, x.hco3);
  const agCorr = albuminCorrectedAG(ag, x.albumin);
  const highAG = agCorr > AG_REF;
  const hidden = ag <= AG_REF && highAG;
  steps.push({ key: 'ag', title: '4. Anion gap, albumin-corrected', verdict: `AG ${ag.toFixed(0)} mmol/L; corrected for albumin ${x.albumin.toFixed(1)} g/dL → ${agCorr.toFixed(1)} mmol/L${highAG ? ': HIGH' : ''}.`, detail: `AG = Na − (Cl + HCO₃); add 2.5 per 1 g/dL albumin below 4.0. ${hidden ? 'Low albumin hid this gap: the uncorrected value looked normal.' : `Upper reference ${AG_REF} mmol/L (labs vary).`}`, tone: highAG ? 'warn' : 'ok', src: ['ea-figge-1998', 'ea-ada-2024'] });
  const metAcidPresent = disorders.includes('metabolic acidosis');
  if (highAG && !metAcidPresent) disorders.push('metabolic acidosis');
  // 5. delta ratio
  let dr: number | null = null;
  if (highAG && x.hco3 < 24) {
    dr = deltaRatio(agCorr, x.hco3);
    let v = `Δ ratio = (${agCorr.toFixed(1)} − ${AG_REF}) / (24 − ${x.hco3}) = ${dr.toFixed(2)}.`;
    let tone: AbStep['tone'] = 'ok';
    if (dr < 0.4) { v += ' <0.4: mostly hyperchloremic normal-gap acidosis.'; tone = 'warn'; disorders.push('normal anion gap metabolic acidosis'); }
    else if (dr < 0.8) { v += ' 0.4–0.8: high-gap plus normal-gap acidosis.'; tone = 'warn'; disorders.push('normal anion gap metabolic acidosis'); }
    else if (dr <= 2) v += ' 0.8–2: pure high anion gap acidosis (about 1 in DKA, often 1.6 in lactic acidosis).';
    else { v += ' >2: HCO₃ was high before the acid load → concurrent metabolic alkalosis (or compensated chronic respiratory acidosis).'; tone = 'warn'; if (primary !== 'respiratory acidosis') disorders.push('metabolic alkalosis'); }
    steps.push({ key: 'dr', title: '5. Delta ratio', verdict: v, detail: 'Compares the rise in gap with the fall in HCO₃. Buffering and urinary ketoanion loss shift it, so read it as a clue.', tone, src: ['ea-wrenn-1990'] });
  } else if (highAG) {
    steps.push({ key: 'dr', title: '5. Delta ratio', verdict: `High gap with HCO₃ ${x.hco3} (not low): a metabolic alkalosis offsets the gap acidosis.`, detail: 'A high gap means an acid load; a normal or high HCO₃ means alkali was gained too.', tone: 'warn', src: ['ea-wrenn-1990'] });
    disorders.push('metabolic alkalosis');
  } else if (metAcidPresent) {
    steps.push({ key: 'dr', title: '5. Delta ratio', verdict: 'Normal gap: hyperchloremic (normal anion gap) metabolic acidosis.', detail: 'The fall in HCO₃ is matched by a rise in chloride.', tone: 'warn', src: ['ea-berend-2014'] });
    disorders[disorders.indexOf('metabolic acidosis')] = 'normal anion gap metabolic acidosis';
  } else {
    steps.push({ key: 'dr', title: '5. Delta ratio', verdict: 'Not needed: no high anion gap.', detail: 'The delta ratio is only meaningful when the corrected gap is high.', tone: 'info', src: ['ea-wrenn-1990'] });
  }
  if (highAG) disorders[disorders.indexOf('metabolic acidosis')] = 'high anion gap metabolic acidosis';
  // 6. osmolal gap
  let og: number | null = null;
  if (x.osm !== undefined && x.glucose !== undefined && x.bun !== undefined) {
    const calc = calcOsm(x.na, x.glucose, x.bun, x.ethanol ?? 0);
    og = x.osm - calc;
    const hi = og > OSM_GAP_REF;
    steps.push({ key: 'og', title: '6. Osmolal gap', verdict: `Calculated ${calc.toFixed(0)} mOsm/kg (2Na + glucose/18 + BUN/2.8${x.ethanol ? ' + ethanol/3.7' : ''}); measured ${x.osm} → gap ${og.toFixed(0)}${hi ? ': HIGH' : ''}.`, detail: hi ? (highAG ? 'High osmolal gap with high anion gap: suspect methanol or ethylene glycol; send levels and consider fomepizole and dialysis. Ketoacidosis and lactic acidosis raise it modestly.' : 'High osmolal gap without high anion gap: early toxic alcohol (not yet metabolized), isopropanol, or mannitol.') : 'Gap ≤10: no large unmeasured osmole (late presentations can have a normal gap once the alcohol is metabolized).', tone: hi ? 'stop' : 'ok', src: ['ea-purssell-2001', 'ea-lynd-2008', 'ea-kraut-2008'] });
  } else {
    steps.push({ key: 'og', title: '6. Osmolal gap', verdict: 'Enter measured osmolality, glucose and BUN to compute it.', detail: 'Order it when a high-gap acidosis has no clear cause.', tone: 'info', src: ['ea-kraut-2008'] });
  }
  // 7. summary
  const uniq = [...new Set(disorders)];
  const causes: string[] = [];
  if (og !== null && og > OSM_GAP_REF && highAG) causes.push('toxic alcohol (methanol or ethylene glycol) first');
  if (x.lactate !== undefined && x.lactate >= 2 && highAG) causes.push(`lactate ${x.lactate} mmol/L explains about ${Math.min(100, Math.round((x.lactate / Math.max(0.5, agCorr - AG_REF)) * 100))}% of the gap rise`);
  if (uniq.includes('high anion gap metabolic acidosis')) causes.push(...CAUSES.hagma);
  if (uniq.includes('normal anion gap metabolic acidosis')) causes.push(...CAUSES.nagma);
  if (uniq.includes('metabolic alkalosis')) causes.push(...CAUSES.metalk);
  if (uniq.includes('respiratory acidosis')) causes.push(...CAUSES.respacid);
  if (uniq.includes('respiratory alkalosis')) causes.push(...CAUSES.respalk);
  const cs = [...new Set(causes)];
  const summary = uniq.length === 0 ? 'No acid-base disorder detected.' : uniq.length === 1 ? `Single disorder: ${uniq[0]}.` : `Mixed disorder: ${uniq.join(' + ')}.`;
  steps.push({ key: 'sum', title: '7. Summary', verdict: summary, detail: cs.length ? `Consider: ${cs.slice(0, 8).join('; ')}.` : 'Interpret with the clinical picture.', tone: uniq.length > 1 ? 'warn' : uniq.length ? 'info' : 'ok', src: BER });
  return { steps, emia, primary, disorders: uniq, summary, causes: cs, ag, agCorr, dr, og, hh, expected };
}

export interface AbPreset { id: string; label: string; x: AbInput }
export const AB_PRESETS: AbPreset[] = [
  { id: 'dka', label: 'DKA', x: { ph: 7.17, pco2: 17, hco3: 6, na: 132, cl: 96, k: 5.6, albumin: 4.2, glucose: 520, bun: 28, chronicity: 'auto' } },
  { id: 'vomit', label: 'Vomiting', x: { ph: 7.5, pco2: 48, hco3: 36, na: 138, cl: 90, k: 3.0, albumin: 4.5, chronicity: 'auto' } },
  { id: 'copd', label: 'Chronic COPD', x: { ph: 7.34, pco2: 60, hco3: 31, na: 140, cl: 98, k: 4.2, albumin: 4.0, chronicity: 'auto' } },
  { id: 'asa', label: 'Salicylate', x: { ph: 7.48, pco2: 22, hco3: 16, na: 140, cl: 104, k: 3.8, albumin: 4.0, chronicity: 'acute' } },
  { id: 'diarrhea', label: 'Diarrhea', x: { ph: 7.31, pco2: 29, hco3: 14, na: 138, cl: 114, k: 3.1, albumin: 4.0, chronicity: 'auto' } },
  { id: 'dkavomit', label: 'DKA + vomiting', x: { ph: 7.36, pco2: 37, hco3: 20, na: 135, cl: 80, k: 4.0, albumin: 4.4, glucose: 450, bun: 30, chronicity: 'auto' } },
  { id: 'toxic', label: 'Toxic alcohol', x: { ph: 7.26, pco2: 23, hco3: 10, na: 140, cl: 100, k: 4.5, albumin: 4.0, glucose: 100, bun: 14, osm: 330, ethanol: 0, chronicity: 'auto' } },
  { id: 'lactic', label: 'Lactic + low albumin', x: { ph: 7.33, pco2: 35, hco3: 18, na: 138, cl: 108, k: 4.0, albumin: 1.8, lactate: 5.5, chronicity: 'auto' } },
];

/** Polygon bands (PaCO2 x, HCO3 y) for the six simple disorders, computed from the compensation rules above. */
export function compensationBands() {
  const range = (a: number, b: number, n = 12) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const byC = (cs: number[], lo: (c: number) => number, hi: (c: number) => number): [number, number][] => [...cs.map((c) => [c, lo(c)] as [number, number]), ...cs.slice().reverse().map((c) => [c, hi(c)] as [number, number])];
  const byH = (hs: number[], lo: (h: number) => number, hi: (h: number) => number): [number, number][] => [...hs.map((h) => [lo(h), h] as [number, number]), ...hs.slice().reverse().map((h) => [hi(h), h] as [number, number])];
  return [
    { id: 'ma', label: 'Metabolic acidosis', short: 'Met acid', hue: 0, pts: byH(range(4, 24), (h) => wintersPco2(h) - 2, (h) => wintersPco2(h) + 2) },
    { id: 'malk', label: 'Metabolic alkalosis', short: 'Met alk', hue: 215, pts: byH(range(24, 46), (h) => 40 + 0.6 * (h - 24) - 2, (h) => Math.min(55, 40 + 0.75 * (h - 24) + 2)) },
    { id: 'rac', label: 'Acute respiratory acidosis', short: 'Acute resp acid', hue: 30, pts: byC(range(40, 90), (c) => 24 + (c - 40) / 10 - 1, (c) => 24 + (2 * (c - 40)) / 10 + 1) },
    { id: 'rch', label: 'Chronic respiratory acidosis', short: 'Chronic resp acid', hue: 285, pts: byC(range(40, 90), (c) => 24 + (3 * (c - 40)) / 10 - 1, (c) => 24 + (4 * (c - 40)) / 10 + 1) },
    { id: 'ralk', label: 'Acute respiratory alkalosis', short: 'Acute resp alk', hue: 140, pts: byC(range(12, 40), (c) => 24 - (2 * (40 - c)) / 10 - 1, (c) => 24 - (40 - c) / 10 + 1) },
    { id: 'rchalk', label: 'Chronic respiratory alkalosis', short: 'Chronic resp alk', hue: 175, pts: byC(range(12, 40), (c) => 24 - (5 * (40 - c)) / 10 - 1, (c) => 24 - (4 * (40 - c)) / 10 + 1) },
  ];
}

/* ════════════════════════════ Hand-worked checks ════════════════════════════ */
const ab1 = interpretAcidBase(AB_PRESETS[0].x);
const ab7 = interpretAcidBase(AB_PRESETS[6].x);
const dka0 = dkaLabs(initDka('dka'));
export const TESTS: SelfTest[] = [
  ["Winter's PaCO2 for HCO3 10 (1.5×10 + 8)", wintersPco2(10), 23, 0.001],
  ['Anion gap 140 − 100 − 10', anionGap(140, 100, 10), 30, 0.001],
  ['Albumin-corrected AG: 12 + 2.5×(4 − 2)', albuminCorrectedAG(12, 2), 17, 0.001],
  ['Delta ratio: (24 − 12)/(24 − 12)', deltaRatio(24, 12), 1, 0.001],
  ['Calculated osm 2×140 + 90/18 + 28/2.8', calcOsm(140, 90, 28), 295, 0.001],
  ['Ethanol 370 mg/dL adds 100 mOsm/kg (÷3.7)', calcOsm(140, 90, 28, 370) - calcOsm(140, 90, 28), 100, 0.001],
  ['Effective osm, HHS preset: 2×143 + 980/18', effectiveOsm(143, 980), 340.4, 0.1],
  ['Corrected Na 131 at glucose 520: 131 + 1.6×4.2', correctedNa(131, 520), 137.72, 0.01],
  ['Henderson-Hasselbalch pH at HCO3 24, PaCO2 40', hhPH(24, 40), 7.4, 0.005],
  ['Chronic resp acidosis, PaCO2 60: HCO3 lower bound 24 + 3×2 − 1', expectedComp('respiratory acidosis', 60, 31)!.chronic!.lo, 29, 0.001],
  ['Metabolic alkalosis HCO3 34: PaCO2 upper bound 40 + 0.75×10 + 2', expectedComp('metabolic alkalosis', 47, 34)!.acute.hi, 49.5, 0.001],
  ['Toxic alcohol preset osmolal gap 330 − (280 + 100/18 + 14/2.8)', ab7.og ?? NaN, 39.44, 0.01],
  ['DKA preset delta ratio (29.5 − 12)/(24 − 6)', ab1.dr ?? NaN, 0.972, 0.002],
  ['SSC adult 30 mL/kg for 70 kg (mL)', 30 * SHOCK_PRESETS.pna.weight, 2100, 0.001],
  ['DKA preset HCO3 by electroneutrality 131 − 98 − 12 − 2.2×6', dka0.hco3, 7.8, 0.01],
  ['DKA preset venous pH reproduces 7.08', dka0.ph, 7.08, 0.005],
];
