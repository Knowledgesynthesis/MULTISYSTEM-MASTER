/** Pure clinical math for this domain. Every exported formula gets a hand-worked check in TESTS. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ───────────── 2019 EULAR/ACR SLE classification (Aringer 2019, Table 2 simplified weights) */
export type SleDomain =
  | 'Constitutional' | 'Hematologic' | 'Neuropsychiatric' | 'Mucocutaneous' | 'Serosal' | 'Musculoskeletal' | 'Renal'
  | 'Antiphospholipid antibodies' | 'Complement proteins' | 'SLE-specific antibodies';
export interface SleItem { id: string; domain: SleDomain; label: string; weight: number; clinical: boolean; def: string }

export const SLE_ITEMS: SleItem[] = [
  { id: 'fever', domain: 'Constitutional', label: 'Fever', weight: 2, clinical: true, def: 'Temperature >38.3 °C' },
  { id: 'leuko', domain: 'Hematologic', label: 'Leukopenia', weight: 3, clinical: true, def: 'WBC <4,000/mm³' },
  { id: 'plt', domain: 'Hematologic', label: 'Thrombocytopenia', weight: 4, clinical: true, def: 'Platelets <100,000/mm³' },
  { id: 'hemolysis', domain: 'Hematologic', label: 'Autoimmune hemolysis', weight: 4, clinical: true, def: 'Hemolysis markers AND positive direct antiglobulin (Coombs) test' },
  { id: 'delirium', domain: 'Neuropsychiatric', label: 'Delirium', weight: 2, clinical: true, def: 'Altered arousal over hours to <2 days, fluctuating' },
  { id: 'psychosis', domain: 'Neuropsychiatric', label: 'Psychosis', weight: 3, clinical: true, def: 'Delusions and/or hallucinations without insight, no delirium' },
  { id: 'seizure', domain: 'Neuropsychiatric', label: 'Seizure', weight: 5, clinical: true, def: 'Primary generalized or partial/focal seizure' },
  { id: 'alopecia', domain: 'Mucocutaneous', label: 'Non-scarring alopecia', weight: 2, clinical: true, def: 'Observed by a clinician (exam or photo)' },
  { id: 'ulcers', domain: 'Mucocutaneous', label: 'Oral ulcers', weight: 2, clinical: true, def: 'Observed by a clinician' },
  { id: 'scle', domain: 'Mucocutaneous', label: 'Subacute cutaneous or discoid lupus', weight: 4, clinical: true, def: 'Annular/papulosquamous SCLE or scarring discoid lesions' },
  { id: 'acle', domain: 'Mucocutaneous', label: 'Acute cutaneous lupus', weight: 6, clinical: true, def: 'Malar rash or generalized maculopapular rash' },
  { id: 'effusion', domain: 'Serosal', label: 'Pleural or pericardial effusion', weight: 5, clinical: true, def: 'Imaging evidence of effusion' },
  { id: 'pericarditis', domain: 'Serosal', label: 'Acute pericarditis', weight: 6, clinical: true, def: '≥2 of: pericardial pain, rub, new widespread ST elevation/PR depression, new or worse effusion' },
  { id: 'joint', domain: 'Musculoskeletal', label: 'Joint involvement', weight: 6, clinical: true, def: 'Synovitis ≥2 joints OR tenderness ≥2 joints + ≥30 min morning stiffness' },
  { id: 'prot', domain: 'Renal', label: 'Proteinuria >0.5 g/24 h', weight: 4, clinical: true, def: '24-h urine or equivalent spot UPCR' },
  { id: 'ln25', domain: 'Renal', label: 'Class II or V lupus nephritis (biopsy)', weight: 8, clinical: true, def: 'ISN/RPS 2003 mesangial (II) or membranous (V)' },
  { id: 'ln34', domain: 'Renal', label: 'Class III or IV lupus nephritis (biopsy)', weight: 10, clinical: true, def: 'ISN/RPS 2003 focal (III) or diffuse (IV) proliferative' },
  { id: 'apl', domain: 'Antiphospholipid antibodies', label: 'aCL, anti-β2GPI or lupus anticoagulant', weight: 2, clinical: false, def: 'aCL >40 units or >99th percentile, anti-β2GPI positive, or LA positive' },
  { id: 'c3orc4', domain: 'Complement proteins', label: 'Low C3 OR low C4', weight: 3, clinical: false, def: 'Below lower limit of normal' },
  { id: 'c3andc4', domain: 'Complement proteins', label: 'Low C3 AND low C4', weight: 4, clinical: false, def: 'Both below lower limit of normal' },
  { id: 'dsdna', domain: 'SLE-specific antibodies', label: 'Anti-dsDNA', weight: 6, clinical: false, def: 'Assay with ≥90% specificity for SLE' },
  { id: 'sm', domain: 'SLE-specific antibodies', label: 'Anti-Smith (Sm)', weight: 6, clinical: false, def: 'Anti-Sm positive' },
];
export const SLE_DOMAINS: SleDomain[] = [
  'Constitutional', 'Hematologic', 'Neuropsychiatric', 'Mucocutaneous', 'Serosal', 'Musculoskeletal', 'Renal',
  'Antiphospholipid antibodies', 'Complement proteins', 'SLE-specific antibodies',
];

