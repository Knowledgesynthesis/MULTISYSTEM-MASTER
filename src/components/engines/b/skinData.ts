/** Blistering diseases: split level, target antigen and immunofluorescence. Every row cites the sources it was checked against. */
export type Ag = 'dsg1' | 'dsg3' | 'plakin' | 'bp180' | 'bp230' | 'lad1' | 'col7' | 'tg3';
export type Dif = 'ics' | 'icsLinear' | 'linearIgG' | 'linearIgA' | 'granIgA' | 'none';
/** number of layers (from the top: corneum, granulosum, spinosum, basale, lamina lucida, lamina densa, dermis) lifted into the blister roof */
export type Split = 2 | 3 | 4 | 6;

export interface Disease {
  id: string;
  name: string;
  short: string;
  split: Split;
  splitText: string;
  ag: Ag[];
  agText: string;
  dif: Dif;
  difText: string;
  nikolsky: string;
  mucosa: string;
  salt?: string;
  necrosis?: boolean;
  neutrophils?: boolean;
  pearl: string;
  src: string[];
}

export const DISEASES: Disease[] = [
  {
    id: 'pv-m', name: 'Pemphigus vulgaris, mucosal-dominant', short: 'PV mucosal', split: 3,
    splitText: 'Suprabasal: acantholysis just above the basal layer; basal cells stay on the floor ("tombstones").',
    ag: ['dsg3'], agText: 'Desmoglein 3 only', dif: 'ics', difText: 'Intercellular IgG and/or C3 on keratinocyte surfaces (honeycomb, "chicken-wire")',
    nikolsky: 'Positive', mucosa: 'Yes, dominant (oral erosions)',
    pearl: 'Dsg1 in the skin compensates for lost Dsg3, so skin is spared; mucosa has little Dsg1 and blisters.',
    src: ['eb-kasperkiewicz2017', 'eb-witte2018', 'eb-joly2020'],
  },
  {
    id: 'pv-mc', name: 'Pemphigus vulgaris, mucocutaneous', short: 'PV mucocut.', split: 3,
    splitText: 'Suprabasal acantholysis with "tombstone" basal cells.',
    ag: ['dsg3', 'dsg1'], agText: 'Desmoglein 3 and desmoglein 1', dif: 'ics', difText: 'Intercellular IgG and/or C3 (honeycomb, "chicken-wire")',
    nikolsky: 'Positive', mucosa: 'Yes',
    pearl: 'Adding anti-Dsg1 removes the skin\'s compensation: flaccid blisters and erosions on skin plus mucosa.',
    src: ['eb-kasperkiewicz2017', 'eb-witte2018', 'eb-joly2020'],
  },
  {
    id: 'pf', name: 'Pemphigus foliaceus', short: 'PF', split: 2,
    splitText: 'Superficial: in the granular layer, just under the stratum corneum.',
    ag: ['dsg1'], agText: 'Desmoglein 1', dif: 'ics', difText: 'Intercellular IgG and/or C3 (honeycomb, "chicken-wire")',
    nikolsky: 'Positive', mucosa: 'No: Dsg3 throughout the mucosa compensates',
    pearl: 'Superficial skin blisters and erosions without mucosal lesions: the anti-Dsg1-only phenotype.',
    src: ['eb-kasperkiewicz2017', 'eb-witte2018', 'eb-joly2020'],
  },
  {
    id: 'ssss', name: 'Staphylococcal scalded skin syndrome', short: 'SSSS', split: 2,
    splitText: 'Superficial: stratum granulosum, beneath the stratum corneum.',
    ag: ['dsg1'], agText: 'Desmoglein 1, cleaved by exfoliative toxins ETA/ETB (no autoantibody)', dif: 'none', difText: 'No immune deposits: a toxin, not an antibody, splits the skin*',
    nikolsky: 'Positive', mucosa: 'Spared (mucosal Dsg3 is not cleaved)',
    pearl: 'Same split level as PF because both lose Dsg1; the mucosa is spared for the same reason. Bullous impetigo is the localized form.',
    src: ['eb-brazel2021', 'eb-stanley2006'],
  },
  {
    id: 'pnp', name: 'Paraneoplastic pemphigus (PAMS)', short: 'PNP', split: 3,
    splitText: 'Suprabasal acantholysis plus interface dermatitis (vacuolar basal change, dyskeratotic keratinocytes).',
    ag: ['plakin', 'dsg3', 'dsg1', 'bp230'], agText: 'Envoplakin and periplakin (most specific), desmoplakins, Dsg3, Dsg1, A2ML1; BP230 and plectin less often',
    dif: 'icsLinear', difText: 'Intercellular IgG and/or C3, with or without linear or granular deposits along the basement membrane',
    nikolsky: 'Often positive*', mucosa: 'Yes: chronic, severe mucositis is the clue',
    pearl: 'Look for lymphoproliferative disease (CLL, Castleman). Rat bladder indirect IF is the most useful substrate; watch for bronchiolitis obliterans.',
    src: ['eb-antiga2023', 'eb-witte2018'],
  },
  {
    id: 'bp', name: 'Bullous pemphigoid', short: 'BP', split: 4,
    splitText: 'Subepidermal, through the lamina lucida: the whole epidermis forms a tense roof.',
    ag: ['bp180', 'bp230'], agText: 'BP180 (collagen XVII, BPAG2) and BP230 (BPAG1) in the hemidesmosome', dif: 'linearIgG', difText: 'Linear IgG and/or C3 along the dermal-epidermal junction (n-serrated)',
    nikolsky: 'Usually negative*', mucosa: 'Uncommon*', salt: 'Roof (epidermal side): BP180/BP230 sit above the cleavage plane',
    pearl: 'Elderly, itch, tense bullae; may start with urticarial or eczematous plaques only. High-potency topical steroids are first line.',
    src: ['eb-witte2018', 'eb-borradori2022'],
  },
  {
    id: 'lad', name: 'Linear IgA bullous disease', short: 'LAD', split: 4,
    splitText: 'Subepidermal, mostly in the lamina lucida.',
    ag: ['lad1'], agText: 'LAD-1 (the 120-kDa shed ectodomain of BP180) and a 97-kDa BP180 fragment', dif: 'linearIgA', difText: 'Linear IgA along the dermal-epidermal junction',
    nikolsky: 'Usually negative*', mucosa: 'Can occur*',
    pearl: 'Same level as BP, but the deposit is IgA rather than IgG: the DIF immunoglobulin class makes the diagnosis.',
    src: ['eb-witte2018'],
  },
  {
    id: 'eba', name: 'Epidermolysis bullosa acquisita', short: 'EBA', split: 6,
    splitText: 'Subepidermal, below the lamina densa (sublamina densa), at the anchoring fibrils.',
    ag: ['col7'], agText: 'Type VII collagen (anchoring fibrils)', dif: 'linearIgG', difText: 'Linear IgG along the junction with a u-serrated pattern, unique to type VII collagen binding',
    nikolsky: 'Usually negative*', mucosa: 'Can occur*', salt: 'Floor (dermal side): type VII collagen lies below the cleavage plane',
    pearl: 'Looks like BP on routine DIF; floor binding on salt-split skin or a u-serrated pattern points to type VII collagen.',
    src: ['eb-witte2018'],
  },
  {
    id: 'dh', name: 'Dermatitis herpetiformis', short: 'DH', split: 4,
    splitText: 'Subepidermal vesicles at the dermal papillae with neutrophil microabscesses.',
    ag: ['tg3'], agText: 'Epidermal transglutaminase (TG3); gluten-driven, with tissue transglutaminase (TG2) antibodies', dif: 'granIgA', difText: 'Granular IgA in the dermal papillae and along the junction',
    nikolsky: 'Negative*', mucosa: 'Rare*',
    pearl: 'Chronic, itchy, gluten-induced eruption with the same enteropathy as celiac disease; granular IgA is the diagnostic DIF finding.',
    neutrophils: true,
    src: ['eb-witte2018', 'eb-gorog2021'],
  },
  {
    id: 'ten', name: 'Toxic epidermal necrolysis', short: 'TEN', split: 4,
    splitText: 'Subepidermal split under confluent, full-thickness keratinocyte necrosis.',
    ag: [], agText: 'None: drug-triggered cytotoxic keratinocyte death', dif: 'none', difText: 'No specific immune deposits; DIF is sent to exclude an immunobullous disease*',
    nikolsky: 'Positive*', mucosa: 'Yes, usually at several mucosal sites*',
    pearl: 'Histology separates TEN (subepidermal cleft, keratinocyte necrosis) from SSSS (superficial intraepidermal cleavage).',
    necrosis: true,
    src: ['eb-creamer2016', 'eb-brazel2021'],
  },
];

export const AG_LABEL: Record<Ag, string> = {
  dsg1: 'Dsg1', dsg3: 'Dsg3', plakin: 'Plakins', bp180: 'BP180', bp230: 'BP230', lad1: 'LAD-1', col7: 'Collagen VII', tg3: 'eTG (TG3)',
};
