/** Pure clinical math for the skin domain (SJS/TEN extent, SCORTEN, RegiSCAR, rash ranking).
 *  Every exported formula gets a hand-worked check in TESTS. */
export type SelfTest = [name: string, got: number, want: number, tol: number];

/* ───────────── Lund-Browder body surface area
   Age-dependent parts: half of head (A), half of one thigh (B), half of one lower leg (C).
   Values from the Lund-Browder burn charts (birth-1 y, 1-4, 5-9, 10-14, 15 y); every column sums to 100%. */
export type AgeBand = '0-1' | '1-4' | '5-9' | '10-14' | '15+';
export const AGE_BANDS: { v: AgeBand; l: string }[] = [
  { v: '0-1', l: '<1 y' },
  { v: '1-4', l: '1-4 y' },
  { v: '5-9', l: '5-9 y' },
  { v: '10-14', l: '10-14 y' },
  { v: '15+', l: '≥15 y' },
];
const HALF_HEAD: Record<AgeBand, number> = { '0-1': 9.5, '1-4': 8.5, '5-9': 6.5, '10-14': 5.5, '15+': 4.5 };
const HALF_THIGH: Record<AgeBand, number> = { '0-1': 2.75, '1-4': 3.25, '5-9': 4, '10-14': 4.25, '15+': 4.5 };
const HALF_LEG: Record<AgeBand, number> = { '0-1': 2.5, '1-4': 2.5, '5-9': 2.75, '10-14': 3, '15+': 3.25 };

export type Side = 'front' | 'back';
export interface Region { id: string; label: string; side: Side; pct: (a: AgeBand) => number }
const fixed = (n: number) => () => n;
const both = (id: string, label: string, f: (a: AgeBand) => number): Region[] => [
  { id: `${id}-f`, label: `${label} (front)`, side: 'front', pct: f },
  { id: `${id}-b`, label: `${label} (back)`, side: 'back', pct: f },
];
/** Each Lund-Browder region split into its front and back halves (one-sided values). */
export const REGIONS: Region[] = [
  ...both('head', 'Head', (a) => HALF_HEAD[a]),
  ...both('neck', 'Neck', fixed(1)),
  { id: 'trunk-f', label: 'Anterior trunk', side: 'front', pct: fixed(13) },
  { id: 'trunk-b', label: 'Posterior trunk', side: 'back', pct: fixed(13) },
  { id: 'genit-f', label: 'Genitalia', side: 'front', pct: fixed(1) },
  { id: 'butt-r-b', label: 'Right buttock', side: 'back', pct: fixed(2.5) },
  { id: 'butt-l-b', label: 'Left buttock', side: 'back', pct: fixed(2.5) },
  ...['r', 'l'].flatMap((s) => {
    const S = s === 'r' ? 'Right' : 'Left';
    return [
      ...both(`uarm-${s}`, `${S} upper arm`, fixed(2)),
      ...both(`farm-${s}`, `${S} forearm`, fixed(1.5)),
      ...both(`hand-${s}`, `${S} hand`, fixed(1.25)),
      ...both(`thigh-${s}`, `${S} thigh`, (a) => HALF_THIGH[a]),
      ...both(`leg-${s}`, `${S} lower leg`, (a) => HALF_LEG[a]),
      ...both(`foot-${s}`, `${S} foot`, fixed(1.75)),
    ];
  }),
];
export const REGION: Record<string, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

/** Sum of %BSA for the given region ids at an age band. */
export function bsaOf(ids: string[], age: AgeBand): number {
  return ids.reduce((s, id) => s + (REGION[id]?.pct(age) ?? 0), 0);
}
export const totalBsa = (age: AgeBand) => bsaOf(REGIONS.map((r) => r.id), age);

/** Bastuji-Garin 1993: detached (plus detachable) epidermis <10% SJS, 10-30% overlap, >30% TEN. Code 0/1/2. */
export function detachmentClass(pct: number): 0 | 1 | 2 {
  if (pct < 10) return 0;
  if (pct <= 30) return 1;
  return 2;
}
export const DETACH_LABEL = ['SJS (<10%)', 'SJS/TEN overlap (10-30%)', 'TEN (>30%)'] as const;