export interface SleResult {
  entry: boolean; total: number; hasClinical: boolean; classified: boolean;
  /** item id counted per domain (highest weight), or null */
  counted: Record<string, string | null>;
}
/** Only the highest-weighted ticked item per domain counts; ≥10 points with ≥1 clinical item and ANA ≥1:80 entry. */
export function sleScore(ana: boolean, ticked: string[]): SleResult {
  const counted: Record<string, string | null> = {};
  let total = 0;
  let hasClinical = false;
  for (const d of SLE_DOMAINS) {
    const inDomain = SLE_ITEMS.filter((i) => i.domain === d && ticked.includes(i.id));
    if (!inDomain.length) { counted[d] = null; continue; }
    const best = inDomain.reduce((a, b) => (b.weight > a.weight ? b : a));
    counted[d] = best.id;
    total += best.weight;
    if (best.clinical) hasClinical = true;
  }
  return { entry: ana, total, hasClinical, classified: ana && hasClinical && total >= 10, counted };
}

/* ───────────── 2010 ACR/EULAR RA classification (Aletaha 2010) */
export type RaJoints = 'one-large' | 'large-2-10' | 'small-1-3' | 'small-4-10' | 'over-10';
export type RaSero = 'neg' | 'low' | 'high';
export const RA_JOINT_PTS: Record<RaJoints, number> = { 'one-large': 0, 'large-2-10': 1, 'small-1-3': 2, 'small-4-10': 3, 'over-10': 5 };
export const RA_SERO_PTS: Record<RaSero, number> = { neg: 0, low: 2, high: 3 };
export function raScore(j: RaJoints, s: RaSero, aprAbnormal: boolean, sixWeeks: boolean) {
  return RA_JOINT_PTS[j] + RA_SERO_PTS[s] + (aprAbnormal ? 1 : 0) + (sixWeeks ? 1 : 0);
}
/** Map involved joint counts to the RA joint category. Large = shoulders, elbows, hips, knees, ankles; small = MCP, PIP, MTP2-5, thumb IP, wrists. */
export function raJointCategory(large: number, small: number): RaJoints {
  if (large + small > 10 && small >= 1) return 'over-10';
  if (small >= 4) return 'small-4-10';
  if (small >= 1) return 'small-1-3';
  if (large >= 2) return 'large-2-10';
  return 'one-large';
}
/** Serology class from a titer expressed as a multiple of the upper limit of normal: ≤1 negative, >1 to ≤3 low, >3 high. */
export function seroClass(xUln: number): RaSero {
  if (xUln <= 1) return 'neg';
  return xUln <= 3 ? 'low' : 'high';
}

