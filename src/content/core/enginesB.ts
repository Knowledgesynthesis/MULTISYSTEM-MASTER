import type { Source } from '../types';

/** Sources cited by the shared engines in this file group (nomogram, tox ECG, HIV course, skin layers). */
export const SOURCES: Source[] = [
  // Acetaminophen
  { id: 'eb-dart2023', label: 'Dart RC et al. 2023: Management of acetaminophen poisoning in the US and Canada, a consensus statement. JAMA Netw Open 6(8):e2327739', year: 2023, url: 'https://doi.org/10.1001/jamanetworkopen.2023.27739', note: 'full text read; figure values (stopping criteria, 24 h line value) not legible in text' },
  { id: 'eb-rumack1975', label: 'Rumack BH, Matthew H 1975: Acetaminophen poisoning and toxicity. Pediatrics 55(6):871-6', year: 1975, url: 'https://pubmed.ncbi.nlm.nih.gov/1134886/', note: 'not read; original 200 line values from the Acetadote label' },
  { id: 'eb-acetadote', label: 'Acetylcysteine injection (Acetadote) FDA label, rev 12/2018. DailyMed', year: 2018, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d990ef51-ced2-4359-b99b-092334d2dc9b' },
  { id: 'eb-umem-stop', label: 'UMEM educational pearl 2023: 2023 acetaminophen consensus, stopping criteria', year: 2023, url: 'https://www.medschool.umaryland.edu/em/cme/umem-educational-pearls/?id=4518', note: 'secondary summary of Dart 2023 Figure 3' },
  // Toxicology ECG
  { id: 'eb-boehnert1985', label: 'Boehnert MT, Lovejoy FH 1985: QRS duration vs serum level in tricyclic overdose. N Engl J Med 313:474-9', year: 1985, url: 'https://doi.org/10.1056/NEJM198508223130804', note: 'abstract' },
  { id: 'eb-liebelt1995', label: 'Liebelt EL et al. 1995: ECG lead aVR vs QRS interval in tricyclic toxicity. Ann Emerg Med 26:195-201', year: 1995, url: 'https://doi.org/10.1016/s0196-0644(95)70151-6', note: 'abstract' },
  { id: 'eb-bruccoleri2016', label: 'Bruccoleri RE, Burns MM 2016: Sodium bicarbonate for QRS widening, literature review. J Med Toxicol 12:121-9', year: 2016, url: 'https://doi.org/10.1007/s13181-015-0483-y' },
  { id: 'eb-drew2010', label: 'Drew BJ et al. 2010: Prevention of torsade de pointes in hospital settings, AHA/ACCF scientific statement. Circulation 121:1047-60', year: 2010, url: 'https://doi.org/10.1161/CIRCULATIONAHA.109.192704' },
  { id: 'eb-djohan2020', label: 'Djohan AH et al. 2020: Electrocardiographic findings associated with digoxin use. Singapore Med J 61:9-14', year: 2020, url: 'https://doi.org/10.11622/smedj.2020005' },
  { id: 'eb-digifab', label: 'DigiFab (digoxin immune fab, ovine) FDA label. DailyMed', year: 2017, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=c05ee6a5-c98b-45f4-83fd-40781639d653' },
  { id: 'eb-kusumoto2018', label: 'Kusumoto FM et al. 2018: ACC/AHA/HRS guideline on bradycardia and conduction delay. J Am Coll Cardiol 74:e51-e156', year: 2018, url: 'https://doi.org/10.1016/j.jacc.2018.10.044', note: 'read via ACC Guidelines Made Simple summary (Tables 3 and 8)' },
  { id: 'eb-littmann2018', label: 'Littmann L, Gibbs MA 2018: ECG manifestations of severe hyperkalemia. J Electrocardiol 51:814-7', year: 2018, url: 'https://doi.org/10.1016/j.jelectrocard.2018.06.018', note: 'abstract and keywords' },
  // HIV
  { id: 'eb-pantaleo1993', label: 'Pantaleo G, Graziosi C, Fauci AS 1993: The immunopathogenesis of HIV infection. N Engl J Med 328:327-35', year: 1993, url: 'https://doi.org/10.1056/NEJM199302043280508', note: 'figure shape reproduced illustratively; full text not read' },
  { id: 'eb-oi-table1', label: 'DHHS adult and adolescent OI guidelines 2026: Table 1, prophylaxis to prevent first episode of OI (updated May 27, 2026)', year: 2026, url: 'https://clinicalinfo.hiv.gov/en/node/9410' },
  { id: 'eb-oi-pcp', label: 'DHHS adult and adolescent OI guidelines 2026: Pneumocystis pneumonia (updated May 27, 2026)', year: 2026, url: 'https://clinicalinfo.hiv.gov/sites/g/files/mnhszr391/files/guidelines/documents/adult-adolescent-oi/pneumocystis-pneumonia-adult-adolescent-oi.pdf' },
  { id: 'eb-oi-crypto', label: 'DHHS adult and adolescent OI guidelines: Cryptococcosis (updated Oct 29, 2024)', year: 2024, url: 'https://clinicalinfo.hiv.gov/node/9402' },
  { id: 'eb-oi-cmv', label: 'DHHS adult and adolescent OI guidelines: Cytomegalovirus disease (updated Jul 14, 2025)', year: 2025, url: 'https://clinicalinfo.hiv.gov/en/node/9174' },
  { id: 'eb-arv-lab', label: 'DHHS adult and adolescent ARV guidelines 2025: Plasma HIV-1 RNA and CD4 count monitoring (updated Sep 25, 2025)', year: 2025, url: 'https://clinicalinfo.hiv.gov/en/node/9252' },
  { id: 'eb-cdc-window', label: 'CDC 2026: Getting tested for HIV, window periods (reviewed Sep 15, 2026)', year: 2026, url: 'https://www.cdc.gov/hiv/testing/index.html' },
  { id: 'eb-cdc-stage2014', label: 'CDC 2014: Revised surveillance case definition for HIV infection. MMWR Recomm Rep 63(RR-3)', year: 2014, url: 'https://www.cdc.gov/mmwr/preview/mmwrhtml/rr6303a1.htm' },
  // Blistering diseases
  { id: 'eb-kasperkiewicz2017', label: 'Kasperkiewicz M et al. 2017: Pemphigus. Nat Rev Dis Primers 3:17026', year: 2017, url: 'https://doi.org/10.1038/nrdp.2017.26' },
  { id: 'eb-stanley2006', label: 'Stanley JR, Amagai M 2006: Pemphigus, bullous impetigo, and the staphylococcal scalded-skin syndrome. N Engl J Med 355:1800-10', year: 2006, url: 'https://doi.org/10.1056/NEJMra061111', note: 'not read in full; compensation theory confirmed in Kasperkiewicz 2017' },
  { id: 'eb-witte2018', label: 'Witte M, Zillikens D, Schmidt E 2018: Diagnosis of autoimmune blistering diseases. Front Med 5:296', year: 2018, url: 'https://doi.org/10.3389/fmed.2018.00296' },
  { id: 'eb-joly2020', label: 'Joly P et al. 2020: Updated S2K guidelines on pemphigus vulgaris and foliaceus (EADV). J Eur Acad Dermatol Venereol 34:1900-13', year: 2020, url: 'https://doi.org/10.1111/jdv.16752', note: 'abstract' },
  { id: 'eb-borradori2022', label: 'Borradori L et al. 2022: Updated S2K guidelines for bullous pemphigoid (EADV). J Eur Acad Dermatol Venereol 36:1689-1704', year: 2022, url: 'https://doi.org/10.1111/jdv.18220', note: 'abstract' },
  { id: 'eb-gorog2021', label: 'Görög A et al. 2021: S2k guidelines for dermatitis herpetiformis (EADV). J Eur Acad Dermatol Venereol 35:1251-77', year: 2021, url: 'https://doi.org/10.1111/jdv.17183', note: 'abstract' },
  { id: 'eb-antiga2023', label: 'Antiga E et al. 2023: S2k guidelines on paraneoplastic pemphigus/PAMS (EADV). J Eur Acad Dermatol Venereol 37:1118-34', year: 2023, url: 'https://doi.org/10.1111/jdv.18931' },
  { id: 'eb-brazel2021', label: 'Brazel M et al. 2021: Staphylococcal scalded skin syndrome and bullous impetigo. Medicina 57:1157', year: 2021, url: 'https://doi.org/10.3390/medicina57111157' },
  { id: 'eb-creamer2016', label: 'Creamer D et al. 2016: UK guidelines for SJS/TEN in adults. Br J Dermatol 174:1194-1227', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/27317286/' },
];

export const NOT_CONFIRMED: string[] = [
  'Nomogram: the 150 µg/mL line value at 24 h (4.7 µg/mL) is extrapolated from the Acetadote label definition (150 at 4 h to 37.5 at 12 h, a 4-hour half-life); the 2023 consensus figure was not legible as text.',
  'Nomogram: the 2023 high-risk line is drawn parallel to the treatment line from 300 µg/mL at 4 h; the consensus text gives only its starting point.',
  'Acetylcysteine stopping criteria (acetaminophen <10 µg/mL, INR <2.0, AST/ALT normal or down 25-50% from peak, clinically well) come from a secondary summary of the 2023 consensus figure.',
  'Tox ECG: waveforms, the terminal-R-to-QRS mapping and the bicarbonate narrowing are drawn for teaching, not from patient data; Boehnert 1985 and Liebelt 1995 were read as abstracts.',
  'Tox ECG: the hyperkalemia ECG sequence (peaked T, PR prolongation, P flattening, QRS widening, sine wave) is standard teaching; only the Littmann 2018 abstract was read, which stresses that peaked T waves rarely mark life-threatening hyperkalemia.',
  'HIV course: CD4 and viral-load curves are illustrative shapes after Pantaleo 1993 (full text not read); the treated trajectory is modeled to match DHHS statements (suppression generally 8-12 weeks; CD4 +50-150 cells in year 1).',
  'Skin layers: Nikolsky sign usually negative in bullous pemphigoid, linear IgA disease, EBA and dermatitis herpetiformis, and positive in TEN, is standard teaching not confirmed in the sources read.',
  'Skin layers: frequency of mucosal involvement in BP, linear IgA disease, EBA, DH and TEN is shown qualitatively from standard teaching; only PV, PF, PNP and SSSS mucosal statements were confirmed.',
  'Skin layers: absence of immune deposits on DIF in TEN and SSSS is standard teaching; Creamer 2016 states only that DIF is sent to exclude an immunobullous disorder.',
];