/* ───────────── SCORTEN (Bastuji-Garin 2000): 7 one-point items, logit = -4.448 + 1.237 × score */
export const UREA_MGDL_PER_MMOL = 2.8; // BUN mg/dL = urea mmol/L × 2.8 (10 mmol/L ≈ 28 mg/dL)
export const GLUCOSE_MGDL_PER_MMOL = 18; // 14 mmol/L ≈ 252 mg/dL
export interface ScortenInput { age: number; malignancy: boolean; hr: number; bsa: number; ureaMmol: number; glucoseMmol: number; bicarb: number }
export function scortenItems(p: ScortenInput): { key: string; label: string; hit: boolean }[] {
  return [
    { key: 'age', label: 'Age >40 y', hit: p.age > 40 },
    { key: 'ca', label: 'Malignancy', hit: p.malignancy },
    { key: 'hr', label: 'Heart rate >120/min', hit: p.hr > 120 },
    { key: 'bsa', label: 'Detachment >10% BSA at admission', hit: p.bsa > 10 },
    { key: 'urea', label: 'Serum urea >10 mmol/L (BUN >28 mg/dL)', hit: p.ureaMmol > 10 },
    { key: 'glu', label: 'Glucose >14 mmol/L (>252 mg/dL)', hit: p.glucoseMmol > 14 },
    { key: 'hco3', label: 'Bicarbonate <20 mmol/L', hit: p.bicarb < 20 },
  ];
}
export const scorten = (p: ScortenInput) => scortenItems(p).filter((i) => i.hit).length;
/** Predicted hospital mortality (0-1) from the published logistic equation. */
export function scortenMortality(score: number): number {
  const logit = -4.448 + 1.237 * score;
  return 1 / (1 + Math.exp(-logit));
}

/* ───────────── RegiSCAR DRESS score (Kardaun 2007/2013): total −4 to 9 */
export interface RegiItem { key: string; label: string; hint?: string; options: { l: string; pts: number }[] }
export const REGISCAR_ITEMS: RegiItem[] = [
  { key: 'fever', label: 'Fever ≥38.5 °C', options: [{ l: 'No / unknown', pts: -1 }, { l: 'Yes', pts: 0 }] },
  { key: 'nodes', label: 'Enlarged lymph nodes', hint: '>1 cm, at least 2 sites', options: [{ l: 'No / unknown', pts: 0 }, { l: 'Yes', pts: 1 }] },
  { key: 'eos', label: 'Eosinophilia', hint: '% counts only if WBC <4 × 10⁹/L', options: [{ l: 'None', pts: 0 }, { l: '0.7-1.49 × 10⁹/L or 10-19.9%', pts: 1 }, { l: '≥1.5 × 10⁹/L or ≥20%', pts: 2 }] },
  { key: 'atyp', label: 'Atypical lymphocytes', options: [{ l: 'No / unknown', pts: 0 }, { l: 'Yes', pts: 1 }] },
  { key: 'extent', label: 'Rash extent >50% BSA', options: [{ l: 'No / unknown', pts: 0 }, { l: 'Yes', pts: 1 }] },
  { key: 'suggest', label: 'Rash suggesting DRESS', hint: '≥2 of: facial edema, infiltration, purpura, scaling', options: [{ l: 'No', pts: -1 }, { l: 'Unknown', pts: 0 }, { l: 'Yes', pts: 1 }] },
  { key: 'biopsy', label: 'Biopsy suggesting DRESS', options: [{ l: 'No', pts: -1 }, { l: 'Yes / unknown', pts: 0 }] },
  { key: 'organ', label: 'Internal organ involvement', hint: 'liver, kidney, lung, heart, pancreas…; other causes excluded', options: [{ l: 'None', pts: 0 }, { l: '1 organ', pts: 1 }, { l: '≥2 organs', pts: 2 }] },
  { key: 'resolve', label: 'Resolution ≥15 days', options: [{ l: 'No / unknown', pts: -1 }, { l: 'Yes', pts: 0 }] },
  { key: 'other', label: 'Other causes excluded', hint: '≥3 of ANA, blood culture, HAV/HBV/HCV, Mycoplasma/Chlamydia done, all negative', options: [{ l: 'No / unknown', pts: 0 }, { l: 'Yes', pts: 1 }] },
];
/** choice[i] is the option index for REGISCAR_ITEMS[i]. */
export const regiscar = (choice: number[]) => REGISCAR_ITEMS.reduce((s, it, i) => s + (it.options[choice[i]]?.pts ?? 0), 0);
export const REGISCAR_MIN = REGISCAR_ITEMS.reduce((s, it) => s + Math.min(...it.options.map((o) => o.pts)), 0);
export const REGISCAR_MAX = REGISCAR_ITEMS.reduce((s, it) => s + Math.max(...it.options.map((o) => o.pts)), 0);
/** 0 no case (<2), 1 possible (2-3), 2 probable (4-5), 3 definite (>5). */
export function regiscarBand(score: number): 0 | 1 | 2 | 3 {
  if (score < 2) return 0;
  if (score <= 3) return 1;
  if (score <= 5) return 2;
  return 3;
}
export const REGISCAR_LABEL = ['No case (<2)', 'Possible (2-3)', 'Probable (4-5)', 'Definite (>5)'] as const;