/* ───────────── 2022 ACR/EULAR ANCA-associated vasculitis classification */
export interface AavItem { id: string; label: string; group: 'Clinical' | 'Laboratory, imaging, biopsy'; gpa: number; mpa: number; egpa: number }
export const AAV_ITEMS: AavItem[] = [
  { id: 'nasal', group: 'Clinical', label: 'Bloody nasal discharge, crusting, sino-nasal congestion or obstruction', gpa: 3, mpa: -3, egpa: 0 },
  { id: 'polyps', group: 'Clinical', label: 'Nasal polyps', gpa: 0, mpa: 0, egpa: 3 },
  { id: 'cartilage', group: 'Clinical', label: 'Cartilaginous involvement (ear/nose cartilage, saddle nose, subglottic stenosis)', gpa: 2, mpa: 0, egpa: 0 },
  { id: 'hearing', group: 'Clinical', label: 'Conductive or sensorineural hearing loss', gpa: 1, mpa: 0, egpa: 0 },
  { id: 'asthma', group: 'Clinical', label: 'Obstructive airway disease (asthma)', gpa: 0, mpa: 0, egpa: 3 },
  { id: 'mononeuritis', group: 'Clinical', label: 'Mononeuritis multiplex / motor neuropathy (not radiculopathy)', gpa: 0, mpa: 0, egpa: 1 },
  { id: 'pr3', group: 'Laboratory, imaging, biopsy', label: 'cANCA or anti-PR3 positive', gpa: 5, mpa: -1, egpa: -3 },
  { id: 'mpo', group: 'Laboratory, imaging, biopsy', label: 'pANCA or anti-MPO positive', gpa: -1, mpa: 6, egpa: 0 },
  { id: 'eos', group: 'Laboratory, imaging, biopsy', label: 'Eosinophil count ≥1 × 10⁹/L', gpa: -4, mpa: -4, egpa: 5 },
  { id: 'nodules', group: 'Laboratory, imaging, biopsy', label: 'Pulmonary nodules, mass or cavitation on chest imaging', gpa: 2, mpa: 0, egpa: 0 },
  { id: 'ild', group: 'Laboratory, imaging, biopsy', label: 'Lung fibrosis or interstitial lung disease on imaging', gpa: 0, mpa: 3, egpa: 0 },
  { id: 'sinus', group: 'Laboratory, imaging, biopsy', label: 'Nasal/paranasal sinus inflammation or mastoiditis on imaging', gpa: 1, mpa: 0, egpa: 0 },
  { id: 'granuloma', group: 'Laboratory, imaging, biopsy', label: 'Granuloma or giant cells on biopsy', gpa: 2, mpa: 0, egpa: 0 },
  { id: 'eosbiopsy', group: 'Laboratory, imaging, biopsy', label: 'Extravascular eosinophil-predominant inflammation on biopsy', gpa: 0, mpa: 0, egpa: 2 },
  { id: 'gn', group: 'Laboratory, imaging, biopsy', label: 'Pauci-immune glomerulonephritis on biopsy', gpa: 1, mpa: 3, egpa: 0 },
  { id: 'hematuria', group: 'Laboratory, imaging, biopsy', label: 'Hematuria', gpa: 0, mpa: 0, egpa: -1 },
];
export const AAV_THRESH = { gpa: 5, mpa: 5, egpa: 6 } as const;
export function aavScores(ticked: string[]) {
  const sum = (k: 'gpa' | 'mpa' | 'egpa') => AAV_ITEMS.filter((i) => ticked.includes(i.id)).reduce((s, i) => s + i[k], 0);
  return { gpa: sum('gpa'), mpa: sum('mpa'), egpa: sum('egpa') };
}