/* ───────────── Rash as a clue: weighted feature matching */
export type FeatureGroup = 'Morphology' | 'Where' | 'Body' | 'Context';
export interface Feature { id: string; label: string; group: FeatureGroup }
export const FEATURES: Feature[] = [
  { id: 'petechiae', label: 'Petechiae / non-blanching purpura', group: 'Morphology' },
  { id: 'palpable', label: 'Palpable purpura', group: 'Morphology' },
  { id: 'retiform', label: 'Net-like (retiform) purpura, necrosis', group: 'Morphology' },
  { id: 'erythroderma', label: 'Diffuse macular erythroderma', group: 'Morphology' },
  { id: 'targets', label: 'Target or atypical target lesions', group: 'Morphology' },
  { id: 'morbilliform', label: 'Morbilliform (measles-like) rash', group: 'Morphology' },
  { id: 'detach', label: 'Blisters, skin peels off (Nikolsky +)', group: 'Morphology' },
  { id: 'nodules', label: 'Tender red nodules', group: 'Morphology' },
  { id: 'heliotrope', label: 'Heliotrope eyelids / Gottron papules', group: 'Morphology' },
  { id: 'malar', label: 'Malar (butterfly) rash, photosensitive', group: 'Morphology' },
  { id: 'desquam', label: 'Peeling of palms, soles, fingertips', group: 'Morphology' },
  { id: 'crust', label: 'Crusting around mouth/eyes, tender skin', group: 'Morphology' },
  { id: 'palms', label: 'Palms and soles involved', group: 'Where' },
  { id: 'wrists', label: 'Started at wrists/ankles, spread inward', group: 'Where' },
  { id: 'shins', label: 'Shins', group: 'Where' },
  { id: 'legs', label: 'Legs and buttocks (dependent)', group: 'Where' },
  { id: 'fatty', label: 'Thighs, abdomen, other fatty areas', group: 'Where' },
  { id: 'digits', label: 'Finger pulps / palm spots, splinter bleeds', group: 'Where' },
  { id: 'faceedema', label: 'Facial swelling', group: 'Where' },
  { id: 'fever', label: 'Fever', group: 'Body' },
  { id: 'shock', label: 'Hypotension / shock', group: 'Body' },
  { id: 'mucositis', label: 'Mucosal erosions (mouth, eyes, genitals)', group: 'Body' },
  { id: 'conj', label: 'Non-exudative conjunctival injection', group: 'Body' },
  { id: 'murmur', label: 'New regurgitant murmur', group: 'Body' },
  { id: 'weak', label: 'Proximal muscle weakness', group: 'Body' },
  { id: 'abdo', label: 'Abdominal pain, arthritis, hematuria', group: 'Body' },
  { id: 'hilar', label: 'Bilateral hilar nodes, ankle arthritis', group: 'Body' },
  { id: 'eos', label: 'Eosinophilia, high ALT', group: 'Body' },
  { id: 'nodes', label: 'Lymphadenopathy', group: 'Body' },
  { id: 'gi', label: 'Vomiting/diarrhea, myalgia', group: 'Body' },
  { id: 'softtissue', label: 'Pain out of proportion, soft-tissue infection', group: 'Body' },
  { id: 'tick', label: 'Tick bite or outdoor exposure', group: 'Context' },
  { id: 'newdrug', label: 'New drug in the last 1-8 weeks', group: 'Context' },
  { id: 'tampon', label: 'Tampon, nasal packing, wound, burn', group: 'Context' },
  { id: 'sexual', label: 'New sexual partner / prior genital ulcer', group: 'Context' },
  { id: 'dialysis', label: 'Dialysis / kidney failure', group: 'Context' },
  { id: 'young', label: 'Child under 6', group: 'Context' },
  { id: 'ivdu', label: 'Injection drug use or prosthetic valve', group: 'Context' },
  { id: 'fever5', label: 'Fever ≥5 days in a child', group: 'Context' },
];

export interface RashDx { id: string; name: string; w: Record<string, number>; action: string; test: string; urgent: boolean; src: string[] }
/** Weights: 3 = key clue, 2 = supportive, 1 = minor, negative = argues against. */
export const RASH_DX: RashDx[] = [
  { id: 'rmsf', name: 'Rocky Mountain spotted fever', urgent: true, w: { tick: 3, wrists: 3, fever: 2, palms: 2, petechiae: 2, shock: 1 }, action: 'Doxycycline now, at any age: 100 mg twice daily (adults) or 2.2 mg/kg twice daily if <45 kg. Never wait for serology.', test: 'Paired IgG IFA 2-4 weeks apart (fourfold rise) confirms later.', src: ['sk-mmwr-rmsf2016'] },
  { id: 'mening', name: 'Meningococcemia / purpura fulminans', urgent: true, w: { petechiae: 3, fever: 3, shock: 3, retiform: 2, young: 1 }, action: 'Ceftriaxone or cefotaxime immediately; treat shock. Chemoprophylaxis for close contacts as soon as possible.', test: 'Blood culture (CSF when safe); antibiotics never wait for tests.', src: ['sk-cdc-mening-clin', 'sk-cdc-mening-surv'] },
  { id: 'stss', name: 'Staphylococcal toxic shock', urgent: true, w: { erythroderma: 3, shock: 3, fever: 2, tampon: 3, desquam: 2, gi: 2, conj: 1, mucositis: 1 }, action: 'Remove the source (tampon, packing), give fluids and pressors, start anti-staphylococcal antibiotics.', test: 'Case definition: T ≥38.9 °C, SBP ≤90, erythroderma, desquamation 1-2 wk later, ≥3 organ systems. Blood cultures (may grow S. aureus).', src: ['sk-cdc-tss2011', 'sk-idsa-ssti2014'] },
  { id: 'gas', name: 'Streptococcal toxic shock', urgent: true, w: { shock: 3, softtissue: 3, fever: 2, erythroderma: 1, desquam: 1 }, action: 'Surgical exploration for necrotizing infection; penicillin plus clindamycin.', test: 'Group A strep from a sterile site (confirmed) plus hypotension and ≥2 organ systems.', src: ['sk-cdc-stss2010', 'sk-idsa-ssti2014'] },
  { id: 'ie', name: 'Infective endocarditis', urgent: true, w: { murmur: 3, fever: 2, digits: 3, ivdu: 2, petechiae: 1, conj: 1 }, action: 'Blood cultures before antibiotics; echocardiography.', test: 'Blood cultures and echo (Duke-ISCVID 2023). Janeway lesions are vascular, Osler nodes and Roth spots immunologic minor criteria.', src: ['sk-duke2023'] },
  { id: 'tenx', name: 'SJS/TEN', urgent: true, w: { detach: 3, mucositis: 3, newdrug: 3, targets: 1, fever: 1 }, action: 'Stop every suspect drug now; skin-failure (burn/ICU) care; eyes examined by ophthalmology within 24 h.', test: 'Skin biopsy (epidermal necrosis); detached + detachable %BSA; SCORTEN.', src: ['sk-bad2016', 'sk-bad-child2019'] },
  { id: 'dress', name: 'DRESS', urgent: true, w: { newdrug: 3, morbilliform: 2, faceedema: 3, eos: 3, fever: 2, nodes: 2 }, action: 'Stop the drug; grade organ involvement; very potent topical steroids (mild) or systemic steroids (severe).', test: 'CBC with differential, ALT, creatinine, ECG; HHV-6/EBV/CMV viral load; RegiSCAR score.', src: ['sk-bruggen2024', 'sk-kardaun2013'] },
  { id: 'ssss', name: 'Staphylococcal scalded skin', urgent: true, w: { young: 3, crust: 3, detach: 2, fever: 1, erythroderma: 1, mucositis: -3 }, action: 'IV anti-staphylococcal β-lactam (nafcillin, oxacillin, flucloxacillin); vancomycin if MRSA likely or not improving. Gentle skin care, no debridement.', test: 'Clinical diagnosis; culture the suspected focus (blood cultures are usually sterile in children). Frozen section separates it from TEN.', src: ['sk-leung2018', 'sk-handler2014', 'sk-gray2025'] },
  { id: 'kd', name: 'Kawasaki disease', urgent: true, w: { fever5: 3, conj: 3, mucositis: 1, morbilliform: 1, desquam: 2, nodes: 1, young: 1, palms: 1 }, action: 'IVIG 2 g/kg single infusion with aspirin; echocardiogram.', test: 'Fever ≥5 days + ≥4 of 5 principal features; echo with coronary Z scores.', src: ['sk-aha-kd2017'] },
  { id: 'iga', name: 'IgA vasculitis (HSP)', urgent: false, w: { palpable: 3, legs: 3, abdo: 3, young: 1 }, action: 'Check blood pressure and urinalysis; watch for nephritis and abdominal complications.', test: 'Purpura with lower-limb predominance + 1 of: abdominal pain, IgA on biopsy, arthritis/arthralgia, renal involvement.', src: ['sk-ozen2010'] },
  { id: 'syph', name: 'Secondary syphilis', urgent: false, w: { palms: 3, sexual: 3, nodes: 2, mucositis: 1, fever: 1 }, action: 'Benzathine penicillin G 2.4 million units IM once (children 50,000 units/kg up to 2.4 million).', test: 'Nontreponemal (RPR/VDRL) plus treponemal test.', src: ['sk-cdc-syph2021'] },
  { id: 'dm', name: 'Dermatomyositis', urgent: false, w: { heliotrope: 3, weak: 3, malar: 1 }, action: 'Check swallowing and breathing; refer to rheumatology/dermatology.', test: 'Heliotrope 3.1, Gottron sign 3.3, Gottron papules 2.1 points (EULAR/ACR 2017, no biopsy); muscle enzymes; biopsy adds weight.', src: ['sk-lundberg2017'] },
  { id: 'sle', name: 'Systemic lupus (cutaneous)', urgent: false, w: { malar: 3, mucositis: 1, fever: 1, abdo: 1 }, action: 'ANA first (entry criterion); urinalysis and blood counts for organ involvement.', test: 'ANA ≥1:80; acute cutaneous lupus 6 points, subacute/discoid 4, oral ulcers 2, non-scarring alopecia 2.', src: ['sk-aringer2019'] },
  { id: 'en', name: 'Erythema nodosum (find the cause)', urgent: false, w: { nodules: 3, shins: 3, hilar: 1, fever: 1 }, action: 'Treat the trigger: strep, TB, sarcoidosis, IBD, Behçet, drugs, pregnancy.', test: 'Throat culture/ASO, chest X-ray, TB test, pregnancy test as fits.', src: ['sk-perezgarza2021'] },
  { id: 'sarc', name: 'Sarcoidosis (Löfgren)', urgent: false, w: { hilar: 3, nodules: 2, shins: 2, fever: 1 }, action: 'Löfgren syndrome is a highly probable clinical diagnosis; ATS suggests not sampling nodes, with close follow-up.', test: 'Chest imaging for bilateral hilar adenopathy.', src: ['sk-ats-sarc2020'] },
  { id: 'calci', name: 'Calciphylaxis', urgent: true, w: { dialysis: 3, retiform: 3, fatty: 3 }, action: 'Wound care, pain control, multidisciplinary plan; sodium thiosulfate case by case.', test: 'Skin biopsy is the gold standard for diagnosis.', src: ['sk-nigwekar2017'] },
];