/* ───────────── 2022 ACR/EULAR GCA classification */
export interface GcaItem { id: string; label: string; pts: number; group: 'Clinical' | 'Laboratory, imaging, biopsy' }
export const GCA_ITEMS: GcaItem[] = [
  { id: 'stiff', group: 'Clinical', label: 'Morning stiffness in shoulders or neck', pts: 2 },
  { id: 'vision', group: 'Clinical', label: 'Sudden visual loss', pts: 3 },
  { id: 'jaw', group: 'Clinical', label: 'Jaw or tongue claudication', pts: 2 },
  { id: 'headache', group: 'Clinical', label: 'New temporal headache', pts: 2 },
  { id: 'scalp', group: 'Clinical', label: 'Scalp tenderness', pts: 2 },
  { id: 'ta', group: 'Clinical', label: 'Abnormal temporal artery on exam (absent pulse, tender, cord-like)', pts: 2 },
  { id: 'esr', group: 'Laboratory, imaging, biopsy', label: 'Max ESR ≥50 mm/h or max CRP ≥10 mg/L', pts: 3 },
  { id: 'tab', group: 'Laboratory, imaging, biopsy', label: 'Positive temporal artery biopsy or halo sign on ultrasound', pts: 5 },
  { id: 'axillary', group: 'Laboratory, imaging, biopsy', label: 'Bilateral axillary involvement on imaging', pts: 2 },
  { id: 'pet', group: 'Laboratory, imaging, biopsy', label: 'FDG-PET activity throughout the aorta', pts: 2 },
];
export function gcaScore(age: number, ticked: string[]) {
  const total = GCA_ITEMS.filter((i) => ticked.includes(i.id)).reduce((s, i) => s + i.pts, 0);
  const entry = age >= 50;
  return { entry, total, classified: entry && total >= 6 };
}

/* ───────────── Kawasaki disease (AHA 2017) */
export type ZCat = 'none' | 'dilation' | 'small' | 'medium' | 'giant';
/** AHA 2017 coronary Z-score classification; absolute ≥8 mm makes it giant regardless of Z. */
export function zCategory(z: number, mm = 0): ZCat {
  if (z >= 10 || mm >= 8) return 'giant';
  if (z >= 5) return 'medium';
  if (z >= 2.5) return 'small';
  if (z >= 2) return 'dilation';
  return 'none';
}
export interface KdInput { feverDays: number; features: number; ageMonths: number; crp: number; esr: number; supplemental: number; echoPositive: boolean }
export type KdOutcome = 'complete' | 'incomplete-treat' | 'serial' | 'not-kd-yet' | 'below-eval';
/**
 * AHA 2017 pathway. Complete: fever ≥5 d + ≥4 features (≥4 d allowed with ≥4 features).
 * Evaluate for incomplete: fever ≥5 d + 2-3 features, or infant ≤6 mo with fever ≥7 d.
 * CRP ≥3.0 mg/dL and/or ESR ≥40 mm/h → ≥3 supplemental labs or positive echo → treat.
 */
export function kdPathway(k: KdInput): KdOutcome {
  if (k.features >= 4 && k.feverDays >= 4) return 'complete';
  const evalIncomplete = (k.feverDays >= 5 && k.features >= 2) || (k.ageMonths <= 6 && k.feverDays >= 7);
  if (!evalIncomplete) return 'below-eval';
  const inflamed = k.crp >= 3 || k.esr >= 40;
  if (!inflamed) return k.echoPositive ? 'incomplete-treat' : 'serial';
  if (k.supplemental >= 3 || k.echoPositive) return 'incomplete-treat';
  return 'not-kd-yet';
}
/** Weight-based doses. IVIG 2 g/kg; aspirin high 80-100, moderate 30-50, low 3-5 mg/kg/day. */
export function kdDoses(kg: number) {
  return { ivigG: 2 * kg, aspHigh: [80 * kg, 100 * kg], aspMod: [30 * kg, 50 * kg], aspLow: [3 * kg, 5 * kg] };
}

/* ───────────── MIS-C (CDC/CSTE 2023) */
export interface MiscInput { age: number; fever: boolean; hospitalized: boolean; crp: number; organs: number; lab: boolean; contact: boolean; altDx: boolean }
export type MiscOutcome = 'confirmed' | 'probable' | 'clinical-only' | 'no';
export function miscClassify(m: MiscInput): MiscOutcome {
  const clinical = m.age < 21 && m.fever && m.hospitalized && m.crp >= 3 && m.organs >= 2 && !m.altDx;
  if (!clinical) return 'no';
  if (m.lab) return 'confirmed';
  if (m.contact) return 'probable';
  return 'clinical-only';
}