export interface RashHit { dx: RashDx; score: number; max: number; matched: string[]; against: string[] }
/** Rank diagnoses by summed weights of selected features (negative weights subtract). */
export function rankRash(selected: string[]): RashHit[] {
  const sel = new Set(selected);
  return RASH_DX.map((dx) => {
    let score = 0;
    let max = 0;
    const matched: string[] = [];
    const against: string[] = [];
    for (const [f, w] of Object.entries(dx.w)) {
      if (w > 0) max += w;
      if (!sel.has(f)) continue;
      score += w;
      (w > 0 ? matched : against).push(f);
    }
    return { dx, score, max, matched, against };
  })
    .filter((h) => h.matched.length > 0 && h.score > 0)
    .sort((a, b) => b.score - a.score || b.score / b.max - a.score / a.max);
}

/* ───────────── Hand-worked checks */
const top = (sel: string[]) => rankRash(sel)[0]?.dx.id;
export const TESTS: SelfTest[] = [
  ['Lund-Browder total <1 y = 100%', totalBsa('0-1'), 100, 1e-9],
  ['Lund-Browder total 1-4 y = 100%', totalBsa('1-4'), 100, 1e-9],
  ['Lund-Browder total 5-9 y = 100%', totalBsa('5-9'), 100, 1e-9],
  ['Lund-Browder total 10-14 y = 100%', totalBsa('10-14'), 100, 1e-9],
  ['Lund-Browder total ≥15 y = 100%', totalBsa('15+'), 100, 1e-9],
  ['Infant whole head = 19%', bsaOf(['head-f', 'head-b'], '0-1'), 19, 1e-9],
  ['Detachment 25% = overlap (code 1)', detachmentClass(25), 1, 0],
  ['Detachment 31% = TEN (code 2)', detachmentClass(31), 2, 0],
  ['SCORTEN 3 → 32% predicted mortality', scortenMortality(3), 0.3237, 0.001],
  ['SCORTEN 5 → 85% predicted mortality', scortenMortality(5), 0.850, 0.002],
  ['SCORTEN: 55 y, HR 130, 20% BSA, urea 12, glucose 9, HCO3 18 = 5', scorten({ age: 55, malignancy: false, hr: 130, bsa: 20, ureaMmol: 12, glucoseMmol: 9, bicarb: 18 }), 5, 0],
  ['BUN 28 mg/dL ≈ urea 10 mmol/L', 28 / UREA_MGDL_PER_MMOL, 10, 1e-9],
  ['RegiSCAR minimum = −4', REGISCAR_MIN, -4, 0],
  ['RegiSCAR maximum = 9', REGISCAR_MAX, 9, 0],
  ['RegiSCAR classic case = 7 (definite)', regiscar([1, 1, 2, 1, 1, 2, 1, 1, 1, 0]), 7, 0],
  ['RegiSCAR score 4 = probable (band 2)', regiscarBand(4), 2, 0],
  ['Rash clue: tick + wrists + fever ranks RMSF first', top(['tick', 'wrists', 'fever', 'palms']) === 'rmsf' ? 1 : 0, 1, 0],
  ['Rash clue: child + crusting, no mucosa ranks SSSS first', top(['young', 'crust', 'detach', 'fever']) === 'ssss' ? 1 : 0, 1, 0],
];