/* ───────────── Hand-worked checks */
const zIdx: Record<ZCat, number> = { none: 0, dilation: 1, small: 2, medium: 3, giant: 4 };
const kdIdx: Record<KdOutcome, number> = { complete: 0, 'incomplete-treat': 1, serial: 2, 'not-kd-yet': 3, 'below-eval': 4 };

export const TESTS: SelfTest[] = [
  // ACLE 6 (oral ulcers 2 in same domain not added) + anti-dsDNA 6 + low C3 and C4 4 = 16
  ['SLE: highest-in-domain sum', sleScore(true, ['acle', 'ulcers', 'dsdna', 'c3andc4', 'c3orc4']).total, 16, 0],
  // Class III/IV nephritis alone = 10 with ANA → classified
  ['SLE: class III/IV LN alone classifies', sleScore(true, ['ln34']).classified ? 1 : 0, 1, 0],
  // Immunologic only: dsDNA/Sm 6 + low C3 and C4 4 + aPL 2 = 12, but no clinical item → not classified
  ['SLE: ≥10 without clinical item fails', sleScore(true, ['dsdna', 'sm', 'c3andc4', 'apl']).classified ? 1 : 0, 0, 0],
  ['SLE: immunologic-only total', sleScore(true, ['dsdna', 'sm', 'c3andc4', 'apl']).total, 12, 0],
  // RA: 4-10 small joints 3 + high-positive ACPA 3 + abnormal CRP 1 + ≥6 weeks 1 = 8
  ['RA 2010: 3+3+1+1', raScore('small-4-10', 'high', true, true), 8, 0],
  ['RA: 2 large + 3 small → 1-3 small (2 pts)', RA_JOINT_PTS[raJointCategory(2, 3)], 2, 0],
  ['RA: RF 2.5×ULN is low-positive (2 pts)', RA_SERO_PTS[seroClass(2.5)], 2, 0],
  // GPA: nasal 3 + PR3 5 + nodules 2 = 10; MPA: nasal −3 + PR3 −1 = −4
  ['AAV: GPA score', aavScores(['nasal', 'pr3', 'nodules']).gpa, 10, 0],
  ['AAV: MPA score of same patient', aavScores(['nasal', 'pr3', 'nodules']).mpa, -4, 0],
  // EGPA: asthma 3 + polyps 3 + eos 5 + mononeuritis 1 = 12
  ['AAV: EGPA score', aavScores(['asthma', 'polyps', 'eos', 'mononeuritis']).egpa, 12, 0],
  // GCA: age 72, headache 2 + jaw 2 + ESR 3 = 7
  ['GCA 2022: headache+jaw+ESR', gcaScore(72, ['headache', 'jaw', 'esr']).total, 7, 0],
  ['GCA: age 45 blocked by entry gate', gcaScore(45, ['tab', 'esr', 'vision']).classified ? 1 : 0, 0, 0],
  ['KD Z 6.2 → medium aneurysm', zIdx[zCategory(6.2, 4)], 3, 0],
  ['KD Z 4 but 8.5 mm → giant', zIdx[zCategory(4, 8.5)], 4, 0],
  // 6 days fever, 3 features, CRP 8 mg/dL, 3 supplemental → incomplete KD, treat
  ['KD incomplete pathway → treat', kdIdx[kdPathway({ feverDays: 6, features: 3, ageMonths: 30, crp: 8, esr: 70, supplemental: 3, echoPositive: false })], 1, 0],
  ['KD IVIG 2 g/kg for 18 kg', kdDoses(18).ivigG, 36, 0],
  ['MIS-C: clinical + contact only → probable', miscClassify({ age: 9, fever: true, hospitalized: true, crp: 15, organs: 3, lab: false, contact: true, altDx: false }) === 'probable' ? 1 : 0, 1, 0],
];
